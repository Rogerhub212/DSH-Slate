/**
 * Reminder delivery (SPEC §2.4.1 hook table, §2.11.4, P21 – P23, P26).
 *
 * This is the ONLY file that registers the reminder host hooks and calls the agent inbox
 * (gate X2): `agent/pre-step` (prepend: outermost, runs after every inner listener),
 * `tools/post-execute` (bookkeeping only: the host's file path; nothing is delivered there,
 * the next step's pre-step appends what is due), `agent/turn-stopping` (end-of-turn
 * gate: hold the turn open once for gap / stale / recon, every level but off) and
 * `agent/created` (re-inject after a restart, P23). It also listens to `agent/status` (a
 * finishing session's idle, when a waiting call is made) and `agent/disposed` /
 * `session/disposed` (waiting calls dropped).
 * Allowed inbox calls: queued `inject` and, on the active level within the wake budget,
 * `followup`. Waking with the other inbox call, and `send` with the next-turn target, are
 * never used (P22).
 *
 * Every hook is wrapped: an error inside Slate returns the inner result unchanged. Without a
 * trigger the hooks return exactly what `next()` returned (same object, AC-01).
 */

import { tokenCounter } from './text.js';
import { strataBudget } from '../interop.js';

function sessionIdOf(agentLike) {
  const id = agentLike?.session?.id ?? agentLike?.id;
  return typeof id === 'string' ? id : '';
}

/**
 * Fallback for a call that waits for `idle` (user 2026-12-03): after this long without an
 * `agent/status` idle the call is made anyway and the timeout is reported to the engine,
 * which writes it to the reminder log.
 */
export const IDLE_WAIT_MS = 60000;

/**
 * Host inbox access for the engine. `ctx.agents` is looked up at use time (late service).
 *
 * A call for a session whose turn is just ending waits for that session's `agent/status`
 * `idle` (registered in `mountReminderHooks`, which feeds `onStatus`). Live run (0.2.2-rc.5,
 * .scratch/status-idle-probe): an inject made while `turn/end` is dispatched never reaches
 * the next turn, while one made in the idle callback always does (20/20). `inject` runs in
 * the idle callback; `followup` runs on the next macrotask (`setTimeout(0)`), after checking
 * the session is still idle — never a microtask (5/5 lost wakes). Queued turns that run back
 * to back send no idle between them: delivery waits for the whole run (expected).
 * @param {object} ctx
 * @param {{ setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} [opts]
 */
export const TURN_NOTICE_MAX_CHARS = 800;

function noticeTextChars(notice) {
  const c = notice?.content;
  const text = typeof c === 'string'
    ? c
    : (Array.isArray(c) ? c.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('\n') : '');
  return Array.from(text).length;
}

function clampNoticeChars(notice, maxChars) {
  if (!notice || typeof notice !== 'object') return notice;
  if (!Array.isArray(notice.content) || !notice.content[0] || typeof notice.content[0].text !== 'string') return notice;
  const chars = Array.from(notice.content[0].text);
  if (chars.length <= maxChars) return notice;
  const clamped = maxChars <= 1
    ? chars.slice(0, Math.max(0, maxChars)).join('')
    : `${chars.slice(0, maxChars - 1).join('').trimEnd()}…`;
  return {
    ...notice,
    content: [{ ...notice.content[0], text: clamped }, ...notice.content.slice(1)],
  };
}

function userTurnCountOf(messages = []) {
  if (!Array.isArray(messages)) return 1;
  let count = 0;
  for (const m of messages) {
    if (m && m.role === 'user' && !(m.source && typeof m.source === 'object' && m.source.form === 'notice')) {
      count += 1;
    }
  }
  return Math.max(1, count);
}

