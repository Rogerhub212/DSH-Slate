/**
 * Repository `docs/` management for Slate M2 (0.3.0 Phase C).
 *
 * Handles:
 *   - `docs/.slate.json` mode detection & custom relative path mapping
 *   - Path security validation (rejects `..`, `~`, absolute paths, symlinks escaping root, `.git/`, `node_modules/`, `CHANGELOG*`)
 *   - Markdown rendering/parsing (`SPEC.md`, `CONTEXT.md`, `PROGRESS.md`, append-only `docs/adr/`, `RULES.md`)
 *   - Per-file SHA-256 tracking & external direct-edit detection
 *   - 5-step repository initialization (`scan` -> `conflicts` -> `estimate` -> `preview` -> `apply`, zero `git commit`)
 */

import { createHash, randomUUID } from 'node:crypto';
import { constants, existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { lstat, mkdir, open, readdir, readFile, realpath, unlink } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { renameWithRetry } from '../store.js';
import { sanitizeExportText } from '../slate-context.js';
import { parseArchiveRef } from '../interop.js';

const SAFE_META_ID_RE = /^[A-Za-z0-9._-]{1,80}$/;
const SAFE_SOURCE_RE = /^[A-Za-z0-9._-]{1,40}$/;

function isMarkdownDocRel(relSlash) {
  return /\.(?:md|markdown)$/i.test(String(relSlash || ''));
}

async function verifyNoSymlinkChain(realRoot, rel, allowDirectory = false) {
  const segments = rel.split('/');
  let cur = realRoot;
  for (let i = 0; i < segments.length; i += 1) {
    cur = join(cur, segments[i]);
    let st;
    try {
      st = await lstat(cur);
    } catch (err) {
      if (err?.code === 'ENOENT') break;
      return { ok: false, reason: 'stat-failed' };
    }
    if (st.isSymbolicLink()) {
      return { ok: false, reason: 'symlink-forbidden' };
    }
    if (!allowDirectory && i === segments.length - 1 && !st.isFile()) {
      return { ok: false, reason: 'not-a-file' };
    }
    if (allowDirectory && i === segments.length - 1 && !st.isDirectory()) {
      return { ok: false, reason: 'not-a-directory' };
    }
  }
  return { ok: true };
}

function verifyNoSymlinkChainSync(realRoot, rel, allowDirectory = false) {
  const segments = rel.split('/');
  let cur = realRoot;
  for (let i = 0; i < segments.length; i += 1) {
    cur = join(cur, segments[i]);
    let st;
    try {
      st = lstatSync(cur);
    } catch (err) {
      if (err?.code === 'ENOENT') break;
      return { ok: false, reason: 'stat-failed' };
    }
    if (st.isSymbolicLink()) {
      return { ok: false, reason: 'symlink-forbidden' };
    }
    if (!allowDirectory && i === segments.length - 1 && !st.isFile()) {
      return { ok: false, reason: 'not-a-file' };
    }
    if (allowDirectory && i === segments.length - 1 && !st.isDirectory()) {
      return { ok: false, reason: 'not-a-directory' };
    }
  }
  return { ok: true };
}

async function assertSafeWriteParent(realRoot, rel) {
  const relDir = dirname(rel).replace(/\\/g, '/');
  if (relDir && relDir !== '.') {
    const segs = relDir.split('/').filter(Boolean);
    let cur = realRoot;
    for (const s of segs) {
      cur = join(cur, s);
      try {
        const st = await lstat(cur);
        if (st.isSymbolicLink()) throw new Error('Unsafe symlink parent directory');
        if (!st.isDirectory()) throw new Error('Unsafe non-directory parent');
      } catch (err) {
        if (err?.code === 'ENOENT') {
          await mkdir(cur);
        } else {
          throw err;
        }
      }
      const realCur = await realpath(cur);
      const r = relative(realRoot, realCur);
      if (!r || r.startsWith('..') || isAbsolute(r)) {
        throw new Error('Parent escaped repository root');
      }
    }
  }
}

async function openNoFollowRead(abs) {
  let st;
  try {
    st = await lstat(abs);
  } catch (err) {
    if (err?.code === 'ENOENT') {
      return { existed: false, text: null, hash: null, st: null };
    }
    throw err;
  }
  if (st.isSymbolicLink()) {
    throw new Error('Unsafe target (symlink-forbidden)');
  }
  if (!st.isFile()) {
    throw new Error('Unsafe non-file target');
  }
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW || 0);
  const handle = await open(abs, flags);
  try {
    const fstat = await handle.stat();
    if (!fstat.isFile()) {
      throw new Error('Unsafe non-file target');
    }
    const text = await handle.readFile('utf8');
    return { existed: true, text, hash: sha256Text(text), st: fstat };
  } finally {
    await handle.close();
  }
}

async function verifyParentDirSafe(realRoot, rel, dir) {
  const dirRel = dirname(String(rel || '').replace(/\\/g, '/'));
  const expectedDir = dirRel && dirRel !== '.' ? resolve(realRoot, dirRel) : realRoot;
  const realDir = await realpath(dir);
  if (realDir !== expectedDir) {
    throw new Error('Parent directory changed or escaped repository root');
  }
}

