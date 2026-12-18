/**
 * Pure state helpers for the M1 4-tab status overlay and 4s handoff light toast (0.3.0 PR-M1-C).
 * Zero DOM / React dependencies; shared between the Client bundle and Node tests.
 */

import { stripInlineMarkdown } from '../plain-text.js';

export const OVERLAY_TABS = Object.freeze(['overview', 'docs', 'rules', 'eco']);
export const OVERLAY_AUTONOMY_CHOICES = Object.freeze(['auto', 'default', 'confirm']);
export const OVERLAY_DOC_SECTIONS = Object.freeze(['spec', 'context', 'decision', 'progress']);
export const HANDOFF_TOAST_MS = 4000;
export const HANDOFF_FRESH_MS = 15000;

export function ovNormalizeTab(tab) {
  return OVERLAY_TABS.includes(tab) ? tab : 'overview';
}

export function ovNormalizeAutonomy(value) {
  return OVERLAY_AUTONOMY_CHOICES.includes(value) ? value : 'default';
}

export function ovFormatTime(at) {
  if (at == null || at === '') return '--:--';
  const ms = typeof at === 'number' ? at : Date.parse(at);
  if (!Number.isFinite(ms) || ms <= 0) return '--:--';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function ovResolveProjectId({ requestedProjectId = null, currentSessionId = null, snapshot = null, overlayState = null } = {}) {
  const reqPid = typeof requestedProjectId === 'string' ? requestedProjectId.trim() : '';
  if (reqPid) {
    return reqPid;
  }
  const projects = Array.isArray(overlayState?.projects) ? overlayState.projects : [];
  const knownIds = new Set(projects.map((p) => p?.projectId).filter(Boolean));
  if (currentSessionId && Array.isArray(snapshot?.sessions)) {
    const cur = snapshot.sessions.find((s) => s && s.id === currentSessionId);
    const sidPid = cur?.projectId;
    if (sidPid && sidPid !== 'unassigned' && (knownIds.size === 0 || knownIds.has(sidPid))) {
      return sidPid;
    }
  }
  if (overlayState?.projectId && (knownIds.size === 0 || knownIds.has(overlayState.projectId))) {
    return overlayState.projectId;
  }
  const managed = projects.find((p) => p && p.managed);
  if (managed?.projectId) return managed.projectId;
  return projects[0]?.projectId || null;
}

export function ovAnonymousProjectName(projectId, fallbackName = '') {
  const raw = typeof projectId === 'string' ? projectId.trim() : '';
  if (raw.length > 6) return `Project ${raw.slice(-6)}`;
  return fallbackName || 'Project';
}

export function ovExtractFolderInfo(rawPath) {
  if (typeof rawPath !== 'string') return { folder: '', parent: '' };
  const trimmed = rawPath.trim();
  if (!trimmed) return { folder: '', parent: '' };
  const isUnc = /^[\\/]{2}/.test(trimmed);
  const withoutDrive = !isUnc ? trimmed.replace(/^[A-Za-z]:/, '') : trimmed;
  const clean = withoutDrive.replace(/[\\/]+$/, '');
  if (!clean) return { folder: '', parent: '' };
  const parts = clean.split(/[\\/]+/).filter(Boolean);
  const cleanParts = parts.filter((seg, idx) => {
    if (idx === 0 && seg === '~') return false;
    return true;
  });
  if (isUnc && cleanParts.length <= 1) return { folder: '', parent: '' };
  if (cleanParts.length === 0) return { folder: '', parent: '' };
  const folder = cleanParts[cleanParts.length - 1] || '';
  if (!folder || folder === '.' || folder === '..') return { folder: '', parent: '' };
  const parentIdx = cleanParts.length - 2;
  let parent = parentIdx >= 0 ? cleanParts[parentIdx] : '';
  if (!parent || parent === '.' || parent === '..' || /^(?:users|home)$/i.test(parent)) {
    parent = '';
  } else if (isUnc && parentIdx === 0) {
    parent = '';
  } else if (parentIdx === 1 && /^(?:users|home)$/i.test(cleanParts[0])) {
    parent = '';
  }
  return { folder, parent };
}

export function ovSanitizeProjectLabel(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/[\\/]/.test(trimmed) || /^[A-Za-z]:/.test(trimmed) || trimmed === '.' || trimmed === '..' || trimmed === '~') {
    return ovExtractFolderInfo(trimmed).folder;
  }
  return trimmed;
}

