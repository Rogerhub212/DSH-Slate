/**
 * Unified session state machine (SPEC §2.7, FR-06).
 *
 * One pure reducer serves both tracks: the live tracker feeds host `session/event`s one
 * at a time, and the cold reader replays the decoded log tail through the same code
 * (`source: 'log'`). Everything kept on a record is already redacted and clamped.
 */

import { createHash } from 'node:crypto';
import { parseTestCounts } from './evidence.js';
import { classifyCheckKind, countsAsCheck, createShellPairer, runnerSigOf, shellCommandOf, resultCallIdOf } from './observer.js';
import { redactLine } from './redact.js';
import { sanitizeUserMessageText, USER_MESSAGE_CACHE_LIMIT, USER_MESSAGE_MAX_CHARS } from './docs/user-messages.js';

export const STATES = Object.freeze(['error', 'approval', 'question', 'failing', 'interrupted', 'running', 'done', 'idle']);
export const STATE_PRIORITY = Object.freeze(Object.fromEntries(STATES.map((s, i) => [s, i + 1])));
export const ATTENTION_STATES = Object.freeze(new Set(['error', 'approval', 'question', 'failing', 'interrupted']));

export const MAX_EVIDENCE = 5;
export const MAX_FOLDS = 3;
export const MAX_CHANGE_PATHS = 5;
export const MAX_RECENT_USER_MESSAGES = USER_MESSAGE_CACHE_LIMIT;
export const COLD_INTERRUPT_MS = 2 * 60 * 1000;
export const ATTENTION_EXPIRE_MS = 7 * 24 * 3600 * 1000;
const MAX_TOOL_CALLS = 24;

/** Event types the reducer reads; every other type returns at the first line. */
export const TRACKED_EVENT_TYPES = Object.freeze(new Set([
  'turn/start',
  'turn/end',
  'tool/call',
  'tool/result',
  'approval/asked',
  'approval/decided',
  'todo/write',
  'llm/retry',
  'assistant/message',
  'user/message',
  'workspace/changes',
  'session/title',
]));

/**
 * Escalation flag (§2.7.1): not a ninth state but a mark on any state, meaning "Slate
 * reminded up to the limit and got no response; it is yours now". An escalated session
 * needs attention whatever its state; inside the attention group it sorts with its own
 * state's priority, and after `interrupted` when its state is not an attention state.
 */
export const ESCALATED_RANK = 5.5;

/** Set or clear the escalation flag. Returns whether it changed. */
export function setEscalated(rec, on, at = Date.now()) {
  const value = Boolean(on);
  if (Boolean(rec.escalated) === value) return false;
  rec.escalated = value;
  rec.escalatedAt = value ? at : 0;
  return true;
}

/**
 * Whether a session needs the user: an attention state, or the escalation flag.
 * `owned` (0.2.2, user 2026-12-05 「先注入，处理不了再升级」): the reminder engine is handling
 * this session's `failing` (it held the turn open with a reminder, or the user acknowledged
 * it). Such a `failing` needs the user only once it escalated; one the engine could not
 * remind (reminders off, the kind off, a session it cannot reach, no turn-stopping this
 * turn) needs the user right away, as before.
 */
export function needsAttention(state, escalated, owned = false) {
  if (state === 'failing' && owned && !escalated) return false;
  return ATTENTION_STATES.has(state) || Boolean(escalated);
}

/**
 * Sort rank inside the lists: the state's priority, escalated non-attention states after
 * `interrupted`; a `failing` the engine handles (not escalated) sorts with `done`.
 */
export function displayRank(state, escalated, owned = false) {
  if (state === 'failing' && owned && !escalated) return STATE_PRIORITY.done;
  if (ATTENTION_STATES.has(state)) return STATE_PRIORITY[state];
  return escalated ? ESCALATED_RANK : (STATE_PRIORITY[state] ?? 99);
}

export const MACHINE_SESSION_RE = /^\[dsh-[a-z0-9-]+:delegated\s+[a-z0-9_-]+\]/i;

export function createRecord(id) {
  return {
    id,
    state: 'idle',
    stateAt: 0,
    lastEventAt: 0,
    seq: -1,
    turn: 0,
    turnOpen: false,
    approval: null,
    question: null,
    error: null,
    doneAt: 0,
    retryCount: 0,
    evidence: [],
    turnChecks: [],
    todo: null,
    changes: null,
    folds: [],
    progress: '',
    progressAt: 0,
    progressSource: '',
    firstUserText: null,
    recentUserMessages: [],
    eventTitle: '',
    toolCalls: new Map(),
    ratio: null,
    source: 'live',
    escalated: false,
    escalatedAt: 0,
    /** The reminder engine handles this turn's `failing` (set at `turn/end`, cleared at `turn/start`). */
    slateOwnedFailing: false,
    takenOverBy: null,
  };
}

