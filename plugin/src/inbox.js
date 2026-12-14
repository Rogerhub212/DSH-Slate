/**
 * Inbox adapter (M11, SPEC §4.2.4, FR-29): read and answer a session's pending approval or
 * question from the Client, through `ctx.uiSession`:
 * - `0.3.0-rc.1+`: `ctx.uiSession.pendingInteractions` (`ReadonlyMap<SessionId, PendingApproval | PendingQuestion>`)
 * - `0.2.2-rc.5`: `ctx.uiSession.sessionStatus` (`ReadonlyMap<SessionId, { pendingInteraction }>`)
 * (probe Q4 / P29).
 *
 * Contract risk: these objects are public classes of the host UI packages
 * (`dsh-client-ui-approval` `PendingApproval`, `dsh-client-ui-user-questions`
 * `PendingQuestion`), not a documented plugin contract. So this adapter:
 *
 * - is pinned to host versions whose shape was verified (`INBOX_VERIFIED_HOSTS`; the Host
 *   reads its version into `capabilities.hostVersion`, src/host-version.js). Any other or
 *   unknown version → `null` here, and the board offers "Open session" only;
 * - checks the shape on every read; a mismatch → `null`;
 * - answers only through the object's own methods, and turns every failure into a rejected
 *   promise the caller shows as "did not take effect, open the session".
 *
 * There is no Host-side approval responder anywhere in Slate (gate X18).
 *
 * Shapes at 0.2.2-rc.5 / 0.3.0-rc.1:
 * - approval: `{ kind: 'approval', key, sessionId, toolName, callId?, reason?, answerable (getter),
 *   answer('allowed-once' | 'rejected') }`;
 * - question / plan-review: `{ kind, key, sessionId, questions: [{ id, question, header?, detail?,
 *   options?: [{ label, description? }], multiSelect? }], callId?, review?, dismissal: 'hide' | 'cancel',
 *   snapshot(): { channel: 'waterfall' | 'rpc' | 'none', closed }, answer({ answers: [{ id, selected, custom? }] }),
 *   dismiss() }`. A question card has no `answerable`; `snapshot().channel !== 'none'` and
 *   `!closed` stand in for it. `dismiss()` on a card keyed by a tool call (`dismissal: 'hide'`)
 *   only hides the composer panel and leaves the request standing, so "Skip" is offered only
 *   for `dismissal: 'cancel'`.
 *
 * Pure helpers (no React, no DOM); concatenated into lib/client.js and imported by tests.
 */

/** Host versions whose `pendingInteraction` shape was verified (unit fixtures + AC-33 live run). */
export const INBOX_VERIFIED_HOSTS = Object.freeze(['0.2.2-rc.5', '0.3.0-rc.1']);
export const INBOX_DECISIONS = Object.freeze(['allowed-once', 'rejected']);
/** More questions than this, or any free-text question, go to the session instead (§4.2.4). */
export const INBOX_MAX_QUESTIONS = 3;
/** No visible change this long after a click → "did not take effect" (§4.2.4). */
export const INBOX_SETTLE_MS = 3000;

export function inboxHostVerified(version) {
  return typeof version === 'string' && INBOX_VERIFIED_HOSTS.includes(version);
}

function isFn(v) {
  return typeof v === 'function';
}

function str(v, max = 2000) {
  return typeof v === 'string' ? Array.from(v).slice(0, max).join('') : '';
}

function inboxPendingSource(uiSession) {
  if (!uiSession || typeof uiSession !== 'object') return null;
  if (uiSession.pendingInteractions && isFn(uiSession.pendingInteractions.getSnapshot) && isFn(uiSession.pendingInteractions.subscribe)) {
    return { source: uiSession.pendingInteractions, direct: true };
  }
  if (uiSession.sessionStatus && isFn(uiSession.sessionStatus.getSnapshot) && isFn(uiSession.sessionStatus.subscribe)) {
    return { source: uiSession.sessionStatus, direct: false };
  }
  return null;
}

/** The status / pending-interactions snapshot map, or null when `uiSession` is missing or not shaped as expected. */
export function inboxStatusMap(uiSession) {
  try {
    const resolved = inboxPendingSource(uiSession);
    if (!resolved) return null;
    const snap = resolved.source.getSnapshot();
    return snap && isFn(snap.get) ? snap : null;
  } catch {
    return null;
  }
}

function readQuestions(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const out = [];
  for (const q of list) {
    if (!q || typeof q.id !== 'string' || !q.id || typeof q.question !== 'string') return null;
    if (q.options !== undefined && !Array.isArray(q.options)) return null;
    const options = [];
    for (const o of q.options || []) {
      if (!o || typeof o.label !== 'string' || !o.label) return null;
      options.push({ label: o.label, description: str(o.description, 200) });
    }
    out.push({ id: q.id, question: str(q.question, 300), header: str(q.header, 60), options, multiSelect: q.multiSelect === true });
  }
  return out;
}

