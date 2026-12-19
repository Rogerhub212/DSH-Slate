/**
 * Slate managed project documents store (0.3.0 PR-M1-A).
 *
 * Persists per-project managed state under:
 *   `${DSH_HOME}/storages/dsh-slate/v3/docs/<projectKey>/`
 *     meta.json
 *     meta.lock
 *     doc.json          spec / context / decision / progress
 *     edits.json        <= 50 undoable edit records (with baseHash / afterHash)
 *     handoffs.json     <= 20 handoff summaries
 *     rules.json        <= 100 project doc rules (isolated from frozen learn rules)
 *     injections.json   <= 50 injection records
 *
 * All writes serialize in-process per projectId AND acquire `meta.lock` before atomic JSON writes.
 * Reads used by `slateContext` (`isManaged`, `getSnapshot`) stay 100% synchronous via an in-memory cache.
 */

import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile, realpath, rmdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { acquireFileLock, createStoreError, ensureStorageDir, readJsonOrNull, removeStoragePath, resolveStorageRoot, writeAtomicJson } from '../store.js';
import { applyApproveEdit, applyUndoEdit, createEditEntry, DOC_SECTIONS, readDocSegment, refreshApprovedEdit } from './undo.js';
import {
  applyRepoDocsInit,
  applyRepoFilePatchesUndo,
  buildRepoInitPreview,
  collectRepoFileStatesSync,
  detectExternalRepoEdits,
  detectExternalRepoEditsSync,
  readRepoDocsSync,
  readSlateConfig,
  readSlateConfigSync,
  rollbackRepoWrites,
  safeAdrFileName,
  sha256Text,
  syncRepoMarkdownFiles,
} from './repo-docs.js';
import { cleanFoldFields } from '../ledger/fold-text.js';

export const DOCS_SCHEMA_VERSION = 1;
export const DOCS_EDITS_LIMIT = 50;
export const DOCS_HANDOFFS_LIMIT = 20;
export const DOCS_RULES_LIMIT = 100;
export const DOCS_INJECTIONS_LIMIT = 50;
export const DOCS_TODOS_LIMIT = 200;
export const DOCS_FOLDS_LIMIT = 40;
const INIT_TOKEN_TTL_MS = 15 * 60 * 1000;

export function detectVetoText(rawText) {
  const s = String(rawText ?? '');
  return /不要|禁止|不能|绝对|避免|严禁|\b(?:never|do not|don't|must not|avoid|forbid)\b/i.test(s);
}

function normalizeTodoItem(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const text = typeof raw.text === 'string' ? raw.text.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  if (!text) return null;
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim().slice(0, 80)
    : `td_${createHash('sha256').update(`${text}:${nowMs}`).digest('hex').slice(0, 10)}`;
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : nowMs;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
  return {
    id,
    text,
    done: raw.done === true,
    createdAt,
    updatedAt,
    ...(raw.source === 'auto' ? { source: 'auto' } : {}),
    ...(raw.doneBy === 'auto' && raw.done === true ? { doneBy: 'auto' } : {}),
    ...(safeShortId(raw.sessionId, 120) ? { sessionId: safeShortId(raw.sessionId, 120) } : {}),
  };
}

function safeShortId(v, max = 80) {
  return typeof v === 'string' && v.trim() && /^[A-Za-z0-9._:\-]+$/.test(v.trim()) ? v.trim().slice(0, max) : '';
}

export const LEDGER_ACTIVITY_LIMIT = 20;
const LEDGER_ACTIVITY_KINDS = new Set(['add_memory', 'replace_memory', 'add_todo', 'done_todo']);

function normalizeLedgerActivity(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = LEDGER_ACTIVITY_KINDS.has(raw.kind) ? raw.kind : '';
  const id = safeShortId(raw.id, 80);
  if (!kind || !id) return null;
  const text = typeof raw.text === 'string' ? raw.text.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  const oldText = typeof raw.oldText === 'string' ? raw.oldText.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  return {
    id,
    kind,
    seq: Number.isInteger(raw.seq) && raw.seq > 0 ? raw.seq : 0,
    at: typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : 0,
    ...(safeShortId(raw.targetId, 80) ? { targetId: safeShortId(raw.targetId, 80) } : {}),
    ...(safeShortId(raw.oldId, 80) ? { oldId: safeShortId(raw.oldId, 80) } : {}),
    ...(safeShortId(raw.sessionId, 120) ? { sessionId: safeShortId(raw.sessionId, 120) } : {}),
    ...(text ? { text } : {}),
    ...(oldText ? { oldText } : {}),
    ...(raw.mem0Superseded === true ? { mem0Superseded: true } : {}),
    ...(raw.oldWasPromoted === true ? { oldWasPromoted: true } : {}),
    ...(raw.undone === true ? { undone: true } : {}),
  };
}

function normalizeFoldItem(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const foldId = typeof raw.foldId === 'string' && raw.foldId.trim() ? raw.foldId.trim().slice(0, 80) : '';
  if (!foldId) return null;
  const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim().slice(0, 120) : '';
  const tier = Number.isInteger(raw.tier) && raw.tier > 0 ? raw.tier : 1;
  // Strata's automatic digests and redaction markers never reach the overlay, search or notices.
  const cleaned = cleanFoldFields({
    topic: typeof raw.topic === 'string' ? raw.topic.slice(0, 2000).replace(/\s+/g, ' ').trim() : '',
    summary: typeof raw.summary === 'string' ? raw.summary.slice(0, 20000) : '',
    bullets: Array.isArray(raw.bullets) ? raw.bullets.slice(0, 50).map((b) => String(b || '').slice(0, 2000).replace(/\s+/g, ' ').trim()) : [],
    autoCount: raw.autoCount,
    modelDigest: raw.digestBy === 'model',
  });
  const topic = cleaned.topic.slice(0, 120);
  const summary = cleaned.summary.replace(/\s+/g, ' ').trim().slice(0, 600);
  const bullets = cleaned.bullets.map((b) => b.slice(0, 240)).filter(Boolean).slice(0, 8);
  const archiveRef = typeof raw.archiveRef === 'string' && raw.archiveRef.startsWith('strata://archive/') ? raw.archiveRef.trim() : null;
  const range = raw.range && typeof raw.range === 'object'
    ? {
        start: Number.isInteger(raw.range.start) ? raw.range.start : null,
        end: Number.isInteger(raw.range.end) ? raw.range.end : null,
      }
    : null;
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt.trim()
    ? raw.createdAt.trim()
    : new Date(typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : nowMs).toISOString();
  const at = typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : (Date.parse(createdAt) || nowMs);
  return {
    foldId,
    sessionId,
    tier,
    topic,
    summary,
    bullets,
    archiveRef,
    range,
    auto: raw.auto !== false,
    ...(cleaned.autoCount ? { autoCount: cleaned.autoCount } : {}),
    ...(raw.digestBy === 'model' ? { digestBy: 'model' } : {}),
    createdAt,
    at,
  };
}

function sectionFromTargetPath(targetPath) {
  const tp = typeof targetPath === 'string' ? targetPath.trim().toLowerCase() : '';
  if (tp === 'spec' || tp.startsWith('spec.')) return ['spec'];
  if (tp === 'context' || tp.startsWith('context.') || tp === 'contextMeta') return ['context'];
  if (tp === 'decision' || tp.startsWith('decision.')) return ['decision'];
  if (tp === 'progress' || tp.startsWith('progress.')) return ['progress'];
  if (tp === 'rules' || tp.startsWith('rules.')) return ['rules'];
  return ['spec', 'context', 'decision', 'progress', 'rules'];
}

export function sanitizeExternalEdits(list = []) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const relPath = typeof item.relPath === 'string' ? item.relPath.trim() : '';
    if (!relPath || relPath.startsWith('/') || relPath.includes('..')) continue;
    const currentHash = typeof item.currentHash === 'string' && item.currentHash ? item.currentHash : null;
    out.push({
      relPath,
      section: typeof item.section === 'string' && item.section.trim() ? item.section.trim() : 'doc',
      kind: item.kind === 'deleted' || item.kind === 'added' ? item.kind : 'modified',
      currentHash,
      ...(typeof item.recordedHash === 'string' && item.recordedHash ? { recordedHashPrefix: item.recordedHash.slice(0, 12) } : {}),
      ...(currentHash ? { currentHashPrefix: currentHash.slice(0, 12) } : {}),
      ...(typeof item.detectedAt === 'number' ? { detectedAt: item.detectedAt } : {}),
    });
  }
  return out;
}

export function safeProjectDirName(projectId) {
  const raw = typeof projectId === 'string' ? projectId.trim() : '';
  if (!raw || raw.includes('..') || raw.includes('\0') || raw.includes('/') || raw.includes('\\')) {
    if (!raw || raw.includes('..') || raw.includes('\0')) {
      throw new Error('invalid projectId');
    }
  }
  if (/^[A-Za-z0-9._-]{1,80}$/.test(raw) && raw !== '.' && raw !== '..') {
    return raw;
  }
  const encoded = encodeURIComponent(raw);
  if (encoded && encoded !== '.' && encoded !== '..' && encoded.length <= 120) {
    return encoded;
  }
  return `p_${createHash('sha256').update(raw).digest('hex').slice(0, 32)}`;
}

export function emptyManagedDoc() {
  return { version: DOCS_SCHEMA_VERSION, spec: [], context: [], decision: [], progress: [] };
}

function normalizeStatus(raw) {
  return raw === 'superseded' ? 'superseded' : 'active';
}

function normalizeDocItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (!text) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  if (!id) return null;
  const status = normalizeStatus(raw.status);
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
  const item = {
    id,
    text,
    source: typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim() : 'user',
    status,
    createdAt,
    updatedAt,
  };
  if (status === 'superseded') {
    if (typeof raw.supersededAt === 'number' && Number.isFinite(raw.supersededAt)) {
      item.supersededAt = raw.supersededAt;
    } else if (typeof raw.supersededAt === 'string' && raw.supersededAt.trim()) {
      const parsed = Date.parse(raw.supersededAt);
      item.supersededAt = Number.isFinite(parsed) ? parsed : updatedAt;
    } else {
      item.supersededAt = updatedAt;
    }
    if (typeof raw.supersededBy === 'string' && raw.supersededBy.trim()) {
      item.supersededBy = raw.supersededBy.trim();
    }
  }
  if (typeof raw.quote === 'string' && raw.quote.trim()) item.quote = raw.quote.trim();
  if (typeof raw.userMessageId === 'string' && raw.userMessageId.trim()) item.userMessageId = raw.userMessageId.trim();
  if (typeof raw.sessionId === 'string' && raw.sessionId.trim()) item.sessionId = raw.sessionId.trim();
  if (typeof raw.archiveRef === 'string' && raw.archiveRef.startsWith('strata://archive/')) item.archiveRef = raw.archiveRef.trim();
  if (typeof raw.foldId === 'string' && raw.foldId.trim()) item.foldId = raw.foldId.trim();
  return item;
}

export function readExpectedPassCount(doc, meta) {
  if (doc?.context && !Array.isArray(doc.context) && Number.isInteger(doc.context.expectedPassCount) && doc.context.expectedPassCount >= 0) {
    return doc.context.expectedPassCount;
  }
  if (Number.isInteger(doc?.contextMeta?.expectedPassCount) && doc.contextMeta.expectedPassCount >= 0) {
    return doc.contextMeta.expectedPassCount;
  }
  if (Number.isInteger(doc?.expectedPassCount) && doc.expectedPassCount >= 0) {
    return doc.expectedPassCount;
  }
  if (Number.isInteger(meta?.expectedPassCount) && meta.expectedPassCount >= 0) {
    return meta.expectedPassCount;
  }
  return null;
}

function normalizeContextMeta(src) {
  const objCtx = src?.context && !Array.isArray(src.context) && typeof src.context === 'object' ? src.context : null;
  const metaSrc = src?.contextMeta && typeof src.contextMeta === 'object' ? src.contextMeta : null;
  const merged = { ...(objCtx || {}), ...(metaSrc || {}) };
  const epc = readExpectedPassCount(src, null);
  const terms = Array.isArray(merged.terms)
    ? [...new Set(merged.terms.map((t) => String(t ?? '').trim()).filter(Boolean))]
    : undefined;
  const verifyCmd = typeof merged.verifyCmd === 'string' && merged.verifyCmd.trim() ? merged.verifyCmd.trim() : undefined;
  const notes = typeof merged.notes === 'string' && merged.notes.trim() ? merged.notes.trim() : undefined;
  const out = {};
  if (epc !== null) out.expectedPassCount = epc;
  if (terms && terms.length > 0) out.terms = terms;
  if (verifyCmd) out.verifyCmd = verifyCmd;
  if (notes) out.notes = notes;
  return Object.keys(out).length > 0 ? out : null;
}

export function normalizeManagedDoc(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = emptyManagedDoc();
  for (const sec of DOC_SECTIONS) {
    let arr = Array.isArray(src[sec]) ? src[sec] : [];
    if (sec === 'context' && !Array.isArray(src.context) && src.context && typeof src.context === 'object' && Array.isArray(src.context.items)) {
      arr = src.context.items;
    }
    out[sec] = arr.map(normalizeDocItem).filter(Boolean);
  }
  const cm = normalizeContextMeta(src);
  if (cm) {
    out.contextMeta = cm;
  }
  return out;
}

function serializeDocForDisk(doc) {
  const norm = normalizeManagedDoc(doc);
  const cm = norm.contextMeta && typeof norm.contextMeta === 'object' ? norm.contextMeta : {};
  const epc = readExpectedPassCount(norm, null);
  return {
    version: norm.version || DOCS_SCHEMA_VERSION,
    spec: norm.spec,
    context: {
      items: norm.context,
      ...(Array.isArray(cm.terms) && cm.terms.length > 0 ? { terms: cm.terms } : {}),
      ...(cm.verifyCmd ? { verifyCmd: cm.verifyCmd } : {}),
      expectedPassCount: epc,
      ...(cm.notes ? { notes: cm.notes } : {}),
    },
    decision: norm.decision,
    progress: norm.progress,
  };
}

function docWithExpectedPass(doc, expectedPassCount) {
  const base = normalizeManagedDoc(doc);
  const cm = base.contextMeta ? { ...base.contextMeta } : {};
  if (Number.isInteger(expectedPassCount) && expectedPassCount >= 0) {
    cm.expectedPassCount = expectedPassCount;
  } else {
    delete cm.expectedPassCount;
  }
  if (Object.keys(cm).length > 0) base.contextMeta = cm;
  else delete base.contextMeta;
  return base;
}

/** True ONLY when `doc.json` contains at least one non-empty item across its 4 sections. */
export function hasNonEmptyDocContent(doc) {
  if (!doc || typeof doc !== 'object') return false;
  for (const sec of DOC_SECTIONS) {
    const list = doc[sec];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && typeof item.text === 'string' && item.text.trim()) return true;
    }
  }
  return false;
}

function normalizeAliases(aliases, excludeId) {
  if (!Array.isArray(aliases)) return [];
  const out = [];
  for (const a of aliases) {
    if (typeof a !== 'string') continue;
    const trimmed = a.trim();
    if (!trimmed || trimmed === excludeId || out.includes(trimmed)) continue;
    out.push(trimmed);
  }
  return out;
}

function normalizeFileHashesMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [rel, rec] of Object.entries(raw)) {
    if (!rel || typeof rel !== 'string' || rel.startsWith('/') || rel.includes('..')) continue;
    if (rec && typeof rec === 'object') {
      const exists = rec.exists !== false;
      const hash = typeof rec.hash === 'string' && rec.hash ? rec.hash : null;
      if (exists && !hash) continue;
      out[rel] = {
        exists,
        hash,
        section: typeof rec.section === 'string' ? rec.section : 'doc',
        at: typeof rec.at === 'number' ? rec.at : 0,
      };
    } else if (typeof rec === 'string' && rec) {
      out[rel] = { exists: true, hash: rec, section: 'doc', at: 0 };
    }
  }
  return out;
}

function normalizeAdrRelById(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [id, rel] of Object.entries(raw)) {
    if (typeof id !== 'string' || !id.trim() || typeof rel !== 'string' || !rel.trim()) continue;
    const normRel = rel.trim().replace(/\\/g, '/');
    if (normRel.startsWith('/') || normRel.includes('..')) continue;
    out[id.trim()] = normRel;
  }
  return out;
}

function normalizeMutedRuleEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const key = typeof raw.key === 'string' ? raw.key.trim() : '';
  if (!key) return null;
  return {
    key,
    ...(typeof raw.ruleId === 'string' && raw.ruleId.trim() ? { ruleId: raw.ruleId.trim() } : {}),
    ...(typeof raw.reason === 'string' && raw.reason.trim() ? { reason: raw.reason.trim() } : {}),
    ...(typeof raw.sourceInjectionId === 'string' && raw.sourceInjectionId.trim() ? { sourceInjectionId: raw.sourceInjectionId.trim() } : {}),
    kind: raw.kind === 'handoff' ? 'handoff' : 'reminder',
    summary: typeof raw.summary === 'string' ? raw.summary.trim().slice(0, 160) : '',
    at: typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : 0,
  };
}

function normalizeTrioStats(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
  return {
    archiveLinksCount: count(src.archiveLinksCount),
    supersededSyncedCount: count(src.supersededSyncedCount),
    promotedRulesCount: count(src.promotedRulesCount),
  };
}

function normalizePromotedMem0Rules(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [rid, rec] of Object.entries(raw)) {
    if (!rid || !rec || typeof rec !== 'object') continue;
    const event = rec.event === 'DEDUP' || rec.event === 'QUEUED' ? rec.event : 'ADD';
    const promoteStatus = rec.promoteStatus === 'queued' || event === 'QUEUED' ? 'queued' : 'synced';
    out[rid] = {
      event,
      promoteStatus,
      ...(typeof rec.textDigest === 'string' && rec.textDigest ? { textDigest: rec.textDigest } : {}),
      ...(typeof rec.mem0Id === 'string' && rec.mem0Id ? { mem0Id: rec.mem0Id } : {}),
      ...(typeof rec.eventId === 'string' && rec.eventId ? { eventId: rec.eventId } : {}),
      sourceProjects: Array.isArray(rec.sourceProjects) ? rec.sourceProjects.filter((p) => typeof p === 'string' && p).slice(0, 20) : [],
      at: typeof rec.at === 'number' && Number.isFinite(rec.at) ? rec.at : 0,
    };
  }
  return out;
}

/** 0.3.3: decisions copied to Mem0 via `mem0Sync.recordDecision`, keyed by decision id (kept local, never exported). */
const RECORDED_MEM0_DECISIONS_LIMIT = 500;
function normalizeRecordedMem0Decisions(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [did, rec] of Object.entries(raw).slice(-RECORDED_MEM0_DECISIONS_LIMIT)) {
    if (!did || !rec || typeof rec !== 'object') continue;
    if (rec.event !== 'ADD' && rec.event !== 'DEDUP' && rec.event !== 'QUEUED') continue;
    out[did] = {
      event: rec.event,
      ...(typeof rec.id === 'string' && rec.id ? { id: rec.id } : {}),
      ...(typeof rec.eventId === 'string' && rec.eventId ? { eventId: rec.eventId } : {}),
      at: typeof rec.at === 'number' && Number.isFinite(rec.at) ? rec.at : 0,
    };
  }
  return out;
}

export function canonicalMuteKey({ key = '', ruleId = '', reason = '', summary = '', kind = 'reminder' } = {}) {
  const k = typeof key === 'string' ? key.trim() : '';
  if (k) return k;
  const rid = typeof ruleId === 'string' ? ruleId.trim() : '';
  if (rid) return `rule:${rid}`;
  const rsn = typeof reason === 'string' ? reason.trim().toLowerCase() : '';
  if (rsn && rsn !== 'project-rule-reminder') return `reason:${rsn}`;
  const normSum = String(summary ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!normSum) return `${kind === 'handoff' ? 'handoff' : 'reminder'}:general`;
  return `txt:${createHash('sha256').update(normSum).digest('hex').slice(0, 12)}`;
}

