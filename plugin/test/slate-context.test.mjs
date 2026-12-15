import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import DshSlate, { createSlateEngine } from '../index.js';
import { createManagedDocStore } from '../src/docs/managed-store.js';
import { createIdentityResolver } from '../src/identity.js';
import { mem0ProjectOf } from '../src/interop.js';
import { createSlateContext, formatDecisionSupersededEvent, sanitizeExportText } from '../src/slate-context.js';
import { createSessionIndex } from '../src/tracker.js';

async function withTempDir(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'slate-ctx-test-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('slateContext v1: strict isManagedProject, includeSuperseded, sanitized paths, deterministic promptTerms', async () => {
  await withTempDir(async (root) => {
    const managedStore = createManagedDocStore({ root, now: () => 1700000000000 });
    const index = createSessionIndex();
    const identity = createIdentityResolver({
      mem0ProjectOf: ({ cwd }) => (cwd?.includes('mem0-proj')
        ? { projectId: 'git:1122334455667788', name: 'Mem0Proj', kind: 'git', aliases: ['p0123456789abcdef'] }
        : null),
    });

    let avail = true;
    const ctxSvc = createSlateContext({
      managedStore,
      identity,
      index,
      isAvailable: () => avail,
      now: () => 1700000100000,
    });

    assert.equal(ctxSvc.version, 1);
    assert.equal(ctxSvc.compat, 1);
    assert.equal(ctxSvc.available(), true);

    // Empty default project is strictly NOT managed.
    const emptyPid = 'p9999999999999999';
    await managedStore.ensureProject(emptyPid, { name: 'Empty' });
    assert.equal(ctxSvc.isManagedProject({ projectId: emptyPid }), false);
    assert.equal(ctxSvc.projectFacts({ projectId: emptyPid }), null);
    assert.deepEqual(ctxSvc.promptTerms({ projectId: emptyPid }), { terms: [], rules: [], text: '' });

    // docs/.slate.json marks project managed with mode 'docs'.
    const docsRepo = join(root, 'repo-with-docs');
    mkdirSync(join(docsRepo, 'docs'), { recursive: true });
    writeFileSync(join(docsRepo, 'docs', '.slate.json'), '{"version":1}');
    assert.equal(ctxSvc.isManagedProject({ cwd: docsRepo }), true);
    assert.deepEqual(ctxSvc.projectFacts({ cwd: docsRepo })?.mode, 'docs');

    // Managed doc with active + superseded decisions and secret/disk-path redaction.
    const pid = 'git:1122334455667788';
    await managedStore.mutateDoc(pid, (doc) => {
      doc.spec.push({
        id: 'sp-1',
        text: 'Use unified SQLite store under /Users/alice/private/repo/db.sqlite',
        source: 'user',
        status: 'active',
        createdAt: 1000,
        updatedAt: 1000,
      });
      doc.context.push({
        id: 'ctx-1',
        text: 'Verify with npm test token=ghp_1234567890abcdef1234567890abcdef1234',
        source: 'user',
        status: 'active',
        createdAt: 1100,
        updatedAt: 1100,
      });
      doc.decision.push({
        id: 'dec-old',
        text: 'Old JSON file store approach',
        source: 'user',
        status: 'superseded',
        createdAt: 900,
        updatedAt: 1200,
        supersededAt: 1200,
      });
      doc.decision.push({
        id: 'dec-new',
        text: 'Switched to SQLite store',
        source: 'user',
        status: 'active',
        createdAt: 1300,
        updatedAt: 1300,
      });
    }, { aliases: ['p0123456789abcdef'] });
    await managedStore.addRule(pid, { id: 'r-1', text: 'Do not commit to main directly' });
    await managedStore.addRule(pid, { id: 'r-2', text: 'Run npm run verify before PR' });

    const rec = index.ensure('sess-m0');
    rec.projectId = pid;
    rec.cwd = join(root, 'mem0-proj');

    // Multi-key lookup: projectId, alias, sessionId, cwd.
    assert.equal(ctxSvc.isManagedProject({ projectId: pid }), true);
    assert.equal(ctxSvc.isManagedProject({ projectId: 'unknown', aliases: ['p0123456789abcdef'] }), true);
    assert.equal(ctxSvc.isManagedProject({ sessionId: 'sess-m0' }), true);
    assert.equal(ctxSvc.isManagedProject({ cwd: join(root, 'mem0-proj') }), true);

    // Default projectFacts excludes superseded items; active items omit supersededAt.
    const activeOnly = ctxSvc.projectFacts({ sessionId: 'sess-m0' });
    assert.equal(activeOnly.projectId, pid);
    assert.equal(activeOnly.mode, 'managed');
    assert.equal(activeOnly.facts.some((f) => f.id === 'dec-old'), false);
    assert.equal(activeOnly.facts.some((f) => f.id === 'dec-new'), true);
    for (const fact of activeOnly.facts) {
      assert.equal('supersededAt' in fact, false);
      assert.ok(!fact.text.includes('/Users/alice/'), 'local disk path must be sanitized');
      assert.ok(!fact.text.includes('ghp_1234567890'), 'secret must be redacted');
    }

    // includeSuperseded: true includes superseded decisions with ISO-8601 supersededAt.
    const withSuperseded = ctxSvc.projectFacts({ projectId: pid, includeSuperseded: true });
    const sup = withSuperseded.facts.find((f) => f.id === 'dec-old');
    assert.ok(sup);
    assert.equal(sup.status, 'superseded');
    assert.equal(sup.supersededAt, new Date(1200).toISOString());

    // promptTerms deterministic output and strict maxChars truncation (default 800 & custom 70).
    const terms1 = ctxSvc.promptTerms({ sessionId: 'sess-m0' });
    const terms2 = ctxSvc.promptTerms({ projectId: pid });
    assert.deepEqual(terms1, terms2);
    assert.ok(terms1.rules.includes('Do not commit to main directly'));
    assert.ok(terms1.text.length <= 800);

    const tiny = ctxSvc.promptTerms({ sessionId: 'sess-m0', maxChars: 70 });
    assert.ok(tiny.text.length <= 70, `expected <= 70 chars, got ${tiny.text.length}`);

    // formatDecisionSupersededEvent converts numeric doc timestamp to ISO-8601.
    const ev = formatDecisionSupersededEvent({
      projectId: pid,
      decisionId: 'dec-old',
      oldSummary: 'Dropped JSON store at /Users/alice/work/store.json',
      replacementSummary: 'Use SQLite store',
      keywords: ['json', 'sqlite'],
      at: 1700000123456,
    });
    assert.equal(ev.version, 1);
    assert.equal(ev.at, new Date(1700000123456).toISOString());
    assert.ok(!ev.oldSummary.includes('/Users/alice/'));

    avail = false;
    assert.equal(ctxSvc.available(), false);
    assert.equal(ctxSvc.isManagedProject({ projectId: pid }), false);
  });
});

