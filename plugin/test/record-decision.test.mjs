// 0.3.3: decisions noted as you chat (边聊边记) and managed-docs decisions are copied to Mem0 via the
// optional `mem0Sync.recordDecision`, and `slate/decision-superseded` gains optional `kind` / `ruleId`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSlateEngine } from '../index.js';
import {
  MEM0_SYNC_CONTRACT,
  SAFE_RECORD_DECISION_REASONS,
  interopContracts,
  mem0CanRecordDecision,
  recordDecisionToMem0,
} from '../src/interop.js';
import { formatDecisionSupersededEvent } from '../src/slate-context.js';
import { applyLedgerOps } from '../src/ledger/auto-ledger.js';
import { createManagedDocStore } from '../src/docs/managed-store.js';
import { decisionsAddedByEdit } from '../src/docs/undo.js';

const PID = 'p0123456789abcdef';

function fakeCtx(services = {}) {
  const listeners = new Map();
  const emitted = [];
  return {
    emitted,
    get: (name) => services[name],
    on: (name, fn) => {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
      return () => {};
    },
    emit: (name, payload) => {
      emitted.push({ name, payload });
      for (const fn of listeners.get(name) || []) fn(payload);
    },
    inject: () => ({ dispose() {} }),
    effect: (fn) => fn(),
  };
}

function mem0SyncWith(recordDecision, { available = true } = {}) {
  return {
    version: 1,
    available: () => available,
    async promoteRule() { return { ok: true, event: 'ADD', id: 'mem_rule_1' }; },
    ...(recordDecision ? { recordDecision } : {}),
  };
}

