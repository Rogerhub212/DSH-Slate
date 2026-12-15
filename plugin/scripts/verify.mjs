import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import zh from '../src/i18n/zh.js';
import en from '../src/i18n/en.js';
import { checkRemindGates } from './remind-gates.mjs';
import { checkPair, checkReadmeShots } from './readme-shots-lang.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function extractPlaceholders(template) {
  return [...new Set(Array.from(String(template).matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]))].sort();
}

// 1. Build lib/client.js
execFileSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'inherit' });

// 2. Validate built client bundle syntax, release metadata, monochrome rules, i18n parity & icons
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
assert.equal(pkg.icon, './icon.png', 'package.json must declare icon');
assert.equal(pkg.private, false, 'package.json must set private: false for npm publishing');
assert.equal(pkg.license, 'MIT', 'package.json must declare MIT license');
assert.ok(Array.isArray(pkg.keywords) && pkg.keywords.includes('dsh-plugin'), 'package.json keywords must include dsh-plugin');
assert.equal(pkg.publishConfig?.access, 'public', 'package.json publishConfig.access must be public');
assert.equal(pkg.exports?.['./locale/*.json'], './locale/*.json', 'package.json must export ./locale/*.json');

const cordisPatch = await readFile(join(root, 'cordis.patch.yml'), 'utf8');
assert.ok(cordisPatch.includes(pkg.name), `cordis.patch.yml must reference ${pkg.name}`);

for (const localeRel of ['locale/en.json', 'locale/zh.json']) {
  const loc = JSON.parse(await readFile(join(root, localeRel), 'utf8'));
  assert.ok(typeof loc?.meta?.title === 'string' && loc.meta.title.trim(), `${localeRel} must define meta.title`);
  assert.ok(typeof loc?.meta?.description === 'string' && loc.meta.description.trim(), `${localeRel} must define meta.description`);
  assert.ok(typeof loc?.meta?.detail === 'string' && loc.meta.detail.trim(), `${localeRel} must define meta.detail`);
  const detailText = await readFile(join(root, loc.meta.detail), 'utf8');
  assert.ok(detailText.trim().length > 0, `${loc.meta.detail} must be non-empty`);
  assert.equal(/README(?:\.zh-CN)?\.md/i.test(detailText), false, `${loc.meta.detail} must not rely on broken relative README links`);
}

// Strict i18n dictionary alignment gate (FR-15 / AC-14)
assert.ok(zh && typeof zh === 'object' && !Array.isArray(zh), 'src/i18n/zh.js must export a dictionary object');
assert.ok(en && typeof en === 'object' && !Array.isArray(en), 'src/i18n/en.js must export a dictionary object');
const zhKeys = Object.keys(zh).sort();
const enKeys = Object.keys(en).sort();
assert.ok(zhKeys.length > 0, 'src/i18n/zh.js must not be empty');
const missingInEn = zhKeys.filter((k) => !Object.prototype.hasOwnProperty.call(en, k));
const missingInZh = enKeys.filter((k) => !Object.prototype.hasOwnProperty.call(zh, k));
assert.deepEqual(missingInEn, [], `src/i18n/en.js is missing keys: ${missingInEn.join(', ')}`);
assert.deepEqual(missingInZh, [], `src/i18n/zh.js is missing keys: ${missingInZh.join(', ')}`);
for (const key of zhKeys) {
  assert.ok(typeof zh[key] === 'string' && zh[key].trim().length > 0, `zh['${key}'] must be a non-empty string`);
  assert.ok(typeof en[key] === 'string' && en[key].trim().length > 0, `en['${key}'] must be a non-empty string`);
  assert.deepEqual(
    extractPlaceholders(zh[key]),
    extractPlaceholders(en[key]),
    `i18n placeholders mismatch for key '${key}'`
  );
}

const screenshotsManifest = JSON.parse(await readFile(join(root, 'screenshots.json'), 'utf8'));
assert.ok(Array.isArray(screenshotsManifest.screenshots) && screenshotsManifest.screenshots.length > 0 && screenshotsManifest.screenshots.length <= 6, 'screenshots.json must list 1..6 screenshots');
for (const entry of screenshotsManifest.screenshots) {
  assert.ok(typeof entry.path === 'string' && entry.path.trim(), 'screenshot entry must define path');
  const shotBuf = await readFile(join(root, entry.path));
  assert.equal(shotBuf.subarray(0, 4).toString('hex'), '89504e47', `${entry.path} must be a valid PNG file`);
}

