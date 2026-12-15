import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  createUserMessageCache,
  extractUserMessagesFromEvents,
  normalizeQuoteText,
  sanitizeUserMessageText,
  USER_MESSAGE_CACHE_LIMIT,
  verifyUserQuote,
} from '../src/docs/user-messages.js';
import { applyUndoEdit, createEditEntry, hashDocSegment } from '../src/docs/undo.js';
import { createManagedDocStore, safeProjectDirName } from '../src/docs/managed-store.js';
import { applyEvent, createRecord } from '../src/state-machine.js';
import { createSessionIndex, createTracker } from '../src/tracker.js';
import { createSlateStore, isProjectId } from '../src/store.js';

async function withTempDir(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'slate-docs-store-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('user-messages: sanitizes secrets/paths, caps 30 msgs & 1000 chars, ignores non-user/machine notices', async () => {
  await withTempDir(async (root) => {
    const cache = createUserMessageCache({ root, now: () => 1700000000000 });
    const longMsg = `${'a'.repeat(1200)} token=sk-secretkey1234567890abcd /tmp/demo.log`;

    // Record 35 messages -> keeps newest 30, clamps long text to 1000 code points.
    for (let i = 1; i <= 35; i += 1) {
      cache.record('s-1', {
        id: `m-${i}`,
        seq: i,
        at: 1000 + i,
        text: i === 35 ? longMsg : `user msg #${i} /tmp/file-${i}.txt`,
      });
    }
    await cache.flush();

    const list = cache.getMessages('s-1');
    assert.equal(list.length, USER_MESSAGE_CACHE_LIMIT);
    assert.equal(list[0].id, 'm-6');
    const last = list[list.length - 1];
    assert.equal(Array.from(last.text).length, 1000);
    assert.ok(!last.text.includes('sk-secretkey1234567890abcd'), 'secret must be redacted');
    assert.ok(list[0].text.includes('[temp path]'), 'temp path must be stripped');

    // Re-loading from disk when memory misses returns the cached entries.
    const cache2 = createUserMessageCache({ root });
    const loaded = await cache2.listMessages('s-1');
    assert.equal(loaded.length, USER_MESSAGE_CACHE_LIMIT);
    assert.equal(loaded[0].id, 'm-6');
  });
});

test('user-messages: enforces per-file byte limit and total 2 MiB pruning cap', async () => {
  await withTempDir(async (root) => {
    let clock = 1000;
    const cache = createUserMessageCache({
      root,
      now: () => (clock += 10),
      maxPerSession: 30,
      maxFileBytes: 1500,
      maxTotalBytes: 2200,
    });
    for (let i = 0; i < 12; i += 1) {
      cache.record('s-cap', { id: `u-${i}`, seq: i, at: clock, text: 'x'.repeat(200) });
    }
    await cache.flush();
    const loaded = await createUserMessageCache({ root }).listMessages('s-cap');
    assert.ok(loaded.length < 12 && loaded.length >= 1, 'per-file byte cap drops oldest messages');

    // Write additional sessions until total bytes exceeds 2200 -> old session files pruned.
    for (const sid of ['s-old-1', 's-old-2', 's-new-3']) {
      for (let j = 0; j < 6; j += 1) {
        cache.record(sid, { id: `${sid}-${j}`, seq: j, at: clock, text: 'y'.repeat(180) });
      }
    }
    await cache.flush();
    const { readdirSync, statSync } = await import('node:fs');
    const files = readdirSync(cache.cacheDir).filter((f) => f.endsWith('.json'));
    const total = files.reduce((sum, f) => sum + statSync(join(cache.cacheDir, f)).size, 0);
    assert.ok(total <= 2200, `expected pruned cache <= 2200 bytes, got ${total}`);
  });
});

