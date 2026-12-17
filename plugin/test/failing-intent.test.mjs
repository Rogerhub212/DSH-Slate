// 0.2.2 failing-fix (SPEC §2.7.3 rules 2 and 8, AC-08): a model's deliberate or exploratory
// command failure must not read as `failing` / "反复重试", and a real test failure must not be
// missed. Started as the diagnosis repro (claude/failing-diag, 15 of 27 red).
// Tags: [P1] runner extraction, [P2] verification tiers and probes, [P3] ends done on its own,
// [D4] restored prefix-keyed reminders lapse, [GUARD] must stay green (no missed real failures).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyExecution,
  isInterestingShellCommand,
  isPrefixRunnerKey,
  isPureInspectionCommand,
  primaryCommandOf,
  runnerSigOf,
  shellCheckTier,
} from '../src/observer.js';
import { turnIsFailing } from '../src/state-machine.js';
import { remindHost } from './helpers/remind-host.mjs';

const sig = (c) => runnerSigOf(c);
const FAILED = { status: 'failed' };
const loops = (h) => h.log().filter((e) => e.kind === 'loop');

async function turn(h, s, actions = [], { user } = {}) {
  s.turnStart();
  if (user) s.user(user);
  await s.step();
  for (const act of actions) {
    await act();
    h.advance(1000);
    await s.step();
  }
  s.turnEnd();
}

// ---------------------------------------------------------------- [P1] runner extraction

test('[P1] cd "C:/…" && npm test → runner is `npm test`, not `cd`', () => {
  assert.equal(sig('cd "C:/Users/S/Documents/Coding/Detector" && npm test'), 'npm test');
});

test('[P1] pushd x && pytest → runner is `pytest`', () => {
  assert.equal(sig('pushd x && pytest'), 'pytest');
});

test('[P1][GUARD] FOO=1 npm test → runner is `npm test`', () => {
  assert.equal(sig('FOO=1 npm test'), 'npm test');
});

test('[P1] PowerShell $env:CI="1"; npm test → runner is `npm test`', () => {
  assert.equal(sig('$env:CI="1"; npm test'), 'npm test');
});

test('[P1] cmd set FOO=1 && npm test → runner is `npm test`', () => {
  assert.equal(sig('set FOO=1 && npm test'), 'npm test');
});

test('[P1] Set-Location "C:\\a b"; npm test → runner is `npm test`', () => {
  assert.equal(sig('Set-Location "C:\\a b"; npm test'), 'npm test');
});

test('[P1] a quoted Windows path ending in a backslash does not swallow the rest of the line', () => {
  // `\"` is read as an escaped quote, so `&& npm test` stays inside the "string": a real test
  // failure behind it is missed (missed report, the opposite direction).
  assert.equal(isInterestingShellCommand('cd "C:\\proj\\" && npm test'), true);
});

// ---------------------------------------------------------------- [P2] verification-only

test('[P2][GUARD] cd "C:\\a b" ; Move-Item … failing is not a check', () => {
  assert.notEqual(classifyExecution('cd "C:\\a b" ; Move-Item a b', FAILED)?.interesting, true);
});

for (const c of [
  'Move-Item -Path old -Destination new -ErrorAction Stop',
  'Rename-Item "C:\\Users\\S\\Detector" Detector2',
  'Remove-Item -Recurse -Force C:\\tmp\\x -ErrorAction Stop',
  'mv old new',
]) {
  test(`[P2][GUARD] failing \`${c}\` is not a check`, () => {
    assert.notEqual(classifyExecution(c, FAILED)?.interesting, true);
  });
}

test('[P2][GUARD] ls missing-dir (deliberate probe) leaves no evidence', () => {
  assert.equal(classifyExecution('ls missing-dir', FAILED), null);
});

