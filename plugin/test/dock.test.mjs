// SPEC §4.8 / §6.3.1 / AC-17 (unit part) / X10: Composer Dock model.
// Short-line table, length limits, dwell and pause, the hover card's "recent"
// list (cap, order, replaced notices kept, stale events skipped, cleared on
// reload), dockDetails both ways, flash conditions, unavailable state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createTranslator, zh, en } from '../src/i18n/index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import * as M from '../src/dock-model.js';

const ROOT = resolve(import.meta.dirname, '..');
const fixture = JSON.parse(await readFile(join(ROOT, 'test', 'fixtures', 'snapshot-v3.json'), 'utf8'));
const tz = createTranslator('zh');
const te = createTranslator('en');
const T0 = Date.parse('2026-11-28T06:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();

function snap(sessions, settings = {}) {
  return { v: 3, revision: 1, settings: { ...DEFAULT_SETTINGS, ...settings }, capabilities: {}, projects: fixture.projects, sessions };
}
function ses(id, state, at = T0, extra = {}) {
  return { id, projectId: 'p3f9a1c0d2e4b6a8c', title: `Session ${id}`, state, stateAt: iso(at), lastActivityAt: iso(at), live: true, doneAt: state === 'done' ? iso(at) : null, ...extra };
}
const countsOf = (partial) => ({ error: 0, approval: 0, question: 0, failing: 0, interrupted: 0, running: 0, done: 0, idle: 0, ...partial });

// ---------------------------------------------------------------- short line

test('short line: priority table zh / en, number first, plural, ready, unavailable', () => {
  const cases = [
    [{ error: 1, approval: 2, running: 3 }, '1 报错', '1 error'],
    [{ error: 2 }, '2 报错', '2 errors'],
    [{ approval: 2, question: 1, running: 1 }, '2 待审批', '2 to approve'],
    [{ question: 1, failing: 3 }, '1 待回答', '1 to answer'],
    [{ failing: 3, interrupted: 1 }, '3 未通过', '3 failing'],
    [{ interrupted: 1, running: 4 }, '1 中断', '1 stopped'],
    [{ running: 4, done: 2 }, '4 运行', '4 running'],
    [{ done: 5, idle: 9 }, '待命', 'Ready'],
    [{}, '待命', 'Ready'],
  ];
  for (const [partial, zhText, enText] of cases) {
    assert.equal(M.dockShort(tz, { counts: countsOf(partial) }).text, zhText, JSON.stringify(partial));
    assert.equal(M.dockShort(te, { counts: countsOf(partial) }).text, enText, JSON.stringify(partial));
  }
  assert.equal(M.dockShort(tz, { counts: countsOf({ error: 3 }), unavailable: true }).text, '状态不可用');
  assert.equal(M.dockShort(te, { counts: countsOf({ error: 3 }), unavailable: true }).text, 'Unavailable');
});

test('retired m1Attention does not affect dock state or appearance', () => {
  const snapshot = snap([], { dockDetails: false });
  snapshot.m1Attention = { total: 1 };
  const zhView = M.dockView(tz, { snapshot, now: T0 });
  const enView = M.dockView(te, { snapshot, now: T0 });
  assert.equal(zhView.state, 'ready');
  assert.equal(zhView.label, '待命');
  assert.equal(zhView.tone, 'fg');
  assert.equal(enView.state, 'ready');
  assert.equal(enView.label, 'Ready');
  assert.equal(enView.tone, 'fg');

  const runningSnapshot = snap([ses('running', 'running')]);
  runningSnapshot.m1Attention = { total: 1 };
  const runningView = M.dockView(te, { snapshot: runningSnapshot, now: T0 });
  assert.equal(runningView.state, 'running');
  assert.equal(runningView.label, '1 running');
  assert.equal(runningView.running, true);
  assert.equal(runningView.tone, 'fg');
});

test('short line limits (X10): zh ≤ 12 CJK and ≤ 12 mixed width, en ≤ 16 chars, never names the product', () => {
  const shortKeys = Object.keys(zh).filter((key) => key.startsWith('dock.short.'));
  assert.ok(shortKeys.length >= 9);
  for (const key of shortKeys) {
    for (const n of [1, 9, 99, 999, 9999]) {
      const zText = tz(key, { n });
      const eText = te(key, { n });
      assert.ok(M.dockShortFits(zText, 'zh'), `zh ${key} n=${n}: "${zText}"`);
      assert.ok(M.dockShortFits(eText, 'en'), `en ${key} n=${n}: "${eText}"`);
      assert.ok(M.dockCjkCount(zText) <= 12 && M.dockTextWidth(zText) <= 12);
      assert.ok([...eText].length <= 16);
      assert.equal(/slate/i.test(zText) || /slate/i.test(eText), false, `${key} must not contain Slate`);
      assert.match(zText, /^(?:\d+ \S|待命|状态不可用)/, 'number first');
      assert.equal(/[。.]$/.test(zText) || /[。.]$/.test(eText), false, 'no full stop');
    }
  }
  // The counters themselves
  assert.equal(M.dockCjkCount('2 待审批'), 3);
  assert.equal(M.dockTextWidth('2 待审批'), 4);
  assert.equal(M.dockShortFits('Slate 待命', 'zh'), false);
  assert.equal(M.dockShortFits('一二三四五六七八九十一二三', 'zh'), false);
  assert.equal(M.dockShortFits('12345678901234567', 'en'), false);
});

test('full sentences: product prefix, title cut to 16 characters, plurals, multi', () => {
  const long = { id: 's', state: 'failing', title: '排查旧版单帧解压截断问题并补充回归测试用例' };
  assert.equal(M.dockSessionSentence(tz, long), 'Slate · 排查旧版单帧解压截断问题并补充回… 测试未通过');
  assert.equal([...M.dockTruncateTitle(long.title)].length, 17, '16 characters + ellipsis');
  assert.equal(M.dockTruncateTitle('short'), 'short');
  const table = [
    ['error', '报错了', 'hit an error'],
    ['approval', '等你审批', 'needs approval'],
    ['failing', '测试未通过', 'is failing'],
    ['done', '已完成', 'is done'],
  ];
  for (const [state, zhTail, enTail] of table) {
    assert.equal(M.dockSessionSentence(tz, { state, title: 'T' }), `Slate · T ${zhTail}`);
    assert.equal(M.dockSessionSentence(te, { state, title: 'T' }), `Slate · T ${enTail}`);
  }
  assert.equal(tz('dock.full.multi', { n: 3 }), 'Slate · 3 个会话需要你');
  assert.equal(te('dock.full.multi', { n: 3 }), 'Slate · 3 sessions need you');
  assert.equal(M.dockStripPrefix('Slate · X 已完成'), 'X 已完成');
});

// ---------------------------------------------------------------- scope

test('counts exclude the current session; ids counted once; fixture sanity', () => {
  const all = M.dockCounts(M.dockOthers(fixture, null));
  assert.deepEqual(all, countsOf({ error: 1, approval: 1, question: 1, failing: 1, interrupted: 1, running: 2, done: 3, idle: 2 }));
  const others = M.dockOthers(fixture, 'ses_fx01error');
  assert.equal(M.dockCounts(others).error, 0);
  assert.equal(M.dockShort(tz, { counts: M.dockCounts(others) }).text, '1 待审批');
  const dup = snap([ses('a', 'error'), ses('a', 'error'), ses('b', 'running')]);
  assert.equal(M.dockCounts(M.dockOthers(dup, null)).error, 1);
  const view = M.dockView(tz, { snapshot: fixture, currentSessionId: 'ses_fx01error', now: T0 });
  assert.equal(view.short, '1 待审批');
  assert.equal(view.attentionRows.length, 4, 'four attention states (the current error session is left out)');
  assert.equal(view.attentionRows[0].text, '待审批 · dsh-slate · 发布前检查与打包');
  assert.equal(view.summaryLine, '运行中 2 · 近期完成 3');
  assert.equal(view.running, true);
});

test('hover card attention block: at most 5 rows, priority then newest first', () => {
  const sessions = ['error', 'approval', 'question', 'failing', 'interrupted', 'error', 'approval'].map((state, i) => ses(`x${i}`, state, T0 - i * 1000));
  const view = M.dockView(te, { snapshot: snap(sessions), now: T0 });
  assert.equal(view.attentionRows.length, 5);
  assert.deepEqual(view.attentionRows.map((row) => row.state), ['error', 'error', 'approval', 'approval', 'question']);
  assert.deepEqual(view.attentionRows.slice(0, 2).map((row) => row.sessionId), ['x0', 'x5']);
  assert.match(view.attentionRows[0].text, /^Error · dsh-slate · Session x0$/);
});

// ---------------------------------------------------------------- triggers

test('first snapshot only records; count increase triggers; decrease / clear is silent', () => {
  const base = snap([ses('a', 'running', T0 - 60_000), ses('b', 'approval', T0 - 60_000)]);
  const first = M.dockObserve(null, base, { t: tz, now: T0 });
  assert.equal(first.trigger, null, 'initial load never dwells');
  const up = M.dockObserve(first.memo, snap([ses('a', 'approval', T0 - 1000), ses('b', 'approval', T0 - 60_000)]), { t: tz, now: T0 });
  assert.equal(up.trigger.kind, 'approval');
  assert.equal(up.trigger.text, 'Slate · Session a 等你审批');
  const down = M.dockObserve(up.memo, snap([ses('a', 'running', T0), ses('b', 'approval', T0 - 60_000)]), { t: tz, now: T0 + 500 });
  assert.equal(down.trigger, null, 'approval cleared: silent');
  const swap = M.dockObserve(down.memo, snap([ses('a', 'approval', T0 + 600), ses('b', 'running', T0 + 600)]), { t: tz, now: T0 + 700 });
  assert.equal(swap.trigger, null, 'same count (one in, one out): silent');
});

test('higher-priority category appearing triggers and wins; several at once → multi sentence', () => {
  const m0 = M.dockObserve(null, snap([ses('a', 'running'), ses('b', 'running'), ses('c', 'running')]), { t: tz, now: T0 }).memo;
  const one = M.dockObserve(m0, snap([ses('a', 'error', T0), ses('b', 'running'), ses('c', 'running')]), { t: te, now: T0 + 10 });
  assert.equal(one.trigger.kind, 'error');
  assert.equal(one.trigger.text, 'Slate · Session a hit an error');
  const multi = M.dockObserve(m0, snap([ses('a', 'error', T0), ses('b', 'failing', T0), ses('c', 'running')]), { t: tz, now: T0 + 10 });
  assert.equal(multi.trigger.kind, 'multi');
  assert.equal(multi.trigger.text, 'Slate · 2 个会话需要你');
  assert.equal(multi.trigger.rank, M.DOCK_RANK.error);
});

test('stale events (reconnect / reload, older than 15 s) never dwell or enter the recent list', () => {
  const m0 = M.dockObserve(null, snap([ses('a', 'running', T0 - 120_000)]), { t: tz, now: T0 }).memo;
  const stale = M.dockObserve(m0, snap([ses('a', 'error', T0 - 16_000)]), { t: tz, now: T0 });
  assert.equal(stale.trigger, null);
  assert.equal(stale.flash, false);
  assert.deepEqual(M.dockPushRecent([], stale.trigger), []);
  const fresh = M.dockObserve(m0, snap([ses('a', 'error', T0 - 14_000)]), { t: tz, now: T0 });
  assert.equal(fresh.trigger.kind, 'error');
});

test('flash: only a fresh, live, non-current running → done; never on load, reconcile, attention or other sessions', () => {
  const running = snap([ses('a', 'running', T0 - 30_000), ses('me', 'running', T0 - 30_000)]);
  const m0 = M.dockObserve(null, running, { t: tz, now: T0, currentSessionId: 'me' }).memo;
  const done = M.dockObserve(m0, snap([ses('a', 'done', T0 - 2000), ses('me', 'running')]), { t: tz, now: T0, currentSessionId: 'me' });
  assert.equal(done.flash, true);
  assert.equal(done.trigger.kind, 'done');
  assert.equal(done.trigger.text, 'Slate · Session a 已完成');
  // Initial load with a done session: no flash.
  assert.equal(M.dockObserve(null, snap([ses('a', 'done', T0)]), { t: tz, now: T0 }).flash, false);
  // Cross-process session found by reconcile (live: false): dwell yes, flash no.
  const cold = M.dockObserve(m0, snap([ses('a', 'done', T0 - 1000, { live: false }), ses('me', 'running')]), { t: tz, now: T0, currentSessionId: 'me' });
  assert.equal(cold.flash, false);
  // Older than 15 s when first seen: nothing.
  const late = M.dockObserve(m0, snap([ses('a', 'done', T0 - 20_000), ses('me', 'running')]), { t: tz, now: T0, currentSessionId: 'me' });
  assert.equal(late.flash, false);
  assert.equal(late.trigger, null);
  // The current session finishing: nothing (it is in front of the user).
  const mine = M.dockObserve(m0, snap([ses('a', 'running'), ses('me', 'done', T0)]), { t: tz, now: T0, currentSessionId: 'me' });
  assert.equal(mine.flash, false);
  assert.equal(mine.trigger, null);
  // Attention change: no flash.
  const att = M.dockObserve(m0, snap([ses('a', 'error', T0), ses('me', 'running')]), { t: tz, now: T0, currentSessionId: 'me' });
  assert.equal(att.flash, false);
  // idle → done (not from running): no notice.
  const m1 = M.dockObserve(null, snap([ses('a', 'idle', T0 - 30_000)]), { t: tz, now: T0 }).memo;
  assert.equal(M.dockObserve(m1, snap([ses('a', 'done', T0)]), { t: tz, now: T0 }).trigger, null);
  // The view: success for 8 s after the flash, then not.
  const s = snap([ses('a', 'done', T0)]);
  assert.equal(M.dockView(tz, { snapshot: s, now: T0 + 7999, flashUntil: T0 + M.DOCK_SHOW_MS }).success, true);
  assert.equal(M.dockView(tz, { snapshot: s, now: T0 + 8000, flashUntil: T0 + M.DOCK_SHOW_MS }).success, false);
});

// ---------------------------------------------------------------- dwell

test('dwell: 8 s, pause on hover keeps the remainder, resume continues it', () => {
  assert.equal(M.DOCK_SHOW_MS, 8000);
  const notice = { kind: 'approval', rank: 2, text: 'N', members: [] };
  let d = M.dockStartDwell(notice, T0);
  assert.equal(M.dockDwellActive(d, T0 + 7999), true);
  assert.equal(M.dockDwellActive(d, T0 + 8000), false);
  d = M.dockPauseDwell(d, T0 + 3000);
  assert.equal(d.left, 5000);
  assert.equal(M.dockDwellActive(d, T0 + 60_000), true, 'paused while hovered');
  d = M.dockResumeDwell(d, T0 + 60_000);
  assert.equal(M.dockDwellActive(d, T0 + 64_999), true);
  assert.equal(M.dockDwellActive(d, T0 + 65_000), false);
  assert.equal(M.dockPauseDwell(M.dockStartDwell(notice, T0), T0 + 9000), null, 'pausing after it ended clears it');
  const startedPaused = M.dockStartDwell(notice, T0, true);
  assert.equal(startedPaused.left, 8000);
});

test('dwell: a new trigger keeps the more important notice and restarts 8 s', () => {
  const approval = { kind: 'approval', rank: 2, text: 'A', members: [] };
  const error = { kind: 'error', rank: 1, text: 'E', members: [] };
  const done = { kind: 'done', rank: 7, text: 'D', members: [] };
  let d = M.dockNextDwell(null, approval, T0);
  d = M.dockNextDwell(d, done, T0 + 5000);
  assert.equal(d.notice.text, 'A', 'lower priority does not replace');
  assert.equal(d.until, T0 + 13_000, 'timer restarted');
  d = M.dockNextDwell(d, error, T0 + 6000);
  assert.equal(d.notice.text, 'E');
  d = M.dockNextDwell(d, done, T0 + 20_000);
  assert.equal(d.notice.text, 'D', 'after the dwell ended anything replaces it');
});

test('collapsed default (dockDetails off): short line, full sentence for 8 s, then short again', () => {
  const sessions = [ses('a', 'approval', T0), ses('b', 'running', T0)];
  const s = snap(sessions);
  const m0 = M.dockObserve(null, snap([ses('a', 'running', T0 - 60_000), ses('b', 'running', T0 - 60_000)]), { t: tz, now: T0 }).memo;
  const { trigger } = M.dockObserve(m0, s, { t: tz, now: T0 });
  const dwell = M.dockNextDwell(null, trigger, T0);
  const during = M.dockView(tz, { snapshot: s, now: T0 + 1000, dwell, lastTrigger: trigger });
  assert.equal(during.details, false);
  assert.equal(during.label, 'Slate · Session a 等你审批');
  assert.equal(during.dwelling, true);
  const after = M.dockView(tz, { snapshot: s, now: T0 + 8001, dwell, lastTrigger: trigger });
  assert.equal(after.label, '1 待审批');
  assert.equal(after.dwelling, false);
  assert.equal(after.full, 'Slate · Session a 等你审批', 'hover card lead keeps the full description');
  // The approval clears inside the 8 s: the stale sentence goes, the short line updates silently.
  const cleared = M.dockView(tz, { snapshot: snap([ses('a', 'running', T0 + 2000), ses('b', 'running')]), now: T0 + 2000, dwell, lastTrigger: trigger });
  assert.equal(cleared.label, '2 运行');
});

test('dockDetails on: always the full sentence (last trigger while true, else the description)', () => {
  const s = snap([ses('a', 'failing', T0), ses('b', 'running')], { dockDetails: true });
  const trigger = M.dockTrigger(tz, [{ kind: 'failing', rank: 4, at: T0, sessionId: 'a', text: 'Slate · Session a 测试未通过', entry: 'Session a 测试未通过' }]);
  const v = M.dockView(tz, { snapshot: s, now: T0 + 60_000, dwell: null, lastTrigger: trigger });
  assert.equal(v.details, true);
  assert.equal(v.label, 'Slate · Session a 测试未通过');
  assert.equal(v.dwelling, false);
  const none = M.dockView(tz, { snapshot: snap([ses('b', 'running')], { dockDetails: true }), now: T0 });
  assert.equal(none.label, 'Slate · 1 个会话运行中');
  const ready = M.dockView(te, { snapshot: snap([], { dockDetails: true }), now: T0 });
  assert.equal(ready.label, 'Slate · Nothing needs you');
  const many = M.dockView(tz, { snapshot: snap([ses('a', 'error'), ses('b', 'question')], { dockDetails: true }), now: T0 });
  assert.equal(many.label, 'Slate · 2 个会话需要你');
});

test('dockDetails defaults to false; dockEnabled false hides the dock', () => {
  assert.equal(DEFAULT_SETTINGS.dockDetails, false);
  assert.equal(DEFAULT_SETTINGS.dockEnabled, true);
  assert.equal(M.dockView(tz, { snapshot: snap([]), now: T0 }).details, false);
  assert.equal(M.dockView(tz, { snapshot: snap([], { dockEnabled: false }), now: T0 }).hidden, true);
  assert.equal(M.dockView(tz, { snapshot: null, now: T0 }).hidden, false, 'shown while loading');
});

// ---------------------------------------------------------------- recent list

test('recent list: newest first, ≤ 5, replaced notices kept, HH:mm + sentence without the prefix', () => {
  let list = [];
  for (let i = 0; i < 7; i += 1) {
    list = M.dockPushRecent(list, { kind: 'approval', at: T0 + i * 60_000, sessionId: `s${i}`, text: `Slate · T${i} 等你审批`, entry: `T${i} 等你审批` });
  }
  assert.equal(list.length, M.DOCK_RECENT_MAX);
  assert.equal(M.DOCK_RECENT_MAX, 5);
  assert.deepEqual(list.map((e) => e.sessionId), ['s6', 's5', 's4', 's3', 's2']);
  assert.match(list[0].text, /^\d{2}:\d{2} T6 等你审批$/);
  assert.equal(list[0].text.includes('Slate'), false);
  // A notice replaced on the dock by a higher-priority one stays in the list.
  const approval = { kind: 'approval', rank: 2, at: T0, sessionId: 'a', text: 'Slate · A 等你审批', entry: 'A 等你审批' };
  const error = { kind: 'error', rank: 1, at: T0 + 1000, sessionId: 'b', text: 'Slate · B 报错了', entry: 'B 报错了' };
  let dwell = M.dockNextDwell(null, approval, T0);
  let recent = M.dockPushRecent([], approval);
  dwell = M.dockNextDwell(dwell, error, T0 + 1000);
  recent = M.dockPushRecent(recent, error);
  assert.equal(dwell.notice.sessionId, 'b');
  assert.deepEqual(recent.map((e) => e.sessionId), ['b', 'a']);
  // Nothing pushed for a non-trigger.
  assert.equal(M.dockPushRecent(recent, null), recent);
  assert.equal(M.dockClock(new Date(2026, 10, 28, 14, 2).getTime()), '14:02');
});

test('recent list lives in Client memory only: the dock bundle keeps it module-level, never in storage', async () => {
  const dockSource = await readFile(join(ROOT, 'src', 'dock.js'), 'utf8');
  assert.match(dockSource, /const dockRecentMemory = \{ list: \[\]/);
  assert.equal(/localStorage|sessionStorage|indexedDB/.test(dockSource), false, 'not persisted, so a reload clears it');
  assert.equal(/callRpc/.test(dockSource), false, 'never sent to the Host');
});

// ---------------------------------------------------------------- unavailable

test('two consecutive failed fetches → 状态不可用; one miss is noise; no dwell or flash while unavailable', () => {
  const s = snap([ses('a', 'error', T0)]);
  assert.equal(M.dockView(tz, { snapshot: s, failures: 1, now: T0 }).short, '1 报错');
  const v = M.dockView(tz, { snapshot: s, failures: 2, now: T0, flashUntil: T0 + 5000, dwell: M.dockStartDwell({ kind: 'error', rank: 1, text: 'X', members: [{ sessionId: 'a', kind: 'error' }] }, T0) });
  assert.equal(v.state, 'unavailable');
  assert.equal(v.label, '状态不可用');
  assert.equal(v.full, 'Slate · 状态不可用');
  assert.equal(v.success, false);
  assert.equal(v.running, false);
  assert.equal(M.dockView(te, { snapshot: null, failures: 2, now: T0 }).label, 'Unavailable');
  assert.equal(M.DOCK_UNAVAILABLE_AFTER, 2);
});

// ---------------------------------------------------------------- X10 static half and settings parity

test('X10 (static): dock has no border / background, no bold product name, ice blue only in .slate-glyph.is-success', async () => {
  const css = await readFile(join(ROOT, 'src', 'dock.css'), 'utf8');
  const rule = (selector) => {
    const m = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`));
    return m ? m[1] : '';
  };
  const dock = rule('.slate-dock');
  assert.match(dock, /border:\s*0/);
  assert.match(dock, /background:\s*transparent/);
  assert.match(dock, /font-size:\s*11px/);
  assert.equal(/font-weight/.test(dock), false);
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (/#7dd3fc|#38bdf8/i.test(m[2])) assert.match(m[1], /\.slate-glyph\.is-success\s*$/, `ice blue outside is-success: ${m[1].trim()}`);
  }
  const dockJs = await readFile(join(ROOT, 'src', 'dock.js'), 'utf8');
  assert.equal(/<b>|'strong'|'b'\s*,/.test(dockJs), false, 'no bold product name');
});

test('settings page: unset / set semantics like Strata; defaults shared with the Host; Strata wording', async () => {
  const { settingsSaveOps, settingsResetOps, SETTINGS_KEYS, DECISION_MODEL_KEYS, LEGACY_SETTINGS_KEYS } = await import('../src/settings.js');
  const initial = { ...DEFAULT_SETTINGS };
  assert.deepEqual(settingsSaveOps(initial, initial), [], 'no change, no ops');
  assert.deepEqual(settingsSaveOps({ ...initial, dockEnabled: false, dockDetails: true }, initial), [
    { op: 'set', path: ['dockEnabled'], value: false },
    { op: 'set', path: ['dockDetails'], value: true },
  ]);
  const edited = { ...initial, dockDetails: true, dockEnabled: false };
  assert.deepEqual(settingsSaveOps({ ...edited, dockDetails: false }, edited), [{ op: 'unset', path: ['dockDetails'] }], 'back to default → unset');
  assert.deepEqual(settingsSaveOps({ ...initial, refreshSeconds: 10, awaySummary: false }, initial), [], 'the removed board / refresh keys are never written');
  assert.deepEqual(settingsResetOps(), [...SETTINGS_KEYS, ...DECISION_MODEL_KEYS, ...LEGACY_SETTINGS_KEYS].map((key) => ({ op: 'unset', path: [key] })), 'reset clears 决策模型 and drops stored keys of the removed settings cards');
  assert.deepEqual(SETTINGS_KEYS, ['dockEnabled', 'dockDetails', 'offerSaveToMemory']);
  const page = await readFile(join(ROOT, 'src', 'settings-page.js'), 'utf8');
  assert.equal(/SETTINGS_DEFAULTS\s*=/.test(page), false, 'page uses the shared DEFAULT_SETTINGS');
  assert.match(page, /form\.mutate\(ops, snapshot\.revision\)/);
  assert.equal(zh['settings.dockDetailsHint'], '打开后底部栏一直显示完整详情；关闭时只显示简短状态，新提示会先停留 8 秒，再收进悬停时的浮窗。只影响显示。立即生效。');
  assert.equal(en['settings.dockDetailsHint'], 'On: the status bar always shows the full details. Off: it shows a short status, and a new notice stays for 8 seconds before moving into the hover card. Display only. Applies immediately.');
  // 0.3.2 wording: what the plugin does now (status bar + 边聊边记 + carrying progress).
  assert.equal(zh['settings.subtitle'], '在底部栏显示各会话的状态；边聊边记把约定和待办写进项目记忆，开新对话时带上进度。');
  assert.equal(en['settings.subtitle'], "Shows each session's status in the status bar. Note as you chat keeps agreements and todos as project memory and carries progress into a new chat.");
});

test('dockDetails note equals the sibling DSH-Strata page word for word (when the sibling checkout is present)', async (t) => {
  let source;
  try {
    source = await readFile(resolve(ROOT, '..', '..', '..', '..', '..', 'DSH-Strata', 'client.js'), 'utf8');
  } catch {
    try {
      source = await readFile(resolve(ROOT, '..', '..', 'DSH-Strata', 'client.js'), 'utf8');
    } catch {
      t.skip('DSH-Strata checkout not found');
      return;
    }
  }
  const pick = (re) => source.match(re)?.[1];
  assert.equal(pick(/dockDetailsHint: '(On:[^']*)'/), en['settings.dockDetailsHint']);
  assert.equal(pick(/dockDetailsHint: '(打开后[^']*)'/), zh['settings.dockDetailsHint']);
});
