/**
 * Persistence for DSH-Slate optional rule learning (FR-37, AC-49, X23).
 *
 * All files live strictly under `${resolveStorageRoot(dshHome)}/v3/learn/` (never in any project dir):
 *   feedback.jsonl     user "this reminder is wrong" entries (<= 500 entries, <= 90 days)
 *   candidates.json    per-project candidate rules / suggestions (<= 50 per project, <= 30 days)
 *   state.json         session watermarks, project watermarks, monthly token usage, failure backoff
 *   runs.jsonl         learning run history (<= 200 entries)
 *   bugs.jsonl         verified bug reports for developers (<= 100 entries)
 *   rule-stats.json    per-rule hit / suppression counters
 *   run.lock           cross-process non-blocking mutex for learning runs
 */

import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { acquireFileLock, isProcessAlive, readJsonOrNull, resolveStorageRoot, writeAtomicJson } from '../store.js';

export const FEEDBACK_MAX_ENTRIES = 500;
export const FEEDBACK_MAX_AGE_MS = 90 * 24 * 3600 * 1000;
export const CANDIDATES_MAX_PER_PROJECT = 50;
export const CANDIDATES_MAX_AGE_MS = 30 * 24 * 3600 * 1000;
export const CANDIDATE_STATUSES = Object.freeze(['suggestion', 'watching', 'dismissed', 'accepted']);
export const RUNS_MAX_ENTRIES = 200;
export const BUGS_MAX_ENTRIES = 100;
export const RUN_LOCK_STALE_MS = 15 * 60 * 1000;

const CANDIDATE_STATUS_SET = new Set(CANDIDATE_STATUSES);

function monthKey(ms) {
  const d = new Date(Number.isFinite(ms) ? ms : Date.now());
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function parseJsonl(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) out.push(obj);
    } catch {
      // Skip torn or corrupt lines.
    }
  }
  return out;
}

function normalizeFeedbackEntry(raw, fallbackAt) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const at = Number.isFinite(Number(raw.at)) ? Number(raw.at) : fallbackAt;
  return {
    ...raw,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `fb-${randomUUID().slice(0, 12)}`,
    projectId: typeof raw.projectId === 'string' ? raw.projectId : '',
    sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : '',
    causeId: typeof raw.causeId === 'string' ? raw.causeId : '',
    at,
  };
}

function pruneFeedback(entries, nowMs) {
  const cutoff = nowMs - FEEDBACK_MAX_AGE_MS;
  const byId = new Map();
  for (const item of entries) {
    const clean = normalizeFeedbackEntry(item, nowMs);
    if (!clean || clean.at < cutoff) continue;
    byId.set(clean.id, clean);
  }
  return [...byId.values()]
    .sort((a, b) => a.at - b.at)
    .slice(-FEEDBACK_MAX_ENTRIES);
}

function normalizeCandidate(raw, projectId, nowMs) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const status = CANDIDATE_STATUS_SET.has(raw.status) ? raw.status : 'watching';
  const createdAt = Number.isFinite(Number(raw.createdAt))
    ? Number(raw.createdAt)
    : (Number.isFinite(Number(raw.at)) ? Number(raw.at) : nowMs);
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : createdAt;
  return {
    ...raw,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `cand-${randomUUID().slice(0, 12)}`,
    projectId: typeof raw.projectId === 'string' && raw.projectId ? raw.projectId : projectId,
    status,
    createdAt,
    updatedAt,
  };
}

function pruneProjectCandidates(list, projectId, nowMs) {
  const cutoff = nowMs - CANDIDATES_MAX_AGE_MS;
  const byId = new Map();
  for (const item of Array.isArray(list) ? list : []) {
    const clean = normalizeCandidate(item, projectId, nowMs);
    if (!clean) continue;
    if (clean.updatedAt < cutoff && clean.createdAt < cutoff) continue;
    byId.set(clean.id, clean);
  }
  return [...byId.values()]
    .sort((a, b) => a.updatedAt - b.updatedAt)
    .slice(-CANDIDATES_MAX_PER_PROJECT);
}

