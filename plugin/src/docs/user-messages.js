/**
 * Recent user message capture & deterministic quote verification (0.3.0 PR-M1-A).
 *
 * Captures `user/message` events with `source.kind === 'user'`, keeps up to 30
 * sanitized messages per session in RAM + an optional disk cache under
 * `v3/cache/user-messages/<session>.json` (<= 64 KiB/file, <= 2 MiB total), and
 * falls back to `coldlog` when neither RAM nor cache has the requested turn.
 *
 * Verification is 100% deterministic (whitespace-normalized substring match, zero LLM).
 */

import { createHash } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { redactBlock } from '../redact.js';
import { readJsonOrNull, removeStoragePath, writeAtomicJson } from '../store.js';

export const USER_MESSAGE_CACHE_LIMIT = 30;
export const USER_MESSAGE_MAX_CHARS = 1000;
export const USER_MESSAGE_FILE_BYTES = 64 * 1024;
export const USER_MESSAGE_TOTAL_BYTES = 2 * 1024 * 1024;
export const USER_MESSAGE_COLD_MAX_BYTES = 4 * 1024 * 1024;
const MEMORY_SESSION_LRU_LIMIT = 200;

function textFromContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n');
}

/**
 * Redact secrets, replace home with `~`, strip host temp paths, keep newlines,
 * and clamp to `maxChars` code points. Never throws.
 * @param {unknown} rawText
 * @param {number} [maxChars]
 * @returns {string}
 */
