import { createHash } from 'node:crypto';
import { registerRpc, createEngineEndpoints, MOUNTED_PROJECT_TTL_MS, MOUNTED_PROJECTS_MAX } from './src/rpc.js';
import { effectiveRemind, resolveSettings } from './src/settings.js';
import { createSlateStore, resolveStorageRoot } from './src/store.js';
import { createColdLog } from './src/coldlog.js';
import { createIdentityResolver, UNASSIGNED_ID } from './src/identity.js';
import { interopCapabilities, mem0ProjectOf, mem0RecallCapabilities, normalizeFoldLandedFull, readRelay, strataLines } from './src/interop.js';
import { hostVersion } from './src/host-version.js';
import { createPresence, createReconciler, createScheduler } from './src/reconcile.js';
import { redactBlock, redactSecrets, stripHostTempPaths } from './src/redact.js';
import { buildSnapshotBody, createSnapshotHub, titleOf } from './src/snapshot.js';
import { createRootResolver } from './src/files.js';
import { detectProjectMode, effectiveProjectMode } from './src/project-mode.js';
import { createRulesStore } from './src/rules/store.js';
import { createRuleCompiler } from './src/rules/compiler.js';
import { createLearnStore } from './src/learn/store.js';
import { createLearnRunner } from './src/learn/runner.js';
import { createReminderEngine } from './src/remind/engine.js';
import { createDeliverer, mountReminderHooks } from './src/remind/deliver.js';
import { buildNotice } from './src/remind/text.js';
import { createRemindStore } from './src/remind/store.js';
import { effectiveState } from './src/state-machine.js';
import { createOutputRing, createSessionIndex, createTracker } from './src/tracker.js';
import { dshDefaultWorkspaces } from './src/vendor/project-scope.js';
import { archivedSessionIds, listWorkspaces, workspacePathOf } from './src/discovery.js';
import * as dispatch from './src/dispatch.js';
import { checklistSnapshot, checklistTextHash, createChecklistService, itemOrdinal } from './src/checklist.js';
import { createChecklistEndpoints } from './src/checklist-rpc.js';
import { createUserMessageCache } from './src/docs/user-messages.js';
import { createManagedDocStore } from './src/docs/managed-store.js';
import { mountWriteTools } from './src/docs/write-tools.js';
import { createExternalEditNoticePlanner, createHandoffPlanner, createRelayHandoffStager, createRuleNoticePlanner, detectParallelFileConflicts, isConflictDismissed } from './src/handoff/brief.js';
import { parseTestCounts } from './src/evidence.js';
import { extractProjectRulesFromText, looksLikeRuleCorrection } from './src/learn/project-rules.js';
import { createSlateContext, SLATE_CONTEXT_SERVICE } from './src/slate-context.js';

// The settings page's Config. Loaded apart so a schemastery failure leaves the
// plugin working with built-in defaults (same pattern as DSH-Strata gate.js).
let SlateConfig;
try {
  SlateConfig = (await import('./lib/config.js')).Config;
} catch {}

export const name = 'dsh-slate';
/** No hard dependency on any service (SPEC §1.5 / §2.3). */
export const inject = [];

/**
 * Assemble the collection engine (SPEC §2.1) on a context that has `connection`.
 * Host services are always looked up lazily (`ctx.get?.(name)`): most of them become
 * ready seconds after the plugin starts (§2.3).
 *
 * @param {object} ctx
 * @param {{ getSettings: () => ReturnType<typeof resolveSettings>, store?: ReturnType<typeof createSlateStore>, remindStore?: ReturnType<typeof createRemindStore>, dshHome?: string, now?: () => number, coldlog?: object, git?: Function, branchOf?: Function, listSessions?: Function, env?: object, defer?: Function, setTimer?: Function }} options
 */
