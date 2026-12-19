// 0.3.3: temp-dir cleanup in tests must retry. On Windows a just-closed handle can leave a
// directory briefly non-empty, and `fs.rm({ recursive, force })` without `maxRetries` then fails
// with ENOTEMPTY / EBUSY / EPERM (0.3.2 main CI, Windows node 24, AC-40:
// `rmdir ...\storages\dsh-slate\v3\docs\p0123456789abcdef`). `maxRetries` only retries those
// transient codes, so a real failure still throws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));

async function testSources() {
  const out = [];
  for (const dir of [TEST_DIR, join(TEST_DIR, 'helpers')]) {
    for (const name of await readdir(dir)) {
      if (name.endsWith('.mjs')) out.push({ name: dir === TEST_DIR ? name : `helpers/${name}`, text: await readFile(join(dir, name), 'utf8') });
    }
  }
  return out;
}

test('test temp cleanup: every recursive rm() retries transient Windows errors (maxRetries)', async () => {
  const offenders = [];
  for (const { name, text } of await testSources()) {
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      // A recursive rm call on one line (the form these tests use).
      if (/\brm\([^)]*recursive:\s*true/.test(line) && !/maxRetries:\s*[1-9]/.test(line)) {
        offenders.push(`${name}:${i + 1}`);
      }
    });
  }
  assert.deepEqual(offenders, [], `recursive rm() without maxRetries: ${offenders.join(', ')}`);
});

test('AC-40 cleanup: engine-02x removes its temp dir with bounded retries', async () => {
  const text = await readFile(join(TEST_DIR, 'engine-02x.test.mjs'), 'utf8');
  const ac40 = text.slice(text.indexOf("test('AC-40:"), text.indexOf('\ntest(', text.indexOf("test('AC-40:") + 1));
  assert.match(ac40, /rm\(dir, \{ recursive: true, force: true, maxRetries: \d+, retryDelay: \d+ \}\)/);
});
