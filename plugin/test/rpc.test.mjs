import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEmptySnapshot, createRpcDispatcher, registerRpc, RPC_PATH, SSE_PATH } from '../src/rpc.js';
import { DEFAULT_SETTINGS, snapshotSettings } from '../src/settings.js';
import { canonicalizeWorkspacePath, createSlateStore, workspaceKey } from '../src/store.js';
// A made-up key, split so the source never holds a complete token shape.
const FAKE_SK = 'sk-' + 'abcdefghijklmnop1234';

const fixture = JSON.parse(await readFile(new URL('./fixtures/snapshot-v3.json', import.meta.url), 'utf8'));

const RETIRED_ENDPOINTS = [
  'getState', 'updateGoal', 'restoreGoal', 'createTask', 'updateTask', 'restoreTask', 'completeTask',
  'verifyTask', 'archiveTask', 'deleteTask', 'deleteCheck', 'setIssueStatus', 'deleteIssue',
  'attachObservedCheck', 'dismissObservedCheck', 'getCheckOutput', 'getWorkspaceContext',
  'quickInit', 'dispatchFixSession', 'dispatchTaskSession', 'project_progress_report', 'project_progress_get',
  'setGoal', 'clearGoal', 'toString', '__proto__', 'constructor', '',
];

async function withStore(fn) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-slate-rpc-'));
  try {
    return await fn(createSlateStore({ dshHome: root }), root);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

test('placeholder getSnapshot matches the §5.3 / snapshot-v3.json shape with no paths', async () => {
  await withStore(async (store) => {
    const rpc = createRpcDispatcher({ store });
    const res = await rpc('getSnapshot', {});
    assert.equal(res.ok, true);
    const snap = res.value;
    for (const key of ['v', 'revision', 'reconciledAt', 'eventAt', 'settings', 'capabilities', 'projects', 'sessions']) {
      assert.ok(key in snap, `snapshot has ${key}`);
    }
    assert.equal(snap.v, fixture.v);
    assert.deepEqual(Object.keys(snap.settings).sort(), Object.keys(fixture.settings).sort());
    assert.deepEqual(Object.keys(snap.capabilities).sort(), Object.keys(fixture.capabilities).sort());
    assert.deepEqual(snap.settings, snapshotSettings(DEFAULT_SETTINGS));
    assert.deepEqual(snap.projects, []);
    assert.deepEqual(snap.sessions, []);
    assert.deepEqual(createEmptySnapshot({ settings: { refreshSeconds: 10 } }).settings.refreshSeconds, 10);
  });
});

test('retired local-0.2 endpoints and unknown names return slate/unknown-endpoint', async () => {
  await withStore(async (store) => {
    const rpc = createRpcDispatcher({ store });
    for (const endpoint of RETIRED_ENDPOINTS) {
      const res = await rpc(endpoint, { workspacePath: '/etc' });
      assert.deepEqual(res.ok, false, endpoint);
      assert.equal(res.error.code, 'slate/unknown-endpoint', endpoint);
    }
  });
});

test('listLegacy / exportLegacy are gone with the 旧版记录 card (SPEC §2.9.4, user 2026-11-30)', async () => {
  await withStore(async (store) => {
    const rpc = createRpcDispatcher({ store });
    for (const endpoint of ['listLegacy', 'exportLegacy']) {
      const res = await rpc(endpoint, { key: 'a'.repeat(24) });
      assert.equal(res.ok, false, endpoint);
      assert.equal(res.error.code, 'slate/unknown-endpoint', endpoint);
    }
  });
});

test('extraEndpoints extend the table (M2 hook); non-slate errors are reported as slate/internal', async () => {
  await withStore(async (store) => {
    const rpc = createRpcDispatcher({
      store,
      getSnapshot: () => ({ ...createEmptySnapshot(), revision: 7 }),
      extraEndpoints: {
        echo: (payload) => payload,
        boom: () => { throw new Error('kaput'); },
        conflict: () => { const e = new Error('changed'); e.code = 'slate/conflict'; throw e; },
      },
    });
    assert.equal((await rpc('getSnapshot')).value.revision, 7);
    assert.deepEqual((await rpc('echo', { a: 1 })).value, { a: 1 });
    assert.deepEqual((await rpc('echo', [1, 2])).value, {}, 'array payloads are not passed through');
    assert.deepEqual((await rpc('boom')).error, { code: 'slate/internal', message: 'kaput' });
    assert.equal((await rpc('conflict')).error.code, 'slate/conflict');
  });
});

function mockConnCtx() {
  const routes = new Map();
  const disposers = [];
  return {
    routes,
    disposers,
    effect(fn) { const d = fn(); disposers.push(d); return d; },
    connection: {
      fetch: {
        register(def) {
          routes.set(def.path, def);
          return () => routes.delete(def.path);
        },
      },
    },
  };
}

async function readEvents(response, count) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  const events = [];
  while (events.length < count) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const ev = /^event: (.+)$/m.exec(chunk)?.[1];
      const data = /^data: (.+)$/m.exec(chunk)?.[1];
      if (ev) events.push({ ev, data: JSON.parse(data) });
    }
  }
  reader.releaseLock();
  return events;
}

test('registerRpc: POST route (400 on bad body), SSE pushes snapshots, dedupes revisions, cleans up on abort', async () => {
  await withStore(async (store) => {
    const ctx = mockConnCtx();
    const listeners = new Set();
    let revision = 1;
    let unsubscribed = 0;
    registerRpc(ctx, {
      store,
      getSnapshot: () => ({ ...createEmptySnapshot(), revision }),
      subscribe(fn) { listeners.add(fn); return () => { unsubscribed += 1; listeners.delete(fn); }; },
    });
    assert.deepEqual([...ctx.routes.keys()].sort(), [RPC_PATH, SSE_PATH].sort());
    assert.deepEqual(ctx.routes.get(RPC_PATH).methods, ['POST']);
    assert.deepEqual(ctx.routes.get(SSE_PATH).methods, ['GET']);

    const rpcRoute = ctx.routes.get(RPC_PATH);
    const bad = await rpcRoute.fetch(new Request('http://h/api/dsh-slate/rpc', { method: 'POST', body: '{nope' }));
    assert.equal(bad.status, 400);
    const missing = await rpcRoute.fetch(new Request('http://h/api/dsh-slate/rpc', { method: 'POST', body: '{}' }));
    assert.equal(missing.status, 400);
    const ok = await rpcRoute.fetch(new Request('http://h/api/dsh-slate/rpc', { method: 'POST', body: JSON.stringify({ endpoint: 'getSnapshot', payload: {} }) }));
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('cache-control'), 'no-store');
    assert.equal((await ok.json()).value.revision, 1);
    const old = await rpcRoute.fetch(new Request('http://h/api/dsh-slate/rpc', { method: 'POST', body: JSON.stringify({ endpoint: 'getState', payload: {} }) }));
    assert.equal((await old.json()).error.code, 'slate/unknown-endpoint');

    const abort = new AbortController();
    const sse = await ctx.routes.get(SSE_PATH).fetch(new Request('http://h/api/dsh-slate/events?clientId=abc', { signal: abort.signal }));
    assert.equal(sse.headers.get('content-type'), 'text/event-stream; charset=utf-8');
    const first = await readEvents(sse, 1);
    assert.equal(first[0].ev, 'snapshot');
    assert.equal(first[0].data.revision, 1);
    assert.equal(listeners.size, 1);
    const push = [...listeners][0];
    push({ ...createEmptySnapshot(), revision: 1 }); // same revision: not re-sent
    push({ ...createEmptySnapshot(), revision: 2 });
    const second = await readEvents(sse, 1);
    assert.equal(second[0].data.revision, 2);
    abort.abort();
    assert.equal(unsubscribed, 1);
    assert.equal(listeners.size, 0);

    for (const dispose of ctx.disposers) dispose();
    assert.equal(ctx.routes.size, 0);
  });
});

// ---------------------------------------------------------------------------
// M2: §5.2 endpoints on the collection engine (AC-16, AC-19 unit parts)
// ---------------------------------------------------------------------------

const { createSlateEngine } = await import('../index.js');
const { fakeHost, ev } = await import('./helpers/session-log.mjs');
const { DEFAULT_SETTINGS: DEFAULTS } = await import('../src/settings.js');
const { realpath } = await import('node:fs/promises');

