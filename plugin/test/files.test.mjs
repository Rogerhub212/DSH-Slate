// SPEC §2.8.1 (P25): per-session file changes — project-relative paths only, code vs doc,
// ignored paths, bash guesses, failed calls dropped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addTouch, classifyPath, compileGitignore, createRootResolver, dropCallTouches, fileToolPathOf, guessBashWrites, isHandoffDoc, NON_CODE_EXT, toProjectRelative } from '../src/files.js';

test('paths are stored relative to the project root; outside the root they are dropped', () => {
  const root = '/work/repo';
  assert.equal(toProjectRelative('/work/repo/src/a.js', { root, cwd: root }), 'src/a.js');
  assert.equal(toProjectRelative('src/a.js', { root, cwd: '/work/repo/pkg' }), 'pkg/src/a.js', 'relative to the session cwd');
  assert.equal(toProjectRelative('./README.md', { root, cwd: root }), 'README.md');
  assert.equal(toProjectRelative('/etc/passwd', { root, cwd: root }), '');
  assert.equal(toProjectRelative('../other/x.js', { root, cwd: root }), '');
  assert.equal(toProjectRelative('~/x.js', { root, cwd: root }), '');
  assert.equal(toProjectRelative('', { root }), '');
});

test('code vs doc files; node_modules, .git and .gitignore entries are ignored', () => {
  assert.equal(classifyPath('src/a.js'), 'code');
  assert.equal(classifyPath('README.md'), 'doc');
  assert.equal(classifyPath('notes.txt'), 'doc');
  assert.equal(classifyPath('guide.rst'), 'doc');
  assert.equal(classifyPath('book.adoc'), 'doc');
  assert.equal(classifyPath('docs/api.json'), 'doc', 'anything under docs/ is a doc');
  assert.equal(classifyPath('node_modules/x/index.js'), null);
  assert.equal(classifyPath('.git/config'), null);
  const ignored = compileGitignore('# build\ndist/\n*.log\n/coverage\n!keep.log\n**/tmp/**\n');
  assert.equal(classifyPath('dist/app.js', ignored), null);
  assert.equal(classifyPath('pkg/dist/app.js', ignored), null);
  assert.equal(classifyPath('debug.log', ignored), null);
  assert.equal(classifyPath('coverage/lcov.info', ignored), null);
  assert.equal(classifyPath('src/coverage.js', ignored), 'code', 'anchored rule only at the root');
  assert.equal(classifyPath('a/tmp/b.js', ignored), null);
  assert.equal(classifyPath('dist', ignored), 'code', 'a directory rule does not match a file of that name');
});

test('hand-off docs: .md at the root or in docs/', () => {
  assert.equal(isHandoffDoc('HANDOFF.md'), true);
  assert.equal(isHandoffDoc('docs/notes.md'), true);
  assert.equal(isHandoffDoc('docs/deep/notes.md'), false);
  assert.equal(isHandoffDoc('src/a.md'), false);
  assert.equal(isHandoffDoc('NOTES.txt'), false);
});

test('write / edit: file_path from the call arguments (JSON string)', () => {
  assert.equal(fileToolPathOf({ name: 'write', arguments: JSON.stringify({ file_path: 'src/a.js' }) }), 'src/a.js');
  assert.equal(fileToolPathOf({ name: 'edit', arguments: { file_path: '/abs/b.js' } }), '/abs/b.js');
  assert.equal(fileToolPathOf({ name: 'bash', arguments: '{"command":"ls"}' }), '');
  assert.equal(fileToolPathOf({ name: 'write', arguments: 'not json' }), '');
});

test('bash guesses: sed -i, > / >>, mv, cp, tee; nothing from reads, variables or devices', () => {
  assert.deepEqual(guessBashWrites("sed -i 's/a/b/' src/a.js").sort(), ['src/a.js']);
  assert.deepEqual(guessBashWrites('printf x > src/b.js && echo y >> notes.txt').sort(), ['notes.txt', 'src/b.js']);
  assert.deepEqual(guessBashWrites('mv old.js new.js').sort(), ['new.js', 'old.js']);
  assert.deepEqual(guessBashWrites('cp a.js b.js'), ['b.js']);
  assert.deepEqual(guessBashWrites('echo hi | tee out.txt'), ['out.txt']);
  assert.deepEqual(guessBashWrites('cat src/a.js'), []);
  assert.deepEqual(guessBashWrites('npm test 2>&1 > /dev/null'), []);
  assert.deepEqual(guessBashWrites('echo $X > "$OUT"'), []);
  assert.deepEqual(guessBashWrites('cmd 2>err.log'), [], 'fd redirections are not file writes we track');
});

