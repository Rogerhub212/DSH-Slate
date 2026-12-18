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
import { readRelay } from '../interop.js';
import { UNASSIGNED_ID } from '../identity.js';
import { classifyCheckKind } from '../observer.js';
import { NOTICE_FORM, NOTICE_SOURCE_KIND } from '../notice.js';
import { ledgerMemoryId } from '../ledger/auto-ledger.js';

export const HANDOFF_MAX_CHARS = 800;
export const BACKFILL_STALE_MS = 24 * 3600 * 1000;
const ATTEMPTED_SESSION_CAP = 500;

function scrubPrivateNames(text, privateNames = []) {
  let out = String(text ?? '');
  if (!out || !Array.isArray(privateNames) || privateNames.length === 0) return out;
  const names = [...new Set(privateNames.map((n) => (typeof n === 'string' ? n.trim() : '')).filter((n) => n.length >= 2))]
    .sort((a, b) => b.length - a.length);
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = /^[A-Za-z0-9_-]+$/.test(name)
      ? new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi')
      : new RegExp(escaped, 'gi');
    out = out.replace(pattern, '[project]');
  }
  return out;
}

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
      const fullPath = String(rawPath ?? '').trim().replace(/\\/g, '/');
      if (!fullPath) continue;
      let list = fileOwners.get(fullPath);
      if (!list) fileOwners.set(fullPath, (list = []));
      list.push({
        sessionId: rec.id,
        title: sanitizeExportText(rec.eventTitle || rec.listTitle || rec.projcacheTitle || rec.id, 48),
        at: rec.lastEventAt || rec.updatedAt || 0,
      });
    }
  }
  const conflicts = [];
  for (const [fullPath, sessions] of fileOwners.entries()) {
    if (sessions.length < 2) continue;
    sessions.sort((a, b) => b.at - a.at);
    const conflictId = `cf_${createHash('sha256').update(fullPath).digest('hex').slice(0, 12)}`;
    const displayFile = sanitizeExportText(fullPath, 160);
    conflicts.push({ conflictId, rawPath: fullPath, file: displayFile, sessions });
  }
  return conflicts;
}

export function isConflictDismissed(conflict, dismissals) {
  if (!conflict || !Array.isArray(dismissals) || dismissals.length === 0) return false;
  const d = dismissals.find((item) => {
    if (!item) return false;
    if (item.conflictId && conflict.conflictId) return item.conflictId === conflict.conflictId;
    return item.file === (conflict.rawPath || conflict.file);
  });
  if (!d) return false;
  const conflictSessions = (conflict.sessions || []).map((s) => s.sessionId).filter(Boolean);
  const dismissedSessions = new Set(Array.isArray(d.sessionIds) ? d.sessionIds : []);
  const latestAt = (conflict.sessions || []).reduce((m, s) => Math.max(m, s.at || 0), 0);
  if (dismissedSessions.size === 0 || conflictSessions.some((id) => !dismissedSessions.has(id))) {
    return false;
  }
  if (d.action === 'ignore') return true;
  const cutoff = Math.max(d.at || 0, d.latestConflictAt || 0);
  return latestAt <= cutoff;
}

function formatEvidenceOutcome(ev) {
  if (typeof ev?.exitCode === 'number' && Number.isFinite(ev.exitCode)) {
    return `exit ${ev.exitCode}`;
  }
  if (ev?.status === 'failed') return 'failed';
  if (ev?.status === 'passed') return 'passed';
  return 'status unknown';
}

function isTestEvidence(ev) {
  if (!ev || typeof ev !== 'object') return false;
  if (ev.counts && (Number.isInteger(ev.counts.passed) || Number.isInteger(ev.counts.failed))) return true;
  if (ev.checkKind === 'test') return true;
  if (ev.checkKind === 'check') return false;
  if (classifyCheckKind(String(ev.command || '')) === 'test') return true;
  return false;
}

function isFailedEvidence(ev) {
  if (!ev || typeof ev !== 'object') return false;
  if (ev.status === 'failed') return true;
  if (typeof ev.exitCode === 'number' && Number.isFinite(ev.exitCode) && ev.exitCode !== 0) return true;
  if (Number.isInteger(ev.counts?.failed) && ev.counts.failed > 0) return true;
  return false;
}