async function writeAtomicText(repoRoot, rel, content, opts = {}) {
  const realRoot = await realpath(repoRoot);
  await assertSafeWriteParent(realRoot, rel);
  const abs = join(realRoot, rel);
  const dir = dirname(abs);
  await verifyParentDirSafe(realRoot, rel, dir);
  const chainOk = await verifyNoSymlinkChain(realRoot, rel, false);
  if (!chainOk.ok) throw new Error(`Unsafe target (${chainOk.reason})`);
  const beforeSnap = await openNoFollowRead(abs);
  if (opts.expectedBeforeHash !== undefined && beforeSnap.hash !== opts.expectedBeforeHash) {
    const err = new Error('Pre-write hash mismatch');
    err.code = 'SLATE_PREWRITE_CONFLICT';
    throw err;
  }
  const tmpPath = join(dir, `.${basename(abs)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    const handle = await open(tmpPath, 'wx', 0o644);
    try {
      await handle.writeFile(String(content ?? ''), 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    // Commit-time re-check right before rename: same parent dir, zero symlinks, unchanged target stat/hash.
    await verifyParentDirSafe(realRoot, rel, dir);
    const recheck = await verifyNoSymlinkChain(realRoot, rel, false);
    if (!recheck.ok) throw new Error(`Unsafe target before rename (${recheck.reason})`);
    const immediateSnap = await openNoFollowRead(abs);
    if (opts.expectedBeforeHash !== undefined) {
      if (immediateSnap.hash !== opts.expectedBeforeHash) {
        const err = new Error('Pre-rename hash mismatch');
        err.code = 'SLATE_PREWRITE_CONFLICT';
        throw err;
      }
    } else if (beforeSnap.existed) {
      if (!immediateSnap.existed || immediateSnap.hash !== beforeSnap.hash || immediateSnap.st.mtimeMs !== beforeSnap.st.mtimeMs) {
        const err = new Error('Target changed during atomic write');
        err.code = 'SLATE_PREWRITE_CONFLICT';
        throw err;
      }
    } else if (immediateSnap.existed) {
      const err = new Error('Target appeared during atomic write');
      err.code = 'SLATE_PREWRITE_CONFLICT';
      throw err;
    }
    const tmpSt = await lstat(tmpPath);
    if (tmpSt.isSymbolicLink() || !tmpSt.isFile()) {
      throw new Error('Unsafe staged temporary file');
    }
    await renameWithRetry(tmpPath, abs);
  } catch (err) {
    await unlink(tmpPath).catch(() => {});
    throw err;
  }
}

async function removeSafeRepoFile(repoRoot, rel, opts = {}) {
  const realRoot = await realpath(repoRoot);
  const abs = join(realRoot, rel);
  await verifyParentDirSafe(realRoot, rel, dirname(abs));
  const chainOk = await verifyNoSymlinkChain(realRoot, rel, false);
  if (!chainOk.ok) throw new Error(`Unsafe remove target (${chainOk.reason})`);
  const immediateSnap = await openNoFollowRead(abs);
  if (!immediateSnap.existed) {
    if (opts.expectedBeforeHash !== undefined && opts.expectedBeforeHash !== null) {
      const err = new Error('Pre-unlink hash mismatch (missing target)');
      err.code = 'SLATE_PREWRITE_CONFLICT';
      throw err;
    }
    return { removed: false };
  }
  if (opts.expectedBeforeHash !== undefined && immediateSnap.hash !== opts.expectedBeforeHash) {
    const err = new Error('Pre-unlink hash mismatch');
    err.code = 'SLATE_PREWRITE_CONFLICT';
    throw err;
  }
  const recheck = await verifyNoSymlinkChain(realRoot, rel, false);
  if (!recheck.ok) throw new Error(`Unsafe remove target (${recheck.reason})`);
  await unlink(abs);
  return { removed: true };
}

export const SLATE_CONFIG_REL = 'docs/.slate.json';
export const DEFAULT_REPO_DOC_PATHS = Object.freeze({
  spec: 'docs/SPEC.md',
  context: 'docs/CONTEXT.md',
  decision: 'docs/adr',
  progress: 'docs/PROGRESS.md',
  rules: 'docs/RULES.md',
});

const MANAGED_START_MARKER = '<!-- slate:managed:start -->';
const MANAGED_BEGIN_MARKER = '<!-- slate:managed:begin -->';
const MANAGED_END_MARKER = '<!-- slate:managed:end -->';
const POINTER_MARKER = '<!-- slate:docs-pointer -->';

function findManagedBlockRange(text) {
  const src = String(text || '');
  const idxStart = src.indexOf(MANAGED_START_MARKER);
  const idxBegin = src.indexOf(MANAGED_BEGIN_MARKER);
  let startIdx = -1;
  let startLen = 0;
  if (idxStart >= 0 && (idxBegin < 0 || idxStart <= idxBegin)) {
    startIdx = idxStart;
    startLen = MANAGED_START_MARKER.length;
  } else if (idxBegin >= 0) {
    startIdx = idxBegin;
    startLen = MANAGED_BEGIN_MARKER.length;
  }
  if (startIdx < 0) return null;
  const endIdx = src.indexOf(MANAGED_END_MARKER, startIdx + startLen);
  if (endIdx <= startIdx) return null;
  return {
    startIdx,
    endIdx,
    contentStart: startIdx + startLen,
    contentEnd: endIdx,
    blockEnd: endIdx + MANAGED_END_MARKER.length,
  };
}

function spliceManagedBlock(existingText, block, emptyHeaderLines = []) {
  const src = String(existingText || '');
  const range = findManagedBlockRange(src);
  if (range) {
    const before = src.slice(0, range.startIdx).replace(/\s+$/, '');
    const after = src.slice(range.blockEnd).replace(/^\s+/, '');
    return `${before ? `${before}\n\n` : ''}${block}${after ? `\n\n${after}` : '\n'}`;
  }
  if (src.trim()) {
    return `${src.replace(/\s+$/, '')}\n\n${block}\n`;
  }
  const header = Array.isArray(emptyHeaderLines) && emptyHeaderLines.length > 0
    ? `${emptyHeaderLines.join('\n')}\n\n`
    : '';
  return `${header}${block}\n`;
}

const DEFAULT_OPEN_QUESTIONS = Object.freeze({
  zh: [
    '目标范围与验收标准尚未在对话中确认，暂留空待补充。',
    '核心边界条件与不支持的用法待用户明确后再写入 SPEC。',
  ],
  en: [
    'Target scope and acceptance criteria are not confirmed yet; left open until clarified by the user.',
    'Core boundary cases and non-goals remain open until confirmed.',
  ],
});

export function sha256Text(text) {
  return `sha256:${createHash('sha256').update(String(text ?? ''), 'utf8').digest('hex')}`;
}

function isForbiddenRepoRel(relSlash) {
  const low = relSlash.toLowerCase();
  if (!low || low === '.') return true;
  const parts = low.split('/').filter(Boolean);
  if (parts.includes('.git') || parts.includes('node_modules')) return true;
  const base = parts[parts.length - 1] || '';
  if (/^changelog(?:$|[._-])/.test(base)) return true;
  return false;
}

export function isAgentRulesRel(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/').toLowerCase();
  return /(?:^|\/)(?:agents|claude)\.md$/.test(norm);
}

function hasPathSyntaxEscape(raw) {
  if (typeof raw !== 'string') return true;
  const s = raw.trim();
  if (!s || s.includes('\0')) return true;
  if (s.startsWith('~') || s.startsWith('/') || s.startsWith('\\')) return true;
  if (/^[A-Za-z]:/.test(s)) return true;
  if (isAbsolute(s)) return true;
  const parts = s.replace(/\\/g, '/').split('/');
  if (parts.some((p) => p === '..')) return true;
  return false;
}

function normalizeRelativeInside(raw) {
  const norm = String(raw || '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  const parts = norm.split('/').filter((p) => p && p !== '.');
  return parts.join('/');
}

/**
 * Resolve `rawRelPath` safely inside `repoRoot` (async, rejects any symlink in chain).
 */
export async function resolveSafeRepoPath(repoRoot, rawRelPath, opts = {}) {
  const { allowAgents = false, allowDirectory = false, allowMarkdownOnly = true, allowConfig = false } = opts;
  if (!repoRoot || typeof repoRoot !== 'string') {
    return { ok: false, reason: 'invalid-root' };
  }
  if (hasPathSyntaxEscape(rawRelPath)) {
    return { ok: false, reason: 'invalid-path' };
  }
  const rel = normalizeRelativeInside(rawRelPath);
  if (!rel || isForbiddenRepoRel(rel)) {
    return { ok: false, reason: 'forbidden-path' };
  }
  if (!allowConfig && rel.toLowerCase() === SLATE_CONFIG_REL.toLowerCase()) {
    return { ok: false, reason: 'config-file-protected' };
  }
  if (!allowAgents && isAgentRulesRel(rel)) {
    return { ok: false, reason: 'agent-file-protected' };
  }
  if (!allowDirectory && !allowAgents && !allowConfig && allowMarkdownOnly && !isMarkdownDocRel(rel)) {
    return { ok: false, reason: 'non-markdown-path' };
  }

  let realRoot;
  try {
    realRoot = await realpath(repoRoot);
  } catch {
    return { ok: false, reason: 'root-unavailable' };
  }

  const candidateAbs = resolve(realRoot, rel);
  const relFromRoot = relative(realRoot, candidateAbs);
  if (!relFromRoot || relFromRoot.startsWith('..') || isAbsolute(relFromRoot)) {
    return { ok: false, reason: 'path-escapes-root' };
  }

  const chainOk = await verifyNoSymlinkChain(realRoot, rel, allowDirectory);
  if (!chainOk.ok) return chainOk;

  return { ok: true, rel, abs: join(realRoot, rel), realRoot };
}

/**
 * Synchronous variant for `slateContext` & pre-step checks.
 */
export function resolveSafeRepoPathSync(repoRoot, rawRelPath, opts = {}) {
  const { allowAgents = false, allowDirectory = false, allowMarkdownOnly = true, allowConfig = false } = opts;
  if (!repoRoot || typeof repoRoot !== 'string') return { ok: false, reason: 'invalid-root' };
  if (hasPathSyntaxEscape(rawRelPath)) return { ok: false, reason: 'invalid-path' };
  const rel = normalizeRelativeInside(rawRelPath);
  if (!rel || isForbiddenRepoRel(rel)) return { ok: false, reason: 'forbidden-path' };
  if (!allowConfig && rel.toLowerCase() === SLATE_CONFIG_REL.toLowerCase()) {
    return { ok: false, reason: 'config-file-protected' };
  }
  if (!allowAgents && isAgentRulesRel(rel)) return { ok: false, reason: 'agent-file-protected' };
  if (!allowDirectory && !allowAgents && !allowConfig && allowMarkdownOnly && !isMarkdownDocRel(rel)) {
    return { ok: false, reason: 'non-markdown-path' };
  }

  let realRoot;
  try {
    realRoot = realpathSync(repoRoot);
  } catch {
    return { ok: false, reason: 'root-unavailable' };
  }

  const candidateAbs = resolve(realRoot, rel);
  const relFromRoot = relative(realRoot, candidateAbs);
  if (!relFromRoot || relFromRoot.startsWith('..') || isAbsolute(relFromRoot)) {
    return { ok: false, reason: 'path-escapes-root' };
  }

  const chainOk = verifyNoSymlinkChainSync(realRoot, rel, allowDirectory);
  if (!chainOk.ok) return chainOk;

  return { ok: true, rel, abs: join(realRoot, rel), realRoot };
}

function validateDistinctMappedPaths(resolved) {
  const seen = new Set();
  for (const key of ['spec', 'context', 'progress', 'rules']) {
    const val = resolved[key];
    const low = val.toLowerCase();
    if (seen.has(low)) {
      return { ok: false, reason: 'duplicate-path', field: key };
    }
    seen.add(low);
    const dirLow = `${resolved.decision.toLowerCase()}/`;
    if (low === resolved.decision.toLowerCase() || low.startsWith(dirLow)) {
      return { ok: false, reason: 'path-collides-with-adr-dir', field: key };
    }
  }
  return { ok: true, paths: resolved };
}

function validateMappedPathsSync(repoRoot, rawPaths = {}) {
  const src = rawPaths && typeof rawPaths === 'object' && !Array.isArray(rawPaths) ? rawPaths : {};
  const merged = {
    spec: src.spec ?? DEFAULT_REPO_DOC_PATHS.spec,
    context: src.context ?? DEFAULT_REPO_DOC_PATHS.context,
    decision: src.decision ?? DEFAULT_REPO_DOC_PATHS.decision,
    progress: src.progress ?? DEFAULT_REPO_DOC_PATHS.progress,
    rules: src.rules ?? DEFAULT_REPO_DOC_PATHS.rules,
  };
  const resolved = {};
  for (const key of ['spec', 'context', 'decision', 'progress', 'rules']) {
    if (typeof merged[key] !== 'string' || !merged[key].trim()) {
      return { ok: false, reason: 'invalid-path', field: key };
    }
    const isDir = key === 'decision';
    const check = resolveSafeRepoPathSync(repoRoot, merged[key], {
      allowDirectory: isDir,
      allowMarkdownOnly: !isDir,
    });
    if (!check.ok) {
      return { ok: false, reason: check.reason, field: key };
    }
    resolved[key] = check.rel;
  }
  return validateDistinctMappedPaths(resolved);
}

async function validateMappedPaths(repoRoot, rawPaths = {}) {
  const src = rawPaths && typeof rawPaths === 'object' && !Array.isArray(rawPaths) ? rawPaths : {};
  const merged = {
    spec: src.spec ?? DEFAULT_REPO_DOC_PATHS.spec,
    context: src.context ?? DEFAULT_REPO_DOC_PATHS.context,
    decision: src.decision ?? DEFAULT_REPO_DOC_PATHS.decision,
    progress: src.progress ?? DEFAULT_REPO_DOC_PATHS.progress,
    rules: src.rules ?? DEFAULT_REPO_DOC_PATHS.rules,
  };
  const resolved = {};
  for (const key of ['spec', 'context', 'decision', 'progress', 'rules']) {
    if (typeof merged[key] !== 'string' || !merged[key].trim()) {
      return { ok: false, reason: 'invalid-path', field: key };
    }
    const isDir = key === 'decision';
    const check = await resolveSafeRepoPath(repoRoot, merged[key], {
      allowDirectory: isDir,
      allowMarkdownOnly: !isDir,
    });
    if (!check.ok) {
      return { ok: false, reason: check.reason, field: key };
    }
    resolved[key] = check.rel;
  }
  return validateDistinctMappedPaths(resolved);
}

/**
 * Validate and read `<repoRoot>/docs/.slate.json` synchronously.
 * Returns `{ valid: false }` if missing, malformed, or containing unsafe path mappings.
 */
export function readSlateConfigSync(repoRoot) {
  if (!repoRoot || !existsSync(repoRoot)) return { valid: false, reason: 'root-missing' };
  const cfgCheck = resolveSafeRepoPathSync(repoRoot, SLATE_CONFIG_REL, { allowConfig: true, allowMarkdownOnly: false });
  if (!cfgCheck.ok) return { valid: false, reason: cfgCheck.reason };
  if (!existsSync(cfgCheck.abs)) return { valid: false, reason: 'not-found' };
  try {
    const st = lstatSync(cfgCheck.abs);
    if (!st.isFile()) return { valid: false, reason: 'not-a-file' };
    const parsed = JSON.parse(readFileSync(cfgCheck.abs, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, reason: 'invalid-json' };
    }
    if (parsed.version !== undefined && parsed.version !== 1) {
      return { valid: false, reason: 'unsupported-version' };
    }
    const mapped = validateMappedPathsSync(repoRoot, parsed.paths || {});
    if (!mapped.ok) {
      return { valid: false, reason: mapped.reason, field: mapped.field };
    }
    return {
      valid: true,
      configPath: cfgCheck.abs,
      docsPath: join(cfgCheck.realRoot, 'docs'),
      repoRoot: cfgCheck.realRoot,
      projectId: typeof parsed.projectId === 'string' && parsed.projectId.trim() ? parsed.projectId.trim() : null,
      paths: mapped.paths,
    };
  } catch {
    return { valid: false, reason: 'read-error' };
  }
}

export async function readSlateConfig(repoRoot) {
  if (!repoRoot) return { valid: false, reason: 'root-missing' };
  const cfgCheck = await resolveSafeRepoPath(repoRoot, SLATE_CONFIG_REL, { allowConfig: true, allowMarkdownOnly: false });
  if (!cfgCheck.ok) return { valid: false, reason: cfgCheck.reason };
  try {
    const raw = await readFile(cfgCheck.abs, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, reason: 'invalid-json' };
    }
    if (parsed.version !== undefined && parsed.version !== 1) {
      return { valid: false, reason: 'unsupported-version' };
    }
    const mapped = await validateMappedPaths(repoRoot, parsed.paths || {});
    if (!mapped.ok) {
      return { valid: false, reason: mapped.reason, field: mapped.field };
    }
    return {
      valid: true,
      configPath: cfgCheck.abs,
      docsPath: join(cfgCheck.realRoot, 'docs'),
      repoRoot: cfgCheck.realRoot,
      projectId: typeof parsed.projectId === 'string' && parsed.projectId.trim() ? parsed.projectId.trim() : null,
      paths: mapped.paths,
    };
  } catch (err) {
    return { valid: false, reason: err?.code === 'ENOENT' ? 'not-found' : 'read-error' };
  }
}

function b64e(str) {
  return Buffer.from(String(str ?? ''), 'utf8').toString('base64url');
}

function b64d(str) {
  if (!str) return '';
  try {
    return Buffer.from(str, 'base64url').toString('utf8');
  } catch {
    return '';
  }
}

function cleanSingleLineText(str) {
  return String(str ?? '').replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatItemLine(item) {
  const parts = [
    `id=${item.id}`,
    `status=${item.status === 'superseded' ? 'superseded' : 'active'}`,
    `source=${cleanSingleLineText(item.source || 'user').replace(/\s+/g, '_')}`,
    `created=${Number(item.createdAt) || 0}`,
    `updated=${Number(item.updatedAt) || 0}`,
  ];
  if (item.status === 'superseded') {
    parts.push(`supersededAt=${Number(item.supersededAt) || Number(item.updatedAt) || 0}`);
    if (item.supersededBy) parts.push(`supersededBy=${item.supersededBy}`);
  }
  if (item.userMessageId) parts.push(`userMessageId=${item.userMessageId}`);
  if (item.quote) parts.push(`quote=${b64e(item.quote)}`);
  if (item.sessionId) parts.push(`sessionId=${item.sessionId}`);
  if (item.archiveRef) parts.push(`archiveRef=${b64e(item.archiveRef)}`);
  if (item.foldId) parts.push(`foldId=${item.foldId}`);
  const text = cleanSingleLineText(item.text);
  return `- ${item.status === 'superseded' ? '~~' : ''}${text}${item.status === 'superseded' ? '~~' : ''} <!-- slate:item ${parts.join(' ')} -->`;
}

function parseMetaPairs(attrText) {
  const out = {};
  for (const token of String(attrText || '').trim().split(/\s+/)) {
    const eq = token.indexOf('=');
    if (eq <= 0) continue;
    out[token.slice(0, eq)] = token.slice(eq + 1);
  }
  return out;
}

function safeParsedId(rawId, fallbackPrefix, idx) {
  const s = typeof rawId === 'string' ? rawId.trim() : '';
  return SAFE_META_ID_RE.test(s) ? s : `${fallbackPrefix}_md_${idx}`;
}

function safeParsedSource(rawSource, fallback = 'user') {
  const s = typeof rawSource === 'string' ? rawSource.trim() : '';
  return SAFE_SOURCE_RE.test(s) ? s : fallback;
}

function sanitizeParsedMarkdownText(raw, maxLen = 400) {
  return sanitizeExportText(String(raw ?? ''), maxLen);
}

function parseItemsFromMarkdown(mdText, sectionKey) {
  const items = [];
  const seenIds = new Set();
  const seenTexts = new Set();
  const plainCandidates = [];
  let effectiveText = String(mdText || '');
  let hasManagedSlice = false;
  if (sectionKey === 'progress') {
    const range = findManagedBlockRange(effectiveText);
    if (range) {
      effectiveText = effectiveText.slice(range.contentStart, range.contentEnd);
      hasManagedSlice = true;
    }
  }
  const lines = effectiveText.split(/\r?\n/);
  let inCodeFence = false;
  let inOpenQuestions = false;
  let fallbackIdx = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    if (line === MANAGED_START_MARKER || line === MANAGED_BEGIN_MARKER || line === MANAGED_END_MARKER) {
      inOpenQuestions = false;
      continue;
    }
    if (/^##\s+(?:Open Questions|待定问题)(?:\s|$)/i.test(line)) {
      inOpenQuestions = true;
      continue;
    }
    if (/^#{1,2}\s+/.test(line)) {
      inOpenQuestions = false;
      continue;
    }
    // Never parse anything under Open Questions / 待定问题 as active spec, even with slate:item metadata.
    if (inOpenQuestions) continue;

    const itemMatch = line.match(/^[-*]\s+(?:~~)?(.+?)(?:~~)?\s+<!--\s*slate:item\s+([^>]+?)\s*-->$/);
    if (itemMatch) {
      const attrs = parseMetaPairs(itemMatch[2]);
      const id = safeParsedId(attrs.id, sectionKey, ++fallbackIdx);
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      const status = attrs.status === 'superseded' ? 'superseded' : 'active';
      const itemText = sanitizeParsedMarkdownText(itemMatch[1].replace(/^~~|~~$/g, ''), 400);
      if (!itemText) continue;
      seenTexts.add(itemText);
      const item = {
        id,
        text: itemText,
        source: safeParsedSource(attrs.source, 'user'),
        status,
        createdAt: Number(attrs.created) || 0,
        updatedAt: Number(attrs.updated) || 0,
      };
      if (status === 'superseded') {
        item.supersededAt = Number(attrs.supersededAt) || item.updatedAt;
        if (attrs.supersededBy && SAFE_META_ID_RE.test(attrs.supersededBy)) {
          item.supersededBy = attrs.supersededBy;
        }
      }
      if (attrs.userMessageId && SAFE_META_ID_RE.test(attrs.userMessageId)) {
        item.userMessageId = attrs.userMessageId;
      }
      if (attrs.quote) {
        const cleanQ = sanitizeParsedMarkdownText(b64d(attrs.quote), 300);
        if (cleanQ) item.quote = cleanQ;
      }
      if (attrs.sessionId && SAFE_META_ID_RE.test(attrs.sessionId)) {
        item.sessionId = attrs.sessionId;
      }
      if (attrs.archiveRef) {
        const parsedRef = parseArchiveRef(b64d(attrs.archiveRef) || attrs.archiveRef);
        if (parsedRef) item.archiveRef = parsedRef.ref;
      }
      if (attrs.foldId && SAFE_META_ID_RE.test(attrs.foldId)) {
        item.foldId = attrs.foldId;
      }
      items.push(item);
      continue;
    }

    // Only extract plain bullets for user-maintained SPEC/CONTEXT/DECISION/RULES; unmanaged root PROGRESS checklists stay outside Slate items unless inside managed markers.
    if (sectionKey === 'progress' && !hasManagedSlice) continue;
    const plainBullet = line.match(/^[-*]\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (plainBullet) {
      const stripped = plainBullet[1].replace(/<!--[\s\S]*?-->/g, '').trim();
      if (!stripped || /^_.*_$/.test(stripped)) continue;
      if (/^(?:None|暂无|No entries|暂无记录)/i.test(stripped)) continue;
      if (/^(?:Verify command|Expected pass count|验证命令|参考通过数|Verification|Terms)\s*[:：]/i.test(stripped)) continue;
      if (sectionKey === 'decision' && /^(?:Status|Superseded by|状态|已被替代)\s*[:：]/i.test(stripped)) continue;
      const cleanPlain = sanitizeParsedMarkdownText(stripped, 400);
      if (!cleanPlain) continue;
      plainCandidates.push(cleanPlain);
    }
  }

  for (const cleanPlain of plainCandidates) {
    if (seenTexts.has(cleanPlain)) continue;
    seenTexts.add(cleanPlain);
    const synthId = `${sectionKey}_ext_${createHash('sha256').update(`${sectionKey}:${cleanPlain}`).digest('hex').slice(0, 8)}`;
    if (!seenIds.has(synthId)) {
      seenIds.add(synthId);
      items.push({
        id: synthId,
        text: cleanPlain,
        source: 'repo-file',
        status: 'active',
        createdAt: 0,
        updatedAt: 0,
      });
    }
  }
  return items;
}

function renderSpecManagedBlock(doc, openQuestions = []) {
  const lines = [
    MANAGED_START_MARKER,
    '## Confirmed Requirements & Goals',
    '',
  ];
  const specItems = Array.isArray(doc?.spec) ? doc.spec : [];
  if (specItems.length === 0) {
    lines.push('_No confirmed specification items yet._');
  } else {
    for (const item of specItems) lines.push(formatItemLine(item));
  }
  if (Array.isArray(openQuestions) && openQuestions.length > 0) {
    lines.push('', '## Open Questions', '');
    for (const q of openQuestions) {
      lines.push(`- ${cleanSingleLineText(q)}`);
    }
  }
  lines.push(MANAGED_END_MARKER);
  return lines.join('\n');
}

function renderSpecMarkdown(doc, openQuestions = [], existingText = '') {
  const block = renderSpecManagedBlock(doc, openQuestions);
  return spliceManagedBlock(existingText, block, [
    '# Project Specification (SPEC)',
    '',
    '<!-- Managed by DSH-Slate (`docs/.slate.json` mode). Spec entries require verified user quotes. -->',
  ]);
}

function renderContextManagedBlock(doc) {
  const cm = doc?.contextMeta && typeof doc.contextMeta === 'object' ? doc.contextMeta : {};
  const lines = [
    MANAGED_START_MARKER,
    '## Terms & Conventions',
    '',
  ];
  const items = Array.isArray(doc?.context) ? doc.context : [];
  if (items.length === 0) {
    lines.push('_No context conventions recorded yet._');
  } else {
    for (const item of items) lines.push(formatItemLine(item));
  }
  lines.push('', '## How to Verify', '');
  if (cm.verifyCmd) lines.push(`- Verify command: \`${cleanSingleLineText(cm.verifyCmd)}\``);
  if (Number.isInteger(cm.expectedPassCount)) lines.push(`- Expected pass count: ${cm.expectedPassCount}`);
  if (!cm.verifyCmd && !Number.isInteger(cm.expectedPassCount)) {
    lines.push('- _No verification command recorded yet._');
  }
  if (Array.isArray(cm.terms) && cm.terms.length > 0) {
    lines.push('', '## Glossary Tags', '', ...cm.terms.map((t) => `- ${cleanSingleLineText(t)}`));
  }
  if (cm.notes) {
    lines.push('', '## Notes', '', cleanSingleLineText(cm.notes));
  }
  lines.push(MANAGED_END_MARKER);
  return lines.join('\n');
}

