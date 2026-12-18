import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

import {
  addUsage,
  completeLearningJson,
  DEFAULT_LEARN_TIMEOUT_MS,
  defaultModel,
  DshLlmError,
  LEARN_PURPOSE,
  pickLowestReasoningEffort,
  providerListed,
  totalInputTokens,
  waitForProvider,
} from '../src/learn/llm.js';
import { keepAlive } from './helpers/keep-alive.mjs';

// ---------------------------------------------------------------------------
// 1. llm.js (X22, AC-48)
// ---------------------------------------------------------------------------

describe('learn/llm.js', () => {
  it('calls llm.stream with purpose and NEVER sessionId, applies leastEffort, parses fenced JSON', async () => {
    const seen = [];
    const services = {
      agentDefaultModel: {
        currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-reasoner' }),
      },
      llm: {
        listProviders: () => [{ id: 'deepseek' }],
        async prepareCall(config, _signal, adjust) {
          const adjusted = adjust(config, { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } });
          // Even if an upstream adapter somehow attached sessionId, llm.js must strip it.
          return {
            config: { ...adjusted, sessionId: 'should-be-stripped' },
            stream(options) {
              seen.push(options);
              return (async function* () {
                yield { type: 'reasoning-delta', text: 'internal thoughts {"wrong": true}' };
                yield { type: 'text-delta', text: '```json\n{"candidates": [{"type": "pathClass"}], ' };
                yield { type: 'text-delta', text: '"missEvidence": [], "bugReports": []}\n```' };
                yield { type: 'usage', usage: { inputTokens: 120, outputTokens: 45, totalTokens: 165 } };
                yield { type: 'finish', reason: { kind: 'stop' } };
              })();
            },
          };
        },
        stream() {
          throw new Error('should use prepared stream');
        },
      },
    };

    const res = await completeLearningJson(services, {
      system: 'sys',
      prompt: 'hello',
      maxTokens: 1024,
      temperature: 0,
    });

    assert.equal(seen.length, 1);
    assert.equal(seen[0].purpose, LEARN_PURPOSE);
    assert.equal(seen[0].purpose, 'dsh-slate/rule-learning');
    assert.equal('sessionId' in seen[0], false, 'sessionId must never be sent');
    assert.equal(seen[0].reasoningEffort, 'low');
    assert.equal(seen[0].maxTokens, 1024);
    assert.equal(seen[0].system, 'sys');
    assert.deepEqual(res.json, { candidates: [{ type: 'pathClass' }], missEvidence: [], bugReports: [] });
    assert.deepEqual(res.usage, { inputTokens: 120, outputTokens: 45, totalTokens: 165 });
    assert.deepEqual(res.model, { provider: 'deepseek', model: 'deepseek-reasoner' });
    assert.deepEqual(res.finish, { kind: 'stop' });
  });

  it('parses raw JSON directly and handles BAD_JSON / finish error / max-tokens / timeout', async () => {
    const makeServices = (chunks) => ({
      agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
      llm: {
        stream() {
          return (async function* () {
            for (const c of chunks) yield c;
          })();
        },
      },
    });

    // Raw JSON
    const ok = await completeLearningJson(
      makeServices([
        { type: 'text-delta', text: '{"candidates":[],"missEvidence":[],"bugReports":[]}' },
        { type: 'finish', reason: { kind: 'stop' } },
      ]),
      { prompt: 'x' },
    );
    assert.deepEqual(ok.json, { candidates: [], missEvidence: [], bugReports: [] });

    // BAD_JSON
    await assert.rejects(
      () => completeLearningJson(
        makeServices([
          { type: 'text-delta', text: 'not valid json at all' },
          { type: 'finish', reason: { kind: 'stop' } },
        ]),
        { prompt: 'x' },
      ),
      (err) => err instanceof DshLlmError && err.code === 'BAD_JSON',
    );

    // Finish error
    await assert.rejects(
      () => completeLearningJson(
        makeServices([{ type: 'finish', reason: { kind: 'error', failure: { code: 'AUTH', message: 'bad key' } } }]),
        { prompt: 'x' },
      ),
      (err) => err instanceof DshLlmError && err.code === 'AUTH',
    );

    // MAX_TOKENS
    await assert.rejects(
      () => completeLearningJson(
        makeServices([
          { type: 'text-delta', text: '{"candidates":[' },
          { type: 'finish', reason: { kind: 'max-tokens' } },
        ]),
        { prompt: 'x' },
      ),
      (err) => err instanceof DshLlmError && err.code === 'MAX_TOKENS',
    );

    // Timeout
    const slowServices = {
      agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
      llm: {
        stream(opts) {
          return (async function* () {
            await new Promise((resolve) => {
              opts.signal.addEventListener('abort', resolve, { once: true });
            });
            yield { type: 'finish', reason: { kind: 'aborted' } };
          })();
        },
      },
    };
    await assert.rejects(
      () => keepAlive(completeLearningJson(slowServices, { prompt: 'x', timeoutMs: 30 })),
      (err) => err instanceof DshLlmError && err.code === 'TIMEOUT',
    );

    // Missing service / model
    await assert.rejects(
      () => completeLearningJson({}, { prompt: 'x' }),
      (err) => err instanceof DshLlmError && err.code === 'NO_SERVICE',
    );
    await assert.rejects(
      () => completeLearningJson({ llm: { stream: () => {} } }, { prompt: 'x' }),
      (err) => err instanceof DshLlmError && err.code === 'NO_MODEL',
    );
  });

  it('helpers defaultModel, providerListed, waitForProvider, addUsage behave as specified', async () => {
    assert.deepEqual(
      defaultModel({ currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-chat', reasoningEffort: 'low' }) }),
      { provider: 'deepseek', model: 'deepseek-chat', reasoningEffort: 'low' },
    );
    assert.equal(defaultModel(null), null);

    let calls = 0;
    const llm = {
      listProviders: () => {
        calls += 1;
        return calls >= 3 ? [{ id: 'deepseek' }] : [];
      },
    };
    assert.equal(providerListed({ listProviders: () => ['openai'] }, 'deepseek'), false);
    assert.equal(await waitForProvider(llm, 'deepseek', { timeoutMs: 500, intervalMs: 10 }), true);

    const sum = addUsage(addUsage(null, { inputTokens: 100, outputTokens: 20 }), { inputTokens: 50, outputTokens: 10, totalTokens: 60 });
    assert.equal(sum.inputTokens, 150);
    assert.equal(sum.outputTokens, 30);
    assert.equal(sum.totalTokens, 180);
  });

  it('pickLowestReasoningEffort prefers none/off/minimal/low regardless of adapter order and defaults maxTokens to 16000', async () => {
    assert.equal(pickLowestReasoningEffort([{ id: 'high' }, { id: 'medium' }, { id: 'none' }]), 'none');
    assert.equal(pickLowestReasoningEffort([{ id: 'high' }, { id: 'off' }, { id: 'low' }]), 'off');
    assert.equal(pickLowestReasoningEffort([{ id: 'high' }, { id: 'minimal' }, { id: 'low' }]), 'minimal');
    assert.equal(pickLowestReasoningEffort([{ id: 'high' }, { id: 'low' }]), 'low');
    assert.equal(pickLowestReasoningEffort([{ id: 'custom-fast' }, { id: 'custom-deep' }]), 'custom-fast');
    assert.equal(pickLowestReasoningEffort([]), undefined);
    assert.equal(pickLowestReasoningEffort(null), undefined);

    const seen = [];
    const services = {
      agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'thinking-model' }) },
      llm: {
        async prepareCall(config, _signal, adjust) {
          const adjusted = adjust(config, { reasoning: { efforts: [{ id: 'high' }, { id: 'medium' }, { id: 'none' }] } });
          return {
            config: adjusted,
            stream(options) {
              seen.push(options);
              return (async function* () {
                yield { type: 'text-delta', text: '{"candidates":[],"missEvidence":[],"bugReports":[]}' };
                yield { type: 'finish', reason: { kind: 'stop' } };
              })();
            },
          };
        },
        stream() {
          throw new Error('should use prepared stream');
        },
      },
    };
    await completeLearningJson(services, { prompt: 'hello' });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].reasoningEffort, 'none');
    assert.equal(seen[0].maxTokens, 16000);
  });

  it('totalInputTokens and addUsage include cacheReadTokens and cacheWriteTokens', () => {
    assert.equal(totalInputTokens({ inputTokens: 147, cacheReadTokens: 8200, cacheWriteTokens: 1300 }), 9647);
    assert.equal(totalInputTokens({ inputTokens: 500 }), 500);
    assert.equal(totalInputTokens(null), 0);

    const sum = addUsage(null, { inputTokens: 147, cacheReadTokens: 8200, cacheWriteTokens: 1300, outputTokens: 4000 });
    assert.equal(sum.inputTokens, 147);
    assert.equal(sum.cacheReadTokens, 8200);
    assert.equal(sum.cacheWriteTokens, 1300);
    assert.equal(sum.outputTokens, 4000);
    assert.equal(sum.totalTokens, 13647);
  });
});