for (const c of ['Test-Path "C:/Users/S/Detector"', 'Get-ChildItem C:\\nope', 'Get-Item C:\\nope', 'dir C:\\nope', 'stat nope', 'git rev-parse --show-toplevel']) {
  test(`[P2] path probe \`${c}\` is pure inspection (failure leaves no evidence)`, () => {
    assert.equal(isPureInspectionCommand(c), true);
  });
}

// ---------------------------------------------------------------- end to end (engine)

test('[P1] user case: `cd "C:/…" && <ad-hoc check script>` fails twice → no loop reminder named `cd`', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-win');
    await turn(h, s, [
      () => s.bash('cd "C:/Users/S/Documents/Coding/Detector" && python check_backup.py old', 1),
      () => s.bash('cd "C:/Users/S/Documents/Coding/Detector" && python check_backup.py backup', 1),
    ], { user: '重命名项目目录并迁移会话' });
    // Today: summary "cd 换了参数仍失败 2 次", injected text "反复重试：`cd` 已经失败 2 次…" (= 7.png).
    const named = loops(h).filter((e) => /^cd\b/.test(e.summary || ''));
    assert.equal(named.length, 0, `loop entries: ${JSON.stringify(loops(h).map((e) => e.summary))}`);
  } finally {
    await h.close();
  }
});

test('[P1] cd-prefixed different commands are different runners: `cd X && npm test` fail + `cd X && npm run lint` pass → still failing', async () => {
  // Today both are runner `cd`, so the lint pass "covers" the test failure → done (missed report).
  const h = await remindHost();
  try {
    const s = h.session('s-a');
    await turn(h, s, [
      () => s.bash('cd "C:/p" && npm test', 1),
      () => s.bash('cd "C:/p" && npm run lint', 0),
    ], { user: 'x' });
    assert.equal(s.rec.state, 'failing');
  } finally {
    await h.close();
  }
});

test('[P1] cd-prefixed different commands are not one runner for loop: npm test ×1 + npm run lint ×1 failing → no loop', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-b');
    await turn(h, s, [
      () => s.bash('cd "C:/p" && npm test', 1),
      () => s.bash('cd "C:/p" && npm run lint', 1),
    ], { user: 'x' });
    assert.equal(loops(h).length, 0);
  } finally {
    await h.close();
  }
});

test('[P2][P3][GUARD] mv fails → retried with other args succeeds → turn ends normally → done, no loop', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-mv');
    await turn(h, s, [
      () => s.bash('cd "C:/Users/S/Coding" && Move-Item Detector Detector-v2 -ErrorAction Stop', 1),
      () => s.bash('cd "C:/Users/S/Coding" && Rename-Item Detector Detector-v2', 1),
      () => s.bash('cd "C:/Users/S/Coding" && mv Detector Detector-v2', 0),
    ], { user: 'rename' });
    assert.equal(s.rec.state, 'done');
    assert.equal(loops(h).length, 0);
  } finally {
    await h.close();
  }
});

test('[P2][P3] deliberate check that fails (expects "gone"), model goes on and ends normally → done', async () => {
  // Depends on decision D1 (are ad-hoc *check*/*verify* scripts "verification"?).
  const h = await remindHost();
  try {
    const s = h.session('s-probe');
    await turn(h, s, [
      () => s.bash('cd "C:/Users/S/Coding" && node scripts/verify-old-path-gone.js', 1, 'old path still exists'),
      () => s.bash('cd "C:/Users/S/Coding" && Remove-Item -Recurse Detector-old', 0),
    ], { user: 'migrate' });
    assert.equal(s.rec.state, 'done');
  } finally {
    await h.close();
  }
});

test('[GUARD] a real `npm test` failing twice with changed args → loop (`npm test`) and failing', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-real');
    await turn(h, s, [
      () => s.bash('npm test -- --grep a', 1),
      () => s.bash('npm test -- --grep b', 1),
    ], { user: 'fix' });
    assert.equal(s.rec.state, 'failing');
    const l = loops(h);
    assert.equal(l.length, 1);
    assert.match(JSON.stringify(l[0]), /npm test/);
  } finally {
    await h.close();
  }
});