function collectBackfill({ projectId, sessionId, index, projects, privateNames = [] }) {
  if (!projectId || projectId === UNASSIGNED_ID || !index) return [];
  const currentRec = sessionId ? index.get(sessionId) : null;
  const peers = [...index.values()]
    .filter((r) => r && !r.hidden && r.id !== sessionId && r.projectId === projectId)
    .sort((a, b) => (b.lastEventAt || b.updatedAt || 0) - (a.lastEventAt || a.updatedAt || 0));

  const out = [];
  let bestTest = null;
  let bestCheck = null;
  for (const peer of peers) {
    const peerAt = peer.lastEventAt || peer.updatedAt || 0;
    const rawTitle = sanitizeExportText(peer.eventTitle || peer.listTitle || peer.firstUserText || peer.id, 40);
    const title = scrubPrivateNames(rawTitle, privateNames);
    const evList = Array.isArray(peer.evidence) ? peer.evidence : [];
    for (const ev of evList) {
      if (!ev || typeof ev !== 'object' || ev.interesting === false) continue;
      const evAt = (typeof ev.at === 'number' && Number.isFinite(ev.at) && ev.at > 0) ? ev.at : peerAt;
      const evSummary = scrubPrivateNames(sanitizeExportText(ev.summary || ev.command || '', 110), privateNames);
      if (!evSummary) continue;
      const entry = {
        kind: 'evidence',
        at: evAt,
        failed: isFailedEvidence(ev),
        text: `${title}: ${evSummary} (${formatEvidenceOutcome(ev)})`,
        sourceTag: 'recent-capture',
      };
      if (isTestEvidence(ev)) {
        if (!bestTest || evAt > bestTest.at) bestTest = entry;
      } else if (!bestCheck || evAt > bestCheck.at) {
        bestCheck = entry;
      }
    }
  }
  const bestEvidence = bestTest || bestCheck;
  if (bestEvidence) {
    out.push(bestEvidence);
    if (bestTest && bestCheck?.failed && bestCheck.at > bestTest.at) {
      out.push({
        kind: 'issue',
        at: bestCheck.at,
        text: bestCheck.text,
        sourceTag: bestCheck.sourceTag,
      });
    }
  }

  for (const peer of peers.slice(0, 3)) {
    const peerAt = peer.lastEventAt || peer.updatedAt || 0;
    const title = scrubPrivateNames(sanitizeExportText(peer.eventTitle || peer.listTitle || peer.firstUserText || peer.id, 40), privateNames);
    if (!bestEvidence && peer.progress) {
      const prog = scrubPrivateNames(sanitizeExportText(peer.progress, 120), privateNames);
      if (prog) {
        out.push({
          kind: 'progress',
          at: peerAt,
          text: `${title}: ${prog}`,
          sourceTag: 'recent-capture',
        });
      }
    }
    if (peer.state === 'error' || peer.state === 'failing' || peer.state === 'interrupted') {
      out.push({
        kind: 'issue',
        at: peerAt,
        text: `${title} ended with ${peer.state}`,
        sourceTag: 'session-state',
      });
    }
  }

  let bestCommit = projects?.get?.(projectId)?.lastCommit || currentRec?.lastCommit || null;
  for (const peer of peers) {
    if (peer.lastCommit && peer.lastCommit.at > (bestCommit?.at || 0)) {
      bestCommit = peer.lastCommit;
    }
  }
  if (bestCommit && Number.isFinite(bestCommit.at) && bestCommit.at > 0) {
    const subj = scrubPrivateNames(sanitizeExportText(bestCommit.subject || '', 90), privateNames);
    out.push({
      kind: 'commit',
      at: bestCommit.at,
      text: subj ? `Recent commit: ${subj}` : 'Recent git commit',
      sourceTag: 'git-commit',
    });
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
  projects = null,
  nowMs = Date.now(),
  maxChars = HANDOFF_MAX_CHARS,
  relay = null,
}) {
  const effectiveMax = Math.max(0, Math.min(HANDOFF_MAX_CHARS, Math.floor(maxChars)));
  if (effectiveMax < 60) return null;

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
  // A relay pack is what the user asked to carry over, so it goes even when the project has no
  // Slate docs, memories or todos yet (for example only Strata folds).
  if (!managed && !relay) {
    return null;
  }
  const doc = snap?.doc || { spec: [], context: [], decision: [], progress: [] };
  const rules = uniqueActiveMemories(snap?.rules);
  const privateNames = [
    snap?.meta?.name,
    projects?.get?.(projectId)?.name,
  ].filter(Boolean);

  const backfill = collectBackfill({ projectId, sessionId, index, projects, privateNames });
  const dismissals = snap?.meta?.conflictDismissals || [];
  const conflicts = detectParallelFileConflicts(projectId, index, nowMs)
    .filter((c) => !isConflictDismissed(c, dismissals));

  const activeProgress = (doc.progress || []).filter((p) => p && p.status !== 'superseded');
  const activeDecisions = (doc.decision || []).filter((d) => d && d.status !== 'superseded');
  const activeSpecs = (doc.spec || []).filter((s) => s && s.status !== 'superseded');

  const latestProg = activeProgress[activeProgress.length - 1];
  const progressUpdatedAt = snap?.meta?.progressUpdatedAt || latestProg?.updatedAt || latestProg?.createdAt || 0;

  const newerCapture = backfill.some((b) => b.at > progressUpdatedAt);
  const docStale = activeProgress.length === 0 || !progressUpdatedAt || (nowMs - progressUpdatedAt > BACKFILL_STALE_MS);
  const hasStageBackfill = backfill.some((b) => b.kind === 'evidence' || b.kind === 'progress' || b.kind === 'commit');
  const needsBackfill = (docStale || newerCapture) && hasStageBackfill;

  const items = [];
  let specUsedAsStage = false;
  const folds = Array.isArray(snap?.folds) ? snap.folds : [];
  const latestFold = [...folds].reverse().find((f) => f && (f.summary || f.topic));
  const latestFoldAt = latestFold ? (latestFold.at || Date.parse(latestFold.createdAt || '') || 0) : 0;
  const newestBackfillAt = backfill.reduce((mx, b) => Math.max(mx, Number(b?.at) || 0), 0);

  // 0.3.2 ①: a relay pack (带着进度开新对话) decides the stage, memory and todos itself.
  if (relay && relay.stageText) {
    items.push({
      section: 'stage',
      text: sanitizeExportText(relay.stageText, 240),
      sourceTag: relay.stageKind === 'fold' ? 'strata-fold' : 'slate-recap',
      isBackfill: false,
    });
  }
  // 1. Stage (prefer newer Strata fold summary for cross-session relay, else doc.progress / backfill)
  if (relay) {
    // Stage already taken from the relay pack.
  } else if (
    latestFold
    && (latestFold.summary || latestFold.topic)
    && latestFoldAt >= Math.max(latestProg ? progressUpdatedAt : 0, newestBackfillAt)
  ) {
    const foldText = sanitizeExportText(latestFold.summary || latestFold.topic, 180);
    if (foldText) {
      items.push({
        section: 'stage',
        text: foldText,
        sourceTag: 'strata-fold',
        isBackfill: false,
      });
    }
  } else if (latestProg && !needsBackfill) {
    items.push({
      section: 'stage',
      text: sanitizeExportText(latestProg.text, 180),
      sourceTag: 'doc.progress',
      isBackfill: false,
    });
  } else if (needsBackfill) {
    const primary = backfill.find((b) => (b.kind === 'evidence' || b.kind === 'progress') && (docStale || b.at > progressUpdatedAt))
      || backfill.find((b) => b.kind === 'commit' && (docStale || b.at > progressUpdatedAt))
      || backfill.find((b) => b.kind === 'evidence' || b.kind === 'progress' || b.kind === 'commit');
    if (primary) {
      items.push({
        section: 'stage',
        text: sanitizeExportText(primary.text, 180),
        sourceTag: primary.sourceTag,
        isBackfill: true,
      });
    }
    const commitBf = backfill.find((b) => b.kind === 'commit' && (docStale || b.at > progressUpdatedAt));
    if (commitBf && commitBf !== primary) {
      items.push({
        section: 'stage',
        text: sanitizeExportText(commitBf.text, 140),
        sourceTag: commitBf.sourceTag,
        isBackfill: true,
      });
    }
    if (!primary && latestProg) {
      items.push({
        section: 'stage',
        text: sanitizeExportText(latestProg.text, 180),
        sourceTag: 'doc.progress',
        isBackfill: false,
      });
    }
  } else if (activeSpecs.length > 0) {
    specUsedAsStage = true;
    items.push({
      section: 'stage',
      text: sanitizeExportText(activeSpecs[activeSpecs.length - 1].text, 160),
      sourceTag: 'doc.spec',
      isBackfill: false,
    });
  }

  // 2. Project specs, agreed decisions & active rules ("red lines")
  if (relay) {
    for (const text of (Array.isArray(relay.memories) ? relay.memories : [])) {
      items.push({ section: 'redline', text: sanitizeExportText(text, 140), sourceTag: 'rules', isBackfill: false });
    }
  }
  if (!relay && !specUsedAsStage && activeSpecs.length > 0) {
    for (const sp of activeSpecs.slice(-2)) {
      items.push({
        section: 'redline',
        text: sanitizeExportText(sp.text, 150),
        sourceTag: 'doc.spec',
        isBackfill: false,
      });
    }
  }
  for (const dec of (relay ? [] : activeDecisions.slice(-2))) {
    items.push({
      section: 'redline',
      text: sanitizeExportText(dec.text, 150),
      sourceTag: 'doc.decision',
      isBackfill: false,
    });
  }
  for (const rule of (relay ? [] : rules.slice(-2))) {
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

  // 4. Incomplete todos (!done, up to 5 most recent; reserved budget so prior rules never crowd them out)
  const todosRaw = Array.isArray(snap?.todos) ? snap.todos : [];
  const openTodos = relay
    ? (Array.isArray(relay.todos) ? relay.todos : []).map((text) => ({ text, done: false }))
    : todosRaw
      .filter((td) => td && !td.done && typeof td.text === 'string' && td.text.trim())
      .slice(-5);
  const todoItems = [];
  for (const td of openTodos) {
    const cleanTodo = sanitizeExportText(td.text, 120);
    if (cleanTodo) {
      todoItems.push({
        section: 'todo',
        text: cleanTodo,
        sourceTag: 'todos',
        isBackfill: false,
      });
    }
  }

  if (items.length === 0 && todoItems.length === 0) return null;

  const sampleText = `${rec?.firstUserText || ''} ${items.map((i) => i.text).join(' ')} ${todoItems.map((i) => i.text).join(' ')}`;
  const zh = hasCjk(sampleText);
  const lang = zh ? 'zh' : 'en';
  const labels = zh
    ? { stage: '当前阶段', redline: '定死约定', issue: '未决与冲突', todo: '待办事项' }
    : { stage: 'Current stage', redline: 'Agreed rules', issue: 'Open & conflicts', todo: 'Todos' };

  const header = HANDOFF_DECLARATION[lang];
  const lines = [header];
  const includedItems = [];
  const formatLine = (it) => {
    const cleanItemText = scrubPrivateNames(it.text, privateNames);
    return {
      cleanItemText,
      line: `- [${labels[it.section]}] ${cleanItemText} (${it.sourceTag})`,
    };
  };

  // Reserve space for open todos so earlier sections cannot crowd them out of the 800-char brief.
  const todoReservedBudget = todoItems.length > 0 && effectiveMax > 260
    ? Math.min(260, Math.max(96, todoItems.slice(0, 2).reduce((acc, it) => acc + Array.from(formatLine(it).line).length + 1, 0)))
    : 0;
  const preTodoCap = Math.max(Array.from(header).length + 24, effectiveMax - todoReservedBudget);

  const overflowPrior = [];
  for (const it of items) {
    const { cleanItemText, line } = formatLine(it);
    const candidate = `${lines.join('\n')}\n${line}`;
    if (Array.from(candidate).length > preTodoCap) {
      overflowPrior.push(it);
      continue;
    }
    lines.push(line);
    includedItems.push({ ...it, text: cleanItemText });
  }
  for (const it of todoItems) {
    const { cleanItemText, line } = formatLine(it);
    const candidate = `${lines.join('\n')}\n${line}`;
    if (Array.from(candidate).length > effectiveMax) {
      // If a single todo plus header/existing items barely exceeds effectiveMax, clamp its text if >= 16 chars fit.
      const usedLen = Array.from(lines.join('\n')).length + 1;
      const prefix = `- [${labels.todo}] `;
      const suffix = ` (${it.sourceTag})`;
      const avail = effectiveMax - usedLen - Array.from(prefix).length - Array.from(suffix).length;
      if (avail >= 16) {
        const clamped = clampChars(cleanItemText, avail);
        lines.push(`${prefix}${clamped}${suffix}`);
        includedItems.push({ ...it, text: clamped });
      }
      continue;
    }
    lines.push(line);
    includedItems.push({ ...it, text: cleanItemText });
  }
  for (const it of overflowPrior) {
    const { cleanItemText, line } = formatLine(it);
    const candidate = `${lines.join('\n')}\n${line}`;
    if (Array.from(candidate).length > effectiveMax) continue;
    lines.push(line);
    includedItems.push({ ...it, text: cleanItemText });
  }
  if (includedItems.length === 0) {
    const firstPool = items.length > 0 ? items : todoItems;
    const first = { ...firstPool[0], text: scrubPrivateNames(firstPool[0].text, privateNames) };
    const avail = effectiveMax - Array.from(header).length - 1;
    if (avail < 12) return null;
    const prefix = `- [${labels[first.section]}] `;
    const suffix = ` (${first.sourceTag})`;
    const textAvail = avail - Array.from(prefix).length - Array.from(suffix).length;
    if (textAvail >= 4) {
      const sentText = clampChars(first.text, textAvail);
      lines.push(`${prefix}${sentText}${suffix}`);
      includedItems.push({ ...first, text: sentText });
    } else {
      const sentLine = clampChars(`${prefix}${first.text}`, avail);
      lines.push(sentLine);
      const sentText = sentLine.slice(prefix.length);
      includedItems.push({ ...first, text: sentText });
    }
  }
  const text = clampChars(scrubPrivateNames(lines.join('\n'), privateNames), effectiveMax);
  const backfilled = includedItems.some((i) => i.isBackfill);
  const id = `ho_${createHash('sha256').update(`${projectId}:${sessionId}:${nowMs}`).digest('hex').slice(0, 12)}`;
  const sessionTitle = scrubPrivateNames(
    sanitizeExportText(rec?.eventTitle || rec?.listTitle || rec?.firstUserText || sessionId, 60),
    privateNames,
  );

  const relayTitle = relay ? scrubPrivateNames(sanitizeExportText(relay.fromTitle || '', 40), privateNames) : '';
  return {
    id,
    projectId,
    sessionId,
    sessionTitle,
    ...(relay ? { relayFrom: relay.fromSessionId || '' } : {}),
    at: nowMs,
    backfilled,
    backfillNote: backfilled ? (zh ? '文档落后，已自动附带最近捕捉进度与测试证据' : 'Backfilled from recent captures') : '',
    synced: false,
    items: includedItems,
    text,
    notice: {
      role: 'user',
      id,
      content: [{ type: 'text', text }],
      source: {
        kind: NOTICE_SOURCE_KIND,
        form: NOTICE_FORM,
        purpose: relay ? 'relay' : 'handoff',
        handoffId: id,
        summary: relay
          ? (zh ? `已带上「${relayTitle}」的进度` : `Carried over progress from "${relayTitle}"`)
          : zh
            ? (backfilled ? '新对话首轮交接（含自动补齐）' : '新对话首轮交接')
            : (backfilled ? 'First-turn project handoff (backfilled)' : 'First-turn project handoff'),
      },
    },
  };
}

function countRealUserTurns(session, messages, rec) {
  const fromArgs = Array.isArray(messages) ? messages : null;
  const fromSession = !fromArgs && typeof session?.deriveMessages === 'function'
    ? (() => { try { return session.deriveMessages(); } catch { return null; } })()
    : (!fromArgs && Array.isArray(session?.messages) ? session.messages : null);
  const msgs = fromArgs || fromSession;
  if (Array.isArray(msgs)) {
    const count = msgs.filter((m) => m && m.role === 'user' && !(m.source && typeof m.source === 'object' && m.source.form === 'notice')).length;
    if (count > 0) return count;
  }
  return Math.max(1, Number(rec?.turn) || 1);
}

/**
 * Stateful first-turn handoff planner called inside `deliver.js` pre-step.
 * Injects at most once per session and retries within the same user turn when yielding for another plugin notice.
 */
export function createHandoffPlanner(deps) {
  const { managedStore, identity, index, projects = null, getSettings } = deps;
  const now = typeof deps.now === 'function' ? deps.now : Date.now;
  const onHandoff = typeof deps.onHandoff === 'function' ? deps.onHandoff : null;
  const isReady = typeof deps.isReady === 'function' ? deps.isReady : () => true;
  const getRelay = typeof deps.getRelay === 'function' ? deps.getRelay : () => null;
  /** Session ids already settled so later steps cost O(1). */
  const settled = new Set();
  /** Session ids that began turn 1 and yielded for another plugin notice; retried on same user turn. */
  const pendingYielded = new Map();

  function markSettled(sid) {
    pendingYielded.delete(sid);
    settled.add(sid);
    while (settled.size > ATTEMPTED_SESSION_CAP) {
      settled.delete(settled.keys().next().value);
    }
  }

  /** Settle without delivering: a relay pack that can no longer go out is dropped, not left waiting. */
  function settleUndelivered(sid) {
    markSettled(sid);
    if (!getRelay(sid)) return;
    try {
      deps.onRelayDropped?.(sid);
    } catch {
      // Never break pre-step delivery.
    }
  }

  return function planStepHandoff(sid, session, messages, stepOpts = {}) {
    if (!sid || settled.has(sid)) return null;
    if (!isReady()) return null;
    // The user's own "New chat with progress" click outranks the automatic-handoff switch.
    if (getSettings?.()?.handoffEnabled === false && !getRelay(sid)) return null;
    const rec = index ? index.get(sid) : null;
    const list = Array.isArray(messages) ? messages : [];
    const userTurns = countRealUserTurns(session, list, rec);
    const prevPending = pendingYielded.get(sid);

    if (!prevPending) {
      if (!isFirstTurnSession(session, rec)) {
        settleUndelivered(sid);
        return null;
      }
      pendingYielded.set(sid, { userTurns });
      while (pendingYielded.size > ATTEMPTED_SESSION_CAP) {
        pendingYielded.delete(pendingYielded.keys().next().value);
      }
    } else if (userTurns > prevPending.userTurns) {
      settleUndelivered(sid);
      return null;
    }

    let hasExistingSlateNotice;
    if (typeof stepOpts?.hasSlateNotice === 'boolean') {
      hasExistingSlateNotice = stepOpts.hasSlateNotice;
    } else {
      let lastStepBoundary = -1;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const m = list[i];
        const isNotice = m?.source && typeof m.source === 'object' && m.source.form === 'notice';
        if (m && !isNotice && (m.role === 'assistant' || m.role === 'user')) {
          lastStepBoundary = i;
          break;
        }
      }
      hasExistingSlateNotice = list.slice(lastStepBoundary + 1)
        .some((m) => m?.source?.kind === NOTICE_SOURCE_KIND && m?.source?.form === NOTICE_FORM);
    }
    if (stepOpts?.hasOtherNotice || hasExistingSlateNotice) {
      return null;
    }

    const maxChars = Number.isFinite(stepOpts?.maxChars)
      ? Math.min(HANDOFF_MAX_CHARS, stepOpts.maxChars)
      : HANDOFF_MAX_CHARS;
    if (maxChars < 60) {
      return null;
    }

    let resolvedPid = rec?.projectId || '';
    if ((!resolvedPid || resolvedPid === UNASSIGNED_ID) && identity?.peekIdentity) {
      const peeked = identity.peekIdentity({ session, sessionId: sid, cwd: rec?.cwd || session?.cwd || '' });
      if (peeked?.projectId && peeked.projectId !== UNASSIGNED_ID) resolvedPid = peeked.projectId;
    }
    if (resolvedPid && managedStore?.hasLoadFailure?.(resolvedPid)) {
      return null;
    }

    const relay = getRelay(sid) || null;
    const brief = buildHandoffBrief({
      sessionId: sid,
      session,
      ...(relay?.projectId ? { projectId: relay.projectId } : {}),
      managedStore,
      identity,
      index,
      projects,
      nowMs: now(),
      maxChars,
      relay,
    });
    markSettled(sid);
    if (!brief) {
      if (relay) {
        try {
          deps.onRelayDropped?.(sid);
        } catch {
          // Never break pre-step delivery.
        }
      }
      return null;
    }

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

/**
 * Mild pre-step notice when repository docs were edited outside Slate (M2).
 * Fires at most once per `(sessionId, edit-hash-signature)`, respects TURN_NOTICE_MAX_CHARS,
 * performs zero LLM calls, and yields when another notice already occupies the turn.
 */
export function createExternalEditNoticePlanner(deps) {
  const { managedStore, identity, index } = deps;
  /** @type {Map<string, Set<string>>} */
  const announcedBySession = new Map();

  return function planExternalEditNotice(sid, session, messages, stepOpts = {}) {
    if (!sid) return null;
    if (stepOpts?.hasOtherNotice || stepOpts?.hasSlateNotice) return null;
    const maxChars = Number.isFinite(stepOpts?.maxChars)
      ? Math.min(HANDOFF_MAX_CHARS, stepOpts.maxChars)
      : HANDOFF_MAX_CHARS;
    if (maxChars < 80) return null;

    const list = Array.isArray(messages) ? messages : [];
    let lastStepBoundary = -1;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i];
      const isNotice = m?.source && typeof m.source === 'object' && m.source.form === 'notice';
      if (m && !isNotice && (m.role === 'assistant' || m.role === 'user')) {
        lastStepBoundary = i;
        break;
      }
    }
    const currentStepNotices = list.slice(lastStepBoundary + 1);
    if (currentStepNotices.some((m) => m?.source?.form === 'notice')) return null;

    const rec = index ? index.get(sid) : null;
    let projectId = rec?.projectId && rec.projectId !== UNASSIGNED_ID ? rec.projectId : '';
    const cwd = rec?.cwd || session?.cwd || '';
    if ((!projectId || projectId === UNASSIGNED_ID) && identity?.peekIdentity) {
      const peeked = identity.peekIdentity({ session, sessionId: sid, cwd });
      if (peeked?.projectId && peeked.projectId !== UNASSIGNED_ID) projectId = peeked.projectId;
    }
    const snap = managedStore?.getSnapshot?.({ projectId: projectId || undefined, cwd: cwd || undefined });
    const resolvedPid = snap?.projectId || projectId || '';
    if (resolvedPid && managedStore?.isNoticeSuppressed?.(resolvedPid, { reason: 'external-edit', kind: 'reminder' })) {
      return null;
    }
    const extList = Array.isArray(snap?.externalEdits) ? snap.externalEdits : [];
    if (extList.length === 0) return null;

    const sig = extList
      .map((e) => `${e.relPath}:${e.currentHashPrefix || e.kind || 'mod'}`)
      .sort()
      .join('|');
    let seen = announcedBySession.get(sid);
    if (seen && seen.has(sig)) return null;
    if (!seen) {
      seen = new Set();
      announcedBySession.set(sid, seen);
      while (announcedBySession.size > ATTEMPTED_SESSION_CAP) {
        announcedBySession.delete(announcedBySession.keys().next().value);
      }
    }
    seen.add(sig);

    const filesPreview = extList
      .slice(0, 4)
      .map((e) => sanitizeExportText(e.relPath, 60))
      .filter(Boolean)
      .join(', ');
    const extraCount = extList.length > 4 ? ` (+${extList.length - 4})` : '';
    const lang = /[\u4e00-\u9fff]/.test(String(list.findLast?.((m) => m?.role === 'user')?.content?.[0]?.text || ''))
      ? 'zh'
      : 'en';
    const rawText = lang === 'zh'
      ? `提示：以下项目文档在外部有直接修改，尚未重新核对：${filesPreview}${extraCount}。如需编辑，请先重读对应文件。`
      : `Note: repo docs changed outside Slate (${filesPreview}${extraCount}). Re-read affected files before editing.`;
    const text = sanitizeExportText(rawText, maxChars);
    const id = `ext_${createHash('sha256').update(`${sid}:${sig}`).digest('hex').slice(0, 10)}`;

    return {
      role: 'user',
      id,
      content: [{ type: 'text', text }],
      source: {
        kind: NOTICE_SOURCE_KIND,
        form: NOTICE_FORM,
        purpose: 'external-edit',
        reason: 'external-edit',
        files: extList.slice(0, 4).map((e) => e.relPath),
      },
    };
  };
}

