/**
 * Reconcile track (SPEC §2.4.2 / §2.4.3, FR-03 / FR-04).
 *
 * One cycle: enumerate (registry ∪ live sessions ∪ `session/list`, minus archived) →
 * metadata from `session/list` → filters (§2.5.3) → fingerprint compare → recompute
 * (live: tracker wins, only title / branch refreshed; cold: projcache fast path, log tail
 * decode only when the log fingerprint moved) → identity, goals, migration → snapshot.
 *
 * - Yields the event loop (`setImmediate`) after every session that touched a file; a run of
 *   drain-mode skips (below, no I/O) yields every QUIET_YIELD_EVERY sessions.
 * - At most 20 cold decodes per cycle; the rest wait for a follow-up cycle (1 s later,
 *   only while someone is watching or during start-up).
 * - While such a backlog drains, a session fingerprinted earlier in the same drain whose
 *   `session/list` `updatedAt` has not moved is not stat'ed again; the first cycle after
 *   the drain re-checks everything.
 * - The log locator is not force-rebuilt each cycle (it rebuilds past its 15 s TTL or for an
 *   unknown id), and the projcache dir is listed once per cycle so sessions without a
 *   projcache file skip their stat.
 * - Project state files are re-read only when their `(ino, mtimeMs, size)` changes; first-run
 *   state creation runs MIGRATE_CONCURRENCY projects at a time (each has its own lock).
 * - Single flight: a cycle requested while one runs shares that run.
 * - Timers run only while at least one client is visible (`presence`), every
 *   `refreshSeconds` (0 = manual: no timer).
 */

import { readdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { sessionWorkingDirectory } from './vendor/project-scope.js';
import {
  archivedSessionIds,
  createLogLocator,
  fileFingerprint,
  getLiveSession,
  isListedSessionVisible,
  listHostSessions,
  liveSessions,
  projcachePath,
  readProjcache,
  registrySessions,
  resolveDshHome,
} from './discovery.js';
import { collectGitSnapshot } from './dispatch.js';
import { migrateProjects } from './legacy.js';
import { finalizeCold, isMachineSession, isSubagentSession, replayEvents, summarizeTodos, firstSentence } from './state-machine.js';
import { samplePressure } from './interop.js';
import { redactLine } from './redact.js';
import { UNASSIGNED_ID } from './identity.js';
import { dshDefaultWorkspaces } from './vendor/project-scope.js';

export const MAX_COLD_DECODES_PER_CYCLE = 20;
export const BRANCH_TTL_MS = 60 * 1000;
export const BRANCH_WINDOW_MS = 24 * 3600 * 1000;
export const PRESENCE_TTL_MS = 150 * 1000;
export const BACKLOG_DELAY_MS = 1000;
// 2: 0.2.3 drops host temp paths from evidence summaries (SPEC §5.6) and keeps `cwd` (and
// any other absolute path) out of the cache; a v1 cache may still hold them, so it is
// discarded and rebuilt from the logs.
export const SESSIONS_CACHE_VERSION = 2;
export const CACHE_WRITE_INTERVAL_MS = 60 * 1000;
export const MIGRATE_CONCURRENCY = 8;
export const QUIET_YIELD_EVERY = 16;

const STATE_FIELDS = [
  'state', 'stateAt', 'lastEventAt', 'seq', 'turn', 'turnOpen', 'approval', 'question', 'error', 'doneAt',
  'retryCount', 'evidence', 'turnChecks', 'todo', 'progress', 'progressAt', 'progressSource', 'eventTitle', 'toolCalls',
];
// No `cwd` (SPEC §5.3: it stays in Host memory): after a restart it comes back from
// `session/list`, the host header, the registry, the projcache or the log header (resolveCwd).
const CACHE_FIELDS = [
  'state', 'stateAt', 'lastEventAt', 'seq', 'turn', 'turnOpen', 'error', 'doneAt', 'evidence', 'todo', 'progress',
  'progressSource', 'eventTitle', 'firstUserText', 'fp', 'logFp', 'logMtime', 'projcacheTitle',
];
const CWD_MISSES_MAX = 2000;

const yieldNow = () => new Promise((resolve) => setImmediate(resolve));
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A pattern for one absolute directory (the session's cwd or workspace) as it appears in free
 * text, either slash, followed by a separator, a delimiter, a sentence's closing mark or the
 * end (`/srv/app2` and `/srv/app.bak` are other directories). Null for a relative
 * path or a bare root (`/`, `C:\`), which cannot be told apart from other text.
 * @param {unknown} dir
 */
function dirPattern(dir) {
  const raw = typeof dir === 'string' ? dir.trim() : '';
  const drive = /^[A-Za-z]:[\\/]/.test(raw);
  if (!drive && !raw.startsWith('/')) return null;
  const segs = raw.split(/[\\/]+/).filter(Boolean);
  if (segs.length < (drive ? 2 : 1)) return null;
  const lead = drive ? '' : '/';
  const body = segs.map(escapeRegExp).join('[\\\\/]+');
  return new RegExp(String.raw`(?<![\w.~\\/-])${lead}${body}(?=$|[\\/\s"'\x60:;,!?)\]}>|&]|[.。，；：！？](?:$|\s))`, drive ? 'gi' : 'g');
}

/**
 * A copy of `value` with the given directories replaced by `.` in every string. Home and
 * temp paths were already replaced when the text was kept (redactLine / redactBlock).
 */
function stripDirs(value, patterns) {
  if (typeof value === 'string') {
    let s = value;
    for (const p of patterns) s = s.replace(p, '.');
    return s;
  }
  if (Array.isArray(value)) return value.map((v) => stripDirs(v, patterns));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripDirs(v, patterns);
    return out;
  }
  return value;
}

function hideBranch(branch) {
  const b = typeof branch === 'string' ? branch.trim() : '';
  if (!b || b === 'HEAD' || b === 'main' || b === 'master') return null;
  return b;
}

/** Presence of client windows (§2.4.3): drives timed reconcile pause / resume. */
export function createPresence({ now = Date.now, ttlMs = PRESENCE_TTL_MS } = {}) {
  const clients = new Map();
  const listeners = new Set();
  let lastVisible = false;
  function anyVisible() {
    const t = now();
    for (const [id, c] of clients) {
      // An entry held by an open SSE stream lives until the stream closes; only
      // RPC-only entries expire (a window that vanished without closing its stream).
      if (!c.held && t - c.at > ttlMs) {
        clients.delete(id);
        continue;
      }
      if (c.visible) return true;
    }
    return false;
  }
  function emitIfChanged() {
    const v = anyVisible();
    if (v !== lastVisible) {
      lastVisible = v;
      for (const fn of [...listeners]) {
        try {
          fn(v);
        } catch {
          // ignore
        }
      }
    }
  }
  return {
    set(clientId, visible) {
      if (typeof clientId !== 'string' || !clientId || clientId.length > 100) return;
      const prev = clients.get(clientId);
      clients.set(clientId, { visible: Boolean(visible), at: now(), held: prev?.held || 0 });
      while (clients.size > 200) clients.delete(clients.keys().next().value);
      emitIfChanged();
    },
    /** An SSE stream opened: visible and non-expiring until the returned release runs. */
    hold(clientId) {
      if (typeof clientId !== 'string' || !clientId || clientId.length > 100) return () => {};
      const prev = clients.get(clientId);
      clients.set(clientId, { visible: true, at: now(), held: (prev?.held || 0) + 1 });
      while (clients.size > 200) clients.delete(clients.keys().next().value);
      emitIfChanged();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const c = clients.get(clientId);
        if (!c) return;
        if (c.held > 1) c.held -= 1;
        else clients.delete(clientId);
        emitIfChanged();
      };
    },
    drop(clientId) {
      clients.delete(clientId);
      emitIfChanged();
    },
    anyVisible,
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    size: () => clients.size,
  };
}

/**
 * @param {{
 *   ctx: object,
 *   index: ReturnType<import('./tracker.js').createSessionIndex>,
 *   coldlog: ReturnType<import('./coldlog.js').createColdLog>,
 *   identity: ReturnType<import('./identity.js').createIdentityResolver>,
 *   store: ReturnType<import('./store.js').createSlateStore>,
 *   projects: Map<string, object>,
 *   dshHome?: string,
 *   onChange?: () => void,
 *   now?: () => number,
 *   branchOf?: (cwd: string) => Promise<{ branch?: string }>,
 *   listSessions?: (ctx: object) => Promise<Map<string, object>>,
 *   logger?: { debug?: (msg: string) => void },
 * }} deps
 */
export function createReconciler(deps) {
  const { ctx, index, coldlog, identity, store, projects } = deps;
  const dshHome = resolveDshHome(deps.dshHome);
  const now = deps.now || Date.now;
  const onChange = deps.onChange || (() => {});
  const branchOf = deps.branchOf || collectGitSnapshot;
  const listSessions = deps.listSessions || listHostSessions;
  const locator = deps.locator || createLogLocator(dshHome);
  const maxDecodes = deps.maxDecodes ?? MAX_COLD_DECODES_PER_CYCLE;

  const branches = new Map();
  const ensured = new Set();
  /** projectId → { fp, state }: project state reused while its file is unchanged. */
  const projectStates = new Map();
  /** Start of the backlog drain in progress (0 when the last cycle left no backlog). */
  let drainStartedAt = 0;
  let draining = false;
  const stats = { cycles: 0, timedCycles: 0, lastDurationMs: 0, lastCpuMs: 0, decodes: 0, backlog: 0, lastReconciledAt: 0 };
  let inFlight = null;
  let cacheLoaded = false;
  let lastCacheWrite = 0;

  function get(name) {
    try {
      return ctx.get?.(name);
    } catch {
      return undefined;
    }
  }

  async function loadCache() {
    if (cacheLoaded) return;
    cacheLoaded = true;
    try {
      const cache = await store.readSessionsCache(SESSIONS_CACHE_VERSION);
      for (const [id, saved] of Object.entries(cache?.sessions || {})) {
        if (index.has(id) || !saved || typeof saved !== 'object') continue;
        const rec = index.ensure(id);
        // A `cwd` written by an older build is ignored (CACHE_FIELDS has none).
        for (const f of CACHE_FIELDS) if (f in saved) rec[f] = saved[f];
        rec.evidence = Array.isArray(rec.evidence) ? rec.evidence : [];
        rec.source = 'log';
      }
    } catch {
      // the cache is derived and can be rebuilt
    }
  }

  async function writeCache(force = false) {
    const t = now();
    if (!force && t - lastCacheWrite < CACHE_WRITE_INTERVAL_MS) return;
    lastCacheWrite = t;
    const sessions = {};
    for (const rec of index.values()) {
      if (rec.live || rec.hidden || !rec.fp) continue;
      const out = {};
      for (const f of CACHE_FIELDS) out[f] = rec[f];
      // The session's own directory, where a command or its output named it outside home and
      // temp (`cd /srv/app && npm test`), is written as `.`; memory keeps the full text.
      const patterns = [rec.cwd, rec.workspacePath]
        .filter((d, i, all) => d && all.indexOf(d) === i)
        .sort((a, b) => b.length - a.length)
        .map(dirPattern)
        .filter(Boolean);
      sessions[rec.id] = patterns.length ? stripDirs(out, patterns) : out;
    }
    if (Object.keys(sessions).length === 0) return;
    try {
      await store.writeSessionsCache({ cacheVersion: SESSIONS_CACHE_VERSION, sessions });
    } catch {
      // best effort
    }
  }

  function mergeReplay(rec, fresh) {
    for (const f of STATE_FIELDS) rec[f] = fresh[f];
    if (fresh.firstUserText !== null) rec.firstUserText = fresh.firstUserText;
    if (Array.isArray(fresh.recentUserMessages) && fresh.recentUserMessages.length > 0) {
      rec.recentUserMessages = fresh.recentUserMessages;
      if (typeof deps.onUserMessages === 'function') deps.onUserMessages(rec.id, fresh.recentUserMessages);
    }
    rec.source = 'log';
  }

  /** Names in the projcache dir, read once per cycle (null: unknown, stat every file). */
  let pcNames = null;
  async function listProjcacheNames() {
    const dir = dirname(projcachePath(dshHome, 'x'));
    try {
      return new Set(await readdir(dir));
    } catch (error) {
      return error?.code === 'ENOENT' ? new Set() : null;
    }
  }

  async function refreshCold(rec, summary, budget) {
    const needsSeed = rec.live && !rec.seeded;
    const listedAt = typeof summary?.updatedAt === 'number' ? summary.updatedAt : null;
    if (draining && !needsSeed && listedAt !== null) {
      // Fingerprinted earlier in this drain and unchanged since: nothing to do.
      if (rec.fp && rec.fpAt >= drainStartedAt && rec.fpListedAt === listedAt) return { decoded: false, skipped: true };
      // Already known to need a decode and the budget is spent: defer without stat'ing.
      const d = rec.deferred;
      if (d && d.at >= drainStartedAt && d.listedAt === listedAt && budget.left <= 0) {
        budget.backlog += 1;
        return { decoded: false, deferred: true, skipped: true };
      }
    }
    const pcPath = projcachePath(dshHome, rec.id);
    // No stat (and no ENOENT error object) for a session the dir listing says has no projcache.
    const pcFp = pcNames && !pcNames.has(`${rec.id}.json`) ? '' : await fileFingerprint(pcPath);
    const logPath = await locator.locate(rec.id);
    const logFp = await fileFingerprint(logPath);
    rec.logPath = logPath;
    const fp = `${pcFp}|${logFp}`;
    if (fp === rec.fp && !needsSeed) {
      rec.fpAt = now();
      rec.fpListedAt = listedAt;
      return { decoded: false };
    }

    let pc = null;
    if (pcFp && pcFp !== rec.pcFp) {
      // resolveCwd may have read this very file in the same cycle.
      pc = rec.pcPrefetch?.fp === pcFp ? rec.pcPrefetch : await readProjcache(dshHome, rec.id);
      rec.pcFp = pcFp;
      if (pc) {
        if (pc.title) rec.projcacheTitle = redactLine(pc.title, 120);
        if (!rec.cwd && pc.cwd) rec.cwd = pc.cwd;
      }
    }

    let decoded = false;
    if (logFp && logFp !== rec.logFp) {
      if (!coldlog.available) {
        rec.logFp = logFp;
      } else if (budget.left <= 0) {
        budget.backlog += 1;
        rec.deferred = { at: now(), listedAt };
        return { decoded: false, deferred: true };
      } else {
        budget.left -= 1;
        stats.decodes += 1;
        const tail = await coldlog.readTail(logPath);
        decoded = true;
        if (tail && !tail.tooLarge) {
          if (!(rec.live && rec.seq >= 0)) mergeReplay(rec, replayEvents(rec.id, tail.events, { now: now() }));
          if (tail.header?.cwd && !rec.cwd) rec.cwd = tail.header.cwd;
          // The log's header line is the session header: a subagent child says so (AC-06).
          if (isSubagentSession({ header: tail.header })) rec.subagent = true;
          rec.logMtime = tail.mtimeMs;
        }
        rec.logFp = logFp;
      }
    }
    if (pc) {
      if (!rec.todo && Array.isArray(pc.todos)) rec.todo = summarizeTodos(pc.todos);
      const turns = Array.isArray(pc.turnOutline?.turns) ? pc.turnOutline.turns : [];
      const response = turns[turns.length - 1]?.response;
      if (typeof response === 'string' && response.trim() && rec.progressSource !== 'outline') {
        rec.progress = redactLine(firstSentence(response) || response, 120);
        rec.progressSource = 'outline';
      }
    }
    if (!coldlog.available && !rec.live) {
      rec.state = 'idle';
    }
    rec.fp = fp;
    rec.deferred = null;
    rec.fpAt = now();
    rec.fpListedAt = listedAt;
    if (rec.live) rec.seeded = true;
    return { decoded };
  }

  /** id → `${projcache fp}|${log fp}` of a session where neither file named a cwd. */
  const cwdMisses = new Map();

  /**
   * The session's working directory. It lives in Host memory only (SPEC §5.3): the sessions
   * cache has none, so after a restart it is found again here, in this order: live session,
   * `session/list` `cwd`, the value found earlier in this process, the host's persisted
   * header, the registry workspace, the projcache identity, the cold log header. The last
   * two are read once per session and process (and again only when a file changes); the
   * log is located here when refreshCold has not done it yet (the same `locate` call it
   * makes right after, so no extra index rebuild and no decode budget).
   */
  async function resolveCwd(rec, summary, reg) {
    const live = getLiveSession(ctx, rec.id);
    if (live) {
      const cwd = sessionWorkingDirectory(live, get('workingDirectory'));
      if (cwd) return cwd;
    }
    if (typeof summary?.cwd === 'string' && summary.cwd) return summary.cwd;
    if (rec.cwd) return rec.cwd;
    try {
      const header = await get('sessionPersistence')?.readHeader?.(rec.id);
      if (typeof header?.cwd === 'string' && header.cwd) return header.cwd;
    } catch {
      // fall through
    }
    if (reg?.workspacePath) return reg.workspacePath;

    const pcFp = pcNames && !pcNames.has(`${rec.id}.json`) ? '' : await fileFingerprint(projcachePath(dshHome, rec.id));
    if (!rec.logPath) rec.logPath = await locator.locate(rec.id);
    const logFp = coldlog.available ? await fileFingerprint(rec.logPath) : '';
    const key = `${pcFp}|${logFp}`;
    if (cwdMisses.get(rec.id) === key) return '';
    if (pcFp) {
      const pc = await readProjcache(dshHome, rec.id);
      if (pc) {
        rec.pcPrefetch = pc;
        if (pc.cwd) return pc.cwd;
      }
    }
    if (logFp) {
      const header = await coldlog.readHeader(rec.logPath).catch(() => null);
      if (typeof header?.cwd === 'string' && header.cwd) return header.cwd;
    }
    cwdMisses.delete(rec.id);
    cwdMisses.set(rec.id, key);
    while (cwdMisses.size > CWD_MISSES_MAX) cwdMisses.delete(cwdMisses.keys().next().value);
    return '';
  }

  async function refreshBranches(recs) {
    const t = now();
    const wanted = new Map();
    for (const rec of recs) {
      if (!rec.cwd || rec.projectId === UNASSIGNED_ID) continue;
      const activity = index.activityOf(rec);
      if (!rec.live && t - activity > BRANCH_WINDOW_MS) continue;
      wanted.set(rec.cwd, true);
    }
    const queue = [...wanted.keys()].filter((cwd) => {
      const hit = branches.get(cwd);
      return !hit || t - hit.at > BRANCH_TTL_MS;
    });
    const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (queue.length) {
        const cwd = queue.shift();
        let branch = null;
        let lastCommit = null;
        try {
          const snap = await branchOf(cwd);
          branch = hideBranch(snap?.branch);
          if (snap?.lastCommit && Number.isFinite(snap.lastCommit.at)) {
            lastCommit = { at: snap.lastCommit.at, subject: String(snap.lastCommit.subject || '') };
          }
        } catch {
          branch = null;
          lastCommit = null;
        }
        branches.set(cwd, { branch, lastCommit, at: now() });
        while (branches.size > 512) branches.delete(branches.keys().next().value);
      }
    });
    await Promise.all(workers);
    for (const rec of recs) {
      if (rec.cwd && branches.has(rec.cwd)) {
        const hit = branches.get(rec.cwd);
        rec.branch = rec.projectId === UNASSIGNED_ID ? null : hit.branch;
        rec.lastCommit = rec.projectId === UNASSIGNED_ID ? null : (hit.lastCommit || null);
      }
    }
  }

  async function projectFingerprint(pid) {
    const dir = store.paths?.projectsDir;
    if (!dir) return null;
    try {
      const st = await stat(join(dir, `${pid}.json`));
      return `${st.ino}:${st.mtimeMs}:${st.size}`;
    } catch (error) {
      return error?.code === 'ENOENT' ? '' : null;
    }
  }

  /** `store.readProject`, reused while the state file's fingerprint is unchanged. */
  async function readProjectCached(pid) {
    const fp = await projectFingerprint(pid);
    const hit = projectStates.get(pid);
    if (fp !== null && hit && hit.fp === fp) return hit.state;
    const state = await store.readProject(pid);
    if (fp !== null) {
      projectStates.set(pid, { fp, state });
      while (projectStates.size > 2000) projectStates.delete(projectStates.keys().next().value);
    }
    return state;
  }

  async function refreshProjects(recs, registry) {
    const byProject = new Map();
    for (const rec of recs) {
      if (!rec.projectId || rec.projectId === UNASSIGNED_ID) continue;
      const set = byProject.get(rec.projectId) || new Set();
      if (rec.cwd) set.add(rec.cwd);
      const ws = registry.get(rec.id)?.workspacePath;
      if (ws) set.add(ws);
      byProject.set(rec.projectId, set);
    }
    const known = identity.knownProjects();
    const toMigrate = new Map();
    const meta = {};
    for (const [pid, paths] of byProject) {
      if (ensured.has(pid)) continue;
      toMigrate.set(pid, [...paths]);
      const info = known.get(pid);
      if (info && ['git', 'root', 'cwd'].includes(info.kind)) meta[pid] = { name: info.name, kind: info.kind, aliases: info.aliases };
    }
    if (toMigrate.size > 0) {
      try {
        // Each project has its own lock, so first-run state creation (one locked, fsync'd
        // write per project) runs MIGRATE_CONCURRENCY at a time instead of one by one.
        const entries = [...toMigrate];
        const chunks = Array.from({ length: Math.min(MIGRATE_CONCURRENCY, entries.length) }, () => new Map());
        entries.forEach(([pid, paths], i) => chunks[i % chunks.length].set(pid, paths));
        const settled = await Promise.allSettled(chunks.map((chunk) => migrateProjects(store, chunk, { meta, logger: deps.logger })));
        for (const outcome of settled) {
          if (outcome.status !== 'fulfilled') continue;
          for (const [pid, result] of Object.entries(outcome.value || {})) if (!result?.error) ensured.add(pid);
        }
      } catch {
        // retried next cycle
      }
    }
    for (const pid of byProject.keys()) {
      let state = null;
      try {
        state = await readProjectCached(pid);
      } catch {
        state = null;
      }
      let latestCommit = null;
      for (const rec of recs) {
        if (rec.projectId === pid && rec.lastCommit && rec.lastCommit.at > (latestCommit?.at || 0)) {
          latestCommit = rec.lastCommit;
        }
      }
      const info = known.get(pid);
      projects.set(pid, {
        name: info?.name || state?.name || '',
        kind: info?.kind || state?.kind || 'cwd',
        goal: state?.goal || null,
        checklist: state?.checklist || null,
        hintsOff: state?.hintsOff || [],
        hintsShown: state?.hintsShown || [],
        revision: state?.revision ?? 0,
        lastCommit: latestCommit,
      });
    }
  }

  async function cycle() {
    const startedAt = now();
    const cpu0 = process.cpuUsage();
    await loadCache();
    const registry = registrySessions(ctx);
    const archived = archivedSessionIds(ctx);
    const list = await listSessions(ctx);
    // The locator rebuilds itself when older than its TTL or asked for an unknown id, so a
    // cycle does not force a full rebuild of the sessions tree.
    pcNames = await listProjcacheNames();
    const ids = new Set([...registry.keys(), ...list.keys()]);
    for (const s of liveSessions(ctx)) ids.add(s.id);
    for (const rec of index.values()) if (rec.live) ids.add(rec.id);
    for (const id of archived) {
      ids.delete(id);
      index.delete(id);
    }
    const order = [...ids].sort((a, b) => (list.get(b)?.updatedAt || index.get(b)?.updatedAt || 0) - (list.get(a)?.updatedAt || index.get(a)?.updatedAt || 0));
    const budget = { left: maxDecodes, backlog: 0 };
    const t = now();

    // Yield after every session that did I/O. A drain-mode skip touches no file and costs
    // microseconds, so a run of skips yields once every QUIET_YIELD_EVERY sessions.
    let quietRun = QUIET_YIELD_EVERY;
    for (const id of order) {
      if (quietRun >= QUIET_YIELD_EVERY) {
        await yieldNow();
        quietRun = 0;
      }
      const prevQuiet = quietRun;
      quietRun = QUIET_YIELD_EVERY;
      const summary = list.get(id);
      const liveSession = getLiveSession(ctx, id);
      // Subagents (AC-06, user 2026-12-02): `session/list` says origin / parentSessionId, a
      // live session says so in its header. A record from an older build or the cache goes.
      if (!isListedSessionVisible(id, summary, archived) || summary?.parentSessionId || (liveSession && isSubagentSession(liveSession)) || index.get(id)?.subagent) {
        index.delete(id);
        continue;
      }
      const reg = registry.get(id);
      const rec = index.ensure(id);
      if (liveSession) rec.live = true;
      else if (rec.live && !getLiveSession(ctx, id)) rec.live = false;
      if (reg) {
        rec.workspacePath = reg.workspacePath;
        rec.workspaceId = reg.workspaceId;
      }
      if (summary) {
        const title = summary.projections?.values?.title;
        rec.listTitle = typeof title === 'string' ? redactLine(title, 120) : '';
        if (typeof summary.updatedAt === 'number') rec.updatedAt = summary.updatedAt;
        rec.runningElsewhere = summary.running === true && !rec.live;
      }
      rec.cwd = await resolveCwd(rec, summary, reg);

      if (!rec.live || !rec.seeded) {
        const cold = await refreshCold(rec, summary, budget);
        if (cold?.skipped) quietRun = prevQuiet + 1;
      }
      rec.pcPrefetch = null;
      if (!rec.live) finalizeCold(rec, { live: false, now: t, runningElsewhere: rec.runningElsewhere });
      if (rec.live && liveSession) {
        const sample = samplePressure(ctx, liveSession, t);
        if (sample) rec.ratio = sample;
      } else {
        rec.ratio = null;
      }

      rec.hidden = isMachineSession({ title: rec.listTitle || rec.projcacheTitle || rec.eventTitle, firstUserText: rec.firstUserText });
      if (rec.subagent || (!rec.cwd && !reg)) {
        index.delete(id);
        continue;
      }
    }
    // Sessions that disappeared from every source.
    for (const rec of [...index.values()]) if (!ids.has(rec.id) && !rec.live) index.delete(rec.id);

    const recs = [...index.values()].filter((r) => !r.hidden);
    for (const rec of recs) {
      const liveSession = getLiveSession(ctx, rec.id);
      const resolveOpts = { session: liveSession, sessionId: rec.id };
      const id = rec.cwd ? await identity.resolveCwd(rec.cwd, resolveOpts) : null;
      rec.projectId = id ? id.projectId : (rec.workspacePath ? '' : '');
      if (!id && rec.workspacePath) {
        const alt = await identity.resolveCwd(rec.workspacePath, resolveOpts);
        rec.projectId = alt ? alt.projectId : UNASSIGNED_ID;
      } else if (!id) {
        rec.projectId = UNASSIGNED_ID;
      }
    }
    await refreshBranches(recs);
    await refreshProjects(recs, registry);
    // M9: re-check each project's checklist fingerprint (§2.12.2 "刷新").
    try {
      await deps.afterProjects?.(recs);
    } catch {
      // A checklist read failure never stops a reconcile.
    }
    await identity.flushKnown();
    await writeCache();

    if (budget.backlog > 0) {
      if (!draining) drainStartedAt = startedAt;
      draining = true;
    } else {
      draining = false;
      drainStartedAt = 0;
    }

    const cpu = process.cpuUsage(cpu0);
    stats.cycles += 1;
    stats.backlog = budget.backlog;
    stats.lastDurationMs = now() - startedAt;
    stats.lastCpuMs = (cpu.user + cpu.system) / 1000;
    stats.lastReconciledAt = now();
    onChange();
    return { backlog: budget.backlog };
  }

  /** Run a cycle, or join the one in flight. */
  function run() {
    if (!inFlight) {
      inFlight = cycle()
        .catch((error) => {
          // A failed cycle ends any drain, so the next one re-checks every session.
          draining = false;
          drainStartedAt = 0;
          deps.logger?.debug?.(`dsh-slate: reconcile failed: ${error?.message || error}`);
          return { backlog: 0, error: true };
        })
        .finally(() => {
          inFlight = null;
        });
    }
    return inFlight;
  }

  return {
    run,
    isRunning: () => Boolean(inFlight),
    stats,
    locator,
    writeCache: () => writeCache(true),
    defaultWorkspaces: () => dshDefaultWorkspaces(get('workspaceRegistry')),
  };
}

