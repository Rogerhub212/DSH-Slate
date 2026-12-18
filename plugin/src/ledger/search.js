/**
 * 0.3.2 ③ 跨会话历史秒查: pure search over one project's ledger.
 *
 * Scope (current project only): project memories including stopped history, Strata fold
 * summaries from every past session (only when Strata is present), and todos.
 * Every whitespace-separated term must appear (case-insensitive). Newest first.
 */

export const SEARCH_RESULT_LIMIT = 30;
export const SEARCH_QUERY_MAX = 80;

function norm(text) {
  return String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function searchTerms(query) {
  return norm(String(query ?? '').slice(0, SEARCH_QUERY_MAX)).split(' ').filter(Boolean).slice(0, 6);
}

function matchesAll(haystack, terms) {
  const h = norm(haystack);
  return terms.every((term) => h.includes(term));
}

/**
 * @param {{
 *   query: string,
 *   memories?: Array<{ id: string, text: string, active?: boolean, at?: number }>,
 *   todos?: Array<{ id: string, text: string, done?: boolean, at?: number }>,
 *   folds?: Array<{ foldId: string, topic?: string, summary?: string, bullets?: string[], at?: number }>,
 *   includeFolds?: boolean,
 *   limit?: number,
 * }} input
 */
export function searchLedgerItems({ query, memories = [], todos = [], folds = [], includeFolds = false, limit = SEARCH_RESULT_LIMIT } = {}) {
  const terms = searchTerms(query);
  if (terms.length === 0) return { terms, results: [], total: 0 };
  const results = [];
  for (const m of memories) {
    if (!m || !m.text) continue;
    if (!matchesAll(`${m.text} ${m.replacedByText || ''}`, terms)) continue;
    results.push({ type: 'memory', ...m });
  }
  if (includeFolds) {
    for (const f of folds) {
      if (!f) continue;
      const hay = [f.topic, f.summary, ...(Array.isArray(f.bullets) ? f.bullets : [])].join(' ');
      if (!matchesAll(hay, terms)) continue;
      results.push({ type: 'fold', ...f });
    }
  }
  for (const td of todos) {
    if (!td || !td.text) continue;
    if (!matchesAll(td.text, terms)) continue;
    results.push({ type: 'todo', ...td });
  }
  results.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
  return { terms, results: results.slice(0, limit), total: results.length };
}
