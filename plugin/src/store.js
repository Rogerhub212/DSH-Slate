import { createHash, randomUUID } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';

/**
 * DSH-Slate storage (SPEC §2.9.1, §5.4).
 *
 *   ${DSH_HOME}/storages/dsh-slate/
 *     projects/<workspaceKey>.json        legacy v1 / v2, read-only (never written or deleted)
 *     outputs/<workspaceKey>/             legacy output artifacts, read-only (never touched)
 *     v3/state/projects/<projectId>.json  user data (checklist source, hints, read-only goal), locked atomic write + revision
 *     v3/state/projects/<projectId>.lock
 *     v3/state/known-projects.json        project names and aliases, locked atomic write + revision
 *     v3/state/known-projects.lock
 *     v3/cache/sessions.json              derived cache, unlocked atomic write, last writer wins
 */

export const STATE_SCHEMA_VERSION = 3;
export const LOCK_TIMEOUT_MS = 15000;
export const STALE_LOCK_MS = 15000;
export const SESSIONS_CACHE_MAX_BYTES = 2 * 1024 * 1024;
export const GOAL_TEXT_MAX = 120;
export const GOAL_CRITERIA_MAX = 10;
export const GOAL_CRITERION_MAX = 120;

const PROJECT_ID_RE = /^(?:p[0-9a-f]{16}|(?:git|fs|mem0|ws):[A-Za-z0-9._-]{4,120})$/;
const LEGACY_KEY_RE = /^[0-9a-f]{24}$/;
const PROJECT_KINDS = new Set(['git', 'root', 'cwd']);
const PROJECT_MODE_SET = new Set(['auto', 'code', 'general']);

export function createStoreError(code, message, details) {
  const error = new Error(message);
  error.code = code;
  if (details && typeof details === 'object') Object.assign(error, details);
  return error;
}

/**
 * Canonicalize a workspace path via ancestor `realpath` so symlink aliases
 * (e.g. `/tmp` vs `/private/tmp` on macOS) always map to the same key.
 * @param {string} rawPath
 * @returns {string}
 */
export function canonicalizeWorkspacePath(rawPath) {
  const input = String(rawPath || '').trim();
  if (!input) return '';

  let current = resolve(input);
  const missing = [];
  while (true) {
    if (existsSync(current)) {
      try {
        const canonical = realpathSync(current);
        return missing.length > 0 ? join(canonical, ...missing.reverse()) : canonical;
      } catch {
        return missing.length > 0 ? join(current, ...missing.reverse()) : current;
      }
    }
    const parent = dirname(current);
    if (parent === current) {
      return missing.length > 0 ? join(current, ...missing.reverse()) : current;
    }
    missing.push(basename(current));
    current = parent;
  }
}

/**
 * Legacy (v1/v2) filename-safe hash for one canonical workspace path.
 * Still needed to locate 0.1.2 files during migration.
 * @param {string} canonicalPath
 * @returns {string}
 */
export function workspaceKey(canonicalPath) {
  return createHash('sha256').update(canonicalPath).digest('hex').slice(0, 24);
}

/**
 * Resolve the storage root inside the active DSH_HOME.
 * @param {string | undefined} dshHome
 * @returns {string}
 */
export function resolveStorageRoot(dshHome) {
  const base = dshHome && String(dshHome).trim()
    ? String(dshHome).trim()
    : (process.env.DSH_HOME && process.env.DSH_HOME.trim()
      ? process.env.DSH_HOME.trim()
      : join(homedir(), '.dsh'));
  return join(base, 'storages', 'dsh-slate');
}

export function isProjectId(value) {
  return typeof value === 'string' && PROJECT_ID_RE.test(value);
}

/** Filesystem-safe key for a validated projectId (keeps `p<16hex>` unchanged; percent-encodes `git:` / `fs:` for Windows). */
export function projectStorageKey(projectId) {
  if (/^p[0-9a-f]{16}$/.test(projectId)) return projectId;
  return encodeURIComponent(projectId);
}

export function isLegacyKey(value) {
  return typeof value === 'string' && LEGACY_KEY_RE.test(value);
}

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

/** `true` when a process with this pid exists (EPERM counts as alive). */
export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== 'ESRCH';
  }
}

async function fsyncDirectory(dirPath) {
  if (process.platform === 'win32') return;
  try {
    const handle = await open(dirPath, 'r');
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch {
    // Some virtual filesystems reject O_RDONLY fsync on directories; rename already succeeded.
  }
}

// Windows refuses a replacing rename with EPERM / EACCES / EBUSY while the target
// is held open by another handle, is being replaced by a concurrent rename, or is
// being scanned (Defender, indexer). The condition is transient, so retry with a
// growing delay like graceful-fs, but with a bounded total. POSIX renames are
// atomic and never hit this, so other platforms fail on the first error.
export const RENAME_RETRY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);
export const RENAME_RETRY_MAX_MS = 5000;

