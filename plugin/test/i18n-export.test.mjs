import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DICTIONARIES,
  createTranslator,
  detectLocale,
  en,
  normalizeLocale,
  zh,
} from '../src/i18n/index.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function extractPlaceholders(template) {
  return [...new Set(Array.from(String(template).matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]))].sort();
}

// SPEC §4.12 X4 (dictionary part) and §4.11 term rules
const X4_BANNED = [/0\s*Token/i, /零\s*Token/i, /Token/i, /\btight\b/i, /\bcritical\b/i, /紧/, /危/, /自动状态机/, /本日省/, /已省/, /倒计时/];
const X4_TOKEN_ALLOWED_KEYS = new Set([
  'settings.refreshHint',
  'settings.wake.warn',
  'settings.learn.caps',
  'settings.learn.lastRun',
  'settings.learn.monthUsed',
  'settings.learn.hint',
  'overlay.initModal.estimatedChars',
]);
const TOOL_NAMES = /project_progress_(?:report|get)/;

test('zh and en dictionaries have 100% key and placeholder parity, natural copy and no banned words', () => {
  const zhKeys = Object.keys(zh).sort();
  const enKeys = Object.keys(en).sort();
  assert.ok(zhKeys.length > 0);
  assert.deepEqual(zhKeys, enKeys);
  assert.equal(DICTIONARIES.zh, zh);
  assert.equal(DICTIONARIES.en, en);
  for (const key of zhKeys) {
    for (const [lang, dict] of [['zh', zh], ['en', en]]) {
      assert.equal(typeof dict[key], 'string');
      assert.ok(dict[key].trim().length > 0, `${lang}['${key}'] must be non-empty`);
      for (const re of X4_BANNED) {
        if (X4_TOKEN_ALLOWED_KEYS.has(key) && String(re) === '/Token/i') continue;
        assert.equal(re.test(dict[key]), false, `X4: ${lang}['${key}'] matches ${re}`);
      }
      assert.equal(TOOL_NAMES.test(dict[key]), false);
    }
    assert.deepEqual(extractPlaceholders(zh[key]), extractPlaceholders(en[key]), `placeholder mismatch on '${key}'`);
    assert.equal(/Agent\s*估算|状态同步|总完成度|证据/i.test(zh[key]), false, `forbidden wording in zh['${key}']`);
    assert.equal(/overall\s+(?:progress|completion)|agent\s+estimate|evidence/i.test(en[key]), false, `forbidden wording in en['${key}']`);
  }
  assert.equal(zh['app.title'], '项目');
  assert.equal(en['app.title'], 'Projects');
});

test('normalizeLocale maps Chinese tags to zh, non-empty others to en, and empty/non-string to empty string', () => {
  for (const raw of ['zh', 'ZH', 'zh-CN', 'zh-TW', 'zh-HK', 'zh-Hans', 'zh-Hant', 'zh_CN', '  zh-SG  ']) {
    assert.equal(normalizeLocale(raw), 'zh', `expected '${raw}' -> 'zh'`);
  }
  for (const raw of ['en', 'EN', 'en-US', 'en-GB', 'ja', 'ja-JP', 'fr-FR', 'de']) {
    assert.equal(normalizeLocale(raw), 'en', `expected '${raw}' -> 'en'`);
  }
  for (const raw of ['', '   ', null, undefined, 42, {}]) {
    assert.equal(normalizeLocale(raw), '', `expected ${JSON.stringify(raw)} -> ''`);
  }
});

test('detectLocale strictly respects priority: storedLocale -> hostLocale -> docLang -> navLang -> zh', () => {
  assert.equal(
    detectLocale({ storedLocale: 'en', hostLocale: 'zh-CN', docLang: 'zh-CN', navLang: 'zh-CN' }),
    'en'
  );
  assert.equal(
    detectLocale({ storedLocale: 'zh-TW', hostLocale: 'en-US', docLang: 'en', navLang: 'en-US' }),
    'zh'
  );
  assert.equal(
    detectLocale({ storedLocale: '', hostLocale: 'en', docLang: 'zh-CN', navLang: 'zh-CN' }),
    'en'
  );
  assert.equal(
    detectLocale({ storedLocale: undefined, hostLocale: 'zh', docLang: 'en-US', navLang: 'en-US' }),
    'zh'
  );
  assert.equal(
    detectLocale({ storedLocale: '', hostLocale: '', docLang: 'en-US', navLang: 'zh-CN' }),
    'en'
  );
  assert.equal(
    detectLocale({ storedLocale: '', hostLocale: '', docLang: 'zh-CN', navLang: 'en-US' }),
    'zh'
  );
  assert.equal(
    detectLocale({ storedLocale: '', hostLocale: '', docLang: '', navLang: 'ja-JP' }),
    'en'
  );
  assert.equal(
    detectLocale({ storedLocale: '', hostLocale: '', docLang: '', navLang: 'zh-Hans' }),
    'zh'
  );
  assert.equal(detectLocale({}), 'zh');
  assert.equal(detectLocale(), 'zh');
});

test('createTranslator interpolates variables (including 0) and falls back safely', () => {
  const tZh = createTranslator('zh-CN');
  const tEn = createTranslator('en-US');
  assert.equal(tZh('app.title'), '项目');
  assert.equal(tEn('app.title'), 'Projects');
  assert.equal(tEn('dock.short.error.other', { n: 0 }), '0 errors');
  assert.equal(tZh('error.requestFailedHttp', { endpoint: 'getSnapshot', status: 401 }), '请求失败 (getSnapshot): HTTP 401');
  assert.equal(tEn('error.requestFailedHttp', { endpoint: 'x' }), 'Request failed (x): HTTP {status}');
  assert.equal(tEn('nonexistent.key'), 'nonexistent.key');
  assert.equal(tZh('toString'), 'toString');
  assert.equal(tEn('constructor'), 'constructor');
});

