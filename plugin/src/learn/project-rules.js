/**
 * Corrections in a manual fold summary → 边聊边记 project memories.
 *
 * 0.3.2: this used to keep its own "project rules". It now writes only through the 边聊边记 ledger
 * (`applyLedgerOps`), so a correction is one project memory: undoable from the undo bar, eligible
 * for 写入全局记忆, and never stored a second time when the chat line already recorded it.
 *
 * What it adds over the chat-line ledger: a manual Strata fold summary is longer than one chat line
 * and states corrections in the AI's own words, so it gets one model call that sees the existing
 * memories. Strictly zero LLM calls when 边聊边记 is off, when no correction cues appear (including
 * questions), or during automatic Strata folds (the caller passes manual folds only).
 * Never calls `ctx.llm` or `.stream(` directly (gate X22).
 */

import { createHash } from 'node:crypto';
import { sanitizeExportText } from '../slate-context.js';
import {
  completeCustomLearningJson,
  completeLearningJson,
  resolveLlmServicesFromCtx,
  resolveRuleLearningTarget,
} from './llm.js';
import { applyLedgerOps, bigramCoverage, validateLedgerOps } from '../ledger/auto-ledger.js';

export { resolveRuleLearningTarget };

const CORRECTION_CUE_RE = /(?:不要(?:再|默认|使用|直接)?|别(?:再|用|默认|动|这么)|禁止|严禁|记住(?:以后)?|以后(?:都|别|不要|记住|必须|统一|一律)|始终(?:使用|先|走)|必须先|切勿|don['’]?t\s+(?:use|default|run|modify|edit|assume)|do\s+not\s+(?:use|default|run|modify|edit|assume)|never\s+(?:use|run|commit|modify)|stop\s+(?:using|running)|from\s+now\s+on|always\s+(?:use|run|check)|remember\s+(?:not\s+to|to))/i;

const QUESTION_INQUIRY_RE = /(?:[?？]|要不要|是否|行不行|好不好|可不可以|能不能|怎么|为什么|\b(?:should\s+(?:we|i)|could\s+(?:we|i)|would\s+(?:you|we)|do\s+we\s+need|why\s+not|is\s+it\s+ok|can\s+(?:we|i))\b)/i;

const GENERIC_PLATITUDE_RE = /^(?:write clean code|be careful|test your code|follow best practices|always verify|仔细检查|保持代码整洁|多写测试)$/i;

/**
 * Pure zero-LLM check for explicit user corrections / project rules.
 * Filters out fenced code examples and question/inquiry prompts.
 * @param {unknown} text
 * @returns {boolean}
 */
export function looksLikeRuleCorrection(text) {
  const raw = typeof text === 'string' ? text.trim() : '';
  if (raw.length < 6) return false;
  // Strip fenced code blocks, markdown blockquotes (> ...), inline code (single/multi backticks), and paired quoted examples/citations.
  const withoutQuoted = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/(`+)[\s\S]*?\1/g, ' ')
    .replace(/「[\s\S]*?」/g, ' ')
    .replace(/『[\s\S]*?』/g, ' ')
    .replace(/“[\s\S]*?”/g, ' ')
    .replace(/‘[\s\S]*?’/g, ' ')
    .replace(/"[\s\S]*?"/g, ' ')
    .replace(/(?<![A-Za-z0-9_])'(?:\\'|(?<=[A-Za-z0-9])'(?=[A-Za-z0-9])|[^'])*?'(?![A-Za-z0-9_])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutQuoted.length < 4) return false;
  if (QUESTION_INQUIRY_RE.test(withoutQuoted)) return false;
  return CORRECTION_CUE_RE.test(withoutQuoted);
}

/** A candidate that restates an active memory in other words (0..1 bigram overlap either way). */
export const NEAR_DUPLICATE_COVERAGE = 0.7;

export function isNearDuplicateMemory(text, memories = []) {
  for (const m of memories) {
    if (!m || m.active === false || !m.text) continue;
    if (Math.max(bigramCoverage(text, m.text), bigramCoverage(m.text, text)) >= NEAR_DUPLICATE_COVERAGE) return true;
  }
  return false;
}

/**
 * Turn the corrections in `text` (a manual fold summary) into 边聊边记 project memories.
 * Returns `{ ok, skipped?, added, activities, llmCalls, targetKind? }`; `added` are the memory texts.
 * `deps` are the ledger deps (`isPromoted`, `emitSuperseded`) passed on to `applyLedgerOps`.
 */
export async function extractProjectRulesFromText({
  ctx,
  settings = {},
  projectId,
  text,
  existingRules = [],
  managedStore = null,
  sessionId = '',
  deps = {},
  seenHashes = null,
  env,
  fetchImpl,
} = {}) {
  const skip = (reason) => ({ ok: true, skipped: reason, added: [], activities: [], llmCalls: 0 });
  if (managedStore?.getPrefsSync?.().autoLedger === false) return skip('auto-ledger-off');
  const pid = typeof projectId === 'string' ? projectId.trim() : '';
  if (!pid) return skip('no-project');
  if (!looksLikeRuleCorrection(text)) return skip('no-correction-cue');
  const safeText = sanitizeExportText(text, 1200);
  if (!safeText) return skip('empty-text');
  const digest = createHash('sha256').update(`${pid}:${safeText}`).digest('hex').slice(0, 16);
  if (seenHashes?.has(digest)) return skip('deduped');

  const services = resolveLlmServicesFromCtx(ctx);
  const target = resolveRuleLearningTarget(services, settings, env);
  if (!target) return skip('no-model');

  if (seenHashes) {
    seenHashes.add(digest);
    while (seenHashes.size > 400) seenHashes.delete(seenHashes.keys().next().value);
  }

  let memories = Array.isArray(existingRules) ? existingRules : [];
  if (managedStore?.readProject) {
    try {
      memories = (await managedStore.readProject(pid)).rules || memories;
    } catch {
      // Keep the caller's list.
    }
  }
  const active = memories.filter((m) => m && m.active !== false && m.text);

  const system = [
    'Extract only concrete, project-specific engineering rules stated as explicit user corrections, prohibitions, or persistent preferences.',
    'Do NOT invent generic coding advice. Do NOT repeat a rule that one of the existing project memories already states, even in other words.',
    'If no new concrete project rule is stated, return {"rules":[]}.',
    'Output strict JSON: {"rules":[{"text":"<concise rule <=120 chars, no file system paths or secrets>"}]}.',
  ].join('\n');

  const prompt = [
    'Existing project memories:',
    ...(active.length ? active.slice(-30).map((m) => `- ${sanitizeExportText(m.text, 120)}`) : ['(none)']),
    '',
    `User feedback / session correction (redacted):\n${safeText}`,
  ].join('\n');

  let rawRules;
  try {
    const res = target.kind === 'custom'
      ? await completeCustomLearningJson({
          baseUrl: target.baseUrl,
          model: target.model,
          apiKey: target.apiKey,
          system,
          prompt,
          maxTokens: 280,
          timeoutMs: 20_000,
          env,
          fetchImpl,
        })
      : await completeLearningJson(services, {
          system,
          prompt,
          maxTokens: 280,
          temperature: 0,
          timeoutMs: 20_000,
          selection: target.kind === 'host'
            ? { provider: target.provider, model: target.model }
            : undefined,
          providerWaitMs: 250,
        });
    rawRules = Array.isArray(res?.json?.rules) ? res.json.rules : [];
  } catch {
    return { ok: false, added: [], activities: [], llmCalls: 1, targetKind: target.kind, reason: 'llm-error' };
  }

  const candidates = [];
  for (const candidate of rawRules.slice(0, 3)) {
    const clean = sanitizeExportText(typeof candidate === 'string' ? candidate : candidate?.text, 160);
    if (!clean || clean.length < 6 || GENERIC_PLATITUDE_RE.test(clean)) continue;
    if (isNearDuplicateMemory(clean, [...active, ...candidates.map((c) => ({ text: c.text }))])) continue;
    candidates.push({ op: 'add_memory', text: clean });
  }
  const ops = validateLedgerOps(candidates, { memories: active });
  if (!ops.length) return { ok: true, added: [], activities: [], llmCalls: 1, targetKind: target.kind };
  if (!managedStore) return { ok: true, added: ops.map((o) => o.text), activities: [], llmCalls: 1, targetKind: target.kind };
  try {
    const activities = await applyLedgerOps({ managedStore, projectId: pid, sessionId, ops, deps });
    return { ok: true, added: activities.map((a) => a.text), activities, llmCalls: 1, targetKind: target.kind };
  } catch {
    return { ok: false, added: [], activities: [], llmCalls: 1, targetKind: target.kind, reason: 'write-failed' };
  }
}
