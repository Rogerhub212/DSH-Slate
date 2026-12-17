// 0.2.1 「知道了」 (user 2026-12-04, proposal point 4 as recommended): the user closes one
// reminder problem from the board. The same cause (session + kind + key) is not reminded or
// escalated again, also after it stops holding and across a host restart; a cause with a
// new key starts from 1. The session's escalation mark (Dock 「N 要你看」) goes when no other
// cause holds it, and a reminder of the cause still queued is withdrawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { remindHost } from './helpers/remind-host.mjs';
import { sbReminderGroups, sbReminderStatus } from '../src/ui/model.js';
import { dockCounts } from '../src/dock-model.js';

const MIN = 60 * 1000;
const ofKind = (h, kind) => h.log().filter((e) => e.kind === kind);
const groupsOf = (h) => sbReminderGroups({ reminderLog: h.log() });

async function userTurn(h, s, text, actions = []) {
  s.turnStart();
  if (text != null) s.user(text);
  await s.step();
  for (const act of actions) {
    await act();
    h.advance(1000);
    await s.step();
  }
  const gated = s.turnStopping();
  if (gated.length) await s.step();
  s.turnEnd();
  return gated;
}

const failTest = (s, cmd = 'npm test') => () => s.bash(cmd, 1);

/** Fail `cmd` in two turns (with failing kind off, threshold 2): one loop reminder (attempt 1, sent to inbox). */
async function oneLoop(h, s, cmd = 'npm test') {
  await userTurn(h, s, '打包', [failTest(s, cmd)]);
  await userTurn(h, s, '再跑一次', [failTest(s, cmd)]);
  return ofKind(h, 'loop')[0];
}

test('知道了 on a waiting problem: acknowledged, handled on the board, the same cause is never reminded again', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 } });
  try {
    const s = h.session('session-pack');
    const entry = await oneLoop(h, s);
    assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [0, 1]);
    h.advance(5 * MIN);
    const at = h.now;
    const res = await h.engine.endpoints.acknowledgeReminder({ sessionId: s.id, causeId: entry.causeId });
    assert.equal(res.acknowledged, true);
    const latest = ofKind(h, 'loop')[0];
    assert.equal(latest.response, 'acknowledged');
    assert.equal(latest.responseCode, 'acknowledged');
    assert.equal(latest.responseText, '你已确认');
    assert.equal(latest.respondedAt, new Date(at).toISOString());
    assert.equal(sbReminderStatus(latest), 'acked');
    assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [0, 0], 'the title count drops by one');
    // Continues failing without passing: same cause, closed.
    await userTurn(h, s, null, [failTest(s)]);
    assert.equal(ofKind(h, 'loop').length, 1);
    // npm test passes (re-arms if replied), then fails again across turns: unlike a reply, still no reminder.
    await userTurn(h, s, null, [() => s.bash('npm test', 0)]);
    await userTurn(h, s, null, [failTest(s)]);
    await userTurn(h, s, null, [failTest(s)]);
    assert.equal(ofKind(h, 'loop').length, 1, 'acknowledged: same key, not re-armed');
    assert.equal(h.reminders.book.acknowledged(h.reminders.book.get(entry.causeId)), true);
  } finally {
    await h.close();
  }
});

test('知道了: a cause with a new key starts from 1 (a different runner loop)', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 } });
  try {
    const s = h.session('session-loop');
    const first = await oneLoop(h, s, 'npm test');
    await h.engine.endpoints.acknowledgeReminder({ sessionId: s.id, causeId: first.causeId });
    assert.equal(ofKind(h, 'loop')[0].response, 'acknowledged');
    h.advance(MIN);
    await userTurn(h, s, '换个命令', [failTest(s, 'pytest')]);
    await userTurn(h, s, '再试', [failTest(s, 'pytest')]);
    const log = ofKind(h, 'loop');
    assert.equal(log.length, 2);
    assert.notEqual(log[0].causeId, first.causeId);
    assert.equal(log[0].attempt, 1);
    assert.equal(log[0].response, 'pending');
    assert.equal(log[1].response, 'acknowledged', 'the old row keeps 你已确认');
  } finally {
    await h.close();
  }
});

