/**
 * Out-of-session LLM client for DSH-Slate optional rule learning (FR-37, X22).
 *
 * This module is the ONLY file in the plugin permitted to touch `ctx.llm` or `.stream(`.
 * Contract matches DSH 0.2.2 (`@deepseek-ai/dsh-llm`):
 * - Uses `services.llm` and `services.agentDefaultModel`.
 * - NEVER passes `sessionId` (so no session log or title generation is triggered).
 * - ALWAYS sets `purpose: LEARN_PURPOSE` (`'dsh-slate/rule-learning'`).
 * - Applies `leastEffort` via `llm.prepareCall` when available.
 * - Callers MUST redact all prompts before invoking `completeLearningJson`.
 */

import { isInsecureDecisionBaseUrl, LEARN_MODEL_MODES, sanitizeDecisionBaseUrl } from '../settings.js';

export const LEARN_PURPOSE = 'dsh-slate/rule-learning';
export const DEFAULT_LEARN_TIMEOUT_MS = 120_000;
export const DEFAULT_DECISION_TIMEOUT_MS = 20_000;

const DISABLE_REASONING_EFFORT_SET = new Set(['none', 'off', 'disabled', 'false', '0']);
const DECISION_MODEL_NAME_RE = /(?:^|[-_/.:\s])(?:decision|[a-z]*decider|jev)(?:$|[-_/.:\s0-9])/i;
const ENV_VAR_NAME_RE = /^\$?([A-Z][A-Z0-9_]{1,63})$/;

function isAbortError(error) {
  if (!error || typeof error !== 'object') return false;
  const name = typeof error.name === 'string' ? error.name : '';
  const code = typeof error.code === 'string' ? error.code : '';
  const msg = typeof error.message === 'string' ? error.message : '';
  return (
    name === 'AbortError'
    || code === 'ABORT_ERR'
    || code === 'ABORTED'
    || /\bAbortError\b/i.test(msg)
  );
}

/**
 * Preferred reasoning-effort ids in ascending cost order (explicit disable / minimal first).
 * Only ever selects an id advertised in `model.reasoning.efforts` so `dsh-llm` validation
 * never rejects with `UNSUPPORTED_REASONING_EFFORT`.
 */
const LOWEST_REASONING_EFFORT_PRIORITY = Object.freeze([
  'none',
  'off',
  'disabled',
  'false',
  '0',
  'minimal',
  'min',
  'low',
]);

/**
 * Pick the lowest / disabled reasoning effort advertised by the exact model,
 * falling back to `efforts[0].id` (the `@deepseek-ai/dsh-llm` least-effort convention).
 * @param {Array<{ id?: string }> | null | undefined} efforts
 * @returns {string | undefined}
 */
export function pickLowestReasoningEffort(efforts) {
  if (!Array.isArray(efforts) || efforts.length === 0) return undefined;
  const byNormalized = new Map();
  for (const effort of efforts) {
    if (typeof effort?.id !== 'string' || !effort.id) continue;
    const norm = effort.id.trim().toLowerCase();
    if (norm && !byNormalized.has(norm)) byNormalized.set(norm, effort.id);
  }
  for (const preferred of LOWEST_REASONING_EFFORT_PRIORITY) {
    if (byNormalized.has(preferred)) return byNormalized.get(preferred);
  }
  const firstId = efforts[0]?.id;
  return typeof firstId === 'string' && firstId ? firstId : undefined;
}

/**
 * Whether a reasoning-effort id explicitly disables thinking/reasoning.
 * @param {unknown} effortId
 * @returns {boolean}
 */
export function isDisableReasoningEffort(effortId) {
  if (typeof effortId !== 'string' || !effortId.trim()) return false;
  return DISABLE_REASONING_EFFORT_SET.has(effortId.trim().toLowerCase());
}

/**
 * Determine whether a Host model descriptor represents a dedicated decision/classifier model.
 * Uses only generic capability metadata or model id/name tokens (`decision`, `jev`).
 * @param {object | string | null | undefined} model
 * @returns {boolean}
 */
export function isDecisionModelDescriptor(model) {
  if (!model) return false;
  if (typeof model === 'string') return DECISION_MODEL_NAME_RE.test(model);
  if (typeof model !== 'object') return false;
  if (
    model.decision === true
    || model.isDecision === true
    || model.capabilities?.decision === true
    || model.capabilities?.classification === true
    || model.kind === 'decision'
    || model.type === 'decision'
  ) {
    return true;
  }
  if (Array.isArray(model.tags) && model.tags.some((t) => typeof t === 'string' && /\b(?:decision|classifier)\b/i.test(t))) {
    return true;
  }
  const fields = [model.id, model.model, model.name, model.displayName];
  return fields.some((f) => typeof f === 'string' && DECISION_MODEL_NAME_RE.test(f));
}

const REGISTERED_MODELS_CACHE = new WeakMap();
const SYSTEM_ONE_ENDPOINT_CACHE = new Set();

function swallowPromise(maybePromise) {
  if (maybePromise && typeof maybePromise.then === 'function') {
    maybePromise.catch(() => {});
    return true;
  }
  return false;
}

