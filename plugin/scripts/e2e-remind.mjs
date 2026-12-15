// Isolated DSH live check for the M8 reminder engine (SPEC §6.3.3 new-direction part):
//   AC-01  no trigger → Slate adds nothing (first agent request byte-identical with / without
//          Slate after masking host time stamps and the web port; no Slate text in any request;
//          empty reminder log); level "off" with a triggering script → nothing either.
//   AC-24  a stale-check reminder: the request before the notice is a byte-identical prefix of
//          the one that carries it, exactly one Slate notice was added; its provider token cost
//          (gateway replay with and without it) ≤ 140; the following request's cache hit covers
//          it (gateway replay).
//   AC-29  The edit-then-lint turn ends while the session runs, so SPEC §2.11.4 holds it at
//          `agent/turn-stopping` and the notice reaches the model in that same turn (log
//          `delivered`, 0.2.1+); nothing is left for the stopped session. Hence: idle session +
//          "send": delivered in-turn, 0 model requests for 5 s afterwards, not running; "board":
//          the gate still delivers (§2.11.5 only covers sessions that are not running) and the
//          next turn starts with no new notice; "spawn": spawnTakeover on the still-open cause
//          creates a session titled 「接手：…」 with a brief that has no absolute path, lineage.json
//          written; Host restart: nothing undelivered is pending, and the restored session's first
//          request carries the notice exactly once (from its history, not re-injected).
//          active: wake within the budget, then queue.
// The model's own behaviour is random: only what Slate controls is asserted.
// Isolation: temporary DSH_HOME + HOME (live-harness), 127.0.0.1 random port, --no-open, the
// user's ~/.dsh profiles hashed before and after. Usage:
//   PLAYWRIGHT_ENTRY=<playwright/index.mjs> LIVE_RUN_ROOT=<dir outside the repo> node scripts/e2e-remind.mjs [out.json]
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as H from './live-harness.mjs';

