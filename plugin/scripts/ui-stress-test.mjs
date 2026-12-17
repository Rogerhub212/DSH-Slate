// DSH-Slate 0.3.0 UI stress test (PR-M1-C).
//
// Runs the real DSH web client from an isolated DSH_HOME (never ~/.dsh) with this plugin
// linked into a throw-away profile, in headless Chromium. No model turn is ever executed:
// the provider points to 127.0.0.1:1 and test RPCs / SSE snapshots are handled locally.
//
// Matrix: zh / en × light / dark × 1400 / 600 / 420 / 360 px.
// Verifies:
//   - Retired right sidebar tab is absent (0 `.slate-root`, 0 `sidebar-right-guide-entry="dsh-slate"`).
//   - Single SSE stream (`window.__slateStreams === 1`).
//   - 4-second handoff light toast pill (`sl-handoff-toast`), click-through & auto-hide.
//   - 4-tab 440px Status Bar Overlay (Overview / Docs / Rules / Ecosystem):
//       all 12 M1 RPCs, full-doc preview modal, diff/quote expand, undo conflict notice,
//       zero horizontal overflow, X4/X6/X7 gates, and 0 console/page errors.
//   - Settings page floating save bar at 1600 / 800 / 400 / 360 px.
//
// Flags:
//   --keep-screenshots=<dir>  Save verification screenshots there.
//   --readme-shots=<dir>      Capture clean synthetic README showcase shots (zh/en × light/dark).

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
      try {
        child.kill('SIGKILL');
      } catch {}
      done();
    }, 5000);
    child.once('exit', () => {
      clearTimeout(timer);
      done();
    });
    try {
      child.kill('SIGTERM');
    } catch {}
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
      try {
        child.kill('SIGTERM');
      } catch {}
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
  const projectName = 'raw-secret-pocket-ledger';
  const projectLabel = 'Project ledger';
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
      remind: { enabled: false, level: 'standard', custom: false, envOverride: null, types: {}, loopThreshold: 3, maxRepeats: 2 },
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
      remind: false,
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
        counts: { attention: 1, running: 2, done: 1 },
        branch: 'feat/cursor-paging',
        sessionCount: 4,
        checklist: null,
        reminderLog: [],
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
        line2: { kind: 'todo', text: isZh ? '补齐导出分页参数' : 'Wire cursor param into export' },
        doneAt: null,
        escalated: false,
        verified: false,
        failingOwned: false,
      },
      {
        id: 'ses_export_csv',
        projectId: pid,
        title: isZh ? '导出 CSV 报表' : 'Export CSV report',
        branch: 'feat/csv',
        state: 'running',
        stateAt: iso(60_000),
        lastActivityAt: iso(30_000),
        live: true,
        line2: { kind: 'progress', text: isZh ? '调整表头字段顺序' : 'Updating CSV column order' },
        doneAt: null,
        escalated: false,
        verified: false,
        failingOwned: false,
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
        line2: { kind: 'evidence', text: '48/48 PASS · npm test' },
        doneAt: iso(2_400_000),
        escalated: false,
        verified: true,
        failingOwned: false,
      },
    ],
  };

  const overlay = {
    projectId: pid,
    managed: true,
    docsDetected: true,
    autonomy: 'default',
    expectedPassCount: 48,
    doc: {
      version: 1,
      spec: [
        {
          id: 'sp_1',
          text: isZh ? 'GET /orders 改为接收 cursor 与 limit，返回 next_cursor' : 'GET /orders accepts cursor and limit and returns next_cursor',
          source: 'user',
          status: 'active',
          sourceRef: 'msg_2c1a',
          quote: isZh ? '订单列表一律走 cursor 分页，过渡期先兼容一版 offset。' : 'Use cursor paging for orders, keeping offset temporarily during rollout.',
        },
        {
          id: 'sp_0',
          text: isZh ? '订单列表默认按 page/offset 返回' : 'Orders list defaults to page/offset parameters',
          source: 'user',
          status: 'superseded',
        },
      ],
      context: [
        {
          id: 'cx_1',
          text: isZh ? '实体统一叫「订单」，接口返回 next_cursor 字段' : 'Always refer to entities as orders and return next_cursor',
          source: 'user',
          status: 'active',
        },
      ],
      decision: [
        {
          id: 'dc_1',
          text: isZh ? '新列表接口不再默认使用 offset 分页' : 'New list endpoints must not default to offset paging',
          source: 'user',
          status: 'active',
          sourceRef: 'msg_19b0',
          quote: isZh ? '深翻页性能差，新接口都切到 cursor。' : 'Deep offset scans are too slow; switch new endpoints to cursor.',
        },
      ],
      progress: [
        {
          id: 'pr_1',
          text: isZh ? '第 2 阶段：cursor 分页主链路已完成（48/48 通过）' : 'Phase 2: core cursor paging done (48/48 PASS)',
          source: 'model',
          status: 'active',
        },
      ],
      contextMeta: {
        verifyCmd: 'npm test',
        expectedPassCount: 48,
        terms: isZh ? ['订单', 'cursor 分页', 'next_cursor'] : ['order', 'cursor paging', 'next_cursor'],
        notes: isZh ? '示例项目 pocket-ledger 演示数据' : 'Synthetic sample project pocket-ledger',
      },
    },
    edits: [
      {
        id: 'ed_pending_1',
        at: now - 40_000,
        status: 'pending',
        op: 'update:spec',
        targetPath: 'SPEC',
        source: 'model',
        sourceKind: isZh ? '用户原话确认' : 'User quote',
        sourceRef: 'msg_2c1a',
        quote: isZh ? '导出 CSV 也要带上 cursor 过滤条件，别落单了。' : 'Include the cursor filter on CSV export as well.',
        summary: isZh ? 'CSV 导出沿用 cursor 过滤条件' : 'Apply cursor filter to CSV export',
        delLines: [isZh ? 'CSV 导出按全量最近 7 天筛选' : 'CSV export filters last 7 days unconditionally'],
        addLines: [isZh ? 'CSV 导出复用 cursor 过滤条件' : 'CSV export reuses cursor filter parameters'],
      },
      {
        id: 'ed_pending_2',
        at: now - 70_000,
        status: 'pending',
        op: 'add:context',
        targetPath: 'CONTEXT',
        source: 'model',
        sourceKind: isZh ? '用户原话确认' : 'User quote',
        sourceRef: 'msg_2c1b',
        quote: isZh ? '测试命令先不改。' : 'Keep existing test script.',
        summary: isZh ? '补充旧脚本兼容说明' : 'Add legacy script compatibility note',
        delLines: [],
        addLines: [isZh ? '保留现有校验命令入口' : 'Keep existing verification script entry'],
      },
      {
        id: 'ed_applied_ok',
        at: now - 180_000,
        status: 'applied',
        op: 'add:decision',
        targetPath: 'DECISION',
        source: 'model',
        sourceKind: isZh ? '自动记录' : 'Auto record',
        sourceRef: 'msg_19b0',
        quote: isZh ? '深翻页性能差，新接口都切到 cursor。' : 'Deep offset scans are too slow; switch new endpoints to cursor.',
        summary: isZh ? '记下不再默认用 offset 的决定' : 'Record decision against default offset',
        delLines: [],
        addLines: [isZh ? '新列表接口不再默认使用 offset 分页' : 'New list endpoints must not default to offset paging'],
      },
      {
        id: 'ed_applied_conflict',
        at: now - 420_000,
        status: 'applied',
        op: 'update:progress',
        targetPath: 'PROGRESS',
        source: 'model',
        sourceKind: isZh ? '自动记录' : 'Auto record',
        sourceRef: 'run_48',
        quote: '48/48 PASS · npm test',
        summary: isZh ? '更新第 2 阶段验证结果' : 'Update phase 2 verification count',
        delLines: ['46/46 PASS'],
        addLines: ['48/48 PASS · npm test'],
        simulateUndoConflict: true,
      },
    ],
    handoffs: [
      {
        id: 'ho_1',
        projectId: pid,
        sessionId: currentId,
        sessionTitle: isZh ? '实现订单列表 cursor 分页' : 'Add cursor pagination for orders',
        at: now - 90_000,
        backfilled: true,
        backfillNote: isZh ? '距上次记录已过 26 小时，已自动补齐最近一次提交进展。' : 'More than 24h since last update; auto-filled recent commit progress.',
        synced: false,
        archiveRef: 'strata://archive/ses_live_1/f1',
        items: [
          { section: 'spec', text: isZh ? '订单列表走 cursor 分页，返回 next_cursor' : 'Orders use cursor paging and return next_cursor', sourceTag: 'Spec' },
          { section: 'decision', text: isZh ? '新接口不再默认使用 offset' : 'Do not default new endpoints to offset', sourceTag: 'Decision' },
          { section: 'progress', text: isZh ? '已补齐：核心分页逻辑 48/48 通过' : 'Auto-fill: core paging 48/48 PASS', sourceTag: isZh ? '自动补齐' : 'Backfill' },
        ],
      },
    ],
    rules: [
      { id: 'r_1', text: isZh ? '接口变更未确认前不要删除旧参数' : 'Keep deprecated query params until migration is confirmed', active: true, source: 'manual', createdAt: now - 500_000 },
      { id: 'r_2', text: isZh ? '修改查询路由后补跑 npm test' : 'Rerun npm test after changing query routes', active: true, source: 'model', createdAt: now - 900_000 },
    ],
    injections: [
      {
        id: 'inj_1',
        sessionId: currentId,
        kind: 'handoff',
        summary: isZh ? '开场交接：cursor 分页与 48 个通过记录' : 'Handoff: cursor paging & 48 passing checks',
        body: isZh ? '[Slate 自动交接] 实体统一叫「订单」；列表接口用 cursor 分页。' : '[Slate auto-handoff] Use entity name order and cursor pagination.',
        reason: isZh ? '新对话开场带入' : 'First-turn handoff',
        muted: false,
        at: now - 90_000,
      },
      {
        id: 'inj_2',
        sessionId: currentId,
        kind: 'stale',
        summary: isZh ? '改了 src/orders/list.ts 后还没有重跑测试' : 'Changed src/orders/list.ts without rerunning tests',
        body: isZh ? '[Slate 自动提醒] 改动了查询逻辑，收尾前记得再跑一次 npm test。' : '[Slate auto-reminder] Rerun npm test before finishing query changes.',
        reason: isZh ? '改后未重测' : 'Changed after test pass',
        muted: false,
        at: now - 150_000,
      },
    ],
    conflicts: [
      {
        conflictId: 'cf_orders_list',
        file: 'src/orders/list.ts',
        sessions: [
          { sessionId: currentId, title: isZh ? '实现订单列表 cursor 分页' : 'Add cursor pagination', at: now - 60_000 },
          { sessionId: 'ses_export_csv', title: isZh ? '导出 CSV 报表' : 'Export CSV report', at: now - 120_000 },
        ],
      },
    ],
    projects: [
      { projectId: pid, name: projectLabel, managed: true, autonomy: 'default' },
    ],
    mutedRules: [
      { key: 'reason:demo-suppressed', reason: 'demo-suppressed', kind: 'reminder', summary: isZh ? '旧脚本示例提示' : 'Legacy script reminder', at: now - 300_000 },
    ],
    recurringRules: [
      {
        ruleId: 'r_1',
        text: isZh ? '接口变更未确认前不要删除旧参数' : 'Keep deprecated query params until migration is confirmed',
        count: 2,
        promoted: null,
      },
    ],
    promotedMem0Rules: {},
    trioStats: { archiveLinksCount: 2, supersededSyncedCount: 1, promotedRulesCount: 0 },
    trioContracts: {
      strataBudget: { state: 'linked', detail: 'v2' },
      strataArchive: { state: 'linked', detail: 'v1' },
      mem0Context: { state: 'linked', detail: 'v1' },
      mem0Sync: { state: 'linked', detail: 'v1' },
    },
  };

  snapshot.m1Attention = { pendingEdits: 2, conflicts: 1, unsyncedBackfills: 1, total: 4 };
  return { snapshot, overlay };
}