async function withTemp(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-recdec-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

const tick = () => new Promise((r) => setImmediate(r));
async function until(fn, ms = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return false;
}

/* ------------------------------------------------------------------ interop */

test('recordDecisionToMem0: sanitized payload, ISO at, optional kind; whitelisted result', async () => {
  const calls = [];
  const ctx = fakeCtx({ mem0Sync: mem0SyncWith(async (p) => { calls.push(p); return { ok: true, event: 'ADD', id: 'mem_dec_1', extra: 'x' }; }) });
  const res = await recordDecisionToMem0(ctx, {
    decisionId: 'dec_1', projectId: PID, text: 'Use pnpm; key sk-ant-api03-AAAAAAAAAAAAAAAAAAAAAAAA at /Users/alice/repo/x.js', at: 1_700_000_000_000, kind: 'decision',
  });
  assert.deepEqual(res, { ok: true, event: 'ADD', id: 'mem_dec_1' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].decisionId, 'dec_1');
  assert.equal(calls[0].projectId, PID);
  assert.equal(calls[0].kind, 'decision');
  assert.equal(calls[0].at, new Date(1_700_000_000_000).toISOString());
  assert.doesNotMatch(calls[0].text, /sk-ant|\/Users\/alice/);
  assert.ok(Array.from(calls[0].text).length <= 500);

  // kind is optional: omitted from the payload when not given.
  await recordDecisionToMem0(ctx, { decisionId: 'dec_2', projectId: PID, text: 'x'.repeat(900) });
  assert.equal('kind' in calls[1], false);
  assert.ok(Array.from(calls[1].text).length <= 500);
});

test('recordDecisionToMem0: final 5 reasons pass through, anything else (and bad events / ids / throws) is error', async () => {
  assert.deepEqual([...SAFE_RECORD_DECISION_REASONS], ['unavailable', 'invalid-id', 'invalid-request', 'empty-or-unsafe', 'error']);
  let reply;
  const ctx = fakeCtx({ mem0Sync: mem0SyncWith(async () => (typeof reply === 'function' ? reply() : reply)) });
  const call = () => recordDecisionToMem0(ctx, { decisionId: 'dec_1', projectId: PID, text: 'Use pnpm' });
  for (const reason of SAFE_RECORD_DECISION_REASONS) {
    reply = { ok: false, reason };
    assert.deepEqual(await call(), { ok: false, reason });
  }
  for (const reason of ['unconfirmed', 'invalid-rule-id', 'invalid-timestamp', 'EACCES /Users/alice/db', undefined]) {
    reply = { ok: false, reason };
    assert.deepEqual(await call(), { ok: false, reason: 'error' });
  }
  reply = { ok: true, event: 'UPDATE', id: 'mem_1' };
  assert.deepEqual(await call(), { ok: false, reason: 'error' }, 'unknown event is a failure');
  for (const event of ['ADD', 'DEDUP', 'QUEUED']) {
    reply = { ok: true, event, id: '../../etc/passwd' };
    assert.deepEqual(await call(), { ok: true, event }, 'unsafe id dropped');
  }
  reply = { ok: true, event: 'QUEUED', eventId: 'evt_q_1' };
  assert.deepEqual(await call(), { ok: true, event: 'QUEUED', eventId: 'evt_q_1' }, 'safe eventId kept (Mem0 PR #121)');
  reply = { ok: true, event: 'QUEUED', eventId: 'evt /Users/alice' };
  assert.deepEqual(await call(), { ok: true, event: 'QUEUED' }, 'unsafe eventId dropped');
  reply = () => { throw new Error('boom /Users/alice'); };
  assert.deepEqual(await call(), { ok: false, reason: 'error' });
  reply = null;
  assert.deepEqual(await call(), { ok: false, reason: 'error' });
});

test('recordDecisionToMem0: local guards (ids, kind, empty text) and unavailable Mem0', async () => {
  let called = 0;
  const ctx = fakeCtx({ mem0Sync: mem0SyncWith(async () => { called += 1; return { ok: true, event: 'ADD' }; }) });
  assert.deepEqual(await recordDecisionToMem0(ctx, { decisionId: 'bad id!', projectId: PID, text: 'x' }), { ok: false, reason: 'invalid-id' });
  assert.deepEqual(await recordDecisionToMem0(ctx, { decisionId: 'd'.repeat(129), projectId: PID, text: 'x' }), { ok: false, reason: 'invalid-id' });
  assert.deepEqual(await recordDecisionToMem0(ctx, { decisionId: 'dec_1', projectId: '', text: 'x' }), { ok: false, reason: 'invalid-id' });
  assert.deepEqual(await recordDecisionToMem0(ctx, { decisionId: 'dec_1', projectId: PID, text: 'x', kind: 'rule' }), { ok: false, reason: 'invalid-request' });
  assert.deepEqual(await recordDecisionToMem0(ctx, { decisionId: 'dec_1', projectId: PID, text: '   ' }), { ok: false, reason: 'empty-or-unsafe' });
  assert.equal(called, 0);

  const old = fakeCtx({ mem0Sync: mem0SyncWith(null) });
  assert.equal(mem0CanRecordDecision(old), false);
  assert.deepEqual(await recordDecisionToMem0(old, { decisionId: 'dec_1', projectId: PID, text: 'x' }), { ok: false, reason: 'unavailable' });
  const off = fakeCtx({ mem0Sync: mem0SyncWith(async () => ({ ok: true, event: 'ADD' }), { available: false }) });
  assert.equal(mem0CanRecordDecision(off), false);
  assert.deepEqual(await recordDecisionToMem0(off, { decisionId: 'dec_1', projectId: PID, text: 'x' }), { ok: false, reason: 'unavailable' });
  assert.deepEqual(await recordDecisionToMem0(fakeCtx({}), { decisionId: 'dec_1', projectId: PID, text: 'x' }), { ok: false, reason: 'unavailable' });
  assert.equal(mem0CanRecordDecision(ctx), true);
});

test('recordDecision is additive: a Mem0 without it still links as mem0Sync v1 (not in shapeOk)', () => {
  assert.equal(MEM0_SYNC_CONTRACT.shapeOk(mem0SyncWith(null)), true);
  const contracts = interopContracts(fakeCtx({ mem0Sync: mem0SyncWith(null) }));
  assert.equal(contracts.mem0Sync.state, 'linked');
});

/* ------------------------------------------------------------------ superseded event */

test('slate/decision-superseded v1: optional kind / ruleId, existing fields unchanged', () => {
  const base = { projectId: PID, decisionId: 'u.abc123', oldSummary: 'Use npm', at: 1000 };
  const plain = formatDecisionSupersededEvent(base);
  assert.deepEqual(Object.keys(plain).sort(), ['at', 'decisionId', 'oldSummary', 'projectId', 'version']);
  const dec = formatDecisionSupersededEvent({ ...base, kind: 'decision' });
  assert.equal(dec.kind, 'decision');
  assert.equal('ruleId' in dec, false, 'ruleId only for rules');
  const rule = formatDecisionSupersededEvent({ ...base, kind: 'rule' });
  assert.equal(rule.kind, 'rule');
  assert.equal(rule.ruleId, rule.decisionId);
  const bogus = formatDecisionSupersededEvent({ ...base, kind: 'other', ruleId: 'x' });
  assert.equal('kind' in bogus, false);
  assert.equal('ruleId' in bogus, false, 'a caller cannot inject a ruleId');
  assert.deepEqual({ ...rule, kind: undefined, ruleId: undefined }, { ...plain, kind: undefined, ruleId: undefined });
});

/* ------------------------------------------------------------------ auto-ledger */

test('applyLedgerOps: new and replacing entries are recorded fire-and-forget; a recorded entry is superseded when replaced', async () => {
  await withTemp(async (dir) => {
    const managedStore = createManagedDocStore({ root: join(dir, 'storages', 'dsh-slate') });
    await managedStore.preloadAll?.();
    await managedStore.ensureProject(PID, { name: 'Demo' });
    const recorded = [];
    const superseded = [];
    const recordedIds = new Set();
    const deps = {
      isPromoted: () => false,
      isRecorded: (_pid, id) => recordedIds.has(id),
      // Never settles: the ledger must not wait on Mem0.
      recordDecision: (pid, id, text) => { recorded.push({ pid, id, text }); recordedIds.add(id); return new Promise(() => {}); },
      emitSuperseded: (pid, id, text) => { superseded.push({ pid, id, text }); return true; },
    };
    const added = await applyLedgerOps({ managedStore, projectId: PID, ops: [{ op: 'add_memory', text: '统一用 pnpm 安装依赖' }], deps });
    assert.equal(added.length, 1);
    assert.deepEqual(recorded.map((r) => [r.pid, r.id, r.text]), [[PID, added[0].targetId, '统一用 pnpm 安装依赖']]);

    const replaced = await applyLedgerOps({ managedStore, projectId: PID, ops: [{ op: 'replace_memory', oldId: added[0].targetId, text: '统一用 bun 安装依赖' }], deps });
    assert.equal(replaced.length, 1);
    assert.equal(replaced[0].mem0Superseded, true, 'recorded (not promoted) entry notifies Mem0');
    assert.deepEqual(superseded.map((s) => s.id), [added[0].targetId]);
    assert.equal(recorded[1].id, replaced[0].targetId);

    // A throwing recorder never blocks the ledger.
    const boom = await applyLedgerOps({ managedStore, projectId: PID, ops: [{ op: 'add_memory', text: '提交前先跑 verify' }], deps: { ...deps, recordDecision: () => { throw new Error('x'); } } });
    assert.equal(boom.length, 1);
  });
});

/* ------------------------------------------------------------------ docs decisions */

test('decisionsAddedByEdit: only new / reworded active decisions', () => {
  const edit = {
    targetPath: 'decision',
    before: [{ id: 'dec_a', text: 'A', status: 'active' }, { id: 'dec_b', text: 'B', status: 'active' }],
    after: [
      { id: 'dec_a', text: 'A', status: 'active' },
      { id: 'dec_b', text: 'B', status: 'superseded' },
      { id: 'dec_c', text: 'C', status: 'active' },
    ],
  };
  assert.deepEqual(decisionsAddedByEdit(edit).map((d) => d.id), ['dec_c']);
  assert.deepEqual(decisionsAddedByEdit({ ...edit, after: [{ id: 'dec_a', text: 'A2', status: 'active' }] }).map((d) => d.id), ['dec_a']);
  assert.deepEqual(decisionsAddedByEdit({ ...edit, targetPath: 'spec' }), []);
  assert.deepEqual(decisionsAddedByEdit(null), []);
});

/* ------------------------------------------------------------------ engine wiring */

test('engine: with recordDecision, a confirmed docs decision is recorded and its Mem0 id stored; its superseded event carries the same decisionId', async () => {
  await withTemp(async (dir) => {
    const calls = [];
    const ctx = fakeCtx({ mem0Sync: mem0SyncWith(async (p) => { calls.push(p); return { ok: true, event: 'ADD', id: `mem_${p.decisionId}` }; }) });
    const engine = createSlateEngine(ctx, { dshHome: dir });
    await engine.managedStore.preloadAll();
    await engine.managedStore.ensureProject(PID, { name: 'Demo' });
    const pending = await engine.managedStore.recordPendingEdit(PID, {
      targetPath: 'decision',
      op: 'add:decision',
      updater: (doc) => {
        doc.decision.push({ id: 'dec_pg', text: 'Use PostgreSQL as the primary store', status: 'active', source: 'agent', createdAt: 1, updatedAt: 1 });
        return doc;
      },
    });
    const editId = pending.edit?.id || pending.entry?.id || (await engine.managedStore.readProject(PID)).edits.find((e) => e.status === 'pending')?.id;
    assert.ok(editId, 'pending edit recorded');
    const approved = await engine.endpoints.approvePendingEdit({ projectId: PID, editId });
    assert.equal(approved.ok, true);
    assert.ok(await until(() => engine.managedStore.getSnapshot(PID)?.meta?.recordedMem0Decisions?.dec_pg), 'Mem0 id stored in snapshot meta');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].decisionId, 'dec_pg');
    assert.equal(calls[0].projectId, PID);
    assert.equal(calls[0].kind, 'decision');
    assert.equal(calls[0].text, 'Use PostgreSQL as the primary store');
    const rec = engine.managedStore.getSnapshot(PID).meta.recordedMem0Decisions.dec_pg;
    assert.equal(rec.id, 'mem_dec_pg');
    assert.equal(rec.event, 'ADD');
    assert.ok(rec.at > 0);
    // Survives a reread (meta normalization keeps the field).
    const fresh = createManagedDocStore({ root: join(dir, 'storages', 'dsh-slate') });
    assert.equal((await fresh.readProject(PID)).meta.recordedMem0Decisions.dec_pg.id, 'mem_dec_pg');

    // Retiring it emits superseded with the very decisionId given to recordDecision, kind decision.
    const del = await engine.endpoints.deleteLedgerMemory({ projectId: PID, memoryId: 'dec_pg', sourceKind: 'doc', docSection: 'decision' });
    assert.equal(del.ok, true);
    await tick();
    const ev = ctx.emitted.find((e) => e.name === 'slate/decision-superseded');
    assert.equal(ev.payload.decisionId, calls[0].decisionId);
    assert.equal(ev.payload.kind, 'decision');
    assert.equal('ruleId' in ev.payload, false);
  });
});

