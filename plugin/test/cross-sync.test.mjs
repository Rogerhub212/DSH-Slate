/**
 * 0.3.2 ② 同项目并行对话热汇流: another chat's new conclusions reach this chat's next turn once,
 * silently, with the gray summary line; the overlay shows a light strip with a jump back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSlateEngine } from '../index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { collectCrossSyncItems, createCrossSyncPlanner } from '../src/ledger/cross-sync.js';

const T0 = 1_800_000_000_000;

function makeHarness(tmpDir) {
  const handlers = {};
  const ctx = {
    get: (name) => ({ workspaceRegistry: { list: () => [] } })[name],
    on: (name, fn) => {
      handlers[name] = fn;
      return () => {};
    },
    emit: () => {},
  };
  const engine = createSlateEngine(ctx, {
    dshHome: join(tmpDir, 'dsh-home'),
    getSettings: () => ({ ...DEFAULT_SETTINGS }),
    now: () => T0,
    setTimer: () => null,
  });
  engine.mountHooks(ctx);
  return { engine, handlers };
}

async function seed(engine, dir) {
  const repo = join(dir, 'orders-api');
  mkdirSync(repo, { recursive: true });
  await engine.managedStore.preloadAll();
  const id = await engine.identity.resolveCwd(repo, { sessionId: 'sess-a' });
  const pid = id.projectId;
  await engine.managedStore.ensureProject(pid, { name: 'orders-api', repoRoot: repo });
  Object.assign(engine.index.ensure('sess-a'), { projectId: pid, cwd: repo, listTitle: 'Paging refactor', turn: 5, live: true });
  Object.assign(engine.index.ensure('sess-b'), { projectId: pid, cwd: repo, listTitle: 'Checkout page', turn: 3, live: true });
  return { pid, repo };
}

const user = (text) => ({ role: 'user', content: [{ type: 'text', text }] });
const assistant = (text) => ({ role: 'assistant', content: [{ type: 'text', text }] });

test('cross-sync planner: next turn only, once per item, never own items, never undone ones', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-xsync-'));
  const { engine } = makeHarness(dir);
  try {
    const { pid } = await seed(engine, dir);
    let t = T0 - 60_000;
    const synced = [];
    const planner = createCrossSyncPlanner({
      managedStore: engine.managedStore,
      identity: engine.identity,
      index: engine.index,
      now: () => t,
      onSynced: (info) => synced.push(info),
    });
    // B is seen (turn 1): nothing yet, and older items never count.
    assert.equal(planner('sess-b', null, [user('先看下结账页')]), null);

    await engine.ledgerHooks.onUserText('sess-a', '以后都按 cursor 分页', { id: 'a1' });
    await engine.ledgerHooks.onUserText('sess-b', '以后都用 pnpm 安装依赖', { id: 'b1' });
    t = T0 + 1000;

    // Mid-turn (last message from the assistant): wait for the next user turn.
    assert.equal(planner('sess-b', null, [user('先看下结账页'), assistant('好的')]), null);

    const msgs = [user('先看下结账页'), assistant('好的'), user('接着改按钮')];
    assert.equal(planner('sess-b', null, msgs, { hasOtherNotice: true }), null, 'yields to another plugin');
    const notice = planner('sess-b', null, msgs);
    assert.ok(notice);
    const text = notice.content[0].text;
    assert.match(text, /「Paging refactor」/);
    assert.match(text, /新约定：按 cursor 分页/);
    assert.doesNotMatch(text, /pnpm/, 'own items are never synced back');
    assert.equal(notice.source.purpose, 'cross-sync');
    assert.equal(notice.source.summary, '已静默附带「Paging refactor」的最新进展（1 行）');
    assert.equal(notice.source.fromSessionId, 'sess-a');
    assert.equal(synced.length, 1);
    assert.equal(synced[0].projectId, pid);

    // Each item once.
    assert.equal(planner('sess-b', null, [...msgs, assistant('改好了'), user('再看看颜色')]), null);

    // A todo then undone: never synced.
    const [todoAct] = await engine.ledgerHooks.onUserText('sess-a', '待会补一下 cursor 分页的测试', { id: 'a2' });
    await engine.endpoints.undoLedgerActivity({ projectId: pid, activityId: todoAct.id });
    assert.equal(planner('sess-b', null, [...msgs, assistant('ok'), user('下一步')]), null);

    // A Strata fold summary from A is progress too.
    await engine.managedStore.recordStrataFold(pid, { foldId: 'f1', sessionId: 'sess-a', topic: '分页', summary: '游标分页已上线', at: T0 + 2000 });
    const n2 = planner('sess-b', null, [...msgs, assistant('ok'), user('继续')]);
    assert.ok(n2);
    assert.match(n2.content[0].text, /进展：分页：游标分页已上线/);
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cross-sync items: activity and folds from other chats, newest last', () => {
  const snap = {
    meta: {
      ledgerActivity: [
        { id: '1', kind: 'add_memory', text: 'x', at: 3, sessionId: 'a' },
        { id: '2', kind: 'add_memory', text: 'y', at: 1, sessionId: 'b' },
        { id: '3', kind: 'replace_memory', text: 'z', oldText: 'w', at: 2, sessionId: 'a', undone: true },
      ],
    },
    folds: [{ foldId: 'f', sessionId: 'a', summary: 's', at: 2 }],
  };
  assert.deepEqual(collectCrossSyncItems(snap, 'b').map((i) => i.key), ['fold:a:f', 'act:1']);
});

test('cross-sync through the real pre-step hook: gray summary notice, overlay strip with jump back', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-xsync-hook-'));
  const { engine, handlers } = makeHarness(dir);
  try {
    const { pid } = await seed(engine, dir);
    const preStep = handlers['agent/pre-step'];
    assert.equal(typeof preStep, 'function');
    const agentB = { session: { id: 'sess-b', cwd: '' }, inject: () => {} };
    const run = (messages) => preStep({ agent: agentB }, async () => ({ kind: 'enter', messages }));

    // Turn 1 of B (handoff may take it) and a later step prime B.
    await run([user('看下结账页')]);
    await run([user('看下结账页'), assistant('好')]);
    // The planner primes at the engine clock; items must be newer than that.
    const later = T0 + 5000;
    await engine.managedStore.recordStrataFold(pid, { foldId: 'f9', sessionId: 'sess-a', topic: '分页', summary: '游标分页已上线', at: later });

    const out = await run([user('看下结账页'), assistant('好'), user('接着改')]);
    const notice = out.messages[out.messages.length - 1];
    assert.equal(notice.source.purpose, 'cross-sync');
    assert.equal(notice.source.summary, '已静默附带「Paging refactor」的最新进展（1 行）');

    const ov = await engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-b' });
    assert.equal(ov.v3Ledger.crossSync.fromSessionId, 'sess-a');
    assert.equal(ov.v3Ledger.crossSync.fromTitle, 'Paging refactor');
    const ovA = await engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-a' });
    assert.equal(ovA.v3Ledger.crossSync, null);
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cross-sync planner: a chat first seen later still gets news since start, within the look-back; the handoff counts as delivery', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-xsync-lb-'));
  const { engine } = makeHarness(dir);
  try {
    await seed(engine, dir);
    const make = (start) => {
      const clock = { t: start };
      const planner = createCrossSyncPlanner({ managedStore: engine.managedStore, identity: engine.identity, index: engine.index, now: () => clock.t });
      return { planner, clock };
    };
    const p1 = make(T0 - 60_000);
    const p2 = make(T0 - 60_000);
    const p3 = make(T0 - 3 * 60 * 60 * 1000);
    await engine.ledgerHooks.onUserText('sess-a', '以后都按 cursor 分页', { id: 'a1' });
    const msgs = [user('先看下结账页'), assistant('好的'), user('接着改按钮')];

    // B never seen before this turn: A's item (made after the planner started) still arrives.
    p1.clock.t = T0 + 1000;
    const n = p1.planner('sess-b', null, msgs);
    assert.ok(n);
    assert.match(n.content[0].text, /按 cursor 分页/);

    // B's first-turn handoff already carried the ledger: nothing older than that is repeated.
    p2.clock.t = T0 + 500;
    p2.planner.noteHandoff('sess-b');
    p2.clock.t = T0 + 1000;
    assert.equal(p2.planner('sess-b', null, msgs), null);

    // A chat first seen on its own first turn starts from then: older news is not new to it.
    const p4 = make(T0 - 60_000);
    engine.index.get('sess-b').turn = 1;
    p4.clock.t = T0 + 500;
    assert.equal(p4.planner('sess-b', null, [user('先看下结账页')]), null);
    p4.clock.t = T0 + 1000;
    assert.equal(p4.planner('sess-b', null, msgs), null);

    // Older than the look-back: not news any more.
    p3.clock.t = T0 + 3 * 60 * 60 * 1000;
    assert.equal(p3.planner('sess-b', null, msgs), null);
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cross-sync planner: works when the host passes only the step\'s new messages', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-xsync-delta-'));
  const { engine } = makeHarness(dir);
  try {
    await seed(engine, dir);
    engine.index.get('sess-b').turn = 1;
    let t = T0 - 60_000;
    const planner = createCrossSyncPlanner({ managedStore: engine.managedStore, identity: engine.identity, index: engine.index, now: () => t });
    const history = [user('先看下结账页'), assistant('好的')];
    const session = { deriveMessages: () => history };
    // Turn 1 (delta = the first user message, no reply yet): nothing.
    assert.equal(planner('sess-b', { deriveMessages: () => [user('先看下结账页')] }, [user('先看下结账页')]), null);
    await engine.ledgerHooks.onUserText('sess-a', '以后接口错误都返回 problem+json', { id: 'a1' });
    t = T0 + 1000;
    history.push(user('接着改按钮'));
    const n = planner('sess-b', session, [user('接着改按钮')]);
    assert.ok(n, 'turn 2 with a delta-only list still syncs');
    assert.match(n.content[0].text, /problem\+json/);
    // A later step in the same turn (delta = tool output / reply): nothing.
    assert.equal(planner('sess-b', session, [assistant('改好了')]), null);
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