/**
 * Run `op`, retrying transient Windows EPERM / EACCES / EBUSY with the same bounded
 * backoff as `renameWithRetry`. Other platforms and other codes fail at once.
 * @template T
 * @param {() => Promise<T>} op
 * @param {{ platform?: string, maxMs?: number }} [options]
 * @returns {Promise<T>}
 */
export async function withWindowsRetry(op, options = {}) {
  const platform = options.platform ?? process.platform;
  const maxMs = options.maxMs ?? RENAME_RETRY_MAX_MS;
  const started = Date.now();
  let delay = 0;
  while (true) {
    try {
      return await op();
    } catch (error) {
      if (platform !== 'win32' || !RENAME_RETRY_CODES.has(error?.code)) throw error;
      if (Date.now() - started + delay > maxMs) throw error;
      if (delay > 0) await sleep(delay);
      delay = Math.min(delay + 10, 100);
    }
  }
}

/**
 * `rename` that rides out transient Windows replace failures.
 * @param {string} from
 * @param {string} to
 * @param {{ platform?: string, rename?: (from: string, to: string) => Promise<void>, maxMs?: number }} [options]
 */
export async function renameWithRetry(from, to, options = {}) {
  const doRename = options.rename ?? rename;
  await withWindowsRetry(() => doRename(from, to), options);
}

function assertInsideStorage(storageRoot, targetPath) {
  const base = resolve(storageRoot);
  const abs = resolve(targetPath);
  if (abs !== base && !abs.startsWith(`${base}${sep}`)) {
    throw createStoreError('slate/invalid-params', 'Storage path escapes storage root');
  }
  return abs;
}

/** Ensure a directory strictly inside `storageRoot` exists (keeps X19 file writes inside store.js). */
export async function ensureStorageDir(storageRoot, dirPath) {
  const abs = assertInsideStorage(storageRoot, dirPath);
  await mkdir(abs, { recursive: true });
}

/** Remove a file or directory strictly inside `storageRoot`. */
export async function removeStoragePath(storageRoot, targetPath, opts = {}) {
  const abs = assertInsideStorage(storageRoot, targetPath);
  if (abs === resolve(storageRoot)) {
    throw createStoreError('slate/invalid-params', 'Cannot remove storage root');
  }
  await rm(abs, { force: true, recursive: Boolean(opts.recursive) });
}

/**
 * Write JSON through a temp file: fsync, rename, then fsync the directory.
 * @param {string} filePath
 * @param {unknown} value
 * @param {{ payload?: string }} [options]
 */
