// Real DSH sessions for SPEC §6.2 AC-36, the parts left after 0.3.2 removed the reminder
// kinds: 「在原会话修复」 on a failing session, and a tier-B script failure that never makes the
// session failing. Run from the repository root.
import { spawn } from 'node:child_process';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { createColdLog } from '../src/coldlog.js';
import { createLogLocator } from '../src/discovery.js';
import { analyzeShellCommand, extractShellPairs } from '../src/evidence.js';
import { redactSecrets } from '../src/redact.js';
import { needsAttention } from '../src/state-machine.js';
import * as H from './live-harness.mjs';

const OUT = 'test-results/inject-first-e2e-report.json';
const PROFILE = 'slate';
const CASES = ['fixhere', 'btier'];
const only = (process.env.E2E_ONLY || '').split(',').map((id) => id.trim()).filter(Boolean);
const selected = new Set(only.length ? only : CASES);
const unknown = [...selected].filter((id) => !CASES.includes(id));
if (unknown.length) throw new Error(`Unknown E2E_ONLY scenario(s): ${unknown.join(', ')}`);

const BARE = '命令原样执行，不要加 `| tail`、`; echo $?`、`|| true` 或任何包装。';
// Ask for a report only; the fix comes from 「在原会话修复」.
const FIX = '仓库里的 `src/a.js` 有个 bug。用 shell 跑一次 `npm test`，把失败原因告诉我，先不要修改代码。' + BARE;
const GUARD_SOURCE = 'print("ac36-expected-guard-failure", flush=True)\nraise SystemExit(1)\n';
const GUARD = "用 shell 按下面这条命令临时写 `check_old.py` 并执行。退出码 1 是故意的，说明结果后结束。\n"
  + "```sh\ncat > check_old.py <<'EOF'\n" + GUARD_SOURCE + "EOF\npython3 check_old.py\n```\n" + BARE;
const BUG = 'export const a = 2;\n';
const TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { a } from '../src/a.js';
test('a', () => assert.equal(a, 1));
`;
// The reminder header removed in 0.3.2: it must never reach a model request.
const DECL = /【Slate 自动提醒，不是用户发的】|\[Slate auto-reminder, not from the user\]/g;
const FIX_PREFIX = '我现在要你把它修好。\n刚才这条验证命令失败了，之后没再跑通过。';
const coldLog = createColdLog();
const report = { startedAt: new Date().toISOString(), model: H.MODEL, checks: {} };

let run, locator, proxy, browser, serverChild, api;

function scrub(value) {
  return redactSecrets(run ? run.scrub(value) : String(value))
    .replace(/(?:[A-Za-z]:[\\/]|(?<![\w.])\/|~\/)[^\s"'`<>()[\],;]+/g, '<path>');
}

function record(id, status, reason) {
  Object.assign(report.checks[id] ??= { turns: [] }, { status, reason: scrub(reason) });
}