export function ovResolveSafeLabelParts(nameCandidates = [], rootCandidates = [], isSafe = null) {
  const safeInput = (val) => {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed) return '';
    if (typeof isSafe === 'function' && !isSafe(trimmed)) return '';
    return trimmed;
  };
  let rootFolder = '';
  let rootParent = '';
  for (const rawRoot of rootCandidates) {
    const safeRoot = safeInput(rawRoot);
    if (!safeRoot) continue;
    const info = ovExtractFolderInfo(safeRoot);
    if (!info.folder) continue;
    rootFolder = typeof isSafe === 'function' && !isSafe(info.folder) ? '' : info.folder;
    rootParent = info.parent && (typeof isSafe !== 'function' || isSafe(info.parent)) ? info.parent : '';
    if (rootFolder) break;
  }
  let explicitName = '';
  let explicitParent = '';
  for (const raw of nameCandidates) {
    const safeRaw = safeInput(raw);
    if (!safeRaw) continue;
    const isConfirmedRootFolder = rootFolder && !/[\\/]/.test(safeRaw) && safeRaw === rootFolder;
    const label = isConfirmedRootFolder ? safeRaw : ovSanitizeProjectLabel(safeRaw);
    if (!label) continue;
    if (typeof isSafe === 'function' && !isSafe(label)) continue;
    explicitName = label;
    if (label !== safeRaw) {
      const parent = ovExtractFolderInfo(safeRaw).parent;
      explicitParent = parent && (typeof isSafe !== 'function' || isSafe(parent)) ? parent : '';
    }
    break;
  }
  return {
    baseName: explicitName || rootFolder || '',
    parent: explicitParent || rootParent || '',
  };
}

export function ovDisambiguateProjectEntries(entries) {
  const baseCounts = new Map();
  for (const item of entries) {
    baseCounts.set(item.baseName, (baseCounts.get(item.baseName) || 0) + 1);
  }
  const groups = new Map();
  for (const item of entries) {
    if (!item.isFallback && (baseCounts.get(item.baseName) || 0) > 1) {
      if (!groups.has(item.baseName)) groups.set(item.baseName, []);
      groups.get(item.baseName).push(item);
    }
  }
  const allBaseNames = new Set(entries.map((e) => e.baseName));
  const claimed = new Set();
  const provisional = new Array(entries.length);
  for (let i = 0; i < entries.length; i += 1) {
    const item = entries[i];
    if ((baseCounts.get(item.baseName) || 0) === 1) {
      provisional[i] = item.baseName;
      claimed.add(item.baseName);
    }
  }
  for (let i = 0; i < entries.length; i += 1) {
    if (provisional[i] !== undefined) continue;
    const item = entries[i];
    const peers = (!item.isFallback ? groups.get(item.baseName) : null) || [];
    if (!item.isFallback && item.parent) {
      const parentUnique = peers.filter((p) => p.parent === item.parent).length === 1;
      const candidate = `${item.baseName} (${item.parent})`;
      if (parentUnique && !allBaseNames.has(candidate) && !claimed.has(candidate)) {
        provisional[i] = candidate;
        claimed.add(candidate);
        continue;
      }
    }
    const pid = String(item.projectId || '');
    const lengths = [4, 6, 8, 12, pid.length].filter((n, idx, arr) => n > 0 && arr.indexOf(n) === idx);
    let chosen = '';
    for (const len of lengths) {
      const suffix = pid.slice(-len);
      const candidate = `${item.baseName} (${suffix})`;
      const peerSharesSuffix = peers.some((p) => p !== item && String(p.projectId || '').slice(-len) === suffix);
      if (!peerSharesSuffix && !allBaseNames.has(candidate) && !claimed.has(candidate)) {
        chosen = candidate;
        break;
      }
    }
    if (!chosen) {
      for (const len of lengths) {
        const candidate = `${item.baseName} (${pid.slice(-len)})`;
        if (!allBaseNames.has(candidate) && !claimed.has(candidate)) {
          chosen = candidate;
          break;
        }
      }
    }
    if (!chosen) {
      let n = 2;
      while (claimed.has(`${item.baseName} (#${n})`)) n += 1;
      chosen = `${item.baseName} (#${n})`;
    }
    provisional[i] = chosen;
    claimed.add(chosen);
  }
  return entries.map((item, i) => ({
    projectId: item.projectId,
    name: provisional[i],
    baseName: item.baseName,
    parent: item.parent || '',
    isFallback: Boolean(item.isFallback),
  }));
}