const { createRun, removeRun, startModelProxy, profilePatch, makeProfile, packSlate, startWeb, stopProc, makeRepo, launchBrowser, openPage, hashRealProfiles, sleep, HELPER_DIR, freePort, MODEL, MAGPIE_UPSTREAM } = H;
const OUT = process.argv[2] || join(process.cwd(), 'e2e-remind-report.json');
const DECL = /\[Slate auto-reminder, not from the user\]|【Slate 自动提醒，不是用户发的】/;
// E2E_ONLY=ac01,ac24,restart,board,spawn,active runs a subset (default: all).
// E2E_RESTART_REPEAT=N repeats the restart case N times.
const ONLY = new Set((process.env.E2E_ONLY || '').split(',').filter(Boolean));
const want = (id) => ONLY.size === 0 || ONLY.has(id);
const results = { startedAt: new Date().toISOString(), model: MODEL, host: 'DSH 0.2.2-rc.5', profileHashesBefore: hashRealProfiles(), checks: {} };
const save = () => writeFile(OUT, `${JSON.stringify(results, null, 2)}\n`);
const record = (id, ok, detail, evidence = {}) => {
  results.checks[id] = { status: ok ? 'PASS' : 'FAIL', detail, evidence };
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${detail}`);
};
const textOf = (m) => (typeof m?.content === 'string' ? m.content : Array.isArray(m?.content) ? m.content.map((p) => p?.text || '').join('\n') : '');
const HOST_TIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})(?:\[[^\]\\"]+\])?/g;
const HOST_PORT = /(https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])):\d+/g;
const SLATE_STATIC_TOOLS = new Set(['slate_propose', 'slate_record']);
const stripSlateTools = (body) => (body && typeof body === 'object'
  ? { ...body, tools: Array.isArray(body.tools) ? body.tools.filter((t) => !SLATE_STATIC_TOOLS.has(t?.function?.name || t?.name)) : body.tools }
  : body);
const mask = (body) => JSON.stringify(stripSlateTools(body)).replace(HOST_TIME, '<host-time>').replace(HOST_PORT, '$1:<port>');

const run = await createRun('slate-m8-remind');
const procs = [];
let browser = null;
let proxy = null;

async function waitTurnEnd(api, sessionId, { timeoutMs = 180_000, minMs = 1500 } = {}) {
  const t0 = Date.now();
  let quiet = 0;
  await sleep(minMs);
  while (Date.now() - t0 < timeoutMs) {
    const list = await api.invoke('session', 'list', { _request: {} }).catch(() => null);
    const item = (list?.items || []).find((i) => i.sessionId === sessionId);
    if (item && item.running === false) {
      quiet += 1;
      if (quiet >= 2) return true;
    } else quiet = 0;
    await sleep(500);
  }
  return false;
}

/** Replay a recorded request body straight to the gateway; returns its prompt / cache usage. */
function replay(body) {
  const data = Buffer.from(JSON.stringify({ ...body, stream: true, stream_options: { include_usage: true } }));
  return new Promise((done) => {
    const req = http.request({ ...MAGPIE_UPSTREAM, path: '/v1/chat/completions', method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer local-gateway', 'content-length': data.length } }, (res) => {
      let tail = '';
      res.on('data', (c) => (tail = (tail + c).slice(-20000)));
      res.on('end', () => {
        const m = (re) => Number([...tail.matchAll(re)].at(-1)?.[1] ?? NaN);
        done({ prompt: m(/"prompt_tokens"\s*:\s*(\d+)/g), hit: m(/"prompt_cache_hit_tokens"\s*:\s*(\d+)/g), miss: m(/"prompt_cache_miss_tokens"\s*:\s*(\d+)/g) });
      });
    });
    req.on('error', () => done({ prompt: NaN, hit: NaN, miss: NaN }));
    req.end(data);
  });
}

try {
  proxy = await startModelProxy();
  const slateTgz = packSlate(run.dir);
  const repo = join(run.dir, 'remind-app');
  await makeRepo(repo, {
    tests: { 'a.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { a } from '../src/a.js';\ntest('a', () => assert.equal(a, 1));\n" },
    files: {
      'src/a.js': 'export const a = 1;\n',
      'package.json': `${JSON.stringify({ name: 'remind-app', private: true, type: 'module', scripts: { test: 'node --test', lint: 'node --check src/a.js' } }, null, 2)}\n`,
    },
  });
  await makeProfile(run, { name: 'bare', base: 'web', packages: [`link:${HELPER_DIR}`], patch: profilePatch({ proxyPort: proxy.port }) });
  await makeProfile(run, { name: 'slate', base: 'web', packages: [slateTgz, `link:${HELPER_DIR}`], patch: profilePatch({ proxyPort: proxy.port }) });
  browser = await launchBrowser();
  const port = await freePort();

  async function start(profile, slate = null) {
    if (profile === 'slate') await writeFile(join(run.dshHome, 'profiles', 'slate', 'cordis.patch.yml'), profilePatch({ proxyPort: proxy.port, slate }));
    const srv = await startWeb(run, { profile, port });
    procs.push(srv.child);
    const api = await openPage(browser, srv, { locale: 'en' });
    const ws = await api.createWorkspace(repo);
    return { srv, api, wsId: ws.workspaceId || ws.id };
  }
  async function stop(env) {
    await env.api.context.close().catch(() => {});
    await stopProc(env.srv.child);
  }
  const agentReqs = (t0) => proxy.since(t0).filter((r) => r.tools?.length > 0);
  async function say(env, sid, text) {
    await env.api.prompt(sid, text);
    return waitTurnEnd(env.api, sid);
  }
  const PASS_TURN = 'Run the shell command `npm test` and then reply with exactly: ok.';
  const EDIT_LINT_TURN = 'Use the write tool to create the file src/extra.js containing `export const extra = 1;`, then run the shell command `npm run lint`, then reply with exactly: done. Do not run npm test.';
  const CLEAN_TURN = 'Use the write tool to create the file src/clean.js containing `export const clean = 1;`, then run the shell command `npm test`, then reply with exactly: done.';
  const snapSession = async (env, sid) => (await env.api.snapshot()).sessions.find((s) => s.id === sid) || null;
  const noticesIn = (q) => (q?.body?.messages || []).filter((m) => DECL.test(textOf(m))).length;

  // ------------------------------------------------------------------ AC-01
  const firstReq = {};
  if (want('ac01')) for (const profile of ['bare', 'slate']) {
    const env = await start(profile);
    const sid = await env.api.newSession(env.wsId);
    const t0 = Date.now();
    await say(env, sid, CLEAN_TURN);
    const reqs = agentReqs(t0);
    firstReq[profile] = { first: reqs[0], all: reqs, log: profile === 'slate' ? (await env.api.snapshot()).projects.flatMap((p) => p.reminderLog || []) : [] };
    await stop(env);
  }
  if (want('ac01')) {
    const a = firstReq.bare.first;
    const b = firstReq.slate.first;
    const onlyWithout = (a?.tools || []).filter((t) => !(b?.tools || []).includes(t));
    const onlyWith = (b?.tools || []).filter((t) => !(a?.tools || []).includes(t));
    const toolsExact = onlyWithout.length === 0
      && onlyWith.length === 2
      && onlyWith[0] === 'slate_propose'
      && onlyWith[1] === 'slate_record'
      && Boolean(a?.nonSlateToolsSha)
      && a.nonSlateToolsSha === b?.nonSlateToolsSha;
    const same = a && b && toolsExact && mask(a.body) === mask(b.body);
    const slateText = firstReq.slate.all.some((r) => (r.body?.messages || []).some((m) => DECL.test(textOf(m))));
    const ok = same && !slateText && firstReq.slate.log.length === 0;
    record('AC-01 no trigger', ok, `first agent request ${same ? 'identical outside exact 2 static Slate tools' : 'differs'} with / without Slate (host time + port masked, toolDiff=${JSON.stringify({ onlyWithout, onlyWith })}); ${firstReq.slate.all.length} requests with Slate, Slate text in them: ${slateText}; reminder log entries: ${firstReq.slate.log.length}`, { systemSha: [a?.systemSha, b?.systemSha], toolsSha: [a?.toolsSha, b?.toolsSha], nonSlateToolsSha: [a?.nonSlateToolsSha, b?.nonSlateToolsSha], toolDiff: { onlyWithout, onlyWith }, requests: [firstReq.bare.all.length, firstReq.slate.all.length] });
  }
  await save();

  // AC-01 second half: level off + a triggering script.
  if (want('ac01')) {
    const env = await start('slate', { remindLevel: 'off' });
    const sid = await env.api.newSession(env.wsId);
    const t0 = Date.now();
    await say(env, sid, PASS_TURN);
    await say(env, sid, EDIT_LINT_TURN);
    await say(env, sid, 'Reply with exactly: ok-3.');
    const reqs = agentReqs(t0);
    const slateText = reqs.some((r) => (r.body?.messages || []).some((m) => DECL.test(textOf(m))));
    const snap = await env.api.snapshot();
    const log = snap.projects.flatMap((p) => p.reminderLog || []);
    record('AC-01 level off', !slateText && log.length === 0 && snap.settings.remind.enabled === false, `a script that would trigger a stale check: ${reqs.length} requests, Slate text in them: ${slateText}; reminder log: ${log.length}; settings.remind.level=${snap.settings.remind.level}`);
    await stop(env);
  }
  await save();

  // ------------------------------------------------------------------ AC-24 + AC-29 send / restart
  const pendingFile = join(run.dshHome, 'storages', 'dsh-slate', 'v3', 'state', 'remind', 'pending.json');
  const pendingOf = async (sid) => (JSON.parse(await readFile(pendingFile, 'utf8').catch(() => '{}')).sessions || {})[sid]?.map((e) => ({ kind: e.kind, state: e.state, attempt: e.attempt })) || [];
  if (want('ac24')) {
    let env = await start('slate', {});
    const sid = await env.api.newSession(env.wsId);
    await say(env, sid, PASS_TURN);
    const t2 = Date.now();
    await say(env, sid, EDIT_LINT_TURN);
    const turn2 = agentReqs(t2);
    const row = await snapSession(env, sid);
    const reminder = row?.reminder;
    // AC-29: inject only; nothing runs for 5 s
    const tIdle = Date.now();
    await sleep(5000);
    const idleReqs = proxy.since(tIdle).length;
    const list = await env.api.invoke('session', 'list', { _request: {} });
    const running = (list.items || []).find((i) => i.sessionId === sid)?.running;
    // stale when the model ran the lint as told, gap when it skipped it: either way a reminder.
    // SPEC §2.11.4: held at turn-stopping and delivered in the same turn (not queued for later).
    const inTurn = turn2.some((q) => noticesIn(q) > 0);
    record('AC-29 send (idle)', ['stale', 'gap'].includes(reminder?.kind) && reminder.delivery === 'delivered' && inTurn && idleReqs === 0 && running === false, `reminder ${reminder ? `${reminder.kind}/${reminder.delivery}` : 'missing'} (expected delivered by the turn-stopping gate); notice in the same turn's requests: ${inTurn}; model requests in the 5 s after: ${idleReqs}; session running: ${running}`, { reminder });
    const t3 = Date.now();
    await say(env, sid, 'Reply with exactly: ok-3.');
    const turn3 = agentReqs(t3);
    const t4 = Date.now();
    await say(env, sid, 'Reply with exactly: ok-4.');
    const turn4 = agentReqs(t4);
    // The gate injects after the model's last reply: the notice first appears in a turn-2
    // request; the one before it is the reference prefix, the one after shows the cache hit.
    const seq = [...turn2, ...turn3, ...turn4];
    const k = seq.findIndex((q) => noticesIn(q) > 0);
    const prev = k > 0 ? seq[k - 1] : null;
    const next = k >= 0 ? seq[k] : null;
    const following = k >= 0 ? seq[k + 1] : null;
    const pm = prev?.body?.messages || [];
    const nm = next?.body?.messages || [];
    let prefix = pm.length > 0 && nm.length > pm.length;
    for (let i = 0; prefix && i < pm.length; i++) if (JSON.stringify(pm[i]) !== JSON.stringify(nm[i])) prefix = false;
    const sameTools = Boolean(prev && next && prev.toolsSha === next.toolsSha && prev.systemSha === next.systemSha);
    const added = nm.slice(pm.length);
    const noticeIdx = nm.findIndex((m) => DECL.test(textOf(m)));
    const notices = noticesIn(next);
    const withoutNotice = next ? { ...next.body, messages: nm.filter((_m, i) => i !== noticeIdx) } : null;
    const rWithout = withoutNotice ? await replay(withoutNotice) : { prompt: NaN, hit: NaN };
    const rWith = next ? await replay(next.body) : { prompt: NaN, hit: NaN };
    const rAfter = following ? await replay(following.body) : { prompt: NaN, hit: NaN };
    const delta = rWith.prompt - rWithout.prompt;
    const cacheCovers = Number.isFinite(rAfter.hit) && rAfter.hit >= rWith.prompt - 128;
    const after = await snapSession(env, sid);
    record('AC-24', k >= 0 && k < turn2.length && prefix && sameTools && notices === 1 && noticeIdx >= pm.length && delta > 0 && delta <= 140 && cacheCovers, `notice first seen in request ${k} (turn 2 has ${turn2.length}); request before it is a byte-identical prefix: ${prefix} (system + tools same: ${sameTools}); added ${added.length} messages (${added.map((m) => m.role).join(',')}), Slate notices: ${notices} at index ${noticeIdx}; notice costs ${delta} provider tokens (replay ${rWith.prompt} vs ${rWithout.prompt}); following request cache hit ${rAfter.hit}/${rAfter.prompt} (covers the notice: ${cacheCovers}); log delivery now ${after?.reminder?.delivery}`, { replay: { with: rWith, without: rWithout, after: rAfter } });
    await save();

    await stop(env);
  }
  await save();

  // ------------------------------------------------------------------ AC-29 restart (P23)
  // The gate delivers the reminder in its own turn, so nothing undelivered is pending at the
  // stop; after the restart the notice must reach the model exactly once (it is already in the
  // session's history) — a re-inject of a delivered entry would make it two. Re-injecting a
  // still-queued entry is unit-tested (remind-deliver). E2E_RESTART_REPEAT runs the case N
  // times, each with a fresh session and a fresh restart.
  if (want('restart')) {
    const repeat = Math.max(1, Number(process.env.E2E_RESTART_REPEAT) || 1);
    const runs = [];
    let env = await start('slate', {});
    for (let i = 0; i < repeat; i += 1) {
      const sidR = await env.api.newSession(env.wsId);
      await say(env, sidR, PASS_TURN);
      await say(env, sidR, EDIT_LINT_TURN.replace('src/extra.js', `src/extra-r${i}.js`).replace('extra = 1', `extraR${i} = ${i}`));
      const queued = (await snapSession(env, sidR))?.reminder;
      const pendingBefore = await pendingOf(sidR);
      await stop(env);
      const pendingStopped = await pendingOf(sidR);
      env = await start('slate', {});
      const tR = Date.now();
      await say(env, sidR, 'Reply with exactly: after-restart.');
      const restartReq = agentReqs(tR)[0];
      const restored = (restartReq?.body?.messages || []).filter((m) => DECL.test(textOf(m))).length;
      const afterRestart = await snapSession(env, sidR);
      const pendingAfter = await pendingOf(sidR);
      const undelivered = pendingBefore.filter((e) => e.state === 'queued' || e.state === 'injected').length;
      const ok = ['stale', 'gap'].includes(queued?.kind) && queued?.delivery === 'delivered' && undelivered === 0 && restored === 1;
      runs.push({ i, ok, queued: queued && `${queued.kind}/${queued.delivery}`, restored, after: afterRestart?.reminder?.delivery, pendingBefore, pendingStopped, pendingAfter });
      console.log(`restart #${i + 1}: ${ok ? 'ok' : 'FAIL'} queued ${queued?.kind}/${queued?.delivery}; notices in the first request after restore: ${restored}; log after: ${afterRestart?.reminder?.delivery}; pending ${JSON.stringify(pendingBefore)} → ${JSON.stringify(pendingStopped)} → ${JSON.stringify(pendingAfter)}`);
    }
    await stop(env);
    const passed = runs.filter((r) => r.ok).length;
    record('AC-29 restart re-inject', passed === runs.length, `${passed}/${runs.length} restarts: the reminder was delivered in-turn before the stop, nothing undelivered was pending, and the first request after the restore carries it exactly once`, { runs });
  }
  await save();

  // ------------------------------------------------------------------ AC-29 board
  if (want('board')) {
    const env = await start('slate', { otherSessionAction: 'board' });
    const sid = await env.api.newSession(env.wsId);
    await say(env, sid, PASS_TURN);
    await say(env, sid, EDIT_LINT_TURN);
    const r = (await snapSession(env, sid))?.reminder;
    const history = noticesIn(agentReqs(0).filter((q) => q.body?.messages?.length).at(-1));
    const t3 = Date.now();
    await say(env, sid, 'Reply with exactly: ok-3.');
    // "board" applies to sessions that are not running (§2.11.5): the in-turn gate still
    // delivers, but nothing is queued for the stopped session, so the next turn's first
    // request has no notice beyond the one already in its history.
    const firstNext = noticesIn(agentReqs(t3)[0]);
    const carried = firstNext > history;
    record('AC-29 board', r?.delivery === 'delivered' && history === 1 && !carried, `reminder ${r?.kind}/${r?.delivery} (gate, in-turn); notices in the history ${history}, in the next turn's first request ${firstNext}; a new one carried: ${carried}`);
    await stop(env);
  }
  await save();

  // ------------------------------------------------------------------ AC-29 spawn (take-over)
  if (want('spawn')) {
    const env = await start('slate', { otherSessionAction: 'spawn' });
    const sid = await env.api.newSession(env.wsId);
    await say(env, sid, PASS_TURN);
    await say(env, sid, EDIT_LINT_TURN);
    const r = (await snapSession(env, sid))?.reminder;
    const before = await snapSession(env, sid);
    const t0 = Date.now();
    const res = await env.api.slate('spawnTakeover', { sessionId: sid, causeId: r?.causeId });
    const child = res.ok ? res.value.sessionId : '';
    if (child) await waitTurnEnd(env.api, child);
    const list = await env.api.invoke('session', 'list', { _request: {} });
    const item = (list.items || []).find((i) => i.sessionId === child);
    const title = item?.projections?.values?.title || '';
    const briefReq = proxy.since(t0).filter((q) => q.tools?.length > 0)[0];
    const brief = briefReq ? textOf((briefReq.body.messages || []).filter((m) => m.role === 'user' && /先确认现状|Check the current state/.test(textOf(m))).at(-1)) : '';
    const lineage = JSON.parse(await readFile(join(run.dshHome, 'storages', 'dsh-slate', 'v3', 'state', 'remind', 'lineage.json'), 'utf8').catch(() => '{}'));
    const edge = (lineage.edges || []).find((e) => e.child === child && e.parent === sid);
    const expectTitle = `Take over: ${before?.title || ''}`;
    // The gate delivered it in-turn; "spawn" only adds the take-over button for the open cause.
    const ok = res.ok && r?.delivery === 'delivered' && Boolean(item) && title === expectTitle && brief && !brief.includes(run.dir) && !brief.includes(repo) && Boolean(edge) && !item.parentSessionId;
    record('AC-29 spawn', ok, `delivery before the click: ${r?.delivery}; spawnTakeover ${res.ok ? 'ok' : JSON.stringify(res.error)}; new session title "${title}" (expected "${expectTitle}"); brief found: ${Boolean(brief)}, absolute path in it: ${brief.includes(run.dir)}; lineage edge: ${Boolean(edge)}; not a fork (no parent): ${!item?.parentSessionId}`, { title, briefHead: brief.slice(0, 200) });
    await stop(env);
  }
  await save();

  // ------------------------------------------------------------------ AC-29 active: wake within budget, then queue
  // A woken turn starts from the reminder itself: in its requests the last user message
  // (runtime-context snapshots aside) is a Slate notice. Prompted turns end in the prompt.
  if (want('active')) {
    const env = await start('slate', { remindLevel: 'active' });
    const sid = await env.api.newSession(env.wsId);
    const isCtx = (m) => /^<system-reminder>/.test(textOf(m).trimStart());
    const wokenTurns = (reqs) => {
      const starts = new Set();
      for (const q of reqs) {
        const msgs = q.body?.messages || [];
        let i = msgs.length - 1;
        while (i >= 0 && !(msgs[i].role === 'user' && !isCtx(msgs[i]))) i -= 1;
        if (i >= 0 && DECL.test(textOf(msgs[i]))) starts.add(i);
      }
      return starts.size;
    };
    await say(env, sid, PASS_TURN);
    const tA = Date.now();
    await say(env, sid, EDIT_LINT_TURN);
    await sleep(8000);
    await waitTurnEnd(env.api, sid);
    const woke = wokenTurns(agentReqs(tA));
    const first = (await snapSession(env, sid))?.reminder;
    const tB = Date.now();
    await say(env, sid, EDIT_LINT_TURN.replace('src/extra.js', 'src/extra3.js').replace('extra = 1', 'extra3 = 3'));
    await sleep(6000);
    await waitTurnEnd(env.api, sid);
    const again = wokenTurns(agentReqs(tB));
    const r = (await snapSession(env, sid))?.reminder;
    record('AC-29 active wake + budget', woke === 1 && again === 0, `first stale check: ${woke} turn(s) started by the reminder itself (entry ${first?.kind}/${first?.delivery}); a second problem within 6 h: ${again} woken turn(s) (latest entry ${r?.kind}/${r?.delivery}, attempt ${r?.attempt})`, { first, latest: r });
    await stop(env);
  }
  await save();
} catch (error) {
  results.error = String(error?.stack || error).slice(0, 3000);
  console.log('ERROR', error);
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const p of procs) await stopProc(p).catch(() => {});
  // The model proxy's LISTEN socket kept the process alive after the report was saved.
  if (proxy) await proxy.close().catch(() => {});
  results.profileHashesAfter = hashRealProfiles();
  results.profilesUnchanged = JSON.stringify(results.profileHashesBefore) === JSON.stringify(results.profileHashesAfter);
  results.runDirRemoved = await removeRun(run);
  results.finishedAt = new Date().toISOString();
  await save();
  console.log('saved', OUT, 'profiles unchanged:', results.profilesUnchanged, 'run dir removed:', results.runDirRemoved);
  const failed = Object.values(results.checks).filter((c) => c.status !== 'PASS').length;
  process.exitCode = results.error || failed || !results.profilesUnchanged ? 1 : 0;
}
