/**
 * Settings defaults and resolution (SPEC §4.9.2 / §4.9.3, reminders §2.11.3).
 * Zero dependencies so the Host works even when `lib/config.js` (schemastery) fails to load.
 * M4 builds the settings page on top of this.
 */

export const REFRESH_SECONDS_CHOICES = Object.freeze([10, 30, 60, 300, 0]);
export const RECENT_DONE_HOURS_CHOICES = Object.freeze([2, 24, 72]);
export const REMIND_LEVELS = Object.freeze(['off', 'restrained', 'standard', 'active']);
export const AUTONOMY_LEVELS = Object.freeze(['auto', 'default', 'confirm']);
export const OTHER_SESSION_ACTIONS = Object.freeze(['board', 'send', 'spawn']);
export const REMIND_LOOP_THRESHOLD_CHOICES = Object.freeze([2, 3, 4]);
export const REMIND_MAX_REPEATS_CHOICES = Object.freeze([1, 2, 3]);
/**
 * The eight reminder kinds, in the §2.11.2 rule 9 priority order. `failing` (0.2.2, user
 * 2026-12-05) comes first: a check that ended failed is held at the turn's end before
 * anything else, and only escalates once reminding it is not enough.
 */
export const REMIND_KINDS = Object.freeze(['failing', 'gap', 'stale', 'regress', 'loop', 'conflict', 'relay', 'recon']);
/**
 * Active level waking (user 2026-12-03, §2.11.4): the first wake is immediate; the k-th
 * gap between two wakes of one session is min(first + (k − 1) × step, cap) minutes, where
 * cap = max(maxHours × 60, first) (a cap shorter than the first gap counts as the first gap;
 * step 0 = a fixed gap). `remindWakeMax` wakes per session; all of it starts over after the
 * user writes to the session.
 */
export const REMIND_WAKE_FIRST_RANGE = Object.freeze([5, 720]);
export const REMIND_WAKE_STEP_RANGE = Object.freeze([0, 720]);
export const REMIND_WAKE_HOURS_RANGE = Object.freeze([1, 24]);
export const REMIND_WAKE_MAX_RANGE = Object.freeze([1, 50]);
export const LEARN_FREQUENCIES = Object.freeze(['daily', '3days', 'weekly', 'manual']);
export const LEARN_MODEL_MODES = Object.freeze(['auto', 'default', 'custom']);
export const LEARN_RUN_INPUT_CAP_RANGE = Object.freeze([1000, 1000000]);
export const LEARN_RUN_OUTPUT_CAP_RANGE = Object.freeze([500, 100000]);
export const LEARN_MONTHLY_CAP_RANGE = Object.freeze([50000, 50000000]);
/** Minimum gap (ms) after the k-th wake (k ≥ 1). */
export function wakeGapMs(wake, k) {
  const capMin = Math.max(wake.maxHours * 60, wake.first);
  return Math.min(wake.first + (k - 1) * wake.step, capMin) * 60 * 1000;
}
/** Whole number inside an inclusive [min, max] range. */
export function inRange(value, [min, max]) {
  return Number.isInteger(value) && value >= min && value <= max;
}
/** Environment override of the level (§2.11.3): off | restrained | standard | active. */
export const REMIND_ENV = 'DSH_SLATE_REMINDERS';

const NONE = Object.freeze({ failing: false, stale: false, gap: false, loop: false, conflict: false, regress: false, relay: false, recon: false });
/**
 * Level presets (§2.11.3, user 2026-12-03): Light = failing, gap, stale, loop, conflict,
 * regress; Standard (default) adds recon and relay; Active adds waking. `relay` is further
 * gated on Strata `strataBudget` v2. `failing` is on at every level but off: it only ever
 * holds the turn open at its end (user 2026-12-05).
 */
export const REMIND_PRESETS = Object.freeze({
  off: Object.freeze({ types: NONE, loopThreshold: 3, maxRepeats: 2 }),
  restrained: Object.freeze({ types: Object.freeze({ ...NONE, failing: true, stale: true, gap: true, loop: true, conflict: true, regress: true }), loopThreshold: 3, maxRepeats: 2 }),
  standard: Object.freeze({ types: Object.freeze({ ...NONE, failing: true, stale: true, gap: true, loop: true, conflict: true, regress: true, relay: true, recon: true }), loopThreshold: 3, maxRepeats: 2 }),
  active: Object.freeze({ types: Object.freeze({ failing: true, stale: true, gap: true, loop: true, conflict: true, regress: true, relay: true, recon: true }), loopThreshold: 2, maxRepeats: 3 }),
});

