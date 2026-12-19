import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  collectLegacyRecords,
  compactCommandTitle,
  ensureProjectState,
  migrateProjects,
  normalizeAcceptanceCriteria,
  normalizeProject,
  planProjectMigration,
  readLegacyRecord,
  selectLegacyGoal,
  sessionLabel,
  shortHash,
} from '../src/legacy.js';
import { canonicalizeWorkspacePath, createSlateStore, workspaceKey } from '../src/store.js';

const PID = 'p0123456789abcdef';

function v1Project(workspacePath, overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'proj-legacy001',
    workspacePath,
    goal: 'v1 遗留项目',
    acceptanceCriteria: ['兼容读取'],
    manualOverrides: { goal: false, acceptanceCriteria: false },
    sessionGoal: 'v1 遗留项目',
    sessionAcceptanceCriteria: ['兼容读取'],
    tasks: [
      {
        id: 'task-v1-1',
        title: '旧任务标题',
        priority: 'P1',
        workStatus: 'in_progress',
        progressEstimate: 50,
        nextDeliverable: '升级存储',
        sessionIds: ['session-v1legacy'],
        primarySessionId: 'session-v1legacy',
        userVerified: false,
        manualOverrides: { priority: false, progressEstimate: false, nextDeliverable: false },
        createdAt: '2026-11-20T01:00:00.000Z',
        updatedAt: '2026-11-20T01:00:00.000Z',
      },
      {
        id: 'task-v1-2',
        title: '已验收任务',
        priority: 'P0',
        workStatus: 'done',
        sessionIds: ['session-v1legacy'],
        createdAt: '2026-11-20T01:00:00.000Z',
      },
    ],
    checks: [
      { id: 'chk-1', taskId: 'task-v1-2', title: 'unit', state: 'passed', verifiedBy: 'evidence', command: `cd ${workspacePath} && npm test`, exitCode: 0 },
      { id: 'chk-2', taskId: 'task-v1-1', title: 'e2e', state: 'failed', command: `node ${workspacePath}/scripts/e2e.mjs`, exitCode: 1 },
    ],
    issues: [
      { id: 'iss-1', severity: 'P1', title: '移动端布局错位', detail: `见 ${workspacePath}/src/app.css`, status: 'open' },
      { id: 'iss-2', severity: 'P2', title: '旧问题', status: 'resolved' },
    ],
    reportEvents: [],
    activity: ['你更新了项目目标与验收标准'],
    revision: 4,
    createdAt: '2026-11-20T01:00:00.000Z',
    updatedAt: '2026-11-20T01:00:00.000Z',
    ...overrides,
  };
}

function v2Project(workspacePath, overrides = {}) {
  return {
    ...v1Project(workspacePath),
    schemaVersion: 2,
    observedExecutions: [{ id: 'obs-1', sessionId: 's', command: 'npm test', status: 'passed', exitCode: 0, outputRef: 'outputs/x/y.txt' }],
    activityEntries: [{ text: 'x', kind: 'goal_updated', params: {} }],
    ...overrides,
  };
}

async function sha256(file) {
  return createHash('sha256').update(await readFile(file)).digest('hex');
}

async function setup(prefix) {
  const root = await mkdtemp(join(tmpdir(), prefix));
  const dshHome = join(root, 'home');
  const store = createSlateStore({ dshHome });
  await mkdir(store.paths.legacyProjectsDir, { recursive: true });
  const writeLegacy = async (ws, body) => {
    await mkdir(ws, { recursive: true });
    const key = workspaceKey(canonicalizeWorkspacePath(ws));
    const file = join(store.paths.legacyProjectsDir, `${key}.json`);
    await writeFile(file, typeof body === 'string' ? body : `${JSON.stringify(body, null, 2)}\n`);
    return { key, file };
  };
  return { root, store, writeLegacy, cleanup: () => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) };
}

test('retained helpers moved verbatim: shortHash, sessionLabel, normalizeAcceptanceCriteria, compactCommandTitle', () => {
  assert.match(shortHash('abc'), /^[0-9a-f]{12}$/);
  assert.equal(sessionLabel('session-1234567890'), '#12345678');
  assert.equal(sessionLabel(''), '');
  assert.deepEqual(normalizeAcceptanceCriteria('- 一\n2. 二；三'), ['一', '二', '三']);
  assert.deepEqual(normalizeAcceptanceCriteria([' a ', '', 'b']), ['a', 'b']);
  assert.equal(compactCommandTitle('short'), 'short');
  assert.ok(compactCommandTitle('npm run test -- '.repeat(10)).endsWith('…'));
});

