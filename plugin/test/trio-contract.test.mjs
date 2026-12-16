// Three-plugin contract check (SPEC §3.1 rules 3 and 5, user 2026-12-12): the real service
// objects of DSH-Strata (`strataBudget`) and DSH-Mem0 (`mem0Context`, `mem0Recall`) read by the
// real reader tables of all three plugins, in one host context. No DSH, no network, no files
// outside a temporary DSH_HOME.
//
// Needs checkouts of DSH-Strata and DSH-Mem0. Looked up in TRIO_STRATA_DIR / TRIO_MEM0_DIR,
// else next to this repository (../DSH-Strata, ../DSH-Mem0, any case). Without them the
// test is skipped, unless TRIO_REQUIRED=1 (CI job `trio-contract`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = fileURLToPath(new URL('..', import.meta.url));
const REPO = resolve(PLUGIN, '..');

function sibling(envName, names) {
  const fromEnv = process.env[envName];
  if (fromEnv) return existsSync(join(fromEnv, 'lib', 'family.js')) ? resolve(fromEnv) : null;
  for (const name of names) {
    const dir = resolve(REPO, '..', name);
    if (existsSync(join(dir, 'lib', 'family.js'))) return dir;
  }
  return null;
}

const STRATA = sibling('TRIO_STRATA_DIR', ['DSH-Strata', 'dsh-strata']);
const MEM0 = sibling('TRIO_MEM0_DIR', ['DSH-Mem0', 'dsh-mem0']);
const required = process.env.TRIO_REQUIRED === '1';
if (required) assert.ok(STRATA && MEM0, `TRIO_REQUIRED=1 but a sibling checkout is missing (Strata: ${STRATA}, Mem0: ${MEM0})`);
const skip = STRATA && MEM0 ? false : 'DSH-Strata / DSH-Mem0 checkouts not found (set TRIO_STRATA_DIR and TRIO_MEM0_DIR)';

const load = (dir, rel) => import(pathToFileURL(join(dir, rel)).href);
const lf = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

let home;
if (!skip) {
  home = mkdtempSync(join(tmpdir(), 'slate-trio-contract-'));
  process.env.DSH_HOME = home;
  process.on('exit', () => rmSync(home, { recursive: true, force: true }));
}

const loaderOf = (names) => ({ entries: () => names.map((name) => ({ options: { name } })) });
const PACKAGES = ['@lightcheng/dsh-slate', '@lightcheng/dsh-strata', 'dsh-mem0'];
const session = { id: 'trio-contract-session' };

async function trio() {
  const slate = await import('../src/interop.js');
  const strataFamily = (await load(STRATA, 'lib/strata-family.js')).strataFamily;
  const { createBudget } = await load(STRATA, 'lib/budget.js');
  const mem0Status = await load(MEM0, 'lib/family-status.js');
  const { createMem0Context } = await load(MEM0, 'lib/mem0-context.js');
  const { createMem0Recall } = await load(MEM0, 'lib/mem0-recall.js');
  const { resolveRecallBudget } = await load(MEM0, 'lib/memory-lifecycle.js');
  const config = { enabled: true, backend: 'oss', projectPartitions: true };
  const budget = createBudget({ tokenMeter: { measure: () => ({ totalTokens: 30_000 }), estimateText: (t) => String(t).length } });
  const mem0Context = createMem0Context({ config, projects: { peek() {}, sessionProject() {}, peekCwd() {} } });
  const mem0Recall = createMem0Recall({ config });
  /** One host context; `services` replaces any of the three real services. */
  const ctxOf = (services = {}) => {
    const all = { loader: loaderOf(PACKAGES), strataBudget: budget, mem0Context, mem0Recall, ...services };
    return { get: (name) => all[name] };
  };
  /** What each plugin's card says about the other two, plus what Slate and Mem0 actually use. */
  const read = (ctx) => {
    const caps = slate.interopCapabilities(ctx);
    const strata = strataFamily(ctx);
    const mem0 = mem0Status.mem0Family(ctx, { mem0Context: () => ctx.get('mem0Context') });
    return {
      slate: { strata: caps.family.strata, mem0: caps.family.mem0, board: caps.strata, lines: caps.strataLines, background: caps.mem0Context, recall: slate.mem0RecallCapabilities(ctx).available },
      strata,
      mem0: { slate: mem0.slate, strata: mem0.strata, budget: mem0Status.strataBudgetFor(ctx) !== undefined },
    };
  };
  return { slate, budget, mem0Context, mem0Recall, ctxOf, read, mem0Status, resolveRecallBudget };
}

