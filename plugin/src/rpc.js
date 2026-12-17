/**
 * Authenticated RPC (`POST api/dsh-slate/rpc`) and global snapshot SSE
 * (`GET api/dsh-slate/events`) routes (SPEC §5.1, §5.2).
 *
 * Both are registered through `ctx.connection.fetch.register`, so they sit behind the
 * Host's `/api` BrowserAuth, Host / Origin fence and `owner` peer check (401 otherwise).
 *
 * M1 skeleton: `getSnapshot` (placeholder empty snapshot until M2 supplies one). The
 * read-only legacy endpoints `listLegacy` / `exportLegacy` were removed with the
 * 「旧版记录」 card (SPEC §2.9.4, user 2026-11-30). M2 adds the remaining §5.2 endpoints through
 * `extraEndpoints`. Every other endpoint, including all local-0.2 ones
 * (`getState`, `updateGoal`, `createTask`, …), returns `slate/unknown-endpoint`.
 */

import { createHash } from 'node:crypto';
import { basename, dirname, posix, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSingleFlight } from './single-flight.js';
import { DEFAULT_SETTINGS, snapshotSettings } from './settings.js';
import { archivedSessionIds, getLiveSession, listHostSessions } from './discovery.js';
import { isMachineSession } from './state-machine.js';
import { runnerSigOf } from './observer.js';
import { PROJECT_MODES } from './project-mode.js';
import { quickRulesForReminder } from './rules/compiler.js';
import { learnedRuleId, userRuleId, validateRule } from './rules/schema.js';
import { sessionWorkingDirectory } from './vendor/project-scope.js';
import { buildDecisionSetupPrompt, listAssistWorkspaces } from './dispatch.js';
import { isProjectId } from './store.js';
import { detectVetoText, sanitizeExternalEdits } from './docs/managed-store.js';
import { resolveWorkspaceRepoRoot } from './docs/repo-docs.js';
import { emitDecisionSuperseded, sanitizeExportText } from './slate-context.js';
import { interopContracts, parseArchiveRef, promoteRuleToMem0, readStrataArchive } from './interop.js';
import { redactSecrets } from './redact.js';
import { ovDisambiguateProjectEntries, ovExtractFolderInfo, ovResolveSafeLabelParts, ovSanitizeProjectLabel, ovTextDigest } from './ui/overlay-model.js';
import { detectParallelFileConflicts, isConflictDismissed } from './handoff/brief.js';
import { TURN_NOTICE_MAX_CHARS } from './remind/deliver.js';

function ledgerMemoryId(text) {
  const norm = String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  return `u.${createHash('sha256').update(norm).digest('hex').slice(0, 12)}`;
}

export const RPC_PATH = '/api/dsh-slate/rpc';
export const SSE_PATH = '/api/dsh-slate/events';
export const SSE_KEEPALIVE_MS = 20000;

export function rpcSuccess(value) {
  return { ok: true, value };
}

export function rpcFailure(code, message) {
  return { ok: false, error: { code, message: String(message) } };
}

/**
 * Placeholder snapshot in the §5.3 shape with no projects or sessions.
 * @param {{ settings?: object }} [options]
 */
export function createEmptySnapshot(options = {}) {
  return {
    v: 3,
    revision: 0,
    reconciledAt: null,
    eventAt: null,
    userActedAt: null,
    settings: snapshotSettings({ ...DEFAULT_SETTINGS, ...(options.settings || {}) }),
    capabilities: { strata: false, strataLines: false, mem0Context: false, mem0Milestone: false, learnLlm: false, mem0ExcludesSlate: null, family: { strata: { state: 'absent' }, mem0: { state: 'absent' } }, coldHistory: false, dispatch: false, remind: false, hostVersion: null },
    learnSummary: null,
    projects: [],
    sessions: [],
  };
}

/**
 * @typedef {object} RpcDeps
 * @property {ReturnType<import('./store.js').createSlateStore>} store
 * @property {() => object} [getSnapshot] current snapshot (default: empty placeholder)
 * @property {(listener: (snapshot: object) => void) => () => void} [subscribe] snapshot push feed for SSE
 * @property {Record<string, (payload: object, meta: { request?: Request }) => Promise<unknown> | unknown>} [extraEndpoints]
 * @property {(clientId: string) => (() => void) | void} [onSseOpen] presence hook: an SSE stream counts as a visible client until it closes
 */

/**
 * Pure endpoint dispatcher.
 * @param {RpcDeps} deps
 */
export function createRpcDispatcher(deps) {
  const getSnapshot = typeof deps?.getSnapshot === 'function' ? deps.getSnapshot : () => createEmptySnapshot();
  const builtins = {
    getSnapshot: () => getSnapshot(),
  };
  const table = { ...builtins, ...(deps?.extraEndpoints || {}) };

  return async function handleRpc(endpoint, rawPayload, meta = {}) {
    const payload = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload) ? rawPayload : {};
    const handler = Object.prototype.hasOwnProperty.call(table, endpoint) ? table[endpoint] : null;
    if (typeof handler !== 'function') {
      return rpcFailure('slate/unknown-endpoint', `Unknown RPC endpoint: ${endpoint}`);
    }
    try {
      return rpcSuccess(await handler(payload, meta));
    } catch (error) {
      const code = typeof error?.code === 'string' && error.code.startsWith('slate/') ? error.code : 'slate/internal';
      return rpcFailure(code, error?.message || String(error));
    }
  };
}

