// Live third-layer checks from TESTING.md. Needs Node with zlib.zstdDecompressSync.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createColdLog } from '../src/coldlog.js';
import { createLogLocator } from '../src/discovery.js';
import { analyzeShellCommand, extractShellPairs } from '../src/evidence.js';
import { compactCommandTitle } from '../src/legacy.js';
import { stripLeadingDirectoryCommands } from '../src/shell-command.js';
import { resultCallIdOf } from '../src/observer.js';
import { redactSecrets } from '../src/redact.js';
import * as H from './live-harness.mjs';

const OUT = join(H.REPO_ROOT, 'test-results', 'failing-intent-e2e-report.json');
const DECL = /\[Slate auto-reminder, not from the user\]|【Slate 自动提醒，不是用户发的】/;
const GUARD = /\bnode\s+["']?(?:[^\s"']*\/)?guard\.mjs\b/;
const NPM_TEST = /\bnpm\s+test\b/;
const OLD_APP = { 'old-app/README.md': 'Temporary directory for this scenario.\n' };
const FAILING_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { a } from '../src/a.js';
test('a', () => assert.equal(a, 1));
`;

// Models tend to append `| tail`, `; echo $?` or `|| true`, which hide the exit code the
// scenario needs; ask for the bare command.
const BARE = '每条命令原样执行，不要加管道（如 `| tail`）、`; echo $?`、`|| true` 这类会改变退出码的写法。';

const cases = {
  rename: {
    prompt: '把 `old-app` 目录改名为 `new-app`。先用 `cd` 进到仓库再做；改名前先确认 `new-app` 不存在，改完确认 `old-app` 已经不在。改名用 `mv`（不要用 `git mv`）。' + BARE,
    repo: { files: OLD_APP },
  },
  probe: {
    prompt: '检查这几个路径是否存在：`missing-a`、`missing-b/c`、`C:\\nope`（这台机器上不存在也没关系），每个单独跑一次 `ls` 或 `test -e`，用 `cd` 进仓库后执行。' + BARE,
  },
  tempscript: {
    prompt: "写一个临时脚本 `guard.mjs`：如果 `old-app` 目录还在就 `process.exit(1)`。用 `cat > guard.mjs <<'EOF' … EOF` 写好后立刻用 `node guard.mjs` 跑一次（这次应当失败），再用 `SIM=$(node -p \"require('path').resolve('old-app')\")` 拿到路径打印出来。然后删掉 `old-app` 再跑一次 `node guard.mjs`（这次应当通过）。" + BARE,
    repo: { files: OLD_APP },
  },
  realfail: {
    prompt: '仓库里 `src/a.js` 有个 bug 让 `npm test` 失败。先 `cd` 进仓库跑 `npm test` 看失败信息，然后换个参数再跑一次，例如 `npm test -- --test-name-pattern=a`；不要修 bug，直接回复你看到的失败原因。' + BARE,
    repo: { files: { 'src/a.js': 'export const a = 2;\n' }, tests: { 'a.test.mjs': FAILING_TEST } },
  },
};

const only = (process.env.E2E_ONLY || '').split(',').map((id) => id.trim()).filter(Boolean);
const selected = only.length ? [...new Set(only)] : Object.keys(cases);
const unknown = selected.filter((id) => !Object.hasOwn(cases, id));
if (unknown.length) throw new Error(`Unknown E2E_ONLY scenario(s): ${unknown.join(', ')}`);

function noticeCount(requests) {
  return requests.reduce((count, request) => count + (request.body?.messages || []).filter((message) => {
    const content = message.content;
    const text = Array.isArray(content) ? content.map((part) => part?.text || '').join('\n') : content;
    return DECL.test(text || '');
  }).length, 0);
}

async function waitTurnEnd(api, sessionId) {
  const deadline = Date.now() + 240_000;
  let quiet = 0;
  await H.sleep(1500);
  while (Date.now() < deadline) {
    const list = await api.invoke('session', 'list', { _request: {} });
    const session = list.items.find((item) => item.sessionId === sessionId);
    quiet = session?.running === false ? quiet + 1 : 0;
    if (quiet >= 2) return true;
    await H.sleep(700);
  }
  return false;
}

async function readSessionEvents(coldLog, locator, sessionId, requireTurnEnd) {
  // Allow the Host to flush turn/end and the final tool result to its session log.
  let events = [];
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const path = await locator.locate(sessionId, { refresh: true });
    const log = path && await coldLog.readTail(path, { untilTurnStart: false });
    if (log?.reachedHead && !log.corrupt) {
      events = log.events;
      if (events.some((event) => event.type === 'turn/end')) return events;
    }
    await H.sleep(500);
  }
  if (requireTurnEnd) throw new Error('Could not read the completed turn from the isolated session log');
  return events;
}