export async function writeAtomicJson(filePath, value, options = {}) {
  const dir = dirname(filePath);
  await mkdir(dir, { recursive: true });
  const tmpPath = join(dir, `.${basename(filePath)}.${process.pid}.${randomUUID()}.tmp`);
  const payload = typeof options.payload === 'string' ? options.payload : `${JSON.stringify(value, null, 2)}\n`;
  try {
    const handle = await open(tmpPath, 'wx', 0o600);
    try {
      await handle.writeFile(payload, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(tmpPath, filePath);
    await fsyncDirectory(dir);
  } catch (error) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw error;
  }
}

/**
 * Read the lock file currently at `lockPath` through one handle, so its content and
 * its identity always describe the same file (one "incarnation" of the lock).
 * `identity` changes whenever the file is replaced (new inode, mtime or content; the
 * holder's random token makes content unique per incarnation). `released` is true
 * when the file was unlinked after we opened it.
 * @param {string} lockPath
 * @param {typeof open} doOpen
 * @returns {Promise<{ info: any, mtimeMs: number, identity: string, released: boolean }>}
 */
async function inspectLock(lockPath, doOpen) {
  const handle = await doOpen(lockPath, 'r');
  try {
    const st = await handle.stat({ bigint: true });
    const raw = await handle.readFile('utf8');
    let info = null;
    try {
      info = raw ? JSON.parse(raw) : null;
    } catch {
      info = null;
    }
    return {
      info: info && typeof info === 'object' ? info : null,
      mtimeMs: Number(st.mtimeNs / 1000000n),
      identity: `${st.dev}:${st.ino}:${st.mtimeNs}:${raw}`,
      released: st.nlink === 0n,
    };
  } finally {
    await handle.close();
  }
}

/**
 * Cross-process `.lock` file: 15 s timeout; a holder whose pid is gone or whose
 * lock is older than 15 s is evicted.
 *
 * Eviction is compare-and-delete: the waiter judges one incarnation of the lock
 * stale, then, holding the `<lock>.evict` guard (so two waiters never evict at
 * once), deletes the lock only if the file at the path is still that same
 * incarnation. A lock file that was released and replaced after the waiter read it
 * (for example, its holder released and exited, so its pid now looks dead) belongs
 * to a live holder and is left alone. Release likewise deletes only the holder's
 * own incarnation.
 *
 * On Windows a lock file another process just deleted stays "delete pending" until
 * every handle to it closes; creating, reading or stat'ing it meanwhile fails with
 * EPERM / EACCES / EBUSY. That means "still held", so it takes the normal wait path
 * (bounded by the 15 s timeout) instead of failing. Removal retries the same codes.
 * @param {string} lockPath
 * `options.timeoutMs` overrides the 15 s wait (tests on slow runners); the product never passes it.
 * @param {{ platform?: string, timeoutMs?: number, fs?: { open?: typeof open, rm?: typeof rm } }} [options]
 * @returns {Promise<() => Promise<void>>}
 */
export async function acquireFileLock(lockPath, options = {}) {
  const platform = options.platform ?? process.platform;
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : LOCK_TIMEOUT_MS;
  const doOpen = options.fs?.open ?? open;
  const doRm = options.fs?.rm ?? rm;
  const isWinBusy = (error) => platform === 'win32' && RENAME_RETRY_CODES.has(error?.code);
  const removePath = (path) => withWindowsRetry(() => doRm(path, { force: true }), { platform }).catch(() => {});
  const guardPath = `${lockPath}.evict`;
  await mkdir(dirname(lockPath), { recursive: true });
  const started = Date.now();
  const waitOrTimeout = async () => {
    if (Date.now() - started > timeoutMs) {
      throw createStoreError('slate/lock-timeout', `Timed out waiting for lock: ${basename(lockPath)}`);
    }
    await sleep(8 + Math.floor(Math.random() * 24));
  };

  /**
   * Delete the lock only if it is still the incarnation judged stale.
   * @returns {Promise<boolean>} false when another waiter holds the guard (wait, then retry)
   */
  const evictIfUnchanged = async (staleIdentity) => {
    let guard;
    try {
      guard = await doOpen(guardPath, 'wx', 0o600);
    } catch (error) {
      if (error?.code === 'EEXIST') {
        // Another waiter is evicting. A guard is held only for one inspect + unlink,
        // so one older than the stale window was left by a crash: clear it.
        const guardStat = await stat(guardPath).catch(() => null);
        if (guardStat && Date.now() - guardStat.mtimeMs > STALE_LOCK_MS) await removePath(guardPath);
        return false;
      }
      if (isWinBusy(error)) return false;
      throw error;
    }
    try {
      await guard.close();
      let current = null;
      try {
        current = await inspectLock(lockPath, doOpen);
      } catch (error) {
        if (error?.code !== 'ENOENT' && !isWinBusy(error)) throw error;
      }
      if (current && !current.released && current.identity === staleIdentity) {
        await removePath(lockPath);
      }
    } finally {
      await removePath(guardPath);
    }
    return true;
  };

  while (true) {
    let handle;
    try {
      handle = await doOpen(lockPath, 'wx', 0o600);
    } catch (error) {
      if (isWinBusy(error)) {
        await waitOrTimeout();
        continue;
      }
      if (error?.code !== 'EEXIST') throw error;

      // A lock that vanished between EEXIST and this check was released: retry at once.
      // Never evict on ENOENT, or a waiter can delete the lock another process just took.
      let lock;
      try {
        lock = await inspectLock(lockPath, doOpen);
      } catch (readError) {
        if (readError?.code === 'ENOENT') continue;
        // Windows busy (delete pending) or otherwise unreadable: treat as held; the
        // timeout bounds the wait.
        await waitOrTimeout();
        continue;
      }
      if (lock.released) continue;

      let shouldEvict = false;
      if (lock.info) {
        const age = Date.now() - Number(lock.info.ts || 0);
        if (age > STALE_LOCK_MS || !isProcessAlive(Number(lock.info.pid))) {
          shouldEvict = true;
        }
      } else if (Date.now() - lock.mtimeMs > STALE_LOCK_MS) {
        // Empty or partial content: the holder may still be writing it. Only a lock file
        // that has stayed unreadable for the whole stale window is evicted.
        shouldEvict = true;
      }

      if (shouldEvict && await evictIfUnchanged(lock.identity)) continue;

      await waitOrTimeout();
      continue;
    }
    const token = randomUUID();
    try {
      try {
        await handle.writeFile(JSON.stringify({ pid: process.pid, ts: Date.now(), token }), 'utf8');
      } finally {
        await handle.close();
      }
    } catch (error) {
      await removePath(lockPath);
      throw error;
    }
    return async () => {
      // Remove only our own incarnation. If ours was evicted as stale and another
      // holder took the path, its lock must survive our late release.
      try {
        const current = await inspectLock(lockPath, doOpen);
        if (current.released || current.info?.token !== token) return;
      } catch (error) {
        if (error?.code === 'ENOENT') return;
        // Unreadable (e.g. Windows busy): fall through and remove, as before.
      }
      await removePath(lockPath);
    };
  }
}

/** A JSON object from `filePath`; null when the file is missing, unreadable JSON or not an object. */
export async function readJsonOrNull(filePath) {
  let text;
  try {
    text = await readFile(filePath, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Read a v3 state file before a write. Missing -> null. A file that exists but is not
 * a v3 JSON object is never written over: unreadable JSON or a foreign shape throws
 * `slate/state-unreadable`, a higher `schemaVersion` (written by a newer Slate) throws
 * `slate/state-newer`. Writing an empty document over either would lose the user's data.
 * @param {string} filePath
 * @param {(raw: object) => boolean} [belongs] extra identity check (e.g. projectId)
 * @returns {Promise<object | null>}
 */
async function readStateForWrite(filePath, belongs) {
  let text;
  try {
    text = await readFile(filePath, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw createStoreError('slate/state-unreadable', `State file is not valid JSON; not overwriting ${filePath}`, { filePath });
  }
  const version = Number(parsed.schemaVersion);
  if (Number.isFinite(version) && version > STATE_SCHEMA_VERSION) {
    throw createStoreError(
      'slate/state-newer',
      `State file was written by a newer Slate (schemaVersion ${version}); not overwriting ${filePath}`,
      { filePath, schemaVersion: version }
    );
  }
  if (version !== STATE_SCHEMA_VERSION || (belongs && !belongs(parsed))) {
    throw createStoreError('slate/state-unreadable', `State file has an unexpected shape; not overwriting ${filePath}`, { filePath });
  }
  return parsed;
}

/** Top-level fields of `raw` that `normalized` does not know (kept on rewrite). */
function unknownFields(raw, normalized) {
  const extras = {};
  if (!raw || typeof raw !== 'object') return extras;
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.prototype.hasOwnProperty.call(normalized, key)) extras[key] = value;
  }
  return extras;
}

function clampText(value, max) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max) : text;
}

/**
 * Validate and bound a user goal (§2.9.2): text ≤ 120 chars, ≤ 10 criteria of ≤ 120 chars.
 * @param {{ text?: unknown, criteria?: unknown }} input
 * @returns {{ text: string, criteria: string[] }}
 */
export function normalizeGoalInput(input) {
  const text = clampText(input?.text, GOAL_TEXT_MAX);
  if (!text) {
    throw createStoreError('slate/invalid-params', 'Goal text is required');
  }
  const rawCriteria = Array.isArray(input?.criteria) ? input.criteria : [];
  const criteria = rawCriteria
    .map((item) => clampText(item, GOAL_CRITERION_MAX))
    .filter(Boolean)
    .slice(0, GOAL_CRITERIA_MAX);
  return { text, criteria };
}

/**
 * Normalize a persisted v3 project state; returns null for anything unreadable.
 * @param {unknown} raw
 * @param {string} projectId
 */
export function normalizeProjectState(raw, projectId) {
  if (!raw || typeof raw !== 'object' || Number(raw.schemaVersion) !== STATE_SCHEMA_VERSION) return null;
  if (raw.projectId !== projectId) return null;
  const goal = raw.goal && typeof raw.goal === 'object' && typeof raw.goal.text === 'string' && raw.goal.text.trim()
    ? {
        text: raw.goal.text,
        criteria: Array.isArray(raw.goal.criteria) ? raw.goal.criteria.filter((c) => typeof c === 'string') : [],
        source: raw.goal.source === 'legacy' ? 'legacy' : 'user',
        updatedAt: raw.goal.updatedAt || null,
      }
    : null;
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    projectId,
    name: typeof raw.name === 'string' ? raw.name : '',
    kind: PROJECT_KINDS.has(raw.kind) ? raw.kind : 'cwd',
    mode: PROJECT_MODE_SET.has(raw.mode) ? raw.mode : 'auto',
    aliases: Array.isArray(raw.aliases) ? raw.aliases.filter(isProjectId) : [],
    goal,
    ...normalizeChecklistFields(raw),
    migratedFrom: Array.isArray(raw.migratedFrom) ? raw.migratedFrom.filter((m) => m && typeof m === 'object') : [],
    revision: Number.isInteger(raw.revision) && raw.revision >= 0 ? raw.revision : 0,
    createdAt: raw.createdAt || null,
    updatedAt: raw.updatedAt || null,
  };
}