export function createDeliverer(ctx, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const stats = { inject: 0, followup: 0, failed: 0, idleTimeouts: 0 };
  /** sessionId → calls waiting for its idle. */
  const waiting = new Map();
  /** sessionId → { turnIndex, turnChars, sentIds } shared across handoff & manual reinject. */
  const turnNotices = new Map();
  function getTurnState(sessionId) {
    let st = turnNotices.get(sessionId);
    if (!st) {
      st = { turnIndex: 0, turnChars: 0, sentIds: new Set() };
      turnNotices.set(sessionId, st);
      while (turnNotices.size > 500) turnNotices.delete(turnNotices.keys().next().value);
    }
    return st;
  }
  function reserveTurnNotice(sessionId, notice, { key = '', allowRepeat = false, maxChars = TURN_NOTICE_MAX_CHARS } = {}) {
    if (!sessionId || !notice) return { ok: false, reason: 'invalid' };
    const st = getTurnState(sessionId);
    if (key && !allowRepeat && st.sentIds.has(key)) {
      return { ok: false, reason: 'already-sent' };
    }
    const remaining = Math.max(0, maxChars - st.turnChars);
    if (remaining < 24) {
      return { ok: false, reason: 'turn-budget-exceeded' };
    }
    const bounded = clampNoticeChars(notice, remaining);
    const used = noticeTextChars(bounded);
    if (used === 0) return { ok: false, reason: 'empty-notice' };
    const hadKey = Boolean(key && st.sentIds.has(key));
    st.turnChars += used;
    if (key) st.sentIds.add(key);
    let finalized = false;
    return {
      ok: true,
      notice: bounded,
      remaining: Math.max(0, maxChars - st.turnChars),
      commit() {
        finalized = true;
      },
      release() {
        if (finalized) return;
        finalized = true;
        st.turnChars = Math.max(0, st.turnChars - used);
        if (key && !hadKey) st.sentIds.delete(key);
      },
    };
  }
  function notePreStep(sessionId, activeMessages = []) {
    if (!sessionId) return TURN_NOTICE_MAX_CHARS;
    const st = getTurnState(sessionId);
    const turnIndex = userTurnCountOf(activeMessages);
    if (st.turnIndex !== turnIndex) {
      st.turnIndex = turnIndex;
      st.turnChars = 0;
    }
    let lastRealUserIdx = -1;
    for (let i = activeMessages.length - 1; i >= 0; i -= 1) {
      const m = activeMessages[i];
      if (m && m.role === 'user' && !(m.source && typeof m.source === 'object' && m.source.form === 'notice')) {
        lastRealUserIdx = i;
        break;
      }
    }
    let inTurnMsgChars = 0;
    for (let i = 0; i < activeMessages.length; i += 1) {
      const m = activeMessages[i];
      if (m?.source?.kind === 'dsh-slate' && m?.source?.form === 'notice') {
        const key = m.source.injectionId || m.source.handoffId || m.id || '';
        if (key) st.sentIds.add(key);
        if (i > lastRealUserIdx) {
          inTurnMsgChars += noticeTextChars(m);
        }
      }
    }
    if (inTurnMsgChars > st.turnChars) {
      st.turnChars = inTurnMsgChars;
    }
    return Math.max(0, TURN_NOTICE_MAX_CHARS - st.turnChars);
  }
  function markNoticeSent(sessionId, key, notice = null) {
    if (!sessionId) return;
    const st = getTurnState(sessionId);
    if (key) st.sentIds.add(key);
    if (notice) st.turnChars += noticeTextChars(notice);
  }
  const agents = () => {
    try {
      return ctx.get?.('agents') || null;
    } catch {
      return null;
    }
  };
  function agentOf(sessionId) {
    try {
      const a = agents()?.get?.(sessionId);
      return a && typeof a === 'object' ? a : null;
    } catch {
      return null;
    }
  }
  function attempt(sessionId, method, notice) {
    const a = agentOf(sessionId);
    if (!a || typeof a[method] !== 'function') return false;
    try {
      a[method](notice);
      stats[method] += 1;
      return true;
    } catch {
      stats.failed += 1;
      return false;
    }
  }
  const isIdle = (a) => a && (a.status === undefined || a.status === 'idle');
  function finish(item, ok, info) {
    if (item.settled) return;
    item.settled = true;
    if (item.timer) clearTimer(item.timer);
    item.timer = null;
    try {
      item.done?.(ok, info);
    } catch {
      // the engine's bookkeeping never breaks delivery
    }
  }
  function unwait(sessionId, item) {
    const list = waiting.get(sessionId);
    if (!list) return;
    const i = list.indexOf(item);
    if (i >= 0) list.splice(i, 1);
    if (!list.length) waiting.delete(sessionId);
  }
  function wait(sessionId, item) {
    let list = waiting.get(sessionId);
    if (!list) waiting.set(sessionId, (list = []));
    list.push(item);
  }
  /** `followup` on the next macrotask, if the session is still idle; else it waits again. */
  function followupSoon(sessionId, item) {
    const t = setTimer(() => {
      if (item.settled) return;
      const a = agentOf(sessionId);
      if (!a) return finish(item, false, { reason: 'gone', method: 'followup' });
      if (!isIdle(a)) return wait(sessionId, item);
      finish(item, attempt(sessionId, 'followup', item.notice), { reason: 'idle', method: 'followup' });
    }, 0);
    t?.unref?.();
  }
  function runIdle(sessionId, item) {
    if (item.method === 'followup') followupSoon(sessionId, item);
    else finish(item, attempt(sessionId, item.method, item.notice), { reason: 'idle', method: item.method });
  }
  /** The fallback: no idle came in time. A running session takes the reminder as a queued step. */
  function onTimeout(sessionId, item) {
    if (item.settled) return;
    item.timer = null;
    unwait(sessionId, item);
    stats.idleTimeouts += 1;
    const a = agentOf(sessionId);
    if (!a) return finish(item, false, { reason: 'idle-timeout', method: item.method });
    // A followup while the session runs does not wake it and waits for the user's next
    // message (live run): the running session gets it with its next step instead.
    const method = item.method === 'followup' && !isIdle(a) ? 'inject' : item.method;
    finish(item, attempt(sessionId, method, item.notice), { reason: 'idle-timeout', method });
  }

  /**
   * Run an inbox call now, or — `whenIdle` — once the session reports `idle`.
   * `done(ok, { reason, method })` reports the outcome: reason `now` / `idle` /
   * `idle-timeout` / `gone`; method is what was finally called.
   */
  function call(sessionId, method, notice, { whenIdle = false, done } = {}) {
    if (!whenIdle) {
      const ok = attempt(sessionId, method, notice);
      try {
        done?.(ok, { reason: 'now', method });
      } catch {
        // ignore
      }
      return ok;
    }
    const a = agentOf(sessionId);
    if (!a) {
      done?.(false, { reason: 'gone', method });
      return false;
    }
    const item = { method, notice, done, timer: null, settled: false };
    // Already idle (or a host without a status): still not on the spot, another
    // session/event may be dispatching — the next macrotask, after checking again.
    if (isIdle(a)) {
      const t = setTimer(() => {
        if (item.settled) return;
        const again = agentOf(sessionId);
        if (!again) return finish(item, false, { reason: 'gone', method });
        if (!isIdle(again)) return wait(sessionId, item);
        finish(item, attempt(sessionId, method, notice), { reason: 'idle', method });
      }, 0);
      t?.unref?.();
    } else {
      wait(sessionId, item);
    }
    item.timer = setTimer(() => onTimeout(sessionId, item), IDLE_WAIT_MS);
    item.timer?.unref?.();
    return true;
  }

  /** `agent/status` for any agent (global): only the waiting session's own idle counts. */
  function onStatus(agent, status) {
    if (status !== 'idle') return;
    const sid = sessionIdOf(agent);
    const list = sid ? waiting.get(sid) : null;
    if (!list) return;
    // A sub-agent carries its own session id; `agents.get(sid)` must be this very agent.
    const own = agentOf(sid);
    if (own && own !== agent) return;
    waiting.delete(sid);
    for (const item of list) if (!item.settled) runIdle(sid, item);
  }

  /** The agent or its session is gone: its waiting calls end unsent. */
  function onGone(sessionId) {
    const list = waiting.get(sessionId);
    if (!list) return;
    waiting.delete(sessionId);
    for (const item of list) finish(item, false, { reason: 'gone', method: item.method });
  }

  function dispose() {
    for (const sid of [...waiting.keys()]) onGone(sid);
  }

  return {
    stats,
    agentOf,
    onStatus,
    onGone,
    dispose,
    reserveTurnNotice,
    notePreStep,
    markNoticeSent,
    /** Calls waiting for an idle (tests). */
    waitingCount: () => [...waiting.values()].reduce((n, list) => n + list.length, 0),
    /** Queue for the session's next step; never wakes an idle session (P22). */
    queue: (sessionId, notice, opts) => call(sessionId, 'inject', notice, opts),
    /** Wake an idle session with the reminder (active level only, budgeted by the engine). */
    wake: (sessionId, notice, opts) => call(sessionId, 'followup', notice, opts),
    get countTokens() {
      let count = null;
      try {
        const svc = strataBudget(ctx);
        if (svc && typeof svc.countTokens === 'function') count = (t) => svc.countTokens(t);
      } catch {
        count = null;
      }
      return tokenCounter(count);
    },
  };
}

