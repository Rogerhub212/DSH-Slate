/* Slate v3 Invisible Project Ledger, Recap Capsule, Strata Drawer & Copy Summary (0.3.2).
 *
 * Client-only script fragment bundled by scripts/build.mjs inside the closure
 * after src/client.js and src/ui/overlay-model.js, sharing `React`, `h`, and
 * pure helpers (`ov*`). All user/backend strings render strictly through React text nodes.
 */

function useFocusTrap(active, containerRef, initialFocusRef, onEscape) {
  const returnFocusRef = React.useRef(null);
  const onEscapeRef = React.useRef(onEscape);
  onEscapeRef.current = onEscape;

  React.useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = initialFocusRef?.current || containerRef?.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onEscapeRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !containerRef?.current) return;
      const focusables = [
        ...containerRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ),
      ];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === containerRef.current || !containerRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === containerRef.current || !containerRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      const prev = returnFocusRef.current;
      returnFocusRef.current = null;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        setTimeout(() => {
          const activeEl = document.activeElement;
          if (!activeEl || activeEl === document.body || activeEl === document.documentElement) {
            prev.focus();
          }
        }, 0);
      }
    };
  }, [active, containerRef, initialFocusRef]);
}

function SlateRecapCapsule({
  open,
  awayMinutes = 0,
  expanded = false,
  recapNow = '',
  recapNext = '',
  onToggleExpand,
  onOpenLedger,
  onClose,
  anchorRef,
  locale,
  t,
}) {
  const [boxStyle, setBoxStyle] = React.useState(null);

  const updatePosition = React.useCallback(() => {
    if (!open || typeof window === 'undefined') return;
    const dockRect = anchorRef?.current?.getBoundingClientRect?.();
    const composerHost = anchorRef?.current?.closest?.('form, [data-composer], .composer-box');
    const hostRect = composerHost?.getBoundingClientRect?.();
    const rect = (hostRect && hostRect.width > 0 && hostRect.height > 0) ? hostRect : dockRect;
    let inputRect = null;
    if (typeof document !== 'undefined') {
      const inputs = document.querySelectorAll('[contenteditable="true"], textarea');
      for (let i = 0; i < inputs.length; i++) {
        const r = inputs[i]?.getBoundingClientRect?.();
        if (r && r.width > 120 && r.height > 16 && r.left > 80 && r.top > 100) {
          inputRect = r;
          break;
        }
      }
    }
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setBoxStyle({ left: '16px', bottom: '92px' });
      return;
    }
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const width = Math.min(680, Math.max(260, vw - 24));
    const anchorX = inputRect
      ? Math.round(inputRect.left) - 16
      : (dockRect && dockRect.width > 0
          ? (dockRect.left > 280 ? Math.round(dockRect.left) - 330 : Math.round(dockRect.left))
          : Math.round(rect.left));
    const left = Math.max(12, Math.min(anchorX, vw - width - 12));
    const anchorTop = (hostRect && hostRect.width > 0)
      ? hostRect.top
      : (inputRect ? inputRect.top - 48 : rect.top);
    const bottom = Math.max(16, Math.round(vh - anchorTop + 10));
    setBoxStyle({ left: `${left}px`, bottom: `${bottom}px`, width: `${width}px` });
  }, [open, anchorRef]);

  React.useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, expanded]);

  React.useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, updatePosition, onClose]);

  if (!open) return null;

  const title = awayMinutes >= 3
    ? t('ledger.recapCap.titleAway', { m: awayMinutes })
    : t('ledger.recapCap.titleManual');
  const summaryText = [recapNow || t('ledger.recap.emptyNow'), recapNext || ''].filter(Boolean).map((x) => stripInlineMarkdown(x)).join(' ');

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-v3-recap-cap',
        'data-slate-recap-capsule': 'true',
        role: 'region',
        'aria-label': title,
        tabIndex: 0,
        lang: locale,
        style: boxStyle || { left: '16px', bottom: '92px' },
        onClick: (e) => {
          if (e.target.closest('button')) return;
          onToggleExpand?.();
        },
        onKeyDown: (e) => {
          if (e.target.closest('button')) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand?.();
          }
        },
      },
      h(
        'div',
        { className: 'sl-v3-recap-main' },
        h(
          'div',
          { className: 'sl-v3-recap-head' },
          h('span', { className: 'sl-v3-recap-dot', 'aria-hidden': 'true' }),
          h('span', null, title)
        ),
        h('div', { className: 'sl-v3-recap-text' }, summaryText),
        expanded
          ? h(
              'div',
              { className: 'sl-v3-recap-detail' },
              h('span', null, t('ledger.recapCap.sub')),
              h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-mini-btn',
                  'data-slate-recap-open-panel': 'true',
                  onClick: () => onOpenLedger?.(),
                },
                t('ledger.recapCap.openPanel')
              )
            )
          : null
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'sl-v3-close-x',
          'data-slate-recap-close': 'true',
          title: t('ledger.recapCap.close'),
          'aria-label': t('ledger.recapCap.close'),
          onClick: onClose,
        },
        '×'
      )
    )
  );
}

function ovIsImeEvent(e, composingRef, compEndedAtRef) {
  return Boolean(
    e?.nativeEvent?.isComposing
    || e?.isComposing
    || e?.keyCode === 229
    || composingRef?.current
    || (compEndedAtRef?.current && Date.now() - compEndedAtRef.current < 40)
  );
}

