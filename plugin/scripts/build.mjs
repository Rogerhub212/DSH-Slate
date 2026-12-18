import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import zh from '../src/i18n/zh.js';
import en from '../src/i18n/en.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
// Client sources, concatenated in order into one factory scope. `src/client.js` comes
// first (it defines `React`, `h` and `apply`); later files may use those names.
// ESM files (`esm: true`) are pure helpers that unit tests import; their import/export
// syntax is stripped. M4: append `src/dock.js` / `src/settings-page.js` here and
// `src/dock.css` to CSS_SOURCES.
const CLIENT_SOURCES = [
  { path: 'src/client.js' },
  { path: 'src/plain-text.js', esm: true },
  { path: 'src/ui/overlay-model.js', esm: true },
  { path: 'src/ui/overlay.js' },
];
const CSS_SOURCES = ['src/styles.css'];

const css = (await Promise.all(CSS_SOURCES.map((rel) => readFile(join(root, rel), 'utf8')))).join('\n');
const bodyParts = [];
for (const src of CLIENT_SOURCES) {
  const text = await readFile(join(root, src.path), 'utf8');
  bodyParts.push(`// ---- ${src.path}\n${src.esm ? stripEsmModuleSyntax(text) : text.replace(/\n$/, '')}`);
}
const body = bodyParts.join('\n\n');
const i18nIndexSource = await readFile(join(root, 'src', 'i18n', 'index.js'), 'utf8');
const iconDarkDataUrl = `data:image/png;base64,${(await readFile(join(root, 'assets', 'tab-icon-dark.png'))).toString('base64')}`;
const iconLightDataUrl = `data:image/png;base64,${(await readFile(join(root, 'assets', 'tab-icon-light.png'))).toString('base64')}`;

function stripEsmModuleSyntax(source) {
  return source
    .replace(/^\s*import\s+[^;]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?=(?:const|let|var|function|async\s+function|class)\b)/gm, '')
    .trim();
}

function indentBlock(text, spaces = 6) {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => (line ? `${pad}${line}` : ''))
    .join('\n');
}

const i18nHelperBlock = [
  '    const SLATE_I18N = (() => {',
  `      const zh = ${JSON.stringify(zh)};`,
  `      const en = ${JSON.stringify(en)};`,
  indentBlock(stripEsmModuleSyntax(i18nIndexSource), 6),
  '      return { zh, en, DICTIONARIES, normalizeLocale, detectLocale, createTranslator };',
  '    })();',
].join('\n');

// ---- M4: Composer Dock, settings page and S1 glyph (SPEC §4.8–§4.10) ----
// One closure after src/client.js: it uses the bundle's React / h / SLATE_I18N and
// exposes SLATE_M4 = { SlateGlyph, mountSlateDock, mountSlateSettings } to apply().
const m4Css = await readFile(join(root, 'src', 'dock.css'), 'utf8');
const m4Parts = await Promise.all(
  ['settings.js', 'dock-model.js', 'dock.js', 'settings-page.js'].map((file) => readFile(join(root, 'src', file), 'utf8'))
);
const m4Block = [
  '    const SLATE_M4 = (() => {',
  `      const DOCK_CSS = ${JSON.stringify(m4Css)};`,
  ...m4Parts.map((part) => indentBlock(stripEsmModuleSyntax(part), 6)),
  '      return { SlateGlyph, mountSlateDock, mountSlateSettings };',
  '    })();',
].join('\n');

const artifact = [
  'window.__ModuleLoader__.load({',
  `  id: ${JSON.stringify(pkg.name)},`,
  '  factory: (require) => {',
  '    var module = { exports: {} };',
  '    var exports = module.exports;',
  `    const STYLE_CSS = ${JSON.stringify(css)};`,
  `    const ICON_DARK_DATA_URL = ${JSON.stringify(iconDarkDataUrl)};`,
  `    const ICON_LIGHT_DATA_URL = ${JSON.stringify(iconLightDataUrl)};`,
  i18nHelperBlock,
  body.replace(/\n$/, ''),
  m4Block,
  '    return module.exports;',
  '  }',
  '});',
  '',
].join('\n');

await mkdir(join(root, 'lib'), { recursive: true });
await writeFile(join(root, 'lib', 'client.js'), artifact, 'utf8');
console.log(`[dsh-slate build] wrote lib/client.js (${artifact.length} bytes)`);