/**
 * Read one session's pending interaction as the inbox can use it.
 * @param {object | null | undefined} uiSession  the Client's `ctx.uiSession`
 * @param {string} sessionId
 * @param {string | null | undefined} hostVersion  `snapshot.capabilities.hostVersion`
 * @returns {null | { kind: 'approval', key: string, toolName: string, reason: string, target: object }
 *   | { kind: 'question' | 'plan-review', key: string, questions: object[], inline: boolean, canSkip: boolean, target: object }}
 *   `null` = nothing answerable here: the board shows "Open session" only.
 */
export function inboxRead(uiSession, sessionId, hostVersion) {
  if (!inboxHostVerified(hostVersion) || typeof sessionId !== 'string' || !sessionId) return null;
  const resolved = inboxPendingSource(uiSession);
  if (!resolved) return null;
  let p;
  try {
    const map = resolved.source.getSnapshot();
    if (!map || !isFn(map.get)) return null;
    const entry = map.get(sessionId);
    p = resolved.direct ? entry : entry?.pendingInteraction;
  } catch {
    return null;
  }
  if (!p || typeof p !== 'object' || p.sessionId !== sessionId || typeof p.key !== 'string' || !p.key) return null;
  try {
    if (p.kind === 'approval') {
      if (typeof p.toolName !== 'string' || !isFn(p.answer) || p.answerable !== true) return null;
      if (p.reason !== undefined && typeof p.reason !== 'string') return null;
      return { kind: 'approval', key: p.key, toolName: str(p.toolName, 80), reason: str(p.reason, 2000), target: p };
    }
    if (p.kind === 'question' || p.kind === 'plan-review') {
      if (!isFn(p.answer) || !isFn(p.dismiss) || !isFn(p.snapshot) || p.review !== undefined) return null;
      const snap = p.snapshot();
      if (!snap || snap.closed === true || !['waterfall', 'rpc'].includes(snap.channel)) return null;
      const questions = readQuestions(p.questions);
      if (!questions) return null;
      // Free text (a question without options) or a long batch: answer in the session.
      const inline = questions.length <= INBOX_MAX_QUESTIONS && questions.every((q) => q.options.length > 0);
      return { kind: p.kind, key: p.key, questions, inline, canSkip: p.dismissal === 'cancel', target: p };
    }
  } catch {
    return null;
  }
  return null;
}

/** Subscribe to pending-interaction / status changes; returns an unsubscribe (a no-op when unavailable). */
export function inboxSubscribe(uiSession, listener) {
  try {
    const resolved = inboxPendingSource(uiSession);
    if (!resolved) return () => {};
    const off = resolved.source.subscribe(listener);
    return isFn(off) ? off : () => {};
  } catch {
    return () => {};
  }
}

/**
 * The answer batch from per-question selections, or null while a question has none.
 * @param {{ id: string, options: { label: string }[], multiSelect: boolean }[]} questions
 * @param {Record<string, string[]>} selections  question id → selected labels
 */
export function inboxBuildAnswers(questions, selections) {
  const answers = [];
  for (const q of questions || []) {
    const labels = new Set(q.options.map((o) => o.label));
    const picked = (Array.isArray(selections?.[q.id]) ? selections[q.id] : []).filter((l) => labels.has(l));
    const selected = q.multiSelect ? [...new Set(picked)] : picked.slice(-1);
    if (!selected.length) return null;
    answers.push({ id: q.id, selected });
  }
  return answers.length ? { answers } : null;
}

/** Answer an approval. Rejects when the decision is not supported or the request moved on. */
export async function inboxAnswerApproval(read, decision) {
  if (!read || read.kind !== 'approval' || !INBOX_DECISIONS.includes(decision)) throw new Error('not answerable');
  const p = read.target;
  if (p.answerable !== true) throw new Error('not answerable');
  await p.answer(decision);
}

/** Answer a question / plan review with a full batch (see `inboxBuildAnswers`). */
export async function inboxAnswerQuestion(read, batch) {
  if (!read || (read.kind !== 'question' && read.kind !== 'plan-review') || !read.inline) throw new Error('not answerable');
  if (!batch || !Array.isArray(batch.answers) || !batch.answers.length) throw new Error('empty answer');
  await read.target.answer(batch);
}

/** Skip (cancel) a question card the Host never named; others only hide, so they are refused. */
export async function inboxSkip(read) {
  if (!read || !read.canSkip) throw new Error('not skippable');
  await read.target.dismiss();
}