/**
 * A fresh (unsaved, revision 0) v3 project state.
 * @param {string} projectId
 * @param {{ name?: string, kind?: string, aliases?: string[] }} [meta]
 */
export function createEmptyProjectState(projectId, meta = {}) {
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    projectId,
    name: typeof meta.name === 'string' ? meta.name : '',
    kind: PROJECT_KINDS.has(meta.kind) ? meta.kind : 'cwd',
    mode: PROJECT_MODE_SET.has(meta.mode) ? meta.mode : 'auto',
    aliases: Array.isArray(meta.aliases) ? meta.aliases.filter(isProjectId) : [],
    goal: null,
    checklist: null,
    hintsOff: [],
    hintsShown: [],
    migratedFrom: [],
    revision: 0,
    createdAt: null,
    updatedAt: null,
  };
}

// ---- M9: progress checklist fields of the v3 project state (SPEC §2.9.2, §2.12) ----

export const CHECKLIST_HINT_KINDS = Object.freeze(['nofile', 'nobox', 'nosection']);
export const CHECKLIST_FILE_MAX = 200;
export const CHECKLIST_SECTION_MAX = 120;

/**
 * Optional M9 fields of a v3 state. Files written before M9 have none of them and read
 * as "default lookup order, no hints dismissed"; `schemaVersion` stays 3.
 * @param {object} raw
 */
