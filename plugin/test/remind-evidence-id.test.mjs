// 0.2.3 「查看输出」 in the reminder log (user 2026-12-06, plan B): each reminder tied to a
// command keeps the evidence id of that check (`evidenceId`, SPEC §5.2 / §5.3) so the log can
// open its output with getEvidenceOutput. Kinds without a command store nothing; older entries
// have no field; the snapshot carries it; a restarted host reads it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { remindHost, PROJECT } from './helpers/remind-host.mjs';

const MIN = 60 * 1000;
const ID_RE = /^e[0-9a-f]{16}$/;
const byKind = (h, kind) => h.log().filter((e) => e.kind === kind);
const has = (e) => Object.prototype.hasOwnProperty.call(e, 'evidenceId');
/** The session's stored check of `command` with `status`, newest. */
const evOf = (s, command, status) => s.rec.evidence.filter((e) => e.command === command && e.status === status).slice(-1)[0];

async function turn(h, s, actions = [], { user } = {}) {
  s.turnStart();
  if (user) s.user(user);
  await s.step();
  for (const act of actions) {
    await act();
    h.advance(1000);
    await s.step();
  }
  // The failing gate holds the turn open once; let it go.
  for (let i = 0; i < 6 && s.turnStopping().length; i += 1) await s.step();
  s.turnEnd();
}

test('evidenceId: failing stores the failed check of its own session', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-a');
    await turn(h, s, [() => s.bash('npm test', 1, 'FAIL src/cart.test.js')], { user: 'x' });
    const e = byKind(h, 'failing')[0];
    assert.ok(e, 'a failing reminder');
    assert.match(e.evidenceId, ID_RE);
    assert.equal(e.evidenceId, evOf(s, 'npm test', 'failed').id);
  } finally {
    await h.close();
  }
});

test('evidenceId: speculative stale and gap no longer trigger in 0.3.2', async () => {
  const h = await remindHost();
  try {
    const s = h.session('session-a');
    await turn(h, s, [() => s.bash('npm test', 0, '12/12 passed')], { user: 'x' });
    h.advance(5 * MIN);
    await turn(h, s, [() => s.edit('src/cart.js'), () => s.bash('npm run lint', 0)]);
    assert.equal(byKind(h, 'stale').length, 0);
    await turn(h, s, [() => s.edit('src/b.js')]);
    assert.equal(byKind(h, 'gap').length, 0);
  } finally {
    await h.close();
  }
});

test('evidenceId: loop ① stores the failure that tripped it; loop ② the last failure', async () => {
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
    s.turnEnd();
    assert.equal(byKind(h, 'loop')[0].evidenceId, evOf(s, 'npm test -- --grep c', 'failed').id);
  } finally {
    await h.close();
  }
  const h2 = await remindHost({ settings: { remindTypes: { failing: false } } });
  try {
    const s = h2.session('session-a');
    for (let i = 0; i < 3; i += 1) await turn(h2, s, [() => s.bash(`npm test -- ${i}`, 1)], i === 0 ? { user: 'x' } : {});
    const loop = byKind(h2, 'loop');
    assert.equal(loop.length, 1);
    assert.equal(loop[0].evidenceId, evOf(s, 'npm test -- 2', 'failed').id);
  } finally {
    await h2.close();
  }
});

test('evidenceId: speculative regress no longer triggers in 0.3.2 when another session passed earlier', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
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
    assert.equal(byKind(h, 'regress').length, 0);
  } finally {
    await h.close();
  }
});

test('evidenceId: conflict and recon have no command → no field', async () => {
  const h = await remindHost({ settings: { remindLevel: 'active' } });
  try {
    const { writeFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    await writeFile(join(h.repo, 'PROGRESS.md'), '# Progress\n- [x] one\n- [ ] two\n');
    await h.engine.checklists.refresh(PROJECT, { roots: [h.repo] });
    const b = h.session('session-b', { title: 'Docs' });
    const a = h.session('session-a', { title: 'Cart' });
    await turn(h, b, [() => b.edit('src/cart.js'), () => b.bash('npm test', 0)], { user: 'x' });
    h.advance(MIN);
    await turn(h, a, [() => a.edit('src/cart.js'), () => a.bash('npm test', 0)], { user: 'x' });
    const conflict = byKind(h, 'conflict');
    const recon = byKind(h, 'recon');
    assert.ok(conflict.length >= 1, 'a conflict reminder');
    assert.ok(recon.length >= 1, 'a recon reminder');
    for (const e of [...conflict, ...recon]) assert.equal(has(e), false, e.kind);
  } finally {
    await h.close();
  }
});

test('evidenceId: the snapshot reminder log carries it (only added); a restarted host reads it back; old entries stay without it', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  let dir;
  let id;
  try {
    dir = h.dir;
    const s = h.session('session-a');
    await turn(h, s, [() => s.bash('npm test', 1)], { user: 'x' });
    id = byKind(h, 'failing')[0].evidenceId;
    assert.match(id, ID_RE);
    const log = h.snapshot().projects.find((p) => p.projectId === PROJECT).reminderLog;
    const snapEntry = log.find((e) => e.kind === 'failing');
    assert.equal(snapEntry.evidenceId, id);
    assert.equal(snapEntry.sessionId, 'session-a');
    for (const e of log) if (has(e)) assert.equal(e.sessionId, 'session-a', 'only its own session\'s id');
    // An entry written before 0.2.3 (no field), straight into the log file.
    await h.reminders.flush();
    await h.engine.remindStore.appendLog(PROJECT, [{ id: 'old-1', at: h.now - MIN, sessionId: 'session-a', projectId: PROJECT, kind: 'failing', causeId: 'c-old', summary: 'npm test failed (exit 1), not passed since', attempt: 1, delivery: 'delivered', response: 'ok', responseCode: 'fixed', responseText: 'Fixed, passed ✓' }]);
  } finally {
    await h.close({ keep: true });
  }
  const h2 = await remindHost({ dir, settings: { remindLevel: 'standard' } });
  try {
    await h2.reminders.load();
    const e = h2.log().find((x) => x.kind === 'failing' && x.causeId !== 'c-old');
    assert.equal(e.evidenceId, id, 'kept in the log file across a restart');
    const old = h2.log().find((x) => x.causeId === 'c-old');
    assert.ok(old, 'the old entry is read back');
    assert.equal(has(old), false, 'no evidenceId on an entry from before 0.2.3');
    const snapOld = h2.snapshot().projects.find((p) => p.projectId === PROJECT)?.reminderLog.find((x) => x.causeId === 'c-old');
    if (snapOld) assert.equal(has(snapOld), false);
  } finally {
    await h2.close();
  }
});

test('evidenceId: a malformed id in the log is never passed on', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  let dir;
  try {
    dir = h.dir;
    await h.engine.remindStore.appendLog(PROJECT, [{ id: 'bad-1', at: h.now, sessionId: 'session-a', projectId: PROJECT, kind: 'failing', causeId: 'c-bad', summary: 'x', attempt: 1, delivery: 'delivered', response: 'ok', responseCode: 'fixed', evidenceId: '../../etc/passwd' }]);
  } finally {
    await h.close({ keep: true });
  }
  const h2 = await remindHost({ dir });
  try {
    await h2.reminders.load();
    const e = h2.log().find((x) => x.causeId === 'c-bad');
    assert.ok(e);
    assert.equal(has(e), false);
  } finally {
    await h2.close();
  }
});