function eventTime(event, now) {
  const t = event?.time;
  return typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : now;
}

function setState(rec, state, at) {
  if (rec.state !== state) {
    rec.state = state;
    rec.stateAt = at;
    return true;
  }
  return false;
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n');
}

/** First sentence of a reply (for the "progress" line). */
export function firstSentence(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const m = clean.match(/^(.+?[。！？!?]|.+?\.(?=\s|$))/);
  return (m ? m[1] : clean).trim();
}

export function evidenceId(sessionId, callId) {
  return `e${createHash('sha256').update(`${sessionId}\u0000${callId}`).digest('hex').slice(0, 16)}`;
}

function parseArgs(raw) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

function questionTextOf(argumentsRaw) {
  const args = parseArgs(argumentsRaw);
  const first = Array.isArray(args.questions) ? args.questions[0] : null;
  const q = typeof first?.question === 'string' ? first.question : (typeof args.question === 'string' ? args.question : '');
  return redactLine(q, 120);
}

function rememberCall(rec, callId, info) {
  rec.toolCalls.delete(callId);
  rec.toolCalls.set(callId, info);
  while (rec.toolCalls.size > MAX_TOOL_CALLS) rec.toolCalls.delete(rec.toolCalls.keys().next().value);
}

/** Summary of a `todo/write` list (≤40 chars for the current item). */
export function summarizeTodos(todos) {
  if (!Array.isArray(todos)) return null;
  const items = todos.filter((t) => t && typeof t.content === 'string');
  if (items.length === 0) return null;
  const done = items.filter((t) => t.status === 'completed').length;
  const current = items.find((t) => t.status === 'in_progress');
  return {
    done,
    total: items.length,
    current: current ? redactLine(current.content, 40) : '',
    items: items.slice(0, 8).map((t) => ({ content: redactLine(t.content, 120), status: String(t.status || 'pending') })),
  };
}

/**
 * Whether the turn's checks end in failure (§2.7.2): any runner whose last result is failed.
 * Only tier-A failures count; a B-tier (file-name guess) pass still answers its runner.
 */
export function turnIsFailing(turnChecks) {
  const last = new Map();
  for (const check of turnChecks) {
    if (!countsAsCheck(check)) continue;
    last.set(check.sig, check.status);
  }
  for (const status of last.values()) if (status === 'failed') return true;
  return false;
}

/**
 * Apply one session event.
 * @param {ReturnType<typeof createRecord>} rec
 * @param {object} event
 * @param {{ now?: number, pairer?: ReturnType<typeof createShellPairer>, source?: 'live'|'log', onOutput?: (ev: object, text: string) => void }} env
 * @returns {boolean} whether the record changed
 */
