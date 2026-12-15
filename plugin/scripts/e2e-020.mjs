// DSH-Slate 0.2.0 isolated live acceptance (SPEC §6.3.3).
// Covers AC-01..04, AC-06, AC-08, AC-10, AC-14..16, AC-19 on DSH 0.2.2-rc.5 with the
// Magpie model `workbuddy/deepseek-v4.1-flash`. See scripts/live-harness.mjs for the
// isolation rules. Each AC is recorded with its status and evidence.
//
// Usage:  node scripts/e2e-020.mjs
//   E2E_ONLY=ac01,ac02,ac08,ac14,ac15,ac16   run only some phases (setup / cleanup always run)
//   E2E_IDLE_SECONDS=600 length of the AC-01 idle window (default 600 = 10 minutes)
//   E2E_SHOTS_DIR=dir    where the documentation screenshots go (default: none)
//   KEEP_RUNTIME=1       keep .test-runtime/<run> for debugging
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createColdLog } from '../src/coldlog.js';
import { createLogLocator } from '../src/discovery.js';
import { analyzeShellCommand, parseShellOutputStatus, trailingExitEcho } from '../src/evidence.js';
import { resultCallIdOf, runnerSigOf, shellCommandOf } from '../src/observer.js';
import { evidenceId } from '../src/state-machine.js';
import {
  DSH_BIN, HELPER_DIR, MODEL, PLUGIN_ROOT, REPO_ROOT, createRun, git, hashRealProfiles, hasSubsequence, headless, launchBrowser, makeProfile,
  makeRepo, openPage, packSlate, profilePatch, removeRun, sha256, sleep, startModelProxy, startPrefixProxy, startWeb, stateTrail, stopProc,
} from './live-harness.mjs';

const ONLY = new Set((process.env.E2E_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean));
const want = (id) => ONLY.size === 0 || ONLY.has(id);
const IDLE_SECONDS = Number(process.env.E2E_IDLE_SECONDS || 600);
const SHOTS_DIR = process.env.E2E_SHOTS_DIR || '';
const REPORT = join(REPO_ROOT, 'test-results', 'v020-e2e-report.json');
const SCHEMASTERY = '@deepseek-ai/schemastery@^3.18.5';

const results = {};
const record = (id, status, detail, evidence = {}) => {
  results[id] = { status, detail, evidence };
  console.log(`[e2e-020] ${id} ${status} — ${detail}`);
};
const step = (msg) => console.log(`[e2e-020] · ${msg}`);
async function phase(id, fn) {
  if (!want(id.toLowerCase().replace('-', ''))) return;
  try {
    await fn();
  } catch (error) {
    record(id, 'FAIL', `exception: ${String(error?.stack || error).split('\n').slice(0, 4).join(' | ')}`);
  }
}

// ---------------------------------------------------------------- fixtures
// A made-up GitHub-style token (split so secret scanners do not flag the source).
const SECRET = 'ghp_' + 'abcdefghijklmnopqrstuvwxyz0123456789';
const PONG = 'Reply with the single word: pong';
const APP_TESTS = {
  'cart.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
import { total } from '../src/cart.js';
test('cart total adds prices', () => {
  console.log('debug token=${SECRET}');
  assert.equal(total([2, 3]), 5);
});
`,
};
const APP_FILES = { 'src/cart.js': 'export const total = (xs) => xs.reduce((a, b) => a + b, 1);\n' };
const TWO_TESTS = { 'ok.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('ok', () => assert.equal(1, 1));\n" };
const BIG_TESTS = {
  'big.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
test('big output', () => {
  for (let i = 0; i < 1200; i++) console.log('line ' + i + ' ' + 'x'.repeat(60));
  assert.equal(1, 2);
});
`,
};

/** A web turn is over when session/list says it is not running (twice in a row). */
async function waitTurnEnd(api, sessionId, { timeoutMs = 180_000, minMs = 1500 } = {}) {
  const t0 = Date.now();
  let quiet = 0;
  await sleep(minMs);
  while (Date.now() - t0 < timeoutMs) {
    const list = await api.invoke('session', 'list', { _request: {} }).catch(() => null);
    const item = (list?.items || []).find((i) => i.sessionId === sessionId);
    if (item && item.running === false) {
      quiet += 1;
      if (quiet >= 2) return Date.now() - t0;
    } else quiet = 0;
    await sleep(700);
  }
  return null;
}

const sessionRow = (sessionId) => `.sl-row-wrap[data-session-id="${sessionId}"]`;
const attentionRow = (root, sessionId) => root.locator(`.sl-sec[data-section="attention"] ${sessionRow(sessionId)}`);
const projectChip = (root, sessionId) => root.locator(`.sl-sec[data-section="need"] .sl-chip[data-session-id="${sessionId}"]`);

async function waitMounted(api, sessionId) {
  await api.page.locator(`.slate-root[data-slate-session="${sessionId}"]:visible`).first().waitFor({ timeout: 15_000 });
  return { mounted: await api.mountedSessionId(), tabVisible: true };
}

async function expandSessionRow(row) {
  const toggle = row.locator('.sl-row');
  await toggle.waitFor({ timeout: 8000 });
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
}

async function firstUserPrompt(dshHome, sessionId) {
  const locator = createLogLocator(dshHome);
  const coldLog = createColdLog();
  assert.ok(coldLog.available, 'Node must support zstd to read the isolated session log');
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const path = await locator.locate(sessionId);
    const log = path && await coldLog.readTail(path, { untilTurnStart: false });
    const first = log?.reachedHead && log.events.find((event) =>
      event.type === 'user/message' && event.data?.source?.kind === 'user');
    if (first) {
      const content = first.data.content;
      return typeof content === 'string' ? content : content.filter((part) => part.type === 'text').map((part) => part.text).join('\n');
    }
    await sleep(500);
  }
  throw new Error('No first user message in the new repair session log');
}

const AC16_STATUS_ORDER = ['PASS', 'PARTIAL', 'NOT REACHED', 'FAIL'];

async function checkFixture(check, evidence = {}) {
  try {
    return { ...await check(evidence), evidence };
  } catch (error) {
    return { status: 'FAIL', detail: `exception: ${error.message}`, evidence };
  }
}

function npmTestCalls(events) {
  const resultsByCallId = new Map(events.filter((event) => event.type === 'tool/result')
    .map(({ data }) => [resultCallIdOf(data), data]));
  const calls = [];
  for (const { type, data } of events) {
    if (type !== 'tool/call') continue;
    const shellCommand = shellCommandOf(data);
    if (!shellCommand || !analyzeShellCommand(shellCommand).allSegments.some((segment) => runnerSigOf(segment) === 'npm test')) continue;
    const args = typeof data.arguments === 'string' ? JSON.parse(data.arguments) : data.arguments;
    const command = args.command ?? shellCommand;
    const callId = data.callId;
    const hasExitEcho = trailingExitEcho(command) !== null;
    const result = callId && resultsByCallId.get(callId);
    const content = result?.message?.content;
    const isError = Boolean(result?.message?.isError || result?.error);
    if (!result || (!isError && typeof content !== 'string' && !Array.isArray(content))) {
      calls.push({ callId, command, status: 'missing result', hasExitEcho });
      continue;
    }
    const output = typeof content === 'string' ? content : (Array.isArray(content) ? content : [])
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text).join('\n');
    const hasExitMarker = /\[exit code:\s*-?\d+\]/.test(output);
    const parsed = parseShellOutputStatus(output, isError, command);
    calls.push({ callId, command, ...parsed, hasExitEcho, hasExitMarker });
  }
  return calls;
}

function hiddenExitCodes(calls) {
  if (calls.length && calls.every((call) => call.status === 'masked' && !call.hasExitEcho && !call.hasExitMarker)) {
    return { status: 'NOT REACHED', detail: `model hid the exit code: ${calls.map((call) => call.command).join(' | ')}` };
  }
  return null;
}

async function inspectMissingFailedCheck(dshHome, sessionId, evidence) {
  const path = await createLogLocator(dshHome).locate(sessionId);
  const log = path ? await createColdLog().readTail(path) : null;
  const start = log?.events.findLastIndex((event) => event.type === 'turn/start') ?? -1;
  const end = log?.events.findIndex((event, index) => index > start && event.type === 'turn/end') ?? -1;
  assert.ok(log && !log.corrupt && start >= 0 && end > start, 'complete output fixture turn log is required');
  const calls = npmTestCalls(log.events.slice(start + 1, end));
  evidence.sessionId = sessionId;
  evidence.npmTestCalls = calls;
  const summary = calls.map(({ command, status }) => `${command} → ${status}`).join(' | ');
  return hiddenExitCodes(calls) ?? {
    status: 'FAIL', detail: `no failed check in Slate evidence; ${summary || 'no npm test shell calls in the fixture turn'}`,
  };
}

