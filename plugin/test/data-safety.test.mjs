// Data-safety fixes from the 2026-12 review: unreadable rules / state files are never
// written over, rule history survives trimming, and redaction covers common key shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRulesStore, HISTORY_MAX_LINES, trimHistoryLines } from '../src/rules/store.js';
import { ruleDedupeKey } from '../src/rules/schema.js';
import { createSlateStore } from '../src/store.js';
import { ensureProjectState } from '../src/legacy.js';
import { redactSecrets } from '../src/redact.js';
import { isLoopbackHost, sanitizeDecisionBaseUrl } from '../src/settings.js';
import { testDecisionEndpoint } from '../src/learn/llm.js';

async function withTempDir(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-safety-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

const PID = 'p0123456789abcdef';

function pathRule(id, glob) {
  return { id, type: 'pathClass', match: { glob: [glob] }, effect: { class: 'doc' } };
}

// ---------------------------------------------------------------------------
// Rules file: a broken file is never written over
// ---------------------------------------------------------------------------

test('rules: after a restart, a corrupt rules file is not replaced by a learned write', async () => {
  await withTempDir(async (dir) => {
    const dshHome = join(dir, 'dsh-home');
    const first = createRulesStore({ dshHome });
    await first.writeRule('project', PID, pathRule('u.one', '**/*.pdf'), { by: 'user' });
    await first.writeRule('project', PID, pathRule('u.two', '**/*.png'), { by: 'user' });
    const filePath = join(first.paths.projectsDir, `${PID}.json`);

    // One stray comma makes the JSON unreadable.
    const broken = (await readFile(filePath, 'utf8')).replace('"rules": [', '"rules": [,');
    await writeFile(filePath, broken, 'utf8');

    // "Restart": a new store has no last-good copy in memory.
    const restarted = createRulesStore({ dshHome });
    const doc = await restarted.readProject(PID);
    assert.equal(doc.fileError, true);
    assert.equal(doc.rules.length, 0);

    const learned = { ...pathRule('l.three', '**/*.svg'), source: { kind: 'learned' } };
    await assert.rejects(
      () => restarted.writeRule('project', PID, learned, { by: 'learned', runId: 'r1' }),
      { code: 'slate/rules-file-unreadable' }
    );
    await assert.rejects(() => restarted.disableRule('project', PID, 'u.one', { by: 'user' }), { code: 'slate/rules-file-unreadable' });
    await assert.rejects(() => restarted.enableRule('project', PID, 'u.one', { by: 'user' }), { code: 'slate/rules-file-unreadable' });
    await assert.rejects(() => restarted.revertTo('project', PID, 0), { code: 'slate/rules-file-unreadable' });
    assert.equal(await readFile(filePath, 'utf8'), broken, 'the broken file is left exactly as it was');

    // Same for a file from an unknown (e.g. newer) schema, even with a last-good copy in memory.
    const newer = JSON.stringify({ schema: 'dsh-slate.rules/2', version: 9, rules: [] });
    await writeFile(filePath, newer, 'utf8');
    await assert.rejects(() => first.writeRule('project', PID, pathRule('u.four', '**/*.md')), { code: 'slate/rules-file-unreadable' });
    assert.equal(await readFile(filePath, 'utf8'), newer);

    // Once the file is fixed (or removed), writes work again.
    await rm(filePath);
    const ok = await restarted.writeRule('project', PID, pathRule('u.five', '**/*.txt'), { by: 'user' });
    assert.equal(ok.version, 1);
  });
});

test('rules: when the history line cannot be written, the rules file goes back to its previous content', async () => {
  await withTempDir(async (dir) => {
    const store = createRulesStore({ dshHome: join(dir, 'dsh-home') });
    await store.writeRule('project', PID, pathRule('u.one', '**/*.pdf'), { by: 'user' });
    const filePath = join(store.paths.projectsDir, `${PID}.json`);
    const before = await readFile(filePath, 'utf8');

    // A directory where the history file should be: every history write fails.
    await rm(store.paths.historyPath);
    await mkdir(store.paths.historyPath);

    await assert.rejects(() => store.writeRule('project', PID, pathRule('u.two', '**/*.png'), { by: 'user' }));
    assert.equal(await readFile(filePath, 'utf8'), before);
    const doc = await store.readProject(PID);
    assert.equal(doc.version, 1);
    assert.deepEqual(doc.rules.map((r) => r.id), ['u.one']);
  });
});

// ---------------------------------------------------------------------------
// Rule history: trimming keeps revert and revocations correct
// ---------------------------------------------------------------------------

test('rules: trimmed history becomes a checkpoint; revert stays exact or refuses, never guesses', async () => {
  await withTempDir(async (dir) => {
    let clock = Date.parse('2026-12-01T00:00:00.000Z');
    const store = createRulesStore({ dshHome: join(dir, 'dsh-home'), now: () => clock });
    const learned = (id, glob) => ({ ...pathRule(id, glob), source: { kind: 'learned' } });

    // v1, v2: two learned rules; v3: the user revokes the second one.
    await store.writeRule('project', PID, learned('l.a', '**/*.a'), { by: 'learned' });
    await store.writeRule('project', PID, learned('l.b', '**/*.b'), { by: 'learned' });
    await store.disableRule('project', PID, 'l.b', { by: 'user' });
    // v4: a user rule that must survive any revert.
    await store.writeRule('project', PID, pathRule('u.keep', 'keep/**'), { by: 'user' });

    // Another scope fills the shared log to its cap (written directly to keep the test fast),
    // so the next write pushes v1..v4 out.
    const other = 'pfedcba9876543210';
    const filler = Array.from({ length: HISTORY_MAX_LINES }, (_, i) => JSON.stringify({
      ts: clock + i, scope: 'project', projectId: other, action: 'add', version: i + 1, by: 'user',
      rule: { ...pathRule(`u.x${i % 3}`, `x${i % 3}/**`), source: { kind: 'user' } },
    }));
    const existing = (await readFile(store.paths.historyPath, 'utf8')).trim().split('\n');
    await writeFile(store.paths.historyPath, `${[...existing, ...filler].join('\n')}\n`, 'utf8');
    // v5 on our project, after the trim.
    clock += 1;
    await store.writeRule('project', PID, learned('l.c', '**/*.c'), { by: 'learned' });

    const raw = (await readFile(store.paths.historyPath, 'utf8')).trim().split('\n');
    assert.ok(raw.length <= HISTORY_MAX_LINES, `history stays capped (${raw.length})`);
    const all = raw.map((l) => JSON.parse(l));
    const mine = all.filter((e) => e.projectId === PID);
    const checkpoint = mine.find((e) => e.action === 'checkpoint');
    assert.ok(checkpoint, 'dropped lines of this project became a checkpoint');
    assert.equal(checkpoint.version, 4);
    assert.equal(checkpoint.complete, true);
    assert.deepEqual(checkpoint.learnedRules.map((r) => r.id).sort(), ['l.a', 'l.b']);

    // Revert to v4 (the checkpoint) is exact: l.c goes, l.b stays disabled, u.keep stays.
    const rev = await store.revertTo('project', PID, 4);
    const byId = Object.fromEntries(rev.rules.map((r) => [r.id, r]));
    assert.deepEqual(Object.keys(byId).sort(), ['l.a', 'l.b', 'u.keep']);
    assert.equal(byId['l.b'].enabled, false);

    // Versions before the checkpoint are gone: refuse instead of rebuilding from nothing.
    await assert.rejects(() => store.revertTo('project', PID, 2), { code: 'slate/history-incomplete' });

    // The user's revocation of l.b is still remembered for the 30-day window.
    const revoked = await store.revokedKeysInWindow(PID);
    assert.equal(revoked.has(ruleDedupeKey(learned('l.b', '**/*.b'))), true);
  });
});

test('rules: a missing history line blocks revert across the gap', async () => {
  await withTempDir(async (dir) => {
    const store = createRulesStore({ dshHome: join(dir, 'dsh-home') });
    const learned = (id, glob) => ({ ...pathRule(id, glob), source: { kind: 'learned' } });
    await store.writeRule('project', PID, learned('l.a', '**/*.a'), { by: 'learned' });
    await store.writeRule('project', PID, learned('l.b', '**/*.b'), { by: 'learned' });
    await store.writeRule('project', PID, learned('l.c', '**/*.c'), { by: 'learned' });

    const lines = (await readFile(store.paths.historyPath, 'utf8')).trim().split('\n');
    await writeFile(store.paths.historyPath, `${[lines[0], lines[2]].join('\n')}\n`, 'utf8');

    const v1 = await store.revertTo('project', PID, 1);
    assert.deepEqual(v1.rules.map((r) => r.id), ['l.a']);
    await assert.rejects(() => store.revertTo('project', PID, 2), { code: 'slate/history-incomplete' });
  });
});

test('trimHistoryLines: under the cap nothing changes; an incomplete scope is marked so', () => {
  const lines = ['{"a":1}', '{"b":2}'];
  assert.equal(trimHistoryLines(lines, 5, 0), lines);
  const entries = [
    { scope: 'global', projectId: null, action: 'add', version: 2, rule: { id: 'l.x', source: { kind: 'learned' } } },
    { scope: 'global', projectId: null, action: 'add', version: 3, rule: { id: 'l.y', source: { kind: 'learned' } } },
    { scope: 'global', projectId: null, action: 'add', version: 4, rule: { id: 'l.z', source: { kind: 'learned' } } },
  ].map((e) => JSON.stringify(e));
  const out = trimHistoryLines(entries, 2, 0).map((l) => JSON.parse(l));
  assert.equal(out.length, 2);
  assert.equal(out[0].action, 'checkpoint');
  assert.equal(out[0].version, 3);
  assert.equal(out[0].complete, false, 'version 1 was never in the log');
});

// ---------------------------------------------------------------------------
// Project state: a broken or newer file is never written over
// ---------------------------------------------------------------------------

test('state: a corrupt project file is not replaced by an empty project', async () => {
  await withTempDir(async (dir) => {
    const store = createSlateStore({ dshHome: join(dir, 'dsh-home') });
    await store.setChecklistSource(PID, { file: 'PLAN.md' });
    const filePath = join(store.paths.projectsDir, `${PID}.json`);
    const broken = `${(await readFile(filePath, 'utf8')).slice(0, -5)}`;
    await writeFile(filePath, broken, 'utf8');

    assert.equal(await store.readProject(PID), null);
    await assert.rejects(() => store.setChecklistSource(PID, { file: 'TODO.md' }), { code: 'slate/state-unreadable' });
    await assert.rejects(() => store.setChecklistHint(PID, 'nofile', 'off'), { code: 'slate/state-unreadable' });
    // First-run migration also sees "no state" and must not create one over the file.
    await assert.rejects(() => ensureProjectState(store, { projectId: PID, workspacePaths: [] }), { code: 'slate/state-unreadable' });
    assert.equal(await readFile(filePath, 'utf8'), broken);
  });
});

test('state: a file from a newer schema is left alone; unknown fields of a v3 file are kept', async () => {
  await withTempDir(async (dir) => {
    const store = createSlateStore({ dshHome: join(dir, 'dsh-home') });
    const filePath = join(store.paths.projectsDir, `${PID}.json`);
    await mkdir(store.paths.projectsDir, { recursive: true });

    const newer = `${JSON.stringify({ schemaVersion: 4, projectId: PID, checklist: { file: 'A.md' }, futureField: [1, 2] }, null, 2)}\n`;
    await writeFile(filePath, newer, 'utf8');
    await assert.rejects(() => store.setChecklistHint(PID, 'nobox', 'shown'), { code: 'slate/state-newer' });
    assert.equal(await readFile(filePath, 'utf8'), newer);

    // A v3 file with a field this version does not know (e.g. written by a later 0.2.x).
    const v3 = { schemaVersion: 3, projectId: PID, name: 'demo', revision: 2, futureField: { keep: true } };
    await writeFile(filePath, JSON.stringify(v3), 'utf8');
    const saved = await store.setChecklistHint(PID, 'nobox', 'shown');
    assert.equal(saved.revision, 3);
    const onDisk = JSON.parse(await readFile(filePath, 'utf8'));
    assert.deepEqual(onDisk.futureField, { keep: true });
    assert.deepEqual(onDisk.hintsShown, ['nobox']);
  });
});

test('state: known-projects.json from a newer schema is not overwritten; unknown fields are kept', async () => {
  await withTempDir(async (dir) => {
    const store = createSlateStore({ dshHome: join(dir, 'dsh-home') });
    await mkdir(store.paths.stateDir, { recursive: true });
    const newer = JSON.stringify({ schemaVersion: 5, projects: {} });
    await writeFile(store.paths.knownProjectsPath, newer, 'utf8');
    await assert.rejects(
      () => store.mutateKnownProjects((cur) => ({ ...cur, projects: { [PID]: { name: 'x', kind: 'git' } } })),
      { code: 'slate/state-newer' }
    );
    assert.equal(await readFile(store.paths.knownProjectsPath, 'utf8'), newer);

    await writeFile(store.paths.knownProjectsPath, JSON.stringify({
      schemaVersion: 3,
      revision: 1,
      extra: 'top',
      projects: { [PID]: { name: 'old', kind: 'git', aliases: [], color: 'gray' } },
    }), 'utf8');
    await store.mutateKnownProjects((cur) => ({ ...cur, projects: { ...cur.projects, [PID]: { ...cur.projects[PID], name: 'new' } } }));
    const onDisk = JSON.parse(await readFile(store.paths.knownProjectsPath, 'utf8'));
    assert.equal(onDisk.extra, 'top');
    assert.equal(onDisk.projects[PID].name, 'new');
    assert.equal(onDisk.projects[PID].color, 'gray');
  });
});

// ---------------------------------------------------------------------------
// Redaction and the decision model address
// ---------------------------------------------------------------------------

test('redaction: quoted keys, vendor prefixes, Basic auth, cookies, curl -u, mysql -p, Azure keys', () => {
  const secrets = [
    ['{"password": "hunter2"}', 'hunter2'],
    ["{'api_key':'abc123xyz'}", 'abc123xyz'],
    ['client_secret: "s3cr3t value"', 's3cr3t value'],
    ['"token":"tok_9f8e7d"', 'tok_9f8e7d'],
    ['STRIPE=sk_live_51Habcdefghijkl', 'sk_live_51Habcdefghijkl'],
    ['rk_test_51Habcdefghijkl', 'rk_test_51Habcdefghijkl'],
    ['git clone https://x/y glpat-ABCDEFGHIJKLMNOPQRST', 'glpat-ABCDEFGHIJKLMNOPQRST'],
    [`//registry.npmjs.org/:_authToken=npm_${'a'.repeat(36)}`, `npm_${'a'.repeat(36)}`],
    [`hf_${'B'.repeat(34)}`, `hf_${'B'.repeat(34)}`],
    [`gho_${'c'.repeat(36)} ghs_${'d'.repeat(36)} ghu_${'e'.repeat(36)}`, 'c'.repeat(36)],
    ['Authorization: Basic dXNlcjpwYXNz', 'dXNlcjpwYXNz'],
    ['Cookie: sid=abc123; csrftoken=xyz', 'sid=abc123'],
    ['curl -u alice:s3cret https://api.example.com', 's3cret'],
    ["curl -s --user 'bob:pw1' https://x", 'pw1'],
    ['mysql -uroot -pPass123 appdb', 'Pass123'],
    ['DefaultEndpointsProtocol=https;AccountName=acct;AccountKey=abc/def==;EndpointSuffix=core.windows.net', 'abc/def=='],
  ];
  for (const [input, secret] of secrets) {
    const out = redactSecrets(input);
    assert.ok(!out.includes(secret), `${input} -> ${out}`);
    assert.ok(out.includes('[REDACTED]'), `${input} -> ${out}`);
  }
  // Ordinary commands and fields stay as they were.
  for (const plain of ['max_tokens: 100', '"tokens": "5"', 'mysql -u root -p appdb', 'docker run -u 1000:1000 img', 'ssh -p 2222 host', 'git log -p HEAD', 'const user = "me"']) {
    assert.equal(redactSecrets(plain), plain);
  }
});

test('decision model address: https anywhere, plain http only for this machine', async () => {
  assert.equal(sanitizeDecisionBaseUrl('https://api.example.com/v1'), 'https://api.example.com/v1');
  assert.equal(sanitizeDecisionBaseUrl('http://api.example.com/v1'), '');
  assert.equal(sanitizeDecisionBaseUrl('http://192.168.1.20:8000/v1'), '');
  assert.equal(sanitizeDecisionBaseUrl('http://localhost:11434/v1'), 'http://localhost:11434/v1');
  assert.equal(sanitizeDecisionBaseUrl('http://127.0.0.1:8000/v1'), 'http://127.0.0.1:8000/v1');
  assert.equal(sanitizeDecisionBaseUrl('http://[::1]:8000/v1'), 'http://[::1]:8000/v1');
  assert.equal(isLoopbackHost('localhost.evil.com'), false);

  let called = false;
  const res = await testDecisionEndpoint(
    { baseUrl: 'http://api.example.com/v1', model: 'm', apiKey: 'sk-test-123456789' },
    { fetchImpl: async () => { called = true; throw new Error('must not be called'); } }
  );
  assert.equal(res.ok, false);
  assert.equal(res.errorCode, 'INSECURE_URL');
  assert.equal(called, false, 'the key is never sent over plain http');
});
