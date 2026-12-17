// FR-33 / FR-34 / AC-40 / AC-41: project work mode detection, per-project reminder policy,
// and built-in single-language runner path coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CODE_MANIFEST_FILES,
  CODE_REMIND_KINDS,
  detectProjectMode,
  effectiveProjectMode,
  effectiveProjectRemind,
  GENERAL_REMIND_KINDS,
  PROJECT_MODES,
} from '../src/project-mode.js';
import { BUILTIN_RUNNER_COVERS, runnerCoversPath } from '../src/runner-scope.js';
import { effectiveRemind, REMIND_KINDS, resolveSettings } from '../src/settings.js';

test('AC-40: project mode constants partition all 8 reminder kinds cleanly', () => {
  assert.deepEqual(PROJECT_MODES, ['auto', 'code', 'general']);
  assert.equal(Object.isFrozen(PROJECT_MODES), true);
  assert.deepEqual([...CODE_REMIND_KINDS].sort(), ['failing', 'gap', 'regress', 'stale']);
  assert.deepEqual([...GENERAL_REMIND_KINDS].sort(), ['conflict', 'loop', 'recon', 'relay']);

  const union = new Set([...CODE_REMIND_KINDS, ...GENERAL_REMIND_KINDS]);
  assert.equal(union.size, CODE_REMIND_KINDS.size + GENERAL_REMIND_KINDS.size, 'groups are disjoint');
  assert.deepEqual([...union].sort(), [...REMIND_KINDS].sort(), 'groups cover every reminder kind');
  assert.equal(CODE_MANIFEST_FILES.has('package.json'), true);
  assert.equal(CODE_MANIFEST_FILES.has('pyproject.toml'), true);
  assert.equal(CODE_MANIFEST_FILES.has('Cargo.toml'), true);
  assert.equal(CODE_MANIFEST_FILES.has('go.mod'), true);
});