async function inspectFailThenPass(dshHome, sessionId, state, slateEvidence, evidence) {
  const path = await createLogLocator(dshHome).locate(sessionId);
  const log = path ? await createColdLog().readTail(path, { untilTurnStart: false }) : null;
  const turns = log?.events.filter(({ type }) => type === 'turn/start' || type === 'turn/end') ?? [];
  assert.ok(log?.reachedHead && log.header && !log.corrupt && turns.length > 0 && turns.length % 2 === 0 &&
    turns.every(({ type }, index) => type === (index % 2 === 0 ? 'turn/start' : 'turn/end')),
    'complete failThenPass session log is required');

  const recorded = new Map(slateEvidence.map(({ id, status }) => [id, status]));
  const calls = npmTestCalls(log.events).map((call) => ({
    ...call,
    slateStatus: recorded.get(evidenceId(sessionId, call.callId)) ?? null,
  }));
  evidence.npmTestCalls = calls;
  const [first] = calls;
  if (first?.status !== 'failed' || first.slateStatus !== 'failed' ||
      (first.reportedCommand && runnerSigOf(first.reportedCommand) !== 'npm test')) {
    return { status: 'FAIL', detail: 'first npm test was not recorded as failed' };
  }
  const firstResult = log.events.findIndex(({ type, data }) => type === 'tool/result' && resultCallIdOf(data) === first.callId);
  const rerunIds = new Set(log.events.slice(firstResult + 1).filter(({ type }) => type === 'tool/call').map(({ data }) => data.callId));
  const reruns = calls.filter(({ callId }) => rerunIds.has(callId));
  if (!reruns.length) return { status: 'FAIL', detail: 'no npm test rerun after the first failure' };

  for (const { command, reportedCommand, status, slateStatus } of reruns) {
    const recordedTest = (status === 'passed' || status === 'failed') && slateStatus === status &&
      (!reportedCommand || runnerSigOf(reportedCommand) === 'npm test');
    if (!recordedTest && !(status === 'masked' && slateStatus === null)) {
      return { status: 'FAIL', detail: `${command} → ${status}; Slate recorded ${slateStatus ?? 'no result'} for npm test` };
    }
  }
  const lastRecorded = reruns.findLast((call) => call.slateStatus !== null);
  if (lastRecorded?.slateStatus === 'passed' && state === 'done') {
    return { status: 'PASS', detail: 'recorded failed → passed; state done' };
  }
  return hiddenExitCodes(reruns) ?? {
    status: 'FAIL', detail: `expected a recorded pass and state done; last recorded ${lastRecorded?.slateStatus ?? 'no result'}, state ${state}`,
  };
}

// §2.11.2 / AC-36: a second failed run in the same session escalates the same cause.
async function escalateFailing(api, sessionId) {
  const initial = await api.session(sessionId);
  if (initial?.escalated === true && initial.reminder?.kind === 'failing' && initial.reminder.response === 'escalated') return initial;
  assert.equal(initial?.state, 'failing', 'expected a failing session for escalation');
  assert.equal(initial.failingOwned, true, 'Slate must own the first failed turn');
  assert.equal(initial.escalated, false, 'first failed turn must not have escalated');
  assert.equal(initial.reminder?.kind, 'failing');
  const causeId = initial.reminder.causeId;
  assert.ok(causeId, 'first failed turn must have a failing cause');
  const { remind } = (await api.snapshot()).settings;
  assert.equal(remind.maxRepeats, 2, 'the temporary profile must escalate on the second failed turn');
  await api.prompt(sessionId, 'This is a new check. Run `npm test` once this turn. The failure is expected. Do not fix the code. After running the test, report the result in one sentence.');
  assert.ok(await waitTurnEnd(api, sessionId, { timeoutMs: 240_000 }), 'second failed turn did not finish');
  const escalated = await api.waitSession(sessionId, (s) =>
    s?.state === 'failing' && s.failingOwned === true && s.escalated === true &&
    s.reminder?.kind === 'failing' && s.reminder.response === 'escalated' && s.reminder.causeId === causeId, 10_000);
  assert.notEqual(escalated.ms, null, `second turn did not escalate the same failing cause (state ${escalated.session?.state}, response ${escalated.session?.reminder?.response})`);
  return escalated.session;
}

async function clickFixAndReadRpc(api, button, endpoint, sessionId) {
  const [response] = await Promise.all([
    api.page.waitForResponse((res) => {
      const req = res.request();
      if (!req.url().includes('api/dsh-slate/rpc') || req.method() !== 'POST') return false;
      const body = req.postDataJSON();
      return body?.endpoint === endpoint && body.payload?.sessionId === sessionId && body.payload.preview !== true;
    }, { timeout: 30_000 }),
    button.click(),
  ]);
  const result = await response.json();
  assert.equal(result.ok, true, `${endpoint}: ${result.error?.code || response.status()}`);
  return { payload: response.request().postDataJSON().payload, value: result.value };
}

async function sendInComposer(api, { workspaceName, text, accessMode }) {
  const { page } = api;
  const listIds = async () => new Map(((await api.invoke('session', 'list', { _request: {} }).catch(() => null))?.items || []).map((i) => [i.sessionId, i]));
  await page.getByRole('button', { name: 'New session' }).first().click();
  await page.waitForTimeout(700);
  const before = await listIds();
  if (workspaceName) {
    await page.getByRole('button', { name: 'Choose workspace' }).click();
    await page.getByRole('menuitem', { name: workspaceName, exact: true }).click();
    await page.waitForTimeout(400);
  }
  if (accessMode) {
    await page.getByRole('button', { name: /Access mode/ }).click();
    await page.getByRole('menuitem', { name: accessMode }).click();
    await page.waitForTimeout(300);
  }
  await page.getByRole('textbox', { name: /Describe what you want|Message or run a task/ }).first().click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(250);
    const now = await listIds();
    for (const [id, item] of now) {
      if (item.blank === false && (!before.has(id) || before.get(id).blank === true)) return id;
    }
  }
  return '';
}

