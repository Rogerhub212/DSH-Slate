/**
 * Reminder persistence (SPEC §2.9.1, §2.11.4, §2.11.6, §5.4):
 *
 *   v3/state/remind/pending.json         persistent pending queue, grouped by session,
 *                                        deduplicated by causeId, ≤ 256 KiB
 *   v3/state/remind/log/<projectId>.jsonl reminder log: append-only lines; a later line with
 *                                        the same `id` supersedes an earlier one; the file is
 *                                        rewritten when it passes 200 entries or 7 days
 *   v3/state/remind/lineage.json         parent → child of Slate dispatches (≤ 500; schema below)
 *   v3/state/remind/acks.json            0.2.2 「知道了」 on a failing / error state (≤ 500, 7 days)
 *
 * Every write runs on the in-process queue plus the cross-process `.lock` file and an
 * atomic rename (same helpers as `src/store.js`). Read-modify-write merges instead of
 * overwriting, so two Hosts sharing one DSH_HOME keep each other's entries.
 * Writes never run inside a host hook: callers schedule them on the next tick.
 */

import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { acquireFileLock, isProjectId, projectStorageKey, resolveStorageRoot, writeAtomicJson } from '../store.js';

export const PENDING_MAX_BYTES = 256 * 1024;
export const LOG_MAX_ENTRIES = 200;
export const LOG_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
export const LINEAGE_MAX = 500;
const PENDING_STATES = new Set(['queued', 'injected', 'delivered', 'expired']);