test('AC-40: detectProjectMode classifies report dirs as general and manifest dirs as code', async () => {
  const base = await mkdtemp(join(tmpdir(), 'dsh-slate-mode-'));
  try {
    const reportDir = join(base, 'demo-report');
    await mkdir(join(reportDir, 'scripts'), { recursive: true });
    await writeFile(join(reportDir, 'progress.md'), '# test\n');
    await writeFile(join(reportDir, 'report.pdf'), '%PDF-1.4\n');
    await writeFile(join(reportDir, 'chart.png'), 'png');
    await writeFile(join(reportDir, 'scripts', 'plot.py'), 'print(1)\n');
    assert.equal(await detectProjectMode(reportDir), 'general');
    assert.equal(await detectProjectMode([reportDir]), 'general');

    const manifestCases = [
      ['node-app', 'package.json'],
      ['py-app', 'pyproject.toml'],
      ['rust-app', 'Cargo.toml'],
      ['go-app', 'go.mod'],
      ['make-app', 'Makefile'],
      ['ts-app', 'tsconfig.json'],
      ['csharp-proj', 'App.csproj'],
      ['fsharp-proj', 'App.fsproj'],
      ['vb-proj', 'App.vbproj'],
      ['csharp-sln', 'Workspace.sln'],
      ['nix-flake', 'flake.nix'],
      ['nix-shell', 'shell.nix'],
      ['bazel-mod', 'MODULE.bazel'],
      ['bazel-ws', 'WORKSPACE'],
      ['bazel-build', 'BUILD.bazel'],
      ['scala-sbt', 'build.sbt'],
      ['clj-deps', 'deps.edn'],
      ['clj-lein', 'project.clj'],
      ['py-reqs', 'requirements.txt'],
    ];
    for (const [folder, manifest] of manifestCases) {
      const dir = join(base, folder);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, manifest), '');
      assert.equal(await detectProjectMode(dir), 'code', `${manifest} should detect as code`);
    }

    // Xcode bundle directories (*.xcodeproj / *.xcworkspace) must detect as code
    for (const [folder, bundleDir] of [
      ['xcode-proj', 'MyApp.xcodeproj'],
      ['xcode-ws', 'MyApp.xcworkspace'],
    ]) {
      const dir = join(base, folder);
      await mkdir(join(dir, bundleDir), { recursive: true });
      assert.equal(await detectProjectMode(dir), 'code', `${bundleDir}/ should detect as code`);
    }

    // Bare suffix directory (no stem) or ordinary directory must remain general
    const bareXcodeDir = join(base, 'bare-xcode');
    await mkdir(join(bareXcodeDir, '.xcodeproj'), { recursive: true });
    assert.equal(await detectProjectMode(bareXcodeDir), 'general', '.xcodeproj without stem is not a manifest');

    assert.equal(
      await detectProjectMode([reportDir, join(base, 'py-app')]),
      'code',
      'any root containing a manifest makes the project code',
    );

    const dirNamedManifest = join(base, 'dir-manifest');
    await mkdir(join(dirNamedManifest, 'Makefile'), { recursive: true });
    assert.equal(await detectProjectMode(dirNamedManifest), 'general', 'a directory named Makefile is not a manifest file');

    assert.equal(await detectProjectMode(join(base, 'does-not-exist')), 'general');
    assert.equal(await detectProjectMode([]), 'general');
    assert.equal(await detectProjectMode(''), 'general');
    assert.equal(await detectProjectMode(null), 'general');
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('AC-40: effectiveProjectMode enforces manual > rule > detected precedence', () => {
  assert.equal(effectiveProjectMode('code', 'general', 'general'), 'code');
  assert.equal(effectiveProjectMode('general', 'code', 'code'), 'general');
  assert.equal(effectiveProjectMode('auto', 'general', 'code'), 'code');
  assert.equal(effectiveProjectMode('auto', 'code', 'general'), 'general');
  assert.equal(effectiveProjectMode('auto', 'code', null), 'code');
  assert.equal(effectiveProjectMode('auto', 'general', undefined), 'general');
  assert.equal(effectiveProjectMode(undefined, 'code'), 'code');
  assert.equal(effectiveProjectMode(null, 'unknown'), 'general');
});

test('AC-40: effectiveProjectRemind disables code kinds in general mode without mutating global config', () => {
  const globalStandard = effectiveRemind(resolveSettings({ remindLevel: 'standard', remindEnabled: true }), { env: {}, strataLines: true });
  const inCode = effectiveProjectRemind(globalStandard, 'code');
  assert.equal(inCode, globalStandard, 'code mode preserves globalRemind directly');
  assert.equal(inCode.types.failing, true);
  assert.equal(inCode.types.gap, false, '0.3.2 removes speculative gap reminders');
  assert.equal(inCode.types.stale, false, '0.3.2 removes speculative stale reminders');
  assert.equal(inCode.types.regress, false, '0.3.2 removes speculative regress reminders');
  for (const k of GENERAL_REMIND_KINDS) assert.equal(inCode.types[k], true);

  const inGeneral = effectiveProjectRemind(globalStandard, 'general');
  assert.notEqual(inGeneral, globalStandard);
  assert.notEqual(inGeneral.types, globalStandard.types);
  for (const k of CODE_REMIND_KINDS) {
    assert.equal(inGeneral.types[k], false, `general mode disables ${k}`);
  }
  assert.equal(globalStandard.types.failing, true, 'globalStandard.failing is not mutated');
  for (const k of GENERAL_REMIND_KINDS) {
    assert.equal(inGeneral.types[k], globalStandard.types[k], `general mode preserves ${k}`);
  }

  // Respects individually disabled general kinds (e.g. restrained turns off relay/recon)
  const globalRestrained = effectiveRemind(resolveSettings({ remindLevel: 'restrained', remindEnabled: true }), { env: {}, strataLines: true });
  const restrainedGeneral = effectiveProjectRemind(globalRestrained, 'general');
  assert.equal(restrainedGeneral.types.conflict, true);
  assert.equal(restrainedGeneral.types.loop, true);
  assert.equal(restrainedGeneral.types.relay, false);
  assert.equal(restrainedGeneral.types.recon, false);
  for (const k of CODE_REMIND_KINDS) assert.equal(restrainedGeneral.types[k], false);

  assert.equal(effectiveProjectRemind(null, 'general'), null);
});

test('AC-41: runnerCoversPath scopes built-in Python, TypeScript, Rust, and Go checkers', () => {
  assert.ok(BUILTIN_RUNNER_COVERS.python);
  assert.ok(BUILTIN_RUNNER_COVERS.typescript);
  assert.ok(BUILTIN_RUNNER_COVERS.rust);
  assert.ok(BUILTIN_RUNNER_COVERS.go);

  // Python checkers
  for (const sig of [
    'python -m py_compile',
    'python3 -m py_compile',
    'python.exe -m py_compile',
    'C:\\Python312\\python.exe -m py_compile',
    '/usr/bin/python3.11 -m unittest',
    'py_compile',
    'compileall',
    'ruff',
    'ruff check',
    'mypy',
    'flake8',
    'pylint',
    'pyright',
    'basedpyright',
    'ty',
    'ty check',
    'pyrefly',
    'pyrefly check',
    'bandit',
    'pytest',
    'unittest',
  ]) {
    assert.equal(runnerCoversPath(sig, 'scripts/build.py'), true, `${sig} covers .py`);
    assert.equal(runnerCoversPath(sig, './src\\stubs.pyi'), true, `${sig} covers .pyi with normalization`);
    assert.equal(runnerCoversPath(sig, 'pyproject.toml'), true, `${sig} covers pyproject.toml`);
    assert.equal(runnerCoversPath(sig, 'sub/setup.cfg'), true, `${sig} covers setup.cfg`);
    assert.equal(runnerCoversPath(sig, 'setup.py'), true, `${sig} covers setup.py`);
    assert.equal(runnerCoversPath(sig, 'requirements-dev.txt'), true, `${sig} covers requirements*.txt`);
    assert.equal(runnerCoversPath(sig, 'report/fig1.png'), false, `${sig} ignores .png`);
    assert.equal(runnerCoversPath(sig, 'report/out.pdf'), false, `${sig} ignores .pdf`);
    assert.equal(runnerCoversPath(sig, 'src/app.ts'), false, `${sig} ignores .ts`);
  }

  // TypeScript / JS
  for (const sig of [
    'tsc',
    'TSC --noEmit',
    'npx tsc',
    'pnpm tsc',
    'yarn tsc',
    'tsc.cmd',
    'tsgo',
    'npx tsgo',
    'tsgolint',
    'oxfmt --check',
    'dprint check',
    'knip',
    'pnpm knip',
  ]) {
    for (const covered of [
      'src/a.ts',
      'src/App.tsx',
      'src/a.mts',
      'src/a.cts',
      'src/a.js',
      'src/App.jsx',
      'src/a.mjs',
      'src/a.cjs',
      'tsconfig.json',
      'packages/web/tsconfig.build.json',
      'package.json',
    ]) {
      assert.equal(runnerCoversPath(sig, covered), true, `${sig} covers ${covered}`);
    }
    assert.equal(runnerCoversPath(sig, 'src/app.py'), false, `${sig} ignores .py`);
    assert.equal(runnerCoversPath(sig, 'assets/logo.png'), false, `${sig} ignores .png`);
  }

  // Rust
  for (const sig of ['cargo', 'cargo test', 'cargo clippy', 'clippy']) {
    for (const covered of ['src/lib.rs', 'Cargo.toml', 'Cargo.lock', 'build.rs', 'crates/a/Cargo.toml']) {
      assert.equal(runnerCoversPath(sig, covered), true, `${sig} covers ${covered}`);
    }
    assert.equal(runnerCoversPath(sig, 'src/app.ts'), false, `${sig} ignores .ts`);
    assert.equal(runnerCoversPath(sig, 'report.pdf'), false, `${sig} ignores .pdf`);
  }

  // Go
  for (const sig of ['go', 'go test', 'go vet', 'gotestsum', 'golangci-lint', 'staticcheck']) {
    for (const covered of ['main.go', 'pkg/api/handler.go', 'go.mod', 'go.sum']) {
      assert.equal(runnerCoversPath(sig, covered), true, `${sig} covers ${covered}`);
    }
    assert.equal(runnerCoversPath(sig, 'src/app.py'), false, `${sig} ignores .py`);
    assert.equal(runnerCoversPath(sig, 'diagram.png'), false, `${sig} ignores .png`);
  }
});

test('AC-41: runnerCoversPath handles unknown runners, empty paths, and custom ruleCheck overrides', () => {
  // Unknown runners default to covering all paths
  for (const sig of ['npm test', 'make test', 'node --test', 'python script.py', '']) {
    assert.equal(runnerCoversPath(sig, 'src/app.js'), true, `${sig || '(empty)'} covers code paths by default`);
    assert.equal(runnerCoversPath(sig, 'data/schema.json'), true);
  }

  // Empty / unusable paths always return false
  assert.equal(runnerCoversPath('npm test', ''), false);
  assert.equal(runnerCoversPath('npm test', '   '), false);
  assert.equal(runnerCoversPath('npm test', './'), false);
  assert.equal(runnerCoversPath('python -m py_compile', ''), false);

  // Custom ruleCheck overrides builtin when returning boolean, falls back on null/undefined/throw
  let seen = null;
  const rule = (sig, rel) => {
    seen = { sig, rel };
    if (rel === 'config/schema.json') return true;
    if (rel === 'src/ignored.py') return false;
    return null;
  };
  assert.equal(runnerCoversPath('python -m py_compile', './config\\schema.json', rule), true);
  assert.deepEqual(seen, { sig: 'python -m py_compile', rel: 'config/schema.json' });
  assert.equal(runnerCoversPath('python -m py_compile', 'src/ignored.py', rule), false);
  assert.equal(runnerCoversPath('python -m py_compile', 'src/real.py', rule), true, 'null falls back to builtin true');
  assert.equal(runnerCoversPath('python -m py_compile', 'chart.png', rule), false, 'null falls back to builtin false');
  assert.equal(
    runnerCoversPath('python -m py_compile', 'src/real.py', () => {
      throw new Error('rule error');
    }),
    true,
    'throwing ruleCheck falls back to builtin',
  );
});
