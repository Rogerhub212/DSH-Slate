// SPEC §2.13 / FR-30 / AC-34 (unit half): away detection across windows and the summary numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/i18n/index.js';
import * as A from '../src/away.js';
import { createSessionIndex, createTracker } from '../src/tracker.js';

const tz = createTranslator('zh');
const te = createTranslator('en');
const T0 = Date.parse('2026-11-30T02:00:00.000Z');
const MIN = 60_000;
const iso = (ms) => new Date(ms).toISOString();

test('one window: hidden ≥ 30 minutes then shown → an absence with the checklist counts from when it hid', () => {
  let s = A.awayParse(null);
  s = A.awayOnVisible(s, { clientId: 'w1', now: T0 }).state;
  s = A.awayOnHidden(s, { clientId: 'w1', now: T0 + MIN, checklist: { p1: 9 } });
  const short = A.awayOnVisible(s, { clientId: 'w1', now: T0 + MIN + 29 * MIN });
  assert.equal(short.returned, null, '29 minutes is not away');
  s = A.awayOnHidden(short.state, { clientId: 'w1', now: T0 + 40 * MIN, checklist: { p1: 9 } });
  const back = A.awayOnVisible(s, { clientId: 'w1', now: T0 + 160 * MIN });
  assert.deepEqual(back.returned, { since: T0 + 40 * MIN, until: T0 + 160 * MIN, checklist: { p1: 9 }, dismissed: false });
  assert.deepEqual(back.state.last, back.returned);
  // Stored and read back (localStorage round trip), then dismissed until the next absence.
  const stored = A.awayParse(JSON.stringify(back.state));
  assert.deepEqual(stored.last, back.returned);
  const dismissed = A.awayDismiss(stored);
  assert.equal(dismissed.last.dismissed, true);
  assert.equal(A.awaySummary(tz, { sessions: [], projects: [] }, dismissed.last), null, 'closed banner stays closed');
  const again = A.awayOnVisible(A.awayOnHidden(dismissed, { clientId: 'w1', now: T0 + 200 * MIN, checklist: {} }), { clientId: 'w1', now: T0 + 240 * MIN });
  assert.equal(again.returned.dismissed, false, 'the next absence shows again');
});

test('several windows: away only while every window is hidden; it starts when the last one hid', () => {
  let s = A.awayParse(null);
  s = A.awayOnVisible(s, { clientId: 'w1', now: T0 }).state;
  s = A.awayOnVisible(s, { clientId: 'w2', now: T0 }).state;
  s = A.awayOnHidden(s, { clientId: 'w1', now: T0 + MIN, checklist: { p1: 3 } });
  // w2 is still visible (heartbeat): w1 coming back after an hour is not a return.
  s = A.awayHeartbeat(s, { clientId: 'w2', now: T0 + 60 * MIN });
  assert.equal(A.awayOnVisible(s, { clientId: 'w1', now: T0 + 61 * MIN }).returned, null);
  // Now both hide; w2 last at +70. w1 returns at +110: away 40 minutes, w2's checklist counts.
  s = A.awayOnHidden(s, { clientId: 'w1', now: T0 + 65 * MIN, checklist: { p1: 3 } });
  s = A.awayOnHidden(s, { clientId: 'w2', now: T0 + 70 * MIN, checklist: { p1: 4 } });
  const back = A.awayOnVisible(s, { clientId: 'w1', now: T0 + 110 * MIN });
  assert.equal(back.returned.since, T0 + 70 * MIN);
  assert.deepEqual(back.returned.checklist, { p1: 4 });
});

test('a window closed without a pagehide stops counting as visible after 3 minutes without a heartbeat', () => {
  let s = A.awayParse(null);
  s = A.awayOnVisible(s, { clientId: 'gone', now: T0 }).state;
  s = A.awayOnHidden(s, { clientId: 'w1', now: T0 + MIN, checklist: {} });
  const back = A.awayOnVisible(s, { clientId: 'w1', now: T0 + 45 * MIN });
  assert.ok(back.returned, 'the stale visible entry is ignored');
  assert.equal('gone' in back.state.windows, false, 'and pruned');
});