const RULE_STOPWORDS = new Set([
  'that', 'this', 'with', 'from', 'have', 'will', 'your', 'about', 'into', 'when', 'then',
  'before', 'after', 'please', 'should', 'could', 'would', 'make', 'sure', 'code', 'file',
]);

function extractRuleMatchTokens(text) {
  const tokens = new Set();
  const raw = String(text ?? '').toLowerCase();
  for (const m of raw.matchAll(/[a-z0-9_-]{4,}/g)) {
    if (!RULE_STOPWORDS.has(m[0])) tokens.add(m[0]);
  }
  for (const m of raw.matchAll(/[\u4e00-\u9fff]{2,}/g)) {
    const seq = m[0];
    if (seq.length <= 4) {
      tokens.add(seq);
    } else {
      for (let i = 0; i <= seq.length - 2; i += 1) {
        tokens.add(seq.slice(i, i + 2));
      }
    }
  }
  return tokens;
}

/**
 * Active project memories, one per normalized text (`ledgerMemoryId`): a memory written by the
 * former correction learner and the same line from 边聊边记 reach the AI once.
 */
export function uniqueActiveMemories(rules) {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(rules) ? rules : []) {
    if (!r || r.active === false || typeof r.text !== 'string' || !r.text.trim()) continue;
    const key = ledgerMemoryId(r.text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

function noticeTextKey(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Text of every Slate / plugin notice already in the conversation (handoff, relay, cross-sync, …). */
function deliveredNoticeText(messages = []) {
  const parts = [];
  for (const m of messages) {
    if (!m || !(m.source && typeof m.source === 'object' && m.source.form === 'notice')) continue;
    const c = m.content;
    if (typeof c === 'string') parts.push(c);
    else if (Array.isArray(c)) {
      for (const p of c) if (p && p.type === 'text' && typeof p.text === 'string') parts.push(p.text);
    }
  }
  return noticeTextKey(parts.join('\n'));
}

/** True when a notice in this conversation already carried the memory's text. */
function memoryAlreadyDelivered(rule, deliveredText) {
  if (!deliveredText) return false;
  const key = noticeTextKey(sanitizeExportText(rule.text, 140)).slice(0, 60);
  return key.length >= 4 && deliveredText.includes(key);
}

function lastRealUserText(messages = []) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (!m || m.role !== 'user') continue;
    if (m.source && typeof m.source === 'object' && m.source.form === 'notice') continue;
    const c = m.content;
    if (typeof c === 'string') return c;
    if (Array.isArray(c)) {
      return c.filter((p) => p && p.type === 'text' && typeof p.text === 'string').map((p) => p.text).join('\n');
    }
  }
  return '';
}

function realUserTurnCount(messages = []) {
  let count = 0;
  for (const m of messages) {
    if (m && m.role === 'user' && !(m.source && typeof m.source === 'object' && m.source.form === 'notice')) {
      count += 1;
    }
  }
  return count;
}

/**
 * M3 gentle silent project-memory reminder planner (边聊边记 memories, including those the former
 * correction learner wrote). Runs only in pre-step when no other notice is present, never repeats a
 * memory an earlier notice in the same chat already carried, skips muted rules via
 * `managedStore.isNoticeSuppressed`, caps output at 800 chars, and performs zero LLM calls.
 */
export function createRuleNoticePlanner(deps) {
  const { managedStore, identity, index, now = Date.now, onRuleNotice } = deps || {};
  /** @type {Set<string>} `${sessionId}::${ruleId}` */
  const sentBySessionRule = new Set();

  return function planRuleNotice(sid, session, messages, stepOpts = {}) {
    if (!sid) return null;
    if (stepOpts?.hasOtherNotice || stepOpts?.hasSlateNotice) return null;
    const maxChars = Number.isFinite(stepOpts?.maxChars)
      ? Math.min(HANDOFF_MAX_CHARS, stepOpts.maxChars)
      : HANDOFF_MAX_CHARS;
    if (maxChars < 80) return null;

    const list = Array.isArray(messages) ? messages : [];
    // Wait until turn 2+ so turn 1 stays dedicated to first-turn handoff.
    if (realUserTurnCount(list) < 2) return null;

    let lastStepBoundary = -1;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i];
      const isNotice = m?.source && typeof m.source === 'object' && m.source.form === 'notice';
      if (m && !isNotice && (m.role === 'assistant' || m.role === 'user')) {
        lastStepBoundary = i;
        break;
      }
    }
    if (list.slice(lastStepBoundary + 1).some((m) => m?.source?.form === 'notice')) return null;

    const rec = index ? index.get(sid) : null;
    let projectId = rec?.projectId && rec.projectId !== UNASSIGNED_ID ? rec.projectId : '';
    const cwd = rec?.cwd || session?.cwd || '';
    if ((!projectId || projectId === UNASSIGNED_ID) && identity?.peekIdentity) {
      const peeked = identity.peekIdentity({ session, sessionId: sid, cwd });
      if (peeked?.projectId && peeked.projectId !== UNASSIGNED_ID) projectId = peeked.projectId;
    }
    const snap = managedStore?.getSnapshot?.({ projectId: projectId || undefined, cwd: cwd || undefined });
    const resolvedPid = snap?.projectId || projectId || '';
    if (!resolvedPid || !managedStore?.isManaged?.(resolvedPid)) return null;

    const activeRules = uniqueActiveMemories(snap?.rules);
    if (activeRules.length === 0) return null;
    // A memory the first-turn handoff, a relay pack or a cross-chat sync already carried in this
    // conversation is not sent again.
    const deliveredText = deliveredNoticeText(list);

    const userText = lastRealUserText(list);
    if (!userText) return null;
    const userLower = userText.toLowerCase();

    let matchedRule = null;
    for (const r of activeRules) {
      if (sentBySessionRule.has(`${sid}::${r.id}`)) continue;
      if (memoryAlreadyDelivered(r, deliveredText)) {
        sentBySessionRule.add(`${sid}::${r.id}`);
        continue;
      }
      if (managedStore.isNoticeSuppressed?.(resolvedPid, {
        ruleId: r.id,
        reason: 'project-rule-reminder',
        summary: r.text,
        kind: 'reminder',
      })) {
        continue;
      }
      const ruleTokens = extractRuleMatchTokens(r.text);
      let hits = 0;
      for (const tok of ruleTokens) {
        if (userLower.includes(tok)) hits += 1;
      }
      if (hits > 0) {
        matchedRule = r;
        break;
      }
    }
    if (!matchedRule) return null;

    sentBySessionRule.add(`${sid}::${matchedRule.id}`);
    while (sentBySessionRule.size > ATTEMPTED_SESSION_CAP * 2) {
      sentBySessionRule.delete(sentBySessionRule.keys().next().value);
    }

    const lang = /[\u4e00-\u9fff]/.test(userText) ? 'zh' : 'en';
    const cleanRule = sanitizeExportText(matchedRule.text, Math.max(40, maxChars - 60));
    const rawText = lang === 'zh'
      ? `项目规则提示：${cleanRule}`
      : `Project rule note: ${cleanRule}`;
    const text = sanitizeExportText(rawText, maxChars);
    const id = `rule_rem_${createHash('sha256').update(`${sid}:${matchedRule.id}`).digest('hex').slice(0, 10)}`;
    const summary = sanitizeExportText(matchedRule.text, 120);
    const notice = {
      role: 'user',
      id,
      content: [{ type: 'text', text }],
      source: {
        kind: NOTICE_SOURCE_KIND,
        form: NOTICE_FORM,
        purpose: 'rule-reminder',
        reason: 'project-rule-reminder',
        ruleId: matchedRule.id,
        summary,
      },
    };
    if (typeof onRuleNotice === 'function') {
      try {
        onRuleNotice({
          id,
          projectId: resolvedPid,
          sessionId: sid,
          ruleId: matchedRule.id,
          summary,
          text,
          at: now(),
        });
      } catch {
        // Never block pre-step notice delivery.
      }
    }
    return notice;
  };
}

