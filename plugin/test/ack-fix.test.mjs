// 0.2.2 「知道了」 on a failing / error state and 「在原会话修复 / 处理」 (user 2026-12-05, NOTES
// 3rd edition decisions 1–17). The state reads idle until the session's next turn (a grey
// 「已处理」 record, kept across a restart); every escalated cause closes in the same click; a
// failing cause re-arms, so a failure in a later turn shows again. The fix prompt can be
// previewed without sending, and a 「要你看」 reminder of any kind can be handled in place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { remindHost } from './helpers/remind-host.mjs';
import { effectiveState, stateAckHolds } from '../src/state-machine.js';
import { createRemindStore, sanitizeAcks, ACKS_MAX } from '../src/remind/store.js';
import { buildFixInPlacePrompt, buildHandleHerePrompt } from '../src/dispatch.js';
import {
  sbAckedSessions, sbAllView, sbCauseTimes, sbEscalatedEntries, sbFixLayout, sbHandleHere, sbIsAcked, sbNeedsYou,
} from '../src/ui/model.js';

const DAY = 24 * 60 * 60 * 1000;
const ofKind = (h, kind) => h.log().filter((e) => e.kind === kind);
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
  for (let i = 0; i < 6; i += 1) {
    if (!s.turnStopping().length) break;
    await s.step();
  }
  s.turnEnd();
}

const failTest = (s) => () => s.bash('npm test', 1, 'FAIL src/cart.test.js\n  expected 3, got 2');

async function escalateFailing(h, s) {
  await turn(h, s, { user: 'x', actions: [failTest(s)] });
  await turn(h, s, { user: 'y', actions: [failTest(s)] });
  assert.equal(ofKind(h, 'failing')[0].response, 'escalated');
  return ofKind(h, 'failing')[0];
}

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

test('知道了 on an escalated failing: idle, grey 已处理 record, the cause closes; the next turn clears it and a new failure needs you again', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const rpc = h.engine.endpoints;
    const s = h.session('session-a');
    const e = await escalateFailing(h, s);
    assert.equal(sbNeedsYou(snapOf(h, s.id)), true);
    const res = await rpc.acknowledgeState({ sessionId: s.id });
    assert.deepEqual(res, { acknowledged: true, state: 'idle', escalated: false });
    assert.equal(s.rec.state, 'failing', 'the record keeps its state; only the reading changes');
    let snap = snapOf(h, s.id);
    assert.equal(snap.state, 'idle');
    assert.equal(snap.ackedState, 'failing');
    assert.equal(typeof snap.ackedAt, 'string');
    assert.equal(snap.escalated, false);
    assert.equal(sbNeedsYou(snap), false);
    assert.equal(sbIsAcked(snap), true);
    assert.deepEqual(sbAckedSessions(h.snapshot()).map((x) => x.id), [s.id]);
    assert.deepEqual(sbAllView(h.snapshot()).acked.map((x) => x.id), [s.id]);
    assert.equal(ofKind(h, 'failing')[0].response, 'acknowledged');
    assert.equal(h.reminders.book.acknowledged(h.reminders.book.get(e.causeId)), false, 'not for good: it re-arms');
    // A new turn fails the same way: shown again (decision 1), the ack is gone.
    await turn(h, s, { user: 'z', actions: [failTest(s)] });
    snap = snapOf(h, s.id);
    assert.equal(snap.state, 'failing');
    assert.equal(snap.ackedAt, undefined);
    assert.equal(sbNeedsYou(snap), true);
  } finally {
    await h.close();
  }
});

test('知道了 on an error; refused for a failing Slate still handles and for a session with nothing to acknowledge', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const rpc = h.engine.endpoints;
    const owned = h.session('session-owned');
    await turn(h, owned, { user: 'x', actions: [failTest(owned)] });
    assert.equal(snapOf(h, owned.id).failingOwned, true);
    assert.throws(() => rpc.acknowledgeState({ sessionId: owned.id }), { code: 'slate/cause-not-found' });
    const idle = h.session('session-idle');
    assert.throws(() => rpc.acknowledgeState({ sessionId: idle.id }), { code: 'slate/cause-not-found' });
    assert.throws(() => rpc.acknowledgeState({ sessionId: 'session-none' }), { code: 'slate/session-not-found' });
    const e = h.session('session-e');
    e.turnStart();
    e.user('go on');
    await e.step();
    e.emit({ type: 'turn/end', data: { turn: e.turn, reason: { kind: 'error', error: { code: '529', message: 'API Error: 529 Overloaded' } } } });
    assert.equal(e.rec.state, 'error');
    assert.deepEqual(rpc.acknowledgeState({ sessionId: e.id }), { acknowledged: true, state: 'idle', escalated: false });
    const snap = snapOf(h, e.id);
    assert.equal(snap.state, 'idle');
    assert.equal(snap.ackedState, 'error');
  } finally {
    await h.close();
  }
});

