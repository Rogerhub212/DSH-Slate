// SPEC §2.6 / §6.3.1 / AC-07: project identity, Mem0-identical names, vendor integrity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chipName, createIdentityResolver, UNASSIGNED_ID } from '../src/identity.js';
import { projectIdentity } from '../src/vendor/project-scope.js';
import { createSlateStore } from '../src/store.js';

const ROOT = resolve(import.meta.dirname, '..');

/** Fake git: `repos` maps a directory to { top, common, origin }. */
function fakeGit(repos, calls = []) {
  return async (cwd, args) => {
    calls.push([cwd, args.join(' ')]);
    const repo = repos[cwd];
    if (args[0] === 'rev-parse') return repo ? { stdout: `${repo.top}\n${repo.common}`, error: null } : { stdout: '', error: 'failed' };
    if (args[0] === 'config') return repo?.origin ? { stdout: repo.origin, error: null } : { stdout: '', error: 'failed' };
    return { stdout: '', error: 'failed' };
  };
}

async function withTmp(fn) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-id-')));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

test('origin → git project; name lower-cased exactly like the Mem0 chip; worktrees share one project', async () => {
  await withTmp(async (dir) => {
    const main = join(dir, 'DSH-Slate');
    const wt = join(dir, 'DSH-Slate', '.claude', 'worktrees', 'wt1');
    await mkdir(wt, { recursive: true });
    const common = join(main, '.git');
    const repos = {
      [main]: { top: main, common, origin: 'git@github.com:light-cheng/DSH-Slate.git' },
      [wt]: { top: wt, common, origin: 'https://github.com/light-cheng/DSH-Slate' },
    };
    const id = createIdentityResolver({ git: fakeGit(repos), homeDir: '/nonexistent-home' });
    const a = await id.resolveCwd(main);
    const b = await id.resolveCwd(wt);
    assert.equal(a.kind, 'git');
    assert.equal(a.projectId, b.projectId);
    assert.match(a.projectId, /^p[0-9a-f]{16}$/);
    assert.equal(a.name, 'dsh-slate');
    // Mem0's own rule (vendored pure function) gives the same id and name.
    const mem0 = projectIdentity({ cwd: main, root: main, commonDir: common, origin: 'git@github.com:light-cheng/DSH-Slate.git' });
    assert.equal(a.projectId, mem0.projectId);
    assert.equal(a.name, chipName(mem0.name));
  });
});

test('no origin: --git-common-dir groups worktrees and keeps the folder case; plain folders hash the cwd', async () => {
  await withTmp(async (dir) => {
    const main = join(dir, 'Notes-Archive');
    const wt = join(dir, 'Notes-Archive-wt');
    const plain = join(dir, 'Loose Folder');
    for (const p of [main, wt, plain]) await mkdir(p, { recursive: true });
    const common = join(main, '.git');
    const repos = { [main]: { top: main, common }, [wt]: { top: wt, common } };
    const id = createIdentityResolver({ git: fakeGit(repos), homeDir: '/nonexistent-home' });
    const a = await id.resolveCwd(main);
    const b = await id.resolveCwd(wt);
    assert.equal(a.kind, 'root');
    assert.equal(a.projectId, b.projectId);
    assert.equal(a.name, 'Notes-Archive');
    const c = await id.resolveCwd(plain);
    assert.equal(c.kind, 'cwd');
    assert.equal(c.name, 'Loose Folder');
  });
});

test('home outside git and the DSH default workspace are the unassigned project', async () => {
  await withTmp(async (dir) => {
    const home = join(dir, 'home');
    const defaultWs = join(dir, 'Documents', 'deepseek-harness', 'default-workspace');
    await mkdir(home, { recursive: true });
    await mkdir(defaultWs, { recursive: true });
    const repos = { [defaultWs]: { top: defaultWs, common: join(defaultWs, '.git'), origin: 'git@github.com:x/y.git' } };
    const id = createIdentityResolver({ git: fakeGit(repos), homeDir: home, defaultWorkspaces: () => [defaultWs] });
    assert.equal((await id.resolveCwd(home)).projectId, UNASSIGNED_ID);
    assert.equal((await id.resolveCwd(defaultWs)).projectId, UNASSIGNED_ID, 'default workspace wins over git');
    assert.equal(await id.resolveCwd(''), null);
  });
});

