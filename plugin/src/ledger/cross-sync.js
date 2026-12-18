/**
 * 0.3.2 ② 同项目并行对话热汇流.
 *
 * When another chat in the same project lands a new agreement, a change of mind, a new todo, a
 * finished todo (auto ledger) or a new Strata fold summary, the current chat's next turn carries
 * it silently as one Slate notice. Each item reaches each chat once. Only what happened after
 * the chat was first seen counts: older progress is the first-turn handoff's job.
 * Zero LLM calls; in memory only.
 */
import { createHash } from 'node:crypto';
import { UNASSIGNED_ID } from '../identity.js';
import { NOTICE_FORM, NOTICE_SOURCE_KIND } from '../notice.js';
import { sanitizeExportText } from '../slate-context.js';

export const CROSS_SYNC_MAX_LINES = 4;
export const CROSS_SYNC_SESSION_CAP = 500;
export const CROSS_SYNC_STRIP_MS = 30 * 60 * 1000;
/** How far back a chat first seen this run looks for news from other chats. */
export const CROSS_SYNC_LOOKBACK_MS = 2 * 60 * 60 * 1000;

const SYNC_KINDS = new Set(['add_memory', 'replace_memory', 'add_todo', 'done_todo']);

function lastNonNotice(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (!m) continue;
    if (m.source && typeof m.source === 'object' && m.source.form === 'notice') continue;
    if (m.role === 'user' || m.role === 'assistant') return m;
  }
  return null;
}

function realUserTurns(messages) {
  return messages.filter((m) => m && m.role === 'user' && !(m.source && typeof m.source === 'object' && m.source.form === 'notice')).length;
}

/**
 * Which user turn this is. The host hands pre-step only the step's new messages, so the full
 * history (session.deriveMessages) and the index's turn counter are checked too.
 */
function userTurnOf(session, list, rec) {
  let n = realUserTurns(list);
  try {
    const all = typeof session?.deriveMessages === 'function'
      ? session.deriveMessages()
      : (Array.isArray(session?.messages) ? session.messages : null);
    if (Array.isArray(all)) {
      n = Math.max(n, realUserTurns(all));
      // An earlier reply means this is not the first turn, whatever the counters say.
      const lastUser = all.map((m) => m && m.role === 'user' && !(m.source && m.source.form === 'notice')).lastIndexOf(true);
      if (all.some((m, i) => m && m.role === 'assistant' && i < lastUser)) n = Math.max(n, 2);
    }
  } catch {
    // Counters below still apply.
  }
  return Math.max(n, Number(rec?.turn) || 0);
}

function textOf(m) {
  const c = m?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.filter((p) => p && p.type === 'text' && typeof p.text === 'string').map((p) => p.text).join('\n');
  return '';
}

function scrub(text, names) {
  let out = String(text ?? '');
  for (const n of names) {
    if (n && n.length >= 2) out = out.split(n).join('…');
  }
  return out;
}

/** Items another chat produced: auto-ledger activity and Strata folds, newest last. */
export function collectCrossSyncItems(snap, targetSessionId) {
  const items = [];
  const acts = Array.isArray(snap?.meta?.ledgerActivity) ? snap.meta.ledgerActivity : [];
  for (const a of acts) {
    if (!a || a.undone || !SYNC_KINDS.has(a.kind) || !a.sessionId || a.sessionId === targetSessionId || !a.text) continue;
    items.push({ key: `act:${a.id}`, kind: a.kind, text: a.text, oldText: a.oldText || '', at: Number(a.at) || 0, fromSessionId: a.sessionId });
  }
  const folds = Array.isArray(snap?.folds) ? snap.folds : [];
  for (const f of folds) {
    if (!f || !f.sessionId || f.sessionId === targetSessionId || !(f.summary || f.topic)) continue;
    const at = typeof f.at === 'number' ? f.at : (Date.parse(f.createdAt || '') || 0);
    items.push({ key: `fold:${f.sessionId}:${f.foldId}`, kind: 'fold', text: f.topic && f.summary ? `${f.topic}：${f.summary}` : (f.summary || f.topic), at, fromSessionId: f.sessionId });
  }
  items.sort((a, b) => a.at - b.at);
  return items;
}

function lineFor(item, zh) {
  const L = zh
    ? { add_memory: '新约定', replace_memory: '改为', add_todo: '新待办', done_todo: '已完成', fold: '进展', was: '原' }
    : { add_memory: 'New agreement', replace_memory: 'Changed to', add_todo: 'New todo', done_todo: 'Done', fold: 'Progress', was: 'was' };
  const text = sanitizeExportText(item.text, 160);
  if (item.kind === 'replace_memory' && item.oldText) {
    return `- ${L.replace_memory}${zh ? '：' : ': '}${text}${zh ? `（${L.was}：${sanitizeExportText(item.oldText, 60)}）` : ` (${L.was}: ${sanitizeExportText(item.oldText, 60)})`}`;
  }
  return `- ${L[item.kind]}${zh ? '：' : ': '}${text}`;
}

/**
 * @param {{ managedStore: object, identity?: object, index: object, now?: () => number, onSynced?: (info: object) => void }} deps
 */
