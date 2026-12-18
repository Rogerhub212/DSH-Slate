/**
 * 0.3.2 ① 带着进度开新对话: relay pack (fold summary with Strata, Slate's two-line recap
 * without), the new session (create + rename, no prompt), the first-turn handoff built from the
 * pack, the overlay card in the new chat, and the dock glow signal.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSlateEngine } from '../index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { buildRelayPack, createRelayPackStore, RELAY_PACK_TTL_MS } from '../src/handoff/relay.js';
import { buildHandoffBrief, createHandoffPlanner } from '../src/handoff/brief.js';
import { dockContextHigh } from '../src/dock-model.js';

test('relay pack: fold summary with Strata, Slate recap without; open todos only; TTL', () => {
  const base = {
    fromSessionId: 's1', fromTitle: 'Orders paging', projectId: 'p1', at: 1000,
    fold: { topic: '分页', summary: '决定用 cursor' },
    recap: { now: '分页已改成 cursor。', next: '补测试。' },
    memories: [{ text: '按 cursor 分页' }],
    todos: [{ text: '补测试', done: false }, { text: '旧事', done: true }],
  };
  const trio = buildRelayPack({ ...base, strataOn: true });
  assert.equal(trio.stageKind, 'fold');
  assert.match(trio.stageText, /cursor/);
  assert.deepEqual(trio.todos, ['补测试']);
  const solo = buildRelayPack({ ...base, strataOn: false });
  assert.equal(solo.stageKind, 'recap');
  assert.equal(solo.stageText, '分页已改成 cursor。 补测试。');

  let t = 0;
  const store = createRelayPackStore({ now: () => t });
  store.put('new-1', trio);
  assert.ok(store.pending('new-1'));
  store.markDelivered('new-1');
  assert.equal(store.pending('new-1'), null);
  assert.ok(store.get('new-1').delivered, 'delivered pack stays for the card');
  store.put('new-2', { ...solo, at: 0 });
  t = RELAY_PACK_TTL_MS + 1;
  assert.equal(store.get('new-2'), null, 'unused pack expires');
});

test('dock glow only when the snapshot carries a ratio for the current chat (Strata only)', () => {
  const snap = { sessions: [{ id: 'a', ratio: 0.8 }, { id: 'b' }] };
  assert.equal(dockContextHigh(snap, 'a'), true);
  assert.equal(dockContextHigh(snap, 'b'), false);
  assert.equal(dockContextHigh(snap, null), false);
});

function makeHarness(tmpDir, { strata = false } = {}) {
  const calls = [];
  const typertGateway = {
    async invoke(req) {
      calls.push({ namespace: req.namespace, method: req.method, request: req.args?.request });
      if (req.method === 'create') return { sessionId: 'sess-new' };
      return {};
    },
  };
  const services = {
    workspaceRegistry: { list: () => [] },
    typertGateway,
    ...(strata ? {
      strataArchive: {
        version: 1,
        exists: (sessionId, archiveId) => ({ ok: true, status: 'available', sessionId, archiveId }),
        async get() { return { ok: true, status: 'available', content: 'raw' }; },
      },
    } : {}),
  };
  const ctx = { get: (name) => services[name], on: () => () => {}, emit: () => {} };
  const engine = createSlateEngine(ctx, {
    dshHome: join(tmpDir, 'dsh-home'),
    getSettings: () => ({ ...DEFAULT_SETTINGS }),
    now: () => 1_800_000_000_000,
    setTimer: () => null,
  });
  engine.mountHooks(ctx);
  return { engine, calls };
}

async function seed(engine, dir, { fold = false } = {}) {
  const repo = join(dir, 'orders-api');
  mkdirSync(repo, { recursive: true });
  await engine.managedStore.preloadAll();
  const id = await engine.identity.resolveCwd(repo, { sessionId: 'sess-1' });
  const pid = id.projectId;
  await engine.managedStore.ensureProject(pid, { name: 'orders-api', repoRoot: repo });
  Object.assign(engine.index.ensure('sess-1'), { projectId: pid, cwd: repo, listTitle: 'Orders paging', turn: 40, live: true, lastEventAt: 1_799_999_000_000 });
  await engine.ledgerHooks.onUserText('sess-1', '以后都按 cursor 分页', { id: 'a1' });
  await engine.ledgerHooks.onUserText('sess-1', '待会补一下 cursor 分页的测试', { id: 'a2' });
  if (fold) {
    await engine.managedStore.recordStrataFold(pid, {
      foldId: 'fold-1', sessionId: 'sess-1', topic: '订单接口分页', summary: '比较 offset 与 cursor，决定用 cursor',
      archiveRef: 'strata://archive/sess-1/a-1', at: 1_799_999_500_000,
    });
  }
  return { pid, repo };
}

for (const strata of [true, false]) {
  test(`startRelaySession (${strata ? 'with Strata' : 'Slate only'}): new chat renamed, no prompt, pack drives the first-turn handoff`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-relay-'));
    const { engine, calls } = makeHarness(dir, { strata });
    try {
      const { pid, repo } = await seed(engine, dir, { fold: strata });
      const before = await engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
      assert.equal(before.v3Ledger.relay.canStart, true);
      assert.equal(before.v3Ledger.relay.strataOn, strata);
      assert.equal(before.v3Ledger.relay.incoming, null);

      const res = await engine.endpoints.startRelaySession({ sessionId: 'sess-1' });
      assert.equal(res.ok, true);
      assert.equal(res.sessionId, 'sess-new');
      assert.equal(res.stageKind, strata ? 'fold' : 'recap');
      assert.deepEqual(calls.map((c) => c.method), ['create', 'rename'], 'never queues a prompt');
      assert.equal(calls[1].request.title, '新对话 · 接着「Orders paging」');

      Object.assign(engine.index.ensure('sess-new'), { projectId: pid, cwd: repo, listTitle: '新对话', turn: 1, live: true });
      const ov = await engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-new' });
      const inc = ov.v3Ledger.relay.incoming;
      assert.ok(inc, 'new chat sees the pack');
      assert.equal(inc.delivered, false);
      assert.equal(inc.fromSessionId, 'sess-1');
      assert.equal(inc.stageKind, strata ? 'fold' : 'recap');
      if (strata) assert.match(inc.stageText, /订单接口分页/);
      assert.ok(inc.memories.some((m) => /cursor/.test(m)));
      assert.ok(inc.todos.some((m) => /测试/.test(m)));

      const delivered = [];
      const planner = createHandoffPlanner({
        managedStore: engine.managedStore,
        identity: engine.identity,
        index: engine.index,
        getRelay: (sid) => engine.relayPacks.pending(sid),
        onHandoff: (b) => {
          delivered.push(b);
          if (b.relayFrom !== undefined) engine.relayPacks.markDelivered(b.sessionId);
        },
      });
      const notice = planner('sess-new', { id: 'sess-new', cwd: repo }, [{ role: 'user', content: [{ type: 'text', text: '继续' }] }]);
      assert.ok(notice, 'first turn carries the pack');
      const text = notice.content[0].text;
      assert.match(text, strata ? /strata-fold/ : /slate-recap/);
      assert.match(text, /cursor 分页/);
      assert.match(text, /测试/);
      assert.equal(notice.source.purpose, 'relay');
      assert.equal(notice.source.summary, '已带上「Orders paging」的进度');
      assert.equal(delivered[0].relayFrom, 'sess-1');

      const after = await engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-new' });
      assert.equal(after.v3Ledger.relay.incoming.delivered, true);
      const orig = await engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
      assert.equal(orig.v3Ledger.relay.incoming, null, 'only the new chat shows the card');
    } finally {
      engine.dispose();
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('handoff brief without a relay pack is unchanged (no relay purpose)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-relay-plain-'));
  const { engine } = makeHarness(dir);
  try {
    const { repo } = await seed(engine, dir);
    Object.assign(engine.index.ensure('sess-2'), { projectId: engine.index.get('sess-1').projectId, cwd: repo, turn: 1 });
    const brief = buildHandoffBrief({ sessionId: 'sess-2', managedStore: engine.managedStore, identity: engine.identity, index: engine.index, nowMs: 1_800_000_000_000 });
    assert.ok(brief);
    assert.equal(brief.notice.source.purpose, 'handoff');
    assert.equal(brief.relayFrom, undefined);
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('relay pack goes out even with the automatic handoff switched off', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-relay-off-'));
  const { engine } = makeHarness(dir, { strata: false });
  try {
    const { pid, repo } = await seed(engine, dir);
    const res = await engine.endpoints.startRelaySession({ sessionId: 'sess-1' });
    assert.equal(res.ok, true);
    Object.assign(engine.index.ensure('sess-new'), { projectId: pid, cwd: repo, listTitle: '新对话', turn: 1, live: true });
    const planner = createHandoffPlanner({
      managedStore: engine.managedStore,
      identity: engine.identity,
      index: engine.index,
      getSettings: () => ({ handoffEnabled: false }),
      getRelay: (sid) => engine.relayPacks.pending(sid),
    });
    const notice = planner('sess-new', { id: 'sess-new', cwd: repo }, [{ role: 'user', content: [{ type: 'text', text: '继续' }] }]);
    assert.ok(notice, 'the user asked for it, so it goes');
    assert.equal(notice.source.purpose, 'relay');
    // Without a pack the switch still wins.
    Object.assign(engine.index.ensure('sess-3'), { projectId: pid, cwd: repo, turn: 1, live: true });
    assert.equal(planner('sess-3', { id: 'sess-3', cwd: repo }, [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }]), null);
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('relay pack that cannot be built is dropped, not kept for later', () => {
  const dropped = [];
  const pack = { fromSessionId: 'sess-1', projectId: '', stageKind: 'recap', stageText: 'x', memories: [], todos: [] };
  const planner = createHandoffPlanner({
    managedStore: { isManaged: () => false, getSnapshot: () => null },
    identity: null,
    index: { get: () => ({ id: 'sess-new', turn: 1 }) },
    getRelay: (sid) => (sid === 'sess-new' ? pack : null),
    onRelayDropped: (sid) => dropped.push(sid),
  });
  assert.equal(planner('sess-new', { id: 'sess-new' }, [{ role: 'user', content: [{ type: 'text', text: '继续' }] }]), null);
  assert.deepEqual(dropped, ['sess-new']);
  // A chat that is past its first turn settles without delivering: its pack is dropped too.
  const dropped2 = [];
  const planner2 = createHandoffPlanner({
    managedStore: { isManaged: () => true, getSnapshot: () => null },
    identity: null,
    index: { get: () => ({ id: 'sess-old', turn: 5 }) },
    getRelay: () => pack,
    onRelayDropped: (sid) => dropped2.push(sid),
  });
  const many = [1, 2, 3].flatMap((n) => [{ role: 'user', content: [{ type: 'text', text: `q${n}` }] }, { role: 'assistant', content: [{ type: 'text', text: 'a' }] }]);
  assert.equal(planner2('sess-old', { id: 'sess-old' }, [...many, { role: 'user', content: [{ type: 'text', text: 'q4' }] }]), null);
  assert.deepEqual(dropped2, ['sess-old']);
  const store = createRelayPackStore({ now: () => 1_800_000_000_000 });
  assert.equal(typeof store.drop, 'function');
});

test('startRelaySession never carries another chat\'s fold summary', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-relay-fold-'));
  const { engine } = makeHarness(dir, { strata: true });
  try {
    const { pid } = await seed(engine, dir);
    await engine.managedStore.recordStrataFold(pid, {
      foldId: 'fold-other', sessionId: 'sess-other', topic: '结账页', summary: '别的对话的进展', archiveRef: 'strata://archive/sess-other/a-1', at: 1_799_999_600_000,
    });
    const res = await engine.endpoints.startRelaySession({ sessionId: 'sess-1' });
    assert.equal(res.ok, true);
    assert.equal(res.stageKind, 'recap', 'falls back to this chat\'s own recap');
    // The recap is the project's two-line progress recap (same as the capsule), not a fold
    // labelled as this chat's own.
    assert.equal(engine.relayPacks.pending('sess-new').stageKind, 'recap');
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
