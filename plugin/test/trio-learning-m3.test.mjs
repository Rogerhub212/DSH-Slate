/**
 * Phase D M3 end-to-end verification tests:
 *  - Two-source rule learning (manual/overlay promote + optional decision-model correction extraction, 0 LLM when off)
 *  - Real persistent mute suppression across sessions (`meta.mutedRules` + `ruleNoticePlanner`)
 *  - Real `DSH-Strata` `strataArchive` v1 + `strata/fold-landed` (`auto: true` 0-LLM vs `auto: false`) + `strataBudget` v2 `lines()` relay staging
 *  - Real `DSH-Mem0` `mem0Sync` v1 (`promoteRule`, confirmation guard) + `slate/decision-superseded` + `slateContext.isManagedProject()`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = fileURLToPath(new URL('..', import.meta.url));
const REPO = resolve(PLUGIN, '..');

function sibling(envName, names) {
  const fromEnv = process.env[envName];
  if (fromEnv) return existsSync(join(fromEnv, 'lib', 'family.js')) ? resolve(fromEnv) : null;
  for (const name of names) {
    const dir = resolve(REPO, '..', name);
    if (existsSync(join(dir, 'lib', 'family.js'))) return dir;
  }
  return null;
}

const STRATA = sibling('TRIO_STRATA_DIR', ['DSH-Strata', 'dsh-strata']);
const MEM0 = sibling('TRIO_MEM0_DIR', ['DSH-Mem0', 'dsh-mem0']);
const skipTrio = STRATA && MEM0 ? false : 'DSH-Strata / DSH-Mem0 checkouts not found';
const load = (dir, rel) => import(pathToFileURL(join(dir, rel)).href);

const TMP_HOME = mkdtempSync(join(tmpdir(), 'slate-m3-trio-'));
process.env.DSH_HOME = TMP_HOME;
process.on('exit', () => rmSync(TMP_HOME, { recursive: true, force: true }));

const { createSlateEngine } = await import('../index.js');
const { createManagedDocStore } = await import('../src/docs/managed-store.js');
const { createUserMessageCache } = await import('../src/docs/user-messages.js');
const { parseArchiveRef, readStrataArchive, promoteRuleToMem0 } = await import('../src/interop.js');
const { extractProjectRulesFromText, looksLikeRuleCorrection } = await import('../src/learn/project-rules.js');
const { createDeliverer, mountReminderHooks } = await import('../src/remind/deliver.js');
const { createRuleNoticePlanner } = await import('../src/handoff/brief.js');

function fakeCtx(services = {}) {
  const listeners = new Map();
  return {
    listeners,
    get: (name) => services[name],
    on: (name, fn) => {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
      return () => {};
    },
    emit: (name, payload) => {
      for (const fn of listeners.get(name) || []) fn(payload);
    },
    inject: () => ({ dispose() {} }),
    effect: (fn) => fn(),
  };
}

test('parseArchiveRef rejects traversal, invalid encodings, query strings, and oversized ids', () => {
  const good = parseArchiveRef('strata://archive/sess%201/fold-001');
  assert.equal(good, null, 'spaces in decoded sessionId rejected');

  const ok = parseArchiveRef('strata://archive/sess_01/fold-2026:01');
  assert.deepEqual(ok, {
    sessionId: 'sess_01',
    archiveId: 'fold-2026:01',
    ref: 'strata://archive/sess_01/fold-2026%3A01',
  });

  for (const bad of [
    '',
    null,
    123,
    'file:///etc/passwd',
    'strata://other/s1/a1',
    'strata://archive/../a1',
    'strata://archive/s1/%2e%2e',
    'strata://archive/s1/a1?raw=1',
    'strata://archive/s1/a1#frag',
    'strata://archive/s1/a/b',
    'strata://archive/%ZZ/a1',
  ]) {
    assert.equal(parseArchiveRef(bad), null, `should reject ${String(bad)}`);
  }
});

test('decision-model rule learning: 0 LLM when disabled or without correction cues; extracts rule when enabled', async () => {
  const dir = mkdtempSync(join(TMP_HOME, 'learn-pr-'));
  const store = createManagedDocStore({ dshHome: dir });
  const pid = 'paabbccdd11223344';
  await store.ensureProject(pid, { name: 'Alpha' });

  let llmCalls = 0;
  const ctx = fakeCtx({
    agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'decision-mini' }) },
    llm: {
      models: [{ provider: 'mock', model: 'decision-mini' }],
      async *stream() {
        llmCalls += 1;
        yield {
          type: 'text-delta',
          text: JSON.stringify({ rules: [{ text: '禁止默认使用 offset 分页，统一使用 cursor 分页' }] }),
        };
        yield { type: 'finish', reason: { kind: 'stop' }, usage: { inputTokens: 20, outputTokens: 15 } };
      },
    },
  });

  assert.equal(looksLikeRuleCorrection('请帮我看看登录页样式'), false);
  assert.equal(looksLikeRuleCorrection('以后不要默认使用 offset 分页'), true);

  // Disabled -> 0 LLM calls even with explicit correction cue.
  const disabled = await extractProjectRulesFromText({
    ctx,
    settings: { learnEnabled: false },
    projectId: pid,
    text: '不要默认使用 offset 分页',
    managedStore: store,
  });
  assert.equal(disabled.llmCalls, 0);
  assert.equal(llmCalls, 0);

  // Enabled without correction cue -> 0 LLM calls.
  const nonCue = await extractProjectRulesFromText({
    ctx,
    settings: { learnEnabled: true },
    projectId: pid,
    text: '今天先修一下首页按钮边距',
    managedStore: store,
  });
  assert.equal(nonCue.llmCalls, 0);
  assert.equal(llmCalls, 0);

  // Enabled with correction cue -> 1 LLM call, writes project rule cleanly.
  const enabled = await extractProjectRulesFromText({
    ctx,
    settings: { learnEnabled: true },
    projectId: pid,
    text: '不要默认使用 offset 分页，接口列表路径 C:\\Users\\bob\\api 用 cursor',
    managedStore: store,
  });
  assert.equal(enabled.ok, true);
  assert.equal(enabled.llmCalls, 1);
  assert.equal(llmCalls, 1);
  assert.equal(enabled.added.length, 1);
  const snap = store.getSnapshot(pid);
  assert.ok(snap.rules.some((r) => r.text.includes('cursor') && r.source === 'decision-learned'));
});

test('persistent mute policy genuinely suppresses future rule reminders across sessions and can be unmuted', async () => {
  const dir = mkdtempSync(join(TMP_HOME, 'mute-'));
  const store = createManagedDocStore({ dshHome: dir });
  const pid = 'p1122334455667788';
  await store.ensureProject(pid, { name: 'MuteProj' });
  await store.mutateDoc(pid, (doc) => {
    doc.context.push({ id: 'ctx_mute_1', text: 'API list endpoints', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
  });
  await store.addRule(pid, { id: 'rule_cursor', text: 'Use cursor pagination instead of offset', active: true, source: 'manual' });

  const recordedInjs = [];
  const planner = createRuleNoticePlanner({
    managedStore: store,
    index: new Map([
      ['s1', { id: 's1', projectId: pid }],
      ['s2', { id: 's2', projectId: pid }],
      ['s3', { id: 's3', projectId: pid }],
    ]),
    onRuleNotice: async (info) => {
      recordedInjs.push(info);
      await store.appendInjection(pid, {
        id: info.id,
        sessionId: info.sessionId,
        ruleId: info.ruleId,
        kind: 'reminder',
        summary: info.summary,
        body: info.text,
        reason: 'project-rule-reminder',
        muted: false,
        at: info.at,
      });
    },
  });

  // Session s1 turn 2 triggers gentle rule reminder.
  const turn2Msgs = [
    { role: 'user', content: [{ type: 'text', text: 'Start task' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Ok' }] },
    { role: 'user', content: [{ type: 'text', text: 'Let us implement offset list endpoint' }] },
  ];
  const n1 = planner('s1', { id: 's1' }, turn2Msgs, { maxChars: 800, hasOtherNotice: false, hasSlateNotice: false });
  assert.ok(n1 && n1.source?.form === 'notice' && n1.source?.ruleId === 'rule_cursor');
  assert.ok(Array.from(n1.content[0].text).length <= 800);
  await new Promise((r) => setTimeout(r, 20));

  // Persistent mute ("以后别拦这条") on that injection suppresses future session s2.
  const muteRes = await store.muteInjection(pid, recordedInjs[0].id, true);
  assert.equal(muteRes.ok, true);
  assert.equal(store.isNoticeSuppressed(pid, { ruleId: 'rule_cursor', kind: 'reminder' }), true);

  const n2 = planner('s2', { id: 's2' }, turn2Msgs, { maxChars: 800, hasOtherNotice: false, hasSlateNotice: false });
  assert.equal(n2, null, 'muted rule must be suppressed in future session s2');

  // Unmuting via setRuleMutePolicy restores reminder for session s3.
  const unmuteRes = await store.setRuleMutePolicy(pid, { key: muteRes.muteKey, muted: false });
  assert.equal(unmuteRes.ok, true);
  assert.equal(store.isNoticeSuppressed(pid, { ruleId: 'rule_cursor', kind: 'reminder' }), false);
  const n3 = planner('s3', { id: 's3' }, turn2Msgs, { maxChars: 800, hasOtherNotice: false, hasSlateNotice: false });
  assert.ok(n3 && n3.source?.ruleId === 'rule_cursor');
});

test('E2E with real DSH-Strata & DSH-Mem0: fold-landed, strataArchive, lines relay, promoteRule, decision-superseded, managed #Global', { skip: skipTrio }, async () => {
  const dir = mkdtempSync(join(TMP_HOME, 'e2e-'));
  const { createArchiveService, resolveArchiveDir } = await load(STRATA, 'lib/archive-service.js');
  const { writeFold } = await load(STRATA, 'lib/archive.js');
  const { createBudget } = await load(STRATA, 'lib/budget.js');
  const { createMem0Sync, SLATE_DECISION_SUPERSEDED_EVENT } = await load(MEM0, 'lib/slate-sync.js');
  const { MemoryLifecycle } = await load(MEM0, 'lib/memory-lifecycle.js');

  // Prepare real DSH-Strata archive files under an isolated temp root.
  const strataLayersRoot = join(dir, 'strata-layers');
  const fallbackRoot = () => strataLayersRoot;
  mkdirSync(strataLayersRoot, { recursive: true });
  const archiveDir = resolveArchiveDir('sess-e2e-1', { fallbackRoot });
  mkdirSync(archiveDir, { recursive: true });
  await writeFold(archiveDir, {
    id: 'f1',
    tier: 1,
    topic: 'Database pagination switch',
    summary: 'Switched query builder from offset to cursor token path /Users/secret/private/repo sk-1234567890abcdef',
    range: 't1-t5',
    createdAt: new Date().toISOString(),
    auto: true,
  });
  const strataArchive = createArchiveService({ fallbackRoot });

  // Prepare real DSH-Strata budget v2 with lines().
  let simulatedTokens = 48_000;
  const strataBudget = createBudget({
    tokenMeter: {
      measure: () => ({ totalTokens: simulatedTokens, window: 100_000 }),
      estimateText: (t) => String(t).length,
    },
  }, {
    contextWindow: 100_000,
    autoFoldPct: 0.5,
    autoFoldForcePct: 0.6,
    forcePct: 0.75,
    nudgeStage: true,
  });

  // Prepare real DSH-Mem0 client double + real createMem0Sync + real MemoryLifecycle.
  const memRecords = [
    {
      id: 'mem-offset-old',
      memory: 'Default pagination uses offset limit on endpoints',
      scope: 'project',
      project_id: 'pa111111111111111',
      metadata: { slate_project: 'pa111111111111111', slate_kind: 'auto' },
      categories: [],
    },
    {
      id: 'mem-pinned-keep',
      memory: 'Default pagination uses offset limit pinned manual rule',
      scope: 'project',
      project_id: 'pa111111111111111',
      pinned: true,
      kind_source: 'manual',
      metadata: { slate_project: 'pa111111111111111', pinned: true, slate_origin: 'manual' },
      categories: ['pinned'],
    },
    {
      id: 'mem-global-keep',
      memory: 'User prefers dark theme in IDE offset layout',
      scope: 'global',
      metadata: { slate_scope: 'global' },
      categories: [],
    },
  ];
  const fakeMem0Client = {
    projects() {
      return {
        pa111111111111111: { projectId: 'pa111111111111111', name: 'RepoA', aliases: [] },
        pb222222222222222: { projectId: 'pb222222222222222', name: 'RepoB', aliases: [] },
      };
    },
    async add(messages, opts) {
      const text = Array.isArray(messages) ? messages.map((m) => m.content).join('\n') : String(messages || '');
      const id = `mem_new_${memRecords.length + 1}`;
      memRecords.push({ id, memory: text, scope: opts?.scope || 'project', project_id: opts?.projectId, metadata: opts?.metadata || {}, categories: [] });
      return { results: [{ id, event: 'ADD', memory: text }] };
    },
    async search(query, optsOrUser = {}, maybeExtra = {}) {
      const merged = { ...(optsOrUser || {}), ...(maybeExtra || {}) };
      const filters = merged.filters || {};
      const parts = Array.isArray(merged.partitions) ? merged.partitions : null;
      const threshold = typeof merged.threshold === 'number' ? merged.threshold : 0;
      const qWords = String(query || '').toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
      return {
        results: memRecords
          .filter((r) => {
            if (filters.slate_project && r.project_id !== filters.slate_project && r.metadata?.slate_project !== filters.slate_project) return false;
            if (parts && parts.length > 0) {
              return parts.some((p) => {
                if (p?.scope === 'global') return r.scope === 'global' || r.metadata?.slate_scope === 'global';
                const pidTarget = p?.project_id || p?.projectId;
                if (p?.scope === 'project' && pidTarget) {
                  return r.scope === 'project' && (r.project_id === pidTarget || r.metadata?.slate_project === pidTarget);
                }
                return false;
              });
            }
            return true;
          })
          .map((r) => {
            const lower = r.memory.toLowerCase();
            const hits = qWords.filter((w) => lower.includes(w)).length;
            return { ...r, score: hits >= 2 ? 0.92 : 0.4 };
          })
          .filter((r) => r.score >= threshold),
      };
    },
    async markSuperseded(ids, info) {
      const updated = [];
      for (const id of ids) {
        const rec = memRecords.find((r) => r.id === id);
        if (!rec) continue;
        rec.superseded = true;
        rec.superseded_at = info?.at || new Date().toISOString();
        rec.metadata = { ...rec.metadata, slate_superseded: true, supersededInfo: info };
        updated.push(id);
      }
      return { updated };
    },
  };

  const mem0Sync = createMem0Sync({
    config: { enabled: true, backend: 'oss', projectPartitions: true },
    client: fakeMem0Client,
  });

  let llmCalls = 0;
  const eventBusHandlers = new Map();
  const engineCtx = {
    get(name) {
      if (name === 'strataArchive') return strataArchive;
      if (name === 'strataBudget') return strataBudget;
      if (name === 'mem0Sync') return mem0Sync;
      if (name === 'sessions') {
        return {
          get: (sid) => (sid === 'sess-e2e-1' ? { id: 'sess-e2e-1', cwd: join(dir, 'repo-a') } : undefined),
        };
      }
      if (name === 'llm') {
        return {
          models: [{ provider: 'mock', model: 'mock-1' }],
          async *stream() { llmCalls += 1; },
        };
      }
      return undefined;
    },
    on(ev, fn) {
      if (!eventBusHandlers.has(ev)) eventBusHandlers.set(ev, []);
      eventBusHandlers.get(ev).push(fn);
      return () => {};
    },
    emit(ev, payload) {
      for (const fn of eventBusHandlers.get(ev) || []) fn(payload);
    },
  };

  const pidA = 'pa111111111111111';
  const pidB = 'pb222222222222222';
  const engine = createSlateEngine(engineCtx, { dshHome: dir });
  await engine.managedStore.preloadAll();
  await engine.managedStore.ensureProject(pidA, { name: 'RepoA' });
  await engine.managedStore.mutateDoc(pidA, (doc) => {
    doc.context.push({ id: 'ctx_e2e_1', text: 'Service uses Node.js 20', source: 'user', status: 'active', createdAt: 1000, updatedAt: 1000 });
  });
  await engine.managedStore.ensureProject(pidB, { name: 'RepoB' });

  // Verify slateContext.isManagedProject() keeps Mem0 lifecycle restricted to Global on managed projects.
  const lifecycle = new MemoryLifecycle({
    config: { enabled: true, autoCapture: true, backend: 'oss', projectPartitions: true },
    projects: {
      resolve: (session) => (session?.id === 'sess-e2e-1'
        ? { projectId: pidA, name: 'RepoA' }
        : { projectId: 'punmanaged9999999', name: 'Unmanaged' }),
    },
    client: fakeMem0Client,
    slateContext: () => engine.slateContext,
  });
  engineCtx.on(SLATE_DECISION_SUPERSEDED_EVENT, (p) => lifecycle.onSlateSuperseded(p));
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(engine.slateContext.isManagedProject(pidA), true);
  assert.equal(engine.slateContext.isManagedProject('punmanaged9999999'), false);

  // 1. Real strata/fold-landed with auto:true -> 0 LLM calls, links sanitized archiveRef to managed progress.
  const foldRes = await engine.handleFoldLandedM3({
    sessionId: 'sess-e2e-1',
    foldId: 'f1',
    tier: 1,
    topic: 'Pagination update',
    summary: '不要默认使用 offset 分页 — automatic fold must not trigger LLM',
    auto: true,
    archiveRef: 'strata://archive/sess-e2e-1/f1',
    createdAt: new Date().toISOString(),
  });
  // Attach session -> pidA so handleFoldLandedM3 resolves pidA cleanly when index knows session:
  engine.index.ensure('sess-e2e-1').projectId = pidA;
  const foldResAttached = await engine.handleFoldLandedM3({
    sessionId: 'sess-e2e-1',
    foldId: 'f2',
    tier: 1,
    topic: 'Pagination update',
    summary: '不要默认使用 offset 分页',
    auto: true,
    archiveRef: 'strata://archive/sess-e2e-1/f1',
    createdAt: new Date().toISOString(),
  });
  assert.equal(foldRes.auto, true);
  assert.equal(foldResAttached.auto, true);
  assert.equal(llmCalls, 0, 'auto=true strata/fold-landed must invoke 0 LLM calls');

  const projStateA = await engine.managedStore.readProject(pidA);
  assert.ok(projStateA.doc.progress.some((it) => it.archiveRef === 'strata://archive/sess-e2e-1/f1'));

  // 2. Real inspectStrataArchive RPC reads archive & strips paths/secrets; handles missing gracefully.
  const arcFound = await engine.endpoints.inspectStrataArchive({
    projectId: pidA,
    archiveRef: 'strata://archive/sess-e2e-1/f1',
  });
  assert.equal(arcFound.ok, true);
  assert.equal(arcFound.status, 'available');
  assert.ok(arcFound.content.includes('cursor'));
  assert.equal(arcFound.content.includes('/Users/secret/'), false);
  assert.equal(arcFound.content.includes('sk-1234567890abcdef'), false);

  const arcMissing = await engine.endpoints.inspectStrataArchive({
    projectId: pidA,
    archiveRef: 'strata://archive/sess-e2e-1/does-not-exist',
  });
  assert.equal(arcMissing.ok, false);
  assert.equal(arcMissing.status, 'missing');

  // 3. Cross-project recurring rule -> confirmation guard + real DSH-Mem0 promoteRule.
  const sharedRuleText = 'Always run npm run verify before opening a PR';
  await engine.managedStore.addRule(pidA, { id: 'r_verify_a', text: sharedRuleText, source: 'manual', active: true });
  await engine.managedStore.addRule(pidB, { id: 'r_verify_b', text: sharedRuleText, source: 'manual', active: true });
  const overlayA = await engine.endpoints.getOverlayState({ projectId: pidA });
  assert.ok(overlayA.recurringRules.some((g) => g.text === sharedRuleText && g.sourceProjects.length === 2));

  const unconfirmed = await engine.endpoints.promoteRuleToMem0({
    projectId: pidA,
    ruleId: 'r_verify_a',
    confirmedByUser: false,
  });
  assert.equal(unconfirmed.ok, false);
  assert.equal(unconfirmed.reason, 'unconfirmed');

  const confirmed = await engine.endpoints.promoteRuleToMem0({
    projectId: pidA,
    ruleId: 'r_verify_a',
    confirmedByUser: true,
  });
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.event, 'ADD');
  assert.ok(memRecords.some((m) => m.memory.includes('npm run verify') && (m.scope === 'global' || m.metadata?.slate_scope === 'global')));

  // Promoting matching rule from RepoB deduplicates cleanly via Mem0 DEDUP.
  const dedupedPromote = await engine.endpoints.promoteRuleToMem0({
    projectId: pidB,
    ruleId: 'r_verify_b',
    confirmedByUser: true,
  });
  assert.equal(dedupedPromote.ok, true);
  assert.equal(dedupedPromote.event, 'DEDUP');

  // 4. Decision replacement via approvePendingEdit -> emits real slate/decision-superseded -> Mem0 marks OSS memory superseded without touching pinned/global!
  await engine.managedStore.mutateDoc(pidA, (doc) => {
    doc.decision.push({
      id: 'dec-offset',
      text: 'Default pagination uses offset limit endpoints',
      source: 'user-quote',
      status: 'active',
      createdAt: 1000,
      updatedAt: 1000,
    });
  });
  const pendingEdit = await engine.managedStore.transactDocEdit(pidA, ({ doc }) => {
    const target = doc.decision.find((d) => d && d.id === 'dec-offset');
    if (target) {
      target.status = 'superseded';
      target.supersededBy = 'dec-cursor';
    }
    doc.decision.push({
      id: 'dec-cursor',
      text: 'Switch default pagination from offset to cursor',
      source: 'user-quote',
      quote: 'Switch default pagination from offset to cursor',
      status: 'active',
      createdAt: 2000,
      updatedAt: 2000,
    });
    return {
      ok: true,
      mode: 'pending',
      targetPath: 'decision',
      doc,
      editMeta: {
        op: 'supersede:decision',
        summary: 'Switch default pagination from offset to cursor',
        quote: 'Switch default pagination from offset to cursor',
        supersededEvent: {
          projectId: pidA,
          decisionId: 'dec-offset',
          oldSummary: 'Default pagination uses offset limit on endpoints',
          replacementSummary: 'Switch default pagination from offset to cursor',
          keywords: ['pagination', 'offset'],
          at: 2000,
        },
      },
    };
  });
  assert.equal(pendingEdit.ok, true);
  assert.equal(pendingEdit.status, 'pending');

  const approveRes = await engine.endpoints.approvePendingEdit({ projectId: pidA, editId: pendingEdit.edit.id });
  assert.equal(approveRes.ok, true);
  // Wait for async Mem0 superseded matching loop
  await new Promise((r) => setTimeout(r, 80));

  const overlayAfterSup = await engine.endpoints.getOverlayState({ projectId: pidA });
  assert.equal(overlayAfterSup.trioStats.supersededSyncedCount, 1);
  assert.equal(overlayAfterSup.trioStats.promotedRulesCount, 1);
  assert.ok(overlayAfterSup.trioStats.archiveLinksCount >= 1);
  assert.deepEqual(overlayAfterSup.trioContracts.strataArchive, { state: 'linked', detail: 'v1' });
  assert.deepEqual(overlayAfterSup.trioContracts.mem0Sync, { state: 'linked', detail: 'v1' });

  // Verify Mem0 only touched matching non-pinned/non-global project memory!
  const oldMem = memRecords.find((m) => m.id === 'mem-offset-old');
  const pinnedMem = memRecords.find((m) => m.id === 'mem-pinned-keep');
  const globalMem = memRecords.find((m) => m.id === 'mem-global-keep');
  assert.equal(oldMem.metadata?.slate_superseded, true, 'matching auto project memory marked superseded');
  assert.equal(pinnedMem.metadata?.slate_superseded, undefined, 'pinned/manual memory untouched');
  assert.equal(globalMem.metadata?.slate_superseded, undefined, 'global memory untouched');

  // 5. Real strataBudget v2 lines() relay staging when nearing compaction threshold -> 0 LLM calls!
  simulatedTokens = 20_000;
  const belowRelay = await engine.relayStager({ id: 'sess-e2e-1', cwd: join(dir, 'repo-a') });
  assert.equal(belowRelay.staged, false);
  simulatedTokens = 70_000;
  const staged = await engine.relayStager({ id: 'sess-e2e-1', cwd: join(dir, 'repo-a') });
  assert.equal(staged.staged, true);
  assert.equal(llmCalls, 0);

  engine.dispose();
});