test('[P1][GUARD] a real `cd "C:/…" && npm test` failing twice with changed args → loop names `npm test` and failing', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-real-cd');
    await turn(h, s, [
      () => s.bash('cd "C:/p" && npm test -- --grep a', 1),
      () => s.bash('cd "C:/p" && npm test -- --grep b', 1),
    ], { user: 'fix' });
    assert.equal(s.rec.state, 'failing');
    const l = loops(h);
    assert.equal(l.length, 1);
    assert.doesNotMatch(JSON.stringify(l[0]), /`cd`/);
    assert.match(JSON.stringify(l[0]), /npm test/);
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- unit: primary command, tiers

test('[P1] primaryCommandOf skips setup segments and picks the first check', () => {
  assert.equal(primaryCommandOf('cd a && FOO=1 npm test'), 'FOO=1 npm test');
  assert.equal(primaryCommandOf('export CI=1; pnpm lint'), 'pnpm lint');
  assert.equal(primaryCommandOf('$env:CI = "1"; npm test'), 'npm test');
  assert.equal(primaryCommandOf('source .venv/bin/activate && pytest -q'), 'pytest -q');
  assert.equal(primaryCommandOf('cd a && npm install && npm test'), 'npm test');
  assert.equal(primaryCommandOf('cd a && npm install'), 'npm install');
  assert.equal(primaryCommandOf('cd a'), 'cd a');
  assert.equal(primaryCommandOf('bash -lc "cd x && cargo test"'), 'cargo test');
  assert.equal(sig('cmd /c "cd x && npm run lint"'), 'npm run lint');
  assert.equal(sig('popd; chdir y; sl z; go test ./...'), 'go test');
});

test('[P1][GUARD] npm test piped into tail keeps runner `npm test`', () => {
  assert.equal(sig('npm test 2>&1 | tail -20'), 'npm test');
  assert.equal(sig('cd "C:/p" && npm test || true'), 'npm test');
});

test('[P1][GUARD] an escaped quote inside a string still works', () => {
  assert.equal(isInterestingShellCommand('echo "a \\"b\\" c" && npm test'), true);
  assert.equal(isInterestingShellCommand('echo "a \\" && npm test"'), false);
});

test('[P2] tiers: A for known checks and test files, B for file-name guesses', () => {
  for (const c of ['npm test', 'cd x && npm run lint', 'pytest', 'python -m pytest', 'node --test', 'python tests/x.py', 'node test/a.test.mjs', 'python test_backup.py', 'make check', 'cargo build']) {
    assert.equal(shellCheckTier(c), 'A', c);
  }
  for (const c of ['python check_backup.py old', 'node scripts/verify-old-path-gone.js', './scripts/check.sh', 'bash scripts/build.sh', 'node scripts/verify.mjs']) {
    assert.equal(shellCheckTier(c), 'B', c);
  }
  assert.equal(shellCheckTier('ls'), '');
});

test('[P2] a B-tier failure is kept as non-check evidence; a B-tier pass is a check', () => {
  assert.deepEqual(classifyExecution('python check_backup.py', { status: 'failed' }), { interesting: false, tier: 'B' });
  assert.deepEqual(classifyExecution('python check_backup.py', { status: 'passed' }), { interesting: true, tier: 'B' });
  assert.deepEqual(classifyExecution('npm test', { status: 'failed' }), { interesting: true, tier: 'A' });
});

test('[P2] turnIsFailing ignores B-tier failures and counts B-tier passes', () => {
  assert.equal(turnIsFailing([{ sig: 'python', status: 'failed', interesting: true, tier: 'B' }]), false);
  assert.equal(turnIsFailing([{ sig: 'node', status: 'failed', interesting: true, tier: 'A' }, { sig: 'node', status: 'passed', interesting: true, tier: 'B' }]), false);
  // written before 0.2.2: no tier → A
  assert.equal(turnIsFailing([{ sig: 'npm test', status: 'failed', interesting: true }]), true);
});

for (const c of ['Get-Content x.txt', 'Resolve-Path ..\\x', 'Select-String -Path a -Pattern b', 'where python', 'type a.txt', 'Get-ChildItem x | Select-Object -First 5', 'Copy-Item a b', 'del a.txt', 'robocopy a b /E']) {
  test(`[P2] \`${c}\` failing leaves no evidence`, () => {
    assert.equal(classifyExecution(c, FAILED), null);
  });
}

test('[P2][P3] B-tier check script fails twice in one turn → no loop, ends done', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-b2');
    await turn(h, s, [
      () => s.bash('cd "C:/p" && python check_backup.py old', 1),
      () => s.bash('cd "C:/p" && python check_backup.py backup', 1),
    ], { user: 'x' });
    assert.equal(s.rec.state, 'done');
    assert.equal(loops(h).length, 0);
  } finally {
    await h.close();
  }
});

