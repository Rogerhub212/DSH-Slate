// M9: progress checklist (SPEC §2.12, AC-09, AC-32 host side) and the retired goal (§2.9.6, AC-10 unit part).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readdir, readFile, realpath, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { createSlateEngine } from '../index.js';
import {
  checklistSnapshot,
  checklistTextHash,
  checklistWindow,
  cleanItemText,
  createChecklistService,
  parseChecklist,
  resolveManualFile,
} from '../src/checklist.js';
import { ASK_TEXT, askText, sessionLanguage } from '../src/checklist-rpc.js';
import { createRpcDispatcher } from '../src/rpc.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { createSlateStore } from '../src/store.js';
import { sbChecklistGaps, sbChecklistTextHash } from '../src/ui/model.js';
import { ev, fakeHost } from './helpers/session-log.mjs';

const PID = 'p0123456789abcdef';

async function tmp(prefix = 'dsh-slate-ck-') {
  return realpath(await mkdtemp(join(tmpdir(), prefix)));
}

async function hashTree(dir) {
  const out = {};
  const walk = async (d) => {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.isFile()) out[relative(dir, p)] = createHash('sha256').update(await readFile(p)).digest('hex');
    }
  };
  await walk(dir);
  return out;
}

const boxes = (n, doneN) => Array.from({ length: n }, (_, i) => `- [${i < doneN ? 'x' : ' '}] item ${i + 1}`).join('\n');

/* ------------------------------------------------------------------ parsing */

test('parse: only checkboxes count — plain lists, headings, tables and fenced code do not; nesting is flattened', () => {
  const text = [
    '# Plan',
    '- plain item',
    '* [ ]missing space',
    '| - [ ] in a table | x |',
    '- [x] done one',
    '  - [ ] nested open',
    '    + [X] deeper done',
    '```md',
    '- [ ] inside code',
    '```',
    '~~~',
    '- [x] inside tilde code',
    '~~~',
    '* [ ] star item with [a link](https://example.com/x) and ![img](a.png)',
    '1. [ ] ordered list is not a checkbox',
  ].join('\n');
  const r = parseChecklist(text);
  assert.deepEqual(r.items.map((i) => [i.index, i.text, i.done]), [
    [1, 'done one', true],
    [2, 'nested open', false],
    [3, 'deeper done', true],
    [4, 'star item with a link and img', false],
  ]);
  assert.equal(r.fileHasBoxes, true);
  assert.equal(r.truncated, false);
});

test('parse: section runs to the next heading of the same or higher level; missing section', () => {
  const text = ['# A', '- [x] a1', '## Progress', '- [x] p1', '### Sub', '- [ ] p2', '## Other', '- [ ] o1', '# B', '- [ ] b1'].join('\n');
  assert.deepEqual(parseChecklist(text, { section: 'Progress' }).items.map((i) => i.text), ['p1', 'p2']);
  assert.deepEqual(parseChecklist(text, { section: '## progress' }).items.map((i) => i.text), ['p1', 'p2'], 'leading # and case ignored');
  const none = parseChecklist(text, { section: 'Nope' });
  assert.equal(none.sectionFound, false);
  assert.equal(none.items.length, 0);
  assert.equal(none.fileHasBoxes, true);
});

test('parse: ≤ 2000 items (rest counted as truncated), text ≤ 120 chars and redacted', () => {
  const r = parseChecklist(boxes(2105, 10));
  assert.equal(r.items.length, 2000);
  assert.equal(r.total, 2105);
  assert.equal(r.truncated, true);
  assert.equal(Array.from(cleanItemText('长'.repeat(300))).length <= 120, true);
  assert.equal(cleanItemText('rotate key ghp_abcdefghijklmnopqrstuvwxyz0123').includes('ghp_abcdefghijklmnopqrstuvwxyz0123'), false);
});