/** Must stay identical to the `config` block in `cordis.patch.yml`. */
export const DEFAULT_SETTINGS = Object.freeze({
  refreshSeconds: 60,
  recentDoneHours: 24,
  dockEnabled: true,
  dockDetails: false,
  offerSaveToMemory: true,
  autonomyLevel: 'default',
  handoffEnabled: true,
  remindEnabled: false,
  remindLevel: 'standard',
  otherSessionAction: 'send',
  awaySummary: true,
  remindWakeFirstMinutes: 30,
  remindWakeStepMinutes: 30,
  remindWakeMaxHours: 6,
  remindWakeMax: 5,
  learnEnabled: false,
  learnModelMode: 'auto',
  learnFrequency: 'daily',
  learnOnSessionEnd: false,
  learnDisableApplied: false,
  learnRunInputCap: 60000,
  learnRunOutputCap: 16000,
  learnMonthlyCap: 2000000,
});

/**
 * Unwrap a schemastery volatile reference, leaving plain objects as they are
 * (same contract as DSH-Strata `lib/settings.js`).
 * @param {unknown} raw
 * @returns {Record<string, unknown>}
 */
export function unwrapConfig(raw) {
  let value = raw;
  try {
    value = raw && typeof raw.get === 'function' ? raw.get() : raw;
  } catch {
    value = null;
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/**
 * Resolve the effective settings: unknown or out-of-range values fall back to defaults.
 * @param {unknown} raw plugin `config` (plain object or volatile reference)
 * @returns {typeof DEFAULT_SETTINGS}
 */
export function resolveSettings(raw) {
  const input = unwrapConfig(raw);
  const pickChoice = (key, choices) => (choices.includes(input[key]) ? input[key] : DEFAULT_SETTINGS[key]);
  const pickBool = (key) => (typeof input[key] === 'boolean' ? input[key] : DEFAULT_SETTINGS[key]);
  const pickRange = (key, range) => (inRange(input[key], range) ? input[key] : DEFAULT_SETTINGS[key]);
  return {
    refreshSeconds: pickChoice('refreshSeconds', REFRESH_SECONDS_CHOICES),
    recentDoneHours: pickChoice('recentDoneHours', RECENT_DONE_HOURS_CHOICES),
    dockEnabled: pickBool('dockEnabled'),
    dockDetails: pickBool('dockDetails'),
    offerSaveToMemory: pickBool('offerSaveToMemory'),
    autonomyLevel: pickChoice('autonomyLevel', AUTONOMY_LEVELS),
    handoffEnabled: pickBool('handoffEnabled'),
    remindEnabled: pickBool('remindEnabled'),
    remindLevel: pickChoice('remindLevel', REMIND_LEVELS),
    otherSessionAction: pickChoice('otherSessionAction', OTHER_SESSION_ACTIONS),
    awaySummary: pickBool('awaySummary'),
    remindWakeFirstMinutes: pickRange('remindWakeFirstMinutes', REMIND_WAKE_FIRST_RANGE),
    remindWakeStepMinutes: pickRange('remindWakeStepMinutes', REMIND_WAKE_STEP_RANGE),
    remindWakeMaxHours: pickRange('remindWakeMaxHours', REMIND_WAKE_HOURS_RANGE),
    remindWakeMax: pickRange('remindWakeMax', REMIND_WAKE_MAX_RANGE),
    learnEnabled: pickBool('learnEnabled'),
    learnModelMode: pickChoice('learnModelMode', LEARN_MODEL_MODES),
    learnFrequency: pickChoice('learnFrequency', LEARN_FREQUENCIES),
    learnOnSessionEnd: pickBool('learnOnSessionEnd'),
    learnDisableApplied: pickBool('learnDisableApplied'),
    learnRunInputCap: pickRange('learnRunInputCap', LEARN_RUN_INPUT_CAP_RANGE),
    learnRunOutputCap: pickRange('learnRunOutputCap', LEARN_RUN_OUTPUT_CAP_RANGE),
    learnMonthlyCap: pickRange('learnMonthlyCap', LEARN_MONTHLY_CAP_RANGE),
    ...pickCustomDecision(input),
    // Custom reminder keys exist only once the user customises (§4.9.3): absent = follow the level.
    ...pickCustomRemind(input),
  };
}

function pickCustomDecision(input) {
  const out = {};
  if (typeof input.learnDecisionBaseUrl === 'string' && input.learnDecisionBaseUrl.trim()) {
    out.learnDecisionBaseUrl = input.learnDecisionBaseUrl.trim().slice(0, 500);
  }
  if (typeof input.learnDecisionModel === 'string' && input.learnDecisionModel.trim()) {
    out.learnDecisionModel = input.learnDecisionModel.trim().slice(0, 200);
  }
  if (typeof input.learnDecisionApiKey === 'string' && input.learnDecisionApiKey.trim()) {
    out.learnDecisionApiKey = input.learnDecisionApiKey.trim().slice(0, 500);
  }
  return out;
}

/**
 * True for `localhost`, `*.localhost`, 127.0.0.0/8 and `[::1]`.
 * @param {string} hostname as parsed by `URL` (IPv6 in brackets)
 */
export function isLoopbackHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h === '[::1]' || h === '::1') return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

/**
 * True when `raw` is a plain-http URL to another machine (refused as a decision model address).
 * @param {unknown} raw
 */
export function isInsecureDecisionBaseUrl(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return false;
  try {
    const u = new URL(text);
    return u.protocol === 'http:' && !isLoopbackHost(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Strip userinfo/query/hash from a custom base URL before exposing it in snapshots or UI.
 * Plain http is accepted only for this machine (loopback); anything else returns ''.
 * @param {unknown} raw
 * @returns {string}
 */
export function sanitizeDecisionBaseUrl(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return '';
  try {
    const u = new URL(text);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    // The API key and project text travel to this address: plain http only to this machine.
    if (u.protocol === 'http:' && !isLoopbackHost(u.hostname)) return '';
    u.username = '';
    u.password = '';
    u.search = '';
    u.hash = '';
    return u.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function pickCustomRemind(input) {
  const out = {};
  const types = input.remindTypes;
  if (types && typeof types === 'object' && !Array.isArray(types)) {
    const picked = {};
    for (const kind of REMIND_KINDS) if (typeof types[kind] === 'boolean') picked[kind] = types[kind];
    if (Object.keys(picked).length > 0) out.remindTypes = picked;
  }
  if (REMIND_LOOP_THRESHOLD_CHOICES.includes(input.remindLoopThreshold)) out.remindLoopThreshold = input.remindLoopThreshold;
  if (REMIND_MAX_REPEATS_CHOICES.includes(input.remindMaxRepeats)) out.remindMaxRepeats = input.remindMaxRepeats;
  return out;
}

/** The environment override value, or null (§2.11.3). */
export function remindEnvOverride(env = process.env) {
  const raw = typeof env?.[REMIND_ENV] === 'string' ? env[REMIND_ENV].trim().toLowerCase() : '';
  return REMIND_LEVELS.includes(raw) ? raw : null;
}

/**
 * Effective reminder settings (§2.11.3, snapshot `settings.remind`, §5.3): level, master
 * switch, custom toggles and the environment override merged.
 * - The env override replaces the level (and the switch): `off` forces reminders off.
 * - The master switch off reads as `off` but keeps the chosen level.
 * - Custom toggles start from the level preset; equal to the preset means "not custom".
 * - `relay` needs Strata `strataBudget` v2 `lines()` (`strataLines`); without it the kind is off.
 * @param {ReturnType<typeof resolveSettings>} settings
 * @param {{ env?: object, strataLines?: boolean }} [opts]
 */
export function effectiveRemind(settings, opts = {}) {
  const s = settings && typeof settings === 'object' ? settings : DEFAULT_SETTINGS;
  const envOverride = remindEnvOverride(opts.env ?? process.env);
  const chosen = REMIND_LEVELS.includes(s.remindLevel) ? s.remindLevel : DEFAULT_SETTINGS.remindLevel;
  const level = envOverride || chosen;
  const enabled = envOverride ? envOverride !== 'off' : (s.remindEnabled !== false && level !== 'off');
  const preset = REMIND_PRESETS[level];
  const types = { ...preset.types };
  let custom = false;
  if (level !== 'off') {
    for (const [kind, on] of Object.entries(s.remindTypes || {})) {
      if (REMIND_KINDS.includes(kind) && types[kind] !== on) {
        types[kind] = on;
        custom = true;
      }
    }
  }
  const loopThreshold = level !== 'off' && REMIND_LOOP_THRESHOLD_CHOICES.includes(s.remindLoopThreshold) ? s.remindLoopThreshold : preset.loopThreshold;
  const maxRepeats = level !== 'off' && REMIND_MAX_REPEATS_CHOICES.includes(s.remindMaxRepeats) ? s.remindMaxRepeats : preset.maxRepeats;
  if (loopThreshold !== preset.loopThreshold || maxRepeats !== preset.maxRepeats) custom = true;
  if (!opts.strataLines) types.relay = false;
  if (!enabled) for (const kind of REMIND_KINDS) types[kind] = false;
  const wake = {
    first: inRange(s.remindWakeFirstMinutes, REMIND_WAKE_FIRST_RANGE) ? s.remindWakeFirstMinutes : DEFAULT_SETTINGS.remindWakeFirstMinutes,
    step: inRange(s.remindWakeStepMinutes, REMIND_WAKE_STEP_RANGE) ? s.remindWakeStepMinutes : DEFAULT_SETTINGS.remindWakeStepMinutes,
    maxHours: inRange(s.remindWakeMaxHours, REMIND_WAKE_HOURS_RANGE) ? s.remindWakeMaxHours : DEFAULT_SETTINGS.remindWakeMaxHours,
    max: inRange(s.remindWakeMax, REMIND_WAKE_MAX_RANGE) ? s.remindWakeMax : DEFAULT_SETTINGS.remindWakeMax,
  };
  return { enabled, level: enabled ? level : 'off', chosenLevel: chosen, custom: enabled && custom, envOverride, types, loopThreshold, maxRepeats, wake };
}

/**
 * The `settings` object of the snapshot (§5.3): display keys, the effective `remind`, the
 * other-session action and the away summary switch. Raw reminder keys stay on the Host.
 * `opts.remind` passes the engine's own effective value (env override, hooks mounted).
 */
export function snapshotSettings(settings, opts = {}) {
  const s = settings && typeof settings === 'object' ? settings : DEFAULT_SETTINGS;
  const { chosenLevel: _chosen, ...remind } = opts.remind && typeof opts.remind === 'object' ? opts.remind : effectiveRemind(s, opts);
  return {
    refreshSeconds: s.refreshSeconds,
    recentDoneHours: s.recentDoneHours,
    dockEnabled: s.dockEnabled,
    dockDetails: s.dockDetails,
    offerSaveToMemory: s.offerSaveToMemory,
    remind,
    otherSessionAction: OTHER_SESSION_ACTIONS.includes(s.otherSessionAction) ? s.otherSessionAction : DEFAULT_SETTINGS.otherSessionAction,
    awaySummary: s.awaySummary !== false,
    learn: {
      enabled: s.learnEnabled === true,
      modelMode: LEARN_MODEL_MODES.includes(s.learnModelMode) ? s.learnModelMode : DEFAULT_SETTINGS.learnModelMode,
      customBaseUrl: sanitizeDecisionBaseUrl(s.learnDecisionBaseUrl),
      customModel: typeof s.learnDecisionModel === 'string' ? s.learnDecisionModel.trim() : '',
      customHasApiKey: typeof s.learnDecisionApiKey === 'string' && s.learnDecisionApiKey.trim().length > 0,
      frequency: LEARN_FREQUENCIES.includes(s.learnFrequency) ? s.learnFrequency : DEFAULT_SETTINGS.learnFrequency,
      onSessionEnd: s.learnOnSessionEnd === true,
      disableApplied: s.learnDisableApplied === true,
      runInputCap: inRange(s.learnRunInputCap, LEARN_RUN_INPUT_CAP_RANGE) ? s.learnRunInputCap : DEFAULT_SETTINGS.learnRunInputCap,
      runOutputCap: inRange(s.learnRunOutputCap, LEARN_RUN_OUTPUT_CAP_RANGE) ? s.learnRunOutputCap : DEFAULT_SETTINGS.learnRunOutputCap,
      monthlyCap: inRange(s.learnMonthlyCap, LEARN_MONTHLY_CAP_RANGE) ? s.learnMonthlyCap : DEFAULT_SETTINGS.learnMonthlyCap,
    },
  };
}

export const LEARN_SETTINGS_KEYS = Object.freeze([
  'learnEnabled',
  'learnModelMode',
  'learnDecisionBaseUrl',
  'learnDecisionModel',
  'learnDecisionApiKey',
  'learnFrequency',
  'learnOnSessionEnd',
  'learnDisableApplied',
  'learnRunInputCap',
  'learnRunOutputCap',
  'learnMonthlyCap',
]);

/**
 * Keys the current settings page edits, in page order (SPEC §4.9.2). The reminder and
 * board cards (M10) extend the page; their keys are in DEFAULT_SETTINGS already.
 */
export const SETTINGS_KEYS = Object.freeze(['refreshSeconds', 'recentDoneHours', 'dockEnabled', 'dockDetails', 'offerSaveToMemory']);

/**
 * Config-form ops that turn `initial` into `draft` (same semantics as DSH-Strata's
 * page): unchanged keys are skipped; a value equal to its default is `unset` so a
 * later default applies; anything else is `set`.
 * @returns {{ op: 'set' | 'unset', path: string[], value?: unknown }[]}
 */
export function settingsSaveOps(draft, initial) {
  const ops = [];
  for (const key of SETTINGS_KEYS) {
    if (draft[key] === initial[key]) continue;
    ops.push(draft[key] === DEFAULT_SETTINGS[key] ? { op: 'unset', path: [key] } : { op: 'set', path: [key], value: draft[key] });
  }
  return ops;
}

/** "Restore defaults": every key unset. */
export function settingsResetOps() {
  return SETTINGS_KEYS.map((key) => ({ op: 'unset', path: [key] }));
}
