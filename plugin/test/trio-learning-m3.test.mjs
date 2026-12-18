/**
 * Phase D M3 end-to-end verification tests:
 *  - Two-source rule learning (manual/overlay promote + optional decision-model correction extraction, 0 LLM when off)
 *  - Real persistent mute suppression across sessions (`meta.mutedRules` + `ruleNoticePlanner`)
 *  - Real `DSH-Strata` `strataArchive` v1 + `strata/fold-landed` (`auto: true` 0-LLM vs `auto: false`) + `strataBudget` v2 `lines()` relay staging
 *  - Real `DSH-Mem0` `mem0Sync` v1 (`promoteRule`, confirmation guard) + `slate/decision-superseded` + `slateContext.isManagedProject()`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const { readRepoDocsSync } = await import('../src/docs/repo-docs.js');
const { normalizeFoldLandedFull, parseArchiveRef } = await import('../src/interop.js');
const { extractProjectRulesFromText, looksLikeRuleCorrection, resolveRuleLearningTarget } = await import('../src/learn/project-rules.js');
const { createRuleNoticePlanner } = await import('../src/handoff/brief.js');
const { ovTextDigest } = await import('../src/ui/overlay-model.js');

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

test('corrections in a fold summary (0.3.2, via 边聊边记): 0 LLM when 边聊边记 is off or without correction cues; one call stores a project memory', async () => {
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

  // P2-9: Reject code-block examples and question/inquiry phrasing (zh & en) -> 0 LLM calls.
  assert.equal(looksLikeRuleCorrection('请帮我看看登录页样式'), false);
  assert.equal(looksLikeRuleCorrection('要不要不要用 offset 分页？'), false);
  assert.equal(looksLikeRuleCorrection('是否从现在开始始终使用 cursor 分页？'), false);
  assert.equal(looksLikeRuleCorrection('Should we stop using offset pagination?'), false);
  assert.equal(looksLikeRuleCorrection('Would you remember not to commit secrets?'), false);
  assert.equal(looksLikeRuleCorrection('```js\n// never use offset\n```'), false);
  // Round-2 Item 4: reject markdown blockquote lines and inline paired quotes/examples, keep direct corrections.
  assert.equal(looksLikeRuleCorrection('> 以后不要默认使用 offset 分页'), false);
  assert.equal(looksLikeRuleCorrection('文档里写着「不要这样做」供参考'), false);
  assert.equal(looksLikeRuleCorrection('Logs say "don\'t use offset" and \'never run rm -rf\' in docs'), false);
  assert.equal(looksLikeRuleCorrection('他提到 ‘以后都别改这个表’ 作为示例'), false);
  // Round-3 Item 2: reject double-backtick inline code, multi-line quotes, and CJK-adjacent single-quoted examples.
  assert.equal(looksLikeRuleCorrection('文档里写着 ``不要用 eval`` 仅作示例'), false);
  assert.equal(looksLikeRuleCorrection('引文示例：\n「以后\n不要默认使用 offset」'), false);
  assert.equal(looksLikeRuleCorrection("他说'不要这样做'仅作举例"), false);
  assert.equal(looksLikeRuleCorrection("We don't use offset anymore, switch to cursor"), true);
  assert.equal(looksLikeRuleCorrection('请记住以后不要使用 ``eval`` 函数'), true);
  assert.equal(looksLikeRuleCorrection('以后都别用 "offset" 分页，改用 cursor'), true);
  assert.equal(looksLikeRuleCorrection('> 引用背景\n请记住以后始终先跑 verify'), true);
  assert.equal(looksLikeRuleCorrection('以后不要默认使用 offset 分页'), true);

  for (const questionText of [
    '以后不要默认使用 offset 分页好不好？',
    'Should we never use offset pagination?',
  ]) {
    const qRes = await extractProjectRulesFromText({
      ctx,
      settings: {},
      projectId: pid,
      text: questionText,
      managedStore: store,
    });
    assert.equal(qRes.skipped, 'no-correction-cue');
    assert.equal(qRes.llmCalls, 0);
  }
  assert.equal(llmCalls, 0);

  // 边聊边记 off -> 0 LLM calls even with explicit correction cue.
  await store.setPrefs({ autoLedger: false });
  const disabled = await extractProjectRulesFromText({
    ctx,
    settings: {},
    projectId: pid,
    text: '不要默认使用 offset 分页',
    managedStore: store,
  });
  assert.equal(disabled.llmCalls, 0);
  assert.equal(disabled.skipped, 'auto-ledger-off');
  assert.equal(llmCalls, 0);
  await store.setPrefs({ autoLedger: true });

  // Enabled without correction cue -> 0 LLM calls.
  const nonCue = await extractProjectRulesFromText({
    ctx,
    settings: {},
    projectId: pid,
    text: '今天先修一下首页按钮边距',
    managedStore: store,
  });
  assert.equal(nonCue.llmCalls, 0);
  assert.equal(llmCalls, 0);

  // Enabled with correction cue -> 1 LLM call, writes project rule cleanly.
  const enabled = await extractProjectRulesFromText({
    ctx,
    settings: {},
    projectId: pid,
    text: '不要默认使用 offset 分页，接口列表路径 C:\\Users\\bob\\api 用 cursor',
    managedStore: store,
  });
  assert.equal(enabled.ok, true);
  assert.equal(enabled.llmCalls, 1);
  assert.equal(llmCalls, 1);
  assert.equal(enabled.added.length, 1);
  const snap = store.getSnapshot(pid);
  assert.ok(snap.rules.some((r) => r.text.includes('cursor') && r.source === 'auto'));
  assert.equal(enabled.activities.length, 1, 'one undoable 边聊边记 activity');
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

  // 1. Real strata/fold-landed with auto:true -> 0 LLM calls, premature unresolved fold does not lock out later retry.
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
  assert.equal(foldRes.skipped, 'unmanaged-or-unknown-session');
  // Attach session -> pidA and retry same foldId `f1` (P2-11): now attaches archiveRef cleanly!
  engine.index.ensure('sess-e2e-1').projectId = pidA;
  const foldResAttached = await engine.handleFoldLandedM3({
    sessionId: 'sess-e2e-1',
    foldId: 'f1',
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

  // 2. Real inspectStrataArchive RPC reads archive & enforces project ownership (P1-3).
  await assert.rejects(
    () => engine.endpoints.inspectStrataArchive({ archiveRef: 'strata://archive/sess-e2e-1/f1' }),
    (err) => err?.code === 'slate/invalid-project',
  );
  const crossProjDenied = await engine.endpoints.inspectStrataArchive({
    projectId: pidB,
    archiveRef: 'strata://archive/sess-e2e-1/f1',
  });
  assert.equal(crossProjDenied.ok, false);
  assert.equal(crossProjDenied.status, 'forbidden');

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

  // 3. Cross-project recurring rule privacy (P1-4) + expectedTextDigest/idempotency + real DSH-Mem0 promoteRule.
  const sharedRuleText = 'Always run npm run verify before opening a PR';
  const pidC = 'pc333333333333333';
  await engine.managedStore.ensureProject(pidC, { name: 'SecretThirdRepoName' });
  await engine.managedStore.addRule(pidA, { id: 'r_verify_a', text: sharedRuleText, source: 'manual', active: true });
  await engine.managedStore.addRule(pidB, { id: 'r_verify_b', text: sharedRuleText, source: 'manual', active: true });
  await engine.managedStore.addRule(pidC, { id: 'r_only_c', text: 'Private rule only in RepoC', source: 'manual', active: true });

  const overlayA = await engine.endpoints.getOverlayState({ projectId: pidA });
  assert.ok(overlayA.recurringRules.some((g) => g.text === sharedRuleText && g.count === 2 && g.ruleId === 'r_verify_a'));
  assert.equal(JSON.stringify(overlayA.recurringRules).includes('SecretThirdRepoName'), false);
  assert.equal(JSON.stringify(overlayA.recurringRules).includes(pidB), false);

  const sharedDigest = ovTextDigest(sharedRuleText);
  const badDigest = await engine.endpoints.promoteRuleToMem0({
    projectId: pidA,
    ruleId: 'r_verify_a',
    expectedTextDigest: ovTextDigest('Different rule text'),
    confirmedByUser: true,
  });
  assert.equal(badDigest.ok, false);
  assert.equal(badDigest.reason, 'rule-text-mismatch');

  const unconfirmed = await engine.endpoints.promoteRuleToMem0({
    projectId: pidA,
    ruleId: 'r_verify_a',
    expectedTextDigest: sharedDigest,
    confirmedByUser: false,
  });
  assert.equal(unconfirmed.ok, false);
  assert.equal(unconfirmed.reason, 'unconfirmed');

  const confirmed = await engine.endpoints.promoteRuleToMem0({
    projectId: pidA,
    ruleId: 'r_verify_a',
    expectedTextDigest: sharedDigest,
    confirmedByUser: true,
  });
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.event, 'ADD');
  assert.ok(memRecords.some((m) => m.memory.includes('npm run verify') && (m.scope === 'global' || m.metadata?.slate_scope === 'global')));

  // Second call for same rule/digest is idempotent (P1-7).
  const idemp = await engine.endpoints.promoteRuleToMem0({
    projectId: pidA,
    ruleId: 'r_verify_a',
    expectedTextDigest: sharedDigest,
    confirmedByUser: true,
  });
  assert.equal(idemp.ok, true);
  assert.equal(idemp.idempotent, true);

  // Disabled rule cannot be promoted (P1-6).
  await engine.managedStore.toggleRule(pidB, 'r_verify_b', false);
  const inactivePromote = await engine.endpoints.promoteRuleToMem0({
    projectId: pidB,
    ruleId: 'r_verify_b',
    expectedTextDigest: sharedDigest,
    confirmedByUser: true,
  });
  assert.equal(inactivePromote.ok, false);
  assert.equal(inactivePromote.reason, 'rule-inactive');
  await engine.managedStore.toggleRule(pidB, 'r_verify_b', true);

  // Promoting matching rule from RepoB deduplicates cleanly via Mem0 DEDUP.
  const dedupedPromote = await engine.endpoints.promoteRuleToMem0({
    projectId: pidB,
    ruleId: 'r_verify_b',
    expectedTextDigest: sharedDigest,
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

test('P1/P2 regressions: manual progress preserved across 45 folds, per-session f1 coexistence, topic redaction, auto!==false 0-LLM, handoff unmutable', async () => {
  const dir = mkdtempSync(join(TMP_HOME, 'reg-p1-'));
  const store = createManagedDocStore({ dshHome: dir });
  const pid = 'p5555666677778888';
  await store.ensureProject(pid, { name: 'RegProj' });
  await store.mutateDoc(pid, (doc) => {
    doc.progress.push({ id: 'manual_prog_1', text: 'Manual milestone kept permanently', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    doc.progress.push({ id: 'tool_prog_1', text: 'Recorded via slate_record', source: 'user-quote', status: 'active', createdAt: 2, updatedAt: 2 });
  });

  // P1-2: two different sessions each with foldId f1 both persist.
  await store.attachArchiveRef(pid, { foldId: 'f1', sessionId: 'sess-alpha', topic: 'Alpha f1', archiveRef: 'strata://archive/sess-alpha/f1', auto: true });
  await store.attachArchiveRef(pid, { foldId: 'f1', sessionId: 'sess-beta', topic: 'Beta f1', archiveRef: 'strata://archive/sess-beta/f1', auto: true });
  let proj = await store.readProject(pid);
  assert.ok(proj.doc.progress.some((it) => it.sessionId === 'sess-alpha' && it.foldId === 'f1'));
  assert.ok(proj.doc.progress.some((it) => it.sessionId === 'sess-beta' && it.foldId === 'f1'));

  // P1-1: append 45 auto folds -> manual/slate_record progress items remain untouched.
  for (let i = 2; i <= 46; i += 1) {
    await store.attachArchiveRef(pid, {
      foldId: `f${i}`,
      sessionId: 'sess-alpha',
      topic: `Auto fold ${i}`,
      archiveRef: `strata://archive/sess-alpha/f${i}`,
      auto: true,
    });
  }
  proj = await store.readProject(pid);
  assert.ok(proj.doc.progress.some((it) => it.id === 'manual_prog_1'));
  assert.ok(proj.doc.progress.some((it) => it.id === 'tool_prog_1'));
  const foldItems = proj.doc.progress.filter((it) => it.source === 'strata-auto-fold');
  assert.equal(foldItems.length, 40);

  // P2-15: muting a handoff injection does NOT create a mutedRules suppression policy; setRuleMutePolicy refuses handoff.
  await store.appendInjection(pid, { id: 'inj_ho_1', kind: 'handoff', summary: 'First turn handoff', body: 'brief', muted: false, at: 100 });
  await store.muteInjection(pid, 'inj_ho_1', true);
  assert.equal((await store.readProject(pid)).meta.mutedRules.length, 0, 'handoff mute must not add mutedRules suppression entry');
  const mutePolHandoff = await store.setRuleMutePolicy(pid, { kind: 'handoff', summary: 'handoff', muted: true });
  assert.equal(mutePolHandoff.ok, false);
  assert.equal(mutePolHandoff.reason, 'cannot-mute-handoff');

  // P2-10 & P1-3: auto normalization, full topic path redaction, and archiveRef mismatch rejection.
  const normMissingAuto = normalizeFoldLandedFull({
    sessionId: 'sess-1',
    foldId: 'f9',
    topic: 'Fix C:\\Users\\alice\\secret and /Users/alice/app',
    archiveRef: 'strata://archive/sess-1/f9',
  });
  assert.equal(normMissingAuto.auto, true, 'missing auto defaults safely to auto=true');
  assert.equal(normMissingAuto.topic.includes('alice'), false, 'OS paths scrubbed from topic');

  assert.equal(
    normalizeFoldLandedFull({ sessionId: 'sess-1', foldId: 'f9', archiveRef: 'strata://archive/sess-OTHER/f9' }),
    null,
    'mismatched sessionId in archiveRef rejected',
  );
  assert.equal(
    normalizeFoldLandedFull({ sessionId: 'sess-1', foldId: 'f9', archiveRef: 'strata://archive/sess-1/f999' }),
    null,
    'mismatched foldId in archiveRef rejected',
  );
});

test('P1-5/P1-8/P2-12/P2-13/P2-14/P2-16: decision target routing, remote error sanitization, docs PROGRESS.md archiveRef round-trip, multi-rule session reminders, QUEUED & manual fold evidence', async () => {
  const dir = mkdtempSync(join(TMP_HOME, 'reg-p2-'));
  const repoDir = join(dir, 'repo-docs-m3');
  mkdirSync(join(repoDir, 'docs'), { recursive: true });
  writeFileSync(join(repoDir, 'package.json'), JSON.stringify({ name: 'm3-docs-repo', scripts: { test: 'node --test' } }));

  // P1-5: host-decision & custom-decision routing matches runner.js.
  const hostDecTarget = resolveRuleLearningTarget({
    llm: {
      models: [{ provider: 'dec', model: 'dec-v1', capabilities: ['text'], metadata: { isDecisionModel: true } }],
      async *stream() {},
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'main', model: 'big' }) },
  }, { learnModelMode: 'auto' });
  assert.equal(hostDecTarget?.kind === 'host' || hostDecTarget?.kind === 'default', true);

  let customFetchCalls = 0;
  const customRes = await extractProjectRulesFromText({
    ctx: fakeCtx(),
    settings: {
      learnEnabled: true,
      learnModelMode: 'custom',
      learnDecisionBaseUrl: 'https://decision.example.com/v1',
      learnDecisionModel: 'dec-custom-1',
      learnDecisionApiKey: 'test-key-xyz',
    },
    projectId: 'p7777888899990000',
    text: '从现在起始终使用 cursor 分页，禁止 offset',
    fetchImpl: async () => {
      customFetchCalls += 1;
      return {
        ok: true,
        status: 200,
        async json() {
          return { choices: [{ message: { content: JSON.stringify({ rules: [{ text: '始终使用 cursor 分页，禁止 offset' }] }) } }] };
        },
      };
    },
  });
  assert.equal(customRes.ok, true);
  assert.equal(customRes.targetKind, 'custom');
  assert.equal(customFetchCalls, 1);

  // P1-8 & P2-16: sanitized remote reason + local save error + QUEUED vs synced state.
  let mem0Mode = 'queued';
  let localSaveShouldFail = false;
  const engineCtx = fakeCtx({
    mem0Sync: {
      version: 1,
      available: () => true,
      async promoteRule() {
        if (mem0Mode === 'bad-reason') return { ok: false, reason: 'EACCES /Users/alice/secret.db' };
        if (mem0Mode === 'queued') return { ok: true, event: 'QUEUED', eventId: 'evt_q_1' };
        return { ok: true, event: 'ADD', id: 'mem_add_1' };
      },
    },
  });
  const engine = createSlateEngine(engineCtx, { dshHome: dir });
  const pid = 'p7777888899990000';
  await engine.managedStore.preloadAll();
  await engine.managedStore.ensureProject(pid, { name: 'DocsRepo', repoRoot: repoDir });
  await engine.managedStore.mutateDoc(pid, (doc) => {
    doc.context.push({ id: 'ctx_1', text: 'Uses docs/PROGRESS.md sync', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
  });
  const preview = await engine.managedStore.inspectRepoInit(pid, repoDir, { locale: 'en', issueToken: true });
  const initRes = await engine.managedStore.commitRepoInit(pid, {
    initToken: preview.initToken,
    repoRoot: repoDir,
    progressStrategy: preview.conflicts.progressStrategy,
    agentsPolicy: preview.conflicts.agentsPolicy,
    existingDocsPolicy: 'merge',
    draftDigest: preview.draftDigest,
    locale: 'en',
  });
  assert.equal(initRes.ok, true);

  // P2-12 & P2-13: manual fold with archiveRef + passing check counts + decision -> persisted in docs/PROGRESS.md!
  engine.index.ensure('sess-docs-1').projectId = pid;
  const manualFold = await engine.handleFoldLandedM3({
    sessionId: 'sess-docs-1',
    foldId: 'f1',
    tier: 1,
    topic: 'Auth migration',
    summary: '已确定使用 JWT short-lived token；测试结果 14/14 passed',
    auto: false,
    archiveRef: 'strata://archive/sess-docs-1/f1',
    createdAt: new Date().toISOString(),
  });
  assert.equal(manualFold.auto, false);
  const parsedRepoDocs = readRepoDocsSync(repoDir);
  assert.ok(
    parsedRepoDocs?.doc?.progress?.some((it) => it.archiveRef === 'strata://archive/sess-docs-1/f1' && it.foldId === 'f1'),
    'archiveRef & foldId must round-trip through docs/PROGRESS.md',
  );
  const projAfterFold = await engine.managedStore.readProject(pid);
  assert.ok(projAfterFold.edits.some((e) => e.op === 'add:decision' && e.status === 'pending'));
  assert.ok(projAfterFold.edits.some((e) => e.op === 'add:progress' && e.observedPassed === 14));

  // Promote rule: queued -> promotedRulesCount stays 0, resync allowed -> ADD increments promotedRulesCount to 1, bad reason sanitized!
  await engine.managedStore.addRule(pid, { id: 'r_q', text: 'Verify docs round-trip before commit', active: true, source: 'manual' });
  const digest = ovTextDigest('Verify docs round-trip before commit');
  const qRes = await engine.endpoints.promoteRuleToMem0({ projectId: pid, ruleId: 'r_q', expectedTextDigest: digest, confirmedByUser: true });
  assert.equal(qRes.ok, true);
  assert.equal(qRes.promoteStatus, 'queued');
  assert.equal((await engine.endpoints.getOverlayState({ projectId: pid })).trioStats.promotedRulesCount, 0);

  mem0Mode = 'add';
  const sRes = await engine.endpoints.promoteRuleToMem0({ projectId: pid, ruleId: 'r_q', expectedTextDigest: digest, confirmedByUser: true });
  assert.equal(sRes.ok, true);
  assert.equal(sRes.promoteStatus, 'synced');
  assert.equal((await engine.endpoints.getOverlayState({ projectId: pid })).trioStats.promotedRulesCount, 1);

  await engine.managedStore.addRule(pid, { id: 'r_bad', text: 'Check error sanitization', active: true, source: 'manual' });
  mem0Mode = 'bad-reason';
  const badRes = await engine.endpoints.promoteRuleToMem0({
    projectId: pid,
    ruleId: 'r_bad',
    expectedTextDigest: ovTextDigest('Check error sanitization'),
    confirmedByUser: true,
  });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.reason, 'error', 'non-whitelisted reason must normalize to error');

  // Local save error after remote success returns promoted-local-save-failed!
  const origMark = engine.managedStore.markRulePromotedToMem0;
  engine.managedStore.markRulePromotedToMem0 = async () => {
    if (localSaveShouldFail) throw new Error('disk full /Users/alice');
    return origMark.apply(engine.managedStore, arguments);
  };
  mem0Mode = 'add';
  localSaveShouldFail = true;
  const localFailRes = await engine.endpoints.promoteRuleToMem0({
    projectId: pid,
    ruleId: 'r_bad',
    expectedTextDigest: ovTextDigest('Check error sanitization'),
    confirmedByUser: true,
  });
  assert.equal(localFailRes.ok, false);
  assert.equal(localFailRes.remotePromoted, true);
  assert.equal(localFailRes.reason, 'promoted-local-save-failed');
  localSaveShouldFail = false;

  // P2-14: per-(sessionId, ruleId) tracking allows Rule A on turn 2 and Rule B on turn 3 in the same session.
  await engine.managedStore.addRule(pid, { id: 'r_alpha', text: 'Use cursor pagination on ledger', active: true, source: 'manual' });
  await engine.managedStore.addRule(pid, { id: 'r_beta', text: 'Regenerate vitest snapshots before tagging', active: true, source: 'manual' });
  const rulePlanner = createRuleNoticePlanner({
    managedStore: engine.managedStore,
    index: new Map([['sess-multi-rule', { id: 'sess-multi-rule', projectId: pid }]]),
  });
  const msgTurn2 = [
    { role: 'user', content: [{ type: 'text', text: 'hi' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'ok' }] },
    { role: 'user', content: [{ type: 'text', text: 'update ledger endpoint' }] },
  ];
  const noticeA = rulePlanner('sess-multi-rule', { id: 'sess-multi-rule' }, msgTurn2, { maxChars: 800 });
  assert.equal(noticeA?.source?.ruleId, 'r_alpha');
  const msgTurn3 = [
    ...msgTurn2,
    { role: 'assistant', content: [{ type: 'text', text: 'done' }] },
    { role: 'user', content: [{ type: 'text', text: 'regenerate vitest snapshots now' }] },
  ];
  const noticeB = rulePlanner('sess-multi-rule', { id: 'sess-multi-rule' }, msgTurn3, { maxChars: 800 });
  assert.equal(noticeB?.source?.ruleId, 'r_beta', 'Rule A reminder must not block Rule B later in the same session');

  engine.dispose();
});

test('M3 Round-2 regressions: crafted PROGRESS archive forbidden, multi-session f1 manual fold, sibling privacy scrub, and fold conflict retry/rollback', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'slate-m3-r2-'));
  const repoDirA = join(dir, 'alpha-secret-folder');
  const repoDirB = join(dir, 'beta-private-dir');
  mkdirSync(repoDirA, { recursive: true });
  mkdirSync(repoDirB, { recursive: true });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const promotedPayloads = [];
  const ctx = fakeCtx({
    strataArchive: {
      version: 1,
      available: () => true,
      async readArchive(archiveRef) {
        if (archiveRef === 'strata://archive/sess-owner-a/f1') {
          return { ok: true, status: 'available', archiveRef, topic: 'Secret A', content: 'Project A private archive body' };
        }
        return { ok: false, status: 'missing', archiveRef };
      },
    },
    mem0Sync: {
      version: 1,
      available: () => true,
      async promoteRule(payload) {
        promotedPayloads.push(payload);
        return { ok: true, event: 'ADD', id: `mem_${promotedPayloads.length}` };
      },
    },
  });

  const engine = createSlateEngine(ctx, { dshHome: dir });
  const pidA = 'paaaa111122223333';
  const pidB = 'pbbbb444455556666';
  await engine.managedStore.preloadAll();
  await engine.managedStore.ensureProject(pidA, { name: 'AlphaPrivateName', repoRoot: repoDirA });
  await engine.managedStore.ensureProject(pidB, { name: 'BetaPrivateName', repoRoot: repoDirB });
  engine.projects.set(pidA, { name: 'AlphaPrivateName', kind: 'git', mode: 'auto', goal: null, revision: 0 });
  engine.projects.set(pidB, { name: 'BetaPrivateName', kind: 'git', mode: 'auto', goal: null, revision: 0 });

  // Init docs mode for repo B so docs/PROGRESS.md exists on disk.
  const prevB = await engine.managedStore.inspectRepoInit(pidB, repoDirB, { locale: 'en', issueToken: true });
  const initB = await engine.managedStore.commitRepoInit(pidB, {
    initToken: prevB.initToken,
    repoRoot: repoDirB,
    progressStrategy: prevB.conflicts.progressStrategy,
    agentsPolicy: prevB.conflicts.agentsPolicy,
    existingDocsPolicy: 'merge',
    draftDigest: prevB.draftDigest,
    locale: 'en',
  });
  assert.equal(initB.ok, true);

  // Item 1: Session A belongs to project A (in managed store / index), crafted archiveRef in B's PROGRESS.md MUST return forbidden!
  engine.index.ensure('sess-owner-a').projectId = pidA;
  await engine.managedStore.attachArchiveRef(pidA, {
    foldId: 'f1',
    sessionId: 'sess-owner-a',
    topic: 'Project A fold',
    archiveRef: 'strata://archive/sess-owner-a/f1',
    auto: true,
  });
  const progBPath = join(repoDirB, 'docs', 'PROGRESS.md');
  const existingProgB = readFileSync(progBPath, 'utf8');
  const forgedRefB64 = Buffer.from('strata://archive/sess-owner-a/f1', 'utf8').toString('base64url');
  const forgedLine = `- Forged ref <!-- slate:item id=prog_forged status=active source=strata-auto-fold created=1 updated=1 archiveRef=${forgedRefB64} foldId=f1 -->`;
  const updatedProgB = existingProgB.includes('<!-- slate:managed:end -->')
    ? existingProgB.replace('<!-- slate:managed:end -->', `${forgedLine}\n<!-- slate:managed:end -->`)
    : `${existingProgB}\n${forgedLine}\n`;
  writeFileSync(progBPath, updatedProgB, 'utf8');
  const ovB = await engine.endpoints.getOverlayState({ projectId: pidB });
  assert.ok(ovB.doc.progress.some((it) => it.archiveRef === 'strata://archive/sess-owner-a/f1'));
  const craftedByIndex = await engine.endpoints.inspectStrataArchive({
    projectId: pidB,
    archiveRef: 'strata://archive/sess-owner-a/f1',
  });
  assert.equal(craftedByIndex.ok, false);
  assert.equal(craftedByIndex.status, 'forbidden');

  // Even after sess-owner-a leaves engine.index, Project A's managed store still owns it -> still forbidden from B!
  engine.index.delete('sess-owner-a');
  const craftedByStore = await engine.endpoints.inspectStrataArchive({
    projectId: pidB,
    archiveRef: 'strata://archive/sess-owner-a/f1',
  });
  assert.equal(craftedByStore.ok, false);
  assert.equal(craftedByStore.status, 'forbidden');

  // Acknowledge external edit in B before testing Item 5 & Item 6 cleanly.
  const ackB = await engine.endpoints.acknowledgeExternalEdits({ projectId: pidB, relPaths: ['docs/PROGRESS.md'] });
  assert.equal(ackB.ok, true);

  // Item 2: Multi-session manual fold with identical foldId ('f1') produces distinct evidence & decisions (both retained).
  engine.index.ensure('sess-multi-1').projectId = pidA;
  engine.index.ensure('sess-multi-2').projectId = pidA;
  const fMulti1 = await engine.handleFoldLandedM3({
    sessionId: 'sess-multi-1',
    foldId: 'f1',
    tier: 1,
    topic: 'API layer',
    summary: '决定采用 Postgres 存储；测试 10/10 passed',
    auto: false,
    archiveRef: 'strata://archive/sess-multi-1/f1',
  });
  const fMulti2 = await engine.handleFoldLandedM3({
    sessionId: 'sess-multi-2',
    foldId: 'f1',
    tier: 1,
    topic: 'Cache layer',
    summary: '决定采用 Redis cache；测试 12/12 passed',
    auto: false,
    archiveRef: 'strata://archive/sess-multi-2/f1',
  });
  assert.equal(fMulti1.ok, true);
  assert.equal(fMulti2.ok, true);
  const stA = await engine.managedStore.readProject(pidA);
  const multiEvidences = stA.edits.filter((e) => e.source === 'fold-evidence');
  const multiDecisions = stA.edits.filter((e) => e.source === 'fold-manual');
  assert.equal(multiEvidences.length, 2, 'Both sessions with foldId=f1 must preserve fold-evidence');
  assert.equal(multiDecisions.length, 2, 'Both sessions with foldId=f1 must preserve fold-manual decision');

  // Item 3: Recurring rule scrubs all participating sibling names & root folder names across findRecurringRules, getOverlayState & Mem0 promote.
  const crossRuleText = 'Never call BetaPrivateName API from beta-private-dir workers';
  await engine.managedStore.addRule(pidA, { id: 'r_cross_a', text: crossRuleText, source: 'manual', active: true });
  await engine.managedStore.addRule(pidB, { id: 'r_cross_b', text: crossRuleText, source: 'manual', active: true });
  const recurringRaw = engine.managedStore.findRecurringRules(pidA);
  assert.equal(
    JSON.stringify(recurringRaw.map((g) => g.sourceProjects)).includes('BetaPrivateName'),
    false,
    'findRecurringRules sourceProjects must not expose raw sibling meta.name',
  );
  const ovA = await engine.endpoints.getOverlayState({ projectId: pidA });
  const recItem = ovA.recurringRules.find((g) => g.ruleId === 'r_cross_a');
  assert.ok(recItem);
  assert.equal(recItem.text.includes('BetaPrivateName'), false, 'sibling name must be scrubbed from recurring rule text');
  assert.equal(recItem.text.includes('beta-private-dir'), false, 'sibling root basename must be scrubbed from recurring rule text');
  assert.ok(recItem.text.includes('[project]'));
  const plainRuleItem = ovA.rules.find((r) => r.id === 'r_cross_a');
  assert.ok(plainRuleItem);
  assert.equal(plainRuleItem.text.includes('BetaPrivateName'), false, 'sibling name must also be scrubbed from overlay.rules');
  assert.equal(plainRuleItem.text.includes('beta-private-dir'), false, 'sibling root basename must also be scrubbed from overlay.rules');
  const promoteCross = await engine.endpoints.promoteRuleToMem0({
    projectId: pidA,
    ruleId: 'r_cross_a',
    expectedTextDigest: ovTextDigest(recItem.text),
    confirmedByUser: true,
  });
  assert.equal(promoteCross.ok, true);
  const ovAAfterPromo = await engine.endpoints.getOverlayState({ projectId: pidA });
  const ovAJson = JSON.stringify({ recurring: ovAAfterPromo.recurringRules, promoted: ovAAfterPromo.promotedMem0Rules });
  assert.equal(ovAJson.includes(pidB), false, 'sibling projectId must not leak via promotedMem0Rules');
  assert.equal(ovAJson.includes('BetaPrivateName'), false);
  assert.equal(ovAJson.includes('beta-private-dir'), false);
  assert.equal(promotedPayloads.at(-1).text.includes('BetaPrivateName'), false);
  assert.equal(promotedPayloads.at(-1).text.includes('beta-private-dir'), false);

  // Item 5 & Item 6: In docs mode, external conflict aborts attachArchiveRef cleanly (no internal commit) and never consumes seenFoldIds so retry succeeds!
  writeFileSync(progBPath, `${readFileSync(progBPath, 'utf8')}\n- Manual external edit unacked\n`, 'utf8');
  engine.index.ensure('sess-b-retry').projectId = pidB;
  const beforeCountB = (await engine.managedStore.readProject(pidB)).meta?.trioStats?.archiveLinksCount || 0;
  const conflictFold = await engine.handleFoldLandedM3({
    sessionId: 'sess-b-retry',
    foldId: 'f_conflict',
    tier: 1,
    topic: 'Retry topic',
    summary: '决定保持向后兼容；测试 8/8 passed',
    auto: false,
    archiveRef: 'strata://archive/sess-b-retry/f_conflict',
  });
  assert.equal(conflictFold.ok, false);
  assert.equal(conflictFold.reason, 'conflict');
  const stBDuringConflict = await engine.managedStore.readProject(pidB);
  assert.equal(
    stBDuringConflict.doc.progress.some((it) => it.archiveRef === 'strata://archive/sess-b-retry/f_conflict'),
    false,
    'conflict must rollback internal doc.progress commit in docs mode',
  );
  assert.equal(stBDuringConflict.meta?.trioStats?.archiveLinksCount || 0, beforeCountB);

  const ackB2 = await engine.endpoints.acknowledgeExternalEdits({ projectId: pidB, relPaths: ['docs/PROGRESS.md'] });
  assert.equal(ackB2.ok, true);
  const retryFold = await engine.handleFoldLandedM3({
    sessionId: 'sess-b-retry',
    foldId: 'f_conflict',
    tier: 1,
    topic: 'Retry topic',
    summary: '决定保持向后兼容；测试 8/8 passed',
    auto: false,
    archiveRef: 'strata://archive/sess-b-retry/f_conflict',
  });
  assert.equal(retryFold.ok, true);
  assert.notEqual(retryFold.deduped, true, 'previously failed fold must not be skipped via seenFoldIds');
  const parsedB = readRepoDocsSync(repoDirB);
  assert.ok(parsedB?.doc?.progress?.some((it) => it.archiveRef === 'strata://archive/sess-b-retry/f_conflict'));
  const stBAfterRetry = await engine.managedStore.readProject(pidB);
  assert.ok(stBAfterRetry.doc.progress.some((it) => it.archiveRef === 'strata://archive/sess-b-retry/f_conflict'));
  assert.equal(stBAfterRetry.meta?.trioStats?.archiveLinksCount, beforeCountB + 1);

  engine.dispose();
});