/**
 * Register the reminder hooks on a context that has `connection`, plus the `agent/status`,
 * `agent/disposed` and `session/disposed` listeners the deliverer waits on.
 * @param {object} ctx
 * @param {ReturnType<import('./engine.js').createReminderEngine>} engine
 * @param {ReturnType<typeof createDeliverer>} [deliverer]
 * @param {{ handoffPlanner?: (sid: string, session: object | null, messages: object[]) => object | null }} [opts]
 * @returns {() => void} dispose
 */
export function mountReminderHooks(ctx, engine, deliverer, opts = {}) {
  const offs = [];
  const on = (name, fn, prepend) => {
    try {
      const off = prepend === undefined ? ctx.on(name, fn) : ctx.on(name, fn, prepend);
      if (typeof off === 'function') offs.push(off);
    } catch {
      // the hook is optional; reminders degrade for this timing only
    }
  };

  on('agent/pre-step', async (payload, next) => {
    const decision = await next();
    try {
      if (decision?.kind !== 'enter' || !Array.isArray(decision.messages)) return decision;
      const agent = payload?.agent;
      const sid = sessionIdOf(agent);
      if (!sid) return decision;
      const plan = engine.planStep(sid, agent?.session || null, decision.messages);
      for (const notice of plan.reinject) {
        try {
          agent.inject(notice);
        } catch {
          // the next step simply goes without it
        }
      }
      let outMessages = plan.messages;
      const activeList = outMessages || decision.messages;
      let lastStepBoundary = -1;
      for (let i = activeList.length - 1; i >= 0; i -= 1) {
        const m = activeList[i];
        const isNotice = m?.source && typeof m.source === 'object' && m.source.form === 'notice';
        if (m && !isNotice && (m.role === 'assistant' || m.role === 'user')) {
          lastStepBoundary = i;
          break;
        }
      }
      const currentStepNotices = activeList.slice(lastStepBoundary + 1);
      const hasOtherNotice = currentStepNotices.some((m) => {
        const src = m?.source;
        return src && typeof src === 'object' && src.form === 'notice' && src.kind !== 'dsh-slate';
      });
      const hasSlateNotice = currentStepNotices.some((m) => m?.source?.kind === 'dsh-slate' && m?.source?.form === 'notice');
      const remainingChars = deliverer?.notePreStep ? deliverer.notePreStep(sid, activeList) : TURN_NOTICE_MAX_CHARS;
      if (typeof opts?.handoffPlanner === 'function') {
        if (typeof opts?.ensureReady === 'function' && (typeof opts?.isReady !== 'function' || !opts.isReady())) {
          try {
            await opts.ensureReady();
          } catch {
            // Best-effort preload wait; planner decides readiness next.
          }
        }
        const handoffNotice = opts.handoffPlanner(sid, agent?.session || null, activeList, {
          maxChars: remainingChars,
          hasOtherNotice,
          hasSlateNotice,
        });
        if (handoffNotice) {
          deliverer?.markNoticeSent?.(sid, handoffNotice.source?.handoffId || handoffNotice.id || '', handoffNotice);
          outMessages = [...activeList, handoffNotice];
        } else if (typeof opts?.externalEditPlanner === 'function') {
          const extNotice = opts.externalEditPlanner(sid, agent?.session || null, activeList, {
            maxChars: remainingChars,
            hasOtherNotice,
            hasSlateNotice,
          });
          if (extNotice) {
            deliverer?.markNoticeSent?.(sid, extNotice.id || '', extNotice);
            outMessages = [...activeList, extNotice];
          }
        }
      } else if (typeof opts?.externalEditPlanner === 'function') {
        const extNotice = opts.externalEditPlanner(sid, agent?.session || null, activeList, {
          maxChars: remainingChars,
          hasOtherNotice,
          hasSlateNotice,
        });
        if (extNotice) {
          deliverer?.markNoticeSent?.(sid, extNotice.id || '', extNotice);
          outMessages = [...activeList, extNotice];
        }
      }
      return outMessages ? { ...decision, messages: outMessages } : decision;
    } catch {
      return decision;
    }
  }, true);

  on('tools/post-execute', async (exec, result, next) => {
    const out = await next();
    try {
      const sid = sessionIdOf(exec?.agent);
      if (!sid) return out;
      engine.onToolExecuted(sid, exec, out && typeof out === 'object' && 'value' in out ? out : result);
      return out;
    } catch {
      return out;
    }
  });

  on('agent/turn-stopping', (payload) => {
    try {
      const agent = payload?.agent;
      const sid = sessionIdOf(agent);
      if (!sid || typeof agent?.inject !== 'function') return;
      const notice = engine.onTurnStopping(sid);
      if (notice) agent.inject(notice);
    } catch {
      // never block the turn from ending
    }
  });

  on('agent/created', (payload) => {
    try {
      const agent = payload?.agent && typeof payload.agent === 'object' ? payload.agent : payload;
      const sid = sessionIdOf(agent);
      if (!sid || typeof agent?.inject !== 'function') return;
      for (const notice of engine.onAgentCreated(sid)) agent.inject(notice);
    } catch {
      // the reminder stays on the board
    }
  });

  if (deliverer) {
    on('agent/status', (payload) => {
      try {
        deliverer.onStatus(payload?.agent, payload?.status);
      } catch {
        // a missed idle falls back to the timeout
      }
    }, { global: true });
    on('agent/disposed', (payload) => {
      try {
        const sid = sessionIdOf(payload?.agent);
        if (sid) deliverer.onGone(sid);
      } catch {
        // ignore
      }
    }, { global: true });
    on('session/disposed', (session) => {
      try {
        if (typeof session?.id === 'string') deliverer.onGone(session.id);
      } catch {
        // ignore
      }
    }, { global: true });
  }

  return () => {
    try {
      deliverer?.dispose();
    } catch {
      // ignore
    }
    for (const off of offs.splice(0)) {
      try {
        off();
      } catch {
        // ignore
      }
    }
  };
}
