/**
 * Integration tests for DSH-Slate 0.3.2 features:
 * - Zero-session host workspaces in project selector without path leaks
 * - Unified 3-section v3Ledger (recap / memory / todo)
 * - strata/fold-landed scrubbed summary persistence + handoff/brief relay + lazy Strata Drawer raw archive fetch
 * - Mem0 tiered linkage (promote / unpromote / delete slate/decision-superseded / undo restore)
 * - Default-OFF read-only .slate/brief.md sync toggle
 * - Deterministic host multi-session strip (approval / question / recent done only)
 * - Forbidden word & banned colloquialism audit across src/ and locale/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createSlateEngine } from '../index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { buildHandoffBrief } from '../src/handoff/brief.js';
import { BRIEF_REL_PATH } from '../src/docs/repo-docs.js';

const ROOT = resolve(import.meta.dirname, '..');

function makeHarness(tmpDir, { nowStart = 1_800_000_000_000, workspaces = [], strataArchive = null, mem0Sync = null } = {}) {
  let t = nowStart;
  const hooks = new Map();
  const emitted = [];
  const wsList = [...workspaces];
  const services = {
    workspaceRegistry: { list: () => wsList },
    ...(strataArchive ? { strataArchive } : {}),
    ...(mem0Sync ? { mem0Sync } : {}),
  };
  const ctx = {
    get: (name) => services[name],
    on: (name, fn) => {
      hooks.set(name, fn);
      return () => hooks.delete(name);
    },
    emit: (name, payload) => emitted.push({ name, payload }),
  };
  const engine = createSlateEngine(ctx, {
    dshHome: join(tmpDir, 'dsh-home'),
    getSettings: () => ({ ...DEFAULT_SETTINGS }),
    now: () => t,
    setTimer: () => null,
  });
  engine.mountHooks(ctx);
  return {
    engine,
    hooks,
    emitted,
    wsList,
    advance(ms) { t += ms; },
    close() { engine.dispose(); },
  };
}

test('0.3.2 v3-ledger: 0-session workspaces, strata/fold-landed relay, Mem0 promote/supersede/undo, todo, deterministic strip, and brief sync', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-v3-'));
  try {
    const repoA = join(dir, 'project-alpha');
    const repoZero = join(dir, 'zero-session-beta');
    mkdirSync(repoA, { recursive: true });
    mkdirSync(repoZero, { recursive: true });

    const archiveCalls = [];
    const promoteCalls = [];
    const strataArchive = {
      version: 1,
      exists(sessionId, archiveId) {
        return { ok: true, status: 'available', sessionId, archiveId };
      },
      async get(sessionId, archiveId) {
        const ref = `strata://archive/${sessionId}/${archiveId}`;
        archiveCalls.push(ref);
        return { ok: true, status: 'available', content: `Raw excerpt for ${ref}` };
      },
    };
    const mem0Sync = {
      version: 1,
      available: () => true,
      async promoteRule(payload) {
        promoteCalls.push(payload);
        return { ok: true, event: 'ADD', id: `mem0-${promoteCalls.length}` };
      },
    };

    const h = makeHarness(dir, {
      workspaces: [
        { id: 'ws-a', path: repoA, sessionIds: ['sess-a1'] },
        { id: 'ws-zero', path: repoZero, sessionIds: [] },
      ],
      strataArchive,
      mem0Sync,
    });

    try {
      await h.engine.managedStore.preloadAll();
      const idA = await h.engine.identity.resolveCwd(repoA, { sessionId: 'sess-a1' });
      await h.engine.managedStore.ensureProject(idA.projectId, { name: 'project-alpha', repoRoot: repoA });
      const recA = h.engine.index.ensure('sess-a1');
      Object.assign(recA, {
        projectId: idA.projectId,
        cwd: repoA,
        listTitle: 'Build API',
        firstUserText: 'Add ledger v3',
        turn: 2,
        live: true,
        lastEventAt: 1_800_000_000_000,
      });

      // Second session in repoA awaiting approval -> deterministic pendingSession strip.
      const recA2 = h.engine.index.ensure('sess-a2');
      Object.assign(recA2, {
        projectId: idA.projectId,
        cwd: repoA,
        listTitle: 'Fix migration',
        state: 'approval',
        lastEventAt: 1_800_000_005_000,
      });

      // 1. Check 0-session host workspace shows up in getOverlayState projects dropdown cleanly.
      const ov0 = await h.engine.endpoints.getOverlayState({ projectId: idA.projectId, sessionId: 'sess-a1' });
      const zeroProj = ov0.projects.find((p) => p.name === 'zero-session-beta');
      assert.ok(zeroProj, '0-session workspace listed in projects selector');
      assert.equal(zeroProj.sessionCount, 0);
      assert.equal(zeroProj.hasActiveSession, false);
      assert.equal(ov0.projects.some((p) => p.name.includes(dir)), false, 'never leaks full machine path');
      assert.equal(ov0.v3Ledger.pendingSession?.sessionId, 'sess-a2');
      assert.equal(ov0.v3Ledger.pendingSession?.kind, 'approval');

      // Resolving approval clears deterministic pendingSession strip.
      recA2.state = 'done';
      recA2.doneAt = 1_799_000_000_000; // older than 2 min
      const ovNoStrip = await h.engine.endpoints.getOverlayState({ projectId: idA.projectId, sessionId: 'sess-a1' });
      assert.equal(ovNoStrip.v3Ledger.pendingSession, null);

      // 2. Fire handleFoldLandedM3 (mounted by strata/fold-landed) -> persists scrubbed summary in folds.json WITHOUT marking unmanaged projects as managed.
      const recA1 = h.engine.index.ensure('sess-a1');
      Object.assign(recA1, { projectId: idA.projectId, cwd: repoA, listTitle: 'Build SQLite schema' });
      await h.engine.handleFoldLandedM3({
        projectId: idA.projectId,
        sessionId: 'sess-a1',
        foldId: 'fold-101',
        tier: 2,
        auto: true,
        archiveRef: 'strata://archive/sess-a1/fold-101',
        topic: 'Designed SQLite schema & RPCs',
        summary: 'Implemented 3-section ledger and stdio MCP endpoints',
        bullets: ['Added folds.json', 'Added todos.json'],
      });
      assert.equal(h.engine.managedStore.isManaged(idA.projectId), false, 'auto Strata fold does not flip unmanaged project to managed');

      const ovFold = await h.engine.endpoints.getOverlayState({ projectId: idA.projectId, sessionId: 'sess-a1' });
      assert.equal(ovFold.v3Ledger.progressRecap.now.includes('Implemented 3-section ledger'), true);
      assert.equal(ovFold.v3Ledger.progressRecap.strataRef, 'fold-101');
      assert.equal(ovFold.v3Ledger.strataFolds.length, 1);
      assert.equal(ovFold.v3Ledger.strataFolds[0].sessionTitle, 'Build SQLite schema');

      // Missing explicit foldId must return found: false rather than falling back to another fold.
      const missingFold = await h.engine.endpoints.readStrataFoldDetail({
        projectId: idA.projectId,
        foldId: 'fold-does-not-exist',
        includeRaw: false,
      });
      assert.equal(missingFold.found, false);

      // Lazy Strata fold view: includeRaw=false does NOT call strataArchive.get; includeRaw=true DOES; resolves real sessionTitle.
      const detailSummary = await h.engine.endpoints.readStrataFoldDetail({
        projectId: idA.projectId,
        foldId: 'fold-101',
        includeRaw: false,
      });
      assert.equal(detailSummary.found, true);
      assert.equal(detailSummary.fold.sessionTitle, 'Build SQLite schema');
      assert.deepEqual(detailSummary.fold.bullets, ['Added folds.json', 'Added todos.json']);
      assert.equal(archiveCalls.length, 0);

      const detailRaw = await h.engine.endpoints.readStrataFoldDetail({
        projectId: idA.projectId,
        foldId: 'fold-101',
        includeRaw: true,
      });
      assert.deepEqual(archiveCalls, ['strata://archive/sess-a1/fold-101']);
      assert.equal(detailRaw.rawArchive?.ok, true);
      assert.equal(detailRaw.rawArchive?.content?.includes('Raw excerpt'), true);

      // 3. Project Memory: add veto rule, promote to Mem0, unpromote, delete (emits slate/decision-superseded), restore (undo) & silent brief relay.
      const ovMem = await h.engine.endpoints.addLedgerMemory({
        projectId: idA.projectId,
        text: '禁止直接修改生产环境 SQLite 文件',
      });
      const mem = ovMem.v3Ledger.memories.find((m) => m.text.includes('禁止直接修改生产环境 SQLite 文件'));
      assert.ok(mem);
      assert.equal(mem.veto, true, 'detects constraint prefix as veto');
      assert.equal(mem.global, false);
      assert.equal(h.engine.managedStore.isManaged(idA.projectId), true);

      // Cross-session silent relay brief uses persisted Strata fold summary once managed.
      const recA3 = h.engine.index.ensure('sess-a3');
      Object.assign(recA3, { projectId: idA.projectId, cwd: repoA });
      const brief = buildHandoffBrief({
        sessionId: 'sess-a3',
        managedStore: h.engine.managedStore,
        identity: h.engine.identity,
        index: h.engine.index,
        nowMs: 1_800_000_010_000,
      });
      assert.ok(brief?.text.includes('Implemented 3-section ledger'));

      const prom = await h.engine.endpoints.promoteLedgerMemory({
        projectId: idA.projectId,
        memoryId: mem.id,
        confirmedByUser: true,
      });
      assert.equal(prom.ok, true);
      assert.equal(promoteCalls.length, 1);
      assert.equal(prom.overlayState.v3Ledger.memories.find((m) => m.id === mem.id)?.global, true);

      const unprom = await h.engine.endpoints.unpromoteLedgerMemory({
        projectId: idA.projectId,
        memoryId: mem.id,
      });
      assert.equal(unprom.ok, true);
      assert.equal(unprom.mem0Superseded, true);
      assert.equal(unprom.overlayState.v3Ledger.memories.find((m) => m.id === mem.id)?.global, false);

      // Deleting an ordinary unpromoted rule MUST NOT emit slate/decision-superseded even in Trio mode.
      const unpromAdded = await h.engine.endpoints.addLedgerMemory({
        projectId: idA.projectId,
        text: 'Ordinary local note never synced globally',
      });
      const localMem = unpromAdded.v3Ledger.memories.find((m) => m.text.includes('Ordinary local note never synced globally'));
      assert.ok(localMem);
      const emittedCountBefore = h.emitted.length;
      const delLocal = await h.engine.endpoints.deleteLedgerMemory({
        projectId: idA.projectId,
        memoryId: localMem.id,
      });
      assert.equal(delLocal.ok, true);
      assert.equal(delLocal.mem0Superseded, false, 'unpromoted memory delete does not trigger Mem0 supersede');
      assert.equal(h.emitted.length, emittedCountBefore, 'zero slate/decision-superseded events emitted for unpromoted rule');

      // Re-promote, delete, then Undo-restore -> emits Mem0 supersede and re-promotes so Mem0 and Slate stay in sync.
      await h.engine.endpoints.promoteLedgerMemory({ projectId: idA.projectId, memoryId: mem.id, confirmedByUser: true });
      const delMem = await h.engine.endpoints.deleteLedgerMemory({
        projectId: idA.projectId,
        memoryId: mem.id,
      });
      assert.equal(delMem.ok, true);
      assert.equal(delMem.mem0Superseded, true);
      assert.equal(delMem.undo.wasPromoted, true);
      assert.equal(delMem.overlayState.v3Ledger.memories.some((m) => m.id === mem.id), false);
      assert.ok(h.emitted.some((e) => e.name === 'slate/decision-superseded' && e.payload.decisionId === mem.id));

      const restMem = await h.engine.endpoints.restoreLedgerMemory(delMem.undo);
      assert.equal(restMem.ok, true);
      assert.equal(restMem.overlayState.v3Ledger.memories.some((m) => m.id === mem.id), true);
      assert.equal(restMem.overlayState.v3Ledger.memories.find((m) => m.id === mem.id)?.global, true);

      // 4. Todos CRUD + progressRecap.next reflection + cross-session handoff injection (only !done todos, even alongside rules).
      const addedTodo = await h.engine.endpoints.addLedgerTodo({
        projectId: idA.projectId,
        text: 'Add Playwright visual check',
      });
      assert.equal(addedTodo.ok, true);
      assert.equal(addedTodo.overlayState.v3Ledger.progressRecap.next, 'Add Playwright visual check');
      const doneTodo = await h.engine.endpoints.addLedgerTodo({
        projectId: idA.projectId,
        text: 'Completed legacy task should stay out',
      });
      await h.engine.endpoints.toggleLedgerTodo({
        projectId: idA.projectId,
        todoId: doneTodo.todo.id,
        done: true,
      });

      // Add multiple bulky rules to ensure todo budget reservation prevents open todos from being crowded out of 800-char handoff.
      for (let i = 1; i <= 5; i++) {
        await h.engine.endpoints.addLedgerMemory({
          projectId: idA.projectId,
          text: `Must preserve strict contract invariant #${i} across all plugin layers and IPC endpoints without relaxing schema checks`,
        });
      }
      const recA4 = h.engine.index.ensure('sess-a4');
      Object.assign(recA4, { projectId: idA.projectId, cwd: repoA });
      const briefWithTodos = buildHandoffBrief({
        sessionId: 'sess-a4',
        managedStore: h.engine.managedStore,
        identity: h.engine.identity,
        index: h.engine.index,
        nowMs: 1_800_000_020_000,
      });
      assert.ok(briefWithTodos?.text.includes('Add Playwright visual check'), 'incomplete todo injected into cross-session handoff');
      assert.equal(briefWithTodos?.text.includes('Completed legacy task should stay out'), false, 'completed todo excluded from handoff');
      assert.ok(Array.from(briefWithTodos?.text || '').length <= 800);

      const toggled = await h.engine.endpoints.toggleLedgerTodo({
        projectId: idA.projectId,
        todoId: addedTodo.todo.id,
        done: true,
      });
      assert.equal(toggled.overlayState.v3Ledger.todos.find((td) => td.id === addedTodo.todo.id)?.done, true);
      const deletedTodo = await h.engine.endpoints.deleteLedgerTodo({
        projectId: idA.projectId,
        todoId: addedTodo.todo.id,
      });
      assert.equal(deletedTodo.overlayState.v3Ledger.todos.some((td) => td.id === addedTodo.todo.id), false);

      // 5. Default-OFF .slate/brief.md sync toggle: zero writes until enabled!
      assert.equal(existsSync(join(repoA, BRIEF_REL_PATH)), false);
      assert.equal(existsSync(join(repoZero, BRIEF_REL_PATH)), false);

      const briefOn = await h.engine.endpoints.setBriefSync({ projectId: idA.projectId, enabled: true });
      assert.equal(briefOn.briefEnabled, true);
      assert.equal(existsSync(join(repoA, BRIEF_REL_PATH)), true);
      const briefContent1 = readFileSync(join(repoA, BRIEF_REL_PATH), 'utf8');
      assert.ok(briefContent1.includes('禁止直接修改生产环境 SQLite 文件'));

      // Subsequent memory add updates .slate/brief.md when enabled.
      await h.engine.endpoints.addLedgerMemory({ projectId: idA.projectId, text: 'Always keep MCP read-only' });
      const briefContent2 = readFileSync(join(repoA, BRIEF_REL_PATH), 'utf8');
      assert.ok(briefContent2.includes('Always keep MCP read-only'));

      // Turning off stops further writes.
      const briefOff = await h.engine.endpoints.setBriefSync({ projectId: idA.projectId, enabled: false });
      assert.equal(briefOff.briefEnabled, false);
      await h.engine.endpoints.addLedgerMemory({ projectId: idA.projectId, text: 'After toggle off rule' });
      const briefContent3 = readFileSync(join(repoA, BRIEF_REL_PATH), 'utf8');
      assert.equal(briefContent3.includes('After toggle off rule'), false);

      // Zero-session repo was never touched.
      assert.deepEqual(readdirSync(repoZero), []);

      // 6. getMcpSetup returns installed slate-mcp.js path.
      const mcpSetup = await h.engine.endpoints.getMcpSetup({ projectId: idA.projectId });
      assert.equal(mcpSetup.ok, true);
      assert.equal(mcpSetup.command, 'node');
      assert.equal(mcpSetup.scriptPath.endsWith('bin/slate-mcp.js') || mcpSetup.scriptPath.endsWith('bin\\slate-mcp.js'), true);
    } finally {
      h.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('0.3.2 copy compliance: zero forbidden words or retired colloquialisms across src/, locale/, and bin/', () => {
  const forbidden = [
    '真相', '落盘', '硬拦截', '软提示', '验真', '双轨', '基线',
    '门禁', '规矩', '指针', '沉淀', '升维', '留痕', '负反馈', '闭环',
    '联审', '降权', '预热', '礼让', '冷启动', '零文件侵入', '防绕过',
    '看原话', '全局记住', '带走', '给其他 AI 用', '记住的事', '还没做完',
  ];
  const files = [
    join(ROOT, 'src', 'i18n', 'zh.js'),
    join(ROOT, 'src', 'i18n', 'en.js'),
    join(ROOT, 'locale', 'zh.json'),
    join(ROOT, 'locale', 'en.json'),
    join(ROOT, 'src', 'ui', 'overlay.js'),
    join(ROOT, 'src', 'ui', 'overlay-model.js'),
    join(ROOT, 'bin', 'slate-mcp.js'),
  ];
  for (const file of files) {
    const body = readFileSync(file, 'utf8');
    for (const term of forbidden) {
      assert.equal(body.includes(term), false, `${file} contains forbidden term '${term}'`);
    }
  }
});
