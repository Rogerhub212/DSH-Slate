/* Composer Dock UI (SPEC §4.8) and the S1 glyph (§4.10).
 *
 * Client-only script fragment. scripts/build.mjs places it, together with
 * src/dock-model.js and src/settings-page.js, inside one closure after
 * src/client.js, so `React`, `h` and `SLATE_I18N` come from the bundle scope and
 * the dock-model functions are in scope. It is never imported by Node.
 *
 * Data: the module-level snapshot feed from client.js (one SSE per window),
 * passed in as `feed`. The dock never opens its own stream.
 */

const DOCK_TYPE_ID = 'dsh-slate';
const DOCK_PKG = '@lightcheng/dsh-slate';
const DOCK_SLOT_ID = 'dsh-slate-status';
const DOCK_LOCALE_NS = 'dsh-slate.dock';

/** One empty paragraph: what DSH's Lexical composer holds when it is empty. */
const LEXICAL_EMPTY_STATE = JSON.stringify({
  root: {
    children: [{ children: [], direction: null, format: '', indent: 0, type: 'paragraph', version: 1 }],
    direction: null,
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
});

/**
 * Window-wide "recent" list for the hover card (§4.8): newest first, ≤ 5,
 * Client memory only, so a reload or a DSH restart clears it.
 */
const dockRecentMemory = { list: [], keys: new Set(), listeners: new Set() };

function dockRememberTrigger(trigger) {
  const key = `${trigger.kind}|${trigger.sessionId || (trigger.members || []).map((m) => m.sessionId).join(',')}|${trigger.at}`;
  // Two docks (two composers) seeing the same change write it once.
  if (dockRecentMemory.keys.has(key)) return;
  dockRecentMemory.keys.add(key);
  if (dockRecentMemory.keys.size > 200) dockRecentMemory.keys = new Set([...dockRecentMemory.keys].slice(-50));
  dockRecentMemory.list = dockPushRecent(dockRecentMemory.list, trigger);
  for (const fn of [...dockRecentMemory.listeners]) {
    try {
      fn();
    } catch {
      // Isolate subscriber errors.
    }
  }
}

/** The 18px S1 glyph, static: three tracks and a pulse node, `fill="currentColor"` (tab title). */
function SlateGlyph({ className = 'slate-glyph' } = {}) {
  return h(
    'svg',
    { className, viewBox: '0 0 32 32', width: 18, height: 18, fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' },
    h('rect', { x: 5, y: 7, width: 22, height: 3.2, rx: 1.6, opacity: 0.34 }),
    h('rect', { x: 5, y: 14.4, width: 14, height: 3.2, rx: 1.6, opacity: 0.72 }),
    h('circle', { className: 'slate-pulse', cx: 24.5, cy: 16, r: 2.4 }),
    h('rect', { x: 5, y: 21.8, width: 18, height: 3.2, rx: 1.6 })
  );
}

const DOCK_REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
function dockReducedNow() {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DOCK_REDUCE_QUERY).matches;
  } catch {
    return false;
  }
}
/** `prefers-reduced-motion: reduce`, live. */
function useDockReducedMotion() {
  const [reduced, setReduced] = React.useState(dockReducedNow);
  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(DOCK_REDUCE_QUERY);
    const sync = () => setReduced(query.matches);
    sync();
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', sync);
      return () => query.removeEventListener('change', sync);
    }
    query.addListener?.(sync);
    return () => query.removeListener?.(sync);
  }, []);
  return reduced;
}

let dockGlyphSerial = 0;

/**
 * The dock glyph with colour and motion D (§4.8.2 / §4.8.3). The resting look comes
 * from props (React attributes); an event plays as a short requestAnimationFrame
 * loop that writes 3–4 SVG attributes per frame and puts the resting values back at
 * the end. Nothing runs while idle; running is one CSS transform (`.slate-sweep`).
 * Under reduced motion no event plays and the resting look changes colour only
 * (the hollow node and the dashed lanes are static shapes and stay).
 */
