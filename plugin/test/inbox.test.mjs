// SPEC §4.2.4 / FR-29 / AC-33 (unit half): the `pendingInteraction` adapter in src/inbox.js.
// The fixtures copy the shape of DSH 0.2.2-rc.5 (`dsh-client-ui-approval` PendingApproval,
// `dsh-client-ui-user-questions` PendingQuestion, `dsh-client-ui-session` sessionStatus):
// getter `answerable` on approvals, an own-property `snapshot()` and `dismissal` on questions.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../src/inbox.js';

const V = '0.2.2-rc.5';
const V030 = '0.3.0-rc.1';
const SID = 'session-1';

class FakeApproval {
  constructor(sessionId, { toolName = 'bash', reason = 'escalate sandbox to danger-full-access: touch ../x', callId = 'call_1' } = {}) {
    this.kind = 'approval';
    this.key = 'approval:1';
    this.sessionId = sessionId;
    this.toolName = toolName;
    this.callId = callId;
    this.reason = reason;
    this.calls = [];
    this.settled = false;
  }
  get answerable() {
    return !this.settled;
  }
  answer(outcome) {
    if (this.settled) return Promise.reject(new Error('already settled'));
    this.settled = true;
    this.calls.push(outcome);
    return Promise.resolve();
  }
}

class FakeQuestion {
  constructor(sessionId, questions, { callId: cid = 'call_q', channel = 'waterfall', closed = false, review } = {}) {
    const callId = cid === null ? undefined : cid;
    this.kind = questions.length === 1 && questions[0].intent?.kind === 'plan-review' ? 'plan-review' : 'question';
    this.key = `question:${sessionId}:${callId}`;
    this.sessionId = sessionId;
    this.questions = questions;
    this.callId = callId;
    this.review = review;
    this.dismissal = callId === undefined ? 'cancel' : 'hide';
    this.answers = [];
    this.dismissed = 0;
    this.snapshot = () => ({ state: 'open', waitState: 'counting', countdown: undefined, channel, closed });
  }
  answer(a) {
    this.answers.push(a);
    return Promise.resolve();
  }
  dismiss() {
    this.dismissed += 1;
    return Promise.resolve();
  }
}

function uiSession(pending, sessionId = SID) {
  const listeners = new Set();
  const map = new Map([[sessionId, { running: true, pendingInteraction: pending, completionUnread: false }]]);
  return {
    sessionStatus: {
      getSnapshot: () => map,
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    },
    emit: () => listeners.forEach((fn) => fn()),
    listeners,
  };
}

function uiSession030(pending, sessionId = SID) {
  const listeners = new Set();
  const map = new Map(pending === undefined ? [] : [[sessionId, pending]]);
  return {
    pendingInteractions: {
      getSnapshot: () => map,
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    },
    emit: () => listeners.forEach((fn) => fn()),
    listeners,
  };
}

const color = [{ id: 'color', question: 'Which color?', options: [{ label: 'Red' }, { label: 'Blue' }] }];

test('approval: read at 0.2.2-rc.5, answered with allowed-once / rejected only', async () => {
  const p = new FakeApproval(SID);
  const read = I.inboxRead(uiSession(p), SID, V);
  assert.equal(read.kind, 'approval');
  assert.equal(read.toolName, 'bash');
  assert.match(read.reason, /danger-full-access/);
  await assert.rejects(I.inboxAnswerApproval(read, 'allowed-always'), /not answerable/);
  await I.inboxAnswerApproval(read, 'allowed-once');
  assert.deepEqual(p.calls, ['allowed-once']);
  assert.equal(I.inboxRead(uiSession(p), SID, V), null, 'answered: answerable is false, nothing to show');
  await assert.rejects(I.inboxAnswerApproval(read, 'rejected'), /not answerable/);

  const q = new FakeApproval(SID);
  await I.inboxAnswerApproval(I.inboxRead(uiSession(q), SID, V), 'rejected');
  assert.deepEqual(q.calls, ['rejected']);
});