function SlateStatusOverlay({
  open,
  initialProjectId = null,
  onClose,
  onJumpSession,
  sessionId = null,
  feedState,
  api,
  locale,
  t,
  anchorRef,
}) {
  const [selectedProjectId, setSelectedProjectId] = React.useState(null);
  const [overlayState, setOverlayState] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [memInput, setMemInput] = React.useState('');
  const [addingTodo, setAddingTodo] = React.useState(false);
  const [todoInput, setTodoInput] = React.useState('');
  const [undoBar, setUndoBar] = React.useState(null);
  const [dismissedPendingId, setDismissedPendingId] = React.useState('');
  const [foldViewRef, setFoldViewRef] = React.useState(null);
  const [foldDetailLoading, setFoldDetailLoading] = React.useState(false);
  const [foldDetail, setFoldDetail] = React.useState(null);
  const [foldShowRaw, setFoldShowRaw] = React.useState(false);
  const [foldRawLoading, setFoldRawLoading] = React.useState(false);
  const [foldRawResult, setFoldRawResult] = React.useState(null);
  const [summaryCopied, setSummaryCopied] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [searchRes, setSearchRes] = React.useState(null);
  const [searchLoading, setSearchLoading] = React.useState(false);
  const [searchDetail, setSearchDetail] = React.useState(null);
  const [relayView, setRelayView] = React.useState(false);
  const [dismissedSyncAt, setDismissedSyncAt] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [loadErrorKey, setLoadErrorKey] = React.useState('');
  const [boxStyle, setBoxStyle] = React.useState(null);

  const cardRef = React.useRef(null);
  const todoInputRef = React.useRef(null);
  const foldOpenRef = React.useRef(false);
  const memComposingRef = React.useRef(false);
  const memCompEndedAtRef = React.useRef(0);
  const todoComposingRef = React.useRef(false);
  const todoCompEndedAtRef = React.useRef(0);
  const reqSeqRef = React.useRef(0);
  const projectEpochRef = React.useRef(0);
  const wasOpenRef = React.useRef(false);
  const autoSeqRef = React.useRef(null);
  const infoTimerRef = React.useRef(null);
  const searchInputRef = React.useRef(null);
  const searchComposingRef = React.useRef(false);
  const searchSeqRef = React.useRef(0);
  const searchStateRef = React.useRef({ open: false, detail: false });
  const snapshot = feedState?.snapshot || null;

  foldOpenRef.current = Boolean(foldViewRef);
  searchStateRef.current = { open: searchOpen, detail: Boolean(searchDetail), relay: relayView };

  const fetchState = React.useCallback(async (explicitPid) => {
    if (!api?.getOverlayState) return;
    const seq = ++reqSeqRef.current;
    const epoch = projectEpochRef.current;
    setLoading(true);
    try {
      const targetPid = explicitPid !== undefined ? explicitPid : selectedProjectId;
      const res = await api.getOverlayState({
        ...(targetPid ? { projectId: targetPid } : {}),
        ...(sessionId ? { sessionId } : {}),
      });
      if (seq !== reqSeqRef.current || epoch !== projectEpochRef.current) return;
      if (targetPid && res?.projectId && res.projectId !== targetPid) return;
      setLoadErrorKey('');
      setOverlayState(res || null);
      if (res?.projectId && !targetPid) setSelectedProjectId(res.projectId);
    } catch (err) {
      if (seq === reqSeqRef.current && epoch === projectEpochRef.current) {
        setLoadErrorKey(ovSafeErrorKey(err, 'overlay.loadFailed'));
      }
    } finally {
      if (seq === reqSeqRef.current && epoch === projectEpochRef.current) setLoading(false);
    }
  }, [api, selectedProjectId, sessionId]);

  React.useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      setFoldViewRef(null);
      setSummaryCopied(false);
      setAddingTodo(false);
      setSearchOpen(false);
      setSearchQuery('');
      setSearchTerm('');
      setSearchRes(null);
      setSearchDetail(null);
      setRelayView(false);
      searchComposingRef.current = false;
      memComposingRef.current = false;
      todoComposingRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    const nextPid = initialProjectId || ovResolveProjectId({
      currentSessionId: sessionId,
      snapshot,
      overlayState,
    });
    if (justOpened && nextPid && nextPid !== selectedProjectId) {
      setSelectedProjectId(nextPid);
    }
    fetchState(nextPid || undefined);
  }, [open, initialProjectId]);

  React.useEffect(() => {
    if (!open || !snapshot) return;
    const seq = reqSeqRef.current;
    if (seq > 0 && !busy && !memComposingRef.current && !todoComposingRef.current) {
      fetchState(selectedProjectId || undefined);
    }
  }, [snapshot?.revision]);

  const updatePosition = React.useCallback(() => {
    if (!open || typeof window === 'undefined') return;
    const rect = anchorRef?.current?.getBoundingClientRect?.();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setBoxStyle({ left: '16px', bottom: '52px' });
      return;
    }
    const vw = window.innerWidth || 1024;
    const width = Math.min(490, Math.max(280, vw - 24));
    const left = Math.max(12, Math.min(Math.round(rect.left), vw - width - 12));
    const bottom = Math.max(12, Math.round((window.innerHeight || 768) - rect.top + 8));
    setBoxStyle({ left: `${left}px`, bottom: `${bottom}px`, width: `${width}px` });
  }, [open, anchorRef]);

  React.useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, overlayState, undoBar, foldViewRef]);

  React.useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open || !foldViewRef || !api?.readStrataFoldDetail) return undefined;
    const targetPid = selectedProjectId || overlayState?.projectId || null;
    if (!targetPid) return undefined;
    let cancelled = false;
    setFoldShowRaw(false);
    setFoldRawResult(null);
    setFoldDetailLoading(true);
    api.readStrataFoldDetail({
      projectId: targetPid,
      ...(foldViewRef.foldId ? { foldId: foldViewRef.foldId } : {}),
      ...(foldViewRef.archiveRef ? { archiveRef: foldViewRef.archiveRef } : {}),
      includeRaw: false,
    }).then((res) => {
      if (!cancelled) setFoldDetail(res || null);
    }).catch(() => {
      if (!cancelled) setFoldDetail(null);
    }).finally(() => {
      if (!cancelled) setFoldDetailLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, foldViewRef, selectedProjectId, overlayState?.projectId, api]);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (e.isComposing || e.keyCode === 229 || searchComposingRef.current) return;
      if (foldOpenRef.current) {
        setFoldViewRef(null);
        return;
      }
      if (searchStateRef.current.relay) {
        setRelayView(false);
        return;
      }
      if (searchStateRef.current.detail) {
        setSearchDetail(null);
        return;
      }
      if (searchStateRef.current.open) {
        setSearchOpen(false);
        setSearchQuery('');
        setSearchTerm('');
        setSearchRes(null);
        return;
      }
      onClose();
    };
    const onPointerDown = (e) => {
      const target = e.target;
      if (target && !document.contains(target)) return;
      if (cardRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, onClose, anchorRef]);

  // ④ 边聊边记: a new auto-ledger activity shows the latest-operation revert strip (no popup).
  const autoInfo = overlayState?.v3Ledger?.autoLedger || null;
  React.useEffect(() => {
    if (!open || !autoInfo) return;
    const seq = Number(autoInfo.seq) || 0;
    const prevSeq = autoSeqRef.current;
    autoSeqRef.current = seq;
    const latest = autoInfo.latest;
    if (!latest || !latest.id) return;
    const isNew = prevSeq === null
      ? Date.now() - (Number(latest.at) || 0) < 10 * 60_000
      : seq > prevSeq;
    if (!isNew) return;
    setUndoBar((cur) => (cur && cur.type !== 'auto' && cur.type !== 'info' ? cur : {
      type: 'auto',
      activityId: latest.id,
      // Text is rendered at paint time (see undoBarText) so a language switch updates it.
      render: (tt, trio) => ovAutoActivityText(tt, latest, trio),
      btnKey: 'ledger.action.recall',
    }));
  }, [open, autoInfo?.seq, overlayState?.projectId]);

  React.useEffect(() => () => {
    if (infoTimerRef.current) clearTimeout(infoTimerRef.current);
  }, []);

  // ③ 跨会话历史秒查: debounced search over this project's memory (incl. stopped), folds and todos.
  React.useEffect(() => {
    if (!open || !searchOpen) return undefined;
    const q = searchTerm.trim();
    const activePid = selectedProjectId || overlayState?.projectId || null;
    const seq = ++searchSeqRef.current;
    if (!q || !activePid || !api?.searchLedger) {
      setSearchRes(null);
      setSearchLoading(false);
      return undefined;
    }
    setSearchLoading(true);
    const timer = setTimeout(() => {
      api.searchLedger({ projectId: activePid, query: q }).then((res) => {
        if (seq === searchSeqRef.current) setSearchRes(res && res.ok ? res : { ok: false, results: [], total: 0 });
      }).catch(() => {
        if (seq === searchSeqRef.current) setSearchRes({ ok: false, results: [], total: 0 });
      }).finally(() => {
        if (seq === searchSeqRef.current) setSearchLoading(false);
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [open, searchOpen, searchTerm, selectedProjectId, overlayState?.projectId, api]);

  // The expanded original carries server-localized speaker labels: a language switch folds it
  // back so the next expand loads it in the new language.
  React.useEffect(() => {
    if (foldRawResult && foldRawResult.locale && foldRawResult.locale !== locale) {
      setFoldRawResult(null);
      setFoldShowRaw(false);
    }
  }, [locale]);

  if (!open) return null;

  const activePid = selectedProjectId || overlayState?.projectId || null;
  const projectsList = Array.isArray(overlayState?.projects) ? overlayState.projects : [];
  const projectName = ovProjectDisplayName({
    projectId: activePid,
    snapshot,
    overlayState,
    fallbackName: t('overlay.defaultProject'),
  });
  const ledger = overlayState?.v3Ledger || null;
  const isTrio = Boolean(ledger?.trioActive);
  const memories = Array.isArray(ledger?.memories) ? ledger.memories : [];
  const todos = Array.isArray(ledger?.todos) ? ledger.todos : [];
  const folds = Array.isArray(ledger?.strataFolds) ? ledger.strataFolds : [];
  const latestFold = folds[0] || null;
  const pending = ovDeterministicPendingSession({
    snapshot,
    overlayState,
    currentProjectId: activePid,
    currentSessionId: sessionId,
  });
  const showPendingBar = Boolean(pending && pending.sessionId && pending.sessionId !== dismissedPendingId);

  const recapNow = ledger?.progressRecap?.now
    || (memories.length > 0 && !ledger?.hasActiveSession ? t('ledger.recap.emptyWithRules') : t('ledger.recap.emptyNow'));
  const recapNext = ledger?.progressRecap?.next || t('ledger.recap.emptyNext');

  /** @param {(tt: Function, trio: boolean) => string} render translated at paint time */
  const showInfo = (render) => {
    if (infoTimerRef.current) clearTimeout(infoTimerRef.current);
    setUndoBar({ type: 'info', render });
    infoTimerRef.current = setTimeout(() => {
      setUndoBar((cur) => (cur && cur.type === 'info' ? null : cur));
    }, 3000);
  };

  const handleUndoActivity = async (activityId) => {
    if (!activePid || !activityId || !api?.undoLedgerActivity || busy) return;
    setBusy(true);
    try {
      const res = await api.undoLedgerActivity({ projectId: activePid, activityId, ...(sessionId ? { sessionId } : {}) });
      if (res?.overlayState) {
        autoSeqRef.current = Number(res.overlayState?.v3Ledger?.autoLedger?.seq) || autoSeqRef.current;
        setOverlayState(res.overlayState);
      }
      if (res?.ok) {
        setLoadErrorKey('');
        showInfo((tt, trio) => ovAutoUndoneText(tt, res, trio));
      } else {
        setUndoBar(null);
        setLoadErrorKey('overlay.actionFailed');
      }
    } catch {
      setUndoBar(null);
      setLoadErrorKey('overlay.actionFailed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAutoLedger = async () => {
    if (!api?.setAutoLedger || busy) return;
    const next = !(ledger?.autoLedger?.enabled !== false);
    setBusy(true);
    try {
      const res = await api.setAutoLedger({ enabled: next });
      if (res?.ok) {
        setOverlayState((cur) => (cur?.v3Ledger ? {
          ...cur,
          v3Ledger: { ...cur.v3Ledger, autoLedger: { ...(cur.v3Ledger.autoLedger || {}), enabled: res.enabled } },
        } : cur));
        showInfo((tt) => tt(res.enabled ? 'ledger.auto.switchOn' : 'ledger.auto.switchOff'));
      } else {
        setLoadErrorKey('overlay.actionFailed');
      }
    } catch {
      setLoadErrorKey('overlay.actionFailed');
    } finally {
      setBusy(false);
    }
  };

  const handleProjectChange = (nextPid) => {
    autoSeqRef.current = null;
    projectEpochRef.current += 1;
    setSelectedProjectId(nextPid);
    setFoldViewRef(null);
    setUndoBar(null);
    setAddingTodo(false);
    setSearchRes(null);
    setSearchDetail(null);
    setRelayView(false);
    setMemInput('');
    setTodoInput('');
    fetchState(nextPid);
  };

  const handleAddMemory = async (e) => {
    e.preventDefault();
    if (ovIsImeEvent(e, memComposingRef, memCompEndedAtRef)) return;
    const text = memInput.trim();
    if (!text || !activePid || !api?.addLedgerMemory || busy) return;
    setBusy(true);
    try {
      const nextState = await api.addLedgerMemory({ projectId: activePid, text, ...(sessionId ? { sessionId } : {}) });
      if (nextState) setOverlayState(nextState);
      setMemInput('');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMemory = async (m) => {
    if (!activePid || !m?.id || !api?.deleteLedgerMemory || busy) return;
    setBusy(true);
    try {
      const res = await api.deleteLedgerMemory({
        projectId: activePid,
        memoryId: m.id,
        sourceKind: m.sourceKind || 'rule',
        ...(m.docSection ? { docSection: m.docSection } : {}),
        ...(sessionId ? { sessionId } : {}),
      });
      if (res?.overlayState) setOverlayState(res.overlayState);
      if (res?.ok) {
        setLoadErrorKey('');
        setUndoBar({
          type: 'delete',
          render: (tt) => tt(res?.mem0Superseded === true ? 'ledger.undo.deletedTrio' : 'ledger.undo.deletedSolo', { text: m.text }),
          btnKey: 'ledger.action.undo',
          payload: res.undo,
        });
      } else {
        setLoadErrorKey('overlay.actionFailed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteMemory = async (m) => {
    if (!activePid || !m?.id || !api?.promoteLedgerMemory || busy) return;
    setBusy(true);
    try {
      const res = await api.promoteLedgerMemory({
        projectId: activePid,
        memoryId: m.id,
        expectedTextDigest: m.digest,
        confirmedByUser: true,
        ...(sessionId ? { sessionId } : {}),
      });
      if (res?.overlayState) setOverlayState(res.overlayState);
      if (res?.ok) {
        setLoadErrorKey('');
        if (res.event !== 'DEDUP') {
          setUndoBar({
            type: 'promote',
            render: (tt) => tt('ledger.undo.promoted'),
            btnKey: 'ledger.action.recall',
            payload: { projectId: activePid, memoryId: res.memoryId || m.id },
          });
        } else {
          // Already in global memory: still say so, nothing to take back.
          showInfo((tt) => tt('ledger.undo.promotedDedup'));
        }
      } else {
        setLoadErrorKey(ovActionFailureSpec(res)?.key || 'overlay.actionFailed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!undoBar || busy) return;
    if (undoBar.type === 'auto') {
      handleUndoActivity(undoBar.activityId);
      return;
    }
    setBusy(true);
    try {
      let res = null;
      if (undoBar.type === 'delete' && api?.restoreLedgerMemory) {
        res = await api.restoreLedgerMemory({ ...undoBar.payload, ...(sessionId ? { sessionId } : {}) });
      } else if (undoBar.type === 'promote' && api?.unpromoteLedgerMemory) {
        res = await api.unpromoteLedgerMemory({ ...undoBar.payload, ...(sessionId ? { sessionId } : {}) });
      }
      if (res?.overlayState) setOverlayState(res.overlayState);
      if (undoBar.type === 'delete' && res?.ok) showInfo((tt) => tt('ledger.undo.restoredDelete'));
      else setUndoBar(null);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTodo = async (td) => {
    if (!activePid || !td?.id || !api?.toggleLedgerTodo || busy) return;
    setBusy(true);
    try {
      const res = await api.toggleLedgerTodo({
        projectId: activePid,
        todoId: td.id,
        done: !td.done,
        ...(sessionId ? { sessionId } : {}),
      });
      if (res?.overlayState) setOverlayState(res.overlayState);
    } finally {
      setBusy(false);
    }
  };

  const handleAddTodo = async (e) => {
    e.preventDefault();
    if (ovIsImeEvent(e, todoComposingRef, todoCompEndedAtRef)) return;
    const text = todoInput.trim();
    setAddingTodo(false);
    setTodoInput('');
    if (!text || !activePid || !api?.addLedgerTodo || busy) return;
    setBusy(true);
    try {
      const res = await api.addLedgerTodo({ projectId: activePid, text, ...(sessionId ? { sessionId } : {}) });
      if (res?.overlayState) setOverlayState(res.overlayState);
    } finally {
      setBusy(false);
    }
  };

  const handleStartRelay = async () => {
    if (!sessionId || !api?.startRelaySession || busy) return;
    setBusy(true);
    try {
      const res = await api.startRelaySession({ sessionId, locale });
      if (res?.ok && res.sessionId) {
        setLoadErrorKey('');
        onClose();
        onJumpSession?.(res.sessionId);
      } else {
        setLoadErrorKey('ledger.relay.failed');
      }
    } catch {
      setLoadErrorKey('ledger.relay.failed');
    } finally {
      setBusy(false);
    }
  };

  const openSearch = () => {
    setSearchOpen(true);
    setSearchDetail(null);
    setTimeout(() => searchInputRef.current?.focus?.(), 0);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchTerm('');
    setSearchRes(null);
    setSearchDetail(null);
  };

  const searchTypeLabel = (r) => {
    if (r.type === 'fold') return t('ledger.search.typeFold');
    if (r.type === 'todo') return r.done ? t('ledger.search.typeTodoDone') : t('ledger.search.typeTodoOpen');
    return r.active === false ? t('ledger.search.typeMemoryStopped') : t('ledger.search.typeMemoryActive');
  };

  const openSearchResult = (r) => {
    if (!r) return;
    if (r.type === 'fold') {
      openFoldDetail(r.foldId, r.archiveRef, r);
      return;
    }
    setSearchDetail(r);
  };

  const openFoldDetail = (foldId, archiveRef, fallbackFold = null) => {
    setFoldDetail(null);
    setFoldShowRaw(false);
    setFoldRawResult(null);
    setFoldViewRef({
      foldId: foldId || latestFold?.foldId || null,
      archiveRef: archiveRef || latestFold?.archiveRef || null,
      fallbackFold: fallbackFold || latestFold,
    });
  };

  const activeFold = foldDetail?.fold || foldViewRef?.fallbackFold || null;
  const activeFoldBullets = Array.isArray(activeFold?.bullets) && activeFold.bullets.length > 0
    ? activeFold.bullets
    : (activeFold?.summary ? [activeFold.summary] : []);
  const activeFoldArchiveRef = activeFold?.archiveRef || foldViewRef?.archiveRef || null;

  const loadFoldRaw = async () => {
    if (!activeFoldArchiveRef || !activePid || !api?.readStrataFoldDetail) return;
    setFoldRawLoading(true);
    try {
      const res = await api.readStrataFoldDetail({
        projectId: activePid,
        ...(activeFold?.foldId ? { foldId: activeFold.foldId } : {}),
        archiveRef: activeFoldArchiveRef,
        includeRaw: true,
        locale,
      });
      // Speaker labels are localized on the server: remember which language they are in.
      setFoldRawResult({ ...(res?.rawArchive || { ok: false, status: 'unavailable' }), locale });
    } catch {
      setFoldRawResult({ ok: false, status: 'error', locale });
    } finally {
      setFoldRawLoading(false);
    }
  };
  const toggleFoldRaw = async () => {
    const next = !foldShowRaw;
    setFoldShowRaw(next);
    if (!next || (foldRawResult && foldRawResult.locale === locale)) return;
    await loadFoldRaw();
  };


  const renderFoldRawBody = () => {
    if (foldRawLoading) return h('div', { className: 'sl-v3-strata-meta' }, t('ledger.drawer.loadingRaw'));
    if (!activeFoldArchiveRef) return h('div', { className: 'sl-v3-strata-meta' }, t('ledger.drawer.rawUnavailable'));
    if (!foldRawResult) return null;
    if (!foldRawResult.ok) {
      const map = {
        rotated: 'overlay.archive.rotated',
        missing: 'overlay.archive.missing',
        unavailable: 'overlay.archive.unavailable',
        'invalid-ref': 'overlay.archive.invalidRef',
        forbidden: 'overlay.archive.forbidden',
      };
      return h('div', { className: 'sl-v3-strata-meta' }, t(map[foldRawResult.status] || 'overlay.archive.error'));
    }
    return h('pre', { className: 'sl-v3-raw-pre sl-v3-fold-raw', 'data-slate-fold-raw-text': 'true' }, foldRawResult.content || '');
  };

  const renderSearchList = () => {
    const q = searchTerm.trim();
    const results = Array.isArray(searchRes?.results) ? searchRes.results : [];
    let status = null;
    if (!q) status = h('div', { className: 'sl-v3-empty-guide', 'data-slate-search-hint': 'true' }, t('ledger.search.hint'));
    else if (searchLoading && !searchRes) status = h('div', { className: 'sl-v3-strata-meta' }, t('ledger.search.loading'));
    else if (searchRes && results.length === 0) status = h('div', { className: 'sl-v3-empty-guide', 'data-slate-search-empty': 'true' }, t('ledger.search.empty', { q }));
    return [
      h(
        'div',
        { key: 'search-body', className: 'sl-v3-pop-body', 'data-slate-search-view': 'true' },
        h(
          'div',
          { className: 'sl-v3-strata-meta', 'data-slate-search-scope': isTrio ? 'trio' : 'solo' },
          isTrio ? t('ledger.search.scopeTrio', { project: projectName }) : t('ledger.search.scopeSolo', { project: projectName })
        ),
        q && results.length > 0
          ? h('div', { className: 'sl-v3-strata-meta', 'data-slate-search-count': String(searchRes?.total || results.length) }, t('ledger.search.count', { n: searchRes?.total || results.length }))
          : null,
        status,
        q && results.length > 0
          ? h(
              'div',
              { className: 'sl-v3-search-list' },
              results.map((r, i) =>
                h(
                  'button',
                  {
                    key: `${r.type}:${r.id || r.foldId || i}`,
                    type: 'button',
                    className: `sl-v3-search-row${r.type === 'memory' && r.active === false ? ' is-stopped' : ''}${r.type === 'todo' && r.done ? ' is-done' : ''}`,
                    'data-slate-search-result': r.type,
                    onClick: () => openSearchResult(r),
                  },
                  h(
                    'span',
                    { className: 'sl-v3-search-row-meta' },
                    h('span', { className: `sl-v3-search-type is-${r.type}` }, searchTypeLabel(r)),
                    h('span', null, ovFormatTime(r.at || r.createdAt))
                  ),
                  h('span', { className: 'sl-v3-search-row-text' }, r.type === 'fold' ? (r.topic || r.summary || '') : r.text),
                  r.type === 'fold' && r.topic && r.summary ? h('span', { className: 'sl-v3-search-row-sub' }, r.summary) : null
                )
              )
            )
          : null
      ),
    ];
  };

  const relayInfo = ledger?.relay || null;
  const crossSync = ledger?.crossSync || null;
  const relayIncoming = relayInfo?.incoming || null;

  const renderRelayCard = () => {
    if (!relayIncoming) return null;
    const subKey = relayIncoming.stageKind === 'fold' ? 'ledger.relay.cardSubFold' : 'ledger.relay.cardSubRecap';
    return h(
      'div',
      { key: 'relay-card', className: 'sl-v3-relay-card', 'data-slate-relay-card': relayIncoming.delivered ? 'delivered' : 'pending' },
      h(
        'div',
        { className: 'sl-v3-relay-card-head' },
        h('span', { className: 'sl-v3-jump-dot', 'aria-hidden': 'true' }),
        h('span', null, relayIncoming.delivered
          ? t('ledger.relay.cardDone', { title: relayIncoming.fromTitle })
          : t('ledger.relay.cardPending', { title: relayIncoming.fromTitle }))
      ),
      h('div', { className: 'sl-v3-relay-card-sub' }, t(subKey, { m: relayIncoming.memories.length, t: relayIncoming.todos.length })),
      h(
        'div',
        { className: 'sl-v3-relay-card-acts' },
        h('button', { type: 'button', className: 'sl-v3-mini-btn', 'data-slate-relay-view': 'true', onClick: () => setRelayView(true) }, t('ledger.relay.view')),
        relayIncoming.fromSessionId
          ? h('button', {
              type: 'button',
              className: 'sl-v3-mini-btn',
              'data-slate-relay-source': 'true',
              onClick: () => {
                onClose();
                onJumpSession?.(relayIncoming.fromSessionId);
              },
            }, t('ledger.relay.backToSource'))
          : null
      )
    );
  };

  const renderRelayView = () => {
    const p = relayIncoming;
    const list = (items) => h('ul', { className: 'sl-v3-strata-bullets' }, items.length > 0 ? items.map((x, i) => h('li', { key: i }, x)) : h('li', null, t('ledger.relay.none')));
    return [
      h(
        'div',
        { key: 'relay-body', className: 'sl-v3-pop-body', 'data-slate-relay-page': p.stageKind },
        h(
          'div',
          { className: 'sl-v3-sec-head' },
          h('span', { className: 'sl-v3-sec-title' }, t('ledger.relay.pageFrom', { title: p.fromTitle })),
          h('span', { className: 'sl-v3-strata-meta' }, ovFormatTime(p.at))
        ),
        h(
          'div',
          { className: 'sl-v3-fold-layer' },
          h('div', { className: 'sl-v3-strata-card-title' }, p.stageKind === 'fold' ? t('ledger.relay.stageFold') : t('ledger.relay.stageRecap')),
          h('div', { className: 'sl-v3-strata-card' }, p.stageText || t('ledger.relay.none'))
        ),
        h(
          'div',
          { className: 'sl-v3-fold-layer' },
          h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.relay.memories', { n: p.memories.length })),
          list(p.memories)
        ),
        h(
          'div',
          { className: 'sl-v3-fold-layer' },
          h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.relay.todos', { n: p.todos.length })),
          list(p.todos)
        )
      ),
      h(
        'div',
        { key: 'relay-foot', className: 'sl-v3-fold-foot' },
        h('span', null, t('ledger.relay.keep')),
        p.fromSessionId
          ? h('button', {
              type: 'button',
              className: 'sl-v3-mini-btn is-pri',
              'data-slate-relay-source-link': 'true',
              onClick: () => {
                onClose();
                onJumpSession?.(p.fromSessionId);
              },
            }, t('ledger.relay.backToSourceLink'))
          : null
      ),
    ];
  };

  const renderSearchDetail = () => {
    const r = searchDetail;
    const lines = [];
    if (r.sessionTitle) lines.push(r.auto ? t('ledger.search.notedInAuto', { title: r.sessionTitle }) : t('ledger.search.notedIn', { title: r.sessionTitle }));
    else if (r.auto) lines.push(t('ledger.search.notedAuto'));
    if (r.type === 'memory' && r.active === false && r.replacedByText) lines.push(t('ledger.search.stoppedFor', { text: r.replacedByText }));
    if (r.type === 'memory' && r.replacesText) lines.push(t('ledger.search.replacedFrom', { text: r.replacesText }));
    if (r.globalExpired) lines.push(t('ledger.search.globalExpired'));
    if (r.at || r.createdAt) lines.push(t('ledger.search.at', { time: ovFormatTime(r.at || r.createdAt) }));
    return [
      h(
        'div',
        { key: 'search-detail', className: 'sl-v3-pop-body', 'data-slate-search-detail': r.type },
        h('div', { className: 'sl-v3-strata-card-title' }, searchTypeLabel(r)),
        h('div', { className: 'sl-v3-strata-card sl-v3-search-detail-text' }, r.text),
        lines.length > 0
          ? h('ul', { className: 'sl-v3-search-detail-lines' }, lines.map((line, i) => h('li', { key: i }, line)))
          : null
      ),
      r.sessionId
        ? h(
            'div',
            { key: 'search-detail-foot', className: 'sl-v3-fold-foot' },
            h('span', null, r.sessionTitle || ''),
            h(
              'button',
              {
                type: 'button',
                className: 'sl-v3-mini-btn is-pri',
                'data-slate-search-jump': 'true',
                onClick: () => {
                  onClose();
                  onJumpSession?.(r.sessionId);
                },
              },
              t('ledger.drawer.jumpSource')
            )
          )
        : null,
    ];
  };

  const hasStrataFolds = folds.length > 0;
  const isAllEmpty = !loading && !ledger?.progressRecap?.now && memories.length === 0 && todos.length === 0 && folds.length === 0;

  const pendingMsg = pending
    ? (pending.kind === 'done'
        ? (pending.title ? t('ledger.session.justDone', { title: pending.title }) : t('ledger.session.justDoneAnon'))
        : (pending.title ? t('ledger.session.awaiting', { title: pending.title }) : t('ledger.session.awaitingAnon')))
    : '';

  return renderInBodyPortal(
    h(
      React.Fragment,
      null,
      h(
        'div',
        {
          ref: cardRef,
          className: 'sl-v3-pop',
          'data-slate-overlay': 'true',
          ...(foldViewRef ? { 'data-slate-fold-detail': 'true' } : {}),
          ...(searchOpen ? { 'data-slate-search-mode': 'true' } : {}),
          role: 'dialog',
          'aria-label': t('ledger.dialogLabel'),
          lang: locale,
          style: boxStyle || { left: '16px', bottom: '52px' },
        },
        h(
          'div',
          { className: 'sl-v3-pop-top' },
          foldViewRef
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-back-btn',
                  'data-slate-fold-back': 'true',
                  onClick: () => setFoldViewRef(null),
                },
                t('ledger.drawer.back')
              )
            : relayView
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-back-btn',
                    'data-slate-relay-back': 'true',
                    onClick: () => setRelayView(false),
                  },
                  t('ledger.drawer.back')
                )
            : searchDetail
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-back-btn',
                    'data-slate-search-back': 'true',
                    onClick: () => setSearchDetail(null),
                  },
                  t('ledger.drawer.back')
                )
            : searchOpen
              ? h('input', {
                  ref: searchInputRef,
                  type: 'search',
                  className: 'sl-v3-search-input',
                  'data-slate-search-input': 'true',
                  'aria-label': t('ledger.search.open'),
                  placeholder: isTrio ? t('ledger.search.placeholder') : t('ledger.search.placeholderSolo'),
                  value: searchQuery,
                  maxLength: 80,
                  autoFocus: true,
                  onChange: (e) => {
                    setSearchQuery(e.target.value);
                    if (!searchComposingRef.current && !e.nativeEvent?.isComposing) setSearchTerm(e.target.value);
                  },
                  onCompositionStart: () => { searchComposingRef.current = true; },
                  onCompositionEnd: (e) => {
                    searchComposingRef.current = false;
                    setSearchTerm(e.target.value);
                  },
                })
            : h(
                'select',
                {
                  className: 'sl-v3-proj-select',
                  'data-slate-project-select': 'true',
                  'aria-label': t('overlay.projectSelect'),
                  value: activePid || '',
                  onChange: (e) => handleProjectChange(e.target.value),
                },
                projectsList.length > 0
                  ? projectsList.map((p) =>
                      h(
                        'option',
                        { key: p.projectId, value: p.projectId },
                        p.hasActiveSession === false ? `${p.name}${t('ledger.project.noSessionSuffix')}` : p.name
                      )
                    )
                  : h('option', { value: activePid || '' }, projectName)
              ),
          h(
            'div',
            { className: 'sl-v3-pop-top-right' },
            searchOpen && !searchDetail && !foldViewRef
              ? h('span', { className: 'sl-v3-search-esc', 'data-slate-search-esc': 'true' }, t('ledger.search.esc'))
              : null,
            !foldViewRef && !searchOpen && !relayView
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-icon-btn',
                    'data-slate-search-open': 'true',
                    title: t('ledger.search.open'),
                    'aria-label': t('ledger.search.open'),
                    disabled: !activePid || !api?.searchLedger,
                    onClick: openSearch,
                  },
                  '🔍'
                )
              : null,
            !foldViewRef && !searchOpen && !relayView
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-ghost-btn',
                    'data-slate-copy-summary': 'true',
                    disabled: !ledger,
                    onClick: () => {
                      const text = ovBuildPlainSummaryText(t, { projectName, ledger });
                      if (!text) return;
                      const copied = () => {
                        setSummaryCopied(true);
                        setTimeout(() => setSummaryCopied(false), 1500);
                      };
                      try {
                        if (!navigator?.clipboard?.writeText) throw new Error('no clipboard');
                        navigator.clipboard.writeText(text).then(copied, () => setLoadErrorKey('overlay.actionFailed'));
                      } catch {
                        setLoadErrorKey('overlay.actionFailed');
                      }
                    },
                  },
                  summaryCopied ? t('ledger.summary.copied') : t('ledger.summary.copy')
                )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'sl-v3-close-x',
                'data-slate-overlay-close': 'true',
                title: t('ledger.action.close'),
                'aria-label': t('ledger.action.close'),
                onClick: onClose,
              },
              '×'
            )
          )
        ),
        foldViewRef
          ? [
              h(
                'div',
                { key: 'fold-body', className: 'sl-v3-pop-body' },
                h(
                  'div',
                  { className: 'sl-v3-strata-meta', 'data-slate-fold-meta': 'true' },
                  activeFold
                    ? t('ledger.drawer.meta', {
                        session: activeFold.sessionTitle || t('ledger.drawer.recentSession'),
                        time: ovFormatTime(activeFold.at || activeFold.createdAt),
                      })
                    : t('ledger.drawer.metaDefault')
                ),
                h(
                  'div',
                  { className: 'sl-v3-fold-layer' },
                  h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.drawer.topicLabel')),
                  h('div', { className: 'sl-v3-fold-topic' }, activeFold?.topic || (activeFold?.autoCount ? t('ledger.drawer.autoTopic', { n: activeFold.autoCount }) : t('ledger.drawer.title')))
                ),
                h(
                  'div',
                  { className: 'sl-v3-strata-card' },
                  h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.drawer.cardTitle')),
                  foldDetailLoading
                    ? h('div', { className: 'sl-v3-strata-meta' }, t('shell.loading'))
                    : (activeFoldBullets.length > 0
                        ? h('ul', { className: 'sl-v3-strata-bullets' }, activeFoldBullets.map((b, i) => h('li', { key: i }, b)))
                        : h('div', { className: 'sl-v3-strata-meta' }, t('ledger.drawer.emptyBullets')))
                ),
                h(
                  'div',
                  { className: 'sl-v3-fold-layer' },
                  h(
                    'div',
                    { className: 'sl-v3-sec-head' },
                    h('span', { className: 'sl-v3-strata-card-title' }, t('ledger.drawer.rawLabel')),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'sl-v3-mini-btn',
                        'data-slate-fold-toggle-raw': 'true',
                        onClick: toggleFoldRaw,
                      },
                      foldShowRaw ? t('ledger.drawer.collapseRaw') : t('ledger.drawer.expandRaw')
                    )
                  ),
                  foldShowRaw ? renderFoldRawBody() : null
                )
              ),
              h(
                'div',
                { key: 'fold-foot', className: 'sl-v3-fold-foot' },
                h('span', null, isTrio ? t('ledger.drawer.footTrio', { n: Math.max(Number(searchRes?.foldCount) || 0, folds.length, activeFold ? 1 : 0) }) : t('ledger.drawer.footSolo')),
                activeFold?.sessionId
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'sl-v3-mini-btn is-pri',
                        'data-slate-fold-jump': 'true',
                        onClick: () => {
                          onClose();
                          onJumpSession?.(activeFold.sessionId);
                        },
                      },
                      t('ledger.drawer.jumpSource')
                    )
                  : null
              ),
            ]
          : relayView && relayInfo?.incoming
            ? renderRelayView()
          : searchDetail
            ? renderSearchDetail()
          : searchOpen
            ? renderSearchList()
          : [
        renderRelayCard(),
        crossSync && crossSync.at !== dismissedSyncAt
          ? h(
              'div',
              { key: 'cross-sync', className: 'sl-v3-jump-strip sl-v3-sync-strip', 'data-slate-cross-sync': 'true', title: t('ledger.crossSync.title') },
              h(
                'div',
                { className: 'sl-v3-jump-left' },
                h('span', { className: 'sl-v3-jump-dot is-quiet', 'aria-hidden': 'true' }),
                h('span', null, t('ledger.crossSync.strip', { title: crossSync.fromTitle }))
              ),
              crossSync.fromSessionId
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-mini-btn',
                      'data-slate-cross-sync-jump': 'true',
                      onClick: () => {
                        setDismissedSyncAt(crossSync.at);
                        onClose();
                        onJumpSession?.(crossSync.fromSessionId);
                      },
                    },
                    t('ledger.drawer.jumpSource')
                  )
                : null
            )
          : null,
        showPendingBar
          ? h(
              'div',
              { key: 'pending', className: 'sl-v3-jump-strip', 'data-slate-session-jump': 'true' },
              h(
                'div',
                { className: 'sl-v3-jump-left' },
                h('span', { className: 'sl-v3-jump-dot', 'aria-hidden': 'true' }),
                h('span', null, pendingMsg)
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-mini-btn is-pri',
                  'data-slate-session-jump-btn': 'true',
                  onClick: () => {
                    setDismissedPendingId(pending.sessionId);
                    onJumpSession?.(pending.sessionId);
                  },
                },
                t('ledger.action.jumpToSession')
              )
            )
          : null,
        loadErrorKey
          ? h(
              'div',
              { key: 'err', className: 'sl-v3-jump-strip', 'data-slate-load-error': 'true' },
              h('span', null, t(loadErrorKey)),
              h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-mini-btn is-pri',
                  'data-slate-retry': 'true',
                  onClick: () => fetchState(activePid || undefined),
                },
                t('sidebar.detail.retry')
              )
            )
          : null,
        h(
          'div',
          { key: 'main-body', className: 'sl-v3-pop-body' },
          isAllEmpty
            ? h('div', { className: 'sl-v3-empty-guide', 'data-slate-empty-guide': 'true' }, t('ledger.emptyGuide'))
            : null,
          h(
            'section',
            { className: 'sl-v3-sec', 'data-slate-v3-sec': 'recap' },
            h(
              'div',
              { className: 'sl-v3-sec-head' },
              h('span', { className: 'sl-v3-sec-title' }, t('ledger.section.recap')),
              hasStrataFolds
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-sec-action',
                      'data-slate-recap-strata': 'true',
                      onClick: () => openFoldDetail(ledger?.progressRecap?.strataRef, ledger?.progressRecap?.archiveRef, latestFold),
                    },
                    t('ledger.action.viewFoldSummary')
                  )
                : null
            ),
            h(
              'div',
              { className: 'sl-v3-recap-box' },
              h('div', null, loading && !overlayState ? t('shell.loading') : recapNow),
              h('div', { className: 'sl-v3-recap-muted' }, recapNext)
            ),
            relayInfo?.canStart && sessionId && api?.startRelaySession
              ? h(
                  'div',
                  { className: 'sl-v3-relay-row', 'data-slate-relay-row': relayInfo.contextHigh ? 'high' : (relayInfo.strataOn ? 'trio' : 'solo') },
                  h(
                    'span',
                    { className: `sl-v3-relay-hint${relayInfo.contextHigh ? ' is-accent' : ''}` },
                    relayInfo.contextHigh
                      ? t('ledger.relay.hintHigh', { n: relayInfo.turns })
                      : (relayInfo.strataOn ? t('ledger.relay.hintTrio') : t('ledger.relay.hintSolo'))
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: `sl-v3-mini-btn${relayInfo.contextHigh ? ' is-pri' : ''}`,
                      'data-slate-relay-start': 'true',
                      disabled: busy,
                      onClick: handleStartRelay,
                    },
                    t('ledger.relay.start')
                  )
                )
              : null
          ),
          h(
            'section',
            { className: 'sl-v3-sec', 'data-slate-v3-sec': 'memory' },
            h('div', { className: 'sl-v3-sec-head' }, h('span', { className: 'sl-v3-sec-title' }, t('ledger.section.memory'))),
            memories.length === 0
              ? h('div', { className: 'sl-v3-empty-hint' }, t('ledger.memory.empty'))
              : memories.map((m) =>
                  h(
                    'div',
                    {
                      key: m.id,
                      className: `sl-v3-mem-row ${m.veto ? 'is-veto' : ''}`,
                      'data-slate-memory-row': m.id,
                    },
                    h('span', { className: 'sl-v3-mem-dot', title: m.veto ? t('ledger.memory.vetoTitle') : '' }),
                    h('span', { className: 'sl-v3-mem-text', title: m.text }, m.text),
                    isTrio && m.global
                      ? h('span', { className: 'sl-v3-mem-global-tag' }, t('ledger.memory.globalTag'))
                      : null,
                    m.activity
                      ? h(
                          'span',
                          {
                            className: 'sl-v3-auto-tag',
                            'data-slate-auto-tag': m.activity.kind,
                            title: m.activity.kind === 'replace_memory' && m.activity.oldText ? t('ledger.tag.replacedTitle', { old: m.activity.oldText }) : '',
                          },
                          m.activity.kind === 'replace_memory' ? t('ledger.tag.replaced') : t('ledger.tag.autoAdded')
                        )
                      : null,
                    h(
                      'span',
                      { className: 'sl-v3-mem-acts' },
                      m.activity
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-act',
                              'data-slate-activity-undo': m.activity.id,
                              onClick: (e) => {
                                e.stopPropagation();
                                handleUndoActivity(m.activity.id);
                              },
                            },
                            t('ledger.action.recall')
                          )
                        : null,
                      isTrio && (m.strataRef || m.archiveRef)
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-act',
                              'data-slate-mem-strata': m.id,
                              onClick: (e) => {
                                e.stopPropagation();
                                openFoldDetail(m.strataRef, m.archiveRef);
                              },
                            },
                            t('ledger.action.viewFoldSummary')
                          )
                        : null,
                      isTrio && !m.global
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-act',
                              'data-slate-mem-promote': m.id,
                              onClick: (e) => {
                                e.stopPropagation();
                                handlePromoteMemory(m);
                              },
                            },
                            t('ledger.action.promoteGlobal')
                          )
                        : null,
                      !m.readonlyFromRepoDocs
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-del',
                              'data-slate-mem-del': m.id,
                              title: t('ledger.action.delete'),
                              'aria-label': t('ledger.action.delete'),
                              onClick: (e) => {
                                e.stopPropagation();
                                handleDeleteMemory(m);
                              },
                            },
                            '×'
                          )
                        : null
                    )
                  )
                ),
            h(
              'form',
              { className: 'sl-v3-add-form', onSubmit: handleAddMemory },
              h('input', {
                type: 'text',
                className: 'sl-v3-add-input',
                'data-slate-memory-input': 'true',
                placeholder: t('ledger.memory.placeholder'),
                value: memInput,
                onCompositionStart: () => {
                  memComposingRef.current = true;
                },
                onCompositionEnd: (e) => {
                  memComposingRef.current = false;
                  memCompEndedAtRef.current = Date.now();
                  setMemInput(e.target.value);
                },
                onKeyDown: (e) => {
                  if (e.key === 'Enter' && ovIsImeEvent(e, memComposingRef, memCompEndedAtRef)) {
                    e.preventDefault();
                  }
                },
                onChange: (e) => setMemInput(e.target.value),
              })
            )
          ),
          h(
            'section',
            { className: 'sl-v3-sec', 'data-slate-v3-sec': 'todo' },
            h('div', { className: 'sl-v3-sec-head' }, h('span', { className: 'sl-v3-sec-title' }, t('ledger.section.todo'))),
            todos.length === 0 && !addingTodo
              ? h('div', { className: 'sl-v3-empty-hint' }, t('ledger.todo.empty'))
              : todos.map((td) =>
                  h(
                    'label',
                    {
                      key: td.id,
                      className: `sl-v3-todo-row ${td.done ? 'is-done' : ''}`,
                      'data-slate-todo-row': td.id,
                    },
                    h('input', {
                      type: 'checkbox',
                      checked: Boolean(td.done),
                      'data-slate-todo-checkbox': td.id,
                      onChange: () => handleToggleTodo(td),
                    }),
                    h('span', { className: 'sl-v3-todo-text' }, td.text),
                    td.activity
                      ? h(
                          'span',
                          { className: 'sl-v3-auto-tag', 'data-slate-auto-tag': td.activity.kind },
                          td.activity.kind === 'done_todo' ? t('ledger.tag.autoDone') : t('ledger.tag.autoAdded')
                        )
                      : null,
                    td.activity
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'sl-v3-row-act',
                            'data-slate-activity-undo': td.activity.id,
                            onClick: (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleUndoActivity(td.activity.id);
                            },
                          },
                          t('ledger.action.recall')
                        )
                      : null
                  )
                ),
            addingTodo
              ? h(
                  'form',
                  { className: 'sl-v3-add-form', onSubmit: handleAddTodo },
                  h('input', {
                    ref: todoInputRef,
                    type: 'text',
                    className: 'sl-v3-add-input',
                    'data-slate-todo-input': 'true',
                    placeholder: t('ledger.todo.placeholder'),
                    value: todoInput,
                    onCompositionStart: () => {
                      todoComposingRef.current = true;
                    },
                    onCompositionEnd: (e) => {
                      todoComposingRef.current = false;
                      todoCompEndedAtRef.current = Date.now();
                      setTodoInput(e.target.value);
                    },
                    onKeyDown: (e) => {
                      if (e.key === 'Enter' && ovIsImeEvent(e, todoComposingRef, todoCompEndedAtRef)) {
                        e.preventDefault();
                      }
                    },
                    onChange: (e) => setTodoInput(e.target.value),
                    onBlur: () => {
                      if (!todoComposingRef.current && !todoInput.trim()) setAddingTodo(false);
                    },
                  })
                )
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-todo-add-trigger',
                    'data-slate-todo-add': 'true',
                    onClick: () => {
                      setAddingTodo(true);
                      setTimeout(() => todoInputRef.current?.focus?.(), 0);
                    },
                  },
                  t('ledger.todo.addTrigger')
                )
          )
        ),
        undoBar
          ? h(
              'div',
              { key: 'undo', className: 'sl-v3-undo-strip', 'data-slate-undo-bar': 'true' },
              h('span', null, typeof undoBar.render === 'function' ? undoBar.render(t, Boolean(overlayState?.v3Ledger?.trioActive)) : ''),
              undoBar.type !== 'info'
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-undo-btn',
                      'data-slate-undo-btn': 'true',
                      onClick: handleUndo,
                    },
                    t(undoBar.btnKey || 'ledger.action.undo')
                  )
                : null
            )
          : null,
        h(
          'div',
          { key: 'foot', className: 'sl-v3-pop-foot', 'data-slate-pop-foot': isTrio ? 'trio' : 'solo' },
          h('span', { className: 'sl-v3-pop-foot-text' }, isTrio ? t('ledger.footer.trio') : t('ledger.footer.solo')),
          h(
            'span',
            { className: 'sl-v3-switch-inline', title: t('ledger.auto.switchTitle') },
            h('span', null, t('ledger.auto.switch')),
            h(
              'button',
              {
                type: 'button',
                role: 'switch',
                className: 'sl-v3-toggle-pill',
                'data-slate-auto-ledger-toggle': 'true',
                'aria-checked': ledger?.autoLedger?.enabled !== false ? 'true' : 'false',
                'aria-label': t('ledger.auto.switch'),
                disabled: busy || !ledger,
                onClick: handleToggleAutoLedger,
              },
              h('span', null)
            )
          )
        )
        ]
      )
    )
  );
}