test('the three copies of family.js are the same file', { skip }, () => {
  const ours = lf(join(PLUGIN, 'src', 'family.js'));
  assert.equal(lf(join(STRATA, 'lib', 'family.js')), ours, 'DSH-Strata lib/family.js differs from Slate src/family.js');
  assert.equal(lf(join(MEM0, 'lib', 'family.js')), ours, 'DSH-Mem0 lib/family.js differs from Slate src/family.js');
});

test('today: all three link with each other, from the real services', { skip }, async () => {
  const t = await trio();
  const ctx = t.ctxOf();
  assert.deepEqual(t.read(ctx), {
    slate: { strata: { state: 'linked', detail: 'v2' }, mem0: { state: 'linked', detail: 'v1' }, board: true, lines: true, background: true, recall: true },
    strata: { slate: { state: 'linked', detail: 'v2' }, mem0: { state: 'linked', detail: 'v2' } },
    mem0: { slate: { state: 'linked', detail: 'v1' }, strata: { state: 'linked', detail: 'v2' }, budget: true },
  });
  // The values flow, not only the flags.
  const sample = t.slate.samplePressure(ctx, session, 1);
  assert.equal(typeof sample?.ratio, 'number');
  assert.equal(typeof sample.showMin, 'number', 'board thresholds come from Strata lines()');
  const recall = t.resolveRecallBudget(t.mem0Status.strataBudgetFor(ctx), session, 2000);
  assert.ok(recall.info && Number.isFinite(recall.allowance), 'Mem0 recall asks Strata for its allowance');
});

test('Strata v3 that only adds: Slate and Mem0 keep linking and keep using it', { skip }, async () => {
  const t = await trio();
  const v3 = { ...t.budget, version: 3, extraV3Feature() {} };
  const ctx = t.ctxOf({ strataBudget: v3 });
  const r = t.read(ctx);
  assert.deepEqual(r.slate.strata, { state: 'linked', detail: 'v3' });
  assert.equal(r.slate.board, true);
  assert.equal(r.slate.lines, true, 'hand-off reminder stays available');
  assert.deepEqual(r.mem0.strata, { state: 'linked', detail: 'v3' });
  assert.equal(r.mem0.budget, true);
  assert.deepEqual(r.strata, { slate: { state: 'linked', detail: 'v3' }, mem0: { state: 'linked', detail: 'v3' } });
  assert.equal(t.slate.strataBudget(ctx), v3);
});

test('Strata v3 that breaks v2 readers (compat 3): Slate and Mem0 say "update", and stop reading it', { skip }, async () => {
  const t = await trio();
  const ctx = t.ctxOf({ strataBudget: { ...t.budget, version: 3, compat: 3 } });
  const r = t.read(ctx);
  assert.deepEqual(r.slate.strata, { state: 'installed', detail: 'new' });
  assert.equal(r.slate.board, false);
  assert.equal(r.slate.lines, false);
  assert.deepEqual(r.mem0.strata, { state: 'installed', detail: 'new' });
  assert.equal(r.mem0.budget, false, 'recall falls back to its own budget');
  assert.deepEqual(r.slate.mem0, { state: 'linked', detail: 'v1' }, 'Mem0 is not affected');
});

test('Mem0 v2 services that only add: Slate keeps the project background and recall', { skip }, async () => {
  const t = await trio();
  const ctx = t.ctxOf({ mem0Context: { ...t.mem0Context, version: 2 }, mem0Recall: { ...t.mem0Recall, version: 2 } });
  const r = t.read(ctx);
  assert.deepEqual(r.slate.mem0, { state: 'linked', detail: 'v2' });
  assert.equal(r.slate.background, true);
  assert.equal(r.slate.recall, true);
  const broken = t.read(t.ctxOf({ mem0Context: { ...t.mem0Context, version: 2, compat: 2 }, mem0Recall: { ...t.mem0Recall, version: 2, compat: 2 } }));
  assert.deepEqual(broken.slate.mem0, { state: 'installed', detail: 'new' });
  assert.equal(broken.slate.recall, false);
});

