/**
 * Zero-token passive shell execution observer (FR-13 / AC-12).
 *
 * Subscribes to DSH Host `session/event` with `{ global: true }` and performs a strict
 * first-line event-type guard so text/reasoning stream chunks and non-tool events never
 * allocate or clone session history. Nothing is written to disk: each finished,
 * interesting shell pair is handed to the caller's `onExecution` sink (M2: tracker).
 */

import {
  normalizeCommandLoose,
  parseShellOutputStatus,
  runnerSignature,
  stripHeredocBodies,
  summarizeOutput,
} from './evidence.js';
import { DIRECTORY_COMMANDS, scanShellSegments, tokenizeSegment } from './shell-command.js';

export const SHELL_TOOL_NAMES = new Set([
  'bash',
  'pwsh',
  'shell',
  'powershell',
  'cmd',
  'ops_bash',
  'ops_pwsh',
  'ops_shell',
]);

export const MAX_PENDING_CALLS = 200;

const INSPECTION_COMMANDS = new Set([
  'ls',
  'll',
  'la',
  'dir',
  'cat',
  'head',
  'tail',
  'less',
  'more',
  'pwd',
  'echo',
  'printf',
  'find',
  'fd',
  'grep',
  'egrep',
  'fgrep',
  'rg',
  'ag',
  'sed',
  'awk',
  'wc',
  'stat',
  'file',
  'tree',
  'which',
  'where',
  'whereis',
  'type',
  'whoami',
  'id',
  'uname',
  'date',
  'printenv',
  'set',
  'export',
  'unset',
  'cd',
  'pushd',
  'popd',
  'mkdir',
  'rmdir',
  'touch',
  'cp',
  'mv',
  'rm',
  'ln',
  'chmod',
  'chown',
  'git',
  'gh',
  'curl',
  'wget',
  'jq',
  'yq',
  'ps',
  'top',
  'kill',
  'sleep',
  'true',
  'false',
  'nl',
  'cut',
  'sort',
  'uniq',
  'tr',
  'diff',
  'cmp',
  'xxd',
  'hexdump',
  'base64',
  'du',
  'df',
  'realpath',
  'readlink',
  'dirname',
  'basename',
  'xargs',
  'tee',
  'mdfind',
  'xcode-select',
  'xcrun',
  'sw_vers',
  'sysctl',
  'defaults',
  'pkgutil',
  'plutil',
  'command',
  'test',
  '[',
  '[[',
  'env',
  'hostname',
  'brew',
  'lsof',
  'pgrep',
  'pkill',
  'killall',
  'read',
  'findstr',
  'shasum',
  'sha256sum',
  'sha1sum',
  'md5',
  'md5sum',
  'cksum',
  'openssl',
  'tar',
  'zip',
  'unzip',
  'gzip',
  'gunzip',
  'bzip2',
  'xz',
  'hdiutil',
  'codesign',
  'spctl',
  'otool',
  'nm',
  'strings',
  'lipo',
  'launchctl',
  'netstat',
  'ss',
  'nc',
  'dig',
  'nslookup',
  'ping',
  'open',
  'pbcopy',
  'pbpaste',
  'column',
  'paste',
  'fold',
  'fmt',
  'rev',
  'seq',
  'expr',
  'bc',
  'perl',
  'sqlite3',
  'iconv',
  'mktemp',
  'uptime',
  'free',
  'vm_stat',
  'ioreg',
  'system_profiler',
  'diskutil',
  'security',
  'scutil',
  'networksetup',
  'ssh',
  'scp',
  'rsync',
  'exit',
  'return',
  'local',
  'declare',
  'typeset',
  'readonly',
  'shift',
  'trap',
  'wait',
  'eval',
  'source',
  '.',
  ':',
  'alias',
  'unalias',
  'hash',
  'umask',
  'ulimit',
  'builtin',
  // PowerShell / cmd probes and navigation (failing-fix, SPEC §2.7.3 rule 2)
  'test-path',
  'get-childitem',
  'gci',
  'get-item',
  'gi',
  'get-content',
  'gc',
  'resolve-path',
  'get-location',
  'select-string',
  'sls',
  'write-host',
  'write-output',
  'set-location',
  'sl',
  'push-location',
  'pop-location',
  'chdir',
  'setx',
  'out-null',
  'out-string',
  'select-object',
  'where-object',
  'foreach-object',
  'sort-object',
  'measure-object',
  'format-table',
  'format-list',
  // PowerShell / cmd file operations: like mv / cp / rm, a failure is ignored
  'move-item',
  'rename-item',
  'remove-item',
  'copy-item',
  'new-item',
  'ren',
  'rename',
  'move',
  'copy',
  'del',
  'erase',
  'rd',
  'md',
  'xcopy',
  'robocopy',
  // Writing files (`… | Set-Content x.mjs`): a file operation, like `cat > x` / `tee`
  'set-content',
  'add-content',
  'out-file',
]);

/**
 * Segments that only set up the shell for the real command (directory, environment, output):
 * skipped when picking the runner of a compound command (§2.7.3 rule 8).
 */
const PREFIX_COMMANDS = new Set([
  ...DIRECTORY_COMMANDS,
  'export',
  'set',
  'setx',
  'unset',
  'source',
  '.',
  'echo',
  'printf',
  'write-host',
  'write-output',
  'true',
  ':',
]);

const PS_ENV_RE = /^\$env:/i;

/**
 * Whether an old runner key (written before 0.2.2 picked the real command) names a setup
 * prefix instead of a runner: `cd`, `pushd`, `set`, `$env:x=1;`, `set-location`, … (D4).
 * @param {string} key
 */
export function isPrefixRunnerKey(key) {
  const k = String(key || '').trim().toLowerCase();
  if (!k) return false;
  if (PS_ENV_RE.test(k)) return true;
  // Wrapper keys (0.2.2 strips wrappers): `sudo`, `time`, `timeout`, `npx vitest`, `pnpm exec`.
  if (WRAPPER_KEY_RE.test(k)) return true;
  return PREFIX_COMMANDS.has(k.replace(/;+$/, ''));
}

const WRAPPER_KEY_RE = /^(?:sudo|time|timeout|nice|nohup|cross-env|npx(?: \S+)?|pnpx|bunx|uvx|(?:npm|pnpm|yarn) (?:exec|dlx)|mise (?:exec|run)|pixi run)$/;

const SHELL_FLOW_KEYWORDS = new Set([
  'if',
  'then',
  'elif',
  'else',
  'fi',
  'do',
  'done',
  'while',
  'until',
  'esac',
  '!',
]);

const VERSION_OR_HELP_FLAGS = new Set([
  '-v',
  '-V',
  '-version',
  '--version',
  'version',
  '-h',
  '-help',
  '--help',
  'help',
]);

const DIRECT_TEST_EXES = new Set([
  'vitest',
  'jest',
  'pytest',
  'py.test',
  'mocha',
  'ava',
  'tap',
  'uvu',
  'jasmine',
  'karma',
  'qunit',
  'phpunit',
  'rspec',
  'ctest',
  'nosetests',
  'nose2',
  'tox',
  'nox',
  'bats',
  'k6',
  'gotestsum',
]);

const PYTHON_TEST_MODULES = new Set([
  'pytest',
  'unittest',
  'doctest',
  'nose',
  'nose2',
  'tox',
  'nox',
]);

const TEST_SCRIPT_RE =
  /(?:^|[:_./-])(?:test|tests|spec|specs|e2e|integration-test|smoke|vitest|jest|pytest)(?:$|[:_./-])/i;

