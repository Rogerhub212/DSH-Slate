import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createSlateEngine } from '../index.js';
import { createManagedDocStore } from '../src/docs/managed-store.js';
import { applyUndoEdit } from '../src/docs/undo.js';
import { createUserMessageCache } from '../src/docs/user-messages.js';
import { mountWriteTools, SLATE_TOOL_NAMES } from '../src/docs/write-tools.js';
import { buildHandoffBrief, createHandoffPlanner, HANDOFF_MAX_CHARS } from '../src/handoff/brief.js';
import { mountReminderHooks } from '../src/remind/deliver.js';
import { createIdentityResolver } from '../src/identity.js';
import { DEFAULT_SETTINGS, resolveSettings } from '../src/settings.js';
import { createSessionIndex, createTracker } from '../src/tracker.js';

async function withTempDir(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'slate-m1b-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function makeFakeRepo(baseDir) {
  const repo = join(baseDir, 'workspace-app');
  mkdirSync(repo, { recursive: true });
  writeFileSync(join(repo, 'README.md'), '# Demo\n');
  execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['add', 'README.md'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-m', 'init'], { cwd: repo, stdio: 'ignore' });
  return repo;
}

test('settings defaults: 0.3.0 keeps legacy reads intact while turning off 0.2.x reminders & learn by default and adding autonomyLevel', () => {
  assert.equal(DEFAULT_SETTINGS.remindEnabled, false);
  assert.equal(DEFAULT_SETTINGS.learnEnabled, false);
  assert.equal(DEFAULT_SETTINGS.autonomyLevel, 'default');
  assert.equal(DEFAULT_SETTINGS.handoffEnabled, true);

  const legacy = resolveSettings({
    remindEnabled: true,
    remindLevel: 'active',
    learnEnabled: true,
    autonomyLevel: 'confirm',
    handoffEnabled: false,
  });
  assert.equal(legacy.remindEnabled, true);
  assert.equal(legacy.remindLevel, 'active');
  assert.equal(legacy.learnEnabled, true);
  assert.equal(legacy.autonomyLevel, 'confirm');
  assert.equal(legacy.handoffEnabled, false);
});

test('write-tools: static 2 tools, SPEC quote enforcement, test-count guard, supersede event, confirm pending, zero repo writes', async () => {
  await withTempDir(async (dir) => {
    const repo = makeFakeRepo(dir);
    const dshHome = join(dir, 'dsh-home');
    let clock = 1700000000000;
    const registered = [];
    const emitted = [];
    const ctx = {
      tools: {
        register(def) {
          registered.push(def);
          return () => {};
        },
      },
      emit(name, payload) {
        emitted.push({ name, payload });
      },
    };

    const userMessageCache = createUserMessageCache({ root: join(dshHome, 'storages', 'dsh-slate'), now: () => clock });
    const managedStore = createManagedDocStore({ root: join(dshHome, 'storages', 'dsh-slate'), now: () => (clock += 50) });
    const identity = createIdentityResolver({
      git: async (_d, args) => (args[0] === 'rev-parse' ? `${repo}\n${repo}/.git` : 'https://example.com/org/demo.git'),
    });
    const index = createSessionIndex();
    const tracker = createTracker({ get: () => undefined }, {
      index,
      onUserMessage: (sid, entry) => userMessageCache.record(sid, entry),
    });

    const disposer = mountWriteTools(ctx, {
      managedStore,
      userMessageCache,
      identity,
      index,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => (clock += 100),
    });

    assert.deepEqual(registered.map((t) => t.name), SLATE_TOOL_NAMES);
    const propose = registered.find((t) => t.name === 'slate_propose');
    const record = registered.find((t) => t.name === 'slate_record');

    // Record a real user turn into tracker + cache.
    const session = { id: 'sess-write-1', cwd: repo };
    tracker.handleEvent(session, {
      type: 'user/message',
      id: 'um-spec-1',
      seq: 1,
      time: clock,
      data: {
        source: { kind: 'user' },
        content: [{ type: 'text', text: 'Confirmed spec:\n  Use PostgreSQL for persistence.' }],
      },
    });
    const resolved = await identity.resolveCwd(repo, { sessionId: session.id });
    const pid = resolved.projectId;
    const exec = { agent: { id: session.id, session } };

    // 1. SPEC without matching user quote is blocked outright.
    const blockedSpec = JSON.parse(await propose.execute({
      section: 'spec',
      text: 'Invent unrequested GraphQL API',
      quote: 'Build a GraphQL API',
    }, exec));
    assert.equal(blockedSpec.ok, false);
    assert.equal(blockedSpec.blocked, true);

    // 2. SPEC with whitespace-normalized real quote succeeds.
    const okSpec = JSON.parse(await propose.execute({
      section: 'spec',
      text: 'Persist data in PostgreSQL',
      quote: 'Use   PostgreSQL for persistence.',
    }, exec));
    assert.equal(okSpec.ok, true);
    assert.equal(okSpec.status, 'applied');
    assert.equal(okSpec.matchedMessageId, 'um-spec-1');

    // 3. Context with expectedPassCount sets baseline threshold; regression blocks slate_record.
    const okCtx = JSON.parse(await propose.execute({
      section: 'context',
      text: 'Verify with npm test',
      expectedPassCount: 64,
    }, exec));
    assert.equal(okCtx.ok, true);

    const regressed = JSON.parse(await record.execute({
      text: 'Finished phase 1',
      evidence: '# pass 40\n# fail 0\n[exit code: 0]',
      completed: true,
    }, exec));
    assert.equal(regressed.ok, false);
    assert.equal(regressed.blocked, true);
    assert.equal(regressed.reason, 'test-count-regressed');

    const okRec = JSON.parse(await record.execute({
      text: 'Finished phase 1',
      evidence: '# pass 66\n# fail 0\n[exit code: 0]',
      completed: true,
    }, exec));
    assert.equal(okRec.ok, true);
    assert.equal(okRec.expectedPassCount, 66);

    // 4. Decision add + supersede emits slate/decision-superseded via setImmediate (never slate/milestone-completed).
    await propose.execute({
      section: 'decision',
      action: 'add',
      id: 'dec-legacy-json',
      text: 'Old JSON storage choice',
      quote: 'Use PostgreSQL',
      userMessageId: 'um-spec-1',
    }, exec);
    // Unquoted supersede creating active replacement must be blocked (P1-3).
    const blockedSuper = JSON.parse(await propose.execute({
      section: 'decision',
      action: 'supersede',
      id: 'dec-legacy-json',
      text: 'Superseded JSON choice',
      replacementSummary: 'Use PostgreSQL primary store',
    }, exec));
    assert.equal(blockedSuper.blocked, true);
    assert.equal(blockedSuper.reason, 'empty-quote');

    const okSuper = JSON.parse(await propose.execute({
      section: 'decision',
      action: 'supersede',
      id: 'dec-legacy-json',
      text: 'Superseded JSON choice',
      replacementSummary: 'Use PostgreSQL primary store',
      quote: 'Use PostgreSQL',
      userMessageId: 'um-spec-1',
      keywords: ['json', 'postgres'],
    }, exec));
    assert.equal(okSuper.ok, true);
    await new Promise((r) => setImmediate(r));
    const supEv = emitted.find((e) => e.name === 'slate/decision-superseded');
    assert.equal(supEv?.payload?.version, 1);
    assert.equal(supEv?.payload?.decisionId, 'dec-legacy-json');
    assert.equal(supEv?.payload?.oldSummary, 'Old JSON storage choice');
    assert.equal(supEv?.payload?.replacementSummary, 'Use PostgreSQL primary store');
    assert.equal(emitted.some((e) => e.name === 'slate/milestone-completed'), false);

    // 5. Confirm autonomy queues pending edit into edits.json without mutating doc.json until approved.
    await managedStore.setAutonomy(pid, 'confirm');
    const pendingRes = JSON.parse(await propose.execute({
      section: 'spec',
      text: 'Support CSV export',
      quote: 'Use PostgreSQL',
    }, exec));
    assert.equal(pendingRes.ok, true);
    assert.equal(pendingRes.status, 'pending');
    const beforeApprove = await managedStore.readProject(pid);
    assert.equal(beforeApprove.doc.spec.some((s) => s.text.includes('CSV')), false);
    assert.equal(beforeApprove.edits.some((e) => e.id === pendingRes.editId && e.status === 'pending'), true);

    const approved = await managedStore.approvePendingEdit(pid, pendingRes.editId);
    assert.equal(approved.ok, true);
    assert.equal(approved.doc.spec.some((s) => s.text.includes('CSV')), true);

    // 6. Verify workspace repo remained 100% clean (zero files created in M1).
    const gitStatus = execFileSync('git', ['status', '--short'], { cwd: repo, encoding: 'utf8' });
    assert.equal(gitStatus.trim(), '');
    assert.equal(existsSync(join(repo, 'docs')), false);
    assert.deepEqual(readdirSync(repo).filter((n) => !n.startsWith('.git')), ['README.md']);

    disposer();
  });
});

test('handoff: silent first-turn brief, >24h automatic backfill, single pre-step turn-taking, 800-char cap', async () => {
  await withTempDir(async (dir) => {
    const nowMs = 1700100000000;
    const staleAt = nowMs - 26 * 3600 * 1000; // >24h old
    const managedStore = createManagedDocStore({ dshHome: dir, now: () => staleAt });
    const pid = 'p1234567890abcdef';
    await managedStore.mutateDoc(pid, (doc) => {
      doc.decision.push({ id: 'd1', text: 'Keep zero-token idle state', source: 'user', status: 'active', createdAt: staleAt, updatedAt: staleAt });
    });
    await managedStore.addRule(pid, { id: 'r1', text: 'Run npm run verify before PR' });

    const index = createSessionIndex();
    // Prior session with recent test evidence & changed file.
    const prev = index.ensure('sess-prev');
    prev.projectId = pid;
    prev.cwd = '/fake/repo';
    prev.lastEventAt = nowMs - 60000;
    prev.eventTitle = 'Fix auth token';
    prev.changes = { top: ['src/auth.js'] };
    prev.evidence = [{ id: 'e1', command: 'npm test', summary: '14 passed', exitCode: 0 }];

    // Another active session touching the same file -> conflict warning!
    const peer = index.ensure('sess-peer');
    peer.projectId = pid;
    peer.cwd = '/fake/repo';
    peer.live = true;
    peer.lastEventAt = nowMs - 30000;
    peer.eventTitle = 'Refactor auth';
    peer.changes = { top: ['src/auth.js'] };

    // New first-turn session.
    const fresh = index.ensure('sess-new');
    fresh.projectId = pid;
    fresh.cwd = '/fake/repo';
    fresh.turn = 1;
    fresh.firstUserText = 'Continue auth work';

    const recordedHandoffs = [];
    const planner = createHandoffPlanner({
      managedStore,
      index,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs,
      onHandoff: (brief) => recordedHandoffs.push(brief),
    });

    // Mount single pre-step hook via deliver.js with a stub engine.
    const hooks = new Map();
    const fakeCtx = {
      on(name, fn) { hooks.set(name, fn); return () => {}; },
    };
    const stubEngine = { planStep: () => ({ messages: null, reinject: [] }) };
    mountReminderHooks(fakeCtx, stubEngine, null, { handoffPlanner: planner });
    const preStep = hooks.get('agent/pre-step');
    assert.equal(typeof preStep, 'function');

    const firstSession = { id: 'sess-new', cwd: '/fake/repo', messages: [{ role: 'user', content: 'Continue auth work' }] };
    // Turn-taking: when Strata already appended a notice, Slate yields this step.
    const yielded = await preStep(
      { agent: { id: 'sess-new', session: firstSession } },
      async () => ({ kind: 'enter', messages: [{ role: 'user', content: 'x', source: { kind: 'strata', form: 'notice' } }] }),
    );
    assert.equal(yielded.messages.length, 1);
    assert.equal(recordedHandoffs.length, 0);

    // Next clean step delivers the handoff once with automatic backfill & <= 800 chars.
    const delivered = await preStep(
      { agent: { id: 'sess-new', session: firstSession } },
      async () => ({ kind: 'enter', messages: [{ role: 'user', content: 'Continue auth work' }] }),
    );
    assert.equal(delivered.messages.length, 2);
    const notice = delivered.messages[1];
    assert.equal(notice.source.kind, 'dsh-slate');
    assert.equal(notice.source.form, 'notice');
    assert.equal(notice.source.purpose, 'handoff');
    assert.ok(Array.from(notice.content[0].text).length <= HANDOFF_MAX_CHARS);
    assert.equal(recordedHandoffs.length, 1);
    assert.equal(recordedHandoffs[0].backfilled, true);
    assert.ok(recordedHandoffs[0].items.some((i) => i.section === 'issue' && i.text.includes('src/auth.js')));

    // Subsequent step in the same session injects nothing further.
    const secondStep = await preStep(
      { agent: { id: 'sess-new', session: firstSession } },
      async () => ({ kind: 'enter', messages: [{ role: 'user', content: 'next' }] }),
    );
    assert.equal(secondStep.messages.length, 1);

    // Non-first-turn session (already has assistant message) receives no handoff.
    const oldSess = index.ensure('sess-old');
    oldSess.projectId = pid;
    const noHandoff = planner('sess-old', { id: 'sess-old', messages: [{ role: 'user' }, { role: 'assistant' }] }, []);
    assert.equal(noHandoff, null);

    // Brand-new empty project with no managed doc and no captures produces null brief.
    assert.equal(buildHandoffBrief({ sessionId: 'none', projectId: 'p9999999999999999', managedStore, index: createSessionIndex(), nowMs }), null);
  });
});

test('M1 RPC endpoints: overlay state, autonomy, undo conflict, approve/reject, backfill sync, rules, injections, conflicts', async () => {
  await withTempDir(async (dir) => {
    const queued = [];
    const ctx = {
      get: (n) => (n === 'agents'
        ? { get: (sid) => (sid === 's-live' ? { id: 's-live', session: { id: 's-live' }, status: 'idle', inject(nObj) { queued.push({ sid, nObj }); } } : undefined) }
        : undefined),
    };
    const engine = createSlateEngine(ctx, {
      dshHome: dir,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      setTimer: () => null,
    });
    await engine.managedStore.preloadAll();

    const pid = 'p0000111122223333';
    const rec = engine.index.ensure('s-live');
    rec.projectId = pid;
    rec.cwd = dir;
    rec.live = true;
    rec.changes = { top: ['src/app.js'] };
    const rec2 = engine.index.ensure('s-peer');
    rec2.projectId = pid;
    rec2.cwd = dir;
    rec2.live = true;
    rec2.changes = { top: ['src/app.js'] };
    engine.projects.set(pid, { name: 'OverlayApp', kind: 'git', mode: 'auto', goal: null, revision: 0 });

    const ep = engine.endpoints;

    // 1. setAutonomy & getOverlayState
    await ep.setAutonomy({ projectId: pid, autonomy: 'confirm' });
    const state1 = await ep.getOverlayState({ projectId: pid });
    assert.equal(state1.projectId, pid);
    assert.equal(state1.autonomy, 'confirm');
    assert.equal(state1.conflicts.length, 1);

    // 2. approvePendingEdit & rejectPendingEdit
    const pend1 = await engine.managedStore.recordPendingEdit(pid, {
      targetPath: 'spec',
      summary: 'Pending spec A',
      updater: (doc) => { doc.spec.push({ id: 'sp-a', text: 'Spec A', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 }); },
    });
    const pend2 = await engine.managedStore.recordPendingEdit(pid, {
      targetPath: 'spec',
      summary: 'Pending spec B',
      updater: (doc) => { doc.spec.push({ id: 'sp-b', text: 'Spec B', source: 'user', status: 'active', createdAt: 2, updatedAt: 2 }); },
    });
    assert.equal((await ep.approvePendingEdit({ projectId: pid, editId: pend1.edit.id })).ok, true);
    assert.equal((await ep.rejectPendingEdit({ projectId: pid, editId: pend2.edit.id })).ok, true);

    // 3. undoDocEdit works, and detects conflict if section mutated externally.
    const undoOk = await ep.undoDocEdit({ projectId: pid, editId: pend1.edit.id });
    assert.equal(undoOk.ok, true);
    assert.equal(undoOk.doc.spec.length, 0);

    const mut = await engine.managedStore.mutateDoc(pid, (doc) => {
      doc.context.push({ id: 'c1', text: 'Before external tweak', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context' });
    await engine.managedStore.mutateDoc(pid, (doc) => {
      doc.context[0].text = 'Externally tweaked';
    }, { targetPath: 'context', recordEdit: false });
    const undoConflict = await ep.undoDocEdit({ projectId: pid, editId: mut.edit.id });
    assert.equal(undoConflict.ok, false);
    assert.equal(undoConflict.reason, 'conflict');

    // 4. syncBackfill
    await engine.managedStore.appendHandoff(pid, {
      id: 'ho-backfill-1',
      sessionId: 's-live',
      backfilled: true,
      synced: false,
      items: [{ section: 'stage', text: 'Backfilled test run passed 12/12', sourceTag: 'recent-capture', isBackfill: true }],
    });
    const synced = await ep.syncBackfill({ projectId: pid, handoffId: 'ho-backfill-1' });
    assert.equal(synced.ok, true);
    assert.equal(synced.handoff.synced, true);
    assert.equal(synced.doc.progress.some((p) => p.text.includes('Backfilled test run passed')), true);

    // 5. addManualRule & toggleRule
    const ruleRes = await ep.addManualRule({ projectId: pid, text: 'Keep diff minimal' });
    assert.equal(ruleRes.ok, true);
    const rId = ruleRes.rules[0].id;
    const tog = await ep.toggleRule({ projectId: pid, ruleId: rId, active: false });
    assert.equal(tog.rule.active, false);

    // 6. appendInjection -> muteInjection, promoteInjectionToRule, reinjectReminder
    await engine.managedStore.appendInjection(pid, {
      id: 'inj-1',
      sessionId: 's-live',
      kind: 'handoff',
      body: 'Keep verifying tests before done',
      summary: 'Test reminder',
      muted: false,
    });
    assert.equal((await ep.muteInjection({ projectId: pid, injectionId: 'inj-1', muted: true })).injection.muted, true);
    const prom = await ep.promoteInjectionToRule({ projectId: pid, injectionId: 'inj-1', text: 'Verify tests before done' });
    assert.equal(prom.ok, true);
    const reinj = await ep.reinjectReminder({ projectId: pid, sessionId: 's-live', injectionId: 'inj-1' });
    assert.equal(reinj.ok, true);
    assert.equal(queued.length, 1);

    // 7. resolveFileConflict clears active conflict from overlay state
    await ep.resolveFileConflict({ projectId: pid, file: 'src/app.js', action: 'ack' });
    const state2 = await ep.getOverlayState({ projectId: pid });
    assert.equal(state2.conflicts.length, 0);

    engine.dispose();
  });
});

test('review regressions P0-1/P1-3/P1-4/P1-5/P1-6/P1-7: locks, quotes, host evidence truth, approval conflicts, and exact events', async () => {
  await withTempDir(async (dir) => {
    const repo = makeFakeRepo(dir);
    const emitted = [];
    const ctx = {
      emit: (name, payload) => emitted.push({ name, payload }),
      tools: { register: () => () => {} },
    };
    const managedStore = createManagedDocStore({ dshHome: dir, now: () => 1700000000000 });
    const userMessageCache = createUserMessageCache({ dshHome: dir, now: () => 1700000000000 });
    const identity = createIdentityResolver({ now: () => 1700000000000 });
    const resolved = await identity.resolveCwd(repo);
    const pid = resolved.projectId;
    const index = createSessionIndex();
    const sid = 'sess-reg-1';
    const rec = index.ensure(sid);
    rec.projectId = pid;
    rec.cwd = repo;

    userMessageCache.record(sid, { id: 'um-1', seq: 1, at: 1000, text: 'Switch storage to PostgreSQL only' });
    let defPropose;
    let defRecord;
    const toolCtx = {
      emit: ctx.emit,
      tools: {
        register(def) {
          if (def.name === 'slate_propose') defPropose = def;
          if (def.name === 'slate_record') defRecord = def;
          return () => {};
        },
      },
    };
    mountWriteTools(toolCtx, {
      managedStore,
      userMessageCache,
      identity,
      index,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => 1700000000000,
    });
    const exec = { agent: { id: sid, session: { id: sid, cwd: repo } } };

    // P1-3: decision update without id / nonexistent id rejected; doc & edits stay empty.
    const updMissingId = await defPropose.execute({ section: 'decision', action: 'update', text: 'Bypass add' }, exec);
    assert.match(updMissingId, /failed/);
    const updNoTarget = await defPropose.execute({ section: 'decision', action: 'update', id: 'dec-missing', text: 'Bypass add' }, exec);
    assert.match(updNoTarget, /not found/);
    const snap0 = await managedStore.readProject(pid);
    assert.equal(snap0.doc.decision.length, 0);
    assert.equal(snap0.edits.length, 0);

    // P1-4: Host-captured failed evidence (40 pass, exit 1) overrides forged model args (# pass 66), while non-completed note succeeds!
    assert.equal(JSON.parse(await defRecord.execute({ text: 'Init baseline', evidence: '50/50 passed', completed: true }, exec)).ok, true);
    rec.evidence = [{ id: 'ev-fail', status: 'failed', exitCode: 1, counts: { passed: 40, total: 64 } }];
    const forgedComplete = JSON.parse(await defRecord.execute({
      text: 'Claim done despite real failure',
      evidence: '# pass 66\n# fail 1\n[exit code: 1]',
      completed: true,
    }, exec));
    assert.equal(forgedComplete.blocked, true);
    assert.equal(forgedComplete.reason, 'test-count-regressed');
    assert.equal(forgedComplete.observedPassed, 40);

    // Ordinary progress record (!completed) with lower passing count must NOT be blocked and must NOT lower expectedPassCount.
    const wipRecord = JSON.parse(await defRecord.execute({
      text: 'WIP fixed partial tests',
      evidence: '40/64 passed',
      completed: false,
    }, exec));
    assert.equal(wipRecord.ok, true);
    assert.equal(wipRecord.expectedPassCount, 50);

    // Even with empty host rec.evidence, # fail 1 / [exit code: 1] in args cannot pass completed gate.
    rec.evidence = [];
    const argFail = JSON.parse(await defRecord.execute({
      text: 'Arg fail test',
      evidence: '# pass 66\n# fail 1\n[exit code: 1]',
      completed: true,
    }, exec));
    assert.equal(argFail.blocked, true);
    assert.equal(argFail.reason, 'tests-failing');

    // P1-5: slate_propose cannot lower expectedPassCount; stored in doc.json contextMeta too.
    const lowerBlocked = JSON.parse(await defPropose.execute({
      section: 'context',
      text: 'Lower pass bar',
      expectedPassCount: 10,
    }, exec));
    assert.equal(lowerBlocked.blocked, true);
    assert.equal(lowerBlocked.reason, 'cannot-lower-expected-pass-count');
    const afterLower = await managedStore.readProject(pid);
    assert.equal(afterLower.doc.contextMeta.expectedPassCount, 50);

    // P0-1 & P1-6: Confirm pending edit vs concurrent apply, then approval conflict -> cannot be undone!
    await managedStore.setAutonomy(pid, 'confirm');
    const pendSpec = JSON.parse(await defPropose.execute({
      section: 'spec',
      text: 'Spec B from session A',
      quote: 'Switch storage to PostgreSQL only',
    }, exec));
    assert.equal(pendSpec.status, 'pending');

    // Concurrent direct doc write happens while pendSpec is pending.
    await managedStore.mutateDoc(pid, (doc) => {
      doc.spec.push({ id: 'sp-conc', text: 'Spec C written concurrently', source: 'user-quote', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'spec' });

    const conflictApprove = await managedStore.approvePendingEdit(pid, pendSpec.editId);
    assert.equal(conflictApprove.ok, false);
    assert.equal(conflictApprove.reason, 'conflict');
    const afterConflict = await managedStore.readProject(pid);
    assert.equal(afterConflict.doc.spec.some((s) => s.text.includes('Spec C')), true, 'concurrent C preserved');
    const conflictedEntry = afterConflict.edits.find((e) => e.id === pendSpec.editId);
    assert.equal(conflictedEntry.status, 'conflict');
    assert.equal(conflictedEntry.conflictKind, 'approval');

    // P1-6: applyUndoEdit & undoLastEdit refuse approval-conflict (and legacy bare status:'conflict').
    assert.equal(applyUndoEdit(afterConflict.doc, conflictedEntry).reason, 'not-applied');
    assert.equal(applyUndoEdit(afterConflict.doc, { ...conflictedEntry, conflictKind: undefined }).reason, 'not-applied');
    assert.equal(applyUndoEdit(afterConflict.doc, { targetFile: 'doc.json', targetPath: 'spec', afterHash: conflictedEntry.baseHash, before: [] }).ok, false);
    const undoAttempt = await managedStore.undoLastEdit(pid, { editId: pendSpec.editId });
    assert.equal(undoAttempt.ok, false);

    // P1-5 & P1-7: Approval re-checks expectedPassCount and emits accurate supersede event (actual decisionId + replacementSummary).
    await managedStore.setAutonomy(pid, 'auto');
    await defPropose.execute({
      section: 'decision',
      action: 'add',
      id: 'dec-real-id',
      text: 'Initial SQLite choice',
      quote: 'Switch storage to PostgreSQL only',
    }, exec);
    await managedStore.setAutonomy(pid, 'confirm');
    const pendComplete = JSON.parse(await defRecord.execute({ text: 'Done 55', evidence: '55/55 passed', completed: true }, exec));
    await managedStore.mutateDoc(pid, () => {}, { expectedPassCount: 60, recordEdit: false });
    const recheckBlocked = await managedStore.approvePendingEdit(pid, pendComplete.editId);
    assert.equal(recheckBlocked.ok, false);
    assert.equal(recheckBlocked.reason, 'test-count-regressed');

    const pendSuper = JSON.parse(await defPropose.execute({
      section: 'decision',
      action: 'supersede',
      text: 'Replace SQLite',
      replacementSummary: 'PostgreSQL only store',
      quote: 'Switch storage to PostgreSQL only',
    }, exec));
    const eng = createSlateEngine({
      emit: ctx.emit,
      get: () => undefined,
    }, { dshHome: dir, setTimer: () => null });
    await eng.managedStore.preloadAll();
    eng.projects.set(pid, { name: 'PrivateName', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    const approvedSuper = await eng.endpoints.approvePendingEdit({ projectId: pid, editId: pendSuper.editId });
    assert.equal(approvedSuper.ok, true);
    await new Promise((r) => setImmediate(r));
    const apprEv = emitted.find((e) => e.name === 'slate/decision-superseded' && e.payload.decisionId === 'dec-real-id');
    assert.ok(apprEv, 'approval path emits real decisionId dec-real-id');
    assert.equal(apprEv.payload.oldSummary, 'Initial SQLite choice');
    assert.equal(apprEv.payload.replacementSummary, 'PostgreSQL only store');
    eng.dispose();
  });
});

test('review regressions P0-2/P1-8/P1-9/P1-10/P1-11: cross-project isolation, git/24h backfill, 800-char trim consistency, full sanitization, strict RPCs', async () => {
  await withTempDir(async (dir) => {
    const nowMs = 1700200000000;
    const staleAt = nowMs - 26 * 3600 * 1000;
    const queued = [];
    const ctx = {
      get: (n) => (n === 'agents'
        ? {
          get: (sid) => ({
            id: sid,
            session: { id: sid },
            status: 'idle',
            inject(nObj) { queued.push({ sid, nObj }); },
          }),
        }
        : undefined),
    };
    const engine = createSlateEngine(ctx, {
      dshHome: dir,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs,
      setTimer: () => null,
    });
    await engine.managedStore.preloadAll();

    const pidA = 'paaaa111122223333';
    const pidB = 'pbbbb111122223333';
    const pidUnmanaged = 'pcccc111122223333';

    engine.projects.set(pidA, {
      name: 'SecretClientRepo',
      kind: 'git',
      mode: 'auto',
      goal: null,
      revision: 0,
      lastCommit: { at: nowMs - 30000, subject: 'Fix auth on /Users/alice/secret/repo.js sk-1234567890abcdef' },
    });
    engine.projects.set(pidB, { name: 'OtherProject', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    engine.projects.set(pidUnmanaged, { name: 'UnmanagedWithHistory', kind: 'cwd', mode: 'auto', goal: null, revision: 0 });

    const sA = engine.index.ensure('sess-a');
    sA.projectId = pidA;
    sA.cwd = '/Users/alice/work/a';
    sA.turn = 1;
    sA.firstUserText = 'Continue';

    const sAPeer = engine.index.ensure('sess-a-peer');
    sAPeer.projectId = pidA;
    sAPeer.lastEventAt = nowMs - 1000;
    sAPeer.changes = { top: ['src/shared.js'] };
    sAPeer.live = true;
    sAPeer.evidence = [{ id: 'ev-a', summary: '9 passed sk-secret1234567890abcd', exitCode: 0, at: nowMs - 5000 }];

    const sB = engine.index.ensure('sess-b');
    sB.projectId = pidB;

    const sHidden = engine.index.ensure('sess-hidden');
    sHidden.projectId = pidA;
    sHidden.hidden = true;

    const sUnman = engine.index.ensure('sess-unman');
    sUnman.projectId = pidUnmanaged;
    sUnman.evidence = [{ id: 'ev-u', summary: '10 passed', exitCode: 0, at: nowMs - 1000 }];

    // P1-8: Old progress (>24h) even after meta.updatedAt was refreshed by addRule still triggers backfill with git commit!
    const staleStore = createManagedDocStore({ dshHome: dir, now: () => staleAt });
    await staleStore.mutateDoc(pidA, (doc) => {
      doc.progress.push({ id: 'pr-old', text: 'Old stage from /Users/alice/dev/app.js', source: 'user', status: 'active', createdAt: staleAt, updatedAt: staleAt });
    }, { targetPath: 'progress' });
    await engine.managedStore.preloadAll();
    // Bump meta.updatedAt to nowMs via addRule (must NOT overwrite stale progressUpdatedAt)
    await engine.managedStore.addRule(pidA, { text: 'Initial rule at nowMs' });
    const metaCheck = await engine.managedStore.readProject(pidA);
    assert.equal(metaCheck.meta.updatedAt, nowMs);
    assert.equal(metaCheck.meta.progressUpdatedAt, staleAt);
    const brief = buildHandoffBrief({
      sessionId: 'sess-a',
      managedStore: engine.managedStore,
      index: engine.index,
      projects: engine.projects,
      nowMs,
    });
    assert.ok(brief);
    assert.equal(brief.backfilled, true);
    assert.ok(brief.text.includes('Recent commit:') || brief.text.includes('9 passed'));
    assert.equal(brief.text.includes('/Users/alice'), false);
    assert.equal(brief.text.includes('sk-1234567890abcdef'), false);
    assert.equal(brief.notice.source.summary.includes('SecretClientRepo'), false, 'P1-9: no private project name in summary');

    // P1-8: Unmanaged project with existing index session & captured evidence STILL gets null brief.
    assert.equal(buildHandoffBrief({
      sessionId: 'sess-unman-new',
      projectId: pidUnmanaged,
      managedStore: engine.managedStore,
      index: engine.index,
      projects: engine.projects,
      nowMs,
    }), null);

    // P1-10: 800-char clamping keeps `items` and `backfilled` strictly matching what was actually sent!
    await engine.managedStore.mutateDoc(pidA, (doc) => {
      doc.decision.push({ id: 'd-long-1', text: 'D1 '.padEnd(140, 'x'), source: 'user-quote', status: 'active', createdAt: nowMs, updatedAt: nowMs });
      doc.decision.push({ id: 'd-long-2', text: 'D2 '.padEnd(140, 'y'), source: 'user-quote', status: 'active', createdAt: nowMs, updatedAt: nowMs });
      doc.progress = [{ id: 'pr-fresh', text: 'Current stage '.padEnd(160, 'z'), source: 'agent', status: 'active', createdAt: nowMs, updatedAt: nowMs }];
    });
    // Add peer conflict so an issue item with isBackfill:true gets pushed past the tight maxChars limit:
    const sAConf2 = engine.index.ensure('sess-a-conf2');
    sAConf2.projectId = pidA;
    sAConf2.live = true;
    sAConf2.lastEventAt = nowMs - 2000;
    sAConf2.changes = { top: ['src/shared.js'] };
    const tightBrief = buildHandoffBrief({
      sessionId: 'sess-a',
      managedStore: engine.managedStore,
      index: engine.index,
      projects: engine.projects,
      nowMs,
      maxChars: 240,
    });
    assert.ok(tightBrief);
    assert.ok(Array.from(tightBrief.text).length <= 240);
    assert.equal(tightBrief.items.every((it) => tightBrief.text.includes(it.text.slice(0, 30))), true, 'items only contains sent items');
    assert.equal(tightBrief.backfilled, tightBrief.items.some((i) => i.isBackfill));

    // P1-9: getOverlayState sanitizes nested doc, edits (before/after), handoffs, rules, injections.
    await engine.managedStore.addRule(pidA, { text: 'Rule with C:\\Users\\bob\\secret.key sk-secret1234567890abcd' });
    await engine.managedStore.appendInjection(pidA, { id: 'inj-sec', sessionId: 'sess-a', summary: 'Summary /Users/alice/p', body: 'Body token=sk-secret1234567890abcd /Users/alice/key', reason: 'handoff' });
    const overlay = await engine.endpoints.getOverlayState({ projectId: pidA });
    const serialized = JSON.stringify({ doc: overlay.doc, edits: overlay.edits, handoffs: overlay.handoffs, rules: overlay.rules, injections: overlay.injections });
    assert.equal(serialized.includes('/Users/alice'), false);
    assert.equal(serialized.includes('C:\\Users\\bob'), false);
    assert.equal(serialized.includes('sk-secret1234567890abcd'), false);

    // P0-2 & P1-10 & P1-11: reinjectReminder cross-project / hidden / dedup / force & strict param checks.
    const ep = engine.endpoints;
    await assert.rejects(() => ep.getOverlayState({ projectId: 'p0000000000000000' }), (e) => e.code === 'slate/invalid-project');
    await assert.rejects(() => ep.undoDocEdit({ projectId: pidA, editId: 123 }), (e) => e.code === 'slate/invalid-params');
    await assert.rejects(() => ep.syncBackfill({ projectId: pidA, handoffId: false }), (e) => e.code === 'slate/invalid-params');
    await assert.rejects(() => ep.muteInjection({ projectId: pidA, injectionId: 'inj-sec', muted: 'false' }), (e) => e.code === 'slate/invalid-params');
    await assert.rejects(() => ep.resolveFileConflict({ projectId: pidA, file: 'src/shared.js', action: 'invalid-action' }), (e) => e.code === 'slate/invalid-params');

    // Cross-project & hidden reinject rejection:
    await assert.rejects(() => ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-b', injectionId: 'inj-sec' }), (e) => e.code === 'slate/invalid-project');
    await assert.rejects(() => ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-hidden', injectionId: 'inj-sec' }), (e) => e.code === 'slate/session-not-found');

    // Same-project reinject works once; duplicate without force blocked, with force allowed within 800 budget.
    const firstReinj = await ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-a', injectionId: 'inj-sec' });
    assert.equal(firstReinj.ok, true);
    const dupReinj = await ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-a', injectionId: 'inj-sec' });
    assert.equal(dupReinj.ok, false);
    assert.equal(dupReinj.reason, 'already-sent');
    const forceReinj = await ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-a', injectionId: 'inj-sec', force: true });
    assert.equal(forceReinj.ok, true);

    // P1-11: resolveFileConflict binds to current conflict sessions/time; a new session later resurfaces conflict.
    await ep.resolveFileConflict({ projectId: pidA, file: 'src/shared.js', action: 'ack' });
    assert.equal((await ep.getOverlayState({ projectId: pidA })).conflicts.length, 0);
    const sANewPeer = engine.index.ensure('sess-a-new-peer');
    sANewPeer.projectId = pidA;
    sANewPeer.live = true;
    sANewPeer.lastEventAt = nowMs + 1000;
    sANewPeer.changes = { top: ['src/shared.js'] };
    assert.equal((await ep.getOverlayState({ projectId: pidA })).conflicts.length, 1);

    engine.dispose();
  });
});
