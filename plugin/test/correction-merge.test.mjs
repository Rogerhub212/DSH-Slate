/**
 * 0.3.2: 「从纠正里学规则」 merged into 「边聊边记」.
 *
 * One user correction must land once, as a project memory, and reach the AI once.
 * Before the merge the same correction could be written twice (边聊边记 from the chat line, then the
 * correction extractor from a manual fold summary that restated it), and the project-rule reminder
 * repeated a memory the first-turn handoff had already carried.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createManagedDocStore } from '../src/docs/managed-store.js';
import { applyLedgerOps, planLedgerOps } from '../src/ledger/auto-ledger.js';
import { extractProjectRulesFromText } from '../src/learn/project-rules.js';
import { buildHandoffBrief, createRuleNoticePlanner } from '../src/handoff/brief.js';

const PID = 'p0f1e2d3c4b5a6978';
const CORRECTION = '以后都用 offset 分页，别用 cursor';

function mockCtx(reply, calls) {
  return {
    get: (name) => ({
      agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'decision-mini' }) },
      llm: {
        models: [{ provider: 'mock', model: 'decision-mini' }],
        async *stream() {
          calls.n += 1;
          yield { type: 'text-delta', text: JSON.stringify(reply) };
          yield { type: 'finish', reason: { kind: 'stop' }, usage: { inputTokens: 10, outputTokens: 10 } };
        },
      },
    })[name],
  };
}

async function seedStore() {
  const dir = mkdtempSync(join(tmpdir(), 'slate-correction-merge-'));
  const store = createManagedDocStore({ dshHome: dir });
  await store.ensureProject(PID, { name: 'Orders' });
  return { dir, store };
}

const activeMemories = (store) => (store.getSnapshot(PID)?.rules || []).filter((r) => r && r.active !== false);

test('one correction is stored once: 边聊边记 memory, then a manual fold that restates it adds nothing', async () => {
  const { dir, store } = await seedStore();
  try {
    // 1. 边聊边记 records the chat line (no model: deterministic planner).
    const plan = await planLedgerOps({ text: CORRECTION, useModel: false });
    assert.deepEqual(plan.ops.map((o) => o.op), ['add_memory']);
    await applyLedgerOps({ managedStore: store, projectId: PID, sessionId: 's1', ops: plan.ops });
    assert.equal(activeMemories(store).length, 1);

    // 2. A manual Strata fold whose summary restates the same correction; the model rephrases it.
    const calls = { n: 0 };
    const ctx = mockCtx({ rules: [{ text: '统一使用 offset 分页，不要使用 cursor 分页' }] }, calls);
    await extractProjectRulesFromText({
      ctx,
      settings: {},
      projectId: PID,
      text: `本轮结论：${CORRECTION}`,
      existingRules: store.getSnapshot(PID).rules,
      managedStore: store,
      source: 'fold-learned',
    });
    const mem = activeMemories(store);
    assert.equal(mem.length, 1, `stored once, got: ${JSON.stringify(mem.map((r) => r.text))}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('one memory is injected once: no project-rule reminder after the handoff already carried it', async () => {
  const { dir, store } = await seedStore();
  try {
    const plan = await planLedgerOps({ text: CORRECTION, useModel: false });
    await applyLedgerOps({ managedStore: store, projectId: PID, sessionId: 's0', ops: plan.ops });
    const memory = activeMemories(store)[0];
    assert.ok(memory);

    const index = new Map([['s1', { id: 's1', projectId: PID, turn: 1 }]]);
    const brief = buildHandoffBrief({ sessionId: 's1', managedStore: store, index, nowMs: Date.now() });
    assert.ok(brief, 'first turn gets a handoff');
    assert.ok(brief.text.includes(memory.text), 'the handoff carries the memory');

    const planner = createRuleNoticePlanner({ managedStore: store, index });
    const messages = [
      { role: 'user', content: [{ type: 'text', text: '开始做订单列表接口' }] },
      brief.notice,
      { role: 'assistant', content: [{ type: 'text', text: '好的' }] },
      { role: 'user', content: [{ type: 'text', text: '列表接口的 offset 分页参数怎么定' }] },
    ];
    const reminder = planner('s1', { id: 's1' }, messages, { maxChars: 800 });
    assert.equal(reminder, null, `injected twice: ${reminder ? reminder.content[0].text : ''}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