test('identity & interop: prefers mem0Context.projectOf when available and falls back cleanly on absence/errors', async () => {
  const unavailableCtx = { get: () => ({ version: 1, available: () => false, projectOf: () => ({ projectId: 'git:shouldnotuse' }) }) };
  assert.equal(mem0ProjectOf(unavailableCtx, { cwd: '/tmp/a' }), null);

  const throwingCtx = { get: () => ({ version: 1, available: () => true, projectOf: () => { throw new Error('boom'); } }) };
  assert.equal(mem0ProjectOf(throwingCtx, { cwd: '/tmp/a' }), null);

  const goodCtx = {
    get: (name) => (name === 'mem0Context'
      ? {
          version: 1,
          available: () => true,
          projectOf: () => ({ projectId: 'git:mem0canonicalid1', name: 'TrioApp', kind: 'git', aliases: ['fs:old1234'] }),
        }
      : undefined),
  };

  await withTempDir(async (repo) => {
    const resolver = createIdentityResolver({
      git: async (_dir, args) => (args[0] === 'rev-parse' ? `${repo}\n${repo}/.git` : 'https://example.com/org/trio.git'),
      mem0ProjectOf: (target) => mem0ProjectOf(goodCtx, target),
    });
    const resolved = await resolver.resolveCwd(repo, { sessionId: 's-1' });
    assert.equal(resolved.projectId, 'git:mem0canonicalid1');
    assert.equal(resolved.name, 'TrioApp');
    assert.ok(resolved.aliases.includes('fs:old1234'));
    assert.ok(resolved.aliases.some((a) => /^p[0-9a-f]{16}$/.test(a)), 'includes local Slate alias for migration');

    // Fallback without Mem0 yields local p<16hex>.
    const fallbackResolver = createIdentityResolver({
      git: async (_dir, args) => (args[0] === 'rev-parse' ? `${repo}\n${repo}/.git` : 'https://example.com/org/trio.git'),
      mem0ProjectOf: (target) => mem0ProjectOf(unavailableCtx, target),
    });
    const localResolved = await fallbackResolver.resolveCwd(repo);
    assert.match(localResolved.projectId, /^p[0-9a-f]{16}$/);
  });
});

