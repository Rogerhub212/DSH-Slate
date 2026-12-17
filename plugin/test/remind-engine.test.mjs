// SPEC §2.11.1 (FR-23, AC-25, AC-35): the seven reminders fire exactly once when their
// condition holds and never otherwise; answers become the result text; the loop reminder
// does not repeat the host's identical-call reminder; bash guesses never raise a conflict;
// inspection commands and `|| true` are not checks; a session waiting on the user is not
// reminded; the hand-off reminder needs Strata `strataBudget` v2 `lines()`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { remindHost, PROJECT } from './helpers/remind-host.mjs';

const MIN = 60 * 1000;
const kinds = (h, pid = PROJECT) => h.log(pid).map((e) => e.kind);
const byKind = (h, kind) => h.log().filter((e) => e.kind === kind);

/** One turn: optional user text, a list of async actions, each followed by one step. */
async function turn(h, s, actions = [], { user } = {}) {
  s.turnStart();
  if (user) s.user(user);
  await s.step();
  for (const act of actions) {
    await act();
    h.advance(1000);
    await s.step();
  }
  s.turnEnd();
}

test('stale: removed in 0.3.2 — code changes after a pass never raise stale reminders', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a', { title: 'Cart' });
    await turn(h, s, [() => s.bash('npm test', 0, '12/12 passed')], { user: '修购物车' });
    assert.deepEqual(kinds(h), []);
    h.advance(5 * MIN);
    await turn(h, s, [() => s.edit('src/cart.js'), () => s.bash('npm run lint', 0)]);
    await turn(h, s, [() => s.bash("sed -i 's/1/2/' src/a.js", 0), () => s.bash('npm run lint', 0)]);
    assert.deepEqual(kinds(h), []);
  } finally {
    await h.close();
  }
});

test('gap: removed in 0.3.2 — code changes without a check never raise gap reminders', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a');
    await turn(h, s, [() => s.bash('npm test', 0), () => s.edit('src/a.js')], { user: 'go' });
    await turn(h, s, [() => s.edit('src/b.js'), () => s.bash('ls src', 1), () => s.bash('npm test || true', 0)]);
    assert.deepEqual(kinds(h), []);
  } finally {
    await h.close();
  }
});

test('failed edit calls and non-check commands never count as checks or touches', async () => {
  const h = await remindHost();
  try {
    const s2 = h.session('session-b');
    await turn(h, s2, [() => s2.edit('src/a.js', { isError: true }), () => s2.bash('ls src', 1), () => s2.bash('npm test || true', 0)], { user: 'x' });
    assert.deepEqual(kinds(h), [], 'a failed write / non-check triggers nothing');
  } finally {
    await h.close();
  }
});

test('loop ①: N failures of one runner with changed arguments in a turn → 1; identical repeats → 0; a pass answers it', async () => {
  const h = await remindHost();
  try {
    const same = h.session('session-same');
    await turn(h, same, [() => same.bash('npm test', 1), () => same.bash('npm test', 1), () => same.bash('npm test', 1), () => same.bash('npm test', 1)], { user: 'x' });
    assert.equal(byKind(h, 'loop').length, 0, 'identical commands are left to the host repeat-tool reminder');
    const s = h.session('session-a');
    s.turnStart();
    s.user('x');
    await s.step();
    await s.bash('npm test -- --grep a', 1);
    await s.step();
    await s.bash('npm test -- --grep b', 1);
    await s.step();
    assert.equal(byKind(h, 'loop').length, 0, 'below the threshold (3)');
    await s.bash('npm test -- --grep c', 1);
    assert.equal(byKind(h, 'loop').filter((e) => e.sessionId === 'session-a').length, 1, 'right after the 3rd failure');
    const st = await s.step();
    assert.equal(st.slate.length, 1, 'restrained: queued for the running session, claimed at the next step');
    await s.bash('npm test', 0);
    s.turnEnd();
    const e = byKind(h, 'loop').find((x) => x.sessionId === 'session-a');
    assert.equal(e.responseText, 'Fixed, passed ✓');
  } finally {
    await h.close();
  }
});

test('loop: "stopped" when the runner is not called for 3 steps after the reminder', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a');
    s.turnStart();
    s.user('x');
    await s.step();
    for (const g of ['a', 'b', 'c']) {
      await s.bash(`npm test -- --grep ${g}`, 1);
      await s.step();
    }
    await s.step();
    await s.step();
    await s.step();
    assert.equal(byKind(h, 'loop')[0].responseCode, 'stopped');
  } finally {
    await h.close();
  }
});

test('loop ②: the same runner ends 3 turns in a row with a failure → 1', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a');
    for (let i = 0; i < 3; i += 1) await turn(h, s, [() => s.bash('npm test', 1)], i === 0 ? { user: 'x' } : {});
    assert.equal(byKind(h, 'loop').length, 1);
  } finally {
    await h.close();
  }
});

