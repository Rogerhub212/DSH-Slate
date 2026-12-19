// SPEC §2.5.4 / §6.3.1 / AC-05: multi-frame zstd cold reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { copyFile, mkdtemp, open, readFile, rename, rm, truncate, appendFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createColdLog, parseJsonLines, scanFrames } from '../src/coldlog.js';
import { evidenceId } from '../src/state-machine.js';
import { compressFrame, ev, jsonl, rawFrame, skippableFrame } from './helpers/session-log.mjs';

const FIXTURE = new URL('./fixtures/coldlog-60frames.jsonl.zstd', import.meta.url);
const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

async function withTmp(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-slate-cold-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

/** Reference decoding: every non-skippable frame on its own, concatenated. */
function decodeAll(buf) {
  const { frames } = scanFrames(buf);
  return frames.filter((f) => !f.skippable).map((f) => zlib.zstdDecompressSync(buf.subarray(f.start, f.end)).toString('utf8')).join('');
}

function countMagic(buf) {
  let n = 0;
  for (let i = buf.indexOf(MAGIC); i >= 0; i = buf.indexOf(MAGIC, i + 1)) n += 1;
  return n;
}

test('fixture has ≥ 50 frames; the frame walk matches the file exactly and is not fooled by embedded magic bytes', async () => {
  const buf = await readFile(FIXTURE);
  const scan = scanFrames(buf);
  assert.ok(scan.frames.length >= 50, `frames: ${scan.frames.length}`);
  assert.equal(scan.corrupt, false);
  assert.equal(scan.incomplete, false);
  assert.equal(scan.end, buf.length);
  assert.equal(scan.frames.filter((f) => f.skippable).length, 1);
  // Magic bytes appear inside the skippable payload and inside a raw block: more
  // occurrences than real frame starts, yet the walk splits only at real boundaries.
  assert.ok(countMagic(buf) > scan.frames.filter((f) => !f.skippable).length);
  for (let i = 1; i < scan.frames.length; i += 1) assert.equal(scan.frames[i].start, scan.frames[i - 1].end);
  // Whole-file zstdDecompressSync stops after the first frame on some Node releases
  // (P8, host v24.21.0; also v24.19 / v26.7) and decodes every frame on others (v24.22.x).
  // Nothing relies on either: the reader hands zlib one frame at a time. Assert only that
  // the walk-and-decode result equals decoding each frame independently and concatenating.
  const independent = [];
  for (const f of scan.frames) {
    if (f.skippable) continue;
    const one = Buffer.from(buf.subarray(f.start, f.end));
    independent.push(zlib.zstdDecompressSync(one).toString('utf8'));
  }
  const walked = decodeAll(buf);
  assert.equal(walked, independent.join(''));
  assert.equal(walked.trim().startsWith('{"type":"session"'), true);
  const whole = zlib.zstdDecompressSync(buf).toString('utf8');
  assert.ok(walked.startsWith(whole), 'whole-file decode, whatever it covers, is a prefix of the frame walk');
});

test('tail read equals full per-frame decoding; header comes from the first frame', async () => {
  await withTmp(async (dir) => {
    const file = join(dir, 'session.v4.jsonl.zstd');
    await copyFile(FIXTURE, file);
    const buf = await readFile(file);
    const all = parseJsonLines(decodeAll(buf));
    const cold = createColdLog();
    assert.equal(cold.available, true);

    const full = await cold.readTail(file, { untilTurnStart: false });
    assert.equal(full.reachedHead, true);
    assert.equal(full.header.cwd, '/work/fixture-repo');
    assert.deepEqual(full.events, all.filter((e) => e.type !== 'session'));
    assert.equal(full.events.filter((e) => e.type === 'noise').length, 1, 'the raw frame holding magic bytes decodes as one frame');

    const tail = await createColdLog().readTail(file);
    const lastStart = all.map((e) => e.type).lastIndexOf('turn/start');
    assert.deepEqual(tail.events, all.slice(lastStart));
    assert.equal(tail.reachedHead, false);
    assert.equal((await cold.readHeader(file)).id, 'session-fixture-60');
  });
});

test('appending a frame walks and decodes only the new bytes', async () => {
  await withTmp(async (dir) => {
    const file = join(dir, 'session.v4.jsonl.zstd');
    await copyFile(FIXTURE, file);
    const cold = createColdLog();
    const first = await cold.readTail(file);
    const size0 = (await readFile(file)).length;
    assert.equal(cold.stats.scannedBytes, size0);
    const decodedBefore = cold.stats.decodedBytes;
    const framesBefore = cold.stats.framesDecoded;

    const extra = compressFrame(jsonl([{ type: 'assistant/message', seq: 999, data: { message: { content: [{ type: 'text', text: 'late' }] } } }]));
    await appendFile(file, extra);
    const second = await cold.readTail(file);
    assert.equal(cold.stats.scannedBytes - size0, extra.length, 'only the appended frame is walked');
    assert.equal(cold.stats.framesDecoded - framesBefore, 1, 'only the appended frame is decoded');
    assert.equal(cold.stats.decodedBytes - decodedBefore, zlib.zstdDecompressSync(extra).length);
    assert.equal(second.events.length, first.events.length + 1);
    assert.equal(second.events.at(-1).seq, 999);
  });
});

test('truncated or corrupt tails fall back to the last complete frame without throwing', async () => {
  await withTmp(async (dir) => {
    const src = await readFile(FIXTURE);
    const full = scanFrames(src);

    const cut = join(dir, 'cut.zstd');
    await writeFile(cut, src);
    await truncate(cut, src.length - 5);
    const cold = createColdLog();
    const idx = await cold.indexFile(cut);
    assert.equal(idx.corrupt, true);
    assert.equal(idx.frames.length, full.frames.length - 1);
    const tail = await cold.readTail(cut);
    assert.ok(Array.isArray(tail.events));

    const garbage = join(dir, 'garbage.zstd');
    await writeFile(garbage, Buffer.concat([src, Buffer.from('not a frame at all')]));
    const g = await createColdLog().indexFile(garbage);
    assert.equal(g.corrupt, true);
    assert.equal(g.frames.length, full.frames.length);

    // A reserved block type (3) is structural corruption.
    const badBlock = Buffer.from(rawFrame('{"a":1}\n'));
    badBlock[6] |= 0x06;
    assert.equal(scanFrames(Buffer.concat([src, badBlock])).corrupt, true);
    // Bytes cut inside a skippable frame are "incomplete", not a crash.
    const skip = skippableFrame(Buffer.alloc(40));
    assert.equal(scanFrames(Buffer.concat([src, skip.subarray(0, 20)])).incomplete, true);
  });
});

test('8 MiB decode limit, 64 MiB size limit and the no-zstd fallback', async () => {
  await withTmp(async (dir) => {
    const file = join(dir, 'session.v4.jsonl.zstd');
    await copyFile(FIXTURE, file);
    const small = createColdLog({ maxDecodedBytes: 600 });
    const limited = await small.readTail(file, { untilTurnStart: false });
    assert.equal(limited.reachedHead, false);
    assert.ok(limited.decodedBytes >= 600 && limited.decodedBytes < 600 + 2000);

    const big = createColdLog({ maxCompressedBytes: 1000 });
    const tooLarge = await big.readTail(file);
    assert.equal(tooLarge.tooLarge, true);
    assert.deepEqual(tooLarge.events, []);
    assert.equal((await big.findToolResult(file, 'call_1')).unavailable, true);

    const none = createColdLog({ zstdDecompress: null });
    assert.equal(none.available, false);
    assert.equal(await none.readTail(file), null);
    assert.equal(await none.readHeader(file), null);
  });
});

test('findToolResult locates the result for a call id; decode LRU stays within 6 files', async () => {
  await withTmp(async (dir) => {
    const cold = createColdLog();
    const files = [];
    for (let i = 0; i < 8; i += 1) {
      const f = join(dir, `s${i}.zstd`);
      await copyFile(FIXTURE, f);
      files.push(f);
    }
    const hit = await cold.findToolResult(files[0], 'call_3');
    assert.equal(hit.found, true);
    assert.match(hit.event.data.message.content[0].text, /# pass 55/);
    assert.equal((await cold.findToolResult(files[0], 'call_missing')).found, false);
    for (const f of files) await cold.readTail(f);
    assert.ok(cold.cacheSizes().decodedFiles <= 6);
  });
});

// ---------------------------------------------------------------------------
// M13 (0.2.3, AC-37): findEvidenceCall — evidence id → shell call → tool/result, for
// 「查看输出」 of earlier turns after a restart.
// ---------------------------------------------------------------------------

const SID = 'session-hist';
const HEADER = (createdAt = 1) => ({ type: 'session', version: 4, id: SID, createdAt, cwd: '/work/h', isSeeded: false, delegationDepth: 0 });

/**
 * A log whose JSONL body is cut into fixed-size pieces, one zstd frame each, so lines run
 * across frames (call and result often in different frames; result lines span several).
 * Frame alignment on newlines is only a sampled observation (plan risk 9); nothing relies on it.
 */
function historyLog({ turns = 3, callsPerTurn = 6, chunk = 160, extra = [] } = {}) {
  const events = [];
  const calls = [];
  for (let t = 1; t <= turns; t += 1) {
    events.push(ev.turnStart(t));
    for (let k = 0; k < callsPerTurn; k += 1) {
      const callId = `call_t${t}_${k}`;
      const out = `test name_t${t}_${k}\n${'.'.repeat(300)}\n[exit code: ${k === 0 ? 1 : 0}]`;
      events.push(ev.bash(callId, `npm test -- case${t}_${k}`), ev.assistant('looking'), ev.result(callId, out));
      calls.push({ turn: t, callId, out, id: evidenceId(SID, callId) });
    }
    events.push(ev.turnEnd({ kind: 'completed' }, undefined, t));
  }
  events.push(...extra);
  const body = jsonl(events);
  const frames = [compressFrame(jsonl([HEADER()]))];
  for (let i = 0; i < body.length; i += chunk) frames.push(compressFrame(body.slice(i, i + chunk)));
  return { buf: Buffer.concat(frames), calls, frameCount: frames.length, body, chunk };
}

const textOf = (found) => {
  assert.equal(found.found, true, JSON.stringify(found));
  return found.event.data.message.content[0].text;
};

test('M13: every turn\'s evidence is found after a restart, across frames; forged and cross-session ids are not', async () => {
  await withTmp(async (dir) => {
    const log = historyLog();
    assert.ok(log.frameCount >= 50, `frames: ${log.frameCount}`);
    // The fixture really has lines cut by frames, and calls whose result is in a later frame.
    const chunkOf = (offset) => Math.floor(offset / log.chunk);
    let crossing = 0;
    for (let s = 0; s < log.body.length; s = log.body.indexOf('\n', s) + 1) {
      if (chunkOf(s) !== chunkOf(log.body.indexOf('\n', s))) crossing += 1;
    }
    assert.ok(crossing > 20, `lines cross frame boundaries: ${crossing}`);
    const split = log.calls.filter((c) => chunkOf(log.body.indexOf(`"callId":"${c.callId}"`)) !== chunkOf(log.body.indexOf(`"toolCallId":"${c.callId}"`)));
    assert.ok(split.length > 0, 'some call and result sit in different frames');

    const file = join(dir, 'session.v4.jsonl.zstd');
    await writeFile(file, log.buf);
    const cold = createColdLog();
    for (const pick of [log.calls[0], log.calls[8], log.calls.at(-1)]) {
      const found = await cold.findEvidenceCall(file, SID, pick.id);
      assert.equal(found.callId, pick.callId);
      assert.equal(textOf(found), pick.out, pick.callId);
    }
    // Every call, in a fresh reader: one pass back to the head, then index hits.
    const fresh = createColdLog();
    for (const c of log.calls.slice().reverse()) assert.equal(textOf(await fresh.findEvidenceCall(file, SID, c.id)), c.out, c.callId);
    assert.equal(fresh.evidenceIndexSize(file), log.calls.length);
    assert.ok(fresh.stats.indexedFrames <= log.frameCount, 'each frame indexed at most once');

    assert.deepEqual(await cold.findEvidenceCall(file, SID, 'e0000000000000000'), { found: false });
    assert.deepEqual(await cold.findEvidenceCall(file, SID, evidenceId('session-other', log.calls[0].callId)), { found: false }, 'another session\'s id');
    assert.deepEqual(await cold.findEvidenceCall(join(dir, 'missing.zstd'), SID, log.calls[0].id), { found: false });
    assert.deepEqual(await createColdLog({ zstdDecompress: null }).findEvidenceCall(file, SID, log.calls[0].id), { found: false, unavailable: true });
  });
});

test('M13: over the decode limit → unavailable, and the next lookup goes on from where it stopped', async () => {
  await withTmp(async (dir) => {
    const log = historyLog();
    const file = join(dir, 'session.v4.jsonl.zstd');
    await writeFile(file, log.buf);
    const cold = createColdLog({ maxDecodedBytes: 1500 });
    const first = log.calls[0];
    let tries = 0;
    let found = { found: false, unavailable: true };
    while (!found.found && tries < 50) {
      tries += 1;
      found = await cold.findEvidenceCall(file, SID, first.id);
      if (!found.found) assert.equal(found.unavailable, true);
    }
    assert.ok(tries > 2, `needed several lookups: ${tries}`);
    assert.equal(textOf(found), first.out);
    assert.ok(cold.stats.indexedFrames <= log.frameCount, 'no frame indexed twice across lookups');

    // > 64 MiB compressed (limit scaled down): never decoded.
    const big = createColdLog({ maxCompressedBytes: 1000 });
    assert.deepEqual(await big.findEvidenceCall(file, SID, first.id), { found: false, unavailable: true });
    assert.equal(big.stats.decodedBytes, 0);
  });
});

test('M13: a repeated call id pairs the occurrence nearest the end of the file (plan risk 10)', async () => {
  await withTmp(async (dir) => {
    const again = () => [ev.turnStart(4), ev.bash('call_t1_0', 'npm test -- again'), ev.result('call_t1_0', 'second run\n[exit code: 0]'), ev.turnEnd({ kind: 'completed' }, undefined, 4)];
    const log = historyLog({ extra: again() });
    const file = join(dir, 'session.v4.jsonl.zstd');
    await writeFile(file, log.buf);
    assert.equal(textOf(await createColdLog().findEvidenceCall(file, SID, evidenceId(SID, 'call_t1_0'))), 'second run\n[exit code: 0]');
    // Same when the first occurrence was indexed earlier and the second is appended later.
    const base = historyLog();
    await writeFile(file, base.buf);
    const cold = createColdLog();
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, base.calls[0].id)), base.calls[0].out);
    await appendFile(file, compressFrame(jsonl(again())));
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, base.calls[0].id)), 'second run\n[exit code: 0]');
  });
});

