// SPEC §4.9.1: floating save bar of the settings page (same bar as DSH-Mem0).
// The page is a client-only fragment, so it runs here the way scripts/build.mjs bundles it,
// on a small stand-in for React (state + effects, one level deep).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createTranslator } from '../src/i18n/index.js';

const ROOT = resolve(import.meta.dirname, '..');
const read = (rel) => readFile(join(ROOT, 'src', rel), 'utf8');
const stripEsm = (source) =>
  source
    .replace(/^\s*import\s+[^;]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?=(?:const|let|var|function|async\s+function|class)\b)/gm, '');
const PAGE_SOURCE = (await Promise.all(['settings.js', 'settings-page.js'].map(read))).map(stripEsm).join('\n');

const h = (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) });
const tick = () => new Promise((done) => setImmediate(done));

/** Mount the page over a fake `configForms` form; `mutate` answers each save. */
function mount({ locale = 'en', value = {}, writable = true, mutate = async () => true } = {}) {
  const hooks = [];
  let at = 0;
  let changed = false;
  let queue = [];
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const React = {
    useState(init) {
      const i = at++;
      if (!hooks[i]) {
        const hook = { value: typeof init === 'function' ? init() : init };
        hook.set = (next) => {
          const to = typeof next === 'function' ? next(hook.value) : next;
          if (!Object.is(to, hook.value)) {
            hook.value = to;
            changed = true;
          }
        };
        hooks[i] = hook;
      }
      return [hooks[i].value, hooks[i].set];
    },
    useMemo(fn, deps) {
      const i = at++;
      if (!hooks[i] || !same(hooks[i].deps, deps)) hooks[i] = { value: fn(), deps };
      return hooks[i].value;
    },
    useEffect(fn, deps) {
      const i = at++;
      if (hooks[i] && same(hooks[i].deps, deps)) return;
      const previous = hooks[i];
      hooks[i] = { deps };
      queue.push(() => {
        previous?.cleanup?.();
        hooks[i].cleanup = fn();
      });
    },
  };
  const calls = [];
  const form = {
    getSnapshot: () => ({ status: 'ready', value, writable, revision: 7 }),
    subscribe: () => () => {},
    mutate: (ops, revision) => {
      calls.push({ ops, revision });
      return mutate(ops);
    },
  };
  const feed = { getState: () => ({ snapshot: null }), subscribe: () => () => {} };
  const { SlateSettingsPage, SlateSaveBar } = new Function(
    'React', 'h', 'SLATE_I18N', 'useDockLocale', 'useDockReducedMotion',
    `${PAGE_SOURCE}\nreturn { SlateSettingsPage, SlateSaveBar };`
  )(React, h, { createTranslator }, () => locale, () => true);
  const props = { ctx: { configForms: { get: () => form } }, feed, callRpc: async () => ({}), api: {}, openSession: () => {} };
  const render = () => {
    let tree;
    for (let i = 0; i < 20; i += 1) {
      changed = false;
      at = 0;
      tree = SlateSettingsPage(props);
      const run = queue;
      queue = [];
      for (const effect of run) effect();
      if (!changed) return tree;
    }
    throw new Error('the page never settles');
  };
  const find = (node, match) => {
    if (!node || typeof node !== 'object') return null;
    if (match(node)) return node;
    for (const child of node.children || []) {
      const hit = find(child, match);
      if (hit) return hit;
    }
    return null;
  };
  const text = (node) => (node && typeof node === 'object' ? node.children.map(text).join('') : String(node ?? ''));
  const part = (name) => find(render(), (n) => typeof n.type === 'function' && n.type.name === name);
  const bar = () => SlateSaveBar(part('SlateSaveBar').props);
  const inBar = (attr) => find(bar(), (n) => n.props[attr] === 'true');
  return {
    calls,
    part,
    bar,
    inBar,
    text,
    actions: () => find(render(), (n) => n.props?.className === 'slate-actions'),
    reset: () => find(render(), (n) => n.props?.['data-slate-reset'] === 'true'),
    page: () => render(),
    /** One change in each card: status bar, 边聊边记 (决策模型). */
    editAll() {
      find(render(), (n) => n.type?.name === 'SlateToggle' && !n.props.hint).props.onChange(false);
      const ledger = part('SlateLedgerCard').props;
      ledger.setD({ ...ledger.ddraft, learnDecisionModel: 'decision-1' });
    },
    drafts() {
      return {
        dock: find(render(), (n) => n.type?.name === 'SlateToggle' && !n.props.hint).props.checked,
        decision: part('SlateLedgerCard').props.ddraft.learnDecisionModel,
      };
    },
    unmount() {
      for (const hook of hooks) hook?.cleanup?.();
    },
  };
}