function renderContextMarkdown(doc, existingText = '') {
  const block = renderContextManagedBlock(doc);
  return spliceManagedBlock(existingText, block, ['# Project Context (CONTEXT)']);
}

function parseContextMetaFromMarkdown(mdText) {
  const out = {};
  const cmdMatch = String(mdText || '').match(/Verify command:\s*`([^`]+)`/i);
  if (cmdMatch) {
    const cleanCmd = sanitizeParsedMarkdownText(cmdMatch[1], 160);
    if (cleanCmd && !/^_.*_$/.test(cleanCmd)) out.verifyCmd = cleanCmd;
  }
  const epcMatch = String(mdText || '').match(/Expected pass count:\s*(\d+)/i);
  if (epcMatch) out.expectedPassCount = Number(epcMatch[1]);
  const lines = String(mdText || '').split(/\r?\n/);
  let inGlossary = false;
  const terms = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (/^##\s+Glossary Tags(?:\s|$)/i.test(t)) { inGlossary = true; continue; }
    if (/^##\s+/.test(t)) { inGlossary = false; continue; }
    if (inGlossary && /^[-*]\s+/.test(t)) {
      const cleanTerm = sanitizeParsedMarkdownText(t.replace(/^[-*]\s+/, ''), 80);
      if (cleanTerm && !/^_.*_$/.test(cleanTerm)) terms.push(cleanTerm);
    }
  }
  if (terms.length > 0) out.terms = [...new Set(terms)];
  return Object.keys(out).length > 0 ? out : null;
}

function renderProgressManagedBlock(doc) {
  const items = Array.isArray(doc?.progress) ? doc.progress : [];
  const lines = [
    MANAGED_START_MARKER,
    '## Slate Recorded Progress',
    '',
  ];
  if (items.length === 0) {
    lines.push('_No progress entries recorded yet._');
  } else {
    for (const item of items) lines.push(formatItemLine(item));
  }
  lines.push(MANAGED_END_MARKER);
  return lines.join('\n');
}

function renderProgressMarkdown(doc, existingText = '') {
  const block = renderProgressManagedBlock(doc);
  return spliceManagedBlock(existingText, block, ['# Project Progress (PROGRESS)']);
}

export function safeAdrFileName(decisionId) {
  const clean = String(decisionId || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'decision';
  return `ADR-${clean}.md`;
}

function renderAdrManagedBlock(item) {
  const status = item.status === 'superseded' ? 'Superseded' : 'Active';
  const lines = [
    MANAGED_START_MARKER,
    `- Status: ${status}`,
    ...(item.status === 'superseded' && item.supersededBy ? [`- Superseded by: ${item.supersededBy}`] : []),
    '',
    '## Decision',
    '',
    formatItemLine(item),
    MANAGED_END_MARKER,
  ];
  return lines.join('\n');
}

function renderAdrMarkdown(item, existingText = '') {
  const block = renderAdrManagedBlock(item);
  return spliceManagedBlock(existingText, block, [`# ADR (${item.id})`]);
}

function renderRulesManagedBlock(rules = []) {
  const lines = [
    MANAGED_START_MARKER,
    '## Slate Managed Rules',
    '',
  ];
  const list = Array.isArray(rules) ? rules : [];
  if (list.length === 0) {
    lines.push('_No project rules recorded yet._');
  } else {
    for (const r of list) {
      if (!r || !r.text) continue;
      const box = r.active === false ? ' ' : 'x';
      const meta = [
        `id=${r.id}`,
        `active=${r.active === false ? 'false' : 'true'}`,
        `source=${cleanSingleLineText(r.source || 'manual').replace(/\s+/g, '_')}`,
        `created=${Number(r.createdAt) || 0}`,
        `updated=${Number(r.updatedAt) || 0}`,
      ];
      lines.push(`- [${box}] ${cleanSingleLineText(r.text)} <!-- slate:rule ${meta.join(' ')} -->`);
    }
  }
  lines.push(MANAGED_END_MARKER);
  return lines.join('\n');
}

function leadingIndentColumns(rawLine) {
  return String(rawLine || '').replace(/\t/g, '    ').match(/^ */)[0].length;
}

