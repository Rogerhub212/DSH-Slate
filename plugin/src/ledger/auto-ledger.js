/**
 * 0.3.2 ④ 边聊边记: keep the project ledger current from the user's own chat lines.
 *
 * Four kinds of operation, nothing else:
 * - add_memory      a new project agreement ("以后都按…", "from now on use…")
 * - replace_memory  the user changed their mind: the old agreement is stopped (kept as history)
 *                   and, if it was saved to Mem0, Mem0 is told the old memory is superseded
 * - add_todo        a new open item ("回头要…", "remember to…")
 * - done_todo       the user confirms an open todo is done
 *
 * Prefilter (zero LLM, `prefilterLedgerText`): only what clearly needs no judging stops here —
 * empty lines, short acknowledgements (好的 / 嗯 / ok / 收到 / 谢谢 …), code-only messages and
 * `/commands`. Everything else goes to the decision model, which tells agreements, changes of mind,
 * todos and "done" from chit-chat, questions, hypotheticals and quoted words. Without a model the
 * keyword cues (`classifyLedgerCue`) decide, questions and chit-chat skipped.
 * The correction cues of the former 「从纠正里学规则」 (切勿, "stop using", "remember not to", …) are
 * part of the rule cue; corrections in a manual fold summary arrive through
 * `learn/project-rules.js`, which writes with `applyLedgerOps` too.
 * Planning uses the out-of-session decision / default model through `learn/llm.js` when one is
 * available and falls back to a deterministic planner otherwise. Every applied op is recorded as a
 * ledger activity so it can be reverted from the overlay.
 */

import { createHash, randomBytes } from 'node:crypto';
import { sanitizeExportText } from '../slate-context.js';
import { detectVetoText } from '../docs/managed-store.js';
import { completeWithDecisionModel } from '../learn/llm.js';

export const AUTO_LEDGER_MAX_OPS = 3;
export const AUTO_LEDGER_MIN_CONFIDENCE = 0.75;
const MAX_INPUT_CHARS = 600;

export function ledgerMemoryId(text) {
  const norm = String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  return `u.${createHash('sha256').update(norm).digest('hex').slice(0, 12)}`;
}