export function createCrossSyncPlanner(deps) {
  const { managedStore, identity, index } = deps || {};
  const now = typeof deps?.now === 'function' ? deps.now : Date.now;
  const onSynced = typeof deps?.onSynced === 'function' ? deps.onSynced : null;
  /** @type {Map<string, { since: number, sent: Set<string> }>} */
  const bySession = new Map();
  const startedAt = now();

  function stateOf(sid, firstTurn = false) {
    let st = bySession.get(sid);
    if (!st) {
      // A chat seen on its first turn starts from now: older news is not new to it. A chat first
      // seen later (after a restart) still gets the recent news: since this run started, within
      // the look-back.
      st = { since: firstTurn ? now() : Math.max(startedAt, now() - CROSS_SYNC_LOOKBACK_MS), sent: new Set() };
      bySession.set(sid, st);
      while (bySession.size > CROSS_SYNC_SESSION_CAP) bySession.delete(bySession.keys().next().value);
    }
    return st;
  }

  function planCrossSync(sid, session, messages, stepOpts = {}) {
    if (!sid) return null;
    const list = Array.isArray(messages) ? messages : [];
    const rec = index ? index.get(sid) : null;
    const turn = userTurnOf(session, list, rec);
    const st = stateOf(sid, turn <= 1);
    if (stepOpts?.hasOtherNotice || stepOpts?.hasSlateNotice) return null;
    const maxChars = Number.isFinite(stepOpts?.maxChars) ? Math.min(800, stepOpts.maxChars) : 800;
    if (maxChars < 80) return null;
    // Only at the start of a user turn, and never on turn 1 (the first-turn handoff owns it).
    const last = lastNonNotice(list);
    if (!last || last.role !== 'user') return null;
    if (turn < 2) return null;

    let projectId = rec?.projectId && rec.projectId !== UNASSIGNED_ID ? rec.projectId : '';
    const cwd = rec?.cwd || session?.cwd || '';
    if (!projectId && identity?.peekIdentity) {
      const peeked = identity.peekIdentity({ session, sessionId: sid, cwd });
      if (peeked?.projectId && peeked.projectId !== UNASSIGNED_ID) projectId = peeked.projectId;
    }
    // Folds alone do not make a project "managed"; any project Slate knows can sync.
    if (!projectId || managedStore?.hasLoadFailure?.(projectId)) return null;
    const snap = managedStore.getSnapshot?.(projectId) || null;
    if (!snap) return null;

    const fresh = collectCrossSyncItems(snap, sid).filter((it) => it.at > st.since && !st.sent.has(it.key));
    if (fresh.length === 0) return null;
    // One source chat per turn: the one with the newest item. The rest wait for the next turn.
    const fromSessionId = fresh[fresh.length - 1].fromSessionId;
    const picked = fresh.filter((it) => it.fromSessionId === fromSessionId).slice(-CROSS_SYNC_MAX_LINES);

    const fromRec = index ? index.get(fromSessionId) : null;
    const privateNames = [snap?.meta?.name].filter(Boolean);
    const zh = /[一-鿿]/.test(textOf(last)) || picked.some((it) => /[一-鿿]/.test(it.text));
    const fromTitle = scrub(sanitizeExportText(fromRec?.eventTitle || fromRec?.listTitle || fromRec?.firstUserText || '', 40), privateNames)
      || (zh ? '另一个对话' : 'another chat');
    const header = zh
      ? `同项目另一个对话「${fromTitle}」的最新进展（供参考，不需要回复）：`
      : `Latest from another chat in this project, "${fromTitle}" (for reference, no reply needed):`;
    const lines = [header];
    let used = 0;
    for (const it of picked) {
      const line = scrub(lineFor(it, zh), privateNames);
      if (Array.from(`${lines.join('\n')}\n${line}`).length > maxChars) break;
      lines.push(line);
      used += 1;
    }
    if (used === 0) return null;
    for (const it of picked.slice(0, used)) st.sent.add(it.key);
    const text = lines.join('\n');
    const at = now();
    const id = `xsync_${createHash('sha256').update(`${sid}:${picked.map((p) => p.key).join('|')}`).digest('hex').slice(0, 12)}`;
    const summary = zh ? `已静默附带「${fromTitle}」的最新进展（${used} 行）` : `Quietly included the latest from "${fromTitle}" (${used} lines)`;
    if (onSynced) {
      try {
        onSynced({ projectId, sessionId: sid, fromSessionId, fromTitle, count: used, at, id, text, summary });
      } catch {
        // Never break pre-step delivery.
      }
    }
    return {
      role: 'user',
      id,
      content: [{ type: 'text', text }],
      source: {
        kind: NOTICE_SOURCE_KIND,
        form: NOTICE_FORM,
        purpose: 'cross-sync',
        fromSessionId,
        summary,
      },
    };
  }
  /** The first-turn handoff just carried the project's state into `sid`: news starts after it. */
  planCrossSync.noteHandoff = (sid) => {
    if (sid) stateOf(sid).since = now();
  };
  return planCrossSync;
}

/** Latest sync per receiving chat, for the overlay's light strip. */
export function createCrossSyncLog({ now = Date.now, cap = CROSS_SYNC_SESSION_CAP } = {}) {
  const latest = new Map();
  return {
    record(info) {
      if (!info?.sessionId) return;
      latest.delete(info.sessionId);
      latest.set(info.sessionId, { fromSessionId: info.fromSessionId, fromTitle: info.fromTitle, count: info.count, at: info.at, projectId: info.projectId });
      while (latest.size > cap) latest.delete(latest.keys().next().value);
    },
    recent(sessionId) {
      const v = sessionId ? latest.get(sessionId) : null;
      return v && now() - (v.at || 0) <= CROSS_SYNC_STRIP_MS ? v : null;
    },
  };
}
