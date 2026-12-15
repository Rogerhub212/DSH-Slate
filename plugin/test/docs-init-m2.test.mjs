import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, chmod, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import DshSlate from '../index.js';
import { createManagedDocStore } from '../src/docs/managed-store.js';
import {
  DEFAULT_REPO_DOC_PATHS,
  detectExternalRepoEdits,
  readRepoDocsSync,
  readSlateConfig,
  resolveSafeRepoPath,
  syncRepoMarkdownFiles,
} from '../src/docs/repo-docs.js';
import { createUserMessageCache } from '../src/docs/user-messages.js';
import { createWriteTools } from '../src/docs/write-tools.js';
import { createExternalEditNoticePlanner } from '../src/handoff/brief.js';
import { createSessionIndex } from '../src/tracker.js';

async function withTempDirs(fn) {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'slate-m2-test-')));
  const dshHome = join(base, 'dsh');
  const repo = join(base, 'repo');
  const outside = join(base, 'outside');
  await mkdir(dshHome, { recursive: true });
  await mkdir(repo, { recursive: true });
  await mkdir(outside, { recursive: true });
  try {
    await fn({ base, dshHome, repo, outside });
  } finally {
    await rm(base, { recursive: true, force: true });
  }
}

function makeFakeIdentity(repoRoot, projectId = 'p_m2_proj_0001') {
  return {
    rootsOf: () => ({ main: repoRoot, worktree: repoRoot }),
    resolveCwd: async () => ({ projectId, name: 'm2-repo', kind: 'git', aliases: [] }),
    peekIdentity: () => ({ projectId, name: 'm2-repo', kind: 'git', aliases: [] }),
    aliasesOf: () => [],
  };
}

test('M2 security: rejects traversal, home/abs/drive paths, symlink escapes, .git, node_modules, CHANGELOG, and default AGENTS.md', async () => {
  await withTempDirs(async ({ repo, outside }) => {
    const secretFile = join(outside, 'secret.md');
    await writeFile(secretFile, '# outside\n', 'utf8');
    await mkdir(join(repo, 'docs'), { recursive: true });
    await symlink(secretFile, join(repo, 'docs', 'link-escape.md'));
    await symlink(outside, join(repo, 'docs', 'dir-escape'));

    for (const bad of [
      '../outside.md',
      'docs/../../outside.md',
      '~/secret.md',
      '/tmp/abs.md',
      'C:\\Windows\\secret.md',
      '.git/config',
      'node_modules/pkg/README.md',
      'CHANGELOG.md',
      'docs/CHANGELOG-0.3.md',
      'AGENTS.md',
      'CLAUDE.md',
      'docs/link-escape.md',
      'docs/dir-escape/file.md',
    ]) {
      const res = await resolveSafeRepoPath(repo, bad);
      assert.equal(res.ok, false, `expected path rejection for ${bad}`);
    }

    const agentsExplicit = await resolveSafeRepoPath(repo, 'AGENTS.md', { allowAgents: true });
    assert.equal(agentsExplicit.ok, true);

    // Invalid docs/.slate.json path mapping is rejected & not treated as managed
    await writeFile(
      join(repo, 'docs', '.slate.json'),
      JSON.stringify({ version: 1, paths: { spec: '../../escape.md' } }),
      'utf8',
    );
    const cfg = await readSlateConfig(repo);
    assert.equal(cfg.valid, false);
    const store = createManagedDocStore({ dshHome: join(outside, 'dsh-x') });
    assert.equal(store.isManaged({ roots: [repo] }), false);
  });
});

