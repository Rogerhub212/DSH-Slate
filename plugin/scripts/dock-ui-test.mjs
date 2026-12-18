// M4 live check on an isolated DSH (SPEC §4.8–§4.10, AC-17 / AC-18 runtime parts,
// X10 / X11 runtime halves). 0 Token: the only model is a dummy provider at
// 127.0.0.1:1, used once to create a session so a composer (and its dock) exists.
//
// - New temporary DSH_HOME under .test-runtime/ with a `web` profile; the plugin is
//   installed from `npm pack` plus @deepseek-ai/schemastery (as in a real profile).
// - Hot settings: Save on the settings page must reach the Host's snapshot settings
//   within 1 s, without a restart.
// - Dock scenarios use the fixture snapshot through a stand-in EventSource for
//   `api/dsh-slate/events` only; everything else is the real Host.
// - Screenshots (Mem0 / Strata stand-ins beside the Slate dock) go to M4_SHOTS_DIR.
// - A stand-in `dsh-mem0` package (no services, like Mem0 0.5.0) is installed next to Slate,
//   so the settings page's "Works with" card is checked against the real Host loader:
//   Mem0 installed without mem0Context, Strata not installed (user 2026-12-01).
//   INTEROP_SHOTS_DIR (optional) keeps the four family cases as screenshots.
// - Cleanup: stops the server, deletes the runtime, and checks that
//   ~/.dsh/profiles/{desktop,web}/package.json are unchanged (SHA-256).
//
// Usage: node scripts/dock-ui-test.mjs   (KEEP_RUNTIME=1 keeps the temp folder)
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright } from './playwright-entry.mjs';
import { seedLegacy } from './legacy-fixture.mjs';

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(PLUGIN_ROOT, '..');
const DSH_BIN = '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh';
const SHOTS_DIR = process.env.M4_SHOTS_DIR || join(REPO_ROOT, 'test-results', 'm4-shots');
const RUN_DIR = join(REPO_ROOT, '.test-runtime', `m4-dock-${Date.now().toString(36)}`);
const DSH_HOME = join(RUN_DIR, 'dsh-home');
const PROFILE_DIR = join(DSH_HOME, 'profiles', 'web');
const fixture = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'test', 'fixtures', 'snapshot-v3.json'), 'utf8'));
const results = [];
const note = (label, detail = '') => {
  results.push(`${label}${detail ? ` — ${detail}` : ''}`);
  console.log(`[m4-live] ✔ ${label}${detail ? ` — ${detail}` : ''}`);
};