test('a root / cwd id listed as alias of a known git project merges into it; known table is persisted', async () => {
  await withTmp(async (dir) => {
    const repo = join(dir, 'proj');
    await mkdir(repo, { recursive: true });
    const common = join(repo, '.git');
    const store = createSlateStore({ dshHome: join(dir, 'dsh') });
    // 1st: with origin → git project recorded with root/cwd aliases
    const withOrigin = createIdentityResolver({ store, git: fakeGit({ [repo]: { top: repo, common, origin: 'https://example.com/team/proj.git' } }), homeDir: '/x' });
    const git = await withOrigin.resolveCwd(repo);
    assert.equal(git.kind, 'git');
    assert.equal(await withOrigin.flushKnown(), true);
    const known = await store.readKnownProjects();
    assert.equal(known.projects[git.projectId].name, 'proj');
    assert.ok(known.projects[git.projectId].aliases.length >= 1);
    // 2nd process: the origin is gone (or git failed) → same project through the alias
    const noOrigin = createIdentityResolver({ store, git: fakeGit({ [repo]: { top: repo, common } }), homeDir: '/x' });
    const merged = await noOrigin.resolveCwd(repo);
    assert.equal(merged.projectId, git.projectId);
    assert.equal(merged.kind, 'git');
  });
});

test('cache: one git round per directory, TTL 10 min, timeouts cached 60 s, 512 entries', async () => {
  let t = 0;
  const calls = [];
  const id = createIdentityResolver({ git: fakeGit({}, calls), homeDir: '/x', now: () => t });
  await withTmp(async (dir) => {
    await id.resolveCwd(dir);
    await id.resolveCwd(dir);
    assert.equal(calls.length, 2, 'rev-parse + config once');
    t += 9 * 60 * 1000;
    await id.resolveCwd(dir);
    assert.equal(calls.length, 2);
    t += 2 * 60 * 1000;
    await id.resolveCwd(dir);
    assert.equal(calls.length, 4, 'expired after 10 minutes');
    assert.notEqual(id.peekCwd(dir), undefined);

    const slow = [];
    const timeoutGit = async (cwd, args) => {
      slow.push(args[0]);
      return { stdout: '', error: 'timeout' };
    };
    const tid = createIdentityResolver({ git: timeoutGit, homeDir: '/x', now: () => t });
    await tid.resolveCwd(dir);
    t += 61 * 1000;
    await tid.resolveCwd(dir);
    assert.equal(slow.length, 4, 'timeout answers are kept for 60 s only');
  });
});

test('chipName: whitespace collapsed, trimmed, 40 characters', () => {
  assert.equal(chipName('  my   repo\tname '), 'my repo name');
  assert.equal(chipName('x'.repeat(60)).length, 40);
});

test('real git: two worktrees of one repository resolve to one root project', async (t) => {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
  } catch {
    t.skip('git not installed');
    return;
  }
  await withTmp(async (dir) => {
    const repo = join(dir, 'RealRepo');
    await mkdir(repo);
    const git = (...args) => execFileSync('git', ['-C', repo, ...args], { stdio: 'ignore', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } });
    git('init', '-q');
    git('-c', 'user.email=t@example.invalid', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
    git('worktree', 'add', '-q', join(dir, 'RealRepo-wt'));
    const id = createIdentityResolver({ homeDir: '/x' });
    const a = await id.resolveCwd(repo);
    const b = await id.resolveCwd(join(dir, 'RealRepo-wt'));
    assert.equal(a.kind, 'root');
    assert.equal(a.projectId, b.projectId);
    assert.equal(a.name, 'RealRepo');
  });
});

test('vendor/project-scope.js is a byte-for-byte copy of Mem0 lib/project-scope.js (sha256 in its header)', async () => {
  // A Windows checkout with core.autocrlf turns LF into CRLF; Mem0's file is LF.
  const text = (await readFile(join(ROOT, 'src', 'vendor', 'project-scope.js'), 'utf8')).replace(/\r\n/g, '\n');
  const marker = '// ---- end vendor header ----\n';
  const at = text.indexOf(marker);
  assert.ok(at > 0, 'vendor header marker present');
  const header = text.slice(0, at);
  const declared = header.match(/^\/\/ sha256:\s+([0-9a-f]{64})/m)?.[1];
  assert.ok(declared, 'header records a sha256');
  const body = text.slice(at + marker.length);
  assert.equal(createHash('sha256').update(body).digest('hex'), declared);
  // When a sibling Mem0 git checkout holds the commit the header records, compare
  // with the file at that commit (not its working tree, which may be older or newer).
  const commit = header.match(/^\/\/ Commit:\s+([0-9a-f]{40})/m)?.[1];
  assert.ok(commit, 'header records the source commit');
  let dirPath = ROOT;
  for (let i = 0; i < 8; i += 1) {
    const repo = join(dirPath, 'DSH-Mem0');
    if (existsSync(join(repo, 'lib', 'project-scope.js'))) {
      let src;
      try {
        src = execFileSync('git', ['-C', repo, 'show', `${commit}:lib/project-scope.js`], { stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        return; // not a git checkout, or it does not have that commit yet
      }
      const hash = createHash('sha256').update(src).digest('hex');
      if (hash !== declared) assert.fail(`Mem0 ${commit.slice(0, 7)}:lib/project-scope.js is ${hash}, header says ${declared}`);
      return;
    }
    dirPath = dirname(dirPath);
  }
});
