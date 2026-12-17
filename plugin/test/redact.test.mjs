// SPEC §5.6 / §6.3.1: every redaction shape, home → ~, clamping.
import test from 'node:test';
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { clampLine, homeToTilde, redactBlock, redactLine, redactSecrets, stripHostTempPaths, HOST_TEMP_FILE, TEMP_PATH } from '../src/redact.js';

const CASES = [
  ['OpenAI key', 'key sk-proj-abcdefghijklmnop1234', 'sk-proj-abcdefghijklmnop1234'],
  ['GitHub classic', 'token ghp_abcdefghijklmnopqrstuvwxyz0123', 'ghp_abcdefghijklmnopqrstuvwxyz0123'],
  ['GitHub fine-grained', 'github_pat_11ABCDEFG0123456789_abcdefghij', 'github_pat_11ABCDEFG0123456789_abcdefghij'],
  ['Slack xoxb', 'xoxb' + '-1234567890-abcdefghij', 'xoxb' + '-1234567890-abcdefghij'],
  ['Slack xoxa', 'xoxa' + '-1234567890-abcdefghij', 'xoxa' + '-1234567890-abcdefghij'],
  ['Slack xoxp', 'xoxp' + '-1234567890-abcdefghij', 'xoxp' + '-1234567890-abcdefghij'],
  ['AWS', 'AKIA' + 'IOSFODNN7EXAMPLE', 'AKIA' + 'IOSFODNN7EXAMPLE'],
  ['Bearer', 'curl -H "Authorization: Bearer abcdef1234567890xyz"', 'abcdef1234567890xyz'],
  ['bare bearer', 'use bearer abcdef1234567890xyz now', 'abcdef1234567890xyz'],
  ['URL credentials', 'git clone https://user:hunter2pass@example.com/r.git', 'hunter2pass'],
  ['--password=', 'mysql --password=s3cretValue -u root', 's3cretValue'],
  ['--token flag', 'npm publish --token npm_abcdef123456', 'npm_abcdef123456'],
  ['*_KEY=', 'OPENAI_API_KEY=abc123xyz node run.js', 'abc123xyz'],
  ['*_TOKEN=', 'export NPM_TOKEN="tok-987654"', 'tok-987654'],
  ['*_SECRET=', 'AWS_SECRET=zzzzSECRETzzzz make deploy', 'zzzzSECRETzzzz'],
  ['JWT', 'eyJh' + 'bGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U', 'dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'],
  ['private key', '----' + '-BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----', 'MIIE'],
  ['password: (Mem0)', 'password: opensesame', 'opensesame'],
  ['密码 (Mem0)', '密码：abc123', 'abc123'],
];

test('§5.6 patterns are all redacted', () => {
  for (const [label, input, secret] of CASES) {
    const out = redactSecrets(input);
    assert.equal(out.includes(secret), false, `${label}: ${out}`);
    assert.ok(out.includes('[REDACTED]'), label);
  }
});

