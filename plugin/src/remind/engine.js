/**
 * Session facts (SPEC §2.11, §2.13): what the board reads about each live session.
 *
 * - checks per runner (`turnFailCount`: "the N-th failure this turn"),
 * - per-session file changes (`verified`: a done session whose last check passed and no code
 *   changed after it),
 * - the language of the session's latest user message (`sessionLang`),
 * - the user's 知道了 on a `failing` / `error` state (`acknowledgeState` / `stateAckOf`,
 *   kept in `acks.json` across a restart).
 *
 * Flow: the live tracker hands every whitelisted session event to `onEvent` (after the state
 * machine applied it); the post-execute step hook in `deliver.js` calls `onToolExecuted`.
 * Every hook path is synchronous and does no I/O; persistence is scheduled on the next tick.
 *
 * Reminder logs and queues written by earlier versions (`pending.json`, `log/*.jsonl`) are
 * never read.
 */

import { countsAsCheck, runnerSigOf, shellCommandOf } from '../observer.js';
import { parseShellOutputStatus } from '../evidence.js';
import { stateAckHolds } from '../state-machine.js';
import { addTouch, classifyPath, cleanRel, dropCallTouches, fileToolPathOf, guessBashWrites, toProjectRelative } from '../files.js';

/** Language of a user message: zh when it contains a CJK character, else en. */
export function detectLang(text) {
  return /[㐀-鿿豈-﫿]/.test(String(text || '')) ? 'zh' : 'en';
}

function textOfContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n');
}

/** Facts kept on a live record (`rec.rm`). */
export function factsOf(rec) {
  if (!rec.rm) {
    rec.rm = {
      files: [],
      runners: new Map(),
      calls: new Map(),
      shellCalls: new Map(),
      lang: 'en',
      langKnown: false,
      turn: 0,
      lastCodeEditAt: 0,
      lastVerifyAt: 0,
      turnStartAt: 0,
      turnShellAt: 0,
      root: '',
    };
  }
  return rec.rm;
}

function runnerOf(rm, sig) {
  let r = rm.runners.get(sig);
  if (!r) {
    r = { sig, lastPassAt: 0, lastResultAt: 0, lastStatus: '', lastCmd: '', turnFails: [] };
    rm.runners.set(sig, r);
    if (rm.runners.size > 40) rm.runners.delete(rm.runners.keys().next().value);
  }
  return r;
}

/**
 * @param {{
 *   index: { get: Function, values: Function },
 *   store?: { readAcks?: Function, saveAcks?: Function },
 *   roots?: ReturnType<import('../files.js').createRootResolver>,
 *   rulesFor?: (projectId: string) => object | null,
 *   onChange?: () => void,
 *   now?: () => number,
 *   defer?: (fn: () => void) => void,
 *   persistRetryMs?: (attempt: number) => number,
 * }} deps
 */
