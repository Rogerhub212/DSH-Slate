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
import { sanitizeExportText, toIsoTimestamp } from './slate-context.js';
import { autoDigestTopic, stripFoldMarkers } from './ledger/fold-text.js';

export { siblingInstalled };

/**
 * `strataBudget` versions this Slate knows (§3.1 rule 5): v2 only adds `lines()`. A later
 * version links too while its `compat` is at most 2 (src/family.js).
 */
export const STRATA_BUDGET_VERSIONS = Object.freeze([1, 2]);
export const STRATA_ARCHIVE_VERSION = 1;
export const STRATA_ARCHIVE_VERSIONS = Object.freeze([STRATA_ARCHIVE_VERSION]);
export const MEM0_CONTEXT_VERSION = 1;
export const MEM0_SYNC_VERSION = 1;
export const MEM0_SYNC_VERSIONS = Object.freeze([MEM0_SYNC_VERSION]);
export const MEM0_RECALL_VERSION = 1;
export const MEM0_RECALL_TIMEOUT_MS = 3000;
export const MEM0_RECALL_MAX_LIMIT = 20;
export const MEM0_RECALL_MAX_ITEM_CHARS = 500;
export const MEM0_RECALL_MAX_TOTAL_CHARS = 6000;
export const RATIO_SHOW_MIN = 0.65;
const ARCHIVE_REF_PREFIX = 'strata://archive/';
const SAFE_ARCHIVE_SEG_RE = /^[A-Za-z0-9._:-]{1,160}$/;
const SAFE_SYNC_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;
export const SAFE_ARCHIVE_STATUSES = Object.freeze(['available', 'rotated', 'missing', 'unavailable', 'invalid-ref', 'forbidden', 'error']);
const SAFE_ARCHIVE_STATUS_SET = new Set(SAFE_ARCHIVE_STATUSES);
export const SAFE_PROMOTE_REASONS = Object.freeze(['unavailable', 'invalid-request', 'unconfirmed', 'invalid-rule-id', 'invalid-timestamp', 'empty-or-unsafe', 'error']);
const SAFE_PROMOTE_REASON_SET = new Set(SAFE_PROMOTE_REASONS);
/** `mem0Sync.recordDecision` failure reasons (0.3.3 contract, final): anything else counts as `error`. */
export const SAFE_RECORD_DECISION_REASONS = Object.freeze(['unavailable', 'invalid-id', 'invalid-request', 'empty-or-unsafe', 'error']);
const SAFE_RECORD_DECISION_REASON_SET = new Set(SAFE_RECORD_DECISION_REASONS);
const SAFE_SYNC_EVENTS = new Set(['ADD', 'DEDUP', 'QUEUED']);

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
export const STRATA_ARCHIVE_CONTRACT = Object.freeze({
  service: 'strataArchive',
  versions: STRATA_ARCHIVE_VERSIONS,
  shapeOk: (svc) => typeof svc.exists === 'function' && typeof svc.get === 'function',
});
export const MEM0_CONTRACT = Object.freeze({
  service: 'mem0Context',
  versions: Object.freeze([MEM0_CONTEXT_VERSION]),
  shapeOk: (svc) => typeof svc.available === 'function',
  available: (svc) => svc.available(),
});
export const MEM0_SYNC_CONTRACT = Object.freeze({
  service: 'mem0Sync',
  versions: MEM0_SYNC_VERSIONS,
  shapeOk: (svc) => typeof svc.available === 'function' && typeof svc.promoteRule === 'function',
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

/** `strataArchive` with its reason: `{ ok: true, version, svc }` or `{ ok: false, why }`. */
export function strataArchiveCheck(ctx) {
  return checkContract(ctx, STRATA_ARCHIVE_CONTRACT);
}

/** `strataArchive` service if present and compatible, else null. */
export function strataArchive(ctx) {
  const r = strataArchiveCheck(ctx);
  return r.ok ? r.svc : null;
}

/** `mem0Sync` with its reason: `{ ok: true, version, svc }` or `{ ok: false, why }`. */
export function mem0SyncCheck(ctx) {
  return checkContract(ctx, MEM0_SYNC_CONTRACT);
}

/** `mem0Sync` service if present, compatible, and available, else null. */
export function mem0Sync(ctx) {
  const r = mem0SyncCheck(ctx);
  return r.ok ? r.svc : null;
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
  // "automatic digest (N messages)" is Strata's label, not a topic people can read.
  const rawTopic = typeof payload.topic === 'string' ? payload.topic : '';
  const topic = autoDigestTopic(rawTopic) ? '' : redactLine(stripFoldMarkers(rawTopic), 60);
  return { sessionId, fold: { foldId: foldId.slice(0, 80), tier, topic, at: now } };
}

/**
 * Strictly parse `strata://archive/<encSession>/<encArchive>`.
 * Rejects control characters, traversal segments (`..`), slashes, and invalid encoding.
 * @param {unknown} rawRef
 * @returns {{ sessionId: string, archiveId: string, ref: string } | null}
 */
export function parseArchiveRef(rawRef) {
  if (typeof rawRef !== 'string') return null;
  const trimmed = rawRef.trim();
  if (!trimmed.startsWith(ARCHIVE_REF_PREFIX) || trimmed.length > 512) return null;
  const rest = trimmed.slice(ARCHIVE_REF_PREFIX.length);
  if (!rest || rest.includes('?') || rest.includes('#')) return null;
  const parts = rest.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  let sessionId;
  let archiveId;
  try {
    sessionId = decodeURIComponent(parts[0]);
    archiveId = decodeURIComponent(parts[1]);
  } catch {
    return null;
  }
  if (!sessionId || !archiveId || sessionId === '.' || sessionId === '..' || archiveId === '.' || archiveId === '..') {
    return null;
  }
  if (sessionId.includes('..') || archiveId.includes('..')) return null;
  if (!SAFE_ARCHIVE_SEG_RE.test(sessionId) || !SAFE_ARCHIVE_SEG_RE.test(archiveId)) return null;
  return {
    sessionId,
    archiveId,
    ref: `${ARCHIVE_REF_PREFIX}${encodeURIComponent(sessionId)}/${encodeURIComponent(archiveId)}`,
  };
}

/**
 * Full M3 fold payload normalization (retaining sanitized summary, auto, archiveRef, and range
 * separately from `normalizeFoldLanded` so the tracker fold cache stays minimal).
 */
export function normalizeFoldLandedFull(payload, now = Date.now()) {
  const base = normalizeFoldLanded(payload, now);
  if (!base) return null;
  const hasArchiveRef = typeof payload.archiveRef === 'string' && payload.archiveRef.trim() !== '';
  const parsedRef = hasArchiveRef ? parseArchiveRef(payload.archiveRef) : null;
  if (hasArchiveRef) {
    if (!parsedRef || parsedRef.sessionId !== base.sessionId || parsedRef.archiveId !== base.fold.foldId) {
      return null;
    }
  } else if (payload.archiveRef !== undefined && payload.archiveRef !== null && payload.archiveRef !== '') {
    return null;
  }
  // P2-10: Only explicit boolean `false` counts as manual fold; missing or non-boolean defaults to safe auto=true (0 LLM).
  const auto = payload.auto !== false;
  const topic = sanitizeExportText(typeof payload.topic === 'string' ? payload.topic : '', 60);
  const summary = sanitizeExportText(typeof payload.summary === 'string' ? payload.summary : '', 600);
  const bullets = Array.isArray(payload.bullets)
    ? payload.bullets
        .map((b) => sanitizeExportText(typeof b === 'string' ? b : '', 200))
        .filter(Boolean)
        .slice(0, 8)
    : [];
  const range = payload.range && typeof payload.range === 'object'
    ? {
        start: Number.isInteger(payload.range.start) ? payload.range.start : null,
        end: Number.isInteger(payload.range.end) ? payload.range.end : null,
      }
    : null;
  return {
    sessionId: base.sessionId,
    foldId: base.fold.foldId,
    tier: base.fold.tier,
    topic,
    at: base.fold.at,
    auto,
    archiveRef: parsedRef ? parsedRef.ref : null,
    summary,
    ...(bullets.length > 0 ? { bullets } : {}),
    range,
    createdAt: typeof payload.createdAt === 'string' && payload.createdAt.trim()
      ? toIsoTimestamp(payload.createdAt, now)
      : toIsoTimestamp(now, now),
  };
}

function sanitizeArchiveMultiline(rawText) {
  const { content } = redactBlock(String(rawText ?? ''), 64_000);
  return content
    .split(/\r?\n/)
    .map((line) => (line.trim() ? sanitizeExportText(line, 1000) : ''))
    .join('\n')
    .trim();
}

/**
 * Safely read a Strata archive by `strata://archive/...` reference, stripping secrets and OS paths.
 * Returns `{ ok: true, status: 'available', sessionId, archiveId, ref, label, content, partial }`
 * or `{ ok: false, status: 'invalid-ref' | 'unavailable' | 'rotated' | 'missing' | 'error' }`.
 */
export async function readStrataArchive(ctx, rawRef, { maxChars = 12_000 } = {}) {
  const parsed = parseArchiveRef(rawRef);
  if (!parsed) return { ok: false, status: 'invalid-ref' };
  const svc = strataArchive(ctx);
  if (!svc) return { ok: false, status: 'unavailable' };
  try {
    const ex = await Promise.resolve(svc.exists(parsed.sessionId, parsed.archiveId));
    if (!ex || ex.ok !== true || ex.status !== 'available') {
      const st = ex?.status === 'rotated' || ex?.status === 'missing' ? ex.status : 'missing';
      return { ok: false, status: st, ref: parsed.ref };
    }
    const clampedMax = Math.max(256, Math.min(24_000, Number.isInteger(maxChars) ? maxChars : 12_000));
    const got = await Promise.resolve(svc.get(parsed.sessionId, parsed.archiveId, { maxChars: clampedMax }));
    if (!got || got.ok !== true) {
      const safeStatus = typeof got?.status === 'string' && SAFE_ARCHIVE_STATUS_SET.has(got.status) && got.status !== 'available'
        ? got.status
        : 'error';
      return { ok: false, status: safeStatus, ref: parsed.ref };
    }
    const rawBody = typeof got.text === 'string'
      ? got.text
      : (typeof got.content === 'string'
          ? got.content
          : (typeof got.summary === 'string' ? got.summary : ''));
    return {
      ok: true,
      status: 'available',
      sessionId: parsed.sessionId,
      archiveId: parsed.archiveId,
      ref: parsed.ref,
      label: sanitizeExportText(got.label ?? '', 120),
      content: sanitizeArchiveMultiline(rawBody),
      partial: Boolean(got.partial || got.truncated),
    };
  } catch {
    return { ok: false, status: 'error', ref: parsed.ref };
  }
}

/**
 * Explicitly promote a confirmed project rule to DSH-Mem0 global preferences via `mem0Sync` v1.
 * Never succeeds unless `confirmedByUser === true`. Strips secrets and local paths.
 */
export async function promoteRuleToMem0(ctx, { ruleId, text, sourceProjects, confirmedByUser, at = Date.now() } = {}) {
  if (confirmedByUser !== true) {
    return { ok: false, reason: 'unconfirmed' };
  }
  const cleanRuleId = typeof ruleId === 'string' ? ruleId.trim() : '';
  if (!SAFE_SYNC_ID_RE.test(cleanRuleId)) {
    return { ok: false, reason: 'invalid-rule-id' };
  }
  const cleanText = sanitizeExportText(text ?? '', 500);
  if (!cleanText) {
    return { ok: false, reason: 'empty-or-unsafe' };
  }
  const cleanProjects = Array.isArray(sourceProjects)
    ? [...new Set(sourceProjects.map((p) => (typeof p === 'string' ? p.trim() : '')).filter((p) => SAFE_SYNC_ID_RE.test(p)))].slice(0, 20)
    : [];
  const check = mem0SyncCheck(ctx);
  if (!check.ok) {
    return { ok: false, reason: check.why === 'off' ? 'unavailable' : 'unavailable' };
  }
  try {
    const res = await Promise.resolve(check.svc.promoteRule({
      ruleId: cleanRuleId,
      text: cleanText,
      sourceProjects: cleanProjects,
      confirmedByUser: true,
      at: toIsoTimestamp(at),
    }));
    if (!res || typeof res !== 'object') return { ok: false, reason: 'error' };
    const safeEvent = res.event === 'ADD' || res.event === 'DEDUP' || res.event === 'QUEUED' ? res.event : 'ADD';
    if (res.ok === true) {
      return {
        ok: true,
        event: safeEvent,
        ...(typeof res.id === 'string' && SAFE_SYNC_ID_RE.test(res.id) ? { id: res.id } : {}),
        ...(typeof res.eventId === 'string' && SAFE_SYNC_ID_RE.test(res.eventId) ? { eventId: res.eventId } : {}),
      };
    }
    const safeReason = typeof res.reason === 'string' && SAFE_PROMOTE_REASON_SET.has(res.reason)
      ? res.reason
      : 'error';
    return {
      ok: false,
      reason: safeReason,
    };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/**
 * Whether the linked `mem0Sync` offers `recordDecision` (0.3.3, additive: compat stays 1 and it is
 * not part of `shapeOk`, so an older Mem0 still links and simply gets no decisions).
 */
export function mem0CanRecordDecision(ctx) {
  const check = mem0SyncCheck(ctx);
  if (!check.ok) return false;
  try {
    return typeof check.svc.recordDecision === 'function';
  } catch {
    return false;
  }
}

/**
 * Copy one newly recorded project decision to Mem0 via `mem0Sync.recordDecision` (0.3.3).
 * Fail-open: never throws; returns `{ ok: true, event, id?, eventId? }` or `{ ok: false, reason }` with
 * `reason` limited to SAFE_RECORD_DECISION_REASONS. Text is sanitized (secrets, local paths) to 500 chars.
 */
export async function recordDecisionToMem0(ctx, { decisionId, projectId, text, at = Date.now(), kind } = {}) {
  const cleanDecisionId = typeof decisionId === 'string' ? decisionId.trim() : '';
  const cleanProjectId = typeof projectId === 'string' ? projectId.trim() : '';
  if (!SAFE_SYNC_ID_RE.test(cleanDecisionId) || !SAFE_SYNC_ID_RE.test(cleanProjectId)) {
    return { ok: false, reason: 'invalid-id' };
  }
  if (kind !== undefined && kind !== 'decision') {
    return { ok: false, reason: 'invalid-request' };
  }
  const cleanText = sanitizeExportText(text ?? '', 500);
  if (!cleanText) {
    return { ok: false, reason: 'empty-or-unsafe' };
  }
  const check = mem0SyncCheck(ctx);
  if (!check.ok) return { ok: false, reason: 'unavailable' };
  try {
    if (typeof check.svc.recordDecision !== 'function') return { ok: false, reason: 'unavailable' };
    const res = await Promise.resolve(check.svc.recordDecision({
      decisionId: cleanDecisionId,
      projectId: cleanProjectId,
      text: cleanText,
      at: toIsoTimestamp(at),
      ...(kind === 'decision' ? { kind } : {}),
    }));
    if (!res || typeof res !== 'object') return { ok: false, reason: 'error' };
    if (res.ok === true) {
      if (!SAFE_SYNC_EVENTS.has(res.event)) return { ok: false, reason: 'error' };
      return {
        ok: true,
        event: res.event,
        ...(typeof res.id === 'string' && SAFE_SYNC_ID_RE.test(res.id) ? { id: res.id } : {}),
        ...(typeof res.eventId === 'string' && SAFE_SYNC_ID_RE.test(res.eventId) ? { eventId: res.eventId } : {}),
      };
    }
    return {
      ok: false,
      reason: typeof res.reason === 'string' && SAFE_RECORD_DECISION_REASON_SET.has(res.reason) ? res.reason : 'error',
    };
  } catch {
    return { ok: false, reason: 'error' };
  }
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
function compactCheckState(res) {
  if (res?.ok) return { state: 'linked', detail: `v${res.version}` };
  return { state: 'off', detail: res?.why || 'old' };
}

/**
 * Live M3 Trio contract states for the overlay Links tab & RPC consumers.
 */
export function interopContracts(ctx) {
  const strataCheck = strataBudgetCheck(ctx);
  const archiveCheck = strataArchiveCheck(ctx);
  const mem0Check = mem0ContextCheck(ctx);
  const syncCheck = mem0SyncCheck(ctx);
  return {
    strataBudget: compactCheckState(strataCheck),
    strataArchive: compactCheckState(archiveCheck),
    mem0Context: compactCheckState(mem0Check),
    mem0Sync: compactCheckState(syncCheck),
  };
}

export function interopCapabilities(ctx) {
  const strataCheck = strataBudgetCheck(ctx);
  const archiveCheck = strataArchiveCheck(ctx);
  const mem0Check = mem0ContextCheck(ctx);
  const syncCheck = mem0SyncCheck(ctx);
  const strata = strataCheck.ok;
  return {
    strata,
    strataLines: strata && hasLines(strataCheck.svc),
    mem0Context: mem0Check.ok,
    mem0Milestone: false,
    family: {
      strata: familyFromChecks(ctx, SIBLING_PACKAGES.strata, [strataCheck, archiveCheck]),
      mem0: familyFromChecks(ctx, SIBLING_PACKAGES.mem0, [mem0Check, syncCheck]),
    },
  };
}