function encodeSnapshotEvent(encoder, snapshot) {
  return encoder.encode(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
}

/**
 * Register the RPC and SSE routes on a context that has `connection`.
 * @param {object} connCtx
 * @param {RpcDeps} deps
 */
export function registerRpc(connCtx, deps) {
  const dispatcher = createRpcDispatcher(deps);
  const getSnapshot = typeof deps?.getSnapshot === 'function' ? deps.getSnapshot : () => createEmptySnapshot();
  const subscribe = typeof deps?.subscribe === 'function' ? deps.subscribe : () => () => {};
  const noStore = { 'cache-control': 'no-store' };

  connCtx.effect(
    () =>
      connCtx.connection.fetch.register({
        path: RPC_PATH,
        methods: ['POST'],
        requestBody: 'buffered',
        async fetch(request) {
          let body;
          try {
            body = await request.json();
          } catch {
            return Response.json(rpcFailure('slate/bad-request', 'Invalid JSON request body'), { status: 400, headers: noStore });
          }
          const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
          if (!endpoint) {
            return Response.json(rpcFailure('slate/bad-request', 'Missing RPC endpoint'), { status: 400, headers: noStore });
          }
          const result = await dispatcher(endpoint, body.payload, { request });
          return Response.json(result, { status: 200, headers: noStore });
        },
      }),
    'dsh-slate: authenticated RPC route'
  );

  connCtx.effect(
    () =>
      connCtx.connection.fetch.register({
        path: SSE_PATH,
        methods: ['GET'],
        requestBody: 'buffered',
        async fetch(request) {
          const encoder = new TextEncoder();
          let cleanup = null;
          let clientId = '';
          try {
            clientId = new URL(request.url, 'http://localhost').searchParams.get('clientId') || '';
          } catch {
            clientId = '';
          }
          if (!/^[A-Za-z0-9_-]{1,100}$/.test(clientId)) clientId = '';

          const stream = new ReadableStream({
            start(controller) {
              let closed = false;
              let lastRevision = null;

              const send = (snapshot) => {
                if (closed || !snapshot || typeof snapshot !== 'object') return;
                if (lastRevision !== null && snapshot.revision === lastRevision) return;
                lastRevision = snapshot.revision;
                try {
                  controller.enqueue(encodeSnapshotEvent(encoder, snapshot));
                } catch {
                  // Stream closed concurrently.
                }
              };

              try {
                send(getSnapshot());
              } catch {
                // Snapshot source failed; keepalive continues, client falls back to polling.
              }

              let unsubscribe = () => {};
              try {
                unsubscribe = subscribe(send) || (() => {});
              } catch {
                unsubscribe = () => {};
              }
              let closePresence = () => {};
              try {
                closePresence = deps?.onSseOpen?.(clientId) || (() => {});
              } catch {
                closePresence = () => {};
              }

              const heartbeat = setInterval(() => {
                if (closed) return;
                try {
                  controller.enqueue(encoder.encode(': keepalive\n\n'));
                } catch {
                  // Stream closed concurrently.
                }
              }, SSE_KEEPALIVE_MS);
              if (typeof heartbeat.unref === 'function') heartbeat.unref();

              cleanup = () => {
                if (closed) return;
                closed = true;
                clearInterval(heartbeat);
                try {
                  unsubscribe();
                } catch {
                  // Ignore unsubscribe errors.
                }
                try {
                  closePresence();
                } catch {
                  // Ignore presence errors.
                }
              };

              if (request.signal) {
                request.signal.addEventListener('abort', () => {
                  cleanup?.();
                  try {
                    controller.close();
                  } catch {
                    // Already closed.
                  }
                }, { once: true });
              }
            },
            cancel() {
              cleanup?.();
            },
          });

          return new Response(stream, {
            status: 200,
            headers: {
              'content-type': 'text/event-stream; charset=utf-8',
              'cache-control': 'no-cache, no-transform',
              connection: 'keep-alive',
            },
          });
        },
      }),
    'dsh-slate: authenticated SSE feed'
  );
}

// ---------------------------------------------------------------------------
// M2: the §5.2 endpoint table on top of the collection engine
// ---------------------------------------------------------------------------

export const REFRESH_MIN_INTERVAL_MS = 3000;
export const BRIEF_MAX_CHARS = 2000;
export const MOUNTED_PROJECTS_MAX = 32;
export const MOUNTED_PROJECT_TTL_MS = 30 * 60 * 1000;
/** `getEvidenceOutput` (SPEC §5.2): output cap, and the M13 log lookup guards. */
export const OUTPUT_MAX_BYTES = 64 * 1024;
export const COLD_MISS_TTL_MS = 10 * 60 * 1000;
export const COLD_MISS_MAX = 500;
export const COLD_LOOKUPS_PER_SECOND = 2;

function rpcError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

const isoOf = (ms) => (typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString() : null);

/**
 * Endpoints of §5.2 beyond the M1 built-ins. Every handler validates ids against the
 * SessionIndex: a client never passes a path, and an id that is unknown, filtered or
 * belongs to another session is refused.
 * @param {{
 *   ctx: object,
 *   store: object,
 *   index: ReturnType<import('./tracker.js').createSessionIndex>,
 *   outputs: ReturnType<import('./tracker.js').createOutputRing>,
 *   coldlog: ReturnType<import('./coldlog.js').createColdLog>,
 *   projects: Map<string, object>,
 *   hub: ReturnType<import('./snapshot.js').createSnapshotHub>,
 *   presence: ReturnType<import('./reconcile.js').createPresence>,
 *   refreshNow: () => Promise<unknown>,
 *   getSettings: () => object,
 *   dispatch?: { triggerFixSession: Function, triggerTaskSession: Function, buildFixSessionPrompt: Function, buildTaskSessionPrompt: Function, formatOutputExcerpt: Function },
 *   redact: (text: string) => string,
 *   redactBlock: (text: string, maxBytes: number) => { content: string, bytes: number, truncated: boolean },
 *   effectiveState: (rec: object) => string,
 *   now?: () => number,
 * }} engine
 */
export function createEngineEndpoints(engine) {
  const now = engine.now || Date.now;
  const lastRefresh = new Map();
  const projectNameOf = (pid) => engine.projects.get(pid)?.name || '';

  function requireSession(sessionId) {
    if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 200) {
      throw rpcError('slate/invalid-params', 'sessionId is required');
    }
    const rec = engine.index.get(sessionId);
    if (!rec || rec.hidden || !rec.projectId) throw rpcError('slate/session-not-found', 'Unknown session');
    return rec;
  }

  function requireProject(projectId) {
    if (typeof projectId !== 'string' || !/^p[0-9a-f]{16}$/.test(projectId)) {
      throw rpcError('slate/invalid-project', 'Unknown project');
    }
    let seen = false;
    for (const rec of engine.index.values()) {
      if (!rec.hidden && rec.projectId === projectId) {
        seen = true;
        break;
      }
    }
    if (!seen && !engine.mountedProjects?.has(projectId)) throw rpcError('slate/invalid-project', 'Unknown project');
    return engine.projects.get(projectId) || { name: '', kind: 'cwd', goal: null, revision: 0 };
  }

  function checkEvidenceId(evidenceId) {
    if (typeof evidenceId !== 'string' || !/^e[0-9a-f]{16}$/.test(evidenceId)) {
      throw rpcError('slate/invalid-params', 'evidenceId is invalid');
    }
  }

  function findEvidence(rec, evidenceId) {
    checkEvidenceId(evidenceId);
    const ev = rec.evidence.find((e) => e.id === evidenceId);
    if (!ev) throw rpcError('slate/evidence-not-found', 'Unknown check for this session');
    return ev;
  }

  function resultText(event) {
    const content = event?.data?.message?.content;
    return typeof content === 'string'
      ? content
      : (Array.isArray(content) ? content.filter((b) => b?.type === 'text').map((b) => String(b.text || '')).join('\n') : '');
  }

  async function outputOf(rec, ev) {
    const ring = engine.outputs.get(ev.id);
    if (ring && ring.sessionId === rec.id) return { content: ring.content, bytes: ring.bytes, truncated: ring.truncated };
    if (typeof ev.output === 'string') {
      return { content: ev.output, bytes: Buffer.byteLength(ev.output, 'utf8'), truncated: false };
    }
    if (!rec.logPath || !engine.coldlog.available) throw rpcError('slate/output-unavailable', 'Output is not available');
    const found = await engine.coldlog.findToolResult(rec.logPath, ev.callId);
    if (!found.found) throw rpcError('slate/output-unavailable', 'Output is not available');
    return engine.redactBlock(resultText(found.event), OUTPUT_MAX_BYTES);
  }

  // M13 (0.2.3, AC-37): an evidence id that is not in the session's current evidence (an
  // earlier turn, after a restart) is looked up in the session log by id. "Not in the log"
  // is remembered for 10 minutes per (session, id), and each client gets at most 2 log
  // lookups a second, so a forged id cannot make the Host decode over and over. Over the
  // limit answers `slate/rate-limited` (not output-unavailable), so the Client can retry it.
  const coldMisses = new Map();
  const coldLookups = new Map();

  function coldLookupAllowed(clientId) {
    const key = typeof clientId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(clientId) ? clientId : '';
    const t = now();
    const recent = (coldLookups.get(key) || []).filter((at) => t - at < 1000);
    if (recent.length >= COLD_LOOKUPS_PER_SECOND) {
      coldLookups.set(key, recent);
      return false;
    }
    recent.push(t);
    coldLookups.delete(key);
    coldLookups.set(key, recent);
    while (coldLookups.size > 200) coldLookups.delete(coldLookups.keys().next().value);
    return true;
  }

  async function coldOutputOf(rec, evidenceId, clientId) {
    if (!rec.logPath || !engine.coldlog.available || typeof engine.coldlog.findEvidenceCall !== 'function') {
      throw rpcError('slate/evidence-not-found', 'Unknown check for this session');
    }
    const missKey = `${rec.id}\u0000${evidenceId}`;
    const t = now();
    const missAt = coldMisses.get(missKey);
    if (missAt !== undefined && t - missAt < COLD_MISS_TTL_MS) throw rpcError('slate/evidence-not-found', 'Unknown check for this session');
    if (missAt !== undefined) coldMisses.delete(missKey);
    if (!coldLookupAllowed(clientId)) throw rpcError('slate/rate-limited', 'Too many lookups; try again');
    const found = await engine.coldlog.findEvidenceCall(rec.logPath, rec.id, evidenceId);
    if (found.found) return engine.redactBlock(resultText(found.event), OUTPUT_MAX_BYTES);
    if (found.unavailable) throw rpcError('slate/output-unavailable', 'Output is not available');
    coldMisses.set(missKey, t);
    while (coldMisses.size > COLD_MISS_MAX) coldMisses.delete(coldMisses.keys().next().value);
    throw rpcError('slate/evidence-not-found', 'Unknown check for this session');
  }


  const fixFlight = createSingleFlight();
  const takeoverFlight = createSingleFlight();

  /** 「在原会话修复」: the body of `dispatchFixInPlace` (one run per session and cause). */
  async function fixInPlace(payload) {
    const rec = requireSession(payload.sessionId);
    const d = engine.dispatch;
    if (!d || typeof d.triggerPromptInSession !== 'function' || typeof d.buildFixInPlacePrompt !== 'function') throw rpcError('slate/dispatch-unavailable', 'Dispatch is not available');
    const hasCause = payload.causeId !== undefined && payload.causeId !== null && payload.causeId !== '';
    if (hasCause && (typeof payload.causeId !== 'string' || !/^c[0-9a-f]{16}$/.test(payload.causeId))) {
      throw rpcError('slate/invalid-params', 'causeId is invalid');
    }
    // 0.2.2: `preview: true` returns the prompt without sending it (the hover preview).
    const preview = payload.preview === true;
    const r = engine.reminders;
    const state = engine.effectiveState(rec);
    let cause = null;
    if (hasCause) {
      if (!r) throw rpcError('slate/unavailable', 'Reminders are not available');
      // A failing cause is fixed; any other escalated kind is 「在原会话处理」 (NOTES 「要你看」).
      cause = typeof r.handleHereCause === 'function' ? r.handleHereCause(rec, payload.causeId) : r.fixInPlaceCause(rec, payload.causeId);
    } else if (state !== 'error' && !(state === 'failing' && (!r?.failingOwned?.(rec) || r?.escalated?.(rec)))) {
      throw rpcError('slate/cause-not-found', 'Nothing to fix in this session');
    }
    if (!preview) {
      if (rec.turnOpen || state === 'running' || state === 'approval' || state === 'question') throw rpcError('slate/session-busy', 'The session is running');
      if (rec.runningElsewhere === true && !rec.live) throw rpcError('slate/session-elsewhere', 'This session is running in another DSH window');
    }
    const workspacePath = rec.workspacePath || rec.cwd;
    if (!workspacePath) throw rpcError('slate/invalid-workspace', 'Unknown workspace');
    const lang = r?.sessionLang?.(rec) || (payload.locale === 'en' ? 'en' : 'zh');
    // 「未通过 + 要你看」 (NOTES last part): a failing fix also settles an escalated gap / stale
    // (its prompt names them). An error fix handles the error only: its prompt does not.
    const errorFix = !cause && state === 'error';
    const others = (cause && cause.kind !== 'failing') || errorFix
      ? []
      : (typeof r?.escalatedCauses === 'function' ? r.escalatedCauses(rec) : []).filter((c) => c.kind === 'gap' || c.kind === 'stale');
    const also = others.length ? { files: others[0].params?.files || [], reminded: others[0].attempts } : null;
    let prompt;
    if (cause && cause.kind !== 'failing') {
      const p = cause.params || {};
      prompt = d.buildFixInPlacePrompt({
        kind: 'remind',
        lang,
        remind: {
          kind: cause.kind,
          reminded: cause.attempts,
          files: Array.isArray(p.files) ? p.files : [],
          cmd: p.cmd || '',
          runner: p.runner || cause.key || '',
          file: p.file || '',
          other: p.other || '',
          prior: cause.kind === 'gap' && typeof r.lastCheckCommand === 'function' ? r.lastCheckCommand(rec) : '',
          afterCheck: p.afterCheck === true,
        },
      });
    } else if (errorFix) {
      const err = rec.error || {};
      prompt = d.buildFixInPlacePrompt({ kind: 'error', lang, errorText: engine.redact(err.message || err.code || ''), at: rec.stateAt, now: now() });
    } else {
      const sig = cause ? (cause.runner || cause.params?.runner || cause.key || '') : '';
      const failed = rec.evidence.filter((e) => e.status === 'failed' && e.interesting !== false && e.tier !== 'B');
      const ev = [...failed].reverse().find((e) => !sig || runnerSigOf(e.command) === sig) || null;
      let output = '';
      if (ev) {
        try {
          output = (await outputOf(rec, ev)).content;
        } catch {
          output = ev.summary || '';
        }
      }
      const runner = sig || (ev ? runnerSigOf(ev.command) : '');
      prompt = d.buildFixInPlacePrompt({
        kind: 'failing',
        lang,
        command: ev?.command || cause?.params?.cmd || runner,
        exitCode: Number.isInteger(ev?.exitCode) ? ev.exitCode : (Number.isInteger(cause?.params?.code) ? cause.params.code : null),
        at: ev?.at || cause?.params?.time || 0,
        nth: runner && r?.turnFailCount ? r.turnFailCount(rec, runner) : 0,
        output: d.outputTail(engine.redact(output)),
        reminded: cause ? cause.attempts : 0,
        now: now(),
        also,
      });
    }
    if (preview) return { sessionId: rec.id, prompt: engine.redact(prompt) };
    const result = await d.triggerPromptInSession(engine.ctx, { workspacePath, targetSessionId: rec.id, prompt: engine.redact(prompt) });
    let escalated = Boolean(rec.escalated);
    if (cause) escalated = r.closeCause(rec, cause.causeId, 'replied').escalated;
    for (const c of others) escalated = r.closeCause(rec, c.causeId, 'replied').escalated;
    engine.hub.markDirty();
    engine.hub.flushNow?.();
    return { sessionId: result.sessionId, replied: Boolean(cause) || others.length > 0, escalated };
}

  function scrubPrivateNames(text, privateNames = []) {
    let out = String(text ?? '');
    if (!out || !Array.isArray(privateNames) || privateNames.length === 0) return out;
    const names = [...new Set(privateNames.map((n) => (typeof n === 'string' ? n.trim() : '')).filter((n) => n.length >= 2))]
      .sort((a, b) => b.length - a.length);
    for (const name of names) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = /^[A-Za-z0-9_-]+$/.test(name)
        ? new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi')
        : new RegExp(escaped, 'gi');
      out = out.replace(pattern, '[project]');
    }
    return out;
  }

  function cleanOverlayText(val, maxLen, privateNames = []) {
    return scrubPrivateNames(sanitizeExportText(val ?? '', maxLen), privateNames);
  }

  function safeOverlayId(val, maxLen = 80) {
    const raw = sanitizeExportText(val ?? '', maxLen);
    return raw.replace(/\s+/g, '');
  }

  function sanitizeDocItemForOverlay(item, privateNames = []) {
    if (!item || typeof item !== 'object') return item;
    const out = {
      ...(item.id !== undefined ? { id: safeOverlayId(item.id, 80, privateNames) } : {}),
      text: cleanOverlayText(item.text ?? '', 500, privateNames),
      ...(item.source !== undefined ? { source: sanitizeExportText(item.source, 40) } : {}),
      ...(item.status !== undefined ? { status: item.status === 'superseded' ? 'superseded' : 'active' } : {}),
      ...(Number.isFinite(item.createdAt) ? { createdAt: item.createdAt } : {}),
      ...(Number.isFinite(item.updatedAt) ? { updatedAt: item.updatedAt } : {}),
      ...(Number.isFinite(item.supersededAt) ? { supersededAt: item.supersededAt } : {}),
      ...(item.supersededBy ? { supersededBy: safeOverlayId(item.supersededBy, 80, privateNames) } : {}),
      ...(item.quote ? { quote: cleanOverlayText(item.quote, 300, privateNames) } : {}),
      ...(item.sourceRef ? { sourceRef: cleanOverlayText(item.sourceRef, 120, privateNames) } : {}),
      ...(item.userMessageId ? { userMessageId: safeOverlayId(item.userMessageId, 80, privateNames) } : {}),
      ...(item.sessionId ? { sessionId: safeOverlayId(item.sessionId, 80, privateNames) } : {}),
      ...(item.archiveRef && parseArchiveRef(item.archiveRef) ? { archiveRef: parseArchiveRef(item.archiveRef).ref } : {}),
      ...(item.foldId ? { foldId: safeOverlayId(item.foldId, 80, privateNames) } : {}),
    };
    return out;
  }

  function sanitizeDocForOverlay(doc, privateNames = []) {
    if (!doc || typeof doc !== 'object') {
      return { version: 1, spec: [], context: [], decision: [], progress: [] };
    }
    const cm = doc.contextMeta && typeof doc.contextMeta === 'object' ? doc.contextMeta : null;
    return {
      version: Number.isInteger(doc.version) ? doc.version : 1,
      spec: Array.isArray(doc.spec) ? doc.spec.map((it) => sanitizeDocItemForOverlay(it, privateNames)) : [],
      context: Array.isArray(doc.context) ? doc.context.map((it) => sanitizeDocItemForOverlay(it, privateNames)) : [],
      decision: Array.isArray(doc.decision) ? doc.decision.map((it) => sanitizeDocItemForOverlay(it, privateNames)) : [],
      progress: Array.isArray(doc.progress) ? doc.progress.map((it) => sanitizeDocItemForOverlay(it, privateNames)) : [],
      ...(cm ? {
        contextMeta: {
          ...(Number.isInteger(cm.expectedPassCount) ? { expectedPassCount: cm.expectedPassCount } : {}),
          ...(Array.isArray(cm.terms)
            ? { terms: cm.terms.map((t) => cleanOverlayText(t, 80, privateNames)).filter(Boolean) }
            : {}),
          ...(cm.verifyCmd ? { verifyCmd: cleanOverlayText(cm.verifyCmd, 160, privateNames) } : {}),
          ...(cm.notes ? { notes: cleanOverlayText(cm.notes, 300, privateNames) } : {}),
        },
      } : {}),
    };
  }

  function sanitizeSegmentForOverlay(seg, privateNames = []) {
    if (Array.isArray(seg)) return seg.map((it) => sanitizeDocItemForOverlay(it, privateNames));
    if (!seg || typeof seg !== 'object') return seg;
    if ('spec' in seg || 'context' in seg || 'decision' in seg || 'progress' in seg) {
      return sanitizeDocForOverlay(seg, privateNames);
    }
    if ('text' in seg) return sanitizeDocItemForOverlay(seg, privateNames);
    return {};
  }

  function sanitizeEditForOverlay(edit, privateNames = []) {
    if (!edit || typeof edit !== 'object') return edit;
    const se = edit.supersededEvent && typeof edit.supersededEvent === 'object' ? edit.supersededEvent : null;
    return {
      ...(edit.id !== undefined ? { id: safeOverlayId(edit.id, 80, privateNames) } : {}),
      ...(Number.isFinite(edit.at) ? { at: edit.at } : {}),
      ...(edit.status !== undefined ? { status: sanitizeExportText(edit.status, 30) } : {}),
      ...(edit.op !== undefined ? { op: sanitizeExportText(edit.op, 40) } : {}),
      ...(edit.targetPath !== undefined ? { targetPath: sanitizeExportText(edit.targetPath, 40) } : {}),
      ...(edit.source !== undefined ? { source: sanitizeExportText(edit.source, 40) } : {}),
      ...(edit.sourceKind !== undefined ? { sourceKind: sanitizeExportText(edit.sourceKind, 40) } : {}),
      ...(edit.sourceRef ? { sourceRef: cleanOverlayText(edit.sourceRef, 120, privateNames) } : {}),
      ...(edit.quote ? { quote: cleanOverlayText(edit.quote, 300, privateNames) } : {}),
      ...(edit.userMessageId ? { userMessageId: safeOverlayId(edit.userMessageId, 80, privateNames) } : {}),
      ...(edit.sessionId ? { sessionId: safeOverlayId(edit.sessionId, 80, privateNames) } : {}),
      summary: cleanOverlayText(edit.summary ?? '', 200, privateNames),
      note: cleanOverlayText(edit.note ?? '', 240, privateNames),
      before: sanitizeSegmentForOverlay(edit.before, privateNames),
      after: sanitizeSegmentForOverlay(edit.after, privateNames),
      delLines: Array.isArray(edit.delLines) ? edit.delLines.map((l) => cleanOverlayText(l, 200, privateNames)) : [],
      addLines: Array.isArray(edit.addLines) ? edit.addLines.map((l) => cleanOverlayText(l, 200, privateNames)) : [],
      ...(typeof edit.beforeHash === 'string' ? { beforeHash: edit.beforeHash } : {}),
      ...(typeof edit.afterHash === 'string' ? { afterHash: edit.afterHash } : {}),
      ...(edit.beforeExpectedPassCount !== undefined ? { beforeExpectedPassCount: edit.beforeExpectedPassCount } : {}),
      ...(edit.afterExpectedPassCount !== undefined ? { afterExpectedPassCount: edit.afterExpectedPassCount } : {}),
      ...(edit.expectedPassCount !== undefined ? { expectedPassCount: edit.expectedPassCount } : {}),
      ...(Number.isInteger(edit.observedPassed) ? { observedPassed: edit.observedPassed } : {}),
      ...(typeof edit.hasPassingEvidence === 'boolean' ? { hasPassingEvidence: edit.hasPassingEvidence } : {}),
      ...(Number.isFinite(edit.approvedAt) ? { approvedAt: edit.approvedAt } : {}),
      ...(edit.approvedBy ? { approvedBy: cleanOverlayText(edit.approvedBy, 40, privateNames) } : {}),
      ...(Number.isFinite(edit.rejectedAt) ? { rejectedAt: edit.rejectedAt } : {}),
      ...(Number.isFinite(edit.undoneAt) ? { undoneAt: edit.undoneAt } : {}),
      ...(edit.replacesEditId ? { replacesEditId: safeOverlayId(edit.replacesEditId, 80, privateNames) } : {}),
      ...(se ? {
        supersededEvent: {
          ...(se.projectId ? { projectId: safeOverlayId(se.projectId, 80, privateNames) } : {}),
          ...(se.decisionId ? { decisionId: safeOverlayId(se.decisionId, 80, privateNames) } : {}),
          oldSummary: cleanOverlayText(se.oldSummary ?? '', 300, privateNames),
          ...(se.replacementSummary
            ? { replacementSummary: cleanOverlayText(se.replacementSummary, 300, privateNames) }
            : {}),
          ...(Array.isArray(se.keywords)
            ? { keywords: se.keywords.map((k) => cleanOverlayText(k, 40, privateNames)).filter(Boolean) }
            : {}),
          ...(Number.isFinite(se.at) ? { at: se.at } : {}),
        },
      } : {}),
    };
  }

  function sanitizeHandoffForOverlay(h, privateNames = []) {
    if (!h || typeof h !== 'object') return h;
    return {
      ...(h.id !== undefined ? { id: safeOverlayId(h.id, 80, privateNames) } : {}),
      ...(h.projectId !== undefined ? { projectId: safeOverlayId(h.projectId, 80, privateNames) } : {}),
      ...(h.sessionId !== undefined ? { sessionId: safeOverlayId(h.sessionId, 80, privateNames) } : {}),
      sessionTitle: cleanOverlayText(h.sessionTitle ?? '', 60, privateNames),
      ...(Number.isFinite(h.at) ? { at: h.at } : {}),
      backfilled: Boolean(h.backfilled),
      backfillNote: cleanOverlayText(h.backfillNote ?? '', 160, privateNames),
      synced: Boolean(h.synced),
      ...(Number.isFinite(h.syncedAt) ? { syncedAt: h.syncedAt } : {}),
      ...(h.relayPrepared ? { relayPrepared: true } : {}),
      ...(h.archiveRef && parseArchiveRef(h.archiveRef) ? { archiveRef: parseArchiveRef(h.archiveRef).ref } : {}),
      ...(h.foldId ? { foldId: safeOverlayId(h.foldId, 80, privateNames) } : {}),
      ...(h.archiveTopic ? { archiveTopic: cleanOverlayText(h.archiveTopic, 120, privateNames) } : {}),
      items: Array.isArray(h.items)
        ? h.items.map((it) => ({
          section: sanitizeExportText(it?.section ?? '', 30),
          text: cleanOverlayText(it?.text ?? '', 240, privateNames),
          sourceTag: cleanOverlayText(it?.sourceTag ?? '', 40, privateNames),
          isBackfill: Boolean(it?.isBackfill),
        }))
        : [],
    };
  }

  function sanitizeRuleForOverlay(r, privateNames = []) {
    if (!r || typeof r !== 'object') return r;
    return {
      ...(r.id !== undefined ? { id: safeOverlayId(r.id, 80, privateNames) } : {}),
      text: cleanOverlayText(r.text ?? '', 240, privateNames),
      active: r.active !== false,
      pinned: Boolean(r.pinned),
      ...(r.source !== undefined ? { source: sanitizeExportText(r.source, 40) } : {}),
      ...(Number.isFinite(r.createdAt) ? { createdAt: r.createdAt } : {}),
      ...(Number.isFinite(r.updatedAt) ? { updatedAt: r.updatedAt } : {}),
      ...(r.promotedFromId ? { promotedFromId: safeOverlayId(r.promotedFromId, 80, privateNames) } : {}),
    };
  }

  function sanitizeInjectionForOverlay(inj, privateNames = []) {
    if (!inj || typeof inj !== 'object') return inj;
    return {
      ...(inj.id !== undefined ? { id: safeOverlayId(inj.id, 80, privateNames) } : {}),
      ...(inj.sessionId !== undefined ? { sessionId: safeOverlayId(inj.sessionId, 80, privateNames) } : {}),
      ...(inj.kind !== undefined ? { kind: sanitizeExportText(inj.kind, 40) } : {}),
      summary: cleanOverlayText(inj.summary ?? '', 160, privateNames),
      body: cleanOverlayText(inj.body ?? '', 800, privateNames),
      reason: cleanOverlayText(inj.reason ?? '', 80, privateNames),
      muted: Boolean(inj.muted),
      ...(Number.isFinite(inj.at) ? { at: inj.at } : {}),
      ...(inj.ruleId ? { ruleId: safeOverlayId(inj.ruleId, 80, privateNames) } : {}),
      ...(inj.promotedRuleId ? { promotedRuleId: safeOverlayId(inj.promotedRuleId, 80, privateNames) } : {}),
    };
  }

  function sanitizeMutedRuleForOverlay(m, privateNames = []) {
    if (!m || typeof m !== 'object') return null;
    return {
      key: safeOverlayId(m.key ?? '', 120),
      ...(m.ruleId ? { ruleId: safeOverlayId(m.ruleId, 80) } : {}),
      ...(m.reason ? { reason: sanitizeExportText(m.reason, 80) } : {}),
      kind: m.kind === 'handoff' ? 'handoff' : 'reminder',
      summary: cleanOverlayText(m.summary ?? '', 160, privateNames),
      ...(Number.isFinite(m.at) ? { at: m.at } : {}),
    };
  }

  function sanitizePromotedRecord(rec) {
    if (!rec || typeof rec !== 'object') return null;
    return {
      event: typeof rec.event === 'string' ? rec.event : 'ADD',
      promoteStatus: rec.promoteStatus === 'queued' || rec.event === 'QUEUED' ? 'queued' : 'synced',
      ...(typeof rec.textDigest === 'string' && rec.textDigest ? { textDigest: rec.textDigest } : {}),
      ...(typeof rec.mem0Id === 'string' && rec.mem0Id ? { mem0Id: rec.mem0Id } : {}),
      ...(typeof rec.eventId === 'string' && rec.eventId ? { eventId: rec.eventId } : {}),
      ...(Array.isArray(rec.sourceProjects) ? { sourceCount: rec.sourceProjects.length } : {}),
      ...(Number.isFinite(rec.at) ? { at: rec.at } : {}),
    };
  }

  function sanitizeRecurringRuleForOverlay(group, targetProjectId = '', privateNames = []) {
    if (!group || typeof group !== 'object') return null;
    const list = Array.isArray(group.sourceProjects) ? group.sourceProjects : [];
    const current = targetProjectId
      ? list.find((p) => p && p.projectId === targetProjectId)
      : null;
    if (targetProjectId && !current) return null;
    const promoted = sanitizePromotedRecord(group.promoted);
    return {
      ruleId: safeOverlayId(current?.ruleId ?? group.ruleId ?? '', 80, privateNames),
      text: cleanOverlayText(group.text ?? '', 240, privateNames),
      count: list.length,
      promoted,
    };
  }

  const promoteFlight = createSingleFlight();

  function safeTrioContracts() {
    try {
      return engine.ctx
        ? interopContracts(engine.ctx)
        : {
            strataBudget: { state: 'off', detail: 'old' },
            strataArchive: { state: 'off', detail: 'old' },
            mem0Context: { state: 'off', detail: 'old' },
            mem0Sync: { state: 'off', detail: 'old' },
          };
    } catch {
      return {
        strataBudget: { state: 'off', detail: 'error' },
        strataArchive: { state: 'off', detail: 'error' },
        mem0Context: { state: 'off', detail: 'error' },
        mem0Sync: { state: 'off', detail: 'error' },
      };
    }
  }

  const GENERIC_PRIVATE_BASE_NAMES = new Set([
    'src', 'app', 'tmp', 'temp', 'docs', 'doc', 'repo', 'project', 'projects',
    'workspace', 'workspaces', 'home', 'users', 'user', 'main', 'master',
    'test', 'tests', 'dev', 'dist', 'build', 'lib', 'web', 'pkg', 'var', 'opt',
  ]);

  function privateNamesForProject(projectId, meta = null, opts = null) {
    const snapCache = opts instanceof Map ? opts : opts?.snapCache || null;
    const storedProjCache = opts instanceof Map ? null : opts?.storedProjCache || null;
    const cwdsByPid = opts instanceof Map ? null : opts?.cwdsByPid || null;
    let snap = null;
    let storeMeta = meta;
    if (snapCache) {
      if (!snapCache.has(projectId)) {
        snapCache.set(projectId, engine.managedStore?.getSnapshot?.(projectId) || null);
      }
      snap = snapCache.get(projectId);
    } else {
      snap = engine.managedStore?.getSnapshot?.(projectId) || null;
    }
    if (!storeMeta) {
      storeMeta = snap?.meta || null;
    }
    const storedProj = storedProjCache?.get?.(projectId) || null;
    const out = new Set();
    const addNorm = (str) => {
      if (!str) return;
      out.add(str);
      const collapsed = str.replace(/\s+/g, ' ').trim();
      if (collapsed) out.add(collapsed);
    };
    const push = (val) => {
      if (typeof val !== 'string' || !val.trim()) return;
      const trimmed = val.trim();
      addNorm(trimmed);
      const info = ovExtractFolderInfo(trimmed);
      const label = ovSanitizeProjectLabel(trimmed);
      if (label && label.length >= 2 && !GENERIC_PRIVATE_BASE_NAMES.has(label.toLowerCase())) {
        addNorm(label);
      }
      if (info.folder && info.parent) {
        addNorm(`${info.folder} (${info.parent})`);
      }
    };
    const pushRoot = (rootPath) => {
      if (typeof rootPath !== 'string' || !rootPath.trim()) return;
      const clean = rootPath.trim();
      addNorm(clean);
      const info = ovExtractFolderInfo(clean);
      const base = info.folder || basename(clean.replace(/[\\/]+$/, ''));
      if (base && base.length >= 2 && !GENERIC_PRIVATE_BASE_NAMES.has(base.toLowerCase())) {
        addNorm(base);
      }
      if (base && info.parent) {
        addNorm(`${base} (${info.parent})`);
      }
    };
    const projEntry = engine.projects?.get?.(projectId);
    push(projEntry?.name);
    pushRoot(projEntry?.repoRoot);
    pushRoot(projEntry?.root);
    push(storedProj?.name);
    pushRoot(storedProj?.repoRoot);
    pushRoot(storedProj?.root);
    push(storeMeta?.name);
    pushRoot(storeMeta?.repoRoot);
    if (typeof storeMeta?.docsPath === 'string' && storeMeta.docsPath.trim()) {
      pushRoot(crossDirname(storeMeta.docsPath.trim()));
    }
    if (typeof snap?.docsPath === 'string' && snap.docsPath.trim()) {
      pushRoot(crossDirname(snap.docsPath.trim()));
    }
    if (typeof engine.projectRootsOf === 'function') {
      for (const r of (cwdsByPid ? engine.projectRootsOf(projectId, cwdsByPid) : engine.projectRootsOf(projectId)) || []) {
        pushRoot(r);
      }
    }
    return [...out];
  }

  function sanitizeConflictForOverlay(c, privateNames = []) {
    if (!c || typeof c !== 'object') return c;
    return {
      ...(c.conflictId ? { conflictId: safeOverlayId(c.conflictId, 40, privateNames) } : {}),
      file: cleanOverlayText(c.file ?? '', 160, privateNames),
      sessions: Array.isArray(c.sessions)
        ? c.sessions.map((s) => ({
          ...(s?.sessionId !== undefined ? { sessionId: safeOverlayId(s.sessionId, 80, privateNames) } : {}),
          title: cleanOverlayText(s?.title ?? '', 48, privateNames),
          ...(Number.isFinite(s?.at) ? { at: s.at } : {}),
        }))
        : [],
    };
  }

  function knownProjectIdsSet() {
    const known = new Set([...engine.projects.keys()]);
    const mountedIter = engine.mountedProjects instanceof Map
      ? engine.mountedProjects.keys()
      : (engine.mountedProjects || []);
    for (const pid of mountedIter) {
      if (isProjectId(pid)) known.add(pid);
    }
    for (const rec of engine.index.values()) {
      if (!rec.hidden && rec.projectId && isProjectId(rec.projectId)) known.add(rec.projectId);
    }
    return known;
  }

  async function ensureStoredProjects(projectIds, storedProjCache) {
    if (typeof engine.store?.readProject !== 'function') return;
    await Promise.all(
      [...new Set((projectIds || []).filter(Boolean))].map(async (pid) => {
        if (storedProjCache.has(pid)) return;
        storedProjCache.set(pid, await engine.store.readProject(pid).catch(() => null));
      })
    );
  }

  async function collectRulePrivacyContext(projectId, stateMeta = null, opts = {}) {
    const snapCache = opts.snapCache || new Map();
    const storedProjCache = opts.storedProjCache || new Map();
    const cwdsByPid = opts.cwdsByPid || buildVisibleCwdsByPid();
    const knownPids = opts.knownPids || [...knownProjectIdsSet()];
    const recurringGroups = opts.recurringGroups || (
      typeof engine.managedStore?.findRecurringRules === 'function'
        ? engine.managedStore.findRecurringRules(projectId)
        : []
    );
    const recurringSourcePids = [];
    for (const g of recurringGroups) {
      for (const sp of g?.sourceProjects || []) {
        if (sp?.projectId) recurringSourcePids.push(sp.projectId);
      }
    }
    const allPrivacyPids = [...new Set([projectId, ...knownPids, ...recurringSourcePids])].filter(Boolean);
    const knownPrivacyPids = [...new Set([projectId, ...knownPids])].filter(Boolean);
    await ensureStoredProjects(allPrivacyPids, storedProjCache);
    const optDisplayIds = Array.isArray(opts.displayEntries)
      ? new Set(opts.displayEntries.map((d) => d?.projectId).filter(Boolean))
      : null;
    const canReuseForAll = optDisplayIds && allPrivacyPids.every((pid) => optDisplayIds.has(pid));
    const displaySets = [];
    if (canReuseForAll) {
      displaySets.push(opts.displayEntries);
    } else {
      displaySets.push(await resolveProjectDisplayEntries(allPrivacyPids, {
        snapCache,
        storedProjCache,
        getCwdsByPid: () => cwdsByPid,
      }));
      if (optDisplayIds && knownPrivacyPids.every((pid) => optDisplayIds.has(pid))) {
        displaySets.push(opts.displayEntries);
      } else if (knownPrivacyPids.length < allPrivacyPids.length) {
        displaySets.push(await resolveProjectDisplayEntries(knownPrivacyPids, {
          snapCache,
          storedProjCache,
          getCwdsByPid: () => cwdsByPid,
        }));
      }
    }
    const privateNames = new Set(privateNamesForProject(projectId, stateMeta, { snapCache, storedProjCache, cwdsByPid }));
    const allRulePrivateNames = new Set(privateNames);
    for (const pid of [...knownPids, ...recurringSourcePids]) {
      if (!pid) continue;
      for (const n of privateNamesForProject(pid, null, { snapCache, storedProjCache, cwdsByPid })) {
        allRulePrivateNames.add(n);
      }
    }
    const addNormTo = (set, str) => {
      if (!str) return;
      set.add(str);
      const collapsed = str.replace(/\s+/g, ' ').trim();
      if (collapsed) set.add(collapsed);
    };
    for (const displayEntries of displaySets) {
      for (const d of displayEntries) {
        if (!d || d.isFallback) continue;
        if (d.baseName && d.baseName.length >= 2 && !GENERIC_PRIVATE_BASE_NAMES.has(d.baseName.toLowerCase())) {
          addNormTo(allRulePrivateNames, d.baseName);
          if (d.projectId === projectId) addNormTo(privateNames, d.baseName);
        }
        if (d.name && d.name !== d.baseName) {
          addNormTo(allRulePrivateNames, d.name);
          if (d.projectId === projectId) addNormTo(privateNames, d.name);
          if (d.parent && d.name === `${d.baseName} (${d.parent})` && d.parent.length >= 2 && !GENERIC_PRIVATE_BASE_NAMES.has(d.parent.toLowerCase())) {
            addNormTo(allRulePrivateNames, d.parent);
            if (d.projectId === projectId) addNormTo(privateNames, d.parent);
          }
        }
      }
    }
    return {
      privateNames: [...privateNames],
      allRulePrivateList: [...allRulePrivateNames],
      recurringGroups,
    };
  }

  async function readPrivateNames(projectId, meta = null, extraPids = []) {
    const knownPids = [...new Set([...knownProjectIdsSet(), ...extraPids])].filter(Boolean);
    const { privateNames, allRulePrivateList } = await collectRulePrivacyContext(projectId, meta, {
      knownPids,
      recurringGroups: [],
    });
    return extraPids.length > 0 ? allRulePrivateList : privateNames;
  }

  function aliasesSetOf(projectId, snapCache = null) {
    const out = new Set();
    if (!projectId) return out;
    out.add(projectId);
    const resolved = engine.managedStore?.resolveId?.(projectId);
    if (resolved) out.add(resolved);
    for (const a of engine.identity?.aliasesOf?.(projectId) || []) out.add(a);
    let snap;
    if (snapCache) {
      if (!snapCache.has(projectId)) {
        snapCache.set(projectId, engine.managedStore?.getSnapshot?.(projectId) || null);
      }
      snap = snapCache.get(projectId);
    } else {
      snap = engine.managedStore?.getSnapshot?.(projectId);
    }
    if (snap?.projectId) out.add(snap.projectId);
    for (const a of snap?.meta?.aliases || []) out.add(a);
    return out;
  }

  function projectsShareIdentity(pidA, pidB, cache = null) {
    if (!pidA || !pidB) return false;
    if (pidA === pidB) return true;
    const getSet = (pid) => {
      if (cache?.aliasCache) {
        if (!cache.aliasCache.has(pid)) {
          cache.aliasCache.set(pid, aliasesSetOf(pid, cache.snapCache || null));
        }
        return cache.aliasCache.get(pid);
      }
      return aliasesSetOf(pid, cache?.snapCache || null);
    };
    const setA = getSet(pidA);
    const setB = getSet(pidB);
    for (const id of setA) if (setB.has(id)) return true;
    return false;
  }

  function requireM1Project(rawProjectId) {
    if (typeof rawProjectId !== 'string' || !rawProjectId.trim() || !isProjectId(rawProjectId.trim())) {
      throw rpcError('slate/invalid-project', 'Unknown project');
    }
    const pid = rawProjectId.trim();
    const resolved = engine.managedStore?.resolveId?.(pid) || pid;
    if (engine.managedStore?.getSnapshot?.(resolved)) return resolved;
    const known = knownProjectIdsSet();
    if (known.has(pid) || known.has(resolved)) return resolved;
    const cache = { aliasCache: new Map(), snapCache: new Map() };
    for (const candidate of known) {
      if (projectsShareIdentity(pid, candidate, cache)) return resolved;
    }
    throw rpcError('slate/invalid-project', 'Unknown project');
  }

  function requirePayloadObject(payload) {
    if (payload === undefined || payload === null) return {};
    if (typeof payload !== 'object' || Array.isArray(payload)) {
      throw rpcError('slate/invalid-params', 'payload must be an object');
    }
    return payload;
  }

  function requireNonEmptyString(val, field) {
    if (typeof val !== 'string' || !val.trim()) {
      throw rpcError('slate/invalid-params', `${field} must be a non-empty string`);
    }
    return val.trim();
  }

  function optionalNonEmptyString(val, field) {
    if (val === undefined) return '';
    if (typeof val !== 'string' || !val.trim()) {
      throw rpcError('slate/invalid-params', `${field} must be a non-empty string when provided`);
    }
    return val.trim();
  }

  function anonymousProjectLabel(pid) {
    const raw = String(pid || '');
    return raw.length > 6 ? `Project ${raw.slice(-6)}` : 'Project';
  }

  function crossDirname(rawPath) {
    if (typeof rawPath !== 'string') return '';
    const trimmed = rawPath.trim();
    if (!trimmed) return '';
    if (/^[A-Za-z]:[\\/]?/.test(trimmed) || trimmed.startsWith('\\\\') || trimmed.includes('\\')) {
      const d = win32.dirname(trimmed);
      return d && d !== '.' && d !== '..' ? d : '';
    }
    const d = posix.dirname(trimmed);
    return d && d !== '.' && d !== '..' ? d : '';
  }

  function resolveProjectRepoRoot(projectId, state = null, snap = null, opts = {}) {
    const { cwdsByPid = null, aliasCache = null, snapCache = null } = opts || {};
    const activeCwds = [];
    const resolvedTarget = engine.managedStore?.resolveId?.(projectId) || projectId;
    const cacheCtx = { aliasCache: aliasCache || new Map(), snapCache: snapCache || new Map() };
    const recs = cwdsByPid
      ? (Array.isArray(cwdsByPid._sortedRecs)
          ? cwdsByPid._sortedRecs
          : [...cwdsByPid.entries()].flatMap(([recPid, cwds]) => cwds.map((cwd) => ({ projectId: recPid, cwd }))))
      : (engine.index
          ? [...engine.index.values()]
              .filter((rec) => rec && !rec.hidden && rec.cwd)
              .sort((a, b) => (engine.index.activityOf?.(b) || 0) - (engine.index.activityOf?.(a) || 0))
          : []);
    for (const rec of recs) {
      if (
        rec.projectId === projectId
        || (resolvedTarget && (engine.managedStore?.resolveId?.(rec.projectId) || rec.projectId) === resolvedTarget)
        || projectsShareIdentity(projectId, rec.projectId, cacheCtx)
      ) {
        activeCwds.push(rec.cwd);
      }
    }
    const primaryCwd = activeCwds[0] || '';
    const idRoots = primaryCwd && typeof engine.identity?.rootsOf === 'function'
      ? engine.identity.rootsOf(primaryCwd)
      : null;
    const fromRoots = typeof engine.projectRootsOf === 'function'
      ? ((cwdsByPid ? engine.projectRootsOf(projectId, cwdsByPid) : engine.projectRootsOf(projectId)) || [])
      : [];
    const preferred = typeof state?.meta?.repoRoot === 'string' && state.meta.repoRoot.trim()
      ? state.meta.repoRoot.trim()
      : (typeof snap?.docsPath === 'string' && snap.docsPath.trim() ? crossDirname(snap.docsPath.trim()) : '');
    return resolveWorkspaceRepoRoot({
      cwd: primaryCwd,
      roots: idRoots,
      candidateRoots: [...activeCwds, ...fromRoots],
      preferredRepoRoot: preferred,
    });
  }

  function disambiguateProjectEntries(entries) {
    return ovDisambiguateProjectEntries(entries);
  }

  function buildVisibleCwdsByPid() {
    const out = new Map();
    const sorted = engine.index
      ? [...engine.index.values()]
          .filter((rec) => rec && !rec.hidden && rec.cwd && rec.projectId)
          .sort((a, b) => (engine.index.activityOf?.(b) || 0) - (engine.index.activityOf?.(a) || 0))
      : [];
    for (const rec of sorted) {
      const list = out.get(rec.projectId);
      if (list) list.push(rec.cwd);
      else out.set(rec.projectId, [rec.cwd]);
    }
    if (engine.workspaceCwdsByProject instanceof Map) {
      for (const [pid, set] of engine.workspaceCwdsByProject.entries()) {
        for (const wsCwd of set || []) {
          if (!wsCwd) continue;
          const list = out.get(pid);
          if (list) {
            if (!list.includes(wsCwd)) list.push(wsCwd);
          } else {
            out.set(pid, [wsCwd]);
          }
        }
      }
    }
    out._sortedRecs = sorted;
    return out;
  }

  async function resolveProjectDisplayEntries(projectIds, opts = {}) {
    const raw = [];
    const snapCache = opts.snapCache || new Map();
    const aliasCache = opts.aliasCache || new Map();
    const storedProjCache = opts.storedProjCache || new Map();
    const getCwds = typeof opts.getCwdsByPid === 'function'
      ? opts.getCwdsByPid
      : (() => {
          let cached = null;
          return () => (cached || (cached = buildVisibleCwdsByPid()));
        })();
    const getCachedSnap = (pid) => {
      if (!snapCache.has(pid)) {
        snapCache.set(pid, engine.managedStore?.getSnapshot?.(pid) || null);
      }
      return snapCache.get(pid);
    };

    await ensureStoredProjects(projectIds, storedProjCache);

    const isSafeStr = (s) => redactSecrets(s) === s;
    for (const pid of projectIds) {
      const projEntry = engine.projects?.get?.(pid) || null;
      const storedProj = storedProjCache.get(pid) || null;
      const rawPreName = (typeof storedProj?.name === 'string' && storedProj.name.trim())
        || (typeof projEntry?.name === 'string' && projEntry.name.trim())
        || '';
      const hasQuickRoot = Boolean([
        storedProj?.repoRoot,
        storedProj?.root,
        projEntry?.repoRoot,
        projEntry?.root,
      ].find((v) => typeof v === 'string' && v.trim()));
      const explicitPreCheck = ovResolveSafeLabelParts([storedProj?.name, projEntry?.name], [], isSafeStr);
      const maybeDrivePrefixed = Boolean(rawPreName && !/[\\/]/.test(rawPreName) && /^[A-Za-z]:/.test(rawPreName) && !hasQuickRoot);
      const snap = (!explicitPreCheck.baseName || maybeDrivePrefixed) ? getCachedSnap(pid) : null;
      const { baseName: safeBase, parent: safeParent } = ovResolveSafeLabelParts(
        [storedProj?.name, projEntry?.name, snap?.meta?.name],
        [storedProj?.repoRoot, storedProj?.root, projEntry?.repoRoot, projEntry?.root, snap?.meta?.repoRoot, snap?.meta?.root],
        isSafeStr,
      );
      raw.push({
        projectId: pid,
        projEntry,
        storedProj,
        snap,
        hasSnap: snap !== null,
        baseName: safeBase,
        parent: safeParent,
        maybeDrivePrefixed,
        isFallback: false,
      });
    }

    const countsBefore = new Map();
    for (const item of raw) {
      if (item.baseName) countsBefore.set(item.baseName, (countsBefore.get(item.baseName) || 0) + 1);
    }

    const hydrateRoot = (item) => {
      const cwdsByPid = getCwds();
      const snap = item.hasSnap ? item.snap : getCachedSnap(item.projectId);
      item.snap = snap;
      item.hasSnap = true;
      const fromRoots = typeof engine.projectRootsOf === 'function'
        ? (engine.projectRootsOf(item.projectId, cwdsByPid) || [])[0]
        : '';
      const fallbackRoot = [
        item.storedProj?.repoRoot,
        item.storedProj?.root,
        item.projEntry?.repoRoot,
        item.projEntry?.root,
        snap?.meta?.repoRoot,
        snap?.meta?.root,
        fromRoots,
      ].find((v) => typeof v === 'string' && v.trim() && isSafeStr(v.trim()))?.trim() || '';
      const rawResolved = !fallbackRoot
        ? resolveProjectRepoRoot(item.projectId, null, snap, { cwdsByPid, aliasCache, snapCache })
        : '';
      const resolvedRoot = fallbackRoot || (rawResolved && isSafeStr(rawResolved) ? rawResolved : '');
      if (item.maybeDrivePrefixed && resolvedRoot) {
        const { baseName: resolvedBase, parent: resolvedParent } = ovResolveSafeLabelParts(
          [item.storedProj?.name, item.projEntry?.name, snap?.meta?.name],
          [resolvedRoot],
          isSafeStr,
        );
        if (resolvedBase) item.baseName = resolvedBase;
        if (!item.parent && resolvedParent) item.parent = resolvedParent;
        return;
      }
      const { folder, parent } = ovExtractFolderInfo(resolvedRoot);
      if (!item.baseName && folder && isSafeStr(folder)) item.baseName = folder;
      if (!item.parent && parent && isSafeStr(parent)) item.parent = parent;
    };

    for (const item of raw) {
      if (!item.baseName || (item.maybeDrivePrefixed && !item.parent) || ((countsBefore.get(item.baseName) || 0) > 1 && !item.parent)) {
        hydrateRoot(item);
      }
    }

    const countsAfter = new Map();
    for (const item of raw) {
      if (item.baseName) countsAfter.set(item.baseName, (countsAfter.get(item.baseName) || 0) + 1);
    }
    for (const item of raw) {
      if (item.baseName && (countsAfter.get(item.baseName) || 0) > 1 && !item.parent && !item.hasSnap) {
        hydrateRoot(item);
      }
      if (!item.baseName) {
        item.baseName = anonymousProjectLabel(item.projectId);
        item.isFallback = true;
      }
    }

    return disambiguateProjectEntries(raw);
  }

  function resolveFoldSessionTitle(sessionId, privateNames = [], providedSessions = null) {
    const sid = safeOverlayId(sessionId, 120);
    if (!sid) return '';
    const rec = engine.index?.get?.(sid)
      || (Array.isArray(providedSessions) ? providedSessions.find((s) => s && s.id === sid) : null)
      || null;
    if (!rec) return '';
    return cleanOverlayText(rec.eventTitle || rec.listTitle || rec.firstUserText || '', 80, privateNames);
  }

  function buildV3Ledger({
    projectId,
    projectName,
    state,
    snap,
    effectiveDoc,
    effectiveRules,
    promotedMap,
    privateNames,
    allRulePrivateList,
    trioContracts,
    projSessions: providedProjSessions = null,
    currentSessionId = '',
  }) {
    const foldsRaw = Array.isArray(state?.folds) && state.folds.length > 0
      ? state.folds
      : (Array.isArray(snap?.folds) ? snap.folds : []);
    const strataFolds = foldsRaw
      .filter(Boolean)
      .map((f) => {
        const sid = safeOverlayId(f.sessionId, 120) || '';
        return {
          foldId: safeOverlayId(f.foldId, 80) || 'fold',
          sessionId: sid,
          sessionTitle: resolveFoldSessionTitle(sid, privateNames, providedProjSessions),
          tier: Number.isInteger(f.tier) && f.tier > 0 ? f.tier : 1,
          topic: cleanOverlayText(f.topic || '', 120, privateNames),
          summary: cleanOverlayText(f.summary || '', 500, privateNames),
          bullets: Array.isArray(f.bullets)
            ? f.bullets.map((b) => cleanOverlayText(b, 200, privateNames)).filter(Boolean).slice(0, 6)
            : [],
          archiveRef: typeof f.archiveRef === 'string' && parseArchiveRef(f.archiveRef) ? f.archiveRef : null,
          createdAt: typeof f.createdAt === 'string' ? f.createdAt : '',
          at: typeof f.at === 'number' && Number.isFinite(f.at) ? f.at : 0,
        };
      })
      .sort((a, b) => (b.at || 0) - (a.at || 0));
    const latestFold = strataFolds[0] || null;
    const foldById = new Map(strataFolds.map((f) => [f.foldId, f]));
    const localRuleIds = new Set((Array.isArray(state?.rules) ? state.rules : []).map((r) => r?.id).filter(Boolean));
    const localDocIdsBySec = {
      spec: new Set((Array.isArray(state?.doc?.spec) ? state.doc.spec : []).map((d) => d?.id).filter(Boolean)),
      decision: new Set((Array.isArray(state?.doc?.decision) ? state.doc.decision : []).map((d) => d?.id).filter(Boolean)),
      context: new Set((Array.isArray(state?.doc?.context) ? state.doc.context : []).map((d) => d?.id).filter(Boolean)),
    };

    const memories = [];
    const seenMemoryTexts = new Set();
    for (const r of [...(effectiveRules || [])].reverse()) {
      if (!r || r.active === false) continue;
      const text = cleanOverlayText(r.text, 300, allRulePrivateList);
      if (!text) continue;
      const normKey = text.toLowerCase();
      if (seenMemoryTexts.has(normKey)) continue;
      seenMemoryTexts.add(normKey);
      const refFoldId = (typeof r.foldId === 'string' && r.foldId) || (typeof r.strataRef === 'string' && r.strataRef) || '';
      const linkedFold = refFoldId ? foldById.get(refFoldId) || null : null;
      memories.push({
        id: safeOverlayId(r.id, 80) || `mem_${memories.length}`,
        text,
        veto: typeof r.veto === 'boolean' ? r.veto : detectVetoText(text),
        global: Boolean(promotedMap?.[r.id] && promotedMap[r.id].promoteStatus !== 'queued'),
        strataRef: linkedFold?.foldId || (refFoldId || null),
        archiveRef: linkedFold?.archiveRef || null,
        sourceKind: 'rule',
        readonlyFromRepoDocs: Boolean(snap?.docsDetected && !localRuleIds.has(r.id)),
        digest: ovTextDigest(text),
        createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
      });
    }
    for (const sec of ['spec', 'decision', 'context']) {
      const list = Array.isArray(effectiveDoc?.[sec]) ? effectiveDoc[sec] : [];
      for (const it of [...list].reverse()) {
        if (!it || it.status === 'superseded') continue;
        const text = cleanOverlayText(it.text, 300, privateNames);
        if (!text) continue;
        const normKey = text.toLowerCase();
        if (seenMemoryTexts.has(normKey)) continue;
        seenMemoryTexts.add(normKey);
        const refFoldId = (typeof it.foldId === 'string' && it.foldId) || (typeof it.strataRef === 'string' && it.strataRef) || '';
        const linkedFold = refFoldId ? foldById.get(refFoldId) || null : null;
        memories.push({
          id: safeOverlayId(it.id, 80) || `doc_${sec}_${memories.length}`,
          text,
          veto: detectVetoText(text),
          global: false,
          strataRef: linkedFold?.foldId || (refFoldId || null),
          archiveRef: linkedFold?.archiveRef || null,
          sourceKind: 'doc',
          docSection: sec,
          readonlyFromRepoDocs: Boolean(snap?.docsDetected && !localDocIdsBySec[sec].has(it.id)),
          digest: ovTextDigest(text),
          createdAt: typeof it.createdAt === 'number' ? it.createdAt : 0,
        });
      }
    }

    const todosRaw = Array.isArray(state?.todos) && state.todos.length > 0
      ? state.todos
      : (Array.isArray(snap?.todos) ? snap.todos : []);
    const todos = todosRaw
      .filter(Boolean)
      .map((td) => ({
        id: safeOverlayId(td.id, 80) || `td_${Math.random().toString(36).slice(2, 8)}`,
        text: cleanOverlayText(td.text, 240, privateNames),
        done: Boolean(td.done),
        createdAt: typeof td.createdAt === 'number' ? td.createdAt : 0,
        updatedAt: typeof td.updatedAt === 'number' ? td.updatedAt : 0,
      }))
      .filter((td) => td.text);

    const activeProg = (Array.isArray(effectiveDoc?.progress) ? effectiveDoc.progress : [])
      .filter((p) => p && p.status !== 'superseded');
    const latestProg = activeProg[activeProg.length - 1] || null;
    const latestHandoff = Array.isArray(state?.handoffs) && state.handoffs.length > 0
      ? state.handoffs[state.handoffs.length - 1]
      : null;

    let sessionBestNow = '';
    const rawProjSessions = Array.isArray(providedProjSessions)
      ? providedProjSessions
      : (engine.index
        ? [...engine.index.values()].filter((rec) => rec && !rec.hidden && rec.projectId === projectId)
        : []);
    const projSessions = [...rawProjSessions].sort(
      (a, b) => (b.lastEventAt || b.updatedAt || 0) - (a.lastEventAt || a.updatedAt || 0),
    );
    const activeRec = (currentSessionId && projSessions.find((s) => s.id === currentSessionId)) || projSessions[0] || null;
    if (activeRec?.progress) {
      sessionBestNow = cleanOverlayText(activeRec.progress, 200, privateNames);
    }

    const recapNow = cleanOverlayText(
      (latestFold && (latestFold.summary || latestFold.topic))
      || (latestProg && latestProg.text)
      || sessionBestNow
      || (latestHandoff?.items?.[0]?.text)
      || '',
      240,
      privateNames,
    );
    const firstOpenTodo = todos.find((td) => !td.done);
    const recapNext = firstOpenTodo
      ? cleanOverlayText(firstOpenTodo.text, 200, privateNames)
      : cleanOverlayText(latestHandoff?.items?.find((it) => it.section === 'issue')?.text || '', 200, privateNames);

    // 100% certain multi-session state only: another visible session awaiting approval/question or just finished.
    let pendingSession = null;
    const tNow = now();
    for (const s of projSessions) {
      if (currentSessionId && s.id === currentSessionId) continue;
      const st = typeof engine.effectiveState === 'function' ? engine.effectiveState(s) : s.state;
      const title = cleanOverlayText(s.eventTitle || s.listTitle || s.firstUserText || '', 60, privateNames);
      if (st === 'approval' || st === 'question') {
        pendingSession = {
          sessionId: s.id,
          title,
          kind: st,
        };
        break;
      }
      if (st === 'done' && !pendingSession) {
        const doneAt = Number(s.doneAt || s.lastEventAt || 0);
        if (doneAt > 0 && tNow - doneAt <= 120_000) {
          pendingSession = {
            sessionId: s.id,
            title,
            kind: 'done',
          };
        }
      }
    }

    const trioActive = Boolean(
      (trioContracts?.strataBudget?.state && trioContracts.strataBudget.state !== 'off')
      || (trioContracts?.strataArchive?.state && trioContracts.strataArchive.state !== 'off')
      || (trioContracts?.mem0Context?.state && trioContracts.mem0Context.state !== 'off')
      || (trioContracts?.mem0Sync?.state && trioContracts.mem0Sync.state !== 'off')
    );

    const summaryLines = [
      projectName || projectId,
      '',
      recapNow ? `- ${recapNow}` : '',
      recapNext ? `- ${recapNext}` : '',
      ...memories.map((m) => `- ${m.text}${m.global && trioActive ? ' (global)' : ''}`),
      ...todos.filter((td) => !td.done).map((td) => `- [ ] ${td.text}`),
    ].filter((l, i, arr) => !(l === '' && arr[i - 1] === ''));

    return {
      projectId,
      projectName: projectName || projectId,
      sessionCount: projSessions.length,
      hasActiveSession: projSessions.length > 0,
      hasSubstantiveSession: Boolean(activeRec && (activeRec.turn >= 1 || activeRec.live || activeRec.firstUserText || (activeRec.lastEventAt || 0) > 0)),
      progressRecap: {
        now: recapNow,
        next: recapNext,
        strataRef: latestFold?.foldId || null,
        archiveRef: latestFold?.archiveRef || null,
        updatedAt: Math.max(latestFold?.at || 0, state?.meta?.progressUpdatedAt || 0, activeRec?.lastEventAt || 0),
      },
      memories,
      todos,
      strataFolds,
      pendingSession,
      briefEnabled: state?.meta?.briefEnabled === true,
      trioActive,
      summaryPlainText: summaryLines.join('\n').trim(),
    };
  }

  function formatReadOnlyBriefMarkdown({ projectName, ledger, updatedIso }) {
    const lines = [
      `# ${projectName || 'Slate Project Brief'}`,
      '',
      `> Read-only snapshot exported by DSH-Slate (${updatedIso}).`,
      '',
      '## Progress Recap',
      ledger?.progressRecap?.now ? `- ${ledger.progressRecap.now}` : '- Ready to continue.',
      ...(ledger?.progressRecap?.next ? [`- Next: ${ledger.progressRecap.next}`] : []),
      '',
      '## Project Memory',
      ...(ledger?.memories?.length
        ? ledger.memories.map((m) => `- ${m.veto ? '[Constraint] ' : ''}${m.text}${m.global ? ' (synced to Mem0)' : ''}`)
        : ['- None recorded yet.']),
      '',
      '## Todos',
      ...(ledger?.todos?.length
        ? ledger.todos.map((td) => `- [${td.done ? 'x' : ' '}] ${td.text}`)
        : ['- None']),
      '',
    ];
    return lines.join('\n');
  }

  async function syncBriefForProject(projectId, opts = {}) {
    if (!engine.managedStore || typeof engine.managedStore.syncBriefIfEnabled !== 'function') return;
    const state = await engine.managedStore.readProject(projectId);
    if (!state?.meta?.briefEnabled) return;
    const snap = engine.managedStore.getSnapshot(projectId);
    const cwdsByPid = buildVisibleCwdsByPid();
    const repoRoot = resolveProjectRepoRoot(projectId, state, snap, { cwdsByPid });
    if (!repoRoot) return;
    const { privateNames, allRulePrivateList } = await collectRulePrivacyContext(projectId, state.meta, { cwdsByPid });
    const display = await resolveProjectDisplayEntries([projectId], { getCwdsByPid: () => cwdsByPid });
    const projectName = display[0]?.name || projectId;
    const ledger = buildV3Ledger({
      projectId,
      projectName,
      state,
      snap,
      effectiveDoc: snap?.docsDetected && snap?.doc ? snap.doc : state.doc,
      effectiveRules: snap?.docsDetected && Array.isArray(snap?.rules) ? snap.rules : state.rules,
      promotedMap: state.meta?.promotedMem0Rules || {},
      privateNames,
      allRulePrivateList,
      trioContracts: safeTrioContracts(),
      currentSessionId: opts.currentSessionId || '',
    });
    const md = formatReadOnlyBriefMarkdown({
      projectName,
      ledger,
      updatedIso: new Date(now()).toISOString(),
    });
    await engine.managedStore.syncBriefIfEnabled(projectId, md, repoRoot).catch(() => {});
  }

  async function getOverlayStateHandler(payload) {
    if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
    const body = requirePayloadObject(payload);
    const settings = engine.getSettings ? engine.getSettings() : DEFAULT_SETTINGS;
    if (typeof engine.refreshHostWorkspaces === 'function') {
      await engine.refreshHostWorkspaces().catch(() => []);
    }
    const currentSessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    let projectId = '';
    if (body.projectId !== undefined) {
      projectId = requireM1Project(body.projectId);
    }
    const projectIds = knownProjectIdsSet();
    if (!projectId && currentSessionId && engine.index) {
      const curRec = engine.index.get(currentSessionId);
      if (curRec?.projectId && isProjectId(curRec.projectId) && projectIds.has(curRec.projectId)) {
        projectId = curRec.projectId;
      }
    }
    if (!projectId) {
      for (const pid of projectIds) {
        if (engine.managedStore.isManaged(pid)) {
          projectId = pid;
          break;
        }
      }
      if (!projectId) projectId = [...projectIds][0] || '';
    }
    const snapCache = new Map();
    const aliasCache = new Map();
    const storedProjCache = new Map();
    let sharedCwdsByPid = null;
    const getCwdsByPid = () => (sharedCwdsByPid || (sharedCwdsByPid = buildVisibleCwdsByPid()));
    const displayEntries = await resolveProjectDisplayEntries([...projectIds], {
      snapCache,
      aliasCache,
      storedProjCache,
      getCwdsByPid,
    });
    const sessionCountByPid = new Map();
    const sessionsByPid = new Map();
    if (engine.index) {
      for (const rec of engine.index.values()) {
        if (!rec || rec.hidden || !rec.projectId) continue;
        sessionCountByPid.set(rec.projectId, (sessionCountByPid.get(rec.projectId) || 0) + 1);
        let arr = sessionsByPid.get(rec.projectId);
        if (!arr) {
          arr = [];
          sessionsByPid.set(rec.projectId, arr);
        }
        arr.push(rec);
      }
    }
    const projectsList = displayEntries.map(({ projectId: pid, name }) => {
      const sc = sessionCountByPid.get(pid) || 0;
      return {
        projectId: pid,
        name,
        managed: engine.managedStore.isManaged(pid),
        autonomy: engine.managedStore.getAutonomy(pid, settings.autonomyLevel || 'default'),
        sessionCount: sc,
        hasActiveSession: sc > 0,
      };
    });
    const trioContracts = safeTrioContracts();
    if (!projectId) {
      return {
        projectId: null,
        managed: false,
        docsDetected: false,
        mode: 'managed',
        docsPaths: null,
        externalEdits: [],
        openQuestions: [],
        autonomy: settings.autonomyLevel || 'default',
        doc: { version: 1, spec: [], context: [], decision: [], progress: [] },
        edits: [],
        handoffs: [],
        rules: [],
        injections: [],
        mutedRules: [],
        recurringRules: [],
        promotedMem0Rules: {},
        trioStats: { archiveLinksCount: 0, supersededSyncedCount: 0, promotedRulesCount: 0 },
        trioContracts,
        conflicts: [],
        projects: projectsList,
      };
    }
    const state = await engine.managedStore.readProject(projectId);
    let snap = engine.managedStore.getSnapshot(projectId);
    snapCache.set(projectId, snap);
    const cwdsByPid = getCwdsByPid();
    const roots = typeof engine.projectRootsOf === 'function' ? engine.projectRootsOf(projectId, cwdsByPid) : [];
    const preResolvedRoot = resolveProjectRepoRoot(projectId, state, snap, { cwdsByPid, aliasCache, snapCache });
    const refreshRoots = [...new Set([...(preResolvedRoot ? [preResolvedRoot] : []), ...roots])];
    if (refreshRoots.length > 0 && typeof engine.managedStore.refreshDocsPresence === 'function') {
      await engine.managedStore.refreshDocsPresence(projectId, refreshRoots, { force: true }).catch(() => {});
      snap = engine.managedStore.getSnapshot(projectId);
      snapCache.set(projectId, snap);
    }
    const repoRoot = resolveProjectRepoRoot(projectId, state, snap, { cwdsByPid, aliasCache, snapCache });
    const externalEditsRaw = (snap?.docsDetected || state.meta?.mode === 'docs') && typeof engine.managedStore.getExternalEdits === 'function'
      ? await engine.managedStore.getExternalEdits(projectId, repoRoot || null).catch(() => snap?.externalEdits || [])
      : (snap?.externalEdits || []);
    const {
      privateNames,
      allRulePrivateList,
      recurringGroups,
    } = await collectRulePrivacyContext(projectId, state.meta, {
      snapCache,
      storedProjCache,
      cwdsByPid,
      knownPids: [...projectIds],
      displayEntries,
    });
    const dismissals = state.meta?.conflictDismissals || [];
    const conflicts = detectParallelFileConflicts(projectId, engine.index, now())
      .filter((c) => !isConflictDismissed(c, dismissals))
      .map((c) => sanitizeConflictForOverlay(c, privateNames));
    const effectiveDoc = snap?.docsDetected && snap?.doc ? snap.doc : state.doc;
    const effectiveRules = snap?.docsDetected && Array.isArray(snap?.rules) ? snap.rules : state.rules;
    const recurringRules = recurringGroups
      .map((g) => sanitizeRecurringRuleForOverlay(g, projectId, allRulePrivateList))
      .filter(Boolean);
    const sanitizedPromotedMem0Rules = {};
    for (const [rid, rec] of Object.entries(state.meta?.promotedMem0Rules || {})) {
      const cleanRec = sanitizePromotedRecord(rec);
      if (cleanRec) sanitizedPromotedMem0Rules[rid] = cleanRec;
    }
    const currentDisplayName = displayEntries.find((d) => d.projectId === projectId)?.name || projectId;
    const v3Ledger = buildV3Ledger({
      projectId,
      projectName: currentDisplayName,
      state,
      snap,
      effectiveDoc,
      effectiveRules,
      promotedMap: sanitizedPromotedMem0Rules,
      privateNames,
      allRulePrivateList,
      trioContracts,
      projSessions: sessionsByPid.get(projectId) || [],
      currentSessionId,
    });
    return {
      projectId,
      managed: engine.managedStore.isManaged(projectId),
      docsDetected: Boolean(snap?.docsDetected),
      mode: snap?.docsDetected || state.meta?.mode === 'docs' ? 'docs' : 'managed',
      docsPaths: snap?.docsPaths || state.meta?.docsPaths || null,
      externalEdits: sanitizeExternalEdits(externalEditsRaw),
      openQuestions: Array.isArray(state.meta?.openQuestions)
        ? state.meta.openQuestions.map((q) => cleanOverlayText(q, 240, privateNames)).filter(Boolean)
        : [],
      canInitDocs: Boolean(repoRoot),
      autonomy: state.meta?.autonomy || settings.autonomyLevel || 'default',
      expectedPassCount: state.meta?.expectedPassCount ?? null,
      doc: sanitizeDocForOverlay(effectiveDoc, privateNames),
      edits: (state.edits || []).map((e) => sanitizeEditForOverlay(e, privateNames)),
      handoffs: (state.handoffs || []).map((h) => sanitizeHandoffForOverlay(h, privateNames)),
      rules: (effectiveRules || []).map((r) => sanitizeRuleForOverlay(r, allRulePrivateList)),
      injections: (state.injections || []).map((inj) => sanitizeInjectionForOverlay(inj, allRulePrivateList)),
      mutedRules: (state.meta?.mutedRules || []).map((m) => sanitizeMutedRuleForOverlay(m, allRulePrivateList)).filter(Boolean),
      recurringRules,
      promotedMem0Rules: sanitizedPromotedMem0Rules,
      trioStats: state.meta?.trioStats || { archiveLinksCount: 0, supersededSyncedCount: 0, promotedRulesCount: 0 },
      trioContracts,
      conflicts,
      projects: projectsList,
      v3Ledger,
    };
  }

  async function inspectStrataArchiveHandler(payload) {
    if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
    const body = requirePayloadObject(payload);
    const projectId = requireM1Project(body.projectId);
    const rawRef = requireNonEmptyString(body.archiveRef, 'archiveRef');
    const parsed = parseArchiveRef(rawRef);
    if (!parsed) {
      return { ok: false, status: 'invalid-ref' };
    }
    const state = await engine.managedStore.readProject(projectId);
    const snap = engine.managedStore.getSnapshot(projectId);
    const liveSession = engine.ctx?.get?.('sessions')?.get?.(parsed.sessionId);
    const ownerCandidates = [
      engine.index?.get?.(parsed.sessionId)?.projectId,
      liveSession?.projectId,
      engine.identity?.peekIdentity
        ? engine.identity.peekIdentity({ session: liveSession, sessionId: parsed.sessionId })?.projectId
        : '',
    ];
    let resolvedSessionOwner = '';
    for (const rawOwner of ownerCandidates) {
      if (!rawOwner) continue;
      const canonical = engine.managedStore.resolveId?.(rawOwner) || rawOwner;
      if (canonical && canonical !== projectId) {
        return { ok: false, status: 'forbidden' };
      }
      if (canonical === projectId) {
        resolvedSessionOwner = canonical;
      }
    }
    if (!resolvedSessionOwner && typeof engine.managedStore.findSessionProject === 'function') {
      const otherStoreOwner = engine.managedStore.findSessionProject(parsed.sessionId, parsed.ref, projectId);
      if (otherStoreOwner && otherStoreOwner !== projectId) {
        return { ok: false, status: 'forbidden' };
      }
    }
    if (!resolvedSessionOwner) {
      const hasSessionInState = (st) => Boolean(
        st
        && ((st.handoffs || []).some((h) => h && (h.sessionId === parsed.sessionId || h.archiveRef === parsed.ref))
          || (st.folds || []).some((f) => f && (f.sessionId === parsed.sessionId || f.archiveRef === parsed.ref))
          || (st.doc?.progress || []).some((it) => it && (it.sessionId === parsed.sessionId || it.archiveRef === parsed.ref))
          || (st.edits || []).some((e) => e && e.sessionId === parsed.sessionId)
          || (st.injections || []).some((inj) => inj && inj.sessionId === parsed.sessionId))
      );
      for (const otherPid of knownProjectIdsSet()) {
        const canonicalOther = engine.managedStore.resolveId?.(otherPid) || otherPid;
        if (!canonicalOther || canonicalOther === projectId) continue;
        const otherSnap = engine.managedStore.getSnapshot(canonicalOther)
          || await engine.managedStore.readProject(canonicalOther).catch(() => null);
        if (hasSessionInState(otherSnap)) {
          return { ok: false, status: 'forbidden' };
        }
      }
    }
    const hasLinkedProgress = (state.doc?.progress || []).some((it) => it && it.archiveRef === parsed.ref)
      || (snap?.doc?.progress || []).some((it) => it && it.archiveRef === parsed.ref)
      || (state.folds || []).some((f) => f && f.archiveRef === parsed.ref);
    const hasLinkedHandoff = (state.handoffs || []).some((h) => h && h.archiveRef === parsed.ref);
    const sessionBelongsToProject = resolvedSessionOwner === projectId;
    if (!hasLinkedProgress && !hasLinkedHandoff && !sessionBelongsToProject) {
      return { ok: false, status: 'forbidden' };
    }
    return readStrataArchive(engine.ctx, parsed.ref, { maxChars: 12_000 });
  }

  async function promoteRuleToMem0Handler(payload) {
    if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
    const body = requirePayloadObject(payload);
    const projectId = requireM1Project(body.projectId);
    const ruleId = requireNonEmptyString(body.ruleId, 'ruleId');
    const expectedTextDigest = requireNonEmptyString(body.expectedTextDigest, 'expectedTextDigest');
    if (body.confirmedByUser !== true) {
      return { ok: false, reason: 'unconfirmed' };
    }

    const flightKey = `${projectId}:${ruleId}:${expectedTextDigest}`;
    return promoteFlight.run(flightKey, async () => {
      const state = await engine.managedStore.readProject(projectId);
      const snap = engine.managedStore.getSnapshot(projectId);
      const effectiveRules = snap?.docsDetected && Array.isArray(snap?.rules) ? snap.rules : (state.rules || []);
      const rule = effectiveRules.find((r) => r && r.id === ruleId);
      if (!rule || !rule.text) {
        return { ok: false, reason: 'rule-not-found' };
      }
      if (rule.active === false) {
        return { ok: false, reason: 'rule-inactive' };
      }
      const recurringGroups = typeof engine.managedStore.findRecurringRules === 'function'
        ? engine.managedStore.findRecurringRules(projectId)
        : [];
      const recurring = recurringGroups.find((g) => g.sourceProjects?.some((p) => p.projectId === projectId && p.ruleId === ruleId)) || null;
      const snapCache = new Map();
      snapCache.set(projectId, snap);
      const { privateNames, allRulePrivateList: recurringNames } = await collectRulePrivacyContext(projectId, state.meta, {
        snapCache,
        recurringGroups,
      });
      const cleanText = cleanOverlayText(rule.text, 500, privateNames);
      const cleanRecurringText = cleanOverlayText(rule.text, 500, recurringNames);
      if (ovTextDigest(cleanText) !== expectedTextDigest && ovTextDigest(cleanRecurringText) !== expectedTextDigest) {
        return { ok: false, reason: 'rule-text-mismatch' };
      }

      const existingPromoted = state.meta?.promotedMem0Rules?.[rule.id];
      if (
        existingPromoted
        && existingPromoted.promoteStatus !== 'queued'
        && (!existingPromoted.textDigest || existingPromoted.textDigest === expectedTextDigest)
      ) {
        return {
          ok: true,
          event: existingPromoted.event || 'DEDUP',
          ruleId: rule.id,
          idempotent: true,
        };
      }

      const sourceProjects = recurring?.sourceProjects?.length
        ? recurring.sourceProjects.map((p) => p.projectId)
        : [projectId];

      const res = await promoteRuleToMem0(engine.ctx, {
        ruleId: rule.id,
        text: cleanRecurringText,
        sourceProjects,
        confirmedByUser: true,
        at: now(),
      });
      if (!res.ok) {
        return res;
      }
      try {
        if (typeof engine.managedStore.markRulePromotedToMem0 === 'function') {
          await engine.managedStore.markRulePromotedToMem0(projectId, rule.id, res, sourceProjects, expectedTextDigest);
        }
        engine.hub?.markDirty?.();
        engine.hub?.flushNow?.();
      } catch {
        return {
          ok: false,
          remotePromoted: true,
          event: res.event,
          reason: 'promoted-local-save-failed',
          ruleId: rule.id,
        };
      }
      return {
        ...res,
        ruleId: rule.id,
        promoteStatus: res.event === 'QUEUED' ? 'queued' : 'synced',
      };
    });
  }

  return {
    getSnapshot: () => engine.hub.current(),

    getSessionDetail(payload) {
      const rec = requireSession(payload.sessionId);
      const out = {
        // 验证记录 lists checks only (§2.7.3 rule 2): a failed probe, temp script or other
        // non-check command stays stored (dispatchFix, output) but is not a verification row.
        evidence: rec.evidence.filter((e) => e.interesting !== false).reverse().map((e) => ({
          id: e.id,
          status: e.status,
          exitCode: e.exitCode,
          command: e.command,
          summary: e.summary,
          ...(e.counts ? { counts: e.counts } : {}),
          at: isoOf(e.at),
          source: e.source,
        })),
        folds: rec.folds.slice().reverse().map((f) => ({ tier: f.tier, topic: f.topic, at: isoOf(f.at) })),
      };
      if (rec.changes && rec.live) out.changes = { total: rec.changes.total, added: rec.changes.added, deleted: rec.changes.deleted, top: rec.changes.top.slice(0, 5) };
      if (rec.todo) out.todo = { done: rec.todo.done, total: rec.todo.total, current: rec.todo.current, items: (rec.todo.items || []).slice(0, 8) };
      if (rec.progress) out.lastReply = rec.progress;
      return out;
    },

    async getEvidenceOutput(payload) {
      const rec = requireSession(payload.sessionId);
      checkEvidenceId(payload.evidenceId);
      const ev = rec.evidence.find((e) => e.id === payload.evidenceId);
      if (ev) return outputOf(rec, ev);
      // An earlier turn's check (only this endpoint; dispatchFix etc. still need rec.evidence).
      return coldOutputOf(rec, payload.evidenceId, payload.clientId);
    },

    /**
     * M5 (SPEC §4.2): the project of the session a sidebar is mounted in, including a
     * blank draft that the snapshot filters out (§2.5.3). The client passes only the
     * session id; the Host finds the cwd (live session → session/list → workspace
     * registry). The project stays listed in the snapshot while it is mounted.
     */
    async resolveProject(payload) {
      const sessionId = payload.sessionId;
      if (typeof sessionId !== 'string' || !/^[A-Za-z0-9._-]{1,200}$/.test(sessionId)) {
        throw rpcError('slate/invalid-params', 'sessionId is required');
      }
      // Controlled exception to "ids must be in the index" (§5.1): only a session that is
      // live in this process may be resolved, so a blank draft gets its project while a
      // guessed or foreign id cannot. Subagent, machine-maintained, archived and unknown
      // sessions are refused. Only { projectId, name, kind } is returned.
      const notFound = () => rpcError('slate/session-not-found', 'Unknown session');
      const live = getLiveSession(engine.ctx, sessionId);
      if (!live || !engine.identity) throw notFound();
      if (archivedSessionIds(engine.ctx).has(sessionId)) throw notFound();
      const rec = engine.index.get(sessionId);
      if (rec?.hidden) throw notFound();
      const item = (await listHostSessions(engine.ctx, { timeoutMs: 4000 })).get(sessionId);
      const header = live.header && typeof live.header === 'object' ? live.header : {};
      if (item?.origin === 'subagent' || header.origin === 'subagent' || item?.parentSessionId || header.parentSessionId) throw notFound();
      const title = item?.projections?.values?.title || rec?.listTitle || rec?.eventTitle || '';
      if (isMachineSession({ title: typeof title === 'string' ? title : '', firstUserText: rec?.firstUserText || null })) throw notFound();
      let cwd = '';
      try {
        cwd = sessionWorkingDirectory(live, engine.ctx.get?.('workingDirectory')) || '';
      } catch {
        cwd = '';
      }
      if (!cwd && typeof item?.cwd === 'string') cwd = item.cwd;
      if (!cwd) throw notFound();
      const id = await engine.identity.resolveCwd(cwd);
      if (!id?.projectId) throw notFound();
      const projectId = id.projectId;
      if (!engine.projects.has(projectId) && /^p[0-9a-f]{16}$/.test(projectId)) {
        let state = null;
        try {
          state = await engine.store.readProject(projectId);
        } catch {
          state = null;
        }
        engine.projects.set(projectId, { name: id.name || state?.name || '', kind: id.kind || state?.kind || 'cwd', mode: state?.mode || 'auto', goal: state?.goal || null, checklist: state?.checklist || null, hintsOff: state?.hintsOff || [], hintsShown: state?.hintsShown || [], revision: state?.revision ?? 0 });
      }
      if (engine.mountedProjects) {
        engine.mountedProjects.delete(projectId);
        engine.mountedProjects.set(projectId, now());
        while (engine.mountedProjects.size > MOUNTED_PROJECTS_MAX) engine.mountedProjects.delete(engine.mountedProjects.keys().next().value);
      }
      if (typeof engine.onProjectResolved === 'function') {
        await engine.onProjectResolved(projectId, cwd).catch(() => {});
      }
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      const unassigned = projectId === 'unassigned';
      const meta = engine.projects.get(projectId) || {};
      return { projectId, name: unassigned ? '' : String(meta.name || id.name || ''), kind: unassigned ? 'unassigned' : String(meta.kind || id.kind || 'cwd') };
    },

    async refresh(payload) {
      const key = typeof payload.clientId === 'string' && payload.clientId ? payload.clientId.slice(0, 100) : 'default';
      const t = now();
      if (t - (lastRefresh.get(key) || 0) < REFRESH_MIN_INTERVAL_MS) return { accepted: false };
      lastRefresh.set(key, t);
      while (lastRefresh.size > 200) lastRefresh.delete(lastRefresh.keys().next().value);
      await engine.refreshNow();
      engine.hub.flushNow?.();
      return { accepted: true };
    },

    presence(payload) {
      if (typeof payload.clientId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(payload.clientId)) {
        throw rpcError('slate/invalid-params', 'clientId is required');
      }
      engine.presence.set(payload.clientId, payload.visible !== false);
      return {};
    },

    // `setGoal` / `clearGoal` were removed with the goal (SPEC §2.9.6): calling them now
    // returns `slate/unknown-endpoint`. Checklist endpoints live in `checklist-rpc.js` (M9).

    async dispatchFix(payload) {
      const rec = requireSession(payload.sessionId);
      const d = engine.dispatch;
      if (!d) throw rpcError('slate/dispatch-unavailable', 'Dispatch is not available');
      let ev = null;
      if (payload.evidenceId !== undefined && payload.evidenceId !== null && payload.evidenceId !== '') ev = findEvidence(rec, payload.evidenceId);
      else ev = [...rec.evidence].reverse().find((e) => e.status === 'failed') || null;
      let excerpt = '';
      if (ev) {
        try {
          excerpt = (await outputOf(rec, ev)).content;
        } catch {
          excerpt = ev.summary || '';
        }
      }
      const workspacePath = rec.workspacePath || rec.cwd;
      if (!workspacePath) throw rpcError('slate/invalid-workspace', 'Unknown workspace');
      const goal = engine.projects.get(rec.projectId)?.goal?.text || '';
      const prompt = engine.redact(d.buildFixSessionPrompt({
        command: ev?.command || '',
        exitCode: ev?.exitCode ?? null,
        summary: ev ? ev.summary : (rec.error?.message || ''),
        outputExcerpt: d.formatOutputExcerpt(engine.redact(excerpt)),
        goal,
      }));
      const result = await d.triggerFixSession(engine.ctx, { workspacePath, sessionId: rec.id, prompt });
      return { sessionId: result.sessionId };
    },

    async dispatchSession(payload) {
      const meta = requireProject(payload.projectId);
      const d = engine.dispatch;
      if (!d) throw rpcError('slate/dispatch-unavailable', 'Dispatch is not available');
      // §4.4 "Resume" (M11): only an interrupted session, the fixed request, `brief` ignored.
      if (payload.resume === true) {
        const target = requireSession(payload.targetSessionId);
        if (target.projectId !== payload.projectId) throw rpcError('slate/session-workspace-mismatch', 'Target session belongs to another project');
        if (engine.effectiveState(target) !== 'interrupted') throw rpcError('slate/session-busy', 'Only an interrupted session can be resumed');
        if (target.runningElsewhere === true && !target.live) throw rpcError('slate/session-elsewhere', 'This session is running in another DSH window');
        const workspacePath = target.workspacePath || target.cwd;
        if (!workspacePath) throw rpcError('slate/invalid-workspace', 'Unknown workspace');
        if (typeof d.triggerResumeSession !== 'function') throw rpcError('slate/dispatch-unavailable', 'Dispatch is not available');
        const result = await d.triggerResumeSession(engine.ctx, { workspacePath, targetSessionId: target.id, locale: payload.locale === 'en' ? 'en' : 'zh' });
        return { sessionId: result.sessionId, reused: true };
      }
      const brief = typeof payload.brief === 'string' ? payload.brief.trim() : '';
      if (!brief) throw rpcError('slate/invalid-params', 'brief is required');
      if (Array.from(brief).length > BRIEF_MAX_CHARS) throw rpcError('slate/invalid-params', 'brief is too long');
      let target = null;
      if (payload.targetSessionId !== undefined && payload.targetSessionId !== null && payload.targetSessionId !== '') {
        target = requireSession(payload.targetSessionId);
        if (target.projectId !== payload.projectId) throw rpcError('slate/session-workspace-mismatch', 'Target session belongs to another project');
        const state = engine.effectiveState(target);
        if (state !== 'idle' && state !== 'done') throw rpcError('slate/session-busy', 'Target session is not idle');
      }
      let anchor = target;
      if (!anchor) {
        const candidates = [...engine.index.values()].filter((r) => !r.hidden && r.projectId === payload.projectId && (r.workspacePath || r.cwd));
        candidates.sort((a, b) => (Number(b.live) - Number(a.live)) || (engine.index.activityOf(b) - engine.index.activityOf(a)));
        anchor = candidates[0] || null;
      }
      const workspacePath = anchor ? (anchor.workspacePath || anchor.cwd) : '';
      if (!workspacePath) throw rpcError('slate/invalid-workspace', 'Unknown workspace');
      const prompt = engine.redact(d.buildTaskSessionPrompt({
        brief: engine.redact(brief),
        goal: meta.goal?.text || '',
        criteria: Array.isArray(meta.goal?.criteria) ? meta.goal.criteria : [],
      }));
      const result = await d.triggerTaskSession(engine.ctx, {
        workspacePath,
        sessionId: anchor?.id || '',
        prompt,
        targetSessionId: target ? target.id : '',
      });
      return { sessionId: result.sessionId, reused: Boolean(result.reused) };
    },

    saveMilestone() {
      throw rpcError('slate/unavailable', 'Saving to memory is not available yet');
    },

    /** §5.2 (new direction): the reminder log of a project, newest first, paged by `before`. */
    getReminderLog(payload) {
      if (payload.projectId !== 'unassigned') requireProject(payload.projectId);
      if (!engine.reminders) return { entries: [], more: false };
      if (payload.before !== undefined && (typeof payload.before !== 'string' || !Number.isFinite(Date.parse(payload.before)))) {
        throw rpcError('slate/invalid-params', 'before must be an ISO time');
      }
      if (payload.limit !== undefined && (!Number.isInteger(payload.limit) || payload.limit < 1 || payload.limit > 200)) {
        throw rpcError('slate/invalid-params', 'limit must be 1–200');
      }
      return engine.reminders.pageLog(payload.projectId, { before: payload.before, limit: payload.limit ?? 50 });
    },

    /**
     * §2.11.5 "start a new session to take over": only for a session live in this process
     * whose cause escalated, or when the setting is `spawn`. The brief is built on the Host;
     * the client passes ids only.
     */
    async spawnTakeover(payload) {
      const rec = requireSession(payload.sessionId);
      if (typeof payload.causeId !== 'string' || !/^c[0-9a-f]{16}$/.test(payload.causeId)) {
        throw rpcError('slate/invalid-params', 'causeId is invalid');
      }
      if (!engine.reminders) throw rpcError('slate/unavailable', 'Reminders are not available');
      if (!getLiveSession(engine.ctx, rec.id) && !engine.ctx.get?.('agents')?.get?.(rec.id)) {
        throw rpcError('slate/session-not-live', 'Only a session open in this window can be handed over');
      }
      // One hand-over per session and cause at a time: a second click gets the same new session.
      const result = await takeoverFlight.run(`${rec.id}|${payload.causeId}`, () => engine.reminders.spawnTakeover(rec, payload.causeId));
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return result;
    },

    /**
     * 0.2.2 「在原会话修复」 (user 2026-12-05, E6; SPEC §5.2): send a fix prompt into the
     * session itself, as the user (queued prompt via dispatch.js). For an escalated
     * `failing` reminder (`causeId`), or without `causeId` for a session in `error` or in a
     * `failing` that came straight to the user (Slate could not remind it). Refused while the
     * session runs (`slate/session-busy`) or runs in another DSH window. With a cause, the
     * click is the user's answer: the cause closes as `replied`.
     */
    async dispatchFixInPlace(payload) {
      // A second click while the first fix is on its way gets the first result (no second prompt).
      if (payload?.preview === true) return fixInPlace(payload);
      const key = `${payload?.sessionId}|${payload?.causeId || ''}`;
      return fixFlight.run(key, () => fixInPlace(payload));
    },

    /**
     * 0.2.2 「知道了」 on a `failing` / `error` row of 需要确认 (user 2026-12-05, NOTES decisions
     * 1–4): the state reads `idle` until the session's next turn (a grey 「已处理」 row, not
     * done), and every escalated cause of the session closes as `acknowledged` in the same
     * click (one 知道了 for both). Also for an escalated `failing` whose state already moved on
     * (only the causes close). Ids only. Nothing to close → `slate/cause-not-found`.
     */
    acknowledgeState(payload) {
      const rec = requireSession(payload.sessionId);
      const r = engine.reminders;
      if (!r || typeof r.acknowledgeState !== 'function') throw rpcError('slate/unavailable', 'Reminders are not available');
      const before = (engine.rawState || engine.effectiveState)(rec);
      const owned = before === 'failing' && r.failingOwned?.(rec) && !r.escalated?.(rec);
      if (owned) throw rpcError('slate/cause-not-found', 'Slate is still handling this failure');
      const result = r.acknowledgeState(rec, before);
      if (!result.acknowledged) throw rpcError('slate/cause-not-found', 'Nothing to acknowledge in this session');
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { acknowledged: true, state: engine.effectiveState(rec), escalated: Boolean(result.escalated) };
    },

    /**
     * 0.2.1 「知道了」 (SPEC §2.11.2 rule 7, §5.2): the user closes one reminder problem of a
     * session. Ids only; works whether or not the session is open in this window.
     */
    acknowledgeReminder(payload) {
      const rec = requireSession(payload.sessionId);
      if (typeof payload.causeId !== 'string' || !/^c[0-9a-f]{16}$/.test(payload.causeId)) {
        throw rpcError('slate/invalid-params', 'causeId is invalid');
      }
      if (!engine.reminders) throw rpcError('slate/unavailable', 'Reminders are not available');
      const result = engine.reminders.acknowledge(rec, payload.causeId);
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return result;
    },

    // ---- 0.2.x endpoints (SPEC §3.2): project mode, feedback, rules, suggestions, learning ----

    async setProjectMode(payload) {
      const meta = requireProject(payload.projectId);
      const mode = payload.mode;
      if (typeof mode !== 'string' || !PROJECT_MODES.includes(mode)) {
        throw rpcError('slate/invalid-params', 'mode must be auto, code, or general');
      }
      if (typeof engine.setProjectMode === 'function') {
        return engine.setProjectMode(payload.projectId, mode, meta);
      }
      const saved = await engine.store.setProjectMode(payload.projectId, mode, { name: meta.name, kind: meta.kind });
      engine.projects.set(payload.projectId, { ...meta, mode: saved.mode, revision: saved.revision });
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      const detectedMode = engine.detectedModeOf?.(payload.projectId) || 'code';
      const effectiveMode = mode === 'auto' ? detectedMode : mode;
      return { projectId: payload.projectId, mode: saved.mode, detectedMode, effectiveMode };
    },

    async reportWrongReminder(payload) {
      const rec = requireSession(payload.sessionId);
      if (typeof payload.causeId !== 'string' || !/^c[0-9a-f]{16}$/.test(payload.causeId)) {
        throw rpcError('slate/invalid-params', 'causeId is invalid');
      }
      const projectId = typeof payload.projectId === 'string' && payload.projectId ? payload.projectId : rec.projectId;
      if (projectId !== rec.projectId) {
        throw rpcError('slate/session-workspace-mismatch', 'Session does not belong to this project');
      }
      const ALLOWED_REASONS = new Set(['not-code', 'is-check', 'expected-fail', 'not-same', 'wrong-mode', 'other']);
      const reason = typeof payload.reason === 'string' && ALLOWED_REASONS.has(payload.reason) ? payload.reason : 'other';
      const rawNote = typeof payload.note === 'string' ? payload.note.trim() : '';
      const note = rawNote ? Array.from(engine.redact ? engine.redact(rawNote) : rawNote).slice(0, 200).join('') : '';

      const rawLog = typeof engine.reminders?.rawProjectLog === 'function'
        ? engine.reminders.rawProjectLog(projectId, 200)
        : [];
      let entry = null;
      for (let i = rawLog.length - 1; i >= 0; i -= 1) {
        if (rawLog[i].causeId === payload.causeId && rawLog[i].sessionId === rec.id) {
          entry = rawLog[i];
          break;
        }
      }

      const ack = engine.reminders ? engine.reminders.acknowledge(rec, payload.causeId) : { acknowledged: false };
      let feedbackId = '';
      if (engine.learnStore) {
        const saved = await engine.learnStore.appendFeedback({
          projectId,
          sessionId: rec.id,
          causeId: payload.causeId,
          kind: entry?.kind || '',
          causeKey: entry?.causeKey || '',
          reason,
          note,
          at: now(),
        });
        feedbackId = saved.id;
      }

      const lang = payload.locale === 'en' ? 'en' : (engine.reminders?.sessionLang?.(rec) || 'zh');
      const quickRules = entry ? quickRulesForReminder(entry, lang) : [];

      let appliedRule;
      if (payload.quickRule && typeof payload.quickRule === 'object' && engine.rulesStore) {
        const draft = payload.quickRule.rule && typeof payload.quickRule.rule === 'object'
          ? payload.quickRule.rule
          : payload.quickRule;
        const candidateRule = {
          ...draft,
          enabled: draft.enabled !== false,
          source: { ...(draft.source || {}), kind: 'user' },
        };
        if (!candidateRule.id) candidateRule.id = userRuleId(candidateRule);
        const checked = validateRule(candidateRule, { scope: 'project' });
        if (!checked.ok) throw rpcError('slate/invalid-rule', checked.error);
        const written = await engine.rulesStore.writeRule('project', projectId, checked.rule, { by: 'user' });
        if (checked.rule.type === 'projectMode' && typeof engine.onProjectModeRuleApplied === 'function') {
          await engine.onProjectModeRuleApplied(projectId);
        }
        await engine.recompileRules?.(projectId);
        await engine.learnRunner?.refreshCache?.();
        appliedRule = written.rule;
      }

      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return {
        closed: Boolean(ack.acknowledged),
        feedbackId,
        ...(appliedRule ? { appliedRule } : {}),
        quickRules,
      };
    },

    getQuickRules(payload) {
      if (payload.projectId !== undefined && payload.projectId !== 'unassigned') {
        requireProject(payload.projectId);
      }
      if (typeof payload.kind !== 'string' || !payload.kind.trim()) {
        throw rpcError('slate/invalid-params', 'kind is required');
      }
      const lang = payload.locale === 'en' ? 'en' : 'zh';
      const quickRules = quickRulesForReminder(
        {
          kind: payload.kind,
          causeKey: typeof payload.causeKey === 'string' ? payload.causeKey : '',
          params: payload.params && typeof payload.params === 'object' ? payload.params : {},
        },
        lang
      );
      return { quickRules };
    },

    async applyQuickRule(payload) {
      requireProject(payload.projectId);
      if (!engine.rulesStore) throw rpcError('slate/unavailable', 'Rules store is not available');
      const rawRule = payload.rule && typeof payload.rule === 'object'
        ? (payload.rule.rule && typeof payload.rule.rule === 'object' ? payload.rule.rule : payload.rule)
        : null;
      if (!rawRule) throw rpcError('slate/invalid-params', 'rule is required');
      const candidateRule = {
        ...rawRule,
        enabled: rawRule.enabled !== false,
        source: { ...(rawRule.source || {}), kind: 'user' },
      };
      if (!candidateRule.id) candidateRule.id = userRuleId(candidateRule);
      const checked = validateRule(candidateRule, { scope: 'project' });
      if (!checked.ok) throw rpcError('slate/invalid-rule', checked.error);
      const saved = await engine.rulesStore.writeRule('project', payload.projectId, checked.rule, { by: 'user' });
      if (checked.rule.type === 'projectMode' && typeof engine.onProjectModeRuleApplied === 'function') {
        await engine.onProjectModeRuleApplied(payload.projectId);
      }
      await engine.recompileRules?.(payload.projectId);
      await engine.learnRunner?.refreshCache?.();
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { rule: saved.rule, version: saved.version, rulesVersion: saved.version };
    },

    async getRules(payload) {
      if (!engine.rulesStore) throw rpcError('slate/unavailable', 'Rules store is not available');
      const projectNameOf = (pid) => {
        if (!pid) return null;
        const name = engine.projects.get(pid)?.name;
        return typeof name === 'string' && name.trim() ? name.trim() : null;
      };
      const withCandidateScope = (cand, fallbackPid = null) => {
        const isGlobal = cand?.scope === 'global';
        const cpid = isGlobal ? null : (cand?.projectId || fallbackPid || null);
        return {
          ...cand,
          scope: isGlobal ? 'global' : 'project',
          projectId: cpid,
          projectName: isGlobal ? null : projectNameOf(cpid),
        };
      };
      const hasPid = typeof payload.projectId === 'string' && payload.projectId.trim().length > 0;
      if (hasPid) {
        const pid = payload.projectId.trim();
        requireProject(pid);
        const [projectDoc, globalDoc, candidates, history, allBugs] = await Promise.all([
          engine.rulesStore.readProject(pid),
          engine.rulesStore.readGlobal(),
          engine.learnStore ? engine.learnStore.readCandidates(pid) : [],
          engine.rulesStore.readHistory({ projectId: pid, limit: 100 }),
          engine.learnStore ? engine.learnStore.readBugs(50) : [],
        ]);
        const query = engine.ruleCompiler?.queryFor?.(pid) || null;
        const pName = projectNameOf(pid);
        const rules = [
          ...(projectDoc.rules || []).map((r) => ({ ...r, scope: 'project', projectId: pid, projectName: pName })),
          ...(globalDoc.rules || []).map((r) => ({ ...r, scope: 'global', projectId: null, projectName: null })),
        ];
        const suggestions = candidates.filter((c) => c.status === 'suggestion').map((c) => withCandidateScope(c, pid));
        const watching = candidates.filter((c) => c.status === 'watching').map((c) => withCandidateScope(c, pid));
        const bugs = allBugs.filter((b) => !b.projectId || b.projectId === pid);
        const version = projectDoc.version || 0;
        return {
          projectId: pid,
          version,
          rulesVersion: version,
          fileError: Boolean(query?.fileError || projectDoc.fileError || globalDoc.fileError),
          rules,
          suggestions,
          watching,
          history,
          bugs,
        };
      }

      const [globalDoc, candidates, history, bugs] = await Promise.all([
        engine.rulesStore.readGlobal(),
        engine.learnStore ? engine.learnStore.readCandidates() : [],
        engine.rulesStore.readHistory({ limit: 100 }),
        engine.learnStore ? engine.learnStore.readBugs(50) : [],
      ]);
      const rules = (globalDoc.rules || []).map((r) => ({ ...r, scope: 'global', projectId: null, projectName: null }));
      let fileError = Boolean(globalDoc.fileError);
      const pids = new Set([...engine.projects.keys()]);
      for (const rec of engine.index.values()) {
        if (!rec.hidden && rec.projectId && /^p[0-9a-f]{16}$/.test(rec.projectId)) pids.add(rec.projectId);
      }
      for (const pid of pids) {
        if (!/^p[0-9a-f]{16}$/.test(pid)) continue;
        const pDoc = await engine.rulesStore.readProject(pid);
        if (pDoc.fileError) fileError = true;
        const pName = projectNameOf(pid);
        for (const r of pDoc.rules || []) rules.push({ ...r, scope: 'project', projectId: pid, projectName: pName });
      }
      const suggestions = candidates.filter((c) => c.status === 'suggestion').map((c) => withCandidateScope(c));
      const watching = candidates.filter((c) => c.status === 'watching').map((c) => withCandidateScope(c));
      const version = globalDoc.version || 0;
      return {
        projectId: null,
        version,
        rulesVersion: version,
        fileError,
        rules,
        suggestions,
        watching,
        history,
        bugs,
      };
    },

    async revokeRule(payload) {
      if (!engine.rulesStore) throw rpcError('slate/unavailable', 'Rules store is not available');
      const scope = payload.scope === 'global' ? 'global' : (payload.scope === 'project' ? 'project' : '');
      if (!scope) throw rpcError('slate/invalid-params', 'scope must be project or global');
      if (scope === 'project') requireProject(payload.projectId);
      const ruleId = typeof payload.ruleId === 'string' ? payload.ruleId.trim() : '';
      if (!ruleId) throw rpcError('slate/invalid-params', 'ruleId is required');
      const res = await engine.rulesStore.disableRule(scope, scope === 'project' ? payload.projectId : null, ruleId, { by: 'user' });
      await engine.recompileRules?.(scope === 'project' ? payload.projectId : null);
      await engine.learnRunner?.refreshCache?.();
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { ok: true, version: res.version, rulesVersion: res.version };
    },

    async restoreRule(payload) {
      if (!engine.rulesStore) throw rpcError('slate/unavailable', 'Rules store is not available');
      const scope = payload.scope === 'global' ? 'global' : (payload.scope === 'project' ? 'project' : '');
      if (!scope) throw rpcError('slate/invalid-params', 'scope must be project or global');
      if (scope === 'project') requireProject(payload.projectId);
      const ruleId = typeof payload.ruleId === 'string' ? payload.ruleId.trim() : '';
      if (!ruleId) throw rpcError('slate/invalid-params', 'ruleId is required');
      const res = await engine.rulesStore.enableRule(scope, scope === 'project' ? payload.projectId : null, ruleId, { by: 'user' });
      await engine.recompileRules?.(scope === 'project' ? payload.projectId : null);
      await engine.learnRunner?.refreshCache?.();
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { ok: true, version: res.version, rulesVersion: res.version };
    },

    async revertRules(payload) {
      if (!engine.rulesStore) throw rpcError('slate/unavailable', 'Rules store is not available');
      const scope = payload.scope === 'global' ? 'global' : (payload.scope === 'project' ? 'project' : '');
      if (!scope) throw rpcError('slate/invalid-params', 'scope must be project or global');
      if (scope === 'project') requireProject(payload.projectId);
      const targetVersion = payload.targetVersion;
      if (!Number.isInteger(targetVersion) || targetVersion < 0) {
        throw rpcError('slate/invalid-params', 'targetVersion must be a non-negative integer');
      }
      const res = await engine.rulesStore.revertTo(scope, scope === 'project' ? payload.projectId : null, targetVersion, { by: 'user' });
      await engine.recompileRules?.(scope === 'project' ? payload.projectId : null);
      await engine.learnRunner?.refreshCache?.();
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { ok: true, version: res.version, rulesVersion: res.version };
    },

    async acceptSuggestion(payload) {
      requireProject(payload.projectId);
      if (!engine.learnStore || !engine.rulesStore) throw rpcError('slate/unavailable', 'Learning store is not available');
      const candidateId = typeof payload.candidateId === 'string' ? payload.candidateId.trim() : '';
      if (!candidateId) throw rpcError('slate/invalid-params', 'candidateId is required');
      const list = await engine.learnStore.readCandidates(payload.projectId);
      const idx = list.findIndex((c) => c.id === candidateId && (c.status === 'suggestion' || c.status === 'watching'));
      if (idx < 0) throw rpcError('slate/candidate-not-found', 'Suggestion not found');
      const cand = list[idx];
      const scope = cand.scope === 'global' ? 'global' : 'project';
      const baseRule = cand.rule && typeof cand.rule === 'object'
        ? { ...cand.rule, enabled: true }
        : {
            enabled: true,
            type: cand.type,
            match: cand.match,
            effect: cand.effect,
            ...(cand.reason ? { note: cand.reason } : {}),
          };
      if (!baseRule.id) baseRule.id = learnedRuleId(baseRule);
      baseRule.source = { ...(baseRule.source || {}), kind: 'user', by: 'user' };
      const checked = validateRule(baseRule, { scope });
      if (!checked.ok) throw rpcError('slate/invalid-rule', checked.error);

      const saved = await engine.rulesStore.writeRule(scope, scope === 'project' ? payload.projectId : null, checked.rule, { by: 'user' });
      if (checked.rule.type === 'projectMode' && scope === 'project' && typeof engine.onProjectModeRuleApplied === 'function') {
        await engine.onProjectModeRuleApplied(payload.projectId);
      }
      const nextList = list.slice();
      nextList[idx] = { ...cand, status: 'accepted', updatedAt: now() };
      await engine.learnStore.saveCandidates(payload.projectId, nextList);
      await engine.recompileRules?.(scope === 'project' ? payload.projectId : null);
      await engine.learnRunner?.refreshCache?.();
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { rule: saved.rule, version: saved.version, rulesVersion: saved.version };
    },

    async dismissSuggestion(payload) {
      requireProject(payload.projectId);
      if (!engine.learnStore) throw rpcError('slate/unavailable', 'Learning store is not available');
      const candidateId = typeof payload.candidateId === 'string' ? payload.candidateId.trim() : '';
      if (!candidateId) throw rpcError('slate/invalid-params', 'candidateId is required');
      const list = await engine.learnStore.readCandidates(payload.projectId);
      const idx = list.findIndex((c) => c.id === candidateId);
      if (idx < 0) throw rpcError('slate/candidate-not-found', 'Suggestion not found');
      const nextList = list.slice();
      nextList[idx] = { ...list[idx], status: 'dismissed', updatedAt: now() };
      await engine.learnStore.saveCandidates(payload.projectId, nextList);
      await engine.learnRunner?.refreshCache?.();
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { ok: true };
    },

    async learnNow(payload) {
      if (!engine.learnRunner) throw rpcError('slate/unavailable', 'Rule learning is not available');
      let pid;
      if (typeof payload.projectId === 'string' && payload.projectId.trim()) {
        pid = payload.projectId.trim();
        requireProject(pid);
      }
      const res = await engine.learnRunner.runNow({ projectId: pid, trigger: 'manual', force: true });
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return {
        runId: res.runId,
        status: res.status,
        ...(res.engine ? { engine: res.engine } : {}),
        ...(Number.isFinite(Number(res.durationMs)) ? { durationMs: Number(res.durationMs) } : {}),
        ...(Number.isFinite(Number(res.classifications)) ? { classifications: Number(res.classifications) } : {}),
        ...(res.fallbackUsed === true ? { fallbackUsed: true } : {}),
        ...(res.fallbackReason ? { fallbackReason: String(res.fallbackReason) } : {}),
        applied: Number(res.applied) || 0,
        suggestions: Number(res.suggestions) || 0,
        watching: Number(res.watching) || 0,
        inputTokens: Number(res.inputTokens) || 0,
        outputTokens: Number(res.outputTokens) || 0,
        batchesDone: Number(res.batchesDone) || 0,
        ...(res.errorCode ? { errorCode: res.errorCode } : {}),
        ...(res.error ? { error: res.error } : {}),
      };
    },

    async getLearnState() {
      if (!engine.learnRunner || !engine.learnStore) throw rpcError('slate/unavailable', 'Rule learning is not available');
      await engine.learnRunner.refreshCache();
      const [runs, bugs] = await Promise.all([
        engine.learnStore.readRuns(50),
        engine.learnStore.readBugs(50),
      ]);
      return {
        summary: engine.learnRunner.getSummary(),
        runs,
        bugs,
      };
    },

    async detectLearnModels() {
      if (!engine.learnRunner) throw rpcError('slate/unavailable', 'Rule learning is not available');
      const modelEnv = typeof engine.learnRunner.refreshModelEnv === 'function'
        ? await engine.learnRunner.refreshModelEnv()
        : (engine.learnRunner.getModelEnv?.() || null);
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { modelEnv };
    },

    async testDecisionModel(payload) {
      if (!engine.learnRunner || typeof engine.learnRunner.testDecisionModel !== 'function') {
        throw rpcError('slate/unavailable', 'Rule learning is not available');
      }
      return engine.learnRunner.testDecisionModel({
        baseUrl: typeof payload.baseUrl === 'string' ? payload.baseUrl.trim() : '',
        model: typeof payload.model === 'string' ? payload.model.trim() : '',
        apiKey: typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '',
      });
    },

    async prepareDecisionAssist(payload) {
      const lang = payload?.locale === 'en' ? 'en' : 'zh';
      const { workspaces, defaultWorkspaceId } = typeof engine.dispatch?.listAssistWorkspaces === 'function'
        ? engine.dispatch.listAssistWorkspaces(engine.ctx)
        : listAssistWorkspaces(engine.ctx);
      let models = null;
      if (typeof engine.learnRunner?.listModelCatalog === 'function') {
        try {
          models = await engine.learnRunner.listModelCatalog();
        } catch {
          models = null;
        }
      }
      const prompt = typeof engine.dispatch?.buildDecisionSetupPrompt === 'function'
        ? engine.dispatch.buildDecisionSetupPrompt(lang)
        : buildDecisionSetupPrompt(lang);
      const canDispatch = Boolean(
        typeof engine.dispatch?.triggerDecisionSetupSession === 'function'
        && typeof engine.ctx?.get?.('typertGateway')?.invoke === 'function'
      );
      return {
        canDispatch,
        workspaces,
        defaultWorkspaceId,
        models,
        prompt,
        title: lang === 'en' ? 'Set up decision model' : '配置决策模型',
      };
    },

    async assistDecisionModelSetup(payload) {
      if (typeof engine.dispatch?.triggerDecisionSetupSession !== 'function') {
        throw rpcError('slate/unavailable', 'Session dispatch is not available');
      }
      const lang = payload?.locale === 'en' ? 'en' : 'zh';
      const workspaceId = typeof payload?.workspaceId === 'string' ? payload.workspaceId.trim() : '';
      const workspacePath = typeof payload?.workspacePath === 'string' ? payload.workspacePath.trim() : '';
      const rawModel = payload?.model && typeof payload.model === 'object' ? payload.model : null;
      const model = rawModel && typeof rawModel.provider === 'string' && typeof rawModel.model === 'string'
        && rawModel.provider.trim() && rawModel.model.trim()
        ? { provider: rawModel.provider.trim(), model: rawModel.model.trim() }
        : null;
      return engine.dispatch.triggerDecisionSetupSession(engine.ctx, {
        lang,
        ...(workspaceId ? { workspaceId } : {}),
        ...(workspacePath ? { workspacePath } : {}),
        ...(model ? { model } : {}),
      });
    },

    // ---- 0.3.0 M1 status-bar overlay & managed doc endpoints (PR-M1-B) ----

    getOverlayState: getOverlayStateHandler,

    async undoDocEdit(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const editId = optionalNonEmptyString(body.editId, 'editId');
      const res = await engine.managedStore.undoLastEdit(projectId, editId ? { editId } : {});
      const privateNames = await readPrivateNames(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.targetPath ? { targetPath: res.targetPath } : {}),
        ...(res.baseHash ? { baseHash: res.baseHash } : {}),
        ...(res.expectedHash ? { expectedHash: res.expectedHash } : {}),
        ...(res.currentHash ? { currentHash: res.currentHash } : {}),
        ...(res.doc ? { doc: sanitizeDocForOverlay(res.doc, privateNames) } : {}),
        ...(res.undoneEdit ? { undoneEdit: sanitizeEditForOverlay(res.undoneEdit, privateNames) } : {}),
      };
    },

    async approvePendingEdit(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const editId = requireNonEmptyString(body.editId, 'editId');
      const res = await engine.managedStore.approvePendingEdit(projectId, editId);
      const privateNames = await readPrivateNames(projectId);
      if (res.ok && res.edit?.op === 'supersede:decision') {
        const eventAt = res.edit.supersededEvent?.at || res.edit.approvedAt || now();
        const evPayload = res.edit.supersededEvent?.decisionId && res.edit.supersededEvent?.oldSummary
          ? { ...res.edit.supersededEvent, projectId, at: eventAt }
          : null;
        if (evPayload) {
          const emitted = emitDecisionSuperseded(engine.ctx, evPayload, eventAt);
          if (emitted === true && typeof engine.managedStore.recordTrioStat === 'function') {
            await engine.managedStore.recordTrioStat(projectId, 'supersededSyncedCount', 1);
          }
        }
      }
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.targetPath ? { targetPath: res.targetPath } : {}),
        ...(res.baseHash ? { baseHash: res.baseHash } : {}),
        ...(res.currentHash ? { currentHash: res.currentHash } : {}),
        ...(res.expectedPassCount !== undefined ? { expectedPassCount: res.expectedPassCount } : {}),
        ...(res.observedPassed !== undefined ? { observedPassed: res.observedPassed } : {}),
        ...(res.doc ? { doc: sanitizeDocForOverlay(res.doc, privateNames) } : {}),
        ...(res.edit ? { edit: sanitizeEditForOverlay(res.edit, privateNames) } : {}),
      };
    },

    async rejectPendingEdit(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const editId = requireNonEmptyString(body.editId, 'editId');
      const res = await engine.managedStore.rejectPendingEdit(projectId, editId);
      const privateNames = await readPrivateNames(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.edit ? { edit: sanitizeEditForOverlay(res.edit, privateNames) } : {}),
      };
    },

    async syncBackfill(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const handoffId = optionalNonEmptyString(body.handoffId, 'handoffId');
      const res = await engine.managedStore.syncBackfillHandoff(projectId, handoffId || undefined);
      const privateNames = await readPrivateNames(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.handoff ? { handoff: sanitizeHandoffForOverlay(res.handoff, privateNames) } : {}),
        ...(res.doc ? { doc: sanitizeDocForOverlay(res.doc, privateNames) } : {}),
      };
    },

    async addManualRule(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const rawText = requireNonEmptyString(body.text, 'text');
      const text = sanitizeExportText(rawText, 240);
      if (!text) throw rpcError('slate/invalid-params', 'text is required');
      try {
        const rules = await engine.managedStore.addRule(projectId, { text, source: 'manual', active: true });
        const { allRulePrivateList: privateNames } = await collectRulePrivacyContext(projectId);
        engine.hub?.markDirty?.();
        engine.hub?.flushNow?.();
        return { ok: true, rules: rules.map((r) => sanitizeRuleForOverlay(r, privateNames)) };
      } catch (err) {
        if (err?.code === 'slate/conflict') {
          return { ok: false, reason: 'conflict' };
        }
        throw err;
      }
    },

    async toggleRule(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const ruleId = requireNonEmptyString(body.ruleId, 'ruleId');
      if (typeof body.active !== 'boolean') {
        throw rpcError('slate/invalid-params', 'ruleId and boolean active are required');
      }
      const res = await engine.managedStore.toggleRule(projectId, ruleId, body.active);
      const { allRulePrivateList: privateNames } = await collectRulePrivacyContext(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.rule ? { rule: sanitizeRuleForOverlay(res.rule, privateNames) } : {}),
        ...(Array.isArray(res.rules) ? { rules: res.rules.map((r) => sanitizeRuleForOverlay(r, privateNames)) } : {}),
      };
    },

    async deleteRule(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const ruleId = requireNonEmptyString(body.ruleId, 'ruleId');
      const res = await engine.managedStore.deleteRule(projectId, ruleId);
      const { allRulePrivateList: privateNames } = await collectRulePrivacyContext(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.deletedRule ? { rule: sanitizeRuleForOverlay(res.deletedRule, privateNames) } : {}),
        ...(Array.isArray(res.rules) ? { rules: res.rules.map((r) => sanitizeRuleForOverlay(r, privateNames)) } : {}),
      };
    },

    async muteInjection(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const injectionId = requireNonEmptyString(body.injectionId, 'injectionId');
      if (body.muted !== undefined && typeof body.muted !== 'boolean') {
        throw rpcError('slate/invalid-params', 'muted must be a boolean');
      }
      const muted = body.muted === undefined ? true : body.muted;
      const res = await engine.managedStore.muteInjection(projectId, injectionId, muted);
      const { allRulePrivateList: privateNames } = await collectRulePrivacyContext(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.injection ? { injection: sanitizeInjectionForOverlay(res.injection, privateNames) } : {}),
      };
    },

    async promoteInjectionToRule(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const injectionId = requireNonEmptyString(body.injectionId, 'injectionId');
      if (body.text !== undefined && typeof body.text !== 'string') {
        throw rpcError('slate/invalid-params', 'text must be a string');
      }
      const text = typeof body.text === 'string' ? sanitizeExportText(body.text, 240) : '';
      const res = await engine.managedStore.promoteInjectionToRule(projectId, injectionId, text);
      const { allRulePrivateList: privateNames } = await collectRulePrivacyContext(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: Boolean(res.ok),
        ...(res.reason ? { reason: res.reason } : {}),
        ...(res.rule ? { rule: sanitizeRuleForOverlay(res.rule, privateNames) } : {}),
        ...(res.injection ? { injection: sanitizeInjectionForOverlay(res.injection, privateNames) } : {}),
      };
    },

    async reinjectReminder(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const sessionId = requireNonEmptyString(body.sessionId, 'sessionId');
      const injectionId = requireNonEmptyString(body.injectionId, 'injectionId');
      if (body.force !== undefined && typeof body.force !== 'boolean') {
        throw rpcError('slate/invalid-params', 'force must be a boolean');
      }
      const rec = requireSession(sessionId);
      if (!projectsShareIdentity(projectId, rec.projectId)) {
        throw rpcError('slate/invalid-project', 'Session does not belong to project');
      }
      const state = await engine.managedStore.readProject(projectId);
      const inj = (state.injections || []).find((i) => i && i.id === injectionId);
      if (!inj) throw rpcError('slate/invalid-params', 'Injection not found');
      if (!engine.deliverer || typeof engine.deliverer.queue !== 'function') {
        return { ok: false, reason: 'deliverer-unavailable' };
      }
      const text = sanitizeExportText(inj.body || inj.summary || '', TURN_NOTICE_MAX_CHARS);
      if (!text) return { ok: false, reason: 'empty-notice' };
      const rawNotice = {
        role: 'user',
        id: `re_${injectionId}_${now()}`,
        content: [{ type: 'text', text }],
        source: { kind: 'dsh-slate', form: 'notice', purpose: 'reinject', injectionId },
      };
      const reserved = typeof engine.deliverer.reserveTurnNotice === 'function'
        ? engine.deliverer.reserveTurnNotice(sessionId, rawNotice, {
          key: injectionId,
          allowRepeat: body.force === true,
          maxChars: TURN_NOTICE_MAX_CHARS,
        })
        : { ok: true, notice: rawNotice };
      if (!reserved.ok) {
        return { ok: false, reason: reserved.reason };
      }
      const queued = Boolean(engine.deliverer.queue(sessionId, reserved.notice));
      if (queued) {
        reserved.commit?.();
        return { ok: true };
      }
      reserved.release?.();
      return { ok: false, reason: 'delivery-failed' };
    },

    async resolveFileConflict(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const conflictId = optionalNonEmptyString(body.conflictId, 'conflictId');
      const rawFile = conflictId ? optionalNonEmptyString(body.file, 'file') : requireNonEmptyString(body.file, 'file');
      const file = rawFile ? sanitizeExportText(rawFile, 160) : '';
      if (!conflictId && !file) throw rpcError('slate/invalid-params', 'conflictId or file is required');
      const allowedActions = new Set(['ack', 'ignore', 'pause-suggestion']);
      let action = 'ack';
      if (body.action !== undefined) {
        if (typeof body.action !== 'string' || !allowedActions.has(body.action)) {
          throw rpcError('slate/invalid-params', 'action must be ack, ignore, or pause-suggestion');
        }
        action = body.action;
      }
      const privateNames = await readPrivateNames(projectId);
      const activeList = detectParallelFileConflicts(projectId, engine.index, now());
      let active = null;
      if (conflictId) {
        active = activeList.find((c) => c.conflictId === conflictId) || null;
      } else {
        const matches = activeList.filter(
          (c) => c.rawPath === rawFile || c.file === file || cleanOverlayText(c.file, 160, privateNames) === file,
        );
        if (matches.length > 1) {
          throw rpcError('slate/invalid-params', 'Ambiguous conflict match; pass conflictId');
        }
        active = matches[0] || null;
      }
      if (!active) {
        throw rpcError('slate/invalid-params', 'Active file conflict not found');
      }
      const sessionIds = active.sessions.map((s) => s.sessionId);
      const latestConflictAt = active.sessions.reduce((m, s) => Math.max(m, s.at || 0), 0);
      const meta = await engine.managedStore.recordConflictDismissal(projectId, active.rawPath || active.file, action, {
        conflictId: active.conflictId,
        sessionIds,
        latestConflictAt,
      });
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        dismissals: (meta.conflictDismissals || []).map((d) => ({
          ...(d.conflictId ? { conflictId: safeOverlayId(d.conflictId, 40, privateNames) } : {}),
          file: cleanOverlayText(d.file ?? '', 160, privateNames),
          action: cleanOverlayText(d.action ?? 'ack', 32, privateNames),
          ...(Number.isFinite(d.at) ? { at: d.at } : {}),
          ...(Number.isFinite(d.latestConflictAt) ? { latestConflictAt: d.latestConflictAt } : {}),
          sessionIds: Array.isArray(d.sessionIds) ? d.sessionIds.map((s) => safeOverlayId(s, 80, privateNames)) : [],
        })),
      };
    },

    async setAutonomy(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const autonomy = body.autonomy;
      if (autonomy !== 'auto' && autonomy !== 'default' && autonomy !== 'confirm' && autonomy !== null) {
        throw rpcError('slate/invalid-params', 'autonomy must be auto, default, confirm, or null');
      }
      const meta = await engine.managedStore.setAutonomy(projectId, autonomy);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return { ok: true, projectId, autonomy: meta.autonomy };
    },

    async previewRepoDocsInit(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const progressStrategy = body.progressStrategy === 'migrate-to-docs' ? 'migrate-to-docs' : 'keep-root';
      const agentsPolicy = body.agentsPolicy === 'append-pointer' ? 'append-pointer' : 'untouched';
      const existingDocsPolicy = body.existingDocsPolicy === 'overwrite' ? 'overwrite' : 'merge';
      const locale = body.locale === 'en' ? 'en' : 'zh';
      const state = await engine.managedStore.readProject(projectId);
      const snap = engine.managedStore.getSnapshot(projectId);
      const cwdsByPid = buildVisibleCwdsByPid();
      const repoRoot = resolveProjectRepoRoot(projectId, state, snap, { cwdsByPid });
      if (!repoRoot) {
        return { ok: false, reason: 'missing-repo-root' };
      }
      const res = await engine.managedStore.inspectRepoInit(projectId, repoRoot, {
        progressStrategy,
        agentsPolicy,
        existingDocsPolicy,
        locale,
        issueToken: true,
      });
      if (!res.ok) {
        return { ok: false, reason: res.reason || 'scan-failed' };
      }
      const privateNames = await readPrivateNames(projectId, state.meta);
      return {
        ok: true,
        projectId: res.projectId,
        initToken: res.initToken,
        draftDigest: res.draftDigest,
        scan: res.scan,
        conflicts: res.conflicts,
        estimate: {
          ...res.estimate,
          openQuestions: (res.estimate?.openQuestions || []).map((q) => cleanOverlayText(q, 240, privateNames)).filter(Boolean),
        },
        paths: res.paths,
        sections: (res.sections || []).map((sec) => ({
          key: sec.key,
          relPath: sec.relPath,
          count: sec.count,
          preview: cleanOverlayText(sec.preview || '', 4000, privateNames),
        })),
      };
    },

    async commitRepoDocsInit(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const initToken = requireNonEmptyString(body.initToken, 'initToken');
      const progressStrategy = body.progressStrategy === 'migrate-to-docs' || body.progressStrategy === 'keep-root'
        ? body.progressStrategy
        : undefined;
      const agentsPolicy = body.agentsPolicy === 'append-pointer' || body.agentsPolicy === 'untouched'
        ? body.agentsPolicy
        : undefined;
      const existingDocsPolicy = body.existingDocsPolicy === 'overwrite' || body.existingDocsPolicy === 'merge'
        ? body.existingDocsPolicy
        : undefined;
      const draftDigest = typeof body.draftDigest === 'string' && body.draftDigest.trim() ? body.draftDigest.trim() : undefined;
      const locale = body.locale === 'en' ? 'en' : 'zh';
      const state = await engine.managedStore.readProject(projectId);
      const snap = engine.managedStore.getSnapshot(projectId);
      const cwdsByPid = buildVisibleCwdsByPid();
      const repoRoot = resolveProjectRepoRoot(projectId, state, snap, { cwdsByPid });
      const res = await engine.managedStore.commitRepoInit(projectId, {
        initToken,
        repoRoot: repoRoot || undefined,
        progressStrategy,
        agentsPolicy,
        existingDocsPolicy,
        draftDigest,
        locale,
      });
      if (!res.ok) {
        return { ok: false, blocked: Boolean(res.blocked), reason: res.reason || 'init-failed' };
      }
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        projectId: res.projectId,
        paths: res.paths,
        writtenFiles: res.writtenFiles,
        openQuestions: res.openQuestions || [],
        docsDetected: true,
      };
    },

    async acknowledgeExternalEdits(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      let items = null;
      if (body.items !== undefined) {
        if (!Array.isArray(body.items)) {
          throw rpcError('slate/invalid-params', 'items must be an array');
        }
        items = body.items
          .map((it) => {
            if (!it || typeof it !== 'object') return null;
            const relPath = typeof it.relPath === 'string' ? it.relPath.trim() : '';
            if (!relPath || relPath.startsWith('/') || relPath.includes('..')) return null;
            return {
              relPath,
              ...('expectedHash' in it ? { expectedHash: it.expectedHash === null ? null : String(it.expectedHash || '') } : {}),
            };
          })
          .filter(Boolean);
      }
      let relPaths = null;
      if (!items && body.relPaths !== undefined) {
        if (!Array.isArray(body.relPaths)) {
          throw rpcError('slate/invalid-params', 'relPaths must be an array');
        }
        relPaths = body.relPaths
          .map((r) => (typeof r === 'string' ? r.trim() : ''))
          .filter((r) => r && !r.startsWith('/') && !r.includes('..'));
      }
      const state = await engine.managedStore.readProject(projectId);
      const snap = engine.managedStore.getSnapshot(projectId);
      const cwdsByPid = buildVisibleCwdsByPid();
      const repoRoot = resolveProjectRepoRoot(projectId, state, snap, { cwdsByPid });
      const res = await engine.managedStore.acknowledgeExternalEdits(projectId, {
        items,
        relPaths,
        repoRoot: repoRoot || null,
      });
      if (!res.ok) {
        return { ok: false, reason: res.reason || 'ack-failed' };
      }
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        ackedRelPaths: res.ackedRelPaths || [],
        mismatchedRelPaths: res.mismatchedRelPaths || [],
        externalEdits: res.externalEdits || [],
      };
    },

    inspectStrataArchive: inspectStrataArchiveHandler,

    promoteRuleToMem0: promoteRuleToMem0Handler,

    async setMutePolicy(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const muted = body.muted !== false;
      const res = await engine.managedStore.setRuleMutePolicy(projectId, {
        key: optionalNonEmptyString(body.key, 'key') || '',
        ruleId: optionalNonEmptyString(body.ruleId, 'ruleId') || '',
        reason: optionalNonEmptyString(body.reason, 'reason') || '',
        summary: optionalNonEmptyString(body.summary, 'summary') || '',
        kind: body.kind === 'handoff' ? 'handoff' : 'reminder',
        muted,
      });
      if (!res.ok) {
        return { ok: false, reason: res.reason || 'mute-failed' };
      }
      const privateNames = await readPrivateNames(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        key: res.key,
        muted: Boolean(res.muted),
        mutedRules: (res.mutedRules || []).map((m) => sanitizeMutedRuleForOverlay(m, privateNames)).filter(Boolean),
      };
    },

    // ---- 0.3.2 v3 Invisible Ledger + Recap + Strata Drawer + Export/MCP ----

    async addLedgerMemory(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const rawText = requireNonEmptyString(body.text, 'text');
      const cleanText = sanitizeExportText(rawText, 300);
      if (!cleanText) throw rpcError('slate/invalid-params', 'text cannot be empty after sanitization');
      const display = await resolveProjectDisplayEntries([projectId]);
      const pname = display[0]?.name || '';
      await engine.managedStore.ensureProject(projectId, pname ? { name: pname } : {});
      const state = await engine.managedStore.readProject(projectId);
      const latestFold = Array.isArray(state.folds) && state.folds.length > 0 ? state.folds[state.folds.length - 1] : null;
      const veto = typeof body.veto === 'boolean' ? body.veto : detectVetoText(cleanText);
      const id = ledgerMemoryId(cleanText);
      await engine.managedStore.addRule(projectId, {
        id,
        text: cleanText,
        active: true,
        veto,
        source: 'manual',
        ...(latestFold?.foldId ? { foldId: latestFold.foldId } : {}),
      });
      await syncBriefForProject(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) });
    },

    async deleteLedgerMemory(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const memoryId = requireNonEmptyString(body.memoryId, 'memoryId');
      const sourceKind = body.sourceKind === 'doc' ? 'doc' : 'rule';
      const docSection = typeof body.docSection === 'string' ? body.docSection.trim() : '';
      let oldSummary = '';
      const stateBefore = await engine.managedStore.readProject(projectId);
      const snapBefore = engine.managedStore.getSnapshot(projectId);
      const wasPromoted = Boolean(stateBefore.meta?.promotedMem0Rules?.[memoryId] && stateBefore.meta.promotedMem0Rules[memoryId].promoteStatus !== 'queued');
      if (sourceKind === 'doc' && docSection) {
        const localDocItem = (stateBefore.doc?.[docSection] || []).find((it) => it && it.id === memoryId);
        if (!localDocItem) {
          const inRepoDocs = Boolean(snapBefore?.docsDetected && (snapBefore?.doc?.[docSection] || []).some((it) => it && it.id === memoryId));
          return { ok: false, reason: inRepoDocs ? 'repo-doc-readonly' : 'item-not-found' };
        }
        const res = await engine.managedStore.setDocItemStatus(projectId, docSection, memoryId, 'superseded');
        if (!res.ok) return { ok: false, reason: res.reason || 'delete-failed' };
        oldSummary = res.item?.text || '';
      } else {
        const targetRule = (stateBefore.rules || []).find((r) => r && r.id === memoryId);
        if (!targetRule) {
          const inRepoDocs = Boolean(snapBefore?.docsDetected && (snapBefore?.rules || []).some((r) => r && r.id === memoryId));
          return { ok: false, reason: inRepoDocs ? 'repo-doc-readonly' : 'memory-not-found' };
        }
        oldSummary = targetRule.text || '';
        const res = await engine.managedStore.toggleRule(projectId, memoryId, false);
        if (!res.ok) return { ok: false, reason: res.reason || 'delete-failed' };
      }
      const contracts = safeTrioContracts();
      const mem0Available = Boolean(
        (contracts.mem0Sync?.state && contracts.mem0Sync.state !== 'off')
        || (contracts.mem0Context?.state && contracts.mem0Context.state !== 'off')
      );
      let mem0Superseded = false;
      const shouldNotifyMem0 = wasPromoted || (sourceKind === 'doc' && docSection === 'decision');
      if (mem0Available && oldSummary && shouldNotifyMem0) {
        mem0Superseded = emitDecisionSuperseded(engine.ctx, {
          projectId,
          decisionId: memoryId,
          oldSummary,
          at: now(),
        });
        if (mem0Superseded && typeof engine.managedStore.recordTrioStat === 'function') {
          await engine.managedStore.recordTrioStat(projectId, 'supersededSyncedCount', 1).catch(() => {});
        }
      }
      await syncBriefForProject(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      const overlayState = await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) });
      return {
        ok: true,
        mem0Superseded,
        undo: {
          projectId,
          memoryId,
          sourceKind,
          ...(docSection ? { docSection } : {}),
          ...(wasPromoted ? { wasPromoted: true } : {}),
        },
        overlayState,
      };
    },

    async restoreLedgerMemory(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const memoryId = requireNonEmptyString(body.memoryId, 'memoryId');
      const sourceKind = body.sourceKind === 'doc' ? 'doc' : 'rule';
      const docSection = typeof body.docSection === 'string' ? body.docSection.trim() : '';
      if (sourceKind === 'doc' && docSection) {
        const res = await engine.managedStore.setDocItemStatus(projectId, docSection, memoryId, 'active');
        if (!res.ok) return { ok: false, reason: res.reason || 'restore-failed' };
      } else {
        const res = await engine.managedStore.toggleRule(projectId, memoryId, true);
        if (!res.ok) return { ok: false, reason: res.reason || 'restore-failed' };
        const stateAfter = await engine.managedStore.readProject(projectId);
        const restoredRule = (stateAfter.rules || []).find((r) => r && r.id === memoryId);
        if (body.wasPromoted === true && restoredRule?.text) {
          const { allRulePrivateList } = await collectRulePrivacyContext(projectId, stateAfter.meta);
          const cleanText = cleanOverlayText(restoredRule.text, 500, allRulePrivateList);
          await engine.managedStore.unmarkRulePromotedToMem0?.(projectId, memoryId);
          await promoteRuleToMem0Handler({
            projectId,
            ruleId: memoryId,
            expectedTextDigest: ovTextDigest(cleanText),
            confirmedByUser: true,
          }).catch(() => {});
        }
      }
      await syncBriefForProject(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
      };
    },

    async promoteLedgerMemory(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const memoryId = requireNonEmptyString(body.memoryId, 'memoryId');
      if (body.confirmedByUser !== true) return { ok: false, reason: 'unconfirmed' };
      const state = await engine.managedStore.readProject(projectId);
      const snap = engine.managedStore.getSnapshot(projectId);
      const effectiveRules = snap?.docsDetected && Array.isArray(snap?.rules) ? snap.rules : (state.rules || []);
      let rule = effectiveRules.find((r) => r && r.id === memoryId);
      if (!rule) {
        const effectiveDoc = snap?.docsDetected && snap?.doc ? snap.doc : state.doc;
        const docItem = ['spec', 'decision', 'context']
          .flatMap((sec) => (effectiveDoc?.[sec] || []))
          .find((it) => it && it.id === memoryId);
        if (!docItem?.text) return { ok: false, reason: 'memory-not-found' };
        const cleanDocText = sanitizeExportText(docItem.text, 300);
        const rid = ledgerMemoryId(cleanDocText);
        await engine.managedStore.addRule(projectId, { id: rid, text: cleanDocText, active: true, source: 'manual' });
        rule = { id: rid, text: cleanDocText, active: true };
      }
      const { privateNames } = await collectRulePrivacyContext(projectId, state.meta);
      const cleanText = cleanOverlayText(rule.text, 500, privateNames);
      const expectedTextDigest = typeof body.expectedTextDigest === 'string' && body.expectedTextDigest
        ? body.expectedTextDigest
        : ovTextDigest(cleanText);
      const res = await promoteRuleToMem0Handler({
        projectId,
        ruleId: rule.id,
        expectedTextDigest,
        confirmedByUser: true,
      });
      await syncBriefForProject(projectId);
      return {
        ...res,
        memoryId: rule.id,
        overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
      };
    },

    async unpromoteLedgerMemory(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const memoryId = requireNonEmptyString(body.memoryId, 'memoryId');
      const stateBefore = await engine.managedStore.readProject(projectId);
      const promoRecord = stateBefore.meta?.promotedMem0Rules?.[memoryId] || null;
      if (promoRecord?.event === 'DEDUP') {
        return {
          ok: false,
          reason: 'mem0-dedup-existing',
          overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
        };
      }
      const snapBefore = engine.managedStore.getSnapshot(projectId);
      const effectiveRules = snapBefore?.docsDetected && Array.isArray(snapBefore?.rules)
        ? snapBefore.rules
        : (stateBefore.rules || []);
      const ruleObj = effectiveRules.find((r) => r && r.id === memoryId);
      const contracts = safeTrioContracts();
      const mem0Available = Boolean(
        (contracts.mem0Sync?.state && contracts.mem0Sync.state !== 'off')
        || (contracts.mem0Context?.state && contracts.mem0Context.state !== 'off')
      );
      let mem0Superseded = false;
      if (promoRecord?.event === 'ADD' && mem0Available && ruleObj?.text) {
        mem0Superseded = emitDecisionSuperseded(engine.ctx, {
          projectId,
          decisionId: memoryId,
          oldSummary: ruleObj.text,
          at: now(),
        });
      }
      if (typeof engine.managedStore.unmarkRulePromotedToMem0 === 'function') {
        await engine.managedStore.unmarkRulePromotedToMem0(projectId, memoryId);
      }
      await syncBriefForProject(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        mem0Superseded,
        overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
      };
    },

    async addLedgerTodo(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const rawText = requireNonEmptyString(body.text, 'text');
      const cleanText = sanitizeExportText(rawText, 240);
      if (!cleanText) throw rpcError('slate/invalid-params', 'text cannot be empty');
      const display = await resolveProjectDisplayEntries([projectId]);
      const pname = display[0]?.name || '';
      await engine.managedStore.ensureProject(projectId, pname ? { name: pname } : {});
      const res = await engine.managedStore.addTodoItem(projectId, { text: cleanText });
      if (!res.ok) return { ok: false, reason: res.reason || 'add-todo-failed' };
      await syncBriefForProject(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        todo: res.todo,
        overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
      };
    },

    async toggleLedgerTodo(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const todoId = requireNonEmptyString(body.todoId, 'todoId');
      const res = await engine.managedStore.toggleTodoItem(projectId, todoId, body.done === true);
      if (!res.ok) return { ok: false, reason: res.reason || 'toggle-todo-failed' };
      await syncBriefForProject(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        todo: res.todo,
        overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
      };
    },

    async deleteLedgerTodo(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const todoId = requireNonEmptyString(body.todoId, 'todoId');
      const res = await engine.managedStore.deleteTodoItem(projectId, todoId);
      if (!res.ok) return { ok: false, reason: res.reason || 'delete-todo-failed' };
      await syncBriefForProject(projectId);
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      return {
        ok: true,
        overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
      };
    },

    async readStrataFoldDetail(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const foldId = typeof body.foldId === 'string' ? body.foldId.trim() : '';
      const archiveRefArg = typeof body.archiveRef === 'string' ? body.archiveRef.trim() : '';
      const includeRaw = body.includeRaw === true;
      const state = await engine.managedStore.readProject(projectId);
      const privateNames = await readPrivateNames(projectId, state.meta);
      const folds = Array.isArray(state.folds) ? state.folds : [];
      let fold = null;
      if (foldId) {
        fold = folds.find((f) => f && f.foldId === foldId) || null;
      } else if (archiveRefArg) {
        fold = folds.find((f) => f && f.archiveRef === archiveRefArg) || null;
      } else {
        fold = folds[folds.length - 1] || null;
      }
      const resolvedRef = (fold?.archiveRef && parseArchiveRef(fold.archiveRef) ? fold.archiveRef : null)
        || (archiveRefArg && parseArchiveRef(archiveRefArg) ? archiveRefArg : null);

      let rawArchive = null;
      if (includeRaw && resolvedRef) {
        rawArchive = await inspectStrataArchiveHandler({ projectId, archiveRef: resolvedRef });
      }
      if (!fold && !rawArchive) {
        return { ok: true, found: false, fold: null, rawArchive: null };
      }
      const bullets = fold?.bullets?.length
        ? fold.bullets.map((b) => cleanOverlayText(b, 200, privateNames)).filter(Boolean)
        : (fold?.summary ? [cleanOverlayText(fold.summary, 280, privateNames)].filter(Boolean) : []);
      const foldSid = safeOverlayId(fold?.sessionId, 120) || '';
      return {
        ok: true,
        found: true,
        fold: fold
          ? {
              foldId: safeOverlayId(fold.foldId, 80) || 'fold',
              sessionId: foldSid,
              sessionTitle: resolveFoldSessionTitle(foldSid, privateNames),
              tier: fold.tier || 1,
              topic: cleanOverlayText(fold.topic || '', 120, privateNames),
              summary: cleanOverlayText(fold.summary || '', 500, privateNames),
              bullets,
              archiveRef: resolvedRef,
              createdAt: fold.createdAt || '',
              at: fold.at || 0,
            }
          : null,
        rawArchive,
      };
    },

    async setBriefSync(payload) {
      if (!engine.managedStore) throw rpcError('slate/unavailable', 'Managed store is not available');
      const body = requirePayloadObject(payload);
      const projectId = requireM1Project(body.projectId);
      const enabled = body.enabled === true;
      const display = await resolveProjectDisplayEntries([projectId]);
      const projectName = display[0]?.name || projectId;
      await engine.managedStore.ensureProject(projectId, projectName ? { name: projectName } : {});
      const state = await engine.managedStore.readProject(projectId);
      const snap = engine.managedStore.getSnapshot(projectId);
      const cwdsByPid = buildVisibleCwdsByPid();
      const repoRoot = resolveProjectRepoRoot(projectId, state, snap, { cwdsByPid });
      const { privateNames, allRulePrivateList } = await collectRulePrivacyContext(projectId, state.meta, { cwdsByPid });
      const ledger = buildV3Ledger({
        projectId,
        projectName,
        state,
        snap,
        effectiveDoc: snap?.docsDetected && snap?.doc ? snap.doc : state.doc,
        effectiveRules: snap?.docsDetected && Array.isArray(snap?.rules) ? snap.rules : state.rules,
        promotedMap: state.meta?.promotedMem0Rules || {},
        privateNames,
        allRulePrivateList,
        trioContracts: safeTrioContracts(),
      });
      const markdownText = enabled
        ? formatReadOnlyBriefMarkdown({ projectName, ledger, updatedIso: new Date(now()).toISOString() })
        : '';
      const res = await engine.managedStore.setBriefEnabled(projectId, enabled, { repoRoot, markdownText });
      engine.hub?.markDirty?.();
      engine.hub?.flushNow?.();
      const safeSyncResult = res.syncResult
        ? (({ absPath: _omit, ...rest }) => rest)(res.syncResult)
        : null;
      return {
        ok: true,
        briefEnabled: res.briefEnabled,
        syncResult: safeSyncResult,
        hasRepoRoot: Boolean(repoRoot),
        overlayState: await getOverlayStateHandler({ projectId, ...(body.sessionId ? { sessionId: body.sessionId } : {}) }),
      };
    },

    async getMcpSetup(payload) {
      const body = requirePayloadObject(payload || {});
      const projectId = body.projectId ? requireM1Project(body.projectId) : '';
      const scriptPath = fileURLToPath(new URL('../bin/slate-mcp.js', import.meta.url));
      let projectName = projectId;
      if (projectId) {
        const display = await resolveProjectDisplayEntries([projectId]);
        projectName = display[0]?.name || projectId;
      }
      return {
        ok: true,
        command: 'node',
        scriptPath,
        projectId,
        projectName,
      };
    },
  };
}