function stepCodeFenceState(rawLine, openFence) {
  const expanded = String(rawLine || '').replace(/\t/g, '    ');
  if (!openFence) {
    const openMatch = expanded.match(/^(?<prefix>(?: {0,3}(?:[-*+]|\d+[.)])\s+| {0,3}>\s*)*)(?<indent> *)(?<fence>`{3,}|~{3,})(?<info>.*)$/);
    if (!openMatch) return { toggled: false, openFence };
    const prefix = openMatch.groups.prefix || '';
    const hasContainer = Boolean(prefix);
    const localIndent = openMatch.groups.indent.length;
    if (localIndent >= 4) return { toggled: false, openFence };
    const char = openMatch.groups.fence[0];
    if (char === '`' && openMatch.groups.info.includes('`')) return { toggled: false, openFence };
    return {
      toggled: true,
      openFence: {
        char,
        len: openMatch.groups.fence.length,
        inContainer: hasContainer,
        closeMaxIndent: hasContainer ? prefix.length + 3 : 3,
      },
    };
  }
  if (!openFence.inContainer && leadingIndentColumns(expanded) >= 4) {
    return { toggled: false, openFence };
  }
  const closePattern = openFence.inContainer
    ? /^(?: {0,3}>\s*)*(?<indent> *)(?<fence>`{3,}|~{3,})\s*$/
    : /^ {0,3}(?<fence>`{3,}|~{3,})\s*$/;
  const closeMatch = expanded.match(closePattern);
  if (closeMatch && (!openFence.inContainer || (closeMatch.groups.indent?.length || 0) <= (openFence.closeMaxIndent ?? 3))) {
    const fence = closeMatch.groups.fence;
    if (fence[0] === openFence.char && fence.length >= openFence.len) {
      return { toggled: true, openFence: null };
    }
  }
  return { toggled: false, openFence };
}

function maskInlineCodeSpans(line) {
  return String(line || '').replace(/(`+)([^\n]*?)\1/g, (full) => ' '.repeat(full.length));
}

function stepRawHtmlOrCommentState(rawLine, state) {
  let inComment = Boolean(state?.inHtmlComment);
  let rawTag = state?.rawHtmlTag || '';
  let rest = String(rawLine || '');
  let maskedRest = maskInlineCodeSpans(rest);
  let skipLine = inComment || Boolean(rawTag);
  let openedUnclosedComment = false;
  let sawPrefixText = false;
  while (rest) {
    if (inComment) {
      const endIdx = rest.indexOf('-->');
      if (endIdx < 0) return { skipLine: true, inHtmlComment: true, rawHtmlTag: rawTag, openedUnclosedComment };
      inComment = false;
      rest = rest.slice(endIdx + 3);
      maskedRest = maskInlineCodeSpans(rest);
      if (!rest.trim() && !rawTag) return { skipLine: true, inHtmlComment: false, rawHtmlTag: '' };
      continue;
    }
    if (rawTag) {
      const closeRe = new RegExp(`<\\/${rawTag}\\s*>`, 'i');
      const m = rest.match(closeRe);
      if (!m) return { skipLine: true, inHtmlComment: false, rawHtmlTag: rawTag, openedUnclosedComment };
      rawTag = '';
      rest = rest.slice(m.index + m[0].length);
      maskedRest = maskInlineCodeSpans(rest);
      if (!rest.trim()) return { skipLine: true, inHtmlComment: false, rawHtmlTag: '' };
      continue;
    }
    const commentIdx = maskedRest.indexOf('<!--');
    // CommonMark Type 1 raw HTML blocks (<pre>/<script>/<style>) only start at block/line start, never inside list items or prose.
    const tagMatch = !sawPrefixText ? maskedRest.match(/^ {0,3}<(pre|script|style)(?=[\s>])[^>]*>/i) : null;
    const tagIdx = tagMatch ? tagMatch.index : -1;
    if (commentIdx >= 0 && (tagIdx < 0 || commentIdx <= tagIdx)) {
      const prefix = rest.slice(0, commentIdx);
      if (prefix.trim()) sawPrefixText = true;
      const afterStart = rest.slice(commentIdx + 4);
      const endIdx = afterStart.indexOf('-->');
      if (endIdx < 0) {
        openedUnclosedComment = true;
        return {
          skipLine: !prefix.trim() && !sawPrefixText,
          inHtmlComment: true,
          rawHtmlTag: '',
          openedUnclosedComment: true,
          unclosedTail: rest.slice(commentIdx),
        };
      }
      rest = `${prefix}${afterStart.slice(endIdx + 3)}`;
      maskedRest = maskInlineCodeSpans(rest);
      continue;
    }
    if (tagIdx >= 0) {
      const tagName = tagMatch[1].toLowerCase();
      const afterOpen = rest.slice(tagIdx + tagMatch[0].length);
      const closeRe = new RegExp(`<\\/${tagName}\\s*>`, 'i');
      const closeM = afterOpen.match(closeRe);
      if (!closeM) {
        return {
          skipLine: !rest.slice(0, tagIdx).trim(),
          inHtmlComment: false,
          rawHtmlTag: tagName,
          openedUnclosedComment: false,
        };
      }
      rest = `${rest.slice(0, tagIdx)}${afterOpen.slice(closeM.index + closeM[0].length)}`;
      maskedRest = maskInlineCodeSpans(rest);
      continue;
    }
    break;
  }
  return { skipLine, inHtmlComment: inComment, rawHtmlTag: rawTag, openedUnclosedComment };
}

function stripPlainRuleLinesOutsideManagedBlock(existingText, removePlainRuleTexts = []) {
  const src = String(existingText || '');
  const targets = new Set(
    (Array.isArray(removePlainRuleTexts) ? removePlainRuleTexts : [])
      .map((raw) => sanitizeParsedMarkdownText(raw, 240))
      .filter(Boolean),
  );
  if (!src || targets.size === 0) return src;
  const matchedRawByTarget = new Map();
  const range = findManagedBlockRange(src);
  const lines = src.split(/\r?\n/);
  const kept = [];
  let offset = 0;
  let openFence = null;
  let htmlState = { inHtmlComment: false, rawHtmlTag: '' };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineStart = offset;
    const lineEnd = lineStart + line.length;
    offset = lineEnd + 1;
    const inManaged = Boolean(range && lineStart >= range.startIdx && lineEnd <= range.blockEnd);
    if (!inManaged) {
      let commentStep = { skipLine: false, openedUnclosedComment: false, unclosedTail: '' };
      if (!openFence) {
        commentStep = stepRawHtmlOrCommentState(line, htmlState);
        htmlState = { inHtmlComment: commentStep.inHtmlComment, rawHtmlTag: commentStep.rawHtmlTag };
        if (commentStep.skipLine) {
          kept.push(line);
          continue;
        }
      }
      const fenceStep = stepCodeFenceState(line, openFence);
      openFence = fenceStep.openFence;
      if (fenceStep.toggled || openFence || leadingIndentColumns(line) >= 4) {
        kept.push(line);
        continue;
      }
      const trimmed = line.trim();
      const plain = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
      if (plain && !/<!--\s*slate:rule\s+/i.test(trimmed)) {
        const bodyForParse = commentStep.openedUnclosedComment && commentStep.unclosedTail
          ? plain[2].slice(0, Math.max(0, plain[2].length - commentStep.unclosedTail.length))
          : plain[2];
        const rawBody = cleanSingleLineText(bodyForParse.replace(/<!--[\s\S]*?-->/g, ''));
        const parsedText = sanitizeParsedMarkdownText(rawBody, 240);
        if (parsedText && targets.has(parsedText)) {
          const isMatch = !matchedRawByTarget.has(parsedText) || matchedRawByTarget.get(parsedText) === rawBody;
          if (isMatch) {
            if (!matchedRawByTarget.has(parsedText)) matchedRawByTarget.set(parsedText, rawBody);
            if (commentStep.openedUnclosedComment && commentStep.unclosedTail) {
              kept.push(commentStep.unclosedTail);
            }
            continue;
          }
        }
      }
    }
    kept.push(line);
  }
  return kept.join('\n');
}

function renderRulesMarkdown(rules = [], existingText = '', opts = {}) {
  const cleanedExisting = stripPlainRuleLinesOutsideManagedBlock(existingText, opts?.removePlainRuleTexts);
  const block = renderRulesManagedBlock(rules);
  return spliceManagedBlock(cleanedExisting, block, [
    '# Project Rules',
    '',
    '<!-- Managed by DSH-Slate. Use `0.3.x` Rules tab or tool rules to manage. -->',
  ]);
}

function parseRulesFromMarkdown(mdText) {
  const rules = [];
  const seen = new Set();
  const seenTexts = new Set();
  const plainCandidates = [];
  const lines = String(mdText || '').split(/\r?\n/);
  let idx = 0;
  let openFence = null;
  let htmlState = { inHtmlComment: false, rawHtmlTag: '' };
  for (const raw of lines) {
    let commentStep = { skipLine: false, openedUnclosedComment: false, unclosedTail: '' };
    if (!openFence) {
      commentStep = stepRawHtmlOrCommentState(raw, htmlState);
      htmlState = { inHtmlComment: commentStep.inHtmlComment, rawHtmlTag: commentStep.rawHtmlTag };
      if (commentStep.skipLine) continue;
    }
    const fenceStep = stepCodeFenceState(raw, openFence);
    openFence = fenceStep.openFence;
    if (fenceStep.toggled || openFence || leadingIndentColumns(raw) >= 4) continue;
    const rawForParse = commentStep.openedUnclosedComment && commentStep.unclosedTail
      ? raw.slice(0, Math.max(0, raw.length - commentStep.unclosedTail.length))
      : raw;
    const line = rawForParse.trim();
    const m = line.match(/^[-*]\s+\[([ xX])\]\s+(.+?)\s+<!--\s*slate:rule\s+([^>]+?)\s*-->$/);
    if (m) {
      const attrs = parseMetaPairs(m[3]);
      const id = safeParsedId(attrs.id, 'rule', ++idx);
      if (seen.has(id)) continue;
      seen.add(id);
      const text = sanitizeParsedMarkdownText(m[2], 240);
      if (!text) continue;
      seenTexts.add(text);
      rules.push({
        id,
        text,
        active: attrs.active !== 'false' && m[1].toLowerCase() === 'x',
        source: safeParsedSource(attrs.source, 'manual'),
        createdAt: Number(attrs.created) || 0,
        updatedAt: Number(attrs.updated) || 0,
      });
      continue;
    }
    const plain = line.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
    if (plain) {
      const text = sanitizeParsedMarkdownText(plain[2].replace(/<!--[\s\S]*?-->/g, ''), 240);
      if (!text || /^_.*_$/.test(text)) continue;
      plainCandidates.push({ text, active: plain[1].toLowerCase() === 'x' });
    }
  }
  for (const cand of plainCandidates) {
    if (seenTexts.has(cand.text)) continue;
    seenTexts.add(cand.text);
    const id = `rule_ext_${createHash('sha256').update(cand.text).digest('hex').slice(0, 8)}`;
    if (!seen.has(id)) {
      seen.add(id);
      rules.push({
        id,
        text: cand.text,
        active: cand.active,
        source: 'repo-file',
        createdAt: 0,
        updatedAt: 0,
      });
    }
  }
  return rules;
}

/**
 * Synchronously inspect all mapped files + ADR directory for initial baseline/presence tracking (P2 #14).
 */
export function collectRepoFileStatesSync(repoRoot, docsPaths = null, nowMs = Date.now()) {
  const cfg = readSlateConfigSync(repoRoot);
  if (!cfg.valid) return null;
  const paths = docsPaths || cfg.paths;
  const states = {};
  for (const [secKey, rel] of [['spec', paths.spec], ['context', paths.context], ['progress', paths.progress], ['rules', paths.rules]]) {
    const check = resolveSafeRepoPathSync(cfg.repoRoot, rel, { allowMarkdownOnly: true });
    if (!check.ok) continue;
    if (!existsSync(check.abs)) {
      states[check.rel] = { exists: false, hash: null, section: secKey, at: nowMs };
      continue;
    }
    try {
      const st = lstatSync(check.abs);
      if (!st.isFile()) continue;
      states[check.rel] = { exists: true, hash: sha256Text(readFileSync(check.abs, 'utf8')), section: secKey, at: nowMs };
    } catch {
      // keep missing on read error
    }
  }
  const adrDirCheck = resolveSafeRepoPathSync(cfg.repoRoot, paths.decision, { allowDirectory: true, allowMarkdownOnly: false });
  if (adrDirCheck.ok && existsSync(adrDirCheck.abs)) {
    try {
      const entries = readdirSync(adrDirCheck.abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const ent of entries) {
        if (!ent.isFile() || !isMarkdownDocRel(ent.name)) continue;
        const adrRel = `${adrDirCheck.rel}/${ent.name}`;
        const fCheck = resolveSafeRepoPathSync(cfg.repoRoot, adrRel, { allowMarkdownOnly: true });
        if (!fCheck.ok || !existsSync(fCheck.abs)) continue;
        const st = lstatSync(fCheck.abs);
        if (!st.isFile()) continue;
        states[fCheck.rel] = { exists: true, hash: sha256Text(readFileSync(fCheck.abs, 'utf8')), section: 'decision', at: nowMs };
      }
    } catch {
      // ignore dir read errors
    }
  }
  return { config: cfg, paths, fileHashes: states };
}

