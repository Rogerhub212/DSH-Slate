/**
 * Progress checklist (SPEC §2.12, FR-09). M9-owned.
 *
 * Read-only: this module only reads project files (gate X19). It finds the first file
 * with checkboxes (manual → MAINTENANCE.md → PROGRESS.md → SPEC.md, project root before
 * `docs/`, no recursion), parses `- [ ]` / `- [x]` lines outside code fences, and builds
 * the snapshot's middle window (2 checked before the next item + 3 unchecked from it).
 * Absolute paths never leave this module: results carry project-relative paths only.
 */

import { open, readdir, realpath, stat } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { redactLine } from './redact.js';

export const CHECKLIST_NAMES = Object.freeze(['MAINTENANCE.md', 'PROGRESS.md', 'SPEC.md']);
export const CHECKLIST_MAX_BYTES = 1024 * 1024;
export const CHECKLIST_MAX_ITEMS = 2000;
export const CHECKLIST_TEXT_MAX = 120;
export const CHECKLIST_SECTION_MAX = 120;
export const CHECKLIST_FILE_MAX = 200;
export const WINDOW_DONE_BEFORE = 2;
export const WINDOW_OPEN_FROM_NEXT = 3;
export const HINT_KINDS = Object.freeze(['nofile', 'nobox', 'nosection']);

const BOX_RE = /^\s*[-*+] \[( |x|X)\] (.+)$/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;

/**
 * Hash of an item's text, used with its ordinal to recognise a dispatched item
 * (§2.12.4). FNV-1a 32-bit, hex.
 * @param {string} text
 */
