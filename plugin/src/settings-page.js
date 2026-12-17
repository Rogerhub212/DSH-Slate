/* Settings page (SPEC §4.9): `plugins.bundle.config`, entry id `dsh-slate`.
 *
 * Client-only script fragment, bundled after src/client.js together with
 * src/settings.js (defaults, resolveSettings, save ops), src/dock-model.js and src/dock.js (see scripts/build.mjs). Layout and save
 * semantics follow DSH-Strata's settings page: changes are written only on
 * "Save settings" in the floating save bar (same bar as DSH-Mem0), through `form.mutate(ops, snapshot.revision)`; a field equal to its
 * default is sent as `unset`, anything else as `set`.
 *
 * The "Works with" card only shows the family status the Host reports in the
 * snapshot's `capabilities.family` (no switches; a linked sibling is used
 * automatically, user 2026-12-01). The Client never reads `configForms` for
 * anything else (§4.9.3).
 */

const SETTINGS_ENTRY_ID = 'dsh-slate';
const SETTINGS_LOCALE_NS = 'dsh-slate.settings';

const SETTINGS_REFRESH_CHOICES = REFRESH_SECONDS_CHOICES;
const SETTINGS_RECENT_CHOICES = RECENT_DONE_HOURS_CHOICES;
const SETTINGS_LEARN_FREQUENCIES = typeof LEARN_FREQUENCIES !== 'undefined' ? LEARN_FREQUENCIES : Object.freeze(['daily', '3days', 'weekly', 'manual']);
const SETTINGS_LEARN_MODEL_MODES = typeof LEARN_MODEL_MODES !== 'undefined' ? LEARN_MODEL_MODES : Object.freeze(['auto', 'default', 'custom']);
const SETTINGS_LEARN_DEFAULTS = Object.freeze({
  learnEnabled: false,
  learnModelMode: 'auto',
  learnDecisionBaseUrl: '',
  learnDecisionModel: '',
  learnDecisionApiKey: '',
  learnFrequency: 'daily',
  learnDisableApplied: false,
});
const SETTINGS_LEARN_KEYS = Object.freeze([
  'learnEnabled',
  'learnModelMode',
  'learnDecisionBaseUrl',
  'learnDecisionModel',
  'learnDecisionApiKey',
  'learnFrequency',
  'learnDisableApplied',
]);

function settingsResolveLearnDraft(raw) {
  const input = unwrapConfig(raw);
  return {
    learnEnabled: typeof input.learnEnabled === 'boolean' ? input.learnEnabled : SETTINGS_LEARN_DEFAULTS.learnEnabled,
    learnModelMode: SETTINGS_LEARN_MODEL_MODES.includes(input.learnModelMode) ? input.learnModelMode : SETTINGS_LEARN_DEFAULTS.learnModelMode,
    learnDecisionBaseUrl: typeof input.learnDecisionBaseUrl === 'string' ? input.learnDecisionBaseUrl.trim() : '',
    learnDecisionModel: typeof input.learnDecisionModel === 'string' ? input.learnDecisionModel.trim() : '',
    learnDecisionApiKey: typeof input.learnDecisionApiKey === 'string' ? input.learnDecisionApiKey.trim() : '',
    learnFrequency: SETTINGS_LEARN_FREQUENCIES.includes(input.learnFrequency) ? input.learnFrequency : SETTINGS_LEARN_DEFAULTS.learnFrequency,
    learnDisableApplied: typeof input.learnDisableApplied === 'boolean' ? input.learnDisableApplied : SETTINGS_LEARN_DEFAULTS.learnDisableApplied,
  };
}

function settingsLearnSaveOps(draft, initial) {
  const ops = [];
  for (const key of SETTINGS_LEARN_KEYS) {
    if (draft[key] === initial[key]) continue;
    ops.push(draft[key] === SETTINGS_LEARN_DEFAULTS[key] ? { op: 'unset', path: [key] } : { op: 'set', path: [key], value: draft[key] });
  }
  return ops;
}

function settingsLearnResetOps() {
  return SETTINGS_LEARN_KEYS.map((key) => ({ op: 'unset', path: [key] }));
}

function settingsDedupeOps(ops) {
  const map = new Map();
  for (const op of ops) {
    if (!op || !Array.isArray(op.path)) continue;
    map.set(op.path.join('.'), op);
  }
  return [...map.values()];
}

function settingsFormatTokens(n) {
  if (typeof sbFormatTokenCount === 'function') return sbFormatTokenCount(n);
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num < 1000) return String(Math.round(num));
  if (num < 1_000_000) {
    if (num >= 999_500) return '1M';
    if (num >= 10_000 || num % 1000 === 0) return `${Math.round(num / 1000)}k`;
    return `${Number((num / 1000).toFixed(1))}k`;
  }
  return `${Number((num / 1_000_000).toFixed(1))}M`;
}

