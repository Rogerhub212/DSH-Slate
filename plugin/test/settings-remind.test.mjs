// SPEC §4.9.2–§4.9.4 / §2.11.3 / AC-18 (unit part), M10: reminder level presets,
// custom overrides (unset = follow the level), save ops, level line copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createTranslator } from '../src/i18n/index.js';
import zhDict from '../src/i18n/zh.js';
import enDict from '../src/i18n/en.js';
import * as R from '../src/settings-remind.js';
import { REMIND_LEVELS, REMIND_KINDS, OTHER_SESSION_ACTIONS } from '../src/settings.js';

const ROOT = resolve(import.meta.dirname, '..');
const tz = createTranslator('zh');
const te = createTranslator('en');

test('presets follow §2.11.3', () => {
  assert.deepEqual(REMIND_LEVELS, ['off', 'restrained', 'standard', 'active']);
  assert.deepEqual(R.REMIND_DISPLAY_KINDS, ['failing', 'stale', 'gap', 'loop', 'conflict', 'regress', 'relay', 'recon']);
  assert.deepEqual([...R.REMIND_DISPLAY_KINDS].sort(), [...REMIND_KINDS].sort(), 'same eight kinds as the engine');
  const on = (level) => R.REMIND_DISPLAY_KINDS.filter((kind) => R.remindPreset(level).types[kind]);
  assert.deepEqual(on('off'), []);
  // user 2026-12-03: regress moves down to Light; recon and relay to Standard (the new default).
  // user 2026-12-05: failing (测试未通过) is on at every level but off.
  assert.deepEqual(on('restrained'), ['failing', 'stale', 'gap', 'loop', 'conflict', 'regress']);
  assert.deepEqual(on('standard'), R.REMIND_DISPLAY_KINDS);
  assert.deepEqual(on('active'), R.REMIND_DISPLAY_KINDS);
  assert.deepEqual([R.remindPreset('restrained').loopThreshold, R.remindPreset('restrained').maxRepeats], [3, 2]);
  assert.deepEqual([R.remindPreset('standard').loopThreshold, R.remindPreset('standard').maxRepeats], [3, 2]);
  assert.deepEqual([R.remindPreset('active').loopThreshold, R.remindPreset('active').maxRepeats], [2, 3]);
  assert.equal(R.REMIND_DEFAULTS.remindLevel, 'standard', 'Standard is the default');
  assert.equal(R.REMIND_DEFAULTS.remindEnabled, false, '0.2.x 8-kind reminders are off by default in 0.3.0');
  assert.equal(R.REMIND_DEFAULTS.otherSessionAction, 'send');
  assert.equal(R.REMIND_DEFAULTS.awaySummary, true);
});

test('resolve: defaults, invalid values fall back, overrides equal to the preset are dropped', () => {
  assert.deepEqual(R.resolveRemindDraft({}), R.remindDefaultDraft());
  assert.deepEqual(R.resolveRemindDraft({ remindLevel: 'loud', otherSessionAction: 'x', remindEnabled: 'yes', remindLoopThreshold: 9 }), R.remindDefaultDraft());
  const d = R.resolveRemindDraft({ remindLevel: 'restrained', remindTypes: { stale: true, recon: true, relay: false }, remindLoopThreshold: 3, remindMaxRepeats: 1 });
  assert.deepEqual(d.overrides, { types: { recon: true }, maxRepeats: 1 });
  assert.equal(R.remindIsCustom(d), true);
  assert.equal(R.remindIsCustom(R.resolveRemindDraft({ remindLevel: 'active', remindTypes: { recon: true }, remindLoopThreshold: 2 })), false, 'same as the preset → back to the level');
  assert.deepEqual(R.resolveRemindDraft({ get: () => ({ awaySummary: false }) }).awaySummary, false, 'volatile reference');
});

test('custom edits normalise; picking a level or "back to preset" clears overrides', () => {
  let d = R.remindDefaultDraft();
  d = R.remindSetType(d, 'regress', false);
  assert.equal(R.remindIsCustom(d), true);
  d = R.remindSetType(d, 'regress', true);
  assert.equal(R.remindIsCustom(d), false, 'toggled back → not custom');
  d = R.remindSetNumber(R.remindSetType(d, 'gap', false), 'loopThreshold', 4);
  assert.deepEqual(R.remindEffective(d), { types: { failing: true, stale: true, gap: false, loop: true, conflict: true, regress: true, relay: true, recon: true }, loopThreshold: 4, maxRepeats: 2 });
  const switched = R.remindSetLevel(d, 'active');
  assert.equal(switched.remindLevel, 'active');
  assert.equal(R.remindIsCustom(switched), false);
});