test('M2 5-step slate_init: requires one-time token from preview, enforces replay protection, preserves AGENTS.md, never runs git commit', async () => {
  await withTempDirs(async ({ dshHome, repo }) => {
    execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.name', 'Tester'], { cwd: repo, stdio: 'ignore' });

    const originalAgents = '# Agents\nDo not modify this file by default.\n';
    await writeFile(join(repo, 'AGENTS.md'), originalAgents, 'utf8');
    await writeFile(join(repo, 'PROGRESS.md'), '# Progress\n- [x] Old item\n- [ ] Pending root item\n', 'utf8');
    await writeFile(
      join(repo, 'package.json'),
      JSON.stringify({ name: 'sample-m2', scripts: { test: 'node --test' } }, null, 2),
      'utf8',
    );
    execFileSync('git', ['add', '.'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: repo, stdio: 'ignore' });
    const headBefore = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();

    const pid = 'p1234567890abcdef';
    const managedStore = createManagedDocStore({ dshHome });
    await managedStore.preloadAll();
    // Seed a managed decision & rule prior to repo docs initialization to verify clean migration
    await managedStore.mutateDoc(pid, (doc) => {
      doc.decision.push({
        id: 'dec_seed_1',
        text: 'Keep API cursor based',
        source: 'user-quote',
        status: 'active',
        createdAt: 1000,
        updatedAt: 1000,
      });
    }, { targetPath: 'decision', op: 'add:decision' });
    await managedStore.addRule(pid, { id: 'rule_seed_1', text: 'Never skip regression check', active: true });

    const index = createSessionIndex();
    const rec = index.ensure('ses_init_1');
    rec.cwd = repo;
    rec.projectId = pid;
    const userMessageCache = createUserMessageCache({ dshHome });
    const identity = makeFakeIdentity(repo, pid);
    const tools = createWriteTools({
      ctx: { emit: () => {} },
      managedStore,
      userMessageCache,
      identity,
      index,
      getSettings: () => ({ autonomyLevel: 'default' }),
    });
    const initTool = tools.find((t) => t.name === 'slate_init');
    assert.ok(initTool);
    const exec = { agent: { id: 'ses_init_1', session: { id: 'ses_init_1', cwd: repo } } };

    // 1. Read-only scan works without writing files and does NOT self-issue apply token
    const scanOut = JSON.parse(await initTool.execute({ step: 'scan' }, exec));
    assert.equal(scanOut.ok, true);
    assert.equal(scanOut.step, 'scan');
    assert.equal(scanOut.scan.alreadyInitialized, false);
    assert.equal(scanOut.scan.hasAgentsMd, true);
    assert.equal(scanOut.scan.hasRootProgressMd, true);
    assert.equal(scanOut.scan.detectedVerifyCmd, 'npm test');
    assert.ok(scanOut.estimate.openQuestions.length >= 1, 'unconfirmed goal produces open questions instead of fabrication');
    assert.equal((await readSlateConfig(repo)).valid, false, 'scan must not write docs/.slate.json');

    // 2. Apply without token is blocked
    const blockedNoTok = JSON.parse(await initTool.execute({ step: 'apply' }, exec));
    assert.equal(blockedNoTok.ok, false);
    assert.equal(blockedNoTok.blocked, true);
    assert.equal(blockedNoTok.reason, 'init-token-required');

    // 3. Preview via store/RPC gate issues one-time initToken
    const preview = await managedStore.inspectRepoInit(pid, repo, {
      progressStrategy: 'keep-root',
      agentsPolicy: 'untouched',
      issueToken: true,
    });
    assert.equal(preview.ok, true);
    assert.ok(preview.initToken?.startsWith('slinit_'));
    assert.equal(preview.conflicts.progressStrategy, 'keep-root');
    assert.equal(preview.conflicts.agentsPolicy, 'untouched');

    // 4. First apply with initToken succeeds
    const applied = JSON.parse(await initTool.execute({
      step: 'apply',
      initToken: preview.initToken,
      progressStrategy: 'keep-root',
      agentsPolicy: 'untouched',
    }, exec));
    assert.equal(applied.ok, true);
    assert.equal(applied.gitCommitted, false);
    assert.ok(applied.writtenFiles.includes('docs/.slate.json'));
    assert.ok(applied.writtenFiles.includes('docs/SPEC.md'));
    assert.ok(applied.writtenFiles.includes('docs/CONTEXT.md'));
    assert.ok(applied.writtenFiles.includes('PROGRESS.md'));
    assert.ok(applied.writtenFiles.includes('docs/RULES.md'));
    assert.ok(applied.writtenFiles.includes('docs/adr/ADR-dec_seed_1.md'));

    // AGENTS.md untouched + root PROGRESS.md intact + git HEAD unchanged
    assert.equal(await readFile(join(repo, 'AGENTS.md'), 'utf8'), originalAgents);
    assert.match(await readFile(join(repo, 'PROGRESS.md'), 'utf8'), /Pending root item/);
    const headAfter = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
    assert.equal(headAfter, headBefore, 'slate_init must never run git commit');
    const cfg = await readSlateConfig(repo);
    assert.equal(cfg.valid, true);
    assert.deepEqual(cfg.paths, { ...DEFAULT_REPO_DOC_PATHS, progress: 'PROGRESS.md' });

    const rulesMd = await readFile(join(repo, 'docs', 'RULES.md'), 'utf8');
    assert.match(rulesMd, /Never skip regression check/);

    // 5. Replaying same initToken fails cleanly
    const replay = JSON.parse(await initTool.execute({
      step: 'apply',
      initToken: preview.initToken,
    }, exec));
    assert.equal(replay.ok, false);
    assert.equal(replay.blocked, true);
    assert.equal(replay.reason, 'invalid-or-used-init-token');

    // 6. Explicit migrate-to-docs + append-pointer writes docs/PROGRESS.md and one-line pointer idempotently
    const previewMigrate = await managedStore.inspectRepoInit(pid, repo, {
      progressStrategy: 'migrate-to-docs',
      agentsPolicy: 'append-pointer',
      issueToken: true,
    });
    const appliedMigrate = JSON.parse(await initTool.execute({
      step: 'apply',
      initToken: previewMigrate.initToken,
      progressStrategy: 'migrate-to-docs',
      agentsPolicy: 'append-pointer',
    }, exec));
    assert.equal(appliedMigrate.ok, true);
    assert.ok(appliedMigrate.writtenFiles.includes('docs/PROGRESS.md'));
    assert.match(await readFile(join(repo, 'AGENTS.md'), 'utf8'), /slate:docs-pointer/);
  });
});