test('underscore-prefixed vendor tokens are redacted', () => {
  for (const sample of [
    'demo_ghp_0123456789abcdef',
    'team_github_pat_11ABCDEFG0123456789_abcdefghij',
    'svc_sk-proj-abcdefghijklmnop1234',
    'ci_npm_0123456789abcdef0123456789abcdef',
    'app_gho_0123456789abcdef0123',
    'demo_sk_live_0123456789abcdefghijklmno_backup',
    'demo_AKIAABCDEFGHIJKLMNOP_backup',
    'AKIAABCDEFGHIJKLMNOP_backup',
    'demo_AIza' + 'A'.repeat(35) + '_backup',
    'redis://:fakepass@host',
    'https://:my_secret@internal.example/api',
    'demo_redis://:fakepass@host',
    'demo_https://user:fakepass@host',
    '--token="abc/def123"',
    "--password='abc/def123'",
    '--token="abc\\"secretSuffix"',
    "--password='abc\\'secretSuffix'",
    '_API_TOKEN=ExampleSecret',
    '_API_TOKEN=abc/def123',
    "GH_TOKEN='ExampleSecret\\'",
    'API_TOKEN="sk-1234567890+SecretSuffix"',
    '--token="sk-1234567890+SecretSuffix"',
    'https://private-token@github.com',
    'https://private-token:@github.com',
    'https://git.example.com/team?token=supersecret',
    'https://example.com/?token=one&key=two',
    'https://example.com/?token=sk-1234567890+SecretSuffix',
    "GH_TOKEN='ExampleSecret\\' OTHER_TOKEN='AnotherSecret'",
    "GH_TOKEN='abc\\';OTHER_TOKEN='AnotherSecret'",
    '--token="abc"SecretSuffix',
    'API_TOKEN="abc"SecretSuffix',
    'https://first@host/?next=https://SecondSecret@other',
    "https://h/?token=foo'SecretSuffix",
    "https://h/?key='SecretSuffix'",
    '_TOKEN=demoSecret',
    '--token=abc,SecretSuffix',
    'GH_TOKEN=abc]SecretSuffix',
    'GH_TOKEN=,SecretSuffix',
    '--password=abc"SecretSuffix"',
    'API_SECRET=abc"SecretSuffix"',
    'GH_TOKEN=sk-1234567890+SecretSuffix',
    '--token=abc\\;SecretSuffix',
    'GH_TOKEN=abc\\;SecretSuffix',
    'API_TOKEN=abc\\ SecretSuffix',
    '--password=abc\\ SecretSuffix',
    'API_SECRET=abc\\ SecretSuffix',
    'GH_TOKEN="abc\\\nSecretSuffix" npm test',
    'https://h/?key="SecretSuffix"',
    'tool "--token=abc" --password="my SecretSuffix"',
    'https://h/?key="abc SecretSuffix"',
  ]) {
    const out = redactSecrets(sample);
    assert.notEqual(out, sample, `must redact ${sample}`);
    assert.ok(out.includes('[REDACTED]'), `must include [REDACTED] for ${sample}`);
    for (const secret of ['SecretSuffix', 'ExampleSecret', 'AnotherSecret', 'SecondSecret', 'demoSecret', 'supersecret', 'private-token', 'fakepass', 'def123', '=one', '=two']) {
      assert.equal(out.includes(secret), false, `must not retain ${secret} in ${out}`);
    }
  }
});

test('plain text is left alone', () => {
  for (const text of ['npm test', 'the bearer of this letter', '密码是什么', 'git status', 'TOKEN_COUNT is 5']) {
    assert.equal(redactSecrets(text), text);
  }
  assert.equal(redactSecrets(null), '');
  assert.equal(redactSecrets({ a: 'sk-abcdefghijklmnop' }).includes('sk-abcdefghijklmnop'), false);
});

test('home directory shows as ~; lines are collapsed and clamped; blocks are byte-capped', () => {
  const home = homedir();
  assert.equal(homeToTilde(`cd ${home}/proj && ls`), 'cd ~/proj && ls');
  assert.equal(homeToTilde('x', '/'), 'x');
  assert.equal(redactLine(`  ran\n\n tests in ${home}/a `, 120), 'ran tests in ~/a');
  assert.equal(clampLine('一二三四五六', 4), '一二三…');
  const block = redactBlock('é'.repeat(100), 51);
  assert.equal(block.truncated, true);
  assert.ok(Buffer.byteLength(block.content) <= 51);
  assert.equal(block.content, 'é'.repeat(25));
  assert.deepEqual(redactBlock('ok\nfine', 100), { content: 'ok\nfine', bytes: 7, truncated: false });
});

