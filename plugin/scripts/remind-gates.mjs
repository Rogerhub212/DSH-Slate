// SPEC §4.12 static gates for the reminder engine (M8): X2 (new), X18, X20.
// Shared by scripts/verify.mjs and test/remind-gates.test.mjs (which also feeds it probe
// text to prove each gate fires, AC-21 reverse check).
//
// X2  - anywhere: system-prompt sections, the prompt-assembly hook;
//       anywhere: the waking inbox call `steer(` and `send(` with the next-turn target;
//       outside src/docs/write-tools.js: `tools.register` (static M1 write tools only);
//       outside src/remind/deliver.js: `followup(`, an inbox `.inject(` (cordis dependency
//       injection `.inject([...])` and slot injection `.inject('name', …)` are not inbox calls),
//       and the three step hooks. Anywhere (2026-11-30): `additionalContexts`.
// X18 - a Host listener on the approval request event (it would answer for the user).
// X20 - Strata's internal services or fold-line reader.

import { join } from 'node:path';

export const DELIVER_FILE = join('src', 'remind', 'deliver.js');
export const WRITE_TOOLS_FILE = join('src', 'docs', 'write-tools.js');
export const LLM_FILE = join('src', 'learn', 'llm.js');
export const LEARN_RUNNER_FILE = join('src', 'learn', 'runner.js');
export const RULES_STORE_FILE = join('src', 'rules', 'store.js');
export const LEARN_STORE_FILE = join('src', 'learn', 'store.js');

