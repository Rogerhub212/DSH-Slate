import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_SETTINGS,
  LEGACY_BOARD_KEYS,
  LEGACY_LEARN_KEYS,
  SETTINGS_KEYS,
  resolveSettings,
  sanitizeDecisionBaseUrl,
  settingsLegacyDropOps,
  settingsResetOps,
  snapshotSettings,
} from '../src/settings.js';
import {
  detectDecisionModels,
  extractLogprobDistribution,
  inspectDefaultModelReasoning,
  inspectLearnModelEnvironment,
  isDecisionModelDescriptor,
  isDisableReasoningEffort,
  parseDecisionResult,
  resolveDecisionApiKey,
  resolveRuleLearningTarget,
  testDecisionEndpoint,
} from '../src/learn/llm.js';

describe('决策模型 settings & sanitization', () => {
  it('keeps the custom decision model, never leaks the raw apiKey into snapshotSettings', () => {
    const resolved = resolveSettings({
      learnDecisionBaseUrl: 'https://user:pw@api.example.com/v1/?token=abc#frag',
      learnDecisionModel: 'decision-1',
      learnDecisionApiKey: 'sk-test-never-expose-value',
    });
    assert.equal(resolved.learnDecisionModel, 'decision-1');

    const snap = snapshotSettings(resolved);
    assert.equal(snap.decisionModel.customBaseUrl, 'https://api.example.com/v1');
    assert.equal(snap.decisionModel.customModel, 'decision-1');
    assert.equal(snap.decisionModel.customHasApiKey, true);
    assert.equal(JSON.stringify(snap).includes('sk-test-never-expose-value'), false);
    assert.equal(JSON.stringify(snap).includes('pw@'), false);

    assert.equal(sanitizeDecisionBaseUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeDecisionBaseUrl('https://api.example.com/v1/'), 'https://api.example.com/v1');
  });

  it('ignores stored keys of the removed 规则学习 card on read and unsets them on save', () => {
    const legacy = {
      learnEnabled: true,
      learnModelMode: 'default',
      learnFrequency: 'daily',
      learnOnSessionEnd: true,
      learnDisableApplied: true,
      learnRunInputCap: 9000,
      learnRunOutputCap: 900,
      learnMonthlyCap: 90000,
    };
    assert.deepEqual(Object.keys(legacy).sort(), [...LEGACY_LEARN_KEYS].sort());
    const resolved = resolveSettings({ ...legacy, offerSaveToMemory: false });
    for (const key of LEGACY_LEARN_KEYS) assert.equal(key in resolved, false, key);
    assert.equal(resolved.offerSaveToMemory, false);
    assert.deepEqual(resolveSettings(legacy), resolveSettings({}));
    const drop = settingsLegacyDropOps({ ...DEFAULT_SETTINGS, ...legacy });
    const reset = settingsResetOps();
    for (const key of LEGACY_LEARN_KEYS) {
      assert.ok(drop.some((op) => op.op === 'unset' && op.path.join('.') === key), `drop ${key}`);
      assert.ok(reset.some((op) => op.op === 'unset' && op.path.join('.') === key), `reset ${key}`);
    }
    assert.deepEqual(settingsLegacyDropOps({ dockEnabled: true, offerSaveToMemory: false }), []);
  });

  it('ignores stored keys of the removed 项目板 / 刷新 cards: fixed internal values, unset on save', () => {
    const stored = { refreshSeconds: 10, recentDoneHours: 72, awaySummary: false, dockDetails: true };
    assert.deepEqual([...LEGACY_BOARD_KEYS].sort(), ['awaySummary', 'recentDoneHours', 'refreshSeconds']);
    let resolved;
    assert.doesNotThrow(() => { resolved = resolveSettings(stored); });
    assert.equal(resolved.refreshSeconds, DEFAULT_SETTINGS.refreshSeconds);
    assert.equal(resolved.recentDoneHours, DEFAULT_SETTINGS.recentDoneHours);
    assert.equal(resolved.awaySummary, DEFAULT_SETTINGS.awaySummary);
    assert.equal(resolved.dockDetails, true, 'kept settings still resolve');
    assert.doesNotThrow(() => resolveSettings({ refreshSeconds: 'x', recentDoneHours: -1, awaySummary: 'no' }), 'odd old values do not throw');
    const drop = settingsLegacyDropOps(stored).map((op) => op.path.join('.')).sort();
    assert.deepEqual(drop, ['awaySummary', 'recentDoneHours', 'refreshSeconds']);
    const reset = settingsResetOps().map((op) => op.path.join('.'));
    for (const key of LEGACY_BOARD_KEYS) assert.ok(reset.includes(key), `reset ${key}`);
    for (const key of LEGACY_BOARD_KEYS) assert.equal(SETTINGS_KEYS.includes(key), false, `no setting for ${key}`);
  });

  it('picks custom → host decision → host default (resolveRuleLearningTarget)', () => {
    const llm = { stream() {}, listModels: () => [{ provider: 'p', id: 'decision-1' }, { provider: 'p', id: 'chat' }] };
    const agentDefaultModel = { currentSelection: () => ({ provider: 'p', model: 'chat' }) };
    const custom = { learnDecisionBaseUrl: 'https://api.example.com/v1', learnDecisionModel: 'm', learnDecisionApiKey: 'k' };
    assert.equal(resolveRuleLearningTarget({ llm, agentDefaultModel }, custom, {}).kind, 'custom');
    assert.deepEqual(resolveRuleLearningTarget({ llm, agentDefaultModel }, {}, {}), { kind: 'host', provider: 'p', model: 'decision-1' });
    const plain = { stream() {}, listModels: () => [{ provider: 'p', id: 'chat' }] };
    assert.equal(resolveRuleLearningTarget({ llm: plain, agentDefaultModel }, {}, {}).kind, 'default');
    assert.equal(resolveRuleLearningTarget({}, {}, {}), null);
  });
  it('resolves env var names and literal keys cleanly', () => {
    const env = { DECISION_API_KEY: 'env-resolved-token' };
    assert.deepEqual(resolveDecisionApiKey('DECISION_API_KEY', env), {
      token: 'env-resolved-token',
      kind: 'env',
      envName: 'DECISION_API_KEY',
    });
    assert.deepEqual(resolveDecisionApiKey('$DECISION_API_KEY', env), {
      token: 'env-resolved-token',
      kind: 'env',
      envName: 'DECISION_API_KEY',
    });
    assert.deepEqual(resolveDecisionApiKey('literal-key', env), {
      token: 'literal-key',
      kind: 'inline',
    });
    assert.deepEqual(resolveDecisionApiKey('', env), { token: '', kind: 'none' });
  });
});