// README screenshots: each README shows only its own language (-en- / -zh-), both languages show
// the same scenes in the same order, every image exists and is used (scripts/readme-shots-lang.mjs).
{
  const shot = (f) => `![x](assets/screenshots/${f})`;
  assert.ok(checkPair('probe', shot('01-board-en-light.png'), shot('01-board-en-light.png')).length > 0, 'README language gate misses an -en- shot in the Chinese README');
  assert.ok(checkPair('probe', shot('01-board-zh-light.png'), shot('01-board-zh-light.png')).length > 0, 'README language gate misses a -zh- shot in the English README');
  assert.ok(checkPair('probe', shot('01-board-en-light.png'), shot('02-board-zh-dark.png')).length > 0, 'README language gate misses different scenes per language');
  assert.deepEqual(checkPair('probe', shot('01-board-en-light.png'), shot('01-board-zh-light.png')), [], 'README language gate rejects a matching pair');
  const shotFailures = checkReadmeShots(root);
  assert.deepEqual(shotFailures, [], `README screenshot language gate failed:\n${shotFailures.join('\n')}`);
}

for (const rel of [
  'icon.png',
  'assets/icon-dark.png',
  'assets/icon-light.png',
  'assets/tab-icon-dark.png',
  'assets/tab-icon-light.png',
]) {
  const buf = await readFile(join(root, rel));
  assert.equal(
    buf.subarray(0, 4).toString('hex'),
    '89504e47',
    `${rel} must be a valid PNG file`
  );
}

const builtClient = await readFile(join(root, 'lib', 'client.js'), 'utf8');
assert.ok(builtClient.includes('window.__ModuleLoader__.load'), 'client bundle must use __ModuleLoader__');
assert.ok(builtClient.includes('ICON_DARK_DATA_URL'), 'client bundle must embed ICON_DARK_DATA_URL');
assert.ok(builtClient.includes('ICON_LIGHT_DATA_URL'), 'client bundle must embed ICON_LIGHT_DATA_URL');
assert.ok(builtClient.includes('SLATE_I18N'), 'client bundle must embed SLATE_I18N');
assert.ok(builtClient.includes('data:image/png;base64,'), 'client bundle must embed PNG data URLs');
new Function('window', builtClient);