export function checklistTextHash(text) {
  let h = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Item text for display: inline link syntax removed (link text kept), whitespace
 * collapsed, secrets redacted, ≤ 120 characters.
 * @param {string} raw
 */
export function cleanItemText(raw) {
  let s = String(raw ?? '');
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  s = s.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');
  s = s.replace(/<((?:https?|mailto):[^>\s]+)>/gi, '$1');
  s = s.replace(/\s+/g, ' ').trim();
  return redactLine(s, CHECKLIST_TEXT_MAX);
}

function headingText(raw) {
  return String(raw ?? '').replace(/[ \t]+#+[ \t]*$/, '').replace(/^#+$/, '').trim();
}

/** Normalize a user-given section title: leading `#`s and surrounding spaces removed. */
export function normalizeSectionTitle(raw) {
  return String(raw ?? '').replace(/^\s*#+\s*/, '').replace(/\s+/g, ' ').trim();
}

/**
 * Parse checkboxes (§2.12.2). Only `^\s*[-*+] \[( |x|X)\] (.+)$` outside fenced code
 * counts; nesting is flattened in file order. With `section`, only the lines from that
 * heading to the next heading of the same or a higher level count.
 * @param {string} text
 * @param {{ section?: string | null, maxItems?: number }} [options]
 * @returns {{ items: { index: number, text: string, done: boolean }[], total: number, truncated: boolean, fileHasBoxes: boolean, sectionFound: boolean }}
 */
export function parseChecklist(text, options = {}) {
  const maxItems = options.maxItems ?? CHECKLIST_MAX_ITEMS;
  const wanted = options.section ? normalizeSectionTitle(options.section).toLowerCase() : '';
  const items = [];
  let total = 0;
  let fileHasBoxes = false;
  let sectionFound = !wanted;
  let inSection = !wanted;
  let sectionLevel = 0;
  let fence = null;
  const lines = String(text ?? '').split(/\r?\n/);
  for (const line of lines) {
    const f = line.match(FENCE_RE);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    const hm = line.match(HEADING_RE);
    if (hm) {
      const level = hm[1].length;
      if (wanted) {
        if (inSection && level <= sectionLevel) inSection = false;
        if (!inSection && headingText(hm[2]).toLowerCase() === wanted && !(sectionFound && sectionLevel)) {
          inSection = true;
          sectionFound = true;
          sectionLevel = level;
        }
      }
      continue;
    }
    const m = line.match(BOX_RE);
    if (!m) continue;
    fileHasBoxes = true;
    if (!inSection) continue;
    total += 1;
    if (items.length < maxItems) items.push({ index: items.length + 1, text: cleanItemText(m[2]), done: m[1] !== ' ' });
  }
  return { items, total, truncated: total > items.length, fileHasBoxes, sectionFound };
}

/**
 * Middle window (§2.12.3). `next` is the 1-based index of the first unchecked item, or
 * null when everything is checked (then the window is the last 2 checked items).
 * @param {{ index: number, text: string, done: boolean }[]} items
 */
export function checklistWindow(items) {
  const list = Array.isArray(items) ? items : [];
  const done = list.filter((it) => it.done).length;
  const nextPos = list.findIndex((it) => !it.done);
  if (nextPos === -1) {
    return { done, total: list.length, next: null, window: list.slice(-WINDOW_DONE_BEFORE) };
  }
  const before = list.slice(Math.max(0, nextPos - WINDOW_DONE_BEFORE), nextPos);
  const open = [];
  for (let i = nextPos; i < list.length && open.length < WINDOW_OPEN_FROM_NEXT; i += 1) if (!list[i].done) open.push(list[i]);
  return { done, total: list.length, next: list[nextPos].index, window: [...before, ...open] };
}

/** Ordinal of an item among items with the same text (1-based), for dispatch labels. */
export function itemOrdinal(items, index) {
  const target = items.find((it) => it.index === index);
  if (!target) return 0;
  let n = 0;
  for (const it of items) {
    if (it.text === target.text) n += 1;
    if (it.index === index) return n;
  }
  return 0;
}

function checklistError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Validate a manual checklist path (§2.12.5, §5.2 `setChecklistSource`): a `.md` file
 * directly in the project root or in its `docs/`; no `..`, no absolute path, no symlink
 * escape, must exist. Returns the normalized relative path and the absolute file.
 * @param {string} root absolute project root
 * @param {string} rawFile project-relative path from the user
 */
export async function resolveManualFile(root, rawFile) {
  const invalid = () => checklistError('slate/invalid-file', 'Only an existing .md file in the project root or docs/ is accepted');
  if (typeof rawFile !== 'string') throw invalid();
  let rel = rawFile.trim().replace(/\\/g, '/');
  if (!rel || rel.length > CHECKLIST_FILE_MAX || rel.includes('\0')) throw invalid();
  if (rel.startsWith('/') || /^[a-zA-Z]:/.test(rel) || rel.startsWith('~')) throw invalid();
  rel = rel.replace(/^(?:\.\/)+/, '');
  const parts = rel.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..')) throw invalid();
  if (parts.length > 2 || (parts.length === 2 && parts[0].toLowerCase() !== 'docs')) throw invalid();
  if (!/\.md$/i.test(parts[parts.length - 1])) throw invalid();
  let realRoot;
  let realFile;
  try {
    realRoot = await realpath(root);
    realFile = await realpath(join(root, ...parts));
  } catch {
    throw invalid();
  }
  const parent = dirname(realFile);
  const allowedParent = parts.length === 1 ? realRoot : join(realRoot, parts[0]);
  // macOS / Windows filesystems are case-insensitive by default: `docs` may be `Docs`.
  const fold = (p) => (process.platform === 'darwin' || process.platform === 'win32' ? p.toLowerCase() : p);
  if (fold(parent) !== fold(allowedParent) || !fold(realFile).startsWith(fold(realRoot + sep))) throw invalid();
  if (!/\.md$/i.test(realFile)) throw invalid();
  let info;
  try {
    info = await stat(realFile);
  } catch {
    throw invalid();
  }
  if (!info.isFile()) throw invalid();
  return { rel: parts.join('/'), abs: realFile };
}

async function listDir(dir) {
  try {
    return await readdir(dir, { withFileTypes: true });
  } catch {
    return null;
  }
}

function pick(entries, name, wantDir = false) {
  const lower = name.toLowerCase();
  const hit = (entries || []).find((e) => e.name.toLowerCase() === lower && (wantDir ? e.isDirectory() : e.isFile() || e.isSymbolicLink()));
  return hit ? hit.name : null;
}

/**
 * Candidate default files in one root, in lookup order (root before docs/). Reads each
 * directory once. `dirs` lists the directories looked at (their mtime is part of the
 * change stamp: adding, removing or renaming a file there changes it).
 */
export async function defaultCandidates(root) {
  const rootEntries = await listDir(root);
  const docs = pick(rootEntries, 'docs', true);
  const docsEntries = docs ? await listDir(join(root, docs)) : null;
  const files = [];
  for (const name of CHECKLIST_NAMES) {
    const inRoot = pick(rootEntries, name);
    if (inRoot) files.push(inRoot);
    const inDocs = docs ? pick(docsEntries, name) : null;
    if (inDocs) files.push(`${docs}/${inDocs}`);
  }
  const dirs = rootEntries ? [root] : [];
  if (docs && docsEntries) dirs.push(join(root, docs));
  return Object.assign(files, { dirs });
}

/**
 * Read a file's first 1 MiB (read-only open). `fp` is the `(mtimeMs, size)` fingerprint.
 * @param {string} abs
 */
export async function readChecklistFile(abs) {
  const info = await stat(abs);
  if (!info.isFile()) throw checklistError('slate/invalid-file', 'Not a file');
  const fp = `${info.mtimeMs}:${info.size}`;
  const length = Math.min(info.size, CHECKLIST_MAX_BYTES);
  const handle = await open(abs, 'r');
  try {
    const buf = Buffer.alloc(length);
    let off = 0;
    while (off < length) {
      const { bytesRead } = await handle.read(buf, off, length - off, off);
      if (!bytesRead) break;
      off += bytesRead;
    }
    return { text: new TextDecoder('utf-8').decode(buf.subarray(0, off)), fp, oversized: info.size > CHECKLIST_MAX_BYTES };
  } finally {
    await handle.close();
  }
}

async function fingerprintOf(abs) {
  try {
    const info = await stat(abs);
    return `${info.mtimeMs}:${info.size}`;
  } catch {
    return null;
  }
}

/**
 * Checklist service: finds and parses each project's checklist, caches by
 * `(mtimeMs, size)` and produces the snapshot field. All reads; never writes.
 * @param {{ readFile?: typeof readChecklistFile, now?: () => number }} [deps]
 */
export function createChecklistService(deps = {}) {
  const readFile = deps.readFile || readChecklistFile;
  /** abs → { fp, text, oversized } */
  const files = new Map();
  /** projectId → full result (with items), internal */
  const results = new Map();

  async function load(abs) {
    const fp = await fingerprintOf(abs);
    if (fp === null) {
      files.delete(abs);
      return null;
    }
    const hit = files.get(abs);
    if (hit && hit.fp === fp) return hit;
    const read = await readFile(abs);
    const entry = { fp: read.fp, text: read.text, oversized: read.oversized };
    files.set(abs, entry);
    while (files.size > 256) files.delete(files.keys().next().value);
    return entry;
  }

  function parsedFrom(entry, section) {
    const key = `parsed:${section || ''}`;
    if (!entry[key]) entry[key] = parseChecklist(entry.text, { section });
    return entry[key];
  }

  /**
   * Find the checklist for a project (§2.12.1).
   * @param {{ roots: string[], manual?: { file: string, section?: string | null } | null }} input
   * @returns {Promise<object>} `{ status, file, section, manual, items, truncated, fp, root }`
   */
  async function find(input) {
    const roots = [...new Set((input.roots || []).filter((r) => typeof r === 'string' && r))];
    const manual = input.manual && typeof input.manual.file === 'string' && input.manual.file ? input.manual : null;
    const examined = [];
    const dirs = [];
    if (manual) {
      const section = manual.section ? normalizeSectionTitle(manual.section) : null;
      for (const root of roots) {
        let resolved;
        try {
          resolved = await resolveManualFile(root, manual.file);
        } catch {
          continue;
        }
        const entry = await load(resolved.abs).catch(() => null);
        if (!entry) continue;
        const parsed = parsedFrom(entry, section);
        const base = { file: resolved.rel, section, manual: true, root, abs: resolved.abs, fp: entry.fp, stampFiles: [resolved.abs], stampDirs: [] };
        if (!parsed.fileHasBoxes) return { ...base, status: 'nobox', items: [], truncated: false };
        if (section && (!parsed.sectionFound || parsed.total === 0)) return { ...base, status: 'nosection', items: [], truncated: false };
        return { ...base, status: 'ok', items: parsed.items, truncated: parsed.truncated || entry.oversized };
      }
      // The manual file vanished or no longer qualifies: no fallback (§2.12.1 #4).
      // A vanished manual file is re-checked through its roots (no stamp), never by fallback.
      return { status: 'nofile', file: manual.file, section, manual: true, items: [], truncated: false, fp: null, root: roots[0] || '', stampFiles: null, stampDirs: null };
    }
    let firstExisting = null;
    const stamp = () => ({ stampFiles: [...examined], stampDirs: [...dirs] });
    for (const root of roots) {
      const candidates = await defaultCandidates(root);
      dirs.push(...candidates.dirs);
      for (const rel of candidates) {
        const abs = join(root, ...rel.split('/'));
        const entry = await load(abs).catch(() => null);
        if (!entry) continue;
        examined.push(abs);
        const parsed = parsedFrom(entry, null);
        if (parsed.fileHasBoxes) {
          return { status: 'ok', file: rel, section: null, manual: false, root, abs, fp: entry.fp, items: parsed.items, truncated: parsed.truncated || entry.oversized, ...stamp() };
        }
        if (!firstExisting) firstExisting = { status: 'nobox', file: rel, section: null, manual: false, root, abs, fp: entry.fp, items: [], truncated: false };
      }
    }
    // Every root and docs/ was looked at; any new, removed or renamed file there changes a dir mtime.
    return { ...(firstExisting || { status: 'nofile', file: null, section: null, manual: false, items: [], truncated: false, fp: null, root: roots[0] || '' }), ...stamp() };
  }

  /**
   * Change stamp of a result: mtimes of the directories looked at and `(mtimeMs, size)`
   * of every file read. Equal stamps mean nothing a lookup depends on has changed.
   */
  async function stampOf(result) {
    if (!result?.stampFiles || !result?.stampDirs) return null;
    const parts = [];
    for (const dir of result.stampDirs) {
      try {
        parts.push(`d${(await stat(dir)).mtimeMs}`);
      } catch {
        parts.push('d-');
      }
    }
    for (const file of result.stampFiles) parts.push(`f${(await fingerprintOf(file)) ?? '-'}`);
    return parts.join('|');
  }

  const inputKey = (input) => JSON.stringify([[...new Set((input.roots || []).filter(Boolean))], input.manual?.file || null, input.manual?.section ? normalizeSectionTitle(input.manual.section) : null]);

  /**
   * Re-find a project's checklist and keep the result. Returns true when the visible
   * result changed (status, file or fingerprint).
   */
  async function refresh(projectId, input, options = {}) {
    const prev = results.get(projectId);
    const key = inputKey(input);
    // Fast path (§5.5 "按 (mtimeMs, size) 失效"): same roots and source, and the stamp of
    // every directory and file the last lookup used is unchanged → nothing to re-read.
    if (options.force !== true && prev && prev.inputKey === key && prev.stamp) {
      const now = await stampOf(prev);
      if (now !== null && now === prev.stamp) return false;
    }
    let result;
    try {
      result = await find(input);
    } catch {
      result = { status: 'nofile', file: null, section: null, manual: false, items: [], truncated: false, fp: null, root: '', stampFiles: null, stampDirs: null };
    }
    result.inputKey = key;
    result.stamp = await stampOf(result);
    results.set(projectId, result);
    while (results.size > 2000) results.delete(results.keys().next().value);
    return !prev || prev.status !== result.status || prev.file !== result.file || prev.fp !== result.fp || prev.section !== result.section || prev.root !== result.root;
  }

  return {
    find,
    refresh,
    /** Full internal result (items included), or null when not looked up yet. */
    get: (projectId) => results.get(projectId) || null,
    forget: (projectId) => results.delete(projectId),
    /** Is `relFile` (project-relative, any case of separators) this project's checklist file? */
    isChecklistFile(projectId, relFile) {
      const r = results.get(projectId);
      if (!r?.file || typeof relFile !== 'string') return false;
      return relFile.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase() === r.file.toLowerCase();
    },
  };
}

/**
 * Snapshot field `projects[].checklist` (§5.3) from a full result.
 * @param {object | null} result internal result from the service
 * @param {{ hintsOff?: string[], hintsShown?: string[], dispatched?: (item: object, items: object[]) => boolean }} [state]
 */
export function checklistSnapshot(result, state = {}) {
  if (!result) return null;
  const off = new Set([...(state.hintsOff || []), ...(state.hintsShown || [])]);
  const base = { status: result.status, file: result.file || null, section: result.section || null, manual: Boolean(result.manual) };
  if (result.status !== 'ok') {
    return { ...base, done: 0, total: 0, next: null, window: [], hint: HINT_KINDS.includes(result.status) && !off.has(result.status) ? result.status : null, truncated: false };
  }
  const w = checklistWindow(result.items);
  const isDispatched = typeof state.dispatched === 'function' ? state.dispatched : () => false;
  return {
    ...base,
    done: w.done,
    total: w.total,
    next: w.next,
    window: w.window.map((it) => ({ index: it.index, text: it.text, done: it.done, dispatched: !it.done && isDispatched(it, result.items) })),
    hint: null,
    truncated: Boolean(result.truncated),
  };
}
