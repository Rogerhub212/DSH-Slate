/**
 * Pure state helpers for the M1 4-tab status overlay and 4s handoff light toast (0.3.0 PR-M1-C).
 * Zero DOM / React dependencies; shared between the Client bundle and Node tests.
 */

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
  const projects = Array.isArray(overlayState?.projects) ? overlayState.projects : [];
  const knownIds = new Set(projects.map((p) => p?.projectId).filter(Boolean));
  if (requestedProjectId && (knownIds.size === 0 || knownIds.has(requestedProjectId))) {
    return requestedProjectId;
  }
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

export function ovProjectDisplayName({ projectId = null, snapshot = null, overlayState = null, fallbackName = '' } = {}) {
  const pid = projectId || overlayState?.projectId || null;
  if (pid && Array.isArray(snapshot?.projects)) {
    const sp = snapshot.projects.find((p) => p && p.projectId === pid);
    if (sp && sp.kind !== 'unassigned' && typeof sp.name === 'string' && sp.name.trim()) {
      return sp.name.trim();
    }
  }
  if (pid && Array.isArray(overlayState?.projects)) {
    const op = overlayState.projects.find((p) => p && p.projectId === pid);
    if (op && typeof op.name === 'string' && op.name.trim()) {
      return op.name.trim();
    }
  }
  return fallbackName || 'Project';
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
  return handoffs.filter((h) => h && h.backfilled && !h.synced);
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
  return pending + conflicts + backfills;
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

export function ovReinjectTargetSessionId({ injection = null, projectId = null, currentSessionId = null, snapshot = null } = {}) {
  const sessions = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
  const pid = projectId || null;
  const matchesProject = (s) => s && (!pid || s.projectId === pid);
  if (injection?.sessionId) {
    const match = sessions.find((s) => s && s.id === injection.sessionId && matchesProject(s));
    if (match) return match.id;
  }
  if (currentSessionId) {
    const cur = sessions.find((s) => s && s.id === currentSessionId && matchesProject(s));
    if (cur) return cur.id;
  }
  const anySession = sessions.find((s) => matchesProject(s));
  if (anySession) return anySession.id;
  return injection?.sessionId || currentSessionId || null;
}

export function ovDetectHandoffToast({ snapshot = null, lastSeenId = null, now = Date.now(), fallbackName = 'Project' } = {}) {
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
