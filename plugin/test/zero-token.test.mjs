// SPEC §2.2 / §6.3.1 / AC-01 (unit part) + 0.3.0 M1: Slate registers only the fixed
// static pair `[slate_propose, slate_record]` in `src/docs/write-tools.js`, registers no
// system-prompt sections, no system-prompt/assemble listener and no runtime context;
// without a `connection` service it mounts nothing; default 0 LLM calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

// The engine reads $DSH_HOME on mount: never let a test touch the real ~/.dsh.
const TMP_HOME = mkdtempSync(join(tmpdir(), 'dsh-slate-zt-'));
process.env.DSH_HOME = TMP_HOME;
process.on('exit', () => rmSync(TMP_HOME, { recursive: true, force: true }));
const { default: DshSlate, ...entry } = await import('../index.js');

const ROOT = resolve(import.meta.dirname, '..');

function spyCtx({ withConnection }) {
  const calls = {
    toolsRegister: 0,
    registeredToolNames: [],
    systemPromptSection: 0,
    systemPromptAny: 0,
    runtimeContext: 0,
    followup: 0,
    sessionPrompt: 0,
    llmStream: 0,
    llmPrepareCall: 0,
    on: [],
    handlers: new Map(),
    injectDeps: [],
    fetchRegister: [],
    effects: 0,
  };
  const make = () => ({
    calls,
    tools: { register(def) { calls.toolsRegister += 1; if (def?.name) calls.registeredToolNames.push(def.name); return () => {}; } },
    systemPrompt: new Proxy({}, { get(_t, key) { calls.systemPromptAny += 1; return () => { if (key === 'section') calls.systemPromptSection += 1; return () => {}; }; } }),
    runtimeContext: new Proxy({}, { get() { calls.runtimeContext += 1; return () => () => {}; } }),
    agent: { followup() { calls.followup += 1; } },
    on(name, fn, prepend) {
      calls.on.push(prepend === true ? `${name}:prepend` : prepend?.global === true ? `${name}:global` : name);
      if (!calls.handlers.has(name)) calls.handlers.set(name, []);
      calls.handlers.get(name).push(fn);
      return () => {};
    },
    effect(fn) { calls.effects += 1; return fn(); },
    get(name) {
      if (name === 'typertGateway') return { invoke: async (req) => { if (req?.method === 'prompt') calls.sessionPrompt += 1; return {}; } };
      if (name === 'llm') {
        return {
          models: [{ provider: 'mock', model: 'mock-1' }],
          async prepareCall(cfg) { calls.llmPrepareCall += 1; return { config: cfg, stream: async function* () { calls.llmStream += 1; } }; },
          async *stream() { calls.llmStream += 1; },
        };
      }
      return undefined;
    },
    connection: withConnection
      ? { fetch: { register(def) { calls.fetchRegister.push(def.path); return () => {}; } } }
      : undefined,
  });
  const ctx = make();
  ctx.inject = (deps, cb) => {
    calls.injectDeps.push(deps);
    // cordis semantics: the callback runs only once every dependency is present
    if (deps.every((d) => d === 'connection' ? withConnection : Boolean(ctx[d]))) cb(make());
    return { dispose() {} };
  };
  return { ctx, calls };
}

test('plugin declares no hard dependencies (inject = [])', () => {
  assert.deepEqual(entry.inject, []);
  assert.deepEqual(DshSlate.inject, []);
  assert.equal(entry.name, 'dsh-slate');
  assert.equal('apply' in entry, false, 'class plugin, no functional apply export');
});

test('Headless (no connection): nothing is mounted, nothing touches tools / prompts / sessions', () => {
  const { ctx, calls } = spyCtx({ withConnection: false });
  new DshSlate(ctx, {});
  assert.deepEqual(calls.injectDeps, [['connection']]);
  assert.equal(calls.fetchRegister.length, 0);
  assert.equal(calls.effects, 0);
  assert.deepEqual(calls.on, []);
  assert.equal(calls.toolsRegister, 0);
  assert.equal(calls.systemPromptSection, 0);
  assert.equal(calls.systemPromptAny, 0);
  assert.equal(calls.runtimeContext, 0);
  assert.equal(calls.followup, 0);
  assert.equal(calls.sessionPrompt, 0);
  assert.equal(calls.llmStream, 0);
  assert.equal(calls.llmPrepareCall, 0);
});