test('知道了 on an escalated problem: the escalation mark goes and the Dock count drops by one', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindMaxRepeats: 1 } });
  try {
    const other = h.session('session-other');
    await userTurn(h, other, '改文件', [() => other.edit('src/shared.js')]);
    const s = h.session('session-pack');
    // Conflict across turns: keep session state 'done' (no failing checks) and touch shared.js so conflict escalates.
    s.turnStart();
    s.user('也改一下');
    await s.step();
    await s.edit('src/shared.js');
    s.turnEnd();
    s.turnStart();
    await s.step();
    await s.edit('src/shared.js');
    await s.step();
    await s.edit('src/shared.js');
    s.turnEnd();
    const entry = ofKind(h, 'conflict')[0];
    assert.equal(entry.response, 'escalated');
    assert.equal(h.reminders.escalated(s.rec), true);
    h.engine.hub.flushNow?.();
    assert.equal(dockCounts(h.snapshot().sessions).unanswered, 1);
    await h.engine.endpoints.acknowledgeReminder({ sessionId: s.id, causeId: entry.causeId });
    assert.equal(h.reminders.escalated(s.rec), false);
    assert.equal(dockCounts(h.snapshot().sessions).unanswered, 0, 'Dock 「1 要你看」 goes');
    assert.equal(sbReminderStatus(ofKind(h, 'conflict')[0]), 'acked');
    assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [0, 0]);
    // Never escalated again for the same cause.
    await userTurn(h, s, null, [() => s.edit('src/shared.js'), () => s.bash('npm test', 0)]);
    assert.equal(h.reminders.escalated(s.rec), false);
  } finally {
    await h.close();
  }
});

test('知道了 on one of two escalated causes: the session stays escalated until the other is answered', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-two');
    const book = h.reminders.book;
    // Two escalated causes, set up directly in the book (the facts of each are covered elsewhere).
    for (const kind of ['stale', 'loop']) {
      const c = book.ensure(s.id, kind, 'npm test');
      book.reminded(c, 0);
      book.escalate(c);
    }
    s.rec.escalated = true;
    const [a, b] = ['stale', 'loop'].map((k) => book.ensure(s.id, k, 'npm test'));
    h.engine.endpoints.acknowledgeReminder({ sessionId: s.id, causeId: a.id });
    assert.equal(h.reminders.escalated(s.rec), true, 'loop still escalated');
    h.engine.endpoints.acknowledgeReminder({ sessionId: s.id, causeId: b.id });
    assert.equal(h.reminders.escalated(s.rec), false);
  } finally {
    await h.close();
  }
});

test('知道了 withdraws a reminder of the cause still waiting in the host inbox', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 } });
  try {
    const s = h.session('session-q');
    // Without the gate, loop ② is sent at turn end and waits in the stopped session's inbox.
    await oneLoop(h, s);
    const entry = ofKind(h, 'loop')[0];
    assert.equal(entry.delivery, 'sent');
    assert.equal(s.agent.inbox.filter((m) => m.source?.kind === 'dsh-slate').length, 1, 'waiting in the inbox');
    await h.engine.endpoints.acknowledgeReminder({ sessionId: s.id, causeId: entry.causeId });
    assert.equal(ofKind(h, 'loop')[0].delivery, 'expired', 'withdrawn');
    assert.deepEqual((h.reminders.pending.get(s.id) || []).map((p) => p.state), ['expired']);
    s.turnStart();
    s.user('继续');
    const { slate } = await s.step();
    assert.equal(slate.length, 0, 'the next step drops it');
  } finally {
    await h.close();
  }
});