/**
 * Synchronously parse all mapped repository docs when `docs/.slate.json` is valid.
 * Tracks `presentSections` & `readErrors` explicitly so confirmed deletions clear cached facts (P2 #13).
 */
export function readRepoDocsSync(repoRoot, overridePaths = null) {
  const cfg = readSlateConfigSync(repoRoot);
  if (!cfg.valid) return null;
  const paths = overridePaths || cfg.paths;

  const doc = { version: 1, spec: [], context: [], decision: [], progress: [] };
  let rules = [];
  const fileHashes = {};
  const decisionByRel = {};
  const presentSections = { spec: false, context: false, decision: false, progress: false, rules: false };
  const readErrors = [];

  const readFileIfSafe = (relPath, sectionName) => {
    const check = resolveSafeRepoPathSync(cfg.repoRoot, relPath, { allowMarkdownOnly: true });
    if (!check.ok) return { exists: false, text: null, error: true };
    if (!existsSync(check.abs)) {
      fileHashes[check.rel] = { exists: false, hash: null, section: sectionName, at: Date.now() };
      return { exists: false, text: null, error: false };
    }
    try {
      const st = lstatSync(check.abs);
      if (!st.isFile()) return { exists: false, text: null, error: true };
      const text = readFileSync(check.abs, 'utf8');
      fileHashes[check.rel] = { exists: true, hash: sha256Text(text), section: sectionName, mtimeMs: st.mtimeMs, size: st.size };
      return { exists: true, rel: check.rel, text, error: false };
    } catch {
      readErrors.push(check.rel);
      return { exists: true, text: null, error: true };
    }
  };

  const specFile = readFileIfSafe(paths.spec, 'spec');
  if (!specFile.error && specFile.exists) {
    presentSections.spec = true;
    doc.spec = parseItemsFromMarkdown(specFile.text, 'spec');
  }

  const ctxFile = readFileIfSafe(paths.context, 'context');
  if (!ctxFile.error && ctxFile.exists) {
    presentSections.context = true;
    doc.context = parseItemsFromMarkdown(ctxFile.text, 'context');
    const cm = parseContextMetaFromMarkdown(ctxFile.text);
    if (cm) doc.contextMeta = cm;
  }

  const progFile = readFileIfSafe(paths.progress, 'progress');
  if (!progFile.error && progFile.exists) {
    presentSections.progress = true;
    doc.progress = parseItemsFromMarkdown(progFile.text, 'progress');
  }

  const adrDirCheck = resolveSafeRepoPathSync(cfg.repoRoot, paths.decision, { allowDirectory: true, allowMarkdownOnly: false });
  if (adrDirCheck.ok && existsSync(adrDirCheck.abs)) {
    try {
      const entries = readdirSync(adrDirCheck.abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const ent of entries) {
        if (!ent.isFile() || !isMarkdownDocRel(ent.name)) continue;
        const adrRel = `${adrDirCheck.rel}/${ent.name}`;
        const f = readFileIfSafe(adrRel, 'decision');
        if (f.error || !f.exists) continue;
        presentSections.decision = true;
        const parsed = parseItemsFromMarkdown(f.text, 'decision');
        decisionByRel[f.rel] = parsed;
        for (const item of parsed) doc.decision.push(item);
      }
    } catch {
      readErrors.push(adrDirCheck.rel);
    }
  }

  const rulesFile = readFileIfSafe(paths.rules, 'rules');
  if (!rulesFile.error && rulesFile.exists) {
    presentSections.rules = true;
    rules = parseRulesFromMarkdown(rulesFile.text);
  }

  return {
    config: cfg,
    paths,
    doc,
    rules,
    fileHashes,
    decisionByRel,
    presentSections,
    readErrors,
  };
}