const chromiumPath = [
  join(homedir(), 'Library', 'Caches', 'ms-playwright', 'chromium_headless_shell-1234', 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => existsSync(p));

function hashRealProfiles() {
  return ['desktop', 'web'].map((name) => {
    const file = join(homedir(), '.dsh', 'profiles', name, 'package.json');
    return [name, existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : 'missing'];
  });
}

const PATCH = `- id: ui-settings-general
  name: "@deepseek-ai/dsh-client-ui-settings-general"
  config:
    welcomeNoticeVersion: "2026-09-28.1"
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      local-dummy:
        displayName: Local Dummy
        apiKeyEnv: DSH_DUMMY_KEY
        api: openai-completions
        baseURL: http://127.0.0.1:1/v1
        models:
          - id: dummy-model
            name: Dummy Model
            contextWindow: 128000
            maxTokens: 4096
            input: [text]
- id: agent-default-model
  config:
    provider: local-dummy
    model: "dummy-model"
`;

function startServer() {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(DSH_BIN, ['--profile', 'web', '--host', '127.0.0.1', '--port', '0', '--no-open'], {
      cwd: RUN_DIR,
      env: { ...process.env, DSH_HOME, DSH_DUMMY_KEY: 'dummy-unused' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const timer = setTimeout(() => rejectPromise(new Error(`server start timeout\n${output}`)), 60_000);
    const onData = (chunk) => {
      output += chunk.toString();
      const m = output.match(/dsh web:\s*(http:\/\/127\.0\.0\.1:\d+\S*)/);
      if (m) {
        clearTimeout(timer);
        setTimeout(() => resolvePromise({ child, url: m[1], output: () => output }), 500);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', (code) => rejectPromise(new Error(`server exited (${code})\n${output}`)));
  });
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return Promise.resolve();
  return new Promise((done) => {
    const t = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      done();
    }, 5000);
    child.once('exit', () => {
      clearTimeout(t);
      done();
    });
    try { child.kill('SIGTERM'); } catch {}
  });
}

// Stand-in EventSource for the Slate stream only (window.__slateEmit / __slateFail).
const FAKE_SSE = `(() => {
  const Orig = window.EventSource;
  class FakeES extends EventTarget {
    constructor(url) {
      super();
      this.url = url; this.readyState = 0; window.__slateES = this;
      setTimeout(() => { this.readyState = 1; this.dispatchEvent(new Event('open')); if (window.__slatePending) this.emit(window.__slatePending); }, 0);
    }
    emit(snap) { if (this.readyState === 1) this.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(snap) })); }
    fail() { this.readyState = 2; this.dispatchEvent(new Event('error')); }
    close() { this.readyState = 2; }
  }
  const Wrapped = function (url, opts) { return String(url).includes('api/dsh-slate/events') ? new FakeES(url) : new Orig(url, opts); };
  Wrapped.prototype = Orig.prototype; Wrapped.CONNECTING = 0; Wrapped.OPEN = 1; Wrapped.CLOSED = 2;
  window.EventSource = Wrapped;
  window.__slateEmit = (snap) => { window.__slatePending = snap; window.__slateES && window.__slateES.emit(snap); };
  window.__slateFail = () => window.__slateES && window.__slateES.fail();
})();`;

// Mem0 / Strata stand-ins: same chip rules as their docks (.mem0-dock / .strata-dock), static glyphs.
const MOCK_CSS = `.m4-mock{display:inline-flex;align-items:center;gap:5px;border:0;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:1.5;padding:0 2px;white-space:nowrap;max-width:100%}
.m4-mock svg{width:18px;height:18px;flex:none;color:var(--dsw-alias-label-primary)}`;
const MEM0_GLYPH = '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><circle cx="16" cy="16" r="9" opacity=".25"/><circle cx="16" cy="16" r="5.5" opacity=".6"/><circle cx="16" cy="16" r="2.4"/></svg>';
const STRATA_GLYPH = '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><ellipse cx="16" cy="8.6" rx="10.6" ry="2.9" opacity=".3"/><ellipse cx="16" cy="13.7" rx="7.8" ry="2.2" opacity=".55"/><ellipse cx="16" cy="17.9" rx="5.1" ry="1.5" opacity=".8"/><ellipse cx="16" cy="21.1" rx="2.7" ry=".9"/><circle cx="16" cy="24.8" r="1.45"/></svg>';

let revision = 5000;
const snapshotWith = (mutate = (s) => s, settings = {}) => {
  const base = JSON.parse(JSON.stringify(fixture));
  base.revision = ++revision;
  base.reconciledAt = new Date().toISOString();
  base.settings = { ...base.settings, ...settings };
  return mutate(base);
};
const setSession = (snap, id, patch) => {
  const s = snap.sessions.find((x) => x.id === id);
  Object.assign(s, patch);
  return snap;
};
// M10 (§4.8.2): red wins over ice blue, so flash checks use a snapshot with nothing red.
const noRed = (snap) => setSession(setSession(snap, 'ses_fx01error', { state: 'idle' }), 'ses_fx04failing', { state: 'idle' });

async function main() {
  const before = hashRealProfiles();
  await mkdir(RUN_DIR, { recursive: true });
  await mkdir(SHOTS_DIR, { recursive: true });
  let server;
  let browser;
  try {
    // ---- install (tarball + schemastery, like a real profile) ----
    execFileSync(process.execPath, [join(PLUGIN_ROOT, 'scripts', 'build.mjs')], { stdio: 'ignore' });
    const packOut = execFileSync('npm', ['pack', '--pack-destination', RUN_DIR, '--json'], { cwd: PLUGIN_ROOT, encoding: 'utf8' });
    const tarball = join(RUN_DIR, packOut.match(/"filename":\s*"([^"]+)"/)[1]);
    const mem0Tarball = await packMem0StandIn();
    execFileSync(DSH_BIN, ['plugin', '--profile', 'web', 'add', tarball, mem0Tarball, '@deepseek-ai/schemastery@^3.18.5'], { env: { ...process.env, DSH_HOME }, stdio: 'ignore' });
    const patchPath = join(PROFILE_DIR, 'cordis.patch.yml');
    await writeFile(patchPath, PATCH, 'utf8');
    server = await startServer();
    assert.equal(/did not activate|JsonSchemaError/i.test(server.output()), false, `activation warnings:\n${server.output()}`);
    note('isolated DSH started', `DSH 0.2.2-rc.5 web profile, ${server.url.replace(/\?.*$/, '')}`);

    const { chromium } = await loadPlaywright();
    browser = await chromium.launch({
      headless: true,
      args: ['--use-mock-keychain', '--password-store=basic'],
      ...(chromiumPath ? { executablePath: chromiumPath } : {}),
    });
    const consoleErrors = [];
    const newPage = async ({ colorScheme = 'light', locale = 'en', fakeSse = false, reducedMotion = 'no-preference', width = 1400, height = 900, deviceScaleFactor = 1, initScript = null } = {}) => {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion, deviceScaleFactor });
      if (initScript) await context.addInitScript(initScript);
      if (locale === 'zh') await context.addInitScript(() => localStorage.setItem('dsh-slate:locale', 'zh'));
      if (fakeSse) await context.addInitScript(FAKE_SSE);
      const page = await context.newPage();
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
      page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e}`));
      await page.goto(server.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      return page;
    };
    const rpc = (page, endpoint, payload = {}) =>
      page.evaluate(async ([ep, body]) => (await (await fetch('api/dsh-slate/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: ep, payload: body }) })).json()), [endpoint, payload]);
    const openSettings = async (page) => {
      await page.getByText('Plugins').first().click();
      await page.waitForTimeout(600);
      await page.getByText(/slate/i).first().click();
      const sp = page.locator('[data-slate-settings]');
      await sp.waitFor({ timeout: 15_000 });
      await sp.locator('[data-slate-dock] [role=switch]').first().waitFor();
      return sp;
    };

    // ================================================================ AC-18 + hot settings
    {
      const page = await newPage({ height: 2400 });
      const sp = await openSettings(page);
      const settings0 = (await rpc(page, 'getSnapshot')).value.settings;
      assert.equal(settings0.refreshSeconds, 60);
      assert.equal(settings0.dockDetails, false);
      // Fields and defaults (§4.9.2)
      assert.equal(await sp.locator('[role=radio]').count(), 0, 'no refresh / keep-done choices (0.3.2: internal values)');
      const toggles = await sp.locator('[role=switch]').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-checked')]));
      assert.deepEqual(toggles, [['Note as you chat', 'true'], ['Show in status bar', 'true'], ['Show details in the status bar', 'false']], 'no interop toggles without Strata / Mem0');
      // 0.3.2: card order; only 边聊边记 (with 决策模型), status bar and Works with are left.
      const cards = await sp.locator('.slate-card-title').allInnerTexts();
      assert.deepEqual(cards, ['Note as you chat', 'Status bar', 'Works with'], 'card order');
      note('AC-18 0.3.2: card order (no reminder, rule learning, board or refresh card)');
      const text = await sp.innerText();
      // Works with (user 2026-12-01): status only, read from the real Host loader.
      assert.deepEqual((await rpc(page, 'getSnapshot')).value.capabilities.family, { strata: { state: 'absent' }, mem0: { state: 'installed', detail: 'old' } }, 'Host loader: stand-in dsh-mem0 found, no Strata');
      assert.deepEqual(await familyRows(sp), [
        ['strata', 'absent', 'DSH-Strata', 'Not installed · install it to get context warnings and fold summaries in Progress Recap'],
        ['mem0', 'installed', 'DSH-Mem0', 'Installed · project memory can go to global memory once Mem0 is updated'],
      ], 'interop: family rows from the live Host');
      assert.equal(await sp.locator('[data-slate-interop] [role=switch]').count(), 0, 'interop: no switches');
      assert.ok(!/not detected/i.test(text), 'interop: never "not detected"');
      note('Works with (user 2026-12-01): live Host loader tells Mem0 installed (stand-in, no mem0Context) from Strata not installed; status rows, no switches');
      assert.ok(text.includes('On: the status bar always shows the full details. Off: it shows a short status, and a new notice stays for 8 seconds before moving into the hover card. Display only. Applies immediately.'));
      assert.equal(await sp.locator('.slate-savebar, [data-slate-save]').count(), 0, 'no save bar without changes');
      // X11 runtime: header is two lines of text, no hero / gradient / icon / key names / version / width
      const x11 = await sp.evaluate((root) => {
        const header = root.firstElementChild;
        const all = [root, ...root.querySelectorAll('*')];
        return {
          headerTags: [...header.children].map((c) => c.tagName),
          headerText: header.innerText.split('\n').filter(Boolean).join('\n'),
          images: root.querySelectorAll('img,svg,picture,canvas').length,
          gradients: all.filter((el) => /gradient/.test(getComputedStyle(el).backgroundImage)).length,
          keyNames: /\b(refreshSeconds|recentDoneHours|dockEnabled|dockDetails|offerSaveToMemory|otherSessionAction|awaySummary|learnEnabled|learnFrequency|learnOnSessionEnd|learnDisableApplied|learnRunInputCap|learnRunOutputCap|learnMonthlyCap)\b/.test(root.innerText),
          version: /\b\d+\.\d+\.\d+\b/.test(root.innerText),
          width: /width|宽度|栏宽/i.test(root.innerText),
          maxWidth: getComputedStyle(root).maxWidth,
          cardRadius: getComputedStyle(root.querySelector('.slate-card')).borderTopLeftRadius,
        };
      });
      assert.deepEqual(x11.headerTags, ['H3', 'P']);
      assert.equal(x11.headerText, "Slate\nShows each session's status in the status bar. Note as you chat keeps agreements and todos as project memory and carries progress into a new chat.");
      assert.equal(x11.images, 0, 'X11: no icon in the page');
      assert.equal(x11.gradients, 0, 'X11: no gradient');
      assert.equal(x11.keyNames, false, 'X11: no internal key names');
      assert.equal(x11.version, false, 'X11: no version');
      assert.equal(x11.width, false, 'X11: no width setting');
      assert.equal(x11.maxWidth, '820px');
      assert.equal(x11.cardRadius, '12px');
      note('AC-18 fields, defaults, header and X11 runtime');

      // Hot reload: Save → Host snapshot settings within 1 s, no restart.
      const waitSettings = async (predicate, limit = 3000) => {
        const t0 = Date.now();
        while (Date.now() - t0 < limit) {
          const s = (await rpc(page, 'getSnapshot')).value.settings;
          if (predicate(s)) return Date.now() - t0;
          await page.waitForTimeout(20);
        }
        return null;
      };
      await sp.getByRole('switch', { name: 'Show details in the status bar' }).click();
      assert.equal(await sp.locator('[data-slate-save]').isDisabled(), false);
      const tSave = Date.now();
      await sp.locator('[data-slate-save]').click();
      const hotMs = await waitSettings((s) => s.dockDetails === true);
      const hotTotal = hotMs === null ? null : Date.now() - tSave;
      assert.notEqual(hotMs, null, 'saved settings never reached the Host snapshot');
      assert.ok(hotTotal <= 1000, `hot reload took ${hotTotal} ms (> 1 s)`);
      await sp.locator('[data-slate-savebar=ok]').waitFor();
      assert.equal(await sp.locator('[data-slate-savebar=ok]').innerText(), 'Saved');
      let patch = await readFile(patchPath, 'utf8');
      assert.match(patch, /dockDetails: true/);
      assert.equal(/refreshSeconds: (?!60\b)|recentDoneHours: (?!24\b)|awaySummary: false/.test(patch), false, `removed settings are never written:\n${patch}`);
      note('hot settings: Save → Host snapshot without restart', `dockDetails on in ${hotTotal} ms after the click`);

      // Back to the default value → `unset` (the key leaves the profile row).
      await sp.getByRole('switch', { name: 'Show in status bar' }).click();
      await sp.locator('[data-slate-save]').click();
      assert.notEqual(await waitSettings((s) => s.dockEnabled === false), null);
      await sp.locator('[data-slate-savebar=ok]').waitFor();
      await sp.getByRole('switch', { name: 'Show details in the status bar' }).click();
      await sp.locator('[data-slate-save]').click();
      assert.notEqual(await waitSettings((s) => s.dockDetails === false), null);
      patch = await readFile(patchPath, 'utf8');
      // The page sends `unset` (unit-tested); the Host's config editor then writes the row back
      // with effective values, so the key is either gone or at its default, never the old value.
      assert.equal(/dockDetails: true/.test(patch), false, `default value must be unset, patch:\n${patch}`);
      assert.match(patch, /dockEnabled: false/, 'other edits untouched');
      note('unset: back to the default value, other edits untouched (Host writes the row back with effective values)');

      // Restore defaults: two clicks, everything unset.
      const reset = sp.locator('[data-slate-reset]');
      await reset.click();
      assert.equal(await reset.innerText(), 'Restore all defaults?');
      await reset.click();
      assert.notEqual(await waitSettings((s) => s.dockEnabled === true), null);
      await sp.locator('.slate-ok').waitFor();
      assert.equal(await sp.locator('.slate-ok').innerText(), 'Defaults restored');
      patch = await readFile(patchPath, 'utf8');
      assert.equal(/dockDetails: true|dockEnabled: false|refreshSeconds: (?!60\b)/.test(patch), false, `restore defaults unsets every key:\n${patch}`);
      await page.waitForTimeout(600);
      note('restore defaults: confirm step, all keys unset, Host back to defaults');

      // Hot settings: a save reaches the Host snapshot within 1 s, without a restart (AC-18).
      // The snapshot carries no reminder settings (the reminder model is gone).
      // Old remind* keys are never written back.
      {
        const saveAndWait = async (label, predicate) => {
          const t0 = Date.now();
          await sp.locator('[data-slate-save]').click();
          const ms = await waitSettings(predicate);
          const total = ms === null ? null : Date.now() - t0;
          assert.notEqual(ms, null, `${label}: never reached the Host snapshot (${JSON.stringify((await rpc(page, 'getSnapshot')).value.settings)})`);
          assert.ok(total <= 1000, `${label}: took ${total} ms (> 1 s)`);
          await sp.locator('[data-slate-savebar=ok]').waitFor({ timeout: 6000 }).catch(async (err) => {
            const sb = await sp.evaluate(() => {
              const el = document.querySelector('[data-slate-savebar]');
              const switches = [...document.querySelectorAll('[data-slate-settings] [role=switch]')].map((s) => [s.getAttribute('aria-label'), s.getAttribute('aria-checked')]);
              const radios = [...document.querySelectorAll('[data-slate-settings] [role=radio][aria-checked="true"]')].map((r) => r.textContent);
              return { sb: el ? { tone: el.getAttribute('data-slate-savebar'), text: el.innerText } : null, switches, radios };
            });
            throw new Error(`${label}: state=${JSON.stringify(sb)}`, { cause: err });
          });
          await page.waitForTimeout(500);
          return total;
        };
        // Status bar switch: off → saved → the Host sees it; no reminder keys are written.
        await sp.getByRole('switch', { name: 'Show in status bar' }).click();
        const ms = await saveAndWait('status bar off', (s) => s.dockEnabled === false);
        patch = await readFile(patchPath, 'utf8');
        assert.match(patch, /dockEnabled: false/);
        assert.equal(/remind[A-Z]/.test(patch), false, `no reminder keys written:\n${patch}`);
        assert.equal('remind' in (await rpc(page, 'getSnapshot')).value.settings, false, 'snapshot carries no settings.remind');
        const reset2 = sp.locator('[data-slate-reset]');
        await reset2.click();
        await reset2.click();
        assert.notEqual(await waitSettings((s) => s.dockEnabled === true), null, 'restore defaults reaches the Host');
        patch = await readFile(patchPath, 'utf8');
        assert.equal(/dockEnabled: false|remind[A-Z]/.test(patch), false, `restore defaults unsets the keys:\n${patch}`);
        note('hot settings: status bar switch save and restore defaults reach the Host; no reminder keys', `${ms} ms after Save`);
      }

      // Screenshots of the settings page (en light here; zh light / dark below).
      await shootSettings(page, sp, join(SHOTS_DIR, 'settings-en-light.png'));
      await page.context().close();
    }
    // ================================================================ Works with: the four family cases
    {
      // Keyed by `${state}.${detail}`; a bare state string reads as its base sentence.
      const zhStrata = {
        absent: '未安装 · 安装后上下文偏满时会提醒，进度回顾里有折叠摘要', 'installed.old': '已安装 · Strata 更新后提醒上下文偏满，并显示折叠摘要', 'linked.v1': '已联动 · 上下文偏满时提醒开新对话，进度回顾里有折叠摘要',
        'linked.v2': '已联动 · 上下文偏满时提醒开新对话，进度回顾里有折叠摘要', 'installed.new': '已安装 · 这版 Slate 读不了新版 Strata，更新 Slate 后自动联动', 'installed.error': '已安装 · 暂时读不到 Strata，下次刷新再试',
      };
      const zhMem0 = {
        absent: '未安装 · 安装后可把项目记忆写入全局记忆', 'installed.old': '已安装 · Mem0 更新后可把项目记忆写入全局记忆', 'linked.v1': '已联动 · 项目记忆可写入全局记忆，决定改了会通知 Mem0 核对旧条目',
        'installed.off': '已安装 · Mem0 关着或不是按项目分区的本地存储，暂不联动', 'installed.new': '已安装 · 这版 Slate 读不了新版 Mem0，更新 Slate 后自动联动', 'installed.error': '已安装 · 暂时读不到 Mem0，下次刷新再试',
      };
      const enStrata = {
        absent: 'Not installed · install it to get context warnings and fold summaries in Progress Recap', 'installed.old': 'Installed · context warnings and fold summaries start once Strata is updated', 'linked.v1': 'Linked · warns when the context is nearly full; fold summaries show in Progress Recap',
        'linked.v2': 'Linked · warns when the context is nearly full; fold summaries show in Progress Recap', 'installed.new': "Installed · this Slate can't read the newer Strata; update Slate to link them", 'installed.error': 'Installed · Strata could not be read; it is checked again on the next refresh',
      };
      const enMem0 = {
        absent: 'Not installed · install it to send project memory to global memory', 'installed.old': 'Installed · project memory can go to global memory once Mem0 is updated', 'linked.v1': 'Linked · project memory can go to global memory; changed decisions tell Mem0 to check old entries',
        'installed.off': 'Installed · Mem0 is off or not on per-project local storage, so they are not linked', 'installed.new': "Installed · this Slate can't read the newer Mem0; update Slate to link them", 'installed.error': 'Installed · Mem0 could not be read; it is checked again on the next refresh',
      };
      const BASE = { absent: 'absent', installed: 'installed.old', linked: 'linked.v1' };
      const textKey = (f) => (typeof f === 'string' ? BASE[f] : f.state === 'absent' ? 'absent' : `${f.state}.${f.detail}`);
      const stateOf = (f) => (typeof f === 'string' ? f : f.state);
      const rowsFor = (locale, fam) => [
        ['strata', stateOf(fam.strata), 'DSH-Strata', (locale === 'zh' ? zhStrata : enStrata)[textKey(fam.strata)]],
        ['mem0', stateOf(fam.mem0), 'DSH-Mem0', (locale === 'zh' ? zhMem0 : enMem0)[textKey(fam.mem0)]],
      ];
      const dir = process.env.INTEROP_SHOTS_DIR || '';
      if (dir) await mkdir(dir, { recursive: true });
      for (const [locale, colorScheme] of [['zh', 'light'], ['en', 'light'], ['zh', 'dark'], ['en', 'dark']]) {
        const page = await newPage({ colorScheme, locale, fakeSse: true, height: 2400, deviceScaleFactor: 2 });
        const sp = await openSettings(page);
        for (const [name, { mayWrap, ...caps }] of Object.entries(FAMILY_CASES)) {
          await page.evaluate((snap) => window.__slateEmit(snap), snapshotWith((snap) => ({ ...snap, capabilities: { ...snap.capabilities, ...caps } })));
          const want = rowsFor(locale, caps.family);
          await page.waitForFunction((txt) => [...document.querySelectorAll('[data-slate-family] .slate-family-status')].map((el) => el.innerText).join('\n') === txt, want.map((r) => r[3]).join('\n'));
          assert.deepEqual(await familyRows(sp), want, `${locale} ${name}`);
          // Family spec §3: 已联动 label-primary 600; 已安装 / 未安装 label-secondary 500.
          const weights = await sp.locator('.slate-family-state').evaluateAll((els) => els.map((el) => getComputedStyle(el).fontWeight));
          assert.deepEqual(weights, want.map((r) => (r[1] === 'linked' ? '600' : '500')), `${locale} ${name}: state word weights`);
          assert.equal(await sp.locator('[data-slate-interop] [role=switch]').count(), 0, `${name}: no switches`);
          const card = await sp.locator('[data-slate-interop]').evaluate((el) => {
            const rows = [...el.querySelectorAll('[data-slate-family]')].map((r) => r.getBoundingClientRect());
            const names = [...el.querySelectorAll('.slate-family-name')].map((n) => n.getBoundingClientRect());
            const status = [...el.querySelectorAll('.slate-family-status')].map((n) => n.getBoundingClientRect().left);
            return { rows: rows.length, oneLine: rows.every((r) => r.height < 24), aligned: Math.abs(status[0] - status[1]) < 0.5, gap: status[0] - names[0].right };
          });
          assert.deepEqual([card.rows, mayWrap || card.oneLine, card.aligned], [2, true, true], `${locale} ${name}: two one-line rows, statuses aligned`);
          assert.ok(card.gap >= 8, `${locale} ${name}: name and status apart (${card.gap}px)`);
          if (dir) await shootSettings(page, sp, join(dir, `after-${name}-${locale}-${colorScheme}.png`), '[data-slate-interop]');
        }
        await page.context().close();
      }
      note('Works with: nine family cases (none / Strata installed / Strata linked / Mem0 installed without mem0Context / both linked / Strata v2 + Mem0 off / both newer / both unreadable / older string snapshot), zh + en, light + dark; statuses aligned, linked 600 / others 500, no switches', dir || '(no screenshots)');
    }

    for (const colorScheme of ['light', 'dark']) {
      const page = await newPage({ colorScheme, locale: 'zh', height: 2400 });
      const sp = await openSettings(page);
      assert.match(await sp.innerText(), /^Slate\n+在底部栏显示各会话的状态；边聊边记把约定和待办写进项目记忆，开新对话时带上进度。/);
      if (colorScheme === 'dark') assert.equal(await page.evaluate(() => document.body.hasAttribute('data-ds-dark-theme')), true, 'host dark theme');
      await shootSettings(page, sp, join(SHOTS_DIR, `settings-zh-${colorScheme}.png`));
      assert.equal(await sp.locator('[data-slate-remind]').count(), 0, 'zh: no reminder card');
      await page.context().close();
    }
    note('settings page screenshots', 'settings-{en-light,zh-light,zh-dark}.png');

    // 边聊边记 card: the switch, the 决策模型 line for each source (custom → host decision → host default
    // → none), and the rescan button that asks the Host again.
    {
      const env = (activeSource, model) => ({
        mode: activeSource === 'custom-decision' ? 'custom' : 'auto',
        activeSource,
        activeModel: model ? { provider: 'p', model, name: model } : null,
        customDecision: { configured: activeSource === 'custom-decision', baseUrl: '', model: '', hasApiKey: false, apiKeyKind: 'none' },
      });
      const cases = [
        ['custom', env('custom-decision', 'decision-mini'), '现在用：decision-mini'],
        ['host', env('host-decision', 'decision-1'), '现在用：decision-1'],
        ['default', env('host-default', 'chat-model'), '现在用：chat-model'],
        ['none', env('none', null), '现在没有可用的模型'],
      ];
      const page = await newPage({ colorScheme: 'light', locale: 'zh', fakeSse: true, height: 2400 });
      let rescans = 0;
      await page.route('**/api/dsh-slate/rpc', async (route) => {
        const body = JSON.parse(route.request().postData() || '{}');
        if (body.endpoint === 'detectDecisionModels') {
          rescans += 1;
          return route.fulfill({ json: { ok: true, value: { modelEnv: env('host-decision', 'decision-2') } } });
        }
        return route.continue();
      });
      const sp = await openSettings(page);
      const card = sp.locator('[data-slate-ledger]');
      assert.equal(await card.locator('.slate-card-title').innerText(), '边聊边记');
      assert.equal(await card.getByRole('switch', { name: '边聊边记' }).count(), 1, 'ledger: one switch');
      assert.match(await card.innerText(), /决策模型\n+边聊边记用哪个模型判断约定和待办；不填就用默认模型。/);
      for (const [kind, modelEnv, text] of cases) {
        await page.evaluate((snap) => window.__slateEmit(snap), snapshotWith((snap) => ({ ...snap, decisionModel: { modelEnv } })));
        await page.waitForFunction((want) => document.querySelector('[data-slate-decision-using]')?.dataset.slateDecisionUsing === want, kind, { timeout: 10_000 });
        assert.ok((await card.locator('[data-slate-decision-using]').innerText()).startsWith(text), `using line (${kind})`);
      }
      await card.locator('[data-slate-decision-rescan]').click();
      await page.waitForFunction(() => document.querySelector('[data-slate-decision-using]')?.textContent.includes('decision-2'), null, { timeout: 5000 });
      assert.equal(rescans, 1, 'rescan asks the Host once');
      assert.equal(await card.locator('[data-slate-decision-test]').isDisabled(), true, 'test button needs an address and a model');
      await page.unroute('**/api/dsh-slate/rpc');
      await page.context().close();
      note('边聊边记 card: switch, 决策模型 line for custom / host / default / none, rescan');
    }

    // README_SHOTS_DIR (optional): the settings page shots, zh / en × light / dark.
    if (process.env.README_SHOTS_DIR) {
      const dir = process.env.README_SHOTS_DIR;
      await mkdir(dir, { recursive: true });
      // 边聊边记 card with the 决策模型 line (zh / en × light / dark).
      for (const locale of ['zh', 'en']) {
        for (const colorScheme of ['light', 'dark']) {
          const page = await newPage({ colorScheme, locale, fakeSse: true, height: 2400, deviceScaleFactor: 2 });
          const sp = await openSettings(page);
          await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => ({
            ...s,
            decisionModel: {
              modelEnv: {
                mode: 'auto',
                activeSource: 'host-decision',
                activeModel: { provider: 'openai', model: 'decision-1', name: 'decision-1' },
                customDecision: { configured: false, baseUrl: '', model: '', hasApiKey: false, apiKeyKind: 'none' },
              },
            },
          })));
          await page.waitForFunction(() => document.querySelector('[data-slate-decision-using]')?.dataset.slateDecisionUsing === 'host', null, { timeout: 5000 });
          await page.waitForTimeout(300);
          await shootSettings(page, sp, join(dir, `settings-ledger-${locale}-${colorScheme}.png`), '[data-slate-ledger]');
          await page.context().close();
        }
      }
      // Floating save bar active state + Works with card + Restore defaults (zh / en × light / dark).
      for (const locale of ['zh', 'en']) {
        for (const colorScheme of ['light', 'dark']) {
          const page = await newPage({ colorScheme, locale, fakeSse: true, height: 1200, deviceScaleFactor: 2 });
          const sp = await openSettings(page);
          await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => ({
            ...s,
            capabilities: {
              ...s.capabilities,
              strata: true,
              strataLines: true,
              mem0Context: true,
              family: { strata: 'linked', strataDetail: 'v2', mem0: 'linked', mem0Detail: 'v1' },
            },
          })));
          await sp.locator('[data-slate-interop]').waitFor({ state: 'visible', timeout: 5000 });
          const dockSwitches = sp.locator('[data-slate-dock] button[role="switch"]');
          await dockSwitches.nth(1).click();
          const bar = sp.locator('.slate-savebar');
          await bar.waitFor({ state: 'visible', timeout: 3000 });
          await sp.evaluate((el) => {
            let s = el.parentElement;
            while (s && s !== document.scrollingElement) {
              const oy = getComputedStyle(s).overflowY;
              if ((oy === 'auto' || oy === 'scroll') && s.scrollHeight > s.clientHeight + 4) break;
              s = s.parentElement;
            }
            el.lastElementChild?.scrollIntoView({ block: 'end' });
            if (s) s.scrollTop = s.scrollHeight;
          });
          await page.waitForTimeout(300);
          const clip = await sp.evaluate((el) => {
            const dock = el.querySelector('[data-slate-dock]').getBoundingClientRect();
            const barRect = el.querySelector('.slate-savebar').getBoundingClientRect();
            const pageRect = el.getBoundingClientRect();
            const pad = 16;
            const x = Math.max(0, pageRect.left - pad);
            const y = Math.max(0, dock.top - pad);
            const right = Math.min(window.innerWidth, pageRect.right + pad);
            const bottom = Math.min(window.innerHeight, pageRect.bottom + 8, barRect.bottom + pad);
            return { x, y, width: right - x, height: bottom - y };
          });
          await page.screenshot({ path: join(dir, `settings-savebar-${locale}-${colorScheme}.png`), clip });
          await page.context().close();
        }
      }
      note('README settings shots', dir);
    }

    // ================================================================ Dock (fixture-driven)
    {
      // One real session so a composer (and its dock) exists. Dummy model: no tokens.
      const page = await newPage({ fakeSse: true });
      // §2.13 rule 3 (user 2026-12-01) on the real Host: userActedAt is null until the user acts.
      const actedAt = async () => (await rpc(page, 'getSnapshot')).value.userActedAt;
      assert.equal(await actedAt(), null, 'userActedAt: null before any user action');
      const typedAt = Date.now();
      await page.locator('[contenteditable], textarea').first().click();
      await page.keyboard.type('m4 dock check');
      await page.keyboard.press('Enter');
      const dock = page.locator('.slate-dock');
      await dock.waitFor({ timeout: 20_000 });
      const sessionTitleInList = page.getByText('m4 dock check').first();
      await sessionTitleInList.waitFor();
      let acted = null;
      for (let i = 0; i < 40 && !acted; i += 1) {
        acted = await actedAt();
        if (!acted) await page.waitForTimeout(250);
      }
      assert.ok(acted && Date.parse(acted) >= typedAt - 1000, `userActedAt set by the message the user sent (saw ${acted})`);
      // The (dummy) model keeps going on its own — retries, errors, turn end — without moving it.
      await page.waitForTimeout(4000);
      assert.equal(await actedAt(), acted, 'the model running on its own does not move userActedAt');
      note('§2.13 rule 3 on the real Host: a composer message sets userActedAt; the model running on its own does not', acted);
      const label = () => page.locator('.slate-dock-text').innerText();
      const emit = (snap) => page.evaluate((s) => window.__slateEmit(s), snap);

      // Initial fixture: short line only, no dwell, no flash (initial load).
      await emit(snapshotWith());
      await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === '1 error');
      assert.equal(await dock.getAttribute('data-dwell'), null);
      assert.equal(await page.locator('.slate-glyph.is-success').count(), 0, 'no flash on load');
      assert.equal(await page.locator('.slate-glyph.is-sweep').count(), 0, 'M10: no sweep while something is red or waiting');
      // X10 runtime
      const x10 = await page.evaluate(() => {
        const d = document.querySelector('.slate-dock');
        const cs = getComputedStyle(d);
        const text = document.querySelector('.slate-dock-text');
        return {
          border: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth],
          bg: cs.backgroundColor,
          fontSize: cs.fontSize,
          weight: Number(getComputedStyle(text).fontWeight),
          height: d.getBoundingClientRect().height,
          glyph: [document.querySelector('.slate-glyph').getBoundingClientRect().width, getComputedStyle(document.querySelector('.slate-glyph')).color, cs.color],
          sweepAnim: getComputedStyle(document.querySelector('.slate-sweep')).animationName,
        };
      });
      assert.deepEqual(x10.border, ['0px', '0px', '0px', '0px'], 'X10: no border');
      assert.equal(x10.bg, 'rgba(0, 0, 0, 0)', 'X10: no background');
      assert.equal(x10.fontSize, '11px');
      assert.ok(x10.weight < 600, 'X10: not bold');
      assert.ok(x10.height <= 20, `single line (${x10.height}px)`);
      assert.equal(x10.glyph[0], 18);
      assert.notEqual(x10.glyph[1], x10.glyph[2], 'M10: the glyph is coloured (fixture has an error: red), the text stays grey');
      assert.equal(x10.sweepAnim, 'none');
      assert.equal(/slate/i.test(await label()), false);
      note('X10 runtime: no border / background, 11px, not bold, one line, 18px glyph; no sweep while red');

      // Trigger: a running session asks for approval → full sentence for 8 s.
      const tTrig = Date.now();
      await emit(snapshotWith((s) => setSession(s, 'ses_fx06running', { state: 'approval', stateAt: new Date().toISOString(), title: '排查旧版单帧解压截断问题并补充回归测试' })));
      await page.waitForFunction(() => document.querySelector('.slate-dock')?.dataset.dwell === 'true');
      assert.equal(await label(), 'Slate · 排查旧版单帧解压截断问题并补充回… needs approval');
      await page.screenshot({ path: join(SHOTS_DIR, 'dock-dwell-en-light.png'), clip: await composerClip(page) });
      // Hover pauses dwell; old hover card is retired.
      await dock.hover();
      await page.waitForTimeout(Math.max(0, 9000 - (Date.now() - tTrig)));
      assert.equal(await dock.getAttribute('data-dwell'), 'true', 'paused while hovered');
      assert.equal(await page.locator('.slate-dock-card').count(), 0, 'retired hover card removed');
      // Leave: the remaining ~8 s continue, then the short line returns.
      await page.mouse.move(5, 5);
      await page.waitForTimeout(300);
      assert.equal(await dock.getAttribute('data-dwell'), 'true', 'remaining time continues after leaving');
      await page.waitForFunction(() => !document.querySelector('.slate-dock')?.dataset.dwell, null, { timeout: 9000 });
      assert.equal(await label(), '1 error');
      note('AC-17 dwell: full sentence, paused on hover (> 9 s), retired hover card removed, back to the short line after leaving');

      // Flash: a live running → done, fresh.
      await emit(snapshotWith((s) => noRed(setSession(setSession(s, 'ses_fx06running', { state: 'approval', stateAt: new Date(tTrig).toISOString(), title: '排查旧版单帧解压截断问题并补充回归测试' }), 'ses_fx07running', { state: 'running' }))));
      await page.waitForTimeout(150);
      await emit(snapshotWith((s) => noRed(setSession(setSession(s, 'ses_fx06running', { state: 'approval', stateAt: new Date(tTrig).toISOString(), title: '排查旧版单帧解压截断问题并补充回归测试' }), 'ses_fx07running', { state: 'done', live: true, doneAt: new Date().toISOString(), stateAt: new Date().toISOString() }))));
      await page.locator('.slate-glyph.is-success').waitFor({ timeout: 2000 });
      await page.waitForTimeout(400);
      const flashColor = await page.evaluate(() => getComputedStyle(document.querySelector('.slate-glyph.is-success')).color);
      assert.equal(flashColor, 'rgb(56, 189, 248)', 'light theme ice blue #38bdf8');
      await page.screenshot({ path: join(SHOTS_DIR, 'dock-flash-en-light.png'), clip: await composerClip(page) });
      await page.waitForFunction(() => !document.querySelector('.slate-glyph.is-success'), null, { timeout: 9500 });
      note('AC-17 flash: live running → done shows #38bdf8 on the glyph, gone after 8 s');

      // Reload: old done event does not flash or dwell.
      await page.reload({ waitUntil: 'networkidle' });
      await sessionTitleInList.click().catch(() => {});
      await page.locator('.slate-dock').waitFor({ timeout: 20_000 });
      await emit(snapshotWith((s) => noRed(setSession(s, 'ses_fx07running', { state: 'done', live: true, doneAt: new Date(Date.now() - 30_000).toISOString(), stateAt: new Date(Date.now() - 30_000).toISOString() }))));
      await page.waitForTimeout(500);
      assert.equal(await page.locator('.slate-glyph.is-success').count(), 0, 'reload does not flash');
      assert.equal(await page.locator('.slate-dock').getAttribute('data-dwell'), null);
      note('AC-17 reload: old done event neither flashes nor dwells');

      // dockDetails on: always the full sentence.
      await emit(snapshotWith((s) => s, { dockDetails: true }));
      await page.waitForFunction(() => document.querySelector('.slate-dock')?.dataset.details === 'true');
      assert.equal(await page.locator('.slate-dock-text').innerText(), 'Slate · 5 sessions need you', 'five attention states in the fixture');
      note('AC-17 dockDetails on: the full sentence stays');

      // dockEnabled off: nothing rendered.
      await emit(snapshotWith((s) => s, { dockEnabled: false }));
      await page.waitForFunction(() => !document.querySelector('.slate-dock'));
      await emit(snapshotWith());
      await page.locator('.slate-dock').waitFor();

      // Clicking dock opens 4-tab overlay; Escape closes it; zero right-sidebar tab registered; M1 attention lights red dot.
      assert.equal(await page.locator('[data-sidebar-right-guide-entry="dsh-slate"]').count(), 0, 'right sidebar tab retired');
      await emit(snapshotWith((s) => {
        const clean = noRed(s);
        for (const sess of clean.sessions) {
          if (['approval', 'question', 'interrupted'].includes(sess.state)) sess.state = 'idle';
        }
        return { ...clean, m1Attention: { pendingEdits: 2, conflicts: 0, unsyncedBackfills: 0, total: 2 } };
      }));
      await page.locator('.slate-glyph.is-error').waitFor({ timeout: 3000 });
      assert.equal(await page.locator('.slate-dock-text').innerText(), '2 pending');
      await dock.click();
      await page.locator('[data-slate-overlay]').waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-slate-v3-sec]').count(), 3, 'overlay has 3 v3 ledger sections');
      await page.keyboard.press('Escape');
      await page.locator('[data-slate-overlay]').waitFor({ state: 'detached', timeout: 5000 });
      note('v3 overlay smoke: m1Attention red dot, dock click opens 3-section ledger, Escape closes, no right sidebar tab');

      // Two failed fetches → unavailable.
      await page.route('**/api/dsh-slate/rpc', (route) => route.fulfill({ status: 500, body: 'down' }));
      await page.evaluate(() => window.__slateFail());
      await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === 'Unavailable', null, { timeout: 15_000 });
      assert.equal(await page.locator('.slate-dock').getAttribute('data-state'), 'unavailable');
      await page.unroute('**/api/dsh-slate/rpc');
      note('AC-17 unavailable: two failed fetches → "Unavailable"');
      await page.context().close();
    }

    // Reduced motion: no pulse / flash animation, colours unchanged.
    {
      const page = await newPage({ fakeSse: true, reducedMotion: 'reduce' });
      await page.getByText('m4 dock check').first().click();
      await page.locator('.slate-dock').waitFor({ timeout: 20_000 });
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith());
      await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === '1 error');
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.slate-sweep')).animationName), 'none');
      await page.context().close();
      note('prefers-reduced-motion: no glyph animation');
    }

    // ================================================================ M10: colours and motion D (AC-30, AC-31, X17)
    for (const variant of [
      { colorScheme: 'light', reducedMotion: 'no-preference', tag: 'light' },
      { colorScheme: 'dark', reducedMotion: 'no-preference', tag: 'dark' },
      { colorScheme: 'light', reducedMotion: 'reduce', tag: 'reduce-light' },
      { colorScheme: 'dark', reducedMotion: 'reduce', tag: 'reduce-dark' },
    ]) {
      await dockMotionStates(newPage, variant);
    }
    note('M10 states', 'ready / running / error / cleared / waiting / done (+ red during the flash) / unavailable, in light, dark and reduced motion (both themes)');
    // README_SHOTS_DIR (optional): the six dock states, zh / en × light / dark.
    if (process.env.README_SHOTS_DIR) {
      for (const locale of ['zh', 'en']) for (const colorScheme of ['light', 'dark']) await dockReadmeStates(newPage, { colorScheme, locale, dir: process.env.README_SHOTS_DIR });
      note('README dock shots', process.env.README_SHOTS_DIR);
    }

    // Dark theme flash colour + the three docks side by side (360 / 560, light / dark, zh).
    for (const colorScheme of ['light', 'dark']) {
      const page = await newPage({ fakeSse: true, colorScheme, locale: 'zh' });
      await page.getByText('m4 dock check').first().click();
      await page.locator('.slate-dock').waitFor({ timeout: 20_000 });
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith());
      await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === '1 报错');
      if (colorScheme === 'dark') assert.equal(await page.evaluate(() => document.body.hasAttribute('data-ds-dark-theme')), true, 'host dark theme attribute');
      await page.evaluate(({ css, mem0, strata }) => {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
        const wrap = document.querySelector('.slate-dock-wrap');
        const mk = (glyph, text, cls) => {
          const el = document.createElement('span');
          el.className = `m4-mock ${cls}`;
          el.innerHTML = `${glyph}<span>${text}</span>`;
          return el;
        };
        wrap.before(mk(mem0, '记忆 3', 'm4-mem0'), mk(strata, '上下文 23.4%', 'm4-strata'));
      }, { css: MOCK_CSS, mem0: MEM0_GLYPH, strata: STRATA_GLYPH });
      for (const width of [360, 560]) {
        await setComposerWidth(page, width);
        const row = await page.evaluate(() => {
          const items = [...document.querySelectorAll('.m4-mem0, .m4-strata, .slate-dock-wrap')].map((el) => el.getBoundingClientRect());
          return { tops: items.map((r) => Math.round(r.top)), rights: items.map((r) => r.right), lefts: items.map((r) => r.left), heights: items.map((r) => r.height) };
        });
        assert.equal(new Set(row.tops).size, 1, `${colorScheme} ${width}px: the three docks share one row ${JSON.stringify(row)}`);
        assert.ok(row.rights[0] <= row.lefts[1] + 0.5 && row.rights[1] <= row.lefts[2] + 0.5, `${colorScheme} ${width}px: order Mem0, Strata, Slate without overlap`);
        assert.ok(row.heights.every((hgt) => hgt <= 20), 'no wrapping');
        await page.screenshot({ path: join(SHOTS_DIR, `dock-trio-${width}-${colorScheme}-zh.png`), clip: await composerClip(page) });
      }
      // Flash colour in this theme.
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => noRed(setSession(s, 'ses_fx07running', { state: 'running' }))));
      await page.waitForTimeout(150);
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => noRed(setSession(s, 'ses_fx07running', { state: 'done', live: true, doneAt: new Date().toISOString(), stateAt: new Date().toISOString() }))));
      await page.locator('.slate-glyph.is-success').waitFor({ timeout: 2000 });
      await page.waitForTimeout(400);
      const color = await page.evaluate(() => getComputedStyle(document.querySelector('.slate-glyph.is-success')).color);
      assert.equal(color, colorScheme === 'dark' ? 'rgb(125, 211, 252)' : 'rgb(56, 189, 248)');
      await page.screenshot({ path: join(SHOTS_DIR, `dock-trio-560-${colorScheme}-zh-flash.png`), clip: await composerClip(page) });
      await page.context().close();
    }
    note('three docks side by side', 'Mem0, Strata, Slate in one row at 360 / 560 px, light / dark; dark flash #7dd3fc');

    // ================================================================ 旧版记录 removed (§2.9.4, user 2026-11-30)
    // Old 0.1.x records on disk (fixture shaped like a real upgrade) no longer put anything on
    // the settings page, and the files are left as they are. LEGACY_SHOTS_DIR (optional) keeps
    // the page bottom, zh light and en dark.
    {
      const unseed = await seedLegacy(DSH_HOME, join(RUN_DIR, 'legacy-work'));
      try {
        const legacyDir = join(DSH_HOME, 'storages', 'dsh-slate', 'projects');
        const hashes = async () => Promise.all((await readdir(legacyDir)).sort().map(async (f) => [f, createHash('sha256').update(await readFile(join(legacyDir, f))).digest('hex')]));
        const before = await hashes();
        assert.equal(before.length, 7, 'seven old files on disk');
        const dir = process.env.LEGACY_SHOTS_DIR || SHOTS_DIR;
        await mkdir(dir, { recursive: true });
        for (const [locale, colorScheme] of [['zh', 'light'], ['en', 'dark']]) {
          const zh = locale === 'zh';
          const page = await newPage({ colorScheme, locale, height: 2400, deviceScaleFactor: 2 });
          const sp = await openSettings(page);
          await page.waitForTimeout(800);
          assert.deepEqual((await sp.locator('.slate-card-title').allInnerTexts()).at(-1), zh ? '联动' : 'Works with', 'last card is Works with');
          assert.equal(await sp.locator('[data-slate-legacy]').count(), 0, 'no 旧版记录 card');
          assert.equal(/旧版记录|Earlier records|复制为 Markdown|Copy as Markdown/.test(await sp.innerText()), false, 'no legacy text anywhere');
          for (const endpoint of ['listLegacy', 'exportLegacy']) assert.equal((await rpc(page, endpoint, {})).error?.code, 'slate/unknown-endpoint', endpoint);
          await shootSettings(page, sp, join(dir, `settings-no-legacy-${locale}-${colorScheme}.png`));
          await page.context().close();
        }
        assert.deepEqual(await hashes(), before, 'old files untouched');
      } finally {
        await unseed();
      }
      note('旧版记录 removed (2026-11-30): with 7 old files on disk the settings page shows no card, legacy endpoints are unknown, files unchanged', process.env.LEGACY_SHOTS_DIR || SHOTS_DIR);
    }

    assert.deepEqual(consoleErrors.filter((m) => /slate/i.test(m)), [], `Slate console errors:\n${consoleErrors.join('\n')}`);
    note('browser console: no Slate errors', `${consoleErrors.length} host errors total (dummy model retries)`);
  } finally {
    await browser?.close().catch(() => {});
    await stopServer(server?.child);
    if (!process.env.KEEP_RUNTIME) await rm(RUN_DIR, { recursive: true, force: true });
    const after = hashRealProfiles();
    assert.deepEqual(after, before, '~/.dsh/profiles/{desktop,web}/package.json changed');
    console.log(`[m4-live] cleanup: runtime ${process.env.KEEP_RUNTIME ? 'kept' : 'deleted'}; ~/.dsh profile hashes unchanged: ${after.map(([n, h]) => `${n} ${h.slice(0, 8)}…`).join(', ')}`);
  }
  await writeFile(join(SHOTS_DIR, 'RESULTS.md'), `# M4 live check (${new Date().toISOString()})\n\n${results.map((r) => `- ${r}`).join('\n')}\n`, 'utf8');
  console.log(`[m4-live] PASSED (${results.length} checks). Screenshots: ${SHOTS_DIR}`);
}


// ---------------------------------------------------------------- M10 helpers
const M10_INIT = `(() => {
  window.__slateRaf = 0;
  const orig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { if (String(cb).includes('dockMotionFrame')) window.__slateRaf += 1; return orig(cb); };
  window.__slateMotions = [];
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.target.classList && m.target.classList.contains('slate-glyph')) window.__slateMotions.push([m.target.getAttribute('data-motion'), performance.now()]);
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-motion'] });
})();`;

let synthRevision = 90_000;
/** Plain titles: the state crops double as README screenshots. */
const M10_TITLES = { a: 'Fix login', b: 'Refactor cart', c: 'Update docs', d: 'Add search', e: 'Clean up tests' };
const M10_TITLES_ZH = { a: '修复登录', b: '重构购物车', c: '更新文档', d: '加搜索', e: '清理测试' };

/** A snapshot of synthetic sessions (all "other" sessions for the composer under test). */
function synth(list, settings = {}, titles = M10_TITLES) {
  const base = JSON.parse(JSON.stringify(fixture));
  const old = new Date(Date.now() - 3_600_000).toISOString();
  return {
    ...base,
    revision: ++synthRevision,
    reconciledAt: new Date().toISOString(),
    settings: { ...base.settings, ...settings },
    sessions: list.map(([id, state, extra = {}]) => {
      const at = extra.fresh ? new Date().toISOString() : old;
      const { fresh, ...rest } = extra;
      return { id: `ses_m10${id}`, projectId: base.projects[0].projectId, title: titles[id] || `Session ${id}`, state, stateAt: at, lastActivityAt: at, live: true, doneAt: state === 'done' ? at : null, ratio: null, ...rest };
    }),
  };
}

async function dockMotionStates(newPage, { colorScheme, reducedMotion, tag }) {
  const reduce = reducedMotion === 'reduce';
  const page = await newPage({ fakeSse: true, colorScheme, reducedMotion, deviceScaleFactor: 4, initScript: M10_INIT });
  page.on('pageerror', (e) => console.log(`[m10 ${tag}] pageerror: ${e.stack || e}`));
  page.on('console', (m) => { if (m.type() === 'error' && /slate/i.test(m.text())) console.log(`[m10 ${tag}] console: ${m.text()}`); });
  await page.getByText('m4 dock check').first().click();
  await page.locator('.slate-dock').waitFor({ timeout: 20_000 });
  const emit = (snap) => page.evaluate((s) => window.__slateEmit(s), snap);
  // New notices show the full sentence for 8 s first, so wait on the short line's kind (data-state).
  const SHORT_KIND = { Ready: 'ready', '2 running': 'running', '1 running': 'running', '1 error': 'error', '1 to approve': 'approval', Unavailable: 'unavailable' };
  const text = (value) =>
    page.waitForFunction((v) => document.querySelector('.slate-dock')?.dataset.state === v, SHORT_KIND[value], { timeout: value === 'Unavailable' ? 20_000 : 5000 }).catch(async (error) => {
      const seen = await page.evaluate(() => ({ state: document.querySelector('.slate-dock')?.dataset.state, label: document.querySelector('.slate-dock')?.getAttribute('aria-label'), text: document.querySelector('.slate-dock-text')?.textContent }));
      throw new Error(`${tag}: expected ${value}, dock shows ${JSON.stringify(seen)}`, { cause: error });
    });
  const textSettled = async (value) => {
    await text(value);
    await page.waitForTimeout(350); // colour transition .25 s
  };
  const ref = await page.evaluate(() => {
    const probe = document.createElement('span');
    document.body.appendChild(probe);
    const read = (v) => {
      probe.style.color = `var(${v})`;
      return getComputedStyle(probe).color;
    };
    const out = { fg: read('--dsw-alias-label-primary'), red: read('--dsw-alias-state-error-primary'), grey: read('--dsw-alias-label-tertiary'), secondary: read('--dsw-alias-label-secondary'), warn: read('--dsw-alias-state-warn-primary') };
    probe.remove();
    return out;
  });
  const ice = colorScheme === 'dark' ? 'rgb(125, 211, 252)' : 'rgb(56, 189, 248)';
  const look = () =>
    page.evaluate(() => {
      const g = document.querySelector('.slate-dock .slate-glyph');
      const cs = getComputedStyle(g);
      const node = g.querySelector('.slate-pulse');
      const t2 = g.querySelector('.slate-t2');
      const sweep = g.querySelector('.slate-sweep');
      const colours = [];
      for (const el of document.querySelectorAll('.slate-dock, .slate-dock *')) {
        if (el.closest('defs')) continue;
        const s = getComputedStyle(el);
        colours.push(s.color);
        if (el instanceof SVGElement) for (const v of [s.fill, s.stroke]) if (v && v !== 'none') colours.push(v);
      }
      return {
        cls: g.getAttribute('class'),
        color: cs.color,
        filter: cs.filter,
        opacity: cs.opacity,
        motion: g.getAttribute('data-motion'),
        mask: g.querySelector('.slate-tracks').getAttribute('mask'),
        nodeFill: getComputedStyle(node).fill,
        nodeStroke: getComputedStyle(node).stroke,
        nodeStrokeWidth: getComputedStyle(node).strokeWidth,
        nodeR: Number(node.getAttribute('r')),
        nodeOpacity: Number(node.getAttribute('opacity')),
        t2w: Number(t2.getAttribute('width')),
        t2Opacity: getComputedStyle(t2).opacity,
        sweepAnim: getComputedStyle(sweep).animationName,
        sweepDur: getComputedStyle(sweep).animationDuration,
        colours: [...new Set(colours)],
      };
    });
  const x17 = (state, l) => {
    const allowed = new Set([ref.fg, ref.red, ref.grey, ref.secondary, ice, 'rgba(0, 0, 0, 0)']);
    assert.ok([ref.fg, ref.red, ref.grey, ice].includes(l.color), `X17 ${tag} ${state}: glyph colour ${l.color}`);
    for (const c of l.colours) {
      assert.notEqual(c, ref.warn, `X17 ${tag} ${state}: yellow in the dock`);
      assert.ok(allowed.has(c), `X17 ${tag} ${state}: colour ${c} outside the family (${JSON.stringify(ref)})`);
    }
  };
  const motions = () => page.evaluate(() => window.__slateMotions.splice(0));
  /** Wait for event `kind` to finish; return its measured duration (ms) from the data-motion log. */
  const played = async (kind, limit = 4000) => {
    const t0 = Date.now();
    let log = [];
    while (Date.now() - t0 < limit) {
      log = log.concat(await motions());
      const start = log.findIndex(([k]) => k === kind);
      const end = start >= 0 ? log.findIndex(([k], i) => i > start && k === null) : -1;
      if (end > 0) return log[end][1] - log[start][1];
      await page.waitForTimeout(40);
    }
    throw new Error(`${tag}: motion ${kind} did not play; log ${JSON.stringify(log)}`);
  };
  const expectMotion = async (kind, ms) => {
    if (reduce) {
      await page.waitForTimeout(ms + 300);
      assert.deepEqual(await motions(), [], `${tag}: no ${kind} under reduced motion`);
      return null;
    }
    const took = await played(kind);
    assert.ok(took >= ms - 20 && took <= ms + 150, `${tag}: ${kind} took ${Math.round(took)} ms (spec ${ms})`);
    return took;
  };
  const shot = async (name) => {
    const box = await page.locator('.slate-dock').boundingBox();
    await page.screenshot({ path: join(SHOTS_DIR, 'm10', `${tag}-${name}.png`), clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 } });
  };
  await mkdir(join(SHOTS_DIR, 'm10'), { recursive: true });
  const timings = {};

  // Ready (first snapshot: records only, never animates).
  await emit(synth([['a', 'idle'], ['b', 'done']]));
  await textSettled('Ready');
  assert.deepEqual(await motions(), [], `${tag}: nothing plays on first load`);
  let l = await look();
  assert.equal(l.color, ref.fg, `${tag}: ready rests in the foreground colour`);
  x17('ready', l);
  await shot('1-ready');

  // Running: sweep (CSS only), 3.4 s; idle frame loop count stays 0.
  await emit(synth([['a', 'running'], ['b', 'running']]));
  await textSettled('2 running');
  l = await look();
  assert.equal(l.color, ref.fg);
  if (reduce) {
    assert.equal(l.sweepAnim, 'none');
    assert.equal(l.t2Opacity, '0.72');
  } else {
    assert.match(l.cls, /is-sweep/);
    assert.equal(l.sweepAnim, 'slate-sweep');
    assert.equal(l.sweepDur, '3.4s');
    assert.equal(l.t2Opacity, '0.5');
  }
  await page.evaluate(() => { window.__slateRaf = 0; });
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__slateRaf), 0, `${tag}: running / idle uses 0 animation frames`);
  x17('running', l);
  await shot('2-running');

  // New error: bump 540 ms, red, sweep stops.
  await emit(synth([['a', 'error', { fresh: true }], ['b', 'running']]));
  await text('1 error');
  timings.bump = await expectMotion('bump', 540);
  l = await look();
  assert.equal(l.color, ref.red, `${tag}: error is red`);
  assert.equal(l.sweepAnim, 'none', 'sweep stops while red');
  x17('error', l);
  await shot('3-error');

  // Cleared: three lanes, ~600 ms; the resting look changed (red → foreground) so the node pops.
  await emit(synth([['a', 'running', { fresh: true }], ['b', 'running']]));
  await text('2 running');
  timings.clear = await expectMotion('clear', 600);
  l = await look();
  assert.equal(l.color, ref.fg);
  x17('cleared', l);

  // Waiting for you: raise 1.5 s with a solid node, then a hollow node; colour unchanged; no sweep.
  await emit(synth([['a', 'approval', { fresh: true }], ['b', 'running']]));
  await text('1 to approve');
  // The error notice from before no longer holds (a moved on): the approval gets its 8 s.
  await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === 'Slate · Fix login needs approval', null, { timeout: 2000 });
  if (!reduce) {
    await page.waitForFunction(() => document.querySelector('.slate-dock .slate-glyph')?.dataset.motion === 'raise');
    await page.waitForTimeout(600);
    const mid = await look();
    assert.notEqual(mid.nodeFill, 'none', 'the node stays solid while it is raised');
    await shot('4-waiting-raised');
  }
  timings.raise = await expectMotion('raise', 1500);
  l = await look();
  assert.equal(l.color, ref.fg, `${tag}: waiting does not change colour`);
  assert.equal(l.nodeFill, 'none', `${tag}: hollow node after the raise`);
  assert.equal(l.nodeStrokeWidth, '1.5px');
  assert.equal(l.sweepAnim, 'none', 'sweep stops while waiting');
  assert.doesNotMatch(l.cls, /is-success/, 'a waiting change never flashes');
  x17('waiting', l);
  await shot('5-waiting');

  // All waiting cleared: solid again.
  await emit(synth([['a', 'running', { fresh: true }], ['b', 'running']]));
  await text('2 running');
  await expectMotion('clear', 600);
  l = await look();
  assert.notEqual(l.nodeFill, 'none', 'solid node once nothing waits');

  // Done: extend 620 ms, ice blue with the glow until flashUntil (8 s).
  const tDone = Date.now();
  await emit(synth([['a', 'done', { fresh: true }], ['b', 'running']]));
  await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === 'Slate · Fix login is done', null, { timeout: 2000 });
  timings.extend = await expectMotion('extend', 620);
  l = await look();
  assert.equal(l.color, ice, `${tag}: done is ice blue`);
  assert.match(l.filter, /drop-shadow/, 'glow');
  if (reduce) assert.deepEqual([l.t2w, l.nodeR, l.nodeOpacity], [14, 2.4, 1], 'reduced motion: colour only, S1 shape kept');
  else assert.deepEqual([l.t2w, l.nodeR, l.nodeOpacity], [21.9, 1.6, 0], 'merged shape while blue');
  x17('done', l);
  await shot('7-done');
  // Red during the flash wins at once; the flash is not ended: blue returns when red clears in time.
  await emit(synth([['a', 'done', { fresh: true }], ['b', 'error', { fresh: true }]]));
  await text('1 error');
  await expectMotion('bump', 540);
  l = await look();
  assert.equal(l.color, ref.red, `${tag}: red wins over ice blue`);
  await shot('8-done-then-error');
  await emit(synth([['a', 'done'], ['b', 'running', { fresh: true }]]));
  await text('1 running');
  await page.waitForTimeout(reduce ? 200 : 700);
  l = await look();
  assert.equal(l.color, ice, `${tag}: back to ice blue inside the 8 s`);
  assert.ok(Date.now() - tDone < 8000, 'checked inside the flash');
  // Flash ends at flashUntil → retract 520 ms, back to the foreground.
  if (!reduce) {
    timings.retract = await played('retract', 9000);
    assert.ok(timings.retract >= 500 && timings.retract <= 670, `${tag}: retract took ${Math.round(timings.retract)} ms`);
  } else {
    await page.waitForFunction(() => !document.querySelector('.slate-dock .slate-glyph.is-success'), null, { timeout: 9000 });
  }
  const flashMs = Date.now() - tDone;
  assert.ok(flashMs >= 7800 && flashMs <= 9500, `${tag}: flash lasted ${flashMs} ms`);
  l = await look();
  assert.equal(l.color, ref.fg);
  assert.deepEqual([l.t2w, l.nodeR, l.nodeOpacity], [14, 2.4, 1]);
  assert.equal(reduce ? await page.evaluate(() => window.__slateRaf) : 0, 0, `${tag}: no animation frames under reduced motion`);

  // Unavailable: dashed lanes (mask), light grey, opacity .55 — a static shape, kept under reduced motion.
  await page.route('**/api/dsh-slate/rpc', (route) => route.fulfill({ status: 500, body: 'down' }));
  await page.evaluate(() => window.__slateFail());
  await textSettled('Unavailable');
  l = await look();
  assert.match(l.mask || '', /^url\(#slate-dash-mask-\d+\)$/, `${tag}: dashed lanes`);
  assert.equal(l.color, ref.grey);
  assert.equal(l.opacity, '0.55');
  x17('unavailable', l);
  await shot('9-unavailable');
  await page.unroute('**/api/dsh-slate/rpc');
  await page.context().close();
  note(`AC-30 / AC-31 / X17 ${tag}`, reduce ? 'no animations, colours and static shapes only, 0 frames' : `bump ${Math.round(timings.bump)} · clear ${Math.round(timings.clear)} · raise ${Math.round(timings.raise)} · extend ${Math.round(timings.extend)} · retract ${Math.round(timings.retract)} ms; idle 0 frames`);
}

/** README dock shots: the six resting states in one language and theme, as dock-<locale>-<theme>-<state>.png. */
const README_DOCK_TEXT = {
  en: { ready: 'Ready', running: '2 running', error: 'Slate · Fix login hit an error', approval: 'Slate · Fix login needs approval', done: 'Slate · Fix login is done', unavailable: 'Unavailable' },
  zh: { ready: '待命', running: '2 运行', error: 'Slate · 修复登录 报错了', approval: 'Slate · 修复登录 等你审批', done: 'Slate · 修复登录 已完成', unavailable: '状态不可用' },
};
async function dockReadmeStates(newPage, { colorScheme, locale, dir }) {
  const titles = locale === 'zh' ? M10_TITLES_ZH : M10_TITLES;
  const want = README_DOCK_TEXT[locale];
  const page = await newPage({ fakeSse: true, colorScheme, locale, deviceScaleFactor: 4, initScript: M10_INIT });
  await page.getByText('m4 dock check').first().click();
  await page.locator('.slate-dock').waitFor({ timeout: 20_000 });
  const emit = (list) => page.evaluate((s) => window.__slateEmit(s), synth(list, {}, titles));
  /** Wait for the dock text, then for the glyph motion to finish. */
  const rest = async (value, timeout = 5000) => {
    await page.waitForFunction((v) => document.querySelector('.slate-dock-text')?.textContent === v, value, { timeout }).catch(async (error) => {
      const seen = await page.evaluate(() => document.querySelector('.slate-dock-text')?.textContent);
      throw new Error(`README dock ${locale}-${colorScheme}: expected ${JSON.stringify(value)}, dock shows ${JSON.stringify(seen)}`, { cause: error });
    });
    await page.waitForTimeout(250);
    await page.waitForFunction(() => !document.querySelector('.slate-dock .slate-glyph')?.dataset.motion, null, { timeout: 4000 });
    await page.waitForTimeout(350);
  };
  const shot = async (name) => {
    const box = await page.locator('.slate-dock').boundingBox();
    await page.screenshot({ path: join(dir, `dock-${locale}-${colorScheme}-${name}.png`), clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 } });
  };
  await emit([['a', 'idle'], ['b', 'done']]);
  await rest(want.ready);
  await shot('1-ready');
  await emit([['a', 'running'], ['b', 'running']]);
  await rest(want.running);
  await shot('2-running');
  await emit([['a', 'error', { fresh: true }], ['b', 'running']]);
  await rest(want.error);
  await shot('3-error');
  await emit([['a', 'running', { fresh: true }], ['b', 'running']]);
  await page.waitForFunction(() => document.querySelector('.slate-dock')?.dataset.state === 'running');
  await emit([['a', 'approval', { fresh: true }], ['b', 'running']]);
  await rest(want.approval);
  await shot('5-waiting');
  await emit([['a', 'running', { fresh: true }], ['b', 'running']]);
  await page.waitForFunction(() => document.querySelector('.slate-dock')?.dataset.state === 'running');
  await emit([['a', 'done', { fresh: true }], ['b', 'running']]);
  await rest(want.done);
  await shot('7-done');
  await page.route('**/api/dsh-slate/rpc', (route) => route.fulfill({ status: 500, body: 'down' }));
  await page.evaluate(() => window.__slateFail());
  await rest(want.unavailable, 20_000);
  await shot('9-unavailable');
  await page.unroute('**/api/dsh-slate/rpc');
  await page.context().close();
}