export function applyEvent(rec, event, env = {}) {
  const type = event?.type;
  if (!TRACKED_EVENT_TYPES.has(type)) return false;
  const now = env.now ?? Date.now();
  const at = eventTime(event, now);
  const data = event.data || {};
  // runtime-context snapshots (and every non-user message) are not activity (§2.7.3 rule 4)
  if (type === 'user/message' && data.source?.kind !== 'user') return false;
  if (typeof event.seq === 'number' && event.seq > rec.seq) rec.seq = event.seq;
  if (at > rec.lastEventAt) rec.lastEventAt = at;

  switch (type) {
    case 'turn/start': {
      rec.turnOpen = true;
      rec.turn = typeof data.turn === 'number' ? data.turn : rec.turn + 1;
      rec.approval = null;
      rec.question = null;
      rec.error = null;
      rec.doneAt = 0;
      rec.retryCount = 0;
      rec.turnChecks = [];
      rec.slateOwnedFailing = false;
      setState(rec, 'running', at);
      return true;
    }
    case 'turn/end': {
      const reason = data.reason || {};
      const kind = reason.kind;
      if (kind === 'forked') return true;
      rec.turnOpen = false;
      rec.approval = null;
      rec.question = null;
      if (kind === 'completed' || kind === 'max-tokens' || kind === undefined) {
        if (turnIsFailing(rec.turnChecks)) {
          setState(rec, 'failing', at);
        } else {
          setState(rec, 'done', at);
          rec.doneAt = at;
        }
      } else if (kind === 'aborted') {
        const why = reason.reason?.kind;
        setState(rec, why === 'disposed' ? 'interrupted' : 'idle', at);
      } else if (kind === 'error') {
        const err = reason.error || {};
        rec.error = { code: redactLine(err.code || 'error', 40), message: redactLine(err.message || '', 120) };
        setState(rec, 'error', at);
      } else if (kind === 'blocked') {
        rec.error = { code: 'blocked', message: redactLine(reason.message || reason.reason || '', 120) };
        setState(rec, 'error', at);
      } else if (kind === 'interrupted') {
        setState(rec, 'interrupted', at);
      } else {
        setState(rec, 'done', at);
        rec.doneAt = at;
      }
      return true;
    }
    case 'tool/call': {
      const callId = typeof data.callId === 'string' ? data.callId : '';
      if (!callId) return false;
      const command = shellCommandOf(data);
      rememberCall(rec, callId, { name: String(data.name || ''), command: command ? redactLine(command, 200) : '' });
      if (command && env.pairer) env.pairer.onCall(rec.id, data);
      if (data.name === 'ask_user_question' && (rec.turnOpen || rec.state === 'running')) {
        rec.question = { callId, askedAt: at, text: questionTextOf(data.arguments), viaPending: false };
        setState(rec, 'question', at);
      }
      return true;
    }
    case 'tool/result': {
      const callId = resultCallIdOf(data);
      let changed = false;
      if (env.pairer && callId) {
        const exec = env.pairer.onResult(rec.id, data);
        if (exec && exec.evidence) {
          addEvidence(rec, exec, at, env);
          changed = true;
        }
      }
      if (callId && rec.approval && rec.approval.callId === callId) {
        rec.approval = null;
        if (rec.turnOpen) setState(rec, rec.question ? 'question' : 'running', at);
        changed = true;
      }
      if (callId && rec.question && rec.question.callId === callId) {
        rec.question = null;
        if (rec.turnOpen) setState(rec, rec.approval ? 'approval' : 'running', at);
        changed = true;
      }
      return changed;
    }
    case 'approval/asked': {
      const callId = typeof data.callId === 'string' ? data.callId : '';
      const call = callId ? rec.toolCalls.get(callId) : null;
      const toolName = redactLine(data.toolName || call?.name || '', 60);
      rec.approval = {
        id: typeof data.id === 'string' ? data.id : '',
        callId,
        toolName,
        command: call?.command ? redactLine(call.command, 120) : toolName,
        askedAt: at,
        viaPending: false,
      };
      setState(rec, 'approval', at);
      return true;
    }
    case 'approval/decided': {
      if (!rec.approval) return false;
      if (rec.approval.id && data.id && rec.approval.id !== data.id) return false;
      rec.approval = null;
      if (rec.turnOpen) setState(rec, rec.question ? 'question' : 'running', at);
      return true;
    }
    case 'todo/write': {
      const todo = summarizeTodos(data.todos);
      rec.todo = todo;
      return true;
    }
    case 'llm/retry': {
      rec.retryCount += 1;
      return true;
    }
    case 'assistant/message': {
      const text = textOf(data.message?.content);
      if (!text.trim()) return false;
      if (rec.progressSource === 'outline' && rec.progressAt >= at) return false;
      rec.progress = redactLine(firstSentence(text), 120);
      rec.progressSource = 'assistant';
      rec.progressAt = at;
      return true;
    }
    case 'user/message': {
      if (data.source?.kind !== 'user') return false;
      const rawText = textOf(data.content);
      let changed = false;
      if (!MACHINE_SESSION_RE.test(rawText.trim())) {
        const entryText = sanitizeUserMessageText(rawText, USER_MESSAGE_MAX_CHARS);
        if (entryText) {
          const entry = {
            id: typeof event.id === 'string' && event.id.trim()
              ? event.id.trim()
              : (typeof data.id === 'string' && data.id.trim() ? data.id.trim() : null),
            seq: typeof event.seq === 'number' && Number.isFinite(event.seq) ? event.seq : null,
            at,
            text: entryText,
          };
          if (!Array.isArray(rec.recentUserMessages)) rec.recentUserMessages = [];
          const dupIdx = rec.recentUserMessages.findIndex((m) => (
            (entry.id && m.id === entry.id)
            || (entry.seq !== null && m.seq === entry.seq && m.text === entry.text)
            || (!entry.id && entry.seq === null && m.text === entry.text && m.at === entry.at)
          ));
          if (dupIdx >= 0) {
            rec.recentUserMessages[dupIdx] = entry;
          } else {
            rec.recentUserMessages.push(entry);
            if (rec.recentUserMessages.length > MAX_RECENT_USER_MESSAGES) {
              rec.recentUserMessages.splice(0, rec.recentUserMessages.length - MAX_RECENT_USER_MESSAGES);
            }
            changed = true;
          }
          if (typeof env.onUserMessage === 'function') env.onUserMessage(rec.id, entry);
        }
      }
      if (rec.firstUserText !== null) return changed;
      rec.firstUserText = redactLine(rawText, 200);
      return true;
    }
    case 'session/title': {
      if (typeof data.title !== 'string' || !data.title.trim()) return false;
      rec.eventTitle = redactLine(data.title, 120);
      return true;
    }
    default:
      return false;
  }
}

