// DSH-Slate 0.2.x UI, Settings Page & Bilingual Dictionary tests (FR-33, FR-36, FR-38, AC-45, AC-50).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createTranslator, en, zh } from '../src/i18n/index.js';
import {
  SB_WRONG_REASONS,
  sbCanReportWrong,
  sbFormatTokenCount,
  sbHumanGlobTarget,
  sbLearnPlainText,
  sbProjectModeInfo,
  sbRuleSummaryText,
  sbRuleTechDetail,
  sbWrongQuickParams,
  sbWrongReasonKey,
} from '../src/ui/model.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tZh = createTranslator('zh');
const tEn = createTranslator('en');

function extractPlaceholders(template) {
  return [...new Set(Array.from(String(template).matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]))].sort();
}

test('sbProjectModeInfo resolves auto, detectedMode, manual overrides, and effectiveMode', () => {
  assert.deepEqual(sbProjectModeInfo({ mode: 'auto', detectedMode: 'general', effectiveMode: 'general' }), {
    mode: 'auto',
    detectedMode: 'general',
    effectiveMode: 'general',
    isAuto: true,
    isGeneral: true,
    hasModeData: true,
  });

  assert.deepEqual(sbProjectModeInfo({ mode: 'auto', detectedMode: 'code', effectiveMode: 'code' }), {
    mode: 'auto',
    detectedMode: 'code',
    effectiveMode: 'code',
    isAuto: true,
    isGeneral: false,
    hasModeData: true,
  });

  // Manual override beats detectedMode
  assert.deepEqual(sbProjectModeInfo({ mode: 'general', detectedMode: 'code' }), {
    mode: 'general',
    detectedMode: 'code',
    effectiveMode: 'general',
    isAuto: false,
    isGeneral: true,
    hasModeData: true,
  });

  assert.deepEqual(sbProjectModeInfo({ mode: 'code', detectedMode: 'general' }), {
    mode: 'code',
    detectedMode: 'general',
    effectiveMode: 'code',
    isAuto: false,
    isGeneral: false,
    hasModeData: true,
  });

  // Auto mode with a learned rule setting effectiveMode = general
  assert.deepEqual(sbProjectModeInfo({ mode: 'auto', detectedMode: 'code', effectiveMode: 'general' }), {
    mode: 'auto',
    detectedMode: 'code',
    effectiveMode: 'general',
    isAuto: true,
    isGeneral: true,
    hasModeData: true,
  });

  // Missing / legacy project snapshot defaults safely
  assert.deepEqual(sbProjectModeInfo(null), {
    mode: 'auto',
    detectedMode: 'code',
    effectiveMode: 'code',
    isAuto: true,
    isGeneral: false,
    hasModeData: false,
  });
});

test('sbFormatTokenCount formats integers cleanly without currency', () => {
  assert.equal(sbFormatTokenCount(0), '0');
  assert.equal(sbFormatTokenCount(-10), '0');
  assert.equal(sbFormatTokenCount(NaN), '0');
  assert.equal(sbFormatTokenCount(null), '0');
  assert.equal(sbFormatTokenCount(42), '42');
  assert.equal(sbFormatTokenCount(999), '999');
  assert.equal(sbFormatTokenCount(1000), '1k');
  assert.equal(sbFormatTokenCount(1500), '1.5k');
  assert.equal(sbFormatTokenCount(4000), '4k');
  assert.equal(sbFormatTokenCount(12000), '12k');
  assert.equal(sbFormatTokenCount(60000), '60k');
  assert.equal(sbFormatTokenCount(412000), '412k');
  assert.equal(sbFormatTokenCount(999900), '1M');
  assert.equal(sbFormatTokenCount(1500000), '1.5M');
  assert.equal(sbFormatTokenCount(2000000), '2M');
});