function collectRegisteredModels(llm) {
  const out = [];
  const seen = new Set();
  const push = (provider, raw) => {
    if (!raw) return;
    const id = typeof raw === 'string' ? raw.trim() : String(raw.id ?? raw.model ?? '').trim();
    const prov = String(provider ?? (typeof raw === 'object' ? (raw.provider ?? raw.providerId ?? '') : '')).trim();
    if (!id) return;
    const key = `${prov}::${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    const meta = typeof raw === 'object' ? raw : { id };
    out.push({
      provider: prov,
      model: id,
      name: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : (typeof meta.displayName === 'string' && meta.displayName.trim() ? meta.displayName.trim() : id),
      meta,
    });
  };

  if (!llm || typeof llm !== 'object') return out;

  // 1. Cached models populated by async `refreshRegisteredModels(llm)` (real @deepseek-ai/dsh-llm).
  const cached = REGISTERED_MODELS_CACHE.get(llm);
  if (Array.isArray(cached)) {
    for (const item of cached) push(item.provider, item.meta || item);
  }

  // 2. Synchronous provider listing (with inline `.models` or sync `listModels(pid)`).
  try {
    const providers = typeof llm.listProviders === 'function' ? llm.listProviders() : null;
    if (!swallowPromise(providers) && Array.isArray(providers)) {
      for (const p of providers) {
        const pid = typeof p === 'string' ? p : String(p?.id ?? p?.provider ?? p?.name ?? '').trim();
        if (p && typeof p === 'object' && Array.isArray(p.models)) {
          for (const m of p.models) push(pid, m);
        }
        if (pid && typeof llm.listModels === 'function') {
          try {
            const pm = llm.listModels(pid);
            if (!swallowPromise(pm) && Array.isArray(pm)) {
              for (const m of pm) push(pid, m);
            }
          } catch {
            // Ignore per-provider listing errors.
          }
        }
      }
    }
  } catch {
    // Ignore provider listing errors.
  }

  // 3. Fallback for mock/unit-test llm services that expose 0-arg sync `listModels()` or `getModels()`.
  if (out.length === 0) {
    try {
      const fn = typeof llm.getModels === 'function'
        ? () => llm.getModels()
        : (typeof llm.listModels === 'function' && llm.listModels.length === 0 ? () => llm.listModels() : null);
      if (fn) {
        const listedModels = fn();
        if (!swallowPromise(listedModels) && Array.isArray(listedModels)) {
          for (const item of listedModels) push(item?.provider ?? item?.providerId ?? '', item);
        }
      }
    } catch {
      // Ignore optional listing errors.
    }
  }

  return out;
}

/**
 * Asynchronously refresh registered model metadata from `@deepseek-ai/dsh-llm`
 * (where `llm.listModels(provider)` is async and requires a provider id).
 * Safe no-op when `llm` is absent or synchronous.
 * @param {object | null | undefined} llm
 */
export async function refreshRegisteredModels(llm) {
  if (!llm || typeof llm !== 'object') return [];
  const collected = [];
  const seen = new Set();
  const push = (provider, raw) => {
    if (!raw) return;
    const id = typeof raw === 'string' ? raw.trim() : String(raw.id ?? raw.model ?? '').trim();
    const prov = String(provider ?? (typeof raw === 'object' ? (raw.provider ?? raw.providerId ?? '') : '')).trim();
    if (!id) return;
    const key = `${prov}::${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    const meta = typeof raw === 'object' ? raw : { id };
    collected.push({ provider: prov, model: id, meta });
  };

  try {
    const providers = typeof llm.listProviders === 'function' ? await llm.listProviders() : null;
    if (Array.isArray(providers)) {
      for (const p of providers) {
        const pid = typeof p === 'string' ? p : String(p?.id ?? p?.provider ?? p?.name ?? '').trim();
        if (p && typeof p === 'object' && Array.isArray(p.models)) {
          for (const m of p.models) push(pid, m);
        }
        if (pid && typeof llm.listModels === 'function') {
          try {
            const pm = await llm.listModels(pid);
            if (Array.isArray(pm)) {
              for (const m of pm) push(pid, m);
            }
          } catch {
            // Skip unavailable provider.
          }
        }
      }
    }
  } catch {
    // Ignore provider listing errors.
  }

  if (collected.length > 0) {
    REGISTERED_MODELS_CACHE.set(llm, collected);
  }
  return collected;
}

/**
 * Build a grouped model catalog from DSH's LLM registry and default model service
 * for the decision-model assist dialog. Handles async `llm.listModels(provider)` cleanly.
 * Never returns raw API keys or credentials.
 * @param {{ llm?: object, agentDefaultModel?: object } | null | undefined} services
 * @returns {Promise<{
 *   defaultKey: string,
 *   defaultModel: { provider: string, model: string } | null,
 *   groups: Array<{ id: string, name: string, models: Array<{ id: string, name: string, provider: string, value: string }> }>,
 *   options: Array<{ value: string, label: string, group: string, groupId: string, selection: { provider: string, model: string } }>,
 * } | null>}
 */
export async function listRegisteredModelCatalog(services) {
  const llm = services?.llm;
  const def = defaultModel(services?.agentDefaultModel);
  const providerNames = new Map();
  if (llm && typeof llm.listProviders === 'function') {
    try {
      const providers = await llm.listProviders();
      if (Array.isArray(providers)) {
        for (const p of providers) {
          const pid = typeof p === 'string' ? p.trim() : String(p?.id ?? p?.provider ?? '').trim();
          const pname = typeof p === 'object' && p ? String(p.name ?? p.displayName ?? p.label ?? pid).trim() : pid;
          if (pid) providerNames.set(pid, pname || pid);
        }
      }
    } catch {
      // Ignore provider listing errors.
    }
  }

  let registered = [];
  if (llm) {
    try {
      const refreshed = await refreshRegisteredModels(llm);
      if (Array.isArray(refreshed) && refreshed.length > 0) {
        registered = refreshed.map((item) => ({
          provider: item.provider,
          model: item.model,
          name: typeof item.meta?.name === 'string' && item.meta.name.trim()
            ? item.meta.name.trim()
            : (typeof item.meta?.displayName === 'string' && item.meta.displayName.trim() ? item.meta.displayName.trim() : item.model),
        }));
      }
    } catch {
      // Fallback to synchronous collector.
    }
    if (registered.length === 0) {
      registered = collectRegisteredModels(llm).map((item) => ({
        provider: item.provider,
        model: item.model,
        name: item.name || item.model,
      }));
    }
  }

  if (def && def.provider && def.model) {
    const hasDef = registered.some((item) => item.provider === def.provider && item.model === def.model);
    if (!hasDef) {
      registered.unshift({ provider: def.provider, model: def.model, name: def.model });
    }
  }

  if (registered.length === 0) return null;

  const groupMap = new Map();
  const options = [];
  const seen = new Set();
  for (const item of registered) {
    const provider = String(item.provider || '').trim();
    const model = String(item.model || '').trim();
    if (!provider || !model) continue;
    const value = `${provider}/${model}`;
    if (seen.has(value)) continue;
    seen.add(value);
    const label = String(item.name || model).trim() || model;
    const groupName = providerNames.get(provider) || provider;
    let group = groupMap.get(provider);
    if (!group) {
      group = { id: provider, name: groupName, models: [] };
      groupMap.set(provider, group);
    }
    group.models.push({ id: model, name: label, provider, value });
    options.push({
      value,
      label,
      group: groupName,
      groupId: provider,
      selection: { provider, model },
    });
  }

  if (options.length === 0) return null;
  const rawDefaultKey = def?.provider && def?.model ? `${def.provider}/${def.model}` : '';
  const defaultKey = options.some((opt) => opt.value === rawDefaultKey) ? rawDefaultKey : '';
  return {
    defaultKey,
    defaultModel: defaultKey ? { provider: def.provider, model: def.model } : null,
    groups: [...groupMap.values()],
    options,
  };
}

/**
 * Scan the Host LLM service for any registered decision/classifier models.
 * @param {object | null | undefined} llm
 * @returns {{ detected: boolean, models: Array<{ provider: string, model: string, name: string }>, primary: { provider: string, model: string, name: string } | null }}
 */
export function detectDecisionModels(llm) {
  const registered = collectRegisteredModels(llm);
  const models = [];
  for (const item of registered) {
    if (isDecisionModelDescriptor(item.meta) || isDecisionModelDescriptor(item.model) || isDecisionModelDescriptor(item.name)) {
      models.push({ provider: item.provider, model: item.model, name: item.name });
    }
  }
  return {
    detected: models.length > 0,
    models,
    primary: models[0] || null,
  };
}

/**
 * Inspect whether DSH's default model supports disabling thinking/reasoning,
 * or forces reasoning on (e.g. only exposes non-disable efforts such as low/medium/high).
 * @param {object | null | undefined} services
 * @returns {{ provider: string, model: string, hasReasoning: boolean, lowestEffort: string | null, canDisableThinking: boolean, forcedThinking: boolean } | null}
 */
export function inspectDefaultModelReasoning(services) {
  const def = defaultModel(services?.agentDefaultModel);
  if (!def) return null;

  const llm = services?.llm;
  let meta = null;
  if (llm && typeof llm.getModel === 'function') {
    try {
      const m = llm.getModel(def.provider, def.model);
      if (!swallowPromise(m) && m && typeof m === 'object') meta = m;
    } catch {
      meta = null;
    }
  }
  if (!meta && llm) {
    const found = collectRegisteredModels(llm).find(
      (item) => item.model === def.model && (!item.provider || item.provider === def.provider),
    );
    if (found) meta = found.meta;
  }

  const efforts = Array.isArray(meta?.reasoning?.efforts) ? meta.reasoning.efforts : [];
  const lowestEffort = pickLowestReasoningEffort(efforts) || null;
  const hasReasoning = Boolean(
    efforts.length > 0
    || meta?.reasoning === true
    || meta?.reasoning?.enabled === true
    || meta?.reasoning?.supported === true
    || meta?.reasoning?.forced === true
    || meta?.reasoning?.required === true,
  );
  const explicitForced = Boolean(meta?.reasoning?.forced === true || meta?.reasoning?.required === true);
  const canDisableThinking = !hasReasoning
    || (!explicitForced && (efforts.length === 0 ? meta?.reasoning?.optional === true : isDisableReasoningEffort(lowestEffort)));
  const forcedThinking = hasReasoning && !canDisableThinking;

  return {
    provider: def.provider,
    model: def.model,
    hasReasoning,
    lowestEffort,
    canDisableThinking,
    forcedThinking,
  };
}

/**
 * Resolve a custom API key string: either an environment variable reference
 * (`DECISION_API_KEY` or `$DECISION_API_KEY`) or a literal secret. Never log the token.
 * @param {unknown} rawKey
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ token: string, kind: 'env' | 'inline' | 'none', envName?: string }}
 */
export function resolveDecisionApiKey(rawKey, env = process.env) {
  const raw = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!raw) return { token: '', kind: 'none' };
  const m = raw.match(ENV_VAR_NAME_RE);
  if (m) {
    const envName = m[1];
    const fromEnv = typeof env?.[envName] === 'string' ? env[envName].trim() : '';
    if (fromEnv) return { token: fromEnv, kind: 'env', envName };
    if (raw.startsWith('$')) return { token: '', kind: 'env', envName };
  }
  return { token: raw, kind: 'inline' };
}