/**
 * "Works with" cases (user 2026-12-01): board flags plus `capabilities.family`. Each sibling
 * appears as not installed, installed (no contract) and linked; plus neither and both linked.
 */
const FAM = {
  absent: { state: 'absent' },
  v1: { state: 'linked', detail: 'v1' },
  v2: { state: 'linked', detail: 'v2' },
  old: { state: 'installed', detail: 'old' },
  new: { state: 'installed', detail: 'new' },
  off: { state: 'installed', detail: 'off' },
  error: { state: 'installed', detail: 'error' },
};
const FAMILY_CASES = {
  none: { strata: false, strataLines: false, mem0Context: false, family: { strata: FAM.absent, mem0: FAM.absent } },
  strataInstalled: { strata: false, strataLines: false, mem0Context: false, family: { strata: FAM.old, mem0: FAM.absent } },
  strataOnly: { strata: true, strataLines: false, mem0Context: false, family: { strata: FAM.v1, mem0: FAM.absent } },
  mem0NoContext: { strata: true, strataLines: false, mem0Context: false, family: { strata: FAM.v1, mem0: FAM.old } },
  both: { strata: true, strataLines: false, mem0Context: true, family: { strata: FAM.v1, mem0: FAM.v1 } },
  // Family spec §2.2 (2026-12-03): sentences picked by detail. Longer sentences may wrap.
  strataV2Mem0Off: { strata: true, strataLines: true, mem0Context: false, family: { strata: FAM.v2, mem0: FAM.off }, mayWrap: true },
  bothNew: { strata: false, strataLines: false, mem0Context: false, family: { strata: FAM.new, mem0: FAM.new }, mayWrap: true },
  bothError: { strata: false, strataLines: false, mem0Context: false, family: { strata: FAM.error, mem0: FAM.error }, mayWrap: true },
  // An older Host's bare state strings still read.
  legacyStrings: { strata: true, strataLines: false, mem0Context: false, family: { strata: 'linked', mem0: 'installed' } },
};

