const React = require('react');
const h = React.createElement;
const { useEffect, useMemo, useState } = React;
let ReactDOM = null;
try {
  ReactDOM = require('react-dom');
} catch {
  ReactDOM = null;
}

function renderInBodyPortal(node) {
  if (!node) return null;
  const createPortalFn = ReactDOM && typeof ReactDOM.createPortal === 'function'
    ? ReactDOM.createPortal
    : (typeof globalThis !== 'undefined' && globalThis.ReactDOM && typeof globalThis.ReactDOM.createPortal === 'function'
        ? globalThis.ReactDOM.createPortal
        : null);
  if (createPortalFn && typeof document !== 'undefined' && document.body) {
    return createPortalFn(node, document.body);
  }
  return node;
}

const name = 'dsh-slate';
const inject = [
  'slots',
  'uiWorkspace',
  'connection',
];

const TYPE_ID = 'dsh-slate';
const RPC_RELATIVE_PATH = 'api/dsh-slate/rpc';
const SSE_RELATIVE_PATH = 'api/dsh-slate/events';
const LOCALE_STORAGE_KEY = 'dsh-slate:locale';
const POLL_BACKOFF_STEPS = [3000, 6000, 12000];
const INITIAL_RIGHTBAR_WIDTH = 420;

let initialWidthApplied = false;

/**
 * Resolve a document-relative Slate API path (e.g. `api/dsh-slate/rpc`) against the
 * active deployment prefix so both root (`/`) and reverse-proxy subpaths (`/dsh/`,
 * `/dsh`, `/dsh/index.html`, `/dsh/session/abc`) resolve without losing the prefix.
 *
 * Resolution rules:
 * 1. If an explicit `<base href>` tag is present, resolve against `document.baseURI`
 *    (normalizing extensionless directory paths to end with `/`).
 * 2. Otherwise derive from `window.location.href` (falling back to `document.baseURI`):
 *    - Strip known DSH SPA session subroutes (`/session/<id>`, `/sessions/<id>`) while
 *      preserving any prefix before them (`/dsh/session/abc` -> `/dsh/`).
 *    - Strip trailing HTML/file names (`/dsh/index.html` -> `/dsh/`).
 *    - Treat extensionless paths without a trailing slash (`/dsh`) as a directory (`/dsh/`).
 *
 * @param {string} relativePath
 * @param {{ baseUrl?: string, hasBaseTag?: boolean }} [env]
 * @returns {string}
 */
function resolveApiUrl(relativePath, env) {
  const cleanRel = String(relativePath || '').replace(/^\/+/, '');
  const hasExplicitBase =
    typeof env?.hasBaseTag === 'boolean'
      ? env.hasBaseTag
      : Boolean(
          typeof document !== 'undefined' &&
            typeof document.querySelector === 'function' &&
            document.querySelector('base[href]')
        );

  const rawBase =
    (typeof env?.baseUrl === 'string' && env.baseUrl) ||
    (hasExplicitBase && typeof document !== 'undefined' && document.baseURI) ||
    (typeof window !== 'undefined' && window.location && window.location.href) ||
    (typeof location !== 'undefined' && location.href) ||
    (typeof document !== 'undefined' && document.baseURI) ||
    '';

  if (!rawBase) {
    return `/${cleanRel}`;
  }

  let base;
  try {
    base = new URL(rawBase);
  } catch {
    return `/${cleanRel}`;
  }

  base.search = '';
  base.hash = '';

  if (hasExplicitBase) {
    if (!base.pathname.endsWith('/')) {
      const lastSeg = base.pathname.split('/').pop() || '';
      if (!lastSeg.includes('.')) {
        base.pathname = `${base.pathname}/`;
      }
    }
    return new URL(cleanRel, base).toString();
  }

  let pathname = base.pathname || '/';
  const spaSessionRoute = /\/(?:session|sessions)\/.+$/i;
  if (spaSessionRoute.test(pathname)) {
    pathname = pathname.replace(spaSessionRoute, '/');
  } else if (!pathname.endsWith('/')) {
    const lastSeg = pathname.split('/').pop() || '';
    if (/\.[^./]+$/.test(lastSeg)) {
      pathname = pathname.slice(0, pathname.lastIndexOf('/') + 1) || '/';
    } else {
      pathname = `${pathname}/`;
    }
  }

  base.pathname = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return new URL(cleanRel, base).toString();
}