const DIRECT_INTERESTING_EXES = new Set([
  'vitest',
  'jest',
  'pytest',
  'py.test',
  'mocha',
  'ava',
  'tap',
  'uvu',
  'jasmine',
  'karma',
  'qunit',
  'playwright',
  'cypress',
  'phpunit',
  'rspec',
  'ctest',
  'nosetests',
  'nose2',
  'tox',
  'nox',
  'bats',
  'k6',
  'tsc',
  'tsgo',
  'eslint',
  'oxlint',
  'tsgolint',
  'knip',
  'biome',
  'ruff',
  'flake8',
  'mypy',
  'pyright',
  'basedpyright',
  'pylint',
  'bandit',
  'clippy',
  'shellcheck',
  'hadolint',
  'actionlint',
  'tflint',
  'stylelint',
  'gotestsum',
  'golangci-lint',
  'staticcheck',
  'rubocop',
  'phpstan',
  'psalm',
  'ktlint',
  'detekt',
  'swiftlint',
  'vite',
  'esbuild',
  'rollup',
  'webpack',
  'parcel',
  'tsup',
  'tsdown',
  'swc',
  'turbo',
  'nx',
  'cmake',
  'ninja',
  'msbuild',
  'buck2',
  'scons',
]);

const JS_PM_SUBCOMMANDS = new Set([
  'test',
  't',
  'tst',
  'build',
  'check',
  'verify',
  'lint',
  'typecheck',
  'type-check',
  'validate',
  'e2e',
  'ci',
]);

const PYTHON_INTERESTING_MODULES = new Set([
  'pytest',
  'unittest',
  'mypy',
  'ruff',
  'flake8',
  'pylint',
  'pyright',
  'basedpyright',
  'ty',
  'pyrefly',
  'bandit',
  'tox',
  'nox',
  'compileall',
  'py_compile',
  'doctest',
  'coverage',
  'nose',
  'nose2',
]);

const INTERESTING_SCRIPT_RE =
  /(?:^|[:_./-])(?:test|tests|spec|specs|build|check|checks|verify|validate|lint|typecheck|type-check|e2e|smoke|ci|compile|tsc|vitest|jest|pytest|eslint|biome|ruff|format-check)(?:$|[:_./-])/i;

const INTERESTING_PATH_RE =
  /(?:^|[/_.-])(?:test|tests|spec|specs|verify|validate|check|checks|build|lint|smoke|e2e|ci)(?:$|[/_.-])/i;

/** A script path that names a test file or test directory: tier A even when run directly. */
const TEST_PATH_RE = /(?:^|[/_.-])(?:test|tests|spec|specs)(?:$|[/_.-])/i;

const ENV_ASSIGN_RE = /^[A-Za-z_][A-Za-z0-9_]*=/;

/**
 * Tier of a script run guessed from its path only (§2.7.3 rule 2): a test file is A, a name
 * like check / verify / build is B (a pass counts as verification, a failure does not).
 */
function pathTier(path) {
  if (!INTERESTING_PATH_RE.test(path)) return false;
  return TEST_PATH_RE.test(String(path).replace(/\\+/g, '/')) ? 'A' : 'B';
}

function splitShellSegments(command) {
  return Array.from(scanShellSegments(stripHeredocBodies(command)), ({ text }) => text);
}

function normalizeExeName(rawToken) {
  const normalized = String(rawToken || '').replace(/\\+/g, '/');
  const slash = normalized.lastIndexOf('/');
  const base = slash >= 0 ? normalized.slice(slash + 1) : normalized;
  return base.toLowerCase().replace(/\.(?:exe|cmd|bat|ps1)$/i, '');
}

function unwrapCommandTokens(tokens) {
  let idx = 0;
  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (!tok) {
      idx += 1;
      continue;
    }
    if (ENV_ASSIGN_RE.test(tok)) {
      idx += 1;
      continue;
    }
    const exe = normalizeExeName(tok);
    if (exe === 'env') {
      idx += 1;
      while (idx < tokens.length) {
        const arg = tokens[idx];
        if (ENV_ASSIGN_RE.test(arg) || arg === '-i' || arg === '-0' || arg === '--') {
          idx += 1;
          continue;
        }
        if (arg === '-u' || arg === '-C' || arg === '-S') {
          idx += 2;
          continue;
        }
        if (arg.startsWith('-')) {
          idx += 1;
          continue;
        }
        break;
      }
      continue;
    }
    if (exe === 'cross-env') {
      idx += 1;
      while (idx < tokens.length && ENV_ASSIGN_RE.test(tokens[idx])) {
        idx += 1;
      }
      continue;
    }
    if (exe === 'timeout') {
      idx += 1;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        const flag = tokens[idx];
        idx += (flag === '-k' || flag === '-s') ? 2 : 1;
      }
      if (idx < tokens.length) idx += 1; // duration argument
      continue;
    }
    if (exe === 'nice') {
      idx += 1;
      if (tokens[idx] === '-n') idx += 2;
      continue;
    }
    if (exe === 'time' || exe === 'nohup' || exe === 'command' || exe === 'exec' || exe === 'sudo') {
      idx += 1;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        idx += 1;
      }
      continue;
    }
    if (exe === 'npx' || exe === 'pnpx' || exe === 'bunx') {
      idx += 1;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        const flag = tokens[idx];
        idx += (flag === '-p' || flag === '--package') ? 2 : 1;
      }
      continue;
    }
    if (exe === 'uvx') {
      idx += 1;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        const flag = tokens[idx];
        idx += (flag === '--from' || flag === '--with' || flag === '--python' || flag === '-p' || flag === '--index-url' || flag === '-i') ? 2 : 1;
      }
      continue;
    }
    if (
      (exe === 'uv' || exe === 'poetry' || exe === 'pipenv' || exe === 'pdm' || exe === 'hatch' || exe === 'rye' || exe === 'pixi') &&
      tokens[idx + 1] === 'run'
    ) {
      idx += 2;
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        const flag = tokens[idx];
        idx += (flag === '--with' || flag === '--group' || flag === '--python' || flag === '-p' || flag === '-e' || flag === '--environment' || flag === '--manifest-path') ? 2 : 1;
      }
      continue;
    }
    if (exe === 'mise' && (tokens[idx + 1] === 'exec' || tokens[idx + 1] === 'run')) {
      const sub = tokens[idx + 1];
      idx += 2;
      if (sub === 'exec') {
        const dashIdx = tokens.indexOf('--', idx);
        if (dashIdx >= 0) {
          idx = dashIdx + 1;
          continue;
        }
      }
      while (idx < tokens.length && (tokens[idx].startsWith('-') || tokens[idx] === '--')) {
        const flag = tokens[idx];
        if (flag === '--') {
          idx += 1;
          break;
        }
        idx += (flag === '-C' || flag === '--cd' || flag === '-E' || flag === '--env' || flag === '-j' || flag === '--jobs') ? 2 : 1;
      }
      continue;
    }
    if (exe === 'bundle' && tokens[idx + 1] === 'exec') {
      idx += 2;
      continue;
    }
    if (
      (exe === 'npm' || exe === 'pnpm' || exe === 'yarn') &&
      (tokens[idx + 1] === 'exec' || tokens[idx + 1] === 'dlx')
    ) {
      idx += 2;
      while (idx < tokens.length && (tokens[idx].startsWith('-') || tokens[idx] === '--')) {
        idx += 1;
      }
      continue;
    }
    break;
  }
  return tokens.slice(idx);
}

