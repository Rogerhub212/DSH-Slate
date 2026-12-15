// SPEC §4.12 X2 (new) / X18 / X20, reverse check (AC-21 part): probe text that breaks each
// rule is caught; the real deliver.js and ordinary cordis calls are not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { checkRemindGates, DELIVER_FILE, WRITE_TOOLS_FILE } from '../scripts/remind-gates.mjs';

const ROOT = join(import.meta.dirname, '..');
const probe = (text, rel = join('src', 'probe.js')) => checkRemindGates([[rel, text]]);

test('X2: steer( and send(…next-turn) are caught anywhere; tools.register only allowed in write-tools.js', () => {
  assert.match(probe('agent.steer(n)').join(), /X2 .*steer\(/);
  assert.match(probe("agent.send(n, 'next-turn', false)").join(), /next-turn/);
  assert.match(probe('agent.steer(n)', DELIVER_FILE).join(), /steer\(/);
  assert.match(probe('ctx.tools.register({})').join(), /tools\.register/);
  assert.deepEqual(probe('ctx.tools.register({})', WRITE_TOOLS_FILE), [], 'allowed in write-tools.js');
  assert.match(
    probe("const tools = [{ name: 'slate_propose' }, { name: 'slate_record' }, { name: 'slate_init' }, { name: 'extra_tool' }]; tools.map((t) => ctx.tools.register(t));", WRITE_TOOLS_FILE).join(),
    /X2.*unexpected tool/,
  );
  assert.match(
    probe("ctx.tools.register(a); ctx.tools.register(b); ctx.tools.register(c); ctx.tools.register(d);", WRITE_TOOLS_FILE).join(),
    /X2.*excess tools\.register/,
  );
  assert.match(
    probe("const tools = [a, b, c, d]; tools.map((t) => ctx.tools.register(t));", WRITE_TOOLS_FILE).join(),
    /X2.*excess tool registrations/,
  );
  assert.match(
    probe("const tools = [a, b, c, d];\ntools.map(t => {\n  ctx.tools.register(t);\n});", WRITE_TOOLS_FILE).join(),
    /X2.*excess tool registrations/,
  );
  assert.match(
    probe("[a, b, c, d].forEach((t) => {\n  ctx.tools.register(t);\n});", WRITE_TOOLS_FILE).join(),
    /X2.*excess tool registrations/,
  );
  assert.match(
    probe("for (let i = 0; i < 4; i += 1) { ctx.tools.register(list[i]); }", WRITE_TOOLS_FILE).join(),
    /X2.*dynamic for-loop/,
  );
  assert.match(
    probe("const tools = [a, b, c];\ntools[3] = d;\ntools.map(t => {\n  ctx.tools.register(t);\n});", WRITE_TOOLS_FILE).join(),
    /X2.*dynamic tool array mutation/,
  );
  assert.match(
    probe("const tools = [a, b, c, d];\nconst reg = (t) => ctx.tools.register(t);\ntools.map(reg);", WRITE_TOOLS_FILE).join(),
    /X2.*excess tool registrations/,
  );
  assert.match(
    probe("const tools = [a, b, c];\ntools.forEach(ctx.tools.register);", WRITE_TOOLS_FILE).join(),
    /X2.*indirect tools\.register/,
  );
  assert.match(
    probe("const tools = [a, b, c];\nconst alias = tools;\nalias.push(d);\ntools.map(t => ctx.tools.register(t));", WRITE_TOOLS_FILE).join(),
    /X2.*aliased tool array/,
  );
  assert.match(
    probe("const tools = [a, b, c, d];\nconst add = t => ctx.tools.register(t);\ntools.forEach(t => add(t));", WRITE_TOOLS_FILE).join(),
    /X2.*wrapped tools\.register/,
  );
  assert.match(
    probe("on('agent/pre-step', f, true); on('agent/pre-step', g, true);", DELIVER_FILE).join(),
    /X2.*duplicate agent\/pre-step/,
  );
  assert.match(probe("ctx.systemPrompt.section('x')").join(), /systemPrompt/);
  assert.match(probe("ctx.systemPrompt.section('x')", WRITE_TOOLS_FILE).join(), /systemPrompt/);
  assert.match(probe("ctx.on('system-prompt/assemble', f)").join(), /assemble/);
});

test('X2: inbox calls and step hooks outside deliver.js are caught; inside it they are allowed', () => {
  for (const text of ['agent.followup(n)', 'agent.inject(notice)', "ctx.on('agent/pre-step', f, true)", "ctx.on('tools/post-execute', f)", "ctx.on('agent/turn-stopping', f)"]) {
    assert.ok(probe(text).length > 0, `caught: ${text}`);
    assert.deepEqual(probe(text, DELIVER_FILE), [], `allowed in deliver.js: ${text}`);
  }
});

test('X2 (2026-11-30, SPEC §2.4.1): additionalContexts is caught everywhere, deliver.js included', () => {
  assert.ok(probe('return { additionalContexts: [n] }').length > 0);
  assert.ok(probe('return { additionalContexts: [n] }', DELIVER_FILE).length > 0);
});

test('X2: cordis dependency and slot injection are not inbox calls', () => {
  assert.deepEqual(probe("ctx.inject(['connection'], (c) => {})"), []);
  assert.deepEqual(probe("child.slots.inject('plugins.bundle.config', () => {})"), []);
  assert.deepEqual(probe('connCtx.inject?.([\'sessions\'], f)'), []);
});

test('X18: a Host listener on approval/request is caught; reading the pending list is not', () => {
  assert.match(probe("ctx.on('approval/request', (req, next) => 'allowed-once', true)").join(), /X18/);
  assert.deepEqual(probe("if (item.event === 'approval/request') entry.approval = true;"), []);
});

test('X20: Strata internals are caught', () => {
  assert.match(probe("ctx.get('compaction').layer").join(), /X20/);
  assert.match(probe('x.strataLayer.y').join(), /X20/);
  assert.match(probe('layer.foldLines(agent)').join(), /X20/);
  assert.deepEqual(probe("ctx.get('strataBudget')"), []);
});

test('the real reminder sources pass the gates', async () => {
  const files = ['index.js', 'src/remind/deliver.js', 'src/remind/engine.js', 'src/remind/text.js', 'src/remind/causes.js', 'src/remind/store.js', 'src/files.js', 'src/interop.js', 'src/tracker.js', 'src/dispatch.js', 'src/docs/write-tools.js', 'src/handoff/brief.js'];
  const sources = await Promise.all(files.map(async (rel) => [rel.split('/').join(sep), await readFile(join(ROOT, rel), 'utf8')]));
  assert.deepEqual(checkRemindGates(sources), []);
});
