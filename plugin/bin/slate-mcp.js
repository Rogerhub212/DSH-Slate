#!/usr/bin/env node
/**
 * DSH-Slate local read-only stdio MCP server (JSON-RPC 2.0, zero external dependencies).
 *
 * Exposes two strictly read-only tools:
 *   - slate_get_context({ cwd })
 *   - slate_read_fold_summary({ projectId, foldId })
 *
 * Never writes lockfiles, state files, or repository files.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePath, projectIdentity } from '../src/vendor/project-scope.js';
import { detectVetoText, safeProjectDirName } from '../src/docs/managed-store.js';
import { readRepoDocsSync, readSlateConfigSync } from '../src/docs/repo-docs.js';
import { sanitizeExportText } from '../src/slate-context.js';
import { parseArchiveRef } from '../src/interop.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_PATH = resolve(__dirname, '..', 'package.json');

function readPackageVersion() {
  try {
    const raw = JSON.parse(readFileSync(PKG_PATH, 'utf8'));
    return typeof raw?.version === 'string' && raw.version ? raw.version : '0.3.1';
  } catch {
    return '0.3.1';
  }
}

export function parseCliArgs(argv = process.argv.slice(2)) {
  const out = { dshHome: '', cwd: '', project: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === '--dsh-home' || arg === '--dshHome') && i + 1 < argv.length) {
      out.dshHome = String(argv[++i] || '').trim();
    } else if (arg.startsWith('--dsh-home=')) {
      out.dshHome = arg.slice('--dsh-home='.length).trim();
    } else if (arg === '--cwd' && i + 1 < argv.length) {
      out.cwd = String(argv[++i] || '').trim();
    } else if (arg.startsWith('--cwd=')) {
      out.cwd = arg.slice('--cwd='.length).trim();
    } else if (arg === '--project' && i + 1 < argv.length) {
      out.project = String(argv[++i] || '').trim();
    } else if (arg.startsWith('--project=')) {
      out.project = arg.slice('--project='.length).trim();
    }
  }
  return out;
}

function resolveDshHomeDir(explicit = '') {
  if (explicit && explicit.trim()) return explicit.trim();
  if (process.env.DSH_HOME && process.env.DSH_HOME.trim()) return process.env.DSH_HOME.trim();
  return join(homedir(), '.dsh');
}

async function readJsonReadOnly(filePath) {
  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isSafeId(val, maxLen = 128) {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (trimmed === '.' || trimmed === '..' || trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('\0')) {
    return false;
  }
  return true;
}

function displayLabelFromPath(rawPath) {
  const s = String(rawPath || '').trim().replace(/[\\/]+$/, '');
  if (!s) return '';
  const segs = s.split(/[\\/]+/).filter(Boolean);
  return segs[segs.length - 1] || '';
}

function listDocItems(raw) {
  if (!raw) return [];
  if (Array.isArray(raw.items)) return raw.items.filter((x) => x && typeof x === 'object');
  if (Array.isArray(raw)) return raw.filter((x) => x && typeof x === 'object');
  return [];
}

async function findProjectDirReadOnly(docsRoot, targetProjectId) {
  if (!isSafeId(targetProjectId, 160)) return null;
  const directDir = join(docsRoot, safeProjectDirName(targetProjectId));
  if (existsSync(directDir)) {
    const tomb = await readJsonReadOnly(join(docsRoot, `${safeProjectDirName(targetProjectId)}.migrated.json`));
    if (tomb?.migratedTo && isSafeId(tomb.migratedTo, 160) && tomb.migratedTo !== targetProjectId) {
      const forwarded = join(docsRoot, safeProjectDirName(tomb.migratedTo));
      if (existsSync(forwarded)) return { projectId: tomb.migratedTo, dir: forwarded };
    }
    return { projectId: targetProjectId, dir: directDir };
  }
  let entries = [];
  try {
    entries = await readdir(docsRoot, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const candidateDir = join(docsRoot, ent.name);
    const meta = await readJsonReadOnly(join(candidateDir, 'meta.json'));
    if (!meta) continue;
    if (meta.projectId === targetProjectId || (Array.isArray(meta.aliases) && meta.aliases.includes(targetProjectId))) {
      return { projectId: meta.projectId || targetProjectId, dir: candidateDir };
    }
  }
  return null;
}

async function resolveProjectFromCwdReadOnly({ dshHome, cwdInput, projectHint }) {
  const storageRoot = join(dshHome, 'storages', 'dsh-slate');
  const docsRoot = join(storageRoot, 'v3', 'docs');
  const knownFile = join(storageRoot, 'v3', 'state', 'known-projects.json');
  const stateProjectsDir = join(storageRoot, 'v3', 'state', 'projects');

  let resolvedCwd = '';
  let realCwd = '';
  if (typeof cwdInput === 'string' && cwdInput.trim()) {
    resolvedCwd = cwdInput.trim();
    try {
      const rp = await realpath(resolvedCwd);
      const st = await stat(rp);
      if (st.isDirectory()) {
        realCwd = rp;
      }
    } catch {
      realCwd = '';
    }
  }

  let candidateIds = [];
  let computedIdentity = null;
  const cwdCandidates = [...new Set([realCwd, resolvedCwd].filter(Boolean))];
  for (const candPath of cwdCandidates) {
    try {
      const ident = projectIdentity({ cwd: candPath });
      if (!computedIdentity && ident) computedIdentity = ident;
      if (ident?.projectId && ident.projectId !== 'unassigned') {
        candidateIds.push(ident.projectId, ...(ident.aliases || []));
      }
    } catch {
      // Fall back to direct cwd hash below.
    }
    const norm = normalizePath(candPath);
    if (norm) {
      const cwdPid = `p${createHash('sha256').update(`cwd:${norm}`).digest('hex').slice(0, 16)}`;
      candidateIds.push(cwdPid);
    }
  }
  if (projectHint && isSafeId(projectHint, 160)) {
    candidateIds.push(projectHint);
  }
  candidateIds = [...new Set(candidateIds.filter(Boolean))];

  // Check known-projects.json aliases too.
  const knownDoc = await readJsonReadOnly(knownFile);
  if (knownDoc?.projects && typeof knownDoc.projects === 'object') {
    for (const [pid, info] of Object.entries(knownDoc.projects)) {
      if (candidateIds.includes(pid)) continue;
      if (Array.isArray(info?.aliases) && info.aliases.some((a) => candidateIds.includes(a))) {
        candidateIds.unshift(pid);
      } else if (projectHint && info?.name && info.name.toLowerCase() === projectHint.toLowerCase()) {
        candidateIds.unshift(pid);
      }
    }
  }

  // Scan v3/docs/*/meta.json for repoRoot or projectId/alias matches.
  let matchedDir = null;
  for (const cid of candidateIds) {
    matchedDir = await findProjectDirReadOnly(docsRoot, cid);
    if (matchedDir) break;
  }

  if (!matchedDir && existsSync(docsRoot)) {
    try {
      const entries = await readdir(docsRoot, { withFileTypes: true });
      const normTargets = [...new Set([realCwd, resolvedCwd].map((p) => (p ? normalizePath(p) : '')).filter(Boolean))];
      for (const ent of entries) {
        if (!ent.isDirectory()) continue;
        const candidateDir = join(docsRoot, ent.name);
        const meta = await readJsonReadOnly(join(candidateDir, 'meta.json'));
        if (!meta) continue;
        let realMetaRoot = '';
        if (meta.repoRoot && existsSync(meta.repoRoot)) {
          try { realMetaRoot = await realpath(meta.repoRoot); } catch { realMetaRoot = ''; }
        }
        const normRoots = [...new Set([meta.repoRoot, realMetaRoot].map((p) => (p ? normalizePath(p) : '')).filter(Boolean))];
        const hit = normTargets.some((nt) => normRoots.some((nr) => nt === nr || nt.startsWith(`${nr}/`) || nt.startsWith(`${nr}\\`)));
        if (hit) {
          matchedDir = { projectId: meta.projectId || ent.name, dir: candidateDir };
          break;
        }
        if (projectHint && meta.name && meta.name.toLowerCase() === projectHint.toLowerCase()) {
          matchedDir = { projectId: meta.projectId || ent.name, dir: candidateDir };
          break;
        }
      }
    } catch {
      // Ignore unreadable dir.
    }
  }

  const projectId = matchedDir?.projectId || candidateIds[0] || '';
  const meta = matchedDir ? await readJsonReadOnly(join(matchedDir.dir, 'meta.json')) : null;
  const doc = matchedDir ? await readJsonReadOnly(join(matchedDir.dir, 'doc.json')) : null;
  const rulesRaw = matchedDir ? await readJsonReadOnly(join(matchedDir.dir, 'rules.json')) : null;
  const todosRaw = matchedDir ? await readJsonReadOnly(join(matchedDir.dir, 'todos.json')) : null;
  const foldsRaw = matchedDir ? await readJsonReadOnly(join(matchedDir.dir, 'folds.json')) : null;
  const handoffsRaw = matchedDir ? await readJsonReadOnly(join(matchedDir.dir, 'handoffs.json')) : null;
  const legacyState = projectId && isSafeId(projectId, 160)
    ? await readJsonReadOnly(join(stateProjectsDir, `${projectId}.json`))
    : null;

  // Read docs/.slate.json from cwd/repoRoot read-only if present.
  const rootForDocs = realCwd || (meta?.repoRoot && existsSync(meta.repoRoot) ? meta.repoRoot : '');
  let repoDocs = null;
  if (rootForDocs) {
    try {
      const cfg = readSlateConfigSync(rootForDocs);
      if (cfg.valid) {
        repoDocs = readRepoDocsSync(cfg.repoRoot, cfg.paths);
      }
    } catch {
      repoDocs = null;
    }
  }

  if (!matchedDir && !repoDocs && !legacyState) {
    return {
      found: false,
      project: projectId
        ? { projectId, name: sanitizeExportText(computedIdentity?.name || displayLabelFromPath(resolvedCwd) || projectId, 80) }
        : null,
      progressRecap: { now: '', next: '', strataRef: null },
      memories: [],
      todos: [],
      strataFolds: [],
    };
  }

  const rawName = meta?.name || legacyState?.name || computedIdentity?.name || displayLabelFromPath(rootForDocs || resolvedCwd) || projectId;
  const projectName = sanitizeExportText(rawName.includes('/') || rawName.includes('\\') ? displayLabelFromPath(rawName) : rawName, 80) || projectId;

  const rules = listDocItems(rulesRaw);
  const mergedRules = [...rules];
  for (const r of repoDocs?.rules || []) {
    if (r && !mergedRules.some((x) => x.id === r.id || x.text === r.text)) mergedRules.push(r);
  }

  const memories = [];
  const seenMem = new Set();
  for (const r of [...mergedRules].reverse()) {
    if (!r || r.active === false) continue;
    const text = sanitizeExportText(r.text || '', 300);
    if (!text || seenMem.has(text.toLowerCase())) continue;
    seenMem.add(text.toLowerCase());
    memories.push({
      id: String(r.id || `m_${memories.length}`),
      text,
      veto: typeof r.veto === 'boolean' ? r.veto : detectVetoText(text),
      global: Boolean(meta?.promotedMem0Rules?.[r.id] && meta.promotedMem0Rules[r.id].promoteStatus !== 'queued'),
      strataRef: typeof r.foldId === 'string' && r.foldId ? r.foldId : null,
    });
  }
  for (const sec of ['spec', 'decision', 'context']) {
    const items = [...(Array.isArray(doc?.[sec]) ? doc[sec] : []), ...(Array.isArray(repoDocs?.doc?.[sec]) ? repoDocs.doc[sec] : [])];
    for (const it of [...items].reverse()) {
      if (!it || it.status === 'superseded') continue;
      const text = sanitizeExportText(it.text || '', 300);
      if (!text || seenMem.has(text.toLowerCase())) continue;
      seenMem.add(text.toLowerCase());
      memories.push({
        id: String(it.id || `${sec}_${memories.length}`),
        text,
        veto: detectVetoText(text),
        global: false,
        strataRef: null,
      });
    }
  }

  const todos = listDocItems(todosRaw)
    .map((td) => ({
      id: String(td.id || ''),
      text: sanitizeExportText(td.text || '', 240),
      done: Boolean(td.done),
    }))
    .filter((td) => td.text);

  const strataFolds = listDocItems(foldsRaw)
    .map((f) => ({
      foldId: String(f.foldId || ''),
      sessionId: String(f.sessionId || ''),
      tier: Number.isInteger(f.tier) ? f.tier : 1,
      topic: sanitizeExportText(f.topic || '', 120),
      summary: sanitizeExportText(f.summary || '', 500),
      bullets: Array.isArray(f.bullets) ? f.bullets.map((b) => sanitizeExportText(b, 200)).filter(Boolean) : [],
      archiveRef: parseArchiveRef(f.archiveRef)?.ref || null,
      createdAt: typeof f.createdAt === 'string' ? f.createdAt : '',
    }))
    .filter((f) => f.foldId)
    .sort((a, b) => {
      const ta = Date.parse(a.createdAt || '');
      const tb = Date.parse(b.createdAt || '');
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });

  const progressList = [...(Array.isArray(doc?.progress) ? doc.progress : []), ...(Array.isArray(repoDocs?.doc?.progress) ? repoDocs.doc.progress : [])]
    .filter((p) => p && p.status !== 'superseded');
  const latestProg = progressList[progressList.length - 1] || null;
  const handoffs = listDocItems(handoffsRaw);
  const latestHandoff = handoffs[handoffs.length - 1] || null;
  const latestFold = strataFolds[0] || null;

  const recapNow = sanitizeExportText(
    (latestFold && (latestFold.summary || latestFold.topic))
    || latestProg?.text
    || latestHandoff?.items?.[0]?.text
    || legacyState?.goal
    || '',
    240,
  );
  const firstOpenTodo = todos.find((td) => !td.done);
  const recapNext = sanitizeExportText(firstOpenTodo?.text || '', 200);

  return {
    found: true,
    project: { projectId, name: projectName },
    progressRecap: {
      now: recapNow,
      next: recapNext,
      strataRef: latestFold?.foldId || null,
    },
    memories,
    todos,
    strataFolds: strataFolds.slice(0, 10),
  };
}