test('M13 / AC-37: frames appended during a scan wait for the next lookup, which scans only them', async () => {
  await withTmp(async (dir) => {
    const log = historyLog();
    const file = join(dir, 'session.v4.jsonl.zstd');
    await writeFile(file, log.buf);
    const cold = createColdLog();
    const late = [ev.bash('call_late', 'npm test -- late'), ev.result('call_late', 'late output\n[exit code: 0]')];
    const appended = [compressFrame(jsonl([ev.turnStart(5)])), compressFrame(jsonl(late.slice(0, 1))), compressFrame(jsonl(late.slice(1)))];
    let injected = false;
    const found = await cold.findEvidenceCall(file, SID, log.calls[0].id, {
      async onFrame({ phase }) {
        if (injected || phase !== 'back') return;
        injected = true;
        for (const f of appended) await appendFile(file, f);
      },
    });
    assert.equal(injected, true);
    assert.equal(textOf(found), log.calls[0].out, 'answered from the snapshot taken at the start');
    const before = { frames: cold.stats.indexedFrames, decoded: cold.stats.framesDecoded };

    assert.equal(textOf(await cold.findEvidenceCall(file, SID, evidenceId(SID, 'call_late'))), 'late output\n[exit code: 0]');
    assert.equal(cold.stats.indexedFrames - before.frames, 3, 'only the 3 appended frames are indexed');
    assert.equal(cold.stats.framesDecoded - before.decoded, 3, 'and only they are decoded');
    assert.equal(cold.stats.indexRebuilds, 0);
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, log.calls[3].id)), log.calls[3].out, 'old entries kept');
    assert.equal(cold.stats.indexedFrames - before.frames, 3, 'nothing rescanned');
  });
});

