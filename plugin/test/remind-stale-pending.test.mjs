// User report 2026-12-04 (0.2.0): a 改后没重测 (stale) problem reminded twice, both delivered;
// the model never reran the check and said it was done; the user chatted two more turns
// without code changes. The board kept saying 已提醒，等回应 (1 未回应) for good.
// 0.2.1 (user 2026-12-04): the user writing to the session answers what they can see
// ("replied", grey); the gate's last reminder escalates in that same turn; a cause the user
// closed re-arms once it stops holding (a pass of the same runner).
import test from 'node:test';
import assert from 'node:assert/strict';
import { remindHost } from './helpers/remind-host.mjs';
import { sbReminderGroups, sbReminderStatus } from '../src/ui/model.js';

const MIN = 60 * 1000;
const failOf = (h) => h.log().filter((e) => e.kind === 'failing');
const groupsOf = (h) => sbReminderGroups({ reminderLog: h.log() });

/**
 * A turn: steps, optional actions, the end-of-turn gate, the turn end. `text` is the user's
 * message; null is a turn the model runs on its own (e.g. picking up a notice).
 */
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

/** Check failed without passing afterwards: failing holds at the gate. */
const failTest = (s) => [() => s.bash('npm test', 1)];

/** 17:11 failing held at the gate (delivered); 17:28 the model goes on alone and is held again. */
async function twoFailingReminders(h, s) {
  h.advance(10 * MIN);
  const first = await userTurn(h, s, '再改一下启动脚本', failTest(s));
  assert.equal(first.length, 1, '17:11 failing held at the gate');
  h.advance(17 * MIN);
  const second = await userTurn(h, s, null, failTest(s));
  assert.equal(second.length, 1, '17:28 failing held again (attempt 2)');
  const log = failOf(h);
  assert.equal(log.length, 2);
  assert.deepEqual(log.map((e) => e.delivery), ['delivered', 'delivered'], 'both delivered');
}

for (const level of ['standard', 'restrained']) {
  test(`failing (${level}): the gate's last reminder and the model ends → handed to the user in that turn; the user's reply clears it`, async () => {
    const h = await remindHost({ settings: { remindLevel: level } });
    try {
      const s = h.session('session-pack');
      await twoFailingReminders(h, s);
      assert.equal(failOf(h)[0].response, 'escalated', 'escalated at the same turn end, not one turn later');
      assert.equal(h.reminders.escalated(s.rec), true);
      assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [1, 0]);
      h.advance(21 * MIN);
      const at = h.now;
      await userTurn(h, s, '谢谢');
      const latest = failOf(h)[0];
      assert.equal(latest.response, 'replied');
      assert.equal(latest.responseText, '你已在会话里回应');
      assert.equal(latest.respondedAt, new Date(at).toISOString(), 'the time of the user message');
      assert.equal(sbReminderStatus(latest), 'handled');
      assert.equal(h.reminders.escalated(s.rec), false, 'the Dock count and the board row clear together');
      assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [0, 0]);
    } finally {
      await h.close();
    }
  });
}

test('failing (user report): escalated failing answered by user message → replied; not reminded again until runner passes, then a fresh round', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-pack');
    await twoFailingReminders(h, s);
    assert.equal(failOf(h)[0].delivery, 'delivered');
    assert.equal(failOf(h)[0].response, 'escalated');
    h.advance(17 * MIN);
    assert.equal((await userTurn(h, s, '好了吗', [])).length, 0, 'answered: not held again');
    assert.equal(failOf(h)[0].response, 'replied');
    assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [0, 0], 'no longer 等待确认');
    // Still failing without passing: same failing cause, still closed.
    assert.equal((await userTurn(h, s, null, failTest(s))).length, 0, 'closed by the user: same problem, no reminder');
    assert.equal(failOf(h).length, 2);
    // npm test passes again: the cause stopped holding and re-arms; a new fail is a new problem.
    await userTurn(h, s, null, [() => s.bash('npm test', 0)]);
    assert.equal((await userTurn(h, s, null, failTest(s))).length, 1, 'a new occurrence is reminded');
    const log = failOf(h);
    assert.equal(log.length, 3, 'a new log line');
    assert.equal(log[0].attempt, 1, 'a fresh round counts from 1');
    assert.equal(log[0].responseCode, 'model-replied');
    assert.equal(log[1].response, 'replied', 'the old line keeps its answer');
  } finally {
    await h.close();
  }
});