export function ovProjectDisplayName({ projectId = null, snapshot = null, overlayState = null, fallbackName = '' } = {}) {
  const pid = projectId || overlayState?.projectId || null;
  const trustedOrSanitized = (raw, alreadySanitized) => {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (alreadySanitized && !/[\\/]/.test(trimmed) && trimmed !== '.' && trimmed !== '..' && trimmed !== '~') {
      return trimmed;
    }
    return ovSanitizeProjectLabel(trimmed);
  };
  if (pid && Array.isArray(overlayState?.projects)) {
    const op = overlayState.projects.find((p) => p && p.projectId === pid);
    const opName = trustedOrSanitized(op?.name, true);
    if (opName) return opName;
  }
  const snapSanitized = snapshot?.v === 3;
  const latest = snapshot?.latestHandoff;
  const latestName = pid && latest && latest.projectId === pid ? trustedOrSanitized(latest.projectLabel, snapSanitized) : '';
  let spName = '';
  if (pid && pid !== 'unassigned' && Array.isArray(snapshot?.projects)) {
    const sp = snapshot.projects.find((p) => p && p.projectId === pid);
    spName = trustedOrSanitized(sp?.name, snapSanitized);
  }
  if (spName && (!latestName || (spName !== latestName && spName.startsWith(`${latestName} (`)))) {
    return spName;
  }
  if (latestName) return latestName;
  if (spName) return spName;
  if (pid) {
    return ovAnonymousProjectName(pid, fallbackName);
  }
  return fallbackName || 'Project';
}

export function ovSafeErrorKey(err, fallbackKey = 'overlay.actionFailed') {
  const code = typeof err?.code === 'string' ? err.code : '';
  if (code === 'slate/unavailable') return 'overlay.error.unavailable';
  if (code === 'slate/invalid-project') return 'overlay.error.invalidProject';
  if (code === 'slate/invalid-params') return 'overlay.error.invalidParams';
  return fallbackKey;
}