export function sanitizeUserMessageText(rawText, maxChars = USER_MESSAGE_MAX_CHARS) {
  const { content } = redactBlock(rawText, Math.max(256, maxChars * 4));
  const chars = Array.from(content.trim());
  if (chars.length <= maxChars) return chars.join('');
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join('')}…`;
}

/** Normalize whitespace for deterministic quote comparison. */
export function normalizeQuoteText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Deterministic whitespace-normalized substring verification against recorded user messages.
 * @param {Array<{ id?: string | null, seq?: number | null, at?: number | null, text: string }>} messages
 * @param {{ quote?: unknown, userMessageId?: unknown }} [opts]
 */
export function verifyUserQuote(messages, opts = {}) {
  const quote = typeof opts?.quote === 'string' ? opts.quote : '';
  const normRaw = normalizeQuoteText(quote);
  if (!normRaw) return { ok: false, reason: 'empty-quote' };
  const normSanitized = normalizeQuoteText(sanitizeUserMessageText(quote, USER_MESSAGE_MAX_CHARS));

  const list = Array.isArray(messages) ? messages : [];
  const wantedId = typeof opts?.userMessageId === 'string' && opts.userMessageId.trim()
    ? opts.userMessageId.trim()
    : null;

  const matches = (entryText) => {
    const normMsg = normalizeQuoteText(entryText);
    if (!normMsg) return false;
    if (normMsg.includes(normRaw)) return true;
    return Boolean(normSanitized) && normMsg.includes(normSanitized);
  };

  if (wantedId) {
    const candidates = list.filter((m) => m && m.id === wantedId);
    if (candidates.length === 0) return { ok: false, reason: 'message-not-found' };
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const entry = candidates[i];
      if (matches(entry.text)) {
        return {
          ok: true,
          matchedMessageId: entry.id ?? null,
          seq: entry.seq ?? null,
          at: entry.at ?? null,
        };
      }
    }
    return { ok: false, reason: 'quote-not-found' };
  }

  for (let i = list.length - 1; i >= 0; i -= 1) {
    const entry = list[i];
    if (!entry || typeof entry.text !== 'string') continue;
    if (matches(entry.text)) {
      return {
        ok: true,
        matchedMessageId: entry.id ?? null,
        seq: entry.seq ?? null,
        at: entry.at ?? null,
      };
    }
  }
  return { ok: false, reason: 'quote-not-found' };
}

function normalizeEntry(raw, fallbackAt = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const text = sanitizeUserMessageText(raw.text, USER_MESSAGE_MAX_CHARS);
  if (!text) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
  const seq = typeof raw.seq === 'number' && Number.isFinite(raw.seq) ? raw.seq : null;
  const at = typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : fallbackAt;
  return { id, seq, at, text };
}

/**
 * Extract recent real user messages (`type === 'user/message' && source.kind === 'user'`)
 * from a cold-decoded event array.
 * @param {Array<object>} events
 * @param {number} [limit]
 */
export function extractUserMessagesFromEvents(events, limit = USER_MESSAGE_CACHE_LIMIT) {
  const out = [];
  for (const event of Array.isArray(events) ? events : []) {
    if (event?.type !== 'user/message') continue;
    if (event?.data?.source?.kind !== 'user') continue;
    const rawText = textFromContent(event.data?.content);
    const text = sanitizeUserMessageText(rawText, USER_MESSAGE_MAX_CHARS);
    if (!text) continue;
    const id = typeof event.id === 'string' && event.id.trim()
      ? event.id.trim()
      : (typeof event.data?.id === 'string' && event.data.id.trim() ? event.data.id.trim() : null);
    const seq = typeof event.seq === 'number' && Number.isFinite(event.seq) ? event.seq : null;
    const at = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : 0;
    out.push({ id, seq, at, text });
  }
  return Number.isFinite(limit) && limit > 0 && out.length > limit ? out.slice(-limit) : out;
}

function safeCacheFileName(sessionId) {
  const raw = String(sessionId ?? '').trim();
  const encoded = encodeURIComponent(raw);
  if (encoded && encoded !== '.' && encoded !== '..' && encoded.length <= 120) {
    return `${encoded}.json`;
  }
  return `s_${createHash('sha256').update(raw).digest('hex').slice(0, 32)}.json`;
}

/**
 * Create a bounded per-session cache for real user messages with coldlog fallback.
 * @param {object} [options]
 */
export function createUserMessageCache(options = {}) {
  const root = options.root || null;
  const coldlog = options.coldlog || null;
  const now = options.now || Date.now;
  const maxPerSession = Math.max(1, options.maxPerSession ?? USER_MESSAGE_CACHE_LIMIT);
  const maxFileBytes = Math.max(1024, options.maxFileBytes ?? USER_MESSAGE_FILE_BYTES);
  const maxTotalBytes = Math.max(maxFileBytes, options.maxTotalBytes ?? USER_MESSAGE_TOTAL_BYTES);
  const coldMaxBytes = Math.max(4096, options.coldMaxBytes ?? USER_MESSAGE_COLD_MAX_BYTES);

  const cacheDir = root ? join(root, 'v3', 'cache', 'user-messages') : null;
  /** @type {Map<string, Array<{ id: string | null, seq: number | null, at: number, text: string }>>} */
  const sessions = new Map();
  /** @type {Map<string, Promise<void>>} */
  const writeQueues = new Map();
  let writesSincePrune = 0;
  let pruning = null;

  function touch(sessionId, list) {
    sessions.delete(sessionId);
    sessions.set(sessionId, list);
    while (sessions.size > MEMORY_SESSION_LRU_LIMIT) {
      sessions.delete(sessions.keys().next().value);
    }
  }

  function mergeEntries(existing, incoming) {
    const list = [...existing];
    for (const raw of incoming) {
      const entry = normalizeEntry(raw, now());
      if (!entry) continue;
      const dupIdx = list.findIndex((item) => (
        (entry.id && item.id === entry.id)
        || (entry.seq !== null && item.seq === entry.seq && item.text === entry.text)
        || (!entry.id && entry.seq === null && item.text === entry.text && item.at === entry.at)
      ));
      if (dupIdx >= 0) {
        list[dupIdx] = entry;
      } else {
        list.push(entry);
      }
    }
    return list.length > maxPerSession ? list.slice(-maxPerSession) : list;
  }

  function fitFilePayload(sessionId, messages) {
    const trimmed = [...messages];
    let payload = { version: 1, sessionId, updatedAt: now(), messages: trimmed };
    while (trimmed.length > 1 && Buffer.byteLength(JSON.stringify(payload), 'utf8') > maxFileBytes) {
      trimmed.shift();
      payload = { version: 1, sessionId, updatedAt: now(), messages: trimmed };
    }
    if (trimmed.length === 1 && Buffer.byteLength(JSON.stringify(payload), 'utf8') > maxFileBytes) {
      // Reserve wrapper overhead (~128 bytes) and trim single oversized entry safely.
      const room = Math.max(64, Math.floor((maxFileBytes - 256) / 4));
      trimmed[0] = { ...trimmed[0], text: sanitizeUserMessageText(trimmed[0].text, room) };
      payload = { version: 1, sessionId, updatedAt: now(), messages: trimmed };
    }
    return payload;
  }

  async function pruneTotalBytes() {
    if (!cacheDir) return;
    if (pruning) return pruning;
    pruning = (async () => {
      let names;
      try {
        names = await readdir(cacheDir);
      } catch {
        return;
      }
      const entries = [];
      let total = 0;
      for (const name of names) {
        if (!name.endsWith('.json')) continue;
        const fullPath = join(cacheDir, name);
        try {
          const st = await stat(fullPath);
          total += st.size;
          entries.push({ fullPath, size: st.size, mtimeMs: st.mtimeMs });
        } catch {
          // Ignore concurrent removals.
        }
      }
      if (total <= maxTotalBytes) return;
      entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const entry of entries) {
        if (total <= maxTotalBytes) break;
        await removeStoragePath(root, entry.fullPath).catch(() => {});
        total -= entry.size;
      }
    })().finally(() => {
      pruning = null;
    });
    return pruning;
  }

  function enqueueWrite(sessionId) {
    if (!cacheDir) return Promise.resolve();
    const prev = writeQueues.get(sessionId) || Promise.resolve();
    const next = prev.catch(() => {}).then(async () => {
      const current = sessions.get(sessionId);
      if (!current || current.length === 0) return;
      const filePath = join(cacheDir, safeCacheFileName(sessionId));
      const payload = fitFilePayload(sessionId, current);
      await writeAtomicJson(filePath, payload).catch(() => {});
      writesSincePrune += 1;
      if (writesSincePrune >= 20) {
        writesSincePrune = 0;
        await pruneTotalBytes().catch(() => {});
      }
    });
    const tracked = next.finally(() => {
      if (writeQueues.get(sessionId) === tracked) writeQueues.delete(sessionId);
    });
    writeQueues.set(sessionId, tracked);
    return tracked;
  }

  function record(sessionId, entry, opts = {}) {
    if (typeof sessionId !== 'string' || !sessionId.trim()) return [];
    const existing = sessions.get(sessionId) || [];
    const merged = mergeEntries(existing, [entry]);
    if (merged.length === existing.length && merged.every((v, i) => v === existing[i])) {
      return [...existing];
    }
    touch(sessionId, merged);
    if (opts.persist !== false) void enqueueWrite(sessionId);
    return [...merged];
  }

  function recordBatch(sessionId, entries, opts = {}) {
    if (typeof sessionId !== 'string' || !sessionId.trim()) return [];
    const list = Array.isArray(entries) ? entries : [];
    if (list.length === 0) return [...(sessions.get(sessionId) || [])];
    const existing = sessions.get(sessionId) || [];
    const merged = mergeEntries(existing, list);
    touch(sessionId, merged);
    if (opts.persist !== false) void enqueueWrite(sessionId);
    return [...merged];
  }

  function getMessages(sessionId) {
    if (typeof sessionId !== 'string' || !sessionId.trim()) return [];
    return [...(sessions.get(sessionId) || [])];
  }

  async function readDiskCache(sessionId) {
    if (!cacheDir) return [];
    const doc = await readJsonOrNull(join(cacheDir, safeCacheFileName(sessionId))).catch(() => null);
    if (!doc || !Array.isArray(doc.messages)) return [];
    const valid = doc.messages.map((m) => normalizeEntry(m, 0)).filter(Boolean);
    return valid.length > maxPerSession ? valid.slice(-maxPerSession) : valid;
  }

  async function readColdLog(sessionId, logPath, limit = maxPerSession) {
    if (!logPath || !coldlog?.available || typeof coldlog.readTail !== 'function') return [];
    const tail = await coldlog.readTail(logPath, { untilTurnStart: false, maxDecodedBytes: coldMaxBytes }).catch(() => null);
    if (!tail || tail.tooLarge || !Array.isArray(tail.events)) return [];
    return extractUserMessagesFromEvents(tail.events, limit);
  }

  async function listMessages(sessionId, { logPath, preferCold = false } = {}) {
    if (typeof sessionId !== 'string' || !sessionId.trim()) return [];
    const inMem = sessions.get(sessionId);
    if (!preferCold && inMem && inMem.length > 0) {
      touch(sessionId, inMem);
      return [...inMem];
    }
    if (!preferCold) {
      const fromDisk = await readDiskCache(sessionId);
      if (fromDisk.length > 0) {
        touch(sessionId, fromDisk);
        return [...fromDisk];
      }
    }
    const fromCold = await readColdLog(sessionId, logPath, maxPerSession);
    if (fromCold.length > 0) {
      const merged = mergeEntries(sessions.get(sessionId) || [], fromCold);
      touch(sessionId, merged);
      void enqueueWrite(sessionId);
      return [...merged];
    }
    return inMem ? [...inMem] : [];
  }

  async function verify(sessionId, { quote, userMessageId, logPath } = {}) {
    const cached = await listMessages(sessionId, { logPath });
    const firstTry = verifyUserQuote(cached, { quote, userMessageId });
    if (firstTry.ok || !logPath) return firstTry;
    // Query coldlog without the 30-message cap (bounded by coldMaxBytes = 4 MiB) so
    // earlier turns can still match, while keeping RAM/disk cache capped at maxPerSession.
    const coldAll = await readColdLog(sessionId, logPath, Infinity);
    if (coldAll.length > 0) {
      const merged = mergeEntries(sessions.get(sessionId) || [], coldAll.slice(-maxPerSession));
      touch(sessionId, merged);
      void enqueueWrite(sessionId);
    }
    return verifyUserQuote(coldAll, { quote, userMessageId });
  }

  async function flush() {
    await Promise.allSettled([...writeQueues.values()]);
    if (writesSincePrune > 0) {
      writesSincePrune = 0;
      await pruneTotalBytes().catch(() => {});
    }
  }

  return {
    record,
    recordBatch,
    getMessages,
    listMessages,
    verify,
    flush,
    pruneTotalBytes,
    cacheDir,
  };
}