test('malformed storage reads as empty', () => {
  for (const raw of [null, '', 'x', '[]', '{"v":2}', JSON.stringify({ v: 1, windows: { a: { at: 'x' } }, last: { since: 5, until: 1 } })]) {
    const s = A.awayParse(raw);
    assert.equal(s.last, null);
    assert.deepEqual(Object.keys(s.windows), []);
  }
});

test('duration text: minutes / hours / days, zh and en', () => {
  assert.equal(A.awayDurationText(tz, 30 * MIN), '30 分钟');
  assert.equal(A.awayDurationText(tz, 125 * MIN), '2 小时');
  assert.equal(A.awayDurationText(tz, 3 * 24 * 60 * MIN), '3 天');
  assert.equal(A.awayDurationText(te, 61 * MIN), '1 hour');
  assert.equal(A.awayDurationText(te, 45 * MIN), '45 minutes');
  assert.equal(A.awayDurationText(te, 25 * 60 * MIN), '1 day');
});

// The AC-34 numbers fixture (also rendered by the ui-stress "away" scene).
const SINCE = T0;
const UNTIL = T0 + 120 * MIN;
const after = iso(SINCE + 10 * MIN);
const before = iso(SINCE - 10 * MIN);
export const AWAY_FIXTURE = {
  last: { since: SINCE, until: UNTIL, checklist: { p1: 9 }, checklistBack: { p1: 12 }, dismissed: false },
  snapshot: {
    sessions: [
      { id: 'd1', projectId: 'p1', state: 'done', doneAt: after, stateAt: after, verified: true },
      { id: 'd2', projectId: 'p1', state: 'done', doneAt: after, stateAt: after, verified: true },
      { id: 'd3', projectId: 'p1', state: 'done', doneAt: after, stateAt: after, verified: false },
      { id: 'd0', projectId: 'p1', state: 'done', doneAt: before, stateAt: before, verified: true },
      { id: 'f1', projectId: 'p1', state: 'failing', stateAt: after },
      { id: 'f0', projectId: 'p1', state: 'failing', stateAt: before },
      { id: 'a1', projectId: 'p1', state: 'approval', stateAt: before },
      { id: 'r1', projectId: 'p1', state: 'running', stateAt: after },
      { id: 'x1', projectId: 'p2', state: 'done', doneAt: after, stateAt: after, verified: false },
      { id: 'x2', projectId: 'p2', state: 'error', stateAt: after },
    ],
    projects: [
      { projectId: 'p1', checklist: { status: 'ok', done: 12, total: 30 } },
      { projectId: 'p2', checklist: null },
    ],
  },
};

test('summary numbers: project view (with checklist a → b) and all projects (no checklist)', () => {
  const p1 = A.awaySummary(tz, AWAY_FIXTURE.snapshot, AWAY_FIXTURE.last, { projectId: 'p1' });
  assert.deepEqual(
    { ...p1, durationText: p1.durationText },
    { sinceMs: SINCE, untilMs: UNTIL, durationText: '2 小时', done: 3, verified: 2, failing: 1, errors: 0, waiting: 1, checklistFrom: 9, checklistTo: 12 }
  );
  const all = A.awaySummary(tz, AWAY_FIXTURE.snapshot, AWAY_FIXTURE.last, { projectId: null });
  assert.equal(all.done, 4);
  assert.equal(all.verified, 2);
  assert.equal(all.errors, 1);
  assert.equal(Number.isNaN(all.checklistFrom), true, 'all projects: no checklist');
  assert.equal(A.awaySummary(tz, AWAY_FIXTURE.snapshot, null), null, 'never away');
});

test('checklist counts at departure come from the snapshot; unusable checklists are left out', () => {
  assert.deepEqual(A.awayChecklistCounts(AWAY_FIXTURE.snapshot), { p1: 12 });
  assert.deepEqual(A.awayChecklistCounts(null), {});
});

test('"waiting" (shown alongside, user 2026-12-01) counts everything that needs you now; a done session counts as done only', () => {
  const since = SINCE;
  const snap = {
    sessions: [
      // needed you before you left and still does: counted
      { id: 'w-old', projectId: 'p1', state: 'question', stateAt: iso(since - 3 * 60 * MIN) },
      { id: 'w-int', projectId: 'p1', state: 'interrupted', stateAt: iso(since - 10 * MIN) },
      // finished while you were away: done, not waiting
      { id: 'd-esc', projectId: 'p1', state: 'done', doneAt: iso(since + 10 * MIN), stateAt: iso(since + 10 * MIN), verified: false },
    ],
    projects: [{ projectId: 'p1', checklist: null }],
  };
  const s = A.awaySummary(tz, snap, { since, until: UNTIL, checklist: {}, dismissed: false }, { projectId: 'p1' });
  assert.equal(s.waiting, 2);
  assert.equal(s.done, 1);
});