function addEvidence(rec, exec, at, env) {
  const id = evidenceId(rec.id, exec.callId);
  const status = exec.status === 'passed' ? 'passed' : 'failed';
  const checkKind = exec.checkKind || classifyCheckKind(exec.command);
  const item = {
    id,
    sessionId: rec.id,
    callId: exec.callId,
    toolName: exec.toolName,
    command: redactLine(exec.command, 200),
    status,
    exitCode: exec.exitCode,
    summary: redactLine(exec.outputSummary, 360),
    counts: parseTestCounts(exec.outputText) || undefined,
    at,
    source: env.source === 'log' ? 'log' : 'live',
    interesting: exec.interesting,
    tier: exec.tier,
    ...(checkKind ? { checkKind } : {}),
  };
  if (!item.counts) delete item.counts;
  if (!item.tier) delete item.tier;
  rec.evidence = rec.evidence.filter((e) => e.id !== id);
  rec.evidence.push(item);
  if (rec.evidence.length > MAX_EVIDENCE) rec.evidence.splice(0, rec.evidence.length - MAX_EVIDENCE);
  rec.turnChecks.push({ sig: runnerSigOf(exec.command), status, interesting: exec.interesting, tier: exec.tier });
  if (typeof env.onOutput === 'function') env.onOutput(item, exec.outputText);
}

/**
 * Pending remote events (P18) for one session: `user-questions/request` drives `question`,
 * `approval/request` backs up `approval`. Only entries we saw in the pending list are
 * cleared when they disappear from it.
 * @param {ReturnType<typeof createRecord>} rec
 * @param {{ question: boolean, approval: boolean }} pending
 * @param {number} now
 */
export function applyPending(rec, pending, now) {
  let changed = false;
  const active = rec.turnOpen || rec.state === 'running' || rec.state === 'question' || rec.state === 'approval';
  if (pending.question) {
    if (rec.question) {
      if (!rec.question.viaPending) {
        rec.question.viaPending = true;
        changed = true;
      }
    } else if (active) {
      rec.question = { callId: '', askedAt: now, text: '', viaPending: true };
      if (!rec.approval) setState(rec, 'question', now);
      changed = true;
    }
  } else if (rec.question?.viaPending) {
    rec.question = null;
    if (rec.turnOpen) setState(rec, rec.approval ? 'approval' : 'running', now);
    changed = true;
  }
  if (pending.approval) {
    if (rec.approval) {
      if (!rec.approval.viaPending) {
        rec.approval.viaPending = true;
        changed = true;
      }
    } else if (active) {
      rec.approval = { id: '', callId: '', toolName: '', command: '', askedAt: now, viaPending: true };
      setState(rec, 'approval', now);
      changed = true;
    }
  } else if (rec.approval?.viaPending) {
    rec.approval = null;
    if (rec.turnOpen) setState(rec, rec.question ? 'question' : 'running', now);
    changed = true;
  }
  return changed;
}

/**
 * After a cold replay: a session that is not in memory cannot still be waiting
 * (§2.7.2 cold rows).
 * @param {ReturnType<typeof createRecord>} rec
 * @param {{ live: boolean, now: number, runningElsewhere?: boolean }} opts
 */
export function finalizeCold(rec, { live, now, runningElsewhere = false }) {
  if (live) return false;
  if (rec.approval || rec.question) {
    rec.approval = null;
    rec.question = null;
    rec.turnOpen = false;
    return setState(rec, 'interrupted', rec.lastEventAt || now) || true;
  }
  if (rec.turnOpen) {
    if (!runningElsewhere && now - rec.lastEventAt > COLD_INTERRUPT_MS) {
      rec.turnOpen = false;
      setState(rec, 'interrupted', rec.lastEventAt || now);
      return true;
    }
    return setState(rec, 'running', rec.stateAt || rec.lastEventAt || now);
  }
  return false;
}