test('pinning: an unknown or other host version, or no version, falls back to the jump', () => {
  const p = new FakeApproval(SID);
  assert.deepEqual(I.INBOX_VERIFIED_HOSTS, ['0.2.2-rc.5', '0.3.0-rc.1']);
  for (const v of [undefined, null, '', '0.2.2', '0.2.3-rc.1', '0.2.1-rc.5', '0.3.0', '0.3.1', 1]) assert.equal(I.inboxRead(uiSession(p), SID, v), null, String(v));
  assert.ok(I.inboxRead(uiSession(p), SID, V));
  assert.ok(I.inboxRead(uiSession030(p), SID, V030));
});

test('fallback: no uiSession, wrong status shape, other session, wrong pending shape → null', () => {
  const p = new FakeApproval(SID);
  assert.equal(I.inboxRead(null, SID, V), null, 'no uiSession');
  assert.equal(I.inboxRead({}, SID, V), null, 'no sessionStatus');
  assert.equal(I.inboxRead({ sessionStatus: { getSnapshot: () => new Map() } }, SID, V), null, 'no subscribe');
  assert.equal(I.inboxRead({ sessionStatus: { getSnapshot: () => ({}), subscribe() {} } }, SID, V), null, 'snapshot is not a map');
  assert.equal(I.inboxRead({ sessionStatus: { getSnapshot: () => { throw new Error('x'); }, subscribe() {} } }, SID, V), null, 'throws');
  assert.equal(I.inboxRead(uiSession(p), 'session-other', V), null, 'session not held by this host (other process / Headless)');
  assert.equal(I.inboxRead(uiSession(undefined), SID, V), null, 'nothing pending');
  assert.equal(I.inboxRead(uiSession(Object.assign(new FakeApproval(SID), { sessionId: 'session-x' })), SID, V), null, 'pending for another session');
  assert.equal(I.inboxRead(uiSession({ kind: 'approval', key: 'k', sessionId: SID, toolName: 'bash', answerable: true }), SID, V), null, 'no answer()');
  assert.equal(I.inboxRead(uiSession({ kind: 'approval', key: 'k', sessionId: SID, toolName: 'bash', answer() {} }), SID, V), null, 'answerable missing');
  assert.equal(I.inboxRead(uiSession({ kind: 'approval', key: 'k', sessionId: SID, toolName: 7, answerable: true, answer() {} }), SID, V), null, 'toolName not a string');
  assert.equal(I.inboxRead(uiSession({ kind: 'goal', key: 'k', sessionId: SID }), SID, V), null, 'unknown kind');
  assert.equal(I.inboxRead(uiSession(Object.assign(new FakeApproval(SID), { key: '' })), SID, V), null, 'no key');
});

test('question: single choice answers { answers: [{ id, selected }] }; the result is the selected label', async () => {
  const p = new FakeQuestion(SID, color);
  const read = I.inboxRead(uiSession(p), SID, V);
  assert.equal(read.kind, 'question');
  assert.equal(read.inline, true);
  assert.equal(read.canSkip, false, 'a tool-call card only hides on dismiss: no Skip');
  assert.equal(I.inboxBuildAnswers(read.questions, {}), null, 'nothing picked yet');
  const batch = I.inboxBuildAnswers(read.questions, { color: ['Red', 'Blue'] });
  assert.deepEqual(batch, { answers: [{ id: 'color', selected: ['Blue'] }] }, 'single choice keeps the last pick');
  await I.inboxAnswerQuestion(read, batch);
  assert.deepEqual(p.answers, [{ answers: [{ id: 'color', selected: ['Blue'] }] }]);
  await assert.rejects(I.inboxSkip(read), /not skippable/);
});