test('M2 docs mode: single write path syncs Markdown, undo reverts disk & blocks on manual edit conflicts, external edit triggers mild notice & ack clears it', async () => {
  await withTempDirs(async ({ dshHome, repo }) => {
    const conn = { fetch: { register: () => {} } };
    const ctx = {
      on: () => () => {},
      effect: () => () => {},
      provide: () => {},
      inject: (_deps, fn) => fn?.(ctx),
      tools: { register: () => () => {} },
      get: (name) => (name === 'connection' ? conn : null),
    };
    const plugin = new DshSlate(ctx, { dshHome, refreshSeconds: 30 });
    const eng = plugin.engine;
    try {
      await eng.managedStore.preloadAll();

      const resolvedId = await eng.identity.resolveCwd(repo);
      const pid = resolvedId.projectId;
      const rec = eng.index.ensure('ses_m2_sync');
      rec.cwd = repo;
      rec.projectId = pid;

      // Seed package.json & run UI/RPC preview -> commit
      await writeFile(join(repo, 'package.json'), JSON.stringify({ name: 'm2-app', scripts: { verify: 'node scripts/verify.mjs' } }), 'utf8');
      const prevRpc = await eng.endpoints.previewRepoDocsInit({ projectId: pid });
      assert.equal(prevRpc.ok, true);
      assert.ok(prevRpc.initToken);
      assert.equal(prevRpc.scan.detectedVerifyCmd, 'npm run verify');

      const commitRpc = await eng.endpoints.commitRepoDocsInit({
        projectId: pid,
        initToken: prevRpc.initToken,
      });
      assert.equal(commitRpc.ok, true);
      assert.equal(eng.managedStore.isManaged({ projectId: pid, roots: [repo] }), true);

      // Verify slateContext reads repo docs/ synchronously
      assert.equal(eng.slateContext.isManagedProject({ projectId: pid, roots: [repo] }), true);
      const snapInitial = eng.managedStore.getSnapshot({ projectId: pid, roots: [repo] });
      assert.equal(snapInitial.doc.contextMeta.verifyCmd, 'npm run verify');
      const factsInitial = eng.slateContext.projectFacts({ projectId: pid, roots: [repo] });
      assert.equal(factsInitial.mode, 'docs');

      // Quote-verified slate_propose writes doc.json AND docs/SPEC.md
      eng.userMessageCache.record('ses_m2_sync', {
        role: 'user',
        id: 'msg_u1',
        text: 'Spec requirement: support incremental sync for repo markdown.',
      });
      const tools = createWriteTools({
        ctx: { emit: () => {} },
        managedStore: eng.managedStore,
        userMessageCache: eng.userMessageCache,
        identity: eng.identity,
        index: eng.index,
        getSettings: () => ({ autonomyLevel: 'default' }),
      });
      const proposeTool = tools.find((t) => t.name === 'slate_propose');
      const exec = { agent: { id: 'ses_m2_sync', session: { id: 'ses_m2_sync', cwd: repo } } };

      const proposeRes = JSON.parse(await proposeTool.execute({
        section: 'spec',
        text: 'Support incremental sync for repo markdown',
        quote: 'support incremental sync for repo markdown.',
      }, exec));
      assert.equal(proposeRes.ok, true);
      const specAfterPropose = await readFile(join(repo, 'docs', 'SPEC.md'), 'utf8');
      assert.match(specAfterPropose, /Support incremental sync for repo markdown/);

      // Undo reverts both doc.json and docs/SPEC.md cleanly
      const undoOk = await eng.managedStore.undoLastEdit(pid);
      assert.equal(undoOk.ok, true);
      const specAfterUndo = await readFile(join(repo, 'docs', 'SPEC.md'), 'utf8');
      assert.equal(/Support incremental sync for repo markdown/.test(specAfterUndo), false);

      // Re-apply spec edit, then manually alter docs/SPEC.md on disk -> undo blocks with conflict
      await proposeTool.execute({
        section: 'spec',
        text: 'Enforce strict schema check on manifest',
        quote: 'support incremental sync for repo markdown.',
      }, exec);
      await writeFile(
        join(repo, 'docs', 'SPEC.md'),
        `${await readFile(join(repo, 'docs', 'SPEC.md'), 'utf8')}\n- Manual external bullet <!-- slate:item id=sp_ext_1 source=repo-file status=active created=100 updated=100 -->\n`,
        'utf8',
      );

      const undoBlocked = await eng.managedStore.undoLastEdit(pid);
      assert.equal(undoBlocked.ok, false);
      assert.equal(undoBlocked.reason, 'conflict');

      // External edit detection + mild pre-step notice + live slateContext reading
      const stateOverlay = await eng.endpoints.getOverlayState({ projectId: pid });
      assert.equal(stateOverlay.docsDetected, true);
      assert.ok(stateOverlay.externalEdits.some((e) => e.relPath === 'docs/SPEC.md' && e.kind === 'modified'));

      const liveFacts = eng.slateContext.projectFacts({ projectId: pid, roots: [repo] });
      assert.ok(liveFacts.facts.some((f) => f.kind === 'spec' && f.text.includes('Manual external bullet')), 'slateContext reflects live repo SPEC.md edit');

      const planner = createExternalEditNoticePlanner({
        managedStore: eng.managedStore,
        identity: eng.identity,
        index: eng.index,
      });
      const firstNotice = planner('ses_m2_sync', { id: 'ses_m2_sync', cwd: repo }, [{ role: 'user', content: [{ type: 'text', text: 'Continue' }] }]);
      assert.ok(firstNotice);
      assert.equal(firstNotice.source.purpose, 'external-edit');
      assert.match(firstNotice.content[0].text, /docs\/SPEC\.md/);
      // Same hash signature fires once per session
      assert.equal(planner('ses_m2_sync', { id: 'ses_m2_sync', cwd: repo }, []), null);
      // Yields when another notice occupies the turn
      assert.equal(
        planner('ses_m2_other', { id: 'ses_m2_other', cwd: repo }, [], { hasOtherNotice: true }),
        null,
      );

      // Acknowledge via RPC clears externalEdits & refreshes recorded hashes + doc.json
      const ackRes = await eng.endpoints.acknowledgeExternalEdits({ projectId: pid });
      assert.equal(ackRes.ok, true);
      assert.deepEqual(ackRes.externalEdits, []);
      const afterAckOverlay = await eng.endpoints.getOverlayState({ projectId: pid });
      assert.deepEqual(afterAckOverlay.externalEdits, []);
      const parsedFinal = readRepoDocsSync(repo);
      assert.ok(parsedFinal.doc.spec.some((it) => it.text.includes('Manual external bullet')));
      const extRemaining = await detectExternalRepoEdits(repo, (await eng.managedStore.readProject(pid)).meta.fileHashes);
      assert.deepEqual(extRemaining, []);
    } finally {
      eng?.dispose?.();
    }
  });
});

