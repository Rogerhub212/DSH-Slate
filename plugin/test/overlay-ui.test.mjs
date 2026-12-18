import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  HANDOFF_FRESH_MS,
  HANDOFF_TOAST_MS,
  OVERLAY_TABS,
  ovActionFailureSpec,
  ovActiveRulesCount,
  ovAnonymousProjectName,
  ovAttentionCount,
  ovDetectHandoffToast,
  ovDocCounts,
  ovFamilyRowInfo,
  ovFormatTime,
  ovLatestHandoff,
  ovNormalizeAutonomy,
  ovNormalizeTab,
  ovPendingEdits,
  ovProjectDisplayName,
  ovReinjectTargetSessionId,
  ovResolveProjectId,
  ovSafeErrorKey,
  ovSortedEdits,
  ovSortedInjections,
  ovUnsyncedBackfills,
} from '../src/ui/overlay-model.js';
import { dockAppearance, dockM1AttentionCount, dockView } from '../src/dock-model.js';
import { createTranslator } from '../src/i18n/index.js';
import { buildSnapshotBody } from '../src/snapshot.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import zh from '../src/i18n/zh.js';
import en from '../src/i18n/en.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('overlay-model: tabs, normalization, project resolution, and display names', () => {
  assert.deepEqual(OVERLAY_TABS, ['overview', 'docs', 'rules', 'eco']);
  assert.equal(HANDOFF_TOAST_MS, 4000);
  assert.equal(ovNormalizeTab('rules'), 'rules');
  assert.equal(ovNormalizeTab('unknown'), 'overview');
  assert.equal(ovNormalizeAutonomy('confirm'), 'confirm');
  assert.equal(ovNormalizeAutonomy('invalid'), 'default');

  const snapshot = {
    sessions: [
      { id: 's1', projectId: 'p1' },
      { id: 's2', projectId: 'unassigned' },
    ],
    projects: [
      { projectId: 'p1', name: 'pocket-ledger', kind: 'git' },
      { projectId: 'p2', name: 'trail-notes', kind: 'git' },
      { projectId: 'unassigned', name: '', kind: 'unassigned' },
    ],
  };
  const overlayState = {
    projectId: 'p2',
    projects: [
      { projectId: 'p1', name: 'Project abcdef', managed: false, autonomy: 'default' },
      { projectId: 'p2', name: 'Project 123456', managed: true, autonomy: 'confirm' },
    ],
  };

  assert.equal(ovResolveProjectId({ currentSessionId: 's1', snapshot, overlayState }), 'p1');
  assert.equal(ovResolveProjectId({ currentSessionId: 's2', snapshot, overlayState }), 'p2');
  assert.equal(ovResolveProjectId({ requestedProjectId: 'p2', currentSessionId: 's1', snapshot, overlayState }), 'p2');
  // Round-2 Item 6: explicit requestedProjectId (e.g. project B toast) must NOT be rejected by stale overlayState.projects containing only A
  assert.equal(
    ovResolveProjectId({
      requestedProjectId: 'pB',
      currentSessionId: 's1',
      snapshot,
      overlayState: { projectId: 'p1', projects: [{ projectId: 'p1', name: 'Project A' }] },
    }),
    'pB'
  );
  // Issue #62: prefer readable project name from overlayState / snapshot / latestHandoff, falling back cleanly to anonymous label
  assert.equal(ovProjectDisplayName({ projectId: 'p1', snapshot, overlayState }), 'Project abcdef');
  assert.equal(ovProjectDisplayName({ projectId: 'p1', snapshot, overlayState: null }), 'pocket-ledger');
  assert.equal(ovProjectDisplayName({ projectId: 'proj_secret_123456', snapshot, overlayState: null }), 'Project 123456');
  assert.equal(ovProjectDisplayName({ projectId: 'p-missing', snapshot, overlayState, fallbackName: 'Fallback' }), 'Project issing');
  assert.equal(ovAnonymousProjectName('p1', 'Fallback'), 'Fallback');
});