test('verifyUserQuote: deterministic whitespace normalization, userMessageId check, and coldlog fallback', async () => {
  const messages = [
    { id: 'u1', seq: 1, at: 100, text: 'First decision:\n  Use PostgreSQL\tfor primary store.' },
    { id: 'u2', seq: 2, at: 200, text: 'Keep Slate zero-token when idle.' },
  ];

  // Whitespace-normalized match across newlines/tabs.
  const ok1 = verifyUserQuote(messages, { quote: 'Use   PostgreSQL for primary store.' });
  assert.equal(ok1.ok, true);
  assert.equal(ok1.matchedMessageId, 'u1');

  // Target specific userMessageId.
  const ok2 = verifyUserQuote(messages, { quote: 'zero-token when idle', userMessageId: 'u2' });
  assert.equal(ok2.ok, true);
  assert.equal(ok2.matchedMessageId, 'u2');

  const wrongMsg = verifyUserQuote(messages, { quote: 'zero-token when idle', userMessageId: 'u1' });
  assert.deepEqual(wrongMsg, { ok: false, reason: 'quote-not-found' });

  const missingMsg = verifyUserQuote(messages, { quote: 'hello', userMessageId: 'u999' });
  assert.deepEqual(missingMsg, { ok: false, reason: 'message-not-found' });

  const empty = verifyUserQuote(messages, { quote: '   \n\t  ' });
  assert.deepEqual(empty, { ok: false, reason: 'empty-quote' });

  // Coldlog fallback when cache has no entries.
  const coldEvents = [
    { type: 'user/message', seq: 1, id: 'cold-1', time: 111, data: { source: { kind: 'dsh-slate' }, content: [{ type: 'text', text: 'Slate notice' }] } },
    { type: 'user/message', seq: 2, id: 'cold-2', time: 222, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Ship PR-M1-A before PR-M1-B' }] } },
  ];
  assert.equal(extractUserMessagesFromEvents(coldEvents).length, 1);
  const coldCache = createUserMessageCache({
    coldlog: {
      available: true,
      readTail: async () => ({ events: coldEvents, tooLarge: false }),
    },
  });
  const coldMatch = await coldCache.verify('cold-sess', {
    quote: 'Ship PR-M1-A before PR-M1-B',
    userMessageId: 'cold-2',
    logPath: '/fake/log.zstd',
  });
  assert.equal(coldMatch.ok, true);
  assert.equal(coldMatch.matchedMessageId, 'cold-2');
});

test('state-machine & tracker: captures multi-turn user/message into recentUserMessages while keeping firstUserText', async () => {
  await withTempDir(async (root) => {
    const userMessageCache = createUserMessageCache({ root });
    const index = createSessionIndex();
    const tracker = createTracker({ get: () => undefined }, {
      index,
      onUserMessage: (sid, entry) => userMessageCache.record(sid, entry),
    });
    const session = { id: 'sess-live-1' };
    tracker.handleEvent(session, {
      type: 'user/message',
      id: 'um-1',
      seq: 1,
      time: 1000,
      data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'First prompt' }] },
    });
    // Non-user notice must be ignored.
    tracker.handleEvent(session, {
      type: 'user/message',
      id: 'notice-1',
      seq: 2,
      time: 1100,
      data: { source: { kind: 'dsh-slate' }, content: [{ type: 'text', text: 'Notice' }] },
    });
    // Machine delegation message must not enter recentUserMessages.
    tracker.handleEvent(session, {
      type: 'user/message',
      id: 'delegated-1',
      seq: 3,
      time: 1200,
      data: { source: { kind: 'user' }, content: [{ type: 'text', text: '[dsh-mem0:delegated tidy] clean' }] },
    });
    tracker.handleEvent(session, {
      type: 'user/message',
      id: 'um-2',
      seq: 4,
      time: 1300,
      data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Second prompt: switch to M1' }] },
    });

    const rec = index.get('sess-live-1');
    assert.equal(rec.firstUserText, 'First prompt');
    assert.equal(rec.recentUserMessages.length, 2);
    assert.equal(rec.recentUserMessages[1].id, 'um-2');
    await userMessageCache.flush();
    const cached = await userMessageCache.verify('sess-live-1', { quote: 'switch to M1' });
    assert.equal(cached.ok, true);
    assert.equal(cached.matchedMessageId, 'um-2');

    // Also verify raw reducer behavior with applyEvent.
    const r2 = createRecord('s-raw');
    assert.equal(applyEvent(r2, { type: 'user/message', seq: 1, time: 1, data: { source: { kind: 'user' }, content: 'one' } }, {}), true);
    assert.equal(applyEvent(r2, { type: 'user/message', seq: 2, time: 2, data: { source: { kind: 'user' }, content: 'two' } }, {}), true);
    assert.equal(r2.firstUserText, 'one');
    assert.equal(r2.recentUserMessages.length, 2);
  });
});