function collectPositionalArgs(args, flagsWithValue) {
  const positionals = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') {
      positionals.push(...args.slice(i + 1));
      break;
    }
    if (arg.startsWith('-')) {
      if (flagsWithValue.has(arg)) i += 1;
      continue;
    }
    positionals.push(arg);
  }
  return positionals;
}

const PM_VALUE_FLAGS = new Set(['-C', '--cwd', '--prefix', '--filter', '-F', '--workspace', '-w', '--dir', '--loglevel']);

function firstPositionalIndex(args, flagsWithValue) {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--') return i + 1 < args.length ? i + 1 : -1;
    if (arg.startsWith('-')) {
      if (flagsWithValue.has(arg)) i += 1;
      continue;
    }
    return i;
  }
  return -1;
}

/** Extract inner runner tokens when `npm`/`pnpm`/`yarn`/`bun` delegates via `exec`/`dlx` or direct runner name. */
function extractPmDelegatedTokens(args) {
  const pos = collectPositionalArgs(args, PM_VALUE_FLAGS);
  const sub = (pos[0] || '').toLowerCase();
  if (!sub) return null;
  if (sub === 'exec' || sub === 'dlx') {
    const afterExec = firstPositionalIndex(args, PM_VALUE_FLAGS);
    if (afterExec >= 0) {
      const restAfterExec = firstPositionalIndex(args.slice(afterExec + 1), PM_VALUE_FLAGS);
      if (restAfterExec >= 0) return args.slice(afterExec + 1 + restAfterExec);
    }
    return [];
  }
  if (['playwright', 'cypress', 'nx', 'turbo', 'node', 'python', 'python3', 'py'].includes(sub)
    || DIRECT_TEST_EXES.has(sub)
    || DIRECT_INTERESTING_EXES.has(sub)) {
    const subIdx = firstPositionalIndex(args, PM_VALUE_FLAGS);
    if (subIdx >= 0) return args.slice(subIdx);
  }
  return null;
}