test('question: multi-select, labels not offered are dropped, skip only for a card the Host never named', async () => {
  const qs = [
    { id: 'a', question: 'Pick', options: [{ label: 'x' }, { label: 'y' }, { label: 'z' }], multiSelect: true },
    { id: 'b', question: 'One', options: [{ label: 'yes' }, { label: 'no' }] },
  ];
  const p = new FakeQuestion(SID, qs, { callId: null });
  const read = I.inboxRead(uiSession(p), SID, V);
  assert.equal(read.canSkip, true);
  assert.equal(I.inboxBuildAnswers(read.questions, { a: ['x'] }), null, 'every question needs an answer');
  assert.deepEqual(I.inboxBuildAnswers(read.questions, { a: ['x', 'z', 'x', 'nope'], b: ['no'] }), { answers: [{ id: 'a', selected: ['x', 'z'] }, { id: 'b', selected: ['no'] }] });
  await I.inboxSkip(read);
  assert.equal(p.dismissed, 1);
});

test('question: free text or more than three questions → "open session to answer"', () => {
  const free = new FakeQuestion(SID, [{ id: 'why', question: 'Why?' }]);
  assert.equal(I.inboxRead(uiSession(free), SID, V).inline, false);
  const many = new FakeQuestion(SID, [1, 2, 3, 4].map((n) => ({ id: `q${n}`, question: `Q${n}`, options: [{ label: 'a' }] })));
  assert.equal(I.inboxRead(uiSession(many), SID, V).inline, false);
  const three = new FakeQuestion(SID, [1, 2, 3].map((n) => ({ id: `q${n}`, question: `Q${n}`, options: [{ label: 'a' }] })));
  assert.equal(I.inboxRead(uiSession(three), SID, V).inline, true);
  return assert.rejects(I.inboxAnswerQuestion(I.inboxRead(uiSession(free), SID, V), { answers: [{ id: 'why', selected: ['x'] }] }), /not answerable/);
});

test('plan review: read as kind plan-review with the approve / decline options', async () => {
  const plan = [{ id: 'plan', question: 'Approve this plan?', detail: '# Plan', options: [{ label: 'Approve' }, { label: 'Revise' }], intent: { kind: 'plan-review', approve: 'Approve' } }];
  const p = new FakeQuestion(SID, plan);
  const read = I.inboxRead(uiSession(p), SID, V);
  assert.equal(read.kind, 'plan-review');
  assert.deepEqual(read.questions[0].options.map((o) => o.label), ['Approve', 'Revise']);
  await I.inboxAnswerQuestion(read, I.inboxBuildAnswers(read.questions, { plan: ['Approve'] }));
  assert.deepEqual(p.answers[0], { answers: [{ id: 'plan', selected: ['Approve'] }] });
});

test('question: no channel, closed card, read-only review card, malformed questions → null', () => {
  assert.equal(I.inboxRead(uiSession(new FakeQuestion(SID, color, { channel: 'none' })), SID, V), null);
  assert.equal(I.inboxRead(uiSession(new FakeQuestion(SID, color, { closed: true })), SID, V), null);
  assert.equal(I.inboxRead(uiSession(new FakeQuestion(SID, color, { review: [{ id: 'color', selected: ['Red'] }] })), SID, V), null);
  assert.equal(I.inboxRead(uiSession(new FakeQuestion(SID, [])), SID, V), null);
  assert.equal(I.inboxRead(uiSession(new FakeQuestion(SID, [{ id: 1, question: 'x' }])), SID, V), null);
  assert.equal(I.inboxRead(uiSession(new FakeQuestion(SID, [{ id: 'a', question: 'x', options: 'no' }])), SID, V), null);
  assert.equal(I.inboxRead(uiSession(new FakeQuestion(SID, [{ id: 'a', question: 'x', options: [{}] }])), SID, V), null);
  const noSnap = new FakeQuestion(SID, color);
  delete noSnap.snapshot;
  assert.equal(I.inboxRead(uiSession(noSnap), SID, V), null);
});