test('v1 and v2 records read losslessly without mutating input; unreadable shapes return null', () => {
  const raw1 = v1Project('/tmp/legacy-v1');
  const before = JSON.stringify(raw1);
  const n1 = readLegacyRecord(raw1);
  assert.equal(n1.schemaVersion, 1);
  assert.equal(n1.goal, 'v1 遗留项目');
  assert.deepEqual(n1.observedExecutions, []);
  assert.equal(n1.tasks[0].origin, 'session');
  assert.equal(n1.activityEntries[0].kind, 'goal_updated');
  assert.equal(JSON.stringify(raw1), before, 'input must not be mutated');

  const n2 = readLegacyRecord(v2Project('/tmp/legacy-v2'));
  assert.equal(n2.schemaVersion, 2);
  assert.equal(n2.observedExecutions.length, 1);

  assert.equal(normalizeProject(raw1, { upgradeSchema: true }).schemaVersion, 2);
  for (const bad of [null, [], 'x', 42, {}, { workspacePath: '' }, { workspacePath: 5 }]) {
    assert.equal(readLegacyRecord(bad), null);
  }
  // Odd but parseable fields never throw
  assert.ok(readLegacyRecord({ workspacePath: '/x', tasks: 'nope', checks: null, revision: 'NaN' }));
});

test('selectLegacyGoal: manual-override files win (newest updatedAt), else newest non-empty goal; criteria follow the file', () => {
  const rec = (key, goal, updatedAt, manual, criteria = []) => ({
    key,
    project: readLegacyRecord({ schemaVersion: 1, workspacePath: `/w/${key}`, goal, acceptanceCriteria: criteria, manualOverrides: { goal: manual }, updatedAt }),
  });
  assert.equal(selectLegacyGoal([]), null);
  assert.equal(selectLegacyGoal([rec('a', '', '2026-11-27T00:00:00Z', true)]), null);

  const picked = selectLegacyGoal([
    rec('a', '自动新', '2026-11-27T00:00:00Z', false, ['auto']),
    rec('b', '手工旧', '2026-11-01T00:00:00Z', true, ['m-old']),
    rec('c', '手工新', '2026-11-10T00:00:00Z', true, ['m-new', '  ']),
    rec('d', '', '2026-11-28T00:00:00Z', true),
  ]);
  assert.deepEqual(picked, { key: 'c', schemaVersion: 1, text: '手工新', criteria: ['m-new'] });

  const auto = selectLegacyGoal([
    rec('a', '较旧', '2026-11-01T00:00:00Z', false, ['x']),
    rec('b', '较新', '2026-11-20T00:00:00Z', false, ['y']),
  ]);
  assert.equal(auto.text, '较新');
  assert.deepEqual(auto.criteria, ['y']);

  const long = selectLegacyGoal([rec('z', 'g'.repeat(400), '2026-11-01T00:00:00Z', true, Array.from({ length: 20 }, () => 'c'.repeat(300)))]);
  assert.equal(long.text.length, 120);
  assert.equal(long.criteria.length, 10);
  assert.ok(long.criteria.every((c) => c.length === 120));
});

test('planProjectMigration is pure and marks source: legacy with migratedFrom', () => {
  const records = [{ key: 'k'.repeat(24), project: readLegacyRecord(v1Project('/w/a', { manualOverrides: { goal: true } })) }];
  const now = '2026-11-28T00:00:00.000Z';
  const plan = planProjectMigration({ projectId: PID, records, meta: { name: 'dsh-slate', kind: 'git' }, now });
  assert.deepEqual(plan.goal, { text: 'v1 遗留项目', criteria: ['兼容读取'], source: 'legacy', updatedAt: now });
  assert.deepEqual(plan.migratedFrom, [{ legacyKey: 'k'.repeat(24), schemaVersion: 1, at: now }]);
  assert.equal(plan.name, 'dsh-slate');
  assert.equal(plan.kind, 'git');
  const empty = planProjectMigration({ projectId: PID, records: [], now });
  assert.equal(empty.goal, null);
  assert.deepEqual(empty.migratedFrom, []);
});