test('engine: ledger entries are recorded with kind decision; deleting a recorded one emits superseded kind rule with ruleId = decisionId', async () => {
  await withTemp(async (dir) => {
    const calls = [];
    const ctx = fakeCtx({ mem0Sync: mem0SyncWith(async (p) => { calls.push(p); return { ok: true, event: 'ADD', id: `mem_${calls.length}` }; }) });
    const engine = createSlateEngine(ctx, { dshHome: dir });
    await engine.managedStore.preloadAll();
    await engine.managedStore.ensureProject(PID, { name: 'Demo' });
    await engine.managedStore.addRule(PID, { id: 'u.old0001', text: '统一用 npm 安装依赖', active: true, source: 'auto' });
    // Recorded earlier (0.3.3) but never promoted to global.
    await engine.managedStore.markDecisionRecordedToMem0(PID, 'u.old0001', { event: 'ADD', id: 'mem_old' });
    await engine.ledgerHooks.onDecisionRecorded(PID, 'u.new0001', '统一用 pnpm 安装依赖');
    assert.equal(calls.at(-1).decisionId, 'u.new0001');
    assert.equal(calls.at(-1).kind, 'decision');

    // The delete-memory RPC on a recorded (not promoted) entry tells Mem0, as a rule.
    const res = await engine.endpoints.deleteLedgerMemory({ projectId: PID, memoryId: 'u.old0001' });
    assert.equal(res.ok, true);
    assert.equal(res.mem0Superseded, true);
    await tick();
    const ev = ctx.emitted.find((e) => e.name === 'slate/decision-superseded');
    assert.ok(ev, 'superseded emitted for a recorded entry');
    assert.equal(ev.payload.decisionId, 'u.old0001');
    assert.equal(ev.payload.kind, 'rule');
    assert.equal(ev.payload.ruleId, 'u.old0001');
  });
});