// ---- user 2026-12-01: only the absence counts; nothing happened → no banner; acting hides it.
const later = iso(UNTIL + 3 * MIN);
const quiet = (extra = {}) => ({
  sessions: [{ id: 'old', projectId: 'p1', state: 'done', doneAt: before, stateAt: before, verified: true }],
  projects: [{ projectId: 'p1', checklist: { status: 'ok', done: 9, total: 30 } }],
  ...extra,
});
const LAST = { since: SINCE, until: UNTIL, checklist: { p1: 9 }, dismissed: false };

test('rule 1: nothing happened while away (Desktop closed and reopened) → no banner, in both views', () => {
  assert.equal(A.awaySummary(tz, quiet(), LAST, { projectId: 'p1' }), null);
  assert.equal(A.awaySummary(tz, quiet(), LAST, { projectId: null }), null);
});

test('rule 1: "waiting" alone never shows the banner; with a real event it rides along', () => {
  const snap = quiet();
  snap.sessions.push({ id: 'ask', projectId: 'p1', state: 'approval', stateAt: before }, { id: 'run', projectId: 'p1', state: 'running', stateAt: after });
  assert.equal(A.awaySummary(tz, snap, LAST, { projectId: 'p1' }), null, 'only waiting');
  snap.sessions.push({ id: 'd', projectId: 'p1', state: 'done', doneAt: after, stateAt: after, verified: false });
  const s = A.awaySummary(tz, snap, LAST, { projectId: 'p1' });
  assert.deepEqual([s.done, s.waiting], [1, 1]);
});

test('rule 2: what happens after coming back never counts (the 12:46 return / 12:49 done case)', () => {
  // User 2026-12-01: away 09:27:37 → 12:46:17, a session finished at 12:49:12.
  const since = Date.parse('2026-12-01T01:27:37.000Z');
  const until = Date.parse('2026-12-01T04:46:17.000Z');
  const doneLater = iso(Date.parse('2026-12-01T04:49:12.000Z'));
  const snap = {
    sessions: [
      { id: 'late', projectId: 'p1', state: 'done', doneAt: doneLater, stateAt: doneLater, verified: true },
      { id: 'lateFail', projectId: 'p1', state: 'failing', stateAt: doneLater },
      { id: 'lateErr', projectId: 'p1', state: 'error', stateAt: doneLater },
    ],
    projects: [{ projectId: 'p1', checklist: { status: 'ok', done: 9, total: 30 } }],
  };
  assert.equal(A.awaySummary(tz, snap, { since, until, checklist: { p1: 9 }, dismissed: false }, { projectId: 'p1' }), null, 'nothing in the absence: no 「完成 1」');
  assert.equal(A.awaySummary(tz, snap, { since, until, checklist: { p1: 9 }, dismissed: false }, { projectId: null }), null);
});

test('rule 2: the banner stays fixed — later events and later checklist ticks do not change it', () => {
  const snap = quiet();
  snap.sessions.push({ id: 'd', projectId: 'p1', state: 'done', doneAt: after, stateAt: after, verified: true });
  const first = A.awaySummary(tz, snap, LAST, { projectId: 'p1' });
  snap.sessions.push({ id: 'd2', projectId: 'p1', state: 'done', doneAt: later, stateAt: later, verified: true });
  assert.deepEqual(A.awaySummary(tz, snap, LAST, { projectId: 'p1' }), first);
  // Checklist: counts when you left → the first snapshot after coming back.
  let state = { v: 1, windows: {}, last: { ...LAST } };
  state = A.awayOnBackSnapshot(state, { projects: [{ projectId: 'p1', checklist: { status: 'ok', done: 11, total: 30 } }] });
  assert.deepEqual(state.last.checklistBack, { p1: 11 });
  const once = A.awayOnBackSnapshot(state, { projects: [{ projectId: 'p1', checklist: { status: 'ok', done: 14, total: 30 } }] });
  assert.equal(once, state, 'recorded once');
  snap.projects[0].checklist.done = 14;
  const s = A.awaySummary(tz, snap, state.last, { projectId: 'p1' });
  assert.deepEqual([s.checklistFrom, s.checklistTo], [9, 11]);
  // A checklist change alone is enough for the banner.
  const ck = A.awaySummary(tz, quiet(), state.last, { projectId: 'p1' });
  assert.deepEqual([ck.done, ck.checklistFrom, ck.checklistTo], [0, 9, 11]);
  // Stored and read back.
  assert.deepEqual(A.awayParse(JSON.stringify(state)).last.checklistBack, { p1: 11 });
});