async function readBeforeSnapshot(repoRoot, relPath, opts = {}) {
  const check = await resolveSafeRepoPath(repoRoot, relPath, opts);
  if (!check.ok) {
    return { ok: false, reason: check.reason, relPath };
  }
  let existed = false;
  let beforeText = null;
  let beforeHash = null;
  try {
    beforeText = await readFile(check.abs, 'utf8');
    existed = true;
    beforeHash = sha256Text(beforeText);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  return { ok: true, rel: check.rel, abs: check.abs, realRoot: check.realRoot, existed, beforeText, beforeHash };
}

export async function rollbackRepoWrites(repoRoot, appliedSnapshots = [], opts = {}) {
  if (!Array.isArray(appliedSnapshots) || appliedSnapshots.length === 0) {
    return { ok: true, restored: 0, skipped: 0 };
  }
  const realRoot = await realpath(repoRoot);
  const errors = [];
  let restored = 0;
  let skipped = 0;
  for (let i = appliedSnapshots.length - 1; i >= 0; i -= 1) {
    const snap = appliedSnapshots[i];
    if (!snap || typeof snap.rel !== 'string') continue;
    try {
      const allowCfg = snap.rel.toLowerCase() === SLATE_CONFIG_REL.toLowerCase();
      const allowAg = isAgentRulesRel(snap.rel);
      const check = await resolveSafeRepoPath(realRoot, snap.rel, {
        allowConfig: allowCfg,
        allowAgents: allowAg,
        allowMarkdownOnly: !allowCfg && !allowAg,
      });
      if (!check.ok) {
        throw new Error(`Unsafe rollback target (${check.reason})`);
      }
      const liveSnap = await openNoFollowRead(check.abs);
      if (opts.onlyIfCurrentMatchesAfterHash === true) {
        if (!('expectedAfterHash' in snap) || snap.expectedAfterHash === undefined || liveSnap.hash !== snap.expectedAfterHash) {
          skipped += 1;
          continue;
        }
      }
      const expectedBefore = opts.onlyIfCurrentMatchesAfterHash === true
        ? snap.expectedAfterHash
        : ('expectedAfterHash' in snap && snap.expectedAfterHash !== undefined ? snap.expectedAfterHash : liveSnap.hash);
      if (!snap.existed) {
        await removeSafeRepoFile(realRoot, check.rel, { expectedBeforeHash: expectedBefore });
      } else {
        await writeAtomicText(realRoot, check.rel, snap.beforeText ?? '', { expectedBeforeHash: expectedBefore });
      }
      restored += 1;
    } catch (err) {
      errors.push({ rel: snap.rel, message: err?.message || 'rollback failed' });
    }
  }
  if (errors.length > 0) {
    const rbErr = new Error(`Repository rollback failed for ${errors.map((e) => e.rel).join(', ')}`);
    rbErr.code = 'SLATE_ROLLBACK_FAILED';
    rbErr.rollbackErrors = errors;
    throw rbErr;
  }
  return { ok: true, restored, skipped };
}

/**
 * Sync repository Markdown files with `doc` + `rules` for affected targets.
 * Preflights ALL targets against `recordedHashes` before writing anything and rolls back on error.
 */
export async function syncRepoMarkdownFiles({
  repoRoot,
  paths,
  doc,
  rules,
  sections = ['spec', 'context', 'decision', 'progress', 'rules'],
  openQuestions = [],
  removePlainRuleTexts = [],
  recordedHashes = null,
  adrRelById = null,
  nowMs = Date.now(),
  onBeforeCommitRepoWrites = null,
  onAfterCleanRollback = null,
  _beforeWrite = null,
}) {
  const cfg = await readSlateConfig(repoRoot);
  const realRoot = cfg.valid ? cfg.repoRoot : await realpath(repoRoot);
  const safePaths = paths || (cfg.valid ? cfg.paths : DEFAULT_REPO_DOC_PATHS);
  const secSet = new Set(sections);

  /** @type {Array<{ relPath: string, section: string, builder: (existing: string) => string }>} */
  const specs = [];
  if (secSet.has('spec')) specs.push({ relPath: safePaths.spec, section: 'spec', builder: (existing) => renderSpecMarkdown(doc, openQuestions, existing) });
  if (secSet.has('context')) specs.push({ relPath: safePaths.context, section: 'context', builder: (existing) => renderContextMarkdown(doc, existing) });
  if (secSet.has('progress')) specs.push({ relPath: safePaths.progress, section: 'progress', builder: (existing) => renderProgressMarkdown(doc, existing) });
  if (secSet.has('rules')) specs.push({ relPath: safePaths.rules, section: 'rules', builder: (existing) => renderRulesMarkdown(rules, existing, { removePlainRuleTexts }) });
  if (secSet.has('decision')) {
    const adrDirCheck = await resolveSafeRepoPath(realRoot, safePaths.decision, { allowDirectory: true, allowMarkdownOnly: false });
    if (!adrDirCheck.ok) {
      throw new Error(`Unsafe ADR path (${adrDirCheck.reason})`);
    }
    const decisions = Array.isArray(doc?.decision) ? doc.decision : [];
    for (const item of decisions) {
      if (!item || !item.id) continue;
      const customRel = adrRelById && typeof adrRelById[item.id] === 'string' && adrRelById[item.id].startsWith(`${adrDirCheck.rel}/`)
        ? adrRelById[item.id]
        : `${adrDirCheck.rel}/${safeAdrFileName(item.id)}`;
      specs.push({ relPath: customRel, section: 'decision', builder: (existing) => renderAdrMarkdown(item, existing) });
    }
  }

  // Preflight every target before modifying ANY file on disk.
  const planned = [];
  const conflictRelPaths = [];
  const hasBaseline = recordedHashes && typeof recordedHashes === 'object' && Object.keys(recordedHashes).length > 0;
  for (const sp of specs) {
    const snap = await readBeforeSnapshot(realRoot, sp.relPath, { allowMarkdownOnly: true });
    if (!snap.ok) {
      throw new Error(`Unsafe repo path (${snap.reason})`);
    }
    if (hasBaseline) {
      const rec = recordedHashes[snap.rel];
      if (rec) {
        if (rec.exists === false) {
          if (snap.existed) conflictRelPaths.push(snap.rel);
        } else if (rec.hash) {
          if (!snap.existed || snap.beforeHash !== rec.hash) {
            conflictRelPaths.push(snap.rel);
          }
        }
      } else if (snap.existed && sp.section !== 'decision') {
        conflictRelPaths.push(snap.rel);
      } else if (snap.existed && sp.section === 'decision') {
        // An untracked ADR file on disk not recorded in baseline hashes counts as external conflict if it differs from planned render.
        const plannedText = sp.builder('');
        if (sha256Text(plannedText) !== snap.beforeHash) {
          conflictRelPaths.push(snap.rel);
        }
      }
    }
    const nextText = sp.builder(snap.beforeText || '');
    const afterHash = sha256Text(nextText);
    planned.push({
      ...snap,
      section: sp.section,
      nextText,
      afterHash,
    });
  }

  if (conflictRelPaths.length > 0) {
    return {
      ok: false,
      reason: 'conflict',
      conflictRelPaths: [...new Set(conflictRelPaths)],
      patches: [],
      fileHashes: {},
    };
  }

  const changedPlanned = planned.filter((item) => !item.existed || item.beforeText !== item.nextText);
  if (changedPlanned.length > 0 && typeof onBeforeCommitRepoWrites === 'function') {
    await onBeforeCommitRepoWrites(
      realRoot,
      changedPlanned.map((item) => ({
        rel: item.rel,
        existed: item.existed,
        beforeText: item.beforeText,
        expectedAfterHash: item.afterHash,
      })),
    );
  }

  const fileHashes = {};
  const patches = [];
  const writtenSnaps = [];
  try {
    for (const item of planned) {
      fileHashes[item.rel] = { exists: true, hash: item.afterHash, section: item.section, at: nowMs };
      if (!item.existed || item.beforeText !== item.nextText) {
        if (typeof _beforeWrite === 'function') {
          await _beforeWrite(item.rel);
        }
        await writeAtomicText(realRoot, item.rel, item.nextText, { expectedBeforeHash: item.beforeHash });
        writtenSnaps.push({
          rel: item.rel,
          existed: item.existed,
          beforeText: item.beforeText,
          expectedAfterHash: item.afterHash,
        });
        patches.push({
          relPath: item.rel,
          section: item.section,
          existedBefore: item.existed,
          beforeText: item.beforeText,
          beforeHash: item.beforeHash,
          afterHash: item.afterHash,
        });
      }
    }
  } catch (err) {
    try {
      await rollbackRepoWrites(realRoot, writtenSnaps, { onlyIfCurrentMatchesAfterHash: true });
      if (typeof onAfterCleanRollback === 'function') {
        await onAfterCleanRollback();
      }
    } catch (rbErr) {
      err.rollbackError = rbErr;
    }
    throw err;
  }

  return { ok: true, patches, fileHashes, rollbackSnapshots: writtenSnaps };
}

/**
 * Revert repository Markdown patches ONLY if `repoRoot` matches and current on-disk hashes still match `afterHash`.
 * Preflights all patches before modifying disk, re-verifies each file right before touch, and rolls back if an intermediate step fails.
 */
export async function applyRepoFilePatchesUndo(repoRoot, repoFilePatches = [], opts = {}) {
  if (!Array.isArray(repoFilePatches) || repoFilePatches.length === 0) {
    return { ok: true, updatedHashes: {}, rollbackSnapshots: [] };
  }
  let realRoot;
  try {
    realRoot = await realpath(repoRoot);
  } catch {
    return { ok: false, reason: 'invalid-root', targetPath: repoFilePatches[0]?.relPath || 'docs' };
  }
  if (opts.expectedRepoRoot) {
    let expectedReal = null;
    try {
      expectedReal = await realpath(opts.expectedRepoRoot);
    } catch {
      return { ok: false, reason: 'repo-root-mismatch', targetPath: repoFilePatches[0]?.relPath || 'docs' };
    }
    if (expectedReal !== realRoot) {
      return { ok: false, reason: 'repo-root-mismatch', targetPath: repoFilePatches[0]?.relPath || 'docs' };
    }
  }

  const verified = [];
  for (const p of repoFilePatches) {
    const check = await resolveSafeRepoPath(realRoot, p.relPath, { allowMarkdownOnly: true });
    if (!check.ok) {
      return { ok: false, reason: check.reason === 'symlink-forbidden' ? 'symlink-forbidden' : 'invalid-path', targetPath: p.relPath };
    }
    const snap = await openNoFollowRead(check.abs);
    const currentHash = snap.hash;
    if (currentHash !== p.afterHash) {
      return {
        ok: false,
        reason: 'conflict',
        targetPath: p.relPath,
        baseHash: p.beforeHash || null,
        expectedHash: p.afterHash,
        currentHash,
      };
    }
    verified.push({ ...p, abs: check.abs, rel: check.rel, existed: snap.existed, beforeTextUndo: snap.text, currentHash });
  }

  if (typeof opts.onBeforeCommitRepoWrites === 'function') {
    await opts.onBeforeCommitRepoWrites(
      realRoot,
      verified.map((v) => ({
        rel: v.rel,
        existed: v.existed,
        beforeText: v.beforeTextUndo,
        expectedAfterHash: (v.beforeText === null || v.existedBefore === false) ? null : sha256Text(v.beforeText),
      })),
    );
  }

  const updatedHashes = {};
  const undoSnapshots = [];
  let activePatch = null;
  try {
    for (const p of verified) {
      activePatch = p;
      // Re-verify symlink safety and current hash immediately before each individual file write/unlink.
      const recheck = await verifyNoSymlinkChain(realRoot, p.rel, false);
      if (!recheck.ok) {
        const err = new Error(`Unsafe target (${recheck.reason})`);
        err.code = recheck.reason === 'symlink-forbidden' ? 'SLATE_SYMLINK_FORBIDDEN' : 'SLATE_UNSAFE_PATH';
        throw err;
      }
      const liveSnap = await openNoFollowRead(p.abs);
      if (liveSnap.hash !== p.afterHash) {
        const err = new Error('Concurrent modification detected before undo');
        err.code = 'SLATE_PREWRITE_CONFLICT';
        throw err;
      }
      if (typeof opts._beforeUndoFile === 'function') {
        await opts._beforeUndoFile(p.rel);
      }
      if (p.beforeText === null || p.existedBefore === false) {
        await removeSafeRepoFile(realRoot, p.rel, { expectedBeforeHash: p.afterHash });
        undoSnapshots.push({ rel: p.rel, existed: p.existed, beforeText: p.beforeTextUndo, expectedAfterHash: null });
        updatedHashes[p.rel] = { exists: false, hash: null, section: p.section || 'doc', at: Date.now() };
      } else {
        const afterUndoHash = sha256Text(p.beforeText);
        await writeAtomicText(realRoot, p.rel, p.beforeText, { expectedBeforeHash: p.afterHash });
        undoSnapshots.push({ rel: p.rel, existed: p.existed, beforeText: p.beforeTextUndo, expectedAfterHash: afterUndoHash });
        updatedHashes[p.rel] = { exists: true, hash: afterUndoHash, section: p.section || 'doc', at: Date.now() };
      }
    }
  } catch (err) {
    try {
      await rollbackRepoWrites(realRoot, undoSnapshots, { onlyIfCurrentMatchesAfterHash: true });
      if (typeof opts.onAfterCleanRollback === 'function') {
        await opts.onAfterCleanRollback();
      }
    } catch (rbErr) {
      err.rollbackError = rbErr;
    }
    if (err?.code === 'SLATE_PREWRITE_CONFLICT' && !err.rollbackError) {
      return {
        ok: false,
        reason: 'conflict',
        targetPath: activePatch?.relPath || repoFilePatches[0]?.relPath || 'docs',
        baseHash: activePatch?.beforeHash || null,
        expectedHash: activePatch?.afterHash || null,
      };
    }
    throw err;
  }
  return { ok: true, updatedHashes, rollbackSnapshots: undoSnapshots };
}

/**
 * Compare recorded `meta.fileHashes` against live files under `repoRoot` (async).
 */
export async function detectExternalRepoEdits(repoRoot, recordedHashes = {}, docsPaths = null) {
  const cfg = await readSlateConfig(repoRoot);
  if (!cfg.valid) return [];
  const paths = docsPaths || cfg.paths;
  const recorded = recordedHashes && typeof recordedHashes === 'object' ? recordedHashes : {};
  const out = [];
  const checkedRels = new Set();

  for (const [rel, rec] of Object.entries(recorded)) {
    if (!rec || (rec.exists !== false && !rec.hash)) continue;
    const check = await resolveSafeRepoPath(cfg.repoRoot, rel, { allowMarkdownOnly: true });
    if (!check.ok) continue;
    checkedRels.add(check.rel);
    try {
      const text = await readFile(check.abs, 'utf8');
      const curHash = sha256Text(text);
      if (rec.exists === false) {
        out.push({
          relPath: check.rel,
          section: rec.section || sectionFromRel(check.rel, paths),
          kind: 'added',
          recordedHash: null,
          currentHash: curHash,
        });
      } else if (curHash !== rec.hash) {
        out.push({
          relPath: check.rel,
          section: rec.section || sectionFromRel(check.rel, paths),
          kind: 'modified',
          recordedHash: rec.hash,
          currentHash: curHash,
        });
      }
    } catch (err) {
      if (err?.code === 'ENOENT' && rec.exists !== false) {
        out.push({
          relPath: check.rel,
          section: rec.section || sectionFromRel(check.rel, paths),
          kind: 'deleted',
          recordedHash: rec.hash,
          currentHash: null,
        });
      }
    }
  }

  for (const [secKey, rel] of [['spec', paths.spec], ['context', paths.context], ['progress', paths.progress], ['rules', paths.rules]]) {
    const check = await resolveSafeRepoPath(cfg.repoRoot, rel, { allowMarkdownOnly: true });
    if (!check.ok || checkedRels.has(check.rel)) continue;
    checkedRels.add(check.rel);
    try {
      const text = await readFile(check.abs, 'utf8');
      out.push({
        relPath: check.rel,
        section: secKey,
        kind: 'added',
        recordedHash: null,
        currentHash: sha256Text(text),
      });
    } catch {
      // absent single-file target not yet created
    }
  }

  const adrCheck = await resolveSafeRepoPath(cfg.repoRoot, paths.decision, { allowDirectory: true, allowMarkdownOnly: false });
  if (adrCheck.ok) {
    try {
      const entries = await readdir(adrCheck.abs, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile() || !isMarkdownDocRel(ent.name)) continue;
        const adrRel = `${adrCheck.rel}/${ent.name}`;
        if (checkedRels.has(adrRel)) continue;
        const fCheck = await resolveSafeRepoPath(cfg.repoRoot, adrRel, { allowMarkdownOnly: true });
        if (!fCheck.ok) continue;
        const text = await readFile(fCheck.abs, 'utf8');
        out.push({
          relPath: fCheck.rel,
          section: 'decision',
          kind: 'added',
          recordedHash: null,
          currentHash: sha256Text(text),
        });
      }
    } catch {
      // ADR dir may not exist yet.
    }
  }

  return out;
}

/**
 * Synchronous variant of external-edit detection for snapshot & pre-step checks.
 */
export function detectExternalRepoEditsSync(repoRoot, recordedHashes = {}, docsPaths = null) {
  const cfg = readSlateConfigSync(repoRoot);
  if (!cfg.valid) return [];
  const paths = docsPaths || cfg.paths;
  const recorded = recordedHashes && typeof recordedHashes === 'object' ? recordedHashes : {};
  const out = [];
  const checkedRels = new Set();

  for (const [rel, rec] of Object.entries(recorded)) {
    if (!rec || (rec.exists !== false && !rec.hash)) continue;
    const check = resolveSafeRepoPathSync(cfg.repoRoot, rel, { allowMarkdownOnly: true });
    if (!check.ok) continue;
    checkedRels.add(check.rel);
    try {
      if (!existsSync(check.abs)) {
        if (rec.exists !== false) {
          out.push({
            relPath: check.rel,
            section: rec.section || sectionFromRel(check.rel, paths),
            kind: 'deleted',
            recordedHash: rec.hash,
            currentHash: null,
          });
        }
        continue;
      }
      const st = lstatSync(check.abs);
      if (!st.isFile()) continue;
      const curHash = sha256Text(readFileSync(check.abs, 'utf8'));
      if (rec.exists === false) {
        out.push({
          relPath: check.rel,
          section: rec.section || sectionFromRel(check.rel, paths),
          kind: 'added',
          recordedHash: null,
          currentHash: curHash,
        });
      } else if (curHash !== rec.hash) {
        out.push({
          relPath: check.rel,
          section: rec.section || sectionFromRel(check.rel, paths),
          kind: 'modified',
          recordedHash: rec.hash,
          currentHash: curHash,
        });
      }
    } catch {
      // Fail-open on sync check.
    }
  }

  for (const [secKey, rel] of [['spec', paths.spec], ['context', paths.context], ['progress', paths.progress], ['rules', paths.rules]]) {
    const check = resolveSafeRepoPathSync(cfg.repoRoot, rel, { allowMarkdownOnly: true });
    if (!check.ok || checkedRels.has(check.rel) || !existsSync(check.abs)) continue;
    checkedRels.add(check.rel);
    try {
      const st = lstatSync(check.abs);
      if (!st.isFile()) continue;
      out.push({
        relPath: check.rel,
        section: secKey,
        kind: 'added',
        recordedHash: null,
        currentHash: sha256Text(readFileSync(check.abs, 'utf8')),
      });
    } catch {
      // ignore
    }
  }

  const adrCheck = resolveSafeRepoPathSync(cfg.repoRoot, paths.decision, { allowDirectory: true, allowMarkdownOnly: false });
  if (adrCheck.ok && existsSync(adrCheck.abs)) {
    try {
      const entries = readdirSync(adrCheck.abs, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile() || !isMarkdownDocRel(ent.name)) continue;
        const adrRel = `${adrCheck.rel}/${ent.name}`;
        if (checkedRels.has(adrRel)) continue;
        const fCheck = resolveSafeRepoPathSync(cfg.repoRoot, adrRel, { allowMarkdownOnly: true });
        if (!fCheck.ok || !existsSync(fCheck.abs)) continue;
        const curHash = sha256Text(readFileSync(fCheck.abs, 'utf8'));
        out.push({
          relPath: fCheck.rel,
          section: 'decision',
          kind: 'added',
          recordedHash: null,
          currentHash: curHash,
        });
      }
    } catch {
      // Ignore read errors.
    }
  }
  return out;
}

