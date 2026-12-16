/**
 * Slate M1 unified project-document write tools (0.3.0 PR-M1-B).
 *
 * Static, fixed tool pair (never toggled per project):
 *   - `slate_propose`: spec / context / decision updates (SPEC requires verified user quote)
 *   - `slate_record`: progress / completion updates (blocks pass-count regression vs expectedPassCount)
 *
 * In M1 these tools write ONLY to Slate managed storage (`v3/docs/<projectKey>/`), never to
 * workspace files. Every write flows through the per-project serialized queue in `managedStore`.
 */

import { createHash } from 'node:crypto';
import { emitDecisionSuperseded, sanitizeExportText } from '../slate-context.js';
import { UNASSIGNED_ID } from '../identity.js';
import { classifyCheckKind } from '../observer.js';
import { resolveWorkspaceRepoRoot } from './repo-docs.js';
import { readDocSegment } from './undo.js';

export const SLATE_TOOL_NAMES = Object.freeze(['slate_propose', 'slate_record', 'slate_init']);
const PROPOSE_SECTIONS = new Set(['spec', 'context', 'decision']);
const PROPOSE_ACTIONS = new Set(['add', 'update', 'supersede']);
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

let idSeq = 0;

const textOutput = {
  schema: { type: 'string' },
  render(_args, value) {
    return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }];
  },
};

function makeItemId(prefix, seed) {
  idSeq = (idSeq + 1) % 1000000;
  return `${prefix}_${createHash('sha256').update(`${seed}#${idSeq}`).digest('hex').slice(0, 10)}`;
}

function allocateUniqueId(prefix, seed, list) {
  const existing = new Set((Array.isArray(list) ? list : []).map((it) => it?.id).filter(Boolean));
  let candidate = makeItemId(prefix, seed);
  while (existing.has(candidate)) {
    candidate = makeItemId(prefix, seed);
  }
  return candidate;
}

