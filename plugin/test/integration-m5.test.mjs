// M5 integration: contract points between the M2 engine and the M3 / M4 Client.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSlateEngine } from '../index.js';
import { createRpcDispatcher } from '../src/rpc.js';
import { createPresence } from '../src/reconcile.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { fakeHost } from './helpers/session-log.mjs';

async function withTwoRepos(fn) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'dsh-slate-m5-')));
  const repoA = join(home, 'repos', 'alpha');
  const repoB = join(home, 'repos', 'beta');
  await mkdir(repoA, { recursive: true });
  await mkdir(repoB, { recursive: true });
  const a = { id: 'session-a', header: { cwd: repoA } };
  // Live in this process: a blank draft, a subagent, a machine-maintained session, an archived one.
  const draft = { id: 'session-draft', header: { cwd: repoB } };
  const sub = { id: 'session-sub', header: { cwd: repoB, parentSessionId: 'session-a' } };
  const machine = { id: 'session-machine', header: { cwd: repoB } };
  const gone = { id: 'session-gone', header: { cwd: repoB } };
  const host = fakeHost({
    live: [a, draft, sub, machine, gone],
    workspaces: [{ id: 'w', path: repoA, sessionIds: ['session-a'] }],
    list: [
      { sessionId: 'session-a', updatedAt: Date.now(), cwd: repoA, projections: { values: { title: 'alpha work' } } },
      { sessionId: 'session-draft', updatedAt: Date.now(), cwd: repoB, blank: true, projections: { values: {} } },
      { sessionId: 'session-sub', updatedAt: Date.now(), cwd: repoB, origin: 'subagent', parentSessionId: 'session-a', projections: { values: { title: 'helper' } } },
      { sessionId: 'session-machine', updatedAt: Date.now(), cwd: repoB, projections: { values: { title: '[dsh-mem0:delegated review] tidy' } } },
      // Listed but not live in this process (another process, or a cold session).
      { sessionId: 'session-cold', updatedAt: Date.now(), cwd: repoB, blank: true, projections: { values: {} } },
    ],
    archived: ['session-gone'],
  });
  const engine = createSlateEngine(host.ctx, {
    getSettings: () => DEFAULT_SETTINGS,
    dshHome: home,
    git: async (cwd, args) => (args[0] === 'rev-parse' ? { stdout: `${cwd}\n${cwd}/.git`, error: null } : { stdout: '', error: 'failed' }),
    branchOf: async () => ({ branch: 'main' }),
  });
  try {
    await engine.reconciler.run();
    const rpc = createRpcDispatcher({ store: engine.store, getSnapshot: () => engine.hub.current(), extraEndpoints: engine.endpoints });
    return await fn({ engine, host, rpc, home });
  } finally {
    engine.dispose();
    await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

test('resolveProject: a live blank draft resolves to its project, which stays listed with 0 sessions and shows its checklist', async () => {
  await withTwoRepos(async ({ engine, rpc, home }) => {
    const snap0 = engine.hub.current();
    assert.equal(snap0.sessions.some((s) => s.id === 'session-draft'), false, 'draft is filtered');
    const alpha = snap0.sessions.find((s) => s.id === 'session-a').projectId;

    const own = await rpc('resolveProject', { sessionId: 'session-a' });
    assert.deepEqual(own.value, { projectId: alpha, name: 'alpha', kind: own.value.kind }, 'indexed live session: its own project');

    const draft = await rpc('resolveProject', { sessionId: 'session-draft' });
    assert.equal(draft.ok, true, JSON.stringify(draft));
    assert.deepEqual(Object.keys(draft.value).sort(), ['kind', 'name', 'projectId'], 'only id, name and kind');
    assert.equal(JSON.stringify(draft.value).includes(home), false, 'no path');
    const beta = draft.value.projectId;
    assert.match(beta, /^p[0-9a-f]{16}$/);
    assert.notEqual(beta, alpha);
    assert.equal(draft.value.name, 'beta');
    const listed = engine.hub.current().projects.find((p) => p.projectId === beta);
    assert.ok(listed, 'mounted project is in the snapshot');
    assert.deepEqual(listed.counts, { attention: 0, running: 0, done: 0 });
    assert.equal(JSON.stringify(engine.hub.current()).includes('/repos/'), false, 'no paths');

    // §5.1 (new direction): the mounted 0-session project shows its checklist and hints.
    assert.equal(listed.checklist.status, 'nofile');
    assert.equal(listed.checklist.hint, 'nofile');
    assert.equal((await rpc('setGoal', { projectId: beta, text: 'Start beta' })).error.code, 'slate/unknown-endpoint');
    await writeFile(join(home, 'repos', 'beta', 'notes.md'), '# Notes\n## Plan\n- [x] a\n- [ ] b\n');
    const set = await rpc('setChecklistSource', { projectId: beta, file: 'notes.md', section: 'Plan', revision: listed.revision });
    assert.equal(set.ok, true, JSON.stringify(set));
    const ck = engine.hub.current().projects.find((p) => p.projectId === beta).checklist;
    assert.deepEqual([ck.status, ck.file, ck.section, ck.manual, ck.done, ck.total], ['ok', 'notes.md', 'Plan', true, 1, 2]);
  });
});

test('resolveProject refuses ids outside its controlled exception (§5.1): not live, subagent, machine, archived, unknown, malformed', async () => {
  await withTwoRepos(async ({ rpc }) => {
    for (const [id, why] of [
      ['session-cold', 'listed but not live in this process'],
      ['session-sub', 'subagent'],
      ['session-machine', 'machine-maintained'],
      ['session-gone', 'archived'],
      ['session-none', 'unknown'],
    ]) {
      const r = await rpc('resolveProject', { sessionId: id });
      assert.equal(r.ok, false, why);
      assert.equal(r.error.code, 'slate/session-not-found', why);
    }
    for (const bad of [{}, { sessionId: '../x' }, { sessionId: '/etc/passwd' }, { sessionId: 'x'.repeat(201) }, { sessionId: 42 }]) {
      assert.equal((await rpc('resolveProject', bad)).error.code, 'slate/invalid-params', JSON.stringify(bad).slice(0, 40));
    }
  });
});

test('presence: a stream-held window never expires; presence(visible:false) pauses it; release drops it', () => {
  let t = 0;
  const p = createPresence({ now: () => t, ttlMs: 1000 });
  const release = p.hold('win-1');
  assert.equal(p.anyVisible(), true);
  t = 10_000;
  assert.equal(p.anyVisible(), true, 'held entries outlive the TTL');
  p.set('win-1', false);
  assert.equal(p.anyVisible(), false, 'hidden page');
  t = 20_000;
  p.set('win-1', true);
  assert.equal(p.anyVisible(), true, 'shown again, still held');
  t = 30_000;
  assert.equal(p.anyVisible(), true);
  release();
  assert.equal(p.anyVisible(), false);
  assert.equal(p.size(), 0);
  // RPC-only entries still expire.
  p.set('win-2', true);
  t = 40_000;
  assert.equal(p.anyVisible(), false);
});

test('engine.onSseOpen holds presence: timers keep a visible SSE-only window past the RPC TTL', () => {
  const host = fakeHost({});
  let t = 1_000_000;
  const engine = createSlateEngine(host.ctx, { getSettings: () => DEFAULT_SETTINGS, now: () => t, dshHome: tmpdir() });
  try {
    const close = engine.onSseOpen('win-x');
    t += 10 * 60 * 1000;
    assert.equal(engine.presence.anyVisible(), true);
    close();
    assert.equal(engine.presence.anyVisible(), false);
  } finally {
    engine.dispose();
  }
});