export function normalizeChecklistFields(raw) {
  const ck = raw?.checklist;
  const checklist = ck && typeof ck === 'object' && typeof ck.file === 'string' && ck.file.trim()
    ? {
        file: ck.file.trim().slice(0, CHECKLIST_FILE_MAX),
        section: typeof ck.section === 'string' && ck.section.trim() ? ck.section.trim().slice(0, CHECKLIST_SECTION_MAX) : null,
        updatedAt: ck.updatedAt || null,
      }
    : null;
  const kinds = (list) => (Array.isArray(list) ? [...new Set(list.filter((k) => CHECKLIST_HINT_KINDS.includes(k)))] : []);
  return { checklist, hintsOff: kinds(raw?.hintsOff), hintsShown: kinds(raw?.hintsShown) };
}

function normalizeKnownProjects(raw) {
  const empty = { schemaVersion: STATE_SCHEMA_VERSION, revision: 0, updatedAt: null, projects: {} };
  if (!raw || typeof raw !== 'object' || Number(raw.schemaVersion) !== STATE_SCHEMA_VERSION) return empty;
  const projects = {};
  const source = raw.projects && typeof raw.projects === 'object' && !Array.isArray(raw.projects) ? raw.projects : {};
  for (const [id, entry] of Object.entries(source)) {
    if (!isProjectId(id) || !entry || typeof entry !== 'object') continue;
    projects[id] = {
      name: typeof entry.name === 'string' ? entry.name : '',
      kind: PROJECT_KINDS.has(entry.kind) ? entry.kind : 'cwd',
      aliases: Array.isArray(entry.aliases) ? entry.aliases.filter(isProjectId) : [],
      updatedAt: entry.updatedAt || null,
    };
  }
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    revision: Number.isInteger(raw.revision) && raw.revision >= 0 ? raw.revision : 0,
    updatedAt: raw.updatedAt || null,
    projects,
  };
}

function assertRevision(expectedRevision, currentRevision) {
  if (expectedRevision === undefined || expectedRevision === null) return;
  if (!Number.isInteger(expectedRevision) || expectedRevision !== currentRevision) {
    throw createStoreError('slate/conflict', 'State was changed elsewhere', { currentRevision });
  }
}

function unpackOutcome(outcome) {
  const isEnvelope = Boolean(outcome && typeof outcome === 'object' && ('project' in outcome || 'value' in outcome || 'skipWrite' in outcome));
  if (!isEnvelope) return { next: outcome, result: undefined, skipWrite: false };
  return {
    next: 'project' in outcome ? outcome.project : outcome.value,
    result: outcome.result,
    skipWrite: outcome.skipWrite === true,
  };
}

/**
 * Create the Slate v3 store.
 * @param {{ dshHome?: string }} [options]
 */