const RULE_CUE_RE = /(?:(?:以后|今后|从现在起)[^，。,.;；!！?？\n]{1,16}?(?:都|一律|统一|必须|不要|别|不许)|以后(?:都|统一|一律|必须|别|不要|就)?(?:按|用|走|先|别|不要|是)|今后|从现在起|统一(?:用|走|按|改)|一律|约定|默认(?:用|走|按)|记住(?:以后)?|不要(?:再|默认|使用|直接)|别(?:再|用|默认|动)|禁止|严禁|必须先|切勿|始终(?:用|使用|先|走)|from\s+now\s+on|going\s+forward|always\s+(?:use|run|check|keep)|never\s+(?:use|run|commit|modify)|stop\s+(?:using|running)|remember\s+not\s+to|don['’]?t\s+(?:use|default|run|modify|edit|assume)|do\s+not\s+(?:use|default|run|modify|edit|assume)|let['’]?s\s+(?:always|standardi[sz]e\s+on)|we\s+(?:will|['’]ll)\s+use)/i;
const REPLACE_CUE_RE = /(?:改成|换成|改为|改用|换用|不再用|别用.{1,20}了|不用.{1,20}了|instead\s+of|switch(?:ed)?\s+to|change\s+.{1,40}\s+to|replace\s+.{1,40}\s+with|no\s+longer\s+use)/i;
// Dated follow-ups (明天要 / 周五前要 / 下周要 / 晚点要) need 要 / 得 / 再 after the date, so
// 「明天天气不错」 is not a todo.
const TODO_DATE = String.raw`(?:明天|后天|今晚|晚点(?:儿)?|下午|下周[一二三四五六日天]?|周[一二三四五六日天末]|星期[一二三四五六日天]|月底|这周|本周|下个?月)(?:之?前|以前|下班前)?`;
const TODO_CUE_RE = new RegExp(String.raw`(?:${TODO_DATE}\s*(?:我|我们)?(?:还)?(?:要|得|再|需要)|待会(?:儿)?|回头|之后(?:要|再|得)|稍后|先记(?:一?下)?|记一下|记得|别忘了|还(?:要|得|需要)|下一步(?:要|是)?|TODO\s*[:：]|todo\s*[:：]|need\s+to|remember\s+to|remind\s+me\s+to|(?:tomorrow|tonight|later|next\s+week)\s*,?\s*(?:i|we)\s+(?:need|have|should|must)\s+to|by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|eod|end\s+of\s+(?:day|week))\b|later\s*,?\s*(?:we|i)\s+(?:need|should)|next\s+step\s*(?:is|:))`, 'i');
// 「核对完了 / 检查完了 / 看完了」 count too; a done cue only acts on a matching open todo, so chit-chat
// such as 「电影看完了」 still changes nothing.
const DONE_CUE_RE = /(?:做完了|搞定了?|完成了|已完成|弄好了|(?:核对|检查|审核|审|看|测试|测|验证|跑)完了|(?:核对|检查|验证)(?:好|过)了|已经(?:修|改|加|做|处理|补)好了?|(?:修|改|加|补)好了|done\s+with|(?:is|are)\s+done|finished|(?:has|have)\s+been\s+(?:fixed|done|merged)|already\s+(?:fixed|done|merged)|(?:have|has|all)\s+(?:been\s+)?(?:checked|reviewed|verified))/i;
// Not a confirmation: 「还没核对完」, or 「检查完了，发现两个问题」 / "checked, but it's broken".
const NOT_DONE_RE = /(?:还没|没有|没|未|尚未)[^，。,.;；]{0,8}(?:完|好|过)|(?:但|不过|可是|发现|还有|仍然|还是)[^。.;；]{0,16}(?:问题|失败|报错|错误|不行|没过|bug)|\b(?:not|n['’]t|haven['’]t|hasn['’]t)\s+(?:yet\s+)?(?:been\s+)?(?:done|finished|fixed|checked|reviewed|verified)\b|\b(?:but|however)\b[^.;]{0,40}\b(?:broken|fail(?:s|ed|ing)?|error|bug|issue)/i;
// A bare confirmation on its own (「看完了」「搞定」「done」): short, so it bypasses the length gate,
// and with exactly one open todo it confirms that todo. Short chit-chat (好的 / 嗯 / ok) never matches.
export const BARE_DONE_RE = /^(?:(?:好的?|嗯|ok(?:ay)?)[，,、\s]*)?(?:我)?(?:(?:都|也|已经)\s*)?(?:(?:核对|检查|审核|审|看|测试|测|验证|跑|做|弄|改|修|写)(?:完|好)了|搞定了?|完成了|完事了?|done|all\s+done|finished|it['’]?s\s+done)(?:\s*了)?[\s.!！。~～]*$/i;
const QUESTION_RE = /(?:[?？]|要不要|是否|行不行|好不好|可不可以|能不能|怎么|为什么|吗[。.!！\s]*$|\b(?:should\s+(?:we|i)|could\s+(?:we|i)|would\s+(?:you|we)|do\s+we\s+need|why\s+not|is\s+it\s+ok|can\s+(?:we|i|you)|what\s+if|how\s+(?:do|should|can))\b)/i;
const RULE_PREFIX_RE = /^(?:(?:好的?|嗯|ok(?:ay)?|那)[，,、\s]*)?(?:以后|今后|从现在起|记住|约定|from\s+now\s+on|going\s+forward)[，,:：\s]*(?:都|统一|一律)?[，,:：\s]*/i;
const TODO_PREFIX_RE = new RegExp(String.raw`^(?:(?:好的?|嗯|ok(?:ay)?|那)[，,、\s]*)?(?:先记(?:一?下)?|记一下)?[，,:：\s]*(?:${TODO_DATE}|待会(?:儿)?|回头|之后|稍后|记得|别忘了|下一步(?:要|是)?|TODO\s*[:：]|todo\s*[:：]|need\s+to|remember\s+to|remind\s+me\s+to|next\s+step\s*(?:is|:)?)?[，,:：\s]*(?:我|我们)?(?:还)?(?:要|得|再|需要)?[，,:：\s]*`, 'i');

function stripNonProse(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Whole-message acknowledgements: never worth a model call.
const ACK_RE = /^(?:好的?(?:的|吧|呀|啊|嘞)?|好滴|行(?:吧|的)?|可以(?:的)?|嗯+(?:嗯|呢|哼)?|哦+|噢+|喔+|对(?:的)?|是的?|没问题|收到(?:了)?|知道了|明白(?:了)?|了解|谢谢(?:你|啦)?|多谢|感谢|辛苦了?|继续|ok(?:ay)?|k|kk|yes|yep|yeah|no|nope|sure|thanks?(?:\s+you)?|thx|ty|got\s+it|cool|nice|great|go\s+on|continue|👍|🙏|👌)(?:[\s.!！。,，~～]*(?:好的?|谢谢|thanks?|ok))?[\s.!！。,，~～?？]*$/iu;

/**
 * Zero-LLM prefilter (0.3.2): only what clearly needs no judging is skipped. Questions, chit-chat
 * and everything else go to the decision model; without one, `classifyLedgerCue` decides.
 * @returns {{ skip: string } | { text: string }}
 */
export function prefilterLedgerText(rawText) {
  const raw = typeof rawText === 'string' ? rawText : '';
  if (!raw.trim()) return { skip: 'empty' };
  if (raw.length > MAX_INPUT_CHARS) return { skip: 'too-long' };
  // A slash command (`/recap`, `/fold now`), not a pasted path like `/src/app.js 以后别改`.
  if (/^\s*\/[A-Za-z][\w-]*(?=\s|$)/.test(raw)) return { skip: 'command' };
  const text = stripNonProse(raw);
  if (!text || !/[\p{L}\p{N}]/u.test(text)) return { skip: 'code' };
  if (ACK_RE.test(text)) return { skip: 'ack' };
  return { text };
}

/**
 * Pure zero-LLM classification of a user's chat line (the no-model fallback).
 * @returns {{ skip: string } | { cues: { rule: boolean, replace: boolean, todo: boolean, done: boolean }, text: string }}
 */
export function classifyLedgerCue(rawText) {
  const raw = typeof rawText === 'string' ? rawText : '';
  if (!raw.trim()) return { skip: 'empty' };
  if (raw.length > MAX_INPUT_CHARS) return { skip: 'too-long' };
  const text = stripNonProse(raw);
  if (BARE_DONE_RE.test(text)) return { cues: { rule: false, replace: false, todo: false, done: true }, text };
  if (text.length < 4) return { skip: 'too-short' };
  if (QUESTION_RE.test(text)) return { skip: 'question' };
  const cues = {
    rule: RULE_CUE_RE.test(text),
    replace: REPLACE_CUE_RE.test(text),
    todo: TODO_CUE_RE.test(text),
    done: DONE_CUE_RE.test(text) && !NOT_DONE_RE.test(text),
  };
  if (!cues.rule && !cues.replace && !cues.todo && !cues.done) return { skip: 'chat' };
  return { cues, text };
}

function bigrams(text) {
  const s = String(text ?? '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
  const out = new Set();
  for (let i = 0; i < s.length - 1; i += 1) out.add(s.slice(i, i + 2));
  return out;
}

/** Share of `target`'s character bigrams that also appear in `source` (0..1). */
export function bigramCoverage(target, source) {
  const a = bigrams(target);
  if (a.size === 0) return 0;
  const b = bigrams(source);
  let hit = 0;
  for (const g of a) if (b.has(g)) hit += 1;
  return hit / a.size;
}

function firstClause(text, re) {
  const parts = String(text).split(/(?<=[。！!；;\n])|(?<=[.!;]\s)/);
  const hit = parts.find((p) => re.test(p)) || parts[0] || '';
  return hit.replace(/[。！!；;.\s]+$/u, '').trim();
}

function tidy(text, max) {
  const clean = sanitizeExportText(String(text ?? '').replace(/\s+/g, ' ').trim(), max);
  return clean.replace(/^[，,、:：\s]+/, '').trim();
}

// Without a model only sentence-leading cues count ("以后都…", "TODO:", "记得…"): wide cues such as
// 「别动」「一律」「还要」 or "need to" stay with the model, so the fallback misses rather than guesses.
const STRONG_RULE_START_RE = /^(?:(?:好的?|嗯|ok(?:ay)?|那)[，,、\s]*)?(?:以后|今后|从现在起|约定|from\s+now\s+on|going\s+forward)/i;
const STRONG_TODO_START_RE = new RegExp(String.raw`^(?:(?:好的?|嗯|ok(?:ay)?|那)[，,、\s]*)?(?:先记(?:一?下)?[，,:：\s]*|记一下[，,:：\s]*)?(?:${TODO_DATE}\s*(?:我|我们)?(?:还)?(?:要|得|再|需要)|待会(?:儿)?|回头|稍后|记得|别忘了|下一步(?:要|是)?|TODO\s*[:：]|remember\s+to|remind\s+me\s+to|(?:tomorrow|tonight|next\s+week)\s*,?\s*(?:i|we)\s+(?:need|have|should|must)\s+to)`, 'i');

/** Matching units: CJK character pairs inside CJK runs, and whole Latin / digit words. */
function matchUnits(text) {
  const out = new Set();
  const s = String(text ?? '').toLowerCase();
  for (const run of s.match(/[\u3400-\u9fff]+/g) || []) {
    for (let i = 0; i < run.length - 1; i += 1) out.add(run.slice(i, i + 2));
  }
  for (const w of s.match(/[a-z0-9_]{2,}/g) || []) out.add(w);
  return out;
}

/** How closely a replace clause matches an existing memory: share of units and units in common. */
export function replaceMatch(memoryText, clause) {
  const a = matchUnits(memoryText);
  const b = matchUnits(clause);
  let shared = 0;
  for (const u of a) if (b.has(u)) shared += 1;
  const score = Math.max(a.size ? shared / a.size : 0, b.size ? shared / b.size : 0);
  return { score, shared };
}

/**
 * Deterministic planner used when no model is available (or the model call fails). New memories
 * and todos need a sentence-leading cue; a replace needs an explicit change cue plus at least two
 * whole words / CJK pairs in common with one memory, so short letter pairs never match.
 */
export function planLedgerOpsDeterministic({ text, cues, memories = [], todos = [] }) {
  const ops = [];
  const activeMemories = memories.filter((m) => m && m.active !== false && m.text);
  const openTodos = todos.filter((td) => td && !td.done && td.text);
  if (cues.done) {
    let best = null;
    for (const td of openTodos) {
      const score = bigramCoverage(td.text, text);
      if (score >= 0.6 && (!best || score > best.score)) best = { td, score };
    }
    if (!best && openTodos.length === 1 && BARE_DONE_RE.test(text)) best = { td: openTodos[0] };
    if (best) ops.push({ op: 'done_todo', todoId: best.td.id, confidence: 0.8 });
  }
  if (cues.replace) {
    const clause = firstClause(text, REPLACE_CUE_RE);
    const memText = tidy(clause.replace(RULE_PREFIX_RE, ''), 120);
    let best = null;
    for (const m of activeMemories) {
      const { score, shared } = replaceMatch(m.text, clause);
      if (shared >= 2 && score >= 0.3 && (!best || score > best.score)) best = { m, score };
    }
    if (best && memText.length >= 4) ops.push({ op: 'replace_memory', oldId: best.m.id, text: memText, confidence: 0.8 });
  } else if (cues.rule && STRONG_RULE_START_RE.test(text)) {
    const clause = firstClause(text, RULE_CUE_RE);
    const memText = tidy(clause.replace(RULE_PREFIX_RE, ''), 120);
    if (memText.length >= 4) ops.push({ op: 'add_memory', text: memText, confidence: 0.8 });
  }
  if (cues.todo && STRONG_TODO_START_RE.test(text)) {
    const clause = firstClause(text, TODO_CUE_RE);
    const todoText = tidy(clause.replace(TODO_PREFIX_RE, ''), 80);
    if (todoText.length >= 3) ops.push({ op: 'add_todo', text: todoText, confidence: 0.8 });
  }
  return ops;
}

const LLM_SYSTEM = [
  'You maintain a small project ledger from ONE user chat message. Output strict JSON only:',
  '{"ops":[{"op":"add_memory","text":"..."}|{"op":"replace_memory","oldId":"<id>","text":"..."}|{"op":"add_todo","text":"..."}|{"op":"done_todo","todoId":"<id>"}],"confidence":0..1}',
  'Rules:',
  '- add_memory only for a lasting project agreement or prohibition the user states (not a one-off request).',
  '- replace_memory only when the message clearly changes one existing memory; use its exact id.',
  '- add_todo only for a concrete follow-up the user explicitly defers; done_todo only when the user confirms an existing open todo is finished; use its exact id. A bare confirmation such as "看完了" or "done" with exactly one open todo confirms that todo.',
  '- Never record a question, a hypothetical ("if we…", "要是…", "假如…"), words quoted from someone else or another chat, a joke, or chit-chat (e.g. "明天天气不错"): {"ops":[],"confidence":1}.',
  '- Dated follow-ups count as todos ("先记一下，明天要补…", "周五前要核对…", "remind me to…", "by Friday…").',
  '- Thanks or one-off instructions for the current task: {"ops":[],"confidence":1}.',
  '- At most 3 ops. Memory text <= 60 Chinese chars or 120 Latin chars, todo text <= 40 Chinese chars or 80 Latin chars, same language as the user, no paths or secrets.',
].join('\n');

function buildLlmPrompt({ text, memories, todos }) {
  const mem = memories.filter((m) => m && m.active !== false).slice(-30).map((m) => `- ${m.id}: ${sanitizeExportText(m.text, 120)}`);
  const td = todos.filter((t) => t && !t.done).slice(-30).map((t) => `- ${t.id}: ${sanitizeExportText(t.text, 80)}`);
  return [
    'Existing project memories:',
    ...(mem.length ? mem : ['(none)']),
    '',
    'Open todos:',
    ...(td.length ? td : ['(none)']),
    '',
    'User message (redacted):',
    sanitizeExportText(text, MAX_INPUT_CHARS),
  ].join('\n');
}

/** Validate model / deterministic ops against the current ledger. */
export function validateLedgerOps(rawOps, { memories = [], todos = [], minConfidence = AUTO_LEDGER_MIN_CONFIDENCE, overallConfidence = 1 } = {}) {
  const activeMem = new Map(memories.filter((m) => m && m.active !== false).map((m) => [m.id, m]));
  const memTexts = new Set([...activeMem.values()].map((m) => String(m.text).replace(/\s+/g, ' ').trim().toLowerCase()));
  const openTodos = new Map(todos.filter((t) => t && !t.done).map((t) => [t.id, t]));
  const todoTexts = new Set([...openTodos.values()].map((t) => String(t.text).replace(/\s+/g, ' ').trim().toLowerCase()));
  const usedIds = new Set();
  const out = [];
  if (!Array.isArray(rawOps) || overallConfidence < minConfidence) return out;
  for (const raw of rawOps) {
    if (out.length >= AUTO_LEDGER_MAX_OPS) break;
    if (!raw || typeof raw !== 'object') continue;
    const conf = typeof raw.confidence === 'number' ? raw.confidence : overallConfidence;
    if (conf < minConfidence) continue;
    if (raw.op === 'add_memory' || raw.op === 'replace_memory') {
      const text = tidy(raw.text, 120);
      const key = text.toLowerCase();
      if (text.length < 4 || memTexts.has(key)) continue;
      if (raw.op === 'replace_memory') {
        const oldId = typeof raw.oldId === 'string' ? raw.oldId : '';
        if (!activeMem.has(oldId) || usedIds.has(oldId)) continue;
        usedIds.add(oldId);
        out.push({ op: 'replace_memory', oldId, text });
      } else {
        out.push({ op: 'add_memory', text });
      }
      memTexts.add(key);
    } else if (raw.op === 'add_todo') {
      const text = tidy(raw.text, 80);
      const key = text.toLowerCase();
      if (text.length < 3 || todoTexts.has(key)) continue;
      todoTexts.add(key);
      out.push({ op: 'add_todo', text });
    } else if (raw.op === 'done_todo') {
      const todoId = typeof raw.todoId === 'string' ? raw.todoId : '';
      if (!openTodos.has(todoId) || usedIds.has(todoId)) continue;
      usedIds.add(todoId);
      out.push({ op: 'done_todo', todoId });
    }
  }
  return out;
}

/**
 * Plan ledger ops for one user message. Returns `{ ops, llmCalls, planner, skip? }`.
 */
export async function planLedgerOps({ ctx = null, settings = {}, text, memories = [], todos = [], env, fetchImpl, useModel = true } = {}) {
  const pre = prefilterLedgerText(text);
  if (pre.skip) return { ops: [], llmCalls: 0, planner: 'none', skip: pre.skip };
  let called = false;
  if (useModel && ctx) {
    try {
      const res = await completeWithDecisionModel({
        ctx,
        settings,
        system: LLM_SYSTEM,
        prompt: buildLlmPrompt({ text: pre.text, memories, todos }),
        maxTokens: 360,
        timeoutMs: 20_000,
        env,
        fetchImpl,
      });
      if (res) {
        const overall = typeof res?.json?.confidence === 'number' ? res.json.confidence : 1;
        const ops = validateLedgerOps(res?.json?.ops, { memories, todos, overallConfidence: overall });
        return { ops, llmCalls: 1, planner: 'model' };
      }
    } catch {
      // The call failed: fall through to the keyword rules.
      called = true;
    }
  }
  // No model (or the call failed): the keyword cues decide. Questions and chit-chat stop here.
  const cls = classifyLedgerCue(text);
  if (cls.skip) return { ops: [], llmCalls: called ? 1 : 0, planner: 'rules', skip: cls.skip };
  // Fallback ops never reach DSH-Mem0: a guessed replace must not mark a global entry outdated.
  const ops = validateLedgerOps(planLedgerOpsDeterministic({ text: cls.text, cues: cls.cues, memories, todos }), { memories, todos })
    .map((o) => ({ ...o, fallback: true }));
  return { ops, llmCalls: called ? 1 : 0, planner: 'rules' };
}

/**
 * Memory id for a new automatic entry. When an entry with the same text already exists (a stopped
 * or replaced one), a fresh id is used, so undo removes only the new entry and the old one keeps
 * its history.
 */
function freshMemoryId(rules, text) {
  const base = ledgerMemoryId(text);
  const taken = new Set((rules || []).map((r) => r && r.id).filter(Boolean));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) if (!taken.has(`${base}.${n}`)) return `${base}.${n}`;
  return `${base}.${randomBytes(3).toString('hex')}`;
}

function fireRecordDecision(deps, projectId, id, text) {
  if (typeof deps?.recordDecision !== 'function') return;
  try {
    const res = deps.recordDecision(projectId, id, text);
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch {
    // Fail-open: Mem0 never blocks the ledger.
  }
}

function syncedToMem0(deps, projectId, id) {
  return Boolean(deps.isPromoted?.(projectId, id)) || Boolean(deps.isRecorded?.(projectId, id));
}

function newActivityId() {
  return `la_${randomBytes(6).toString('hex')}`;
}

/**
 * Apply validated ops. `deps`:
 * - managedStore
 * - isPromoted(projectId, ruleId) => boolean            rule saved to Mem0 (not queued)
 * - emitSuperseded(projectId, ruleId, oldText) => boolean  only called when promoted or recorded
 * - isRecorded(projectId, ruleId) => boolean           0.3.3: entry copied to Mem0 via recordDecision
 * - recordDecision(projectId, ruleId, text) => void    0.3.3: copy a new entry to Mem0; fire-and-forget,
 *                                                       never awaited, so it can never hold up the ledger
 * Returns the recorded activities.
 */
export async function applyLedgerOps({ managedStore, projectId, sessionId = '', ops = [], deps = {} }) {
  const activities = [];
  const state = await managedStore.readProject(projectId);
  const latestFold = Array.isArray(state.folds) && state.folds.length > 0 ? state.folds[state.folds.length - 1] : null;
  for (const op of ops) {
    try {
      if (op.op === 'add_memory') {
        const cur = await managedStore.readProject(projectId);
        const id = freshMemoryId(cur.rules, op.text);
        await managedStore.addRule(projectId, {
          id,
          text: op.text,
          active: true,
          veto: detectVetoText(op.text),
          source: 'auto',
          ...(sessionId ? { sessionId } : {}),
          ...(latestFold?.foldId ? { foldId: latestFold.foldId } : {}),
        });
        const rec = await managedStore.recordLedgerActivity(projectId, { id: newActivityId(), kind: 'add_memory', targetId: id, text: op.text, sessionId });
        if (rec.ok) activities.push(rec.activity);
        fireRecordDecision(deps, projectId, id, op.text);
      } else if (op.op === 'replace_memory') {
        const cur = await managedStore.readProject(projectId);
        const old = (cur.rules || []).find((r) => r && r.id === op.oldId && r.active !== false);
        if (!old) continue;
        const id = freshMemoryId(cur.rules, op.text);
        // Retire the old entry first: if that fails nothing has changed yet.
        const off = await managedStore.toggleRule(projectId, old.id, false);
        if (!off.ok) continue;
        try {
          await managedStore.addRule(projectId, {
            id,
            text: op.text,
            active: true,
            veto: detectVetoText(op.text),
            source: 'auto',
            replaces: old.id,
            ...(sessionId ? { sessionId } : {}),
            ...(latestFold?.foldId ? { foldId: latestFold.foldId } : {}),
          });
        } catch {}
        const added = ((await managedStore.readProject(projectId)).rules || []).some((r) => r && r.id === id);
        if (!added) {
          // Put the old entry back; try twice so a passing write error does not leave it stopped.
          const back = await managedStore.toggleRule(projectId, old.id, true).catch(() => null);
          if (!back?.ok) await managedStore.toggleRule(projectId, old.id, true).catch(() => null);
          continue;
        }
        await managedStore.patchRuleLinks(projectId, old.id, { replacedBy: id });
        const oldWasPromoted = Boolean(deps.isPromoted?.(projectId, old.id));
        const oldInMem0 = oldWasPromoted || Boolean(deps.isRecorded?.(projectId, old.id));
        const mem0Superseded = oldInMem0 && !op.fallback ? Boolean(deps.emitSuperseded?.(projectId, old.id, old.text)) : false;
        const rec = await managedStore.recordLedgerActivity(projectId, {
          id: newActivityId(),
          kind: 'replace_memory',
          targetId: id,
          oldId: old.id,
          text: op.text,
          oldText: old.text,
          sessionId,
          oldWasPromoted,
          mem0Superseded,
        });
        if (rec.ok) activities.push(rec.activity);
        fireRecordDecision(deps, projectId, id, op.text);
      } else if (op.op === 'add_todo') {
        const res = await managedStore.addTodoItem(projectId, { text: op.text, source: 'auto', sessionId });
        if (!res.ok) continue;
        const rec = await managedStore.recordLedgerActivity(projectId, { id: newActivityId(), kind: 'add_todo', targetId: res.todo.id, text: op.text, sessionId });
        if (rec.ok) activities.push(rec.activity);
      } else if (op.op === 'done_todo') {
        const res = await managedStore.toggleTodoItem(projectId, op.todoId, true, { doneBy: 'auto' });
        if (!res.ok) continue;
        const rec = await managedStore.recordLedgerActivity(projectId, { id: newActivityId(), kind: 'done_todo', targetId: op.todoId, text: res.todo?.text || '', sessionId });
        if (rec.ok) activities.push(rec.activity);
      }
    } catch {
      // One failed op never blocks the others.
    }
  }
  return activities;
}

/**
 * Revert one recorded activity. `deps.repromote(projectId, ruleId)` restores a Mem0 entry,
 * `deps.emitSuperseded` / `deps.isPromoted` as in `applyLedgerOps`.
 */
export async function undoLedgerActivity({ managedStore, projectId, activityId, deps = {} }) {
  const state = await managedStore.readProject(projectId);
  const act = (state.meta?.ledgerActivity || []).find((a) => a && a.id === activityId);
  if (!act) return { ok: false, reason: 'activity-not-found' };
  if (act.undone) return { ok: false, reason: 'already-undone' };
  let mem0Restored = false;
  if (act.kind === 'add_memory') {
    const rule = (state.rules || []).find((r) => r && r.id === act.targetId);
    if (rule && syncedToMem0(deps, projectId, rule.id)) deps.emitSuperseded?.(projectId, rule.id, rule.text);
    if (rule) {
      const res = await managedStore.deleteRule(projectId, act.targetId);
      if (!res.ok) return { ok: false, reason: res.reason || 'undo-failed' };
    }
  } else if (act.kind === 'replace_memory') {
    const rule = (state.rules || []).find((r) => r && r.id === act.targetId);
    if (rule && syncedToMem0(deps, projectId, rule.id)) deps.emitSuperseded?.(projectId, rule.id, rule.text);
    if (rule) {
      const res = await managedStore.deleteRule(projectId, act.targetId);
      if (!res.ok) return { ok: false, reason: res.reason || 'undo-failed' };
    }
    if (act.oldId) {
      const on = await managedStore.toggleRule(projectId, act.oldId, true);
      if (on.ok) {
        await managedStore.patchRuleLinks(projectId, act.oldId, { replacedBy: null });
        if (act.oldWasPromoted && act.mem0Superseded && typeof deps.repromote === 'function') {
          mem0Restored = Boolean(await deps.repromote(projectId, act.oldId).catch(() => false));
        }
      }
    }
  } else if (act.kind === 'add_todo') {
    await managedStore.deleteTodoItem(projectId, act.targetId);
  } else if (act.kind === 'done_todo') {
    await managedStore.toggleTodoItem(projectId, act.targetId, false);
  }
  const marked = await managedStore.markLedgerActivityUndone(projectId, activityId);
  return { ok: true, activity: marked.activity || { ...act, undone: true }, mem0Restored };
}

/**
 * Runs 边聊边记 after the reply, not beside it: a chat line waits for its session's `turn/end`
 * (or `fallbackMs` without one, a backstop for a lost session), and every line of that turn goes
 * to `run` as one message, so a turn costs at most one model call. Lines the prefilter skips
 * (commands, acks, pasted code, over-long pastes) are dropped before joining, and a line seen
 * once (same id / seq) is never queued again, even after its turn was judged.
 */
export function createTurnEndLedgerQueue({ run, setTimer = setTimeout, clearTimer = clearTimeout, fallbackMs = 600_000, maxChars = MAX_INPUT_CHARS } = {}) {
  const pending = new Map();
  const seen = new Set();
  const SEEN_MAX = 500;
  function flush(sessionId) {
    const q = pending.get(sessionId);
    if (!q) return null;
    pending.delete(sessionId);
    if (q.timer) clearTimer(q.timer);
    const texts = q.entries.map((e) => String(e.text ?? '').trim()).filter((t) => t && !prefilterLedgerText(t).skip);
    if (!texts.length) return null;
    // Keep the newest lines when a turn holds more than one message.
    let text = '';
    for (let i = texts.length - 1; i >= 0; i -= 1) {
      const next = text ? `${texts[i]}\n${text}` : texts[i];
      if (next.length > maxChars) break;
      text = next;
    }
    if (!text) text = texts[texts.length - 1];
    const last = q.entries[q.entries.length - 1];
    try {
      const res = run(sessionId, text, last);
      return res && typeof res.then === 'function' ? res.catch(() => []) : res;
    } catch {
      return null;
    }
  }
  function push(sessionId, entry) {
    if (!sessionId || !entry || typeof entry.text !== 'string' || !entry.text.trim()) return;
    let q = pending.get(sessionId);
    if (!q) {
      q = { entries: [], timer: null };
      pending.set(sessionId, q);
    }
    const key = `${sessionId}\u0000${entry.id || (Number.isFinite(entry.seq) ? `s${entry.seq}` : `t${entry.text}`)}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size > SEEN_MAX) seen.delete(seen.values().next().value);
    q.entries.push(entry);
    if (q.timer) clearTimer(q.timer);
    q.timer = setTimer(() => flush(sessionId), fallbackMs);
    q.timer?.unref?.();
  }
  return { push, flush, pendingCount: () => pending.size };
}
