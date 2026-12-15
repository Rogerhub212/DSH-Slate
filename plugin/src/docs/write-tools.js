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

function effectiveEvidenceCounts(rawEvidence, rec) {
  const fromArg = typeof rawEvidence === 'string' && rawEvidence.trim()
    ? parseTestCounts(rawEvidence)
    : null;
  if (fromArg && Number.isInteger(fromArg.passed)) {
    return { ...fromArg, source: 'evidence' };
  }
  const list = Array.isArray(rec?.evidence) ? rec.evidence : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const ev = list[i];
    if (ev?.counts && Number.isInteger(ev.counts.passed)) {
      return {
        passed: ev.counts.passed,
        failed: ev.counts.failed ?? 0,
        skipped: ev.counts.skipped ?? 0,
        exitCode: ev.exitCode ?? 0,
        source: 'session-evidence',
      };
    }
  }
  return fromArg;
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

  function autonomyOf(projectId) {
    const fallback = getSettings?.()?.autonomyLevel || 'default';
    return managedStore.getAutonomy(projectId, fallback);
  }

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

    const quote = typeof args?.quote === 'string' ? args.quote.trim() : '';
    const userMessageId = typeof args?.userMessageId === 'string' ? args.userMessageId.trim() : '';
    const needsQuote = section === 'spec' || (section === 'decision' && action === 'add');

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

    const t = now();
    const explicitId = typeof args?.id === 'string' && args.id.trim() ? args.id.trim() : '';
    const itemId = explicitId || makeItemId(
      section === 'decision' ? 'dec' : (section === 'spec' ? 'sp' : 'ctx'),
      `${projectId}:${section}:${cleanText}:${t}`,
    );
    const replacementSummary = sanitizeExportText(args?.replacementSummary ?? cleanText, 300);
    const expectedPassCount = Number.isInteger(args?.expectedPassCount) && args.expectedPassCount >= 0
      ? args.expectedPassCount
      : null;

    let supersededOldSummary = '';
    const applyToDraft = (draft) => {
      const list = Array.isArray(draft[section]) ? draft[section] : [];
      if (action === 'supersede') {
        const idx = explicitId
          ? list.findIndex((it) => it && it.id === explicitId)
          : list.findLastIndex((it) => it && it.status !== 'superseded');
        if (idx < 0) return null;
        supersededOldSummary = list[idx].text;
        list[idx] = {
          ...list[idx],
          status: 'superseded',
          supersededAt: t,
          updatedAt: t,
        };
        if (replacementSummary && replacementSummary !== list[idx].text) {
          list[idx].supersededBy = makeItemId('dec', `${projectId}:rep:${replacementSummary}:${t}`);
          list.push({
            id: list[idx].supersededBy,
            text: replacementSummary,
            source: quoteCheck.ok ? 'user-quote' : 'user',
            status: 'active',
            createdAt: t,
            updatedAt: t,
            ...(quote ? { quote: sanitizeExportText(quote, 300) } : {}),
            ...(quoteCheck.matchedMessageId ? { userMessageId: quoteCheck.matchedMessageId } : {}),
            ...(sessionId ? { sessionId } : {}),
          });
        }
        return draft;
      }

      if (action === 'update' && explicitId) {
        const idx = list.findIndex((it) => it && it.id === explicitId);
        if (idx >= 0) {
          list[idx] = {
            ...list[idx],
            text: cleanText,
            source: quoteCheck.ok ? 'user-quote' : (list[idx].source || 'agent'),
            updatedAt: t,
            ...(quote ? { quote: sanitizeExportText(quote, 300) } : {}),
            ...(quoteCheck.matchedMessageId ? { userMessageId: quoteCheck.matchedMessageId } : {}),
          };
          return draft;
        }
      }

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
      return draft;
    };

    const currentSnap = await managedStore.readProject(projectId);
    const beforeSeg = readDocSegment(currentSnap.doc, section);
    const simulated = applyToDraft(structuredClone(currentSnap.doc));
    if (!simulated) {
      return `slate_propose failed: target item not found in ${section} for supersede.`;
    }
    const afterSeg = readDocSegment(simulated, section);
    const delLines = beforeSeg
      .filter((b) => !afterSeg.some((a) => a.id === b.id && a.text === b.text && a.status === b.status))
      .map((b) => sanitizeExportText(b.text, 200));
    const addLines = afterSeg
      .filter((a) => !beforeSeg.some((b) => b.id === a.id && b.text === a.text && b.status === a.status))
      .map((a) => sanitizeExportText(a.text, 200));

    const summary = `${action} ${section}: ${sanitizeExportText(cleanText || supersededOldSummary, 100)}`;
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
      ...(section === 'context' && expectedPassCount !== null ? { expectedPassCount } : {}),
    };

    const autonomy = autonomyOf(projectId);
    if (autonomy === 'confirm') {
      const pending = await managedStore.recordPendingEdit(projectId, {
        ...editMeta,
        afterDoc: simulated,
      });
      onMutation(projectId);
      return JSON.stringify({
        ok: true,
        status: 'pending',
        editId: pending.edit.id,
        projectId,
        section,
        message: 'Queued pending user confirmation in Slate popover.',
      });
    }

    const res = await managedStore.mutateDoc(projectId, (draft) => applyToDraft(draft) || draft, editMeta);
    if (section === 'decision' && action === 'supersede' && supersededOldSummary) {
      emitDecisionSuperseded(ctx, {
        projectId,
        decisionId: explicitId || itemId,
        oldSummary: supersededOldSummary,
        replacementSummary,
        keywords: Array.isArray(args?.keywords) ? args.keywords : undefined,
        at: t,
      }, t);
    }
    onMutation(projectId);
    return JSON.stringify({
      ok: true,
      status: 'applied',
      editId: res.edit?.id || null,
      projectId,
      section,
      itemId,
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
    const expectedPassCount = managedStore.getExpectedPassCount(projectId);

    if (expectedPassCount !== null && expectedPassCount > 0) {
      if (counts && Number.isInteger(counts.passed) && counts.passed < expectedPassCount) {
        return JSON.stringify({
          ok: false,
          blocked: true,
          reason: 'test-count-regressed',
          expectedPassCount,
          observedPassed: counts.passed,
          message: `Blocked completion record: observed ${counts.passed} passing tests, below expected count ${expectedPassCount}. Run full verification before marking complete.`,
        });
      }
      if (completed && (!counts || !Number.isInteger(counts.passed) || (counts.failed ?? 0) > 0 || (counts.exitCode ?? 0) !== 0)) {
        return JSON.stringify({
          ok: false,
          blocked: true,
          reason: 'missing-passing-evidence',
          expectedPassCount,
          message: `Blocked completion record: no clean passing verification run matching expected ${expectedPassCount} passes.`,
        });
      }
    } else if (completed && counts && (counts.failed ?? 0) > 0) {
      return JSON.stringify({
        ok: false,
        blocked: true,
        reason: 'tests-failing',
        message: `Blocked completion record: verification still shows ${counts.failed} failing tests.`,
      });
    }

    const t = now();
    const itemId = makeItemId('pr', `${projectId}:progress:${cleanText}:${t}`);
    const nextExpected = counts && Number.isInteger(counts.passed) && (counts.failed ?? 0) === 0
      ? Math.max(expectedPassCount || 0, counts.passed)
      : expectedPassCount;

    const applyToDraft = (draft) => {
      draft.progress.push({
        id: itemId,
        text: cleanEvidence ? `${cleanText} (${cleanEvidence})` : cleanText,
        source: cleanEvidence ? 'evidence' : 'agent',
        status: 'active',
        createdAt: t,
        updatedAt: t,
        ...(sessionId ? { sessionId } : {}),
      });
      return draft;
    };

    const currentSnap = await managedStore.readProject(projectId);
    const beforeSeg = readDocSegment(currentSnap.doc, 'progress');
    const simulated = applyToDraft(structuredClone(currentSnap.doc));
    const afterSeg = readDocSegment(simulated, 'progress');
    const entryText = afterSeg[afterSeg.length - 1]?.text || cleanText;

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
      ...(nextExpected !== null ? { expectedPassCount: nextExpected } : {}),
    };

    const autonomy = autonomyOf(projectId);
    if (autonomy === 'confirm') {
      const pending = await managedStore.recordPendingEdit(projectId, {
        ...editMeta,
        afterDoc: simulated,
      });
      onMutation(projectId);
      return JSON.stringify({
        ok: true,
        status: 'pending',
        editId: pending.edit.id,
        projectId,
        message: 'Progress record queued pending user confirmation.',
      });
    }

    const res = await managedStore.mutateDoc(projectId, applyToDraft, editMeta);
    onMutation(projectId);
    return JSON.stringify({
      ok: true,
      status: 'applied',
      editId: res.edit?.id || null,
      projectId,
      itemId,
      expectedPassCount: res.meta.expectedPassCount,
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