export function ovActionFailureSpec(res) {
  const reason = typeof res?.reason === 'string' ? res.reason : '';
  if (reason === 'evidence-mismatch') {
    return {
      key: 'overlay.notice.evidenceMismatch',
      params: { expected: res?.expectedPassCount ?? '?', observed: res?.observedPassed ?? '?' },
      refresh: false,
    };
  }
  if (reason === 'missing-passing-evidence') {
    return {
      key: 'overlay.notice.missingPassingEvidence',
      params: { expected: res?.expectedPassCount ?? '?' },
      refresh: false,
    };
  }
  if (reason === 'cannot-lower-expected-pass-count') {
    return {
      key: 'overlay.notice.cannotLowerExpectedPass',
      params: { expected: res?.expectedPassCount ?? '?' },
      refresh: false,
    };
  }
  if (reason === 'quote-not-found' || reason === 'quote-mismatch') {
    return { key: 'overlay.notice.quoteNotFound', params: undefined, refresh: false };
  }
  if (reason === 'conflict') {
    return { key: 'overlay.notice.conflictBlocked', params: undefined, refresh: true };
  }
  if (reason === 'edit-not-found' || reason === 'not-pending') {
    return { key: 'overlay.notice.notPending', params: undefined, refresh: true };
  }
  if (reason === 'not-applied') {
    return { key: 'overlay.notice.notApplied', params: undefined, refresh: true };
  }
  if (reason === 'nothing-to-undo') {
    return { key: 'overlay.notice.nothingToUndo', params: undefined, refresh: true };
  }
  if (reason === 'duplicate-target-id') {
    return { key: 'overlay.notice.duplicateTargetId', params: undefined, refresh: true };
  }
  if (reason === 'rule-not-found') {
    return { key: 'overlay.notice.ruleNotFound', params: undefined, refresh: true };
  }
  if (reason === 'injection-not-found') {
    return { key: 'overlay.notice.injNotFound', params: undefined, refresh: true };
  }
  if (reason === 'handoff-not-found') {
    return { key: 'overlay.notice.handoffNotFound', params: undefined, refresh: true };
  }
  if (reason === 'empty-rule-text') {
    return { key: 'overlay.notice.emptyRuleText', params: undefined, refresh: false };
  }
  if (reason === 'deliverer-unavailable' || reason === 'empty-notice' || reason === 'delivery-failed' || reason === 'duplicate-notice' || reason === 'budget-exhausted') {
    return { key: 'overlay.notice.reinjectBlocked', params: undefined, refresh: false };
  }
  if (reason === 'missing-repo-root' || reason === 'invalid-repo-root') {
    return { key: 'overlay.notice.missingRepoRoot', params: undefined, refresh: false };
  }
  if (reason === 'repo-root-mismatch' || reason === 'init-token-root-mismatch') {
    return { key: 'overlay.notice.repoRootMismatch', params: undefined, refresh: true };
  }
  if (reason === 'init-token-params-mismatch') {
    return { key: 'overlay.notice.initParamsMismatch', params: undefined, refresh: false };
  }
  if (reason === 'init-token-required' || reason === 'invalid-or-used-init-token' || reason === 'init-token-project-mismatch') {
    return { key: 'overlay.notice.initTokenInvalid', params: undefined, refresh: false };
  }
  if (reason === 'unavailable') {
    return { key: 'overlay.notice.mem0Unavailable', params: undefined, refresh: true };
  }
  if (reason === 'unconfirmed') {
    return { key: 'overlay.notice.mem0Unconfirmed', params: undefined, refresh: false };
  }
  if (reason === 'empty-or-unsafe' || reason === 'invalid-rule-id') {
    return { key: 'overlay.notice.mem0Unsafe', params: undefined, refresh: false };
  }
  if (reason === 'promoted-local-save-failed') {
    return { key: 'overlay.notice.mem0LocalSaveFailed', params: undefined, refresh: true };
  }
  if (reason === 'rule-inactive') {
    return { key: 'overlay.notice.ruleInactive', params: undefined, refresh: true };
  }
  if (reason === 'rule-text-mismatch') {
    return { key: 'overlay.notice.ruleTextMismatch', params: undefined, refresh: true };
  }
  if (reason === 'cannot-mute-handoff') {
    return { key: 'overlay.notice.cannotMuteHandoff', params: undefined, refresh: false };
  }
  return { key: 'overlay.actionFailed', params: undefined, refresh: false };
}

