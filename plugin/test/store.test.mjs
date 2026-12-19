import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, open, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  acquireFileLock,
  canonicalizeWorkspacePath,
  createSlateStore,
  GOAL_CRITERIA_MAX,
  GOAL_TEXT_MAX,
  LOCK_TIMEOUT_MS,
  renameWithRetry,
  SESSIONS_CACHE_MAX_BYTES,
  STATE_SCHEMA_VERSION,
  workspaceKey,
} from '../src/store.js';

const PLUGIN_ROOT = resolve(import.meta.dirname, '..');
const PID_A = 'p0123456789abcdef';
const PID_B = 'pfedcba9876543210';

async function withTemp(prefix, fn) {
  const root = await mkdtemp(join(tmpdir(), prefix));
  try {
    return await fn(root);
  } finally {
    // Windows can report ENOTEMPTY / EPERM while just-deleted entries are still pending.
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
}

// Let every promise settle before rethrowing, so no child process is still writing
// into the temp dir while withTemp removes it (and its error does not mask the real one).
async function settleAll(promises) {
  const results = await Promise.allSettled(promises);
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
  return results.map((r) => r.value);
}

function runNode(file, args) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [file, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c.toString(); });
    child.stderr.on('data', (c) => { stderr += c.toString(); });
    child.on('exit', (code) => (code === 0 ? resolvePromise(stdout) : rejectPromise(new Error(`exit ${code}: ${stderr}`))));
  });
}

test('v3 layout: state under v3/state/projects, known-projects and cache paths; legacy dir untouched', async () => {
  await withTemp('dsh-slate-v3-layout-', async (root) => {
    const dshHome = join(root, 'home');
    const store = createSlateStore({ dshHome });
    const base = join(dshHome, 'storages', 'dsh-slate');
    assert.equal(store.paths.root, base);
    assert.equal(store.paths.projectsDir, join(base, 'v3', 'state', 'projects'));
    assert.equal(store.paths.knownProjectsPath, join(base, 'v3', 'state', 'known-projects.json'));
    assert.equal(store.paths.sessionsCachePath, join(base, 'v3', 'cache', 'sessions.json'));
    assert.equal(store.paths.legacyProjectsDir, join(base, 'projects'));

    assert.equal(await store.readProject(PID_A), null);
    const saved = await store.setGoal(PID_A, { text: '  发布 0.2.0  ', criteria: ['verify 全绿', '', '  pack 干净 '] }, { name: 'dsh-slate', kind: 'git' });
    assert.equal(saved.schemaVersion, STATE_SCHEMA_VERSION);
    assert.equal(saved.projectId, PID_A);
    assert.equal(saved.name, 'dsh-slate');
    assert.equal(saved.kind, 'git');
    assert.equal(saved.revision, 1);
    assert.deepEqual(saved.goal.criteria, ['verify 全绿', 'pack 干净']);
    assert.equal(saved.goal.text, '发布 0.2.0');
    assert.equal(saved.goal.source, 'user');
    assert.ok(saved.createdAt && saved.updatedAt);

    const disk = JSON.parse(await readFile(join(store.paths.projectsDir, `${PID_A}.json`), 'utf8'));
    assert.equal(disk.revision, 1);
    assert.equal((await store.readProject(PID_A)).goal.text, '发布 0.2.0');

    // No temp or lock files left behind; nothing written outside v3/
    assert.deepEqual((await readdir(store.paths.projectsDir)).sort(), [`${PID_A}.json`]);
    assert.deepEqual((await readdir(base)).sort(), ['v3']);

    const cleared = await store.clearGoal(PID_A, { expectedRevision: 1 });
    assert.equal(cleared.goal, null);
    assert.equal(cleared.revision, 2);
    assert.equal(cleared.createdAt, saved.createdAt);
  });
});