function explicitFailCountFromSummary(summary) {
  const src = typeof summary === 'string' ? summary : '';
  if (!src) return 0;
  const m = src.match(/^[#ℹ]\s*fail\s+(\d+)\s*$/im) || src.match(/\b(\d+)\s+fail(?:ed|ing)\b/i);
  return m ? Number(m[1]) : 0;
}

/**
 * Parse explicit pass/fail counts claimed by an agent in `slate_record` text or evidence.
 * Avoids false matches on version strings (`v1.2.3`), ordinal steps (`第 1 轮通过`), or dates.
 * @param {string} text
 * @returns {{ passed: number | null, failed: number | null }}
 */
function parseClaimedTestCounts(text) {
  const src = typeof text === 'string' ? text : '';
  if (!src) return { passed: null, failed: null };

  const passMatches = [];
  const failMatches = [];
  const pushNum = (arr, raw) => {
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 0) arr.push(n);
  };

  // Single left-to-right alternation prevents adjacent pairs (`3 passed 0 failed` or `pass 3 fail 0`) from consuming a neighbor's number.
  const enOptUnit = String.raw`(?:(?:test\s+cases?|cases?|specs?|assertions?|checks?|tests?)\s*)?`;
  const zhOptUnit = String.raw`(?:[项个条种]\s*)?(?:(?:测试\s*)?(?:用例|案例|断言|测试)\s*)?`;
  const zhConn = String.raw`(?:为|是|[:：=]|\s)*`;
  const tokenRe = new RegExp(
    [
      String.raw`(?<![.\d])(?<fracPass>\d+)\s*(?:\/|\bout\s+of\b|\bof\b)\s*\d+\s*${enOptUnit}(?:(?:have|has|were|are)\s+)?(?:passed|passing|pass(?![a-z])|${zhOptUnit}通过)`,
      String.raw`(?<![.\d])(?<fracFail>\d+)\s*(?:\/|\bout\s+of\b|\bof\b)\s*\d+\s*${enOptUnit}(?:(?:have|has|were|are)\s+)?(?:failed|failing|failures?|fail(?![a-z])|${zhOptUnit}(?:未通过|没通过|失败))`,
      String.raw`(?<![.\d-])(?<postPass>\d+)\s*(?:${enOptUnit}(?:(?:have|has|were|are)\s+)?(?:passed|passing|pass\b)|${zhOptUnit}通过)`,
      String.raw`\b(?:passed|passing|pass)\s*[:：=]?\s*(?<prePassEn>\d+)(?!\.\d)(?!\d)`,
      String.raw`(?:(?:测试)?通过数?|通过了|通过)${zhConn}(?<prePassZh>\d+)(?!\.\d)(?!\d)`,
      String.raw`(?<![.\d-])(?<postFail>\d+)\s*(?:${enOptUnit}(?:(?:have|has|were|are)\s+)?(?:failed|failing|failures?|fail\b)|${zhOptUnit}(?:未通过|没通过|失败))`,
      String.raw`\b(?:failed|failures?|fail)\s*[:：=]?\s*(?<preFailEn>\d+)(?!\.\d)(?!\d)`,
      String.raw`(?:(?:测试)?(?:未通过数?|没通过数?|失败数?)|未通过|没通过|失败了|失败)${zhConn}(?<preFailZh>\d+)(?!\.\d)(?!\d)`,
    ].join('|'),
    'gi',
  );

  const historicalMarkerRe = /(?:上次|上轮|上一轮|之前|此前|原本|原先|previous(?:ly)?|earlier|prior\s+(?:run|check)|last\s+(?:run|time)|originally|formerly|down\s+from|dropped\s+from)/i;
  for (const m of src.matchAll(tokenRe)) {
    const g = m.groups || {};
    const before = src.slice(Math.max(0, m.index - 16), m.index);
    const shortBefore = before.slice(-4);
    const clauseBefore = src.slice(Math.max(0, m.index - 80), m.index).replace(/^[\s\S]*[,;，；。\n]/, '');
    const clauseAfter = src.slice(m.index + m[0].length, m.index + m[0].length + 40).split(/[,;，；。\n]/)[0];
    const isHistoricalClause = historicalMarkerRe.test(clauseBefore) || /^\s*(?:previously|earlier|之前|此前|上次)/i.test(clauseAfter);
    if (g.fracPass !== undefined) {
      if (!isHistoricalClause) pushNum(passMatches, g.fracPass);
    } else if (g.fracFail !== undefined) {
      if (!isHistoricalClause) pushNum(failMatches, g.fracFail);
    } else if (g.postPass !== undefined) {
      if (!isHistoricalClause && !/(?:第\s*|v\s*|[.\d])$/i.test(shortBefore)) pushNum(passMatches, g.postPass);
    } else if (g.prePassEn !== undefined) {
      if (!isHistoricalClause) pushNum(passMatches, g.prePassEn);
    } else if (g.prePassZh !== undefined) {
      if (!isHistoricalClause) pushNum(passMatches, g.prePassZh);
    } else if (g.postFail !== undefined) {
      const isFailingFixProse = /(?:failing|failures?|fail)\b/i.test(m[0]) && /\b(?:fix(?:ed|ing)?|resolv(?:e|ed|ing)|repair(?:ed|ing)?)\s*$/i.test(before);
      if (!isHistoricalClause && !isFailingFixProse && !/(?:第\s*|v\s*|[.\d])$/i.test(shortBefore)) pushNum(failMatches, g.postFail);
    } else if (g.preFailEn !== undefined) {
      if (!isHistoricalClause) pushNum(failMatches, g.preFailEn);
    } else if (g.preFailZh !== undefined) {
      if (!isHistoricalClause) pushNum(failMatches, g.preFailZh);
    }
  }

  return {
    passed: passMatches.length > 0 ? Math.max(...passMatches) : null,
    failed: failMatches.length > 0 ? Math.max(...failMatches) : null,
  };
}

function mergeClaimedTestCounts(...parts) {
  let passed = null;
  let failed = null;
  const suiteSegRe = /(?:^|[;|,]\s*)\s*(?:test\s+suites?|suites?|test\s+files?|snapshots?)\s*(?::|\s{2,})(?:(?!(?:[;|]\s*|\s*,\s*(?:tests?|test\s+cases?|specs?)\s*(?::|\s{2,}))).)*/gi;
  for (const part of parts) {
    if (typeof part !== 'string' || !part) continue;
    for (const rawLine of part.split(/\r?\n/)) {
      // Preserve suite/snapshot failures while stripping suite/snapshot summary counts, stopping before same-line `Tests:` segments.
      for (const seg of rawLine.matchAll(suiteSegRe)) {
        const sc = parseClaimedTestCounts(seg[0]);
        if (sc.failed !== null) failed = failed === null ? sc.failed : Math.max(failed, sc.failed);
      }
      const line = rawLine.replace(suiteSegRe, '');
      const c = parseClaimedTestCounts(line);
      if (c.passed !== null) passed = passed === null ? c.passed : Math.max(passed, c.passed);
      if (c.failed !== null) failed = failed === null ? c.failed : Math.max(failed, c.failed);
    }
  }
  return { passed, failed };
}

function hostTestEvidence(rec) {
  const list = Array.isArray(rec?.evidence) ? rec.evidence : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const ev = list[i];
    if (!ev || typeof ev !== 'object' || ev.interesting === false) continue;
    const hasCounts = ev.counts && Number.isInteger(ev.counts.passed);
    const hasExplicitExit = typeof ev.exitCode === 'number' && Number.isFinite(ev.exitCode);
    const explicitFail = Number.isInteger(ev.counts?.failed)
      ? ev.counts.failed
      : explicitFailCountFromSummary(ev.summary);
    const failedStatus = ev.status === 'failed' || (hasExplicitExit && ev.exitCode !== 0) || explicitFail > 0;
    if (failedStatus) {
      const passed = hasCounts ? ev.counts.passed : null;
      const total = hasCounts && Number.isInteger(ev.counts.total) ? ev.counts.total : passed;
      const exitCode = hasExplicitExit ? ev.exitCode : 1;
      const failed = Math.max(1, explicitFail);
      return {
        passed,
        total,
        failed,
        exitCode,
        status: 'failed',
        source: 'session-evidence',
        evidenceId: typeof ev.id === 'string' ? ev.id : '',
      };
    }
    if (hasCounts) {
      const passed = ev.counts.passed;
      const total = Number.isInteger(ev.counts.total) ? ev.counts.total : passed;
      const exitCode = hasExplicitExit ? ev.exitCode : 0;
      return {
        passed,
        total,
        failed: 0,
        exitCode,
        status: 'passed',
        source: 'session-evidence',
        evidenceId: typeof ev.id === 'string' ? ev.id : '',
      };
    }
    const checkKind = (ev.checkKind === 'test' || ev.checkKind === 'check')
      ? ev.checkKind
      : classifyCheckKind(String(ev.command || ''));
    const isTestWithoutCounts = !ev.command || checkKind === 'test';
    if (isTestWithoutCounts && (ev.status === 'passed' || (hasExplicitExit && ev.exitCode === 0))) {
      return {
        passed: null,
        total: null,
        failed: 0,
        exitCode: hasExplicitExit ? ev.exitCode : 0,
        status: 'passed-no-counts',
        source: 'session-evidence',
        evidenceId: typeof ev.id === 'string' ? ev.id : '',
      };
    }
  }
  return null;
}