test('managed-store & undo: serialized writes, conflict-safe undo, strict isManaged, caps, and alias migration', async () => {
  await withTempDir(async (root) => {
    let clock = 5000;
    const store = createManagedDocStore({ root, now: () => (clock += 100) });
    const pid = 'p0123456789abcdef';

    // Empty default doc -> strictly NOT managed.
    await store.ensureProject(pid, { name: 'Demo' });
    assert.equal(store.isManaged(pid), false, 'empty doc.json must not mark project as managed');

    // Concurrent serialized mutations across sections do not clobber each other.
    await Promise.all([
      store.mutateDoc(pid, (doc) => {
        doc.spec.push({ id: 'sp-1', text: 'Spec item A', source: 'user', status: 'active', createdAt: clock, updatedAt: clock });
      }, { targetPath: 'spec', note: 'add spec' }),
      store.mutateDoc(pid, (doc) => {
        doc.decision.push({ id: 'dec-1', text: 'Use single write queue', source: 'user', status: 'active', createdAt: clock, updatedAt: clock });
      }, { targetPath: 'decision', note: 'add decision' }),
    ]);

    assert.equal(store.isManaged(pid), true);
    const snap = await store.readProject(pid);
    assert.equal(snap.doc.spec.length, 1);
    assert.equal(snap.doc.decision.length, 1);
    assert.equal(snap.edits.length, 2);

    // Undo succeeds when segment matches afterHash.
    const undoOk = await store.undoLastEdit(pid);
    assert.equal(undoOk.ok, true);
    assert.equal((await store.readProject(pid)).doc.decision.length, 0);

    // Conflict detection when segment changed since the edit.
    const baseDoc = { version: 1, spec: [{ id: 's1', text: 'before' }], context: [], decision: [], progress: [] };
    const afterDoc = { version: 1, spec: [{ id: 's1', text: 'after' }], context: [], decision: [], progress: [] };
    const edit = createEditEntry({
      targetFile: 'doc.json',
      targetPath: 'spec',
      before: baseDoc.spec,
      after: afterDoc.spec,
    });
    assert.equal(applyUndoEdit(afterDoc, edit).ok, true);
    const tamperedDoc = { ...afterDoc, spec: [{ id: 's1', text: 'hand-edited externally' }] };
    const conflict = applyUndoEdit(tamperedDoc, edit);
    assert.equal(conflict.ok, false);
    assert.equal(conflict.reason, 'conflict');
    assert.notEqual(hashDocSegment(tamperedDoc.spec), edit.afterHash);

    // Rules live in v3/docs/<project>/rules.json (never v3/rules) and respect cap 100.
    for (let i = 0; i < 105; i += 1) {
      await store.addRule(pid, { id: `r-${i}`, text: `Rule #${i}` });
    }
    const afterRules = await store.readProject(pid);
    assert.equal(afterRules.rules.length, 100);
    assert.ok(!existsSync(join(root, 'v3', 'rules')));

    // Caps for edits (50), handoffs (20), injections (50).
    for (let i = 0; i < 25; i += 1) await store.appendHandoff(pid, { id: `h-${i}`, summary: `h ${i}` });
    for (let i = 0; i < 55; i += 1) await store.appendInjection(pid, { id: `in-${i}`, kind: 'handoff' });
    const capped = await store.readProject(pid);
    assert.equal(capped.handoffs.length, 20);
    assert.equal(capped.injections.length, 50);

    // docs/.slate.json marks project managed even with empty doc.json.
    const repoDir = join(root, 'repo-docs');
    mkdirSync(join(repoDir, 'docs'), { recursive: true });
    writeFileSync(join(repoDir, 'docs', '.slate.json'), '{"version":1}');
    assert.equal(store.isManaged({ projectId: 'pfedcba9876543210', roots: { main: repoDir } }), true);

    // Alias migration to Mem0 colon-prefixed projectId (`git:...`) works safely across platforms.
    const mem0Pid = 'git:abcdef1234567890';
    assert.equal(isProjectId(mem0Pid), true);
    assert.equal(safeProjectDirName(mem0Pid).includes(':'), false);
    const mig = await store.migrateByAliases(mem0Pid, [pid]);
    assert.deepEqual(mig.migrated, [pid]);
    assert.equal(existsSync(join(root, 'v3', 'docs', pid)), false);
    assert.equal(store.isManaged(mem0Pid), true);
    assert.equal(store.isManaged(pid), true, 'alias lookup finds migrated project');
    const migrated = await store.readProject(mem0Pid);
    assert.equal(migrated.doc.spec.length, 1);
    assert.equal(migrated.rules.length, 100);
    assert.equal(migrated.meta.projectId, mem0Pid);
    assert.ok(migrated.meta.aliases.includes(pid));

    // Also verify Slate store supports Mem0 projectId safely on Windows-unsafe colons.
    const slateStore = createSlateStore({ dshHome: root });
    await slateStore.setProjectMode(mem0Pid, 'code', { name: 'Repo', kind: 'git' });
    const loadedState = await slateStore.readProject(mem0Pid);
    assert.equal(loadedState.mode, 'code');
    assert.ok((await slateStore.listProjectIds()).includes(mem0Pid));
  });
});