test('rule 3: the user acting after coming back hides the banner like ✕; earlier or missing actions do not', () => {
  assert.equal(A.awayUserActed(LAST, { userActedAt: later }), true);
  assert.equal(A.awayUserActed(LAST, { userActedAt: iso(UNTIL) }), false, 'not after the return');
  assert.equal(A.awayUserActed(LAST, { userActedAt: after }), false, 'acted while away (another device)');
  assert.equal(A.awayUserActed(LAST, { userActedAt: null }), false);
  assert.equal(A.awayUserActed(LAST, {}), false);
  assert.equal(A.awayUserActed({ ...LAST, dismissed: true }, { userActedAt: later }), false, 'already closed');
  const state = A.awayDismiss({ v: 1, windows: {}, last: { ...LAST } });
  const snap = quiet();
  snap.sessions.push({ id: 'd', projectId: 'p1', state: 'done', doneAt: after, stateAt: after, verified: true });
  assert.equal(A.awaySummary(tz, snap, state.last, { projectId: 'p1' }), null);
});

test('rule 3 signal (Host): only what the user does counts — never the model continuing or a follow-up wake', () => {
  const acted = [];
  let clock = 1000;
  const index = createSessionIndex();
  const tracker = createTracker({ get: () => undefined }, { index, now: () => clock, setTimer: () => 0, onUserAction: (at) => acted.push(at) });
  const s1 = { id: 'session-a' };
  const send = (session, type, data, seq) => { clock += 1; tracker.handleEvent(session, { type, seq, time: clock, data }); };
  const text = (t) => [{ type: 'text', text: t }];
  // The model runs on its own: turn, tools, reply, retries, its own turn end.
  send(s1, 'turn/start', { turn: 1 }, 1);
  send(s1, 'tool/call', { callId: 'c1', name: 'bash', arguments: { command: 'npm test' } }, 2);
  send(s1, 'tool/result', { callId: 'c1', content: 'ok' }, 3);
  send(s1, 'assistant/message', { message: { content: text('done') } }, 4);
  send(s1, 'turn/end', { turn: 1, reason: { kind: 'completed' } }, 5);
  // Other plugins and Slate itself: a follow-up wake, a Strata note, a runtime-context snapshot.
  send(s1, 'user/message', { source: { kind: 'dsh-slate' }, form: 'notice', content: text('Slate 自动提醒，不是用户发的') }, 6);
  send(s1, 'user/message', { source: { kind: 'strata' }, form: 'notice', content: text('fold') }, 7);
  send(s1, 'user/message', { source: { kind: 'runtime-context' }, content: text('cwd') }, 8);
  send(s1, 'turn/start', { turn: 2 }, 9);
  // Approvals the user did not decide.
  send(s1, 'approval/asked', { id: 'ap1', toolName: 'bash', callId: 'c2' }, 10);
  send(s1, 'approval/decided', { id: 'ap1', outcome: 'unavailable' }, 11);
  send(s1, 'approval/decided', { id: 'ap1', outcome: 'cancelled' }, 12);
  assert.deepEqual(acted, [], 'nothing the user did yet');
  // The user: approves, answers a question, sends a message.
  send(s1, 'approval/asked', { id: 'ap2', toolName: 'bash', callId: 'c3' }, 13);
  send(s1, 'approval/decided', { id: 'ap2', outcome: 'allowed-once' }, 14);
  assert.equal(acted.length, 1, 'approved');
  send(s1, 'tool/call', { callId: 'q1', name: 'ask_user_question', arguments: { questions: [{ question: 'Which?' }] } }, 15);
  send(s1, 'tool/result', { callId: 'q1', content: 'A' }, 16);
  assert.equal(acted.length, 2, 'answered');
  send(s1, 'user/message', { source: { kind: 'user' }, content: text('继续，改一下按钮') }, 17);
  assert.equal(acted.length, 3, 'sent a message');
  send(s1, 'approval/decided', { id: 'ap3', outcome: 'rejected' }, 18);
  assert.equal(acted.length, 4, 'rejected counts too');
  // Machine-maintenance and subagent sessions never count.
  send({ id: 'session-m' }, 'user/message', { source: { kind: 'user' }, content: text('[dsh-mem0:delegated review] tidy memories') }, 1);
  send({ id: 'session-m' }, 'user/message', { source: { kind: 'user' }, content: text('next') }, 2);
  send({ id: 'session-sub', header: { origin: 'subagent', parentSessionId: 'session-a' } }, 'user/message', { source: { kind: 'user' }, content: text('subtask') }, 1);
  assert.equal(acted.length, 4, 'machine / subagent messages ignored');
  tracker.dispose();
});

