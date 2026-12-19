// 0.2.3 (SPEC §5.3 / §5.6): `cache/sessions.json` holds no `cwd` and no other absolute path.
// After a restart the cwd comes back from session/list, the host header, the registry, the
// projcache or the log header (reconcile.js resolveCwd); projects, branches and the fix
// workspace stay the same, and no session drops out on the first cycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { isAbsolute, join, posix, relative, win32 } from 'node:path';
import { createSlateEngine } from '../index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { ev, fakeHost, writeProjcache, writeSessionLog } from './helpers/session-log.mjs';

const T = Date.now() - 60 * 60 * 1000;

async function withHome(fn) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-cwd-')));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

/** Fake git: every directory under `repoRoot/<name>` is a repo named <name> with an origin. */
function fakeGit(repoRoot) {
  return async (cwd, args) => {
    const rel = relative(repoRoot, cwd);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) return { stdout: '', error: 'failed' };
    const name = rel.split(/[\\/]/)[0];
    const top = join(repoRoot, name);
    if (args[0] === 'rev-parse') return { stdout: `${top}\n${join(top, '.git')}`, error: null };
    if (args[0] === 'config') return { stdout: `git@github.com:acme/${name}.git`, error: null };
    return { stdout: '', error: 'failed' };
  };
}

/**
 * A file under `dir`, joined with `dir`'s own separator rather than the platform's: on
 * Windows `path.join('/home/x', …)` gives `\\home\\x\\…`, which no real tool prints for a
 * POSIX cwd (CI 0.2.3, windows-latest).
 */
const fileIn = (dir, ...parts) => (/^[A-Za-z]:|\\/.test(dir) ? win32 : posix).join(dir, ...parts);

/** A finished turn whose check names the directory in its command and output. */
const checkedTurn = (dir) => [
  ev.user(`please test ${dir}`, 'user', T),
  ev.turnStart(1, T),
  ev.bash('c1', `cd ${dir} && npm test`, T),
  ev.result('c1', `ok ${fileIn(dir, 'test', 'a.test.js')}:3:1\n# pass 1\n# fail 0\n[exit code: 0]`, { time: T }),
  ev.assistant(`Tests pass in ${dir}.`, T),
  ev.turnEnd({ kind: 'completed' }, T + 1000),
];

/**
 * One session per cwd source, each with only that source:
 * list → session/list `cwd`; hdr → host `readHeader`; pc → projcache; log → log header;
 * reg → registry workspace.
 */
async function sourcesFixture(home) {
  const repo = (name) => join(home, 'repos', name);
  for (const n of ['List', 'Hdr', 'Pc', 'Log', 'Reg']) await mkdir(repo(n), { recursive: true });
  await writeSessionLog(home, repo('List'), 'session-list', checkedTurn(repo('List')), { headerCwd: null });
  await writeSessionLog(home, repo('Hdr'), 'session-hdr', checkedTurn(repo('Hdr')), { headerCwd: null });
  await writeSessionLog(home, repo('Pc'), 'session-pc', checkedTurn(repo('Pc')), { headerCwd: null });
  await writeProjcache(home, 'session-pc', { cwd: repo('Pc'), title: 'From projcache' });
  await writeSessionLog(home, repo('Log'), 'session-log', checkedTurn(repo('Log')));
  await writeSessionLog(home, repo('Reg'), 'session-reg', checkedTurn(repo('Reg')), { headerCwd: null });
  const item = (id, extra = {}) => ({ sessionId: id, updatedAt: T, running: false, projections: { values: { title: null } }, ...extra });
  const hostOpts = () => ({
    workspaces: [{ id: 'w-reg', path: repo('Reg'), sessionIds: ['session-reg'] }],
    list: [item('session-list', { cwd: repo('List') }), item('session-hdr'), item('session-pc'), item('session-log'), item('session-reg')],
    services: { sessionPersistence: { readHeader: async (id) => (id === 'session-hdr' ? { cwd: repo('Hdr') } : null) } },
  });
  const expected = { 'session-list': repo('List'), 'session-hdr': repo('Hdr'), 'session-pc': repo('Pc'), 'session-log': repo('Log'), 'session-reg': repo('Reg') };
  return { repo, hostOpts, expected };
}

function open(home, host) {
  return createSlateEngine(host.ctx, {
    getSettings: () => DEFAULT_SETTINGS,
    dshHome: home,
    git: fakeGit(join(home, 'repos')),
    branchOf: async () => ({ branch: 'feat/x' }),
  });
}