export function createSlateEngine(ctx, options = {}) {
  const now = options.now || Date.now;
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => resolveSettings(null);
  const rawStore = options.store || createSlateStore({ dshHome: options.dshHome });
  const persistedProjectNames = new Map();
  const rememberPersistedName = (pid, st) => {
    if (!pid) return;
    const trimmed = typeof st?.name === 'string' ? st.name.trim() : '';
    if (trimmed) persistedProjectNames.set(pid, trimmed);
    else persistedProjectNames.delete(pid);
  };
  const store = rawStore ? {
    ...rawStore,
    async readProject(pid) {
      const st = await rawStore.readProject(pid);
      rememberPersistedName(pid, st);
      return st;
    },
    ...(typeof rawStore.writeProject === 'function' ? {
      async writeProject(pid, st, ...rest) {
        const res = await rawStore.writeProject(pid, st, ...rest);
        rememberPersistedName(pid, st);
        return res;
      },
    } : {}),
  } : rawStore;
  const index = createSessionIndex();
  const outputs = createOutputRing();
  const coldlog = options.coldlog || createColdLog();
  const projects = new Map();
  const presence = createPresence({ now });
  /** M5: projects a sidebar is mounted in (resolveProject), listed even with 0 sessions. */
  const mountedProjects = new Map();
  const get = (n) => {
    try {
      return ctx.get?.(n);
    } catch {
      return undefined;
    }
  };
  const identity = createIdentityResolver({
    store,
    now,
    git: options.git,
    defaultWorkspaces: () => dshDefaultWorkspaces(get('workspaceRegistry')),
    mem0ProjectOf: (target) => mem0ProjectOf(ctx, target),
  });
  const storageRoot = resolveStorageRoot(options.dshHome);
  const userMessageCache = options.userMessageCache || createUserMessageCache({ root: storageRoot, coldlog, now });
  const managedStore = options.managedStore || createManagedDocStore({ root: storageRoot, now });
  let disposed = false;
  let preloaded = Boolean(options.managedStore);
  let preloadPromise = Promise.resolve();
  const slateContext = createSlateContext({
    managedStore,
    identity,
    index,
    isAvailable: () => !disposed && (preloaded || Boolean(managedStore.isPreloaded?.())),
    now,
  });
  let eventAt = 0;
  // §2.13 rule 3: when the user last acted in a live session (0 = not since this Host started).
  let userActedAt = 0;
  let hub = null;

  // ---- M9: progress checklist (SPEC §2.12) ----
  const checklists = options.checklists || createChecklistService();
  /** projectId → cwd of a blank draft the sidebar is mounted in (resolveProject). */
  const mountedCwds = new Map();
  let lineage = [];
  const CHECKLIST_ROOTS_MAX = 4;
  const DISPATCH_UNKNOWN_CHILD_MS = 10 * 60 * 1000;

  /** cwds of a project's sessions, newest first (one pass over the index). */
  function cwdsByProject(recs) {
    const out = new Map();
    const sorted = recs.filter((r) => !r.hidden && r.projectId && (r.cwd || r.workspacePath)).sort((a, b) => index.activityOf(b) - index.activityOf(a));
    for (const r of sorted) {
      const list = out.get(r.projectId) || [];
      if (list.length < 8) list.push(r.cwd || r.workspacePath);
      out.set(r.projectId, list);
    }
    return out;
  }

  /** Main worktree root(s) first, then the worktrees of the newest sessions (§2.12.1 #3). */
  function checklistRoots(projectId, grouped = null) {
    const cwds = [...((grouped || cwdsByProject([...index.values()])).get(projectId) || [])];
    if (mountedCwds.has(projectId)) cwds.unshift(mountedCwds.get(projectId));
    const mains = [];
    const trees = [];
    for (const cwd of cwds) {
      const r = identity.rootsOf(cwd);
      if (!r) continue;
      if (!mains.includes(r.main)) mains.push(r.main);
      if (!trees.includes(r.worktree)) trees.push(r.worktree);
    }
    return [...new Set([...mains, ...trees])].slice(0, CHECKLIST_ROOTS_MAX);
  }

  // ---- 0.2.x: project mode, declarative rules layer, and optional rule learning ----
  const rulesStore = options.rulesStore || createRulesStore({ dshHome: options.dshHome, now });
  const ruleCompiler = options.ruleCompiler || createRuleCompiler({
    store: rulesStore,
    disableLearned: () => Boolean(getSettings()?.learnDisableApplied),
  });
  const learnStore = options.learnStore || createLearnStore({ dshHome: options.dshHome, now });
  /** projectId -> 'code' | 'general' (0-token local manifest detection). */
  const detectedModes = new Map();
  /** projectId -> 'auto' | 'code' | 'general' (persisted user override). */
  const manualModes = new Map();

  const workspaceCwdsByProject = new Map();
  async function refreshHostWorkspaces() {
    const workspaces = listWorkspaces(ctx);
    const out = [];
    for (const ws of workspaces) {
      const wsPath = workspacePathOf(ws);
      if (!wsPath) continue;
      try {
        const id = await identity.resolveCwd(wsPath);
        if (!id || id.projectId === UNASSIGNED_ID) continue;
        if (!projects.has(id.projectId)) {
          projects.set(id.projectId, { name: id.name, kind: id.kind, mode: 'auto', goal: null, revision: 0 });
        }
        let set = workspaceCwdsByProject.get(id.projectId);
        if (!set) workspaceCwdsByProject.set(id.projectId, (set = new Set()));
        set.add(wsPath);
        out.push({ projectId: id.projectId, cwd: wsPath, name: id.name, kind: id.kind });
      } catch {
        // Fail open per workspace.
      }
    }
    return out;
  }

  function projectRootsOf(projectId, grouped = null) {
    const roots = checklistRoots(projectId, grouped);
    if (roots.length > 0) return roots;
    const cwds = [...((grouped || cwdsByProject([...index.values()])).get(projectId) || [])];
    if (mountedCwds.has(projectId)) cwds.unshift(mountedCwds.get(projectId));
    if (workspaceCwdsByProject.has(projectId)) cwds.push(...workspaceCwdsByProject.get(projectId));
    return [...new Set(cwds.filter(Boolean))].slice(0, CHECKLIST_ROOTS_MAX);
  }

  function detectedModeOf(projectId) {
    if (!projectId || projectId === UNASSIGNED_ID) return 'general';
    return detectedModes.has(projectId) ? detectedModes.get(projectId) : 'code';
  }

  function manualModeOf(projectId) {
    if (!projectId || projectId === UNASSIGNED_ID) return 'auto';
    const m = manualModes.has(projectId) ? manualModes.get(projectId) : projects.get(projectId)?.mode;
    return m === 'code' || m === 'general' ? m : 'auto';
  }

  function effectiveModeOf(projectId) {
    if (!projectId || projectId === UNASSIGNED_ID) return 'general';
    const ruleMode = ruleCompiler.queryFor(projectId)?.projectMode?.() || null;
    return effectiveProjectMode(manualModeOf(projectId), detectedModeOf(projectId), ruleMode);
  }

  async function refreshProjectModeAndRules(projectId, grouped = null) {
    if (!projectId || projectId === UNASSIGNED_ID || !/^p[0-9a-f]{16}$/.test(projectId)) return;
    const roots = projectRootsOf(projectId, grouped);
    if (roots.length > 0) {
      try {
        detectedModes.set(projectId, await detectProjectMode(roots));
      } catch {
        // Keep previous detected mode.
      }
    }
    const mode = manualModeOf(projectId);
    const meta = projects.get(projectId);
    if (meta && meta.mode !== mode) meta.mode = mode;
    try {
      await ruleCompiler.compile(projectId, roots);
    } catch {
      // Rule compilation degrades cleanly to empty/builtin query.
    }
  }

  async function recompileRules(projectId) {
    if (projectId && /^p[0-9a-f]{16}$/.test(projectId)) {
      await ruleCompiler.compile(projectId, projectRootsOf(projectId));
      return;
    }
    const pids = new Set([...projects.keys()]);
    for (const rec of index.values()) {
      if (rec.projectId && /^p[0-9a-f]{16}$/.test(rec.projectId)) pids.add(rec.projectId);
    }
    for (const pid of pids) {
      if (/^p[0-9a-f]{16}$/.test(pid)) {
        await ruleCompiler.compile(pid, projectRootsOf(pid));
      }
    }
  }

  async function refreshChecklist(projectId, grouped = null) {
    if (!projectId || projectId === UNASSIGNED_ID) return false;
    const roots = checklistRoots(projectId, grouped);
    if (!roots.length) return false;
    const meta = projects.get(projectId) || {};
    const changed = await checklists.refresh(projectId, { roots, manual: meta.checklist || null });
    if (changed) hub?.markDirty();
    return changed;
  }

  // lineage.json changes only on a Slate dispatch: our own appends reload it at once;
  // another process's appear within LINEAGE_RELOAD_MS (it only drives the "已派发" tag).
  const LINEAGE_RELOAD_MS = 60 * 1000;
  let lineageAt = 0;
  async function reloadLineage() {
    lineageAt = now();
    try {
      lineage = await remindStore.readLineage();
    } catch {
      lineage = [];
    }
  }

  /** "已派发" (§2.12.4): a lineage record for the item whose child has not finished. */
  function isDispatched(projectId, result, item) {
    if (!lineage.length || !result?.file) return false;
    const hash = checklistTextHash(item.text);
    const ordinal = itemOrdinal(result.items, item.index);
    const t = now();
    return lineage.some((e) => {
      const c = e.kind === 'checklist' ? e.checklist : null;
      if (!c || c.projectId !== projectId || c.textHash !== hash || c.ordinal !== ordinal) return false;
      if (String(c.file || '').toLowerCase() !== result.file.toLowerCase()) return false;
      const child = index.get(e.child);
      const at = typeof e.at === 'number' ? e.at : Date.parse(e.at || 0);
      if (!child) return Number.isFinite(at) && t - at < DISPATCH_UNKNOWN_CHILD_MS;
      const state = effectiveState(child, t, getSettings().recentDoneHours, reminders.stateAckOf(child));
      return state !== 'done' && state !== 'idle';
    });
  }

  /** §2.11.1 清单对账: the checklist file M9 recognised for a project, or null. */
  function checklistFileOf(projectId) {
    const r = checklists.get(projectId);
    return r && r.status === 'ok' && typeof r.file === 'string' ? r.file : null;
  }

  function checklistFor(projectId) {
    const meta = projects.get(projectId) || {};
    return checklistSnapshot(checklists.get(projectId), {
      hintsOff: meta.hintsOff,
      hintsShown: meta.hintsShown,
      dispatched: (item) => isDispatched(projectId, checklists.get(projectId), item),
    });
  }

  // A file tool edit or a `workspace/changes` turn may touch the checklist: re-check that
  // project soon (stat only when nothing changed). No fs.watch (§2.12.2).
  const checklistTimers = new Map();
  function scheduleChecklist(projectId) {
    if (!projectId || projectId === UNASSIGNED_ID || checklistTimers.has(projectId)) return;
    const timer = setTimeout(() => {
      checklistTimers.delete(projectId);
      refreshChecklist(projectId).catch(() => {});
    }, 400);
    timer.unref?.();
    checklistTimers.set(projectId, timer);
  }

  // Reminder engine (§2.11). Hooks mount with the engine (`mountHooks`); until they do, or
  // when they cannot, reminders read as "off" (P21 fallback).
  const deliverer = createDeliverer(ctx, options.setTimer ? { setTimer: options.setTimer } : {});
  const remindStore = options.remindStore || createRemindStore({ dshHome: options.dshHome, now });
  let hooksMounted = false;
  const getRemind = () => {
    const r = effectiveRemind(getSettings(), { env: options.env, strataLines: Boolean(strataLines(ctx)) });
    if (hooksMounted) return r;
    return { ...r, enabled: false, level: 'off', custom: false, types: Object.fromEntries(Object.keys(r.types).map((k) => [k, false])) };
  };
  const reminders = createReminderEngine({
    index,
    getRemind,
    getSettings,
    deliverer,
    store: remindStore,
    roots: createRootResolver({ now }),
    titleOf,
    // M9: the project's recognised checklist file (project-relative), for 清单对账.
    checklistFileOf: (pid) => checklistFileOf(pid),
    projectModeOf: (pid) => effectiveModeOf(pid),
    rulesFor: (pid) => ruleCompiler.queryFor(pid),
    relay: { read: (session) => readRelay(ctx, session) },
    dispatch,
    dispatchCtx: ctx,
    isArchived: (sid) => archivedSessionIds(ctx).has(sid),
    now,
    defer: options.defer,
    onChange: () => hub?.markDirty(),
  });

  const learnRunner = createLearnRunner({
    ctx,
    learnStore,
    rulesStore,
    ruleCompiler,
    index,
    projects,
    reminders,
    coldlog,
    getSettings,
    projectRootsOf,
    projectModeOf: effectiveModeOf,
    detectedModeOf,
    llmServices: options.llmServices,
    now,
    onChange: () => hub?.markDirty(),
  });

  const inFlightFolds = new Set();
  const seenFoldIds = new Set();
  const seenRuleTextHashes = new Set();
  const FOLD_DECISION_CUE_RE = /(?:决定(?:使用|采用|改用)|已确定|确认(?:采用|使用|改用)|decided\s+to\s+(?:use|switch|adopt)|confirmed\s+(?:using|switching|to))/i;
  const relayStager = createRelayHandoffStager({
    ctx,
    managedStore,
    identity,
    index,
    projects,
    now,
    onPrepared: () => hub?.markDirty(),
  });

  function resolveSessionKnownProjectId(sessionId, rec = null) {
    const record = rec || (sessionId ? index.get(sessionId) : null);
    let pid = record?.projectId && record.projectId !== UNASSIGNED_ID ? record.projectId : '';
    if ((!pid || pid === UNASSIGNED_ID) && identity?.peekIdentity) {
      const liveSession = get('sessions')?.get?.(sessionId);
      const peeked = identity.peekIdentity({ session: liveSession, sessionId, cwd: record?.cwd || liveSession?.cwd || '' });
      if (peeked?.projectId && peeked.projectId !== UNASSIGNED_ID) pid = peeked.projectId;
    }
    return pid && pid !== UNASSIGNED_ID ? pid : '';
  }

  function resolveSessionManagedProjectId(sessionId, rec = null) {
    const pid = resolveSessionKnownProjectId(sessionId, rec);
    return pid && managedStore.isManaged(pid) ? pid : '';
  }

  async function handleFoldLandedM3(payload) {
    try {
      tracker.handleFoldLanded(payload);
    } catch {
      // Tracker stays fail-open.
    }
    let foldKey = '';
    try {
      const norm = normalizeFoldLandedFull(payload, now());
      if (!norm) return { ok: false, reason: 'invalid-payload' };
      foldKey = `${norm.sessionId}:${norm.foldId}`;
      // P2-11: Distinguish in-flight from completed folds so failed/premature deliveries can retry.
      if (inFlightFolds.has(foldKey) || seenFoldIds.has(foldKey)) {
        return { ok: true, deduped: true };
      }
      inFlightFolds.add(foldKey);

      const pid = resolveSessionKnownProjectId(norm.sessionId);
      if (!pid) {
        return { ok: true, skipped: 'unmanaged-or-unknown-session', auto: norm.auto };
      }
      const wasManaged = managedStore.isManaged(pid);

      let hadFailure = false;
      let failureReason = '';
      const foldPersistRes = await managedStore.recordStrataFold(pid, norm);
      if (!foldPersistRes || foldPersistRes.ok === false) {
        hadFailure = true;
        failureReason = foldPersistRes?.reason || 'fold-save-failed';
      } else {
        hub?.markDirty();
      }
      if (wasManaged && norm.archiveRef) {
        const attachRes = await managedStore.attachArchiveRef(pid, {
          foldId: norm.foldId,
          sessionId: norm.sessionId,
          topic: norm.topic,
          archiveRef: norm.archiveRef,
          auto: norm.auto,
          createdAt: norm.createdAt,
        });
        if (!attachRes || attachRes.ok === false) {
          hadFailure = true;
          failureReason ||= attachRes?.reason || 'attach-failed';
        } else {
          hub?.markDirty();
        }
      }
      // Hard guard (P2-10): non-manual folds NEVER trigger LLM calls or speculative writes.
      if (!wasManaged || norm.auto !== false) {
        if (hadFailure) {
          return { ok: false, reason: failureReason, auto: true, archiveRef: norm.archiveRef || null };
        }
        seenFoldIds.add(foldKey);
        while (seenFoldIds.size > 500) seenFoldIds.delete(seenFoldIds.keys().next().value);
        return { ok: true, auto: true, archiveRef: norm.archiveRef || null };
      }

      const isFoldWriteOk = (res) => Boolean(res && (res.ok !== false || res.deduped === true || res.reason === 'duplicate'));
      const settings = getSettings();
      const snap = managedStore.getSnapshot(pid);
      if (settings?.learnEnabled === true && norm.summary && looksLikeRuleCorrection(norm.summary)) {
        const learnRes = await extractProjectRulesFromText({
          ctx,
          settings,
          projectId: pid,
          text: norm.summary,
          existingRules: snap?.rules || [],
          source: 'fold-learned',
          managedStore,
          seenHashes: seenRuleTextHashes,
          now,
        });
        if (!learnRes || (learnRes.ok === false && !learnRes.skipped && learnRes.reason !== 'duplicate')) {
          hadFailure = true;
          failureReason ||= learnRes?.reason || 'learn-failed';
        }
      }

      // P2-13: Manual fold (auto === false) records confirmed test counts and explicit decisions
      // through the standard managedStore transaction pipeline obeying autonomy rules.
      if (norm.summary) {
        const autonomy = managedStore.getAutonomy(pid, settings?.autonomyLevel || 'default');
        const foldHash = createHash('sha256').update(`${norm.sessionId}:${norm.foldId}`).digest('hex').slice(0, 10);
        const safeFoldSlug = norm.foldId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 20);
        const counts = parseTestCounts(norm.summary);
        if (counts && counts.passed > 0 && counts.passed >= counts.total) {
          const itemId = `prog_fold_chk_${foldHash}_${safeFoldSlug}`;
          const passText = `${counts.passed}/${counts.total} passing checks (${norm.topic || 'manual fold'})`;
          const prevEpc = managedStore.getExpectedPassCount?.(pid);
          const nextEpc = prevEpc === null || counts.passed >= prevEpc ? counts.passed : prevEpc;
          const chkRes = await managedStore.transactDocEdit(pid, ({ doc, now: t }) => {
            if (doc.progress.some((it) => it && it.id === itemId)) return { ok: false, reason: 'duplicate' };
            doc.progress.push({
              id: itemId,
              text: passText,
              source: 'fold-evidence',
              status: 'active',
              sessionId: norm.sessionId,
              ...(norm.archiveRef ? { archiveRef: norm.archiveRef, foldId: norm.foldId } : {}),
              createdAt: t,
              updatedAt: t,
            });
            return {
              ok: true,
              mode: autonomy === 'auto' ? 'applied' : 'pending',
              targetPath: 'progress',
              doc,
              editMeta: {
                op: 'add:progress',
                source: 'fold-evidence',
                summary: passText,
                sessionId: norm.sessionId,
                expectedPassCount: nextEpc,
                observedPassed: counts.passed,
                hasPassingEvidence: true,
              },
            };
          });
          if (!isFoldWriteOk(chkRes)) {
            hadFailure = true;
            failureReason ||= chkRes?.reason || 'progress-write-failed';
          }
        }
        if (FOLD_DECISION_CUE_RE.test(norm.summary)) {
          const decId = `dec_fold_${foldHash}_${safeFoldSlug}`;
          const decText = norm.summary.slice(0, 240);
          const decRes = await managedStore.transactDocEdit(pid, ({ doc, now: t }) => {
            if (doc.decision.some((it) => it && it.id === decId)) return { ok: false, reason: 'duplicate' };
            doc.decision.push({
              id: decId,
              text: decText,
              source: 'fold-manual',
              status: 'active',
              sessionId: norm.sessionId,
              createdAt: t,
              updatedAt: t,
            });
            return {
              ok: true,
              mode: 'pending',
              targetPath: 'decision',
              doc,
              editMeta: {
                op: 'add:decision',
                source: 'fold-manual',
                summary: decText,
                sessionId: norm.sessionId,
              },
            };
          });
          if (!isFoldWriteOk(decRes)) {
            hadFailure = true;
            failureReason ||= decRes?.reason || 'decision-write-failed';
          }
        }
        hub?.markDirty();
      }

      if (hadFailure) {
        return { ok: false, reason: failureReason || 'fold-write-failed', auto: false, archiveRef: norm.archiveRef || null };
      }
      seenFoldIds.add(foldKey);
      while (seenFoldIds.size > 500) seenFoldIds.delete(seenFoldIds.keys().next().value);
      return { ok: true, auto: false, archiveRef: norm.archiveRef || null };
    } catch {
      return { ok: false, reason: 'error' };
    } finally {
      if (foldKey) inFlightFolds.delete(foldKey);
    }
  }

  const tracker = createTracker(ctx, {
    index,
    outputs,
    now,
    onEvent: (rec, event) => {
      reminders.onEvent(rec, event);
      if (event?.type === 'turn/end' && rec?.id) {
        const pid = resolveSessionManagedProjectId(rec.id, rec);
        if (pid) {
          const liveSession = get('sessions')?.get?.(rec.id) || { id: rec.id, cwd: rec.cwd };
          relayStager(liveSession).catch(() => {});
        }
      }
    },
    onTurnDiff: (rec, paths) => reminders.onTurnDiff(rec, paths),
    onUserMessage: (sessionId, entry) => {
      userMessageCache.record(sessionId, entry);
      const settings = getSettings();
      if (settings?.learnEnabled === true && entry?.text && looksLikeRuleCorrection(entry.text)) {
        const pid = resolveSessionManagedProjectId(sessionId);
        if (pid) {
          const snap = managedStore.getSnapshot(pid);
          extractProjectRulesFromText({
            ctx,
            settings,
            projectId: pid,
            text: entry.text,
            existingRules: snap?.rules || [],
            source: 'decision-learned',
            managedStore,
            seenHashes: seenRuleTextHashes,
            now,
          }).then((r) => {
            if (r?.added?.length) hub?.markDirty();
          }, () => {});
        }
      }
    },
    onUserAction: (at, rec) => {
      // Active-level waking: the user wrote to this session, so its wake count starts over.
      if (rec?.id) reminders.onUserAction(rec.id);
      if (at > userActedAt) {
        userActedAt = at;
        hub.markDirty();
      }
    },
    onChange: (rec, info) => {
      if (info?.at > eventAt) eventAt = info.at;
      hub.markDirty();
      if (rec?.projectId && (info?.type === 'workspace/changes' || info?.type === 'tool/result')) scheduleChecklist(rec.projectId);
    },
    onSessionSeen: (rec) => {
      if (!rec.cwd) return;
      const liveSession = get('sessions')?.get?.(rec.id);
      identity.resolveCwd(rec.cwd, { session: liveSession, sessionId: rec.id }).then((id) => {
        rec.projectId = id ? id.projectId : UNASSIGNED_ID;
        if (id && id.projectId !== UNASSIGNED_ID && !projects.has(id.projectId)) {
          projects.set(id.projectId, { name: id.name, kind: id.kind, mode: 'auto', goal: null, revision: 0 });
        }
        if (id && id.projectId !== UNASSIGNED_ID) {
          if (id.aliases?.length) {
            managedStore.migrateByAliases(id.projectId, id.aliases).catch(() => {});
          }
          const roots = projectRootsOf(id.projectId);
          if (roots.length) managedStore.refreshDocsPresence(id.projectId, roots).catch(() => {});
          refreshProjectModeAndRules(id.projectId).then(() => hub?.markDirty(), () => {});
        }
        hub.markDirty();
      }, () => {});
    },
  });

  // Transparent wrapper so reconciler's fingerprint-cached `readProject` populates
  // `manualModes` with zero extra disk reads.
  const reconcileStore = {
    ...store,
    async readProject(pid) {
      const state = await store.readProject(pid);
      const mode = state?.mode === 'code' || state?.mode === 'general' ? state.mode : 'auto';
      manualModes.set(pid, mode);
      return state;
    },
  };

  const reconciler = createReconciler({
    ctx,
    index,
    coldlog,
    identity,
    store: reconcileStore,
    projects,
    dshHome: options.dshHome,
    now,
    branchOf: options.branchOf,
    listSessions: options.listSessions,
    onUserMessages: (sessionId, entries) => userMessageCache.recordBatch(sessionId, entries, { persist: false }),
    onChange: () => {
      reminders.sweep();
      hub.markDirty();
    },
    // Per cycle: one grouping pass, then a stat-only stamp check per project; a project's
    // directories are re-read only when a stamp moved (src/checklist.js `refresh`).
    afterProjects: async (recs) => {
      if (!lineageAt || now() - lineageAt >= LINEAGE_RELOAD_MS) await reloadLineage();
      const grouped = cwdsByProject(recs);
      const pids = new Set(grouped.keys());
      pids.delete(UNASSIGNED_ID);
      for (const pid of liveMountedProjects()) if (pid !== UNASSIGNED_ID) pids.add(pid);
      for (const pid of pids) {
        const aliases = identity.aliasesOf(pid);
        if (aliases.length > 0) await managedStore.migrateByAliases(pid, aliases).catch(() => {});
        const roots = projectRootsOf(pid, grouped);
        if (roots.length > 0) await managedStore.refreshDocsPresence(pid, roots).catch(() => {});
        await refreshChecklist(pid, grouped);
        await refreshProjectModeAndRules(pid, grouped);
      }
      await learnRunner.refreshCache();
      if (getSettings()?.learnEnabled === true) {
        learnRunner.maybeRunIdle().catch(() => {});
      }
    },
  });

  const liveMountedProjects = () => {
    const t = now();
    for (const [pid, at] of mountedProjects) if (t - at > MOUNTED_PROJECT_TTL_MS) mountedProjects.delete(pid);
    return [...mountedProjects.keys()];
  };

  let latestHandoff = null;

  hub = createSnapshotHub({
    build: () => {
      const settings = getSettings();
      const gateway = get('typertGateway');
      const interop = interopCapabilities(ctx);
      const recallCaps = mem0RecallCapabilities(ctx);
      const mem0ExcludesSlate = recallCaps.available
        ? recallCaps.excludesSlate
        : (interop.family?.mem0?.state && interop.family.mem0.state !== 'absent' ? false : null);
      const tNow = now();
      const m1StoreAttn = managedStore.getM1AttentionSummary();
      const conflictPids = new Set([...projects.keys(), ...liveMountedProjects(), ...m1StoreAttn.byProject.keys()]);
      conflictPids.delete(UNASSIGNED_ID);
      let m1Conflicts = 0;
      for (const pid of conflictPids) {
        const dismissals = managedStore.getSnapshot(pid)?.meta?.conflictDismissals || [];
        const active = detectParallelFileConflicts(pid, index, tNow).filter((c) => !isConflictDismissed(c, dismissals));
        m1Conflicts += active.length;
      }
      let snapshotGrouped = null;
      return buildSnapshotBody({
        records: index.values(),
        projects,
        settings,
        capabilities: {
          ...interop,
          learnLlm: learnRunner.hasLlm(),
          mem0ExcludesSlate,
          coldHistory: coldlog.available,
          dispatch: typeof gateway?.invoke === 'function',
          remind: hooksMounted,
          // M11: pins the in-place approval adapter (src/inbox.js) to verified host versions.
          hostVersion: options.hostVersion !== undefined ? options.hostVersion : hostVersion(),
        },
        learnSummary: learnRunner.getSummary(),
        projectMetaFor: (pid) => {
          const q = ruleCompiler.queryFor(pid);
          const mode = manualModeOf(pid);
          const detectedMode = detectedModeOf(pid);
          const effectiveMode = effectiveProjectMode(mode, detectedMode, q?.projectMode?.() || null);
          const snap = managedStore.getSnapshot(pid);
          const repoRoot = snap?.meta?.repoRoot
            || projectRootsOf(pid, snapshotGrouped || (snapshotGrouped = cwdsByProject([...index.values()])))[0]
            || '';
          return {
            mode,
            detectedMode,
            effectiveMode,
            rulesCount: Array.isArray(q?.rules) ? q.rules.length : 0,
            suggestionsCount: learnRunner.suggestionsCountFor(pid),
            rulesFileError: Boolean(q?.fileError),
            persistedName: persistedProjectNames.get(pid) || '',
            name: snap?.meta?.name || '',
            repoRoot,
          };
        },
        reminders,
        remind: getRemind(),
        now: tNow,
        reconciledAt: reconciler.stats.lastReconciledAt,
        eventAt,
        userActedAt,
        extraProjectIds: liveMountedProjects(),
        checklistFor,
        latestHandoff,
        m1Attention: {
          pendingEdits: m1StoreAttn.pendingEdits,
          conflicts: m1Conflicts,
          unsyncedBackfills: m1StoreAttn.unsyncedBackfills,
          externalEdits: m1StoreAttn.externalEdits || 0,
        },
      });
    },
  });

  const scheduler = createScheduler({ reconciler, presence, getSettings, now });

  const baseEndpoints = createEngineEndpoints({
    ctx,
    store,
    index,
    outputs,
    coldlog,
    projects,
    hub,
    presence,
    identity,
    mountedProjects,
    workspaceCwdsByProject,
    refreshHostWorkspaces,
    now,
    getSettings,
    refreshNow: () => scheduler.refreshNow(),
    dispatch,
    // Prompts (fix in a new session / in place, previews, task briefs): secrets and host
    // temp paths (SPEC §5.6).
    redact: (text) => stripHostTempPaths(redactSecrets(text)),
    redactBlock,
    effectiveState: (rec) => effectiveState(rec, now(), getSettings().recentDoneHours, reminders.stateAckOf(rec)),
    // 0.2.2 「知道了」 on a state (`acknowledgeState`) checks the state as it is before the ack.
    rawState: (rec) => effectiveState(rec, now(), getSettings().recentDoneHours),
    reminders,
    deliverer,
    managedStore,
    rulesStore,
    ruleCompiler,
    learnStore,
    learnRunner,
    projectRootsOf,
    recompileRules,
    detectedModeOf,
    async setProjectMode(projectId, mode, meta = {}) {
      const saved = await store.setProjectMode(projectId, mode, { name: meta.name, kind: meta.kind });
      manualModes.set(projectId, saved.mode);
      const prev = projects.get(projectId) || meta || {};
      projects.set(projectId, { ...prev, mode: saved.mode, revision: saved.revision });
      if (!detectedModes.has(projectId)) {
        const roots = projectRootsOf(projectId);
        if (roots.length > 0) {
          detectedModes.set(projectId, await detectProjectMode(roots));
        }
      }
      hub.markDirty();
      hub.flushNow?.();
      return {
        projectId,
        mode: saved.mode,
        detectedMode: detectedModeOf(projectId),
        effectiveMode: effectiveModeOf(projectId),
      };
    },
    async onProjectModeRuleApplied(projectId) {
      if (manualModeOf(projectId) !== 'auto') {
        const meta = projects.get(projectId) || {};
        const saved = await store.setProjectMode(projectId, 'auto', { name: meta.name, kind: meta.kind });
        manualModes.set(projectId, 'auto');
        projects.set(projectId, { ...meta, mode: 'auto', revision: saved.revision });
      }
    },
    async onProjectResolved(projectId, cwd) {
      if (cwd && projectId && projectId !== UNASSIGNED_ID) {
        mountedCwds.delete(projectId);
        mountedCwds.set(projectId, cwd);
        while (mountedCwds.size > MOUNTED_PROJECTS_MAX) mountedCwds.delete(mountedCwds.keys().next().value);
      }
      await refreshProjectModeAndRules(projectId);
    },
  });
  const endpoints = {
    ...baseEndpoints,
    ...createChecklistEndpoints({
      ctx,
      store,
      index,
      projects,
      mountedProjects,
      hub,
      identity,
      checklists,
      checklistRoots,
      refreshChecklist,
      reloadLineage,
      remindStore,
      isDispatched,
      noteMountedCwd: (pid, cwd) => {
        mountedCwds.delete(pid);
        mountedCwds.set(pid, cwd);
        while (mountedCwds.size > MOUNTED_PROJECTS_MAX) mountedCwds.delete(mountedCwds.keys().next().value);
      },
      dispatch,
      effectiveState: (rec) => effectiveState(rec, now(), getSettings().recentDoneHours, reminders.stateAckOf(rec)),
      getSettings,
      // §2.12.5: a busy current session with "send to that session" gets the checklist
      // request as a queued inject() (one notice, next step); false = not in this process.
      remind: options.remind || {
        queueText: (sessionId, text) => {
          const lang = /[\u4e00-\u9fff]/.test(text) ? 'zh' : 'en';
          const summary = lang === 'zh' ? 'Slate · 进度清单' : 'Slate · Progress checklist';
          return deliverer.queue(sessionId, buildNotice({ kind: 'checklist', text, lang, summary }));
        },
      },
    }, baseEndpoints),
  };

  let sseSeq = 0;
  return {
    index,
    tracker,
    reconciler,
    scheduler,
    hub,
    presence,
    identity,
    coldlog,
    projects,
    workspaceCwdsByProject,
    refreshHostWorkspaces,
    endpoints,
    store,
    reminders,
    deliverer,
    getRemind,
    userMessageCache,
    managedStore,
    slateContext,
    handleFoldLandedM3,
    relayStager,
    mountTools(toolCtx) {
      return mountWriteTools(toolCtx, {
        managedStore,
        userMessageCache,
        identity,
        index,
        getSettings,
        onMutation: () => hub?.markDirty(),
        now,
      });
    },
    /** Register the reminder hooks (§2.4.1) on a context that has `connection`. */
    mountHooks(hookCtx) {
      if (typeof hookCtx?.on !== 'function') return () => {};
      const handoffPlanner = createHandoffPlanner({
        managedStore,
        identity,
        index,
        projects,
        getSettings,
        isReady: () => preloaded || managedStore.isPreloaded?.(),
        now,
        onHandoff: (brief) => {
          if (disposed) return;
          latestHandoff = {
            id: brief.id,
            projectId: brief.projectId,
            sessionId: brief.sessionId,
            at: brief.at,
            backfilled: Boolean(brief.backfilled),
          };
          managedStore.appendHandoff(brief.projectId, {
            id: brief.id,
            sessionId: brief.sessionId,
            sessionTitle: brief.sessionTitle,
            at: brief.at,
            backfilled: brief.backfilled,
            backfillNote: brief.backfillNote,
            synced: false,
            items: brief.items,
          }).then(() => hub?.markDirty(), () => {});
          managedStore.appendInjection(brief.projectId, {
            id: brief.id,
            sessionId: brief.sessionId,
            kind: 'handoff',
            summary: brief.notice?.source?.summary || '',
            body: brief.text,
            reason: brief.backfilled ? 'first-turn-backfill' : 'first-turn-handoff',
            muted: false,
            at: brief.at,
          }).then(() => hub?.markDirty(), () => {});
          hub?.markDirty();
        },
      });
      const externalEditPlanner = createExternalEditNoticePlanner({
        managedStore,
        identity,
        index,
        now,
      });
      const ruleNoticePlanner = createRuleNoticePlanner({
        managedStore,
        identity,
        index,
        now,
        onRuleNotice: (info) => {
          if (disposed) return;
          managedStore.appendInjection(info.projectId, {
            id: info.id,
            sessionId: info.sessionId,
            ruleId: info.ruleId,
            kind: 'reminder',
            summary: info.summary,
            body: info.text,
            reason: 'project-rule-reminder',
            muted: false,
            at: info.at,
          }).then(() => hub?.markDirty(), () => {});
          hub?.markDirty();
        },
      });
      const off = mountReminderHooks(hookCtx, reminders, deliverer, {
        handoffPlanner,
        externalEditPlanner,
        ruleNoticePlanner,
        isReady: () => preloaded || managedStore.isPreloaded?.(),
        ensureReady: () => preloadPromise,
      });
      hooksMounted = true;
      hub.markDirty();
      return () => {
        hooksMounted = false;
        off();
      };
    },
    checklists,
    refreshChecklist,
    checklistFileOf,
    remindStore,
    rulesStore,
    ruleCompiler,
    learnStore,
    learnRunner,
    refreshProjectModeAndRules,
    effectiveModeOf,
    detectedModeOf,
    /** An open SSE stream counts as a visible window until it closes or reports hidden. */
    onSseOpen(clientId) {
      const id = clientId || `sse-${(sseSeq += 1)}`;
      return presence.hold(id);
    },
    onSettings() {
      scheduler.reschedule();
      hub.markDirty();
    },
    start() {
      preloadPromise = managedStore.preloadAll().catch(() => {}).finally(() => {
        preloaded = true;
      });
      scheduler.start();
      reminders.load().catch(() => {});
      learnRunner.refreshCache().catch(() => {});
    },
    whenReady: () => preloadPromise,
    dispose() {
      disposed = true;
      for (const timer of checklistTimers.values()) clearTimeout(timer);
      checklistTimers.clear();
      tracker.dispose();
      scheduler.dispose();
      reminders.flush().catch(() => {});
      userMessageCache.flush().catch(() => {});
      hub.dispose();
    },
  };
}