test('M13 / AC-37: a half-written last frame is not indexed and is no error; once complete it is found', async () => {
  await withTmp(async (dir) => {
    const log = historyLog();
    const file = join(dir, 'session.v4.jsonl.zstd');
    await writeFile(file, log.buf);
    const cold = createColdLog();
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, log.calls.at(-1).id)), log.calls.at(-1).out);
    const frame = compressFrame(jsonl([ev.bash('call_half', 'npm test -- half'), ev.result('call_half', 'half output\n[exit code: 0]')]));
    const cut = Math.floor(frame.length / 2);
    await appendFile(file, frame.subarray(0, cut));
    const halfId = evidenceId(SID, 'call_half');
    assert.deepEqual(await cold.findEvidenceCall(file, SID, halfId), { found: false });
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, log.calls[2].id)), log.calls[2].out, 'older ids unaffected');
    assert.equal(cold.stats.indexRebuilds, 0);
    await appendFile(file, frame.subarray(cut));
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, halfId)), 'half output\n[exit code: 0]');
    assert.equal(cold.stats.indexRebuilds, 0);
  });
});

test('M13: a last line still being written (no newline yet, longer than a frame) is picked up once it ends', async () => {
  await withTmp(async (dir) => {
    const line = JSON.stringify(ev.bash('call_long', `npm test -- ${'x'.repeat(400)}`));
    const result = jsonl([ev.result('call_long', 'long output\n[exit code: 0]')]);
    const file = join(dir, 'session.v4.jsonl.zstd');
    // Header, then the call line cut into three frames with no newline in the last two.
    await writeFile(file, Buffer.concat([compressFrame(jsonl([HEADER()])), compressFrame(line.slice(0, 150)), compressFrame(line.slice(150, 300)), compressFrame(line.slice(300))]));
    const cold = createColdLog();
    const id = evidenceId(SID, 'call_long');
    assert.equal((await cold.findEvidenceCall(file, SID, id)).found, false);
    await appendFile(file, compressFrame(`\n${result}`));
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, id)), 'long output\n[exit code: 0]');
  });
});