function SlateDockGlyph({ tone = 'fg', hollow = false, sweep = false, motion = null, reduced = false }) {
  const ids = React.useRef(null);
  if (!ids.current) {
    dockGlyphSerial += 1;
    ids.current = { clip: `slate-sweep-clip-${dockGlyphSerial}`, mask: `slate-dash-mask-${dockGlyphSerial}` };
  }
  const merged = tone === 'success' && !reduced;
  const rest = dockRestGeometry({ merged });
  const restRef = React.useRef(rest);
  restRef.current = rest;
  const els = { t1: React.useRef(null), t2: React.useRef(null), t3: React.useRef(null), node: React.useRef(null), nodeG: React.useRef(null) };
  const handle = React.useRef(0);
  const [playing, setPlaying] = React.useState(null);
  const prev = React.useRef({ motionId: motion?.id ?? 0, merged, look: `${tone}|${hollow}` });

  const paint = (f) => {
    const t1 = els.t1.current;
    const t2 = els.t2.current;
    const t3 = els.t3.current;
    const node = els.node.current;
    const nodeG = els.nodeG.current;
    if (!t1 || !t2 || !t3 || !node || !nodeG) return;
    t1.setAttribute('width', f.t1w.toFixed(2));
    t2.setAttribute('width', f.t2w.toFixed(2));
    t3.setAttribute('width', f.t3w.toFixed(2));
    node.setAttribute('r', f.r.toFixed(2));
    node.setAttribute('opacity', f.nodeOpacity.toFixed(2));
    if (f.nodeDx || f.nodeDy) nodeG.setAttribute('transform', `translate(${f.nodeDx.toFixed(2)} ${f.nodeDy.toFixed(2)})`);
    else nodeG.removeAttribute('transform');
  };
  const stop = () => {
    if (!handle.current) return;
    cancelAnimationFrame(handle.current);
    handle.current = 0;
    paint(restRef.current);
    setPlaying(null);
  };
  const play = (kind, pop) => {
    if (handle.current) cancelAnimationFrame(handle.current);
    handle.current = 0;
    if (typeof requestAnimationFrame !== 'function') return;
    const duration = DOCK_MOTION_MS[kind];
    let start = 0;
    setPlaying(kind);
    const frame = (now) => {
      if (!start) start = now;
      const elapsed = now - start;
      paint(dockMotionFrame(kind, elapsed, restRef.current, { pop }));
      if (elapsed < duration) handle.current = requestAnimationFrame(frame);
      else {
        handle.current = 0;
        paint(restRef.current);
        setPlaying(null);
      }
    };
    handle.current = requestAnimationFrame(frame);
  };

  React.useLayoutEffect(() => {
    const before = prev.current;
    const look = `${tone}|${hollow}`;
    const motionId = motion?.id ?? 0;
    prev.current = { motionId, merged, look };
    if (reduced) {
      stop();
      return;
    }
    let kind = null;
    let pop = false;
    if (motion && motionId !== before.motionId) {
      kind = motion.kind;
      pop = kind === 'clear' && before.look !== look;
      // The done shape only plays while the glyph is actually ice blue (red wins).
      if (kind === 'extend' && !merged) kind = null;
    } else if (before.merged && !merged && tone !== 'unavailable' && tone !== 'error') {
      kind = 'retract';
    }
    if (kind) play(kind, pop);
  }, [motion?.id, merged, tone, hollow, reduced]);

  React.useEffect(() => () => {
    if (handle.current) cancelAnimationFrame(handle.current);
    handle.current = 0;
  }, []);

  const cls = ['slate-glyph', `is-${tone}`, hollow ? 'is-hollow' : '', sweep && !reduced ? 'is-sweep' : ''].filter(Boolean).join(' ');
  return h(
    'svg',
    { className: cls, viewBox: '0 0 32 32', width: 18, height: 18, fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false', 'data-motion': playing || undefined },
    h(
      'defs',
      null,
      h('clipPath', { id: ids.current.clip }, h('rect', { x: 5, y: 14.4, width: 14, height: 3.2, rx: 1.6 })),
      // Unavailable: the lanes break into dashes (cuts 1.8 wide at x 9.2 / 14.6 / 20).
      h(
        'mask',
        { id: ids.current.mask, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 32, height: 32 },
        h('rect', { x: 0, y: 0, width: 32, height: 32, fill: 'white' }),
        h('rect', { x: 9.2, y: 0, width: 1.8, height: 32, fill: 'black' }),
        h('rect', { x: 14.6, y: 0, width: 1.8, height: 32, fill: 'black' }),
        h('rect', { x: 20, y: 0, width: 1.8, height: 32, fill: 'black' })
      )
    ),
    h(
      'g',
      { className: 'slate-tracks', mask: tone === 'unavailable' ? `url(#${ids.current.mask})` : undefined },
      h('rect', { ref: els.t1, className: 'slate-t1', x: 5, y: 7, width: rest.t1w, height: 3.2, rx: 1.6, opacity: 0.34 }),
      h('rect', { ref: els.t2, className: 'slate-t2', x: 5, y: 14.4, width: rest.t2w, height: 3.2, rx: 1.6, opacity: 0.72 }),
      h('rect', { ref: els.t3, className: 'slate-t3', x: 5, y: 21.8, width: rest.t3w, height: 3.2, rx: 1.6 }),
      h('g', { clipPath: `url(#${ids.current.clip})` }, h('rect', { className: 'slate-sweep', x: 0, y: 14.4, width: 5, height: 3.2 }))
    ),
    h('g', { ref: els.nodeG, className: 'slate-node' }, h('circle', { ref: els.node, className: 'slate-pulse', cx: 24.5, cy: 16, r: rest.r, opacity: rest.nodeOpacity }))
  );
}

function useDockLocale(getLocale, subscribeLocale) {
  const [locale, setLocale] = React.useState(() => (getLocale ? getLocale() : 'zh'));
  React.useEffect(() => {
    if (!getLocale || !subscribeLocale) return undefined;
    setLocale(getLocale());
    return subscribeLocale((next) => setLocale(next));
  }, [getLocale, subscribeLocale]);
  return locale;
}

function SlateDock({ ctx, feed, api, openSession, getLocale, subscribeLocale, recapTracker, sessionId }) {
  const locale = useDockLocale(getLocale, subscribeLocale);
  const t = React.useMemo(() => SLATE_I18N.createTranslator(locale), [locale]);
  const tRef = React.useRef(t);
  tRef.current = t;
  const [feedState, setFeedState] = React.useState(() => feed.getState());
  const [dwell, setDwell] = React.useState(null);
  const [lastTrigger, setLastTrigger] = React.useState(null);
  const [flashUntil, setFlashUntil] = React.useState(0);
  const [announce, setAnnounce] = React.useState('');
  const [motion, setMotion] = React.useState(null);
  const reduced = useDockReducedMotion();
  const [, setTick] = React.useState(0);
  const [overlayOpen, setOverlayOpen] = React.useState(false);
  const [overlayTargetProjectId, setOverlayTargetProjectId] = React.useState(null);
  const [recapOpen, setRecapOpen] = React.useState(false);
  const [recapExpanded, setRecapExpanded] = React.useState(false);
  const [recapAwayMinutes, setRecapAwayMinutes] = React.useState(0);
  const [recapData, setRecapData] = React.useState({ now: '', next: '' });
  const [ledgerPulseUntil, setLedgerPulseUntil] = React.useState(0);
  const ledgerSeqRef = React.useRef(null);
  const hovered = React.useRef(false);
  const memo = React.useRef(null);
  const seenSnapshot = React.useRef(null);
  const dockBtnRef = React.useRef(null);
  const feedStateRef = React.useRef(feedState);
  feedStateRef.current = feedState;
  const sessionIdRef = React.useRef(sessionId);
  sessionIdRef.current = sessionId;

  React.useEffect(() => {
    const sync = () => setFeedState(feed.getState());
    const unsubscribe = feed.subscribe(sync);
    sync();
    return unsubscribe;
  }, [feed]);

  const loadAndShowRecap = React.useCallback(async ({ awayMinutes = 0, expanded = false } = {}) => {
    setOverlayOpen(false);
    setRecapAwayMinutes(awayMinutes);
    setRecapExpanded(Boolean(expanded));
    setRecapOpen(true);
    try {
      const ov = await api?.getOverlayState?.({ ...(sessionIdRef.current ? { sessionId: sessionIdRef.current } : {}) });
      const pr = ov?.v3Ledger?.progressRecap;
      if (ov?.v3Ledger) {
        setRecapData({ now: pr?.now || '', next: pr?.next || '' });
      }
    } catch {
      // Keep fallback strings when state fetch fails.
    }
  }, [api]);

  // Trigger Recap capsule when returning after >= 3 min away on a substantive session.
  React.useEffect(() => {
    if (!recapTracker || typeof recapTracker.subscribe !== 'function') return undefined;
    const maybeShow = (mins) => {
      if (mins < 3) return;
      const snap = feedStateRef.current?.snapshot;
      if (typeof ovSessionHasSubstantiveConversation === 'function'
        && !ovSessionHasSubstantiveConversation(snap, sessionIdRef.current)) {
        return;
      }
      loadAndShowRecap({ awayMinutes: mins, expanded: false });
    };
    const pendingMins = recapTracker.getAwayMinutes?.() || 0;
    if (pendingMins >= 3) maybeShow(pendingMins);
    return recapTracker.subscribe(maybeShow);
  }, [recapTracker, loadAndShowRecap]);

  // Intercept `/recap` command in the composer input (without sending to the model).
  React.useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const findComposerRoot = () => {
      let cur = dockBtnRef.current?.parentElement || null;
      while (cur && cur !== document.body) {
        if (cur.querySelector?.('[contenteditable], textarea')) return cur;
        cur = cur.parentElement;
      }
      return null;
    };
    const readEditorText = (el) => {
      if (!el) return '';
      if (el.isContentEditable) return String(el.textContent || '');
      return String(el.value || '');
    };
    const clearEditor = (el) => {
      if (!el) return;
      if (el.isContentEditable) {
        // Rich editors (ProseMirror / Lexical) keep their own document state: writing textContent
        // is undone on their next render, so delete through the selection, which they observe.
        // DSH's composer is Lexical: replace its state with one empty paragraph through the editor
        // instance, so the host's own composer state follows.
        const lex = el.__lexicalEditor;
        if (lex && typeof lex.parseEditorState === 'function' && typeof lex.setEditorState === 'function') {
          try {
            lex.setEditorState(lex.parseEditorState(LEXICAL_EMPTY_STATE));
            return; // Lexical reconciles the DOM on its own schedule.
          } catch {
            // Fall through to the selection path.
          }
        }
        let ok = false;
        try {
          el.focus();
          const sel = window.getSelection?.();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(el);
            sel.removeAllRanges();
            sel.addRange(range);
            ok = document.execCommand?.('delete', false) === true;
          }
        } catch {
          ok = false;
        }
        if (ok && !readEditorText(el).trim()) return; // execCommand already fired the input event.
        el.textContent = '';
      } else {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        if (setter) setter.call(el, '');
        else el.value = '';
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const onKeyDown = (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const root = findComposerRoot();
      if (!root || !root.contains(e.target)) return;
      const editor = e.target.matches?.('[contenteditable], textarea') ? e.target : root.querySelector('[contenteditable], textarea');
      if (!editor) return;
      if (readEditorText(editor).trim().toLowerCase() !== '/recap') return;
      e.preventDefault();
      e.stopPropagation();
      clearEditor(editor);
      loadAndShowRecap({ awayMinutes: 0, expanded: true });
    };
    const onClickCapture = (e) => {
      const btn = e.target?.closest?.('button');
      if (!btn || btn === dockBtnRef.current) return;
      const root = findComposerRoot();
      if (!root || !root.contains(btn)) return;
      const editor = root.querySelector?.('[contenteditable], textarea');
      if (!editor || readEditorText(editor).trim().toLowerCase() !== '/recap') return;
      if (btn.type === 'submit' || /send|发送/i.test(btn.getAttribute('aria-label') || btn.textContent || '')) {
        e.preventDefault();
        e.stopPropagation();
        clearEditor(editor);
        loadAndShowRecap({ awayMinutes: 0, expanded: true });
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('click', onClickCapture, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('click', onClickCapture, true);
    };
  }, [loadAndShowRecap]);

  // ④ 边聊边记: the ledger of this session's project changed in the background -> brief "+1" on the icon.
  const ledgerSeqNow = dockLedgerSeq(feedState.snapshot, sessionId || null);
  const contextHigh = dockContextHigh(feedState.snapshot, sessionId || null);
  React.useEffect(() => {
    const prev = ledgerSeqRef.current;
    ledgerSeqRef.current = ledgerSeqNow;
    if (prev === null || ledgerSeqNow === null || ledgerSeqNow <= prev) return undefined;
    const until = Date.now() + 2400;
    setLedgerPulseUntil(until);
    const timer = setTimeout(() => setLedgerPulseUntil(0), 2420);
    return () => clearTimeout(timer);
  }, [ledgerSeqNow]);

  // Another session in this composer: start over silently.
  React.useEffect(() => {
    ledgerSeqRef.current = null;
    setLedgerPulseUntil(0);
    memo.current = null;
    seenSnapshot.current = null;
    setDwell(null);
    setLastTrigger(null);
    setFlashUntil(0);
    setMotion(null);
  }, [sessionId]);

  // Observe each new snapshot once (§4.8 triggers; the first one only records).
  React.useEffect(() => {
    const snapshot = feedState.snapshot;
    if (!snapshot || snapshot === seenSnapshot.current) return;
    seenSnapshot.current = snapshot;
    const now = Date.now();
    const observed = dockObserve(memo.current, snapshot, { t: tRef.current, currentSessionId: sessionId || null, now });
    memo.current = observed.memo;
    if (observed.flash) setFlashUntil(now + DOCK_SHOW_MS);
    // One event animation per observation (§4.8.3 rule 6); the glyph skips it under reduced motion.
    if (observed.motion) setMotion((current) => ({ kind: observed.motion, id: (current?.id || 0) + 1 }));
    const trigger = observed.trigger;
    if (!trigger) return;
    setLastTrigger(trigger);
    setAnnounce(trigger.text);
    if (snapshot.settings?.dockDetails === true) setDwell(null);
    else {
      const others = dockOthers(snapshot, sessionId || null);
      setDwell((current) => dockNextDwell(current, trigger, now, hovered.current, others));
    }
  }, [feedState.snapshot, sessionId]);

  // Settle on time (end of the dwell or of the flash), not on the next snapshot.
  React.useEffect(() => {
    const now = Date.now();
    const ends = [];
    if (dwell && dwell.left == null && dwell.until > now) ends.push(dwell.until);
    if (flashUntil > now) ends.push(flashUntil);
    if (!ends.length) return undefined;
    const timer = setTimeout(() => setTick((value) => value + 1), Math.min(...ends) - now + 20);
    return () => clearTimeout(timer);
  }, [dwell, flashUntil]);

  const now = Date.now();
  const view = dockView(t, { snapshot: feedState.snapshot, currentSessionId: sessionId || null, failures: feedState.failures, now, dwell, lastTrigger, flashUntil });
  if (view.hidden) return null;

  const toggleOverlay = () => {
    setRecapOpen(false);
    setOverlayTargetProjectId(null);
    setOverlayOpen((prev) => !prev);
  };
  const openOverlayFromCapsule = () => {
    setRecapOpen(false);
    recapTracker?.clearAway?.();
    setOverlayTargetProjectId(null);
    setOverlayOpen(true);
  };
  const openSettings = () => {
    try {
      ctx.get?.('pluginNavigation')?.openBundle?.(DOCK_PKG);
    } catch {
      // Navigation is optional.
    }
  };
  const pause = () => {
    if (hovered.current) return;
    hovered.current = true;
    setDwell((current) => dockPauseDwell(current, Date.now()));
  };
  const resume = () => {
    if (!hovered.current) return;
    hovered.current = false;
    setDwell((current) => dockResumeDwell(current, Date.now()));
  };
  const onBlur = (event) => {
    if (event.currentTarget.contains?.(event.relatedTarget)) return;
    resume();
  };

  return h(
    'span',
    {
      className: 'slate-dock-wrap',
      'data-state': view.state,
      'data-session-id': sessionId || undefined,
      'data-overlay-open': overlayOpen ? 'true' : undefined,
      onMouseEnter: pause,
      onMouseLeave: resume,
      onFocus: pause,
      onBlur,
      lang: locale,
    },
    h(
      'button',
      {
        ref: dockBtnRef,
        type: 'button',
        className: 'slate-dock',
        'aria-label': view.full,
        'aria-expanded': overlayOpen ? 'true' : 'false',
        onClick: toggleOverlay,
        'data-state': view.state,
        'data-dwell': view.dwelling ? 'true' : undefined,
        'data-details': view.details ? 'true' : undefined,
        'data-context-high': contextHigh ? 'true' : undefined,
        ...(contextHigh ? { title: t('dock.contextHigh') } : {}),
      },
      h(SlateDockGlyph, { tone: view.tone, hollow: view.hollow, sweep: view.sweep, motion, reduced }),
      // Keyed by the text so the swap back to the short line fades in (not under reduce-motion).
      h('span', { key: view.label, className: 'slate-dock-text', 'aria-hidden': 'true' }, view.label),
      ledgerPulseUntil > now && !overlayOpen
        ? h('span', { className: 'slate-dock-plus', 'data-slate-ledger-pulse': 'true', 'aria-hidden': 'true' }, '+1')
        : null
    ),
    h('span', { className: 'slate-sr', role: 'status', 'aria-live': 'polite' }, announce),
    !overlayOpen && typeof SlateRecapCapsule === 'function'
      ? h(SlateRecapCapsule, {
          open: recapOpen,
          awayMinutes: recapAwayMinutes,
          expanded: recapExpanded,
          recapNow: recapData.now,
          recapNext: recapData.next,
          onToggleExpand: () => setRecapExpanded((prev) => !prev),
          onOpenLedger: openOverlayFromCapsule,
          onClose: () => {
            setRecapOpen(false);
            recapTracker?.clearAway?.();
          },
          anchorRef: dockBtnRef,
          locale,
          t,
        })
      : null,
    typeof SlateStatusOverlay === 'function'
      ? h(SlateStatusOverlay, {
          open: overlayOpen,
          initialProjectId: overlayTargetProjectId,
          onClose: () => {
            setOverlayOpen(false);
            setOverlayTargetProjectId(null);
          },
          onJumpSession: openSession,
          onOpenSettings: openSettings,
          sessionId,
          feedState,
          api,
          locale,
          t,
          anchorRef: dockBtnRef,
        })
      : null
  );
}

function mountSlateStyles(ctx, tagId, cssText, label) {
  ctx.effect(() => {
    if (typeof document === 'undefined' || !cssText) return undefined;
    if (document.querySelector(`style[data-plugin-css=${JSON.stringify(tagId)}]`) !== null) return undefined;
    const tag = document.createElement('style');
    tag.dataset.plugin = DOCK_TYPE_ID;
    tag.dataset.pluginCss = tagId;
    tag.textContent = cssText;
    document.head.appendChild(tag);
    return () => tag.remove();
  }, label);
}

function dictionariesWithPrefix(prefix) {
  const pick = (dict) => Object.fromEntries(Object.entries(dict).filter(([key]) => key.startsWith(prefix)));
  return { zh: pick(SLATE_I18N.zh), en: pick(SLATE_I18N.en) };
}

/** `conversation.composer.dock`, order 0: after Mem0 (-1) and Strata (-0.5). */
function mountSlateDock(ctx, { feed, api, openSession, getLocale, subscribeLocale, recapTracker }) {
  mountSlateStyles(ctx, 'dsh-slate/dock.css', typeof DOCK_CSS === 'string' ? DOCK_CSS : '', 'dsh-slate: dock and settings styles');
  try {
    const localeService = ctx.get?.('locale');
    if (typeof localeService?.register === 'function') {
      ctx.effect(() => localeService.register(DOCK_LOCALE_NS, dictionariesWithPrefix('dock.')), 'dsh-slate: dock dictionaries');
    }
  } catch {
    // The dock carries its own dictionaries; host registration is optional.
  }
  ctx.effect(
    () =>
      ctx.slots.inject('conversation.composer.dock', () =>
        ctx.slots.register(
          { name: 'conversation.composer.dock', id: DOCK_SLOT_ID, order: 0, locale: DOCK_LOCALE_NS },
          (props) => h(SlateDock, { ctx, feed, api, openSession, getLocale, subscribeLocale, recapTracker, sessionId: props?.sessionId })
        )
      ),
    'dsh-slate: composer dock'
  );
}