async function readFoldSummaryReadOnly({ dshHome, projectId, foldId }) {
  if (!isSafeId(projectId, 160) || !isSafeId(foldId, 128)) {
    return { ok: false, error: 'Invalid projectId or foldId' };
  }
  const docsRoot = join(dshHome, 'storages', 'dsh-slate', 'v3', 'docs');
  const located = await findProjectDirReadOnly(docsRoot, projectId);
  if (!located) {
    return { ok: true, found: false, projectId, fold: null };
  }
  const foldsRaw = await readJsonReadOnly(join(located.dir, 'folds.json'));
  const folds = listDocItems(foldsRaw);
  let matched = folds.find((f) => f && String(f.foldId || '') === foldId) || null;
  if (!matched) {
    const handoffsRaw = await readJsonReadOnly(join(located.dir, 'handoffs.json'));
    const ho = listDocItems(handoffsRaw).find((h) => h && String(h.foldId || '') === foldId);
    if (ho) {
      matched = {
        foldId: ho.foldId,
        sessionId: ho.sessionId || '',
        tier: 1,
        topic: ho.archiveTopic || ho.topic || '',
        summary: ho.items?.map((i) => i.text).filter(Boolean).join('; ') || ho.archiveTopic || '',
        bullets: (ho.items || []).map((i) => i.text).filter(Boolean),
        archiveRef: ho.archiveRef || null,
        createdAt: Number.isFinite(Number(ho.at)) && Number(ho.at) > 0 ? new Date(Number(ho.at)).toISOString() : '',
      };
    }
  }
  if (!matched) {
    return { ok: true, found: false, projectId: located.projectId, fold: null };
  }
  return {
    ok: true,
    found: true,
    projectId: located.projectId,
    fold: {
      foldId: String(matched.foldId),
      sessionId: String(matched.sessionId || ''),
      tier: Number.isInteger(matched.tier) ? matched.tier : 1,
      topic: sanitizeExportText(matched.topic || '', 120),
      summary: sanitizeExportText(matched.summary || '', 500),
      bullets: Array.isArray(matched.bullets) ? matched.bullets.map((b) => sanitizeExportText(b, 200)).filter(Boolean) : [],
      archiveRef: parseArchiveRef(matched.archiveRef)?.ref || null,
      createdAt: typeof matched.createdAt === 'string' ? matched.createdAt : '',
    },
  };
}