describe('Phase 2: auto-detection, forced-thinking inspection & 3-state env', () => {
  it('detects decision models by generic tokens (decision/jev) or explicit capability', () => {
    assert.equal(isDecisionModelDescriptor('gemini-decision-1'), true);
    assert.equal(isDecisionModelDescriptor('jev-1'), true);
    assert.equal(isDecisionModelDescriptor({ id: 'fast-cls', capabilities: { decision: true } }), true);
    assert.equal(isDecisionModelDescriptor({ id: 'fast-cls', tags: ['classifier'] }), true);
    assert.equal(isDecisionModelDescriptor({ id: 'general-chat-4', name: 'General Chat' }), false);

    const llm = {
      listProviders: () => [
        {
          id: 'prov-a',
          models: [
            { id: 'chat-pro', name: 'Chat Pro' },
            { id: 'decision-1', name: 'Decision 1' },
          ],
        },
        {
          id: 'prov-b',
          models: [{ id: 'jev-mini', name: 'Jev Mini' }],
        },
      ],
    };
    const detected = detectDecisionModels(llm);
    assert.equal(detected.detected, true);
    assert.equal(detected.models.length, 2);
    assert.deepEqual(detected.primary, { provider: 'prov-a', model: 'decision-1', name: 'Decision 1' });
  });

  it('distinguishes disable-able reasoning vs forced-thinking default models', () => {
    assert.equal(isDisableReasoningEffort('none'), true);
    assert.equal(isDisableReasoningEffort('off'), true);
    assert.equal(isDisableReasoningEffort('low'), false);

    const canDisable = inspectDefaultModelReasoning({
      agentDefaultModel: { currentSelection: () => ({ provider: 'p1', model: 'm-opt' }) },
      llm: {
        getModel: () => ({ reasoning: { efforts: [{ id: 'none' }, { id: 'low' }, { id: 'high' }] } }),
      },
    });
    assert.equal(canDisable.forcedThinking, false);
    assert.equal(canDisable.canDisableThinking, true);
    assert.equal(canDisable.lowestEffort, 'none');

    const forced = inspectDefaultModelReasoning({
      agentDefaultModel: { currentSelection: () => ({ provider: 'p1', model: 'm-forced' }) },
      llm: {
        getModel: () => ({ reasoning: { efforts: [{ id: 'low' }, { id: 'medium' }, { id: 'high' }] } }),
      },
    });
    assert.equal(forced.forcedThinking, true);
    assert.equal(forced.canDisableThinking, false);
    assert.equal(forced.lowestEffort, 'low');
  });

  it('computes all 3 UI environment states (detected / none / forced_thinking)', () => {
    // 1. Detected
    const env1 = inspectLearnModelEnvironment(
      {
        agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'chat' }) },
        llm: { listModels: () => [{ provider: 'p', id: 'decision-1' }, { provider: 'p', id: 'chat' }] },
      },
      {},
    );
    assert.equal(env1.envState, 'detected');
    assert.equal(env1.activeSource, 'host-decision');
    assert.equal(env1.activeModel.model, 'decision-1');

    // 2. None (standard default model)
    const env2 = inspectLearnModelEnvironment(
      {
        agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'chat' }) },
        llm: { listModels: () => [{ provider: 'p', id: 'chat' }] },
      },
      {},
    );
    assert.equal(env2.envState, 'none');
    assert.equal(env2.activeSource, 'host-default');

    // 3. Forced thinking
    const env3 = inspectLearnModelEnvironment(
      {
        agentDefaultModel: { currentSelection: () => ({ provider: 'p', model: 'reasoner' }) },
        llm: { listModels: () => [{ provider: 'p', id: 'reasoner', reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }] },
      },
      {},
    );
    assert.equal(env3.envState, 'forced_thinking');
    assert.equal(env3.activeSource, 'host-default');
  });
});