test('M13 / AC-37: a replaced, cut or rewritten log throws the index away and rebuilds it', async () => {
  await withTmp(async (dir) => {
    const file = join(dir, 'session.v4.jsonl.zstd');
    const a = historyLog();
    await writeFile(file, a.buf);
    const cold = createColdLog();
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, a.calls[0].id)), a.calls[0].out);

    // 1. Replaced: different content under the same name (new inode).
    const tmp = join(dir, 'next.zstd');
    const events = [ev.turnStart(1), ev.bash('call_t1_0', 'make check'), ev.result('call_t1_0', 'replaced output\n[exit code: 0]'), ev.turnEnd()];
    await writeFile(tmp, Buffer.concat([compressFrame(jsonl([HEADER(2)])), compressFrame(jsonl(events))]));
    await rename(tmp, file);
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, a.calls[0].id)), 'replaced output\n[exit code: 0]');
    assert.equal(cold.stats.indexRebuilds, 1);
    assert.deepEqual(await cold.findEvidenceCall(file, SID, a.calls[5].id), { found: false }, 'old entries gone');

    // 2. Cut: truncated in place.
    await writeFile(file, a.buf);
    const cold2 = createColdLog();
    assert.equal(textOf(await cold2.findEvidenceCall(file, SID, a.calls.at(-1).id)), a.calls.at(-1).out);
    const frames = scanFrames(a.buf).frames;
    await truncate(file, frames[frames.length - 12].end);
    assert.equal((await cold2.findEvidenceCall(file, SID, a.calls.at(-1).id)).found, false, 'the cut-off call is gone');
    assert.equal(cold2.stats.indexRebuilds, 1);
    assert.equal(textOf(await cold2.findEvidenceCall(file, SID, a.calls[0].id)), a.calls[0].out);

    // 3. Rewritten in place at the same size: the last frame (a raw frame) gets other bytes.
    const lineA = jsonl([{ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'aaaa' }] } } }]);
    const lineB = lineA.replace('aaaa', 'bbbb');
    await writeFile(file, Buffer.concat([a.buf, rawFrame(lineA)]));
    const cold3 = createColdLog();
    assert.equal(textOf(await cold3.findEvidenceCall(file, SID, a.calls.at(-1).id)), a.calls.at(-1).out);
    const fh = await open(file, 'r+');
    const { size } = await fh.stat();
    await fh.write(Buffer.from(lineB), 0, lineB.length, size - lineB.length);
    await fh.close();
    assert.equal(textOf(await cold3.findEvidenceCall(file, SID, a.calls[1].id)), a.calls[1].out, 'no error, right output');
    assert.equal(cold3.stats.indexRebuilds, 1);
  });
});

