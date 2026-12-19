/**
 * Conflict-safe patch & undo helpers for Slate managed project documents (0.3.0 PR-M1-A).
 *
 * Every document edit carries `baseHash` and `afterHash` computed over the canonical
 * JSON representation of the modified segment (`doc`, section name, or `section:id`).
 * Undo succeeds only when the current segment still matches `afterHash`; otherwise it
 * returns `{ ok: false, reason: 'conflict' }` so manual edits are never overwritten.
 */

import { createHash } from 'node:crypto';

export const DOC_SECTIONS = Object.freeze(['spec', 'context', 'decision', 'progress']);

function sortCanonical(value) {
  if (Array.isArray(value)) return value.map(sortCanonical);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      const v = value[key];
      if (v !== undefined) out[key] = sortCanonical(v);
    }
    return out;
  }
  return value;
}

/** Canonical SHA-256 digest (`sha256-...`) of a document segment or value. */
export function hashDocSegment(value) {
  const canonical = JSON.stringify(sortCanonical(value ?? null));
  return `sha256:${createHash('sha256').update(canonical).digest('hex')}`;
}

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function emptyDocSnapshot() {
  return { version: 1, spec: [], context: [], decision: [], progress: [] };
}

function parseTargetPath(targetPath) {
  const raw = typeof targetPath === 'string' && targetPath.trim() ? targetPath.trim() : 'doc';
  if (raw === 'doc') return { kind: 'doc' };
  if (DOC_SECTIONS.includes(raw)) return { kind: 'section', section: raw };
  const colonIdx = raw.indexOf(':');
  if (colonIdx > 0) {
    const section = raw.slice(0, colonIdx);
    const id = raw.slice(colonIdx + 1);
    if (DOC_SECTIONS.includes(section) && id) {
      return { kind: 'item', section, id };
    }
  }
  return { kind: 'invalid', raw };
}

/** Extract the segment identified by `targetPath` from a `doc.json` object. */
export function readDocSegment(doc, targetPath = 'doc') {
  const safeDoc = doc && typeof doc === 'object' ? doc : emptyDocSnapshot();
  const parsed = parseTargetPath(targetPath);
  if (parsed.kind === 'doc') {
    const seg = {
      spec: Array.isArray(safeDoc.spec) ? cloneJson(safeDoc.spec) : [],
      context: Array.isArray(safeDoc.context) ? cloneJson(safeDoc.context) : [],
      decision: Array.isArray(safeDoc.decision) ? cloneJson(safeDoc.decision) : [],
      progress: Array.isArray(safeDoc.progress) ? cloneJson(safeDoc.progress) : [],
    };
    if (safeDoc.contextMeta && typeof safeDoc.contextMeta === 'object') {
      seg.contextMeta = cloneJson(safeDoc.contextMeta);
    }
    return seg;
  }
  if (parsed.kind === 'section') {
    return Array.isArray(safeDoc[parsed.section]) ? cloneJson(safeDoc[parsed.section]) : [];
  }
  if (parsed.kind === 'item') {
    const list = Array.isArray(safeDoc[parsed.section]) ? safeDoc[parsed.section] : [];
    const found = list.find((item) => item && item.id === parsed.id);
    return found ? cloneJson(found) : null;
  }
  return undefined;
}

/** Return a cloned `doc.json` with `targetPath` replaced by `nextValue`. */
export function writeDocSegment(doc, targetPath, nextValue) {
  const base = doc && typeof doc === 'object' ? cloneJson(doc) : emptyDocSnapshot();
  for (const sec of DOC_SECTIONS) {
    if (!Array.isArray(base[sec])) base[sec] = [];
  }
  const parsed = parseTargetPath(targetPath);
  if (parsed.kind === 'doc') {
    const seg = nextValue && typeof nextValue === 'object' ? nextValue : {};
    const next = {
      version: base.version || 1,
      spec: Array.isArray(seg.spec) ? cloneJson(seg.spec) : [],
      context: Array.isArray(seg.context) ? cloneJson(seg.context) : [],
      decision: Array.isArray(seg.decision) ? cloneJson(seg.decision) : [],
      progress: Array.isArray(seg.progress) ? cloneJson(seg.progress) : [],
    };
    if (seg.contextMeta && typeof seg.contextMeta === 'object') {
      next.contextMeta = cloneJson(seg.contextMeta);
    }
    return next;
  }
  if (parsed.kind === 'section') {
    base[parsed.section] = Array.isArray(nextValue) ? cloneJson(nextValue) : [];
    return base;
  }
  if (parsed.kind === 'item') {
    const list = base[parsed.section];
    const idx = list.findIndex((item) => item && item.id === parsed.id);
    if (nextValue === null || nextValue === undefined) {
      if (idx >= 0) list.splice(idx, 1);
    } else if (idx >= 0) {
      list[idx] = cloneJson(nextValue);
    } else {
      list.push(cloneJson(nextValue));
    }
    return base;
  }
  throw new Error(`Unsupported targetPath: ${String(targetPath)}`);
}