function candidateMuteKeys(criteria = {}) {
  const out = new Set();
  if (typeof criteria.key === 'string' && criteria.key.trim()) out.add(criteria.key.trim());
  if (typeof criteria.ruleId === 'string' && criteria.ruleId.trim()) out.add(`rule:${criteria.ruleId.trim()}`);
  const rsn = typeof criteria.reason === 'string' ? criteria.reason.trim().toLowerCase() : '';
  if (rsn && (!criteria.ruleId || rsn !== 'project-rule-reminder')) out.add(`reason:${rsn}`);
  const normSum = String(criteria.summary ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (normSum) out.add(`txt:${createHash('sha256').update(normSum).digest('hex').slice(0, 12)}`);
  return [...out];
}

function normalizeMeta(raw, projectId, nowMs) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const autonomy = src.autonomy === 'auto' || src.autonomy === 'confirm' || src.autonomy === 'default'
    ? src.autonomy
    : null;
  const expectedPassCount = Number.isInteger(src.expectedPassCount) && src.expectedPassCount >= 0
    ? src.expectedPassCount
    : null;
  const progressUpdatedAt = typeof src.progressUpdatedAt === 'number' && Number.isFinite(src.progressUpdatedAt)
    ? src.progressUpdatedAt
    : null;
  const docsPaths = src.docsPaths && typeof src.docsPaths === 'object' && !Array.isArray(src.docsPaths)
    ? {
        spec: typeof src.docsPaths.spec === 'string' ? src.docsPaths.spec : 'docs/SPEC.md',
        context: typeof src.docsPaths.context === 'string' ? src.docsPaths.context : 'docs/CONTEXT.md',
        decision: typeof src.docsPaths.decision === 'string' ? src.docsPaths.decision : 'docs/adr',
        progress: typeof src.docsPaths.progress === 'string' ? src.docsPaths.progress : 'docs/PROGRESS.md',
        rules: typeof src.docsPaths.rules === 'string' ? src.docsPaths.rules : 'docs/RULES.md',
      }
    : null;
  const adrRelById = normalizeAdrRelById(src.adrRelById);
  return {
    version: DOCS_SCHEMA_VERSION,
    projectId,
    name: typeof src.name === 'string' ? src.name.trim() : '',
    mode: src.mode === 'docs' ? 'docs' : 'managed',
    docsPath: typeof src.docsPath === 'string' && src.docsPath.trim() ? src.docsPath.trim() : null,
    repoRoot: typeof src.repoRoot === 'string' && src.repoRoot.trim() ? src.repoRoot.trim() : null,
    ...(docsPaths ? { docsPaths } : {}),
    fileHashes: normalizeFileHashesMap(src.fileHashes),
    ...(Object.keys(adrRelById).length > 0 ? { adrRelById } : {}),
    externalEdits: Array.isArray(src.externalEdits) ? src.externalEdits.slice(0, 50) : [],
    openQuestions: Array.isArray(src.openQuestions) ? src.openQuestions.filter((q) => typeof q === 'string' && q.trim()).slice(0, 50) : [],
    autonomy,
    expectedPassCount,
    progressUpdatedAt,
    aliases: normalizeAliases(src.aliases, projectId),
    conflictDismissals: Array.isArray(src.conflictDismissals) ? src.conflictDismissals.slice(-50) : [],
    mutedRules: (Array.isArray(src.mutedRules) ? src.mutedRules.map(normalizeMutedRuleEntry).filter(Boolean) : []).slice(-100),
    trioStats: normalizeTrioStats(src.trioStats),
    promotedMem0Rules: normalizePromotedMem0Rules(src.promotedMem0Rules),
    recordedMem0Decisions: normalizeRecordedMem0Decisions(src.recordedMem0Decisions),
    ledgerActivity: (Array.isArray(src.ledgerActivity) ? src.ledgerActivity.map(normalizeLedgerActivity).filter(Boolean) : []).slice(-LEDGER_ACTIVITY_LIMIT),
    ledgerSeq: Number.isInteger(src.ledgerSeq) && src.ledgerSeq >= 0 ? src.ledgerSeq : 0,
    createdAt: typeof src.createdAt === 'number' && Number.isFinite(src.createdAt) ? src.createdAt : nowMs,
    updatedAt: typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) ? src.updatedAt : nowMs,
  };
}

function normalizeRule(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const text = raw.trim();
    return text ? { id: `r_${createHash('sha256').update(text).digest('hex').slice(0, 10)}`, text, active: true, veto: detectVetoText(text), createdAt: 0 } : null;
  }
  if (typeof raw !== 'object') return null;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (!text) return null;
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
  return {
    id: typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `r_${createHash('sha256').update(text).digest('hex').slice(0, 10)}`,
    text,
    active: raw.active !== false,
    ...(typeof raw.veto === 'boolean' ? { veto: raw.veto } : (detectVetoText(text) ? { veto: true } : {})),
    ...(typeof raw.strataRef === 'string' && raw.strataRef.trim() ? { strataRef: raw.strataRef.trim() } : {}),
    ...(typeof raw.foldId === 'string' && raw.foldId.trim() ? { foldId: raw.foldId.trim() } : {}),
    createdAt,
    ...(updatedAt ? { updatedAt } : {}),
    ...(typeof raw.source === 'string' && raw.source.trim() ? { source: raw.source.trim() } : {}),
    ...(typeof raw.sourceInjectionId === 'string' && raw.sourceInjectionId.trim() ? { sourceInjectionId: raw.sourceInjectionId.trim() } : {}),
    ...(safeShortId(raw.sessionId, 120) ? { sessionId: safeShortId(raw.sessionId, 120) } : {}),
    ...(safeShortId(raw.replaces, 80) ? { replaces: safeShortId(raw.replaces, 80) } : {}),
    ...(safeShortId(raw.replacedBy, 80) ? { replacedBy: safeShortId(raw.replacedBy, 80) } : {}),
  };
}

function dedupeRulesById(rules = []) {
  const byId = new Map();
  for (const raw of rules) {
    const r = normalizeRule(raw);
    if (!r) continue;
    const prev = byId.get(r.id);
    if (!prev) {
      byId.set(r.id, r);
    } else {
      const prevTime = prev.updatedAt || prev.createdAt || 0;
      const curTime = r.updatedAt || r.createdAt || 0;
      const newer = curTime >= prevTime ? r : prev;
      byId.set(r.id, {
        ...newer,
        createdAt: Math.min(prev.createdAt || curTime, r.createdAt || prevTime),
      });
    }
  }
  return [...byId.values()];
}

function normalizeListDoc(raw, itemNormalizer, limit) {
  const items = Array.isArray(raw?.items) ? raw.items : (Array.isArray(raw) ? raw : []);
  const out = itemNormalizer ? items.map(itemNormalizer).filter(Boolean) : items.filter((v) => v && typeof v === 'object');
  return out.length > limit ? out.slice(-limit) : out;
}

function rootCandidates(roots) {
  const list = [];
  const push = (p) => {
    if (typeof p === 'string' && p.trim()) {
      const v = p.trim();
      if (!list.includes(v)) list.push(v);
    }
  };
  if (typeof roots === 'string') push(roots);
  else if (Array.isArray(roots)) roots.forEach(push);
  else if (roots && typeof roots === 'object') {
    push(roots.worktree);
    push(roots.main);
    push(roots.cwd);
  }
  return list;
}

/**
 * Create a per-project managed docs store under `${root}/v3/docs/<projectKey>/`.
 * @param {{ root?: string, dshHome?: string, now?: () => number }} [options]
 */