test('M13: past the 2000-entry cap per file, lookups stay correct', async () => {
  await withTmp(async (dir) => {
    const frames = [compressFrame(jsonl([HEADER()]))];
    let events = [];
    for (let k = 0; k < 2100; k += 1) {
      events.push(ev.bash(`c${k}`, `npm test -- ${k}`), ev.result(`c${k}`, `out ${k}\n[exit code: 0]`));
      if (events.length >= 40) {
        frames.push(compressFrame(jsonl(events)));
        events = [];
      }
    }
    if (events.length) frames.push(compressFrame(jsonl(events)));
    const file = join(dir, 'session.v4.jsonl.zstd');
    await writeFile(file, Buffer.concat(frames));
    const cold = createColdLog();
    const out = (k) => `out ${k}\n[exit code: 0]`;
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, evidenceId(SID, 'c0'))), out(0));
    assert.ok(cold.evidenceIndexSize(file) <= 2000);
    for (const k of [5, 50, 99, 1000, 2099]) assert.equal(textOf(await cold.findEvidenceCall(file, SID, evidenceId(SID, `c${k}`))), out(k), `c${k}`);
    await appendFile(file, compressFrame(jsonl([ev.bash('c_new', 'npm test'), ev.result('c_new', 'new\n[exit code: 0]')])));
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, evidenceId(SID, 'c_new'))), 'new\n[exit code: 0]');
    assert.ok(cold.evidenceIndexSize(file) <= 2000);
    assert.equal(textOf(await cold.findEvidenceCall(file, SID, evidenceId(SID, 'c1'))), out(1), 'an entry past the cap is found by rescanning');
    assert.deepEqual(await cold.findEvidenceCall(file, SID, 'e0000000000000000'), { found: false });
  });
});