test('知道了 survives a host restart: not restored as pending, still handled, not reminded again', async () => {
  const a = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 } });
  const s1 = a.session('session-pack');
  const entry = await oneLoop(a, s1);
  await a.engine.endpoints.acknowledgeReminder({ sessionId: s1.id, causeId: entry.causeId });
  await a.close({ keep: true });
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 }, dir: a.dir, startAt: a.now + 30 * MIN });
  try {
    await h.reminders.load();
    const s = h.session('session-pack');
    assert.equal(ofKind(h, 'loop')[0].response, 'acknowledged');
    assert.equal(sbReminderStatus(ofKind(h, 'loop')[0]), 'acked');
    assert.equal(h.reminders.book.open(s.id).length, 0, 'not put back as an open cause');
    assert.equal(h.reminders.book.acknowledged(h.reminders.book.get(entry.causeId)), true, 'read back as acknowledged');
    await userTurn(h, s, null, [failTest(s)]);
    assert.equal(ofKind(h, 'loop').length, 1, 'not reminded at the next turn end');
    assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [0, 0]);
  } finally {
    await h.close();
  }
});

test('a reply in the session also comes back closed after a restart, but it still re-arms (unlike 知道了)', async () => {
  const a = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 } });
  const s1 = a.session('session-pack');
  const entry = await oneLoop(a, s1);
  await userTurn(a, s1, null);
  await userTurn(a, s1, '好的');
  assert.equal(ofKind(a, 'loop')[0].response, 'replied');
  await a.close({ keep: true });
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 }, dir: a.dir, startAt: a.now + 30 * MIN });
  try {
    await h.reminders.load();
    const c = h.reminders.book.get(entry.causeId);
    assert.equal(h.reminders.book.closedByUser(c), true);
    assert.equal(h.reminders.book.acknowledged(c), false);
  } finally {
    await h.close();
  }
});

test('知道了 on an escalation read back after a restart clears the mark (the cause is not in the book)', async () => {
  const a = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2, remindMaxRepeats: 1 } });
  const s1 = a.session('session-pack');
  await oneLoop(a, s1);
  a.advance(17 * MIN);
  await userTurn(a, s1, null, [failTest(s1)]);
  const entry = ofKind(a, 'loop')[0];
  assert.equal(entry.response, 'escalated');
  await a.close({ keep: true });
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 }, dir: a.dir, startAt: a.now + 30 * MIN });
  try {
    await h.reminders.load();
    const s = h.session('session-pack');
    assert.equal(h.reminders.escalated(s.rec), true);
    assert.equal(h.reminders.book.get(entry.causeId), null);
    const res = await h.engine.endpoints.acknowledgeReminder({ sessionId: s.id, causeId: entry.causeId });
    assert.deepEqual(res, { acknowledged: true, escalated: false });
    assert.equal(ofKind(h, 'loop')[0].response, 'acknowledged');
    assert.equal(h.reminders.book.acknowledged(h.reminders.book.get(entry.causeId)), true);
  } finally {
    await h.close();
  }
});

test('acknowledgeReminder: bad ids are refused; an answered cause is left as it is', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2 } });
  try {
    const s = h.session('session-pack');
    const entry = await oneLoop(h, s);
    const rpc = h.engine.endpoints;
    assert.throws(() => rpc.acknowledgeReminder({ sessionId: s.id, causeId: 'nope' }), { code: 'slate/invalid-params' });
    assert.throws(() => rpc.acknowledgeReminder({ sessionId: 'session-x', causeId: entry.causeId }), { code: 'slate/session-not-found' });
    await userTurn(h, s, null, [() => s.bash('npm test', 0)]);
    assert.equal(ofKind(h, 'loop')[0].responseCode, 'fixed');
    assert.deepEqual(rpc.acknowledgeReminder({ sessionId: s.id, causeId: entry.causeId }), { acknowledged: false, escalated: false });
    assert.equal(ofKind(h, 'loop')[0].responseCode, 'fixed', 'the model already answered it');
  } finally {
    await h.close();
  }
});