/** `[key, state, name, status text]` per family row on the settings page. */
function familyRows(sp) {
  return sp.locator('[data-slate-family]').evaluateAll((els) => els.map((el) => [el.dataset.slateFamily, el.dataset.state, el.querySelector('.slate-family-name').innerText, el.querySelector('.slate-family-status').innerText]));
}

/**
 * A stand-in for DSH-Mem0 0.5.0 as the Host sees it: package `dsh-mem0`, one profile entry,
 * no services. Packed into RUN_DIR; nothing outside the temp DSH_HOME is touched.
 */
async function packMem0StandIn() {
  const dir = join(RUN_DIR, 'mem0-stand-in');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'package.json'), JSON.stringify({
    name: 'dsh-mem0', version: '0.5.0', type: 'module', main: './index.js', keywords: ['dsh-plugin'],
    files: ['index.js', 'cordis.patch.yml'], engines: { dsh: '>=0.2.1-rc.5 <0.4.0-0' }, dsh: { bundle: { patch: './cordis.patch.yml' } },
  }, null, 2));
  await writeFile(join(dir, 'index.js'), "export const name = 'dsh-mem0';\nexport function apply() {}\n");
  await writeFile(join(dir, 'cordis.patch.yml'), '- insert:\n    - id: dsh-mem0\n      name: dsh-mem0\n');
  const out = execFileSync('npm', ['pack', '--pack-destination', RUN_DIR, '--json'], { cwd: dir, encoding: 'utf8' });
  return join(RUN_DIR, out.match(/"filename":\s*"([^"]+)"/)[1]);
}

