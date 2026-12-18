// The settings page's Config (dsh-slate row, SPEC §4.9.3). Kept apart so a
// schemastery failure leaves the plugin loading with built-in defaults
// (index.js imports this dynamically, like DSH-Strata gate.js). The settings
// page itself is drawn by the Client (src/settings-page.js); these
// descriptions document the keys for any generic config view.

import z from '@deepseek-ai/schemastery';
import {
  AUTONOMY_LEVELS,
  DEFAULT_SETTINGS,
  OTHER_SESSION_ACTIONS,
} from '../src/settings.js';

const choice = (values, fallback) => z.union(values.map((v) => z.const(v))).default(fallback);

export const Config = z.object({
  dockEnabled: z.boolean().default(DEFAULT_SETTINGS.dockEnabled).description('Show in the status bar'),
  dockDetails: z.boolean().default(DEFAULT_SETTINGS.dockDetails).description('Status bar: always show the full sentence (display only)'),
  offerSaveToMemory: z.boolean().default(DEFAULT_SETTINGS.offerSaveToMemory).description('Offer to save finished sessions to memory'),
  autonomyLevel: choice(AUTONOMY_LEVELS, DEFAULT_SETTINGS.autonomyLevel).description('Project doc autonomy: auto | default | confirm'),
  handoffEnabled: z.boolean().default(DEFAULT_SETTINGS.handoffEnabled).description('Quietly hand off project context on the first turn of a new session'),
  otherSessionAction: choice(OTHER_SESSION_ACTIONS, DEFAULT_SETTINGS.otherSessionAction).description('When another session has a problem: board | send | spawn'),
  learnDecisionBaseUrl: z.string().description('Decision model for Note as you chat: OpenAI-compatible base URL (optional)'),
  learnDecisionModel: z.string().description('Decision model for Note as you chat: model ID (optional)'),
  learnDecisionApiKey: z.string().description('Decision model for Note as you chat: API key or environment variable name (optional, never logged)'),
}).i18n({
  zh: {
    dockEnabled: '在底部栏显示。立即生效。',
    dockDetails: '底部栏显示详情：打开后底部栏一直显示完整详情；关闭时只显示简短状态，新提示会先停留 8 秒，再收进悬停时的浮窗。只影响显示。立即生效。',
    offerSaveToMemory: '允许把完成的会话存入记忆。',
    autonomyLevel: '项目文档自主度：全自动（auto）/ 默认（default，改 SPEC 须有用户原话）/ 每次都确认（confirm）。',
    handoffEnabled: '新对话首轮静默交接：开场自动带上当前阶段、已定约束和未决问题。',
    otherSessionAction: '其他会话出问题时：只标在项目板 / 发给那个会话 / 开新会话接手。',
    learnDecisionBaseUrl: '决策模型地址（OpenAI 兼容接口）：边聊边记用它判断约定和待办；不填就用默认模型。',
    learnDecisionModel: '决策模型 ID（可选）。',
    learnDecisionApiKey: '决策模型 API Key 或环境变量名（不写进日志，可选）。',
  },
  en: {
    dockEnabled: 'Show in the status bar. Applies immediately.',
    dockDetails: 'Show details in the status bar: on, the status bar always shows the full details; off, it shows a short status, and a new notice stays for 8 seconds before moving into the hover card. Display only. Applies immediately.',
    offerSaveToMemory: 'Offer to save finished sessions to memory.',
    autonomyLevel: 'Project doc autonomy: auto | default (user quote required for SPEC) | confirm every change.',
    handoffEnabled: 'Quiet first-turn handoff: carry stage, agreed rules, and open items into new sessions.',
    otherSessionAction: 'When another session has a problem: board only / send to that session / start a new session.',
    learnDecisionBaseUrl: 'Decision model address (OpenAI-compatible): the model Note as you chat uses to judge agreements and todos; leave empty to use the default model.',
    learnDecisionModel: 'Decision model ID (optional).',
    learnDecisionApiKey: 'Decision model API key or env var name (never logged, optional).',
  },
}).volatile();