test('overlay-model: attention counts, sorted lists, doc counts, and reinject target', () => {
  const state = {
    projectId: 'p1',
    doc: {
      spec: [{ id: 'a', status: 'active' }, { id: 'b', status: 'superseded' }],
      context: [{ id: 'c', status: 'active' }],
      decision: [{ id: 'd', status: 'active' }, { id: 'e', status: 'active' }],
      progress: [],
    },
    edits: [
      { id: 'ed1', at: 1000, status: 'applied' },
      { id: 'ed2', at: 3000, status: 'pending' },
      { id: 'ed3', at: 2000, status: 'pending' },
    ],
    conflicts: [{ conflictId: 'cf1', file: 'src/app.js' }],
    handoffs: [
      { id: 'ho1', at: 1000, backfilled: true, synced: false },
      { id: 'ho2', at: 4000, backfilled: true, synced: true },
    ],
    rules: [
      { id: 'r1', active: true },
      { id: 'r2', active: false },
    ],
    injections: [
      { id: 'i1', at: 500, sessionId: 'ses-old' },
      { id: 'i2', at: 900, sessionId: 'ses-live' },
    ],
  };

  assert.equal(ovPendingEdits(state).length, 2);
  assert.deepEqual(ovSortedEdits(state).map((e) => e.id), ['ed2', 'ed3', 'ed1']);
  assert.deepEqual(ovUnsyncedBackfills(state).map((h) => h.id), ['ho1']);
  assert.equal(ovLatestHandoff(state)?.id, 'ho2');
  assert.equal(ovAttentionCount(state), 4);
  assert.deepEqual(ovDocCounts(state), { spec: 1, context: 1, decision: 2, progress: 0, total: 4 });
  assert.equal(ovActiveRulesCount(state), 1);
  assert.deepEqual(ovSortedInjections(state).map((i) => i.id), ['i2', 'i1']);

  const snap = {
    sessions: [
      { id: 'ses-live', projectId: 'p1' },
      { id: 'ses-other-in-p1', projectId: 'p1' },
      { id: 'ses-other', projectId: 'p2' },
    ],
  };
  // P1-3: ONLY allow currentSessionId belonging to projectId; never target stale injection.sessionId or another session
  assert.equal(ovReinjectTargetSessionId({ projectId: 'p1', currentSessionId: 'ses-live', snapshot: snap }), 'ses-live');
  assert.equal(ovReinjectTargetSessionId({ projectId: 'p1', currentSessionId: 'ses-other', snapshot: snap }), null);
  assert.equal(ovReinjectTargetSessionId({ projectId: 'p1', currentSessionId: null, snapshot: snap }), null);
  assert.equal(ovReinjectTargetSessionId({ projectId: 'p1', currentSessionId: 'ses-missing', snapshot: snap }), null);
});

test('overlay-model: handoff toast detection, safe error mapping & action failure reasons', () => {
  const now = 1_700_000_050_000;
  const freshSnap = {
    projects: [{ projectId: 'p_sample_abc123', name: 'raw-workspace-secret', kind: 'git' }],
    latestHandoff: {
      id: 'ho_1',
      projectId: 'p_sample_abc123',
      projectLabel: 'Project abc123',
      sessionId: 's_new',
      at: new Date(now - 2000).toISOString(),
      backfilled: false,
    },
  };
  const toast = ovDetectHandoffToast({ snapshot: freshSnap, lastSeenId: null, now });
  assert.deepEqual(toast, {
    id: 'ho_1',
    projectId: 'p_sample_abc123',
    sessionId: 's_new',
    projectName: 'Project abc123',
    at: now - 2000,
    backfilled: false,
  });
  assert.equal(ovDetectHandoffToast({ snapshot: freshSnap, lastSeenId: 'ho_1', now }), null);
  const staleSnap = {
    ...freshSnap,
    latestHandoff: { ...freshSnap.latestHandoff, id: 'ho_old', at: new Date(now - HANDOFF_FRESH_MS - 1000).toISOString() },
  };
  assert.equal(ovDetectHandoffToast({ snapshot: staleSnap, lastSeenId: null, now }), null);
  assert.equal(ovFormatTime(null), '--:--');
  assert.deepEqual(ovFamilyRowInfo({ family: { strata: { state: 'linked', detail: 'v2' } } }, 'strata'), { state: 'linked', detail: 'v2' });

  // P1-2: never expose raw err.message
  assert.equal(ovSafeErrorKey({ code: 'slate/unavailable', message: '/Users/secret/path EACCES' }), 'overlay.error.unavailable');
  assert.equal(ovSafeErrorKey({ code: 'slate/invalid-project', message: '/tmp/foo' }), 'overlay.error.invalidProject');
  assert.equal(ovSafeErrorKey({ code: 'slate/invalid-params', message: '/tmp/bar' }), 'overlay.error.invalidParams');
  assert.equal(ovSafeErrorKey({ message: 'EACCES: /Users/private/docs/doc.json' }, 'overlay.loadFailed'), 'overlay.loadFailed');

  // P2-7 / P2-8: real backend reasons & conflict refresh (speculative test-count-regressed removed in 0.3.2)
  assert.equal(
    ovActionFailureSpec({ reason: 'test-count-regressed', expectedPassCount: 10, observedPassed: 8 }).key,
    'overlay.actionFailed'
  );
  assert.equal(ovActionFailureSpec({ reason: 'missing-passing-evidence', expectedPassCount: 5 }).key, 'overlay.notice.missingPassingEvidence');
  assert.equal(ovActionFailureSpec({ reason: 'cannot-lower-expected-pass-count', expectedPassCount: 5 }).key, 'overlay.notice.cannotLowerExpectedPass');
  assert.equal(ovActionFailureSpec({ reason: 'quote-not-found' }).key, 'overlay.notice.quoteNotFound');
  assert.equal(ovActionFailureSpec({ reason: 'conflict' }).refresh, true);
});

