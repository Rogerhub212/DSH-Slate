/* Slate v3 Invisible Project Ledger, Recap Capsule, Strata Drawer & Export/MCP Modal (0.3.2).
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
  const summaryText = [recapNow || t('ledger.recap.emptyNow'), recapNext || ''].filter(Boolean).join(' ');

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

function SlateExportModal({
  open,
  projectId,
  projectName,
  ledger,
  api,
  onBriefToggled,
  onClose,
  locale,
  t,
}) {
  const cardRef = React.useRef(null);
  const closeBtnRef = React.useRef(null);
  const [tab, setTab] = React.useState('summary');
  const [mcpTool, setMcpTool] = React.useState('claude');
  const [mcpSetup, setMcpSetup] = React.useState(null);
  const [copiedFlag, setCopiedFlag] = React.useState('');
  const [briefBusy, setBriefBusy] = React.useState(false);

  useFocusTrap(open, cardRef, closeBtnRef, onClose);

  React.useEffect(() => {
    if (!open || !api?.getMcpSetup) return undefined;
    let cancelled = false;
    setCopiedFlag('');
    api.getMcpSetup({ projectId: projectId || undefined }).then((res) => {
      if (!cancelled) setMcpSetup(res || null);
    }).catch(() => {
      if (!cancelled) setMcpSetup(null);
    });
    return () => {
      cancelled = true;
    };
  }, [open, projectId, api]);

  if (!open) return null;

  const summaryText = ovBuildPlainSummaryText(t, { projectName, ledger });
  const cfgs = ovFormatMcpConfigs({
    command: mcpSetup?.command || 'node',
    scriptPath: mcpSetup?.scriptPath || 'dsh-slate-mcp',
    projectId: projectId || '',
  });
  const briefEnabled = ledger?.briefEnabled === true;

  const copyText = (kind, val) => {
    try {
      if (navigator?.clipboard?.writeText) navigator.clipboard.writeText(val).catch(() => {});
    } catch {}
    setCopiedFlag(kind);
    setTimeout(() => setCopiedFlag((prev) => (prev === kind ? '' : prev)), 1400);
  };

  const toggleBrief = async () => {
    if (!projectId || !api?.setBriefSync || briefBusy) return;
    setBriefBusy(true);
    try {
      const res = await api.setBriefSync({ projectId, enabled: !briefEnabled });
      onBriefToggled?.(res);
    } finally {
      setBriefBusy(false);
    }
  };

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-v3-modal-backdrop',
        'data-slate-export-modal': 'true',
        lang: locale,
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        },
      },
      h(
        'div',
        {
          ref: cardRef,
          className: 'sl-v3-modal-card',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'sl-v3-export-title',
          tabIndex: -1,
        },
        h(
          'div',
          { className: 'sl-v3-modal-head' },
          h('h3', { id: 'sl-v3-export-title', className: 'sl-v3-modal-title' }, t('ledger.export.title')),
          h('button', { ref: closeBtnRef, type: 'button', className: 'sl-v3-close-x', 'data-slate-export-close': 'true', 'aria-label': t('ledger.action.close'), onClick: onClose }, '×')
        ),
        h(
          'div',
          { className: 'sl-v3-modal-tabs-row' },
          h(
            'div',
            { className: 'sl-v3-seg', role: 'tablist' },
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                'aria-selected': tab === 'summary' ? 'true' : 'false',
                className: `sl-v3-seg-btn ${tab === 'summary' ? 'is-active' : ''}`,
                'data-slate-export-tab': 'summary',
                onClick: () => setTab('summary'),
              },
              t('ledger.export.tabSummary')
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                'aria-selected': tab === 'mcp' ? 'true' : 'false',
                className: `sl-v3-seg-btn ${tab === 'mcp' ? 'is-active' : ''}`,
                'data-slate-export-tab': 'mcp',
                onClick: () => setTab('mcp'),
              },
              t('ledger.export.tabMcp')
            )
          ),
          h('span', { style: { fontSize: '11.5px', color: 'var(--sl-text-3)' } }, projectName || '')
        ),
        h(
          'div',
          { className: 'sl-v3-modal-body' },
          tab === 'summary'
            ? [
                h(
                  'div',
                  { key: 'hdr', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                  h('span', { style: { fontSize: '12px', color: 'var(--sl-text-2)' } }, t('ledger.export.summaryDesc')),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-mini-btn is-pri',
                      'data-slate-copy-summary': 'true',
                      onClick: () => copyText('summary', summaryText),
                    },
                    copiedFlag === 'summary' ? t('ledger.export.copied') : t('ledger.export.copySummary')
                  )
                ),
                h('div', { key: 'txt', className: 'sl-v3-modal-plain', 'data-slate-export-summary-text': 'true' }, summaryText),
              ]
            : [
                h(
                  'div',
                  { key: 'mbar', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
                  h(
                    'div',
                    { className: 'sl-v3-seg' },
                    ['claude', 'codex', 'cursor'].map((toolKey) =>
                      h(
                        'button',
                        {
                          key: toolKey,
                          type: 'button',
                          className: `sl-v3-seg-btn ${mcpTool === toolKey ? 'is-active' : ''}`,
                          'data-slate-mcp-tool': toolKey,
                          onClick: () => setMcpTool(toolKey),
                        },
                        toolKey === 'claude' ? 'Claude Code' : (toolKey === 'codex' ? 'Codex' : 'Cursor')
                      )
                    )
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-mini-btn',
                      'data-slate-copy-mcp': 'true',
                      onClick: () => copyText('mcp', cfgs[mcpTool]),
                    },
                    copiedFlag === 'mcp' ? t('ledger.export.copied') : t('ledger.export.copyConfig')
                  )
                ),
                h('pre', { key: 'mpre', className: 'sl-v3-modal-pre', 'data-slate-mcp-pre': 'true' }, cfgs[mcpTool]),
                h(
                  'div',
                  { key: 'sw', className: 'sl-v3-switch-row' },
                  h('span', null, t('ledger.export.briefToggle')),
                  h(
                    'button',
                    {
                      type: 'button',
                      role: 'switch',
                      'aria-checked': briefEnabled ? 'true' : 'false',
                      'aria-label': t('ledger.export.briefToggle'),
                      disabled: briefBusy || !projectId,
                      className: 'sl-v3-toggle-pill',
                      'data-slate-brief-toggle': 'true',
                      onClick: toggleBrief,
                    },
                    h('span', null)
                  )
                ),
                h(
                  'div',
                  { key: 'shint', style: { fontSize: '12px', color: briefEnabled ? 'var(--sl-text-2)' : 'var(--sl-text-3)' } },
                  briefEnabled ? t('ledger.export.briefOn') : t('ledger.export.briefOff')
                ),
              ]
        ),
        h(
          'div',
          { className: 'sl-v3-modal-foot' },
          h('span', null, tab === 'summary' ? t('ledger.export.footSummary') : t('ledger.export.footMcp')),
          h('button', { type: 'button', className: 'sl-v3-mini-btn is-pri', onClick: onClose }, t('ledger.export.done'))
        )
      )
    )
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
  const [exportOpen, setExportOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [loadErrorKey, setLoadErrorKey] = React.useState('');
  const [boxStyle, setBoxStyle] = React.useState(null);

  const cardRef = React.useRef(null);
  const todoInputRef = React.useRef(null);
  const foldOpenRef = React.useRef(false);
  const exportOpenRef = React.useRef(false);
  const memComposingRef = React.useRef(false);
  const memCompEndedAtRef = React.useRef(0);
  const todoComposingRef = React.useRef(false);
  const todoCompEndedAtRef = React.useRef(0);
  const reqSeqRef = React.useRef(0);
  const projectEpochRef = React.useRef(0);
  const wasOpenRef = React.useRef(false);
  const snapshot = feedState?.snapshot || null;

  foldOpenRef.current = Boolean(foldViewRef);
  exportOpenRef.current = exportOpen;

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
      setExportOpen(false);
      setAddingTodo(false);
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
      if (exportOpenRef.current) return;
      if (foldOpenRef.current) {
        setFoldViewRef(null);
        return;
      }
      onClose();
    };
    const onPointerDown = (e) => {
      if (exportOpenRef.current) return;
      const target = e.target;
      if (target?.closest?.('.sl-v3-modal-backdrop')) return;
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

  const handleProjectChange = (nextPid) => {
    projectEpochRef.current += 1;
    setSelectedProjectId(nextPid);
    setFoldViewRef(null);
    setUndoBar(null);
    setAddingTodo(false);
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
          text: res?.mem0Superseded === true ? t('ledger.undo.deletedTrio') : t('ledger.undo.deletedSolo'),
          btnLabel: t('ledger.action.undo'),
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
            text: t('ledger.undo.promoted'),
            btnLabel: t('ledger.action.recall'),
            payload: { projectId: activePid, memoryId: res.memoryId || m.id },
          });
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
    setBusy(true);
    try {
      let res = null;
      if (undoBar.type === 'delete' && api?.restoreLedgerMemory) {
        res = await api.restoreLedgerMemory({ ...undoBar.payload, ...(sessionId ? { sessionId } : {}) });
      } else if (undoBar.type === 'promote' && api?.unpromoteLedgerMemory) {
        res = await api.unpromoteLedgerMemory({ ...undoBar.payload, ...(sessionId ? { sessionId } : {}) });
      }
      if (res?.overlayState) setOverlayState(res.overlayState);
      setUndoBar(null);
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

  const toggleFoldRaw = async () => {
    const next = !foldShowRaw;
    setFoldShowRaw(next);
    if (!next || foldRawResult || !activeFoldArchiveRef || !activePid || !api?.readStrataFoldDetail) return;
    setFoldRawLoading(true);
    try {
      const res = await api.readStrataFoldDetail({
        projectId: activePid,
        ...(activeFold?.foldId ? { foldId: activeFold.foldId } : {}),
        archiveRef: activeFoldArchiveRef,
        includeRaw: true,
      });
      setFoldRawResult(res?.rawArchive || { ok: false, status: 'unavailable' });
    } catch {
      setFoldRawResult({ ok: false, status: 'error' });
    } finally {
      setFoldRawLoading(false);
    }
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
            !foldViewRef
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-ghost-btn',
                    'data-slate-export-open': 'true',
                    onClick: () => setExportOpen(true),
                  },
                  t('ledger.action.exportConnect')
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
                  h('div', { className: 'sl-v3-fold-topic' }, activeFold?.topic || t('ledger.drawer.title'))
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
                h('span', null, isTrio ? t('ledger.drawer.footTrio') : t('ledger.drawer.footSolo')),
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
          : [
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
            )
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
                    h(
                      'span',
                      { className: 'sl-v3-mem-acts' },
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
                    h('span', null, td.text)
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
              h('span', null, undoBar.text),
              h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-undo-btn',
                  'data-slate-undo-btn': 'true',
                  onClick: handleUndo,
                },
                undoBar.btnLabel
              )
            )
          : null,
        isTrio
          ? h(
              'div',
              { key: 'foot', className: 'sl-v3-pop-foot', 'data-slate-pop-foot': 'true' },
              h('span', null, t('ledger.footer.trio'))
            )
          : null
        ]
      ),
      h(SlateExportModal, {
        open: exportOpen,
        projectId: activePid,
        projectName,
        ledger,
        api,
        onBriefToggled: (res) => {
          if (res?.overlayState) setOverlayState(res.overlayState);
        },
        onClose: () => setExportOpen(false),
        locale,
        t,
      })
    )
  );
}