// 0.2.3: host / system temp paths (SPEC §5.6). Probe Q: the host's truncation notice put a
// `/var/folders/…` path into evidence summaries, outputs and fix prompts.
const notice = (n, path) => `(Omitted ${n} bytes. Full formatted result stored at: ${path})`;
const HOST_NOTICE_PATHS = [
  ['/var/folders', '/var/folders/ab/cd1234/T/dsh-tool-result-1.txt'],
  ['/private/var/folders', '/private/var/folders/ab/cd1234/T/dsh-tool-result-2.txt'],
  ['/tmp', '/tmp/dsh/result-3.txt'],
  ['/private/tmp', '/private/tmp/dsh/result-4.txt'],
  ['Windows drive', 'C:\\Users\\alice\\AppData\\Local\\Temp\\dsh\\result-5.txt'],
  ['Windows, spaces in the expanded %TEMP%', 'C:\\Users\\Alice Smith\\AppData\\Local\\Temp\\dsh results\\result 6.txt'],
  ['Windows, parentheses', 'C:\\Program Files (x86)\\dsh\\tmp\\result-7.txt'],
  ['literal %TEMP%', '%TEMP%\\dsh\\result-8.txt'],
  ['UNC', '\\\\fileserver\\scratch\\dsh\\result-9.txt'],
];

test('host truncation notice: byte count kept, path replaced, neighbouring lines and exit code kept', () => {
  for (const [label, path] of HOST_NOTICE_PATHS) {
    const input = `FAIL test/a.test.js\n  expected 1 got 2\n${notice('14,512', path)}\n[exit code: 1]\nnext line`;
    const want = `FAIL test/a.test.js\n  expected 1 got 2\n(Omitted 14,512 bytes. Full formatted result stored at: ${HOST_TEMP_FILE})\n[exit code: 1]\nnext line`;
    assert.equal(stripHostTempPaths(input), want, label);
    const block = redactBlock(input, 64 * 1024);
    assert.equal(block.content, want, `${label}: redactBlock`);
    assert.equal(block.truncated, false);
    const line = redactLine(input, 360);
    assert.equal(line.includes(path), false, `${label}: redactLine`);
    assert.ok(line.includes(`stored at: ${HOST_TEMP_FILE}) [exit code: 1] next line`), `${label}: ${line}`);
  }
  // Text after the closing parenthesis on the same line stays; a notice cut before its `)` loses the path only.
  assert.equal(stripHostTempPaths(`${notice(42, '/var/folders/x/T/r.txt')} (exit 1)`), `${notice(42, HOST_TEMP_FILE)} (exit 1)`);
  assert.equal(stripHostTempPaths('(Omitted 42 bytes. Full formatted result stored at: /var/folders/x/T/r.t\n[exit code: 2]'),
    `(Omitted 42 bytes. Full formatted result stored at: ${HOST_TEMP_FILE}\n[exit code: 2]`);
  assert.equal(stripHostTempPaths(stripHostTempPaths(notice(1, '/tmp/a'))), notice(1, HOST_TEMP_FILE), 'idempotent');
});

test('temp-directory paths anywhere in a line: only the path is replaced', () => {
  const cases = [
    ['/var/folders', 'cat /var/folders/ab/cd/T/x.log failed', `cat ${TEMP_PATH} failed`],
    ['/private/var/folders', 'see /private/var/folders/ab/cd/T/x.log.', `see ${TEMP_PATH}.`],
    ['/tmp with line:col', 'Error at /tmp/build/x.js:12:3', `Error at ${TEMP_PATH}:12:3`],
    ['/private/tmp quoted', 'open "/private/tmp/a.txt" now', `open "${TEMP_PATH}" now`],
    ['/var/tmp', 'wrote /var/tmp/cache.bin', `wrote ${TEMP_PATH}`],
    ['assignment', 'WORK=/tmp/cd && npm test', `WORK=${TEMP_PATH} && npm test`],
    ['Windows Users temp', 'open C:\\Users\\me\\AppData\\Local\\Temp\\x\\y.txt now', `open ${TEMP_PATH} now`],
    ['Windows user name with a space', 'at C:\\Users\\Alice Smith\\AppData\\Local\\Temp\\y.txt ok', `at ${TEMP_PATH} ok`],
    ['Windows forward slashes', 'C:/Users/me/AppData/Local/Temp/z.log ok', `${TEMP_PATH} ok`],
    ['Windows system temp', 'del d:\\windows\\temp\\z.log', `del ${TEMP_PATH}`],
    ['home-relative Windows temp', 'in ~\\AppData\\Local\\Temp\\z.log', `in ${TEMP_PATH}`],
    ['literal %TEMP%', 'copy %TEMP%\\dsh\\a.txt to out', `copy ${TEMP_PATH} to out`],
    ['literal %TMP% / $env:TEMP / $TMPDIR', 'a %TMP%/b c $env:TEMP\\d e $TMPDIR/f g', `a ${TEMP_PATH} c ${TEMP_PATH} e ${TEMP_PATH} g`],
    ['UNC', 'read \\\\fileserver\\share\\dir\\f.txt end', `read ${TEMP_PATH} end`],
  ];
  for (const [label, input, want] of cases) {
    assert.equal(stripHostTempPaths(input), want, label);
    assert.equal(redactLine(input, 200), want, `${label}: redactLine`);
    assert.equal(redactBlock(input, 1000).content, want, `${label}: redactBlock`);
  }
});