test('知道了 on a failing that came straight to the user (reminders off) is kept across a restart', async () => {
  const a = await remindHost({ settings: { remindLevel: 'off' } });
  const s1 = a.session('session-a');
  await turn(a, s1, { user: 'x', actions: [failTest(s1)] });
  const stateAt = s1.rec.stateAt;
  a.engine.endpoints.acknowledgeState({ sessionId: s1.id });
  assert.equal(snapOf(a, s1.id).state, 'idle');
  await a.close({ keep: true });
  const h = await remindHost({ settings: { remindLevel: 'off' }, dir: a.dir, startAt: a.now + 60_000 });
  try {
    await h.reminders.load();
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
  const h = await remindHost({ settings: { remindLevel: 'off' } });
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
    assert.equal(sent.replied, false);
  } finally {
    await h.close();
  }
});

test('dispatchFixInPlace: two clicks at once send one prompt (review item 7)', async () => {
  const h = await remindHost({ settings: { remindLevel: 'off' } });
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

test('在原会话处理 on an escalated loop: the handle-here prompt names the command; the cause closes as replied', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2, remindMaxRepeats: 1 } });
  try {
    const rpc = h.engine.endpoints;
    const s = h.session('session-pack');
    await turn(h, s, { user: '打包', actions: [() => s.bash('npm test', 1)] });
    await turn(h, s, { user: '再试一次', actions: [() => s.bash('npm test', 1)] });
    await turn(h, s, { user: '还是失败', actions: [() => s.bash('npm test', 1)] });
    const esc = ofKind(h, 'loop')[0];
    assert.equal(esc.response, 'escalated');
    const snap = snapOf(h, s.id);
    assert.ok(sbHandleHere(snap, snap.reminder, { protocol: 'http:', capabilities: { dispatch: true } }));
    const p = await rpc.dispatchFixInPlace({ sessionId: s.id, causeId: esc.causeId, preview: true });
    assert.match(p.prompt, /npm test/);
    assert.match(p.prompt, /换了参数还是一直失败/);
    assert.equal(/Slate|插件/.test(p.prompt), false);
    const res = await rpc.dispatchFixInPlace({ sessionId: s.id, causeId: esc.causeId });
    assert.equal(res.replied, true);
    assert.equal(ofKind(h, 'loop')[0].response, 'replied');
    assert.equal(s.rec.escalated, false);
  } finally {
    await h.close();
  }
});