test('sbCanReportWrong and sbWrongQuickParams handle active and handled entries', () => {
  assert.equal(sbCanReportWrong({ causeId: 'c0123456789abcdef', response: 'pending' }), true);
  assert.equal(sbCanReportWrong({ causeId: 'c0123456789abcdef', response: 'ok' }), true);
  assert.equal(sbCanReportWrong({ causeId: 'c0123456789abcdef', response: 'acknowledged' }), true);
  assert.equal(sbCanReportWrong({ causeId: '' }), false);
  assert.equal(sbCanReportWrong({ causeId: '   ' }), false);
  assert.equal(sbCanReportWrong({}), false);
  assert.equal(sbCanReportWrong(null), false);

  for (const r of SB_WRONG_REASONS) {
    const key = sbWrongReasonKey(r);
    assert.ok(zh[key], `missing zh key for reason ${r}: ${key}`);
    assert.ok(en[key], `missing en key for reason ${r}: ${key}`);
  }

  assert.deepEqual(
    sbWrongQuickParams({
      kind: 'stale',
      summary: '改了 report.pdf，还在用改动前 python -m py_compile a.py 的通过结果',
    }),
    { files: 'report.pdf', cmd: 'python -m py_compile a.py' }
  );

  assert.deepEqual(
    sbWrongQuickParams({
      kind: 'gap',
      params: { files: ['out/chart.png', 'out/summary.pdf'] },
    }),
    { files: ['out/chart.png', 'out/summary.pdf'] }
  );
});

test('sbRuleSummaryText summarizes all 6 declarative rule types in zh and en', () => {
  const cases = [
    {
      rule: { type: 'pathClass', match: { glob: ['tmp/**'] }, effect: { class: 'ignore' } },
      zh: '改 tmp/** 不再提醒跑测试',
      en: "Edits to tmp/** won't trigger test reminders",
    },
    {
      rule: { type: 'pathClass', match: { glob: ['**/*.pdf', '**/*.png'] }, effect: { class: 'doc' } },
      zh: '改 **/*.pdf, **/*.png 按文档处理（不提醒跑测试）',
      en: 'Treat **/*.pdf, **/*.png as docs/non-code (no test reminders)',
    },
    {
      rule: { type: 'pathClass', match: { glob: ['scripts/*.sh'] }, effect: { class: 'code' } },
      zh: '改 scripts/*.sh 按代码处理（改动后需验证）',
      en: 'Treat scripts/*.sh as code (require checks after edits)',
    },
    {
      rule: { type: 'verifyCommand', match: { exe: 'python', args: ['-m', 'py_compile'] }, effect: { tier: 'none' } },
      zh: '运行 python -m py_compile 不算跑过测试',
      en: "Running python -m py_compile doesn't count as a test check",
    },
    {
      rule: { type: 'verifyCommand', match: { exe: 'npm', args: ['run', 'check'] }, effect: { tier: 'A' } },
      zh: '运行 npm run check 算作正式验证',
      en: 'Running npm run check counts as a full check',
    },
    {
      rule: { type: 'verifyCommand', match: { exe: 'node', path: 'scripts/smoke.mjs' }, effect: { tier: 'B' } },
      zh: '运行 node scripts/smoke.mjs 算作脚本验证',
      en: 'Running node scripts/smoke.mjs counts as a script check',
    },
    {
      rule: { type: 'probeCommand', match: { exe: 'rg', path: 'scripts/info.py' }, effect: { probe: true } },
      zh: '把 rg scripts/info.py 当作只读查看命令（失败不报错）',
      en: 'Treat rg scripts/info.py as a read-only probe (failures ignored)',
    },
    {
      rule: { type: 'runnerCoverage', match: { runner: 'pytest' }, effect: { covers: ['**/*.py'] } },
      zh: 'pytest 只覆盖 **/*.py 的改动',
      en: 'pytest only covers changes in **/*.py',
    },
    {
      rule: { type: 'fileDependency', match: { from: ['data/*.csv'] }, effect: { readBy: ['pytest'] } },
      zh: '改 data/*.csv 后需要重跑 pytest',
      en: 'Changes to data/*.csv require rerunning pytest',
    },
    {
      rule: { type: 'projectMode', match: { project: true }, effect: { mode: 'general' } },
      zh: '该项目按通用任务处理（不触发代码测试提醒）',
      en: 'Treat this project as general tasks (no code-test reminders)',
    },
    {
      rule: { type: 'projectMode', match: { project: true }, effect: { mode: 'code' } },
      zh: '该项目按代码开发处理（开启代码测试提醒）',
      en: 'Treat this project as a code project (enable code-test reminders)',
    },
  ];
  for (const c of cases) {
    assert.equal(sbRuleSummaryText(c.rule, tZh), c.zh);
    assert.equal(sbRuleSummaryText(c.rule, tEn), c.en);
  }
  assert.equal(sbRuleSummaryText({ id: 'r-custom', label: 'Custom label' }, tEn), 'Custom label');
  assert.equal(sbRuleSummaryText(null, tZh), '');
});