/**
 * 0.2.2 「知道了」 on a `failing` / `error` (user 2026-12-05, NOTES decisions 1–2): the ack
 * holds while the session still sits in the very state it closed, from the same turn end
 * (`stateAt`). The next turn (or any other state change) moves `stateAt`, so a new failure
 * shows again; the same one replayed from the log does not.
 * @param {{ state: string, stateAt: number } | null} ack
 */
export function stateAckHolds(rec, ack) {
  if (!ack || !rec) return false;
  if (ack.state !== 'failing' && ack.state !== 'error') return false;
  return rec.state === ack.state && Number(rec.stateAt) === Number(ack.stateAt);
}

/**
 * State after time-based decay (§2.7.2 bottom rows): `done` older than `recentDoneHours`
 * and attention states older than 7 days read as `idle`; a `failing` / `error` the user
 * acknowledged (`ack`, `stateAckHolds`) reads as `idle` too. Pure; the record is unchanged.
 */
export function effectiveState(rec, now, recentDoneHours, ack = null) {
  if (stateAckHolds(rec, ack)) return 'idle';
  if (rec.state === 'done' && rec.doneAt && now - rec.doneAt > recentDoneHours * 3600 * 1000) return 'idle';
  if (ATTENTION_STATES.has(rec.state) && now - Math.max(rec.lastEventAt, rec.stateAt) > ATTENTION_EXPIRE_MS) return 'idle';
  return rec.state;
}

/**
 * Replay a decoded log tail into a fresh record (cold sessions).
 * @param {string} id
 * @param {object[]} events
 * @param {{ now?: number }} [opts]
 */
export function replayEvents(id, events, opts = {}) {
  const rec = createRecord(id);
  rec.source = 'log';
  const pairer = createShellPairer({ max: 200 });
  const outputs = new Map();
  const env = {
    now: opts.now ?? Date.now(),
    pairer,
    source: 'log',
    onOutput: (item) => outputs.set(item.id, item.callId),
  };
  for (const event of events) applyEvent(rec, event, env);
  return rec;
}

/**
 * Whether a live session is a subagent (AC-06, user 2026-12-02). The Host writes
 * `{ parentSession, origin: 'subagent' }` into the child's session header when it creates it
 * (`dsh-subagent` childSessionMeta), so the header is there from the first event. Also
 * accepted: `header.parentSessionId` (the `session/list` field name) and `session.origin`.
 */
export function isSubagentSession(session) {
  try {
    const header = session?.header || {};
    return header.origin === 'subagent' || Boolean(header.parentSession) || Boolean(header.parentSessionId) || session?.origin === 'subagent';
  } catch {
    return false;
  }
}

/** `approval/decided` outcomes that only a person produces (P2); `cancelled` / `unavailable` are not. */
const USER_APPROVAL_OUTCOMES = /^(allowed|rejected)/;

/**
 * Whether a live event is something the user did themselves (§2.13 rule 3, user 2026-12-01):
 * - `user/message` with `source.kind === 'user'` (typed in the composer, or sent from Slate's
 *   board on a click). Runtime-context snapshots, Slate / Strata notices and follow-up wakes
 *   carry another `source.kind` and never count; neither do machine-maintenance messages
 *   (`[dsh-…:delegated …]`);
 * - `approval/decided` with an `allowed…` / `rejected` outcome;
 * - the `tool/result` that closes an open `ask_user_question` call (the answer).
 * A model's own step (`turn/start`, `tool/call`, `assistant/message`, …) never counts.
 * Call it before `applyEvent`, which clears `rec.question`.
 * @param {ReturnType<typeof createRecord>} rec
 * @param {object} event
 */
export function isUserAction(rec, event) {
  const data = event?.data || {};
  switch (event?.type) {
    case 'user/message': {
      if (data.source?.kind !== 'user') return false;
      if (MACHINE_SESSION_RE.test(textOf(data.content).trim())) return false;
      return !isMachineSession({ title: rec?.eventTitle || rec?.title, firstUserText: rec?.firstUserText });
    }
    case 'approval/decided':
      return typeof data.outcome === 'string' && USER_APPROVAL_OUTCOMES.test(data.outcome);
    case 'tool/result': {
      const callId = typeof data.callId === 'string' ? data.callId : '';
      return Boolean(callId && rec?.question && rec.question.callId === callId);
    }
    default:
      return false;
  }
}

/** Whether a session is a machine-maintenance session (§2.5.3 rule 3). */
export function isMachineSession({ title, firstUserText } = {}) {
  if (typeof firstUserText === 'string' && MACHINE_SESSION_RE.test(firstUserText.trim())) return true;
  if (typeof title === 'string' && MACHINE_SESSION_RE.test(title.trim())) return true;
  return false;
}