const css = await readFile(join(root, 'src', 'styles.css'), 'utf8');
assert.equal(/#(?:338a65|4e745d|4176e6|5268c7|f5f1e9)/i.test(css), false, 'styles.css must not retain prototype green, blue, or paper colors');

// SPEC §4.12 static anti-regression gates. Scope: index.js, src/, lib/ (incl. the built
// client), locale/. X5, X7, X8 and the runtime halves land with M3/M4 (test:ui-stress).
async function listFiles(rel) {
  const out = [];
  for (const ent of await readdir(join(root, rel), { withFileTypes: true })) {
    const childRel = join(rel, ent.name);
    if (ent.isDirectory()) out.push(...(await listFiles(childRel)));
    else if (/\.(?:m?js|css|json)$/.test(ent.name)) out.push(childRel);
  }
  return out;
}
const gateFiles = ['index.js', ...(await listFiles('src')), ...(await listFiles('lib')), ...(await listFiles('locale'))];
const gateSources = await Promise.all(gateFiles.map(async (rel) => [rel, await readFile(join(root, rel), 'utf8')]));
const gateFailures = [];
for (const [rel, text] of gateSources) {
  // X1: retired tool names
  if (/project_progress_(?:report|get)/.test(text)) gateFailures.push(`X1 ${rel}: retired tool name`);
  // X2: see the M8 block below (scripts/remind-gates.mjs)
  // X3: session/prompt only in src/dispatch.js (the built client must not contain it either)
  if (text.includes('session/prompt') && relative('.', rel) !== join('src', 'dispatch.js')) gateFailures.push(`X3 ${rel}: session/prompt outside src/dispatch.js`);
  // X6: word-break: break-all
  if (/word-break\s*:\s*break-all/i.test(text)) gateFailures.push(`X6 ${rel}: word-break: break-all`);
}
// X4 (dictionary part): banned UI words in zh/en dictionaries and locale metadata.
// M4: add the one settings-page note key that may say "Token" to X4_TOKEN_ALLOWED_KEYS.
// M4: the refresh note on the settings page is the plugin's only mention of tokens (SPEC §4.9.2).
// 2026-12-03: the user's own Active-level warning names tokens (settings.wake.warn).
const X4_TOKEN_ALLOWED_KEYS = new Set([
  'settings.refreshHint',
  'settings.wake.warn',
  'settings.learn.caps',
  'settings.learn.lastRun',
  'settings.learn.monthUsed',
  'settings.learn.hint',
  'overlay.initModal.estimatedChars',
]);
const X4_BANNED = [/0\s*Token/i, /零\s*Token/i, /\btight\b/i, /\bcritical\b/i, /紧/, /危/, /自动状态机/, /本日省/, /已省/, /倒计时/];
const x4Entries = [
  ...Object.entries(zh).map(([k, v]) => [`zh:${k}`, k, v]),
  ...Object.entries(en).map(([k, v]) => [`en:${k}`, k, v]),
];
for (const localeRel of ['locale/en.json', 'locale/zh.json']) {
  const meta = JSON.parse(await readFile(join(root, localeRel), 'utf8')).meta || {};
  for (const [k, v] of Object.entries(meta)) x4Entries.push([`${localeRel}:${k}`, `meta.${k}`, String(v)]);
}
for (const [label, key, value] of x4Entries) {
  for (const re of X4_BANNED) if (re.test(value)) gateFailures.push(`X4 ${label}: matches ${re}`);
  if (/Token/i.test(value) && !X4_TOKEN_ALLOWED_KEYS.has(key)) gateFailures.push(`X4 ${label}: mentions Token`);
}
assert.deepEqual(gateFailures, [], `SPEC §4.12 static gates failed:\n${gateFailures.join('\n')}`);

// ---- M8 block: SPEC §4.12 static gates X2 (new), X18, X20 (same file scope as above).
// X16 and X21 are unit tests (test/remind-text.test.mjs, test/remind-deliver.test.mjs).
{
  const m8Failures = checkRemindGates(gateSources);
  assert.deepEqual(m8Failures, [], `SPEC §4.12 static gates (M8: X2/X18/X20) failed:\n${m8Failures.join('\n')}`);
}

// ---- M3 block: SPEC §4.12 static gates X5 / X7 / X8 (same file scope as above).
{
  const m3Failures = [];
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
  for (const [rel, text] of gateSources) {
    const isCss = rel.endsWith('.css');
    const isBuilt = rel.startsWith(`lib${'/'}`) || rel.startsWith('lib\\');
    if (isCss) {
      // X5: parse flat / @media-nested rules; colours are checked per declaration block.
      const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = m[1].trim();
        for (const lit of m[2].match(COLOR_LITERAL) || []) {
          if (ICE_BLUE.test(lit)) {
            if (!/\.slate-glyph\.is-success\b/.test(selector) || selector.split(',').some((part) => !/\.slate-glyph\.is-success\b/.test(part))) {
              m3Failures.push(`X5 ${rel}: ${lit} outside .slate-glyph.is-success (${selector})`);
            }
            continue;
          }
          const rgb = parseColor(lit);
          const hue = rgb ? hueOf(rgb) : '';
          if (hue) m3Failures.push(`X5 ${rel}: ${hue} colour ${lit} in ${selector}`);
        }
        // X7: no progress / meter / bar-fill styling.
        const bareSelector = selector.replace(/\[[^\]]*\]/g, '');
        if (/(?:^|[\s>+~,.#(])[\w-]*(?:progress|meter|bar-fill)/i.test(bareSelector)) m3Failures.push(`X7 ${rel}: progress-like selector ${selector}`);
      }
    } else if (!isBuilt && /\.m?js$/.test(rel)) {
      // X5 (source JS): no ice blue and no blue / green literal outside CSS files.
      for (const m of text.matchAll(/['"`](#[0-9a-f]{6})\b/gi)) {
        const rgb = parseColor(m[1]);
        if (ICE_BLUE.test(m[1]) || (rgb && hueOf(rgb))) m3Failures.push(`X5 ${rel}: colour literal ${m[1]}`);
      }
    }
    if (/\.m?js$/.test(rel)) {
      // X7: progress elements / roles.
      if (/<progress\b|createElement\(\s*['"]progress['"]|\bh\(\s*['"](?:progress|meter)['"]|progressbar|aria-valuenow/.test(text)) {
        m3Failures.push(`X7 ${rel}: progress element or role`);
      }
      // X8: no left navigation, standalone page, message or session-header slots.
      // Slot names are matched as string literals; `session.header` as a data field is fine.
      if (/['"`](?:conversation\.message|conversation\.header|session\.header|sidebar\.left)[\w.]*['"`]|\bsidebarLeft\w*|\b(?:pages|routes|navigation)\.register\b/.test(text)) {
        m3Failures.push(`X8 ${rel}: left navigation / page / message / header slot`);
      }
    }
  }
  assert.deepEqual(m3Failures, [], `SPEC §4.12 static gates (M3: X5/X7/X8) failed:\n${m3Failures.join('\n')}`);
}

// ---- M4: Dock, settings page and icon gates (SPEC §4.8–§4.10, X10 / X11 static halves) ----
{
  const m4Failures = [];
  const dockCss = await readFile(join(root, 'src', 'dock.css'), 'utf8');
  const rules = [...dockCss.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
  const dockRule = rules.find((r) => r.selector === '.slate-dock');
  if (!dockRule) m4Failures.push('X10 dock.css: missing .slate-dock rule');
  else {
    if (!/border:\s*0\b/.test(dockRule.body)) m4Failures.push('X10 .slate-dock must have border: 0');
    if (!/background:\s*transparent/.test(dockRule.body)) m4Failures.push('X10 .slate-dock must have a transparent background');
    if (/font-weight/.test(dockRule.body)) m4Failures.push('X10 .slate-dock must not be bold');
  }
  // X5 / X10: the two ice-blue values only inside `.slate-glyph.is-success`; no other blue / green literals.
  for (const r of rules) {
    if (/#7dd3fc|#38bdf8/i.test(r.body) && !/\.slate-glyph\.is-success$/.test(r.selector)) m4Failures.push(`X5 dock.css: ice blue outside .slate-glyph.is-success (${r.selector})`);
    for (const hex of r.body.match(/#[0-9a-f]{3,8}\b/gi) || []) {
      if (/^#(?:7dd3fc|38bdf8)$/i.test(hex)) continue;
      m4Failures.push(`X5 dock.css: colour literal ${hex} in ${r.selector} (host tokens only)`);
    }
    if (/gradient\(/i.test(r.body)) m4Failures.push(`X11 dock.css: gradient in ${r.selector}`);
  }
  // X10: short lines obey the length limits and never name the product.
  const widthOf = (text) => [...text].reduce((sum, ch) => sum + (/[　-鿿＀-￯]/.test(ch) ? 1 : 0.5), 0);
  const cjkOf = (text) => [...text].filter((ch) => /[　-鿿＀-￯]/.test(ch)).length;
  for (const key of Object.keys(zh).filter((k) => k.startsWith('dock.short.'))) {
    const z = zh[key].replace('{n}', '999');
    const e = en[key].replace('{n}', '999');
    if (cjkOf(z) > 12 || widthOf(z) > 12) m4Failures.push(`X10 zh:${key} too wide: ${z}`);
    if ([...e].length > 16) m4Failures.push(`X10 en:${key} longer than 16: ${e}`);
    if (/slate/i.test(z) || /slate/i.test(e)) m4Failures.push(`X10 ${key}: short line names the product`);
  }
  // X11: settings page has no hero, gradient, header icon, internal key names, version or width setting.
  const page = await readFile(join(root, 'src', 'settings-page.js'), 'utf8');
  if (/h\(\s*'img'|SlateGlyph|ICON_(?:DARK|LIGHT)_DATA_URL/.test(page)) m4Failures.push('X11 settings page: image or icon in the page');
  if (/hero|gradient/i.test(page)) m4Failures.push('X11 settings page: hero or gradient');
  if (/pkg\.version|\.version\b|rightbar|Width/i.test(page)) m4Failures.push('X11 settings page: version or width setting');
  const settingsKeys = ['refreshSeconds', 'recentDoneHours', 'dockEnabled', 'dockDetails', 'offerSaveToMemory'];
  for (const [lang, dict] of [['zh', zh], ['en', en]]) {
    for (const [key, value] of Object.entries(dict)) {
      if (!key.startsWith('settings.') && !key.startsWith('dock.')) continue;
      if (settingsKeys.some((k) => value.includes(k))) m4Failures.push(`X11 ${lang}:${key} shows an internal key name`);
      if (/\b\d+\.\d+\.\d+\b|\bv\d/.test(value)) m4Failures.push(`X11 ${lang}:${key} shows a version`);
    }
  }
  // §4.11: no implementation jargon in Dock / settings copy (Token only in the allowed note).
  // Kind names are plain words since 2026-12-03 (「该勾清单了」), so 对账 is banned everywhere again.
  const JARGON = [/状态机/, /对账/, /投影/, /快照/, /指纹/, /证据/, /\bSSE\b/, /\bRPC\b/, /snapshot/i, /reconcil/i];
  for (const [lang, dict] of [['zh', zh], ['en', en]]) {
    for (const [key, value] of Object.entries(dict)) {
      if (!key.startsWith('settings.') && !key.startsWith('dock.')) continue;
      for (const re of JARGON) if (re.test(value)) m4Failures.push(`§4.11 ${lang}:${key} matches ${re}`);
    }
  }
  // FR-20: S1 icon assets and package files.
  const iconSvg = await readFile(join(root, 'icon.svg'), 'utf8');
  if (!/viewBox="0 0 64 64"/.test(iconSvg) || !/#dbeafe/i.test(iconSvg) || !/#1e3a5f/i.test(iconSvg)) m4Failures.push('FR-20 icon.svg is not the S1 card icon');
  if (!pkg.files.includes('icon.svg')) m4Failures.push('FR-20 package.json files must include icon.svg');
  if (pkg.exports?.['./icon'] !== './icon.png') m4Failures.push('FR-20 exports["./icon"] must stay ./icon.png');
  const pngSize = (buf) => [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  for (const rel of ['icon.png', 'assets/icon-light.png', 'assets/icon-dark.png', 'assets/tab-icon-light.png', 'assets/tab-icon-dark.png']) {
    const [w, hgt] = pngSize(await readFile(join(root, rel)));
    if (w !== hgt || w < 36) m4Failures.push(`FR-20 ${rel}: unexpected size ${w}x${hgt}`);
  }
  if (!builtClient.includes("name: 'conversation.composer.dock', id: DOCK_SLOT_ID, order: 0")) m4Failures.push('FR-15 dock slot must register with order 0');
  if (!builtClient.includes("name: 'plugins.bundle.config', key: DOCK_PKG")) m4Failures.push('FR-16 settings page must register on plugins.bundle.config');
  if ((builtClient.match(/new EventSource\(/g) || []).length !== 1) m4Failures.push('FR-17 the bundle must open exactly one EventSource');
  assert.deepEqual(m4Failures, [], `M4 gates failed:\n${m4Failures.join('\n')}`);
}

// ---- M5: every host colour / token variable a style refers to must exist on the host.
// scripts/host-css-vars.json lists the `--dsw-*` names DSH 0.2.2-rc.5 defines (same names
// DSH-Strata and DSH-Mem0 use). A name the host lacks resolves to nothing and, without a
// fallback, silently drops the colour (it happened with the SPEC's draft names).
{
  const hostVars = new Set(JSON.parse(await readFile(join(root, 'scripts', 'host-css-vars.json'), 'utf8')).names);
  const varFailures = [];
  for (const [rel, text] of gateSources) {
    if (!/\.(?:css|m?js)$/.test(rel)) continue;
    for (const m of text.matchAll(/var\(\s*(--dsw-[a-z0-9-]+)/gi)) {
      if (!hostVars.has(m[1])) varFailures.push(`${rel}: ${m[1]} is not a DSH host variable`);
    }
  }
  assert.deepEqual([...new Set(varFailures)], [], `Host CSS variable gate failed:\n${[...new Set(varFailures)].join('\n')}`);
}

// ---- M10: X17, the Dock uses only the three family colours plus light grey (SPEC §4.8.2 / §4.12).
// Static half: no warning token anywhere in the Dock sources; glyph / dock-button rules may only
// colour with label-primary (foreground), state-error-primary (red), the two ice blues
// (`.slate-glyph.is-success` only, X5) and label-tertiary (light grey); the short line's grey
// text may also use label-secondary on hover. Runtime half: scripts/dock-ui-test.mjs.
{
  const COLOR_PROPS = /^(?:color|fill|stroke|background(?:-color)?|border(?:-[a-z]+)?-color|outline-color|filter|box-shadow|text-shadow)$/;
  const GLYPH_OK = new Set(['--dsw-alias-label-primary', '--dsw-alias-state-error-primary', '--dsw-alias-label-tertiary']);
  const TEXT_OK = new Set([...GLYPH_OK, '--dsw-alias-label-secondary']);
  const x17 = (cssText, label) => {
    const out = [];
    if (/state-warn/i.test(cssText)) out.push(`X17 ${label}: warning (yellow) token`);
    const clean = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = m[1].trim();
      const glyph = /\.slate-glyph\b/.test(selector);
      const button = /\.slate-dock(?:-text)?(?=[\s:.,\[]|$)/.test(selector);
      if (!glyph && !button) continue;
      for (const decl of m[2].split(';')) {
        const [prop, ...rest] = decl.split(':');
        const name = (prop || '').trim().toLowerCase();
        const value = rest.join(':').trim();
        if (!COLOR_PROPS.test(name) || !value) continue;
        for (const v of value.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
          if (!(glyph ? GLYPH_OK : TEXT_OK).has(v[1])) out.push(`X17 ${label}: ${v[1]} in ${selector} { ${name} }`);
        }
        for (const hex of value.match(/#[0-9a-f]{3,8}\b/gi) || []) {
          if (!/^#(?:7dd3fc|38bdf8)$/i.test(hex) || !/\.slate-glyph\.is-success$/.test(selector)) out.push(`X17 ${label}: ${hex} in ${selector}`);
        }
        if (/\b(?:yellow|orange|gold|amber)\b|rgba?\(|hsla?\(/i.test(value)) out.push(`X17 ${label}: colour function / named colour in ${selector} { ${name} }`);
      }
    }
    return out;
  };
  const x17Failures = [];
  x17Failures.push(...x17(await readFile(join(root, 'src', 'dock.css'), 'utf8'), 'src/dock.css'));
  for (const rel of ['src/dock.js', 'src/dock-model.js']) {
    if (/state-warn/.test(await readFile(join(root, rel), 'utf8'))) x17Failures.push(`X17 ${rel}: warning (yellow) token`);
  }
  // Reverse check (AC-21): the gate must catch a yellow Dock and a stray colour.
  assert.ok(x17('.slate-glyph.is-error { color: var(--dsw-alias-state-warn-primary); }', 'probe').length > 0, 'X17 gate misses a yellow glyph');
  assert.ok(x17('.slate-glyph { color: var(--dsw-alias-label-secondary); }', 'probe').length > 0, 'X17 gate misses a non-family glyph colour');
  assert.ok(x17('.slate-dock { color: #eab308; }', 'probe').length > 0, 'X17 gate misses a hex colour on the dock');
  assert.deepEqual(x17('.slate-glyph.is-error { color: var(--dsw-alias-state-error-primary); }', 'probe'), []);
  assert.deepEqual(x17Failures, [], `M10 gate X17 failed:\n${x17Failures.join('\n')}`);
}

// ---- M9: X7 checklist-bar whitelist and X19 read-only project files (SPEC §4.12) ----
{
  const m9Failures = [];
  // X7: `.slate-ck-bar` is the one bar allowed; it lives only in the checklist progress row
  // of the project card (SbChecklist in src/ui/sidebar.js) and its fill is the only
  // percentage width anywhere in the Client sources.
  for (const [rel, text] of gateSources) {
    if (rel.startsWith(`lib${'/'}`) || rel.startsWith('lib\\')) continue;
    if (/\.m?js$/.test(rel)) {
      const bars = text.match(/slate-ck-bar/g) || [];
      if (bars.length && rel !== join('src', 'ui', 'sidebar.js')) m9Failures.push(`X7 ${rel}: .slate-ck-bar outside the project card`);
      if (bars.length > 1) m9Failures.push(`X7 ${rel}: .slate-ck-bar rendered more than once`);
      const pctWidths = text.match(/width:\s*`[^`]*%`|width:\s*['"][^'"]*\d%['"]/g) || [];
      if (pctWidths.length && rel !== join('src', 'ui', 'sidebar.js')) m9Failures.push(`X7 ${rel}: percentage width`);
      if (pctWidths.length > 1) m9Failures.push(`X7 ${rel}: more than one percentage width`);
      if (bars.length === 1) {
        const fn = text.slice(text.lastIndexOf('\nfunction ', text.indexOf('slate-ck-bar')), text.indexOf('slate-ck-bar'));
        if (!/^\nfunction SbChecklist\(/.test(fn)) m9Failures.push(`X7 ${rel}: .slate-ck-bar must be rendered by SbChecklist`);
      }
    } else if (rel.endsWith('.css')) {
      const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = m[1].trim();
        if (/(?:^|[\s,.])[\w-]*bar\b/.test(selector.replace(/\[[^\]]*\]/g, '')) && !/^\.slate-ck-bar(?:\s*>\s*i)?$/.test(selector) && /\b(?:height|width)\s*:\s*[0-3]px/.test(m[2])) {
          m9Failures.push(`X7 ${rel}: bar-like rule ${selector}`);
        }
      }
    }
  }
  // X19 / X23: Project writes outside managed stores are forbidden, except the dedicated
  // path-sandboxed M2 repository docs writer (`src/docs/repo-docs.js`), which must enforce
  // `resolveSafeRepoPath` and never invoke `git commit` or `git add`.
  const X19_WRITE = /\b(?:writeFile|appendFile|writeFileSync|appendFileSync|createWriteStream|rename|renameSync|unlink|unlinkSync|rmSync|mkdir|mkdirSync|copyFile|truncate|symlink|chmod|utimes)\s*\(|\brm\(\s*[a-zA-Z]|open\([^)]*['"](?:w|a|r\+|wx|ax|w\+|a\+)['"]/;
  const X19_ALLOWED = new Set([
    join('src', 'store.js'),
    join('src', 'remind', 'store.js'),
    join('src', 'rules', 'store.js'),
    join('src', 'learn', 'store.js'),
    join('src', 'docs', 'repo-docs.js'),
  ]);
  for (const [rel, text] of gateSources) {
    if (!/\.m?js$/.test(rel) || rel.startsWith('lib') || rel.startsWith('locale')) continue;
    if (rel === 'index.js' || rel.startsWith('src')) {
      if (!X19_ALLOWED.has(rel) && X19_WRITE.test(text)) m9Failures.push(`X19 ${rel}: file write outside allowed stores`);
    }
  }
  const repoDocsText = gateSources.find(([rel]) => rel === join('src', 'docs', 'repo-docs.js'))?.[1] || '';
  if (repoDocsText) {
    const cleanRepoDocs = repoDocsText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    if (!/resolveSafeRepoPath/.test(cleanRepoDocs)) m9Failures.push('X19 src/docs/repo-docs.js: must enforce resolveSafeRepoPath');
    if (/\b(?:execFile|exec|spawn)(?:Sync)?\b[\s\S]{0,80}\bgit\b|\bgit\s+(?:commit|add)\b/.test(cleanRepoDocs)) {
      m9Failures.push('X19 src/docs/repo-docs.js: must never run git commit or git add');
    }
  }
  const storeText = gateSources.find(([rel]) => rel === join('src', 'store.js'))?.[1] || '';
  if (!/join\(base, 'storages', 'dsh-slate'\)/.test(storeText)) m9Failures.push('X19 src/store.js: storage root must stay under storages/dsh-slate');
  const rulesStoreText = gateSources.find(([rel]) => rel === join('src', 'rules', 'store.js'))?.[1] || '';
  if (rulesStoreText && !/resolveStorageRoot/.test(rulesStoreText)) m9Failures.push('X23 src/rules/store.js: must root under resolveStorageRoot');
  const learnStoreText = gateSources.find(([rel]) => rel === join('src', 'learn', 'store.js'))?.[1] || '';
  if (learnStoreText && !/resolveStorageRoot/.test(learnStoreText)) m9Failures.push('X23 src/learn/store.js: must root under resolveStorageRoot');
  assert.deepEqual(m9Failures, [], `M9 gates (X7 whitelist / X19) failed:\n${m9Failures.join('\n')}`);
}

// 3. Dynamically discover and execute all unit & multi-process integration tests
const testFiles = (await readdir(join(root, 'test')))
  .filter((file) => file.endsWith('.test.mjs'))
  .sort();
assert.ok(testFiles.length > 0, 'test/ must contain at least one *.test.mjs file');

execFileSync(
  process.execPath,
  ['--test', ...testFiles.map((file) => join('test', file))],
  {
    cwd: root,
    stdio: 'inherit',
  }
);

console.log(`[dsh-slate verify] build, syntax, i18n (${zhKeys.length} keys), gates X1/X2/X3/X4-dict/X5/X6/X7/X8 + M8 X2/X18/X20 + M9 X7-whitelist/X19 + M4 X10/X11-static + M10 X17-static + README screenshot languages + host CSS variables over ${gateFiles.length} files, and ${testFiles.length} test suites PASSED`);