test('sbLearnPlainText and sbRuleTechDetail produce zero-jargon v2 headlines and technical details', () => {
  assert.equal(sbHumanGlobTarget(['tmp/**'], tZh), 'tmp 文件夹');
  assert.equal(sbHumanGlobTarget(['tmp/**'], tEn), 'the tmp folder');
  assert.equal(sbHumanGlobTarget(['**/*.dat'], tZh), '.dat 文件');
  assert.equal(sbHumanGlobTarget(['tmp/*.ps1'], tZh), 'tmp 里的 .ps1 文件');

  const projPathRule = {
    scope: 'project',
    projectName: 'DemoRepo',
    type: 'pathClass',
    match: { glob: ['tmp/**'] },
    effect: { class: 'ignore' },
  };
  const zhHeadline = sbLearnPlainText(projPathRule, tZh);
  const enHeadline = sbLearnPlainText(projPathRule, tEn);
  assert.equal(zhHeadline, '在 DemoRepo 里改 tmp 文件夹时，别再提醒我“没跑测试”');
  assert.equal(enHeadline, "Don't remind me to run tests when editing the tmp folder in DemoRepo");
  assert.equal(zhHeadline.includes('**'), false, 'plain headline must not expose raw glob wildcards');
  assert.equal(enHeadline.includes('**'), false, 'plain headline must not expose raw glob wildcards');
  assert.equal(sbRuleTechDetail(projPathRule), 'pathClass(tmp/**) → ignore');

  const globalDocRule = {
    scope: 'global',
    projectName: null,
    type: 'pathClass',
    match: { glob: ['scratch/**'] },
    effect: { class: 'doc' },
  };
  assert.equal(sbLearnPlainText(globalDocRule, tZh), '在所有项目里，改 scratch 文件夹时不当成改代码');
  assert.equal(sbLearnPlainText(globalDocRule, tEn), "Don't treat edits to the scratch folder in any project as code changes");

  const modeRule = {
    scope: 'project',
    projectName: 'DemoRepo',
    type: 'projectMode',
    match: { project: true },
    effect: { mode: 'code' },
  };
  assert.equal(sbLearnPlainText(modeRule, tZh), '把 DemoRepo 当作代码项目，开启“改代码后提醒跑测试”');
  assert.equal(sbLearnPlainText(modeRule, tEn), 'Treat DemoRepo as a code project (remind to run tests after code edits)');
  assert.equal(sbRuleTechDetail(modeRule), 'projectMode → code');
});

test('0.2.x i18n keys exist in both zh and en with exact placeholder parity', () => {
  const required = [
    'project.mode.general',
    'project.mode.code',
    'project.mode.auto',
    'project.mode.switchToGeneral',
    'project.mode.switchToCode',
    'project.mode.resetAuto',
    'project.mode.generalHint',
    'remind.wrong',
    'remind.wrong.title',
    'remind.wrong.reason.notCode',
    'remind.wrong.reason.isCheck',
    'remind.wrong.reason.expectedFail',
    'remind.wrong.reason.notSame',
    'remind.wrong.reason.wrongMode',
    'remind.wrong.reason.other',
    'remind.wrong.notePlaceholder',
    'remind.wrong.submit',
    'remind.wrong.cancel',
    'remind.wrong.quickTitle',
    'remind.wrong.applied',
    'remind.wrong.recorded',
    'project.rules.btn',
    'project.rules.suggestions',
    'project.rules.empty',
    'project.rules.adopt',
    'project.rules.dismiss',
    'project.rules.undo',
    'project.rules.restore',
    'project.rules.fileError',
    'settings.learn.title',
    'settings.learn.hint',
    'settings.learn.enabled',
    'settings.learn.model',
    'settings.learn.modelDefault',
    'settings.learn.modelNone',
    'settings.learn.frequency',
    'settings.learn.freq.daily',
    'settings.learn.freq.3days',
    'settings.learn.freq.weekly',
    'settings.learn.freq.manual',
    'settings.learn.caps',
    'settings.learn.lastRun',
    'settings.learn.neverRun',
    'settings.learn.monthUsed',
    'settings.learn.runNow',
    'settings.learn.running',
    'settings.learn.disableApplied',
    'settings.learn.learnedHeader',
    'settings.learn.summary',
    'settings.learn.bugs',
    'settings.learn.copyBugs',
    'settings.learn.copied',
    'settings.learn.mem0Note',
    'settings.learn.empty',
  ];
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  for (const key of required) {
    assert.equal(typeof zh[key], 'string', `missing zh['${key}']`);
    assert.equal(typeof en[key], 'string', `missing en['${key}']`);
    assert.ok(zh[key].trim().length > 0, `empty zh['${key}']`);
    assert.ok(en[key].trim().length > 0, `empty en['${key}']`);
    assert.deepEqual(extractPlaceholders(zh[key]), extractPlaceholders(en[key]), `placeholder mismatch on ${key}`);
  }
});