/** Screenshot the settings section (or one card): wait for the interop card, scroll into view, clip by its box. */
async function shootSettings(page, sp, file, part = null) {
  await sp.locator('[data-slate-interop]').waitFor({ timeout: 10_000 });
  const target = part ? sp.locator(part) : sp;
  await target.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
  const box = await target.boundingBox();
  const vp = page.viewportSize();
  await page.screenshot({ path: file, clip: { x: Math.max(0, box.x - 16), y: Math.max(0, box.y - 16), width: Math.min(box.width + 32, vp.width), height: Math.min(box.height + 32, vp.height - Math.max(0, box.y - 16)) } });
}

/** Pin the composer column to `width` px. */
async function setComposerWidth(page, width) {
  await page.evaluate((w) => {
    const slot = document.querySelector('[data-slot="conversation.composer.dock"]');
    const editor = document.querySelector('[contenteditable], textarea');
    let el = slot.parentElement;
    while (el && !el.contains(editor)) el = el.parentElement;
    if (!el) return;
    el.style.width = `${w}px`;
    el.style.maxWidth = `${w}px`;
    el.style.minWidth = `${w}px`;
    el.style.marginLeft = 'auto';
    el.style.marginRight = 'auto';
  }, width);
  await page.waitForTimeout(150);
}

/** Screenshot box: the composer plus the dock row (and `above` px for an open card). */
async function composerClip(page, above = 0) {
  return page.evaluate((extra) => {
    const slot = document.querySelector('[data-slot="conversation.composer.dock"]');
    const editor = document.querySelector('[contenteditable], textarea');
    let el = slot.parentElement;
    while (el && !el.contains(editor)) el = el.parentElement;
    const r = (el || slot.parentElement).getBoundingClientRect();
    const pad = 12;
    const y = Math.max(0, r.top - pad - extra);
    return { x: Math.max(0, r.left - pad), y, width: r.width + pad * 2, height: r.bottom - y + pad };
  }, above);
}

await main();
