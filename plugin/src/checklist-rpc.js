/**
 * M9 RPC endpoints for the progress checklist (SPEC §2.12, §5.2). Kept apart from
 * `rpc.js` (M8-owned) so both can merge cleanly; `index.js` spreads these over the
 * engine endpoints. `dispatchSession` and `resolveProject` wrap the base handlers.
 *
 * Every handler validates ids against the SessionIndex / mounted projects; the client
 * never passes an absolute path. The fixed "create / organize" requirement text is
 * chosen here; the client cannot send it.
 */

import { checklistTextHash, itemOrdinal, normalizeSectionTitle, resolveManualFile, CHECKLIST_SECTION_MAX } from './checklist.js';
import { getLiveSession } from './discovery.js';
import { createSingleFlight } from './single-flight.js';
import { sessionWorkingDirectory } from './vendor/project-scope.js';

export const CHECKLIST_TITLE_MAX = 40;
export const ASK_KINDS = Object.freeze(['create', 'organize']);
const BUSY_STATES = new Set(['running', 'approval', 'question']);

/** Fixed requirements (§2.12.5), by session language. */
export const ASK_TEXT = Object.freeze({
  zh: {
    organize: '请整理 {file}：在文件顶部加一节「进度清单」，把文中现有的里程碑和待办转成复选框（`- [ ]` 未做、`- [x]` 已做），已经完成的打勾。原有内容一字不删、不改，只在顶部新增这一节。',
    create: '请在项目根目录新建 PROGRESS.md，顶部写一节「进度清单」，把这个项目已知的里程碑和待办写成复选框（`- [ ]` 未做、`- [x]` 已做），已经完成的打勾。只新建这个文件，不改其他文件。',
  },
  en: {
    organize: 'Please tidy up {file}: add a "Checklist" section at the top that turns the milestones and to-dos already in the file into checkboxes (`- [ ]` not done, `- [x]` done), with finished ones checked. Do not delete or change any existing text; only add this section at the top.',
    create: 'Please create PROGRESS.md in the project root with a "Checklist" section at the top that lists this project\'s known milestones and to-dos as checkboxes (`- [ ]` not done, `- [x]` done), with finished ones checked. Only create this file; do not change any other file.',
  },
});

/** Language of a session (§2.11.7): its latest user message has CJK → zh, else en. */
export function sessionLanguage(rec, fallback = 'zh') {
  const text = [rec?.lastUserText, rec?.firstUserText].find((s) => typeof s === 'string' && s.trim());
  if (!text) return fallback === 'en' ? 'en' : 'zh';
  return /[㐀-鿿豈-﫿]/.test(text) ? 'zh' : 'en';
}

export function askText(kind, lang, file) {
  const table = ASK_TEXT[lang === 'en' ? 'en' : 'zh'];
  return table[kind].replace('{file}', String(file || ''));
}

function rpcError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * @param {{
 *   ctx: object, store: object, index: object, projects: Map<string, object>,
 *   mountedProjects?: Map<string, number>, hub: object, identity?: object,
 *   checklists: ReturnType<import('./checklist.js').createChecklistService>,
 *   checklistRoots: (projectId: string) => string[],
 *   refreshChecklist: (projectId: string) => Promise<unknown>,
 *   noteMountedCwd?: (projectId: string, cwd: string) => void,
 *   remindStore: { addLineage: (edge: object) => Promise<unknown> },
 *   reloadLineage?: () => Promise<unknown>,
 *   dispatch?: object, effectiveState: (rec: object) => string,
 *   getSettings: () => object,
 * }} engine
 * @param {Record<string, Function>} base the engine endpoints from `rpc.js`
 */
