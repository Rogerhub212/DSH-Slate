// SPEC §2.4.1 (P21 – P22): the step hooks — Slate's own notices in a step (one copy per id,
// at most one per step, stepping aside for another plugin's notice), the queued inject, and
// the never-steer rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeliverer, planSlateNotices } from '../src/remind/deliver.js';
import { sessionHost } from './helpers/session-host.mjs';

async function turn(h, s, actions = [], { user } = {}) {
  s.turnStart();
  if (user) s.user(user);
  const steps = [await s.step()];
  for (const act of actions) {
    await act();
    h.advance(1000);
    steps.push(await s.step());
  }
  s.turnEnd();
  return steps;
}

test('never steer, never send(next-turn): failing checks over several turns leave the agent spies at 0', async () => {
  const h = await sessionHost();
  try {
    const s = h.session('session-a', { title: 'Cart' });
    await turn(h, s, [() => s.edit('src/a.js'), () => s.bash('npm test', 1)], { user: '修购物车' });
    for (let i = 0; i < 4; i += 1) await turn(h, s, [() => s.bash('npm test', 1)]);
    assert.equal(h.calls.steer, 0);
    assert.equal(h.calls.send, 0);
  } finally {
    await h.close();
  }
});

const slate = (id, extra = {}) => ({ id, role: 'user', content: [{ type: 'text', text: id }], source: { kind: 'dsh-slate', form: 'notice', ...extra } });
const other = (id) => ({ id, role: 'user', content: [{ type: 'text', text: id }], source: { kind: 'strata', form: 'notice' } });
const user = { id: 'u1', role: 'user', content: [{ type: 'text', text: 'hi' }] };

test('planSlateNotices: nothing of ours → unchanged; a repeated id shows once; one per step, the rest move on', () => {
  assert.deepEqual(planSlateNotices([user]), { messages: null, reinject: [] });
  const a = slate('a');
  const b = slate('b');
  const once = planSlateNotices([user, a, a]);
  assert.deepEqual(once.messages, [user, a]);
  assert.deepEqual(once.reinject, []);
  const two = planSlateNotices([user, a, b]);
  assert.deepEqual(two.messages, [user, a]);
  assert.deepEqual(two.reinject, [b]);
});

test('planSlateNotices: another plugin speaks in this step → ours step aside; a handoff stays; earlier steps are left alone', () => {
  const a = slate('a');
  const h = slate('h', { purpose: 'handoff' });
  const o = other('o');
  const plan = planSlateNotices([user, h, a, o]);
  assert.deepEqual(plan.messages, [user, h, o]);
  assert.deepEqual(plan.reinject, [a]);
  const earlier = planSlateNotices([a, slate('b'), { role: 'assistant', content: 'ok' }]);
  assert.deepEqual(earlier, { messages: null, reinject: [] });
});

test('deliverer.queue: one inject now; no agent or an inject that throws → false', () => {
  const got = [];
  const agents = new Map([['s1', { inject: (n) => got.push(n) }], ['s2', { inject: () => { throw new Error('x'); } }]]);
  const d = createDeliverer({ get: (n) => (n === 'agents' ? { get: (id) => agents.get(id) } : undefined) });
  assert.equal(d.queue('s1', slate('a')), true);
  assert.equal(got.length, 1);
  assert.equal(d.queue('s2', slate('b')), false);
  assert.equal(d.queue('nope', slate('c')), false);
  assert.deepEqual(d.stats, { inject: 1, failed: 1 });
  assert.equal('wake' in d, false, 'no waking call');
});
