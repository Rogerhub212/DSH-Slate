import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { createRuleCompiler } from '../src/rules/compiler.js';
import {
  compileGlob,
  isOverbroadPathGlob,
  learnedRuleId,
  RULE_TYPES,
  ruleDedupeKey,
  RULES_MAX_BYTES,
  RULES_MAX_COUNT,
  RULES_SCHEMA,
  validateRule,
  validateRulesFile,
} from '../src/rules/schema.js';
import { createRulesStore } from '../src/rules/store.js';

async function withTempDir(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-rules-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

// ---------------------------------------------------------------------------
// 1. Glob compiler & X24 static safety
// ---------------------------------------------------------------------------

test('X24 static check: src/rules/* never calls new RegExp', async () => {
  const files = ['schema.js', 'store.js', 'compiler.js'];
  for (const name of files) {
    const src = await readFile(new URL(`../src/rules/${name}`, import.meta.url), 'utf8');
    assert.equal(/\bnew\s+RegExp\b/.test(src), false, `${name} must not construct RegExp`);
  }
});

test('compileGlob supports *, **, ?, {a,b} and CJK paths', () => {
  const py = compileGlob('**/*.py');
  assert.equal(py('app.py'), true);
  assert.equal(py('src/a/b/app.py'), true);
  assert.equal(py('src/a/b/app.pyc'), false);

  const braces = compileGlob('**/*.{ts,tsx,js}');
  assert.equal(braces('src/index.ts'), true);
  assert.equal(braces('src/App.tsx'), true);
  assert.equal(braces('index.js'), true);
  assert.equal(braces('src/style.css'), false);

  const qmark = compileGlob('data/fig_?.png');
  assert.equal(qmark('data/fig_1.png'), true);
  assert.equal(qmark('data/fig_10.png'), false);

  const cjk = compileGlob('data/02_reports/04_报告图/**');
  assert.equal(cjk('data/02_reports/04_报告图/图1.png'), true);
  assert.equal(cjk('data/02_reports/04_报告图/sub/图2.pdf'), true);
  assert.equal(cjk('data/02_reports/05_其他/图1.png'), false);

  // Nested ** backtracking correctness (linear-time wildmat)
  const multi = compileGlob('a/**/b/c');
  assert.equal(multi('a/b/x/b/c'), true);
  assert.equal(multi('a/b/c'), true);
  assert.equal(multi('a/x/y/b/d'), false);

  // Runtime path normalization (Windows separator / leading ./)
  assert.equal(cjk('.\\data\\02_reports\\04_报告图\\fig.png'), true);
  assert.equal(py('/abs/path.py'), false);
  assert.equal(py('../escape.py'), false);
});

test('compileGlob rejects unsafe globs and regex syntax', () => {
  const bad = [
    '',
    '   ',
    '/etc/**',
    '/abs/file.txt',
    'C:/Windows/**',
    '../x',
    'a/../b.js',
    'a/..',
    '{../a,b}',
    'foo\\bar.js',
    'foo\0bar.js',
    '(?i)*.pdf',
    'src/{a,b',
    'src/a,b}',
    'src/{}',
    'src/{a,}',
    'src/{{a,b},c}',
    'src//foo.js',
  ];
  for (const pat of bad) {
    assert.throws(() => compileGlob(pat), `Expected compileGlob to reject: ${JSON.stringify(pat)}`);
  }
});

test('isOverbroadPathGlob detects overbroad patterns (AC-44 G6)', () => {
  for (const pat of ['**', '*', '**/*', './**', './*', '*/**', '*/**/*', '*/*', '**/*.*', '{**,*.pdf}']) {
    assert.equal(isOverbroadPathGlob(pat), true, `Expected overbroad: ${pat}`);
  }
  for (const pat of ['**/*.pdf', '*.png', 'data/**', 'data/02_reports/**', '**/Makefile', '**/*.{png,jpg}']) {
    assert.equal(isOverbroadPathGlob(pat), false, `Expected NOT overbroad: ${pat}`);
  }
});

// ---------------------------------------------------------------------------
// 2. Schema validation (AC-44)
// ---------------------------------------------------------------------------

test('validateRule enforces types, scopes, limits, and forbids regex', () => {
  assert.deepEqual(RULE_TYPES, [
    'verifyCommand',
    'probeCommand',
    'pathClass',
    'runnerCoverage',
    'fileDependency',
    'projectMode',
  ]);

  // Valid override-only rule
  assert.equal(validateRule({ id: 'builtin.py_compile', enabled: false }).ok, true);
  assert.equal(validateRule({ id: 'builtin.py_compile', enabled: true }).ok, false);

  // Regex forbidden anywhere
  assert.equal(
    validateRule({ id: 'r1', type: 'pathClass', match: { glob: ['*.pdf'], regex: '.*' }, effect: { class: 'doc' } }).ok,
    false
  );
  assert.equal(
    validateRule({ id: 'r2', type: 'verifyCommand', match: { exe: 'pytest', pattern: 'foo' }, effect: { tier: 'A' } }).ok,
    false
  );
  assert.equal(
    validateRule({ id: 'r3', regex: 'x', type: 'projectMode', match: { project: true }, effect: { mode: 'general' } }).ok,
    false
  );

  // Global restrictions
  assert.equal(
    validateRule(
      { id: 'v1', type: 'verifyCommand', match: { exe: 'pytest' }, effect: { tier: 'none' } },
      { scope: 'global' }
    ).ok,
    false
  );
  assert.equal(
    validateRule(
      { id: 'v1', type: 'verifyCommand', match: { exe: 'pytest' }, effect: { tier: 'none' } },
      { scope: 'project' }
    ).ok,
    true
  );
  assert.equal(
    validateRule(
      { id: 'm1', type: 'projectMode', match: { project: true }, effect: { mode: 'general' } },
      { scope: 'global' }
    ).ok,
    false
  );
  assert.equal(
    validateRule(
      { id: 'm1', type: 'projectMode', match: { project: true }, effect: { mode: 'general' } },
      { scope: 'project' }
    ).ok,
    true
  );

  // pathClass overbroad & invalid globs
  assert.equal(
    validateRule({ id: 'p1', type: 'pathClass', match: { glob: ['**'] }, effect: { class: 'doc' } }).ok,
    false
  );
  assert.equal(
    validateRule({ id: 'p2', type: 'pathClass', match: { glob: ['/etc/**'] }, effect: { class: 'doc' } }).ok,
    false
  );
  assert.equal(
    validateRule({ id: 'p3', type: 'pathClass', match: { glob: ['../x'] }, effect: { class: 'doc' } }).ok,
    false
  );

  // runnerCoverage empty covers rejected
  assert.equal(
    validateRule({ id: 'rc1', type: 'runnerCoverage', match: { runner: 'pytest' }, effect: { covers: [] } }).ok,
    false
  );
  assert.equal(
    validateRule({ id: 'rc2', type: 'runnerCoverage', match: { runner: 'pytest' }, effect: { covers: ['**/*.py'] } }).ok,
    true
  );

  // probeCommand must have probe: true
  assert.equal(
    validateRule({ id: 'pr1', type: 'probeCommand', match: { exe: 'rg' }, effect: { probe: false } }).ok,
    false
  );
  assert.equal(
    validateRule({ id: 'pr2', type: 'probeCommand', match: { exe: 'rg' }, effect: { probe: true } }).ok,
    true
  );

  // evidence & note bounds
  assert.equal(
    validateRule({
      id: 'n1',
      type: 'pathClass',
      match: { glob: ['**/*.pdf'] },
      effect: { class: 'doc' },
      note: 'x'.repeat(201),
    }).ok,
    false
  );
  assert.equal(
    validateRule({
      id: 'e1',
      type: 'pathClass',
      match: { glob: ['**/*.pdf'] },
      effect: { class: 'doc' },
      evidence: [{ quote: 'a' }, { quote: 'b' }, { quote: 'c' }, { quote: 'd' }, { quote: 'e' }, { quote: 'f' }],
    }).ok,
    false
  );
  assert.equal(
    validateRule({
      id: 'e2',
      type: 'pathClass',
      match: { glob: ['**/*.pdf'] },
      effect: { class: 'doc' },
      evidence: [{ quote: 'q'.repeat(201) }],
    }).ok,
    false
  );

  // Dedupe key & learnedRuleId determinism
  const rA = { id: 'x', type: 'pathClass', match: { glob: ['**/*.png', '**/*.pdf'] }, effect: { class: 'doc' } };
  const rB = { id: 'y', type: 'pathClass', match: { glob: ['**/*.pdf', '**/*.png'] }, effect: { class: 'doc' } };
  assert.equal(ruleDedupeKey(rA), ruleDedupeKey(rB));
  assert.match(learnedRuleId(rA), /^l\.[0-9a-f]{12}$/);
  assert.equal(learnedRuleId(rA), learnedRuleId(rB));
});

test('validateRulesFile handles file-level errors and skips single invalid rules', () => {
  assert.equal(validateRulesFile('{bad json').ok, false);
  assert.equal(validateRulesFile({ schema: 'wrong/1', rules: [] }).ok, false);
  assert.equal(validateRulesFile(' '.repeat(RULES_MAX_BYTES + 1)).ok, false);

  const tooMany = Array.from({ length: RULES_MAX_COUNT + 1 }, (_, i) => ({
    id: `r${i}`,
    type: 'pathClass',
    match: { glob: [`dir${i}/**`] },
    effect: { class: 'doc' },
  }));
  assert.equal(validateRulesFile({ schema: RULES_SCHEMA, rules: tooMany }).ok, false);

  // Mixed valid + invalid rules: valid survive, invalid collected
  const mixed = validateRulesFile({
    schema: RULES_SCHEMA,
    version: 3,
    rules: [
      { id: 'ok1', type: 'pathClass', match: { glob: ['**/*.pdf'] }, effect: { class: 'doc' } },
      { id: 'bad1', type: 'pathClass', match: { glob: ['**'] }, effect: { class: 'doc' } },
      { id: 'bad2', type: 'verifyCommand', match: { exe: 'pytest', regex: '.*' }, effect: { tier: 'A' } },
      { id: 'ok2', type: 'projectMode', match: { project: true }, effect: { mode: 'general' } },
    ],
  });
  assert.equal(mixed.ok, true);
  assert.equal(mixed.version, 3);
  assert.equal(mixed.rules.length, 2);
  assert.equal(mixed.invalid.length, 2);
  assert.deepEqual(
    mixed.rules.map((r) => r.id),
    ['ok1', 'ok2']
  );
});

// ---------------------------------------------------------------------------
// 3. 6-layer precedence, disable override, disableLearned, read-only repo (AC-43)
// ---------------------------------------------------------------------------

test('AC-43: 6-layer precedence, same-id override, disable builtin, disableLearned, read-only repo', async () => {
  await withTempDir(async (dir) => {
    const dshHome = join(dir, 'dsh-home');
    const repoRoot = join(dir, 'repo');
    await mkdir(join(repoRoot, '.dsh'), { recursive: true });

    const repoRulesPath = join(repoRoot, '.dsh', 'slate-rules.json');
    const repoContent = JSON.stringify(
      {
        schema: RULES_SCHEMA,
        version: 1,
        rules: [
          {
            id: 'shared.ext',
            type: 'pathClass',
            match: { glob: ['**/*.dat'] },
            effect: { class: 'ignore' },
          },
          {
            id: 'repo.only',
            type: 'pathClass',
            match: { glob: ['artifacts/**'] },
            effect: { class: 'doc' },
          },
        ],
      },
      null,
      2
    );
    await writeFile(repoRulesPath, repoContent, 'utf8');
    const repoHashBefore = sha256(await readFile(repoRulesPath));

    const store = createRulesStore({ dshHome });
    const pid = 'p0123456789abcdef';

    // Layer 0 builtin
    const builtins = [
      {
        id: 'builtin.check',
        enabled: true,
        type: 'verifyCommand',
        match: { exe: 'python', args: ['-m', 'py_compile'] },
        effect: { tier: 'A' },
        source: { kind: 'builtin' },
      },
      {
        id: 'shared.ext',
        enabled: true,
        type: 'pathClass',
        match: { glob: ['**/*.dat'] },
        effect: { class: 'code' },
        source: { kind: 'builtin' },
      },
    ];

    // Layer 1 global.learned
    await store.writeRule(
      'global',
      null,
      {
        id: 'shared.ext',
        type: 'pathClass',
        match: { glob: ['**/*.dat'] },
        effect: { class: 'doc' },
      },
      { by: 'learned' }
    );
    await store.writeRule(
      'global',
      null,
      {
        id: 'l.global-only',
        type: 'pathClass',
        match: { glob: ['**/*.glb'] },
        effect: { class: 'doc' },
      },
      { by: 'learned' }
    );

    // Layer 2 global.user overrides global.learned
    await store.writeRule(
      'global',
      null,
      {
        id: 'g.user-win',
        type: 'pathClass',
        match: { glob: ['**/*.glb'] },
        effect: { class: 'code' },
      },
      { by: 'user' }
    );

    // Layer 3 project.learned
    await store.writeRule(
      'project',
      pid,
      {
        id: 'l.proj-learned',
        type: 'pathClass',
        match: { glob: ['**/*.tmpdata'] },
        effect: { class: 'doc' },
      },
      { by: 'learned' }
    );

    // Layer 5 project.user disables builtin.check via override-only entry & overrides shared.ext?
    // First test WITHOUT project.user override on shared.ext -> repo layer (layer 4) should win!
    await store.disableRule('project', pid, 'builtin.check', { by: 'user' });

    let learnedOff = false;
    const compiler = createRuleCompiler({
      store,
      disableLearned: () => learnedOff,
      builtins,
    });

    await compiler.compile(pid, [repoRoot]);
    let q = compiler.queryFor(pid);

    // builtin.check disabled -> returns null (or delegates to builtinFn)
    assert.equal(q.classifyCommand('python3 -m py_compile a.py'), null);
    assert.equal(
      q.classifyCommand('python3 -m py_compile a.py', () => ({ tier: 'fallback', probe: false })).tier,
      'fallback'
    );

    // repo layer beats global.learned & builtin for shared.ext
    assert.equal(q.classifyPath('out/sample.dat'), 'ignore');
    assert.equal(q.classifyPath('artifacts/a.bin'), 'doc');
    // global.user beats global.learned
    assert.equal(q.classifyPath('mesh/a.glb'), 'code');
    // project.learned active when learnedOff=false
    assert.equal(q.classifyPath('cache/a.tmpdata'), 'doc');

    // Toggle disableLearned -> project.learned & global.learned immediately skipped!
    learnedOff = true;
    q = compiler.queryFor(pid);
    assert.equal(q.classifyPath('cache/a.tmpdata'), null);
    assert.equal(q.classifyPath('artifacts/a.bin'), 'doc'); // repo still active

    // Now add Layer 5 project.user overriding shared.ext -> beats repo layer!
    learnedOff = false;
    await store.writeRule(
      'project',
      pid,
      {
        id: 'shared.ext',
        type: 'pathClass',
        match: { glob: ['**/*.dat'] },
        effect: { class: 'doc' },
      },
      { by: 'user' }
    );
    await compiler.compile(pid, [repoRoot]);
    q = compiler.queryFor(pid);
    assert.equal(q.classifyPath('out/sample.dat'), 'doc');

    // Verify repo file untouched (SHA-256 identical, no .lock files created in repo/.dsh)
    const repoHashAfter = sha256(await readFile(repoRulesPath));
    assert.equal(repoHashAfter, repoHashBefore);
    const dshEntries = await readdir(join(repoRoot, '.dsh'));
    assert.deepEqual(dshEntries, ['slate-rules.json']);
  });
});

test('classifyCommand, runnerCovers (fileDependency + runnerCoverage), and projectMode', async () => {
  await withTempDir(async (dir) => {
    const store = createRulesStore({ dshHome: join(dir, 'dsh-home') });
    const pid = 'p1111222233334444';

    await store.writeRule('project', pid, {
      id: 'u.verify-none',
      type: 'verifyCommand',
      match: { exe: 'python', path: 'scripts/build_*.py' },
      effect: { tier: 'none' },
    });
    await store.writeRule('project', pid, {
      id: 'u.verify-script',
      type: 'verifyCommand',
      match: { exe: 'npm', script: 'smoke:all' },
      effect: { tier: 'A' },
    });
    await store.writeRule('project', pid, {
      id: 'u.probe',
      type: 'probeCommand',
      match: { exe: 'myprobe' },
      effect: { probe: true },
    });
    await store.writeRule('project', pid, {
      id: 'u.cov',
      type: 'runnerCoverage',
      match: { runner: 'pytest' },
      effect: { covers: ['src/**/*.py', 'tests/**/*.py'] },
    });
    await store.writeRule('project', pid, {
      id: 'u.dep',
      type: 'fileDependency',
      match: { from: ['data/reports/**'] },
      effect: { readBy: ['report-check'] },
    });
    await store.writeRule('project', pid, {
      id: 'u.mode',
      type: 'projectMode',
      match: { project: true },
      effect: { mode: 'general' },
    });

    const compiler = createRuleCompiler({ store });
    await compiler.compile(pid);
    const q = compiler.queryFor(pid);

    assert.deepEqual(q.classifyCommand('cd sub && python3 scripts/build_report.py --out a.pdf'), {
      tier: '',
      probe: false,
      matchedRuleId: 'u.verify-none',
    });
    assert.deepEqual(q.classifyCommand('npm run smoke:all'), {
      tier: 'A',
      probe: false,
      matchedRuleId: 'u.verify-script',
    });
    assert.deepEqual(q.classifyCommand('myprobe --status'), {
      tier: '',
      probe: true,
      matchedRuleId: 'u.probe',
    });
    assert.equal(q.classifyCommand('cargo test'), null);

    // runnerCoverage
    assert.equal(q.runnerCovers('pytest', 'src/app.py'), true);
    assert.equal(q.runnerCovers('pytest', 'docs/readme.md'), false);
    assert.equal(q.runnerCovers('eslint', 'src/app.js'), null);

    // fileDependency
    assert.equal(q.runnerCovers('pytest', 'data/reports/fig1.png'), false);
    assert.equal(q.runnerCovers('report-check', 'data/reports/fig1.png'), true);

    // projectMode
    assert.equal(q.projectMode(), 'general');
  });
});

// ---------------------------------------------------------------------------
// 4. Degradation to lastGood + fileError, version history & revertTo (AC-44)
// ---------------------------------------------------------------------------

test('AC-44: corrupt JSON, unknown schema, and >256 KiB fallback to lastGood with fileError', async () => {
  await withTempDir(async (dir) => {
    const store = createRulesStore({ dshHome: join(dir, 'dsh-home') });
    const pid = 'pabcdef0123456789';

    await store.writeRule('project', pid, {
      id: 'u.pdf',
      type: 'pathClass',
      match: { glob: ['**/*.pdf'] },
      effect: { class: 'doc' },
    });

    const compiler = createRuleCompiler({ store });
    await compiler.compile(pid);
    assert.equal(compiler.queryFor(pid).fileError, false);
    assert.equal(compiler.queryFor(pid).classifyPath('out/report.pdf'), 'doc');

    const projPath = join(store.paths.projectsDir, `${pid}.json`);

    // 1. Corrupt JSON -> falls back to lastGood + fileError: true
    await writeFile(projPath, '{broken json', 'utf8');
    const corrupt = await store.readProject(pid);
    assert.equal(corrupt.fileError, true);
    assert.equal(corrupt.rules.length, 1);
    assert.equal(corrupt.rules[0].id, 'u.pdf');
    await compiler.compile(pid);
    assert.equal(compiler.queryFor(pid).fileError, true);
    assert.equal(compiler.queryFor(pid).classifyPath('out/report.pdf'), 'doc');

    // 2. Unknown schema -> falls back to lastGood + fileError: true
    await writeFile(projPath, JSON.stringify({ schema: 'dsh-slate.rules/999', rules: [] }), 'utf8');
    const badSchema = await store.readProject(pid);
    assert.equal(badSchema.fileError, true);
    assert.equal(badSchema.rules[0].id, 'u.pdf');

    // 3. Oversized > 256 KiB -> falls back to lastGood + fileError: true
    await writeFile(projPath, ' '.repeat(RULES_MAX_BYTES + 128), 'utf8');
    const oversized = await store.readProject(pid);
    assert.equal(oversized.fileError, true);
    assert.equal(oversized.rules[0].id, 'u.pdf');
  });
});

test('version history: write, disable (30-day revokedKeys), enable, revert-to preserves user rules', async () => {
  await withTempDir(async (dir) => {
    let clock = Date.parse('2026-06-01T00:00:00.000Z');
    const store = createRulesStore({ dshHome: join(dir, 'dsh-home'), now: () => clock });
    const pid = 'p9999888877776666';

    const rLearned1 = {
      id: 'l.rule1',
      type: 'pathClass',
      match: { glob: ['**/*.pdf'] },
      effect: { class: 'doc' },
    };
    const rUser1 = {
      id: 'u.keepme',
      type: 'pathClass',
      match: { glob: ['assets/**'] },
      effect: { class: 'ignore' },
    };
    const rLearned2 = {
      id: 'l.rule2',
      type: 'pathClass',
      match: { glob: ['**/*.png'] },
      effect: { class: 'doc' },
    };

    // v1: add learned rule 1
    const w1 = await store.writeRule('project', pid, rLearned1, { by: 'learned', runId: 'run-1' });
    assert.equal(w1.version, 1);
    assert.equal(w1.action, 'add');

    // v2: add user rule 1
    clock += 1000;
    const w2 = await store.writeRule('project', pid, rUser1, { by: 'user' });
    assert.equal(w2.version, 2);

    // v3: add learned rule 2
    clock += 1000;
    const w3 = await store.writeRule('project', pid, rLearned2, { by: 'learned', runId: 'run-2' });
    assert.equal(w3.version, 3);

    // v4: user disables learned rule 2 -> enters 30-day revokedKeysInWindow
    clock += 1000;
    const d4 = await store.disableRule('project', pid, 'l.rule2', { by: 'user' });
    assert.equal(d4.version, 4);
    assert.equal(d4.rule.enabled, false);
    assert.ok(d4.rule.source.revokedAt);

    const revokedNow = await store.revokedKeysInWindow(pid);
    assert.equal(revokedNow.has(ruleDedupeKey(rLearned2)), true);

    // After 31 days -> cooled down (not in window)
    const savedClock = clock;
    clock += 31 * 86400_000;
    const revokedExpired = await store.revokedKeysInWindow(pid);
    assert.equal(revokedExpired.has(ruleDedupeKey(rLearned2)), false);
    clock = savedClock + 1000;

    // v5: enable learned rule 2 -> clears revokedAt and removes from revokedKeysInWindow
    const e5 = await store.enableRule('project', pid, 'l.rule2', { by: 'user' });
    assert.equal(e5.version, 5);
    assert.equal(e5.rule.enabled, true);
    assert.equal(e5.rule.source.revokedAt, undefined);
    const revokedAfterEnable = await store.revokedKeysInWindow(pid);
    assert.equal(revokedAfterEnable.has(ruleDedupeKey(rLearned2)), false);

    // v6: revertTo(1) -> restores learned rules to v1 (only l.rule1, no l.rule2),
    // while preserving user rule u.keepme untouched!
    clock += 1000;
    const rev = await store.revertTo('project', pid, 1);
    assert.equal(rev.version, 6);
    const ids = rev.rules.map((r) => r.id).sort();
    assert.deepEqual(ids, ['l.rule1', 'u.keepme']);

    const hist = await store.readHistory({ scope: 'project', projectId: pid });
    assert.deepEqual(
      hist.map((h) => h.action),
      ['add', 'add', 'add', 'disable', 'enable', 'revert-to']
    );
  });
});

// ---------------------------------------------------------------------------
// 5. 500-rule compiled query benchmark (< 0.5 ms per query, AC-44)
// ---------------------------------------------------------------------------

test('AC-44 performance: 500 compiled rules single query < 0.5 ms', async () => {
  await withTempDir(async (dir) => {
    const dshHome = join(dir, 'dsh-home');
    const store = createRulesStore({ dshHome });
    const pid = 'p5000500050005000';

    const rules = [];
    for (let i = 0; i < 200; i++) {
      rules.push({
        id: `p.ext.${i}`,
        enabled: true,
        type: 'pathClass',
        match: { glob: [`**/*.ext${i}`] },
        effect: { class: i % 2 === 0 ? 'doc' : 'ignore' },
        source: { kind: 'user' },
      });
    }
    for (let i = 0; i < 150; i++) {
      rules.push({
        id: `p.dir.${i}`,
        enabled: true,
        type: 'pathClass',
        match: { glob: [`dir_${i}/**`] },
        effect: { class: 'doc' },
        source: { kind: 'user' },
      });
    }
    for (let i = 0; i < 100; i++) {
      rules.push({
        id: `c.cmd.${i}`,
        enabled: true,
        type: 'verifyCommand',
        match: { exe: `tool_${i}`, args: ['check'] },
        effect: { tier: i % 3 === 0 ? 'none' : 'A' },
        source: { kind: 'user' },
      });
    }
    for (let i = 0; i < 50; i++) {
      rules.push({
        id: `r.cov.${i}`,
        enabled: true,
        type: 'runnerCoverage',
        match: { runner: `runner_${i}` },
        effect: { covers: [`pkg_${i}/**/*.py`] },
        source: { kind: 'user' },
      });
    }
    assert.equal(rules.length, 500);

    await mkdir(store.paths.projectsDir, { recursive: true });
    await writeFile(
      join(store.paths.projectsDir, `${pid}.json`),
      JSON.stringify({ schema: RULES_SCHEMA, version: 1, updatedAt: new Date().toISOString(), rules }),
      'utf8'
    );

    const compiler = createRuleCompiler({ store });
    await compiler.compile(pid);
    const q = compiler.queryFor(pid);
    assert.equal(q.rules.length, 500);

    // Warm up JIT
    for (let i = 0; i < 100; i++) {
      q.classifyPath('dir_99/sub/file.ext42');
      q.classifyCommand('tool_50 check --fast');
      q.runnerCovers('runner_25', 'pkg_25/mod.py');
    }

    const iterations = 2000;
    const t0 = performance.now();
    for (let i = 0; i < iterations; i++) {
      const clsExt = q.classifyPath('other/nested/out.ext199');
      const clsDir = q.classifyPath('dir_149/nested/report.txt');
      const cmd = q.classifyCommand('tool_99 check --verbose');
      const cov = q.runnerCovers('runner_49', 'pkg_49/sub/a.py');
      assert.equal(clsExt, 'ignore');
      assert.equal(clsDir, 'doc');
      assert.equal(cmd.tier, '');
      assert.equal(cov, true);
    }
    const elapsedMs = performance.now() - t0;
    const perQueryMs = elapsedMs / (iterations * 4);
    assert.ok(perQueryMs < 0.5, `Expected single query < 0.5 ms, got ${perQueryMs.toFixed(4)} ms`);
  });
});

test('edge cases: revertTo(0), re-enable builtin override, history cap at 2000 lines', async () => {
  await withTempDir(async (dir) => {
    const store = createRulesStore({ dshHome: join(dir, 'dsh-home') });
    const pid = 'pedge000000000001';

    const builtins = [
      {
        id: 'builtin.tsc',
        enabled: true,
        type: 'verifyCommand',
        match: { exe: 'tsc' },
        effect: { tier: 'A' },
        source: { kind: 'builtin' },
      },
    ];

    // Disable builtin via override-only entry, then re-enable it
    await store.disableRule('project', pid, 'builtin.tsc', { by: 'user' });
    const compiler = createRuleCompiler({ store, builtins });
    await compiler.compile(pid);
    assert.equal(compiler.queryFor(pid).classifyCommand('tsc --noEmit'), null);

    await store.enableRule('project', pid, 'builtin.tsc', { by: 'user' });
    await compiler.compile(pid);
    assert.deepEqual(compiler.queryFor(pid).classifyCommand('tsc --noEmit'), {
      tier: 'A',
      probe: false,
      matchedRuleId: 'builtin.tsc',
    });

    // Add learned + user rule, then revertTo(0) -> learned gone, user preserved
    await store.writeRule(
      'project',
      pid,
      { id: 'l.drop', type: 'pathClass', match: { glob: ['**/*.log'] }, effect: { class: 'ignore' } },
      { by: 'learned' }
    );
    await store.writeRule(
      'project',
      pid,
      { id: 'u.stay', type: 'pathClass', match: { glob: ['**/*.csv'] }, effect: { class: 'doc' } },
      { by: 'user' }
    );
    const rev0 = await store.revertTo('project', pid, 0);
    assert.deepEqual(
      rev0.rules.map((r) => r.id),
      ['u.stay']
    );

    // Pre-seed 2000 lines in history.jsonl and write one more -> stays capped at 2000
    const seedLines = Array.from({ length: 2000 }, (_, i) =>
      JSON.stringify({ ts: 1000 + i, scope: 'global', projectId: null, action: 'add', version: i + 1 })
    ).join('\n');
    await writeFile(store.paths.historyPath, `${seedLines}\n`, 'utf8');
    await store.writeRule(
      'project',
      pid,
      { id: 'u.cap', type: 'pathClass', match: { glob: ['**/*.tsv'] }, effect: { class: 'doc' } },
      { by: 'user' }
    );
    const allLines = (await readFile(store.paths.historyPath, 'utf8')).trim().split('\n');
    assert.equal(allLines.length, 2000);
    assert.equal(JSON.parse(allLines.at(-1)).ruleId, 'u.cap');
  });
});
