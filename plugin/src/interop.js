/**
 * Optional sibling-plugin contracts (SPEC §3, FR-18), Phase 1.
 *
 * - `strataBudget.pressure(session)` (version 1 or later, §3.1 rule 5): sampled only at `turn/end` and during
 *   reconcile, for sessions this process holds; cached as `{ ratio, at }`. `stage` is
 *   never read (it ignores the window size). From v2 on, the same sample also reads
 *   `lines(session)` for the board thresholds `{ showMin, redMin }` (S5, §4.6).
 * - `strata/fold-landed`: validated, then only `{ foldId, tier, topic ≤60 redacted, at }`
 *   is kept. `summary` is never stored.
 * - `mem0Context`: Phase 2. Phase 1 only reports whether a v1 service is present; no
 *   background, no milestone.
 *
 * Every service is looked up at use time (`ctx.get?.(name)`), every call is wrapped in
 * try/catch, and an older `version`, a newer one that no longer serves this Slate (`compat`)
 * or a wrong shape counts as "not installed" for the board (§3.1, §3.4); a newer version that
 * still serves it links as usual. The settings card tells the reasons apart (`src/family.js`).
 * Optional features go by what the service offers (`version >= 2` and a `lines` function),
 * never by an exact version.
 */

import { redactBlock, redactLine } from './redact.js';
import { checkContract, familyFromChecks, siblingInstalled } from './family.js';

export { siblingInstalled };

/**
 * `strataBudget` versions this Slate knows (§3.1 rule 5): v2 only adds `lines()`. A later
 * version links too while its `compat` is at most 2 (src/family.js).
 */
export const STRATA_BUDGET_VERSIONS = Object.freeze([1, 2]);
export const MEM0_CONTEXT_VERSION = 1;
export const MEM0_RECALL_VERSION = 1;
export const MEM0_RECALL_TIMEOUT_MS = 3000;
export const MEM0_RECALL_MAX_LIMIT = 20;
export const MEM0_RECALL_MAX_ITEM_CHARS = 500;
export const MEM0_RECALL_MAX_TOTAL_CHARS = 6000;
export const RATIO_SHOW_MIN = 0.65;

/**
 * Slate's contract table (family spec §1.3 ① ②). `checkContract` tells why a contract does not
 * hold: missing or older than accepted → old, newer and no longer serving this Slate (`compat`
 * above the known versions, or a missing method) → new, `available()` false → off, `ctx.get` /
 * `available()` throwing → error. Newer and still serving → linked at that version.
 */
export const STRATA_CONTRACT = Object.freeze({
  service: 'strataBudget',
  versions: STRATA_BUDGET_VERSIONS,
  shapeOk: (svc) => typeof svc.pressure === 'function',
});
export const MEM0_CONTRACT = Object.freeze({
  service: 'mem0Context',
  versions: Object.freeze([MEM0_CONTEXT_VERSION]),
  shapeOk: (svc) => typeof svc.available === 'function',
  available: (svc) => svc.available(),
});
export const MEM0_RECALL_CONTRACT = Object.freeze({
  service: 'mem0Recall',
  versions: Object.freeze([MEM0_RECALL_VERSION]),
  shapeOk: (svc) => typeof svc.capabilities === 'function' && typeof svc.search === 'function',
});

/** `strataBudget` with its reason: `{ ok: true, version, svc }` or `{ ok: false, why }`. */
export function strataBudgetCheck(ctx) {
  return checkContract(ctx, STRATA_CONTRACT);
}

/** `mem0Context` with its reason: `{ ok: true, version, svc }` or `{ ok: false, why }`. */
export function mem0ContextCheck(ctx) {
  return checkContract(ctx, MEM0_CONTRACT);
}

/** The Strata budget service when it is present and serves this Slate (v1, v2 or a later compatible one), else null. */
export function strataBudget(ctx) {
  const r = strataBudgetCheck(ctx);
  return r.ok ? r.svc : null;
}

/** Whether a `strataBudget` that already serves this Slate offers `lines()` (v2 or later). */
function hasLines(svc) {
  try {
    return Number.isInteger(svc?.version) && svc.version >= 2 && typeof svc.lines === 'function';
  } catch {
    return false;
  }
}