async function readJson(file) {
  try {
    const v = JSON.parse(await readFile(file, 'utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function sanitizePending(raw) {
  const out = {};
  const sessions = raw && typeof raw.sessions === 'object' ? raw.sessions : {};
  for (const [sid, list] of Object.entries(sessions)) {
    if (typeof sid !== 'string' || !Array.isArray(list)) continue;
    const items = list.filter((e) => e && typeof e.id === 'string' && typeof e.causeId === 'string' && typeof e.text === 'string' && PENDING_STATES.has(e.state));
    if (items.length) out[sid] = items;
  }
  return out;
}

/** Merge two pending maps by entry id; the entry updated last wins. */
export function mergePending(a, b) {
  const out = {};
  for (const sid of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const byId = new Map();
    for (const e of [...(a[sid] || []), ...(b[sid] || [])]) {
      const prev = byId.get(e.id);
      if (!prev || (e.updatedAt || 0) >= (prev.updatedAt || 0)) byId.set(e.id, e);
    }
    // one entry per cause and session: the one updated last. A queued entry left on disk
    // must not bring back a reminder that was delivered or expired after it; only on an
    // equal time does the live (queued / injected) entry win.
    const byCause = new Map();
    const live = (x) => x.state === 'queued' || x.state === 'injected';
    for (const e of byId.values()) {
      const prev = byCause.get(e.causeId);
      const te = e.updatedAt || 0;
      const tp = prev ? prev.updatedAt || 0 : 0;
      if (!prev || te > tp || (te === tp && (live(e) || !live(prev)))) byCause.set(e.causeId, e);
    }
    const list = [...byCause.values()].sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
    if (list.length) out[sid] = list;
  }
  return out;
}

/** Keep the queue under its byte cap: drop the oldest finished entries first, then the oldest. */
export function capPending(sessions, maxBytes = PENDING_MAX_BYTES) {
  const size = () => Buffer.byteLength(JSON.stringify({ version: 1, sessions }), 'utf8');
  if (size() <= maxBytes) return sessions;
  const all = Object.entries(sessions).flatMap(([sid, list]) => list.map((e) => ({ sid, e })));
  const finished = (x) => x.e.state === 'delivered' || x.e.state === 'expired';
  all.sort((x, y) => (finished(y) - finished(x)) || ((x.e.updatedAt || 0) - (y.e.updatedAt || 0)));
  for (const { sid, e } of all) {
    if (size() <= maxBytes) break;
    sessions[sid] = (sessions[sid] || []).filter((x) => x !== e);
    if (!sessions[sid].length) delete sessions[sid];
  }
  return sessions;
}

/** Fold log lines by id (later lines win), drop old and excess entries; newest last. */
export function foldLog(lines, now = Date.now()) {
  const byId = new Map();
  for (const e of lines) {
    if (!e || typeof e.id !== 'string' || typeof e.at !== 'number') continue;
    byId.set(e.id, { ...(byId.get(e.id) || {}), ...e });
  }
  const list = [...byId.values()].filter((e) => now - e.at <= LOG_MAX_AGE_MS).sort((a, b) => a.at - b.at);
  return list.slice(-LOG_MAX_ENTRIES);
}

function parseLines(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // a torn line is skipped
    }
  }
  return out;
}

/**
 * `v3/state/remind/lineage.json` — the ONLY writer is this module (`addLineage`, alias
 * `appendLineage`); every other module (M9's checklist dispatch included) calls it.
 *
 *   { "version": 1, "edges": Edge[] }        newest last, ≤ 500
 *   Edge = {
 *     child:  string,            // session Slate created (required)
 *     parent: string | null,     // session it came from; null when there is none
 *     kind:   'takeover' | 'checklist' | 'fix' | 'task',   // required
 *     at:     number,            // ms epoch
 *     causeId?:   string,        // takeover: the cause handed over
 *     checklist?: { projectId, file, index, textHash, ordinal }   // checklist dispatch
 *   }
 *
 * Reading also accepts the interim M9 shape `{ schemaVersion, entries }` so nothing written
 * before the two writers were merged is lost; the next write converts the file.
 */
export const LINEAGE_VERSION = 1;
export const LINEAGE_KINDS = Object.freeze(['takeover', 'checklist', 'fix', 'task']);

export function normalizeLineageEdge(edge, at = Date.now()) {
  if (!edge || typeof edge !== 'object') return null;
  if (typeof edge.child !== 'string' || !edge.child || !LINEAGE_KINDS.includes(edge.kind)) return null;
  const out = { child: edge.child, parent: typeof edge.parent === 'string' && edge.parent ? edge.parent : null, kind: edge.kind };
  const t = typeof edge.at === 'number' ? edge.at : (typeof edge.at === 'string' ? Date.parse(edge.at) : NaN);
  out.at = Number.isFinite(t) ? t : at;
  if (typeof edge.causeId === 'string' && edge.causeId) out.causeId = edge.causeId;
  const c = edge.checklist;
  if (c && typeof c === 'object') {
    out.checklist = {
      projectId: typeof c.projectId === 'string' ? c.projectId : '',
      file: typeof c.file === 'string' ? c.file : '',
      index: Number.isInteger(c.index) ? c.index : -1,
      textHash: typeof c.textHash === 'string' ? c.textHash : '',
      ...(Number.isInteger(c.ordinal) ? { ordinal: c.ordinal } : {}),
    };
  }
  return out;
}

export function parseLineage(raw) {
  const list = Array.isArray(raw?.edges) ? raw.edges : (Array.isArray(raw?.entries) ? raw.entries : []);
  return list.map((e) => normalizeLineageEdge(e, 0)).filter(Boolean);
}

/**
 * `v3/state/remind/acks.json` (0.2.2): the user's 「知道了」 on a session's `failing` / `error`
 * state. `{ version: 1, sessions: { [sessionId]: Ack } }`, Ack = `{ state, stateAt, at,
 * projectId }`: the state it closed, that state's time (the turn end it came from) and when
 * the user pressed it. ≤ 500, ≤ 7 days.
 */
export const ACKS_MAX = 500;

export function sanitizeAcks(raw, t = Date.now()) {
  const src = raw && typeof raw.sessions === 'object' && raw.sessions ? raw.sessions : {};
  const list = [];
  for (const [sid, a] of Object.entries(src)) {
    if (typeof sid !== 'string' || !sid || !a || typeof a !== 'object') continue;
    if (a.state !== 'failing' && a.state !== 'error') continue;
    if (!Number.isFinite(a.stateAt) || !Number.isFinite(a.at) || t - a.at > LOG_MAX_AGE_MS) continue;
    list.push([sid, { state: a.state, stateAt: a.stateAt, at: a.at, projectId: typeof a.projectId === 'string' ? a.projectId : '' }]);
  }
  list.sort((x, y) => x[1].at - y[1].at);
  return Object.fromEntries(list.slice(-ACKS_MAX));
}

/**
 * @param {{ dshHome?: string, now?: () => number }} [options]
 */
export function createRemindStore(options = {}) {
  const now = options.now || Date.now;
  const dir = join(resolveStorageRoot(options.dshHome), 'v3', 'state', 'remind');
  const paths = {
    dir,
    pending: join(dir, 'pending.json'),
    pendingLock: join(dir, 'pending.lock'),
    logDir: join(dir, 'log'),
    lineage: join(dir, 'lineage.json'),
    lineageLock: join(dir, 'lineage.lock'),
    acks: join(dir, 'acks.json'),
    acksLock: join(dir, 'acks.lock'),
  };
  const tails = new Map();
  /** Lines appended since the last rewrite, per project (cheap trim check). */
  const appended = new Map();

  function serial(key, fn) {
    const prev = tails.get(key) || Promise.resolve();
    const next = prev.then(fn, fn);
    const settled = next.then(() => {}, () => {});
    tails.set(key, settled);
    settled.then(() => {
      if (tails.get(key) === settled) tails.delete(key);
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

  async function readPending() {
    return sanitizePending(await readJson(paths.pending));
  }

  /**
   * Merge `sessions` (sid → entries) into the queue file. `removeSessions` drops every entry of
   * those sessions (archived / deleted). Returns the merged queue.
   */
  function savePending(sessions, { removeSessions = [] } = {}) {
    return locked('pending', paths.pendingLock, async () => {
      const disk = await readPending();
      for (const sid of removeSessions) delete disk[sid];
      const merged = capPending(mergePending(disk, sanitizePending({ sessions })));
      for (const sid of removeSessions) delete merged[sid];
      await writeAtomicJson(paths.pending, { version: 1, sessions: merged });
      return merged;
    });
  }

  function logPath(projectId) {
    if (!isProjectId(projectId) && projectId !== 'unassigned') throw new Error('invalid projectId');
    const key = projectId === 'unassigned' ? 'unassigned' : projectStorageKey(projectId);
    return { file: join(paths.logDir, `${key}.jsonl`), lock: join(paths.logDir, `${key}.lock`) };
  }

  async function readLog(projectId) {
    const { file } = logPath(projectId);
    try {
      return foldLog(parseLines(await readFile(file, 'utf8')), now());
    } catch {
      return [];
    }
  }

  /** Append entries (new or updated, by id). Rewrites the file when it grows past the caps. */
  function appendLog(projectId, entries) {
    const list = (Array.isArray(entries) ? entries : [entries]).filter((e) => e && typeof e.id === 'string');
    if (!list.length) return Promise.resolve();
    const { file, lock } = logPath(projectId);
    return locked(`log:${projectId}`, lock, async () => {
      await mkdir(paths.logDir, { recursive: true });
      await appendFile(file, `${list.map((e) => JSON.stringify(e)).join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
      const n = (appended.get(projectId) || 0) + list.length;
      appended.set(projectId, n);
      if (n >= 50) {
        appended.set(projectId, 0);
        let raw = [];
        try {
          raw = parseLines(await readFile(file, 'utf8'));
        } catch {
          raw = [];
        }
        const folded = foldLog(raw, now());
        if (raw.length > folded.length) {
          await writeAtomicJson(file, null, { payload: folded.length ? `${folded.map((e) => JSON.stringify(e)).join('\n')}\n` : '' });
        }
      }
    });
  }

  async function listLogProjects() {
    try {
      return (await readdir(paths.logDir))
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => {
          try {
            return decodeURIComponent(f.slice(0, -6));
          } catch {
            return '';
          }
        })
        .filter((id) => isProjectId(id) || id === 'unassigned');
    } catch {
      return [];
    }
  }

  async function readLineage() {
    return parseLineage(await readJson(paths.lineage));
  }

  /**
   * Add one edge (see LINEAGE_SCHEMA). `at` defaults to now; an edge with the same
   * `(child, parent, kind)` replaces the older one; the file keeps the newest 500.
   * Returns the edges after the write.
   */
  function addLineage(edge) {
    const clean = normalizeLineageEdge(edge, now());
    if (!clean) return Promise.reject(Object.assign(new Error('Lineage edge needs child and kind'), { code: 'slate/invalid-params' }));
    return locked('lineage', paths.lineageLock, async () => {
      const edges = (await readLineage()).filter((e) => !(e.child === clean.child && e.parent === clean.parent && e.kind === clean.kind));
      edges.push(clean);
      const next = edges.slice(-LINEAGE_MAX);
      await writeAtomicJson(paths.lineage, { version: LINEAGE_VERSION, edges: next });
      return next;
    });
  }

  async function readAcks() {
    return sanitizeAcks(await readJson(paths.acks), now());
  }

  /**
   * 0.2.2 「知道了」 on a failing / error state: merge `acks` (sid → ack, or null to drop it)
   * into `acks.json`. Entries older than 7 days and beyond the newest 500 are dropped.
   */
  function saveAcks(acks) {
    return locked('acks', paths.acksLock, async () => {
      const disk = await readAcks();
      for (const [sid, ack] of Object.entries(acks || {})) {
        if (ack === null) delete disk[sid];
        else disk[sid] = ack;
      }
      const clean = sanitizeAcks({ sessions: disk }, now());
      await writeAtomicJson(paths.acks, { version: 1, sessions: clean });
      return clean;
    });
  }

  // `appendLineage` is the same function under the name M9's store used (one writer, two names).
  return { paths, readPending, savePending, readLog, appendLog, listLogProjects, readLineage, addLineage, appendLineage: addLineage, readAcks, saveAcks };
}