function settingsFormatRunTime(t, at) {
  if (!at) return '';
  if (typeof sbFormatClock === 'function') return sbFormatClock(at);
  const ms = typeof at === 'number' ? at : Date.parse(at);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (x) => String(x).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function settingsFormatCommandMatch(match) {
  if (!match || typeof match !== 'object') return '';
  const parts = [];
  if (typeof match.exe === 'string' && match.exe) parts.push(match.exe);
  if (Array.isArray(match.args) && match.args.length) parts.push(...match.args.map(String));
  if (typeof match.script === 'string' && match.script) parts.push(match.script);
  if (typeof match.path === 'string' && match.path) parts.push(match.path);
  return parts.join(' ').trim();
}

function settingsHumanGlobTarget(globs, t) {
  const tr = typeof t === 'function' ? t : (k) => k;
  const list = Array.isArray(globs) ? globs.map((g) => String(g || '').trim()).filter(Boolean) : [];
  if (!list.length) return tr('settings.learn.target.files');
  const formatOne = (raw) => {
    const g = raw.replace(/^\.\//, '');
    if (g.endsWith('/**') && !g.slice(0, -3).includes('*')) return tr('settings.learn.target.folder', { name: g.slice(0, -3) });
    if (g.endsWith('/*') && !g.slice(0, -2).includes('*')) return tr('settings.learn.target.folder', { name: g.slice(0, -2) });
    const extOnly = g.match(/^(?:\*\*\/)?\*(\.[A-Za-z0-9_-]+)$/);
    if (extOnly) return tr('settings.learn.target.ext', { ext: extOnly[1] });
    const dirExt = g.match(/^([^*?{}]+)\/\*(\.[A-Za-z0-9_-]+)$/);
    if (dirExt) return tr('settings.learn.target.dirExt', { dir: dirExt[1], ext: dirExt[2] });
    return g.replace(/\/\*\*$/, '').replace(/\/\*$/, '');
  };
  return list.map(formatOne).join(tr('settings.typesJoin'));
}

function settingsRuleSummary(rule, t) {
  if (typeof sbRuleSummaryText === 'function') return sbRuleSummaryText(rule, t);
  if (!rule || typeof rule !== 'object') return '';
  const tr = typeof t === 'function' ? t : (k) => k;
  const type = rule.type;
  const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
  const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
  if (type === 'pathClass') {
    const glob = Array.isArray(match.glob) ? match.glob.join(', ') : '';
    if (effect.class === 'ignore' || effect.class === 'doc' || effect.class === 'code') return tr(`project.rules.type.pathClass.${effect.class}`, { glob });
    return tr('project.rules.type.pathClass', { glob, cls: String(effect.class || '') });
  }
  if (type === 'verifyCommand') {
    const cmd = settingsFormatCommandMatch(match);
    if (effect.tier === 'A' || effect.tier === 'B' || effect.tier === 'none') return tr(`project.rules.type.verifyCommand.${effect.tier}`, { cmd });
    return tr('project.rules.type.verifyCommand', { cmd, tier: String(effect.tier || '') });
  }
  if (type === 'probeCommand') return tr('project.rules.type.probeCommand', { cmd: settingsFormatCommandMatch(match) });
  if (type === 'runnerCoverage') {
    const runner = typeof match.runner === 'string' ? match.runner : '';
    const covers = Array.isArray(effect.covers) ? effect.covers.join(', ') : '';
    return tr('project.rules.type.runnerCoverage', { runner, covers });
  }
  if (type === 'fileDependency') {
    const from = Array.isArray(match.from) ? match.from.join(', ') : '';
    const readBy = Array.isArray(effect.readBy) ? effect.readBy.join(', ') : '';
    return tr('project.rules.type.fileDependency', { from, readBy });
  }
  if (type === 'projectMode') {
    if (effect.mode === 'general' || effect.mode === 'code') return tr(`project.rules.type.projectMode.${effect.mode}`);
    const mode = effect.mode === 'general' ? tr('project.mode.general') : tr('project.mode.code');
    return tr('project.rules.type.projectMode', { mode });
  }
  return String(rule.label || rule.note || rule.id || '');
}

function settingsLearnPlainText(item, t) {
  if (typeof sbLearnPlainText === 'function') return sbLearnPlainText(item, t);
  if (!item || typeof item !== 'object') return '';
  const tr = typeof t === 'function' ? t : (k) => k;
  const rule = item.rule && typeof item.rule === 'object' ? item.rule : item;
  const isGlobal = item.scope === 'global' || rule.scope === 'global';
  const scopeName = isGlobal ? '' : (typeof item.projectName === 'string' && item.projectName.trim() ? item.projectName.trim() : (typeof item.projectId === 'string' && item.projectId.trim() ? item.projectId.trim() : tr('sidebar.project.unassigned')));
  const scopeKey = isGlobal ? 'global' : 'project';
  const type = rule.type;
  const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
  const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
  if (type === 'pathClass') {
    const target = settingsHumanGlobTarget(match.glob, tr);
    const cls = effect.class === 'ignore' || effect.class === 'doc' || effect.class === 'code' ? effect.class : 'ignore';
    return tr(`settings.learn.plain.pathClass.${cls}.${scopeKey}`, { scope: scopeName, target });
  }
  if (type === 'verifyCommand') {
    const cmd = settingsFormatCommandMatch(match);
    const tier = effect.tier === 'A' || effect.tier === 'B' || effect.tier === 'none' ? effect.tier : 'none';
    return tr(`settings.learn.plain.verifyCommand.${tier}.${scopeKey}`, { scope: scopeName, cmd });
  }
  if (type === 'probeCommand') return tr(`settings.learn.plain.probeCommand.${scopeKey}`, { scope: scopeName, cmd: settingsFormatCommandMatch(match) });
  if (type === 'runnerCoverage') {
    const runner = typeof match.runner === 'string' ? match.runner : '';
    const target = settingsHumanGlobTarget(effect.covers, tr);
    return tr(`settings.learn.plain.runnerCoverage.${scopeKey}`, { scope: scopeName, runner, target });
  }
  if (type === 'fileDependency') {
    const target = settingsHumanGlobTarget(match.from, tr);
    const readBy = Array.isArray(effect.readBy) ? effect.readBy.join(', ') : '';
    return tr(`settings.learn.plain.fileDependency.${scopeKey}`, { scope: scopeName, target, readBy });
  }
  if (type === 'projectMode') {
    const mode = effect.mode === 'general' ? 'general' : 'code';
    return tr(`settings.learn.plain.projectMode.${mode}`, { scope: scopeName });
  }
  return settingsRuleSummary(rule, tr);
}

function settingsLearnTechExpr(item) {
  const rule = item?.rule && typeof item.rule === 'object' ? item.rule : item;
  if (typeof sbRuleTechDetail === 'function') return sbRuleTechDetail(rule);
  if (!rule || typeof rule !== 'object') return '';
  const type = rule.type || '';
  const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
  const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
  if (type === 'pathClass') return `pathClass(${Array.isArray(match.glob) ? match.glob.join(', ') : ''}) → ${effect.class || ''}`;
  if (type === 'verifyCommand') return `verifyCommand(${settingsFormatCommandMatch(match)}) → ${effect.tier || ''}`;
  if (type === 'probeCommand') return `probeCommand(${settingsFormatCommandMatch(match)}) → probe`;
  if (type === 'runnerCoverage') return `runnerCoverage(${match.runner || ''}) → ${Array.isArray(effect.covers) ? effect.covers.join(', ') : ''}`;
  if (type === 'fileDependency') return `fileDependency(${Array.isArray(match.from) ? match.from.join(', ') : ''}) → ${Array.isArray(effect.readBy) ? effect.readBy.join(', ') : ''}`;
  if (type === 'projectMode') return `projectMode → ${effect.mode || ''}`;
  return String(rule.id || '');
}

function settingsLearnScopeLabel(item, t) {
  if (item?.scope === 'global') return t('settings.learn.scopeGlobal');
  const name = typeof item?.projectName === 'string' ? item.projectName.trim() : '';
  if (name) return name;
  const pid = typeof item?.projectId === 'string' ? item.projectId.trim() : '';
  return pid || t('sidebar.project.unassigned');
}

function settingsLearnReasonText(item) {
  const raw = item?.reason || item?.note || item?.rule?.note || item?.rule?.source?.reason || item?.source?.reason || '';
  return typeof raw === 'string' ? raw.trim() : '';
}

const SETTINGS_LEARN_ERROR_CODES = new Set([
  'MAX_TOKENS',
  'TIMEOUT',
  'BAD_JSON',
  'ABORTED',
  'NO_MODEL',
  'NO_SERVICE',
  'MONTHLY_CAP',
  'TOKEN_CAP',
  'LLM_FAILED',
  'INSECURE_URL',
]);

function settingsFormatLearnError(t, errorCode, fallbackMessage) {
  let code = typeof errorCode === 'string' ? errorCode.trim() : '';
  const raw = typeof fallbackMessage === 'string' ? fallbackMessage.trim() : '';
  if (!code && raw) {
    if (raw === 'monthly-cap-reached') code = 'MONTHLY_CAP';
    else if (raw === 'token-cap-reached') code = 'TOKEN_CAP';
    else if (/max tokens/i.test(raw)) code = 'MAX_TOKENS';
  }
  if (code && SETTINGS_LEARN_ERROR_CODES.has(code)) {
    return t(`settings.learn.err.${code}`);
  }
  return raw || t('settings.learn.err.LLM_FAILED');
}
/**
 * Hot reload (§4.9.3) was verified on a real Host in M4 (scripts/dock-ui-test.mjs):
 * a saved value reaches the next snapshot without a restart. Flip to true only
 * if that check fails, so the page says "takes effect after restarting DSH".
 */
const SETTINGS_NEEDS_RESTART = false;

function SlateSegments({ label, value, choices, labelOf, onChange, disabled }) {
  return h(
    'div',
    { className: 'slate-field' },
    h('span', { className: 'slate-label' }, label),
    h(
      'div',
      { className: 'slate-segments', role: 'radiogroup', 'aria-label': label, style: { '--slate-segments': choices.length } },
      choices.map((choice) =>
        h(
          'button',
          {
            key: String(choice),
            type: 'button',
            role: 'radio',
            'aria-checked': value === choice,
            className: 'slate-segment',
            'data-active': value === choice ? 'true' : 'false',
            disabled,
            onClick: () => onChange(choice),
          },
          labelOf(choice)
        )
      )
    )
  );
}

function SlateToggle({ label, hint, checked, onChange, disabled }) {
  return h(
    'div',
    { className: 'slate-toggle-row' },
    h('div', { className: 'slate-toggle-copy' }, h('span', { className: 'slate-toggle-label' }, label), hint ? h('span', { className: 'slate-hint' }, hint) : null),
    h(
      'button',
      { type: 'button', className: 'slate-toggle', role: 'switch', 'aria-checked': checked, 'aria-label': label, 'data-on': checked ? 'true' : 'false', disabled, onClick: () => onChange(!checked) },
      h('span')
    )
  );
}

/**
 * A whole-number field (active-level waking, user 2026-12-03). The typed text stays local
 * until it is a whole number inside the range; leaving the field puts back the saved value.
 */
function SlateNumber({ label, value, unit, parse, onChange, disabled, testid }) {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  return h(
    'label',
    { className: 'slate-number' },
    label ? h('span', { className: 'slate-number-label' }, label) : null,
    h('input', {
      type: 'number',
      inputMode: 'numeric',
      className: 'slate-number-input',
      'data-slate-number': testid,
      value: text,
      disabled,
      onChange: (e) => {
        const next = e.target.value;
        setText(next);
        const n = parse(next);
        if (n !== null) onChange(n);
      },
      onBlur: () => setText(String(value)),
    }),
    unit ? h('span', { className: 'slate-number-unit' }, unit) : null
  );
}

/**
 * Active level only (user 2026-12-03): the token warning, the spacing between two wakes and
 * the wakes per session. Not drawn for Light / Standard.
 */
function SlateWakeFields({ t, rdraft, setR, disabled }) {
  const num = (key, testid) =>
    h(SlateNumber, {
      testid,
      value: rdraft[key],
      parse: (text) => remindWakeNumber(key, text),
      onChange: (n) => setR({ ...rdraft, [key]: n }),
      disabled,
    });
  return h(
    'div',
    { className: 'slate-wake', 'data-slate-wake': 'true' },
    h('p', { className: 'slate-wake-warn', 'data-slate-wake-warn': 'true' }, t('settings.wake.warn')),
    h(
      'div',
      { className: 'slate-wake-row' },
      h('span', { className: 'slate-label' }, t('settings.wake.spacing')),
      h(
        'div',
        { className: 'slate-wake-lines' },
        // One sentence with three numbers (user 2026-12-03): step 0 keeps the gap fixed.
        h(
          'div',
          { className: 'slate-inline slate-wake-sentence', 'data-slate-wake-spacing': 'true' },
          h('span', null, t('settings.wake.first')),
          num('remindWakeFirstMinutes', 'first'),
          h('span', null, t('settings.wake.then')),
          num('remindWakeStepMinutes', 'step'),
          h('span', null, t('settings.wake.upTo')),
          num('remindWakeMaxHours', 'hours'),
          h('span', null, t('settings.wake.hours'))
        ),
        // Right under the spacing, in the same group (user 2026-12-03): one sentence, so it
        // does not read as a second "at most" beside the per-problem limit.
        h(
          'div',
          { className: 'slate-inline slate-wake-sentence', 'data-slate-wake-max': 'true' },
          h('span', null, t('settings.wake.max')),
          h(SlateNumber, {
            testid: 'max',
            value: rdraft.remindWakeMax,
            unit: t('settings.wake.maxUnit'),
            parse: (text) => remindWakeNumber('remindWakeMax', text),
            onChange: (n) => setR({ ...rdraft, remindWakeMax: n }),
            disabled,
          })
        )
      )
    )
  );
}

const SETTINGS_STEP_EASE = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/**
 * Reminder level bar (§4.9.4): a radiogroup of four stops on one rail. The fill
 * walks from the old stop to the new one in 340 + 180 × stops crossed ms (cubic
 * ease-in-out) trailing a few 2px grains; on arrival the current stop shows its
 * small hollow centre and halo. Reduced motion jumps straight there, no grains.
 */
function SlateLevelBar({ t, value, onChange, disabled, reduced, label }) {
  const index = Math.max(0, REMIND_LEVELS.indexOf(value));
  const last = REMIND_LEVELS.length - 1;
  const [frac, setFrac] = React.useState(index / last);
  // The stop the fill last reached; only that stop is drawn as current (no flash before the walk).
  const [arrivedAt, setArrivedAt] = React.useState(index);
  const fracRef = React.useRef(index / last);
  const anim = React.useRef(0);
  const grains = React.useRef(null);
  const buttons = React.useRef([]);
  const focusAfter = React.useRef(false);

  React.useEffect(() => {
    const from = fracRef.current;
    const to = index / last;
    if (anim.current) cancelAnimationFrame(anim.current);
    anim.current = 0;
    if (reduced || from === to || typeof requestAnimationFrame !== 'function') {
      fracRef.current = to;
      setFrac(to);
      setArrivedAt(index);
    } else {
      const duration = 340 + 180 * Math.round(Math.abs(to - from) * last);
      const dir = to > from ? 1 : -1;
      let start = 0;
      let lastGrain = 0;
      setArrivedAt(-1);
      const frame = (now) => {
        if (!start) start = now;
        const k = Math.min(1, (now - start) / duration);
        const f = from + (to - from) * SETTINGS_STEP_EASE(k);
        fracRef.current = f;
        setFrac(f);
        if (k < 1) {
          if (now - lastGrain > 150) {
            lastGrain = now;
            settingsSpawnGrain(grains.current, f, dir);
          }
          anim.current = requestAnimationFrame(frame);
        } else {
          anim.current = 0;
          setArrivedAt(index);
        }
      };
      anim.current = requestAnimationFrame(frame);
    }
    if (focusAfter.current) {
      focusAfter.current = false;
      buttons.current[index]?.focus?.();
    }
    return undefined;
  }, [index, reduced]);
  React.useEffect(() => () => {
    if (anim.current) cancelAnimationFrame(anim.current);
  }, []);

  const pick = (i, focus = false) => {
    if (disabled) return;
    const next = Math.max(0, Math.min(last, i));
    focusAfter.current = focus;
    onChange(REMIND_LEVELS[next]);
  };
  const onKeyDown = (event) => {
    const keys = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: last };
    if (!(event.key in keys)) return;
    event.preventDefault();
    pick(keys[event.key], true);
  };

  return h(
    'div',
    { className: 'slate-steps', role: 'radiogroup', 'aria-label': label, 'aria-disabled': disabled ? 'true' : undefined, 'data-slate-level': value, onKeyDown },
    h(
      'div',
      { className: 'slate-steps-inner' },
      h('span', { className: 'slate-steps-rail', 'aria-hidden': 'true' }),
      h('span', { className: 'slate-steps-fill', 'aria-hidden': 'true', style: { transform: `scaleX(${frac.toFixed(4)})` } }),
      h('span', { className: 'slate-steps-grains', 'aria-hidden': 'true', ref: grains }),
      REMIND_LEVELS.map((level, i) => {
        const pos = i / last;
        const st = i === index && arrivedAt === index ? 'current' : i !== index && pos <= frac + 1e-4 ? 'done' : 'todo';
        return h(
          'button',
          {
            key: level,
            ref: (el) => {
              buttons.current[i] = el;
            },
            type: 'button',
            role: 'radio',
            className: 'slate-step',
            'aria-checked': i === index,
            tabIndex: i === index ? 0 : -1,
            'data-st': st,
            'data-level': level,
            disabled,
            style: { left: `${pos * 100}%` },
            onClick: () => pick(i),
          },
          h('span', { className: 'slate-step-dot', 'aria-hidden': 'true' }, h('span', { className: 'slate-step-check' }), h('span', { className: 'slate-step-inner' })),
          h(
            'span',
            { className: 'slate-step-name' },
            h('span', null, t(`settings.level.${level}`)),
            level === REMIND_DEFAULTS.remindLevel ? h('span', { className: 'slate-step-default' }, t('settings.level.default')) : null
          )
        );
      })
    )
  );
}

/** One 2px grain at the end of the moving fill, fading out in 380–640 ms (Web Animations, no React). */
function settingsSpawnGrain(container, frac, dir) {
  if (!container || typeof container.animate !== 'function' || typeof document === 'undefined') return;
  const grain = document.createElement('span');
  grain.className = 'slate-steps-grain';
  grain.style.left = `${(frac * 100).toFixed(3)}%`;
  grain.style.top = `${(8 + (Math.random() - 0.5) * 8).toFixed(1)}px`;
  container.appendChild(grain);
  const dx = -dir * (6 + Math.random() * 14);
  const dy = (Math.random() - 0.5) * 8;
  const run = grain.animate(
    [
      { transform: 'translate(0, 0) scale(1)', opacity: 0.9 },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(.4)`, opacity: 0 },
    ],
    { duration: 380 + Math.random() * 260, easing: 'ease-out' }
  );
  run.onfinish = () => grain.remove();
}

/** "Remind the model" card (§4.9.2, first card). */
function SlateRemindCard({ t, rdraft, setR, writable, reduced, hasRelay, envLevel, notLoaded }) {
  const [open, setOpen] = React.useState(false);
  const locked = !writable || Boolean(envLevel);
  const off = !rdraft.remindEnabled;
  const shown = envLevel ? { ...rdraft, remindLevel: envLevel, overrides: { types: {} } } : rdraft;
  const line = remindLevelLine(t, shown, { hasRelay });
  const eff = remindEffective(rdraft);
  const custom = remindIsCustom(rdraft);
  const kinds = remindVisibleKinds(hasRelay);
  const bodyDisabled = locked || off;
  return h(
    'section',
    { className: 'slate-card', 'data-slate-remind': 'true', 'data-off': off ? 'true' : undefined },
    h(
      'div',
      { className: 'slate-card-head' },
      h('h4', { className: 'slate-card-title' }, t('settings.card.remind')),
      h(SlateSwitch, { label: t('settings.card.remind'), checked: rdraft.remindEnabled, disabled: !writable, onChange: (on) => setR({ ...rdraft, remindEnabled: on }) })
    ),
    h(
      'div',
      { className: 'slate-field' },
      h('span', { className: 'slate-label' }, t('settings.remindLevel')),
      h(SlateLevelBar, { t, label: t('settings.remindLevel'), value: shown.remindLevel, disabled: bodyDisabled, reduced, onChange: (level) => setR(remindSetLevel(rdraft, level)) }),
      h(
        'p',
        { className: 'slate-level-line', 'data-slate-level-line': 'true' },
        h('b', null, line.name),
        line.base ? h('span', { className: 'slate-level-base' }, line.base) : null,
        t('settings.levelDesc.sep'),
        line.body
      ),
      envLevel ? h('p', { className: 'slate-hint', 'data-slate-env': 'true' }, t('remind.envOverride')) : null,
      // The Host did not mount the reminder hooks (`capabilities.remind === false`): the card stays
      // editable; the change applies after DSH restarts.
      notLoaded ? h('p', { className: 'slate-hint', 'data-slate-remind-unloaded': 'true' }, t('settings.remindNotLoaded')) : null
    ),
    remindShowsWake(shown) ? h(SlateWakeFields, { t, rdraft, setR, disabled: bodyDisabled }) : null,
    h('p', { className: 'slate-hint' }, t('settings.remindHint')),
    h(
      'div',
      { className: 'slate-custom' },
      h(
        'button',
        { type: 'button', className: 'slate-disclosure', 'aria-expanded': open, 'data-slate-custom-toggle': 'true', onClick: () => setOpen(!open) },
        h('span', { className: 'slate-disclosure-mark', 'aria-hidden': 'true' }),
        t('settings.custom')
      ),
      open
        ? h(
            'div',
            { className: 'slate-custom-body', 'data-slate-custom': 'true' },
            rdraft.remindLevel === 'off'
              ? h('p', { className: 'slate-hint' }, t('settings.customOffHint'))
              : [
                  ...kinds.map((kind) =>
                    h(SlateToggle, {
                      key: kind,
                      label: t(`settings.kind.${kind}`),
                      hint: t(`settings.kindHint.${kind}`),
                      checked: eff.types[kind],
                      disabled: bodyDisabled,
                      onChange: (on) => setR(remindSetType(rdraft, kind, on)),
                    })
                  ),
                  h(SlateSegments, {
                    key: 'loop',
                    label: t('settings.loopThreshold'),
                    value: eff.loopThreshold,
                    choices: REMIND_LOOP_THRESHOLD_CHOICES,
                    labelOf: (n) => t(n === 1 ? 'settings.timesOne' : 'settings.times', { n }),
                    onChange: (n) => setR(remindSetNumber(rdraft, 'loopThreshold', n)),
                    disabled: bodyDisabled,
                  }),
                  h(SlateSegments, {
                    key: 'max',
                    label: t('settings.maxRepeats'),
                    value: eff.maxRepeats,
                    choices: REMIND_MAX_REPEATS_CHOICES,
                    labelOf: (n) => t(n === 1 ? 'settings.timesOne' : 'settings.times', { n }),
                    onChange: (n) => setR(remindSetNumber(rdraft, 'maxRepeats', n)),
                    disabled: bodyDisabled,
                  }),
                  custom
                    ? h(
                        'button',
                        { key: 'back', type: 'button', className: 'slate-text-button', 'data-slate-back-to-preset': 'true', disabled: bodyDisabled, onClick: () => setR(remindSetLevel(rdraft, rdraft.remindLevel)) },
                        t('settings.backToPreset', { level: t(`settings.level.${rdraft.remindLevel}`) })
                      )
                    : null,
                ]
          )
        : null
    ),
    h(SlateSegments, {
      label: t('settings.otherSessionAction'),
      value: rdraft.otherSessionAction,
      choices: OTHER_SESSION_ACTIONS,
      labelOf: (choice) => `${t(`settings.other.${choice}`)}${choice === REMIND_DEFAULTS.otherSessionAction ? t('settings.defaultSuffix') : ''}`,
      onChange: (choice) => setR({ ...rdraft, otherSessionAction: choice }),
      disabled: bodyDisabled,
    }),
    h('p', { className: 'slate-level-line slate-other-line' }, t(`settings.otherDesc.${rdraft.otherSessionAction}`)),
    h('p', { className: 'slate-hint' }, t('settings.otherScope'))
  );
}

/** "Rule learning" card (0.2.x, FR-38): opt-in, default off, 3-state decision model selector. */
const SETTINGS_ASSIST_RECHECK_COOLDOWN_MS = 2500;
const SETTINGS_ASSIST_RECHECK_TTL_MS = 30 * 60 * 1000;

function settingsAssistModelKey(selection) {
  const provider = typeof selection?.provider === 'string' ? selection.provider.trim() : '';
  const model = typeof selection?.model === 'string' ? selection.model.trim() : '';
  return provider && model ? `${provider}/${model}` : '';
}

function settingsAssistFallbackPrompt(locale) {
  if (locale === 'en') {
    return [
      'Please help me configure a dedicated decision model (for fast closed-set classification) in DSH so DSH-Slate rule learning can auto-detect and use it.',
      '',
      'Guidelines:',
      '1. Check what OpenAI-compatible decision model providers or model entries are currently registered in DSH (read-only check; NEVER read, print, or echo any raw API key or secret value).',
      '2. Guide me step-by-step to add a decision model entry (for example with a model ID containing `decision` or `jev`, or declared decision capability) and reference my API key via a DSH credential or environment variable name rather than pasting secrets into chat.',
      '3. Once configured, let me know so I can return to DSH-Slate settings and click "Re-detect".',
    ].join('\n');
  }
  return [
    '请帮我在 DSH 中接入一个决策模型（用于毫秒级闭合分类），让 DSH-Slate 的「规则学习」能够自动感知并启用它。',
    '',
    '要求：',
    '1. 先帮我检查当前 DSH 里已有哪些模型配置方向（严格遵守安全边界：绝不读取、打印或要求我发送任何 API Key / 密钥原文）。',
    '2. 一步步引导我添加一个 OpenAI 兼容的决策模型配置（例如模型 ID 包含 `decision` 或 `jev`，或声明决策能力），并通过环境变量名 / DSH 本地凭证库引用密钥。',
    '3. 配好后告诉我，我回到 DSH-Slate 设置页点「重新检测」即可自动识别并切换。',
  ].join('\n');
}

function settingsAssistWorkspaceOptions(ctx, prepared, fallbackLabel) {
  const out = [];
  const seen = new Set();
  const push = (raw) => {
    if (!raw || typeof raw !== 'object') return;
    const id = typeof raw.workspaceId === 'string' ? raw.workspaceId.trim() : '';
    const path = typeof raw.path === 'string' ? raw.path.trim() : '';
    if (!id && !path) return;
    const key = id || path;
    if (seen.has(key)) return;
    seen.add(key);
    const tail = path ? path.split(/[\\/]/).filter(Boolean).pop() || '' : '';
    const label = (typeof raw.title === 'string' && raw.title.trim()) || tail || id || fallbackLabel;
    out.push({ value: id || path, workspaceId: id, path, label });
  };
  for (const item of Array.isArray(prepared?.workspaces) ? prepared.workspaces : []) push(item);
  try {
    const clientItems = ctx?.workspaces?.list?.getSnapshot?.()?.items;
    for (const item of Array.isArray(clientItems) ? clientItems : []) push(item);
  } catch {
    // Optional client workspace list.
  }
  if (out.length === 0) {
    out.push({ value: '__default__', workspaceId: '', path: '', label: fallbackLabel });
  }
  return out;
}

function settingsNormalizeModelCatalog(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const groups = [];
  const options = [];
  const seen = new Set();
  const rawGroups = Array.isArray(raw.groups) ? raw.groups : [];
  for (const g of rawGroups) {
    const gid = typeof g?.id === 'string' ? g.id.trim() : '';
    const gname = typeof g?.name === 'string' && g.name.trim() ? g.name.trim() : gid;
    const gModels = [];
    for (const m of Array.isArray(g?.models) ? g.models : []) {
      const mid = typeof m?.id === 'string' ? m.id.trim() : (typeof m?.model === 'string' ? m.model.trim() : '');
      const prov = typeof m?.provider === 'string' && m.provider.trim() ? m.provider.trim() : gid;
      if (!prov || !mid) continue;
      const value = `${prov}/${mid}`;
      if (seen.has(value)) continue;
      seen.add(value);
      const label = (typeof m?.name === 'string' && m.name.trim()) || mid;
      const selection = { provider: prov, model: mid };
      gModels.push({ id: mid, name: label, provider: prov, value });
      options.push({ value, label, group: gname || prov, groupId: prov, selection });
    }
    if (gModels.length > 0) {
      groups.push({ id: gid || gModels[0].provider, name: gname || gModels[0].provider, models: gModels });
    }
  }
  if (options.length === 0 && Array.isArray(raw.options)) {
    const byGroup = new Map();
    for (const opt of raw.options) {
      const sel = opt?.selection;
      const value = settingsAssistModelKey(sel) || (typeof opt?.value === 'string' ? opt.value.trim() : '');
      if (!value || seen.has(value)) continue;
      const [fallbackProv, ...rest] = value.split('/');
      const provider = sel?.provider || fallbackProv || '';
      const model = sel?.model || rest.join('/') || '';
      if (!provider || !model) continue;
      seen.add(value);
      const label = (typeof opt?.label === 'string' && opt.label.trim()) || model;
      const groupName = (typeof opt?.group === 'string' && opt.group.trim()) || provider;
      const selection = { provider, model };
      options.push({ value, label, group: groupName, groupId: provider, selection });
      let grp = byGroup.get(provider);
      if (!grp) {
        grp = { id: provider, name: groupName, models: [] };
        byGroup.set(provider, grp);
      }
      grp.models.push({ id: model, name: label, provider, value });
    }
    groups.push(...byGroup.values());
  }
  if (options.length === 0) return null;
  const candidateDefault = (typeof raw.defaultKey === 'string' && raw.defaultKey.trim())
    || settingsAssistModelKey(raw.defaultModel || raw.default);
  const defaultKey = options.some((o) => o.value === candidateDefault) ? candidateDefault : '';
  return { defaultKey, groups, options };
}

async function settingsAssistModelOptions(ctx, prepared) {
  const fromHost = settingsNormalizeModelCatalog(prepared?.models);
  if (fromHost) return fromHost;
  try {
    const read = ctx?.remote?.session?.modelCatalog;
    if (typeof read !== 'function') return null;
    const result = await read.call(ctx.remote.session);
    const catalog = result?.ok === false ? null : (result?.value ?? result);
    return settingsNormalizeModelCatalog(catalog);
  } catch {
    return null;
  }
}

function settingsAssistDialogState({ ctx, prepared, models, locale, fallbackWorkspaceLabel }) {
  const workspaces = settingsAssistWorkspaceOptions(ctx, prepared, fallbackWorkspaceLabel);
  const preferredWs = typeof prepared?.defaultWorkspaceId === 'string' ? prepared.defaultWorkspaceId.trim() : '';
  const defaultWorkspace = (preferredWs && workspaces.some((w) => w.value === preferredWs))
    ? preferredWs
    : (workspaces[0]?.value || '__default__');
  const defaultModel = models?.defaultKey || models?.options?.[0]?.value || '';
  const prompt = (typeof prepared?.prompt === 'string' && prepared.prompt.trim())
    ? prepared.prompt.trim()
    : settingsAssistFallbackPrompt(locale);
  const canDispatch = prepared?.canDispatch !== false;
  return {
    view: 'form',
    phase: 'idle',
    message: '',
    canDispatch,
    workspaces,
    defaultWorkspace,
    workspace: defaultWorkspace,
    models,
    model: defaultModel,
    prompt,
  };
}

function SlateAssistDialog({ t, locale, dialog, on }) {
  const isOpen = Boolean(dialog);
  const modalRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);
  const openingRef = React.useRef(false);
  const onRef = React.useRef(on);
  openingRef.current = Boolean(dialog && dialog.phase === 'opening');
  onRef.current = on;

  React.useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const root = modalRef.current;
      if (!root) return;
      if (!root.contains(document.activeElement) || document.activeElement === root) {
        const target = root.querySelector('[data-slate-assist-start], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
        (target || root).focus?.();
      }
    }, 0);
    const onKey = (event) => {
      if (event.key === 'Escape') {
        if (!openingRef.current) onRef.current?.close?.();
        return;
      }
      if (event.key !== 'Tab' || !modalRef.current) return;
      const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length === 0) {
        event.preventDefault();
        modalRef.current.focus?.();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey, true);
      const prev = returnFocusRef.current;
      returnFocusRef.current = null;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        setTimeout(() => prev.focus(), 0);
      }
    };
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen || dialog?.view !== 'form' || typeof document === 'undefined') return undefined;
    const tmr = setTimeout(() => {
      const root = modalRef.current;
      if (!root) return;
      if (document.activeElement === root || !root.contains(document.activeElement)) {
        const target = root.querySelector('[data-slate-assist-start], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
        target?.focus?.();
      }
    }, 0);
    return () => clearTimeout(tmr);
  }, [isOpen, dialog?.view]);

  if (!dialog) return null;
  const opening = dialog.phase === 'opening';
  const showCopy = dialog.phase === 'error' || dialog.canDispatch === false;

  let body;
  if (dialog.view === 'loading') {
    body = [h('p', { key: 'l', className: 'slate-hint', 'data-slate-assist-loading': 'true' }, t('settings.learn.assist.loading'))];
  } else {
    const models = dialog.models;
    const useGroups = Array.isArray(models?.groups) && models.groups.length > 1;
    body = [
      h(
        'label',
        { key: 'w', className: 'slate-modal-field' },
        h('span', { className: 'slate-label' }, t('settings.learn.assist.workspace')),
        h(
          'select',
          {
            className: 'slate-select',
            'data-slate-assist-workspace': 'true',
            value: dialog.workspace,
            disabled: opening || dialog.canDispatch === false,
            onChange: (event) => on.set({ workspace: event.target.value }),
          },
          (dialog.workspaces || []).map((option) =>
            h(
              'option',
              { key: option.value, value: option.value },
              option.value === dialog.defaultWorkspace && option.value !== '__default__'
                ? t('settings.learn.assist.workspaceDefault', { name: option.label })
                : option.label
            )
          )
        )
      ),
      models
        ? h(
            'label',
            { key: 'm', className: 'slate-modal-field' },
            h('span', { className: 'slate-label' }, t('settings.learn.assist.model')),
            h(
              'select',
              {
                className: 'slate-select',
                'data-slate-assist-model': 'true',
                value: dialog.model,
                disabled: opening || dialog.canDispatch === false,
                onChange: (event) => on.set({ model: event.target.value }),
              },
              useGroups
                ? models.groups.map((group) =>
                    h(
                      'optgroup',
                      { key: group.id, label: group.name },
                      group.models.map((item) =>
                        h(
                          'option',
                          { key: item.value, value: item.value },
                          item.value === models.defaultKey
                            ? t('settings.learn.assist.modelDefault', { name: item.name })
                            : item.name
                        )
                      )
                    )
                  )
                : models.options.map((option) =>
                    h(
                      'option',
                      { key: option.value, value: option.value },
                      option.value === models.defaultKey
                        ? t('settings.learn.assist.modelDefault', { name: option.label })
                        : `${option.label} · ${option.group}`
                    )
                  )
            )
          )
        : null,
      h(
        'div',
        { key: 'p', className: 'slate-modal-field' },
        h('span', { className: 'slate-label' }, t('settings.learn.assist.promptLabel')),
        h('pre', { className: 'slate-assist-prompt', 'data-slate-assist-prompt': 'true' }, dialog.prompt)
      ),
      dialog.canDispatch === false
        ? h('p', { key: 'u', className: 'slate-error', role: 'status', 'data-slate-assist-error': 'true' }, t('settings.learn.assist.unavailable'))
        : null,
      dialog.phase === 'error' && dialog.message
        ? h('p', { key: 'e', className: 'slate-error', role: 'status', 'data-slate-assist-error': 'true' }, dialog.message)
        : null,
      h(
        'div',
        { key: 'a', className: 'slate-modal-actions' },
        showCopy && dialog.prompt
          ? h(
              'button',
              {
                type: 'button',
                className: 'slate-secondary',
                'data-slate-assist-copy': 'true',
                disabled: opening,
                onClick: on.copy,
              },
              t('settings.learn.assist.copy')
            )
          : null,
        h(
          'button',
          {
            type: 'button',
            className: 'slate-secondary',
            'data-slate-assist-close': 'true',
            disabled: opening,
            onClick: on.close,
          },
          t('settings.learn.assist.close')
        ),
        dialog.canDispatch !== false
          ? h(
              'button',
              {
                type: 'button',
                className: 'slate-primary',
                'data-slate-assist-start': 'true',
                disabled: opening,
                autoFocus: true,
                onClick: on.start,
              },
              opening ? t('settings.learn.assist.opening') : t('settings.learn.assist.start')
            )
          : null
      ),
    ];
  }

  const modalNode = h(
    'div',
    {
      className: 'slate-modal-bg',
      'data-slate-assist-backdrop': 'true',
      lang: locale,
      onClick: (event) => {
        if (event.target === event.currentTarget && !opening) on.close();
      },
    },
    h(
      'div',
      {
        ref: modalRef,
        className: 'slate-modal',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'slate-assist-title',
        'data-slate-assist-dialog': 'true',
        tabIndex: -1,
      },
      h('h3', { id: 'slate-assist-title', className: 'slate-modal-title' }, t('settings.learn.assist.title')),
      h('p', { className: 'slate-modal-intro' }, t('settings.learn.assist.intro')),
      ...body
    )
  );
  return typeof renderInBodyPortal === 'function' ? renderInBodyPortal(modalNode) : modalNode;
}

function SlateLearnCard({ t, locale, ctx, ldraft, setL, writable, hostSettings, caps, learnSummary, callRpc, api, openSession }) {
  const rpc = api || {
    getLearnState: (p) => callRpc('getLearnState', p || {}),
    getRules: (p) => callRpc('getRules', p || {}),
    learnNow: (p) => callRpc('learnNow', p || {}),
    revokeRule: (p) => callRpc('revokeRule', p),
    restoreRule: (p) => callRpc('restoreRule', p),
    acceptSuggestion: (p) => callRpc('acceptSuggestion', p),
    dismissSuggestion: (p) => callRpc('dismissSuggestion', p),
    detectLearnModels: (p) => callRpc('detectLearnModels', p || {}),
    testDecisionModel: (p) => callRpc('testDecisionModel', p || {}),
    prepareDecisionAssist: (p) => callRpc('prepareDecisionAssist', p || {}),
    assistDecisionModelSetup: (p) => callRpc('assistDecisionModelSetup', p || {}),
  };
  const [live, setLive] = React.useState(null);
  const [open, setOpen] = React.useState(false);
  const [details, setDetails] = React.useState({ status: 'idle', rules: [], suggestions: [], watching: [], bugs: [] });
  const [running, setRunning] = React.useState(false);
  const [runMsg, setRunMsg] = React.useState({ tone: '', text: '' });
  const [busyId, setBusyId] = React.useState('');
  const [copiedBugs, setCopiedBugs] = React.useState(false);
  const [expandedDetails, setExpandedDetails] = React.useState({});
  const [manualOpen, setManualOpen] = React.useState(false);
  const [manualUrl, setManualUrl] = React.useState(ldraft.learnDecisionBaseUrl || '');
  const [manualModel, setManualModel] = React.useState(ldraft.learnDecisionModel || '');
  const [manualKey, setManualKey] = React.useState('');
  const [manualTesting, setManualTesting] = React.useState(false);
  const [manualMsg, setManualMsg] = React.useState({ tone: '', text: '' });
  const [rescanning, setRescanning] = React.useState(false);
  const [rescanMsg, setRescanMsg] = React.useState('');
  const [scannedEnv, setScannedEnv] = React.useState(null);
  const [assistState, setAssistState] = React.useState({ shown: false, tone: '', text: '' });
  const [assistDialog, setAssistDialog] = React.useState(null);
  const assistBusyRef = React.useRef(false);
  const rescanningRef = React.useRef(false);
  const lastAutoRecheckRef = React.useRef(0);
  const assistArmedUntilRef = React.useRef(0);
  const toggleDetail = (key) => setExpandedDetails((prev) => ({ ...prev, [key]: !prev[key] }));

  React.useEffect(() => {
    setScannedEnv(null);
  }, [learnSummary?.modelEnv]);

  React.useEffect(() => {
    setManualUrl(ldraft.learnDecisionBaseUrl || '');
    setManualModel(ldraft.learnDecisionModel || '');
  }, [ldraft.learnDecisionBaseUrl, ldraft.learnDecisionModel]);

  const loadState = React.useCallback(() => {
    let alive = true;
    rpc
      .getLearnState({})
      .then((res) => {
        if (alive && res && typeof res === 'object') setLive(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [callRpc, api]);

  const loadRules = React.useCallback(() => {
    let alive = true;
    setDetails((prev) => ({ ...prev, status: prev.rules.length || prev.suggestions.length ? 'ready' : 'loading' }));
    rpc
      .getRules({})
      .then((res) => {
        if (!alive || !res || typeof res !== 'object') return;
        const rules = (Array.isArray(res.rules) ? res.rules : []).filter((r) => r?.source?.kind === 'learned');
        const suggestions = (Array.isArray(res.suggestions) ? res.suggestions : []).filter((s) => !s.status || s.status === 'suggestion');
        const watching = Array.isArray(res.watching) ? res.watching : [];
        const bugs = Array.isArray(res.bugs) ? res.bugs : [];
        setDetails({ status: 'ready', rules, suggestions, watching, bugs });
      })
      .catch(() => {
        if (alive) setDetails((prev) => ({ ...prev, status: 'failed' }));
      });
    return () => {
      alive = false;
    };
  }, [callRpc, api]);

  React.useEffect(() => loadState(), [loadState]);
  React.useEffect(() => {
    if (!open) return undefined;
    return loadRules();
  }, [open, loadRules]);

  const summary = (live && live.summary) || learnSummary || {};
  const modelEnv = scannedEnv || learnSummary?.modelEnv || summary.modelEnv || null;
  const learnCfg = hostSettings?.learn || {};
  const runInputCap = Number(learnCfg.runInputCap) || 60000;
  const runOutputCap = Number(learnCfg.runOutputCap) || 16000;
  const monthlyCap = Number(summary.monthlyCap || learnCfg.monthlyCap) || 2000000;
  const monthTokens = Number(summary.monthTokens) || 0;
  const lastRun = summary.lastRun || (Array.isArray(live?.runs) && live.runs.length ? live.runs[live.runs.length - 1] : null);
  const rawModel = summary.model;
  const model = typeof rawModel === 'string'
    ? rawModel.trim()
    : (rawModel && typeof rawModel === 'object' && typeof rawModel.model === 'string' && rawModel.model.trim()
        ? (typeof rawModel.provider === 'string' && rawModel.provider.trim() ? `${rawModel.provider.trim()} / ${rawModel.model.trim()}` : rawModel.model.trim())
        : '');
  const detectedDecision = modelEnv?.detectedDecision || null;
  const customBaseUrl = ldraft.learnDecisionBaseUrl || learnCfg.customBaseUrl || '';
  const customModel = ldraft.learnDecisionModel || learnCfg.customModel || '';
  const customConfigured = Boolean(customBaseUrl && customModel);
  const customHasSavedKey = Boolean(ldraft.learnDecisionApiKey || learnCfg.customHasApiKey || modelEnv?.customDecision?.hasApiKey);
  const defaultModelInfo = modelEnv?.defaultModel || null;
  const forcedThinking = Boolean(defaultModelInfo?.forcedThinking);
  const envState = (detectedDecision || (ldraft.learnModelMode === 'custom' && customConfigured))
    ? 'detected'
    : (forcedThinking ? 'forced_thinking' : 'none');
  const activeDecisionName = ldraft.learnModelMode === 'custom' && customConfigured
    ? customModel
    : (detectedDecision?.model || customModel || '');
  const usingDecision = (ldraft.learnModelMode === 'auto' && Boolean(detectedDecision))
    || (ldraft.learnModelMode === 'custom' && customConfigured);
  const defaultModelDisplay = defaultModelInfo?.model
    ? (defaultModelInfo.provider ? `${defaultModelInfo.provider} / ${defaultModelInfo.model}` : defaultModelInfo.model)
    : (model || t('settings.learn.optDefault.sub'));
  const pillKey = ldraft.learnModelMode === 'custom' && customConfigured
    ? 'settings.learn.pill.custom'
    : (usingDecision
        ? 'settings.learn.pill.decision'
        : (forcedThinking ? 'settings.learn.pill.forced' : 'settings.learn.pill.default'));
  const pillTone = usingDecision ? 'success' : (forcedThinking ? 'warn' : 'neutral');

  const rescanModels = React.useCallback(async ({ silent = false } = {}) => {
    if (rescanningRef.current) return null;
    rescanningRef.current = true;
    setRescanning(true);
    if (!silent) setRescanMsg('');
    try {
      const fn = typeof rpc.detectLearnModels === 'function'
        ? rpc.detectLearnModels
        : (p) => callRpc('detectLearnModels', p || {});
      const res = await fn({});
      const nextEnv = res?.modelEnv || null;
      if (nextEnv) {
        setScannedEnv(nextEnv);
        setLive((prev) => ({
          ...(prev || {}),
          summary: { ...(prev?.summary || summary), modelEnv: nextEnv },
        }));
      }
      if (nextEnv?.detectedDecision?.model) {
        assistArmedUntilRef.current = 0;
        setRescanMsg(t('settings.learn.rescanFound', { model: nextEnv.detectedDecision.model }));
      } else if (!silent) {
        setRescanMsg(t('settings.learn.rescanNone'));
      }
      return nextEnv;
    } catch {
      if (!silent) loadState();
      return null;
    } finally {
      rescanningRef.current = false;
      setRescanning(false);
    }
  }, [rpc, callRpc, t, loadState, summary]);

  // Auto-recheck when returning to the settings page (focus / visibilitychange),
  // debounced & deduped so back-to-back events only trigger one detectLearnModels RPC.
  React.useEffect(() => {
    if (typeof window === 'undefined' && typeof document === 'undefined') return undefined;
    const triggerAutoRecheck = () => {
      const nowMs = Date.now();
      if (rescanningRef.current) return;
      if (nowMs - lastAutoRecheckRef.current < SETTINGS_ASSIST_RECHECK_COOLDOWN_MS) return;
      lastAutoRecheckRef.current = nowMs;
      const armed = assistArmedUntilRef.current > nowMs;
      void rescanModels({ silent: !armed });
    };
    const onFocus = () => triggerAutoRecheck();
    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        triggerAutoRecheck();
      }
    };
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('focus', onFocus);
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisible);
    }
    return () => {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', onFocus);
      }
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisible);
      }
    };
  }, [rescanModels]);

  const patchAssistDialog = (next) => {
    setAssistDialog((prev) => (prev ? { ...prev, ...next } : prev));
  };

  const copyAssistPrompt = async (promptText) => {
    const text = typeof promptText === 'string' ? promptText.trim() : '';
    try {
      if (!text || !navigator?.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(text);
      assistArmedUntilRef.current = Date.now() + SETTINGS_ASSIST_RECHECK_TTL_MS;
      setAssistDialog(null);
      setAssistState({ shown: true, tone: 'info', text: t('settings.learn.assist.copied') });
    } catch {
      patchAssistDialog({ phase: 'error', message: t('settings.learn.assist.copyFailed') });
    }
  };

  const openAssistDialog = async () => {
    if (assistBusyRef.current) return;
    setAssistState({ shown: false, tone: '', text: '' });
    setAssistDialog({ view: 'loading', phase: 'idle', message: '', canDispatch: true });
    let prepared = null;
    try {
      const fn = typeof rpc.prepareDecisionAssist === 'function'
        ? rpc.prepareDecisionAssist
        : (p) => callRpc('prepareDecisionAssist', p || {});
      prepared = await fn({ locale });
    } catch {
      prepared = {
        canDispatch: caps?.dispatch !== false,
        workspaces: [],
        defaultWorkspaceId: '',
        models: null,
        prompt: settingsAssistFallbackPrompt(locale),
      };
    }
    const models = await settingsAssistModelOptions(ctx, prepared);
    setAssistDialog(
      settingsAssistDialogState({
        ctx,
        prepared,
        models,
        locale,
        fallbackWorkspaceLabel: t('settings.learn.assist.workspaceFallback'),
      })
    );
  };

  const startAssistSession = async () => {
    if (!assistDialog || assistDialog.view !== 'form' || assistBusyRef.current) return;
    assistBusyRef.current = true;
    patchAssistDialog({ phase: 'opening', message: '' });
    try {
      const pickedWs = (assistDialog.workspaces || []).find((w) => w.value === assistDialog.workspace) || null;
      const pickedModel = assistDialog.models?.options?.find((opt) => opt.value === assistDialog.model)?.selection || null;
      const fn = typeof rpc.assistDecisionModelSetup === 'function'
        ? rpc.assistDecisionModelSetup
        : (p) => callRpc('assistDecisionModelSetup', p || {});
      const res = await fn({
        locale,
        ...(pickedWs?.workspaceId ? { workspaceId: pickedWs.workspaceId } : {}),
        ...(pickedWs?.path ? { workspacePath: pickedWs.path } : {}),
        ...(pickedModel ? { model: pickedModel } : {}),
      });
      if (!res?.sessionId) {
        throw new Error(t('settings.learn.askDshUnavailable'));
      }
      assistArmedUntilRef.current = Date.now() + SETTINGS_ASSIST_RECHECK_TTL_MS;
      setAssistDialog(null);
      setAssistState({ shown: true, tone: 'info', text: t('settings.learn.askDshHint') });
      if (typeof openSession === 'function') {
        openSession(res.sessionId);
      }
      try {
        ctx?.layout?.selectPanel?.(null);
      } catch {
        // Optional layout panel close.
      }
    } catch (err) {
      const reason = (err && typeof err.message === 'string' && err.message.trim()) || t('sidebar.error.generic');
      patchAssistDialog({
        phase: 'error',
        message: t('settings.learn.assist.failed', { reason }),
      });
    } finally {
      assistBusyRef.current = false;
    }
  };

  const assistDialogHandlers = {
    set: patchAssistDialog,
    close: () => {
      if (!assistBusyRef.current) setAssistDialog(null);
    },
    start: () => void startAssistSession(),
    copy: () => {
      if (!assistDialog) return;
      void copyAssistPrompt(assistDialog.prompt);
    },
  };

  const runManualTest = async (enableOnSuccess) => {
    if (manualTesting) return;
    const baseUrl = manualUrl.trim();
    const modelId = manualModel.trim();
    const apiKey = manualKey.trim() || ldraft.learnDecisionApiKey || '';
    setManualTesting(true);
    setManualMsg({ tone: '', text: t('settings.learn.manual.testing') });
    try {
      const fn = typeof rpc.testDecisionModel === 'function'
        ? rpc.testDecisionModel
        : (p) => callRpc('testDecisionModel', p || {});
      const res = await fn({ baseUrl, model: modelId, apiKey });
      if (res?.ok) {
        const ms = Number.isFinite(Number(res.latencyMs)) ? Math.round(Number(res.latencyMs)) : 0;
        setManualMsg({
          tone: 'ok',
          text: t(res.supportsProbabilities ? 'settings.learn.manual.testOkProb' : 'settings.learn.manual.testOk', { ms }),
        });
        if (enableOnSuccess && writable) {
          setL({
            ...ldraft,
            learnModelMode: 'custom',
            learnDecisionBaseUrl: baseUrl,
            learnDecisionModel: modelId,
            learnDecisionApiKey: apiKey,
          });
          setManualOpen(false);
        }
      } else {
        setManualMsg({
          tone: 'error',
          text: t('settings.learn.manual.testFail', { message: res?.errorCode === 'INSECURE_URL' ? t('settings.learn.err.INSECURE_URL') : (res?.error || res?.errorCode || t('settings.learn.err.LLM_FAILED')) }),
        });
      }
    } catch (err) {
      setManualMsg({
        tone: 'error',
        text: t('settings.learn.manual.testFail', { message: err?.message || t('settings.learn.err.LLM_FAILED') }),
      });
    } finally {
      setManualTesting(false);
    }
  };
  const isRunning = running || summary.running === true;
  const appliedCount = Number.isFinite(summary.appliedCount)
    ? summary.appliedCount
    : details.rules.filter((r) => r.enabled !== false && r.source?.kind === 'learned').length;
  const suggestionCount = Number.isFinite(summary.suggestionCount) ? summary.suggestionCount : details.suggestions.length;
  const watchingCount = Number.isFinite(summary.watchingCount) ? summary.watchingCount : details.watching.length;
  const bugs = Array.isArray(live?.bugs) && live.bugs.length ? live.bugs : details.bugs;
  const bugCount = Number.isFinite(summary.bugCount) ? Math.max(summary.bugCount, bugs.length) : bugs.length;

  const runNow = async () => {
    if (isRunning) return;
    setRunning(true);
    setRunMsg({ tone: '', text: '' });
    try {
      const res = await rpc.learnNow({});
      const applied = Array.isArray(res?.applied) ? res.applied.length : Number(res?.applied) || 0;
      const suggestions = Array.isArray(res?.suggestions) ? res.suggestions.length : Number(res?.suggestions) || 0;
      const watching = Array.isArray(res?.watching) ? res.watching.length : Number(res?.watching) || 0;
      const batchesDone = Number(res?.batchesDone) || 0;
      const partialBudgetCap = res?.status === 'budget-cap' && (batchesDone > 0 || applied > 0 || suggestions > 0 || watching > 0);
      if (partialBudgetCap) {
        setRunMsg({ tone: 'ok', text: t('settings.learn.runPartial', { applied, suggestions, watching }) });
      } else if (res?.error || res?.errorCode) {
        const msg = settingsFormatLearnError(t, res.errorCode, res.error);
        setRunMsg({ tone: 'error', text: t('settings.learn.runFailed', { message: msg }) });
      } else if (res?.fallbackUsed) {
        setRunMsg({ tone: 'ok', text: `${t('settings.learn.runDone', { applied, suggestions, watching })} · ${t('settings.learn.fallbackNotice')}` });
      } else {
        setRunMsg({ tone: 'ok', text: t('settings.learn.runDone', { applied, suggestions, watching }) });
      }
      loadState();
      if (open) loadRules();
    } catch (err) {
      const msg = err && typeof err.message === 'string' ? err.message : t('settings.checklistFailed');
      setRunMsg({ tone: 'error', text: t('settings.learn.runFailed', { message: msg }) });
    } finally {
      setRunning(false);
    }
  };

  const actRule = async (id, fn) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await fn();
      loadState();
      loadRules();
    } catch {
      // Errors surface via next refresh.
    } finally {
      setBusyId('');
    }
  };

  const copyBugs = async () => {
    if (!bugs.length) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(bugs, null, 2));
      setCopiedBugs(true);
      setTimeout(() => setCopiedBugs(false), 1800);
    } catch {
      // Clipboard may be blocked.
    }
  };

  const lastRunText = lastRun && (lastRun.at || lastRun.finishedAt)
    ? (lastRun.engine === 'decision'
        ? t('settings.learn.lastRunDecision', {
            time: settingsFormatRunTime(t, lastRun.at || lastRun.finishedAt),
            sec: Number(((Number(lastRun.durationMs) || 0) / 1000).toFixed(1)),
            n: Number(lastRun.classifications) || 0,
          })
        : t('settings.learn.lastRun', {
            time: settingsFormatRunTime(t, lastRun.at || lastRun.finishedAt),
            in: settingsFormatTokens(lastRun.inputTokens),
            out: settingsFormatTokens(lastRun.outputTokens),
          }))
    : t('settings.learn.neverRun');

  const bodyDisabled = !writable || !ldraft.learnEnabled;

  const manualFormNode = manualOpen
    ? h(
        'div',
        { className: 'slate-learn-manual', 'data-slate-learn-manual-form': 'true' },
        h(
          'div',
          { className: 'slate-learn-manual-head' },
          h('span', { className: 'slate-label' }, t('settings.learn.manual.title')),
          h('span', { className: 'slate-hint' }, t('settings.learn.manual.hint'))
        ),
        h(
          'div',
          { className: 'slate-learn-manual-grid' },
          h(
            'label',
            { className: 'slate-learn-input-wrap' },
            h('span', { className: 'slate-hint' }, t('settings.learn.manual.baseUrl')),
            h('input', {
              type: 'text',
              className: 'slate-learn-input',
              'data-slate-learn-manual-url': 'true',
              placeholder: 'https://api.example.com/v1',
              value: manualUrl,
              disabled: !writable || manualTesting,
              onChange: (e) => setManualUrl(e.target.value),
            })
          ),
          h(
            'label',
            { className: 'slate-learn-input-wrap' },
            h('span', { className: 'slate-hint' }, t('settings.learn.manual.model')),
            h('input', {
              type: 'text',
              className: 'slate-learn-input',
              'data-slate-learn-manual-model': 'true',
              placeholder: 'decision-1',
              value: manualModel,
              disabled: !writable || manualTesting,
              onChange: (e) => setManualModel(e.target.value),
            })
          ),
          h(
            'label',
            { className: 'slate-learn-input-wrap slate-learn-input-full' },
            h('span', { className: 'slate-hint' }, t('settings.learn.manual.apiKey')),
            h('input', {
              type: 'password',
              className: 'slate-learn-input',
              'data-slate-learn-manual-key': 'true',
              placeholder: customHasSavedKey ? t('settings.learn.manual.savedKeyPlaceholder') : t('settings.learn.manual.apiKeyPlaceholder'),
              value: manualKey,
              disabled: !writable || manualTesting,
              onChange: (e) => setManualKey(e.target.value),
            })
          )
        ),
        h(
          'div',
          { className: 'slate-learn-manual-foot' },
          h(
            'span',
            {
              className: manualMsg.tone === 'error' ? 'slate-error' : (manualMsg.tone === 'ok' ? 'slate-ok' : 'slate-hint'),
              'data-slate-learn-manual-msg': 'true',
            },
            manualMsg.text || t('settings.learn.manual.testHint')
          ),
          h(
            'div',
            { className: 'slate-learn-manual-btns' },
            h(
              'button',
              {
                type: 'button',
                className: 'slate-secondary',
                'data-slate-learn-manual-test': 'true',
                disabled: !writable || manualTesting || !manualUrl.trim() || !manualModel.trim(),
                onClick: () => void runManualTest(false),
              },
              manualTesting ? t('settings.learn.manual.testing') : t('settings.learn.manual.test')
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'slate-primary',
                'data-slate-learn-manual-save': 'true',
                disabled: !writable || manualTesting || !manualUrl.trim() || !manualModel.trim(),
                onClick: () => void runManualTest(true),
              },
              t('settings.learn.manual.saveEnable')
            )
          )
        )
      )
    : null;

  return h(
    'section',
    { className: 'slate-card', 'data-slate-learn': 'true', 'data-off': !ldraft.learnEnabled ? 'true' : undefined },
    h(
      'div',
      { className: 'slate-card-head' },
      h('h4', { className: 'slate-card-title' }, t('settings.learn.title')),
      h(SlateSwitch, {
        label: t('settings.learn.enabled'),
        checked: ldraft.learnEnabled,
        disabled: !writable,
        onChange: (on) => setL({ ...ldraft, learnEnabled: on }),
      })
    ),
    h('p', { className: 'slate-hint' }, t('settings.learn.hint')),
    h(
      'div',
      { className: 'slate-learn-model-box', 'data-slate-learn-model-box': 'true', 'data-env-state': envState },
      h(
        'div',
        { className: 'slate-learn-model-head' },
        h('span', { className: 'slate-label' }, t('settings.learn.model')),
        h(
          'span',
          {
            className: `slate-learn-pill is-${pillTone}`,
            'data-slate-learn-mode-pill': 'true',
            'data-slate-learn-model': 'true',
          },
          t(pillKey)
        )
      ),
      envState === 'detected'
        ? h(
            'div',
            { className: 'slate-learn-env', 'data-slate-learn-env': 'detected' },
            h(
              'div',
              { className: 'slate-learn-rec-banner', 'data-slate-learn-rec-banner': 'true' },
              h(
                'span',
                { className: 'slate-learn-rec-text' },
                h('span', { className: 'slate-learn-dot', 'aria-hidden': 'true' }),
                t('settings.learn.recBanner', { model: activeDecisionName })
              ),
              !usingDecision
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'slate-primary slate-learn-btn-sm',
                      'data-slate-learn-use-rec': 'true',
                      disabled: !writable,
                      onClick: () => setL({ ...ldraft, learnModelMode: detectedDecision ? 'auto' : 'custom' }),
                    },
                    t('settings.learn.useRec')
                  )
                : null
            ),
            h(
              'div',
              { className: 'slate-learn-cards', role: 'radiogroup', 'aria-label': t('settings.learn.model'), 'data-slate-learn-model-cards': 'true' },
              h(
                'button',
                {
                  type: 'button',
                  role: 'radio',
                  'aria-checked': usingDecision,
                  className: 'slate-learn-opt-card',
                  'data-active': usingDecision ? 'true' : 'false',
                  'data-slate-learn-opt': 'decision',
                  disabled: !writable,
                  onClick: () => setL({ ...ldraft, learnModelMode: detectedDecision ? 'auto' : 'custom' }),
                },
                h(
                  'div',
                  { className: 'slate-learn-opt-head' },
                  h('span', { className: 'slate-learn-opt-title' }, t('settings.learn.optDecision.title')),
                  h('span', { className: 'slate-learn-badge is-success' }, t('settings.learn.optDecision.badge'))
                ),
                h('div', { className: 'slate-learn-opt-mono' }, activeDecisionName),
                h('div', { className: 'slate-learn-opt-desc' }, t('settings.learn.optDecision.desc'))
              ),
              h(
                'button',
                {
                  type: 'button',
                  role: 'radio',
                  'aria-checked': !usingDecision,
                  className: 'slate-learn-opt-card',
                  'data-active': !usingDecision ? 'true' : 'false',
                  'data-slate-learn-opt': 'default',
                  disabled: !writable,
                  onClick: () => setL({ ...ldraft, learnModelMode: 'default' }),
                },
                h(
                  'div',
                  { className: 'slate-learn-opt-head' },
                  h('span', { className: 'slate-learn-opt-title' }, t('settings.learn.optDefault.title')),
                  h('span', { className: 'slate-learn-badge' }, t('settings.learn.optDefault.badge'))
                ),
                h('div', { className: 'slate-learn-opt-mono' }, defaultModelDisplay),
                h('div', { className: 'slate-learn-opt-desc' }, t('settings.learn.optDefault.desc'))
              )
            ),
            h(
              'div',
              { className: 'slate-learn-setup-row' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-secondary slate-learn-btn-sm',
                  'data-slate-learn-manual-toggle': 'true',
                  'aria-expanded': manualOpen,
                  onClick: () => setManualOpen((v) => !v),
                },
                manualOpen ? t('settings.learn.manualClose') : t('settings.learn.manualOpen')
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-text-button',
                  'data-slate-learn-rescan': 'true',
                  disabled: rescanning,
                  onClick: () => void rescanModels(),
                },
                rescanning ? t('settings.learn.rescanning') : t('settings.learn.rescan')
              ),
              rescanMsg ? h('span', { className: 'slate-hint', 'data-slate-learn-rescan-msg': 'true' }, rescanMsg) : null
            ),
            manualFormNode
          )
        : h(
            'div',
            { className: 'slate-learn-env', 'data-slate-learn-env': envState },
            h(
              'div',
              { className: 'slate-learn-fallback-row' },
              h(
                'div',
                { className: 'slate-learn-fallback-copy' },
                h('div', { className: 'slate-learn-opt-title' }, t(envState === 'forced_thinking' ? 'settings.learn.forced.title' : 'settings.learn.none.title')),
                h('div', { className: 'slate-hint' }, t(envState === 'forced_thinking' ? 'settings.learn.forced.sub' : 'settings.learn.none.sub'))
              ),
              h(
                'span',
                { className: `slate-learn-badge${envState === 'forced_thinking' ? ' is-warn' : ''}` },
                t(envState === 'forced_thinking' ? 'settings.learn.forced.badge' : 'settings.learn.none.badge')
              )
            ),
            envState === 'forced_thinking'
              ? h('div', { className: 'slate-learn-warn-box', 'data-slate-learn-forced-warn': 'true' }, t('settings.learn.forced.warn'))
              : h('p', { className: 'slate-hint', 'data-slate-learn-none-hint': 'true' }, t('settings.learn.none.hint')),
            h(
              'div',
              { className: 'slate-learn-setup-row' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-primary slate-learn-btn-sm',
                  'data-slate-learn-ask-dsh': 'true',
                  onClick: () => void openAssistDialog(),
                },
                t('settings.learn.askDsh')
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-secondary slate-learn-btn-sm',
                  'data-slate-learn-manual-toggle': 'true',
                  'aria-expanded': manualOpen,
                  onClick: () => setManualOpen((v) => !v),
                },
                manualOpen ? t('settings.learn.manualClose') : t('settings.learn.manualOpen')
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-text-button',
                  'data-slate-learn-rescan': 'true',
                  disabled: rescanning,
                  onClick: () => void rescanModels(),
                },
                rescanning ? t('settings.learn.rescanning') : t('settings.learn.rescan')
              ),
              rescanMsg ? h('span', { className: 'slate-hint', 'data-slate-learn-rescan-msg': 'true' }, rescanMsg) : null
            ),
            assistState.shown
              ? h('div', { className: `slate-learn-assist-hint is-${assistState.tone || 'info'}`, 'data-slate-learn-assist-hint': 'true' }, assistState.text)
              : null,
            manualFormNode
          )
    ),
    h(SlateAssistDialog, { t, locale, dialog: assistDialog, on: assistDialogHandlers }),
    h(SlateSegments, {
      label: t('settings.learn.frequency'),
      value: ldraft.learnFrequency,
      choices: SETTINGS_LEARN_FREQUENCIES,
      labelOf: (choice) => t(`settings.learn.freq.${choice}`),
      onChange: (choice) => setL({ ...ldraft, learnFrequency: choice }),
      disabled: bodyDisabled,
    }),
    h(
      'div',
      { className: 'slate-learn-meta' },
      usingDecision
        ? h('p', { className: 'slate-hint', 'data-slate-learn-decision-line': 'true' }, t('settings.learn.decisionModeLine'))
        : h('p', { className: 'slate-hint' }, t('settings.learn.caps', { in: settingsFormatTokens(runInputCap), out: settingsFormatTokens(runOutputCap), month: settingsFormatTokens(monthlyCap) })),
      h('p', { className: 'slate-hint', 'data-slate-learn-last': 'true' }, lastRunText),
      lastRun?.fallbackUsed ? h('p', { className: 'slate-hint', 'data-slate-learn-fallback-note': 'true' }, t('settings.learn.fallbackNotice')) : null,
      !usingDecision ? h('p', { className: 'slate-hint', 'data-slate-learn-month': 'true' }, t('settings.learn.monthUsed', { used: settingsFormatTokens(monthTokens), month: settingsFormatTokens(monthlyCap) })) : null
    ),
    h(
      'div',
      { className: 'slate-learn-actions' },
      h(
        'button',
        {
          type: 'button',
          className: 'slate-secondary',
          'data-slate-learn-run': 'true',
          disabled: isRunning,
          onClick: () => void runNow(),
        },
        isRunning ? t('settings.learn.running') : t('settings.learn.runNow')
      ),
      runMsg.text ? h('span', { className: runMsg.tone === 'error' ? 'slate-error' : 'slate-ok', role: runMsg.tone === 'error' ? 'alert' : 'status' }, runMsg.text) : null
    ),
    h(SlateToggle, {
      label: t('settings.learn.disableApplied'),
      checked: ldraft.learnDisableApplied,
      disabled: !writable,
      onChange: (on) => setL({ ...ldraft, learnDisableApplied: on }),
    }),
    caps?.mem0ExcludesSlate === false
      ? h('p', { className: 'slate-hint', 'data-slate-learn-mem0': 'true' }, t('settings.learn.mem0Note'))
      : null,
    h(
      'div',
      { className: 'slate-custom' },
      h(
        'div',
        { className: 'slate-learn-head-row' },
        h(
          'button',
          {
            type: 'button',
            className: 'slate-disclosure',
            'aria-expanded': open,
            'data-slate-learned-toggle': 'true',
            onClick: () => setOpen((v) => !v),
          },
          h('span', { className: 'slate-disclosure-mark', 'aria-hidden': 'true' }),
          t('settings.learn.learnedHeader')
        ),
        h('span', { className: 'slate-hint' }, t('settings.learn.summary', { applied: appliedCount, suggestions: suggestionCount, watching: watchingCount }))
      ),
      open
        ? h(
            'div',
            { className: 'slate-custom-body', 'data-slate-learned': 'true' },
            details.status === 'loading' ? h('p', { className: 'slate-hint' }, t('settings.loading')) : null,
            details.status === 'ready' && !details.suggestions.length && !details.rules.length
              ? h('p', { className: 'slate-hint' }, t('settings.learn.empty'))
              : null,
            details.suggestions.length
              ? h(
                  'div',
                  { className: 'slate-learn-list' },
                  h('span', { className: 'slate-label' }, t('settings.learn.confirmTitle')),
                  details.suggestions.map((cand) => {
                    const cid = cand.id || cand.candidateId || '';
                    const pid = cand.projectId || '';
                    const scope = cand.scope === 'global' ? 'global' : 'project';
                    const scopeLabel = settingsLearnScopeLabel(cand, t);
                    const text = settingsLearnPlainText(cand, t);
                    const reason = settingsLearnReasonText(cand);
                    const detailKey = `s:${cid || text}`;
                    const detailOpen = Boolean(expandedDetails[detailKey]);
                    const techExpr = settingsLearnTechExpr(cand);
                    return h(
                      'div',
                      { key: cid || text, className: 'slate-learn-item' },
                      h(
                        'div',
                        { className: 'slate-learn-item-main' },
                        h('span', { className: 'slate-learn-item-text', title: text }, text),
                        h(
                          'div',
                          { className: 'slate-learn-item-meta' },
                          reason ? h('span', { className: 'slate-learn-item-reason', title: reason }, reason) : null,
                          Number.isFinite(Number(cand.confidence))
                            ? h('span', { className: 'slate-learn-conf', 'data-slate-learn-conf': 'true' }, t('settings.learn.confidence', { pct: Math.round(Number(cand.confidence) * 100) }))
                            : null,
                          techExpr
                            ? h(
                                'button',
                                {
                                  type: 'button',
                                  className: 'slate-learn-detail-btn',
                                  'aria-expanded': detailOpen,
                                  'data-slate-learn-detail-toggle': 'true',
                                  onClick: () => toggleDetail(detailKey),
                                },
                                detailOpen ? t('settings.learn.hideDetails') : t('settings.learn.techDetails')
                              )
                            : null
                        ),
                        detailOpen && techExpr
                          ? h(
                              'div',
                              { className: 'slate-learn-tech-detail', 'data-slate-learn-detail': 'true', 'data-slate-learn-scope': scope },
                              t('settings.learn.detailLine', { scope: scopeLabel, expr: techExpr })
                            )
                          : null
                      ),
                      h(
                        'span',
                        { className: 'slate-learn-item-acts' },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'slate-secondary',
                            disabled: Boolean(busyId),
                            onClick: () => void actRule(cid, () => rpc.acceptSuggestion({ projectId: pid, candidateId: cid })),
                          },
                          t('settings.learn.remember')
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'slate-text-button',
                            disabled: Boolean(busyId),
                            onClick: () => void actRule(cid, () => rpc.dismissSuggestion({ projectId: pid, candidateId: cid })),
                          },
                          t('settings.learn.skip')
                        )
                      )
                    );
                  })
                )
              : null,
            details.rules.length
              ? h(
                  'div',
                  { className: 'slate-learn-list' },
                  h('span', { className: 'slate-label' }, t('settings.learn.activeTitle')),
                  details.rules.map((rule) => {
                    const rid = rule.id || '';
                    const disabled = rule.enabled === false;
                    const scope = rule.scope === 'global' ? 'global' : 'project';
                    const scopeLabel = settingsLearnScopeLabel(rule, t);
                    const pid = rule.projectId || '';
                    const readOnly = rule.source?.kind === 'repo';
                    const text = settingsLearnPlainText(rule, t);
                    const reason = settingsLearnReasonText(rule);
                    const detailKey = `r:${rid || text}`;
                    const detailOpen = Boolean(expandedDetails[detailKey]);
                    const techExpr = settingsLearnTechExpr(rule);
                    return h(
                      'div',
                      { key: rid || text, className: `slate-learn-item${disabled ? ' is-disabled' : ''}` },
                      h(
                        'div',
                        { className: 'slate-learn-item-main' },
                        h('span', { className: 'slate-learn-item-text', title: text }, text),
                        h(
                          'div',
                          { className: 'slate-learn-item-meta' },
                          reason ? h('span', { className: 'slate-learn-item-reason', title: reason }, reason) : null,
                          techExpr
                            ? h(
                                'button',
                                {
                                  type: 'button',
                                  className: 'slate-learn-detail-btn',
                                  'aria-expanded': detailOpen,
                                  'data-slate-learn-detail-toggle': 'true',
                                  onClick: () => toggleDetail(detailKey),
                                },
                                detailOpen ? t('settings.learn.hideDetails') : t('settings.learn.techDetails')
                              )
                            : null
                        ),
                        detailOpen && techExpr
                          ? h(
                              'div',
                              { className: 'slate-learn-tech-detail', 'data-slate-learn-detail': 'true', 'data-slate-learn-scope': scope },
                              t('settings.learn.detailLine', { scope: scopeLabel, expr: techExpr })
                            )
                          : null
                      ),
                      h(
                        'span',
                        { className: 'slate-learn-item-acts' },
                        h('span', { className: 'slate-learn-tag' }, disabled ? t('project.rules.disabled') : rule.source?.kind === 'learned' ? t('project.rules.source.learned') : rule.source?.kind === 'repo' ? t('project.rules.source.repo') : t('project.rules.source.user')),
                        !readOnly && rid
                          ? h(
                              'button',
                              {
                                type: 'button',
                                className: 'slate-text-button',
                                disabled: Boolean(busyId),
                                onClick: () =>
                                  void actRule(rid, () =>
                                    disabled
                                      ? rpc.restoreRule({ scope, projectId: pid || undefined, ruleId: rid })
                                      : rpc.revokeRule({ scope, projectId: pid || undefined, ruleId: rid })
                                  ),
                              },
                              disabled ? t('project.rules.restore') : t('project.rules.undo')
                            )
                          : null
                      )
                    );
                  })
                )
              : null,
            bugCount > 0
              ? h(
                  'div',
                  { className: 'slate-learn-bugs' },
                  h('span', { className: 'slate-hint' }, t('settings.learn.bugs', { n: bugCount })),
                  bugs.length
                    ? h(
                        'button',
                        { type: 'button', className: 'slate-text-button', 'data-slate-copy-bugs': 'true', onClick: () => void copyBugs() },
                        copiedBugs ? t('settings.learn.copied') : t('settings.learn.copyBugs')
                      )
                    : null
                )
              : null
          )
        : null
    )
  );
}

/** "Board" card (§4.9.2): the come-back summary switch and manually chosen checklists. */
function SlateBoardCard({ t, rdraft, setR, writable, projects, callRpc }) {
  const [status, setStatus] = React.useState({});
  const manual = (projects || []).filter((project) => project?.checklist?.manual === true && project.checklist.file);
  const clear = async (project) => {
    try {
      await callRpc('clearChecklistSource', { projectId: project.projectId, revision: project.revision ?? 0 });
      setStatus((current) => ({ ...current, [project.projectId]: 'cleared' }));
    } catch {
      setStatus((current) => ({ ...current, [project.projectId]: 'failed' }));
    }
  };
  const restore = async () => {
    try {
      for (const project of projects || []) {
        if (project?.projectId) await callRpc('setChecklistHint', { projectId: project.projectId, kind: null, action: 'resetAll' });
      }
      setStatus((current) => ({ ...current, hints: 'restored' }));
    } catch {
      setStatus((current) => ({ ...current, hints: 'failed' }));
    }
  };
  return h(
    'section',
    { className: 'slate-card', 'data-slate-board': 'true' },
    h('h4', { className: 'slate-card-title' }, t('settings.card.board')),
    h(SlateToggle, { label: t('settings.awaySummary'), checked: rdraft.awaySummary, disabled: !writable, onChange: (on) => setR({ ...rdraft, awaySummary: on }) }),
    manual.length
      ? h(
          'div',
          { className: 'slate-field', 'data-slate-checklists': 'true' },
          h('span', { className: 'slate-label' }, t('settings.checklist')),
          manual.map((project) =>
            h(
              'div',
              { key: project.projectId, className: 'slate-list-row' },
              h(
                'span',
                null,
                (() => {
                  const projectLabel = project.projectId === 'unassigned'
                    ? t('sidebar.project.unassigned')
                    : (project.name || ovAnonymousProjectName(project.projectId, t('sidebar.project.unassigned')));
                  return project.checklist.section
                    ? t('settings.checklistRow', { project: projectLabel, file: project.checklist.file, section: project.checklist.section })
                    : t('settings.checklistRowFile', { project: projectLabel, file: project.checklist.file });
                })()
              ),
              status[project.projectId] === 'failed' ? h('span', { className: 'slate-error' }, t('settings.checklistFailed')) : null,
              h('button', { type: 'button', className: 'slate-secondary', disabled: status[project.projectId] === 'cleared', onClick: () => void clear(project) }, t('settings.checklistClear'))
            )
          )
        )
      : null,
    h('p', { className: 'slate-hint' }, t('settings.checklistHint')),
    h(
      'div',
      { className: 'slate-inline' },
      h('button', { type: 'button', className: 'slate-text-button', 'data-slate-restore-hints': 'true', onClick: () => void restore() }, t('settings.checklistRestoreHints')),
      status.hints === 'restored' ? h('span', { className: 'slate-ok' }, t('settings.checklistHintsRestored')) : null,
      status.hints === 'failed' ? h('span', { className: 'slate-error' }, t('settings.checklistFailed')) : null
    )
  );
}

/** A bare switch (card title row). */
function SlateSwitch({ label, checked, onChange, disabled }) {
  return h(
    'button',
    { type: 'button', className: 'slate-toggle', role: 'switch', 'aria-checked': checked, 'aria-label': label, 'data-on': checked ? 'true' : 'false', disabled, onClick: () => onChange(!checked) },
    h('span')
  );
}

/** Family rows on the "Works with" card, in this order (§4.9.2). */
const SETTINGS_FAMILY = Object.freeze([
  { key: 'strata', name: 'DSH-Strata' },
  { key: 'mem0', name: 'DSH-Mem0' },
  // `mem0Milestone` (save to memory) adds no row in this phase; when it ships, it extends
  // the DSH-Mem0 description, not a switch (user 2026-12-01).
]);
const SETTINGS_FAMILY_STATES = Object.freeze(['linked', 'installed', 'absent']);

/**
 * Sentences that depend on `detail` (family spec §2.2, Slate's page). Strata linked v3 or later
 * reads like v2. Any other detail uses the state's base sentence: linked v1, installed old, absent. Strata never reports `off`.
 * "linked v1 + save to memory" waits for Phase 2.
 */
const SETTINGS_FAMILY_DETAIL_KEYS = Object.freeze({
  strata: Object.freeze({ 'linked.v2': 'linkedV2', 'installed.new': 'installedNew', 'installed.error': 'installedError' }),
  mem0: Object.freeze({ 'installed.off': 'installedOff', 'installed.new': 'installedNew', 'installed.error': 'installedError' }),
});

/**
 * Row `{ state, detail }` from the snapshot's `capabilities.family[key]`: the `{ state, detail }`
 * object, or the older bare state string. Anything else reads as not installed.
 */
function settingsFamilyState(caps, key) {
  const reported = caps?.family?.[key];
  const state = typeof reported === 'string' ? reported : reported?.state;
  if (!SETTINGS_FAMILY_STATES.includes(state)) return { state: 'absent', detail: null };
  const detail = typeof reported?.detail === 'string' ? reported.detail : null;
  return { state, detail: state === 'absent' ? null : detail };
}

function settingsFamilyTextKey(key, state, detail) {
  // Strata v2 and every later version that links offer lines() (user 2026-12-12, SPEC §3.1 rule 5).
  if (key === 'strata' && state === 'linked' && /^v\d+$/.test(detail || '') && Number(detail.slice(1)) >= 2) detail = 'v2';
  const variant = detail ? SETTINGS_FAMILY_DETAIL_KEYS[key]?.[`${state}.${detail}`] : null;
  return `settings.family.${key}.${variant || state}`;
}

function SlateFamilyRows({ t, caps }) {
  return h(
    'ul',
    { className: 'slate-family' },
    SETTINGS_FAMILY.map(({ key, name }) => {
      const { state: st, detail } = settingsFamilyState(caps, key);
      return h(
        'li',
        { key, className: 'slate-family-row', 'data-slate-family': key, 'data-state': st, 'data-detail': detail || undefined },
        h('span', { className: 'slate-family-name' }, name),
        h(
          'span',
          { className: 'slate-family-status' },
          h('span', { className: 'slate-family-state', 'data-state': st }, t(`settings.family.state.${st}`)),
          ` · ${t(settingsFamilyTextKey(key, st, detail))}`
        )
      );
    })
  );
}

/**
 * Floating save bar (§4.9.1), same as DSH-Mem0's SaveBar: only while something is unsaved, and
 * right after a save (saved / error). Last in the page's flow, so at the end of the page it
 * sits under the Reset row instead of over it.
 */
function SlateSaveBar({ t, writable, dirty, state, onSave, onDiscard, disabled }) {
  if (!writable) return null;
  const { phase, message } = state;
  if (!dirty && phase !== 'saved' && phase !== 'error') return null;
  const tone = phase === 'error' ? 'error' : dirty ? 'warn' : 'ok';
  const busy = disabled || phase === 'saving';
  return h(
    'div',
    { className: 'slate-savebar', role: 'status', 'data-slate-savebar': tone },
    h('span', { className: 'slate-savebar-dot', 'data-tone': tone, 'aria-hidden': 'true' }),
    h('span', { className: tone === 'error' ? 'slate-savebar-text slate-error' : 'slate-savebar-text' }, tone === 'warn' ? t('settings.unsaved') : message),
    dirty ? h('button', { type: 'button', className: 'slate-secondary slate-sm', 'data-slate-discard': 'true', disabled: busy, onClick: onDiscard }, t('settings.discard')) : null,
    dirty
      ? h('button', { type: 'button', className: 'slate-primary slate-sm', 'data-slate-save': 'true', disabled: busy, onClick: onSave }, phase === 'saving' ? t('settings.saving') : t('settings.save'))
      : null
  );
}

function SlateSettingsPage({ ctx, feed, callRpc, api, openSession, getLocale, subscribeLocale }) {
  const locale = useDockLocale(getLocale, subscribeLocale);
  const t = React.useMemo(() => SLATE_I18N.createTranslator(locale), [locale]);
  const form = React.useMemo(() => {
    try {
      return ctx.configForms?.get?.(SETTINGS_ENTRY_ID) || null;
    } catch {
      return null;
    }
  }, [ctx]);
  const [snapshot, setSnapshot] = React.useState(() => form?.getSnapshot?.() || { status: 'loading' });
  const [draft, setDraft] = React.useState(null);
  const [initial, setInitial] = React.useState(null);
  const [state, setState] = React.useState({ phase: 'idle', message: '' });
  const [resetState, setResetState] = React.useState({ phase: 'idle', message: '' });
  const [confirmReset, setConfirmReset] = React.useState(false);
  const [capabilities, setCapabilities] = React.useState(() => feed.getState().snapshot?.capabilities || null);
  // M10: reminder / board keys (§4.9.2), kept apart from the M4 keys in src/settings.js.
  const [rdraft, setRdraft] = React.useState(null);
  const [rinitial, setRinitial] = React.useState(null);
  // 0.2.x: rule learning keys (FR-38).
  const [ldraft, setLdraft] = React.useState(null);
  const [linitial, setLinitial] = React.useState(null);
  const [hostSettings, setHostSettings] = React.useState(() => feed.getState().snapshot?.settings || null);
  const [projects, setProjects] = React.useState(() => feed.getState().snapshot?.projects || []);
  const [learnSummary, setLearnSummary] = React.useState(() => feed.getState().snapshot?.learnSummary || null);
  const [savedMinRev, setSavedMinRev] = React.useState(0);
  const reduced = useDockReducedMotion();

  React.useEffect(() => (form?.subscribe ? form.subscribe(() => setSnapshot(form.getSnapshot())) : undefined), [form]);
  React.useEffect(() => {
    const sync = () => {
      const snap = feed.getState().snapshot;
      setCapabilities(snap?.capabilities || null);
      setHostSettings(snap?.settings || null);
      setProjects(Array.isArray(snap?.projects) ? snap.projects : []);
      setLearnSummary(snap?.learnSummary || null);
    };
    const unsubscribe = feed.subscribe(sync);
    sync();
    return unsubscribe;
  }, [feed]);
  React.useEffect(() => {
    if (snapshot?.status !== 'ready') return;
    if (savedMinRev > 0 && typeof snapshot.revision === 'number' && snapshot.revision < savedMinRev) return;
    if (savedMinRev > 0) setSavedMinRev(0);
    const next = resolveSettings(snapshot.value);
    // Follow outside changes while nothing is being edited.
    setInitial((current) => {
      if (!current || !draft || JSON.stringify(draft) === JSON.stringify(current)) setDraft(next);
      return next;
    });
    const nextR = resolveRemindDraft(snapshot.value);
    setRinitial((current) => {
      if (!current || !rdraft || JSON.stringify(rdraft) === JSON.stringify(current)) setRdraft(nextR);
      return nextR;
    });
    const nextL = settingsResolveLearnDraft(snapshot.value);
    setLinitial((current) => {
      if (!current || !ldraft || JSON.stringify(ldraft) === JSON.stringify(current)) setLdraft(nextL);
      return nextL;
    });
  }, [snapshot, savedMinRev]);

  // As in DSH-Mem0: the saved message goes away by itself.
  React.useEffect(() => {
    if (state.phase !== 'saved') return undefined;
    const timer = setTimeout(() => setState((current) => (current.phase === 'saved' ? { phase: 'idle', message: '' } : current)), 2600);
    return () => clearTimeout(timer);
  }, [state]);

  const header = h('div', null, h('h3', { className: 'slate-title' }, t('settings.title')), h('p', { className: 'slate-sub' }, t('settings.subtitle')));
  if (!form || !draft || !initial || !rdraft || !rinitial || !ldraft || !linitial) {
    return h('div', { className: 'slate-page', 'data-slate-settings': 'true', lang: locale }, header, h('p', { className: 'slate-sub' }, t('settings.loading')));
  }

  const writable = snapshot.writable !== false;
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || remindSaveOps(rdraft, rinitial).length > 0 || settingsLearnSaveOps(ldraft, linitial).length > 0;
  const clearStatus = () => {
    setState({ phase: 'idle', message: '' });
    setResetState({ phase: 'idle', message: '' });
  };
  const set = (key) => (value) => {
    setDraft({ ...draft, [key]: value });
    clearStatus();
  };
  const setR = (next) => {
    setRdraft(next);
    clearStatus();
  };
  const setL = (next) => {
    setLdraft(next);
    clearStatus();
  };
  const discard = () => {
    setDraft(initial);
    setRdraft(rinitial);
    setLdraft(linitial);
    clearStatus();
  };

  const save = async () => {
    const baseOps = [...settingsSaveOps(draft, initial), ...remindSaveOps(rdraft, rinitial)];
    const ops = settingsDedupeOps([...baseOps, ...settingsLearnSaveOps(ldraft, linitial)]);
    if (!ops.length) return;
    setResetState({ phase: 'idle', message: '' });
    setState({ phase: 'saving', message: '' });
    const revAtSave = snapshot?.revision;
    try {
      const accepted = await form.mutate(ops, revAtSave);
      if (accepted) {
        if (typeof revAtSave === 'number') setSavedMinRev(revAtSave + 1);
        setInitial({ ...draft });
        setRinitial(normalizeRemindDraft(rdraft));
        setLinitial({ ...ldraft });
      }
      setState(accepted ? { phase: 'saved', message: SETTINGS_NEEDS_RESTART ? `${t('settings.saved')} · ${t('settings.restartHint')}` : t('settings.saved') } : { phase: 'error', message: t('settings.saveFailed') });
    } catch {
      setState({ phase: 'error', message: t('settings.saveFailed') });
    }
  };

  const reset = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    setState({ phase: 'idle', message: '' });
    setResetState({ phase: 'saving', message: '' });
    const revAtReset = snapshot?.revision;
    try {
      const accepted = await form.mutate(settingsDedupeOps([...settingsResetOps(), ...remindResetOps(), ...settingsLearnResetOps()]), revAtReset);
      if (accepted) {
        if (typeof revAtReset === 'number') setSavedMinRev(revAtReset + 1);
        setDraft({ ...DEFAULT_SETTINGS });
        setInitial({ ...DEFAULT_SETTINGS });
        setRdraft(remindDefaultDraft());
        setRinitial(remindDefaultDraft());
        setLdraft({ ...SETTINGS_LEARN_DEFAULTS });
        setLinitial({ ...SETTINGS_LEARN_DEFAULTS });
      }
      setResetState(accepted ? { phase: 'saved', message: t('settings.resetDone') } : { phase: 'error', message: t('settings.saveFailed') });
    } catch {
      setResetState({ phase: 'error', message: t('settings.saveFailed') });
    }
  };

  const caps = capabilities || {};
  const known = Boolean(capabilities);

  return h(
    'div',
    { className: 'slate-page', 'data-slate-settings': 'true', lang: locale },
    header,
    // Card order (§4.9.2 + FR-38): remind → rule learning → board → refresh → status bar → works with.
    h(SlateRemindCard, { t, rdraft, setR, writable, reduced, hasRelay: caps.strataLines === true, envLevel: remindSnapshotEnvLevel(hostSettings), notLoaded: known && caps.remind === false }),
    h(SlateLearnCard, { t, locale, ctx, ldraft, setL, writable, hostSettings, caps, learnSummary, callRpc, api, openSession }),
    h(SlateBoardCard, { t, rdraft, setR, writable, projects, callRpc }),
    h(
      'section',
      { className: 'slate-card', 'data-slate-refresh': 'true' },
      h('h4', { className: 'slate-card-title' }, t('settings.card.refresh')),
      h(SlateSegments, {
        label: t('settings.refreshSeconds'),
        value: draft.refreshSeconds,
        choices: SETTINGS_REFRESH_CHOICES,
        labelOf: (choice) => t(`settings.refresh.${choice}`),
        onChange: set('refreshSeconds'),
        disabled: !writable,
      }),
      h('p', { className: 'slate-hint' }, t('settings.refreshHint')),
      h(SlateSegments, {
        label: t('settings.recentDoneHours'),
        value: draft.recentDoneHours,
        choices: SETTINGS_RECENT_CHOICES,
        labelOf: (choice) => t(`settings.recent.${choice}`),
        onChange: set('recentDoneHours'),
        disabled: !writable,
      })
    ),
    h(
      'section',
      { className: 'slate-card', 'data-slate-dock': 'true' },
      h('h4', { className: 'slate-card-title' }, t('settings.card.dock')),
      h(SlateToggle, { label: t('settings.dockEnabled'), checked: draft.dockEnabled, disabled: !writable, onChange: set('dockEnabled') }),
      h(SlateToggle, { label: t('settings.dockDetails'), hint: t('settings.dockDetailsHint'), checked: draft.dockDetails, disabled: !writable, onChange: set('dockDetails') })
    ),
    // Status only, no switches (user 2026-12-01).
    known ? h('section', { className: 'slate-card', 'data-slate-interop': 'true' }, h('h4', { className: 'slate-card-title' }, t('settings.card.interop')), h(SlateFamilyRows, { t, caps })) : null,
    h(
      'div',
      { className: 'slate-actions' },
      h(
        'button',
        {
          type: 'button',
          className: 'slate-secondary',
          'data-slate-reset': 'true',
          disabled: !writable || state.phase === 'saving' || resetState.phase === 'saving',
          onClick: () => void reset(),
          onBlur: () => setConfirmReset(false),
        },
        confirmReset ? t('settings.resetConfirm') : t('settings.reset')
      ),
      resetState.phase === 'saved' ? h('span', { className: 'slate-ok', role: 'status' }, SETTINGS_NEEDS_RESTART ? `${resetState.message} · ${t('settings.restartHint')}` : resetState.message) : null,
      resetState.phase === 'error' ? h('span', { className: 'slate-error', role: 'alert' }, resetState.message) : null
    ),
    !writable ? h('p', { className: 'slate-error' }, t('settings.readOnly')) : null,
    h(SlateSaveBar, { t, writable, dirty, state, onSave: () => void save(), onDiscard: discard, disabled: resetState.phase === 'saving' })
  );
}

/** `plugins.bundle.config` for `@lightcheng/dsh-slate`, only where the Host offers config forms. */
function mountSlateSettings(ctx, { feed, callRpc, api, openSession, getLocale, subscribeLocale }) {
  if (typeof ctx.inject !== 'function') return;
  try {
    const localeService = ctx.get?.('locale');
    if (typeof localeService?.register === 'function') {
      ctx.effect(() => localeService.register(SETTINGS_LOCALE_NS, dictionariesWithPrefix('settings.')), 'dsh-slate: settings dictionaries');
    }
  } catch {
    // Optional.
  }
  ctx.inject(['configForms'], (child) => {
    child.slots.inject('plugins.bundle.config', () =>
      child.slots.register({ name: 'plugins.bundle.config', key: DOCK_PKG, locale: SETTINGS_LOCALE_NS }, () =>
        h(SlateSettingsPage, { ctx: child, feed, callRpc, api, openSession, getLocale, subscribeLocale })
      )
    );
  });
}
