// 0.2.2 「知道了」 on a failing / error state and 「在原会话修复」 (user 2026-12-05, NOTES
// 3rd edition decisions 1–17). The state reads idle until the session's next turn (a grey
// 「已处理」 record, kept across a restart). The fix prompt can be previewed without sending.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sessionHost } from './helpers/session-host.mjs';
import { effectiveState, stateAckHolds } from '../src/state-machine.js';
import { createRemindStore, sanitizeAcks, ACKS_MAX } from '../src/remind/store.js';
import { buildFixInPlacePrompt } from '../src/dispatch.js';

const DAY = 24 * 60 * 60 * 1000;
const snapOf = (h, id) => h.snapshot().sessions.find((x) => x.id === id);

async function turn(h, s, { user = null, actions = [] } = {}) {
  s.turnStart();
  if (user != null) s.user(user);
  await s.step();
  for (const act of actions) {
    await act();
    h.advance(1000);
    await s.step();
  }
  s.turnEnd();
}

const failTest = (s) => () => s.bash('npm test', 1, 'FAIL src/cart.test.js\n  expected 3, got 2');

// ---------------------------------------------------------------- the overlay

test('stateAckHolds / effectiveState: the ack reads idle only while state and stateAt are the acknowledged ones', () => {
  const rec = { state: 'failing', stateAt: 1000, lastEventAt: 1000 };
  const ack = { state: 'failing', stateAt: 1000, at: 2000 };
  assert.equal(stateAckHolds(rec, ack), true);
  assert.equal(effectiveState(rec, 3000, 24, ack), 'idle');
  assert.equal(effectiveState(rec, 3000, 24, null), 'failing');
  assert.equal(stateAckHolds({ ...rec, stateAt: 5000 }, ack), false, 'a newer failure shows again (decision 1)');
  assert.equal(stateAckHolds({ ...rec, state: 'error' }, ack), false);
  assert.equal(stateAckHolds({ state: 'done', stateAt: 1000 }, { state: 'done', stateAt: 1000 }), false, 'only failing / error');
});

test('acks.json: merged per session, null drops, older than 7 days and past 500 are left out', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-acks-'));
  const t = 1_800_000_000_000;
  try {
    const store = createRemindStore({ dshHome: dir, now: () => t });
    await store.saveAcks({ a: { state: 'failing', stateAt: 1, at: t - 10, projectId: 'p' }, b: { state: 'error', stateAt: 2, at: t - 5, projectId: '' } });
    await store.saveAcks({ a: null, c: { state: 'done', stateAt: 3, at: t } });
    assert.deepEqual(Object.keys(await store.readAcks()), ['b']);
    const old = sanitizeAcks({ sessions: { x: { state: 'failing', stateAt: 1, at: t - 8 * DAY } } }, t);
    assert.deepEqual(old, {});
    const many = {};
    for (let i = 0; i < ACKS_MAX + 3; i += 1) many[`s${i}`] = { state: 'failing', stateAt: i, at: t - 1000 + i };
    const kept = sanitizeAcks({ sessions: many }, t);
    assert.equal(Object.keys(kept).length, ACKS_MAX);
    assert.equal('s0' in kept, false, 'the oldest go first');
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  }
});

// ---------------------------------------------------------------- acknowledgeState

test('知道了 on a failing and on an error; refused for a session with nothing to acknowledge', async () => {
  const h = await sessionHost();
  try {
    const rpc = h.engine.endpoints;
    const failed = h.session('session-failed');
    await turn(h, failed, { user: 'x', actions: [failTest(failed)] });
    assert.equal(snapOf(h, failed.id).state, 'failing');
    assert.equal('failingOwned' in snapOf(h, failed.id), false, 'no reminder engine owns a failing any more');
    assert.equal(rpc.acknowledgeState({ sessionId: failed.id }).acknowledged, true);
    assert.equal(snapOf(h, failed.id).state, 'idle');
    const idle = h.session('session-idle');
    assert.throws(() => rpc.acknowledgeState({ sessionId: idle.id }), { code: 'slate/nothing-to-acknowledge' });
    assert.throws(() => rpc.acknowledgeState({ sessionId: 'session-none' }), { code: 'slate/session-not-found' });
    const e = h.session('session-e');
    e.turnStart();
    e.user('go on');
    await e.step();
    e.emit({ type: 'turn/end', data: { turn: e.turn, reason: { kind: 'error', error: { code: '529', message: 'API Error: 529 Overloaded' } } } });
    assert.equal(e.rec.state, 'error');
    assert.deepEqual(rpc.acknowledgeState({ sessionId: e.id }), { acknowledged: true, state: 'idle' });
    const snap = snapOf(h, e.id);
    assert.equal(snap.state, 'idle');
    assert.equal(snap.ackedState, 'error');
  } finally {
    await h.close();
  }
});