/**
 * The service when it is v2 or later and offers per-session fold lines (`lines(session)`,
 * §3.2.1, agreed with Strata 2026-12-03, S1), else null. Without it the hand-off reminder is hidden and cannot be
 * turned on. Slate never reads Strata's internal services for these lines (gate X20).
 */
export function strataLines(ctx) {
  const svc = strataBudget(ctx);
  return svc && hasLines(svc) ? svc : null;
}

/**
 * Hand-off line from a `lines()` result: `max(0, autoFoldPct − 0.05)`, decided by the Strata
 * master on 2026-12-03 (S1). `autoFoldPct` is already lowered for small windows by Strata and
 * shares its denominator with `pressure(session).ratio`. Returns null on a bad shape.
 */
export const RELAY_LEAD = 0.05;
function fraction(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1 ? v : null;
}
export function relayLineOf(lines) {
  const v = fraction(lines?.autoFoldPct);
  return v === null ? null : Math.max(0, Math.round((v - RELAY_LEAD) * 1e6) / 1e6);
}

/** Board fallback thresholds (§4.6, user 2026-12-01) when a session carries no `lines()`. */
export const RATIO_RED_MIN = 0.75;

/**
 * Board thresholds from a `lines()` result (S5, §4.6): show from the hand-off line, red from
 * the forced auto-fold line `autoFoldForcePct`. Returns `{ showMin, redMin }` or null on a
 * bad shape (then the board keeps the fixed 0.65 / 0.75).
 */
export function ratioLinesOf(lines) {
  const showMin = relayLineOf(lines);
  const redMin = fraction(lines?.autoFoldForcePct);
  if (showMin === null || redMin === null || redMin < showMin) return null;
  return { showMin, redMin };
}

/**
 * One relay reading for a live session: `{ ratio, line }`, or null when Strata v2 is absent,
 * `lines()` throws or returns null / a bad shape (that session is not judged this time).
 */
export function readRelay(ctx, session) {
  const svc = strataLines(ctx);
  if (!svc || !session) return null;
  try {
    const line = relayLineOf(svc.lines(session));
    if (line === null) return null;
    const ratio = svc.pressure(session)?.ratio;
    if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio < 0) return null;
    return { ratio, line };
  } catch {
    return null;
  }
}

/**
 * Sample the context ratio of a live session. Returns `{ ratio, at }`, plus
 * `{ showMin, redMin }` board thresholds when Strata v2 `lines()` gives a good shape, or null.
 * A throwing or malformed `lines()` only drops the thresholds; the ratio is still kept.
 * @param {object} ctx
 * @param {object} session live session object
 * @param {number} [now]
 */
export function samplePressure(ctx, session, now = Date.now()) {
  const svc = strataBudget(ctx);
  if (!svc || !session) return null;
  let sample;
  try {
    const p = svc.pressure(session);
    const ratio = p?.ratio;
    if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio < 0) return null;
    sample = { ratio: Math.min(ratio, 10), at: now };
  } catch {
    return null;
  }
  if (hasLines(svc)) {
    try {
      const th = ratioLinesOf(svc.lines(session));
      if (th) Object.assign(sample, th);
    } catch {
      // no thresholds this time: the board falls back to 0.65 / 0.75
    }
  }
  return sample;
}

/**
 * Validate a `strata/fold-landed` payload. Returns the stored shape or null.
 * @param {unknown} payload
 * @param {number} [now]
 * @returns {{ sessionId: string, fold: { foldId: string, tier: number, topic: string, at: number } } | null}
 */
export function normalizeFoldLanded(payload, now = Date.now()) {
  if (!payload || typeof payload !== 'object') return null;
  const { sessionId, foldId } = payload;
  if (typeof sessionId !== 'string' || !sessionId || typeof foldId !== 'string' || !foldId) return null;
  const tier = Number.isInteger(payload.tier) && payload.tier > 0 ? payload.tier : 1;
  const topic = redactLine(typeof payload.topic === 'string' ? payload.topic : '', 60);
  return { sessionId, fold: { foldId: foldId.slice(0, 80), tier, topic, at: now } };
}

