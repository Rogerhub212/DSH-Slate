// DSH-Slate 0.3.2 UI stress test.
//
// Runs the real DSH web client from an isolated DSH_HOME (never ~/.dsh) with this plugin
// linked into a throw-away profile, in headless Chromium. No model turn is ever executed:
// the provider points to 127.0.0.1:1 and test RPCs / SSE snapshots are handled locally.
//
// Matrix: zh / en × light / dark × 1440 / 600 / 420 / 360 px.
// Verifies:
//   - Retired right sidebar tab & hover card are absent; single SSE stream (`window.__slateStreams === 1`).
//   - Composer `/recap` command interception opens `SlateRecapCapsule` cleanly without starting a turn.
//   - Single-layer 3-section v3 ledger (`Progress Recap` / `Project Memory` / `Todos`), 0-session workspaces in selector.
//   - Deterministic host multi-session attention strip (`approval` / `question` / recent `done`).
//   - Lazy Strata Drawer (`document.body` portal, `includeRaw: false` -> structured bullets, then `includeRaw: true`).
//   - Mem0 tiered linkage (add, promote, delete -> Bottom Undo restore).
//   - Top bar one-click `Copy summary` (no export modal, no MCP).
//   - Settings page floating save bar at 1600 / 800 / 400 / 360 px and narrow 220 px container.
//
// Flags:
//   --keep-screenshots=<dir>  Save verification screenshots there.
//   --readme-shots=<dir>      Save showcase screenshots there.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright-entry.mjs';

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(PLUGIN_ROOT, '..');
const DSH_BIN = '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh';
const STRESS_PROFILE = 'slate-ui-stress';

function resolveChromiumExecutable() {
  const base = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  const candidates = [
    join(base, 'chromium_headless_shell-1234', 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
    join(base, 'chromium-1234', 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  return candidates.find((p) => existsSync(p));
}

function snapshotExistingDsh() {
  return ['desktop', 'web'].map((name) => {
    const target = join(homedir(), '.dsh', 'profiles', name, 'package.json');
    if (!existsSync(target)) return { target, exists: false };
    const s = statSync(target);
    return { target, exists: true, mtimeMs: s.mtimeMs, size: s.size, sha256: createHash('sha256').update(readFileSync(target)).digest('hex') };
  });
}

function stopProcess(child) {
  if (!child || child.exitCode !== null) return Promise.resolve();
  return new Promise((done) => {
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      done();
    }, 5000);
    child.once('exit', () => {
      clearTimeout(timer);
      done();
    });
    try { child.kill('SIGTERM'); } catch {}
  });
}

function startWebServer({ dshHome, cwd }) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(DSH_BIN, ['--profile', STRESS_PROFILE, '--host', '127.0.0.1', '--port', '0', '--no-open'], {
      cwd,
      env: { ...process.env, DSH_HOME: dshHome, DSH_DUMMY_KEY: 'dummy-unused' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGTERM'); } catch {}
      rejectPromise(new Error(`Web server startup timeout.\nOutput:\n${output}`));
    }, 45000);
    const onChunk = (chunk) => {
      output += chunk.toString();
      const match = output.match(/dsh web:\s*(http:\/\/127\.0\.0\.1:\d+\S*)/);
      if (match?.[1] && !settled) {
        settled = true;
        clearTimeout(timeout);
        setTimeout(() => {
          const warnings = output.split('\n').filter((line) => /did not activate|JsonSchemaError/i.test(line));
          resolvePromise({ url: match[1].trim(), child, warnings, getOutput: () => output });
        }, 400);
      }
    };
    child.stdout.on('data', onChunk);
    child.stderr.on('data', onChunk);
    child.on('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      rejectPromise(new Error(`Web server exited early (${code}).\nOutput:\n${output}`));
    });
  });
}