test('save bar: hidden while nothing changed, shown on a change in any card', () => {
  assert.equal(mount().bar(), null);
  const edits = {
    dock: (p) => p.part('SlateToggle').props.onChange(false),
    decision: (p) => p.part('SlateLedgerCard').props.setD({ ...p.part('SlateLedgerCard').props.ddraft, learnDecisionModel: 'decision-1' }),
  };
  for (const [name, edit] of Object.entries(edits)) {
    const p = mount();
    edit(p);
    assert.equal(p.bar()?.props['data-slate-savebar'], 'warn', name);
    assert.equal(p.bar().props.role, 'status');
    assert.deepEqual([p.inBar('data-slate-discard').type, p.inBar('data-slate-save').type], ['button', 'button']);
  }
});

test('save bar: wording is DSH-Mem0’s in both languages', () => {
  for (const [locale, words] of Object.entries({ zh: '有未保存的修改放弃保存设置', en: 'Unsaved changesDiscardSave settings' })) {
    const p = mount({ locale });
    p.editAll();
    assert.equal(p.text(p.bar()), words);
  }
});

test('save bar: Discard restores the saved values without saving', () => {
  const p = mount({ value: { dockEnabled: true } });
  const before = p.drafts();
  p.editAll();
  assert.deepEqual(p.drafts(), { dock: false, decision: 'decision-1' });
  p.inBar('data-slate-discard').props.onClick();
  assert.deepEqual(p.drafts(), before);
  assert.equal(p.bar(), null);
  assert.deepEqual(p.calls, []);
});

test('save bar: Save writes once, shows saving then saved, and goes away by itself', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let accept;
  const p = mount({ mutate: () => new Promise((done) => { accept = done; }) });
  p.editAll();
  p.inBar('data-slate-save').props.onClick();
  assert.equal(p.text(p.inBar('data-slate-save')), 'Saving…');
  assert.equal(p.inBar('data-slate-save').props.disabled, true);
  assert.equal(p.inBar('data-slate-discard').props.disabled, true, 'no discard while the save is on its way');
  accept(true);
  await tick();
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0].revision, 7);
  assert.deepEqual(p.calls[0].ops.map((op) => op.path[0]).sort(), ['dockEnabled', 'learnDecisionModel']);
  assert.equal(p.bar().props['data-slate-savebar'], 'ok');
  assert.equal(p.text(p.bar()), 'Saved', 'no buttons left');
  t.mock.timers.tick(2600);
  assert.equal(p.bar(), null);
});

test('save: stored keys of the removed reminder card are unset with the first save; the page has no reminder card', async () => {
  const p = mount({ value: { refreshSeconds: 60, remindEnabled: true, remindLevel: 'active', remindTypes: { failing: true }, remindWakeMax: 9 } });
  assert.equal(p.part('SlateRemindCard'), null, 'no 「提醒模型」 card');
  assert.equal(/提醒模型|Remind the model|remindLevel/.test(p.text(p.page())), false);
  p.part('SlateToggle').props.onChange(false);
  p.inBar('data-slate-save').props.onClick();
  await tick();
  assert.equal(p.calls.length, 1);
  assert.deepEqual(p.calls[0].ops, [
    { op: 'set', path: ['dockEnabled'], value: false },
    { op: 'unset', path: ['remindEnabled'] },
    { op: 'unset', path: ['remindLevel'] },
    { op: 'unset', path: ['remindTypes'] },
    { op: 'unset', path: ['remindWakeMax'] },
    { op: 'unset', path: ['refreshSeconds'] },
  ]);
  p.unmount();
});

test('save: old rule-learning keys are ignored, unset with the first save, and the page has no rule-learning card', async () => {
  const p = mount({ value: { refreshSeconds: 60, learnEnabled: true, learnFrequency: 'weekly', learnMonthlyCap: 5, learnDecisionModel: 'decision-1' } });
  assert.equal(p.part('SlateLearnCard'), null);
  assert.equal(p.part('SlateAssistDialog'), null);
  assert.equal(/整理频率|现在整理|Slate 学到了什么|先不用学到的规则/.test(p.text(p.page())), false);
  assert.equal(p.part('SlateLedgerCard').props.ddraft.learnDecisionModel, 'decision-1', '决策模型 is read back');
  p.part('SlateToggle').props.onChange(false);
  p.inBar('data-slate-save').props.onClick();
  await tick();
  assert.deepEqual(p.calls[0].ops, [
    { op: 'set', path: ['dockEnabled'], value: false },
    { op: 'unset', path: ['learnEnabled'] },
    { op: 'unset', path: ['learnFrequency'] },
    { op: 'unset', path: ['learnMonthlyCap'] },
    { op: 'unset', path: ['refreshSeconds'] },
  ]);
  p.unmount();
});

