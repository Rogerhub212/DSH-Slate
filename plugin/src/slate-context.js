/**
 * `slateContext` v1 Cordis service & `slate/decision-superseded` formatter (0.3.0 PR-M1-A).
 *
 * Sync, fail-open, zero LLM calls, zero local disk paths in outputs:
 *   - `version: 1`, `compat: 1`
 *   - `available()`
 *   - `isManagedProject(target)`
 *   - `projectFacts(target, opts?)`
 *   - `promptTerms(target, opts?)`
 *   - `formatDecisionSupersededEvent(payload)`
 */

import { homeToTilde, redactSecrets, stripHostTempPaths } from './redact.js';
import { DOC_SECTIONS } from './docs/undo.js';
import { trimCutMarker } from './plain-text.js';

export const SLATE_CONTEXT_SERVICE = 'slateContext';
export const SLATE_CONTEXT_VERSION = 1;
export const SLATE_CONTEXT_COMPAT = 1;
export const DECISION_SUPERSEDED_EVENT = 'slate/decision-superseded';
const SAFE_EVENT_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;
export const PROMPT_TERMS_DEFAULT_MAX_CHARS = 800;
export const PROMPT_TERMS_MAX_CHARS_CAP = 2400;

const PATH_STOP = `\\s"'\`<>()\\[\\]{},;。，；、）（`;
const LOCAL_PATH_PATTERNS = [
  new RegExp(`(?<![\\w.:/-])file://[^${PATH_STOP}]+`, 'gi'),
  new RegExp(`(?<![\\w.:/-])~[\\\\/][^${PATH_STOP}]+`, 'g'),
  new RegExp(`(?<![\\w.:/~-])/[^${PATH_STOP}/]+/[^${PATH_STOP}]*`, 'g'),
  new RegExp(`(?<![\\w])[A-Za-z]:[\\\\/][^${PATH_STOP}]*`, 'g'),
  new RegExp(`(?<![\\w\\\\])\\\\\\\\[^${PATH_STOP}]+`, 'g'),
];

/** Strip secrets, temp paths, home prefix, and absolute/home file paths from exported strings. */
export function sanitizeExportText(rawText, maxChars = 0) {
  let text = homeToTilde(stripHostTempPaths(redactSecrets(String(rawText ?? ''))));
  for (const pattern of LOCAL_PATH_PATTERNS) {
    text = text.replace(pattern, '[path]');
  }
  text = text.replace(/\s+/g, ' ').trim();
  if (maxChars > 0) {
    const chars = Array.from(text);
    if (chars.length > maxChars) {
      text = `${trimCutMarker(chars.slice(0, Math.max(1, maxChars - 1)).join('').trimEnd())}…`;
    }
  }
  return text;
}

export function toIsoTimestamp(value, fallbackMs = Date.now()) {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  return new Date(fallbackMs).toISOString();
}

function normalizeTarget(rawTarget) {
  if (typeof rawTarget === 'string') {
    return { projectId: rawTarget.trim() };
  }
  if (!rawTarget || typeof rawTarget !== 'object') return {};
  return rawTarget;
}

function clampText(text, maxChars) {
  const chars = Array.from(String(text ?? ''));
  if (chars.length <= maxChars) return chars.join('');
  if (maxChars <= 1) return chars.slice(0, maxChars).join('');
  return `${chars.slice(0, maxChars - 1).join('').trimEnd()}…`;
}

/**
 * Format and sanitize a `slate/decision-superseded` event payload (version 1).
 * Always converts numeric `at` timestamps to ISO-8601 and strips secrets/paths.
 */