function sectionFromRel(relPath, paths) {
  if (!paths) return 'doc';
  if (relPath === paths.spec) return 'spec';
  if (relPath === paths.context) return 'context';
  if (relPath === paths.progress) return 'progress';
  if (relPath === paths.rules) return 'rules';
  if (paths.decision && relPath.startsWith(`${paths.decision}/`)) return 'decision';
  return 'doc';
}

function mergeListPreferManaged(managedItems = [], existingItems = []) {
  const out = Array.isArray(managedItems) ? [...managedItems] : [];
  const seen = new Set(out.map((x) => x?.id).filter(Boolean));
  const seenTexts = new Set(out.map((x) => String(x?.text || '').trim()).filter(Boolean));
  for (const item of Array.isArray(existingItems) ? existingItems : []) {
    if (!item || !item.id) continue;
    const t = String(item.text || '').trim();
    if (!t || seen.has(item.id) || seenTexts.has(t)) continue;
    out.push(item);
    seen.add(item.id);
    seenTexts.add(t);
  }
  return out;
}

/**
 * Steps 1–4 of the 5-step init flow: read-only scan, conflict inspection, size estimate, section preview.
 * Preserves existing custom `docs/.slate.json` paths and non-empty repo docs unless explicitly overwritten.
 */
export async function buildRepoInitPreview({
  repoRoot,
  managedState = null,
  progressStrategy = 'keep-root',
  agentsPolicy = 'untouched',
  existingDocsPolicy = 'merge',
  projectId = null,
  locale = 'zh',
}) {
  const isZh = locale === 'zh';
  const safeRoot = await realpath(repoRoot);
  const existingCfg = await readSlateConfig(safeRoot);

  // Step 1: Read-only scan for manifests, test commands, and existing docs/agent files.
  const scan = {
    alreadyInitialized: Boolean(existingCfg.valid),
    hasAgentsMd: false,
    hasClaudeMd: false,
    hasRootProgressMd: false,
    rootProgressLineCount: 0,
    detectedVerifyCmd: managedState?.doc?.contextMeta?.verifyCmd || '',
    detectedFiles: [],
    existingPaths: existingCfg.valid ? existingCfg.paths : null,
  };

  for (const rel of ['AGENTS.md', 'CLAUDE.md', 'PROGRESS.md', 'package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', SLATE_CONFIG_REL]) {
    const check = await resolveSafeRepoPath(safeRoot, rel, { allowAgents: true, allowMarkdownOnly: false, allowConfig: true });
    if (!check.ok || !existsSync(check.abs)) continue;
    scan.detectedFiles.push(check.rel);
    if (check.rel === 'AGENTS.md') scan.hasAgentsMd = true;
    if (check.rel === 'CLAUDE.md') scan.hasClaudeMd = true;
    if (check.rel === 'PROGRESS.md') {
      scan.hasRootProgressMd = true;
      try {
        const content = await readFile(check.abs, 'utf8');
        scan.rootProgressLineCount = content.split(/\r?\n/).length;
      } catch {}
    }
    if (check.rel === SLATE_CONFIG_REL) scan.alreadyInitialized = true;
    if (check.rel === 'package.json' && !scan.detectedVerifyCmd) {
      try {
        const pkg = JSON.parse(await readFile(check.abs, 'utf8'));
        if (typeof pkg?.scripts?.verify === 'string' && pkg.scripts.verify.trim()) {
          scan.detectedVerifyCmd = 'npm run verify';
        } else if (typeof pkg?.scripts?.test === 'string' && pkg.scripts.test.trim() && !/no test specified/i.test(pkg.scripts.test)) {
          scan.detectedVerifyCmd = 'npm test';
        }
      } catch {}
    } else if (check.rel === 'pyproject.toml' && !scan.detectedVerifyCmd) {
      scan.detectedVerifyCmd = 'pytest';
    } else if (check.rel === 'Cargo.toml' && !scan.detectedVerifyCmd) {
      scan.detectedVerifyCmd = 'cargo test';
    } else if (check.rel === 'go.mod' && !scan.detectedVerifyCmd) {
      scan.detectedVerifyCmd = 'go test ./...';
    }
  }

  // Step 2: Conflict handling plan — preserve existing custom `docs/.slate.json` paths when valid.
  const basePaths = existingCfg.valid ? { ...existingCfg.paths } : { ...DEFAULT_REPO_DOC_PATHS };
  const chosenProgressStrategy = scan.hasRootProgressMd && progressStrategy === 'migrate-to-docs'
    ? 'migrate-to-docs'
    : (scan.hasRootProgressMd ? 'keep-root' : 'migrate-to-docs');
  const chosenAgentsPolicy = agentsPolicy === 'append-pointer' ? 'append-pointer' : 'untouched';
  const chosenExistingPolicy = existingDocsPolicy === 'overwrite' ? 'overwrite' : 'merge';

  const paths = {
    ...basePaths,
    progress: existingCfg.valid
      ? (progressStrategy === 'migrate-to-docs' ? 'docs/PROGRESS.md' : basePaths.progress)
      : (scan.hasRootProgressMd && chosenProgressStrategy === 'keep-root' ? 'PROGRESS.md' : DEFAULT_REPO_DOC_PATHS.progress),
  };

  // Scan existing mapped target files in the repository so existing content is discovered & preserved.
  const existingNonEmptyFiles = [];
  const existingRawByRel = {};
  const adrRelById = {};
  const existingParsed = { doc: { spec: [], context: [], decision: [], progress: [], contextMeta: null }, rules: [] };
  for (const [secKey, rel] of [['spec', paths.spec], ['context', paths.context], ['progress', paths.progress], ['rules', paths.rules]]) {
    const check = await resolveSafeRepoPath(safeRoot, rel, { allowMarkdownOnly: true });
    if (!check.ok || !existsSync(check.abs)) continue;
    try {
      const content = await readFile(check.abs, 'utf8');
      existingRawByRel[check.rel] = content;
      if (content.trim()) {
        if (!scan.detectedFiles.includes(check.rel)) scan.detectedFiles.push(check.rel);
        existingNonEmptyFiles.push(check.rel);
      }
      if (secKey === 'rules') {
        existingParsed.rules = parseRulesFromMarkdown(content);
      } else {
        existingParsed.doc[secKey] = parseItemsFromMarkdown(content, secKey);
        if (secKey === 'context') {
          existingParsed.doc.contextMeta = parseContextMetaFromMarkdown(content);
        }
      }
    } catch {}
  }
  const adrCheck = await resolveSafeRepoPath(safeRoot, paths.decision, { allowDirectory: true, allowMarkdownOnly: false });
  if (adrCheck.ok && existsSync(adrCheck.abs)) {
    try {
      const entries = await readdir(adrCheck.abs, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile() || !isMarkdownDocRel(ent.name)) continue;
        const adrRel = `${adrCheck.rel}/${ent.name}`;
        const fCheck = await resolveSafeRepoPath(safeRoot, adrRel, { allowMarkdownOnly: true });
        if (!fCheck.ok) continue;
        const content = await readFile(fCheck.abs, 'utf8');
        existingRawByRel[fCheck.rel] = content;
        if (content.trim()) existingNonEmptyFiles.push(fCheck.rel);
        for (const it of parseItemsFromMarkdown(content, 'decision')) {
          existingParsed.doc.decision.push(it);
          if (it?.id) adrRelById[it.id] = fCheck.rel;
        }
      }
    } catch {}
  }

  // Merge managed items & existing disk items unless `existingDocsPolicy === 'overwrite'`.
  const managedDoc = managedState?.doc ? JSON.parse(JSON.stringify(managedState.doc)) : { version: 1, spec: [], context: [], decision: [], progress: [] };
  const baseDoc = {
    version: 1,
    spec: chosenExistingPolicy === 'merge' ? mergeListPreferManaged(managedDoc.spec, existingParsed.doc.spec) : (managedDoc.spec || []),
    context: chosenExistingPolicy === 'merge' ? mergeListPreferManaged(managedDoc.context, existingParsed.doc.context) : (managedDoc.context || []),
    decision: chosenExistingPolicy === 'merge' ? mergeListPreferManaged(managedDoc.decision, existingParsed.doc.decision) : (managedDoc.decision || []),
    progress: chosenExistingPolicy === 'merge' ? mergeListPreferManaged(managedDoc.progress, existingParsed.doc.progress) : (managedDoc.progress || []),
  };
  const mergedCm = {
    ...(chosenExistingPolicy === 'merge' ? (existingParsed.doc.contextMeta || {}) : {}),
    ...(managedDoc.contextMeta || {}),
  };
  if (scan.detectedVerifyCmd && !mergedCm.verifyCmd) mergedCm.verifyCmd = scan.detectedVerifyCmd;
  if (Object.keys(mergedCm).length > 0) baseDoc.contextMeta = mergedCm;

  const managedRules = Array.isArray(managedState?.rules) ? managedState.rules : [];
  const rules = chosenExistingPolicy === 'merge'
    ? mergeListPreferManaged(managedRules, existingParsed.rules)
    : managedRules;

  // Step 3: Open questions for unconfirmed SPEC items + character & token estimate.
  const openQuestions = Array.isArray(baseDoc.spec) && baseDoc.spec.length > 0
    ? []
    : [...(isZh ? DEFAULT_OPEN_QUESTIONS.zh : DEFAULT_OPEN_QUESTIONS.en)];

  let existingProgText = '';
  const targetProgRel = paths.progress;
  const pTargetCheck = await resolveSafeRepoPath(safeRoot, targetProgRel, { allowMarkdownOnly: true });
  if (pTargetCheck.ok && existsSync(pTargetCheck.abs)) {
    try {
      existingProgText = await readFile(pTargetCheck.abs, 'utf8');
    } catch {}
  } else if (scan.hasRootProgressMd && chosenProgressStrategy === 'migrate-to-docs') {
    const pRootCheck = await resolveSafeRepoPath(safeRoot, 'PROGRESS.md', { allowMarkdownOnly: true });
    if (pRootCheck.ok && existsSync(pRootCheck.abs)) {
      try {
        existingProgText = await readFile(pRootCheck.abs, 'utf8');
      } catch {}
    }
  }

  // Step 4: Lock deterministic per-file draft contents + preflight target hashes (preserving handwritten bodies on merge).
  const keepExistingBodies = chosenExistingPolicy === 'merge';
  const existingSpecText = keepExistingBodies ? (existingRawByRel[paths.spec] || '') : '';
  const existingContextText = keepExistingBodies ? (existingRawByRel[paths.context] || '') : '';
  const existingRulesText = keepExistingBodies ? (existingRawByRel[paths.rules] || '') : '';
  const effectiveProgText = keepExistingBodies || paths.progress === 'PROGRESS.md' ? existingProgText : '';

  const specMd = renderSpecMarkdown(baseDoc, openQuestions, existingSpecText);
  const contextMd = renderContextMarkdown(baseDoc, existingContextText);
  const progressMd = renderProgressMarkdown(baseDoc, effectiveProgText);
  const rulesMd = renderRulesMarkdown(rules, existingRulesText);
  const adrFiles = (Array.isArray(baseDoc.decision) ? baseDoc.decision : [])
    .filter((d) => d && d.id)
    .map((d) => {
      const relPath = adrRelById[d.id] || `${paths.decision}/${safeAdrFileName(d.id)}`;
      const existingAdrText = keepExistingBodies ? (existingRawByRel[relPath] || '') : '';
      return {
        relPath,
        content: renderAdrMarkdown(d, existingAdrText),
      };
    });

  const configObj = {
    version: 1,
    ...(projectId ? { projectId } : {}),
    paths,
  };
  const configText = `${JSON.stringify(configObj, null, 2)}\n`;

  const draftEntries = [
    { relPath: paths.spec, section: 'spec', content: specMd },
    { relPath: paths.context, section: 'context', content: contextMd },
    { relPath: paths.progress, section: 'progress', content: progressMd },
    { relPath: paths.rules, section: 'rules', content: rulesMd },
    ...adrFiles.map((f) => ({ relPath: f.relPath, section: 'decision', content: f.content })),
  ];

  // Snapshot target file hashes at preview time (for Step 5 race/overwrite verification).
  const targetHashes = {};
  for (const rel of [SLATE_CONFIG_REL, ...draftEntries.map((d) => d.relPath)]) {
    const allowCfg = rel === SLATE_CONFIG_REL;
    const snap = await readBeforeSnapshot(safeRoot, rel, { allowConfig: allowCfg, allowMarkdownOnly: !allowCfg });
    targetHashes[rel] = snap.ok ? (snap.existed ? snap.beforeHash : null) : 'unsafe';
  }
  const agentsContents = [];
  if (chosenAgentsPolicy === 'append-pointer') {
    for (const rel of [scan.hasAgentsMd ? 'AGENTS.md' : null, scan.hasClaudeMd ? 'CLAUDE.md' : null].filter(Boolean)) {
      const snap = await readBeforeSnapshot(safeRoot, rel, { allowAgents: true, allowMarkdownOnly: false });
      targetHashes[rel] = snap.ok ? (snap.existed ? snap.beforeHash : null) : 'unsafe';
      if (snap.ok && snap.existed && !snap.beforeText.includes(POINTER_MARKER) && !snap.beforeText.includes(SLATE_CONFIG_REL)) {
        const pointer = `\n${POINTER_MARKER} Project docs are tracked in \`${SLATE_CONFIG_REL}\`.\n`;
        agentsContents.push({ relPath: snap.rel, content: `${snap.beforeText.replace(/\s+$/, '')}\n${pointer}` });
      }
    }
  }

  const draftDigest = sha256Text(JSON.stringify({
    paths,
    agentsPolicy: chosenAgentsPolicy,
    progressStrategy: chosenProgressStrategy,
    existingDocsPolicy: chosenExistingPolicy,
    configText,
    draftEntries,
    agentsContents,
  }));

  const sections = [
    { key: 'spec', relPath: paths.spec, count: baseDoc.spec?.length || 0, preview: specMd },
    { key: 'context', relPath: paths.context, count: baseDoc.context?.length || 0, preview: contextMd },
    { key: 'progress', relPath: paths.progress, count: baseDoc.progress?.length || 0, preview: progressMd },
    {
      key: 'decision',
      relPath: paths.decision,
      count: adrFiles.length,
      preview: adrFiles.length > 0 ? adrFiles.map((f) => `### ${f.relPath}\n${f.content}`).join('\n') : '_No decisions recorded yet._',
    },
    { key: 'rules', relPath: paths.rules, count: rules.length, preview: rulesMd },
  ];

  const estimatedChars = configText.length
    + specMd.length
    + contextMd.length
    + progressMd.length
    + rulesMd.length
    + adrFiles.reduce((sum, f) => sum + f.content.length, 0);
  const estimatedTokens = Math.max(1, Math.ceil(estimatedChars / 4));

  return {
    scan,
    conflicts: {
      agentsPolicy: chosenAgentsPolicy,
      agentsFiles: [scan.hasAgentsMd ? 'AGENTS.md' : null, scan.hasClaudeMd ? 'CLAUDE.md' : null].filter(Boolean),
      progressStrategy: chosenProgressStrategy,
      hasRootProgressMd: scan.hasRootProgressMd,
      existingDocsPolicy: chosenExistingPolicy,
      existingNonEmptyFiles: [...new Set(existingNonEmptyFiles)],
    },
    estimate: {
      estimatedChars,
      estimatedTokens,
      fileCount: 5 + adrFiles.length,
      migratedItems: (baseDoc.spec?.length || 0)
        + (baseDoc.context?.length || 0)
        + (baseDoc.decision?.length || 0)
        + (baseDoc.progress?.length || 0)
        + rules.length,
      openQuestions,
    },
    paths,
    sections,
    drafts: {
      configText,
      specMd,
      contextMd,
      progressMd,
      rulesMd,
      adrFiles,
      agentsContents,
    },
    targetHashes,
    draftDigest,
    mergedDoc: baseDoc,
    rules,
    adrRelById,
  };
}