test('touch list: sliding window of 200; a failed call drops its touches', () => {
  const list = [];
  for (let i = 0; i < 250; i += 1) addTouch(list, { path: `f${i}.js`, at: i, via: 'tool', turn: 1, callId: `c${i}` });
  assert.equal(list.length, 200);
  assert.equal(list[0].path, 'f50.js');
  assert.equal(dropCallTouches(list, 'c249'), true);
  assert.equal(list.some((t) => t.callId === 'c249'), false);
  assert.equal(dropCallTouches(list, 'missing'), false);
});

test('root resolver: walks up to the .git folder and loads the root .gitignore (cached)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-files-'));
  try {
    await mkdir(join(dir, '.git'));
    await mkdir(join(dir, 'pkg', 'src'), { recursive: true });
    await writeFile(join(dir, '.gitignore'), 'build/\n');
    const roots = createRootResolver();
    assert.equal(roots.rootOf(join(dir, 'pkg')), join(dir, 'pkg'), 'cwd until resolved');
    await roots.prime(join(dir, 'pkg'));
    assert.equal(roots.rootOf(join(dir, 'pkg')), dir);
    assert.equal(roots.ignoredFor(dir)('build/x.js'), true);
    assert.equal(roots.ignoredFor(dir)('src/x.js'), false);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('AC-41: non-code artifacts (media, office docs, archives, fonts, binaries, data) default to doc', () => {
  const nonCodeSamples = [
    'report/final.pdf',
    'charts/fig1.png',
    'photos/pic.JPG',
    'photos/pic.jpeg',
    'anim.gif',
    'hero.webp',
    'scan.bmp',
    'scan.tiff',
    'scan.tif',
    'favicon.ico',
    'diagram.svg',
    'design/hero.psd',
    'design/logo.ai',
    'design/wireframe.fig',
    'design/mock.sketch',
    'deck.pptx',
    'legacy.ppt',
    'spec.docx',
    'old.doc',
    'data/table.xlsx',
    'data/old.xls',
    'data/measurements.csv',
    'data/table.tsv',
    'bundle.zip',
    'bundle.tar',
    'bundle.gz',
    'bundle.tgz',
    'bundle.bz2',
    'bundle.xz',
    'bundle.7z',
    'bundle.rar',
    'demo.mp4',
    'demo.mov',
    'demo.avi',
    'demo.mkv',
    'audio.mp3',
    'audio.wav',
    'audio.flac',
    'audio.ogg',
    'fonts/inter.ttf',
    'fonts/inter.otf',
    'fonts/inter.woff',
    'fonts/inter.woff2',
    'fonts/inter.eot',
    'artifacts/firmware.bin',
    'artifacts/app.exe',
    'artifacts/lib.dll',
    'artifacts/lib.so',
    'artifacts/lib.dylib',
    'artifacts/installer.dmg',
    'artifacts/installer.pkg',
    'artifacts/module.wasm',
    'data/runs.parquet',
    'data/runs.feather',
    'data/runs.arrow',
  ];
  for (const sample of nonCodeSamples) {
    assert.equal(NON_CODE_EXT.test(sample), true, `NON_CODE_EXT should match ${sample}`);
    assert.equal(classifyPath(sample), 'doc', `${sample} should default to doc`);
  }

  for (const codeSample of ['src/app.js', 'src/main.ts', 'scripts/plot.py', 'src/lib.rs', 'cmd/main.go', 'package.json', 'Makefile']) {
    assert.equal(NON_CODE_EXT.test(codeSample), false, `NON_CODE_EXT should not match ${codeSample}`);
    assert.equal(classifyPath(codeSample), 'code', `${codeSample} should remain code`);
  }
});

test('AC-41: classifyPath supports ruleClassify overrides while preserving ignore guards', () => {
  const rule = (p) => {
    if (p.endsWith('.pdf')) return 'code';
    if (p.startsWith('generated/')) return 'doc';
    if (p.startsWith('scratch/')) return 'ignore';
    return null;
  };
  assert.equal(classifyPath('report/check.pdf', null, rule), 'code', 'rule overrides non-code to code');
  assert.equal(classifyPath('generated/bundle.js', null, rule), 'doc', 'rule overrides code to doc');
  assert.equal(classifyPath('scratch/tmp.py', null, rule), null, 'rule ignore returns null');
  assert.equal(classifyPath('src/app.py', null, rule), 'code', 'null rule falls through to builtin code');
  assert.equal(classifyPath('charts/out.png', null, rule), 'doc', 'null rule falls through to builtin doc');

  let called = false;
  const spy = () => {
    called = true;
    return 'code';
  };
  assert.equal(classifyPath('', null, spy), null);
  assert.equal(classifyPath('../escape.js', null, spy), null);
  assert.equal(classifyPath('node_modules/pkg/a.js', null, spy), null);
  assert.equal(classifyPath('.git/HEAD', null, spy), null);
  assert.equal(classifyPath('dist/a.js', (p) => p.startsWith('dist/'), spy), null);
  assert.equal(called, false, 'hard ignore guards run before ruleClassify');

  assert.equal(
    classifyPath('charts/a.png', null, () => {
      throw new Error('boom');
    }),
    'doc',
    'throwing ruleClassify falls back to builtin',
  );
});

test('builtin rules: agent/IDE/scratch/vendor/build dirs, agent rules, generated/temp exts, extensionless docs, and lockfile boundary', () => {
  // AI Agent / IDE config & temp/scratch dirs -> ignored (null)
  const ignoreDirs = [
    '.claude/settings.json',
    '.cursor/rules/foo.ts',
    '.codex/config.toml',
    '.windsurf/rules.json',
    '.roo/mode.json',
    '.cline/state.json',
    '.kiro/spec.json',
    '.gemini/tmp.js',
    '.dsh/state.json',
    '.vscode/settings.json',
    '.idea/workspace.xml',
    'tmp/run.py',
    'sub/tmp/helper.js',
    'temp/check.sh',
    '.tmp/cache.js',
    '.scratch/probe.mjs',
    'scratch/test.py',
    'test-results/trace.json',
    'playwright-report/index.html',
    // Vendor & standard build/cache dirs
    'Pods/AFNetworking/AF.m',
    'bower_components/jquery/index.js',
    '.venv/lib/site.py',
    'venv/bin/activate.py',
    'pkg/__pycache__/mod.pyc',
    '.pytest_cache/v/cache/nodeids',
    '.mypy_cache/3.12/app.json',
    '.ruff_cache/0.8/state',
    '.tox/py312/lib.py',
    '.nox/test/lib.py',
    'dist/bundle.js',
    'build/output.js',
    'out/app.js',
    'out/firmware.bin',
    'coverage/lcov.info',
    '.next/static/chunk.js',
    '.nuxt/types.d.ts',
    '.vite/deps/chunk.js',
    '.turbo/cache/meta.json',
    '.cache/babel/a.json',
  ];
  for (const p of ignoreDirs) {
    assert.equal(classifyPath(p), null, `${p} should be builtin ignored (null)`);
  }
  // Directory rules must NOT match bare root files of the same name or lowercase `pods/`
  assert.equal(classifyPath('tmp'), 'code');
  assert.equal(classifyPath('build'), 'code');
  assert.equal(classifyPath('pkg/pods/handler.go'), 'code');

  // Generated / log / temp / backup / swap / OS files -> ignored (null)
  const ignoreFiles = [
    'public/app.min.js',
    'public/styles.min.css',
    'public/app.js.map',
    'logs/server.log',
    'config.json.bak',
    'draft.tmp',
    '.app.js.swp',
    '.app.js.swo',
    'merge.js.orig',
    'daemon.pid',
    '.DS_Store',
    'src/.DS_Store',
  ];
  for (const p of ignoreFiles) {
    assert.equal(classifyPath(p), null, `${p} should be builtin ignored (null)`);
  }

  // Non-.md agent rule files, extensionless docs, and ignore/editor configs -> doc
  const docFiles = [
    '.cursorrules',
    '.windsurfrules',
    '.roorules',
    '.clinerules',
    'rules/frontend.mdc',
    '.aider.conf.yml',
    '.aiderignore',
    '.aider.input.history',
    'LICENSE',
    'LICENCE',
    'NOTICE',
    'AUTHORS',
    'CHANGELOG',
    'sub/LICENSE',
    '.gitignore',
    '.gitattributes',
    '.editorconfig',
    '.prettierignore',
    '.eslintignore',
  ];
  for (const p of docFiles) {
    assert.equal(classifyPath(p), 'doc', `${p} should classify as doc`);
  }

  // Declarative ruleClassify can still override all new builtin dirs/files/exts
  const forceCode = () => 'code';
  for (const p of ['tmp/run.py', '.claude/hook.js', 'dist/app.js', 'app.min.js', 'debug.log', '.DS_Store', 'LICENSE', '.cursorrules']) {
    assert.equal(classifyPath(p, null, forceCode), 'code', `ruleClassify must be able to override ${p}`);
  }

  // Boundary: lockfiles must NOT be hardcoded as non-code/ignored
  for (const lockfile of ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'Cargo.lock', 'uv.lock', 'go.sum']) {
    assert.equal(classifyPath(lockfile), 'code', `${lockfile} must remain code (not hardcoded)`);
  }
});
