// DSH-Slate 0.2.x UI, Settings Page & Bilingual Dictionary tests (FR-33, AC-45, AC-50; 0.3.2 边聊边记 card).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { en, zh } from '../src/i18n/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function extractPlaceholders(template) {
  return [...new Set(Array.from(String(template).matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]))].sort();
}

test('0.2.x / 0.3.2 i18n keys exist in both zh and en with exact placeholder parity', () => {
  const required = [
    'project.mode.general',
    'project.mode.code',
    'project.mode.switchToGeneral',
    'project.mode.switchToCode',
    'project.mode.resetAuto',
    'settings.card.ledger',
    'settings.ledger.hint',
    'settings.decision.title',
    'settings.decision.desc',
    'settings.decision.using.custom',
    'settings.decision.using.host',
    'settings.decision.using.default',
    'settings.decision.using.none',
    'settings.decision.test',
    'settings.decision.testOk',
    'settings.decision.testFail',
  ];
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  // 0.3.2: the old rule-learning card and its assist dialog are gone from both dictionaries.
  assert.deepEqual(Object.keys(zh).filter((k) => k.startsWith('settings.learn') || k.startsWith('project.rules.')), []);
  assert.equal(zh['settings.decision.desc'], '边聊边记用哪个模型判断约定和待办；不填就用默认模型。');
  assert.equal(en['settings.decision.desc'], 'The model Note as you chat uses to judge agreements and todos; leave it empty to use the default model.');
  assert.equal(en['settings.card.ledger'], en['ledger.auto.switch']);
  assert.equal(zh['settings.card.ledger'], '边聊边记');
  for (const key of required) {
    assert.equal(typeof zh[key], 'string', `missing zh['${key}']`);
    assert.equal(typeof en[key], 'string', `missing en['${key}']`);
    assert.ok(zh[key].trim().length > 0, `empty zh['${key}']`);
    assert.ok(en[key].trim().length > 0, `empty en['${key}']`);
    assert.deepEqual(extractPlaceholders(zh[key]), extractPlaceholders(en[key]), `placeholder mismatch on ${key}`);
  }
});

test('client.js exposes the kept rule and 决策模型 RPC helpers, and none of the removed learn ones', async () => {
  const clientSrc = await readFile(join(root, 'src', 'client.js'), 'utf8');
  const kept = ['setProjectMode', 'getRules', 'revokeRule', 'restoreRule', 'revertRules', 'detectDecisionModels', 'testDecisionModel'];
  for (const ep of kept) {
    assert.ok(clientSrc.includes(`${ep}:`), `client.js missing helper ${ep}`);
    assert.ok(clientSrc.includes(`'${ep}'`), `client.js missing RPC endpoint '${ep}'`);
  }
  const removed = ['reportWrongReminder', 'getQuickRules', 'applyQuickRule', 'acceptSuggestion', 'dismissSuggestion', 'learnNow', 'getLearnState', 'detectLearnModels', 'prepareDecisionAssist', 'assistDecisionModelSetup'];
  for (const ep of removed) assert.equal(clientSrc.includes(`'${ep}'`), false, `client.js still calls '${ep}'`);
});