/**
 * Compute the 3-state rule-learning model environment for both the settings UI and runner.
 * Never returns raw API keys.
 * @param {object | null | undefined} services
 * @param {object | null | undefined} settings
 * @param {Record<string, string | undefined>} [env]
 */
export function inspectLearnModelEnvironment(services, settings = {}, env = process.env) {
  const mode = LEARN_MODEL_MODES.includes(settings?.learnModelMode) ? settings.learnModelMode : 'auto';
  const detected = detectDecisionModels(services?.llm);
  const defaultInfo = inspectDefaultModelReasoning(services);
  const customBaseUrl = sanitizeDecisionBaseUrl(settings?.learnDecisionBaseUrl);
  const customModel = typeof settings?.learnDecisionModel === 'string' ? settings.learnDecisionModel.trim() : '';
  const keyInfo = resolveDecisionApiKey(settings?.learnDecisionApiKey, env);
  const customConfigured = Boolean(customBaseUrl && customModel);

  const detectedDecision = detected.primary
    ? { provider: detected.primary.provider, model: detected.primary.model, name: detected.primary.name }
    : null;

  let activeSource = 'none';
  let activeModel = null;
  if (mode === 'custom' && customConfigured) {
    activeSource = 'custom-decision';
    activeModel = { provider: 'custom', model: customModel, name: customModel };
  } else if (mode === 'auto' && detectedDecision) {
    activeSource = 'host-decision';
    activeModel = detectedDecision;
  } else if (defaultInfo) {
    activeSource = 'host-default';
    activeModel = { provider: defaultInfo.provider, model: defaultInfo.model, name: defaultInfo.model };
  }

  let envState = 'none';
  if (detectedDecision || (mode === 'custom' && customConfigured)) {
    envState = 'detected';
  } else if (defaultInfo?.forcedThinking) {
    envState = 'forced_thinking';
  }

  return {
    mode,
    envState,
    activeSource,
    activeModel,
    detectedDecision,
    detectedModels: detected.models,
    defaultModel: defaultInfo,
    customDecision: {
      configured: customConfigured,
      baseUrl: customBaseUrl,
      model: customModel,
      hasApiKey: keyInfo.kind !== 'none' && Boolean(keyInfo.token),
      apiKeyKind: keyInfo.kind,
      ...(keyInfo.envName ? { apiKeyEnvName: keyInfo.envName } : {}),
    },
  };
}

/**
 * Total billed input tokens for one `@deepseek-ai/dsh-llm` usage record.
 * `dsh-llm` keeps `inputTokens` (uncached), `cacheReadTokens`, and `cacheWriteTokens` disjoint.
 * @param {object | null | undefined} usage
 * @returns {number}
 */
