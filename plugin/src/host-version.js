/**
 * The DSH version the Host runs under (M11, SPEC §4.2.4).
 *
 * In-place approval / answer goes through the Client's `uiSession.pendingInteractions` (0.3.0-rc.1)
 * or `uiSession.sessionStatus` → `pendingInteraction` (0.2.2-rc.5), which are public classes of the
 * host UI packages but not a documented plugin contract. `src/inbox.js` only enables it on host versions whose shape
 * was verified; this module tells it which version that is.
 *
 * DSH exposes no version to plugins, so the Host reads it from the nearest DSH package
 * manifest: the launcher runs `…/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js`
 * (0.2.2-rc.5), and every `@deepseek-ai/dsh*` package of one bundle carries the bundle
 * version. Read once, synchronously, at startup; never throws. `null` when not found, which
 * the adapter treats as "not verified" (jump to the session instead).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DSH_PACKAGE = /^@deepseek-ai\/dsh(?:-[a-z0-9-]+)?$/;
const MAX_LEVELS = 8;

function readManifest(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (parsed && typeof parsed.name === 'string' && DSH_PACKAGE.test(parsed.name) && typeof parsed.version === 'string' && parsed.version) {
      return parsed.version;
    }
  } catch {
    // Not there, unreadable, or not JSON: keep looking.
  }
  return null;
}

/**
 * Walk up from each start path; at every level try `package.json` and the bundle's
 * `node_modules/@deepseek-ai/dsh/package.json`.
 * @param {string[]} starts
 * @returns {string | null}
 */
export function findHostVersion(starts) {
  for (const start of starts) {
    if (typeof start !== 'string' || !start) continue;
    let dir = dirname(start);
    for (let i = 0; i < MAX_LEVELS; i += 1) {
      const v = readManifest(join(dir, 'package.json')) || readManifest(join(dir, 'node_modules', '@deepseek-ai', 'dsh', 'package.json'));
      if (v) return v;
      const up = dirname(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  return null;
}

let cached;

/** The running DSH version, or `null`. Cached for the process. */
export function hostVersion() {
  if (cached === undefined) {
    try {
      cached = findHostVersion([process.argv?.[1]].filter(Boolean));
    } catch {
      cached = null;
    }
  }
  return cached;
}
