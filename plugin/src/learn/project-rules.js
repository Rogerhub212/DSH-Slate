/**
 * M3 optional decision-model project-rule extractor.
 *
 * Focuses strictly on extracting concrete project-scoped rules from user
 * corrections, explicit prohibitions ("don't do this"), or manual fold summaries.
 * Strictly zero LLM calls when `learnEnabled !== true`, when no correction cues
 * appear (including questions/inquiries), or during automatic Strata folds (`auto !== false`).
 * Reuses `src/learn/runner.js` activeSource / decision model selection + custom endpoint support.
 * Never calls `ctx.llm` or `.stream(` directly (gate X22).
 */

import { createHash } from 'node:crypto';
import { sanitizeExportText } from '../slate-context.js';
import {
  completeCustomLearningJson,
  completeLearningJson,
  defaultModel,
  inspectLearnModelEnvironment,
  resolveLlmServicesFromCtx,
} from './llm.js';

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

function normRuleText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Align model routing directly with `src/learn/runner.js` (`activeSource`, `detectedDecision`,
 * `custom-decision`, `host-decision`, and `agentDefaultModel` fallback).
 */
export function resolveRuleLearningTarget(services, settings = {}, env) {
  const modelEnv = inspectLearnModelEnvironment(services, settings, env);
  const canUseHostLlm = Boolean(services?.llm && typeof services.llm.stream === 'function');
  const hostDefaultModel = defaultModel(services?.agentDefaultModel);

  if (modelEnv.activeSource === 'custom-decision') {
    return {
      kind: 'custom',
      baseUrl: settings.learnDecisionBaseUrl,
      model: settings.learnDecisionModel,
      apiKey: settings.learnDecisionApiKey,
    };
  }
  if (modelEnv.activeSource === 'host-decision' && canUseHostLlm && modelEnv.detectedDecision) {
    return {
      kind: 'host',
      provider: modelEnv.detectedDecision.provider,
      model: modelEnv.detectedDecision.model,
    };
  }
  if (canUseHostLlm && hostDefaultModel) {
    return {
      kind: 'default',
      provider: hostDefaultModel.provider,
      model: hostDefaultModel.model,
    };
  }
  return null;
}

/**
 * Extract concrete project rules from a user message or manual fold summary using the
 * optional out-of-session decision model. Returns `{ ok, skipped?, added, llmCalls, targetKind? }`.
 */
export async function extractProjectRulesFromText({
  ctx,
  settings = {},
  projectId,
  text,
  existingRules = [],
  source = 'decision-learned',
  managedStore = null,
  seenHashes = null,
  now = Date.now,
  env,
  fetchImpl,
} = {}) {
  if (settings?.learnEnabled !== true) {
    return { ok: true, skipped: 'learn-disabled', added: [], llmCalls: 0 };
  }
  const pid = typeof projectId === 'string' ? projectId.trim() : '';
  if (!pid) {
    return { ok: true, skipped: 'no-project', added: [], llmCalls: 0 };
  }
  if (!looksLikeRuleCorrection(text)) {
    return { ok: true, skipped: 'no-correction-cue', added: [], llmCalls: 0 };
  }
  const safeText = sanitizeExportText(text, 1200);
  if (!safeText) {
    return { ok: true, skipped: 'empty-text', added: [], llmCalls: 0 };
  }
  const digest = createHash('sha256').update(`${pid}:${safeText}`).digest('hex').slice(0, 16);
  if (seenHashes?.has(digest)) {
    return { ok: true, skipped: 'deduped', added: [], llmCalls: 0 };
  }

  const services = resolveLlmServicesFromCtx(ctx);
  const target = resolveRuleLearningTarget(services, settings, env);
  if (!target) {
    return { ok: true, skipped: 'no-model', added: [], llmCalls: 0 };
  }

  if (seenHashes) {
    seenHashes.add(digest);
    while (seenHashes.size > 400) seenHashes.delete(seenHashes.keys().next().value);
  }

  const system = [
    'Extract only concrete, project-specific engineering rules stated as explicit user corrections, prohibitions, or persistent preferences.',
    'Do NOT invent generic coding advice. If no concrete project rule is stated, return {"rules":[]}.',
    'Output strict JSON: {"rules":[{"text":"<concise rule <=120 chars, no file system paths or secrets>"}]}.',
  ].join('\n');

  const prompt = `User feedback / session correction (redacted):\n${safeText}`;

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

    const rawRules = Array.isArray(res?.json?.rules) ? res.json.rules : [];
    const existingSet = new Set(
      (Array.isArray(existingRules) ? existingRules : [])
        .map((r) => normRuleText(r?.text))
        .filter(Boolean),
    );
    const added = [];
    for (const candidate of rawRules.slice(0, 3)) {
      const clean = sanitizeExportText(
        typeof candidate === 'string' ? candidate : candidate?.text,
        160,
      );
      if (!clean || clean.length < 6 || GENERIC_PLATITUDE_RE.test(clean)) continue;
      const key = normRuleText(clean);
      if (!key || existingSet.has(key)) continue;
      existingSet.add(key);
      if (managedStore?.addRule) {
        await managedStore.addRule(pid, {
          text: clean,
          active: true,
          source,
          createdAt: now(),
        });
      }
      added.push(clean);
    }
    return { ok: true, added, llmCalls: 1, targetKind: target.kind };
  } catch {
    return { ok: false, added: [], llmCalls: 1, targetKind: target.kind, reason: 'llm-error' };
  }
}