test('goal input is bounded (text ≤ 120, ≤ 10 criteria of ≤ 120) and invalid ids / empty text are rejected', async () => {
  await withTemp('dsh-slate-v3-bounds-', async (root) => {
    const store = createSlateStore({ dshHome: root });
    const saved = await store.setGoal(PID_A, {
      text: 'x'.repeat(300),
      criteria: Array.from({ length: 15 }, (_, i) => `${i}`.padEnd(200, 'y')),
    });
    assert.equal(saved.goal.text.length, GOAL_TEXT_MAX);
    assert.equal(saved.goal.criteria.length, GOAL_CRITERIA_MAX);
    assert.ok(saved.goal.criteria.every((c) => c.length <= 120));

    await assert.rejects(() => store.setGoal(PID_A, { text: '   ' }), { code: 'slate/invalid-params' });
    await assert.rejects(() => store.readProject('../../etc/passwd'), { code: 'slate/invalid-project' });
    await assert.rejects(() => store.setGoal('p123', { text: 'a' }), { code: 'slate/invalid-project' });
    assert.equal(await store.clearGoal(PID_B), null, 'clearing a missing project writes nothing');
    await assert.rejects(() => readFile(join(store.paths.projectsDir, `${PID_B}.json`)), { code: 'ENOENT' });
  });
});

