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
import { parseTestCounts } from '../evidence.js';
import { emitDecisionSuperseded, sanitizeExportText } from '../slate-context.js';
import { UNASSIGNED_ID } from '../identity.js';
import { readDocSegment } from './undo.js';

export const SLATE_TOOL_NAMES = Object.freeze(['slate_propose', 'slate_record']);
const PROPOSE_SECTIONS = new Set(['spec', 'context', 'decision']);
const PROPOSE_ACTIONS = new Set(['add', 'update', 'supersede']);

const textOutput = {
  schema: { type: 'string' },
  render(_args, value) {
    return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }];
  },
};

function makeItemId(prefix, seed) {
  return `${prefix}_${createHash('sha256').update(seed).digest('hex').slice(0, 10)}`;
}

function parseRawEvidence(rawEvidence) {
  const src = typeof rawEvidence === 'string' ? rawEvidence : '';
  if (!src.trim()) return null;
  const counts = parseTestCounts(src);
  const exitMatch = src.match(/\[exit code:\s*(-?\d+)\]/i);
  const explicitExit = exitMatch ? Number(exitMatch[1]) : null;
  const failMatch = src.match(/^[#ℹ]\s*fail\s+(\d+)\s*$/im)
    || src.match(/\b(\d+)\s+fail(?:ed|ing)\b/i);
  const explicitFail = failMatch ? Number(failMatch[1]) : null;
  const passed = counts && Number.isInteger(counts.passed) ? counts.passed : null;
  const total = counts && Number.isInteger(counts.total) ? counts.total : null;
  if (passed === null && explicitExit === null && explicitFail === null) return null;
  const failed = explicitFail !== null
    ? explicitFail
    : (passed !== null && total !== null ? Math.max(0, total - passed) : 0);
  const exitCode = explicitExit !== null ? explicitExit : (failed > 0 ? 1 : 0);
  const status = (exitCode !== 0 || failed > 0) ? 'failed' : (passed !== null ? 'passed' : 'unknown');
  return { passed, total, failed, exitCode, status, source: 'evidence' };
}

function effectiveEvidenceCounts(rawEvidence, rec) {
  const list = Array.isArray(rec?.evidence) ? rec.evidence : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const ev = list[i];
    if (!ev || typeof ev !== 'object') continue;
    const hasCounts = ev.counts && Number.isInteger(ev.counts.passed);
    const failedStatus = ev.status === 'failed' || (typeof ev.exitCode === 'number' && ev.exitCode !== 0);
    if (hasCounts || failedStatus) {
      const passed = hasCounts ? ev.counts.passed : null;
      const total = hasCounts && Number.isInteger(ev.counts.total) ? ev.counts.total : passed;
      const exitCode = typeof ev.exitCode === 'number' ? ev.exitCode : (ev.status === 'failed' ? 1 : 0);
      const failed = failedStatus
        ? Math.max(1, total !== null && passed !== null ? Math.max(0, total - passed) : 1)
        : (total !== null && passed !== null ? Math.max(0, total - passed) : 0);
      const status = failedStatus || failed > 0 || exitCode !== 0 ? 'failed' : 'passed';
      return { passed, total, failed, exitCode, status, source: 'session-evidence' };
    }
  }
  return parseRawEvidence(rawEvidence);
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
  if (cwd || sessionId) {
    const resolved = await identity?.resolveCwd?.(cwd, { session, sessionId }).catch(() => null);
    if (resolved?.projectId && resolved.projectId !== UNASSIGNED_ID) {
      projectId = resolved.projectId;
      aliases = resolved.aliases || [];
      name = resolved.name || '';
    }
  }
  if (!projectId || projectId === UNASSIGNED_ID) {
    return { ok: false, sessionId, rec, error: 'Unable to determine a project workspace for this session.' };
  }
  return { ok: true, projectId, aliases, name, sessionId, rec };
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
    const { projectId, aliases, name, sessionId, rec } = target;

    const explicitId = typeof args?.id === 'string' && args.id.trim() ? args.id.trim() : '';
    if (action === 'update' && !explicitId) {
      return `slate_propose failed: id is required for ${section} update.`;
    }

    const replacementSummary = sanitizeExportText(args?.replacementSummary ?? cleanText, 300);
    const quote = typeof args?.quote === 'string' ? args.quote.trim() : '';
    const userMessageId = typeof args?.userMessageId === 'string' ? args.userMessageId.trim() : '';
    const createsNewActiveDecision = section === 'decision'
      && (action === 'add' || (action === 'supersede' && Boolean(replacementSummary)));
    const needsQuote = section === 'spec' || createsNewActiveDecision;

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
    const keywords = Array.isArray(args?.keywords) ? args.keywords : undefined;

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
      let itemId = explicitId || makeItemId(
        section === 'decision' ? 'dec' : (section === 'spec' ? 'sp' : 'ctx'),
        `${projectId}:${section}:${cleanText}:${t}`,
      );
      let supersededOldSummary = '';
      let supersededEvent = null;
      let delLines = [];
      let addLines = [];

      if (action === 'supersede') {
        const idx = explicitId
          ? list.findIndex((it) => it && it.id === explicitId)
          : list.findLastIndex((it) => it && it.status !== 'superseded');
        if (idx < 0) {
          return {
            ok: false,
            errorText: `slate_propose failed: target item not found in ${section} for supersede.`,
          };
        }
        const targetItem = list[idx];
        const actualTargetId = targetItem.id;
        itemId = actualTargetId;
        supersededOldSummary = targetItem.text;
        const willCreateReplacement = Boolean(replacementSummary && replacementSummary !== targetItem.text);
        const repId = willCreateReplacement
          ? makeItemId('dec', `${projectId}:rep:${replacementSummary}:${t}`)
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
        const idx = list.findIndex((it) => it && it.id === explicitId);
        if (idx < 0) {
          return {
            ok: false,
            errorText: `slate_propose failed: target item ${explicitId} not found in ${section} for update.`,
          };
        }
        delLines = [sanitizeExportText(list[idx].text, 200)];
        list[idx] = {
          ...list[idx],
          text: cleanText,
          source: quoteCheck.ok ? 'user-quote' : (list[idx].source || 'agent'),
          updatedAt: t,
          ...(quote ? { quote: sanitizeExportText(quote, 300) } : {}),
          ...(quoteCheck.matchedMessageId ? { userMessageId: quoteCheck.matchedMessageId } : {}),
        };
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

      const summary = `${action} ${section}: ${sanitizeExportText(cleanText || supersededOldSummary, 100)}`;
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
        ...(supersededEvent ? { supersededEvent } : {}),
        ...(section === 'context' && expectedPassCount !== null ? { expectedPassCount } : {}),
      };

      return {
        ok: true,
        mode: autonomy === 'confirm' ? 'pending' : 'apply',
        targetPath: section,
        doc,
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
      emitDecisionSuperseded(ctx, { ...tx.edit.supersededEvent, at: eventAt }, eventAt);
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
    const { projectId, aliases, name, sessionId, rec } = target;

    const evidenceRaw = typeof args?.evidence === 'string' ? args.evidence : '';
    const cleanEvidence = sanitizeExportText(evidenceRaw, 300);
    const completed = args?.completed === true;
    const counts = effectiveEvidenceCounts(evidenceRaw, rec);

    const tx = await managedStore.transactDocEdit(projectId, ({ doc, meta, expectedPassCount, now: t }) => {
      if (completed) {
        if (counts && (!isCleanPassCounts(counts))) {
          if (expectedPassCount !== null && expectedPassCount > 0 && Number.isInteger(counts.passed) && counts.passed < expectedPassCount) {
            return {
              ok: false,
              blocked: true,
              reason: 'test-count-regressed',
              expectedPassCount,
              observedPassed: counts.passed,
              message: `Blocked completion record: observed ${counts.passed} passing tests, below expected count ${expectedPassCount}. Run full verification before marking complete.`,
            };
          }
          return {
            ok: false,
            blocked: true,
            reason: 'tests-failing',
            ...(expectedPassCount !== null ? { expectedPassCount } : {}),
            ...(Number.isInteger(counts.passed) ? { observedPassed: counts.passed } : {}),
            message: `Blocked completion record: verification still shows failing run (exit ${counts.exitCode ?? 1}, failed ${counts.failed ?? 1}).`,
          };
        }
        if (expectedPassCount !== null && expectedPassCount > 0) {
          if (!counts || !Number.isInteger(counts.passed)) {
            return {
              ok: false,
              blocked: true,
              reason: 'missing-passing-evidence',
              expectedPassCount,
              message: `Blocked completion record: no clean passing verification run matching expected ${expectedPassCount} passes.`,
            };
          }
          if (counts.passed < expectedPassCount) {
            return {
              ok: false,
              blocked: true,
              reason: 'test-count-regressed',
              expectedPassCount,
              observedPassed: counts.passed,
              message: `Blocked completion record: observed ${counts.passed} passing tests, below expected count ${expectedPassCount}. Run full verification before marking complete.`,
            };
          }
        }
      }

      const itemId = makeItemId('pr', `${projectId}:progress:${cleanText}:${t}`);
      const nextExpected = isCleanPassCounts(counts)
        ? Math.max(expectedPassCount || 0, counts.passed)
        : expectedPassCount;
      const entryText = cleanEvidence ? `${cleanText} (${cleanEvidence})` : cleanText;
      doc.progress.push({
        id: itemId,
        text: entryText,
        source: cleanEvidence ? 'evidence' : 'agent',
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
        sourceKind: cleanEvidence ? 'evidence' : 'agent',
        sourceRef: cleanEvidence || sessionId || '',
        summary: sanitizeExportText(cleanText, 100),
        note: cleanText,
        delLines: [],
        addLines: [sanitizeExportText(entryText, 200)],
        aliases,
        name,
        ...(Number.isInteger(counts?.passed) ? { observedPassed: counts.passed } : {}),
        ...(nextExpected !== null ? { expectedPassCount: nextExpected } : {}),
      };

      return {
        ok: true,
        mode: autonomy === 'confirm' ? 'pending' : 'apply',
        targetPath: 'progress',
        doc,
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

  return [
    {
      name: 'slate_propose',
      description: 'Update Slate managed project spec, context, or decisions. Spec and new decision updates require a real quote from the user in this session (matched deterministically via userMessageId or quote). Writes only to Slate managed storage.',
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
      execute: (args, exec) => runPropose(args, exec).catch((err) => `slate_propose failed: ${err?.message || err}`),
    },
    {
      name: 'slate_record',
      description: 'Record project progress or milestone completion with execution/test/archive evidence in Slate managed storage. Blocks completion when test pass count drops below the project expectedPassCount.',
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
      execute: (args, exec) => runRecord(args, exec).catch((err) => `slate_record failed: ${err?.message || err}`),
    },
  ];
}

/** Register the static `[slate_propose, slate_record]` tool pair on a context that has `tools`. */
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
