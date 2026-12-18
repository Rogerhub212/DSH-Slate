/**
 * Readable text from Strata fold summaries and archives.
 *
 * An automatic digest is not prose: its topic reads "automatic digest (17 messages)" and its
 * body is one line per message, `- [user s00008] …`, `- [assistant s00022] …`, tool calls
 * (`→ read …`) with their output (`= …`, `[3 lines]`), and redaction placeholders such as
 * `[temp path]` or `{{ACCOUNT_x}}`. User messages may also carry what other plugins injected
 * (the skill catalog, Mem0 search results). None of that belongs in the overlay, the progress
 * recap, search, or a notice sent to the model. This module keeps what people said, in order.
 */

import { stripInlineMarkdown } from '../plain-text.js';

const AUTO_TOPIC_RE = /^(?:s\d+\s*[–—-]\s*s\d+\s+)?automatic digest\s*\((\d+)\s+messages?\)\s*$/i;
const RANGE_PREFIX_RE = /^s\d+\s*[–—-]\s*s\d+\s+/i;
// Speaker / nested-fold markers that start a new message inside a digest (one line or flattened).
const SEGMENT_RE = /(?:^|\s)-\s+(?:\[(user|assistant)\s+s\d+\]|\((?:fold|card)\s+[^)]*\))\s*/gi;
// A tool call: on its own indented line, or (flattened to one line) an arrow followed by a tool
// name. Prose arrows such as 「从 A -> B 迁移」 are not tool calls.
const TOOL_START_RE = /(?:^|\n)[ \t]*(?:→|->)\s+\S|\s(?:→|->)\s+(?:read|write|edit|multi_?edit|bash|shell|grep|glob|ls|find|fetch|search|web_search|web_fetch|apply_patch|todo_?write|task|mcp__\S+|[a-z][a-z0-9]*_[a-z0-9_]+)(?=\s|$)/;
/** Bounds before cleaning: Strata summaries and archives have no length cap of their own. */
const MAX_SUMMARY_IN = 20000;
const MAX_ARCHIVE_IN = 200000;
const MARKER_RES = [
  /\[(?:user|assistant|tool)\s+s\d+\]/gi,
  /\[(?:temp path|path|home|redacted[^\]\n]{0,40}|secret|email|token|url)\]/gi,
  /<(?:home|tmp|temp|path|user)>(?:\[path\])?/gi,
  /\[\d+\s+lines?\]/gi,
  /\{\{[A-Z][A-Z0-9_]{0,40}(?:_[^}\s]{0,40})?\}\}/g,
  /…\s*\(\d+\s+lines in all;[^)]*\)/gi,
  /\[strata:[^\]]*\]/gi,
  /<\/?(?:system-reminder|compacted-summary|skills?|available_skills)[^>]*>/gi,
  // The Host's time-context note, injected as a user message before a step.
  /Time sampled while preparing turn \d+,\s*step \d+:\s*\S+/gi,
  /Browser time zone for this request:[^\n]*?(?:in this zone|dates and times)\./gi,
  /Elapsed since the preceding [^:\n]{1,40}:[^\n]*?\./gi,
];
// Text other plugins or the host put into a user message: never the user's own words.
const NOISE_RES = [
  /\[mem0:[0-9a-f]{4,}/i,
  /\bmem0_(?:update|add|search|delete|get)\b/i,
  /\bUpdated memory [0-9a-f]{4,}/i,
  /`[a-z0-9][a-z0-9_.:-]{0,60}`\s*:\s*Use (?:when|this|for)\b/i,
  /^\s*(?:available skills|skill catalog|skills? you can use)\s*:/i,
  /【Slate 自动提醒|\[Slate auto-reminder/,
];
// Tool output (`= …`) or a tool call (`→ …`) on its own line: noise in a digest or archive only;
// a written summary may start a line with an arrow.
const TOOL_LINE_RE = /^\s*(?:=|→|->)\s/;

// Tool output kept in an archive node: numbered file lines, read wrappers, exit codes, stack traces,
// JSON, diffs or shell prompts.
const TOOL_OUTPUT_LINE_RE = /^\s*(?:\d+\s*[:|]\s|<\/?(?:path|type|content)>|\[(?:exit code: \d+|stderr)\]|Traceback|\s*at\s+\S+\s+\(|[{[]\s*["{\[]|[+-]{3}\s|@@\s|\$\s+\S|>>>\s|(?:import|export|const|let|var|function|def|class|return)\b[^。，]*[;{(=]\s*$|[})\];]+\s*$)/;

/** True when most lines of a message look like tool output or code rather than prose. */
export function looksLikeToolOutput(text) {
  const lines = String(text ?? '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return false;
  const hits = lines.filter((l) => TOOL_OUTPUT_LINE_RE.test(l)).length;
  return TOOL_OUTPUT_LINE_RE.test(lines[0]) || hits * 2 >= lines.length;
}

/** `{ count }` when the topic is Strata's automatic-digest label, else null. */
export function autoDigestTopic(topic) {
  const m = AUTO_TOPIC_RE.exec(String(topic ?? '').trim());
  return m ? { count: Number(m[1]) || 0 } : null;
}

/** Strip markers and placeholders; collapse spaces. */
export function stripFoldMarkers(text) {
  let out = String(text ?? '');
  for (const re of MARKER_RES) out = out.replace(re, ' ');
  return out
    .replace(/`{1,3}\s*`{1,3}/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([，。；：、,.;:!?！？])/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/^[\s\-–—•·,，;；:：]+/, '')
    .trim();
}

export function isFoldNoise(text) {
  const s = String(text ?? '');
  return NOISE_RES.some((re) => re.test(s));
}

/**
 * Split a digest into the messages people wrote: `[{ role, text }]`, tool calls and their
 * output dropped, injected text dropped. A text with no speaker markers (a hand-written
 * compress summary) comes back as one `{ role: '' }` item, cleaned.
 */
export function foldUtterances(raw, { strict = false } = {}) {
  const text = String(raw ?? '');
  const marks = [...text.matchAll(SEGMENT_RE)];
  const out = [];
  const push = (role, body, digest) => {
    // In a digest, a message's own words end where its tool calls begin.
    const strictish = digest || strict;
    const toolAt = strictish ? body.search(TOOL_START_RE) : -1;
    const words = toolAt >= 0 ? body.slice(0, toolAt) : body;
    let lines = words.split(/\n+/).filter((line) => line.trim());
    // A message carrying the skill catalog or Mem0 results was injected, not written: drop it
    // whole. A written summary only loses the offending lines.
    if (strictish && lines.some((line) => isFoldNoise(line))) return;
    lines = lines.filter((line) => !isFoldNoise(line) && !(strictish && TOOL_LINE_RE.test(line)));
    const clean = stripFoldMarkers(lines.join(' '));
    if (clean && /[\p{L}\p{N}]/u.test(clean)) out.push({ role, text: clean });
  };
  if (marks.length === 0) {
    push('', text.replace(/^Topic:[^\n]*\n?/i, ''), false);
    return out;
  }
  // Words before the first speaker marker still belong to the digest.
  if (marks[0].index > 0) push('', text.slice(0, marks[0].index), true);
  for (let i = 0; i < marks.length; i += 1) {
    const start = marks[i].index + marks[i][0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    push((marks[i][1] || '').toLowerCase(), text.slice(start, end), true);
  }
  return out;
}

function clip(text, max) {
  const chars = Array.from(String(text ?? ''));
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : chars.join('');
}

function sentencesOf(text) {
  return String(text ?? '')
    .split(/(?<=[。！？!?；;])\s*|(?<=[.!?])\s+|\n+/)
    .map((x) => x.replace(/^[\s，,、；;：:·•\-–—]+|[\s，,、；;：:]+$/g, '').trim())
    .filter((x) => /[\p{L}\p{N}]/u.test(x));
}

function firstSentence(text, max) {
  return clip(sentencesOf(text)[0] || '', max);
}

function endSentence(text) {
  if (/[。！？!?.…]$/.test(text)) return text;
  return /[\u3400-\u9fff]/.test(text) ? `${text}。` : `${text}.`;
}

function joinSentences(list) {
  let out = '';
  for (const x of list) out = out && !/[。！？]$/.test(out) ? `${out} ${x}` : `${out}${x}`;
  return out;
}

/**
 * A readable topic and a 1–3 sentence summary from a digest's messages, without a model: the
 * first sentence of the first request, then where it went (the last request) and where it ended
 * (the last reply). Never the whole conversation strung together.
 */
export function digestTopicAndSummary(items) {
  const list = (Array.isArray(items) ? items : []).filter((it) => it && it.text);
  const users = list.filter((it) => it.role === 'user');
  const replies = list.filter((it) => it.role === 'assistant');
  const first = users[0] || list[0];
  if (!first) return { topic: '', summary: '' };
  const topic = firstSentence(first.text, 40).replace(/[。！？!?.]+$/u, '');
  const parts = [];
  const lastAsk = users.length > 1 ? users[users.length - 1] : (!users.length && list.length > 1 ? list[list.length - 1] : null);
  if (lastAsk) {
    const x = firstSentence(lastAsk.text, 80);
    if (x && x !== topic) parts.push(x);
  }
  const lastReply = replies[replies.length - 1];
  if (lastReply && lastReply !== lastAsk) {
    const x = firstSentence(lastReply.text, 80);
    if (x && !parts.includes(x)) parts.push(x);
  }
  if (!parts.length) {
    const x = firstSentence(first.text, 80);
    if (x) parts.push(x);
  }
  return { topic, summary: joinSentences(parts.slice(0, 3).map(endSentence)) };
}

/**
 * Clean a stored fold `{ topic, summary, bullets }`. An automatic digest gets the first thing
 * the user asked as its topic (or none, with `autoCount` for a localized label) and the
 * messages as bullets; a written summary keeps its words without markers or injected text.
 */
export function cleanFoldFields({ topic = '', summary = '', bullets = [], autoCount = 0, modelDigest = false } = {}) {
  topic = String(topic ?? '').slice(0, 2000);
  summary = String(summary ?? '').slice(0, MAX_SUMMARY_IN);
  bullets = (Array.isArray(bullets) ? bullets : []).slice(0, 50).map((b) => String(b ?? '').slice(0, 2000));
  const auto = autoDigestTopic(topic);
  // Cleaning runs on every read and write: a count found earlier stays with the fold.
  const keptCount = auto ? auto.count : (Number.isInteger(autoCount) && autoCount > 0 ? autoCount : 0);
  const items = foldUtterances(summary);
  const said = items.map((it) => it.text);
  let cleanTopic = auto ? '' : stripFoldMarkers(String(topic).replace(RANGE_PREFIX_RE, ''));
  if (isFoldNoise(cleanTopic)) cleanTopic = '';
  // A digest stored before 0.3.2 kept every message strung together with 「；」: read it as messages.
  const legacyDigest = !auto && keptCount > 0 && !modelDigest && summary.split('；').length >= 3;
  const digestItems = auto ? items : (legacyDigest ? summary.split('；').map((x) => ({ role: '', text: stripFoldMarkers(x) })).filter((it) => it.text) : null);
  const digest = digestItems ? digestTopicAndSummary(digestItems) : null;
  if (auto) cleanTopic = digest.topic;
  const ownBullets = (Array.isArray(bullets) ? bullets : [])
    .map((b) => (isFoldNoise(b) ? '' : stripFoldMarkers(b)))
    .filter((b) => b && /[\p{L}\p{N}]/u.test(b));
  // Bullets cut from a digest line by line still carry its markers; rebuild them from the messages.
  const digestBullets = items.some((it) => it.role) || auto;
  const outBullets = (digestBullets ? said : (ownBullets.length ? ownBullets : said)).map((b) => clip(stripInlineMarkdown(b), 160)).filter(Boolean).slice(0, 8);
  const plain = (x) => stripInlineMarkdown(x).replace(/\s+/g, ' ').trim();
  return {
    topic: clip(plain(cleanTopic), 120),
    summary: clip(plain(digest ? digest.summary : said.join(' ')), 600),
    bullets: outBullets,
    ...(keptCount ? { autoCount: keptCount } : {}),
  };
}

/**
 * Archive text shown under "expand the original": one paragraph per message, labelled
 * by speaker, with tool output and injected text left out.
 */
export function cleanArchiveText(raw, { user = 'User', assistant = 'Assistant', topic = 'Topic' } = {}) {
  const text = String(raw ?? '').slice(0, MAX_ARCHIVE_IN);
  const firstLine = /^Topic:\s*([^\n]*)/i.exec(text);
  const head = [];
  if (firstLine) {
    const auto = autoDigestTopic(firstLine[1]);
    const t = auto ? '' : stripFoldMarkers(firstLine[1].replace(RANGE_PREFIX_RE, ''));
    if (t) head.push(`${topic}: ${t}`);
  }
  const body = firstLine ? text.slice(firstLine[0].length) : text;
  // Archived messages follow the summary as `[s00008 id] text` (tool output: `[tool id] …`);
  // when present they are the original, so the digest above them is not repeated.
  const NODE_RE = /^\[(s\d+|user|assistant|tool|node)(?:\s+([^\]\n]*))?\][ \t]*/gim;
  const nodes = [...body.matchAll(NODE_RE)];
  let items;
  if (nodes.length > 0) {
    items = [];
    for (let i = 0; i < nodes.length; i += 1) {
      const kind = nodes[i][1].toLowerCase();
      const id = nodes[i][2] || '';
      const start = nodes[i].index + nodes[i][0].length;
      const end = i + 1 < nodes.length ? nodes[i + 1].index : body.length;
      if (kind === 'tool' || kind === 'node' || /^(?:call|tool)/i.test(id)) continue;
      const role = kind === 'user' || kind === 'assistant' ? kind : '';
      const nodeText = body.slice(start, end);
      // Tool results carry no speaker in the archive: leave out what reads as tool output or code.
      if (role !== 'user' && looksLikeToolOutput(nodeText)) continue;
      for (const it of foldUtterances(nodeText, { strict: true })) items.push({ role: it.role || role, text: it.text });
    }
  } else {
    items = foldUtterances(body);
  }
  const lines = items.map((it) => (it.role === 'user' ? `${user}: ${it.text}` : it.role === 'assistant' ? `${assistant}: ${it.text}` : it.text));
  return [...head, ...lines].join('\n\n').trim();
}