function formatContextText(ctxResult) {
  if (!ctxResult?.found) {
    return 'No Slate ledger found for the requested workspace.';
  }
  const lines = [
    `Project: ${ctxResult.project?.name || ctxResult.project?.projectId || 'unknown'} (${ctxResult.project?.projectId || ''})`,
    '',
    'Progress Recap:',
    ctxResult.progressRecap?.now ? `- ${ctxResult.progressRecap.now}` : '- (none)',
    ...(ctxResult.progressRecap?.next ? [`- Next: ${ctxResult.progressRecap.next}`] : []),
    '',
    'Project Memory:',
    ...(ctxResult.memories?.length
      ? ctxResult.memories.map((m) => `- ${m.veto ? '[Constraint] ' : ''}${m.text}${m.global ? ' (global)' : ''}`)
      : ['- (none)']),
    '',
    'Todos:',
    ...(ctxResult.todos?.length
      ? ctxResult.todos.map((td) => `- [${td.done ? 'x' : ' '}] ${td.text}`)
      : ['- (none)']),
  ];
  return lines.join('\n');
}

export function createSlateMcpServer(options = {}) {
  const version = readPackageVersion();
  const dshHome = resolveDshHomeDir(options.dshHome);
  const defaultCwd = options.cwd || '';
  const defaultProject = options.project || '';

  const TOOLS = [
    {
      name: 'slate_get_context',
      description: 'Read-only lookup of a project\'s Slate ledger (progress recap, project memory, todos, and Strata fold references) by workspace directory.',
      inputSchema: {
        type: 'object',
        properties: {
          cwd: { type: 'string', description: 'Workspace directory path (defaults to current working directory).' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'slate_read_fold_summary',
      description: 'Read-only lookup of a persisted sanitized Strata fold summary by projectId and foldId.',
      inputSchema: {
        type: 'object',
        required: ['projectId', 'foldId'],
        properties: {
          projectId: { type: 'string', description: 'Slate projectId.' },
          foldId: { type: 'string', description: 'Strata foldId.' },
        },
        additionalProperties: false,
      },
    },
  ];

  async function handleRequest(msg) {
    if (!msg || typeof msg !== 'object') {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } };
    }
    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;
    if (typeof method !== 'string') {
      return isNotification ? null : { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } };
    }
    if (method.startsWith('notifications/')) {
      return null;
    }
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: typeof params?.protocolVersion === 'string' && params.protocolVersion ? params.protocolVersion : '2024-11-05',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'dsh-slate-mcp', version },
        },
      };
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    }
    if (method === 'tools/call') {
      const toolName = params?.name;
      const args = params?.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
        ? params.arguments
        : {};
      if (toolName === 'slate_get_context') {
        const cwdArg = typeof args.cwd === 'string' && args.cwd.trim() ? args.cwd.trim() : (defaultCwd || process.cwd());
        const res = await resolveProjectFromCwdReadOnly({
          dshHome,
          cwdInput: cwdArg,
          projectHint: defaultProject,
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: formatContextText(res) }],
            structuredContent: res,
            isError: false,
          },
        };
      }
      if (toolName === 'slate_read_fold_summary') {
        if (typeof args.projectId !== 'string' || typeof args.foldId !== 'string') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: 'Invalid arguments: projectId and foldId strings are required.' }],
              isError: true,
            },
          };
        }
        const res = await readFoldSummaryReadOnly({ dshHome, projectId: args.projectId.trim(), foldId: args.foldId.trim() });
        if (!res.ok) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: res.error || 'Invalid fold request.' }],
              isError: true,
            },
          };
        }
        const text = res.found && res.fold
          ? `${res.fold.topic || res.fold.foldId}\n\n${res.fold.summary || res.fold.bullets.join('\n')}`
          : `Fold summary not found for ${res.projectId}/${args.foldId}.`;
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text }],
            structuredContent: res,
            isError: false,
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${String(toolName || '')}` },
      };
    }
    if (isNotification) return null;
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  }

  return { handleRequest };
}

function runStdioServer() {
  const cli = parseCliArgs(process.argv.slice(2));
  const server = createSlateMcpServer(cli);
  let buffer = Buffer.alloc(0);
  let queue = Promise.resolve();

  const writeMsg = (payload, framing = 'newline') => {
    if (!payload) return;
    const json = JSON.stringify(payload);
    if (framing === 'content-length') {
      process.stdout.write(`Content-Length: ${Buffer.byteLength(json, 'utf8')}\r\n\r\n${json}`);
      return;
    }
    process.stdout.write(`${json}\n`);
  };

  const enqueueRawJson = (rawText, framing = 'newline') => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    queue = queue.then(async () => {
      let req;
      try {
        req = JSON.parse(trimmed);
      } catch {
        writeMsg({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, framing);
        return;
      }
      try {
        const res = await server.handleRequest(req);
        writeMsg(res, framing);
      } catch (err) {
        if (req?.id !== undefined && req?.id !== null) {
          writeMsg({ jsonrpc: '2.0', id: req.id, error: { code: -32603, message: err?.message || 'Internal error' } }, framing);
        }
      }
    });
  };

  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
    while (buffer.length > 0) {
      // Check for Content-Length header framing first.
      const asAscii = buffer.toString('utf8', 0, Math.min(buffer.length, 64));
      if (/^Content-Length:\s*\d+/i.test(asAscii)) {
        const headerEnd = buffer.indexOf('\r\n\r\n');
        const altHeaderEnd = headerEnd >= 0 ? headerEnd : buffer.indexOf('\n\n');
        const sepLen = headerEnd >= 0 ? 4 : 2;
        if (altHeaderEnd < 0) break;
        const header = buffer.subarray(0, altHeaderEnd).toString('utf8');
        const m = header.match(/Content-Length:\s*(\d+)/i);
        const len = m ? Number(m[1]) : 0;
        const totalNeed = altHeaderEnd + sepLen + len;
        if (buffer.length < totalNeed) break;
        const bodyText = buffer.subarray(altHeaderEnd + sepLen, totalNeed).toString('utf8');
        buffer = buffer.subarray(totalNeed);
        enqueueRawJson(bodyText, 'content-length');
        continue;
      }
      // Otherwise newline-delimited JSON-RPC 2.0 (standard MCP stdio).
      const nl = buffer.indexOf('\n');
      if (nl < 0) break;
      const line = buffer.subarray(0, nl).toString('utf8');
      buffer = buffer.subarray(nl + 1);
      enqueueRawJson(line, 'newline');
    }
  });

  process.stdin.on('end', () => {
    if (buffer.length > 0) {
      const tail = buffer.toString('utf8').trim();
      buffer = Buffer.alloc(0);
      if (tail && !/^Content-Length:/i.test(tail)) enqueueRawJson(tail, 'newline');
    }
    queue.finally(() => process.exit(0));
  });
}

let isEntry = false;
if (process.argv[1]) {
  try {
    isEntry = realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    isEntry = resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}
if (isEntry) {
  runStdioServer();
}