test('save ops: plain keys unset at default; kinds one by one under remindTypes; preset values unset', () => {
  const initial = R.remindDefaultDraft();
  assert.deepEqual(R.remindSaveOps(initial, initial), []);
  const edited = R.remindSetNumber(R.remindSetType({ ...initial, remindLevel: 'restrained', otherSessionAction: 'board', awaySummary: false }, 'recon', true), 'maxRepeats', 3);
  assert.deepEqual(R.remindSaveOps(edited, initial), [
    { op: 'set', path: ['remindLevel'], value: 'restrained' },
    { op: 'set', path: ['otherSessionAction'], value: 'board' },
    { op: 'set', path: ['awaySummary'], value: false },
    { op: 'set', path: ['remindTypes', 'recon'], value: true },
    { op: 'set', path: ['remindMaxRepeats'], value: 3 },
  ]);
  const saved = R.normalizeRemindDraft(edited);
  // Back to the preset of the level: the overrides are unset, the level stays.
  assert.deepEqual(R.remindSaveOps(R.remindSetLevel(saved, 'restrained'), saved), [
    { op: 'unset', path: ['remindTypes', 'recon'] },
    { op: 'unset', path: ['remindMaxRepeats'] },
  ]);
  assert.deepEqual(R.remindSaveOps(R.remindDefaultDraft(), { ...saved, overrides: { types: {} } }), [
    { op: 'unset', path: ['remindLevel'] },
    { op: 'unset', path: ['otherSessionAction'] },
    { op: 'unset', path: ['awaySummary'] },
  ]);
  assert.deepEqual(R.remindResetOps().map((op) => op.path[0]), ['remindEnabled', 'remindLevel', 'otherSessionAction', 'awaySummary', 'remindWakeFirstMinutes', 'remindWakeStepMinutes', 'remindWakeMaxHours', 'remindWakeMax', 'remindTypes', 'remindLoopThreshold', 'remindMaxRepeats']);
  assert.ok(R.remindResetOps().every((op) => op.op === 'unset'));
});

test('level line copy (§4.9.4), relay hidden without Strata v2, custom line', () => {
  const line = (draft, t = tz, hasRelay = false) => {
    const l = R.remindLevelLine(t, draft, { hasRelay });
    return `${l.name}${l.base}${t('settings.levelDesc.sep')}${l.body}`;
  };
  const at = (level) => ({ ...R.remindDefaultDraft(), remindLevel: level });
  assert.equal(line(at('off')), '关闭：不提醒模型，问题只在项目板显示。');
  // user 2026-12-03: the three texts word for word; "（默认）" follows Standard.
  assert.equal(line(at('restrained')), '克制：遇到这几种情况会提醒模型：改了代码没测；测了没通过；测过之后又改了；反复失败、一直重试；和别的会话改了同一个文件；原来测过的东西又失败了。模型说「完成」之前如果发现还没测，会先拦下来提醒一次。不会打扰已经停下的会话。同一件事最多提醒 2 次。');
  assert.equal(line(at('standard')), '标准（默认）：包括克制的全部。另外，做完时会提醒把 PROGRESS.md 这类清单里的项勾掉；上下文快满时会提醒先写交接（需要装 Strata）。会话运行中发现问题，马上提醒。同一件事最多提醒 2 次。');
  assert.equal(line(at('standard'), tz, true), line(at('standard')), 'one text with or without Strata v2');
  assert.equal(line(at('active')), '积极：包括标准的全部。另外，会话停下以后才发现的问题，会叫醒它来处理。反复重试 2 次就提醒。同一件事最多提醒 3 次。');
  // user 2026-12-05: 反复重试 points the turn-end case to 测试未通过.
  assert.match(tz('settings.kindHint.loop'), /；同一处一直失败着收尾的情况由「测试未通过」处理$/);
  assert.equal(line(at('off'), te), 'Off: no reminders; problems only show on the board.');
  assert.match(line(at('standard'), te), /^Standard \(default\): Everything in Light\. /);
  assert.match(line(at('restrained'), te), /^Light: Reminds the model in these cases: code changed but not tested; /);
  const custom = R.remindSetNumber(R.remindSetType(at('restrained'), 'recon', true), 'loopThreshold', 4);
  assert.equal(line(custom), '自定义（基于克制）：测试未通过、改后没重测、没跑测试、反复重试、多个会话改同一文件、测试又失败、该勾清单了 · 反复重试 4 次 · 最多 2 次。');
  assert.equal(line(custom, te), 'Custom (from Light): tests not passing; not retested after changes; no tests run; retrying over and over; same file, several sessions; tests failing again; time to tick the checklist · retries after 4 · at most 2.');
  assert.deepEqual(R.remindVisibleKinds(false), ['failing', 'stale', 'gap', 'loop', 'conflict', 'regress', 'recon']);
  assert.deepEqual(R.remindVisibleKinds(true), R.REMIND_DISPLAY_KINDS);
  assert.equal(R.remindSnapshotEnvLevel({ remind: { envOverride: 'off' } }), 'off');
  assert.equal(R.remindSnapshotEnvLevel({ remind: { envOverride: null } }), null);
  assert.equal(R.remindSnapshotEnvLevel(undefined), null);
});