test('snapshot.js attaches latestHandoff only when provided', () => {
  const now = 1_700_000_000_000;
  const base = buildSnapshotBody({
    records: [],
    projects: new Map(),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
  });
  assert.equal('latestHandoff' in base, false);

  const withHandoff = buildSnapshotBody({
    records: [],
    projects: new Map(),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
    latestHandoff: { id: 'ho_abc', projectId: 'p_sample_123456', sessionId: 's1', at: now, backfilled: true },
    m1Attention: { pendingEdits: 2, conflicts: 1, unsyncedBackfills: 1 },
  });
  assert.deepEqual(withHandoff.latestHandoff, {
    id: 'ho_abc',
    projectId: 'p_sample_123456',
    projectLabel: 'Project 123456',
    sessionId: 's1',
    at: new Date(now).toISOString(),
    backfilled: true,
  });
  const withRealName = buildSnapshotBody({
    records: [],
    extraProjectIds: ['p_win_987654'],
    projects: new Map([['p_web_654321', { name: 'web', kind: 'git' }], ['p_win_987654', { name: 'C:\\Users\\bob\\win-repo', kind: 'git' }]]),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
    latestHandoff: { id: 'ho_web', projectId: 'p_web_654321', sessionId: 's2', at: now, backfilled: false },
  });
  assert.equal(withRealName.latestHandoff.projectLabel, 'web');
  assert.equal(withRealName.projects.find((p) => p.projectId === 'p_win_987654')?.name, 'win-repo');

  assert.deepEqual(withHandoff.m1Attention, { pendingEdits: 2, conflicts: 1, unsyncedBackfills: 1, total: 4 });
  assert.equal(dockM1AttentionCount(withHandoff), 4);
  const withExternal = buildSnapshotBody({
    records: [],
    projects: new Map(),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
    m1Attention: { pendingEdits: 0, conflicts: 0, unsyncedBackfills: 0, externalEdits: 2 },
  });
  assert.deepEqual(withExternal.m1Attention, { pendingEdits: 0, conflicts: 0, unsyncedBackfills: 0, externalEdits: 2, total: 2 });
  assert.equal(ovAttentionCount({ externalEdits: [{ relPath: 'docs/SPEC.md' }] }), 1);
  assert.equal(dockAppearance({ counts: {}, m1Attention: 4 }).tone, 'error');
  const dv = dockView(createTranslator('en'), { snapshot: withHandoff, now });
  assert.equal(dv.tone, 'error');
  assert.equal(dv.state, 'm1Pending');
  assert.equal(dv.label, '4 pending');
  assert.deepEqual(ovActionFailureSpec({ reason: 'evidence-mismatch', expectedPassCount: 3, observedPassed: 5 }), {
    key: 'overlay.notice.evidenceMismatch',
    params: { expected: 3, observed: 5 },
    refresh: false,
  });
});