test('With connection: RPC + SSE routes, 3 static doc tools, and single pre-step hook mount; 0 systemPrompt, 0 system-prompt/assemble, 0 LLM calls (including handoff)', async () => {
  const { ctx, calls } = spyCtx({ withConnection: true });
  const plugin = new DshSlate(ctx, { refreshSeconds: 30, dockDetails: true });
  assert.deepEqual(calls.fetchRegister.sort(), ['/api/dsh-slate/events', '/api/dsh-slate/rpc']);
  assert.equal(calls.toolsRegister, 3);
  assert.deepEqual(calls.registeredToolNames, ['slate_propose', 'slate_record', 'slate_init']);
  assert.equal(calls.systemPromptSection, 0);
  assert.equal(calls.systemPromptAny, 0);
  assert.equal(calls.runtimeContext, 0);
  assert.equal(calls.followup, 0);
  assert.equal(calls.sessionPrompt, 0);
  assert.equal(calls.llmStream, 0);
  assert.equal(calls.llmPrepareCall, 0);
  assert.equal(calls.on.includes('system-prompt/assemble'), false);
  // Settings hot reload, the optional Strata fold event (SPEC §3.2) and the reminder hooks
  // (§2.4.1): pre-step is prepended (outermost, sees Strata's decision first). Delivery
  // waits on every agent's idle (global, user 2026-12-03) and drops waits of a gone agent.
  assert.deepEqual(calls.on, ['loader/volatile-update', 'strata/fold-landed', 'agent/pre-step:prepend', 'tools/post-execute', 'agent/turn-stopping', 'agent/created', 'agent/status:global', 'agent/disposed:global', 'session/disposed:global']);
  assert.equal(calls.on.some((n) => n.startsWith('approval/request')), false, 'X18: no Host approval responder');

  // Execute a real managed-project first-turn handoff through pre-step: still 0 llm.stream / llm.prepareCall / prompt calls.
  const pid = 'p1111222233334444';
  await plugin.engine.managedStore.mutateDoc(pid, (doc) => {
    doc.decision.push({ id: 'd1', text: 'Keep handoff zero-LLM', source: 'user-quote', status: 'active', createdAt: 1, updatedAt: 1 });
  });
  const rec = plugin.engine.index.ensure('sess-zt-handoff');
  rec.projectId = pid;
  rec.turn = 1;
  rec.firstUserText = 'Start work';
  const preStep = calls.handlers.get('agent/pre-step')?.[0];
  assert.equal(typeof preStep, 'function');
  const stepResult = await preStep(
    { agent: { id: 'sess-zt-handoff', session: { id: 'sess-zt-handoff', messages: [{ role: 'user', content: 'Start work' }] } } },
    async () => ({ kind: 'enter', messages: [{ role: 'user', content: 'Start work' }] }),
  );
  assert.equal(stepResult.messages.length, 2);
  assert.equal(stepResult.messages[1].source.purpose, 'handoff');
  assert.equal(calls.llmStream, 0);
  assert.equal(calls.llmPrepareCall, 0);
  assert.equal(calls.sessionPrompt, 0);

  plugin.engine?.dispose();
  assert.equal(plugin.settings.refreshSeconds, 30);
  assert.equal(plugin.settings.dockDetails, true);
});