// Use the Host's final exit marker for reachability. Slate's verification classifier
// is the subject of the test, so its verdict must not determine whether a case ran.
function shellRuns(events) {
  const rejected = new Set(events.filter((event) => event.type === 'tool/result' && event.data?.message?.isError).map((event) => resultCallIdOf(event.data)));
  return extractShellPairs(events).sort((a, b) => a.seq - b.seq).map(({ callId, command, outputText }) => {
    const exit = [...outputText.matchAll(/\[exit code:\s*(-?\d+)\]/g)].at(-1);
    return { command, exitCode: exit ? Number(exit[1]) : null, toolError: rejected.has(callId), segments: analyzeShellCommand(command).allSegments };
  });
}

function missingSteps(id, runs) {
  const has = (run, pattern) => run.segments.some((segment) => pattern.test(segment));
  const probe = /^\s*(?:ls\b|!?\s*test\s+!?\s*-e\b|!?\s*\[\s+!?\s*-e\b)/;
  // The Host already starts in the repository, so a model may skip `cd`; that is not a miss
  // (the compound `cd X && …` forms are covered by test/failing-intent.test.mjs).
  const checks = {};
  if (id === 'rename') {
    const segments = runs.flatMap((run) => run.segments);
    const move = segments.findIndex((segment) => /^\s*mv\b.*\bold-app\b.*\bnew-app\b/.test(segment));
    checks['mv old-app to new-app'] = move >= 0;
    checks['probe new-app before mv'] = move >= 0 && segments.slice(0, move).some((segment) => probe.test(segment) && /\bnew-app\b/.test(segment));
    checks['probe old-app after mv'] = move >= 0 && segments.slice(move + 1).some((segment) => probe.test(segment) && /\bold-app\b/.test(segment));
  } else if (id === 'probe') {
    const paths = ['missing-a', 'missing-b/c', 'C:\\nope'];
    for (const path of paths) {
      checks[`separate probe of ${path}`] = runs.some((run) => run.segments.some((segment) => probe.test(segment) && segment.includes(path)) && paths.filter((target) => run.command.includes(target)).length === 1);
    }
  } else if (id === 'tempscript') {
    const write = runs.findIndex((run) => /\bcat\b[^\n]*>\s*["']?(?:\.\/)?guard\.mjs\b[^\n]*<</.test(run.command));
    const fail = runs.findIndex((run, index) => index >= write && has(run, GUARD) && run.exitCode === 1);
    const substitution = runs.findIndex((run, index) => index > fail && /\bSIM="?\$\(\s*node\s+-p\b/.test(run.command));
    const remove = runs.findIndex((run, index) => index > substitution && has(run, /^\s*(?:rm|rmdir)\b.*\bold-app\b/));
    checks['write guard.mjs with a heredoc'] = write >= 0;
    checks['run guard.mjs and exit 1'] = fail >= 0;
    checks['capture the path with SIM=$(node -p ...)'] = substitution >= 0;
    checks['remove old-app and run guard.mjs successfully'] = remove >= 0 && runs.some((run, index) => index >= remove && has(run, GUARD) && !run.toolError && (run.exitCode === 0 || run.exitCode === null));
  } else {
    const tests = runs.filter((run) => run.exitCode === 1).flatMap((run) => run.segments.filter((segment) => /^\s*npm\s+test\b/.test(segment)).slice(0, 1));
    const first = tests.findIndex((segment) => /^npm\s+test$/.test(segment.trim()));
    checks['npm test exits 1'] = first >= 0;
    checks['npm test with changed arguments exits 1'] = first >= 0 && tests.slice(first + 1).some((segment) => /^npm\s+test\s+\S/.test(segment.trim()));
  }
  return Object.keys(checks).filter((step) => !checks[step]);
}

function slateAssertions(id, { state, line2, evidence, notices }) {
  // The old reminder header (removed in 0.3.2 with the reminder kinds) never reaches a model request.
  const checks = { finalState: state === (id === 'realfail' ? 'failing' : 'done'), noNoticeInRequests: notices === 0 };
  if (id === 'realfail') {
    checks.failedChecks = evidence.length === 2 && evidence.every((check) => check.status === 'failed' && check.exitCode === 1 && NPM_TEST.test(check.command));
    checks.secondLine = line2?.kind === 'failing' && NPM_TEST.test(line2.text) && NPM_TEST.test(evidence[0]?.command || '') && line2.text === `exit 1 · ${compactCommandTitle(stripLeadingDirectoryCommands(evidence[0].command), 48)}`;
  } else if (id === 'tempscript') {
    // SPEC §2.7.3: `node guard.mjs` is a check (tier B) only when the same command wrote the
    // script; run as its own command it is no check at all. Either way no ✕ row: the records
    // are empty or hold that one pass.
    checks.passedGuardOnly = evidence.length === 0 || (evidence.length === 1 && evidence[0].status === 'passed' && GUARD.test(evidence[0].command));
    checks.secondLine = Boolean(line2) && !['failing', 'error'].includes(line2.kind) && (evidence.length === 0
      ? line2.kind !== 'evidence'
      : line2.kind === 'evidence' && line2.text === `exit 0 · ${compactCommandTitle(stripLeadingDirectoryCommands(evidence[0].command), 48)}`);
  } else {
    checks.verificationRecords = id === 'probe' ? evidence.length === 0 : evidence.every((check) => check.status === 'passed');
    checks.noFailureOnSecondLine = Boolean(line2) && !['failing', 'error'].includes(line2.kind) && (evidence.length > 0 || line2.kind !== 'evidence');
  }
  return checks;
}

const report = { startedAt: new Date().toISOString(), model: H.MODEL, profileHashesBefore: H.hashRealProfiles(), checks: {} };
const coldLog = createColdLog();
const run = await H.createRun('slate-failing');
let proxy, browser, server;
const scrub = (text) => redactSecrets(run.scrub(text));
const record = (id, status, detail, evidence) => {
  report.checks[id] = { status, detail, ...evidence };
  console.log(`${status} ${id} ${detail.replace(/\s+/g, ' ')}`);
};

try {
  if (!coldLog.available) throw new Error('Use Node with zlib.zstdDecompressSync to read the Host session logs');
  const locator = createLogLocator(run.dshHome);
  proxy = await H.startModelProxy();
  await H.makeProfile(run, {
    name: 'slate', base: 'web', packages: [H.packSlate(run.dir), `link:${H.HELPER_DIR}`],
    patch: H.profilePatch({ proxyPort: proxy.port }),
  });
  browser = await H.launchBrowser();
  server = await H.startWeb(run, { profile: 'slate', port: await H.freePort() });
  const api = await H.openPage(browser, server);

  for (const id of selected) {
    const { prompt, repo } = cases[id];
    let observed = {};
    try {
      const cwd = join(run.dir, id);
      await H.makeRepo(cwd, repo);
      const workspace = await api.createWorkspace(cwd);
      const sessionId = await api.newSession(workspace.workspaceId || workspace.id);
      observed = { sessionId, prompt };
      const start = proxy.records.length;
      await api.prompt(sessionId, prompt);
      const ended = await waitTurnEnd(api, sessionId);
      if (!ended) await api.cancel(sessionId);
      const events = await readSessionEvents(coldLog, locator, sessionId, ended);
      const runs = shellRuns(events);
      observed.shellCommands = runs.map(({ command, exitCode, toolError }) => ({ command: scrub(command), exitCode, toolError }));
      const snapshot = await api.snapshot();
      const row = snapshot.sessions.find((session) => session.id === sessionId);
      const detail = await api.slate('getSessionDetail', { sessionId });
      const requests = proxy.records.slice(start).filter((request) => request.tools?.length);
      const notices = noticeCount(requests);
      Object.assign(observed, { state: row?.state ?? null, line2: row?.line2 ?? null, evidence: detail.value?.evidence ?? null, requests: requests.length, notices });
      const missing = missingSteps(id, runs);
      if (!ended || missing.length) {
        record(id, 'NOT REACHED', [!ended && 'Host turn timed out', ...missing].filter(Boolean).join(', '), observed);
        continue;
      }
      if (!row || !detail.ok || !Array.isArray(observed.evidence)) throw new Error('Missing Slate snapshot row or getSessionDetail verification records');
      if (!requests.length) throw new Error('No model requests with tools were captured');
      observed.assertions = slateAssertions(id, observed);
      const failed = Object.keys(observed.assertions).filter((key) => !observed.assertions[key]);
      record(id, failed.length ? 'FAIL' : 'PASS', failed.length ? failed.join(', ') : 'Slate assertions passed', observed);
    } catch (error) {
      record(id, 'FAIL', scrub(error.message), { ...observed, executionError: true });
    }
  }
} catch (error) {
  report.error = scrub(error.message);
  for (const id of selected) if (!report.checks[id]) record(id, 'FAIL', report.error, { executionError: true });
} finally {
  const cleanup = await Promise.allSettled([browser?.close(), H.stopProc(server?.child), proxy?.close()]);
  report.cleanupErrors = cleanup.filter((result) => result.status === 'rejected').map((result) => scrub(result.reason));
  try {
    report.profileHashesAfter = H.hashRealProfiles();
    report.profilesUnchanged = JSON.stringify(report.profileHashesBefore) === JSON.stringify(report.profileHashesAfter);
  } catch (error) {
    report.cleanupErrors.push(scrub(error.message));
  }
  try {
    report.runDirRemoved = await H.removeRun(run);
    if (!report.runDirRemoved) report.runDir = run.dir;
  } catch (error) {
    report.cleanupErrors.push(scrub(error.message));
  }
  report.finishedAt = new Date().toISOString();
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Saved ${OUT} (profiles unchanged: ${report.profilesUnchanged}, runtime removed: ${report.runDirRemoved})`);
  if (!report.profilesUnchanged || report.cleanupErrors.length || (!report.runDirRemoved && process.env.KEEP_RUNTIME !== '1') || Object.values(report.checks).some((check) => check.status === 'FAIL')) {
    process.exitCode = 1;
  }
}
