/**
 * 0.3.2 ③ 跨会话历史秒查: pure search plus the searchLedger endpoint, with Strata (folds from every
 * past session) and Slate only (no folds, scope says why). Stopped memory history stays findable.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSlateEngine } from '../index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { SEARCH_QUERY_MAX, searchLedgerItems, searchTerms } from '../src/ledger/search.js';

test('searchLedgerItems: all terms must match, newest first, folds only when included', () => {
  const memories = [
    { id: 'm1', text: '分页统一用 cursor', active: true, at: 30 },
    { id: 'm0', text: '分页用 offset', active: false, at: 10, replacedByText: '分页统一用 cursor' },
  ];
  const todos = [{ id: 't1', text: '补 cursor 分页的测试', done: false, at: 20 }];
  const folds = [{ foldId: 'f1', topic: '订单接口分页', summary: '决定 cursor 分页', bullets: [], at: 40 }];

  const trio = searchLedgerItems({ query: 'Cursor', memories, todos, folds, includeFolds: true });
  assert.deepEqual(trio.results.map((r) => r.type + ':' + (r.id || r.foldId)), ['fold:f1', 'memory:m1', 'todo:t1', 'memory:m0']);
  assert.equal(trio.total, 4);

  const solo = searchLedgerItems({ query: 'cursor', memories, todos, folds, includeFolds: false });
  assert.equal(solo.results.some((r) => r.type === 'fold'), false);

  assert.deepEqual(searchLedgerItems({ query: 'offset 分页', memories, todos }).results.map((r) => r.id), ['m0']);
  assert.equal(searchLedgerItems({ query: '   ', memories }).total, 0);
  assert.equal(searchLedgerItems({ query: 'cursor 不存在', memories }).total, 0);
  assert.ok(searchTerms('a b c d e f g h').length <= 6);
  assert.ok(searchTerms('x'.repeat(200))[0].length <= SEARCH_QUERY_MAX);
});

function makeHarness(tmpDir, { strataArchive = null } = {}) {
  const services = { workspaceRegistry: { list: () => [] }, ...(strataArchive ? { strataArchive } : {}) };
  const ctx = { get: (name) => services[name], on: () => () => {}, emit: () => {} };
  const engine = createSlateEngine(ctx, {
    dshHome: join(tmpDir, 'dsh-home'),
    getSettings: () => ({ ...DEFAULT_SETTINGS }),
    now: () => 1_800_000_000_000,
    setTimer: () => null,
  });
  engine.mountHooks(ctx);
  return engine;
}

async function seed(engine, dir) {
  const repo = join(dir, 'orders-api');
  mkdirSync(repo, { recursive: true });
  await engine.managedStore.preloadAll();
  const id = await engine.identity.resolveCwd(repo, { sessionId: 'sess-old' });
  const pid = id.projectId;
  await engine.managedStore.ensureProject(pid, { name: 'orders-api', repoRoot: repo });
  const rec = engine.index.ensure('sess-old');
  Object.assign(rec, { projectId: pid, cwd: repo, listTitle: 'Orders paging', turn: 4, live: false, lastEventAt: 1_799_999_000_000 });
  await engine.managedStore.ensureProject(pid, {});
  // Auto ledger in the old session: agreement, then a change of mind (old one stops, stays searchable).
  await engine.ledgerHooks.onUserText('sess-old', '以后都用 offset 分页', { id: 'a1' });
  await engine.ledgerHooks.onUserText('sess-old', '改成 cursor 分页，不用 offset 了', { id: 'a2' });
  await engine.ledgerHooks.onUserText('sess-old', '待会补一下 cursor 分页的测试', { id: 'a3' });
  await engine.managedStore.recordStrataFold(pid, {
    foldId: 'fold-1',
    sessionId: 'sess-old',
    topic: '订单接口分页讨论',
    summary: '比较了 offset 与 cursor，决定用 cursor',
    archiveRef: 'strata://archive/sess-old/a-1',
    at: 1_799_999_500_000,
  });
  return pid;
}

const strataArchive = {
  version: 1,
  exists: (sessionId, archiveId) => ({ ok: true, status: 'available', sessionId, archiveId }),
  async get() { return { ok: true, status: 'available', content: 'raw' }; },
};

test('searchLedger endpoint with Strata: memory history, fold summaries from past sessions and todos', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-search-'));
  const engine = makeHarness(dir, { strataArchive });
  try {
    const pid = await seed(engine, dir);
    const res = await engine.endpoints.searchLedger({ projectId: pid, query: 'cursor' });
    assert.equal(res.ok, true);
    assert.equal(res.includeFolds, true);
    assert.equal(res.foldCount, 1);
    const types = res.results.map((r) => r.type);
    assert.ok(types.includes('fold'), 'fold summary found');
    assert.ok(types.includes('memory'));
    assert.ok(types.includes('todo'));
    const fold = res.results.find((r) => r.type === 'fold');
    assert.equal(fold.sessionId, 'sess-old');
    assert.equal(fold.archiveRef, 'strata://archive/sess-old/a-1');

    const old = await engine.endpoints.searchLedger({ projectId: pid, query: 'offset' });
    const stopped = old.results.find((r) => r.type === 'memory' && r.active === false);
    assert.ok(stopped, 'stopped memory stays searchable');
    assert.match(stopped.replacedByText, /cursor/);
    assert.equal(stopped.auto, true);
    assert.equal(stopped.sessionId, 'sess-old');
    assert.ok(stopped.sessionTitle);
    const replacement = old.results.find((r) => r.type === 'memory' && r.active && /cursor/.test(r.text));
    assert.ok(replacement, 'replacement memory also matches');

    const none = await engine.endpoints.searchLedger({ projectId: pid, query: 'graphql' });
    assert.equal(none.total, 0);
    await assert.rejects(() => engine.endpoints.searchLedger({ projectId: '../x', query: 'a' }));
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('searchLedger endpoint Slate only: no fold summaries, memory and todos still found', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-search-solo-'));
  const engine = makeHarness(dir);
  try {
    const pid = await seed(engine, dir);
    const res = await engine.endpoints.searchLedger({ projectId: pid, query: 'cursor' });
    assert.equal(res.includeFolds, false);
    assert.equal(res.foldCount, 0);
    assert.equal(res.results.some((r) => r.type === 'fold'), false);
    assert.ok(res.results.some((r) => r.type === 'memory'));
    assert.ok(res.results.some((r) => r.type === 'todo'));
    assert.equal(res.results.some((r) => r.globalExpired), false, 'no expired hint without Mem0');
  } finally {
    engine.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
