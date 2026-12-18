// SPEC §2.11, §2.13: the session facts the board reads. Failed edit calls and non-check
// commands are no checks and no touches; a step never gets a Slate notice of its own; Slate
// writes nothing into the project; a turn diff that arrives after the turn keeps the precise
// edit time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionHost } from './helpers/session-host.mjs';

const MIN = 60 * 1000;

/** One turn: optional user text, a list of async actions, each followed by one step. */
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

test('code changes, checks and a shared edit by two sessions add no Slate notice to any step', async () => {
  const h = await sessionHost();
  try {
    const a = h.session('session-a', { title: 'Cart' });
    const b = h.session('session-b', { title: 'Other' });
    const steps = [
      ...await turn(h, b, [() => b.edit('src/cart.js')], { user: 'x' }),
      ...await turn(h, a, [() => a.bash('npm test', 0, '12/12 passed')], { user: '修购物车' }),
    ];
    h.advance(5 * MIN);
    steps.push(...await turn(h, a, [() => a.edit('src/cart.js'), () => a.bash('npm test', 1), () => a.bash('npm test', 1)]));
    assert.ok(steps.every((st) => st.slate.length === 0 && st.unchanged), 'every decision is the inner one, unchanged');
    assert.equal(h.facts.turnFailCount(a.rec, 'npm test'), 2);
  } finally {
    await h.close();
  }
});

test('failed edit calls and non-check commands never count as checks or touches', async () => {
  const h = await sessionHost();
  try {
    const s = h.session('session-b');
    await turn(h, s, [() => s.edit('src/a.js', { isError: true }), () => s.bash('ls src', 1), () => s.bash('npm test || true', 0)], { user: 'x' });
    assert.equal(s.rec.rm.lastCodeEditAt, 0, 'a failed write is no touch');
    assert.equal(s.rec.rm.runners.size, 0, 'inspection and `|| true` are no checks');
  } finally {
    await h.close();
  }
});

test('Slate writes nothing into the project: the repo tree is unchanged (X19)', async () => {
  const h = await sessionHost({ settings: { otherSessionAction: 'board' } });
  try {
    const { readdir } = await import('node:fs/promises');
    const list = async () => (await readdir(h.repo, { recursive: true })).sort().join('\n');
    const before = await list();
    const b = h.session('session-b');
    const s = h.session('session-a');
    await turn(h, b, [() => b.edit('src/a.js')], { user: 'x' });
    for (let i = 0; i < 4; i += 1) await turn(h, s, [() => s.edit('src/a.js'), () => s.bash('npm test', 1)], { user: 'x' });
    await h.facts.flush();
    assert.equal(await list(), before);
  } finally {
    await h.close();
  }
});

test('turn diff (M12 live finding): a diff that arrives after the turn keeps the precise edit time', async () => {
  const h = await sessionHost();
  try {
    const s = h.session('session-a', { title: 'Cart' });
    const rec = h.engine.index.get('session-a');
    await turn(h, s, [() => s.bash('npm test', 0, '12/12 passed')], { user: 'fix cart' });
    h.advance(5 * MIN);
    await turn(h, s, [() => s.edit('src/cart.js'), () => s.bash('npm run lint', 0)]);
    const verifyAt = rec.rm.lastVerifyAt;
    h.advance(2000);
    h.facts.onTurnDiff(rec, ['src/cart.js']);
    assert.ok(rec.rm.lastCodeEditAt <= verifyAt, 'existing touch timestamp preserved');
    await turn(h, s, [() => s.bash('node scripts/gen.js', 0), () => s.bash('npm run lint', 0)]);
    const shellVerifyAt = rec.rm.lastVerifyAt;
    h.advance(3000);
    h.facts.onTurnDiff(rec, ['src/gen.js']);
    assert.ok(rec.rm.lastCodeEditAt <= shellVerifyAt, 'bash-only diff dated to shell call');
  } finally {
    await h.close();
  }
});