/**
 * Step 5 of the 5-step init flow: verifies preview target hashes + paths, writes content files first
 * and `docs/.slate.json` LAST, rolling back on any error (never runs `git commit`).
 */
export async function applyRepoDocsInit({
  repoRoot,
  preview,
  expectedTargetHashes = null,
  nowMs = Date.now(),
  onBeforeCommitRepoWrites = null,
  onAfterCleanRollback = null,
  _beforeWrite = null,
}) {
  const safeRoot = await realpath(repoRoot);
  const cfgCheck = await resolveSafeRepoPath(safeRoot, SLATE_CONFIG_REL, { allowConfig: true, allowMarkdownOnly: false });
  if (!cfgCheck.ok) {
    throw new Error(`Unsafe config path (${cfgCheck.reason})`);
  }

  const mappedOk = await validateMappedPaths(safeRoot, preview.paths);
  if (!mappedOk.ok) {
    throw new Error(`Unsafe mapped path (${mappedOk.reason})`);
  }
  const adrDirCheck = await resolveSafeRepoPath(safeRoot, preview.paths.decision, { allowDirectory: true, allowMarkdownOnly: false });
  if (!adrDirCheck.ok) {
    throw new Error(`Unsafe ADR dir (${adrDirCheck.reason})`);
  }

  const contentPlan = [
    { relPath: preview.paths.spec, section: 'spec', content: preview.drafts.specMd, allowAgents: false },
    { relPath: preview.paths.context, section: 'context', content: preview.drafts.contextMd, allowAgents: false },
    { relPath: preview.paths.progress, section: 'progress', content: preview.drafts.progressMd, allowAgents: false },
    { relPath: preview.paths.rules, section: 'rules', content: preview.drafts.rulesMd, allowAgents: false },
  ];
  for (const adr of preview.drafts.adrFiles || []) {
    contentPlan.push({ relPath: adr.relPath, section: 'decision', content: adr.content, allowAgents: false });
  }
  if (preview.conflicts?.agentsPolicy === 'append-pointer') {
    for (const ag of preview.drafts.agentsContents || []) {
      contentPlan.push({ relPath: ag.relPath, section: 'agents', content: ag.content, allowAgents: true });
    }
  }

  // Preflight every file (including docs/.slate.json) against expected hashes BEFORE writing anything.
  const preSnapshots = [];
  const cfgSnap = await readBeforeSnapshot(safeRoot, SLATE_CONFIG_REL, { allowConfig: true, allowMarkdownOnly: false });
  if (!cfgSnap.ok) throw new Error(`Unsafe config path (${cfgSnap.reason})`);
  if (expectedTargetHashes && SLATE_CONFIG_REL in expectedTargetHashes) {
    const curCfgHash = cfgSnap.existed ? cfgSnap.beforeHash : null;
    if (curCfgHash !== expectedTargetHashes[SLATE_CONFIG_REL]) {
      return { ok: false, blocked: true, reason: 'conflict', conflictRelPaths: [SLATE_CONFIG_REL] };
    }
  }
  for (const item of contentPlan) {
    const snap = await readBeforeSnapshot(safeRoot, item.relPath, {
      allowAgents: item.allowAgents,
      allowMarkdownOnly: !item.allowAgents,
    });
    if (!snap.ok) throw new Error(`Unsafe target path (${snap.reason})`);
    if (expectedTargetHashes && item.relPath in expectedTargetHashes) {
      const curHash = snap.existed ? snap.beforeHash : null;
      if (curHash !== expectedTargetHashes[item.relPath]) {
        return { ok: false, blocked: true, reason: 'conflict', conflictRelPaths: [item.relPath] };
      }
    }
    preSnapshots.push({ ...snap, ...item });
  }

  const allPlanned = [
    ...preSnapshots.map((item) => ({
      rel: item.rel,
      existed: item.existed,
      beforeText: item.beforeText,
      expectedAfterHash: sha256Text(item.content),
    })),
    {
      rel: cfgSnap.rel,
      existed: cfgSnap.existed,
      beforeText: cfgSnap.beforeText,
      expectedAfterHash: sha256Text(preview.drafts.configText),
    },
  ];
  if (allPlanned.length > 0 && typeof onBeforeCommitRepoWrites === 'function') {
    await onBeforeCommitRepoWrites(safeRoot, allPlanned);
  }

  const fileHashes = {};
  const writtenFiles = [];
  const writtenSnapshots = [];
  try {
    // 1. Write content files first; rollback if any intermediate write fails.
    for (const item of preSnapshots) {
      if (typeof _beforeWrite === 'function') {
        await _beforeWrite(item.rel);
      }
      const afterHash = sha256Text(item.content);
      await writeAtomicText(safeRoot, item.rel, item.content, { expectedBeforeHash: item.beforeHash });
      writtenSnapshots.push({ rel: item.rel, existed: item.existed, beforeText: item.beforeText, expectedAfterHash: afterHash });
      if (item.section !== 'agents') {
        fileHashes[item.rel] = { exists: true, hash: afterHash, section: item.section, at: nowMs };
      }
      writtenFiles.push(item.rel);
    }

    // 2. Write docs/.slate.json LAST as the activation marker.
    if (typeof _beforeWrite === 'function') {
      await _beforeWrite(cfgSnap.rel);
    }
    const cfgAfterHash = sha256Text(preview.drafts.configText);
    await writeAtomicText(safeRoot, cfgSnap.rel, preview.drafts.configText, { expectedBeforeHash: cfgSnap.beforeHash });
    writtenSnapshots.push({ rel: cfgSnap.rel, existed: cfgSnap.existed, beforeText: cfgSnap.beforeText, expectedAfterHash: cfgAfterHash });
    writtenFiles.push(cfgSnap.rel);
  } catch (err) {
    try {
      await rollbackRepoWrites(safeRoot, writtenSnapshots, { onlyIfCurrentMatchesAfterHash: true });
      if (typeof onAfterCleanRollback === 'function') {
        await onAfterCleanRollback();
      }
    } catch (rbErr) {
      err.rollbackError = rbErr;
    }
    throw err;
  }

  return {
    ok: true,
    docsPath: join(safeRoot, 'docs'),
    paths: preview.paths,
    fileHashes,
    writtenFiles,
    rollbackSnapshots: writtenSnapshots,
  };
}

/**
 * Unified canonical repository root resolver shared by write-tools and RPC handlers (P1 #7).
 * Prioritizes the active session/worktree first (when valid `.slate.json` or initializing),
 * falling back cleanly to linked main worktree or preferred stored root without disagreement.
 */
export const BRIEF_REL_PATH = '.slate/brief.md';

/**
 * Synchronize the single read-only `.slate/brief.md` file inside `repoRoot`.
 * Enforces `resolveSafeRepoPath` (symlink & traversal checks) and atomic write,
 * and never touches git or any other file in the repository.
 */
export async function syncReadOnlyBriefFile(repoRoot, markdownText) {
  const checked = await resolveSafeRepoPath(repoRoot, BRIEF_REL_PATH, { allowMarkdownOnly: true });
  if (!checked.ok) {
    return { ok: false, reason: checked.reason || 'invalid-path', relPath: BRIEF_REL_PATH };
  }
  const content = String(markdownText ?? '');
  try {
    const prev = await openNoFollowRead(checked.abs);
    if (prev.existed && prev.text === content) {
      return { ok: true, unchanged: true, relPath: checked.rel, absPath: checked.abs };
    }
    await writeAtomicText(checked.realRoot, checked.rel, content, {
      ...(prev.existed ? { expectedBeforeHash: prev.hash } : {}),
    });
    return { ok: true, unchanged: false, relPath: checked.rel, absPath: checked.abs };
  } catch (err) {
    return { ok: false, reason: err?.code === 'SLATE_PREWRITE_CONFLICT' ? 'write-conflict' : (err?.message || 'write-failed'), relPath: checked.rel };
  }
}

export function resolveWorkspaceRepoRoot({ cwd = '', roots = null, candidateRoots = [], preferredRepoRoot = '' } = {}) {
  const rawList = [
    roots?.worktree,
    cwd,
    ...candidateRoots,
    preferredRepoRoot,
    roots?.main,
  ].filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim());

  const uniqueReal = [];
  const seen = new Set();
  for (const cand of rawList) {
    if (cand === '.' || cand === '..') continue;
    let real;
    try {
      real = realpathSync(cand);
    } catch {
      real = cand;
    }
    if (!seen.has(real)) {
      seen.add(real);
      uniqueReal.push(real);
    }
  }
  if (uniqueReal.length === 0) return '';

  // Prefer the first root with a valid `docs/.slate.json` (active worktree checked before main).
  for (const r of uniqueReal) {
    if (readSlateConfigSync(r).valid) return r;
  }
  return uniqueReal[0];
}