test('在原会话修复 on an error handles the error only: an escalated loop of the session stays escalated', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindTypes: { failing: false }, remindLoopThreshold: 2, remindMaxRepeats: 1 } });
  try {
    const rpc = h.engine.endpoints;
    const s = h.session('session-pack');
    await turn(h, s, { user: '打包', actions: [() => s.bash('npm test', 1)] });
    await turn(h, s, { user: '再试一次', actions: [() => s.bash('npm test', 1)] });
    await turn(h, s, { user: '还是失败', actions: [() => s.bash('npm test', 1)] });
    assert.equal(ofKind(h, 'loop')[0].response, 'escalated');
    // The next turn (the model running on, no user message) ends in an API error.
    s.turnStart();
    await s.step();
    s.emit({ type: 'turn/end', data: { turn: s.turn, reason: { kind: 'error', error: { code: '529', message: 'API Error: 529 Overloaded' } } } });
    assert.equal(s.rec.state, 'error');
    assert.equal(ofKind(h, 'loop')[0].response, 'escalated', 'fixture: still escalated before the click');
    const p = await rpc.dispatchFixInPlace({ sessionId: s.id, preview: true });
    assert.equal(/npm test/.test(p.prompt), false, 'the error prompt does not name the loop');
    const res = await rpc.dispatchFixInPlace({ sessionId: s.id });
    assert.equal(res.replied, false);
    assert.equal(res.escalated, true);
    assert.equal(ofKind(h, 'loop')[0].response, 'escalated', 'the loop is not recorded as replied');
    assert.equal(s.rec.escalated, true);
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- prompts

test('buildFixInPlacePrompt: a failing fix also settles an escalated 没跑测试 (one sentence after step 3)', () => {
  const zh = buildFixInPlacePrompt({ kind: 'failing', lang: 'zh', command: 'npm test', exitCode: 1, reminded: 2, also: { files: ['a.js', 'b.js', 'c.js', 'd.js'], reminded: 2 } });
  assert.match(zh, /3\. 修完重跑同一条命令[^\n]*这条命令覆盖了你改的 a\.js、b\.js、c\.js 等 4 个文件；前面提醒过两次没补跑测试，这次一起补上。/);
  const en = buildFixInPlacePrompt({ kind: 'failing', lang: 'en', command: 'npm test', exitCode: 1, also: { files: [], reminded: 1 } });
  assert.match(en, /confirm it exits 0\.[^\n]* You were reminded once to run the tests, so this settles that too\./);
  assert.equal(/settles/.test(buildFixInPlacePrompt({ kind: 'failing', lang: 'en', command: 'npm test', exitCode: 1 })), false);
});

test('buildHandleHerePrompt: gap with the earlier command, stale / loop name the command, conflict / relay / recon ask their one thing', () => {
  const gap = buildHandleHerePrompt({ zh: true, kind: 'gap', reminded: 2, files: ['src/a.js'], prior: 'npm test' });
  assert.match(gap, /^你改了 src\/a\.js 之后没有跑验证，前面已经提醒过两次。/);
  assert.match(gap, /这个会话之前跑过的是 npm test/);
  assert.match(gap, /\n4\. 话要短/);
  assert.match(buildHandleHerePrompt({ zh: true, kind: 'gap', reminded: 2, files: ['t/c.json'], afterCheck: true }), /^你在最后一次验证之后又改了 t\/c\.json，之后没有再跑验证，前面已经提醒过两次。/);
  assert.match(buildHandleHerePrompt({ zh: false, kind: 'gap', files: ['t/c.json'], afterCheck: true }), /^You changed t\/c\.json after the last check and did not run any checks since;/);
  assert.match(buildHandleHerePrompt({ zh: false, kind: 'stale', cmd: 'npm test', files: ['a', 'b', 'c', 'd', 'e'] }), /You changed a, b, c and 2 more after `npm test` passed[\s\S]*1\. Run this command again and confirm it passes: `npm test`/);
  assert.match(buildHandleHerePrompt({ zh: true, kind: 'loop', runner: 'pytest' }), /^`pytest` 换了参数还是一直失败/);
  assert.match(buildHandleHerePrompt({ zh: true, kind: 'conflict', file: 'src/x.js', other: 'Release' }), /另一个会话「Release」里也改了/);
  assert.match(buildHandleHerePrompt({ zh: false, kind: 'relay' }), /write a handover now/);
  assert.match(buildHandleHerePrompt({ zh: true, kind: 'recon', file: 'PROGRESS.md' }), /PROGRESS\.md里做完的项还没勾/);
  for (const kind of ['gap', 'stale', 'loop', 'regress', 'conflict', 'relay', 'recon']) {
    for (const zh of [true, false]) assert.equal(/Slate|plugin|插件|提醒模型/.test(buildHandleHerePrompt({ zh, kind })), false, `${kind} reads like the user wrote it`);
  }
});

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

test('hidden temp path: buildHandleHerePrompt notes it once under step 1 (stale cmd, loop runner, gap prior; zh / en)', () => {
  for (const zh of [true, false]) {
    const note = NOTE_HERE[zh ? 'zh' : 'en'];
    for (const input of [{ kind: 'stale', cmd: 'node [temp path]/t.mjs', files: ['a.js'] }, { kind: 'loop', runner: 'node [temp path]/t.mjs' }, { kind: 'gap', prior: 'node [temp path]/t.mjs', files: ['a.js'] }]) {
      const hidden = buildHandleHerePrompt({ zh, reminded: 2, ...input });
      assert.equal(count(hidden, note), 1, hidden);
      assert.match(hidden, /\n1\. [^\n]*\n {3}[^\n]+\n2\. /, hidden);
      const plainInput = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'string' ? v.replace('[temp path]', 'X') : v]));
      assert.equal(withoutNote(hidden, note).split('[temp path]').join('X'), buildHandleHerePrompt({ zh, reminded: 2, ...plainInput }));
    }
    assert.equal(/临时目录路径|temp-directory path/.test(buildHandleHerePrompt({ zh, kind: 'stale', cmd: 'npm test', files: ['a.js'] })), false);
  }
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

