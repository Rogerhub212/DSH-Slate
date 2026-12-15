// User 2026-12-03 (亲测小修（二）): levels move up and Standard is the default; the
// end-of-turn gate runs on every level but off (gap > stale > recon, each cause once a turn);
// "this turn" / "last turn" wording; Active-level waking (first / step / longest gap, 5 per
// session, reset by the user, 6 an hour for all); the log's `route` / `wake` fields; the
// Windows timeline (11:55 gap wake, 11:58 recon, 13:43 stale) delivered in their own turns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { remindHost, PROJECT } from './helpers/remind-host.mjs';
import { DEFAULT_SETTINGS, REMIND_PRESETS, effectiveRemind, resolveSettings, wakeGapMs } from '../src/settings.js';
import { remindShowsWake, remindWakeNumber, remindSaveOps, remindDefaultDraft, resolveRemindDraft } from '../src/settings-remind.js';

const MIN = 60 * 1000;
const byKind = (h, kind) => h.log().filter((e) => e.kind === kind);
const textOf = (notice) => notice?.content?.[0]?.text || '';

async function withChecklist(h) {
  await writeFile(join(h.repo, 'PROGRESS.md'), '# Progress\n- [x] one\n- [ ] two\n');
  await h.engine.checklists.refresh(PROJECT, { roots: [h.repo] });
  assert.equal(h.engine.checklistFileOf(PROJECT), 'PROGRESS.md');
}

/** One turn: optional user text, actions each followed by one step; the gate is not asked. */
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

// ---------------------------------------------------------------- B: levels

test('levels: Light = failing, gap, stale, loop, conflict, regress; Standard adds recon + relay and is the default; Active adds waking', () => {
  const on = (level) => Object.entries(REMIND_PRESETS[level].types).filter(([, v]) => v).map(([k]) => k).sort();
  assert.deepEqual(on('restrained'), ['conflict', 'failing', 'gap', 'loop', 'regress', 'stale']);
  assert.deepEqual(on('standard'), ['conflict', 'failing', 'gap', 'loop', 'recon', 'regress', 'relay', 'stale']);
  assert.deepEqual(on('active'), on('standard'));
  assert.deepEqual([REMIND_PRESETS.restrained.loopThreshold, REMIND_PRESETS.restrained.maxRepeats], [3, 2]);
  assert.deepEqual([REMIND_PRESETS.standard.loopThreshold, REMIND_PRESETS.standard.maxRepeats], [3, 2]);
  assert.deepEqual([REMIND_PRESETS.active.loopThreshold, REMIND_PRESETS.active.maxRepeats], [2, 3]);
  assert.equal(DEFAULT_SETTINGS.remindLevel, 'standard');
  assert.equal(resolveSettings({}).remindLevel, 'standard', 'nothing saved → Standard');
  assert.equal(resolveSettings({ remindLevel: 'restrained' }).remindLevel, 'restrained', 'a saved level is kept');
  assert.equal(effectiveRemind({ ...resolveSettings({}), remindEnabled: true }, { env: {}, strataLines: false }).types.relay, false, 'relay still needs strataBudget v2');
  assert.equal(effectiveRemind({ ...resolveSettings({}), remindEnabled: true }, { env: {}, strataLines: true }).types.relay, true);
});

// ---------------------------------------------------------------- C: the gate