test('built lib/client.js loads the shell, keeps dsh-app:/https subpath routing and one shared snapshot feed', async () => {
  execFileSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'pipe' });
  const builtClient = await readFile(join(root, 'lib', 'client.js'), 'utf8');

  assert.ok(builtClient.includes('const SLATE_I18N ='));
  assert.equal(builtClient.includes('SLATE_EXPORT'), false, 'legacy export runs on the Host only');
  assert.equal(TOOL_NAMES.test(builtClient), false);

  let loadedModule = null;
  const fakeWindow = {
    __ModuleLoader__: {
      load(def) {
        loadedModule = def;
      },
    },
  };

  new Function('window', builtClient)(fakeWindow);
  assert.ok(loadedModule && typeof loadedModule.factory === 'function');

  const reactStub = {
    createElement: () => null,
    useCallback: (fn) => fn,
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useRef: (v) => ({ current: v }),
    useState: (v) => [v, () => {}],
  };
  const exported = loadedModule.factory((mod) => {
    if (mod === 'react') return reactStub;
    throw new Error(`Unexpected require: ${mod}`);
  });

  assert.equal(exported.name, 'dsh-slate');
  assert.equal(typeof exported.apply, 'function');
  assert.ok(Array.isArray(exported.inject));

  // Regression test: DeepSeek Harness Desktop uses Electron custom scheme `dsh-app://app/`.
  // `isLiveHttp` MUST be true for `dsh-app:`, `http:`, and `https:` (enabling SSE & Fix-in-new-session),
  // and `resolveApiUrl` MUST route `dsh-app://app/session/<id>` -> `dsh-app://app/api/dsh-slate/rpc`.
  const runOriginProbe = async (originHref, protocol) => {
    const prevLocation = globalThis.location;
    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;
    const prevFetch = globalThis.fetch;
    const capturedUrls = [];
    const registeredSlots = [];
    let capturedDockProps = null;

    globalThis.location = { protocol, href: originHref };
    globalThis.window = { location: globalThis.location };
    globalThis.document = {
      head: { appendChild: () => {} },
      createElement: () => ({ dataset: {}, textContent: '', remove: () => {} }),
      querySelector: () => null,
      baseURI: originHref,
      documentElement: { lang: 'zh-CN' },
    };
    globalThis.fetch = async (url) => {
      capturedUrls.push(String(url));
      return { ok: true, json: async () => ({ ok: true, value: { revision: 1 } }) };
    };

    const probeReactStub = {
      ...reactStub,
      Fragment: 'Fragment',
      createElement: (type, props) => {
        if (typeof type === 'function' && props?.feed && props?.api) {
          capturedDockProps = props;
        }
        return null;
      },
    };
    const probeExported = loadedModule.factory((mod) => {
      if (mod === 'react') return probeReactStub;
      throw new Error(`Unexpected require: ${mod}`);
    });

    try {
      const mockCtx = {
        effect: (fn) => {
          try { fn(); } catch {}
        },
        get: () => null,
        inject: (_deps, cb) => {
          if (typeof cb === 'function') {
            cb({
              ...mockCtx,
              locale: { getSnapshot: () => ({ active: 'zh-CN' }), subscribe: () => () => {} },
              configForms: {},
            });
          }
        },
        uiWorkspace: { openSession: () => {} },
        slots: {
          inject: (_name, cb) => cb(),
          register: (def, component) => {
            registeredSlots.push(def.name);
            if (def.name === 'conversation.composer.dock' && typeof component === 'function') {
              component({ sessionId: 'ses-probe' });
            }
          },
        },
      };
      probeExported.apply(mockCtx);
      assert.equal(registeredSlots.includes('sidebar.right.pane.tab'), false, 'retired sidebar.right.pane.tab must not register');
      assert.equal(registeredSlots.includes('sidebar.right.pane.tab.title'), false, 'retired sidebar.right.pane.tab.title must not register');
      assert.equal(registeredSlots.includes('conversation.composer.dock'), true, 'conversation.composer.dock must register');
      assert.equal(registeredSlots.includes('plugins.bundle.config'), true, 'plugins.bundle.config must register');
      assert.ok(capturedDockProps, `Expected dock props for ${originHref}`);
      await capturedDockProps.api.getOverlayState({});
      assert.equal(typeof capturedDockProps.feed?.subscribe, 'function');
      assert.equal(typeof capturedDockProps.feed?.getState, 'function');
      if (protocol !== 'file:') {
        const unsub = capturedDockProps.feed.subscribe(() => {});
        await new Promise((r) => setTimeout(r, 10));
        unsub();
      }
      return { fetchedUrl: capturedUrls[0] || '', fetchCount: capturedUrls.length };
    } finally {
      globalThis.location = prevLocation;
      globalThis.window = prevWindow;
      globalThis.document = prevDocument;
      globalThis.fetch = prevFetch;
    }
  };

  const desktopRes = await runOriginProbe('dsh-app://app/session/ses-desktop-1', 'dsh-app:');
  assert.equal(desktopRes.fetchedUrl, 'dsh-app://app/api/dsh-slate/rpc');
  assert.ok(desktopRes.fetchCount >= 1);

  const webRes = await runOriginProbe('https://proxy.example/dsh/session/ses-web-1', 'https:');
  assert.equal(webRes.fetchedUrl, 'https://proxy.example/dsh/api/dsh-slate/rpc');
  assert.ok(webRes.fetchCount >= 1);

  const fileRes = await runOriginProbe('file:///tmp/offline-preview.html', 'file:');
  assert.equal(fileRes.fetchedUrl, 'file:///tmp/api/dsh-slate/rpc');
});
