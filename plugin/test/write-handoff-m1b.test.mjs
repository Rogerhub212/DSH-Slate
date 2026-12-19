import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
import { mountStepHooks, planSlateNotices } from '../src/remind/deliver.js';
import { classifyCheckKind, createShellPairer, shellCheckTier } from '../src/observer.js';
import { createIdentityResolver } from '../src/identity.js';
import { DEFAULT_SETTINGS, LEGACY_REMIND_KEYS, resolveSettings, settingsLegacyDropOps, settingsResetOps, snapshotSettings } from '../src/settings.js';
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

test('settings defaults: no learn or reminder-model keys; autonomyLevel and handoff kept', () => {
  assert.equal('learnEnabled' in DEFAULT_SETTINGS, false);
  assert.equal(DEFAULT_SETTINGS.autonomyLevel, 'default');
  assert.equal(DEFAULT_SETTINGS.handoffEnabled, true);
  for (const key of LEGACY_REMIND_KEYS) assert.equal(key in DEFAULT_SETTINGS, false, key);

  const legacy = resolveSettings({
    learnEnabled: true,
    autonomyLevel: 'confirm',
    handoffEnabled: false,
  });
  assert.equal('learnEnabled' in legacy, false, 'old learnEnabled is ignored on read');
  assert.equal(legacy.autonomyLevel, 'confirm');
  assert.equal(legacy.handoffEnabled, false);
});

