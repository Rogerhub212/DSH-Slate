// 知道了 writes that fail are kept and written again later (review item 5): a failed
// acks.json write used to clear its dirty mark and drop the data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionFacts } from '../src/remind/engine.js';

function engineWith(store) {
  return createSessionFacts({
    index: new Map(),
    store,
    now: () => 1_800_000_000_000,
    defer: (fn) => setImmediate(fn),
    persistRetryMs: () => 5,
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('a failed 知道了 write is retried, not dropped', async () => {
  const saved = [];
  let fail = 2;
  const store = {
    async saveAcks(acks) {
      if (fail > 0) {
        fail -= 1;
        throw new Error('disk full');
      }
      saved.push(acks);
    },
  };
  const engine = engineWith(store);
  const rec = { id: 'session-a', projectId: 'p1', state: 'failing', stateAt: 1 };
  engine.acknowledgeState(rec, 'failing');
  for (let i = 0; i < 40 && !saved.length; i += 1) await wait(5);
  assert.equal(saved.length, 1, 'the ack reached disk after two failures');
  assert.equal(saved[0]['session-a'].state, 'failing');
});

test('a newer 知道了 that arrived during a failed write is not replaced by the old one', async () => {
  const saved = [];
  let fail = 1;
  let release;
  const gate = new Promise((r) => { release = r; });
  const store = {
    async saveAcks(acks) {
      if (fail > 0) {
        fail -= 1;
        await gate;
        throw new Error('disk full');
      }
      saved.push(acks);
    },
  };
  const engine = engineWith(store);
  engine.acknowledgeState({ id: 'session-a', projectId: 'p1', state: 'failing', stateAt: 1 }, 'failing');
  await wait(1);
  engine.acknowledgeState({ id: 'session-a', projectId: 'p1', state: 'error', stateAt: 2 }, 'error');
  release();
  for (let i = 0; i < 40 && !saved.length; i += 1) await wait(5);
  const last = saved.at(-1);
  assert.equal(last['session-a'].state, 'error');
});