export function createSessionFacts(deps) {
  const now = deps.now || Date.now;
  const defer = deps.defer || ((fn) => setImmediate(fn));
  const onChange = typeof deps.onChange === 'function' ? deps.onChange : () => {};
  /** sessionId → the user's 知道了 on its `failing` / `error` state (0.2.2, `acks.json`). */
  const stateAcks = new Map();
  /** sessionId → ack to write, or null to drop it. */
  const acksDirty = new Map();
  let loaded = false;

  const rulesOf = (rec) => {
    if (!rec?.projectId || typeof deps.rulesFor !== 'function') return null;
    try {
      return deps.rulesFor(rec.projectId) || null;
    } catch {
      return null;
    }
  };

  // ------------------------------------------------------------------ persistence (next tick)

  const inflight = new Set();
  let scheduled = false;

  function track(promise) {
    inflight.add(promise);
    promise.finally(() => inflight.delete(promise)).catch(() => {});
    return promise;
  }

  function schedulePersist() {
    if (!deps.store || scheduled) return;
    scheduled = true;
    const job = new Promise((done) => {
      defer(() => {
        scheduled = false;
        writeDirty().catch(() => {}).finally(done);
      });
    });
    track(job);
  }

  /** Write what is dirty now and wait for every write already on its way. */
  async function flushPersist() {
    if (!deps.store) return;
    await track(writeDirty());
    while (inflight.size) await Promise.allSettled([...inflight]);
  }

  // A failed write puts its data back as dirty and retries with backoff (1 s doubling to
  // 60 s), so a 知道了 is never dropped by one failed disk write. Anything newer that
  // arrived meanwhile wins over the put-back copy.
  const retryDelay = typeof deps.persistRetryMs === 'function'
    ? deps.persistRetryMs
    : (attempt) => Math.min(60_000, 1000 * 2 ** Math.min(attempt, 6));
  let retryAttempt = 0;
  let retryTimer = null;

  function scheduleRetry() {
    if (retryTimer) return;
    const delay = retryDelay(retryAttempt);
    retryAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      schedulePersist();
    }, delay);
    retryTimer.unref?.();
  }

  async function writeDirty() {
    if (!deps.store || !acksDirty.size || typeof deps.store.saveAcks !== 'function') return;
    const out = Object.fromEntries(acksDirty);
    acksDirty.clear();
    try {
      await deps.store.saveAcks(out);
      retryAttempt = 0;
    } catch {
      for (const [sid, ack] of Object.entries(out)) if (!acksDirty.has(sid)) acksDirty.set(sid, ack);
      scheduleRetry();
    }
  }

  /** Load the 知道了 marks from disk (once, at start). */
  async function load() {
    if (!deps.store || loaded) return;
    loaded = true;
    try {
      if (typeof deps.store.readAcks === 'function') {
        for (const [sid, ack] of Object.entries(await deps.store.readAcks())) if (!stateAcks.has(sid)) stateAcks.set(sid, ack);
      }
    } catch {
      // A broken file only loses history.
    }
    onChange();
  }

  // ------------------------------------------------------------------ state 知道了

  /**
   * 0.2.2 「知道了」 on a `failing` / `error` row (NOTES decisions 1–3, user 2026-12-05): the
   * state reads `idle` until the session's next turn (`acks.json`, kept across a restart).
   * @param {object} rec
   * @param {string} state the session's effective state (before the ack)
   * @returns {{ acknowledged: boolean }}
   */
  function acknowledgeState(rec, state) {
    if ((state !== 'failing' && state !== 'error') || rec.state !== state || !rec.stateAt) return { acknowledged: false };
    const ack = { state, stateAt: rec.stateAt, at: now(), projectId: rec.projectId || '' };
    stateAcks.set(rec.id, ack);
    acksDirty.set(rec.id, ack);
    schedulePersist();
    onChange();
    return { acknowledged: true };
  }

  /** The user's 知道了 on this session's state, while it still holds (`stateAckHolds`), or null. */
  function stateAckOf(rec) {
    const ack = rec ? stateAcks.get(rec.id) : null;
    return ack && stateAckHolds(rec, ack) ? ack : null;
  }

  /** Language of a session's prompts: its latest user message, or null when it never wrote. */
  function sessionLang(rec) {
    const rm = factsOf(rec);
    return rm.langKnown ? rm.lang : null;
  }

  /** How many times a runner failed in the session's last turn (the prompt says "第 N 次"). */
  function turnFailCount(rec, sig) {
    return factsOf(rec).runners.get(sig)?.turnFails.length || 0;
  }

  // ------------------------------------------------------------------ facts from events

  function rootOf(rec) {
    const rm = factsOf(rec);
    if (deps.roots && rec.cwd) rm.root = deps.roots.rootOf(rec.cwd) || rec.cwd;
    else rm.root = rm.root || rec.cwd || '';
    return rm.root;
  }

  function relPath(rec, raw) {
    return toProjectRelative(raw, { cwd: rec.cwd || '', root: rootOf(rec) });
  }

  function isIgnored(rec) {
    const root = rootOf(rec);
    return deps.roots && root ? deps.roots.ignoredFor(root) : () => false;
  }

  function recordTouch(rec, rel, { at, via, callId = '' }) {
    if (!rel) return null;
    const ruleQ = rulesOf(rec);
    const ruleClassify = ruleQ && typeof ruleQ.classifyPath === 'function' ? (p) => ruleQ.classifyPath(p) : undefined;
    const kind = classifyPath(rel, isIgnored(rec), ruleClassify);
    if (!kind) return null;
    const rm = factsOf(rec);
    const touch = addTouch(rm.files, { path: rel, at, via, turn: rm.turn, callId, code: kind === 'code' });
    if (via !== 'bash-guess' && kind === 'code') rm.lastCodeEditAt = Math.max(rm.lastCodeEditAt, at);
    return touch;
  }

  function recomputeLastEdit(rm) {
    rm.lastCodeEditAt = rm.files.filter((t) => t.code && t.via !== 'bash-guess').reduce((m, t) => Math.max(m, t.at), 0);
  }

  function onTurnStart(rec, data) {
    const rm = factsOf(rec);
    rm.turn = typeof data.turn === 'number' ? data.turn : rm.turn + 1;
    rm.turnStartAt = now();
    rm.turnShellAt = 0;
    // A new turn ends what the user acknowledged: a failure of this turn shows again (decision 1).
    if (stateAcks.has(rec.id)) {
      stateAcks.delete(rec.id);
      acksDirty.set(rec.id, null);
      schedulePersist();
    }
    for (const r of rm.runners.values()) r.turnFails = [];
  }

  function onUserMessage(rec, data) {
    if (data.source?.kind !== 'user') return;
    const rm = factsOf(rec);
    rm.lang = detectLang(textOfContent(data.content));
    rm.langKnown = true;
  }

  /** A check result: the runner facts the board reads (`turnFailCount`, `verified`). */
  function onShellResult(rec, ev) {
    const rm = factsOf(rec);
    const sig = runnerSigOf(ev.command);
    if (!sig) return;
    const r = runnerOf(rm, sig);
    r.lastResultAt = ev.at;
    r.lastStatus = ev.status;
    r.lastCmd = ev.command;
    rm.lastVerifyAt = Math.max(rm.lastVerifyAt, ev.at);
    if (ev.status === 'passed') {
      r.lastPassAt = ev.at;
    } else {
      r.turnFails.push(ev.command);
      if (r.turnFails.length > 20) r.turnFails.shift();
    }
  }

  function classifyByRule(ruleQ, command) {
    if (!ruleQ || typeof ruleQ.classifyCommand !== 'function') return null;
    try {
      return ruleQ.classifyCommand(command, null);
    } catch {
      return null;
    }
  }

  function onToolResult(rec, data, at) {
    const rm = factsOf(rec);
    const msg = data.message || {};
    const callId = (typeof msg.toolCallId === 'string' && msg.toolCallId) || (typeof msg.callId === 'string' && msg.callId) || (typeof msg.source?.callId === 'string' && msg.source.callId) || '';
    const call = rm.calls.get(callId);
    const shellCall = rm.shellCalls.get(callId);
    if (shellCall) rm.shellCalls.delete(callId);
    if (call) {
      if ((msg.isError || data.error) && dropCallTouches(rm.files, callId)) recomputeLastEdit(rm);
      return;
    }
    const ev = (rec.evidence || []).find((e) => e.callId === callId);
    const ruleQ = rulesOf(rec);
    if (ev) {
      const ruled = classifyByRule(ruleQ, ev.command);
      if (ruled && (ruled.probe === true || ruled.tier === '')) {
        // Declarative rule marks this command as probe or non-verification.
      } else if (ruled && (ruled.tier === 'A' || ruled.tier === 'B')) {
        const effectiveEv = { ...ev, tier: ruled.tier, interesting: !(ev.status === 'failed' && ruled.tier === 'B') };
        if (countsAsCheck(effectiveEv)) onShellResult(rec, effectiveEv);
      } else if (countsAsCheck(ev)) {
        // Tier-A results and B-tier passes only: a failing file-name guess is no check (§2.7.3 rule 2).
        onShellResult(rec, ev);
      }
      return;
    }
    if (!shellCall) return;
    const ruled = classifyByRule(ruleQ, shellCall.command);
    if (!ruled || ruled.probe || (ruled.tier !== 'A' && ruled.tier !== 'B')) return;
    const parsed = parseShellOutputStatus(textOfContent(msg.content), Boolean(msg.isError || data.error), shellCall.command);
    if (parsed.status === 'passed' || (parsed.status === 'failed' && ruled.tier === 'A')) {
      onShellResult(rec, {
        id: '',
        callId,
        command: parsed.reportedCommand ?? shellCall.command,
        status: parsed.status,
        exitCode: parsed.exitCode,
        at,
        interesting: true,
        tier: ruled.tier,
      });
    }
  }

  // ------------------------------------------------------------------ public API

  /**
   * A whitelisted session event, after the state machine applied it.
   * @param {object} rec
   * @param {object} event
   */
  function onEvent(rec, event) {
    try {
      const type = event?.type;
      const data = event?.data || {};
      const at = typeof event?.time === 'number' && event.time > 0 ? event.time : now();
      const rm = factsOf(rec);
      if (rec.cwd && !rm.root) rootOf(rec);
      switch (type) {
        case 'turn/start':
          onTurnStart(rec, data);
          break;
        case 'user/message':
          onUserMessage(rec, data);
          break;
        case 'tool/call': {
          const callId = typeof data.callId === 'string' ? data.callId : '';
          const fp = fileToolPathOf(data);
          if (fp) {
            rm.calls.set(callId, { name: data.name, rel: relPath(rec, fp) });
            recordTouch(rec, rm.calls.get(callId).rel, { at, via: 'tool', callId });
          } else {
            const command = shellCommandOf(data);
            if (command) {
              if (callId) {
                rm.shellCalls.set(callId, { command });
                if (rm.shellCalls.size > 64) rm.shellCalls.delete(rm.shellCalls.keys().next().value);
              }
              rm.turnShellAt = Math.max(rm.turnShellAt, at);
              for (const g of guessBashWrites(command)) recordTouch(rec, relPath(rec, g), { at, via: 'bash-guess', callId });
            }
          }
          if (rm.calls.size > 64) rm.calls.delete(rm.calls.keys().next().value);
          break;
        }
        case 'tool/result':
          onToolResult(rec, data, at);
          break;
        default:
          break;
      }
    } catch {
      // never throw into the host's session observers
    }
  }

  /**
   * `workspace/changes` paths of the last turn (relative already). The per-turn diff (§2.8.1)
   * arrives a tick after the turn's changes, often after `turn/end`. Stamping it with the
   * arrival time would date an edit made before a passing check to after it. A path the
   * write / edit tools already recorded this turn keeps that precise time; any other path
   * (a bash edit) is dated to the turn's last shell call, the latest moment it can have
   * happened, else to the turn start.
   */
  function onTurnDiff(rec, paths) {
    const rm = factsOf(rec);
    let at = rm.turnShellAt || rm.turnStartAt || now();
    // FR-34 / AC-41: if a check already passed this turn and no write/edit tool or guessed bash edit
    // happened after that check, clamp turn-diff timestamps to <= lastVerifyAt so pre-check bash outputs
    // are not dated after the verification.
    const hasToolEditAfterVerify = rm.lastVerifyAt > 0 && rm.files.some(
      (t) => t.code && t.via === 'tool' && t.turn === rm.turn && t.at > rm.lastVerifyAt
    );
    const hasGuessEditAfterVerify = rm.files.some((t) => t.code && t.via === 'bash-guess' && t.at > rm.lastVerifyAt);
    if (
      rm.lastVerifyAt > 0 &&
      rm.lastVerifyAt >= rm.turnStartAt &&
      !hasToolEditAfterVerify &&
      !hasGuessEditAfterVerify
    ) {
      at = Math.min(at, rm.lastVerifyAt);
    }
    for (const item of paths || []) {
      if (item && typeof item === 'object' && item.status === 'deleted') continue;
      const raw = typeof item === 'string' ? item : (typeof item?.path === 'string' ? item.path : '');
      const rel = cleanRel(raw);
      if (!rel) continue;
      if (rm.files.some((t) => t.path === rel && t.via === 'tool' && t.turn === rm.turn)) continue;
      recordTouch(rec, rel, { at, via: 'turn-diff' });
    }
  }

  /**
   * After a tool ran: the precise absolute path the host reports for a file tool (P25)
   * replaces the model's spelling.
   */
  function onToolExecuted(sid, exec, result) {
    const rec = deps.index.get(sid);
    if (!rec) return null;
    const rm = factsOf(rec);
    const callId = typeof exec?.callId === 'string' ? exec.callId : (typeof exec?.id === 'string' ? exec.id : '');
    const abs = typeof result?.value?.path === 'string' ? result.value.path : '';
    const call = rm.calls.get(callId);
    if (call && abs) {
      const rel = toProjectRelative(abs, { cwd: rec.cwd || '', root: rootOf(rec) });
      if (rel && rel !== call.rel) {
        dropCallTouches(rm.files, callId);
        call.rel = rel;
        recordTouch(rec, rel, { at: now(), via: 'tool', callId });
      }
    }
    return null;
  }

  /** Whether a done session's last check passed and no code changed after it (§2.13). */
  function verified(rec, state) {
    if (state !== 'done') return false;
    const last = (rec.evidence || []).filter((e) => e.interesting !== false).slice(-1)[0];
    if (!last || last.status !== 'passed') return false;
    const edit = rec.rm ? rec.rm.lastCodeEditAt : 0;
    return !(edit > last.at);
  }

  return {
    onEvent,
    onTurnDiff,
    onToolExecuted,
    load,
    flush: flushPersist,
    verified,
    acknowledgeState,
    stateAckOf,
    sessionLang,
    turnFailCount,
  };
}