/**
 * M3 background relay handoff preparer driven by `strataBudget` v2 `lines()` (`readRelay`).
 * Stages a compact handoff summary before Strata compaction hits, performing zero LLM calls.
 */
export function createRelayHandoffStager({ ctx, managedStore, identity, index, projects, now = Date.now, onPrepared } = {}) {
  /** @type {Map<string, number>} */
  const stagedAtBySession = new Map();

  return async function maybeStageRelayHandoff(session) {
    const sid = session?.id;
    if (!sid || !managedStore) return { staged: false, reason: 'missing-session' };
    const relay = readRelay(ctx, session);
    if (!relay || relay.ratio < relay.line) {
      return { staged: false, reason: 'below-line', relay };
    }
    const t = now();
    const prevAt = stagedAtBySession.get(sid) || 0;
    if (t - prevAt < 5 * 60 * 1000) {
      return { staged: false, reason: 'recently-staged', relay };
    }

    const rec = index ? index.get(sid) : null;
    let projectId = rec?.projectId && rec.projectId !== UNASSIGNED_ID ? rec.projectId : '';
    const cwd = rec?.cwd || session?.cwd || '';
    if ((!projectId || projectId === UNASSIGNED_ID) && identity?.peekIdentity) {
      const peeked = identity.peekIdentity({ session, sessionId: sid, cwd });
      if (peeked?.projectId && peeked.projectId !== UNASSIGNED_ID) projectId = peeked.projectId;
    }
    if (!projectId || !managedStore.isManaged?.(projectId)) {
      return { staged: false, reason: 'unmanaged', relay };
    }
    stagedAtBySession.set(sid, t);
    while (stagedAtBySession.size > ATTEMPTED_SESSION_CAP) {
      stagedAtBySession.delete(stagedAtBySession.keys().next().value);
    }

    const brief = buildHandoffBrief({
      sessionId: sid,
      session,
      managedStore,
      identity,
      index,
      projects,
      nowMs: t,
      maxChars: HANDOFF_MAX_CHARS,
    });
    if (!brief) {
      return { staged: false, reason: 'empty-brief', relay };
    }
    await managedStore.appendHandoff(brief.projectId, {
      id: `relay_${brief.id}`,
      sessionId: sid,
      sessionTitle: brief.sessionTitle,
      at: t,
      backfilled: Boolean(brief.backfilled),
      backfillNote: brief.backfillNote,
      relayPrepared: true,
      relayRatio: relay.ratio,
      relayLine: relay.line,
      synced: false,
      items: brief.items,
    });
    if (typeof onPrepared === 'function') {
      try {
        onPrepared({ projectId: brief.projectId, sessionId: sid, relay, handoffId: `relay_${brief.id}` });
      } catch {
        // Ignore callback failure.
      }
    }
    return { staged: true, projectId: brief.projectId, handoffId: `relay_${brief.id}`, relay };
  };
}
