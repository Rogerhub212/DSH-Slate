/**
 * End-to-end host integration tests for DSH-Slate 0.2.x
 * (AC-40, AC-41, AC-45, X22–X24, SPEC §6 mem0Recall). The rule-learning runner tests
 * (AC-46–AC-49) went with the runner in 0.3.2.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { createSlateEngine } from '../index.js';
import {
  DECISION_MODEL_KEYS,
  DEFAULT_SETTINGS,
  LEGACY_LEARN_KEYS,
  resolveSettings,
  settingsLegacyDropOps,
  settingsResetOps,
  snapshotSettings,
} from '../src/settings.js';
import { classifyExecution, shellCheckTierWithRules } from '../src/observer.js';
import { mem0RecallCapabilities, searchMem0Recall } from '../src/interop.js';
import { checkRemindGates, LLM_FILE, RULES_STORE_FILE } from '../scripts/remind-gates.mjs';
import { sessionHost, PROJECT } from './helpers/session-host.mjs';
import { keepAlive } from './helpers/keep-alive.mjs';

const ROOT = join(import.meta.dirname, '..');
// Split fake secret so source never holds a raw token literal.
const FAKE_SECRET = 'sk-' + 'testsecret1234567890abcd';

function mockLlmServices(responder) {
  const calls = [];
  const llm = {
    listProviders: () => ['mock-provider'],
    async *stream(options) {
      calls.push(options);
      const out = await responder(options, calls.length);
      const text = typeof out?.text === 'string' ? out.text : JSON.stringify(out?.json ?? { candidates: [], missEvidence: [], bugReports: [] });
      yield { type: 'text-delta', text };
      yield {
        type: 'usage',
        usage: out?.usage || { inputTokens: 120, outputTokens: 60, totalTokens: 180 },
      };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const agentDefaultModel = {
    currentSelection: () => ({ provider: 'mock-provider', model: 'mock-model' }),
  };
  return { llm, agentDefaultModel, calls };
}

async function turn(h, s, actions = [], { user } = {}) {
  s.turnStart();
  if (user) s.user(user);
  await s.step();
  for (const act of actions) {
    await act();
    h.advance(1000);
    await s.step();
  }
  s.turnEnd();
}

// ---------------------------------------------------------------------------
// AC-40: General task mode auto-detection & setProjectMode persistence
// ---------------------------------------------------------------------------

test('AC-40: report workspace auto-detects as general; setProjectMode persists & overrides', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-ac40-'));
  try {
    const reportDir = join(dir, 'demo-report');
    const codeDir = join(dir, 'MyApp');
    await mkdir(reportDir, { recursive: true });
    await mkdir(codeDir, { recursive: true });
    await writeFile(join(reportDir, 'progress.md'), '# Progress\n- [ ] run test\n');
    await writeFile(join(reportDir, 'report.pdf'), 'fake pdf');
    await writeFile(join(codeDir, 'package.json'), '{"name":"my-app"}\n');

    const h = await sessionHost({ dir });
    try {
      const sRep = h.session('session-rep', { projectId: PROJECT, cwd: reportDir });
      h.engine.projects.set(PROJECT, { name: 'demo-report', kind: 'cwd', revision: 0 });
      await h.engine.refreshProjectModeAndRules(PROJECT);

      assert.equal(h.engine.detectedModeOf(PROJECT), 'general');
      assert.equal(h.engine.effectiveModeOf(PROJECT), 'general');

      sRep.turnStart();
      sRep.user('整理一下测试脚本');
      await sRep.step();
      await sRep.edit('scripts/analyze.py');
      h.advance(1000);
      await sRep.step();
      sRep.turnEnd();

      // Snapshot reflects general mode fields.
      const snap1 = h.snapshot();
      const proj1 = snap1.projects.find((p) => p.projectId === PROJECT);
      assert.equal(proj1.mode, 'auto');
      assert.equal(proj1.detectedMode, 'general');
      assert.equal(proj1.effectiveMode, 'general');

      // Manual override via RPC setProjectMode('code') takes effect immediately and persists.
      const switched = await h.engine.endpoints.setProjectMode({ projectId: PROJECT, mode: 'code' });
      assert.deepEqual(switched, {
        projectId: PROJECT,
        mode: 'code',
        detectedMode: 'general',
        effectiveMode: 'code',
      });
      const stored = await h.engine.store.readProject(PROJECT);
      assert.equal(stored.mode, 'code', 'mode persisted in v3 project state');

      // Software directory with package.json auto-detects as 'code'.
      const codePid = 'p1111222233334444';
      h.session('session-code', { projectId: codePid, cwd: codeDir });
      h.engine.projects.set(codePid, { name: 'MyApp', kind: 'cwd', revision: 0 });
      await h.engine.refreshProjectModeAndRules(codePid);
      assert.equal(h.engine.detectedModeOf(codePid), 'code');
      assert.equal(h.engine.effectiveModeOf(codePid), 'code');
    } finally {
      await h.close({ keep: true });
    }
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

// ---------------------------------------------------------------------------
// AC-41: onTurnDiff timestamp & delete fix
// ---------------------------------------------------------------------------

test('AC-41: onTurnDiff keeps a pre-check bash artifact before the check and skips deletes', async () => {
  const h = await sessionHost();
  try {
    // onTurnDiff: pre-check bash artifact + deleted file after check do NOT push lastCodeEditAt past lastVerifyAt.
    const sDiff = h.session('session-diff');
    sDiff.turnStart();
    await sDiff.step();
    await sDiff.bash('python3 -m py_compile app/main.py', 0);
    const verifyAt = sDiff.rec.rm.lastVerifyAt;
    h.advance(2000);
    // Cleanup shell command after check (no write/edit tool, no guessed bash edit)
    await sDiff.bash('rm -f tmp/old.py', 0);
    h.facts.onTurnDiff(sDiff.rec, [
      { path: 'scripts/generated.py', status: 'added' },
      { path: 'tmp/old.py', status: 'deleted' },
    ]);
    assert.ok(sDiff.rec.rm.lastCodeEditAt <= verifyAt, 'onTurnDiff timestamp clamped to <= lastVerifyAt');
    assert.equal(sDiff.rec.rm.files.some((f) => f.path === 'tmp/old.py'), false, 'deleted file skipped');
    sDiff.turnEnd();
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------------------
// AC-45 (0.3.2): getRules exposes version & rulesVersion; revoke/restore/revert work on user rules.
// The quick-rule and wrong-reminder RPCs went with the old rule learning; rules already on disk
// keep working.
// ---------------------------------------------------------------------------

test('AC-45: getRules exposes version & rulesVersion; revoke/restore/revert work; removed learn RPCs are gone', async () => {
  const h = await sessionHost();
  try {
    for (const name of ['reportWrongReminder', 'getQuickRules', 'applyQuickRule', 'acceptSuggestion', 'dismissSuggestion', 'learnNow', 'getLearnState', 'detectLearnModels', 'prepareDecisionAssist', 'assistDecisionModelSetup']) {
      assert.equal(typeof h.engine.endpoints[name], 'undefined', `${name} is removed`);
    }
    const s = h.session('session-qr');
    s.turnStart();
    s.user('跑一下探针脚本');
    await s.step();

    const saved = await h.engine.rulesStore.writeRule('project', PROJECT, {
      id: 'u-dat-doc',
      type: 'pathClass',
      enabled: true,
      match: { glob: ['**/*.dat'] },
      effect: { class: 'doc' },
      source: { kind: 'user' },
    }, { by: 'user' });
    await h.engine.refreshProjectModeAndRules(PROJECT);
    assert.equal(h.engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/scan2.dat'), 'doc');
    s.turnEnd();

    const rulesView = await h.engine.endpoints.getRules({ projectId: PROJECT });
    assert.equal(rulesView.version, saved.version);
    assert.equal(rulesView.rulesVersion, saved.version);
    assert.equal(rulesView.rules.length, 1);
    assert.equal('suggestions' in rulesView, false);

    await h.engine.rulesStore.writeRule('project', PROJECT, {
      id: 'u-my-checker',
      type: 'verifyCommand',
      enabled: true,
      match: { exe: 'my-checker' },
      effect: { tier: 'A' },
      source: { kind: 'user' },
    }, { by: 'user' });
    await h.engine.refreshProjectModeAndRules(PROJECT);
    const q = h.engine.ruleCompiler.queryFor(PROJECT);
    assert.equal(shellCheckTierWithRules('my-checker --all', q), 'A');
    assert.deepEqual(classifyExecution('my-checker --all', { status: 'passed' }, { ruleQuery: q }), { interesting: true, tier: 'A' });

    const rev = await h.engine.endpoints.revokeRule({ scope: 'project', projectId: PROJECT, ruleId: 'u-dat-doc' });
    assert.equal(rev.ok, true);
    assert.equal(h.engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/scan2.dat'), null);

    const rest = await h.engine.endpoints.restoreRule({ scope: 'project', projectId: PROJECT, ruleId: 'u-dat-doc' });
    assert.equal(rest.ok, true);
    assert.equal(h.engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/scan2.dat'), 'doc');

    const rv = await h.engine.endpoints.revertRules({ scope: 'project', projectId: PROJECT, targetVersion: 1 });
    assert.equal(rv.ok, true);
    assert.ok(rv.version > rest.version);
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------------------
// SPEC §6: mem0Recall capabilities, filtering, redaction & timeout degradation
// ---------------------------------------------------------------------------

test('SPEC §6 mem0Recall: capability check, slate-origin filtering, redaction, and timeout degradation', async () => {
  // Absent
  assert.deepEqual(mem0RecallCapabilities({ get: () => undefined }), {
    available: false,
    search: false,
    topics: false,
    origin: false,
    excludedPurposes: [],
    excludesSlate: false,
  });
  assert.equal((await searchMem0Recall({ get: () => undefined }, { projectId: PROJECT })).available, false);

  // origin !== true -> refuses recall
  const noOriginCtx = {
    get: (n) => (n === 'mem0Recall' ? {
      version: 1,
      capabilities: () => ({ search: true, topics: false, origin: false, excludedPurposes: ['dsh-slate/'] }),
      search: async () => [{ text: 'hello', origin: 'user' }],
    } : undefined),
  };
  assert.equal(mem0RecallCapabilities(noOriginCtx).excludesSlate, true);
  assert.deepEqual(await searchMem0Recall(noOriginCtx, { projectId: PROJECT }), {
    available: false,
    reason: 'missing-origin',
    items: [],
  });

  // Filters slate / slate-learning / dsh-slate/* provenance AND redacts secrets
  const goodCtx = {
    get: (n) => (n === 'mem0Recall' ? {
      version: 1,
      capabilities: () => ({ search: true, topics: false, origin: true, excludedPurposes: ['dsh-slate/'] }),
      search: async () => ({
        items: [
          { id: '1', text: 'From slate notice', origin: 'slate' },
          { id: '2', text: 'From slate learning', origin: 'slate-learning' },
          { id: '3', text: 'Laundered via provenance', origin: 'extracted', provenance: { purpose: 'dsh-slate/rule-learning' } },
          { id: '4', text: `User note with ${FAKE_SECRET}`, origin: 'user' },
        ],
      }),
    } : undefined),
  };
  const res = await searchMem0Recall(goodCtx, { projectId: PROJECT, limit: 10 });
  assert.equal(res.available, true);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].id, '4');
  assert.equal(res.items[0].text.includes(FAKE_SECRET), false, 'secret redacted via redactBlock');

  // Timeout via AbortController degrades cleanly without throwing
  const slowCtx = {
    get: (n) => (n === 'mem0Recall' ? {
      version: 1,
      capabilities: () => ({ search: true, topics: false, origin: true, excludedPurposes: ['dsh-slate/'] }),
      search: ({ signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      }),
    } : undefined),
  };
  const timedOut = await keepAlive(searchMem0Recall(slowCtx, { projectId: PROJECT, timeoutMs: 30 }));
  assert.equal(timedOut.available, false);
  assert.equal(timedOut.reason, 'timeout');
});

// ---------------------------------------------------------------------------
// FR-39: Static gates X22, X23, X24 (reverse probes + real plugin sources)
// ---------------------------------------------------------------------------

test('FR-39 X22 / X23 / X24: reverse probes catch violations and all real plugin host files pass', async () => {
  // X22: ctx.llm, .stream(, get('llm') outside allowed files
  assert.match(checkRemindGates([['src/probe.js', 'ctx.llm.stream({})']]).join(), /X22/);
  assert.match(checkRemindGates([['src/probe.js', "ctx.get('llm')"]]).join(), /X22/);
  assert.match(checkRemindGates([['src/learn/project-rules.js', 'svc.stream(opts)']]).join(), /X22/);
  assert.match(checkRemindGates([[LLM_FILE, 'const options = { messages: [] }; llm.stream(options);']]).join(), /X22.*purpose/);
  assert.match(checkRemindGates([[LLM_FILE, 'const options = { purpose: "x", sessionId: "s1" };']]).join(), /X22.*sessionId/);

  // X23: v3/rules & v3/learn writes outside dedicated stores
  assert.match(checkRemindGates([['src/probe.js', 'writeFile("v3/rules/global.json", "{}")']]).join(), /X23/);
  assert.match(checkRemindGates([['src/probe.js', 'writeAtomicJson(join(root, "v3", "learn", "state.json"), {})']]).join(), /X23/);
  assert.deepEqual(checkRemindGates([[RULES_STORE_FILE, 'writeAtomicJson(join(root, "v3", "rules", "global.json"), {})']]), []);
  assert.match(checkRemindGates([[join('src', 'learn', 'store.js'), 'writeAtomicJson(join(root, "v3", "learn", "state.json"), {})']]).join(), /X23/);

  // X24: new RegExp forbidden in src/rules/
  assert.match(checkRemindGates([['src/rules/evil.js', 'const r = new RegExp(pat);']]).join(), /X24/);

  // Real plugin source files pass all gates (X2, X18, X20, X22, X23, X24)
  async function walk(rel) {
    const out = [];
    for (const ent of await readdir(join(ROOT, rel), { withFileTypes: true })) {
      const child = join(rel, ent.name);
      if (ent.isDirectory()) out.push(...(await walk(child)));
      else if (/\.m?js$/.test(ent.name)) out.push(child);
    }
    return out;
  }
  const files = ['index.js', ...(await walk('src')), ...(await walk('lib'))].filter((f) => f !== join('lib', 'client.js'));
  const sources = await Promise.all(files.map(async (rel) => [rel.split('/').join(sep), await readFile(join(ROOT, rel), 'utf8')]));
  assert.deepEqual(checkRemindGates(sources), []);
});

test('settings (0.3.2): no rule-learning keys; old learn* values are ignored, dropped on save and unset on reset', () => {
  for (const key of LEGACY_LEARN_KEYS) assert.equal(key in DEFAULT_SETTINGS, false, `${key} has no default`);
  const old = {
    learnEnabled: true,
    learnModelMode: 'custom',
    learnFrequency: 'weekly',
    learnOnSessionEnd: true,
    learnDisableApplied: true,
    learnRunInputCap: 999999999,
    learnRunOutputCap: 'x',
    learnMonthlyCap: -1,
    learnDecisionModel: 'decision-1',
  };
  const resolved = resolveSettings(old);
  for (const key of LEGACY_LEARN_KEYS) assert.equal(key in resolved, false, `${key} is ignored on read`);
  assert.equal(resolved.learnDecisionModel, 'decision-1', '决策模型 stays');

  const snap = snapshotSettings(resolved);
  assert.equal('learn' in snap, false);
  assert.deepEqual(snap.decisionModel, { customBaseUrl: '', customModel: 'decision-1', customHasApiKey: false });

  const dropped = settingsLegacyDropOps(old).map((op) => op.path[0]).sort();
  assert.deepEqual(dropped, LEGACY_LEARN_KEYS.filter((k) => k in old).sort());
  assert.ok(settingsLegacyDropOps(old).every((op) => op.op === 'unset'));
  assert.deepEqual(settingsLegacyDropOps({ learnDecisionModel: 'decision-1' }), []);

  const resetKeys = new Set(settingsResetOps().map((op) => op.path[0]));
  for (const key of [...LEGACY_LEARN_KEYS, ...DECISION_MODEL_KEYS]) assert.ok(resetKeys.has(key), `${key} is unset on reset`);
});
