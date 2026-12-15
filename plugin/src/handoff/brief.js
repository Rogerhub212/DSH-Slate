/**
 * Silent first-turn project handoff brief (0.3.0 PR-M1-B).
 *
 * Runs strictly synchronously inside `src/remind/deliver.js`'s single pre-step
 * hook, respects `source.form === 'notice'` turn-taking, caps output at 800 chars,
 * performs zero LLM calls, and never interrupts the user with a modal when docs lag
 * (automatically backfills from recent same-project captures instead).
 */

import { createHash } from 'node:crypto';
import { sanitizeExportText } from '../slate-context.js';
import { UNASSIGNED_ID } from '../identity.js';
import { NOTICE_FORM, NOTICE_SOURCE_KIND } from '../remind/text.js';

export const HANDOFF_MAX_CHARS = 800;
export const BACKFILL_STALE_MS = 24 * 3600 * 1000;
const ATTEMPTED_SESSION_CAP = 500;

export const HANDOFF_DECLARATION = Object.freeze({
  zh: '【Slate 自动交接，不是用户发的】',
  en: '[Slate auto-handoff, not from the user]',
});

function hasCjk(text) {
  return /[\u3400-\u9fff]/.test(String(text || ''));
}

function clampChars(text, maxChars) {
  const chars = Array.from(String(text ?? ''));
  if (chars.length <= maxChars) return chars.join('');
  if (maxChars <= 1) return chars.slice(0, maxChars).join('');
  return `${chars.slice(0, maxChars - 1).join('').trimEnd()}…`;
}

/** Detect whether `session` is still on its opening user turn (no assistant reply yet). */
export function isFirstTurnSession(session, rec = null) {
  if (rec && Number(rec.turn) > 1) return false;
  try {
    const msgs = typeof session?.deriveMessages === 'function'
      ? session.deriveMessages()
      : (Array.isArray(session?.messages) ? session.messages : null);
    if (Array.isArray(msgs)) {
      if (msgs.some((m) => m && m.role === 'assistant')) return false;
    }
  } catch {
    // Fall back to rec.turn check when deriveMessages is unavailable.
  }
  return true;
}

/** Detect files touched by multiple live/recent non-hidden sessions in the same project. */
export function detectParallelFileConflicts(projectId, index, nowMs = Date.now()) {
  if (!projectId || projectId === UNASSIGNED_ID || !index) return [];
  const fileOwners = new Map();
  const windowMs = 6 * 3600 * 1000;
  for (const rec of index.values()) {
    if (!rec || rec.hidden || rec.projectId !== projectId) continue;
    const recent = rec.live || (rec.lastEventAt && nowMs - rec.lastEventAt <= windowMs);
    if (!recent) continue;
    const paths = Array.isArray(rec.changes?.top) ? rec.changes.top : [];
    for (const rawPath of paths) {
      const cleanPath = sanitizeExportText(rawPath, 120);
      if (!cleanPath) continue;
      let list = fileOwners.get(cleanPath);
      if (!list) fileOwners.set(cleanPath, (list = []));
      list.push({
        sessionId: rec.id,
        title: sanitizeExportText(rec.eventTitle || rec.listTitle || rec.projcacheTitle || rec.id, 48),
        at: rec.lastEventAt || rec.updatedAt || 0,
      });
    }
  }
  const conflicts = [];
  for (const [file, sessions] of fileOwners.entries()) {
    if (sessions.length < 2) continue;
    sessions.sort((a, b) => b.at - a.at);
    conflicts.push({ file, sessions });
  }
  return conflicts;
}

function collectBackfill({ projectId, sessionId, index, nowMs }) {
  if (!projectId || projectId === UNASSIGNED_ID || !index) return [];
  const peers = [...index.values()]
    .filter((r) => r && !r.hidden && r.id !== sessionId && r.projectId === projectId)
    .sort((a, b) => (b.lastEventAt || b.updatedAt || 0) - (a.lastEventAt || a.updatedAt || 0));

  const out = [];
  for (const peer of peers.slice(0, 3)) {
    const at = peer.lastEventAt || peer.updatedAt || 0;
    const title = sanitizeExportText(peer.eventTitle || peer.listTitle || peer.firstUserText || peer.id, 40);
    const evList = Array.isArray(peer.evidence) ? peer.evidence : [];
    const latestEv = evList[evList.length - 1];
    if (latestEv) {
      const evSummary = sanitizeExportText(latestEv.summary || latestEv.command || '', 110);
      if (evSummary) {
        out.push({
          kind: 'evidence',
          at,
          text: `${title}: ${evSummary} (exit ${latestEv.exitCode ?? 0})`,
          sourceTag: 'recent-capture',
        });
      }
    } else if (peer.progress) {
      const prog = sanitizeExportText(peer.progress, 120);
      if (prog) {
        out.push({
          kind: 'progress',
          at,
          text: `${title}: ${prog}`,
          sourceTag: 'recent-capture',
        });
      }
    }
    if (peer.state === 'error' || peer.state === 'failing' || peer.state === 'interrupted') {
      out.push({
        kind: 'issue',
        at,
        text: `${title} ended with ${peer.state}`,
        sourceTag: 'session-state',
      });
    }
  }
  return out;
}