test('AC-10: ensureProjectState migrates v1+v2 across worktrees, leaves legacy files byte-identical, and runs once', async () => {
  const { root, store, writeLegacy, cleanup } = await setup('dsh-slate-legacy-migrate-');
  try {
    const wtMain = join(root, 'repo');
    const wtFeature = join(root, 'repo-feature');
    const wtLink = join(root, 'repo-link');
    const a = await writeLegacy(wtMain, v1Project(wtMain, { goal: '主仓目标', acceptanceCriteria: ['A1'], manualOverrides: { goal: true }, updatedAt: '2026-11-01T00:00:00.000Z' }));
    const b = await writeLegacy(wtFeature, v2Project(wtFeature, { goal: '分支目标（自动）', acceptanceCriteria: ['B1'], manualOverrides: { goal: false }, updatedAt: '2026-11-25T00:00:00.000Z' }));
    await symlink(wtMain, wtLink);
    await writeFile(join(store.paths.legacyProjectsDir, `${'f'.repeat(24)}.json`), '{corrupt');
    const legacyOutputs = join(store.paths.root, 'outputs', a.key);
    await mkdir(legacyOutputs, { recursive: true });
    await writeFile(join(legacyOutputs, 'chk-1.txt'), 'old output');

    const hashes = { a: await sha256(a.file), b: await sha256(b.file) };
    const mtimes = { a: (await stat(a.file)).mtimeMs, b: (await stat(b.file)).mtimeMs };
    const debug = [];

    const first = await ensureProjectState(
      store,
      { projectId: PID, workspacePaths: [wtLink, wtFeature, join(root, 'never-existed')], name: 'repo', kind: 'git' },
      { logger: { debug: (m) => debug.push(m) } }
    );
    assert.equal(first.created, true);
    assert.equal(first.migrated, true);
    assert.equal(first.project.goal.text, '主仓目标', 'manual override wins over a newer automatic goal');
    assert.deepEqual(first.project.goal.criteria, ['A1']);
    assert.equal(first.project.goal.source, 'legacy');
    assert.equal(first.project.migratedFrom[0].legacyKey, a.key);
    assert.equal(first.project.migratedFrom[0].schemaVersion, 1);
    assert.equal(first.project.revision, 1);
    assert.equal(first.project.name, 'repo');

    // Legacy files untouched: same bytes, same mtime, nothing moved or deleted
    assert.equal(await sha256(a.file), hashes.a);
    assert.equal(await sha256(b.file), hashes.b);
    assert.equal((await stat(a.file)).mtimeMs, mtimes.a);
    assert.equal((await stat(b.file)).mtimeMs, mtimes.b);
    assert.equal(await readFile(join(legacyOutputs, 'chk-1.txt'), 'utf8'), 'old output');
    assert.equal((await readdir(store.paths.legacyProjectsDir)).length, 3);

    // Once only: a later user goal is never replaced by a second migration
    await store.setGoal(PID, { text: '用户新目标' }, { expectedRevision: 1 });
    const again = await ensureProjectState(store, { projectId: PID, workspacePaths: [wtMain, wtFeature] });
    assert.equal(again.created, false);
    assert.equal(again.project.goal.text, '用户新目标');
    assert.equal(again.project.goal.source, 'user');
    assert.equal(await sha256(a.file), hashes.a);

    // Concurrent first-time creation still writes exactly once
    const PID2 = 'pabcdefabcdefabcd';
    const racers = await Promise.all(Array.from({ length: 8 }, () => ensureProjectState(store, { projectId: PID2, workspacePaths: [wtFeature] })));
    assert.equal(racers.filter((r) => r.created).length, 1);
    assert.equal((await store.readProject(PID2)).revision, 1);
    assert.equal((await store.readProject(PID2)).goal.text, '分支目标（自动）');
  } finally {
    await cleanup();
  }
});

test('migration without legacy files creates an empty state; corrupt legacy file is skipped with a debug line', async () => {
  const { root, store, writeLegacy, cleanup } = await setup('dsh-slate-legacy-empty-');
  try {
    const ws = join(root, 'broken');
    const { key } = await writeLegacy(ws, '{"workspacePath": ');
    const debug = [];
    const records = await collectLegacyRecords(store, [ws], { logger: { debug: (m) => debug.push(m) } });
    assert.deepEqual(records, []);
    assert.equal(debug.length, 1, 'JSON parse failure logs one debug line');
    await writeFile(join(store.paths.legacyProjectsDir, `${key}.json`), '{"foo": 1}');
    await collectLegacyRecords(store, [ws], { logger: { debug: (m) => debug.push(m) } });
    assert.equal(debug.length, 2, 'shape failure logs one debug line');
    assert.ok(debug.every((m) => !m.includes(root)), 'debug lines carry no absolute path');

    const res = await migrateProjects(store, new Map([[PID, [ws]], ['bad-id', [ws]]]));
    assert.equal(res[PID].created, true);
    assert.equal(res[PID].migrated, false);
    assert.equal(res[PID].project.goal, null);
    assert.equal(res['bad-id'].error, 'slate/invalid-project');
  } finally {
    await cleanup();
  }
});