test('AC-09: revision optimistic check — concurrent setGoal with the same revision: exactly one wins, the other gets slate/conflict', async () => {
  await withTemp('dsh-slate-v3-conflict-', async (root) => {
    const store = createSlateStore({ dshHome: root });
    await store.setGoal(PID_A, { text: 'base' });

    const results = await Promise.allSettled([
      store.setGoal(PID_A, { text: 'window A' }, { expectedRevision: 1 }),
      store.setGoal(PID_A, { text: 'window B' }, { expectedRevision: 1 }),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const bad = results.filter((r) => r.status === 'rejected');
    assert.equal(ok.length, 1);
    assert.equal(bad.length, 1);
    assert.equal(bad[0].reason.code, 'slate/conflict');
    assert.equal(bad[0].reason.currentRevision, 2);
    const final = await store.readProject(PID_A);
    assert.equal(final.revision, 2);
    assert.equal(final.goal.text, ok[0].value.goal.text);

    // A missing state counts as revision 0
    await assert.rejects(() => store.setGoal(PID_B, { text: 'x' }, { expectedRevision: 3 }), { code: 'slate/conflict' });
    assert.equal((await store.setGoal(PID_B, { text: 'x' }, { expectedRevision: 0 })).revision, 1);

    // A fresh store instance (restart) still sees the goal
    assert.equal((await createSlateStore({ dshHome: root }).readProject(PID_A)).goal.text, final.goal.text);
  });
});

test('AC-09: 64 concurrent writes across 8 processes plus 20 in-process writes lose nothing', async () => {
  await withTemp('dsh-slate-v3-conc-', async (root) => {
    const dshHome = join(root, 'home');
    const storeUrl = pathToFileURL(join(PLUGIN_ROOT, 'src', 'store.js')).href;
    const workerFile = join(root, 'worker.mjs');
    await writeFile(workerFile, `
      import { createSlateStore } from ${JSON.stringify(storeUrl)};
      const [dshHome, worker, count, projectId, lockTimeoutMs] = process.argv.slice(2);
      const store = createSlateStore({ dshHome, lockTimeoutMs: Number(lockTimeoutMs) });
      const jobs = [];
      for (let i = 0; i < Number(count); i++) {
        const id = 'p' + (Number(worker) * 1000 + i).toString(16).padStart(16, '0');
        jobs.push(store.mutateKnownProjects((cur) => ({ ...cur, projects: { ...cur.projects, [id]: { name: 'w' + worker + '-' + i, kind: 'git', aliases: [] } } })));
        jobs.push(store.mutateProject(projectId, (cur) => ({ ...(cur || {}), name: 'shared' })));
      }
      await Promise.all(jobs);
    `, 'utf8');

    const WORKERS = 8;
    const PER = 8;
    // 148 writers on one known-projects.lock: on a slow Windows runner the last waiter can sit past
    // the product's 15 s lock wait (0.3.2 main CI: slate/lock-timeout at 15.6 s, nothing lost). The
    // lock wait is widened for this test only; the "nothing lost" assertions below are unchanged.
    const LOCK_WAIT_MS = 120_000;
    const store = createSlateStore({ dshHome, lockTimeoutMs: LOCK_WAIT_MS });
    const local = Array.from({ length: 20 }, (_, i) => {
      const id = `p${(900000 + i).toString(16).padStart(16, '0')}`;
      return store.mutateKnownProjects((cur) => ({ ...cur, projects: { ...cur.projects, [id]: { name: `local-${i}`, kind: 'cwd', aliases: [] } } }));
    });
    await settleAll([
      ...Array.from({ length: WORKERS }, (_, w) => runNode(workerFile, [dshHome, String(w + 1), String(PER), PID_A, String(LOCK_WAIT_MS)])),
      ...local,
    ]);

    const known = await store.readKnownProjects();
    assert.equal(Object.keys(known.projects).length, WORKERS * PER + 20);
    assert.equal(known.revision, WORKERS * PER + 20);
    const project = await store.readProject(PID_A);
    assert.equal(project.revision, WORKERS * PER, 'every locked project write landed exactly once');
    const leftovers = (await readdir(store.paths.stateDir)).filter((n) => n.endsWith('.tmp') || n.endsWith('.lock'));
    assert.deepEqual(leftovers, []);
  });
});

test('AC-09 seam: lock wait is injectable (timeoutMs / lockTimeoutMs) and defaults to the product 15 s', async () => {
  assert.equal(LOCK_TIMEOUT_MS, 15000, 'product lock wait unchanged');
  await withTemp('dsh-slate-v3-lockwait-', async (root) => {
    const lockPath = join(root, 'held.lock');
    const release = await acquireFileLock(lockPath);
    try {
      let t0 = Date.now();
      await assert.rejects(() => acquireFileLock(lockPath, { timeoutMs: 150 }), { code: 'slate/lock-timeout' });
      assert.ok(Date.now() - t0 < 5000, 'acquireFileLock honours options.timeoutMs');

      const store = createSlateStore({ dshHome: root, lockTimeoutMs: 150 });
      const held = await acquireFileLock(store.paths.knownProjectsLockPath);
      try {
        t0 = Date.now();
        await assert.rejects(() => store.mutateKnownProjects((cur) => cur), { code: 'slate/lock-timeout' });
        assert.ok(Date.now() - t0 < 5000, 'createSlateStore passes lockTimeoutMs to its locks');
      } finally {
        await held();
      }
    } finally {
      await release();
    }
  });
});

test('cross-process revision conflict: a stale writer in another process gets slate/conflict', async () => {
  await withTemp('dsh-slate-v3-xconflict-', async (root) => {
    const store = createSlateStore({ dshHome: root });
    await store.setGoal(PID_A, { text: 'v1' });
    const workerFile = join(root, 'stale.mjs');
    await writeFile(workerFile, `
      import { createSlateStore } from ${JSON.stringify(pathToFileURL(join(PLUGIN_ROOT, 'src', 'store.js')).href)};
      const store = createSlateStore({ dshHome: process.argv[2] });
      try { await store.setGoal(${JSON.stringify(PID_A)}, { text: 'stale' }, { expectedRevision: 1 }); console.log('ok'); }
      catch (e) { console.log(e.code); }
    `, 'utf8');
    await store.setGoal(PID_A, { text: 'v2' }, { expectedRevision: 1 });
    assert.equal((await runNode(workerFile, [root])).trim(), 'slate/conflict');
    assert.equal((await store.readProject(PID_A)).goal.text, 'v2');
  });
});

test('lock: stale lock of a dead pid is evicted; updater errors reject cleanly and the queue stays healthy', async () => {
  await withTemp('dsh-slate-v3-lock-', async (root) => {
    const store = createSlateStore({ dshHome: root });
    await mkdir(store.paths.projectsDir, { recursive: true });
    await writeFile(join(store.paths.projectsDir, `${PID_A}.lock`), JSON.stringify({ pid: 999999, ts: Date.now() }));
    const started = Date.now();
    await store.setGoal(PID_A, { text: 'after stale lock' });
    assert.ok(Date.now() - started < 5000);

    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      await assert.rejects(() => store.mutateProject(PID_A, () => { throw new Error('simulated failure'); }), /simulated failure/);
      const next = await store.setGoal(PID_A, { text: 'still writable' });
      assert.equal(next.revision, 2);
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(unhandled.length, 0);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }

    // Live lock holder blocks until released
    const lockPath = join(root, 'x.lock');
    const release = await acquireFileLock(lockPath);
    let second = false;
    const waiter = acquireFileLock(lockPath).then((r) => { second = true; return r; });
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(second, false);
    await release();
    await (await waiter)();
  });
});

test('lock: a waiter that read a released lock of an exited holder never evicts the live lock that replaced it', async () => {
  await withTemp('dsh-slate-v3-evict-race-', async (root) => {
    const lockPath = join(root, 'k.lock');
    // L1: the lock of a holder that has released it and exited (its pid is dead now).
    await writeFile(lockPath, JSON.stringify({ pid: 999999, ts: Date.now() }));
    let liveRelease = null;
    let swapped = false;
    const fs = {
      open: async (path, flags, mode) => {
        const handle = await open(path, flags, mode);
        if (!swapped && path === lockPath && flags === 'r') {
          // The waiter now holds a handle to L1. Before it reads, L1 is released and a
          // live holder takes the path (L2), exactly the interleaving seen on CI.
          swapped = true;
          await rm(lockPath);
          liveRelease = await acquireFileLock(lockPath);
        }
        return handle;
      },
    };
    let acquired = false;
    const waiter = acquireFileLock(lockPath, { fs }).then((release) => { acquired = true; return release; });
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(swapped, true);
    assert.equal(acquired, false, 'the waiter must keep waiting for the live holder');
    assert.equal(JSON.parse(await readFile(lockPath, 'utf8')).pid, process.pid, 'live lock L2 still in place');
    await liveRelease();
    await (await waiter)();
    assert.deepEqual(await readdir(root), [], 'no lock or eviction guard left behind');
  });
});

test('lock: a late release never deletes a lock another holder took after it', async () => {
  await withTemp('dsh-slate-v3-late-release-', async (root) => {
    const lockPath = join(root, 'k.lock');
    const release = await acquireFileLock(lockPath);
    // Our lock was evicted as stale and another holder now owns the path.
    await rm(lockPath);
    const other = await acquireFileLock(lockPath);
    await release();
    assert.equal(JSON.parse(await readFile(lockPath, 'utf8')).pid, process.pid, 'the other holder keeps its lock');
    await other();
    assert.deepEqual(await readdir(root), []);
  });
});

test('sessions cache: unlocked atomic write, cacheVersion mismatch / corrupt / oversized are discarded', async () => {
  await withTemp('dsh-slate-v3-cache-', async (root) => {
    const store = createSlateStore({ dshHome: root });
    assert.equal(await store.readSessionsCache(1), null);
    const res = await store.writeSessionsCache({ cacheVersion: 1, sessions: [{ id: 'ses_1' }] });
    assert.equal(res.written, true);
    assert.deepEqual((await store.readSessionsCache(1)).sessions, [{ id: 'ses_1' }]);
    assert.equal(await store.readSessionsCache(2), null);

    await writeFile(store.paths.sessionsCachePath, '{not json');
    assert.equal(await store.readSessionsCache(1), null);

    const big = await store.writeSessionsCache({ cacheVersion: 1, blob: 'x'.repeat(SESSIONS_CACHE_MAX_BYTES) });
    assert.equal(big.written, false);
    await assert.rejects(() => store.writeSessionsCache({ sessions: [] }), { code: 'slate/invalid-params' });

    // Last writer wins under concurrency, file stays parseable, no temp files
    await settleAll(Array.from({ length: 30 }, (_, i) => store.writeSessionsCache({ cacheVersion: 1, n: i })));
    const final = await store.readSessionsCache(1);
    assert.ok(Number.isInteger(final.n));
    const dir = await readdir(join(store.paths.root, 'v3', 'cache'));
    assert.deepEqual(dir, ['sessions.json']);
    assert.equal((await readdir(store.paths.stateDir).catch(() => [])).length, 0, 'cache writes take no state lock');
  });
});

test('renameWithRetry: transient Windows EPERM / EACCES / EBUSY are retried within a bounded total; POSIX and other codes fail at once', async () => {
  const flaky = (codes) => {
    const calls = [];
    return {
      calls,
      rename: async (from, to) => {
        calls.push([from, to]);
        const code = codes.shift();
        if (code) throw Object.assign(new Error(`${code}: rename`), { code });
      },
    };
  };

  const win = flaky(['EPERM', 'EACCES', 'EBUSY', 'EPERM']);
  await renameWithRetry('a.tmp', 'a.json', { platform: 'win32', rename: win.rename });
  assert.equal(win.calls.length, 5);
  assert.deepEqual(win.calls[4], ['a.tmp', 'a.json']);

  const posix = flaky(['EPERM']);
  await assert.rejects(() => renameWithRetry('a.tmp', 'a.json', { platform: 'darwin', rename: posix.rename }), { code: 'EPERM' });
  assert.equal(posix.calls.length, 1);

  const other = flaky(['ENOENT']);
  await assert.rejects(() => renameWithRetry('a.tmp', 'a.json', { platform: 'win32', rename: other.rename }), { code: 'ENOENT' });
  assert.equal(other.calls.length, 1);

  const stuck = flaky(Array(10000).fill('EPERM'));
  const started = Date.now();
  await assert.rejects(() => renameWithRetry('a.tmp', 'a.json', { platform: 'win32', rename: stuck.rename, maxMs: 150 }), { code: 'EPERM' });
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 1000, `gave up after ${elapsed} ms`);
  assert.ok(stuck.calls.length > 1 && stuck.calls.length < 50, `${stuck.calls.length} attempts`);
});