const X4_BANNED_DOM = [
  /0\s*Token/i, /零\s*Token/i, /\bToken\b/i, /\btight\b/i, /\bcritical\b/i, /紧/, /危/,
  /自动状态机/, /本日省/, /已省/, /倒计时/, /段后被手改过/, /真相/, /落盘/, /硬拦截/, /软提示/,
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
      tabCount: card.querySelectorAll('[data-slate-ov-tab]').length,
    };
  });
  assert.equal(res.ok, true, `[${label}] ${res.reason}`);
  assert.equal(res.tabCount, 4, `[${label}] overlay must have 4 tabs`);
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

async function runReadmeShots({ page, overlay, pushSnap, setTab, shotsDir, combo, t }) {
  await mkdir(shotsDir, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 820 });
  const pushToastSnap = async () => {
    const s = structuredClone(overlay.snapshot);
    s.revision += 1;
    s.latestHandoff = {
      id: 'ho_toast_shot',
      projectId: overlay.overlay.projectId,
      projectLabel: 'Project ledger',
      sessionId: 'ses_shot',
      at: new Date().toISOString(),
      backfilled: false,
    };
    await pushSnap(s);
  };

  // Capture handoff toast pill above dock before opening overlay
  await pushToastSnap();
  await page.locator('[data-slate-handoff-toast]').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(200);
  const toastClip = await page.evaluate(() => {
    const wrap = document.querySelector('.slate-dock-wrap');
    const toast = document.querySelector('[data-slate-handoff-toast]');
    const wr = wrap.getBoundingClientRect();
    const tr = toast.getBoundingClientRect();
    const left = Math.max(0, Math.min(wr.left, tr.left) - 14);
    const top = Math.max(0, tr.top - 14);
    const right = Math.max(wr.right, tr.right) + 14;
    const bottom = wr.bottom + 12;
    return { x: left, y: top, width: right - left, height: bottom - top };
  });
  await page.screenshot({ path: join(shotsDir, `05-handoff-toast-${combo}.png`), clip: toastClip });

  // Open overlay -> Overview / Docs / Rules / Ecosystem
  await page.locator('[data-slate-handoff-toast]').click();
  await page.locator('[data-slate-overlay]').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(300);

  const mapName = { overview: '01-overlay-overview', docs: '02-overlay-docs', rules: '03-overlay-rules', eco: '04-overlay-links' };
  for (const tab of ['overview', 'docs', 'rules', 'eco']) {
    await setTab(tab);
    if (tab === 'docs') {
      await page.locator('[data-slate-toggle-diff="ed_pending_1"]').click();
      await page.waitForTimeout(150);
    }
    if (tab === 'rules') {
      await page.locator('[data-slate-toggle-inj="inj_1"]').click();
      await page.waitForTimeout(150);
    }
    await auditOverlayLayout(page, `readme-${combo}-${tab}`);
    await page.locator('[data-slate-overlay]').screenshot({ path: join(shotsDir, `${mapName[tab]}-${combo}.png`) });
  }

  // Full-doc preview modal
  await page.locator('[data-slate-overlay] .sl-ov-foot button').first().click();
  await page.locator('[data-slate-doc-modal]').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(200);
  await page.locator('.sl-ov-modal').screenshot({ path: join(shotsDir, `10-doc-modal-${combo}.png`) });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  void t;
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
  const shotsDir = keepShotsDir || join(runDir, 'shots');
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
          deviceScaleFactor: readmeDir ? 2 : 1,
          colorScheme: theme,
        });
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
        const t = (zh, en) => (locale === 'zh' ? zh : en);

        await page.route('**/api/dsh-slate/rpc', async (route) => {
          const { endpoint, payload } = JSON.parse(route.request().postData() || '{}');
          rpcCalls.push({ endpoint, payload });
          let value = { ok: true };
          const st = fx.overlay;
          if (endpoint === 'getSnapshot') value = fx.snapshot;
          else if (endpoint === 'presence') value = {};
          else if (endpoint === 'getOverlayState') {
            if (failNextOverlayGet) {
              failNextOverlayGet = false;
              return route.fulfill({ json: { ok: false, error: { code: 'slate/unavailable', message: '/Users/secret/path EACCES' } } });
            }
            const base = structuredClone(st);
            if (!readmeDir) {
              const projB = 'p_sample_other';
              base.projects = secondProjectStaleList
                ? [{ projectId: projB, name: 'Project other', managed: true, autonomy: 'default' }]
                : [
                    { projectId: st.projectId, name: 'Project ledger', managed: true, autonomy: 'default' },
                    { projectId: projB, name: 'Project other', managed: true, autonomy: 'auto' },
                  ];
              if (payload?.projectId === projB) {
                base.projectId = projB;
                base.autonomy = 'auto';
                base.edits = [];
                base.conflicts = [];
                base.handoffs = [];
                base.rules = [];
                base.injections = [];
              }
            }
            value = base;
          } else if (endpoint === 'approvePendingEdit') {
            const ed = st.edits.find((e) => e.id === payload?.editId);
            if (ed) ed.status = 'applied';
            value = { ok: true, doc: st.doc, edit: ed };
          } else if (endpoint === 'rejectPendingEdit') {
            const ed = st.edits.find((e) => e.id === payload?.editId);
            if (ed) ed.status = 'rejected';
            value = { ok: true, edit: ed };
          } else if (endpoint === 'undoDocEdit') {
            const ed = st.edits.find((e) => e.id === payload?.editId);
            if (ed?.simulateUndoConflict) {
              ed.status = 'conflict';
              value = { ok: false, reason: 'conflict', targetPath: ed.targetPath, expectedHash: 'ab12cd34', currentHash: 'ef98ab76' };
            } else {
              if (ed) ed.status = 'undone';
              value = { ok: true, doc: st.doc, undoneEdit: ed };
            }
          } else if (endpoint === 'syncBackfill') {
            const ho = st.handoffs.find((h) => !payload?.handoffId || h.id === payload.handoffId);
            if (ho) ho.synced = true;
            value = { ok: true, handoff: ho, doc: st.doc };
          } else if (endpoint === 'setAutonomy') {
            st.autonomy = payload?.autonomy || 'default';
            value = { ok: true, projectId: st.projectId, autonomy: st.autonomy };
          } else if (endpoint === 'resolveFileConflict') {
            st.conflicts = st.conflicts.filter((c) => c.conflictId !== payload?.conflictId);
            value = { ok: true, dismissals: [] };
          } else if (endpoint === 'addManualRule') {
            const nr = { id: `r_m_${Date.now()}`, text: payload.text, active: true, source: 'manual', createdAt: Date.now() };
            st.rules.push(nr);
            value = { ok: true, rules: st.rules };
          } else if (endpoint === 'toggleRule') {
            const r = st.rules.find((x) => x.id === payload?.ruleId);
            if (r) r.active = Boolean(payload?.active);
            value = { ok: true, rule: r, rules: st.rules };
          } else if (endpoint === 'muteInjection') {
            const inj = st.injections.find((x) => x.id === payload?.injectionId);
            if (inj) inj.muted = Boolean(payload?.muted);
            value = { ok: true, injection: inj };
          } else if (endpoint === 'promoteInjectionToRule') {
            const inj = st.injections.find((x) => x.id === payload?.injectionId);
            const r = { id: `r_p_${Date.now()}`, text: payload?.text || inj?.body || 'Rule', active: true, source: 'manual' };
            if (inj) inj.promotedRuleId = r.id;
            st.rules.push(r);
            value = { ok: true, rule: r, injection: inj };
          } else if (endpoint === 'reinjectReminder') {
            value = { ok: true };
          } else if (endpoint === 'acknowledgeExternalEdits') {
            assert.ok(Array.isArray(payload?.items) && payload.items.length === 1 && payload.items[0].expectedHash === 'sha256:ext_ui_1');
            st.externalEdits = [];
            value = { ok: true, externalEdits: [], ackedRelPaths: ['docs/SPEC.md'], mismatchedRelPaths: [] };
          } else if (endpoint === 'inspectStrataArchive') {
            assert.equal(payload?.projectId, st.projectId, `${combo}: inspectStrataArchive requires active projectId`);
            value = {
              ok: true,
              status: 'available',
              ref: payload?.archiveRef,
              label: locale === 'zh' ? '分页策略讨论归档' : 'Pagination decision archive',
              content: locale === 'zh' ? '摘要：确认列表分页切换为 cursor。' : 'Summary: confirmed cursor pagination for list endpoints.',
              partial: false,
            };
          } else if (endpoint === 'promoteRuleToMem0') {
            assert.equal(payload?.confirmedByUser, true, `${combo}: promoteRuleToMem0 requires confirmedByUser: true`);
            assert.ok(typeof payload?.expectedTextDigest === 'string' && payload.expectedTextDigest.startsWith('d_'), `${combo}: promoteRuleToMem0 must send expectedTextDigest`);
            st.promotedMem0Rules = st.promotedMem0Rules || {};
            st.promotedMem0Rules[payload.ruleId] = { event: 'ADD', at: Date.now() };
            for (const g of st.recurringRules || []) {
              if (g.ruleId === payload.ruleId) g.promoted = { event: 'ADD', at: Date.now() };
            }
            st.trioStats = st.trioStats || { archiveLinksCount: 0, supersededSyncedCount: 0, promotedRulesCount: 0 };
            st.trioStats.promotedRulesCount += 1;
            value = { ok: true, event: 'ADD', ruleId: payload.ruleId };
          } else if (endpoint === 'setMutePolicy') {
            if (payload?.muted === false) {
              st.mutedRules = (st.mutedRules || []).filter((m) => m.key !== payload.key);
            }
            value = { ok: true, key: payload?.key, muted: Boolean(payload?.muted), mutedRules: st.mutedRules || [] };
          } else if (endpoint === 'previewRepoDocsInit') {
            // Simulate a repo with NO root PROGRESS.md so server normalizes initial keep-root -> migrate-to-docs (P1 #5a)
            const progStrat = 'migrate-to-docs';
            const agentsPol = payload?.agentsPolicy === 'append-pointer' ? 'append-pointer' : 'untouched';
            value = {
              ok: true,
              projectId: st.projectId,
              initToken: 'slinit_ui_stress_token_1',
              draftDigest: 'sha256:ui_digest_1',
              scan: { detectedVerifyCmd: 'npm test', detectedFiles: ['package.json', 'AGENTS.md'] },
              conflicts: { agentsPolicy: agentsPol, agentsFiles: ['AGENTS.md'], progressStrategy: progStrat, hasRootProgressMd: false, existingNonEmptyFiles: [] },
              estimate: { estimatedChars: 420, estimatedTokens: 105, fileCount: 5, migratedItems: 4, openQuestions: [locale === 'zh' ? '补齐项目目标说明' : 'Confirm project goal'] },
              paths: { spec: 'docs/SPEC.md', context: 'docs/CONTEXT.md', decision: 'docs/adr', progress: 'docs/PROGRESS.md', rules: 'docs/RULES.md' },
              sections: [
                { key: 'spec', relPath: 'docs/SPEC.md', count: 1, preview: '# Project Specification\n- Goal: cursor paging' },
                { key: 'context', relPath: 'docs/CONTEXT.md', count: 1, preview: '# Project Context\n- Verify command: `npm test`' },
              ],
            };
          } else if (endpoint === 'commitRepoDocsInit') {
            await new Promise((r) => setTimeout(r, 250));
            assert.equal(payload?.progressStrategy, 'migrate-to-docs', `${combo}: commitRepoDocsInit must submit normalized preview progressStrategy`);
            st.docsDetected = true;
            st.docsPaths = { spec: 'docs/SPEC.md', context: 'docs/CONTEXT.md', decision: 'docs/adr', progress: 'docs/PROGRESS.md', rules: 'docs/RULES.md' };
            st.externalEdits = [{ relPath: 'docs/SPEC.md', section: 'spec', kind: 'modified', currentHash: 'sha256:ext_ui_1' }];
            value = {
              ok: true,
              projectId: st.projectId,
              paths: st.docsPaths,
              writtenFiles: ['docs/.slate.json', 'docs/SPEC.md', 'docs/CONTEXT.md', 'docs/PROGRESS.md', 'docs/RULES.md'],
              openQuestions: [],
              docsDetected: true,
            };
          }
          return route.fulfill({ json: { ok: true, value } });
        });

        await page.addInitScript(installFakeEventSource, null);
        await page.addInitScript((l) => {
          try {
            localStorage.setItem('dsh-slate:locale', l);
          } catch {}
        }, locale);

        await page.goto(web.url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(500);
        await dismissDialogs(page);
        await openFreshSession(page);
        const dockSid = await page.locator('.slate-dock-wrap').getAttribute('data-session-id');
        const activeSid = dockSid || decodeURIComponent((page.url().match(/\/sessions?\/([^/?#]+)/) || [])[1] || 'ses_live_1');
        fx = buildOverlayFixture(locale, activeSid);

        // 1. Verify retired right-sidebar tab & retired hover card are completely gone & single SSE stream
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
        const setTab = async (tab) => {
          await page.locator(`[data-slate-ov-tab="${tab}"]`).click();
          await page.waitForTimeout(150);
        };

        await pushSnap(fx.snapshot);
        assert.equal(await page.locator('.slate-glyph.is-error').count(), 1, `${combo}: m1Attention turns dock glyph red`);

        if (readmeDir) {
          await runReadmeShots({ page, overlay: fx, pushSnap, setTab, shotsDir: readmeDir, combo, t });
          pass(`${combo}: README screenshots captured`);
          await context.close();
          continue;
        }

        // 2. 4-second handoff light toast pill: appears on fresh handoff with sanitized label, auto-hides after ~4s
        const toastSnap = structuredClone(fx.snapshot);
        toastSnap.revision += 1;
        toastSnap.latestHandoff = {
          id: 'ho_toast_1',
          projectId: fx.overlay.projectId,
          projectLabel: 'Project ledger',
          sessionId: 'ses_live_1',
          at: new Date().toISOString(),
          backfilled: false,
        };
        await pushSnap(toastSnap);
        const toast = page.locator('[data-slate-handoff-toast]');
        await toast.waitFor({ state: 'visible', timeout: 3000 });
        const toastText = await toast.innerText();
        assert.ok(toastText.includes('Project ledger'), `${combo}: toast uses sanitized label`);
        assert.equal(toastText.includes('raw-secret-pocket-ledger'), false, `${combo}: toast must not expose raw snapshot name`);
        await page.waitForTimeout(4300);
        assert.equal(await toast.count(), 0, `${combo}: handoff toast disappears after 4s`);

        // Second fresh handoff -> click toast opens overlay directly
        const toastSnap2 = structuredClone(toastSnap);
        toastSnap2.revision += 1;
        toastSnap2.latestHandoff = {
          id: 'ho_toast_2',
          projectId: fx.overlay.projectId,
          projectLabel: 'Project ledger',
          sessionId: 'ses_live_1',
          at: new Date().toISOString(),
          backfilled: false,
        };
        await pushSnap(toastSnap2);
        await toast.waitFor({ state: 'visible', timeout: 3000 });
        await toast.click();
        const ov = page.locator('[data-slate-overlay]');
        await ov.waitFor({ state: 'visible', timeout: 3000 });
        pass(`${combo}: 4s handoff light toast + click-to-open overlay`);

        // 3. Responsive width audit (1440 / 600 / 420 / 360 px across all 4 tabs)
        for (const w of [1440, 600, 420, 360]) {
          await page.setViewportSize({ width: w, height: 860 });
          await page.waitForTimeout(150);
          for (const tab of ['overview', 'docs', 'rules', 'eco']) {
            await setTab(tab);
            await auditOverlayLayout(page, `${combo}-${w}-${tab}`);
          }
        }
        await page.setViewportSize({ width: 1440, height: 960 });
        pass(`${combo}: 4 tabs layout clean at 1440/600/420/360 px`);

        // 4. End-to-end interactive flows covering all 12 M1 RPCs
        await setTab('overview');
        await ov.locator('[data-slate-open-archive="strata://archive/ses_live_1/f1"]').click();
        const archiveModal = page.locator('[data-slate-archive-modal]');
        await archiveModal.waitFor({ state: 'visible', timeout: 3000 });
        await archiveModal.locator('[data-slate-archive-content]').waitFor({ state: 'visible', timeout: 3000 });
        await page.keyboard.press('Escape');
        await archiveModal.waitFor({ state: 'detached', timeout: 3000 });

        await ov.locator('[data-slate-approve-edit="ed_pending_1"]').click();
        await page.waitForTimeout(200);
        await ov.locator('[data-slate-reject-edit="ed_pending_2"]').click();
        await page.waitForTimeout(200);
        await ov.locator('[data-slate-resolve-conflict="cf_orders_list:ack"]').click();
        await page.waitForTimeout(200);
        await ov.locator('[data-slate-sync-backfill="ho_1"]').click();
        await page.waitForTimeout(200);
        assert.equal(await ov.locator('[data-slate-ov-attention]').count(), 0, `${combo}: attention card cleared after resolving all 3 items`);

        await setTab('docs');
        await ov.locator('[data-slate-autonomy="confirm"]').click();
        await page.waitForTimeout(200);
        await ov.locator('[data-slate-toggle-diff="ed_applied_ok"]').click();
        await ov.locator('[data-slate-undo-edit="ed_applied_conflict"]').click();
        await ov.locator('[data-slate-undo-conflict="ed_applied_conflict"]').waitFor({ state: 'visible', timeout: 3000 });
        await ov.locator('[data-slate-undo-edit="ed_applied_ok"]').click();
        await page.waitForTimeout(200);

        const fullDocBtn = ov.locator('[data-slate-open-full-docs]');
        await fullDocBtn.focus();
        await fullDocBtn.click();
        const modal = page.locator('[data-slate-doc-modal]');
        await modal.waitFor({ state: 'visible', timeout: 3000 });
        await page.waitForTimeout(100);
        const modalCheck = await page.evaluate(() => {
          const bd = document.querySelector('[data-slate-doc-modal]');
          const r = bd?.getBoundingClientRect();
          const modalBox = bd?.querySelector('.sl-ov-modal');
          const bg = modalBox ? getComputedStyle(modalBox).backgroundColor : '';
          return {
            inBody: bd?.parentElement === document.body,
            left: r?.left ?? -1,
            top: r?.top ?? -1,
            width: r?.width ?? 0,
            height: r?.height ?? 0,
            vw: window.innerWidth,
            vh: window.innerHeight,
            darkAttr: document.body.hasAttribute('data-ds-dark-theme'),
            bg,
            focused: Boolean(bd?.contains(document.activeElement)),
          };
        });
        assert.equal(modalCheck.inBody, true, `${combo}: doc modal portaled to document.body`);
        assert.ok(modalCheck.left <= 1 && modalCheck.top <= 1, `${combo}: backdrop starts at viewport origin`);
        assert.ok(Math.abs(modalCheck.width - modalCheck.vw) <= 2 && Math.abs(modalCheck.height - modalCheck.vh) <= 2, `${combo}: backdrop covers full viewport`);
        assert.equal(modalCheck.darkAttr, theme === 'dark', `${combo}: body dark theme attribute matches`);
        const bgMatch = modalCheck.bg.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
        assert.ok(bgMatch, `${combo}: modal background color resolved (${modalCheck.bg})`);
        const bgLum = (Number(bgMatch[1]) + Number(bgMatch[2]) + Number(bgMatch[3])) / 3;
        if (theme === 'dark') assert.ok(bgLum < 90, `${combo}: dark theme modal surface is dark (${modalCheck.bg})`);
        else assert.ok(bgLum > 190, `${combo}: light theme modal surface is light (${modalCheck.bg})`);
        assert.equal(modalCheck.focused, true, `${combo}: modal moves focus inside on open`);
        await page.evaluate(() => {
          const dlg = document.querySelector('[data-slate-doc-modal] .sl-ov-modal');
          const focusables = [...dlg.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
          focusables[focusables.length - 1]?.focus();
        });
        await page.keyboard.press('Tab');
        const wrappedForward = await page.evaluate(() => {
          const dlg = document.querySelector('[data-slate-doc-modal] .sl-ov-modal');
          const focusables = [...dlg.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
          return document.activeElement === focusables[0];
        });
        assert.equal(wrappedForward, true, `${combo}: Tab from last modal control wraps to first`);
        await page.keyboard.press('Shift+Tab');
        const wrappedBackward = await page.evaluate(() => {
          const dlg = document.querySelector('[data-slate-doc-modal] .sl-ov-modal');
          const focusables = [...dlg.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
          return document.activeElement === focusables[focusables.length - 1];
        });
        assert.equal(wrappedBackward, true, `${combo}: Shift+Tab from first modal control wraps to last`);
        await modal.locator('.sl-ov-modal-title').click();
        await page.waitForTimeout(100);
        assert.equal(await modal.count(), 1, `${combo}: inside-click keeps modal open`);
        assert.equal(await ov.count(), 1, `${combo}: inside-click on portaled modal keeps overlay open`);
        await modal.locator('[data-slate-modal-sec="decision"]').click();
        await page.waitForTimeout(100);
        await page.keyboard.press('Escape');
        await modal.waitFor({ state: 'detached', timeout: 3000 });
        await page.waitForTimeout(100);
        const restoredToOverlay = await page.evaluate(() => Boolean(document.querySelector('[data-slate-overlay]')?.contains(document.activeElement)));
        assert.equal(restoredToOverlay, true, `${combo}: closing modal restores focus to overlay trigger`);

        await setTab('rules');
        await ov.locator('[data-slate-promote-mem0="r_1"]').click();
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-unmute-policy="reason:demo-suppressed"]').click();
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-toggle-inj="inj_1"]').click();
        assert.equal(await ov.locator('[data-slate-mute-inj="inj_1"]').count(), 0, `${combo}: handoff log entry must not expose mute button`);
        await ov.locator('[data-slate-reinject="inj_1"]').click();
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-promote-inj="inj_1"]').click();
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-toggle-inj="inj_2"]').click();
        await ov.locator('[data-slate-mute-inj="inj_2"]').click();
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-add-rule-input]').fill(t('保持向后兼容字段', 'Keep backwards compatible field'));
        await ov.locator('[data-slate-add-rule-btn]').click();
        await page.waitForTimeout(150);
        await ov.locator('[data-slate-toggle-rule="r_1"]').click();
        await page.waitForTimeout(150);

        await setTab('eco');
        assert.ok((await ov.innerText()).includes('DSH-Strata'));
        assert.ok((await ov.innerText()).includes('DSH-Mem0'));
        await ov.locator('[data-slate-eco-contracts]').waitFor({ state: 'visible', timeout: 3000 });
        assert.equal(await ov.locator('[data-slate-stat-promoted]').innerText(), '1', `${combo}: promoted count reflects user Mem0 promotion`);
        await ov.locator('[data-slate-eco-init-wizard]').click();
        const initModal = page.locator('[data-slate-init-modal]');
        await initModal.waitFor({ state: 'visible', timeout: 3000 });
        await initModal.locator('[data-slate-init-confirm]').click();
        await page.keyboard.press('Escape');
        assert.equal(await initModal.count(), 1, `${combo}: Escape does not close init modal while writing`);
        await initModal.waitFor({ state: 'detached', timeout: 3000 });

        await setTab('docs');
        const extCard = ov.locator('[data-slate-external-edits]');
        await extCard.waitFor({ state: 'visible', timeout: 3000 });
        await ov.locator('[data-slate-ack-external-edits]').click();
        await extCard.waitFor({ state: 'detached', timeout: 3000 });
        assert.ok((await ov.locator('[data-slate-open-init-wizard]').count()) === 1, `${combo}: docs tab has init wizard trigger`);

        const calledEndpoints = new Set(rpcCalls.map((c) => c.endpoint));
        for (const ep of [
          'getOverlayState', 'approvePendingEdit', 'rejectPendingEdit', 'resolveFileConflict', 'syncBackfill',
          'setAutonomy', 'undoDocEdit', 'reinjectReminder', 'promoteInjectionToRule',
          'muteInjection', 'addManualRule', 'toggleRule', 'previewRepoDocsInit', 'commitRepoDocsInit', 'acknowledgeExternalEdits',
          'inspectStrataArchive', 'promoteRuleToMem0', 'setMutePolicy',
        ]) {
          assert.equal(calledEndpoints.has(ep), true, `${combo}: missing RPC call ${ep}`);
        }
        assert.equal(calledEndpoints.has('getOverlayState'), true);

        // Round-2 Item 6 & Item 8 browser regressions:
        // (a) Switch from toast project A -> project B manually, bump snapshot.revision, ensure selection stays on B
        const projSelect = ov.locator('.sl-ov-proj-select');
        await projSelect.waitFor({ state: 'visible', timeout: 3000 });
        await projSelect.selectOption('p_sample_other');
        await page.waitForTimeout(200);
        assert.equal(await projSelect.inputValue(), 'p_sample_other', `${combo}: switched to Project other`);
        const revSnap = structuredClone(fx.snapshot);
        revSnap.revision += 1;
        await pushSnap(revSnap);
        await page.waitForTimeout(150);
        assert.equal(await projSelect.inputValue(), 'p_sample_other', `${combo}: snapshot revision must not snap back to toast initialProjectId`);

        // (b) When stale overlayState.projects lacks project A, clicking toast for A still switches to A
        secondProjectStaleList = true;
        await projSelect.selectOption('p_sample_other');
        await page.waitForTimeout(150);
        await page.keyboard.press('Escape');
        await ov.waitFor({ state: 'detached', timeout: 3000 });
        const toastSnap3 = structuredClone(revSnap);
        toastSnap3.revision += 1;
        toastSnap3.latestHandoff = {
          id: 'ho_toast_3',
          projectId: fx.overlay.projectId,
          projectLabel: 'Project ledger',
          sessionId: 'ses_live_1',
          at: new Date().toISOString(),
          backfilled: false,
        };
        secondProjectStaleList = false;
        await pushSnap(toastSnap3);
        await toast.waitFor({ state: 'visible', timeout: 3000 });
        await toast.click();
        await ov.waitFor({ state: 'visible', timeout: 3000 });
        await page.waitForTimeout(200);
        assert.equal(await ov.locator('.sl-ov-proj-select').inputValue(), fx.overlay.projectId, `${combo}: toast opens requested project even past stale project cache`);

        // (c) When refresh after an action fails, hide stale cards & show Retry button, and never leak raw err.message
        failNextOverlayGet = true;
        await setTab('docs');
        await ov.locator('[data-slate-autonomy="auto"]').click();
        const retryBtn = ov.locator('[data-slate-retry]');
        await retryBtn.waitFor({ state: 'visible', timeout: 3000 });
        const errBoxText = await ov.locator('[data-slate-load-error]').innerText();
        assert.equal(errBoxText.includes('/Users/secret/path'), false, `${combo}: load error must not leak path`);
        assert.equal(await ov.locator('[data-slate-pending-edit], [data-slate-undo-edit]').count(), 0, `${combo}: stale doc cards hidden during loadError`);
        await retryBtn.click();
        await retryBtn.waitFor({ state: 'detached', timeout: 3000 });

        pass(`${combo}: full M1 overlay interactions & full-doc modal`);

        await page.keyboard.press('Escape');
        await ov.waitFor({ state: 'detached', timeout: 3000 });

        // 5. Settings page sticky save bar across 1600 / 800 / 400 / 360 px
        {
          await page.getByRole('button', { name: 'Plugins' }).first().click();
          await page.waitForTimeout(600);
          await page.getByText(/^Slate$/).first().click();
          const sp = page.locator('[data-slate-settings]');
          await sp.locator('.slate-segment').first().waitFor({ timeout: 15_000 });
          const bar = sp.locator('.slate-savebar');
          assert.equal(await bar.count(), 0, `[${combo}] no save bar without changes`);
          const seconds = sp.locator('[data-slate-refresh] [role=radio]');
          for (const [w, hgt] of [[1600, 1000], [800, 800], [400, 800], [360, 800]]) {
            await page.setViewportSize({ width: w, height: hgt });
            await page.waitForTimeout(300);
            await seconds.first().click();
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
          // Narrow container check simulating Timeline sidebar open (viewport 1280px, container 220px)
          await page.setViewportSize({ width: 1280, height: 900 });
          await page.waitForTimeout(200);
          const activeStop = sp.locator('[data-slate-remind] .slate-step[data-level="active"]');
          if ((await activeStop.count()) > 0 && !(await activeStop.isDisabled())) {
            await activeStop.click();
          }
          const manualToggle = sp.locator('[data-slate-learn-manual-toggle]');
          if ((await manualToggle.count()) > 0 && (await manualToggle.getAttribute('aria-expanded')) !== 'true') {
            await manualToggle.click();
          }
          await seconds.first().click();
          await bar.waitFor({ timeout: 3000 });
          await sp.evaluate((el) => {
            const parent = el.parentElement;
            if (parent) {
              parent.dataset.prevWidth = parent.style.width || '';
              parent.dataset.prevMaxWidth = parent.style.maxWidth || '';
              parent.style.width = '220px';
              parent.style.maxWidth = '220px';
            }
          });
          await page.waitForTimeout(200);
          const narrowCheck = await sp.evaluate((el) => {
            const pr = el.getBoundingClientRect();
            const overflows = [];
            for (const child of el.querySelectorAll('.slate-card, .slate-segments, .slate-segment, .slate-steps, .slate-step, .slate-savebar, .slate-learn-manual, .slate-learn-manual-btns, .slate-wake-row')) {
              const cs = getComputedStyle(child);
              if (cs.display === 'none' || cs.visibility === 'hidden') continue;
              const cr = child.getBoundingClientRect();
              if (cr.width > 0 && cr.right > pr.right + 1.5) {
                overflows.push(`${child.className} (+${Math.round(cr.right - pr.right)}px)`);
              }
              if (child.classList.contains('slate-segment') && child.scrollWidth > child.clientWidth + 1) {
                overflows.push(`segment-truncated(${child.textContent?.trim()}: ${child.scrollWidth}>${child.clientWidth})`);
              }
            }
            return { scrollDiff: el.scrollWidth - el.clientWidth, overflows };
          });
          assert.ok(narrowCheck.scrollDiff <= 1, `[${combo}] narrow 220px settings scroll overflow: ${narrowCheck.scrollDiff}`);
          assert.deepEqual(narrowCheck.overflows, [], `[${combo}] narrow 220px settings child overflows`);
          await sp.evaluate((el) => {
            const parent = el.parentElement;
            if (parent) {
              parent.style.width = parent.dataset.prevWidth || '';
              parent.style.maxWidth = parent.dataset.prevMaxWidth || '';
            }
          });
          await bar.locator('[data-slate-discard]').click();
          await bar.waitFor({ state: 'detached', timeout: 3000 });
          pass(`${combo}: settings page save bar at 1600/800/400/360 px`);
        }

        await context.close();
      }
    }

    assert.deepEqual(errors, [], `browser errors:\n${errors.join('\n')}`);
    console.log(`[dsh-slate ui-stress] PASSED ${checks.length} checks, 0 browser errors`);
  } finally {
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
