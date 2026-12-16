/**
 * Aggregated read-only snapshot (SPEC §5.3, FR-07) and its push hub (§5.1 / §5.3).
 *
 * Contract: `test/fixtures/snapshot-v3.json`. The snapshot never carries an absolute
 * path; `cwd` stays in Host memory. Text that needs a localized prefix is sent bare and
 * the Client adds the prefix from `line2.kind` (`待审批：`, `报错：`, `阶段：`, …); an
 * empty `title` means "no title known" and the Client shows `会话 <短ID>`; the
 * unassigned project has `name: ''` and `kind: 'unassigned'`.
 */

import { compactCommandTitle } from './legacy.js';
import { stripLeadingDirectoryCommands } from './shell-command.js';
import { displayRank, effectiveState, needsAttention } from './state-machine.js';
import { countsAsCheck, runnerSigOf } from './observer.js';
import { snapshotSettings } from './settings.js';
import { RATIO_SHOW_MIN, RATIO_RED_MIN } from './interop.js';
import { UNASSIGNED_ID } from './identity.js';
import { redactSecrets, stripHostTempPaths } from './redact.js';
import { ovDisambiguateProjectEntries, ovExtractFolderInfo, ovSanitizeProjectLabel } from './ui/overlay-model.js';

export const SNAPSHOT_MAX_BYTES = 64 * 1024;
export const PUSH_COALESCE_MS = 250;
export const DONE_KEEP_ON_TRIM = 30;
export const REMINDER_LOG_ON_TRIM = 20;

const iso = (ms) => (typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString() : null);

function anonymousProjectLabel(projectId) {
  const raw = String(projectId || '').trim();
  return raw.length > 6 ? `Project ${raw.slice(-6)}` : 'Project';
}

function shortCommand(cmd) {
  return compactCommandTitle(stripLeadingDirectoryCommands(String(cmd || '')), 48);
}

/** Display title by §2.5.1 priority ('' when none is known). */
export function titleOf(rec) {
  const candidates = [rec.listTitle, rec.projcacheTitle, rec.eventTitle];
  for (const c of candidates) if (typeof c === 'string' && c.trim()) return c.trim();
  if (typeof rec.firstUserText === 'string' && rec.firstUserText.trim()) return Array.from(rec.firstUserText.trim()).slice(0, 40).join('');
  return '';
}

/** Second row (§4.3), as `{ kind, text }`. */
export function line2Of(rec, state) {
  if (state === 'approval') return { kind: 'approval', text: rec.approval?.command || rec.approval?.toolName || '' };
  if (state === 'question') return { kind: 'question', text: rec.question?.text || '' };
  if (state === 'error') return { kind: 'error', text: rec.error?.message || rec.error?.code || '' };
  if (state === 'failing') {
    const failed = [...rec.evidence].reverse().find((e) => e.status === 'failed' && countsAsCheck(e)) || [...rec.evidence].reverse().find((e) => e.status === 'failed');
    if (failed) {
      const code = typeof failed.exitCode === 'number' ? `exit ${failed.exitCode} · ` : '';
      return { kind: 'failing', text: `${code}${shortCommand(failed.command)}` };
    }
    return { kind: 'failing', text: '' };
  }
  if (state === 'interrupted') return { kind: 'interrupted', text: '' };
  // A failed non-check (probe, temp script, B-tier guess) is not the row's evidence line.
  const last = rec.evidence.filter((e) => e.interesting !== false).slice(-1)[0];
  if (last) {
    const head = last.counts
      ? `${last.counts.passed}/${last.counts.total} ${last.status === 'passed' ? 'PASS' : 'FAIL'}`
      : `exit ${typeof last.exitCode === 'number' ? last.exitCode : (last.status === 'passed' ? 0 : '?')}`;
    return { kind: 'evidence', text: `${head} · ${shortCommand(last.command)}` };
  }
  if (rec.todo && rec.todo.total > 0) {
    return { kind: 'todo', text: `todo ${rec.todo.done}/${rec.todo.total}${rec.todo.current ? ` · ${rec.todo.current}` : ''}` };
  }
  if (rec.progress) return { kind: 'progress', text: rec.progress };
  const fold = rec.folds[rec.folds.length - 1];
  if (fold?.topic) return { kind: 'milestone', text: fold.topic };
  return { kind: 'none', text: '' };
}

