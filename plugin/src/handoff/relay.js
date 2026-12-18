/**
 * 0.3.2 ① 带着进度开新对话: relay packs staged for a brand-new session.
 *
 * A pack is built when the user asks for a clean new chat from a full one. It carries the
 * progress (the newest Strata fold summary when Strata is present, else Slate's own two-line
 * progress recap), project memory and open todos. The first-turn handoff of the new session
 * uses the pack instead of guessing; the overlay of the new session shows what was carried.
 * In memory only: a pack that was never used is dropped after RELAY_PACK_TTL_MS.
 */

export const RELAY_PACK_TTL_MS = 6 * 3600 * 1000;
export const RELAY_PACK_CAP = 50;
import { plainClip } from '../plain-text.js';

export const RELAY_MEMORY_MAX = 5;
export const RELAY_TODO_MAX = 5;

function cleanLine(text, max) {
  return plainClip(text, max);
}

/**
 * @param {{
 *   fromSessionId: string, fromTitle: string, projectId: string, at: number,
 *   strataOn: boolean,
 *   fold?: { topic?: string, summary?: string, foldId?: string } | null,
 *   recap?: { now?: string, next?: string } | null,
 *   memories?: Array<{ text: string }>, todos?: Array<{ text: string, done?: boolean }>,
 * }} input
 */
export function buildRelayPack({ fromSessionId, fromTitle, projectId, at, strataOn, fold = null, recap = null, memories = [], todos = [] }) {
  let stageKind = 'recap';
  let stageText = '';
  if (strataOn && fold && (fold.summary || fold.topic)) {
    stageKind = 'fold';
    stageText = cleanLine(fold.topic && fold.summary ? `${fold.topic}：${fold.summary}` : (fold.summary || fold.topic), 300);
  } else {
    stageText = cleanLine([recap?.now, recap?.next].filter(Boolean).join(' '), 300);
  }
  return {
    fromSessionId: String(fromSessionId || ''),
    fromTitle: cleanLine(fromTitle, 60),
    projectId: String(projectId || ''),
    at: Number(at) || 0,
    stageKind,
    stageText,
    memories: memories.filter((m) => m && m.text).slice(0, RELAY_MEMORY_MAX).map((m) => cleanLine(m.text, 150)),
    todos: todos.filter((td) => td && td.text && !td.done).slice(-RELAY_TODO_MAX).map((td) => cleanLine(td.text, 120)),
    delivered: false,
    deliveredAt: 0,
  };
}

/** @param {{ now?: () => number, ttlMs?: number, cap?: number }} [opts] */
export function createRelayPackStore({ now = Date.now, ttlMs = RELAY_PACK_TTL_MS, cap = RELAY_PACK_CAP } = {}) {
  /** @type {Map<string, object>} */
  const packs = new Map();
  const expired = (p) => !p.delivered && now() - (p.at || 0) > ttlMs;
  return {
    put(sessionId, pack) {
      if (!sessionId || !pack) return;
      packs.delete(sessionId);
      packs.set(sessionId, { ...pack });
      while (packs.size > cap) packs.delete(packs.keys().next().value);
    },
    get(sessionId) {
      const p = sessionId ? packs.get(sessionId) : null;
      if (!p) return null;
      if (expired(p)) {
        packs.delete(sessionId);
        return null;
      }
      return p;
    },
    /** The pack still waiting for the session's first turn, or null. */
    pending(sessionId) {
      const p = this.get(sessionId);
      return p && !p.delivered ? p : null;
    },
    /** Forget a pack that could not be delivered, so the overlay stops promising it. */
    drop(sessionId) {
      if (sessionId) packs.delete(sessionId);
    },
    markDelivered(sessionId) {
      const p = packs.get(sessionId);
      if (p) Object.assign(p, { delivered: true, deliveredAt: now() });
    },
  };
}