test('user-messages coldlog verify finds messages older than the 30-message cache window', async () => {
  const coldEvents = [];
  for (let i = 1; i <= 40; i += 1) {
    coldEvents.push({
      type: 'user/message',
      seq: i,
      id: `cold-old-${i}`,
      time: 1000 + i,
      data: {
        source: { kind: 'user' },
        content: [{ type: 'text', text: i === 2 ? 'Early user decision: freeze SQL schema v1' : `Later turn #${i}` }],
      },
    });
  }
  const cache = createUserMessageCache({
    coldlog: {
      available: true,
      readTail: async () => ({ events: coldEvents, tooLarge: false }),
    },
  });
  // Message #2 is outside the 30-message rolling cache window, yet verify() finds it via coldlog.
  const match = await cache.verify('long-cold-sess', {
    quote: 'freeze SQL schema v1',
    userMessageId: 'cold-old-2',
    logPath: '/fake/long.zstd',
  });
  assert.equal(match.ok, true);
  assert.equal(match.matchedMessageId, 'cold-old-2');
  assert.equal(cache.getMessages('long-cold-sess').length, USER_MESSAGE_CACHE_LIMIT);
});

test('managed-store preloadAll tolerates malformed percent-encoded dir names', async () => {
  await withTempDir(async (root) => {
    const docsDir = join(root, 'v3', 'docs');
    mkdirSync(join(docsDir, '%bad%dir'), { recursive: true });
    writeFileSync(join(docsDir, '%bad%dir', 'doc.json'), '{"version":1,"spec":[{"id":"s1","text":"Keep"}]}');
    const store = createManagedDocStore({ root });
    const count = await store.preloadAll();
    assert.equal(count, 1);
    assert.equal(store.isManaged('%bad%dir'), true);
  });
});