/**
 * Board thresholds carried by a pressure sample (`samplePressure`): `{ showMin, redMin,
 * fromLines }`, rounded to two decimals like the published `ratio` so the client's check on
 * the rounded ratio agrees with this one. A missing or inconsistent pair falls back to
 * 0.65 / 0.75.
 */
export function ratioThresholds(sample) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  if (ok(sample?.showMin) && ok(sample?.redMin) && sample.redMin >= sample.showMin) {
    return { showMin: Math.round(sample.showMin * 100) / 100, redMin: Math.round(sample.redMin * 100) / 100, fromLines: true };
  }
  return { showMin: RATIO_SHOW_MIN, redMin: RATIO_RED_MIN, fromLines: false };
}

/**
 * Output-boundary backstop (§5.3 / §5.6): the free text of a session entry (title, second
 * line, failed command) never carries a host temp path, even from a record built before
 * the sources were cleaned. The sources already go through `redactLine`.
 */
function scrubEntryText(entry) {
  if (entry.title) entry.title = stripHostTempPaths(entry.title);
  if (entry.line2?.text) entry.line2 = { ...entry.line2, text: stripHostTempPaths(entry.line2.text) };
  if (entry.failure?.command) entry.failure.command = stripHostTempPaths(entry.failure.command);
}

/**
 * Build the snapshot body (everything except `revision`).
 * @param {{
 *   records: Iterable<object>,
 *   projects: Map<string, { name: string, kind: string, revision: number }>,
 *   checklistFor?: (projectId: string) => object | null,
 *   settings: object,
 *   capabilities: object,
 *   now: number,
 *   reconciledAt: number,
 *   eventAt: number,
 *   userActedAt?: number,
 *   reminders?: { sessionReminder: (rec: object) => object | null, projectLog: (projectId: string) => object[], verified: (rec: object, state: string) => boolean, escalated: (rec: object) => boolean, escalatedAt?: (rec: object) => number, failingOwned?: (rec: object) => boolean, stateAckOf?: (rec: object) => { state: string, stateAt: number, at: number } | null, takenOverBy: (id: string) => string | null },
 * }} input
 */
