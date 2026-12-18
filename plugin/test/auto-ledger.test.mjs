/**
 * 0.3.2 ④ 边聊边记 (auto ledger): cue gate, planner, validation, apply/undo through the engine,
 * Mem0 supersede only when the old memory was saved to Mem0, and the Slate-only path.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSlateEngine } from '../index.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import {
  applyLedgerOps,
  bigramCoverage,
  classifyLedgerCue,
  createTurnEndLedgerQueue,
  ledgerMemoryId,
  planLedgerOps,
  planLedgerOpsDeterministic,
  prefilterLedgerText,
  replaceMatch,
  undoLedgerActivity,
  validateLedgerOps,
} from '../src/ledger/auto-ledger.js';

function makeHarness(tmpDir, { workspaces = [], mem0Sync = null } = {}) {
  let t = 1_800_000_000_000;
  const emitted = [];
  const services = {
    workspaceRegistry: { list: () => workspaces },
    ...(mem0Sync ? { mem0Sync } : {}),
  };
  const ctx = {
    get: (name) => services[name],
    on: () => () => {},
    emit: (name, payload) => emitted.push({ name, payload }),
  };
  const engine = createSlateEngine(ctx, {
    dshHome: join(tmpDir, 'dsh-home'),
    getSettings: () => ({ ...DEFAULT_SETTINGS }),
    now: () => t,
    setTimer: () => null,
  });
  engine.mountHooks(ctx);
  return { engine, emitted, advance(ms) { t += ms; }, close() { engine.dispose(); } };
}

const tick = () => new Promise((r) => setImmediate(r));

async function setupProject(h, dir, name = 'pocket-ledger') {
  const repo = join(dir, name);
  mkdirSync(repo, { recursive: true });
  await h.engine.managedStore.preloadAll();
  const id = await h.engine.identity.resolveCwd(repo, { sessionId: 'sess-1' });
  await h.engine.managedStore.ensureProject(id.projectId, { name, repoRoot: repo });
  const rec = h.engine.index.ensure('sess-1');
  Object.assign(rec, { projectId: id.projectId, cwd: repo, listTitle: 'Orders API', turn: 3, live: true, lastEventAt: 1_800_000_000_000 });
  return id.projectId;
}

test('auto-ledger cue gate: questions, chit-chat, pastes and code never plan anything', () => {
  for (const t of ['要不要改成 cursor？', '为什么这里报错', 'should we switch to pnpm', 'can you check the logs', '好的谢谢', '继续', 'ok']) {
    assert.ok(classifyLedgerCue(t).skip, `skips: ${t}`);
  }
  assert.equal(classifyLedgerCue('x'.repeat(700)).skip, 'too-long');
  assert.equal(classifyLedgerCue('```\n// 以后都按 cursor 分页\n```').skip, 'too-short');
  assert.deepEqual(classifyLedgerCue('以后都按 cursor 分页').cues, { rule: true, replace: false, todo: false, done: false });
  assert.equal(classifyLedgerCue('回头要补 CSV 导出的单测').cues.todo, true);
  assert.equal(classifyLedgerCue('CSV 导出做完了').cues.done, true);
  assert.equal(classifyLedgerCue('分页改成 cursor，不用 offset 了').cues.replace, true);
});

test('auto-ledger deterministic planner and validation', () => {
  const memories = [{ id: 'u.old', text: '订单列表用 offset 分页', active: true }];
  const todos = [{ id: 'td_1', text: '补齐 CSV 导出', done: false }, { id: 'td_2', text: '已完成的旧事项', done: true }];
  const p = (text) => {
    const cls = classifyLedgerCue(text);
    return validateLedgerOps(planLedgerOpsDeterministic({ text: cls.text, cues: cls.cues, memories, todos }), { memories, todos });
  };
  assert.deepEqual(p('以后都按 cursor 分页'), [{ op: 'add_memory', text: '按 cursor 分页' }]);
  assert.deepEqual(p('以后接口错误都返回 problem+json'), [{ op: 'add_memory', text: '接口错误都返回 problem+json' }], 'subject between 以后 and 都');
  assert.ok(classifyLedgerCue('这个以后再说吧').skip, 'no 都/一律 after 以后: not an agreement');
  assert.deepEqual(p('分页改成 cursor 方式，不用 offset 了'), [{ op: 'replace_memory', oldId: 'u.old', text: '分页改成 cursor 方式，不用 offset 了' }]);
  assert.deepEqual(p('回头要补一下 CSV 导出的单测'), [{ op: 'add_todo', text: '补一下 CSV 导出的单测' }]);
  assert.deepEqual(p('CSV 导出做完了'), [{ op: 'done_todo', todoId: 'td_1' }]);
  assert.deepEqual(p('登录页做完了'), [], 'done without a matching open todo is ignored');
  // 「核对完了 / 检查完了 / 看完了」 confirm a matching todo; chit-chat with no matching todo changes nothing.
  for (const line of ['CSV 导出核对完了', 'CSV 导出检查完了', 'CSV 导出我看完了', 'CSV 导出验证过了']) {
    assert.equal(classifyLedgerCue(line).cues.done, true, line);
    assert.deepEqual(p(line), [{ op: 'done_todo', todoId: 'td_1' }], line);
  }
  assert.deepEqual(p('昨天那部电影看完了'), [], 'chit-chat is not a done');
  for (const line of ['CSV 导出还没核对完了', 'CSV 导出检查完了，发现两个问题', 'CSV 导出绝对完了', 'I have checked CSV export but it is broken']) {
    const cls = classifyLedgerCue(line);
    assert.ok(cls.skip || !cls.cues.done, `not a confirmation: ${line}`);
  }
  assert.ok(classifyLedgerCue('今天天气不错').skip, 'plain chit-chat is skipped before any model call');

  // A bare 「看完了 / 搞定了 / 做完了 / done」 passes the length gate and, with exactly one open todo, confirms it.
  const oneTodo = [{ id: 'td_1', text: '补齐 CSV 导出', done: false }];
  const pOne = (text, list = oneTodo) => {
    const cls = classifyLedgerCue(text);
    return cls.skip ? cls.skip : validateLedgerOps(planLedgerOpsDeterministic({ text: cls.text, cues: cls.cues, memories, todos: list }), { memories, todos: list });
  };
  for (const line of ['看完了', '搞定了', '做完了', '搞定', 'done', 'Done.', '好的，看完了', 'all done!']) {
    assert.deepEqual(classifyLedgerCue(line).cues, { rule: false, replace: false, todo: false, done: true }, line);
    assert.deepEqual(pOne(line), [{ op: 'done_todo', todoId: 'td_1' }], line);
  }
  const twoTodos = [...oneTodo, { id: 'td_3', text: '写迁移脚本', done: false }];
  assert.deepEqual(pOne('看完了', twoTodos), [], 'a bare confirmation with two open todos guesses nothing');
  assert.deepEqual(pOne('看完了', []), [], 'no open todo: nothing to confirm');
  for (const line of ['好的', '嗯', 'ok', 'OK!', '好', '收到', '还没看完', 'not done']) {
    const cls = classifyLedgerCue(line);
    assert.ok(cls.skip || !cls.cues.done, `short chit-chat is not a done: ${line}`);
    assert.ok(cls.skip, `short chit-chat is skipped: ${line}`);
  }
  assert.ok(bigramCoverage('补齐 CSV 导出', 'CSV 导出做完了') >= 0.5);

  // Model output is never trusted blindly.
  const ops = validateLedgerOps([
    { op: 'replace_memory', oldId: 'u.missing', text: '用 cursor 分页' },
    { op: 'done_todo', todoId: 'td_2' },
    { op: 'add_memory', text: '订单列表用 offset 分页' },
    { op: 'add_memory', text: '低置信度条目', confidence: 0.4 },
    { op: 'add_todo', text: 'a' },
    { op: 'add_todo', text: '写迁移脚本' },
    { op: 'add_todo', text: '补接口文档' },
    { op: 'add_todo', text: '整理发布说明' },
    { op: 'add_todo', text: '第四条超出上限' },
  ], { memories, todos });
  assert.deepEqual(ops.map((o) => o.text), ['写迁移脚本', '补接口文档', '整理发布说明'], 'invalid ids, duplicates, low confidence and >3 ops are dropped');
  assert.deepEqual(validateLedgerOps([{ op: 'add_todo', text: '写迁移脚本' }], { memories, todos, overallConfidence: 0.5 }), []);
});

test('auto-ledger planner: zero model calls without a model, chat skipped before planning', async () => {
  const r1 = await planLedgerOps({ text: '好的谢谢', memories: [], todos: [] });
  assert.equal(r1.llmCalls, 0);
  assert.equal(r1.skip, 'ack');
  const r2 = await planLedgerOps({ ctx: { get: () => undefined }, text: '以后都按 cursor 分页', memories: [], todos: [] });
  assert.equal(r2.llmCalls, 0);
  assert.equal(r2.planner, 'rules');
  assert.equal(r2.ops.length, 1);
});

test('auto-ledger engine: add / replace (Mem0 supersede) / todo / done, per-item undo and the 边聊边记 switch', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-autoledger-'));
  const promoteCalls = [];
  const mem0Sync = {
    version: 1,
    available: () => true,
    async promoteRule(payload) {
      promoteCalls.push(payload);
      return { ok: true, event: 'ADD', id: `mem0-${promoteCalls.length}` };
    },
  };
  const h = makeHarness(dir, { mem0Sync });
  try {
    const pid = await setupProject(h, dir);
    const run = (text, entry = null) => h.engine.ledgerHooks.onUserText('sess-1', text, entry);

    // Chit-chat: nothing recorded.
    assert.deepEqual(await run('好的，谢谢'), []);

    // New agreement.
    const [addAct] = await run('以后都按 cursor 分页', { id: 'm1' });
    assert.equal(addAct.kind, 'add_memory');
    let ov = await h.engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
    let mem = ov.v3Ledger.memories.find((m) => m.text === '按 cursor 分页');
    assert.ok(mem, 'auto memory visible');
    assert.equal(mem.auto, true);
    assert.equal(mem.sessionId, 'sess-1');
    assert.equal(mem.activity.kind, 'add_memory');
    assert.equal(ov.v3Ledger.autoLedger.enabled, true);
    assert.ok(ov.v3Ledger.autoLedger.seq >= 1);
    assert.equal(ov.v3Ledger.autoLedger.latest.id, addAct.id);

    // Same host entry delivered twice lands once.
    assert.deepEqual(await run('以后都按 cursor 分页', { id: 'm1' }), []);

    // Save to Mem0, then change our mind -> old stopped and replaced. Without a model the fallback
    // planner made this replace, so Mem0 is not told (a guessed replace must not retire a global entry).
    const prom = await h.engine.endpoints.promoteLedgerMemory({ projectId: pid, memoryId: mem.id, confirmedByUser: true });
    assert.equal(prom.ok, true);
    const before = h.emitted.length;
    const [repAct] = await run('分页改成 keyset 方式，不按 cursor 了', { id: 'm2' });
    await tick();
    assert.equal(repAct.kind, 'replace_memory');
    assert.equal(repAct.oldId, mem.id);
    assert.ok(!repAct.mem0Superseded);
    const sup = h.emitted.slice(before).filter((e) => e.name === 'slate/decision-superseded');
    assert.equal(sup.length, 0, 'fallback replace sends no decision-superseded event');
    ov = await h.engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
    assert.equal(ov.v3Ledger.memories.some((m) => m.id === mem.id), false, 'old memory no longer listed');
    const repl = ov.v3Ledger.memories.find((m) => m.id === repAct.targetId);
    assert.equal(repl.activity.kind, 'replace_memory');
    assert.equal(repl.activity.oldText, '按 cursor 分页');
    assert.ok(!repl.activity.mem0Superseded);
    const stateAfterReplace = await h.engine.managedStore.readProject(pid);
    const oldRule = stateAfterReplace.rules.find((r) => r.id === mem.id);
    assert.equal(oldRule.active, false, 'old memory kept as stopped history');
    assert.equal(oldRule.replacedBy, repAct.targetId);

    // Undo the replacement: new one gone, old one back; Mem0 was never told, so nothing to restore.
    const promoteBefore = promoteCalls.length;
    const undoRep = await h.engine.endpoints.undoLedgerActivity({ projectId: pid, activityId: repAct.id });
    assert.equal(undoRep.ok, true);
    assert.equal(undoRep.kind, 'replace_memory');
    assert.equal(undoRep.mem0Restored, false);
    assert.equal(promoteCalls.length, promoteBefore);
    assert.ok(undoRep.overlayState.v3Ledger.memories.some((m) => m.id === mem.id && m.global === true));
    assert.equal(undoRep.overlayState.v3Ledger.memories.some((m) => m.id === repAct.targetId), false);
    assert.equal((await h.engine.endpoints.undoLedgerActivity({ projectId: pid, activityId: repAct.id })).reason, 'already-undone');

    // Todo added, then confirmed done; both revertible.
    const [todoAct] = await run('回头要补一下 CSV 导出的单测', { id: 'm3' });
    assert.equal(todoAct.kind, 'add_todo');
    ov = await h.engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
    const td = ov.v3Ledger.todos.find((x) => x.id === todoAct.targetId);
    assert.equal(td.auto, true);
    const [doneAct] = await run('CSV 导出的单测补好了', { id: 'm4' });
    assert.equal(doneAct.kind, 'done_todo');
    ov = await h.engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
    const tdDone = ov.v3Ledger.todos.find((x) => x.id === todoAct.targetId);
    assert.equal(tdDone.done, true);
    assert.equal(tdDone.autoDone, true);
    assert.equal(tdDone.activity.kind, 'done_todo');
    const undoDone = await h.engine.endpoints.undoLedgerActivity({ projectId: pid, activityId: doneAct.id });
    assert.equal(undoDone.overlayState.v3Ledger.todos.find((x) => x.id === todoAct.targetId).done, false);
    const undoTodo = await h.engine.endpoints.undoLedgerActivity({ projectId: pid, activityId: todoAct.id });
    assert.equal(undoTodo.overlayState.v3Ledger.todos.some((x) => x.id === todoAct.targetId), false);

    // Undo a plain add.
    const undoAdd = await h.engine.endpoints.undoLedgerActivity({ projectId: pid, activityId: addAct.id });
    assert.equal(undoAdd.ok, true);

    // Switch off: nothing is recorded; the choice survives a restart (Slate-owned prefs file).
    const off = await h.engine.endpoints.setAutoLedger({ enabled: false });
    assert.equal(off.enabled, false);
    assert.deepEqual(await run('以后都用 pnpm', { id: 'm5' }), []);
    ov = await h.engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
    assert.equal(ov.v3Ledger.autoLedger.enabled, false);
    await assert.rejects(() => h.engine.endpoints.setAutoLedger({ enabled: 'yes' }));
  } finally {
    h.close();
    rmSync(dir, { recursive: true, force: true });
  }
  const h2 = makeHarness(dir);
  try {
    await h2.engine.managedStore.preloadAll();
    assert.equal(h2.engine.managedStore.getPrefsSync().autoLedger, true, 'fresh home defaults to on');
  } finally {
    h2.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('auto-ledger Slate only: replace never emits Mem0 events and the view shows no expired hint', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-autoledger-solo-'));
  const h = makeHarness(dir);
  try {
    const pid = await setupProject(h, dir, 'solo-proj');
    await h.engine.ledgerHooks.onUserText('sess-1', '以后都用 offset 分页', { id: 's1' });
    const [rep] = await h.engine.ledgerHooks.onUserText('sess-1', '分页改成 cursor，不用 offset 了', { id: 's2' });
    await tick();
    assert.equal(rep.kind, 'replace_memory');
    assert.equal(rep.mem0Superseded, undefined);
    assert.equal(h.emitted.filter((e) => e.name === 'slate/decision-superseded').length, 0);
    const ov = await h.engine.endpoints.getOverlayState({ projectId: pid, sessionId: 'sess-1' });
    assert.equal(ov.v3Ledger.trioActive, false);
    const m = ov.v3Ledger.memories.find((x) => x.id === rep.targetId);
    assert.equal(m.activity.mem0Superseded, undefined);
    assert.equal(m.global, false);
  } finally {
    h.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('auto-ledger fallback planner: no sentence-leading cue, no guess; short letter pairs never match a replace', () => {
  // Whole words, not letter pairs: jest vs vitest share nothing.
  assert.equal(replaceMatch('用 jest 跑测试', 'vitest').shared, 0);
  const memories = [{ id: 'u.jest', text: '测试用 jest', active: true }];
  const plan = (text) => planLedgerOpsDeterministic({ text, cues: classifyLedgerCue(text).cues, memories, todos: [] });
  assert.deepEqual(plan('把构建工具改成 vite'), [], 'a change cue alone matches no memory');
  assert.deepEqual(plan('这个页面以后都用 cursor 分页'), [], 'a rule cue mid-sentence is not a new memory');
  assert.deepEqual(plan('先看下日志，回头再说'), [], 'a todo cue mid-sentence is not a todo');
  const ops = plan('测试改成用 vitest 跑，不用 jest 了');
  assert.equal(ops.length, 1);
  assert.equal(ops[0].op, 'replace_memory');
  assert.equal(ops[0].oldId, 'u.jest');
});

test('auto-ledger apply: same text as a stopped memory gets a new id, so undo keeps the old history', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-autoledger-id-'));
  const h = makeHarness(dir);
  try {
    const pid = await setupProject(h, dir);
    const store = h.engine.managedStore;
    const baseId = ledgerMemoryId('按 cursor 分页');
    await store.addRule(pid, { id: baseId, text: '按 cursor 分页', active: false, source: 'auto' });
    const [act] = await applyLedgerOps({ managedStore: store, projectId: pid, sessionId: 'sess-1', ops: [{ op: 'add_memory', text: '按 cursor 分页' }] });
    assert.equal(act.targetId, `${baseId}.2`);
    const undo = await undoLedgerActivity({ managedStore: store, projectId: pid, activityId: act.id });
    assert.equal(undo.ok, true);
    const rules = (await store.readProject(pid)).rules;
    assert.ok(rules.some((r) => r.id === baseId), 'old stopped memory still there');
    assert.equal(rules.some((r) => r.id === `${baseId}.2`), false);
  } finally {
    h.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('auto-ledger apply: a model replace of a Mem0-saved memory tells Mem0, and undo restores it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-autoledger-mem0-'));
  const h = makeHarness(dir);
  try {
    const pid = await setupProject(h, dir);
    const store = h.engine.managedStore;
    await store.addRule(pid, { id: 'u.old', text: '按 cursor 分页', active: true, source: 'auto' });
    const superseded = [];
    const repromoted = [];
    const deps = {
      isPromoted: (_p, id) => id === 'u.old',
      emitSuperseded: (_p, id) => { superseded.push(id); return true; },
      repromote: async (_p, id) => { repromoted.push(id); return true; },
    };
    // A fallback replace never touches Mem0.
    const [fb] = await applyLedgerOps({ managedStore: store, projectId: pid, ops: [{ op: 'replace_memory', oldId: 'u.old', text: '按 keyset 分页', fallback: true }], deps });
    assert.ok(!fb.mem0Superseded);
    assert.deepEqual(superseded, []);
    const u1 = await undoLedgerActivity({ managedStore: store, projectId: pid, activityId: fb.id, deps });
    assert.equal(u1.ok, true);
    assert.deepEqual(repromoted, [], 'nothing to restore when Mem0 was never told');

    const [act] = await applyLedgerOps({ managedStore: store, projectId: pid, ops: [{ op: 'replace_memory', oldId: 'u.old', text: '按 keyset 分页' }], deps });
    assert.equal(act.mem0Superseded, true);
    assert.deepEqual(superseded, ['u.old']);
    const u2 = await undoLedgerActivity({ managedStore: store, projectId: pid, activityId: act.id, deps });
    assert.equal(u2.ok, true);
    assert.deepEqual(repromoted, ['u.old']);
    const old = (await store.readProject(pid)).rules.find((r) => r.id === 'u.old');
    assert.equal(old.active, true);
  } finally {
    h.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

// A custom HTTPS decision model answered by a mock fetch: the model's verdict is what gets recorded.
const MODEL_SETTINGS = { learnDecisionBaseUrl: 'https://decision.example.com/v1', learnDecisionModel: 'decision-1', learnDecisionApiKey: 'k' };
function mockModel(answer) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    const text = body.messages.at(-1).content.split('User message (redacted):\n')[1] || '';
    calls.push(text);
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify(answer(text)) } }] }) };
  };
  return { calls, fetchImpl };
}
const NO_HOST = { get: () => undefined };

test('auto-ledger prefilter: only acknowledgements, commands, code and empty lines are skipped', () => {
  for (const t of ['', '   ', '好的', '好的谢谢', '嗯嗯', 'ok', 'OK!', '收到', '谢谢', 'thanks', 'got it', '继续', '👍', '```\nconst a = 1;\n```', '/recap', '  /compact now']) {
    assert.ok(prefilterLedgerText(t).skip, `skipped: ${JSON.stringify(t)}`);
  }
  for (const t of [
    '先记一下，明天要补 CSV 导出的单测',
    '周五前要核对订单接口的分页',
    '要不要改成 cursor？',
    '明天天气不错',
    'remind me to update the changelog',
    'by Friday we need the export fixed',
    '看完了',
    '好的，看完了',
    '/src/app.js 以后别改了',
    '/Users/me/notes.md 里的规则以后都按这个来',
  ]) {
    assert.equal(prefilterLedgerText(t).skip, undefined, `goes to the model: ${t}`);
  }
});

test('auto-ledger with a model: dated todos reach the model, chit-chat stays unrecorded, one call per message', async () => {
  const { calls, fetchImpl } = mockModel((text) => {
    if (/补 CSV/.test(text)) return { ops: [{ op: 'add_todo', text: '补 CSV 导出的单测' }], confidence: 0.9 };
    if (/核对/.test(text)) return { ops: [{ op: 'add_todo', text: '核对订单接口的分页' }], confidence: 0.9 };
    return { ops: [], confidence: 1 };
  });
  const plan = (text) => planLedgerOps({ ctx: NO_HOST, settings: MODEL_SETTINGS, text, memories: [], todos: [], env: {}, fetchImpl });
  const a = await plan('先记一下，明天要补 CSV 导出的单测');
  assert.deepEqual(a.ops, [{ op: 'add_todo', text: '补 CSV 导出的单测' }]);
  assert.equal(a.planner, 'model');
  assert.equal(a.llmCalls, 1);
  const b = await plan('周五前要核对订单接口的分页');
  assert.deepEqual(b.ops, [{ op: 'add_todo', text: '核对订单接口的分页' }]);
  const c = await plan('明天天气不错');
  assert.deepEqual(c.ops, [], 'the model says chit-chat: nothing recorded');
  assert.equal(c.llmCalls, 1);
  const q = await plan('要不要改成 cursor？');
  assert.deepEqual(q.ops, []);
  assert.equal(q.llmCalls, 1, 'questions are not stopped by the prefilter');
  const ack = await plan('好的');
  assert.equal(ack.llmCalls, 0, 'acknowledgements never reach the model');
  assert.equal(calls.length, 4);
});

test('auto-ledger without a model: the keyword fallback catches dated todos and skips chit-chat', async () => {
  const plan = (text) => planLedgerOps({ text, memories: [], todos: [], useModel: false });
  const cases = [
    ['先记一下，明天要补 CSV 导出的单测', '补 CSV 导出的单测'],
    ['周五前要核对订单接口的分页', '核对订单接口的分页'],
    ['下周要整理发布说明', '整理发布说明'],
    ['别忘了更新 README 截图', '更新 README 截图'],
    ['remind me to update the changelog', 'update the changelog'],
  ];
  for (const [line, want] of cases) {
    const r = await plan(line);
    assert.equal(r.llmCalls, 0);
    assert.deepEqual(r.ops.map((o) => [o.op, o.text]), [['add_todo', want]], line);
  }
  for (const line of ['tomorrow I need to rerun the export job', 'by Friday the export must be fixed']) {
    assert.equal(classifyLedgerCue(line).cues?.todo, true, line);
  }
  for (const line of ['明天天气不错', '要不要明天再补单测？', '今天天气不错']) {
    const r = await plan(line);
    assert.deepEqual(r.ops, [], line);
  }
});

test('auto-ledger turn-end queue: waits for the reply, one run per turn, a line seen twice is judged once', async () => {
  const runs = [];
  const timers = [];
  const q = createTurnEndLedgerQueue({
    run: (sid, text, entry) => { runs.push({ sid, text, id: entry.id }); return Promise.resolve([]); },
    setTimer: (fn) => { timers.push(fn); return { unref() {} }; },
    clearTimer: () => {},
  });
  q.push('s1', { id: 'm1', text: '先记一下，明天要补单测' });
  q.push('s1', { id: 'm1', text: '先记一下，明天要补单测' });
  assert.equal(runs.length, 0, 'nothing runs before the reply ends');
  q.flush('s1');
  assert.deepEqual(runs, [{ sid: 's1', text: '先记一下，明天要补单测', id: 'm1' }]);
  q.flush('s1');
  assert.equal(runs.length, 1, 'a second turn/end with no new line runs nothing');
  q.push('s1', { id: 'm2', text: '以后都按 cursor 分页' });
  q.push('s1', { id: 'm3', text: '周五前要核对分页' });
  q.flush('s1');
  assert.equal(runs.length, 2, 'two lines in one turn: one run');
  assert.equal(runs[1].text, '以后都按 cursor 分页\n周五前要核对分页');
  assert.equal(runs[1].id, 'm3');
  q.push('s2', { id: 'x1', text: '下周要整理发布说明' });
  timers.at(-1)();
  assert.equal(runs.length, 3, 'without a turn/end the fallback timer runs it');
  assert.equal(q.pendingCount(), 0);
});

test('auto-ledger turn-end queue: skipped lines never hide real ones, a replayed line is not judged again', () => {
  const runs = [];
  const q = createTurnEndLedgerQueue({
    run: (sid, text) => { runs.push(text); return []; },
    setTimer: () => ({ unref() {} }),
    clearTimer: () => {},
  });
  q.push('s1', { id: 'a1', text: '/recap' });
  q.push('s1', { id: 'a2', text: '明天要补单测' });
  q.flush('s1');
  assert.deepEqual(runs, ['明天要补单测'], 'a command first in the turn does not swallow the todo');
  q.push('s1', { id: 'b1', text: '下周要整理发布说明' });
  q.push('s1', { id: 'b2', text: 'x'.repeat(700) });
  q.flush('s1');
  assert.equal(runs[1], '下周要整理发布说明', 'an over-long paste does not push out the todo');
  q.push('s1', { id: 'b1', text: '下周要整理发布说明' });
  assert.equal(q.flush('s1'), null, 'a replayed line after its turn was judged is not queued again');
  assert.equal(runs.length, 2);
  q.push('s1', { id: 'c1', text: '/compact' });
  assert.equal(q.flush('s1'), null, 'a turn of only commands runs nothing');
});
