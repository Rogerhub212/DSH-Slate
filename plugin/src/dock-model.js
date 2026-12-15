/**
 * Composer Dock model (SPEC §4.8): pure functions, no React, no DOM.
 *
 * Shared by the Client bundle (scripts/build.mjs concatenates this file with its
 * ESM syntax stripped) and by `test/dock.test.mjs`. Every function that produces
 * copy takes the translator `t` from `src/i18n/index.js` as an argument.
 *
 * Dwell semantics are copied from DSH-Strata `client.js` (`startDwell`,
 * `pauseDwell`, `resumeDwell`, `pushRecent`, `RECENT_MAX = 5`).
 */

/** How long a new notice stays on the dock (and the ice-blue success colour). */
export const DOCK_SHOW_MS = 8000;
/** An event first seen later than this after it happened is shown silently (§2.7.3 rule 5). */
export const DOCK_FRESH_MS = 15000;
/** Notices kept for the hover card, window-wide, in Client memory only. */
export const DOCK_RECENT_MAX = 5;
/** Consecutive failed snapshot fetches before the dock says the status is unavailable. */
export const DOCK_UNAVAILABLE_AFTER = 2;
/** Titles inside full sentences are cut to this many characters. */
export const DOCK_TITLE_MAX = 16;
/** Rows in the hover card's "needs you" block. */
export const DOCK_ATTENTION_ROWS = 5;
/** Short-line limits (§4.8): CJK count and mixed width ≤ 12 for zh, ≤ 16 characters for en. */
export const DOCK_SHORT_MAX_ZH = 12;
export const DOCK_SHORT_MAX_EN = 16;

export const DOCK_ATTENTION_STATES = Object.freeze(['error', 'approval', 'question', 'failing', 'interrupted']);
/**
 * M10 (§4.8.1): a session with the escalation mark (`escalated: true`, set by the
 * reminder engine) and no attention state of its own counts as "unanswered".
 * A session with both counts by its state only.
 */
export const DOCK_ALERT_KINDS = Object.freeze([...DOCK_ATTENTION_STATES, 'unanswered']);
/** Red kinds (§4.8.2): the glyph stays red while any of these is present. */
export const DOCK_RED_KINDS = Object.freeze(['error', 'failing']);
/** "Waiting for you" kinds (§4.8.3): no colour change, a raise and a hollow node. */
export const DOCK_WAITING_KINDS = Object.freeze(['approval', 'question', 'interrupted', 'unanswered']);
/** Short-line priority (§4.8.1 table): "unanswered" after interrupted, before running. */
export const DOCK_SHORT_ORDER = Object.freeze([...DOCK_ATTENTION_STATES, 'unanswered', 'running']);
/** State priority (§2.7.1, plus "unanswered" from §4.8.1); lower is more important. */
export const DOCK_RANK = Object.freeze({ error: 1, approval: 2, question: 3, failing: 4, interrupted: 5, unanswered: 6, running: 7, done: 8, idle: 9 });

const PREFIX_RE = /^Slate\s·\s/;
const CJK_RE = /[　-鿿＀-￯]/;

/** Strata's `cjk()` counter: characters in [　-鿿＀-￯]. */
export function dockCjkCount(text) {
  return [...String(text ?? '')].filter((ch) => CJK_RE.test(ch)).length;
}

/** Mixed width: a CJK character counts 1, anything else 0.5. */
export function dockTextWidth(text) {
  return [...String(text ?? '')].reduce((sum, ch) => sum + (CJK_RE.test(ch) ? 1 : 0.5), 0);
}

/** True when a short line obeys §4.8 for its locale (and never names the product). */
export function dockShortFits(text, locale) {
  const value = String(text ?? '');
  if (/slate/i.test(value)) return false;
  if (locale === 'en') return [...value].length <= DOCK_SHORT_MAX_EN;
  return dockCjkCount(value) <= DOCK_SHORT_MAX_ZH && dockTextWidth(value) <= DOCK_SHORT_MAX_ZH;
}