test('知道了 on a failing is kept across a restart', async () => {
  const a = await sessionHost();
  const s1 = a.session('session-a');
  await turn(a, s1, { user: 'x', actions: [failTest(s1)] });
  const stateAt = s1.rec.stateAt;
  a.engine.endpoints.acknowledgeState({ sessionId: s1.id });
  assert.equal(snapOf(a, s1.id).state, 'idle');
  await a.close({ keep: true });
  const h = await sessionHost({ dir: a.dir, startAt: a.now + 60_000 });
  try {
    await h.facts.load();
    const s = h.session('session-a');
    Object.assign(s.rec, { state: 'failing', stateAt, lastEventAt: stateAt });
    h.engine.hub.markDirty();
    assert.equal(snapOf(h, s.id).state, 'idle', 'read back from acks.json');
    assert.equal(snapOf(h, s.id).ackedState, 'failing');
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- dispatchFixInPlace

test('dispatchFixInPlace preview: the prompt as it would be sent, nothing sent',async () => {
  const h = await sessionHost();
  try {
    const rpc = h.engine.endpoints;
    const s = h.session('session-a');
    await turn(h, s, { user: 'fix the cart', actions: [failTest(s)] });
    const before = h.calls.gateway.length;
    const p = await rpc.dispatchFixInPlace({ sessionId: s.id, preview: true });
    assert.equal(p.sessionId, s.id);
    assert.match(p.prompt, /^I want you to fix this now.\nThis check just failed and has not passed since\./);
    assert.equal(h.calls.gateway.length, before, 'nothing sent');
    const sent = await rpc.dispatchFixInPlace({ sessionId: s.id });
    assert.equal(h.calls.gateway.at(-1).args.request.content[0].text, p.prompt, 'the preview is the text that is sent');
    assert.deepEqual(Object.keys(sent), ['sessionId']);
  } finally {
    await h.close();
  }
});

test('dispatchFixInPlace: two clicks at once send one prompt (review item 7)', async () => {
  const h = await sessionHost();
  try {
    const rpc = h.engine.endpoints;
    const s = h.session('session-a');
    await turn(h, s, { user: 'fix the cart', actions: [failTest(s)] });
    const before = h.calls.gateway.length;
    const [a, b] = await Promise.all([rpc.dispatchFixInPlace({ sessionId: s.id }), rpc.dispatchFixInPlace({ sessionId: s.id })]);
    assert.deepEqual(a, b, 'the second click gets the first result');
    assert.equal(h.calls.gateway.length - before, 1, 'one prompt went out');
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- prompts

// ---------------------------------------------------------------- hidden temp path (SPEC §5.6, 0.2.3)

const NOTE_HERE = {
  zh: '命令里的临时目录路径已隐去（显示为 [temp path]）；请用你在本会话里实际跑过的原命令。',
  en: 'The temp-directory path in this command is hidden (shown as [temp path]); use the original command you ran in this session.',
};
const NOTE_FRESH_ZH = '命令里的临时目录路径已隐去（显示为 [temp path]），这类临时路径通常已失效；请在项目里找到对应的测试命令，或按需新建临时目录后再跑。';
const count = (text, part) => text.split(part).length - 1;
/** The prompt with the placeholder, minus its note, equals the prompt for the same command without one. */
const withoutNote = (text, note) => text.split(`\n${note}`).join('').split(`\n   ${note}`).join('').split(`\n- ${note}`).join('');

test('hidden temp path: buildFixInPlacePrompt says once, after the command, to use the original command (zh / en); no placeholder, no note', () => {
  for (const lang of ['zh', 'en']) {
    const hidden = buildFixInPlacePrompt({ kind: 'failing', lang, command: 'node [temp path]/run.mjs', exitCode: 1, output: 'boom' });
    assert.equal(count(hidden, NOTE_HERE[lang]), 1, hidden);
    assert.match(hidden, new RegExp(`(?:命令：|Command: )node \\[temp path\\]/run\\.mjs\\n${NOTE_HERE[lang].replace(/[()[\]]/g, '\\$&')}\\n`));
    const plain = buildFixInPlacePrompt({ kind: 'failing', lang, command: 'node X/run.mjs', exitCode: 1, output: 'boom' });
    assert.equal(withoutNote(hidden, NOTE_HERE[lang]).replace('[temp path]', 'X'), plain);
    assert.equal(/临时目录路径|temp-directory path/.test(plain), false);
  }
  const host = buildFixInPlacePrompt({ kind: 'failing', lang: 'en', command: 'cat [host temp file]', exitCode: 1 });
  assert.match(host, /hidden \(shown as \[host temp file\]\)/);
});

test('hidden temp path: buildFixSessionPrompt (a new session) says the path is likely gone, once; no placeholder, no note', async () => {
  const { buildFixSessionPrompt } = await import('../src/dispatch.js');
  const hidden = buildFixSessionPrompt({ command: 'node [temp path]/run.mjs', exitCode: 1 });
  assert.equal(count(hidden, NOTE_FRESH_ZH), 1, hidden);
  assert.match(hidden, /- 失败命令：`node \[temp path\]\/run\.mjs`\n- 命令里的临时目录路径已隐去/);
  const plain = buildFixSessionPrompt({ command: 'node X/run.mjs', exitCode: 1 });
  assert.equal(withoutNote(hidden, NOTE_FRESH_ZH).split('[temp path]').join('X'), plain);
  assert.equal(/临时目录路径/.test(plain), false);
});

test('dispatchFixInPlace: a session with nothing to fix is refused; the failing prompt carries no earlier-reminder wording', async () => {
  const h = await sessionHost();
  try {
    const s = h.session('session-idle');
    await assert.rejects(h.engine.endpoints.dispatchFixInPlace({ sessionId: s.id, preview: true }), { code: 'slate/nothing-to-fix' });
  } finally {
    await h.close();
  }
  for (const lang of ['zh', 'en']) {
    const text = buildFixInPlacePrompt({ kind: 'failing', lang, command: 'npm test', exitCode: 1, reminded: 2, also: { files: ['a.js'], reminded: 2 } });
    assert.equal(/提醒过|reminded/.test(text), false, text);
  }
});