/**
 * DSH-Slate Host plugin (SPEC §2.2 / §2.3): 0 Token while nothing is wrong; one short
 * reminder (`notice`) appended at the end when something is (§2.11).
 *
 * - Registers no tools, no system-prompt sections, no runtime context.
 * - Everything mounts inside `ctx.inject(['connection'], …)`; a Headless process
 *   (no `connection`) mounts nothing.
 * - The live track mounts under `inject(['sessions'])`; the reconcile loop, RPC and the
 *   global snapshot SSE mount with the connection.
 * - `config` is re-read on `loader/volatile-update` (hot settings; verified on a
 *   real Host in M4); timers are re-armed from the same callback.
 */
export default class DshSlate {
  static inject = [];
  static Config = SlateConfig;

  constructor(ctx, config) {
    this.settings = resolveSettings(config);
    if (typeof ctx?.inject !== 'function') return;

    ctx.inject(['connection'], (connCtx) => {
      const host = {
        store: createSlateStore(),
        settings: resolveSettings(config),
      };
      const engine = createSlateEngine(connCtx, { getSettings: () => host.settings, store: host.store });
      this.engine = engine;
      try {
        connCtx.provide?.(SLATE_CONTEXT_SERVICE, engine.slateContext);
      } catch {
        // Test or minimal host contexts without Cordis `provide` still work.
      }

      const reloadSettings = () => {
        host.settings = resolveSettings(config);
        this.settings = host.settings;
        engine.onSettings();
      };
      // Hot settings (M4, verified on DSH 0.2.2-rc.5): the loader emits
      // `loader/volatile-update` on the plugin's own fiber, and `config.get()` already
      // holds the saved values by then. A listener on this inject child never fires, so
      // listen on the root ctx and tie the listener's lifetime to this child.
      const listen = () => (typeof ctx.on === 'function' ? ctx : connCtx).on('loader/volatile-update', reloadSettings);
      try {
        if (typeof connCtx.effect === 'function') connCtx.effect(listen, 'dsh-slate: hot settings');
        else listen();
      } catch {
        // Hot reload is optional; settings stay at their load-time values.
      }
      try {
        connCtx.on?.('strata/fold-landed', (payload) => {
          engine.handleFoldLandedM3(payload).catch(() => {});
        });
      } catch {
        // Strata is optional.
      }
      // Reminder hooks (§2.4.1): only in a process with `connection`, only for its own sessions.
      try {
        if (typeof connCtx.effect === 'function') connCtx.effect(() => engine.mountHooks(connCtx), 'dsh-slate: reminder hooks');
        else engine.mountHooks(connCtx);
      } catch {
        // Reminders stay off; the board still shows every problem.
      }

      // 0.3.0 M1 static project-doc write tools (`slate_propose`, `slate_record`).
      try {
        if (typeof connCtx.inject === 'function') {
          connCtx.inject(['tools'], (toolCtx) => {
            const target = toolCtx?.tools ? toolCtx : connCtx;
            if (typeof target.effect === 'function') {
              target.effect(() => engine.mountTools(target), 'dsh-slate: doc write tools');
            } else {
              engine.mountTools(target);
            }
          });
        } else if (connCtx.tools) {
          if (typeof connCtx.effect === 'function') {
            connCtx.effect(() => engine.mountTools(connCtx), 'dsh-slate: doc write tools');
          } else {
            engine.mountTools(connCtx);
          }
        }
      } catch {
        // Tools service is optional in minimal / headless contexts.
      }

      registerRpc(connCtx, {
        store: host.store,
        getSnapshot: () => engine.hub.current(),
        subscribe: (send) => engine.hub.subscribe(send),
        extraEndpoints: engine.endpoints,
        onSseOpen: (clientId) => engine.onSseOpen(clientId),
      });

      try {
        connCtx.inject?.(['sessions'], (sessionCtx) => {
          if (typeof sessionCtx?.on !== 'function') return;
          if (typeof sessionCtx.effect === 'function') {
            sessionCtx.effect(() => engine.tracker.mount(sessionCtx), 'dsh-slate: live session tracker');
          } else {
            engine.tracker.mount(sessionCtx);
          }
        });
      } catch {
        // No live track: reconcile still reads sessions from disk.
      }

      const startEngine = () => {
        engine.start();
        return () => engine.dispose();
      };
      if (typeof connCtx.effect === 'function') connCtx.effect(startEngine, 'dsh-slate: collection engine');
      else startEngine();
    });
  }
}