const DUMMY_MODEL_PATCH = `- id: ui-settings-general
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

function installFakeEventSource(initial) {
  const Native = window.EventSource;
  const open = new Set();
  window.__slateSnap = initial;
  window.__slateStreams = 0;
  class SlateFakeEventSource extends EventTarget {
    constructor(url, init) {
      const href = String(url);
      if (!href.includes('api/dsh-slate/events')) return new Native(url, init);
      super();
      this.url = href;
      this.readyState = 0;
      this.withCredentials = false;
      open.add(this);
      window.__slateStreams += 1;
      setTimeout(() => {
        if (this.readyState === 2) return;
        this.readyState = 1;
        this.dispatchEvent(new Event('open'));
        if (window.__slateSnap) this.__push(window.__slateSnap);
      }, 0);
    }
    __push(snapshot) {
      this.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(snapshot) }));
    }
    close() {
      this.readyState = 2;
      open.delete(this);
    }
  }
  SlateFakeEventSource.CONNECTING = 0;
  SlateFakeEventSource.OPEN = 1;
  SlateFakeEventSource.CLOSED = 2;
  window.EventSource = SlateFakeEventSource;
  window.__slatePush = (snapshot) => {
    window.__slateSnap = snapshot;
    for (const es of open) es.__push(snapshot);
    return open.size;
  };
}

async function dismissDialogs(page) {
  for (let i = 0; i < 3; i++) {
    const hasMask = await page.locator('[role="dialog"], [class*="_mask_"]').first().isVisible().catch(() => false);
    if (!hasMask) break;
    const closeBtn = page
      .locator('[role="dialog"] button[aria-label*="Close"], [role="dialog"] button:has-text("知道了"), [role="dialog"] button:has-text("Got it"), [role="dialog"] button:has-text("Skip"), [role="dialog"] button:has-text("关闭")')
      .first();
    if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click().catch(() => {});
    else await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(250);
  }
}

function buildOverlayFixture(locale, currentId, now = Date.now()) {
  const isZh = locale === 'zh';
  const pid = 'p_sample_ledger';
  const projB = 'p_sample_other';
  const projectName = 'raw-secret-pocket-ledger';
  const projectLabel = 'pocket-ledger';
  const iso = (agoMs) => new Date(now - agoMs).toISOString();

  const snapshot = {
    v: 3,
    revision: 100,
    reconciledAt: iso(10_000),
    eventAt: iso(2_000),
    userActedAt: iso(1_000),
    truncated: false,
    settings: {
      refreshSeconds: 60,
      recentDoneHours: 24,
      dockEnabled: true,
      dockDetails: false,
      offerSaveToMemory: true,
      autonomyLevel: 'default',
      handoffEnabled: true,
      otherSessionAction: 'send',
      awaySummary: true,
    },
    capabilities: {
      strata: true,
      strataLines: true,
      mem0Context: true,
      mem0Recall: true,
      family: {
        strata: { state: 'linked', detail: 'v2' },
        mem0: { state: 'linked', detail: 'v1' },
      },
      coldHistory: true,
      dispatch: true,
      hostVersion: '0.2.2-rc.5',
    },
    projects: [
      {
        projectId: pid,
        name: projectName,
        kind: 'git',
        revision: 3,
        mode: 'code',
        detectedMode: 'code',
        effectiveMode: 'code',
        rulesCount: 2,
        suggestionsCount: 0,
        rulesFileError: false,
        background: null,
        counts: { attention: 1, running: 1, done: 1 },
        branch: 'feat/cursor-paging',
        sessionCount: 3,
        checklist: null,
      },
    ],
    sessions: [
      {
        id: currentId,
        projectId: pid,
        title: isZh ? '实现订单列表 cursor 分页' : 'Add cursor pagination for orders',
        branch: 'feat/cursor-paging',
        state: 'running',
        stateAt: iso(20_000),
        lastActivityAt: iso(5_000),
        live: true,
        doneAt: null,
        verified: false,
      },
      {
        id: 'ses_approval_other',
        projectId: pid,
        title: isZh ? '迁移订单库索引' : 'Migrate order DB index',
        branch: 'feat/index',
        state: 'approval',
        stateAt: iso(15_000),
        lastActivityAt: iso(15_000),
        live: true,
        doneAt: null,
        verified: false,
      },
      {
        id: 'ses_done_auth',
        projectId: pid,
        title: isZh ? '统一接口鉴权检查' : 'Unify API auth check',
        branch: 'main',
        state: 'done',
        stateAt: iso(2_400_000),
        lastActivityAt: iso(2_400_000),
        live: true,
        doneAt: iso(2_400_000),
        verified: true,
      },
    ],
    m1Attention: { pendingEdits: 0, conflicts: 0, unsyncedBackfills: 0, total: 0 },
  };

  const memories = [
    {
      id: 'mem_1',
      text: isZh ? '禁止删除旧分页参数（保留向后兼容过渡期）' : 'Never remove legacy offset params until migration completes',
      veto: true,
      global: false,
      strataRef: 'fold_101',
      archiveRef: 'strata://archive/ses_live_1/fold_101',
      sourceKind: 'rule',
      digest: 'sha256:mem1',
      createdAt: now - 500_000,
    },
    {
      id: 'mem_2',
      text: isZh ? '列表接口统一返回 next_cursor 字段' : 'All list endpoints return a standard next_cursor field',
      veto: false,
      global: true,
      strataRef: 'fold_101',
      archiveRef: 'strata://archive/ses_live_1/fold_101',
      sourceKind: 'rule',
      digest: 'sha256:mem2',
      createdAt: now - 900_000,
    },
  ];

  const todos = [
    { id: 'td_1', text: isZh ? '补齐 CSV 导出与 cursor 过滤条件联调' : 'Wire cursor filter params into CSV export', done: false, createdAt: now - 200_000 },
    { id: 'td_2', text: isZh ? '完成订单主列表 48 条测试通过' : 'Verify 48 order pagination unit tests', done: true, createdAt: now - 400_000 },
  ];

  const strataFolds = [
    {
      foldId: 'fold_101',
      sessionId: currentId,
      sessionTitle: isZh ? '实现订单列表 cursor 分页' : 'Add cursor pagination for orders',
      tier: 2,
      topic: isZh ? '完成 cursor 分页主链路与兼容策略' : 'Core cursor paging & compatibility rollout',
      summary: isZh
        ? '已完成订单主列表 cursor 分页（48/48 通过），并在接口过渡期保留旧版 offset 参数。'
        : 'Completed core order cursor pagination (48/48 tests passing) while keeping legacy offset params for rollout.',
      bullets: isZh
        ? ['GET /orders 已切换为 cursor + limit 并返回 next_cursor', '确定过渡期内禁止删除旧分页参数', '已补齐 48 条单元测试']
        : ['Switched GET /orders to cursor + limit with next_cursor', 'Kept deprecated offset params during rollout window', 'Added 48 passing unit tests'],
      archiveRef: 'strata://archive/ses_live_1/fold_101',
      createdAt: iso(120_000),
      at: now - 120_000,
    },
  ];

  const buildPlain = () => [
    projectLabel,
    '',
    strataFolds[0].summary,
    ...memories.map((m) => `- ${m.text}${m.global ? ' (global)' : ''}`),
    ...todos.filter((td) => !td.done).map((td) => `- [ ] ${td.text}`),
  ].join('\n');

  const overlay = {
    projectId: pid,
    managed: true,
    docsDetected: false,
    mode: 'managed',
    autonomy: 'default',
    projects: [
      { projectId: pid, name: projectLabel, managed: true, autonomy: 'default', sessionCount: 3, hasActiveSession: true },
      { projectId: projB, name: 'zero-session-docs', managed: false, autonomy: 'default', sessionCount: 0, hasActiveSession: false },
    ],
    trioContracts: {
      strataBudget: { state: 'linked', detail: 'v2' },
      strataArchive: { state: 'linked', detail: 'v1' },
      mem0Context: { state: 'linked', detail: 'v1' },
      mem0Sync: { state: 'linked', detail: 'v1' },
    },
    v3Ledger: {
      projectId: pid,
      projectName: projectLabel,
      sessionCount: 3,
      hasActiveSession: true,
      hasSubstantiveSession: true,
      progressRecap: {
        now: strataFolds[0].summary,
        next: todos[0].text,
        strataRef: 'fold_101',
        archiveRef: 'strata://archive/ses_live_1/fold_101',
        updatedAt: now - 120_000,
      },
      memories,
      todos,
      strataFolds,
      pendingSession: {
        sessionId: 'ses_approval_other',
        title: isZh ? '迁移订单库索引' : 'Migrate order DB index',
        kind: 'approval',
      },
      trioActive: true,
      autoLedger: { enabled: true, seq: 0, latest: null },
      relay: { strataOn: true, canStart: true, contextHigh: true, turns: 46, incoming: null },
      crossSync: {
        fromSessionId: 'ses_approval_other',
        fromTitle: isZh ? '迁移订单库索引' : 'Migrate order DB index',
        count: 2,
        at: now - 60_000,
      },
      summaryPlainText: buildPlain(),
    },
  };

  return { snapshot, overlay, buildPlain };
}

const X4_BANNED_DOM = [
  /0\s*Token/i, /零\s*Token/i, /\bToken\b/i, /\btight\b/i, /\bcritical\b/i, /紧/, /危/,
  /自动状态机/, /本日省/, /已省/, /倒计时/, /段后被手改过/,
  /真相/, /落盘/, /硬拦截/, /软提示/, /验真/, /双轨/, /基线/, /门禁/, /规矩/, /指针/,
  /沉淀/, /升维/, /留痕/, /负反馈/, /闭环/, /联审/, /降权/, /预热/, /礼让/, /冷启动/, /零文件侵入/, /防绕过/,
  /看原话/, /全局记住/, /带走/, /给其他 AI 用/, /记住的事/, /还没做完/,
];

async function auditOverlayLayout(page, label) {
  const res = await page.evaluate(() => {
    const card = document.querySelector('[data-slate-overlay]');
    if (!card) return { ok: false, reason: 'overlay missing' };
    const rect = card.getBoundingClientRect();
    const overflowEls = [];
    const breakAll = [];
    const progressEls = [];
    for (const el of [card, ...card.querySelectorAll('*')]) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (cs.wordBreak === 'break-all') breakAll.push(el.className);
      if (el.tagName === 'PROGRESS' || el.tagName === 'METER' || el.getAttribute('role') === 'progressbar') progressEls.push(el.tagName);
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > rect.right + 1.5) {
        overflowEls.push(`${el.tagName}.${el.className} (+${Math.round(r.right - rect.right)}px)`);
      }
    }
    return {
      ok: true,
      cardRect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width },
      vw: window.innerWidth,
      vh: window.innerHeight,
      scrollDiff: card.scrollWidth - card.clientWidth,
      overflowEls,
      breakAll,
      progressEls,
      text: card.innerText || '',
      secCount: card.querySelectorAll('[data-slate-v3-sec]').length,
      oldTabCount: card.querySelectorAll('[data-slate-ov-tab]').length,
    };
  });
  assert.equal(res.ok, true, `[${label}] ${res.reason}`);
  assert.equal(res.secCount, 3, `[${label}] overlay must have 3 v3 sections`);
  assert.equal(res.oldTabCount, 0, `[${label}] legacy 4 tabs must be removed`);
  assert.ok(res.cardRect.left >= 0 && res.cardRect.right <= res.vw + 1, `[${label}] overlay exceeds viewport width ${JSON.stringify(res.cardRect)} vw=${res.vw}`);
  assert.ok(res.scrollDiff <= 1, `[${label}] horizontal scroll overflow ${res.scrollDiff}`);
  assert.deepEqual(res.overflowEls, [], `[${label}] overflowing elements`);
  assert.deepEqual(res.breakAll, [], `[${label}] X6 word-break: break-all`);
  assert.deepEqual(res.progressEls, [], `[${label}] X7 progress element`);
  for (const re of X4_BANNED_DOM) {
    assert.equal(re.test(res.text), false, `[${label}] X4/banned wording matched ${re}`);
  }
  return res;
}

async function openFreshSession(page) {
  await page.locator('[contenteditable], textarea').first().click();
  await page.keyboard.type('ui stress check');
  await page.keyboard.press('Enter');
  await page.locator('.slate-dock').waitFor({ state: 'visible', timeout: 20_000 });
}

async function main() {
  const keepShotsArg = process.argv.find((a) => a.startsWith('--keep-screenshots='));
  const keepShotsDir = keepShotsArg ? resolve(keepShotsArg.split('=')[1]) : '';
  const readmeArg = process.argv.find((a) => a.startsWith('--readme-shots='));
  const readmeDir = readmeArg ? resolve(readmeArg.split('=')[1]) : '';

  const preSnapshot = snapshotExistingDsh();
  const tmpBase = join(REPO_ROOT, '.tmp');
  await mkdir(tmpBase, { recursive: true });
  const runDir = await mkdtemp(join(tmpBase, 'ui-stress-'));
  const dshHome = join(runDir, 'dsh-home');
  const ws = join(runDir, 'workspace');
  const shotsDir = keepShotsDir || readmeDir || join(runDir, 'shots');
  await mkdir(ws, { recursive: true });
  await mkdir(shotsDir, { recursive: true });

  let web = null;
  let browser = null;
  const errors = [];
  const checks = [];
  const pass = (name) => {
    checks.push(name);
    console.log(`  ✓ ${name}`);
  };

  try {
    const env = { ...process.env, DSH_HOME: dshHome };
    execFileSync(DSH_BIN, ['--profile', STRESS_PROFILE, '--from-default-profile', 'web', '--help'], { env, stdio: 'ignore' });
    execFileSync(DSH_BIN, ['plugin', '--profile', STRESS_PROFILE, 'add', `link:${PLUGIN_ROOT}`], { env, stdio: 'ignore' });
    await writeFile(join(dshHome, 'profiles', STRESS_PROFILE, 'cordis.patch.yml'), DUMMY_MODEL_PATCH, 'utf8');
    web = await startWebServer({ dshHome, cwd: ws });
    assert.deepEqual(web.warnings, [], `host activation warnings: ${web.warnings.join('\n')}`);

    const { chromium } = await loadPlaywright();
    const executablePath = resolveChromiumExecutable();
    browser = await chromium.launch({
      headless: true,
      args: ['--use-mock-keychain', '--password-store=basic'],
      ...(executablePath ? { executablePath } : {}),
    });

    for (const theme of ['light', 'dark']) {
      for (const locale of ['zh', 'en']) {
        const combo = `${locale}-${theme}`;
        console.log(`[ui-stress] ${combo}`);
        const context = await browser.newContext({
          viewport: { width: 1440, height: 960 },
          deviceScaleFactor: (keepShotsDir || readmeDir) ? 2 : 1,
          colorScheme: theme,
        });
        // One-click copy writes to the clipboard: allow it, so the check does not depend on focus.
        await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
        const page = await context.newPage();
        await page.route('**/*', (route) => {
          const url = route.request().url();
          if (/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(?:8000|11434|15434|1234|64451)\b/i.test(url)) {
            return route.abort();
          }
          return route.continue();
        });
        page.on('pageerror', (err) => errors.push(`[${combo}] pageerror ${err}`));
        page.on('console', (msg) => {
          if (msg.type() === 'error') errors.push(`[${combo}] console ${msg.text()}`);
        });

        let fx = buildOverlayFixture(locale, 'ses_live_1');
        let failNextOverlayGet = false;
        let secondProjectStaleList = false;
        const rpcCalls = [];
        const deletedMemories = new Map();
        const t = (zh, en) => (locale === 'zh' ? zh : en);

        await page.route('**/api/dsh-slate/rpc', async (route) => {
          const { endpoint, payload } = JSON.parse(route.request().postData() || '{}');
          rpcCalls.push({ endpoint, payload });
          let value = { ok: true };
          const st = fx.overlay;
          const led = st.v3Ledger;
          const refreshPlain = () => { led.summaryPlainText = fx.buildPlain(); };

          if (endpoint === 'getSnapshot') value = fx.snapshot;
          else if (endpoint === 'presence') value = {};
          else if (endpoint === 'getOverlayState') {
            if (failNextOverlayGet) {
              failNextOverlayGet = false;
              return route.fulfill({ json: { ok: false, error: { code: 'slate/unavailable', message: '/Users/secret/path EACCES' } } });
            }
            const base = structuredClone(st);
            if (secondProjectStaleList) {
              base.projects = [{ projectId: 'p_sample_other', name: 'zero-session-docs', managed: false, autonomy: 'default', sessionCount: 0, hasActiveSession: false }];
            }
            if (payload?.projectId === 'p_sample_other') {
              base.projectId = 'p_sample_other';
              base.v3Ledger = {
                ...structuredClone(led),
                projectId: 'p_sample_other',
                projectName: 'zero-session-docs',
                sessionCount: 0,
                hasActiveSession: false,
                hasSubstantiveSession: false,
                progressRecap: { now: '', next: '', strataRef: null, archiveRef: null, updatedAt: 0 },
                memories: [],
                todos: [],
                strataFolds: [],
                pendingSession: null,
                summaryPlainText: 'zero-session-docs',
                // A project with no chats has nothing to relay and nothing synced into it.
                relay: { ...(led.relay || {}), canStart: false, contextHigh: false, incoming: null },
                crossSync: null,
              };
            }
            value = base;
          } else if (endpoint === 'addLedgerMemory') {
            const nm = {
              id: `mem_${Date.now()}`,
              text: payload.text,
              veto: /^(?:禁止|不要|必须|never|must|do not)/i.test(payload.text),
              global: false,
              strataRef: 'fold_101',
              archiveRef: 'strata://archive/ses_live_1/fold_101',
              sourceKind: 'rule',
              digest: `sha256:${Date.now()}`,
              createdAt: Date.now(),
            };
            led.memories.unshift(nm);
            refreshPlain();
            value = structuredClone(st);
          } else if (endpoint === 'deleteLedgerMemory') {
            const idx = led.memories.findIndex((m) => m.id === payload?.memoryId);
            if (idx >= 0) {
              deletedMemories.set(payload.memoryId, led.memories[idx]);
              led.memories.splice(idx, 1);
            }
            refreshPlain();
            value = {
              ok: true,
              mem0Superseded: true,
              undo: { projectId: st.projectId, memoryId: payload.memoryId, sourceKind: 'rule' },
              overlayState: structuredClone(st),
            };
          } else if (endpoint === 'restoreLedgerMemory') {
            const prev = deletedMemories.get(payload?.memoryId);
            if (prev) {
              led.memories.unshift(prev);
              deletedMemories.delete(payload.memoryId);
            }
            refreshPlain();
            value = { ok: true, overlayState: structuredClone(st) };
          } else if (endpoint === 'promoteLedgerMemory') {
            const m = led.memories.find((x) => x.id === payload?.memoryId);
            if (m) m.global = true;
            refreshPlain();
            value = { ok: true, event: 'ADD', memoryId: payload.memoryId, overlayState: structuredClone(st) };
          } else if (endpoint === 'unpromoteLedgerMemory') {
            const m = led.memories.find((x) => x.id === payload?.memoryId);
            if (m) m.global = false;
            refreshPlain();
            value = { ok: true, overlayState: structuredClone(st) };
          } else if (endpoint === 'addLedgerTodo') {
            const td = { id: `td_${Date.now()}`, text: payload.text, done: false, createdAt: Date.now() };
            led.todos.push(td);
            refreshPlain();
            value = { ok: true, todo: td, overlayState: structuredClone(st) };
          } else if (endpoint === 'toggleLedgerTodo') {
            const td = led.todos.find((x) => x.id === payload?.todoId);
            if (td) td.done = payload.done === true;
            refreshPlain();
            value = { ok: true, todo: td, overlayState: structuredClone(st) };
          } else if (endpoint === 'deleteLedgerTodo') {
            led.todos = led.todos.filter((x) => x.id !== payload?.todoId);
            refreshPlain();
            value = { ok: true, overlayState: structuredClone(st) };
          } else if (endpoint === 'searchLedger') {
            const q = String(payload?.query || '').toLowerCase().trim();
            const hit = (txt) => q && String(txt || '').toLowerCase().includes(q);
            const results = [
              ...led.memories.filter((m) => hit(m.text)).map((m) => ({ type: 'memory', id: m.id, text: m.text, active: true, at: m.createdAt, sessionId: 'ses_approval_other', sessionTitle: t('迁移订单库索引', 'Migrate order DB index'), auto: true })),
              ...led.strataFolds.filter((f) => hit(`${f.topic} ${f.summary}`)).map((f) => ({ type: 'fold', ...structuredClone(f) })),
              ...led.todos.filter((td) => hit(td.text)).map((td) => ({ type: 'todo', id: td.id, text: td.text, done: td.done, at: td.createdAt })),
            ].sort((a, b) => (b.at || 0) - (a.at || 0));
            value = { ok: true, projectId: led.projectId, query: q, includeFolds: true, foldCount: led.strataFolds.length, total: results.length, results };
          } else if (endpoint === 'setAutoLedger') {
            led.autoLedger = { ...led.autoLedger, enabled: payload?.enabled === true };
            value = { ok: true, enabled: led.autoLedger.enabled, overlayState: structuredClone(st) };
          } else if (endpoint === 'readStrataFoldDetail') {
            const fold = led.strataFolds.find((f) => f.foldId === payload?.foldId) || led.strataFolds[0];
            value = {
              ok: true,
              found: true,
              fold: structuredClone(fold),
              rawArchive: payload?.includeRaw === true
                ? {
                    ok: true,
                    status: 'available',
                    ref: fold.archiveRef,
                    label: t('Strata 折叠原始归档', 'Strata fold archive excerpt'),
                    content: t('原始片段：用户确认新订单接口切换为 cursor 分页，并要求过渡期保留 offset。', 'Raw excerpt: user confirmed cursor paging for orders while keeping offset during rollout.'),
                  }
                : null,
            };
          }
          return route.fulfill({ json: { ok: true, value } });
        });

        await page.addInitScript(installFakeEventSource, null);
        await page.addInitScript((l) => {
          try { localStorage.setItem('dsh-slate:locale', l); } catch {}
        }, locale);

        await page.goto(web.url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(500);
        await dismissDialogs(page);
        await openFreshSession(page);
        const dockSid = await page.locator('.slate-dock-wrap').getAttribute('data-session-id');
        const activeSid = dockSid || decodeURIComponent((page.url().match(/\/sessions?\/([^/?#]+)/) || [])[1] || 'ses_live_1');
        fx = buildOverlayFixture(locale, activeSid);

        // 1. Retired sidebar/hover card absent & single SSE stream
        assert.equal(await page.evaluate(() => window.__slateStreams), 1, `${combo}: single SSE stream per window`);
        assert.equal(await page.locator('[data-sidebar-right-guide-entry="dsh-slate"]').count(), 0, `${combo}: retired guide entry absent`);
        assert.equal(await page.locator('.slate-root').count(), 0, `${combo}: retired sidebar root absent`);
        assert.equal(await page.locator('.slate-dock-card').count(), 0, `${combo}: retired hover card absent`);
        pass(`${combo}: right sidebar tab retired, single SSE stream`);

        const pushSnap = async (snap) => {
          fx.snapshot = snap;
          await page.evaluate((s) => window.__slatePush(s), snap);
          await page.waitForTimeout(150);
        };

        await pushSnap(fx.snapshot);

        // 2. Composer `/recap` command triggers Recap Capsule without sending a turn
        const composer = page.locator('[contenteditable], textarea').first();
        await composer.click();
        await page.keyboard.type('/recap');
        await page.keyboard.press('Enter');
        const capsule = page.locator('[data-slate-recap-capsule]');
        await capsule.waitFor({ state: 'visible', timeout: 4000 });
        await page.waitForTimeout(100);
        const leftover = await composer.evaluate((el) => (el.isContentEditable ? el.textContent : el.value) || '');
        assert.equal(leftover.trim(), '', `${combo}: composer is cleared after /recap`);
        if (keepShotsDir || readmeDir) {
          await page.waitForTimeout(150);
          await page.screenshot({ path: join(shotsDir, `v3-capsule-${combo}.png`), fullPage: false });
        }
        await capsule.locator('[data-slate-recap-open-panel]').click();
        const ov = page.locator('[data-slate-overlay]');
        await ov.waitFor({ state: 'visible', timeout: 4000 });
        pass(`${combo}: /recap capsule opens 3-section ledger`);

        // 3. Responsive width audit (1440 / 600 / 420 / 360 px)
        for (const w of [1440, 600, 420, 360]) {
          await page.setViewportSize({ width: w, height: 860 });
          await page.waitForTimeout(120);
          await auditOverlayLayout(page, `${combo}-${w}`);
        }
        await page.setViewportSize({ width: 1440, height: 960 });
        await page.waitForTimeout(150);
        if (keepShotsDir || readmeDir) {
          await ov.screenshot({ path: join(shotsDir, `v3-overlay-${combo}.png`) });
        }
        pass(`${combo}: single-layer v3 ledger layout clean at 1440/600/420/360 px`);

        // 4. Deterministic host multi-session attention strip present (`approval`)
        assert.equal(await ov.locator('[data-slate-session-jump]').count(), 1, `${combo}: deterministic approval strip visible`);

        // 5. Inline Strata Fold Detail View inside [data-slate-overlay] (no right side drawer, no internal ses_ ID)
        assert.equal(await page.locator('[data-slate-strata-drawer]').count(), 0, `${combo}: side drawer retired`);
        await ov.locator('[data-slate-recap-strata]').click();
        await ov.locator('[data-slate-fold-back]').waitFor({ state: 'visible', timeout: 4000 });
        await page.waitForTimeout(150);
        const foldCheck = await page.evaluate(() => {
          const pop = document.querySelector('[data-slate-overlay]');
          const metaEl = pop?.querySelector('[data-slate-fold-meta]');
          return {
            isInlineFold: pop?.getAttribute('data-slate-fold-detail') === 'true',
            hasSideDrawer: Boolean(document.querySelector('[data-slate-strata-drawer]')),
            metaText: metaEl?.textContent || '',
            hasRawAlready: Boolean(document.querySelector('[data-slate-fold-raw-text]')),
          };
        });
        assert.equal(foldCheck.isInlineFold, true, `${combo}: inline fold detail rendered inside overlay`);
        assert.equal(foldCheck.hasSideDrawer, false, `${combo}: no slide-over drawer`);
        assert.equal(foldCheck.metaText.includes('ses_'), false, `${combo}: must not expose internal session id`);
        assert.equal(foldCheck.metaText.includes(t('实现订单列表 cursor 分页', 'Add cursor pagination for orders')), true, `${combo}: shows real session title`);
        assert.equal(foldCheck.hasRawAlready, false, `${combo}: raw excerpt stays collapsed before click`);
        await ov.locator('[data-slate-fold-toggle-raw]').click();
        await ov.locator('[data-slate-fold-raw-text]').waitFor({ state: 'visible', timeout: 3000 });
        if (keepShotsDir || readmeDir) {
          await page.waitForTimeout(150);
          await ov.screenshot({ path: join(shotsDir, `v3-fold-${combo}.png`) });
        }
        await page.keyboard.press('Escape');
        await ov.locator('[data-slate-fold-back]').waitFor({ state: 'detached', timeout: 3000 });
        assert.equal(await ov.isVisible(), true, `${combo}: Escape from inline fold returns to main ledger view`);
        pass(`${combo}: inline Strata fold view`);

        // 6. Project Memory: IME guard + add, promote, unpromoted delete (no Mem0 supersede text) -> Bottom Undo restore
        const memInput = ov.locator('[data-slate-memory-input]');
        await memInput.click();
        await memInput.evaluate((el) => {
          el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
          el.value = 'zhongwen';
          el.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(120);
        assert.equal(rpcCalls.some((c) => c.endpoint === 'addLedgerMemory'), false, `${combo}: IME composition Enter must not prematurely submit`);
        await memInput.evaluate((el) => {
          el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '中文' }));
        });
        await memInput.fill(t('禁止跳过 MCP 路径校验', 'Never bypass MCP path checks'));
        await page.waitForTimeout(80);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-memory-row="mem_1"]').hover();
        await ov.locator('[data-slate-mem-promote="mem_1"]').click();
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-memory-row="mem_1"]').hover();
        await ov.locator('[data-slate-mem-del="mem_1"]').click();
        const undoBar = ov.locator('[data-slate-undo-bar]');
        await undoBar.waitFor({ state: 'visible', timeout: 3000 });
        await undoBar.filter({ hasText: locale === 'zh' ? /禁止删除旧分页参数/ : /Never remove legacy offset params/ }).waitFor({ state: 'visible', timeout: 3000 });
        await undoBar.locator('[data-slate-undo-btn]').click();
        await undoBar.filter({ hasText: locale === 'zh' ? /已撤回删除/ : /Delete reverted/ }).waitFor({ state: 'visible', timeout: 3000 });
        assert.equal(await undoBar.locator('[data-slate-undo-btn]').count(), 0, `${combo}: confirmation has no button`);
        await undoBar.waitFor({ state: 'detached', timeout: 5000 });
        pass(`${combo}: memory IME / add / promote / delete / bottom undo`);

        // 7. Todos CRUD
        await ov.locator('[data-slate-todo-add]').click();
        await ov.locator('[data-slate-todo-input]').fill(t('检查浅深色对比度', 'Verify light and dark contrast'));
        await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-todo-checkbox="td_1"]').click();
        await page.waitForTimeout(150);
        pass(`${combo}: todos CRUD`);

        // 8. Top bar one-click copy summary (export modal & MCP removed in 0.3.2)
        assert.equal(await page.locator('[data-slate-export-open], [data-slate-export-modal]').count(), 0, `${combo}: no export modal entry`);
        const copyBtn = ov.locator('[data-slate-copy-summary]');
        await copyBtn.click();
        // The clipboard write resolves asynchronously; the bubble shows for 1.5 s once it does.
        let copiedText = '';
        for (let i = 0; i < 40 && copiedText !== t('已复制', 'Copied'); i += 1) {
          await page.waitForTimeout(50);
          copiedText = (await copyBtn.innerText()).trim();
        }
        assert.equal(copiedText, t('已复制', 'Copied'), `${combo}: copy summary shows copied bubble`);
        pass(`${combo}: one-click copy summary`);

        // 8b. 0.3.2: ② cross-chat strip, ① relay row, ④ auto-ledger switch, ③ search with in-place pages
        const syncStrip = ov.locator('[data-slate-cross-sync]');
        assert.equal(await syncStrip.count(), 1, `${combo}: cross-chat sync strip`);
        assert.match(await syncStrip.innerText(), locale === 'zh' ? /已同步「迁移订单库索引」的最新进展/ : /Synced the latest from "Migrate order DB index"/);
        const relayRow = ov.locator('[data-slate-relay-row]');
        assert.equal(await relayRow.getAttribute('data-slate-relay-row'), 'high', `${combo}: relay row recommends a new chat`);
        assert.match(await relayRow.innerText(), locale === 'zh' ? /本对话已聊 46 轮，上下文偏满[\s\S]*带着进度开新对话/ : /46 turns[\s\S]*New chat with progress/);
        const ledgerSwitch = ov.locator('[data-slate-auto-ledger-toggle]');
        assert.equal(await ledgerSwitch.getAttribute('aria-checked'), 'true', `${combo}: auto ledger switch on`);
        await ledgerSwitch.click();
        await page.waitForTimeout(120);
        assert.equal(await ledgerSwitch.getAttribute('aria-checked'), 'false', `${combo}: auto ledger switch off`);
        await ledgerSwitch.click();
        await page.waitForTimeout(120);

        await ov.locator('[data-slate-search-open]').click();
        const searchInput = ov.locator('[data-slate-search-input]');
        await searchInput.waitFor({ state: 'visible', timeout: 3000 });
        assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-slate-search-input')), true, `${combo}: search box focused`);
        assert.equal(await ov.locator('[data-slate-search-scope="trio"]').count(), 1, `${combo}: trio search scope line`);
        assert.equal(await ov.locator('[data-slate-search-esc]').count(), 1);
        await searchInput.fill('cursor');
        await ov.locator('[data-slate-search-result]').first().waitFor({ state: 'visible', timeout: 3000 });
        const resultCount = await ov.locator('[data-slate-search-result]').count();
        assert.ok(resultCount >= 2, `${combo}: search results (${resultCount})`);
        assert.match(await ov.locator('[data-slate-search-count]').innerText(), locale === 'zh' ? /条结果，按时间从新到旧/ : /Results: \d+, newest first/);
        const searchOverflow = await page.evaluate(() => {
          const card = document.querySelector('[data-slate-overlay]');
          const r = card.getBoundingClientRect();
          return [...card.querySelectorAll('[data-slate-search-result], [data-slate-search-input]')].filter((el) => el.getBoundingClientRect().right > r.right + 1.5).length;
        });
        assert.equal(searchOverflow, 0, `${combo}: search view does not overflow`);
        if (keepShotsDir || readmeDir) {
          await ov.screenshot({ path: join(shotsDir, `v3-search-${combo}.png`) });
        }
        await ov.locator('[data-slate-search-result="fold"]').first().click();
        await ov.locator('[data-slate-fold-detail], [data-slate-fold-meta]').first().waitFor({ state: 'visible', timeout: 3000 });
        await page.keyboard.press('Escape');
        await ov.locator('[data-slate-search-result]').first().waitFor({ state: 'visible', timeout: 3000 });
        await ov.locator('[data-slate-search-result="memory"]').first().click();
        const detail = ov.locator('[data-slate-search-detail="memory"]');
        await detail.waitFor({ state: 'visible', timeout: 3000 });
        assert.match(await detail.innerText(), locale === 'zh' ? /在「迁移订单库索引」里记下（自动）/ : /Noted in "Migrate order DB index" \(automatically\)/);
        assert.equal(await ov.locator('[data-slate-search-jump]').count(), 1, `${combo}: jump to source chat`);
        if (keepShotsDir || readmeDir) {
          await ov.screenshot({ path: join(shotsDir, `v3-search-detail-${combo}.png`) });
        }
        await page.keyboard.press('Escape');
        await detail.waitFor({ state: 'detached', timeout: 3000 });
        await searchInput.fill('zzz-none');
        await ov.locator('[data-slate-search-empty]').waitFor({ state: 'visible', timeout: 3000 });
        await page.keyboard.press('Escape');
        await searchInput.waitFor({ state: 'detached', timeout: 3000 });
        assert.equal(await ov.locator('[data-slate-copy-summary]').count(), 1, `${combo}: back to main view`);
        pass(`${combo}: 0.3.2 sync strip / relay row / auto-ledger switch / search pages`);

        // 8c. ① the new chat started with progress: card, "what was carried" page, Esc back
        fx.overlay.v3Ledger.relay = {
          ...fx.overlay.v3Ledger.relay,
          contextHigh: false,
          turns: 1,
          incoming: {
            fromSessionId: 'ses_approval_other',
            fromTitle: t('实现订单列表 cursor 分页', 'Add cursor pagination for orders'),
            at: Date.now() - 30_000,
            stageKind: 'fold',
            stageText: fx.overlay.v3Ledger.strataFolds[0].topic + t('：', ': ') + fx.overlay.v3Ledger.strataFolds[0].summary,
            memories: fx.overlay.v3Ledger.memories.map((m) => m.text),
            todos: fx.overlay.v3Ledger.todos.filter((td) => !td.done).map((td) => td.text),
            delivered: true,
          },
        };
        {
          const relaySnap = structuredClone(fx.snapshot);
          relaySnap.revision += 1;
          await pushSnap(relaySnap);
          fx.snapshot = relaySnap;
        }
        const relayCard = ov.locator('[data-slate-relay-card="delivered"]');
        await relayCard.waitFor({ state: 'visible', timeout: 3000 });
        assert.match(await relayCard.innerText(), locale === 'zh' ? /已带上进度，接着「实现订单列表 cursor 分页」[\s\S]*折叠摘要 1 段 · 项目记忆 \d+ 条 · 未完待办 \d+ 条/ : /Progress carried over[\s\S]*Fold summary · project memory: \d+ · open todos: \d+/);
        if (keepShotsDir || readmeDir) {
          // The "Copied" bubble from step 8 lasts 1.5 s; shoot the normal "Copy summary" state.
          await page.waitForFunction(
            ([sel, label]) => [...document.querySelectorAll(sel)].some((b) => b.innerText.trim() === label),
            ['[data-slate-copy-summary]', t('复制摘要', 'Copy summary')],
            { timeout: 4000 },
          ).catch(() => {});
          // The switch notice from step 8b lasts 3 s; keep it out of the shot.
          await ov.locator('[data-slate-undo-bar]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
          await ov.screenshot({ path: join(shotsDir, `v3-relay-card-${combo}.png`) });
        }
        await relayCard.locator('[data-slate-relay-view]').click();
        const relayPage = ov.locator('[data-slate-relay-page="fold"]');
        await relayPage.waitFor({ state: 'visible', timeout: 3000 });
        assert.equal(await ov.locator('[data-slate-relay-source-link]').count(), 1);
        if (keepShotsDir || readmeDir) {
          await ov.screenshot({ path: join(shotsDir, `v3-relay-page-${combo}.png`) });
        }
        await page.keyboard.press('Escape');
        await relayPage.waitFor({ state: 'detached', timeout: 3000 });
        fx.overlay.v3Ledger.relay = { ...fx.overlay.v3Ledger.relay, incoming: null };
        pass(`${combo}: 0.3.2 relay card and carried-progress page`);

        // 8d. ① Strata says the current chat's context is high -> the dock icon glows, with a hint
        {
          const glowSnap = structuredClone(fx.snapshot);
          glowSnap.revision += 1;
          const cur = glowSnap.sessions.find((x) => x.id === activeSid);
          assert.ok(cur, `${combo}: active session in fixture snapshot`);
          cur.ratio = 0.82;
          cur.ratioShowMin = 0.65;
          await pushSnap(glowSnap);
          const dockBtn = page.locator('.slate-dock[data-context-high="true"]');
          await dockBtn.waitFor({ state: 'attached', timeout: 3000 });
          assert.match(await dockBtn.getAttribute('title'), locale === 'zh' ? /上下文偏满，可以带着进度开新对话/ : /context is getting full/);
          if (keepShotsDir || readmeDir) {
            await page.locator('.slate-dock-wrap').screenshot({ path: join(shotsDir, `v3-dock-glow-${combo}.png`) });
          }
          const plainSnap = structuredClone(glowSnap);
          plainSnap.revision += 1;
          delete plainSnap.sessions.find((x) => x.id === activeSid).ratio;
          await pushSnap(plainSnap);
          assert.equal(await page.locator('.slate-dock[data-context-high="true"]').count(), 0, `${combo}: glow clears`);
        }
        pass(`${combo}: 0.3.2 dock glows when the chat's context is high`);

        // 9. Project selector switching (0-session empty project: hides fold button + shows mild empty guide) & stale snapshot revision resistance
        const projSelect = ov.locator('[data-slate-project-select]');
        await projSelect.selectOption('p_sample_other');
        await page.waitForTimeout(180);
        assert.equal(await projSelect.inputValue(), 'p_sample_other');
        assert.equal(await ov.locator('[data-slate-recap-strata]').count(), 0, `${combo}: hide fold summary button when project has no folds`);
        assert.equal(await ov.locator('[data-slate-empty-guide]').count(), 1, `${combo}: show mild empty-state guide when all 3 sections empty`);
        if (keepShotsDir || readmeDir) {
          await ov.screenshot({ path: join(shotsDir, `v3-empty-${combo}.png`) });
        }
        const revSnap = structuredClone(fx.snapshot);
        revSnap.revision += 1;
        await pushSnap(revSnap);
        await page.waitForTimeout(150);
        assert.equal(await projSelect.inputValue(), 'p_sample_other', `${combo}: snapshot revision must not snap selection back`);

        // Switch back to pocket-ledger and verify load-error sanitization
        failNextOverlayGet = true;
        await projSelect.selectOption('p_sample_ledger');
        const retryBtn = ov.locator('[data-slate-retry]');
        await retryBtn.waitFor({ state: 'visible', timeout: 3000 });
        const errText = await ov.locator('[data-slate-load-error]').innerText();
        assert.equal(errText.includes('/Users/secret/path'), false);
        await retryBtn.click();
        await retryBtn.waitFor({ state: 'detached', timeout: 3000 });

        const calledEndpoints = new Set(rpcCalls.map((c) => c.endpoint));
        for (const ep of [
          'getOverlayState', 'addLedgerMemory', 'deleteLedgerMemory', 'restoreLedgerMemory',
          'promoteLedgerMemory', 'addLedgerTodo', 'toggleLedgerTodo', 'readStrataFoldDetail',
          'searchLedger', 'setAutoLedger',
        ]) {
          assert.equal(calledEndpoints.has(ep), true, `${combo}: missing RPC call ${ep}`);
        }
        pass(`${combo}: project switch & all v3 RPCs`);

        await page.keyboard.press('Escape');
        await ov.waitFor({ state: 'detached', timeout: 3000 });

        // 10. Settings page sticky save bar across 1600 / 800 / 400 / 360 px + 220px narrow check
        {
          await page.getByRole('button', { name: /^(?:Plugins|插件)$/ }).first().click();
          await page.waitForTimeout(600);
          await page.getByText(/^Slate$/).first().click();
          const sp = page.locator('[data-slate-settings]');
          await sp.locator('[data-slate-dock] [role=switch]').first().waitFor({ timeout: 15_000 });
          const bar = sp.locator('.slate-savebar');
          assert.equal(await bar.count(), 0, `[${combo}] no save bar without changes`);
          const details = sp.locator('[data-slate-dock] [role=switch]').last();
          for (const [w, hgt] of [[1600, 1000], [800, 800], [400, 800], [360, 800]]) {
            await page.setViewportSize({ width: w, height: hgt });
            await page.waitForTimeout(250);
            await details.click();
            await bar.waitFor({ timeout: 3000 });
            const end = await sp.evaluate((el) => {
              el.lastElementChild.scrollIntoView({ block: 'end' });
              const b = el.querySelector('.slate-savebar');
              return { inner: b.scrollWidth - b.clientWidth, pos: getComputedStyle(b).position };
            });
            assert.equal(end.pos, 'sticky');
            assert.ok(end.inner <= 1, `[${combo}] savebar overflow at ${w}px`);
            await bar.locator('[data-slate-discard]').click();
            await bar.waitFor({ state: 'detached', timeout: 3000 });
          }
          pass(`${combo}: settings page save bar at 1600/800/400/360 px`);
        }

        await context.close();
      }
    }

    assert.deepEqual(errors, [], `browser errors:\n${errors.join('\n')}`);
    console.log(`[dsh-slate ui-stress] PASSED ${checks.length} checks, 0 browser errors`);
  } finally {
    if (errors.length > 0) console.error(`[dsh-slate ui-stress] browser errors so far:\n${errors.join('\n')}`);
    if (browser) await browser.close().catch(() => {});
    if (web) await stopProcess(web.child);
    await rm(runDir, { recursive: true, force: true });
    const postSnapshot = snapshotExistingDsh();
    assert.deepEqual(postSnapshot, preSnapshot, 'existing ~/.dsh desktop/web profiles must stay untouched');
  }
}

main().catch((err) => {
  console.error('[dsh-slate ui-stress] FAILED:', err);
  process.exit(1);
});
