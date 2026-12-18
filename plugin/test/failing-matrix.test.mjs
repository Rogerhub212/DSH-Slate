// 0.2.2 failing-fix, layer 1 (SPEC §2.7.3 rules 2 and 8): a table-driven matrix. Each core
// command is wrapped in every setup prefix × connector × quoting form, and in every wrapper
// (`sudo`, `time`, `npx`, …). For every combination:
//   - the check tier and the runner signature are those of the bare core command;
//   - a failing probe, file operation or temp script never becomes a check (no failing / loop /
//     regress, which all read `countsAsCheck` results keyed by `runnerSigOf`);
//   - a failing real test / build / lint / typecheck is always a tier-A check.
// A sample of combinations also runs through the session facts end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyExecution, countsAsCheck, runnerSigOf, shellCheckTier } from '../src/observer.js';
import { parseShellOutputStatus } from '../src/evidence.js';
import { sessionHost } from './helpers/session-host.mjs';

const FAILED = { status: 'failed' };
const PASSED = { status: 'passed' };

// ------------------------------------------------------------------ cores

/** Real checks: tier A. `wrap`: also valid behind `npx` / `pnpm exec`. */
const CHECKS = [
  'npm test', 'npm run test', 'npm run build', 'pnpm test', 'pnpm run lint', 'yarn test', 'yarn build',
  'bun test', 'bun run typecheck', 'pytest -q', 'python -m pytest tests', 'python3 -m pytest -x',
  'go test ./...', 'cargo test', 'cargo build --release', 'mvn test', 'mvn -q verify', 'gradle test',
  './gradlew build', 'dotnet test', 'make test', 'make check',
  ...['tsc --noEmit', 'eslint .', 'vitest run', 'jest --ci'].map((c) => ({ cmd: c, wrap: true })),
  'ruff check .', 'mypy src',
].map((c) => (typeof c === 'string' ? { cmd: c } : c));

/** Probes: a failure is routine (`ls` of a path that should be gone). */
const PROBES = [
  'ls missing-dir', 'ls -la "old dir"', 'test -e old', '[ -d old ]', 'Test-Path "C:\\Users\\S\\old"',
  'Get-ChildItem C:\\nope', 'git status --short', 'git rev-parse --show-toplevel', 'which node', 'where python',
];

/** File operations: a failure is the model's business, not a check. */
const FILE_OPS = [
  'mv old new', 'cp -r a b', 'rm -rf build', 'Move-Item old new -ErrorAction Stop', 'Rename-Item old new',
  'Remove-Item -Recurse -Force old', 'cat > out.txt <<\'EOF\'\nnpm test && cargo test\nEOF',
  'cat >> log.md <<EOF\npytest -q\nEOF', 'echo hi | tee out.log', 'tee -a notes.txt < in.txt',
];

/** Temp scripts: never tier A (B for a check-like name, else not a check). */
const TEMP_SCRIPTS = ['node x.mjs', 'python check_x.py', 'node scripts/verify-gone.mjs', 'python sim.py'];

// ------------------------------------------------------------------ prefixes, connectors, quoting

const PATHS = [
  'proj', "'my proj'", '"my proj"', 'my\\ proj', '"C:\\Users\\S\\a b"', '"C:\\proj\\"', "'C:\\a b'",
  '"/Users/s/项目 目录"', 'C:/Users/S/Documents/Coding/Detector',
];

/** Setup statements joined to the core by a connector. */
const STATEMENT_PREFIXES = [
  ...PATHS.map((p) => `cd ${p}`),
  // pushd / Set-Location: the hardest quoting forms only (cd carries the full list)
  ...[PATHS[2], PATHS[4], PATHS[5], PATHS[7]].map((p) => `pushd ${p}`),
  ...[PATHS[1], PATHS[4], PATHS[5], PATHS[6]].map((p) => `Set-Location ${p}`),
  'FOO=1', 'ROOT="a b"', 'ROOT=$(git rev-parse --show-toplevel)', `SIM=$(node -p "require('path').resolve('a (b)')")`,
  'V=`node -v`', 'export CI=1', 'export PATH="$PWD/bin:$PATH"', '$env:CI="1"', '$env:NODE_OPTIONS = "--max-old-space-size=4096"',
  'set CI=1', 'cd "$(git rev-parse --show-toplevel)"',
];