test('Static gates X4, X5, X6, X7, X11 and M5 pass across all T-E UI files', async () => {
  const uiFiles = [
    'src/i18n/zh.js',
    'src/i18n/en.js',
    'src/client.js',
    'src/settings-page.js',
    'src/styles.css',
  ];
  const sources = await Promise.all(uiFiles.map(async (rel) => [rel, await readFile(join(root, rel), 'utf8')]));
  const failures = [];

  // ---- X4: banned words + 6-key token allowlist ----
  const X4_TOKEN_ALLOWED = new Set([
    'settings.wake.warn',
    'overlay.initModal.estimatedChars',
  ]);
  const X4_BANNED = [/0\s*Token/i, /零\s*Token/i, /\btight\b/i, /\bcritical\b/i, /紧/, /危/, /自动状态机/, /本日省/, /已省/, /倒计时/];
  for (const [lang, dict] of [['zh', zh], ['en', en]]) {
    for (const [key, value] of Object.entries(dict)) {
      for (const re of X4_BANNED) if (re.test(value)) failures.push(`X4 ${lang}:${key} matches ${re}`);
      if (/token/i.test(value) && !X4_TOKEN_ALLOWED.has(key)) failures.push(`X4 ${lang}:${key} mentions token outside allowlist`);
    }
  }

  // ---- X5 / X6 / X7 / M5 ----
  const hostVars = new Set(JSON.parse(await readFile(join(root, 'scripts', 'host-css-vars.json'), 'utf8')).names);
  const parseColor = (lit) => {
    let m = lit.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      let hex = m[1];
      if (hex.length === 3 || hex.length === 4) hex = hex.slice(0, 3).split('').map((c) => c + c).join('');
      if (hex.length !== 6 && hex.length !== 8) return null;
      return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    }
    m = lit.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const hueOf = ([r, g, b]) => (g > r + 14 && g > b + 14 ? 'green' : b > r + 14 && b > g + 10 ? 'blue' : '');
  const ICE_BLUE = /#(?:7dd3fc|38bdf8)\b/i;
  const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi;

  for (const [rel, text] of sources) {
    if (/word-break\s*:\s*break-all/i.test(text)) failures.push(`X6 ${rel}: word-break: break-all`);
    for (const m of text.matchAll(/var\(\s*(--dsw-[a-z0-9-]+)/gi)) {
      if (!hostVars.has(m[1])) failures.push(`M5 ${rel}: unknown host CSS var ${m[1]}`);
    }
    if (rel.endsWith('.css')) {
      const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = m[1].trim();
        for (const lit of m[2].match(COLOR_LITERAL) || []) {
          if (ICE_BLUE.test(lit)) {
            if (!/\.slate-glyph\.is-success\b/.test(selector)) failures.push(`X5 ${rel}: ice blue outside .slate-glyph.is-success (${selector})`);
            continue;
          }
          const rgb = parseColor(lit);
          const hue = rgb ? hueOf(rgb) : '';
          if (hue) failures.push(`X5 ${rel}: ${hue} literal ${lit} in ${selector}`);
        }
        const bareSelector = selector.replace(/\[[^\]]*\]/g, '');
        if (/(?:^|[\s>+~,.#(])[\w-]*(?:progress|meter|bar-fill)/i.test(bareSelector)) {
          failures.push(`X7 ${rel}: progress-like selector ${selector}`);
        }
      }
    } else if (/\.m?js$/.test(rel)) {
      for (const m of text.matchAll(/['"`](#[0-9a-f]{6})\b/gi)) {
        const rgb = parseColor(m[1]);
        if (ICE_BLUE.test(m[1]) || (rgb && hueOf(rgb))) failures.push(`X5 ${rel}: color literal ${m[1]}`);
      }
      if (/<progress\b|createElement\(\s*['"]progress['"]|\bh\(\s*['"](?:progress|meter)['"]|progressbar|aria-valuenow/.test(text)) {
        failures.push(`X7 ${rel}: progress element or role`);
      }
    }
  }

  // ---- X11: settings-page.js & settings.* copy ----
  const page = sources.find(([rel]) => rel === 'src/settings-page.js')[1];
  if (/h\(\s*['"]img['"]|h\(\s*['"]svg['"]|SlateGlyph|ICON_(?:DARK|LIGHT)_DATA_URL/.test(page)) {
    failures.push('X11 settings-page.js: image/svg/icon in settings page');
  }
  if (/hero|gradient/i.test(page)) failures.push('X11 settings-page.js: hero or gradient');
  if (/pkg\.version|\.version\b|rightbar|Width/i.test(page)) failures.push('X11 settings-page.js: version, rightbar, or Width');

  const internalKeys = ['refreshSeconds', 'recentDoneHours', 'dockEnabled', 'dockDetails', 'offerSaveToMemory'];
  const jargon = [/状态机/, /对账/, /投影/, /快照/, /指纹/, /证据/, /\bSSE\b/, /\bRPC\b/, /snapshot/i, /reconcil/i];
  for (const [lang, dict] of [['zh', zh], ['en', en]]) {
    for (const [key, value] of Object.entries(dict)) {
      if (!key.startsWith('settings.') && !key.startsWith('dock.')) continue;
      if (internalKeys.some((k) => value.includes(k))) failures.push(`X11 ${lang}:${key} exposes internal key name`);
      if (/\b\d+\.\d+\.\d+\b|\bv\d/.test(value)) failures.push(`X11 ${lang}:${key} shows a version`);
      for (const re of jargon) if (re.test(value)) failures.push(`§4.11 ${lang}:${key} matches ${re}`);
    }
  }

  assert.deepEqual(failures, [], `Static gates failed:\n${failures.join('\n')}`);
});

test('settings page (0.3.2): the 边聊边记 card has only the switch and 决策模型; the learn card and assist dialog are gone', async () => {
  const pageSrc = await readFile(join(root, 'src', 'settings-page.js'), 'utf8');
  for (const gone of ['SlateLearnCard', 'SlateAssistDialog', 'learnNow', 'prepareDecisionAssist', 'assistDecisionModelSetup', 'learnFrequency', 'learnDisableApplied', 'settings.learn.']) {
    assert.equal(pageSrc.includes(gone), false, `settings-page.js still mentions ${gone}`);
  }
  assert.ok(pageSrc.includes("callRpc('setAutoLedger'"), 'the 边聊边记 switch writes through setAutoLedger');
  assert.ok(pageSrc.includes("'data-slate-decision-model'"), '决策模型 item is on the card');
  assert.ok(pageSrc.includes("t('settings.decision.desc')"), '决策模型 shows its description');
});