export function createChecklistEndpoints(engine, base = {}) {
  const flight = createSingleFlight();
  function requireProject(projectId) {
    if (typeof projectId !== 'string' || !/^p[0-9a-f]{16}$/.test(projectId)) throw rpcError('slate/invalid-project', 'Unknown project');
    let seen = false;
    for (const rec of engine.index.values()) {
      if (!rec.hidden && rec.projectId === projectId) {
        seen = true;
        break;
      }
    }
    if (!seen && !engine.mountedProjects?.has(projectId)) throw rpcError('slate/invalid-project', 'Unknown project');
    return engine.projects.get(projectId) || { name: '', kind: 'cwd', revision: 0 };
  }

  function kindOf(meta) {
    return ['git', 'root', 'cwd'].includes(meta?.kind) ? meta.kind : undefined;
  }

  function remember(projectId, state) {
    if (!state) return;
    const prev = engine.projects.get(projectId) || {};
    engine.projects.set(projectId, {
      ...prev,
      goal: state.goal ?? prev.goal ?? null,
      checklist: state.checklist || null,
      hintsOff: state.hintsOff || [],
      hintsShown: state.hintsShown || [],
      revision: state.revision ?? prev.revision ?? 0,
    });
  }

  async function write(projectId, run) {
    try {
      remember(projectId, await run());
    } catch (error) {
      if (error?.code === 'slate/conflict') {
        try {
          remember(projectId, await engine.store.readProject(projectId));
          engine.hub.markDirty();
        } catch {
          // keep the old view
        }
      }
      throw error;
    }
    await engine.refreshChecklist(projectId).catch(() => {});
    engine.hub.markDirty();
    engine.hub.flushNow?.();
    return fragment(projectId);
  }

  function fragment(projectId) {
    const snap = engine.hub.current();
    const meta = engine.projects.get(projectId) || {};
    const fromSnap = snap?.projects?.find((p) => p.projectId === projectId) || null;
    return {
      revision: snap?.revision ?? 0,
      project: { ...(fromSnap || { projectId, name: meta.name || '', kind: meta.kind || 'cwd' }), revision: meta.revision ?? 0 },
    };
  }

  /** The sidebar's session: live in this process, or indexed; must belong to the project. */
  async function requireProjectSession(projectId, sessionId) {
    if (typeof sessionId !== 'string' || !/^[A-Za-z0-9._-]{1,200}$/.test(sessionId)) throw rpcError('slate/invalid-params', 'sessionId is required');
    const rec = engine.index.get(sessionId) || null;
    if (rec?.hidden) throw rpcError('slate/session-not-found', 'Unknown session');
    const live = getLiveSession(engine.ctx, sessionId);
    if (!rec && !live) throw rpcError('slate/session-not-found', 'Unknown session');
    let cwd = rec?.workspacePath || rec?.cwd || '';
    if (!cwd && live) {
      try {
        cwd = sessionWorkingDirectory(live, engine.ctx.get?.('workingDirectory')) || '';
      } catch {
        cwd = '';
      }
    }
    let pid = rec?.projectId || '';
    if (!pid && cwd && engine.identity) pid = (await engine.identity.resolveCwd(cwd))?.projectId || '';
    if (pid !== projectId) throw rpcError('slate/session-workspace-mismatch', 'Session belongs to another project');
    if (!cwd) throw rpcError('slate/invalid-workspace', 'Unknown workspace');
    return { rec, live, cwd };
  }

  async function resultFor(projectId) {
    let result = engine.checklists.get(projectId);
    if (!result) {
      await engine.refreshChecklist(projectId).catch(() => {});
      result = engine.checklists.get(projectId);
    }
    return result;
  }

  return {
    async setChecklistSource(payload) {
      const meta = requireProject(payload.projectId);
      if (payload.projectId === 'unassigned') throw rpcError('slate/invalid-project', 'Unknown project');
      const section = payload.section === undefined || payload.section === null ? '' : normalizeSectionTitle(payload.section);
      if (typeof payload.section === 'string' && Array.from(section).length > CHECKLIST_SECTION_MAX) throw rpcError('slate/invalid-params', 'Section title is too long');
      let resolved = null;
      for (const root of engine.checklistRoots(payload.projectId)) {
        try {
          resolved = await resolveManualFile(root, payload.file);
          break;
        } catch {
          // try the next root
        }
      }
      if (!resolved) throw rpcError('slate/invalid-file', 'Only an existing .md file in the project root or docs/ is accepted');
      const expectedRevision = Number.isInteger(payload.revision) ? payload.revision : undefined;
      return write(payload.projectId, () => engine.store.setChecklistSource(
        payload.projectId,
        { file: resolved.rel, section: section || null },
        { expectedRevision, name: meta.name || undefined, kind: kindOf(meta) }
      ));
    },

    async clearChecklistSource(payload) {
      requireProject(payload.projectId);
      const expectedRevision = Number.isInteger(payload.revision) ? payload.revision : undefined;
      return write(payload.projectId, () => engine.store.clearChecklistSource(payload.projectId, { expectedRevision }));
    },

    async setChecklistHint(payload) {
      // The settings page's "恢复所有清单提示" (M10) resets every listed project, the
      // unassigned one included. It has no checklist and no state: nothing to reset.
      if (payload.action === 'resetAll' && payload.projectId === 'unassigned') return { revision: engine.hub.current()?.revision ?? 0, project: null };
      const meta = requireProject(payload.projectId);
      if (!['shown', 'off', 'resetAll'].includes(payload.action)) throw rpcError('slate/invalid-params', 'Unknown hint action');
      return write(payload.projectId, () => engine.store.setChecklistHint(
        payload.projectId,
        payload.action === 'resetAll' ? null : payload.kind,
        payload.action,
        { name: meta.name || undefined, kind: kindOf(meta) }
      ));
    },

    /** Settings page: every project with a manual checklist (§4.9.2 "进度清单" list). */
    async listChecklistSources() {
      const out = [];
      for (const projectId of await engine.store.listProjectIds().catch(() => [])) {
        const state = await engine.store.readProject(projectId).catch(() => null);
        if (!state?.checklist?.file) continue;
        const meta = engine.projects.get(projectId) || {};
        out.push({ projectId, name: meta.name || state.name || '', file: state.checklist.file, section: state.checklist.section || null, revision: state.revision });
      }
      return out;
    },

    /** Settings page "恢复所有清单提示": every project's hints back on. */
    async resetChecklistHints() {
      let reset = 0;
      for (const projectId of await engine.store.listProjectIds().catch(() => [])) {
        const state = await engine.store.readProject(projectId).catch(() => null);
        if (!state || (!state.hintsOff?.length && !state.hintsShown?.length)) continue;
        remember(projectId, await engine.store.setChecklistHint(projectId, null, 'resetAll'));
        reset += 1;
      }
      engine.hub.markDirty();
      engine.hub.flushNow?.();
      return { reset };
    },

    async getChecklist(payload) {
      requireProject(payload.projectId);
      const result = await resultFor(payload.projectId);
      if (!result || result.status !== 'ok') {
        return { file: result?.file || null, section: result?.section || null, items: [], truncated: false };
      }
      const dispatched = engine.isDispatched || (() => false);
      return {
        file: result.file,
        section: result.section || null,
        items: result.items.map((it) => ({ index: it.index, text: it.text, done: it.done, dispatched: !it.done && dispatched(payload.projectId, result, it) })),
        truncated: Boolean(result.truncated),
      };
    },

    async askChecklist(payload) {
      // A double click sends the ask once: the second call gets the first call's result.
      return flight.run(`ask|${payload?.projectId}|${payload?.sessionId}|${payload?.kind}`, async () => {
        requireProject(payload.projectId);
        if (!ASK_KINDS.includes(payload.kind)) throw rpcError('slate/invalid-params', 'Unknown kind');
        const d = engine.dispatch;
        if (!d) throw rpcError('slate/dispatch-unavailable', 'Dispatch is not available');
        const { rec, cwd } = await requireProjectSession(payload.projectId, payload.sessionId);
        let file = '';
        if (payload.kind === 'organize') {
          const result = await resultFor(payload.projectId);
          if (!result?.file || result.status !== 'nobox') throw rpcError('slate/checklist-changed', 'The checklist changed; refresh and try again');
          file = result.file;
        }
        const text = askText(payload.kind, sessionLanguage(rec, payload.locale), file);
        const hintKind = payload.kind === 'create' ? 'nofile' : 'nobox';
        const markShown = async () => {
          try {
            remember(payload.projectId, await engine.store.setChecklistHint(payload.projectId, hintKind, 'shown'));
          } catch {
            // The hint simply shows again; the request itself went out.
          }
          engine.hub.markDirty();
        };
        const busy = rec ? BUSY_STATES.has(engine.effectiveState(rec)) : false;
        if (!busy) {
          const res = await d.triggerTaskSession(engine.ctx, { workspacePath: cwd, sessionId: payload.sessionId, prompt: text, targetSessionId: payload.sessionId });
          await markShown();
          return { delivery: 'prompted', sessionId: res.sessionId };
        }
        // Busy: follow "When another session has a problem" (§2.11.5 / §2.12.5).
        const action = engine.getSettings()?.otherSessionAction;
        if (action === 'board') return { delivery: 'board' };
        if (action === 'spawn') {
          const res = await d.triggerTaskSession(engine.ctx, { workspacePath: cwd, sessionId: payload.sessionId, prompt: text });
          await markShown();
          return { delivery: 'spawned', sessionId: res.sessionId };
        }
        // `send` (default): a queued prompt that the session takes after its current turn
        // (the model-facing notice path went with the removed reminder kinds).
        await d.triggerTaskSession(engine.ctx, { workspacePath: cwd, sessionId: payload.sessionId, prompt: text, targetSessionId: payload.sessionId });
        await markShown();
        return { delivery: 'queued', sessionId: payload.sessionId };
      });
    },

    /** §2.12.4: `checklistItem: { file, index, textHash }` dispatches one item to a new session. */
    async dispatchSession(payload) {
      const item = payload.checklistItem;
      if (item === undefined || item === null) return base.dispatchSession(payload);
      requireProject(payload.projectId);
      if (payload.targetSessionId) throw rpcError('slate/invalid-params', 'A checklist item goes to a new session');
      if (payload.resume === true) throw rpcError('slate/invalid-params', 'A checklist item cannot be resumed');
      if (typeof item !== 'object' || typeof item.file !== 'string' || !Number.isInteger(item.index) || typeof item.textHash !== 'string') {
        throw rpcError('slate/invalid-params', 'checklistItem is invalid');
      }
      const result = await resultFor(payload.projectId);
      const target = result?.status === 'ok' ? result.items[item.index - 1] : null;
      if (!target || target.done || result.file.toLowerCase() !== item.file.toLowerCase() || checklistTextHash(target.text) !== item.textHash) {
        throw rpcError('slate/checklist-changed', 'The checklist changed; refresh and try again');
      }
      const { checklistItem, targetSessionId, ...rest } = payload;
      // One new session per checklist item at a time: a second click gets the same session.
      return flight.run(`item|${payload.projectId}|${result.file.toLowerCase()}|${target.index}|${item.textHash}`, async () => {
        const out = await base.dispatchSession(rest);
        const title = Array.from(target.text).slice(0, CHECKLIST_TITLE_MAX).join('');
        try {
          await engine.dispatch?.renameChecklistSession?.(engine.ctx, out.sessionId, title);
        } catch {
          // Rename is cosmetic; the dispatch already happened.
        }
        try {
          // M8's remind/store.js is the one writer of lineage.json (`{ version: 1, edges }`).
          await engine.remindStore.addLineage({
            child: out.sessionId,
            parent: null,
            kind: 'checklist',
            checklist: { projectId: payload.projectId, file: result.file, index: target.index, textHash: item.textHash, ordinal: itemOrdinal(result.items, target.index) },
          });
          await engine.reloadLineage?.();
        } catch {
          // Without a lineage record the "dispatched" tag is simply not shown.
        }
        engine.hub.markDirty();
        return out;
      });
    },

    /** Wraps the base handler to remember a blank draft's cwd for checklist roots. */
    async resolveProject(payload) {
      const out = await base.resolveProject(payload);
      try {
        const live = getLiveSession(engine.ctx, payload.sessionId);
        const cwd = live ? sessionWorkingDirectory(live, engine.ctx.get?.('workingDirectory')) || '' : '';
        if (cwd && out?.projectId && out.projectId !== 'unassigned') {
          engine.noteMountedCwd?.(out.projectId, cwd);
          await engine.refreshChecklist(out.projectId).catch(() => {});
          engine.hub.markDirty();
          engine.hub.flushNow?.();
        }
      } catch {
        // The project still resolves; its checklist shows after the next reconcile.
      }
      return out;
    },
  };
}