test('M2 Round-1 P1: blocks package.json/duplicate/inside-symlink mapping, token param tampering, unacked write overwrite, and mid-write failure leaves clean disk', async () => {
  await withTempDirs(async ({ dshHome, repo }) => {
    await mkdir(join(repo, 'docs', 'realdir'), { recursive: true });
    await writeFile(join(repo, 'package.json'), JSON.stringify({ name: 'safe', scripts: { test: 'node --test' } }), 'utf8');
    await writeFile(join(repo, 'docs', 'real.md'), '# real\n', 'utf8');
    await symlink(join(repo, 'docs', 'real.md'), join(repo, 'docs', 'inside-sym.md'));
    await symlink(join(repo, 'docs', 'realdir'), join(repo, 'docs', 'sym-dir'));

    // P1 #1 & P1 #6: package.json, docs/.slate.json, duplicate target, ADR collision, and inside-repo symlinks all rejected
    const badConfigs = [
      { version: 1, paths: { context: 'package.json' } },
      { version: 1, paths: { spec: 'docs/.slate.json' } },
      { version: 1, paths: { spec: 'docs/SAME.md', rules: 'docs/SAME.md' } },
      { version: 1, paths: { spec: 'docs/adr/overlap.md', decision: 'docs/adr' } },
      { version: 1, paths: { spec: 'docs/inside-sym.md' } },
      { version: 1, paths: { spec: 'docs/sym-dir/spec.md' } },
    ];
    for (const bad of badConfigs) {
      await writeFile(join(repo, 'docs', '.slate.json'), JSON.stringify(bad), 'utf8');
      const cfg = await readSlateConfig(repo);
      assert.equal(cfg.valid, false, `expected config rejection for ${JSON.stringify(bad)}`);
    }
    await rm(join(repo, 'docs', '.slate.json'), { force: true });

    // P1 #2 & P1 #3: token binding rejects agentsPolicy tampering & preserves existing custom paths + non-empty docs
    const managedStore = createManagedDocStore({ dshHome });
    await managedStore.preloadAll();
    const pid = 'p3333444455556666';
    await writeFile(join(repo, 'AGENTS.md'), '# Agents\nStay untouched.\n', 'utf8');
    await writeFile(join(repo, 'docs', 'custom-spec.md'), '# Custom\n- Confirmed custom requirement\n', 'utf8');
    await writeFile(
      join(repo, 'docs', '.slate.json'),
      JSON.stringify({
        version: 1,
        paths: {
          spec: 'docs/custom-spec.md',
          context: 'docs/CONTEXT.md',
          decision: 'docs/adr',
          progress: 'docs/PROGRESS.md',
          rules: 'docs/RULES.md',
        },
      }),
      'utf8',
    );

    const preview = await managedStore.inspectRepoInit(pid, repo, {
      progressStrategy: 'keep-root',
      agentsPolicy: 'untouched',
      issueToken: true,
    });
    assert.equal(preview.ok, true);
    assert.ok(preview.estimate.estimatedTokens > 0);
    assert.equal(preview.paths.spec, 'docs/custom-spec.md', 'existing custom mapping preserved');
    assert.ok(preview.conflicts.existingNonEmptyFiles.includes('docs/custom-spec.md'));

    // Tamper agentsPolicy on apply -> must reject
    const tampered = await managedStore.commitRepoInit(pid, {
      initToken: preview.initToken,
      repoRoot: repo,
      agentsPolicy: 'append-pointer',
    });
    assert.equal(tampered.ok, false);
    assert.equal(tampered.reason, 'init-token-params-mismatch');
    assert.equal(await readFile(join(repo, 'AGENTS.md'), 'utf8'), '# Agents\nStay untouched.\n');

    // Re-preview & modify target file right before commit -> conflict blocks write without overwriting disk
    const preview2 = await managedStore.inspectRepoInit(pid, repo, { agentsPolicy: 'untouched', issueToken: true });
    await writeFile(join(repo, 'docs', 'custom-spec.md'), '# Custom\n- Race edit before commit\n', 'utf8');
    const raceBlocked = await managedStore.commitRepoInit(pid, {
      initToken: preview2.initToken,
      repoRoot: repo,
      agentsPolicy: 'untouched',
    });
    assert.equal(raceBlocked.ok, false);
    assert.equal(raceBlocked.reason, 'conflict');
    assert.match(await readFile(join(repo, 'docs', 'custom-spec.md'), 'utf8'), /Race edit before commit/);

    // Clean init with merge preserves custom-spec content
    const preview3 = await managedStore.inspectRepoInit(pid, repo, { agentsPolicy: 'untouched', issueToken: true });
    const committed = await managedStore.commitRepoInit(pid, {
      initToken: preview3.initToken,
      repoRoot: repo,
      agentsPolicy: 'untouched',
    });
    assert.equal(committed.ok, true);
    assert.match(await readFile(join(repo, 'docs', 'custom-spec.md'), 'utf8'), /Race edit before commit/);

    // P1 #4: external edit blocks unacked Slate write cleanly without clobbering manual content
    await writeFile(join(repo, 'docs', 'custom-spec.md'), '# Custom\n- Hand edited spec\n', 'utf8');
    const writeBlocked = await managedStore.mutateDoc(pid, (doc) => {
      doc.spec.push({ id: 'sp_new', text: 'Should be blocked', source: 'user', status: 'active', createdAt: 1, updatedAt: 1 });
    }, { targetPath: 'spec', op: 'add:spec' });
    assert.equal(writeBlocked.ok, false);
    assert.equal(writeBlocked.reason, 'conflict');
    assert.match(await readFile(join(repo, 'docs', 'custom-spec.md'), 'utf8'), /Hand edited spec/);

    // P1 #5: preflight symlink block AND true mid-write failure rollback leaving disk clean
    await managedStore.acknowledgeExternalEdits(pid);
    await rm(join(repo, 'docs', 'RULES.md'), { force: true });
    await symlink(join(repo, 'docs', 'real.md'), join(repo, 'docs', 'RULES.md'));
    const origSpec = await readFile(join(repo, 'docs', 'custom-spec.md'), 'utf8');
    const symBlocked = await managedStore.mutateDoc(pid, (doc) => {
      doc.spec.push({ id: 'sp_rb', text: 'Preflight block', source: 'user', status: 'active', createdAt: 2, updatedAt: 2 });
    }, { targetPath: 'doc', op: 'update' });
    assert.equal(symBlocked.ok, false);
    assert.equal(symBlocked.reason, 'symlink-forbidden');
    assert.equal(await readFile(join(repo, 'docs', 'custom-spec.md'), 'utf8'), origSpec);
    await rm(join(repo, 'docs', 'RULES.md'), { force: true });
    await assert.rejects(() => syncRepoMarkdownFiles({
      repoRoot: repo,
      paths: { spec: 'docs/custom-spec.md', context: 'docs/CONTEXT.md', decision: 'docs/adr', progress: 'docs/PROGRESS.md', rules: 'docs/RULES.md' },
      doc: { spec: [{ id: 'sp_rb2', text: 'Should rollback', source: 'user', status: 'active', createdAt: 3, updatedAt: 3 }] },
      rules: [{ id: 'r_rb', text: 'Fail write', active: true }],
      sections: ['spec', 'rules'],
      _beforeWrite: (rel) => {
        if (rel === 'docs/RULES.md') throw new Error('simulated mid-write disk failure');
      },
    }), /simulated mid-write disk failure/);
    assert.equal(await readFile(join(repo, 'docs', 'custom-spec.md'), 'utf8'), origSpec, 'spec rolled back cleanly on mid-sync write error');

    if (process.platform !== 'win32') {
      await mkdir(join(repo, 'docs', 'locked'), { recursive: true });
      await chmod(join(repo, 'docs', 'locked'), 0o555);
      try {
        await assert.rejects(() => syncRepoMarkdownFiles({
          repoRoot: repo,
          paths: { spec: 'docs/custom-spec.md', context: 'docs/CONTEXT.md', decision: 'docs/adr', progress: 'docs/PROGRESS.md', rules: 'docs/locked/RULES.md' },
          doc: { spec: [{ id: 'sp_rb3', text: 'Should rollback', source: 'user', status: 'active', createdAt: 4, updatedAt: 4 }] },
          rules: [{ id: 'r_rb2', text: 'Fail write', active: true }],
          sections: ['spec', 'rules'],
        }));
        assert.equal(await readFile(join(repo, 'docs', 'custom-spec.md'), 'utf8'), origSpec, 'spec rolled back cleanly on POSIX chmod write error');
      } finally {
        await chmod(join(repo, 'docs', 'locked'), 0o755).catch(() => {});
      }
    }
  });
});