test('边聊边记 card: only the switch and 决策模型; the switch writes at once, an emptied field is unset', async () => {
  for (const [locale, desc] of [['zh', '边聊边记用哪个模型判断约定和待办；不填就用默认模型。'], ['en', 'The model Note as you chat uses to judge agreements and todos; leave it empty to use the default model.']]) {
    const p = mount({ locale, value: { learnDecisionModel: 'decision-1', learnDecisionBaseUrl: 'https://api.example.com/v1' } });
    const card = p.part('SlateLedgerCard');
    const tree = card.type(card.props);
    const kids = tree.children.filter((n) => typeof n === 'object');
    assert.equal(kids[0].children[0].children[0], locale === 'zh' ? '边聊边记' : 'Note as you chat');
    assert.equal(kids[0].children[1].type.name, 'SlateSwitch');
    const decision = kids.find((n) => n.props['data-slate-decision-model'] === 'true');
    assert.ok(decision, '决策模型 item');
    assert.ok(p.text(decision).includes(desc));
    assert.equal(kids.filter((n) => n.props.className === 'slate-decision' || n.type?.name === 'SlateSwitch').length, 1, 'one 决策模型 block; the switch sits in the head');
    p.unmount();
  }
  const p = mount({ value: { learnDecisionModel: 'decision-1' } });
  const card = p.part('SlateLedgerCard').props;
  card.setD({ ...card.ddraft, learnDecisionModel: '' });
  p.inBar('data-slate-save').props.onClick();
  await tick();
  assert.deepEqual(p.calls[0].ops, [{ op: 'unset', path: ['learnDecisionModel'] }]);
  p.unmount();
});

test('save bar: a change right after saving goes back to "Unsaved changes"', async () => {
  const p = mount();
  p.editAll();
  p.inBar('data-slate-save').props.onClick();
  await tick();
  assert.equal(p.bar().props['data-slate-savebar'], 'ok');
  p.part('SlateToggle').props.onChange(true);
  assert.equal(p.bar().props['data-slate-savebar'], 'warn');
  p.unmount();
});

test('save bar: a refused or failed save shows the error in the bar, keeps the edits and can be retried', async () => {
  for (const mutate of [async () => false, async () => { throw new Error('offline'); }]) {
    const p = mount({ mutate });
    p.editAll();
    p.inBar('data-slate-save').props.onClick();
    await tick();
    assert.equal(p.bar().props['data-slate-savebar'], 'error');
    assert.match(p.text(p.bar()), /^Could not save settings\./);
    assert.deepEqual(p.drafts(), { dock: false, decision: 'decision-1' });
    assert.equal(p.inBar('data-slate-save').props.disabled, false);
    assert.equal(p.text(p.actions()), 'Restore defaults', 'no save status in the bottom row');
  }
});

test('save bar: never on a read-only page', () => {
  const p = mount({ writable: false });
  p.editAll();
  assert.equal(p.bar(), null);
  assert.match(p.text(p.page()), /This configuration is read-only here\./);
});

test('Reset stays in the bottom row: two clicks, its own status, no save bar', async () => {
  const p = mount({ value: { dockDetails: true } });
  assert.equal(p.actions().children.length, 1, 'only Reset is left in the row');
  p.reset().props.onClick();
  assert.equal(p.text(p.reset()), 'Restore all defaults?');
  assert.equal(p.calls.length, 0);
  p.reset().props.onClick();
  await tick();
  assert.equal(p.calls.length, 1);
  assert.ok(p.calls[0].ops.every((op) => op.op === 'unset'));
  assert.equal(p.text(p.actions()), 'Restore defaultsDefaults restored');
  assert.equal(p.bar(), null);

  const failing = mount({ mutate: async () => false });
  failing.reset().props.onClick();
  failing.reset().props.onClick();
  await tick();
  assert.equal(failing.text(failing.actions()), 'Restore defaultsCould not save settings.');
  assert.equal(failing.bar(), null);
});