/**
 * Timer policy (§2.4.3): every `refreshSeconds` while a client is visible; none in manual
 * mode (0) or while every window is hidden; an immediate run when a window becomes
 * visible after more than one period; follow-up runs for the cold-decode backlog.
 * @param {{ reconciler: ReturnType<typeof createReconciler>, presence: ReturnType<typeof createPresence>, getSettings: () => { refreshSeconds: number }, now?: () => number, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} deps
 */
export function createScheduler(deps) {
  const { reconciler, presence, getSettings } = deps;
  const now = deps.now || Date.now;
  const setTimer = deps.setTimer || setTimeout;
  const clearTimer = deps.clearTimer || clearTimeout;
  let timer = null;
  let backlogTimer = null;
  let lastRunAt = 0;
  let warmup = true;
  let disposed = false;
  const stats = { timed: 0, presenceRuns: 0, backlogRuns: 0, manual: 0 };

  function periodMs() {
    const s = getSettings()?.refreshSeconds;
    return typeof s === 'number' && s > 0 ? s * 1000 : 0;
  }

  async function runAndFollow(kind) {
    lastRunAt = now();
    const result = await reconciler.run();
    if (disposed) return result;
    if (result?.backlog > 0 && (warmup || presence.anyVisible())) {
      if (!backlogTimer) {
        backlogTimer = setTimer(() => {
          backlogTimer = null;
          stats.backlogRuns += 1;
          runAndFollow('backlog');
        }, BACKLOG_DELAY_MS);
        backlogTimer?.unref?.();
      }
    } else if (!result?.backlog) {
      warmup = false;
    }
    return result;
  }

  function arm() {
    if (timer) clearTimer(timer);
    timer = null;
    if (disposed) return;
    const period = periodMs();
    if (!period || !presence.anyVisible()) return;
    const due = Math.max(0, lastRunAt + period - now());
    timer = setTimer(() => {
      timer = null;
      if (!presence.anyVisible()) return;
      stats.timed += 1;
      runAndFollow('timer').finally(arm);
    }, due);
    timer?.unref?.();
  }

  const offPresence = presence.onChange((visible) => {
    if (visible) {
      const period = periodMs();
      if (period && now() - lastRunAt > period) {
        stats.presenceRuns += 1;
        runAndFollow('presence').finally(arm);
        return;
      }
    }
    arm();
  });

  return {
    /** First run at mount (state for the first snapshot). */
    start() {
      runAndFollow('start').finally(arm);
    },
    /** `refresh` RPC: joins an in-flight run. */
    refreshNow() {
      stats.manual += 1;
      return runAndFollow('manual').finally(arm);
    },
    /** Settings changed (`loader/volatile-update`). */
    reschedule: arm,
    hasTimer: () => Boolean(timer),
    dispose() {
      disposed = true;
      if (timer) clearTimer(timer);
      if (backlogTimer) clearTimer(backlogTimer);
      timer = null;
      backlogTimer = null;
      offPresence();
    },
    stats,
  };
}