for (const level of ['restrained', 'standard', 'active']) {
  test(`gate (${level}): gap > stale > recon, one per step, each cause once a turn, then the turn may end`, async () => {
    const h = await remindHost({ settings: { remindLevel: level } });
    try {
      await withChecklist(h);
      const s = h.session('session-a');
      // An earlier turn passed `npm test`.
      await turn(h, s, [() => s.bash('npm test', 0)], { user: 'x' });
      s.turnStart();
      await s.step();
      await s.bash('npm run lint', 0); // a pass this turn (recon), not the same runner (stale stays)
      h.advance(1000);
      await s.step();
      await s.edit('src/a.js'); // code changed after every check: gap and stale hold
      h.advance(1000);
      await s.step();
      const order = [];
      for (let i = 0; i < 5; i += 1) {
        const gated = s.turnStopping();
        assert.ok(gated.length <= 1, 'one notice per step');
        if (!gated.length) break;
        order.push(h.log()[0].kind);
        assert.equal(h.log()[0].route, 'gate');
        const st = await s.step();
        assert.equal(st.slate.length, 1, 'the gate notice is claimed by the very next step');
      }
      // 0.2.x (FR-34 / AC-42): single-turn global gate cap = 1; highest-priority cause (gap) wins,
      // and subsequent turnStopping calls in the same turn are let go so the model never loops.
      const expected = ['gap'];
      assert.deepEqual(order, expected, 'priority order, capped at 1 gate stop per turn (AC-42)');
      assert.equal(s.turnStopping().length, 0, 'the model still ends: let go, never held again this turn');
      s.turnEnd();
      assert.equal(byKind(h, 'gap').length, 1, 'gap: the turn-end fallback skips what the gate held');
      assert.equal(byKind(h, 'gap')[0].response, 'pending', 'unanswered stays open (no response) for the next judging point');
    } finally {
      await h.close();
    }
  });
}

test('gate: off never holds a turn; a cause gated and ignored is reminded again at a later judging point, then escalates', async () => {
  const off = await remindHost({ settings: { remindLevel: 'off' } });
  try {
    const s = off.session('session-a');
    s.turnStart();
    await s.step();
    await s.edit('src/a.js');
    assert.equal(s.turnStopping().length, 0);
  } finally {
    await off.close();
  }
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-a');
    await turn(h, s, [() => s.bash('npm test', 0)], { user: 'x' });
    const staleTurn = async () => {
      s.turnStart();
      await s.step();
      await s.edit('src/cart.js');
      h.advance(1000);
      await s.step();
      await s.bash('npm run lint', 0);
      h.advance(1000);
      await s.step();
      const gated = s.turnStopping();
      await s.step();
      await s.step();
      s.turnEnd();
      return gated;
    };
    assert.equal((await staleTurn()).length, 1, 'turn 1: stale gated');
    assert.equal(byKind(h, 'stale').length, 1);
    assert.equal((await staleTurn()).length, 1, 'turn 2: a new turn, the same cause may be held once more');
    assert.equal(byKind(h, 'stale').length, 2);
    assert.equal(byKind(h, 'stale')[0].attempt, 2);
    assert.equal(byKind(h, 'stale')[0].response, 'escalated', 'the gate gave the last reminder and the model ended: escalated at this turn end (user 2026-12-04)');
    assert.equal(s.rec.escalated, true);
    assert.equal((await staleTurn()).length, 0, 'an escalated cause is never held again');
    assert.equal(byKind(h, 'stale').length, 2);
  } finally {
    await h.close();
  }
});

test('wording: the gate says "this turn"; a reminder delivered with a later turn says "last turn" (zh / en)', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const zh = h.session('session-zh');
    zh.turnStart();
    zh.user('修一下购物车');
    await zh.step();
    await zh.edit('src/a.js');
    const gated = zh.turnStopping();
    assert.match(textOf(gated[0]), /没跑测试：这一轮改了 src\/a\.js/);
    zh.turnEnd();
    await turn(h, zh, [() => zh.edit('src/b.js')], { user: '继续' });
    const queued = zh.agent.inbox.at(-1);
    assert.match(textOf(queued), /没跑测试：上一轮改了 src\/b\.js/, 'fallback at the turn end, read with the next turn');
    const en = h.session('session-en');
    await turn(h, en, [() => en.edit('src/c.js')], { user: 'fix the cart' });
    assert.match(textOf(en.agent.inbox.at(-1)), /No tests run: src\/c\.js changed last turn/);
    en.turnStart();
    await en.step();
    await en.edit('src/d.js');
    assert.match(textOf(en.turnStopping()[0]), /src\/d\.js changed this turn/);
    const text = await import('../src/remind/text.js');
    for (const tmpl of [...Object.values(text.TEMPLATES), ...Object.values(text.AFTER_CHECK_TEMPLATES)]) {
      for (const [kind, body] of Object.entries(tmpl)) {
        assert.equal(/这一轮|上一轮|this turn|last turn/.test(body), false, `${kind}: turn words only through {turn}`);
      }
    }
  } finally {
    await h.close();
  }
});