const CONNECTORS = {
  and: (p, c) => `${p} && ${c}`,
  semi: (p, c) => `${p}; ${c}`,
  or: (p, c) => `${p} || ${c}`,
  pipe: (p, c) => `${p} && ${c} 2>&1 | tail -n 20`,
  subshell: (p, c) => `(${p} && ${c})`,
  subst: (p, c) => `${p} && echo "start $(date +%s)" && ${c}`,
  backtick: (p, c) => `${p} && echo \`date\` && ${c}`,
  newline: (p, c) => `${p}\n${c}`,
  heredoc: (p, c) => `cat > notes.txt <<'EOF'\nnpm test && cargo test && pytest\nEOF\n${p} && ${c}`,
};

/** Wrappers in front of the core itself. `npx` / `pnpm exec` only for `wrap` cores. */
const WRAPPERS = ['FOO=1 ', 'CI=true NODE_ENV=test ', 'sudo ', 'sudo -E ', 'time ', 'timeout 300 ', 'timeout -k 5 60 ', 'env CI=1 '];
const PKG_WRAPPERS = ['npx ', 'npx --yes ', 'pnpm exec ', 'pnpm dlx '];

function* combos(core) {
  const cores = [core.cmd, ...WRAPPERS.map((w) => w + core.cmd), ...(core.wrap ? PKG_WRAPPERS.map((w) => w + core.cmd) : [])];
  for (const c of cores) {
    yield c;
    for (const p of STATEMENT_PREFIXES) for (const join of Object.values(CONNECTORS)) yield join(p, c);
  }
}

// A file-op core whose here-document is followed on the same line (`EOF 2>&1 | tail`,
// `EOF)`) is not valid shell; such combinations only check that nothing becomes a check.
const isHeredocCore = (c) => /<</.test(c);

let total = 0;

test('[M1] checks: tier A and the bare runner signature under every prefix / connector / quoting / wrapper', (t) => {
  let n = 0;
  for (const core of CHECKS) {
    const tier = shellCheckTier(core.cmd);
    const sig = runnerSigOf(core.cmd);
    assert.equal(tier, 'A', core.cmd);
    assert.notEqual(sig, '', core.cmd);
    for (const cmd of combos(core)) {
      n += 1;
      assert.equal(shellCheckTier(cmd), 'A', cmd);
      assert.equal(runnerSigOf(cmd), sig, cmd);
      // A real failure is always reported (exit code 1 is read even through masking forms).
      assert.equal(parseShellOutputStatus('FAIL\n[exit code: 1]', false, cmd).status, 'failed', cmd);
      assert.deepEqual(classifyExecution(cmd, FAILED), { interesting: true, tier: 'A' }, cmd);
    }
  }
  total += n;
  t.diagnostic(`check combinations: ${n}`);
});

for (const [name, list] of [['probes', PROBES], ['file operations', FILE_OPS]]) {
  test(`[M2] ${name}: a failure never becomes evidence or a check, under every combination`, (t) => {
    let n = 0;
    for (const cmd0 of list) {
      assert.equal(shellCheckTier(cmd0), '', cmd0);
      for (const cmd of combos({ cmd: cmd0 })) {
        n += 1;
        assert.equal(shellCheckTier(cmd), '', cmd);
        const failed = classifyExecution(cmd, FAILED);
        assert.equal(failed, null, cmd);
        assert.equal(classifyExecution(cmd, PASSED), null, cmd);
        // (No runner-signature check: only check results are keyed by runner.)
      }
    }
    total += n;
    t.diagnostic(`${name} combinations: ${n}`);
  });
}

test('[M3] temp scripts: never tier A; a failure never counts as a check', (t) => {
  let n = 0;
  for (const cmd0 of TEMP_SCRIPTS) {
    const tier0 = shellCheckTier(cmd0);
    assert.notEqual(tier0, 'A', cmd0);
    for (const cmd of combos({ cmd: cmd0 })) {
      n += 1;
      assert.equal(shellCheckTier(cmd), tier0, cmd);
      assert.equal(runnerSigOf(cmd), runnerSigOf(cmd0), cmd);
      const v = classifyExecution(cmd, FAILED);
      assert.equal(countsAsCheck(v ? { ...v, status: 'failed' } : null), false, cmd);
    }
  }
  total += n;
  t.diagnostic(`temp script combinations: ${n}`);
});