/**
 * Build a bounded silent first-turn handoff brief (`<= maxChars`, default `800`).
 * Returns `null` when the project has nothing managed and no prior captures to pass over.
 */
export function buildHandoffBrief({
  sessionId,
  session = null,
  projectId: explicitPid = null,
  cwd: explicitCwd = '',
  managedStore,
  identity,
  index,
  nowMs = Date.now(),
  maxChars = HANDOFF_MAX_CHARS,
}) {
  const rec = sessionId && index ? index.get(sessionId) : null;
  const cwd = explicitCwd || rec?.cwd || session?.cwd || '';
  let projectId = explicitPid || rec?.projectId || '';
  if ((!projectId || projectId === UNASSIGNED_ID) && identity?.peekIdentity) {
    const peeked = identity.peekIdentity({ session, sessionId, cwd });
    if (peeked?.projectId && peeked.projectId !== UNASSIGNED_ID) projectId = peeked.projectId;
  }
  if (!projectId || projectId === UNASSIGNED_ID) return null;

  const snap = managedStore?.getSnapshot?.({ projectId, cwd }) || null;
  const managed = Boolean(managedStore?.isManaged?.({ projectId, cwd }));
  if (!managed) {
    return null;
  }
  const doc = snap?.doc || { spec: [], context: [], decision: [], progress: [] };
  const rules = Array.isArray(snap?.rules) ? snap.rules.filter((r) => r && r.active !== false) : [];
  const docUpdatedAt = snap?.meta?.updatedAt || 0;

  const backfill = collectBackfill({ projectId, sessionId, index, nowMs });
  const conflicts = detectParallelFileConflicts(projectId, index, nowMs);

  const activeProgress = (doc.progress || []).filter((p) => p && p.status !== 'superseded');
  const activeDecisions = (doc.decision || []).filter((d) => d && d.status !== 'superseded');
  const activeSpecs = (doc.spec || []).filter((s) => s && s.status !== 'superseded');

  const newerCapture = backfill.some((b) => b.at > docUpdatedAt);
  const docStale = !managed || !docUpdatedAt || (nowMs - docUpdatedAt > BACKFILL_STALE_MS);
  const needsBackfill = (docStale || newerCapture || activeProgress.length === 0)
    && backfill.some((b) => b.kind === 'evidence' || b.kind === 'progress');

  const items = [];
  // 1. Stage
  const latestProg = activeProgress[activeProgress.length - 1];
  if (latestProg && !needsBackfill) {
    items.push({
      section: 'stage',
      text: sanitizeExportText(latestProg.text, 180),
      sourceTag: 'doc.progress',
      isBackfill: false,
    });
  } else if (needsBackfill) {
    const bf = backfill.find((b) => b.kind === 'evidence' || b.kind === 'progress');
    if (bf) {
      items.push({
        section: 'stage',
        text: sanitizeExportText(bf.text, 180),
        sourceTag: bf.sourceTag,
        isBackfill: true,
      });
    } else if (latestProg) {
      items.push({
        section: 'stage',
        text: sanitizeExportText(latestProg.text, 180),
        sourceTag: 'doc.progress',
        isBackfill: false,
      });
    }
  } else if (activeSpecs.length > 0) {
    items.push({
      section: 'stage',
      text: sanitizeExportText(activeSpecs[activeSpecs.length - 1].text, 160),
      sourceTag: 'doc.spec',
      isBackfill: false,
    });
  }

  // 2. Agreed decisions & active rules ("red lines")
  for (const dec of activeDecisions.slice(-2)) {
    items.push({
      section: 'redline',
      text: sanitizeExportText(dec.text, 150),
      sourceTag: 'doc.decision',
      isBackfill: false,
    });
  }
  for (const rule of rules.slice(-2)) {
    items.push({
      section: 'redline',
      text: sanitizeExportText(rule.text, 140),
      sourceTag: 'rules',
      isBackfill: false,
    });
  }

  // 3. Open issues & parallel conflicts
  for (const conflict of conflicts.slice(0, 2)) {
    items.push({
      section: 'issue',
      text: `Parallel edits on ${conflict.file} (${conflict.sessions.map((s) => s.title).join(' vs ')})`,
      sourceTag: 'parallel-diff',
      isBackfill: true,
    });
  }
  const issueItem = backfill.find((b) => b.kind === 'issue');
  if (issueItem) {
    items.push({
      section: 'issue',
      text: sanitizeExportText(issueItem.text, 150),
      sourceTag: issueItem.sourceTag,
      isBackfill: true,
    });
  }

  if (items.length === 0) return null;

  const sampleText = `${rec?.firstUserText || ''} ${items.map((i) => i.text).join(' ')}`;
  const zh = hasCjk(sampleText);
  const lang = zh ? 'zh' : 'en';
  const labels = zh
    ? { stage: '当前阶段', redline: '定死约定', issue: '未决与冲突' }
    : { stage: 'Current stage', redline: 'Agreed rules', issue: 'Open & conflicts' };

  const lines = [HANDOFF_DECLARATION[lang]];
  for (const it of items) {
    const line = `- [${labels[it.section]}] ${it.text} (${it.sourceTag})`;
    const candidate = `${lines.join('\n')}\n${line}`;
    if (Array.from(candidate).length > maxChars) break;
    lines.push(line);
  }
  if (lines.length === 1) {
    lines.push(`- [${labels[items[0].section]}] ${items[0].text}`);
  }
  const text = clampChars(lines.join('\n'), maxChars);
  const backfilled = items.some((i) => i.isBackfill);
  const id = `ho_${createHash('sha256').update(`${projectId}:${sessionId}:${nowMs}`).digest('hex').slice(0, 12)}`;
  const sessionTitle = sanitizeExportText(rec?.eventTitle || rec?.listTitle || rec?.firstUserText || sessionId, 60);

  return {
    id,
    projectId,
    sessionId,
    sessionTitle,
    at: nowMs,
    backfilled,
    backfillNote: backfilled ? (zh ? '文档落后，已自动附带最近捕捉进度与测试证据' : 'Backfilled from recent captures') : '',
    synced: false,
    items,
    text,
    notice: {
      role: 'user',
      id,
      content: [{ type: 'text', text }],
      source: {
        kind: NOTICE_SOURCE_KIND,
        form: NOTICE_FORM,
        purpose: 'handoff',
        handoffId: id,
        summary: zh ? `交接：${snap?.meta?.name || projectId}` : `Handoff: ${snap?.meta?.name || projectId}`,
      },
    },
  };
}