/**
 * Create a bounded undoable edit entry with `baseHash` and `afterHash`.
 * @param {object} params
 */
function readDocExpectedPass(doc) {
  if (!doc || typeof doc !== 'object') return null;
  if (Number.isInteger(doc.contextMeta?.expectedPassCount) && doc.contextMeta.expectedPassCount >= 0) {
    return doc.contextMeta.expectedPassCount;
  }
  if (doc.context && !Array.isArray(doc.context) && Number.isInteger(doc.context.expectedPassCount) && doc.context.expectedPassCount >= 0) {
    return doc.context.expectedPassCount;
  }
  if (Number.isInteger(doc.expectedPassCount) && doc.expectedPassCount >= 0) {
    return doc.expectedPassCount;
  }
  return null;
}

function applyExpectedPassToDoc(doc, expectedPassCount) {
  const next = cloneJson(doc);
  const val = Number.isInteger(expectedPassCount) && expectedPassCount >= 0 ? expectedPassCount : null;
  if (val !== null) {
    next.contextMeta = { ...(next.contextMeta && typeof next.contextMeta === 'object' ? next.contextMeta : {}), expectedPassCount: val };
  } else if (next.contextMeta && typeof next.contextMeta === 'object') {
    const rest = { ...next.contextMeta };
    delete rest.expectedPassCount;
    if (Object.keys(rest).length > 0) next.contextMeta = rest;
    else delete next.contextMeta;
  }
  return next;
}

export function createEditEntry(params = {}) {
  const targetFile = typeof params.targetFile === 'string' && params.targetFile.trim()
    ? params.targetFile.trim()
    : 'doc.json';
  const targetPath = typeof params.targetPath === 'string' && params.targetPath.trim()
    ? params.targetPath.trim()
    : 'doc';
  const before = cloneJson(params.before ?? null);
  const after = cloneJson(params.after ?? null);
  const beforeEpc = Number.isInteger(params.beforeExpectedPassCount) && params.beforeExpectedPassCount >= 0
    ? params.beforeExpectedPassCount
    : null;
  const afterEpc = Number.isInteger(params.afterExpectedPassCount) && params.afterExpectedPassCount >= 0
    ? params.afterExpectedPassCount
    : null;
  const hasEpcDelta = ('beforeExpectedPassCount' in params || 'afterExpectedPassCount' in params)
    && beforeEpc !== afterEpc;
  return {
    id: typeof params.id === 'string' && params.id.trim()
      ? params.id.trim()
      : `ed_${createHash('sha256').update(`${Date.now()}:${Math.random()}`).digest('hex').slice(0, 12)}`,
    targetFile,
    targetPath,
    op: typeof params.op === 'string' && params.op.trim() ? params.op.trim() : 'update',
    before,
    after,
    baseHash: hasEpcDelta
      ? hashDocSegment({ segment: before, expectedPassCount: beforeEpc })
      : hashDocSegment(before),
    afterHash: hasEpcDelta
      ? hashDocSegment({ segment: after, expectedPassCount: afterEpc })
      : hashDocSegment(after),
    ...(hasEpcDelta ? { beforeExpectedPassCount: beforeEpc, afterExpectedPassCount: afterEpc } : {}),
    sessionId: typeof params.sessionId === 'string' && params.sessionId.trim() ? params.sessionId.trim() : null,
    source: typeof params.source === 'string' && params.source.trim() ? params.source.trim() : 'user',
    note: typeof params.note === 'string' ? params.note : '',
    summary: typeof params.summary === 'string' ? params.summary : '',
    sourceKind: typeof params.sourceKind === 'string' ? params.sourceKind : '',
    sourceRef: typeof params.sourceRef === 'string' ? params.sourceRef : '',
    quote: typeof params.quote === 'string' ? params.quote : '',
    userMessageId: typeof params.userMessageId === 'string' && params.userMessageId.trim() ? params.userMessageId.trim() : null,
    delLines: Array.isArray(params.delLines) ? params.delLines.map(String) : [],
    addLines: Array.isArray(params.addLines) ? params.addLines.map(String) : [],
    status: typeof params.status === 'string' && params.status.trim() ? params.status.trim() : 'applied',
    ...(params.conflictKind === 'approval' || params.conflictKind === 'undo' ? { conflictKind: params.conflictKind } : {}),
    expectedPassCount: Number.isInteger(params.expectedPassCount) && params.expectedPassCount >= 0 ? params.expectedPassCount : null,
    ...(Number.isInteger(params.observedPassed) && params.observedPassed >= 0 ? { observedPassed: params.observedPassed } : {}),
    ...(typeof params.hasPassingEvidence === 'boolean' ? { hasPassingEvidence: params.hasPassingEvidence } : {}),
    ...(params.supersededEvent && typeof params.supersededEvent === 'object' ? { supersededEvent: cloneJson(params.supersededEvent) } : {}),
    ...(typeof params.repoRoot === 'string' && params.repoRoot.trim() ? { repoRoot: params.repoRoot.trim() } : {}),
    ...(Array.isArray(params.repoFilePatches) && params.repoFilePatches.length > 0 ? { repoFilePatches: cloneJson(params.repoFilePatches) } : {}),
    at: typeof params.at === 'number' && Number.isFinite(params.at) ? params.at : Date.now(),
    undoneAt: null,
  };
}

