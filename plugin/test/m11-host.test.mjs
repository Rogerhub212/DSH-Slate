// M11 Host-side pieces: snapshot `elsewhere` and the host version used to pin src/inbox.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSnapshotBody } from '../src/snapshot.js';
import { createRecord } from '../src/state-machine.js';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { findHostVersion } from '../src/host-version.js';

const T0 = Date.parse('2026-11-30T06:00:00.000Z');

function rec(id, { state = 'running', at = T0, ...extra } = {}) {
  const r = createRecord(id);
  Object.assign(r, { projectId: 'p1', state, stateAt: at, lastEventAt: at, updatedAt: at, live: true, title: `Session ${id}`, ...extra });
  return r;
}

function build(records, now) {
  const body = buildSnapshotBody({
    records,
    projects: new Map([['p1', { name: 'app', kind: 'cwd', revision: 0 }]]),
    settings: DEFAULT_SETTINGS,
    capabilities: { strata: false, strataLines: false, mem0Context: false, mem0Milestone: false, coldHistory: true, dispatch: true, hostVersion: '0.2.2-rc.5' },
    now,
    reconciledAt: now,
    eventAt: now,
  });
  return { v: 3, revision: 1, ...body };
}

test('snapshot: elsewhere only for a non-live session running in another process; no reminder fields', () => {
  const a = rec('a');
  const c = rec('c', { state: 'interrupted', live: false, runningElsewhere: true });
  const snap = build([a, c], T0 + 5000);
  const byId = Object.fromEntries(snap.sessions.map((s) => [s.id, s]));
  assert.equal(byId.c.elsewhere, true);
  assert.equal('elsewhere' in byId.a, false);
  for (const key of ['escalated', 'escalatedAt', 'takenOverBy', 'reminder']) assert.equal(key in byId.a, false, key);
  assert.equal('reminderLog' in snap.projects[0], false);
  assert.equal(snap.capabilities.hostVersion, '0.2.2-rc.5');
});

test('host version: read from the nearest @deepseek-ai/dsh* manifest above the launcher, or the bundle dsh package; null when absent', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-slate-hostver-'));
  try {
    const host = join(root, 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host');
    await mkdir(join(host, 'lib'), { recursive: true });
    await writeFile(join(host, 'lib', 'cli.js'), '');
    assert.equal(findHostVersion([join(host, 'lib', 'cli.js')]), null, 'no manifest yet');
    await writeFile(join(root, 'dsh', 'node_modules', '@deepseek-ai', 'unrelated.json'), '{}');
    await mkdir(join(root, 'dsh', 'node_modules', '@deepseek-ai', 'dsh'), { recursive: true });
    await writeFile(join(root, 'dsh', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.2.2-rc.5' }));
    assert.equal(findHostVersion([join(host, 'lib', 'cli.js')]), '0.2.2-rc.5', 'bundle dsh package found from the launcher');
    await writeFile(join(host, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh-desktop-host', version: '0.2.3' }));
    assert.equal(findHostVersion([join(host, 'lib', 'cli.js')]), '0.2.3', 'the nearest DSH manifest wins');
    await writeFile(join(host, 'package.json'), JSON.stringify({ name: 'not-dsh', version: '9.9.9' }));
    assert.equal(findHostVersion([join(host, 'lib', 'cli.js')]), '0.2.2-rc.5', 'other packages are ignored');
    assert.equal(findHostVersion([]), null);
    assert.equal(findHostVersion([undefined, '']), null);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