test('config: volatile references are unwrapped and re-read on loader/volatile-update; bad values fall back', () => {
  let current = { refreshSeconds: 10 };
  const volatile = { get: () => current };
  const handlers = new Map();
  const conn = {
    on(name, fn) { handlers.set(name, fn); return () => {}; },
    effect(fn) { return fn(); },
    connection: { fetch: { register() { return () => {}; } } },
  };
  const plugin = new DshSlate({ inject: (_deps, cb) => cb(conn) }, volatile);
  assert.equal(plugin.settings.refreshSeconds, 10);
  current = { refreshSeconds: 7, recentDoneHours: 72, dockEnabled: 'yes' };
  handlers.get('loader/volatile-update')();
  assert.equal(plugin.settings.refreshSeconds, 60, 'out-of-range value falls back to default');
  assert.equal(plugin.settings.recentDoneHours, 72);
  assert.equal(plugin.settings.dockEnabled, true);
  assert.doesNotThrow(() => new DshSlate({}, null));
  assert.doesNotThrow(() => new DshSlate(null, undefined));
});

test('cordis.patch.yml config defaults equal DEFAULT_SETTINGS', async () => {
  const { DEFAULT_SETTINGS } = await import('../src/settings.js');
  const yml = await readFile(join(ROOT, 'cordis.patch.yml'), 'utf8');
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    assert.match(yml, new RegExp(`^\\s+${key}: ${value}$`, 'm'), `patch default for ${key}`);
  }
});

test('static: X1 / X2 (write-tools whitelist) / X18 / X20 / X22-X24 hold in Host and Client code', async () => {
  const { checkRemindGates } = await import('../scripts/remind-gates.mjs');
  const files = ['index.js'];
  for (const dir of ['src', 'lib']) {
    const walk = async (rel) => {
      for (const ent of await readdir(join(ROOT, rel), { withFileTypes: true })) {
        const p = join(rel, ent.name);
        if (ent.isDirectory()) await walk(p);
        else if (/\.(?:m?js)$/.test(ent.name)) files.push(p);
      }
    };
    await walk(dir);
  }
  const sources = [];
  for (const rel of files) {
    const text = await readFile(join(ROOT, rel), 'utf8');
    assert.equal(/project_progress_(?:report|get)/.test(text), false, `${rel}: X1`);
    sources.push([rel, text]);
  }
  assert.deepEqual(checkRemindGates(sources), []);
});

// ---- M8: the reminder hooks are a pass-through until something is wrong (AC-01 unit part) ----
import { remindHost } from './helpers/remind-host.mjs';

async function cleanTurn(h, s) {
  s.turnStart();
  s.user('Fix the cart total');
  const steps = [await s.step()];
  await s.edit('src/cart.js');
  steps.push(await s.step());
  await s.bash('npm test', 0, '12/12 passed');
  steps.push(await s.step());
  s.turnEnd();
  return steps;
}

test('no trigger: pre-step / post-execute return exactly next()\'s result; 0 inject, 0 followup', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a');
    const other = h.session('session-b');
    other.turnStart();
    await other.edit('src/unrelated.js');
    await other.bash('npm run build', 0);
    other.turnEnd();
    const steps = await cleanTurn(h, s);
    for (const st of steps) {
      assert.equal(st.unchanged, true, 'decision object returned as is');
      assert.equal(st.slate.length, 0);
    }
    const post = await s.postExecute({ name: 'bash', callId: 'x' }, { value: { kind: 'bash', exitCode: 0 }, isError: false });
    assert.equal(post, null, 'post-execute result returned as is');
    assert.equal(s.agent.inbox.length + s.agent.woke.length + other.agent.inbox.length, 0);
    assert.equal(h.reminders.stats.reminded, 0);
    assert.equal(h.log().length, 0);
    assert.equal(h.calls.steer + h.calls.send, 0);
  } finally {
    await h.close();
  }
});