export function createManagedDocStore(options = {}) {
  const root = options.root || resolveStorageRoot(options.dshHome);
  const docsRoot = join(root, 'v3', 'docs');
  const now = options.now || Date.now;

  /** @type {Map<string, { dirName: string, meta: ReturnType<typeof normalizeMeta>, doc: ReturnType<typeof normalizeManagedDoc>, rules: Array<object> }>} */
  const cache = new Map();
  /** @type {Map<string, { pendingEdits: number, unsyncedBackfills: number, externalEdits: number }>} */
  const attentionCache = new Map();
  /** @type {Map<string, string>} */
  const aliasToId = new Map();
  /** @type {Map<string, { hasDocsSlate: boolean, docsPath: string | null, repoRoot?: string | null, paths?: object | null, checkedAt: number }>} */
  const docsPresence = new Map();
  /** @type {Map<string, { hasDocsSlate: boolean, docsPath: string | null, repoRoot?: string | null, paths?: object | null, invalidReason?: string | null }>} */
  const rootPresence = new Map();
  /** @type {Map<string, Promise<unknown>>} */
  const projectQueues = new Map();
  /** @type {Map<string, { projectId: string, realRepoRoot: string, progressStrategy: string, agentsPolicy: string, existingDocsPolicy: string, locale: string, targetHashes: object, draftDigest: string, preview: object, issuedAt: number, expiresAt: number }>} */
  const initTokens = new Map();
  /** First-seen baseline hashes per `realRepoRoot` when an existing `.slate.json` repo hasn't recorded `meta.fileHashes` yet. */
  const checkoutBaselines = new Map();
  /** Projects whose preload recovery failed (kept distinct from genuinely unmanaged projects). */
  const failedLoadProjects = new Set();
  let globalLoadFailed = false;
  let preloaded = false;

  async function readMigratedTombstone(migratedPath) {
    let text;
    try {
      text = await readFile(migratedPath, 'utf8');
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw createStoreError('slate/migration-tombstone-unreadable', `Corrupt migration tombstone: ${migratedPath}`, { cause: error });
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || typeof parsed.migratedTo !== 'string' || !parsed.migratedTo.trim()) {
      throw createStoreError('slate/migration-tombstone-unreadable', `Invalid migration tombstone: ${migratedPath}`);
    }
    return parsed;
  }

  function migratedTombstonePath(dirName) {
    return join(docsRoot, `${dirName}.migrated.json`);
  }

  function pathsForDirName(dirName) {
    const dir = join(docsRoot, dirName);
    return {
      dir,
      meta: join(dir, 'meta.json'),
      lock: join(dir, 'meta.lock'),
      doc: join(dir, 'doc.json'),
      edits: join(dir, 'edits.json'),
      handoffs: join(dir, 'handoffs.json'),
      rules: join(dir, 'rules.json'),
      injections: join(dir, 'injections.json'),
      todos: join(dir, 'todos.json'),
      folds: join(dir, 'folds.json'),
      tx: join(dir, 'tx.pending.json'),
      migrated: migratedTombstonePath(dirName),
    };
  }

  function pathsFor(projectId) {
    const existing = cache.get(resolveId(projectId) || projectId);
    const dirName = existing?.dirName || safeProjectDirName(projectId);
    return { dirName, ...pathsForDirName(dirName) };
  }

  function resolveId(candidate) {
    if (typeof candidate !== 'string' || !candidate.trim()) return null;
    const id = candidate.trim();
    if (cache.has(id)) return id;
    const mapped = aliasToId.get(id);
    if (mapped && cache.has(mapped)) return mapped;
    return null;
  }

  function countPendingEdits(edits) {
    return Array.isArray(edits) ? edits.filter((e) => e && e.status === 'pending').length : 0;
  }

  function countUnsyncedBackfills(handoffs) {
    // Relay pre-saves are internal (0.3.2): they are never a 待确认 item.
    return Array.isArray(handoffs) ? handoffs.filter((h) => h && h.backfilled && !h.synced && !h.relayPrepared).length : 0;
  }

  function indexEntry(projectId, dirName, meta, doc, rules, extra = null) {
    const prev = cache.get(projectId);
    if (prev?.meta?.aliases) {
      for (const a of prev.meta.aliases) {
        if (aliasToId.get(a) === projectId) aliasToId.delete(a);
      }
    }
    const todos = extra && 'todos' in extra && Array.isArray(extra.todos)
      ? extra.todos
      : (Array.isArray(prev?.todos) ? prev.todos : []);
    const folds = extra && 'folds' in extra && Array.isArray(extra.folds)
      ? extra.folds
      : (Array.isArray(prev?.folds) ? prev.folds : []);
    cache.set(projectId, { dirName, meta, doc, rules, todos, folds });
    const prevAttn = attentionCache.get(projectId) || { pendingEdits: 0, unsyncedBackfills: 0, externalEdits: 0 };
    const extCount = extra && 'externalEdits' in extra
      ? (Array.isArray(extra.externalEdits) ? extra.externalEdits.length : Number(extra.externalEdits) || 0)
      : (Array.isArray(meta.externalEdits) ? meta.externalEdits.length : prevAttn.externalEdits || 0);
    attentionCache.set(projectId, {
      pendingEdits: extra && 'edits' in extra ? countPendingEdits(extra.edits) : prevAttn.pendingEdits,
      unsyncedBackfills: extra && 'handoffs' in extra ? countUnsyncedBackfills(extra.handoffs) : prevAttn.unsyncedBackfills,
      externalEdits: extCount,
    });
    for (const a of meta.aliases || []) {
      if (a && a !== projectId) aliasToId.set(a, projectId);
    }
    if (meta.docsPath) {
      docsPresence.set(projectId, {
        hasDocsSlate: true,
        docsPath: meta.docsPath,
        repoRoot: meta.repoRoot || dirname(meta.docsPath),
        paths: meta.docsPaths || null,
        checkedAt: now(),
      });
    }
    // Clear load failure only AFTER full cache + alias index have been published.
    failedLoadProjects.delete(projectId);
  }

  function resolveRepoRootForSync(projectId, meta, explicitRepoRoot = null) {
    if (typeof explicitRepoRoot === 'string' && explicitRepoRoot.trim()) return explicitRepoRoot.trim();
    if (typeof meta?.repoRoot === 'string' && meta.repoRoot.trim()) return meta.repoRoot.trim();
    const pres = projectId ? docsPresence.get(projectId) : null;
    if (pres?.repoRoot) return pres.repoRoot;
    if (meta?.docsPath) return dirname(meta.docsPath);
    return null;
  }

  async function applyRepoSyncLocked({ projectId, meta, doc, rules, explicitRepoRoot = null, sections = ['spec', 'context', 'decision', 'progress', 'rules'], removePlainRuleTexts = [], nowMs, onBeforeCommitRepoWrites = null, onAfterCleanRollback = null }) {
    const candidateRoot = resolveRepoRootForSync(projectId, meta, explicitRepoRoot);
    if (!candidateRoot) {
      return { ok: true, meta, repoFilePatches: [], rollbackSnapshots: [], synced: false };
    }
    const cfg = await readSlateConfig(candidateRoot);
    if (!cfg.valid) {
      if (meta.mode === 'docs' && cfg.reason !== 'not-found') {
        return {
          ok: false,
          reason: cfg.reason || 'invalid-docs-config',
          conflictRelPaths: [cfg.field ? String(cfg.field) : 'docs/.slate.json'],
          meta,
          repoFilePatches: [],
          rollbackSnapshots: [],
          synced: false,
        };
      }
      return { ok: true, meta, repoFilePatches: [], rollbackSnapshots: [], synced: false };
    }
    const existingHashes = meta.fileHashes && Object.keys(meta.fileHashes).length > 0
      ? meta.fileHashes
      : (checkoutBaselines.get(cfg.repoRoot) || collectRepoFileStatesSync(cfg.repoRoot, cfg.paths, nowMs)?.fileHashes || {});
    if (!checkoutBaselines.has(cfg.repoRoot) && Object.keys(existingHashes).length > 0) {
      checkoutBaselines.set(cfg.repoRoot, existingHashes);
    }
    const baseAdrRelById = { ...(meta.adrRelById || {}) };
    const missingRealAdr = Array.isArray(doc?.decision) && doc.decision.some((d) => d?.id && !baseAdrRelById[d.id]);
    if (missingRealAdr) {
      const diskAdrs = readRepoDocsSync(cfg.repoRoot, cfg.paths);
      if (diskAdrs?.decisionByRel) {
        for (const [adrRel, items] of Object.entries(diskAdrs.decisionByRel)) {
          for (const it of items) {
            if (it?.id && !baseAdrRelById[it.id]) baseAdrRelById[it.id] = adrRel;
          }
        }
      }
    }
    const syncRes = await syncRepoMarkdownFiles({
      repoRoot: cfg.repoRoot,
      paths: cfg.paths,
      doc,
      rules,
      sections,
      openQuestions: meta.openQuestions || [],
      removePlainRuleTexts,
      recordedHashes: existingHashes,
      adrRelById: baseAdrRelById,
      nowMs,
      onBeforeCommitRepoWrites,
      onAfterCleanRollback,
    });
    if (syncRes.ok === false) {
      return {
        ok: false,
        reason: syncRes.reason || 'conflict',
        conflictRelPaths: syncRes.conflictRelPaths || [],
        meta,
        repoFilePatches: [],
        rollbackSnapshots: [],
        synced: false,
      };
    }
    const nextFileHashes = { ...existingHashes };
    const touchedSet = new Set(syncRes.patches.map((pt) => pt.relPath));
    for (const [rel, rec] of Object.entries(syncRes.fileHashes || {})) {
      if (touchedSet.has(rel) || !nextFileHashes[rel]) {
        nextFileHashes[rel] = rec;
      }
    }
    const nextAdrRelById = { ...baseAdrRelById };
    for (const d of (Array.isArray(doc?.decision) ? doc.decision : [])) {
      if (d?.id && !nextAdrRelById[d.id]) {
        nextAdrRelById[d.id] = `${cfg.paths.decision}/${safeAdrFileName(d.id)}`;
      }
    }
    const rawExternal = await detectExternalRepoEdits(cfg.repoRoot, nextFileHashes, cfg.paths);
    const detectedAt = nowMs;
    const prevByRel = new Map((meta.externalEdits || []).map((e) => [e.relPath, e]));
    const externalEdits = rawExternal.map((ext) => ({
      ...ext,
      detectedAt: prevByRel.get(ext.relPath)?.detectedAt || detectedAt,
    }));
    const nextMeta = {
      ...meta,
      mode: 'docs',
      docsPath: cfg.docsPath,
      repoRoot: cfg.repoRoot,
      docsPaths: cfg.paths,
      fileHashes: nextFileHashes,
      ...(Object.keys(nextAdrRelById).length > 0 ? { adrRelById: nextAdrRelById } : {}),
      externalEdits,
    };
    return {
      ok: true,
      meta: nextMeta,
      repoRoot: cfg.repoRoot,
      repoFilePatches: syncRes.patches,
      rollbackSnapshots: syncRes.rollbackSnapshots || [],
      externalEdits,
      synced: true,
    };
  }

  function withProjectQueue(projectId, fn) {
    const key = resolveId(projectId) || projectId;
    const prev = projectQueues.get(key) || Promise.resolve();
    const run = prev.catch(() => {}).then(fn);
    const tracked = run.finally(() => {
      if (projectQueues.get(key) === tracked) projectQueues.delete(key);
    });
    tracked.catch(() => {});
    projectQueues.set(key, tracked);
    return run;
  }

  async function resolveMigratedTargetId(projectId) {
    let cur = resolveId(projectId) || projectId;
    const visited = new Set([cur]);
    for (let hop = 0; hop < 5; hop += 1) {
      const p = pathsFor(cur);
      const tomb = await readMigratedTombstone(p.migrated);
      if (!tomb) return cur;
      const nextId = tomb.migratedTo.trim();
      if (nextId === cur || visited.has(nextId)) {
        throw createStoreError('slate/migration-tombstone-unreadable', `Cyclic or self-referential migration tombstone: ${p.migrated}`);
      }
      visited.add(nextId);
      cur = nextId;
    }
    const tail = pathsFor(cur);
    if (await readMigratedTombstone(tail.migrated)) {
      throw createStoreError('slate/migration-tombstone-unreadable', `Migration tombstone hop limit exceeded at ${tail.migrated}`);
    }
    return cur;
  }

  async function withProjectLock(projectId, fn, opts = {}, seenTargets = new Set()) {
    return withProjectQueue(projectId, async () => {
      const targetId = await resolveMigratedTargetId(projectId);
      const nextSeen = new Set(seenTargets);
      nextSeen.add(targetId);
      const p = pathsFor(targetId);
      if (opts.createDir !== false || existsSync(p.dir)) {
        await ensureStorageDir(root, p.dir);
        const release = await acquireFileLock(p.lock);
        let forwardTo = null;
        try {
          const tomb = await readMigratedTombstone(p.migrated);
          if (tomb) {
            const nextId = tomb.migratedTo.trim();
            if (nextId === targetId || nextSeen.has(nextId) || nextSeen.size >= 5) {
              throw createStoreError('slate/migration-tombstone-unreadable', `Cyclic or self-referential migration tombstone: ${p.migrated}`);
            }
            forwardTo = nextId;
          } else {
            return await fn(targetId, p);
          }
        } finally {
          await release();
        }
        if (forwardTo) {
          return withProjectLock(forwardTo, fn, opts, nextSeen);
        }
      }
      return fn(targetId, p, { exists: false });
    });
  }

  async function snapshotRawBundleState(p, keys = ['doc', 'edits', 'handoffs', 'rules', 'injections', 'todos', 'folds', 'meta']) {
    const out = {};
    for (const key of keys) {
      if (p[key]) {
        out[key] = await readJsonOrNull(p[key]);
      }
    }
    return out;
  }

  async function writeCommittedBundle(p, filesMap, beforeWriteHook = null) {
    const entries = Object.entries(filesMap)
      .filter(([key, val]) => val !== undefined && p[key])
      .map(([key, val]) => [key, key === 'doc' ? serializeDocForDisk(val) : val]);
    if (entries.length === 0) return;
    if (entries.length > 1) {
      await writeAtomicJson(p.tx, { version: DOCS_SCHEMA_VERSION, committed: true, files: Object.fromEntries(entries) });
    }
    for (const [key, val] of entries) {
      if (typeof beforeWriteHook === 'function') {
        await beforeWriteHook({ key, p, filesMap });
      }
      await writeAtomicJson(p[key], val);
    }
    if (entries.length > 1) {
      await removeStoragePath(root, p.tx).catch(() => {});
    }
  }

  function makePreCommitRepoJournal(p) {
    return async (repoRoot, preSnapshots) => {
      if (!repoRoot || !Array.isArray(preSnapshots) || preSnapshots.length === 0) return;
      await writeAtomicJson(p.tx, {
        version: DOCS_SCHEMA_VERSION,
        committed: false,
        repoRollback: { repoRoot, snapshots: preSnapshots },
      });
    };
  }

  function makePostCleanRollbackJournal(p) {
    return async () => {
      await removeStoragePath(root, p.tx);
    };
  }

  async function commitBundleWithRepoRollback(p, bundle, preRawState, repoCtx = null) {
    try {
      await writeCommittedBundle(p, bundle, options._beforeInternalCommit);
    } catch (err) {
      for (const key of ['doc', 'edits', 'handoffs', 'rules', 'injections', 'todos', 'folds', 'meta']) {
        if (bundle[key] === undefined || !p[key] || !(key in preRawState)) continue;
        if (preRawState[key] === null) {
          await removeStoragePath(root, p[key]).catch(() => {});
        } else {
          await writeAtomicJson(p[key], preRawState[key]).catch(() => {});
        }
      }
      try {
        if (repoCtx?.repoRoot && Array.isArray(repoCtx.rollbackSnapshots) && repoCtx.rollbackSnapshots.length > 0) {
          await rollbackRepoWrites(repoCtx.repoRoot, repoCtx.rollbackSnapshots, { onlyIfCurrentMatchesAfterHash: true });
        }
        await removeStoragePath(root, p.tx).catch(() => {});
      } catch (rbErr) {
        err.rollbackError = rbErr;
      }
      throw err;
    }
    await removeStoragePath(root, p.tx).catch(() => {});
  }

  async function recoverPendingTx(p) {
    const pendingTx = await readJsonOrNull(p.tx);
    if (!pendingTx) return;
    if (pendingTx.committed !== true || !pendingTx.files || typeof pendingTx.files !== 'object') {
      // Crash between repo write and internal store commit: roll back ONLY files whose live hash matches expectedAfterHash.
      if (pendingTx.repoRollback?.repoRoot && Array.isArray(pendingTx.repoRollback.snapshots)) {
        await rollbackRepoWrites(pendingTx.repoRollback.repoRoot, pendingTx.repoRollback.snapshots, {
          onlyIfCurrentMatchesAfterHash: true,
        });
      }
      await removeStoragePath(root, p.tx);
      return;
    }
    for (const key of ['doc', 'edits', 'handoffs', 'rules', 'injections', 'todos', 'folds', 'meta']) {
      if (pendingTx.files[key] !== undefined && p[key]) {
        const payload = key === 'doc' ? serializeDocForDisk(pendingTx.files[key]) : pendingTx.files[key];
        await writeAtomicJson(p[key], payload);
      }
    }
    await removeStoragePath(root, p.tx);
  }

  function mergePreferManagedItems(managed = [], disk = []) {
    const out = Array.isArray(managed) ? [...managed] : [];
    const ids = new Set(out.map((i) => i?.id).filter(Boolean));
    const texts = new Set(out.map((i) => String(i?.text || '').trim()).filter(Boolean));
    for (const item of Array.isArray(disk) ? disk : []) {
      if (!item || !item.id || ids.has(item.id)) continue;
      const cleanText = String(item.text || '').trim();
      if (!cleanText || texts.has(cleanText)) continue;
      ids.add(item.id);
      texts.add(cleanText);
      out.push(item);
    }
    return out;
  }

  function mergeRepoDocsIntoManagedState(doc, rules, repoDocs) {
    if (!repoDocs) return { doc, rules, adrRelById: {} };
    const base = normalizeManagedDoc(doc);
    const mergedDoc = normalizeManagedDoc({
      version: DOCS_SCHEMA_VERSION,
      spec: mergePreferManagedItems(base.spec, repoDocs.doc?.spec),
      context: mergePreferManagedItems(base.context, repoDocs.doc?.context),
      decision: mergePreferManagedItems(base.decision, repoDocs.doc?.decision),
      progress: mergePreferManagedItems(base.progress, repoDocs.doc?.progress),
      ...(base.contextMeta || repoDocs.doc?.contextMeta
        ? { contextMeta: { ...(repoDocs.doc?.contextMeta || {}), ...(base.contextMeta || {}) } }
        : {}),
    });
    const mergedRules = dedupeRulesById(mergePreferManagedItems(rules, repoDocs.rules));
    const adrRelById = {};
    for (const [adrRel, items] of Object.entries(repoDocs.decisionByRel || {})) {
      for (const it of items) {
        if (it?.id) adrRelById[it.id] = adrRel;
      }
    }
    return { doc: mergedDoc, rules: mergedRules, adrRelById };
  }

  function computeStoreSnapshotDigest(state) {
    return sha256Text(JSON.stringify({
      doc: serializeDocForDisk(state.doc),
      rules: dedupeRulesById(state.rules || []),
      expectedPassCount: readExpectedPassCount(state.doc, state.meta),
    }));
  }

  async function readStateLocked(projectId, p) {
    await recoverPendingTx(p);
    const t = now();
    const rawMeta = await readJsonOrNull(p.meta);
    const meta = normalizeMeta(rawMeta, projectId, t);
    const doc = normalizeManagedDoc(await readJsonOrNull(p.doc));
    const edits = normalizeListDoc(await readJsonOrNull(p.edits), null, DOCS_EDITS_LIMIT);
    const handoffs = normalizeListDoc(await readJsonOrNull(p.handoffs), null, DOCS_HANDOFFS_LIMIT);
    const rules = dedupeRulesById(normalizeListDoc(await readJsonOrNull(p.rules), normalizeRule, DOCS_RULES_LIMIT));
    const injections = normalizeListDoc(await readJsonOrNull(p.injections), null, DOCS_INJECTIONS_LIMIT);
    const todos = normalizeListDoc(await readJsonOrNull(p.todos), (r) => normalizeTodoItem(r, t), DOCS_TODOS_LIMIT);
    const folds = normalizeListDoc(await readJsonOrNull(p.folds), (r) => normalizeFoldItem(r, t), DOCS_FOLDS_LIMIT);
    return { rawMetaExists: Boolean(rawMeta), meta, doc, edits, handoffs, rules, injections, todos, folds };
  }

  /** Preload all persisted `v3/docs/` projects into memory with locked tx recovery so `slateContext` reads stay sync. */
  async function preloadAll() {
    globalLoadFailed = false;
    await readPrefs().catch(() => {});
    let entries;
    try {
      entries = await readdir(docsRoot, { withFileTypes: true });
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        globalLoadFailed = true;
      }
      preloaded = true;
      return 0;
    }
    let loaded = 0;
    try {
      for (const ent of entries) {
        if (!ent.isDirectory()) continue;
        const dirName = ent.name;
        const p = pathsForDirName(dirName);
        let fallbackId = dirName;
        try {
          fallbackId = decodeURIComponent(dirName);
        } catch {
          fallbackId = dirName;
        }
        let release = null;
        try {
          release = await acquireFileLock(p.lock);
          const tomb = await readMigratedTombstone(p.migrated);
          if (tomb) continue;
          await recoverPendingTx(p);
          const rawMeta = await readJsonOrNull(p.meta);
          const rawDoc = await readJsonOrNull(p.doc);
          if (!rawMeta && !rawDoc) {
            failedLoadProjects.delete(fallbackId);
            continue;
          }
          const pid = typeof rawMeta?.projectId === 'string' && rawMeta.projectId.trim()
            ? rawMeta.projectId.trim()
            : fallbackId;
          let meta = normalizeMeta(rawMeta, pid, now());
          const doc = normalizeManagedDoc(rawDoc);
          const rules = dedupeRulesById(normalizeListDoc(await readJsonOrNull(p.rules), normalizeRule, DOCS_RULES_LIMIT));
          const edits = normalizeListDoc(await readJsonOrNull(p.edits), null, DOCS_EDITS_LIMIT);
          const handoffs = normalizeListDoc(await readJsonOrNull(p.handoffs), null, DOCS_HANDOFFS_LIMIT);
          const todos = normalizeListDoc(await readJsonOrNull(p.todos), (r) => normalizeTodoItem(r, now()), DOCS_TODOS_LIMIT);
          const folds = normalizeListDoc(await readJsonOrNull(p.folds), (r) => normalizeFoldItem(r, now()), DOCS_FOLDS_LIMIT);
          // P2 #7: If stored docs-mode project lacks persisted baseline hashes yet, compute and persist them on preload.
          if ((meta.mode === 'docs' || meta.repoRoot || meta.docsPath) && (!meta.fileHashes || Object.keys(meta.fileHashes).length === 0)) {
            const candidateRoot = meta.repoRoot || (meta.docsPath ? dirname(meta.docsPath) : null);
            const cfg = candidateRoot ? await readSlateConfig(candidateRoot) : { valid: false };
            if (cfg.valid) {
              const t = now();
              const collected = collectRepoFileStatesSync(cfg.repoRoot, cfg.paths, t);
              if (collected?.fileHashes && Object.keys(collected.fileHashes).length > 0) {
                checkoutBaselines.set(cfg.repoRoot, collected.fileHashes);
                meta = {
                  ...meta,
                  mode: 'docs',
                  docsPath: cfg.docsPath,
                  repoRoot: cfg.repoRoot,
                  docsPaths: cfg.paths,
                  fileHashes: collected.fileHashes,
                  updatedAt: t,
                };
                await writeAtomicJson(p.meta, meta);
              }
            }
          }
          indexEntry(pid, dirName, meta, doc, rules, { edits, handoffs, todos, folds });
          failedLoadProjects.delete(fallbackId);
          loaded += 1;
        } catch {
          // Do not publish half-recovered cache; preserve tx marker & mark project load-failed.
          failedLoadProjects.add(fallbackId);
        } finally {
          if (release) await release();
        }
      }
      return loaded;
    } finally {
      preloaded = true;
    }
  }

  function checkRootsSync(roots) {
    for (const candidate of rootCandidates(roots)) {
      const marker = join(candidate, 'docs', '.slate.json');
      if (!existsSync(marker)) {
        rootPresence.delete(candidate);
        continue;
      }
      const cfg = readSlateConfigSync(candidate);
      if (cfg.valid) {
        const hit = {
          hasDocsSlate: true,
          docsPath: cfg.docsPath,
          repoRoot: cfg.repoRoot,
          paths: cfg.paths,
          invalidReason: null,
        };
        rootPresence.set(candidate, hit);
        return hit;
      }
      rootPresence.set(candidate, { hasDocsSlate: false, docsPath: null, invalidReason: cfg.reason || 'invalid-config' });
    }
    return { hasDocsSlate: false, docsPath: null };
  }

  async function seedCheckoutBaselineLocked(projectId, cfg, t) {
    if (!projectId || !cfg?.valid) return null;
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      if (state.meta.fileHashes && Object.keys(state.meta.fileHashes).length > 0) {
        checkoutBaselines.set(cfg.repoRoot, state.meta.fileHashes);
        return state.meta;
      }
      const collected = collectRepoFileStatesSync(cfg.repoRoot, cfg.paths, t);
      const hashes = collected?.fileHashes || {};
      if (Object.keys(hashes).length === 0) return state.meta;
      const repoParsed = readRepoDocsSync(cfg.repoRoot, cfg.paths);
      let nextDoc = state.doc;
      let nextRules = state.rules;
      let adrRelById = { ...(state.meta.adrRelById || {}) };
      let docHydrated = false;
      let rulesHydrated = false;
      if (repoParsed) {
        if (state.meta.mode !== 'docs' || !hasNonEmptyDocContent(state.doc)) {
          const merged = mergeRepoDocsIntoManagedState(state.doc, state.rules, repoParsed);
          if (JSON.stringify(merged.doc) !== JSON.stringify(state.doc)) {
            nextDoc = merged.doc;
            docHydrated = true;
          }
          if (state.rules.length === 0 && merged.rules.length > 0) {
            nextRules = merged.rules;
            rulesHydrated = true;
          }
          adrRelById = { ...adrRelById, ...merged.adrRelById };
        } else {
          for (const [adrRel, items] of Object.entries(repoParsed.decisionByRel || {})) {
            for (const it of items) {
              if (it?.id) adrRelById[it.id] = adrRel;
            }
          }
        }
      }
      const rawExt = await detectExternalRepoEdits(cfg.repoRoot, hashes, cfg.paths);
      const externalEdits = rawExt.map((ext) => ({ ...ext, detectedAt: t }));
      const meta = {
        ...state.meta,
        mode: 'docs',
        docsPath: cfg.docsPath,
        repoRoot: cfg.repoRoot,
        docsPaths: cfg.paths,
        fileHashes: hashes,
        ...(Object.keys(adrRelById).length > 0 ? { adrRelById } : {}),
        externalEdits,
        updatedAt: t,
      };
      const bundle = { meta };
      if (docHydrated || !state.rawMetaExists) bundle.doc = nextDoc;
      if (rulesHydrated) bundle.rules = { version: DOCS_SCHEMA_VERSION, items: nextRules };
      await writeCommittedBundle(p, bundle);
      checkoutBaselines.set(cfg.repoRoot, hashes);
      indexEntry(pid, p.dirName, meta, nextDoc, nextRules, {
        edits: state.edits,
        handoffs: state.handoffs,
        externalEdits,
      });
      return meta;
    });
  }

  async function refreshDocsPresence(projectId, roots, opts = {}) {
    const canonicalId = resolveId(projectId) || projectId;
    const t = now();
    const existing = canonicalId ? docsPresence.get(canonicalId) : null;
    if (!opts.force && existing && t - existing.checkedAt < 60000) return existing;
    for (const candidate of rootCandidates(roots)) {
      const cfg = await readSlateConfig(candidate);
      if (cfg.valid) {
        const info = { hasDocsSlate: true, docsPath: cfg.docsPath, repoRoot: cfg.repoRoot, paths: cfg.paths };
        rootPresence.set(candidate, { ...info, invalidReason: null });
        if (!checkoutBaselines.has(cfg.repoRoot)) {
          const collected = collectRepoFileStatesSync(cfg.repoRoot, cfg.paths, t);
          if (collected?.fileHashes) checkoutBaselines.set(cfg.repoRoot, collected.fileHashes);
        }
        if (canonicalId) {
          docsPresence.set(canonicalId, { ...info, checkedAt: t });
          let entry = cache.get(canonicalId);
          if (!entry || !entry.meta?.fileHashes || Object.keys(entry.meta.fileHashes).length === 0) {
            await seedCheckoutBaselineLocked(canonicalId, cfg, t);
            entry = cache.get(canonicalId);
          } else {
            const rawExt = Object.keys(entry.meta.fileHashes).length > 0
              ? await detectExternalRepoEdits(cfg.repoRoot, entry.meta.fileHashes, cfg.paths)
              : [];
            const prevByRel = new Map((entry.meta?.externalEdits || []).map((e) => [e.relPath, e]));
            const externalEdits = rawExt.map((ext) => ({
              ...ext,
              detectedAt: prevByRel.get(ext.relPath)?.detectedAt || t,
            }));
            entry.meta = {
              ...entry.meta,
              docsPath: cfg.docsPath,
              repoRoot: cfg.repoRoot,
              docsPaths: cfg.paths,
              externalEdits,
            };
            const prevAttn = attentionCache.get(canonicalId) || { pendingEdits: 0, unsyncedBackfills: 0, externalEdits: 0 };
            attentionCache.set(canonicalId, { ...prevAttn, externalEdits: externalEdits.length });
          }
        }
        return info;
      }
      rootPresence.set(candidate, { hasDocsSlate: false, docsPath: null, invalidReason: cfg.reason || 'invalid-config' });
    }
    if (canonicalId && !cache.get(canonicalId)?.meta?.docsPath) {
      docsPresence.set(canonicalId, { hasDocsSlate: false, docsPath: null, checkedAt: t });
    }
    return { hasDocsSlate: false, docsPath: null };
  }

  function findProjectId(target = {}) {
    if (typeof target.projectId === 'string') {
      const hit = resolveId(target.projectId);
      if (hit) return hit;
    }
    if (Array.isArray(target.aliases)) {
      for (const alias of target.aliases) {
        const hit = resolveId(alias);
        if (hit) return hit;
      }
    }
    const candidates = rootCandidates(target.roots || target.cwd);
    if (candidates.length > 0) {
      for (const [pid, entry] of cache.entries()) {
        if (entry.meta?.docsPath && candidates.some((c) => join(c, 'docs') === entry.meta.docsPath || c === entry.meta.docsPath)) {
          return pid;
        }
      }
    }
    return resolveId(target.projectId) || (typeof target.projectId === 'string' && target.projectId.trim() ? target.projectId.trim() : null);
  }

  /**
   * Strict managed-project predicate (0.3.0 P0-2):
   * `true` ONLY when `docs/.slate.json` exists OR `doc.json` has >= 1 non-empty item.
   */
  function isManaged(projectIdOrTarget, roots = null) {
    const target = projectIdOrTarget && typeof projectIdOrTarget === 'object'
      ? projectIdOrTarget
      : { projectId: projectIdOrTarget, roots };
    const canonicalId = findProjectId(target);
    if (canonicalId) {
      const entry = cache.get(canonicalId);
      if (entry && hasNonEmptyDocContent(entry.doc)) return true;
      if (entry && Array.isArray(entry.rules) && entry.rules.some((r) => r && r.active !== false)) return true;
      if (entry && Array.isArray(entry.todos) && entry.todos.length > 0) return true;
      const pres = docsPresence.get(canonicalId);
      if (pres?.hasDocsSlate) return true;
      if (entry?.meta?.mode === 'docs' && entry?.meta?.docsPath) return true;
    }
    const rootList = target.roots ?? roots ?? target.cwd;
    if (rootList && checkRootsSync(rootList).hasDocsSlate) return true;
    return false;
  }

  function getSnapshot(projectIdOrTarget) {
    const target = projectIdOrTarget && typeof projectIdOrTarget === 'object'
      ? projectIdOrTarget
      : { projectId: projectIdOrTarget };
    const canonicalId = findProjectId(target);
    const entry = canonicalId ? cache.get(canonicalId) : null;
    const rootHit = (target.roots || target.cwd) ? checkRootsSync(target.roots || target.cwd) : { hasDocsSlate: false, docsPath: null };
    const cachedPres = canonicalId ? docsPresence.get(canonicalId) : null;
    const docsDetected = Boolean(rootHit.hasDocsSlate || cachedPres?.hasDocsSlate || (entry?.meta?.mode === 'docs' && entry?.meta?.docsPath));
    if (!entry && !docsDetected) return null;

    let doc = entry?.doc || emptyManagedDoc();
    let rules = entry?.rules || [];
    let docsPaths = rootHit.paths || cachedPres?.paths || entry?.meta?.docsPaths || null;
    let externalEdits = Array.isArray(entry?.meta?.externalEdits) ? entry.meta.externalEdits : [];

    const repoRoot = rootHit.repoRoot || cachedPres?.repoRoot || entry?.meta?.repoRoot || null;
    if (docsDetected && repoRoot) {
      const cfgSync = readSlateConfigSync(repoRoot);
      if (cfgSync.valid && !checkoutBaselines.has(cfgSync.repoRoot)) {
        const collected = collectRepoFileStatesSync(cfgSync.repoRoot, cfgSync.paths, now());
        if (collected?.fileHashes) checkoutBaselines.set(cfgSync.repoRoot, collected.fileHashes);
      }
      const parsed = readRepoDocsSync(repoRoot);
      if (parsed) {
        docsPaths = parsed.config.paths;
        const present = parsed.presentSections || {};
        const recorded = entry?.meta?.fileHashes && Object.keys(entry.meta.fileHashes).length > 0
          ? entry.meta.fileHashes
          : (checkoutBaselines.get(parsed.config.repoRoot) || {});
        const confirmedDeleted = (rel) => recorded?.[rel]?.exists === false;
        const baseDoc = entry?.doc || emptyManagedDoc();
        const contextConfirmedDeleted = !present.context && confirmedDeleted(docsPaths.context);
        const mergedContextMeta = contextConfirmedDeleted
          ? {}
          : {
              ...(baseDoc.contextMeta || {}),
              ...(present.context ? (parsed.doc.contextMeta || {}) : {}),
            };
        const decisionConfirmedDeleted = !present.decision
          && Object.entries(recorded || {}).some(([rel, rec]) => rel.startsWith(`${docsPaths.decision}/`) && rec?.exists === false);
        doc = normalizeManagedDoc({
          version: DOCS_SCHEMA_VERSION,
          spec: present.spec ? parsed.doc.spec : (confirmedDeleted(docsPaths.spec) ? [] : baseDoc.spec),
          context: present.context ? parsed.doc.context : (contextConfirmedDeleted ? [] : baseDoc.context),
          decision: present.decision ? parsed.doc.decision : (decisionConfirmedDeleted ? [] : baseDoc.decision),
          progress: present.progress ? parsed.doc.progress : (confirmedDeleted(docsPaths.progress) ? [] : baseDoc.progress),
          ...(Object.keys(mergedContextMeta).length > 0 ? { contextMeta: mergedContextMeta } : {}),
        });
        if (present.rules) {
          const byId = new Map((entry?.rules || []).map((r) => [r.id, r]));
          rules = dedupeRulesById(parsed.rules.map((r) => {
            const old = byId.get(r.id);
            return old ? { ...old, ...r, sourceInjectionId: old.sourceInjectionId } : r;
          }));
        } else if (confirmedDeleted(docsPaths.rules)) {
          rules = [];
        }
        if (recorded && Object.keys(recorded).length > 0) {
          externalEdits = detectExternalRepoEditsSync(repoRoot, recorded, docsPaths);
        }
      }
    }

    return {
      projectId: entry?.meta?.projectId || canonicalId || null,
      meta: entry?.meta || null,
      doc,
      rules,
      todos: entry?.todos || [],
      folds: entry?.folds || [],
      docsDetected,
      docsPath: rootHit.docsPath || cachedPres?.docsPath || entry?.meta?.docsPath || null,
      docsPaths,
      externalEdits: sanitizeExternalEdits(externalEdits),
    };
  }

  async function ensureProject(projectId, opts = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const aliases = normalizeAliases([...(state.meta.aliases || []), ...(opts.aliases || [])], pid);
      const meta = {
        ...state.meta,
        name: typeof opts.name === 'string' && opts.name.trim() ? opts.name.trim() : state.meta.name,
        mode: opts.mode === 'docs' ? 'docs' : state.meta.mode,
        docsPath: typeof opts.docsPath === 'string' && opts.docsPath.trim() ? opts.docsPath.trim() : state.meta.docsPath,
        aliases,
        updatedAt: t,
      };
      const bundle = { meta };
      if (!state.rawMetaExists) {
        bundle.doc = state.doc;
      }
      await writeCommittedBundle(p, bundle);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { meta, doc: state.doc };
    });
  }

  async function readProject(projectId) {
    return withProjectLock(projectId, async (pid, p, lockInfo) => {
      if (lockInfo?.exists === false) {
        const t = now();
        return {
          meta: normalizeMeta(null, pid, t),
          doc: emptyManagedDoc(),
          edits: [],
          handoffs: [],
          rules: [],
          injections: [],
          todos: [],
          folds: [],
        };
      }
      const state = await readStateLocked(pid, p);
      if (
        state.rawMetaExists
        || state.rules.length > 0
        || state.todos.length > 0
        || state.folds.length > 0
        || state.meta.expectedPassCount !== null
        || DOC_SECTIONS.some((s) => state.doc[s]?.length > 0)
      ) {
        indexEntry(pid, p.dirName, state.meta, state.doc, state.rules, {
          edits: state.edits,
          handoffs: state.handoffs,
          todos: state.todos,
          folds: state.folds,
        });
      } else {
        failedLoadProjects.delete(pid);
      }
      return {
        meta: state.meta,
        doc: state.doc,
        edits: state.edits,
        handoffs: state.handoffs,
        rules: state.rules,
        injections: state.injections,
        todos: state.todos,
        folds: state.folds,
      };
    }, { createDir: false });
  }

  function hydrateUnhydratedRepoDocs(pid, state, explicitRoot = null) {
    if (state.meta.mode === 'docs' && state.meta.fileHashes && Object.keys(state.meta.fileHashes).length > 0) {
      return { baseDoc: state.doc, baseRules: state.rules, baseMeta: state.meta, hydrated: false };
    }
    const candidateRoot = resolveRepoRootForSync(pid, state.meta, explicitRoot);
    if (!candidateRoot) return { baseDoc: state.doc, baseRules: state.rules, baseMeta: state.meta, hydrated: false };
    const cfg = readSlateConfigSync(candidateRoot);
    if (!cfg.valid) return { baseDoc: state.doc, baseRules: state.rules, baseMeta: state.meta, hydrated: false };
    const repoParsed = readRepoDocsSync(cfg.repoRoot, cfg.paths);
    if (!repoParsed) return { baseDoc: state.doc, baseRules: state.rules, baseMeta: state.meta, hydrated: false };
    const merged = mergeRepoDocsIntoManagedState(state.doc, state.rules, repoParsed);
    const nextAdrRelById = { ...(state.meta.adrRelById || {}), ...merged.adrRelById };
    return {
      baseDoc: merged.doc,
      baseRules: merged.rules,
      baseMeta: {
        ...state.meta,
        ...(Object.keys(nextAdrRelById).length > 0 ? { adrRelById: nextAdrRelById } : {}),
      },
      hydrated: true,
    };
  }

  async function mutateDoc(projectId, updater, opts = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const targetPath = typeof opts.targetPath === 'string' && opts.targetPath.trim() ? opts.targetPath.trim() : 'doc';
      const hyd = hydrateUnhydratedRepoDocs(pid, state, opts.repoRoot || null);
      const beforeSeg = readDocSegment(hyd.baseDoc, targetPath);
      const draft = normalizeManagedDoc(hyd.baseDoc);
      const returned = await updater(draft, { meta: hyd.baseMeta, edits: state.edits, now: t });
      const nextDoc = normalizeManagedDoc(returned || draft);

      const aliases = normalizeAliases([...(hyd.baseMeta.aliases || []), ...(opts.aliases || [])], pid);
      const currentExpected = readExpectedPassCount(hyd.baseDoc, hyd.baseMeta);
      const nextExpected = Number.isInteger(opts.expectedPassCount) && opts.expectedPassCount >= 0
        ? opts.expectedPassCount
        : currentExpected;
      const docToSave = docWithExpectedPass(nextDoc, nextExpected);
      const afterSeg = readDocSegment(docToSave, targetPath);
      const progressChanged = JSON.stringify(hyd.baseDoc.progress) !== JSON.stringify(docToSave.progress);
      const baseMeta = {
        ...hyd.baseMeta,
        name: typeof opts.name === 'string' && opts.name.trim() ? opts.name.trim() : hyd.baseMeta.name,
        mode: opts.mode === 'docs' ? 'docs' : hyd.baseMeta.mode,
        docsPath: typeof opts.docsPath === 'string' && opts.docsPath.trim() ? opts.docsPath.trim() : hyd.baseMeta.docsPath,
        ...(typeof opts.repoRoot === 'string' && opts.repoRoot.trim() ? { repoRoot: opts.repoRoot.trim() } : {}),
        expectedPassCount: nextExpected,
        progressUpdatedAt: progressChanged ? t : hyd.baseMeta.progressUpdatedAt,
        aliases,
        updatedAt: t,
      };
      if (state.meta.repoRoot && opts.repoRoot) {
        let curReal = state.meta.repoRoot;
        let nextReal = opts.repoRoot;
        try { curReal = await realpath(state.meta.repoRoot); } catch {}
        try { nextReal = await realpath(opts.repoRoot); } catch {}
        if (curReal !== nextReal) {
          return { ok: false, blocked: true, reason: 'repo-root-mismatch' };
        }
      }
      const sectionsToSync = [...new Set([
        ...sectionFromTargetPath(targetPath),
        ...(nextExpected !== currentExpected ? ['context'] : []),
      ])];
      const preRaw = await snapshotRawBundleState(p);
      const repoSync = await applyRepoSyncLocked({
        projectId: pid,
        meta: baseMeta,
        doc: docToSave,
        rules: hyd.baseRules,
        explicitRepoRoot: opts.repoRoot || null,
        sections: sectionsToSync,
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (repoSync.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        return {
          ok: false,
          blocked: true,
          reason: repoSync.reason || 'conflict',
          conflictRelPaths: repoSync.conflictRelPaths || [],
          targetPath: repoSync.conflictRelPaths?.[0] || targetPath,
        };
      }
      const meta = repoSync.meta;

      let nextEdits = state.edits;
      let createdEdit = null;
      const bundle = { meta, doc: docToSave, ...(hyd.hydrated && hyd.baseRules.length > 0 ? { rules: { version: DOCS_SCHEMA_VERSION, items: hyd.baseRules } } : {}) };
      if (opts.recordEdit !== false) {
        const entry = createEditEntry({
          targetFile: 'doc.json',
          targetPath,
          op: opts.op || 'update',
          before: beforeSeg,
          after: afterSeg,
          beforeExpectedPassCount: currentExpected,
          afterExpectedPassCount: nextExpected,
          sessionId: opts.sessionId || null,
          source: opts.source || 'user',
          note: opts.note || '',
          summary: opts.summary || opts.note || '',
          sourceKind: opts.sourceKind || '',
          sourceRef: opts.sourceRef || '',
          quote: opts.quote || '',
          userMessageId: opts.userMessageId || null,
          delLines: opts.delLines || [],
          addLines: opts.addLines || [],
          repoRoot: repoSync.repoRoot || state.meta.repoRoot || null,
          repoFilePatches: repoSync.repoFilePatches,
          status: 'applied',
          expectedPassCount: opts.expectedPassCount ?? null,
          at: t,
        });
        if (entry.baseHash !== entry.afterHash) {
          createdEdit = entry;
          nextEdits = [...state.edits, entry].slice(-DOCS_EDITS_LIMIT);
          bundle.edits = { version: DOCS_SCHEMA_VERSION, items: nextEdits };
        }
      }

      await commitBundleWithRepoRollback(p, bundle, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, docToSave, hyd.baseRules, { edits: nextEdits, handoffs: state.handoffs });
      return { meta, doc: docToSave, edits: nextEdits, edit: createdEdit };
    });
  }

  async function transactDocEdit(projectId, handler) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const hyd = hydrateUnhydratedRepoDocs(pid, state, null);
      const expectedPassCount = readExpectedPassCount(hyd.baseDoc, hyd.baseMeta);
      const draft = normalizeManagedDoc(hyd.baseDoc);
      const plan = await handler({
        projectId: pid,
        state: { ...state, doc: hyd.baseDoc, rules: hyd.baseRules, meta: hyd.baseMeta },
        doc: draft,
        meta: hyd.baseMeta,
        expectedPassCount,
        now: t,
      });
      if (!plan || plan.ok === false) {
        return plan || { ok: false, reason: 'aborted' };
      }

      const targetPath = typeof plan.targetPath === 'string' && plan.targetPath.trim() ? plan.targetPath.trim() : 'doc';
      const opts = plan.editMeta || {};
      const beforeSeg = readDocSegment(hyd.baseDoc, targetPath);
      const nextDoc = normalizeManagedDoc(plan.doc || draft);

      const aliases = normalizeAliases([...(hyd.baseMeta.aliases || []), ...(opts.aliases || [])], pid);
      const nextExpected = Number.isInteger(opts.expectedPassCount) && opts.expectedPassCount >= 0
        ? opts.expectedPassCount
        : expectedPassCount;
      const docToSave = docWithExpectedPass(nextDoc, nextExpected);
      const afterSeg = readDocSegment(docToSave, targetPath);

      if (plan.mode === 'pending') {
        const entry = createEditEntry({
          targetFile: 'doc.json',
          targetPath,
          op: opts.op || 'update',
          before: beforeSeg,
          after: afterSeg,
          beforeExpectedPassCount: expectedPassCount,
          afterExpectedPassCount: nextExpected,
          sessionId: opts.sessionId || null,
          source: opts.source || 'agent',
          note: opts.note || '',
          summary: opts.summary || opts.note || '',
          sourceKind: opts.sourceKind || '',
          sourceRef: opts.sourceRef || '',
          quote: opts.quote || '',
          userMessageId: opts.userMessageId || null,
          delLines: opts.delLines || [],
          addLines: opts.addLines || [],
          status: 'pending',
          expectedPassCount: opts.expectedPassCount ?? null,
          observedPassed: opts.observedPassed ?? null,
          ...(typeof opts.hasPassingEvidence === 'boolean' ? { hasPassingEvidence: opts.hasPassingEvidence } : {}),
          supersededEvent: opts.supersededEvent || null,
          at: t,
        });
        const nextEdits = [...state.edits, entry].slice(-DOCS_EDITS_LIMIT);
        const meta = {
          ...state.meta,
          name: typeof opts.name === 'string' && opts.name.trim() ? opts.name.trim() : state.meta.name,
          aliases,
          updatedAt: t,
        };
        await writeCommittedBundle(p, {
          edits: { version: DOCS_SCHEMA_VERSION, items: nextEdits },
          meta,
        });
        indexEntry(pid, p.dirName, meta, state.doc, state.rules, { edits: nextEdits, handoffs: state.handoffs });
        return { ok: true, status: 'pending', meta, doc: state.doc, edit: entry, edits: nextEdits };
      }

      const explicitRoot = opts.repoRoot || plan.repoRoot || null;
      const hydExplicit = hydrateUnhydratedRepoDocs(pid, state, explicitRoot);
      const effectiveBaseDoc = hydExplicit.hydrated && !hyd.hydrated ? hydExplicit.baseDoc : hyd.baseDoc;
      const effectiveBaseRules = hydExplicit.hydrated && !hyd.hydrated ? hydExplicit.baseRules : hyd.baseRules;
      const effectiveBaseMeta = hydExplicit.hydrated && !hyd.hydrated ? hydExplicit.baseMeta : hyd.baseMeta;
      const effectiveHydrated = hyd.hydrated || hydExplicit.hydrated;
      const progressChanged = JSON.stringify(effectiveBaseDoc.progress) !== JSON.stringify(docToSave.progress);
      if (state.meta.repoRoot && explicitRoot) {
        let curReal = state.meta.repoRoot;
        let nextReal = explicitRoot;
        try { curReal = await realpath(state.meta.repoRoot); } catch {}
        try { nextReal = await realpath(explicitRoot); } catch {}
        if (curReal !== nextReal) {
          return { ok: false, blocked: true, reason: 'repo-root-mismatch' };
        }
      }
      const baseMeta = {
        ...effectiveBaseMeta,
        name: typeof opts.name === 'string' && opts.name.trim() ? opts.name.trim() : effectiveBaseMeta.name,
        ...(typeof explicitRoot === 'string' && explicitRoot.trim()
          ? { repoRoot: explicitRoot.trim() }
          : {}),
        expectedPassCount: nextExpected,
        progressUpdatedAt: progressChanged ? t : effectiveBaseMeta.progressUpdatedAt,
        aliases,
        updatedAt: t,
      };
      const sectionsToSync = [...new Set([
        ...sectionFromTargetPath(targetPath),
        ...(nextExpected !== expectedPassCount ? ['context'] : []),
      ])];
      const preRaw = await snapshotRawBundleState(p);
      const repoSync = await applyRepoSyncLocked({
        projectId: pid,
        meta: baseMeta,
        doc: docToSave,
        rules: effectiveBaseRules,
        explicitRepoRoot: explicitRoot,
        sections: sectionsToSync,
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (repoSync.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        return {
          ok: false,
          blocked: true,
          reason: repoSync.reason || 'conflict',
          conflictRelPaths: repoSync.conflictRelPaths || [],
          targetPath: repoSync.conflictRelPaths?.[0] || targetPath,
        };
      }
      const meta = repoSync.meta;
      let nextEdits = state.edits;
      let createdEdit = null;
      const bundle = { meta, doc: docToSave, ...(effectiveHydrated && effectiveBaseRules.length > 0 ? { rules: { version: DOCS_SCHEMA_VERSION, items: effectiveBaseRules } } : {}) };
      const entry = createEditEntry({
        targetFile: 'doc.json',
        targetPath,
        op: opts.op || 'update',
        before: readDocSegment(effectiveBaseDoc, targetPath),
        after: afterSeg,
        beforeExpectedPassCount: expectedPassCount,
        afterExpectedPassCount: nextExpected,
        sessionId: opts.sessionId || null,
        source: opts.source || 'agent',
        note: opts.note || '',
        summary: opts.summary || opts.note || '',
        sourceKind: opts.sourceKind || '',
        sourceRef: opts.sourceRef || '',
        quote: opts.quote || '',
        userMessageId: opts.userMessageId || null,
        delLines: opts.delLines || [],
        addLines: opts.addLines || [],
        repoRoot: repoSync.repoRoot || state.meta.repoRoot || null,
        repoFilePatches: repoSync.repoFilePatches,
        status: 'applied',
        expectedPassCount: opts.expectedPassCount ?? null,
        observedPassed: opts.observedPassed ?? null,
        ...(typeof opts.hasPassingEvidence === 'boolean' ? { hasPassingEvidence: opts.hasPassingEvidence } : {}),
        supersededEvent: opts.supersededEvent || null,
        at: t,
      });
      if (entry.baseHash !== entry.afterHash) {
        createdEdit = entry;
        nextEdits = [...state.edits, entry].slice(-DOCS_EDITS_LIMIT);
        bundle.edits = { version: DOCS_SCHEMA_VERSION, items: nextEdits };
      }
      await commitBundleWithRepoRollback(p, bundle, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, docToSave, effectiveBaseRules, { edits: nextEdits, handoffs: state.handoffs });
      return { ok: true, status: 'applied', meta, doc: docToSave, edits: nextEdits, edit: createdEdit, itemId: plan.itemId || null };
    });
  }

  async function recordPendingEdit(projectId, opts = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const targetPath = typeof opts.targetPath === 'string' && opts.targetPath.trim() ? opts.targetPath.trim() : 'doc';
      const beforeSeg = readDocSegment(state.doc, targetPath);
      const draft = normalizeManagedDoc(state.doc);
      const returned = typeof opts.updater === 'function'
        ? await opts.updater(draft, { meta: state.meta, edits: state.edits, now: t })
        : opts.afterDoc;
      const nextDoc = normalizeManagedDoc(returned || draft);
      const afterSeg = readDocSegment(nextDoc, targetPath);
      const entry = createEditEntry({
        targetFile: 'doc.json',
        targetPath,
        op: opts.op || 'update',
        before: beforeSeg,
        after: afterSeg,
        sessionId: opts.sessionId || null,
        source: opts.source || 'agent',
        note: opts.note || '',
        summary: opts.summary || opts.note || '',
        sourceKind: opts.sourceKind || '',
        sourceRef: opts.sourceRef || '',
        quote: opts.quote || '',
        userMessageId: opts.userMessageId || null,
        delLines: opts.delLines || [],
        addLines: opts.addLines || [],
        status: 'pending',
        expectedPassCount: opts.expectedPassCount ?? null,
        at: t,
      });
      const nextEdits = [...state.edits, entry].slice(-DOCS_EDITS_LIMIT);
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        edits: { version: DOCS_SCHEMA_VERSION, items: nextEdits },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules, { edits: nextEdits, handoffs: state.handoffs });
      return { meta, doc: state.doc, edit: entry, edits: nextEdits };
    });
  }

  async function approvePendingEdit(projectId, editId) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.edits.findIndex((e) => e && e.id === editId && e.status === 'pending');
      if (idx < 0) return { ok: false, reason: 'edit-not-found' };
      const targetEdit = state.edits[idx];
      const currentExpected = readExpectedPassCount(state.doc, state.meta);
      if (targetEdit.op === 'record:complete') {
        if (targetEdit.hasPassingEvidence !== true || !Number.isInteger(targetEdit.observedPassed)) {
          return {
            ok: false,
            reason: 'missing-passing-evidence',
            ...(currentExpected !== null ? { expectedPassCount: currentExpected } : {}),
          };
        }
      }
      if (targetEdit.targetPath === 'context' && Number.isInteger(targetEdit.expectedPassCount) && currentExpected !== null && targetEdit.expectedPassCount < currentExpected) {
        return {
          ok: false,
          reason: 'cannot-lower-expected-pass-count',
          expectedPassCount: currentExpected,
        };
      }
      const applied = applyApproveEdit(state.doc, targetEdit);
      if (!applied.ok) {
        if (applied.reason === 'conflict') {
          const nextEdits = state.edits.map((e, i) => (i === idx ? { ...e, status: 'conflict', conflictKind: 'approval' } : e));
          await writeAtomicJson(p.edits, { version: DOCS_SCHEMA_VERSION, items: nextEdits });
          indexEntry(pid, p.dirName, state.meta, state.doc, state.rules, { edits: nextEdits, handoffs: state.handoffs });
        }
        return applied;
      }
      const t = now();
      const rawNextDoc = normalizeManagedDoc(applied.doc);
      // P2-1 & P2-3: Synchronize unique target supersededAt / replacement timestamps to approval time `t`.
      if (targetEdit.op === 'supersede:decision' && targetEdit.supersededEvent?.decisionId) {
        const targetId = targetEdit.supersededEvent.decisionId;
        const matchingItems = rawNextDoc.decision.filter((item) => item && item.id === targetId);
        if (matchingItems.length > 1) {
          return { ok: false, reason: 'duplicate-target-id' };
        }
        const item = matchingItems[0];
        if (item && item.status === 'superseded') {
          item.supersededAt = t;
          item.updatedAt = t;
          if (item.supersededBy) {
            const rep = rawNextDoc.decision.find((r) => r.id === item.supersededBy);
            if (rep) {
              rep.createdAt = t;
              rep.updatedAt = t;
            }
          }
        }
      }
      const nextExpected = (Number.isInteger(targetEdit.expectedPassCount) && targetEdit.expectedPassCount >= 0)
        ? Math.max(currentExpected ?? -1, targetEdit.expectedPassCount)
        : currentExpected;
      const nextDoc = docWithExpectedPass(rawNextDoc, nextExpected !== null && nextExpected >= 0 ? nextExpected : null);
      const progressChanged = JSON.stringify(state.doc.progress) !== JSON.stringify(nextDoc.progress);
      const baseMeta = {
        ...state.meta,
        expectedPassCount: nextExpected !== null && nextExpected >= 0 ? nextExpected : null,
        progressUpdatedAt: progressChanged ? t : state.meta.progressUpdatedAt,
        updatedAt: t,
      };
      const sectionsToSync = [...new Set([
        ...sectionFromTargetPath(targetEdit.targetPath),
        ...(nextExpected !== currentExpected ? ['context'] : []),
      ])];
      const preRaw = await snapshotRawBundleState(p);
      const repoSync = await applyRepoSyncLocked({
        projectId: pid,
        meta: baseMeta,
        doc: nextDoc,
        rules: state.rules,
        sections: sectionsToSync,
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (repoSync.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        return {
          ok: false,
          reason: repoSync.reason || 'conflict',
          conflictRelPaths: repoSync.conflictRelPaths || [],
          targetPath: repoSync.conflictRelPaths?.[0] || targetEdit.targetPath,
        };
      }
      const meta = repoSync.meta;
      // P1-9: Recompute `after` and `afterHash` from final `nextDoc` after timestamp & baseline updates (preserving `before` / `baseHash`).
      const nextEdits = state.edits.map((e, i) => {
        if (i !== idx) return e;
        return refreshApprovedEdit(
          e,
          nextDoc,
          t,
          {
            ...(e.supersededEvent ? { supersededEvent: { ...e.supersededEvent, at: t } } : {}),
            ...(repoSync.repoRoot ? { repoRoot: repoSync.repoRoot } : {}),
            ...(repoSync.repoFilePatches.length > 0 ? { repoFilePatches: repoSync.repoFilePatches } : {}),
          },
        );
      });
      await commitBundleWithRepoRollback(p, {
        doc: nextDoc,
        edits: { version: DOCS_SCHEMA_VERSION, items: nextEdits },
        meta,
      }, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, nextDoc, state.rules, { edits: nextEdits, handoffs: state.handoffs });
      return { ok: true, doc: nextDoc, edit: nextEdits[idx], meta };
    });
  }

  async function rejectPendingEdit(projectId, editId) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.edits.findIndex((e) => e && e.id === editId && e.status === 'pending');
      if (idx < 0) return { ok: false, reason: 'edit-not-found' };
      const t = now();
      const nextEdits = state.edits.map((e, i) => (i === idx ? { ...e, status: 'rejected', rejectedAt: t } : e));
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        edits: { version: DOCS_SCHEMA_VERSION, items: nextEdits },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules, { edits: nextEdits, handoffs: state.handoffs });
      return { ok: true, edit: nextEdits[idx] };
    });
  }

  async function undoLastEdit(projectId, { editId } = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      let idx = -1;
      for (let i = state.edits.length - 1; i >= 0; i -= 1) {
        const e = state.edits[i];
        if (!e || e.undoneAt || e.status === 'undone' || e.status === 'pending' || e.status === 'rejected') continue;
        if (editId) {
          if (e.id !== editId) continue;
        } else if (e.status === 'conflict') {
          continue;
        }
        if (e.status !== 'applied' && e.status !== undefined && !(editId && e.status === 'conflict' && e.conflictKind === 'undo')) {
          if (editId) return { ok: false, reason: 'not-applied' };
          continue;
        }
        idx = i;
        break;
      }
      if (idx < 0) {
        return { ok: false, reason: 'nothing-to-undo' };
      }
      const targetEdit = state.edits[idx];
      const applied = applyUndoEdit(state.doc, targetEdit);
      if (!applied.ok) {
        if (applied.reason === 'conflict') {
          const nextEdits = state.edits.map((e, i) => (i === idx ? { ...e, status: 'conflict', conflictKind: 'undo' } : e));
          await writeAtomicJson(p.edits, { version: DOCS_SCHEMA_VERSION, items: nextEdits });
        }
        return applied;
      }

      const t = now();
      const preRaw = await snapshotRawBundleState(p);
      let nextFileHashes = { ...(state.meta.fileHashes || {}) };
      let undoRepoCtx = null;
      if (Array.isArray(targetEdit.repoFilePatches) && targetEdit.repoFilePatches.length > 0) {
        const repoRoot = resolveRepoRootForSync(pid, state.meta);
        if (!repoRoot) {
          const nextEdits = state.edits.map((e, i) => (i === idx ? { ...e, status: 'conflict', conflictKind: 'undo' } : e));
          await writeAtomicJson(p.edits, { version: DOCS_SCHEMA_VERSION, items: nextEdits });
          return { ok: false, reason: 'conflict', targetPath: targetEdit.repoFilePatches[0]?.relPath || 'docs' };
        }
        const repoUndo = await applyRepoFilePatchesUndo(repoRoot, targetEdit.repoFilePatches, {
          expectedRepoRoot: targetEdit.repoRoot || state.meta.repoRoot || null,
          onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
          onAfterCleanRollback: makePostCleanRollbackJournal(p),
        });
        if (!repoUndo.ok) {
          await removeStoragePath(root, p.tx).catch(() => {});
          if (repoUndo.reason === 'conflict') {
            const nextEdits = state.edits.map((e, i) => (i === idx ? { ...e, status: 'conflict', conflictKind: 'undo' } : e));
            await writeAtomicJson(p.edits, { version: DOCS_SCHEMA_VERSION, items: nextEdits });
          }
          return repoUndo;
        }
        undoRepoCtx = {
          repoRoot: targetEdit.repoRoot || state.meta.repoRoot || repoRoot,
          rollbackSnapshots: repoUndo.rollbackSnapshots || [],
        };
        for (const [rel, rec] of Object.entries(repoUndo.updatedHashes || {})) {
          if (rec === null) delete nextFileHashes[rel];
          else nextFileHashes[rel] = rec;
        }
      }
      const nextDoc = normalizeManagedDoc(applied.doc);
      const progressChanged = JSON.stringify(state.doc.progress) !== JSON.stringify(nextDoc.progress);
      const hasEpcDelta = ('beforeExpectedPassCount' in targetEdit || 'afterExpectedPassCount' in targetEdit)
        && (targetEdit.beforeExpectedPassCount ?? null) !== (targetEdit.afterExpectedPassCount ?? null);
      const nextExpected = readExpectedPassCount(nextDoc, hasEpcDelta ? null : state.meta);
      const nextEdits = state.edits.map((e, i) => {
        if (i !== idx) return e;
        const { conflictKind: _ck, ...rest } = e;
        return { ...rest, status: 'undone', undoneAt: t };
      });
      let externalEdits = state.meta.externalEdits || [];
      const undoRoot = resolveRepoRootForSync(pid, state.meta);
      if (undoRoot && state.meta.mode === 'docs') {
        externalEdits = (await detectExternalRepoEdits(undoRoot, nextFileHashes, state.meta.docsPaths)).map((ext) => ({
          ...ext,
          detectedAt: t,
        }));
      }
      const meta = {
        ...state.meta,
        fileHashes: nextFileHashes,
        externalEdits,
        expectedPassCount: nextExpected,
        progressUpdatedAt: progressChanged ? t : state.meta.progressUpdatedAt,
        updatedAt: t,
      };
      await commitBundleWithRepoRollback(p, {
        doc: nextDoc,
        edits: { version: DOCS_SCHEMA_VERSION, items: nextEdits },
        meta,
      }, preRaw, undoRepoCtx);
      indexEntry(pid, p.dirName, meta, nextDoc, state.rules, { edits: nextEdits, handoffs: state.handoffs });
      return { ok: true, doc: nextDoc, undoneEdit: nextEdits[idx] };
    });
  }

  async function appendCapped(projectId, fileKey, limit, item, normalizeFn) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const list = [...state[fileKey]];
      const normalized = normalizeFn ? normalizeFn(item, t) : item;
      if (!normalized) return list;
      list.push(normalized);
      const bounded = list.length > limit ? list.slice(-limit) : list;
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        [fileKey]: { version: DOCS_SCHEMA_VERSION, items: bounded },
        meta,
      });
      const rules = fileKey === 'rules' ? bounded : state.rules;
      indexEntry(pid, p.dirName, meta, state.doc, rules, {
        edits: fileKey === 'edits' ? bounded : state.edits,
        handoffs: fileKey === 'handoffs' ? bounded : state.handoffs,
      });
      return bounded;
    });
  }

  async function appendHandoff(projectId, handoff) {
    return appendCapped(projectId, 'handoffs', DOCS_HANDOFFS_LIMIT, handoff, (h, t) => (
      h && typeof h === 'object' ? { ...h, at: typeof h.at === 'number' ? h.at : t } : null
    ));
  }

  async function addRule(projectId, rule) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const norm = normalizeRule(rule);
      if (!norm) return state.rules;
      const item = { ...norm, createdAt: norm.createdAt || t, updatedAt: t };
      const existingIdx = state.rules.findIndex((r) => r && r.id === item.id);
      let nextRules;
      if (existingIdx >= 0) {
        nextRules = state.rules.map((r, i) => (i === existingIdx ? { ...r, ...item, createdAt: r.createdAt || item.createdAt, updatedAt: t } : r));
      } else {
        nextRules = [...state.rules, item].slice(-DOCS_RULES_LIMIT);
      }
      const deduped = dedupeRulesById(nextRules);
      const preRaw = await snapshotRawBundleState(p);
      const repoSync = await applyRepoSyncLocked({
        projectId: pid,
        meta: { ...state.meta, updatedAt: t },
        doc: state.doc,
        rules: deduped,
        sections: ['rules'],
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (repoSync.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        throw createStoreError('slate/conflict', `External edit conflict on ${repoSync.conflictRelPaths?.join(', ') || 'RULES.md'}`);
      }
      const meta = repoSync.meta;
      await commitBundleWithRepoRollback(p, {
        rules: { version: DOCS_SCHEMA_VERSION, items: deduped },
        meta,
      }, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, state.doc, deduped);
      return deduped;
    });
  }

  async function appendInjection(projectId, injection) {
    return appendCapped(projectId, 'injections', DOCS_INJECTIONS_LIMIT, injection, (inj, t) => (
      inj && typeof inj === 'object' ? { ...inj, at: typeof inj.at === 'number' ? inj.at : t } : null
    ));
  }

  async function setAutonomy(projectId, autonomy) {
    if (autonomy !== null && autonomy !== 'auto' && autonomy !== 'default' && autonomy !== 'confirm') {
      throw new Error('invalid autonomy');
    }
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const meta = { ...state.meta, autonomy, updatedAt: t };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return meta;
    });
  }

  function getAutonomy(projectId, fallback = 'default') {
    const pid = resolveId(projectId) || projectId;
    const entry = pid ? cache.get(pid) : null;
    return entry?.meta?.autonomy || fallback;
  }

  function getExpectedPassCount(projectId) {
    const pid = resolveId(projectId) || projectId;
    const entry = pid ? cache.get(pid) : null;
    return readExpectedPassCount(entry?.doc, entry?.meta);
  }

  async function toggleRule(projectId, ruleId, active) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.rules.findIndex((r) => r && r.id === ruleId);
      if (idx < 0) return { ok: false, reason: 'rule-not-found' };
      const t = now();
      const nextRules = dedupeRulesById(
        state.rules.map((r) => (r && r.id === ruleId ? { ...r, active: Boolean(active), updatedAt: t } : r)),
      );
      const preRaw = await snapshotRawBundleState(p);
      const repoSync = await applyRepoSyncLocked({
        projectId: pid,
        meta: { ...state.meta, updatedAt: t },
        doc: state.doc,
        rules: nextRules,
        sections: ['rules'],
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (repoSync.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        return { ok: false, reason: repoSync.reason || 'conflict', conflictRelPaths: repoSync.conflictRelPaths || [] };
      }
      const meta = repoSync.meta;
      await commitBundleWithRepoRollback(p, {
        rules: { version: DOCS_SCHEMA_VERSION, items: nextRules },
        meta,
      }, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, state.doc, nextRules);
      const updated = nextRules.find((r) => r && r.id === ruleId) || nextRules[idx];
      return { ok: true, rule: updated, rules: nextRules };
    });
  }

  async function deleteRule(projectId, ruleId) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.rules.findIndex((r) => r && r.id === ruleId);
      if (idx < 0) return { ok: false, reason: 'rule-not-found' };
      const t = now();
      const deletedRule = state.rules[idx];
      const nextRules = dedupeRulesById(state.rules.filter((r) => r && r.id !== ruleId));
      const nextPromoted = state.meta.promotedMem0Rules && typeof state.meta.promotedMem0Rules === 'object'
        ? { ...state.meta.promotedMem0Rules }
        : undefined;
      if (nextPromoted && Object.prototype.hasOwnProperty.call(nextPromoted, ruleId)) {
        delete nextPromoted[ruleId];
      }
      const nextMeta = {
        ...state.meta,
        ...(nextPromoted ? { promotedMem0Rules: nextPromoted } : {}),
        updatedAt: t,
      };
      const preRaw = await snapshotRawBundleState(p);
      const repoSync = await applyRepoSyncLocked({
        projectId: pid,
        meta: nextMeta,
        doc: state.doc,
        rules: nextRules,
        sections: ['rules'],
        removePlainRuleTexts: deletedRule?.source === 'repo-file' && deletedRule?.text ? [deletedRule.text] : [],
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (repoSync.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        return { ok: false, reason: repoSync.reason || 'conflict', conflictRelPaths: repoSync.conflictRelPaths || [] };
      }
      const meta = repoSync.meta;
      await commitBundleWithRepoRollback(p, {
        rules: { version: DOCS_SCHEMA_VERSION, items: nextRules },
        meta,
      }, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, state.doc, nextRules);
      return { ok: true, deletedRule, rules: nextRules };
    });
  }

  async function muteInjection(projectId, injectionId, muted = true) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.injections.findIndex((inj) => inj && inj.id === injectionId);
      if (idx < 0) return { ok: false, reason: 'injection-not-found' };
      const t = now();
      const targetInj = state.injections[idx];
      const nextInjections = state.injections.map((inj, i) => (i === idx ? { ...inj, muted: Boolean(muted), updatedAt: t } : inj));
      // P2-15: Persistent suppression policy in meta.mutedRules only tracks reminder entries, never handoffs.
      const isHandoffEntry = targetInj.kind === 'handoff';
      const existingMuted = Array.isArray(state.meta.mutedRules) ? state.meta.mutedRules : [];
      let mKey = '';
      let nextMutedRules = existingMuted;
      if (!isHandoffEntry) {
        mKey = canonicalMuteKey({
          ruleId: targetInj.ruleId,
          reason: targetInj.reason,
          summary: targetInj.summary || targetInj.body,
          kind: targetInj.kind,
        });
        nextMutedRules = muted
          ? [
              ...existingMuted.filter((m) => m && m.key !== mKey),
              normalizeMutedRuleEntry({
                key: mKey,
                ruleId: targetInj.ruleId,
                reason: targetInj.reason,
                sourceInjectionId: targetInj.id,
                kind: targetInj.kind,
                summary: targetInj.summary || targetInj.body || '',
                at: t,
              }),
            ].filter(Boolean).slice(-100)
          : existingMuted.filter((m) => m && m.key !== mKey && m.sourceInjectionId !== targetInj.id);
      }
      const meta = { ...state.meta, mutedRules: nextMutedRules, updatedAt: t };
      await writeCommittedBundle(p, {
        injections: { version: DOCS_SCHEMA_VERSION, items: nextInjections },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, injection: nextInjections[idx], ...(mKey ? { muteKey: mKey } : {}), mutedRules: nextMutedRules };
    });
  }

  function isNoticeSuppressed(projectId, criteria = {}) {
    const pid = resolveId(projectId) || projectId;
    const entry = pid ? cache.get(pid) : null;
    const list = entry?.meta?.mutedRules;
    if (!Array.isArray(list) || list.length === 0) return false;
    const keys = candidateMuteKeys(criteria);
    if (keys.length === 0) return false;
    return list.some((m) => m && keys.includes(m.key));
  }

  async function setRuleMutePolicy(projectId, { key = '', ruleId = '', reason = '', summary = '', kind = 'reminder', muted = true } = {}) {
    if (kind === 'handoff') {
      return { ok: false, reason: 'cannot-mute-handoff' };
    }
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const mKey = canonicalMuteKey({ key, ruleId, reason, summary, kind });
      const existing = Array.isArray(state.meta.mutedRules) ? state.meta.mutedRules : [];
      const nextMutedRules = muted
        ? [
            ...existing.filter((m) => m && m.key !== mKey),
            normalizeMutedRuleEntry({ key: mKey, ruleId, reason, kind, summary, at: t }),
          ].filter(Boolean).slice(-100)
        : existing.filter((m) => m && m.key !== mKey);
      const nextInjections = state.injections.map((inj) => {
        if (!inj) return inj;
        const injKey = canonicalMuteKey({
          ruleId: inj.ruleId,
          reason: inj.reason,
          summary: inj.summary || inj.body,
          kind: inj.kind,
        });
        return injKey === mKey ? { ...inj, muted: Boolean(muted), updatedAt: t } : inj;
      });
      const meta = { ...state.meta, mutedRules: nextMutedRules, updatedAt: t };
      await writeCommittedBundle(p, {
        injections: { version: DOCS_SCHEMA_VERSION, items: nextInjections },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, key: mKey, muted: Boolean(muted), mutedRules: nextMutedRules };
    });
  }

  async function attachArchiveRef(projectId, { foldId, sessionId = '', topic = '', archiveRef, auto = true, createdAt = '' } = {}) {
    if (typeof archiveRef !== 'string' || !archiveRef.startsWith('strata://archive/')) {
      return { ok: false, reason: 'invalid-ref' };
    }
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const cleanSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
      const cleanFoldId = typeof foldId === 'string' && foldId.trim() ? foldId.trim().slice(0, 80) : `fold_${t}`;
      const cleanTopic = typeof topic === 'string' && topic.trim() ? topic.trim().slice(0, 120) : 'Conversation archive';
      const alreadyInProgress = state.doc.progress.some((item) => item && (
        item.archiveRef === archiveRef
        || (cleanFoldId && item.foldId === cleanFoldId && (item.sessionId || '') === cleanSessionId)
      ));
      const alreadyInHandoffs = state.handoffs.some((h) => h && (
        h.archiveRef === archiveRef
        || (cleanFoldId && h.foldId === cleanFoldId && (h.sessionId || '') === cleanSessionId)
      ));
      if (alreadyInProgress || alreadyInHandoffs) {
        return { ok: true, deduped: true, archiveRef };
      }

      let handoffsUpdated = false;
      const nextHandoffs = state.handoffs.map((h) => ({ ...h }));
      for (let i = nextHandoffs.length - 1; i >= 0; i -= 1) {
        const h = nextHandoffs[i];
        if (!h || h.archiveRef) continue;
        if ((cleanSessionId && h.sessionId === cleanSessionId) || (!cleanSessionId && i === nextHandoffs.length - 1)) {
          nextHandoffs[i] = { ...h, archiveRef, foldId: cleanFoldId, archiveTopic: cleanTopic };
          handoffsUpdated = true;
          break;
        }
      }

      const progressItemId = `prog_arc_${createHash('sha256').update(`${cleanSessionId}:${cleanFoldId}:${archiveRef}`).digest('hex').slice(0, 10)}`;
      const progressItem = normalizeDocItem({
        id: progressItemId,
        text: cleanTopic,
        source: auto ? 'strata-auto-fold' : 'strata-fold',
        status: 'active',
        sessionId: cleanSessionId || undefined,
        archiveRef,
        foldId: cleanFoldId,
        createdAt: t,
        updatedAt: t,
      });
      // P1-1: Only quota-cap Strata fold progress links; never drop manual or slate_record progress items.
      const isStrataFoldItem = (it) => Boolean(it && (it.source === 'strata-auto-fold' || it.source === 'strata-fold'));
      const nonFoldProgress = state.doc.progress.filter((it) => !isStrataFoldItem(it));
      const foldProgress = state.doc.progress.filter((it) => isStrataFoldItem(it));
      const cappedFoldProgress = progressItem ? [...foldProgress, progressItem].slice(-40) : foldProgress;
      const nextDoc = {
        ...state.doc,
        progress: [...nonFoldProgress, ...cappedFoldProgress],
      };
      const prevStats = normalizeTrioStats(state.meta.trioStats);
      const nextStats = { ...prevStats, archiveLinksCount: prevStats.archiveLinksCount + 1 };
      let meta = {
        ...state.meta,
        trioStats: nextStats,
        updatedAt: t,
      };
      const bundle = { doc: nextDoc, meta };
      if (handoffsUpdated) {
        bundle.handoffs = { version: DOCS_SCHEMA_VERSION, items: nextHandoffs };
      }

      const inDocsMode = state.meta.mode === 'docs' || Boolean(docsPresence.get(pid)?.hasDocsSlate);
      if (inDocsMode) {
        const preRaw = await snapshotRawBundleState(p);
        const repoSync = await applyRepoSyncLocked({
          projectId: pid,
          meta,
          doc: nextDoc,
          rules: state.rules,
          sections: ['progress'],
          nowMs: t,
          onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
          onAfterCleanRollback: makePostCleanRollbackJournal(p),
        });
        if (repoSync.ok === false) {
          await removeStoragePath(root, p.tx).catch(() => {});
          return {
            ok: false,
            reason: repoSync.reason || 'conflict',
            ...(Array.isArray(repoSync.conflictRelPaths) ? { conflictRelPaths: repoSync.conflictRelPaths } : {}),
            repoSynced: false,
          };
        }
        if (repoSync.synced) {
          meta = { ...repoSync.meta, trioStats: nextStats, updatedAt: t };
          bundle.meta = meta;
          await commitBundleWithRepoRollback(p, bundle, preRaw, repoSync);
          indexEntry(pid, p.dirName, meta, nextDoc, state.rules, { handoffs: nextHandoffs });
          return { ok: true, deduped: false, archiveRef, item: progressItem, trioStats: meta.trioStats, repoSynced: true };
        }
        await removeStoragePath(root, p.tx).catch(() => {});
      }

      await writeCommittedBundle(p, bundle);
      indexEntry(pid, p.dirName, meta, nextDoc, state.rules, { handoffs: nextHandoffs });
      return { ok: true, deduped: false, archiveRef, item: progressItem, trioStats: meta.trioStats, repoSynced: false };
    });
  }

  async function recordTrioStat(projectId, field, delta = 1) {
    if (!['archiveLinksCount', 'supersededSyncedCount', 'promotedRulesCount'].includes(field)) {
      return { ok: false, reason: 'invalid-field' };
    }
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const prev = normalizeTrioStats(state.meta.trioStats);
      const next = { ...prev, [field]: Math.max(0, prev[field] + (Number.isInteger(delta) ? delta : 1)) };
      const meta = { ...state.meta, trioStats: next, updatedAt: t };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, trioStats: next };
    });
  }

  async function markRulePromotedToMem0(projectId, ruleId, mem0Res = {}, sourceProjects = [], textDigest = '') {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const prevMap = normalizePromotedMem0Rules(state.meta.promotedMem0Rules);
      const prevRec = prevMap[ruleId];
      const ev = typeof mem0Res.event === 'string' ? mem0Res.event : 'ADD';
      const isQueued = ev === 'QUEUED';
      const alreadySyncedCounted = Boolean(prevRec && prevRec.promoteStatus !== 'queued');
      const nextMap = {
        ...prevMap,
        [ruleId]: {
          event: ev,
          promoteStatus: isQueued ? 'queued' : 'synced',
          ...(textDigest ? { textDigest } : (prevRec?.textDigest ? { textDigest: prevRec.textDigest } : {})),
          ...(typeof mem0Res.id === 'string' && mem0Res.id ? { mem0Id: mem0Res.id } : {}),
          ...(typeof mem0Res.eventId === 'string' && mem0Res.eventId ? { eventId: mem0Res.eventId } : {}),
          sourceProjects: Array.isArray(sourceProjects) && sourceProjects.length > 0 ? sourceProjects : [pid],
          at: t,
        },
      };
      const prevStats = normalizeTrioStats(state.meta.trioStats);
      const nextStats = isQueued || alreadySyncedCounted
        ? prevStats
        : { ...prevStats, promotedRulesCount: prevStats.promotedRulesCount + 1 };
      const meta = {
        ...state.meta,
        promotedMem0Rules: nextMap,
        trioStats: nextStats,
        updatedAt: t,
      };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, promotedMem0Rules: nextMap, trioStats: nextStats };
    });
  }

  /** 0.3.3: remember the Mem0 copy of a decision (`recordedMem0Decisions[decisionId] = { id, event, at }`). */
  async function markDecisionRecordedToMem0(projectId, decisionId, mem0Res = {}) {
    const did = typeof decisionId === 'string' ? decisionId.trim() : '';
    const ev = mem0Res?.event;
    if (!did || (ev !== 'ADD' && ev !== 'DEDUP' && ev !== 'QUEUED')) return { ok: false, reason: 'invalid' };
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const prevMap = normalizeRecordedMem0Decisions(state.meta.recordedMem0Decisions);
      const { [did]: _prev, ...rest } = prevMap;
      const nextMap = normalizeRecordedMem0Decisions({
        ...rest,
        [did]: {
          event: ev,
          ...(typeof mem0Res.id === 'string' && mem0Res.id ? { id: mem0Res.id } : {}),
          ...(typeof mem0Res.eventId === 'string' && mem0Res.eventId ? { eventId: mem0Res.eventId } : {}),
          at: t,
        },
      });
      const meta = { ...state.meta, recordedMem0Decisions: nextMap, updatedAt: t };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, recordedMem0Decisions: nextMap };
    });
  }

  function findSessionProject(sessionId, archiveRef = '', excludeProjectId = '') {
    const cleanSid = typeof sessionId === 'string' ? sessionId.trim() : '';
    const cleanRef = typeof archiveRef === 'string' ? archiveRef.trim() : '';
    if (!cleanSid && !cleanRef) return '';
    for (const [pid, entry] of cache.entries()) {
      if (excludeProjectId && pid === excludeProjectId) continue;
      if ((entry?.handoffs || []).some((h) => h && ((cleanSid && h.sessionId === cleanSid) || (cleanRef && h.archiveRef === cleanRef)))) {
        return pid;
      }
      if ((entry?.doc?.progress || []).some((it) => it && ((cleanSid && it.sessionId === cleanSid) || (cleanRef && it.archiveRef === cleanRef)))) {
        return pid;
      }
      if ((entry?.edits || []).some((e) => e && cleanSid && e.sessionId === cleanSid)) {
        return pid;
      }
      if ((entry?.injections || []).some((inj) => inj && cleanSid && inj.sessionId === cleanSid)) {
        return pid;
      }
    }
    return '';
  }

  function findRecurringRules(targetProjectId = null) {
    const groups = new Map();
    for (const [pid, entry] of cache.entries()) {
      const rules = Array.isArray(entry?.rules) ? entry.rules : [];
      const projLabel = pid.length > 6 ? `Project ${pid.slice(-6)}` : 'Project';
      const promotedMap = entry?.meta?.promotedMem0Rules || {};
      const seenInProject = new Set();
      for (const r of rules) {
        if (!r || r.active === false || typeof r.text !== 'string') continue;
        const normKey = r.text.replace(/\s+/g, ' ').trim().toLowerCase();
        if (!normKey || seenInProject.has(normKey)) continue;
        seenInProject.add(normKey);
        let group = groups.get(normKey);
        if (!group) {
          group = {
            normKey,
            ruleId: r.id,
            text: r.text.trim(),
            sourceProjects: [],
            promoted: null,
          };
          groups.set(normKey, group);
        }
        group.sourceProjects.push({
          projectId: pid,
          name: projLabel,
          ruleId: r.id,
        });
        if (promotedMap[r.id] && (!targetProjectId || pid === targetProjectId)) {
          group.promoted = promotedMap[r.id];
        }
      }
    }
    const recurring = [];
    for (const group of groups.values()) {
      if (group.sourceProjects.length < 2) continue;
      if (targetProjectId && !group.sourceProjects.some((p) => p.projectId === targetProjectId)) continue;
      recurring.push(group);
    }
    recurring.sort((a, b) => b.sourceProjects.length - a.sourceProjects.length || a.text.localeCompare(b.text));
    return recurring;
  }

  async function promoteInjectionToRule(projectId, injectionId, explicitText = '') {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.injections.findIndex((inj) => inj && inj.id === injectionId);
      if (idx < 0) return { ok: false, reason: 'injection-not-found' };
      const inj = state.injections[idx];
      const text = (typeof explicitText === 'string' && explicitText.trim() ? explicitText.trim() : String(inj.body || inj.summary || inj.reason || '')).trim();
      if (!text) return { ok: false, reason: 'empty-rule-text' };
      const t = now();
      const baseRule = normalizeRule({ text, active: true, createdAt: t, updatedAt: t, source: 'promoted', sourceInjectionId: inj.id });
      const existingIdx = state.rules.findIndex((r) => r && r.id === baseRule.id);
      let nextRules;
      if (existingIdx >= 0) {
        nextRules = state.rules.map((r, i) => (
          i === existingIdx
            ? { ...r, active: true, updatedAt: t, source: r.source || 'promoted', sourceInjectionId: r.sourceInjectionId || inj.id }
            : r
        ));
      } else {
        nextRules = [...state.rules, baseRule].slice(-DOCS_RULES_LIMIT);
      }
      nextRules = dedupeRulesById(nextRules);
      const rule = nextRules.find((r) => r.id === baseRule.id) || baseRule;
      const nextInjections = state.injections.map((item, i) => (i === idx ? { ...item, promotedRuleId: rule.id } : item));
      const preRaw = await snapshotRawBundleState(p);
      const repoSync = await applyRepoSyncLocked({
        projectId: pid,
        meta: { ...state.meta, updatedAt: t },
        doc: state.doc,
        rules: nextRules,
        sections: ['rules'],
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (repoSync.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        return { ok: false, reason: repoSync.reason || 'conflict', conflictRelPaths: repoSync.conflictRelPaths || [] };
      }
      const meta = repoSync.meta;
      await commitBundleWithRepoRollback(p, {
        rules: { version: DOCS_SCHEMA_VERSION, items: nextRules },
        injections: { version: DOCS_SCHEMA_VERSION, items: nextInjections },
        meta,
      }, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, state.doc, nextRules);
      return { ok: true, rule, injection: nextInjections[idx] };
    });
  }

  async function syncBackfillHandoff(projectId, handoffId) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = handoffId
        ? state.handoffs.findIndex((h) => h && h.id === handoffId)
        : state.handoffs.findLastIndex((h) => h && h.backfilled && !h.synced && !h.relayPrepared);
      if (idx < 0) return { ok: false, reason: 'handoff-not-found' };
      const h = state.handoffs[idx];
      const t = now();
      const backfillItems = (Array.isArray(h.items) ? h.items : []).filter((it) => it && it.isBackfill && typeof it.text === 'string' && it.text.trim());
      let nextDoc = state.doc;
      let nextEdits = state.edits;
      let progressUpdated = false;
      const bundle = {};
      let repoSync = { meta: { ...state.meta, updatedAt: t }, repoFilePatches: [], rollbackSnapshots: [] };
      const preRaw = await snapshotRawBundleState(p);
      if (backfillItems.length > 0 && !h.synced) {
        const beforeSeg = readDocSegment(state.doc, 'progress');
        const nextProgress = [...state.doc.progress];
        const addedLines = [];
        for (const it of backfillItems) {
          const itemId = `pr_${createHash('sha256').update(`${h.id}:${it.text}`).digest('hex').slice(0, 10)}`;
          if (!nextProgress.some((pItem) => pItem.id === itemId)) {
            nextProgress.push({
              id: itemId,
              text: it.text.trim(),
              source: it.sourceTag || 'backfill',
              status: 'active',
              createdAt: t,
              updatedAt: t,
            });
            addedLines.push(it.text.trim());
          }
        }
        nextDoc = docWithExpectedPass({ ...state.doc, progress: nextProgress }, readExpectedPassCount(state.doc, state.meta));
        const afterSeg = readDocSegment(nextDoc, 'progress');
        repoSync = await applyRepoSyncLocked({
          projectId: pid,
          meta: { ...state.meta, updatedAt: t },
          doc: nextDoc,
          rules: state.rules,
          sections: ['progress'],
          nowMs: t,
          onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
          onAfterCleanRollback: makePostCleanRollbackJournal(p),
        });
        if (repoSync.ok === false) {
          await removeStoragePath(root, p.tx).catch(() => {});
          return {
            ok: false,
            reason: repoSync.reason || 'conflict',
            conflictRelPaths: repoSync.conflictRelPaths || [],
          };
        }
        const entry = createEditEntry({
          targetFile: 'doc.json',
          targetPath: 'progress',
          op: 'sync-backfill',
          before: beforeSeg,
          after: afterSeg,
          sessionId: h.sessionId || null,
          source: 'backfill',
          sourceKind: 'evidence',
          sourceRef: h.id,
          summary: `Synced backfill from handoff ${h.id}`,
          addLines: addedLines,
          repoRoot: repoSync.repoRoot || state.meta.repoRoot || null,
          repoFilePatches: repoSync.repoFilePatches,
          at: t,
        });
        if (entry.baseHash !== entry.afterHash) {
          progressUpdated = true;
          nextEdits = [...state.edits, entry].slice(-DOCS_EDITS_LIMIT);
          bundle.edits = { version: DOCS_SCHEMA_VERSION, items: nextEdits };
        }
        bundle.doc = nextDoc;
      }
      const nextHandoffs = state.handoffs.map((item, i) => (i === idx ? { ...item, synced: true, syncedAt: t } : item));
      const meta = {
        ...repoSync.meta,
        progressUpdatedAt: progressUpdated ? t : state.meta.progressUpdatedAt,
        updatedAt: t,
      };
      bundle.handoffs = { version: DOCS_SCHEMA_VERSION, items: nextHandoffs };
      bundle.meta = meta;
      await commitBundleWithRepoRollback(p, bundle, preRaw, repoSync);
      indexEntry(pid, p.dirName, meta, nextDoc, state.rules, { edits: nextEdits, handoffs: nextHandoffs });
      return { ok: true, handoff: nextHandoffs[idx], doc: nextDoc };
    });
  }

  async function recordConflictDismissal(projectId, file, action, details = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const sessionIds = Array.isArray(details.sessionIds)
        ? [...new Set(details.sessionIds.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim()))].sort()
        : [];
      const latestConflictAt = typeof details.latestConflictAt === 'number' && Number.isFinite(details.latestConflictAt)
        ? details.latestConflictAt
        : t;
      const filtered = (state.meta.conflictDismissals || []).filter((d) => {
        if (!d) return false;
        if (details.conflictId && d.conflictId) return d.conflictId !== details.conflictId;
        return d.file !== file;
      });
      filtered.push({
        ...(details.conflictId ? { conflictId: String(details.conflictId) } : {}),
        file: String(file || ''),
        action: String(action || 'ack'),
        at: t,
        sessionIds,
        latestConflictAt,
      });
      const meta = { ...state.meta, conflictDismissals: filtered.slice(-50), updatedAt: t };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return meta;
    });
  }

  function mergeDocItems(targetItems, sourceItems) {
    const merged = [...targetItems];
    const seenIds = new Set(merged.map((i) => i.id));
    for (const item of sourceItems) {
      if (!seenIds.has(item.id)) {
        merged.push(item);
        seenIds.add(item.id);
      }
    }
    return merged;
  }

  /**
   * Migrate old `v3/docs/<oldProjectId>/` directories into `<newProjectId>` when
   * Mem0 assigns a canonical projectId or merges two projects (`aliases`).
   */
  async function migrateByAliases(newProjectId, aliases = []) {
    const targetId = typeof newProjectId === 'string' ? newProjectId.trim() : '';
    if (!targetId) return { migrated: [] };
    const candidateAliases = normalizeAliases(aliases, targetId);
    if (candidateAliases.length === 0) return { migrated: [] };

    const migrated = [];
    for (const oldId of candidateAliases) {
      const oldDirName = cache.get(oldId)?.dirName || safeProjectDirName(oldId);
      const newDirName = cache.get(targetId)?.dirName || safeProjectDirName(targetId);
      if (oldDirName === newDirName) continue;
      const oldPaths = pathsForDirName(oldDirName);
      if (!existsSync(oldPaths.dir)) continue;

      await withProjectLock(targetId, async (pid, newPaths) => {
        if (!existsSync(oldPaths.dir)) return;
        const releaseOld = await acquireFileLock(oldPaths.lock);
        let verified = false;
        try {
          const oldState = await readStateLocked(oldId, oldPaths);
          const curState = await readStateLocked(pid, newPaths);
          const t = now();
          const oldExpected = readExpectedPassCount(oldState.doc, oldState.meta);
          const curExpected = readExpectedPassCount(curState.doc, curState.meta);
          const mergedExpected = (oldExpected !== null || curExpected !== null)
            ? Math.max(oldExpected ?? -1, curExpected ?? -1)
            : null;
          const mergedContextMeta = {};
          const mergedTerms = [
            ...(oldState.doc.contextMeta?.terms || []),
            ...(curState.doc.contextMeta?.terms || []),
          ].filter(Boolean);
          if (mergedTerms.length > 0) mergedContextMeta.terms = [...new Set(mergedTerms)];
          const mergedVerifyCmd = curState.doc.contextMeta?.verifyCmd || oldState.doc.contextMeta?.verifyCmd;
          if (mergedVerifyCmd) mergedContextMeta.verifyCmd = mergedVerifyCmd;
          const mergedNotes = curState.doc.contextMeta?.notes || oldState.doc.contextMeta?.notes;
          if (mergedNotes) mergedContextMeta.notes = mergedNotes;
          if (mergedExpected !== null && mergedExpected >= 0) mergedContextMeta.expectedPassCount = mergedExpected;

          const mergedDoc = normalizeManagedDoc({
            version: DOCS_SCHEMA_VERSION,
            spec: mergeDocItems(curState.doc.spec, oldState.doc.spec),
            context: mergeDocItems(curState.doc.context, oldState.doc.context),
            decision: mergeDocItems(curState.doc.decision, oldState.doc.decision),
            progress: mergeDocItems(curState.doc.progress, oldState.doc.progress),
            ...(Object.keys(mergedContextMeta).length > 0 ? { contextMeta: mergedContextMeta } : {}),
          });
          const mergedEdits = mergeDocItems(oldState.edits, curState.edits)
            .sort((a, b) => (a.at || 0) - (b.at || 0))
            .slice(-DOCS_EDITS_LIMIT);
          const mergedHandoffs = mergeDocItems(oldState.handoffs, curState.handoffs).slice(-DOCS_HANDOFFS_LIMIT);
          const mergedRules = dedupeRulesById(mergeDocItems(curState.rules, oldState.rules)).slice(-DOCS_RULES_LIMIT);
          const mergedInjections = mergeDocItems(oldState.injections, curState.injections).slice(-DOCS_INJECTIONS_LIMIT);
          const mergedAliases = normalizeAliases(
            [...curState.meta.aliases, ...oldState.meta.aliases, oldId, ...candidateAliases],
            pid,
          );
          const mergedAutonomy = (curState.meta.autonomy === 'confirm' || oldState.meta.autonomy === 'confirm')
            ? 'confirm'
            : (curState.meta.autonomy || oldState.meta.autonomy || null);
          const mergedProgressUpdatedAt = (curState.meta.progressUpdatedAt !== null || oldState.meta.progressUpdatedAt !== null)
            ? Math.max(curState.meta.progressUpdatedAt || 0, oldState.meta.progressUpdatedAt || 0) || null
            : null;
          const dismissalByFile = new Map();
          for (const d of [...(oldState.meta.conflictDismissals || []), ...(curState.meta.conflictDismissals || [])]) {
            if (!d || !d.file) continue;
            const prev = dismissalByFile.get(d.file);
            if (!prev || (d.at || 0) >= (prev.at || 0)) dismissalByFile.set(d.file, d);
          }
          const mergedMeta = {
            ...curState.meta,
            projectId: pid,
            name: curState.meta.name || oldState.meta.name,
            mode: (curState.meta.mode === 'docs' || oldState.meta.mode === 'docs') ? 'docs' : 'managed',
            docsPath: curState.meta.docsPath || oldState.meta.docsPath,
            autonomy: mergedAutonomy,
            expectedPassCount: mergedExpected !== null && mergedExpected >= 0 ? mergedExpected : null,
            progressUpdatedAt: mergedProgressUpdatedAt,
            conflictDismissals: [...dismissalByFile.values()].slice(-50),
            aliases: mergedAliases,
            createdAt: Math.min(curState.meta.createdAt, oldState.meta.createdAt),
            updatedAt: t,
          };
          await writeCommittedBundle(newPaths, {
            meta: mergedMeta,
            doc: mergedDoc,
            ...(mergedEdits.length ? { edits: { version: DOCS_SCHEMA_VERSION, items: mergedEdits } } : {}),
            ...(mergedHandoffs.length ? { handoffs: { version: DOCS_SCHEMA_VERSION, items: mergedHandoffs } } : {}),
            ...(mergedRules.length ? { rules: { version: DOCS_SCHEMA_VERSION, items: mergedRules } } : {}),
            ...(mergedInjections.length ? { injections: { version: DOCS_SCHEMA_VERSION, items: mergedInjections } } : {}),
          });

          const checkMeta = await readJsonOrNull(newPaths.meta);
          const checkDocRaw = await readJsonOrNull(newPaths.doc);
          const checkDoc = normalizeManagedDoc(checkDocRaw);
          const checkEdits = normalizeListDoc(await readJsonOrNull(newPaths.edits), null, DOCS_EDITS_LIMIT);
          const checkExpected = readExpectedPassCount(checkDoc, checkMeta);
          verified = Boolean(
            checkMeta && checkMeta.projectId === pid
            && checkMeta.autonomy === mergedMeta.autonomy
            && checkExpected === mergedMeta.expectedPassCount
            && checkDocRaw
            && (checkDoc.spec?.length || 0) >= mergedDoc.spec.length
            && (checkDoc.context?.length || 0) >= mergedDoc.context.length
            && (checkDoc.decision?.length || 0) >= mergedDoc.decision.length
            && (checkDoc.progress?.length || 0) >= mergedDoc.progress.length
            && checkEdits.length >= mergedEdits.length,
          );
          if (verified) {
            await writeAtomicJson(oldPaths.migrated, { version: DOCS_SCHEMA_VERSION, migratedTo: pid, at: t });
            for (const fKey of ['meta', 'doc', 'edits', 'handoffs', 'rules', 'injections', 'tx']) {
              await removeStoragePath(root, oldPaths[fKey]).catch(() => {});
            }
            cache.delete(oldId);
            attentionCache.delete(oldId);
            indexEntry(pid, newPaths.dirName, mergedMeta, mergedDoc, mergedRules, { edits: mergedEdits, handoffs: mergedHandoffs });
            migrated.push(oldId);
          }
        } finally {
          await releaseOld();
        }
        if (verified) {
          // Non-recursive rmdir removes the empty retired dir without risking recursive deletion if re-created.
          await rmdir(oldPaths.dir).catch(() => {});
        }
      });
    }
    return { migrated };
  }

  function pruneExpiredInitTokens(t) {
    for (const [k, rec] of initTokens.entries()) {
      if (!rec || rec.expiresAt <= t) initTokens.delete(k);
    }
  }

  /**
   * Read-only Steps 1-4 of 5-step repo `docs/` init.
   * Writes zero files and issues `initToken` bound to confirmed policy, hashes, and draft digest ONLY when `issueToken === true`.
   */
  async function inspectRepoInit(projectId, repoRoot, opts = {}) {
    if (!repoRoot || typeof repoRoot !== 'string' || !repoRoot.trim()) {
      return { ok: false, reason: 'missing-repo-root' };
    }
    let realRoot;
    try {
      realRoot = await realpath(repoRoot);
      const st = await stat(realRoot);
      if (!st.isDirectory()) return { ok: false, reason: 'invalid-repo-root' };
    } catch {
      return { ok: false, reason: 'missing-repo-root' };
    }

    const progressStrategy = opts.progressStrategy === 'migrate-to-docs' ? 'migrate-to-docs' : 'keep-root';
    const agentsPolicy = opts.agentsPolicy === 'append-pointer' ? 'append-pointer' : 'untouched';
    const existingDocsPolicy = opts.existingDocsPolicy === 'overwrite' ? 'overwrite' : 'merge';
    const locale = opts.locale === 'en' ? 'en' : 'zh';

    return withProjectLock(projectId, async (pid, p, lockInfo) => {
      const state = lockInfo?.exists === false
        ? { meta: normalizeMeta(null, pid, now()), doc: emptyManagedDoc(), rules: [] }
        : await readStateLocked(pid, p);
      if (state.meta.repoRoot) {
        let boundReal = state.meta.repoRoot;
        try { boundReal = await realpath(state.meta.repoRoot); } catch {}
        if (boundReal !== realRoot) {
          return { ok: false, reason: 'repo-root-mismatch' };
        }
      }
      const preview = await buildRepoInitPreview({
        repoRoot: realRoot,
        managedState: { doc: state.doc, rules: state.rules },
        progressStrategy,
        agentsPolicy,
        existingDocsPolicy,
        projectId: pid,
        locale,
      });
      let initToken = null;
      if (opts.issueToken === true) {
        const t = now();
        pruneExpiredInitTokens(t);
        initToken = `slinit_${randomBytes(16).toString('hex')}`;
        initTokens.set(initToken, {
          projectId: pid,
          realRepoRoot: realRoot,
          progressStrategy: preview.conflicts.progressStrategy,
          agentsPolicy: preview.conflicts.agentsPolicy,
          existingDocsPolicy: preview.conflicts.existingDocsPolicy,
          locale,
          targetHashes: preview.targetHashes,
          draftDigest: preview.draftDigest,
          expectedStoreDigest: computeStoreSnapshotDigest(state),
          preview,
          issuedAt: t,
          expiresAt: t + INIT_TOKEN_TTL_MS,
        });
      }
      return {
        ok: true,
        projectId: pid,
        ...(initToken ? { initToken } : {}),
        draftDigest: preview.draftDigest,
        scan: preview.scan,
        conflicts: preview.conflicts,
        estimate: preview.estimate,
        paths: preview.paths,
        sections: preview.sections,
      };
    }, { createDir: false });
  }

  /**
   * Step 5 of repo `docs/` init: atomically consumes a single-use `initToken`, verifies policy/hashes/draft match,
   * and writes the exact previewed drafts (never regenerates unreviewed drafts, never runs `git commit`).
   */
  async function commitRepoInit(projectId, opts = {}) {
    const initToken = typeof opts.initToken === 'string' ? opts.initToken.trim() : '';
    if (!initToken) {
      return { ok: false, blocked: true, reason: 'init-token-required' };
    }
    const t0 = now();
    pruneExpiredInitTokens(t0);
    const tokenRec = initTokens.get(initToken);
    if (!tokenRec || tokenRec.expiresAt <= t0) {
      return { ok: false, blocked: true, reason: 'invalid-or-used-init-token' };
    }

    const candidateRoot = typeof opts.repoRoot === 'string' && opts.repoRoot.trim()
      ? opts.repoRoot.trim()
      : tokenRec.realRepoRoot;
    let realRoot;
    try {
      realRoot = await realpath(candidateRoot);
    } catch {
      return { ok: false, blocked: true, reason: 'missing-repo-root' };
    }
    if (realRoot !== tokenRec.realRepoRoot) {
      return { ok: false, blocked: true, reason: 'init-token-root-mismatch' };
    }

    // Reject parameter tampering vs what was shown when issuing the confirmation token.
    if (opts.progressStrategy !== undefined && opts.progressStrategy !== tokenRec.progressStrategy) {
      return { ok: false, blocked: true, reason: 'init-token-params-mismatch' };
    }
    if (opts.agentsPolicy !== undefined && opts.agentsPolicy !== tokenRec.agentsPolicy) {
      return { ok: false, blocked: true, reason: 'init-token-params-mismatch' };
    }
    if (opts.existingDocsPolicy !== undefined && opts.existingDocsPolicy !== tokenRec.existingDocsPolicy) {
      return { ok: false, blocked: true, reason: 'init-token-params-mismatch' };
    }
    if (opts.draftDigest !== undefined && opts.draftDigest !== tokenRec.draftDigest) {
      return { ok: false, blocked: true, reason: 'init-token-params-mismatch' };
    }

    return withProjectLock(projectId, async (pid, p) => {
      const currentTok = initTokens.get(initToken);
      const t = now();
      if (!currentTok || currentTok.expiresAt <= t) {
        return { ok: false, blocked: true, reason: 'invalid-or-used-init-token' };
      }
      const sameProj = pid === currentTok.projectId
        || (resolveId(pid) && resolveId(pid) === resolveId(currentTok.projectId));
      if (!sameProj || realRoot !== currentTok.realRepoRoot) {
        return { ok: false, blocked: true, reason: 'init-token-project-mismatch' };
      }
      // Consume single-use token atomically before any disk write.
      initTokens.delete(initToken);

      const state = await readStateLocked(pid, p);
      // P1 #5b: Reject stale init preview if managed doc.json / rules.json changed after preview token was issued.
      if (currentTok.expectedStoreDigest && computeStoreSnapshotDigest(state) !== currentTok.expectedStoreDigest) {
        return {
          ok: false,
          blocked: true,
          reason: 'conflict',
          conflictRelPaths: ['doc.json'],
        };
      }
      const preview = currentTok.preview;
      const preRaw = await snapshotRawBundleState(p);

      const applied = await applyRepoDocsInit({
        repoRoot: realRoot,
        preview,
        expectedTargetHashes: currentTok.targetHashes,
        nowMs: t,
        onBeforeCommitRepoWrites: makePreCommitRepoJournal(p),
        onAfterCleanRollback: makePostCleanRollbackJournal(p),
      });
      if (applied.ok === false) {
        await removeStoragePath(root, p.tx).catch(() => {});
        return {
          ok: false,
          blocked: true,
          reason: applied.reason || 'conflict',
          conflictRelPaths: applied.conflictRelPaths || [],
        };
      }

      const fullCollected = collectRepoFileStatesSync(realRoot, applied.paths, t);
      const mergedHashes = {
        ...(fullCollected?.fileHashes || {}),
        ...applied.fileHashes,
      };

      const nextDoc = preview.mergedDoc;
      const nextRules = preview.rules;
      const nextExpected = nextDoc.contextMeta?.expectedPassCount ?? readExpectedPassCount(state.doc, state.meta);
      const aliases = normalizeAliases([...(state.meta.aliases || []), ...(opts.aliases || [])], pid);
      const nextAdrRelById = { ...(state.meta.adrRelById || {}), ...(preview.adrRelById || {}) };
      for (const d of (Array.isArray(nextDoc.decision) ? nextDoc.decision : [])) {
        if (d?.id && !nextAdrRelById[d.id]) {
          nextAdrRelById[d.id] = `${applied.paths.decision}/${safeAdrFileName(d.id)}`;
        }
      }
      const meta = {
        ...state.meta,
        name: typeof opts.name === 'string' && opts.name.trim() ? opts.name.trim() : state.meta.name,
        mode: 'docs',
        docsPath: applied.docsPath,
        repoRoot: realRoot,
        docsPaths: applied.paths,
        fileHashes: mergedHashes,
        ...(Object.keys(nextAdrRelById).length > 0 ? { adrRelById: nextAdrRelById } : {}),
        externalEdits: [],
        openQuestions: preview.estimate.openQuestions || [],
        expectedPassCount: nextExpected,
        aliases,
        updatedAt: t,
      };

      await commitBundleWithRepoRollback(p, {
        doc: nextDoc,
        rules: { version: DOCS_SCHEMA_VERSION, items: nextRules },
        meta,
      }, preRaw, { repoRoot: realRoot, rollbackSnapshots: applied.rollbackSnapshots || [] });
      checkoutBaselines.set(realRoot, mergedHashes);
      indexEntry(pid, p.dirName, meta, nextDoc, nextRules, {
        edits: state.edits,
        handoffs: state.handoffs,
        externalEdits: [],
      });
      rootPresence.set(realRoot, {
        hasDocsSlate: true,
        docsPath: applied.docsPath,
        repoRoot: realRoot,
        paths: applied.paths,
        invalidReason: null,
      });

      return {
        ok: true,
        projectId: pid,
        paths: applied.paths,
        writtenFiles: applied.writtenFiles,
        openQuestions: preview.estimate.openQuestions || [],
        conflicts: preview.conflicts,
        meta,
      };
    });
  }

  /**
   * Detect external manual edits vs recorded hashes and cache sanitized descriptors on the entry.
   */
  async function getExternalEdits(projectId, repoRoot = null) {
    const pid = resolveId(projectId) || projectId;
    let entry = pid ? cache.get(pid) : null;
    const targetRoot = resolveRepoRootForSync(pid, entry?.meta, repoRoot);
    if (!targetRoot) return [];
    const cfg = await readSlateConfig(targetRoot);
    if (!cfg.valid) return [];
    if (pid && (!entry || !entry.meta?.fileHashes || Object.keys(entry.meta.fileHashes).length === 0)) {
      await seedCheckoutBaselineLocked(pid, cfg, now());
      entry = cache.get(pid);
    }
    const hashes = entry?.meta?.fileHashes || checkoutBaselines.get(cfg.repoRoot) || {};
    if (Object.keys(hashes).length === 0) return [];
    const raw = await detectExternalRepoEdits(cfg.repoRoot, hashes, cfg.paths);
    const t = now();
    const prevByRel = new Map((entry?.meta?.externalEdits || []).map((e) => [e.relPath, e]));
    const externalEdits = raw.map((ext) => ({
      ...ext,
      detectedAt: prevByRel.get(ext.relPath)?.detectedAt || t,
    }));
    if (entry) {
      entry.meta = { ...entry.meta, externalEdits };
      const prevAttn = attentionCache.get(pid) || { pendingEdits: 0, unsyncedBackfills: 0, externalEdits: 0 };
      attentionCache.set(pid, { ...prevAttn, externalEdits: externalEdits.length });
    }
    return sanitizeExternalEdits(externalEdits);
  }

  /**
   * Acknowledge unverified external edits:
   *  - Accepts explicit `items: [{ relPath, expectedHash }]` (P1 #8) so only entries whose on-disk hash still matches
   *    what the user inspected get acknowledged & merged; newly changed files stay in `externalEdits`.
   *  - Confirmed deleted files wipe their corresponding `doc.json`/`rules.json` entries (P2 #13).
   *  - Never lowers or overwrites `expectedPassCount` from unrelated file acks such as `RULES.md` (P1 #9).
   */
  async function acknowledgeExternalEdits(projectId, opts = {}) {
    const requestedItems = Array.isArray(opts.items) && opts.items.length > 0
      ? opts.items
          .map((it) => (it && typeof it.relPath === 'string' && it.relPath.trim()
            ? { relPath: it.relPath.trim(), expectedHash: 'expectedHash' in it ? (it.expectedHash ?? null) : undefined }
            : null))
          .filter(Boolean)
      : null;
    const relSet = requestedItems
      ? new Set(requestedItems.map((i) => i.relPath))
      : (Array.isArray(opts.relPaths) && opts.relPaths.length > 0
          ? new Set(opts.relPaths.map((r) => String(r).trim()).filter(Boolean))
          : null);
    const expectedByRel = new Map((requestedItems || []).map((i) => [i.relPath, i.expectedHash]));

    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const targetRoot = resolveRepoRootForSync(pid, state.meta, opts.repoRoot || null);
      if (!targetRoot) {
        return { ok: false, reason: 'no-repo-root' };
      }
      const cfg = await readSlateConfig(targetRoot);
      if (!cfg.valid) {
        return { ok: false, reason: cfg.reason || 'invalid-docs-config' };
      }
      if (state.meta.repoRoot) {
        let boundReal = state.meta.repoRoot;
        try { boundReal = await realpath(state.meta.repoRoot); } catch {}
        if (boundReal !== cfg.repoRoot) {
          return { ok: false, reason: 'repo-root-mismatch' };
        }
      }
      const liveParsed = readRepoDocsSync(cfg.repoRoot);
      const t = now();
      const baseHashes = state.meta.fileHashes && Object.keys(state.meta.fileHashes).length > 0
        ? state.meta.fileHashes
        : (checkoutBaselines.get(cfg.repoRoot) || {});
      const nextFileHashes = { ...baseHashes };
      const liveHashes = liveParsed?.fileHashes || {};

      const detected = await detectExternalRepoEdits(cfg.repoRoot, nextFileHashes, cfg.paths);
      const ackedRels = new Set();
      const mismatchedRels = [];
      for (const item of detected) {
        if (relSet && !relSet.has(item.relPath)) continue;
        const liveRec = liveHashes[item.relPath];
        const liveDiskHash = liveRec?.exists ? liveRec.hash : null;
        if (expectedByRel.has(item.relPath)) {
          const expected = expectedByRel.get(item.relPath);
          if (expected !== undefined && expected !== liveDiskHash) {
            mismatchedRels.push(item.relPath);
            continue;
          }
        }
        ackedRels.add(item.relPath);
        if (item.kind === 'deleted' || !liveRec?.exists) {
          nextFileHashes[item.relPath] = { exists: false, hash: null, section: item.section || 'doc', at: t };
        } else {
          nextFileHashes[item.relPath] = {
            exists: true,
            hash: liveRec.hash,
            section: item.section || 'doc',
            at: t,
          };
        }
      }
      if (!relSet && !requestedItems) {
        for (const [rel, rec] of Object.entries(liveHashes)) {
          if (!nextFileHashes[rel] || nextFileHashes[rel].hash !== rec.hash || nextFileHashes[rel].exists !== Boolean(rec.exists)) {
            ackedRels.add(rel);
            nextFileHashes[rel] = {
              exists: Boolean(rec.exists),
              hash: rec.exists ? rec.hash : null,
              section: nextFileHashes[rel]?.section || rec.section || 'doc',
              at: t,
            };
          }
        }
      }

      let nextDoc = normalizeManagedDoc(state.doc);
      let nextRules = state.rules;
      let nextExpected = readExpectedPassCount(state.doc, state.meta);
      const nextAdrRelById = { ...(state.meta.adrRelById || {}) };
      if (liveParsed) {
        const present = liveParsed.presentSections || {};
        if (ackedRels.has(cfg.paths.spec)) {
          nextDoc.spec = present.spec ? liveParsed.doc.spec : [];
        }
        if (ackedRels.has(cfg.paths.context)) {
          if (present.context) {
            nextDoc.context = liveParsed.doc.context;
            const parsedCm = liveParsed.doc.contextMeta || {};
            const mergedCm = {
              ...(nextDoc.contextMeta || {}),
              ...parsedCm,
            };
            const oldEpc = nextExpected;
            const newEpc = Number.isInteger(parsedCm.expectedPassCount) ? parsedCm.expectedPassCount : null;
            nextExpected = (oldEpc !== null || newEpc !== null) ? Math.max(oldEpc ?? -1, newEpc ?? -1) : null;
            if (nextExpected !== null && nextExpected >= 0) mergedCm.expectedPassCount = nextExpected;
            nextDoc.contextMeta = mergedCm;
          } else {
            nextDoc.context = [];
            delete nextDoc.contextMeta;
            nextExpected = null;
          }
        }
        if (ackedRels.has(cfg.paths.progress)) {
          nextDoc.progress = present.progress ? liveParsed.doc.progress : [];
        }
        // P1 #4: Only import/update/remove ADR entries for the specific acked ADR file(s), never unconfirmed sibling ADRs.
        const ackedAdrRels = [...ackedRels].filter((r) => r.startsWith(`${cfg.paths.decision}/`));
        if (ackedAdrRels.length > 0) {
          const ackedAdrSet = new Set(ackedAdrRels);
          const decisionByRel = liveParsed.decisionByRel || {};
          const diskRelById = {};
          for (const [adrRel, items] of Object.entries(decisionByRel)) {
            for (const it of items) {
              if (it?.id && !diskRelById[it.id]) diskRelById[it.id] = adrRel;
            }
          }
          const kept = [];
          for (const d of (Array.isArray(nextDoc.decision) ? nextDoc.decision : [])) {
            if (!d) continue;
            const ownerRel = nextAdrRelById[d.id] || diskRelById[d.id] || `${cfg.paths.decision}/${safeAdrFileName(d.id)}`;
            if (!nextAdrRelById[d.id] && diskRelById[d.id]) {
              nextAdrRelById[d.id] = diskRelById[d.id];
            }
            if (ackedAdrSet.has(ownerRel)) {
              delete nextAdrRelById[d.id];
              continue;
            }
            kept.push(d);
          }
          const seenDecIds = new Set(kept.map((d) => d.id));
          for (const adrRel of ackedAdrRels) {
            const fileItems = Array.isArray(decisionByRel[adrRel]) ? decisionByRel[adrRel] : [];
            for (const it of fileItems) {
              if (!it || !it.id) continue;
              nextAdrRelById[it.id] = adrRel;
              if (!seenDecIds.has(it.id)) {
                seenDecIds.add(it.id);
                kept.push(it);
              }
            }
          }
          nextDoc.decision = kept;
        }
        if (ackedRels.has(cfg.paths.rules)) {
          nextRules = present.rules ? dedupeRulesById(liveParsed.rules) : [];
        }
        nextDoc = normalizeManagedDoc(nextDoc);
      }

      const remainingRaw = await detectExternalRepoEdits(cfg.repoRoot, nextFileHashes, cfg.paths);
      const remaining = remainingRaw.map((ext) => ({ ...ext, detectedAt: t }));
      const meta = {
        ...state.meta,
        mode: 'docs',
        docsPath: cfg.docsPath,
        repoRoot: cfg.repoRoot,
        docsPaths: cfg.paths,
        fileHashes: nextFileHashes,
        ...(Object.keys(nextAdrRelById).length > 0 ? { adrRelById: nextAdrRelById } : { adrRelById: {} }),
        externalEdits: remaining,
        expectedPassCount: nextExpected,
        updatedAt: t,
      };
      checkoutBaselines.set(cfg.repoRoot, nextFileHashes);
      await writeCommittedBundle(p, {
        doc: nextDoc,
        rules: { version: DOCS_SCHEMA_VERSION, items: nextRules },
        meta,
      });
      indexEntry(pid, p.dirName, meta, nextDoc, nextRules, {
        edits: state.edits,
        handoffs: state.handoffs,
        externalEdits: remaining,
      });
      return {
        ok: true,
        ackedRelPaths: [...ackedRels],
        mismatchedRelPaths: mismatchedRels,
        externalEdits: sanitizeExternalEdits(remaining),
        doc: nextDoc,
        rules: nextRules,
      };
    });
  }

  async function recordStrataFold(projectId, rawFold = {}) {
    const fold = normalizeFoldItem(rawFold, now());
    if (!fold) return { ok: false, reason: 'invalid-fold' };
    const summaryText = String(fold.summary || '').trim();
    const derivedBullets = fold.bullets.length > 0
      ? fold.bullets
      : summaryText
          .split(/(?:\n+|[；;。！？])/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 5);
    const enriched = { ...fold, bullets: derivedBullets };
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const idx = state.folds.findIndex((f) => f && f.foldId === enriched.foldId && (f.sessionId || '') === (enriched.sessionId || ''));
      let nextFolds;
      if (idx >= 0) {
        const prev = state.folds[idx];
        // A topic and summary the decision model already wrote for this digest are kept.
        const keepModel = prev.digestBy === 'model';
        const merged = {
          ...prev,
          ...enriched,
          topic: (keepModel && prev.topic) || enriched.topic || prev.topic,
          summary: (keepModel && prev.summary) || enriched.summary || prev.summary,
          ...(keepModel ? { digestBy: 'model' } : {}),
          bullets: enriched.bullets.length ? enriched.bullets : prev.bullets,
          archiveRef: enriched.archiveRef || prev.archiveRef,
        };
        nextFolds = state.folds.map((f, i) => (i === idx ? merged : f));
      } else {
        nextFolds = [...state.folds, enriched].slice(-DOCS_FOLDS_LIMIT);
      }
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        folds: { version: DOCS_SCHEMA_VERSION, items: nextFolds },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules, {
        edits: state.edits,
        handoffs: state.handoffs,
        todos: state.todos,
        folds: nextFolds,
      });
      return { ok: true, fold: enriched, folds: nextFolds };
    });
  }

  /** Cache the decision model's topic and summary for one automatic digest (written once). */
  async function setFoldDigest(projectId, { foldId, sessionId = '', topic = '', summary = '' } = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.folds.findIndex((f) => f && f.foldId === foldId && (f.sessionId || '') === (sessionId || ''));
      if (idx < 0) return { ok: false, reason: 'fold-not-found' };
      if (state.folds[idx].digestBy === 'model') return { ok: true, deduped: true, fold: state.folds[idx] };
      const next = normalizeFoldItem({ ...state.folds[idx], topic, summary, digestBy: 'model' }, now());
      if (!next || !next.topic) return { ok: false, reason: 'invalid-digest' };
      const nextFolds = state.folds.map((f, i) => (i === idx ? next : f));
      const meta = { ...state.meta, updatedAt: now() };
      await writeCommittedBundle(p, {
        folds: { version: DOCS_SCHEMA_VERSION, items: nextFolds },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules, {
        edits: state.edits,
        handoffs: state.handoffs,
        todos: state.todos,
        folds: nextFolds,
      });
      return { ok: true, fold: next };
    });
  }

  async function addTodoItem(projectId, { text, id = '', source = '', sessionId = '' } = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const item = normalizeTodoItem({ id, text, done: false, createdAt: t, updatedAt: t, source, sessionId }, t);
      if (!item) return { ok: false, reason: 'invalid-todo' };
      let nextId = item.id;
      while (state.todos.some((td) => td && td.id === nextId)) {
        nextId = `${item.id}_${Math.random().toString(36).slice(2, 6)}`;
      }
      const created = { ...item, id: nextId };
      const nextTodos = [...state.todos, created].slice(-DOCS_TODOS_LIMIT);
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        todos: { version: DOCS_SCHEMA_VERSION, items: nextTodos },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules, {
        edits: state.edits,
        handoffs: state.handoffs,
        todos: nextTodos,
        folds: state.folds,
      });
      return { ok: true, todo: created, todos: nextTodos };
    });
  }

  async function toggleTodoItem(projectId, todoId, done, opts = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.todos.findIndex((td) => td && td.id === todoId);
      if (idx < 0) return { ok: false, reason: 'todo-not-found' };
      const t = now();
      const nextTodos = state.todos.map((td, i) => {
        if (i !== idx) return td;
        const { doneBy: _prevDoneBy, ...rest } = td;
        return { ...rest, done: Boolean(done), ...(done && opts.doneBy === 'auto' ? { doneBy: 'auto' } : {}), updatedAt: t };
      });
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        todos: { version: DOCS_SCHEMA_VERSION, items: nextTodos },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules, {
        edits: state.edits,
        handoffs: state.handoffs,
        todos: nextTodos,
        folds: state.folds,
      });
      return { ok: true, todo: nextTodos[idx], todos: nextTodos };
    });
  }

  async function deleteTodoItem(projectId, todoId) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.todos.findIndex((td) => td && td.id === todoId);
      if (idx < 0) return { ok: false, reason: 'todo-not-found' };
      const t = now();
      const nextTodos = state.todos.filter((td) => td && td.id !== todoId);
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        todos: { version: DOCS_SCHEMA_VERSION, items: nextTodos },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, state.rules, {
        edits: state.edits,
        handoffs: state.handoffs,
        todos: nextTodos,
        folds: state.folds,
      });
      return { ok: true, todos: nextTodos };
    });
  }

  async function unmarkRulePromotedToMem0(projectId, ruleId) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const prevMap = normalizePromotedMem0Rules(state.meta.promotedMem0Rules);
      if (!Object.prototype.hasOwnProperty.call(prevMap, ruleId)) {
        return { ok: true, promotedMem0Rules: prevMap };
      }
      const nextMap = { ...prevMap };
      delete nextMap[ruleId];
      const meta = { ...state.meta, promotedMem0Rules: nextMap, updatedAt: t };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, promotedMem0Rules: nextMap };
    });
  }

  /** Append one auto-ledger activity (ring buffer) and bump the project's ledger sequence. */
  async function recordLedgerActivity(projectId, rawEntry = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const t = now();
      const seq = (Number(state.meta.ledgerSeq) || 0) + 1;
      const entry = normalizeLedgerActivity({ ...rawEntry, seq, at: typeof rawEntry.at === 'number' ? rawEntry.at : t });
      if (!entry) return { ok: false, reason: 'invalid-activity' };
      const list = [...(state.meta.ledgerActivity || []).filter((a) => a && a.id !== entry.id), entry].slice(-LEDGER_ACTIVITY_LIMIT);
      const meta = { ...state.meta, ledgerActivity: list, ledgerSeq: seq, updatedAt: t };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, activity: entry, seq };
    });
  }

  async function markLedgerActivityUndone(projectId, activityId) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const list = state.meta.ledgerActivity || [];
      const idx = list.findIndex((a) => a && a.id === activityId);
      if (idx < 0) return { ok: false, reason: 'activity-not-found' };
      if (list[idx].undone) return { ok: false, reason: 'already-undone' };
      const t = now();
      const nextList = list.map((a, i) => (i === idx ? { ...a, undone: true } : a));
      const meta = { ...state.meta, ledgerActivity: nextList, ledgerSeq: (Number(state.meta.ledgerSeq) || 0) + 1, updatedAt: t };
      await writeAtomicJson(p.meta, meta);
      indexEntry(pid, p.dirName, meta, state.doc, state.rules);
      return { ok: true, activity: nextList[idx] };
    });
  }

  /** Patch rule fields that are not content (sessionId / replaces / replacedBy) without a repo sync. */
  async function patchRuleLinks(projectId, ruleId, patch = {}) {
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const idx = state.rules.findIndex((r) => r && r.id === ruleId);
      if (idx < 0) return { ok: false, reason: 'rule-not-found' };
      const t = now();
      const nextRules = state.rules.map((r, i) => {
        if (i !== idx) return r;
        const next = { ...r };
        for (const key of ['replaces', 'replacedBy']) {
          if (patch[key] === null) delete next[key];
          else if (typeof patch[key] === 'string') next[key] = patch[key];
        }
        return normalizeRule(next);
      });
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, {
        rules: { version: DOCS_SCHEMA_VERSION, items: nextRules },
        meta,
      });
      indexEntry(pid, p.dirName, meta, state.doc, nextRules);
      return { ok: true, rule: nextRules[idx] };
    });
  }

  // ---- Slate-owned global preferences (not host config; cordis.patch.yml stays untouched) ----
  const prefsPath = join(root, 'v3', 'prefs.json');
  let prefsCache = null;
  function normalizePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return { autoLedger: src.autoLedger !== false };
  }
  async function readPrefs() {
    if (prefsCache) return prefsCache;
    try {
      prefsCache = normalizePrefs(await readJsonOrNull(prefsPath));
    } catch {
      prefsCache = normalizePrefs(null);
    }
    return prefsCache;
  }
  function getPrefsSync() {
    return prefsCache || normalizePrefs(null);
  }
  async function setPrefs(patch = {}) {
    const prev = await readPrefs();
    const next = normalizePrefs({ ...prev, ...(typeof patch.autoLedger === 'boolean' ? { autoLedger: patch.autoLedger } : {}) });
    await ensureStorageDir(root, join(root, 'v3'));
    await writeAtomicJson(prefsPath, next);
    prefsCache = next;
    return next;
  }

  async function setDocItemStatus(projectId, section, itemId, status) {
    if (!DOC_SECTIONS.includes(section)) return { ok: false, reason: 'invalid-section' };
    const nextStatus = status === 'superseded' ? 'superseded' : 'active';
    return withProjectLock(projectId, async (pid, p) => {
      const state = await readStateLocked(pid, p);
      const list = Array.isArray(state.doc[section]) ? state.doc[section] : [];
      const idx = list.findIndex((it) => it && it.id === itemId);
      if (idx < 0) return { ok: false, reason: 'item-not-found' };
      const t = now();
      const nextList = list.map((it, i) => (i === idx ? {
        ...it,
        status: nextStatus,
        updatedAt: t,
        ...(nextStatus === 'superseded' ? { supersededAt: t } : {}),
      } : it));
      const nextDoc = { ...state.doc, [section]: nextList };
      const meta = { ...state.meta, updatedAt: t };
      await writeCommittedBundle(p, { doc: nextDoc, meta });
      indexEntry(pid, p.dirName, meta, nextDoc, state.rules);
      return { ok: true, item: nextList[idx], doc: nextDoc };
    });
  }

  return {
    root: docsRoot,
    preloadAll,
    isPreloaded: () => preloaded,
    hasLoadFailure: (projectId) => globalLoadFailed || (Boolean(projectId) && failedLoadProjects.has(resolveId(projectId) || projectId)),
    findProjectId,
    isManaged,
    getSnapshot,
    refreshDocsPresence,
    inspectRepoInit,
    commitRepoInit,
    getExternalEdits,
    acknowledgeExternalEdits,
    ensureProject,
    readProject,
    mutateDoc,
    transactDocEdit,
    recordPendingEdit,
    approvePendingEdit,
    rejectPendingEdit,
    undoLastEdit,
    appendHandoff,
    addRule,
    toggleRule,
    deleteRule,
    appendInjection,
    muteInjection,
    isNoticeSuppressed,
    setRuleMutePolicy,
    attachArchiveRef,
    recordTrioStat,
    markRulePromotedToMem0,
    unmarkRulePromotedToMem0,
    recordStrataFold,
    setFoldDigest,
    addTodoItem,
    toggleTodoItem,
    deleteTodoItem,
    recordLedgerActivity,
    markLedgerActivityUndone,
    patchRuleLinks,
    readPrefs,
    getPrefsSync,
    markDecisionRecordedToMem0,
    setPrefs,
    setDocItemStatus,
    findRecurringRules,
    findSessionProject,
    promoteInjectionToRule,
    syncBackfillHandoff,
    setAutonomy,
    getAutonomy,
    getExpectedPassCount,
    recordConflictDismissal,
    migrateByAliases,
    resolveId,
    getM1AttentionSummary() {
      let pendingEdits = 0;
      let unsyncedBackfills = 0;
      let externalEdits = 0;
      const byProject = new Map();
      for (const [pid, counts] of attentionCache.entries()) {
        const pe = Number(counts?.pendingEdits) || 0;
        const ub = Number(counts?.unsyncedBackfills) || 0;
        const ee = Number(counts?.externalEdits) || 0;
        pendingEdits += pe;
        unsyncedBackfills += ub;
        externalEdits += ee;
        if (pe > 0 || ub > 0 || ee > 0) byProject.set(pid, { pendingEdits: pe, unsyncedBackfills: ub, externalEdits: ee });
      }
      return { pendingEdits, unsyncedBackfills, externalEdits, byProject };
    },
    /** Test/inspection helper */
    clearCache: () => {
      cache.clear();
      attentionCache.clear();
      aliasToId.clear();
      docsPresence.clear();
      rootPresence.clear();
      initTokens.clear();
      checkoutBaselines.clear();
    },
  };
}