export function buildSnapshotBody(input) {
  const { settings, capabilities, now } = input;
  const reminders = input.reminders || null;
  const sessions = [];
  const counts = new Map();
  for (const rec of input.records) {
    // AC-06 backstop (user 2026-12-02): a record marked as a subagent never reaches the board.
    if (!rec.projectId || rec.hidden || rec.subagent) continue;
    // 0.2.2 「知道了」 on a failing / error: the state reads idle until the next turn.
    const ack = reminders?.stateAckOf ? reminders.stateAckOf(rec) : null;
    const state = effectiveState(rec, now, settings.recentDoneHours, ack);
    const lastActivity = Math.max(rec.lastEventAt || 0, rec.updatedAt || 0, rec.logMtime || 0);
    const entry = {
      id: rec.id,
      projectId: rec.projectId,
      title: titleOf(rec),
      branch: rec.branch || null,
      state,
      stateAt: iso(rec.stateAt || lastActivity),
      lastActivityAt: iso(lastActivity),
      live: Boolean(rec.live),
      line2: line2Of(rec, state),
      doneAt: state === 'done' ? iso(rec.doneAt) : null,
      milestoneSaved: false,
      // Reminders (§2.11, §5.3): the escalation flag, "done and verified", take-over, latest reminder.
      escalated: reminders ? reminders.escalated(rec) : Boolean(rec.escalated),
      // M11 (additive): when the escalation began, so a reconnecting Dock does not replay an old one (§4.8.1).
      escalatedAt: null,
      verified: reminders ? Boolean(reminders.verified(rec, state)) : false,
      takenOverBy: (typeof rec.takenOverBy === 'string' && rec.takenOverBy) || reminders?.takenOverBy?.(rec.id) || null,
      reminder: reminders ? reminders.sessionReminder(rec) : null,
      // 0.2.2 (user 2026-12-05): the reminder engine handles this `failing` (held the turn
      // with a reminder, or the user acknowledged it). Not "needs you" until it escalates.
      failingOwned: state === 'failing' && Boolean(reminders?.failingOwned ? reminders.failingOwned(rec) : rec.slateOwnedFailing),
    };
    if (entry.escalated) {
      const at = reminders?.escalatedAt ? reminders.escalatedAt(rec) : rec.escalatedAt;
      entry.escalatedAt = iso(at);
    }
    // 0.2.2 (additive): the failed check of a failing row in 需要确认 (three layers: exit code,
    // time, "N-th this turn", the whole command up to 3 lines), for a failing state or an
    // escalated session (its failing reminder may outlive the state).
    if (state === 'failing' || (entry.escalated && entry.reminder?.kind === 'failing')) {
      const failed = [...rec.evidence].reverse().find((e) => e.status === 'failed' && countsAsCheck(e));
      if (failed) {
        const sig = runnerSigOf(failed.command);
        const nth = reminders?.turnFailCount ? reminders.turnFailCount(rec, sig) : 0;
        entry.failure = { command: failed.command, exitCode: typeof failed.exitCode === 'number' ? failed.exitCode : null, at: iso(failed.at), nth: Number.isInteger(nth) ? nth : 0 };
      }
    }
    // 0.2.2 (additive): the grey 「已处理」 row of an acknowledged failing / error, kept as long
    // as recently done (NOTES decision 4); the second line still says what it was.
    if (ack && state === 'idle' && now - ack.at <= settings.recentDoneHours * 3600 * 1000) {
      entry.ackedState = ack.state;
      entry.ackedAt = iso(ack.at);
      entry.line2 = line2Of(rec, ack.state);
    }
    // §4.4 "Resume": a session our records call interrupted may still run in another DSH process.
    if (rec.runningElsewhere === true && !rec.live) entry.elsewhere = true;
    const ratio = rec.ratio?.ratio;
    // §4.6 thresholds: this session's Strata v2 lines when the sample carried them, else the
    // fixed 0.65 / 0.75 (Strata v1, `lines()` failed, or a record without them).
    const th = ratioThresholds(rec.ratio);
    if (capabilities.strata && rec.live && typeof ratio === 'number' && ratio >= th.showMin) {
      entry.ratio = Math.round(ratio * 100) / 100;
      // When the ratio was sampled (turn end or reconcile): the client shows it as "read {time}".
      if (rec.ratio.at) entry.ratioAt = iso(rec.ratio.at);
      if (th.fromLines) {
        entry.ratioShowMin = th.showMin;
        entry.ratioRedMin = th.redMin;
      }
    }
    scrubEntryText(entry);
    sessions.push(entry);
    const c = counts.get(rec.projectId) || { attention: 0, running: 0, done: 0 };
    if (needsAttention(state, entry.escalated, entry.failingOwned)) c.attention += 1;
    else if (state === 'running') c.running += 1;
    else if (state === 'done' || entry.failingOwned) c.done += 1;
    counts.set(rec.projectId, c);
  }
  sessions.sort((a, b) => (displayRank(a.state, a.escalated, a.failingOwned) - displayRank(b.state, b.escalated, b.failingOwned)) || String(b.lastActivityAt).localeCompare(String(a.lastActivityAt)));

  for (const pid of input.extraProjectIds || []) {
    if (typeof pid === 'string' && pid && !counts.has(pid)) counts.set(pid, { attention: 0, running: 0, done: 0 });
  }
  const cwdByPid = new Map();
  for (const rec of input.records || []) {
    if (rec && !rec.hidden && rec.cwd && rec.projectId && !cwdByPid.has(rec.projectId)) {
      cwdByPid.set(rec.projectId, rec.cwd);
    }
  }
  const latestPid = input.latestHandoff && typeof input.latestHandoff === 'object' && input.latestHandoff.id
    ? String(input.latestHandoff.projectId || '')
    : '';
  const allKnownPids = new Set(counts.keys());
  if (input.projects instanceof Map) {
    for (const pid of input.projects.keys()) allKnownPids.add(pid);
  }
  if (latestPid) allKnownPids.add(latestPid);
  allKnownPids.delete(UNASSIGNED_ID);

  const pMetaByPid = new Map();
  const baseNameByPid = new Map();
  const disambiguateInputs = [];
  for (const pid of allKnownPids) {
    const meta = (input.projects instanceof Map ? input.projects.get(pid) : null) || {};
    const pMeta = typeof input.projectMetaFor === 'function' ? (input.projectMetaFor(pid) || {}) : {};
    pMetaByPid.set(pid, pMeta);
    const rawName = typeof meta.name === 'string' ? meta.name.trim() : '';
    const explicitName = ovSanitizeProjectLabel(rawName);
    const explicitParent = rawName && explicitName !== rawName ? ovExtractFolderInfo(rawName).parent : '';
    const rawRoot = [meta.repoRoot, meta.root, pMeta.repoRoot, cwdByPid.get(pid)]
      .find((v) => typeof v === 'string' && v.trim())?.trim() || '';
    const rootInfo = ovExtractFolderInfo(rawRoot);
    const rawBase = explicitName || rootInfo.folder || '';
    const safeBase = rawBase && redactSecrets(rawBase) === rawBase ? rawBase : '';
    const rawParent = explicitParent || rootInfo.parent || '';
    const safeParent = rawParent && redactSecrets(rawParent) === rawParent ? rawParent : '';
    if (safeBase) {
      baseNameByPid.set(pid, safeBase);
      disambiguateInputs.push({ projectId: pid, baseName: safeBase, parent: safeParent, isFallback: false });
    }
  }
  const displayNameByPid = new Map(
    ovDisambiguateProjectEntries(disambiguateInputs).map((e) => [e.projectId, e.name]),
  );

  const projects = [];
  const m9 = m9ProjectTally(sessions);
  for (const [projectId, c] of counts) {
    const meta = input.projects.get(projectId) || {};
    const unassigned = projectId === UNASSIGNED_ID;
    const pMeta = !unassigned ? (pMetaByPid.get(projectId) || {}) : {};
    const mode = unassigned ? 'auto' : (pMeta.mode === 'code' || pMeta.mode === 'general' ? pMeta.mode : (meta.mode === 'code' || meta.mode === 'general' ? meta.mode : 'auto'));
    const detectedMode = unassigned ? 'general' : (pMeta.detectedMode === 'general' ? 'general' : 'code');
    const effectiveMode = unassigned ? 'general' : (pMeta.effectiveMode === 'general' ? 'general' : (mode === 'general' ? 'general' : (mode === 'code' ? 'code' : detectedMode)));
    projects.push({
      projectId,
      name: unassigned ? '' : (displayNameByPid.get(projectId) || ''),
      kind: unassigned ? 'unassigned' : (meta.kind || 'cwd'),
      revision: unassigned ? 0 : (Number.isInteger(meta.revision) ? meta.revision : 0),
      background: null,
      mode,
      detectedMode,
      effectiveMode,
      rulesCount: unassigned ? 0 : (Number.isInteger(pMeta.rulesCount) ? pMeta.rulesCount : 0),
      suggestionsCount: unassigned ? 0 : (Number.isInteger(pMeta.suggestionsCount) ? pMeta.suggestionsCount : 0),
      rulesFileError: unassigned ? false : Boolean(pMeta.rulesFileError),
      ...m9ProjectFields(projectId, unassigned, m9, input),
      counts: c,
      reminderLog: reminders ? reminders.projectLog(projectId) : [],
    });
  }
  projects.sort((a, b) => (a.projectId === UNASSIGNED_ID) - (b.projectId === UNASSIGNED_ID) || (b.counts.attention - a.counts.attention) || a.name.localeCompare(b.name));

  const body = {
    v: 3,
    reconciledAt: iso(input.reconciledAt),
    eventAt: iso(input.eventAt),
    userActedAt: iso(input.userActedAt),
    truncated: false,
    settings: snapshotSettings(settings, { strataLines: Boolean(capabilities.strataLines), remind: input.remind }),
    capabilities: { ...capabilities },
    learnSummary: input.learnSummary && typeof input.learnSummary === 'object' ? input.learnSummary : null,
    projects,
    sessions,
  };
  if (input.latestHandoff && typeof input.latestHandoff === 'object' && input.latestHandoff.id) {
    const pid = String(input.latestHandoff.projectId || '');
    const rawExplicit = ovSanitizeProjectLabel(input.latestHandoff.projectLabel);
    const safeExplicit = rawExplicit && redactSecrets(rawExplicit) === rawExplicit ? rawExplicit : '';
    const disambiguated = pid ? (displayNameByPid.get(pid) || '') : '';
    const baseName = pid ? (baseNameByPid.get(pid) || '') : '';
    const label = (safeExplicit && (!disambiguated || safeExplicit !== baseName))
      ? safeExplicit
      : (disambiguated || anonymousProjectLabel(pid));
    body.latestHandoff = {
      id: String(input.latestHandoff.id),
      projectId: pid,
      projectLabel: label,
      sessionId: String(input.latestHandoff.sessionId || ''),
      at: iso(input.latestHandoff.at),
      backfilled: Boolean(input.latestHandoff.backfilled),
    };
  }
  if (input.m1Attention && typeof input.m1Attention === 'object') {
    const pendingEdits = Math.max(0, Number(input.m1Attention.pendingEdits) || 0);
    const conflicts = Math.max(0, Number(input.m1Attention.conflicts) || 0);
    const unsyncedBackfills = Math.max(0, Number(input.m1Attention.unsyncedBackfills) || 0);
    const externalEdits = Math.max(0, Number(input.m1Attention.externalEdits) || 0);
    const total = pendingEdits + conflicts + unsyncedBackfills + externalEdits;
    if (total > 0) {
      body.m1Attention = {
        pendingEdits,
        conflicts,
        unsyncedBackfills,
        ...(externalEdits > 0 ? { externalEdits } : {}),
        total,
      };
    }
  }
  return trimSnapshot(body);
}