/** Whether a Mem0 `mem0Context` v1 service is present and reports itself available. */
export function mem0ContextAvailable(ctx) {
  return mem0ContextCheck(ctx).ok;
}

/**
 * Resolve project identity via optional DSH-Mem0 `mem0Context.projectOf(target)`.
 * Synchronous, zero I/O, never throws.
 * @param {object} ctx
 * @param {{ session?: object, sessionId?: string, cwd?: string }} target
 * @returns {{ projectId: string, name: string, kind: string | null, aliases: string[] } | null}
 */
export function mem0ProjectOf(ctx, target) {
  if (!target || typeof target !== 'object') return null;
  const r = mem0ContextCheck(ctx);
  if (!r.ok || typeof r.svc?.projectOf !== 'function') return null;
  try {
    const raw = r.svc.projectOf(target);
    if (!raw || typeof raw !== 'object') return null;
    const projectId = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
    if (!projectId) return null;
    const aliases = Array.isArray(raw.aliases)
      ? raw.aliases.filter((id) => typeof id === 'string' && id.trim() && id.trim() !== projectId).map((id) => id.trim())
      : [];
    return {
      projectId,
      name: typeof raw.name === 'string' ? raw.name.trim() : '',
      kind: typeof raw.kind === 'string' && raw.kind.trim() ? raw.kind.trim() : null,
      aliases: [...new Set(aliases)],
    };
  } catch {
    return null;
  }
}

const SLATE_PURPOSE_PREFIX = 'dsh-slate/';
const SLATE_ORIGINS = new Set(['slate', 'slate-learning']);

function mem0RecallService(ctx) {
  const r = checkContract(ctx, MEM0_RECALL_CONTRACT);
  return r.ok ? r.svc : null;
}

/**
 * Inspect optional DSH-Mem0 `mem0Recall` v1 capabilities (SPEC §6 M4–M7).
 * Synchronous, zero I/O, never throws.
 * @param {object} ctx
 * @returns {{ available: boolean, search: boolean, topics: boolean, origin: boolean, excludedPurposes: string[], excludesSlate: boolean }}
 */
export function mem0RecallCapabilities(ctx) {
  const empty = {
    available: false,
    search: false,
    topics: false,
    origin: false,
    excludedPurposes: [],
    excludesSlate: false,
  };
  const svc = mem0RecallService(ctx);
  if (!svc) return empty;
  try {
    const raw = svc.capabilities();
    if (!raw || typeof raw !== 'object') return empty;
    const excludedPurposes = Array.isArray(raw.excludedPurposes)
      ? raw.excludedPurposes.filter((p) => typeof p === 'string' && p.length > 0)
      : [];
    const excludesSlate = excludedPurposes.some(
      (p) => p === SLATE_PURPOSE_PREFIX || SLATE_PURPOSE_PREFIX.startsWith(p)
    );
    return {
      available: true,
      search: raw.search === true,
      topics: raw.topics === true,
      origin: raw.origin === true,
      excludedPurposes,
      excludesSlate,
    };
  } catch {
    return empty;
  }
}