const X2_TOOLS_REGISTER = [/tools\.register/, 'tools.register'];
const X2_ANYWHERE = [
  [/systemPrompt/, 'systemPrompt'],
  [/system-prompt\/assemble/, 'system-prompt/assemble'],
  [/\bsteer\(/, 'steer('],
  [/\bsend\([^)\n]*['"`]next-turn['"`]/, "send(…'next-turn')"],
  // 2026-11-30 (SPEC §2.4.1): reminders reach a step only through the pre-step decision, where
  // they step aside for another plugin's notice; tool results carry none.
  [/additionalContexts/, 'additionalContexts'],
];
const X2_OUTSIDE_DELIVER = [
  [/\bfollowup\(/, 'followup('],
  [/\.inject\(\s*(?![[\]'"`\s])/, 'inbox .inject('],
  [/agent\/pre-step/, 'agent/pre-step'],
  [/tools\/post-execute/, 'tools/post-execute'],
  [/agent\/turn-stopping/, 'agent/turn-stopping'],
];
const X18 = [[/\bon\(\s*['"`]approval\/request['"`]/, "on('approval/request')"]];
const X20 = [
  [/get\??\.?\(\s*['"`]compaction['"`]/, "get('compaction')"],
  [/strataLayer/, 'strataLayer'],
  [/foldLines/, 'foldLines'],
];
const X22_STREAM = [
  [/\bctx\.llm\b/, 'ctx.llm'],
  [/\.stream\s*\(/, '.stream('],
];
const X22_GET_LLM = /\bget\??\.?\(\s*['"`]llm['"`]\s*\)/;
const X23_WRITE = /\b(?:writeFile|appendFile|writeAtomicJson|writeFileSync|appendFileSync|createWriteStream|rename|renameSync|unlink|unlinkSync|rmSync|mkdir|mkdirSync|open)\s*\(|\brm\s*\(/;
const X23_RULES_PATH = /v3[\\/]+rules|['"`]v3['"`]\s*,\s*['"`]rules['"`]/;
const X23_LEARN_PATH = /v3[\\/]+learn|['"`]v3['"`]\s*,\s*['"`]learn['"`]/;
const X24_REGEXP = /\bnew\s+RegExp\b/;

function stripComments(text) {
  return String(text || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

/**
 * @param {[string, string][]} files `[relativePath, text]` pairs (index.js, src/, lib/, locale/)
 * @returns {string[]} failures
 */
export function checkRemindGates(files) {
  const out = [];
  for (const [rel, text] of files) {
    if (!/\.m?js$/.test(rel)) continue;
    const norm = rel.replace(/\\/g, '/');
    const isDeliver = rel === DELIVER_FILE || norm === 'src/remind/deliver.js';
    const isWriteTools = rel === WRITE_TOOLS_FILE || norm === 'src/docs/write-tools.js';
    const isLlm = rel === LLM_FILE || norm === 'src/learn/llm.js';
    const isLearnRunner = rel === LEARN_RUNNER_FILE || norm === 'src/learn/runner.js';
    const isRulesStore = rel === RULES_STORE_FILE || norm === 'src/rules/store.js';
    const isLearnStore = rel === LEARN_STORE_FILE || norm === 'src/learn/store.js';

    if (!isWriteTools && X2_TOOLS_REGISTER[0].test(text)) out.push(`X2 ${rel}: ${X2_TOOLS_REGISTER[1]} outside ${WRITE_TOOLS_FILE}`);
    for (const [re, label] of X2_ANYWHERE) if (re.test(text)) out.push(`X2 ${rel}: ${label}`);
    if (!isDeliver) for (const [re, label] of X2_OUTSIDE_DELIVER) if (re.test(text)) out.push(`X2 ${rel}: ${label} outside ${DELIVER_FILE}`);
    for (const [re, label] of X18) if (re.test(text)) out.push(`X18 ${rel}: ${label}`);
    for (const [re, label] of X20) if (re.test(text)) out.push(`X20 ${rel}: ${label}`);

    const code = stripComments(text);

    // X2 registration count limits inside allowed files.
    if (isDeliver) {
      for (const [evRe, evLabel] of [
        [/\bon\(\s*['"`]agent\/pre-step['"`]/g, 'agent/pre-step'],
        [/\bon\(\s*['"`]tools\/post-execute['"`]/g, 'tools/post-execute'],
        [/\bon\(\s*['"`]agent\/turn-stopping['"`]/g, 'agent/turn-stopping'],
        [/\bon\(\s*['"`]agent\/created['"`]/g, 'agent/created'],
      ]) {
        const count = (code.match(evRe) || []).length;
        if (count > 1) out.push(`X2 ${rel}: duplicate ${evLabel} listener (${count} > 1)`);
      }
    }
    if (isWriteTools) {
      const regCalls = (code.match(/\btools\.register\s*\(/g) || []).length;
      const looped = /\.(?:map|forEach)\s*\([\s\S]*?tools\.register\s*\(|for\s*\([\s\S]*?tools\.register\s*\(/.test(code);
      if (regCalls > 2 || (looped && regCalls > 1)) {
        out.push(`X2 ${rel}: excess tools.register calls (${regCalls})`);
      }
      const toolNames = [...code.matchAll(/\bname\s*:\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]);
      if (toolNames.length > 2 || toolNames.some((n) => n !== 'slate_propose' && n !== 'slate_record')) {
        out.push(`X2 ${rel}: unexpected tool registrations (${toolNames.join(', ')})`);
      }
    }
    // X22: out-of-session LLM calls only in src/learn/llm.js, with purpose and without sessionId.
    if (!isLlm) {
      for (const [re, label] of X22_STREAM) {
        if (re.test(code)) out.push(`X22 ${rel}: ${label} outside ${LLM_FILE}`);
      }
      if (!isLearnRunner && X22_GET_LLM.test(code)) {
        out.push(`X22 ${rel}: get('llm') outside ${LLM_FILE}`);
      }
    } else {
      if (!/\bpurpose\s*:/.test(code)) {
        out.push(`X22 ${rel}: missing purpose in LLM call`);
      }
      const withoutStrip = code.replace(/\{\s*sessionId\s*:\s*_[A-Za-z0-9_]*\s*,/g, '{');
      if (/\bsessionId\s*:/.test(withoutStrip) || /const\s+options\s*=\s*\{[\s\S]*?\bsessionId\b[\s\S]*?\}/.test(withoutStrip)) {
        out.push(`X22 ${rel}: sessionId must not be passed in LLM options`);
      }
    }

    // X23: v3/rules and v3/learn writes only in their dedicated stores.
    if (!isRulesStore && X23_RULES_PATH.test(code) && X23_WRITE.test(code)) {
      out.push(`X23 ${rel}: v3/rules write outside ${RULES_STORE_FILE}`);
    }
    if (!isLearnStore && X23_LEARN_PATH.test(code) && X23_WRITE.test(code)) {
      out.push(`X23 ${rel}: v3/learn write outside ${LEARN_STORE_FILE}`);
    }

    // X24: zero dynamic regex in src/rules/.
    if (norm.startsWith('src/rules/') && X24_REGEXP.test(code)) {
      out.push(`X24 ${rel}: new RegExp forbidden in src/rules/`);
    }
  }
  return out;
}