const view = (engine) => Object.fromEntries(engine.hub.current().sessions.map((s) => [s.id, { projectId: s.projectId, branch: s.branch }]));

/** Every string in a parsed JSON value. */
function strings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) strings(v, strings(k, out));
  return out;
}

test('sessions cache: no cwd and no absolute path in the file (test dir, home, /Users, /home, temp, drive letters)', async () => {
  await withHome(async (home) => {
    const { hostOpts } = await sourcesFixture(home);
    // Directories outside home and temp, which redaction alone leaves as they are.
    const srv = '/home/someone/work/app';
    const win = 'D:\\work\\app';
    const inHome = join(homedir(), 'slate-cwd-fixture', 'app');
    await writeSessionLog(home, srv, 'session-srv', checkedTurn(srv));
    await writeSessionLog(home, win, 'session-win', [ev.turnStart(1, T), ev.bash('c1', `cd ${win} && npm test`, T), ev.result('c1', `not ok ${win}\\test\\a.test.js\nsee d:/work/app/test/b.test.js\n[exit code: 1]`, { time: T }), ev.turnEnd({ kind: 'completed' }, T)]);
    await writeSessionLog(home, inHome, 'session-home', checkedTurn(inHome));
    const opts = hostOpts();
    for (const [id, cwd] of [['session-srv', srv], ['session-win', win], ['session-home', inHome]]) opts.list.push({ sessionId: id, updatedAt: T, cwd, projections: { values: { title: `title in ${cwd}` } } });
    const engine = open(home, fakeHost(opts));
    await engine.reconciler.run();
    await engine.reconciler.writeCache();
    const raw = await readFile(engine.store.paths.sessionsCachePath, 'utf8');
    const cache = JSON.parse(raw);
    const ids = Object.keys(cache.sessions).sort();
    assert.deepEqual(ids, ['session-hdr', 'session-home', 'session-list', 'session-log', 'session-pc', 'session-reg', 'session-srv', 'session-win']);
    for (const id of ids) assert.equal('cwd' in cache.sessions[id], false, `${id}: no cwd field`);

    const text = strings(cache).join('\n');
    for (const needle of [home, homedir(), '/Users/', '/home/', '/var/folders', '/private/', '/tmp/']) {
      assert.equal(raw.includes(needle), false, `raw cache holds ${needle}: ${raw.slice(Math.max(0, raw.indexOf(needle) - 120), raw.indexOf(needle) + 60)}`);
      assert.equal(text.includes(needle), false, `a cached string holds ${needle}`);
    }
    assert.equal(/[A-Za-z]:\\/.test(text), false, `a cached string holds a drive path: ${text.match(/.{0,40}[A-Za-z]:\\.{0,40}/)?.[0]}`);

    // The session's own directory is written as `.`; memory keeps the full text.
    const srvEv = cache.sessions['session-srv'].evidence[0];
    assert.equal(srvEv.command, 'cd . && npm test');
    assert.match(srvEv.summary, /ok \.\/test\/a\.test\.js:3:1/);
    assert.equal(cache.sessions['session-win'].evidence[0].command, 'cd . && npm test');
    // A drive cwd becomes `.` in either slash and any drive-letter case, on every platform.
    const winEv = cache.sessions['session-win'].evidence[0];
    assert.match(winEv.summary, /not ok \.\\test\\a\.test\.js/);
    assert.match(winEv.summary, /see \.\/test\/b\.test\.js/);
    assert.equal(engine.index.get('session-srv').evidence[0].command, `cd ${srv} && npm test`);
    assert.equal(engine.index.get('session-srv').cwd, srv);
    engine.dispose();
  });
});