test('hidden temp path: 在原会话处理 / 在原会话修复 previews carry the note and equal what is sent', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard', remindMaxRepeats: 1 } });
  try {
    const rpc = h.engine.endpoints;
    const s = h.session('session-tmp');
    await turn(h, s, { user: '打包', actions: [() => s.bash('node /tmp/dsh-x/check.test.mjs', 1)] });
    const esc = ofKind(h, 'failing')[0];
    assert.equal(esc.response, 'escalated');
    const p = await rpc.dispatchFixInPlace({ sessionId: s.id, causeId: esc.causeId, preview: true });
    assert.equal(p.prompt.includes('/tmp/'), false, p.prompt);
    assert.equal(count(p.prompt, NOTE_HERE.zh), 1, p.prompt);
    await rpc.dispatchFixInPlace({ sessionId: s.id, causeId: esc.causeId });
    assert.equal(h.calls.gateway.at(-1).args.request.content[0].text, p.prompt, 'the preview is the text that is sent');
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- model

test('sbFixLayout: primary rightmost; context past the red line or a running session puts 新建会话修复 first', () => {
  const idle = { id: 's', state: 'failing' };
  const here = { causeId: '', busy: false, elsewhere: false };
  assert.deepEqual(sbFixLayout(idle, { here, fresh: true }), { order: ['fresh', 'here'], primary: 'here', hereDisabled: false, note: null });
  const full = { ...idle, ratio: 0.8, ratioShowMin: 0.5, ratioRedMin: 0.75 };
  assert.deepEqual(sbFixLayout(full, { here, fresh: true }), { order: ['here', 'fresh'], primary: 'fresh', hereDisabled: false, note: { kind: 'ctxHigh', pct: 80 } });
  assert.equal(sbFixLayout(full, { here, fresh: true }, { capabilities: { strata: false } }).primary, 'here', 'no Strata counts as low (decision 7)');
  const run = sbFixLayout(idle, { here: { ...here, busy: true }, fresh: true });
  assert.deepEqual([run.order, run.primary, run.hereDisabled, run.note], [['here', 'fresh'], 'fresh', true, { kind: 'running' }]);
  const only = sbFixLayout(idle, { here: { ...here, elsewhere: true }, fresh: false });
  assert.deepEqual([only.order, only.primary, only.hereDisabled, only.note], [['here'], '', true, { kind: 'elsewhere' }]);
  assert.deepEqual(sbFixLayout(idle, { here: null, fresh: true }).order, ['fresh']);
});

test('sbIsAcked / sbEscalatedEntries / sbCauseTimes', () => {
  assert.equal(sbIsAcked({ state: 'idle', ackedState: 'error', ackedAt: '2026-12-05T01:00:00.000Z' }), true);
  assert.equal(sbIsAcked({ state: 'failing', ackedState: 'failing', ackedAt: '2026-12-05T01:00:00.000Z' }), false);
  assert.equal(sbIsAcked({ state: 'idle' }), false);
  const fail = 'c0000000000000001';
  const gap = 'c0000000000000002';
  const project = {
    reminderLog: [
      { sessionId: 's', causeId: gap, kind: 'gap', response: 'escalated', at: '2026-12-05T01:10:00.000Z' },
      { sessionId: 's', causeId: fail, kind: 'failing', response: 'pending', at: '2026-12-05T01:00:00.000Z' },
      { sessionId: 's', causeId: fail, kind: 'failing', response: 'escalated', at: '2026-12-05T01:20:00.000Z' },
      { sessionId: 'other', causeId: 'c0000000000000003', kind: 'gap', response: 'escalated', at: '2026-12-05T01:30:00.000Z' },
    ],
  };
  const session = { id: 's', state: 'failing', escalated: true, reminder: null };
  assert.deepEqual(sbEscalatedEntries(project, session).map((e) => e.causeId), [fail, gap], 'both, newest first');
  assert.deepEqual(sbEscalatedEntries(project, { ...session, escalated: false }), []);
  const times = sbCauseTimes(project, 's', fail, '、', Date.parse('2026-12-05T02:00:00.000Z'));
  assert.match(times, /^\d\d:\d\d、\d\d:\d\d$/);
  assert.equal(sbCauseTimes(project, 's', '', '、'), '');
});
