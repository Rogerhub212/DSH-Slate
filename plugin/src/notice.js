/**
 * Host notice messages Slate adds to a step (P21): `role: 'user'`, `source.kind: 'dsh-slate'`,
 * `source.form: 'notice'`. Shared by the pre-step hook (`src/remind/deliver.js`), the
 * first-turn handoff (`src/handoff/brief.js`) and parallel sync (`src/ledger/cross-sync.js`).
 */

export const NOTICE_SOURCE_KIND = 'dsh-slate';
export const NOTICE_FORM = 'notice';

/** Whether a message is a plugin notice (any plugin), and whether it is Slate's own. */
export function noticeOwner(message) {
  const src = message?.source;
  if (!src || src.form !== NOTICE_FORM) return null;
  return src.kind === NOTICE_SOURCE_KIND ? 'slate' : 'other';
}