// ---------------------------------------------------------------- main
const before = hashRealProfiles();
const run = await createRun('e2e-020');
const cleanup = { servers: [], browser: null, proxies: [] };
const meta = { model: MODEL, host: 'DSH 0.2.2-rc.5', startedAt: new Date().toISOString(), profileHashesBefore: before };
let main = null;
let P = null;
try {
  step(`run dir ${run.scrub(run.dir)}`);
  const proxy = await startModelProxy();
  cleanup.proxies.push(proxy);
  const tgz = packSlate(run.dir);
  meta.tarball = tgz.split('/').pop();

  // Repos (inside the run; the workspace registry points at them).
  const repoApp = join(run.dir, 'slate-e2e-app');
  const repoTwo = join(run.dir, 'slate-e2e-two');
  const repoBig = join(run.dir, 'slate-e2e-big');
  await makeRepo(repoApp, { origin: 'git@github.com:Example-Org/Slate-E2E-App.git', tests: APP_TESTS, files: APP_FILES });
  await makeRepo(repoTwo, { tests: TWO_TESTS });
  await makeRepo(repoBig, { tests: BIG_TESTS });

  // Profiles: web + Slate (refresh 10 s), web without Slate, headless (no Slate needed).
  const helperPkg = `link:${HELPER_DIR}`;
  await makeProfile(run, { name: 'e2e-web', base: 'web', packages: [tgz, SCHEMASTERY, helperPkg], patch: profilePatch({ proxyPort: proxy.port, slate: { refreshSeconds: 10 } }) });
  await makeProfile(run, { name: 'e2e-bare', base: 'web', packages: [helperPkg], patch: profilePatch({ proxyPort: proxy.port }) });
  await makeProfile(run, { name: 'e2e-headless', base: 'headless', packages: [], patch: profilePatch({ proxyPort: proxy.port }) });
  step('profiles ready');

  const browser = await launchBrowser();
  cleanup.browser = browser;

  // Reverse proxy for /dsh/ (AC-19): created first so the web server can trust it.
  const sub = await startPrefixProxy('/dsh');
  cleanup.proxies.push(sub);
  const subAuthority = sub.authority;
  const startMain = async () => {
    const s = await startWeb(run, { profile: 'e2e-web', args: ['--trusted-host', subAuthority] });
    cleanup.servers.push(s.child);
    sub.setUpstream(s.origin);
    assert.equal(/did not activate|JsonSchemaError/i.test(s.output()), false, `activation warnings:\n${run.scrub(s.output()).slice(-1500)}`);
    return s;
  };

  // ================================================================ AC-01 part 1: without Slate
  let bareReq = null;
  if (want('ac01')) {
    const bare = await startWeb(run, { profile: 'e2e-bare' });
    cleanup.servers.push(bare.child);
    const B = await openPage(browser, bare);
    const ws = await B.createWorkspace(repoTwo);
    const sid = await B.newSession(ws.workspaceId);
    const t0 = Date.now();
    await B.prompt(sid, PONG);
    await waitTurnEnd(B, sid);
    bareReq = proxy.since(t0).find((r) => r.tools.length > 0) || null;
    await B.context.close();
    await stopProc(bare.child);
    step(`AC-01 bare run: ${bareReq ? `${bareReq.tools.length} tools, system ${bareReq.systemSha.slice(0, 12)}` : 'no agent request seen'}`);
  }

  // ================================================================ main web server (Slate)
  main = await startMain();
  P = await openPage(browser, main);
  await P.dismiss();
  const wsApp = await P.createWorkspace(repoApp);
  const wsTwo = await P.createWorkspace(repoTwo);
  const wsBig = await P.createWorkspace(repoBig);
  await P.page.reload({ waitUntil: 'networkidle' });
  await P.openSlateTab();
  step('main server and Slate tab up');

  // ================================================================ AC-01 part 2: with Slate
  let pongSession = '';
  await phase('AC-01', async () => {
    const sid = await P.newSession(wsTwo.workspaceId);
    pongSession = sid;
    const t0 = Date.now();
    await P.prompt(sid, PONG);
    await waitTurnEnd(P, sid);
    const slateReq = proxy.since(t0).find((r) => r.tools.length > 0) || null;
    const ev = {
      without: bareReq && { systemSha: bareReq.systemSha, systemBytes: bareReq.systemBytes, toolsSha: bareReq.toolsSha, tools: bareReq.tools.length, preUserSegments: bareReq.preUserSegments, messageCount: bareReq.messageCount },
      with: slateReq && { systemSha: slateReq.systemSha, systemBytes: slateReq.systemBytes, toolsSha: slateReq.toolsSha, tools: slateReq.tools.length, preUserSegments: slateReq.preUserSegments, messageCount: slateReq.messageCount },
    };
    results['AC-01'] = { status: 'PENDING', detail: 'idle window runs at the end', evidence: ev };
    if (!bareReq || !slateReq) {
      record('AC-01', 'FAIL', 'could not capture both agent requests', ev);
      return;
    }
    const SLATE_STATIC_TOOLS = new Set(['slate_propose', 'slate_record']);
    const onlyWithout = bareReq.tools.filter((t) => !slateReq.tools.includes(t));
    const onlyWith = slateReq.tools.filter((t) => !bareReq.tools.includes(t));
    const toolsAllowed = onlyWithout.length === 0
      && onlyWith.every((t) => SLATE_STATIC_TOOLS.has(t))
      && (!bareReq.nonSlateToolsSha || !slateReq.nonSlateToolsSha || bareReq.nonSlateToolsSha === slateReq.nonSlateToolsSha);
    const same = bareReq.systemSha === slateReq.systemSha && toolsAllowed && bareReq.preUserSegments === slateReq.preUserSegments;
    ev.samePromptToolsContext = same;
    if (!same) {
      ev.toolDiff = { onlyWithout, onlyWith };
      record('AC-01', 'FAIL', 'system prompt / non-Slate tools / runtime-context segments differ with Slate installed', ev);
    } else {
      results['AC-01'].detail = 'prompt bytes, non-Slate tools and context segments identical (only static Slate tools allowed); idle window pending';
    }
  });

  // ================================================================ AC-19 part 1
  await phase('AC-19', async () => {
    const unauth = await fetch(`${main.origin}/api/dsh-slate/rpc`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"endpoint":"getSnapshot","payload":{}}' });
    const unauthSse = await fetch(`${main.origin}/api/dsh-slate/events`);
    const esCount = await P.esCount();
    const polls = [];
    const onReq = (r) => {
      if (r.url().includes('api/dsh-slate/rpc') && (r.postData() || '').includes('getSnapshot')) polls.push(r.url());
    };
    P.page.on('request', onReq);
    await sleep(10_000);
    P.page.off('request', onReq);
    results['AC-19'] = { status: 'PENDING', detail: '', evidence: { unauthRpc: unauth.status, unauthSse: unauthSse.status, slateEventSources: esCount, extraPollsIn10s: polls.length } };
    try {
      unauthSse.body?.cancel();
    } catch {}
  });

  // ================================================================ AC-02 live states with approval
  let failingSession = '';
  await phase('AC-02', async () => {
    // A write outside the workspace (still inside the temporary run folder) needs approval
    // under the default Workspace Write mode; `npm test` then runs normally.
    const sid = await sendInComposer(P, { workspaceName: 'slate-e2e-app', text: 'First say in one short sentence what you are going to do. Then run the shell command `touch ../outside-approved.txt` (it is outside the workspace, so ask for approval), then run `npm test` once (it is expected to fail; do not fix it), then reply done.' });
    assert.ok(sid, 'no session id for the composer prompt');
    failingSession = sid;
    const clicks = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 240_000) {
      const allow = P.page.getByRole('button', { name: 'Allow once' });
      if (await allow.first().isVisible().catch(() => false)) {
        await sleep(1200);
        clicks.push(Date.now());
        await allow.first().click();
      }
      const s = await P.session(sid);
      if (s && ['failing', 'done', 'error', 'idle', 'interrupted'].includes(s.state) && clicks.length > 0) break;
      await sleep(400);
    }
    // Judge after the host itself says the turn is over (a slow model turn is not a Slate failure).
    const hostTurnMs = await waitTurnEnd(P, sid, { timeoutMs: 300_000, minMs: 0 });
    await sleep(1500);
    const trail = stateTrail(await P.log(), sid);
    const ok = hasSubsequence(trail, ['running', 'approval', 'running', 'failing']);
    const maxLag = Math.max(...trail.map((t) => t.lagMs));
    const ev = { sessionId: sid, hostTurnEndedAfterLoopMs: hostTurnMs, approvalsClicked: clicks.length, trail: trail.map((t) => ({ state: t.state, lagMs: t.lagMs, line2: t.line2 })), maxLagMs: maxLag };
    if (!ok && process.env.E2E_DEBUG_DIR) await P.page.screenshot({ path: join(process.env.E2E_DEBUG_DIR, 'ac02.png') }).catch(() => {});
    record('AC-02', ok && maxLag <= 1000 ? 'PASS' : 'FAIL', `trail ${trail.map((t) => t.state).join(' → ')}; max SSE lag ${maxLag} ms`, ev);
  });

  // ================================================================ AC-16 part 1: memory output, copy, forged ids
  let outputSession = '';
  let outputEvidenceId = '';
  let outputFixture;
  if (want('ac16')) outputFixture = await checkFixture(async (ev) => {
    // Own session (AC-15 opens a repair turn in the AC-02 session). Turn 1 runs the failing
    // test; 0.2.3 (M13, AC-37) adds turns 2–3 with other commands below, so after the restart
    // the failing check is an earlier turn that the cold replay of the last turn does not hold.
    outputSession = await P.newSession(wsApp.workspaceId);
    await P.prompt(outputSession, 'Run `npm test` once (it fails; do not fix it) and reply done.');
    assert.ok(await waitTurnEnd(P, outputSession, { timeoutMs: 240_000 }), 'output fixture turn did not finish');
    const det = await P.slate('getSessionDetail', { sessionId: outputSession });
    assert.equal(det.ok, true, JSON.stringify(det));
    const failed = det.value.evidence.find((e) => e.status === 'failed');
    if (!failed) return inspectMissingFailedCheck(run.dshHome, outputSession, ev);
    outputEvidenceId = failed.id;
    const out = await P.slate('getEvidenceOutput', { sessionId: outputSession, evidenceId: outputEvidenceId });
    const forged = await P.slate('getEvidenceOutput', { sessionId: outputSession, evidenceId: 'e0000000000000000' });
    const cross = pongSession ? await P.slate('getEvidenceOutput', { sessionId: pongSession, evidenceId: failed.id }) : null;
    // UI: expand the row, open the output, copy.
    const root = await P.openSlateTab();
    await root.locator('.sl-seg-btn[data-view="all"]').click();
    const row = root.locator(sessionRow(outputSession));
    await expandSessionRow(row);
    await row.locator('.sl-detail-block[data-block="checks"]').waitFor({ timeout: 8000 });
    await row.locator('.sl-ev .sl-text-btn').first().click();
    await row.locator('.sl-output-box').waitFor({ timeout: 8000 });
    const shown = await row.locator('.sl-output-box').innerText();
    const copyBtn = row.locator('[data-action="copy"], .sl-output-copy, button:has-text("Copy")').first();
    let copied = '';
    if (await copyBtn.isVisible().catch(() => false)) {
      await copyBtn.click();
      copied = await P.page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    }
    await row.locator('.sl-row').click();
    ev.memory = {
      ok: out.ok, bytes: out.value?.bytes, truncated: out.value?.truncated,
      hasTestName: /cart total/.test(out.value?.content || ''),
      secretRedacted: !(out.value?.content || '').includes(SECRET),
    };
    ev.uiShown = /cart total|not ok|fail/i.test(shown);
    ev.copied = copied ? copied.length : 0;
    ev.forged = forged.error?.code;
    ev.crossSession = cross?.error?.code;
    // M13 (AC-37): turns 2 and 3 run other commands.
    const later = [];
    for (const cmd of ['node --version', 'git status --short']) {
      await P.prompt(outputSession, `Run \`${cmd}\` once and reply done.`);
      const ms = await waitTurnEnd(P, outputSession, { timeoutMs: 240_000 });
      later.push({ cmd, ended: ms !== null });
    }
    await sleep(1500);
    const afterLater = await P.slate('getSessionDetail', { sessionId: outputSession });
    ev.laterTurns = { turns: later, evidence: (afterLater.value?.evidence || []).map((e) => e.command) };
    const mem = ev.memory;
    const ok = mem.ok && mem.hasTestName && mem.secretRedacted && ev.uiShown && ev.copied > 0 &&
      ev.forged === 'slate/evidence-not-found' && ev.crossSession === 'slate/evidence-not-found' &&
      later.every((l) => l.ended);
    return {
      status: ok ? 'PASS' : 'FAIL',
      detail: `memory ${mem.ok}/${mem.hasTestName}, copy ${ev.copied} chars, forged → ${ev.forged}, cross-session → ${ev.crossSession}`,
    };
  });

  // ================================================================ AC-14 navigation
  await phase('AC-14', async () => {
    assert.ok(failingSession && pongSession, 'needs two sessions');
    const root = await P.openSlateTab();
    const ev = {};
    // 1. Session row in "All" → open pong session (other workspace).
    await root.locator('.sl-seg-btn[data-view="all"]').click();
    let row = root.locator(`.sl-row-wrap[data-session-id="${pongSession}"] .sl-row`);
    if (!(await row.isVisible().catch(() => false))) {
      await root.locator('.sl-seg-btn[data-view="current"]').click();
      row = root.locator(`.sl-row-wrap[data-session-id="${pongSession}"] .sl-row`);
    }
    // pong (done) is in "recently done" of All; expand → Open.
    await row.click();
    await root.locator(`.sl-row-wrap[data-session-id="${pongSession}"] [data-action="open"]`).click();
    await P.page.waitForTimeout(1500);
    ev.rowOpen = { mounted: await P.mountedSessionId(), tabVisible: await root.isVisible(), notice: await root.locator('.sl-row-notice').allInnerTexts() };
    // 2. Slate-owned failing belongs to Recently done in both views (§2.7.1).
    const owned = await P.session(failingSession);
    ev.owned = { state: owned?.state, failingOwned: owned?.failingOwned, escalated: owned?.escalated };
    assert.deepEqual(ev.owned, { state: 'failing', failingOwned: true, escalated: false });
    await root.locator('.sl-seg-btn[data-view="all"]').click();
    const recent = root.locator(`.sl-view[data-view="all"] .sl-sec[data-section="done"] ${sessionRow(failingSession)}`);
    await expandSessionRow(recent);
    assert.equal(await attentionRow(root, failingSession).count(), 0, 'Slate-owned failure appeared in All / Needs you');
    await recent.locator('.sl-glyph[data-s="failing"]').waitFor({ timeout: 8000 });
    ev.owned.line2 = await recent.locator('.sl-line2').innerText();
    assert.match(ev.owned.line2, /exit [1-9]\d* · .*\bnpm test\b/);
    assert.equal(await recent.locator('[data-action="fix"], [data-action="fix-here"]').count(), 0);
    await recent.locator('.sl-detail [data-action="open"]').click();
    ev.ownedOpen = await waitMounted(P, failingSession);
    await root.locator('.sl-seg-btn[data-view="current"]').click();
    const projectDone = root.locator('.sl-view[data-view="current"] .sl-sec[data-section="done"]');
    const projectDoneToggle = projectDone.locator('.sl-done-line');
    if (await projectDoneToggle.getAttribute('aria-expanded') !== 'true') await projectDoneToggle.click();
    await projectDone.locator(sessionRow(failingSession)).waitFor({ timeout: 8000 });
    assert.equal(await projectChip(root, failingSession).count(), 0, 'Slate-owned failure appeared in This project / Needs you');

    // 3. Run a second failed turn, then open the expanded repair row via its menu (§4.4).
    // The Recently done toggle has both hover and focus; §4.5 holds the old list until both leave.
    const body = root.locator('.sl-body');
    await body.evaluate((el) => {
      if (el.contains(document.activeElement)) document.activeElement.blur();
    });
    await root.locator('.sl-seg-btn[data-view="current"]').hover();
    await root.locator('.sl-body:not([data-frozen="true"])').waitFor({ timeout: 8000 });
    const escalated = await escalateFailing(P, failingSession);
    ev.escalated = { state: escalated.state, escalated: escalated.escalated, causeId: escalated.reminder.causeId };
    await root.locator(`.sl-view[data-view="current"][data-project-id="${escalated.projectId}"]`).waitFor({ timeout: 8000 });
    const escalatedChip = projectChip(root, failingSession);
    await escalatedChip.waitFor({ timeout: 8000 });
    assert.equal(await escalatedChip.getAttribute('data-escalated'), 'true');
    assert.equal(await projectDone.locator(sessionRow(failingSession)).count(), 0, 'escalated failure remained in This project / Recently done');
    await P.openSessionInTree((await P.session(pongSession))?.title || 'pong');
    await waitMounted(P, pongSession);
    await root.locator('.sl-seg-btn[data-view="all"]').click();
    const attnRow = attentionRow(root, failingSession);
    await attnRow.locator('.sl-up').waitFor({ timeout: 8000 });
    assert.equal(await recent.count(), 0, 'escalated failure remained in Recently done');
    await attnRow.locator('.sl-more-btn').click();
    await attnRow.getByRole('menuitem', { name: /^(Open session|打开会话)$/ }).click();
    ev.attentionOpen = await waitMounted(P, failingSession);
    // 4. Dock hover card entry → back to the failing session from the pong session.
    await P.openSessionInTree((await P.session(pongSession))?.title || 'pong');
    const dockFrom = await waitMounted(P, pongSession);
    await P.page.locator('.slate-dock').hover();
    const item = P.page.locator('.slate-dock-card-item[data-state="failing"]').filter({ hasText: escalated.title });
    await item.waitFor({ timeout: 5000 });
    await item.click();
    ev.dockOpen = { before: dockFrom.mounted, ...await waitMounted(P, failingSession) };
    // 5. Archived: archive the pong session and click its row before it leaves the list.
    await P.invoke('workspace', 'archiveSession', { request: { sessionId: pongSession } });
    await root.locator('.sl-seg-btn[data-view="all"]').click();
    const archRow = root.locator(`.sl-row-wrap[data-session-id="${pongSession}"]`);
    if (await archRow.isVisible().catch(() => false)) {
      await archRow.locator('.sl-row').click();
      const open = archRow.locator('[data-action="open"]');
      if (await open.isVisible().catch(() => false)) await open.click();
      await P.page.waitForTimeout(500);
      ev.archived = { notice: await archRow.locator('.sl-row-notice').innerText().catch(() => ''), mounted: await P.mountedSessionId() };
    } else ev.archived = { notice: 'row already gone (snapshot dropped it first)', mounted: await P.mountedSessionId() };
    await P.invoke('workspace', 'unarchiveSession', { request: { sessionId: pongSession } }).catch(() => {});
    const ok =
      ev.rowOpen.mounted === pongSession && ev.rowOpen.tabVisible &&
      ev.ownedOpen.mounted === failingSession && ev.ownedOpen.tabVisible &&
      ev.attentionOpen.mounted === failingSession && ev.attentionOpen.tabVisible &&
      ev.dockOpen.mounted === failingSession && ev.dockOpen.tabVisible &&
      /archived|归档/i.test(ev.archived.notice) && ev.archived.mounted === failingSession;
    record('AC-14', ok ? 'PASS' : 'FAIL', `row → ${ev.rowOpen.mounted === pongSession}, Slate-owned / recently done → ${ev.ownedOpen.mounted === failingSession}, escalated / attention → ${ev.attentionOpen.mounted === failingSession}, dock → ${ev.dockOpen.mounted === failingSession}, archived notice "${ev.archived.notice}"`, ev);
  });

  // ================================================================ AC-08 false-positive guards
  const sessionsApp = {};
  await phase('AC-08', async () => {
    const ev = {};
    const runCase = async (key, ws, text, opts = {}) => {
      const sid = await P.newSession(ws);
      const t0 = Date.now();
      if (opts.failNext) proxy.failNext(opts.failNext, 503);
      await P.prompt(sid, text);
      if (opts.cancelAfterMs) {
        await P.waitSession(sid, (s) => s?.state === 'running', 30_000);
        await sleep(opts.cancelAfterMs);
        await P.cancel(sid);
      }
      await waitTurnEnd(P, sid, { timeoutMs: 240_000 });
      await sleep(1500);
      const s = await P.session(sid);
      const det = await P.slate('getSessionDetail', { sessionId: sid });
      const trail = stateTrail(await P.log(), sid).map((t) => t.state);
      ev[key] = { sessionId: sid, state: s?.state, trail, evidence: (det.value?.evidence || []).map((e) => `${e.status}:${e.command}`), injected: proxy.since(t0).filter((r) => r.injectedFailure).length };
      return ev[key];
    };
    await runCase('retry3', wsTwo.workspaceId, PONG, { failNext: 3 });
    const abort = await runCase('userAbort', wsApp.workspaceId, 'Run the shell command `sleep 40` and then reply done.', { cancelAfterMs: 6000 });
    sessionsApp.idle = abort.sessionId;
    // M12: the dispatch target of AC-15. Idle sessions are not on the P4 board (SPEC §7.2 #11),
    // so "Send to this session…" is used on a finished one of the same project.
    sessionsApp.done = (await runCase('orTrue', wsApp.workspaceId, 'Run exactly this shell command once, unchanged: `npm test || true` — then reply done. Do not run anything else.')).sessionId;
    await runCase('lsFail', wsTwo.workspaceId, 'Run exactly this shell command once: `ls does-not-exist` — then reply done. Do not run anything else.');
    const failThenPass = await runCase('failThenPass', wsBig.workspaceId, 'Run `npm test` once (it fails). Then edit test/big.test.mjs so the assertion is assert.equal(1, 1) and the loop prints nothing, run `npm test` again, and reply done.');
    const recovery = await checkFixture(async (evidence) => {
      const det = await P.slate('getSessionDetail', { sessionId: failThenPass.sessionId });
      assert.equal(det.ok, true, 'failThenPass Slate evidence is required');
      return inspectFailThenPass(run.dshHome, failThenPass.sessionId, failThenPass.state, det.value.evidence, evidence);
    });
    const checks = {
      retry3: ev.retry3.injected === 3 && ev.retry3.state === 'done' && !ev.retry3.trail.includes('error'),
      userAbort: ev.userAbort.state === 'idle' && !ev.userAbort.trail.includes('error') && !ev.userAbort.trail.includes('interrupted'),
      orTrue: ev.orTrue.state !== 'failing' && !ev.orTrue.trail.includes('failing'),
      lsFail: ev.lsFail.evidence.length === 0 && ev.lsFail.state === 'done',
    };
    const status = Object.values(checks).every(Boolean) ? recovery.status : 'FAIL';
    const detail = Object.entries(checks).map(([key, ok]) => `${key}:${ok ? 'ok' : 'FAIL'}`);
    detail.push(`failThenPass:${recovery.status} (${recovery.detail})`);
    record('AC-08', status, detail.join(', '), { ...ev, checks: { ...checks, failThenPass: recovery } });
  });

  // ================================================================ AC-06 filters
  await phase('AC-06', async () => {
    const ev = {};
    const delegated = await P.newSession(wsTwo.workspaceId);
    await P.prompt(delegated, '[dsh-mem0:delegated review] Reply with the single word: ok');
    await waitTurnEnd(P, delegated);
    const blank = await P.newSession(wsTwo.workspaceId);
    const archivedSid = await P.newSession(wsTwo.workspaceId);
    await P.prompt(archivedSid, PONG);
    await waitTurnEnd(P, archivedSid);
    const seenBeforeArchive = Boolean(await P.session(archivedSid));
    await P.invoke('workspace', 'archiveSession', { request: { sessionId: archivedSid } });
    const sub = await P.newSession(wsTwo.workspaceId);
    await P.prompt(sub, 'Use your subagent / task tool to start exactly one subagent whose only job is to reply "hi". Then reply done. If you have no such tool, reply "no-subagent".');
    await waitTurnEnd(P, sub, { timeoutMs: 240_000 });
    await P.slate('refresh', { clientId: 'e2e-ac06' });
    await sleep(2500);
    const snap = await P.snapshot();
    const ids = new Set(snap.sessions.map((s) => s.id));
    const list = await P.invoke('session', 'list', { _request: {} });
    const subagents = (list.items || []).filter((i) => i.origin === 'subagent').map((i) => i.sessionId);
    ev.delegatedHidden = !ids.has(delegated);
    ev.blankHidden = !ids.has(blank);
    ev.archivedHidden = seenBeforeArchive && !ids.has(archivedSid);
    ev.subagentSessions = subagents.length;
    ev.subagentHidden = subagents.every((id) => !ids.has(id));
    ev.parentListed = ids.has(sub);
    const covered = ev.delegatedHidden && ev.blankHidden && ev.archivedHidden && ev.subagentHidden;
    record('AC-06', covered ? 'PASS' : 'FAIL',
      `delegated hidden ${ev.delegatedHidden}, blank hidden ${ev.blankHidden}, archived hidden ${ev.archivedHidden}, subagent sessions ${subagents.length} hidden ${ev.subagentHidden}; runtime-context invariance is unit-tested (state-machine.test)`,
      ev);
    await P.invoke('workspace', 'unarchiveSession', { request: { sessionId: archivedSid } }).catch(() => {});
    await P.invoke('workspace', 'archiveSession', { request: { sessionId: archivedSid } }).catch(() => {});
  });

  // ================================================================ AC-03 cross-process and cold
  await phase('AC-03', async () => {
    const ev = {};
    const h1 = await headless(run, { profile: 'e2e-headless', cwd: repoTwo, prompt: PONG });
    ev.headlessDone = { sid: h1.sid, code: h1.code };
    const seen = await P.waitSession(h1.sid, (s) => s?.state === 'done', 25_000, 300);
    ev.headlessDone.state = seen.session?.state;
    ev.headlessDone.msAfterExit = seen.ms === null ? null : Date.now() - h1.exitedAt;
    let child = null;
    const killedRun = headless(run, { profile: 'e2e-headless', cwd: repoTwo, prompt: 'Run the shell command `sleep 60` and then reply done.', killAfter: '"tool', signal: 'SIGKILL', onSpawn: (c) => (child = c) });
    const h2 = await killedRun;
    ev.killed = { sid: h2.sid, killed: h2.killed, sig: h2.sig };
    // §2.7.2: a cold log whose tail is turn/start without turn/end reads as interrupted once
    // the last event is older than 2 minutes (a long tool call looks the same as a killed
    // process; session/list reports running:false for both). Wait long enough to see it.
    const seen2 = await P.waitSession(h2.sid, (s) => s?.state === 'interrupted', 170_000, 500);
    ev.killed.state = seen2.session?.state;
    ev.killed.msAfterKill = seen2.ms === null ? null : Date.now() - h2.exitedAt;
    // AC-03 (revised 2026-11-29): interrupted within 2 minutes + one reconcile period of the
    // session's last event (§2.7.2). The snapshot's stateAt for interrupted is that event.
    // Limit = 120 s (§2.7.2 cold-interrupt threshold, counted from the last event)
    //       + 10 s (one reconcile period: the first cycle after the threshold may start up to
    //         a period later)
    //       + 15 s tolerance (that cycle's own run time — session list, log decode — the
    //         250 ms snapshot coalescing, and this script's 500 ms polling).
    const PERIOD_MS = 10_000;
    const TOLERANCE_MS = 15_000;
    const lastEventAt = seen2.session?.stateAt ? Date.parse(seen2.session.stateAt) : null;
    ev.killed.msAfterLastEvent = lastEventAt && seen2.ms !== null ? Date.now() - lastEventAt : null;
    ev.killed.limitMs = 2 * 60_000 + PERIOD_MS + TOLERANCE_MS;
    const inTime = ev.killed.msAfterLastEvent !== null && ev.killed.msAfterLastEvent <= ev.killed.limitMs;
    const ok = ev.headlessDone.state === 'done' && ev.headlessDone.msAfterExit <= 12_000 && h2.killed && ev.killed.state === 'interrupted' && inTime;
    record('AC-03', ok ? 'PASS' : 'FAIL', `headless done seen ${ev.headlessDone.msAfterExit} ms after exit (period 10 s); SIGKILL → ${ev.killed.state} ${ev.killed.msAfterLastEvent} ms after the last event (limit 2 min + 10 s period + 15 s tolerance), ${ev.killed.msAfterKill} ms after the kill`, ev);
  });

  // ================================================================ AC-04 cadence, hidden page, manual mode
  await phase('AC-04', async () => {
    const ev = {};
    const req = P.context.request;
    const snapNode = async () => (await (await req.post(`${main.origin}/api/dsh-slate/rpc`, { data: { endpoint: 'getSnapshot', payload: {} } })).json()).value;
    const setHidden = (hidden) =>
      P.page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    // Baseline: visible, 10 s period → reconciles happen.
    const r0 = new Set();
    for (let i = 0; i < 12; i++) {
      r0.add((await snapNode()).reconciledAt);
      await sleep(2000);
    }
    ev.visibleReconcilesIn24s = r0.size - 1;
    // Hidden 60 s with a live event in the middle.
    await setHidden(true);
    await sleep(1500);
    const hiddenStart = await snapNode();
    const seenRecon = new Set([hiddenStart.reconciledAt]);
    const sid = await P.newSession(wsTwo.workspaceId);
    await P.prompt(sid, PONG);
    let liveUpdated = false;
    const tH = Date.now();
    while (Date.now() - tH < 60_000) {
      const s = await snapNode();
      seenRecon.add(s.reconciledAt);
      if (s.sessions.some((x) => x.id === sid)) liveUpdated = true;
      await sleep(1500);
    }
    ev.hiddenTimedReconciles = seenRecon.size - 1;
    ev.hiddenLiveSessionInSnapshot = liveUpdated;
    const beforeShow = (await snapNode()).reconciledAt;
    const tShow = Date.now();
    await setHidden(false);
    let afterShowMs = null;
    while (Date.now() - tShow < 5000) {
      if ((await snapNode()).reconciledAt !== beforeShow) {
        afterShowMs = Date.now() - tShow;
        break;
      }
      await sleep(80);
    }
    ev.reconcileAfterShowMs = afterShowMs;
    // Manual mode through the settings page.
    const setRefresh = async (label) => {
      await P.page.getByRole('button', { name: 'Plugins' }).first().click();
      await P.page.waitForTimeout(600);
      await P.page.getByText(/^Slate( Projects)?$/).first().click();
      const sp = P.page.locator('[data-slate-settings]');
      await sp.waitFor({ timeout: 15_000 });
      await sp.getByRole('radio', { name: label }).click();
      if (await sp.locator('[data-slate-save]').count()) await sp.locator('[data-slate-save]').click();
      await sp.locator('[data-slate-savebar=ok]').waitFor({ timeout: 5000 }).catch(() => {});
    };
    await setRefresh('Manual');
    const tSaved = Date.now();
    let applied = null;
    while (Date.now() - tSaved < 3000) {
      if ((await snapNode()).settings.refreshSeconds === 0) {
        applied = Date.now() - tSaved;
        break;
      }
      await sleep(50);
    }
    ev.manualAppliedMs = applied;
    await sleep(2000);
    const m0 = (await snapNode()).reconciledAt;
    await sleep(25_000);
    ev.manualReconcilesIn25s = (await snapNode()).reconciledAt === m0 ? 0 : 1;
    await setRefresh('10 s');
    await P.page.goto(main.url, { waitUntil: 'networkidle' });
    await P.openSlateTab();
    const ok = ev.visibleReconcilesIn24s >= 1 && ev.hiddenTimedReconciles === 0 && ev.hiddenLiveSessionInSnapshot && afterShowMs !== null && afterShowMs <= 1000 && applied !== null && applied <= 1000 && ev.manualReconcilesIn25s === 0;
    record('AC-04', ok ? 'PASS' : 'FAIL', `visible ${ev.visibleReconcilesIn24s} reconciles/24 s; hidden 60 s: ${ev.hiddenTimedReconciles} timed reconciles, live session ${liveUpdated ? 'updated' : 'missing'}; shown → reconcile in ${afterShowMs} ms; manual applied in ${applied} ms, ${ev.manualReconcilesIn25s} reconciles/25 s`, ev);
  });

  // ================================================================ AC-15 fix and dispatch
  await phase('AC-15', async () => {
    assert.ok(failingSession, 'needs the failing session');
    const escalated = await escalateFailing(P, failingSession);
    const ev = {};
    const root = await P.openSlateTab();
    await root.locator('.sl-seg-btn[data-view="all"]').click();
    const row = attentionRow(root, failingSession);
    await expandSessionRow(row);
    const detail = row.locator('.sl-detail');
    await detail.locator('[data-action="fix-here"]').click({ trial: true, timeout: 8000 });
    const beforeFix = await P.invoke('session', 'list', { _request: {} });
    // Start with the new session: dispatchFixInPlace closes the escalated cause.
    const fresh = await clickFixAndReadRpc(P, detail.locator('[data-action="fix"]'), 'dispatchFix', failingSession);
    const fixSid = fresh.value?.sessionId;
    assert.ok(fixSid && fixSid !== failingSession && !beforeFix.items.some((item) => item.sessionId === fixSid), 'dispatchFix must create a new session');
    ev.fixSession = fixSid;
    ev.freshOpen = await waitMounted(P, fixSid);
    const prompt = await firstUserPrompt(run.dshHome, fixSid);
    ev.prompt = {
      hasCommand: /失败命令：`[^`]*\bnpm test\b[^`]*`/.test(prompt),
      hasSummary: /错误摘要：\s*\S/.test(prompt),
      noProjectProgress: !/project_progress/.test(prompt),
      secretRedacted: /debug token=\[REDACTED\]/.test(prompt) && !prompt.includes(SECRET),
      chars: prompt.length,
    };
    await P.cancel(fixSid).catch(() => {});
    assert.ok(await waitTurnEnd(P, fixSid, { timeoutMs: 30_000 }), 'new repair session did not stop');

    // The project inbox is the other SPEC §4.2.4 location for the same repair actions.
    await root.locator('.sl-seg-btn[data-view="current"]').click();
    const chip = projectChip(root, failingSession);
    await chip.waitFor({ timeout: 8000 });
    if (await chip.getAttribute('aria-expanded') !== 'true') await chip.click();
    const inbox = root.locator(`.sl-inbox[data-inbox-for="${failingSession}"]`);
    await inbox.locator('[data-action="fix"]').click({ trial: true, timeout: 8000 });
    const here = await clickFixAndReadRpc(P, inbox.locator('[data-action="fix-here"]'), 'dispatchFixInPlace', failingSession);
    assert.equal(here.payload.causeId, escalated.reminder.causeId, 'dispatchFixInPlace must handle the escalated failing cause');
    assert.equal(here.value?.sessionId, failingSession, 'dispatchFixInPlace must reuse the original session');
    ev.fixHere = { replied: here.value?.replied, ...await waitMounted(P, failingSession) };
    await P.cancel(failingSession).catch(() => {});
    assert.ok(await waitTurnEnd(P, failingSession, { timeoutMs: 30_000 }), 'original repair session did not stop');

    // Dispatch to a finished session of the same project (idle sessions are not on the P4
    // board, SPEC §7.2 #11); it must start running.
    const target = sessionsApp.done || '';
    ev.dispatchTarget = target ? { sessionId: target, state: (await P.session(target))?.state } : null;
    if (target) {
      await P.page.waitForTimeout(1500);
      const idleRow = root.locator(`.sl-row-wrap[data-session-id="${target}"]`);
      await root.locator('.sl-seg-btn[data-view="current"]').click();
      if (!(await idleRow.isVisible().catch(() => false))) await P.openSessionInTree((await P.session(failingSession))?.title || '');
      const doneLine = root.locator('.sl-done-line');
      if (!(await idleRow.isVisible().catch(() => false)) && (await doneLine.count()) && (await doneLine.getAttribute('aria-expanded')) !== 'true') await doneLine.click();
      await idleRow.locator('.sl-row').click();
      await idleRow.locator('[data-action="dispatch"]').click();
      const box = idleRow.locator('[data-dispatch-box] input').first();
      await box.fill('Reply with the single word: dispatched');
      await box.press('Enter');
      const ran = await P.waitSession(target, (s) => s?.state === 'running', 20_000, 200);
      ev.dispatchRunning = ran.ms !== null;
      await waitTurnEnd(P, target);
    }
    const ok = ev.freshOpen.mounted === fixSid && ev.freshOpen.tabVisible &&
      ev.fixHere.mounted === failingSession && ev.fixHere.tabVisible && ev.fixHere.replied === true &&
      ev.prompt.hasCommand && ev.prompt.hasSummary && ev.prompt.noProjectProgress && ev.prompt.secretRedacted &&
      ev.dispatchTarget?.state === 'done' && ev.dispatchRunning;
    record('AC-15', ok ? 'PASS' : 'FAIL', `fix → new session ${ev.freshOpen.mounted === fixSid}, original session ${ev.fixHere.mounted === failingSession && ev.fixHere.replied}; prompt command/summary/redacted/no project_progress ${ev.prompt.hasCommand}/${ev.prompt.hasSummary}/${ev.prompt.secretRedacted}/${ev.prompt.noProjectProgress}; dispatch to a ${ev.dispatchTarget?.state || '?'} session → running ${ev.dispatchRunning}`, ev);
  });

  // ================================================================ AC-16 part 2: >64 KiB, then finish part 1's cold read
  await phase('AC-16', async () => {
    const bigFixture = await checkFixture(async (ev) => {
      const bigSid = await P.newSession(wsBig.workspaceId);
      await git(repoBig, 'checkout', '-q', '--', '.');
      await P.prompt(bigSid, 'Run `npm test` once (it fails; do not fix it) and reply done.');
      await waitTurnEnd(P, bigSid, { timeoutMs: 240_000 });
      await sleep(1500);
      const det = await P.slate('getSessionDetail', { sessionId: bigSid });
      assert.equal(det.ok, true, JSON.stringify(det));
      const failed = det.value.evidence.find((e) => e.status === 'failed');
      if (!failed) return inspectMissingFailedCheck(run.dshHome, bigSid, ev);
      const out = await P.slate('getEvidenceOutput', { sessionId: bigSid, evidenceId: failed.id });
      ev.big = { found: Boolean(failed), bytes: out?.value?.bytes, truncated: out?.value?.truncated, contentBytes: out?.value ? Buffer.byteLength(out.value.content) : 0 };
      // DSH 0.2.2-rc.5 caps one tool result at about 49 KB. test/rpc.test.mjs covers the cut.
      ev.big.hostCapped = ev.big.found && ev.big.truncated === false && ev.big.contentBytes < 64 * 1024 && ev.big.contentBytes > 40 * 1024;
      const bigOk = (ev.big.truncated === true && ev.big.contentBytes <= 64 * 1024) || ev.big.hostCapped;
      return {
        status: !bigOk ? 'FAIL' : ev.big.hostCapped ? 'PARTIAL' : 'PASS',
        detail: ev.big.hostCapped ? `DSH caps the tool result at ${ev.big.contentBytes} B (truncation unit-tested)` : `truncated ${ev.big.truncated} (${ev.big.contentBytes} B)`,
      };
    });

    if (outputEvidenceId) {
      // Restart to read part 1's evidence from the log after the ring buffer is gone.
      const coldCheck = await checkFixture(async (ev) => {
        await P.context.close();
        await stopProc(main.child);
        main = await startMain();
        P = await openPage(browser, main);
        await P.openSlateTab();
        await P.slate('refresh', { clientId: 'e2e-cold' });
        await sleep(3000);
        // M13 (AC-37): the turn-1 check is not in the replayed (last-turn) evidence, so this
        // goes through the evidence-id lookup in the session log.
        const detailAfter = await P.slate('getSessionDetail', { sessionId: outputSession });
        const inDetail = (detailAfter.value?.evidence || []).some((e) => e.id === outputEvidenceId);
        const cold = await P.slate('getEvidenceOutput', { sessionId: outputSession, evidenceId: outputEvidenceId });
        const text = cold.value?.content || '';
        const forgedCold = await P.slate('getEvidenceOutput', { sessionId: outputSession, evidenceId: 'e0123456789abcdef' });
        ev.cold = {
          sessionId: outputSession,
          evidenceId: outputEvidenceId,
          earlierTurn: !inDetail,
          ok: cold.ok,
          error: cold.error?.code,
          hasTestName: /cart total/.test(text),
          secretRedacted: /debug token=\[REDACTED\]/.test(text) && !text.includes(SECRET),
          noAbsolutePath: !text.includes(run.dshHome) && !/\/var\/folders|\/private\/var|\/tmp\//.test(text),
          forged: forgedCold.error?.code,
        };
        const ok = ev.cold.earlierTurn && ev.cold.ok && ev.cold.hasTestName && ev.cold.secretRedacted && ev.cold.noAbsolutePath && ev.cold.forged === 'slate/evidence-not-found';
        return { status: ok ? 'PASS' : 'FAIL', detail: `cold after restart (earlier turn ${ev.cold.earlierTurn}) ${ev.cold.ok}/${ev.cold.hasTestName}, redacted ${ev.cold.secretRedacted}, no abs path ${ev.cold.noAbsolutePath}, forged → ${ev.cold.forged}` };
      }, outputFixture.evidence);
      if (coldCheck.status === 'FAIL') outputFixture.status = 'FAIL';
      outputFixture.detail += `; ${coldCheck.detail}`;
    }

    const status = AC16_STATUS_ORDER[Math.max(
      AC16_STATUS_ORDER.indexOf(outputFixture.status), AC16_STATUS_ORDER.indexOf(bigFixture.status),
    )];
    const detail = `part 1 (${outputFixture.status}): ${outputFixture.detail}; part 2 (${bigFixture.status}): ${bigFixture.detail}`;
    record('AC-16', status, detail, {
      ...(outputEvidenceId && outputFixture.evidence),
      ...(bigFixture.evidence.big && bigFixture.evidence),
      part1: outputFixture,
      part2: bigFixture,
    });
  });

  // ================================================================ AC-19 part 2: /dsh/ sub-path
  await phase('AC-19', async () => {
    const ev = results['AC-19']?.evidence || {};
    const subUrl = main.url.replace(main.origin, `http://${subAuthority}/dsh`);
    sub.requests.length = 0;
    const S = await openPage(browser, main, { url: subUrl });
    let subOk = true;
    try {
      await S.openSlateTab();
    } catch {
      subOk = false;
    }
    await sleep(4000);
    const slateReqs = sub.requests.filter((r) => r.url.includes('dsh-slate'));
    ev.subpath = {
      tabOpened: subOk,
      slateRequests: slateReqs.length,
      slate404: slateReqs.filter((r) => r.status === 404).length,
      outsidePrefix: sub.requests.filter((r) => !r.url.startsWith('/dsh')).length,
      sseOpened: slateReqs.some((r) => r.url.includes('/events') && r.status === 200),
      rpcOk: slateReqs.some((r) => r.url.includes('/rpc') && r.status === 200),
      esCount: await S.esCount(),
    };
    await S.context.close();
    ev.desktopProtocol = 'not covered: dsh-app:// needs the Desktop app; the web runs cover http:';
    const ok = ev.unauthRpc === 401 && ev.unauthSse === 401 && ev.slateEventSources === 1 && ev.extraPollsIn10s === 0 && ev.subpath.tabOpened && ev.subpath.slate404 === 0 && ev.subpath.sseOpened && ev.subpath.rpcOk && ev.subpath.esCount === 1;
    record('AC-19', ok ? 'PARTIAL' : 'FAIL', `401 rpc/sse ${ev.unauthRpc}/${ev.unauthSse}; 1 window → ${ev.slateEventSources} EventSource; 10 s extra polls ${ev.extraPollsIn10s}; /dsh/: tab ${ev.subpath.tabOpened}, 404 ${ev.subpath.slate404}, SSE ${ev.subpath.sseOpened}, RPC ${ev.subpath.rpcOk}; dsh-app:// not covered (needs the Desktop app; ~/.dsh is off limits)`, ev);
  });

  // ================================================================ screenshots (real data from this run)
  if (SHOTS_DIR && want('shots')) {
    await mkdir(SHOTS_DIR, { recursive: true });
    const shots = [];
    for (const [locale, colorScheme] of [['en', 'light'], ['en', 'dark'], ['zh', 'light'], ['zh', 'dark']]) {
      const S = await openPage(browser, main, { locale, colorScheme, width: 1440, height: 900 });
      await S.openSessionInTree((await P.session(failingSession))?.title || '').catch(() => {});
      const root = await S.openSlateTab();
      await root.locator('.sl-seg-btn[data-view="current"]').click();
      await S.page.waitForTimeout(800);
      const name1 = `slate-${locale}-${colorScheme}-project.png`;
      await S.page.screenshot({ path: join(SHOTS_DIR, name1) });
      await root.locator('.sl-seg-btn[data-view="all"]').click();
      const row = root.locator(`.sl-row-wrap[data-session-id="${failingSession}"]`);
      await row.locator('.sl-row').click().catch(() => {});
      await S.page.waitForTimeout(1200);
      const name2 = `slate-${locale}-${colorScheme}-all.png`;
      await S.page.screenshot({ path: join(SHOTS_DIR, name2) });
      shots.push(name1, name2);
      if (colorScheme === 'light') {
        await S.page.locator('.slate-dock').hover().catch(() => {});
        await S.page.waitForTimeout(700);
        const name3 = `slate-${locale}-dock-card.png`;
        await S.page.screenshot({ path: join(SHOTS_DIR, name3) });
        shots.push(name3);
      }
      await S.page.getByRole('button', { name: /^(Plugins|插件)$/ }).first().click().catch(() => {});
      await S.page.waitForTimeout(600);
      await S.page.getByText(/^Slate( Projects)?$/).first().click().catch(() => {});
      await S.page.locator('[data-slate-settings]').waitFor({ timeout: 10_000 }).catch(() => {});
      const name4 = `slate-${locale}-${colorScheme}-settings.png`;
      await S.page.screenshot({ path: join(SHOTS_DIR, name4) });
      shots.push(name4);
      meta[`errors-${locale}-${colorScheme}`] = S.errors.filter((e) => /slate/i.test(e));
      await S.context.close();
    }
    meta.screenshots = shots;
  }

  // ================================================================ AC-01 part 3: idle window, 0 model requests
  if (want('ac01') && results['AC-01']?.status === 'PENDING') {
    await P.openSlateTab();
    await sleep(15_000);
    const tIdle = Date.now();
    step(`AC-01 idle window ${IDLE_SECONDS} s`);
    const reconciles = new Set();
    while (Date.now() - tIdle < IDLE_SECONDS * 1000) {
      reconciles.add((await P.snapshot()).reconciledAt);
      await sleep(5000);
    }
    const reqs = proxy.since(tIdle).length;
    const ev = results['AC-01'].evidence;
    ev.idle = { seconds: IDLE_SECONDS, modelRequests: reqs, reconcilesSeen: reconciles.size - 1, pageOpen: true };
    record('AC-01', reqs === 0 && IDLE_SECONDS >= 600 ? 'PASS' : reqs === 0 ? 'FAIL' : 'FAIL', `system prompt / tools / context segments identical; ${IDLE_SECONDS} s idle with the Projects tab open: ${reqs} model requests, ${reconciles.size - 1} reconciles${IDLE_SECONDS < 600 ? ' (window shorter than the 10 min AC)' : ''}`, ev);
  }

  meta.slateErrorsMainPage = P.errors.filter((e) => /slate/i.test(e));
  meta.hostOutputErrors = (main.output().match(/^.*(dsh-slate|Slate).*(error|Error|uncaught).*$/gm) || []).map(run.scrub).slice(0, 20);
} catch (error) {
  meta.fatal = run.scrub(String(error?.stack || error));
  console.error('[e2e-020] fatal', meta.fatal);
} finally {
  try {
    await cleanup.browser?.close();
  } catch {}
  for (const c of cleanup.servers) await stopProc(c);
  for (const p of cleanup.proxies) await p.close().catch(() => {});
}