test('client.js exposes all 12 new 0.2.x RPC helpers', async () => {
  const clientSrc = await readFile(join(root, 'src', 'client.js'), 'utf8');
  const endpoints = [
    'setProjectMode',
    'reportWrongReminder',
    'getQuickRules',
    'applyQuickRule',
    'getRules',
    'revokeRule',
    'restoreRule',
    'revertRules',
    'acceptSuggestion',
    'dismissSuggestion',
    'learnNow',
    'getLearnState',
  ];
  for (const ep of endpoints) {
    assert.ok(clientSrc.includes(`${ep}:`), `client.js missing helper ${ep}`);
    assert.ok(clientSrc.includes(`'${ep}'`), `client.js missing RPC endpoint '${ep}'`);
  }
});

test('Static gates X4, X5, X6, X7, X11 and M5 pass across all T-E UI files', async () => {
  const uiFiles = [
    'src/i18n/zh.js',
    'src/i18n/en.js',
    'src/client.js',
    'src/ui/model.js',
    'src/ui/sidebar.js',
    'src/settings-page.js',
    'src/styles.css',
  ];
  const sources = await Promise.all(uiFiles.map(async (rel) => [rel, await readFile(join(root, rel), 'utf8')]));
  const failures = [];

  // ---- X4: banned words + 6-key token allowlist ----
  const X4_TOKEN_ALLOWED = new Set([
    'settings.refreshHint',
    'settings.wake.warn',
    'settings.learn.caps',
    'settings.learn.lastRun',
    'settings.learn.monthUsed',
    'settings.learn.hint',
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

test('Learn error codes have bilingual zh/en copy and settings-page filters learned rules strictly', async () => {
  const codes = ['MAX_TOKENS', 'TIMEOUT', 'BAD_JSON', 'ABORTED', 'NO_MODEL', 'NO_SERVICE', 'MONTHLY_CAP', 'TOKEN_CAP', 'LLM_FAILED', 'INSECURE_URL'];
  for (const code of codes) {
    const key = `settings.learn.err.${code}`;
    assert.equal(typeof zh[key], 'string', `missing zh key ${key}`);
    assert.equal(typeof en[key], 'string', `missing en key ${key}`);
    assert.ok(zh[key].trim().length > 0, `empty zh key ${key}`);
    assert.ok(en[key].trim().length > 0, `empty en key ${key}`);
  }
  assert.match(zh['settings.learn.err.MAX_TOKENS'], /思考|推理/);
  assert.match(en['settings.learn.err.MAX_TOKENS'], /reasoning|thinking/i);
  assert.match(zh['settings.learn.err.MAX_TOKENS'], /插件配置文件/);
  assert.match(en['settings.learn.err.MAX_TOKENS'], /plugin config file/i);
  assert.equal(zh['settings.learn.err.MAX_TOKENS'].includes('learnRunOutputCap'), false);
  assert.equal(en['settings.learn.err.MAX_TOKENS'].includes('learnRunOutputCap'), false);
  assert.ok(zh['settings.learn.runPartial'] && en['settings.learn.runPartial']);
  assert.ok(zh['settings.learn.scopeGlobal'] && en['settings.learn.scopeGlobal']);

  const pageSrc = await readFile(join(root, 'src', 'settings-page.js'), 'utf8');
  assert.ok(
    pageSrc.includes(".filter((r) => r?.source?.kind === 'learned')"),
    'settings-page.js must filter learned list to source.kind === learned',
  );
  assert.ok(
    pageSrc.includes("r.enabled !== false && r.source?.kind === 'learned'"),
    'appliedCount fallback must only count enabled learned rules',
  );
  assert.ok(
    pageSrc.includes('settingsFormatLearnError(t, res.errorCode, res.error)'),
    'runNow must format structured errorCode via settingsFormatLearnError',
  );
});