test('window: 2 checked before the next item + 3 unchecked from it; all done; client gap text inputs', () => {
  const items = parseChecklist(boxes(30, 12)).items;
  const w = checklistWindow(items);
  assert.deepEqual([w.done, w.total, w.next], [12, 30, 13]);
  assert.deepEqual(w.window.map((i) => i.index), [11, 12, 13, 14, 15]);
  assert.deepEqual(sbChecklistGaps({ done: 12, total: 30, next: 13, window: w.window }), { before: 10, beforeAllDone: true, after: 15, afterHasDone: false, allDone: false });

  // Checked items between unchecked ones: the window skips them, "after" notices checked ones.
  const mixed = parseChecklist(['- [x] a', '- [x] b', '- [x] c', '- [ ] d', '- [x] e', '- [ ] f', '- [ ] g', '- [x] h', '- [ ] i'].join('\n')).items;
  const mw = checklistWindow(mixed);
  assert.deepEqual(mw.window.map((i) => i.text), ['b', 'c', 'd', 'f', 'g']);
  assert.deepEqual(sbChecklistGaps({ done: mw.done, total: mw.total, next: mw.next, window: mw.window }), { before: 1, beforeAllDone: true, after: 2, afterHasDone: true, allDone: false });

  const all = checklistWindow(parseChecklist(boxes(7, 7)).items);
  assert.equal(all.next, null);
  assert.deepEqual(all.window.map((i) => i.index), [6, 7]);
  assert.equal(sbChecklistGaps({ done: 7, total: 7, next: null, window: all.window }).allDone, true);

  const start = checklistWindow(parseChecklist(boxes(2, 0)).items);
  assert.deepEqual(start.window.map((i) => i.index), [1, 2], 'fewer than 2 checked / 3 unchecked');
});

test('text hash: Host and Client bundle use the same function', () => {
  for (const s of ['', 'AC-19 Desktop 实测', 'a'.repeat(120), '修复登录态过期后快照 401 😀']) assert.equal(sbChecklistTextHash(s), checklistTextHash(s));
});

/* ------------------------------------------------------------------ finding */