function isCleanPassCounts(counts) {
  return Boolean(
    counts
    && counts.status === 'passed'
    && Number.isInteger(counts.passed)
    && (counts.failed ?? 0) === 0
    && (counts.exitCode ?? 0) === 0,
  );
}

async function resolveProjectForExec(exec, { identity, index }) {
  const session = exec?.agent?.session || null;
  const sessionId = typeof session?.id === 'string' && session.id.trim()
    ? session.id.trim()
    : (typeof exec?.agent?.id === 'string' ? exec.agent.id.trim() : '');
  const rec = sessionId && index ? index.get(sessionId) : null;
  const cwd = (typeof session?.cwd === 'string' && session.cwd.trim())
    ? session.cwd.trim()
    : (rec?.cwd || '');

  let projectId = rec?.projectId && rec.projectId !== UNASSIGNED_ID ? rec.projectId : '';
  let aliases = [];
  let name = '';
  let roots = cwd ? identity?.rootsOf?.(cwd) : null;
  if (cwd || sessionId) {
    const resolved = await identity?.resolveCwd?.(cwd, { session, sessionId }).catch(() => null);
    roots = roots || (cwd ? identity?.rootsOf?.(cwd) : null);
    if (resolved?.projectId && resolved.projectId !== UNASSIGNED_ID) {
      projectId = resolved.projectId;
      aliases = resolved.aliases || [];
      name = resolved.name || '';
    }
  }
  if (!projectId || projectId === UNASSIGNED_ID) {
    return { ok: false, sessionId, rec, error: 'Unable to determine a project workspace for this session.' };
  }
  const repoRoot = resolveWorkspaceRepoRoot({ cwd, roots });
  return { ok: true, projectId, aliases, name, sessionId, rec, repoRoot };
}

/**
 * Create the static `[slate_propose, slate_record]` tool definitions.
 * @param {{
 *   ctx: object,
 *   managedStore: ReturnType<import('./managed-store.js').createManagedDocStore>,
 *   userMessageCache: ReturnType<import('./user-messages.js').createUserMessageCache>,
 *   identity: ReturnType<import('../identity.js').createIdentityResolver>,
 *   index: ReturnType<import('../tracker.js').createSessionIndex>,
 *   getSettings: () => object,
 *   onMutation?: (projectId: string) => void,
 *   now?: () => number,
 * }} deps
 */