test('failing: an escalation read back after a host restart is answered by the user\'s next message', async () => {
  const a = await remindHost({ settings: { remindLevel: 'standard' } });
  const s1 = a.session('session-pack');
  await twoFailingReminders(a, s1);
  assert.equal(failOf(a)[0].response, 'escalated');
  const at = a.now;
  await a.close({ keep: true });
  // DSH restarted (e.g. after installing the new version): same DSH_HOME, a new process.
  const h = await remindHost({ settings: { remindLevel: 'standard' }, dir: a.dir, startAt: at + 21 * MIN });
  try {
    await h.reminders.load();
    const s = h.session('session-pack');
    assert.equal(h.reminders.escalated(s.rec), true, 'read back from the log (需要确认)');
    await userTurn(h, s, '谢谢');
    assert.equal(h.reminders.escalated(s.rec), false);
    const latest = failOf(h)[0];
    assert.equal(latest.response, 'replied', `the board row clears too (got ${latest.response})`);
    assert.deepEqual([groupsOf(h).forYou, groupsOf(h).waiting], [0, 0]);
  } finally {
    await h.close();
  }
});

/** One failing reminder (attempt 1, waiting before turn/end), then a restart. Returns the restarted host. */
async function oneFailingThenRestart(opts = {}) {
  const a = await remindHost({ settings: { remindLevel: 'standard' } });
  const s1 = a.session('session-pack');
  s1.turnStart();
  s1.user('再改一下');
  await s1.step();
  await s1.bash('npm test', 1);
  await s1.step();
  const gated = s1.turnStopping();
  assert.equal(gated.length, 1);
  await s1.step();
  await a.close({ keep: true });
  if (opts.legacy) {
    // An entry written by 0.2.0 (no logged placeholders).
    const { readFile, writeFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const file = join(a.dir, 'dsh-home', 'storages', 'dsh-slate', 'v3', 'state', 'remind', 'log', 'p0123456789abcdef.jsonl');
    const rows = (await readFile(file, 'utf8')).trim().split('\n').map((l) => JSON.parse(l)).map(({ params: _p, ...e }) => e);
    await writeFile(file, `${rows.map((e) => JSON.stringify(e)).join('\n')}\n`);
  }
  const h = await remindHost({ settings: { remindLevel: 'standard' }, dir: a.dir, startAt: a.now + 30 * MIN });
  await h.reminders.load();
  return h;
}

test('failing after a restart, below the cap: reminded again with the same facts, then escalated', async () => {
  const h = await oneFailingThenRestart();
  try {
    const s = h.session('session-pack');
    await userTurn(h, s, null);
    const log = failOf(h);
    assert.equal(log.length, 2, 'reminded again at the next turn end');
    assert.equal(log[0].attempt, 2);
    assert.equal(log[0].causeId, log[1].causeId, 'the same problem: one row on the board');
    const notice = s.agent.inbox.at(-1);
    assert.match(notice?.content?.[0]?.text || '', /测试未通过：`npm test`/);
    await userTurn(h, s, null);
    assert.equal(failOf(h)[0].response, 'escalated');
    assert.equal(h.log().some((e) => 'params' in e), false, 'placeholders stay out of the snapshot');
  } finally {
    await h.close();
  }
});

test('failing after a restart: a rerun of the same runner still answers it', async () => {
  const h = await oneFailingThenRestart();
  try {
    const s = h.session('session-pack');
    await userTurn(h, s, null, [() => s.bash('npm test', 0)]);
    const latest = failOf(h)[0];
    assert.equal(latest.response, 'ok');
    assert.equal(latest.responseCode, 'fixed');
    assert.equal(groupsOf(h).waiting, 0);
  } finally {
    await h.close();
  }
});

test('failing after a restart, an entry from 0.2.0 (no placeholders): lapsed at the next turn end, not escalated (E9, user 2026-12-05)', async () => {
  const h = await oneFailingThenRestart({ legacy: true });
  try {
    const s = h.session('session-pack');
    await userTurn(h, s, null);
    assert.equal(failOf(h).length, 1, 'not worded again');
    assert.equal(failOf(h)[0].response, 'ok');
    assert.equal(failOf(h)[0].responseCode, 'lapsed', '已失效');
    assert.equal(h.reminders.escalated(s.rec), false, 'never handed to the user for a model that never saw it');
    assert.equal(sbReminderStatus(failOf(h)[0]), 'handled');
  } finally {
    await h.close();
  }
});

test('failing after a restart: non-escalated failing stays open on user message (E1) and gets one more attempt before escalating', async () => {
  const h = await oneFailingThenRestart();
  try {
    const s = h.session('session-pack');
    await userTurn(h, s, '说明写好了吗');
    assert.equal(failOf(h).length, 2);
    assert.equal(failOf(h)[0].attempt, 2);
  } finally {
    await h.close();
  }
});

test('restart: a session with no further turn keeps its record waiting (no judging point yet)', async () => {
  const h = await oneFailingThenRestart();
  try {
    assert.equal(groupsOf(h).waiting, 1, 'no judging point yet');
    assert.equal(h.reminders.book.open('session-pack').length, 1);
  } finally {
    await h.close();
  }
});