/**
 * Stateful first-turn handoff planner called inside `deliver.js` pre-step.
 * Injects at most once per session and only when no other plugin notice occupies this step.
 */
export function createHandoffPlanner(deps) {
  const { managedStore, identity, index, getSettings } = deps;
  const now = typeof deps.now === 'function' ? deps.now : Date.now;
  const onHandoff = typeof deps.onHandoff === 'function' ? deps.onHandoff : null;
  /** Session ids already checked/served so later steps cost O(1). */
  const settled = new Set();

  function markSettled(sid) {
    settled.add(sid);
    while (settled.size > ATTEMPTED_SESSION_CAP) {
      settled.delete(settled.keys().next().value);
    }
  }

  return function planStepHandoff(sid, session, messages) {
    if (!sid || settled.has(sid)) return null;
    if (getSettings?.()?.handoffEnabled === false) return null;
    const rec = index ? index.get(sid) : null;
    if (!isFirstTurnSession(session, rec)) {
      markSettled(sid);
      return null;
    }
    const list = Array.isArray(messages) ? messages : [];
    const hasExistingSlateNotice = list.some((m) => m?.source?.kind === NOTICE_SOURCE_KIND && m?.source?.form === NOTICE_FORM);
    if (hasExistingSlateNotice) return null;

    const brief = buildHandoffBrief({
      sessionId: sid,
      session,
      managedStore,
      identity,
      index,
      nowMs: now(),
      maxChars: HANDOFF_MAX_CHARS,
    });
    markSettled(sid);
    if (!brief) return null;

    if (onHandoff) {
      try {
        onHandoff(brief);
      } catch {
        // Never break pre-step delivery.
      }
    }
    return brief.notice;
  };
}