test('M2 Round-1 P1+P2: worktree parity, expectedPassCount dual-sync/protection, hash-matched ack, deletion cleanup, and ZH markdown parsing', async () => {
  await withTempDirs(async ({ base, dshHome, repo }) => {
    execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.name', 'Tester'], { cwd: repo, stdio: 'ignore' });
    await writeFile(join(repo, 'PROGRESS.md'), '# Progress\n- [ ] User personal todo item\n', 'utf8');
    execFileSync('git', ['add', '.'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: repo, stdio: 'ignore' });
    const wtDir = join(base, 'repo-wt');
    execFileSync('git', ['worktree', 'add', '-b', 'feat-wt', wtDir], { cwd: repo, stdio: 'ignore' });
    await writeFile(join(wtDir, 'PROGRESS.md'), '# Progress\n- [ ] User personal todo item\n', 'utf8');

    const ctx = {
      on: () => () => {},
      effect: () => () => {},
      provide: () => {},
      inject: (_deps, fn) => fn?.(ctx),
      tools: { register: () => () => {} },
      get: (name) => (name === 'connection' ? { fetch: { register: () => {} } } : null),
    };
    const plugin = new DshSlate(ctx, { dshHome, refreshSeconds: 30 });
    const eng = plugin.engine;
    try {
      await eng.managedStore.preloadAll();
      const idWt = await eng.identity.resolveCwd(wtDir);
      const pid = idWt.projectId;
      const rec = eng.index.ensure('ses_wt_1');
      rec.cwd = wtDir;
      rec.projectId = pid;

      const prev = await eng.endpoints.previewRepoDocsInit({ projectId: pid });
      assert.equal(prev.ok, true);
      const comm = await eng.endpoints.commitRepoDocsInit({
        projectId: pid,
        initToken: prev.initToken,
        progressStrategy: prev.conflicts.progressStrategy,
        agentsPolicy: prev.conflicts.agentsPolicy,
        existingDocsPolicy: prev.conflicts.existingDocsPolicy,
        draftDigest: prev.draftDigest,
      });
      assert.equal(comm.ok, true);
      assert.ok((await readSlateConfig(wtDir)).valid, 'RPC initialized active worktree cleanly');
      assert.equal((await readSlateConfig(repo)).valid, false, 'main checkout untouched when worktree active');

      // Mismatch root rejected on write & undo
      const wrongRootRes = await eng.managedStore.mutateDoc(pid, () => {}, { repoRoot: repo });
      assert.equal(wrongRootRes.ok, false);
      assert.equal(wrongRootRes.reason, 'repo-root-mismatch');

      // P1 #9: slate_record sets expectedPassCount -> updates both PROGRESS.md and CONTEXT.md atomically
      const tools = createWriteTools({
        ctx: { emit: () => {} },
        managedStore: eng.managedStore,
        userMessageCache: eng.userMessageCache,
        identity: eng.identity,
        index: eng.index,
        getSettings: () => ({ autonomyLevel: 'default' }),
      });
      const recTool = tools.find((t) => t.name === 'slate_record');
      const recSession = eng.index.get('ses_wt_1');
      recSession.evidence.push({ id: 'ev_1', status: 'passed', exitCode: 0, counts: { passed: 12, total: 12 }, command: 'npm test' });
      const recOut = JSON.parse(await recTool.execute({ text: 'Phase 1 verified', completed: true }, { agent: { id: 'ses_wt_1', session: { id: 'ses_wt_1', cwd: wtDir } } }));
      assert.equal(recOut.ok, true);
      assert.equal(recOut.expectedPassCount, 12);
      assert.match(await readFile(join(wtDir, 'docs', 'CONTEXT.md'), 'utf8'), /Expected pass count: 12/);

      // Acknowledging unrelated RULES.md external edit must preserve expectedPassCount=12
      await writeFile(join(wtDir, 'docs', 'RULES.md'), `${await readFile(join(wtDir, 'docs', 'RULES.md'), 'utf8')}\n- [x] New rule from file\n`, 'utf8');
      await eng.managedStore.acknowledgeExternalEdits(pid);
      assert.equal(eng.managedStore.getExpectedPassCount(pid), 12);

      // P2 #10 & #11 & #12: Chinese 待定问题 ignored as active spec, empty verify template not leaked, root PROGRESS manual items stay out of doc.progress, local path scrubbed
      await writeFile(
        join(wtDir, 'docs', 'SPEC.md'),
        '# SPEC\n\n- Keep `/Users/alice/secret/file.ts` path clean <!-- slate:item id=bad$id source=weird$src status=active created=1 updated=1 -->\n\n## 待定问题\n\n- Open question in Chinese must stay ignored\n',
        'utf8',
      );
      await eng.managedStore.acknowledgeExternalEdits(pid);
      const factsAfterSpec = eng.slateContext.projectFacts({ projectId: pid, cwd: wtDir });
      assert.equal(factsAfterSpec.facts.some((f) => f.text.includes('Open question in Chinese')), false);
      const specFact = factsAfterSpec.facts.find((f) => f.kind === 'spec');
      assert.ok(specFact);
      assert.equal(specFact.text.includes('/Users/alice'), false, 'local path scrubbed from markdown facts');
      assert.equal(factsAfterSpec.facts.some((f) => f.text.includes('User personal todo item')), false, 'manual root PROGRESS todo not copied into doc.progress');

      // P1 #8: Hash-bound acknowledge only acknowledges matching hash items
      await writeFile(join(wtDir, 'docs', 'RULES.md'), `${await readFile(join(wtDir, 'docs', 'RULES.md'), 'utf8')}\n- [x] Rule A\n`, 'utf8');
      await writeFile(join(wtDir, 'docs', 'SPEC.md'), '# SPEC\n- Modified A\n', 'utf8');
      const listed = await eng.managedStore.getExternalEdits(pid);
      const specExt = listed.find((e) => e.relPath === 'docs/SPEC.md');
      const rulesExt = listed.find((e) => e.relPath === 'docs/RULES.md');
      assert.ok(specExt && rulesExt);
      // Race: SPEC changes again AFTER user viewed it
      await writeFile(join(wtDir, 'docs', 'SPEC.md'), '# SPEC\n- Modified B after UI fetch\n', 'utf8');
      const ackRes = await eng.endpoints.acknowledgeExternalEdits({
        projectId: pid,
        items: [
          { relPath: specExt.relPath, expectedHash: specExt.currentHash },
          { relPath: rulesExt.relPath, expectedHash: rulesExt.currentHash },
        ],
      });
      assert.equal(ackRes.ok, true);
      assert.ok(ackRes.ackedRelPaths.includes('docs/RULES.md'));
      assert.ok(ackRes.mismatchedRelPaths.includes('docs/SPEC.md'));
      assert.ok(ackRes.externalEdits.some((e) => e.relPath === 'docs/SPEC.md'));

      // P2 #13: Deleting CONTEXT.md and acknowledging removes stale context facts
      await rm(join(wtDir, 'docs', 'CONTEXT.md'), { force: true });
      await eng.endpoints.acknowledgeExternalEdits({ projectId: pid });
      const postDelSnap = eng.managedStore.getSnapshot({ projectId: pid, cwd: wtDir });
      assert.deepEqual(postDelSnap.doc.context, []);
      assert.equal(postDelSnap.doc.contextMeta, undefined);
    } finally {
      eng?.dispose?.();
    }
  });
});

