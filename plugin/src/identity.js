/**
 * Project identity (SPEC §2.6, FR-05, AC-07).
 *
 * The rules are DSH-Mem0's, through the vendored `project-scope.js` pure functions and
 * `gitQuery`; only the cache and the known-project table are Slate's own (Mem0's
 * resolver caps its cache at 64 directories, too small for an all-workspaces view):
 * 512 directories, 10-minute TTL, 60 s for answers where git timed out. Recorded
 * projects (name, kind, aliases) live in `v3/state/known-projects.json`.
 */

import os from 'node:os';
import path from 'node:path';
import {
  GIT_TIMEOUT_MS,
  TRANSIENT_CACHE_MS,
  gitQuery,
  normalizePath,
  projectIdentity,
  realPath,
} from './vendor/project-scope.js';

export const UNASSIGNED_ID = 'unassigned';
export const IDENTITY_CACHE_MAX = 512;
export const IDENTITY_TTL_MS = 10 * 60 * 1000;

/** Display name, character for character the Mem0 composer chip's normalisation. */
export function chipName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

export const UNASSIGNED_PROJECT = Object.freeze({ projectId: UNASSIGNED_ID, kind: 'unassigned', name: '', aliases: [] });

/**
 * @param {{
 *   store?: ReturnType<import('./store.js').createSlateStore>,
 *   git?: typeof gitQuery,
 *   homeDir?: string,
 *   platform?: string,
 *   now?: () => number,
 *   defaultWorkspaces?: () => string[],
 *   mem0ProjectOf?: (target: { session?: object, sessionId?: string, cwd?: string }) => { projectId: string, name?: string, kind?: string | null, aliases?: string[] } | null,
 *   logger?: { debug?: (msg: string) => void },
 * }} [options]
 */
