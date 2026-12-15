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
      const sliceBalanced = (openIdx, openCh, closeCh) => {
        if (openIdx < 0 || code[openIdx] !== openCh) return null;
        let depth = 0;
        let quote = null;
        for (let i = openIdx; i < code.length; i += 1) {
          const ch = code[i];
          if (quote) {
            if (ch === '\\') { i += 1; continue; }
            if (ch === quote) quote = null;
            continue;
          }
          if (ch === '\'' || ch === '"' || ch === '`') {
            quote = ch;
            continue;
          }
          if (ch === openCh) depth += 1;
          else if (ch === closeCh) {
            depth -= 1;
            if (depth === 0) return { body: code.slice(openIdx, i + 1), end: i + 1 };
          }
        }
        return null;
      };
      let looped = false;
      const countArrayTopLevel = (arrOpenIdx) => {
        if (arrOpenIdx < 0 || code[arrOpenIdx] !== '[') return null;
        let depthParen = 0;
        let depthBrace = 0;
        let depthBracket = 0;
        let quote = null;
        let elements = 0;
        let hasTokenInElem = false;
        let hasSpread = false;
        for (let i = arrOpenIdx + 1; i < code.length; i += 1) {
          const ch = code[i];
          if (quote) {
            if (ch === '\\') { i += 1; continue; }
            if (ch === quote) quote = null;
            continue;
          }
          if (ch === '\'' || ch === '"' || ch === '`') {
            quote = ch;
            hasTokenInElem = true;
            continue;
          }
          if (ch === '(') depthParen += 1;
          else if (ch === ')') depthParen -= 1;
          else if (ch === '{') depthBrace += 1;
          else if (ch === '}') depthBrace -= 1;
          else if (ch === '[') depthBracket += 1;
          else if (ch === ']') {
            if (depthParen === 0 && depthBrace === 0 && depthBracket === 0) {
              if (hasTokenInElem) elements += 1;
              return { elements, hasSpread };
            }
            depthBracket -= 1;
          } else if (depthParen === 0 && depthBrace === 0 && depthBracket === 0) {
            if (ch === '.' && code.slice(i, i + 3) === '...') hasSpread = true;
            if (ch === ',') {
              if (hasTokenInElem) elements += 1;
              hasTokenInElem = false;
              continue;
            }
          }
          if (!/\s/.test(ch)) hasTokenInElem = true;
        }
        return null;
      };
      const checkArrayVarStatic = (varName) => {
        if (new RegExp(`\\b${varName}\\s*\\.\\s*(?:push|unshift|concat|splice|pop|shift|reverse|sort)\\s*\\(`).test(code)) {
          out.push(`X2 ${rel}: dynamic tool array mutation on ${varName}`);
          return;
        }
        if (new RegExp(`\\b${varName}\\s*\\[[^\\]]*\\]\\s*=`).test(code)) {
          out.push(`X2 ${rel}: dynamic tool array mutation on ${varName}`);
          return;
        }
        if (new RegExp(`=\\s*${varName}\\s*[;\\n,)]`).test(code)) {
          out.push(`X2 ${rel}: aliased tool array ${varName}`);
          return;
        }
        if (new RegExp(`[\\(,]\\s*${varName}\\b`).test(code)) {
          out.push(`X2 ${rel}: tool array passed to helper ${varName}`);
          return;
        }
        const assignCount = (code.match(new RegExp(`(?:^|[^.\\w$])${varName}\\s*=[^=]`, 'gm')) || []).length;
        if (assignCount > 1) {
          out.push(`X2 ${rel}: multiple assignments to tool array ${varName}`);
          return;
        }
        const decl = new RegExp(`\\b(?:const|let|var)\\s+${varName}\\s*=\\s*\\[`, 'g').exec(code);
        let parsed = decl ? countArrayTopLevel(decl.index + decl[0].length - 1) : null;
        if (!parsed) {
          const fnDecl = new RegExp(`\\b(?:const|let|var)\\s+${varName}\\s*=\\s*([A-Za-z_$][A-Za-z0-9_$]*)\\s*\\(`).exec(code);
          if (fnDecl) {
            const retRe = new RegExp(`function\\s+${fnDecl[1]}[\\s\\S]*?return\\s*\\[`, 'g');
            const retMatch = retRe.exec(code);
            if (retMatch) parsed = countArrayTopLevel(retMatch.index + retMatch[0].length - 1);
          }
        }
        if (!parsed) {
          out.push(`X2 ${rel}: unresolved dynamic tool loop over ${varName}`);
        } else if (parsed.hasSpread || parsed.elements > 3) {
          out.push(`X2 ${rel}: excess tool registrations in ${varName} (${parsed.elements})`);
        }
      };

      for (const rm of code.matchAll(/\btools\.register(?!\s*\()/g)) {
        const before = code.slice(Math.max(0, rm.index - 40), rm.index);
        if (/\btypeof\s+[A-Za-z_$][A-Za-z0-9_$.]*\.$/.test(before)) continue;
        out.push(`X2 ${rel}: indirect tools.register reference`);
        break;
      }

      const wrapperHelpers = new Set();
      for (const vm of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=([^;]+);/g)) {
        if (/\btools\.register\b/.test(vm[2]) && !/\.\s*(?:map|forEach|flatMap|reduce|some|every)\s*\(/.test(vm[2])) {
          wrapperHelpers.add(vm[1]);
        }
      }
      for (const fm of code.matchAll(/\bfunction\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)) {
        const name = fm[1];
        if (name === 'mountWriteTools') continue;
        const paren = sliceBalanced(fm.index + fm[0].length - 1, '(', ')');
        if (!paren) continue;
        let idx = paren.end;
        while (idx < code.length && /\s/.test(code[idx])) idx += 1;
        if (code[idx] !== '{') continue;
        const body = sliceBalanced(idx, '{', '}')?.body || '';
        if (/\btools\.register\b/.test(body)) wrapperHelpers.add(name);
      }
      const callsWrapper = (text) => {
        for (const h of wrapperHelpers) {
          if (new RegExp(`\\b${h}\\b`).test(text)) return true;
        }
        return false;
      };

      const checkedVars = new Set();
      for (const m of code.matchAll(/\.\s*(?:map|forEach|flatMap|reduce|some|every)\s*\(/g)) {
        const paren = sliceBalanced(m.index + m[0].length - 1, '(', ')');
        if (!paren) continue;
        if (!/\btools\.register\s*\(/.test(paren.body) && !callsWrapper(paren.body)) continue;
        if (callsWrapper(paren.body)) {
          out.push(`X2 ${rel}: wrapped tools.register helper in loop`);
        }
        looped = true;
        const prefixSlice = code.slice(0, m.index).trimEnd();
        if (prefixSlice.endsWith(']')) {
          let open = -1;
          let depth = 0;
          for (let j = prefixSlice.length - 1; j >= 0; j -= 1) {
            if (prefixSlice[j] === ']') depth += 1;
            else if (prefixSlice[j] === '[') {
              depth -= 1;
              if (depth === 0) { open = j; break; }
            }
          }
          const parsed = open >= 0 ? countArrayTopLevel(open) : null;
          if (!parsed || parsed.hasSpread || parsed.elements > 3) {
            out.push(`X2 ${rel}: excess tool registrations in inline array (${parsed?.elements ?? '?'})`);
          }
          continue;
        }
        const varMatch = prefixSlice.match(/([A-Za-z_$][A-Za-z0-9_$]*)$/);
        if (!varMatch) {
          out.push(`X2 ${rel}: dynamic tool registration loop`);
          continue;
        }
        if (!checkedVars.has(varMatch[1])) {
          checkedVars.add(varMatch[1]);
          checkArrayVarStatic(varMatch[1]);
        }
      }
      for (const wm of code.matchAll(/\bwhile\s*\(/g)) {
        const header = sliceBalanced(wm.index + wm[0].length - 1, '(', ')');
        if (!header) continue;
        let idx = header.end;
        while (idx < code.length && /\s/.test(code[idx])) idx += 1;
        const body = code[idx] === '{'
          ? (sliceBalanced(idx, '{', '}')?.body || '')
          : code.slice(idx, code.indexOf(';', idx) + 1 || idx);
        if (/\btools\.register\b/.test(body) || callsWrapper(body)) {
          out.push(`X2 ${rel}: dynamic while tool registration loop`);
          break;
        }
      }
      for (const dm of code.matchAll(/\bdo\s*\{/g)) {
        const body = sliceBalanced(dm.index + dm[0].length - 1, '{', '}')?.body || '';
        if (/\btools\.register\b/.test(body) || callsWrapper(body)) {
          out.push(`X2 ${rel}: dynamic do-while tool registration loop`);
          break;
        }
      }
      for (const m of code.matchAll(/\bfor\s*\(/g)) {
        const header = sliceBalanced(m.index + m[0].length - 1, '(', ')');
        if (!header) continue;
        let idx = header.end;
        while (idx < code.length && /\s/.test(code[idx])) idx += 1;
        let body = '';
        if (code[idx] === '{') {
          body = sliceBalanced(idx, '{', '}')?.body || '';
        } else {
          const endSemi = code.indexOf(';', idx);
          body = endSemi >= 0 ? code.slice(idx, endSemi + 1) : code.slice(idx);
        }
        if (!/\btools\.register\s*\(/.test(body) && !callsWrapper(body)) continue;
        if (callsWrapper(body)) {
          out.push(`X2 ${rel}: wrapped tools.register helper in for loop`);
        }
        looped = true;
        const ofMatch = header.body.match(/^\(\s*(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*\s+of\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\)$/);
        if (!ofMatch) {
          out.push(`X2 ${rel}: dynamic for-loop tool registration`);
          continue;
        }
        if (!checkedVars.has(ofMatch[1])) {
          checkedVars.add(ofMatch[1]);
          checkArrayVarStatic(ofMatch[1]);
        }
      }

      if (regCalls > 3 || (looped && regCalls > 1)) {
        out.push(`X2 ${rel}: excess tools.register calls (${regCalls})`);
      }
      const toolNames = [...code.matchAll(/\bname\s*:\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]);
      if (toolNames.length > 3 || toolNames.some((n) => n !== 'slate_propose' && n !== 'slate_record' && n !== 'slate_init')) {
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