/**
 * Apply an undo operation against `currentDoc` only if `afterHash` still matches.
 * Never mutates `currentDoc`.
 * @param {object} currentDoc
 * @param {ReturnType<typeof createEditEntry>} edit
 */
export function applyUndoEdit(currentDoc, edit) {
  if (!edit || typeof edit !== 'object') {
    return { ok: false, reason: 'invalid-edit' };
  }
  if (edit.undoneAt || edit.status === 'undone') {
    return { ok: false, reason: 'already-undone' };
  }
  if (edit.status === 'pending' || edit.status === 'rejected') {
    return { ok: false, reason: 'not-applied' };
  }
  const canUndo = edit.status === 'applied'
    || edit.status === undefined
    || (edit.status === 'conflict' && edit.conflictKind === 'undo');
  if (!canUndo) {
    return { ok: false, reason: 'not-applied' };
  }
  if (edit.targetFile !== 'doc.json') {
    return { ok: false, reason: 'unsupported-target' };
  }
  const parsed = parseTargetPath(edit.targetPath);
  if (parsed.kind === 'invalid') {
    return { ok: false, reason: 'invalid-target-path' };
  }
  const currentSegment = readDocSegment(currentDoc, edit.targetPath);
  const hasEpcDelta = ('beforeExpectedPassCount' in edit || 'afterExpectedPassCount' in edit)
    && (edit.beforeExpectedPassCount ?? null) !== (edit.afterExpectedPassCount ?? null);
  const currentHash = hasEpcDelta
    ? hashDocSegment({ segment: currentSegment, expectedPassCount: readDocExpectedPass(currentDoc) })
    : hashDocSegment(currentSegment);
  if (currentHash !== edit.afterHash) {
    return {
      ok: false,
      reason: 'conflict',
      targetPath: edit.targetPath,
      baseHash: edit.baseHash,
      expectedHash: edit.afterHash,
      currentHash,
    };
  }
  const reverted = writeDocSegment(currentDoc, edit.targetPath, edit.before);
  const nextDoc = hasEpcDelta
    ? applyExpectedPassToDoc(reverted, edit.beforeExpectedPassCount ?? null)
    : reverted;
  return { ok: true, doc: nextDoc };
}

