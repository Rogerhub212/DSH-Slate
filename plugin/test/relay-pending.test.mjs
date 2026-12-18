import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createManagedDocStore } from '../src/docs/managed-store.js';
import { ovAttentionCount, ovUnsyncedBackfills } from '../src/ui/overlay-model.js';

test('relay pre-saves never count as pending (待确认) items', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'slate-relay-pending-'));
  let clock = 1700000000000;
  const store = createManagedDocStore({ dshHome: dir, now: () => (clock += 10) });
  const pid = 'proj-relay-pending';
  await store.ensureProject(pid, { name: 'orders-api' });

  for (let i = 0; i < 3; i++) {
    await store.appendHandoff(pid, {
      id: `relay_ho_${i}`,
      sessionId: 's-1',
      backfilled: true,
      relayPrepared: true,
      synced: false,
      items: [{ section: 'stage', text: `stage ${i}`, isBackfill: true }],
    });
  }
  assert.equal(store.getM1AttentionSummary().unsyncedBackfills, 0, 'relay pre-saves add no pending count');

  const relayOnly = { handoffs: [{ id: 'r', backfilled: true, synced: false, relayPrepared: true }] };
  assert.equal(ovUnsyncedBackfills(relayOnly).length, 0);
  assert.equal(ovAttentionCount(relayOnly), 0);

  // An ordinary backfilled handoff still counts, and sync never picks a relay pre-save.
  await store.appendHandoff(pid, {
    id: 'ho-plain',
    sessionId: 's-2',
    backfilled: true,
    synced: false,
    items: [{ section: 'stage', text: 'plain backfill', isBackfill: true }],
  });
  assert.equal(store.getM1AttentionSummary().unsyncedBackfills, 1);
  const synced = await store.syncBackfillHandoff(pid);
  assert.equal(synced.ok, true);
  assert.equal(synced.handoff.id, 'ho-plain');
  assert.equal(store.getM1AttentionSummary().unsyncedBackfills, 0);
});