test('find: manual → MAINTENANCE → PROGRESS → SPEC; root before docs/; deeper dirs ignored; case-insensitive; nobox / nofile', async () => {
  const root = await tmp();
  try {
    const svc = createChecklistService();
    const find = (manual = null) => svc.find({ roots: [root], manual });
    assert.deepEqual(await find().then((r) => [r.status, r.file]), ['nofile', null]);

    await mkdir(join(root, 'docs', 'deep'), { recursive: true });
    await writeFile(join(root, 'docs', 'deep', 'PROGRESS.md'), boxes(3, 1));
    assert.equal((await find()).status, 'nofile', 'deeper than docs/ never counts');

    await writeFile(join(root, 'SPEC.md'), '# Spec\nno boxes\n');
    assert.deepEqual(await find().then((r) => [r.status, r.file]), ['nobox', 'SPEC.md'], 'nobox points at the first existing file');

    await writeFile(join(root, 'docs', 'spec.md'), boxes(4, 1));
    assert.deepEqual(await find().then((r) => [r.status, r.file]), ['ok', 'docs/spec.md'], 'docs/ is used; file names case-insensitive');

    await writeFile(join(root, 'docs', 'PROGRESS.md'), boxes(5, 2));
    assert.deepEqual(await find().then((r) => [r.status, r.file]), ['ok', 'docs/PROGRESS.md'], 'PROGRESS before SPEC');

    await writeFile(join(root, 'progress.md'), boxes(6, 3));
    assert.deepEqual(await find().then((r) => [r.status, r.file]), ['ok', 'progress.md'], 'root before docs/');

    await writeFile(join(root, 'MAINTENANCE.md'), 'nothing to check\n');
    assert.deepEqual(await find().then((r) => [r.status, r.file]), ['ok', 'progress.md'], 'a file without boxes is skipped');
    await writeFile(join(root, 'MAINTENANCE.md'), boxes(2, 0));
    assert.deepEqual(await find().then((r) => [r.status, r.file]), ['ok', 'MAINTENANCE.md']);

    // Manual: never falls back.
    await writeFile(join(root, 'plan.md'), '# Plan\n## Next\nprose only\n## Done\n- [x] x\n');
    assert.deepEqual(await find({ file: 'plan.md', section: 'Done' }).then((r) => [r.status, r.file, r.section, r.manual]), ['ok', 'plan.md', 'Done', true]);
    assert.deepEqual(await find({ file: 'plan.md', section: 'Next' }).then((r) => [r.status, r.file]), ['nosection', 'plan.md']);
    await writeFile(join(root, 'empty.md'), 'prose\n');
    assert.deepEqual(await find({ file: 'empty.md' }).then((r) => [r.status, r.file]), ['nobox', 'empty.md']);
    await rm(join(root, 'empty.md'));
    assert.equal((await find({ file: 'empty.md' })).status, 'nofile', 'a vanished manual file does not fall back');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('find: the main worktree root first, then a linked worktree; results cache by (mtimeMs, size)', async () => {
  const base = await tmp();
  try {
    const main = join(base, 'main');
    const wt = join(base, 'wt');
    await mkdir(main);
    await mkdir(wt);
    let reads = 0;
    const { readChecklistFile } = await import('../src/checklist.js');
    const svc = createChecklistService({ readFile: async (abs) => { reads += 1; return readChecklistFile(abs); } });
    await writeFile(join(wt, 'PROGRESS.md'), boxes(3, 1));
    assert.deepEqual(await svc.find({ roots: [main, wt] }).then((r) => [r.status, r.root === wt]), ['ok', true], 'worktree when the main root has none');
    await writeFile(join(main, 'PROGRESS.md'), boxes(4, 2));
    assert.deepEqual(await svc.find({ roots: [main, wt] }).then((r) => [r.status, r.root === main]), ['ok', true], 'main root wins');
    const before = reads;
    await svc.find({ roots: [main, wt] });
    assert.equal(reads, before, 'unchanged fingerprint → no re-read');
    // Same size as before, and on Windows the two writes can share one mtime: push the
    // mtime forward so the (mtimeMs, size) fingerprint really changes.
    await writeFile(join(main, 'PROGRESS.md'), boxes(4, 3));
    const later = new Date(Date.now() + 10_000);
    await utimes(join(main, 'PROGRESS.md'), later, later);
    const r = await svc.find({ roots: [main, wt] });
    assert.equal(reads, before + 1);
    assert.equal(checklistWindow(r.items).done, 3);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('refresh: stamp fast path — unchanged stamps re-read nothing; edits, new files, renames and a new docs/ are picked up', async () => {
  const root = await tmp();
  try {
    const { readChecklistFile } = await import('../src/checklist.js');
    let reads = 0;
    const svc = createChecklistService({ readFile: async (abs) => { reads += 1; return readChecklistFile(abs); } });
    const input = { roots: [root] };
    const tick = () => new Promise((r) => setTimeout(r, 15));
    assert.equal(await svc.refresh('p1', input), true, 'first lookup');
    assert.equal(svc.get('p1').status, 'nofile');
    assert.equal(await svc.refresh('p1', input), false, 'nothing changed');
    await tick();
    await writeFile(join(root, 'SPEC.md'), 'prose only\n');
    assert.equal(await svc.refresh('p1', input), true, 'a new file in the root');
    assert.deepEqual([svc.get('p1').status, svc.get('p1').file], ['nobox', 'SPEC.md']);
    const r0 = reads;
    assert.equal(await svc.refresh('p1', input), false);
    assert.equal(reads, r0, 'unchanged → no read');
    await tick();
    await writeFile(join(root, 'SPEC.md'), '- [x] a\n- [ ] b\n');
    assert.equal(await svc.refresh('p1', input), true, 'the nobox file gained checkboxes');
    assert.deepEqual([svc.get('p1').status, checklistWindow(svc.get('p1').items).done], ['ok', 1]);
    await tick();
    await mkdir(join(root, 'docs'));
    await writeFile(join(root, 'docs', 'PROGRESS.md'), '- [ ] p\n');
    assert.equal(await svc.refresh('p1', input), true, 'a new docs/ with a higher-priority file');
    assert.equal(svc.get('p1').file, 'docs/PROGRESS.md');
    await tick();
    const { rename } = await import('node:fs/promises');
    await rename(join(root, 'docs', 'PROGRESS.md'), join(root, 'docs', 'old.md'));
    assert.equal(await svc.refresh('p1', input), true, 'a rename inside docs/');
    assert.equal(svc.get('p1').file, 'SPEC.md');
    assert.equal(await svc.refresh('p1', { roots: [root], manual: { file: 'docs/old.md' } }), true, 'a new manual source is a new lookup');
    assert.equal(svc.get('p1').file, 'docs/old.md');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('manual path validation (AC-09): .., absolute, symlink escape, non-.md, missing, too deep are refused', async () => {
  const base = await tmp();
  try {
    const root = join(base, 'proj');
    await mkdir(join(root, 'docs', 'sub'), { recursive: true });
    await writeFile(join(root, 'ok.md'), '- [ ] a');
    await writeFile(join(root, 'docs', 'ok.md'), '- [ ] a');
    await writeFile(join(root, 'docs', 'sub', 'deep.md'), '- [ ] a');
    await writeFile(join(root, 'notes.txt'), '- [ ] a');
    await writeFile(join(base, 'outside.md'), '- [ ] a');
    await symlink(join(base, 'outside.md'), join(root, 'link.md'));
    await symlink(join(base), join(root, 'docs', 'escape'));
    assert.equal((await resolveManualFile(root, 'ok.md')).rel, 'ok.md');
    assert.equal((await resolveManualFile(root, './docs/ok.md')).rel, 'docs/ok.md');
    assert.equal((await resolveManualFile(root, 'docs\\ok.md')).rel, 'docs/ok.md');
    for (const bad of ['../outside.md', 'docs/../../outside.md', join(root, 'ok.md'), '/etc/hosts.md', 'C:\\x.md', '~/x.md', 'link.md', 'docs/escape/outside.md', 'notes.txt', 'missing.md', 'docs/sub/deep.md', 'src/ok.md', '', 'docs', 'a'.repeat(250) + '.md']) {
      await assert.rejects(() => resolveManualFile(root, bad), { code: 'slate/invalid-file' }, bad);
    }
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});

test('snapshot field: window, hint only until shown / turned off, dispatched flag', () => {
  const items = parseChecklist(boxes(30, 12)).items;
  const ok = checklistSnapshot({ status: 'ok', file: 'PROGRESS.md', section: null, manual: false, items, truncated: false }, { dispatched: (it) => it.index === 14 });
  assert.deepEqual([ok.status, ok.done, ok.total, ok.next, ok.hint], ['ok', 12, 30, 13, null]);
  assert.deepEqual(ok.window.map((w) => [w.index, w.done, w.dispatched]), [[11, true, false], [12, true, false], [13, false, false], [14, false, true], [15, false, false]]);
  const nobox = { status: 'nobox', file: 'SPEC.md', items: [] };
  assert.equal(checklistSnapshot(nobox).hint, 'nobox');
  assert.equal(checklistSnapshot(nobox, { hintsShown: ['nobox'] }).hint, null);
  assert.equal(checklistSnapshot(nobox, { hintsOff: ['nobox'] }).hint, null);
  assert.equal(checklistSnapshot(nobox, { hintsOff: ['nofile'] }).hint, 'nobox', 'each kind is separate');
  assert.equal(checklistSnapshot(null), null);
});

/* ------------------------------------------------------------------ store (AC-09) */

test('store: checklist source survives a restart; ≥ 50 concurrent writers lose nothing; stale revision conflicts', async () => {
  const home = await tmp();
  try {
    const a = createSlateStore({ dshHome: home });
    const saved = await a.setChecklistSource(PID, { file: 'docs/plan.md', section: '进度清单' }, { name: 'demo', kind: 'git' });
    assert.deepEqual([saved.checklist.file, saved.checklist.section, saved.revision], ['docs/plan.md', '进度清单', 1]);
    const restarted = createSlateStore({ dshHome: home });
    assert.equal((await restarted.readProject(PID)).checklist.file, 'docs/plan.md', 'restart keeps the source');

    // Two windows on the same revision: one wins, the other gets slate/conflict.
    const results = await Promise.allSettled([
      a.setChecklistSource(PID, { file: 'A.md' }, { expectedRevision: 1 }),
      restarted.setChecklistSource(PID, { file: 'B.md' }, { expectedRevision: 1 }),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'slate/conflict');

    // 60 writers across 3 store instances (separate in-process queues → the file lock serializes).
    const stores = [a, restarted, createSlateStore({ dshHome: home })];
    const start = (await a.readProject(PID)).revision;
    await Promise.all(Array.from({ length: 60 }, (_, i) => stores[i % 3].setChecklistSource(PID, { file: `f${i}.md` })));
    const end = await a.readProject(PID);
    assert.equal(end.revision, start + 60, 'every write landed (no lost update)');
    assert.match(end.checklist.file, /^f\d+\.md$/);

    const cleared = await a.clearChecklistSource(PID, { expectedRevision: end.revision });
    assert.equal(cleared.checklist, null);
    const files = await readdir(join(home, 'storages', 'dsh-slate', 'v3', 'state', 'projects'));
    assert.deepEqual(files.filter((f) => f.endsWith('.tmp') || f.endsWith('.lock')), [], 'no temp or lock files left');
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('store: hints shown / off per kind, reset; M1 files without the new fields still read', async () => {
  const home = await tmp();
  try {
    const s = createSlateStore({ dshHome: home });
    await s.setChecklistHint(PID, 'nofile', 'shown');
    await s.setChecklistHint(PID, 'nobox', 'off');
    const again = await s.setChecklistHint(PID, 'nobox', 'off');
    assert.deepEqual([again.hintsShown, again.hintsOff, again.revision], [['nofile'], ['nobox'], 2], 'repeat is not rewritten');
    await assert.rejects(() => s.setChecklistHint(PID, 'other', 'off'), { code: 'slate/invalid-params' });
    const reset = await s.setChecklistHint(PID, null, 'resetAll');
    assert.deepEqual([reset.hintsShown, reset.hintsOff], [[], []]);
    const legacyM1 = join(home, 'storages', 'dsh-slate', 'v3', 'state', 'projects', 'pffffffffffffffff.json');
    await writeFile(legacyM1, JSON.stringify({ schemaVersion: 3, projectId: 'pffffffffffffffff', name: 'old', kind: 'git', aliases: [], goal: null, migratedFrom: [], revision: 4 }));
    const old = await s.readProject('pffffffffffffffff');
    assert.deepEqual([old.checklist, old.hintsOff, old.hintsShown, old.revision], [null, [], [], 4]);
    assert.deepEqual(await s.listProjectIds(), [PID, 'pffffffffffffffff']);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------------ retired goal (AC-10 unit part) */

test('retired goal (§2.9.6): kept in the v3 file, never shown or exported; setGoal is gone', async () => {
  const home = await tmp();
  try {
    const s = createSlateStore({ dshHome: home });
    await s.mutateProject(PID, () => ({ name: 'demo', kind: 'git', goal: { text: 'Ship it from /Users/someone/repo', criteria: ['tests green', 'see /Users/someone/x'], source: 'legacy', updatedAt: null } }));
    await s.setChecklistSource('pfedcba9876543210', { file: 'PROGRESS.md' }, { name: 'nogoal' });
    const rpc = createRpcDispatcher({ store: s });
    assert.equal((await rpc('setGoal', { projectId: PID, text: 'x' })).error.code, 'slate/unknown-endpoint');
    assert.equal((await rpc('clearGoal', { projectId: PID })).error.code, 'slate/unknown-endpoint');
    assert.equal((await s.readProject(PID)).goal.text.startsWith('Ship it'), true, 'the goal itself is never deleted');
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------------ RPC on the engine */

async function withProject(fn, { settings = {} } = {}) {
  const home = await tmp('dsh-slate-ck-eng-');
  const repo = join(home, 'repos', 'App');
  await mkdir(join(repo, 'docs'), { recursive: true });
  const a = { id: 'session-a', header: { cwd: repo } };
  const b = { id: 'session-b', header: { cwd: repo } };
  const host = fakeHost({
    live: [a, b],
    workspaces: [{ id: 'w', path: repo, sessionIds: ['session-a', 'session-b'] }],
    list: [a, b].map((s) => ({ sessionId: s.id, updatedAt: Date.now(), cwd: repo, projections: { values: { title: s.id } } })),
  });
  const current = { ...DEFAULT_SETTINGS, ...settings };
  const engine = createSlateEngine(host.ctx, {
    getSettings: () => current,
    dshHome: home,
    git: async (cwd, args) => (args[0] === 'rev-parse' ? { stdout: `${repo}\n${repo}/.git`, error: null } : { stdout: '', error: 'failed' }),
    branchOf: async () => ({ branch: 'main' }),
  });
  try {
    await engine.reconciler.run();
    const rpc = createRpcDispatcher({ store: engine.store, getSnapshot: () => engine.hub.current(), extraEndpoints: engine.endpoints });
    const pid = engine.hub.current().projects.find((p) => p.kind !== 'unassigned').projectId;
    const project = () => engine.hub.current().projects.find((p) => p.projectId === pid);
    return await fn({ engine, host, rpc, repo, home, pid, project, a, b, settings: current });
  } finally {
    engine.dispose();
    await rm(home, { recursive: true, force: true });
  }
}

test('RPC: hints → setChecklistSource / clear / setChecklistHint; project files never change (AC-09, AC-32)', async () => {
  await withProject(async ({ rpc, repo, pid, project, engine }) => {
    assert.deepEqual([project().checklist.status, project().checklist.hint], ['nofile', 'nofile']);
    await writeFile(join(repo, 'SPEC.md'), '# Spec\n## 进度\n- [x] a\n- [ ] b\n- [ ] c\n');
    await engine.reconciler.run();
    assert.deepEqual([project().checklist.status, project().checklist.file], ['ok', 'SPEC.md']);
    await writeFile(join(repo, 'docs', 'plan.md'), '# Plan\nprose\n');
    const before = await hashTree(repo);

    for (const bad of ['../x.md', '/etc/passwd', 'docs/none.md', 'SPEC.txt']) {
      assert.equal((await rpc('setChecklistSource', { projectId: pid, file: bad, revision: project().revision })).error.code, 'slate/invalid-file', bad);
    }
    assert.equal((await rpc('setChecklistSource', { projectId: 'p0000000000000000', file: 'SPEC.md' })).error.code, 'slate/invalid-project');
    const set = await rpc('setChecklistSource', { projectId: pid, file: 'docs/plan.md', revision: project().revision });
    assert.equal(set.ok, true, JSON.stringify(set));
    assert.deepEqual([project().checklist.status, project().checklist.file, project().checklist.manual, project().checklist.hint], ['nobox', 'docs/plan.md', true, 'nobox']);
    const stale = await rpc('setChecklistSource', { projectId: pid, file: 'SPEC.md', revision: 0 });
    assert.equal(stale.error.code, 'slate/conflict');

    const sec = await rpc('setChecklistSource', { projectId: pid, file: 'SPEC.md', section: '## 不存在', revision: project().revision });
    assert.equal(sec.ok, true);
    assert.deepEqual([project().checklist.status, project().checklist.section, project().checklist.hint], ['nosection', '不存在', 'nosection']);
    await rpc('setChecklistHint', { projectId: pid, kind: 'nosection', action: 'off' });
    assert.equal(project().checklist.hint, null, '"不再提示" hides the hint');
    await rpc('setChecklistSource', { projectId: pid, file: 'SPEC.md', section: '进度', revision: project().revision });
    assert.deepEqual([project().checklist.status, project().checklist.done, project().checklist.total, project().checklist.next], ['ok', 1, 3, 2]);
    const full = await rpc('getChecklist', { projectId: pid });
    assert.deepEqual(full.value.items.map((i) => i.text), ['a', 'b', 'c']);

    const listed = await rpc('listChecklistSources', {});
    assert.deepEqual(listed.value.map((x) => [x.projectId, x.file, x.section]), [[pid, 'SPEC.md', '进度']]);
    await rpc('clearChecklistSource', { projectId: pid, revision: project().revision });
    assert.deepEqual([project().checklist.file, project().checklist.manual], ['SPEC.md', false], 'back to the default order');
    assert.deepEqual((await rpc('resetChecklistHints', {})).value, { reset: 1 });
    assert.deepEqual(await hashTree(repo), before, 'Slate never wrote a project file');
  });
});

test('settings page (M10) contract: manual list fields, clear with revision, "restore all hints" over every snapshot project', async () => {
  await withProject(async ({ rpc, repo, pid, project, engine }) => {
    await writeFile(join(repo, 'plan.md'), '# Plan\n## Next\n- [ ] a\n');
    await rpc('setChecklistSource', { projectId: pid, file: 'plan.md', section: 'Next', revision: project().revision });
    await rpc('setChecklistHint', { projectId: pid, kind: 'nofile', action: 'off' });
    // M10 SlateBoardCard: projects.filter(p => p.checklist.manual && p.checklist.file), row uses file / section.
    const manual = engine.hub.current().projects.filter((p) => p?.checklist?.manual === true && p.checklist.file);
    assert.deepEqual(manual.map((p) => [p.projectId, p.checklist.file, p.checklist.section, Number.isInteger(p.revision)]), [[pid, 'plan.md', 'Next', true]]);
    // Its restore loop: setChecklistHint { kind: null, action: 'resetAll' } for every snapshot project.
    // The snapshot lists the unassigned project whenever a session has no project.
    const ids = [...new Set([...engine.hub.current().projects.map((p) => p.projectId), 'unassigned'])];
    for (const id of ids) {
      const r = await rpc('setChecklistHint', { projectId: id, kind: null, action: 'resetAll' });
      assert.equal(r.ok, true, `${id}: ${JSON.stringify(r)}`);
    }
    assert.equal((await rpc('setChecklistHint', { projectId: 'unassigned', kind: 'nofile', action: 'off' })).error.code, 'slate/invalid-project', 'only resetAll is a no-op');
    assert.deepEqual((await engine.store.readProject(pid)).hintsOff, []);
    // Its clear button: clearChecklistSource { projectId, revision }.
    const p0 = engine.hub.current().projects.find((p) => p.projectId === pid);
    assert.equal((await rpc('clearChecklistSource', { projectId: pid, revision: p0.revision })).ok, true);
    assert.equal(engine.hub.current().projects.find((p) => p.projectId === pid).checklist.manual, false);
  });
});

test('RPC askChecklist: fixed text (zh / en by session language), idle → prompt, busy → board / send / spawn', async () => {
  for (const action of ['board', 'send', 'spawn']) {
    await withProject(async ({ rpc, repo, pid, engine, host, a, b }) => {
      await writeFile(join(repo, 'PROGRESS.md'), '# Progress\nnothing yet\n');
      await engine.reconciler.run();
      // session-a is idle with an English first message; session-b is running.
      engine.index.get('session-a').firstUserText = 'Please fix the login bug';
      for (const e of [ev.turnStart()]) engine.tracker.handleEvent(b, e);

      const idle = await rpc('askChecklist', { projectId: pid, sessionId: 'session-a', kind: 'organize' });
      assert.equal(idle.ok, true, JSON.stringify(idle));
      assert.deepEqual(idle.value, { delivery: 'prompted', sessionId: 'session-a' });
      const sent = host.state.invokes.filter((r) => r.method === 'prompt').at(-1).args.request;
      assert.equal(sent.sessionId, 'session-a');
      assert.equal(sent.content[0].text, ASK_TEXT.en.organize.replace('{file}', 'PROGRESS.md'), 'text is exactly the fixed requirement');
      assert.equal(engine.hub.current().projects.find((p) => p.projectId === pid).checklist.hint, null, 'clicking a button marks the hint shown');

      const n = host.state.invokes.length;
      const busy = await rpc('askChecklist', { projectId: pid, sessionId: 'session-b', kind: 'create', locale: 'zh' });
      assert.equal(busy.ok, true, JSON.stringify(busy));
      if (action === 'board') {
        assert.deepEqual(busy.value, { delivery: 'board' });
        assert.equal(host.state.invokes.length, n, 'board: nothing sent');
      } else if (action === 'send') {
        // No agent for session-b in this process: falls back to a queued prompt.
        assert.equal(busy.value.delivery, 'queued');
        const req = host.state.invokes.filter((r) => r.method === 'prompt').at(-1).args.request;
        assert.deepEqual([req.sessionId, req.mode, req.content[0].text], ['session-b', 'queue', ASK_TEXT.zh.create]);
      } else {
        assert.deepEqual(busy.value, { delivery: 'spawned', sessionId: 'session-created-1' });
        assert.equal(host.state.invokes.filter((r) => r.method === 'create').length, 1);
      }
      assert.equal((await rpc('askChecklist', { projectId: pid, sessionId: 'session-zzz', kind: 'create' })).error.code, 'slate/session-not-found');
      assert.equal((await rpc('askChecklist', { projectId: pid, sessionId: 'session-a', kind: 'rewrite' })).error.code, 'slate/invalid-params');
      void a;
    }, { settings: { otherSessionAction: action } });
  }
  assert.equal(sessionLanguage({ firstUserText: '修一下' }), 'zh');
  assert.equal(sessionLanguage({ firstUserText: 'fix it', lastUserText: '再试一次' }), 'zh', 'latest message wins');
  assert.equal(askText('organize', 'zh', 'SPEC.md'), '请整理 SPEC.md：在文件顶部加一节「进度清单」，把文中现有的里程碑和待办转成复选框（`- [ ]` 未做、`- [x]` 已做），已经完成的打勾。原有内容一字不删、不改，只在顶部新增这一节。');
});

test('RPC dispatchSession with checklistItem: new session, renamed to the item, lineage → "dispatched" until it finishes', async () => {
  await withProject(async ({ rpc, repo, pid, engine, host, project }) => {
    await writeFile(join(repo, 'PROGRESS.md'), '- [x] one\n- [ ] two: AC-19 Desktop 实测 with a title that is longer than forty characters\n- [ ] three\n');
    await engine.reconciler.run();
    const item = project().checklist.window.find((w) => !w.done);
    const payload = { projectId: pid, brief: `完成 PROGRESS.md 第 ${item.index} 项「${item.text}」。做完跑相关验证，再勾选这一项。`, checklistItem: { file: 'PROGRESS.md', index: item.index, textHash: checklistTextHash(item.text) } };
    assert.equal((await rpc('dispatchSession', { ...payload, checklistItem: { ...payload.checklistItem, textHash: '00000000' } })).error.code, 'slate/checklist-changed');
    assert.equal((await rpc('dispatchSession', { ...payload, checklistItem: { ...payload.checklistItem, index: 1 } })).error.code, 'slate/checklist-changed', 'a checked item is refused');
    assert.equal((await rpc('dispatchSession', { ...payload, targetSessionId: 'session-a' })).error.code, 'slate/invalid-params');
    const out = await rpc('dispatchSession', payload);
    assert.equal(out.ok, true, JSON.stringify(out));
    assert.equal(out.value.sessionId, 'session-created-1');
    const rename = host.state.invokes.find((r) => r.method === 'rename');
    assert.deepEqual(rename.args.request, { sessionId: 'session-created-1', title: Array.from(item.text).slice(0, 40).join('').trim() });
    // One writer: M8's remind/store.js, schema { version: 1, edges }.
    const lineage = JSON.parse(await readFile(engine.remindStore.paths.lineage, 'utf8'));
    assert.equal(lineage.version, 1);
    assert.deepEqual([lineage.edges[0].child, lineage.edges[0].parent, lineage.edges[0].kind], ['session-created-1', null, 'checklist']);
    assert.deepEqual(lineage.edges[0].checklist, { projectId: pid, file: 'PROGRESS.md', index: 2, textHash: checklistTextHash(item.text), ordinal: 1 });
    // 清单对账 (M8) reads the recognised checklist file through checklistFileOf.
    assert.equal(engine.checklistFileOf(pid), 'PROGRESS.md');
    engine.hub.flushNow();
    assert.equal(project().checklist.window.find((w) => w.index === 2).dispatched, true, 'shown as dispatched');
    assert.equal(project().checklist.window.find((w) => w.index === 3).dispatched, false);
    assert.equal((await rpc('getChecklist', { projectId: pid })).value.items[1].dispatched, true);

    // The child session runs, then finishes: the tag goes away.
    const child = { id: 'session-created-1', header: { cwd: repo } };
    host.liveMap.set(child.id, child);
    engine.tracker.handleEvent(child, ev.turnStart());
    engine.hub.flushNow();
    assert.equal(project().checklist.window.find((w) => w.index === 2).dispatched, true);
    engine.tracker.handleEvent(child, ev.turnEnd());
    engine.hub.markDirty();
    engine.hub.flushNow();
    assert.equal(project().checklist.window.find((w) => w.index === 2).dispatched, false, 'finished → tag removed');
  });
});

test('X19: only src/store.js writes files; checklist code has no fs write calls', async () => {
  const src = new URL('../src/', import.meta.url);
  const WRITE = /\b(?:writeFile|appendFile|writeFileSync|appendFileSync|createWriteStream|rename|renameSync|unlink|unlinkSync|rm|rmSync|mkdir|mkdirSync|copyFile|truncate|symlink|chmod|utimes)\s*\(|open\([^)]*['"](?:w|a|r\+|wx|ax)['"]/;
  const offenders = [];
  const walk = async (dir) => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const url = new URL(e.name + (e.isDirectory() ? '/' : ''), dir);
      if (e.isDirectory()) await walk(url);
      else if (e.name.endsWith('.js')) {
        const rel = url.pathname.slice(src.pathname.length);
        if (rel === 'store.js' || rel === 'remind/store.js' || rel === 'rules/store.js' || rel === 'learn/store.js' || rel === 'docs/repo-docs.js') continue;
        const text = await readFile(url, 'utf8');
        if (WRITE.test(text)) offenders.push(rel);
      }
    }
  };
  await walk(src);
  assert.deepEqual(offenders, []);
  assert.ok((await stat(new URL('../src/checklist.js', import.meta.url))).isFile());
});

test('RPC askChecklist (M12): busy + send with the agent in this process → one queued inject() notice, no prompt (§2.12.5)', async () => {
  await withProject(async ({ rpc, repo, pid, engine, host, b }) => {
    await writeFile(join(repo, 'PROGRESS.md'), '# Progress\nnothing yet\n');
    await engine.reconciler.run();
    const injected = [];
    const agent = { status: 'running', inject: (m) => injected.push(m), followup: () => assert.fail('never wakes') };
    // The fake ctx reads services from a closed-over map; give it an `agents` service.
    const get = host.ctx.get;
    host.ctx.get = (name) => (name === 'agents' ? { get: (id) => (id === 'session-b' ? agent : undefined) } : get(name));
    engine.tracker.handleEvent(b, ev.turnStart());
    const n = host.state.invokes.length;
    const busy = await rpc('askChecklist', { projectId: pid, sessionId: 'session-b', kind: 'create', locale: 'zh' });
    assert.deepEqual(busy.value, { delivery: 'queued', sessionId: 'session-b' });
    assert.equal(host.state.invokes.length, n, 'no session/prompt');
    assert.equal(injected.length, 1);
    const m = injected[0];
    assert.deepEqual([m.role, m.source.kind, m.source.form, m.source.summary, m.content[0].text], ['user', 'dsh-slate', 'notice', 'Slate · 进度清单', ASK_TEXT.zh.create]);
  }, { settings: { otherSessionAction: 'send' } });
});