test('trigger: exactly one notice is appended, at the end, with the declaration first', async () => {
  const h = await remindHost({ settings: { remindLevel: 'restrained' } });
  try {
    const s = h.session('session-a');
    s.turnStart();
    s.user('Fix the cart total');
    await s.step();
    await s.bash('npm test -- --a', 1);
    await s.bash('npm test -- --b', 1);
    await s.bash('npm test -- --c', 1);
    s.turnEnd();
    // loop reminder sent to the (now idle) session under restrained: queued, delivered with its next turn
    assert.equal(s.agent.inbox.length, 1);
    assert.equal(s.agent.woke.length, 0, 'standard never wakes an idle session');
    s.turnStart();
    const st = await s.step();
    assert.equal(st.slate.length, 1);
    assert.equal(st.decision.messages.at(-1).source.kind, 'dsh-slate');
    assert.equal(st.decision.messages.at(-1).source.form, 'notice');
    assert.match(st.decision.messages.at(-1).content[0].text, /^\[Slate auto-reminder, not from the user\]\n/);
    assert.equal(h.calls.steer + h.calls.send, 0);
  } finally {
    await h.close();
  }
});

test('level off (setting, switch or DSH_SLATE_REMINDERS=off): a triggering script appends nothing', async () => {
  for (const opts of [{ settings: { remindLevel: 'off' } }, { settings: { remindEnabled: false } }, { env: { DSH_SLATE_REMINDERS: 'off' } }]) {
    const h = await remindHost(opts);
    try {
      const s = h.session('session-a');
      s.turnStart();
      const a = await s.step();
      await s.edit('src/cart.js');
      s.turnEnd();
      s.turnStart();
      const b = await s.step();
      assert.equal(a.unchanged && b.unchanged, true, JSON.stringify(opts));
      assert.equal(s.agent.inbox.length + s.agent.woke.length, 0);
      assert.equal(h.log().length, 0, 'off writes no reminder log');
      assert.equal(h.snapshot().settings.remind.enabled, false);
    } finally {
      await h.close();
    }
  }
});