export function totalInputTokens(usage) {
  if (!usage || typeof usage !== 'object') return 0;
  let sum = 0;
  for (const key of ['inputTokens', 'cacheReadTokens', 'cacheWriteTokens']) {
    const value = Number(usage[key]);
    if (Number.isFinite(value) && value > 0) sum += value;
  }
  return sum;
}

export class DshLlmError extends Error {
  constructor(message, { code = 'LLM_FAILED', finish, usage, rawText } = {}) {
    super(message);
    this.name = 'DshLlmError';
    this.code = code;
    this.component = 'llm';
    if (finish !== undefined) this.finish = finish;
    if (usage !== undefined) this.usage = usage;
    if (rawText !== undefined) this.rawText = rawText;
  }
}

/**
 * `{ provider, model, reasoningEffort? }` of DSH's background default model, or null.
 * @param {object | null | undefined} selectionService
 */
export function defaultModel(selectionService) {
  try {
    const selected = selectionService?.currentSelection?.();
    if (selected?.provider && selected?.model) {
      const out = { provider: String(selected.provider), model: String(selected.model) };
      if (typeof selected.reasoningEffort === 'string' && selected.reasoningEffort) {
        out.reasoningEffort = selected.reasoningEffort;
      }
      return out;
    }
  } catch {
    // No selection is a normal fallback path.
  }
  return null;
}

/**
 * Whether `provider` is registered with `llm` (true when the service cannot list them).
 * @param {object | null | undefined} llm
 * @param {string} provider
 */
export function providerListed(llm, provider) {
  try {
    const listed = llm?.listProviders?.();
    if (!Array.isArray(listed)) return true;
    return listed.some((item) => (typeof item === 'string' ? item : item?.id ?? item?.provider ?? item?.name) === provider);
  } catch {
    return true;
  }
}

/**
 * Wait (bounded) until `provider` is registered with the llm service.
 * @param {object | null | undefined} llm
 * @param {string} provider
 * @param {{ timeoutMs?: number, intervalMs?: number, signal?: AbortSignal }} [opts]
 */
export async function waitForProvider(llm, provider, { timeoutMs = 1_000, intervalMs = 50, signal } = {}) {
  if (typeof llm?.listProviders !== 'function') return true;
  const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0);
  while (!providerListed(llm, provider)) {
    if (signal?.aborted) return false;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return true;
}

/**
 * Sum two usage records (`{ inputTokens, outputTokens, totalTokens }`).
 * @param {object | null | undefined} total
 * @param {object | null | undefined} usage
 */
export function addUsage(total, usage) {
  const out = { inputTokens: 0, outputTokens: 0, totalTokens: 0, ...(total ?? {}) };
  if (!usage || typeof usage !== 'object') return out;
  for (const key of ['inputTokens', 'outputTokens', 'totalTokens', 'reasoningTokens', 'cacheReadTokens', 'cacheWriteTokens']) {
    const value = Number(usage[key]);
    if (Number.isFinite(value) && value > 0) out[key] = (out[key] ?? 0) + value;
  }
  if (!(Number(usage.totalTokens) > 0)) {
    const outTok = Number(usage.outputTokens);
    const sum = totalInputTokens(usage) + (Number.isFinite(outTok) && outTok > 0 ? outTok : 0);
    if (sum > 0) out.totalTokens += sum;
  }
  return out;
}

/**
 * Extract a balanced top-level `{ ... }` JSON object substring from text.
 * @param {string} text
 * @returns {string | null}
 */