/** Apply a pending edit against `currentDoc` only if `baseHash` still matches. */
export function applyApproveEdit(currentDoc, edit) {
  if (!edit || typeof edit !== 'object' || edit.status !== 'pending') {
    return { ok: false, reason: 'not-pending' };
  }
  if (edit.targetFile !== 'doc.json') {
    return { ok: false, reason: 'unsupported-target' };
  }
  const parsed = parseTargetPath(edit.targetPath);
  if (parsed.kind === 'invalid') {
    return { ok: false, reason: 'invalid-target-path' };
  }
  const currentSegment = readDocSegment(currentDoc, edit.targetPath);
  const hasEpcDelta = ('beforeExpectedPassCount' in edit || 'afterExpectedPassCount' in edit)
    && (edit.beforeExpectedPassCount ?? null) !== (edit.afterExpectedPassCount ?? null);
  const currentHash = hasEpcDelta
    ? hashDocSegment({ segment: currentSegment, expectedPassCount: readDocExpectedPass(currentDoc) })
    : hashDocSegment(currentSegment);
  if (currentHash !== edit.baseHash) {
    return {
      ok: false,
      reason: 'conflict',
      targetPath: edit.targetPath,
      baseHash: edit.baseHash,
      currentHash,
    };
  }
  const applied = writeDocSegment(currentDoc, edit.targetPath, edit.after);
  const nextDoc = hasEpcDelta
    ? applyExpectedPassToDoc(applied, edit.afterExpectedPassCount ?? null)
    : applied;
  return { ok: true, doc: nextDoc };
}

/**
 * Recompute `after` and `afterHash` from the final approved `finalDoc` (preserving `before` and `baseHash`)
 * so immediate undo after approval always matches updated timestamps and baseline fields.
 */
export function refreshApprovedEdit(edit, finalDoc, approvedAt, extra = {}) {
  const afterSeg = readDocSegment(finalDoc, edit.targetPath);
  const afterEpc = readDocExpectedPass(finalDoc);
  const hadEpcDelta = ('beforeExpectedPassCount' in edit || 'afterExpectedPassCount' in edit)
    && (edit.beforeExpectedPassCount ?? null) !== afterEpc;
  const beforeEpc = 'beforeExpectedPassCount' in edit ? (edit.beforeExpectedPassCount ?? null) : null;
  const hasEpcDelta = hadEpcDelta || (('beforeExpectedPassCount' in edit) && beforeEpc !== afterEpc);
  const repoFilePatches = Array.isArray(extra.repoFilePatches) && extra.repoFilePatches.length > 0
    ? extra.repoFilePatches
    : (Array.isArray(edit.repoFilePatches) && edit.repoFilePatches.length > 0 ? edit.repoFilePatches : null);
  const repoRoot = typeof extra.repoRoot === 'string' && extra.repoRoot.trim()
    ? extra.repoRoot.trim()
    : (typeof edit.repoRoot === 'string' && edit.repoRoot.trim() ? edit.repoRoot.trim() : null);
  return {
    ...edit,
    ...extra,
    ...(repoRoot ? { repoRoot } : {}),
    ...(repoFilePatches ? { repoFilePatches: cloneJson(repoFilePatches) } : {}),
    after: cloneJson(afterSeg),
    afterHash: hasEpcDelta
      ? hashDocSegment({ segment: afterSeg, expectedPassCount: afterEpc })
      : hashDocSegment(afterSeg),
    ...(hasEpcDelta ? { beforeExpectedPassCount: beforeEpc, afterExpectedPassCount: afterEpc } : {}),
    status: 'applied',
    approvedAt,
  };
}

/**
 * 0.3.3: active decisions an edit added or reworded (its `before` / `after` decision segments), so
 * each can be copied to Mem0 via `mem0Sync.recordDecision`. Superseded items are never returned.
 */
export function decisionsAddedByEdit(edit) {
  if (!edit || edit.targetPath !== 'decision') return [];
  const before = Array.isArray(edit.before) ? edit.before : [];
  const after = Array.isArray(edit.after) ? edit.after : [];
  return after.filter((a) => a && typeof a.id === 'string' && a.id && typeof a.text === 'string' && a.text.trim()
    && a.status !== 'superseded'
    && !before.some((b) => b && b.id === a.id && b.text === a.text && b.status !== 'superseded'));
}