export function createIdentityResolver(options = {}) {
  const git = options.git || gitQuery;
  const platform = options.platform || process.platform;
  const homeDir = options.homeDir ?? os.homedir();
  const now = options.now || Date.now;
  const defaultWorkspaces = typeof options.defaultWorkspaces === 'function' ? options.defaultWorkspaces : () => [];
  const store = options.store || null;
  const mem0ProjectOf = typeof options.mem0ProjectOf === 'function' ? options.mem0ProjectOf : null;

  const cache = new Map();
  /** M9: cwd key → { main, worktree } absolute roots (Host memory only, never in a snapshot). */
  const roots = new Map();
  const pending = new Map();
  /** projectId → { name, kind, aliases } */
  const known = new Map();
  const dirty = new Set();
  let knownLoaded = false;
  const stats = { lookups: 0, gitCalls: 0 };

  const key = (cwd) => normalizePath(cwd, { platform });

  async function loadKnown() {
    if (knownLoaded || !store) {
      knownLoaded = true;
      return;
    }
    knownLoaded = true;
    try {
      const doc = await store.readKnownProjects();
      for (const [pid, info] of Object.entries(doc?.projects || {})) {
        if (!known.has(pid)) known.set(pid, { name: String(info?.name || ''), kind: String(info?.kind || ''), aliases: Array.isArray(info?.aliases) ? info.aliases.map(String) : [] });
      }
    } catch {
      // Unreadable table: start empty, it is rebuilt as directories are looked up.
    }
  }

  function canonical(identity) {
    if (!identity || identity.kind === 'git') return identity;
    for (const [pid, info] of known) {
      if (info.kind !== 'git' || !info.aliases.includes(identity.projectId)) continue;
      const aliases = [...new Set([...info.aliases, ...identity.aliases, identity.projectId])].filter((id) => id !== pid);
      return { projectId: pid, kind: 'git', name: info.name || identity.name, aliases, via: identity.kind };
    }
    return identity;
  }

  function record(identity) {
    if (!identity || identity.projectId === UNASSIGNED_ID) return;
    const prev = known.get(identity.projectId);
    const aliases = [...new Set([...(prev?.aliases || []), ...(identity.aliases || [])])].filter((id) => id !== identity.projectId);
    const next = { name: identity.name, kind: identity.kind, aliases };
    if (!prev || prev.name !== next.name || prev.kind !== next.kind || prev.aliases.length !== next.aliases.length) {
      known.set(identity.projectId, next);
      dirty.add(identity.projectId);
    }
  }

  async function defaultPaths() {
    let list = [];
    try {
      list = (await defaultWorkspaces()) || [];
    } catch {
      return [];
    }
    const out = [];
    for (const p of Array.isArray(list) ? list : []) {
      if (typeof p === 'string' && p) out.push(key(await realPath(p)));
    }
    return out;
  }

  async function lookupLocal(dir, cwd) {
    const ask = async (args) => {
      stats.gitCalls += 1;
      const answer = await git(dir, args, { timeoutMs: GIT_TIMEOUT_MS });
      return typeof answer === 'string'
        ? { stdout: answer.trim(), error: answer.trim() ? null : 'failed' }
        : { stdout: String(answer?.stdout ?? '').trim(), error: answer?.error ?? null };
    };
    const [revParse, remote] = await Promise.all([
      ask(['rev-parse', '--show-toplevel', '--git-common-dir']),
      ask(['config', '--get', 'remote.origin.url']),
    ]);
    const transient = revParse.error === 'timeout' || remote.error === 'timeout';
    const [top = '', common = ''] = revParse.error ? [] : revParse.stdout.split(/\r?\n/);
    const root = top ? await realPath(top) : '';
    const commonDir = common ? await realPath(path.isAbsolute(common) ? common : path.resolve(dir, common)) : '';
    const origin = root ? remote.stdout : '';
    const isHome = Boolean(homeDir) && key(dir) === key(homeDir);
    if (!root && isHome) return { identity: UNASSIGNED_PROJECT, transient };
    // M9 (§2.12.1 #3): checklist roots. The main worktree is the parent of a `.git`
    // common dir; a linked worktree keeps its own top level as the second place to look.
    const mainRoot = commonDir && /[\\/]\.git$/i.test(commonDir.replace(/[\\/]+$/, '')) ? path.dirname(commonDir.replace(/[\\/]+$/, '')) : root;
    roots.set(key(cwd), { main: mainRoot || dir, worktree: root || dir });
    while (roots.size > IDENTITY_CACHE_MAX) roots.delete(roots.keys().next().value);
    const found = projectIdentity({ cwd: dir, root, commonDir, origin }, { platform });
    if (!found) return { identity: null, transient };
    return { identity: { ...found, name: chipName(found.name) }, transient };
  }

  async function lookup(cwd, opts = {}) {
    stats.lookups += 1;
    const dir = await realPath(cwd);
    if ((await defaultPaths()).includes(key(dir))) return { identity: UNASSIGNED_PROJECT, transient: false };
    const mem0 = mem0ProjectOf ? mem0ProjectOf({ session: opts.session, sessionId: opts.sessionId, cwd: dir }) : null;
    if (mem0 && mem0.projectId) {
      if (mem0.projectId === UNASSIGNED_ID) {
        return { identity: UNASSIGNED_PROJECT, transient: false };
      }
      const local = await lookupLocal(dir, cwd);
      const localId = local.identity?.projectId && local.identity.projectId !== UNASSIGNED_ID
        ? local.identity.projectId
        : null;
      const mergedAliases = [...new Set([
        ...(Array.isArray(mem0.aliases) ? mem0.aliases : []),
        ...(localId && localId !== mem0.projectId ? [localId] : []),
      ])].filter((id) => id !== mem0.projectId);
      const adopted = {
        projectId: mem0.projectId,
        kind: mem0.kind || local.identity?.kind || 'cwd',
        name: chipName(mem0.name || local.identity?.name || path.basename(dir) || ''),
        aliases: mergedAliases,
      };
      return { identity: adopted, transient: local.transient };
    }
    return lookupLocal(dir, cwd);
  }

  function hit(k) {
    const entry = cache.get(k);
    if (!entry) return undefined;
    if (entry.expires <= now()) {
      cache.delete(k);
      return undefined;
    }
    cache.delete(k);
    cache.set(k, entry);
    return entry.identity;
  }

  /**
   * Project of a working directory: `{ projectId, kind, name, aliases }` (kind
   * `unassigned` for home or the DSH default workspace), or null without a usable cwd.
   * @param {string} cwd
   */
  async function resolveCwd(cwd, opts = {}) {
    if (typeof cwd !== 'string' || !cwd.trim()) return null;
    const k = key(cwd);
    const cached = hit(k);
    if (cached !== undefined && !opts?.refresh) {
      if (!mem0ProjectOf) return cached;
      const liveMem0 = mem0ProjectOf({ session: opts.session, sessionId: opts.sessionId, cwd });
      if (!liveMem0?.projectId || liveMem0.projectId === cached?.projectId) return cached;
    }
    let task = pending.get(k);
    if (!task) {
      task = (async () => {
        await loadKnown();
        let result;
        try {
          result = await lookup(cwd, opts);
        } catch {
          result = { identity: null, transient: true };
        }
        const identity = result.identity && mem0ProjectOf && mem0ProjectOf({ session: opts.session, sessionId: opts.sessionId, cwd })?.projectId === result.identity.projectId
          ? result.identity
          : canonical(result.identity);
        cache.set(k, { identity, expires: now() + (result.transient ? TRANSIENT_CACHE_MS : IDENTITY_TTL_MS) });
        while (cache.size > IDENTITY_CACHE_MAX) cache.delete(cache.keys().next().value);
        record(identity);
        return identity;
      })().finally(() => pending.delete(k));
      pending.set(k, task);
    }
    return task;
  }

  /** Cached answer only (undefined: not looked up yet). */
  function peekCwd(cwd) {
    if (typeof cwd !== 'string' || !cwd.trim()) return null;
    return hit(key(cwd));
  }

  /**
   * Synchronous project lookup using `mem0Context.projectOf`, cached `peekCwd`, or `known` aliases.
   * Never throws and runs no git or disk stat I/O.
   */
  function peekIdentity(target = {}) {
    const cwd = typeof target?.cwd === 'string' && target.cwd.trim() ? target.cwd.trim() : '';
    const cached = cwd ? hit(key(cwd)) : undefined;
    if (mem0ProjectOf) {
      const mem0 = mem0ProjectOf({ session: target?.session, sessionId: target?.sessionId, cwd: cwd || undefined });
      if (mem0 && mem0.projectId) {
        if (mem0.projectId === UNASSIGNED_ID) return UNASSIGNED_PROJECT;
        const aliases = [...new Set([
          ...(Array.isArray(mem0.aliases) ? mem0.aliases : []),
          ...(cached?.projectId && cached.projectId !== mem0.projectId && cached.projectId !== UNASSIGNED_ID ? [cached.projectId] : []),
        ])].filter((id) => id !== mem0.projectId);
        return {
          projectId: mem0.projectId,
          kind: mem0.kind || cached?.kind || 'cwd',
          name: chipName(mem0.name || cached?.name || ''),
          aliases,
        };
      }
    }
    if (cached !== undefined) return cached;
    return null;
  }

  function aliasesOf(projectId) {
    const info = known.get(projectId);
    return info?.aliases ? [...info.aliases] : [];
  }

  /** Persist new or renamed projects to `known-projects.json` (batched). */
  async function flushKnown() {
    if (!store || dirty.size === 0) return false;
    const batch = new Map([...dirty].map((pid) => [pid, known.get(pid)]));
    dirty.clear();
    try {
      await store.mutateKnownProjects((current) => {
        const projects = { ...(current?.projects || {}) };
        for (const [pid, info] of batch) {
          if (!info) continue;
          const prev = projects[pid];
          const aliases = [...new Set([...(Array.isArray(prev?.aliases) ? prev.aliases : []), ...info.aliases])];
          projects[pid] = { name: info.name, kind: info.kind, aliases, updatedAt: new Date(now()).toISOString() };
        }
        return { ...(current || {}), projects };
      });
      return true;
    } catch {
      for (const pid of batch.keys()) dirty.add(pid);
      return false;
    }
  }

  return {
    resolveCwd,
    peekCwd,
    peekIdentity,
    aliasesOf,
    flushKnown,
    knownProjects: () => new Map(known),
    /** M9: `{ main, worktree }` roots of a looked-up cwd (null before `resolveCwd`). */
    rootsOf: (cwd) => (typeof cwd === 'string' && cwd.trim() ? roots.get(key(cwd)) || null : null),
    invalidate: () => cache.clear(),
    stats,
  };
}