/** Log entries as written to disk (with the `params` a restarted host reminds with). */
async function rawLog(h) {
  await h.reminders.flush();
  const file = join(h.dir, 'dsh-home', 'storages', 'dsh-slate', 'v3', 'state', 'remind', 'log', `${PROJECT}.jsonl`);
  return (await readFile(file, 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

// User 2026-12-05: a turn checked before its last edits names only the files changed after
// that check; the trigger itself is unchanged.
test('gap after a check this turn: only the files changed after it, "after the last check" wording (zh / en)', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    for (const [id, user, lang] of [['session-zh', '改一下模板', 'zh'], ['session-en', 'update the template', 'en']]) {
      const s = h.session(id);
      s.turnStart();
      s.user(user);
      await s.step();
      for (const act of [() => s.edit('src/a.js'), () => s.edit('src/b.js'), () => s.bash('npm test', 0), () => s.edit('templates/c.json')]) {
        await act();
        h.advance(1000);
        await s.step();
      }
      const gated = s.turnStopping();
      assert.equal(gated.length, 1);
      const entry = (await rawLog(h)).find((e) => e.sessionId === id && e.kind === 'gap');
      assert.ok(entry, `${lang}: gap still triggers`);
      assert.deepEqual(entry.params.files, ['templates/c.json'], `${lang}: checked files left out`);
      assert.equal(entry.params.afterCheck, true, `${lang}: afterCheck kept on the log entry (restored with it)`);
      if (lang === 'zh') {
        assert.equal(textOf(gated[0]).split('\n')[1], '没跑测试：这一轮最后一次验证之后又改了 templates/c.json，之后没有再跑测试或构建。报告完成前请先跑相关验证；确实不需要的话请说明原因。');
        assert.equal(entry.summary, '最后一次验证之后又改了 templates/c.json');
      } else {
        assert.equal(textOf(gated[0]).split('\n')[1], 'No tests run: templates/c.json changed this turn after the last check, and nothing was tested or built since. Run the relevant check before reporting done, or say why none is needed.');
        assert.equal(entry.summary, 'Changed templates/c.json after the last check');
      }
      s.turnEnd();
    }
  } finally {
    await h.close();
  }
});

test('gap with no check this turn: the whole turn\'s files, wording unchanged (also when the check was last turn)', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-a');
    s.turnStart();
    s.user('改两个文件');
    await s.step();
    for (const act of [() => s.edit('src/a.js'), () => s.edit('src/b.js')]) {
      await act();
      h.advance(1000);
      await s.step();
    }
    const gated = s.turnStopping();
    assert.equal(textOf(gated[0]).split('\n')[1], '没跑测试：这一轮改了 src/a.js、src/b.js，之后没有跑过测试或构建。报告完成前请先跑相关验证；确实不需要的话请说明原因。');
    const first = (await rawLog(h)).find((e) => e.kind === 'gap');
    assert.deepEqual(first.params.files, ['src/a.js', 'src/b.js']);
    assert.equal(first.params.afterCheck, undefined);
    assert.equal(first.summary, '改了 src/a.js、src/b.js，之后没有跑验证');
    s.turnEnd();
    // A check in the last turn, then only edits this turn: lastVerifyAt < turnStartAt.
    const t = h.session('session-b');
    await turn(h, t, [() => t.edit('src/x.js'), () => t.bash('npm test', 0)], { user: '先跑测试' });
    t.turnStart();
    t.user('再改');
    await t.step();
    for (const act of [() => t.edit('src/y.js'), () => t.edit('src/z.js')]) {
      await act();
      h.advance(1000);
      await t.step();
    }
    const g2 = t.turnStopping();
    assert.equal(textOf(g2[0]).split('\n')[1], '没跑测试：这一轮改了 src/y.js、src/z.js，之后没有跑过测试或构建。报告完成前请先跑相关验证；确实不需要的话请说明原因。');
    const e2 = (await rawLog(h)).find((e) => e.sessionId === 'session-b' && e.kind === 'gap');
    assert.deepEqual(e2.params.files, ['src/y.js', 'src/z.js']);
    assert.equal(e2.params.afterCheck, undefined);
    t.turnEnd();
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- D: waking

/** A turn the session runs on its own (a wake): no user message, changes code, no check. */
async function unattendedGap(h, s, file) {
  s.turnStart();
  await s.step();
  await s.edit(file);
  h.advance(1000);
  await s.step();
  s.turnEnd();
}

test('wake (defaults 30 / +30 / 6 h): first at once, then 30, 60 … minutes apart; budget-skipped is logged', async () => {
  const h = await remindHost({ settings: { remindLevel: 'active' } });
  try {
    const s = h.session('session-a');
    await turn(h, s, [() => s.edit('src/a.js')], { user: 'x' });
    assert.equal(s.agent.woke.length, 1, 'first wake: immediate');
    assert.equal(byKind(h, 'gap')[0].route, 'wake');
    assert.equal(byKind(h, 'gap')[0].wake, 'woken');
    h.advance(29 * MIN);
    await unattendedGap(h, s, 'src/b.js');
    assert.equal(s.agent.woke.length, 1, '29 min < 30');
    assert.equal(byKind(h, 'gap')[0].route, 'queue');
    assert.equal(byKind(h, 'gap')[0].wake, 'budget-skipped');
    h.advance(2 * MIN);
    await unattendedGap(h, s, 'src/c.js');
    assert.equal(s.agent.woke.length, 2, '≥ 30 min after the first');
    h.advance(59 * MIN);
    await unattendedGap(h, s, 'src/d.js');
    assert.equal(s.agent.woke.length, 2, 'second gap is 60 min');
    h.advance(2 * MIN);
    await unattendedGap(h, s, 'src/e.js');
    assert.equal(s.agent.woke.length, 3);
  } finally {
    await h.close();
  }
});

test('wake (step 0 = fixed 10 minutes), at most 5 per session, counted again after the user writes', async () => {
  const h = await remindHost({ settings: { remindLevel: 'active', remindWakeFirstMinutes: 10, remindWakeStepMinutes: 0 } });
  try {
    const s = h.session('session-a');
    await turn(h, s, [() => s.edit('src/a0.js')], { user: 'x' });
    assert.equal(s.agent.woke.length, 1);
    h.advance(9 * MIN);
    await unattendedGap(h, s, 'src/a1.js');
    assert.equal(s.agent.woke.length, 1, 'fixed 10 min');
    for (let i = 2; i < 8; i += 1) {
      h.advance(11 * MIN);
      await unattendedGap(h, s, `src/a${i}.js`);
    }
    assert.equal(s.agent.woke.length, 5, 'default cap 5 wakes per session');
    assert.equal(byKind(h, 'gap')[0].wake, 'budget-skipped');
    h.advance(11 * MIN);
    await turn(h, s, [() => s.edit('src/u.js')], { user: 'keep going' });
    assert.equal(s.agent.woke.length, 6, 'the user wrote to it: count and spacing start over');
  } finally {
    await h.close();
  }
});

test('wake settings: first 5–720 (30), step 0–720 (30), longest 1–24 h (6), wakes 1–50 (5); default equal → unset; shown only on Active', () => {
  const def = effectiveRemind(resolveSettings({}), { env: {} }).wake;
  assert.deepEqual(def, { first: 30, step: 30, maxHours: 6, max: 5 });
  const gaps = (w, n) => Array.from({ length: n }, (_, i) => wakeGapMs(w, i + 1) / MIN);
  assert.deepEqual(gaps(def, 14), [30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360, 360, 360], 'k-th gap = min(30 + (k-1) × 30, 360)');
  assert.deepEqual(gaps({ first: 45, step: 0, maxHours: 6 }, 3), [45, 45, 45], 'step 0 = fixed');
  assert.deepEqual(gaps({ first: 120, step: 30, maxHours: 1 }, 3), [120, 120, 120], 'a longest gap shorter than the first counts as the first');
  assert.deepEqual(gaps({ first: 600, step: 720, maxHours: 24 }, 3), [600, 1320, 1440]);
  const bad = resolveSettings({ remindWakeFirstMinutes: 4, remindWakeStepMinutes: 721, remindWakeMaxHours: 25, remindWakeMax: 51 });
  assert.deepEqual([bad.remindWakeFirstMinutes, bad.remindWakeStepMinutes, bad.remindWakeMaxHours, bad.remindWakeMax], [30, 30, 6, 5], 'out of range → default');
  const edge = resolveSettings({ remindWakeFirstMinutes: 720, remindWakeStepMinutes: 0, remindWakeMaxHours: 24, remindWakeMax: 50 });
  assert.deepEqual([edge.remindWakeFirstMinutes, edge.remindWakeStepMinutes, edge.remindWakeMaxHours, edge.remindWakeMax], [720, 0, 24, 50]);
  assert.equal(resolveSettings({ remindWakeMaxHours: 1.5 }).remindWakeMaxHours, 6, 'whole numbers only');
  assert.equal(remindWakeNumber('remindWakeFirstMinutes', '15'), 15);
  assert.equal(remindWakeNumber('remindWakeFirstMinutes', '3'), null);
  assert.equal(remindWakeNumber('remindWakeStepMinutes', '0'), 0);
  assert.equal(remindWakeNumber('remindWakeMaxHours', '25'), null);
  assert.equal(remindWakeNumber('remindWakeMax', '7.5'), null);
  assert.equal(remindWakeNumber('remindWakeMax', '50'), 50);
  const initial = resolveRemindDraft({ remindLevel: 'active', remindWakeMax: 8 });
  assert.equal(initial.remindWakeMax, 8);
  assert.deepEqual(remindSaveOps({ ...initial, remindWakeMax: 5, remindWakeFirstMinutes: 15, remindWakeStepMinutes: 0, remindWakeMaxHours: 2 }, initial), [
    { op: 'set', path: ['remindWakeFirstMinutes'], value: 15 },
    { op: 'set', path: ['remindWakeStepMinutes'], value: 0 },
    { op: 'set', path: ['remindWakeMaxHours'], value: 2 },
    { op: 'unset', path: ['remindWakeMax'] },
  ]);
  const d = { ...remindDefaultDraft(), remindEnabled: true };
  assert.equal(remindShowsWake({ ...d, remindLevel: 'active' }), true);
  for (const level of ['off', 'restrained', 'standard']) assert.equal(remindShowsWake({ ...d, remindLevel: level }), false, level);
  assert.equal(remindShowsWake({ ...d, remindLevel: 'active', remindEnabled: false }), false);
});

test('settings page: the waking warning and its two fields are drawn only through remindShowsWake', async () => {
  const page = await readFile(new URL('../src/settings-page.js', import.meta.url), 'utf8');
  assert.match(page, /remindShowsWake\(shown\) \? h\(SlateWakeFields/);
  assert.equal((page.match(/SlateWakeFields\b/g) || []).length, 2, 'defined once, drawn once');
});

// ---------------------------------------------------------------- F: log fields

test('log: route says gate / immediate / queue / wake / board; wake and idle timeouts say why', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-a');
    s.turnStart();
    s.user('x');
    await s.step();
    for (const g of ['a', 'b', 'c']) {
      await s.bash(`npm test -- ${g}`, 1);
      await s.step();
    }
    assert.equal(byKind(h, 'loop')[0].route, 'immediate');
    // The runner passes again (a failed check would make the gate say 测试未通过 instead of gap).
    await s.bash('npm test', 0);
    h.advance(1000);
    await s.edit('src/a.js');
    s.turnStopping();
    assert.equal(byKind(h, 'gap')[0].route, 'gate');
    s.turnEnd();
    const q = h.session('session-q');
    await turn(h, q, [() => q.edit('src/q.js')], { user: 'x' });
    assert.equal(byKind(h, 'gap')[0].route, 'queue');
    assert.equal(byKind(h, 'gap')[0].wake, undefined, 'no wake tried on Standard');
    // idle never comes: the fallback delivers and the log says so
    const t = h.session('session-t');
    t.turnStart();
    t.user('x');
    await t.step();
    await t.edit('src/t.js');
    t.turnEnd('completed', { idle: false });
    assert.equal(t.agent.inbox.length, 0, 'waiting for idle');
    h.fireTimeouts();
    assert.equal(t.agent.inbox.length, 1);
    assert.equal(byKind(h, 'gap')[0].wait, 'idle-timeout');
    h.setSettings({ otherSessionAction: 'board' });
    const b = h.session('session-b');
    await turn(h, b, [() => b.edit('src/b.js')], { user: 'x' });
    assert.equal(byKind(h, 'gap')[0].route, 'board');
    // the jsonl lines carry the same fields
    await h.reminders.flush();
    const lines = await readFile(join(h.dir, 'dsh-home', 'storages', 'dsh-slate', 'v3', 'state', 'remind', 'log', `${PROJECT}.jsonl`), 'utf8');
    const rows = lines.trim().split('\n').map((l) => JSON.parse(l));
    const routes = new Set(rows.map((x) => x.route).filter(Boolean));
    for (const r of ['immediate', 'gate', 'queue', 'board']) assert.ok(routes.has(r), `jsonl has route ${r}`);
    assert.ok(rows.some((x) => x.wait === 'idle-timeout'), 'jsonl has the idle timeout');
  } finally {
    await h.close();
  }
  const a = await remindHost({ settings: { remindLevel: 'active' } });
  try {
    const s = a.session('session-w');
    s.turnStart();
    s.user('x');
    await s.step();
    await s.edit('src/w.js');
    s.turnEnd('completed', { idle: false });
    a.fireTimeouts();
    assert.equal(byKind(a, 'gap')[0].wake, 'idle-timeout', 'a wake that never saw idle says so');
    assert.equal(s.agent.woke.length, 0, 'still running: queued as a step instead of a followup');
  } finally {
    await a.close();
  }
});

// ---------------------------------------------------------------- Windows timeline

test('regression (Windows, Active): 11:55 gap wakes; 11:58 recon and 13:43 stale arrive in their own turn, not hours later', async () => {
  const h = await remindHost({ settings: { remindLevel: 'active' } });
  try {
    await withChecklist(h);
    const s = h.session('session-win');
    await turn(h, s, [() => s.bash('npm test', 0)], { user: '修一下' });
    // 11:55 — the turn ended without passing the gate (as in the Windows log); the turn-end
    // fallback finds the gap after the session stopped and wakes it.
    s.turnStart();
    s.user('继续');
    await s.step();
    await s.edit('src/a.js');
    h.advance(1000);
    await s.step();
    s.turnEnd();
    assert.equal(s.agent.woke.length, 1, '11:55 gap wakes the session');
    assert.equal(byKind(h, 'gap')[0].route, 'wake');
    // 11:58 — the woken turn runs the tests (gap answered) and ends without ticking.
    h.advance(3 * MIN);
    s.turnStart();
    await s.step();
    await s.edit('src/a.js');
    h.advance(1000);
    await s.step();
    await s.bash('npm test', 0);
    h.advance(1000);
    await s.step();
    const recon = s.turnStopping();
    assert.equal(recon.length, 1, 'recon held this turn open (before: queued for the next user turn at 13:30)');
    assert.match(textOf(recon[0]), /该勾清单了：这一轮验证通过了/);
    assert.equal(byKind(h, 'recon')[0].route, 'gate');
    assert.equal((await s.step()).slate.length, 1, 'delivered at the very next step of the same turn');
    s.turnEnd();
    // 13:43 — a later turn changes code after the pass and only lints.
    h.advance(105 * MIN);
    s.turnStart();
    s.user('再改一处');
    await s.step();
    await s.edit('src/b.js');
    h.advance(1000);
    await s.step();
    await s.bash('npm run lint', 0);
    h.advance(1000);
    await s.step();
    const stale = s.turnStopping();
    assert.equal(stale.length, 1, 'stale held this turn open (before: queued until 08:41 the next day)');
    assert.match(textOf(stale[0]), /改后没重测/);
    assert.equal(byKind(h, 'stale')[0].route, 'gate');
    assert.equal((await s.step()).slate.length, 1);
    while (s.turnStopping().length) await s.step(); // the host asks again after each held step
    s.turnEnd();
    assert.equal(s.agent.woke.length, 1, 'neither needed a wake');
    assert.equal(h.log().filter((e) => e.route === 'wake').length, 1, 'only the 11:55 gap used a wake');
  } finally {
    await h.close();
  }
});