test('[M4] a script written by the same command (heredoc / cat > / tee / Set-Content) is tier B', (t) => {
  // A here-document's `&&` / `;` goes on the marker line: `cat > f <<'EOF' && node f\n…\nEOF`.
  const heredoc = (head, body, end) => ({
    and: (r) => `${head} && ${r}\n${body}\n${end}`,
    semi: (r) => `${head}; ${r}\n${body}\n${end}`,
    newline: (r) => `${head}\n${body}\n${end}\n${r}`,
  });
  const plain = (w) => ({ and: (r) => `${w} && ${r}`, semi: (r) => `${w}; ${r}`, newline: (r) => `${w}\n${r}` });
  const writers = [
    (f) => heredoc(`cat > ${f} <<'EOF'`, 'console.log(1) // npm test', 'EOF'),
    (f) => heredoc(`cat >> ${f} <<EOF`, 'x', 'EOF'),
    (f) => heredoc(`cat <<-EOF > ${f}`, '\tpytest -q', '\tEOF'),
    (f) => plain(`echo "x" > ${f}`),
    (f) => plain(`printf 'x' | tee ${f}`),
    (f) => plain(`@'\nnpm test\n'@ | Set-Content ${f}`),
  ];
  const runs = [['dbg2.mjs', (f) => `node ${f}`], ['sim.py', (f) => `python ${f}`], ['guard.sh', (f) => `bash ./${f}`], ['g.ts', (f) => `npx tsx ${f}`]];
  let n = 0;
  for (const w of writers) {
    for (const [file, run] of runs) {
      for (const join of Object.values(w(file))) {
        for (const prefix of ['', 'cd "C:\\tmp\\a b" && ', 'SIM=$(pwd); ']) {
          const cmd = prefix + join(run(file));
          n += 1;
          assert.equal(shellCheckTier(cmd), 'B', cmd);
          assert.deepEqual(classifyExecution(cmd, FAILED), { interesting: false, tier: 'B' }, cmd);
          assert.deepEqual(classifyExecution(cmd, PASSED), { interesting: true, tier: 'B' }, cmd);
        }
      }
    }
  }
  total += n;
  t.diagnostic(`written-script combinations: ${n}; matrix total so far: ${total}`);
});

// ------------------------------------------------------------------ end to end sample

async function failTwice(cmds) {
  const h = await sessionHost();
  try {
    const s = h.session('s-m');
    s.turnStart();
    s.user('x');
    await s.step();
    for (const c of cmds) {
      await s.bash(c, 1);
      h.advance(1000);
      await s.step();
    }
    s.turnEnd();
    return { state: s.rec.state };
  } finally {
    await h.close();
  }
}

/** One deterministic combination per core: prefix and connector rotate with the index. */
function sample(list, salt) {
  const joins = Object.values(CONNECTORS);
  return list.map((cmd, i) => {
    const p = STATEMENT_PREFIXES[(i * 7 + salt) % STATEMENT_PREFIXES.length];
    const j = joins[(i + salt) % joins.length];
    return [j(p, cmd), j(p, `${cmd} --again`)];
  });
}

test('[M5] engine: two failing probes / file ops / temp scripts → done', async (t) => {
  const cases = [...sample(PROBES.filter((c) => !c.startsWith('[')), 1), ...sample(FILE_OPS.filter((c) => !isHeredocCore(c)), 2), ...sample(TEMP_SCRIPTS, 3)];
  for (const pair of cases) {
    const r = await failTwice(pair);
    assert.equal(r.state, 'done', pair[0]);
  }
  t.diagnostic(`engine cases: ${cases.length}`);
});

test('[M5] engine: a real check failing twice with changed args → failing, under a sampled combination', async (t) => {
  const cases = sample(CHECKS.map((c) => c.cmd), 4);
  for (const pair of cases) {
    const r = await failTwice(pair);
    assert.equal(r.state, 'failing', pair[0]);
  }
  t.diagnostic(`engine cases: ${cases.length}`);
});
