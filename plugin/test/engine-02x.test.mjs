/**
 * End-to-end host integration tests for DSH-Slate 0.2.x
 * (AC-40, AC-41, AC-42, AC-45, AC-46, AC-47, AC-48, AC-49, X22–X24, SPEC §6 mem0Recall).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { createSlateEngine } from '../index.js';
import { DEFAULT_SETTINGS, resolveSettings, snapshotSettings } from '../src/settings.js';
import { classifyExecution, shellCheckTierWithRules } from '../src/observer.js';
import { mem0RecallCapabilities, searchMem0Recall } from '../src/interop.js';
import { checkRemindGates, LEARN_STORE_FILE, LLM_FILE, RULES_STORE_FILE } from '../scripts/remind-gates.mjs';
import { remindHost, PROJECT } from './helpers/remind-host.mjs';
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

test('AC-40: report workspace auto-detects as general (silences code kinds, keeps collaboration); setProjectMode persists & overrides', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-ac40-'));
  try {
    const reportDir = join(dir, 'demo-report');
    const codeDir = join(dir, 'MyApp');
    await mkdir(reportDir, { recursive: true });
    await mkdir(codeDir, { recursive: true });
    await writeFile(join(reportDir, 'progress.md'), '# Progress\n- [ ] run test\n');
    await writeFile(join(reportDir, 'report.pdf'), 'fake pdf');
    await writeFile(join(codeDir, 'package.json'), '{"name":"my-app"}\n');

    const h = await remindHost({ dir });
    try {
      const sRep = h.session('session-rep', { projectId: PROJECT, cwd: reportDir });
      h.engine.projects.set(PROJECT, { name: 'demo-report', kind: 'cwd', revision: 0 });
      await h.engine.refreshProjectModeAndRules(PROJECT);

      assert.equal(h.engine.detectedModeOf(PROJECT), 'general');
      assert.equal(h.engine.effectiveModeOf(PROJECT), 'general');

      // In general mode: code edit without check produces NO gap / NO stale.
      sRep.turnStart();
      sRep.user('整理一下测试脚本');
      await sRep.step();
      await sRep.edit('scripts/analyze.py');
      h.advance(1000);
      await sRep.step();
      assert.equal(sRep.turnStopping().length, 0, 'general mode silences gap at gate');
      sRep.turnEnd();
      assert.equal(h.log(PROJECT).filter((e) => e.kind === 'gap' || e.kind === 'stale').length, 0);

      // Collaboration kind (conflict) STILL fires in general mode!
      const sOther = h.session('session-rep-2', { projectId: PROJECT, cwd: reportDir });
      sOther.turnStart();
      await sOther.step();
      await sOther.edit('notes/shared.py');
      h.advance(1000);
      sRep.turnStart();
      await sRep.step();
      await sRep.edit('notes/shared.py');
      assert.equal(h.log(PROJECT).filter((e) => e.kind === 'conflict').length, 1, 'conflict still active in general mode');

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

      // In 0.3.2 speculative gap/stale never fire even after switching to code mode.
      sRep.turnStart();
      await sRep.step();
      await sRep.edit('scripts/analyze2.py');
      assert.equal(sRep.turnStopping().length, 0, 'speculative gap removed in 0.3.2');
      sRep.turnEnd();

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
    await rm(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// AC-41: Non-code outputs, onTurnDiff timestamp & delete fix, B-tier & runner scope
// ---------------------------------------------------------------------------

test('AC-41: non-code outputs, onTurnDiff pre-check bash & deletes, py_compile scope, and B-tier scripts do not trigger stale/gap', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-a');

    // 1. Non-code artifacts (.pdf, .png, .pptx, .xlsx, .csv, .zip) never trigger gap.
    s.turnStart();
    s.user('生成报告产物');
    await s.step();
    for (const f of ['out/report.pdf', 'out/chart.png', 'out/deck.pptx', 'out/data.xlsx', 'out/metrics.csv', 'out/archive.zip']) {
      await s.edit(f);
    }
    assert.equal(s.turnStopping().length, 0, 'non-code artifacts never trigger gap');
    s.turnEnd();
    assert.equal(h.log().length, 0);

    // 2. Speculative stale is removed in 0.3.2: py_compile does not trigger stale on .js OR .py edits.
    await turn(h, s, [() => s.bash('python3 -m py_compile app/main.py', 0)]);
    s.turnStart();
    await s.step();
    await s.edit('web/widget.js');
    h.advance(1000);
    await s.step();
    await s.bash('npm test', 0);
    h.advance(1000);
    await s.step();
    assert.equal(s.turnStopping().length, 0, 'py_compile not made stale by .js edit');
    s.turnEnd();
    assert.equal(h.log().filter((e) => e.kind === 'stale').length, 0);

    s.turnStart();
    await s.step();
    await s.edit('app/main.py');
    h.advance(1000);
    await s.step();
    await s.bash('npm test', 0);
    h.advance(1000);
    await s.step();
    assert.equal(s.turnStopping().length, 0, 'speculative stale removed in 0.3.2');
    assert.equal(h.log().filter((e) => e.kind === 'stale').length, 0);
    s.turnEnd();

    // 3. B-tier script (scripts/build_report.py) passing does NOT trigger stale later.
    const sB = h.session('session-b');
    await turn(h, sB, [() => sB.bash('python3 scripts/build_report.py', 0)]);
    sB.turnStart();
    await sB.step();
    await sB.edit('app/helper.py');
    h.advance(1000);
    await sB.step();
    await sB.bash('pytest', 0);
    h.advance(1000);
    await sB.step();
    assert.equal(sB.turnStopping().length, 0, 'B-tier build_report.py does not trigger stale');
    sB.turnEnd();

    // 4. onTurnDiff: pre-check bash artifact + deleted file after check do NOT push lastCodeEditAt past lastVerifyAt.
    const sDiff = h.session('session-diff');
    sDiff.turnStart();
    await sDiff.step();
    await sDiff.bash('python3 -m py_compile app/main.py', 0);
    const verifyAt = sDiff.rec.rm.lastVerifyAt;
    h.advance(2000);
    // Cleanup shell command after check (no write/edit tool, no guessed bash edit)
    await sDiff.bash('rm -f tmp/old.py', 0);
    h.reminders.onTurnDiff(sDiff.rec, [
      { path: 'scripts/generated.py', status: 'added' },
      { path: 'tmp/old.py', status: 'deleted' },
    ]);
    assert.ok(sDiff.rec.rm.lastCodeEditAt <= verifyAt, 'onTurnDiff timestamp clamped to <= lastVerifyAt');
    assert.equal(sDiff.rec.rm.files.some((f) => f.path === 'tmp/old.py'), false, 'deleted file skipped');
    assert.equal(sDiff.turnStopping().length, 0, 'no false stale from pre-check bash artifact or delete');
    sDiff.turnEnd();
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------------------
// AC-42: Single-turn global gate cap = 1
// ---------------------------------------------------------------------------

test('AC-42: 4 failing runners in the same turn trigger onTurnStopping at most 1 time', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-cap');
    s.turnStart();
    await s.step();
    for (const cmd of ['npm test', 'npm run lint', 'npm run build', 'npm run typecheck']) {
      await s.bash(cmd, 1);
      h.advance(1000);
      await s.step();
    }

    let stops = 0;
    for (let i = 0; i < 6; i += 1) {
      const gated = s.turnStopping();
      if (!gated.length) break;
      stops += 1;
      await s.step();
    }
    assert.equal(stops, 1, 'global single-turn gate cap = 1 even with 4 failing runners');
    s.turnEnd();
    assert.equal(h.log().filter((e) => e.kind === 'failing').length, 1, 'no extra dump at turnEnd');
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------------------
// AC-45: reportWrongReminder, quickRules, applyQuickRule, getRules, revoke/restore/revert
// ---------------------------------------------------------------------------

test('AC-45: reportWrongReminder + applyQuickRule takes effect immediately; getRules exposes version & rulesVersion; revoke/restore/revert work', async () => {
  const h = await remindHost({ settings: { remindLevel: 'standard' } });
  try {
    const s = h.session('session-qr');
    s.turnStart();
    s.user('跑一下探针脚本');
    await s.step();
    await s.bash('pytest --dry-run', 1);
    const gated = s.turnStopping();
    assert.equal(gated.length, 1);
    const failEntry = h.log()[0];
    assert.equal(failEntry.kind, 'failing');

    // getQuickRules returns concrete drafts for .dat
    const qrRes = h.engine.endpoints.getQuickRules({
      projectId: PROJECT,
      kind: 'gap',
      params: { files: ['reports/scan.dat'] },
      locale: 'zh',
    });
    assert.ok(qrRes.quickRules.length >= 1 && qrRes.quickRules.length <= 3);

    // reportWrongReminder closes the cause, writes feedback.jsonl, and returns quickRules
    const rep = await h.engine.endpoints.reportWrongReminder({
      projectId: PROJECT,
      sessionId: s.id,
      causeId: failEntry.causeId,
      reason: 'not-code',
      note: 'dry-run is a probe, not a failure',
    });
    assert.equal(rep.closed, true);
    assert.ok(rep.feedbackId);
    assert.ok(rep.quickRules.length >= 1);

    const fb = await h.engine.learnStore.readFeedback(PROJECT);
    assert.equal(fb.length, 1);
    assert.equal(fb[0].reason, 'not-code');

    // Apply the *.dat quick rule immediately
    const datDraft = qrRes.quickRules.find((d) => d.rule.type === 'pathClass');
    assert.ok(datDraft, 'quick rule draft for pathClass generated');
    const applied = await h.engine.endpoints.applyQuickRule({ projectId: PROJECT, rule: datDraft.rule });
    assert.equal(applied.version, 1);
    assert.equal(applied.rulesVersion, 1);

    // Subsequent conflict check on another .dat file is ignored because *.dat is classified as doc!
    assert.equal(h.engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/scan2.dat'), 'doc');
    s.turnEnd();

    // getRules returns both version and rulesVersion (X11-safe)
    const rulesView = await h.engine.endpoints.getRules({ projectId: PROJECT });
    assert.equal(rulesView.version, 1);
    assert.equal(rulesView.rulesVersion, 1);
    assert.equal(rulesView.rules.length, 1);

    // observer shellCheckTierWithRules & classifyExecution honor verifyCommand / probeCommand rules
    await h.engine.endpoints.applyQuickRule({
      projectId: PROJECT,
      rule: {
        type: 'verifyCommand',
        match: { exe: 'my-checker' },
        effect: { tier: 'A' },
      },
    });
    const q = h.engine.ruleCompiler.queryFor(PROJECT);
    assert.equal(shellCheckTierWithRules('my-checker --all', q), 'A');
    assert.deepEqual(
      classifyExecution('my-checker --all', { status: 'passed' }, { ruleQuery: q }),
      { interesting: true, tier: 'A' }
    );

    // revokeRule & restoreRule
    const rev = await h.engine.endpoints.revokeRule({ scope: 'project', projectId: PROJECT, ruleId: applied.rule.id });
    assert.equal(rev.ok, true);
    assert.equal(h.engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/scan2.dat'), null);

    const rest = await h.engine.endpoints.restoreRule({ scope: 'project', projectId: PROJECT, ruleId: applied.rule.id });
    assert.equal(rest.ok, true);
    assert.equal(h.engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/scan2.dat'), 'doc');

    // revertRules preserves user rules
    const rv = await h.engine.endpoints.revertRules({ scope: 'project', projectId: PROJECT, targetVersion: 1 });
    assert.equal(rv.ok, true);
    assert.ok(rv.version > rest.version);
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------------------
// AC-46, AC-47, AC-48, AC-49: Learning runner end-to-end
// ---------------------------------------------------------------------------

test('AC-46 / AC-47 / AC-48: rerun-pass deadlock unlocked, dual-track routing (auto-apply vs suggestion), 0-token when off, privacy redaction', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-learn-e2e-'));
  try {
    const repo = join(dir, 'repo');
    await mkdir(join(repo, '.git'), { recursive: true });
    await writeFile(join(repo, 'package.json'), '{"name":"learn-test"}\n');

    let llmCalls = 0;
    const mock = mockLlmServices((options) => {
      llmCalls += 1;
      // AC-48 checks on real outgoing LLM request:
      assert.equal(options.purpose, 'dsh-slate/rule-learning', 'X22 purpose must be set');
      assert.equal('sessionId' in options, false, 'X22 must not pass sessionId');
      const promptText = options.messages?.[0]?.content?.[0]?.text || '';
      assert.equal(promptText.includes(FAKE_SECRET), false, 'AC-48: secret must be redacted');
      assert.equal(promptText.includes(repo), false, 'AC-48: project absolute path must not leak');

      // Find feedback ref F1 in prompt
      const fbRefMatch = promptText.match(/\[(F\d+)\]/);
      const fbRef = fbRefMatch ? fbRefMatch[1] : 'F1';
      return {
        json: {
          candidates: [
            // Safe local pathClass rule backed by F1 feedback -> auto-apply (even with 3 rerun-pass entries!)
            {
              scope: 'project',
              type: 'pathClass',
              match: { glob: ['**/*.dat'] },
              effect: { class: 'doc' },
              reason: '.dat files are generated measurement outputs',
              evidence: [{ ref: fbRef, quote: 'not code' }],
            },
            // High-impact projectMode rule -> suggestion (never auto-apply!)
            {
              scope: 'project',
              type: 'projectMode',
              match: { project: true },
              effect: { mode: 'general' },
              reason: 'Workspace is mostly reports',
              evidence: [{ ref: fbRef, quote: 'report workspace' }],
            },
          ],
          missEvidence: [],
          bugReports: [],
        },
        usage: { inputTokens: 300, outputTokens: 120, totalTokens: 420 },
      };
    });

    let settings = { ...DEFAULT_SETTINGS, learnEnabled: false };
    const ctx = {
      get(name) {
        if (name === 'llm') return mock.llm;
        if (name === 'agentDefaultModel') return mock.agentDefaultModel;
        return undefined;
      },
      on() { return () => {}; },
    };

    const engine = createSlateEngine(ctx, {
      getSettings: () => settings,
      dshHome: join(dir, 'dsh-home'),
    });
    engine.mountHooks(ctx);

    const T0 = Date.now() - 60_000;
    const rec = engine.index.ensure('session-l1');
    Object.assign(rec, {
      cwd: repo,
      workspacePath: repo,
      projectId: PROJECT,
      live: true,
      events: [
        { type: 'user/message', source: { kind: 'user' }, text: `check ${repo}/reports/a.dat`, at: T0 + 1000 },
        { type: 'assistant/message', text: `${'a'.repeat(590)} ${FAKE_SECRET} done`, at: T0 + 2000 },
      ],
    });
    engine.projects.set(PROJECT, { name: 'learn-test', kind: 'git', mode: 'auto', revision: 0 });
    await engine.refreshProjectModeAndRules(PROJECT);

    // AC-48: When learnEnabled is false, maybeRunIdle makes 0 LLM calls.
    const idleOff = await engine.learnRunner.maybeRunIdle();
    assert.equal(idleOff.skipped, true);
    assert.equal(llmCalls, 0);

    // Seed 3 historical rerun-pass stale entries + 1 wrong feedback entry on .dat files (AC-46)
    const logList = engine.reminders.logs;
    logList.set(PROJECT, [
      { id: 'r1', at: T0 + 1000, sessionId: 'session-l1', projectId: PROJECT, kind: 'stale', causeId: 'c0000000000000001', causeKey: 'npm test', response: 'ok', responseCode: 'rerun-pass', params: { files: ['reports/a.dat'], cmd: 'npm test' } },
      { id: 'r2', at: T0 + 2000, sessionId: 'session-l1', projectId: PROJECT, kind: 'stale', causeId: 'c0000000000000002', causeKey: 'npm test', response: 'ok', responseCode: 'rerun-pass', params: { files: ['reports/b.dat'], cmd: 'npm test' } },
      { id: 'r3', at: T0 + 3000, sessionId: 'session-l1', projectId: PROJECT, kind: 'stale', causeId: 'c0000000000000003', causeKey: 'npm test', response: 'ok', responseCode: 'rerun-pass', params: { files: ['reports/c.dat'], cmd: 'npm test' } },
    ]);
    await engine.learnStore.appendFeedback({
      projectId: PROJECT,
      sessionId: 'session-l1',
      causeId: 'c0000000000000003',
      reason: 'not-code',
      note: 'not code',
      at: T0 + 3500,
    });

    // Enable learning and invoke learnNow RPC
    settings = { ...settings, learnEnabled: true };
    const runRes = await engine.endpoints.learnNow({ projectId: PROJECT });
    assert.equal(runRes.status, 'ok');
    assert.equal(runRes.applied, 1, 'safe .dat pathClass rule auto-applied despite 3 rerun-pass entries (AC-46)');
    assert.equal(runRes.suggestions, 1, 'high-impact projectMode rule routed to suggestion (AC-47)');
    assert.equal(llmCalls, 1);

    // Auto-applied rule is active immediately in ruleCompiler
    assert.equal(engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/new.dat'), 'doc');

    // learnDisableApplied immediately pauses learned rules
    settings = { ...settings, learnDisableApplied: true };
    assert.equal(engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/new.dat'), null);
    settings = { ...settings, learnDisableApplied: false };
    assert.equal(engine.ruleCompiler.queryFor(PROJECT).classifyPath('reports/new.dat'), 'doc');

    // Accept the projectMode suggestion -> takes effect immediately
    const rulesState = await engine.endpoints.getRules({ projectId: PROJECT });
    assert.equal(rulesState.suggestions.length, 1);
    const sugId = rulesState.suggestions[0].id;
    const accepted = await engine.endpoints.acceptSuggestion({ projectId: PROJECT, candidateId: sugId });
    assert.equal(accepted.rule.type, 'projectMode');
    assert.equal(engine.effectiveModeOf(PROJECT), 'general');

    // Revoke the learned pathClass rule -> 30-day cooldown blocks re-learning it!
    const learnedRule = rulesState.rules.find((r) => r.type === 'pathClass');
    assert.ok(learnedRule);
    await engine.endpoints.revokeRule({ scope: 'project', projectId: PROJECT, ruleId: learnedRule.id });

    // Add new feedback for the same pattern and run learnNow again -> revoked cooldown rejects it!
    await engine.learnStore.appendFeedback({
      projectId: PROJECT,
      sessionId: 'session-l1',
      causeId: 'c0000000000000002',
      reason: 'not-code',
      note: 'again',
      at: T0 + 4500,
    });
    const runRes2 = await engine.endpoints.learnNow({ projectId: PROJECT });
    assert.equal(runRes2.applied, 0, 'revoked rule is NOT re-learned within 30-day cooldown (AC-47)');

    // getLearnState returns summary, runs, bugs
    const ls = await engine.endpoints.getLearnState({});
    assert.ok(ls.runs.length >= 2);
    assert.ok(ls.summary.monthTokens >= 420);
    assert.deepEqual(ls.summary.model, { provider: 'mock-provider', model: 'mock-model' });

    engine.dispose();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('AC-49: token cap stops run with 0 LLM calls, watermark prevents re-processing, and run.lock enforces mutual exclusion', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-ac49-'));
  try {
    const repo = join(dir, 'repo');
    await mkdir(repo, { recursive: true });
    let releaseHold;
    const holdPromise = new Promise((r) => { releaseHold = r; });

    const mock = mockLlmServices(async () => {
      await holdPromise;
      return {
        json: { candidates: [], missEvidence: [], bugReports: [] },
        usage: { inputTokens: 50, outputTokens: 20, totalTokens: 70 },
      };
    });

    let settings = { ...DEFAULT_SETTINGS, learnEnabled: true, learnMonthlyCap: 50000 };
    const ctx = {
      get: (n) => (n === 'llm' ? mock.llm : n === 'agentDefaultModel' ? mock.agentDefaultModel : undefined),
      on: () => () => {},
    };
    const engine = createSlateEngine(ctx, { getSettings: () => settings, dshHome: join(dir, 'dsh-home') });
    const rec = engine.index.ensure('session-lock');
    Object.assign(rec, { cwd: repo, workspacePath: repo, projectId: PROJECT, live: true });
    engine.projects.set(PROJECT, { name: 'cap-test', kind: 'cwd', mode: 'auto', revision: 0 });

    const T0 = Date.now() - 60_000;
    await engine.learnStore.appendFeedback({
      projectId: PROJECT,
      sessionId: 'session-lock',
      causeId: 'c1111111111111111',
      reason: 'not-code',
      at: T0 + 5000,
    });

    // 1. Concurrent runNow while lock is held returns status: 'locked'
    const firstRun = engine.learnRunner.runNow({ projectId: PROJECT, trigger: 'manual', force: true });
    await new Promise((r) => setTimeout(r, 25));
    const secondRun = await engine.learnRunner.runNow({ projectId: PROJECT, trigger: 'manual', force: true });
    assert.equal(secondRun.status, 'locked');
    releaseHold();
    const firstDone = await firstRun;
    assert.equal(firstDone.status, 'ok');
    assert.equal(mock.calls.length, 1);

    // 2. Watermark advanced -> running again with no new feedback makes 0 LLM calls!
    const repeatRun = await engine.learnRunner.runNow({ projectId: PROJECT, trigger: 'manual', force: true });
    assert.equal(repeatRun.status, 'ok');
    assert.equal(mock.calls.length, 1, 'watermark skipped already-processed feedback');

    // 3. Monthly cap already exceeded -> stops immediately with budget-cap and 0 LLM calls!
    await engine.learnStore.saveState((cur) => ({
      ...cur,
      usage: { ...cur.usage, inputTokens: 40000, outputTokens: 15000, totalTokens: 55000 },
    }));
    await engine.learnStore.appendFeedback({
      projectId: PROJECT,
      sessionId: 'session-lock',
      causeId: 'c2222222222222222',
      reason: 'not-code',
      at: T0 + 9000,
    });
    const capped = await engine.learnRunner.runNow({ projectId: PROJECT, trigger: 'manual', force: true });
    assert.equal(capped.status, 'budget-cap');
    assert.equal(mock.calls.length, 1, 'monthly cap stopped run with 0 LLM calls');

    engine.dispose();
  } finally {
    await rm(dir, { recursive: true, force: true });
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
  assert.match(checkRemindGates([['src/learn/runner.js', 'svc.stream(opts)']]).join(), /X22/);
  assert.match(checkRemindGates([[LLM_FILE, 'const options = { messages: [] }; llm.stream(options);']]).join(), /X22.*purpose/);
  assert.match(checkRemindGates([[LLM_FILE, 'const options = { purpose: "x", sessionId: "s1" };']]).join(), /X22.*sessionId/);

  // X23: v3/rules & v3/learn writes outside dedicated stores
  assert.match(checkRemindGates([['src/probe.js', 'writeFile("v3/rules/global.json", "{}")']]).join(), /X23/);
  assert.match(checkRemindGates([['src/probe.js', 'writeAtomicJson(join(root, "v3", "learn", "state.json"), {})']]).join(), /X23/);
  assert.deepEqual(checkRemindGates([[RULES_STORE_FILE, 'writeAtomicJson(join(root, "v3", "rules", "global.json"), {})']]), []);
  assert.deepEqual(checkRemindGates([[LEARN_STORE_FILE, 'writeAtomicJson(join(root, "v3", "learn", "state.json"), {})']]), []);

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

test('settings: 0.2.x learn settings default off, resolve valid ranges, and appear in snapshotSettings', () => {
  assert.equal(DEFAULT_SETTINGS.learnEnabled, false);
  assert.equal(DEFAULT_SETTINGS.learnFrequency, 'daily');
  assert.equal(DEFAULT_SETTINGS.learnRunInputCap, 60000);
  assert.equal(DEFAULT_SETTINGS.learnRunOutputCap, 16000);
  assert.equal(DEFAULT_SETTINGS.learnMonthlyCap, 2000000);

  const resolved = resolveSettings({ learnEnabled: true, learnFrequency: 'weekly', learnRunInputCap: 999999999 });
  assert.equal(resolved.learnEnabled, true);
  assert.equal(resolved.learnFrequency, 'weekly');
  assert.equal(resolved.learnRunInputCap, 60000, 'out-of-range cap falls back to default');

  const snap = snapshotSettings(resolved);
  assert.deepEqual(snap.learn, {
    enabled: true,
    modelMode: 'auto',
    customBaseUrl: '',
    customModel: '',
    customHasApiKey: false,
    frequency: 'weekly',
    onSessionEnd: false,
    disableApplied: false,
    runInputCap: 60000,
    runOutputCap: 16000,
    monthlyCap: 2000000,
  });
});

test('learn runner & rpc: counts cacheReadTokens/cacheWriteTokens in inputTokens and propagates errorCode', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'slate-learn-errcode-'));
  try {
    const repo = join(dir, 'repo');
    await mkdir(repo, { recursive: true });
    const T0 = Date.now() - 60_000;
    // 1. MAX_TOKENS failure with cached input tokens
    let mode = 'max-tokens';
    const llm = {
      listProviders: () => [{ id: 'p' }],
      stream() {
        return (async function* () {
          if (mode === 'max-tokens') {
            yield { type: 'text-delta', text: '{"candidates":[' };
            yield { type: 'usage', usage: { inputTokens: 147, cacheReadTokens: 8400, cacheWriteTokens: 1200, outputTokens: 4000 } };
            yield { type: 'finish', reason: { kind: 'max-tokens' } };
          } else {
            yield { type: 'text-delta', text: '{"candidates":[],"missEvidence":[],"bugReports":[]}' };
            yield { type: 'usage', usage: { inputTokens: 120, cacheReadTokens: 6000, cacheWriteTokens: 880, outputTokens: 200 } };
            yield { type: 'finish', reason: { kind: 'stop' } };
          }
        })();
      },
    };
    const agentDefaultModel = { currentSelection: () => ({ provider: 'p', model: 'reasoning-m' }) };
    const ctx = {
      get: (n) => (n === 'llm' ? llm : n === 'agentDefaultModel' ? agentDefaultModel : undefined),
      on: () => () => {},
    };
    const settings = { ...DEFAULT_SETTINGS, learnEnabled: true, learnRunOutputCap: 16000 };
    const engine = createSlateEngine(ctx, { getSettings: () => settings, dshHome: join(dir, 'dsh-home') });
    const rec = engine.index.ensure('s-cache');
    Object.assign(rec, { cwd: repo, workspacePath: repo, projectId: PROJECT, live: true });
    engine.projects.set(PROJECT, { name: 'demo', kind: 'git', goal: null, revision: 0 });

    await engine.learnStore.appendFeedback({
      projectId: PROJECT,
      sessionId: 's-cache',
      causeId: 'c3333333333333333',
      reason: 'not-code',
      at: T0 + 1000,
    });

    const failed = await engine.endpoints.learnNow({ projectId: PROJECT });
    assert.equal(failed.status, 'error');
    assert.equal(failed.errorCode, 'MAX_TOKENS');
    assert.equal(failed.inputTokens, 9747, 'includes inputTokens + cacheReadTokens + cacheWriteTokens');
    assert.equal(failed.outputTokens, 4000);
    assert.equal(engine.learnRunner.getSummary().lastRun.errorCode, 'MAX_TOKENS');

    // 2. Success run with cached input tokens
    mode = 'ok';
    const okRes = await engine.endpoints.learnNow({ projectId: PROJECT });
    assert.equal(okRes.status, 'ok');
    assert.equal(okRes.errorCode, undefined);
    assert.equal(okRes.inputTokens, 7000);
    assert.equal(okRes.outputTokens, 200);

    // 3. MONTHLY_CAP errorCode
    await engine.learnStore.saveState((cur) => ({
      ...cur,
      usage: { ...cur.usage, inputTokens: 1_900_000, outputTokens: 200_000, totalTokens: 2_100_000 },
    }));
    const capped = await engine.endpoints.learnNow({ projectId: PROJECT });
    assert.equal(capped.status, 'budget-cap');
    assert.equal(capped.errorCode, 'MONTHLY_CAP');

    engine.dispose();

    // 4. NO_SERVICE and NO_MODEL errorCodes
    const noSvcEngine = createSlateEngine(
      { get: () => undefined, on: () => () => {} },
      { getSettings: () => settings, dshHome: join(dir, 'no-svc') },
    );
    const rNoSvc = await noSvcEngine.endpoints.learnNow({});
    assert.equal(rNoSvc.errorCode, 'NO_SERVICE');
    noSvcEngine.dispose();

    const noModEngine = createSlateEngine(
      { get: (n) => (n === 'llm' ? { stream: () => {} } : undefined), on: () => () => {} },
      { getSettings: () => settings, dshHome: join(dir, 'no-mod') },
    );
    const rNoMod = await noModEngine.endpoints.learnNow({});
    assert.equal(rNoMod.errorCode, 'NO_MODEL');
    noModEngine.dispose();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('Multi-batch output budget threshold stops gracefully, filters builtin/subsumed rules, and getRules includes projectName', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'slate-learn-ux-'));
  const T0 = Date.UTC(2026, 11, 10, 0, 0, 0);
  try {
    const repo = join(dir, 'alpha-repo');
    await mkdir(repo, { recursive: true });
    let llmCalls = 0;

    const llm = {
      stream: () => (async function* () {
        llmCalls += 1;
        const payload = {
          candidates: [
            // Built-in commonsense noise (must be dropped):
            {
              scope: 'project',
              type: 'verifyCommand',
              match: { exe: 'mkdir' },
              effect: { tier: 'none' },
              reason: 'mkdir is not a check',
              evidence: [{ ref: 'F1', quote: 'not-code' }],
            },
            {
              scope: 'project',
              type: 'pathClass',
              match: { glob: ['**/*.pdf'] },
              effect: { class: 'ignore' },
              reason: 'pdf is not code',
              evidence: [{ ref: 'F1', quote: 'not-code' }],
            },
            {
              scope: 'project',
              type: 'pathClass',
              match: { glob: ['tmp/**'] },
              effect: { class: 'ignore' },
              reason: 'tmp is built-in ignored',
              evidence: [{ ref: 'F1', quote: 'not-code' }],
            },
            // Overlapping narrower + broader globs (must subsume to generated/**):
            {
              scope: 'project',
              type: 'pathClass',
              match: { glob: ['generated/*.ps1'] },
              effect: { class: 'ignore' },
              reason: 'narrow ps1',
              evidence: [{ ref: 'F1', quote: 'not-code' }],
            },
            {
              scope: 'project',
              type: 'pathClass',
              match: { glob: ['generated/**'] },
              effect: { class: 'ignore' },
              reason: 'generated helper scripts do not need tests',
              evidence: [{ ref: 'F1', quote: 'not-code' }],
            },
            {
              scope: 'project',
              type: 'pathClass',
              match: { glob: ['generated/*.py'] },
              effect: { class: 'ignore' },
              reason: 'narrow py',
              evidence: [{ ref: 'F1', quote: 'not-code' }],
            },
          ],
          missEvidence: [],
          bugReports: [],
        };
        yield { type: 'text-delta', text: JSON.stringify(payload) };
        // Spend 13000 / 16000 output tokens -> remaining 3000 < MIN_BATCH_OUTPUT_BUDGET (4000)
        yield { type: 'usage', usage: { inputTokens: 2000, outputTokens: 13000, totalTokens: 15000 } };
        yield { type: 'finish', reason: { kind: 'stop' } };
      })(),
    };
    const agentDefaultModel = { currentSelection: () => ({ provider: 'p', model: 'fast-m' }) };
    const ctx = {
      get: (n) => (n === 'llm' ? llm : n === 'agentDefaultModel' ? agentDefaultModel : undefined),
      on: () => () => {},
    };
    const settings = { ...DEFAULT_SETTINGS, learnEnabled: true, learnRunOutputCap: 16000 };
    const engine = createSlateEngine(ctx, { getSettings: () => settings, dshHome: join(dir, 'dsh-home') });
    const rec = engine.index.ensure('s-batch');
    Object.assign(rec, { cwd: repo, workspacePath: repo, projectId: PROJECT, live: true });
    engine.projects.set(PROJECT, { name: 'AlphaProject', kind: 'git', goal: null, revision: 0 });

    // Seed 1 neutral gap reminder under generated/ so generated/** routes to suggestion, plus 7 feedback entries (> MAX_ANCHORS_PER_BATCH = 5) so a 2nd batch WOULD be needed
    engine.reminders.logs.set(PROJECT, [
      { id: 'r-gen', at: T0 + 500, sessionId: 's-batch', projectId: PROJECT, kind: 'gap', causeId: 'c9999999999999999', causeKey: 'generated/run.py', response: 'ok', responseCode: 'check-pass', params: { files: ['generated/run.py'] } },
    ]);
    for (let i = 1; i <= 7; i += 1) {
      await engine.learnStore.appendFeedback({
        projectId: PROJECT,
        sessionId: 's-batch',
        causeId: `c444444444444444${i}`,
        reason: 'not-code',
        at: T0 + i * 1000,
      });
    }

    const res = await engine.endpoints.learnNow({ projectId: PROJECT });
    assert.equal(llmCalls, 1, 'must NOT send a 2nd batch when remaining output < MIN_BATCH_OUTPUT_BUDGET');
    assert.equal(res.status, 'budget-cap');
    assert.equal(res.batchesDone, 1);
    assert.equal(res.errorCode, 'TOKEN_CAP');
    assert.equal(res.suggestions, 1, 'only generated/** survives after builtin filtering & subsumption');

    // Backoff must NOT be incremented on graceful budget-cap stop
    const learnState = await engine.learnStore.readState();
    assert.equal(learnState.backoff.consecutiveFailures, 0);

    // getRules returns projectName for project-scoped rules/suggestions and null for global
    await engine.rulesStore.writeRule('global', null, {
      id: 'l-global-demo',
      enabled: true,
      type: 'probeCommand',
      match: { exe: 'custom-probe' },
      effect: { probe: true },
      source: { kind: 'learned', reason: 'global read-only helper' },
      note: 'global read-only helper',
    }, { by: 'learned' });

    const allRules = await engine.endpoints.getRules({});
    const sugg = allRules.suggestions.find((s) => s.rule?.match?.glob?.[0] === 'generated/**');
    assert.ok(sugg, 'generated/** suggestion persisted');
    assert.equal(sugg.projectName, 'AlphaProject');
    assert.equal(sugg.scope, 'project');
    assert.equal(allRules.suggestions.length, 1, 'no mkdir, .pdf, tmp/**, or narrower generated/*.ps1/py duplicates');

    const globalRule = allRules.rules.find((r) => r.id === 'l-global-demo');
    assert.ok(globalRule);
    assert.equal(globalRule.scope, 'global');
    assert.equal(globalRule.projectName, null);

    const projRules = await engine.endpoints.getRules({ projectId: PROJECT });
    assert.equal(projRules.suggestions[0].projectName, 'AlphaProject');
    assert.equal(projRules.rules.find((r) => r.id === 'l-global-demo').projectName, null);

    engine.dispose();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