test('conflict: another session changed the same file within 30 min → 1; bash guesses and older changes → 0', async () => {
  const h = await remindHost();
  try {
    const b = h.session('session-b', { title: 'Docs pass' });
    const a = h.session('session-a', { title: 'Cart' });
    await turn(h, b, [() => b.bash("sed -i 's/x/y/' src/shared.js", 0)], { user: 'x' });
    await turn(h, a, [() => a.edit('src/shared.js'), () => a.bash('npm test', 0)], { user: 'x' });
    assert.equal(byKind(h, 'conflict').length, 0, 'a bash guess on the other side never counts');
    await turn(h, b, [() => b.edit('src/old.js'), () => b.bash('npm test', 0)]);
    h.advance(31 * MIN);
    await turn(h, a, [() => a.edit('src/old.js'), () => a.bash('npm test', 0)]);
    assert.equal(byKind(h, 'conflict').length, 0, 'older than 30 minutes');
    await turn(h, b, [() => b.edit('src/cart.js'), () => b.bash('npm test', 0)]);
    h.advance(5 * MIN);
    a.turnStart();
    await a.step();
    await a.edit('src/cart.js');
    const list = byKind(h, 'conflict');
    assert.equal(list.length, 1);
    assert.equal(list[0].sessionId, 'session-a');
    assert.match(list[0].summary, /Docs pass/);
    assert.match(list[0].summary, /src\/cart\.js/);
    // answer: 2 steps without touching the file again
    await a.step();
    await a.step();
    await a.step();
    assert.equal(byKind(h, 'conflict')[0].responseCode, 'stopped');
  } finally {
    await h.close();
  }
});

test('conflict: a different project or a different worktree root never conflicts', async () => {
  const h = await remindHost();
  try {
    const b = h.session('session-b', { projectId: 'pfedcba9876543210' });
    const a = h.session('session-a');
    await turn(h, b, [() => b.edit('src/cart.js'), () => b.bash('npm test', 0)], { user: 'x' });
    await turn(h, a, [() => a.edit('src/cart.js'), () => a.bash('npm test', 0)], { user: 'x' });
    assert.equal(byKind(h, 'conflict').length, 0);
  } finally {
    await h.close();
  }
});

test('regress: removed in 0.3.2 — failing after another session passed raises failing, not regress', async () => {
  for (const level of ['restrained', 'standard']) {
    const h = await remindHost({ settings: { remindLevel: level } });
    try {
      const b = h.session('session-b', { title: 'Release' });
      const a = h.session('session-a', { title: 'Cart' });
      await turn(h, b, [() => b.bash('npm test', 0)], { user: 'x' });
      h.advance(MIN);
      a.turnStart();
      a.user('x');
      await a.step();
      await a.edit('src/cart.js');
      await a.step();
      await a.bash('npm test', 1);
      assert.equal(byKind(h, 'regress').length, 0, level);
    } finally {
      await h.close();
    }
  }
});

test('regress: no code change after the other pass → 0', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const a = h.session('session-a');
    const b = h.session('session-b');
    await turn(h, a, [() => a.edit('src/cart.js'), () => a.bash('npm run build', 0)], { user: 'x' });
    h.advance(MIN);
    await turn(h, b, [() => b.bash('npm test', 0)], { user: 'x' });
    h.advance(MIN);
    await turn(h, a, [() => a.bash('npm test', 1)]);
    assert.equal(byKind(h, 'regress').length, 0);
  } finally {
    await h.close();
  }
});