function normalizeState(raw, nowMs) {
  const defaultMonth = monthKey(nowMs);
  const base = {
    version: 1,
    sessions: {},
    projects: {},
    usage: { month: defaultMonth, inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    backoff: { consecutiveFailures: 0, lastFailureAt: 0 },
  };
  if (!raw || typeof raw !== 'object') return base;

  const sessions = {};
  if (raw.sessions && typeof raw.sessions === 'object' && !Array.isArray(raw.sessions)) {
    for (const [sid, wm] of Object.entries(raw.sessions)) {
      if (!sid || !wm || typeof wm !== 'object') continue;
      sessions[sid] = {
        logFp: typeof wm.logFp === 'string' ? wm.logFp : '',
        seq: Number.isFinite(Number(wm.seq)) ? Number(wm.seq) : 0,
        ...(Number.isFinite(Number(wm.updatedAt)) ? { updatedAt: Number(wm.updatedAt) } : {}),
      };
    }
  }

  const projects = {};
  if (raw.projects && typeof raw.projects === 'object' && !Array.isArray(raw.projects)) {
    for (const [pid, wm] of Object.entries(raw.projects)) {
      if (!pid || !wm || typeof wm !== 'object') continue;
      projects[pid] = {
        lastReminderAt: Number.isFinite(Number(wm.lastReminderAt)) ? Number(wm.lastReminderAt) : 0,
        lastFeedbackId: typeof wm.lastFeedbackId === 'string' ? wm.lastFeedbackId : '',
        ...(Number.isFinite(Number(wm.updatedAt)) ? { updatedAt: Number(wm.updatedAt) } : {}),
      };
    }
  }

  const u = raw.usage && typeof raw.usage === 'object' ? raw.usage : {};
  const usage = {
    month: typeof u.month === 'string' && /^\d{4}-\d{2}$/.test(u.month) ? u.month : defaultMonth,
    inputTokens: Math.max(0, Number(u.inputTokens) || 0),
    outputTokens: Math.max(0, Number(u.outputTokens) || 0),
    totalTokens: Math.max(0, Number(u.totalTokens) || 0),
  };

  const b = raw.backoff && typeof raw.backoff === 'object' ? raw.backoff : {};
  const backoff = {
    consecutiveFailures: Math.max(0, Math.floor(Number(b.consecutiveFailures) || 0)),
    lastFailureAt: Math.max(0, Number(b.lastFailureAt) || 0),
  };

  return {
    ...raw,
    version: 1,
    sessions,
    projects,
    usage,
    backoff,
  };
}

/**
 * Create the learning store under `${resolveStorageRoot(dshHome)}/v3/learn/`.
 * @param {{ dshHome?: string, now?: () => number }} [options]
 */
export function createLearnStore(options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const dir = join(resolveStorageRoot(options.dshHome), 'v3', 'learn');
  const paths = {
    dir,
    feedback: join(dir, 'feedback.jsonl'),
    feedbackLock: join(dir, 'feedback.lock'),
    candidates: join(dir, 'candidates.json'),
    candidatesLock: join(dir, 'candidates.lock'),
    state: join(dir, 'state.json'),
    stateLock: join(dir, 'state.lock'),
    runs: join(dir, 'runs.jsonl'),
    runsLock: join(dir, 'runs.lock'),
    bugs: join(dir, 'bugs.jsonl'),
    bugsLock: join(dir, 'bugs.lock'),
    ruleStats: join(dir, 'rule-stats.json'),
    ruleStatsLock: join(dir, 'rule-stats.lock'),
    runLock: join(dir, 'run.lock'),
  };

  const inProcessTails = new Map();
  let feedbackAppends = 0;
  let runsAppends = 0;
  let bugsAppends = 0;
  let inProcessRunLocked = false;

  function serial(key, fn) {
    const prev = inProcessTails.get(key) || Promise.resolve();
    const next = prev.then(fn, fn);
    const settled = next.then(() => {}, () => {});
    inProcessTails.set(key, settled);
    settled.then(() => {
      if (inProcessTails.get(key) === settled) inProcessTails.delete(key);
    });
    return next;
  }

  async function locked(key, lockPath, fn) {
    return serial(key, async () => {
      const release = await acquireFileLock(lockPath);
      try {
        return await fn();
      } finally {
        await release();
      }
    });
  }

  // ---- feedback.jsonl ----

  async function readFeedbackRaw() {
    try {
      return parseJsonl(await readFile(paths.feedback, 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
  }

  async function readFeedback(projectId) {
    const items = pruneFeedback(await readFeedbackRaw(), now());
    if (typeof projectId === 'string' && projectId) {
      return items.filter((e) => e.projectId === projectId);
    }
    return items;
  }

  async function appendFeedback(entry) {
    const clean = normalizeFeedbackEntry(entry, now());
    if (!clean) throw new Error('Invalid feedback entry');
    return locked('feedback', paths.feedbackLock, async () => {
      await mkdir(dir, { recursive: true });
      await appendFile(paths.feedback, `${JSON.stringify(clean)}\n`, { encoding: 'utf8', mode: 0o600 });
      feedbackAppends += 1;
      if (feedbackAppends >= 50) {
        feedbackAppends = 0;
        const raw = await readFeedbackRaw();
        const pruned = pruneFeedback(raw, now());
        if (raw.length > pruned.length) {
          const payload = pruned.length ? `${pruned.map((e) => JSON.stringify(e)).join('\n')}\n` : '';
          await writeAtomicJson(paths.feedback, null, { payload });
        }
      }
      return clean;
    });
  }

  // ---- candidates.json ----

  async function readCandidatesDoc() {
    const doc = await readJsonOrNull(paths.candidates);
    const projects = {};
    const rawProjects = doc?.projects && typeof doc.projects === 'object' && !Array.isArray(doc.projects)
      ? doc.projects
      : {};
    const t = now();
    for (const [pid, list] of Object.entries(rawProjects)) {
      if (!pid || !Array.isArray(list)) continue;
      const pruned = pruneProjectCandidates(list, pid, t);
      if (pruned.length) projects[pid] = pruned;
    }
    return { version: 1, projects };
  }

  async function readCandidates(projectId) {
    const doc = await readCandidatesDoc();
    if (typeof projectId === 'string' && projectId) {
      return doc.projects[projectId] || [];
    }
    const all = [];
    for (const list of Object.values(doc.projects)) all.push(...list);
    return all.sort((a, b) => a.updatedAt - b.updatedAt);
  }

  async function saveCandidates(projectId, list) {
    if (typeof projectId !== 'string' || !projectId.trim()) {
      throw new Error('projectId is required');
    }
    const pid = projectId.trim();
    return locked('candidates', paths.candidatesLock, async () => {
      const doc = await readCandidatesDoc();
      const pruned = pruneProjectCandidates(list, pid, now());
      if (pruned.length) doc.projects[pid] = pruned;
      else delete doc.projects[pid];
      await writeAtomicJson(paths.candidates, doc);
      return pruned;
    });
  }

  // ---- state.json ----

  async function readState() {
    return normalizeState(await readJsonOrNull(paths.state), now());
  }

  async function saveState(next) {
    return locked('state', paths.stateLock, async () => {
      const current = normalizeState(await readJsonOrNull(paths.state), now());
      const resolved = typeof next === 'function' ? await next(current) : next;
      const normalized = normalizeState(resolved, now());
      await writeAtomicJson(paths.state, normalized);
      return normalized;
    });
  }

  // ---- runs.jsonl ----

  async function readRunsRaw() {
    try {
      return parseJsonl(await readFile(paths.runs, 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
  }

  async function readRuns(limit) {
    const list = (await readRunsRaw()).slice(-RUNS_MAX_ENTRIES);
    if (Number.isInteger(limit) && limit > 0) return list.slice(-limit);
    return list;
  }

  async function appendRun(run) {
    if (!run || typeof run !== 'object' || Array.isArray(run)) {
      throw new Error('Invalid run entry');
    }
    const entry = {
      ...run,
      runId: typeof run.runId === 'string' && run.runId ? run.runId : `run-${randomUUID().slice(0, 12)}`,
      at: Number.isFinite(Number(run.at)) ? Number(run.at) : now(),
    };
    return locked('runs', paths.runsLock, async () => {
      await mkdir(dir, { recursive: true });
      await appendFile(paths.runs, `${JSON.stringify(entry)}\n`, { encoding: 'utf8', mode: 0o600 });
      runsAppends += 1;
      if (runsAppends >= 25) {
        runsAppends = 0;
        const raw = await readRunsRaw();
        if (raw.length > RUNS_MAX_ENTRIES) {
          const trimmed = raw.slice(-RUNS_MAX_ENTRIES);
          const payload = `${trimmed.map((e) => JSON.stringify(e)).join('\n')}\n`;
          await writeAtomicJson(paths.runs, null, { payload });
        }
      }
      return entry;
    });
  }

  // ---- bugs.jsonl ----

  async function readBugsRaw() {
    try {
      return parseJsonl(await readFile(paths.bugs, 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
  }

  async function readBugs(limit) {
    const list = (await readBugsRaw()).slice(-BUGS_MAX_ENTRIES);
    if (Number.isInteger(limit) && limit > 0) return list.slice(-limit);
    return list;
  }

  async function appendBugs(list) {
    const items = (Array.isArray(list) ? list : [list])
      .filter((b) => b && typeof b === 'object' && !Array.isArray(b))
      .map((b) => ({
        ...b,
        id: typeof b.id === 'string' && b.id ? b.id : `bug-${randomUUID().slice(0, 12)}`,
        at: Number.isFinite(Number(b.at)) ? Number(b.at) : now(),
      }));
    if (!items.length) return [];
    return locked('bugs', paths.bugsLock, async () => {
      await mkdir(dir, { recursive: true });
      await appendFile(paths.bugs, `${items.map((e) => JSON.stringify(e)).join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
      bugsAppends += items.length;
      if (bugsAppends >= 20) {
        bugsAppends = 0;
        const raw = await readBugsRaw();
        if (raw.length > BUGS_MAX_ENTRIES) {
          const trimmed = raw.slice(-BUGS_MAX_ENTRIES);
          const payload = `${trimmed.map((e) => JSON.stringify(e)).join('\n')}\n`;
          await writeAtomicJson(paths.bugs, null, { payload });
        }
      }
      return items;
    });
  }

  // ---- rule-stats.json ----

  async function readRuleStats() {
    const raw = await readJsonOrNull(paths.ruleStats);
    if (!raw) return { version: 1, rules: {} };
    return {
      ...raw,
      version: 1,
      rules: raw.rules && typeof raw.rules === 'object' && !Array.isArray(raw.rules) ? raw.rules : {},
    };
  }

  async function saveRuleStats(stats) {
    return locked('rule-stats', paths.ruleStatsLock, async () => {
      const current = await readRuleStats();
      const resolved = typeof stats === 'function' ? await stats(current) : stats;
      const next = {
        version: 1,
        rules: resolved?.rules && typeof resolved.rules === 'object' && !Array.isArray(resolved.rules)
          ? resolved.rules
          : (resolved && typeof resolved === 'object' && !Array.isArray(resolved) && !('rules' in resolved) ? resolved : {}),
      };
      await writeAtomicJson(paths.ruleStats, next);
      return next;
    });
  }

  // ---- run.lock (non-blocking cross-process mutex) ----

  async function inspectRunLock() {
    try {
      const raw = await readFile(paths.runLock, 'utf8');
      const st = await stat(paths.runLock);
      let info = null;
      try {
        info = raw ? JSON.parse(raw) : null;
      } catch {
        info = null;
      }
      return { exists: true, info, raw, mtimeMs: st.mtimeMs };
    } catch (error) {
      if (error?.code === 'ENOENT') return { exists: false, info: null, raw: null, mtimeMs: 0 };
      return { exists: true, info: null, raw: null, mtimeMs: now() };
    }
  }

  /**
   * Remove the lock only if it is still the stale one we looked at. Two hosts may find the
   * same stale lock: the first removes it and takes a new lock, and the second must not then
   * remove that new lock. Removal happens under a short second lock (`run.lock.evict`), and
   * the lock is read again under it and removed only if it has not changed.
   */
  async function evictStaleRunLock(seenRaw) {
    if (seenRaw === null) return;
    const evictPath = `${paths.runLock}.evict`;
    let handle;
    try {
      handle = await open(evictPath, 'wx', 0o600);
    } catch (error) {
      if (error?.code !== 'EEXIST') return;
      // An eviction lock left by a host that stopped half way is removed after 30 s.
      try {
        const st = await stat(evictPath);
        if (now() - st.mtimeMs > 30_000 && Date.now() - st.mtimeMs > 30_000) await rm(evictPath, { force: true });
      } catch {
        // gone already
      }
      return;
    }
    try {
      await handle.close();
      let raw = null;
      try {
        raw = await readFile(paths.runLock, 'utf8');
      } catch {
        raw = null;
      }
      if (raw === seenRaw) await rm(paths.runLock, { force: true });
    } finally {
      await rm(evictPath, { force: true }).catch(() => {});
    }
  }

  function isLockInTransition(error) {
    return process.platform === 'win32' && ['EPERM', 'EACCES', 'EBUSY'].includes(error?.code);
  }

  async function tryAcquireRunLock(staleMs) {
    await mkdir(dir, { recursive: true });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let handle;
      try {
        handle = await open(paths.runLock, 'wx', 0o600);
      } catch (error) {
        // On Windows a lock file that another host is removing or replacing at this moment
        // cannot be opened (EPERM / EACCES / EBUSY). That host holds or is taking the lock.
        if (isLockInTransition(error)) return null;
        if (error?.code !== 'EEXIST') throw error;
        const lock = await inspectRunLock();
        if (!lock.exists) continue;
        const t = now();
        let stale = false;
        if (lock.info && typeof lock.info === 'object') {
          const pid = Number(lock.info.pid);
          const ts = Number(lock.info.ts || 0);
          if (!isProcessAlive(pid) || (t - ts > staleMs)) stale = true;
        } else if (t - lock.mtimeMs > Math.min(staleMs, 5_000)) {
          stale = true;
        }
        if (stale && attempt === 0) {
          await evictStaleRunLock(lock.raw);
          continue;
        }
        return null;
      }
      const token = randomUUID();
      try {
        await handle.writeFile(JSON.stringify({ pid: process.pid, ts: now(), token }), 'utf8');
      } finally {
        await handle.close();
      }
      // Keep the lock fresh while the run goes on, so a long run is not taken for stale.
      const beatMs = Math.max(1_000, Math.floor(staleMs / 3));
      const heartbeat = setInterval(() => {
        refreshRunLock(token).catch(() => {});
      }, beatMs);
      heartbeat.unref?.();
      return async () => {
        clearInterval(heartbeat);
        try {
          const raw = await readFile(paths.runLock, 'utf8');
          const info = JSON.parse(raw);
          if (info?.token !== token) return;
        } catch {
          return;
        }
        await rm(paths.runLock, { force: true }).catch(() => {});
      };
    }
    return null;
  }

  /** Write a new timestamp into our own lock; a lock that is no longer ours is left alone. */
  async function refreshRunLock(token) {
    let info;
    try {
      info = JSON.parse(await readFile(paths.runLock, 'utf8'));
    } catch {
      return false;
    }
    if (info?.token !== token) return false;
    const tmp = `${paths.runLock}.${token}.tmp`;
    await writeFile(tmp, JSON.stringify({ ...info, ts: now() }), { encoding: 'utf8', mode: 0o600 });
    await rename(tmp, paths.runLock);
    return true;
  }

  /**
   * Run `fn` exclusively across host processes using `run.lock`.
   * Returns `{ skipped: true, reason: 'locked' }` immediately if held by another live run.
   * @template T
   * @param {() => Promise<T>} fn
   * @param {{ staleMs?: number }} [opts]
   * @returns {Promise<T | { skipped: true, reason: 'locked' }>}
   */
  async function withRunLock(fn, opts = {}) {
    if (inProcessRunLocked) return { skipped: true, reason: 'locked' };
    inProcessRunLocked = true;
    let release = null;
    try {
      release = await tryAcquireRunLock(opts.staleMs ?? RUN_LOCK_STALE_MS);
      if (!release) return { skipped: true, reason: 'locked' };
      return await fn();
    } finally {
      if (release) await release();
      inProcessRunLocked = false;
    }
  }

  return {
    paths,
    appendFeedback,
    readFeedback,
    readCandidates,
    saveCandidates,
    readState,
    saveState,
    appendRun,
    readRuns,
    appendBugs,
    readBugs,
    readRuleStats,
    saveRuleStats,
    withRunLock,
  };
}