test('labels: English level names Off / Light / Standard / Active; "默认" under 标准; default suffix on "send"', () => {
  assert.deepEqual(REMIND_LEVELS.map((l) => te(`settings.level.${l}`)), ['Off', 'Light', 'Standard', 'Active']);
  assert.deepEqual(REMIND_LEVELS.map((l) => tz(`settings.level.${l}`)), ['关闭', '克制', '标准', '积极']);
  assert.deepEqual(OTHER_SESSION_ACTIONS.map((a) => tz(`settings.other.${a}`)), ['只标在项目板', '发给那个会话', '开新会话接手']);
  assert.deepEqual(OTHER_SESSION_ACTIONS.map((a) => te(`settings.other.${a}`)), ['Board only', 'Send to that session', 'Start a new session']);
  assert.equal(tz('remind.envOverride'), '已被环境变量 DSH_SLATE_REMINDERS 覆盖');
});

test('settings page: card order, bar semantics, no bar width / svg / progress role', async () => {
  const page = await readFile(join(ROOT, 'src', 'settings-page.js'), 'utf8');
  const order = ['SlateRemindCard, {', 'SlateBoardCard, {', "'data-slate-refresh'", "'data-slate-dock'", "'data-slate-interop'"].map((needle) => page.lastIndexOf(needle));
  assert.ok(order.every((i) => i > 0), JSON.stringify(order));
  assert.equal(/SlateLegacyCard|listLegacy|exportLegacy|data-slate-legacy/.test(page), false, '旧版记录 card removed (SPEC §2.9.4, 2026-11-30)');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'remind → board → refresh → status bar → works with');
  assert.match(page, /role: 'radiogroup'/);
  assert.match(page, /tabIndex: i === index \? 0 : -1/);
  assert.match(page, /340 \+ 180 \* /);
  assert.match(page, /ArrowLeft[\s\S]*Home: 0, End: last/);
  assert.equal(/progressbar|aria-valuenow|h\(\s*'svg'/.test(page), false);
  assert.match(page, /\[\.\.\.settingsSaveOps\(draft, initial\), \.\.\.remindSaveOps\(rdraft, rinitial\)\]/);
});