function byteSize(value) {
  return Buffer.byteLength(JSON.stringify(value), 'utf8');
}

/**
 * Keep the snapshot within 64 KiB (§5.3): drop `idle`, then cut each project's
 * `reminderLog` to 20, then `done` beyond 30, then cut each project's session list;
 * `truncated: true` when anything was dropped.
 */
export function trimSnapshot(body, maxBytes = SNAPSHOT_MAX_BYTES) {
  if (byteSize({ ...body, revision: 0 }) <= maxBytes) return body;
  let sessions = body.sessions.filter((s) => s.state !== 'idle' || s.escalated || s.ackedAt);
  const fits = () => byteSize({ ...body, sessions, revision: 0 }) <= maxBytes;
  if (!fits()) {
    body = { ...body, projects: body.projects.map((p) => (Array.isArray(p.reminderLog) && p.reminderLog.length > REMINDER_LOG_ON_TRIM ? { ...p, reminderLog: p.reminderLog.slice(0, REMINDER_LOG_ON_TRIM) } : p)) };
  }
  if (!fits()) {
    let done = 0;
    sessions = sessions.filter((s) => s.state !== 'done' || (done += 1) <= DONE_KEEP_ON_TRIM);
  }
  let perProject = 200;
  while (!fits() && perProject > 0) {
    perProject = Math.floor(perProject * 0.75);
    const kept = new Map();
    sessions = sessions.filter((s) => {
      const n = (kept.get(s.projectId) || 0) + 1;
      kept.set(s.projectId, n);
      return n <= perProject;
    });
  }
  const remaining = new Set(sessions.map((s) => s.projectId));
  return { ...body, truncated: true, sessions, projects: body.projects.filter((p) => remaining.has(p.projectId)) };
}

