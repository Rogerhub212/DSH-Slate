// SPEC §4.8.1–§4.8.3 / §6.3.1 / AC-17, AC-30, AC-31 (unit parts), M10.
// "Unanswered" short line and full sentence; family colours (red over ice blue,
// flashUntil kept); motion D as a state machine: event → animation mapping,
// priority, sweep stop conditions, hollow node, no animation on first load or
// stale changes, and the geometry of every frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createTranslator } from '../src/i18n/index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import * as M from '../src/dock-model.js';

const ROOT = resolve(import.meta.dirname, '..');
const fixture = JSON.parse(await readFile(join(ROOT, 'test', 'fixtures', 'snapshot-v3.json'), 'utf8'));
const tz = createTranslator('zh');
const te = createTranslator('en');
const T0 = Date.parse('2026-11-28T06:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const snap = (sessions, settings = {}) => ({ v: 3, revision: 1, settings: { ...DEFAULT_SETTINGS, ...settings }, capabilities: {}, projects: fixture.projects, sessions });
const ses = (id, state, at = T0, extra = {}) => ({ id, projectId: 'p3f9a1c0d2e4b6a8c', title: `Session ${id}`, state, stateAt: iso(at), lastActivityAt: iso(at), live: true, doneAt: state === 'done' ? iso(at) : null, ...extra });
const observe = (memo, sessions, now) => M.dockObserve(memo, snap(sessions), { t: tz, now });

// ---------------------------------------------------------------- short order

test('short line order has no reminder kind; an escalated field from an older Host changes nothing', () => {
  assert.deepEqual(M.DOCK_SHORT_ORDER, ['error', 'approval', 'question', 'failing', 'interrupted', 'running']);
  const counts = M.dockCounts([ses('a', 'running', T0, { escalated: true }), ses('b', 'idle', T0, { escalated: true })]);
  assert.equal(counts.running, 1);
  assert.equal(M.dockAttentionTotal(counts), 0);
  assert.equal('unanswered' in counts, false);
  const first = observe(null, [ses('a', 'running')], T0);
  const later = observe(first.memo, [ses('a', 'running', T0, { escalated: true })], T0 + 60_000);
  assert.equal(later.trigger, null);
  assert.equal(later.motion, null);
});

test('dwell: a notice whose session moved on gives way to the new one (error → approval keeps the approval)', () => {
  const error = { kind: 'error', rank: 1, text: 'E', members: [{ sessionId: 'a', kind: 'error' }] };
  const approval = { kind: 'approval', rank: 2, text: 'A', members: [{ sessionId: 'a', kind: 'approval' }] };
  const shown = M.dockStartDwell(error, T0);
  const others = [ses('a', 'approval')];
  assert.equal(M.dockNextDwell(shown, approval, T0 + 1000, false, others).notice, approval);
  assert.equal(M.dockNextDwell(shown, approval, T0 + 1000, false, [ses('a', 'error'), ses('b', 'approval')]).notice, error, 'still true: the more important one stays');
  assert.equal(M.dockNextDwell(shown, approval, T0 + 1000).notice, error, 'without others: old behaviour');
  const view = M.dockView(tz, { snapshot: snap(others), now: T0 + 1000, dwell: M.dockNextDwell(shown, { ...approval, text: 'Slate · Session a 等你审批' }, T0 + 1000, false, others) });
  assert.equal(view.label, 'Slate · Session a 等你审批');
});

// ---------------------------------------------------------------- §4.8.2 colours

test('appearance: red for error / failing; waiting kinds keep the foreground; unavailable grey', () => {
  const look = (partial, extra = {}) => M.dockAppearance({ counts: { ...M.dockCounts([]), ...partial }, ...extra });
  assert.deepEqual(look({}), { tone: 'fg', hollow: false, sweep: false });
  assert.deepEqual(look({ running: 2 }), { tone: 'fg', hollow: false, sweep: true });
  assert.equal(look({ error: 1 }).tone, 'error');
  assert.equal(look({ failing: 1 }).tone, 'error');
  for (const kind of ['approval', 'question', 'interrupted']) {
    const value = look({ [kind]: 1, running: 1 });
    assert.equal(value.tone, 'fg', `${kind} does not change colour`);
    assert.equal(value.hollow, true, `${kind} makes the node hollow`);
    assert.equal(value.sweep, false, `${kind} stops the sweep`);
  }
  assert.equal(look({ error: 1, running: 3 }).sweep, false, 'red stops the sweep');
  assert.deepEqual(look({ error: 1, running: 1 }, { unavailable: true }), { tone: 'unavailable', hollow: false, sweep: false });
  assert.equal(look({}, { success: true }).tone, 'success');
  assert.equal(look({ error: 1 }, { success: true }).tone, 'error', 'red wins over ice blue');
});

test('flashUntil: red during the flash keeps it; blue comes back if red clears in time; new events never end it early', () => {
  const flashUntil = T0 + M.DOCK_SHOW_MS;
  const viewAt = (sessions, now) => M.dockView(tz, { snapshot: snap(sessions), now, flashUntil });
  assert.equal(viewAt([ses('a', 'done')], T0 + 1000).tone, 'success');
  const red = viewAt([ses('a', 'done'), ses('b', 'error', T0 + 2000)], T0 + 2000);
  assert.equal(red.tone, 'error');
  assert.equal(red.success, true, 'the flash is still running underneath');
  assert.equal(viewAt([ses('a', 'done'), ses('b', 'running')], T0 + 4000).tone, 'success', 'back to ice blue inside 8 s');
  assert.equal(viewAt([ses('a', 'done'), ses('c', 'approval', T0 + 5000)], T0 + 5000).tone, 'success', 'an approval does not end the flash');
  assert.equal(viewAt([ses('a', 'done')], flashUntil).tone, 'fg', 'ends at flashUntil');
});

// ---------------------------------------------------------------- §4.8.3 events

test('motion events: mapping, priority 报错 > 等你处理 > 完成 > 已清除, nothing on first load', () => {
  const base = [ses('a', 'running'), ses('b', 'running'), ses('c', 'running'), ses('d', 'approval')];
  const first = observe(null, base, T0);
  assert.equal(first.motion, null, 'first snapshot only records');
  const now = T0 + 30_000;
  const at = now - 1000;
  assert.equal(observe(first.memo, [ses('a', 'error', at), ...base.slice(1)], now).motion, 'bump');
  assert.equal(observe(first.memo, [ses('a', 'failing', at), ...base.slice(1)], now).motion, 'bump');
  assert.equal(observe(first.memo, [ses('a', 'question', at), ...base.slice(1)], now).motion, 'raise');
  assert.equal(observe(first.memo, [ses('a', 'interrupted', at), ...base.slice(1)], now).motion, 'raise');
  assert.equal(observe(first.memo, [ses('a', 'done', at), ...base.slice(1)], now).motion, 'extend');
  assert.equal(observe(first.memo, [ses('a', 'done', at, { live: false }), ...base.slice(1)], now).motion, null, 'no flash, no extend');
  assert.equal(observe(first.memo, [...base.slice(0, 3), ses('d', 'running', at)], now).motion, 'clear');
  // Several at once: one animation, by priority.
  assert.equal(observe(first.memo, [ses('a', 'done', at), ses('b', 'approval', at), ses('c', 'error', at), ses('d', 'running', at)], now).motion, 'bump');
  assert.equal(observe(first.memo, [ses('a', 'done', at), ses('b', 'approval', at), ses('c', 'running'), ses('d', 'approval')], now).motion, 'raise');
  assert.equal(observe(first.memo, [ses('a', 'done', at), ses('b', 'running'), ses('c', 'running'), ses('d', 'running', at)], now).motion, 'extend');
  assert.equal(M.dockMotionEvent({}), null);
});

test('motion events: reconcile / reconnect (changes first seen > 15 s late) do not animate', () => {
  const base = [ses('a', 'running'), ses('d', 'approval')];
  const first = observe(null, base, T0);
  const late = T0 + 60_000;
  const old = late - M.DOCK_FRESH_MS - 1;
  assert.equal(observe(first.memo, [ses('a', 'error', old), ses('d', 'approval')], late).motion, null);
  assert.equal(observe(first.memo, [ses('a', 'done', old), ses('d', 'approval')], late).motion, null);
  assert.equal(observe(first.memo, [ses('a', 'running'), ses('d', 'running', old)], late).motion, null, 'late clear is silent');
  assert.equal(observe(first.memo, [ses('a', 'running')], late).motion, 'clear', 'a waiting session leaving the list (archived) clears');
});

test('cleared needs a category to reach 0; the node pop is decided by the glyph (resting look changed)', () => {
  const first = observe(null, [ses('a', 'approval'), ses('b', 'approval')], T0);
  const now = T0 + 20_000;
  assert.equal(observe(first.memo, [ses('a', 'running', now - 500), ses('b', 'approval')], now).motion, null, '2 → 1 is not cleared');
  assert.equal(observe(first.memo, [ses('a', 'running', now - 500), ses('b', 'running', now - 500)], now).motion, 'clear');
});

// ---------------------------------------------------------------- §4.8.3 frames

const rest = M.dockRestGeometry();
const merged = M.dockRestGeometry({ merged: true });
const sample = (kind, r = rest, opts) => {
  const out = [];
  for (let ms = 0; ms <= M.DOCK_MOTION_MS[kind]; ms += 2) out.push(M.dockMotionFrame(kind, ms, r, opts));
  return out;
};

test('durations (AC-31) and resting geometry', () => {
  assert.deepEqual({ ...M.DOCK_MOTION_MS }, { bump: 540, raise: 1500, extend: 620, retract: 520, clear: 600 });
  assert.equal(M.DOCK_CLEAR_STAGGER_MS, 90);
  assert.equal(M.DOCK_CLEAR_LANE_MS, 420);
  assert.equal(M.DOCK_SWEEP_S, 3.4);
  assert.deepEqual(rest, { t1w: 22, t2w: 14, t3w: 18, r: 2.4, nodeOpacity: 1, nodeDx: 0, nodeDy: 0 });
  assert.deepEqual(merged, { t1w: 22, t2w: 21.9, t3w: 18, r: 1.6, nodeOpacity: 0, nodeDx: 0, nodeDy: 0 });
  for (const kind of Object.keys(M.DOCK_MOTION_MS)) {
    const r = kind === 'retract' ? rest : kind === 'extend' ? merged : rest;
    assert.deepEqual(M.dockMotionFrame(kind, M.DOCK_MOTION_MS[kind], r), r, `${kind} ends exactly at rest`);
    assert.deepEqual(M.dockMotionFrame(kind, 99_999, r), r);
  }
});

test('bump: two knocks left (-3 then -1.8), middle lane 14 → 12.8 at the bottom of the first, back to rest', () => {
  const frames = sample('bump');
  const firstHalf = frames.filter((_, i) => i * 2 < 270);
  const secondHalf = frames.filter((_, i) => i * 2 >= 270);
  const minDx = (list) => Math.min(...list.map((f) => f.nodeDx));
  assert.ok(Math.abs(minDx(firstHalf) + 3) < 0.02, `first knock ${minDx(firstHalf)}`);
  assert.ok(Math.abs(minDx(secondHalf) + 1.8) < 0.02, `second knock ${minDx(secondHalf)}`);
  assert.ok(Math.abs(Math.min(...frames.map((f) => f.t2w)) - 12.8) < 0.02);
  assert.ok(secondHalf.every((f) => f.t2w === 14), 'the second (weaker) knock does not reach the 75 % squeeze');
  assert.ok(frames.every((f) => f.nodeDy === 0 && f.r === 2.4));
});

test('raise: up 3.4 by 35 %, holds to 60 %, down by 100 %', () => {
  const at = (ms) => M.dockMotionFrame('raise', ms, rest).nodeDy;
  assert.ok(at(0) === 0);
  assert.ok(Math.abs(at(525) + 3.4) < 1e-9);
  assert.ok(Math.abs(at(700) + 3.4) < 1e-9);
  assert.ok(Math.abs(at(899) + 3.4) < 0.01);
  assert.ok(at(1200) > -3.4 && at(1200) < 0);
  assert.ok(at(1500) === 0);
});

test('extend / retract: middle lane 14 ↔ 21.9, node 2.4 ↔ 1.6 and fades; retract overshoots (outBack)', () => {
  const ext = sample('extend', merged);
  assert.equal(ext[0].t2w, 14);
  assert.equal(ext[0].r, 2.4);
  assert.equal(ext[0].nodeOpacity, 1);
  assert.ok(ext.every((f) => f.t2w >= 14 && f.t2w <= 21.9 + 1e-9));
  const half = M.dockMotionFrame('extend', 310, merged);
  assert.equal(half.nodeOpacity, 1, 'the node only starts to go in the last 45 %');
  const ret = sample('retract');
  assert.ok(Math.abs(ret[0].t2w - 21.9) < 1e-9);
  assert.equal(ret[0].nodeOpacity, 0);
  assert.ok(Math.max(...ret.map((f) => f.r)) > 2.4, 'outBack overshoot');
  assert.ok(Math.abs(M.dockMotionFrame('retract', 100, rest).r - 1.6) < 1e-9, 'the node reappears from 35 %');
});

test('clear: three lanes, top to bottom, 90 ms apart, each shrinks 2.4 and comes back in 420 ms; optional node pop', () => {
  const lane = (key, ms) => M.dockMotionFrame('clear', ms, rest)[key];
  assert.equal(lane('t1w', 0), 22);
  assert.ok(Math.abs(lane('t1w', 210) - (22 - 2.4)) < 1e-9, 't1 deepest at its middle');
  assert.equal(lane('t2w', 80), 14, 't2 waits 90 ms');
  assert.ok(Math.abs(lane('t2w', 300) - (14 - 2.4)) < 1e-9);
  assert.equal(lane('t3w', 170), 18, 't3 waits 180 ms');
  assert.ok(Math.abs(lane('t3w', 390) - (18 - 2.4)) < 1e-9);
  assert.equal(lane('t1w', 420), 22);
  assert.equal(M.dockMotionFrame('clear', 0, rest).r, 2.4, 'no pop by default');
  assert.ok(Math.abs(M.dockMotionFrame('clear', 0, rest, { pop: true }).r - 2.4 * 0.7) < 1e-9, 'pop starts at 0.7×');
  assert.equal(M.dockMotionFrame('clear', 420, rest, { pop: true }).r, 2.4);
});

test('dock source: no ThinkingOrb, no stacked discs, no yellow; idle has no frame loop (rAF only inside play)', async () => {
  const dock = await readFile(join(ROOT, 'src', 'dock.js'), 'utf8');
  const css = await readFile(join(ROOT, 'src', 'dock.css'), 'utf8');
  assert.equal(/ThinkingOrb|mem0-orb|strata-glyph|ellipse/i.test(dock + css), false);
  assert.equal(/state-warn/.test(dock + css), false, 'X17: no warning token anywhere in the dock');
  // requestAnimationFrame is only requested from play() (event) and its own frame callback.
  const calls = [...dock.matchAll(/requestAnimationFrame\(/g)].length;
  assert.equal(calls, 2, 'one start + one continuation');
  assert.match(dock, /if \(reduced\) \{\s*stop\(\);\s*return;/, 'reduced motion: no event animation');
});