test('0.3.2 bundle & UI hygiene: retired right sidebar, v3 single-layer ledger & RPCs, zero banned words/jargon, zero raw innerHTML', async () => {
  const clientSrc = await readFile(join(root, 'src', 'client.js'), 'utf8');
  const overlaySrc = await readFile(join(root, 'src', 'ui', 'overlay.js'), 'utf8');
  const dockSrc = await readFile(join(root, 'src', 'dock.js'), 'utf8');
  const builtClient = await readFile(join(root, 'lib', 'client.js'), 'utf8');
  const localeZh = await readFile(join(root, 'locale', 'zh.json'), 'utf8');
  const localeEn = await readFile(join(root, 'locale', 'en.json'), 'utf8');

  assert.equal(builtClient.includes('sidebarRightTabs'), false, 'right sidebar tab registration retired from bundle');
  assert.equal(builtClient.includes('sidebar.right.pane.tab'), false, 'sidebar.right.pane.tab retired from bundle');
  assert.equal(builtClient.includes('今天做完了'), false, 'old activity board string retired from bundle');
  assert.equal(dockSrc.includes('slate-dock-card'), false, 'retired hover card removed from dock.js');
  assert.equal(overlaySrc.includes('SlateInitWizardModal'), false, '5-step init wizard retired from overlay.js');
  assert.ok(overlaySrc.includes('projectEpochRef'), 'overlay.js guards cross-project async races');
  assert.ok(overlaySrc.includes('data-slate-v3-sec'), 'overlay.js renders v3 3-section ledger');
  assert.ok(overlaySrc.includes('data-slate-fold-detail'), 'overlay.js renders inline Strata fold detail view');
  assert.equal(overlaySrc.includes('data-slate-strata-drawer'), false, 'right-edge Strata side drawer removed');
  assert.ok(overlaySrc.includes('ovIsImeEvent'), 'overlay.js guards IME composition Enter');
  assert.ok(overlaySrc.includes('data-slate-empty-guide'), 'overlay.js renders mild empty-state guide');
  assert.equal(overlaySrc.includes('data-slate-export-modal'), false, 'Export & MCP modal removed');
  assert.ok(overlaySrc.includes('data-slate-copy-summary'), 'overlay.js top bar has one-click copy summary');
  assert.ok(overlaySrc.includes('data-slate-recap-capsule'), 'overlay.js mounts Recap capsule');
  assert.ok(overlaySrc.includes('renderInBodyPortal'), 'overlay.js mounts popovers/modals in document.body');

  const requiredEndpoints = [
    'getOverlayState',
    'addLedgerMemory',
    'deleteLedgerMemory',
    'restoreLedgerMemory',
    'promoteLedgerMemory',
    'unpromoteLedgerMemory',
    'addLedgerTodo',
    'toggleLedgerTodo',
    'deleteLedgerTodo',
    'readStrataFoldDetail',
    'inspectStrataArchive',
    'promoteRuleToMem0',
  ];
  for (const ep of requiredEndpoints) {
    assert.ok(clientSrc.includes(`${ep}:`), `src/client.js missing helper ${ep}`);
    assert.ok(clientSrc.includes(`'${ep}'`), `src/client.js missing endpoint '${ep}'`);
    assert.ok(builtClient.includes(`'${ep}'`), `lib/client.js missing endpoint '${ep}'`);
  }

  for (const [name, content] of [['src/ui/overlay.js', overlaySrc], ['src/dock.js', dockSrc]]) {
    assert.equal(/\.innerHTML\s*=|dangerouslySetInnerHTML|\bonclick\s*=/i.test(content), false, `${name} must not inject raw HTML or inline onclick`);
  }

  const banned = [
    '真相', '落盘', '硬拦截', '软提示', '段后被手改过', '验真', '双轨', '基线',
    '门禁', '规矩', '指针', '沉淀', '升维', '留痕', '负反馈', '闭环',
    '联审', '降权', '预热', '礼让', '冷启动', '零文件侵入', '防绕过',
    '看原话', '全局记住', '带走', '给其他 AI 用', '记住的事', '还没做完',
  ];
  const texts = [
    ['src/i18n/zh.js', JSON.stringify(zh)],
    ['src/i18n/en.js', JSON.stringify(en)],
    ['locale/zh.json', localeZh],
    ['locale/en.json', localeEn],
    ['src/ui/overlay.js', overlaySrc],
  ];
  for (const [label, body] of texts) {
    for (const word of banned) {
      assert.equal(body.includes(word), false, `${label} contains banned word '${word}'`);
    }
  }
});