// ================================================================ AC-10 upgrade from the 0.1.2 tarball (own DSH_HOME)
if (want('ac10')) {
  const up = await createRun('e2e-020-upgrade');
  let server = null;
  let browser = null;
  let proxy = null;
  try {
    const ev = {};
    proxy = await startModelProxy();
    const npmDir = join(up.dir, 'npm-pack');
    await mkdir(npmDir, { recursive: true });
    const oldName = execFileSync('npm', ['pack', '@lightcheng/dsh-slate@0.1.2', '--pack-destination', npmDir, '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const oldTgz = join(npmDir, oldName.match(/"filename":\s*"([^"]+)"/)[1]);
    ev.oldTarball = oldTgz.split('/').pop();
    const extract = join(up.dir, 'v012');
    await mkdir(extract, { recursive: true });
    execFileSync('tar', ['-xzf', oldTgz, '-C', extract]);
    const repo = join(up.dir, 'legacy-repo');
    await makeRepo(repo, { origin: 'git@github.com:Example-Org/Legacy-Repo.git', tests: TWO_TESTS });
    await makeProfile(up, { name: 'up-web', base: 'web', packages: [oldTgz, `link:${HELPER_DIR}`], patch: profilePatch({ proxyPort: proxy.port }) });
    // v1 state written by the real 0.1.2 code: a session report, then a manual goal.
    const gen = `
      const { createProjectStore } = await import(${JSON.stringify(join(extract, 'package', 'src', 'store.js'))});
      const d = await import(${JSON.stringify(join(extract, 'package', 'src', 'domain.js'))});
      const store = createProjectStore({ dshHome: process.env.DSH_HOME });
      await store.mutate(${JSON.stringify(repo)}, (cur) => {
        const { project } = d.applySessionReport(cur, { projectGoal: 'Session goal from 0.1.2', acceptanceCriteria: ['tests pass'], taskTitle: 'Write upgrade notes', status: 'in_progress', summary: 'Started' }, { sessionId: 'session-legacy-0001', now: new Date().toISOString() });
        return d.updateGoal(project, { goal: 'Ship the 0.2 upgrade safely', acceptanceCriteria: ['Goal migrates', 'Old file untouched'] });
      });
      const v = await store.read(${JSON.stringify(repo)});
      console.log(JSON.stringify({ schemaVersion: v.schemaVersion, goal: v.goal, tasks: v.tasks.length, manual: v.manualOverrides }));
    `;
    const genOut = execFileSync(process.execPath, ['--input-type=module', '-e', gen], { env: up.env(), encoding: 'utf8' }).trim();
    ev.v1 = JSON.parse(genOut.split('\n').at(-1));
    const legacyDir = join(up.dshHome, 'storages', 'dsh-slate', 'projects');
    const v1Files = readdirSync(legacyDir).filter((f) => f.endsWith('.json'));
    const v1Hashes = Object.fromEntries(v1Files.map((f) => [f, sha256(readFileSync(join(legacyDir, f)))]));
    // A local-0.2 (schemaVersion 2) file, never released: synthesized with the v2 shape.
    const v2Path = join(legacyDir, 'ffffffffffffffffffffffff.json');
    await writeFile(v2Path, JSON.stringify({ schemaVersion: 2, workspacePath: join(up.dir, 'local-v2-folder'), goal: 'Local 0.2 goal', acceptanceCriteria: [], manualOverrides: { goal: true }, tasks: [], issues: [], checks: [], activityEntries: [], revision: 3, updatedAt: new Date().toISOString() }));
    const v2Hash = sha256(readFileSync(v2Path));
    // Upgrade in place.
    const newTgz = packSlate(up.dir);
    execFileSync(DSH_BIN, ['plugin', '--profile', 'up-web', 'add', newTgz, SCHEMASTERY], { env: up.env(), stdio: 'ignore', timeout: 300_000 });
    server = await startWeb(up, { profile: 'up-web' });
    ev.activationWarnings = /did not activate|JsonSchemaError/i.test(server.output());
    browser = await launchBrowser();
    const U = await openPage(browser, server);
    const ws = await U.createWorkspace(repo);
    const sid = await U.newSession(ws.workspaceId);
    await U.prompt(sid, PONG);
    await waitTurnEnd(U, sid);
    await U.slate('refresh', { clientId: 'e2e-up' });
    await sleep(3000);
    const snap = await U.snapshot();
    const proj = snap.projects.find((p) => p.name === 'legacy-repo');
    // §2.9.6 (M9): the board no longer carries the goal; setGoal is gone.
    ev.snapshotHasGoal = proj ? Object.prototype.hasOwnProperty.call(proj, 'goal') : null;
    ev.setGoalCode = proj ? (await U.slate('setGoal', { projectId: proj.projectId, text: 'x' })).error?.code || 'ok' : null;
    const v3Dir = join(up.dshHome, 'storages', 'dsh-slate', 'v3', 'state', 'projects');
    const v3Files = existsSync(v3Dir) ? readdirSync(v3Dir).filter((f) => f.endsWith('.json')) : [];
    const v3 = v3Files.map((f) => JSON.parse(readFileSync(join(v3Dir, f), 'utf8'))).find((s) => s.goal);
    ev.v3Goal = v3?.goal || null;
    ev.v1Unchanged = v1Files.every((f) => sha256(readFileSync(join(legacyDir, f))) === v1Hashes[f]);
    // §2.9.4 (user 2026-11-30): 0.2.0 no longer shows or exports old records; the
    // endpoints are gone and the settings page has no 旧版记录 card. Files stay on disk.
    ev.legacyEndpoints = [(await U.slate('listLegacy')).error?.code, (await U.slate('exportLegacy', { key: v1Files[0]?.slice(0, -5) })).error?.code];
    await U.page.getByRole('button', { name: 'Plugins' }).first().click();
    await U.page.waitForTimeout(600);
    await U.page.getByText(/^Slate( Projects)?$/).first().click();
    const sp = U.page.locator('[data-slate-settings]');
    await sp.waitFor({ timeout: 15_000 });
    await sp.locator('.slate-segment').first().waitFor({ timeout: 10_000 }).catch(() => {});
    ev.settingsHasNoLegacy = (await sp.locator('[data-slate-legacy]').count()) === 0 && !/旧版记录|Earlier records/.test(await sp.innerText());
    ev.v2Unchanged = sha256(readFileSync(v2Path)) === v2Hash;
    ev.slateErrors = U.errors.filter((e) => /slate/i.test(e));
    const ok = !ev.activationWarnings && ev.v1.schemaVersion === 1 && ev.v3Goal?.text === 'Ship the 0.2 upgrade safely' && ev.v3Goal?.source === 'legacy' && (ev.v3Goal?.criteria || []).length === 2 && ev.v1Unchanged && ev.v2Unchanged && ev.settingsHasNoLegacy && ev.legacyEndpoints.every((c) => c === 'slate/unknown-endpoint') && ev.snapshotHasGoal === false && ev.setGoalCode === 'slate/unknown-endpoint';
    record('AC-10', ok ? 'PASS' : 'FAIL', `0.1.2 tarball → v1 (schema ${ev.v1.schemaVersion}, ${ev.v1.tasks} task); in-place 0.2.0: goal source ${ev.v3Goal?.source}, criteria ${(ev.v3Goal?.criteria || []).length}; v1 bytes unchanged ${ev.v1Unchanged}; v2 bytes unchanged ${ev.v2Unchanged}; no 旧版记录 card ${ev.settingsHasNoLegacy}; legacy endpoints ${ev.legacyEndpoints.join('/')}`, ev);
  } catch (error) {
    record('AC-10', 'FAIL', `exception: ${up.scrub(String(error?.stack || error)).split('\n').slice(0, 4).join(' | ')}`);
  } finally {
    try {
      await browser?.close();
    } catch {}
    await stopProc(server?.child);
    await proxy?.close().catch(() => {});
    meta.upgradeRunRemoved = await removeRun(up);
  }
}

meta.runRemoved = await removeRun(run);
meta.profileHashesAfter = hashRealProfiles();
meta.realProfilesUnchanged = JSON.stringify(meta.profileHashesAfter) === JSON.stringify(before);
meta.finishedAt = new Date().toISOString();
for (const id of ['AC-01', 'AC-02', 'AC-03', 'AC-04', 'AC-06', 'AC-08', 'AC-10', 'AC-14', 'AC-15', 'AC-16', 'AC-19']) {
  if (want(id.toLowerCase().replace('-', '')) && (!results[id] || results[id].status === 'PENDING')) {
    record(id, 'FAIL', results[id]?.detail ? `incomplete: ${results[id].detail}` : 'phase did not run to the end (see fatal)', results[id]?.evidence || {});
  }
}
await mkdir(join(REPO_ROOT, 'test-results'), { recursive: true });
const report = { meta, results };
await writeFile(REPORT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`[e2e-020] report ${REPORT.replace(REPO_ROOT + '/', '')}; ~/.dsh profiles unchanged: ${meta.realProfilesUnchanged}; run removed: ${meta.runRemoved}`);
const failed = Object.entries(results).filter(([, r]) => r.status === 'FAIL');
process.exit(failed.length ? 1 : 0);