test('old stored reminder-model keys (0.3.1 and earlier) are ignored on read, never echoed back, and dropped on the next save', () => {
  const stored = {
    dockDetails: true,
    otherSessionAction: 'board',
    remindEnabled: true,
    remindLevel: 'active',
    remindTypes: { failing: true, gap: false, loop: true, conflict: false },
    remindLoopThreshold: 2,
    remindMaxRepeats: 3,
    remindWakeFirstMinutes: 10,
    remindWakeStepMinutes: 0,
    remindWakeMaxHours: 2,
    remindWakeMax: 9,
  };
  let resolved;
  assert.doesNotThrow(() => { resolved = resolveSettings(stored); });
  assert.doesNotThrow(() => resolveSettings({ remindLevel: 'loud', remindTypes: 'x', remindWakeMax: -1 }), 'odd old values do not throw either');
  for (const key of LEGACY_REMIND_KEYS) assert.equal(key in resolved, false, `${key} is not echoed back`);
  assert.equal(resolved.dockDetails, true, 'other keys still resolve');
  assert.equal(resolved.otherSessionAction, 'board');
  // Also through a volatile reference, as the Host passes it.
  const viaRef = resolveSettings({ get: () => stored });
  for (const key of LEGACY_REMIND_KEYS) assert.equal(key in viaRef, false, key);
  // The snapshot never carries them, nor an effective `remind`.
  const snap = snapshotSettings(resolved);
  assert.equal('remind' in snap, false);
  for (const key of LEGACY_REMIND_KEYS) assert.equal(key in snap, false, key);
  // The next save (and "restore defaults") unsets every stored key of the removed card.
  assert.deepEqual(settingsLegacyDropOps(stored), LEGACY_REMIND_KEYS.map((key) => ({ op: 'unset', path: [key] })));
  assert.deepEqual(settingsLegacyDropOps({ dockDetails: true }), [], 'nothing to drop when none is stored');
  assert.deepEqual(settingsLegacyDropOps({ get: () => ({ remindLevel: 'off' }) }), [{ op: 'unset', path: ['remindLevel'] }]);
  const reset = settingsResetOps().map((op) => op.path[0]);
  for (const key of LEGACY_REMIND_KEYS) assert.ok(reset.includes(key), key);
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

    const recordedDecisions = [];
    const disposer = mountWriteTools(ctx, {
      managedStore,
      userMessageCache,
      identity,
      index,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => (clock += 100),
      // 0.3.3: applied decision writes hand new decisions to the host (fire-and-forget).
      recordDecision: (projectId, decisionId, text) => {
        recordedDecisions.push({ projectId, decisionId, text });
        return new Promise(() => {});
      },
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

    // 3. Context with expectedPassCount sets baseline threshold; in 0.3.2 speculative test-count-regressed block is removed,
    // so a passing subset check applies cleanly while failing / missing evidence still blocks.
    const okCtx = JSON.parse(await propose.execute({
      section: 'context',
      text: 'Verify with npm test',
      expectedPassCount: 64,
    }, exec));
    assert.equal(okCtx.ok, true);

    const sessRec = index.get(session.id);
    sessRec.evidence = [{ id: 'ev-reg', status: 'passed', exitCode: 0, counts: { passed: 40, total: 64 } }];
    const lowerPass = JSON.parse(await record.execute({
      text: 'Finished phase 1 subset',
      evidence: '40 passed',
      completed: true,
    }, exec));
    assert.equal(lowerPass.ok, true);
    assert.equal(lowerPass.blocked, undefined);

    sessRec.evidence = [{ id: 'ev-pass', status: 'passed', exitCode: 0, counts: { passed: 66, total: 66 } }];
    const okRec = JSON.parse(await record.execute({
      text: 'Finished phase 1',
      evidence: '# pass 66\n# fail 0\n[exit code: 0]',
      completed: true,
    }, exec));
    assert.equal(okRec.ok, true);
    assert.equal(okRec.expectedPassCount, 66);

    // 4. Decision add + supersede emits slate/decision-superseded via setImmediate (never slate/milestone-completed).
    const addedDec = JSON.parse(await propose.execute({
      section: 'decision',
      action: 'add',
      id: 'dec-legacy-json',
      text: 'Old JSON storage choice',
      quote: 'Use PostgreSQL',
      userMessageId: 'um-spec-1',
    }, exec));
    assert.equal(addedDec.ok, true);
    assert.notEqual(addedDec.itemId, 'dec-legacy-json', 'add generates host-controlled ID');
    const decLegacyId = addedDec.itemId;
    assert.deepEqual(recordedDecisions.map((r) => [r.decisionId, r.text]), [[decLegacyId, 'Old JSON storage choice']], '0.3.3: applied decision add is recorded');
    // Unquoted supersede creating active replacement must be blocked (P1-3).
    const blockedSuper = JSON.parse(await propose.execute({
      section: 'decision',
      action: 'supersede',
      id: decLegacyId,
      text: 'Superseded JSON choice',
      replacementSummary: 'Use PostgreSQL primary store',
    }, exec));
    assert.equal(blockedSuper.blocked, true);
    assert.equal(blockedSuper.reason, 'empty-quote');

    const okSuper = JSON.parse(await propose.execute({
      section: 'decision',
      action: 'supersede',
      id: decLegacyId,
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
    assert.equal(supEv?.payload?.decisionId, decLegacyId);
    assert.equal(supEv?.payload?.oldSummary, 'Old JSON storage choice');
    assert.equal(supEv?.payload?.replacementSummary, 'Use PostgreSQL primary store');
    assert.equal(emitted.some((e) => e.name === 'slate/milestone-completed'), false);
    // 0.3.3: kind decision (no ruleId); the replacement decision is recorded, the retired one is not.
    assert.equal(supEv?.payload?.kind, 'decision');
    assert.equal('ruleId' in (supEv?.payload || {}), false);
    assert.equal(recordedDecisions.length, 2);
    assert.equal(recordedDecisions[1].text, 'Use PostgreSQL primary store');
    assert.notEqual(recordedDecisions[1].decisionId, decLegacyId);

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
    const stubEngine = { onToolExecuted: () => {} };
    mountStepHooks(fakeCtx, stubEngine, null, { handoffPlanner: planner });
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
    const updMissingId = await defPropose.execute({ section: 'decision', action: 'update', text: 'Bypass add', quote: 'Switch storage to PostgreSQL only' }, exec);
    assert.match(updMissingId, /failed/);
    const updNoTarget = await defPropose.execute({ section: 'decision', action: 'update', id: 'dec-missing', text: 'Bypass add', quote: 'Switch storage to PostgreSQL only' }, exec);
    assert.match(updNoTarget, /not found/);
    const snap0 = await managedStore.readProject(pid);
    assert.equal(snap0.doc.decision.length, 0);
    assert.equal(snap0.edits.length, 0);

    // P1-1 (R3) & P1-2: Host-captured evidence ONLY (even when baseline is null, completed requires passing host test counts!)
    rec.evidence = [];
    const fakeNoHost = JSON.parse(await defRecord.execute({ text: 'Claim 66 without host run', evidence: '66/66 passed', completed: true }, exec));
    assert.equal(fakeNoHost.blocked, true, 'when baseline null, completed without host test evidence must still be blocked');
    assert.equal(fakeNoHost.reason, 'missing-passing-evidence');

    // Host records 50/50 passed -> sets baseline 50. Skipped test pass (50 passed, 53 total, exit 0) ALSO succeeds!
    rec.evidence = [{ id: 'ev-init', status: 'passed', exitCode: 0, counts: { passed: 50, total: 53 } }];
    assert.equal(JSON.parse(await defRecord.execute({ text: 'Init baseline with 3 skipped', evidence: '50 passed, 3 skipped', completed: true }, exec)).expectedPassCount, 50);

    // Host fails at 40 -> overrides forged # pass 66 in args via deterministic tests-failing guard!
    rec.evidence = [{ id: 'ev-fail', status: 'failed', exitCode: 1, counts: { passed: 40, total: 64 } }];
    const forgedComplete = JSON.parse(await defRecord.execute({
      text: 'Claim done despite real failure',
      evidence: '# pass 66\n# fail 1\n[exit code: 1]',
      completed: true,
    }, exec));
    assert.equal(forgedComplete.blocked, true);
    assert.equal(forgedComplete.reason, 'tests-failing');

    // Ordinary progress record (!completed) with lower passing count must NOT be blocked and must NOT lower expectedPassCount.
    const wipRecord = JSON.parse(await defRecord.execute({
      text: 'WIP fixed partial tests',
      evidence: '40/64 passed',
      completed: false,
    }, exec));
    assert.equal(wipRecord.ok, true);
    assert.equal(wipRecord.expectedPassCount, 50);

    // With empty host rec.evidence AND baseline 50, forged 66/66 in model args MUST be blocked!
    rec.evidence = [];
    const noHostBlocked = JSON.parse(await defRecord.execute({
      text: 'No host run claim',
      evidence: '# pass 66\n# fail 0\n[exit code: 0]',
      completed: true,
    }, exec));
    assert.equal(noHostBlocked.blocked, true);
    assert.equal(noHostBlocked.reason, 'missing-passing-evidence');

    // P1-5 & P1-4: slate_propose cannot lower expectedPassCount; undo restores prior baseline and preserves object-form contextMeta fields!
    const lowerBlocked = JSON.parse(await defPropose.execute({
      section: 'context',
      text: 'Lower pass bar',
      expectedPassCount: 10,
    }, exec));
    assert.equal(lowerBlocked.blocked, true);
    assert.equal(lowerBlocked.reason, 'cannot-lower-expected-pass-count');
    const afterLower = await managedStore.readProject(pid);
    assert.equal(afterLower.doc.contextMeta.expectedPassCount, 50);

    // P1-4: Raise baseline 50 -> 99, verify undo reverts expectedPassCount back to 50!
    rec.evidence = [{ id: 'ev-99', status: 'passed', exitCode: 0, counts: { passed: 99, total: 99 } }];
    const rec99 = JSON.parse(await defRecord.execute({ text: 'All 99 passed', completed: true }, exec));
    assert.equal(rec99.expectedPassCount, 99);
    assert.equal(managedStore.getExpectedPassCount(pid), 99);
    const undone99 = await managedStore.undoLastEdit(pid, { editId: rec99.editId });
    assert.equal(undone99.ok, true);
    assert.equal(managedStore.getExpectedPassCount(pid), 50);
    assert.equal((await managedStore.readProject(pid)).doc.contextMeta.expectedPassCount, 50);

    // P1-1: Updating an existing quoted decision without a fresh user quote MUST be rejected, leaving quote & text untouched!
    const updAdded = JSON.parse(await defPropose.execute({
      section: 'decision',
      action: 'add',
      text: 'Keep original quoted rule',
      quote: 'Switch storage to PostgreSQL only',
    }, exec));
    assert.equal(updAdded.ok, true);
    const updTargetId = updAdded.itemId;
    const editsCountBefore = (await managedStore.readProject(pid)).edits.length;
    const updBlocked = JSON.parse(await defPropose.execute({
      section: 'decision',
      action: 'update',
      id: updTargetId,
      text: 'Model silently changed rule',
    }, exec));
    assert.equal(updBlocked.blocked, true);
    const decAfterBlocked = (await managedStore.readProject(pid)).doc.decision.find((d) => d.id === updTargetId);
    assert.equal(decAfterBlocked.text, 'Keep original quoted rule');
    assert.equal(decAfterBlocked.source, 'user-quote');
    assert.equal((await managedStore.readProject(pid)).edits.length, editsCountBefore);

    // P1-3: Missing host evidence pending edit queued before baseline exists -> rejected when approved AFTER baseline is set!
    const tmpPid = 'peeee111122223333';
    const tmpStore = createManagedDocStore({ dshHome: dir, now: () => 1700000000000 });
    await tmpStore.setAutonomy(tmpPid, 'confirm');
    const pendNoEv = await tmpStore.recordPendingEdit(tmpPid, {
      targetPath: 'progress',
      op: 'record:complete',
      hasPassingEvidence: false,
      updater: (doc) => { doc.progress.push({ id: 'pr-no-ev', text: 'Done', source: 'agent', status: 'active', createdAt: 1, updatedAt: 1 }); },
    });
    await tmpStore.mutateDoc(tmpPid, () => {}, { targetPath: 'context', expectedPassCount: 64, recordEdit: false });
    const apprMissingEv = await tmpStore.approvePendingEdit(tmpPid, pendNoEv.edit.id);
    assert.equal(apprMissingEv.ok, false);
    assert.equal(apprMissingEv.reason, 'missing-passing-evidence');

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

    // 0.3.2: Approval allows passing completion even if expectedPassCount increased in between, while still checking missing-passing-evidence & supersede events.
    await managedStore.setAutonomy(pid, 'auto');
    const addedReal = JSON.parse(await defPropose.execute({
      section: 'decision',
      action: 'add',
      id: 'dec-real-id',
      text: 'Initial SQLite choice',
      quote: 'Switch storage to PostgreSQL only',
    }, exec));
    assert.equal(addedReal.ok, true);
    const realDecisionId = addedReal.itemId;
    await managedStore.setAutonomy(pid, 'confirm');
    rec.evidence = [{ id: 'ev-55', status: 'passed', exitCode: 0, counts: { passed: 55, total: 55 } }];
    const pendComplete = JSON.parse(await defRecord.execute({ text: 'Done 55', evidence: '55/55 passed', completed: true }, exec));
    const recheckAllowed = await managedStore.approvePendingEdit(pid, pendComplete.editId);
    assert.equal(recheckAllowed.ok, true);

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
    const apprEv = emitted.find((e) => e.name === 'slate/decision-superseded' && e.payload.decisionId === realDecisionId);
    assert.ok(apprEv, 'approval path emits real host decisionId');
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
    assert.equal(tightBrief.items.every((it) => tightBrief.text.includes(it.text)), true, 'items only contains full sent items');
    assert.equal(tightBrief.backfilled, tightBrief.items.some((i) => i.isBackfill));

    // P1-9: Fallback truncation branch at 75 chars stores clamped text in items too!
    const fallbackTight = buildHandoffBrief({
      sessionId: 'sess-a',
      managedStore: engine.managedStore,
      index: engine.index,
      projects: engine.projects,
      nowMs,
      maxChars: 75,
    });
    assert.ok(fallbackTight);
    assert.ok(Array.from(fallbackTight.text).length <= 75);
    assert.equal(fallbackTight.items.every((it) => fallbackTight.text.includes(it.text)), true, 'fallback clamped item matches sent text');

    // P1-8 & P1-9: getOverlayState sanitizes nested doc, edits (before/after), keywords, projects[].name; zero private project names or raw meta!
    await engine.managedStore.addRule(pidA, { text: 'Rule with C:\\Users\\bob\\secret.key sk-secret1234567890abcd' });
    await engine.managedStore.appendInjection(pidA, { id: 'inj-sec', sessionId: 'sess-a', summary: 'Summary /Users/alice/p', body: 'Body token=sk-secret1234567890abcd /Users/alice/key', reason: 'handoff' });
    const overlay = await engine.endpoints.getOverlayState({ projectId: pidA });
    assert.equal(overlay.projects.find((p) => p.projectId === pidA)?.name, 'SecretClientRepo', 'Issue #62: overlay.projects displays real project name');
    const serialized = JSON.stringify(overlay);
    assert.equal(serialized.includes('/Users/alice'), false);
    assert.equal(serialized.includes('C:\\\\Users\\\\bob'), false);
    assert.equal(serialized.includes('C:\\Users\\bob'), false);
    assert.equal(serialized.includes('sk-secret1234567890abcd'), false);
    const bodySerialized = JSON.stringify({
      doc: overlay.doc,
      edits: overlay.edits,
      handoffs: overlay.handoffs,
      conflicts: overlay.conflicts,
      rules: overlay.rules,
      injections: overlay.injections,
      recurringRules: overlay.recurringRules,
    });
    assert.equal(bodySerialized.includes('SecretClientRepo'), false, 'P1-8: zero private project name inside overlay payload bodies');

    // P0-2 & P1-10 & P1-11: reinjectReminder cross-project / hidden / dedup / force & strict null checks.
    const ep = engine.endpoints;
    await assert.rejects(() => ep.getOverlayState({ projectId: 'p0000000000000000' }), (e) => e.code === 'slate/invalid-project');
    await assert.rejects(() => ep.getOverlayState({ projectId: null }), (e) => e.code === 'slate/invalid-project');
    await assert.rejects(() => ep.undoDocEdit({ projectId: pidA, editId: 123 }), (e) => e.code === 'slate/invalid-params');
    const editsPreNull = (await engine.managedStore.readProject(pidA)).edits.length;
    await assert.rejects(() => ep.undoDocEdit({ projectId: pidA, editId: null }), (e) => e.code === 'slate/invalid-params');
    assert.equal((await engine.managedStore.readProject(pidA)).edits.length, editsPreNull);
    await assert.rejects(() => ep.syncBackfill({ projectId: pidA, handoffId: false }), (e) => e.code === 'slate/invalid-params');
    await assert.rejects(() => ep.syncBackfill({ projectId: pidA, handoffId: null }), (e) => e.code === 'slate/invalid-params');
    await assert.rejects(() => ep.muteInjection({ projectId: pidA, injectionId: 'inj-sec', muted: 'false' }), (e) => e.code === 'slate/invalid-params');
    await assert.rejects(() => ep.promoteInjectionToRule({ projectId: pidA, injectionId: 'inj-sec', text: null }), (e) => e.code === 'slate/invalid-params');
    await assert.rejects(() => ep.resolveFileConflict({ projectId: pidA, file: 'src/shared.js', action: 'invalid-action' }), (e) => e.code === 'slate/invalid-params');

    // Cross-project & hidden reinject rejection:
    await assert.rejects(() => ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-b', injectionId: 'inj-sec' }), (e) => e.code === 'slate/invalid-project');
    await assert.rejects(() => ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-hidden', injectionId: 'inj-sec' }), (e) => e.code === 'slate/session-not-found');

    // Same-project reinject works once; duplicate without force blocked, with force allowed ONLY within 800-char user-turn budget!
    const firstReinj = await ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-a', injectionId: 'inj-sec' });
    assert.equal(firstReinj.ok, true);
    const dupReinj = await ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-a', injectionId: 'inj-sec' });
    assert.equal(dupReinj.ok, false);
    assert.equal(dupReinj.reason, 'already-sent');
    const forceReinj = await ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-a', injectionId: 'inj-sec', force: true });
    assert.equal(forceReinj.ok, true);

    // Exhaust 800-char turn budget -> even force:true must be rejected!
    await engine.managedStore.appendInjection(pidA, { id: 'inj-big', sessionId: 'sess-a', body: 'X'.repeat(780), summary: 'big', reason: 'handoff' });
    // Even after a multi-step pre-step in the SAME user turn (1 real user message), turn budget stays exhausted!
    engine.deliverer.notePreStep('sess-a', [
      { role: 'user', content: 'start' },
      { role: 'user', content: [{ type: 'text', text: 'Y'.repeat(790) }], source: { kind: 'dsh-slate', form: 'notice', purpose: 'handoff', handoffId: 'ho-1' } },
      { role: 'assistant', content: 'calling tool' },
    ]);
    const overBudgetForce = await ep.reinjectReminder({ projectId: pidA, sessionId: 'sess-a', injectionId: 'inj-big', force: true });
    assert.equal(overBudgetForce.ok, false);
    assert.equal(overBudgetForce.reason, 'turn-budget-exceeded');

    // P2-5: Delivery failure releases reservation & dedup key so next attempt without force succeeds!
    const failEngine = createSlateEngine({
      get: (n) => (n === 'agents' ? { get: () => undefined } : undefined),
    }, { dshHome: dir, now: () => nowMs, setTimer: () => null });
    await failEngine.managedStore.preloadAll();
    const sFail = failEngine.index.ensure('sess-fail-q');
    sFail.projectId = pidA;
    const failedDelivery = await failEngine.endpoints.reinjectReminder({ projectId: pidA, sessionId: 'sess-fail-q', injectionId: 'inj-sec' });
    assert.equal(failedDelivery.ok, false);
    assert.equal(failedDelivery.reason, 'delivery-failed');
    failEngine.dispose();

    // P1-11: resolveFileConflict binds to current conflict sessions/time; a new session later resurfaces conflict.
    sA.live = true;
    sA.lastEventAt = nowMs - 500;
    sA.changes = { top: ['src/shared.js'] };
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

test('round-2 regressions P1-5/P1-6/P1-7/P2-1/P2-4: alias migration settings, timeout no-exit-0, >3 peer evidence, yield retry, isolated triggers, and exact event timestamps', async () => {
  await withTempDir(async (dir) => {
    const nowMs = 1700300000000;
    const oldPid = 'p9999888877776666';
    const canonicalPid = 'git:repo-alpha-01';
    const store = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await store.setAutonomy(oldPid, 'confirm');
    await store.mutateDoc(oldPid, (doc) => {
      doc.spec.push({ id: 'sp-mig', text: 'Migrated spec', source: 'user-quote', status: 'active', createdAt: 1, updatedAt: 1 });
      doc.contextMeta = { expectedPassCount: 64, terms: ['AC-08'], verifyCmd: 'npm test', notes: 'keep' };
    }, { targetPath: 'doc', expectedPassCount: 64 });
    await store.recordConflictDismissal(oldPid, 'src/x.js', 'ack', { sessionIds: ['s1'], latestConflictAt: 500 });

    // P1-5: Empty canonical target inherits autonomy, expectedPassCount, contextMeta, progressUpdatedAt, conflictDismissals!
    const migRes = await store.migrateByAliases(canonicalPid, [oldPid]);
    assert.deepEqual(migRes.migrated, [oldPid]);
    const migratedState = await store.readProject(canonicalPid);
    assert.equal(migratedState.meta.autonomy, 'confirm');
    assert.equal(migratedState.meta.expectedPassCount, 64);
    assert.equal(migratedState.doc.contextMeta.expectedPassCount, 64);
    assert.equal(migratedState.doc.contextMeta.verifyCmd, 'npm test');
    assert.equal(migratedState.meta.conflictDismissals.length, 1);

    // P1-6: Timeout with exitCode:null MUST NOT print `(exit 0)`, and >3 peer scan picks newest evidence by `ev.at`!
    const idx = createSessionIndex();
    for (let i = 1; i <= 4; i += 1) {
      const p = idx.ensure(`peer-${i}`);
      p.projectId = canonicalPid;
      p.lastEventAt = nowMs - i * 1000;
      p.eventTitle = `Session ${i}`;
      p.evidence = i < 4
        ? [{ id: `e-${i}`, command: 'npm run lint', summary: 'Lint only', exitCode: 0, interesting: false, at: nowMs - i * 1000 }]
        : [{ id: 'e-timeout', command: 'npm test', summary: 'Test run timed out', status: 'failed', exitCode: null, interesting: true, at: nowMs - 500 }];
    }
    const cur = idx.ensure('cur-sess');
    cur.projectId = canonicalPid;
    cur.turn = 1;
    cur.firstUserText = 'Status?';
    const timeoutBrief = buildHandoffBrief({ sessionId: 'cur-sess', managedStore: store, index: idx, nowMs });
    assert.ok(timeoutBrief);
    assert.equal(timeoutBrief.text.includes('Test run timed out (failed)'), true);
    assert.equal(timeoutBrief.text.includes('(exit 0)'), false);

    // P2-4: Isolated single-trigger handoff checks:
    // 1) Pure >24h stale progress (no commit, no newer evidence) -> does not mark backfilled unless capture exists, or with peer progress captures it cleanly.
    const idxPure = createSessionIndex();
    const sCommitOnly = idxPure.ensure('s-commit');
    sCommitOnly.projectId = 'p1212121212121212';
    sCommitOnly.turn = 1;
    sCommitOnly.firstUserText = 'Continue';
    const projectsCommit = new Map([['p1212121212121212', { lastCommit: { at: nowMs + 1000, subject: 'Fresh commit only' } }]]);
    const freshStore = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await freshStore.mutateDoc('p1212121212121212', (doc) => {
      doc.progress.push({ id: 'pr-f', text: 'Fresh stage', source: 'agent', status: 'active', createdAt: nowMs, updatedAt: nowMs });
    }, { targetPath: 'progress' });
    const commitOnlyBrief = buildHandoffBrief({
      sessionId: 's-commit',
      managedStore: freshStore,
      index: idxPure,
      projects: projectsCommit,
      nowMs: nowMs + 2000,
    });
    assert.equal(commitOnlyBrief.backfilled, true);
    assert.equal(commitOnlyBrief.text.includes('Recent commit: Fresh commit only'), true);

    // P1-7: Yield on step 1 (other plugin notice), then deliver in step 2 of SAME user turn even after assistant message appears!
    const hooks = new Map();
    const planner = createHandoffPlanner({
      managedStore: freshStore,
      index: idxPure,
      projects: projectsCommit,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs + 3000,
    });
    mountStepHooks(
      { on: (n, fn) => { hooks.set(n, fn); return () => {}; } },
      { onToolExecuted: () => {} },
      null,
      { handoffPlanner: planner },
    );
    const preStep = hooks.get('agent/pre-step');
    const step1 = await preStep(
      { agent: { id: 's-commit', session: { id: 's-commit' } } },
      async () => ({ kind: 'enter', messages: [{ role: 'user', content: 'Continue' }, { role: 'user', content: 'strata notice', source: { kind: 'strata', form: 'notice' } }] }),
    );
    assert.equal(step1.messages.some((m) => m.source?.kind === 'dsh-slate'), false);

    // Step 2: same 1 real user message, now has assistant tool-call + tool result!
    const step2 = await preStep(
      { agent: { id: 's-commit', session: { id: 's-commit' } } },
      async () => ({
        kind: 'enter',
        messages: [
          { role: 'user', content: 'Continue' },
          { role: 'user', content: 'strata notice', source: { kind: 'strata', form: 'notice' } },
          { role: 'assistant', content: 'running tool' },
        ],
      }),
    );
    assert.equal(step2.messages.at(-1)?.source?.purpose, 'handoff');

    // Step 3: already delivered once, never delivers again.
    const step3 = await preStep(
      { agent: { id: 's-commit', session: { id: 's-commit' } } },
      async () => ({ kind: 'enter', messages: [{ role: 'user', content: 'Continue' }] }),
    );
    assert.equal(step3.messages.length, 1);

    // P2-1: Approval path decision-superseded event `at` strictly equals `doc.decision[].supersededAt`!
    let clock = 1700400000000;
    const emittedEvs = [];
    const tsEngine = createSlateEngine({
      emit: (name, payload) => emittedEvs.push({ name, payload }),
      get: () => undefined,
    }, { dshHome: dir, now: () => clock, setTimer: () => null });
    await tsEngine.managedStore.preloadAll();
    const pidTs = 'p7777666655554444';
    tsEngine.projects.set(pidTs, { name: 'SecretTsRepo', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    await tsEngine.managedStore.setAutonomy(pidTs, 'confirm');
    await tsEngine.managedStore.mutateDoc(pidTs, (doc) => {
      doc.decision.push({ id: 'dec-ts-1', text: 'Old dec', source: 'user-quote', status: 'active', createdAt: 100, updatedAt: 100 });
    });
    const pendSup = await tsEngine.managedStore.transactDocEdit(pidTs, ({ doc }) => {
      doc.decision[0] = { ...doc.decision[0], status: 'superseded', supersededAt: clock, updatedAt: clock, supersededBy: 'dec-ts-2' };
      doc.decision.push({ id: 'dec-ts-2', text: 'New dec', source: 'user-quote', status: 'active', createdAt: clock, updatedAt: clock });
      return {
        ok: true,
        mode: 'pending',
        targetPath: 'decision',
        doc,
        editMeta: {
          op: 'supersede:decision',
          supersededEvent: {
            projectId: pidTs,
            decisionId: 'dec-ts-1',
            oldSummary: 'Old dec',
            replacementSummary: 'New dec',
            keywords: ['/Users/demo/secret-key'],
          },
        },
      };
    });
    clock = 1700400009999; // advance clock significantly before approval
    const apprRes = await tsEngine.endpoints.approvePendingEdit({ projectId: pidTs, editId: pendSup.edit.id });
    assert.equal(apprRes.ok, true);
    assert.equal(JSON.stringify(apprRes).includes('SecretTsRepo'), false);
    assert.equal(JSON.stringify(apprRes).includes('/Users/demo'), false);
    assert.equal(apprRes.meta, undefined, 'P1-8: raw meta never returned in RPC response');
    await new Promise((r) => setImmediate(r));
    const tsEv = emittedEvs.find((e) => e.name === 'slate/decision-superseded' && e.payload.decisionId === 'dec-ts-1');
    assert.ok(tsEv);
    const updatedDec = (await tsEngine.managedStore.readProject(pidTs)).doc.decision.find((d) => d.id === 'dec-ts-1');
    assert.equal(tsEv.payload.at, new Date(updatedDec.supersededAt).toISOString());
    tsEngine.dispose();
  });
});

test('round-3 regressions P0-1/P1-1..P1-9/P2-2..P2-5: tx recovery, evidence truth, disk schema, handoff readiness, step reinject, sanitization & undo', async () => {
  await withTempDir(async (dir) => {
    // P0-1 + P1-3 + P2-3: Multi-file tx.pending.json two-instance locked recovery & disk schema shape (context object).
    const pidTx = 'ptx11112222333344';
    const storeA = createManagedDocStore({ dshHome: dir, now: () => 1700500000000 });
    await storeA.mutateDoc(pidTx, (doc) => {
      doc.context.push({ id: 'ctx-1', text: 'Initial context', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context', expectedPassCount: 42 });

    const docsRoot = join(dir, 'storages', 'dsh-slate', 'v3', 'docs');
    const docPathOnDisk = join(docsRoot, encodeURIComponent(pidTx), 'doc.json');
    const rawDiskDoc = JSON.parse(readFileSync(docPathOnDisk, 'utf8'));
    assert.equal(Array.isArray(rawDiskDoc.context), false, 'P1-3: disk doc.json stores context as spec object');
    assert.equal(rawDiskDoc.context.expectedPassCount, 42);
    assert.equal(rawDiskDoc.context.items[0].id, 'ctx-1');

    // Also verify doc-level mutateDoc immediate undo works (P1-3 + undo hash stability).
    const docEdit = await storeA.mutateDoc(pidTx, (doc) => {
      doc.context.push({ id: 'ctx-2', text: 'Temporary context item', source: 'agent', status: 'active', createdAt: 2, updatedAt: 2 });
    }, { targetPath: 'doc' });
    assert.ok(docEdit.edit?.id);
    const undoneDocEdit = await storeA.undoLastEdit(pidTx);
    assert.equal(undoneDocEdit.ok, true, 'P1-3: doc-level edit undo succeeds immediately');
    assert.equal((await storeA.readProject(pidTx)).doc.context.length, 1);

    // Simulate crashed committed multi-file tx.pending.json and race two fresh instances reading/preloading under lock.
    const txPath = join(docsRoot, encodeURIComponent(pidTx), 'tx.pending.json');
    writeFileSync(txPath, JSON.stringify({
      version: 1,
      committed: true,
      files: {
        doc: {
          version: 1,
          spec: [],
          context: { items: [{ id: 'ctx-recovered', text: 'Recovered context', source: 'user', status: 'active', createdAt: 3, updatedAt: 3 }], expectedPassCount: 77 },
          decision: [],
          progress: [],
        },
        meta: { projectId: pidTx, version: 1, managed: true, expectedPassCount: 77, updatedAt: 1700500001000 },
      },
    }));
    const storeB1 = createManagedDocStore({ dshHome: dir, now: () => 1700500002000 });
    const storeB2 = createManagedDocStore({ dshHome: dir, now: () => 1700500002000 });
    const [snapB1, snapB2] = await Promise.all([
      storeB1.readProject(pidTx),
      storeB2.preloadAll().then(() => storeB2.readProject(pidTx)),
    ]);
    assert.equal(existsSync(txPath), false, 'P0-1: tx.pending.json removed after recovery');
    assert.equal(snapB1.doc.context[0].id, 'ctx-recovered');
    assert.equal(snapB2.doc.context[0].id, 'ctx-recovered');
    assert.equal(snapB2.meta.expectedPassCount, 77);

    // P2-3: syncBackfillHandoff uses bundled write; simulated tx.pending.json recovery keeps handoffs synced.
    await storeB2.appendHandoff(pidTx, { id: 'ho-sync', sessionId: 's-sync', sessionTitle: 'sync', at: 10, backfilled: true, synced: false, items: [{ section: 'stage', text: 'Stage item' }] });
    const syncRes = await storeB2.syncBackfillHandoff(pidTx, 'ho-sync');
    assert.equal(syncRes.ok, true);
    assert.equal((await storeB2.readProject(pidTx)).handoffs[0].synced, true);

    // P1-4: Alias migration tombstone redirect + verification.
    const aliasOld = 'alias_old_dir_1234';
    const aliasNew = 'pcanonical_99990000';
    const aliasStore = createManagedDocStore({ dshHome: dir, now: () => 1700500010000 });
    await aliasStore.setAutonomy(aliasOld, 'confirm');
    await aliasStore.mutateDoc(aliasOld, (doc) => {
      doc.context.push({ id: 'ctx-alias', text: 'From old dir', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context', expectedPassCount: 55 });
    const mig = await aliasStore.migrateByAliases(aliasNew, [aliasOld]);
    assert.deepEqual(mig.migrated, [aliasOld]);
    assert.equal(existsSync(join(docsRoot, encodeURIComponent(aliasOld))), false);
    assert.equal(existsSync(join(docsRoot, `${encodeURIComponent(aliasOld)}.migrated.json`)), true, 'P1-4: tombstone exists');
    const viaOldLock = await aliasStore.readProject(aliasOld);
    assert.equal(viaOldLock.doc.context[0].id, 'ctx-alias');
    assert.equal(viaOldLock.meta.expectedPassCount, 55);

    // P1-1 + P1-7 + P2-5: Write-tools tests w/o counts stop borrowing older test counts; lint keeps counts; agent-note source; ID checks.
    const wtDir = join(dir, 'wt-test');
    const wtRepo = makeFakeRepo(wtDir);
    const identity = createIdentityResolver({ now: () => 1700500020000 });
    const { projectId: wtPid } = await identity.resolveCwd(wtRepo);
    const wtStore = createManagedDocStore({ dshHome: dir, now: () => 1700500020000 });
    await wtStore.mutateDoc(wtPid, () => {}, { targetPath: 'context' });
    const wtIndex = createSessionIndex();
    const wtRec = wtIndex.ensure('sess-wt');
    wtRec.projectId = wtPid;
    wtRec.cwd = wtRepo;
    const wtMsgs = createUserMessageCache({ dshHome: dir, now: () => 1700500020000 });
    wtMsgs.record('sess-wt', { id: 'um-wt', seq: 1, at: 1000, text: 'Keep decision clean and verified' });
    const wtTools = {};
    mountWriteTools({ tools: { register(t) { wtTools[t.name] = t; return () => {}; } } }, {
      managedStore: wtStore,
      userMessageCache: wtMsgs,
      identity,
      index: wtIndex,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => 1700500020000,
    });
    const wtExec = { agent: { id: 'sess-wt', session: { id: 'sess-wt', cwd: wtRepo } } };

    // Passing test without counts stops borrowing older 88-pass evidence!
    wtRec.evidence = [
      { id: 'ev-old', command: 'npm test', status: 'passed', exitCode: 0, counts: { passed: 88, total: 88 } },
      { id: 'ev-nocounts', command: 'npm test', status: 'passed', exitCode: 0 },
    ];
    const blockedNoCounts = JSON.parse(await wtTools.slate_record.execute({ text: 'Done after pass w/o counts', completed: true }, wtExec));
    assert.equal(blockedNoCounts.blocked, true, 'P1-1: test pass without counts must stop borrowing older pass counts');
    assert.equal(blockedNoCounts.reason, 'missing-passing-evidence');

    // Non-test lint AFTER passing test keeps older test counts!
    wtRec.evidence = [
      { id: 'ev-test', command: 'npm test', status: 'passed', exitCode: 0, counts: { passed: 88, total: 88 } },
      { id: 'ev-lint', command: 'npm run lint', status: 'passed', exitCode: 0 },
    ];
    const okAfterLint = JSON.parse(await wtTools.slate_record.execute({ text: 'Done after lint', completed: true }, wtExec));
    assert.equal(okAfterLint.ok, true);
    assert.equal(okAfterLint.expectedPassCount, 88);

    // Non-completed record without host evidence uses agent-note source, never 'evidence'.
    wtRec.evidence = [];
    const noteOnly = JSON.parse(await wtTools.slate_record.execute({ text: 'WIP note', evidence: '99/99 fake passed', completed: false }, wtExec));
    assert.equal(noteOnly.ok, true);
    const wtState = await wtStore.readProject(wtPid);
    assert.equal(wtState.doc.progress.at(-1).source, 'agent-note', 'P1-1: model evidence arg alone must not store source=evidence');

    // P1-7 & P2-5: Invalid ID format rejected; add allocates host ID.
    const badId = await wtTools.slate_propose.execute({ section: 'decision', action: 'update', id: '../evil', text: 'x', quote: 'Keep decision clean and verified' }, wtExec);
    assert.match(badId, /invalid id format/);
    const addRes = JSON.parse(await wtTools.slate_propose.execute({ section: 'decision', action: 'add', id: 'caller-supplied', text: 'Host chooses ID', quote: 'Keep decision clean and verified' }, wtExec));
    assert.equal(addRes.ok, true);
    assert.notEqual(addRes.itemId, 'caller-supplied');
    assert.match(addRes.itemId, /^dec_[a-f0-9]{10}$/);

    // P1-2 & P1-9: approvePendingEdit requires passing evidence under positive baseline AND immediate undo works after supersede approval!
    await wtStore.setAutonomy(wtPid, 'confirm');
    const pendBadRec = await wtStore.recordPendingEdit(wtPid, {
      targetPath: 'progress',
      op: 'record:complete',
      hasPassingEvidence: false,
      updater: (doc) => { doc.progress.push({ id: 'pr-x', text: 'Done', source: 'agent', status: 'active', createdAt: 1, updatedAt: 1 }); },
    });
    const rejNoEv = await wtStore.approvePendingEdit(wtPid, pendBadRec.edit.id);
    assert.equal(rejNoEv.ok, false);
    assert.equal(rejNoEv.reason, 'missing-passing-evidence');

    // Supersede decision under confirm autonomy -> approve -> immediately undo!
    const supPend = JSON.parse(await wtTools.slate_propose.execute({
      section: 'decision',
      action: 'supersede',
      id: addRes.itemId,
      text: 'Replace initial decision',
      replacementSummary: 'Replacement verified decision',
      quote: 'Keep decision clean and verified',
    }, wtExec));
    assert.equal(supPend.status, 'pending');
    const apprSup = await wtStore.approvePendingEdit(wtPid, supPend.editId);
    assert.equal(apprSup.ok, true);
    const undoApprSup = await wtStore.undoLastEdit(wtPid, { editId: supPend.editId });
    assert.equal(undoApprSup.ok, true, 'P1-9: immediate undo succeeds after approvePendingEdit');
    const postUndoState = await wtStore.readProject(wtPid);
    assert.equal(postUndoState.doc.decision.find((d) => d.id === addRes.itemId)?.status, 'active');

    // P2-4: Duplicate promoteInjectionToRule & toggleRule off stays inactive across fresh reload!
    await wtStore.appendInjection(wtPid, { id: 'inj-dup', kind: 'handoff', summary: 'No raw eval', body: 'Never use eval', reason: 'rule', muted: false, at: 10 });
    const pr1 = await wtStore.promoteInjectionToRule(wtPid, 'inj-dup', 'Never use eval');
    const pr2 = await wtStore.promoteInjectionToRule(wtPid, 'inj-dup', 'Never use eval');
    assert.equal(pr1.rule.id, pr2.rule.id);
    await wtStore.toggleRule(wtPid, pr1.rule.id, false);
    const storeReloaded = createManagedDocStore({ dshHome: dir });
    const reloaded = await storeReloaded.readProject(wtPid);
    assert.equal(reloaded.rules.filter((r) => r.id === pr1.rule.id).length, 1);
    assert.equal(reloaded.rules.find((r) => r.id === pr1.rule.id).active, false);

    // P1-5 & P2-2: Failed test + newer passing lint preserves failed test in backfill; isolated triggers!
    const nowMs = 1700600000000;
    const pidBf = 'pbf11112222333344';
    const bfStore = createManagedDocStore({ dshHome: dir, now: () => nowMs - 1000 });
    await bfStore.mutateDoc(pidBf, (doc) => {
      doc.progress.push({ id: 'pr-now', text: 'Fresh stage', source: 'user', status: 'active', createdAt: nowMs - 1000, updatedAt: nowMs - 1000 });
    }, { targetPath: 'progress' });
    const bfIdx = createSessionIndex({ onChange: () => {} });
    const bfSess = bfIdx.ensure('s-bf-cur');
    bfSess.projectId = pidBf;
    bfSess.turn = 1;
    const bfPeer = bfIdx.ensure('s-bf-peer');
    bfPeer.projectId = pidBf;
    bfPeer.evidence = [
      { id: 'ev-fail-test', command: 'npm test', status: 'failed', exitCode: 1, summary: 'npm test failed 2', at: nowMs - 500 },
      { id: 'ev-pass-lint', command: 'npm run lint', status: 'passed', exitCode: 0, summary: 'eslint clean', at: nowMs - 100 },
    ];
    const bfRes = buildHandoffBrief({ sessionId: 's-bf-cur', managedStore: bfStore, index: bfIdx, nowMs });
    assert.ok(bfRes.text.includes('npm test failed 2') && bfRes.text.includes('exit 1'), 'P1-5: failed test not masked by later passing lint');

    // P2-2: Isolated triggers (1: fresh with no captures -> no backfill; 2: >24h only; 3: new-commit-only).
    const pidIso = 'piso1111222233334';
    const isoStoreFresh = createManagedDocStore({ dshHome: dir, now: () => nowMs - 3600 * 1000 });
    await isoStoreFresh.mutateDoc(pidIso, (doc) => {
      doc.progress.push({ id: 'pr-iso', text: 'Recent clean stage', source: 'user', status: 'active', createdAt: nowMs - 3600 * 1000, updatedAt: nowMs - 3600 * 1000 });
    }, { targetPath: 'progress' });
    const isoIdx = createSessionIndex({ onChange: () => {} });
    isoIdx.ensure('s-iso').projectId = pidIso;
    const isoProjects = new Map([[pidIso, { name: 'IsoName', kind: 'git', lastCommit: { at: nowMs - 7200 * 1000, subject: 'older commit' } }]]);
    const noBf = buildHandoffBrief({ sessionId: 's-iso', managedStore: isoStoreFresh, index: isoIdx, projects: isoProjects, nowMs });
    assert.equal(noBf.backfilled, false, 'P2-2: <24h with only older commit does not backfill');
    isoProjects.get(pidIso).lastCommit = { at: nowMs - 100, subject: 'newer commit triggers backfill' };
    const commitBf = buildHandoffBrief({ sessionId: 's-iso', managedStore: isoStoreFresh, index: isoIdx, projects: isoProjects, nowMs });
    assert.equal(commitBf.backfilled, true, 'P2-2: new-commit-only triggers backfill');

    // >24h only trigger (older commit becomes eligible once progress >24h stale).
    isoProjects.get(pidIso).lastCommit = { at: nowMs - 7200 * 1000, subject: 'commit before 24h boundary' };
    const stale24hBf = buildHandoffBrief({
      sessionId: 's-iso',
      managedStore: isoStoreFresh,
      index: isoIdx,
      projects: isoProjects,
      nowMs: nowMs + 25 * 3600 * 1000,
    });
    assert.equal(stale24hBf.backfilled, true, 'P2-2: >24h stale only triggers backfill');

    // P1-8: planSlateNotices() ignores historical notices/handoffs after assistant reply!
    const planOut = planSlateNotices([
      { role: 'user', content: 'hi' },
      { role: 'user', content: 'strata notice', source: { kind: 'strata', form: 'notice' } },
      { role: 'assistant', content: 'working' },
      { role: 'user', id: 'ho_hist', content: 'handoff', source: { kind: 'dsh-slate', form: 'notice', purpose: 'handoff' } },
      { role: 'assistant', content: 'done' },
    ]);
    assert.deepEqual(planOut.reinject, [], 'P1-8: never reinjects historical handoff after assistant step');

    // P1-6: Cold-start pre-step awaits ensureReady() before calling handoffPlanner!
    let resolveReady;
    const readyGate = new Promise((r) => { resolveReady = r; });
    let isPreloaded = false;
    const coldHooks = new Map();
    const coldPlanner = createHandoffPlanner({
      managedStore: isoStoreFresh,
      index: isoIdx,
      projects: isoProjects,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      isReady: () => isPreloaded,
      now: () => nowMs,
    });
    assert.equal(coldPlanner('s-iso', { deriveMessages: () => [{ role: 'user', content: 'Go' }] }, []), null);
    mountStepHooks(
      { on: (n, fn) => { coldHooks.set(n, fn); return () => {}; } },
      { onToolExecuted: () => {} },
      null,
      {
        handoffPlanner: coldPlanner,
        isReady: () => isPreloaded,
        ensureReady: () => readyGate,
      },
    );
    const coldPreStep = coldHooks.get('agent/pre-step');
    const stepPromise = coldPreStep(
      { agent: { id: 's-iso', session: { id: 's-iso', deriveMessages: () => [{ role: 'user', content: 'Go' }] } } },
      async () => ({ kind: 'enter', messages: [{ role: 'user', content: 'Go' }] }),
    );
    isPreloaded = true;
    resolveReady();
    const coldDecision = await stepPromise;
    assert.equal(coldDecision.messages.some((m) => m.source?.purpose === 'handoff'), true, 'P1-6: waits for ensureReady and delivers turn-1 handoff');

    // P1-7: getOverlayState strict whitelist strips unwhitelisted fields & scrubs private project name!
    const privEngine = createSlateEngine({ get: () => undefined }, { dshHome: dir, now: () => nowMs, setTimer: () => null });
    await privEngine.managedStore.preloadAll();
    const pidPriv = 'p1234567890abcdef';
    privEngine.projects.set(pidPriv, { name: 'TopSecretAlpha', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    await privEngine.managedStore.mutateDoc(pidPriv, (doc) => {
      doc.decision.push({
        id: 'dec-priv',
        text: 'Decision inside TopSecretAlpha repo',
        source: 'user-quote',
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
        __secretExtra: 'MUST_NOT_LEAK',
      });
    }, { targetPath: 'decision' });
    await privEngine.managedStore.appendHandoff(pidPriv, {
      id: 'ho-priv',
      sessionId: 's-priv',
      sessionTitle: 'Fix bug in TopSecretAlpha',
      at: nowMs,
      backfilled: false,
      synced: false,
      items: [],
      __rawHiddenField: 'HIDDEN',
    });
    const ov = await privEngine.endpoints.getOverlayState({ projectId: pidPriv });
    assert.equal(ov.projects.find((p) => p.projectId === pidPriv)?.name, 'TopSecretAlpha', 'Issue #62: projectsList shows readable project name');
    const ovStr = JSON.stringify({
      doc: ov.doc,
      edits: ov.edits,
      handoffs: ov.handoffs,
      conflicts: ov.conflicts,
      rules: ov.rules,
      injections: ov.injections,
      recurringRules: ov.recurringRules,
    });
    assert.equal(ovStr.includes('TopSecretAlpha'), false, 'P1-7: private project name scrubbed in overlay payload bodies');
    const rawOvStr = JSON.stringify(ov);
    assert.equal(rawOvStr.includes('__secretExtra'), false, 'P1-7: unwhitelisted doc item fields stripped');
    assert.equal(rawOvStr.includes('MUST_NOT_LEAK'), false);
    assert.equal(rawOvStr.includes('__rawHiddenField'), false, 'P1-7: unwhitelisted handoff fields stripped');
    privEngine.dispose();
  });
});

test('round-4 regressions P1-1..P1-7/P2-2..P2-4: preload recovery failure, unified test classification, zero-baseline complete reject, corrupt tombstone, same-turn retry with history, write RPC scrubbing, and conflictId', async () => {
  await withTempDir(async (dir) => {
    const docsRoot = join(dir, 'storages', 'dsh-slate', 'v3', 'docs');
    const nowMs = 1700700000000;

    // P1-1: Preload tx recovery failure (corrupt meta / failed write) MUST NOT publish half-baked cache and distinguishes load failure from unmanaged!
    const pidPreFail = 'pf11112222333344';
    const seedStore = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await seedStore.mutateDoc(pidPreFail, (doc) => {
      doc.context.push({ id: 'ctx-64', text: 'Baseline 64', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context', expectedPassCount: 64 });
    // Corrupt tx.pending.json's committed recovery by placing a directory at p.meta? Or place an unreadable/corrupt meta file while tx points to files!
    const failProjDir = join(docsRoot, encodeURIComponent(pidPreFail));
    writeFileSync(join(failProjDir, 'tx.pending.json'), JSON.stringify({
      version: 1,
      committed: true,
      files: { doc: { version: 1, spec: [], context: { items: [], expectedPassCount: 99 }, decision: [], progress: [] }, meta: { projectId: pidPreFail, expectedPassCount: 99 } },
    }));
    // Force writeAtomicJson failure on meta.json by replacing meta.json or removing chmod? Better: point a file conflict or test corrupt `.migrated.json` AND chmod 0500 read-only dir on Unix? On macOS chmod 0o555 prevents rename inside dir! Wait — test read-only OR test a corrupt directory at p.meta? Remember Windows chmod works differently; placing an empty directory at `p.meta` temporarily would fail writeAtomicJson rename everywhere!
    const metaDirConflict = join(failProjDir, 'meta.json');
    rmSync(metaDirConflict, { force: true });
    mkdirSync(metaDirConflict, { recursive: true });
    const storeFailPreload = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    const loadedCount = await storeFailPreload.preloadAll();
    assert.equal(loadedCount, 0, 'P1-1: failed preload recovery must not increment loaded count');
    assert.equal(storeFailPreload.getSnapshot(pidPreFail), null, 'P1-1: half-recovered cache must not be published');
    assert.equal(storeFailPreload.hasLoadFailure(pidPreFail), true, 'P1-1: distinguishes load failure from unmanaged');
    assert.equal(existsSync(join(failProjDir, 'tx.pending.json')), true, 'P1-1: tx marker retained for retry');
    // Verify handoff planner skips load-failed project WITHOUT marking settled so once recovered it can still hand off!
    const failIdx = createSessionIndex();
    failIdx.ensure('s-pf').projectId = pidPreFail;
    const failPlanner = createHandoffPlanner({
      managedStore: storeFailPreload,
      index: failIdx,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs,
    });
    assert.equal(failPlanner('s-pf', { deriveMessages: () => [{ role: 'user', content: 'Continue' }] }, []), null);
    rmSync(metaDirConflict, { recursive: true, force: true });

    // P1-4: Corrupt .migrated.json blocks writing back into retired old directory!
    const pidOldMig = 'pold111122223333';
    writeFileSync(join(docsRoot, `${encodeURIComponent(pidOldMig)}.migrated.json`), '{corrupt-json');
    const migErrStore = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await assert.rejects(
      () => migErrStore.mutateDoc(pidOldMig, (d) => { d.context.push({ id: 'c1', text: 'Should block', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 }); }),
      (err) => err?.code === 'slate/migration-tombstone-unreadable',
      'P1-4: corrupt tombstone blocks writes instead of falling back to old dir',
    );
    assert.equal(existsSync(join(docsRoot, encodeURIComponent(pidOldMig))), false, 'old dir must not be recreated on unreadable tombstone');

    // P1-2 + P1-5: Unified host test classification (`make test`, `deno test`, `node tests/unit.test.js`, `python tests/test_app.py`) & isolated sourceRef!
    const repo = makeFakeRepo(join(dir, 'uni-repo'));
    const identity = createIdentityResolver({ now: () => nowMs });
    const { projectId: uniPid } = await identity.resolveCwd(repo);
    const uniStore = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await uniStore.mutateDoc(uniPid, (d) => {
      d.context.push({ id: 'c-uni', text: 'Unified verify target', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context' });
    const uniIdx = createSessionIndex();
    const uniRec = uniIdx.ensure('s-uni');
    uniRec.projectId = uniPid;
    uniRec.cwd = repo;
    const uniMsgs = createUserMessageCache({ dshHome: dir, now: () => nowMs });
    uniMsgs.record('s-uni', { id: 'um-uni', seq: 1, at: nowMs, text: 'Keep unit rules clean' });
    const uniTools = {};
    mountWriteTools({ tools: { register(t) { uniTools[t.name] = t; return () => {}; } } }, {
      managedStore: uniStore,
      userMessageCache: uniMsgs,
      identity,
      index: uniIdx,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs,
    });
    const uniExec = { agent: { id: 's-uni', session: { id: 's-uni', cwd: repo } } };

    for (const cmd of ['make test', 'deno test', 'node tests/unit.test.js', 'python tests/test_app.py']) {
      uniRec.evidence = [
        { id: 'ev-88', command: 'npm test', status: 'passed', exitCode: 0, counts: { passed: 88, total: 88 }, at: nowMs - 1000 },
        { id: 'ev-nc', command: cmd, status: 'passed', exitCode: 0, at: nowMs - 200 },
      ];
      const res = JSON.parse(await uniTools.slate_record.execute({ text: `Done after ${cmd}`, completed: true }, uniExec));
      assert.equal(res.blocked, true, `P1-2: ${cmd} without counts must stop borrowing old 88`);
      assert.equal(res.reason, 'missing-passing-evidence');

      // Also verify P1-5: failed test (`make test`, `deno test`, etc.) followed by passing lint keeps failed test in backfill!
      const bfIdx = createSessionIndex();
      bfIdx.ensure('s-cur').projectId = uniPid;
      const bfPeer = bfIdx.ensure('s-p');
      bfPeer.projectId = uniPid;
      bfPeer.evidence = [
        { id: 'ev-f', command: cmd, status: 'failed', exitCode: 1, summary: `${cmd} failed`, at: nowMs - 500 },
        { id: 'ev-l', command: 'npm run lint', status: 'passed', exitCode: 0, summary: 'lint clean', at: nowMs - 100 },
      ];
      const bf = buildHandoffBrief({ sessionId: 's-cur', managedStore: uniStore, index: bfIdx, nowMs });
      assert.equal(bf.text.includes(`${cmd} failed`), true, `P1-5: ${cmd} failure not masked by passing lint`);
    }

    // P1-2: Host sourceRef never polluted by model args.evidence ("999 passed") when real host run has 88 passed!
    uniRec.evidence = [{ id: 'ev-real-88', command: 'npm test', status: 'passed', exitCode: 0, counts: { passed: 88, total: 88 } }];
    await uniTools.slate_record.execute({ text: 'Verified module', evidence: '999 passed', completed: true }, uniExec);
    const recEdit = (await uniStore.readProject(uniPid)).edits.at(-1);
    assert.equal(recEdit.sourceRef.includes('999 passed'), false, 'P1-2: sourceRef comes strictly from host execution');
    assert.equal(recEdit.sourceRef.includes('ev-real-88'), true);

    // P1-3: Zero/null baseline ALSO rejects record:complete lacking hasPassingEvidence!
    const zeroStore = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    const pidZero = 'pz00001111222233';
    await zeroStore.setAutonomy(pidZero, 'confirm');
    await zeroStore.mutateDoc(pidZero, () => {}, { targetPath: 'context', expectedPassCount: 0 });
    const pendZero = await zeroStore.recordPendingEdit(pidZero, {
      targetPath: 'progress',
      op: 'record:complete',
      hasPassingEvidence: false,
      updater: (doc) => { doc.progress.push({ id: 'pr-z', text: 'Done', source: 'agent', status: 'active', createdAt: 1, updatedAt: 1 }); },
    });
    const apprZero = await zeroStore.approvePendingEdit(pidZero, pendZero.edit.id);
    assert.equal(apprZero.ok, false, 'P1-3: zero baseline rejects record:complete without passing evidence');
    assert.equal(apprZero.reason, 'missing-passing-evidence');

    // P1-6 & P2-2: Explicit `hasSlateNotice: false` allows same-turn handoff retry WITH older historical Slate notice preserved in `messages`!
    const retryHooks = new Map();
    const retryPlanner = createHandoffPlanner({
      managedStore: uniStore,
      index: uniIdx,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs,
    });
    const sRetry = uniIdx.ensure('s-retry-hist');
    sRetry.projectId = uniPid;
    sRetry.turn = 1;
    mountStepHooks(
      { on: (n, fn) => { retryHooks.set(n, fn); return () => {}; } },
      { onToolExecuted: () => {} },
      null,
      { handoffPlanner: retryPlanner },
    );
    const preRetry = retryHooks.get('agent/pre-step');
    const stepOneBlocked = await preRetry(
      { agent: { id: 's-retry-hist', session: { id: 's-retry-hist' } } },
      async () => ({
        kind: 'enter',
        messages: [
          { role: 'user', content: 'Continue' },
          { role: 'user', content: 'normal slate reminder', source: { kind: 'dsh-slate', form: 'notice', purpose: 'remind' } },
        ],
      }),
    );
    assert.equal(stepOneBlocked.messages.some((m) => m.source?.purpose === 'handoff'), false);
    const stepTwoRetried = await preRetry(
      { agent: { id: 's-retry-hist', session: { id: 's-retry-hist' } } },
      async () => ({
        kind: 'enter',
        messages: [
          { role: 'user', content: 'Continue' },
          { role: 'user', content: 'normal slate reminder', source: { kind: 'dsh-slate', form: 'notice', purpose: 'remind' } },
          { role: 'assistant', content: 'ok checking next step' },
        ],
      }),
    );
    assert.equal(stepTwoRetried.messages.at(-1)?.source?.purpose, 'handoff', 'P1-6: retries handoff in same user turn even with historical Slate notice');

    // P2-2: Same-instance delivery failure releases reservation/dedup key so next attempt succeeds; doc-level baseline change + undo!
    let deliverCount = 0;
    let shouldQueueWork = false;
    const sameEng = createSlateEngine({
      get: (n) => (n === 'agents'
        ? { get: (sid) => ({ id: sid, session: { id: sid }, inject: () => { if (!shouldQueueWork) throw new Error('busy'); deliverCount += 1; } }) }
        : undefined),
    }, { dshHome: dir, now: () => nowMs, setTimer: () => null });
    await sameEng.managedStore.preloadAll();
    const sSame = sameEng.index.ensure('s-same');
    sSame.projectId = uniPid;
    await sameEng.managedStore.appendInjection(uniPid, { id: 'inj-retry-1', sessionId: 's-same', summary: 'retry test', body: 'Retry me cleanly', reason: 'test', at: 1 });
    const failOnce = await sameEng.endpoints.reinjectReminder({ projectId: uniPid, sessionId: 's-same', injectionId: 'inj-retry-1' });
    assert.equal(failOnce.ok, false);
    shouldQueueWork = true;
    const retryOk = await sameEng.endpoints.reinjectReminder({ projectId: uniPid, sessionId: 's-same', injectionId: 'inj-retry-1' });
    assert.equal(retryOk.ok, true, 'P2-2: same instance retry succeeds without force after failure');
    assert.equal(deliverCount, 1);

    // P2-2: Doc-level mutation changing expectedPassCount reverses baseline on immediate undo!
    let tClock = nowMs + 1000;
    const baseStore = createManagedDocStore({ dshHome: dir, now: () => (tClock += 500) });
    const pidBase = 'pb99990000111122';
    await baseStore.mutateDoc(pidBase, (d) => {
      d.context.push({ id: 'c0', text: 'b10', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'doc', expectedPassCount: 10 });
    await baseStore.mutateDoc(pidBase, (d) => {
      d.context.push({ id: 'c1', text: 'b50', source: 'user', status: 'active', createdAt: 2, updatedAt: 2 });
    }, { targetPath: 'doc', expectedPassCount: 50 });
    const undoDocBase = await baseStore.undoLastEdit(pidBase);
    assert.equal(undoDocBase.ok, true);
    assert.equal(baseStore.getExpectedPassCount(pidBase), 10);

    // P2-3: Un-ID'd supersede refuses when existing active item has duplicate legacy ID.
    await uniStore.mutateDoc(uniPid, (d) => {
      d.decision.push(
        { id: 'dup-id', text: 'dup 1', source: 'agent', status: 'active', createdAt: 1, updatedAt: 1 },
        { id: 'dup-id', text: 'dup 2', source: 'agent', status: 'active', createdAt: 2, updatedAt: 2 },
      );
    }, { targetPath: 'decision', recordEdit: false });
    const dupSupOut = await uniTools.slate_propose.execute({
      section: 'decision',
      action: 'supersede',
      text: 'try supersede',
      quote: 'Keep unit rules clean',
    }, uniExec);
    assert.match(dupSupOut, /ambiguous|duplicate/i, 'P2-3: un-IDd supersede checks target uniqueness');

    // P1-7 & P2-4: Write RPCs scrub TopSecretAlpha AND resolveFileConflict uses opaque conflictId & rejects missing active conflict!
    let rpcClock = nowMs + 5000;
    const wRpcEng = createSlateEngine({ get: () => undefined }, { dshHome: dir, now: () => (rpcClock += 500), setTimer: () => null });
    await wRpcEng.managedStore.preloadAll();
    const pidW = 'pabcdef0123456789';
    wRpcEng.projects.set(pidW, { name: 'TopSecretAlpha', kind: 'git', mode: 'auto', goal: null, revision: 0 });
    await wRpcEng.managedStore.setAutonomy(pidW, 'confirm');
    const pEdit = await wRpcEng.managedStore.recordPendingEdit(pidW, {
      targetPath: 'spec',
      summary: 'Spec in TopSecretAlpha',
      updater: (doc) => { doc.spec.push({ id: 'sp-w', text: 'Use TopSecretAlpha core', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 }); },
    });
    const pEdit2 = await wRpcEng.managedStore.recordPendingEdit(pidW, {
      targetPath: 'spec',
      summary: 'Reject in TopSecretAlpha',
      updater: (doc) => { doc.spec.push({ id: 'sp-w2', text: 'Reject TopSecretAlpha core', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 }); },
    });
    const apprRpc = await wRpcEng.endpoints.approvePendingEdit({ projectId: pidW, editId: pEdit.edit.id });
    assert.equal(JSON.stringify(apprRpc).includes('TopSecretAlpha'), false, 'P1-7: approvePendingEdit scrubs project name');
    const rejRpc = await wRpcEng.endpoints.rejectPendingEdit({ projectId: pidW, editId: pEdit2.edit.id });
    assert.equal(JSON.stringify(rejRpc).includes('TopSecretAlpha'), false, 'P1-7: rejectPendingEdit scrubs project name');
    const undoRpc = await wRpcEng.endpoints.undoDocEdit({ projectId: pidW, editId: pEdit.edit.id });
    assert.equal(JSON.stringify(undoRpc).includes('TopSecretAlpha'), false, 'P1-7: undoDocEdit scrubs project name');
    const ruleRpc = await wRpcEng.endpoints.addManualRule({ projectId: pidW, text: 'Rule for TopSecretAlpha' });
    assert.equal(JSON.stringify(ruleRpc).includes('TopSecretAlpha'), false, 'P1-7: addManualRule scrubs project name');
    const togRpc = await wRpcEng.endpoints.toggleRule({ projectId: pidW, ruleId: ruleRpc.rules[0].id, active: false });
    assert.equal(JSON.stringify(togRpc).includes('TopSecretAlpha'), false, 'P1-7: toggleRule scrubs project name');
    await wRpcEng.managedStore.appendInjection(pidW, { id: 'inj-w', summary: 'TopSecretAlpha inj', body: 'Remember TopSecretAlpha rule', reason: 'TopSecretAlpha' });
    const muteRpc = await wRpcEng.endpoints.muteInjection({ projectId: pidW, injectionId: 'inj-w', muted: true });
    assert.equal(JSON.stringify(muteRpc).includes('TopSecretAlpha'), false, 'P1-7: muteInjection scrubs project name');
    const promRpc = await wRpcEng.endpoints.promoteInjectionToRule({ projectId: pidW, injectionId: 'inj-w', text: 'Promoted TopSecretAlpha rule' });
    assert.equal(JSON.stringify(promRpc).includes('TopSecretAlpha'), false, 'P1-7: promoteInjectionToRule scrubs project name');
    await wRpcEng.managedStore.appendHandoff(pidW, { id: 'ho-w', sessionId: 'sw', sessionTitle: 'TopSecretAlpha task', backfilled: true, synced: false, items: [{ section: 'stage', text: 'TopSecretAlpha step' }] });
    const syncRpc = await wRpcEng.endpoints.syncBackfill({ projectId: pidW, handoffId: 'ho-w' });
    assert.equal(JSON.stringify(syncRpc).includes('TopSecretAlpha'), false, 'P1-7: syncBackfill scrubs project name');

    // P2-4: Conflict containing private project name gets opaque conflictId; resolving with conflictId clears it cleanly; bogus conflict fails!
    const sW1 = wRpcEng.index.ensure('sw-1');
    sW1.projectId = pidW; sW1.live = true; sW1.changes = { top: ['src/TopSecretAlpha/core.js'] };
    const sW2 = wRpcEng.index.ensure('sw-2');
    sW2.projectId = pidW; sW2.live = true; sW2.changes = { top: ['src/TopSecretAlpha/core.js'] };
    const ovW1 = await wRpcEng.endpoints.getOverlayState({ projectId: pidW });
    assert.equal(ovW1.conflicts.length, 1);
    assert.ok(ovW1.conflicts[0].conflictId);
    assert.equal(ovW1.conflicts[0].file.includes('TopSecretAlpha'), false);
    const resConf = await wRpcEng.endpoints.resolveFileConflict({ projectId: pidW, conflictId: ovW1.conflicts[0].conflictId, action: 'ack' });
    assert.equal(resConf.ok, true);
    assert.equal(JSON.stringify(resConf).includes('TopSecretAlpha'), false);
    assert.equal((await wRpcEng.endpoints.getOverlayState({ projectId: pidW })).conflicts.length, 0, 'P2-4: opaque conflictId resolution hides conflict even when display path is scrubbed');
    await assert.rejects(() => wRpcEng.endpoints.resolveFileConflict({ projectId: pidW, conflictId: 'cf_nonexistent', action: 'ack' }), (e) => e.code === 'slate/invalid-params');
    sameEng.dispose();
    wRpcEng.dispose();
  });
});

test('round-5 regressions P1-1/P1-2/P1-4/P1-5/P2-2/P2-4: preload lock resilience + post-recovery cache & handoff, python/task checkKind preservation, self/cyclic tombstones, long conflict paths & diff-time supersede undo', async () => {
  await withTempDir(async (dir) => {
    const docsRoot = join(dir, 'storages', 'dsh-slate', 'v3', 'docs');
    const nowMs = 1700800000000;

    // P1-1 + P2-2: Preload recovery fails on pidA (meta.json locked/dir conflict), succeeds on healthy pidB;
    // then fault clears -> readProject(pidA) publishes full cache BEFORE clearing load failure -> SAME planner delivers handoff!
    const pidA = 'pa00001111222233';
    const pidB = 'pb00001111222233';
    const seed = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await seed.mutateDoc(pidA, (d) => {
      d.context.push({ id: 'ctx-a', text: 'Project A context baseline 64', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
      d.decision.push({ id: 'dec-a', text: 'Keep Slate store locked', source: 'user-quote', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'doc', expectedPassCount: 64 });
    await seed.mutateDoc(pidB, (d) => {
      d.context.push({ id: 'ctx-b', text: 'Healthy Project B', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context', expectedPassCount: 12 });

    const dirA = join(docsRoot, encodeURIComponent(pidA));
    writeFileSync(join(dirA, 'tx.pending.json'), JSON.stringify({
      version: 1,
      committed: true,
      files: {
        doc: {
          version: 1,
          spec: [],
          context: { items: [{ id: 'ctx-99', text: 'Recovered A', source: 'user', status: 'active', createdAt: 2, updatedAt: 2 }], expectedPassCount: 99 },
          decision: [{ id: 'dec-a', text: 'Keep Slate store locked', source: 'user-quote', status: 'active', createdAt: 1, updatedAt: 1 }],
          progress: [],
        },
        meta: { projectId: pidA, version: 1, managed: true, expectedPassCount: 99, updatedAt: 2 },
      },
    }));
    const metaDirBlock = join(dirA, 'meta.json');
    rmSync(metaDirBlock, { force: true });
    mkdirSync(metaDirBlock, { recursive: true });

    const preloadStore = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    const count = await preloadStore.preloadAll();
    assert.equal(count, 1, 'P1-1: healthy project B still loads even when project A fails');
    assert.equal(preloadStore.isManaged(pidB), true);
    assert.equal(preloadStore.hasLoadFailure(pidA), true);
    assert.equal(preloadStore.isManaged(pidA), false);

    // Also test stale/live lock timeout resilience in per-project preload (simulate locked meta.lock held? use lock file blocking -> skipped or recover readProject test).
    const retryIdx = createSessionIndex();
    retryIdx.ensure('s-retry-rec').projectId = pidA;
    const samePlanner = createHandoffPlanner({
      managedStore: preloadStore,
      index: retryIdx,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs,
    });
    assert.equal(samePlanner('s-retry-rec', { deriveMessages: () => [{ role: 'user', content: 'Go' }] }, []), null, 'skips during load failure without settling');

    // Clear fault & call readProject -> MUST publish cache AND clear hasLoadFailure -> SAME planner now succeeds!
    rmSync(metaDirBlock, { recursive: true, force: true });
    const recoveredA = await preloadStore.readProject(pidA);
    assert.equal(recoveredA.meta.expectedPassCount, 99);
    assert.equal(preloadStore.hasLoadFailure(pidA), false);
    assert.equal(preloadStore.isManaged(pidA), true, 'P1-1: readProject publishes cache before clearing failure flag');
    const handoffAfterRec = samePlanner('s-retry-rec', { deriveMessages: () => [{ role: 'user', content: 'Go' }] }, []);
    assert.ok(handoffAfterRec?.source?.purpose === 'handoff', 'P2-2: same planner delivers handoff once recovery completes');

    // P2-2: Crash recovery interleaved with concurrent writer lock (`Promise.all` writer + reader/recover).
    const pidConc = 'pc00001111222233';
    const cSeed = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await cSeed.mutateDoc(pidConc, (d) => {
      d.context.push({ id: 'c-init', text: 'Init', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context', expectedPassCount: 10 });
    writeFileSync(join(docsRoot, encodeURIComponent(pidConc), 'tx.pending.json'), JSON.stringify({
      version: 1,
      committed: true,
      files: {
        doc: { version: 1, spec: [], context: { items: [{ id: 'c-tx', text: 'From tx', source: 'user', status: 'active', createdAt: 2, updatedAt: 2 }], expectedPassCount: 25 }, decision: [], progress: [] },
        meta: { projectId: pidConc, version: 1, managed: true, expectedPassCount: 25, updatedAt: 2 },
      },
    }));
    const rStore = createManagedDocStore({ dshHome: dir, now: () => nowMs + 10 });
    const wStore = createManagedDocStore({ dshHome: dir, now: () => nowMs + 20 });
    const [, wRes] = await Promise.all([
      rStore.preloadAll(),
      wStore.mutateDoc(pidConc, (d) => {
        d.spec.push({ id: 'sp-conc-w', text: 'Concurrent spec after tx', source: 'user-quote', status: 'active', createdAt: 3, updatedAt: 3 });
      }, { targetPath: 'spec' }),
    ]);
    assert.ok(wRes.doc.spec.some((s) => s.id === 'sp-conc-w'), 'P2-2: concurrent write succeeds alongside tx recovery');
    const finalConc = await wStore.readProject(pidConc);
    assert.equal(finalConc.doc.spec.some((s) => s.id === 'sp-conc-w'), true);
    assert.equal(finalConc.doc.context[0].id, 'c-tx');

    // P1-4: Self-referential and cyclic migration tombstones reject writes instead of falling back to retired dir!
    const pidSelf = 'pself11112222333';
    await seed.mutateDoc(pidSelf, (d) => { d.context.push({ id: 'cs', text: 'Before self', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 }); });
    writeFileSync(join(docsRoot, `${encodeURIComponent(pidSelf)}.migrated.json`), JSON.stringify({ version: 1, migratedTo: pidSelf, at: nowMs }));
    await assert.rejects(
      () => preloadStore.mutateDoc(pidSelf, (d) => { d.context.push({ id: 'cs2', text: 'Illegal', source: 'user', status: 'active', createdAt: 2, updatedAt: 2 }); }),
      (e) => e?.code === 'slate/migration-tombstone-unreadable',
      'P1-4: self-referential tombstone blocks writes',
    );
    const pidCycA = 'pcyca11112222333';
    const pidCycB = 'pcycb11112222333';
    writeFileSync(join(docsRoot, `${encodeURIComponent(pidCycA)}.migrated.json`), JSON.stringify({ version: 1, migratedTo: pidCycB, at: nowMs }));
    writeFileSync(join(docsRoot, `${encodeURIComponent(pidCycB)}.migrated.json`), JSON.stringify({ version: 1, migratedTo: pidCycA, at: nowMs }));
    await assert.rejects(
      () => preloadStore.mutateDoc(pidCycA, () => {}),
      (e) => e?.code === 'slate/migration-tombstone-unreadable',
      'P1-4: cyclic tombstone blocks writes',
    );

    // P1-2 + P1-5: python -m tox / nox / coverage run -m pytest, nx test, turbo run test vs playwright install, AND pairer checkKind preservation!
    const repo = makeFakeRepo(join(dir, 'r5-repo'));
    const identity = createIdentityResolver({ now: () => nowMs });
    const { projectId: r5Pid } = await identity.resolveCwd(repo);
    const r5Store = createManagedDocStore({ dshHome: dir, now: () => nowMs });
    await r5Store.mutateDoc(r5Pid, (d) => {
      d.context.push({ id: 'c-r5', text: 'R5 ctx', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'context' });
    const r5Idx = createSessionIndex();
    const r5Rec = r5Idx.ensure('s-r5');
    r5Rec.projectId = r5Pid;
    r5Rec.cwd = repo;
    const r5Tools = {};
    mountWriteTools({ tools: { register(t) { r5Tools[t.name] = t; return () => {}; } } }, {
      managedStore: r5Store,
      userMessageCache: createUserMessageCache({ dshHome: dir, now: () => nowMs }),
      identity,
      index: r5Idx,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
      now: () => nowMs,
    });
    const r5Exec = { agent: { id: 's-r5', session: { id: 's-r5', cwd: repo } } };

    for (const testCmd of ['python -m tox', 'python -m nox', 'python -m coverage run -m pytest', 'nx test app', 'turbo run test']) {
      assert.equal(classifyCheckKind(testCmd), 'test', `classifyCheckKind(${testCmd}) === 'test'`);
      r5Rec.evidence = [
        { id: 'ev-88', command: 'npm test', status: 'passed', exitCode: 0, counts: { passed: 88, total: 88 }, at: nowMs - 1000 },
        { id: 'ev-nc', command: testCmd, status: 'passed', exitCode: 0, at: nowMs - 100 },
      ];
      const blocked = JSON.parse(await r5Tools.slate_record.execute({ text: `Complete after ${testCmd}`, completed: true }, r5Exec));
      assert.equal(blocked.blocked, true, `P1-2: ${testCmd} w/o counts stops borrowing 88`);

      const bfIdx = createSessionIndex();
      bfIdx.ensure('s-r5-cur').projectId = r5Pid;
      const bfPeer = bfIdx.ensure('s-r5-peer');
      bfPeer.projectId = r5Pid;
      bfPeer.evidence = [
        { id: 'ev-f', command: testCmd, status: 'failed', exitCode: 1, summary: `${testCmd} failed`, at: nowMs - 500 },
        { id: 'ev-pw', command: 'playwright install', status: 'passed', exitCode: 0, summary: 'browsers installed', at: nowMs - 100 },
      ];
      const bf = buildHandoffBrief({ sessionId: 's-r5-cur', managedStore: r5Store, index: bfIdx, nowMs });
      assert.equal(bf.text.includes(`${testCmd} failed`), true, `P1-5: ${testCmd} failure not replaced by playwright install`);
    }
    assert.notEqual(classifyCheckKind('playwright install'), 'test', 'P1-5: playwright install is not a test');

    const pairer = createShellPairer();
    pairer.onCall('s-pair', { callId: 'c-1', name: 'bash', arguments: JSON.stringify({ command: 'python -m tox -- -q' }) });
    const paired = pairer.onResult('s-pair', { message: { toolCallId: 'c-1', content: [{ type: 'text', text: 'ok\n[exit code: 0]' }] } });
    assert.equal(paired.checkKind, 'test', 'P1-2: shell pairer preserves checkKind');

    // P2-2: Different propose time vs approval time supersede undo!
    let tDiff = nowMs + 10000;
    const diffStore = createManagedDocStore({ dshHome: dir, now: () => (tDiff += 1000) });
    const pidDiff = 'pdiff111122223333';
    await diffStore.mutateDoc(pidDiff, (d) => {
      d.decision.push({ id: 'dec-orig', text: 'Orig dec', source: 'user-quote', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'decision' });
    await diffStore.setAutonomy(pidDiff, 'confirm');
    const propTime = tDiff;
    const diffPend = await diffStore.transactDocEdit(pidDiff, ({ doc, now: txNow }) => {
      doc.decision[0] = { ...doc.decision[0], status: 'superseded', supersededAt: txNow, updatedAt: txNow, supersededBy: 'dec-rep' };
      doc.decision.push({ id: 'dec-rep', text: 'Rep dec', source: 'user-quote', status: 'active', createdAt: txNow, updatedAt: txNow });
      return {
        ok: true,
        mode: 'pending',
        targetPath: 'decision',
        doc,
        editMeta: {
          op: 'supersede:decision',
          supersededEvent: { projectId: pidDiff, decisionId: 'dec-orig', oldSummary: 'Orig dec', replacementSummary: 'Rep dec' },
        },
      };
    });
    tDiff += 60000; // distinct later approval clock!
    const diffAppr = await diffStore.approvePendingEdit(pidDiff, diffPend.edit.id);
    assert.equal(diffAppr.ok, true);
    assert.ok(diffAppr.edit.approvedAt > propTime);
    const diffUndone = await diffStore.undoLastEdit(pidDiff, { editId: diffPend.edit.id });
    assert.equal(diffUndone.ok, true, 'P2-2: immediate undo succeeds when approve time > propose time');
    assert.equal((await diffStore.readProject(pidDiff)).doc.decision.find((d) => d.id === 'dec-orig')?.status, 'active');

    // P2-4: Two >160-char paths with identical prefix stay TWO separate conflicts; legacy ambiguous truncated display match fails!
    const prefix = 'src/' + 'deep_nested_dir/'.repeat(11);
    const pathA = `${prefix}alpha.js`;
    const pathB = `${prefix}beta.js`;
    assert.ok(prefix.length > 165);
    const confEng = createSlateEngine({ get: () => undefined }, { dshHome: dir, now: () => nowMs, setTimer: () => null });
    await confEng.managedStore.preloadAll();
    const pidConf = 'pf0f0111122223333';
    for (const sid of ['sc-1', 'sc-2']) {
      const r = confEng.index.ensure(sid);
      r.projectId = pidConf;
      r.live = true;
      r.changes = { top: [pathA, pathB] };
    }
    const ovConf = await confEng.endpoints.getOverlayState({ projectId: pidConf });
    assert.equal(ovConf.conflicts.length, 2, 'P2-4: long paths differing after 125 chars remain distinct conflicts');
    assert.notEqual(ovConf.conflicts[0].conflictId, ovConf.conflicts[1].conflictId);
    // Notice truncated display `.file` matches BOTH `pathA` and `pathB`, so legacy `file` lookup rejects ambiguity!
    await assert.rejects(
      () => confEng.endpoints.resolveFileConflict({ projectId: pidConf, file: ovConf.conflicts[0].file, action: 'ack' }),
      (e) => e?.code === 'slate/invalid-params' && /Ambiguous/i.test(e.message),
      'P2-4: refuses ambiguous legacy file match',
    );
    await confEng.endpoints.resolveFileConflict({ projectId: pidConf, conflictId: ovConf.conflicts[0].conflictId, action: 'ack' });
    assert.equal((await confEng.endpoints.getOverlayState({ projectId: pidConf })).conflicts.length, 1);
    confEng.dispose();

    // Round-6: Package-manager delegated playwright/cypress/nx/turbo classification consistency!
    for (const pmTest of [
      'pnpm playwright test',
      'yarn playwright test',
      'pnpm exec playwright test',
      'pnpm --filter web exec playwright test',
      'pnpm --filter web exec cypress run',
      'pnpm --filter web exec nx test app',
      'pnpm --filter web exec turbo run test',
      'npx playwright test',
      'pnpm --filter web playwright test --grep auth',
      'yarn cypress run',
      'pnpm cypress open',
      'pnpm nx test app',
      'yarn turbo run test',
    ]) {
      assert.equal(shellCheckTier(pmTest), 'A', `R7: shellCheckTier(${pmTest}) === 'A'`);
      assert.equal(classifyCheckKind(pmTest), 'test', `R6: classifyCheckKind(${pmTest}) === 'test'`);
      r5Rec.evidence = [
        { id: 'ev-88', command: 'npm test', status: 'passed', exitCode: 0, counts: { passed: 88, total: 88 }, at: nowMs - 1000 },
        { id: 'ev-pm', command: pmTest, status: 'passed', exitCode: 0, at: nowMs - 100 },
      ];
      const blockedPm = JSON.parse(await r5Tools.slate_record.execute({ text: `Complete ${pmTest}`, completed: true }, r5Exec));
      assert.equal(blockedPm.blocked, true, `R6: ${pmTest} without counts stops borrowing 88`);

      const bfIdx = createSessionIndex();
      bfIdx.ensure('s-r6-cur').projectId = r5Pid;
      const bfPeer = bfIdx.ensure('s-r6-peer');
      bfPeer.projectId = r5Pid;
      bfPeer.evidence = [
        { id: 'ev-f', command: pmTest, status: 'failed', exitCode: 1, summary: `${pmTest} failed`, at: nowMs - 500 },
        { id: 'ev-l', command: 'npm run lint', status: 'passed', exitCode: 0, summary: 'lint passed', at: nowMs - 100 },
      ];
      const bf = buildHandoffBrief({ sessionId: 's-r6-cur', managedStore: r5Store, index: bfIdx, nowMs });
      assert.equal(bf.text.includes(`${pmTest} failed`), true, `R6: ${pmTest} failure not masked by passing lint`);
    }
    for (const nonTest of [
      'pnpm playwright install',
      'pnpm --filter web exec playwright install',
      'pnpm --filter web exec cypress install',
      'yarn playwright install',
      'yarn cypress install',
    ]) {
      assert.equal(shellCheckTier(nonTest), '', `R7: shellCheckTier(${nonTest}) === ''`);
      assert.equal(classifyCheckKind(nonTest), '', `R6: ${nonTest} is not a test or check`);
    }

    // Round-1 live-test bug regressions:
    // (1) slate_record rejects lower claimed pass counts (with or without completed:true)
    const rBugEng = createSlateEngine({ dshHome: join(dir, 'r1-bugs'), now: () => nowMs });
    await rBugEng.managedStore.preloadAll();
    const rBugRepo = join(dir, 'r1-bug-repo');
    mkdirSync(rBugRepo, { recursive: true });
    const rBugId = (await rBugEng.identity.resolveCwd(rBugRepo, { sessionId: 's-r1-1' })).projectId;
    const rBugRec = rBugEng.index.ensure('s-r1-1');
    rBugRec.projectId = rBugId;
    rBugRec.cwd = rBugRepo;
    rBugRec.evidence = [
      { id: 'ev-r1-3', command: 'npm test', status: 'passed', exitCode: 0, counts: { passed: 3, total: 3 }, at: nowMs - 200 },
    ];
    rBugEng.userMessageCache.record('s-r1-1', {
      id: 'm-r1-spec',
      seq: 1,
      at: nowMs - 300,
      text: 'All calc outputs must stay integers with zero dependencies.',
    });
    const rBugExec = { agent: { session: { id: 's-r1-1', cwd: rBugRepo } } };
    const rBugTools = {};
    mountWriteTools(
      {
        emit: () => {},
        tools: {
          register(def) {
            rBugTools[def.name] = def;
            return () => {};
          },
        },
      },
      {
        managedStore: rBugEng.managedStore,
        userMessageCache: rBugEng.userMessageCache,
        identity: rBugEng.identity,
        index: rBugEng.index,
        getSettings: () => ({ ...DEFAULT_SETTINGS, autonomyLevel: 'auto' }),
        now: () => nowMs,
      },
    );
    const specRes = JSON.parse(await rBugTools.slate_propose.execute({
      section: 'spec',
      text: 'All calc outputs must stay integers with zero dependencies.',
      quote: 'All calc outputs must stay integers with zero dependencies.',
    }, rBugExec));
    assert.equal(specRes.status, 'applied');

    const baseProg = JSON.parse(await rBugTools.slate_record.execute({ text: 'Verified test suite', completed: true }, rBugExec));
    assert.equal(baseProg.status, 'applied');
    assert.equal(baseProg.expectedPassCount, 3);

    // 0.3.2: speculative test-count-regressed blocks removed; passing runs apply regardless of historical count comparisons,
    // while tests-failing still blocks completion.
    const lowerClaimNoComplete = JSON.parse(await rBugTools.slate_record.execute({ text: 'pass 1, fail 0 progress check' }, rBugExec));
    assert.equal(lowerClaimNoComplete.status, 'applied');

    const lowerClaimZh = JSON.parse(await rBugTools.slate_record.execute({ text: '通过 1、失败 0 的进展', completed: true }, rBugExec));
    assert.equal(lowerClaimZh.status, 'applied');

    const lowerZhSuffix = JSON.parse(await rBugTools.slate_record.execute({ text: '测试 1 通过，0 失败', completed: true }, rBugExec));
    assert.equal(lowerZhSuffix.status, 'applied');

    const lowerPeriod = JSON.parse(await rBugTools.slate_record.execute({ text: 'Tests passed: 1.', completed: true }, rBugExec));
    assert.equal(lowerPeriod.status, 'applied');

    const validAdjacent1 = JSON.parse(await rBugTools.slate_record.execute({ text: '3 passed 0 failed', completed: true }, rBugExec));
    assert.equal(validAdjacent1.status, 'applied');

    const validAdjacent2 = JSON.parse(await rBugTools.slate_record.execute({ text: 'pass 3 fail 0', completed: true }, rBugExec));
    assert.equal(validAdjacent2.status, 'applied');

    const ofRatioAllowed = JSON.parse(await rBugTools.slate_record.execute({ text: '1 of 3 tests passed', completed: true }, rBugExec));
    assert.equal(ofRatioAllowed.status, 'applied');

    const failingCommaBlocked = JSON.parse(await rBugTools.slate_record.execute({ text: '3 passing, 1 failing', completed: true }, rBugExec));
    assert.equal(failingCommaBlocked.blocked, true);
    assert.equal(failingCommaBlocked.reason, 'tests-failing');

    const crossFieldBlocked = JSON.parse(await rBugTools.slate_record.execute({ text: 'Build passed', evidence: '3 failed', completed: true }, rBugExec));
    assert.equal(crossFieldBlocked.blocked, true);
    assert.equal(crossFieldBlocked.reason, 'tests-failing');

    const outOfAllowed = JSON.parse(await rBugTools.slate_record.execute({ text: '1 out of 3 tests passed', completed: true }, rBugExec));
    assert.equal(outOfAllowed.status, 'applied');

    const multilineFailBlocked = JSON.parse(await rBugTools.slate_record.execute({ text: 'Build passed\n3 failed', completed: true }, rBugExec));
    assert.equal(multilineFailBlocked.blocked, true);
    assert.equal(multilineFailBlocked.reason, 'tests-failing');

    const singularFailureBlocked = JSON.parse(await rBugTools.slate_record.execute({ text: '3 passed, 1 failure', completed: true }, rBugExec));
    assert.equal(singularFailureBlocked.blocked, true);
    assert.equal(singularFailureBlocked.reason, 'tests-failing');

    // Astra Round-4 P1 regressions: Jest suite summary (`Test Suites: 1 passed\nTests: 3 passed`),
    // `1 个测试通过，2 个测试失败`, `1 of 3 tests have passed`, and `3/3 passed, fixed 1 failure`
    const jestPassAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Test Suites: 1 passed, 1 total\nTests: 3 passed, 3 total',
      completed: true,
    }, rBugExec));
    assert.equal(jestPassAllowed.status, 'applied');

    const fixedFailureAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: '3/3 passed, fixed 1 failure',
      completed: true,
    }, rBugExec));
    assert.equal(fixedFailureAllowed.status, 'applied');

    const zhUnitFailBlocked = JSON.parse(await rBugTools.slate_record.execute({
      text: '1 个测试通过，2 个测试失败',
      completed: true,
    }, rBugExec));
    assert.equal(zhUnitFailBlocked.blocked, true);
    assert.equal(zhUnitFailBlocked.reason, 'tests-failing');

    const havePassedAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: '1 of 3 tests have passed',
      completed: true,
    }, rBugExec));
    assert.equal(havePassedAllowed.status, 'applied');

    // Astra Round-5 P1 regressions: same-line suite+test summary, Vitest `Test Files  1 passed`, `1 个测试用例通过，2 个测试用例失败`
    const sameLineSuiteFail = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Test Suites: 1 passed, Tests: 1 passed, 2 failed',
      completed: true,
    }, rBugExec));
    assert.equal(sameLineSuiteFail.blocked, true);
    assert.equal(sameLineSuiteFail.reason, 'tests-failing');

    const vitestPassAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Test Files  1 passed (1)\nTests  3 passed (3)',
      completed: true,
    }, rBugExec));
    assert.equal(vitestPassAllowed.status, 'applied');

    const zhCaseFailBlocked = JSON.parse(await rBugTools.slate_record.execute({
      text: '1 个测试用例通过，2 个测试用例失败',
      completed: true,
    }, rBugExec));
    assert.equal(zhCaseFailBlocked.blocked, true);
    assert.equal(zhCaseFailBlocked.reason, 'tests-failing');

    // Astra Round-6 P1 regressions: indented Vitest header, pipe-separated summary, and `未通过`
    const indentedVitestPass = JSON.parse(await rBugTools.slate_record.execute({
      text: ' Test Files  1 passed (1)\n      Tests  3 passed (3)',
      completed: true,
    }, rBugExec));
    assert.equal(indentedVitestPass.status, 'applied');

    const pipeSuiteAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Test Suites: 1 passed | Tests: 1 passed, 3 total',
      completed: true,
    }, rBugExec));
    assert.equal(pipeSuiteAllowed.status, 'applied');

    const zhNotPassedBlocked = JSON.parse(await rBugTools.slate_record.execute({
      text: '3 项通过，1 项未通过',
      completed: true,
    }, rBugExec));
    assert.equal(zhNotPassedBlocked.blocked, true);
    assert.equal(zhNotPassedBlocked.reason, 'tests-failing');

    // Astra Round-7 P1 regression: `Test Suites: 1 failed, 3 passed, 4 total\nTests: 3 passed, 3 total` must still block on suite failure
    const suiteFailBlocked = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Test Suites: 1 failed, 3 passed, 4 total\nTests: 3 passed, 3 total',
      completed: true,
    }, rBugExec));
    assert.equal(suiteFailBlocked.blocked, true);
    assert.equal(suiteFailBlocked.reason, 'tests-failing');

    // Astra Round-8 P1 regressions: `测试通过数为 1，失败数为 2`, `1 test case passed, 2 test cases failed`, `Test Suites: 1 skipped, 2 passed, 3 total\nTests: 5 passed`
    const zhEqFailBlocked = JSON.parse(await rBugTools.slate_record.execute({
      text: '测试通过数为 1，失败数为 2',
      completed: true,
    }, rBugExec));
    assert.equal(zhEqFailBlocked.blocked, true);
    assert.equal(zhEqFailBlocked.reason, 'tests-failing');

    const testCasesBlocked = JSON.parse(await rBugTools.slate_record.execute({
      text: '1 test case passed, 2 test cases failed',
      completed: true,
    }, rBugExec));
    assert.equal(testCasesBlocked.blocked, true);
    assert.equal(testCasesBlocked.reason, 'tests-failing');

    const suitePassBeforeHigherTests = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Test Suites: 1 skipped, 2 passed, 3 total\nTests: 5 passed',
      completed: true,
    }, rBugExec));
    assert.equal(suitePassBeforeHigherTests.status, 'applied');

    // Completion claiming failures despite stale passing host run must also be blocked
    const failingClaim = JSON.parse(await rBugTools.slate_record.execute({ text: 'All done except 1 failed check', completed: true }, rBugExec));
    assert.equal(failingClaim.blocked, true);
    assert.equal(failingClaim.reason, 'tests-failing');

    // Astra Round-9 P1 regressions: multi-suite reports and Jest Snapshots summaries must not trigger false test-count-regressed
    const multiSuiteProg = JSON.parse(await rBugTools.slate_record.execute({
      text: 'trio-contract: 1/1 passed; full verify: 3/3 passed',
      completed: false,
    }, rBugExec));
    assert.equal(multiSuiteProg.status, 'applied');

    const multiSuiteComplete = JSON.parse(await rBugTools.slate_record.execute({
      text: 'trio-contract: 1/1 passed; full verify: 3/3 passed',
      completed: true,
    }, rBugExec));
    assert.equal(multiSuiteComplete.status, 'applied');

    const snapshotPassComplete = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Done',
      evidence: 'Test Suites: 2 passed, 2 total\nTests: 3 passed, 3 total\nSnapshots: 1 passed, 1 total',
      completed: true,
    }, rBugExec));
    assert.equal(snapshotPassComplete.status, 'applied');

    const snapshotFailBlocked = JSON.parse(await rBugTools.slate_record.execute({
      text: 'Done',
      evidence: 'Snapshots: 1 failed, 1 total\nTests: 3 passed, 3 total',
      completed: true,
    }, rBugExec));
    assert.equal(snapshotFailBlocked.blocked, true);
    assert.equal(snapshotFailBlocked.reason, 'tests-failing');

    const subsetOnlyAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: 'trio-contract: 1/1 passed',
      completed: true,
    }, rBugExec));
    assert.equal(subsetOnlyAllowed.status, 'applied');

    const historicalSubsetAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: '上次 npm run verify 3 passed，本次 npm run verify 2 passed, 1 skipped',
      completed: true,
    }, rBugExec));
    assert.equal(historicalSubsetAllowed.status, 'applied');

    const previouslySubsetAllowed = JSON.parse(await rBugTools.slate_record.execute({
      text: '3 passed previously; current verify 1 passed',
      completed: true,
    }, rBugExec));
    assert.equal(previouslySubsetAllowed.status, 'applied');

    // Non-count descriptive progress or matching 3/3 claim still succeeds
    const validProg = JSON.parse(await rBugTools.slate_record.execute({ text: 'Completed refactor after v0.3.0 check (3/3 passed)' }, rBugExec));
    assert.equal(validProg.status, 'applied');

    // (2) buildHandoffBrief includes saved SPEC even when doc.progress already exists
    const rBugNext = rBugEng.index.ensure('s-r1-2');
    rBugNext.projectId = rBugId;
    rBugNext.cwd = rBugRepo;
    const handoffWithSpecAndProg = buildHandoffBrief({
      sessionId: 's-r1-2',
      managedStore: rBugEng.managedStore,
      identity: rBugEng.identity,
      index: rBugEng.index,
      nowMs: nowMs + 1000,
    });
    assert.ok(handoffWithSpecAndProg);
    assert.equal(handoffWithSpecAndProg.text.includes('doc.progress'), true, 'handoff preserves latest progress');
    assert.equal(handoffWithSpecAndProg.text.includes('doc.spec'), true, 'handoff preserves active SPEC');
    assert.equal(handoffWithSpecAndProg.text.includes('stay integers'), true, 'handoff contains saved SPEC content');

    // (3) decision supersede summary shows old -> new transition
    rBugEng.userMessageCache.record('s-r1-1', {
      id: 'm-r1-dec1',
      seq: 2,
      at: nowMs - 100,
      text: 'Keep retry window 7 days then switch to 14 days',
    });
    const d1 = JSON.parse(await rBugTools.slate_propose.execute({
      section: 'decision',
      text: 'Retention 7 days',
      quote: 'Keep retry window 7 days then switch to 14 days',
    }, rBugExec));
    assert.equal(d1.status, 'applied');
    const d2 = JSON.parse(await rBugTools.slate_propose.execute({
      section: 'decision',
      action: 'supersede',
      id: d1.itemId,
      text: 'Retention 7 days',
      replacementSummary: 'Retention 14 days',
      quote: 'Keep retry window 7 days then switch to 14 days',
    }, rBugExec));
    assert.equal(d2.status, 'applied');
    const rBugOv = await rBugEng.endpoints.getOverlayState({ projectId: rBugId });
    const supEdit = rBugOv.edits.find((e) => e.id === d2.editId);
    assert.ok(supEdit?.summary.includes('7 days → Retention 14 days'), `expected transition summary, got: ${supEdit?.summary}`);

    // Round-2 R2-4 regression: re-superseding an already-superseded decision must be blocked without adding duplicate replacement or emitting event
    const activeDec = (await rBugEng.managedStore.readProject(rBugId)).doc.decision.find((d) => d.status === 'active');
    assert.ok(activeDec?.id);
    const reSup = JSON.parse(await rBugTools.slate_propose.execute({
      section: 'decision',
      action: 'supersede',
      id: d1.itemId,
      text: 'Retention 7 days',
      replacementSummary: 'Retention 30 days',
      quote: 'Keep retry window 7 days then switch to 14 days',
    }, rBugExec));
    assert.equal(reSup.ok, false);
    assert.equal(reSup.blocked, true);
    assert.equal(reSup.reason, 'already-superseded');
    assert.ok(reSup.message.includes(activeDec.id), `expected active decision hint, got: ${reSup.message}`);
    const afterReSupDoc = (await rBugEng.managedStore.readProject(rBugId)).doc.decision;
    assert.equal(afterReSupDoc.filter((d) => d.status === 'active').length, 1);
    assert.equal(afterReSupDoc.some((d) => d.text === 'Retention 30 days'), false);

    // Round-2 R2-2 regression: missing host passing evidence and claimed failing checks still block in a fresh session
    rBugEng.index.ensure('s-r2-fresh').projectId = rBugId;
    rBugEng.index.ensure('s-r2-fresh').cwd = rBugRepo;
    rBugEng.index.ensure('s-r2-fresh').evidence = [];
    const rBugFreshExec = { agent: { session: { id: 's-r2-fresh', cwd: rBugRepo } } };
    const freshMissingEv = JSON.parse(await rBugTools.slate_record.execute({
      text: 'pass 1, fail 0 进展检查',
      completed: true,
    }, rBugFreshExec));
    assert.equal(freshMissingEv.ok, false);
    assert.equal(freshMissingEv.blocked, true);
    assert.equal(freshMissingEv.reason, 'missing-passing-evidence');

    const freshFailing = JSON.parse(await rBugTools.slate_record.execute({
      text: '3 passed, 1 failed',
      completed: true,
    }, rBugFreshExec));
    assert.equal(freshFailing.ok, false);
    assert.equal(freshFailing.blocked, true);
    assert.equal(freshFailing.reason, 'tests-failing');

    // (4) addManualRule + deleteRule via store and RPC
    const addedR = await rBugEng.endpoints.addManualRule({ projectId: rBugId, text: 'Temporary rule to delete' });
    assert.equal(addedR.ok, true);
    const addedRule = addedR.rules.find((r) => r.text === 'Temporary rule to delete');
    assert.ok(addedRule?.id);
    const delR = await rBugEng.endpoints.deleteRule({ projectId: rBugId, ruleId: addedRule.id });
    assert.equal(delR.ok, true);
    assert.equal(delR.rules.some((r) => r.id === addedRule.id), false);
    const delMissing = await rBugEng.endpoints.deleteRule({ projectId: rBugId, ruleId: addedRule.id });
    assert.equal(delMissing.ok, false);
    assert.equal(delMissing.reason, 'rule-not-found');
    rBugEng.dispose();
  });
});