/** Deterministic 64-bit FNV-1a digest shared identically between Client UI and RPC verification. */
export function ovTextDigest(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x84222325;
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code ^ ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `d_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function ovPendingEdits(overlayState) {
  const edits = Array.isArray(overlayState?.edits) ? overlayState.edits : [];
  return edits.filter((e) => e && e.status === 'pending');
}

export function ovSortedEdits(overlayState) {
  const edits = Array.isArray(overlayState?.edits) ? [...overlayState.edits] : [];
  edits.sort((a, b) => (Number(b?.at) || 0) - (Number(a?.at) || 0));
  return edits;
}

export function ovUnsyncedBackfills(overlayState) {
  const handoffs = Array.isArray(overlayState?.handoffs) ? overlayState.handoffs : [];
  // 0.3.2: relay pre-saves (`relayPrepared`) are an internal step of 带着进度开新对话, not a
  // decision for the user, so they never count as 待确认.
  return handoffs.filter((h) => h && h.backfilled && !h.synced && !h.relayPrepared);
}

export function ovLatestHandoff(overlayState) {
  const handoffs = Array.isArray(overlayState?.handoffs) ? overlayState.handoffs : [];
  if (handoffs.length === 0) return null;
  const sorted = [...handoffs].sort((a, b) => (Number(b?.at) || 0) - (Number(a?.at) || 0));
  return sorted[0] || null;
}

export function ovSortedInjections(overlayState) {
  const list = Array.isArray(overlayState?.injections) ? [...overlayState.injections] : [];
  list.sort((a, b) => (Number(b?.at) || 0) - (Number(a?.at) || 0));
  return list;
}

export function ovAttentionCount(overlayState) {
  if (!overlayState || typeof overlayState !== 'object') return 0;
  const pending = ovPendingEdits(overlayState).length;
  const conflicts = Array.isArray(overlayState.conflicts) ? overlayState.conflicts.length : 0;
  const backfills = ovUnsyncedBackfills(overlayState).length;
  const externalEdits = Array.isArray(overlayState.externalEdits) ? overlayState.externalEdits.length : 0;
  return pending + conflicts + backfills + externalEdits;
}

export function ovDocCounts(overlayState) {
  const doc = overlayState?.doc && typeof overlayState.doc === 'object' ? overlayState.doc : {};
  const counts = { spec: 0, context: 0, decision: 0, progress: 0, total: 0 };
  for (const key of OVERLAY_DOC_SECTIONS) {
    const items = Array.isArray(doc[key]) ? doc[key] : [];
    const active = items.filter((it) => it && it.status !== 'superseded').length;
    counts[key] = active;
    counts.total += active;
  }
  return counts;
}

export function ovActiveRulesCount(overlayState) {
  const rules = Array.isArray(overlayState?.rules) ? overlayState.rules : [];
  return rules.filter((r) => r && r.active !== false).length;
}

export function ovReinjectTargetSessionId({ projectId = null, currentSessionId = null, snapshot = null } = {}) {
  if (!projectId || !currentSessionId) return null;
  const sessions = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
  const cur = sessions.find((s) => s && s.id === currentSessionId);
  if (!cur || cur.projectId !== projectId) return null;
  return cur.id;
}

export function ovDetectHandoffToast({ snapshot = null, overlayState = null, lastSeenId = null, now = Date.now(), fallbackName = 'Project' } = {}) {
  const h = snapshot?.latestHandoff;
  if (!h || typeof h !== 'object' || !h.id) return null;
  if (h.id === lastSeenId) return null;
  const atMs = typeof h.at === 'number' ? h.at : Date.parse(h.at);
  if (!Number.isFinite(atMs) || atMs <= 0) return null;
  const age = now - atMs;
  if (age > HANDOFF_FRESH_MS || age < -5000) return null;
  const projectName = ovProjectDisplayName({
    projectId: h.projectId || null,
    snapshot,
    overlayState,
    fallbackName,
  });
  return {
    id: h.id,
    projectId: h.projectId || null,
    sessionId: h.sessionId || null,
    projectName,
    at: atMs,
    backfilled: Boolean(h.backfilled),
  };
}

export function ovFamilyRowInfo(caps, name) {
  const entry = caps?.family?.[name];
  if (entry && typeof entry === 'object' && entry.state) {
    return { state: entry.state, detail: entry.detail || '' };
  }
  if (typeof entry === 'string' && entry) {
    return { state: entry, detail: '' };
  }
  if (name === 'strata' && caps?.strata) return { state: 'linked', detail: caps.strataLines ? 'v2' : 'v1' };
  if (name === 'mem0' && caps?.mem0Context) return { state: 'linked', detail: 'v1' };
  return { state: 'absent', detail: '' };
}

/**
 * Pure helpers for the v3 invisible project ledger, Recap capsule, Strata drawer & copy summary (0.3.2).
 */
export const V3_RECAP_AWAY_MINUTES_MIN = 3;

export function ovSessionHasSubstantiveConversation(snapshot, currentSessionId) {
  if (!snapshot || !Array.isArray(snapshot.sessions) || !currentSessionId) return false;
  const rec = snapshot.sessions.find((s) => s && s.id === currentSessionId);
  if (!rec) return false;
  if (Number(rec.turn) >= 1) return true;
  if (rec.live === true) return true;
  if (typeof rec.progress === 'string' && rec.progress.trim()) return true;
  if (Array.isArray(rec.evidence) && rec.evidence.length > 0) return true;
  return false;
}

export function ovDeterministicPendingSession({ snapshot = null, overlayState = null, currentProjectId = null, currentSessionId = null } = {}) {
  const ledgerPending = overlayState?.v3Ledger?.pendingSession;
  if (ledgerPending && ledgerPending.sessionId && ledgerPending.sessionId !== currentSessionId) {
    return ledgerPending;
  }
  const sessions = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
  let doneCandidate = null;
  for (const s of sessions) {
    if (!s || !s.id || s.id === currentSessionId) continue;
    if (currentProjectId && s.projectId && s.projectId !== currentProjectId) continue;
    if (s.state === 'approval' || s.state === 'question') {
      return {
        sessionId: s.id,
        title: typeof s.title === 'string' ? s.title : '',
        kind: s.state,
      };
    }
    if (s.state === 'done' && !doneCandidate && s.doneAt) {
      const doneAtMs = Date.parse(s.doneAt);
      if (Number.isFinite(doneAtMs) && Date.now() - doneAtMs <= 120_000) {
        doneCandidate = {
          sessionId: s.id,
          title: typeof s.title === 'string' ? s.title : '',
          kind: 'done',
        };
      }
    }
  }
  return doneCandidate;
}

export function ovBuildPlainSummaryText(t, { projectName = '', ledger = null } = {}) {
  if (!ledger) return '';
  const nowLine = ledger.progressRecap?.now || t('ledger.recap.emptyNow');
  const nextLine = ledger.progressRecap?.next || t('ledger.recap.emptyNext');
  const memories = Array.isArray(ledger.memories) ? ledger.memories : [];
  const openTodos = Array.isArray(ledger.todos) ? ledger.todos.filter((td) => td && !td.done) : [];
  const none = `- ${t('ledger.summary.none')}`;
  const md = (x) => stripInlineMarkdown(x).replace(/\s+/g, ' ').trim();
  const lines = [
    t('ledger.summary.projLine', { project: projectName || ledger.projectName || '' }),
    '',
    t('ledger.summary.recapHeading'),
    `- ${md(nowLine)}`,
    `- ${md(nextLine)}`,
    '',
    t('ledger.summary.memoryHeading'),
    ...(memories.length
      ? memories.map((m) => `- ${md(m.text)}${m.global && ledger.trioActive ? t('ledger.summary.globalSuffix') : ''}`)
      : [none]),
    '',
    t('ledger.summary.todoHeading'),
    ...(openTodos.length ? openTodos.map((td) => `- ${md(td.text)}`) : [none]),
  ];
  return lines.join('\n');
}

/** ④ 边聊边记: text for the latest auto-ledger operation strip. */
export function ovAutoActivityText(t, activity, trioActive = false) {
  const a = activity || {};
  if (a.kind === 'replace_memory') {
    return a.mem0Superseded && trioActive
      ? t('ledger.auto.replaceTrio', { old: a.oldText || '' })
      : t('ledger.auto.replace', { old: a.oldText || '' });
  }
  if (a.kind === 'add_todo') return t('ledger.auto.addTodo', { text: a.text || '' });
  if (a.kind === 'done_todo') return t('ledger.auto.doneTodo', { text: a.text || '' });
  return t('ledger.auto.addMemory', { text: a.text || '' });
}

/** ④ 边聊边记: text after an auto-ledger operation was reverted. */
export function ovAutoUndoneText(t, res, trioActive = false) {
  const r = res || {};
  if (r.kind === 'replace_memory') {
    return r.mem0Restored && trioActive
      ? t('ledger.undone.replaceTrio', { old: r.oldText || '' })
      : t('ledger.undone.replace', { old: r.oldText || '' });
  }
  if (r.kind === 'add_todo') return t('ledger.undone.addTodo', { text: r.text || '' });
  if (r.kind === 'done_todo') return t('ledger.undone.doneTodo', { text: r.text || '' });
  return t('ledger.undone.addMemory', { text: r.text || '' });
}