test('Issue #62: overlay-model display names & client body portal fallback', async () => {
  const snapshotWithNames = {
    projects: [
      { projectId: 'p1', name: 'my-alpha-app' },
      { projectId: 'p2', name: '' },
    ],
    latestHandoff: { projectId: 'p2', projectLabel: 'fallback-beta' },
  };
  assert.equal(
    ovProjectDisplayName({
      projectId: 'p1',
      snapshot: snapshotWithNames,
      overlayState: { projects: [{ projectId: 'p1', name: 'alpha-from-overlay' }] },
    }),
    'alpha-from-overlay'
  );
  assert.equal(
    ovProjectDisplayName({ projectId: 'p1', snapshot: snapshotWithNames, overlayState: null }),
    'my-alpha-app'
  );
  assert.equal(
    ovProjectDisplayName({ projectId: 'p2', snapshot: snapshotWithNames, overlayState: null }),
    'fallback-beta'
  );

  const pathLikeSnap = {
    projects: [
      { projectId: 'p-win', name: 'C:\\Users\\bob\\win-app' },
      { projectId: 'p-win-rel', name: 'C:secret' },
      { projectId: 'p-win-rel2', name: 'C:foo\\bar' },
      { projectId: 'p-posix', name: '/Users/alice/posix-app' },
      { projectId: 'p-unc', name: '\\\\fileserver\\share\\unc-app' },
      { projectId: 'p_root_123456', name: 'C:\\' },
    ],
    latestHandoff: { projectId: 'p-posix', projectLabel: '/Users/alice/posix-handoff' },
  };
  assert.equal(ovProjectDisplayName({ projectId: 'p-win', snapshot: pathLikeSnap, overlayState: null }), 'win-app');
  assert.equal(ovProjectDisplayName({ projectId: 'p-win-rel', snapshot: pathLikeSnap, overlayState: null }), 'secret');
  assert.equal(ovProjectDisplayName({ projectId: 'p-win-rel2', snapshot: pathLikeSnap, overlayState: null }), 'bar');
  assert.equal(ovProjectDisplayName({ projectId: 'p-posix', snapshot: pathLikeSnap, overlayState: null }), 'posix-handoff');
  assert.equal(ovProjectDisplayName({ projectId: 'p-unc', snapshot: pathLikeSnap, overlayState: null }), 'unc-app');
  assert.equal(ovProjectDisplayName({ projectId: 'p_root_123456', snapshot: pathLikeSnap, overlayState: null }), 'Project 123456');

  // Execute the built lib/client.js factory directly and exercise all 5 renderInBodyPortal cases.
  execFileSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'pipe' });
  const builtClient = await readFile(join(root, 'lib', 'client.js'), 'utf8');
  let loadedModule = null;
  new Function('window', builtClient)({
    __ModuleLoader__: { load(def) { loadedModule = def; } },
  });
  assert.ok(loadedModule && typeof loadedModule.factory === 'function');

  const reactStub = {
    createElement: () => null,
    useCallback: (fn) => fn,
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useRef: (v) => ({ current: v }),
    useState: (v) => [v, () => {}],
  };
  const fakeNode = { $$typeof: 'node', kind: 'modal' };
  const prevDoc = globalThis.document;
  const prevReactDOM = globalThis.ReactDOM;
  try {
    // 1. require('react-dom') throws and no global ReactDOM -> returns node as-is
    delete globalThis.ReactDOM;
    globalThis.document = { body: { tagName: 'BODY' } };
    const modThrow = loadedModule.factory((m) => {
      if (m === 'react') return reactStub;
      throw new Error(`missing ${m}`);
    });
    assert.strictEqual(modThrow.renderInBodyPortal(fakeNode), fakeNode);

    // 2. react-dom has no createPortal -> returns node as-is
    const modNoFn = loadedModule.factory((m) => (m === 'react' ? reactStub : {}));
    assert.strictEqual(modNoFn.renderInBodyPortal(fakeNode), fakeNode);

    // 3. document or document.body missing -> returns node as-is
    const portalCalls = [];
    const portalMarker = { portal: true };
    const modValid = loadedModule.factory((m) => (
      m === 'react'
        ? reactStub
        : { createPortal: (n, container) => { portalCalls.push([n, container]); return portalMarker; } }
    ));
    delete globalThis.document;
    assert.strictEqual(modValid.renderInBodyPortal(fakeNode), fakeNode);
    globalThis.document = {};
    assert.strictEqual(modValid.renderInBodyPortal(fakeNode), fakeNode);

    // 4. Valid document.body + react-dom createPortal -> portals to document.body
    const fakeBody = { tagName: 'BODY' };
    globalThis.document = { body: fakeBody };
    assert.strictEqual(modValid.renderInBodyPortal(fakeNode), portalMarker);
    assert.equal(portalCalls.length, 1);
    assert.strictEqual(portalCalls[0][0], fakeNode);
    assert.strictEqual(portalCalls[0][1], fakeBody);

    // 5. Fallback to globalThis.ReactDOM.createPortal when require('react-dom') throws
    const globalCalls = [];
    const globalMarker = { globalPortal: true };
    globalThis.ReactDOM = {
      createPortal: (n, container) => { globalCalls.push([n, container]); return globalMarker; },
    };
    assert.strictEqual(modThrow.renderInBodyPortal(fakeNode), globalMarker);
    assert.equal(globalCalls.length, 1);
    assert.strictEqual(globalCalls[0][0], fakeNode);
    assert.strictEqual(globalCalls[0][1], fakeBody);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevReactDOM === undefined) delete globalThis.ReactDOM;
    else globalThis.ReactDOM = prevReactDOM;
  }
});