test('acquireFileLock: Windows EPERM / EACCES / EBUSY on a delete-pending lock wait like a held lock; release retries them', async () => {
  await withTemp('dsh-slate-v3-winlock-', async (root) => {
    const lockPath = join(root, 'p.lock');
    const pending = (codes) => {
      const calls = { open: 0, rm: 0 };
      const rmCodes = [...(codes.rm || [])];
      const openCodes = [...(codes.open || [])];
      return {
        calls,
        fs: {
          open: async (...args) => {
            calls.open += 1;
            const code = openCodes.shift();
            if (code) throw Object.assign(new Error(`${code}: open`), { code });
            return open(...args);
          },
          rm: async (...args) => {
            calls.rm += 1;
            const code = rmCodes.shift();
            if (code) throw Object.assign(new Error(`${code}: unlink`), { code });
            return rm(...args);
          },
        },
      };
    };

    // Windows: three busy opens, then the lock is taken; release retries a busy unlink.
    const win = pending({ open: ['EPERM', 'EACCES', 'EBUSY'], rm: ['EPERM', 'EBUSY'] });
    const release = await acquireFileLock(lockPath, { platform: 'win32', fs: win.fs });
    assert.equal(win.calls.open, 4);
    assert.equal(JSON.parse(await readFile(lockPath, 'utf8')).pid, process.pid);
    await release();
    assert.equal(win.calls.rm, 3);
    assert.deepEqual(await readdir(root), [], 'lock removed after the busy unlinks');

    // POSIX: EPERM is a real error.
    const posix = pending({ open: ['EPERM'] });
    await assert.rejects(() => acquireFileLock(lockPath, { platform: 'darwin', fs: posix.fs }), { code: 'EPERM' });
    assert.equal(posix.calls.open, 1);

    // Windows: other codes still fail at once.
    const other = pending({ open: ['ENOSPC'] });
    await assert.rejects(() => acquireFileLock(lockPath, { platform: 'win32', fs: other.fs }), { code: 'ENOSPC' });
    assert.equal(other.calls.open, 1);
  });
});