test('slateContext v1 contract: checkContract compatibility and compat break detection', async () => {
  const { checkContract } = await import(pathToFileURL(join(PLUGIN, 'src', 'family.js')));
  const { createSlateContext } = await import(pathToFileURL(join(PLUGIN, 'src', 'slate-context.js')));
  const { createManagedDocStore } = await import(pathToFileURL(join(PLUGIN, 'src', 'docs', 'managed-store.js')));

  const svc = createSlateContext({ managedStore: createManagedDocStore() });
  const contract = {
    service: 'slateContext',
    versions: [1],
    shapeOk: (s) => (
      typeof s.available === 'function'
      && typeof s.isManagedProject === 'function'
      && typeof s.projectFacts === 'function'
      && typeof s.promptTerms === 'function'
    ),
    available: (s) => s.available(),
  };

  const makeCtx = (s) => ({ get: (name) => (name === 'slateContext' ? s : undefined) });
  assert.equal(checkContract(makeCtx(svc), contract).ok, true);
  assert.equal(checkContract(makeCtx({ ...svc, version: 2 }), contract).ok, true, 'v2 with compat 1 stays readable');
  assert.equal(checkContract(makeCtx({ ...svc, version: 2, compat: 2 }), contract).ok, false, 'breaking compat 2 stops v1 readers');
});

test('M3 contracts: real DSH-Strata strataArchive v1 and DSH-Mem0 mem0Sync v1 link and respect compat', { skip }, async () => {
  const t = await trio();
  const { createArchiveService } = await load(STRATA, 'lib/archive-service.js');
  const { createMem0Sync } = await load(MEM0, 'lib/slate-sync.js');
  const strataArchive = createArchiveService({ fallbackRoot: () => join(home, 'strata-archives') });
  const mem0Sync = createMem0Sync({
    config: { enabled: true, backend: 'oss', projectPartitions: true },
    client: { async search() { return { results: [] }; }, async add() { return { results: [] }; }, async update() {} },
  });

  const ctx = t.ctxOf({ strataArchive, mem0Sync });
  const contracts = t.slate.interopContracts(ctx);
  assert.deepEqual(contracts.strataBudget, { state: 'linked', detail: 'v2' });
  assert.deepEqual(contracts.strataArchive, { state: 'linked', detail: 'v1' });
  assert.deepEqual(contracts.mem0Context, { state: 'linked', detail: 'v1' });
  assert.deepEqual(contracts.mem0Sync, { state: 'linked', detail: 'v1' });

  const r = t.read(ctx);
  assert.deepEqual(r.slate.strata, { state: 'linked', detail: 'v2' });
  assert.deepEqual(r.slate.mem0, { state: 'linked', detail: 'v1' });

  // Compat break stops M3 contract while leaving family reporting cleanly.
  const brokenContracts = t.slate.interopContracts(t.ctxOf({
    strataArchive: { ...strataArchive, version: 2, compat: 2 },
    mem0Sync: { ...mem0Sync, version: 2, compat: 2 },
  }));
  assert.deepEqual(brokenContracts.strataArchive, { state: 'off', detail: 'new' });
  assert.deepEqual(brokenContracts.mem0Sync, { state: 'off', detail: 'new' });
});

test('slate/decision-superseded event formatted by Slate satisfies Mem0 normalizeSupersededEvent; milestone-accepted is never emitted', { skip }, async () => {
  const { formatDecisionSupersededEvent } = await load(PLUGIN, 'src/slate-context.js');
  const { normalizeSupersededEvent } = await load(MEM0, 'lib/slate-sync.js');
  const formatted = formatDecisionSupersededEvent({
    projectId: 'p1111222233334444',
    decisionId: 'dec_1',
    oldSummary: 'Used offset pagination in /Users/alice/app',
    replacementSummary: 'Switched to cursor pagination',
    keywords: ['pagination', 'offset', 'cursor'],
    at: 1734300000000,
  });
  assert.ok(formatted && formatted.version === 1);
  assert.equal(formatted.oldSummary.includes('/Users/alice'), false);
  const acceptedByMem0 = normalizeSupersededEvent(formatted);
  assert.ok(acceptedByMem0 && acceptedByMem0.projectId === 'p1111222233334444' && acceptedByMem0.decisionId === 'dec_1');

  const sourceIndex = lf(join(PLUGIN, 'index.js'));
  const sourceRpc = lf(join(PLUGIN, 'src', 'rpc.js'));
  assert.equal(sourceIndex.includes('slate/milestone-accepted'), false);
  assert.equal(sourceRpc.includes('slate/milestone-accepted'), false);
});
