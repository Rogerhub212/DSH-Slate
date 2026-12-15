/**
 * Live track (SPEC §2.4.1, FR-02): host `session/event`s update the in-memory
 * SessionIndex synchronously (no await, no disk), then mark the snapshot dirty.
 *
 * - The first line of the handler drops every event type outside the whitelist
 *   (stream chunks never get past it) and nothing clones `session.events`.
 * - `turn/end`: one Strata pressure sample, and the last `turnOutline` response as the
 *   progress line (P17).
 * - `workspace/changes`: `workspaceChanges.summary` is read on the next tick (P5); its
 *   absolute `cwd` is dropped.
 * - While a live session is running, `typertGateway.getPendingRemoteEvents()` is read
 *   once a second (P18) for `user-questions/request` / `approval/request`; no timer
 *   otherwise.
 * - Full outputs longer than 360 characters go into a 20 × 64 KiB ring buffer, redacted.
 */

import { sessionWorkingDirectory } from './vendor/project-scope.js';
import { applyEvent, applyPending, createRecord, firstSentence, isSubagentSession, isUserAction, TRACKED_EVENT_TYPES, MAX_CHANGE_PATHS } from './state-machine.js';
import { createShellPairer } from './observer.js';
import { samplePressure, normalizeFoldLanded } from './interop.js';
import { redactBlock, redactLine } from './redact.js';

/** POSIX `/…`, Windows `C:\\…` / `C:/…`, UNC `\\\\host\\…`, or a home-relative `~` path. */
function isAbsoluteAnyPlatform(p) {
  return p.startsWith('/') || p.startsWith('\\') || p.startsWith('~') || /^[A-Za-z]:[\\/]/.test(p);
}

export const SESSION_INDEX_MAX = 2000;
export const OUTPUT_RING_SIZE = 20;
export const OUTPUT_MAX_BYTES = 64 * 1024;
export const SHORT_OUTPUT_CHARS = 360;
export const PENDING_POLL_MS = 1000;

/**
 * The in-memory SessionIndex: id → record (state-machine record plus host metadata).
 */
export function createSessionIndex({ max = SESSION_INDEX_MAX } = {}) {
  const map = new Map();
  function activityOf(rec) {
    return Math.max(rec.lastEventAt || 0, rec.updatedAt || 0, rec.logMtime || 0);
  }
  function evict() {
    if (map.size <= max) return;
    const sorted = [...map.values()].filter((r) => !r.live).sort((a, b) => activityOf(a) - activityOf(b));
    for (const rec of sorted) {
      if (map.size <= max) break;
      map.delete(rec.id);
    }
  }
  return {
    get: (id) => map.get(id),
    has: (id) => map.has(id),
    ensure(id) {
      let rec = map.get(id);
      if (!rec) {
        rec = createRecord(id);
        Object.assign(rec, {
          cwd: '',
          workspacePath: '',
          workspaceId: '',
          listTitle: '',
          projcacheTitle: '',
          updatedAt: 0,
          logMtime: 0,
          live: false,
          seeded: false,
          projectId: '',
          branch: null,
          fp: '',
          runningElsewhere: false,
        });
        map.set(id, rec);
        evict();
      }
      return rec;
    },
    replace(id, rec) {
      map.set(id, rec);
    },
    delete: (id) => map.delete(id),
    values: () => map.values(),
    ids: () => [...map.keys()],
    get size() {
      return map.size;
    },
    activityOf,
  };
}

/** Ring buffer of full outputs keyed by evidence id. */
export function createOutputRing({ size = OUTPUT_RING_SIZE, maxBytes = OUTPUT_MAX_BYTES } = {}) {
  const map = new Map();
  return {
    put(evidenceIdValue, sessionId, text) {
      const block = redactBlock(text, maxBytes);
      map.delete(evidenceIdValue);
      map.set(evidenceIdValue, { sessionId, ...block });
      while (map.size > size) map.delete(map.keys().next().value);
    },
    get(evidenceIdValue) {
      return map.get(evidenceIdValue) || null;
    },
    get size() {
      return map.size;
    },
  };
}

/**
 * @param {object} ctx a context whose `get` reaches host services
 * @param {{
 *   index: ReturnType<typeof createSessionIndex>,
 *   outputs?: ReturnType<typeof createOutputRing>,
 *   onChange?: (rec: object, info: { type: string, at: number }) => void,
 *   onSessionSeen?: (rec: object, session: object) => void,
 *   now?: () => number,
 *   setTimer?: typeof setTimeout,
 * }} deps
 */