export function createWriteTools(deps) {
  const { ctx, managedStore, userMessageCache, identity, index, getSettings } = deps;
  const onMutation = typeof deps.onMutation === 'function' ? deps.onMutation : () => {};
  const now = typeof deps.now === 'function' ? deps.now : Date.now;

  async function runPropose(args, exec) {
    const section = typeof args?.section === 'string' ? args.section.trim() : '';
    const action = typeof args?.action === 'string' && args.action.trim() ? args.action.trim() : 'add';
    if (!PROPOSE_SECTIONS.has(section)) {
      return 'slate_propose rejected: section must be one of spec, context, or decision.';
    }
    if (!PROPOSE_ACTIONS.has(action)) {
      return 'slate_propose rejected: action must be one of add, update, or supersede.';
    }
    const cleanText = sanitizeExportText(args?.text ?? '', 400);
    if (!cleanText && action !== 'supersede') {
      return 'slate_propose rejected: text must be non-empty.';
    }

    const target = await resolveProjectForExec(exec, { identity, index });
    if (!target.ok) return `slate_propose failed: ${target.error}`;
    const { projectId, aliases, name, sessionId, rec, repoRoot } = target;

    const explicitId = typeof args?.id === 'string' && args.id.trim() ? args.id.trim() : '';
    if (explicitId && !SAFE_ID_RE.test(explicitId)) {
      return 'slate_propose rejected: invalid id format.';
    }
    if (action === 'update' && !explicitId) {
      return `slate_propose failed: id is required for ${section} update.`;
    }

    const replacementSummary = sanitizeExportText(args?.replacementSummary ?? cleanText, 300);
    const quote = typeof args?.quote === 'string' ? args.quote.trim() : '';
    const userMessageId = typeof args?.userMessageId === 'string' ? args.userMessageId.trim() : '';
    const createsOrModifiesDecision = section === 'decision'
      && (action === 'add' || action === 'update' || (action === 'supersede' && Boolean(replacementSummary)));
    const needsQuote = section === 'spec' || createsOrModifiesDecision;

    let quoteCheck = { ok: false, matchedMessageId: null };
    if (needsQuote || quote || userMessageId) {
      quoteCheck = await userMessageCache.verify(sessionId, {
        quote,
        userMessageId,
        logPath: rec?.logPath || null,
      });
      if (needsQuote && !quoteCheck.ok) {
        return JSON.stringify({
          ok: false,
          blocked: true,
          reason: quoteCheck.reason || 'quote-not-found',
          message: `${section} updates require an exact or whitespace-matched quote from a real user message. Ask the user to confirm or provide the verbatim quote / userMessageId.`,
        });
      }
    }

    const expectedPassCount = Number.isInteger(args?.expectedPassCount) && args.expectedPassCount >= 0
      ? args.expectedPassCount
      : null;
    if (args?.expectedPassCount !== undefined && expectedPassCount === null) {
      return 'slate_propose rejected: expectedPassCount must be a non-negative integer.';
    }
    const keywords = Array.isArray(args?.keywords)
      ? [...new Set(args.keywords.map((k) => sanitizeExportText(k, 40)).filter(Boolean))].slice(0, 8)
      : undefined;

    const tx = await managedStore.transactDocEdit(projectId, ({ doc, meta, expectedPassCount: currentExpected, now: t }) => {
      if (section === 'context' && expectedPassCount !== null && currentExpected !== null && expectedPassCount < currentExpected) {
        return {
          ok: false,
          blocked: true,
          reason: 'cannot-lower-expected-pass-count',
          expectedPassCount: currentExpected,
          message: `Cannot lower expectedPassCount from ${currentExpected} to ${expectedPassCount} via slate_propose.`,
        };
      }

      const list = Array.isArray(doc[section]) ? doc[section] : [];
      const beforeSeg = readDocSegment(doc, section);
      const idPrefix = section === 'decision' ? 'dec' : (section === 'spec' ? 'sp' : 'ctx');
      let itemId = allocateUniqueId(idPrefix, `${projectId}:${section}:${cleanText}:${t}`, list);
      let supersededOldSummary = '';
      let supersededEvent = null;
      let delLines = [];
      let addLines = [];

      if (action === 'supersede') {
        let idx = -1;
        if (explicitId) {
          const matches = [];
          for (let i = 0; i < list.length; i += 1) {
            if (list[i] && list[i].id === explicitId) matches.push(i);
          }
          if (matches.length > 1) {
            return {
              ok: false,
              errorText: `slate_propose failed: ambiguous duplicate id ${explicitId} in ${section} for supersede.`,
            };
          }
          idx = matches.length === 1 ? matches[0] : -1;
        } else {
          idx = list.findLastIndex((it) => it && it.status !== 'superseded');
        }
        if (idx < 0) {
          return {
            ok: false,
            errorText: `slate_propose failed: target item not found in ${section} for supersede.`,
          };
        }
        const targetItem = list[idx];
        const actualTargetId = targetItem.id;
        if (!actualTargetId || list.filter((it) => it && it.id === actualTargetId).length !== 1) {
          return {
            ok: false,
            errorText: `slate_propose failed: ambiguous or missing target id for ${section} supersede.`,
          };
        }
        if (targetItem.status === 'superseded') {
          const activeIds = list
            .filter((it) => it && it.status !== 'superseded' && it.id)
            .slice(-5)
            .map((it) => it.id);
          const hint = activeIds.length > 0 ? ` Active ${section} ids: ${activeIds.join(', ')}.` : '';
          return {
            ok: false,
            blocked: true,
            reason: 'already-superseded',
            message: `Blocked ${section} supersede: target ${actualTargetId} is already superseded.${hint}`,
          };
        }
        itemId = actualTargetId;
        supersededOldSummary = targetItem.text;
        const willCreateReplacement = Boolean(replacementSummary && replacementSummary !== targetItem.text);
        const repId = willCreateReplacement
          ? allocateUniqueId('dec', `${projectId}:rep:${replacementSummary}:${t}`, list)
          : null;
        list[idx] = {
          ...targetItem,
          status: 'superseded',
          supersededAt: t,
          updatedAt: t,
          ...(repId ? { supersededBy: repId } : {}),
        };
        delLines = [sanitizeExportText(targetItem.text, 200)];
        if (willCreateReplacement && repId) {
          list.push({
            id: repId,
            text: replacementSummary,
            source: quoteCheck.ok ? 'user-quote' : 'agent',
            status: 'active',
            createdAt: t,
            updatedAt: t,
            ...(quote ? { quote: sanitizeExportText(quote, 300) } : {}),
            ...(quoteCheck.matchedMessageId ? { userMessageId: quoteCheck.matchedMessageId } : {}),
            ...(sessionId ? { sessionId } : {}),
          });
          addLines = [sanitizeExportText(replacementSummary, 200)];
        }
        if (section === 'decision') {
          supersededEvent = {
            projectId,
            decisionId: actualTargetId,
            oldSummary: supersededOldSummary,
            replacementSummary: willCreateReplacement ? replacementSummary : '',
            ...(keywords ? { keywords } : {}),
          };
        }
      } else if (action === 'update') {
        const matches = [];
        for (let i = 0; i < list.length; i += 1) {
          if (list[i] && list[i].id === explicitId) matches.push(i);
        }
        if (matches.length !== 1) {
          return {
            ok: false,
            errorText: matches.length > 1
              ? `slate_propose failed: ambiguous duplicate id ${explicitId} in ${section} for update.`
              : `slate_propose failed: target item ${explicitId} not found in ${section} for update.`,
          };
        }
        const idx = matches[0];
        itemId = list[idx].id;
        delLines = [sanitizeExportText(list[idx].text, 200)];
        const prevItem = list[idx];
        const nextItem = {
          ...prevItem,
          text: cleanText,
          updatedAt: t,
        };
        if (quoteCheck.ok) {
          nextItem.source = 'user-quote';
          if (quote) nextItem.quote = sanitizeExportText(quote, 300);
          else delete nextItem.quote;
          if (quoteCheck.matchedMessageId) nextItem.userMessageId = quoteCheck.matchedMessageId;
        } else if (cleanText !== prevItem.text) {
          // Never preserve stale user quote attribution onto rewritten content without fresh verification.
          nextItem.source = section === 'context' ? 'code-usage' : 'agent';
          delete nextItem.quote;
          delete nextItem.userMessageId;
        }
        list[idx] = nextItem;
        addLines = [sanitizeExportText(cleanText, 200)];
      } else {
        list.push({
          id: itemId,
          text: cleanText,
          source: quoteCheck.ok ? 'user-quote' : (section === 'context' ? 'code-usage' : 'agent'),
          status: 'active',
          createdAt: t,
          updatedAt: t,
          ...(quote ? { quote: sanitizeExportText(quote, 300) } : {}),
          ...(quoteCheck.matchedMessageId ? { userMessageId: quoteCheck.matchedMessageId } : {}),
          ...(sessionId ? { sessionId } : {}),
        });
        addLines = [sanitizeExportText(cleanText, 200)];
      }

      if (delLines.length === 0 && addLines.length === 0) {
        const afterSeg = readDocSegment(doc, section);
        delLines = beforeSeg
          .filter((b) => !afterSeg.some((a) => a.id === b.id && a.text === b.text && a.status === b.status))
          .map((b) => sanitizeExportText(b.text, 200));
        addLines = afterSeg
          .filter((a) => !beforeSeg.some((b) => b.id === a.id && b.text === a.text && b.status === a.status))
          .map((a) => sanitizeExportText(a.text, 200));
      }

      const summary = action === 'supersede' && replacementSummary && supersededOldSummary && replacementSummary !== supersededOldSummary
        ? sanitizeExportText(`${action} ${section}: ${sanitizeExportText(supersededOldSummary, 40)} → ${sanitizeExportText(replacementSummary, 55)}`, 110)
        : `${action} ${section}: ${sanitizeExportText(
          action === 'supersede'
            ? (replacementSummary || supersededOldSummary || cleanText)
            : (cleanText || supersededOldSummary),
          100,
        )}`;
      const fallbackAutonomy = getSettings?.()?.autonomyLevel || 'default';
      const autonomy = meta.autonomy || fallbackAutonomy;
      const editMeta = {
        targetPath: section,
        op: `${action}:${section}`,
        sessionId,
        source: 'agent',
        sourceKind: quoteCheck.ok ? 'user-quote' : 'code-usage',
        sourceRef: quoteCheck.matchedMessageId || sessionId || '',
        quote: quote ? sanitizeExportText(quote, 300) : '',
        userMessageId: quoteCheck.matchedMessageId || null,
        summary,
        note: summary,
        delLines,
        addLines,
        aliases,
        name,
        ...(repoRoot ? { repoRoot } : {}),
        ...(supersededEvent ? { supersededEvent } : {}),
        ...(section === 'context' && expectedPassCount !== null ? { expectedPassCount } : {}),
      };

      return {
        ok: true,
        mode: autonomy === 'confirm' ? 'pending' : 'apply',
        targetPath: section,
        doc,
        ...(repoRoot ? { repoRoot } : {}),
        editMeta,
        itemId,
      };
    });

    if (!tx.ok) {
      if (tx.blocked) {
        return JSON.stringify({
          ok: false,
          blocked: true,
          reason: tx.reason,
          ...(tx.expectedPassCount !== undefined ? { expectedPassCount: tx.expectedPassCount } : {}),
          message: tx.message,
        });
      }
      return tx.errorText || `slate_propose failed: ${tx.reason || 'aborted'}`;
    }

    if (tx.status === 'pending') {
      onMutation(projectId);
      return JSON.stringify({
        ok: true,
        status: 'pending',
        editId: tx.edit.id,
        projectId,
        section,
        message: 'Queued pending user confirmation in Slate popover.',
      });
    }

    if (tx.edit?.supersededEvent) {
      const eventAt = tx.edit.at || now();
      const emitted = emitDecisionSuperseded(ctx, { ...tx.edit.supersededEvent, at: eventAt }, eventAt);
      if (emitted === true && typeof managedStore.recordTrioStat === 'function') {
        await managedStore.recordTrioStat(projectId, 'supersededSyncedCount', 1);
      }
    }
    onMutation(projectId);
    return JSON.stringify({
      ok: true,
      status: 'applied',
      editId: tx.edit?.id || null,
      projectId,
      section,
      itemId: tx.itemId || tx.edit?.supersededEvent?.decisionId || explicitId || null,
      ...(quoteCheck.matchedMessageId ? { matchedMessageId: quoteCheck.matchedMessageId } : {}),
    });
  }

  async function runRecord(args, exec) {
    const cleanText = sanitizeExportText(args?.text ?? '', 400);
    if (!cleanText) {
      return 'slate_record rejected: text must be non-empty.';
    }
    const target = await resolveProjectForExec(exec, { identity, index });
    if (!target.ok) return `slate_record failed: ${target.error}`;
    const { projectId, aliases, name, sessionId, rec, repoRoot } = target;

    const evidenceRaw = typeof args?.evidence === 'string' ? args.evidence : '';
    const cleanEvidence = sanitizeExportText(evidenceRaw, 300);
    const completed = args?.completed === true;
    const counts = hostTestEvidence(rec);
    const hasPassingEvidence = isCleanPassCounts(counts);
    const claimed = mergeClaimedTestCounts(args?.text, args?.evidence);

    const tx = await managedStore.transactDocEdit(projectId, ({ doc, meta, expectedPassCount, now: t }) => {
      if (completed) {
        if (!isCleanPassCounts(counts)) {
          if (counts && Number.isInteger(counts.passed) && expectedPassCount !== null && expectedPassCount > 0 && counts.passed < expectedPassCount) {
            return {
              ok: false,
              blocked: true,
              reason: 'test-count-regressed',
              expectedPassCount,
              observedPassed: counts.passed,
              message: `Blocked completion record: observed ${counts.passed} passing tests, below expected count ${expectedPassCount}. Run full verification before marking complete.`,
            };
          }
          if (counts && (counts.status === 'failed' || (counts.failed ?? 0) > 0 || (counts.exitCode ?? 0) !== 0)) {
            return {
              ok: false,
              blocked: true,
              reason: 'tests-failing',
              ...(expectedPassCount !== null ? { expectedPassCount } : {}),
              ...(Number.isInteger(counts.passed) ? { observedPassed: counts.passed } : {}),
              message: `Blocked completion record: verification still shows failing run (exit ${counts.exitCode ?? 1}, failed ${counts.failed ?? 1}).`,
            };
          }
          if (claimed.passed !== null && expectedPassCount !== null && expectedPassCount > 0 && claimed.passed < expectedPassCount) {
            return {
              ok: false,
              blocked: true,
              reason: 'test-count-regressed',
              expectedPassCount,
              observedPassed: claimed.passed,
              message: `Blocked completion record: claimed ${claimed.passed} passing tests, below expected count ${expectedPassCount}. Run full verification before marking complete.`,
            };
          }
          if (claimed.failed !== null && claimed.failed > 0) {
            return {
              ok: false,
              blocked: true,
              reason: 'tests-failing',
              ...(expectedPassCount !== null ? { expectedPassCount } : {}),
              message: `Blocked completion record: text/evidence claims ${claimed.failed} failing tests.`,
            };
          }
          return {
            ok: false,
            blocked: true,
            reason: 'missing-passing-evidence',
            ...(expectedPassCount !== null ? { expectedPassCount } : {}),
            message: expectedPassCount !== null && expectedPassCount > 0
              ? `Blocked completion record: no clean passing verification run matching expected ${expectedPassCount} passes.`
              : 'Blocked completion record: no clean passing host test evidence with pass counts recorded in this session.',
          };
        }
        if (expectedPassCount !== null && expectedPassCount > 0 && counts.passed < expectedPassCount) {
          return {
            ok: false,
            blocked: true,
            reason: 'test-count-regressed',
            expectedPassCount,
            observedPassed: counts.passed,
            message: `Blocked completion record: observed ${counts.passed} passing tests, below expected count ${expectedPassCount}. Run full verification before marking complete.`,
          };
        }
        if (claimed.failed !== null && claimed.failed > 0) {
          return {
            ok: false,
            blocked: true,
            reason: 'tests-failing',
            ...(expectedPassCount !== null ? { expectedPassCount } : {}),
            ...(Number.isInteger(counts.passed) ? { observedPassed: counts.passed } : {}),
            message: `Blocked completion record: text/evidence claims ${claimed.failed} failing tests.`,
          };
        }
      }

      if (claimed.passed !== null && expectedPassCount !== null && expectedPassCount > 0 && claimed.passed < expectedPassCount) {
        const isMatchingFailingWip = !completed
          && counts?.status === 'failed'
          && Number.isInteger(counts.passed)
          && counts.passed === claimed.passed;
        if (!isMatchingFailingWip) {
          return {
            ok: false,
            blocked: true,
            reason: 'test-count-regressed',
            expectedPassCount,
            observedPassed: claimed.passed,
            message: `Blocked progress record: claimed ${claimed.passed} passing tests, below expected count ${expectedPassCount}. Run full verification before recording progress.`,
          };
        }
      }

      const itemId = allocateUniqueId('pr', `${projectId}:progress:${cleanText}:${t}`, doc.progress);
      const nextExpected = isCleanPassCounts(counts)
        ? Math.max(expectedPassCount || 0, counts.passed)
        : expectedPassCount;
      const hasHostEvidence = Boolean(counts && counts.source === 'session-evidence');
      const hostEvidenceRef = hasHostEvidence
        ? (counts.evidenceId
          ? `host-ev:${counts.evidenceId}:${counts.status}:${counts.passed ?? 'n/a'}`
          : `host-tests:${counts.status}:${counts.passed ?? 'n/a'}`)
        : '';
      const entryText = hasHostEvidence
        ? (Number.isInteger(counts.passed)
          ? `${cleanText} (${counts.passed}/${counts.total ?? counts.passed} passed)`
          : `${cleanText} (${counts.status})`)
        : (cleanEvidence ? `${cleanText} (${cleanEvidence})` : cleanText);
      const recordSource = hasHostEvidence
        ? 'evidence'
        : (cleanEvidence ? 'agent-note' : 'agent');
      const sourceRef = hasHostEvidence ? hostEvidenceRef : (sessionId || '');
      doc.progress.push({
        id: itemId,
        text: entryText,
        source: recordSource,
        status: 'active',
        createdAt: t,
        updatedAt: t,
        ...(sessionId ? { sessionId } : {}),
      });

      const fallbackAutonomy = getSettings?.()?.autonomyLevel || 'default';
      const autonomy = meta.autonomy || fallbackAutonomy;
      const editMeta = {
        targetPath: 'progress',
        op: completed ? 'record:complete' : 'record:progress',
        sessionId,
        source: 'agent',
        sourceKind: recordSource,
        sourceRef,
        summary: sanitizeExportText(cleanText, 100),
        note: cleanEvidence ? `${cleanText} | agent note: ${cleanEvidence}` : cleanText,
        delLines: [],
        addLines: [sanitizeExportText(entryText, 200)],
        aliases,
        name,
        ...(repoRoot ? { repoRoot } : {}),
        ...(Number.isInteger(counts?.passed) ? { observedPassed: counts.passed } : {}),
        hasPassingEvidence,
        ...(nextExpected !== null ? { expectedPassCount: nextExpected } : {}),
      };

      return {
        ok: true,
        mode: autonomy === 'confirm' ? 'pending' : 'apply',
        targetPath: 'progress',
        doc,
        ...(repoRoot ? { repoRoot } : {}),
        editMeta,
        itemId,
      };
    });

    if (!tx.ok) {
      if (tx.blocked) {
        return JSON.stringify({
          ok: false,
          blocked: true,
          reason: tx.reason,
          ...(tx.expectedPassCount !== undefined ? { expectedPassCount: tx.expectedPassCount } : {}),
          ...(tx.observedPassed !== undefined ? { observedPassed: tx.observedPassed } : {}),
          message: tx.message,
        });
      }
      return tx.errorText || `slate_record failed: ${tx.reason || 'aborted'}`;
    }

    if (tx.status === 'pending') {
      onMutation(projectId);
      return JSON.stringify({
        ok: true,
        status: 'pending',
        editId: tx.edit.id,
        projectId,
        message: 'Progress record queued pending user confirmation.',
      });
    }

    onMutation(projectId);
    const added = tx.doc?.progress?.[tx.doc.progress.length - 1];
    return JSON.stringify({
      ok: true,
      status: 'applied',
      editId: tx.edit?.id || null,
      projectId,
      itemId: added?.id || null,
      expectedPassCount: tx.meta.expectedPassCount,
    });
  }

  async function runInit(args, exec) {
    const step = args?.step === 'scan' ? 'scan' : 'apply';
    const progressStrategy = args?.progressStrategy === 'migrate-to-docs' ? 'migrate-to-docs' : 'keep-root';
    const agentsPolicy = args?.agentsPolicy === 'append-pointer' ? 'append-pointer' : 'untouched';
    const existingDocsPolicy = args?.existingDocsPolicy === 'overwrite' ? 'overwrite' : 'merge';
    const target = await resolveProjectForExec(exec, { identity, index });
    if (!target.ok) return JSON.stringify({ ok: false, reason: 'missing-workspace', message: target.error });
    const { projectId, aliases, name, repoRoot } = target;
    if (!repoRoot) {
      return JSON.stringify({ ok: false, reason: 'missing-repo-root', message: 'Unable to resolve repository root for this workspace.' });
    }

    if (step === 'scan') {
      const inspected = await managedStore.inspectRepoInit(projectId, repoRoot, {
        progressStrategy,
        agentsPolicy,
        existingDocsPolicy,
        issueToken: false,
      });
      if (!inspected.ok) {
        return JSON.stringify({ ok: false, reason: inspected.reason || 'scan-failed' });
      }
      return JSON.stringify({
        ok: true,
        step: 'scan',
        projectId: inspected.projectId,
        draftDigest: inspected.draftDigest,
        scan: inspected.scan,
        conflicts: inspected.conflicts,
        estimate: inspected.estimate,
        paths: inspected.paths,
        sections: inspected.sections.map((s) => ({ key: s.key, relPath: s.relPath, count: s.count })),
        requiresConfirmationToken: true,
        message: 'Scan complete without writing files. Ask the user to confirm in the Slate docs init modal to obtain a one-time initToken before applying.',
      });
    }

    const initToken = typeof args?.initToken === 'string' ? args.initToken.trim() : '';
    if (!initToken) {
      return JSON.stringify({
        ok: false,
        blocked: true,
        reason: 'init-token-required',
        message: 'slate_init write requires a one-time initToken issued by the user confirmation flow in Slate.',
      });
    }

    const committed = await managedStore.commitRepoInit(projectId, {
      initToken,
      repoRoot,
      ...(args?.progressStrategy !== undefined ? { progressStrategy } : {}),
      ...(args?.agentsPolicy !== undefined ? { agentsPolicy } : {}),
      ...(args?.existingDocsPolicy !== undefined ? { existingDocsPolicy } : {}),
      ...(typeof args?.draftDigest === 'string' && args.draftDigest.trim() ? { draftDigest: args.draftDigest.trim() } : {}),
      aliases,
      name,
    });
    if (!committed.ok) {
      return JSON.stringify({
        ok: false,
        blocked: Boolean(committed.blocked),
        reason: committed.reason || 'init-failed',
        message: 'slate_init apply was blocked.',
      });
    }
    onMutation(projectId);
    return JSON.stringify({
      ok: true,
      step: 'apply',
      projectId: committed.projectId,
      writtenFiles: committed.writtenFiles,
      paths: committed.paths,
      openQuestions: committed.openQuestions,
      gitCommitted: false,
    });
  }

  return [
    {
      name: 'slate_propose',
      description: 'Update Slate managed project spec, context, or decisions. Spec and new decision updates require a real quote from the user in this session (matched deterministically via userMessageId or quote). Writes to Slate storage and syncs repo docs/ when docs/.slate.json exists.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          section: { type: 'string', enum: ['spec', 'context', 'decision'], description: 'Target document section.' },
          action: { type: 'string', enum: ['add', 'update', 'supersede'], description: 'Operation (default add).' },
          id: { type: 'string', description: 'Optional existing item id for update or supersede.' },
          text: { type: 'string', description: 'Concise statement to record.' },
          quote: { type: 'string', description: 'Verbatim quote from a recent user message (required for spec and new decisions).' },
          userMessageId: { type: 'string', description: 'Optional user message id carrying the quote.' },
          replacementSummary: { type: 'string', description: 'Replacement decision text when superseding.' },
          keywords: { type: 'array', items: { type: 'string' }, description: 'Keywords for superseded decision sync.' },
          expectedPassCount: { type: 'number', description: 'Optional expected passing test count for context section.' },
        },
        required: ['section', 'text'],
      },
      output: textOutput,
      isConcurrencySafe: () => false,
      execute: (args, exec) => runPropose(args, exec).catch((err) => `slate_propose failed: ${sanitizeExportText(err?.code || err?.message || 'error', 120)}`),
    },
    {
      name: 'slate_record',
      description: 'Record project progress or milestone completion with execution/test/archive evidence in Slate storage and synced repo docs/. Blocks completion when test pass count drops below the project expectedPassCount.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string', description: 'Concise summary of progress or completed work.' },
          evidence: { type: 'string', description: 'Verification summary, exit status, test counts, or strata://archive/... ref.' },
          completed: { type: 'boolean', description: 'True when claiming task/stage completion.' },
        },
        required: ['text'],
      },
      output: textOutput,
      isConcurrencySafe: () => false,
      execute: (args, exec) => runRecord(args, exec).catch((err) => `slate_record failed: ${sanitizeExportText(err?.code || err?.message || 'error', 120)}`),
    },
    {
      name: 'slate_init',
      description: 'Scan or initialize repository docs/.slate.json and Markdown files (SPEC/CONTEXT/PROGRESS/ADR/RULES). Read-only scan works directly; writing files requires a one-time initToken confirmed by the user and never commits git changes.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          step: { type: 'string', enum: ['scan', 'apply'], description: 'Use scan for read-only Steps 1-4 preview, apply for Step 5 write.' },
          initToken: { type: 'string', description: 'One-time confirmation token issued after user preview confirmation.' },
          progressStrategy: { type: 'string', enum: ['keep-root', 'migrate-to-docs'], description: 'How to handle existing root PROGRESS.md.' },
          agentsPolicy: { type: 'string', enum: ['untouched', 'append-pointer'], description: 'Keep AGENTS.md/CLAUDE.md untouched by default or append a one-line pointer.' },
          existingDocsPolicy: { type: 'string', enum: ['merge', 'overwrite'], description: 'Merge existing repository Markdown content by default or explicitly overwrite.' },
          draftDigest: { type: 'string', description: 'Optional digest matching the inspected preview.' },
        },
      },
      output: textOutput,
      isConcurrencySafe: () => false,
      execute: (args, exec) => runInit(args, exec).catch((err) => JSON.stringify({
        ok: false,
        reason: typeof err?.code === 'string' && /^[A-Za-z0-9/_-]{1,64}$/.test(err.code) ? err.code : 'slate-init-error',
        message: 'slate_init failed due to a workspace error.',
      })),
    },
  ];
}

/** Register the static `[slate_propose, slate_record, slate_init]` tool tuple on a context that has `tools`. */
export function mountWriteTools(ctx, deps) {
  if (!ctx?.tools || typeof ctx.tools.register !== 'function') return () => {};
  const tools = createWriteTools({ ctx, ...deps });
  const disposers = tools.map((tool) => ctx.tools.register(tool));
  return () => {
    for (const dispose of disposers) {
      try {
        dispose?.();
      } catch {
        // ignore dispose error
      }
    }
  };
}