test('AC-35 relay: v1 only → hidden and never fires; mocked v2 lines() → 1 at the line; throws / null → 0, no exception', async () => {
  const v1 = { version: 1, pressure: () => ({ ratio: 0.9 }), countTokens: (t) => Math.ceil(t.length / 3) };
  let h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { relay: true } }, strata: v1 });
  try {
    const s = h.session('session-a');
    await turn(h, s, [() => s.bash('npm test', 0)], { user: 'x' });
    const snap = h.snapshot();
    assert.equal(snap.capabilities.strataLines, false);
    assert.equal(snap.settings.remind.types.relay, false, 'hidden and cannot be turned on');
    assert.equal(byKind(h, 'relay').length, 0);
  } finally {
    await h.close();
  }
  let ratio = 0.3;
  let mode = 'ok';
  const v2 = {
    version: 2,
    pressure: () => ({ ratio }),
    countTokens: (t) => Math.ceil(t.length / 3),
    lines: () => {
      if (mode === 'throw') throw new Error('boom');
      if (mode === 'null') return null;
      return { autoFoldPct: 0.5, autoFoldForcePct: 0.6, forcePct: 0.75, nudgeStage: 1, clamped: false };
    },
  };
  for (const m of ['throw', 'null']) {
    mode = m;
    ratio = 0.9;
    h = await remindHost({ settings: { remindLevel: 'standard' }, strata: v2 });
    try {
      const s = h.session('session-a');
      await turn(h, s, [() => s.bash('npm test', 0)], { user: 'x' });
      assert.equal(byKind(h, 'relay').length, 0, m);
    } finally {
      await h.close();
    }
  }
  mode = 'ok';
  ratio = 0.3;
  h = await remindHost({ settings: { remindLevel: 'standard' }, strata: v2 });
  try {
    const s = h.session('session-a');
    assert.equal(h.snapshot().settings.remind.types.relay, true);
    s.turnStart();
    s.user('x');
    await s.step();
    assert.equal(byKind(h, 'relay').length, 0, 'below the line');
    ratio = 0.46;
    const st = await s.step();
    assert.equal(byKind(h, 'relay').length, 1, 'at the line: autoFoldPct 0.5 − 0.05 (S1)');
    assert.equal(st.slate.length, 1, 'standard: judged at step start and appended to that same step');
    assert.match(st.slate[0].content[0].text, /Time to write a hand-off/);
    await s.edit('HANDOFF.md');
    assert.equal(byKind(h, 'relay')[0].responseText, 'Hand-off written ✓');
    await s.step();
    await s.step();
    assert.equal(byKind(h, 'relay').length, 1, 'once');
  } finally {
    await h.close();
  }
  h = await remindHost({ settings: { remindLevel: 'restrained' }, strata: v2 });
  try {
    assert.equal(h.snapshot().settings.remind.types.relay, false, 'restrained does not offer the hand-off reminder');
  } finally {
    await h.close();
  }
});

async function withChecklist(h) {
  const { writeFile: write } = await import('node:fs/promises');
  await write(join(h.repo, 'PROGRESS.md'), '# Progress\n- [x] one\n- [ ] two\n');
  await h.engine.checklists.refresh(PROJECT, { roots: [h.repo] });
  assert.equal(h.engine.checklistFileOf(PROJECT), 'PROGRESS.md');
}

test('recon (standard and active): checks passed and code changed without touching the checklist → 1; ticking answers; else "no response" next turn', async () => {
  const h = await remindHost({ settings: { remindLevel: 'active' } });
  try {
    // M9: the checklist file comes from the checklist reader (checklistFileOf).
    await withChecklist(h);
    const s = h.session('session-a');
    await turn(h, s, [() => s.edit('src/a.js'), () => s.bash('npm test', 0)], { user: 'x' });
    assert.equal(byKind(h, 'recon').length, 1);
    await turn(h, s, [() => s.edit('PROGRESS.md')]);
    assert.equal(byKind(h, 'recon')[0].responseText, 'Ticked ✓');
    await turn(h, s, [() => s.edit('src/b.js'), () => s.bash('npm test', 0)]);
    assert.equal(byKind(h, 'recon').length, 2);
    await turn(h, s, [() => s.bash('npm run lint', 0)]);
    const latest = byKind(h, 'recon')[0];
    assert.equal(latest.response, 'none');
    assert.equal(latest.responseText, "Model didn't respond");
    await turn(h, s, [() => s.edit('src/c.js'), () => s.bash('npm test', 0), () => s.edit('PROGRESS.md')]);
    assert.equal(byKind(h, 'recon').length, 2, 'ticked in the same turn → no reminder');
  } finally {
    await h.close();
  }
  const h2 = await remindHost({ settings: { remindLevel: 'restrained' } });
  try {
    // M9: the checklist file comes from the checklist reader (checklistFileOf).
    await withChecklist(h2);
    const s = h2.session('session-a');
    await turn(h2, s, [() => s.edit('src/a.js'), () => s.bash('npm test', 0)], { user: 'x' });
    assert.equal(byKind(h2, 'recon').length, 0, 'Light has no checklist reminder');
  } finally {
    await h2.close();
  }
});

test('a session waiting on the user (approval / question / error) is not reminded', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a');
    s.turnStart();
    s.user('x');
    await s.edit('src/a.js');
    s.emit({ type: 'approval/asked', data: { id: 'ap1', toolName: 'bash', callId: 'zz' } });
    s.emit({ type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'x', message: 'boom' } } } });
    assert.equal(h.log().length, 0);
  } finally {
    await h.close();
  }
});

test('only deliverable sessions: no agent in this process → no reminder at all (board shows state as usual)', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-cold', { live: false });
    await turn(h, s, [() => s.edit('src/a.js')], { user: 'x' });
    assert.equal(h.log().length, 0);
  } finally {
    await h.close();
  }
});

