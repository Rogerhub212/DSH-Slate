/**
 * 0.3.2: a readable topic and summary for a Strata automatic digest.
 *
 * An automatic digest has no summary of its own, only message heads. Once per digest, in the
 * background after it lands, the decision model (custom → Host decision → Host default) writes a
 * one-line topic and a 1–3 sentence summary, cached on the fold record. Without a model the
 * deterministic text from `fold-text.js` stays (first request, last request, last reply).
 */

import { completeWithDecisionModel } from '../learn/llm.js';
import { foldUtterances, stripFoldMarkers } from './fold-text.js';

const MAX_PROMPT_CHARS = 3000;

const DIGEST_SYSTEM = [
  'You summarize one stretch of a chat between a user and a coding assistant. Output strict JSON only:',
  '{"topic":"...","summary":"..."}',
  '- topic: one short phrase naming what this stretch was about (<= 24 Chinese chars or 60 Latin chars).',
  '- summary: 1 to 3 plain sentences: what was asked, what was decided or done, where it stopped (<= 120 Chinese chars or 240 Latin chars).',
  '- Same language as the user. Plain text: no Markdown, no lists, no quotes of whole messages, no file paths, ids, timestamps or secrets.',
  '- Ignore tool output, timestamps and anything the user did not write or the assistant did not say.',
].join('\n');

function plain(text, max) {
  const s = stripFoldMarkers(String(text ?? ''))
    .replace(/`+/g, '')
    .replace(/\*\*|__/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = Array.from(s);
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : s;
}

/** At most three sentences, never cut inside one when it can be helped. */
function threeSentences(text) {
  const parts = String(text).split(/(?<=[。！？!?])\s*|(?<=[.])\s+/).filter((x) => x.trim());
  return parts.slice(0, 3).join(parts.some((x) => /[㐀-鿿]/.test(x)) ? '' : ' ').trim();
}

export function buildDigestPrompt(rawSummary) {
  const items = foldUtterances(rawSummary);
  const lines = [];
  let used = 0;
  for (const it of items) {
    const who = it.role === 'assistant' ? 'Assistant' : it.role === 'user' ? 'User' : 'Note';
    const line = `${who}: ${plain(it.text, 400)}`;
    if (used + line.length > MAX_PROMPT_CHARS) break;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.length ? lines.join('\n') : '';
}

/**
 * `{ topic, summary }` from the decision model, or null (no model, empty digest, bad answer).
 * `called` tells whether a model was asked.
 */
export async function summarizeDigestWithModel({ ctx = null, settings = {}, summary, env, fetchImpl } = {}) {
  const prompt = buildDigestPrompt(summary);
  if (!prompt) return { called: false, digest: null };
  let res = null;
  try {
    res = await completeWithDecisionModel({ ctx, settings, system: DIGEST_SYSTEM, prompt, maxTokens: 300, env, fetchImpl });
  } catch {
    return { called: true, digest: null };
  }
  if (!res) return { called: false, digest: null };
  const topic = plain(res?.json?.topic, 60);
  const text = threeSentences(plain(res?.json?.summary, 300));
  if (!topic || !text || !/[\p{L}\p{N}]/u.test(topic)) return { called: true, digest: null };
  return { called: true, digest: { topic, summary: text } };
}
