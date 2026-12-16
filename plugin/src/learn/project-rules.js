/**
 * M3 optional decision-model project-rule extractor.
 *
 * Focuses strictly on extracting concrete project-scoped rules from user
 * corrections, explicit prohibitions ("don't do this"), or manual fold summaries.
 * Strictly zero LLM calls when `learnEnabled !== true`, when no correction cues
 * appear, or during automatic Strata folds (`auto === true`).
 * Never calls `ctx.llm` or `.stream(` directly (gate X22).
 */

import { createHash } from 'node:crypto';
import { sanitizeExportText } from '../slate-context.js';
import { completeLearningJson, inspectLearnModelEnvironment, resolveLlmServicesFromCtx } from './llm.js';

const CORRECTION_CUE_RE = /(?:不要(?:再|默认|使用|直接)?|别(?:再|用|默认|动|这么)|禁止|严禁|记住(?:以后)?|以后(?:都|别|不要|记住|必须|统一|一律)|始终(?:使用|先|走)|必须先|切勿|don['’]?t\s+(?:use|default|run|modify|edit|assume)|do\s+not\s+(?:use|default|run|modify|edit|assume)|never\s+(?:use|run|commit|modify)|stop\s+(?:using|running)|from\s+now\s+on|always\s+(?:use|run|check)|remember\s+(?:not\s+to|to))/i;

const GENERIC_PLATITUDE_RE = /^(?:write clean code|be careful|test your code|follow best practices|always verify|仔细检查|保持代码整洁|多写测试)$/i;

/**
 * Pure zero-LLM check for explicit user corrections / project rules.
 * @param {unknown} text
 * @returns {boolean}
 */
export function looksLikeRuleCorrection(text) {
  const s = typeof text === 'string' ? text.trim() : '';
  if (s.length < 6) return false;
  return CORRECTION_CUE_RE.test(s);
}

function normRuleText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function pickSelection(envInfo, services, settings) {
  const dec = envInfo?.decisionModel;
  if (dec && dec.kind === 'registered' && dec.provider && dec.model) {
    return {
      provider: dec.provider,
      model: dec.model,
      ...(dec.reasoningEffort ? { reasoningEffort: dec.reasoningEffort } : {}),
    };
  }
  if (settings?.learnModelMode === 'registered' && settings?.learnRegisteredProvider && settings?.learnRegisteredModel) {
    return {
      provider: settings.learnRegisteredProvider,
      model: settings.learnRegisteredModel,
    };
  }
  if (services?.agentDefaultModel && typeof services.agentDefaultModel === 'object') {
    return undefined;
  }
  return undefined;
}

/**
 * Extract concrete project rules from a user message or manual fold summary using the
 * optional out-of-session decision model. Returns `{ ok, skipped?, added, llmCalls }`.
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
  if (!services?.llm || typeof services.llm !== 'object') {
    return { ok: true, skipped: 'no-llm', added: [], llmCalls: 0 };
  }
  const envInfo = inspectLearnModelEnvironment(services, settings, env);
  const selection = pickSelection(envInfo, services, settings);
  if (!selection && !services.agentDefaultModel) {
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
    const res = await completeLearningJson(services, {
      system,
      prompt,
      maxTokens: 280,
      temperature: 0,
      timeoutMs: 20_000,
      selection,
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
    return { ok: true, added, llmCalls: 1 };
  } catch {
    return { ok: false, added: [], llmCalls: 1, reason: 'llm-error' };
  }
}