test('performance: judging stays synchronous and cheap (no trigger: planStep p99 < 0.2 ms)', async () => {
  // A shared CI runner runs 23 suites at once, so one round can catch scheduler noise:
  // warm up, measure 5 rounds, and hold the best round to the bound (SPEC §5.5 / AC-22).
  const h = await remindHost();
  try {
    const s = h.session('session-a');
    s.turnStart();
    s.user('x');
    const round = (n) => {
      const samples = [];
      for (let i = 0; i < n; i += 1) {
        const t0 = process.hrtime.bigint();
        h.reminders.planStep('session-a', s.agent.session, []);
        samples.push(Number(process.hrtime.bigint() - t0) / 1e6);
      }
      samples.sort((a, b) => a - b);
      return samples[Math.floor(samples.length * 0.99)];
    };
    round(300);
    const p99s = [];
    for (let r = 0; r < 5; r += 1) {
      p99s.push(round(400));
      await new Promise((done) => setImmediate(done));
    }
    const best = Math.min(...p99s);
    assert.ok(best < 0.2, `planStep p99 per round: ${p99s.map((x) => x.toFixed(4)).join(', ')} ms`);
  } finally {
    await h.close();
  }
});

test('Slate writes nothing into the project: the repo tree is unchanged (X19)', async () => {
  const h = await remindHost({ settings: { remindLevel: 'active', otherSessionAction: 'board' } });
  try {
    const { readdir } = await import('node:fs/promises');
    const list = async () => (await readdir(h.repo, { recursive: true })).sort().join('\n');
    const before = await list();
    const s = h.session('session-a');
    for (let i = 0; i < 4; i += 1) await turn(h, s, [() => s.edit('src/a.js'), () => s.bash('npm test', 1)], { user: 'x' });
    await h.reminders.flush();
    assert.equal(await list(), before);
    // and the reminder log went to DSH_HOME storage
    const logFile = join(h.dir, 'dsh-home', 'storages', 'dsh-slate', 'v3', 'state', 'remind', 'log', `${PROJECT}.jsonl`);
    assert.ok((await readFile(logFile, 'utf8')).trim().split('\n').length >= 1);
  } finally {
    await h.close();
  }
});

test('turn diff (M12 live finding): a diff that arrives after the turn records edit time cleanly without false stale reminders', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a', { title: 'Cart' });
    const rec = h.engine.index.get('session-a');
    await turn(h, s, [() => s.bash('npm test', 0, '12/12 passed')], { user: 'fix cart' });
    h.advance(5 * MIN);
    await turn(h, s, [() => s.edit('src/cart.js'), () => s.bash('npm run lint', 0)]);
    const verifyAt = rec.rm.lastVerifyAt;
    h.advance(2000);
    h.reminders.onTurnDiff(rec, ['src/cart.js']);
    assert.ok(rec.rm.lastCodeEditAt <= verifyAt, 'existing touch timestamp preserved');
    assert.deepEqual(kinds(h), []);
    await turn(h, s, [() => s.bash('node scripts/gen.js', 0), () => s.bash('npm run lint', 0)]);
    const shellVerifyAt = rec.rm.lastVerifyAt;
    h.advance(3000);
    h.reminders.onTurnDiff(rec, ['src/gen.js']);
    assert.ok(rec.rm.lastCodeEditAt <= shellVerifyAt, 'bash-only diff dated to shell call');
    assert.deepEqual(kinds(h), []);
  } finally {
    await h.close();
  }
});

test('performance (M12, AC-22): a turn end that raises a reminder is judged in < 0.5 ms, synchronously', async () => {
  const h = await remindHost({ settings: { remindTypes: { failing: false }, remindLoopThreshold: 2 } });
  try {
    const samples = [];
    for (let i = 0; i < 60; i += 1) {
      const s = h.session(`session-p${i}`, { title: `P${i}` });
      await turn(h, s, [() => s.bash('npm test', 1)], { user: 'fix it' });
      h.advance(MIN);
      s.turnStart();
      await s.bash('npm test', 1);
      // Only the event dispatch is timed: the judging runs inside it (no await, no I/O).
      const t0 = process.hrtime.bigint();
      s.emit({ type: 'turn/end', data: { turn: s.turn, reason: { kind: 'completed' } } });
      samples.push(Number(process.hrtime.bigint() - t0) / 1e6);
      s.agent.status = 'idle';
    }
    assert.equal(byKind(h, 'loop').length, 60, 'every timed turn end raised its reminder');
    const warm = samples.slice(10).sort((a, b) => a - b);
    const p50 = warm[Math.floor(warm.length / 2)];
    console.log(`[AC-22] triggering turn end: p50 ${p50.toFixed(3)} ms, max ${warm.at(-1).toFixed(3)} ms`);
    assert.ok(p50 < (process.env.CI ? 1 : 0.5), `triggering judgement p50 ${p50.toFixed(3)} ms`);
  } finally {
    await h.close();
  }
});