// ---------------------------------------------------------------------------
// 2. extract.js (AC-48)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 5. Static X22 & X2 sanity check on learn/* modules
// ---------------------------------------------------------------------------

describe('learn/* static guardrails (X22 / X2)', () => {
  it('only learn/llm.js touches ctx.llm or .stream( and none contain forbidden X2 tokens', async () => {
    const dir = new URL('../src/learn/', import.meta.url);
    for (const file of ['llm.js', 'project-rules.js']) {
      const text = (await readFile(new URL(file, dir), 'utf8')).replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '');
      assert.equal(/systemPrompt/.test(text), false, `${file} must not contain systemPrompt (X2)`);
      if (file !== 'llm.js') {
        assert.equal(/ctx\.llm/.test(text), false, `${file} must not reference ctx.llm (X22)`);
        assert.equal(/\.stream\(/.test(text), false, `${file} must not call .stream( (X22)`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 6. Timeout 120s, AbortError mapping, builtin commonsense filter & subsumption
// ---------------------------------------------------------------------------

describe('learn timeout 120s, AbortError mapping', () => {
  it('uses 120s default timeout and maps timeout vs manual AbortError accurately', async () => {
    assert.equal(DEFAULT_LEARN_TIMEOUT_MS, 120_000);

    // 1. Timeout during stream that throws DOMException/AbortError -> TIMEOUT
    const timeoutServices = {
      agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
      llm: {
        stream: ({ signal }) => (async function* () {
          await new Promise((_, reject) => {
            signal.addEventListener('abort', () => {
              const err = new Error('The operation was aborted');
              err.name = 'AbortError';
              reject(err);
            }, { once: true });
          });
        })(),
      },
    };
    await assert.rejects(
      () => keepAlive(completeLearningJson(timeoutServices, { prompt: 'x', timeoutMs: 25 })),
      (err) => err instanceof DshLlmError && err.code === 'TIMEOUT',
    );

    // 2. External manual abort during prepareCall -> ABORTED
    const ext = new AbortController();
    const abortPrepServices = {
      agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
      llm: {
        prepareCall: (_cfg, signal) => new Promise((_, reject) => {
          signal.addEventListener('abort', () => {
            const err = new Error('aborted by caller');
            err.name = 'AbortError';
            reject(err);
          }, { once: true });
          setTimeout(() => ext.abort(new Error('user-cancel')), 15);
        }),
        stream: () => (async function* () {})(),
      },
    };
    await assert.rejects(
      () => completeLearningJson(abortPrepServices, { prompt: 'x', timeoutMs: 5000, signal: ext.signal }),
      (err) => err instanceof DshLlmError && err.code === 'ABORTED',
    );

    // 3. Stream finishes with finish.kind === 'error' carrying AbortError -> ABORTED
    const finishAbortServices = {
      agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'm' }) },
      llm: {
        stream: () => (async function* () {
          yield { type: 'finish', reason: { kind: 'error', failure: { name: 'AbortError', message: 'AbortError: cancelled' } } };
        })(),
      },
    };
    await assert.rejects(
      () => completeLearningJson(finishAbortServices, { prompt: 'x', timeoutMs: 5000 }),
      (err) => err instanceof DshLlmError && err.code === 'ABORTED',
    );
  });
});
