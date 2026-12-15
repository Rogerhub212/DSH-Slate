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
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { lstat, mkdir, open, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { renameWithRetry } from '../store.js';

async function writeAtomicText(filePath, content) {
  const dir = dirname(filePath);
  await mkdir(dir, { recursive: true });
  const tmpPath = join(dir, `.${basename(filePath)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    const handle = await open(tmpPath, 'wx', 0o644);
    try {
      await handle.writeFile(String(content ?? ''), 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(tmpPath, filePath);
  } catch (err) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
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
const MANAGED_END_MARKER = '<!-- slate:managed:end -->';
const POINTER_MARKER = '<!-- slate:docs-pointer -->';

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
 * Resolve `rawRelPath` safely inside `repoRoot` (async, verifies symlink containment on every existing prefix).
 */
export async function resolveSafeRepoPath(repoRoot, rawRelPath, opts = {}) {
  const { allowAgents = false, allowDirectory = false } = opts;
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
  if (!allowAgents && isAgentRulesRel(rel)) {
    return { ok: false, reason: 'agent-file-protected' };
  }

  let realRoot;
  try {
    realRoot = await realpath(repoRoot);
  } catch {
    return { ok: false, reason: 'root-unavailable' };
  }

  const candidateAbs = resolve(repoRoot, rel);
  const relFromRoot = relative(resolve(repoRoot), candidateAbs);
  if (!relFromRoot || relFromRoot.startsWith('..') || isAbsolute(relFromRoot)) {
    return { ok: false, reason: 'path-escapes-root' };
  }

  // Verify no existing path segment along the chain is a symlink escaping realRoot.
  const segments = rel.split('/');
  let cur = repoRoot;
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
      let targetReal;
      try {
        targetReal = await realpath(cur);
      } catch {
        return { ok: false, reason: 'dangling-symlink' };
      }
      const symRel = relative(realRoot, targetReal);
      if (symRel === '..' || symRel.startsWith(`..${sep}`) || symRel.startsWith('../') || isAbsolute(symRel)) {
        return { ok: false, reason: 'symlink-escapes-root' };
      }
      if (!allowDirectory && i === segments.length - 1 && targetReal === realRoot) {
        return { ok: false, reason: 'invalid-target' };
      }
    }
  }

  return { ok: true, rel, abs: join(realRoot, rel), realRoot };
}

/**
 * Synchronous variant for `slateContext` & pre-step checks.
 */
export function resolveSafeRepoPathSync(repoRoot, rawRelPath, opts = {}) {
  const { allowAgents = false, allowDirectory = false } = opts;
  if (!repoRoot || typeof repoRoot !== 'string') return { ok: false, reason: 'invalid-root' };
  if (hasPathSyntaxEscape(rawRelPath)) return { ok: false, reason: 'invalid-path' };
  const rel = normalizeRelativeInside(rawRelPath);
  if (!rel || isForbiddenRepoRel(rel)) return { ok: false, reason: 'forbidden-path' };
  if (!allowAgents && isAgentRulesRel(rel)) return { ok: false, reason: 'agent-file-protected' };

  let realRoot;
  try {
    realRoot = realpathSync(repoRoot);
  } catch {
    return { ok: false, reason: 'root-unavailable' };
  }

  const candidateAbs = resolve(repoRoot, rel);
  const relFromRoot = relative(resolve(repoRoot), candidateAbs);
  if (!relFromRoot || relFromRoot.startsWith('..') || isAbsolute(relFromRoot)) {
    return { ok: false, reason: 'path-escapes-root' };
  }

  const segments = rel.split('/');
  let cur = repoRoot;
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
      let targetReal;
      try {
        targetReal = realpathSync(cur);
      } catch {
        return { ok: false, reason: 'dangling-symlink' };
      }
      const symRel = relative(realRoot, targetReal);
      if (symRel === '..' || symRel.startsWith(`..${sep}`) || symRel.startsWith('../') || isAbsolute(symRel)) {
        return { ok: false, reason: 'symlink-escapes-root' };
      }
      if (!allowDirectory && i === segments.length - 1 && targetReal === realRoot) {
        return { ok: false, reason: 'invalid-target' };
      }
    }
  }

  return { ok: true, rel, abs: join(realRoot, rel), realRoot };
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
    const check = resolveSafeRepoPathSync(repoRoot, merged[key], { allowDirectory: key === 'decision' });
    if (!check.ok) {
      return { ok: false, reason: check.reason, field: key };
    }
    resolved[key] = check.rel;
  }
  return { ok: true, paths: resolved };
}

/**
 * Validate and read `<repoRoot>/docs/.slate.json` synchronously.
 * Returns `{ valid: false }` if missing, malformed, or containing unsafe path mappings.
 */
export function readSlateConfigSync(repoRoot) {
  if (!repoRoot || !existsSync(repoRoot)) return { valid: false, reason: 'root-missing' };
  const cfgCheck = resolveSafeRepoPathSync(repoRoot, SLATE_CONFIG_REL);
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
  const cfgCheck = await resolveSafeRepoPath(repoRoot, SLATE_CONFIG_REL);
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
    const src = parsed.paths && typeof parsed.paths === 'object' && !Array.isArray(parsed.paths) ? parsed.paths : {};
    const merged = {
      spec: src.spec ?? DEFAULT_REPO_DOC_PATHS.spec,
      context: src.context ?? DEFAULT_REPO_DOC_PATHS.context,
      decision: src.decision ?? DEFAULT_REPO_DOC_PATHS.decision,
      progress: src.progress ?? DEFAULT_REPO_DOC_PATHS.progress,
      rules: src.rules ?? DEFAULT_REPO_DOC_PATHS.rules,
    };
    const paths = {};
    for (const key of ['spec', 'context', 'decision', 'progress', 'rules']) {
      const c = await resolveSafeRepoPath(repoRoot, merged[key], { allowDirectory: key === 'decision' });
      if (!c.ok) return { valid: false, reason: c.reason, field: key };
      paths[key] = c.rel;
    }
    return {
      valid: true,
      configPath: cfgCheck.abs,
      docsPath: join(cfgCheck.realRoot, 'docs'),
      repoRoot: cfgCheck.realRoot,
      projectId: typeof parsed.projectId === 'string' && parsed.projectId.trim() ? parsed.projectId.trim() : null,
      paths,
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

function parseItemsFromMarkdown(mdText, sectionKey) {
  const items = [];
  const seenIds = new Set();
  const lines = String(mdText || '').split(/\r?\n/);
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
    if (/^##\s+(?:Open Questions|待定问题)\b/i.test(line)) {
      inOpenQuestions = true;
      continue;
    }
    if (/^#{1,2}\s+/.test(line)) {
      inOpenQuestions = false;
      continue;
    }

    const itemMatch = line.match(/^[-*]\s+(?:~~)?(.+?)(?:~~)?\s+<!--\s*slate:item\s+([^>]+?)\s*-->$/);
    if (itemMatch) {
      const attrs = parseMetaPairs(itemMatch[2]);
      const id = attrs.id || `${sectionKey}_md_${++fallbackIdx}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      const status = attrs.status === 'superseded' ? 'superseded' : 'active';
      const item = {
        id,
        text: itemMatch[1].replace(/^~~|~~$/g, '').trim(),
        source: attrs.source || 'user',
        status,
        createdAt: Number(attrs.created) || 0,
        updatedAt: Number(attrs.updated) || 0,
      };
      if (status === 'superseded') {
        item.supersededAt = Number(attrs.supersededAt) || item.updatedAt;
        if (attrs.supersededBy) item.supersededBy = attrs.supersededBy;
      }
      if (attrs.userMessageId) item.userMessageId = attrs.userMessageId;
      if (attrs.quote) item.quote = b64d(attrs.quote);
      if (attrs.sessionId) item.sessionId = attrs.sessionId;
      if (item.text) items.push(item);
      continue;
    }

    if (inOpenQuestions) continue;
    const plainBullet = line.match(/^[-*]\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (plainBullet) {
      const text = plainBullet[1].replace(/<!--[\s\S]*?-->/g, '').trim();
      if (!text || /^(?:None|暂无|No entries|暂无记录)/i.test(text)) continue;
      if (/^(?:Verify command|Expected pass count|验证命令|参考通过数|Verification|Terms)\s*[:：]/i.test(text)) continue;
      const synthId = `${sectionKey}_ext_${createHash('sha256').update(`${sectionKey}:${fallbackIdx}:${text}`).digest('hex').slice(0, 8)}`;
      fallbackIdx += 1;
      if (!seenIds.has(synthId)) {
        seenIds.add(synthId);
        items.push({
          id: synthId,
          text,
          source: 'repo-file',
          status: 'active',
          createdAt: 0,
          updatedAt: 0,
        });
      }
    }
  }
  return items;
}

function renderSpecMarkdown(doc, openQuestions = []) {
  const lines = [
    '# Project Specification (SPEC)',
    '',
    '<!-- Managed by DSH-Slate (`docs/.slate.json` mode). Spec entries require verified user quotes. -->',
    '',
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
  lines.push('');
  return lines.join('\n');
}

function renderContextMarkdown(doc) {
  const cm = doc?.contextMeta && typeof doc.contextMeta === 'object' ? doc.contextMeta : {};
  const lines = [
    '# Project Context (CONTEXT)',
    '',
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
  lines.push('');
  return lines.join('\n');
}

function parseContextMetaFromMarkdown(mdText) {
  const out = {};
  const cmdMatch = String(mdText || '').match(/Verify command:\s*`([^`]+)`/i);
  if (cmdMatch) out.verifyCmd = cmdMatch[1].trim();
  const epcMatch = String(mdText || '').match(/Expected pass count:\s*(\d+)/i);
  if (epcMatch) out.expectedPassCount = Number(epcMatch[1]);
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
  const src = String(existingText || '');
  const startIdx = src.indexOf(MANAGED_START_MARKER);
  const endIdx = src.indexOf(MANAGED_END_MARKER);
  if (startIdx >= 0 && endIdx > startIdx) {
    const before = src.slice(0, startIdx).replace(/\s+$/, '');
    const after = src.slice(endIdx + MANAGED_END_MARKER.length).replace(/^\s+/, '');
    return `${before ? `${before}\n\n` : ''}${block}${after ? `\n\n${after}` : '\n'}`;
  }
  if (src.trim()) {
    return `${src.replace(/\s+$/, '')}\n\n${block}\n`;
  }
  return `# Project Progress (PROGRESS)\n\n${block}\n`;
}

function safeAdrFileName(decisionId) {
  const clean = String(decisionId || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'decision';
  return `ADR-${clean}.md`;
}

function renderAdrMarkdown(item) {
  const status = item.status === 'superseded' ? 'Superseded' : 'Active';
  const lines = [
    `# ADR (${item.id})`,
    '',
    `- Status: ${status}`,
    ...(item.status === 'superseded' && item.supersededBy ? [`- Superseded by: ${item.supersededBy}`] : []),
    '',
    '## Decision',
    '',
    formatItemLine(item),
    '',
  ];
  return lines.join('\n');
}

function renderRulesMarkdown(rules = []) {
  const lines = [
    '# Project Rules',
    '',
    '<!-- Managed by DSH-Slate. Use `0.3.x` Rules tab or tool rules to manage. -->',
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
  lines.push('');
  return lines.join('\n');
}

function parseRulesFromMarkdown(mdText) {
  const rules = [];
  const seen = new Set();
  const lines = String(mdText || '').split(/\r?\n/);
  let idx = 0;
  for (const raw of lines) {
    const line = raw.trim();
    const m = line.match(/^[-*]\s+\[([ xX])\]\s+(.+?)\s+<!--\s*slate:rule\s+([^>]+?)\s*-->$/);
    if (m) {
      const attrs = parseMetaPairs(m[3]);
      const id = attrs.id || `rule_md_${++idx}`;
      if (seen.has(id)) continue;
      seen.add(id);
      rules.push({
        id,
        text: m[2].trim(),
        active: attrs.active !== 'false' && m[1].toLowerCase() === 'x',
        source: attrs.source || 'manual',
        createdAt: Number(attrs.created) || 0,
        updatedAt: Number(attrs.updated) || 0,
      });
      continue;
    }
    const plain = line.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
    if (plain) {
      const text = plain[2].replace(/<!--[\s\S]*?-->/g, '').trim();
      if (!text) continue;
      const id = `rule_ext_${createHash('sha256').update(`${idx}:${text}`).digest('hex').slice(0, 8)}`;
      idx += 1;
      if (!seen.has(id)) {
        seen.add(id);
        rules.push({
          id,
          text,
          active: plain[1].toLowerCase() === 'x',
          source: 'repo-file',
          createdAt: 0,
          updatedAt: 0,
        });
      }
    }
  }
  return rules;
}

/**
 * Synchronously parse all mapped repository docs when `docs/.slate.json` is valid.
 * Never returns local disk paths inside parsed doc items or rules.
 */
export function readRepoDocsSync(repoRoot) {
  const cfg = readSlateConfigSync(repoRoot);
  if (!cfg.valid) return null;

  const doc = { version: 1, spec: [], context: [], decision: [], progress: [] };
  let rules = [];
  const fileHashes = {};

  const readFileIfSafe = (relPath) => {
    const check = resolveSafeRepoPathSync(cfg.repoRoot, relPath);
    if (!check.ok || !existsSync(check.abs)) return null;
    try {
      const st = lstatSync(check.abs);
      if (!st.isFile()) return null;
      const text = readFileSync(check.abs, 'utf8');
      fileHashes[check.rel] = { hash: sha256Text(text), mtimeMs: st.mtimeMs, size: st.size };
      return { rel: check.rel, text };
    } catch {
      return null;
    }
  };

  const specFile = readFileIfSafe(cfg.paths.spec);
  if (specFile) doc.spec = parseItemsFromMarkdown(specFile.text, 'spec');

  const ctxFile = readFileIfSafe(cfg.paths.context);
  if (ctxFile) {
    doc.context = parseItemsFromMarkdown(ctxFile.text, 'context');
    const cm = parseContextMetaFromMarkdown(ctxFile.text);
    if (cm) doc.contextMeta = cm;
  }

  const progFile = readFileIfSafe(cfg.paths.progress);
  if (progFile) doc.progress = parseItemsFromMarkdown(progFile.text, 'progress');

  const adrDirCheck = resolveSafeRepoPathSync(cfg.repoRoot, cfg.paths.decision, { allowDirectory: true });
  if (adrDirCheck.ok && existsSync(adrDirCheck.abs)) {
    try {
      const entries = readdirSync(adrDirCheck.abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const ent of entries) {
        if (!ent.isFile() || !ent.name.endsWith('.md')) continue;
        const adrRel = `${adrDirCheck.rel}/${ent.name}`;
        const f = readFileIfSafe(adrRel);
        if (!f) continue;
        const parsed = parseItemsFromMarkdown(f.text, 'decision');
        for (const item of parsed) doc.decision.push(item);
      }
    } catch {
      // Ignore directory read errors in fail-open sync path.
    }
  }

  const rulesFile = readFileIfSafe(cfg.paths.rules);
  if (rulesFile) rules = parseRulesFromMarkdown(rulesFile.text);

  return {
    config: cfg,
    doc,
    rules,
    fileHashes,
  };
}

/**
 * Sync repository Markdown files with `doc` + `rules` for affected targets, returning file patches and updated hashes.
 * Does NOT run git commit or any git write commands.
 */
export async function syncRepoMarkdownFiles({
  repoRoot,
  paths,
  doc,
  rules,
  sections = ['spec', 'context', 'decision', 'progress', 'rules'],
  openQuestions = [],
  nowMs = Date.now(),
}) {
  const cfg = await readSlateConfig(repoRoot);
  const safePaths = paths || (cfg.valid ? cfg.paths : DEFAULT_REPO_DOC_PATHS);
  const patches = [];
  const fileHashes = {};

  async function writeMappedFile(relPath, sectionName, buildContent) {
    const check = await resolveSafeRepoPath(repoRoot, relPath);
    if (!check.ok) {
      throw new Error(`Unsafe repo path (${check.reason})`);
    }
    let beforeText = null;
    let beforeHash = null;
    try {
      beforeText = await readFile(check.abs, 'utf8');
      beforeHash = sha256Text(beforeText);
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
    const nextText = typeof buildContent === 'function' ? buildContent(beforeText || '') : String(buildContent);
    const afterHash = sha256Text(nextText);
    fileHashes[check.rel] = { hash: afterHash, section: sectionName, at: nowMs };
    if (beforeText !== nextText) {
      await mkdir(dirname(check.abs), { recursive: true });
      await writeAtomicText(check.abs, nextText);
      patches.push({
        relPath: check.rel,
        section: sectionName,
        existedBefore: beforeText !== null,
        beforeText,
        beforeHash,
        afterHash,
      });
    }
  }

  const secSet = new Set(sections);
  if (secSet.has('spec')) {
    await writeMappedFile(safePaths.spec, 'spec', () => renderSpecMarkdown(doc, openQuestions));
  }
  if (secSet.has('context')) {
    await writeMappedFile(safePaths.context, 'context', () => renderContextMarkdown(doc));
  }
  if (secSet.has('progress')) {
    await writeMappedFile(safePaths.progress, 'progress', (existing) => renderProgressMarkdown(doc, existing));
  }
  if (secSet.has('rules')) {
    await writeMappedFile(safePaths.rules, 'rules', () => renderRulesMarkdown(rules));
  }
  if (secSet.has('decision')) {
    const adrDirCheck = await resolveSafeRepoPath(repoRoot, safePaths.decision, { allowDirectory: true });
    if (!adrDirCheck.ok) {
      throw new Error(`Unsafe ADR path (${adrDirCheck.reason})`);
    }
    await mkdir(adrDirCheck.abs, { recursive: true });
    const decisions = Array.isArray(doc?.decision) ? doc.decision : [];
    for (const item of decisions) {
      if (!item || !item.id) continue;
      const adrRel = `${adrDirCheck.rel}/${safeAdrFileName(item.id)}`;
      await writeMappedFile(adrRel, 'decision', () => renderAdrMarkdown(item));
    }
  }

  return { patches, fileHashes };
}

/**
 * Revert repository Markdown patches ONLY if current on-disk hashes still match `afterHash`.
 */
export async function applyRepoFilePatchesUndo(repoRoot, repoFilePatches = []) {
  if (!Array.isArray(repoFilePatches) || repoFilePatches.length === 0) {
    return { ok: true, updatedHashes: {} };
  }
  const verified = [];
  for (const p of repoFilePatches) {
    const check = await resolveSafeRepoPath(repoRoot, p.relPath);
    if (!check.ok) {
      return { ok: false, reason: 'invalid-path', targetPath: p.relPath };
    }
    let currentText = null;
    try {
      currentText = await readFile(check.abs, 'utf8');
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
    const currentHash = currentText !== null ? sha256Text(currentText) : null;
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
    verified.push({ ...p, abs: check.abs, rel: check.rel });
  }

  const updatedHashes = {};
  for (const p of verified) {
    if (p.beforeText === null || p.existedBefore === false) {
      await rm(p.abs, { force: true });
      updatedHashes[p.rel] = null;
    } else {
      await mkdir(dirname(p.abs), { recursive: true });
      await writeAtomicText(p.abs, p.beforeText);
      updatedHashes[p.rel] = { hash: sha256Text(p.beforeText), section: p.section || 'doc', at: Date.now() };
    }
  }
  return { ok: true, updatedHashes };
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
    if (!rec || !rec.hash) continue;
    const check = await resolveSafeRepoPath(cfg.repoRoot, rel);
    if (!check.ok) continue;
    checkedRels.add(check.rel);
    try {
      const text = await readFile(check.abs, 'utf8');
      const curHash = sha256Text(text);
      if (curHash !== rec.hash) {
        out.push({
          relPath: check.rel,
          section: rec.section || sectionFromRel(check.rel, paths),
          kind: 'modified',
          recordedHash: rec.hash,
          currentHash: curHash,
        });
      }
    } catch (err) {
      if (err?.code === 'ENOENT') {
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

  // Also check any untracked ADR files added outside Slate.
  const adrCheck = await resolveSafeRepoPath(cfg.repoRoot, paths.decision, { allowDirectory: true });
  if (adrCheck.ok) {
    try {
      const entries = await readdir(adrCheck.abs, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile() || !ent.name.endsWith('.md')) continue;
        const adrRel = `${adrCheck.rel}/${ent.name}`;
        if (checkedRels.has(adrRel)) continue;
        const fCheck = await resolveSafeRepoPath(cfg.repoRoot, adrRel);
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
    if (!rec || !rec.hash) continue;
    const check = resolveSafeRepoPathSync(cfg.repoRoot, rel);
    if (!check.ok) continue;
    checkedRels.add(check.rel);
    try {
      if (!existsSync(check.abs)) {
        out.push({
          relPath: check.rel,
          section: rec.section || sectionFromRel(check.rel, paths),
          kind: 'deleted',
          recordedHash: rec.hash,
          currentHash: null,
        });
        continue;
      }
      const st = lstatSync(check.abs);
      if (!st.isFile()) continue;
      const curHash = sha256Text(readFileSync(check.abs, 'utf8'));
      if (curHash !== rec.hash) {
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

  const adrCheck = resolveSafeRepoPathSync(cfg.repoRoot, paths.decision, { allowDirectory: true });
  if (adrCheck.ok && existsSync(adrCheck.abs)) {
    try {
      const entries = readdirSync(adrCheck.abs, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isFile() || !ent.name.endsWith('.md')) continue;
        const adrRel = `${adrCheck.rel}/${ent.name}`;
        if (checkedRels.has(adrRel)) continue;
        const fCheck = resolveSafeRepoPathSync(cfg.repoRoot, adrRel);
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

/**
 * Steps 1–4 of the 5-step init flow: read-only scan, conflict inspection, size estimate, section preview.
 */
export async function buildRepoInitPreview({
  repoRoot,
  managedState = null,
  progressStrategy = 'keep-root',
  agentsPolicy = 'untouched',
  locale = 'zh',
}) {
  const isZh = locale === 'zh';
  const safeRoot = await realpath(repoRoot);

  // Step 1: Read-only scan for manifests, test commands, and existing docs/agent files.
  const scan = {
    alreadyInitialized: false,
    hasAgentsMd: false,
    hasClaudeMd: false,
    hasRootProgressMd: false,
    rootProgressLineCount: 0,
    detectedVerifyCmd: managedState?.doc?.contextMeta?.verifyCmd || '',
    detectedFiles: [],
  };

  for (const rel of ['AGENTS.md', 'CLAUDE.md', 'PROGRESS.md', 'package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', SLATE_CONFIG_REL]) {
    const check = await resolveSafeRepoPath(safeRoot, rel, { allowAgents: true });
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

  // Step 2: Conflict handling plan.
  const chosenProgressStrategy = scan.hasRootProgressMd && progressStrategy === 'migrate-to-docs'
    ? 'migrate-to-docs'
    : (scan.hasRootProgressMd ? 'keep-root' : 'migrate-to-docs');
  const chosenAgentsPolicy = agentsPolicy === 'append-pointer' ? 'append-pointer' : 'untouched';

  const paths = {
    ...DEFAULT_REPO_DOC_PATHS,
    progress: scan.hasRootProgressMd && chosenProgressStrategy === 'keep-root' ? 'PROGRESS.md' : 'docs/PROGRESS.md',
  };

  // Build draft merged doc preserving ALL existing managed items and rules without fabricating SPEC.
  const baseDoc = managedState?.doc ? JSON.parse(JSON.stringify(managedState.doc)) : { version: 1, spec: [], context: [], decision: [], progress: [] };
  if (scan.detectedVerifyCmd) {
    baseDoc.contextMeta = { ...(baseDoc.contextMeta || {}), verifyCmd: baseDoc.contextMeta?.verifyCmd || scan.detectedVerifyCmd };
  }
  const rules = Array.isArray(managedState?.rules) ? managedState.rules : [];

  // Step 3: Open questions for unconfirmed SPEC items + character size estimate.
  const openQuestions = Array.isArray(baseDoc.spec) && baseDoc.spec.length > 0
    ? []
    : [...(isZh ? DEFAULT_OPEN_QUESTIONS.zh : DEFAULT_OPEN_QUESTIONS.en)];

  let existingProgText = '';
  if (scan.hasRootProgressMd) {
    const pCheck = await resolveSafeRepoPath(safeRoot, 'PROGRESS.md');
    if (pCheck.ok && existsSync(pCheck.abs)) {
      try {
        existingProgText = await readFile(pCheck.abs, 'utf8');
      } catch {}
    }
  }

  // Step 4: Per-section draft Markdown previews.
  const specMd = renderSpecMarkdown(baseDoc, openQuestions);
  const contextMd = renderContextMarkdown(baseDoc);
  const progressMd = renderProgressMarkdown(baseDoc, chosenProgressStrategy === 'keep-root' || chosenProgressStrategy === 'migrate-to-docs' ? existingProgText : '');
  const rulesMd = renderRulesMarkdown(rules);
  const adrFiles = (Array.isArray(baseDoc.decision) ? baseDoc.decision : [])
    .filter((d) => d && d.id)
    .map((d) => ({
      relPath: `${paths.decision}/${safeAdrFileName(d.id)}`,
      content: renderAdrMarkdown(d),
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

  const configPreview = `${JSON.stringify({ version: 1, paths }, null, 2)}\n`;
  const estimatedChars = configPreview.length
    + specMd.length
    + contextMd.length
    + progressMd.length
    + rulesMd.length
    + adrFiles.reduce((sum, f) => sum + f.content.length, 0);

  return {
    scan,
    conflicts: {
      agentsPolicy: chosenAgentsPolicy,
      agentsFiles: [scan.hasAgentsMd ? 'AGENTS.md' : null, scan.hasClaudeMd ? 'CLAUDE.md' : null].filter(Boolean),
      progressStrategy: chosenProgressStrategy,
      hasRootProgressMd: scan.hasRootProgressMd,
    },
    estimate: {
      estimatedChars,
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
      configText: configPreview,
      specMd,
      contextMd,
      progressMd,
      rulesMd,
      adrFiles,
    },
    mergedDoc: baseDoc,
    rules,
  };
}

/**
 * Step 5 of the 5-step init flow: write `docs/.slate.json` + section files cleanly (never runs `git commit`).
 */
export async function applyRepoDocsInit({
  repoRoot,
  projectId,
  preview,
  nowMs = Date.now(),
}) {
  const safeRoot = await realpath(repoRoot);
  const cfgCheck = await resolveSafeRepoPath(safeRoot, SLATE_CONFIG_REL);
  if (!cfgCheck.ok) {
    throw new Error(`Unsafe config path (${cfgCheck.reason})`);
  }

  const fileHashes = {};
  const writtenFiles = [];

  const configObj = {
    version: 1,
    ...(projectId ? { projectId } : {}),
    paths: preview.paths,
  };
  const configText = `${JSON.stringify(configObj, null, 2)}\n`;
  await mkdir(dirname(cfgCheck.abs), { recursive: true });
  await writeAtomicText(cfgCheck.abs, configText);
  writtenFiles.push(cfgCheck.rel);

  const writes = [
    [preview.paths.spec, 'spec', preview.drafts.specMd],
    [preview.paths.context, 'context', preview.drafts.contextMd],
    [preview.paths.progress, 'progress', preview.drafts.progressMd],
    [preview.paths.rules, 'rules', preview.drafts.rulesMd],
  ];
  for (const adr of preview.drafts.adrFiles || []) {
    writes.push([adr.relPath, 'decision', adr.content]);
  }
  const adrDirCheck = await resolveSafeRepoPath(safeRoot, preview.paths.decision, { allowDirectory: true });
  if (!adrDirCheck.ok) throw new Error(`Unsafe ADR dir (${adrDirCheck.reason})`);
  await mkdir(adrDirCheck.abs, { recursive: true });

  for (const [relPath, sectionName, content] of writes) {
    const check = await resolveSafeRepoPath(safeRoot, relPath);
    if (!check.ok) throw new Error(`Unsafe target path (${check.reason})`);
    await mkdir(dirname(check.abs), { recursive: true });
    await writeAtomicText(check.abs, content);
    fileHashes[check.rel] = { hash: sha256Text(content), section: sectionName, at: nowMs };
    writtenFiles.push(check.rel);
  }

  // Optional one-line pointer in AGENTS.md / CLAUDE.md ONLY when explicitly requested.
  if (preview.conflicts?.agentsPolicy === 'append-pointer') {
    for (const rel of preview.conflicts.agentsFiles || []) {
      const check = await resolveSafeRepoPath(safeRoot, rel, { allowAgents: true });
      if (!check.ok || !existsSync(check.abs)) continue;
      const existing = await readFile(check.abs, 'utf8');
      if (existing.includes(POINTER_MARKER) || existing.includes(SLATE_CONFIG_REL)) continue;
      const pointer = `\n${POINTER_MARKER} Project docs are tracked in \`${SLATE_CONFIG_REL}\`.\n`;
      await writeAtomicText(check.abs, `${existing.replace(/\s+$/, '')}\n${pointer}`);
      writtenFiles.push(check.rel);
    }
  }

  return {
    ok: true,
    docsPath: join(safeRoot, 'docs'),
    paths: preview.paths,
    fileHashes,
    writtenFiles,
  };
}