test('restart: each cwd source gives the same project and branch, and every session is there on the first cycle', async () => {
  await withHome(async (home) => {
    const { hostOpts, expected } = await sourcesFixture(home);
    const first = open(home, fakeHost(hostOpts()));
    await first.reconciler.run();
    const before = view(first);
    for (const [id, cwd] of Object.entries(expected)) {
      const want = await first.identity.resolveCwd(cwd);
      assert.ok(before[id], `${id} shown before the restart`);
      assert.equal(before[id].projectId, want.projectId, `${id}: project of its cwd`);
      assert.notEqual(before[id].projectId, 'unassigned', id);
      assert.equal(before[id].branch, 'feat/x', id);
    }
    await first.reconciler.writeCache();
    first.dispose();

    const second = open(home, fakeHost(hostOpts()));
    await second.reconciler.run();
    const after = view(second);
    assert.deepEqual(after, before, 'first cycle after the restart');
    // The restored fingerprints held: nothing was decoded again.
    assert.equal(second.reconciler.stats.decodes, 0);
    for (const [id, cwd] of Object.entries(expected)) assert.equal(second.index.get(id).cwd, cwd, id);
    await second.reconciler.run();
    assert.deepEqual(view(second), before, 'second cycle after the restart');
    second.dispose();
  });
});

test('restart: a session whose only cwd is its projcache (not in the registry) does not drop out of the first cycle', async () => {
  await withHome(async (home) => {
    const { hostOpts, repo } = await sourcesFixture(home);
    const first = open(home, fakeHost(hostOpts()));
    await first.reconciler.run();
    await first.reconciler.writeCache();
    const pid = view(first)['session-pc'].projectId;
    first.dispose();
    const second = open(home, fakeHost(hostOpts()));
    await second.reconciler.run();
    const snap = second.hub.current();
    const s = snap.sessions.find((x) => x.id === 'session-pc');
    assert.ok(s, 'still on the board');
    assert.equal(s.projectId, pid);
    assert.equal(s.title, 'From projcache');
    assert.equal(second.index.get('session-pc').cwd, repo('Pc'));
    second.dispose();
  });
});

test('a session whose only cwd is its cold log header (not in the registry) is shown on the first cycle', async () => {
  await withHome(async (home) => {
    const { hostOpts, repo } = await sourcesFixture(home);
    const engine = open(home, fakeHost(hostOpts()));
    await engine.reconciler.run();
    const s = engine.hub.current().sessions.find((x) => x.id === 'session-log');
    assert.ok(s, 'shown on the first cycle');
    assert.equal(s.projectId, (await engine.identity.resolveCwd(repo('Log'))).projectId);
    engine.dispose();
  });
});

test('restart: fix in a new session and fix in place use the same workspace for a cold session found by its projcache', async () => {
  await withHome(async (home) => {
    const cwd = join(home, 'repos', 'Broken');
    await mkdir(cwd, { recursive: true });
    await writeSessionLog(home, cwd, 'session-err', [
      ev.turnStart(1, T),
      ev.bash('c1', 'npm test', T),
      ev.result('c1', 'not ok\n[exit code: 1]', { time: T }),
      ev.turnEnd({ kind: 'error', error: { message: 'model failed', code: 'E_MODEL' } }, T),
    ], { headerCwd: null });
    await writeProjcache(home, 'session-err', { cwd, title: 'Broken' });
    // The host header is armed only while dispatching: then dispatch.js checks the session
    // against the workspace it was given (a mismatch throws), and reconcile cannot use it.
    let armed = false;
    const mkHost = () => fakeHost({
      list: [{ sessionId: 'session-err', updatedAt: T, projections: { values: { title: null } } }],
      services: { sessionPersistence: { readHeader: async () => (armed ? { cwd } : null) } },
    });
    const fixBoth = async (engine, host) => {
      armed = true;
      try {
        const fix = await engine.endpoints.dispatchFix({ sessionId: 'session-err' });
        assert.equal(fix.sessionId, 'session-created-1');
        const here = await engine.endpoints.dispatchFixInPlace({ sessionId: 'session-err', locale: 'en' });
        assert.equal(here.sessionId, 'session-err');
      } finally {
        armed = false;
      }
      return host.state.invokes.find((r) => r.method === 'create').args.request;
    };

    const h1 = mkHost();
    const first = open(home, h1);
    await first.reconciler.run();
    assert.equal(first.hub.current().sessions.find((s) => s.id === 'session-err')?.state, 'error');
    const createdBefore = await fixBoth(first, h1);
    assert.deepEqual(createdBefore, { cwd });
    await first.reconciler.writeCache();
    first.dispose();

    const h2 = mkHost();
    const second = open(home, h2);
    await second.reconciler.run();
    assert.equal(second.hub.current().sessions.find((s) => s.id === 'session-err')?.state, 'error', 'restored from the cache');
    assert.deepEqual(await fixBoth(second, h2), createdBefore);
    second.dispose();
  });
});
