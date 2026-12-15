import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createSlateEngine } from '../index.js';
import { createManagedDocStore } from '../src/docs/managed-store.js';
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
    await propose.execute({
      section: 'decision',
      action: 'supersede',
      id: 'dec-legacy-json',
      text: 'Superseded JSON choice',
      replacementSummary: 'Use PostgreSQL primary store',
      keywords: ['json', 'postgres'],
    }, exec);
    await new Promise((r) => setImmediate(r));
    assert.equal(emitted.some((e) => e.name === 'slate/decision-superseded' && e.payload.version === 1), true);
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