test('errors in the host object become rejections (the caller says "did not take effect")', async () => {
  const p = new FakeApproval(SID);
  p.answer = () => Promise.reject(new Error('pending approval approval:1 is already settled'));
  await assert.rejects(I.inboxAnswerApproval(I.inboxRead(uiSession(p), SID, V), 'allowed-once'));
  const q = new FakeQuestion(SID, color);
  q.answer = () => Promise.reject(new Error('no channel accepts an answer yet'));
  await assert.rejects(I.inboxAnswerQuestion(I.inboxRead(uiSession(q), SID, V), { answers: [{ id: 'color', selected: ['Red'] }] }));
});

test('subscribe: forwards status changes, no-op without uiSession', () => {
  const ui = uiSession(new FakeApproval(SID));
  let n = 0;
  const off = I.inboxSubscribe(ui, () => (n += 1));
  ui.emit();
  off();
  ui.emit();
  assert.equal(n, 1);
  assert.equal(typeof I.inboxSubscribe(null, () => {}), 'function');
  assert.equal(typeof I.inboxSubscribe({ sessionStatus: { subscribe: () => { throw new Error('x'); } } }, () => {}), 'function');
  assert.equal(typeof I.inboxSubscribe({ pendingInteractions: { subscribe: () => { throw new Error('x'); } } }, () => {}), 'function');
});

test('0.3.0-rc.1 pendingInteractions: approval, question, plan-review, subscribe, and shape guards', async () => {
  const appr = new FakeApproval(SID);
  const readAppr = I.inboxRead(uiSession030(appr), SID, V030);
  assert.equal(readAppr?.kind, 'approval');
  assert.equal(readAppr.toolName, 'bash');
  await I.inboxAnswerApproval(readAppr, 'allowed-once');
  assert.deepEqual(appr.calls, ['allowed-once']);
  assert.equal(I.inboxRead(uiSession030(appr), SID, V030), null);

  const q = Object.assign(new FakeQuestion(SID, color, { callId: null }), { withdrawn: () => false, markAnswersMoved: () => true });
  const readQ = I.inboxRead(uiSession030(q), SID, V030);
  assert.equal(readQ?.kind, 'question');
  assert.equal(readQ.inline, true);
  assert.equal(readQ.canSkip, true);
  await I.inboxAnswerQuestion(readQ, I.inboxBuildAnswers(readQ.questions, { color: ['Red'] }));
  assert.deepEqual(q.answers, [{ answers: [{ id: 'color', selected: ['Red'] }] }]);
  await I.inboxSkip(readQ);
  assert.equal(q.dismissed, 1);

  const plan = [{ id: 'plan', question: 'Approve this plan?', options: [{ label: 'Approve' }, { label: 'Revise' }], intent: { kind: 'plan-review', approve: 'Approve' } }];
  const planQ = new FakeQuestion(SID, plan);
  const readPlan = I.inboxRead(uiSession030(planQ), SID, V030);
  assert.equal(readPlan?.kind, 'plan-review');
  await I.inboxAnswerQuestion(readPlan, I.inboxBuildAnswers(readPlan.questions, { plan: ['Approve'] }));
  assert.deepEqual(planQ.answers, [{ answers: [{ id: 'plan', selected: ['Approve'] }] }]);

  const ui030 = uiSession030(new FakeApproval(SID));
  assert.ok(I.inboxStatusMap(ui030)?.get(SID));
  let ticks = 0;
  const off = I.inboxSubscribe(ui030, () => (ticks += 1));
  ui030.emit();
  off();
  ui030.emit();
  assert.equal(ticks, 1);

  // Wrapped 0.2.x wrapper placed directly inside 0.3.x pendingInteractions must be rejected as malformed.
  assert.equal(I.inboxRead(uiSession030({ pendingInteraction: new FakeApproval(SID) }), SID, V030), null);
  assert.equal(I.inboxRead({ pendingInteractions: { getSnapshot: () => new Map() } }, SID, V030), null);
  assert.equal(I.inboxRead({ pendingInteractions: { getSnapshot: () => ({}), subscribe() {} } }, SID, V030), null);
  assert.equal(I.inboxRead({ pendingInteractions: { getSnapshot: () => { throw new Error('x'); }, subscribe() {} } }, SID, V030), null);
});