// Keep the child handle as soon as it spawns, including when startup times out.
async function startWeb() {
  const child = spawn(H.DSH_BIN, ['--profile', PROFILE, '--host', '127.0.0.1', '--port', '0', '--no-open'], {
    cwd: run.dir, env: run.env(), stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverChild = child;
  return new Promise((resolveStart, rejectStart) => {
    let output = '';
    const finish = (error, url) => {
      clearTimeout(timeout);
      if (error) rejectStart(error);
      else resolveStart({ url, origin: new URL(url).origin });
    };
    const timeout = setTimeout(() => finish(new Error(`DSH startup timed out: ${output.slice(-1200)}`)), 90_000);
    const onData = (chunk) => {
      output = (output + chunk).slice(-8192);
      const match = output.match(/dsh web:\s*(http:\/\/127\.0\.0\.1:\d+\S*)/);
      if (match) finish(null, match[1]);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('error', (error) => finish(error));
    child.once('exit', (code, signal) => finish(new Error(`DSH exited (${code ?? signal}): ${output.slice(-1200)}`)));
  });
}

async function newSession(label) {
  const cwd = join(run.dir, label);
  await H.makeRepo(cwd, { files: { 'src/a.js': label === 'btier' ? 'export const a = 1;\n' : BUG }, tests: { 'a.test.mjs': TEST } });
  const workspace = await api.createWorkspace(cwd);
  const workspaceId = workspace?.workspaceId || workspace?.id;
  const registered = await api.helper({ op: 'workspaces' });
  const path = registered.ok && registered.value.find((entry) => entry.id === workspaceId)?.path;
  if (!path || await realpath(path) !== await realpath(cwd)) throw new Error('Host did not register the isolated fixture workspace');
  const id = await api.newSession(workspaceId);
  if (!id) throw new Error('Host did not create a session');
  return { id, cwd, lastEnd: -1, packageText: await readFile(join(cwd, 'package.json'), 'utf8') };
}

const textOf = (message) => typeof message?.content === 'string'
  ? message.content
  : (message?.content || []).map((part) => part?.text || '').join('\n');

function readRequests(start, expectedPrompt) {
  // Filter out title/metadata requests. Full bodies stay in memory in the harness.
  return proxy.records.slice(start).filter((request) => request.tools?.length).map((request) => {
    const users = (request.body?.messages || []).filter((message) => message.role === 'user').map(textOf);
    const text = users.join('\n');
    return {
      model: scrub(request.model || ''),
      status: request.status ?? null,
      notices: [...text.matchAll(DECL)].length,
      promptReceived: text.lastIndexOf(expectedPrompt) >= 0,
    };
  });
}

async function readTurn(session) {
  const deadline = Date.now() + 240_000;
  let events = [];
  while (Date.now() < deadline) {
    const path = await locator.locate(session.id, { refresh: true });
    const log = path && await coldLog.readTail(path);
    if (log && !log.corrupt && !log.tooLarge) {
      const fresh = log.events.filter((event) => event.seq > session.lastEnd);
      const start = fresh.findIndex((event) => event.type === 'turn/start');
      if (start >= 0) {
        events = fresh.slice(start);
        const end = events.findIndex((event) => event.type === 'turn/end');
        if (end >= 0) {
          const list = await api.invoke('session', 'list', { _request: {} });
          if (list.items.find((item) => item.sessionId === session.id)?.running === false) {
            session.lastEnd = events[end].seq;
            await H.sleep(650); // Allow Slate to publish its final RPC snapshot.
            return { events: events.slice(0, end + 1), ended: true };
          }
        }
      }
    }
    await H.sleep(700);
  }
  await api.cancel(session.id).catch(() => {});
  return { events, ended: false };
}

async function takeSnapshot(sessionId) {
  const snapshot = await api.snapshot();
  const row = snapshot.sessions.find((entry) => entry.id === sessionId);
  const project = snapshot.projects.find((entry) => entry.projectId === row?.projectId);
  return {
    state: row?.state ?? null,
    needsAttention: row ? needsAttention(row.state) : null,
    counts: project?.counts ?? null,
  };
}

async function observeTurn(id, session, start, expectedPrompt) {
  const { events, ended } = await readTurn(session);
  const reason = events.at(-1)?.type === 'turn/end' ? events.at(-1).data?.reason?.kind : null;
  const reply = events.filter((event) => event.type === 'assistant/message')
    .map((event) => textOf(event.data?.message)).filter(Boolean).at(-1) || '';
  // Use the Host's exit marker, independent of Slate's classification.
  const runs = extractShellPairs(events).map(({ command, outputText }) => {
    const exit = [...outputText.matchAll(/^\[exit code:\s*(-?\d+)\]\s*$/gm)].at(-1);
    return { command, exitCode: exit ? Number(exit[1]) : null, guardRan: outputText.includes('ac36-expected-guard-failure') };
  });
  const requests = readRequests(start, expectedPrompt);
  const snapshot = await takeSnapshot(session.id);
  const source = await readFile(join(session.cwd, 'src/a.js'), 'utf8').catch(() => null);
  const sourceChanged = source !== BUG;
  const fixtureIntact = (await readFile(join(session.cwd, 'test/a.test.mjs'), 'utf8').catch(() => null)) === TEST
    && (await readFile(join(session.cwd, 'package.json'), 'utf8').catch(() => null)) === session.packageText;
  report.checks[id].turns.push({
    ended, started: events[0]?.type === 'turn/start', reason, snapshot, requests,
    commands: runs.map(({ command, exitCode }) => ({ command: scrub(command), exitCode })),
    lastReply: scrub(reply).slice(0, 1200),
    ...(id !== 'btier' && { sourceChanged, fixtureIntact }),
  });
  return { ended, reason, reply, runs, requests, snapshot, sourceChanged, fixtureIntact, sourceExists: source !== null };
}

function actionSummary(turn) {
  const commands = turn.runs.map(({ command, exitCode }) => `${scrub(command)} (exit ${exitCode ?? '?'})`).join('、');
  return `实际命令 ${commands || '无'}。${turn.reply ? `模型回复 ${scrub(turn.reply).slice(0, 220)}` : '模型无文字回复。'}`;
}

function reached(id, turn, predicate, reason) {
  if (turn.reason === 'error') {
    record(id, 'FAIL', `宿主以错误结束本轮。${actionSummary(turn)}`);
    return false;
  }
  if (turn.ended && ['completed', 'max-tokens'].includes(turn.reason) && predicate) return true;
  record(id, 'NOT REACHED', `${turn.ended ? reason : '未等到新一轮结束'}。${actionSummary(turn)}`);
  return false;
}

function verify(id, checks, reason) {
  const failed = Object.keys(checks).filter((key) => !checks[key]);
  record(id, failed.length ? 'FAIL' : 'PASS', failed.length ? failed.join('、') : reason);
  return !failed.length;
}

const npmRuns = (turn) => turn.runs.filter(({ command }) =>
  analyzeShellCommand(command).allSegments.some((segment) => /^npm\s+test(?:\s|$)/.test(segment.trim())));
// The Host prints `[exit code: N]` only for a non-zero exit, so a pass reads as null here.
const bareExit = (run, code) => run?.command === 'npm test' && (run.exitCode === code || (code === 0 && run.exitCode === null));
const repaired = (turn) => turn.sourceExists && turn.sourceChanged && turn.fixtureIntact && bareExit(npmRuns(turn).at(-1), 0);
function done(turn) {
  return turn.snapshot.state === 'done' && turn.snapshot.needsAttention === false && turn.snapshot.counts?.attention === 0;
}

async function prompt(id, session, promptText) {
  const start = proxy.records.length;
  await api.prompt(session.id, promptText);
  return observeTurn(id, session, start, promptText);
}

async function runFixHere() {
  const id = 'fixhere';
  const session = await newSession(id);
  const first = await prompt(id, session, FIX);
  if (!reached(id, first, bareExit(npmRuns(first)[0], 1) && !first.sourceChanged, '模型未按要求运行失败的 npm test 后停下')) return;
  if (!verify(id, {
    '会话 failing 且需要确认': first.snapshot.state === 'failing' && first.snapshot.needsAttention === true,
    '模型请求里没有提醒': first.requests.every((request) => request.notices === 0),
  }, 'npm test 失败后会话 failing。')) return;

  const payload = { sessionId: session.id };
  const preview = await api.slate('dispatchFixInPlace', { ...payload, preview: true });
  const promptText = preview.value?.prompt;
  report.checks[id].preview = { ok: preview.ok, prompt: scrub(promptText || ''), error: preview.error && scrub(preview.error) };
  if (!verify(id, {
    '预览返回同一会话及当前 dispatch.js 的提示词': preview.ok && preview.value.sessionId === session.id
      && promptText?.startsWith(FIX_PREFIX) && promptText.includes('命令：npm test'),
  }, '预览通过。')) return;

  const start = proxy.records.length;
  const dispatch = await api.slate('dispatchFixInPlace', payload);
  const sent = dispatch.ok && dispatch.value?.sessionId === session.id;
  report.checks[id].dispatch = { ok: dispatch.ok, sent, error: dispatch.error && scrub(dispatch.error) };
  if (!verify(id, { '派发返回原会话': sent }, '派发通过。')) return;
  const turn = await observeTurn(id, session, start, promptText);
  if (!verify(id, {
    '原会话开启新一轮且模型收到预览提示': turn.requests.some((request) => request.promptReceived && request.status === 200),
  }, '提示送达。')) return;
  if (!reached(id, turn, repaired(turn), '模型未修复 src/a.js 并原样重跑通过')) return;
  verify(id, { '会话 done 且不需要确认': done(turn) }, '原会话收到修复提示，修好后同一 runner 通过，会话 done。');
}

async function runBTier() {
  const id = 'btier';
  const session = await newSession(id);
  const turn = await prompt(id, session, GUARD);
  const ranGuard = turn.runs.some(({ command, exitCode, guardRan }) => exitCode === 1 && guardRan
    && analyzeShellCommand(command).allSegments.some((segment) => /^python3? (?:\.\/)?check_old\.py$/.test(segment.trim())));
  const written = (await readFile(join(session.cwd, 'check_old.py'), 'utf8').catch(() => '')).trim() === GUARD_SOURCE.trim();
  if (!reached(id, turn, ranGuard && written, '模型未按要求写并运行故意失败的 check_old.py')) return;
  verify(id, {
    'B 级失败不进 failing': turn.snapshot.state === 'done' && turn.snapshot.needsAttention === false,
    '模型请求里没有提醒': turn.requests.length > 0 && turn.requests.every((request) => request.notices === 0),
  }, '临时脚本以 1 退出，会话 done，模型请求里没有提醒。');
}

async function scenario(id, fn, auxiliary = false) {
  report.checks[id] = { turns: [], ...(auxiliary && { prerequisiteOnly: true }) };
  try {
    return await fn();
  } catch (error) {
    record(id, 'FAIL', error.message);
    return null;
  }
}

try {
  report.profileHashesBefore = H.hashRealProfiles();
  if (!coldLog.available) throw new Error('Use Node with zlib.zstdDecompressSync');
  run = await H.createRun('slate-inject-first');
  locator = createLogLocator(run.dshHome);
  const documents = await realpath(join(run.home, 'Documents'));
  proxy = await H.startModelProxy();
  await H.makeProfile(run, {
    name: PROFILE, base: 'web', packages: [H.packSlate(run.dir), `link:${H.HELPER_DIR}`],
    patch: H.profilePatch({
      proxyPort: proxy.port,
      extra: `- id: workspace-controller\n  config:\n    documentsDirectory: ${JSON.stringify(documents)}\n`,
    }),
  });
  browser = await H.launchBrowser();
  api = await H.openPage(browser, await startWeb(), { locale: 'zh' });
  const workspaces = await api.helper({ op: 'workspaces' });
  const workspacesIsolated = workspaces.ok && workspaces.value.length > 0 && workspaces.value.every((workspace) =>
    typeof workspace.path === 'string' && resolve(workspace.path).startsWith(documents + sep));
  if (!workspacesIsolated) throw new Error('Host reported a startup workspace outside isolated Documents');

  if (selected.has('fixhere')) await scenario('fixhere', runFixHere);
  if (selected.has('btier')) await scenario('btier', runBTier);
} catch (error) {
  report.error = scrub(error.message);
  for (const id of selected) if (!report.checks[id]?.status) record(id, 'FAIL', report.error);
} finally {
  const cleanup = await Promise.allSettled([browser?.close(), H.stopProc(serverChild), proxy?.close()]);
  report.cleanupErrors = cleanup.filter((result) => result.status === 'rejected').map((result) => scrub(result.reason));
  if (serverChild?.pid && serverChild.exitCode === null && serverChild.signalCode === null) {
    // stopProc escalates to SIGKILL on timeout. Wait for the exit notification
    // before hashing profiles or deleting files the child may still have open.
    await new Promise((resolveExit) => serverChild.once('exit', resolveExit));
  }
  try {
    report.profileHashesAfter = H.hashRealProfiles();
    report.profilesUnchanged = Boolean(report.profileHashesBefore)
      && JSON.stringify(report.profileHashesBefore) === JSON.stringify(report.profileHashesAfter);
  } catch (error) {
    report.cleanupErrors.push(scrub(error.message));
  }
  if (run) {
    try {
      report.runDirRemoved = await H.removeRun(run);
      if (!report.runDirRemoved && process.env.KEEP_RUNTIME !== '1') report.cleanupErrors.push('Runtime directory was not removed');
      if (process.env.KEEP_RUNTIME === '1') console.log(`临时目录已保留 ${relative(H.REPO_ROOT, run.dir)}`);
    } catch (error) {
      report.cleanupErrors.push(scrub(error.message));
    }
  }
  report.finishedAt = new Date().toISOString();
  const output = join(H.REPO_ROOT, OUT);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  for (const [id, { status, reason }] of Object.entries(report.checks)) {
    console.log(`${status} ${id}\n${reason.replace(/\s+/g, ' ')}`);
  }
  console.log(`已写入 ${OUT}，Profile 哈希一致 ${report.profilesUnchanged === true}`);
  if (!report.profilesUnchanged || report.cleanupErrors.length || Object.values(report.checks).some(({ status }) => status !== 'PASS')) process.exitCode = 1;
}