export function createSlateStore(options = {}) {
  const inProcessTails = new Map();
  // Test seam: a wider cross-process lock wait for heavily contended CI runners (AC-09).
  const lockOptions = Number.isFinite(options.lockTimeoutMs) && options.lockTimeoutMs > 0 ? { timeoutMs: options.lockTimeoutMs } : {};
  const root = resolveStorageRoot(options.dshHome);
  const paths = {
    root,
    legacyProjectsDir: join(root, 'projects'),
    stateDir: join(root, 'v3', 'state'),
    projectsDir: join(root, 'v3', 'state', 'projects'),
    knownProjectsPath: join(root, 'v3', 'state', 'known-projects.json'),
    knownProjectsLockPath: join(root, 'v3', 'state', 'known-projects.lock'),
    sessionsCachePath: join(root, 'v3', 'cache', 'sessions.json'),
  };

  function projectPaths(projectId) {
    if (!isProjectId(projectId)) {
      throw createStoreError('slate/invalid-project', 'Invalid projectId');
    }
    const key = projectStorageKey(projectId);
    return {
      filePath: join(paths.projectsDir, `${key}.json`),
      lockPath: join(paths.projectsDir, `${key}.lock`),
    };
  }

  function enqueueInProcess(key, fn) {
    const prev = inProcessTails.get(key) || Promise.resolve();
    const next = prev.then(fn, fn);
    const cleanup = () => {
      if (inProcessTails.get(key) === settled) {
        inProcessTails.delete(key);
      }
    };
    const settled = next.then(cleanup, cleanup);
    inProcessTails.set(key, settled);
    return next;
  }

  /** Serialized (in-process queue + cross-process lock) read-modify-write. */
  function mutate(queueKey, filePath, lockPath, read, updater) {
    return enqueueInProcess(queueKey, async () => {
      const release = await acquireFileLock(lockPath, lockOptions);
      try {
        const current = await read();
        const now = new Date().toISOString();
        const { next, result, skipWrite } = unpackOutcome(await updater(current, { now }));
        if (skipWrite || next === undefined) {
          return { value: current, result, written: false };
        }
        await writeAtomicJson(filePath, next);
        return { value: next, result, written: true };
      } finally {
        await release();
      }
    });
  }

  async function readProject(projectId) {
    const { filePath } = projectPaths(projectId);
    return normalizeProjectState(await readJsonOrNull(filePath), projectId);
  }

  /**
   * Locked read-modify-write of one project's v3 state.
   * The updater receives the current state (or `null` when none exists) and returns
   * the next state, `{ project, result?, skipWrite? }`, or `undefined` to skip.
   * `schemaVersion`, `projectId`, `revision` (+1), `createdAt` and `updatedAt` are
   * maintained here. With `expectedRevision`, a mismatch throws `slate/conflict`
   * (a missing state counts as revision 0).
   * @param {string} projectId
   * @param {(current: object | null, helpers: { now: string }) => any} updater
   * @param {{ expectedRevision?: number }} [opts]
   * @returns {Promise<{ project: object | null, result: unknown, written: boolean }>}
   */
  async function mutateProject(projectId, updater, opts = {}) {
    const { filePath, lockPath } = projectPaths(projectId);
    let extras = {};
    const outcome = await mutate(
      `project:${projectId}`,
      filePath,
      lockPath,
      async () => {
        const raw = await readStateForWrite(filePath, (r) => r.projectId === projectId);
        const state = raw ? normalizeProjectState(raw, projectId) : null;
        extras = state ? unknownFields(raw, state) : {};
        return state;
      },
      async (current, helpers) => {
        const currentRevision = current?.revision ?? 0;
        assertRevision(opts.expectedRevision, currentRevision);
        const { next, result, skipWrite } = unpackOutcome(await updater(current, helpers));
        if (skipWrite || !next || typeof next !== 'object') return { skipWrite: true, result };
        const base = current || createEmptyProjectState(projectId);
        const project = {
          ...extras,
          ...base,
          ...next,
          schemaVersion: STATE_SCHEMA_VERSION,
          projectId,
          revision: currentRevision + 1,
          createdAt: base.createdAt || helpers.now,
          updatedAt: helpers.now,
        };
        return { project, result };
      }
    );
    return { project: outcome.value, result: outcome.result, written: outcome.written };
  }

  /**
   * Set the user goal (`source: 'user'`). Only a user action may call this.
   * @param {string} projectId
   * @param {{ text: string, criteria?: string[] }} goal
   * @param {{ expectedRevision?: number, name?: string, kind?: string }} [opts]
   */
  async function setGoal(projectId, goal, opts = {}) {
    const clean = normalizeGoalInput(goal);
    const { project } = await mutateProject(projectId, (current, { now }) => ({
      ...(current || createEmptyProjectState(projectId, opts)),
      ...(current ? {} : { name: opts.name || '', kind: PROJECT_KINDS.has(opts.kind) ? opts.kind : 'cwd' }),
      goal: { text: clean.text, criteria: clean.criteria, source: 'user', updatedAt: now },
    }), { expectedRevision: opts.expectedRevision });
    return project;
  }

  /**
   * Clear the goal (stays `null` afterwards; no automatic source refills it).
   * @param {string} projectId
   * @param {{ expectedRevision?: number }} [opts]
   */
  async function clearGoal(projectId, opts = {}) {
    const { project } = await mutateProject(projectId, (current) => {
      if (!current) return undefined;
      return { ...current, goal: null };
    }, { expectedRevision: opts.expectedRevision });
    return project;
  }

  // ---- M9: checklist source and hint writes (SPEC §2.12.5, §5.2, §5.4) ----

  /**
   * Set the manual checklist file / section. The caller validates `file` against the
   * project root first (`resolveManualFile`); only the relative path is stored.
   * @param {string} projectId
   * @param {{ file: string, section?: string | null }} source
   * @param {{ expectedRevision?: number, name?: string, kind?: string }} [opts]
   */
  async function setChecklistSource(projectId, source, opts = {}) {
    const file = typeof source?.file === 'string' ? source.file.trim() : '';
    if (!file || file.length > CHECKLIST_FILE_MAX) throw createStoreError('slate/invalid-file', 'Checklist file is required');
    const section = typeof source?.section === 'string' && source.section.trim() ? source.section.trim().slice(0, CHECKLIST_SECTION_MAX) : null;
    const { project } = await mutateProject(projectId, (current, { now }) => ({
      ...(current || createEmptyProjectState(projectId, opts)),
      ...(current ? {} : { name: opts.name || '', kind: PROJECT_KINDS.has(opts.kind) ? opts.kind : 'cwd' }),
      checklist: { file, section, updatedAt: now },
    }), { expectedRevision: opts.expectedRevision });
    return project;
  }

  /** Back to the default lookup order. */
  async function clearChecklistSource(projectId, opts = {}) {
    const { project } = await mutateProject(projectId, (current) => {
      if (!current || !current.checklist) return { skipWrite: true };
      return { ...current, checklist: null };
    }, { expectedRevision: opts.expectedRevision });
    return project;
  }

  /**
   * Record a checklist hint as shown, turned off, or reset every hint (§2.12.5).
   * @param {string} projectId
   * @param {'nofile' | 'nobox' | 'nosection' | null} kind
   * @param {'shown' | 'off' | 'resetAll'} action
   */
  async function setChecklistHint(projectId, kind, action, opts = {}) {
    if (!['shown', 'off', 'resetAll'].includes(action)) throw createStoreError('slate/invalid-params', 'Unknown hint action');
    if (action !== 'resetAll' && !CHECKLIST_HINT_KINDS.includes(kind)) throw createStoreError('slate/invalid-params', 'Unknown hint kind');
    const { project } = await mutateProject(projectId, (current) => {
      const base = current || createEmptyProjectState(projectId, opts);
      const off = new Set(base.hintsOff || []);
      const shown = new Set(base.hintsShown || []);
      if (action === 'resetAll') {
        if (!current || (!off.size && !shown.size)) return { skipWrite: true };
        return { ...base, hintsOff: [], hintsShown: [] };
      }
      const set = action === 'off' ? off : shown;
      if (set.has(kind)) return { skipWrite: true };
      set.add(kind);
      return {
        ...base,
        ...(current ? {} : { name: opts.name || '', kind: PROJECT_KINDS.has(opts.kind) ? opts.kind : 'cwd' }),
        hintsOff: [...off],
        hintsShown: [...shown],
      };
    });
    return project;
  }

  /**
   * Persist per-project work mode (`'auto' | 'code' | 'general'`, FR-33 / AC-40).
   * @param {string} projectId
   * @param {'auto' | 'code' | 'general'} mode
   * @param {{ expectedRevision?: number, name?: string, kind?: string }} [opts]
   */
  async function setProjectMode(projectId, mode, opts = {}) {
    if (!PROJECT_MODE_SET.has(mode)) {
      throw createStoreError('slate/invalid-params', `Invalid project mode: ${String(mode)}`);
    }
    const { project } = await mutateProject(projectId, (current) => ({
      ...(current || createEmptyProjectState(projectId, opts)),
      ...(current ? {} : { name: opts.name || '', kind: PROJECT_KINDS.has(opts.kind) ? opts.kind : 'cwd' }),
      mode,
    }), { expectedRevision: opts.expectedRevision });
    return project;
  }

  /** Every project id that has a v3 state file. */
  async function listProjectIds() {
    let entries;
    try {
      entries = await readdir(paths.projectsDir);
    } catch (error) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
    return entries
      .filter((n) => n.endsWith('.json'))
      .map((n) => {
        try {
          return decodeURIComponent(n.slice(0, -5));
        } catch {
          return '';
        }
      })
      .filter((id) => isProjectId(id))
      .sort();
  }

  async function readKnownProjects() {
    return normalizeKnownProjects(await readJsonOrNull(paths.knownProjectsPath));
  }

  /**
   * Locked read-modify-write of `known-projects.json`. The updater receives the
   * normalized document and returns the next one (or `undefined` to skip).
   * @param {(current: object, helpers: { now: string }) => any} updater
   * @param {{ expectedRevision?: number }} [opts]
   */
  async function mutateKnownProjects(updater, opts = {}) {
    let raw = null;
    const outcome = await mutate(
      'known-projects',
      paths.knownProjectsPath,
      paths.knownProjectsLockPath,
      async () => {
        raw = await readStateForWrite(paths.knownProjectsPath);
        return normalizeKnownProjects(raw);
      },
      async (current, helpers) => {
        assertRevision(opts.expectedRevision, current.revision);
        const { next, result, skipWrite } = unpackOutcome(await updater(current, helpers));
        if (skipWrite || !next || typeof next !== 'object') return { skipWrite: true, result };
        const normalized = normalizeKnownProjects({
          ...next,
          schemaVersion: STATE_SCHEMA_VERSION,
          revision: current.revision + 1,
          updatedAt: helpers.now,
        });
        // Keep fields this version does not know (top level and per project).
        const rawProjects = raw?.projects && typeof raw.projects === 'object' && !Array.isArray(raw.projects) ? raw.projects : {};
        const projects = {};
        for (const [id, entry] of Object.entries(normalized.projects)) {
          projects[id] = { ...unknownFields(rawProjects[id], entry), ...entry };
        }
        const value = { ...unknownFields(raw, normalized), ...normalized, projects };
        return { value, result };
      }
    );
    return { known: outcome.value, result: outcome.result, written: outcome.written };
  }

  /**
   * Read the derived sessions cache; null when missing, corrupt, oversized or
   * when `cacheVersion` differs from the expected one.
   * @param {number | string} cacheVersion
   */
  async function readSessionsCache(cacheVersion) {
    try {
      const info = await stat(paths.sessionsCachePath);
      if (info.size > SESSIONS_CACHE_MAX_BYTES) return null;
    } catch {
      return null;
    }
    const raw = await readJsonOrNull(paths.sessionsCachePath).catch(() => null);
    if (!raw || raw.cacheVersion !== cacheVersion) return null;
    return raw;
  }

  /**
   * Unlocked atomic write of the derived sessions cache (last writer wins).
   * Refuses (returns `{ written: false }`) when the payload exceeds 2 MiB.
   * @param {{ cacheVersion: number | string } & Record<string, unknown>} data
   */
  async function writeSessionsCache(data) {
    if (!data || typeof data !== 'object' || data.cacheVersion === undefined) {
      throw createStoreError('slate/invalid-params', 'sessions cache needs a cacheVersion');
    }
    const payload = `${JSON.stringify(data)}\n`;
    const bytes = Buffer.byteLength(payload, 'utf8');
    if (bytes > SESSIONS_CACHE_MAX_BYTES) return { written: false, bytes };
    await writeAtomicJson(paths.sessionsCachePath, null, { payload });
    return { written: true, bytes };
  }

  /**
   * Read one legacy file's parsed JSON (never written). null when missing;
   * throws `slate/legacy-corrupt` when the file exists but is not a JSON object.
   * @param {string} key 24-hex workspaceKey
   */
  async function readLegacyRaw(key) {
    if (!isLegacyKey(key)) throw createStoreError('slate/invalid-params', 'Invalid legacy key');
    let text;
    try {
      text = await readFile(join(paths.legacyProjectsDir, `${key}.json`), 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw createStoreError('slate/legacy-corrupt', 'Legacy file unreadable');
    }
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      // fall through
    }
    throw createStoreError('slate/legacy-corrupt', 'Legacy file is not a JSON object');
  }

  return {
    paths,
    readProject,
    mutateProject,
    setGoal,
    clearGoal,
    setChecklistSource,
    clearChecklistSource,
    setChecklistHint,
    setProjectMode,
    listProjectIds,
    readKnownProjects,
    mutateKnownProjects,
    readSessionsCache,
    writeSessionsCache,
    readLegacyRaw,
  };
}