/** Cut a session title to DOCK_TITLE_MAX characters (code points), adding an ellipsis. */
export function dockTruncateTitle(title, max = DOCK_TITLE_MAX) {
  const chars = [...String(title ?? '').replace(/\s+/g, ' ').trim()];
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, max).join('').trimEnd()}…`;
}

/** `HH:mm` in local time. */
export function dockClock(at) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function toTime(value) {
  const n = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(n) ? n : 0;
}

/** When a session entered its current state (done uses `doneAt`). */
export function dockStateTime(session) {
  if (session?.state === 'done' && session.doneAt) return toTime(session.doneAt);
  return toTime(session?.stateAt ?? session?.lastActivityAt);
}

/**
 * Sessions the dock counts: every session except the one the dock sits in
 * (§2.7.3 rule 6). Ids are counted once.
 */
export function dockOthers(snapshot, currentSessionId) {
  const list = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
  const seen = new Set();
  const out = [];
  for (const session of list) {
    if (!session || typeof session.id !== 'string' || seen.has(session.id)) continue;
    seen.add(session.id);
    if (currentSessionId && session.id === currentSessionId) continue;
    out.push(session);
  }
  return out;
}

/**
 * What the dock calls a session: its state when that needs you, `unanswered` when
 * only the escalation mark does (§4.8.1), otherwise its state.
 */
export function dockKind(session) {
  const state = session?.state;
  if (dockOwnedFailing(session)) return DOCK_OWNED_FAILING;
  if (DOCK_ATTENTION_STATES.includes(state)) return state;
  if (session?.escalated === true) return 'unanswered';
  return state;
}

/**
 * 0.2.2 (user 2026-12-05): a `failing` the reminder engine still handles (`failingOwned`,
 * not escalated) does not need you yet: no red, no count, no dwell. Once it escalates it is
 * a red `failing` again.
 */
export const DOCK_OWNED_FAILING = 'owned-failing';
export function dockOwnedFailing(session) {
  return session?.state === 'failing' && session.failingOwned === true && session.escalated !== true;
}

export function dockCounts(sessions) {
  const counts = { error: 0, approval: 0, question: 0, failing: 0, interrupted: 0, unanswered: 0, running: 0, done: 0, idle: 0 };
  for (const session of sessions || []) {
    if (dockOwnedFailing(session)) continue;
    if (Object.prototype.hasOwnProperty.call(counts, session?.state)) counts[session.state] += 1;
    // The mark adds a count only where the state does not already need you (no double count).
    if (dockKind(session) === 'unanswered') counts.unanswered += 1;
  }
  return counts;
}

/** Sessions that need you: attention states plus "unanswered". */
export function dockAttentionTotal(counts) {
  return DOCK_ALERT_KINDS.reduce((sum, kind) => sum + (counts?.[kind] || 0), 0);
}

export function dockM1AttentionCount(snapshot) {
  const m1 = snapshot?.m1Attention;
  if (!m1 || typeof m1 !== 'object') return 0;
  const n = Number(m1.total);
  if (Number.isFinite(n) && n > 0) return n;
  return (Number(m1.pendingEdits) || 0) + (Number(m1.conflicts) || 0) + (Number(m1.unsyncedBackfills) || 0);
}

/**
 * The short line: the highest-priority category only, number first (§4.8, §4.11).
 * @returns {{ kind: string, text: string }}
 */
export function dockShort(t, { counts, m1Attention = 0, unavailable = false } = {}) {
  if (unavailable) return { kind: 'unavailable', text: t('dock.short.unavailable') };
  for (const state of DOCK_ALERT_KINDS) {
    const n = counts?.[state] || 0;
    if (n > 0) {
      const key = state === 'error' ? (n === 1 ? 'dock.short.error.one' : 'dock.short.error.other') : `dock.short.${state}`;
      return { kind: state, text: t(key, { n }) };
    }
  }
  if (m1Attention > 0) return { kind: 'm1Pending', text: t('dock.short.m1Pending', { n: m1Attention }) };
  const running = counts?.running || 0;
  if (running > 0) return { kind: 'running', text: t('dock.short.running', { n: running }) };
  return { kind: 'ready', text: t('dock.short.ready') };
}

/** One session's full sentence (`Slate · <title> …`); `kind` defaults to the session's dock kind. */
export function dockSessionSentence(t, session, kind = dockKind(session)) {
  return t(`dock.full.${kind}`, { title: dockTruncateTitle(dockSessionTitle(t, session)) });
}

/** The Host sends `title: ''` when it knows none; show `会话 <short id>` / `Session <short id>`. */
export function dockSessionTitle(t, session) {
  const title = String(session?.title ?? '').trim();
  if (title) return title;
  return t('session.untitled', { id: String(session?.id || '').replace(/^session-/, '').slice(0, 8) });
}

/** Drop the `Slate · ` prefix (hover-card "recent" entries). */
export function dockStripPrefix(text) {
  return String(text ?? '').replace(PREFIX_RE, '');
}

/**
 * The full description of the current short line (dockDetails on, or the hover
 * card lead when nothing is on show).
 */
export function dockSummaryFull(t, { others, counts, m1Attention = 0, unavailable = false }) {
  if (unavailable) return t('dock.full.unavailable');
  const attention = dockAttentionTotal(counts);
  if (attention >= 2) return t('dock.full.multi', { n: attention });
  if (attention === 1) {
    const session = others.find((item) => DOCK_ALERT_KINDS.includes(dockKind(item)));
    if (session) return dockSessionSentence(t, session);
  }
  if (m1Attention > 0) return t('dock.full.m1Pending', { n: m1Attention });
  const running = counts?.running || 0;
  if (running > 0) return t(running === 1 ? 'dock.full.running.one' : 'dock.full.running.other', { n: running });
  return t('dock.full.ready');
}

/**
 * Compare a snapshot with what the dock saw before (§4.8 triggers).
 *
 * - A dwell fires when an attention category's count goes up (which covers a
 *   higher-priority category appearing) or a non-current session goes
 *   `running → done`. M10: "unanswered" (the escalation mark) is a category too.
 * - Counts going down or states clearing update the short line silently.
 * - The first snapshot only records where we are. An event first seen more than
 *   DOCK_FRESH_MS after it happened (reconnect / reload) is recorded silently.
 * - The ice-blue flash needs a live `running → done` that is fresh.
 * - M10 (§4.8.3): `motion` names the one event animation to play, or null.
 *
 * @returns {{ memo: object, notices: object[], trigger: object | null, flash: boolean, cleared: boolean, motion: string | null }}
 */
export function dockObserve(memo, snapshot, { t, currentSessionId = null, now = Date.now() } = {}) {
  const others = dockOthers(snapshot, currentSessionId);
  const counts = dockCounts(others);
  const states = new Map(others.map((session) => [session.id, session.state]));
  const kinds = new Map(others.map((session) => [session.id, dockKind(session)]));
  const next = { states, kinds, counts };
  if (!memo) return { memo: next, notices: [], trigger: null, flash: false, cleared: false, motion: null };

  const notices = [];
  let flash = false;
  for (const session of others) {
    const kind = kinds.get(session.id);
    const beforeKind = memo.kinds ? memo.kinds.get(session.id) : memo.states.get(session.id);
    const beforeState = memo.states.get(session.id);
    if (beforeKind === kind && beforeState === session.state) continue;
    const at = dockEventTime(session, kind, now);
    const fresh = now - at <= DOCK_FRESH_MS;
    if (!fresh) continue;
    if (DOCK_ALERT_KINDS.includes(kind)) {
      if (beforeKind === kind) continue;
      if ((counts[kind] || 0) <= (memo.counts[kind] || 0)) continue;
    } else if (session.state === 'done') {
      if (beforeState !== 'running') continue;
      if (session.live === true) flash = true;
    } else {
      continue;
    }
    const text = dockSessionSentence(t, session, kind);
    notices.push({ kind, rank: DOCK_RANK[kind], at, sessionId: session.id, text, entry: dockStripPrefix(text) });
  }
  notices.sort((a, b) => a.rank - b.rank || b.at - a.at);
  const cleared = dockCleared(memo, next, others, now);
  return { memo: next, notices, trigger: dockTrigger(t, notices), flash, cleared, motion: dockMotionEvent({ notices, flash, cleared }) };
}

/**
 * When the change behind `kind` happened. The escalation mark carries no time of
 * its own in the snapshot (§5.3); `escalatedAt` is used when the Host sends one,
 * otherwise a live change of the mark counts as fresh.
 */
function dockEventTime(session, kind, now) {
  if (kind === 'unanswered') return session.escalatedAt ? toTime(session.escalatedAt) || now : now;
  return dockStateTime(session) || now;
}

/**
 * "Cleared" (§4.8.3): some category that needs you dropped to 0, and at least one
 * of the sessions that left it did so recently (or left the list). Changes found
 * late by a reconcile pass or after a reconnect do not animate.
 */
function dockCleared(memo, next, others, now) {
  const byId = new Map(others.map((session) => [session.id, session]));
  const beforeKinds = memo.kinds || memo.states;
  for (const kind of DOCK_ALERT_KINDS) {
    if (!(memo.counts[kind] > 0) || (next.counts[kind] || 0) !== 0) continue;
    for (const [id, before] of beforeKinds) {
      if (before !== kind) continue;
      const session = byId.get(id);
      // Gone from the list (archived) while the dock was watching.
      if (!session) return true;
      // The mark was lifted while the state stayed put: a live change (no time on the mark).
      if (kind === 'unanswered' && session.state === memo.states.get(id)) return true;
      if (now - (dockStateTime(session) || now) <= DOCK_FRESH_MS) return true;
    }
  }
  return false;
}

/**
 * One dwell per observation: the top notice, or "{n} sessions need you" when
 * several sessions newly need attention at once.
 */
export function dockTrigger(t, notices) {
  if (!notices?.length) return null;
  const attention = notices.filter((notice) => DOCK_ALERT_KINDS.includes(notice.kind));
  if (attention.length >= 2) {
    const text = t('dock.full.multi', { n: attention.length });
    return {
      kind: 'multi',
      rank: attention[0].rank,
      at: Math.max(...attention.map((notice) => notice.at)),
      sessionId: null,
      members: attention.map((notice) => ({ sessionId: notice.sessionId, kind: notice.kind })),
      text,
      entry: dockStripPrefix(text),
    };
  }
  const top = notices[0];
  return { ...top, members: [{ sessionId: top.sessionId, kind: top.kind }] };
}

/** A trigger still describes the world while every member session keeps its state. */
export function dockTriggerValid(trigger, others) {
  if (!trigger) return false;
  const byId = new Map((others || []).map((session) => [session.id, session]));
  return (trigger.members || []).every((member) => {
    const session = byId.get(member.sessionId);
    if (!session || dockOwnedFailing(session)) return false;
    return session.state === member.kind || dockKind(session) === member.kind;
  });
}

/** Newest first, at most DOCK_RECENT_MAX; a replaced notice stays in the list (Strata `pushRecent`). */
export function dockPushRecent(list, trigger) {
  if (!trigger) return list || [];
  const entry = { at: trigger.at, text: `${dockClock(trigger.at)} ${trigger.entry}`, sessionId: trigger.sessionId ?? null, kind: trigger.kind };
  return [entry, ...(list || [])].slice(0, DOCK_RECENT_MAX);
}

// ---- the 8 s notice on the dock (details off). Paused while hovered or focused (Strata semantics).
export function dockStartDwell(notice, now, paused = false) {
  return paused ? { notice, until: 0, left: DOCK_SHOW_MS } : { notice, until: now + DOCK_SHOW_MS, left: null };
}
export function dockPauseDwell(dwell, now) {
  if (!dwell || dwell.left != null) return dwell;
  if (now >= dwell.until) return null;
  return { ...dwell, left: dwell.until - now };
}
export function dockResumeDwell(dwell, now) {
  if (!dwell || dwell.left == null) return dwell;
  return { ...dwell, until: now + dwell.left, left: null };
}
export function dockDwellActive(dwell, now) {
  return !!dwell && (dwell.left != null || now < dwell.until);
}

/**
 * A new trigger while a notice is on show: keep the more important of the two
 * (ties go to the new one) and start the 8 s again. With `others` (the sessions
 * the dock counts), a notice on show that no longer describes them (its session
 * moved on, e.g. error → approval) gives way, so the new notice is not lost.
 */
export function dockNextDwell(current, trigger, now, paused = false, others = null) {
  if (!trigger) return current;
  const stillTrue = !others || dockTriggerValid(current?.notice, others);
  const keep = dockDwellActive(current, now) && stillTrue && current.notice.rank < trigger.rank ? current.notice : trigger;
  return dockStartDwell(keep, now, paused);
}

/**
 * What the dock shows.
 * @param {Function} t translator
 * @param {{ snapshot: object | null, currentSessionId?: string | null, failures?: number, now?: number,
 *           dwell?: object | null, lastTrigger?: object | null, flashUntil?: number }} input
 */
export function dockView(t, { snapshot, currentSessionId = null, failures = 0, now = Date.now(), dwell = null, lastTrigger = null, flashUntil = 0 } = {}) {
  const settings = snapshot?.settings || {};
  const hidden = settings.dockEnabled === false;
  const details = settings.dockDetails === true;
  const unavailable = failures >= DOCK_UNAVAILABLE_AFTER;
  const others = dockOthers(snapshot, currentSessionId);
  const counts = dockCounts(others);
  const m1Attention = unavailable ? 0 : dockM1AttentionCount(snapshot);
  const short = dockShort(t, { counts, m1Attention, unavailable });
  const summary = dockSummaryFull(t, { others, counts, m1Attention, unavailable });
  const liveDwell = !unavailable && dockDwellActive(dwell, now) && dockTriggerValid(dwell.notice, others) ? dwell : null;
  const liveTrigger = !unavailable && dockTriggerValid(lastTrigger, others) ? lastTrigger : null;
  const full = details ? liveTrigger?.text || summary : liveDwell?.notice.text || summary;
  const label = details ? full : liveDwell ? liveDwell.notice.text : short.text;
  const attention = others
    .filter((session) => DOCK_ALERT_KINDS.includes(dockKind(session)))
    .sort((a, b) => DOCK_RANK[dockKind(a)] - DOCK_RANK[dockKind(b)] || dockStateTime(b) - dockStateTime(a));
  const look = dockAppearance({ counts, m1Attention, unavailable, success: !unavailable && now < flashUntil });
  const projects = new Map((Array.isArray(snapshot?.projects) ? snapshot.projects : []).map((project) => [project.projectId, project.kind === 'unassigned' ? t('sidebar.project.unassigned') : project.name]));
  return {
    hidden,
    details,
    state: unavailable ? 'unavailable' : short.kind,
    short: short.text,
    label,
    full,
    dwelling: !details && Boolean(liveDwell),
    success: !unavailable && now < flashUntil,
    running: !unavailable && counts.running > 0,
    m1Attention,
    tone: look.tone,
    hollow: look.hollow,
    sweep: look.sweep,
    counts,
    attentionRows: attention.slice(0, DOCK_ATTENTION_ROWS).map((session) => ({
      sessionId: session.id,
      state: dockKind(session),
      text: [t(`dock.state.${dockKind(session)}`), projects.get(session.projectId) || '', dockSessionTitle(t, session)].filter(Boolean).join(' · '),
    })),
    summaryLine: t('dock.card.summary', { running: counts.running, done: counts.done }),
  };
}

// ---------------------------------------------------------------------------
// M10: colour and motion D, "the lanes themselves move" (SPEC §4.8.2 / §4.8.3).
// Pure parts only: which event plays, the resting look, and the geometry of each
// frame. src/dock.js drives the frames with a short requestAnimationFrame loop
// that runs only while an event plays (idle: 0 frames).

/** Event durations in ms (§4.8.3). `clear` = three 420 ms lanes, 90 ms apart. */
export const DOCK_MOTION_MS = Object.freeze({ bump: 540, raise: 1500, extend: 620, retract: 520, clear: 600 });
/** Lane stagger and per-lane duration for `clear`. */
export const DOCK_CLEAR_STAGGER_MS = 90;
export const DOCK_CLEAR_LANE_MS = 420;
/** Running sweep loop (CSS only), seconds. */
export const DOCK_SWEEP_S = 3.4;

/**
 * One event per observation, by priority 报错 > 等你处理 > 完成 > 已清除 (rule 6).
 * Notices only exist for fresh, live changes, so reconcile passes, reconnects and
 * the first snapshot never animate (rule 5).
 */
export function dockMotionEvent({ notices = [], flash = false, cleared = false } = {}) {
  if (notices.some((notice) => DOCK_RED_KINDS.includes(notice.kind))) return 'bump';
  if (notices.some((notice) => DOCK_WAITING_KINDS.includes(notice.kind))) return 'raise';
  if (flash) return 'extend';
  if (cleared) return 'clear';
  return null;
}

/**
 * The resting look (§4.8.2 / §4.8.3):
 * - tone: `unavailable` (light grey, dashed lanes) > `error` (red while error /
 *   failing is present) > `success` (ice blue until flashUntil) > `fg`. Red wins
 *   over ice blue without clearing the flash, so blue comes back if red clears in time.
 * - hollow: a waiting kind is present (the node is a ring until all of them clear).
 * - sweep: running sessions and nothing red or waiting.
 */
export function dockAppearance({ counts, m1Attention = 0, unavailable = false, success = false } = {}) {
  if (unavailable) return { tone: 'unavailable', hollow: false, sweep: false };
  const red = DOCK_RED_KINDS.some((kind) => (counts?.[kind] || 0) > 0) || (Number(m1Attention) || 0) > 0;
  const waiting = DOCK_WAITING_KINDS.some((kind) => (counts?.[kind] || 0) > 0);
  return {
    tone: red ? 'error' : success ? 'success' : 'fg',
    hollow: waiting,
    sweep: !red && !waiting && (counts?.running || 0) > 0,
  };
}

/**
 * Resting geometry in viewBox units. `merged` is the ice-blue "done" shape: the
 * middle lane reaches the node (14 → 21.9) and the node is gone (r 1.6, opacity 0).
 */
export function dockRestGeometry({ merged = false } = {}) {
  return { t1w: 22, t2w: merged ? 21.9 : 14, t3w: 18, r: merged ? 1.6 : 2.4, nodeOpacity: merged ? 0 : 1, nodeDx: 0, nodeDy: 0 };
}

export const dockEase = Object.freeze({
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => {
    const c = 1.7;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  },
});

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
/** One hit: 40 % in (ease-in), 60 % back (ease-out). */
const hit = (u) => (u <= 0 || u >= 1 ? 0 : u < 0.4 ? dockEase.in(u / 0.4) : 1 - dockEase.out((u - 0.4) / 0.6));

/**
 * Geometry of one frame, `elapsed` ms into event `kind`, around the resting
 * geometry `rest`. At or past the end it is exactly `rest`.
 * @param {'bump'|'raise'|'extend'|'retract'|'clear'} kind
 * @param {{ pop?: boolean }} [opts] clear: the node pops 0.7 → 1 (the resting look changed)
 */
export function dockMotionFrame(kind, elapsed, rest, { pop = false } = {}) {
  const duration = DOCK_MOTION_MS[kind];
  if (!duration || elapsed >= duration) return { ...rest };
  const t = clamp01(elapsed / duration);
  const f = { ...rest };
  if (kind === 'bump') {
    // Two knocks to the left: -3, then -1.8 (0.6x). At the bottom of a knock (> 75 %)
    // the middle lane is pushed 14 → 12.8 and springs back.
    const o = t < 0.5 ? hit(t / 0.5) : 0.6 * hit((t - 0.5) / 0.5);
    f.nodeDx = -3 * o;
    f.t2w = rest.t2w - 1.2 * Math.max(0, (o - 0.75) / 0.25);
  } else if (kind === 'raise') {
    // Up 3.4 in 35 % (ease-out), hold 25 %, down in 40 % (ease-in-out).
    const y = t < 0.35 ? dockEase.out(t / 0.35) : t < 0.6 ? 1 : 1 - dockEase.inOut((t - 0.6) / 0.4);
    f.nodeDy = -3.4 * y;
  } else if (kind === 'extend') {
    const e = dockEase.inOut(t);
    const k = Math.max(0, (e - 0.55) / 0.45);
    f.t2w = 14 + 7.9 * e;
    f.r = 2.4 - 0.8 * k;
    f.nodeOpacity = 1 - k;
  } else if (kind === 'retract') {
    const e = dockEase.inOut(t);
    const k = Math.max(0, (t - 0.35) / 0.65);
    f.t2w = 21.9 - 7.9 * e;
    f.r = 1.6 + 0.8 * dockEase.outBack(k);
    f.nodeOpacity = Math.min(1, k * 1.5);
  } else if (kind === 'clear') {
    const lanes = ['t1w', 't2w', 't3w'];
    lanes.forEach((key, i) => {
      const u = (elapsed - i * DOCK_CLEAR_STAGGER_MS) / DOCK_CLEAR_LANE_MS;
      if (u > 0 && u < 1) f[key] = rest[key] - 2.4 * Math.sin(u * Math.PI);
    });
    if (pop) {
      const u = clamp01(elapsed / DOCK_CLEAR_LANE_MS);
      f.r = rest.r * (0.7 + 0.3 * dockEase.outBack(u));
    }
  }
  return f;
}
