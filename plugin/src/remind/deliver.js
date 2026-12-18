/**
 * Step hooks (SPEC §2.4.1 hook table, P21, P26).
 *
 * This is the ONLY file that registers the step hooks and calls the agent inbox (gate X2):
 * `agent/pre-step` (prepend: outermost, runs after every inner listener; it carries the
 * first-turn handoff, cross-session sync, external-edit and project-rule notices) and
 * `tools/post-execute` (bookkeeping only: the host's file path for the session facts).
 * The only inbox call is a queued `inject` (`queue`, used to send a project rule again);
 * waking an idle session and `send` with the next-turn target are never used (P22).
 *
 * Every hook is wrapped: an error inside Slate returns the inner result unchanged. Without a
 * notice to add the hooks return exactly what `next()` returned (same object, AC-01).
 */

import { noticeOwner } from '../notice.js';

function sessionIdOf(agentLike) {
  const id = agentLike?.session?.id ?? agentLike?.id;
  return typeof id === 'string' ? id : '';
}

/** Characters Slate's notices may add to one user turn. */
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

export function createDeliverer(ctx) {
  const stats = { inject: 0, failed: 0 };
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

  return {
    stats,
    agentOf,
    reserveTurnNotice,
    notePreStep,
    markNoticeSent,
    /** Queue for the session's next step; never wakes an idle session (P22). */
    queue: (sessionId, notice) => attempt(sessionId, 'inject', notice),
  };
}

/**
 * Slate's own notices already in this step's messages (after the last real assistant / user
 * message): a copy of the same notice id shows once; when another plugin's notice speaks in
 * this step, Slate's step aside to the next step (rule 9); otherwise at most one stays and
 * the rest move to the next step. Handoff notices are left alone. Returns
 * `{ messages, reinject }`: `messages` is null when the list stays as it is.
 * @param {object[]} messages the decision's messages (already including claimed inbox items)
 */
export function planSlateNotices(messages) {
  const given = Array.isArray(messages) ? messages : [];
  const seenIds = new Set();
  const list = given.filter((m) => {
    if (noticeOwner(m) !== 'slate' || typeof m.id !== 'string') return true;
    if (seenIds.has(m.id)) return false;
    seenIds.add(m.id);
    return true;
  });
  let out = list.length !== given.length ? list : null;
  let lastStepBoundary = -1;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const m = list[i];
    const isNotice = m?.source && typeof m.source === 'object' && m.source.form === 'notice';
    if (m && !isNotice && (m.role === 'assistant' || m.role === 'user')) {
      lastStepBoundary = i;
      break;
    }
  }
  const mine = [];
  let other = false;
  for (const m of list.slice(lastStepBoundary + 1)) {
    const owner = noticeOwner(m);
    if (owner === 'slate') {
      if (m?.source?.purpose !== 'handoff') mine.push(m);
    } else if (owner === 'other') {
      other = true;
    }
  }
  const reinject = other ? mine : mine.slice(1);
  if (reinject.length) {
    const drop = new Set(reinject);
    out = list.filter((m) => !drop.has(m));
  }
  return { messages: out, reinject };
}

/**
 * Register the step hooks on a context that has `connection`.
 * @param {object} ctx
 * @param {ReturnType<import('./engine.js').createSessionFacts>} facts
 * @param {ReturnType<typeof createDeliverer>} [deliverer]
 * @param {{ handoffPlanner?: (sid: string, session: object | null, messages: object[]) => object | null }} [opts]
 * @returns {() => void} dispose
 */
export function mountStepHooks(ctx, facts, deliverer, opts = {}) {
  const offs = [];
  const on = (name, fn, prepend) => {
    try {
      const off = prepend === undefined ? ctx.on(name, fn) : ctx.on(name, fn, prepend);
      if (typeof off === 'function') offs.push(off);
    } catch {
      // the hook is optional; Slate's notices degrade for this timing only
    }
  };

  on('agent/pre-step', async (payload, next) => {
    const decision = await next();
    try {
      if (decision?.kind !== 'enter' || !Array.isArray(decision.messages)) return decision;
      const agent = payload?.agent;
      const sid = sessionIdOf(agent);
      if (!sid) return decision;
      const plan = planSlateNotices(decision.messages);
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
      let slateCandidate = null;
      if (typeof opts?.handoffPlanner === 'function') {
        if (typeof opts?.ensureReady === 'function' && (typeof opts?.isReady !== 'function' || !opts.isReady())) {
          try {
            await opts.ensureReady();
          } catch {
            // Best-effort preload wait; planner decides readiness next.
          }
        }
        slateCandidate = opts.handoffPlanner(sid, agent?.session || null, activeList, {
          maxChars: remainingChars,
          hasOtherNotice,
          hasSlateNotice,
        });
      }
      if (!slateCandidate && typeof opts?.crossSyncPlanner === 'function') {
        slateCandidate = opts.crossSyncPlanner(sid, agent?.session || null, activeList, {
          maxChars: remainingChars,
          hasOtherNotice,
          hasSlateNotice,
        });
      }
      if (!slateCandidate && typeof opts?.externalEditPlanner === 'function') {
        slateCandidate = opts.externalEditPlanner(sid, agent?.session || null, activeList, {
          maxChars: remainingChars,
          hasOtherNotice,
          hasSlateNotice,
        });
      }
      if (!slateCandidate && typeof opts?.ruleNoticePlanner === 'function') {
        slateCandidate = opts.ruleNoticePlanner(sid, agent?.session || null, activeList, {
          maxChars: remainingChars,
          hasOtherNotice,
          hasSlateNotice,
        });
      }
      if (slateCandidate) {
        deliverer?.markNoticeSent?.(
          sid,
          slateCandidate.source?.handoffId || slateCandidate.id || '',
          slateCandidate,
        );
        outMessages = [...activeList, slateCandidate];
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
      facts.onToolExecuted(sid, exec, out && typeof out === 'object' && 'value' in out ? out : result);
      return out;
    } catch {
      return out;
    }
  });

  return () => {
    for (const off of offs.splice(0)) {
      try {
        off();
      } catch {
        // ignore
      }
    }
  };
}