test('canonicalizeWorkspacePath + workspaceKey keep legacy keys stable across symlink aliases; legacy reads are read-only', async () => {
  await withTemp('dsh-slate-v3-legacy-', async (root) => {
    const ws = join(root, 'ws');
    const link = join(root, 'ws-link');
    await mkdir(ws);
    await symlink(ws, link);
    assert.equal(workspaceKey(canonicalizeWorkspacePath(link)), workspaceKey(canonicalizeWorkspacePath(ws)));
    assert.match(workspaceKey(canonicalizeWorkspacePath(ws)), /^[0-9a-f]{24}$/);

    const store = createSlateStore({ dshHome: root });
    assert.equal(await store.readLegacyRaw(workspaceKey(canonicalizeWorkspacePath(ws))), null);
    const key = workspaceKey(canonicalizeWorkspacePath(ws));
    await mkdir(store.paths.legacyProjectsDir, { recursive: true });
    await writeFile(join(store.paths.legacyProjectsDir, `${key}.json`), JSON.stringify({ schemaVersion: 1, workspacePath: ws }));
    await writeFile(join(store.paths.legacyProjectsDir, 'not-a-key.json'), '{}');
    await writeFile(join(store.paths.legacyProjectsDir, `${'a'.repeat(24)}.json`), '{broken');
    assert.equal((await store.readLegacyRaw(key)).workspacePath, ws);
    await assert.rejects(() => store.readLegacyRaw('a'.repeat(24)), { code: 'slate/legacy-corrupt' });
    assert.equal(await store.readLegacyRaw('b'.repeat(24)), null);
    await assert.rejects(() => store.readLegacyRaw('../x'), { code: 'slate/invalid-params' });
  });
});