test('file:// URIs naming a temp directory: the whole URI is replaced, line:col kept', () => {
  const cases = [
    ['file:///tmp', 'open file:///tmp/offline.html now', `open ${TEMP_PATH} now`],
    ['file:///private/tmp', 'see file:///private/tmp/x/a.txt.', `see ${TEMP_PATH}.`],
    ['file:///var/folders (node:test)', 'at file:///var/folders/ab/cd1234/T/dsh-x/test/a.test.mjs:3:1', `at ${TEMP_PATH}:3:1`],
    ['file:///private/var/folders in parens', 'at TestContext.<anonymous> (file:///private/var/folders/ab/cd/T/w/test/a.test.mjs:3:1)', `at TestContext.<anonymous> (${TEMP_PATH}:3:1)`],
    ['file:///var/tmp', 'wrote file:///var/tmp/cache.bin', `wrote ${TEMP_PATH}`],
    ['file://localhost/tmp', 'file://localhost/tmp/a.js:9', `${TEMP_PATH}:9`],
    ['Windows Users temp', 'at file:///C:/Users/me/AppData/Local/Temp/w/test/a.test.mjs:3:1 ok', `at ${TEMP_PATH}:3:1 ok`],
    ['Windows %20 user name, lower-case drive', 'file:///c:/Users/Alice%20Smith/AppData/Local/Temp/a.mjs:2:5', `${TEMP_PATH}:2:5`],
    ['Windows system temp', 'file:///D:/Windows/Temp/z.log done', `${TEMP_PATH} done`],
    ['quoted', `import "file:///tmp/x/y.mjs";`, `import "${TEMP_PATH}";`],
  ];
  for (const [label, input, want] of cases) {
    assert.equal(stripHostTempPaths(input), want, label);
    assert.equal(redactLine(input, 200), want, `${label}: redactLine`);
    assert.equal(redactBlock(input, 1000).content, want, `${label}: redactBlock`);
  }
});

test('ordinary paths, URLs and text are not touched by the temp-path rules', () => {
  const home = homedir();
  for (const text of [
    'npm test', 'src/app/tmp/x.js', './tmp/x', 'a/tmp/b', '~/tmp/d', 'cd /tmp && ls', '/tmpfoo/bar',
    'http://host/tmp/x', 'https://h/var/folders/x', 'file:///etc/hosts', 'file:///tmpfoo/x', 'file:///C:/Temp2/x',
    'file:///C:/Users/me/proj/a.js', '/etc/hosts', '/Users/me/proj/test/a.js',
    'C:\\Users\\me\\proj\\b.js', 'C:\\Temp2\\x', 'echo %TEMP%', 'Temporary files: 3', 'the /var/log/app.log file',
    'Omitted 5 bytes. nothing stored', '1/2 passed',
  ]) {
    assert.equal(stripHostTempPaths(text), text, text);
  }
  // Home → ~ is unchanged.
  assert.equal(redactLine(`tests in ${home}/a`, 120), 'tests in ~/a');
  assert.equal(stripHostTempPaths(null), '');
  assert.equal(stripHostTempPaths(''), '');
});
