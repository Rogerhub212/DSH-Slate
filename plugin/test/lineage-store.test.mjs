// SPEC §2.9.1 remind/lineage.json: one writer (remind/store.js addLineage / appendLineage),
// schema { version: 1, edges }, the interim M9 shape { schemaVersion, entries } still reads,
// and reminder data from earlier versions is ignored without errors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRemindStore, LINEAGE_MAX, normalizeLineageEdge, parseLineage } from '../src/remind/store.js';

async function withStore(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-rstore-'));
  try {
    return await fn(createRemindStore({ dshHome: dir, now: () => 1_800_000_000_000 }), dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  }
}

test('lineage: fix and checklist edges in one file, { version: 1, edges }', async () => {
  await withStore(async (store) => {
    await store.addLineage({ child: 's-new', parent: 's-old', kind: 'fix' });
    await store.appendLineage({ child: 's-ck', parent: null, kind: 'checklist', checklist: { projectId: 'p0123456789abcdef', file: 'PROGRESS.md', index: 3, textHash: 'h1', ordinal: 0 } });
    const raw = JSON.parse(await readFile(store.paths.lineage, 'utf8'));
    assert.equal(raw.version, 1);
    assert.deepEqual(raw.edges.map((e) => [e.child, e.parent, e.kind]), [['s-new', 's-old', 'fix'], ['s-ck', null, 'checklist']]);
    assert.equal(raw.edges[0].at, 1_800_000_000_000);
    assert.equal(raw.edges[1].checklist.textHash, 'h1');
    assert.deepEqual(await store.readLineage(), raw.edges);
  });
});

test('lineage: same (child, parent, kind) replaces; bad edges are refused; ≤ 500 kept', async () => {
  await withStore(async (store) => {
    await store.addLineage({ child: 'a', parent: 'p', kind: 'fix', at: 1 });
    await store.addLineage({ child: 'a', parent: 'p', kind: 'fix', at: 2 });
    assert.deepEqual((await store.readLineage()).map((e) => e.at), [2]);
    await assert.rejects(store.addLineage({ child: '', kind: 'fix' }), { code: 'slate/invalid-params' });
    await assert.rejects(store.addLineage({ child: 'x', kind: 'fork' }), { code: 'slate/invalid-params' });
    await assert.rejects(store.addLineage({ child: 'x', kind: 'takeover' }), { code: 'slate/invalid-params' });
    for (let i = 0; i < LINEAGE_MAX + 5; i += 1) await store.addLineage({ child: `c${i}`, parent: null, kind: 'task' });
    const edges = await store.readLineage();
    assert.equal(edges.length, LINEAGE_MAX);
    assert.equal(edges.at(-1).child, `c${LINEAGE_MAX + 4}`);
  });
});

test('lineage: the interim M9 file { schemaVersion, entries } reads and is converted on the next write', async () => {
  await withStore(async (store) => {
    await mkdir(store.paths.dir, { recursive: true });
    await writeFile(store.paths.lineage, JSON.stringify({ schemaVersion: 3, entries: [{ child: 's1', parent: null, kind: 'checklist', at: '2026-11-29T10:00:00.000Z', checklist: { projectId: 'p0123456789abcdef', file: 'PROGRESS.md', index: 1, textHash: 'h', ordinal: 0 } }] }));
    const before = await store.readLineage();
    assert.equal(before.length, 1);
    assert.equal(before[0].at, Date.parse('2026-11-29T10:00:00.000Z'));
    await store.addLineage({ child: 's2', parent: 's1', kind: 'task' });
    const raw = JSON.parse(await readFile(store.paths.lineage, 'utf8'));
    assert.equal(raw.version, 1);
    assert.equal(raw.entries, undefined);
    assert.deepEqual(raw.edges.map((e) => e.child), ['s1', 's2']);
  });
});

test('lineage: normalize / parse helpers drop junk', () => {
  assert.equal(normalizeLineageEdge(null), null);
  assert.equal(normalizeLineageEdge({ child: 'a' }), null);
  assert.deepEqual(parseLineage({ edges: [{ child: 'a', kind: 'fix', parent: '' }, 'x', { kind: 'fix' }] }).map((e) => [e.child, e.parent]), [['a', null]]);
  assert.deepEqual(parseLineage(null), []);
});

test('old reminder data in the same folder is ignored: take-over edges drop on read, pending / log files stay untouched', async () => {
  await withStore(async (store) => {
    await mkdir(join(store.paths.dir, 'log'), { recursive: true });
    const pending = JSON.stringify({ version: 1, sessions: { s1: [{ id: 'r1', causeId: 'c1', text: 'x', state: 'queued' }] } });
    await writeFile(join(store.paths.dir, 'pending.json'), pending);
    await writeFile(join(store.paths.dir, 'log', 'p0123456789abcdef.jsonl'), '{"id":"r1","kind":"conflict","at":1}\n');
    await writeFile(store.paths.lineage, JSON.stringify({ version: 1, edges: [
      { child: 's-take', parent: 's-old', kind: 'takeover', causeId: 'c0123456789abcdef', at: 1 },
      { child: 's-ck', parent: null, kind: 'checklist', at: 2, checklist: { projectId: 'p0123456789abcdef', file: 'PROGRESS.md', index: 0, textHash: 'h', ordinal: 0 } },
    ] }));
    assert.deepEqual((await store.readLineage()).map((e) => e.child), ['s-ck']);
    await store.addLineage({ child: 's-new', parent: null, kind: 'task' });
    const raw = JSON.parse(await readFile(store.paths.lineage, 'utf8'));
    assert.deepEqual(raw.edges.map((e) => e.kind), ['checklist', 'task']);
    assert.equal(await readFile(join(store.paths.dir, 'pending.json'), 'utf8'), pending);
    assert.equal('readPending' in store || 'readLog' in store, false);
  });
});