function findBalancedJsonObject(text) {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function tryParseJsonObject(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Parse a single JSON object from raw model output (handles optional ```json ... ``` fences).
 * @param {string} rawText
 * @returns {object | null}
 */
function parseJsonObjectFromText(rawText) {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return null;

  const direct = tryParseJsonObject(trimmed);
  if (direct) return direct;

  // Fenced code block (```json ... ``` or ``` ... ```)
  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match;
  while ((match = fenceRe.exec(trimmed)) !== null) {
    const inner = match[1].trim();
    const parsed = tryParseJsonObject(inner);
    if (parsed) return parsed;
    const balancedInner = findBalancedJsonObject(inner);
    if (balancedInner) {
      const parsedBalanced = tryParseJsonObject(balancedInner);
      if (parsedBalanced) return parsedBalanced;
    }
  }

  // Fallback: first balanced `{ ... }` object in text
  const balanced = findBalancedJsonObject(trimmed);
  if (balanced) {
    const parsed = tryParseJsonObject(balanced);
    if (parsed) return parsed;
  }

  return null;
}

function createLinkedAbort(timeoutMs, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;
  let timer = null;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`LLM request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

/**
 * Execute one out-of-session learning JSON completion against DSH's LLM service.
 *
 * @param {{ llm?: object, agentDefaultModel?: object }} services
 * @param {{
 *   system?: string,
 *   prompt?: string,
 *   maxTokens?: number,
 *   temperature?: number,
 *   timeoutMs?: number,
 *   signal?: AbortSignal,
 *   selection?: { provider: string, model: string, reasoningEffort?: string },
 *   providerWaitMs?: number,
 * }} [req]
 * @returns {Promise<{ json: object, rawText: string, usage: object | null, model: { provider: string, model: string, reasoningEffort?: string }, finish: object | null }>}
 */
export async function completeLearningJson(
  services,
  {
    system,
    prompt,
    maxTokens = 16000,
    temperature = 0,
    timeoutMs = DEFAULT_LEARN_TIMEOUT_MS,
    signal,
    selection: explicitSelection,
    providerWaitMs = 1_000,
  } = {},
) {
  const llm = services?.llm;
  if (!llm || typeof llm.stream !== 'function') {
    throw new DshLlmError('LLM service is not available', { code: 'NO_SERVICE' });
  }
  const selection = explicitSelection?.provider && explicitSelection?.model
    ? {
        provider: String(explicitSelection.provider),
        model: String(explicitSelection.model),
        ...(typeof explicitSelection.reasoningEffort === 'string' && explicitSelection.reasoningEffort
          ? { reasoningEffort: explicitSelection.reasoningEffort }
          : {}),
      }
    : defaultModel(services?.agentDefaultModel);
  if (!selection) {
    throw new DshLlmError('No model is selected', { code: 'NO_MODEL' });
  }

  const abortCtx = createLinkedAbort(timeoutMs, signal);
  try {
    if (abortCtx.signal.aborted) {
      throw new DshLlmError(
        abortCtx.didTimeout() ? 'model call timed out' : 'model call aborted',
        { code: abortCtx.didTimeout() ? 'TIMEOUT' : 'ABORTED' },
      );
    }

    await waitForProvider(llm, selection.provider, {
      timeoutMs: providerWaitMs,
      signal: abortCtx.signal,
    });

    if (abortCtx.signal.aborted) {
      throw new DshLlmError(
        abortCtx.didTimeout() ? 'model call timed out' : 'model call aborted',
        { code: abortCtx.didTimeout() ? 'TIMEOUT' : 'ABORTED' },
      );
    }

    const controls = {};
    if (Number.isFinite(temperature)) controls.temperature = temperature;
    if (Number.isInteger(maxTokens) && maxTokens > 0) controls.maxTokens = maxTokens;

    let config = { provider: selection.provider, model: selection.model, ...controls };
    let streamOf = (options) => llm.stream(options);

    if (typeof llm.prepareCall === 'function') {
      let prepared;
      try {
        prepared = await llm.prepareCall(config, abortCtx.signal, (current, model) => {
          const effortId = pickLowestReasoningEffort(model?.reasoning?.efforts);
          const next = { ...current, ...controls };
          return effortId === undefined ? next : { ...next, reasoningEffort: effortId };
        });
      } catch (error) {
        if (abortCtx.didTimeout()) {
          throw new DshLlmError('model call timed out', { code: 'TIMEOUT' });
        }
        if (abortCtx.signal.aborted || isAbortError(error)) {
          throw new DshLlmError('model call aborted', { code: 'ABORTED' });
        }
        const code = typeof error?.code === 'string' ? error.code : 'LLM_FAILED';
        throw new DshLlmError(`${code}: ${error instanceof Error ? error.message : String(error)}`, { code });
      }
      config = { ...(prepared?.config ?? config) };
      if (typeof prepared?.stream === 'function') {
        streamOf = (options) => prepared.stream(options);
      }
    }

    // X22: never attach sessionId; always attach purpose = LEARN_PURPOSE.
    const { sessionId: _ignoredSessionId, ...safeConfig } = config;
    const options = {
      ...safeConfig,
      messages: [{ role: 'user', content: [{ type: 'text', text: String(prompt ?? '') }] }],
      purpose: LEARN_PURPOSE,
      signal: abortCtx.signal,
    };
    if (typeof system === 'string' && system) {
      options.system = system;
    }

    const parts = [];
    let usage = null;
    let finish = null;
    try {
      for await (const chunk of streamOf(options)) {
        if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
          parts.push(chunk.text);
        } else if (chunk?.type === 'usage' && chunk.usage && typeof chunk.usage === 'object') {
          usage = chunk.usage;
        } else if (chunk?.type === 'finish') {
          finish = chunk.reason ?? chunk.finish ?? null;
        }
      }
    } catch (error) {
      if (abortCtx.didTimeout()) {
        throw new DshLlmError('model call timed out', { code: 'TIMEOUT', usage });
      }
      if (abortCtx.signal.aborted || isAbortError(error)) {
        throw new DshLlmError('model call aborted', { code: 'ABORTED', usage });
      }
      throw new DshLlmError(error instanceof Error ? error.message : String(error), {
        code: typeof error?.code === 'string' ? error.code : 'LLM_FAILED',
        usage,
      });
    }

    const kind = finish?.kind;
    if (abortCtx.didTimeout()) {
      throw new DshLlmError('model call timed out', { code: 'TIMEOUT', finish, usage });
    }
    if (kind === 'aborted' || abortCtx.signal.aborted) {
      throw new DshLlmError('model call aborted', { code: 'ABORTED', finish, usage });
    }
    if (kind === 'error') {
      if (isAbortError(finish.failure)) {
        throw new DshLlmError('model call aborted', { code: 'ABORTED', finish, usage });
      }
      const code = typeof finish.failure?.code === 'string' ? finish.failure.code : 'LLM_FAILED';
      throw new DshLlmError(`${code}: ${finish.failure?.message ?? 'model call failed'}`, { code, finish, usage });
    }

    const rawText = parts.join('');
    if (kind === 'max-tokens') {
      const error = new DshLlmError('model answer was cut off (max tokens)', {
        code: 'MAX_TOKENS',
        finish,
        usage,
        rawText,
      });
      error.text = rawText;
      throw error;
    }

    const json = parseJsonObjectFromText(rawText);
    if (!json) {
      throw new DshLlmError('model answer was not a valid JSON object', {
        code: 'BAD_JSON',
        finish,
        usage,
        rawText,
      });
    }

    return {
      json,
      rawText,
      usage,
      model: selection,
      finish,
    };
  } finally {
    abortCtx.cleanup();
  }
}

function normalizeChoiceToken(token, options) {
  const clean = String(token ?? '').trim().toLowerCase().replace(/^["'`({\s]+|["'`.,:;)}\s]+$/g, '');
  if (!clean) return null;
  for (const opt of options) {
    if (clean === opt.toLowerCase()) return opt;
  }
  return null;
}

/**
 * Extract calibrated option probabilities from OpenAI-style `logprobs.content`, if present.
 * @param {object | null | undefined} logprobs
 * @param {readonly string[]} options
 * @returns {Record<string, number> | null}
 */
export function extractLogprobDistribution(logprobs, options) {
  const content = Array.isArray(logprobs?.content) ? logprobs.content : [];
  if (!content.length || !Array.isArray(options) || options.length === 0) return null;

  for (const item of content) {
    const topList = Array.isArray(item?.top_logprobs) && item.top_logprobs.length
      ? item.top_logprobs
      : (typeof item?.token === 'string' && Number.isFinite(Number(item?.logprob)) ? [item] : []);
    if (!topList.length) continue;

    const mass = new Map();
    for (const cand of topList) {
      const matched = normalizeChoiceToken(cand?.token, options);
      const lp = Number(cand?.logprob);
      if (!matched || !Number.isFinite(lp)) continue;
      const p = Math.exp(Math.min(0, lp));
      mass.set(matched, (mass.get(matched) || 0) + p);
    }
    if (mass.size === 0) continue;

    const total = [...mass.values()].reduce((acc, v) => acc + v, 0);
    if (!(total > 0)) continue;

    const out = {};
    for (const opt of options) {
      out[opt] = Number(((mass.get(opt) || 0) / total).toFixed(4));
    }
    return out;
  }
  return null;
}

/**
 * Parse a closed-set decision choice + calibrated confidence from model JSON, raw text, and/or logprobs.
 * @param {{ json?: object | null, rawText?: string, logprobs?: object | null, options: readonly string[] }} input
 * @returns {{ choice: string, confidence: number, probabilities: Record<string, number>, reason: string, calibrated: boolean } | null}
 */
export function parseDecisionResult({ json, rawText = '', logprobs = null, options = [] } = {}) {
  if (!Array.isArray(options) || options.length === 0) return null;
  const parsedJson = json && typeof json === 'object' ? json : parseJsonObjectFromText(rawText);
  const logprobDist = extractLogprobDistribution(logprobs, options);

  // 1. Check probabilities map in JSON (e.g. { probabilities: { code: 0.1, doc: 0.9 } }).
  let jsonDist = null;
  const rawProbs = parsedJson?.probabilities ?? parsedJson?.scores ?? parsedJson?.probs;
  if (rawProbs && typeof rawProbs === 'object' && !Array.isArray(rawProbs)) {
    const map = {};
    let sum = 0;
    for (const opt of options) {
      const val = Number(rawProbs[opt] ?? rawProbs[opt.toLowerCase()]);
      if (Number.isFinite(val) && val >= 0) {
        map[opt] = val;
        sum += val;
      }
    }
    if (sum > 0) {
      jsonDist = {};
      for (const opt of options) {
        jsonDist[opt] = Number(((map[opt] || 0) / sum).toFixed(4));
      }
    }
  }

  let choice = null;
  const rawChoice = parsedJson?.choice ?? parsedJson?.label ?? parsedJson?.class ?? parsedJson?.decision ?? parsedJson?.mode;
  if (typeof rawChoice === 'string') {
    choice = normalizeChoiceToken(rawChoice, options);
  }
  if (!choice && rawText) {
    choice = normalizeChoiceToken(rawText, options);
  }
  if (!choice && logprobDist) {
    let bestOpt = null;
    let bestVal = -1;
    for (const opt of options) {
      if ((logprobDist[opt] || 0) > bestVal) {
        bestVal = logprobDist[opt] || 0;
        bestOpt = opt;
      }
    }
    choice = bestOpt;
  }
  if (!choice && jsonDist) {
    let bestOpt = null;
    let bestVal = -1;
    for (const opt of options) {
      if ((jsonDist[opt] || 0) > bestVal) {
        bestVal = jsonDist[opt] || 0;
        bestOpt = opt;
      }
    }
    choice = bestOpt;
  }
  if (!choice) return null;

  const probabilities = logprobDist || jsonDist || Object.fromEntries(options.map((o) => [o, o === choice ? 0.75 : 0]));
  let confidence = NaN;
  if (logprobDist && Number.isFinite(logprobDist[choice])) {
    confidence = logprobDist[choice];
  } else if (jsonDist && Number.isFinite(jsonDist[choice])) {
    confidence = jsonDist[choice];
  } else {
    const rawConf = Number(parsedJson?.confidence ?? parsedJson?.probability ?? parsedJson?.prob ?? parsedJson?.score);
    if (Number.isFinite(rawConf)) {
      confidence = rawConf > 1 && rawConf <= 100 ? rawConf / 100 : rawConf;
    }
  }
  if (!Number.isFinite(confidence)) confidence = 0.75;
  confidence = Math.max(0, Math.min(1, Number(confidence.toFixed(4))));

  const reason = typeof parsedJson?.reason === 'string' ? parsedJson.reason.trim().slice(0, 200) : '';
  return {
    choice,
    confidence,
    probabilities,
    reason,
    calibrated: Boolean(logprobDist || jsonDist || Number.isFinite(Number(parsedJson?.confidence ?? parsedJson?.probability))),
  };
}

function normalizeOpenAiUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inputTokens = Number(raw.prompt_tokens ?? raw.input_tokens ?? raw.inputTokens) || 0;
  const outputTokens = Number(raw.completion_tokens ?? raw.output_tokens ?? raw.outputTokens) || 0;
  const totalTokens = Number(raw.total_tokens ?? raw.totalTokens) || (inputTokens + outputTokens);
  return { inputTokens, outputTokens, totalTokens };
}

async function callSystemOneDecision({
  baseUrl,
  model,
  headers,
  system,
  prompt,
  options,
  signal,
  startedAt,
  fetchImpl,
}) {
  const endpointUrl = baseUrl.endsWith('/systemone')
    ? baseUrl
    : (baseUrl.endsWith('/v1') ? `${baseUrl}/systemone` : `${baseUrl}/v1/systemone`);
  const criteria = Object.fromEntries(options.map((opt) => [opt, String(opt)]));
  const body = {
    model,
    state: { context: String(prompt ?? '') },
    questions: {
      decision: {
        type: 'choice',
        instructions: String(system || 'Select the best matching option from criteria based on context.'),
        criteria,
      },
    },
  };
  const res = await fetchImpl(endpointUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const code = res.status === 401 || res.status === 403 ? 'AUTH' : (res.status === 429 ? 'RATE_LIMIT' : 'LLM_FAILED');
    throw new DshLlmError(`Decision model HTTP ${res.status}`, { code });
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new DshLlmError('Decision model response was not valid JSON', { code: 'BAD_JSON' });
  }
  const ans = data?.answers?.decision || null;
  const parsed = parseDecisionResult({
    json: ans ? { choice: ans.choice, confidence: ans.confidence, probabilities: ans.probabilities } : null,
    rawText: ans?.choice ? String(ans.choice) : '',
    options,
  });
  if (!parsed) {
    throw new DshLlmError('Decision model answer did not match allowed options', { code: 'BAD_JSON' });
  }
  return {
    ...parsed,
    rawText: JSON.stringify(ans || {}),
    usage: normalizeOpenAiUsage(data?.usage),
    latencyMs: Date.now() - startedAt,
    model: { provider: 'custom', model },
  };
}

async function callOpenAiCompatibleDecision({
  baseUrl,
  model,
  apiKey,
  system,
  prompt,
  options,
  maxTokens = 160,
  timeoutMs = DEFAULT_DECISION_TIMEOUT_MS,
  signal,
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  if (isInsecureDecisionBaseUrl(baseUrl)) {
    throw new DshLlmError('Custom decision model Base URL must use https (plain http only for localhost)', { code: 'INSECURE_URL' });
  }
  const cleanBase = sanitizeDecisionBaseUrl(baseUrl);
  if (!cleanBase) throw new DshLlmError('Invalid custom decision model Base URL', { code: 'INVALID_CONFIG' });
  const cleanModel = typeof model === 'string' ? model.trim() : '';
  if (!cleanModel) throw new DshLlmError('Missing custom decision model ID', { code: 'INVALID_CONFIG' });
  if (typeof fetchImpl !== 'function') throw new DshLlmError('HTTP fetch is unavailable', { code: 'NO_SERVICE' });

  const resolvedKey = resolveDecisionApiKey(apiKey, env);
  const endpointUrl = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : (cleanBase.endsWith('/v1') ? `${cleanBase}/chat/completions` : `${cleanBase}/chat/completions`);
  const headers = { 'content-type': 'application/json' };
  if (resolvedKey.token) headers.authorization = `Bearer ${resolvedKey.token}`;

  const abortCtx = createLinkedAbort(timeoutMs, signal);
  const startedAt = Date.now();
  const endpointCacheKey = `${cleanBase}::${cleanModel}`;
  const canTrySystemOne = !cleanBase.endsWith('/chat/completions');
  try {
    if (cleanBase.endsWith('/systemone') || (canTrySystemOne && SYSTEM_ONE_ENDPOINT_CACHE.has(endpointCacheKey))) {
      try {
        return await callSystemOneDecision({
          baseUrl: cleanBase,
          model: cleanModel,
          headers,
          system,
          prompt,
          options,
          signal: abortCtx.signal,
          startedAt,
          fetchImpl,
        });
      } catch (err) {
        if (cleanBase.endsWith('/systemone')) throw err;
        // Cached protocol hint is stale; fall through to standard chat/completions.
        SYSTEM_ONE_ENDPOINT_CACHE.delete(endpointCacheKey);
      }
    }

    const sendOnce = async (withLogprobs) => {
      const body = {
        model: cleanModel,
        messages: [
          ...(system ? [{ role: 'system', content: String(system) }] : []),
          { role: 'user', content: String(prompt ?? '') },
        ],
        temperature: 0,
        max_tokens: maxTokens,
        ...(withLogprobs ? { logprobs: true, top_logprobs: Math.min(5, Math.max(2, options.length + 1)) } : {}),
      };
      const res = await fetchImpl(endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: abortCtx.signal,
      });
      return res;
    };

    let res = await sendOnce(true);
    if (res.status === 404 && canTrySystemOne) {
      const s1 = await callSystemOneDecision({
        baseUrl: cleanBase,
        model: cleanModel,
        headers,
        system,
        prompt,
        options,
        signal: abortCtx.signal,
        startedAt,
        fetchImpl,
      });
      SYSTEM_ONE_ENDPOINT_CACHE.add(endpointCacheKey);
      return s1;
    }
    if ((res.status === 400 || res.status === 422)) {
      // Retry once without logprobs if the provider does not support the parameter.
      res = await sendOnce(false);
    }

    // Some gateways host dedicated decision models on `/v1/systemone` and reject
    // `/v1/chat/completions` with 400/405/422/501 when a decision-only model is requested.
    if (!res.ok && canTrySystemOne && (res.status === 400 || res.status === 405 || res.status === 422 || res.status === 501)) {
      try {
        const s1 = await callSystemOneDecision({
          baseUrl: cleanBase,
          model: cleanModel,
          headers,
          system,
          prompt,
          options,
          signal: abortCtx.signal,
          startedAt,
          fetchImpl,
        });
        SYSTEM_ONE_ENDPOINT_CACHE.add(endpointCacheKey);
        return s1;
      } catch (s1Err) {
        if (s1Err instanceof DshLlmError && (s1Err.code === 'AUTH' || s1Err.code === 'RATE_LIMIT')) {
          throw s1Err;
        }
        // Preserve the primary chat/completions error status below.
      }
    }

    if (!res.ok) {
      const code = res.status === 401 || res.status === 403 ? 'AUTH' : (res.status === 429 ? 'RATE_LIMIT' : 'LLM_FAILED');
      throw new DshLlmError(`Decision model HTTP ${res.status}`, { code });
    }

    let data;
    try {
      data = await res.json();
    } catch {
      throw new DshLlmError('Decision model response was not valid JSON', { code: 'BAD_JSON' });
    }

    const first = Array.isArray(data?.choices) ? data.choices[0] : null;
    const rawText = typeof first?.message?.content === 'string'
      ? first.message.content
      : (typeof first?.text === 'string' ? first.text : '');
    const finishReason = first?.finish_reason || null;
    const usage = normalizeOpenAiUsage(data?.usage);

    if (finishReason === 'length' && !rawText.trim()) {
      throw new DshLlmError('Decision model output was cut off', { code: 'MAX_TOKENS', usage });
    }

    const parsed = parseDecisionResult({
      rawText,
      logprobs: first?.logprobs || null,
      options,
    });
    if (!parsed) {
      throw new DshLlmError('Decision model answer did not match allowed options', { code: 'BAD_JSON', usage, rawText });
    }

    return {
      ...parsed,
      rawText,
      usage,
      latencyMs: Date.now() - startedAt,
      model: { provider: 'custom', model: cleanModel },
    };
  } catch (error) {
    if (error instanceof DshLlmError) throw error;
    if (abortCtx.didTimeout()) throw new DshLlmError('Decision model call timed out', { code: 'TIMEOUT' });
    if (abortCtx.signal.aborted || isAbortError(error)) throw new DshLlmError('Decision model call aborted', { code: 'ABORTED' });
    throw new DshLlmError(error instanceof Error ? error.message : 'Decision model request failed', { code: 'LLM_FAILED' });
  } finally {
    abortCtx.cleanup();
  }
}

/**
 * Execute one closed-set decision classification via either a Host-registered decision model
 * or a custom OpenAI-compatible decision endpoint.
 *
 * @param {{ llm?: object, agentDefaultModel?: object }} services
 * @param {{
 *   target: { kind: 'host', provider: string, model: string } | { kind: 'custom', baseUrl: string, model: string, apiKey?: string },
 *   system?: string,
 *   prompt: string,
 *   options: readonly string[],
 *   maxTokens?: number,
 *   timeoutMs?: number,
 *   signal?: AbortSignal,
 *   env?: Record<string, string | undefined>,
 *   fetchImpl?: typeof fetch,
 * }} req
 */
export async function completeDecisionChoice(services, req) {
  const { target, system, prompt, options, maxTokens = 160, timeoutMs = DEFAULT_DECISION_TIMEOUT_MS, signal, env, fetchImpl } = req || {};
  if (!target || typeof target !== 'object') {
    throw new DshLlmError('No decision model target specified', { code: 'NO_MODEL' });
  }
  if (target.kind === 'custom') {
    return callOpenAiCompatibleDecision({
      baseUrl: target.baseUrl,
      model: target.model,
      apiKey: target.apiKey,
      system,
      prompt,
      options,
      maxTokens,
      timeoutMs,
      signal,
      env,
      fetchImpl,
    });
  }

  const startedAt = Date.now();
  const res = await completeLearningJson(services, {
    system,
    prompt,
    maxTokens,
    temperature: 0,
    timeoutMs,
    signal,
    selection: { provider: target.provider, model: target.model },
  });
  const parsed = parseDecisionResult({
    json: res.json,
    rawText: res.rawText,
    options,
  });
  if (!parsed) {
    throw new DshLlmError('Decision model answer did not match allowed options', {
      code: 'BAD_JSON',
      usage: res.usage,
      rawText: res.rawText,
    });
  }
  return {
    ...parsed,
    rawText: res.rawText,
    usage: res.usage,
    latencyMs: Date.now() - startedAt,
    model: res.model,
  };
}

/**
 * Run a single minimal closed-set connectivity probe against a custom OpenAI-compatible
 * decision model endpoint. Never echoes the API key.
 * @param {{ baseUrl?: string, model?: string, apiKey?: string }} config
 * @param {{ timeoutMs?: number, env?: Record<string, string | undefined>, fetchImpl?: typeof fetch }} [opts]
 */
export async function testDecisionEndpoint(config, opts = {}) {
  if (isInsecureDecisionBaseUrl(config?.baseUrl)) {
    return {
      ok: false,
      latencyMs: 0,
      model: typeof config?.model === 'string' ? config.model.trim() : '',
      supportsProbabilities: false,
      errorCode: 'INSECURE_URL',
      error: 'Base URL must use https (plain http only for localhost)',
    };
  }
  const cleanBase = sanitizeDecisionBaseUrl(config?.baseUrl);
  const cleanModel = typeof config?.model === 'string' ? config.model.trim() : '';
  if (!cleanBase || !cleanModel) {
    return {
      ok: false,
      latencyMs: 0,
      model: cleanModel,
      supportsProbabilities: false,
      errorCode: 'INVALID_CONFIG',
      error: 'Base URL and Model ID are required',
    };
  }
  try {
    const res = await callOpenAiCompatibleDecision({
      baseUrl: cleanBase,
      model: cleanModel,
      apiKey: config?.apiKey,
      system: 'You are a strict closed-set classifier. Reply ONLY with a JSON object: {"choice":"<one of options>","confidence":<0..1>}.',
      prompt: 'Classify path "README.md" for test-reminder relevance.\nOptions: ["code", "doc"]',
      options: ['code', 'doc'],
      maxTokens: 64,
      timeoutMs: opts.timeoutMs ?? 15_000,
      env: opts.env,
      fetchImpl: opts.fetchImpl,
    });
    return {
      ok: true,
      latencyMs: res.latencyMs,
      model: cleanModel,
      supportsProbabilities: res.calibrated,
      choice: res.choice,
      confidence: res.confidence,
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: 0,
      model: cleanModel,
      supportsProbabilities: false,
      errorCode: typeof error?.code === 'string' ? error.code : 'LLM_FAILED',
      error: error instanceof Error ? error.message : 'Connection test failed',
    };
  }
}

/** Safe lookup for out-of-session LLM services on a Cordis context (gate X22). */
export function resolveLlmServicesFromCtx(ctx) {
  let llm = null;
  let agentDefaultModel = null;
  try { llm = ctx?.get?.('llm') ?? null; } catch { llm = null; }
  try { agentDefaultModel = ctx?.get?.('agentDefaultModel') ?? null; } catch { agentDefaultModel = null; }
  return { llm, agentDefaultModel };
}

/**
 * Out-of-session JSON completion against a configured custom OpenAI-compatible
 * endpoint (matching `runner.js` `custom-decision` credentials & HTTPS guard).
 */
export async function completeCustomLearningJson({
  baseUrl,
  model,
  apiKey,
  system,
  prompt,
  maxTokens = 280,
  timeoutMs = DEFAULT_DECISION_TIMEOUT_MS,
  signal,
  env = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (isInsecureDecisionBaseUrl(baseUrl)) {
    throw new DshLlmError('Custom decision model Base URL must use https', { code: 'INSECURE_URL' });
  }
  const cleanBase = sanitizeDecisionBaseUrl(baseUrl);
  const cleanModel = typeof model === 'string' ? model.trim() : '';
  if (!cleanBase || !cleanModel) {
    throw new DshLlmError('Invalid custom decision model configuration', { code: 'INVALID_CONFIG' });
  }
  if (typeof fetchImpl !== 'function') {
    throw new DshLlmError('HTTP fetch is unavailable', { code: 'NO_SERVICE' });
  }
  const resolvedKey = resolveDecisionApiKey(apiKey, env);
  const endpointUrl = cleanBase.endsWith('/chat/completions') ? cleanBase : `${cleanBase}/chat/completions`;
  const headers = { 'content-type': 'application/json' };
  if (resolvedKey.token) headers.authorization = `Bearer ${resolvedKey.token}`;

  const abortCtx = createLinkedAbort(timeoutMs, signal);
  try {
    const res = await fetchImpl(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cleanModel,
        messages: [
          ...(system ? [{ role: 'system', content: String(system) }] : []),
          { role: 'user', content: String(prompt ?? '') },
        ],
        temperature: 0,
        max_tokens: maxTokens,
      }),
      signal: abortCtx.signal,
    });
    if (!res.ok) {
      throw new DshLlmError(`Custom learning HTTP ${res.status}`, {
        code: res.status === 401 || res.status === 403 ? 'AUTH' : (res.status === 429 ? 'RATE_LIMIT' : 'LLM_FAILED'),
      });
    }
    const data = await res.json();
    const first = Array.isArray(data?.choices) ? data.choices[0] : null;
    const rawText = typeof first?.message?.content === 'string'
      ? first.message.content
      : (typeof first?.text === 'string' ? first.text : '');
    return {
      json: parseJsonObjectFromText(rawText),
      rawText,
      usage: normalizeOpenAiUsage(data?.usage),
      model: cleanModel,
    };
  } finally {
    abortCtx.dispose?.();
  }
}
