/**
 * Slate dispatch lineage and state acknowledgements (SPEC §2.9.1, §5.4):
 *
 *   v3/state/remind/lineage.json         parent → child of Slate dispatches (≤ 500; schema below)
 *   v3/state/remind/acks.json            0.2.2 「知道了」 on a failing / error state (≤ 500, 7 days)
 *
 * Reminder queues and logs written by earlier versions (`pending.json`, `log/*.jsonl`) in the
 * same folder are never read or written.
 *
 * Every write runs on the in-process queue plus the cross-process `.lock` file and an
 * atomic rename (same helpers as `src/store.js`). Read-modify-write merges instead of
 * overwriting, so two Hosts sharing one DSH_HOME keep each other's entries.
 * Writes never run inside a host hook: callers schedule them on the next tick.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { acquireFileLock, resolveStorageRoot, writeAtomicJson } from '../store.js';

export const ACKS_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
export const LINEAGE_MAX = 500;

async function readJson(file) {
  try {
    const v = JSON.parse(await readFile(file, 'utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * `v3/state/remind/lineage.json` — the ONLY writer is this module (`addLineage`, alias
 * `appendLineage`); every other module (M9's checklist dispatch included) calls it.
 *
 *   { "version": 1, "edges": Edge[] }        newest last, ≤ 500
 *   Edge = {
 *     child:  string,            // session Slate created (required)
 *     parent: string | null,     // session it came from; null when there is none
 *     kind:   'checklist' | 'fix' | 'task',   // required
 *     at:     number,            // ms epoch
 *     checklist?: { projectId, file, index, textHash, ordinal }   // checklist dispatch
 *   }
 *
 * Reading also accepts the interim M9 shape `{ schemaVersion, entries }` so nothing written
 * before the two writers were merged is lost; the next write converts the file. Take-over
 * edges (`kind: 'takeover'`) written by earlier versions are dropped on read.
 */
export const LINEAGE_VERSION = 1;
export const LINEAGE_KINDS = Object.freeze(['checklist', 'fix', 'task']);

export function normalizeLineageEdge(edge, at = Date.now()) {
  if (!edge || typeof edge !== 'object') return null;
  if (typeof edge.child !== 'string' || !edge.child || !LINEAGE_KINDS.includes(edge.kind)) return null;
  const out = { child: edge.child, parent: typeof edge.parent === 'string' && edge.parent ? edge.parent : null, kind: edge.kind };
  const t = typeof edge.at === 'number' ? edge.at : (typeof edge.at === 'string' ? Date.parse(edge.at) : NaN);
  out.at = Number.isFinite(t) ? t : at;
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
    if (!Number.isFinite(a.stateAt) || !Number.isFinite(a.at) || t - a.at > ACKS_MAX_AGE_MS) continue;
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
    lineage: join(dir, 'lineage.json'),
    lineageLock: join(dir, 'lineage.lock'),
    acks: join(dir, 'acks.json'),
    acksLock: join(dir, 'acks.lock'),
  };
  const tails = new Map();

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
  return { paths, readLineage, addLineage, appendLineage: addLineage, readAcks, saveAcks };
}