/**
 * Snapshot hub: owns the revision, coalesces changes for 250 ms, never pushes a
 * repeated revision.
 * @param {{ build: () => object, coalesceMs?: number, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} deps
 */
export function createSnapshotHub(deps) {
  const coalesceMs = deps.coalesceMs ?? PUSH_COALESCE_MS;
  const setTimer = deps.setTimer || setTimeout;
  const clearTimer = deps.clearTimer || clearTimeout;
  const listeners = new Set();
  let revision = 0;
  let current = null;
  let currentKey = '';
  let dirty = true;
  let timer = null;
  // Revision last delivered to subscribers. A `current()` call (getSnapshot RPC,
  // refresh) may rebuild and bump the revision between a change and the
  // coalesced push; comparing against the pushed revision keeps that change
  // from being swallowed for every SSE window.
  let pushedRevision = 0;
  const stats = { builds: 0, pushes: 0 };

  function rebuild() {
    dirty = false;
    let body;
    try {
      body = deps.build();
    } catch {
      return current;
    }
    stats.builds += 1;
    // reconciledAt is part of the key: a finished reconcile moves the header's
    // "updated" time even when no session changed.
    const key = JSON.stringify(body);
    if (!current || key !== currentKey) {
      revision += 1;
      current = { ...body, revision };
      currentKey = key;
    }
    return current;
  }

  function flush() {
    timer = null;
    const snap = dirty || !current ? rebuild() : current;
    if (!snap || snap.revision === pushedRevision) return;
    pushedRevision = snap.revision;
    stats.pushes += 1;
    for (const fn of [...listeners]) {
      try {
        fn(snap);
      } catch {
        // a broken subscriber must not stop the others
      }
    }
  }

  return {
    markDirty() {
      dirty = true;
      if (timer) return;
      timer = setTimer(flush, coalesceMs);
      timer?.unref?.();
    },
    current() {
      return dirty || !current ? rebuild() : current;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    flushNow() {
      if (timer) clearTimer(timer);
      flush();
    },
    dispose() {
      if (timer) clearTimer(timer);
      timer = null;
      listeners.clear();
    },
    get subscribers() {
      return listeners.size;
    },
    stats,
  };
}

// ---------------------------------------------------------------------------
// M9: project card fields (SPEC §4.2.1 ②, §5.3). The retired goal is not in the
// snapshot (§2.9.6); `checklist` comes from `src/checklist.js` via `checklistFor`.
// ---------------------------------------------------------------------------

/** Per project: number of listed sessions and the branch of the newest one. */
function m9ProjectTally(sessions) {
  const out = new Map();
  for (const s of sessions) {
    const t = out.get(s.projectId) || { count: 0, branch: null, at: '' };
    t.count += 1;
    const at = String(s.lastActivityAt || '');
    if (s.branch && at >= t.at) {
      t.branch = s.branch;
      t.at = at;
    }
    out.set(s.projectId, t);
  }
  return out;
}

function m9ProjectFields(projectId, unassigned, tally, input) {
  const t = tally.get(projectId);
  let checklist = null;
  if (!unassigned && typeof input.checklistFor === 'function') {
    try {
      checklist = input.checklistFor(projectId) || null;
    } catch {
      checklist = null;
    }
  }
  return { branch: unassigned ? null : (t?.branch || null), sessionCount: t?.count || 0, checklist };
}
