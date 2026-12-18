/**
 * Project work mode (FR-33): `'code'` for projects with a software manifest, `'general'`
 * otherwise (in `'auto'`). The per-project reminder policy it used to drive went with the
 * removed guess-based reminder kinds.
 */

import { readdir } from 'node:fs/promises';

export const PROJECT_MODES = Object.freeze(['auto', 'code', 'general']);

export const CODE_MANIFEST_FILES = Object.freeze(
  new Set([
    'package.json',
    'pyproject.toml',
    'setup.py',
    'setup.cfg',
    'requirements.txt',
    'Cargo.toml',
    'go.mod',
    'pom.xml',
    'build.gradle',
    'build.gradle.kts',
    'CMakeLists.txt',
    'Makefile',
    'justfile',
    'composer.json',
    'Gemfile',
    'deno.json',
    'deno.jsonc',
    'mix.exs',
    'Package.swift',
    'pubspec.yaml',
    'stack.yaml',
    'build.zig',
    'meson.build',
    'tsconfig.json',
    'flake.nix',
    'shell.nix',
    'MODULE.bazel',
    'WORKSPACE',
    'BUILD.bazel',
    'build.sbt',
    'deps.edn',
    'project.clj',
  ]),
);

const CODE_MANIFEST_LOWER = new Set([...CODE_MANIFEST_FILES].map((name) => name.toLowerCase()));

function isCodeManifestName(name) {
  if (typeof name !== 'string' || !name) return false;
  const lower = name.toLowerCase();
  if (CODE_MANIFEST_LOWER.has(lower)) return true;
  if (lower.length > 7 && (lower.endsWith('.csproj') || lower.endsWith('.fsproj') || lower.endsWith('.vbproj'))) {
    return true;
  }
  if (lower.length > 4 && lower.endsWith('.sln')) return true;
  return false;
}

function isCodeManifestDirName(name) {
  if (typeof name !== 'string' || !name) return false;
  const lower = name.toLowerCase();
  if (lower.length > 10 && lower.endsWith('.xcodeproj')) return true;
  if (lower.length > 12 && lower.endsWith('.xcworkspace')) return true;
  return false;
}

/**
 * 0-token local heuristic: inspects project root directories for software manifest files.
 * Never throws; inaccessible or missing roots are skipped.
 * @param {string | string[]} roots
 * @returns {Promise<'code' | 'general'>}
 */
export async function detectProjectMode(roots) {
  const list = Array.isArray(roots) ? roots : typeof roots === 'string' ? [roots] : [];
  for (const raw of list) {
    const dir = typeof raw === 'string' ? raw.trim() : '';
    if (!dir) continue;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry) continue;
      if (typeof entry.isDirectory === 'function' && entry.isDirectory()) {
        if (isCodeManifestDirName(entry.name)) return 'code';
        continue;
      }
      if (isCodeManifestName(entry.name)) return 'code';
    }
  }
  return 'general';
}

/**
 * Resolve effective project mode with strict precedence:
 * manual choice (`'code' | 'general'`) > rule mode > detected mode.
 * @param {string | null | undefined} manualMode
 * @param {string | null | undefined} detectedMode
 * @param {string | null | undefined} [ruleMode]
 * @returns {'code' | 'general'}
 */
export function effectiveProjectMode(manualMode, detectedMode, ruleMode) {
  if (manualMode === 'code' || manualMode === 'general') return manualMode;
  if (ruleMode === 'code' || ruleMode === 'general') return ruleMode;
  return detectedMode === 'code' ? 'code' : 'general';
}
