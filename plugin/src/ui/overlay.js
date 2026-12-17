/* Slate Status Bar Overlay UI (0.3.0 PR-M1-C).
 *
 * Client-only script fragment bundled by scripts/build.mjs inside the closure
 * after src/client.js and src/ui/overlay-model.js, sharing `React`, `h`, and
 * pure helpers (`ov*`, `OVERLAY_*`). All user/backend strings render strictly
 * through React text nodes (never raw HTML).
 */

function SlateHandoffToast({ toast, t, onClick }) {
  if (!toast) return null;
  const text = t('overlay.handoff.toast', { project: toast.projectName || t('overlay.defaultProject') });
  return h(
    'button',
    {
      type: 'button',
      className: 'sl-handoff-toast',
      'data-slate-handoff-toast': 'true',
      'data-handoff-id': toast.id || undefined,
      onClick,
    },
    h('span', { className: 'sl-handoff-toast-mark', 'aria-hidden': 'true' }, '✓'),
    h('span', { className: 'sl-handoff-toast-text' }, text)
  );
}

function SlateFullDocModal({ open, doc, activeSection, onSelectSection, onOpenArchive, onClose, t, locale }) {
  const modalRef = React.useRef(null);
  const closeBtnRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = closeBtnRef.current || modalRef.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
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
        setTimeout(() => prev.focus(), 0);
      }
    };
  }, [open]);

  if (!open) return null;
  const sec = OVERLAY_DOC_SECTIONS.includes(activeSection) ? activeSection : 'context';
  const items = Array.isArray(doc?.[sec]) ? doc[sec] : [];
  const meta = sec === 'context' && doc?.contextMeta ? doc.contextMeta : null;

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-ov-modal-backdrop',
        'data-slate-doc-modal': 'true',
        lang: locale,
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        },
      },
    h(
      'div',
      { ref: modalRef, className: 'sl-ov-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('overlay.modal.title'), tabIndex: -1 },
      h(
        'div',
        { className: 'sl-ov-modal-head' },
        h('h3', { className: 'sl-ov-modal-title' }, t('overlay.modal.title')),
        h('button', { ref: closeBtnRef, type: 'button', className: 'sl-ov-btn', 'data-slate-doc-modal-close': 'true', onClick: onClose }, t('overlay.action.close'))
      ),
      h(
        'div',
        { className: 'sl-ov-modal-tabs', role: 'tablist' },
        OVERLAY_DOC_SECTIONS.map((key) => {
          const list = Array.isArray(doc?.[key]) ? doc[key] : [];
          return h(
            'button',
            {
              key,
              type: 'button',
              role: 'tab',
              'aria-selected': sec === key ? 'true' : 'false',
              className: `sl-ov-btn${sec === key ? ' is-pri' : ''}`,
              'data-slate-modal-sec': key,
              onClick: () => onSelectSection(key),
            },
            t(`overlay.section.${key}`),
            h('span', { className: 'sl-ov-pill-cnt' }, String(list.length))
          );
        })
      ),
      h(
        'div',
        { className: 'sl-ov-modal-body' },
        meta && (meta.verifyCmd || Number.isInteger(meta.expectedPassCount) || (Array.isArray(meta.terms) && meta.terms.length > 0) || meta.notes)
          ? h(
              'div',
              { className: 'sl-ov-meta-box' },
              meta.verifyCmd ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.verifyCmd')), h('code', { className: 'sl-ov-code' }, meta.verifyCmd)) : null,
              Number.isInteger(meta.expectedPassCount)
                ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.expectedPass')), h('span', null, String(meta.expectedPassCount)))
                : null,
              Array.isArray(meta.terms) && meta.terms.length > 0
                ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.terms')), h('span', null, meta.terms.join(' · ')))
                : null,
              meta.notes ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.notes')), h('span', null, meta.notes)) : null
            )
          : null,
        items.length === 0
          ? h('div', { className: 'sl-ov-empty' }, t('overlay.modal.emptySection', { section: t(`overlay.section.${sec}`) }))
          : h(
              'div',
              { className: 'sl-ov-doc-list' },
              items.map((item, idx) => {
                const superseded = item?.status === 'superseded';
                return h(
                  'div',
                  { key: item?.id || `${sec}-${idx}`, className: `sl-ov-doc-item${superseded ? ' is-superseded' : ''}` },
                  h(
                    'div',
                    { className: 'sl-ov-doc-item-top' },
                    h('span', { className: 'sl-ov-doc-text' }, item?.text || ''),
                    h(
                      'span',
                      { className: `sl-ov-badge${superseded ? '' : ' is-ok'}` },
                      superseded ? t('overlay.doc.superseded') : (item?.source || 'user')
                    )
                  ),
                  item?.quote || item?.sourceRef
                    ? h(
                        'div',
                        { className: 'sl-ov-quote' },
                        item?.sourceRef ? h('strong', null, `${item.sourceRef}: `) : null,
                        item?.quote || ''
                      )
                    : null,
                  item?.archiveRef && onOpenArchive
                    ? h(
                        'div',
                        { className: 'sl-ov-acts' },
                        h('button', {
                          type: 'button',
                          className: 'sl-ov-link',
                          'data-slate-open-archive': item.archiveRef,
                          onClick: () => onOpenArchive(item.archiveRef),
                        }, t('overlay.action.openArchive'))
                      )
                    : null
                );
              })
            )
      )
    )
    )
  );
}

function SlateArchiveModal({ open, loading, archiveRef, result, onClose, t, locale }) {
  const modalRef = React.useRef(null);
  const closeBtnRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = closeBtnRef.current || modalRef.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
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
        setTimeout(() => prev.focus(), 0);
      }
    };
  }, [open]);

  if (!open) return null;
  const st = result?.status || '';
  const statusKey = st === 'rotated'
    ? 'overlay.archive.rotated'
    : st === 'missing'
      ? 'overlay.archive.missing'
      : st === 'unavailable'
        ? 'overlay.archive.unavailable'
        : st === 'invalid-ref'
          ? 'overlay.archive.invalidRef'
          : st === 'forbidden'
            ? 'overlay.archive.forbidden'
            : 'overlay.archive.error';

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-ov-modal-backdrop',
        'data-slate-archive-modal': 'true',
        lang: locale,
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        },
      },
      h(
        'div',
        { ref: modalRef, className: 'sl-ov-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('overlay.archive.title'), tabIndex: -1 },
        h(
          'div',
          { className: 'sl-ov-modal-head' },
          h('h3', { className: 'sl-ov-modal-title' }, t('overlay.archive.title')),
          h('button', { ref: closeBtnRef, type: 'button', className: 'sl-ov-btn', 'data-slate-archive-modal-close': 'true', onClick: onClose }, t('overlay.action.close'))
        ),
        h(
          'div',
          { className: 'sl-ov-modal-body' },
          archiveRef ? h('div', { className: 'sl-ov-row-sub' }, h('code', { className: 'sl-ov-code' }, archiveRef)) : null,
          loading
            ? h('div', { className: 'sl-ov-empty' }, t('overlay.archive.loading'))
            : result?.ok
              ? [
                  result.label ? h('div', { key: 'lbl', className: 'sl-ov-row-title' }, result.label) : null,
                  result.partial ? h('span', { key: 'part', className: 'sl-ov-badge is-warn' }, t('overlay.archive.partial')) : null,
                  h('pre', { key: 'pre', className: 'sl-ov-archive-pre', 'data-slate-archive-content': 'true' }, result.content || ''),
                ]
              : h('div', { className: 'sl-ov-empty', 'data-slate-archive-status': st || 'error' }, t(statusKey))
        )
      )
    )
  );
}