function isLiveHostOrigin(loc) {
  const proto = typeof loc?.protocol === 'string' ? loc.protocol.toLowerCase() : '';
  return proto === 'http:' || proto === 'https:' || proto === 'dsh-app:';
}

function readStoredLocale() {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      return localStorage.getItem(LOCALE_STORAGE_KEY) || '';
    }
  } catch {
    // Ignore storage access restrictions.
  }
  return '';
}


function randomClientId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // Fall through.
  }
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Module-level snapshot feed (SPEC §5.1): one SSE connection per Client window,
 * shared by the sidebar tab and (M4) the Composer Dock. While SSE is healthy the
 * Client never polls; on disconnect it polls `getSnapshot` with 3s → 6s → 12s
 * backoff and pauses while the page is hidden.
 *
 * State: `{ snapshot: object | null, status: 'idle' | 'connecting' | 'live' | 'degraded', failures: number }`.
 * `failures` counts consecutive failed snapshot fetches (M4: 2 → "status unavailable").
 *
 * @param {{ callRpc: (endpoint: string, payload?: object) => Promise<any>, isLiveHttp: boolean }} deps
 */
function createSnapshotFeed({ callRpc, isLiveHttp }) {
  const clientId = randomClientId();
  const listeners = new Set();
  // Passive watchers see the same updates but never open or keep the stream (away tracker).
  const watchers = new Set();
  let state = { snapshot: null, status: 'idle', failures: 0 };
  let source = null;
  let sseHealthy = false;
  let pollTimer = null;
  let backoffIndex = 0;
  let inFlight = false;
  let started = false;

  const canUseSse = () => Boolean(isLiveHttp && typeof EventSource !== 'undefined');
  const isHidden = () => typeof document !== 'undefined' && Boolean(document.hidden);

  const emit = (patch) => {
    state = { ...state, ...patch };
    for (const fn of [...listeners, ...watchers]) {
      try {
        fn();
      } catch {
        // Isolate subscriber errors.
      }
    }
  };

  const acceptSnapshot = (next) => {
    if (!next || typeof next !== 'object') return;
    const prev = state.snapshot;
    if (prev && prev.revision === next.revision && prev.reconciledAt === next.reconciledAt) {
      if (state.failures !== 0) emit({ failures: 0 });
      return;
    }
    emit({ snapshot: next, failures: 0 });
  };

  const clearPollTimer = () => {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  };

  const pollOnce = async () => {
    if (inFlight) return false;
    inFlight = true;
    try {
      acceptSnapshot(await callRpc('getSnapshot', {}));
      return true;
    } catch {
      emit({ failures: state.failures + 1 });
      return false;
    } finally {
      inFlight = false;
    }
  };

  const closeSource = () => {
    if (!source) return;
    try {
      source.close();
    } catch {
      // Ignore close errors.
    }
    source = null;
  };

  const schedulePoll = () => {
    clearPollTimer();
    if (!started || sseHealthy || isHidden()) return;
    const delay = POLL_BACKOFF_STEPS[Math.min(backoffIndex, POLL_BACKOFF_STEPS.length - 1)];
    pollTimer = setTimeout(async () => {
      pollTimer = null;
      if (!started || sseHealthy || isHidden()) return;
      const ok = await pollOnce();
      if (!started || sseHealthy) return;
      if (ok && canUseSse() && (!source || source.readyState === 2)) openSource();
      backoffIndex = Math.min(backoffIndex + 1, POLL_BACKOFF_STEPS.length - 1);
      schedulePoll();
    }, delay);
  };

  const enterDegraded = () => {
    sseHealthy = false;
    if (state.status !== 'degraded') {
      backoffIndex = 0;
      emit({ status: 'degraded' });
    }
    if (pollTimer === null) schedulePoll();
  };

  function openSource() {
    if (!started || !canUseSse()) return;
    closeSource();
    const qs = new URLSearchParams({ clientId });
    const es = new EventSource(`${resolveApiUrl(SSE_RELATIVE_PATH)}?${qs.toString()}`);
    source = es;
    if (state.status !== 'live') emit({ status: 'connecting' });
    const markHealthy = () => {
      if (source !== es) return;
      sseHealthy = true;
      backoffIndex = 0;
      clearPollTimer();
      if (state.status !== 'live') emit({ status: 'live' });
    };
    es.addEventListener('open', () => {
      markHealthy();
      // A stream (re)opened while the page is hidden must not count as visible.
      if (isHidden()) reportPresence();
    });
    es.addEventListener('snapshot', (event) => {
      if (source !== es) return;
      markHealthy();
      try {
        acceptSnapshot(JSON.parse(event.data));
      } catch {
        // Ignore malformed payloads.
      }
    });
    es.addEventListener('error', () => {
      if (source !== es) return;
      if (es.readyState === 1) return;
      enterDegraded();
    });
  }

  // §2.4.3 / §5.2: an open SSE stream counts as a visible window; tell the Host when the
  // page is hidden or shown again so timed reconciles pause and resume.
  const reportPresence = () => {
    if (!isLiveHttp) return;
    Promise.resolve()
      .then(() => callRpc('presence', { clientId, visible: !isHidden() }))
      .catch(() => {});
  };

  const onVisibility = () => {
    if (!started) return;
    reportPresence();
    if (isHidden()) {
      clearPollTimer();
      return;
    }
    if (!sseHealthy) {
      void pollOnce().then((ok) => {
        if (!started || sseHealthy) return;
        if (ok && canUseSse() && (!source || source.readyState === 2)) openSource();
        schedulePoll();
      });
    }
  };

  const start = () => {
    if (started) return;
    started = true;
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (canUseSse()) {
      openSource();
    } else if (isLiveHttp) {
      void pollOnce();
      enterDegraded();
    }
  };

  const stop = () => {
    if (!started) return;
    started = false;
    sseHealthy = false;
    clearPollTimer();
    closeSource();
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
    emit({ status: 'idle' });
  };

  return {
    clientId,
    getState: () => state,
    /** Subscribe to state changes; the first subscriber opens the stream, the last closes it. */
    subscribe(listener) {
      listeners.add(listener);
      start();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    /** Watch state changes without opening the stream (only while someone else subscribes). */
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
    /** One-off fetch (e.g. refresh button) without touching SSE. */
    refreshNow: () => pollOnce(),
  };
}

/**
 * M11 (§4.2.4): the Client's `uiSession`, when the host provides it. Optional: it is not in
 * `inject`, so the plugin still loads without it; the inbox then offers "Open session" only.
 */
function createUiSessionHolder() {
  let current = null;
  const listeners = new Set();
  const notify = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        // Isolate subscriber errors.
      }
    }
  };
  return {
    get: () => current,
    set(next) {
      current = next || null;
      notify();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/**
 * M11 (§2.13): tracks this window's visibility in `localStorage('dsh-slate:away')` (helpers in
 * src/away.js) and publishes the last absence. One per window; the sidebar reads it.
 */
function createAwayTracker({ clientId, getSnapshot, subscribeSnapshot }) {
  const listeners = new Set();
  let started = false;
  let heartbeat = null;
  const read = () => {
    try {
      return awayParse(typeof localStorage !== 'undefined' ? localStorage.getItem(AWAY_STORAGE_KEY) : null);
    } catch {
      return awayParse(null);
    }
  };
  let state = read();
  const notify = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        // Isolate subscriber errors.
      }
    }
  };
  const write = (next) => {
    const before = JSON.stringify(state.last);
    state = next;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(AWAY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage may be unavailable; the summary simply does not show.
    }
    if (JSON.stringify(next.last) !== before) notify();
  };
  const hidden = () => typeof document !== 'undefined' && Boolean(document.hidden);
  const onHidden = () => write(awayOnHidden(read(), { clientId, now: Date.now(), checklist: awayChecklistCounts(getSnapshot()) }));
  // The snapshot this window held when it came back is stale; later ones give each project's
  // checklist count after coming back, as each checklist loads.
  let backFrom;
  const onVisible = () => {
    const { state: next, returned } = awayOnVisible(read(), { clientId, now: Date.now() });
    if (returned) backFrom = getSnapshot();
    write(next);
  };
  // user 2026-12-01: the user's first action after coming back hides the banner, like ✕.
  const onSnapshot = () => {
    const snap = getSnapshot();
    if (!snap) return;
    const current = read();
    if (awayUserActed(current.last, snap)) {
      write(awayDismiss(current));
      return;
    }
    // Per project, until every project counted when you left is known (a fresh Host start
    // sends snapshots before the checklists load).
    if (snap === backFrom || !current.last || current.last.dismissed || !awayPendingBack(current.last).length) return;
    const next = awayOnBackSnapshot(current, snap);
    if (next !== current) write(next);
  };
  let offSnapshot = null;
  const onVisibility = () => (hidden() ? onHidden() : onVisible());
  const onStorage = (e) => {
    if (e && e.key !== AWAY_STORAGE_KEY) return;
    const before = JSON.stringify(state.last);
    state = read();
    if (JSON.stringify(state.last) !== before) notify();
  };
  const start = () => {
    if (started || typeof document === 'undefined') return;
    started = true;
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', onHidden);
      window.addEventListener('storage', onStorage);
    }
    if (typeof subscribeSnapshot === 'function') offSnapshot = subscribeSnapshot(onSnapshot);
    heartbeat = setInterval(() => {
      if (!hidden()) write(awayHeartbeat(read(), { clientId, now: Date.now() }));
    }, AWAY_HEARTBEAT_MS);
    onVisibility();
  };
  const stop = () => {
    if (!started) return;
    started = false;
    document.removeEventListener('visibilitychange', onVisibility);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', onHidden);
      window.removeEventListener('storage', onStorage);
    }
    if (heartbeat !== null) clearInterval(heartbeat);
    heartbeat = null;
    if (offSnapshot) offSnapshot();
    offSnapshot = null;
  };
  return {
    start,
    stop,
    getLast: () => state.last,
    dismiss: () => write(awayDismiss(read())),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

function useFeedState(feed) {
  const [state, setState] = useState(() => feed.getState());
  useEffect(() => {
    const sync = () => setState(feed.getState());
    const unsubscribe = feed.subscribe(sync);
    sync();
    return unsubscribe;
  }, [feed]);
  return state;
}

function createSlateApi(callRpc) {
  return {
    setProjectMode: (payload) => callRpc('setProjectMode', payload),
    reportWrongReminder: (payload) => callRpc('reportWrongReminder', payload),
    getQuickRules: (payload) => callRpc('getQuickRules', payload),
    applyQuickRule: (payload) => callRpc('applyQuickRule', payload),
    getRules: (payload) => callRpc('getRules', payload || {}),
    revokeRule: (payload) => callRpc('revokeRule', payload),
    restoreRule: (payload) => callRpc('restoreRule', payload),
    revertRules: (payload) => callRpc('revertRules', payload),
    acceptSuggestion: (payload) => callRpc('acceptSuggestion', payload),
    dismissSuggestion: (payload) => callRpc('dismissSuggestion', payload),
    learnNow: (payload) => callRpc('learnNow', payload || {}),
    getLearnState: (payload) => callRpc('getLearnState', payload || {}),
    detectLearnModels: (payload) => callRpc('detectLearnModels', payload || {}),
    testDecisionModel: (payload) => callRpc('testDecisionModel', payload || {}),
    prepareDecisionAssist: (payload) => callRpc('prepareDecisionAssist', payload || {}),
    assistDecisionModelSetup: (payload) => callRpc('assistDecisionModelSetup', payload || {}),
    getOverlayState: (payload) => callRpc('getOverlayState', payload || {}),
    undoDocEdit: (payload) => callRpc('undoDocEdit', payload),
    approvePendingEdit: (payload) => callRpc('approvePendingEdit', payload),
    rejectPendingEdit: (payload) => callRpc('rejectPendingEdit', payload),
    syncBackfill: (payload) => callRpc('syncBackfill', payload),
    addManualRule: (payload) => callRpc('addManualRule', payload),
    toggleRule: (payload) => callRpc('toggleRule', payload),
    deleteRule: (payload) => callRpc('deleteRule', payload),
    muteInjection: (payload) => callRpc('muteInjection', payload),
    promoteInjectionToRule: (payload) => callRpc('promoteInjectionToRule', payload),
    reinjectReminder: (payload) => callRpc('reinjectReminder', payload),
    resolveFileConflict: (payload) => callRpc('resolveFileConflict', payload),
    setAutonomy: (payload) => callRpc('setAutonomy', payload),
    previewRepoDocsInit: (payload) => callRpc('previewRepoDocsInit', payload),
    commitRepoDocsInit: (payload) => callRpc('commitRepoDocsInit', payload),
    acknowledgeExternalEdits: (payload) => callRpc('acknowledgeExternalEdits', payload),
    inspectStrataArchive: (payload) => callRpc('inspectStrataArchive', payload),
    promoteRuleToMem0: (payload) => callRpc('promoteRuleToMem0', payload),
    setMutePolicy: (payload) => callRpc('setMutePolicy', payload),
    addLedgerMemory: (payload) => callRpc('addLedgerMemory', payload),
    deleteLedgerMemory: (payload) => callRpc('deleteLedgerMemory', payload),
    restoreLedgerMemory: (payload) => callRpc('restoreLedgerMemory', payload),
    promoteLedgerMemory: (payload) => callRpc('promoteLedgerMemory', payload),
    unpromoteLedgerMemory: (payload) => callRpc('unpromoteLedgerMemory', payload),
    addLedgerTodo: (payload) => callRpc('addLedgerTodo', payload),
    toggleLedgerTodo: (payload) => callRpc('toggleLedgerTodo', payload),
    deleteLedgerTodo: (payload) => callRpc('deleteLedgerTodo', payload),
    readStrataFoldDetail: (payload) => callRpc('readStrataFoldDetail', payload),
    setBriefSync: (payload) => callRpc('setBriefSync', payload),
    getMcpSetup: (payload) => callRpc('getMcpSetup', payload),
  };
}

function apply(ctx) {
  ctx.effect(() => {
    const style = document.createElement('style');
    style.dataset.dshSlateStyles = 'true';
    style.textContent = typeof STYLE_CSS === 'string' ? STYLE_CSS : '';
    document.head.appendChild(style);
    return () => style.remove();
  }, 'dsh-slate: overlay styles');

  // Locale: localStorage -> host ctx.locale -> <html lang> -> navigator.language -> 'zh'
  let hostLocale = ctx.get?.('locale')?.getSnapshot?.()?.active || '';
  const storedLocale = readStoredLocale();

  const computeEffectiveLocale = () =>
    SLATE_I18N.detectLocale({
      storedLocale,
      hostLocale,
      docLang: typeof document !== 'undefined' ? document.documentElement?.lang || '' : '',
      navLang: typeof navigator !== 'undefined' ? navigator.language || '' : '',
    });

  let currentLocale = computeEffectiveLocale();
  const localeListeners = new Set();

  const notifyLocaleChange = () => {
    const next = computeEffectiveLocale();
    if (next === currentLocale) return;
    currentLocale = next;
    for (const fn of [...localeListeners]) {
      try {
        fn(currentLocale);
      } catch {
        // Isolate subscriber errors.
      }
    }
  };

  const getLocale = () => currentLocale;
  const subscribeLocale = (listener) => {
    localeListeners.add(listener);
    return () => {
      localeListeners.delete(listener);
    };
  };

  if (typeof ctx.inject === 'function') {
    ctx.inject(['locale'], (locCtx) => {
      const syncHostLocale = () => {
        const nextHost = locCtx.locale?.getSnapshot?.()?.active || '';
        if (nextHost === hostLocale) return;
        hostLocale = nextHost;
        notifyLocaleChange();
      };
      syncHostLocale();
      if (typeof locCtx.effect === 'function' && typeof locCtx.locale?.subscribe === 'function') {
        locCtx.effect(() => locCtx.locale.subscribe(syncHostLocale), 'dsh-slate: locale sync');
      }
    });
  }

  const isLiveHttp = isLiveHostOrigin(typeof location !== 'undefined' ? location : null);

  const callRpc = async (endpoint, payload) => {
    const t = SLATE_I18N.createTranslator(getLocale());
    const response = await fetch(resolveApiUrl(RPC_RELATIVE_PATH), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint, payload }),
    });
    if (!response.ok) {
      const err = new Error(t('error.requestFailedHttp', { endpoint, status: response.status }));
      err.httpStatus = response.status;
      throw err;
    }
    const res = await response.json();
    if (!res || !res.ok) {
      const err = new Error(res?.error?.message || t('error.requestFailed', { endpoint }));
      if (res?.error?.code) err.code = res.error.code;
      throw err;
    }
    return res.value;
  };

  const api = createSlateApi(callRpc);

  const openSession = (targetSessionId) => {
    if (!targetSessionId) return;
    try {
      ctx.uiWorkspace?.openSession?.(targetSessionId);
    } catch {
      // Navigation is optional.
    }
  };

  const feed = createSnapshotFeed({ callRpc, isLiveHttp });

  // Track window hide/return >= 3 min for Claude Code style Recap capsule (0.3.2).
  const recapTracker = (() => {
    const KEY = 'dsh-slate:recap-away';
    const AWAY_MS_3M = 3 * 60_000;
    const listeners = new Set();
    let current = { v: 1, hiddenAt: 0, awayMinutes: 0 };
    const readStore = () => {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && parsed.v === 1) return parsed;
      } catch {}
      return { v: 1, hiddenAt: 0, awayMinutes: 0 };
    };
    const writeStore = (next) => {
      current = next;
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
    };
    const notify = (mins) => {
      for (const fn of [...listeners]) {
        try {
          fn(mins);
        } catch {}
      }
    };
    const onHidden = () => {
      const s = readStore();
      writeStore({ v: 1, hiddenAt: s.hiddenAt > 0 ? s.hiddenAt : Date.now(), awayMinutes: s.awayMinutes || 0 });
    };
    const onVisible = () => {
      const s = readStore();
      const nowMs = Date.now();
      if (s.hiddenAt > 0 && nowMs - s.hiddenAt >= AWAY_MS_3M) {
        const mins = Math.max(3, Math.floor((nowMs - s.hiddenAt) / 60_000));
        writeStore({ v: 1, hiddenAt: 0, awayMinutes: mins });
        notify(mins);
      } else if (s.hiddenAt > 0) {
        writeStore({ v: 1, hiddenAt: 0, awayMinutes: 0 });
      }
    };
    if (typeof document !== 'undefined') {
      ctx.effect(() => {
        const onVis = () => (document.hidden ? onHidden() : onVisible());
        document.addEventListener('visibilitychange', onVis);
        if (typeof window !== 'undefined') window.addEventListener('pagehide', onHidden);
        return () => {
          document.removeEventListener('visibilitychange', onVis);
          if (typeof window !== 'undefined') window.removeEventListener('pagehide', onHidden);
        };
      }, 'dsh-slate: recap tracker');
    }
    return {
      getAwayMinutes: () => current.awayMinutes || 0,
      clearAway: () => writeStore({ v: 1, hiddenAt: 0, awayMinutes: 0 }),
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  })();

  // ---- Composer Dock (conversation.composer.dock, order 0) & v3 Floating Ledger
  // Both reuse the module-level `feed`: no second SSE.
  SLATE_M4.mountSlateDock(ctx, { feed, api, openSession, getLocale, subscribeLocale, recapTracker });
  SLATE_M4.mountSlateSettings(ctx, { feed, callRpc, api, openSession, getLocale, subscribeLocale });
}

module.exports = { name, inject, apply, renderInBodyPortal };