test('engine: Mem0 without recordDecision (or switched off) gets nothing and nothing is stored', async () => {
  for (const svc of [mem0SyncWith(null), mem0SyncWith(async () => { throw new Error('must not be called'); }, { available: false })]) {
    await withTemp(async (dir) => {
      const ctx = fakeCtx({ mem0Sync: svc });
      const engine = createSlateEngine(ctx, { dshHome: dir });
      await engine.managedStore.preloadAll();
      await engine.managedStore.ensureProject(PID, { name: 'Demo' });
      assert.equal(await engine.ledgerHooks.onDecisionRecorded(PID, 'dec_x', 'Use PostgreSQL'), null);
      assert.deepEqual(engine.managedStore.getSnapshot(PID)?.meta?.recordedMem0Decisions || {}, {});
    });
  }
});

for (const reason of ['unavailable', 'error']) test(`engine: Mem0 answering ${reason} is a silent skip: the decision lands, no meta is kept`, async () => {
  await withTemp(async (dir) => {
    let calls = 0;
    const ctx = fakeCtx({ mem0Sync: mem0SyncWith(async () => { calls += 1; return { ok: false, reason }; }) });
    const engine = createSlateEngine(ctx, { dshHome: dir });
    await engine.managedStore.preloadAll();
    await engine.managedStore.ensureProject(PID, { name: 'Demo' });
    const pending = await engine.managedStore.recordPendingEdit(PID, {
      targetPath: 'decision',
      op: 'add:decision',
      updater: (doc) => {
        doc.decision.push({ id: 'dec_skip', text: 'Use SQLite for local cache', status: 'active', source: 'agent', createdAt: 1, updatedAt: 1 });
        return doc;
      },
    });
    const editId = pending.edit?.id || (await engine.managedStore.readProject(PID)).edits.find((e) => e.status === 'pending')?.id;
    const approved = await engine.endpoints.approvePendingEdit({ projectId: PID, editId });
    assert.equal(approved.ok, true, 'the decision write itself succeeds');
    assert.ok(await until(() => calls === 1), 'recordDecision was asked once');
    await new Promise((r) => setTimeout(r, 50));
    const state = await engine.managedStore.readProject(PID);
    assert.ok(state.doc.decision.some((d) => d.id === 'dec_skip' && d.status === 'active'), 'decision recorded locally');
    assert.deepEqual(state.meta.recordedMem0Decisions || {}, {}, `no meta for ${reason}`);
    assert.deepEqual(await engine.ledgerHooks.onDecisionRecorded(PID, 'u.skip001', '统一用 pnpm'), { ok: false, reason });
    assert.deepEqual(engine.managedStore.getSnapshot(PID)?.meta?.recordedMem0Decisions || {}, {});
  });
});
