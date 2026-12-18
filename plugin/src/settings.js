/**
 * Settings defaults and resolution (SPEC §4.9.2 / §4.9.3).
 * Zero dependencies so the Host works even when `lib/config.js` (schemastery) fails to load.
 * M4 builds the settings page on top of this.
 */

export const AUTONOMY_LEVELS = Object.freeze(['auto', 'default', 'confirm']);
export const OTHER_SESSION_ACTIONS = Object.freeze(['board', 'send', 'spawn']);
/** Whole number inside an inclusive [min, max] range. */
export function inRange(value, [min, max]) {
  return Number.isInteger(value) && value >= min && value <= max;
}
/**
 * Keys of the removed 「提醒模型」 settings card (reminder level, master switch, per-kind
 * overrides, loop / repeat limits, waking). A stored value is ignored on read and dropped
 * (`unset`) by the next save or reset of the settings page.
 */
export const LEGACY_REMIND_KEYS = Object.freeze([
  'remindEnabled',
  'remindLevel',
  'remindTypes',
  'remindLoopThreshold',
  'remindMaxRepeats',
  'remindWakeFirstMinutes',
  'remindWakeStepMinutes',
  'remindWakeMaxHours',
  'remindWakeMax',
]);
/**
 * Keys of the removed 「规则学习」 settings card (switch, how often, model mode, token caps,
 * 先不用学到的规则). Same handling as the reminder keys: ignored on read, dropped by the next save
 * or reset. The custom decision model keys (`learnDecision*`) stay: they back 决策模型.
 */
export const LEGACY_LEARN_KEYS = Object.freeze([
  'learnEnabled',
  'learnModelMode',
  'learnFrequency',
  'learnOnSessionEnd',
  'learnDisableApplied',
  'learnRunInputCap',
  'learnRunOutputCap',
  'learnMonthlyCap',
]);
/**
 * Keys of the removed 「项目板」 and 「刷新」 settings cards (come-back summary, refresh interval,
 * how long finished sessions stay recent). They are fixed internal values now (`DEFAULT_SETTINGS`):
 * a stored value is ignored on read and dropped by the next save or reset.
 */
export const LEGACY_BOARD_KEYS = Object.freeze(['refreshSeconds', 'recentDoneHours', 'awaySummary']);
/** Every stored key of a removed settings card. */
export const LEGACY_SETTINGS_KEYS = Object.freeze([...LEGACY_REMIND_KEYS, ...LEGACY_LEARN_KEYS, ...LEGACY_BOARD_KEYS]);

/**
 * Must stay identical to the `config` block in `cordis.patch.yml`. `refreshSeconds`,
 * `recentDoneHours` and `awaySummary` are internal values (no setting since 0.3.2).
 */
export const DEFAULT_SETTINGS = Object.freeze({
  refreshSeconds: 60,
  recentDoneHours: 24,
  dockEnabled: true,
  dockDetails: false,
  offerSaveToMemory: true,
  autonomyLevel: 'default',
  handoffEnabled: true,
  otherSessionAction: 'send',
  awaySummary: true,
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
  return {
    refreshSeconds: DEFAULT_SETTINGS.refreshSeconds,
    recentDoneHours: DEFAULT_SETTINGS.recentDoneHours,
    dockEnabled: pickBool('dockEnabled'),
    dockDetails: pickBool('dockDetails'),
    offerSaveToMemory: pickBool('offerSaveToMemory'),
    autonomyLevel: pickChoice('autonomyLevel', AUTONOMY_LEVELS),
    handoffEnabled: pickBool('handoffEnabled'),
    otherSessionAction: pickChoice('otherSessionAction', OTHER_SESSION_ACTIONS),
    awaySummary: DEFAULT_SETTINGS.awaySummary,
    ...pickCustomDecision(input),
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

/**
 * The `settings` object of the snapshot (§5.3): display keys, the other-session action, the away
 * summary switch and the custom 决策模型 (address and ID only; never the API key).
 */
export function snapshotSettings(settings) {
  const s = settings && typeof settings === 'object' ? settings : DEFAULT_SETTINGS;
  return {
    refreshSeconds: s.refreshSeconds,
    recentDoneHours: s.recentDoneHours,
    dockEnabled: s.dockEnabled,
    dockDetails: s.dockDetails,
    offerSaveToMemory: s.offerSaveToMemory,
    otherSessionAction: OTHER_SESSION_ACTIONS.includes(s.otherSessionAction) ? s.otherSessionAction : DEFAULT_SETTINGS.otherSessionAction,
    awaySummary: s.awaySummary !== false,
    decisionModel: {
      customBaseUrl: sanitizeDecisionBaseUrl(s.learnDecisionBaseUrl),
      customModel: typeof s.learnDecisionModel === 'string' ? s.learnDecisionModel.trim() : '',
      customHasApiKey: typeof s.learnDecisionApiKey === 'string' && s.learnDecisionApiKey.trim().length > 0,
    },
  };
}

/** The custom 决策模型 (address, model ID, API key or env var name); empty means not set. */
export const DECISION_MODEL_KEYS = Object.freeze(['learnDecisionBaseUrl', 'learnDecisionModel', 'learnDecisionApiKey']);

/** Keys the settings page edits, in page order (SPEC §4.9.2); the 决策模型 keys are separate. */
export const SETTINGS_KEYS = Object.freeze(['dockEnabled', 'dockDetails', 'offerSaveToMemory']);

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

/**
 * "Restore defaults": every key unset (the custom 决策模型 too), and any stored key of the removed
 * reminder / rule learning / board / refresh cards.
 */
export function settingsResetOps() {
  return [...SETTINGS_KEYS, ...DECISION_MODEL_KEYS, ...LEGACY_SETTINGS_KEYS].map((key) => ({ op: 'unset', path: [key] }));
}

/**
 * `unset` ops for keys of the removed settings cards still present in the stored
 * config, so the next save drops them. Values are never read.
 * @param {unknown} raw stored config (plain object or volatile reference)
 */
export function settingsLegacyDropOps(raw) {
  const input = unwrapConfig(raw);
  return LEGACY_SETTINGS_KEYS.filter((key) => Object.prototype.hasOwnProperty.call(input, key)).map((key) => ({ op: 'unset', path: [key] }));
}