test('DshSlate plugin registration provides slateContext v1 service safely', async () => {
  const provided = new Map();
  let injectCb = null;
  const fakeRootCtx = {
    inject(deps, cb) {
      if (deps.includes('connection')) injectCb = cb;
    },
  };
  const plugin = new DshSlate(fakeRootCtx, {});
  assert.equal(typeof injectCb, 'function');

  const connCtx = {
    get: () => undefined,
    on: () => () => {},
    effect: (fn) => {
      try {
        return fn();
      } catch {
        return undefined;
      }
    },
    provide: (name, svc) => provided.set(name, svc),
  };
  injectCb(connCtx);
  const svc = provided.get('slateContext');
  assert.ok(svc, 'slateContext should be provided on connCtx');
  assert.equal(svc.version, 1);
  assert.equal(svc.compat, 1);
  assert.equal(typeof svc.isManagedProject, 'function');
  assert.equal(typeof svc.projectFacts, 'function');
  assert.equal(typeof svc.promptTerms, 'function');
  plugin.engine?.dispose?.();
});

test('slateContext P1/P2 fixes: path sanitization, kinds/superseded priority, context-first promptTerms, and preload readiness', async () => {
  // 1. Path sanitization covers forward-slash Windows paths and single-segment ~/ paths.
  const home = homedir();
  const sample = `win=C:/Users/alice/private/db.sqlite back=D:\\work\\key.txt tilde=~/secret.json wtilde=~\\winsecret.json direct=${join(home, 'env.local')}`;
  const cleaned = sanitizeExportText(sample);
  assert.ok(!cleaned.includes('C:/Users/alice'), `forward-slash Windows path leaked: ${cleaned}`);
  assert.ok(!cleaned.includes('D:\\work'), `backslash Windows path leaked: ${cleaned}`);
  assert.ok(!cleaned.includes('~/secret.json'), `single-segment ~/ path leaked: ${cleaned}`);
  assert.ok(!cleaned.includes('~\\winsecret.json'), `single-segment ~\\ path leaked: ${cleaned}`);
  assert.ok(!cleaned.includes('env.local'), `direct home file leaked: ${cleaned}`);

  await withTempDir(async (root) => {
    const store = createManagedDocStore({ dshHome: root, now: () => 1700000000000 });
    const pid = 'p1111222233334444';
    await store.mutateDoc(pid, (doc) => {
      // >30 spec items BEFORE a superseded decision + context items.
      for (let i = 1; i <= 35; i += 1) {
        doc.spec.push({ id: `sp-${i}`, text: `Spec requirement number ${i}`, source: 'user', status: 'active', createdAt: i, updatedAt: i });
      }
      doc.context.push({ id: 'ctx-term', text: 'Core term: AC-08 evidence ledger', source: 'user', status: 'active', createdAt: 100, updatedAt: 100 });
      doc.decision.push({ id: 'dec-sup', text: 'Deprecated legacy cache', source: 'user', status: 'superseded', createdAt: 50, updatedAt: 200, supersededAt: 200 });
      doc.decision.push({ id: 'dec-act', text: 'Active SQLite storage', source: 'user', status: 'active', createdAt: 250, updatedAt: 250 });
    });

    const ctxSvc = createSlateContext({ managedStore: store });
    // Even without kinds, >30 preceding spec items do NOT push superseded decision out of maxItems: 30.
    const withSup = ctxSvc.projectFacts({ projectId: pid, includeSuperseded: true, maxItems: 30 });
    assert.ok(withSup.facts.some((f) => f.id === 'dec-sup' && f.status === 'superseded'));

    // Explicit kinds filter returns only requested sections.
    const decisionsOnly = ctxSvc.projectFacts({ projectId: pid, includeSuperseded: true, kinds: ['decision'] });
    assert.deepEqual(decisionsOnly.facts.map((f) => f.id), ['dec-sup', 'dec-act']);

    // promptTerms prioritizes context terms before spec items when truncated by maxChars.
    const tightTerms = ctxSvc.promptTerms({ projectId: pid, maxChars: 65 });
    assert.ok(tightTerms.terms.includes('Core term: AC-08 evidence ledger'), `expected context term first, got ${JSON.stringify(tightTerms)}`);

    // Engine preload readiness gate: starts false until start() preloadAll finishes.
    const engine = createSlateEngine({ get: () => undefined }, { getSettings: () => ({}), dshHome: root });
    assert.equal(engine.slateContext.available(), false);
    engine.start();
    await engine.whenReady();
    assert.equal(engine.slateContext.available(), true);
    assert.equal(engine.slateContext.isManagedProject({ projectId: pid }), true);
    engine.dispose();
    assert.equal(engine.slateContext.available(), false);
  });
});
