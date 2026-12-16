// M4 live check on an isolated DSH (SPEC §4.8–§4.10, AC-17 / AC-18 runtime parts,
// X10 / X11 runtime halves). 0 Token: the only model is a dummy provider at
// 127.0.0.1:1, used once to create a session so a composer (and its dock) exists.
//
// - New temporary DSH_HOME under .test-runtime/ with a `web` profile; the plugin is
//   installed from `npm pack` plus @deepseek-ai/schemastery (as in a real profile).
// - Hot settings: Save on the settings page must reach the Host's snapshot settings
//   within 1 s, without a restart (refreshSeconds is what M2's timers read).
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
      await sp.locator('.slate-segment').first().waitFor();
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
      const radios = await sp.locator('[data-slate-refresh] [role=radio]').evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute('aria-checked')]));
      assert.deepEqual(radios, [['10 s', 'false'], ['30 s', 'false'], ['60 s', 'true'], ['5 min', 'false'], ['Manual', 'false'], ['2 hours', 'false'], ['24 hours', 'true'], ['3 days', 'false']]);
      const toggles = await sp.locator('[role=switch]').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-checked')]));
      assert.deepEqual(toggles, [['Remind the model', 'false'], ['Enable rule learning', 'false'], ['Pause learned rules for now (kept)', 'false'], ['Show a summary when you come back', 'true'], ['Show in status bar', 'true'], ['Show details in the status bar', 'false']], 'no interop toggles without Strata / Mem0');
      // M10 (§4.9.2) + 0.2.x FR-38: card order, level bar, rule learning card, "when another session has a problem".
      const cards = await sp.locator('.slate-card-title').allInnerTexts();
      assert.deepEqual(cards, ['Remind the model', 'Rule learning', 'Board', 'Refresh', 'Status bar', 'Works with'], 'card order');
      const steps = await sp.locator('.slate-step').evaluateAll((els) => els.map((e) => [e.querySelector('.slate-step-name').innerText.replace(/\n+/g, ' '), e.getAttribute('aria-checked'), e.dataset.st, e.tabIndex]));
      // User 2026-12-03: Standard is the default ("Default" under it).
      assert.deepEqual(steps, [['Off', 'false', 'done', -1], ['Light', 'false', 'done', -1], ['Standard Default', 'true', 'current', 0], ['Active', 'false', 'todo', -1]]);
      assert.equal(await sp.locator('[data-slate-level-line]').innerText(), 'Standard (default): Everything in Light. Also, when the work is done, it reminds the model to tick finished items in a checklist such as PROGRESS.md; when the context is nearly full, it reminds it to write a hand-off first (needs Strata). Problems found while a session is running are reminded right away. At most 2 reminders per problem.');
      assert.equal(await sp.locator('[data-slate-wake]').count(), 0, 'no waking settings on Standard');
      const other = await sp.locator('[data-slate-remind] .slate-segments [role=radio]').evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute('aria-checked')]));
      assert.deepEqual(other, [['Board only', 'false'], ['Send to that session (default)', 'true'], ['Start a new session', 'false']]);
      const bar = await sp.evaluate((root) => {
        const cur = root.querySelector('.slate-step[data-st=current]');
        const dot = cur.querySelector('.slate-step-dot');
        const name = cur.querySelector('.slate-step-name > span:first-child').getBoundingClientRect();
        const def = cur.querySelector('.slate-step-default').getBoundingClientRect();
        const inner = cur.querySelector('.slate-step-inner');
        const steps = root.querySelector('.slate-steps');
        return {
          dot: [dot.getBoundingClientRect().width, getComputedStyle(dot).backgroundColor, getComputedStyle(dot).boxShadow],
          inner: [inner.getBoundingClientRect().width, getComputedStyle(inner).backgroundColor],
          fg: getComputedStyle(root).color,
          defBelow: def.top >= name.bottom - 1,
          pad: getComputedStyle(steps).padding,
          height: steps.querySelector('.slate-steps-inner').getBoundingClientRect().height,
          weight: getComputedStyle(cur).fontWeight,
        };
      });
      assert.equal(bar.dot[0], 20, 'dot 20px');
      assert.equal(bar.dot[1], bar.fg, 'current dot is solid label-primary');
      assert.match(bar.dot[2], /0px 0px 0px 5px/, 'soft halo, 5px');
      assert.equal(bar.inner[0], 6, 'small hollow centre 6px');
      assert.equal(bar.defBelow, true, '"Default" sits under the level name');
      assert.equal(bar.pad, '4px 28px 0px');
      assert.equal(bar.height, 58);
      assert.equal(bar.weight, '600');
      note('AC-18 M10: card order, level bar (current = solid + hollow centre + halo, Default under Standard), other-session segments');

      // 0.3.0 defaults remindEnabled to false: turn it on for level bar & custom checks.
      await sp.getByRole('switch', { name: 'Remind the model' }).click();

      // Keyboard: arrows / Home / End move between stops; only the current stop is tabbable.
      await sp.locator('.slate-step[data-st=current]').focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.querySelector('.slate-step[data-level=active]')?.dataset.st === 'current');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.level), 'active');
      assert.equal(await sp.locator('[data-slate-level-line]').innerText(), 'Active: Everything in Standard. Also, a problem found after a session has stopped wakes it up to deal with it. Retrying over and over is flagged after 2 failures. At most 3 reminders per problem.');
      // Active only (user 2026-12-03): the token warning, one sentence with three numbers, wakes per session.
      await sp.locator('[data-slate-wake]').waitFor();
      assert.equal(await sp.locator('[data-slate-wake-warn]').innerText(), '⚠ Active wakes sessions to deal with problems while you are away. They run many more turns and use noticeably more tokens.');
      assert.equal(await sp.locator('[data-slate-wake] select').count(), 0, 'no drop-down');
      assert.equal((await sp.locator('[data-slate-wake-spacing]').innerText()).replace(/\s+/g, ' ').trim(), 'After the first, wait minutes, then more minutes each time, up to hours');
      assert.deepEqual([await sp.locator('[data-slate-number=first]').inputValue(), await sp.locator('[data-slate-number=step]').inputValue(), await sp.locator('[data-slate-number=hours]').inputValue(), await sp.locator('[data-slate-number=max]').inputValue()], ['30', '30', '6', '5']);
      assert.equal((await sp.locator('[data-slate-wake-max]').innerText()).replace(/\s+/g, ' ').trim(), 'Wake the same session at most times; resets when you message it');
      await shootSettings(page, sp, join(SHOTS_DIR, 'settings-wake-en-light.png'), '[data-slate-remind]');
      // The walk: fill moves with grains; 340 + 180 × 3 ms for Active → Off is not checked to the ms here.
      const tWalk = Date.now();
      await page.keyboard.press('Home');
      const grains = await page.evaluate(async () => {
        let max = 0;
        for (let i = 0; i < 20; i += 1) {
          max = Math.max(max, document.querySelectorAll('.slate-steps-grain').length);
          await new Promise((r) => setTimeout(r, 25));
        }
        return max;
      });
      await page.waitForFunction(() => document.querySelector('.slate-step[data-level=off]')?.dataset.st === 'current');
      const walkMs = Date.now() - tWalk;
      assert.ok(grains >= 1, 'grains trail the moving fill');
      assert.ok(walkMs >= 600, `walk Active → Off takes 340 + 180 × 3 ms (saw ${walkMs} ms)`);
      assert.equal(await sp.locator('[data-slate-level-line]').innerText(), 'Off: no reminders; problems only show on the board.');
      assert.equal(await sp.locator('[data-slate-wake]').count(), 0, 'no waking settings on Off');
      await page.keyboard.press('End');
      await page.waitForFunction(() => document.querySelector('.slate-step[data-level=active]')?.dataset.st === 'current');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.level), 'active');
      note('AC-18 level bar keyboard: ArrowRight / Home / End, focus follows, grains while walking; waking settings only on Active', `Active → Off in ${walkMs} ms, up to ${grains} grains`);

      // Custom: open, flip a kind → "Custom (from Active)"; back to preset.
      await sp.locator('[data-slate-custom-toggle]').click();
      const kinds = await sp.locator('[data-slate-custom] .slate-toggle-label').allInnerTexts();
      // Eight kinds (failing first, user 2026-12-05); hand-offs hidden without Strata v2 → seven shown.
      assert.deepEqual(kinds, ['Tests not passing', 'Not retested after changes', 'No tests run', 'Retrying over and over', 'Same file, several sessions', 'Tests failing again', 'Time to tick the checklist'], 'hand-offs hidden without Strata v2');
      assert.equal(await sp.getByRole('switch', { name: 'Tests not passing' }).getAttribute('aria-checked'), 'true', 'failing is on at Active');
      await sp.getByRole('switch', { name: 'Time to tick the checklist' }).click();
      assert.match(await sp.locator('[data-slate-level-line]').innerText(), /^Custom \(from Active\): tests not passing; not retested after changes; no tests run; retrying over and over; same file, several sessions; tests failing again · retries after 2 · at most 3\.$/);
      assert.deepEqual(await sp.locator('[data-slate-custom] .slate-segment').allInnerTexts(), ['2 times', '3 times', '4 times', '1 time', '2 times', '3 times']);
      assert.deepEqual((await sp.locator('[data-slate-custom] .slate-field > .slate-label').allInnerTexts()).slice(-1), ['Hand a problem to you after reminding it']);
      await sp.locator('[data-slate-back-to-preset]').click();
      assert.match(await sp.locator('[data-slate-level-line]').innerText(), /^Active: /);
      await shootSettings(page, sp, join(SHOTS_DIR, 'settings-custom-en-light.png'), '[data-slate-remind]');
      await sp.locator('[data-slate-custom-toggle]').click();
      // Back to Standard and default remindEnabled=false so the save checks below start from defaults.
      await sp.locator('.slate-step[data-level=standard]').click();
      await page.waitForFunction(() => document.querySelector('.slate-step[data-level=standard]')?.dataset.st === 'current');
      await sp.getByRole('switch', { name: 'Remind the model' }).click();
      assert.equal(await sp.locator('.slate-savebar').count(), 0, 'back at the defaults: no save bar');
      note('AC-18 custom: per-kind switches, Custom (from …) line, back to the preset clears it');
      const text = await sp.innerText();
      // Works with (user 2026-12-01): status only, read from the real Host loader.
      assert.deepEqual((await rpc(page, 'getSnapshot')).value.capabilities.family, { strata: { state: 'absent' }, mem0: { state: 'installed', detail: 'old' } }, 'Host loader: stand-in dsh-mem0 found, no Strata');
      assert.deepEqual(await familyRows(sp), [
        ['strata', 'absent', 'DSH-Strata', "Not installed · install it to show each session's context usage"],
        ['mem0', 'installed', 'DSH-Mem0', 'Installed · the project background appears once Mem0 is updated'],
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
          keyNames: /\b(refreshSeconds|recentDoneHours|dockEnabled|dockDetails|offerSaveToMemory|remindEnabled|remindLevel|remindTypes|remindLoopThreshold|remindMaxRepeats|remindWakeFirstMinutes|remindWakeStepMinutes|remindWakeMaxHours|remindWakeMax|otherSessionAction|awaySummary|learnEnabled|learnFrequency|learnOnSessionEnd|learnDisableApplied|learnRunInputCap|learnRunOutputCap|learnMonthlyCap)\b/.test(root.innerText),
          version: /\b\d+\.\d+\.\d+\b/.test(root.innerText),
          width: /width|宽度|栏宽/i.test(root.innerText),
          maxWidth: getComputedStyle(root).maxWidth,
          cardRadius: getComputedStyle(root.querySelector('.slate-card')).borderTopLeftRadius,
        };
      });
      assert.deepEqual(x11.headerTags, ['H3', 'P']);
      assert.equal(x11.headerText, 'Slate\nWatches session status and checks across your workspaces, grouped by project, and reminds the working model when something is off.');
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
      await sp.getByRole('radio', { name: '10 s' }).click();
      await sp.getByRole('switch', { name: 'Show details in the status bar' }).click();
      assert.equal(await sp.locator('[data-slate-save]').isDisabled(), false);
      const tSave = Date.now();
      await sp.locator('[data-slate-save]').click();
      const hotMs = await waitSettings((s) => s.refreshSeconds === 10 && s.dockDetails === true);
      const hotTotal = hotMs === null ? null : Date.now() - tSave;
      assert.notEqual(hotMs, null, 'saved settings never reached the Host snapshot');
      assert.ok(hotTotal <= 1000, `hot reload took ${hotTotal} ms (> 1 s)`);
      await sp.locator('[data-slate-savebar=ok]').waitFor();
      assert.equal(await sp.locator('[data-slate-savebar=ok]').innerText(), 'Saved');
      let patch = await readFile(patchPath, 'utf8');
      assert.match(patch, /refreshSeconds: 10/);
      assert.match(patch, /dockDetails: true/);
      note('hot settings: Save → Host snapshot without restart', `refreshSeconds 60 → 10 and dockDetails on in ${hotTotal} ms after the click`);

      // Back to the default value → `unset` (the key leaves the profile row).
      await sp.getByRole('radio', { name: '60 s' }).click();
      await sp.locator('[data-slate-save]').click();
      assert.notEqual(await waitSettings((s) => s.refreshSeconds === 60), null);
      patch = await readFile(patchPath, 'utf8');
      // The page sends `unset` (unit-tested); the Host's config editor then writes the row back
      // with effective values, so the key is either gone or at its default, never the old value.
      assert.equal(/refreshSeconds: (?!60\b)/.test(patch), false, `default value must be unset, patch:\n${patch}`);
      assert.match(patch, /dockDetails: true/, 'other edits untouched');
      note('unset: back to the default value, other edits untouched (Host writes the row back with effective values)');

      // Restore defaults: two clicks, everything unset.
      const reset = sp.locator('[data-slate-reset]');
      await reset.click();
      assert.equal(await reset.innerText(), 'Restore all defaults?');
      await reset.click();
      assert.notEqual(await waitSettings((s) => s.dockDetails === false), null);
      await sp.locator('.slate-ok').waitFor();
      assert.equal(await sp.locator('.slate-ok').innerText(), 'Defaults restored');
      patch = await readFile(patchPath, 'utf8');
      assert.equal(/dockDetails: true|refreshSeconds: (?!60\b)/.test(patch), false, `restore defaults unsets every key:\n${patch}`);
      await page.waitForTimeout(600);
      note('restore defaults: confirm step, all keys unset, Host back to defaults');

      // M10 × M8: the new cards write M8's keys; the Host merges them into the effective
      // `settings.remind` (src/settings.js effectiveRemind) and the next snapshot carries it.
      // Each save must reach the Host within 1 s, without a restart (AC-18).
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
              const level = document.querySelector('.slate-steps')?.getAttribute('data-slate-level');
              const radios = [...document.querySelectorAll('[data-slate-settings] [role=radio][aria-checked="true"]')].map((r) => r.textContent);
              return { sb: el ? { tone: el.getAttribute('data-slate-savebar'), text: el.innerText } : null, switches, level, radios };
            });
            throw new Error(`${label}: state=${JSON.stringify(sb)}`, { cause: err });
          });
          await page.waitForTimeout(500);
          return total;
        };
        const hot = {};
        // 0.3.0 defaults remindEnabled to false: turn it on first so level/custom/wake reach settings.remind.
        await sp.getByRole('switch', { name: 'Remind the model' }).click();
        await sp.locator('.slate-step[data-level=restrained]').click();
        await sp.getByRole('radio', { name: 'Board only' }).click();
        await sp.getByRole('switch', { name: 'Show a summary when you come back' }).click();
        hot.level = await saveAndWait('level restrained', (s) => s.remind?.enabled === true && s.remind?.level === 'restrained' && s.remind.types.regress === true && s.remind.types.recon === false && s.remind.types.relay === false && s.remind.custom === false && s.otherSessionAction === 'board' && s.awaySummary === false);
        let patch = await readFile(patchPath, 'utf8');
        assert.match(patch, /remindLevel: restrained/);
        assert.match(patch, /otherSessionAction: board/);
        assert.match(patch, /awaySummary: false/);

        // Custom: one kind off and the loop threshold changed → remindTypes.gap and remindLoopThreshold.
        await sp.locator('[data-slate-custom-toggle]').click();
        await sp.getByRole('switch', { name: 'No tests run' }).click();
        await sp.locator('[data-slate-custom] .slate-segment', { hasText: '4 times' }).click();
        hot.custom = await saveAndWait('custom', (s) => s.remind?.custom === true && s.remind.types.gap === false && s.remind.types.stale === true && s.remind.loopThreshold === 4 && s.remind.level === 'restrained');
        patch = await readFile(patchPath, 'utf8');
        assert.match(patch, /remindTypes:\s*\n\s+gap: false/, `remindTypes.gap written:\n${patch}`);
        assert.match(patch, /remindLoopThreshold: 4/);

        // Back to the preset: the overrides are unset, the Host is back on the plain level.
        await sp.locator('[data-slate-back-to-preset]').click();
        hot.preset = await saveAndWait('back to preset', (s) => s.remind?.custom === false && s.remind.types.gap === true && s.remind.loopThreshold === 3 && s.remind.level === 'restrained');
        patch = await readFile(patchPath, 'utf8');
        assert.equal(/gap: false|remindLoopThreshold: 4/.test(patch), false, `overrides unset:\n${patch}`);
        await sp.locator('[data-slate-custom-toggle]').click();

        // Active-level waking (user 2026-12-03): 15 minutes, +0 (fixed), up to 2 hours, 8 wakes.
        await sp.locator('.slate-step[data-level=active]').click();
        await sp.locator('[data-slate-number=first]').fill('3');
        await sp.locator('[data-slate-number=first]').fill('15');
        await sp.locator('[data-slate-number=step]').fill('0');
        await sp.locator('[data-slate-number=hours]').fill('2');
        await sp.locator('[data-slate-number=max]').fill('8');
        hot.wake = await saveAndWait('waking', (s) => s.remind?.level === 'active' && s.remind.wake?.first === 15 && s.remind.wake.step === 0 && s.remind.wake.maxHours === 2 && s.remind.wake.max === 8);
        patch = await readFile(patchPath, 'utf8');
        assert.match(patch, /remindWakeFirstMinutes: 15/);
        assert.match(patch, /remindWakeStepMinutes: 0/);
        assert.match(patch, /remindWakeMaxHours: 2/);
        assert.match(patch, /remindWakeMax: 8/);
        // Back to restrained for the switch-off check (the wake keys stay saved, hidden).
        await sp.locator('.slate-step[data-level=restrained]').click();
        assert.equal(await sp.locator('[data-slate-wake]').count(), 0);

        // Master switch off (back to 0.3.0 default false): reminders off on the Host, the chosen level kept.
        await sp.getByRole('switch', { name: 'Remind the model' }).click();
        hot.off = await saveAndWait('switch off', (s) => s.remind?.enabled === false && s.remind.level === 'off' && Object.values(s.remind.types).every((on) => on === false));
        assert.match(await readFile(patchPath, 'utf8'), /remindLevel: restrained/, 'the chosen level is kept');

        const reset2 = sp.locator('[data-slate-reset]');
        await reset2.click();
        await reset2.click();
        assert.notEqual(await waitSettings((s) => s.remind?.enabled === false && s.remind.level === 'off' && s.remind.wake?.first === 30 && s.remind.wake.step === 30 && s.remind.wake.maxHours === 6 && s.remind.wake.max === 5 && s.otherSessionAction === 'send' && s.awaySummary === true), null, 'restore defaults reaches the Host');
        patch = await readFile(patchPath, 'utf8');
        assert.equal(/remindEnabled: true|remindLevel: restrained|otherSessionAction: board|awaySummary: false|remindTypes|remindLoopThreshold|remindWakeFirstMinutes: 15|remindWakeStepMinutes: 0|remindWakeMaxHours: 2|remindWakeMax: 8/.test(patch), false, `restore defaults unsets the reminder keys:\n${patch}`);
        note('M10 × M8 hot settings: level, custom, back to preset, waking (Active), switch off, restore defaults reach settings.remind on the Host', `${hot.level} / ${hot.custom} / ${hot.preset} / ${hot.wake} / ${hot.off} ms after Save`);
      }

      // Screenshots of the settings page (en light here; zh light / dark below).
      await shootSettings(page, sp, join(SHOTS_DIR, 'settings-en-light.png'));
      await page.context().close();
    }
    // ================================================================ Works with: the four family cases
    {
      // Keyed by `${state}.${detail}`; a bare state string reads as its base sentence.
      const zhStrata = {
        absent: '未安装 · 安装后显示每个会话的上下文用量', 'installed.old': '已安装 · 上下文用量等 Strata 更新后自动显示', 'linked.v1': '已联动 · 看板显示每个会话的上下文用量',
        'linked.v2': '已联动 · 看板显示每个会话的上下文用量，快到折叠线时提醒写交接', 'installed.new': '已安装 · 这版 Slate 读不了新版 Strata，更新 Slate 后自动显示', 'installed.error': '已安装 · 暂时读不到 Strata，下次刷新再试',
      };
      const zhMem0 = {
        absent: '未安装 · 安装后显示项目背景', 'installed.old': '已安装 · 项目背景等 Mem0 更新后自动显示', 'linked.v1': '已联动 · 看板显示项目背景',
        'installed.off': '已安装 · Mem0 关着或不是按项目分区的本地存储，不显示项目背景', 'installed.new': '已安装 · 这版 Slate 读不了新版 Mem0，更新 Slate 后自动显示', 'installed.error': '已安装 · 暂时读不到 Mem0，下次刷新再试',
      };
      const enStrata = {
        absent: "Not installed · install it to show each session's context usage", 'installed.old': 'Installed · context usage appears once Strata is updated', 'linked.v1': "Linked · the board shows each session's context usage",
        'linked.v2': "Linked · the board shows each session's context usage, and sessions are reminded to write a hand-off before they fold", 'installed.new': "Installed · this Slate can't read the newer Strata; update Slate to show context usage", 'installed.error': 'Installed · Strata could not be read; it is checked again on the next refresh',
      };
      const enMem0 = {
        absent: 'Not installed · install it to show the project background', 'installed.old': 'Installed · the project background appears once Mem0 is updated', 'linked.v1': 'Linked · the board shows the project background',
        'installed.off': 'Installed · Mem0 is off or not on per-project local storage, so no project background', 'installed.new': "Installed · this Slate can't read the newer Mem0; update Slate to show the project background", 'installed.error': 'Installed · Mem0 could not be read; it is checked again on the next refresh',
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
      assert.match(await sp.innerText(), /^Slate\n+监控本机各工作区的会话状态与验证记录，按项目归并；发现问题时提醒正在工作的模型。/);
      if (colorScheme === 'dark') assert.equal(await page.evaluate(() => document.body.hasAttribute('data-ds-dark-theme')), true, 'host dark theme');
      await shootSettings(page, sp, join(SHOTS_DIR, `settings-zh-${colorScheme}.png`));
      // 0.3.0 defaults remindEnabled to false: turn it on for level / custom / wake checks.
      await sp.locator('[data-slate-remind]').getByRole('switch').first().click();
      // User 2026-12-03: the three level lines and the Active-only waking block (draft only).
      for (const level of ['restrained', 'active']) {
        await sp.locator(`.slate-step[data-level=${level}]`).click();
        await page.waitForFunction((l) => document.querySelector(`.slate-step[data-level=${l}]`)?.dataset.st === 'current', level);
        await page.waitForTimeout(900);
        assert.equal(await sp.locator('[data-slate-wake]').count(), level === 'active' ? 1 : 0, `zh ${level}: waking block only on Active`);
        await shootSettings(page, sp, join(SHOTS_DIR, `settings-level-${level}-zh-${colorScheme}.png`), '[data-slate-remind]');
      }
      assert.equal(await sp.locator('[data-slate-wake-warn]').innerText(), '⚠ 积极档会在你不在时叫醒会话处理问题。会话会多跑很多轮，消耗明显更多的 token。');
      assert.equal((await sp.locator('[data-slate-wake-spacing]').innerText()).replace(/\s+/g, ''), '第一次后隔分钟，之后每次多隔分钟，最长小时');
      // User 2026-12-03: the wake count sits in the spacing group; the per-problem limit says where it goes.
      assert.equal((await sp.locator('[data-slate-wake-max]').innerText()).replace(/\s+/g, ''), '同一会话最多叫醒次，你给它发消息后重新计');
      await sp.locator('[data-slate-custom-toggle]').click();
      assert.deepEqual(await sp.locator('[data-slate-custom] .slate-toggle-label').allInnerTexts(), ['测试未通过', '改后没重测', '没跑测试', '反复重试', '多个会话改同一文件', '测试又失败', '该勾清单了'], 'zh: eight kinds, failing first; hand-offs hidden without Strata v2');
      assert.deepEqual((await sp.locator('[data-slate-custom] .slate-field > .slate-label').allInnerTexts()).slice(-1), ['同一问题提醒几次后，转给你']);
      await shootSettings(page, sp, join(SHOTS_DIR, `settings-custom-zh-${colorScheme}.png`), '[data-slate-remind]');
      await sp.locator('[data-slate-custom-toggle]').click();
      await sp.locator('.slate-step[data-level=standard]').click();
      await page.waitForFunction(() => document.querySelector('.slate-step[data-level=standard]')?.dataset.st === 'current');
      await page.waitForTimeout(900);
      assert.match(await sp.locator('[data-slate-level-line]').innerText(), /^标准（默认）：包括克制的全部。/);
      await shootSettings(page, sp, join(SHOTS_DIR, `settings-level-standard-zh-${colorScheme}.png`), '[data-slate-remind]');
      // The two M10 interactions confirmed by the user (2026-11-30, SPEC §4.9.4), in the draft
      // only (nothing is saved): master switch off → the controls below dim and lock; level Off →
      // the custom area keeps one line. REVIEW_SHOTS_DIR (optional) keeps a screenshot of each.
      if (colorScheme === 'light') {
        const dir = process.env.REVIEW_SHOTS_DIR || '';
        if (dir) await mkdir(dir, { recursive: true });
        const remind = sp.locator('[data-slate-remind]');
        await remind.getByRole('switch').first().click();
        await page.waitForTimeout(400);
        assert.equal(await remind.getAttribute('data-off'), 'true', 'switch off: card marked off');
        assert.equal(await sp.locator('.slate-steps').getAttribute('aria-disabled'), 'true', 'switch off: level bar locked');
        if (dir) await shootSettings(page, sp, join(dir, 'review-1-remind-switch-off-zh-light.png'), '[data-slate-remind]');
        await remind.getByRole('switch').first().click();
        await page.waitForTimeout(300);
        assert.notEqual(await sp.locator('.slate-steps').getAttribute('aria-disabled'), 'true', 'switch back on: bar editable');
        await sp.locator('.slate-step[data-level=off]').click();
        await page.waitForFunction(() => document.querySelector('.slate-step[data-level=off]')?.dataset.st === 'current');
        await page.waitForTimeout(900);
        const toggle = sp.locator('[data-slate-custom-toggle]');
        if (await toggle.count()) await toggle.click().catch(() => {});
        await page.waitForTimeout(400);
        const custom = sp.locator('[data-slate-custom]');
        assert.equal(await custom.getByRole('switch').count(), 0, 'level Off: no per-kind switches');
        assert.equal((await custom.innerText()).trim(), '「关闭」档不提醒模型；选一个档后才能逐项调整。', 'level Off: the custom area keeps one line');
        if (dir) await shootSettings(page, sp, join(dir, 'review-2-level-off-zh-light.png'), '[data-slate-remind]');
        note('M10 confirmed interactions (2026-11-30): switch off dims and locks the card; Off leaves one line in Custom', dir || 'no screenshots');
      }
      await page.context().close();
    }
    note('settings page screenshots', 'settings-{en-light,zh-light,zh-dark}.png');

    // Phase 2: verify the 3-state decision model settings card on the real Host (detected / none / forced_thinking).
    {
      const makeLearnSnap = (modelEnv) => snapshotWith((snap) => ({
        ...snap,
        learnSummary: {
          ...(snap.learnSummary || {}),
          model: modelEnv.activeModel || { provider: 'local-dummy', model: 'dummy-model' },
          modelEnv,
        },
      }));
      const states = [
        {
          name: 'detected',
          env: {
            mode: 'auto',
            envState: 'detected',
            activeSource: 'host-decision',
            activeModel: { provider: 'host', model: 'decision-1', name: 'Decision 1' },
            detectedDecision: { provider: 'host', model: 'decision-1', name: 'Decision 1' },
            defaultModel: { provider: 'local-dummy', model: 'dummy-model', hasReasoning: false, lowestEffort: null, canDisableThinking: true, forcedThinking: false },
            customDecision: { configured: false, baseUrl: '', model: '', hasApiKey: false, apiKeyKind: 'none' },
          },
        },
        {
          name: 'none',
          env: {
            mode: 'auto',
            envState: 'none',
            activeSource: 'host-default',
            activeModel: { provider: 'local-dummy', model: 'dummy-model', name: 'dummy-model' },
            detectedDecision: null,
            defaultModel: { provider: 'local-dummy', model: 'dummy-model', hasReasoning: false, lowestEffort: null, canDisableThinking: true, forcedThinking: false },
            customDecision: { configured: false, baseUrl: '', model: '', hasApiKey: false, apiKeyKind: 'none' },
          },
        },
        {
          name: 'forced_thinking',
          env: {
            mode: 'auto',
            envState: 'forced_thinking',
            activeSource: 'host-default',
            activeModel: { provider: 'local-dummy', model: 'reasoner-only', name: 'reasoner-only' },
            detectedDecision: null,
            defaultModel: { provider: 'local-dummy', model: 'reasoner-only', hasReasoning: true, lowestEffort: 'low', canDisableThinking: false, forcedThinking: true },
            customDecision: { configured: false, baseUrl: '', model: '', hasApiKey: false, apiKeyKind: 'none' },
          },
        },
      ];
      const page = await newPage({ colorScheme: 'light', locale: 'zh', fakeSse: true, height: 2400 });
      let currentEnv = states[0].env;
      await page.route('**/api/dsh-slate/rpc', async (route) => {
        const body = JSON.parse(route.request().postData() || '{}');
        if (body.endpoint === 'getLearnState') {
          return route.fulfill({
            json: {
              ok: true,
              value: {
                summary: {
                  model: currentEnv.activeModel,
                  modelEnv: currentEnv,
                  monthTokens: 0,
                  monthlyCap: 2000000,
                  appliedCount: 0,
                  suggestionCount: 0,
                  watchingCount: 0,
                  bugCount: 0,
                  running: false,
                  lastRun: null,
                },
                runs: [],
                bugs: [],
              },
            },
          });
        }
        return route.continue();
      });
      const sp = await openSettings(page);
      for (const st of states) {
        currentEnv = st.env;
        await page.evaluate((snap) => window.__slateEmit(snap), makeLearnSnap(st.env));
        await page.waitForFunction(
          (want) => document.querySelector('[data-slate-learn-model-box]')?.dataset.envState === want,
          st.name,
          { timeout: 10_000 },
        );
        if (st.name === 'detected') {
          assert.equal(await sp.locator('[data-slate-learn-rec-banner]').count(), 1, 'detected: recommendation banner visible');
          assert.equal(await sp.locator('[data-slate-learn-model-cards] [role=radio]').count(), 2, 'detected: two radio cards');
          await sp.locator('[data-slate-learn-opt="default"]').click();
          assert.equal(await sp.locator('[data-slate-learn-use-rec]').count(), 1, 'detected: switch-to-recommended button appears on default');
          await sp.locator('[data-slate-learn-use-rec]').click();
        } else if (st.name === 'none') {
          assert.equal(await sp.locator('[data-slate-learn-ask-dsh]').count(), 1, 'none: Ask DSH button visible');
          assert.equal(await sp.locator('[data-slate-learn-manual-toggle]').count(), 1, 'none: manual toggle visible');
          await sp.locator('[data-slate-learn-manual-toggle]').click();
          assert.equal(await sp.locator('[data-slate-learn-manual-form]').count(), 1, 'none: manual form opens');
          await sp.locator('[data-slate-learn-manual-toggle]').click();
        } else if (st.name === 'forced_thinking') {
          assert.equal(await sp.locator('[data-slate-learn-forced-warn]').count(), 1, 'forced_thinking: warning banner visible');
          assert.equal(await sp.locator('[data-slate-learn-ask-dsh]').count(), 1, 'forced_thinking: Ask DSH button visible');
        }
      }
      await page.unroute('**/api/dsh-slate/rpc');
      await page.context().close();
      note('Phase 2 decision model settings card: all 3 states (detected / none / forced_thinking) verified on real Host');
    }

    // ================================================================ Phase 2: Decision-model assist dialog E2E
    // Verifies workspace selection, grouped model selection, confirm & send, copy fallback on error,
    // and debounced focus / visibilitychange auto-recheck on the real Host.
    {
      const page = await newPage({ colorScheme: 'light', locale: 'en', fakeSse: true, height: 1200, deviceScaleFactor: 2 });
      let assistSent = null;
      let failAssist = false;
      let detectCount = 0;
      let detectReturnsFound = false;

      await page.route('**/api/dsh-slate/rpc', async (route) => {
        const { endpoint, payload } = JSON.parse(route.request().postData() || '{}');
        if (endpoint === 'getLearnState') {
          return route.fulfill({
            json: {
              ok: true,
              value: {
                summary: {
                  model: { provider: 'deepseek', model: 'deepseek-chat' },
                  modelEnv: {
                    envState: 'none',
                    activeSource: 'default',
                    detectedDecision: null,
                    defaultModel: { provider: 'deepseek', model: 'deepseek-chat', forcedThinking: false },
                  },
                  monthTokens: 0,
                  monthlyCap: 2000000,
                  appliedCount: 0,
                  suggestionCount: 0,
                  watchingCount: 0,
                  bugCount: 0,
                  lastRun: null,
                  running: false,
                },
                runs: [],
                bugs: [],
              },
            },
          });
        }
        if (endpoint === 'prepareDecisionAssist') {
          return route.fulfill({
            json: {
              ok: true,
              value: {
                canDispatch: true,
                defaultWorkspaceId: 'ws-alpha',
                workspaces: [
                  { workspaceId: 'ws-alpha', title: 'demo-app', path: '/workspace/demo-app' },
                  { workspaceId: 'ws-beta', title: 'docs-site', path: '/workspace/docs-site' },
                ],
                models: {
                  defaultKey: 'deepseek/deepseek-chat',
                  defaultModel: { provider: 'deepseek', model: 'deepseek-chat' },
                  groups: [
                    {
                      id: 'deepseek',
                      name: 'DeepSeek',
                      models: [
                        { id: 'deepseek-chat', name: 'DeepSeek Chat', provider: 'deepseek', value: 'deepseek/deepseek-chat' },
                        { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', provider: 'deepseek', value: 'deepseek/deepseek-reasoner' },
                      ],
                    },
                    {
                      id: 'openai',
                      name: 'OpenAI',
                      models: [
                        { id: 'gpt-4o-mini', name: 'GPT-4o mini', provider: 'openai', value: 'openai/gpt-4o-mini' },
                      ],
                    },
                  ],
                  options: [
                    { value: 'deepseek/deepseek-chat', label: 'DeepSeek Chat', group: 'DeepSeek', groupId: 'deepseek', selection: { provider: 'deepseek', model: 'deepseek-chat' } },
                    { value: 'deepseek/deepseek-reasoner', label: 'DeepSeek Reasoner', group: 'DeepSeek', groupId: 'deepseek', selection: { provider: 'deepseek', model: 'deepseek-reasoner' } },
                    { value: 'openai/gpt-4o-mini', label: 'GPT-4o mini', group: 'OpenAI', groupId: 'openai', selection: { provider: 'openai', model: 'gpt-4o-mini' } },
                  ],
                },
                prompt: 'Please help me configure a dedicated decision model in DSH (NEVER read raw API keys).',
                title: 'Set up decision model',
              },
            },
          });
        }
        if (endpoint === 'assistDecisionModelSetup') {
          assistSent = payload;
          if (failAssist) {
            return route.fulfill({ json: { ok: false, error: { code: 'slate/dispatch-unavailable', message: 'gateway busy' } } });
          }
          return route.fulfill({ json: { ok: true, value: { sessionId: 'ses-assist-demo', renamed: true, workspaceId: payload?.workspaceId || 'ws-alpha', modelApplied: true } } });
        }
        if (endpoint === 'detectLearnModels') {
          detectCount += 1;
          return route.fulfill({
            json: {
              ok: true,
              value: {
                modelEnv: detectReturnsFound
                  ? {
                      envState: 'detected',
                      activeSource: 'auto-decision',
                      detectedDecision: { provider: 'openai', model: 'decision-1' },
                      defaultModel: { provider: 'deepseek', model: 'deepseek-chat', forcedThinking: false },
                    }
                  : {
                      envState: 'none',
                      activeSource: 'default',
                      detectedDecision: null,
                      defaultModel: { provider: 'deepseek', model: 'deepseek-chat', forcedThinking: false },
                    },
              },
            },
          });
        }
        return route.continue();
      });

      const sp = await openSettings(page);
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => ({
        ...s,
        capabilities: { ...s.capabilities, learnLlm: true, dispatch: true },
        learnSummary: {
          model: { provider: 'deepseek', model: 'deepseek-chat' },
          modelEnv: {
            envState: 'none',
            activeSource: 'default',
            detectedDecision: null,
            defaultModel: { provider: 'deepseek', model: 'deepseek-chat', forcedThinking: false },
          },
          monthTokens: 0,
          monthlyCap: 2000000,
          appliedCount: 0,
          suggestionCount: 0,
          watchingCount: 0,
          bugCount: 0,
          lastRun: null,
          running: false,
        },
      })));

      // 1. Failure fallback first: open dialog, verify workspace + grouped model + prompt preview,
      // trigger error -> copy prompt button + error message appear; close dialog.
      failAssist = true;
      await sp.locator('[data-slate-learn-ask-dsh]').waitFor({ timeout: 5000 });
      await sp.locator('[data-slate-learn-ask-dsh]').focus();
      await sp.locator('[data-slate-learn-ask-dsh]').click();
      const dlg = page.locator('[data-slate-assist-dialog]');
      await dlg.waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(80);
      const assistPortalInfo = await page.evaluate(() => {
        const bd = document.querySelector('[data-slate-assist-backdrop]');
        const dialog = document.querySelector('[data-slate-assist-dialog]');
        const r = bd?.getBoundingClientRect();
        return {
          inBody: bd?.parentElement === document.body,
          lang: bd?.getAttribute('lang') || '',
          vw: window.innerWidth,
          vh: window.innerHeight,
          w: r?.width ?? 0,
          h: r?.height ?? 0,
          focusedInside: Boolean(dialog?.contains(document.activeElement)),
        };
      });
      assert.equal(assistPortalInfo.inBody, true, 'assist dialog portaled to document.body');
      assert.ok(assistPortalInfo.lang.length > 0, 'assist dialog preserves lang attribute');
      assert.ok(Math.abs(assistPortalInfo.w - assistPortalInfo.vw) <= 2 && Math.abs(assistPortalInfo.h - assistPortalInfo.vh) <= 2, 'assist backdrop covers full viewport');
      assert.equal(assistPortalInfo.focusedInside, true, 'assist dialog moves focus inside on open');
      await page.evaluate(() => {
        const dialog = document.querySelector('[data-slate-assist-dialog]');
        const focusables = [...dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
        focusables[focusables.length - 1]?.focus();
      });
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => {
        const dialog = document.querySelector('[data-slate-assist-dialog]');
        const focusables = [...dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
        return document.activeElement === focusables[0];
      }), true, 'Tab from last assist control wraps to first');
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => {
        const dialog = document.querySelector('[data-slate-assist-dialog]');
        const focusables = [...dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
        return document.activeElement === focusables[focusables.length - 1];
      }), true, 'Shift+Tab from first assist control wraps to last');
      assert.equal(await dlg.locator('[data-slate-assist-workspace]').inputValue(), 'ws-alpha', 'default workspace selected');
      assert.equal(await dlg.locator('[data-slate-assist-model]').inputValue(), 'deepseek/deepseek-chat', 'default model selected');
      assert.equal(await dlg.locator('[data-slate-assist-model] optgroup').count(), 2, 'models grouped by provider');
      assert.ok((await dlg.locator('[data-slate-assist-prompt]').innerText()).includes('NEVER read'), 'prompt preview visible');

      await dlg.locator('[data-slate-assist-start]').click();
      await dlg.locator('[data-slate-assist-copy]').waitFor({ state: 'visible', timeout: 5000 });
      assert.ok((await dlg.locator('[data-slate-assist-error]').innerText()).includes('gateway busy'), 'error message shown');
      await page.keyboard.press('Escape');
      await dlg.waitFor({ state: 'hidden', timeout: 5000 });
      await page.waitForTimeout(80);
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-slate-learn-ask-dsh')), 'true', 'closing assist dialog restores focus to trigger');

      // 2. Success flow: pick 2nd workspace & non-default model, confirm & send.
      failAssist = false;
      await sp.locator('[data-slate-learn-ask-dsh]').click();
      await dlg.waitFor({ state: 'visible', timeout: 5000 });
      await dlg.locator('[data-slate-assist-workspace]').selectOption('ws-beta');
      await dlg.locator('[data-slate-assist-model]').selectOption('openai/gpt-4o-mini');
      await dlg.locator('[data-slate-assist-start]').click();
      await dlg.waitFor({ state: 'hidden', timeout: 5000 });
      assert.equal(assistSent?.workspaceId, 'ws-beta', 'selected workspace forwarded');
      assert.deepEqual(assistSent?.model, { provider: 'openai', model: 'gpt-4o-mini' }, 'selected model forwarded');

      // 3. Return to Settings (reopen if openSession closed it) and verify focus / visibilitychange auto-recheck
      // (deduped to 1 call & updates envState to detected).
      const sp2 = (await sp.isVisible().catch(() => false)) ? sp : await openSettings(page);
      detectCount = 0;
      detectReturnsFound = true;
      await page.evaluate(() => {
        window.dispatchEvent(new Event('focus'));
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await sp2.locator('[data-slate-learn-env="detected"]').waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(detectCount, 1, 'focus + visibilitychange debounced/deduped to 1 detectLearnModels call');

      await page.unroute('**/api/dsh-slate/rpc');
      await page.context().close();
      note('Phase 2 assist dialog E2E: workspace/model selection, error copy fallback, and focus auto-recheck verified on real Host');
    }
    // README_SHOTS_DIR (optional): the reminder card with the level bar + 0.2.7 Rule learning card
    // (3-state decision model + v2 plain-language rules + assist dialog), zh / en × light / dark.
    if (process.env.README_SHOTS_DIR) {
      const dir = process.env.README_SHOTS_DIR;
      await mkdir(dir, { recursive: true });
      for (const locale of ['zh', 'en']) {
        for (const colorScheme of ['light', 'dark']) {
          const page = await newPage({ colorScheme, locale, height: 2400, deviceScaleFactor: 2 });
          const sp = await openSettings(page);
          await shootSettings(page, sp, join(dir, `settings-strength-${locale}-${colorScheme}.png`), '[data-slate-remind]');
          await page.context().close();
        }
      }
      // Rule learning card (decision model detected + v2 plain-language "What Slate learned" + expanded tech detail).
      for (const locale of ['zh', 'en']) {
        for (const colorScheme of ['light', 'dark']) {
          const page = await newPage({ colorScheme, locale, fakeSse: true, height: 2400, deviceScaleFactor: 2 });
          const detectedEnv = {
            envState: 'detected',
            activeSource: 'auto-decision',
            detectedDecision: { provider: 'openai', model: 'decision-1' },
            defaultModel: { provider: 'deepseek', model: 'deepseek-chat', forcedThinking: false },
          };
          const learnSummary = {
            model: { provider: 'deepseek', model: 'deepseek-chat' },
            modelEnv: detectedEnv,
            monthTokens: 0,
            monthlyCap: 2000000,
            appliedCount: 1,
            suggestionCount: 1,
            watchingCount: 1,
            bugCount: 0,
            lastRun: {
              at: Date.UTC(2026, 11, 10, 10, 15, 0),
              engine: 'decision',
              durationMs: 800,
              classifications: 14,
            },
            running: false,
          };
          await page.route('**/api/dsh-slate/rpc', async (route) => {
            const { endpoint } = JSON.parse(route.request().postData() || '{}');
            if (endpoint === 'getLearnState') {
              return route.fulfill({ json: { ok: true, value: { summary: learnSummary, runs: [], bugs: [] } } });
            }
            if (endpoint === 'getRules') {
              return route.fulfill({
                json: {
                  ok: true,
                  value: {
                    projectId: 'p5c0e7a91b2d34f60',
                    version: 2,
                    fileError: false,
                    rules: [
                      {
                        id: 'l.demo01',
                        scope: 'project',
                        projectId: 'p5c0e7a91b2d34f60',
                        projectName: 'demo-app',
                        type: 'pathClass',
                        match: { glob: ['reports/**/*.pdf'] },
                        effect: { class: 'doc' },
                        source: {
                          kind: 'learned',
                          reason: locale === 'zh' ? '你连续 3 次标记“文档报告不需要跑测试”' : 'Marked as non-code docs 3 times',
                        },
                        enabled: true,
                      },
                    ],
                    suggestions: [
                      {
                        id: 'cand.demo01',
                        projectId: 'p5c0e7a91b2d34f60',
                        projectName: 'docs-site',
                        status: 'suggestion',
                        confidence: 0.78,
                        reason: locale === 'zh' ? '最近 5 次改动都是 Markdown 与素材，无测试脚本' : 'Last 5 edits were Markdown and assets with no test suite',
                        rule: { type: 'projectMode', match: { project: true }, effect: { mode: 'general' } },
                      },
                    ],
                    watching: [{ id: 'w.demo01' }],
                    bugs: [],
                  },
                },
              });
            }
            return route.continue();
          });
          const sp = await openSettings(page);
          await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => ({
            ...s,
            settings: {
              ...s.settings,
              learn: { enabled: false, modelMode: 'auto', frequency: 'daily', onSessionEnd: false, disableApplied: false, runInputCap: 60000, runOutputCap: 16000, monthlyCap: 2000000 },
            },
            capabilities: { ...s.capabilities, learnLlm: true, mem0ExcludesSlate: true },
            learnSummary,
          })));
          await sp.locator('[data-slate-learn-env="detected"]').waitFor({ timeout: 5000 });
          await sp.locator('[data-slate-learned-toggle]').click();
          await sp.locator('[data-slate-learned] .slate-learn-item').first().waitFor({ state: 'visible', timeout: 5000 });
          // Expand the first item's collapsible tech detail so the shot demonstrates v2 plain-language + tech detail.
          const detailBtn = sp.locator('[data-slate-learn-detail-toggle]').first();
          if (await detailBtn.count()) await detailBtn.click();
          await page.waitForTimeout(300);
          await shootSettings(page, sp, join(dir, `settings-learn-${locale}-${colorScheme}.png`), '[data-slate-learn]');
          await page.context().close();
        }
      }
      // Decision-model assist dialog shot (zh / en × light / dark): workspace + grouped model + prompt preview.
      for (const locale of ['zh', 'en']) {
        for (const colorScheme of ['light', 'dark']) {
          const page = await newPage({ colorScheme, locale, fakeSse: true, height: 900, deviceScaleFactor: 2 });
          const noneEnv = {
            envState: 'none',
            activeSource: 'default',
            detectedDecision: null,
            defaultModel: { provider: 'deepseek', model: 'deepseek-chat', forcedThinking: false },
          };
          const assistSummary = {
            model: { provider: 'deepseek', model: 'deepseek-chat' },
            modelEnv: noneEnv,
            monthTokens: 0,
            monthlyCap: 2000000,
            appliedCount: 0,
            suggestionCount: 0,
            watchingCount: 0,
            bugCount: 0,
            lastRun: null,
            running: false,
          };
          const demoPrompt = locale === 'en'
            ? [
                'Please help me configure a dedicated decision model (for fast closed-set classification) in DSH so DSH-Slate rule learning can auto-detect and use it.',
                '',
                'Guidelines:',
                '1. Check what OpenAI-compatible decision model providers or model entries are currently registered in DSH (read-only check; NEVER read, print, or echo any raw API key or secret value).',
                '2. Guide me step-by-step to add a decision model entry and reference my API key via a DSH credential or environment variable name.',
                '3. Once configured, let me know so I can return to DSH-Slate settings and click "Re-detect".',
              ].join('\n')
            : [
                '请帮我在 DSH 中接入一个决策模型（用于毫秒级闭合分类），让 DSH-Slate 的「规则学习」能够自动感知并启用它。',
                '',
                '要求：',
                '1. 先帮我检查当前 DSH 里已有哪些模型配置方向（严格遵守安全边界：绝不读取、打印或要求我发送任何 API Key / 密钥原文）。',
                '2. 一步步引导我添加一个 OpenAI 兼容的决策模型配置，并通过环境变量名 / DSH 本地凭证库引用密钥。',
                '3. 配好后告诉我，我回到 DSH-Slate 设置页点「重新检测」即可自动识别并切换。',
              ].join('\n');
          await page.route('**/api/dsh-slate/rpc', async (route) => {
            const { endpoint } = JSON.parse(route.request().postData() || '{}');
            if (endpoint === 'getLearnState') {
              return route.fulfill({ json: { ok: true, value: { summary: assistSummary, runs: [], bugs: [] } } });
            }
            if (endpoint === 'prepareDecisionAssist') {
              return route.fulfill({
                json: {
                  ok: true,
                  value: {
                    canDispatch: true,
                    defaultWorkspaceId: 'ws-demo',
                    workspaces: [
                      { workspaceId: 'ws-demo', title: 'demo-app', path: '/workspace/demo-app' },
                      { workspaceId: 'ws-docs', title: 'docs-site', path: '/workspace/docs-site' },
                    ],
                    models: {
                      defaultKey: 'deepseek/deepseek-chat',
                      defaultModel: { provider: 'deepseek', model: 'deepseek-chat' },
                      groups: [
                        {
                          id: 'deepseek',
                          name: 'DeepSeek',
                          models: [
                            { id: 'deepseek-chat', name: 'DeepSeek Chat', provider: 'deepseek', value: 'deepseek/deepseek-chat' },
                            { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', provider: 'deepseek', value: 'deepseek/deepseek-reasoner' },
                          ],
                        },
                        {
                          id: 'openai',
                          name: 'OpenAI',
                          models: [
                            { id: 'gpt-4o-mini', name: 'GPT-4o mini', provider: 'openai', value: 'openai/gpt-4o-mini' },
                          ],
                        },
                      ],
                      options: [
                        { value: 'deepseek/deepseek-chat', label: 'DeepSeek Chat', group: 'DeepSeek', groupId: 'deepseek', selection: { provider: 'deepseek', model: 'deepseek-chat' } },
                        { value: 'deepseek/deepseek-reasoner', label: 'DeepSeek Reasoner', group: 'DeepSeek', groupId: 'deepseek', selection: { provider: 'deepseek', model: 'deepseek-reasoner' } },
                        { value: 'openai/gpt-4o-mini', label: 'GPT-4o mini', group: 'OpenAI', groupId: 'openai', selection: { provider: 'openai', model: 'gpt-4o-mini' } },
                      ],
                    },
                    prompt: demoPrompt,
                    title: locale === 'en' ? 'Set up decision model' : '配置决策模型',
                  },
                },
              });
            }
            return route.continue();
          });
          const sp = await openSettings(page);
          await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => ({
            ...s,
            settings: {
              ...s.settings,
              learn: { enabled: false, modelMode: 'auto', frequency: 'daily', onSessionEnd: false, disableApplied: false, runInputCap: 60000, runOutputCap: 16000, monthlyCap: 2000000 },
            },
            capabilities: { ...s.capabilities, learnLlm: true, dispatch: true, mem0ExcludesSlate: true },
            learnSummary: assistSummary,
          })));
          await sp.locator('[data-slate-learn-ask-dsh]').waitFor({ timeout: 5000 });
          await sp.locator('[data-slate-learn-ask-dsh]').click();
          const dlg = page.locator('[data-slate-assist-dialog]');
          await dlg.waitFor({ state: 'visible', timeout: 5000 });
          await page.waitForTimeout(300);
          const box = await dlg.boundingBox();
          assert.ok(box && box.width > 100 && box.height > 100, 'assist dialog bounding box');
          const pad = 28;
          const vp = page.viewportSize() || { width: 1280, height: 900 };
          await page.screenshot({
            path: join(dir, `settings-learn-assist-${locale}-${colorScheme}.png`),
            clip: {
              x: Math.max(0, box.x - pad),
              y: Math.max(0, box.y - pad),
              width: Math.min(vp.width - Math.max(0, box.x - pad), box.width + pad * 2),
              height: Math.min(vp.height - Math.max(0, box.y - pad), box.height + pad * 2),
            },
          });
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

    // ================================================================ AC-18: DSH_SLATE_REMINDERS override (UI half)
    // The Host half (reading the variable into settings.remind.envOverride) is M8's; here the page
    // gets a snapshot that carries it and must show the bar read-only with the note.
    {
      const page = await newPage({ fakeSse: true, height: 2400 });
      const sp = await openSettings(page);
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => s, { remind: { enabled: false, level: 'off', custom: false, envOverride: 'off' } }));
      await sp.locator('[data-slate-env]').waitFor({ timeout: 5000 });
      assert.equal(await sp.locator('[data-slate-env]').innerText(), 'Overridden by the DSH_SLATE_REMINDERS environment variable');
      assert.equal(await sp.locator('.slate-steps').getAttribute('data-slate-level'), 'off');
      assert.equal(await sp.locator('.slate-steps').getAttribute('aria-disabled'), 'true');
      assert.equal(await sp.locator('.slate-step:not([disabled])').count(), 0, 'all stops read-only');
      assert.match(await sp.locator('[data-slate-level-line]').innerText(), /^Off: /);
      await shootSettings(page, sp, join(SHOTS_DIR, 'settings-env-override-en-light.png'), '[data-slate-remind]');
      await page.context().close();
      note('AC-18 env override: bar read-only at the forced level, note shown');
    }

    // ================================================================ M11: reminder hooks not loaded (capabilities.remind false)
    // The card stays editable; one grey line under the level bar says the change applies after a restart.
    {
      const page = await newPage({ fakeSse: true, height: 2400 });
      const sp = await openSettings(page);
      await sp.locator('[data-slate-remind]').getByRole('switch').first().click();
      assert.equal(await sp.locator('[data-slate-remind-unloaded]').count(), 0, 'hooks loaded: no note');
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => ({ ...s, capabilities: { ...s.capabilities, remind: false } })));
      const line = sp.locator('[data-slate-remind] [data-slate-remind-unloaded]');
      await line.waitFor({ timeout: 5000 });
      assert.equal(await line.innerText(), 'Reminders are not loaded; changes take effect after DSH restarts.');
      const below = await page.evaluate(() => {
        const bar = document.querySelector('[data-slate-remind] .slate-steps').getBoundingClientRect();
        const note = document.querySelector('[data-slate-remind-unloaded]').getBoundingClientRect();
        return note.top >= bar.bottom;
      });
      assert.equal(below, true, 'the note sits under the level bar');
      assert.notEqual(await sp.locator('.slate-steps').getAttribute('aria-disabled'), 'true', 'the bar stays editable');
      assert.ok((await sp.locator('.slate-step:not([disabled])').count()) > 0, 'stops stay clickable');
      await shootSettings(page, sp, join(SHOTS_DIR, 'settings-remind-unloaded-en-light.png'), '[data-slate-remind]');
      await page.context().close();
      note('M11: capabilities.remind false → editable card with the "not loaded" note');
    }

    // ================================================================ Learn UI: i18n errorCode + learned-only scope + 16k default cap
    {
      const page = await newPage({ fakeSse: true, locale: 'zh', height: 2400 });
      let rulesFixture = [
        { id: 'r.user00000001', scope: 'project', projectId: 'p5c0e7a91b2d34f60', enabled: true, type: 'pathClass', match: { glob: ['docs/**'] }, effect: { class: 'non-code' }, source: { kind: 'user' } },
        { id: 'r.repo00000001', scope: 'project', projectId: 'p5c0e7a91b2d34f60', enabled: true, type: 'pathClass', match: { glob: ['notes/**'] }, effect: { class: 'non-code' }, source: { kind: 'repo' } },
      ];
      let learnCallIndex = 0;
      let suggestionsFixture = [];
      await page.route('**/api/dsh-slate/rpc', async (route) => {
        const body = route.request().postDataJSON?.() || {};
        if (body.endpoint === 'getLearnState') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: true,
              value: {
                summary: {
                  model: { provider: 'mock', model: 'reasoning-model' },
                  monthTokens: 9747,
                  monthlyCap: 2000000,
                  appliedCount: 0,
                  suggestionCount: suggestionsFixture.length,
                  watchingCount: 0,
                  bugCount: 0,
                  lastRun: { runId: 'run-1', at: new Date().toISOString(), status: 'error', inputTokens: 9747, outputTokens: 4000, errorCode: 'MAX_TOKENS', error: 'model answer was cut off (max tokens)' },
                  running: false,
                },
                runs: [],
                bugs: [],
              },
            }),
          });
        }
        if (body.endpoint === 'getRules') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: true,
              value: { rules: rulesFixture, suggestions: suggestionsFixture, watching: [], bugs: [] },
            }),
          });
        }
        if (body.endpoint === 'learnNow') {
          learnCallIndex += 1;
          if (learnCallIndex === 1) {
            return route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                ok: true,
                value: {
                  runId: 'run-max',
                  status: 'error',
                  applied: 0,
                  suggestions: 0,
                  watching: 0,
                  batchesDone: 0,
                  inputTokens: 9747,
                  outputTokens: 4000,
                  errorCode: 'MAX_TOKENS',
                  error: 'model answer was cut off (max tokens)',
                },
              }),
            });
          }
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: true,
              value: {
                runId: 'run-partial',
                status: 'budget-cap',
                applied: 1,
                suggestions: 1,
                watching: 0,
                batchesDone: 1,
                inputTokens: 4200,
                outputTokens: 13000,
                errorCode: 'TOKEN_CAP',
                error: 'token-cap-reached',
              },
            }),
          });
        }
        return route.continue();
      });

      const sp = await openSettings(page);
      await page.evaluate((s) => window.__slateEmit(s), snapshotWith((s) => ({
        ...s,
        settings: {
          ...s.settings,
          learn: { enabled: true, frequency: 'daily', onSessionEnd: false, disableApplied: false, runInputCap: 60000, runOutputCap: 16000, monthlyCap: 2000000 },
        },
        capabilities: { ...s.capabilities, learnLlm: true, mem0ExcludesSlate: true },
        learnSummary: {
          model: { provider: 'mock', model: 'reasoning-model' },
          monthTokens: 9747,
          monthlyCap: 2000000,
          appliedCount: 0,
          suggestionCount: 0,
          watchingCount: 0,
          bugCount: 0,
          lastRun: null,
          running: false,
        },
      })));

      const learnCard = sp.locator('[data-slate-learn]');
      await learnCard.locator('[data-slate-learn-model]').waitFor({ timeout: 5000 });
      const cardText = await learnCard.innerText();
      assert.match(cardText, /16k\s*输出/, 'default output cap shows 16k');
      assert.match(cardText, /已记住\s*0/, 'manual/repo rules do not inflate 已记住 count');

      // 1. Trigger learnNow -> MAX_TOKENS shows localized Chinese copy, never raw English
      await learnCard.locator('[data-slate-learn-run]').click();
      const errAlert = learnCard.locator('.slate-error[role="alert"]');
      await errAlert.waitFor({ state: 'visible', timeout: 5000 });
      const errText = await errAlert.innerText();
      assert.match(errText, /深度思考|推理模型/, `MAX_TOKENS must show Chinese reasoning hint (got: ${errText})`);
      assert.doesNotMatch(errText, /model answer was cut off/i, 'must not expose raw English error text');

      // 1b. Second learnNow -> partial completion (batchesDone >= 1 + budget-cap) shows neutral/ok copy, NOT red error
      await learnCard.locator('[data-slate-learn-run]').click();
      const partialStatus = learnCard.locator('.slate-ok[role="status"]');
      await partialStatus.waitFor({ state: 'visible', timeout: 5000 });
      const partialText = await partialStatus.innerText();
      assert.match(partialText, /已整理部分内容/, `partial budget-cap must show neutral partial copy (got: ${partialText})`);
      assert.doesNotMatch(partialText, /整理未完成/, 'partial budget-cap must not show failure copy');

      // 2. Expand 「Slate 学到了什么」 with only manual/repo rules -> empty state, 0 items
      await learnCard.locator('[data-slate-learned-toggle]').click();
      const learnedBody = learnCard.locator('[data-slate-learned]');
      await learnedBody.waitFor({ state: 'visible', timeout: 5000 });
      await learnedBody.getByText('还没有学到的规则').waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await learnedBody.locator('.slate-learn-item').count(), 0, 'manual/repo rules must not appear in learned list');

      // 3. Add learned project rule, global rule, and project suggestion -> scope badges, human-friendly text, and reasons render
      rulesFixture = [
        ...rulesFixture,
        {
          id: 'r.lrn000000001',
          scope: 'project',
          projectId: 'p5c0e7a91b2d34f60',
          projectName: 'DemoRepo',
          enabled: true,
          type: 'pathClass',
          match: { glob: ['scripts/tmp/**'] },
          effect: { class: 'ignore' },
          note: '临时脚本目录无需触发代码测试提醒',
          source: { kind: 'learned', reason: '临时脚本目录无需触发代码测试提醒' },
        },
        {
          id: 'r.lrn000000002',
          scope: 'global',
          projectId: null,
          projectName: null,
          enabled: true,
          type: 'probeCommand',
          match: { exe: 'custom-probe' },
          effect: { probe: true },
          note: '只读探测工具失败不影响代码验证',
          source: { kind: 'learned', reason: '只读探测工具失败不影响代码验证' },
        },
      ];
      suggestionsFixture = [
        {
          id: 'cand-demo001',
          scope: 'project',
          projectId: 'p5c0e7a91b2d34f60',
          projectName: 'DemoRepo',
          status: 'suggestion',
          reason: '该项目为文档整理仓库',
          rule: { type: 'projectMode', match: { project: true }, effect: { mode: 'general' } },
        },
      ];
      await learnCard.locator('[data-slate-learned-toggle]').click();
      await learnedBody.waitFor({ state: 'hidden', timeout: 5000 });
      await learnCard.locator('[data-slate-learned-toggle]').click();
      await learnedBody.locator('.slate-learn-item').first().waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await learnedBody.locator('.slate-learn-item').count(), 3, '2 learned rules + 1 suggestion render, manual/repo filtered out');
      const learnedText = await learnedBody.innerText();
      assert.match(learnedText, /需要你点一下确认/, 'v2 confirmation section title');
      assert.match(learnedText, /好的，记住/, 'v2 remember button');
      assert.match(learnedText, /不用/, 'v2 skip button');
      assert.match(learnedText, /在 DemoRepo 里改 scripts\/tmp 文件夹时，别再提醒我“没跑测试”/, 'v2 zero-jargon pathClass headline');
      assert.match(learnedText, /把 DemoRepo 当作通用任务项目，关闭“改代码后提醒跑测试”/, 'v2 zero-jargon projectMode headline');
      assert.match(learnedText, /在所有项目里运行 custom-probe 只当查看信息，失败不报错/, 'v2 zero-jargon global probe headline');
      assert.match(learnedText, /临时脚本目录无需触发代码测试提醒/, 'learned rule reason renders');
      assert.match(learnedText, /该项目为文档整理仓库/, 'suggestion reason renders');
      assert.equal(await learnedBody.locator('[data-slate-learn-detail]').count(), 0, 'technical details collapsed by default');
      assert.doesNotMatch(learnedText, /scripts\/tmp\/\*\*/, 'raw glob hidden until technical details expanded');

      // Expand technical details on the project pathClass rule -> reveals scope & underlying rule expression
      await learnedBody.locator('[data-slate-learn-detail-toggle]').nth(1).click();
      const techDetail = learnedBody.locator('[data-slate-learn-detail]').first();
      await techDetail.waitFor({ state: 'visible', timeout: 5000 });
      const techText = await techDetail.innerText();
      assert.match(techText, /DemoRepo/, 'tech detail shows project scope');
      assert.match(techText, /pathClass\(scripts\/tmp\/\*\*\) → ignore/, 'tech detail shows underlying rule expression');

      await page.context().close();
      note('Learn UI: 16k default cap, MAX_TOKENS zh i18n copy, partial budget-cap neutral notice, v2 plain-language copy, collapsible tech details, and learned-only list scope verified');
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
      assert.equal(await page.locator('.slate-dock-text').innerText(), 'Slate · 6 sessions need you', 'five attention states + the escalated session (M8 fixture)');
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
          sess.escalated = false;
        }
        return { ...clean, m1Attention: { pendingEdits: 2, conflicts: 0, unsyncedBackfills: 0, total: 2 } };
      }));
      await page.locator('.slate-glyph.is-error').waitFor({ timeout: 3000 });
      assert.equal(await page.locator('.slate-dock-text').innerText(), '2 pending');
      await dock.click();
      await page.locator('[data-slate-overlay]').waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await page.locator('[data-slate-ov-tab]').count(), 4, 'overlay has 4 tabs');
      await page.keyboard.press('Escape');
      await page.locator('[data-slate-overlay]').waitFor({ state: 'detached', timeout: 5000 });
      note('M1 overlay smoke: m1Attention red dot, dock click opens 4-tab overlay, Escape closes, no right sidebar tab');

      // 0.2.2 (user 2026-12-05, E2): a failing Slate still handles (`failingOwned`, not escalated)
      // is neither red nor counted; one that came straight to you is. Only the failing session
      // needs you besides the stopped and escalated ones, so the short line shows it directly.
      {
        const onlyFailing = (owned) => snapshotWith((s) => setSession(setSession(setSession(setSession(s, 'ses_fx01error', { state: 'idle' }), 'ses_fx02approval', { state: 'idle' }), 'ses_fx03question', { state: 'idle' }), 'ses_fx04failing', { state: 'failing', failingOwned: owned, escalated: false }));
        const red = await page.evaluate(() => {
          const el = document.createElement('span');
          el.style.color = 'var(--dsw-alias-state-error-primary)';
          document.querySelector('.slate-dock').appendChild(el);
          const c = getComputedStyle(el).color;
          el.remove();
          return c;
        });
        const glyphColor = () => page.evaluate(() => getComputedStyle(document.querySelector('.slate-glyph')).color);
        await emit(onlyFailing(false));
        await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === '1 failing');
        await page.waitForTimeout(700);
        assert.equal(await glyphColor(), red, 'failing straight to you: red');
        await emit(onlyFailing(true));
        await page.waitForFunction(() => !/failing/i.test(document.querySelector('.slate-dock-text')?.textContent || ''));
        await page.waitForTimeout(700);
        assert.notEqual(await glyphColor(), red, 'failing Slate still handles: not red');
        assert.equal(await label(), '1 stopped', 'not counted: the next kind shows');
        note('0.2.2 E2: a failing Slate still handles is not red and not counted in the Dock; one that came straight to you is red');
        await emit(snapshotWith());
        await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === '1 error');
      }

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
    note('M10 states', 'ready / running / error / cleared / waiting / unanswered / done (+ red during the flash) / unavailable, in light, dark and reduced motion (both themes)');
    // README_SHOTS_DIR (optional): the seven dock states, zh / en × light / dark.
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
  const SHORT_KIND = { Ready: 'ready', '2 running': 'running', '1 running': 'running', '1 error': 'error', '1 to approve': 'approval', '1 for you': 'unanswered', Unavailable: 'unavailable' };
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

  // Unanswered reminder (escalation mark): short line, raise, hollow node.
  await emit(synth([['a', 'running', { escalated: true }], ['b', 'running']]));
  await text('1 for you');
  await page.waitForFunction(() => document.querySelector('.slate-dock-text')?.textContent === 'Slate · Fix login needs a look from you', null, { timeout: 2000 });
  await expectMotion('raise', 1500);
  l = await look();
  assert.equal(l.color, ref.fg);
  assert.equal(l.nodeFill, 'none');
  x17('unanswered', l);
  await shot('6-unanswered');
  await emit(synth([['a', 'running'], ['b', 'running']]));
  await text('2 running');
  await expectMotion('clear', 600);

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

/** README dock shots: the seven resting states in one language and theme, as dock-<locale>-<theme>-<state>.png. */
const README_DOCK_TEXT = {
  en: { ready: 'Ready', running: '2 running', error: 'Slate · Fix login hit an error', approval: 'Slate · Fix login needs approval', unanswered: 'Slate · Fix login needs a look from you', done: 'Slate · Fix login is done', unavailable: 'Unavailable' },
  zh: { ready: '待命', running: '2 运行', error: 'Slate · 修复登录 报错了', approval: 'Slate · 修复登录 等你审批', unanswered: 'Slate · 修复登录 要你看', done: 'Slate · 修复登录 已完成', unavailable: '状态不可用' },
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
  await emit([['a', 'running', { escalated: true }], ['b', 'running']]);
  await rest(want.unanswered);
  await shot('6-unanswered');
  await emit([['a', 'running'], ['b', 'running']]);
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