async function withEngine(fn) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-rpc-eng-')));
  const repo = join(home, 'repos', 'App');
  await mkdir(repo, { recursive: true });
  const a = { id: 'session-a', header: { cwd: repo } };
  const b = { id: 'session-b', header: { cwd: repo } };
  const host = fakeHost({
    live: [a, b],
    workspaces: [{ id: 'w', path: repo, sessionIds: ['session-a', 'session-b'] }],
    list: [a, b].map((s) => ({ sessionId: s.id, updatedAt: Date.now(), cwd: repo, projections: { values: { title: s.id } } })),
  });
  const dispatched = [];
  const engine = createSlateEngine(host.ctx, {
    getSettings: () => DEFAULTS,
    dshHome: home,
    git: async (cwd, args) => (args[0] === 'rev-parse' ? { stdout: `${repo}\n${repo}/.git`, error: null } : { stdout: '', error: 'failed' }),
    branchOf: async () => ({ branch: 'main' }),
  });
  try {
    await engine.reconciler.run();
    return await fn({ engine, host, a, b, repo, home, dispatched, rpc: createRpcDispatcher({ store: engine.store, getSnapshot: () => engine.hub.current(), extraEndpoints: engine.endpoints }) });
  } finally {
    engine.dispose();
    await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

test('getSessionDetail / getEvidenceOutput: ring buffer, short output, cross-session and forged ids refused (AC-16)', async () => {
  await withEngine(async ({ engine, a, b, rpc }) => {
    const long = `${('line of output with ' + FAKE_SK + '\n').repeat(3000)}[exit code: 1]`;
    for (const e of [ev.turnStart(), ev.bash('c1', 'npm test'), ev.result('c1', long), ev.bash('c2', 'npm run lint'), ev.result('c2', 'ok\n[exit code: 0]'), ev.turnEnd()]) engine.tracker.handleEvent(a, e);
    engine.tracker.handleEvent(b, ev.turnStart());
    const detail = await rpc('getSessionDetail', { sessionId: 'session-a' });
    assert.equal(detail.ok, true);
    assert.equal(detail.value.evidence.length, 2);
    const [lint, testEv] = detail.value.evidence;
    assert.equal(lint.command, 'npm run lint');
    assert.equal(testEv.status, 'failed');
    assert.equal(JSON.stringify(detail.value).includes(FAKE_SK), false);

    const out = await rpc('getEvidenceOutput', { sessionId: 'session-a', evidenceId: testEv.id });
    assert.equal(out.ok, true);
    assert.equal(out.value.truncated, true);
    assert.ok(Buffer.byteLength(out.value.content) <= 64 * 1024);
    assert.ok(out.value.bytes > 64 * 1024);
    assert.equal(out.value.content.includes(FAKE_SK), false, 'output is redacted');
    const short = await rpc('getEvidenceOutput', { sessionId: 'session-a', evidenceId: lint.id });
    assert.deepEqual(short.value, { content: 'ok\n[exit code: 0]', bytes: 17, truncated: false });

    assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-b', evidenceId: testEv.id })).error.code, 'slate/evidence-not-found', 'cross-session id');
    assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-a', evidenceId: 'e0000000000000000' })).error.code, 'slate/evidence-not-found');
    assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-a', evidenceId: '../../etc/passwd' })).error.code, 'slate/invalid-params');
    assert.equal((await rpc('getSessionDetail', { sessionId: 'session-nope' })).error.code, 'slate/session-not-found');
    assert.equal((await rpc('getSessionDetail', { sessionId: { $ne: 1 } })).error.code, 'slate/invalid-params');
    assert.equal((await rpc('getSessionDetail', { workspacePath: '/etc' })).error.code, 'slate/invalid-params', 'clients cannot pass paths');
  });
});

test('cold output: the tool/result is read back from the session log by call id', async () => {
  const { writeSessionLog } = await import('./helpers/session-log.mjs');
  const home = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-rpc-cold-')));
  try {
    const repo = join(home, 'repos', 'Cold');
    await mkdir(repo, { recursive: true });
    const t = Date.now() - 3600e3;
    const big = `${'x'.repeat(500)}\n[exit code: 2]`;
    await writeSessionLog(home, repo, 'session-c', [ev.turnStart(1, t), ev.bash('k', 'make test', t), ev.result('k', big, { time: t }), ev.turnEnd({ kind: 'completed' }, t)]);
    const host = fakeHost({ workspaces: [{ id: 'w', path: repo, sessionIds: ['session-c'] }], list: [{ sessionId: 'session-c', updatedAt: t, cwd: repo, projections: { values: {} } }] });
    const engine = createSlateEngine(host.ctx, { getSettings: () => DEFAULTS, dshHome: home, git: async () => ({ stdout: '', error: 'failed' }), branchOf: async () => ({}) });
    await engine.reconciler.run();
    const detail = await engine.endpoints.getSessionDetail({ sessionId: 'session-c' });
    assert.equal(detail.evidence[0].source, 'log');
    const out = await engine.endpoints.getEvidenceOutput({ sessionId: 'session-c', evidenceId: detail.evidence[0].id });
    assert.equal(out.content, big);
    engine.dispose();
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

// 0.2.3 (SPEC §5.6, probe Q): the host's truncation notice names a temp file; no RPC result or
// fix prompt carries that path.
const HOST_PATH = '/var/folders/aa/bb1234/T/dsh-tool-results/call_x.txt';
const hostNotice = (n) => `(Omitted ${n} bytes. Full formatted result stored at: ${HOST_PATH})`;
const KEPT_NOTICE = (n) => `(Omitted ${n} bytes. Full formatted result stored at: [host temp file])`;
// node:test prints the failing file as a file:// URI; under a temp directory the whole URI is hidden.
const FILE_URI_LINE = '    at TestContext.<anonymous> (file:///private/var/folders/aa/bb1234/T/dsh-w/test/a.test.mjs:3:1)';
const KEPT_FILE_URI_LINE = '    at TestContext.<anonymous> ([temp path]:3:1)';

test('host temp path: getSessionDetail and getEvidenceOutput (ring buffer, short output) carry the placeholder only', async () => {
  await withEngine(async ({ engine, a, rpc }) => {
    // Longer than the short-output limit, within the ring buffer's 64 KiB.
    const long = `${'not ok - case failed with a long reason\n'.repeat(400)}${FILE_URI_LINE}\n${hostNotice(14512)}\n[exit code: 1]`;
    const short = `${hostNotice(42)}\n[exit code: 1]`;
    for (const e of [ev.turnStart(), ev.bash('c1', 'npm test'), ev.result('c1', long), ev.bash('c2', 'npm run lint'), ev.result('c2', short), ev.turnEnd()]) engine.tracker.handleEvent(a, e);
    const detail = await rpc('getSessionDetail', { sessionId: 'session-a' });
    assert.equal(JSON.stringify(detail.value).includes('/var/folders'), false, JSON.stringify(detail.value));
    const [lint, testEv] = detail.value.evidence;
    assert.ok(testEv.summary.endsWith(`${KEPT_NOTICE(14512)} [exit code: 1]`), testEv.summary);
    const ring = await rpc('getEvidenceOutput', { sessionId: 'session-a', evidenceId: testEv.id });
    assert.equal(engine.index.get('session-a').evidence.find((e) => e.id === testEv.id).output, undefined, 'long output lives in the ring buffer');
    assert.equal(ring.value.truncated, false);
    assert.ok(ring.value.content.endsWith(`${KEPT_NOTICE(14512)}\n[exit code: 1]`), ring.value.content.slice(-200));
    assert.equal(ring.value.content.includes('/var/folders'), false);
    assert.equal(ring.value.content.includes('file://'), false);
    assert.ok(ring.value.content.includes(`\n${KEPT_FILE_URI_LINE}\n`), 'file:// URI under a temp directory replaced whole, line:col kept');
    const shortOut = await rpc('getEvidenceOutput', { sessionId: 'session-a', evidenceId: lint.id });
    assert.equal(typeof engine.index.get('session-a').evidence.find((e) => e.id === lint.id).output, 'string', 'short output is kept on the evidence');
    assert.equal(shortOut.value.content, `${KEPT_NOTICE(42)}\n[exit code: 1]`);
  });
});

test('host temp path: cold output read back from the session log carries the placeholder only', async () => {
  const { writeSessionLog } = await import('./helpers/session-log.mjs');
  const home = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-rpc-cold-tmp-')));
  try {
    const repo = join(home, 'repos', 'Cold');
    await mkdir(repo, { recursive: true });
    const t = Date.now() - 3600e3;
    const big = `${'x'.repeat(500)}\n${hostNotice(14512)}\n[exit code: 2]`;
    await writeSessionLog(home, repo, 'session-c', [ev.turnStart(1, t), ev.bash('k', 'make test', t), ev.result('k', big, { time: t }), ev.turnEnd({ kind: 'completed' }, t)]);
    const host = fakeHost({ workspaces: [{ id: 'w', path: repo, sessionIds: ['session-c'] }], list: [{ sessionId: 'session-c', updatedAt: t, cwd: repo, projections: { values: {} } }] });
    const engine = createSlateEngine(host.ctx, { getSettings: () => DEFAULTS, dshHome: home, git: async () => ({ stdout: '', error: 'failed' }), branchOf: async () => ({}) });
    await engine.reconciler.run();
    const detail = await engine.endpoints.getSessionDetail({ sessionId: 'session-c' });
    assert.equal(detail.evidence[0].source, 'log');
    assert.equal(JSON.stringify(detail).includes('/var/folders'), false);
    const out = await engine.endpoints.getEvidenceOutput({ sessionId: 'session-c', evidenceId: detail.evidence[0].id });
    assert.equal(out.content, `${'x'.repeat(500)}\n${KEPT_NOTICE(14512)}\n[exit code: 2]`);
    engine.dispose();
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('host temp path: a v1 sessions cache (summaries from before 0.2.3) is discarded and rebuilt from the log', async () => {
  const { writeSessionLog } = await import('./helpers/session-log.mjs');
  const { SESSIONS_CACHE_VERSION } = await import('../src/reconcile.js');
  assert.equal(SESSIONS_CACHE_VERSION, 2);
  const home = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-rpc-cache-')));
  try {
    const repo = join(home, 'repos', 'Cached');
    await mkdir(repo, { recursive: true });
    const t = Date.now() - 3600e3;
    await writeSessionLog(home, repo, 'session-k', [ev.turnStart(1, t), ev.bash('k', 'npm test', t), ev.result('k', `${hostNotice(42)}\n[exit code: 1]`, { time: t }), ev.turnEnd({ kind: 'completed' }, t)]);
    const host = fakeHost({ workspaces: [{ id: 'w', path: repo, sessionIds: ['session-k'] }], list: [{ sessionId: 'session-k', updatedAt: t, cwd: repo, projections: { values: {} } }] });
    const open = async () => {
      const engine = createSlateEngine(host.ctx, { getSettings: () => DEFAULTS, dshHome: home, git: async () => ({ stdout: '', error: 'failed' }), branchOf: async () => ({}) });
      await engine.reconciler.run();
      return engine;
    };
    const first = await open();
    const cachePath = first.store.paths.sessionsCachePath;
    first.dispose();
    const written = JSON.parse(await readFile(cachePath, 'utf8'));
    assert.equal(written.cacheVersion, 2);
    assert.equal(JSON.stringify(written).includes('/var/folders'), false, 'the rebuilt cache holds no temp path');

    // The same cache as 0.2.2 wrote it: summary with the path, unchanged fingerprints.
    const stale = structuredClone(written);
    stale.sessions['session-k'].evidence[0].summary = `${hostNotice(42)} [exit code: 1]`;
    const summaryOf = async (cache) => {
      await writeFile(cachePath, JSON.stringify(cache));
      const engine = await open();
      const s = (await engine.endpoints.getSessionDetail({ sessionId: 'session-k' })).evidence[0].summary;
      engine.dispose();
      return s;
    };
    assert.ok((await summaryOf({ ...stale, cacheVersion: 2 })).includes('/var/folders'), 'control: a current-version cache is trusted as is');
    const rebuilt = await summaryOf({ ...stale, cacheVersion: 1 });
    assert.equal(rebuilt.includes('/var/folders'), false, rebuilt);
    assert.ok(rebuilt.includes(KEPT_NOTICE(42)), rebuilt);
    assert.equal(JSON.parse(await readFile(cachePath, 'utf8')).cacheVersion, 2, 'rewritten at the new version');
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

// M13 (0.2.3, AC-37): after a restart only the last turn's checks are in the session's
// evidence; an earlier turn's evidence id is looked up in the log.
test('M13 / AC-37: getEvidenceOutput reads an earlier turn\'s output from the log after a restart, redacted', async () => {
  const { writeSessionLog } = await import('./helpers/session-log.mjs');
  const { createColdLog } = await import('../src/coldlog.js');
  const { evidenceId } = await import('../src/state-machine.js');
  const home = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-rpc-hist-')));
  try {
    const repo = join(home, 'repos', 'Hist');
    await mkdir(repo, { recursive: true });
    const t = Date.now() - 3600e3;
    const turn1 = `not ok 1 - login rejects a bad password\n  token: ${FAKE_SK}\n  home ${home}/repos/Hist/src/login.js\n${FILE_URI_LINE}\n${hostNotice(14512)}\n[exit code: 1]`;
    const huge = `${'y'.repeat(70 * 1024)}\n[exit code: 1]`;
    await writeSessionLog(home, repo, 'session-h', [
      ev.turnStart(1, t), ev.bash('t1', 'npm test', t), ev.result('t1', turn1, { time: t }), ev.turnEnd({ kind: 'completed' }, t, 1),
      ev.turnStart(2, t), ev.bash('t2', 'npm test -- --big', t), ev.result('t2', huge, { time: t }), ev.turnEnd({ kind: 'completed' }, t, 2),
      ev.turnStart(3, t), ev.bash('t3', 'npm run lint', t), ev.result('t3', 'clean\n[exit code: 0]', { time: t }), ev.turnEnd({ kind: 'completed' }, t, 3),
    ], { perFrame: 1 });
    await writeSessionLog(home, repo, 'session-o', [ev.turnStart(1, t), ev.bash('o1', 'npm test', t), ev.result('o1', 'other\n[exit code: 0]', { time: t }), ev.turnEnd({ kind: 'completed' }, t)]);
    const host = fakeHost({
      workspaces: [{ id: 'w', path: repo, sessionIds: ['session-h', 'session-o'] }],
      list: ['session-h', 'session-o'].map((sessionId) => ({ sessionId, updatedAt: t, cwd: repo, projections: { values: {} } })),
    });
    const cold = createColdLog();
    let lookups = 0;
    const coldlog = { ...cold, findEvidenceCall: (...args) => { lookups += 1; return cold.findEvidenceCall(...args); } };
    let clock = Date.now();
    const engine = createSlateEngine(host.ctx, { getSettings: () => DEFAULTS, dshHome: home, coldlog, now: () => clock, git: async () => ({ stdout: '', error: 'failed' }), branchOf: async () => ({}) });
    try {
      await engine.reconciler.run();
      const rec = engine.index.get('session-h');
      const turn1Id = evidenceId('session-h', 't1');
      assert.deepEqual(rec.evidence.map((e) => e.callId), ['t3'], 'only the last turn is replayed');
      const rpc = createRpcDispatcher({ store: engine.store, getSnapshot: () => engine.hub.current(), extraEndpoints: engine.endpoints });

      const out = await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: turn1Id });
      assert.equal(out.ok, true, JSON.stringify(out));
      assert.ok(out.value.content.includes('login rejects a bad password'));
      assert.equal(out.value.content.includes(FAKE_SK), false, 'token redacted');
      assert.equal(out.value.content.includes('/var/folders'), false, 'no host temp path');
      assert.equal(out.value.content.includes(home), false, 'no absolute home path');
      assert.ok(out.value.content.includes(KEPT_NOTICE(14512)));
      assert.equal(out.value.content.includes('file://'), false, 'no file:// URI to a temp directory');
      assert.ok(out.value.content.includes(`\n${KEPT_FILE_URI_LINE}\n`), 'file:// URI replaced whole, line:col kept');
      assert.equal(out.value.truncated, false);

      clock += 1000;
      const big = await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: evidenceId('session-h', 't2') });
      assert.equal(big.value.truncated, true, '> 64 KiB is cut');
      assert.ok(Buffer.byteLength(big.value.content) <= 64 * 1024);

      // Forged and cross-session ids: not found; the miss is remembered for 10 minutes.
      clock += 1000;
      const forged = 'e0123456789abcdef';
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: forged })).error.code, 'slate/evidence-not-found');
      clock += 1000;
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: evidenceId('session-o', 'o1') })).error.code, 'slate/evidence-not-found', 'cross-session id');
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-o', evidenceId: turn1Id })).error.code, 'slate/evidence-not-found', 'cross-session id');
      const n = lookups;
      clock += 5 * 60e3;
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: forged })).error.code, 'slate/evidence-not-found');
      assert.equal(lookups, n, 'within 10 minutes the miss is answered without decoding');
      clock += 6 * 60e3;
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: forged })).error.code, 'slate/evidence-not-found');
      assert.equal(lookups, n + 1, 'after 10 minutes it is looked up again');

      // At most 2 log lookups a second per client.
      clock += 1000;
      const codes = [];
      for (let i = 0; i < 3; i += 1) codes.push((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: `e${String(i).repeat(16)}`, clientId: 'w1' })).error.code);
      assert.deepEqual(codes, ['slate/evidence-not-found', 'slate/evidence-not-found', 'slate/rate-limited'], 'over the limit is its own code, so the Client can retry it');
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: 'e3333333333333333', clientId: 'w2' })).error.code, 'slate/evidence-not-found', 'another client has its own budget');
      // 0.2.3 (Y2): window A spent its budget; window B's first read of a real early turn
      // still comes back, and A's next read in the same second is rate-limited, not unavailable.
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: turn1Id, clientId: 'w3' })).ok, true, 'window B reads while window A is limited');
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: turn1Id, clientId: 'w1' })).error.code, 'slate/rate-limited');
      clock += 1000;
      assert.equal((await rpc('getEvidenceOutput', { sessionId: 'session-h', evidenceId: turn1Id, clientId: 'w1' })).ok, true, 'next second: allowed again');

      // Endpoints other than getEvidenceOutput still accept only the session's own evidence.
      assert.equal((await rpc('dispatchFix', { sessionId: 'session-h', evidenceId: turn1Id })).error.code, 'slate/evidence-not-found');
    } finally {
      engine.dispose();
    }
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('host temp path: fix in a new session and fix in place (send and preview) carry the placeholder only', async () => {
  await withEngine(async ({ engine, host, a, rpc }) => {
    const out = `FAIL test/a.test.js\n${hostNotice(42)}\nsee /tmp/dsh/log.txt\n[exit code: 1]`;
    for (const e of [ev.turnStart(), ev.bash('c', 'npm test'), ev.result('c', out), ev.turnEnd()]) engine.tracker.handleEvent(a, e);
    const fix = await rpc('dispatchFix', { sessionId: 'session-a' });
    assert.equal(fix.ok, true, JSON.stringify(fix));
    const fixPrompt = host.state.invokes.find((r) => r.method === 'prompt').args.request.content[0].text;
    assert.ok(fixPrompt.includes(KEPT_NOTICE(42)), fixPrompt);
    assert.equal(/\/var\/folders|\/tmp\//.test(fixPrompt), false, fixPrompt);

    // The summary fallback (output unreadable: a short output not on the evidence, no log) is clean too.
    const rec = engine.index.get('session-a');
    const ev0 = rec.evidence.at(-1);
    delete ev0.output;
    const before = host.state.invokes.length;
    await rpc('dispatchFix', { sessionId: 'session-a', evidenceId: ev0.id });
    const fallback = host.state.invokes.slice(before).find((r) => r.method === 'prompt').args.request.content[0].text;
    assert.equal(/\/var\/folders|\/tmp\//.test(fallback), false, fallback);

    ev0.output = out; // as an older record could hold it: the prompt is cleaned at the boundary
    const preview = await rpc('dispatchFixInPlace', { sessionId: 'session-a', preview: true, locale: 'en' });
    assert.equal(preview.ok, true, JSON.stringify(preview));
    assert.equal(/\/var\/folders|\/tmp\//.test(preview.value.prompt), false, preview.value.prompt);
    assert.ok(preview.value.prompt.includes('[host temp file]'), preview.value.prompt);
    const sentBefore = host.state.invokes.length;
    const sent = await rpc('dispatchFixInPlace', { sessionId: 'session-a', locale: 'en' });
    assert.equal(sent.ok, true, JSON.stringify(sent));
    const inPlace = host.state.invokes.slice(sentBefore).find((r) => r.method === 'prompt').args.request.content[0].text;
    assert.equal(/\/var\/folders|\/tmp\//.test(inPlace), false, inPlace);
    assert.equal(inPlace, preview.value.prompt);
  });
});

test('hidden temp path (0.2.3): the fix prompts say once that the command\'s temp path is hidden; preview equals send; a plain command gets no note', async () => {
  const FRESH = '命令里的临时目录路径已隐去（显示为 [temp path]），这类临时路径通常已失效；请在项目里找到对应的测试命令，或按需新建临时目录后再跑。';
  const HERE = {
    zh: '命令里的临时目录路径已隐去（显示为 [temp path]）；请用你在本会话里实际跑过的原命令。',
    en: 'The temp-directory path in this command is hidden (shown as [temp path]); use the original command you ran in this session.',
  };
  for (const [cmd, expected] of [['node /tmp/dsh-x/check.test.mjs', 1], ['npm test', 0]]) {
    await withEngine(async ({ engine, host, a, rpc }) => {
      for (const e of [ev.turnStart(), ev.bash('c', cmd), ev.result('c', 'FAIL\n[exit code: 1]'), ev.turnEnd()]) engine.tracker.handleEvent(a, e);
      const fix = await rpc('dispatchFix', { sessionId: 'session-a' });
      assert.equal(fix.ok, true, JSON.stringify(fix));
      const fixPrompt = host.state.invokes.find((r) => r.method === 'prompt').args.request.content[0].text;
      assert.equal(fixPrompt.includes('/tmp/'), false, fixPrompt);
      assert.equal(fixPrompt.split(FRESH).length - 1, expected, fixPrompt);
      for (const locale of ['en', 'zh']) {
        const preview = await rpc('dispatchFixInPlace', { sessionId: 'session-a', preview: true, locale });
        assert.equal(preview.ok, true, JSON.stringify(preview));
        assert.equal(preview.value.prompt.split(HERE[locale]).length - 1, expected, preview.value.prompt);
        if (expected) assert.ok(preview.value.prompt.includes(`node [temp path]\n${HERE[locale]}\n`), preview.value.prompt);
      }
      const preview = await rpc('dispatchFixInPlace', { sessionId: 'session-a', preview: true, locale: 'en' });
      const before = host.state.invokes.length;
      await rpc('dispatchFixInPlace', { sessionId: 'session-a', locale: 'en' });
      assert.equal(host.state.invokes.slice(before).find((r) => r.method === 'prompt').args.request.content[0].text, preview.value.prompt);
    });
  }
});

test('refresh is limited to once per 3 s per client; presence validates clientId; saveMilestone is Phase 2', async () => {
  await withEngine(async ({ engine, rpc }) => {
    const first = await rpc('refresh', { clientId: 'win-1' });
    assert.deepEqual(first.value, { accepted: true });
    assert.deepEqual((await rpc('refresh', { clientId: 'win-1' })).value, { accepted: false });
    assert.deepEqual((await rpc('refresh', { clientId: 'win-2' })).value, { accepted: true });
    assert.deepEqual((await rpc('presence', { clientId: 'win-1', visible: true })).value, {});
    assert.equal(engine.presence.anyVisible(), true);
    await rpc('presence', { clientId: 'win-1', visible: false });
    assert.equal(engine.presence.anyVisible(), false);
    assert.equal((await rpc('presence', { clientId: '../x', visible: true })).error.code, 'slate/invalid-params');
    assert.equal((await rpc('saveMilestone', { sessionId: 'session-a' })).error.code, 'slate/unavailable');
  });
});

test('dispatchFix / dispatchSession: validated targets, redacted prompts, session/prompt only through dispatch.js', async () => {
  await withEngine(async ({ engine, host, a, b, rpc }) => {
    for (const e of [ev.turnStart(), ev.bash('c', 'API_TOKEN=supersecret npm test'), ev.result('c', 'fail with ghp_abcdefghijklmnopqrstuvwxyz\n[exit code: 1]'), ev.turnEnd()]) engine.tracker.handleEvent(a, e);
    engine.tracker.handleEvent(b, ev.turnStart());
    const fix = await rpc('dispatchFix', { sessionId: 'session-a' });
    assert.equal(fix.ok, true, JSON.stringify(fix));
    assert.equal(fix.value.sessionId, 'session-created-1');
    const create = host.state.invokes.find((r) => r.method === 'create');
    assert.deepEqual(create.args.request, { workspaceId: 'w' }, 'workspaceId preferred over cwd');
    const prompt = host.state.invokes.find((r) => r.method === 'prompt').args.request.content[0].text;
    assert.match(prompt, /npm test/);
    assert.equal(/supersecret|ghp_abcdefghijklmnop|project_progress/.test(prompt), false);

    const pid = engine.hub.current().sessions.find((s) => s.id === 'session-a').projectId;
    assert.equal((await rpc('dispatchSession', { projectId: pid, brief: '' })).error.code, 'slate/invalid-params');
    assert.equal((await rpc('dispatchSession', { projectId: pid, brief: 'x'.repeat(2001) })).error.code, 'slate/invalid-params');
    assert.equal((await rpc('dispatchSession', { projectId: pid, brief: 'go', targetSessionId: 'session-b' })).error.code, 'slate/session-busy', 'running target refused');
    assert.equal((await rpc('dispatchSession', { projectId: pid, brief: 'go', targetSessionId: 'session-zzz' })).error.code, 'slate/session-not-found');
    engine.tracker.handleEvent(b, ev.turnEnd());
    const reuse = await rpc('dispatchSession', { projectId: pid, brief: 'Write the changelog', targetSessionId: 'session-b' });
    assert.deepEqual(reuse.value, { sessionId: 'session-b', reused: true });
    const fresh = await rpc('dispatchSession', { projectId: pid, brief: 'New thing' });
    assert.deepEqual(fresh.value, { sessionId: 'session-created-1', reused: false });
  });
});

test('dispatchSession resume (§4.4, M11): interrupted only, fixed request queued to that session, brief ignored, refused while running elsewhere', async () => {
  await withEngine(async ({ engine, host, rpc }) => {
    const pid = engine.hub.current().sessions.find((s) => s.id === 'session-a').projectId;
    const busy = await rpc('dispatchSession', { projectId: pid, targetSessionId: 'session-a', resume: true, brief: '' });
    assert.equal(busy.error.code, 'slate/session-busy', 'not interrupted');
    assert.equal((await rpc('dispatchSession', { projectId: pid, resume: true })).error.code, 'slate/invalid-params', 'needs a target');
    const rec = engine.index.get('session-a');
    rec.state = 'interrupted';
    rec.stateAt = Date.now();
    rec.turnOpen = false;
    const before = host.state.invokes.length;
    const ok = await rpc('dispatchSession', { projectId: pid, targetSessionId: 'session-a', resume: true, brief: 'ignored text', locale: 'zh' });
    assert.deepEqual(ok.value, { sessionId: 'session-a', reused: true });
    const calls = host.state.invokes.slice(before);
    assert.equal(calls.some((r) => r.method === 'create'), false, 'no new session');
    const prompt = calls.find((r) => r.method === 'prompt').args.request;
    assert.equal(prompt.sessionId, 'session-a');
    assert.equal(prompt.mode, 'queue');
    assert.match(prompt.requestId, /^slate-resume-/);
    assert.equal(prompt.content[0].text, '上次运行在中途断了。请先看看做到哪一步（工作区改动和最后的输出），再把没做完的做完，做完跑相关验证。');
    const en = await rpc('dispatchSession', { projectId: pid, targetSessionId: 'session-a', resume: true, locale: 'en' });
    assert.equal(en.ok, true);
    assert.match(host.state.invokes.at(-1).args.request.content[0].text, /^The last run stopped partway/);
    rec.runningElsewhere = true;
    rec.live = false;
    assert.equal((await rpc('dispatchSession', { projectId: pid, targetSessionId: 'session-a', resume: true })).error.code, 'slate/session-elsewhere');
  });
});

test('SSE: one global snapshot stream per window; an open stream counts as a visible client until it closes', async () => {
  await withEngine(async ({ engine }) => {
    const ctx = mockConnCtx();
    registerRpc(ctx, {
      store: engine.store,
      getSnapshot: () => engine.hub.current(),
      subscribe: (send) => engine.hub.subscribe(send),
      extraEndpoints: engine.endpoints,
      onSseOpen: (id) => engine.onSseOpen(id),
    });
    assert.equal(engine.presence.anyVisible(), false);
    const abort = new AbortController();
    const res = await ctx.routes.get(SSE_PATH).fetch(new Request('http://h/api/dsh-slate/events?clientId=win-9', { signal: abort.signal }));
    const [first] = await readEvents(res, 1);
    assert.equal(first.data.v, 3);
    assert.equal(engine.presence.anyVisible(), true);
    assert.equal(engine.hub.subscribers, 1);
    abort.abort();
    assert.equal(engine.presence.anyVisible(), false);
    assert.equal(engine.hub.subscribers, 0);
    for (const dispose of ctx.disposers) dispose();
  });
});

test('Issue #62: getOverlayState projectsList resolves real names, root basename (never raw OS path), and disambiguates duplicates', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'slate-rpc-names-'));
  try {
    const pidNamed = 'p1000000000000001';
    const pidDupA = 'p1000000000000002';
    const pidDupB = 'p1000000000000003';
    const pidRootOnly = 'p1000000000000004';
    const pidAnon = 'p1000000000000005';
    const stateDir = join(dir, 'storages', 'dsh-slate', 'v3', 'state', 'projects');
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(
      join(stateDir, `${pidNamed}.json`),
      JSON.stringify({ schemaVersion: 3, projectId: pidNamed, name: 'Slate-Workbench', kind: 'git' }),
    );

    const { createSlateEngine } = await import('../index.js');
    const engine = createSlateEngine({ get: () => undefined }, { dshHome: dir, now: () => 1700000000000, setTimer: () => null });
    await engine.managedStore.preloadAll();

    // Known project without live name: resolved from v3/state/projects/<id>.json
    engine.projects.set(pidNamed, { kind: 'git', mode: 'auto', goal: null, revision: 0 });
    // Two projects sharing basename with distinct parent folders: disambiguated cleanly without full OS path
    engine.projects.set(pidDupA, { name: 'web-app', kind: 'git', mode: 'auto', repoRoot: '/workspace/team-one/web-app', goal: null, revision: 0 });
    engine.projects.set(pidDupB, { name: 'web-app', kind: 'git', mode: 'auto', repoRoot: '/workspace/team-two/web-app', goal: null, revision: 0 });
    // Root-only project without explicit name: uses folder basename, never raw path
    engine.projects.set(pidRootOnly, { kind: 'git', mode: 'auto', repoRoot: '/workspace/clients/billing-api', goal: null, revision: 0 });
    // Nameless project without root: falls back cleanly to anonymous label
    engine.projects.set(pidAnon, { kind: 'cwd', mode: 'auto', goal: null, revision: 0 });

    const ov = await engine.endpoints.getOverlayState({ projectId: pidNamed });
    const byId = new Map(ov.projects.map((p) => [p.projectId, p.name]));
    assert.equal(byId.get(pidNamed), 'Slate-Workbench');
    assert.equal(byId.get(pidRootOnly), 'billing-api');
    assert.equal(byId.get(pidDupA), 'web-app (team-one)');
    assert.equal(byId.get(pidDupB), 'web-app (team-two)');
    assert.equal(byId.get(pidAnon), 'Project 000005');
    assert.equal(JSON.stringify(ov.projects).includes('/workspace/'), false, 'never leak full OS paths in overlay projects');
    engine.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('Issue #62 regressions: path scrubbing in explicit names, Windows docsPath, global disambiguation uniqueness, and O(N+M) scaling', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'slate-rpc-r2-'));
  try {
    const { createSlateEngine } = await import('../index.js');
    const engine = createSlateEngine({ get: () => undefined }, { dshHome: dir, now: () => 1700000000000, setTimer: () => null });
    await engine.managedStore.preloadAll();

    const pidWinName = 'p2000000000000001';
    const pidPosixName = 'p2000000000000002';
    const pidUncName = 'p2000000000000003';
    const pidDriveRoot = 'p2000000000000004';
    const pidWinDocs = 'p2000000000000005';
    const pidWinDriveRel = 'p2000000000000006';
    const pidHiddenOnly = 'p2000000000000007';
    const pidSame6A = 'p3000000001abcdef';
    const pidSame6B = 'p3000000002abcdef';
    const pidLiteralParent = 'p4000000000000001';
    const pidPeerParent = 'p4000000000000002';
    const pidPeerNoParent = 'p4000000000000003';

    engine.projects.set(pidWinName, { name: 'C:\\Users\\bob\\win-app', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidPosixName, { name: '/Users/alice/posix-app', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidUncName, { name: '\\\\fileserver\\share\\unc-app', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidDriveRoot, { name: 'C:\\', kind: 'cwd', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidWinDocs, { kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidWinDriveRel, { name: 'C:secret', kind: 'cwd', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidHiddenOnly, { kind: 'cwd', mode: 'auto', goal: null, revision: 0 });
    const hidRec = engine.index.ensure('sess-hidden-only');
    hidRec.projectId = pidHiddenOnly;
    hidRec.cwd = '/tmp/HiddenFolder';
    hidRec.hidden = true;
    engine.projects.set(pidSame6A, { name: 'dup-6', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidSame6B, { name: 'dup-6', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidLiteralParent, { name: 'app (team)', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidPeerParent, { name: 'app', repoRoot: '/workspace/team/app', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidPeerNoParent, { name: 'app', kind: 'git', mode: 'auto', goal: null, revision: 0 });

    const origGetSnap = engine.managedStore.getSnapshot;
    let snapCalls = 0;
    engine.managedStore.getSnapshot = (pid) => {
      snapCalls += 1;
      if (pid === pidWinDocs) {
        return { projectId: pidWinDocs, meta: { repoRoot: 'C:\\src\\web' }, docsPath: 'C:\\src\\web\\docs' };
      }
      return origGetSnap(pid);
    };

    const ov = await engine.endpoints.getOverlayState({ projectId: pidWinName });
    const byId = new Map(ov.projects.map((p) => [p.projectId, p.name]));
    assert.equal(byId.get(pidWinName), 'win-app');
    assert.equal(byId.get(pidPosixName), 'posix-app');
    assert.equal(byId.get(pidUncName), 'unc-app');
    assert.equal(byId.get(pidDriveRoot), 'Project 000004');
    assert.equal(byId.get(pidWinDocs), 'web', 'Windows docsPath must never resolve to host process CWD');
    assert.equal(byId.get(pidWinDriveRel), 'secret', 'Windows drive-relative path strips drive prefix');
    assert.equal(byId.get(pidHiddenOnly), 'Project 000007', 'Hidden session cwd must not become project display name');
    assert.equal(byId.get(pidLiteralParent), 'app (team)');
    assert.notEqual(byId.get(pidPeerParent), 'app (team)', 'disambiguated name must not collide with literal project name');
    assert.notEqual(byId.get(pidSame6A), byId.get(pidSame6B), 'projects sharing last-6-char ID must stay distinct');
    assert.equal(new Set(ov.projects.map((p) => p.name)).size, ov.projects.length, 'all project display names are globally unique');
    for (const p of ov.projects) {
      assert.equal(p.name.includes('Users'), false, `name '${p.name}' must not leak OS user directory`);
      assert.equal(p.name.includes('\\'), false, `name '${p.name}' must not contain backslash`);
      assert.equal(p.name.includes('/'), false, `name '${p.name}' must not contain forward slash`);
      assert.equal(p.name.includes(':'), false, `name '${p.name}' must not contain drive colon`);
    }

    // P1-1 (R2): stored project name from v3/state/projects/<id>.json must also be scrubbed from overlay body
    const { mkdirSync, writeFileSync } = await import('node:fs');
    const pidStored = 'p6000000000000001';
    const stateDir = join(dir, 'storages', 'dsh-slate', 'v3', 'state', 'projects');
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(
      join(stateDir, `${pidStored}.json`),
      JSON.stringify({ schemaVersion: 3, projectId: pidStored, name: 'ClientSecret', kind: 'git' }),
    );
    await engine.managedStore.mutateDoc(pidStored, (doc) => {
      doc.spec.push({ id: 'sp-stored-1', text: 'Fix ClientSecret', status: 'confirmed', at: 1700000000000 });
    });
    engine.projects.set(pidStored, { kind: 'git', mode: 'auto', goal: null, revision: 0 });
    const storedOv = await engine.endpoints.getOverlayState({ projectId: pidStored });
    assert.equal(storedOv.projects.find((p) => p.projectId === pidStored)?.name, 'ClientSecret');
    assert.equal(storedOv.doc.spec[0]?.text, 'Fix [project]', 'stored project name must be scrubbed from overlay doc body');

    // R3 P1-3: when in-memory name differs from persisted v3/state/projects/<id>.json name, persisted takes display priority and BOTH are scrubbed
    const pidConflictName = 'p6000000000000002';
    writeFileSync(
      join(stateDir, `${pidConflictName}.json`),
      JSON.stringify({ schemaVersion: 3, projectId: pidConflictName, name: 'PersistedSecret', kind: 'git' }),
    );
    await engine.managedStore.mutateDoc(pidConflictName, (doc) => {
      doc.spec.push({ id: 'sp-conflict-1', text: 'Fix PersistedSecret and OtherName', status: 'confirmed', at: 1700000000000 });
    });
    engine.projects.set(pidConflictName, { name: 'OtherName', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    const conflictNameOv = await engine.endpoints.getOverlayState({ projectId: pidConflictName });
    assert.equal(conflictNameOv.projects.find((p) => p.projectId === pidConflictName)?.name, 'PersistedSecret');
    assert.equal(conflictNameOv.doc.spec[0]?.text, 'Fix [project] and [project]');

    // R3 P1-2: promoteRuleToMem0 uses the exact same stored-name scrubbing & digest as getOverlayState
    const { ovTextDigest } = await import('../src/ui/overlay-model.js');
    const mem0Dir = mkdtempSync(join(tmpdir(), 'slate-rpc-mem0-r3-'));
    try {
      const mem0StateDir = join(mem0Dir, 'storages', 'dsh-slate', 'v3', 'state', 'projects');
      mkdirSync(mem0StateDir, { recursive: true });
      const pidMem0 = 'p7000000000000001';
      writeFileSync(
        join(mem0StateDir, `${pidMem0}.json`),
        JSON.stringify({ schemaVersion: 3, projectId: pidMem0, name: 'ClientSecret', kind: 'git' }),
      );
      let promotedPayload = null;
      const mem0Engine = createSlateEngine(
        {
          get(name) {
            if (name === 'mem0Sync') {
              return {
                version: 1,
                available: () => true,
                async promoteRule(p) {
                  promotedPayload = p;
                  return { ok: true, event: 'ADD', id: 'mem_r3_1' };
                },
              };
            }
            return undefined;
          },
        },
        { dshHome: mem0Dir, now: () => 1700000000000, setTimer: () => null },
      );
      await mem0Engine.managedStore.preloadAll();
      await mem0Engine.managedStore.addRule(pidMem0, { id: 'r_secret_1', text: 'Fix ClientSecret', source: 'manual', active: true });
      mem0Engine.projects.set(pidMem0, { kind: 'git', mode: 'auto', goal: null, revision: 0 });
      const mem0Ov = await mem0Engine.endpoints.getOverlayState({ projectId: pidMem0 });
      const ovRule = mem0Ov.rules.find((r) => r.id === 'r_secret_1');
      assert.equal(ovRule?.text, 'Fix [project]');
      const promoteRes = await mem0Engine.endpoints.promoteRuleToMem0({
        projectId: pidMem0,
        ruleId: 'r_secret_1',
        expectedTextDigest: ovTextDigest(ovRule.text),
        confirmedByUser: true,
      });
      assert.equal(promoteRes.ok, true, 'promoteRuleToMem0 digest must match scrubbed rule from getOverlayState');
      assert.equal(promotedPayload?.text, 'Fix [project]');

      // R4 P1-1 & P1-2: inactive project persisted name is scrubbed consistently in getOverlayState, addManualRule, and promoteRuleToMem0
      // (including when another recurring group references an inactive project whose name appears in an independent rule)
      const pidInactiveA = 'p7000000000000002';
      const pidInactiveB = 'p7000000000000003';
      writeFileSync(
        join(mem0StateDir, `${pidInactiveB}.json`),
        JSON.stringify({ schemaVersion: 3, projectId: pidInactiveB, name: 'InactiveSecretB', kind: 'git' }),
      );
      await mem0Engine.managedStore.addRule(pidInactiveB, { id: 'r_shared_b', text: 'Always run full checks', source: 'manual', active: true });
      await mem0Engine.managedStore.addRule(pidInactiveA, { id: 'r_shared_a', text: 'Always run full checks', source: 'manual', active: true });
      await mem0Engine.managedStore.addRule(pidInactiveA, { id: 'r_cross_name', text: 'Fix InactiveSecretB', source: 'manual', active: true });
      // Do NOT add pidInactiveA or pidInactiveB to mem0Engine.projects -> inactive projects only in managedStore
      const inactiveOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidInactiveA });
      const inactiveRule = inactiveOv.rules.find((r) => r.id === 'r_cross_name');
      assert.equal(inactiveRule?.text, 'Fix [project]', 'getOverlayState scrubs inactive recurring peer name from independent rule');
      const addManualRes = await mem0Engine.endpoints.addManualRule({ projectId: pidInactiveA, text: 'Also check InactiveSecretB' });
      assert.equal(addManualRes.ok, true);
      assert.equal(addManualRes.rules.find((r) => r.text.includes('Also check'))?.text, 'Also check [project]');
      const promoteCrossRes = await mem0Engine.endpoints.promoteRuleToMem0({
        projectId: pidInactiveA,
        ruleId: 'r_cross_name',
        expectedTextDigest: ovTextDigest(inactiveRule.text),
        confirmedByUser: true,
      });
      assert.equal(promoteCrossRes.ok, true, 'promoteRuleToMem0 digest must match getOverlayState even across inactive recurring peer names');

      // R5 P1-1 & R6 P1-1: path-like persisted names (/clients/ClientSecret, C:\clients\WinSecret, /clients/星河, C:\clients\星河, /clients/North  Star)
      for (const [idx, rawPathName, expectedLabel] of [
        ['4', '/clients/PathClientSecret', 'PathClientSecret'],
        ['5', 'C:\\clients\\PathWinSecret', 'PathWinSecret'],
        ['6', '/clients/星河', '星河'],
        ['7', 'C:\\clients\\星河', '星河'],
        ['8', '/clients/North  Star', 'North Star'],
      ]) {
        const pidPathInactive = `p700000000000000${idx}`;
        writeFileSync(
          join(mem0StateDir, `${pidPathInactive}.json`),
          JSON.stringify({ schemaVersion: 3, projectId: pidPathInactive, name: rawPathName, kind: 'git' }),
        );
        const rid = `r_path_${idx}`;
        await mem0Engine.managedStore.addRule(pidPathInactive, { id: rid, text: `Fix ${expectedLabel}`, source: 'manual', active: true });
        const pathOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidPathInactive });
        const pathRule = pathOv.rules.find((r) => r.id === rid);
        assert.equal(pathRule?.text, 'Fix [project]', `${rawPathName} must be scrubbed from overlay rule`);
        const pathPromoteRes = await mem0Engine.endpoints.promoteRuleToMem0({
          projectId: pidPathInactive,
          ruleId: rid,
          expectedTextDigest: ovTextDigest(pathRule.text),
          confirmedByUser: true,
        });
        assert.equal(pathPromoteRes.ok, true, `promoteRuleToMem0 succeeds for ${rawPathName}`);
        assert.equal(promotedPayload?.text, 'Fix [project]', `Mem0 receives scrubbed text for ${rawPathName}`);
      }

      // R7 P1-1: root-only project with 2-char CJK repoRoot ('/clients/星河') must also scrub '星河' in overlay & Mem0
      const pidRoot2Char = 'p7000000000000009';
      mem0Engine.projects.set(pidRoot2Char, { kind: 'git', mode: 'auto', repoRoot: '/clients/星河', goal: null, revision: 0 });
      await mem0Engine.managedStore.addRule(pidRoot2Char, { id: 'r_root_2char', text: 'Fix 星河', source: 'manual', active: true });
      const root2CharOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidRoot2Char });
      assert.equal(root2CharOv.projects.find((p) => p.projectId === pidRoot2Char)?.name, '星河');
      const root2CharRule = root2CharOv.rules.find((r) => r.id === 'r_root_2char');
      assert.equal(root2CharRule?.text, 'Fix [project]', 'root-only 2-char folder name must be scrubbed from rules');
      const root2CharProm = await mem0Engine.endpoints.promoteRuleToMem0({
        projectId: pidRoot2Char,
        ruleId: 'r_root_2char',
        expectedTextDigest: ovTextDigest(root2CharRule.text),
        confirmedByUser: true,
      });
      assert.equal(root2CharProm.ok, true);
      assert.equal(promotedPayload?.text, 'Fix [project]');

      // R7 P1-2: parent folder containing credentials (e.g. ghp_abcdefghijklm) must not be used in disambiguation
      const pidCredA = 'p7000000000000010';
      const pidCredB = 'p7000000000000011';
      mem0Engine.projects.set(pidCredA, { name: 'app', kind: 'git', mode: 'auto', repoRoot: '/workspace/ghp_abcdefghijklm/app', goal: null, revision: 0 });
      mem0Engine.projects.set(pidCredB, { name: 'app', kind: 'git', mode: 'auto', repoRoot: '/workspace/team/app', goal: null, revision: 0 });
      const credOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidCredA });
      const credNameA = credOv.projects.find((p) => p.projectId === pidCredA)?.name || '';
      const credNameB = credOv.projects.find((p) => p.projectId === pidCredB)?.name || '';
      assert.equal(credNameA.includes('ghp_'), false, 'disambiguation must never expose parent directory secret');
      assert.equal(credNameB, 'app (team)');
      assert.notEqual(credNameA, credNameB);

      // R8 P1-2 & P1-3: underscore-prefixed token paths + disambiguating parent dir scrubbing before Mem0 promotion
      const pidR8SecBase = 'p8000000000000001';
      const pidR8SecPar = 'p8000000000000002';
      const pidR8Beta = 'p8000000000000003';
      const pidR8Alpha = 'p8000000000000004';
      mem0Engine.projects.set(pidR8SecBase, { name: '/a/demo_ghp_0123456789abcdef', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR8SecPar, { name: '/team_ghp_0123456789abcdef/api', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR8Alpha, { name: '/Alpha/api', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR8Beta, { name: '/Beta/api', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      await mem0Engine.managedStore.addRule(pidR8Beta, { id: 'r_r8_1', text: 'Fix api (Beta) and Beta', source: 'manual', active: true });
      const r8Ov = await mem0Engine.endpoints.getOverlayState({ projectId: pidR8Beta });
      const r8SecBaseName = r8Ov.projects.find((p) => p.projectId === pidR8SecBase)?.name || '';
      const r8SecParName = r8Ov.projects.find((p) => p.projectId === pidR8SecPar)?.name || '';
      const r8BetaName = r8Ov.projects.find((p) => p.projectId === pidR8Beta)?.name || '';
      assert.equal(r8SecBaseName.includes('ghp_'), false, 'underscore-prefixed secret basename must fall back cleanly');
      assert.equal(r8SecParName.includes('ghp_'), false, 'underscore-prefixed secret parent must not be used in disambiguation');
      assert.equal(r8BetaName, 'api (Beta)');
      const r8Rule = r8Ov.rules.find((r) => r.id === 'r_r8_1');
      assert.equal(r8Rule?.text, 'Fix [project] and [project]', 'disambiguated display name and parent dir must be scrubbed');
      promotedPayload = null;
      const r8Prom = await mem0Engine.endpoints.promoteRuleToMem0({
        projectId: pidR8Beta,
        ruleId: 'r_r8_1',
        expectedTextDigest: ovTextDigest(r8Rule.text),
        confirmedByUser: true,
      });
      assert.equal(r8Prom.ok, true);
      assert.equal(promotedPayload?.text, 'Fix [project] and [project]', 'Mem0 must not receive disambiguated parent directory Beta');

      // R9 P1-1/P1-2/P1-3 & P2-4: URL credentials, trailing-underscore tokens, collapsed double-space parents, and opaque rule_ext_* ID preservation
      const pidR9Url = 'p9000000000000001';
      const pidR9Trail = 'p9000000000000002';
      const pidR9North = 'p9000000000000003';
      const pidR9Ext = 'p9000000000000004';
      mem0Engine.projects.set(pidR9Url, { name: 'https://alice:fakepass@internal.example/api', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR9Trail, { name: 'demo_sk_live_0123456789abcdefghijklmno_backup', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR9North, { name: '/North  Star/api', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR9Ext, { name: '/ext/api', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      await mem0Engine.managedStore.addRule(pidR9North, { id: 'rule_ext_12345678', text: 'Fix api (North  Star) and North  Star', source: 'manual', active: true });
      await mem0Engine.managedStore.addRule(pidR9Ext, { id: 'rule_ext_87654321', text: 'Check', source: 'manual', active: true });
      const r9NorthOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidR9North });
      const r9UrlLabel = r9NorthOv.projects.find((p) => p.projectId === pidR9Url)?.name || '';
      const r9TrailLabel = r9NorthOv.projects.find((p) => p.projectId === pidR9Trail)?.name || '';
      const r9NorthLabel = r9NorthOv.projects.find((p) => p.projectId === pidR9North)?.name || '';
      assert.equal(r9UrlLabel.includes('fakepass'), false, 'credential-bearing URL must never leak password');
      assert.equal(r9TrailLabel.includes('sk_live_'), false, 'underscore-suffixed secret token must not appear in project label');
      assert.equal(r9NorthLabel, 'api (North  Star)');
      const r9NorthRule = r9NorthOv.rules.find((r) => r.id === 'rule_ext_12345678');
      assert.equal(r9NorthRule?.text, 'Fix [project] and [project]', 'double-space parent dir must be scrubbed after whitespace collapse');
      promotedPayload = null;
      const r9NorthProm = await mem0Engine.endpoints.promoteRuleToMem0({
        projectId: pidR9North,
        ruleId: 'rule_ext_12345678',
        expectedTextDigest: ovTextDigest(r9NorthRule.text),
        confirmedByUser: true,
      });
      assert.equal(r9NorthProm.ok, true);
      assert.equal(promotedPayload?.text, 'Fix [project] and [project]');
      const r9ExtOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidR9Ext });
      const r9ExtRule = r9ExtOv.rules.find((r) => r.id === 'rule_ext_87654321');
      assert.ok(r9ExtRule, 'rule_ext_87654321 must not be corrupted by disambiguating parent dir ext');
      const r9ExtProm = await mem0Engine.endpoints.promoteRuleToMem0({
        projectId: pidR9Ext,
        ruleId: r9ExtRule.id,
        expectedTextDigest: ovTextDigest(r9ExtRule.text),
        confirmedByUser: true,
      });
      assert.equal(r9ExtProm.ok, true);

      // R10 P1-1/P1-2/P1-3/P1-4: slash credential, empty-username URL, AIza*_backup, and docsPath-derived project name privacy
      const pidR10Slash = 'p9000000000000005';
      const pidR10Redis = 'p9000000000000006';
      const pidR10Aiza = 'p9000000000000007';
      mem0Engine.projects.set(pidR10Slash, { name: 'password=abc/def123', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR10Redis, { name: 'redis://:fakepass@host', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR10Aiza, { name: `demo_AIza${'A'.repeat(35)}_backup`, kind: 'git', mode: 'auto', goal: null, revision: 0 });
      const r10Ov = await mem0Engine.endpoints.getOverlayState({ projectId: pidR10Slash });
      assert.equal(r10Ov.projects.find((p) => p.projectId === pidR10Slash)?.name, `Project ${pidR10Slash.slice(-6)}`);
      assert.equal(r10Ov.projects.find((p) => p.projectId === pidR10Redis)?.name, `Project ${pidR10Redis.slice(-6)}`);
      assert.equal(r10Ov.projects.find((p) => p.projectId === pidR10Aiza)?.name, `Project ${pidR10Aiza.slice(-6)}`);

      const pidR10Docs = 'p9000000000000008';
      let docsPromotedText = '';
      const docsSnapMeta = { docsPath: '/work/ClientFalcon/docs' };
      const { createEngineEndpoints } = await import('../src/rpc.js');
      const docsRpc = createEngineEndpoints({
        ctx: {
          get: (n) => (n === 'mem0Sync'
            ? {
                version: 1,
                available: () => true,
                async promoteRule(p) {
                  docsPromotedText = p.text;
                  return { ok: true, event: 'ADD', id: 'mem_docs_1' };
                },
              }
            : undefined),
        },
        projects: new Map([[pidR10Docs, {}]]),
        index: new Map(),
        managedStore: {
          isManaged: () => true,
          getAutonomy: () => 'default',
          getSnapshot: () => ({ meta: docsSnapMeta, docsPath: docsSnapMeta.docsPath }),
          readProject: async () => ({ meta: docsSnapMeta, rules: [{ id: 'rule_docs_1', text: 'Deploy ClientFalcon', active: true }] }),
        },
      });
      const r10DocsOv = await docsRpc.getOverlayState({ projectId: pidR10Docs });
      assert.equal(r10DocsOv.projects.find((p) => p.projectId === pidR10Docs)?.name, 'ClientFalcon');
      const r10DocsRule = r10DocsOv.rules.find((r) => r.id === 'rule_docs_1');
      assert.equal(r10DocsRule?.text, 'Deploy [project]', 'docsPath-derived project name must be scrubbed in overlay');
      const r10DocsProm = await docsRpc.promoteRuleToMem0({
        projectId: pidR10Docs,
        ruleId: 'rule_docs_1',
        expectedTextDigest: ovTextDigest(r10DocsRule.text),
        confirmedByUser: true,
      });
      assert.equal(r10DocsProm.ok, true);
      assert.equal(docsPromotedText, 'Deploy [project]', 'docsPath-derived project name must be scrubbed before Mem0');

      // R11 P1-1/P1-2 & P2-3/P2-4: underscore-prefixed URL credentials, quoted CLI flag credentials, uncorrupted mutedRules.key, and recurring peer disambiguation parity
      const pidR11DemoUrl = 'p9100000000110001';
      const pidR11Flag = 'p9100000000110002';
      const pidR11Alpha = 'p9100000000000003';
      const pidR11Beta = 'p9100000000000004';
      mem0Engine.projects.set(pidR11DemoUrl, { name: 'demo_redis://:fakepass@host', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR11Flag, { name: '--token="abc/def123"', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      const r11CheckOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidR11DemoUrl });
      assert.equal(r11CheckOv.projects.find((p) => p.projectId === pidR11DemoUrl)?.name, `Project ${pidR11DemoUrl.slice(-6)}`);
      assert.equal(r11CheckOv.projects.find((p) => p.projectId === pidR11Flag)?.name, `Project ${pidR11Flag.slice(-6)}`);

      let r11PromotedText = '';
      const r11State = {
        meta: { mutedRules: [{ key: 'rule:rule_ext_12345678', ruleId: 'rule_ext_12345678' }] },
        rules: [{ id: 'rule_ext_12345678', text: 'Verify Alpha' }],
      };
      const pidR11Ext = 'p9100000000000005';
      const r11Rpc = createEngineEndpoints({
        index: new Map(),
        projects: new Map([[pidR11Alpha, { name: '/work/Alpha/Repo' }], [pidR11Ext, { name: 'ext' }]]),
        store: { readProject: async (pid) => (pid === pidR11Beta ? { name: '/work/Beta/Repo' } : null) },
        ctx: {
          get: (n) => (n === 'mem0Sync'
            ? {
                version: 1,
                available: () => true,
                async promoteRule(p) {
                  r11PromotedText = p.text;
                  return { ok: true, event: 'ADD', id: 'mem_r11_1' };
                },
              }
            : undefined),
        },
        managedStore: {
          getSnapshot: () => r11State,
          isManaged: () => true,
          getAutonomy: () => 'default',
          readProject: async () => r11State,
          findRecurringRules: () => [{
            text: 'Verify Alpha',
            sourceProjects: [pidR11Alpha, pidR11Beta].map((projectId) => ({ projectId, ruleId: 'rule_ext_12345678' })),
          }],
        },
      });
      const r11Ov = await r11Rpc.getOverlayState({ projectId: pidR11Alpha });
      assert.equal(r11Ov.mutedRules[0]?.key, 'rule:rule_ext_12345678', 'mutedRules.key must not be corrupted by ext project name');
      const r11Rule = r11Ov.rules.find((r) => r.id === 'rule_ext_12345678');
      assert.equal(r11Rule?.text, 'Verify [project]', 'recurring source peer Beta/Repo must disambiguate Alpha/Repo in getOverlayState too');
      const r11Prom = await r11Rpc.promoteRuleToMem0({
        projectId: pidR11Alpha,
        ruleId: 'rule_ext_12345678',
        expectedTextDigest: ovTextDigest(r11Rule.text),
        confirmedByUser: true,
      });
      assert.equal(r11Prom.ok, true);
      assert.equal(r11PromotedText, 'Verify [project]');

      // R12 P1-1/P1-2/P1-3: escaped quote CLI secret, underscore-leading env var, and visible dropdown parent retention with extra recurring peer
      const pidR12Esc = 'p9200000000120001';
      const pidR12Env = 'p9200000000120002';
      const pidR12Alpha = 'p9200000000000003';
      const pidR12Beta = 'p9200000000000004';
      const pidR12Extra = 'p9200000000000005';
      mem0Engine.projects.set(pidR12Esc, { name: '--token="abc\\"secretSuffix"', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR12Env, { name: '_API_TOKEN=abc/def123', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      const r12CheckOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidR12Esc });
      assert.equal(r12CheckOv.projects.find((p) => p.projectId === pidR12Esc)?.name, `Project ${pidR12Esc.slice(-6)}`);
      assert.equal(r12CheckOv.projects.find((p) => p.projectId === pidR12Env)?.name, `Project ${pidR12Env.slice(-6)}`);

      let r12PromotedText = '';
      const r12State = { rules: [{ id: 'rule_r12_1', text: 'Verify Alpha' }] };
      const r12Rpc = createEngineEndpoints({
        index: new Map(),
        projects: new Map([
          [pidR12Alpha, { name: '/work/Alpha/Repo' }],
          [pidR12Beta, { name: '/work/Beta/Repo' }],
        ]),
        store: { readProject: async (pid) => (pid === pidR12Extra ? { name: '/other/Alpha/Repo' } : null) },
        ctx: {
          get: (n) => (n === 'mem0Sync'
            ? {
                version: 1,
                available: () => true,
                async promoteRule(p) {
                  r12PromotedText = p.text;
                  return { ok: true, event: 'ADD', id: 'mem_r12_1' };
                },
              }
            : undefined),
        },
        managedStore: {
          getSnapshot: () => r12State,
          isManaged: () => true,
          getAutonomy: () => 'default',
          readProject: async () => r12State,
          findRecurringRules: () => [{
            text: 'Verify Alpha',
            sourceProjects: [pidR12Alpha, pidR12Extra].map((projectId) => ({ projectId, ruleId: 'rule_r12_1' })),
          }],
        },
      });
      const r12Ov = await r12Rpc.getOverlayState({ projectId: pidR12Alpha });
      assert.equal(r12Ov.projects.find((p) => p.projectId === pidR12Alpha)?.name, 'Repo (Alpha)');
      const r12Rule = r12Ov.rules.find((r) => r.id === 'rule_r12_1');
      assert.equal(r12Rule?.text, 'Verify [project]', 'visible dropdown parent Alpha must stay scrubbed even with extra recurring /other/Alpha/Repo');
      const r12Prom = await r12Rpc.promoteRuleToMem0({
        projectId: pidR12Alpha,
        ruleId: 'rule_r12_1',
        expectedTextDigest: ovTextDigest(r12Rule.text),
        confirmedByUser: true,
      });
      assert.equal(r12Prom.ok, true);
      assert.equal(r12PromotedText, 'Verify [project]');

      // R13 P1-3 & R14 P1-3/P2-4: URL credentials (user-only, empty-password, multi-query) and pending parent must not corrupt edit.status
      const pidR13UserUrl = 'p9300000000130001';
      const pidR13QueryUrl = 'p9300000000130002';
      const pidR14EmptyPassUrl = 'p9300000000140001';
      const pidR14Pending = 'p9300000000140002';
      const pidR14Team = 'p9300000000140003';
      mem0Engine.projects.set(pidR13UserUrl, { name: 'https://private-token@github.com', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR13QueryUrl, { name: 'https://git.example.com/team?token=supersecret', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR14EmptyPassUrl, { name: 'https://private-token:@github.com', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR14Pending, { name: '/work/pending/demo', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      mem0Engine.projects.set(pidR14Team, { name: '/work/team/demo', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      await mem0Engine.managedStore.recordPendingEdit(pidR14Pending, {
        op: 'update',
        targetPath: 'spec',
        source: 'agent',
        summary: 'Add pending rule',
        afterDoc: { version: 1, spec: [{ id: 's1', text: 'Keep tests', status: 'active' }], context: [], decision: [], progress: [] },
      });
      const r13Ov = await mem0Engine.endpoints.getOverlayState({ projectId: pidR14Pending });
      assert.equal(r13Ov.projects.find((p) => p.projectId === pidR13UserUrl)?.name, `Project ${pidR13UserUrl.slice(-6)}`);
      assert.equal(r13Ov.projects.find((p) => p.projectId === pidR13QueryUrl)?.name, `Project ${pidR13QueryUrl.slice(-6)}`);
      assert.equal(r13Ov.projects.find((p) => p.projectId === pidR14EmptyPassUrl)?.name, `Project ${pidR14EmptyPassUrl.slice(-6)}`);
      assert.equal(r13Ov.projects.find((p) => p.projectId === pidR14Pending)?.name, 'demo (pending)');
      assert.equal(r13Ov.edits[0]?.status, 'pending', 'parent folder named pending must not corrupt edit.status');

      // R16 P1-1 & P2-1: comma-prefixed secret project rejected, and undoDocEdit / approvePendingEdit use same disambiguated parent privacy set as getOverlayState
      const pidR16Comma = 'p9600000000160001';
      mem0Engine.projects.set(pidR16Comma, { name: 'GH_TOKEN=,SecretSuffix', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      const r16CommaOv = await mem0Engine.endpoints.getOverlayState({ projectId: pidR16Comma });
      assert.equal(r16CommaOv.projects.find((p) => p.projectId === pidR16Comma)?.name, `Project ${pidR16Comma.slice(-6)}`);

      const pidR16Alpha = 'p9600000000160002';
      const pidR16Beta = 'p9600000000160003';
      const r16Doc = { contextMeta: { notes: 'Verify Alpha' } };
      const r16State = { doc: r16Doc, rules: [] };
      const r16Rpc = createEngineEndpoints({
        index: new Map(),
        projects: new Map([
          [pidR16Alpha, { name: '/work/Alpha/Repo' }],
          [pidR16Beta, { name: '/work/Beta/Repo' }],
        ]),
        managedStore: {
          getSnapshot: () => r16State,
          isManaged: () => true,
          getAutonomy: () => 'default',
          readProject: async () => r16State,
          undoLastEdit: async () => ({ ok: true, doc: r16Doc }),
          approvePendingEdit: async () => ({ ok: true, doc: r16Doc }),
        },
      });
      const r16Ov = await r16Rpc.getOverlayState({ projectId: pidR16Alpha });
      const r16Undo = await r16Rpc.undoDocEdit({ projectId: pidR16Alpha, editId: 'edit_12345' });
      const r16Approve = await r16Rpc.approvePendingEdit({ projectId: pidR16Alpha, editId: 'edit_12345' });
      assert.equal(r16Ov.doc.contextMeta.notes, 'Verify [project]');
      assert.equal(r16Undo.doc.contextMeta.notes, 'Verify [project]', 'undoDocEdit must scrub disambiguated parent Alpha identically to getOverlayState');
      assert.equal(r16Approve.doc.contextMeta.notes, 'Verify [project]', 'approvePendingEdit must scrub disambiguated parent Alpha identically to getOverlayState');

      // R17 P1-3 & P2-1: double-quoted URL query secret rejected, and A:demo preserved when root only lives in managed snapshot or visible session cwd
      const pidR17QuotedQuery = 'p9700000000170001';
      const pidR17SnapColon = 'p9700000000170002';
      const pidR17SessColon = 'p9700000000170003';
      const r17Idx = new Map([
        ['s_r17_colon', { id: 's_r17_colon', projectId: pidR17SessColon, cwd: '/work/A:demo' }],
      ]);
      const r17Rpc = createEngineEndpoints({
        index: r17Idx,
        projects: new Map([
          [pidR17QuotedQuery, { name: 'https://h/?key="SecretSuffix"' }],
          [pidR17SnapColon, { name: 'A:demo' }],
          [pidR17SessColon, { name: 'A:demo' }],
        ]),
        managedStore: {
          getSnapshot: (pid) => (pid === pidR17SnapColon ? { meta: { repoRoot: '/work/A:demo' } } : null),
          isManaged: () => true,
          getAutonomy: () => 'default',
          readProject: async () => ({ doc: { version: 1, spec: [], context: [], decision: [], progress: [] }, rules: [] }),
        },
      });
      const r17Ov = await r17Rpc.getOverlayState({ projectId: pidR17SnapColon });
      assert.equal(r17Ov.projects.find((p) => p.projectId === pidR17QuotedQuery)?.name, `Project ${pidR17QuotedQuery.slice(-6)}`);
      assert.equal(r17Ov.projects.find((p) => p.projectId === pidR17SnapColon)?.name, 'A:demo (0002)');
      assert.equal(r17Ov.projects.find((p) => p.projectId === pidR17SessColon)?.name, 'A:demo (0003)');

      // R18 P1-2 & P2-1: spaced double-quoted URL query secret rejected, and snapshot/overlay agree on main worktree disambiguation
      const pidR18QuerySpace = 'p9800000000180001';
      const pidR18A = 'p9800000000180002';
      const pidR18B = 'p9800000000180003';
      const r18Idx = new Map([
        ['s_r18_1', { id: 's_r18_1', projectId: pidR18A, cwd: '/B/topic1' }],
        ['s_r18_2', { id: 's_r18_2', projectId: pidR18B, cwd: '/A/topic2' }],
      ]);
      const r18MainRoot = (pid) => (pid === pidR18A ? '/A/api' : '/B/api');
      const r18Rpc = createEngineEndpoints({
        index: r18Idx,
        projects: new Map([
          [pidR18QuerySpace, { name: 'https://h/?key="abc SecretSuffix"' }],
          [pidR18A, { name: 'api' }],
          [pidR18B, { name: 'api' }],
        ]),
        projectRootsOf: (pid) => (pid === pidR18QuerySpace ? [] : [r18MainRoot(pid), r18Idx.get(pid === pidR18A ? 's_r18_1' : 's_r18_2').cwd]),
        managedStore: {
          getSnapshot: () => null,
          isManaged: () => true,
          getAutonomy: () => 'default',
          readProject: async () => ({ doc: { version: 1, spec: [], context: [], decision: [], progress: [] }, rules: [] }),
        },
      });
      const r18Ov = await r18Rpc.getOverlayState({ projectId: pidR18A });
      assert.equal(r18Ov.projects.find((p) => p.projectId === pidR18QuerySpace)?.name, `Project ${pidR18QuerySpace.slice(-6)}`);
      assert.equal(r18Ov.projects.find((p) => p.projectId === pidR18A)?.name, 'api (A)');
      assert.equal(r18Ov.projects.find((p) => p.projectId === pidR18B)?.name, 'api (B)');

      mem0Engine.dispose();
    } finally {
      rmSync(mem0Dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }

    // R6 P1-2: interleaved alias sessions A1(t=3, no docs) -> B1(t=2, has docs/.slate.json) -> A2(t=1, has docs/.slate.json) must pick B1, not A2
    const aliasWtDir = mkdtempSync(join(tmpdir(), 'slate-rpc-alias-order-'));
    try {
      const a1 = join(aliasWtDir, 'A1');
      const b1 = join(aliasWtDir, 'B1');
      const a2 = join(aliasWtDir, 'A2');
      for (const d of [a1, b1, a2]) mkdirSync(join(d, 'docs'), { recursive: true });
      const makeSlateCfg = (name) => JSON.stringify({
        version: 1,
        paths: { spec: 'docs/SPEC.md', context: 'docs/CONTEXT.md', decision: 'docs/adr', progress: 'docs/PROGRESS.md', rules: 'docs/RULES.md' },
        tag: name,
      });
      writeFileSync(join(b1, 'docs', '.slate.json'), makeSlateCfg('B1'));
      writeFileSync(join(b1, 'AGENTS.md'), '# B1 marker\n');
      writeFileSync(join(b1, 'docs', 'SPEC.md'), '<!-- slate:start -->\n- [confirmed] Spec in B1\n<!-- slate:end -->\n');
      writeFileSync(join(a2, 'docs', '.slate.json'), makeSlateCfg('A2'));
      writeFileSync(join(a2, 'docs', 'SPEC.md'), '<!-- slate:start -->\n- [confirmed] Spec in A2\n<!-- slate:end -->\n');
      const pidA = 'p9000000000000001';
      const pidB = 'p9000000000000002';
      const aliasEngine = createSlateEngine({ get: () => undefined }, { dshHome: aliasWtDir, now: () => 1700000000000, setTimer: () => null });
      await aliasEngine.managedStore.preloadAll();
      await aliasEngine.managedStore.ensureProject(pidA, { name: 'alias-wt', aliases: [pidB] });
      aliasEngine.projects.set(pidA, { name: 'alias-wt', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      const rA1 = aliasEngine.index.ensure('sess-a1'); rA1.projectId = pidA; rA1.cwd = a1; rA1.updatedAt = 3000; rA1.hidden = false;
      const rB1 = aliasEngine.index.ensure('sess-b1'); rB1.projectId = pidB; rB1.cwd = b1; rB1.updatedAt = 2000; rB1.hidden = false;
      const rA2 = aliasEngine.index.ensure('sess-a2'); rA2.projectId = pidA; rA2.cwd = a2; rA2.updatedAt = 1000; rA2.hidden = false;

      const prevAlias = await aliasEngine.endpoints.previewRepoDocsInit({ projectId: pidA, locale: 'en' });
      assert.equal(prevAlias.ok, true);
      assert.equal(prevAlias.scan.detectedFiles.includes('AGENTS.md'), true, 'previewRepoDocsInit must preserve global activity order across aliases and select B1 over A2');
      aliasEngine.dispose();
    } finally {
      rmSync(aliasWtDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }

    // R3 P1-1: visible session vs newer hidden session worktrees must agree across getOverlayState, previewRepoDocsInit, and commitRepoDocsInit
    const wtDir = mkdtempSync(join(tmpdir(), 'slate-rpc-wt-r3-'));
    try {
      const visibleWt = join(wtDir, 'Visible');
      const hiddenWt = join(wtDir, 'Hidden');
      mkdirSync(visibleWt, { recursive: true });
      mkdirSync(hiddenWt, { recursive: true });
      writeFileSync(join(visibleWt, 'package.json'), JSON.stringify({ name: 'visible-wt', scripts: { test: 'node -e 1' } }));
      writeFileSync(join(hiddenWt, 'package.json'), JSON.stringify({ name: 'hidden-wt', scripts: { test: 'node -e 2' } }));
      const wtEngine = createSlateEngine({ get: () => undefined }, { dshHome: wtDir, now: () => 1700000000000, setTimer: () => null });
      await wtEngine.managedStore.preloadAll();
      const pidWt = 'p8000000000000001';
      wtEngine.projects.set(pidWt, { name: 'wt-proj', kind: 'git', mode: 'auto', goal: null, revision: 0 });
      const sVis = wtEngine.index.ensure('sess-wt-vis');
      sVis.projectId = pidWt;
      sVis.cwd = visibleWt;
      sVis.updatedAt = 1000;
      sVis.hidden = false;
      const sHid = wtEngine.index.ensure('sess-wt-hid');
      sHid.projectId = pidWt;
      sHid.cwd = hiddenWt;
      sHid.updatedAt = 5000;
      sHid.hidden = true;
      const wtOv = await wtEngine.endpoints.getOverlayState({ projectId: pidWt });
      assert.equal(wtOv.canInitDocs, true);
      const prevRes = await wtEngine.endpoints.previewRepoDocsInit({ projectId: pidWt, locale: 'en' });
      assert.equal(prevRes.ok, true);
      assert.equal(prevRes.scan.detectedVerifyCmd, 'npm test');
      const commitRes = await wtEngine.endpoints.commitRepoDocsInit({
        projectId: pidWt,
        initToken: prevRes.initToken,
        draftDigest: prevRes.draftDigest,
        progressStrategy: prevRes.conflicts.progressStrategy,
        agentsPolicy: prevRes.conflicts.agentsPolicy,
        existingDocsPolicy: prevRes.conflicts.existingDocsPolicy,
        locale: 'en',
      });
      assert.equal(commitRes.ok, true);
      const { existsSync } = await import('node:fs');
      assert.equal(existsSync(join(visibleWt, 'docs', '.slate.json')), true, 'commitRepoDocsInit must write to visible worktree');
      assert.equal(existsSync(join(hiddenWt, 'docs', '.slate.json')), false, 'commitRepoDocsInit must not write to hidden worktree');
      wtEngine.dispose();
    } finally {
      rmSync(wtDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }

    // Performance regression test (P1-7 / R2 P1-2): 50 distinct-named AND 50 same-named projects × 500 sessions
    for (const mode of ['distinct', 'duplicate']) {
      const perfDir = mkdtempSync(join(tmpdir(), `slate-rpc-perf-${mode}-`));
      try {
        const perfEngine = createSlateEngine({ get: () => undefined }, { dshHome: perfDir, now: () => 1700000000000, setTimer: () => null });
        await perfEngine.managedStore.preloadAll();
        const origPerfSnap = perfEngine.managedStore.getSnapshot;
        const origIndexValues = perfEngine.index.values.bind(perfEngine.index);
        let perfSnapCalls = 0;
        let perfIndexCalls = 0;
        perfEngine.managedStore.getSnapshot = (pid) => {
          perfSnapCalls += 1;
          return origPerfSnap(pid);
        };
        perfEngine.index.values = () => {
          perfIndexCalls += 1;
          return origIndexValues();
        };
        for (let i = 0; i < 50; i += 1) {
          const pid = `p500000000000${String(i).padStart(4, '0')}`;
          perfEngine.projects.set(pid, {
            name: mode === 'distinct' ? `proj-${i}` : 'shared-app',
            kind: 'git',
            mode: 'auto',
            goal: null,
            revision: 0,
          });
        }
        for (let s = 0; s < 500; s += 1) {
          const pid = `p500000000000${String(s % 50).padStart(4, '0')}`;
          const rec = perfEngine.index.ensure(`sess-${s}`);
          rec.projectId = pid;
          rec.cwd = `/tmp/group-${s % 50}/shared-app`;
          rec.hidden = false;
        }
        perfSnapCalls = 0;
        perfIndexCalls = 0;
        const perfOv = await perfEngine.endpoints.getOverlayState({ projectId: 'p5000000000000000' });
        assert.equal(perfOv.projects.length, 50);
        assert.equal(new Set(perfOv.projects.map((p) => p.name)).size, 50);
        assert.ok(perfSnapCalls <= 60, `[${mode}] expected O(N) bounded getSnapshot calls (<=60), got ${perfSnapCalls}`);
        assert.ok(perfIndexCalls <= 5, `[${mode}] expected O(1) index.values() scans (<=5), got ${perfIndexCalls}`);
        perfEngine.dispose();
      } finally {
        rmSync(perfDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      }
    }

    engine.dispose();
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