test('M2 Round-1 P2 #14: pre-existing docs/.slate.json checkout gets full initial baseline and detects later modifications and additions', async () => {
  await withTempDirs(async ({ dshHome, repo }) => {
    await mkdir(join(repo, 'docs', 'adr'), { recursive: true });
    await writeFile(join(repo, 'docs', '.slate.json'), JSON.stringify({ version: 1 }), 'utf8');
    await writeFile(join(repo, 'docs', 'SPEC.md'), '# SPEC\n- Existing baseline spec\n', 'utf8');

    const store = createManagedDocStore({ dshHome });
    await store.preloadAll();
    const pid = 'p4444555566667777';
    await store.ensureProject(pid, { mode: 'docs', docsPath: join(repo, 'docs') });
    await store.refreshDocsPresence(pid, [repo], { force: true });
    assert.deepEqual(await store.getExternalEdits(pid, repo), []);

    // Hand-modify SPEC and add a missing mapped file CONTEXT.md -> both detected
    await writeFile(join(repo, 'docs', 'SPEC.md'), '# SPEC\n- Existing baseline spec modified\n', 'utf8');
    await writeFile(join(repo, 'docs', 'CONTEXT.md'), '# CONTEXT\n- Newly added file\n', 'utf8');
    const exts = await store.getExternalEdits(pid, repo);
    assert.ok(exts.some((e) => e.relPath === 'docs/SPEC.md' && e.kind === 'modified'));
    assert.ok(exts.some((e) => e.relPath === 'docs/CONTEXT.md' && e.kind === 'added'));
  });
});
