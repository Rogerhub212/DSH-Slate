/**
 * Unit & stdio integration tests for the DSH-Slate 0.3.2 local read-only MCP server (`bin/slate-mcp.js`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createSlateMcpServer, parseCliArgs } from '../bin/slate-mcp.js';
import { normalizePath } from '../src/vendor/project-scope.js';

const ROOT = resolve(import.meta.dirname, '..');
const BIN_PATH = join(ROOT, 'bin', 'slate-mcp.js');
const FAKE_TOKEN = 'sk-' + 'mcpsecret1234567890abcd';

function cwdPid(dirPath) {
  const norm = normalizePath(dirPath);
  return `p${createHash('sha256').update(`cwd:${norm}`).digest('hex').slice(0, 16)}`;
}

function listTree(dir) {
  return readdirSync(dir, { recursive: true }).sort();
}

function runStdioMessages(args, chunks) {
  return new Promise((resolvePromise, reject) => {
    const proc = spawn(process.execPath, [BIN_PATH, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let outBuf = Buffer.alloc(0);
    let stderr = '';
    proc.stdout.on('data', (d) => { outBuf = Buffer.concat([outBuf, Buffer.isBuffer(d) ? d : Buffer.from(d)]); });
    proc.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      const messages = [];
      let buf = outBuf;
      while (buf.length > 0) {
        const head = buf.toString('utf8', 0, Math.min(buf.length, 64));
        if (/^Content-Length:\s*\d+/i.test(head)) {
          const sep = buf.indexOf('\r\n\r\n');
          if (sep < 0) break;
          const m = buf.subarray(0, sep).toString('utf8').match(/Content-Length:\s*(\d+)/i);
          const len = m ? Number(m[1]) : 0;
          const end = sep + 4 + len;
          messages.push(JSON.parse(buf.subarray(sep + 4, end).toString('utf8')));
          buf = buf.subarray(end);
          continue;
        }
        const nl = buf.indexOf('\n');
        const lineBuf = nl >= 0 ? buf.subarray(0, nl) : buf;
        const line = lineBuf.toString('utf8').trim();
        if (line) messages.push(JSON.parse(line));
        buf = nl >= 0 ? buf.subarray(nl + 1) : Buffer.alloc(0);
      }
      resolvePromise({ code, stdout: outBuf.toString('utf8'), stderr, messages });
    });
    for (const chunk of chunks) {
      proc.stdin.write(chunk);
    }
    proc.stdin.end();
  });
}

test('parseCliArgs parses --dsh-home, --cwd, and --project flags', () => {
  assert.deepEqual(
    parseCliArgs(['--dsh-home', '/tmp/h', '--cwd=/tmp/w', '--project', 'projA']),
    { dshHome: '/tmp/h', cwd: '/tmp/w', project: 'projA' },
  );
});

test('slate-mcp stdio newline-delimited JSON-RPC 2.0: read-only lookup, redaction, symlinks, zero writes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-mcp-'));
  try {
    const dshHome = join(dir, 'dsh-home');
    const repo = join(dir, 'my-alpha-repo');
    const linkRepo = join(dir, 'alpha-symlink');
    mkdirSync(repo, { recursive: true });
    symlinkSync(repo, linkRepo, process.platform === 'win32' ? 'junction' : 'dir');

    const pid = cwdPid(repo);
    const projDir = join(dshHome, 'storages', 'dsh-slate', 'v3', 'docs', pid);
    mkdirSync(projDir, { recursive: true });
    writeFileSync(join(projDir, 'meta.json'), JSON.stringify({
      projectId: pid,
      name: 'C:\\Users\\alice\\alpha-win',
      repoRoot: repo,
      promotedMem0Rules: { r_veto: { promoteStatus: 'done', promotedAt: 1000 } },
    }));
    writeFileSync(join(projDir, 'rules.json'), JSON.stringify({
      version: 1,
      items: [
        { id: 'r_veto', text: `Never push using ${FAKE_TOKEN}`, veto: true, active: true, foldId: 'fold-1' },
        { id: 'r_off', text: 'Archived inactive rule', active: false },
      ],
    }));
    writeFileSync(join(projDir, 'todos.json'), JSON.stringify({
      version: 1,
      items: [
        { id: 'td1', text: 'Verify MCP read-only path', done: false },
        { id: 'td2', text: 'Ship 0.3.1', done: true },
      ],
    }));
    writeFileSync(join(projDir, 'folds.json'), JSON.stringify({
      version: 1,
      items: [{
        foldId: 'fold-1',
        sessionId: 'sess-1',
        tier: 2,
        topic: 'Implemented export modal',
        summary: `Synced ledger using token ${FAKE_TOKEN}`,
        bullets: ['Added stdio server', `Avoided ${FAKE_TOKEN} in disk snapshots`],
        archiveRef: 'strata://archive/sess-1/fold-1',
        createdAt: '2026-12-16T12:00:00.000Z',
      }],
    }));

    const beforeDsh = listTree(dshHome);
    const beforeRepo = listTree(repo);

    const requests = [
      `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } })}\n`,
      `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`,
      `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`,
      `${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'slate_get_context', arguments: { cwd: linkRepo } } })}\n`,
      `${JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'slate_read_fold_summary', arguments: { projectId: pid, foldId: 'fold-1' } } })}\n`,
      `${JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'slate_read_fold_summary', arguments: { projectId: '../escape', foldId: 'fold-1' } } })}\n`,
    ];

    const res = await runStdioMessages(['--dsh-home', dshHome], requests);
    assert.equal(res.code, 0, res.stderr);
    assert.equal(res.messages.length, 5);

    const init = res.messages.find((m) => m.id === 1);
    assert.equal(init.result.serverInfo.name, 'dsh-slate-mcp');

    const tools = res.messages.find((m) => m.id === 2);
    assert.deepEqual(tools.result.tools.map((t) => t.name), ['slate_get_context', 'slate_read_fold_summary']);

    const ctxMsg = res.messages.find((m) => m.id === 3);
    assert.equal(ctxMsg.result.isError, false);
    const sc = ctxMsg.result.structuredContent;
    assert.equal(sc.found, true);
    assert.equal(sc.project.projectId, pid);
    assert.equal(sc.project.name, 'alpha-win', 'strips Windows parent path prefixes');
    assert.equal(sc.memories.length, 1);
    assert.equal(sc.memories[0].veto, true);
    assert.equal(sc.memories[0].global, true);
    assert.equal(sc.memories[0].text.includes(FAKE_TOKEN), false, 'redacts secret in memory');
    assert.equal(sc.todos.length, 2);
    assert.equal(sc.progressRecap.now.includes(FAKE_TOKEN), false, 'redacts secret in recap');
    assert.equal(sc.progressRecap.next, 'Verify MCP read-only path');
    assert.equal(sc.strataFolds[0].archiveRef, 'strata://archive/sess-1/fold-1');

    const foldMsg = res.messages.find((m) => m.id === 4);
    assert.equal(foldMsg.result.isError, false);
    assert.equal(foldMsg.result.structuredContent.found, true);
    assert.equal(foldMsg.result.structuredContent.fold.summary.includes(FAKE_TOKEN), false);
    assert.equal(foldMsg.result.structuredContent.fold.bullets.length, 2);

    const badMsg = res.messages.find((m) => m.id === 5);
    assert.equal(badMsg.result.isError, true, 'rejects path traversal projectId');

    // Strictly read-only: zero files or locks created in DSH_HOME or workspace.
    assert.deepEqual(listTree(dshHome), beforeDsh);
    assert.deepEqual(listTree(repo), beforeRepo);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('slate-mcp Content-Length framing and unknown project fallback', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-slate-mcp-cl-'));
  try {
    const dshHome = join(dir, 'dsh-home');
    mkdirSync(dshHome, { recursive: true });
    const unknownRepo = join(dir, 'untracked-repo');
    mkdirSync(unknownRepo, { recursive: true });

    const req1 = JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'slate_get_context', arguments: { cwd: unknownRepo } } });
    const req2 = JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'slate_read_fold_summary', arguments: { projectId: 'p0000111122223333', foldId: 'fold-missing' } } });
    const frame = (s) => `Content-Length: ${Buffer.byteLength(s, 'utf8')}\r\n\r\n${s}`;

    const res = await runStdioMessages(['--dsh-home', dshHome], [frame(req1), frame(req2)]);
    assert.equal(res.code, 0, res.stderr);
    assert.equal(res.messages.length, 2);
    assert.equal(res.messages[0].result.structuredContent.found, false);
    assert.equal(res.messages[1].result.structuredContent.found, false);

    // Direct in-process handleRequest check
    const srv = createSlateMcpServer({ dshHome });
    const ping = await srv.handleRequest({ jsonrpc: '2.0', id: 99, method: 'ping' });
    assert.deepEqual(ping, { jsonrpc: '2.0', id: 99, result: {} });
    assert.equal(existsSync(join(unknownRepo, '.slate')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