function SlateInitWizardModal({
  open,
  loading,
  writing,
  errorText,
  preview,
  progressStrategy,
  agentsPolicy,
  onChangeProgressStrategy,
  onChangeAgentsPolicy,
  existingDocsPolicy,
  onChangeExistingDocsPolicy,
  onRefresh,
  onConfirm,
  onClose,
  t,
  locale,
}) {
  const modalRef = React.useRef(null);
  const closeBtnRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = closeBtnRef.current || modalRef.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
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
        setTimeout(() => prev.focus(), 0);
      }
    };
  }, [open]);

  if (!open) return null;

  const scan = preview?.scan || {};
  const conflicts = preview?.conflicts || {};
  const estimate = preview?.estimate || {};
  const sections = Array.isArray(preview?.sections) ? preview.sections : [];
  const openQuestions = Array.isArray(estimate.openQuestions) ? estimate.openQuestions : [];

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-ov-modal-backdrop',
        'data-slate-init-modal': 'true',
        lang: locale,
        onClick: (e) => {
          if (e.target === e.currentTarget && !writing) onClose();
        },
      },
    h(
      'div',
      { ref: modalRef, className: 'sl-ov-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('overlay.initModal.title'), tabIndex: -1 },
      h(
        'div',
        { className: 'sl-ov-modal-head' },
        h('h3', { className: 'sl-ov-modal-title' }, t('overlay.initModal.title')),
        h('button', { ref: closeBtnRef, type: 'button', className: 'sl-ov-btn', disabled: writing, 'data-slate-init-modal-close': 'true', onClick: onClose }, t('overlay.action.close'))
      ),
      h(
        'div',
        { className: 'sl-ov-modal-body' },
        errorText
          ? h('div', { className: 'sl-ov-banner is-error' }, errorText)
          : null,
        loading && !preview
          ? h('div', { className: 'sl-ov-empty' }, t('shell.loading'))
          : h(
              'div',
              { className: 'sl-ov-init-steps' },
              h(
                'div',
                { className: 'sl-ov-meta-box' },
                h('strong', null, t('overlay.initModal.stepScan')),
                h(
                  'div',
                  { className: 'sl-ov-meta-row' },
                  h('span', null, t('overlay.initModal.detectedCmd')),
                  h('code', { className: 'sl-ov-code' }, scan.detectedVerifyCmd || t('overlay.initModal.noneFound'))
                ),
                Array.isArray(scan.detectedFiles) && scan.detectedFiles.length > 0
                  ? h(
                      'div',
                      { className: 'sl-ov-path-list' },
                      scan.detectedFiles.map((rel) => h('span', { key: rel, className: 'sl-ov-badge' }, rel))
                    )
                  : null
              ),
              h(
                'div',
                { className: 'sl-ov-meta-box' },
                h('strong', null, t('overlay.initModal.stepConflicts')),
                h('div', { className: 'sl-ov-row-sub' }, t('overlay.initModal.agentsNote')),
                h(
                  'label',
                  { className: 'sl-ov-init-opt' },
                  h('input', {
                    type: 'radio',
                    name: 'slate-init-agents',
                    checked: agentsPolicy !== 'append-pointer',
                    disabled: writing || loading,
                    onChange: () => onChangeAgentsPolicy('untouched'),
                  }),
                  h('span', null, t('overlay.initModal.agentsUntouched'))
                ),
                h(
                  'label',
                  { className: 'sl-ov-init-opt' },
                  h('input', {
                    type: 'radio',
                    name: 'slate-init-agents',
                    checked: agentsPolicy === 'append-pointer',
                    disabled: writing || loading,
                    onChange: () => onChangeAgentsPolicy('append-pointer'),
                  }),
                  h('span', null, t('overlay.initModal.agentsAppend'))
                ),
                conflicts.hasRootProgressMd
                  ? h(
                      React.Fragment,
                      null,
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-progress',
                          checked: progressStrategy !== 'migrate-to-docs',
                          disabled: writing || loading,
                          onChange: () => onChangeProgressStrategy('keep-root'),
                        }),
                        h('span', null, t('overlay.initModal.progressKeep'))
                      ),
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-progress',
                          checked: progressStrategy === 'migrate-to-docs',
                          disabled: writing || loading,
                          onChange: () => onChangeProgressStrategy('migrate-to-docs'),
                        }),
                        h('span', null, t('overlay.initModal.progressMigrate'))
                      )
                    )
                  : null,
                Array.isArray(conflicts.existingNonEmptyFiles) && conflicts.existingNonEmptyFiles.length > 0
                  ? h(
                      React.Fragment,
                      null,
                      h(
                        'div',
                        { className: 'sl-ov-row-sub', style: { marginTop: '4px' } },
                        t('overlay.initModal.existingFound'),
                        ' ',
                        conflicts.existingNonEmptyFiles.join(', ')
                      ),
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-existing',
                          checked: existingDocsPolicy !== 'overwrite',
                          disabled: writing || loading,
                          onChange: () => onChangeExistingDocsPolicy('merge'),
                        }),
                        h('span', null, t('overlay.initModal.existingMerge'))
                      ),
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-existing',
                          checked: existingDocsPolicy === 'overwrite',
                          disabled: writing || loading,
                          onChange: () => onChangeExistingDocsPolicy('overwrite'),
                        }),
                        h('span', null, t('overlay.initModal.existingOverwrite'))
                      )
                    )
                  : null
              ),
              h(
                'div',
                { className: 'sl-ov-meta-box' },
                h('strong', null, t('overlay.initModal.stepEstimate')),
                h('div', null, t('overlay.initModal.estimatedChars', {
                  files: estimate.fileCount ?? 5,
                  chars: estimate.estimatedChars ?? 0,
                  tokens: estimate.estimatedTokens ?? Math.max(1, Math.ceil((estimate.estimatedChars ?? 0) / 4)),
                })),
                h('div', { className: 'sl-ov-row-sub' }, t('overlay.initModal.migratedItems', { n: estimate.migratedItems ?? 0 })),
                openQuestions.length > 0
                  ? h(
                      'div',
                      { className: 'sl-ov-row-sub' },
                      h('strong', null, t('overlay.docs.openQuestionsLabel'), ' '),
                      openQuestions.join(' · ')
                    )
                  : null
              ),
              h(
                'div',
                { className: 'sl-ov-init-section-list' },
                h('strong', { style: { fontSize: '12px' } }, t('overlay.initModal.stepPreview')),
                sections.map((sec) =>
                  h(
                    'div',
                    { key: sec.key, className: 'sl-ov-doc-item', 'data-slate-init-sec': sec.key },
                    h(
                      'div',
                      { className: 'sl-ov-doc-item-top' },
                      h('code', { className: 'sl-ov-code' }, sec.relPath),
                      h('span', { className: 'sl-ov-badge' }, String(sec.count ?? 0))
                    ),
                    h('pre', { className: 'sl-ov-init-pre' }, sec.preview || '')
                  )
                )
              )
            )
      ),
      h(
        'div',
        { className: 'sl-ov-modal-foot' },
        h('button', { type: 'button', className: 'sl-ov-btn', disabled: loading || writing, onClick: onRefresh }, t('overlay.initModal.refreshPreview')),
        h(
          'button',
          {
            type: 'button',
            className: 'sl-ov-btn is-pri',
            disabled: loading || writing || !preview?.initToken,
            'data-slate-init-confirm': 'true',
            onClick: onConfirm,
          },
          writing ? t('overlay.initModal.writing') : t('overlay.initModal.confirmWrite')
        )
      )
    )
    )
  );
}

function SlateOverlayDiffBox({ item, t }) {
  const delLines = Array.isArray(item?.delLines) ? item.delLines : [];
  const addLines = Array.isArray(item?.addLines) ? item.addLines : [];
  const quote = item?.quote || '';
  const sourceRef = item?.sourceRef || '';
  return h(
    'div',
    { className: 'sl-ov-detail-box' },
    delLines.map((line, i) => h('div', { key: `d-${i}`, className: 'sl-ov-diff-line is-del' }, `- ${line}`)),
    addLines.map((line, i) => h('div', { key: `a-${i}`, className: 'sl-ov-diff-line is-add' }, `+ ${line}`)),
    quote || sourceRef
      ? h(
          'div',
          { className: 'sl-ov-quote' },
          h('strong', null, sourceRef ? `${t('overlay.sourceLabel')} (${sourceRef}): ` : `${t('overlay.sourceLabel')}: `),
          quote || sourceRef
        )
      : null
  );
}