test('R8 P1-1 & P2-4: snapshot redacts secrets in project names/handoff and disambiguates duplicate project toast labels', () => {
  const now = 1700000000000;
  const snapSecret = buildSnapshotBody({
    records: [],
    extraProjectIds: ['p_sec_111111'],
    projects: new Map([['p_sec_111111', { name: '/clients/ghp_0123456789abcdef', kind: 'git' }]]),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
    latestHandoff: {
      id: 'ho_sec',
      projectId: 'p_sec_111111',
      projectLabel: '/clients/ghp_0123456789abcdef',
      sessionId: 's_sec',
      at: now,
      backfilled: false,
    },
  });
  assert.equal(snapSecret.projects.find((p) => p.projectId === 'p_sec_111111')?.name, '');
  assert.equal(snapSecret.latestHandoff.projectLabel.includes('ghp_'), false);
  assert.equal(snapSecret.latestHandoff.projectLabel, 'Project 111111');

  const snapDup = buildSnapshotBody({
    records: [],
    extraProjectIds: ['p_alpha_aaaa', 'p_beta_bbbb'],
    projects: new Map([
      ['p_alpha_aaaa', { name: '/Alpha/api', kind: 'git' }],
      ['p_beta_bbbb', { name: '/Beta/api', kind: 'git' }],
    ]),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
    latestHandoff: {
      id: 'ho_beta',
      projectId: 'p_beta_bbbb',
      sessionId: 's_beta',
      at: now,
      backfilled: false,
    },
  });
  assert.equal(snapDup.projects.find((p) => p.projectId === 'p_alpha_aaaa')?.name, 'api (Alpha)');
  assert.equal(snapDup.projects.find((p) => p.projectId === 'p_beta_bbbb')?.name, 'api (Beta)');
  assert.equal(snapDup.latestHandoff.projectLabel, 'api (Beta)');
  const toast = ovDetectHandoffToast({ snapshot: snapDup, lastSeenId: null, now });
  assert.equal(toast?.projectName, 'api (Beta)');

  // R9 P1-1, P1-2 & P2-5: snapshot rejects credential-bearing URLs, underscore-suffixed secrets, and prefers persistedName over in-memory name
  const snapR9 = buildSnapshotBody({
    records: [],
    extraProjectIds: ['p_url_111111', 'p_trail_222222', 'p_pers_333333'],
    projects: new Map([
      ['p_url_111111', { name: 'https://alice:fakepass@internal.example/api', kind: 'git' }],
      ['p_trail_222222', { name: 'demo_sk_live_0123456789abcdefghijklmno_backup', kind: 'git' }],
      ['p_pers_333333', { name: 'OtherName', kind: 'git' }],
    ]),
    projectMetaFor: (pid) => (pid === 'p_pers_333333' ? { persistedName: 'PersistedName' } : {}),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
    latestHandoff: {
      id: 'ho_pers',
      projectId: 'p_pers_333333',
      sessionId: 's_pers',
      at: now,
      backfilled: false,
    },
  });
  assert.equal(snapR9.projects.find((p) => p.projectId === 'p_url_111111')?.name, '');
  assert.equal(snapR9.projects.find((p) => p.projectId === 'p_trail_222222')?.name, '');
  assert.equal(snapR9.projects.find((p) => p.projectId === 'p_pers_333333')?.name, 'PersistedName');
  assert.equal(snapR9.latestHandoff.projectLabel, 'PersistedName');

  // R10 P1-1, P1-2 & P1-3: snapshot rejects slash-containing credential, empty-user URL credential, and AIza*_backup
  const snapR10 = buildSnapshotBody({
    records: [],
    extraProjectIds: ['p_slash_111111', 'p_redis_222222', 'p_aiza_333333', 'p_tok_444444'],
    projects: new Map([
      ['p_slash_111111', { name: 'password=abc/def123', kind: 'git' }],
      ['p_redis_222222', { name: 'redis://:fakepass@host', kind: 'git' }],
      ['p_aiza_333333', { name: `demo_AIza${'A'.repeat(35)}_backup`, kind: 'git' }],
      ['p_tok_444444', { name: '_TOKEN=demoSecret', kind: 'git' }],
    ]),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
    latestHandoff: {
      id: 'ho_slash',
      projectId: 'p_slash_111111',
      projectLabel: 'password=abc/def123',
      sessionId: 's_slash',
      at: now,
      backfilled: false,
    },
  });
  assert.equal(snapR10.projects.find((p) => p.projectId === 'p_slash_111111')?.name, '');
  assert.equal(snapR10.projects.find((p) => p.projectId === 'p_redis_222222')?.name, '');
  assert.equal(snapR10.projects.find((p) => p.projectId === 'p_aiza_333333')?.name, '');
  assert.equal(snapR10.projects.find((p) => p.projectId === 'p_tok_444444')?.name, '');
  assert.equal(snapR10.latestHandoff.projectLabel, 'Project 111111');

  // R13 P2-4 & R14 P2-5: server-sanitized POSIX folder names like A:demo (even when persisted name is already A:demo with repoRoot /work/A:demo) must not collapse
  const snapColon = buildSnapshotBody({
    records: [],
    extraProjectIds: ['p_colon_a', 'p_colon_b'],
    projects: new Map([
      ['p_colon_a', { name: 'A:demo', repoRoot: '/work/A:demo', kind: 'git' }],
      ['p_colon_b', { name: '/work/demo', kind: 'git' }],
    ]),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
  });
  assert.equal(snapColon.projects.find((p) => p.projectId === 'p_colon_a')?.name, 'A:demo');
  assert.equal(ovProjectDisplayName({ projectId: 'p_colon_a', snapshot: snapColon, overlayState: { projects: [{ projectId: 'p_colon_a', name: 'A:demo' }, { projectId: 'p_colon_b', name: 'demo' }] } }), 'A:demo');
  assert.equal(ovProjectDisplayName({ projectId: 'p_colon_a', snapshot: snapColon, overlayState: null }), 'A:demo');
  assert.equal(ovProjectDisplayName({ projectId: 'p_colon_b', snapshot: snapColon, overlayState: null }), 'demo');

  // R19 P2-3: buildSnapshotBody consumes input.records once so Map.prototype.values() iterators preserve cwdByPid fallback
  const iterRecs = new Map([
    ['s_iter_1', { id: 's_iter_1', projectId: 'p_iter_alpha', cwd: '/projects/alpha', state: 'idle', updatedAt: now, evidence: [], pendingTools: [], folds: [] }],
  ]);
  const snapIter = buildSnapshotBody({
    records: iterRecs.values(),
    projects: new Map(),
    settings: { ...DEFAULT_SETTINGS },
    capabilities: {},
    now,
    reconciledAt: now,
    eventAt: now,
  });
  assert.equal(snapIter.projects.find((p) => p.projectId === 'p_iter_alpha')?.name, 'alpha');
});
