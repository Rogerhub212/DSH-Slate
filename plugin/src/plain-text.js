/**
 * Plain text for everything Slate shows or copies (summaries, the progress recap, the recap
 * capsule, relay notes): Markdown is removed before any truncation, so a cut never lands inside
 * a backtick, a `**` pair or a link. Pure; shared by the server and the Client bundle.
 */

export function stripInlineMarkdown(text) {
  let s = String(text ?? '');
  if (!/[`*_~#>\[\]]|^\s*(?:[-+]|\d+[.)])\s/m.test(s)) return s;
  s = s
    // Fenced code: keep the words inside, drop the fences and the language tag.
    .replace(/```[^\n`]*\n?([\s\S]*?)(?:```|$)/g, ' $1 ')
    // Images and links: keep the label.
    .replace(/!\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\[([^\]\n]+)\]\((?:[^()\s]|\([^()\s]*\))+(?:\s+"[^"\n]*")?\)/g, '$1')
    // Line starts: headings, quotes, list markers, task boxes.
    .replace(/^[ \t]{0,3}(?:#{1,6}[ \t]+|>[ \t]?)/gm, '')
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?(?=\S)/gm, '')
    // Emphasis pairs.
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])/g, '$1$2')
    .replace(/(^|[^\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w])/g, '$1$2')
    // What is left of code spans and unpaired markers.
    .replace(/`+/g, '')
    .replace(/\*{2,}|~{2,}/g, '');
  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

/** Remove a placeholder or marker cut in half at the end of a truncated line (`[pa…`, `{{ACC…`). */
export function trimCutMarker(text) {
  return String(text ?? '').replace(/\s*(?:\[[^\]\n]{0,24}|\{\{[^}\s]{0,40}|\{[^}\s]{0,8}|<[a-z/][^>\s]{0,16})$/i, '').trimEnd();
}

/** Plain text clipped to `max` characters with `…`, never inside Markdown or a marker. */
export function plainClip(text, max) {
  const s = stripInlineMarkdown(text).replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  if (!max || chars.length <= max) return s;
  return `${trimCutMarker(chars.slice(0, Math.max(1, max - 1)).join('').trimEnd())}…`;
}