function SlateStatusOverlay({
  open,
  initialTab = 'overview',
  initialProjectId = null,
  highlightHandoffId = null,
  onClose,
  onOpenSettings,
  sessionId = null,
  feedState,
  api,
  locale,
  t,
  anchorRef,
}) {
  const [tab, setTab] = React.useState(() => ovNormalizeTab(initialTab));
  const [selectedProjectId, setSelectedProjectId] = React.useState(null);
  const [overlayState, setOverlayState] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState('');
  const [busyKey, setBusyKey] = React.useState('');
  const [bannerMsg, setBannerMsg] = React.useState(null);
  const [expandedDiffIds, setExpandedDiffIds] = React.useState(() => ({}));
  const [expandedInjIds, setExpandedInjIds] = React.useState(() => ({}));
  const [undoConflicts, setUndoConflicts] = React.useState(() => ({}));
  const [approveNotices, setApproveNotices] = React.useState(() => ({}));
  const [ruleInput, setRuleInput] = React.useState('');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [modalSec, setModalSec] = React.useState('context');
  const [archiveModalOpen, setArchiveModalOpen] = React.useState(false);
  const [archiveLoading, setArchiveLoading] = React.useState(false);
  const [archiveRefActive, setArchiveRefActive] = React.useState('');
  const [archiveResult, setArchiveResult] = React.useState(null);
  const [initModalOpen, setInitModalOpen] = React.useState(false);
  const [initLoading, setInitLoading] = React.useState(false);
  const [initWriting, setInitWriting] = React.useState(false);
  const [initPreview, setInitPreview] = React.useState(null);
  const [initError, setInitError] = React.useState('');
  const [initProgressStrategy, setInitProgressStrategy] = React.useState('keep-root');
  const [initAgentsPolicy, setInitAgentsPolicy] = React.useState('untouched');
  const [initExistingDocsPolicy, setInitExistingDocsPolicy] = React.useState('merge');
  const [boxStyle, setBoxStyle] = React.useState(null);

  const cardRef = React.useRef(null);
  const modalOpenRef = React.useRef(false);
  const archiveModalOpenRef = React.useRef(false);
  const initModalOpenRef = React.useRef(false);
  const initWritingRef = React.useRef(false);
  const reqSeqRef = React.useRef(0);
  const initReqSeqRef = React.useRef(0);
  const archiveReqSeqRef = React.useRef(0);
  const projectEpochRef = React.useRef(0);
  const wasOpenRef = React.useRef(false);
  const lastAppliedInitialRef = React.useRef(null);
  const snapshot = feedState?.snapshot || null;

  modalOpenRef.current = modalOpen;
  archiveModalOpenRef.current = archiveModalOpen;
  initModalOpenRef.current = initModalOpen;
  initWritingRef.current = initWriting;

  const resetProjectEphemeralState = React.useCallback((nextPid) => {
    projectEpochRef.current += 1;
    setRuleInput('');
    setBannerMsg(null);
    setExpandedDiffIds({});
    setExpandedInjIds({});
    setUndoConflicts({});
    setApproveNotices({});
    setArchiveModalOpen(false);
    setArchiveLoading(false);
    setArchiveRefActive('');
    setArchiveResult(null);
    setInitModalOpen(false);
    setInitPreview(null);
    setInitError('');
    setInitLoading(false);
    setInitWriting(false);
    setInitProgressStrategy('keep-root');
    setInitAgentsPolicy('untouched');
    setInitExistingDocsPolicy('merge');
    setLoadError('');
    setBusyKey('');
    setSelectedProjectId(nextPid || null);
  }, []);

  const fetchState = React.useCallback(async (explicitPid) => {
    if (!api?.getOverlayState) return;
    const seq = ++reqSeqRef.current;
    const epoch = projectEpochRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const targetPid = explicitPid !== undefined ? explicitPid : selectedProjectId;
      const res = await api.getOverlayState(targetPid ? { projectId: targetPid } : {});
      if (seq !== reqSeqRef.current || epoch !== projectEpochRef.current) return;
      if (targetPid && res?.projectId && res.projectId !== targetPid) return;
      setOverlayState(res || null);
      if (res?.projectId && !selectedProjectId) setSelectedProjectId(res.projectId);
    } catch (err) {
      if (seq !== reqSeqRef.current || epoch !== projectEpochRef.current) return;
      setOverlayState(null);
      setLoadError(t(ovSafeErrorKey(err, 'overlay.loadFailed')));
    } finally {
      if (seq === reqSeqRef.current && epoch === projectEpochRef.current) setLoading(false);
    }
  }, [api, selectedProjectId, t]);

  React.useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastAppliedInitialRef.current = null;
      setModalOpen(false);
      setArchiveModalOpen(false);
      setInitModalOpen(false);
      return;
    }
    const opening = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (opening) {
      setTab(ovNormalizeTab(initialTab));
    }
    if (initialProjectId && (opening || initialProjectId !== lastAppliedInitialRef.current)) {
      lastAppliedInitialRef.current = initialProjectId;
      if (initialProjectId !== selectedProjectId) {
        resetProjectEphemeralState(initialProjectId);
        return;
      }
    }
    const defaultPid = ovResolveProjectId({
      requestedProjectId: selectedProjectId,
      currentSessionId: sessionId,
      snapshot,
      overlayState,
    });
    void fetchState(defaultPid);
  }, [open, initialTab, initialProjectId, selectedProjectId, snapshot?.revision]);

  const updatePosition = React.useCallback(() => {
    if (!open || typeof window === 'undefined') {
      setBoxStyle(null);
      return;
    }
    const anchor = anchorRef?.current;
    const rect = anchor?.getBoundingClientRect?.();
    if (!rect || rect.width === 0 || rect.height === 0) {
      setBoxStyle(null);
      return;
    }
    const width = Math.min(440, Math.max(280, window.innerWidth - 24));
    const targetLeft = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const offsetLeft = Math.round(targetLeft - rect.left);
    const maxHeight = Math.max(240, Math.min(560, rect.top - 20));
    setBoxStyle({
      position: 'absolute',
      left: `${offsetLeft}px`,
      bottom: 'calc(100% + 8px)',
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
      right: 'auto',
      top: 'auto',
    });
  }, [open, anchorRef]);

  React.useEffect(() => {
    if (!open) return undefined;
    updatePosition();
    if (typeof window === 'undefined') return undefined;
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (archiveModalOpenRef.current) {
        setArchiveModalOpen(false);
        return;
      }
      if (initModalOpenRef.current) {
        if (!initWritingRef.current) setInitModalOpen(false);
        return;
      }
      if (modalOpenRef.current) {
        setModalOpen(false);
        return;
      }
      onClose();
    };
    const onPointerDown = (e) => {
      if (modalOpenRef.current || initModalOpenRef.current || archiveModalOpenRef.current) return;
      const target = e.target;
      if (target?.closest?.('.sl-ov-modal-backdrop')) return;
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
  const loadedPid = overlayState?.projectId || null;
  const projectReady = Boolean(activePid && loadedPid && loadedPid === activePid && !loadError);
  const actionDisabled = Boolean(busyKey) || !projectReady;
  const scopedOverlay = projectReady ? overlayState : null;
  const projectName = ovProjectDisplayName({
    projectId: activePid,
    snapshot,
    overlayState,
    fallbackName: t('overlay.defaultProject'),
  });
  const autonomy = ovNormalizeAutonomy(scopedOverlay?.autonomy);
  const pendingEdits = ovPendingEdits(scopedOverlay);
  const sortedEdits = ovSortedEdits(scopedOverlay);
  const conflicts = Array.isArray(scopedOverlay?.conflicts) ? scopedOverlay.conflicts : [];
  const externalEdits = Array.isArray(scopedOverlay?.externalEdits) ? scopedOverlay.externalEdits : [];
  const openQuestions = Array.isArray(scopedOverlay?.openQuestions) ? scopedOverlay.openQuestions : [];
  const handoffs = Array.isArray(scopedOverlay?.handoffs) ? scopedOverlay.handoffs : [];
  const unsyncedBackfills = ovUnsyncedBackfills(scopedOverlay);
  const latestHandoff = ovLatestHandoff(scopedOverlay);
  const rules = Array.isArray(scopedOverlay?.rules) ? scopedOverlay.rules : [];
  const mutedRules = Array.isArray(scopedOverlay?.mutedRules) ? scopedOverlay.mutedRules : [];
  const recurringRules = Array.isArray(scopedOverlay?.recurringRules) ? scopedOverlay.recurringRules : [];
  const promotedMem0Rules = scopedOverlay?.promotedMem0Rules && typeof scopedOverlay.promotedMem0Rules === 'object'
    ? scopedOverlay.promotedMem0Rules
    : {};
  const trioStats = scopedOverlay?.trioStats && typeof scopedOverlay.trioStats === 'object'
    ? scopedOverlay.trioStats
    : { archiveLinksCount: 0, supersededSyncedCount: 0, promotedRulesCount: 0 };
  const trioContracts = scopedOverlay?.trioContracts && typeof scopedOverlay.trioContracts === 'object'
    ? scopedOverlay.trioContracts
    : null;
  const injections = ovSortedInjections(scopedOverlay);
  const attentionCount = ovAttentionCount(scopedOverlay);
  const docCounts = ovDocCounts(scopedOverlay);
  const activeRulesCnt = ovActiveRulesCount(scopedOverlay);
  const projectsList = Array.isArray(overlayState?.projects) ? overlayState.projects : [];

  const notify = (kind, text) => setBannerMsg(text ? { kind, text } : null);

  const runAction = async (key, fn, okMsg, opts = {}) => {
    if (!activePid || !projectReady) return null;
    const targetPid = activePid;
    const actionEpoch = projectEpochRef.current;
    setBusyKey(key);
    setBannerMsg(null);
    try {
      const res = await fn(targetPid);
      if (projectEpochRef.current !== actionEpoch) return null;
      if (res && res.ok === false) {
        const failSpec = ovActionFailureSpec(res);
        if (!opts.customFailureNotice) {
          notify('warn', t(failSpec.key, failSpec.params));
        }
        if (failSpec.refresh) {
          await fetchState(targetPid);
        }
        return res;
      }
      if (okMsg) notify('ok', okMsg);
      await fetchState(targetPid);
      return res;
    } catch (err) {
      if (projectEpochRef.current !== actionEpoch) return null;
      notify('error', t(ovSafeErrorKey(err, 'overlay.actionFailed')));
      return null;
    } finally {
      if (projectEpochRef.current === actionEpoch) setBusyKey('');
    }
  };

  const handleApprove = async (editId) => {
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      `approve:${editId}`,
      (pid) => api.approvePendingEdit({ projectId: pid, editId }),
      t('overlay.notice.approved'),
      { customFailureNotice: true }
    );
    if (projectEpochRef.current !== actionEpoch) return;
    if (res && res.ok === false) {
      setApproveNotices((prev) => ({ ...prev, [editId]: res }));
      const failSpec = ovActionFailureSpec(res);
      notify('warn', t(failSpec.key, failSpec.params));
    }
  };

  const handleReject = async (editId) => {
    await runAction(
      `reject:${editId}`,
      (pid) => api.rejectPendingEdit({ projectId: pid, editId }),
      t('overlay.notice.rejected')
    );
  };

  const handleUndo = async (editId) => {
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      `undo:${editId}`,
      (pid) => api.undoDocEdit({ projectId: pid, editId }),
      t('overlay.notice.undone'),
      { customFailureNotice: true }
    );
    if (projectEpochRef.current !== actionEpoch) return;
    if (res && res.ok === false) {
      if (res.reason === 'conflict') {
        setUndoConflicts((prev) => ({ ...prev, [editId]: res }));
        notify('warn', t('overlay.docs.undoConflictBanner'));
      } else {
        const failSpec = ovActionFailureSpec(res);
        notify('warn', t(failSpec.key, failSpec.params));
      }
    }
  };

  const handleSyncBackfill = async (handoffId) => {
    await runAction(
      `sync:${handoffId}`,
      (pid) => api.syncBackfill({ projectId: pid, handoffId }),
      t('overlay.notice.synced')
    );
  };

  const handleResolveConflict = async (conflictId, action) => {
    await runAction(
      `conflict:${conflictId}:${action}`,
      (pid) => api.resolveFileConflict({ projectId: pid, conflictId, action }),
      action === 'ignore' ? t('overlay.notice.conflictIgnored') : t('overlay.notice.conflictResolved')
    );
  };

  const handleAutonomyChange = async (nextLevel) => {
    if (nextLevel === autonomy) return;
    await runAction(
      `autonomy:${nextLevel}`,
      (pid) => api.setAutonomy({ projectId: pid, autonomy: nextLevel }),
      t('overlay.notice.autonomySaved', { level: t(`overlay.autonomy.${nextLevel}`) })
    );
  };

  const handleAckExternalEdits = async () => {
    const items = externalEdits.map((ext) => ({
      relPath: ext.relPath,
      expectedHash: ext.currentHash ?? null,
    }));
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      'ack-external-edits',
      (pid) => api.acknowledgeExternalEdits({ projectId: pid, items }),
      t('overlay.notice.externalEditsAcked'),
      { customFailureNotice: true }
    );
    if (projectEpochRef.current !== actionEpoch || !res) return;
    if (res.ok === false) {
      const failSpec = ovActionFailureSpec(res);
      notify('warn', t(failSpec.key, failSpec.params));
    } else if (Array.isArray(res.mismatchedRelPaths) && res.mismatchedRelPaths.length > 0) {
      notify('warn', t('overlay.notice.extPartialMismatch'));
    }
  };

  const loadInitPreview = async ({
    progressStrategy = initProgressStrategy,
    agentsPolicy = initAgentsPolicy,
    existingDocsPolicy = initExistingDocsPolicy,
  } = {}) => {
    if (!activePid || !projectReady || !api?.previewRepoDocsInit) return;
    const targetPid = activePid;
    const seq = ++initReqSeqRef.current;
    const epoch = projectEpochRef.current;
    // Invalidate any stale confirmation token immediately on option change or refresh.
    setInitPreview(null);
    setInitLoading(true);
    setInitError('');
    try {
      const res = await api.previewRepoDocsInit({
        projectId: targetPid,
        progressStrategy,
        agentsPolicy,
        existingDocsPolicy,
        locale,
      });
      if (seq !== initReqSeqRef.current || epoch !== projectEpochRef.current) return;
      if (res && res.ok === false) {
        const failSpec = ovActionFailureSpec(res);
        setInitPreview(null);
        setInitError(t(failSpec.key, failSpec.params));
        return;
      }
      setInitPreview(res || null);
    } catch (err) {
      if (seq !== initReqSeqRef.current || epoch !== projectEpochRef.current) return;
      setInitPreview(null);
      setInitError(t(ovSafeErrorKey(err, 'overlay.actionFailed')));
    } finally {
      if (seq === initReqSeqRef.current && epoch === projectEpochRef.current) {
        setInitLoading(false);
      }
    }
  };

  const openInitWizard = () => {
    if (!activePid || !projectReady) return;
    setInitProgressStrategy('keep-root');
    setInitAgentsPolicy('untouched');
    setInitExistingDocsPolicy('merge');
    setInitPreview(null);
    setInitError('');
    setInitModalOpen(true);
    void loadInitPreview({ progressStrategy: 'keep-root', agentsPolicy: 'untouched', existingDocsPolicy: 'merge' });
  };

  const handleChangeProgressStrategy = (nextStrategy) => {
    setInitProgressStrategy(nextStrategy);
    void loadInitPreview({ progressStrategy: nextStrategy, agentsPolicy: initAgentsPolicy, existingDocsPolicy: initExistingDocsPolicy });
  };

  const handleChangeAgentsPolicy = (nextPolicy) => {
    setInitAgentsPolicy(nextPolicy);
    void loadInitPreview({ progressStrategy: initProgressStrategy, agentsPolicy: nextPolicy, existingDocsPolicy: initExistingDocsPolicy });
  };

  const handleChangeExistingDocsPolicy = (nextExistingPolicy) => {
    setInitExistingDocsPolicy(nextExistingPolicy);
    void loadInitPreview({ progressStrategy: initProgressStrategy, agentsPolicy: initAgentsPolicy, existingDocsPolicy: nextExistingPolicy });
  };

  const handleConfirmInitWrite = async () => {
    if (!activePid || !projectReady || !initPreview?.initToken || !api?.commitRepoDocsInit) return;
    const targetPid = activePid;
    const epoch = projectEpochRef.current;
    setInitWriting(true);
    setInitError('');
    try {
      const effectiveProgressStrategy = initPreview.conflicts?.progressStrategy || initProgressStrategy;
      const effectiveAgentsPolicy = initPreview.conflicts?.agentsPolicy || initAgentsPolicy;
      const effectiveExistingDocsPolicy = initPreview.conflicts?.existingDocsPolicy || initExistingDocsPolicy;
      const res = await api.commitRepoDocsInit({
        projectId: targetPid,
        initToken: initPreview.initToken,
        draftDigest: initPreview.draftDigest,
        progressStrategy: effectiveProgressStrategy,
        agentsPolicy: effectiveAgentsPolicy,
        existingDocsPolicy: effectiveExistingDocsPolicy,
        locale,
      });
      if (projectEpochRef.current !== epoch) return;
      if (res && res.ok === false) {
        const failSpec = ovActionFailureSpec(res);
        setInitError(t(failSpec.key, failSpec.params));
        return;
      }
      setInitModalOpen(false);
      setInitPreview(null);
      notify('ok', t('overlay.notice.initApplied', { n: res?.writtenFiles?.length || 0 }));
      await fetchState(targetPid);
    } catch (err) {
      if (projectEpochRef.current !== epoch) return;
      setInitError(t(ovSafeErrorKey(err, 'overlay.actionFailed')));
    } finally {
      if (projectEpochRef.current === epoch) setInitWriting(false);
    }
  };

  const handleToggleRule = async (rule) => {
    await runAction(
      `rule:${rule.id}`,
      (pid) => api.toggleRule({ projectId: pid, ruleId: rule.id, active: rule.active === false }),
      rule.active === false ? t('overlay.notice.ruleEnabled') : t('overlay.notice.ruleDisabled')
    );
  };

  const handleDeleteRule = async (rule) => {
    if (!api?.deleteRule) return;
    await runAction(
      `delete-rule:${rule.id}`,
      (pid) => api.deleteRule({ projectId: pid, ruleId: rule.id }),
      t('overlay.notice.ruleDeleted')
    );
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    const text = ruleInput.trim();
    if (!text || !activePid || !projectReady) return;
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      'add-rule',
      (pid) => api.addManualRule({ projectId: pid, text }),
      t('overlay.notice.ruleAdded')
    );
    if (projectEpochRef.current === actionEpoch && res && res.ok !== false) setRuleInput('');
  };

  const handleMuteInj = async (inj) => {
    await runAction(
      `mute:${inj.id}`,
      (pid) => api.muteInjection({ projectId: pid, injectionId: inj.id, muted: !inj.muted }),
      inj.muted ? t('overlay.notice.injUnmuted') : t('overlay.notice.injMuted')
    );
  };

  const handlePromoteInj = async (inj) => {
    const bodyText = typeof inj?.body === 'string' && inj.body.trim() ? inj.body.trim() : '';
    const fallbackText = inj?.kind === 'handoff' ? '' : (typeof inj?.summary === 'string' ? inj.summary.trim() : '');
    const explicitText = bodyText || fallbackText;
    await runAction(
      `promote:${inj.id}`,
      (pid) => api.promoteInjectionToRule({
        projectId: pid,
        injectionId: inj.id,
        ...(explicitText ? { text: explicitText } : {}),
      }),
      t('overlay.notice.injPromoted')
    );
  };

  const handleReinject = async (inj) => {
    if (!projectReady) return;
    const targetSid = ovReinjectTargetSessionId({
      projectId: activePid,
      currentSessionId: sessionId,
      snapshot,
    });
    if (!targetSid) {
      notify('warn', t('overlay.notice.noOpenSession'));
      return;
    }
    await runAction(
      `reinject:${inj.id}`,
      (pid) => api.reinjectReminder({ projectId: pid, sessionId: targetSid, injectionId: inj.id }),
      t('overlay.notice.reinjected')
    );
  };

  const toggleDiff = (id) => setExpandedDiffIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleInj = (id) => setExpandedInjIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const openModal = (sec = 'context') => {
    setModalSec(sec);
    setModalOpen(true);
  };

  const handleOpenArchive = async (archiveRef) => {
    if (!archiveRef || !activePid || !api?.inspectStrataArchive) return;
    const seq = ++archiveReqSeqRef.current;
    const epoch = projectEpochRef.current;
    setArchiveRefActive(archiveRef);
    setArchiveResult(null);
    setArchiveLoading(true);
    setArchiveModalOpen(true);
    try {
      const res = await api.inspectStrataArchive({
        projectId: activePid,
        archiveRef,
      });
      if (seq !== archiveReqSeqRef.current || epoch !== projectEpochRef.current) return;
      setArchiveResult(res || { ok: false, status: 'error' });
    } catch {
      if (seq !== archiveReqSeqRef.current || epoch !== projectEpochRef.current) return;
      setArchiveResult({ ok: false, status: 'error' });
    } finally {
      if (seq === archiveReqSeqRef.current && epoch === projectEpochRef.current) setArchiveLoading(false);
    }
  };

  const handlePromoteRuleMem0 = async (ruleId, ruleText) => {
    if (!ruleId || !activePid || !api?.promoteRuleToMem0) return;
    const targetProjectId = activePid;
    const expectedTextDigest = ovTextDigest(ruleText);
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      `mem0:${ruleId}`,
      () => api.promoteRuleToMem0({ projectId: targetProjectId, ruleId, expectedTextDigest, confirmedByUser: true }),
      null,
      { customFailureNotice: false }
    );
    if (projectEpochRef.current !== actionEpoch || !res || res.ok !== true) return;
    const ev = res.event === 'DEDUP'
      ? 'overlay.notice.mem0PromotedDedup'
      : res.event === 'QUEUED'
        ? 'overlay.notice.mem0PromotedQueued'
        : 'overlay.notice.mem0PromotedAdd';
    notify('ok', t(ev));
  };

  const handleUnmutePolicy = async (m) => {
    if (!m?.key || !api?.setMutePolicy) return;
    await runAction(
      `unmute-pol:${m.key}`,
      (pid) => api.setMutePolicy({ projectId: pid, key: m.key, muted: false }),
      t('overlay.notice.mutePolicyRemoved')
    );
  };

  const renderOverviewTab = () => {
    const blocks = [];

    if (attentionCount > 0) {
      blocks.push(
        h(
          'div',
          { key: 'attn', className: 'sl-ov-mod-card', 'data-slate-ov-attention': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-warn' }), t('overlay.overview.attentionTitle')),
            h('span', { className: 'sl-ov-mod-stat' }, t('overlay.overview.attentionCount', { n: attentionCount }))
          ),
          pendingEdits.map((ed) => {
            const exp = Boolean(expandedDiffIds[`ov-${ed.id}`]);
            const notice = approveNotices[ed.id];
            return h(
              'div',
              { key: ed.id, className: 'sl-ov-row', 'data-slate-pending-edit': ed.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, h('code', { className: 'sl-ov-code' }, ed.targetPath || 'doc'), ' · ', ed.summary || ''),
                h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.badge.pending'))
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                h('span', null, `${ovFormatTime(ed.at)}${ed.sourceRef ? ` · ${ed.sourceRef}` : ''}`),
                h(
                  'button',
                  { type: 'button', className: 'sl-ov-link', onClick: () => toggleDiff(`ov-${ed.id}`) },
                  exp ? t('overlay.docs.hideDiff') : t('overlay.docs.showDiff')
                )
              ),
              exp ? h(SlateOverlayDiffBox, { item: ed, t }) : null,
              notice
                ? (() => {
                    const failSpec = ovActionFailureSpec(notice);
                    return h('div', { className: 'sl-ov-conflict-box' }, t(failSpec.key, failSpec.params));
                  })()
                : null,
              h(
                'div',
                { className: 'sl-ov-acts' },
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn is-pri',
                  disabled: actionDisabled,
                  'data-slate-approve-edit': ed.id,
                  onClick: () => handleApprove(ed.id),
                }, t('overlay.action.approve')),
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn',
                  disabled: actionDisabled,
                  'data-slate-reject-edit': ed.id,
                  onClick: () => handleReject(ed.id),
                }, t('overlay.action.reject'))
              )
            );
          }),
          conflicts.map((cf) =>
            h(
              'div',
              { key: cf.conflictId || cf.file, className: 'sl-ov-row', 'data-slate-conflict': cf.conflictId || cf.file },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, t('overlay.conflict.title', { file: cf.file })),
                h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.badge.conflict'))
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                t('overlay.conflict.sessions', {
                  sessions: (cf.sessions || []).map((s) => s.title || s.sessionId).filter(Boolean).join(' · '),
                })
              ),
              h(
                'div',
                { className: 'sl-ov-acts' },
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn is-pri',
                  disabled: actionDisabled,
                  'data-slate-resolve-conflict': `${cf.conflictId}:ack`,
                  onClick: () => handleResolveConflict(cf.conflictId, 'ack'),
                }, t('overlay.conflict.keepGoing')),
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn',
                  disabled: actionDisabled,
                  'data-slate-resolve-conflict': `${cf.conflictId}:ignore`,
                  onClick: () => handleResolveConflict(cf.conflictId, 'ignore'),
                }, t('overlay.conflict.ignore'))
              )
            )
          ),
          unsyncedBackfills.map((hb) =>
            h(
              'div',
              { key: hb.id, className: 'sl-ov-row', 'data-slate-unsynced-backfill': hb.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, t('overlay.handoff.backfillTitle')),
                h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.badge.backfill'))
              ),
              h('div', { className: 'sl-ov-row-sub' }, hb.backfillNote || t('overlay.handoff.backfillNote')),
              h(
                'div',
                { className: 'sl-ov-acts' },
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn is-pri',
                  disabled: actionDisabled,
                  'data-slate-sync-backfill': hb.id,
                  onClick: () => handleSyncBackfill(hb.id),
                }, t('overlay.action.syncBackfill'))
              )
            )
          )
        )
      );
    }

    blocks.push(
      h(
        'div',
        {
          key: 'handoff',
          className: `sl-ov-mod-card${highlightHandoffId && latestHandoff?.id === highlightHandoffId ? ' is-highlight' : ''}`,
          'data-slate-ov-handoff': 'true',
        },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.overview.handoffTitle')),
          h(
            'span',
            { className: 'sl-ov-mod-stat' },
            latestHandoff ? `${ovFormatTime(latestHandoff.at)}${latestHandoff.backfilled ? ` · ${t('overlay.badge.backfilled')}` : ''}` : t('overlay.overview.noneYet')
          )
        ),
        latestHandoff
          ? h(
              'div',
              { className: 'sl-ov-row' },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, latestHandoff.sessionTitle || t('overlay.handoff.recentSession')),
                latestHandoff.synced
                  ? h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.badge.synced'))
                  : latestHandoff.backfilled
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn is-pri',
                        disabled: Boolean(busyKey),
                        onClick: () => handleSyncBackfill(latestHandoff.id),
                      }, t('overlay.action.syncBackfill'))
                    : h('span', { className: 'sl-ov-badge' }, t('overlay.badge.delivered'))
              ),
              (Array.isArray(latestHandoff.items) ? latestHandoff.items : []).map((it, idx) =>
                h(
                  'div',
                  { key: `${idx}-${it.section}`, className: 'sl-ov-handoff-item' },
                  h('span', { className: 'sl-ov-badge' }, it.sourceTag || it.section || 'note'),
                  h('span', { className: 'sl-ov-handoff-text' }, it.text || '')
                )
              ),
              latestHandoff.archiveRef && api?.inspectStrataArchive
                ? h(
                    'div',
                    { className: 'sl-ov-acts' },
                    h('button', {
                      type: 'button',
                      className: 'sl-ov-link',
                      'data-slate-open-archive': latestHandoff.archiveRef,
                      onClick: () => handleOpenArchive(latestHandoff.archiveRef),
                    }, t('overlay.action.openArchive'))
                  )
                : null
            )
          : h('div', { className: 'sl-ov-empty' }, t('overlay.overview.handoffEmpty'))
      )
    );

    const strataInfo = ovFamilyRowInfo(snapshot?.capabilities, 'strata');
    const mem0Info = ovFamilyRowInfo(snapshot?.capabilities, 'mem0');

    blocks.push(
      h(
        'div',
        { key: 'jump', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico' }), t('overlay.overview.modulesTitle')),
          h('span', { className: 'sl-ov-mod-stat' }, t('overlay.overview.modulesHint'))
        ),
        h(
          'button',
          { type: 'button', className: 'sl-ov-jump', onClick: () => setTab('docs') },
          h('div', null, h('div', { className: 'sl-ov-row-title' }, t('overlay.tab.docs')), h('div', { className: 'sl-ov-row-sub' }, t('overlay.overview.docsSub', docCounts))),
          h('span', { className: 'sl-ov-badge' }, `${sortedEdits.length} ›`)
        ),
        h(
          'button',
          { type: 'button', className: 'sl-ov-jump', onClick: () => setTab('rules') },
          h('div', null, h('div', { className: 'sl-ov-row-title' }, t('overlay.tab.rules')), h('div', { className: 'sl-ov-row-sub' }, t('overlay.overview.rulesSub', { rules: activeRulesCnt, inj: injections.length }))),
          h('span', { className: 'sl-ov-badge' }, `${activeRulesCnt} ›`)
        ),
        h(
          'button',
          { type: 'button', className: 'sl-ov-jump', onClick: () => setTab('eco') },
          h('div', null, h('div', { className: 'sl-ov-row-title' }, t('overlay.tab.eco')), h('div', { className: 'sl-ov-row-sub' }, `Strata: ${t(`settings.family.state.${strataInfo.state}`)} · Mem0: ${t(`settings.family.state.${mem0Info.state}`)}`)),
          h('span', { className: 'sl-ov-badge' }, '›')
        )
      )
    );

    return blocks;
  };

  const renderDocsTab = () => {
    const docsPaths = scopedOverlay?.docsPaths && typeof scopedOverlay.docsPaths === 'object'
      ? Object.values(scopedOverlay.docsPaths).filter((v) => typeof v === 'string' && v.trim())
      : [];
    const extBannerCard = externalEdits.length > 0
      ? h(
          'div',
          { key: 'ext-edits', className: 'sl-ov-mod-card sl-ov-ext-card', 'data-slate-external-edits': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-warn' }), t('overlay.docs.unverifiedTitle')),
            h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.docs.unverifiedBadge'))
          ),
          h('div', { className: 'sl-ov-row-sub' }, t('overlay.docs.unverifiedDesc')),
          externalEdits.map((ext) => {
            const secKey = ['spec', 'context', 'decision', 'progress', 'rules', 'doc'].includes(ext.section) ? ext.section : 'doc';
            const kindKey = ['modified', 'added', 'deleted'].includes(ext.kind) ? ext.kind : 'modified';
            return h(
              'div',
              { key: ext.relPath, className: 'sl-ov-row', 'data-slate-external-edit-row': ext.relPath },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('code', { className: 'sl-ov-code' }, ext.relPath),
                h('span', { className: 'sl-ov-badge is-warn' }, `${t(`overlay.extSection.${secKey}`)} · ${t(`overlay.extKind.${kindKey}`)}`)
              )
            );
          }),
          h(
            'div',
            { className: 'sl-ov-acts' },
            h('button', {
              type: 'button',
              className: 'sl-ov-btn is-pri',
              disabled: actionDisabled,
              'data-slate-ack-external-edits': 'true',
              onClick: handleAckExternalEdits,
            }, t('overlay.action.ackExternalEdits'))
          )
        )
      : null;

    const modeCard = h(
      'div',
      { key: 'mode', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.docs.storageTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.docs.activeItems', { n: docCounts.total }))
      ),
      h(
        'div',
        { className: 'sl-ov-row sl-ov-docs-mode' },
        h('div', { className: 'sl-ov-row-sub sl-ov-docs-mode-desc' }, overlayState?.docsDetected ? t('overlay.docs.detectedDesc') : t('overlay.docs.managedDesc')),
        docsPaths.length > 0
          ? h(
              'div',
              { className: 'sl-ov-row-sub' },
              h('strong', null, t('overlay.docs.pathsLabel'), ' '),
              docsPaths.map((p) => h('code', { key: p, className: 'sl-ov-code', style: { marginRight: '4px' } }, p))
            )
          : null,
        openQuestions.length > 0
          ? h(
              'div',
              { className: 'sl-ov-row-sub' },
              h('strong', null, t('overlay.docs.openQuestionsLabel'), ' '),
              openQuestions.join(' · ')
            )
          : null,
        h(
          'div',
          { className: 'sl-ov-auto-row' },
          h('span', { className: 'sl-ov-label' }, t('overlay.docs.autonomyLabel')),
          h(
            'div',
            { className: 'sl-ov-seg', role: 'radiogroup', 'aria-label': t('overlay.docs.autonomyLabel') },
            OVERLAY_AUTONOMY_CHOICES.map((choice) =>
              h(
                'button',
                {
                  key: choice,
                  type: 'button',
                  role: 'radio',
                  'aria-checked': autonomy === choice ? 'true' : 'false',
                  disabled: actionDisabled,
                  className: `sl-ov-seg-btn${autonomy === choice ? ' is-on' : ''}`,
                  'data-slate-autonomy': choice,
                  onClick: () => handleAutonomyChange(choice),
                },
                t(`overlay.autonomy.${choice}`)
              )
            )
          )
        ),
        h(
          'div',
          { className: 'sl-ov-acts' },
          h('button', { type: 'button', className: 'sl-ov-btn is-pri', 'data-slate-open-full-docs': 'true', onClick: () => openModal('context') }, t('overlay.action.viewFullDocs')),
          api?.previewRepoDocsInit
            ? h('button', {
                type: 'button',
                className: 'sl-ov-btn',
                disabled: actionDisabled,
                'data-slate-open-init-wizard': 'true',
                onClick: openInitWizard,
              }, scopedOverlay?.docsDetected ? t('overlay.action.reinitRepoDocs') : t('overlay.action.initRepoDocs'))
            : null
        )
      )
    );

    const editsCard = h(
      'div',
      { key: 'edits', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico' }), t('overlay.docs.editsTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.docs.editsCount', { n: sortedEdits.length }))
      ),
      sortedEdits.length === 0
        ? h('div', { className: 'sl-ov-empty' }, t('overlay.docs.noEdits'))
        : sortedEdits.map((ed) => {
            const exp = Boolean(expandedDiffIds[ed.id]);
            const conflict = undoConflicts[ed.id] || null;
            const statusCls = ed.status === 'pending' ? ' is-warn' : ed.status === 'applied' ? ' is-ok' : '';
            const statusLabel = t(`overlay.editStatus.${ed.status || 'applied'}`);
            return h(
              'div',
              { key: ed.id, className: 'sl-ov-row', 'data-slate-edit-row': ed.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, h('code', { className: 'sl-ov-code' }, ed.targetPath || 'doc'), ' · ', ed.summary || ''),
                h('span', { className: `sl-ov-badge${statusCls}` }, statusLabel)
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                h('span', null, `${ovFormatTime(ed.at)}${ed.sourceKind ? ` · ${ed.sourceKind}` : ''}`),
                h(
                  'span',
                  { className: 'sl-ov-inline-acts' },
                  h('button', { type: 'button', className: 'sl-ov-link', 'data-slate-toggle-diff': ed.id, onClick: () => toggleDiff(ed.id) }, exp ? t('overlay.docs.hideDiff') : t('overlay.docs.showDiff')),
                  ed.status === 'applied'
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn',
                        disabled: actionDisabled,
                        'data-slate-undo-edit': ed.id,
                        onClick: () => handleUndo(ed.id),
                      }, t('overlay.action.undo'))
                    : null,
                  ed.status === 'pending'
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn is-pri',
                        disabled: actionDisabled,
                        onClick: () => handleApprove(ed.id),
                      }, t('overlay.action.approve'))
                    : null,
                  ed.status === 'pending'
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn',
                        disabled: actionDisabled,
                        onClick: () => handleReject(ed.id),
                      }, t('overlay.action.reject'))
                    : null
                )
              ),
              exp ? h(SlateOverlayDiffBox, { item: ed, t }) : null,
              conflict
                ? h(
                    'div',
                    { className: 'sl-ov-conflict-box', 'data-slate-undo-conflict': ed.id },
                    h('div', null, t('overlay.docs.undoConflictDetail', {
                      expected: conflict.expectedHash || conflict.baseHash || '—',
                      current: conflict.currentHash || '—',
                    })),
                    h(
                      'div',
                      { className: 'sl-ov-acts' },
                      h('button', { type: 'button', className: 'sl-ov-btn', onClick: () => openModal('context') }, t('overlay.action.viewFullDocs')),
                      h('button', {
                        type: 'button',
                        className: 'sl-ov-link',
                        onClick: () => setUndoConflicts((prev) => {
                          const next = { ...prev };
                          delete next[ed.id];
                          return next;
                        }),
                      }, t('overlay.action.dismiss'))
                    )
                  )
                : null
            );
          })
    );

    return extBannerCard ? [extBannerCard, modeCard, editsCard] : [modeCard, editsCard];
  };

  const renderRulesTab = () => [
    recurringRules.length > 0
      ? h(
          'div',
          { key: 'recurring', className: 'sl-ov-mod-card', 'data-slate-recurring-card': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.rules.recurringTitle')),
            h('span', { className: 'sl-ov-mod-stat' }, String(recurringRules.length))
          ),
          h('div', { className: 'sl-ov-row-sub' }, t('overlay.rules.recurringDesc')),
          recurringRules.map((grp) => {
            const promoState = promotedMem0Rules[grp.ruleId] || grp.promoted || null;
            const isQueued = Boolean(promoState && (promoState.promoteStatus === 'queued' || promoState.event === 'QUEUED'));
            const isSynced = Boolean(promoState && !isQueued);
            const matchCount = Number.isInteger(grp.count) ? grp.count : (grp.sourceProjects?.length || 2);
            return h(
              'div',
              { key: grp.ruleId || grp.text, className: 'sl-ov-rule-row', 'data-slate-recurring-row': grp.ruleId },
              h(
                'div',
                { className: 'sl-ov-rule-main' },
                h('div', { className: 'sl-ov-row-title' }, grp.text),
                h(
                  'div',
                  { className: 'sl-ov-row-sub' },
                  h('span', { className: 'sl-ov-badge' }, t('overlay.rules.recurringProjects', { n: matchCount })),
                  isQueued ? h('span', { className: 'sl-ov-badge is-warn', 'data-slate-queued-mem0': grp.ruleId }, t('overlay.action.queuedMem0')) : null
                )
              ),
              isSynced
                ? h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.action.promotedMem0'))
                : api?.promoteRuleToMem0
                  ? h('button', {
                      type: 'button',
                      className: 'sl-ov-btn is-pri',
                      disabled: actionDisabled,
                      'data-slate-promote-mem0': grp.ruleId,
                      onClick: () => handlePromoteRuleMem0(grp.ruleId, grp.text),
                    }, isQueued ? t('overlay.action.resyncMem0') : t('overlay.action.promoteMem0'))
                  : null
            );
          })
        )
      : null,
    h(
      'div',
      { key: 'inj', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-warn' }), t('overlay.rules.injectionsTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.rules.injectionsCount', { n: injections.length }))
      ),
      injections.length === 0
        ? h('div', { className: 'sl-ov-empty' }, t('overlay.rules.noInjections'))
        : injections.map((inj) => {
            const exp = Boolean(expandedInjIds[inj.id]);
            const kindLabel = inj.kind === 'handoff' ? t('overlay.rules.kindHandoff') : t('overlay.rules.kindReminder');
            return h(
              'div',
              { key: inj.id, className: `sl-ov-row${inj.muted ? ' is-muted' : ''}`, 'data-slate-inj-row': inj.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, inj.summary || kindLabel),
                h('span', { className: `sl-ov-badge${inj.muted ? '' : inj.promotedRuleId ? ' is-ok' : ' is-warn'}` }, inj.muted ? t('overlay.rules.muted') : inj.promotedRuleId ? t('overlay.rules.promoted') : kindLabel)
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                h('span', null, `${ovFormatTime(inj.at)}${inj.reason ? ` · ${inj.reason}` : ''}`),
                h('button', { type: 'button', className: 'sl-ov-link', 'data-slate-toggle-inj': inj.id, onClick: () => toggleInj(inj.id) }, exp ? t('overlay.docs.hideDiff') : t('overlay.rules.showDetail'))
              ),
              exp
                ? h(
                    'div',
                    { className: 'sl-ov-detail-box' },
                    inj.body ? h('div', { className: 'sl-ov-quote' }, h('strong', null, `${t('overlay.rules.sentText')}: `), inj.body) : null,
                    h(
                      'div',
                      { className: 'sl-ov-acts' },
                      h('button', {
                        type: 'button',
                        className: 'sl-ov-btn',
                        disabled: actionDisabled,
                        'data-slate-reinject': inj.id,
                        onClick: () => handleReinject(inj),
                      }, t('overlay.action.reinject')),
                      !inj.promotedRuleId
                        ? h('button', {
                            type: 'button',
                            className: 'sl-ov-btn is-pri',
                            disabled: actionDisabled,
                            'data-slate-promote-inj': inj.id,
                            onClick: () => handlePromoteInj(inj),
                          }, t('overlay.action.promoteRule'))
                        : null,
                      inj.kind !== 'handoff'
                        ? h('button', {
                            type: 'button',
                            className: 'sl-ov-link',
                            disabled: actionDisabled,
                            'data-slate-mute-inj': inj.id,
                            onClick: () => handleMuteInj(inj),
                          }, inj.muted ? t('overlay.action.unmute') : t('overlay.action.mute'))
                        : null
                    )
                  )
                : null
            );
          })
    ),
    h(
      'div',
      { key: 'rules', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.rules.activeTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.rules.activeCount', { n: activeRulesCnt }))
      ),
      rules.length === 0
        ? h('div', { className: 'sl-ov-empty' }, t('overlay.rules.noRules'))
        : rules.map((r) => {
            const isManual = r.source === 'manual' || r.source === 'promoted';
            const isLearned = r.source === 'decision-learned' || r.source === 'fold-learned';
            const srcLabel = isManual
              ? t('overlay.rules.sourceManual')
              : isLearned
                ? t('overlay.rules.sourceLearned')
                : t('overlay.rules.sourceAuto');
            const promoRec = promotedMem0Rules[r.id] || null;
            const queuedMem0 = Boolean(promoRec && (promoRec.promoteStatus === 'queued' || promoRec.event === 'QUEUED'));
            const syncedMem0 = Boolean(promoRec && !queuedMem0);
            return h(
              'div',
              { key: r.id, className: `sl-ov-rule-row${r.active === false ? ' is-off' : ''}`, 'data-slate-rule-row': r.id },
              h(
                'div',
                { className: 'sl-ov-rule-main' },
                h('div', { className: 'sl-ov-row-title' }, r.text || ''),
                h(
                  'div',
                  { className: 'sl-ov-row-sub' },
                  h('span', { className: 'sl-ov-badge' }, srcLabel),
                  h('span', null, r.active === false ? t('overlay.rules.stateOff') : t('overlay.rules.stateOn')),
                  syncedMem0 ? h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.action.promotedMem0')) : null,
                  queuedMem0 ? h('span', { className: 'sl-ov-badge is-warn', 'data-slate-queued-mem0': r.id }, t('overlay.action.queuedMem0')) : null
                )
              ),
              h(
                'div',
                { className: 'sl-ov-acts' },
                !syncedMem0 && r.active !== false && api?.promoteRuleToMem0 && trioContracts?.mem0Sync?.state === 'linked'
                  ? h('button', {
                      type: 'button',
                      className: 'sl-ov-link',
                      disabled: actionDisabled,
                      'data-slate-promote-rule-mem0': r.id,
                      onClick: () => handlePromoteRuleMem0(r.id, r.text),
                    }, queuedMem0 ? t('overlay.action.resyncMem0') : t('overlay.action.promoteMem0'))
                  : null,
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn',
                  disabled: actionDisabled,
                  'data-slate-toggle-rule': r.id,
                  onClick: () => handleToggleRule(r),
                }, r.active === false ? t('overlay.action.enable') : t('overlay.action.disable')),
                api?.deleteRule
                  ? h('button', {
                      type: 'button',
                      className: 'sl-ov-btn',
                      disabled: actionDisabled,
                      'data-slate-delete-rule': r.id,
                      onClick: () => handleDeleteRule(r),
                    }, t('overlay.action.deleteRule'))
                  : null
              )
            );
          }),
      h(
        'form',
        { className: 'sl-ov-add-rule', onSubmit: handleAddRule },
        h('input', {
          type: 'text',
          className: 'sl-ov-input',
          value: ruleInput,
          placeholder: t('overlay.rules.addPlaceholder'),
          'aria-label': t('overlay.rules.addPlaceholder'),
          'data-slate-add-rule-input': 'true',
          onChange: (e) => setRuleInput(e.target.value),
        }),
        h('button', { type: 'submit', className: 'sl-ov-btn is-pri', disabled: actionDisabled || !ruleInput.trim(), 'data-slate-add-rule-btn': 'true' }, t('overlay.action.addRule'))
      )
    ),
    mutedRules.length > 0
      ? h(
          'div',
          { key: 'muted-pol', className: 'sl-ov-mod-card', 'data-slate-muted-policies': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico' }), t('overlay.rules.mutedTitle')),
            h('span', { className: 'sl-ov-mod-stat' }, t('overlay.rules.mutedCount', { n: mutedRules.length }))
          ),
          mutedRules.map((m) =>
            h(
              'div',
              { key: m.key, className: 'sl-ov-rule-row is-off', 'data-slate-muted-policy-row': m.key },
              h(
                'div',
                { className: 'sl-ov-rule-main' },
                h('div', { className: 'sl-ov-row-title' }, m.summary || m.reason || m.key)
              ),
              api?.setMutePolicy
                ? h('button', {
                    type: 'button',
                    className: 'sl-ov-link',
                    disabled: actionDisabled,
                    'data-slate-unmute-policy': m.key,
                    onClick: () => handleUnmutePolicy(m),
                  }, t('overlay.action.unmute'))
                : null
            )
          )
        )
      : null,
  ];

  const renderContractBadge = (cState) => {
    if (cState?.state === 'linked') {
      return h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.eco.contractLinked', { v: cState.detail || 'v1' }));
    }
    return h('span', { className: 'sl-ov-badge' }, t('overlay.eco.contractOff'));
  };

  const renderEcoTab = () => {
    const strataInfo = ovFamilyRowInfo(snapshot?.capabilities, 'strata');
    const mem0Info = ovFamilyRowInfo(snapshot?.capabilities, 'mem0');
    return [
      h(
        'div',
        { key: 'contracts', className: 'sl-ov-mod-card', 'data-slate-eco-contracts': 'true' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.eco.contractsTitle'))
        ),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'strataBudget'), renderContractBadge(trioContracts?.strataBudget)),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'strataArchive'), renderContractBadge(trioContracts?.strataArchive)),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'mem0Context'), renderContractBadge(trioContracts?.mem0Context)),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'mem0Sync'), renderContractBadge(trioContracts?.mem0Sync)),
        h(
          'div',
          { className: 'sl-ov-stat-grid' },
          h('div', { className: 'sl-ov-stat-cell' }, h('span', { className: 'sl-ov-stat-num', 'data-slate-stat-archives': 'true' }, String(trioStats.archiveLinksCount || 0)), h('span', { className: 'sl-ov-stat-lbl' }, t('overlay.eco.statsArchive'))),
          h('div', { className: 'sl-ov-stat-cell' }, h('span', { className: 'sl-ov-stat-num', 'data-slate-stat-superseded': 'true' }, String(trioStats.supersededSyncedCount || 0)), h('span', { className: 'sl-ov-stat-lbl' }, t('overlay.eco.statsSuperseded'))),
          h('div', { className: 'sl-ov-stat-cell' }, h('span', { className: 'sl-ov-stat-num', 'data-slate-stat-promoted': 'true' }, String(trioStats.promotedRulesCount || 0)), h('span', { className: 'sl-ov-stat-lbl' }, t('overlay.eco.statsPromoted')))
        )
      ),
      h(
        'div',
        { key: 'strata', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: `sl-ov-ico${strataInfo.state === 'linked' ? ' is-ok' : ''}` }), 'DSH-Strata'),
          h('span', { className: `sl-ov-badge${strataInfo.state === 'linked' ? ' is-ok' : ''}` }, t(`settings.family.state.${strataInfo.state}`))
        ),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.handoffKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.strataDesc'))),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.reserveKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.strataReserve')))
      ),
      h(
        'div',
        { key: 'mem0', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: `sl-ov-ico${mem0Info.state === 'linked' ? ' is-ok' : ''}` }), 'DSH-Mem0'),
          h('span', { className: `sl-ov-badge${mem0Info.state === 'linked' ? ' is-ok' : ''}` }, t(`settings.family.state.${mem0Info.state}`))
        ),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.syncKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.mem0Desc'))),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.reserveKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.mem0Reserve')))
      ),
      h(
        'div',
        { key: 'repo-docs', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: `sl-ov-ico${scopedOverlay?.docsDetected ? ' is-ok' : ''}` }), t('overlay.eco.docsBridgeTitle')),
          h('span', { className: `sl-ov-badge${scopedOverlay?.docsDetected ? ' is-ok' : ''}` }, scopedOverlay?.docsDetected ? t('overlay.eco.docsBridgeReady') : t('overlay.eco.docsBridgeNone'))
        ),
        h('div', { className: 'sl-ov-row-sub' }, t('overlay.eco.docsBridgeDesc')),
        api?.previewRepoDocsInit
          ? h(
              'div',
              { className: 'sl-ov-acts' },
              h('button', {
                type: 'button',
                className: 'sl-ov-btn is-pri',
                disabled: actionDisabled,
                'data-slate-eco-init-wizard': 'true',
                onClick: openInitWizard,
              }, scopedOverlay?.docsDetected ? t('overlay.action.reinitRepoDocs') : t('overlay.action.initRepoDocs'))
            )
          : null
      ),
    ];
  };

  const headline = attentionCount > 0
    ? t('overlay.headline.attention', { n: attentionCount })
    : (sortedEdits.length > 0 || handoffs.length > 0 ? t('overlay.headline.ready') : t('overlay.headline.calm'));

  return h(
    React.Fragment,
    null,
    h(
      'div',
      {
        ref: cardRef,
        className: `sl-ov-card${boxStyle ? '' : ' is-fallback'}`,
        style: boxStyle || undefined,
        role: 'dialog',
        'aria-label': t('overlay.ariaLabel'),
        'data-slate-overlay': 'true',
        'data-tab': tab,
        lang: locale,
      },
      h(
        'div',
        { className: 'sl-ov-top' },
        h(
          'div',
          { className: 'sl-ov-head-top' },
          h(
            'div',
            { className: 'sl-ov-head-meta' },
            projectsList.length > 1
              ? h(
                  'select',
                  {
                    className: 'sl-ov-proj-select',
                    'aria-label': t('overlay.projectSelect'),
                    value: activePid || '',
                    onChange: (e) => {
                      const nextPid = e.target.value || null;
                      resetProjectEphemeralState(nextPid);
                    },
                  },
                  projectsList.map((p) =>
                    h(
                      'option',
                      { key: p.projectId, value: p.projectId },
                      ovProjectDisplayName({ projectId: p.projectId, snapshot, overlayState, fallbackName: p.name })
                    )
                  )
                )
              : h('strong', { className: 'sl-ov-proj-name' }, projectName),
            h('span', { 'aria-hidden': 'true' }, '·'),
            h('span', null, overlayState?.docsDetected ? t('overlay.mode.docsDetected') : t('overlay.mode.managed'))
          ),
          h(
            'div',
            { className: 'sl-ov-head-right' },
            h('span', { className: `sl-ov-badge${autonomy === 'confirm' ? ' is-warn' : ''}` }, t(`overlay.autonomy.${autonomy}`)),
            h('button', { type: 'button', className: 'sl-ov-link', onClick: () => openModal('context') }, t('overlay.action.fullDocsShort')),
            h('button', { type: 'button', className: 'sl-ov-close-x', 'aria-label': t('overlay.action.close'), 'data-slate-overlay-close': 'true', onClick: onClose }, '×')
          )
        ),
        h('div', { className: `sl-ov-head-title${attentionCount === 0 ? ' is-calm' : ''}` }, headline),
        bannerMsg ? h('div', { className: `sl-ov-banner is-${bannerMsg.kind}` }, bannerMsg.text) : null
      ),
      h(
        'div',
        { className: 'sl-ov-tabs', role: 'tablist' },
        OVERLAY_TABS.map((key) => {
          const badge = key === 'overview'
            ? (attentionCount > 0 ? String(attentionCount) : '')
            : key === 'docs'
              ? String(sortedEdits.length)
              : key === 'rules'
                ? String(activeRulesCnt)
                : '';
          return h(
            'button',
            {
              key,
              type: 'button',
              role: 'tab',
              'aria-selected': tab === key ? 'true' : 'false',
              className: `sl-ov-tab${tab === key ? ' is-on' : ''}`,
              'data-slate-ov-tab': key,
              onClick: () => setTab(key),
            },
            t(`overlay.tab.${key}`),
            badge ? h('span', { className: 'sl-ov-tab-cnt' }, badge) : null
          );
        })
      ),
      h(
        'div',
        { className: 'sl-ov-body' },
        loading && !scopedOverlay
          ? h('div', { className: 'sl-ov-empty' }, t('shell.loading'))
          : loadError
            ? h(
                'div',
                { className: 'sl-ov-empty', 'data-slate-load-error': 'true' },
                h('div', null, loadError),
                h('button', { type: 'button', className: 'sl-ov-btn', 'data-slate-retry': 'true', style: { marginTop: '8px' }, onClick: () => fetchState(activePid) }, t('overlay.action.retry'))
              )
            : tab === 'overview'
              ? renderOverviewTab()
              : tab === 'docs'
                ? renderDocsTab()
                : tab === 'rules'
                  ? renderRulesTab()
                  : renderEcoTab()
      ),
      h(
        'div',
        { className: 'sl-ov-foot' },
        h('button', { type: 'button', className: 'sl-ov-link', onClick: () => openModal('context') }, t('overlay.action.viewFullDocs')),
        h('button', { type: 'button', className: 'sl-ov-link', onClick: () => { onClose(); onOpenSettings?.(); } }, t('dock.card.settings'))
      )
    ),
    h(SlateFullDocModal, {
      open: modalOpen,
      doc: scopedOverlay?.doc || null,
      activeSection: modalSec,
      onSelectSection: setModalSec,
      onOpenArchive: api?.inspectStrataArchive ? handleOpenArchive : null,
      onClose: () => setModalOpen(false),
      t,
      locale,
    }),
    h(SlateArchiveModal, {
      open: archiveModalOpen,
      loading: archiveLoading,
      archiveRef: archiveRefActive,
      result: archiveResult,
      onClose: () => setArchiveModalOpen(false),
      t,
      locale,
    }),
    h(SlateInitWizardModal, {
      open: initModalOpen,
      loading: initLoading,
      writing: initWriting,
      errorText: initError,
      preview: initPreview,
      progressStrategy: initProgressStrategy,
      agentsPolicy: initAgentsPolicy,
      existingDocsPolicy: initExistingDocsPolicy,
      onChangeProgressStrategy: handleChangeProgressStrategy,
      onChangeAgentsPolicy: handleChangeAgentsPolicy,
      onChangeExistingDocsPolicy: handleChangeExistingDocsPolicy,
      onRefresh: () => loadInitPreview({ progressStrategy: initProgressStrategy, agentsPolicy: initAgentsPolicy, existingDocsPolicy: initExistingDocsPolicy }),
      onConfirm: handleConfirmInitWrite,
      onClose: () => setInitModalOpen(false),
      t,
      locale,
    })
  );
}