describe('Phase 2: OpenAI-compatible decision endpoint & logprobs calibration', () => {
  it('extracts calibrated probabilities from logprobs and parses JSON decision output', () => {
    const dist = extractLogprobDistribution(
      {
        content: [
          {
            token: 'ignore',
            logprob: Math.log(0.92),
            top_logprobs: [
              { token: 'ignore', logprob: Math.log(0.92) },
              { token: 'doc', logprob: Math.log(0.06) },
              { token: 'code', logprob: Math.log(0.02) },
            ],
          },
        ],
      },
      ['code', 'doc', 'ignore'],
    );
    assert.ok(dist.ignore > 0.91);
    assert.ok(dist.doc > 0.05 && dist.doc < 0.07);

    const parsed = parseDecisionResult({
      rawText: '{"choice":"doc","confidence":0.84,"reason":"markdown notes"}',
      options: ['code', 'doc', 'ignore'],
    });
    assert.equal(parsed.choice, 'doc');
    assert.equal(parsed.confidence, 0.84);
    assert.equal(parsed.calibrated, true);
  });

  it('retries without logprobs on HTTP 400 and tests connectivity cleanly', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, hasLogprobs: Boolean(body.logprobs), auth: init.headers.authorization });
      if (body.logprobs) {
        return { ok: false, status: 400, json: async () => ({ error: 'logprobs unsupported' }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: { content: '{"choice":"doc","confidence":0.95,"reason":"README is documentation"}' },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 24, completion_tokens: 14, total_tokens: 38 },
        }),
      };
    };

    const res = await testDecisionEndpoint(
      { baseUrl: 'https://api.example.com/v1', model: 'decision-1', apiKey: 'TEST_KEY_ENV' },
      { env: { TEST_KEY_ENV: 'secret-token-xyz' }, fetchImpl: mockFetch },
    );
    assert.equal(res.ok, true);
    assert.equal(res.choice, 'doc');
    assert.equal(res.confidence, 0.95);
    assert.equal(res.supportsProbabilities, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].hasLogprobs, true);
    assert.equal(calls[1].hasLogprobs, false);
    assert.equal(calls[0].auth, 'Bearer secret-token-xyz');
    assert.equal(JSON.stringify(res).includes('secret-token-xyz'), false);
  });

  it('falls back to /v1/systemone when /v1/chat/completions rejects a decision-only model with HTTP 400 and caches the route', async () => {
    const urls = [];
    const mockFetch = async (url) => {
      urls.push(url);
      if (url.endsWith('/chat/completions')) {
        return {
          ok: false,
          status: 400,
          json: async () => ({ error: { message: 'model does not support chat completions' } }),
        };
      }
      if (url.endsWith('/systemone')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            answers: {
              decision: {
                type: 'choice',
                choice: 'doc',
                confidence: 0.9912,
                probabilities: { doc: 0.9912, code: 0.0088 },
              },
            },
            usage: { input_tokens: 96, output_tokens: 0 },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const cfg = { baseUrl: 'https://decision-api.example.com/v1', model: 'decision-cls-1', apiKey: 'DECISION_TEST_KEY' };
    const env = { DECISION_TEST_KEY: 'tok-abc' };

    const first = await testDecisionEndpoint(cfg, { env, fetchImpl: mockFetch });
    assert.equal(first.ok, true);
    assert.equal(first.choice, 'doc');
    assert.equal(first.confidence, 0.9912);
    assert.equal(first.supportsProbabilities, true);
    assert.deepEqual(urls, [
      'https://decision-api.example.com/v1/chat/completions',
      'https://decision-api.example.com/v1/chat/completions',
      'https://decision-api.example.com/v1/systemone',
    ]);
  });
});

