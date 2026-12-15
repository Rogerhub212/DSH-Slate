// Test host for the reminder engine: a Slate engine on a fake ctx with mock agents, the four
// reminder hooks captured from `ctx.on`, and scripted session events. Zero network, zero DSH.
// The agent inbox is simulated the way P21 / P22 describe it: `inject` queues for the next
// step, the next pre-step claims the inbox into the decision, and every message in the
// returned decision is appended as a `user/message` event.
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSlateEngine } from '../../index.js';
import { DEFAULT_SETTINGS } from '../../src/settings.js';

export const PROJECT = 'p0123456789abcdef';
export const OTHER_PROJECT = 'pfedcba9876543210';

export function strataNotice(text = 'Strata: context is filling up.') {
  return { id: `strata-${Math.random().toString(36).slice(2)}`, role: 'user', content: [{ type: 'text', text }], source: { kind: 'strata', form: 'notice', summary: 'Strata' } };
}

/**
 * @param {{ settings?: object, strata?: object | null, env?: object, mount?: boolean }} [opts]
 */
export async function remindHost(opts = {}) {
  // `dir` reuses an earlier host's folder (same DSH_HOME and repo): a host restart.
  const dir = opts.dir || await mkdtemp(join(tmpdir(), 'dsh-slate-remind-'));
  const repo = join(dir, 'repo');
  await mkdir(join(repo, '.git'), { recursive: true });
  await mkdir(join(repo, 'src'), { recursive: true });
  let t = opts.startAt || 1_800_000_000_000;
  const now = () => t;
  const agents = new Map();
  const hooks = new Map();
  const calls = { steer: 0, send: 0, gateway: [] };
  const services = {
    agents: { get: (id) => agents.get(id) },
    strataBudget: opts.strata || undefined,
    typertGateway: {
      async invoke(req) {
        calls.gateway.push({ method: req.method, args: req.args });
        if (req.method === 'create') return { sessionId: `session-new-${calls.gateway.length}` };
        return { accepted: true };
      },
    },
    workspaceRegistry: { list: () => [{ id: 'ws-1', path: repo, sessionIds: [] }] },
  };
  const ctx = {
    get: (n) => services[n],
    on(name, fn, prepend) {
      hooks.set(name, { fn, prepend });
      return () => hooks.delete(name);
    },
  };
  let settings = { ...DEFAULT_SETTINGS, remindEnabled: true, ...(opts.settings || {}) };
  // Inbox hand-overs for a finishing turn wait for the session's `agent/status` idle
  // (deliver.js); the fake host sends it after turn/end. `runTimers` runs the short timers
  // (setTimeout 0); the idle-wait fallback (`IDLE_WAIT_MS`) only fires through `fireTimeouts`.
  const timers = [];
  const longTimers = [];
  const runTimers = () => {
    for (let i = 0; i < 200 && timers.length; i += 1) timers.shift()();
  };
  const fireTimeouts = () => {
    for (const fn of longTimers.splice(0)) fn();
    runTimers();
  };
  const setTimer = (fn, ms = 0) => {
    (ms > 1000 ? longTimers : timers).push(fn);
    return null;
  };
  const engine = createSlateEngine(ctx, { getSettings: () => settings, dshHome: join(dir, 'dsh-home'), now, env: opts.env || {}, setTimer });
  if (opts.mount !== false) engine.mountHooks(ctx);
  const reminders = engine.reminders;

  function session(id, { title = id, projectId = PROJECT, cwd = repo, live = true } = {}) {
    const agent = {
      id,
      session: { id },
      status: 'idle',
      inbox: [],
      woke: [],
      inject(n) {
        this.inbox.push(n);
      },
      followup(n) {
        this.woke.push(n);
        this.inbox.push(n);
        this.status = 'running';
      },
      steer() {
        calls.steer += 1;
      },
      send() {
        calls.send += 1;
      },
    };
    if (live) agents.set(id, agent);
    const rec = engine.index.ensure(id);
    Object.assign(rec, { cwd, projectId, live: true, listTitle: title, workspacePath: repo });
    let turn = 0;
    let callSeq = 0;
    const emit = (event) => engine.tracker.handleEvent(agent.session, { seq: 0, ...event, time: event.time ?? t });
    const S = {
      id,
      agent,
      rec,
      emit,
      get turn() {
        return turn;
      },
      turnStart() {
        turn += 1;
        agent.status = 'running';
        emit({ type: 'turn/start', data: { turn } });
      },
      turnEnd(kind = 'completed', { idle = true } = {}) {
        emit({ type: 'turn/end', data: { turn, reason: { kind } } });
        if (idle) S.idle();
        runTimers();
      },
      /** The host's `agent/status` idle for this session (sent after turn/end). */
      idle() {
        agent.status = 'idle';
        hooks.get('agent/status')?.fn({ agent, status: 'idle' });
      },
      user(text) {
        emit({ type: 'user/message', data: { id: `u-${Math.random()}`, role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } } });
      },
      /** A `write` / `edit` call, its post-execute hook (absolute path) and its result. */
      async edit(path, { isError = false, name = 'write' } = {}) {
        const callId = `call-${id}-${(callSeq += 1)}`;
        emit({ type: 'tool/call', data: { turn, step: 1, callId, name, arguments: JSON.stringify({ file_path: path }) } });
        const extra = await S.postExecute({ name, callId }, { value: { path: join(repo, path), operation: 'update' }, isError });
        emit({ type: 'tool/result', data: { turn, step: 1, message: { role: 'tool', toolCallId: callId, content: [{ type: 'text', text: isError ? 'Error' : 'ok' }], isError } } });
        return extra;
      },
      /** A bash call and its result (`[exit code: N]` like DSH 0.2.2-rc.5). */
      async bash(command, exitCode = 0, output = '') {
        const callId = `call-${id}-${(callSeq += 1)}`;
        emit({ type: 'tool/call', data: { turn, step: 1, callId, name: 'bash', arguments: JSON.stringify({ command }) } });
        const extra = await S.postExecute({ name: 'bash', callId }, { value: { kind: 'bash', exitCode }, isError: false });
        emit({ type: 'tool/result', data: { turn, step: 1, message: { role: 'tool', toolCallId: callId, content: [{ type: 'text', text: `${output || (exitCode ? 'FAIL' : 'ok')}\n[exit code: ${exitCode}]` }], isError: false } } });
        return extra;
      },
      async postExecute(exec, result) {
        const h = hooks.get('tools/post-execute');
        if (!h) return null;
        const out = await h.fn({ ...exec, agent }, result, async () => result);
        return out === result ? null : out;
      },
      /**
       * One step: the host claims the inbox, inner listeners may add notices (Strata), then
       * Slate's prepend listener decides. Messages of the final decision become user/message
       * events. Returns `{ decision, inner, slate }`.
       */
      async step({ strata = false, inner = [] } = {}) {
        runTimers();
        const claimed = agent.inbox.splice(0);
        const innerMsgs = [...claimed, ...inner, ...(strata ? [strataNotice()] : [])];
        const innerDecision = { kind: 'enter', messages: innerMsgs };
        const h = hooks.get('agent/pre-step');
        const decision = h ? await h.fn({ agent, turn, step: 1, messages: claimed }, async () => innerDecision) : innerDecision;
        for (const m of decision.messages) {
          if (m.role === 'user' && m.source) emit({ type: 'user/message', data: m });
        }
        const slate = decision.messages.filter((m) => m.source?.kind === 'dsh-slate');
        const plugin = decision.messages.filter((m) => m.source?.form === 'notice');
        return { decision, innerDecision, slate, plugin, unchanged: decision === innerDecision };
      },
      turnStopping() {
        const h = hooks.get('agent/turn-stopping');
        const before = agent.inbox.length;
        h?.fn({ agent, turn });
        return agent.inbox.slice(before);
      },
      created() {
        const h = hooks.get('agent/created');
        const before = agent.inbox.length;
        h?.fn({ agent, source: 'restore', signal: null });
        return agent.inbox.slice(before);
      },
    };
    return S;
  }

  return {
    dir,
    repo,
    engine,
    reminders,
    hooks,
    calls,
    agents,
    services,
    session,
    runTimers,
    fireTimeouts,
    advance(ms) {
      t += ms;
    },
    get now() {
      return t;
    },
    setSettings(patch) {
      settings = { ...settings, ...patch };
      engine.onSettings();
    },
    log(pid = PROJECT) {
      return reminders.projectLog(pid, 200);
    },
    snapshot() {
      return engine.hub.current();
    },
    /** `keep`: leave the folder for a restarted host (`remindHost({ dir })`). */
    async close({ keep = false } = {}) {
      engine.dispose();
      await reminders.flush().catch(() => {});
      await new Promise((r) => setTimeout(r, 20));
      await reminders.flush().catch(() => {});
      if (keep) return;
      await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
    },
  };
}