test('works-with card (user 2026-12-01): not installed / installed / linked, no switches, never "not detected"', async () => {
  const page = await readFile(join(ROOT, 'src', 'settings-page.js'), 'utf8');
  for (const gone of ['settings.noStrata', 'settings.noMem0', 'settings.showContextLevel', 'settings.showProjectBackground', 'settings.offerSaveToMemory', 'settings.family.state.disabled', 'settings.family.state.unknown']) {
    assert.equal(gone in zhDict || gone in enDict, false, `${gone} removed`);
    assert.equal(page.includes(`'${gone}'`), false, `${gone} not used by the page`);
  }
  assert.equal(/showContextLevel|showProjectBackground|set\('offerSaveToMemory'\)/.test(page), false, 'no interop switches on the page');
  assert.match(page, /h\(SlateFamilyRows, \{ t, caps \}\)/);
  const line = (tr, key, st) => `${tr(`settings.family.state.${st}`)} · ${tr(`settings.family.${key}.${st}`)}`;
  const rows = (tr) => Object.fromEntries(['strata', 'mem0'].map((key) => [key, Object.fromEntries(['absent', 'installed', 'linked'].map((st) => [st, line(tr, key, st)]))]));
  assert.deepEqual(rows(tz), {
    strata: { absent: '未安装 · 安装后显示每个会话的上下文用量', installed: '已安装 · 上下文用量等 Strata 更新后自动显示', linked: '已联动 · 看板显示每个会话的上下文用量' },
    mem0: { absent: '未安装 · 安装后显示项目背景', installed: '已安装 · 项目背景等 Mem0 更新后自动显示', linked: '已联动 · 看板显示项目背景' },
  });
  assert.deepEqual(rows(te), {
    strata: { absent: "Not installed · install it to show each session's context usage", installed: 'Installed · context usage appears once Strata is updated', linked: "Linked · the board shows each session's context usage" },
    mem0: { absent: 'Not installed · install it to show the project background', installed: 'Installed · the project background appears once Mem0 is updated', linked: 'Linked · the board shows the project background' },
  });
  assert.equal(/未检测到|not detected/i.test(JSON.stringify([rows(tz), rows(te)])), false);
});

test('works-with card details (family spec §2.2): sentences by state + detail; old string snapshots still read', async () => {
  const page = await readFile(join(ROOT, 'src', 'settings-page.js'), 'utf8');
  // The page picks these variants by `${state}.${detail}`; any other detail keeps the base sentence.
  assert.match(page, /strata: Object\.freeze\(\{ 'linked\.v2': 'linkedV2', 'installed\.new': 'installedNew', 'installed\.error': 'installedError' \}\)/);
  assert.match(page, /Number\(detail\.slice\(1\)\) >= 2\) detail = 'v2'/, 'Strata linked v3 or later reads like v2 (user 2026-12-12)');
  assert.match(page, /mem0: Object\.freeze\(\{ 'installed\.off': 'installedOff', 'installed\.new': 'installedNew', 'installed\.error': 'installedError' \}\)/);
  assert.match(page, /typeof reported === 'string' \? reported : reported\?\.state/, 'older bare-string family entries still read');
  const pick = (tr, key, variant) => tr(`settings.family.${key}.${variant}`);
  assert.deepEqual(
    ['linkedV2', 'installedNew', 'installedError'].map((v) => pick(tz, 'strata', v)),
    ['看板显示每个会话的上下文用量，快到折叠线时提醒写交接', '这版 Slate 读不了新版 Strata，更新 Slate 后自动显示', '暂时读不到 Strata，下次刷新再试']
  );
  assert.deepEqual(
    ['linkedV2', 'installedNew', 'installedError'].map((v) => pick(te, 'strata', v)),
    ["the board shows each session's context usage, and sessions are reminded to write a hand-off before they fold", "this Slate can't read the newer Strata; update Slate to show context usage", 'Strata could not be read; it is checked again on the next refresh']
  );
  assert.deepEqual(
    ['installedOff', 'installedNew', 'installedError'].map((v) => pick(tz, 'mem0', v)),
    ['Mem0 关着或不是按项目分区的本地存储，不显示项目背景', '这版 Slate 读不了新版 Mem0，更新 Slate 后自动显示', '暂时读不到 Mem0，下次刷新再试']
  );
  assert.deepEqual(
    ['installedOff', 'installedNew', 'installedError'].map((v) => pick(te, 'mem0', v)),
    ['Mem0 is off or not on per-project local storage, so no project background', "this Slate can't read the newer Mem0; update Slate to show the project background", 'Mem0 could not be read; it is checked again on the next refresh']
  );
  // Phase 2 "save to memory" sentence is not added yet; no tail on the v1 sentence (user 2026-12-03).
  assert.equal(Object.keys(zhDict).some((k) => /^settings\.family\.mem0\.linkedV|Phase2|saveToMemory/.test(k)), false);
  const css = await readFile(join(ROOT, 'src', 'dock.css'), 'utf8');
  assert.match(css, /\.slate-family-state \{ color: var\(--dsw-alias-label-secondary\); font-weight: 500; \}/);
  assert.match(css, /\.slate-family-state\[data-state="linked"\] \{ color: var\(--dsw-alias-label-primary\); font-weight: 600; \}/);
});