test('checklist after coming back (user 2026-12-01 fix): a fresh Host start sends snapshots before the checklists load', () => {
  const left = { v: 1, windows: {}, last: { since: SINCE, until: UNTIL, checklist: { p1: 9, p2: 4 }, dismissed: false } };
  const proj = (pid, checklist) => ({ projectId: pid, checklist });
  // 1st snapshot: projects listed, checklists not loaded yet → nothing recorded, nothing to show.
  const first = { sessions: [], projects: [proj('p1', null)] };
  const s1 = A.awayOnBackSnapshot(left, first);
  assert.equal(s1, left, 'not loaded: not recorded (no empty result taken as done)');
  assert.deepEqual(A.awayPendingBack(s1.last), ['p1', 'p2']);
  assert.equal(A.awaySummary(tz, first, s1.last, { projectId: 'p1' }), null, 'waiting for the count: no banner yet');
  // The current count is never used in its place, even when the snapshot already has one.
  const tickedNow = { sessions: [], projects: [proj('p1', { status: 'ok', done: 15, total: 30 })] };
  assert.equal(A.awaySummary(tz, tickedNow, s1.last, { projectId: 'p1' }), null, 'no count after coming back yet: not compared');
  // 2nd snapshot: p1 loaded (11), p2 still loading → p1 recorded, p2 keeps waiting.
  const second = { sessions: [], projects: [proj('p1', { status: 'ok', done: 11, total: 30 }), proj('p2', null)] };
  const s2 = A.awayOnBackSnapshot(s1, second);
  assert.deepEqual(s2.last.checklistBack, { p1: 11 });
  assert.deepEqual(A.awayPendingBack(s2.last), ['p2']);
  const shown = A.awaySummary(tz, second, s2.last, { projectId: 'p1' });
  assert.deepEqual([shown.checklistFrom, shown.checklistTo, shown.done], [9, 11, 0], 'a → b reported once loaded');
  // 3rd snapshot: p2 settles on a hint (no boxes) → known, without a count; p1 is not re-read.
  const third = { sessions: [], projects: [proj('p1', { status: 'ok', done: 20, total: 30 }), proj('p2', { status: 'nobox', done: 0, total: 0 })] };
  const s3 = A.awayOnBackSnapshot(s2, third);
  assert.deepEqual(s3.last.checklistBack, { p1: 11, p2: null });
  assert.deepEqual(A.awayPendingBack(s3.last), []);
  assert.equal(A.awayOnBackSnapshot(s3, third), s3, 'all known: nothing more to record');
  assert.equal(A.awaySummary(tz, third, s3.last, { projectId: 'p2' }), null, 'p2: no usable count, nothing else → no banner');
  assert.deepEqual([A.awaySummary(tz, third, s3.last, { projectId: 'p1' }).checklistTo], [11], 'fixed at 11, not today\'s 20');
  // Closed banner: stops recording.
  const closed = A.awayDismiss(s1);
  assert.equal(A.awayOnBackSnapshot(closed, second), closed);
  // Stored and read back, nulls included.
  assert.deepEqual(A.awayParse(JSON.stringify(s3)).last.checklistBack, { p1: 11, p2: null });
});