function isInterestingTokens(tokens, depth) {
  if (!Array.isArray(tokens) || tokens.length === 0 || depth > 4) return false;

  const rawExe = tokens[0];
  const exe = normalizeExeName(rawExe);
  const args = tokens.slice(1);

  if (!exe || INSPECTION_COMMANDS.has(exe)) return false;

  if (exe === 'playwright') {
    const pos = collectPositionalArgs(args, new Set(['-c', '--config', '--project', '--reporter', '--output', '-g', '--grep']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'install' || sub === 'install-deps' || sub === 'codegen' || sub === 'open' || sub === 'show-report' || sub === 'screenshot' || sub === 'pdf') {
      return false;
    }
    return true;
  }

  if (exe === 'cypress') {
    const pos = collectPositionalArgs(args, new Set(['-c', '--config', '--config-file', '-b', '--browser', '-e', '--env', '-s', '--spec']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'install' || sub === 'cache' || sub === 'version' || sub === 'info') {
      return false;
    }
    return true;
  }

  if (DIRECT_INTERESTING_EXES.has(exe)) return true;

  if (exe === 'prettier' || exe === 'oxfmt') {
    return args.some((a) => a === '--check' || a === '-c' || a === '--list-different' || a === '-l');
  }

  if (exe === 'dprint') {
    const pos = collectPositionalArgs(args, new Set(['-c', '--config']));
    return (pos[0] || '').toLowerCase() === 'check';
  }

  if (exe === 'ty') {
    const pos = collectPositionalArgs(args, new Set(['--config-file', '--python', '--project', '--extra-search-path']));
    return (pos[0] || '').toLowerCase() === 'check';
  }

  if (exe === 'pyrefly') {
    if (args.length > 0 && args.every((a) => VERSION_OR_HELP_FLAGS.has(a))) return false;
    const pos = collectPositionalArgs(args, new Set(['-c', '--config', '--python-version', '--python-interpreter']));
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'check' || (sub !== 'init' && sub !== 'lsp' && sub !== 'version' && sub !== 'help' && pos.length === 0);
  }

  if (exe === 'terraform') {
    const pos = collectPositionalArgs(args, new Set());
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'validate' || sub === 'test';
  }

  if (exe === 'helm') {
    const pos = collectPositionalArgs(args, new Set(['-n', '--namespace', '--kubeconfig', '--kube-context']));
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'lint' || sub === 'test';
  }

  if (exe === 'buf') {
    const pos = collectPositionalArgs(args, new Set(['--config']));
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'lint' || sub === 'breaking' || sub === 'build';
  }

  if (exe === 'sqlfluff') {
    const pos = collectPositionalArgs(args, new Set(['--dialect', '-d', '--config']));
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'lint';
  }

  if (exe === 'npm' || exe === 'pnpm' || exe === 'yarn' || exe === 'bun') {
    const delegated = extractPmDelegatedTokens(args);
    if (delegated !== null) {
      return delegated.length > 0 ? isInterestingTokens(delegated, depth + 1) : false;
    }
    const pos = collectPositionalArgs(args, PM_VALUE_FLAGS);
    const sub = (pos[0] || '').toLowerCase();
    const next = (pos[1] || '').toLowerCase();
    if (!sub) return false;
    if (sub === 'run' || sub === 'run-script') {
      return Boolean(next) && (INTERESTING_SCRIPT_RE.test(next) || DIRECT_INTERESTING_EXES.has(next));
    }
    if (JS_PM_SUBCOMMANDS.has(sub) || DIRECT_INTERESTING_EXES.has(sub)) {
      return true;
    }
    if (exe !== 'npm' && INTERESTING_SCRIPT_RE.test(sub)) {
      return true;
    }
    return false;
  }

  if (exe === 'node') {
    if (args.some((a) => a === '--test' || a === '--check' || a === '-c')) return true;
    if (args.some((a) => a === '-e' || a === '--eval' || a === '-p' || a === '--print' || a === '-v' || a === '--version')) {
      return false;
    }
    const pos = collectPositionalArgs(
      args,
      new Set(['-r', '--require', '--import', '--loader', '--env-file', '-C', '--conditions'])
    );
    return pos.length > 0 ? pathTier(pos[0]) : false;
  }

  if (exe === 'python' || exe === 'python3' || exe === 'py') {
    const mIndex = args.indexOf('-m');
    if (mIndex >= 0 && args[mIndex + 1]) {
      const mod = args[mIndex + 1].toLowerCase().split('.')[0];
      if (PYTHON_INTERESTING_MODULES.has(mod)) return true;
      if ((mod === 'black' || mod === 'isort') && args.includes('--check')) return true;
      return false;
    }
    if (args.some((a) => a === '-c' || a === '-V' || a === '--version')) return false;
    const pos = collectPositionalArgs(args, new Set(['-W', '-X']));
    return pos.length > 0 ? pathTier(pos[0]) : false;
  }

  if (exe === 'cargo') {
    const filtered = args.filter((a) => !a.startsWith('+'));
    const pos = collectPositionalArgs(filtered, new Set(['--manifest-path', '--color', '--config', '-Z']));
    const sub = (pos[0] || '').toLowerCase();
    if (
      sub === 'test' ||
      sub === 'nextest' ||
      sub === 'build' ||
      sub === 'check' ||
      sub === 'clippy' ||
      sub === 'bench' ||
      sub === 'doc' ||
      sub === 'verify' ||
      sub === 'audit' ||
      sub === 'deny' ||
      sub === 'tarpaulin' ||
      sub === 'llvm-cov'
    ) {
      return true;
    }
    if (sub === 'fmt' && args.includes('--check')) return true;
    return false;
  }

  if (exe === 'go') {
    const pos = collectPositionalArgs(args, new Set(['-C']));
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'test' || sub === 'build' || sub === 'vet' || sub === 'check' || sub === 'generate';
  }

  if (exe === 'make' || exe === 'gmake' || exe === 'nmake' || exe === 'just' || exe === 'task') {
    const pos = collectPositionalArgs(args, new Set(['-C', '-f', '-j', '-I', '-o', '-W', '--directory', '--file']))
      .filter((t) => !ENV_ASSIGN_RE.test(t));
    return pos.some((target) => target.toLowerCase() === 'all' || INTERESTING_SCRIPT_RE.test(target));
  }

  if (exe === 'dotnet') {
    const pos = collectPositionalArgs(args, new Set());
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'test' || sub === 'build' || sub === 'verify' || sub === 'publish';
  }

  if (exe === 'mvn' || exe === 'mvnw') {
    const pos = collectPositionalArgs(args, new Set(['-f', '-pl', '-P', '-s', '-T']));
    return pos.some((goal) =>
      /(?:^|:)(?:test|verify|compile|test-compile|package|install|check|integration-test)$/i.test(goal)
    );
  }

  if (exe === 'gradle' || exe === 'gradlew') {
    const pos = collectPositionalArgs(args, new Set(['-p', '-b', '-c', '-I', '--project-dir']));
    return pos.some((task) => {
      const leaf = task.includes(':') ? task.slice(task.lastIndexOf(':') + 1) : task;
      return leaf === 'assemble' || leaf === 'classes' || INTERESTING_SCRIPT_RE.test(leaf);
    });
  }

  if (exe === 'swift' || exe === 'zig' || exe === 'stack' || exe === 'cabal' || exe === 'bazel') {
    const pos = collectPositionalArgs(args, new Set());
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'test' || sub === 'build' || sub === 'check' || sub === 'verify';
  }

  if (exe === 'xcodebuild') {
    return args.some((a) => {
      const lower = a.toLowerCase();
      return (
        lower === 'test' ||
        lower === 'build' ||
        lower === 'build-for-testing' ||
        lower === 'test-without-building' ||
        lower === 'analyze' ||
        lower === 'archive'
      );
    });
  }

  if (exe === 'dart' || exe === 'flutter') {
    const pos = collectPositionalArgs(args, new Set());
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'test' || sub === 'analyze' || sub === 'build';
  }

  if (exe === 'deno') {
    const pos = collectPositionalArgs(args, new Set());
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'test' || sub === 'check' || sub === 'lint' || sub === 'compile') return true;
    if (sub === 'task' && pos[1]) return INTERESTING_SCRIPT_RE.test(pos[1]);
    return false;
  }

  if (exe === 'mix') {
    const pos = collectPositionalArgs(args, new Set());
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'test' || sub === 'compile' || sub === 'credo' || sub === 'dialyzer' || sub === 'check';
  }

  if (exe === 'composer') {
    const pos = collectPositionalArgs(args, new Set(['-d', '--working-dir']));
    const sub = (pos[0] || '').toLowerCase();
    return sub === 'test' || sub === 'check' || sub === 'lint' || sub === 'analyse' || sub === 'analyze' || sub === 'build' || INTERESTING_SCRIPT_RE.test(sub);
  }

  if (exe === 'rake') {
    const pos = collectPositionalArgs(args, new Set(['-f', '-C', '-I']));
    return pos.some((target) => INTERESTING_SCRIPT_RE.test(target));
  }

  if (
    exe === 'bash' ||
    exe === 'sh' ||
    exe === 'zsh' ||
    exe === 'dash' ||
    exe === 'ash' ||
    exe === 'ksh' ||
    exe === 'pwsh' ||
    exe === 'powershell' ||
    exe === 'cmd'
  ) {
    for (let i = 0; i < args.length; i++) {
      const flag = args[i].toLowerCase();
      if ((flag === '-c' || flag === '-lc' || flag === '-command' || flag === '/c') && args[i + 1]) {
        return depth < 3 ? shellCheckTier(args[i + 1], depth + 1) || false : false;
      }
    }
    const pos = collectPositionalArgs(args, new Set(['-o', '+o']));
    return pos.length > 0 ? pathTier(pos[0]) : false;
  }

  // Direct local script execution (e.g. ./scripts/verify.sh): guessed from the name (tier B)
  if (rawExe.includes('/') || rawExe.includes('\\')) {
    return pathTier(rawExe);
  }

  return false;
}

function isInterestingSegment(segment, depth) {
  return isInterestingTokens(unwrapCommandTokens(tokenizeSegment(segment)), depth);
}

/** Tier of one segment: 'A', 'B' or false (`isInterestingSegment` returns true for A). */
function segmentTier(segment, depth) {
  const r = isInterestingSegment(segment, depth);
  return r === true ? 'A' : r || false;
}

/**
 * Check tier of a shell command (§2.7.3 rule 2): 'A' when any segment is a known test,
 * build, lint or typecheck (or a test file run directly), 'B' when the only check is a script
 * guessed from its file name (`python check_backup.py`, `node scripts/verify.mjs`), '' when
 * none. A B-tier pass counts as verification; a B-tier failure produces no `failing`, loop
 * or regress.
 * @param {string} command
 * @param {number} [_depth]
 * @returns {'A'|'B'|''}
 */
export function shellCheckTier(command, _depth = 0) {
  if (typeof command !== 'string' || !command.trim()) return '';
  let tier = '';
  const written = new Set();
  for (const segment of splitShellSegments(command)) {
    // A script the same command just wrote (`cat > x.mjs <<'EOF' … && node x.mjs`) is an
    // ad-hoc check whatever its name: tier B, like a file-name guess (§2.7.3 rule 2).
    const t = written.size && runsWrittenScript(segment, written) ? 'B' : segmentTier(segment, _depth);
    if (t === 'A') return 'A';
    if (t === 'B') tier = 'B';
    for (const file of filesWrittenBy(segment)) written.add(file);
  }
  return tier;
}

function classifyCommandTokens(tokens, depth, segment = '') {
  if (!Array.isArray(tokens) || tokens.length === 0 || depth > 4) return '';
  const rawExe = tokens[0];
  const exe = normalizeExeName(rawExe);
  const args = tokens.slice(1);
  if (!exe || INSPECTION_COMMANDS.has(exe)) return '';
  if (DIRECT_TEST_EXES.has(exe)) return 'test';

  if (exe === 'playwright') {
    const pos = collectPositionalArgs(args, new Set(['-c', '--config', '--project', '--reporter', '--output', '-g', '--grep']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'install' || sub === 'install-deps' || sub === 'codegen' || sub === 'open' || sub === 'show-report' || sub === 'screenshot' || sub === 'pdf') {
      return '';
    }
    return sub === 'test' ? 'test' : 'check';
  }

  if (exe === 'cypress') {
    const pos = collectPositionalArgs(args, new Set(['-c', '--config', '--config-file', '-b', '--browser', '-e', '--env', '-s', '--spec']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'install' || sub === 'cache' || sub === 'version' || sub === 'info') {
      return '';
    }
    if (sub === 'verify') return 'check';
    if (sub === 'run' || sub === 'open') return 'test';
    return 'check';
  }

  if (exe === 'nx') {
    const pos = collectPositionalArgs(args, new Set(['-c', '--configuration', '--projects', '--files', '--base', '--head']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'test' || sub === 'e2e' || TEST_SCRIPT_RE.test(sub)) return 'test';
    if ((sub === 'run' || sub === 'run-many' || sub === 'affected') && pos.slice(1).some((p) => TEST_SCRIPT_RE.test(p))) {
      return 'test';
    }
    const targetIdx = args.findIndex((a) => a === '-t' || a === '--target' || a === '--targets');
    if (targetIdx >= 0 && args[targetIdx + 1] && TEST_SCRIPT_RE.test(args[targetIdx + 1])) return 'test';
    if (args.some((a) => /^--targets?=/.test(a) && TEST_SCRIPT_RE.test(a.split('=')[1] || ''))) return 'test';
    return 'check';
  }

  if (exe === 'turbo') {
    const pos = collectPositionalArgs(args, new Set(['-F', '--filter', '-c', '--concurrency', '--env-mode', '--output-logs', '--summarize']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'test' || TEST_SCRIPT_RE.test(sub)) return 'test';
    if (sub === 'run' && pos.slice(1).some((p) => TEST_SCRIPT_RE.test(p))) return 'test';
    return 'check';
  }

  if (exe === 'npm' || exe === 'pnpm' || exe === 'yarn' || exe === 'bun') {
    const delegated = extractPmDelegatedTokens(args);
    if (delegated !== null) {
      return delegated.length > 0 ? classifyCommandTokens(delegated, depth + 1) : '';
    }
    const pos = collectPositionalArgs(args, PM_VALUE_FLAGS);
    const sub = (pos[0] || '').toLowerCase();
    const next = (pos[1] || '').toLowerCase();
    if (!sub) return '';
    if (sub === 'run' || sub === 'run-script') {
      if (!next) return '';
      if (TEST_SCRIPT_RE.test(next) || DIRECT_TEST_EXES.has(next)) return 'test';
      return (INTERESTING_SCRIPT_RE.test(next) || DIRECT_INTERESTING_EXES.has(next)) ? 'check' : '';
    }
    if (sub === 'test' || sub === 't' || sub === 'tst' || sub === 'e2e') return 'test';
    if (JS_PM_SUBCOMMANDS.has(sub)) return 'check';
    if (exe !== 'npm') {
      if (TEST_SCRIPT_RE.test(sub)) return 'test';
      if (INTERESTING_SCRIPT_RE.test(sub)) return 'check';
    }
    return '';
  }

  if (DIRECT_INTERESTING_EXES.has(exe)) return 'check';

  if (exe === 'node') {
    if (args.some((a) => a === '--test')) return 'test';
    if (args.some((a) => a === '--check' || a === '-c')) return 'check';
    if (args.some((a) => a === '-e' || a === '--eval' || a === '-p' || a === '--print' || a === '-v' || a === '--version')) {
      return '';
    }
    const pos = collectPositionalArgs(
      args,
      new Set(['-r', '--require', '--import', '--loader', '--env-file', '-C', '--conditions'])
    );
    if (pos.length === 0) return '';
    if (TEST_PATH_RE.test(pos[0])) return 'test';
    return pathTier(pos[0]) ? 'check' : '';
  }

  if (exe === 'python' || exe === 'python3' || exe === 'py') {
    const mIndex = args.indexOf('-m');
    if (mIndex >= 0 && args[mIndex + 1]) {
      const mod = args[mIndex + 1].toLowerCase().split('.')[0];
      if (PYTHON_TEST_MODULES.has(mod)) return 'test';
      if (mod === 'coverage') {
        const subArgs = args.slice(mIndex + 2);
        const subModIdx = subArgs.indexOf('-m');
        if (subModIdx >= 0 && subArgs[subModIdx + 1]) {
          const subMod = subArgs[subModIdx + 1].toLowerCase().split('.')[0];
          if (PYTHON_TEST_MODULES.has(subMod)) return 'test';
        }
        const subPos = collectPositionalArgs(subArgs, new Set(['--rcfile', '--source', '--include', '--omit']));
        if (subPos.some((p) => TEST_PATH_RE.test(p))) return 'test';
        return 'check';
      }
      if (PYTHON_INTERESTING_MODULES.has(mod)) return 'check';
      if ((mod === 'black' || mod === 'isort') && args.includes('--check')) return 'check';
      return '';
    }
    if (args.some((a) => a === '-c' || a === '-V' || a === '--version')) return '';
    const pos = collectPositionalArgs(args, new Set(['-W', '-X']));
    if (pos.length === 0) return '';
    if (TEST_PATH_RE.test(pos[0])) return 'test';
    return pathTier(pos[0]) ? 'check' : '';
  }

  if (exe === 'cargo') {
    const filtered = args.filter((a) => !a.startsWith('+'));
    const pos = collectPositionalArgs(filtered, new Set(['--manifest-path', '--color', '--config', '-Z']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'test' || sub === 'nextest' || sub === 'bench' || sub === 'tarpaulin' || sub === 'llvm-cov') return 'test';
    if (['build', 'check', 'clippy', 'doc', 'verify', 'audit', 'deny'].includes(sub)) return 'check';
    if (sub === 'fmt' && args.includes('--check')) return 'check';
    return '';
  }

  if (exe === 'go') {
    const pos = collectPositionalArgs(args, new Set(['-C']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'test') return 'test';
    return ['build', 'vet', 'check', 'generate'].includes(sub) ? 'check' : '';
  }

  if (exe === 'make' || exe === 'gmake' || exe === 'nmake' || exe === 'just' || exe === 'task') {
    const pos = collectPositionalArgs(args, new Set(['-C', '-f', '-j', '-I', '-o', '-W', '--directory', '--file']))
      .filter((t) => !ENV_ASSIGN_RE.test(t));
    if (pos.some((target) => TEST_SCRIPT_RE.test(target))) return 'test';
    return pos.some((target) => target.toLowerCase() === 'all' || INTERESTING_SCRIPT_RE.test(target)) ? 'check' : '';
  }

  if (exe === 'deno') {
    const pos = collectPositionalArgs(args, new Set());
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'test') return 'test';
    if (sub === 'check' || sub === 'lint' || sub === 'compile') return 'check';
    if (sub === 'task' && pos[1]) {
      if (TEST_SCRIPT_RE.test(pos[1])) return 'test';
      if (INTERESTING_SCRIPT_RE.test(pos[1])) return 'check';
    }
    return '';
  }

  if (exe === 'dotnet' || exe === 'swift' || exe === 'zig' || exe === 'stack' || exe === 'cabal' || exe === 'bazel'
    || exe === 'dart' || exe === 'flutter' || exe === 'mix' || exe === 'composer' || exe === 'terraform' || exe === 'helm') {
    const pos = collectPositionalArgs(args, new Set(['-d', '--working-dir', '-n', '--namespace', '--kubeconfig', '--kube-context']));
    const sub = (pos[0] || '').toLowerCase();
    if (sub === 'test') return 'test';
    if (segment && segmentTier(segment, depth)) return 'check';
    return '';
  }

  if (exe === 'mvn' || exe === 'mvnw') {
    const pos = collectPositionalArgs(args, new Set(['-f', '-pl', '-P', '-s', '-T']));
    if (pos.some((g) => /(?:^|:)(?:test|integration-test)$/i.test(g))) return 'test';
    return (segment && segmentTier(segment, depth)) ? 'check' : '';
  }

  if (exe === 'gradle' || exe === 'gradlew') {
    const pos = collectPositionalArgs(args, new Set(['-p', '-b', '-c', '-I', '--project-dir']));
    if (pos.some((t) => TEST_SCRIPT_RE.test(t.includes(':') ? t.slice(t.lastIndexOf(':') + 1) : t))) return 'test';
    return (segment && segmentTier(segment, depth)) ? 'check' : '';
  }

  if (exe === 'xcodebuild') {
    if (args.some((a) => /^(?:test|test-without-building)$/i.test(a))) return 'test';
    return (segment && segmentTier(segment, depth)) ? 'check' : '';
  }

  if (exe === 'rake') {
    const pos = collectPositionalArgs(args, new Set(['-f', '-C', '-I']));
    if (pos.some((t) => TEST_SCRIPT_RE.test(t))) return 'test';
    return pos.some((t) => INTERESTING_SCRIPT_RE.test(t)) ? 'check' : '';
  }

  if (['bash', 'sh', 'zsh', 'dash', 'ash', 'ksh', 'pwsh', 'powershell', 'cmd'].includes(exe)) {
    for (let i = 0; i < args.length; i += 1) {
      const flag = args[i].toLowerCase();
      if ((flag === '-c' || flag === '-lc' || flag === '-command' || flag === '/c') && args[i + 1]) {
        return depth < 3 ? classifyCheckKind(args[i + 1], depth + 1) : '';
      }
    }
    const pos = collectPositionalArgs(args, new Set(['-o', '+o']));
    if (pos.length > 0) {
      if (TEST_PATH_RE.test(pos[0])) return 'test';
      return pathTier(pos[0]) ? 'check' : '';
    }
    return '';
  }

  if (rawExe.includes('/') || rawExe.includes('\\')) {
    if (TEST_PATH_RE.test(rawExe)) return 'test';
    return pathTier(rawExe) ? 'check' : '';
  }

  return (segment && segmentTier(segment, depth)) ? 'check' : '';
}

function segmentCheckKind(segment, depth) {
  const tokens = unwrapCommandTokens(tokenizeSegment(segment));
  return classifyCommandTokens(tokens, depth, segment);
}

/**
 * Classify whether a shell command is a test run (`'test'`), a non-test check (`'check'` such as
 * lint/typecheck/build), or neither (`''`). Shares command parsing with `shellCheckTier`.
 * @param {string} command
 * @param {number} [_depth]
 * @returns {'test'|'check'|''}
 */
export function classifyCheckKind(command, _depth = 0) {
  if (typeof command !== 'string' || !command.trim()) return '';
  let kind = '';
  for (const segment of splitShellSegments(command)) {
    const k = segmentCheckKind(segment, _depth);
    if (k === 'test') return 'test';
    if (k === 'check') kind = 'check';
  }
  return kind;
}

const SCRIPT_RUNNERS = new Set([
  'node', 'python', 'python3', 'py', 'bash', 'sh', 'zsh', 'dash', 'ksh', 'pwsh', 'powershell',
  'deno', 'bun', 'tsx', 'ts-node', 'ruby', 'php', 'perl',
]);

function fileKey(path) {
  const p = String(path || '').replace(/\\+/g, '/');
  return (p.slice(p.lastIndexOf('/') + 1) || p).toLowerCase();
}

/** Files a `cat > f`, `cat >> f`, `tee [-a] f`, `Set-Content f` / `Out-File f` segment writes. */
function filesWrittenBy(segment) {
  const tokens = unwrapCommandTokens(tokenizeSegment(segment));
  if (!tokens.length) return [];
  const exe = normalizeExeName(tokens[0]);
  const files = [];
  if (exe === 'cat' || exe === 'echo' || exe === 'printf') {
    for (let i = 1; i < tokens.length; i++) {
      const m = tokens[i].match(/^\d?>>?(.*)$/);
      if (!m) continue;
      const target = m[1] || tokens[i + 1];
      if (target && !target.startsWith('&')) files.push(fileKey(target));
    }
  } else if (exe === 'tee') {
    for (const arg of tokens.slice(1)) if (!arg.startsWith('-')) files.push(fileKey(arg));
  } else if (exe === 'set-content' || exe === 'add-content' || exe === 'out-file') {
    for (let i = 1; i < tokens.length; i++) {
      const arg = tokens[i];
      if (/^-(?:path|filepath|literalpath)$/i.test(arg)) {
        if (tokens[i + 1]) files.push(fileKey(tokens[i + 1]));
        i += 1;
      } else if (!arg.startsWith('-')) {
        files.push(fileKey(arg));
        break;
      }
    }
  }
  return files;
}

/** Whether a segment runs (`node f`, `python f`, `bash f`, `./f`) a file in `written`. */
function runsWrittenScript(segment, written) {
  const tokens = unwrapCommandTokens(tokenizeSegment(segment));
  if (!tokens.length) return false;
  const exe = normalizeExeName(tokens[0]);
  if (SCRIPT_RUNNERS.has(exe)) {
    if (tokens.includes('--test') || tokens.includes('-m') || tokens.includes('test')) return false;
    const args = tokens.slice(1).filter((a) => !a.startsWith('-') && a !== 'run');
    return args.length > 0 && written.has(fileKey(args[0]));
  }
  return (tokens[0].includes('/') || tokens[0].includes('\\')) && written.has(fileKey(tokens[0]));
}

/**
 * Check tier of a shell command with optional declarative rule override (FR-35).
 * Asks `ruleQuery?.classifyCommand(command, null)` first; falls back to built-in `shellCheckTier`.
 * @param {string} command
 * @param {{ classifyCommand?: (cmd: string, builtin?: Function | null) => ({ tier?: string, probe?: boolean } | null) } | null} [ruleQuery]
 * @returns {'A'|'B'|''}
 */
export function shellCheckTierWithRules(command, ruleQuery) {
  if (ruleQuery && typeof ruleQuery.classifyCommand === 'function') {
    try {
      const ruled = ruleQuery.classifyCommand(command, null);
      if (ruled && typeof ruled === 'object') {
        if (ruled.probe === true) return '';
        if (ruled.tier === 'A' || ruled.tier === 'B' || ruled.tier === '') return ruled.tier;
      }
    } catch {
      // Fall back to built-in logic if rule query throws.
    }
  }
  return shellCheckTier(command);
}

/**
 * Determine whether a passing shell command represents a meaningful test, build,
 * typecheck, lint, or verification run rather than ordinary workspace inspection.
 *
 * @param {string} command
 * @param {number} [_depth]
 * @returns {boolean}
 */
export function isInterestingShellCommand(command, _depth = 0) {
  return shellCheckTier(command, _depth) !== '';
}

function isPrefixSegment(segment) {
  const tokens = stripShellWrapperTokens(tokenizeSegment(segment));
  if (tokens.length === 0) return true;
  if (PS_ENV_RE.test(tokens[0])) return true;
  const rest = unwrapCommandTokens(tokens);
  if (rest.length === 0) return true; // only `FOO=1` / `env FOO=1`
  return PREFIX_COMMANDS.has(normalizeExeName(rest[0]));
}

const SHELL_WRAPPERS = new Set(['bash', 'sh', 'zsh', 'dash', 'ash', 'ksh', 'pwsh', 'powershell', 'cmd']);

/**
 * The command that actually runs in a compound shell line (§2.7.3 rule 8): segments split at
 * `&&` `;` `||` `|` and newlines; setup segments (`cd`, `pushd`, `popd`, `Set-Location`, `sl`,
 * `chdir`, environment assignments `FOO=1` / `export` / `set X=` / `$env:X=` / `setx`, `env`,
 * `source`, `echo`) are skipped; the first check segment wins, else the first other segment.
 * A `bash -c "…"` / `cmd /c "…"` wrapper is followed into its body.
 * @param {string} command
 * @param {number} [_depth]
 * @returns {string}
 */
export function primaryCommandOf(command, _depth = 0) {
  if (typeof command !== 'string' || !command.trim()) return '';
  const segments = splitShellSegments(command);
  const notPrefix = segments.filter((s) => !isPrefixSegment(s));
  // Writing a file (`cat > x.mjs <<'EOF'`, `tee x`) sets up the command that runs it.
  const real = notPrefix.filter((s) => filesWrittenBy(s).length === 0);
  const pick = real.find((s) => segmentTier(s, 0)) || real[0] || notPrefix[0] || segments[0] || command.trim();
  if (_depth < 3) {
    const tokens = unwrapCommandTokens(tokenizeSegment(pick));
    if (tokens.length && SHELL_WRAPPERS.has(normalizeExeName(tokens[0]))) {
      for (let i = 1; i < tokens.length - 1; i++) {
        const flag = tokens[i].toLowerCase();
        if (flag === '-c' || flag === '-lc' || flag === '-command' || flag === '/c') return primaryCommandOf(tokens[i + 1], _depth + 1);
      }
    }
  }
  return pick;
}

/**
 * Runner identity of a shell command (`npm test`, `pytest`, `node --test`, …), taken from
 * its primary command: `cd X && npm test` and `$env:CI=1; npm test` are both `npm test`.
 * Shared by the state machine (turnChecks), the reminder engine (loop / regress / stale keys)
 * and the cross-session regress lookup.
 * @param {string} command
 */
export function runnerSigOf(command) {
  // Wrappers are not the runner: `sudo npm test`, `time cargo test`, `timeout 60 pytest` and
  // `npx vitest` / `pnpm exec vitest` are `npm test`, `cargo test`, `pytest`, `vitest`.
  const primary = primaryCommandOf(command);
  const core = unwrapCommandTokens(tokenizeSegment(primary));
  return runnerSignature(normalizeCommandLoose(core.length ? core.join(' ') : primary));
}

/**
 * Whether an evidence item / turn check counts as a check result (§2.7.3 rule 2): interesting,
 * and not a B-tier (file-name guess) failure. Items written before 0.2.2 have no tier: A.
 * @param {{ interesting?: boolean, status?: string, tier?: string }} e
 */
export function countsAsCheck(e) {
  if (!e || !e.interesting) return false;
  return !(e.status === 'failed' && e.tier === 'B');
}

function stripShellWrapperTokens(tokens) {
  const cleaned = [];
  for (const raw of tokens) {
    let tok = String(raw || '');
    while (tok.startsWith('(') || tok.startsWith('{')) tok = tok.slice(1);
    while (tok.endsWith(')') || tok.endsWith('}')) tok = tok.slice(0, -1);
    if (tok) cleaned.push(tok);
  }
  let idx = 0;
  while (idx < cleaned.length && SHELL_FLOW_KEYWORDS.has(cleaned[idx])) {
    idx += 1;
  }
  return cleaned.slice(idx);
}

const JS_PM_INSPECTION_SUBS = new Set([
  'view',
  'info',
  'show',
  'ls',
  'list',
  'whoami',
  'config',
  'search',
  'outdated',
]);
const PIP_INSPECTION_SUBS = new Set(['list', 'show', 'freeze']);
const DOCKER_INSPECTION_SUBS = new Set(['ps', 'images', 'logs', 'inspect']);
const KUBECTL_INSPECTION_SUBS = new Set(['get', 'describe', 'logs']);
const CARGO_INSPECTION_SUBS = new Set(['metadata', 'tree']);
const GO_INSPECTION_SUBS = new Set(['list', 'env', 'version']);

function isPureInspectionSegment(segment, depth) {
  const rawTokens = tokenizeSegment(segment);
  const stripped = stripShellWrapperTokens(rawTokens);
  if (stripped.length === 0) return true;
  // PowerShell environment assignment (`$env:CI="1"`) is setup, like `export`.
  if (PS_ENV_RE.test(stripped[0])) return true;

  // Shell loop/branch headers (`for x in ...`, `case $x in`) are control-flow scaffolding, not checks.
  if (stripped[0] === 'for' || stripped[0] === 'case') return true;

  const tokens = unwrapCommandTokens(stripped);
  if (tokens.length === 0) return true;

  const exe = normalizeExeName(tokens[0]);
  const args = tokens.slice(1);
  if (!exe) return true;
  if (INSPECTION_COMMANDS.has(exe)) return true;

  // Bare version/help probes (e.g. `swift --version`, `xcodebuild -version`, `go version`, `node -v`)
  if (args.length > 0 && args.every((a) => VERSION_OR_HELP_FLAGS.has(a))) {
    return true;
  }

  // Read-only package manager / container / k8s / toolchain inspection subcommands
  if (exe === 'npm' || exe === 'pnpm' || exe === 'yarn' || exe === 'bun') {
    const pos = collectPositionalArgs(
      args,
      new Set(['-C', '--cwd', '--prefix', '--filter', '-F', '--workspace', '-w', '--dir', '--loglevel', '--registry'])
    );
    const sub = (pos[0] || '').toLowerCase();
    const next = (pos[1] || '').toLowerCase();
    if (JS_PM_INSPECTION_SUBS.has(sub)) return true;
    if (sub === 'pack' && args.includes('--dry-run')) return true;
    if (exe === 'bun' && sub === 'pm' && (JS_PM_INSPECTION_SUBS.has(next) || (next === 'pack' && args.includes('--dry-run')))) {
      return true;
    }
  }
  if (exe === 'pip' || exe === 'pip3') {
    const pos = collectPositionalArgs(args, new Set(['--python', '-C']));
    if (PIP_INSPECTION_SUBS.has((pos[0] || '').toLowerCase())) return true;
  }
  if (exe === 'uv') {
    const pos = collectPositionalArgs(args, new Set(['--directory', '--project', '--python', '-p']));
    if ((pos[0] || '').toLowerCase() === 'pip' && PIP_INSPECTION_SUBS.has((pos[1] || '').toLowerCase())) {
      return true;
    }
  }
  if (exe === 'docker') {
    const pos = collectPositionalArgs(args, new Set(['-H', '--host', '--context', '--config', '-l', '--log-level']));
    if (DOCKER_INSPECTION_SUBS.has((pos[0] || '').toLowerCase())) return true;
  }
  if (exe === 'kubectl') {
    const pos = collectPositionalArgs(args, new Set(['-n', '--namespace', '--context', '--kubeconfig', '--cluster', '--user']));
    if (KUBECTL_INSPECTION_SUBS.has((pos[0] || '').toLowerCase())) return true;
  }
  if (exe === 'cargo') {
    const filtered = args.filter((a) => !a.startsWith('+'));
    const pos = collectPositionalArgs(filtered, new Set(['--manifest-path', '--color', '--config', '-Z']));
    if (CARGO_INSPECTION_SUBS.has((pos[0] || '').toLowerCase())) return true;
  }
  if (exe === 'go') {
    const pos = collectPositionalArgs(args, new Set(['-C']));
    if (GO_INSPECTION_SUBS.has((pos[0] || '').toLowerCase())) return true;
  }

  // Ad-hoc inline eval one-liners (`node -e`, `python3 -c`, `ruby -e`, `php -r`) are workspace probes, not test suites.
  if (exe === 'node' && args.some((a) => a === '-e' || a === '--eval' || a === '-p' || a === '--print')) {
    return true;
  }
  if ((exe === 'python' || exe === 'python3' || exe === 'py') && (args.includes('-c') || args.includes('-'))) {
    return true;
  }
  // A script read from standard input (`node - <<'EOF'`, `python3 - <<'EOF'`) is an inline one-off too.
  if (exe === 'node' && args.includes('-')) {
    return true;
  }
  if (exe === 'ruby' && args.includes('-e')) {
    return true;
  }
  if (exe === 'php' && args.includes('-r')) {
    return true;
  }

  // Nested shell wrapper (`bash -c "ls ... | grep ..."`) is inspection iff its inner body is pure inspection.
  if (
    exe === 'bash' ||
    exe === 'sh' ||
    exe === 'zsh' ||
    exe === 'dash' ||
    exe === 'ash' ||
    exe === 'ksh' ||
    exe === 'pwsh' ||
    exe === 'powershell' ||
    exe === 'cmd'
  ) {
    for (let i = 0; i < args.length; i++) {
      const flag = args[i].toLowerCase();
      if ((flag === '-c' || flag === '-lc' || flag === '-command' || flag === '/c') && args[i + 1]) {
        return depth < 3 ? isPureInspectionCommand(args[i + 1], depth + 1) : false;
      }
    }
  }

  return false;
}

/**
 * Determine whether a shell command consists solely of read-only environment
 * probing / file searching (`ls`, `grep`, `rg`, `find`, `mdfind`, `which`, `cat`,
 * etc.) whose non-zero exit code (e.g. `grep` 0 matches -> exit 1) is routine
 * search noise rather than a failed build/test/execution check.
 *
 * @param {string} command
 * @param {number} [_depth]
 * @returns {boolean}
 */
export function isPureInspectionCommand(command, _depth = 0) {
  if (typeof command !== 'string' || !command.trim()) return true;
  const segments = splitShellSegments(command);
  if (segments.length === 0) return true;
  return segments.every((segment) => isPureInspectionSegment(segment, _depth));
}

function parseArgs(raw) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function extractResultText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n');
}

function formatErrorFallback(errorObj) {
  if (!errorObj || typeof errorObj !== 'object') return '';
  const code = typeof errorObj.code === 'string' && errorObj.code.trim()
    ? errorObj.code.trim()
    : (typeof errorObj.name === 'string' ? errorObj.name.trim() : 'error');
  const reason = typeof errorObj.reason === 'string' ? errorObj.reason.trim() : '';
  return reason ? `[error: ${code}] ${reason}` : `[error: ${code}]`;
}

/** `true` for the aborted-call result shape (`isError: true`, `Error: tool call aborted`). */
export function isAbortedToolResult(text, isError) {
  return Boolean(isError) && /^\s*Error:\s*tool call aborted\b/i.test(String(text || ''));
}

/**
 * Decide whether a finished shell pair becomes evidence (SPEC §2.7.3 / §2.8).
 * Returns null when it does not, else `{ interesting, tier? }` (only interesting commands may
 * produce `failing`; `tier` is 'A' or 'B', and a B-tier failure comes back not interesting). Masked and still-running results and aborted calls never count;
 * pure inspection commands (`ls`, `cat`, …) never count when they fail.
 * Optional `extra.ruleQuery` lets project/global declarative rules override command classification (FR-35).
 * @param {string} command
 * @param {{ status: string }} parsed
 * @param {{ aborted?: boolean, ruleQuery?: { classifyCommand?: Function } | null }} [extra]
 */
export function classifyExecution(command, parsed, extra = {}) {
  if (extra.aborted) return null;
  if (!parsed || parsed.status === 'running' || parsed.status === 'masked') return null;
  const ruleQuery = extra.ruleQuery || null;
  let ruled = null;
  if (ruleQuery && typeof ruleQuery.classifyCommand === 'function') {
    try {
      const hit = ruleQuery.classifyCommand(command, null);
      if (hit && typeof hit === 'object') ruled = hit;
    } catch {
      ruled = null;
    }
  }
  if (ruled?.probe === true) return null;
  const tier = ruled && (ruled.tier === 'A' || ruled.tier === 'B' || ruled.tier === '')
    ? ruled.tier
    : shellCheckTier(command);
  if (parsed.status === 'passed') return tier ? { interesting: true, tier } : null;
  if (parsed.status === 'failed') {
    if (tier === 'A') return { interesting: true, tier };
    // A script guessed as a check from its name only (tier B) that fails is often the model
    // probing on purpose (`python check_backup.py` expecting "gone"): kept, not a check.
    if (tier === 'B') return { interesting: false, tier };
    if (isPureInspectionCommand(command)) return null;
    return { interesting: false };
  }
  return null;
}

/** The shell command carried by a `tool/call` payload, or '' when it is not a shell call. */
export function shellCommandOf(data) {
  if (!data || !SHELL_TOOL_NAMES.has(data.name)) return '';
  const args = parseArgs(data.arguments);
  const rawCommand = typeof args.command === 'string' ? args.command.trim() : '';
  const rawScriptPath = typeof args.script_path === 'string' ? args.script_path.trim() : '';
  return rawCommand || (rawScriptPath ? `bash ${rawScriptPath}` : '');
}

/** The call id a `tool/result` answers. */
export function resultCallIdOf(data) {
  const msg = data?.message;
  return (
    (typeof msg?.toolCallId === 'string' && msg.toolCallId) ||
    (typeof msg?.source?.callId === 'string' && msg.source.callId) ||
    (typeof msg?.callId === 'string' && msg.callId) ||
    ''
  );
}

/**
 * Synchronous shell call/result pairer for the live track (SPEC §2.4.1): the retained
 * observer rules (`pendingCalls` LRU of 200, `session/disposed` cleanup) without the
 * async sink. `onResult` returns the finished execution, or null.
 * @param {{ max?: number }} [options]
 */
export function createShellPairer(options = {}) {
  const max = options.max ?? MAX_PENDING_CALLS;
  const rulesFor = typeof options.rulesFor === 'function' ? options.rulesFor : null;
  const pending = new Map();

  function onCall(sessionId, data) {
    const command = shellCommandOf(data);
    const callId = typeof data?.callId === 'string' ? data.callId : '';
    if (!command || !callId || !sessionId) return false;
    const key = `${sessionId}::${callId}`;
    pending.delete(key);
    pending.set(key, { callId, toolName: data.name, command });
    while (pending.size > max) pending.delete(pending.keys().next().value);
    return true;
  }

  function onResult(sessionId, data) {
    const callId = resultCallIdOf(data);
    if (!callId) return null;
    const key = `${sessionId}::${callId}`;
    const call = pending.get(key);
    if (!call) return null;
    pending.delete(key);
    const msg = data?.message;
    const rawText = extractResultText(msg?.content);
    const isError = Boolean(msg?.isError || data?.error);
    const outputText = rawText || (data?.error ? formatErrorFallback(data.error) : '');
    const parsed = parseShellOutputStatus(outputText, isError, call.command);
    const command = parsed.reportedCommand ?? call.command;
    const verdict = classifyExecution(command, parsed, {
      aborted: isAbortedToolResult(outputText, isError),
      ruleQuery: rulesFor ? rulesFor(sessionId) : null,
    });
    return {
      callId,
      toolName: call.toolName,
      command,
      status: parsed.status,
      exitCode: parsed.exitCode,
      outputText,
      outputSummary: summarizeOutput(outputText),
      evidence: verdict !== null,
      interesting: Boolean(verdict?.interesting),
      ...(verdict?.tier ? { tier: verdict.tier } : {}),
      checkKind: classifyCheckKind(command),
    };
  }

  function dropSession(sessionId) {
    const prefix = `${sessionId}::`;
    for (const key of pending.keys()) if (key.startsWith(prefix)) pending.delete(key);
  }

  return { onCall, onResult, dropSession, size: () => pending.size };
}