test('[P2][GUARD] a B-tier pass still counts as verification (no gap after an edit)', async () => {
  const h = await remindHost();
  try {
    const s = h.session('s-bpass');
    await turn(h, s, [
      () => s.edit('src/a.js'),
      () => s.bash('node scripts/verify.mjs', 0),
    ], { user: 'x' });
    assert.equal(h.log().filter((e) => e.kind === 'gap').length, 0);
  } finally {
    await h.close();
  }
});

test('[P1][GUARD] `cd X && npm test` fails then passes → done (same runner answers)', async () => {
  const h = await remindHost();
  try {
    const s = h.session('s-fix');
    await turn(h, s, [
      () => s.bash('cd "C:/p" && npm test', 1),
      () => s.bash('cd C:/p; npm test', 0),
    ], { user: 'x' });
    assert.equal(s.rec.state, 'done');
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- [S8] screenshot 8: 验证记录 noise
// 「重命名项目目录并迁移会话」: the model ran these on purpose while testing a guard script
// ("DSH 在运行时拒绝改名"); 5 rows showed ✕ exit 1 under 验证记录. Restored to full form
// (8.png shows the first ~40 characters of each; bodies and tails are reconstructed).

const S8_DBG2 = `cat > dbg2.mjs <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
// 跑完 npm test 之后再 cargo test —— 正文里的字样不是命令
const ws = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE, '.dsh', 'workspace.json'), 'utf8'));
if (ws.path.includes('X-Ray_Device_test')) process.exit(1);
EOF`;
const S8_SIM = [
  `SIM=$(node -p "require('path').resolve('C:/Users/S/Documents/Coding/X-Ray_Device_test')")`,
  `SIM=$(node -p "require('path').resolve(process.cwd(), '..', 'sim')"); echo "$SIM"`,
  `SIM=$(node -p "require('path').resolve('sim.mjs')") && test -e "$SIM"`,
];
const S8_APPEND = `cat >> sim.mjs <<'EOF'
// 把 JSON 写回 workspace.json，模拟 DSH 运行时改名
fs.writeFileSync(wsFile, JSON.stringify(ws, null, 2));
fs.renameSync(oldDir, newDir); // npm test
EOF`;

for (const c of [S8_DBG2, ...S8_SIM, S8_APPEND]) {
  test(`[S8] \`${c.slice(0, 40).replace(/\n/g, ' ')}…\` failing leaves no evidence (not in 验证记录)`, () => {
    assert.equal(classifyExecution(c, FAILED), null);
    assert.equal(shellCheckTier(c), '');
  });
}

test('[S8] a here-document body is file content: `npm test` / `cargo test` inside it are not commands', () => {
  assert.equal(isInterestingShellCommand(S8_DBG2), false);
  assert.equal(isInterestingShellCommand(`cat <<EOF > notes.md\nnpm test\nEOF`), false);
  assert.equal(isInterestingShellCommand(`cat > a.sh <<-EOF\n\tpytest -q\n\tEOF`), false);
  assert.equal(isInterestingShellCommand(`cat > a.sh <<"END"\ncargo test\nEND`), false);
  assert.equal(isInterestingShellCommand(`tee run.sh <<\\EOF\ngo test ./...\nEOF`), false);
  // PowerShell here-string piped into Set-Content
  assert.equal(isInterestingShellCommand(`@'\nnpm test\n'@ | Set-Content run.ps1`), false);
  // …but a check after the body still counts
  assert.equal(shellCheckTier(`cat > notes.md <<'EOF'\nhello\nEOF\nnpm test`), 'A');
  assert.equal(sig(`cat > notes.md <<'EOF'\nhello\nEOF\nnpm test`), 'npm test');
});

test('[S8] primaryCommandOf skips `VAR=$(…)` and `VAR=…` assignments (nested parens and quotes)', () => {
  assert.equal(primaryCommandOf(`SIM=$(node -p "require('path').resolve('a b')") && npm test`), 'npm test');
  assert.equal(primaryCommandOf('ROOT=$(git rev-parse --show-toplevel); cd "$ROOT" && pytest -q'), 'pytest -q');
  assert.equal(primaryCommandOf('N=$(( $(nproc) + 1 )) && make -j$N test'), 'make -j$N test');
  assert.equal(primaryCommandOf('V=`node -v` && npm test'), 'npm test');
  assert.equal(primaryCommandOf('X=1 && Y="a b" && cargo test'), 'cargo test');
  assert.equal(sig(S8_SIM[0]), sig(S8_SIM[0])); // no throw on a lone assignment
});

test('[S8] `cat > x.mjs <<EOF … EOF` then `node x.mjs`: the written script is tier B (pass counts, failure does not)', () => {
  for (const c of [
    `${S8_DBG2}\nnode dbg2.mjs`,
    `cat > dbg2.mjs <<'EOF' && node dbg2.mjs\nconsole.log(1)\nEOF`,
    `cat >> sim.mjs <<'EOF'\nx\nEOF\nnode ./sim.mjs --dry`,
    'cat > t.py <<EOF\nprint(1)\nEOF\npython t.py',
    'echo "console.log(1)" > x.mjs && node x.mjs',
    'node -e "1" | tee probe.mjs && node probe.mjs',
    `@'\nconsole.log(1)\n'@ | Set-Content guard.mjs; node guard.mjs`,
  ]) {
    assert.equal(shellCheckTier(c), 'B', c);
    assert.deepEqual(classifyExecution(c, FAILED), { interesting: false, tier: 'B' }, c);
    assert.deepEqual(classifyExecution(c, { status: 'passed' }), { interesting: true, tier: 'B' }, c);
  }
  // A written file named like a test is still an ad-hoc script…
  assert.equal(shellCheckTier('cat > test_guard.py <<EOF\nassert 0\nEOF\npython test_guard.py'), 'B');
  // …but running it through a real runner is a real test.
  assert.equal(shellCheckTier('cat > a.test.mjs <<EOF\nx\nEOF\nnode --test a.test.mjs'), 'A');
});

test('[S8] a here-document file write + `node x.mjs` that passes is not masked by the body lines', async () => {
  const { parseShellOutputStatus } = await import('../src/evidence.js');
  assert.equal(parseShellOutputStatus('ok\n[exit code: 0]', false, `cat > x.mjs <<'EOF'\na()\nb()\nEOF\nnode x.mjs`).status, 'passed');
  assert.equal(parseShellOutputStatus('ok\n[exit code: 0]', false, `SIM=$(node -p "1")\nnpm test`).status, 'passed');
});

test('[S8] end to end: the 5 commands fail in one turn → no failing / loop, and 验证记录 stays empty', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-s8');
    await turn(h, s, [S8_DBG2, ...S8_SIM, S8_APPEND].map((c) => () => s.bash(c, 1)), { user: '重命名项目目录并迁移会话' });
    assert.equal(s.rec.state, 'done');
    assert.equal(loops(h).length, 0);
    const detail = await h.engine.endpoints.getSessionDetail({ sessionId: 's-s8' });
    assert.deepEqual(detail.evidence, []);
  } finally {
    await h.close();
  }
});

test('[S8] the written temp script fails (B) → stored, but not a 验证记录 row nor the row\'s evidence line', async () => {
  const h = await remindHost({ settings: { remindLoopThreshold: 2 } });
  try {
    const s = h.session('s-s8b');
    await turn(h, s, [
      () => s.bash('npm test', 0),
      () => s.bash(`${S8_DBG2}\nnode dbg2.mjs`, 1),
      () => s.bash(`${S8_DBG2}\nnode dbg2.mjs --again`, 1),
    ], { user: 'x' });
    assert.equal(s.rec.state, 'done');
    assert.equal(loops(h).length, 0);
    assert.equal(s.rec.evidence.length, 3);
    const detail = await h.engine.endpoints.getSessionDetail({ sessionId: 's-s8b' });
    assert.deepEqual(detail.evidence.map((e) => e.command), ['npm test']);
    const { line2Of } = await import('../src/snapshot.js');
    assert.deepEqual(line2Of(s.rec, 'done'), { kind: 'evidence', text: 'exit 0 · npm test' });
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------- [R2] layer 2: replayed history
// Typical commands from a local replay (scripts/replay-classifier.mjs over the Slate store),
// with paths, names and hosts replaced by placeholders.

for (const [c, tier, runner] of [
  ['npm run test:checkout', 'A', 'npm run test:checkout'],
  ['swift test --disable-sandbox --scratch-path .build --cache-path .build/swiftpm-cache', 'A', 'swift'],
  ['bash Tests/CaskStructureTests.sh && bash Tests/ReleaseWorkflowStructureTests.sh', 'A', 'bash'],
  ['tests/collection-checks.sh', 'A', 'collection-checks.sh'],
  // a release check script guessed from its name (D1): a failure is not `failing`
  ['shasum -a 256 build/App.dmg; gh release view v0.1.1; bash Scripts/validate_cask.sh', 'B', 'bash'],
]) {
  test(`[R2] \`${c.slice(0, 50)}\` → tier ${tier}, runner \`${runner}\``, () => {
    assert.equal(shellCheckTier(c), tier);
    assert.equal(sig(c), runner);
  });
}

for (const c of [
  `count=$(grep -rEc '^[[:space:]]*#\\[test\\][[:space:]]*$' src --include='*.rs' | awk -F: '{s+=$2} END{print s}'); echo "test attributes: $count"; test "$count" = 42`,
  `cd ~/proj && SRC=/tmp/src && for name in $(jq -r '.entries[].package_name' LOCK.json); do up=$(jq -r --arg n "$name" '.packages[] | select(.name==$n)' x.json); done`,
  `python3 - <<'EOF'\nimport hashlib,os\np=os.path.realpath('/Users/u/proj/SKILL.md')\nprint(hashlib.sha256(open(p,'rb').read()).hexdigest())  # pytest\nEOF`,
]) {
  test(`[R2] \`${c.slice(0, 50).replace(/\n/g, ' ')}…\` is no check and a failure leaves no evidence`, () => {
    assert.equal(shellCheckTier(c), '');
    assert.equal(classifyExecution(c, FAILED), null);
  });
}

test('[R2] non-check commands that fail stay non-check evidence; npx is a wrapper of the runner', () => {
  assert.deepEqual(classifyExecution('echo "=== route ==="; route -n get 10.0.0.1 2>&1 | head -8', FAILED), { interesting: false });
  assert.equal(sig('npm_config_cache="$TMPDIR/npm-cache" npx --yes skills add owner/repo#v0.4.0 --yes --copy'), 'skills');
  assert.equal(sig('npx vitest run'), 'vitest');
  assert.equal(sig('pnpm exec jest --ci'), 'jest');
});

// ---------------------------------------------------------------- [D4] restored prefix-keyed causes

test('[D4] isPrefixRunnerKey names old setup-prefix keys only', () => {
  for (const k of ['cd', 'pushd', 'popd', 'set', 'set-location', 'sl', '$env:ci=1;', 'export', 'chdir']) assert.equal(isPrefixRunnerKey(k), true, k);
  for (const k of ['npm test', 'python', 'node --test', 'pytest', '']) assert.equal(isPrefixRunnerKey(k), false, k);
  // 0.2.1 keys of wrapped runners: the 0.2.2 signature strips the wrapper, so they never recur
  for (const k of ['sudo', 'time', 'timeout', 'npx vitest', 'npx', 'pnpm exec', 'npm exec', 'pnpm dlx']) assert.equal(isPrefixRunnerKey(k), true, k);
  for (const k of ['vitest', 'jest', 'pnpm test', 'npm run test:e2e']) assert.equal(isPrefixRunnerKey(k), false, k);
});

/**
 * One failing reminder written by a 0.2.1 host whose runner key was `cd`, then a restart:
 * the log rows are rewritten to the old key (and `patch`), as 0.2.1 would have left them.
 */
async function prefixKeyedThenRestart(patch = {}) {
  const { readFile, writeFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const a = await remindHost({ settings: { remindLevel: 'standard' } });
  const s1 = a.session('s-old');
  s1.turnStart();
  s1.user('打包');
  await s1.step();
  await s1.bash('npm test', 1);
  assert.equal(s1.turnStopping().length, 1);
  await s1.step();
  assert.equal(a.log().filter((e) => e.kind === 'failing').length, 1);
  await a.close({ keep: true });
  const file = join(a.dir, 'dsh-home', 'storages', 'dsh-slate', 'v3', 'state', 'remind', 'log', 'p0123456789abcdef.jsonl');
  const rows = (await readFile(file, 'utf8')).trim().split('\n').map((l) => JSON.parse(l));
  const old = rows.map((e) => (e.kind === 'failing' ? { ...e, causeKey: 'cd', params: { ...e.params, runner: 'cd C:/p && npm test' }, ...patch } : e));
  await writeFile(file, `${old.map((e) => JSON.stringify(e)).join('\n')}\n`);
  const h = await remindHost({ settings: { remindLevel: 'standard' }, dir: a.dir, startAt: a.now + 30 * 60 * 1000 });
  await h.reminders.load();
  return h;
}

test('[D4] a waiting failing reminder keyed `cd` read back after a restart lapses at once', async () => {
  const h = await prefixKeyedThenRestart();
  try {
    const e = h.log().find((x) => x.kind === 'failing');
    assert.equal(e.response, 'ok');
    assert.equal(e.responseCode, 'lapsed');
    assert.match(String(e.responseText), /已失效|No longer applies/);
    // Not restored: the next turn end does not remind it again.
    const s = h.session('s-old');
    await turn(h, s, [], { user: '继续' });
    assert.equal(h.log().filter((x) => x.kind === 'failing').length, 1);
  } finally {
    await h.close();
  }
});

test('[D4] an escalated (转给你了) reminder keyed `cd` lapses too and drops the escalation mark', async () => {
  const h = await prefixKeyedThenRestart({ response: 'escalated', responseCode: 'escalated', escalatedAt: undefined });
  try {
    const s = h.session('s-old');
    assert.equal(h.reminders.escalated(s.rec), false);
    const e = h.log().find((x) => x.kind === 'failing');
    assert.equal(e.responseCode, 'lapsed');
  } finally {
    await h.close();
  }
});