// ---- M4: config section (SPEC §4.9.3 / FR-16) ----
// lib/config.js needs `@deepseek-ai/schemastery`, which the Host provides at run
// time. Here it is resolved from this checkout, or else from a sibling DSH-Strata
// checkout; with neither, the schema checks are skipped (the fallback test still runs).
import { createRequire, registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function findSchemastery() {
  try {
    return createRequire(join(ROOT, 'package.json')).resolve('@deepseek-ai/schemastery');
  } catch {}
  for (const base of [resolve(ROOT, '..', '..', '..', '..', '..', 'DSH-Strata'), resolve(ROOT, '..', '..', 'DSH-Strata')]) {
    if (!existsSync(join(base, 'node_modules', '@deepseek-ai', 'schemastery'))) continue;
    try {
      return createRequire(join(base, 'package.json')).resolve('@deepseek-ai/schemastery');
    } catch {}
  }
  return null;
}

async function loadConfig() {
  const target = findSchemastery();
  if (!target) return null;
  if (typeof registerHooks === 'function') {
    registerHooks({
      resolve(specifier, context, next) {
        if (specifier === '@deepseek-ai/schemastery') return { url: pathToFileURL(target).href, shortCircuit: true };
        return next(specifier, context);
      },
    });
  }
  return (await import('../lib/config.js')).Config;
}

test('config: lib/config.js schema has the patch defaults, the allowed choices, and is volatile', async (t) => {
  const { DEFAULT_SETTINGS, REFRESH_SECONDS_CHOICES, RECENT_DONE_HOURS_CHOICES } = await import('../src/settings.js');
  const Config = await loadConfig();
  if (!Config) {
    t.skip('@deepseek-ai/schemastery not resolvable here');
    return;
  }
  const { unwrapConfig } = await import('../src/settings.js');
  const live = (raw) => unwrapConfig(Config(raw));
  const ref = Config({});
  assert.equal(typeof ref.get, 'function', 'volatile: the plugin receives a live reference, re-read on loader/volatile-update');
  const { resolveSettings } = await import('../src/settings.js');
  assert.deepEqual(resolveSettings(live({})), { ...DEFAULT_SETTINGS }, 'empty config resolves to the defaults');
  const raw = live({});
  for (const key of Object.keys(DEFAULT_SETTINGS)) assert.equal(raw[key], DEFAULT_SETTINGS[key], `schema default for ${key}`);
  assert.equal(raw.remindLoopThreshold, undefined, 'custom keys have no default (follow the level)');
  assert.equal(raw.remindMaxRepeats, undefined);
  assert.equal(Object.keys(raw.remindTypes || {}).length, 0);
  for (const level of ['off', 'restrained', 'standard', 'active']) assert.equal(live({ remindLevel: level }).remindLevel, level);
  for (const action of ['board', 'send', 'spawn']) assert.equal(live({ otherSessionAction: action }).otherSessionAction, action);
  assert.throws(() => live({ remindLevel: 'loud' }));
  assert.throws(() => live({ otherSessionAction: 'fork' }));
  assert.throws(() => live({ remindLoopThreshold: 5 }));
  assert.equal(live({ remindTypes: { gap: false } }).remindTypes.gap, false);
  for (const value of REFRESH_SECONDS_CHOICES) assert.equal(live({ refreshSeconds: value }).refreshSeconds, value);
  for (const value of RECENT_DONE_HOURS_CHOICES) assert.equal(live({ recentDoneHours: value }).recentDoneHours, value);
  assert.throws(() => live({ refreshSeconds: 7 }), 'refreshSeconds outside the choices is rejected');
  assert.throws(() => live({ recentDoneHours: 5 }));
  assert.throws(() => live({ dockDetails: 'yes' }));
  const zhDesc = Config.dict?.dockDetails?.meta?.description;
  if (zhDesc && typeof zhDesc === 'object') assert.match(String(zhDesc.zh || ''), /停留 8 秒/);
});

test('config: the plugin still loads with built-in defaults when lib/config.js cannot load', async () => {
  const source = await readFile(join(ROOT, 'index.js'), 'utf8');
  assert.match(source, /try \{\s*SlateConfig = \(await import\('\.\/lib\/config\.js'\)\)\.Config;\s*\} catch \{\}/);
  const { resolveSettings, DEFAULT_SETTINGS } = await import('../src/settings.js');
  assert.deepEqual(resolveSettings(undefined), { ...DEFAULT_SETTINGS });
  assert.deepEqual(resolveSettings({ get: () => { throw new Error('volatile gone'); } }), { ...DEFAULT_SETTINGS });
});

test('config: the Client never reads configForms outside the settings page (§4.9.3)', async () => {
  const client = await readFile(join(ROOT, 'src', 'client.js'), 'utf8');
  const dock = await readFile(join(ROOT, 'src', 'dock.js'), 'utf8');
  assert.equal(/configForms/.test(client), false);
  assert.equal(/configForms/.test(dock), false);
  const page = await readFile(join(ROOT, 'src', 'settings-page.js'), 'utf8');
  assert.match(page, /ctx\.inject\(\['configForms'\]/);
});

test('config: hot reload listens on the plugin\'s own ctx (the loader never emits on the connection child)', () => {
  let current = { refreshSeconds: 60 };
  const volatile = { get: () => current };
  const rootHandlers = new Map();
  const childHandlers = new Map();
  const disposed = [];
  const conn = {
    on(name, fn) { childHandlers.set(name, fn); return () => {}; },
    effect(fn) { const dispose = fn(); disposed.push(dispose); return dispose; },
    connection: { fetch: { register() { return () => {}; } } },
  };
  const root = {
    on(name, fn) { rootHandlers.set(name, fn); return () => rootHandlers.delete(name); },
    inject: (_deps, cb) => cb(conn),
  };
  const plugin = new DshSlate(root, volatile);
  assert.equal(childHandlers.has('loader/volatile-update'), false, 'not on the inject child');
  assert.equal(typeof rootHandlers.get('loader/volatile-update'), 'function', 'on the root ctx');
  current = { refreshSeconds: 10, dockDetails: true };
  rootHandlers.get('loader/volatile-update')([[]]);
  assert.equal(plugin.settings.refreshSeconds, 10);
  assert.equal(plugin.settings.dockDetails, true);
  disposed.forEach((dispose) => dispose?.());
  assert.equal(rootHandlers.has('loader/volatile-update'), false, 'listener goes away with the connection child');
});