export function createTracker(ctx, deps) {
  const index = deps.index;
  const outputs = deps.outputs || createOutputRing();
  const onChange = typeof deps.onChange === 'function' ? deps.onChange : () => {};
  const onSessionSeen = typeof deps.onSessionSeen === 'function' ? deps.onSessionSeen : () => {};
  // §2.13 rule 3: the user acted (live events only; subagent sessions never count).
  const onUserAction = typeof deps.onUserAction === 'function' ? deps.onUserAction : null;
  // Reminder engine feed (§2.11): every whitelisted event after the state machine, and the
  // per-turn diff paths (§2.8.1). Both are synchronous and never throw into the host.
  const onEngineEvent = typeof deps.onEvent === 'function' ? deps.onEvent : null;
  const onTurnDiff = typeof deps.onTurnDiff === 'function' ? deps.onTurnDiff : null;
  const onUserMessage = typeof deps.onUserMessage === 'function' ? deps.onUserMessage : null;
  const now = deps.now || Date.now;
  const setTimer = deps.setTimer || setTimeout;
  const pairer = createShellPairer();
  const stats = { handled: 0, ignored: 0, totalNs: 0n, maxNs: 0n };
  let pollTimer = null;
  let disposed = false;

  const env = {
    pairer,
    source: 'live',
    now: 0,
    onOutput: (item, text) => {
      const raw = String(text || '');
      if (raw.length > SHORT_OUTPUT_CHARS) {
        outputs.put(item.id, item.sessionId, raw);
      } else {
        item.output = redactBlock(raw, OUTPUT_MAX_BYTES).content;
      }
    },
    onUserMessage: (sessionId, entry) => {
      if (onUserMessage) onUserMessage(sessionId, entry);
    },
  };

  function get(name) {
    try {
      return ctx.get?.(name);
    } catch {
      return undefined;
    }
  }

  function readOutlineProgress(session) {
    try {
      const outline = get('sessionProjections')?.stateOf?.(session, 'turnOutline');
      const turns = Array.isArray(outline?.turns) ? outline.turns : [];
      const last = turns[turns.length - 1];
      const response = typeof last?.response === 'string' ? last.response : '';
      return response.trim() ? redactLine(firstSentence(response) || response, 120) : '';
    } catch {
      return '';
    }
  }

  function scheduleChanges(rec, sessionId, seq) {
    setTimer(() => {
      if (disposed) return;
      try {
        const summary = get('workspaceChanges')?.summary?.(sessionId, seq);
        if (!summary || typeof summary !== 'object') return;
        const files = Array.isArray(summary.files) ? summary.files : [];
        rec.changes = {
          turn: typeof summary.turn === 'number' ? summary.turn : rec.turn,
          total: Number(summary.total) || files.length,
          added: Number(summary.added) || 0,
          deleted: Number(summary.deleted) || 0,
          // Drop absolute paths before redaction: redactLine turns a path under the
          // home dir into `~/…` / `~\…`, which would no longer look absolute.
          top: files
            .slice(0, MAX_CHANGE_PATHS)
            .map((f) => (typeof f?.path === 'string' ? f.path : ''))
            .filter((p) => p && !isAbsoluteAnyPlatform(p))
            .map((p) => redactLine(p, 200))
            .filter(Boolean),
        };
        if (onTurnDiff) {
          try {
            onTurnDiff(rec, files.map((f) => (typeof f?.path === 'string' ? f.path : '')).filter((p) => p && !isAbsoluteAnyPlatform(p)));
          } catch {
            // optional
          }
        }
        onChange(rec, { type: 'workspace/changes', at: now() });
      } catch {
        // Changes are optional.
      }
    }, 0);
  }

  function handleEvent(session, event) {
    const type = event?.type;
    if (!TRACKED_EVENT_TYPES.has(type)) return;
    const started = process.hrtime.bigint();
    try {
      const id = typeof session?.id === 'string' ? session.id : '';
      if (!id || disposed) return;
      // Subagent sessions never enter Slate (AC-06): no record, no reminder engine, no ratio
      // sample, no changes, no onChange. A record left from before (cache) is dropped once.
      if (isSubagentSession(session)) {
        if (index.has(id)) {
          index.delete(id);
          onChange(null, { type: 'subagent/removed', at: 0 });
        }
        return;
      }
      const isNew = !index.has(id);
      const rec = index.ensure(id);
      rec.live = true;
      if (!rec.cwd || type === 'turn/start') {
        const cwd = sessionWorkingDirectory(session, get('workingDirectory'));
        if (cwd) rec.cwd = cwd;
      }
      env.now = now();
      const userAct = onUserAction && isUserAction(rec, event);
      const changed = applyEvent(rec, event, env);
      if (userAct) {
        try {
          onUserAction(env.now, rec);
        } catch {
          // never breaks the live track
        }
      }
      if (onEngineEvent) {
        try {
          onEngineEvent(rec, event);
        } catch {
          // the engine never breaks the live track
        }
      }
      if (type === 'turn/end') {
        const sample = samplePressure(ctx, session, env.now);
        if (sample) rec.ratio = sample;
        const progress = readOutlineProgress(session);
        if (progress) {
          rec.progress = progress;
          rec.progressSource = 'outline';
          rec.progressAt = rec.lastEventAt;
        }
      } else if (type === 'workspace/changes') {
        scheduleChanges(rec, id, event.seq);
      }
      if (isNew) onSessionSeen(rec, session);
      if (changed) onChange(rec, { type, at: rec.lastEventAt });
      if (type === 'turn/start' || type === 'tool/call') ensurePolling();
    } catch {
      // Never throw into the host's session observers.
    } finally {
      const spent = process.hrtime.bigint() - started;
      stats.handled += 1;
      stats.totalNs += spent;
      if (spent > stats.maxNs) stats.maxNs = spent;
    }
  }

  function handleDisposed(session) {
    try {
      const id = typeof session?.id === 'string' ? session.id : '';
      if (!id) return;
      pairer.dropSession(id);
      const rec = index.get(id);
      if (rec) {
        rec.live = false;
        onChange(rec, { type: 'session/disposed', at: now() });
      }
    } catch {
      // ignore
    }
  }

  function handleFoldLanded(payload) {
    try {
      const parsed = normalizeFoldLanded(payload, now());
      if (!parsed) return;
      const rec = index.get(parsed.sessionId);
      if (!rec) return;
      rec.folds = [...rec.folds.filter((f) => f.foldId !== parsed.fold.foldId), parsed.fold].slice(-3);
      onChange(rec, { type: 'strata/fold-landed', at: parsed.fold.at });
    } catch {
      // ignore
    }
  }

  function hasRunning() {
    for (const rec of index.values()) {
      if (rec.live && (rec.turnOpen || rec.state === 'running' || rec.state === 'question' || rec.state === 'approval')) return true;
    }
    return false;
  }

  /** One read of the pending remote events (P18). Exposed for tests. */
  function pollPending() {
    const gateway = get('typertGateway');
    if (typeof gateway?.getPendingRemoteEvents !== 'function') return false;
    let list = [];
    try {
      const raw = gateway.getPendingRemoteEvents();
      list = Array.isArray(raw) ? raw : [];
    } catch {
      return false;
    }
    const bySession = new Map();
    for (const item of list) {
      const agentId = typeof item?.agentId === 'string' ? item.agentId : '';
      if (!agentId) continue;
      const entry = bySession.get(agentId) || { question: false, approval: false };
      if (item.event === 'user-questions/request') entry.question = true;
      if (item.event === 'approval/request') entry.approval = true;
      bySession.set(agentId, entry);
    }
    const t = now();
    let any = false;
    for (const rec of index.values()) {
      if (!rec.live) continue;
      const pending = bySession.get(rec.id) || { question: false, approval: false };
      if (applyPending(rec, pending, t)) {
        any = true;
        onChange(rec, { type: 'pending', at: t });
      }
    }
    return any;
  }

  function ensurePolling() {
    if (pollTimer || disposed) return;
    pollTimer = setInterval(() => {
      pollPending();
      if (!hasRunning()) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }, PENDING_POLL_MS);
    pollTimer.unref?.();
  }

  /** Mount on a context that has `sessions` (conditional, §2.4.1). */
  function mount(sessionCtx) {
    const offs = [];
    try {
      offs.push(sessionCtx.on('session/event', (session, event) => handleEvent(session, event), { global: true }));
    } catch {
      // no session events: live track stays off
    }
    try {
      offs.push(sessionCtx.on('session/disposed', (session) => handleDisposed(session), { global: true }));
    } catch {
      // optional
    }
    return () => {
      for (const off of offs) {
        try {
          if (typeof off === 'function') off();
        } catch {
          // ignore
        }
      }
    };
  }

  function dispose() {
    disposed = true;
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  return {
    handleEvent,
    handleDisposed,
    handleFoldLanded,
    pollPending,
    ensurePolling,
    isPolling: () => Boolean(pollTimer),
    mount,
    dispose,
    outputs,
    pairer,
    stats,
  };
}