function clampRecallChars(text, max) {
  const chars = Array.from(String(text || ''));
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, Math.max(1, max - 1)).join('')}…`;
}

/**
 * Read-only query to optional `mem0Recall` v1 (SPEC §6 M4–M6).
 * Enforces 3s AbortController timeout, requires `origin === true`, drops any item originating
 * from Slate (`origin: 'slate' | 'slate-learning'` or `provenance.purpose` starting with
 * `'dsh-slate/'`), and redacts every item via `redactBlock`. Never throws.
 * @param {object} ctx
 * @param {{ projectId?: string, query?: string, limit?: number, timeoutMs?: number }} [req]
 * @returns {Promise<{ available: boolean, reason?: string, items: Array<{ id?: string, text: string, origin: string, updatedAt?: string | number | null }> }>}
 */
export async function searchMem0Recall(ctx, req = {}) {
  const caps = mem0RecallCapabilities(ctx);
  if (!caps.available) return { available: false, reason: 'unavailable', items: [] };
  if (!caps.search) return { available: false, reason: 'search-disabled', items: [] };
  if (caps.origin !== true) return { available: false, reason: 'missing-origin', items: [] };

  const svc = mem0RecallService(ctx);
  if (!svc) return { available: false, reason: 'unavailable', items: [] };

  const timeoutMs = Number.isFinite(Number(req?.timeoutMs)) && Number(req.timeoutMs) > 0
    ? Number(req.timeoutMs)
    : MEM0_RECALL_TIMEOUT_MS;
  const limit = Number.isInteger(req?.limit) && req.limit > 0
    ? Math.min(req.limit, MEM0_RECALL_MAX_LIMIT)
    : MEM0_RECALL_MAX_LIMIT;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('mem0Recall timed out'));
  }, timeoutMs);
  timer.unref?.();

  try {
    const queryPayload = {
      ...(typeof req?.projectId === 'string' && req.projectId ? { projectId: req.projectId } : {}),
      ...(typeof req?.query === 'string' && req.query.trim() ? { query: req.query.trim() } : {}),
      limit,
      signal: controller.signal,
    };
    const raw = await svc.search(queryPayload);
    if (timedOut || controller.signal.aborted) {
      return { available: false, reason: 'timeout', items: [] };
    }
    const rawList = Array.isArray(raw) ? raw : (Array.isArray(raw?.items) ? raw.items : null);
    if (!rawList) return { available: false, reason: 'bad-response', items: [] };

    const items = [];
    let totalChars = 0;
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const origin = typeof item.origin === 'string' ? item.origin.trim() : '';
      if (SLATE_ORIGINS.has(origin)) continue;
      const purpose = typeof item.provenance?.purpose === 'string' ? item.provenance.purpose : '';
      if (purpose.startsWith(SLATE_PURPOSE_PREFIX)) continue;

      const rawText = typeof item.text === 'string' ? item.text : (typeof item.content === 'string' ? item.content : '');
      if (!rawText.trim()) continue;
      const redacted = redactBlock(rawText, 4096).content.trim();
      if (!redacted) continue;
      const clamped = clampRecallChars(redacted, MEM0_RECALL_MAX_ITEM_CHARS);
      const len = Array.from(clamped).length;
      if (totalChars + len > MEM0_RECALL_MAX_TOTAL_CHARS) break;
      totalChars += len;
      items.push({
        ...(typeof item.id === 'string' && item.id ? { id: item.id } : {}),
        text: clamped,
        origin: origin || 'other',
        ...(item.updatedAt !== undefined ? { updatedAt: item.updatedAt } : {}),
      });
      if (items.length >= limit) break;
    }
    return { available: true, items };
  } catch {
    return { available: false, reason: timedOut ? 'timeout' : 'error', items: [] };
  } finally {
    clearTimeout(timer);
  }
}

/** Package names of the siblings in the profile (`cordis.yml` entry `name`). */
export const SIBLING_PACKAGES = Object.freeze({ strata: 'dsh-strata', mem0: 'dsh-mem0' });

/**
 * Snapshot capability flags for the sibling plugins (Phase 1: milestone is always false).
 * `family` drives the read-only "Works with" card (family spec §1, `src/family.js`): each
 * sibling is `{ state, detail }`. linked carries the contract version (`v1` / `v2` / `v3` …), installed
 * the reason (`old` / `new` / `off` / `error`), absent no detail. A sibling turned off in DSH
 * counts as absent (user 2026-12-01). `strata` / `mem0Context` drive the board. Each contract
 * is checked once per call.
 * @param {object} ctx
 */
export function interopCapabilities(ctx) {
  const strataCheck = strataBudgetCheck(ctx);
  const mem0Check = mem0ContextCheck(ctx);
  const strata = strataCheck.ok;
  return {
    strata,
    strataLines: strata && hasLines(strataCheck.svc),
    mem0Context: mem0Check.ok,
    mem0Milestone: false,
    family: {
      strata: familyFromChecks(ctx, SIBLING_PACKAGES.strata, [strataCheck]),
      mem0: familyFromChecks(ctx, SIBLING_PACKAGES.mem0, [mem0Check]),
    },
  };
}