export function formatDecisionSupersededEvent(payload = {}, nowMs = Date.now()) {
  const projectId = typeof payload.projectId === 'string' ? payload.projectId.trim() : '';
  const decisionId = typeof payload.decisionId === 'string' ? payload.decisionId.trim() : '';
  const oldSummary = sanitizeExportText(payload.oldSummary ?? payload.summary ?? '', 300);
  if (!projectId || !decisionId || !oldSummary) return null;

  const out = {
    version: 1,
    projectId,
    decisionId,
    oldSummary,
    at: toIsoTimestamp(payload.at, nowMs),
  };
  const replacement = sanitizeExportText(payload.replacementSummary ?? '', 300);
  if (replacement) out.replacementSummary = replacement;
  if (Array.isArray(payload.keywords)) {
    const kws = payload.keywords
      .map((k) => sanitizeExportText(k, 40))
      .filter(Boolean)
      .slice(0, 8);
    if (kws.length > 0) out.keywords = [...new Set(kws)];
  }
  // 0.3.3 optional fields: `kind` says whether a project decision or a project rule was retired;
  // `ruleId` only for rules and always equal to `decisionId` (Mem0 matches `slate_rule_id` first).
  if (payload.kind === 'decision' || payload.kind === 'rule') out.kind = payload.kind;
  if (out.kind === 'rule' && SAFE_EVENT_ID_RE.test(decisionId)) out.ruleId = decisionId;
  return out;
}

/** Queue a `slate/decision-superseded` event asynchronously via `setImmediate` (fail-open). */
export function emitDecisionSuperseded(ctx, payload, nowMs = Date.now()) {
  if (!ctx || typeof ctx.emit !== 'function') return false;
  const formatted = formatDecisionSupersededEvent(payload, nowMs);
  if (!formatted) return false;
  setImmediate(() => {
    try {
      ctx.emit(DECISION_SUPERSEDED_EVENT, formatted);
    } catch {
      // Fail-open across listeners.
    }
  });
  return true;
}

/**
 * Create the `slateContext` v1 service.
 * @param {{
 *   managedStore: ReturnType<import('./docs/managed-store.js').createManagedDocStore>,
 *   identity?: ReturnType<import('./identity.js').createIdentityResolver>,
 *   index?: ReturnType<import('./tracker.js').createSessionIndex>,
 *   isAvailable?: () => boolean,
 *   now?: () => number,
 * }} deps
 */
export function createSlateContext(deps) {
  const { managedStore, identity, index } = deps;
  const isAvailable = typeof deps?.isAvailable === 'function' ? deps.isAvailable : () => true;
  const now = typeof deps?.now === 'function' ? deps.now : Date.now;

  function resolveTarget(rawTarget) {
    const target = normalizeTarget(rawTarget);
    const sessionId = typeof target.sessionId === 'string' && target.sessionId.trim()
      ? target.sessionId.trim()
      : (typeof target.session?.id === 'string' ? target.session.id.trim() : '');
    const rec = sessionId && index ? index.get(sessionId) : null;
    const cwd = (typeof target.cwd === 'string' && target.cwd.trim())
      ? target.cwd.trim()
      : (rec?.cwd || '');

    let projectId = typeof target.projectId === 'string' && target.projectId.trim()
      ? target.projectId.trim()
      : (rec?.projectId || '');
    const aliases = Array.isArray(target.aliases)
      ? target.aliases.filter((a) => typeof a === 'string' && a.trim()).map((a) => a.trim())
      : [];

    if (identity) {
      if (projectId && typeof identity.aliasesOf === 'function') {
        for (const a of identity.aliasesOf(projectId)) {
          if (!aliases.includes(a)) aliases.push(a);
        }
      }
      if ((!projectId || aliases.length === 0) && typeof identity.peekIdentity === 'function') {
        const peeked = identity.peekIdentity({ session: target.session, sessionId, cwd });
        if (peeked?.projectId && peeked.projectId !== 'unassigned') {
          if (!projectId) projectId = peeked.projectId;
          for (const a of peeked.aliases || []) {
            if (!aliases.includes(a)) aliases.push(a);
          }
        }
      }
    }

    const roots = target.roots || (cwd && identity?.rootsOf?.(cwd)) || null;
    const resolvedPid = managedStore.findProjectId({ projectId, aliases, cwd, roots }) || projectId || null;
    return { projectId: resolvedPid, aliases, cwd, roots };
  }

  function available() {
    try {
      return Boolean(isAvailable());
    } catch {
      return false;
    }
  }

  function isManagedProject(rawTarget) {
    if (!available()) return false;
    try {
      const resolved = resolveTarget(rawTarget);
      return Boolean(managedStore.isManaged(resolved));
    } catch {
      return false;
    }
  }

  function projectFacts(rawTarget, opts = {}) {
    if (!available()) return null;
    try {
      const target = normalizeTarget(rawTarget);
      const resolved = resolveTarget(target);
      if (!managedStore.isManaged(resolved)) return null;
      const snap = managedStore.getSnapshot(resolved);
      if (!snap) return null;

      const includeSuperseded = opts?.includeSuperseded === true || target?.includeSuperseded === true;
      const rawKinds = opts?.kinds ?? target?.kinds;
      let selectedKinds = DOC_SECTIONS;
      if (Array.isArray(rawKinds)) {
        const filtered = [];
        for (const k of rawKinds) {
          if (typeof k === 'string' && DOC_SECTIONS.includes(k) && !filtered.includes(k)) {
            filtered.push(k);
          }
        }
        selectedKinds = filtered;
      }
      const maxItemsRaw = Number(opts?.maxItems ?? target?.maxItems);
      const maxItems = Number.isFinite(maxItemsRaw) && maxItemsRaw > 0 ? Math.floor(maxItemsRaw) : Infinity;
      const maxCharsRaw = Number(opts?.maxChars ?? target?.maxChars);
      const maxChars = Number.isFinite(maxCharsRaw) && maxCharsRaw > 0 ? Math.floor(maxCharsRaw) : Infinity;

      const mode = snap.docsDetected || snap.meta?.mode === 'docs' ? 'docs' : 'managed';
      const activeFacts = [];
      const supersededFacts = [];
      for (const kind of selectedKinds) {
        const list = Array.isArray(snap.doc?.[kind]) ? snap.doc[kind] : [];
        // Deterministic ordering: createdAt asc, updatedAt asc, id asc.
        const sorted = [...list].sort((a, b) => (
          (a.createdAt || 0) - (b.createdAt || 0)
          || (a.updatedAt || 0) - (b.updatedAt || 0)
          || String(a.id).localeCompare(String(b.id))
        ));
        for (const item of sorted) {
          const status = item.status === 'superseded' ? 'superseded' : 'active';
          if (status === 'superseded' && !includeSuperseded) continue;
          const text = sanitizeExportText(item.text);
          if (!text) continue;
          const entry = {
            id: item.id,
            kind,
            text,
            source: typeof item.source === 'string' && item.source.trim() ? item.source.trim() : 'user',
            status,
          };
          if (status === 'superseded') {
            entry.supersededAt = toIsoTimestamp(item.supersededAt ?? item.updatedAt ?? item.createdAt, now());
            supersededFacts.push(entry);
          } else {
            activeFacts.push(entry);
          }
        }
      }
      // When includeSuperseded is requested, surface superseded items before active items so
      // long preceding spec/context sections never starve superseded decisions out of maxItems/maxChars.
      const rawFacts = includeSuperseded ? [...supersededFacts, ...activeFacts] : activeFacts;

      const facts = [];
      let usedChars = 0;
      for (const fact of rawFacts) {
        if (facts.length >= maxItems) break;
        const len = Array.from(fact.text).length;
        if (usedChars + len > maxChars) {
          if (facts.length === 0 && maxChars > 8) {
            facts.push({ ...fact, text: clampText(fact.text, maxChars) });
          }
          break;
        }
        facts.push(fact);
        usedChars += len;
      }

      return {
        projectId: snap.projectId || resolved.projectId,
        mode,
        facts,
      };
    } catch {
      return null;
    }
  }

  function promptTerms(rawTarget, opts = {}) {
    const empty = { terms: [], rules: [], text: '' };
    if (!available()) return empty;
    try {
      const target = normalizeTarget(rawTarget);
      const resolved = resolveTarget(target);
      if (!managedStore.isManaged(resolved)) return empty;
      const snap = managedStore.getSnapshot(resolved);
      if (!snap) return empty;

      const requestedChars = Number(opts?.maxChars ?? target?.maxChars);
      const maxChars = Number.isFinite(requestedChars) && requestedChars > 0
        ? Math.min(PROMPT_TERMS_MAX_CHARS_CAP, Math.floor(requestedChars))
        : PROMPT_TERMS_DEFAULT_MAX_CHARS;

      // Active rules first (high signal constraints), sorted deterministically.
      const candidateRules = [...(Array.isArray(snap.rules) ? snap.rules : [])]
        .filter((r) => r && r.active !== false)
        .sort((a, b) => ((a.createdAt || 0) - (b.createdAt || 0)) || String(a.id).localeCompare(String(b.id)))
        .map((r) => sanitizeExportText(r.text, 160))
        .filter(Boolean);

      // Core uniform terms/specs (deterministic: context items first, then spec items, never whole docs).
      const termCandidates = [];
      for (const kind of ['context', 'spec']) {
        const list = [...(Array.isArray(snap.doc?.[kind]) ? snap.doc[kind] : [])]
          .filter((item) => item && item.status !== 'superseded')
          .sort((a, b) => ((a.createdAt || 0) - (b.createdAt || 0)) || String(a.id).localeCompare(String(b.id)));
        for (const item of list) {
          const clean = sanitizeExportText(item.text, 120);
          if (clean && !termCandidates.includes(clean)) termCandidates.push(clean);
        }
      }

      const dedupRules = [...new Set(candidateRules)];
      const rules = [];
      const terms = [];
      const lines = [];
      let currentLen = 0;

      const tryAddLine = (line) => {
        const sep = lines.length > 0 ? 1 : 0;
        const needed = sep + Array.from(line).length;
        if (currentLen + needed <= maxChars) {
          lines.push(line);
          currentLen += needed;
          return true;
        }
        return false;
      };

      if (dedupRules.length > 0 && currentLen + 10 <= maxChars) {
        const header = 'Rules:';
        if (tryAddLine(header)) {
          let addedRule = false;
          for (const rule of dedupRules) {
            if (tryAddLine(`- ${rule}`)) {
              rules.push(rule);
              addedRule = true;
            }
          }
          if (!addedRule) {
            lines.pop();
            currentLen = lines.join('\n').length;
          }
        }
      }

      if (termCandidates.length > 0 && currentLen + 10 <= maxChars) {
        const header = 'Terms:';
        if (tryAddLine(header)) {
          let addedTerm = false;
          for (const term of termCandidates) {
            if (tryAddLine(`- ${term}`)) {
              terms.push(term);
              addedTerm = true;
            }
          }
          if (!addedTerm) {
            lines.pop();
            currentLen = lines.join('\n').length;
          }
        }
      }

      // If maxChars is very tight (e.g. 40 chars) and neither header+item fit, fit first rule/term directly.
      if (lines.length === 0) {
        const fallback = dedupRules[0] || termCandidates[0] || '';
        if (fallback) {
          const clipped = clampText(fallback, maxChars);
          if (dedupRules[0]) rules.push(clipped);
          else terms.push(clipped);
          return { terms, rules, text: clipped };
        }
      }

      const text = clampText(lines.join('\n'), maxChars);
      return { terms, rules, text };
    } catch {
      return empty;
    }
  }

  return Object.freeze({
    version: SLATE_CONTEXT_VERSION,
    compat: SLATE_CONTEXT_COMPAT,
    available,
    isManagedProject,
    projectFacts,
    promptTerms,
    formatDecisionSupersededEvent,
  });
}
