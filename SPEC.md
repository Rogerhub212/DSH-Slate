# DSH-Slate 0.2.0 重构 SPEC

| 项 | 内容 |
|---|---|
| 状态 | 2026-11-28 批准版已实现并合入 main（M0–M5，PR #1–#7）。**2026-11-29 新方向修订**：提醒模型、项目板监控台（P4）、进度清单、Dock 配色与动效 D，均并入 0.2.0。视觉约束同步落档于 `direction-approved.md`。§7.2 的 16 项已由用户确认（2026-11-29，都按建议）；本修订经用户审定前不开发。兄弟插件的答复已于 2026-12-03 全部到齐，各项状态（已确认 / 已定待对方实现）见 §3.6.1 |
| 版本 | 本规格写于 **0.2.0**（新方向并入 0.2.0，不另开版本）；0.2.1–0.2.3 在本规格上增改，AC 编号接着往下排。当前发布版本 **0.2.3**（`plugin/package.json` 是 `0.2.3`），不升到 `0.3.0` |
| 线上基线 | 当前：npm `@lightcheng/dsh-slate@0.2.3`（`latest`）与 GitHub Release `v0.2.3`（2026-12-06）。起草 0.2.0 时：`0.1.2`，状态 `schemaVersion: 1` |
| 被取代的实现 | 本地 `main` 上未发版的 4 个提交 `8038734`、`4a59e9a`、`a5ab409`、`956ab67`（磁盘结构 `schemaVersion: 2`）。本方案不为它们保留兼容义务，只要求读到它们的文件时不崩溃 |
| 宿主基线 | DeepSeek Harness `0.2.2-rc.5`，`engines.dsh` 保持 `>=0.2.1-rc.5 <0.3.0` |
| 兄弟插件基线 | DSH-Strata `0.5.1`（本地待发；`strataBudget` 与 `strata/fold-landed` 从 `0.4.1` 起就有；新方向的该写交接了另需 `strataBudget` v2 `lines()`，Strata 主控 2026-12-03 已定，Strata 尚未实现发版，§3.2.1）；DSH-Mem0 `0.5.0`（已发布） |
| 发布门禁 | 所有改动走 GitHub PR（merge commit）；推功能分支可以。用户亲测确认并明确下令之前，不推 main、不打 tag、不建 Release、不 `npm publish` |

---

## 0. 术语

| 术语 | 含义 |
|---|---|
| 项目（Project） | 按 §2.6 身份规则归并的一组会话，用 `projectId`（`p` + 16 位十六进制）标识，与 Mem0 分区 id 相同 |
| 未归属项目 | 工作目录是 home 目录（且不在 git 中），或是 DSH 默认工作区的会话所归入的固定分组 |
| 实时轨 | 本进程内宿主事件驱动的增量状态更新 |
| 对账轨 | 周期性枚举全部会话，对指纹变化的会话做增量重算 |
| 需介入 | 状态属于 `error`、`approval`、`question`、`failing`、`interrupted` 之一，或会话带升级标记（`escalated`，界面叫「要你看」）。项目板上这一组叫「需要确认」 |
| 等你处理 | 需介入中不变红的那几类：`approval`、`question`、`interrupted`、要你看。Dock 用动效区分，不用颜色（§4.8） |
| 证据（Evidence） | 从真实 `tool/call` + `tool/result` 配对中提取的受关注命令的执行结果 |
| 快照（Snapshot） | Host 推给 Client 的只读聚合视图（§5.3） |
| 驻留（Dwell） | Dock 在有新情况时显示完整句 8 秒，然后回到短句 |
| 提醒（Reminder） | Slate 发现问题时，往出问题的会话末尾追加的一条短消息（宿主消息形态 `form: 'notice'`），开头写明「Slate 自动提醒，不是用户发的」（§2.11） |
| 原因（Cause） | 一条提醒针对的具体问题，用 `(会话, 种类, 键)` 标识，例如 `(ses_1, stale, npm test)`。同一原因只提醒一次，没回应时按上限再提醒 |
| 升级 | 同一原因提醒到上限仍未回应，转给用户处理：会话进入「需要确认」并带 `↑`，Dock 计入「要你看」 |
| 提醒强度 | 设置项，4 档：关闭 / 克制 / 标准 / 积极，另可「自定义」（§2.11.3） |
| 进度清单（Checklist） | 项目文档里的复选框条目 `- [ ]` / `- [x]`，Slate 只读（§2.12） |
| 回来摘要 | 用户离开一段时间后回来，项目板顶部的一行汇总（§2.13） |

---

## 1. 重构目标与非目标

### 1.1 要解决的问题

本地 0.2.0 依赖模型调用 `project_progress_report` 汇报进度，带来四个问题：会漏报（模型不调用工具时侧栏空白）；占用每轮提示词与工具位；冷启动要专门开会话初始化；对已有会话和老会话看不见。

0.2.0 重构（M0–M5）把 Slate 改成了**纯宿主侧监控**：它只读宿主事件与本地会话记录，告诉用户三件事：哪些会话需要你、哪些在跑、哪些刚完成。项目之间用与 Mem0 相同的身份规则归并。

2026-11-29 用户确认的新方向在此基础上补两件事：

1. **提醒正在工作的模型。** 只看不说，问题要等用户回来才被发现。Slate 像 Strata 的 nudge 那样，在触发时往出问题的会话末尾追加一条短提醒；没有问题时什么都不加。
2. **项目板改成监控台。** 用户最常用的是「回来摘要」和「从清单派发」。项目板以进度清单为顶，下面是需要确认、运行中、提醒记录。

#### 1.1.1 定位（三件套分工）

| 插件 | 管什么 | 一句话 |
|---|---|---|
| DSH-Mem0 | 知道什么 | 长期知识与项目背景 |
| DSH-Strata | 装得下吗 | 会话内的上下文预算与折叠 |
| DSH-Slate | 跨会话的工作状态 | **接得上**（会话之间交接）、**对得上**（「说完成」和「真完成」）、**管得住**（并行会话不打架） |

- 三个插件各管自己范围的内容，不冲突。
- Slate 只说它观察到的**事实**：测试结果、文件改动、其他会话在做什么。它不说知识，不复述 Mem0 的记忆，也不评价上下文用量（那是 Strata 的事）。
- 采集事实仍只来自宿主观察（事件、钩子、会话记录），不依赖模型配合；Slate 仍不注册工具。

### 1.2 目标

| 编号 | 目标 |
|---|---|
| G1 | **没有问题时 0 Token；有问题时只追加一条短提醒。** 不注册工具，不加系统提示段，不改 runtime context，不破坏 DeepSeek 前缀缓存（提醒追加在消息末尾，之前的前缀逐字节不变） |
| G2 | 本进程会话的状态变化在 1 秒内反映到界面；跨进程会话和冷会话在一个对账周期内反映 |
| G3 | 多工作区、多 worktree 按项目归并，项目显示名与 Mem0 chip 逐字一致 |
| G4 | 界面只有右侧栏「项目」Tab、Composer Dock 和设置页三处，主体严守石墨单色 |
| G5 | Strata、Mem0 都是可选依赖：缺任一方时对应元素整块隐藏，Slate 单独安装 100% 可用 |
| G6 | 从 `0.1.2` 原地升级不丢用户手填的目标与验收标准：迁移进 v3 后保留在文件里，界面不再显示（项目板不再编辑目标，见 §2.9.6；设置页不再有「旧版记录」，见 §2.9.4，**已确认（用户 2026-11-30）**） |
| G7 | **提醒有界、可控。** 每条约 120 token 以内；同一原因只提醒一次，没回应时有上限地再提醒，到上限升级给用户；每步最多一条插件提醒；强度可调到「关闭」；Slate 自己从不动手改代码或文件 |
| G8 | **用户回来就能接上。** 回来摘要、进度清单、就地审批与回答、从清单派发、中断续跑，都在项目板上一步可达 |

### 1.3 非目标

- 不调用任何模型做分析，不提供「AI 整理项目摘要」。项目背景只复用 Mem0 已有的摘要（Phase 2）。（提醒、派发、续跑会让**对方会话**的模型多跑，那是对方会话的 Token，见 §2.2。）
- 不注册工具，不加系统提示段，不往 runtime context 放东西；没有问题时不往消息流追加任何内容。提醒只用宿主的 `notice` 消息追加在末尾（§2.11）。不往会话头部或宿主原生状态行注入内容。
- 不在 Host 侧充当审批应答者，不自动批准。就地审批 / 回答只经 Client 的 `pendingInteraction`，由用户亲手点（§4.2.4）；做不到时跳转原会话处理。
- 不做 429 自动恢复，不做排队自动派发（排在后续，§1.8）。唤醒空闲会话只在「积极」档、按预算进行（§2.11.4）；「中断续跑」只在用户点击后发生。
- Slate 不写项目里的任何文件：进度清单只读；「让模型新建 / 整理清单」是给会话发一段要求，由那个会话的模型去写。
- 不做左侧导航大页、看板列、燃尽图、工时、项目总完成度百分比。清单只显示「已勾 / 总数」和旁边一条细进度条（§2.12.3）：这是全插件**唯一**允许的进度条（门禁 X7 的唯一例外），数据只来自清单复选框计数；会话行、待办、上下文水位仍然不画进度条，也不显示百分比。
- 不转述 Strata 的「已省」数字，不重复显示当前会话的上下文 %；不说 Mem0 的知识。
- 不提供 Task / Check / Issue 手工看板。`0.1.2` 的旧记录原样留在磁盘上，0.2.0 不显示、不导出（§2.9.4，**已确认（用户 2026-11-30）**）。
- 不加「关键事件立即刷新」开关：实时事件永远立即生效，关掉它对用户没有价值。
- 不加侧栏宽度设置项。

### 1.4 已定决策（不再讨论）

| 编号 | 决策 |
|---|---|
| D1 | 方向采用全会话监控、多工作区视角、三件套弱耦合联动，不自建 LLM 摘要引擎。监控本身 0 Token；2026-11-29 起加上「有问题时追加一条短提醒」（D9） |
| D2 | 删除 `project_progress_report`、`project_progress_get` 两个工具，以及 `dsh-slate:project-progress` 系统提示段。新方向下仍不注册任何工具、不加任何系统提示段 |
| D3 | 图标定为 S1「刻度轨道」，细节见 §4.10 |
| D4 | 形态是纯右侧栏 Tab「项目」，顶部为 `当前项目 / 全部`、「更新于 …」和刷新按钮 |
| D5 | ~~`当前项目` 分四段：锁定目标、需介入、会话列表、项目背景~~（2026-11-29 由 D11 取代）。`全部` 是可折叠的三态分组列表：需介入、运行中、近期完成 |
| D6 | Dock 挂在 `conversation.composer.dock`，`order: 0`。无边框灰字，短句不超过 12 个汉字且不带产品名 |
| D7 | 设置页挂在 `plugins.bundle.config`，用朴素卡片，通过 `ctx.configForms` 热保存 |
| D8 | 主体只用石墨灰阶。冰蓝（深色 `#7dd3fc`，浅色 `#38bdf8`）只用于 18px Dock glyph 的「新完成」。2026-11-29 补充：Dock glyph 有报错时变红（D13） |
| D9 | （2026-11-29）**提醒模型**：照 Strata nudge 的方式，触发时往会话末尾追加一条 `notice`，开头写明不是用户发的；不改系统提示、不破坏前缀缓存。7 种提醒、护栏、4 档强度见 §2.11 |
| D10 | （2026-11-29）**其他会话出问题时**三选一：只标在项目板 / 发给那个会话（默认）/ 开新会话接手（§2.11.5） |
| D11 | （2026-11-29）**项目板改为监控台，布局按原型 P4**：回来摘要 → 项目卡（清单中段窗口 + Mem0 项目背景）→ 需要确认（标签行）→ 运行中 → Slate 提醒记录 → 近期完成一行（§4.2）。「锁定目标」被进度清单取代 |
| D12 | （2026-11-29）**进度清单只认复选框** `- [ ]` / `- [x]`，只读，来源顺序固定（§2.12） |
| D13 | （2026-11-29）**Dock 家族三色**：前景色（黑 / 白跟主题）、成功冰蓝、失败红，不用黄色；「等你处理」靠动效区分。动效用候选 **D「轨道本身在动」**（§4.8.3） |
| D14 | （2026-11-29）**面向用户的新功能**：回来摘要、从清单派发、中断续跑、待办收件箱（就地审批 / 回答）。会话关系树、排队自动派发、项目日报排在后续（§1.8） |

### 1.5 旧实现退役清单（全部删除，进防回归门禁）

| 退役项 | 原位置 | 处理 |
|---|---|---|
| `project_progress_report` 工具 | `src/tool.js`、`index.js` | 删除文件与注册 |
| `project_progress_get` 工具 | `src/tool.js` | 删除 |
| 系统提示段 `dsh-slate:project-progress` | `src/prompt.js` | 删除文件 |
| `export const inject = ['tools']` | `index.js` | 改为 `[]`，不硬依赖任何服务 |
| 快速初始化（`quickInit`，会花 Token 的冷启动提示） | `src/bootstrap.js` 中的 `triggerQuickInit`、`buildQuickInitPrompt`、`detectOverviewFiles` | 删除 |
| 汇报证据核对（FR-05 旧版） | `src/evidence.js` 中的 `verifyReportedChecks`、`findMatchingExecution`、`extractCoreReportedCommand`、`segmentMatchesReported`；`src/domain.js` 中的 `commandsMatch` | 删除。证据直接来自真实工具结果，不再有「声明」需要核对 |
| Task / Check / Issue / ReportEvent 领域模型与全部编辑 RPC | `src/domain.js`、`src/rpc.js` | 删除（只留 legacy 读取，见 §1.6） |
| 「最近实测（未归档）」、关联任务、忽略 | `observedExecutions` 相关代码 | 删除，改为按会话显示证据 |
| `readSync`（为同步提示词服务） | `src/store.js` | 删除 |
| 工作区线索卡、快速初始化按钮、任务轴、验收记录区、待修问题区、交付摘要按钮 | `src/client.js` | 删除 |

### 1.6 存量代码去留表

| 文件 | 去留 | 说明 |
|---|---|---|
| `plugin/index.js` | **改造** | 只在 `ctx.inject(['connection'], …)` 内挂载全部能力；Headless（无 `connection`）时什么都不做。接收 `config` 参数，并监听 `loader/volatile-update` 热更新 |
| `src/tool.js` | **删除** | — |
| `src/prompt.js` | **删除** | — |
| `src/observer.js` | **保留并改造** | 保留 `SHELL_TOOL_NAMES`、`isInterestingShellCommand`、`isPureInspectionCommand`、分段与分词逻辑，以及 `pendingCalls` 上限 200 的 LRU 和 `session/disposed` 清理。实时轨的 shell 子处理器是 `createShellPairer`（§2.4.1），不再每条事件落盘；旧的 `createPassiveObserver` 已删除 |
| `src/evidence.js` | **保留并裁剪** | 保留 `analyzeShellCommand`、`parseShellOutputStatus`（含 `masked` 判定）、`hasMaskedExitCode`、`summarizeOutput`、`runnerSignature`。`extractShellExecutions` 改造成纯函数 `extractShellPairs(events)`，供冷日志复用；它不能再读 `session.events` |
| `src/store.js` | **保留并改造** | 保留 `canonicalizeWorkspacePath`、`workspaceKey`（迁移时要算旧键）、`writeAtomicJson`、`acquireFileLock`、进程内队列 `enqueueInProcess`、`mutate`。存储根改为 `v3/`（§2.9）。删除 `readSync`、`observedExecutions` 和输出产物写入 |
| `src/domain.js` | **拆分** | `normalizeProject`（v1/v2 读取）、`normalizeAcceptanceCriteria`、`shortHash`、`sessionLabel`、`compactCommandTitle` 迁入 `src/legacy.js`；其余删除 |
| `src/bootstrap.js` | **拆分** | `collectGitSnapshot`（只取分支）、`resolveBrowserPeer`、`resolveWorkspaceId`、`formatOutputExcerpt`、`triggerFixSession`、`triggerTaskSession` 迁入 `src/dispatch.js`。两个提示词构造函数重写，不得提及任何 Slate 工具。`collectWorkspaceSessions` 中的 `session/list` 调用与 `blank` / `origin === 'subagent'` / 已归档过滤迁入 `src/discovery.js` |
| `src/rpc.js` | **保留骨架** | 保留 `ctx.connection.fetch.register` 的 RPC（`POST`）与 SSE（`GET`）注册、`rpcSuccess` / `rpcFailure`、20s keepalive、`abort` 清理。分发表按 §5.2 重写；SSE 改为全局快照流 |
| `src/export.js` | **删除**（**已确认（用户 2026-11-30）**） | 原先只用于设置页「旧版记录 → 复制为 Markdown」，卡片去掉后随之删除（§2.9.4） |
| `src/client.js` | **重写** | 保留：`isLiveHostOrigin`（`http:` / `https:` / `dsh-app:`）、相对路径 `resolveApiUrl`、SSE + `3s → 6s → 12s` 退避轮询与隐藏时暂停、locale 探测链、`openSession` 与 `openTabIn` 跨会话保持、首次 `requestWidth(420)`（不覆盖用户拖动）、`TabTitle`。其余全部重写 |
| `src/styles.css` | **重写** | 保留「禁止 `word-break: break-all`」门禁 |
| `src/i18n/{index,zh,en}.js` | **保留基建，重写词典** | 键集一致性校验继续生效 |
| `lib/client.js` | 构建产物 | 由 `scripts/build.mjs` 生成 |
| `cordis.patch.yml` | **改造** | 增加 `config` 默认值（§4.9.3） |
| `scripts/verify.mjs` | **保留并扩展** | 加入 §4.12 的静态门禁 |
| `scripts/ui-stress-test.mjs` | **重写** | 按 §6.3.2 |
| `scripts/e2e-v02.mjs`、`e2e-dsh.mjs`、`e2e-autoflow.mjs` | **删除** | 由 `scripts/e2e-020.mjs` 取代 |
| `test/prompt-bootstrap.test.mjs` | **删除** | 由 `test/zero-token.test.mjs` 取代（新方向下该文件改测「默认不注册工具、不加系统提示段；提醒只在触发时追加」，§6.3.1） |
| `test/domain.test.mjs` | **改为** `test/legacy.test.mjs` | 覆盖迁移 |
| `test/observer.test.mjs`、`store.test.mjs`、`rpc.test.mjs`、`i18n-export.test.mjs` | **保留并改造** | 保留锁、原子写、协议识别、噪声过滤用例 |
| 新增 | — | `src/vendor/project-scope.js`、`src/identity.js`、`src/discovery.js`、`src/coldlog.js`、`src/tracker.js`、`src/reconcile.js`、`src/state-machine.js`、`src/snapshot.js`、`src/interop.js`、`src/settings.js`、`src/redact.js`、`lib/config.js`、`icon.svg` |
| `prototype-plugin/` | 不动 | 仍只作历史参考 |
| 新增（新方向，文件名为建议） | — | `src/remind/engine.js`（触发判定，纯函数为主）、`src/remind/causes.js`（原因去重、重复与升级）、`src/remind/deliver.js`（投递：pre-step、post-execute、inject、followup，**全插件唯一**调用这些宿主接口的文件）、`src/remind/text.js`（提醒文案与 token 上限）、`src/remind/store.js`（持久待发队列与提醒记录）、`src/files.js`（逐会话文件改动）、`src/checklist.js`（清单查找与解析）、`src/away.js`（回来摘要）、`src/inbox.js`（Client：`pendingInteraction` 适配层）、`src/dock-motion.js`（Client：动效 D） |

### 1.7 旧需求编号去向

| 旧编号（本地 0.2.0） | 去向 |
|---|---|
| FR-01 项目隔离 | 由新 FR-05 取代（按项目身份归并，不再按 realpath 隔离） |
| FR-02 / FR-09 / FR-10 汇报工具、提示词、`project_progress_get` | 退役 |
| FR-03 动态更新与恢复 | 并入新 FR-03 / FR-04 / FR-17 |
| FR-04 用户编辑 | 曾收敛为新 FR-09（只保留目标与验收标准）；2026-11-29 起目标改为只读保留，FR-09 改为进度清单 |
| FR-05 证据核对 | 改造为新 FR-08（直接取真实结果，防掩盖退出码） |
| FR-06 问题与验收记录 / FR-14 行动闭环 | 退役；派发与新建修复会话保留为新 FR-13 |
| FR-07 会话导航 | 保留为新 FR-12 |
| FR-11 完整输出查看 | 改造为新 FR-14（按需从日志或内存取，不再落盘产物） |
| FR-12 子路径与 SSE 节流 | 保留为新 FR-17 |
| FR-13 被动实测 | 并入新 FR-02 / FR-08 |
| FR-15 双语 | 保留为新 FR-19 |
| FR-16 交付摘要导出 | 删除：「旧版记录」卡片去掉后没有导出入口（§2.9.4，**已确认（用户 2026-11-30）**） |

### 1.8 后续（不在 0.2.0）

| 项 | 说明 |
|---|---|
| 会话关系树 | 探针结论：宿主只给 subagent 的边；Slate 派发的边由 Slate 自己记录（`requestId` 前缀 `slate-fix-` / `slate-task-`）；普通 fork 只能靠冷日志前缀匹配。0.2.0 只记录 Slate 派发的父子关系（§2.9.1），不做树形界面 |
| 排队自动派发 | 清单的下一项在当前会话完成后自动派发。0.2.0 只做用户点击的「派发新会话」 |
| 项目日报 | 按天汇总完成、验证、提醒与清单变化 |
| 429 自动恢复 | 不做 |

---

## 2. 核心架构、采集管线与提醒引擎

### 2.1 总览

```
             ┌──────────── Host 进程（带 connection 的 Web / Desktop） ───────────┐
 session/event ──► tracker（实时轨，O(1) 内存更新） ─┐                              │
 strata/fold-landed ──────────────────────────────────┤                              │
                                                      ▼                              │
 定时器 / 刷新按钮 ──► reconcile（对账轨） ──► SessionIndex（内存，≤2000） ──► snapshot ─┼─► SSE / RPC ─► Client
     │  workspaceRegistry / ctx.sessions / session/list                   ▲          │      （侧栏 + Dock）
     │  session_projcache 指纹 ──► coldlog（多帧 zstd 尾部解码）             │          │
     └──► identity（vendor/project-scope） ─────────────────────────────────┘          │
 interop：strataBudget.pressure / lines（v2，已定未发版）/ mem0Context（Phase 2）       │
 state/projects/<projectId>.json（清单来源等，加锁原子写）  cache/sessions.json（可重建）│
                                                                                       │
 SessionIndex + 文件改动 + 证据 ──► remind/engine（触发判定）──► causes（去重、上限、升级） │
     ──► remind/deliver：agent/pre-step（prepend）· tools/post-execute · agents.get(id).inject / followup
     ──► remind/store：持久待发队列 + 提醒记录 ──► snapshot（最新一条 / 记录 / 升级标记）   │
 checklist（只读 MAINTENANCE / PROGRESS / SPEC）──► snapshot.projects[].checklist          │
             └─────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Token 约束

**原则：没有问题时 0 Token；有问题时只追加一条短提醒。**（2026-11-29 取代原「0 Token 硬约束」。）

1. **永远不做**：调用 `ctx.tools.register`、`ctx.systemPrompt.section`；监听 `system-prompt/assemble`；往 runtime context 里放任何东西；改写已发出的消息；Slate 自己调用模型做分析。
2. **提醒**（§2.11）是唯一的自动追加：一条 `role: 'user'`、`source.kind: 'dsh-slate'`、`form: 'notice'` 的消息，追加在本步消息末尾（或排进对方会话 inbox），开头写明「Slate 自动提醒，不是用户发的」。每条 ≤ 120 token，每步最多一条插件提醒。没有触发时不追加任何内容。
3. **用户主动操作**：「新建会话修复」「派发」「从清单派发」「中断续跑」「让模型新建 / 整理清单」「开新会话接手」都是用户在界面上点击后才发生，Token 由目标会话消耗。
4. **唤醒**：只有「积极」档允许用 `agent.followup` 唤醒空闲会话，且有次数预算（§2.11.4）。其他档只用排队的 `inject()`，不唤醒。禁止 `send(msg, 'next-turn', false)`（探针：它会让提示自己变成完整一轮，并出现在输入框排队列表）。
5. 事件处理器第一行就按类型白名单过滤（§2.4.1），不处理流式 chunk，不克隆 `session.events`。
6. 缓存：提醒追加在末尾，之前的消息不变，前缀逐字节不变。探针实测：470 字符的提醒约 126 个 provider token，只在第一次按未命中计费，之后进入缓存前缀（§2.10 P28）。真正的开销是模型对提醒的反应（多几步），所以护栏（§2.11.2）比单条长度更重要。
7. 验收方式：①默认不注册工具、不加系统提示段（单元测试）；②没有触发时，同一脚本在装与不装 Slate 两种情况下发给模型的请求逐字节相同（AC-01、T9）；③触发时只多一条提醒，前缀逐字节不变（AC-24、T11）。

### 2.3 挂载与进程模型

- `index.js` 中 `inject = []`。`apply(ctx, config)` 只在 `ctx.inject(['connection'], …)` 回调里挂载 tracker、reconcile、RPC 和 SSE。
- Headless 进程不挂载任何东西。它的会话由 Web / Desktop 进程在对账轨上通过磁盘读到。所以 **Headless 会话收不到提醒**，只在项目板标出问题。
- 提醒引擎的宿主钩子（`agent/pre-step`、`tools/post-execute`、`agent/turn-stopping`、`agent/created`）同样只在带 `connection` 的进程里注册，只作用于本进程的会话。`ctx.agents` 用时再取（晚就绪）。
- 同一台机器可能有多个带 `connection` 的进程（desktop 与 web profile 共用 `DSH_HOME`）：
  - 用户数据（清单来源、提醒设置以外的项目状态、提醒记录）的写入走文件锁和原子写；
  - 跨进程的会话（在另一个进程里活跃）只标在项目板，不投递提醒（探针 Q2：`ctx.agents.get` 只认本进程）；
  - 派生缓存允许后写者覆盖。
- 不读 `ctx.storage` 和 `dsh-storage-json`，原因见本地 0.2 SPEC §7：它们按单进程单写者设计。
- 宿主自带服务晚于插件 `apply` 就绪（M0 实测）：web 进程里 `apply` 时只有 `sessions`、`sessionProjections`、`configEditor` 可用；`typertGateway`、`workspaceRegistry`、`workingDirectory`、`workspaceChanges`、`sessionPersistence`、`agents`、`userQuestions`、`connection` 要几秒后才就绪。一律在使用时用 `ctx.get?.(name)` 取，或用 `ctx.inject([...])` 条件挂载；`apply` 时取不到不算错误。

### 2.4 双轨采集

#### 2.4.1 实时轨（tracker）

用 `ctx.inject(['sessions'], …)` 条件注册 `sessionCtx.on('session/event', (session, event) => …, { global: true })`。回调签名是两个位置参数，已核实。同时注册 `session/disposed` 做清理。

事件类型白名单（不在表中的直接 `return`）：

| 事件 | 用途 |
|---|---|
| `turn/start` `{ turn }` | 进入 `running`，清掉本轮的审批、提问和报错标记 |
| `turn/end` `{ turn, reason }` | 按 `reason.kind` 迁移（§2.7.2）。如有 Strata，在这一刻采一次水位。同一时刻读一次 `ctx.sessionProjections.stateOf(session, 'turnOutline')`，取最后一轮的 `response` 作为「进展」一句（P17） |
| `tool/call` `{ turn, step, callId, name, arguments }` | 只看四类：`SHELL_TOOL_NAMES` 的命令（0.2.2-rc.5 的 shell 工具名是 `bash`，`arguments` 是 JSON 字符串）；`name === 'ask_user_question'`（进入 `question`，P18）；需要审批的调用（与 `approval/asked.callId` 配对）；**`name` 为 `write` / `edit`**：解析 `arguments.file_path`，连同事件 `time` 记入逐会话文件改动（§2.8.1，P25） |
| `tool/result` | 与 `pendingCalls` 配对生成证据；结束同一 `callId` 的审批或提问挂起 |
| `approval/asked` `{ id, toolName, callId?, reason? }` | 进入 `approval`（P2） |
| `approval/decided` `{ id, outcome }` | 同一 `id` 的审批结束，离开 `approval`。`outcome ∈ allowed-once / rejected / cancelled / unavailable`；Headless 没有应答者时立即为 `unavailable` |
| `todo/write` `{ todos: [{ content, status }] }` | 记 todo，以最后一条为准（P6）。不解析 `todo_write` 的参数字符串 |
| `llm/retry` | 记 `retryCount`，状态仍为 `running`，**不算报错** |
| `assistant/message` | 只在拿不到 `turnOutline` 时使用：取最终文本的第一句，脱敏后截到 120 字，作为「进展」一句 |
| `user/message` 且 `source.kind === 'user'` | 首条消息用于识别机器会话、兜底标题；之后的用户消息用于解除升级标记（§2.11.2）。`source.kind === 'runtime-context'` 的快照**一律忽略**（interop §1 规则）。`source.kind === 'dsh-slate'`（Slate 自己的提醒）记为「已送达」，不算用户输入；其他插件的 `notice`（如 `strata`）同样不算用户输入 |
| `workspace/changes` `{ turn }` | 下一 tick（`setTimeout 0`）调 `ctx.get('workspaceChanges')?.summary(session.id, event.seq)`，取 `{ total, added, deleted, files[].path }`；在事件回调里同步调用会返回 `undefined`（P5）。summary 里的 `cwd` 是绝对路径，直接丢弃。只有 web / desktop Profile 装了该插件，Headless 会话没有这条事件。这份按轮的路径清单也并入逐会话文件改动（能补上 bash 造成的改动，但只在轮末出现，§2.8.1） |

**提醒引擎的宿主钩子**（新方向，只在带 `connection` 的进程注册，都在 `src/remind/deliver.js` 里）：

| 钩子 | 注册方式 | 用途 |
|---|---|---|
| `agent/pre-step` | `ctx.on('agent/pre-step', async (p, next) => …, true)`（第三个参数 `true` = prepend，最外层先执行） | 先 `await next()` 拿到其他插件的决定；本步已有其他插件的 `notice`（`source.form === 'notice'` 且 `source.kind` 不是 `dsh-slate`；Strata 约定的是 `form`，§3.6.1 S2）时，Slate 本步不发，改用 `inject()` 顺延到下一步；否则在 `messages` 末尾追加 Slate 的提醒（标准档及以上，或领取已排队的提醒）。P21、P26 |
| `tools/post-execute` | `ctx.on('tools/post-execute', async (exec, res, next) => await next())`，原样返回 | **只记账，不投递（已确认（用户 2026-11-30））**：读 `write` / `edit` 结果里的规范化绝对 `path`（转成项目相对路径后才存）。工具结果引出的提醒（反复重试、测试又失败等）只进待发队列、记为「下一步送」，由下一步的 `agent/pre-step` 追加，走 §2.11.2 第 9 条的避让，所以「每步最多一条插件提醒」对所有种类都成立；送达时机与原来的 `additionalContexts` 相同（都是下一步）。不使用 `additionalContexts`（门禁 X2）。P21、P25 |
| `agent/turn-stopping` | `ctx.on('agent/turn-stopping', ({ agent }) => agent.inject(notice))` | **收尾前拦截**（用户 2026-12-03）：除关闭外三档都有，判「没跑测试」`gap`、「改后没重测」`stale`，以及档里开着的「该勾清单了」`recon`；一步只送一条，优先级 gap > stale > recon；**同一原因每轮最多拦一次**，模型被拦后仍要结束就放它结束（§2.11.4）。会让本轮至少多跑一步 |
| `agent/status` | `ctx.on('agent/status', ({ agent, status }) => …, { global: true })` | **投递时机**（用户 2026-12-03，替换 100 ms 轮询）：要等会话收尾的投递在该会话自己的 `idle` 时做（按会话 id 匹配，子代理也发 status，自然忽略）。`inject` 在回调里同步调；`followup` 推到 `setTimeout(0)` 之后、再确认还是 idle 才调，**不用 queueMicrotask**（实测 5/5 丢唤醒）。证据：`.scratch/status-idle-probe/FINDINGS.md` |
| `agent/disposed`、`session/disposed` | `ctx.on(…, { global: true })` | 清掉该会话还在等 idle 的投递 |
| `agent/created` | `ctx.on('agent/created', …)` | 会话被恢复时，把 Slate 持久待发队列里属于它的提醒重新 `inject()`（宿主关停时排队的 inject 会丢，P23） |

`agent/status` 只用于上面的投递时机，不进状态机；`agent/error` Slate 不订阅，报错只看 `turn/end` 的 `reason.kind === 'error'`（P4）。

**挂起轮询（P18）**：只在索引里有 `running` 会话时，每 1 秒读一次 `ctx.get('typertGateway')?.getPendingRemoteEvents()`。它是纯内存调用，返回 `{ event, agentId }[]`：`user-questions/request` 驱动 `question`，`approval/request` 作 `approval` 的兜底（§2.7.2）。没有 `running` 会话时不设定时器。挂起状态的变化没有事件通知，这是唯一来源。

性能约束：处理器同步执行，不 `await`，不写盘，平均耗时 < 0.2ms。写回 SessionIndex 后标脏；快照推送以 250ms 合并一次。

#### 2.4.2 对账轨（reconcile）

每个对账周期执行一次：

1. **枚举**：`workspaceRegistry.list()` 中各工作区的 `sessionIds`，并上 `ctx.sessions` 的活跃会话，按 id 去重，再减去 `registry.archivedSessionIds`。
2. **元数据**：通过 `typertGateway` 调一次 `session/list`（`args: { _request: {} }`，8s 超时，复用 `resolveBrowserPeer`），返回 `{ items: [...] }`。每项取 `projections.values.title`、`cwd`、`blank`、`origin`、`updatedAt`（毫秒数字）、`running`、`agentAvailable`。没有 `displayTitle`，那是 Client 端派生的字段（P9）。同一 `DSH_HOME` 下 Headless 进程写的会话也会列出。取不到时用 registry 和 projcache 兜底。
3. **过滤**（§2.5.3）。
4. **指纹比对**：
   - 活跃会话用事件计数或 revision；
   - 冷会话用 `session_projcache/sessions/<id>.json` 的 `(mtimeMs, size)`，没有 projcache 时用日志文件的 `(mtimeMs, size)`。
   - 指纹不变的会话跳过。
5. **重算**：
   - 活跃会话以 tracker 的结果为准，只刷新标题和分支；
   - 冷会话先读 projcache 快路径，日志指纹变了才解码尾部帧（§2.5.4）。
6. **归并**：重算项目身份（§2.6）与需介入集合。快照 revision 有变化才推送。

调度约束：

- 每处理一个会话就让出事件循环（`setImmediate`）；
- 每个周期最多做 20 次冷解码，剩下的排到下个周期；
- 同一时刻只跑一个对账（单飞锁）；周期到了而上一轮还没结束就跳过这一拍。

#### 2.4.3 节律、暂停与冻结

| 规则 | 行为 |
|---|---|
| 周期 | `refreshSeconds` 可选 `10 / 30 / 60 / 300 / 0`，默认 `60`。`0` 表示手动：没有定时器，只有实时轨和刷新按钮 |
| 窗口不可见 | Client 在 `visibilitychange` 时调 RPC `presence`，并每 60s 心跳一次。Host 只有在「至少一个订阅者可见」时才运行定时对账；实时轨始终运行（只改内存，代价可忽略） |
| 恢复可见 | 距上次对账已超过一个周期就立即对账一次 |
| 刷新按钮 | RPC `refresh`，立即做全量对账，每个 Client 3 秒内最多一次 |
| 悬停冻结 | Client 端规则（§4.5），Host 照常对账 |
| 界面不显示倒计时 | 只显示「更新于 …」 |

### 2.5 会话发现与冷历史读取

#### 2.5.1 数据源优先级

| 字段 | 优先级 |
|---|---|
| 标题 | `session/list` 的 `projections.values.title` → projcache `rows.title.val` → `header.title` → 首条用户消息前 40 字 → `会话 <短ID>`（`session/list` 没有 `displayTitle`，P9） |
| 工作目录 | 活跃会话用 `workingDirectory.get(session)`，用 vendor 的 `sessionWorkingDirectory` 规则，`cd` 后会跟随；冷会话用 `session/list` 的 `cwd`，其次 `sessionPersistence.readHeader(id).cwd`，再次冷日志首帧 header 行的 `cwd` |
| 最近活动 | tracker 事件时间 → `session/list.updatedAt`（毫秒数字）→ 日志 `mtimeMs`（projcache 没有更新时间字段） |
| 运行状态 | tracker → 冷日志尾部（§2.5.4） |

#### 2.5.2 projcache 快路径

读 `$DSH_HOME/storages/session_projcache/sessions/<id>.json`：单文件大于 1 MiB 跳过；解析失败按「无 projcache」处理。

- 结构（P7 实测，约 5–6 KB）：`{ version: 7, record: { identity: { formatVersion, createdAt, cwd, isSeeded, inheritedEventCount }, rows: { <key>: { ver, seq, val } } } }`。
- Slate 用到的 rows：`title`、`turnBoundary`（`{ openTurnStartSeq, lastStepStartSeq, lastStepBoundary, lastTurn }`）、`todos`、`approvalState`、`workingDirectory`、`llmRetry`；web 会话另有 `turnOutline`（形状同 `stateOf`）。`userQuestions` 只记 timed 版本的提问，不用。
- 没有更新时间字段：最近活动用 `session/list.updatedAt` 或文件 `mtimeMs`。
- `rows.*.seq` 小于日志末尾时视为过期。被强杀的进程，其记录可能停在 `seq: -1`（全空）；所以判断 `interrupted` 必须读日志尾部，不能只看 projcache。
- 只要 projcache 能回答标题、轮次和 todo，且不需要判断中断，就**不解码日志**。

#### 2.5.3 过滤规则

以下会话不进入索引：

1. `session/list` 标为 `blank: true`，或 `origin === 'subagent'`；
   - **子代理会话三处都拦（已确认（用户 2026-12-02））**：
     - 实时事件：`session/event` 带来的会话对象，`header.origin === 'subagent'` 或带 `header.parentSession`（宿主建子代理时写进会话头，第一条事件就有）时整条跳过：不建记录、不进索引、不送提醒引擎、不采样水位、不读改动、不算用户操作。索引里已有的旧记录（来自旧版本或缓存）在它下一条事件时删掉；
     - 对账：`session/list` 的 `origin === 'subagent'` 或带 `parentSessionId`、活跃会话的会话头是子代理、冷日志会话头是子代理，都从索引删掉；
     - 快照兜底：标为子代理的记录不进 `sessions`，运行中、需要确认、近期完成里都不会出现。
2. 已归档（`archivedSessionIds`）；
3. 机器维护会话：首条 `source.kind === 'user'` 的用户消息文本以 `^\[dsh-[a-z0-9-]+:delegated\s+[a-z0-9_-]+\]` 开头，或会话标题匹配同一正则（例如 `[dsh-mem0:delegated review]`）。普通用户会话不受这条影响；
   - 首条用户消息只看 `source.kind === 'user'` 的那条，`runtime-context` 快照不算；
   - 冷会话拿不到首条消息时只按标题判断；
4. 拿不到工作目录，且也不在任何工作区里。

Slate 自己派发的会话不加机器前缀，按普通会话显示。

#### 2.5.4 多帧 zstd 冷读

- 路径：`$DSH_HOME/sessions/<escaped-path>/<session-id>/session.v4.jsonl.zstd`。实际以 `sessionPersistence` 给出的位置为准；拿不到再按目录规则查找。
- 该文件由多个 zstd frame 首尾拼接而成（实测 5–17 帧）。`zlib.zstdDecompressSync` 和流式的 `zlib.createZstdDecompress()` 都只解第一帧（P8 实测），所以**禁止整文件直接解压**。
- 首帧只含 header 行 `{ "type": "session", "version": 4, "id", "createdAt", "cwd", "isSeeded", "delegationDepth" }`，冷会话的 cwd 可以直接取这一行。
- **帧索引**：从文件头开始走帧结构，不靠在字节流里搜魔数：
  - 普通帧：读魔数 `0x28 0xb5 0x2f 0xfd` → 解析 Frame_Header（描述符、窗口、字典 id、内容大小字段长度）→ 逐个读 3 字节 Block_Header，取 `Block_Size` 和 `Last_Block` 位 → 可选的 4 字节校验和。
  - 可跳过帧（魔数 `0x184D2A50`–`0x184D2A5F`）按长度字段跳过。
  - 结构不合法时停在已知的最后一个完整帧，并把文件标为「尾部损坏」。
- **增量**：帧索引按 `(path, size, mtimeMs)` 缓存。文件变大时从上次的末尾偏移继续走，日志是只追加的。
- **尾部解码**：从最后一帧向前逐帧解压，直到满足以下任一条件：拿到最后一个 `turn/start` 之后的全部事件；解压量达到 8 MiB；已到文件头。
- **上限**：压缩体大于 64 MiB 的日志不解码，只用标题和元数据；解码结果放入 LRU（6 条，合计不超过 48 MiB）。
- **按需历史查找（0.2.3，M13，AC-37）**：只用于 `getEvidenceOutput`（§5.2）。冷读只重放最后一轮，重启后更早几轮的证据不在会话证据里；这时按证据 id 在日志里找对应的 shell 调用（`coldlog.findEvidenceCall`）：
  - 证据 id 是 `'e' + sha256(sessionId + '\0' + callId)[:16]`，反推不出 `callId`，所以从尾向前逐帧解码，对每个 `SHELL_TOOL_NAMES` 的 `tool/call` 算 id 比对；找到后从该调用所在帧往后找配对的 `tool/result`。
  - 单次请求解码 ≤ 8 MiB（扫描与配对合计），复用帧解码 LRU；压缩体 > 64 MiB 不解码。8 MiB 内没找到返回 `slate/output-unavailable`；已扫过的帧记在索引里不再扫，所以再点一次会从上次停下的地方继续往前。
  - **调用索引**：按文件在内存里记「证据 id → `{ callId, 帧序号 }`」（每文件 ≤ 2000 条、最多 200 个文件，不落盘），同时记 `{ dev, ino, size, lastFrameEnd, tailProbe }`：`lastFrameEnd` 是最后一个完整帧的结束偏移，`tailProbe` 是它前 64 字节的哈希。超过 2000 条时较早的条目让位，没命中时把让位过的帧再扫一遍，结果不变。
  - **日志还在追加时**：每次查找先 `fstat` 一次，本次只读当时的 `[0, size)`，查找期间追加的字节留给下一次。下次查找时：`dev` / `ino` 变了（文件被替换）、`size` 变小（被截短）、或 `lastFrameEnd` 处的 `tailProbe` 对不上（前面的内容被改写）→ 整个索引和这个文件的解码缓存作废重建；只是变大且 `tailProbe` 对得上 → 纯追加，保留已有条目，只补扫新帧。末尾只写了一半的帧不入索引、不当错误，写完后下次再读。
  - 不依赖帧按行对齐：帧首、帧尾不完整的行与相邻帧拼起来再解析，一行可以跨多帧。同一会话里 `callId` 重复时，取离文件尾最近的那次调用及其之后的结果。
  - 伪造或其他会话的 id 永远对不上（哈希里带 sessionId），扫到文件头仍没有就是 `slate/evidence-not-found`。
- **可用性**：P8 已确认 DSH `0.2.2-rc.5` 的宿主 Node（Electron-as-node `v24.21.0`）有 `zlib.zstdDecompressSync`，`coldHistory = true`。以下降级保留，以防未来版本缺失：没有 `zlib.zstdDecompressSync` 时，冷会话只显示标题与时间，状态记 `idle`，快照里 `capabilities.coldHistory = false`。界面不提示，按降级处理。
- 解码出的 JSONL 逐行解析，坏行跳过。同一套 `extractShellPairs`、todo 和审批提取逻辑与实时轨共用（纯函数）。

### 2.6 项目身份归属模型

#### 2.6.1 规则（与 `DSH-Mem0/lib/project-scope.js` 完全一致）

1. 先求工作目录的 realpath。若它是 DSH 默认工作区（`workspaceRegistry.state.defaultWorkspaceId` 对应的工作区，或标题仍是 `default-workspace` 的工作区），直接归入**未归属项目**。
2. 并发执行 `git -C <dir> rev-parse --show-toplevel --git-common-dir` 与 `git config --get remote.origin.url`，超时 2s，使用 vendor 的 `gitEnv()`（去掉 `GIT_DIR` 等变量，关闭交互提示和可选锁）。
3. 有 `origin`：`projectId = p + sha256('git:' + normalizeGitRemote(origin))[:16]`，`name = displayName(remote)`。
4. 否则有仓库：`projectId = p + sha256('root:' + normalizePath(commonDir || root))[:16]`。同一仓库的多个 worktree 共用 `--git-common-dir`，自然归为一个项目。
5. 否则：如果目录是 home，归入**未归属项目**；不是就用 `cwd:` 路径哈希。
6. `root` 与 `cwd` 两种 id 记为 git 项目的 aliases。某个 id 命中已记录 git 项目的 alias 时，按那个 git 项目归并（与 Mem0 的 `#canonical` 规则相同）。

#### 2.6.2 实现约束

- `src/vendor/project-scope.js` **原样拷贝** Mem0 的 `lib/project-scope.js`，文件头写明来源提交号与 sha256。Slate 只用其中的纯函数与 `gitQuery`：`normalizeGitRemote`、`normalizePath`、`projectIdentity`、`dshDefaultWorkspaces`、`sessionWorkingDirectory`、`displayPath`、`gitQuery`。
- 缓存与解析器由 Slate 自己的 `src/identity.js` 实现，不复用 Mem0 的 `ProjectResolver`，因为它的缓存上限 `MAX_CACHED = 64` 对全工作区视角太小：
  - 按 cwd 缓存 512 条，TTL 10 分钟；git 超时的结果只缓存 60 秒；
  - 已记录项目（name、kind、aliases）存入 `v3/state/known-projects.json`。
- **显示名逐字对齐 Mem0 chip**：`name.replace(/\s+/g, ' ').trim().slice(0, 40)`。
  - 注意：`normalizeGitRemote` 会把路径转成小写，所以 origin 为 `github.com/light-cheng/DSH-Slate` 的项目，Mem0 与 Slate 都显示 `dsh-slate`；没有 origin 的仓库保留文件夹原有大小写。Slate 不得自行美化。
- 未归属项目的显示名：zh「未归属项目」，en「No project」；`kind = 'unassigned'`，固定 `projectId = 'unassigned'`。
- Phase 2 时，若 `mem0Context.projectOf()` 有答案，优先用它的 `projectId` 和 `name`（§3.3），以消除两边 known 表不同带来的差异。

### 2.7 统一会话状态机

#### 2.7.1 状态与优先级

| 优先级 | 状态 | 中文标签 | 英文标签 | 分组 | 颜色 |
|---|---|---|---|---|---|
| 1 | `error` | 报错 | Error | 需介入 | `state-error-primary` |
| 2 | `approval` | 待审批 | Needs approval | 需介入 | `state-warn-primary` |
| 3 | `question` | 待回答 | Needs answer | 需介入 | `state-warn-primary` |
| 4 | `failing` | 未通过 | Failing | 需介入；Slate 在管、还没升级时在近期完成（见下） | `state-error-primary` |
| 5 | `interrupted` | 中断 | Stopped | 需介入 | `state-warn-primary` |
| 6 | `running` | 运行中 | Running | 运行中 | `label-primary` |
| 7 | `done` | 已完成 | Done | 近期完成 | `label-tertiary` |
| 8 | `idle` | 空闲 | Idle | 不进 `全部` | `label-dimmed` |

**升级标记 `escalated`（新方向）**：不是第 9 个状态，而是叠加在任意状态上的标记，表示「Slate 提醒到上限仍未回应，转给你了」。

- 带标记的会话进入需介入（项目板「需要确认」、`全部` 的需介入组、Dock 计数），不论它本身是 `running` 还是 `done`。在需介入内的排序与原状态的优先级相同；状态本身不属于需介入时，排在 `interrupted` 之后。
- 界面文字「要你看」/ `For you`（0.2.1 前叫「提醒未回应」），标签和行上带 `↑`，用石墨粗体，不用红黄（§4.1）。
- 标记的设立与解除见 §2.11.2。

**Slate 在管的 `failing`（0.2.2，用户 2026-12-05，E2）**：本轮的 `failing` 已由提醒引擎在收尾前拦截过、还没升级（快照字段 `failingOwned`，§5.3），就不算需介入：项目板和 `全部` 把它放在「近期完成」组，行上照常带 ✕ 和「exit N · runner」；Dock 不计红、不驻留（§4.8.1）；排序与 `done` 相同。升级后（`escalated`）照常进需介入；Slate 没能先拦的（提醒关闭、`failing` 种类关闭、会话不能投递、本轮没经过 `turn-stopping`）也照常直接进需介入（§2.11.1）。`failingOwned` 在下一次 `turn/start` 清掉。

#### 2.7.2 迁移表

| 触发 | 条件 | 新状态 |
|---|---|---|
| `turn/start` | — | `running`，清除 `approval`、`question`、`error`，保留证据 |
| 审批挂起（`approval/asked`；兜底：pending 列表出现该会话的 `approval/request`） | 会话为 `running` | `approval`，记 `{ callId, toolName, command ≤120, askedAt }` |
| 审批决议（同一 `id` 的 `approval/decided`，或同一 `callId` 的 `tool/result`，或 pending 列表里该会话的 `approval/request` 消失） | — | `running` |
| 提问挂起：活跃会话出现 `name === 'ask_user_question'` 的 `tool/call`（立即生效），或 pending 列表出现该会话（`agentId`）的 `user-questions/request`（方案审阅只有这一路，P18） | 会话为 `running` | `question`，记 `{ callId?, askedAt }`。不用 `userQuestions.active` 投影（阻塞式提问不进入它），也不用文本启发式猜 |
| 提问解除：同一 `callId` 的 `tool/result`，或 pending 列表里该会话的 `user-questions/request` 消失 | — | `running` |
| `llm/retry` | — | 保持 `running`，`retryCount + 1` |
| `turn/end`，`reason.kind` 为 `completed` 或 `max-tokens` | 本轮最后一条受关注证据是 `failed`，且之后没有同一 `runnerSignature` 的 `passed`。「受关注的失败」只算 A 级验证（§2.7.3 第 2 条）；runner 取自组合命令里真正的验证命令（§2.7.3 第 8 条，0.2.2） | `failing`。进不进需介入由 §2.11 判定（0.2.2：Slate 先拦，拦过还没升级的不进，§2.7.1） |
| `turn/end`，`reason.kind` 为 `completed` 或 `max-tokens` | 其他情况 | `done`，记 `doneAt` |
| `turn/end`，`reason.kind === 'aborted'` 且 `reason.reason.kind` 为 `user`、`parent` 或 `hook` | — | `idle`（主动停止，不算需介入） |
| `turn/end`，`reason.kind === 'aborted'` 且 `reason.reason.kind === 'disposed'` | 宿主关停时中止 | `interrupted` |
| `turn/end`，`reason.kind === 'error'` | — | `error`，记 `{ code, message ≤120 }`，取自 `reason.error` |
| `turn/end`，`reason.kind === 'blocked'` | — | `error`，code 记为 `blocked` |
| `turn/end`，`reason.kind === 'interrupted'` | 恢复会话时补写，或宿主冷读时合成 | `interrupted` |
| `turn/end`，`reason.kind === 'forked'` | 只出现在 fork seed | 忽略，不改状态 |
| 冷读：日志尾部是 `turn/start` 而没有 `turn/end` | 会话不在 `ctx.sessions`，且最后一条事件早于 2 分钟前（进程被强杀就是这种情况） | `interrupted` |
| 冷读：尾部有未决审批（`approval/asked` 没有对应的 `approval/decided`），或未配对的 `ask_user_question` 调用 | 会话不在内存中 | `interrupted`（进程已经不在，审批不会再生效） |
| 时间推移 | `done` 且 `now - doneAt > recentDoneHours` | `idle` |
| 时间推移 | 需介入状态持续超过 7 天，期间没有新事件 | `idle`，避免永久堆积 |
| 归档、删除、被过滤 | — | 移出索引 |

没有「标为已看」：需介入状态由下一次 `turn/start` 自然解除，或用户在 DSH 里归档会话。

#### 2.7.3 防误报边界

1. `llm/retry` 只要没有终止就不算报错；用户中止不算报错。
2. 只有 `isInterestingShellCommand` 为真的命令才能产生 `failing`。纯探测命令（`isPureInspectionCommand`）失败一律忽略；`parseShellOutputStatus` 返回 `masked`（`|| true`、`set +e`、`; exit 0` 等掩盖）时既不算通过也不算失败。例外（0.2.2）：命令以单独一句 `echo …$?…` 结尾（如 `npm test; echo "[exit: $?]"`、`; echo exit=$?`、`; echo "EXIT: $?"`），前面的部分本身不掩盖退出码，且输出最后一行（宿主标记之前）正是这句回显打出的数字时，这个数字就是前一条命令的退出码，按它判通过或失败。单引号里的 `$?`、回显里还有别的展开、回显不是最后一句、`&&` 链里的回显都不算。0.2.4 起按宿主的输出格式找回显（DSH 0.2.2-rc.5 `dsh-tool-bash` `render.ts`、`dsh-spill-policy`）：宿主先写 stdout，stderr 不为空时再写一行 `[stderr]` 和 stderr；某个流超长时只留它的末尾，并在后面加 `[output truncated; full output: …]`；退出码不为 0 时才在最后加 `[exit code: N]`；整条结果过长时只留头尾，中间换成 `[...]`，末尾加 `(Omitted N bytes. Full formatted result stored at: …)`。回显写在 stdout，所以只看 stdout 段的最后一行：先去掉末尾的 `(Omitted …)` 注记，再去掉宿主的 `[exit code: N]`（宿主不写 `[exit code: 0]`，回显模板能匹配的最后一行 `[exit code: 0]` 就是回显本身），在 `[stderr]` 行处截断（出现两行 `[stderr]` 时不读），去掉 stdout 自己的截断注记，剩下的最后一行必须正是回显。路径是否已脱敏（`[temp path]`、`[host temp file]`）都认。结果被截过中间、又找不到 `[stderr]` 行时，分隔行可能被截掉，末尾可能是 stderr，这时只认非 0；stderr 段里有 `npm error` / `npm ERR!` 时回显的 0 也不算通过。命令日志里碰巧印出的 `EXIT: 0` 不是 stdout 段的最后一行，照旧判 `masked`。
   - 若最后一条顶层语句 `echo` 只展开 Bash 的 `${PIPESTATUS[N]}`（下标从 0 开始）或 Zsh 的 `$pipestatus[N]` / `${pipestatus[N]}`（下标从 1 开始），且它紧跟一条独立管道、所指命令段本身不掩盖退出码、输出末行（宿主标记之前）与回显模板匹配，则只用该段命令生成证据和 runner 签名，其他语句的退出码仍不可见（全局主控 2026-12-05 判定，依据用户「积极档保持压力、判定要更准」的方向）。
   - **验证分两级**（0.2.2，用户 D1「按推荐」）：`shellCheckTier` 返回 A 或 B。**A 级**是确定的测试、构建、lint、类型检查：`DIRECT_INTERESTING_EXES`（`vitest`、`pytest`、`tsc`、`eslint` …）、包管理器的验证子命令（`npm test`、`pnpm run lint` …）、`cargo` / `go` / `dotnet` / `mvn` / `gradle` / `make` 等的验证子命令、`python -m pytest` 之类，以及路径里带 `test` / `tests` / `spec` 的直接执行（`python tests/x.py`、`node test/a.test.mjs`、`python test_x.py`）。**B 级**是只凭文件名猜的直接脚本执行：`node` / `python` / `bash` 跑的脚本或 `./x.sh`，路径只命中 `check`、`verify`、`validate`、`build`、`ci`、`lint`、`smoke`、`e2e`（例：`python check_backup.py`、`node scripts/verify.mjs`）。
   - B 级**通过**算验证（`gap` 算补跑、`stale` 算重跑、同一 runner 的 `passed` 照样覆盖失败）；B 级**失败**只留一条非受关注证据（`interesting: false`、`tier: 'B'`），不产生 `failing`，不进 `loop`、`regress`，也不算 `stale` / `gap` 的回应。模型临时写的检查脚本故意失败（「确认旧目录已经不在」）是常见的试探。一条命令里只要有一段是 A 级，整条按 A 级。
   - 0.2.2 起这些 PowerShell / cmd 命令也按纯探测处理，失败一律忽略：探测与导航 `Test-Path`、`Get-ChildItem` / `gci`、`Get-Item` / `gi`、`Get-Content` / `gc`、`Resolve-Path`、`Get-Location`、`Select-String` / `sls`、`Write-Host`、`Write-Output`、`Set-Location` / `sl`、`Push-Location`、`Pop-Location`、`chdir`、`setx`，管道里的 `Select-Object`、`Where-Object`、`ForEach-Object`、`Sort-Object`、`Measure-Object`、`Format-Table`、`Format-List`、`Out-Null`、`Out-String`；文件操作（跟 `mv` / `cp` / `rm` 一致）`Move-Item`、`Rename-Item`、`Remove-Item`、`Copy-Item`、`New-Item`、`ren`、`rename`、`move`、`copy`、`del`、`erase`、`rd`、`md`、`xcopy`、`robocopy`。原有的 `dir`、`where`、`type`、`findstr` 不变。
   - **写文件和赋值不是验证**（0.2.2，截图 8）：`cat > f` / `cat >> f`（含 here-document）、`tee`、`Set-Content` / `Add-Content` / `Out-File` 按文件操作处理，失败不留证据；`VAR=$(…)`、``VAR=`…` ``、`VAR=…` 这样的纯赋值语句同样不算验证、失败不留证据（`$( … )` 里的嵌套括号和引号整体算一个词）；`node -` / `python3 -` 从标准输入读的一次性脚本与 `node -e` / `python -c` 同类。here-document 正文（`<<EOF`、`<<'EOF'`、`<<"EOF"`、`<<-EOF`、`<<\EOF`）和 PowerShell here-string（`@'…'@`、`@"…"@`）是文件内容，判断前整段去掉，正文里出现的 `npm test` 之类不算命令。
   - **同一条命令刚写出来又执行的脚本按 B 级**：`cat > x.mjs <<'EOF' … EOF` 之后（`&&`、`;`、换行均可）`node x.mjs` / `python x.py` / `bash ./x.sh` / `npx tsx x.ts` 执行的正是刚写的文件（按文件名比对），不论文件名像不像测试，都按 B 级：通过算验证，失败不算。用真正的测试运行器跑它（`node --test x.mjs`、`python -m pytest x.py`）仍按原规则。
   - **侧栏「验证记录」只列验证**（0.2.2）：`getSessionDetail` 的 `evidence` 和会话行第二行的证据只取 `interesting !== false` 的条目；B 级失败和其他非验证失败仍存着（「新建会话修复」和查看输出照常可用），但不作为 ✕ 行显示。
3. 同一轮内，后来同一 `runnerSignature`（按第 8 条取）的 `passed` 覆盖先前的 `failed`。
4. runtime-context 快照不算用户输入，也不触发任何状态变化。
5. 断线重连或页面重载时，首次看到的事件如果早于 15 秒前，只更新状态，不触发 Dock 驻留或冰蓝闪动。
6. Dock 统计不含 Dock 所在的当前会话（它就在用户眼前）；侧栏 `当前项目` 照常列出。
7. 同一会话 id 出现在多个工作区里时只算一次，以 registry 中最近一次活动所在的工作区为准。
8. **runner 取真正的命令**（0.2.2）：0.2.1 及以前 runner 签名只看整条命令的第一个词，`cd "C:/p" && npm test` 的 runner 是 `cd`，于是所有 `cd X && …` 都算同一个 runner（失败被别的命令「覆盖」、不同命令凑成「反复重试 `cd`」）。现在 `primaryCommandOf` 先按 `&&`、`;`、`||`、`|`、换行切段，丢掉准备段：`cd`、`chdir`、`pushd`、`popd`、`Set-Location` / `sl`、`Push-Location`、`Pop-Location`，环境变量赋值（`FOO=1`、`env FOO=1`、`export FOO=1`、cmd 的 `set FOO=1`、PowerShell 的 `$env:FOO="1"` / `$env:FOO = "1"`、`setx`），`source` / `.`，以及 `echo`、`printf`、`Write-Host`、`Write-Output`、`true`、`:`；剩下的段里取第一个验证段（A 或 B 级），一个都没有就取第一个剩下的段。`bash -c "…"`、`cmd /c "…"`、`pwsh -Command "…"` 跟进外壳里面再取。切段前先去掉 here-document 正文；`$( … )` 和反引号里的内容不切开；子 shell `( … )` 和 `{ …; }` 打开后里面的命令各自成段，组后面的重定向（`( … ) 2>&1`）不算一段。准备段还包括 `VAR=$(…)` 赋值；写文件的段（`cat > x.mjs <<'EOF'`、`tee x`）也跳过，取它后面执行的命令。签名 `runnerSigOf(command)` 再去掉包装：`sudo`、`time`、`timeout N`、`nice`、`nohup`、`env`、`cross-env`、`npx` / `pnpx` / `bunx`、`pnpm exec` / `npm exec` / `pnpm dlx`、`uv run` 等，`sudo npm test` 是 `npm test`，`npx vitest` 是 `vitest`（0.2.1 的键是 `npx vitest`、`sudo`、`time`、`timeout`、`pnpm exec`：重启读回时与 `cd` 键一样直接标已失效，§2.11.2），即 `runnerSignature(normalizeCommandLoose(unwrap(primaryCommandOf(command))))`，状态机（本轮检查）、提醒引擎（`loop` / `regress` / `stale` 的键和文案里的 runner）、跨会话 `regress` 比对三处统一用它。
   - 引号：双引号里 `\"` 一般是转义的引号；但当 `\"` 后面紧跟空白、行尾或 `&` `|` `;` `)`，且引号里已有的内容像 Windows 路径（以盘符 `C:` 开头，或已经有 `\` 分隔符）时，`\` 按普通字符、`"` 按闭引号处理。这样 `cd "C:\proj\" && npm test` 不会把后半句吞进引号（0.2.1 会漏掉这条测试失败），`"a \"b\" c"` 照旧。

### 2.8 证据提取（全部 0 Token）与文件改动

| 来源 | 提取内容 | 上限 |
|---|---|---|
| shell `tool/call` + `tool/result` | `Evidence { id, callId, toolName, command（脱敏，≤200）, status: passed/failed, exitCode, summary（≤360）, counts?, at, source: live/log }`。`counts` 从输出里识别 `N/M passed`、`Tests: N passed`、`N passing` 等常见格式，识别不到就不填。退出码取输出末尾的 `[exit code: N]`：0.2.2-rc.5 实测非零退出时 `tool/result.isError` 仍为 `false`，前面可能有一段 `[stderr]`。被中止的调用是 `isError: true`、文本 `Error: tool call aborted`，不产生证据 | 每会话 5 条，滑动窗口 |
| 完整输出 | 实时轨中长度超过 360 字的输出原文放进内存环形缓冲：20 条，每条 ≤ 64 KiB，脱敏后存。冷会话不落盘，按需从日志读（FR-14）。宿主 0.2.2-rc.5 的单条 bash 结果上限约 49 KB，64 KiB 是防御性上限（截断由单元测试覆盖） | — |
| `todo/write` 会话事件的 `todos`（冷会话读 projcache `rows.todos`） | `{ done, total, current（in_progress 项，≤40） }` | 每会话 1 份 |
| `workspace/changes` + `workspaceChanges.summary` | `{ total, added, deleted, top: ≤5 个 files[].path }`，字段名与宿主一致，路径已是相对路径（P5）。Headless 会话和冷会话隐藏 | 每会话保留最后一轮 |
| `strata/fold-landed` | `{ foldId, tier, topic（≤60，脱敏）, at }`，**不存 `summary` 原文** | 每会话 3 条 |
| `turnOutline` 最后一轮的 `response`（活跃会话用 `stateOf`，冷会话用 projcache `rows.turnOutline`），没有时用 `assistant/message` 最终回复的第一句 | 进展一句（≤120，脱敏，home 路径显示为 `~`）（P17） | 每会话 1 句 |
| `write` / `edit` 的 `tool/call` + `tools/post-execute`；`workspace/changes` | 逐会话文件改动 `FileTouch { path（项目相对）, at, via: tool/turn-diff/bash-guess, turn }`，见 §2.8.1 | 每会话 200 条，按时间滑动 |

#### 2.8.1 逐会话文件改动（新方向）

提醒里的「改后没重测」「没跑测试」「多个会话改同一文件」「该勾清单了」都依赖「谁在什么时候改了哪个文件」。三种来源，可靠程度不同（P25）：

| 来源 | 精度 | 时机 | 说明 |
|---|---|---|---|
| `write` / `edit` 工具 | 精确路径 + 时间 | 轮中，调用当时 | `tool/call.arguments.file_path`（模型怎么写就是什么）配合 `tools/post-execute` 结果里的规范化绝对 `path`，转成项目相对路径后才存。冷日志解析 `tool/call.arguments` |
| `workspace/changes`（按轮 git diff） | 精确路径，含 bash 改动 | 轮末 | 只限 web / desktop 的活跃会话；Headless 没有 |
| bash 命令文本 | 尽力而为 | 轮中 | 只从 `sed -i`、`>` / `>>` 重定向、`mv`、`cp`、`tee` 等猜路径，标 `via: bash-guess`。**不用于多个会话改同一文件**，只用于「改后没重测」的辅助判断 |

- 「代码文件」与「文档文件」：提醒判断只看代码文件。文档文件 = 扩展名 `.md` `.mdx` `.txt` `.rst` `.adoc`，或位于 `docs/` 下；其余算代码文件。`.gitignore` 内的文件和 `node_modules/` 一律忽略。
- 路径一律存项目相对路径；不在项目根下的绝对路径不存。
- `apply_patch` 工具不在 `web` Profile 的工具集里，探针未覆盖；出现时按 `workspace/changes` 兜底。

### 2.9 持久化模型与 0.1.2 迁移

#### 2.9.1 存储布局

```
${DSH_HOME}/storages/dsh-slate/
  projects/<workspaceKey>.json        # 旧：0.1.2 的 v1 与本地未发版的 v2。只读，0.2.0 永不写、永不删
  outputs/<workspaceKey>/             # 旧：输出产物。只读，不删
  v3/state/projects/<projectId>.json  # 新：项目状态（清单来源、已关提示、只读的旧目标），加锁原子写
  v3/state/projects/<projectId>.lock
  v3/state/known-projects.json        # 新：项目名与 aliases，加锁原子写
  v3/state/remind/pending.json        # 新方向：持久待发队列（按会话分组、按原因去重），加锁原子写，≤ 256 KiB
  v3/state/remind/log/<projectId>.jsonl  # 新方向：提醒记录（只追加；超 200 条或 7 天时整文件重写裁剪），加锁
  v3/state/remind/lineage.json        # 新方向：Slate 派发 / 接手产生的父子关系 { child, parent, kind, at }，≤ 500 条，供后续会话树
  v3/cache/sessions.json              # 新：派生缓存（可重建），无锁原子写，≤2 MiB，cacheVersion 不匹配就丢弃
```

#### 2.9.2 项目状态（`schemaVersion: 3`）

```jsonc
{
  "schemaVersion": 3,
  "projectId": "p0123456789abcdef",
  "name": "dsh-slate",
  "kind": "git",                       // git | root | cwd
  "aliases": ["p…", "p…"],
  "goal": {                            // null 表示未设定。2026-11-29 起只读保留（§2.9.6）
    "text": "≤120 字",
    "criteria": ["≤10 条，每条 ≤120 字"],
    "source": "user",                  // user | legacy
    "updatedAt": "ISO"
  },
  "checklist": {                       // 新方向（§2.12）。null 或缺失表示按默认顺序查找
    "file": "docs/plan.md",            // 项目相对路径，只允许项目根目录与 docs/ 下的 .md 文件
    "section": "进度清单",              // 可选：只看这一节（标题文字，不含 #）
    "updatedAt": "ISO"
  },
  "hintsOff": ["nofile"],              // 新方向：用户点过「不再提示」的清单提示种类 nofile / nobox / nosection
  "hintsShown": ["nobox"],             // 新方向：已提示过的种类（每个项目每种只提示一次）
  "migratedFrom": [{ "legacyKey": "…24hex", "schemaVersion": 1, "at": "ISO" }],
  "revision": 3,
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

目标只能由用户设定，没有任何自动来源可以覆盖它。Mem0 的项目背景在界面上单独显示（§4.2.3），不写入 `goal`。新字段都是可选的，读到没有这些字段的 M1 文件照常工作，`schemaVersion` 仍为 3。

#### 2.9.3 迁移流程（首次为某个 `projectId` 建状态时执行一次）

1. 收集映射到该 `projectId` 的全部工作区路径：registry 中的工作区，以及索引里会话的 cwd。分别求 `workspaceKey(canonicalizeWorkspacePath(p))`，在 `projects/` 下找旧文件。
2. 用 `legacy.normalizeProject(raw, { upgradeSchema: false })` 读取。v1（0.1.2）和 v2（本地未发版）都能读；解析失败就跳过，记一条 debug 日志。
3. 选目标：优先 `manualOverrides.goal === true` 的文件，按 `updatedAt` 取最新；其次取非空 `goal` 中最新的一条。`acceptanceCriteria` 跟随同一个文件。`source` 记为 `legacy`。
4. 写 v3 状态，记录 `migratedFrom`。旧文件不改、不删、不移动。
5. 旧的 Task / Check / Issue **不进入**新模型，见 §2.9.4。

#### 2.9.4 旧记录：保留在磁盘上，0.2.0 不显示

**已确认（用户 2026-11-30）**：设置页不再有「旧版记录」卡片，0.2.0 不列出、也不导出 0.1.x 的旧记录。

1. 旧文件（`~/.dsh/storages/dsh-slate/projects/` 下的 v1/v2 JSON）只读保留：不改、不删、不移动。
2. §2.9.3 的迁移照常执行（AC-10 的迁移部分不变）。迁移所需的读取代码（`legacy.js` 的 `readLegacyRecord`、`normalizeProject`、`collectLegacyRecords` 等，以及 `store.readLegacyRaw`）保留。
3. 只为卡片服务的代码一并删除：`listLegacy` / `exportLegacy` 两个 RPC（调用时返回 `slate/unknown-endpoint`）、`src/export.js`、设置页卡片、对应的 i18n 键和样式、`store.listLegacyKeys`。
4. README（根目录和 `plugin/`，中英文）、RELEASE.md 和插件页各写一句：0.1.x 的旧记录保存在 `~/.dsh/storages/dsh-slate/projects/`（JSON 文件），0.2.0 不再显示。

#### 2.9.5 旧工具残留

老会话的历史里留有 `project_progress_*` 调用，这些只是历史，不做处理。恢复这些会话后，模型若再调用这两个工具，宿主会返回「未知工具」，Slate 不另做兼容。

#### 2.9.6 「锁定目标」退场：旧目标只读保留（新方向）

项目板的「锁定目标」被进度清单取代（D11）。处理方式与 §2.9.4 的 legacy 一致：**保留在文件里、永不删除，界面不显示**（**已确认（用户 2026-11-30）**：不再导出）。

1. 0.1.2 → v3 的迁移流程（§2.9.3）照常执行，AC-10 不变：旧目标与验收标准仍写进 v3 的 `goal`，`source: legacy`。
2. M3 起用户在 0.2.0 里手填的 `goal`（`source: user`）原样保留在 v3 文件里。
3. 界面不再显示、不再编辑目标。RPC `setGoal` / `clearGoal` 删除，调用时返回 `slate/unknown-endpoint`。
4. **已确认（用户 2026-11-30）**：设置页不再有「旧版记录」卡片，旧目标不列出、不导出（§2.9.4）；v3 文件里的 `goal` 原样保留。
5. 目标不参与清单、提醒或回来摘要的任何判断。

### 2.10 宿主接口探针清单（M0 已完成，原样样本见 `.scratch/v0.2.0-refactor/probes.md`）

| 编号 | 接口 | 状态 | 不可用时的降级 |
|---|---|---|---|
| P1 | `sessions.on('session/event', (session, event), { global: true })` | 已核实（HANDOFF §3） | — |
| P2 | `approval/asked` 及其决议事件的名称与载荷（含 `callId`） | M0 实测可用：`approval/asked { id, toolName, callId?, reason? }`、`approval/decided { id, outcome }` 是会话事件，也落日志；在线时 pending 列表另有 `approval/request` | 用「需审批工具的 `tool/call` 之后迟迟没有 `tool/result`，且没有 `turn/end`」判定 |
| P3 | `turn/end` 结束原因字段（完成、中止、错误） | M0 实测可用：`reason.kind ∈ completed / aborted / blocked / error / max-tokens / interrupted / forked`；`aborted.reason.kind ∈ user / parent / hook / disposed` | 没有原因字段时，按「本轮出现过 `agent/error` / `isError`」判定 `error` |
| P4 | `agent/status` / `agent/error` 是会话事件还是 `ctx.on` 全局事件 | M0 实测：`ctx.on` 全局事件，不是会话事件；不订阅，只用 P3 | 只用 P3 |
| P5 | `workspace/changes` 事件名与载荷 | M0 实测可用（限 web / desktop 活跃会话）：载荷 `{ turn }`，明细下一 tick 从 `workspaceChanges.summary` 取 | 隐藏文件改动 |
| P6 | `todo_write` 的 `tool/call` 参数结构 | M0 实测可用：改用 `todo/write { todos }` 会话事件；冷会话读 projcache `rows.todos` | 隐藏 todo |
| P7 | `session_projcache/sessions/<id>.json` 字段 | M0 实测可用：结构见 §2.5.2；没有更新时间，强杀进程的记录可能停在 `seq: -1` | 每个周期都按日志指纹判断 |
| P8 | DSH 自带 Node 是否有 `zlib.zstdDecompressSync` | M0 实测可用：Node `v24.21.0` 有；同步与流式解码都只解首帧，按帧结构逐帧解码 | `coldHistory = false` |
| P9 | `typertGateway` 的 `session/list` 字段（`blank`、`origin`、`displayTitle`、`projections`、`updatedAt`） | M0 实测可用：有 `cwd`、`running`、`agentAvailable`、`projections.values.title`，`updatedAt` 为毫秒数字；**没有 `displayTitle`** | 用 registry 与 projcache |
| P10 | `workspaceRegistry.list()`、`archivedSessionIds`、`state.defaultWorkspaceId` | 已核实（Slate 与 Mem0） | — |
| P11 | `workingDirectory.get(session)` | 已核实（Mem0） | 用 `header.cwd` |
| P12 | `strataBudget` v1：`pressure` / `allowance` / `countTokens`，同步、无 I/O、不抛错 | 已核实（`DSH-Strata/lib/budget.js`） | 隐藏水位 |
| P13 | `strata/fold-landed` 载荷 | 已核实（`DSH-Strata/lib/l2.js:417`） | 无阶段记录 |
| P14 | `conversation.composer.dock` 的 `props.sessionId` 与 `order` | 已核实（Strata `order: -0.5`，Mem0 `order: -1`） | — |
| P15 | `configForms.get(id)` 的 `getSnapshot` / `subscribe` / `mutate(ops, revision)` | 已核实（Strata `client.js:832`） | 设置页只读 |
| P16 | `loader/volatile-update` 热更新配置 | 事件可用，取值待 M4 实机验证（M0：`configEditor.edit()` 后收到事件，`paths = [[]]`；函数式插件的 `config` 对象未见新值） | 保存后提示「重启 DSH 后生效」 |
| P17 | `turnOutline` 投影的读取方式 | M0 实测可用（限 web / desktop）：活跃会话 `sessionProjections.stateOf(session, 'turnOutline')` → `{ turns: [{ turn, seq, prompt, response }], draft }`；web 会话的 projcache 有该行；不进 `session/list` | 用 `assistant/message`（实时）或冷日志尾部 |
| P18 | 交互式提问工具或方案审阅（`dsh-plan-mode`）的挂起信号 | M0 实测可用，**实现 `question`**：`typertGateway.getPendingRemoteEvents()` 里的 `user-questions/request`，加上 `ask_user_question` 的 `tool/call` | 不实现 `question` 状态 |
| P19 | `sidebarRight.openTabIn` / `tabsIn` / `mounted` | 已核实（`client.js:2940`） | — |
| P20 | `ctx.connection.fetch.register` 鉴权（未认证返回 401） | 已核实（HANDOFF §5） | — |

**新方向探针（2026-11-29，DSH `0.2.2-rc.5`，隔离环境，结论原样样本见 `.scratch/v0.2.0-direction/probes.md`）**

| 编号 | 接口 | 状态 | 不可用时的降级 |
|---|---|---|---|
| P21 | 向正在处理事件的会话追加提示 | 实测可用，三个时机：`agent/pre-step` waterfall 追加到 `messages`（同一次请求就带上）；`tools/post-execute` 返回 `additionalContexts`（下一步送达）；`agent/turn-stopping` + `agent.inject`（让本轮至少多跑一步）。消息形态 `{ id, role: 'user', content: [{ type: 'text', text }], source: { kind: 'dsh-slate', form: 'notice', summary } }`，纯 JS 构造即可；`form: 'notice'` 必须带一行 `summary`，对话里显示为折叠行 | 提醒整体不可用：强度锁定为「关闭」，设置页显示一行灰字 |
| P22 | 发给别的会话 | 实测：`ctx.agents.get(id)` 只认**本宿主进程**持有的会话（运行中或空闲都行）。`inject(msg)` 排到下一步、**不唤醒**；`steer(msg)` / `followup(msg)` 会唤醒并开一轮（模型约多花 4 次请求）；`send(msg, 'next-turn', false)` 会让提示单独跑一轮并出现在输入框排队列表，**禁用** | 只标在项目板 |
| P23 | 排队提示的持久性 | 实测：宿主关停时 inbox 里的 inject **丢失**。按代码（未实测）`agent/created` 在会话恢复、放行排队工作之前触发，可在此重新 inject | Slate 自己持久待发队列；恢复补发未实测通过前，冷会话的提醒只标在项目板 |
| P24 | 带简报新开会话 | 可用（现有派发路径）：`session/create { request: { workspaceId } \| { cwd } }` → `session/prompt { mode: 'queue' }`；标题另调 `session/rename { sessionId, title }`（**未实测**）。`session/fork` 会复制全部历史，交接不用 | rename 失败时不设标题，照常派发 |
| P25 | 逐会话文件改动 | `write` / `edit`：精确路径 + 时间（`tool/call.arguments.file_path`；`tools/post-execute` 结果有规范化绝对 `path`）。bash：只有命令文本，尽力而为。`workspace/changes` 按轮 git diff 能抓到 bash 改动，但只在轮末、只限 web / desktop 活跃会话 | 多个会话改同一文件只用文件工具的改动 |
| P26 | 识别「本步其他插件已提醒」 | 实测：`prepend` 注册的 `agent/pre-step` 在 `await next()` 的结果里能看到 Strata 追加的 `source.kind === 'strata' && form === 'notice'` | 兜底：扫描本步的 `user/message` 事件 |
| P27 | Strata 每会话折叠线 | 部分可用：`strataBudget` v1 只给 `stage`（`tight` ≥ `l1StopRatio` 0.65，`critical` ≥ `forcePct` 0.75）；自动折叠线（默认 0.5 / 0.6，小窗口还会压低）只能从内部接口读到，**Slate 不用内部接口**（§3.2.1） | 没有 `strataBudget` v2 时该写交接了整项隐藏、不可开启 |
| P28 | 提醒的 Token 与缓存开销 | 实测：470 字符的提醒约 **126 个 provider token**；前缀**逐字节不变**，提醒本身在之后的请求里也进入缓存（网关重放：命中 9600 / 未命中 157）。真正的开销是模型的反应（多 4–5 次请求，大部分命中缓存） | — |
| P29 | 就地审批 / 回答 | Client 侧可用：`ctx.uiSession.sessionStatus.getSnapshot().get(sid)?.pendingInteraction`；`kind: 'approval'` 含 `toolName, reason, callId`，`.answer('allowed-once' \| 'rejected')`；`kind: 'question' \| 'plan-review'` 含 `questions`，`.answer({ answers: [{ id, selected, custom? }] })` 或 `.dismiss()`。实测：浏览器停在首页也能看到并作答，97 ms 后出现 `approval/decided`。**不是有文档的契约**，按宿主版本固定并测试。Host 侧 `approval/request` 应答者会绕过用户，**禁用** | 退回「打开会话」跳转处理 |
| P30 | 父子会话 | 部分可用：只有 subagent 有 `parentSessionId`；普通 fork 无关联；Slate 派发的由 Slate 自己记录 | 0.2.0 只记录，不做界面（§1.8） |

### 2.11 提醒引擎（新方向）

**总原则：能在当轮插入提示做完的就做完，没办法了才升级（用户 2026-12-05）。** 原话：「你能用插入提示的方式在那一轮做完就做完，这种是没办法了才升级给我」。会话出了 Slate 能用一句提醒让模型自己处理的问题，先在当轮提醒（收尾前拦截优先），模型处理了就不打扰用户；提醒到上限仍不处理，或者 Slate 根本没法提醒（提醒关闭、该种类关闭、会话不能投递、没经过收尾前拦截），才转给用户。`error` / `approval` / `question` / `interrupted` 需要用户本人，不在此列，照常直接进需介入。

#### 2.11.1 八种提醒

种类名（用户 2026-12-03 改直白，设置页、提醒记录、notice 开头三处同名；内部 kind 键不变。0.2.1 再改一次，用户 2026-12-04：名字直接说问题，不描述动作先后，几个名字字面拉开——测过又改 → 改后没重测、改了没测 → 没跑测试、原地打转 → 反复重试、改了同一文件 → 多个会话改同一文件，英文照新意思改）：没跑测试 / No tests run（`gap`）、改后没重测 / Not retested after changes（`stale`）、反复重试 / Retrying over and over（`loop`）、多个会话改同一文件 / Same file, several sessions（`conflict`）、测试又失败 / Tests failing again（`regress`）、该写交接了 / Time to write a hand-off（`relay`）、该勾清单了 / Time to tick the checklist（`recon`）。0.2.2 加第八种：测试未通过 / Tests not passing（`failing`，用户 2026-12-05，E4），与「测试又失败」字面分开。

判定只用 Slate 已采集的事实：证据（§2.8）、逐会话文件改动（§2.8.1）、状态机、Strata 水位与折叠线。**不读模型的文字去猜意图。**

| 种类 | 键 | 触发条件 | 判定时机 | 回应（原因解除）条件 | 最低档 |
|---|---|---|---|---|---|
| 测试未通过 `failing`（0.2.2） | runner 签名（按 §2.7.3 第 8 条取） | 本轮某个 runner 的最后一次 A 级结果是 `failed`（与状态机判 `failing` 同一口径，§2.7.2），本轮要正常结束 | 收尾前拦截 `agent/turn-stopping`；兜底 `turn/end`（没拦到时不提醒，状态照常直接进需介入，E3） | 同一 runner 通过 → 「已修复，通过 ✓」。被拦后模型**没重跑就收尾**（甲，E1）：没到上限时记 `responseCode: model-replied`「模型已回复，没重跑」，不升级、原因保持开着、照常计次，下一轮仍失败时再拦；到上限的那一次被拦后仍收尾，当轮升级。被拦后又跑、又失败，不算回应，收尾时再判 | 克制（只走收尾前拦截） |
| 改后没重测 `stale` | runner 签名 | 本会话某个 runner 最后一次 `passed` 之后，本会话又改了代码文件，而本轮结束时没有同一 runner 的新结果 | 收尾前拦截 `agent/turn-stopping`；兜底 `turn/end`（`completed` / `max-tokens`） | 同一 runner 有了新结果（通过或失败都算已回应；失败时转由状态机标 `failing`；B 级失败不算新结果，§2.7.3 第 2 条）→ 记录「已重跑，通过 ✓」或「已重跑，未通过」 | 克制 |
| 没跑测试 `gap` | 本轮 | 本轮改了代码文件，最后一次代码改动之后没有任何受关注的验证命令结果（`isInterestingShellCommand` 为真且不是纯探测；B 级只算通过，§2.7.3 第 2 条），本轮要正常结束 | 收尾前拦截 `agent/turn-stopping`；兜底 `turn/end` | 之后出现任何受关注验证的结果 → 「已补跑，通过 ✓」 | 克制 |
| 反复重试 `loop` | runner 签名（按 §2.7.3 第 8 条从组合命令里取，0.2.2） | 只算 A 级失败（B 级失败不计次，§2.7.3 第 2 条）。①同一 runner 在本轮内失败达 N 次（N = 3，积极档 2），且这 N 次的命令文本**不全相同**（参数换过）；或 ②同一 runner 连续 N 轮都以失败收尾。**完全相同的命令连续重复不算**：宿主自带的 `repeat-tool-reminder`（阈值 3 / 5 / 8，默认开启）已覆盖 | 第 N 次失败的 `tool/result` 之后；② 在 `turn/end` | 同一 runner 通过 → 「已修复，通过 ✓」；或提醒后 3 步内没再调用该 runner → 「已停手」。**与 failing 去重（0.2.2，E5）**：本轮已对同一 runner 送出 loop 提醒的，收尾时不再另建 failing，而以这个 loop 原因为判定点（loop 作判定点时，收尾拦截可再投一次，同一 causeId 计次，用户 2026-12-05 确认按设计）；② 段在 failing 种类开着且同一 runner 已有 failing 原因时不再触发 | 克制 |
| 多个会话改同一文件 `conflict` | 文件相对路径 | 本会话用 `write` / `edit` 改了文件 F；同一工作树根、同一相对路径的 F 在过去 30 分钟内被同项目另一个未归档会话改过（对方的来源可以是文件工具或按轮 diff；bash 猜测的不算） | 本会话改动 F 的 `tools/post-execute` 之后 | 提醒后 2 步内本会话没再改 F → 「已停手」；或对方会话已结束本轮且 30 分钟内没再改 F → 「已失效」 | 克制 |
| 测试又失败 `regress` | runner 签名（按 §2.7.3 第 8 条取，0.2.2） | 本会话 runner R 失败（只算 A 级失败）；同项目另一会话在过去 24 小时内 R 通过过；本会话在那次通过之后改过代码文件 | 失败的 `tool/result` 之后 | 本会话 R 通过 → 「已修复，通过 ✓」。**与 failing 去重（0.2.2，E5）**：本轮已对 R 送出 regress 提醒的，收尾时不再另建 failing，而以这个 regress 原因为判定点（计次、升级都算在它上面） | 克制（用户 2026-12-03 下放） |
| 该写交接了 `relay` | 本会话 | 上下文比例到达交接线 `max(0, autoFoldPct − 0.05)`（`autoFoldPct` 取自 `strataBudget` v2 `lines()`，Strata 主控 2026-12-03 定，§3.2.1） | 标准档：每步 `agent/pre-step` 读一次 `pressure`（同步、无 I/O）；克制档不提供 | 提醒后本会话改了项目根或 `docs/` 下的 `.md` 文件（交接已写下）→ 「已写交接 ✓」；或折叠落地后比例回到线下 → 「已失效」 | 标准（**没有 `strataBudget` v2 时整项隐藏、不可开启**） |
| 该勾清单了 `recon` | 本轮 | 项目有可识别的清单（§2.12）；本轮有 `passed` 的验证且改过代码文件；本轮没改清单文件 | 收尾前拦截 `agent/turn-stopping`；兜底 `turn/end` | 之后本会话改了清单文件 → 「已勾选 ✓」；下一轮结束仍没改 → 「模型未回应」 | 标准（用户 2026-12-03 下放） |

- `gap` 列哪些文件（用户 2026-12-05）：触发条件不变。本轮有过验证（最后一次验证时间 ≥ 本轮开始）时，`{files}` 只列本轮、经工具、在最后一次验证**之后**改的代码文件，参数带 `afterCheck: true`（随提醒记录持久化，重启后照样用），文案用 §2.11.7 的「验证之后」变体；本轮完全没验证（含验证只在上一轮）时列本轮所有改过的代码文件，文案不变。

- 只对**能投递的会话**提醒：本进程、非 Headless、未归档、未被 §2.5.3 过滤的会话。其他会话的同类问题只在项目板显示（会话行的状态与验证记录照常）。
- 会话本身处于需介入状态（`approval` / `question` / `error`）时暂停给它发提醒，状态解除后再判定。
- Slate 派发的会话（`requestId` 前缀 `slate-`）与普通会话一视同仁。
- **failing 与 gap**：本轮有 runner 以失败结束且 failing 种类开着时，本轮不再判 gap（失败本身就是一次验证），拦截和兜底都一样。
- **failing 与用户消息**：没升级的 failing 原因不因用户发消息而关闭（第 7 条的例外，实现决定，待主控确认）；它只由同一 runner 通过、「知道了」、归档、升级后用户回应来解除，所以下一轮仍失败时照常计次。

#### 2.11.2 护栏

1. **短**：每条提醒 ≤ 120 token。有 Strata 时用 `strataBudget.countTokens`，否则按 `ceil(字符数 / 3)` 保守估算；超长时先截断文件列表与命令，再截断事实句，从不截掉开头的声明。
2. **自报身份**：正文第一行固定为 `【Slate 自动提醒，不是用户发的】` / `[Slate auto-reminder, not from the user]`；`source.summary` 为 `Slate · <种类名>`，对话里显示为折叠行。
3. **只说事实，加一句建议**：说清观察到的事实（哪条命令、什么时候、哪个文件、哪个会话），再给一句可选的建议。不下命令，不要求删除、回滚或推送，不提 Slate 的内部术语。**不写偏好**：不出现「用户希望 / 总是 / 以后都」一类可能被记忆插件抽成用户偏好的句式（§3.6.1 M1）。
4. **同一原因只提醒一次**：原因 = `(会话, 种类, 键)`。同一原因在下一个判定时机仍成立（未回应）才再提醒；两次之间至少隔一个判定时机且至少 2 步。
5. **有上限**：同一原因最多提醒 `maxReminders` 次（克制 / 标准 2 次，积极 3 次，自定义 1–3 次）。
6. **升级**：到上限后的下一个判定时机原因仍成立，就给会话设 `escalated` 标记（§2.7.1），提醒记录写「提醒 N 次没回应 → 转给你了」（0.2.1 起标签为「↑ 要你看」），Dock 驻留一次完整句（§4.8）。升级之后不再给这个原因发提醒。到上限的那一次是收尾前拦截送出的、模型仍然收尾时，本轮 `turn/end` 就是「到上限后的下一个判定时机」：当轮转给用户，不再等下一轮（用户 2026-12-04，「当轮转给我」）。`failing` 同样如此（0.2.2）：没到上限时被拦后收尾记 `model-replied`、不升级；到上限的那一次被拦后同一 runner 仍是失败，当轮 `turn/end` 升级。
7. **用户回应与升级解除**：原因解除，或会话被归档，升级随之解除。用户给该会话发了新消息（`user/message` 且 `source.kind === 'user'`，用户 2026-12-04），视为回应了**他看得到的**原因：
   - 「看得到」指已升级的原因，以及提醒已送达对话（记录 `delivery: delivered`）的原因。提醒还在排队、没送达的原因保持打开，随这一轮照常送达，不算回应。
   - 这些原因由用户关闭（`closeByUser`）：最新一条记录写 `response: replied`，`respondedAt` 为消息时间，结果文字「你已在会话里回应」/ "You replied in the session"；还在排队的提醒撤下（`expired`），`escalated` 清掉，项目板该行变灰（已处理）。
   - 用户关闭的原因**同一件事不再提醒**；它一度不再成立就解除关闭：同一 runner 再通过一次（failing / stale / loop / regress），或 conflict 已失效、relay 比例回到线下。之后再出现按新的一轮，从第 1 次算，记录另起一行。
   - 重启后从记录读回的升级（不在原因簿里）同样改写为 `replied`。
   - **「知道了」（0.2.1，用户 2026-12-04，方案第 4 点按推荐）**：提醒记录和「需要确认」收件箱里，状态是「在等模型」或「要你看」的问题右侧有「知道了」，走 RPC `acknowledgeReminder`（§5.2），同样经 `closeByUser`：最新一条记录写 `response: acknowledged`（`responseCode` 同名，`respondedAt` 为点击时间，结果文字「你已确认」/ "Marked as seen"）；还在排队、没送出的提醒撤下（`expired`，下一步不再送）；会话只因这一个原因带 `escalated` 时清掉，Dock「N 要你看」减一，还有别的升级原因就保留。
   - **知道了之后同一原因不再提醒**：和回复不同，`acknowledged` 的原因**不会因为「一度不再成立」而解除关闭**（不 rearm）；同一 `(会话, 种类, 键)` 以后既不提醒也不升级，原因簿满时也不清掉它。键不同的新原因照常从第 1 次提醒，记录另起一行（例如 `gap` / `recon` 的键是轮次，下一轮再犯就是新原因）。注意 `stale` / `loop` / `regress` 的键是 runner 签名、`conflict` 是文件、`relay` 是整个会话：对这几种点了知道了，这个会话里同一 runner / 文件 / 交接以后不再提醒。
   - **重启**：读回提醒记录时，每个原因最新一条是 `acknowledged` 或 `replied`（≤ 7 天）的，按「用户已关闭」放回原因簿（不当作待回应恢复）：`acknowledged` 仍不再提醒，`replied` 仍在不再成立后解除关闭。重启后从记录读回的升级（不在原因簿里）点知道了，同样改写为 `acknowledged`，并按剩下的升级原因重算是否保留 `escalated`。
8. **Slate 从不动手**：不改文件、不调工具、不回滚、不审批、不替模型勾清单。唯一的「动作」是追加提醒，以及用户点击后的派发类操作（§2.2 第 3 条）。
9. **每步最多一条插件提醒**：
   - Slate 自己每步最多一条：同时成立的多个原因按优先级 **测试未通过（0.2.2）> 没跑测试 > 改后没重测 > 测试又失败 > 反复重试 > 多个会话改同一文件 > 该写交接了 > 该勾清单了** 取第一个，其余留在待发队列，下一步再看。
   - 避让 Strata：Slate 用 prepend 的 `agent/pre-step` 监听器先 `await next()`；结果里已有其他插件的 `notice`（`source.form === 'notice'` 且 `source.kind` 不是 `dsh-slate`，P26；Strata 约定的是 `form`，§3.6.1 S2）时，本步不追加，改用 `inject()` 顺延到下一步。Strata 不用改。
   - Mem0 不在步内追加 `notice`（Mem0 主控 2026-12-03 已确认，§3.6.1 M3）；以后要加时会用 `form: 'notice'`、`kind: 'dsh-mem0'`，并先通知 Slate 主控。
10. **失效清理**：排队中的提醒在被领取前原因已解除的，Slate 在自己的 pre-step 监听器里把它从本步 `messages` 中移除（按探针，inbox 中的项由 pre-step 领取进 `messages`；实现时以单元与实机测试确认），记录为「已失效」。

#### 2.11.3 提醒强度

| 档 | 提醒种类 | 投递方式 | 反复重试阈值 | 同一原因最多 | 唤醒空闲会话 |
|---|---|---|---|---|---|
| 关闭 | 无 | 不判定、不提醒、不写提醒记录；项目板照常显示会话状态与验证记录 | — | — | 否 |
| 克制 | 测试未通过（0.2.2）、没跑测试、改后没重测、反复重试、多个会话改同一文件、测试又失败 | 收尾前拦截（failing / gap / stale）+ 排队的 `ctx.agents.get(id).inject()`：运行中的会话随下一步送到，空闲会话随下一轮送到。**从不唤醒空闲会话** | 3 次 | 2 次 | 否 |
| **标准（默认，用户 2026-12-03）** | 克制的全部 + 该勾清单了、该写交接了（需 `strataBudget` v2） | 克制的全部（收尾前拦截加上 recon）+ 运行中会话的即时提醒：由下一步的 `agent/pre-step` 直接追加（工具结果引出的提醒也在下一步这样送，不用 `additionalContexts`；**已确认（用户 2026-11-30）**）。从不唤醒 | 3 次 | 2 次 | 否 |
| 积极 | 标准的全部 | 标准的全部 + 叫醒已停下的会话（`followup`，按会话的间隔与次数、全局每小时 6 次，§2.11.4） | 2 次 | 3 次 | 是（有间隔与上限） |

- **自定义**：在当前档的基础上逐项开关 8 种提醒（0.2.2 起含测试未通过），并可改「反复重试：同一处失败几次算」（2 / 3 / 4 次）和「同一问题提醒几次后，转给你」（1 / 2 / 3 次）。投递方式跟随所选的档。与所选档的预设完全一致时自动回到该档，不显示「自定义」。
- **该写交接了**在没有 `strataBudget` v2 时：逐项开关隐藏；标准档说明写「（需要装 Strata）」。
- 用户已保存的档不动；没保存过的（`remindLevel` 未设置）从 2026-12-03 起按标准档。
- **总开关**：设置项 `remindEnabled`（默认开）。关掉等同「关闭」档，但保留用户选的档与自定义，重新打开即恢复。
- **环境变量**：`DSH_SLATE_REMINDERS=off|restrained|standard|active`覆盖设置里的档，`off` 强制关闭；被覆盖时设置页强度条下方显示一行灰字「已被环境变量 DSH_SLATE_REMINDERS 覆盖」，控件只读。供测试与紧急关闭使用。

#### 2.11.4 投递

**出问题的会话正在运行**（判定点在它自己的事件或钩子里）：按所在档投递给它自己。克制档 `inject()`；标准档起即时追加。

**收尾前拦截**（`agent/turn-stopping`，除关闭外三档，用户 2026-12-03）：模型要结束本轮时，判 failing（0.2.2）、gap、stale 和档里开着的 recon；成立就 `inject()` 一条（一步只一条，failing > gap > stale > recon），本轮多跑一步。每个原因（会话 + 种类 + 键）**每轮最多拦一次**：模型被拦后仍坚持结束，就放它结束，这个原因记「未回应」（记录保持待回应），本轮 `turn/end` 的兜底判定也跳过它，留到下一轮的判定时机再提醒或升级，绝不反复拦。例外：拦截送出的已经是到上限的那一次时，本轮 `turn/end` 不跳过它，直接升级（§2.11.2 第 6 条）。`turn/end` 上原有的判定保留，作为没拦住时（例如本轮没经过 `turn-stopping`）的兜底。措辞：拦截时写「这一轮…」，兜底、下一轮才送到的写「上一轮…」（只有 gap、recon 两种模板含这个词，用 `{turn}` 占位）。`gap` 被拦过一次、本轮仍收尾的，下一轮结束时记「模型未回应」（`none`）并结案，和 recon 一样（0.2.2，E8）。

**等会话收尾再投递**：会话还没收尾（`turn/end` 刚发出）时，投递要等它自己的 `agent/status` `idle`（§2.4.1）。排队连续跑的几轮之间不发 idle，投递会等整串跑完，这是预期行为。超时兜底 60 秒：到时会话仍在运行就改成 `inject()`（随下一步送到），并在提醒记录写 `wait: idle-timeout`（叫醒时写 `wake: idle-timeout`），不悄悄退回排队。

**出问题的会话没有在运行**（它这一轮已结束，或问题是从别的会话发现的，例如测试又失败、冲突的对方、`turn/end` 之后才成立的原因）：按「其他会话出问题时」的设置处理（§2.11.5）。

**持久待发队列**（`v3/state/remind/pending.json`）：

- 每条 `{ id, causeId, sessionId, projectId, kind, text, createdAt, attempt, state: queued/injected/delivered/expired }`，按会话分组、按 `causeId` 去重。
- `inject()` 之后仍留在队列里；在该会话的事件流里看到 `user/message` 且 `source.kind === 'dsh-slate'`、`id` 相同，才记为已送达。项目板在送达前显示「排队中」。
- 宿主关停会丢掉 inbox 里的 inject（P23）。会话在本进程恢复时（`agent/created`），对原因仍成立的条目重新 `inject()`。恢复补发路径未经实测前，冷会话只标在项目板（P23 降级）。
- 原因解除、会话归档或删除时条目作废。队列 ≤ 256 KiB，超出先丢最旧的已作废条目。

**重启后恢复**（用户 2026-12-04）：原因簿只在内存里。宿主重启后读提醒记录：每个原因最新一条仍是 `pending`（且未作废、未派发新会话、不超过 7 天）的，按记录里的 `causeId`、`attempt` 和 `params` 放回原因簿，状态为「已提醒」。之后同一 runner 重跑照样算回应；下一个 `turn/end` 若没有活的事实判它，就用记录里的 `params` 按同样的事实再提醒，到上限则升级。0.2.0 写的记录没有 `params`，不能重新措辞：0.2.2 起改写为 `response: ok`、`responseCode: lapsed`「已失效」，不再升级（用户 2026-12-05，E9；0.2.1 是直接升级）。读回的 `failing` 原因最新一条是 `pending` 或 `model-replied` 的，同样放回原因簿，会话标为 Slate 在管（`failingOwned`），重启后不重新冒进需介入。读回的原因在用户写消息之前沿用记录里的语言。最新一条是 `escalated` 的会话，重启后仍显示升级（≤ 7 天）。

**旧键作废**（0.2.2，用户 D4「按推荐」）：0.2.1 及以前 runner 取整条命令的第一个词，`loop` / `stale` / `regress` 的键可能是 `cd`、`chdir`、`pushd`、`popd`、`set`、`export`、`setx`、`source`、`set-location`、`sl`、`push-location`、`pop-location`、`$env:…` 这类准备段（`isPrefixRunnerKey`）。0.2.2 不再产生这种键，读回的原因永远等不到同 runner 的回应。所以读回记录时，**先于**上面的恢复和升级读回：每个原因最新一条是 `pending` 或 `escalated` 的、种类是这三种之一、键是准备段的，直接改写为 `response: ok`、`responseCode: lapsed`（「已失效」/ `No longer applies`），排队或已发出的改 `delivery: expired`，待投递队列里同一原因的项一并作废；它不放回原因簿，也不再算升级。项目板按「已处理」显示（`sbReminderStatus` → `handled`，灰标「✓ 已处理」）。不等 7 天自然过期。

**叫醒（只在积极档，用户 2026-12-03）**：会话停下后发现问题，第一次立刻叫醒；之后同一会话第 k 次与第 k+1 次叫醒之间至少隔 min(第一次后隔 + (k−1) × 每次多隔, 最长) 分钟：第一次后隔 `remindWakeFirstMinutes`（5–720，默认 30）、每次多隔 `remindWakeStepMinutes`（0–720，默认 30；填 0 就是固定间隔）、最长 `remindWakeMaxHours` 小时（1–24，默认 6）；「最长」比「第一次后隔」还短时按「第一次后隔」算。默认即 30、60、90……分钟，最长 360 分钟。每个会话最多叫醒 `remindWakeMax` 次（1–50，默认 5）。次数与间隔按会话计，用户给这个会话发消息后（`isUserAction`，与 `userActedAt` 同一判定）清零。所有会话共用一个上限：每小时最多 6 次（写死，不进设置页）。不能叫醒时改用 `inject()`，提醒记录写原因。
- 叫醒计数只在内存里，**不跨重启保留**：重启 Desktop / 宿主几乎总是用户在场时做的，等同于「用户来过」，按规则本就清零；全局每小时 6 次的上限在重启后照样兜住花费；不必为两个宿主共用 DSH_HOME 时的计数合并再加一份落盘与锁。

#### 2.11.5 其他会话出问题时（设置项三选一）

「其他会话」指出问题时**没有在运行**的会话（不论用户此刻在看哪个会话）；正在运行的会话一律按档直接提醒它自己。

| 选项 | 行为 |
|---|---|
| 只标在项目板 | 不投递。提醒记录写「只标在项目板」，会话行下挂这条提醒；原因照常计次，到上限照常升级 |
| **发给那个会话（默认）** | 本进程活跃会话：排队 `inject()`，不唤醒，随它下一轮送达；**只有积极档**才在唤醒预算内用 `followup()` 唤醒。提醒记录写「已发给「标题」」 |
| 开新会话接手 | 沿用现有派发路径：`session/create`（同一工作区）→ `session/prompt`（`mode: 'queue'`）→ `session/rename { title: '接手：<原标题>' }`，**不用 fork**。简报只含事实：原会话标题、原因、相关命令与文件（项目相对路径）、原会话最后的进展一句、「先确认现状再继续」。父子关系写入 `lineage.json`，原会话行显示「已由「接手：…」接手」。每次都先问用户：Slate 不自己开，只在「需要确认」里给「开新会话接手」按钮，用户点了才开 |

- 三个选项都只对**本宿主进程内的活跃会话**生效；冷会话和其他进程的会话一律只标在项目板。
- 「让模型新建 / 整理清单」时当前会话在忙，也按这个设置处理（§2.12.5）。

#### 2.11.6 提醒记录

- 每条记录 `{ at, sessionId, projectId, kind, causeKey, causeId, summary（≤ 80 字，脱敏）, attempt, delivery, response }`。
  - `delivery`：`queued` 排队中 / `delivered` 已送达 / `board` 只标在项目板 / `sent` 已发给「X」/ `spawned` 已开新会话「X」/ `expired` 已失效。
  - `response`：`pending` / `ok`（附结果文字，如「已重跑，通过 ✓」「已补跑，通过 ✓」「已修复，通过 ✓」「已停手」「已写交接 ✓」「已勾选 ✓」）/ `none` 模型未回应（界面 `○ 模型未回应` / `○ Model didn't respond`，会话行和提醒记录同一说法；0.2.1 前叫「未回应」，用户 2026-12-04）/ `escalated` 已升级给你 / `replied` 你已在会话里回应 / `acknowledged` 你已确认（0.2.1，点了「知道了」）（§2.11.2 第 7 条；后两种附 `respondedAt`，快照里也带）。
  - `responseCode: model-replied`（0.2.2，只用于 failing）：被收尾前拦截后模型没重跑同一 runner 就收尾，`response` 为 `ok`、结果文字「模型已回复，没重跑」/ "Model replied without rerunning"；原因保持开着、照常计次（§2.11.1）。项目板按「已处理」显示。
  - `route`（用户 2026-12-03，只加字段不加界面）：投递路线。`gate` 收尾前拦截 / `immediate` 运行中下一步追加 / `queue` 排队 `inject()`（随下一步或下一轮）/ `wake` 已叫醒 / `board` 只标在项目板。
  - `wake`（只在积极档尝试叫醒时写）：`woken` 已叫醒 / `budget-skipped` 这个会话的间隔未到或次数已满 / `global-cap` 全局每小时 6 次已满 / `idle-timeout` 等不到 idle、超时兜底 / `host-error` 宿主调用失败。没叫醒时 `route` 为 `queue`。
  - `wait`：非叫醒的投递等 idle 超时时写 `idle-timeout`。
  - `params`（0.2.1）：渲染这条提醒用的占位符（已脱敏），只供重启后重新提醒（§2.11.4「重启后恢复」）；不进快照。
  - `evidenceId`（0.2.3，只加字段）：这次提醒所指那条验证的证据 id，供提醒记录的「查看输出」（§4.2.1）；只有指向命令的种类（failing、loop、regress、stale）才写，进快照。取法和约束见 §5.3。
- 每个项目最多 200 条、7 天，超出裁剪。快照只带每个会话最新一条（会话行下挂）和每个项目最近 50 条（提醒记录一节）。
- `summary` 只写事实，例如「改了 store.js，还在引用改动前的 12/12 PASS」。

#### 2.11.7 提醒文案（中英，`{…}` 为占位符）

所有文案第一行都是 §2.11.2 第 2 条的声明，下表省略。`{files}` 最多列 3 个项目相对路径，多出写「等 N 个文件」。

| 种类 | 中文 | English |
|---|---|---|
| 测试未通过（0.2.2） | 测试未通过：`{runner}` {time} 失败（exit {code}），之后没有再通过。请先看失败原因，修好后重跑；如果这次失败在预期之内，请直接说明。 | Tests not passing: `{runner}` failed at {time} (exit {code}) and has not passed since. Read the failure, fix it and rerun; if the failure is expected, say so. |
| 改后没重测 | 改后没重测：`{cmd}` 在 {time} 通过后，你又改了 {files}。之前的结果可能不再成立；如果改动影响行为，请重跑后再报告。 | Not retested after changes: `{cmd}` passed at {time}, then you changed {files}. That result may no longer hold; if the change affects behaviour, rerun it before reporting. |
| 没跑测试 | 没跑测试：{turn}改了 {files}，之后没有跑过测试或构建。报告完成前请先跑相关验证；确实不需要的话请说明原因。 | No tests run: {files} changed {turn} and nothing was tested or built afterwards. Run the relevant check before reporting done, or say why none is needed. |
| 没跑测试（验证之后，`afterCheck`） | 没跑测试：{turn}最后一次验证之后又改了 {files}，之后没有再跑测试或构建。报告完成前请先跑相关验证；确实不需要的话请说明原因。 | No tests run: {files} changed {turn} after the last check, and nothing was tested or built since. Run the relevant check before reporting done, or say why none is needed. |
| 反复重试 | 反复重试：`{runner}` 已经失败 {n} 次，参数换过也没过。请先停下来看失败原因，换个思路，不要再小改参数重试。 | Retrying over and over: `{runner}` has failed {n} times with different arguments. Stop and read the failure, then try a different approach instead of tweaking arguments. |
| 多个会话改同一文件 | 多个会话改同一文件：会话「{other}」在 {time} 也改了 {file}。继续改之前请先看清对方的改动，避免互相覆盖。 | Same file, several sessions: session "{other}" also changed {file} at {time}. Check its change before you continue, so neither overwrites the other. |
| 测试又失败 | 测试又失败：`{runner}` 在会话「{other}」{time} 通过，这里失败了。可能是本会话的改动造成了回归，请先确认。 | Tests failing again: `{runner}` passed in session "{other}" at {time} but fails here. Check whether a change in this session caused it. |
| 该写交接了 | 该写交接了：上下文快到 Strata 的折叠线了。请把目前的进展、没做完的事和下一步写成一段交接（项目已有交接文档就写在那里），方便之后接上。 | Time to write a hand-off: context is close to Strata's fold line. Write a short hand-off with progress, open items and next steps (in the project's hand-off doc if it has one). |
| 该勾清单了 | 该勾清单了：{turn}验证通过了。如果完成了 {file} 里的某一项，请把它改成 `- [x]`。Slate 只读，不会替你改。 | Time to tick the checklist: checks passed {turn}. If you finished an item in {file}, mark it `- [x]`. Slate is read-only and will not edit it for you. |

- `{turn}`：收尾前拦截时为「这一轮」/ `this turn`；兜底、下一轮才送到时为「上一轮」/ `last turn`（用户 2026-12-03）。
- 没跑测试的「验证之后」变体（用户 2026-12-05）：本轮先验证过、之后又改了代码时用，`{files}` 只列验证之后改的文件（§2.11.1 `gap` 行下的说明）。看板摘要同步：「最后一次验证之后又改了 {files}」/ `Changed {files} after the last check`；开头的种类名不变。
- 提醒的语言跟随该会话最近一条用户消息：含汉字用中文，否则用英文。
- 文案经 §5.6 脱敏；不出现绝对路径。
- 测试未通过的「请直接说明」只给模型一个出口，Slate 不解析它的回复，判定只看事实。回应文字复用「已修复，通过 ✓」（问题 16）。

### 2.12 进度清单（新方向）

#### 2.12.1 来源

1. 按顺序找第一个**有复选框**的文件：设置里为该项目手动指定的文件（v3 `checklist.file`）→ `MAINTENANCE.md` → `PROGRESS.md` → `SPEC.md`。
2. 只看项目根目录和 `docs/`（例如 `PROGRESS.md`、`docs/PROGRESS.md`，根目录优先），不递归。文件名不区分大小写。
3. 项目根：git 项目取主工作树根（`--git-common-dir` 的上一级）；主工作树里找不到时，再看侧栏所在会话的工作树根。非 git 项目取工作目录。
4. 手动指定的文件不往下回退：它没有复选框就提示 `nobox`，指定的小节没有复选框就提示 `nosection`。
5. 默认顺序里，存在的文件都没有复选框时提示 `nobox`（指向第一个存在的文件）；一个都不存在时提示 `nofile`。
6. 可指定只看某一节：`checklist.section` 为标题文字（不含 `#`），范围到下一个同级或更高级标题为止。

#### 2.12.2 解析

- **只认复选框**：代码块外、匹配 `^\s*[-*+] \[( |x|X)\] (.+)$` 的行。其他列表、标题、表格一律不算。
- 嵌套条目按文件顺序拉平。条目文字去掉行内链接语法（保留链接文字），≤ 120 字。
- 上限：文件 ≤ 1 MiB，≤ 2000 条；超出只读前 2000 条并在项目卡标注「只显示前 2000 项」。
- **只读**：Slate 不写这些文件（门禁 X19）。
- 刷新：对账时比对 `(mtimeMs, size)` 指纹；本进程会话用文件工具改了清单文件、或 `workspace/changes` 列出了它时立即重读。不用 `fs.watch`。

#### 2.12.3 中段窗口

- **下一项** = 文件顺序中第一个未勾条目，高亮显示（加粗、浅底、右侧实心标签「下一项」）。
- 收起时显示 5 条：下一项之前最近的 2 条已勾 + 从下一项开始的 3 条未勾，按文件顺序排列。
- 窗口前后各一行灰字，可点开全部：前面全是已勾时「前 N 项已完成」，否则「前面还有 N 项」；后面「还有 M 项未完成」（后面夹有已勾时「后面还有 M 项」）。
- 全部勾完时显示「全部 N 项已完成」和最后 2 条已勾。
- 进度行：`已勾/总数`（如 `12/30`）+ 2px 细进度条（门禁 X7 的唯一例外，§4.12；宽度 = 已勾数 / 复选框总数，只用清单计数，不掺入会话状态、todo 或任何其他来源，也不显示百分比文字）+ 文件名（等宽 11px，悬停显示项目相对路径，不显示绝对路径）+「展开全部」/「收起」。展开后列表限高 300px，内部滚动。
- 条目悬停（或键盘聚焦）时右端出现按钮（§2.12.4）：「在此会话中修改」（侧栏挂在本项目某个会话上时，已勾、未勾都有），未勾且未派发的再加「派发新会话」，前者排在左边。

#### 2.12.4 从清单派发

- 点「派发新会话」：条目下方展开行内输入框，预填「完成 {file} 第 {n} 项「{text}」。做完跑相关验证，再勾选这一项。」，用户可改；「派发」/「取消」。
- 派发走 `dispatchSession`（新会话，同一工作区），标题 `session/rename` 为条目文字（≤ 40 字）。条目右侧显示「已派发」标签（按条目文字哈希 + 序号识别，存在 `lineage.json`），派发出的会话完成后标签消失。
- 不自动派发下一项（§1.8）。
- **在此会话中修改** / Edit in this session（**已确认（用户 2026-12-02）**）：条目写错时，在当前会话里补充说明比开新会话省事。
  - 点了**不发送**，只把 `关于 {file} 里这一项：「{text}」——`（en：`About this item in {file}: "{text}" — `）插进当前会话输入框的光标处，原有草稿保留，用户补完后自己发。`{file}` 是清单的实际来源文件（手动指定的文件 / MAINTENANCE.md / PROGRESS.md / SPEC.md，项目相对路径），`{text}` 是条目原文。界面语言决定用哪种。
  - 只在侧栏当前挂在**本项目的某个会话**上时显示：没有当前会话、当前会话属于别的项目、「全部」视图（不显示清单）都不显示。宿主没提供输入框接口时也不显示。
  - 接口：侧栏挂在 `sidebar.right.pane.tab`（宿主标为 `scope: session`），宿主随槽传入挂载会话的 `inputActions`（`dsh-client-ui-conversation` 经 `uiSession.provide({ props: ['inputActions'] })` 提供）。只用 `captureInsertion()` + `insertText(text, span)`，与宿主语音输入插件同一用法；`insertText` 返回 false（草稿正在提交或刚被改动）时条目下方显示一行「输入框正在提交或刚被改动，稍后再试」。Slate 从不调用 `submit`、`setDraft`、`insertQuote`。
  - 仍然只读：Slate 不写清单文件，也不替模型改（D12、§2.10 第 8 条不变）。

#### 2.12.5 三种提示

清单位置显示**一行淡色**提示（`label-tertiary`，12px），按钮为行内文字按钮。每个项目每种只提示一次：用户点了任一按钮或「不再提示」后，这种提示在该项目不再出现（v3 `hintsShown` / `hintsOff`）。设置页「进度清单」卡片可「恢复所有清单提示」。

| 情况 | 文案 | 按钮 |
|---|---|---|
| `nofile` 找不到文件 | 没有找到进度清单（找过项目根目录和 docs/ 下的 MAINTENANCE.md、PROGRESS.md、SPEC.md） | `让模型新建 PROGRESS.md` · `指定文件` · `不再提示` |
| `nobox` 文件没有复选框 | {file} 里没有复选框（只认 `- [ ]` / `- [x]`） | `让模型整理成清单` · `指定文件` · `不再提示` |
| `nosection` 指定的小节没有复选框 | {file} › 「{section}」里没有复选框 | `重新指定` · `不再提示` |

- **指定文件 / 重新指定**：行内输入「文件（项目相对路径）」和可选「小节标题」，调 RPC `setChecklistSource`。只接受项目根目录或 `docs/` 下已存在的 `.md` 文件；不合格就地报错。
- **让模型新建 PROGRESS.md / 让模型整理成清单**：给**当前会话**（侧栏所在会话）发一段固定要求，调 RPC `askChecklist`。当前会话空闲时直接 `session/prompt`（这是用户点击，可以开一轮）；在忙时按「其他会话出问题时」的设置处理（只标在项目板 = 按钮旁提示「当前会话在忙，等它停下再点」；发给那个会话 = 排队 `inject()`；开新会话接手 = 新开一个会话执行这段要求）。
- 固定要求（整理）：「请整理 {file}：在文件顶部加一节「进度清单」，把文中现有的里程碑和待办转成复选框（`- [ ]` 未做、`- [x]` 已做），已经完成的打勾。原有内容一字不删、不改，只在顶部新增这一节。」
- 固定要求（新建）：「请在项目根目录新建 PROGRESS.md，顶部写一节「进度清单」，把这个项目已知的里程碑和待办写成复选框（`- [ ]` 未做、`- [x]` 已做），已经完成的打勾。只新建这个文件，不改其他文件。」
- 英文同义翻译放在词典里，按会话语言选择（同 §2.11.7）。

### 2.13 回来摘要（新方向）

- **离开**：本 Client 的所有窗口都不可见（`presence` 已有的 `visible = false`）持续 ≥ 30 分钟。**回来**：任一窗口重新可见。离开时刻（`since`）、回来时刻（`until`）与离开时各项目的清单已勾数记在 Client 的 `localStorage('dsh-slate:away')`，不上传；回来后的清单已勾数也记在这里，作为「回来时」的数：按项目逐个记，只记快照里清单已加载出来的项目（`status === 'ok'` 记数；落在「找不到文件 / 没有复选框 / 没有该小节」提示上的记为没有数）；宿主刚启动时清单还没加载（`checklist` 为 `null`）的项目继续等后面的快照，直到离开时记过的项目都有了结果，或横幅被收起。某个项目回来时的数还没有时，不算它的清单变化，也不拿当前数代替；如果离开期间没有别的可报，横幅等这个数有了再决定显不显示（**已确认（用户 2026-12-01）**）。
- **三条规则**（**已确认（用户 2026-12-01）**）：
  1. **没事就不显示**：离开期间没有发生任何事（完成、未通过、报错、提醒、清单变化都没有）时，回来不出横幅。退出再打开 Desktop 基本都属于这种。
  2. **只算离开期间**：横幅里每个数字只算 `since` 到 `until` 之间发生的事：完成看 `doneAt`，未通过和报错看 `stateAt`，提醒看记录的 `at`，清单比较离开时和回来时的已勾数。回来之后发生的不算，横幅内容固定不变。
  3. **一开始操作就自动收起**：回来之后，用户在任意会话里发消息（含开新任务）、批准或拒绝审批、回答问题，横幅就自动消失，和点 `✕` 一样。信号是快照里的 `userActedAt`（§5.3）：Host 在本进程的活跃会话里看到下列事件时记下当时的时间——`user/message` 且 `source.kind === 'user'`（机器维护会话 §2.5.3 和子会话除外）；`approval/decided` 且 `outcome` 为 `allowed…` 或 `rejected`；关闭一个未结束的 `ask_user_question` 调用的 `tool/result`。模型自己继续跑（`turn/start`、`tool/call`、`assistant/message` 等）、提醒的 followup 唤醒和排队（`source.kind === 'dsh-slate'`）、Strata 的 notice、`runtime-context` 快照、`cancelled` / `unavailable` 的审批结束都不算。`userActedAt` 晚于 `until` 时 Client 收起横幅。
- **内容**（只显示非零的部分，按此顺序）：
  1. 标题行：`你离开了 {时长}`（`N 分钟` / `N 小时` / `N 天`）；
  2. 汇总行：`完成 {n}（{k} 个已验证）` · `✕ {m} 未通过`（Slate 在管、没升级的 failing 照常计入，它是事实汇总不是待办，用户 2026-12-05 E7） / `! {e} 报错`（只有这两项用红色）· `{w} 等你处理` · `清单 {a} → {b}` · `提醒 {r} 条（{u} 模型未回应）`（{u} 是 `response: none` 的条数）。
  - 「已验证」= 会话完成时最后一条证据为 `passed`，且之后没有代码改动。
  - 「等你处理」算的是**当前**所有需要你的会话（`approval` / `question` / `interrupted` / 要你看），算法不变；但它**不单独触发横幅**：只有第 1 条成立、横幅确实要出来时才顺带显示。需要处理的会话照旧在项目板上标出来（**已确认（用户 2026-12-01）**）。
  - 离开期间完成、之后又被升级（要你看）的会话，只算进「完成」，不再算进「等你处理」（用户 2026-11-30 确认，仍然有效）。
  - `当前项目` 视图只算本项目；`全部` 视图算全部项目，不显示清单。
- 全部由 Client 从快照计算（`doneAt`、`stateAt`、提醒记录的 `at`、清单计数、`userActedAt`），不新增 RPC。
- 右上角 `✕`（`aria-label`「知道了」）关闭，直到下次离开再回来；第 3 条的自动收起效果相同。这是收起横幅，不是对会话「标为已看」，不受 X9 限制。
- 横幅显示期间，提醒记录按同一区间分段：`since` 到 `until` 之间的在「你离开后（{时长}）」下，`since` 之前的在「更早」下，回来之后的新记录排在最上面、不加分段标题（**已确认（用户 2026-12-01）**）；横幅不显示（收起、没事、或 `awaySummary = false`）时不分段。
- 设置项 `awaySummary`（默认开）关闭后不显示横幅。

---

## 3. 三件套弱耦合互操作契约（Slate × Strata × Mem0）

### 3.1 原则

1. 全部依赖都是可选的：服务每次使用时用 `ctx.get?.(name)` 取（对方可能后加载），事件用 `ctx.on(name, …)`。不放进 `inject`。
2. 只读、同步、不做 I/O、不抛错。凡是放在渲染或对账路径上的调用，都按这个标准要求对方；Slate 自己调用时仍包一层 `try/catch`。
3. 对方不存在时整块隐藏，不显示 `0`、`—` 或「未安装」占位。唯一例外是设置页「联动」卡片：它只显示家族状态（§4.9.2），Strata、Mem0 各一行「未安装 / 已安装 / 已联动」加一句用途，没有开关；检测到就自动联动，没装也不影响单独使用。是否安装看宿主 `loader` 服务的插件条目（包名 `dsh-strata` / `dsh-mem0`，含 `@scope/` 前缀；在 DSH 里停用的算没装，读不到 `loader` 也算没装），是否已联动看契约服务（`strataBudget` v1 起、`mem0Context` v1 起，更新的版本按第 5 条照常联动）。所以 Mem0 装了但没有 `mem0Context` v1（Mem0 0.5.0）时写「已安装 · 项目背景等 Mem0 更新后自动显示」，不会被读成没装；任何情况下都不写「未检测到」（**已确认（用户 2026-12-01）**）。卡片另带一个内部细分 `detail`，只用来挑后半句，不另起状态词（三边联动规格 §1，**已确认（用户 2026-12-03）**）：已联动带契约版本 `v1` / `v2` / `v3` …；已安装带原因 `old`（没有契约服务或版本低于认的范围）、`new`（对方版本更新，但声明不再兼容这个 Slate，或少了 Slate 要用的方法，要更新的是 Slate；第 5 条）、`off`（`mem0Context.available()` 不为真）、`error`（`ctx.get` 或 `available()` 抛错）；未安装没有 `detail`。判定写在 `plugin/src/family.js`，Strata、Mem0 整份拷贝，改动三边同步。看板仍按第 5 条：`new` 也不读。
4. 不转述对方的业务数字（Strata 的「已省」、Mem0 的召回数等）。
5. 版本守卫（**已确认（用户 2026-12-12）**：Strata 或 Mem0 升大版本后三件套照常联动，不再只提示「需要更新 Slate」；取代 2026-12-03 的「高于认的范围就停」）：`version` 表示服务提供到哪一级，不是上限。规则写在 `plugin/src/family.js`，三边共用：
   - 新版本只增不改：老版本有的方法、字段和含义在新版本里照旧可用。
   - 真要破坏老读者时，提供方在服务对象上加 `compat`：它仍完整服务的最老读者版本（不写 = 1，即 v1 起都照旧可用）。破坏到 `compat` 也说不清的改动，换一个服务名。
   - 读方认得 `versions`（`strataBudget` 认 1、2；`mem0Context`、`mem0Recall` 认 1）。对方版本在其中：照常。对方版本更高：`compat` 不高于读方认得的最高版本、且形状检查通过时照常联动，卡片写 `已联动`、`detail` 为对方的版本（如 `v3`）；否则按「不存在」处理，卡片写 `new`。对方版本更低、缺失或不是整数：按「不存在」处理，卡片写 `old`。
   - 可选功能看能力，不看具体版本：例如 `version ≥ 2` 且有 `lines()` 才启用该写交接了（§3.2.1）。
6. 宿主自带的服务（`typertGateway`、`workspaceRegistry`、`workspaceChanges` 等）同样可能晚于插件 `apply` 就绪（§2.3），一律在使用时再取。

### 3.2 Phase 1（只改 Slate，Strata 与 Mem0 零改动）

| 能力 | 接口 | 用法 |
|---|---|---|
| 上下文水位 | `ctx.get('strataBudget')?.pressure(session)`，要求 `version` ≥ 1 且仍兼容（§3.1 第 5 条） | 只对 `ctx.sessions.get(id)` 拿得到的活跃会话调用；只在 `turn/end` 和对账时采样，缓存 `{ ratio, at }`，渲染时不调用。有 v2 `lines()` 时同一次采样一并读该会话的折叠线，作为看板门槛；门槛规则与退路见 §4.6。**不使用 `stage`**：它只按比例算，不考虑窗口大小（小窗口的折叠线会被压低），也跟随 Strata 的可调设置 |
| 阶段里程碑 | `ctx.on('strata/fold-landed', p)`，载荷 `{ sessionId, foldId, tier, topic, summary, range: { start, end, seqs }, auto? }` | 先校验 `sessionId` 和 `foldId` 是字符串、会话在索引里。只存 `topic`（≤60，脱敏）、`tier`、`at`。`summary` 不存储、不显示。`auto` 字段可能缺失 |
| 项目身份 | vendor 的 `project-scope.js` | §2.6 |
| 项目背景、存入记忆 | — | Phase 1 **隐藏** |
| 避让 Strata 的提醒（新方向） | prepend 的 `agent/pre-step`，识别 `source.form === 'notice'` 且 `source.kind` 不是 `dsh-slate` 的消息 | 本步已有 Strata 提醒时 Slate 顺延到下一步（§2.11.2 第 9 条）。**Strata 不用改** |
| 提醒计数（新方向） | `strataBudget.countTokens(text)` | 校验单条提醒 ≤ 120 token；没有 Strata 时按 `ceil(字符数 / 3)` |
| 该写交接了的交接线（新方向） | `strataBudget` v2 `lines(session)`（已定，Strata 未发版，§3.2.1） | 没有 v2 时该写交接了整项隐藏、不可开启。**不用** `ctx.get('compaction').strataLayer` 等内部接口 |

#### 3.2.1 `strataBudget` v2 每会话折叠线（**已定（Strata 主控 2026-12-03，S1）**，Strata 未发版）

v1 的 `pressure()` 只给 `tight`（≥ `l1StopRatio` 0.65）和 `critical`（≥ `forcePct` 0.75）。Strata 的自动折叠线（默认 0.5 / 0.6，小窗口还会按 DSH 摘要线压低）更早，v1 读不到，所以该写交接了不能只靠 v1。v2 只增不改：

```js
// DSH-Strata：在现有 strataBudget 上加字段，version 改为 2；v1 的 pressure / allowance / countTokens 不变
{
  version: 2,
  pressure, allowance, countTokens,        // 与 v1 完全相同
  /**
   * 该会话当前生效的折叠线（已按窗口与路由压低）。同步、无 I/O、不抛错；拿不到时返回 null。
   * @returns {{ autoFoldPct: number, autoFoldForcePct: number, forcePct: number,
   *             nudgeStage: number, clamped: boolean } | null}
   */
  lines(session),
}
```

- **字段名照提案**（Strata 主控 2026-12-03 确认）：沿用 Strata 内部 `foldLines(agent)` 的返回值，即上面的 `autoFoldPct`、`autoFoldForcePct`、`forcePct`、`nudgeStage`、`clamped`。
- **交接线 = `max(0, autoFoldPct − 0.05)`**，由 Strata 主控 2026-12-03 定下（代码常量 `plugin/src/interop.js` `RELAY_LEAD = 0.05`）。理由：`autoFoldPct` 是该会话最早可能被折叠的线；提前 0.05 是为了应对一回合内的用量上涨，与 Strata 内部 `MIN_STAGE_GAP` 一致。`autoFoldPct` 已按窗口压低，与 `pressure(session).ratio` 同一分母。
- 版本守卫：`version` 为 1、2 或更高且仍兼容（§3.1 第 5 条）时用 `pressure`；`version ≥ 2` 且有 `lines` 时才启用该写交接了（2026-12-12 起不再要求正好是 2）。v1 消费方（Mem0）不受影响。`lines()` 返回 `null`、抛错或形状不对时，该会话本次不判定（§3.4）。
- 看板的上下文用量门槛同样取自 `lines()`（§4.6）。
- Strata v2 尚未发版：Strata 不为它单独出 0.5.3，和别的改动一起发。在那之前 Slate 用模拟的 v2 测试（AC-35、T13），实际环境里该写交接了保持隐藏。

### 3.3 Phase 2（给 Mem0 补最小只读服务，另开 Mem0 仓库 PR）

#### 3.3.1 服务 `mem0Context`（由 Mem0 提供）

```js
// DSH-Mem0：index.js 中，在 lifecycle 与 maintenance 就绪后调用
ctx.provide('mem0Context', {
  version: 1,
  /** 仅 oss 后端且 projectPartitions !== false 时为 true。Platform / server 后端为 false。 */
  available(): boolean,
  /**
   * 只查缓存（ProjectResolver.peek），不跑 git。
   * 返回 { projectId, name, kind, aliases } | null（没有项目）| undefined（还没解析）。
   * name 与 composer chip 使用同一套规范化。
   */
  projectOf(target: { session?: object, sessionId?: string, cwd?: string }): object | null | undefined,
  /**
   * 该项目分区的摘要（L0），已过 redactSecrets 与 stripRecallDelimiters，去掉路径，截到 maxChars（默认 600，上限 1200）。
   * 摘要已过期（stale）、不存在或功能关闭时返回 null。
   */
  projectBackground(projectId: string, opts?: { maxChars?: number }): { text: string, items: number, updatedAt: string } | null,
  /** Mem0 是否在监听 slate/milestone-accepted，并会写入项目分区。 */
  accepts(): { milestone: boolean },
})
```

约束（Mem0 实现方负责）：

- 全部方法同步返回，不抛错。
- 不做 I/O：`projectBackground` 从内存里已加载的维护状态读取。**已定（Mem0 主控 2026-12-03，M2）**：走 Mem0 的内存缓存 `peek()`，等 Mem0 实现。
- 不返回路径、remote URL 或任何凭据。
- 只在 `available() === true` 时返回非空项目和摘要。

#### 3.3.2 事件 `slate/milestone-accepted`（由 Slate 发出，Mem0 选择性监听）

```js
ctx.emit('slate/milestone-accepted', {
  version: 1,
  sessionId: 'ses_…',
  projectId: 'p…',                     // 来自 mem0Context.projectOf，保证与 Mem0 分区一致
  title: '≤80 字',                     // 会话标题
  summary: '≤400 字',                  // 进展一句 + 证据摘要，经 Slate 脱敏，不含路径
  evidence: [{ kind: 'shell', command: '≤120（已脱敏）', exitCode: 0, counts: { passed: 55, total: 55 } }], // ≤3 条
  at: 'ISO',                           // 这次完成的时间（会话的 doneAt），不是点击「存入记忆」的时间
})
```

- `at` 取这次完成的时间 `doneAt`，不用点击时间：Mem0 按 `(sessionId, at)` 去重，同一次完成点多少次都只写一条；会话之后又完成一次，`doneAt` 变了才算新的里程碑（与 RPC `saveMilestone` 对 `(sessionId, doneAt)` 幂等一致，§5.2）。
- Mem0 写入项目分区，metadata 为 `{ source: 'dsh', via: 'dsh-slate', session: sessionId }`，与 interop §4 的 `source: "dsh"` 口径一致，巡检可以清理这类记忆。
- **已定（Mem0 主控 2026-12-03，M2）**：写入不抽取（`infer: false`），按 `(sessionId, at)` 去重。等 Mem0 实现。
- Mem0 配置键 `captureSlateMilestones`，**默认开启**（用户已定）：只有用户在 Slate 里点击才会触发。
- Slate 只在 `mem0Context.accepts().milestone === true` 时显示「存入记忆」，避免发出没人接收的事件。
- 发出事件后，界面显示「已存入」2.5 秒。这只表示事件已发出；写入是否成功由 Mem0 的 Dock 和球体反馈。

#### 3.3.3 决策同步 `mem0Sync.recordDecision` 与 `slate/decision-superseded` 的 `kind` / `ruleId`（0.3.3）

**已定（用户 2026-12-18，契约为 Mem0 主控定稿版）**：「联动 Mem0」开着时，新记下的决策同步一份到 Mem0，带上决策 id。

- 探测：`typeof mem0Sync.recordDecision === 'function'`。这是增量能力，`compat` 仍为 1，**不进** `shapeOk`。旧版 Mem0 照常联动，只是收不到决策。
- 入参 `{ decisionId, projectId, text, at, kind? }`。decisionId 和 projectId 必填，各 ≤128 字，都要符合 `^[A-Za-z0-9._:-]{1,128}$`。projectId 和规则、superseded 事件里用的是同一个。text 和规则同步一样脱敏（私有名称、`sanitizeExportText`，≤500 字）。at 为 ISO-8601。kind 可选，只能是 `'decision'`。
- 返回：成功为 `{ ok: true, event: 'ADD'|'DEDUP'|'QUEUED', id? }`，失败为 `{ ok: false, reason }`，reason 只有 `unavailable`、`invalid-id`、`invalid-request`、`empty-or-unsafe`、`error` 五种。Slate 按白名单清洗返回值：event 不在三种之内的按失败处理（记为 `error`）；id 不安全的丢掉；不认识的 reason 记为 `error`；调用抛出异常也记为 `error`。
- **哪些决策会同步**：一是边聊边记新记下或替换后新增的条目（`add_memory` / `replace_memory`，含折叠摘要里的纠正）；二是托管文档里直接写入或经确认写入的 decision（新增，或改了措辞且仍有效）。旧数据不回填。规则「设为全局偏好」仍走 `promoteRule`，两者互不影响。
- **什么时候同步**：异步发出，失败不影响记账。只有 `mem0Sync` 联动着（状态不是 `off`）且探测到 `recordDecision` 时才调用，否则什么都不做。
- 返回的 id 存在本地快照 meta 里：`recordedMem0Decisions[decisionId] = { id, event, at }`，最多 500 条，不对外发出。
- `slate/decision-superseded` v1 新增两个可选字段：`kind: 'decision'|'rule'`，以及 `ruleId`（只在 `kind === 'rule'` 时出现，值等于 `decisionId`，调用方不能另传）。规则场景：边聊边记替换或撤销、删除项目记忆、撤销推送。决策场景：`slate_propose` 作废、确认待定的作废、删除文档里的 decision。决策的 superseded 事件里，decisionId 和当初传给 recordDecision 的是同一个。原有字段不变。
- 已同步到 Mem0 但没设为全局偏好的边聊边记条目，被替换、撤销或删除时同样会发 superseded 事件（`kind: 'rule'`）。Mem0 先拿 `ruleId` 匹配 `slate_rule_id`，再拿 `decisionId` 匹配 `slate_decision_id`。

### 3.4 静默降级矩阵

| 环境 | 水位 | 阶段里程碑 | 项目背景 | 存入记忆 | 项目身份与显示名 |
|---|---|---|---|---|---|
| 只装 Slate | 隐藏 | 无 | 隐藏 | 隐藏 | 内置规则 |
| Strata 早于 0.4.1，`strataBudget.version` 低于 1，或更新的版本声明不再兼容（`compat` > 2）| 隐藏 | 无（没有事件） | — | — | — |
| Strata 已装，但会话不在本进程内存中 | 该行隐藏 | 照常 | — | — | — |
| 当前会话（自己那一行） | 不显示 | 照常 | — | — | — |
| Mem0 未装，或为没有 `mem0Context` 的旧版 | — | — | 隐藏 | 隐藏 | 内置规则 |
| Mem0 为 Platform / server 后端（`available() = false`） | — | — | 隐藏 | 隐藏 | 内置规则 |
| Mem0 oss，`projectPartitions: false` | — | — | 隐藏 | 隐藏 | 内置规则 |
| Mem0 oss 且分区开启（Phase 2） | — | — | 有摘要时显示 | `accepts().milestone` 为真时显示 | 优先用 `projectOf` |
| 服务调用抛错，或返回值形状不对 | 按「不存在」 | — | 按「不存在」 | 按「不存在」 | 内置规则 |

新方向的提醒相关降级：

| 环境 | 该写交接了 | 避让 Strata 提醒 | 提醒 token 计数 |
|---|---|---|---|
| 只装 Slate | 隐藏、不可开启 | 不需要 | `ceil(字符数 / 3)` |
| Strata 只有 `strataBudget` v1 | 隐藏、不可开启 | 照常（不依赖服务） | `countTokens` |
| Strata 提供 v2 起的 `lines` | 按档可用 | 照常 | `countTokens` |
| `lines()` 返回 `null` 或抛错 | 该会话本次不判定 | 照常 | `countTokens` |

### 3.5 `diagnosis-format-1` 只读状态块：放到 Phase 2 之后，0.2.0 不做

理由：

1. 这个块是给「诊断会话」读的事实块（Mem0 的「让 DSH 诊断」）。Mem0 读其他插件状态块的诊断 v3 目前还在本地分支 `claude/diagnose-v3-…` 上，Mem0 main 里还没有读 `dshDiagnosis*` 的代码，现在接入没有消费方。
2. Slate 没有后端、模型调用或网络，失败面很小：冷日志解码失败、锁超时、git 超时。这些写进本地日志就足够排查。
3. 一旦接入就要原样拷贝 `diagnose-report.js`（带 sha256），并跑 `test/fixtures/diagnosis-format-1.json` 共用契约测试，持续维护成本不低。

保留的方案（M7，可选，在 Mem0 诊断 v3 合入 main 之后再做）：

- 服务名 `dshDiagnosisSlate`，`statusBlock({ lang, sessionId })`，不抛错，没有可说的时候返回 `null`。
- `x.` 字段只放计数、比例、时间和单个词：`x.refresh_s`、`x.sessions`、`x.cold_history`（yes/no）、`x.cold_errors`、`x.last_reconcile_at`、`x.lock_timeouts`、`x.strata`（yes/no）、`x.mem0_context`（yes/no）。
- 不含会话文本、命令或路径。
- Slate 不消费别人的诊断块。

### 3.6 分工与对方答复

| 事项 | Slate | Strata | Mem0 |
|---|---|---|---|
| Phase 1 消费 `strataBudget` 与 `fold-landed` | 实现 | 不改 | — |
| vendor `project-scope.js` | 拷贝，写入来源提交号与 sha256 | — | 文件有变更时通知 Slate 主控 |
| `mem0Context` v1 | 消费 | — | 实现（Mem0 仓库独立 PR） |
| `slate/milestone-accepted` | 发出（`at` 用 `doneAt`，§3.3.2） | — | 监听并写入（配置键 `captureSlateMilestones`） |
| 联合测试 T1–T10 | 牵头 | 提供测试 profile 配置 | 提供 mock 后端与测试 user id |
| `strataBudget` v2 `lines(session)`（新方向） | 消费；没有时隐藏该写交接了；Strata 发版前用模拟件测 | 实现（Strata 仓库独立 PR，只增不改 v1） | — |
| Strata 答复（2026-12-03） | — | S1 **已定，等 Strata 实现**（不单独出 0.5.3，和别的改动一起发）；S2 **已确认**（约定的是 `form: "notice"`）；S3 **已确认**（Slate 不用加前缀） | — |
| Mem0 答复（2026-12-03） | — | — | M1 **已确认**（只收 `source.kind === 'user'`，Mem0 补回归测试）；M2 **方案已定，等 Mem0 实现**；M3 **已确认**（不在步内追加消息） |

#### 3.6.1 需要对方配合的事项与退路

编号与 Slate 主控的汇总清单一致（S1–S3 给 Strata，M1–M3 给 Mem0）。答复汇总在 `.scratch/cross-plugin-asks.md`「★ 答复落地」一节，原文在 `.scratch/replies-from-strata-and-mem0-20261203.md`（都不进仓库）。「已定」= 方案已定、等对方实现；「已确认」= 对方确认现状即可，不用改。退路一列保留：对方实现落地前，或日后约定被破坏时，Slate 照此降级。

| 编号 | 对方 | 事项 | 状态（2026-12-03） | 没配合时 Slate 怎么退 |
|---|---|---|---|---|
| S1 | Strata | `strataBudget` 只新增每会话折叠线读取 `lines(session)`，版本升为 2，v1 的 `pressure` / `allowance` / `countTokens` 不变（§3.2.1）。字段名照提案；交接线 `max(0, autoFoldPct − 0.05)` | **已定，等 Strata 实现**。Strata 主控定下交接线；不单独出 0.5.3，和别的改动一起发。发版前 Slate 用模拟的 v2 测（AC-35、T13） | 没有 `lines` 时**该写交接了整项隐藏、不可开启**（设置页、档说明、自定义里都不出现），其他 6 种提醒不受影响；看板门槛退回固定 0.65 / 0.75（§4.6）；不读 Strata 内部接口（X20） |
| S2 | Strata | `strata` notice 标记的名字与出现位置保持稳定 | **已确认**。Strata 约定的是 `form: "notice"`；`source.kind` 不在约定里，要改时先通知 Slate 主控。Strata 不用改代码 | 标记变了、认不出时，改用兜底：扫描本步已写出的 `user/message` 事件里非 `dsh-slate` 的 `notice`（P26）；T12 / X21 负责发现回归 |
| S3 | Strata | Strata 把 Slate 的 notice（`source.kind: 'dsh-slate'`、`form: 'notice'`）和自己的提醒一样对待：不算用户输入，折叠和摘录时照同样方式处理 | **已确认**。Strata `lib/layout.js` 只认 `form === "notice"`，不看 `source.kind`；Slate 不用加前缀或字段 | Slate 的提醒本身已自报身份（第一行固定声明）、≤ 120 token、只写事实，即使被当成用户输入折进摘要，误导与开销都有限 |
| M1 | Mem0 | 自动记忆不把 notice 消息（Strata 的和 Slate 的）当成用户的话抽成记忆 | **已确认**。Mem0 只收 `source.kind === 'user'` 的消息，notice 不会被抽成记忆；Mem0 会在 `mem0Context` 的 PR 里补回归测试 | Slate 提醒正文仍**只写事实、不写偏好**（不出现「用户希望 / 总是 / 以后都」一类可被抽成偏好的句式），第一行声明不是用户发的；M8 的文案测试（`remind-text.test`）检查这条 |
| M2 | Mem0 | 原有三项：① `projectBackground` 怎么做到不做 I/O；② `captureSlateMilestones` 默认值；③ 写入时是否做抽取 | **方案已定，等 Mem0 实现**。① 走内存缓存 `peek()`；② 默认开（用户已定）；③ 写入不抽取（`infer: false`），按 `(sessionId, at)` 去重，所以 Slate 发事件时 `at` 用这次完成的时间 `doneAt`，不用点击时间（§3.3.2） | Phase 2 不开：项目背景与「存入记忆」按 §3.4 整块隐藏，Phase 1 照常 |
| M3 | Mem0 | Mem0 是否会在一步之内追加 notice | **已确认**。Mem0 不在步内追加消息；以后要加会用 `form: 'notice'`、`kind: 'dsh-mem0'`，并先通知 Slate 主控 | 目前只避让 Strata 的 `notice`；S2 的兜底扫描对任何非 `dsh-slate` 的 `notice` 都生效，Mem0 日后加了也能先顶上 |

---

## 4. 详细 UI 规范

### 4.1 全局视觉约束

- 颜色只用宿主 token：`--dsw-alias-label-{primary,secondary,tertiary,dimmed}`、`--dsw-alias-border-l{1,2,3}`、`--dsw-alias-bg-layer-{1,2,3}`、`--dsw-alias-state-error-primary`、`--dsw-alias-state-warn-primary`。字体用 `--dsw-font-family`。这些是 DSH 0.2.2-rc.5 实际定义的变量名，与 DSH-Strata、DSH-Mem0 一致（早先草稿写的 `-state-error`、`-state-warning`、`-label-quaternary` 在宿主中不存在）。`verify` 校验样式里引用的每个 `--dsw-*` 都在宿主变量清单 `scripts/host-css-vars.json` 中。
- 不使用绿色。主体不使用任何蓝色。`#7dd3fc` 和 `#38bdf8` **只能**出现在 `.slate-glyph.is-success` 选择器里。
- 项目板：红色只用于 `error` / `failing`、回来摘要里的「未通过 / 报错」数字和到了红线的水位；黄色（warning）只用于 `approval` / `question` / `interrupted` 和到了显示门槛的水位（门槛见 §4.6）。
- **Dock 不用黄色**：只有前景色、冰蓝、红三色（§4.8.2）。
- 「要你看」/ 升级标记、「下一项」标签、提醒记录里的「↑ 要你看」标签一律用石墨（`label-primary` 粗体加 `↑`；提醒记录的标签是实心石墨底），不用红黄。
- 状态必须同时有文字或图形，不能只靠颜色区分。
- 字号：会话标题 14px；第 2 行、提醒行、时间、辅助信息 12px；清单条目 13px；Dock 11px（与 Strata 相同）。
- 首次打开时请求一次 420px 栏宽。之后不覆盖用户的拖动，也没有宽度设置项。
- 全局禁止 `word-break: break-all`。长词用 `overflow-wrap: anywhere` 加单行省略。
- 不画进度条，不显示项目总完成度百分比。**唯一例外**是清单进度数旁边的 2px 细进度条（§2.12.3），数据只来自复选框计数；会话行、待办（§4.4）、上下文水位（§4.6）、Dock、设置页一律不画进度条。这条细进度条的样式：底色 `border-l2`，已完成部分 `label-secondary`，`role="img"` 加 `aria-label`「清单已完成 {a} / {b}」，不用 `role="progressbar"`。
- 支持 `prefers-reduced-motion`：关闭所有动效，颜色语义不变（Dock 见 §4.8.3）。

### 4.2 右侧栏「项目」Tab

注册：`sidebarRightTabs.register({ id: 'dsh-slate', kind: 'dsh-slate', title: '项目' / 'Projects', keepMounted: true })`，Tab 图标用 18px S1 单色 glyph。

**头部（固定一行，高 32px）**

```
[ 当前项目 | 全部 ]                         更新于 刚刚  ⟳
```

- 分段按钮的选择记在 `localStorage('dsh-slate:view')`。
- 「更新于」显示快照 `reconciledAt` 与最近一次事件时间中较新的那个：小于 60 秒显示「刚刚」/ `just now`，然后是 `N 分钟前` / `N min ago`，超过 1 小时显示 `HH:mm`，跨天显示 `MM-DD`。文本每 30 秒刷新一次。
- 刷新图标：请求进行中时旋转，`aria-busy="true"`。不弹 toast；失败时「更新于」那一行改成 `刷新失败`（error 色），3 秒后恢复。

#### 4.2.1 `当前项目`：监控台（原型 P4）

由侧栏所在会话（`sidebarRight.mounted`）的工作目录得出 `projectId`。2026-11-29 起取代原「锁定目标 / 需介入 / 会话列表 / 项目背景」四段（D11）。从上到下：

```
┌ 你离开了 2 小时                                         ✕ ┐   ① 回来摘要
│ 完成 3（2 个已验证）· ✕ 1 未通过 · 清单 9 → 12           │
└──────────────────────────────────────────────────────────┘
DSH-Slate   main · 11 个会话                                     ② 项目卡
12/30 ━━━━━━──────────────────────  PROGRESS.md   展开全部
前 10 项已完成
☑ 设置页（照 Strata）
☑ PR #7 集成合入 main
☐ AC-19 Desktop 实测                                  [下一项]
☐ 修复登录态过期后快照 401      （悬停）在此会话中修改  派发新会话
☐ 项目板改版原型（监控台）
还有 15 项未完成
背景  Slate 是 DSH 插件：跨会话工…           来自 DSH-Mem0 ▸
需要确认 (5)                                                     ③ 需要确认
[! 冷读 zstd 截断] [◇ AC-19 实测] [? 文案校对] [✕ 修复登录bug ↑] [‖ 发版前检查]
  （点开一个标签 → 下方展开完整会话行，§4.2.4）
运行中 (3)                                                       ④ 运行中
◐ 项目板改版                               slate-board  刚刚
  todo 3/6 · 写 P2 清单为脊布局
  Slate · 多个会话改同一文件 → 已发给「修复登录」
Slate 提醒记录 (3)                   1 件要你看 · 1 件在等模型 ▾  ⑤ 提醒记录
┃没跑测试  weekly_report.py
┃[↑ 要你看] 提醒 2 次模型没补跑 → 让它补跑测试或构建
┃模型补跑测试或构建，或你在那个会话里回复，都会自动消失
┃周检页文案精简 · 16:20 / 16:50               [知道了] ▸ 展开
 改后没重测  启动.bat、detector_gui.py
 [◷ 在等模型] 已提醒模型，等它重跑
 `python -m pytest tests/test_detector_gui.py -q`
 模型重跑这条命令后自动消失；你在那个会话里回复，或点「知道了」，也会消掉
 打包部署 · 17:11 / 17:28                     [知道了] ▸ 展开
 已处理 1
 反复重试  pytest
 ✓ 已处理
 导出图 · 15:02                                         ▸ 展开
近期完成 3   状态机迁移表补测 · project-scope 重拷 · …           ⑥ 近期完成
```

1. **回来摘要**（§2.13）：横幅，`bg-layer-2` 底、`border-l2` 边、圆角 8px、外边距 `8px 10px 2px`。标题 13px / 500，汇总行 12px `label-secondary`，数字等宽 `label-primary`。没有离开过、或已关闭时不显示。
2. **项目卡**（`border-bottom: border-l1`，内边距 `10px 12px 8px`）：
   - 顶行：项目名（14px / 600）+ tertiary `分支 · N 个会话`（分支规则同 §4.3）。
   - 进度清单（§2.12.3 中段窗口），或清单提示（§2.12.5 一行淡色）。用户对该种提示点过「不再提示」后，这块整块不显示。未归属项目不显示清单和提示。
   - 项目背景（Phase 2，`projectBackground` 非空时）：一行 `背景 <首句，单行省略> 来自 DSH-Mem0 ▸`，上方 `border-l1` 细线；点开显示只读文本（≤ 600 字）。
3. **需要确认 (N)**：本项目内的需介入会话（含升级标记），显示为**标签行**，不显示完整行。
   - 标签：`border-l2` 边、圆角 6px、12px、行高 20px；内容 = 状态 glyph（颜色同 §2.7.1）+ 标题（单行省略）+ 被升级的带 `↑`。标签按需介入优先级排序，同级按状态时间倒序；可换行。
   - 点标签展开该会话的完整行（§4.3，含提醒行）到标签行下方，同一时刻只展开一个；再点收起。展开行左侧有 2px 竖条，颜色按 §2.7.1（升级标记且状态不属于需介入时用 `label-primary`）。报错原因、待审批命令、待回答的问题都要点开才看到。
   - 展开行的就地操作见 §4.2.4。没有需介入会话时整段隐藏。
4. **运行中 (N)**：本项目 `running` 且不在需要确认里的会话，完整行（§4.3），每行下面挂一行最新的 Slate 提醒（§4.3 提醒行）。没有时整段隐藏。
5. **Slate 提醒记录 (N)**：可折叠（默认展开，状态记在 `localStorage`），标题右侧 tertiary `{e} 件要你看 · {u} 件在等模型`（按问题计，不按条数；用户 2026-12-03；「在等模型」0.2.1 起，原「在等回应」会被读成在等用户）。
   - **一个问题一行**（用户 2026-12-03）：同一会话、同一种提醒、同一对象（引擎认定「同一问题」的 `causeId`；旧记录没有时用会话 + 种类 + 摘要）的多次提醒合成一行；已处理或已转给你之后同一原因再出现，另起一行。只改显示，不改提醒逻辑和存储。
   - **三层**（0.2.1，用户 2026-12-04 选效果图第三版，`.scratch/ack-button-spec/`）：
     - 第一层 13px：种类（600，`label-primary`）+ 对象（`label-secondary`）。对象从摘要里取（快照不带占位符）：文件只显示文件名，带 `border-l3` 虚线下划线，`title` 悬停看全路径；取不到就显示摘要；「该写交接了」没有对象。
     - 第二层 12px：状态标签（`.sl-tag`，20px 高，圆角 5px）+ 一句话。`↑ 要你看`：实心，底 `button-primary-fill`、字 `label-primary-foreground`（与 `.sl-btn-sm.is-primary` 同一退回链），整行左侧 2px `label-primary` 竖线（inset 阴影，同会话行的升级竖线）；后接粗体「提醒 N 次模型没补跑 →」和常规字「让它补跑测试或构建」（用户 2026-12-04：不写「或点知道了」，旁边就有按钮）。`◷ 在等模型`：描边（`border-l3`），钟形是 `currentColor` 内联 SVG；后接「已提醒模型，等它……」，`stale` 的命令另起一行放进等宽小块 `.sl-code`（11px，`border-l1` 边，圆角 4px，`bg-layer-2` 底；字体用宿主 `--dsw-font-markdown-code-font-family`，退回系统等宽栈；放不下截断，`title` 看全文）。已处理：不加框，图标加灰字 `✓ 已处理` / `✓ 你已确认 · 18:02` / `↩︎ 你已在会话里回应 · 17:49` / `○ 模型未回应`（`response: none`，与会话行同一说法；仍归在已处理，不计入要你看和底栏，不进需要确认；用户 2026-12-04）。七种提醒的句子见下表。
     - 第三层 11px `label-tertiary`：没处理完的行先一行小字写怎么自动消失；最后一行左边 `会话标题 · 每次提醒的时间`（`时:分`，不是今天的在日期变化处加 `MM-DD`），右边「知道了」（`.sl-btn-sm`，只在要你看 / 在等模型、且记录有 `causeId` 时出现）和「▸ 展开」（文字按钮）。
   - **排序**（用户 2026-12-04）：要你看 → 在等模型 → 小标题「已处理 N」（11px / 500 tertiary）→ 已处理（含你已确认、你已在会话里回应、模型未回应）；各组内最新的在前。已处理的行压紧（上下内边距 6px），种类降到 500 / secondary，对象 tertiary，没有小字和「知道了」，不折叠、不用 `opacity`。最多取最近 50 条记录。
   - 「▸ 展开」：`bg-layer-2` 浅底块（圆角 6px，左右缩进 12px，内边距 10px），每次提醒之间 12px；标题行左「第 N 次 · 时:分」、右送达情况（11px tertiary）；摘要里文件只显示文件名、命令放进 `.sl-code`（浅底块里底色改 `bg-layer-1`）。用户已回应的，末尾隔一条 `border-l2` 细线写同样的灰色标签。
     - 「查看输出」（0.2.3，用户 2026-12-06 方案 B）：这一次的记录带 `evidenceId`（§5.3）时，标题行右边送达情况之后加文字按钮「查看输出 / View output」（`.sl-text-btn`，在这一行里降到 11px，与同行一致；和送达情况一起放在 `.sl-rl-acts` 组里，`aria-expanded`）。要你看、在等模型、已处理都一样，只看有没有 `evidenceId`；旧记录和不指向命令的种类（gap、conflict、recon、relay）没有这个字段，不显示按钮。点开后在这一次的摘要下面展开详情里同一个输出面板（`SbOutput`：等宽、最高 240px 可滚动、复制、超长截断提示、「正在读取输出…」、「输出已不可用」），按钮变「收起 / Hide」（`sidebar.detail.collapse`）。读取调 `getEvidenceOutput({ sessionId: 这条提醒的会话, evidenceId })`，不预先探测、不缓存，每次点开重新读。整个提醒记录同时只开一个面板：开另一个会关掉前一个；这条提醒「▾ 收起」或整个提醒记录收起时面板一起关。**重启后过早点开**（0.2.3 修正）：宿主刚重启、启动对账还没把这条提醒的会话纳入 Slate 索引时，`getEvidenceOutput` 返回 `slate/session-not-found`；面板保持「正在读取输出…」，每来一份新快照（`revision` 或 `reconciledAt` 变了，按实时 feed，不受悬停冻结影响）重读一次，读到就显示；从点开起 30 秒（`SB_OUTPUT_WAIT_MS`）还没读到才显示「输出已不可用」。其他错误（如 `evidence-not-found`）照旧立刻显示「输出已不可用」。只改客户端，服务端 `requireSession`（§5.1）不放宽；详情页的输出面板同一套逻辑。**每个窗口单独限额**（0.2.3 修正）：读取带本窗口的 `clientId`（与 SSE、`presence` 同一个），每个窗口各自每秒 2 次冷日志查找，别的窗口读得多不影响这个窗口；被限流（`slate/rate-limited`）时面板保持「正在读取输出…」，1 秒后（`SB_OUTPUT_RATE_DELAY_MS`）重读，最多 5 次（`SB_OUTPUT_RATE_RETRIES`），也受上面 30 秒总上限，超过才显示「输出已不可用」。`output-unavailable`、`evidence-not-found` 等其他错误不重试。
   - 点「知道了」调 `acknowledgeReminder`（§2.11.2 第 7 条）；这一行随快照移到「已处理」下，写「✓ 你已确认 · 时:分」。失败时行内显示错误。
   - 回来摘要显示期间，没处理完的（要你看 + 在等模型）合在一起只分**一次**段（用户 2026-12-04）：回来之后的新记录在最上面、不加标题；然后「你离开后（{时长}）」；然后「更早」（区间同 §2.13）。每段内先要你看、再在等模型，各自最新的在前；某段为空就不显示它的分段线。分段线是两侧细线中间灰字（11px）。之后照旧「已处理 N」+ 已处理的行，不分段。回来摘要不显示时不分段，排序同上一条。

   | 种类 | 在等模型（标签后） | 要你看（粗体 → 常规字） | 小字：怎么自动消失 |
   |---|---|---|---|
   | 改后没重测 `stale` | 已提醒模型，等它重跑 + 命令块（没有命令时「等它重跑测试」） | 提醒 N 次模型没重跑 → 让它重跑 `<命令>` | 模型重跑这条命令 |
   | 没跑测试 `gap` | 已提醒模型，等它补跑测试或构建 | 提醒 N 次模型没补跑 → 让它补跑测试或构建 | 模型补跑测试或构建 |
   | 反复重试 `loop` | 已提醒模型，等它停下来换个做法 | 提醒 N 次模型还在重试 `<runner>` → 让它停下来换个思路 | 模型停止重试，或 `<runner>` 通过 |
   | 多个会话改同一文件 `conflict` | 已提醒模型，等它先看「<会话>」的改动 | 提醒 N 次模型还在改 <文件> → 让它先看「<会话>」的改动 | 模型不再改 <文件>，或对方停手 30 分钟 |
   | 测试又失败 `regress` | 已提醒模型，等它查 `<runner>` 为什么失败 | 提醒 N 次模型没查 → 让它确认是不是本会话改坏的 | `<runner>` 在这里重新通过 |
   | 该写交接了 `relay` | 已提醒模型，等它写交接 | 提醒 N 次模型没写交接 → 让它写一段交接 | 模型写了交接，或上下文已经折叠 |
   | 该勾清单了 `recon` | 已提醒模型，等它勾 <文件> 里做完的项 | 提醒 N 次模型没勾 → 让它勾掉做完的项 | 模型改了 <文件> |

   小字句式：在等模型「{条件}后自动消失；你在那个会话里回复，或点「知道了」，也会消掉」；要你看「{条件}，或你在那个会话里回复，都会自动消失」；收件箱里写「在会话里」。英文照同一意思（`en.js` 的 `remind.wait.*` / `lead.*` / `ask.*` / `when.*` / `hint.*`）。
   - 强度为「关闭」时只显示一行灰字「模型提醒已关闭，问题只在项目板显示（设置 › 提醒强度）。」。
   - 点某条跳到对应会话（FR-12）。
6. **近期完成 N**：收成一行按钮 `近期完成 {n}  标题 · 标题 · …`（标题部分 tertiary 单行省略）；点开显示完整行（带提醒行），再点收起。没有时隐藏。

`idle` 会话不在 `当前项目` 显示（与 `全部` 一致）。原「会话列表」里的空闲会话因此不再出现在项目板上。

#### 4.2.2 `全部`

- 顶部同样有回来摘要（算全部项目，不含清单）。
- 三个分组依次为 `需介入 (N)`、`运行中 (N)`、`近期完成 (N)`，各自可折叠，折叠状态记在 `localStorage`。空分组隐藏。需介入包含升级标记的会话。
- 行格式与 §4.3 相同（含提醒行），第 1 行标题前加 tertiary 项目名前缀：`dsh-slate · 标题`。
- 三组全空时显示一行 tertiary 文字「没有进行中的会话」/ `Nothing running`。
- `idle` 会话不在 `全部` 中显示。`全部` 不显示清单和提醒记录。

#### 4.2.3 项目背景

Phase 2 起由项目卡显示（§4.2.1 第 2 条），规则同 §3.3：只读，≤ 600 字，末尾「来自 DSH-Mem0」，没有摘要时整行隐藏。没有 `mem0Context` v1 时（Mem0 0.5.0 及以前）这一行不出现，也不留空位；README 截图不含这一行，正文只写「DSH-Mem0 提供项目背景接口后可用」（**已确认（用户 2026-12-01）**）。

#### 4.2.4 待办收件箱：就地审批与回答

「需要确认」里展开的会话行，按状态在行下方显示操作区（`border-l1` 上边线，内边距 `6px 12px 8px 30px`）：

| 状态 | 显示 | 操作 |
|---|---|---|
| `approval` | `待审批：<工具名>` + 命令或理由（等宽 12px，最多 3 行，可展开） | `允许一次` · `拒绝` · `打开会话` |
| `question` / 方案审阅 | 每个问题的标题与选项（单选为按钮组，多选为勾选框） | `提交` · `跳过` · `打开会话`。问题带自由输入、或超过 3 个问题时只给 `打开会话回答` |
| `error`（0.2.2 起三层） | ①「报错」600 + 「会话停在一次报错上，模型没有继续」；② 红色描边标签「! 报错」+ 11px 时间；报错原文放等宽块（最多折 3 行）；③ 小字「会话停在报错上，模型已经停了，Slate 没法先提醒它，所以直接交给你。这个会话开始下一轮会自动消失；不用处理就点「知道了」」 | 修复按钮组（见下） |
| `failing`（0.2.2） | 三层：①「未通过」600 + 「最后一条验证命令失败，之后没再跑通过」；② 红色描边标签「✕ exit N」+ 时间（同一轮第 2 次起加「本轮第 N 次」，取快照 `failure`，§5.3）；完整命令放等宽块（最多折 3 行，不再截成一行）；③ 小字说明为什么交给你 + 怎么自动消失：已升级时「已提醒模型 N 次（时间、时间），它没修好就收尾了，现在交给你。」，兜底路径「Slate 没能先提醒模型，所以直接交给你。」（提醒总开关或强度为关闭时「模型提醒已关闭，所以直接交给你。」），后接「命令再跑通过，或这个会话开始下一轮，会自动消失；判断是误报就点「知道了」」。只在已升级（升级原因种类为 failing，**即使状态已变成 done 或又在运行**）或兜底路径（`failingOwned` 为假：提醒关闭、failing 种类关闭、会话不能投递、本轮没经过 `turn-stopping`）时出现；Slate 在管、还没升级的不在这里（§2.7.1） | 修复按钮组（见下） |
| `interrupted` | `上次运行未结束` | `续跑`（§4.4 中断续跑）· `打开会话` |
| 升级标记 | 与提醒记录同一套三层（0.2.1）：种类 + 摘要（文件名悬停看全路径）；`↑ 要你看` 标签 + 粗体「提醒 N 次模型没补跑 →」+「让它补跑测试或构建」；小字「{条件}，或你在会话里回复，都会自动消失」 | 0.2.2：`知道了`（文字按钮，0.2.1 `acknowledgeReminder`）· `开新会话接手` · `在原会话处理`（`dispatchFixInPlace` 带该原因的 `causeId`，§5.2），主次规则同下。`开新会话接手` 只在「其他会话出问题时」设为开新会话接手、且该会话运行在当前 DSH 窗口时出现（**已确认（用户 2026-11-30）**） |

**修复按钮组（0.2.2，用户 2026-12-05；效果图 `.scratch/ack-state-spec/`，NOTES「按钮方案」）**

- **出现在哪**：`知道了` 和两个修复按钮（`在原会话修复`、`新建会话修复`）出现在**已升级的 failing 行**、**兜底路径直接进需介入的 failing 行**和**报错行**上（`sbFixTarget`）。兜底行和报错行没有「先注入」这一步，小字写明为什么直接交给你（效果图原则：「这些行同样带修复按钮，小字说明为什么直接交给你」）。**Slate 还在管、没升级的 failing 行一个按钮都没有**：它在「近期完成」里带 ✕，第 2 行 `exit N · 命令`，展开后的操作行只有 `打开会话`，Dock 不红、不计数（§2.7.1、§4.8）。
- **每行最多三个**：`知道了`（`.sl-text-btn` 文字按钮，最左）· 次要修复（`.sl-btn-sm` 描边）· 主要修复（`.sl-btn-sm.is-primary` 实心，**永远在最右**）。不默认收「⋯」。两个修复按钮需要协议为 `http:`、`https:`、`dsh-app:` 之一且宿主能派发（同 §4.4）；`知道了` 不受此限。
- **主次随会话状况对调**（`sbFixLayout`）：会话空闲且上下文没过红线 → `在原会话修复` 为主；上下文过红线（`ratioRedMin`，没有时 0.75，§4.6；没接 Strata 或没有水位按「低」）→ `新建会话修复` 为主，`在原会话修复` 描边，按钮下一行 11px 小字「上下文 {pct}%，建议新会话」；会话正在跑（`running` / `approval` / `question`）→ `在原会话修复` 置灰，小字「会话正在运行，停下后才能发到原会话」，`新建会话修复` 为主；在另一个 DSH 窗口里跑时同样置灰，小字用「这个会话在另一个 DSH 窗口里运行」。
- **同一会话既未通过又「↑ 要你看」**：上下放两块（未通过块不带小字，未通过已升级时时间后写「已提醒模型 N 次，没修好」；要你看块小字改成「命令再跑通过、{条件}，或你在会话里回复，都会自动消失；点「知道了」两件一起消掉」），只放一个 `知道了`、一个 `在原会话修复`；会多出的第四个 `开新会话接手` 收进按钮行末的「⋯」菜单。
- **`知道了`**：failing / 报错行调 `acknowledgeState`（§5.2），会话读作 idle，芯片去掉、「需要确认」计数减一；「需要确认」底部出现「已处理 N」小组，留一条灰记录（状态 glyph、会话名、「✓ 你已确认 · HH:mm」，点击打开会话），留到该会话下一轮开始，最长同「近期完成」的时间窗；「全部」视图里是「需要确认」组下压缩变灰的两行会话行。不转 done，不进「近期完成」，Dock 不闪冰蓝。
- **`在原会话修复` / `在原会话处理`**：悬停（或聚焦）400ms 后在按钮下方显示提示词预览（`dispatchFixInPlace` 带 `preview: true`，只取提示词不发送），框头「以你的身份发到这个会话，然后打开它」，框里是将发出去的原文。点击后按钮显示「已发送」并打开会话；这一行等会话开始下一轮（转运行中）自然离开「需要确认」，不另记「知道了」。发送失败按钮恢复，原位显示错误（`slate/session-busy` 显示「会话正在运行…」，`slate/session-elsewhere` 显示「这个会话在另一个 DSH 窗口里运行」）。
- **`打开会话` 按钮去掉**：收件箱里芯片下的会话行就是这个会话，点它直接打开（不展开详情）；悬停时底色 layer-2、标题下划线、时间换成「打开 ↗」，`title` 为「打开会话」。审批、回答、中断行的 `打开会话` 按钮不变。
- 已升级的 failing 行和「要你看」行同一套记号：芯片和会话行带 `↑`，会话行带第三行提醒「Slate · 测试未通过 → ↑ 提醒 N 次没修好 → 请你看一下」（行高 74px，§4.3）。兜底路径直接进来的 failing 行不带 `↑`。

- 实现：Client 在 `inject` 里加 `uiSession`，读 `ctx.uiSession.sessionStatus.getSnapshot().get(sessionId)?.pendingInteraction`（P29）。`kind: 'approval'` 调 `.answer('allowed-once' | 'rejected')`；`kind: 'question' | 'plan-review'` 调 `.answer({ answers: [{ id, selected }] })` 或 `.dismiss()`。只在 `answerable === true` 时显示作答按钮。
- **契约风险**：这些是宿主 UI 包的公开类，不是有文档的插件契约。`src/inbox.js` 做适配层：按宿主版本固定（`engines.dsh` 范围内，以 `0.2.2-rc.5` 的形状为基线），读取时校验形状；形状不符、没有 `uiSession`、会话不在本宿主（其他进程 / Headless）、`answerable` 不为真时，一律只显示 `打开会话`。适配层有单元测试（形状夹具）与实机测试（AC-33）。
- **版本固定，已确认（用户 2026-11-30）**：就地审批与回答只在 `src/inbox.js` 的 `INBOX_VERIFIED_HOSTS` 列出的宿主版本上开启（目前只有 `0.2.2-rc.5`）；其他版本一律只显示 `打开会话`。宿主升级后的放开流程：先在新版本上用 `scripts/e2e-inbox.mjs` 重跑 AC-33，全部通过后再把版本号加进列表，这个改动单独开一个 PR。
- 点击后按钮禁用并显示「处理中…」；`approval/decided` 或挂起消失后会话行自然更新；3 秒内没有变化就地显示「没有生效，请打开会话处理」。
- **禁止** Host 侧注册 `approval/request` 应答者（它会绕过用户，门禁 X18）。

### 4.3 会话行（固定 2 行，高 54px ±1px；带提醒行时 3 行，高 74px ±1px）

```
第 1 行： [glyph] 标题………………………… 分支  68%  3 分钟前
第 2 行：        待审批：npm publish --access public
提醒行：         Slate · 改后没重测 → 已重跑，通过 ✓          （可选，新方向）
```

- **提醒行**（新方向）：会话有提醒记录时，在第 2 行下方挂**只一行**、**只显示最新一条**：`Slate · <种类> → <回应或投递>`。12px tertiary，种类为 `label-secondary` / 500，「已升级给你」为 `label-primary` 粗体并带 `↑`，0.2.1 起写成「↑ 提醒 N 次模型没补跑 → 请你看一下」（出了什么事 + 请你看一下，句子同 §4.2.1 第 5 条表格的粗体部分）；`response: none` 写「○ 模型未回应」/ `○ Model didn't respond`（0.2.1 前叫「○ 未回应」，用户 2026-12-04）；左缩进与第 2 行对齐（30px），单行省略，行高 18px、上 −4px、下 6px，使带提醒行的会话行总高 74±1px。`title` 为 `HH:mm <摘要>`。完整历史只在「Slate 提醒记录」里看（§4.2.1 第 5 条）。提醒已失效且超过 1 小时、或强度为「关闭」时不显示提醒行。门禁 X15 以本节数值为准。

- **第 1 行**：
  - 状态 glyph：`running ◐`、`approval ◇`、`question ?`、`failing ✕`、`error !`、`interrupted ‖`、`done ✓`、`idle ·`；
  - 标题：14px，单行省略；
  - 分支：tertiary，等于 `main`、`master` 或处于 detached 状态时不显示。每个 cwd 每 60 秒最多跑一次 git，超时 1.5 秒；只给活跃会话和 24 小时内的会话查；
  - 水位：§4.6；
  - 相对时间：tertiary。
- **第 2 行**（12px，`label-secondary`，单行省略），按以下优先级取第一个有内容的项：
  1. `approval`：`待审批：<命令或工具名>`
  2. `error`：`报错：<message>`
  3. `failing`：`exit <code> · <命令简写>`（Slate 在管、分在近期完成的 failing 行同样如此，glyph 仍是 ✕，§2.7.1）
  4. `interrupted`：`上次运行未结束`
  5. 最近一条证据：有 `counts` 时显示 `55/55 PASS · npm test`，否则 `exit 0 · npm test`
  6. todo：`todo 3/5 · <当前项>`
  7. 进展一句
  8. 最近一条阶段里程碑：`阶段：<topic>`
  9. 以上都没有时显示 tertiary 的 `—`。这是行内空值，不属于降级占位。
- 命令简写先去掉开头连续的目录切换段（如 `cd X &&`、`cd X;`、`pushd X &&`、`Set-Location X;`、`cd A && cd B &&`），再用 `compactCommandTitle(cmd, 48)`。整条命令只有目录切换时按原文缩写。展开的「验证记录」也按同一规则去掉目录切换段。已存储的命令保留原文（用户 2026-12-05）。
- 点击整行展开详情（§4.4），同一时刻只展开一行；`Enter` / `Space` 也可以展开，并设置 `aria-expanded`。例外（0.2.2）：「需要确认」芯片展开后芯片下的那一行点击直接打开会话，不展开、不设 `aria-expanded`，悬停时时间换成「打开 ↗」（§4.2.4）。
- 悬停时右端出现 `⋯` 溢出菜单（§4.7）。键盘聚焦时同样出现。

### 4.4 展开详情

展开区位于行下方，最大高度 320px，超出部分滚动。内容通过 RPC `getSessionDetail` 按需拉取，按以下顺序排列，没有内容的小节隐藏：

1. **证据**（界面小节标题为「验证记录」/ `Checks`；「证据」只是本 SPEC 的内部术语，不出现在界面上）：最多 5 条，每条一行：`✕ exit 1 · npm test · 14:02`，后面带「查看输出」。输出用灰阶等宽字体显示在限高 240px 的滚动块里，提供「复制」和「收起」。
2. **文件改动**：`改动 4 个文件 +120 −8`，下面列出最多 5 个相对路径。
3. **待办**：todo 列表最多 8 项，用文字标出状态，不画进度条（清单细进度条的例外不适用于 todo）。
4. **阶段**：最多 3 条 Strata 折叠 topic。
5. **操作行**：
   - **0.2.2 修复行**（状态为 `error`，或有已升级的 failing 原因（状态可以已变成 done 或又在运行），或兜底路径的 `failing`（`failingOwned` 为假））：操作行就是 §4.2.4 的修复按钮组，规则完全相同：`知道了`（文字按钮，`acknowledgeState`）· 次要修复 · 主要修复（最右），主次随上下文和是否在跑对调，悬停 `在原会话修复` 看提示词预览；同一会话还有升级的其他种类、且可以 `开新会话接手` 时，它收进按钮行末的「⋯」。这一种详情**没有** `打开会话` 按钮（走行右侧「⋯」菜单里的「打开会话」，§4.3），也没有 `派发到此会话…`。已升级的 failing 详情最上面多一块「Slate 提醒」：「测试未通过 · 已提醒模型 N 次（时间、时间），没修好 → 交给你」。`新建会话修复` 的条件：协议为 `http:`、`https:`、`dsh-app:` 之一，且宿主有 `typertGateway`；有失败证据时带上它的 `evidenceId`。Slate 在管、还没升级的 failing 不是修复行，照下面的普通操作行；
   - 其余状态的操作行：
     - `打开会话`，始终显示；
     - `派发到此会话…`，仅当会话为 `idle` 或 `done`：弹出行内输入框，用户写一句任务后投递；
     - `续跑`（新方向，中断续跑），仅当会话为 `interrupted`：用户点击后经 `dispatchSession({ targetSessionId })` 向该会话投递一段固定要求（`session/prompt`，`mode: 'queue'`；会话不在内存时网关会把它恢复，P23 实测）。固定要求：「上次运行在中途断了。请先看看做到哪一步（工作区改动和最后的输出），再把没做完的做完，做完跑相关验证。」会话当前在其他进程里活跃时按钮禁用，`title` 为「这个会话在另一个 DSH 窗口里运行」。
6. **Slate 提醒**（新方向）：该会话最近 5 条提醒记录，格式同提醒记录一节。

### 4.5 悬停冻结规则

- 列表容器（`当前项目` 或 `全部` 的滚动区）在 `pointerenter`，或内部任一元素获得焦点时进入冻结：新快照先进缓冲区，不触发重渲染或重排，展开状态和菜单保持不变。
- `pointerleave` 且失去焦点后 150ms 应用最新快照。
- 行内输入期间（派发输入框、指定清单文件、问题作答获得焦点）同样冻结。
- 「更新于」文本和刷新按钮不受冻结影响。
- 点「知道了」（提醒记录和需要确认收件箱）后，比点击时更新的下一份快照立刻应用，鼠标仍在列表上也一样：这一行马上变成「✓ 你已确认 · 时间」并归到「已处理」下，标题计数和底栏同步（0.2.2 failing / 报错行的「知道了」（`acknowledgeState`）同样放行：芯片马上去掉，「需要确认」底部出现灰色「已处理」记录）。只放行这一份（3 秒内没来就作废，请求失败也作废），之后照旧按悬停冻结。
- Dock 悬停卡有自己独立的冻结（§4.8），两者互不影响：侧栏冻结时，Dock 照常更新。

### 4.6 Strata 水位显示

- 只对其他会话显示，当前会话那一行不显示。
- 门槛按会话取（2026-12-03 起，S1）：
  - **有 Strata v2 `lines()`**：从交接线 `max(0, autoFoldPct − 0.05)`（§3.2.1）开始显示纯数字（warning 色），`ratio ≥ autoFoldForcePct` 变红（error 色）。门槛随该会话的折叠线走，小窗口会更早显示。快照在该会话行上带 `ratioShowMin` / `ratioRedMin`（§5.3）。
  - **退路**：没有 v2、`lines()` 抛错、返回 `null` 或形状不对（不是 0–1 之间的数，或红线低于显示线）时，用固定门槛：`ratio < 0.65` 不显示，`≥ 0.65` warning，`≥ 0.75` error（用户 2026-12-01 定）。快照不带这两个字段，Client 也按 0.65 / 0.75 判。
  - 数字为 `Math.round(ratio * 100)`，判定门槛用 `ratio` 本身。外观（纯数字、两种颜色、位置）不随门槛来源变化。
- **不用 Strata 的 `stage`**（`tight` / `critical`）：它只按比例对固定线，不考虑窗口大小，小窗口里 Strata 已经开始折叠了它还没到 `tight`；也会跟随 Strata 的可调设置变化。
- 不画进度条（清单细进度条的例外不适用于水位），不写 `tight` / `critical` / `紧` / `危`。
- 显示的是最近一次采样（轮次结束或对账时）。Strata 之后整理了上下文、下一次采样低于阈值时，数字随之变化或消失。
- `title` 与 `aria-label` 写「上下文已用 {n}%（{时间}读取）」/ `Context {n}% (read {time})`，时间是采样时刻（快照字段 `ratioAt`），格式同 §4.2「更新于」（刚刚 / N 分钟前 / HH:mm / MM-DD），明确这不是实时值。
- 没有 Strata（`strataBudget` 不在）时完全不渲染；Strata 已联动就显示，没有单独的开关或设置项（**已确认（用户 2026-12-01）**）。

### 4.7 「存入记忆」入口

- 只放在 `done` 会话行的 `⋯` 溢出菜单里，是唯一入口。菜单项顺序：`打开会话`，然后 `存入记忆`。
- 显示条件（全部满足）：Phase 2；`mem0Context.available()` 为真；`accepts().milestone` 为真；`offerSaveToMemory` 开启；会话已归入某个真实项目（不是未归属项目）。
- 点击后调 RPC `saveMilestone`，菜单项变为「已存入」2.5 秒。同一会话的同一个 `doneAt` 只能存一次，再次打开菜单时该项显示为禁用的「已存入」。

### 4.8 Composer Dock（`conversation.composer.dock`，`order: 0`）

注册：`slots.register({ name: 'conversation.composer.dock', id: 'dsh-slate-status', order: 0, locale: 'dsh-slate.dock' }, (props) => <SlateDock sessionId={props?.sessionId} />)`。它排在 Mem0（`-1`）和 Strata（`-0.5`）之后。

**外观**：照抄 `.strata-dock` 的规则并改名为 `.slate-dock`：

```css
.slate-dock { display:inline-flex; align-items:center; gap:5px; border:0; background:transparent;
  color:var(--dsw-alias-label-tertiary); font:inherit; font-size:11px; line-height:1.5;
  padding:0 2px; cursor:pointer; white-space:nowrap; max-width:100% }
.slate-dock:hover { color:var(--dsw-alias-label-secondary) }
.slate-glyph { width:18px; height:18px; flex:none; overflow:visible; color:var(--dsw-alias-label-primary);
  transition: color .25s ease, filter .25s ease, opacity .25s ease }
.slate-glyph.is-error { color:var(--dsw-alias-state-error-primary) }
html[data-theme=dark] .slate-glyph.is-success { color:#7dd3fc; filter:drop-shadow(0 0 2px color-mix(in srgb,#7dd3fc 65%,transparent)) }
html:not([data-theme=dark]) .slate-glyph.is-success { color:#38bdf8; filter:drop-shadow(0 0 2px color-mix(in srgb,#38bdf8 65%,transparent)) }
.slate-glyph.is-unavailable { color:var(--dsw-alias-label-tertiary); opacity:.55 }
```

主题选择器沿用 Mem0 / Strata 的实际写法，以实现时核对到的为准。glyph 的静止色从原来的 `currentColor`（跟随灰字）改为前景色 `label-primary`（黑 / 白跟主题），与 Mem0、Strata 的 Dock 图标一致（D13）；短句文字仍是 `label-tertiary` 灰字。

#### 4.8.1 短句、完整句与驻留

**统计范围**：全部项目中**除当前会话以外**的会话。

**短句**：只显示优先级最高的一项，格式「数字 + 词」：

| 条件（按优先级） | 中文 | English |
|---|---|---|
| 有 `error` | `{n} 报错` | `{n} error` / `{n} errors` |
| 有 `approval` | `{n} 待审批` | `{n} to approve` |
| 有 `question` | `{n} 待回答` | `{n} to answer` |
| 有 `failing` | `{n} 未通过` | `{n} failing` |
| 有 `interrupted` | `{n} 中断` | `{n} stopped` |
| 有升级标记（新方向） | `{n} 要你看` | `{n} for you` |
| 有 `running` | `{n} 运行` | `{n} running` |
| 以上都没有 | `待命` | `Ready` |
| 快照连续 2 次取失败 | `状态不可用` | `Unavailable` |

升级标记一行排在 `interrupted` 之后、`running` 之前。会话既有需介入状态又有升级标记时，按状态计数，不重复计入「要你看」。

**Slate 在管的 `failing`（0.2.2，§2.7.1）**：`failingOwned` 且没升级的会话不计入「未通过」，也不触发驻留；已在驻留的完整句若只因它而起，Slate 接管后驻留结束。升级后按 `failing` 计红（与「有状态又有升级标记时按状态计数」一致，不另计「要你看」）。

字数约束：

- 用 Strata 的 `cjk()` 计数（`[\u3000-\u9fff\uff00-\uffef]`），中文 ≤ 12；同时按「汉字计 1、其他字符计 0.5」计总宽度，也 ≤ 12；
- 英文短句 ≤ 16 个字符；
- 短句里不出现产品名。

**完整句与 8 秒驻留**：

- 触发条件：
  - 某个需介入类别的数量增加；
  - 出现了优先级更高的类别；
  - 非当前会话从 `running` 变为 `done`。
- 数量减少或状态解除时，只静默更新短句，不触发驻留。
- 完整句可以带产品名，标题截到 16 字：

  | 情况 | 中文 | English |
  |---|---|---|
  | 报错 | `Slate · <标题> 报错了` | `Slate · <title> hit an error` |
  | 待审批 | `Slate · <标题> 等你审批` | `Slate · <title> needs approval` |
  | 未通过 | `Slate · <标题> 测试未通过` | `Slate · <title> is failing` |
  | 完成 | `Slate · <标题> 已完成` | `Slate · <title> is done` |
  | 要你看（提醒转给你） | `Slate · <标题> 要你看` | `Slate · <title> needs a look from you` |
  | 多项 | `Slate · {n} 个会话需要你` | `Slate · {n} sessions need you` |

- 默认（`dockDetails = false`）是极简收起态：底部栏平时只有短句；有新情况时显示完整句 8 秒，然后回到短句，这条提示同时收进悬停卡的「最近」列表。与 Mem0、Strata 当前版本的行为一致。
- 驻留 8 秒后回到短句。悬停或聚焦时暂停计时，离开后继续剩余时间（与 Strata 的 `startDwell`、`pauseDwell`、`resumeDwell` 语义相同）。
- 驻留期间又有新的触发时，取优先级更高的一项并重新计时 8 秒。
- `dockDetails = true` 时始终显示完整句（最近一次的触发；没有触发时显示短句对应的完整描述）。

#### 4.8.2 配色（家族三色，D13）

首页没有会话，Dock 不出现，不考虑。

| 颜色 | 何时 | 实现 |
|---|---|---|
| 前景色（黑 / 白跟主题） | 静止、运行、等你处理、问题清除后 | `label-primary` |
| 失败红 | 统计范围内有 `error` 或 `failing` 时一直保持 | `.is-error`，`state-error-primary` |
| 成功冰蓝 | 新完成后 8 秒（`flashUntil`） | `.is-success`，深 `#7dd3fc` / 浅 `#38bdf8`，带 2px 同色光晕（同 Strata） |
| 浅灰 | 状态不可用 | `.is-unavailable`，`label-tertiary`，`opacity .55` |

- **不用黄色**。「等你处理」（`approval` / `question` / `interrupted` / 要你看）不变色，靠动效与空心节点区分。
- 冰蓝只在「非当前会话 `running → done`」这一实时转变发生、且第一次看到该事件距事件发生不超过 15 秒时触发，与驻留同步。对账轮询、重连、初次加载、需介入状态的变化都**不**触发冰蓝（沿用原规则）。
- 冰蓝期间又出现 `error` / `failing`：glyph 立即变红；`flashUntil` 不清零，红色解除时若仍在 8 秒内则回到冰蓝（红优先于冰蓝）。

#### 4.8.3 动效 D「轨道本身在动」

不加粒子、不加笔画，只让 S1 自己的几何动起来。以下数值都在 glyph 的 `viewBox="0 0 32 32"` 坐标里（18px 下 1 单位 ≈ 0.56px）；轨道记为上轨 t1（宽 22）、中轨 t2（宽 14）、下轨 t3（宽 18），节点为 `circle.slate-pulse`（cx 24.5，cy 16，r 2.4），几何见 §4.10。

| 状态 / 事件 | 动作 | 时长与缓动 | 颜色 |
|---|---|---|---|
| 待命 | 静止的 S1 | — | 前景色 |
| 运行（持续） | 中轨透明度 0.72 → 0.5；一块 5 × 3.2 的亮块在中轨的 `clipPath`（x 5，y 14.4，宽 14，高 3.2，rx 1.6）内从左扫到右：`translateX` 0 → 19，0–8% 淡入、60–66% 淡出，之后到 100% 保持透明 | 3.4 s 循环，`ease-in-out`，纯 CSS `transform` | 前景色 |
| 新报错（`error` / `failing` 数量增加） | 节点向左撞两下：位移 −3，再 −1.8（第二下为第一下的 0.6 倍）；撞到底（位移超过 75%）时中轨宽 14 → 12.8 再回弹 | 540 ms，单次；每一下前 40% 撞入 `ease-in`，后 60% 回弹 `ease-out` | 红 |
| 新的等你处理（`approval` / `question` / `interrupted` / 升级标记数量增加） | 节点升起 3.4（≈ 1.9px）→ 停留 → 落回；之后节点变为**空心**（`fill: none`，`stroke: currentColor`，`stroke-width 1.5`），直到等你处理全部解除 | 1.5 s：升 35% `ease-out`，停 25%，落 40% `ease-in-out` | 前景色 |
| 会话完成（非当前会话 `running → done`） | 中轨宽 14 → 21.9 延伸到节点；后 45% 节点半径 2.4 → 1.6 并淡出，与中轨合成一整条 | 620 ms `ease-in-out` | 冰蓝 + 光晕，持续到 `flashUntil`（8 s） |
| 完成结束（`flashUntil` 到期） | 中轨收回 21.9 → 14；从 35% 起节点半径 1.6 → 2.4 带回弹（`outBack`）重新出现 | 520 ms | 回到当时的静止色 |
| 已清除（需介入数量减少到某类为 0） | 三条轨道从上到下各错开 90 ms，宽度一缩一伸（−2.4，`sin` 曲线）；若静止状态变了，节点半径从 0.7 倍弹回 1 倍（`outBack`） | 每条 420 ms，总长约 600 ms | 当前静止色 |
| 不可用 | 轨道用 mask 断成虚线（在 x ≈ 9.2 / 14.6 / 20 处各切 1.8 宽），整体浅灰 | 无动画 | 浅灰，`opacity .55` |

规则：

1. **等你处理解除后节点恢复实心**：最后一个等你处理的会话离开该状态时，节点从空心变回实心（随「已清除」动效）。
2. **有报错或等你处理标记时，运行扫光停止**：只有统计范围内没有 `error` / `failing` / 等你处理时，才播放运行扫光（中轨回到 0.72 透明度）。
3. **冰蓝按现有 `flashUntil` 计时**（§4.8 驻留规则、`src/dock-model.js`），8 秒；新事件**不**提前结束闪光（原型里任何新事件都会提前结束，以本条为准）。
4. **问题清除用纯 D**（上表「已清除」），不用候选 A 的「擦成粉笔灰」。
5. 触发条件沿用 §4.8 驻留与冰蓝的规则：对账轮询、重连、初次加载、首次看到的早于 15 秒的事件都**不**触发事件动效（报错撞击、举手、完成延伸、已清除），只直接切换到对应的静止外观。
6. 多个事件同时到达时按 报错 > 等你处理 > 完成 > 已清除 只播一个，其余直接切换到最终外观。
7. **减少动效**（`prefers-reduced-motion: reduce`）：不播放任何动画，只变色；静态形状（等你处理的空心节点、不可用的虚线）照常显示，因为它们不是动效。
8. **开销**：事件期间用短 `requestAnimationFrame`，每帧改 3–4 个 SVG 属性，最长 1.5 s；运行中只有一个 `clipPath` 内的 CSS `transform`；空闲 0 帧。没有滤镜动画和粒子。不使用 Mem0 的 ThinkingOrb，不仿 Strata 的叠盘几何。
9. 取代原「运行中动效」（节点透明度 0.4 ↔ 1、2.4 s 往复）。

#### 4.8.4 悬停卡与其他行为

**悬停卡**：

- 尺寸与样式：最小宽度 240px，最大 `min(380px, 90vw)`；样式照抄 `.strata-dock-card`；向上弹出，底部留 8px 透明桥接区，保证鼠标能移进卡片。
- 结构：
  1. 标题 `Slate · 会话` / `Slate · Sessions`；
  2. 完整句；
  3. 最近：本窗口最近的提示，最多 5 条，最新在前，每行 `HH:mm <完整句去掉「Slate · 」前缀>`（例如 `14:02 排查旧版单帧解压截断问题 测试未通过`，标题同样截到 16 字），点击跳转到对应会话。规则照抄 Strata 的 `pushRecent`：
     - 每次驻留触发都写入一条；驻留期间被更高优先级替换掉的提示也保留在列表里；
     - 只存在 Client 模块级内存（Dock 不按会话区分，所以全窗口共用一份），页面重载或 DSH 重启后清空，不落盘；
     - 不触发驻留的变化不写入：首次加载、重连时看到的早于 15 秒的事件（§2.7.3 第 5 条），以及数量减少、状态解除；
     - 列表为空时整块隐藏，不显示占位；
     - 上下各有一条 `border-l1` 细分隔线，样式照抄 `.strata-dock-card-recent`。
  4. 需介入：最多 5 行，每行 `<状态词> · <项目名> · <标题>`（升级标记的状态词为「要你看」），点击跳转到该会话（FR-12）；
  5. 一行汇总：`运行中 {n} · 近期完成 {n}`；
  6. 底部行：`打开面板`（`sidebarRight.openTabIn(currentSessionId, 'dsh-slate')`）和 `设置`（打开插件设置页，导航方式与 Strata 的 `openSettings` 相同）。
- 悬停卡打开时冻结卡片内容，离开后应用最新数据。

**其他行为**：点击 Dock 本体等同于「打开面板」。`dockEnabled = false` 时不渲染。

### 4.9 设置页（`plugins.bundle.config`）

#### 4.9.1 形态

- 照抄 Strata 设置页：`.slate-page` 最大宽度 820px，卡片圆角 12px，由分段按钮、开关和灰色说明组成。
- 页首只有两行文字，与 Strata 的 `strata-title` / `strata-sub` 相同：
  - 标题 `Slate`；
  - 一行灰色说明，zh「监控本机各工作区的会话状态与验证记录，按项目归并；发现问题时提醒正在工作的模型。」，en `Watches session status and checks across your workspaces, grouped by project, and reminds the working model when something is off.`（新方向改写，措辞可在评审时调整）。
  - 页首不放图标、插图或分隔大标题区。插件列表本身已显示图标。
- 没有 hero 区，没有渐变和图标；不显示内部键名、版本号和侧栏宽度。
- **悬浮保存条**（用户 2026-12-11，与 DSH-Mem0 的 `.mem0-savebar` 同一样式和文案）：
  - 只在有未保存的改动时，以及保存刚结束后（成功 / 失败）出现；只读时不出现。居中的圆角浮条，`position: sticky; bottom: 12px`，`role="status"`。
  - 内容：圆点（未保存为警告色，成功为成功色，失败为错误色）+ 文字 + `放弃` / `Discard`（次按钮）+ `保存设置` / `Save settings`（主按钮，保存中为 `正在保存…` / `Saving…`，此时两个按钮都禁用）。
  - 文字：`有未保存的修改` / `Unsaved changes`；失败为 `保存设置失败。` / `Could not save settings.`，改动保留，可再点保存；成功为 `已保存` / `Saved`，没有按钮，2.6 秒后消失。
  - `放弃` 把页面恢复成已保存的值，不发请求。
  - 保存条排在页面最后：滚到底时落在操作行下面，窄窗口也不遮住最后一张卡和「恢复默认」。
- 页底操作行只有 `恢复默认` / `Restore defaults`：次按钮，第一次点击变为 `确定恢复全部默认设置？`，再点一次才执行，失焦后复原；结果（`已恢复默认` / `保存设置失败。`）就地显示在按钮旁。
- 改动不会自动保存：点「保存设置」后才写入；写入后不用重启就生效（§4.9.3）。
- 注册方式：`ctx.inject(['configForms'], child => child.slots.inject('plugins.bundle.config', () => child.slots.register({ name: 'plugins.bundle.config', key: '@lightcheng/dsh-slate', locale: 'dsh-slate.settings' }, …)))`，表单条目 id 为 `dsh-slate`（即 patch 行 id）。
- 保存方式沿用 Strata：`form.mutate(ops, snapshot.revision)`；与默认值相同的字段发 `unset`，其余发 `set`。有外部改动且本地没有编辑时，跟随快照更新。

#### 4.9.2 字段

| 卡片 | 控件 | 文案（zh / en） | 键 | 取值 | 默认 |
|---|---|---|---|---|---|
| 提醒模型（新方向，排第一张卡） | 开关（卡片标题行右侧） | 提醒模型 / Remind the model | `remindEnabled` | bool | `true` |
| 提醒模型 | 4 档设置条（§4.9.4） | 提醒强度 / Reminder level | `remindLevel` | `off` `restrained` `standard` `active`，显示为 `关闭 / 克制 / 标准 / 积极`（`Off / Light / Standard / Active`），「默认」写在「标准」下方 | `standard`（用户 2026-12-03） |
| 提醒模型 | 一行说明（随档变化，§4.9.4） | 见 §4.9.4 | — | — | — |
| 提醒模型 | 叫醒设置（**只在选中积极档时显示**，用户 2026-12-03） | 一行提示：⚠ 积极档会在你不在时叫醒会话处理问题。会话会多跑很多轮，消耗明显更多的 token。/ ⚠ Active wakes sessions to deal with problems while you are away. They run many more turns and use noticeably more tokens.<br>「叫醒间隔 / Time between wakes」一行三个数字（用户 2026-12-03，没有下拉框）：第一次后隔 [30] 分钟，之后每次多隔 [30] 分钟，最长 [6] 小时 / After the first, wait [30] minutes, then [30] more minutes each time, up to [6] hours<br>紧接在叫醒间隔下面、同一组（用户 2026-12-03）：「同一会话最多叫醒 [5] 次，你给它发消息后重新计 / Wake the same session at most [5] times; resets when you message it」 | `remindWakeFirstMinutes`、`remindWakeStepMinutes`、`remindWakeMaxHours`、`remindWakeMax` | 5–720、0–720、1–24、1–50 整数 | `30`、`30`、`6`、`5` |
| 提醒模型 | 灰字说明 | zh：Slate 发现问题时，往出问题的会话末尾追加一条短提醒，并写明不是你发的。同一问题提醒到上限仍没回应，就转给你：会话出现在项目板「需要确认」里，带 ↑。没有问题时什么都不加。<br>en：When Slate spots a problem, it appends one short reminder to that session, marked as not from you. If the same problem still has no response after the limit, it is handed to you: the session shows under "Needs you" on the board, marked ↑. Nothing is added when there is no problem. | — | — | — |
| 提醒模型 | 折叠区「自定义」 | 7 个逐项开关（每项一行标题 + 一行灰字，§4.9.4）+「反复重试：同一处失败几次算」分段 `2 次 / 3 次 / 4 次` +「同一问题提醒几次后，转给你 / Hand a problem to you after reminding it」分段 `1 次 / 2 次 / 3 次` + 文字按钮「回到「{档}」预设」 | `remindTypes`（7 个布尔，未设置 = 跟随档）、`remindLoopThreshold`、`remindMaxRepeats`（未设置 = 跟随档） | — | 未设置 |
| 提醒模型 | 分段按钮（3 段） | 其他会话出问题时 / When another session has a problem：`只标在项目板` / `发给那个会话` / `开新会话接手`（`Board only` / `Send to that session` / `Start a new session`），默认项后加「（默认）」 | `otherSessionAction` | `board` `send` `spawn` | `send` |
| 提醒模型 | 分段下方一行说明（随选项变化） | 只标在项目板：不打扰那个会话，只在项目板和提醒记录里标出来。<br>发给那个会话：排队发给出问题的会话，随它下一轮送到；只有「积极」档会唤醒空闲会话。<br>开新会话接手：新开一个会话，带上问题和交接接手。<br>三项都只对本窗口里的活跃会话生效，其他会话只标在项目板。 | — | — | — |
| 提醒模型 | 灰字（被环境变量覆盖时） | 已被环境变量 DSH_SLATE_REMINDERS 覆盖 | — | — | — |
| 项目板（新方向） | 开关 | 回来时显示摘要 / Show a summary when you come back | `awaySummary` | bool | `true` |
| 项目板 | 列表（有手动指定的项目才显示） | 进度清单 / Checklist：每行 `<项目名> · <文件> › <小节>` + `清除`；清除后回到默认查找顺序。指定入口在项目板的清单提示与项目卡（§2.12.5） | 存在 v3 项目状态，不进 config | — | — |
| 项目板 | 灰字 + 文字按钮 | 进度清单只认复选框 `- [ ]` / `- [x]`，按「手动指定 → MAINTENANCE.md → PROGRESS.md → SPEC.md」查找项目根目录和 docs/。+ `恢复所有清单提示` | — | — | — |
| 刷新 | 分段按钮 | 刷新频率 / Refresh | `refreshSeconds` | `10` `30` `60` `300` `0`，显示为 `10 秒 / 30 秒 / 60 秒 / 5 分钟 / 手动` | `60` |
| 刷新 | 说明 | 审批、报错、轮次结束会立即更新；这里只决定多久核对一次全部会话。窗口不在前台时暂停。监控本身不调用模型，不占对话 Token；只有触发提醒时才往那个会话追加一条短提醒。 | — | — | — |
| 刷新 | 分段按钮 | 近期完成保留 / Keep done for | `recentDoneHours` | `2` `24` `72`，显示为 `2 小时 / 24 小时 / 3 天` | `24` |
| 底部栏 | 开关 | 在底部栏显示 / Show in status bar | `dockEnabled` | bool | `true` |
| 底部栏 | 开关 | 底部栏显示详情 / Show details in the status bar | `dockDetails` | bool | `false` |
| 底部栏 | 说明（`dockDetails` 开关下方，与 Strata、Mem0 逐字相同） | zh：打开后底部栏一直显示完整详情；关闭时只显示简短状态，新提示会先停留 8 秒，再收进悬停时的浮窗。只影响显示。立即生效。<br>en（同 Strata）：On: the status bar always shows the full details. Off: it shows a short status, and a new notice stays for 8 seconds before moving into the hover card. Display only. Applies immediately. | — | — | — |
| 联动 | 只读状态行（DSH-Strata，没有开关，**已确认（用户 2026-12-01）**） | 状态取自快照 `capabilities.family.strata`，格式「状态 · 用途」：<br>未安装 · 安装后显示每个会话的上下文用量 / Not installed · install it to show each session's context usage<br>已安装 · 上下文用量等 Strata 更新后自动显示 / Installed · context usage appears once Strata is updated<br>已联动 · 看板显示每个会话的上下文用量 / Linked · the board shows each session's context usage<br>按 `detail` 另挑的句子（**已确认（用户 2026-12-03）**）：<br>已联动 v2（v3 起同样） · 看板显示每个会话的上下文用量，快到折叠线时提醒写交接 / Linked · the board shows each session's context usage, and sessions are reminded to write a hand-off before they fold<br>已安装 new · 这版 Slate 读不了新版 Strata，更新 Slate 后自动显示 / Installed · this Slate can't read the newer Strata; update Slate to show context usage<br>已安装 error · 暂时读不到 Strata，下次刷新再试 / Installed · Strata could not be read; it is checked again on the next refresh | — | — | — |
| 联动 | 只读状态行（DSH-Mem0，没有开关，**已确认（用户 2026-12-01）**） | 状态取自 `capabilities.family.mem0`：<br>未安装 · 安装后显示项目背景 / Not installed · install it to show the project background<br>已安装 · 项目背景等 Mem0 更新后自动显示 / Installed · the project background appears once Mem0 is updated<br>已联动 · 看板显示项目背景 / Linked · the board shows the project background<br>按 `detail` 另挑的句子（**已确认（用户 2026-12-03）**）：<br>已安装 off · Mem0 关着或不是按项目分区的本地存储，不显示项目背景 / Installed · Mem0 is off or not on per-project local storage, so no project background<br>已安装 new · 这版 Slate 读不了新版 Mem0，更新 Slate 后自动显示 / Installed · this Slate can't read the newer Mem0; update Slate to show the project background<br>已安装 error · 暂时读不到 Mem0，下次刷新再试 / Installed · Mem0 could not be read; it is checked again on the next refresh<br>「存入记忆」接上（Phase 2）后再加已联动的第二句，现在不加 | — | — | — |
| （不上界面） | — | 允许把完成的会话存入记忆 | `offerSaveToMemory` | bool | `true` |

「联动」卡片只展示家族状态，检测到就自动联动，没装不影响单独使用（**已确认（用户 2026-12-01）**）：

```
联动
DSH-Strata   已联动 · 看板显示每个会话的上下文用量
DSH-Mem0     已安装 · 项目背景等 Mem0 更新后自动显示
```

`family` 每项只有三种取值（**已确认（用户 2026-12-01）**）：`absent`（未安装：`loader` 里没有这个包、在 DSH 里停用了，或读不到 `loader`）、`installed`（已安装：`loader` 里有且没停用，但还没有契约服务，比如 Mem0 0.5.0 没有 `mem0Context` v1）、`linked`（已联动：契约服务在，`strataBudget` v1 起或 `mem0Context` v1 起，更新的版本按 §3.1 第 5 条）。看板只看是否已联动：`capabilities.strata` 为真就显示上下文用量，`mem0Context` 为真就显示项目背景。原来的 `showContextLevel`、`showProjectBackground` 两个设置项已删除（**已确认（用户 2026-12-01）**）。`mem0Milestone`（存入记忆）本阶段恒为 `false`，不加行；以后接上时扩展 DSH-Mem0 那一行的用途说明，不加开关。

快照里每项是 `{ state, detail }`（三边联动规格 §1、§5，**已确认（用户 2026-12-03）**）：`state` 是上面三种取值；`detail` 在 `linked` 时是契约版本 `v1` / `v2`，在 `installed` 时是 `old` / `new` / `off` / `error`（含义见 §3.1 第 3 条），`absent` 没有。界面上状态词不变，只按 `state` + `detail` 换后半句；表里没列的组合用该状态的基本句（已联动 v1、已安装 old、未安装）。设置页也认旧宿主发来的纯字符串（`'linked'` 等），按基本句显示。Strata v1 时不加「更新后还能提醒写交接」之类的尾巴；Slate 这次不加「复制诊断」，`detail` 先算好留着。状态词靠字重区分：「已联动」`label-primary` 600，「已安装」「未安装」`label-secondary` 500，不用颜色。

卡片顺序：提醒模型 → 项目板 → 刷新 → 底部栏 → 联动。「旧版记录」卡片已去掉（§2.9.4，**已确认（用户 2026-11-30）**）。「刷新」卡说明里的 `Token` 和积极档叫醒提示是全插件界面仅有的两处提及（X4 白名单键 `settings.refreshHint`、`settings.wake.warn`；后者是用户 2026-12-03 给的原文）。

#### 4.9.3 `cordis.patch.yml`

```yaml
- insert:
    - id: dsh-slate
      name: '@lightcheng/dsh-slate'
      config:
        refreshSeconds: 60
        recentDoneHours: 24
        dockEnabled: true
        dockDetails: false
        offerSaveToMemory: true
        remindEnabled: true          # 新方向
        remindLevel: standard        # 新方向：off | restrained | standard | active（2026-12-03 起默认标准）
        otherSessionAction: send     # 新方向：board | send | spawn
        awaySummary: true            # 新方向
        remindWakeFirstMinutes: 30   # 积极档：第一次叫醒后隔几分钟，5–720（2026-12-03）
        remindWakeStepMinutes: 30    # 之后每次多隔几分钟，0–720（0 = 固定间隔）
        remindWakeMaxHours: 6        # 两次叫醒最长隔几小时，1–24
        remindWakeMax: 5             # 每个会话最多叫醒次数，1–50
```

- `remindTypes`、`remindLoopThreshold`、`remindMaxRepeats` 默认不写（跟随档），只有用户自定义后才出现；保存时与所选档预设相同的字段发 `unset`。
- Config schema 放在 `lib/config.js`，用 schemastery 定义。`index.js` 动态导入它；导入失败时回退到默认值，插件照常加载（与 Strata `gate.js:11-15` 相同）。
- 热生效：Host 监听 `loader/volatile-update` 后重新读取 `config`（用 `unwrapConfig` 处理 volatile 引用），重排定时器，并把 `settings` 写进下一份快照。Client 不读 `configForms`，Dock 和侧栏只从快照取设置。期望保存后 1 秒内生效，不用重启。
- P16 实测：`configEditor.edit()`（设置页保存走同一服务）后，本插件收到 `loader/volatile-update`（`paths = [[]]`），新值已写入 profile；但函数式插件的 `config` 对象未见新值。M4 照抄 Strata 的写法（class + `static Config` + `.volatile()`，回调里重读 `config`），并加实机断言；验证不过就在保存后显示「重启 DSH 后生效」。

#### 4.9.4 提醒强度设置条（新方向）

自己实现，样式参考 Dissolve 的 ProgressSteps，全部用宿主 token：

- 结构：`role="radiogroup"`，4 个 `role="radio"` 的档位按钮，等距分布在一条横轨上；容器内边距 `4px 28px 0`，高 58px。
- 横轨：`top 8px`、高 2px、圆角 1px，底色 `border-l2`；已走过的部分（从左端到当前档）为 `label-primary`。
- 档位圆点 20px，`border 1.5px border-l2`，底色 `bg-layer-1`：
  - 已走过的档：实心 `label-primary`，中间 11px 的对勾（`bg-layer-1` 色）；
  - **当前档**：实心 `label-primary` + 中心 6px 小空心点（`bg-layer-1`）+ 浅光晕 `box-shadow: 0 0 0 5px color-mix(in srgb, label-primary 12%, transparent)`，不画双圈；
  - 未到的档：空心。悬停边框变 `border-l3`；键盘焦点 `outline 2px border-l3`，偏移 3px。
- 档名在圆点下方 7px，12px：当前档 `label-primary` / 600，已走过 `label-secondary`，未到 `label-tertiary`。「默认」写在「标准」档名下方（2026-12-03 起），11px tertiary。
- 切换动效：填充从旧档走到新档，时长 `340 + 180 × 跨过的档数` ms，三次 `ease-in-out`；走动时填充末端拖 2–3 个 2px 小颗粒，380–640 ms 淡出（Dissolve 风格）。到达后当前档圆点出现小空心点与光晕。减少动效时直接跳到目标档，没有颗粒。
- 键盘：左右方向键切换相邻档，`Home` / `End` 到两端；只有当前档 `tabIndex = 0`。
- 设置条下方一行说明（12px，档名加粗）：

| 档 | zh | en |
|---|---|---|
| 关闭 | **关闭**：不提醒模型，问题只在项目板显示。 | **Off**: no reminders; problems only show on the board. |
| 克制 | **克制**：遇到这几种情况会提醒模型：改了代码没测；测过之后又改了；反复失败、在反复重试；和别的会话改了同一个文件；原来测过的东西又失败了。模型说「完成」之前如果发现还没测，会先拦下来提醒一次。不会打扰已经停下的会话。同一件事最多提醒 2 次。 | **Light**: Reminds the model in these cases: code changed but not tested; changed again after testing; failing again and again, going in circles; the same file changed by another session; something that passed before fails again. If the model is about to say it's done without testing, it is stopped and reminded once first. Sessions that have already stopped are left alone. At most 2 reminders per problem. |
| 标准 | **标准（默认）**：包括克制的全部。另外，做完时会提醒把 PROGRESS.md 这类清单里的项勾掉；上下文快满时会提醒先写交接（需要装 Strata）。会话运行中发现问题，马上提醒。同一件事最多提醒 2 次。 | **Standard (default)**: Everything in Light. Also, when the work is done, it reminds the model to tick finished items in a checklist such as PROGRESS.md; when the context is nearly full, it reminds it to write a hand-off first (needs Strata). Problems found while a session is running are reminded right away. At most 2 reminders per problem. |
| 积极 | **积极**：包括标准的全部。另外，会话停下以后才发现的问题，会叫醒它来处理。反复重试 2 次就提醒。同一件事最多提醒 3 次。 | **Active**: Everything in Standard. Also, a problem found after a session has stopped wakes it up to deal with it. Retrying over and over is flagged after 2 failures. At most 3 reminders per problem. |
| 自定义 | **自定义**（基于{档}）：{开启的种类}· 反复重试 {n} 次 · 最多 {m} 次。 | **Custom** (from {level}): {types} · retries after {n} · at most {m}. |

- 逐项开关 0.2.2 起为 8 个（测试未通过排第一）。三档说明的文字由界面任务（B）核对是否要补测试未通过。
- 三档说明是用户 2026-12-03 给的原文，每档一句，不随 `strataBudget` v2 变化；没有 v2 时自定义列表里不出现「该写交接了」。
- 选中积极档时，说明下方出现叫醒设置（§4.9.2）；克制、标准不显示提示和这两项。
- **已确认（用户 2026-11-30）**：「提醒模型」总开关关闭时，卡片下方的控件（强度条、说明、自定义、「其他会话出问题时」）变灰并且不可操作（强度条 `aria-disabled`），所选的档与自定义保留，重新打开即恢复。
- **已确认（用户 2026-11-30）**：强度选「关闭」档时，「自定义」展开后只剩一行灰字「「关闭」档不提醒模型；选一个档后才能逐项调整。」/「Off sends no reminders; pick a level to adjust each kind.」，不显示逐项开关。
- 逐项开关的一行灰字：

| 种类 | zh | en |
|---|---|---|
| 测试未通过（0.2.2） | 验证失败了还没再通过，就要结束 | A check failed and the turn is ending before it passes again |
| 改后没重测 | 验证通过后又改了代码，还在用改动前的结果 | Code changed after a check passed, and the old result is still being relied on |
| 没跑测试 | 改了代码，没跑验证就要结束 | Code changed and the turn is ending without a check |
| 反复重试 | 同一条验证换了参数仍失败，或连续几轮都失败 | The same check keeps failing with new arguments, or across turns |
| 多个会话改同一文件 | 另一个会话也在改同一个文件 | Another session is editing the same file |
| 测试又失败 | 别的会话里通过的验证，这里失败了 | A check that passed in another session fails here |
| 该写交接了 | 上下文快到 Strata 的折叠线时，提醒写交接 | Context is near Strata's fold line; ask for a hand-off |
| 该勾清单了 | 验证通过收尾时，提醒勾选清单 | Checks passed at the end of a turn; ask to tick the checklist |

### 4.10 图标（S1 · 刻度轨道）

- **64×64 卡片图标**（`plugin/icon.svg`，并导出 `icon.png` 与 `assets/icon-{light,dark}.png`）：
  - 底卡为冰白渐变 `#ffffff → #dbeafe`，圆角与 Mem0、Strata 一致；
  - 图形为深石板墨色渐变 `#0f172a → #1e3a5f`；
  - 构图：三条透明度递增的横向轨道，加一个右侧脉搏节点。
- **18px Dock 与 Tab glyph**（单色，`fill="currentColor"`）：

```svg
<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
  <rect x="5" y="7"    width="22" height="3.2" rx="1.6" opacity="0.34"/>
  <rect x="5" y="14.4" width="14" height="3.2" rx="1.6" opacity="0.72"/>
  <circle class="slate-pulse" cx="24.5" cy="16" r="2.4"/>
  <rect x="5" y="21.8" width="18" height="3.2" rx="1.6"/>
</svg>
```

- 64×64 卡片图标的定稿几何（与 Mem0、Strata 同一底卡与墨色渐变，`rx="15"`）：

```svg
<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dbeafe"/>
    </linearGradient>
    <linearGradient id="ink" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#1e3a5f"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#bg)"/>
  <g fill="url(#ink)">
    <rect x="14" y="16"   width="36" height="5.6" rx="2.8" opacity="0.30"/>
    <rect x="14" y="29.2" width="24" height="5.6" rx="2.8" opacity="0.65"/>
    <circle cx="46.5" cy="32" r="3.4"/>
    <rect x="14" y="42.4" width="30" height="5.6" rx="2.8"/>
  </g>
</svg>
```

- 以上两段 SVG 即定稿几何，不再引用任何外部原型文件。`assets/tab-icon-{light,dark}.png` 由 18px glyph 生成。
- `package.json` 的 `files` 加入 `icon.svg`，`exports["./icon"]` 保持指向 PNG。

### 4.11 双语文案硬约束

1. 中英词典键集 100% 一致，占位符一致，由 `verify.mjs` 校验。
2. 语言探测顺序沿用：`localStorage('dsh-slate:locale')` → `ctx.locale` → `<html lang>` → `navigator.language` → `zh`。侧栏不再放语言切换按钮，跟随宿主语言。
3. 只用白话状态词，不出现实现术语：`状态机`、`对账`、`投影`、`快照`、`指纹`、`证据`、`Token`（设置页那一处说明除外）、`SSE`、`RPC`。证据一律称「验证记录」/ `Checks`。
4. 短句中的数字放在前面（`2 运行`），不加句号。
5. 英文单复数：`1 error` / `2 errors`。
6. 主体界面不出现产品名「Slate」，只用于 Dock 完整句、悬停卡标题，以及新方向的「Slate 提醒记录」标题与会话行的提醒行前缀 `Slate · `（用来说明这是 Slate 发的提醒，不是模型或用户说的）。
7. 时间格式统一使用 §4.2 头部的规则。
8. 提醒正文（§2.11.7）发给模型，不在主体界面原样显示；界面只显示种类名和摘要。

### 4.12 反模式清单（防回归门禁）

静态门禁由 `scripts/verify.mjs` 扫描 `index.js`、`src/`、`lib/`、`locale/` 和构建产物；运行时门禁由 `test:ui-stress` 执行。

| 编号 | 禁止项 | 检测方式 |
|---|---|---|
| X1 | 出现 `project_progress_report` / `project_progress_get` 字样 | 静态 |
| X2 | 调用 `tools.register`、`systemPrompt`、`system-prompt/assemble`；`followup(` / `steer(` / `.inject(` / `agent/pre-step` / `tools/post-execute` / `agent/turn-stopping` 出现在 `src/remind/deliver.js` 以外；`additionalContexts` 出现在任何文件（2026-11-30 起，含 `deliver.js`）；任何文件里出现 `send(` 配 `'next-turn'`；`steer(` 出现在任何地方（新方向只允许 `inject` 与积极档的 `followup`）。2026-12-03 起门槛不变；新加的 `agent/status` / `agent/disposed` / `session/disposed` 监听也只写在 `deliver.js` 里 | 静态 |
| X3 | `session/prompt` 出现在 `src/dispatch.js` 以外的文件 | 静态 |
| X4 | 界面文案含 `0 Token`、`零 Token`、`Token`（设置页说明键除外）、`tight`、`critical`、`紧`、`危`、`自动状态机`、`本日省`、`已省`、`倒计时` | 静态（词典）+ 运行时（DOM 文本） |
| X5 | `#7dd3fc` / `#38bdf8` 出现在 `.slate-glyph.is-success` 以外；任何其他蓝色、绿色色值 | 静态（CSS）+ 运行时（computed color 扫描主体） |
| X6 | `word-break: break-all` | 静态 + 运行时 |
| X7 | 进度条：`<progress>`、`role="progressbar"`、宽度按百分比变化的条形元素。**唯一例外**：清单进度行的 `.slate-ck-bar`（2px，`role="img"`，§2.12.3），白名单写死这一个选择器，且它只能出现在项目卡的清单进度行里；会话行、待办、水位、Dock、设置页里出现任何条形进度元素都算违规 | 静态 + 运行时 |
| X8 | 注册左侧导航或独立大页，或使用 `conversation.message*` / 会话头部插槽 | 静态 |
| X9 | 「标为已看」类按钮 | 词典键扫描 |
| X10 | Dock 有边框或背景色、加粗产品名、彩色图标块；短句含 `Slate`；中文超过 12 汉字宽、英文超过 16 字符 | 运行时 + 单元测试 |
| X11 | 设置页有 hero、渐变、页首图标、显示内部键名或版本号、有宽度设置 | 运行时 |
| X12 | Strata 或 Mem0 不存在时出现 `—` / `0%` / `未安装` 占位（设置页那一行灰字除外） | 运行时（降级用例） |
| X13 | 当前会话那一行显示上下文 % | 运行时 |
| X14 | 悬停期间列表 DOM 发生变化 | 运行时 |
| X15 | 会话行不是 2 行（行高 54±1px），也不是 2 行 + 1 行提醒（行高 74±1px）；提醒行多于 1 行 | 运行时 |
| X16 | 提醒正文第一行不是固定声明；单条超过 120 token；含绝对路径；`source.kind` 不是 `dsh-slate` 或 `form` 不是 `notice` | 单元测试（全部模板 × 中英 × 最长占位） |
| X17 | Dock 出现黄色（`state-warn-*`）或红 / 冰蓝 / 前景色 / 浅灰以外的颜色 | 静态（`dock.css`）+ 运行时 |
| X18 | Host 侧注册 `approval/request` 监听器（会绕过用户） | 静态 |
| X19 | Slate 写项目文件：`fs` 写入类调用的目标不在 `${DSH_HOME}/storages/dsh-slate/` 下 | 静态（写入调用只允许出现在 `src/store.js`、`src/remind/store.js`）+ 单元测试 |
| X20 | 读取宿主内部接口 `ctx.get('compaction')`、`strataLayer`、`foldLines` | 静态 |
| X21 | 同一步出现两条插件 `notice`（Slate 与 Strata 同步） | 单元测试 + T12 |

---

## 5. 通信、安全与性能约束

### 5.1 认证通道

- RPC 地址为 `POST api/dsh-slate/rpc`，SSE 地址为 `GET api/dsh-slate/events?clientId=<uuid>`。两者都通过 `ctx.connection.fetch.register` 注册，复用宿主 `/api` 的 `BrowserAuth`、Host / Origin 防护和 `owner` Peer 校验；未认证请求返回 401。
- Client 一律用相对路径，同时兼容 `/` 和 `/dsh/` 反向代理子路径（反代时 `dsh web` 需要带 `--trusted-host`）。
- 识别为在线宿主的协议：`http:`、`https:`、`dsh-app:`。
- SSE 正常时前端不轮询；断线时按 `3s → 6s → 12s` 退避，轮询 `getSnapshot`；页面隐藏时暂停轮询。
- **一个 Client 窗口只建一条 SSE**：Dock 和侧栏共用模块级 store。
- 每个 RPC 处理都会校验：`sessionId` 必须在索引中且未被过滤；`projectId` 必须在索引中。客户端不能传路径。
- **受控例外 `resolveProject`**：侧栏挂在空白草稿上时，该会话按 §2.5.3 不进索引，`当前项目` 无从得出。`resolveProject` 只接受**本进程 `ctx.sessions` 里的活跃会话**；subagent、机器维护会话、已归档和不存在的 id 一律返回 `slate/session-not-found`；只返回 `{ projectId, name, kind }`，不返回路径和会话内容。解析出的项目以 0 会话留在快照里（≤ 32 个，30 分钟），以便显示该项目的清单与提示（新方向；原用途「设定目标」已随目标退场取消）。

### 5.2 RPC 端点

| 端点 | 入参 | 返回 | 说明 |
|---|---|---|---|
| `getSnapshot` | `{}` | Snapshot | 轮询兜底 |
| `getSessionDetail` | `{ sessionId }` | `{ evidence[], changes?, todo?, folds[], lastReply? }` | 展开详情 |
| `getEvidenceOutput` | `{ sessionId, evidenceId, clientId? }` | `{ content, bytes, truncated }` | 先查内存环形缓冲，再查会话证据（从冷日志定位 `callId` 对应的 `tool/result`），最后按证据 id 在冷日志里往前找（0.2.3，§2.5.4「按需历史查找」）。≤ 64 KiB，脱敏（§5.6，含宿主临时文件路径）。错误码：日志里确实没有这个 id → `slate/evidence-not-found`；超出 §2.5.4 上限、日志不可读 → `slate/output-unavailable`；查找过于频繁 → `slate/rate-limited`（0.2.3 修正，单列一个码，客户端只重试它；旧客户端把未知码当不可用，行为同前）。防反复解码：同一 `(sessionId, evidenceId)` 的「没找到」缓存 10 分钟；每个 Client（按 `clientId`，没带的共用一份）每秒最多 2 次冷日志查找；Slate 界面总是带本窗口的 `clientId`。宿主单条 bash 结果上限约 49 KB，64 KiB 是防御性上限。只有这个端点会按 id 查日志，`dispatchFix` 等其他端点仍只认会话证据 |
| `resolveProject` | `{ sessionId }` | `{ projectId, name, kind }` | 受控例外（§5.1）：只解析本进程的活跃会话，供挂在空白草稿上的侧栏定位 `当前项目` |
| `refresh` | `{ clientId }` | `{ accepted }` | 每个 Client 3 秒内最多一次 |
| `presence` | `{ clientId, visible }` | `{}` | 驱动定时对账的暂停与恢复 |
| ~~`setGoal`~~ / ~~`clearGoal`~~ | — | — | 新方向删除（§2.9.6），调用返回 `slate/unknown-endpoint` |
| `setChecklistSource` | `{ projectId, file, section?, revision }` | Snapshot 片段 | 新方向。`file` 为项目相对路径，必须解析到项目根目录或 `docs/` 下已存在的 `.md` 文件（拒绝 `..`、绝对路径、软链接逃逸）；加锁写入 v3 `checklist`，`revision` 乐观校验 |
| `clearChecklistSource` | `{ projectId, revision }` | 同上 | 新方向。回到默认查找顺序 |
| `setChecklistHint` | `{ projectId, kind, action: 'shown' \| 'off' \| 'resetAll' }` | 同上 | 新方向。记录清单提示已显示 / 不再提示 / 恢复全部 |
| `getChecklist` | `{ projectId }` | `{ file, section, items: [{ index, text, done, dispatched }], truncated }` | 新方向。「展开全部」时取全量（≤ 2000 条）；只读 |
| `askChecklist` | `{ projectId, sessionId, kind: 'create' \| 'organize' }` | `{ delivery: 'prompted' \| 'queued' \| 'board' \| 'spawned', sessionId? }` | 新方向（§2.12.5）。`sessionId` 必须是侧栏所在、属于该项目的会话；文本是固定要求，客户端不能传正文 |
| `getReminderLog` | `{ projectId, before?, limit? }` | `{ entries[], more }` | 新方向。提醒记录分页（快照只带最近 50 条）。`entries[]` 与快照 `reminderLog[]` 同形，0.2.3 起可带 `evidenceId`（只加字段，§5.3），提醒记录的「查看输出」用它和这条记录的 `sessionId` 调 `getEvidenceOutput` |
| `spawnTakeover` | `{ sessionId, causeId }` | `{ sessionId }` | 新方向（§2.11.5「开新会话接手」）。只接受本进程活跃会话、且该原因已升级或设置为 `spawn`；简报由 Host 生成，客户端不能传正文 |
| `acknowledgeReminder` | `{ sessionId, causeId }` | `{ acknowledged, escalated }` | 0.2.1「知道了」（§2.11.2 第 7 条）。`sessionId` 须在索引里（不要求在本窗口打开），`causeId` 为 `c` + 16 位十六进制。原因还开着（待回应或已升级，含重启后只在记录里的升级）时关闭为 `acknowledged` 并返回 `acknowledged: true`；已回应、已失效的原因不改，返回 `false`。`escalated` 是处理后会话是否仍带升级标记 |
| `acknowledgeState` | `{ sessionId }` | `{ acknowledged: true, state, escalated }` | 0.2.2 failing / 报错行的「知道了」（用户 2026-12-05，§4.2.4）。只传 id。`sessionId` 须在索引里，否则 `slate/session-not-found`（缺省或超长为 `slate/invalid-params`）；提醒引擎没加载时 `slate/unavailable`。会话的状态（不计已有的确认）为 `failing` 或 `error` 时记一条状态确认 `{ state, stateAt, at, projectId }`：`stateAt` 是被确认的那次状态的时刻，写进 `v3/state/remind/acks.json`（`{ version: 1, sessions: { [sessionId]: ack } }`，加锁原子写，最多 500 条、最多保留 7 天，重启后读回）。确认生效期间（会话还停在同一个状态、`stateAt` 不变）会话读作 `idle`：不在「需要确认」、不计数、Dock 不红，快照带 `ackedState` / `ackedAt`（§5.3）；会话下一轮开始（`turn/start`）或状态变了就失效并从 `acks.json` 删掉，所以下一轮的新失败照常出现，同一次失败从日志重放不会再冒。同一次点击把这个会话所有已升级的原因（含重启后只在记录里的升级）记为 `acknowledged`：`failing` 原因像回复一样关闭、会**重新武装**（它的 runner 再通过后，之后的新失败会开新一轮提醒），提醒记录这一条带 `rearm: true`，重启读回时照样重新武装；其他种类照旧永久关闭（同 `acknowledgeReminder`）。也接受状态已经变了、只剩已升级 failing 原因的会话（只关原因）。Slate 在管、还没升级的 failing（`failingOwned` 为真）返回 `slate/cause-not-found`；既没有可确认的状态也没有可关的原因也返回 `slate/cause-not-found`。返回的 `state` 是处理后的有效状态，`escalated` 是处理后会话是否仍带升级标记 |
| `dispatchFixInPlace` | `{ sessionId, causeId?, locale?, preview? }` | 发送：`{ sessionId, replied, escalated }`；`preview: true`：`{ sessionId, prompt }` | 0.2.2「在原会话修复」/「在原会话处理」（用户 2026-12-05，E6）。`causeId`（`c` + 16 位十六进制，格式不对为 `slate/invalid-params`）须是这个会话**任意种类**的已升级原因（含重启后 7 天内只在记录里的升级），否则 `slate/cause-not-found`：`failing` 原因生成修复提示词，其他种类（`stale` / `gap` / `loop` / `regress` / `conflict` / `relay` / `recon`）生成「在原会话处理」提示词（说明这条提醒是什么、已经指出过几次，再给步骤；`gap` 带上这个会话最近跑过的验证命令；指向一条具体命令的种类要求补跑那条命令）。不传 `causeId` 时只接受：会话状态为 `error`，或 `failing` 且不是 Slate 在管（兜底路径）或已升级。宿主不能派发时 `slate/dispatch-unavailable`；没有工作区时 `slate/invalid-workspace`。**`preview: true`**：只生成并返回提示词（经 §5.6 脱敏），不发送、不检查会话是否在跑、不改任何原因，供悬停预览。发送时：会话正在跑（本轮未结束，或 `running` / `approval` / `question`）返回 `slate/session-busy`；在其他进程里活跃返回 `slate/session-elsewhere`。提示词由 Host 生成（失败命令、exit、时间、第几次、输出末尾 ≤ 15 行 / 1200 字，经 §5.6 脱敏；升级时写明已提醒过几次；报错写报错原文和时间），客户端不能传正文；按会话语言写，没有时用客户端 `locale`。**合并 gap / stale**：只在修 failing（带 failing `causeId`，或不带 `causeId` 且会话是 failing）时做，这个会话已升级的 `gap` / `stale` 原因一起处理：failing 提示词第 3 步后加一句「这条命令覆盖了你改的 {文件}；前面提醒过 N 次没补跑测试，这次一起补上。」（文件取第一条 gap / stale 原因，最多列 3 个；没有文件时只说提醒过几次），发送后这些原因和 failing 原因一样记为 `replied`；带其他种类 `causeId` 时不合并。报错行（不带 `causeId`、会话是 error）的在原会话修复只处理报错：提示词不提 gap / stale，这些原因保持升级，不记 `replied`。经 `session/prompt`（`mode: 'queue'`，`requestId` 前缀 `slate-fixhere`）投给原会话。这是用户点击后的派发（§2.11.2 第 8 条），算用户回应：原因经 `closeByUser` 写 `replied`；`replied` 为真表示至少关了一个原因，`escalated` 是处理后会话是否仍带升级标记 |
| `dispatchFix` | `{ sessionId, evidenceId? }` | `{ sessionId }` | 在同一工作区新建会话（优先传 `workspaceId`，没有再传 `cwd`，两者互斥），投递修复提示词 |
| `dispatchSession` | `{ projectId, brief, targetSessionId?, checklistItem?, resume? }` | `{ sessionId, reused }` | 投递到新会话，或投递到同项目内未归档的 `idle` / `done` / `interrupted` 会话。`brief` ≤ 2000 字。新方向：`checklistItem: { file, index, textHash }` 用于「从清单派发」（标题设为条目文字，记录到 `lineage.json`）；`resume: true` 用于「中断续跑」（只接受 `interrupted` 会话，文本用固定要求，忽略 `brief`） |
| `saveMilestone` | `{ sessionId }` | `{ emitted }` | Phase 2；对 `(sessionId, doneAt)` 幂等 |

就地审批 / 回答走 Client 的 `uiSession`（§4.2.4），**没有**对应的 RPC。

错误统一返回 `{ ok: false, error: { code: 'slate/…', message } }`，`message` 走 i18n。本地 0.2 的旧端点（`getState`、`updateGoal`、`createTask` 等）全部删除；调用时返回 `slate/unknown-endpoint`。

### 5.3 快照 schema（SSE 事件 `snapshot`）

```jsonc
{
  "v": 3, "revision": 1287, "reconciledAt": "ISO", "eventAt": "ISO", "userActedAt": "ISO",   // §2.13 第 3 条，Host 启动后用户还没操作过时为 null
  "settings": { "refreshSeconds": 60, "recentDoneHours": 24, "dockEnabled": true, "dockDetails": false,
                "offerSaveToMemory": true,
                // 新方向：remind 为生效值（已合并档、自定义与环境变量）
                "remind": { "enabled": true, "level": "restrained", "custom": false, "envOverride": null,
                            "types": { "failing": true, "stale": true, "gap": true, "loop": true, "conflict": true,
                                       "regress": false, "relay": false, "recon": false },
                            "loopThreshold": 3, "maxRepeats": 2 },
                "otherSessionAction": "send", "awaySummary": true },
  "capabilities": { "strata": true, "strataLines": false, "mem0Context": false, "mem0Milestone": false,
                    "family": { "strata": { "state": "linked", "detail": "v1" },
                                "mem0": { "state": "installed", "detail": "old" } },   // 设置页「联动」卡片（§4.9.2）
                    "coldHistory": true, "dispatch": true, "remind": true },
  "projects": [{ "projectId": "p…", "name": "dsh-slate", "kind": "git", "branch": "main", "sessionCount": 11,
                 "background": null,
                 "counts": { "attention": 1, "running": 2, "done": 3 },
                 // 新方向：清单（§2.12）。不含已删除的 goal
                 "checklist": { "status": "ok", "file": "PROGRESS.md", "section": null, "manual": false,
                                "done": 12, "total": 30, "next": 13,
                                "window": [{ "index": 11, "text": "…", "done": true, "dispatched": false }],
                                "hint": null, "truncated": false },
                 //   status ∈ ok / nofile / nobox / nosection / off；hint 为待显示的提示种类或 null
                 "reminderLog": [{ "at": "ISO", "sessionId": "ses_…", "kind": "stale", "summary": "…",
                                   "attempt": 1, "delivery": "delivered", "response": "ok",
                                   "responseText": "已重跑，通过 ✓",
                                   "evidenceId": "e0123456789abcdef" }] }],   // 最近 50 条；evidenceId 0.2.3，可缺
  "sessions": [{ "id": "ses_…", "projectId": "p…", "title": "…", "branch": "feat/x",
                 "state": "approval", "stateAt": "ISO", "lastActivityAt": "ISO", "live": true,
                 "line2": { "kind": "approval", "text": "npm publish --access public" },
                 "ratio": 0.68, "ratioAt": "ISO", "ratioShowMin": 0.45, "ratioRedMin": 0.6,   // 后两个只在有 v2 lines() 时出现（§4.6）
                 "doneAt": null, "milestoneSaved": false,
                 // 新方向
                 "escalated": false, "verified": true, "takenOverBy": null,
                 "failingOwned": false,   // 0.2.2：state 为 failing 且由 Slate 在管（拦截过、没升级），§2.7.1
                 // 0.2.2：失败的那条验证（state 为 failing，或已升级且最新提醒是 failing）
                 "failure": { "command": "npm test -- auth", "exitCode": 1, "at": "ISO", "nth": 2 },
                 // 0.2.2：用户点过「知道了」的 failing / error（此时 state 为 idle）
                 "ackedState": "failing", "ackedAt": "ISO",
                 "reminder": { "at": "ISO", "kind": "stale", "delivery": "delivered", "response": "ok",
                               "responseText": "已重跑，通过 ✓", "summary": "…" } }]   // 只带最新一条
}
```

- 新方向：`checklist.window` 是 §2.12.3 的中段窗口，快照只放窗口；「展开全部」时 Client 调 RPC `getChecklist` 取全量（≤ 2000 条）。`reminderLog` 只在 `当前项目` 视图使用，`全部` 视图不用。

- `failingOwned`（0.2.2，只加字段，向后兼容）：只在 `state === 'failing'` 时可能为真。为真且 `escalated` 为假时，项目计数把它算进 `done` 而不是 `attention`，会话排序与 `done` 相同。提醒记录的 `responseCode` 新增 `model-replied`（§2.11.6）。
- `failure`（0.2.2，只加字段）：会话 `state === 'failing'`，或带升级标记且最新一条提醒是 `failing`（状态可能已变）时，取最后一条算作验证的失败证据：`command` 是完整命令（收件箱等宽块最多折 3 行，§4.2.4），`exitCode` 为整数或 `null`，`at` 是失败时刻，`nth` 是这条命令（按 runner 签名）在本轮第几次失败（不知道时为 0；≥ 2 时界面写「本轮第 N 次」）。没有失败证据时不带这个字段。
- `ackedState` / `ackedAt`（0.2.2，只加字段）：用户对这个会话的 `failing` / `error` 点了「知道了」（`acknowledgeState`，§5.2）、确认仍生效（会话停在同一次状态上）时，`state` 读作 `idle`，`ackedState` 是被确认的状态（`failing` 或 `error`），`ackedAt` 是点击时刻；`line2` 仍按被确认的状态写（「全部」视图灰行第二行用）。只在点击后不超过 `recentDoneHours` 时带；超时或会话开始下一轮后不再带，会话照普通 `idle` 处理。裁剪时带 `ackedAt` 的 `idle` 会话不先砍。
- 快照里不含任何绝对路径。`cwd` 只留在 Host 内存中。宿主 / 系统临时目录路径（含宿主截断提示里的结果文件路径）按 §5.6 替换成占位；`buildSnapshotBody` 在输出边界对会话的 `title`、`line2.text`、`failure.command` 再做一次同样的替换兜底（0.2.3）。
- `ratio` 只在 Strata 存在、会话在本进程内存中、且到了该会话的显示门槛时出现（门槛见 §4.6：有 v2 `lines()` 时为交接线，否则 0.65）；`ratioAt` 是它的采样时刻。`ratioShowMin` / `ratioRedMin` 只在这次采样从 v2 `lines()` 拿到合法门槛时随 `ratio` 一起出现；没有时 Client 用固定 0.65 / 0.75。
- `reminderLog[].evidenceId`（0.2.3，只加字段，向后兼容）：提醒发出时写进提醒记录的这一次，是这次提醒所指那条验证的证据 id（`e` + 16 位十六进制，与 §5.2 `getEvidenceOutput` 的 `evidenceId` 同一格式，不是路径）。`failing`、`loop`、`regress` 取触发提醒的那次失败；`stale` 取它还在依赖的那次通过；同一个 cause 下次再提醒（含门卡、到上限、重启后读回再提醒）取当时最新的那次。`gap`、`conflict`、`recon`、`relay` 不指向某条命令，不带。证据 id 由会话 id 和调用 id 算出，只取这条记录自己会话的证据（`regress` 不取另一个会话的通过），所以不会带进别的会话的 id；Host 写入和输出快照时都校验格式，不合格的丢掉。0.2.3 之前写的记录没有这个字段，不回填。Client 只在字段存在且记录的 `sessionId` 与该行会话一致时显示「查看输出」（§4.2.1），读输出走 `getEvidenceOutput`（§5.2，含重启后按 id 查日志）。每条约多 33 字节，50 条不到 2 KiB；64 KiB 上限与裁剪顺序不变。`getReminderLog` 的 `entries[]` 同样带。
- 体积上限 64 KiB。超出时按以下顺序裁剪：先砍 `idle`，再砍各项目 `reminderLog` 到 20 条，再砍超过 30 条的 `done`，最后截断各项目会话列表；同时置 `truncated: true`。
- 推送节流：同一 revision 不重复推送，250ms 内的多次变化合并为一次。另有 20s keepalive。

### 5.4 并发与锁

- v3 用户状态与 `known-projects.json` 写入时：进程内队列串行，加跨进程 `.lock` 文件锁（沿用：15 秒超时，按 pid 存活或 15 秒陈旧判定后驱逐），临时文件 `fsync` 后 `rename`，再 `fsync` 目录。
- `cache/sessions.json` 不加锁，原子写，后写者胜。读到坏文件就丢弃重建。
- 对账使用单飞锁；`refresh` 与定时器触发的对账合并成一次。
- `setChecklistSource` / `clearChecklistSource` 用 `revision` 做乐观校验（取代已删除的 `setGoal`）。冲突时返回 `slate/conflict`，界面重新拉取后提示「已被其他窗口修改」。
- 新方向：`remind/pending.json` 与 `remind/log/*.jsonl` 走同一套进程内队列 + 跨进程文件锁。两个带 `connection` 的进程各自只投递给本进程的会话；同一原因的计数以 `causeId` 合并，后写者合并而不是覆盖（读-改-写在锁内完成）。

### 5.5 内存与磁盘上限

| 项 | 上限 |
|---|---|
| SessionIndex | 2000 个会话，超出按最近活动淘汰 |
| `pendingCalls` | 200（沿用） |
| 每会话证据 / 阶段 / 改动路径 | 5 / 3 / 5 |
| 完整输出内存环形缓冲 | 20 条 × 64 KiB |
| 冷日志解码 LRU | 6 条，合计 ≤ 48 MiB |
| 单次尾部解码 | 解压 ≤ 8 MiB |
| 不解码阈值 | 压缩体 > 64 MiB |
| projcache 单文件 | ≤ 1 MiB |
| 帧索引缓存 | 2000 个文件 |
| 项目身份缓存 | 512 个 cwd，TTL 10 分钟，git 超时结果 60 秒 |
| git 调用 | 单次 2 秒（身份）/ 1.5 秒（分支），每 cwd 每 60 秒 ≤ 1 次 |
| 每个周期冷解码次数 | ≤ 20 |
| 快照 | ≤ 64 KiB |
| 逐会话文件改动（新方向） | 每会话 200 条；只存项目相对路径 |
| 提醒待发队列（新方向） | ≤ 256 KiB |
| 提醒记录（新方向） | 每项目 200 条、7 天；快照带最近 50 条 |
| 清单（新方向） | 文件 ≤ 1 MiB，≤ 2000 条；每项目缓存 1 份解析结果，按 `(mtimeMs, size)` 失效 |
| 提醒判定（新方向） | 钩子内同步执行，单次 < 0.5 ms，不做 I/O（文件读写放到下一 tick） |
| 性能预算 | 实时事件处理 < 0.2ms；200 会话、缓存命中时单次对账 Host CPU 中位数 ≤ 30ms；500 会话冷启动全量重建 ≤ 2s（异步让出，不阻塞会话） |

### 5.6 隐私与脱敏

- `src/redact.js` 的规则与 Mem0 `redactSecrets` 对齐，能原样拷贝就原样拷贝并注明来源。至少覆盖：`sk-…`、`ghp_…` / `github_pat_…`、`xox[abp]-…`、`AKIA…`、`Bearer …`、URL 里的 `user:pass@`、`--password=` / `--token=`、`*_KEY=` / `*_TOKEN=` / `*_SECRET=` 形式的环境变量赋值，以及 JWT。
- 脱敏发生在**写入内存之前**。命令、输出、进展一句、Strata topic、milestone 载荷都要经过。
- 路径处理：
  - 快照与 SSE 不含绝对路径；
  - 详情中的改动路径相对于项目根目录；
  - 必须显示路径时，home 目录用 `~` 代替（vendor 的 `displayPath`）。
  - 宿主 / 系统临时目录路径不保留（0.2.3，`stripHostTempPaths`，`redactLine` / `redactBlock` 与修复提示词都经过）。宿主截断大工具结果时末行写的 `(Omitted N bytes. Full formatted result stored at: <路径>)` 保留省略字节数，路径换成 `[host temp file]`；其他临时路径（`/var/folders/…`、`/private/var/folders/…`、`/tmp/…`、`/private/tmp/…`、`/var/tmp/…`、`C:\Users\<名>\AppData\Local\Temp\…`、`C:\Windows\Temp\…`、字面 `%TEMP%\…` / `%TMP%\…` / `$env:TEMP\…` / `$TMPDIR/…`、UNC `\\server\share\…`），及指向这些目录的 `file://` URI（`file:///tmp/…`、`file:///private/var/folders/…`、`file:///C:/Users/<名>/AppData/Local/Temp/…` 等，用户名可含 `%20`；整个 URI 连同 `file://` 一起替换，`:12:3` 行号保留；`http://` 等其他 URL 不动），换成 `[temp path]`。只换路径本身，同行其他文字和后续行（退出码等）保留；两个占位中英文界面都不翻译。证据摘要在截短之前先做这一步（`summarizeOutput`）。派生缓存 `cache/sessions.json` 的 `cacheVersion` 升到 2，旧摘要丢弃后从日志重建。原始路径不保留；发给模型的文字（在原会话修复 / 处理、自动提醒、新建会话修复、接手会话）里命令含 `[temp path]` 或 `[host temp file]` 时，在该命令后加一句说明（`hiddenTempPathNote`）：原会话里请模型用它实际跑过的原命令，新会话里说明临时路径多半已失效、请在项目里找对应测试命令或新建临时目录；120 token 的自动提醒用短句。不含占位时文字逐字不变。`cache/sessions.json` 不存 `cwd` 和其他绝对路径，重启后从会话列表、projcache、日志 header 重新取（顺序：实时会话、`session/list` 的 `cwd`、宿主 `readHeader`、注册表工作区、projcache、冷日志 header）；命令、输出摘要等文字里出现的会话自身目录（家目录和临时目录以外的）写入缓存时换成 `.`，内存里保留原文。
- Strata 的 `summary`、Mem0 的摘要原文都不落盘；项目背景只存在于内存和快照中。
- 新方向：提醒正文、提醒记录摘要、接手简报、清单条目文字都经过脱敏；提醒正文与简报只用项目相对路径。提醒记录不存模型的回复原文，只存「回应」判定结果。
- 测试遵循隔离规则：临时 `DSH_HOME` 和 Profile；不碰 `~/.dsh` 下的 `desktop` / `web`；Mem0 使用测试 user id，不写、不删真实记忆；Magpie 凭据只通过临时进程环境传入。

---

## 6. 功能需求与验收标准

### 6.1 功能需求（FR）

| 编号 | 需求 |
|---|---|
| FR-01 | **退役与 Token 约束**：删除 §1.5 所列全部内容。Slate 默认不注册工具、不加系统提示段、不往 runtime context 放东西、不自己调用模型；**没有问题时 0 Token**，有问题时只按 §2.11 追加一条短提醒（§2.2）。用户主动操作（FR-13、FR-26、FR-28）的 Token 由目标会话消耗 |
| FR-02 | **实时轨**：按 §2.4.1 的白名单监听全局 `session/event`；本进程会话状态变化在 1 秒内进入快照 |
| FR-03 | **对账轨**：按 §2.4.2 / §2.4.3 周期对账，支持 `10s / 30s / 60s / 5 分钟 / 手动`，默认 60s；只在有可见订阅者时运行；刷新按钮立即对账 |
| FR-04 | **会话发现与冷读**：多源枚举、过滤（§2.5.3）、projcache 快路径、按帧结构增量解码多帧 zstd 尾部（§2.5.4），全部遵守 §5.5 上限 |
| FR-05 | **项目身份**：按 §2.6 归并（origin → `--git-common-dir` → realpath；home 与默认工作区归入未归属项目），显示名与 Mem0 chip 逐字一致 |
| FR-06 | **状态机**：实现 §2.7 的 8 个状态、优先级、迁移和防误报规则；`question` 已由 M0 探针确认实现（信号见 §2.4.1、§2.7.2） |
| FR-07 | **聚合快照**：按 §5.3 生成快照，并通过 SSE 和 RPC 下发 |
| FR-08 | **真实证据**：按 §2.8 提取 shell 证据（保留掩盖退出码识别与纯探测过滤）、todo、文件改动、Strata 阶段、进展一句 |
| FR-09 | **进度清单**（取代「锁定目标」）：按 §2.12 查找、解析（只认复选框）、只读显示中段窗口与进度；手动指定文件与小节（v3 状态，加锁原子写，revision 乐观校验）；三种提示与「让模型新建 / 整理」；旧目标按 §2.9.6 只读保留（2026-11-30 起不再导出） |
| FR-10 | **0.1.2 迁移与旧记录**：按 §2.9.3 迁移目标；旧文件只读保留在 `~/.dsh/storages/dsh-slate/projects/`，0.2.0 不显示、不导出（§2.9.4，**已确认（用户 2026-11-30）**） |
| FR-11 | **右侧栏 UI**：§4.2–§4.6 的信息架构（`当前项目` 为监控台 P4）、2 行会话行与可选提醒行、展开详情、悬停冻结、水位显示 |
| FR-12 | **会话导航**：点击跳转用 `uiWorkspace.openSession(id)`，跳转后用 `openTabIn` 让侧栏在目标会话里保持打开；会话已删除或归档时就地提示，不跳转 |
| FR-13 | **派发与修复**：`dispatchFix` 和 `dispatchSession` 复用 `typertGateway` 的 `session/create` 与 `session/prompt`（`mode: 'queue'`）。提示词有长度上限、经过脱敏，不提及 Slate 工具；创建后跳转并保持侧栏 |
| FR-14 | **输出查看**：`getEvidenceOutput` 先查内存，再按需从日志读取；≤ 64 KiB；不接收客户端路径；跨会话的 `evidenceId` 一律拒绝 |
| FR-15 | **Composer Dock**：按 §4.8 实现短句（含「要你看」）、完整句、驻留、悬停卡、家族三色（§4.8.2）、动效 D（§4.8.3）和不可用态 |
| FR-16 | **设置页与热生效**：§4.9 的字段（含提醒模型、项目板两张新卡与 4 档设置条 §4.9.4）、`cordis.patch.yml` 默认值、环境变量覆盖和 `loader/volatile-update` 热更新 |
| FR-17 | **通信**：§5.1 的鉴权、相对路径、`dsh-app:` 协议、单条 SSE、退避轮询、`presence` |
| FR-18 | **互操作**：Phase 1 按 §3.2 实现；Phase 2 按 §3.3 实现；任何环境都满足 §3.4 降级矩阵 |
| FR-19 | **双语**：§4.11 的约束与 §4.8 的文案表；`verify.mjs` 校验键集一致与短句字数 |
| FR-20 | **图标**：§4.10 的 S1 图标资产与 glyph |
| FR-21 | **防回归门禁**：§4.12 的 X1–X21 全部接入 `verify`、单元测试和 `test:ui-stress` |
| FR-22 | **文档**：同步根目录与 `plugin/` 下的 README（双语）、`docs/plugin-page.*`、`RELEASE.md`、`TESTING.md`、`HANDOFF.md`、`MARKETPLACE.md`、截图和 `screenshots.json`；删除所有工具相关描述。新方向：README 讲清「没有问题时 0 Token、有问题时一条短提醒」、4 档强度和关闭方式。截图只放真实用户能看到的内容：项目卡不出现 Mem0「背景」行（夹具不提供 `mem0Context`，**已确认（用户 2026-12-01）**）。设置页「联动」改为家族状态展示后，README 的设置项表里「联动」写成只读状态行（未安装 / 已安装 / 已联动），不再列开关；`showContextLevel`、`showProjectBackground` 已删除（**已确认（用户 2026-12-01）**） |
| FR-23 | **提醒引擎**（新方向）：§2.11.1 的 8 种提醒判定（0.2.2 加测试未通过：先在当轮拦截，拦不住才升级），只用观察到的事实；反复重试不与宿主 `repeat-tool-reminder` 重复 |
| FR-24 | **提醒护栏**（新方向）：§2.11.2 全部 10 条：≤ 120 token、自报身份、只说事实、原因去重、上限、升级与解除、不动手、每步一条与避让 Strata、失效清理 |
| FR-25 | **提醒强度与投递**（新方向）：§2.11.3 的 4 档、自定义、总开关、环境变量；§2.11.4 的投递时机、持久待发队列、恢复补发、唤醒预算 |
| FR-26 | **其他会话出问题时**（新方向）：§2.11.5 三选一，只对本进程活跃会话生效；开新会话接手走 create + prompt + rename，不用 fork |
| FR-27 | **提醒记录**（新方向）：§2.11.6 的记录、回应判定、快照字段；项目板提醒记录一节与会话行提醒行（§4.2.1、§4.3） |
| FR-28 | **从清单派发与中断续跑**（新方向）：§2.12.4（含「在此会话中修改」，**已确认（用户 2026-12-02）**）、§4.4 的「续跑」 |
| FR-29 | **待办收件箱**（新方向）：§4.2.4 的就地审批与回答，经 Client `uiSession`，按宿主版本固定，不可用时退回跳转 |
| FR-30 | **回来摘要**（新方向）：§2.13 的离开判定、汇总（只算离开期间，没事不显示）、关闭（✕ 与用户一开始操作就自动收起，Host 提供 `userActedAt`）与提醒记录分段（**已确认（用户 2026-12-01）**） |
| FR-31 | **该写交接了的 Strata 依赖**（新方向）：只用 `strataBudget` v2 `lines()`（§3.2.1）；没有 v2 时整项隐藏、不可开启；不读 Strata 内部接口 |
| FR-32 | **重启后历史轮次的输出**（0.2.3）：`getEvidenceOutput` 在会话证据里找不到 id 时，按证据 id 在冷日志里往前找（§2.5.4「按需历史查找」），不持久化新数据；上限、脱敏、跨会话拒绝与 FR-14 相同；界面不变 |

### 6.2 验收标准（AC）

| 编号 | 场景 | 通过标准 | 覆盖 |
|---|---|---|---|
| AC-01 | 无问题时 0 Token | 隔离 DSH 中，同一个**不触发任何提醒**的脚本（改代码后跑通验证、不碰别的会话的文件）在装与不装 Slate 时：组装后的系统提示词字节 SHA-256 相同；`tools` 列表相同；runtime context 段数相同；发给模型的完整请求逐字节相同（屏蔽规则同 T9）；Slate 运行 10 分钟期间 Slate 自己发起的模型请求次数为 0。另：强度为「关闭」时，一个会触发提醒的脚本同样逐字节相同 | FR-01 |
| AC-02 | 实时状态 | 真实会话依次经历运行、触发审批、批准、跑一条失败测试后结束轮次：侧栏依次显示 `running` → `approval` → `running` → `failing`，每次变化 ≤ 1 秒 | FR-02, FR-06 |
| AC-03 | 跨进程与冷会话 | 用 Headless `dsh` 在同一 `DSH_HOME` 下跑完一轮：Web 侧在一个对账周期内显示该会话为 `done`；强杀运行中的 Headless 进程后，≤ 2 分钟 + 一个对账周期内显示 `interrupted`（§2.7.2：冷读尾部有 `turn/start` 而无 `turn/end`，且最后一条事件早于 2 分钟；其他进程的会话没有可移植的存活信号） | FR-03, FR-04 |
| AC-04 | 节律与暂停 | 周期设为 10 秒并隐藏页面 60 秒：期间定时对账次数为 0，实时事件仍在更新内存；恢复可见后 ≤ 1 秒对账一次；手动模式下没有定时器 | FR-03 |
| AC-05 | 多帧 zstd | 用 ≥ 50 帧的日志夹具：结果与逐帧全量解码一致；追加一帧后只增量走新增部分（解码字节数可断言）；尾部截断或损坏时不崩溃，回退到最后一个完整帧；字节流中嵌入魔数巧合时不误切 | FR-04 |
| AC-06 | 过滤 | `[dsh-mem0:delegated review]` 会话、subagent 会话、空白草稿、已归档会话都不出现；subagent 在运行中和结束后（运行中、近期完成）都不出现，实时事件不建记录、不触发提醒（**已确认（用户 2026-12-02）**）；runtime-context 快照不改变任何状态 | FR-04, FR-06 |
| AC-07 | 项目身份 | 同一仓库的两个 worktree 合并为一个项目；带 origin 的仓库显示名为小写 `dsh-slate`，并与 Mem0 chip 文本逐字相等；home 目录与 `default-workspace` 的会话进入「未归属项目」；vendor 文件 sha256 与 Mem0 源文件一致 | FR-05 |
| AC-08 | 防误报 | `llm/retry` 3 次后成功的会话不进入 `error`；用户中止进入 `idle`；`npm test \|\| true` 不产生 `failing`；`ls` 失败不产生证据；先失败后同一 runner 通过时为 `done`。0.2.2 加（`test/failing-intent.test.mjs`）：`cd X && npm test` 失败后 `cd X && npm run lint` 通过仍是 `failing`；`cd X && npm test` 换参数连失败两次报「反复重试 `npm test`」并 `failing`；`cd X && python check_x.py` 失败两次不报反复重试、本轮以 `done` 收尾；B 级脚本通过算验证（不报没跑测试）；`Test-Path`、`Get-ChildItem`、`Move-Item`、`robocopy` 等失败不产生证据；`cd "C:\p\" && npm test` 仍识别为验证；重启读回键为 `cd` 的旧提醒标为已失效。0.2.4 加（`test/observer.test.mjs`，夹具 `test/fixtures/exit-echo-ac08.json` 取自实机工具结果）：回显后跟宿主 `[stderr]` 段和 `npm notice` 时按回显判通过或失败；`echo "[exit code: ${PIPESTATUS[0]}]"` 打出的最后一行 `[exit code: 0]` 判通过；回显后跟宿主截断注记时 `EXIT: 1` 判失败；真 `npm test` 失败、回显 1、stderr 有 `npm error` 仍判失败；真回显缺失、stderr 末尾有伪 `EXIT: 0` 时不判通过；管道交给 `tail` 又不回显的照旧 `masked` | FR-06, FR-08 |
| AC-09 | 清单来源与并发 | 两个窗口同时 `setChecklistSource`：只有一个成功，另一个返回 `slate/conflict` 且界面提示；重启后设置仍在；`..`、绝对路径、软链接逃逸、非 `.md`、不存在的文件都被拒绝；文件锁与原子写的并发单元测试 ≥ 50 次全部无丢失；任何操作后项目里的文件 SHA-256 不变（Slate 只读） | FR-09 |
| AC-10 | 0.1.2 升级 | 隔离环境安装 `0.1.2` tarball，生成带手工目标和任务的 v1 状态，然后原地安装 0.2.0：目标和验收标准迁移进 v3（`source: legacy`）；项目板不显示目标；设置页没有「旧版记录」卡片，`listLegacy` / `exportLegacy` 返回 `slate/unknown-endpoint`（§2.9.4，已确认 2026-11-30）；v1 文件 SHA-256 不变；本地 v2 文件可读、不崩溃、逐字节不变；`setGoal` 返回 `slate/unknown-endpoint` | FR-10, FR-09 |
| AC-11 | 侧栏 UI（P4） | 浅色与深色、中文与英文、360 / 420 / 600px 宽度下：`当前项目` 从上到下依次为回来摘要、项目卡（清单窗口 + 背景）、需要确认标签行、运行中、Slate 提醒记录、近期完成一行，空段隐藏；需要确认只显示标签，点开才出现完整行与报错原因 / 待审批命令，同一时刻只展开一个；被升级的标签带 `↑`；会话行为 2 行 54±1px 或带提醒行 74±1px，提醒行只显示最新一条；`全部` 的三态分组符合 §4.2.2；同一会话不会同时出现在需要确认和运行中 | FR-11, FR-27 |
| AC-12 | 悬停冻结 | 悬停期间连续推送 5 份快照：列表 DOM 序列化不变；离开后 150ms 内应用最新一份；Dock 在此期间照常更新 | FR-11, FR-15 |
| AC-13 | 水位 | 没有 v2 `lines()`（或它抛错、返回坏形状）时，其他会话 ratio 为 0.60 / 0.68 / 0.80：分别不显示、显示 `68%`（warning）、显示 `80%`（error）；用模拟的 v2 `lines()`（如 `autoFoldPct` 0.5、`autoFoldForcePct` 0.6）时，门槛改为 0.45 / 0.6（§4.6）；当前会话那一行不显示；`title` / `aria-label` 为「上下文已用 {n}%（{时间}读取）」/ `Context {n}% (read {time})`；卸载 Strata 后无任何占位 | FR-11, FR-18 |
| AC-14 | 导航 | 点击会话行、需介入行、Dock 悬停卡条目，都能打开目标会话且侧栏保持在「项目」Tab；已归档会话就地提示，不跳到空主界面 | FR-12 |
| AC-15 | 派发与修复 | 点击 `failing` 会话的「新建会话修复」：真实创建新会话，提示词带失败命令与摘要（已脱敏），不含 `project_progress`；向一个空闲或已完成的会话派发后，它进入 `running`（P4 看板上只有已完成的会话可见，§7.2 第 11 条；主控对齐 §7.2 第 11 条（2026-11-30）） | FR-13 |
| AC-16 | 输出查看 | 内存命中与冷日志读取都能显示输出并复制；超过 64 KiB 时截断并标注（宿主单条 bash 结果上限约 49 KB，实机触发不到，由单元测试覆盖）；跨会话的 `evidenceId` 和伪造 id 都被拒绝。0.2.3：重启宿主后，**更早一轮**（不是最后一轮）的证据也能读到输出，见 AC-37 | FR-14, FR-32 |
| AC-17 | Dock | 短句表全部用例（含「要你看」）符合 §4.8.1；字数单元测试全过；`dockDetails` 默认关闭，平时只显示短句；新增审批时驻留 8 秒，悬停时暂停，结束后该提示出现在悬停卡「最近」列表（最新在前、≤5 条、被替换的提示仍保留、重载后清空、旧事件不写入）；打开 `dockDetails` 后底部栏一直显示完整句；设置页说明与 Strata 逐字一致；连续 2 次取不到快照时显示 `状态不可用`。配色与动效见 AC-30、AC-31 | FR-15 |
| AC-18 | 设置页 | 字段与默认值符合 §4.9.2（含提醒模型、项目板两张新卡，卡片顺序正确）；页首、悬浮保存条与操作行符合 §4.9.1；点「保存设置」后 ≤ 1 秒生效（定时器间隔与提醒档可断言），不重启；与默认值或档预设相同的字段发 `unset`；没有 hero、内部键名和宽度项；4 档设置条符合 §4.9.4（当前档实心圆 + 中心小空心点 + 浅光晕，「默认」在「克制」下方，方向键可切换，减少动效时直接跳转）；设置 `DSH_SLATE_REMINDERS=off` 后强度条只读并显示覆盖说明 | FR-16 |
| AC-19 | 通信 | `/dsh/` 子路径下 RPC 与 SSE 的 404 次数为 0；未认证请求返回 401；Desktop `dsh-app://app/` 下 SSE 和派发按钮可用；SSE 稳定 10 秒期间额外轮询为 0 次；一个窗口只有 1 条 SSE | FR-17 |
| AC-20 | 降级矩阵 | §3.4 每一行都有自动化用例：没有 `—` / `0%` 占位，浏览器错误为 0，Host 无未捕获异常 | FR-18 |
| AC-21 | 双语与门禁 | `npm run verify` 全绿：键集一致，X1–X21 全过；反向验证：在探针文件里写 `steer(`、`send(…'next-turn'`、`approval/request` 监听、`ctx.get('compaction')`、项目目录写文件、Dock 黄色、非白名单进度条，都能被拦下 | FR-19, FR-21 |
| AC-22 | 性能 | 200 会话夹具下：实时事件处理 p99 < 1ms；单次对账 CPU 中位数 ≤ 30ms（每个样本取 5 次对账的均值，取 7 个样本的中位数；CI 上时间预算 ×2，Windows CI 的对账 CPU ×3，因为那里 CPU 计时按 15.625 ms 跳变）；500 会话冷启动 ≤ 2s；Host RSS 增量 ≤ 80 MiB；快照 ≤ 64 KiB；新方向：提醒判定在钩子内单次 < 0.5 ms，不做同步 I/O；没有触发时钩子开销 p99 < 0.2 ms | FR-03, FR-04, §5.5 |
| AC-23 | 打包与文档 | `npm run build && npm run verify && npm run test:ui-stress && npm pack --dry-run` 全绿；包中不含已删除文件；文档已同步（含提醒与强度说明）；版本仍为 `0.2.0`；推功能分支、开 PR，不推 main、不打 tag、不发布 | FR-20, FR-22 |
| AC-24 | 提醒不破坏缓存 | 隔离 DSH + 记录代理：触发一条改后没重测提醒，触发前后相邻两次请求的共同前缀逐字节相同，新增内容只有末尾一条 `role: user`、`source.kind: dsh-slate`、`form: notice` 的消息；该提醒使提示词 provider token 增量 ≤ 140（探针实测 470 字符约 126）；下一次请求中提醒进入缓存命中部分（经网关重放断言命中数增加） | FR-01, FR-24 |
| AC-25 | 八种提醒（0.2.2 起含测试未通过） | 每种提醒各一个脚本化场景（真实会话 + 夹具事件两层）：满足 §2.11.1 触发条件时恰好产生 1 条；不满足时 0 条；回应条件满足后记录为对应结果文字；反复重试对「完全相同命令连续重复」不触发；多个会话改同一文件对 bash 猜测的改动不触发；纯探测与 `\|\| true` 的命令不算验证 | FR-23, FR-27 |
| AC-26 | 护栏 | 全部模板 × 中英 × 最长占位 ≤ 120 token 且第一行为固定声明；同一原因第 1 次提醒后未回应，下一个判定时机再提醒 1 次，第 3 个时机不再提醒而是升级（克制档）；收尾前拦截时同一原因每轮最多拦一次，被拦后仍结束就放行、本轮兜底不再重复，下一轮再提醒或升级；升级后会话进入需要确认并带 `↑`，Dock 计入「要你看」；用户给该会话发消息后升级解除；Slate 期间未改任何项目文件 | FR-24 |
| AC-27 | 强度档 | 同一组触发场景在 4 档与自定义下：关闭 0 条且提醒记录显示关闭说明、不拦截；克制只出现 6 种（测试未通过、没跑测试、改后没重测、反复重试、多个会话改同一文件、测试又失败），收尾前拦截 failing / gap / stale，其余经 `inject()`、无唤醒；标准（默认）多出该勾清单了与该写交接了（有 v2 时），收尾前拦截加上 recon，运行中会话即时送达；积极另外按间隔与次数叫醒已停下的会话（第一次后隔 / 每次多隔 / 最长三个数字、每会话 5 次、用户发消息清零、全局每小时 6 次）、反复重试 2 次即提醒、最多 3 次；提醒记录写 `route` 与叫醒结果 `wake`；自定义逐项开关生效；与档预设一致时显示回到该档；设置页只在积极档显示叫醒提示与两项设置 | FR-25 |
| AC-28 | 每步一条与避让 Strata | 同装 Strata，构造 Strata 与 Slate 同一步都要提醒：该步请求里只有 Strata 的 `notice`，Slate 的在下一步出现；任何一步插件 `notice` ≤ 1 条；Strata 未做任何改动 | FR-24 |
| AC-29 | 跨会话投递 | 本进程空闲会话 A：「发给那个会话」时 `inject()` 后 5 秒内 0 次模型请求，A 的下一轮带上提醒；积极档在预算内用 `followup()` 唤醒，超出预算改为 `inject()`；「只标在项目板」时 0 投递；「开新会话接手」创建新会话、标题为「接手：<原标题>」、简报不含绝对路径、`lineage.json` 有记录、没有调用 `session/fork`；冷会话与其他进程的会话只标在项目板；宿主重启后恢复会话，原因仍成立的提醒补发（P23 恢复路径实测通过后启用） | FR-25, FR-26 |
| AC-30 | Dock 配色 | 浅 / 深主题下：静止为前景色；有 `error` / `failing` 时 glyph 计算色为 `state-error-primary`；`approval` / `question` / `interrupted` / 要你看时颜色不变；新完成冰蓝 8 秒（浅 `#38bdf8`、深 `#7dd3fc`，带光晕）；任何时候不出现黄色；冰蓝期间来新事件不提前结束闪光；对账、重载、需介入变化都不闪 | FR-15 |
| AC-31 | Dock 动效 D | 运行中扫光为 3.4 s 循环且只在没有报错 / 等你处理时播放；新报错撞击 540 ms；新的等你处理举手 1.5 s 后节点空心，全部解除后恢复实心；完成延伸 620 ms、到期收回 520 ms；已清除为三轨错开 90 ms；不可用为虚线浅灰；对账、重连、初次加载不播事件动效；减少动效时没有任何动画，只变色（静态形状按 §4.8.3 第 7 条）；空闲时 0 帧（rAF 计数为 0） | FR-15 |
| AC-32 | 清单 | 夹具项目覆盖：手动指定 / MAINTENANCE / PROGRESS / SPEC 的顺序与根目录优先；`docs/` 生效、更深目录不生效；只认复选框（普通列表、代码块里的复选框不算）；指定小节；中段窗口为 2 已勾 + 3 未勾、下一项高亮、进度数与细进度条正确（宽度等于已勾 / 总数；会话行、待办、水位处没有任何进度条）、展开全部；三种提示文案与按钮正确、每个项目每种只提示一次、「不再提示」后不再出现、可在设置页恢复；「让模型整理」发出的文本与 §2.12.5 逐字一致，当前会话在忙时按设置处理；派发后条目出现「已派发」；「在此会话中修改」只在侧栏挂在本项目会话上时出现、排在「派发新会话」左边，点后宿主输入框里出现 §2.12.4 的文字且原有草稿保留、不发送、不调用任何 Slate 派发（**已确认（用户 2026-12-02）**）| FR-09, FR-28 |
| AC-33 | 就地审批与回答 | 隔离 DSH，浏览器停在另一个会话：需要确认里展开待审批会话，点「允许一次」后 ≤ 1 秒出现 `approval/decided outcome allowed-once`；点「拒绝」得到 `rejected`；单选提问作答后工具结果为所选答案；`uiSession` 不可用、形状不符、会话在其他进程时只显示「打开会话」；Host 侧没有 `approval/request` 监听器 | FR-29 |
| AC-34 | 中断续跑与回来摘要 | 强杀运行中的会话后点「续跑」：会话恢复并开始一轮，提示词为固定要求；页面隐藏超过离开阈值再显示：回来摘要出现，数字与夹具一致（完成数、已验证数、未通过 / 报错红色、清单 a → b），只显示非零项，只算离开期间（回来之后才完成的会话不计入）；离开期间什么都没发生、或只有「等你处理」时不出现；提醒记录分「你离开后 / 更早」两段；快照的 `userActedAt` 晚于回来时刻时横幅自动收起，模型自己继续跑不收起；关掉摘要后不分段；`awaySummary = false` 时不出现（**已确认（用户 2026-12-01）**） | FR-28, FR-30 |
| AC-36 | 测试未通过先拦、拦不住才升级（0.2.2，用户 2026-12-05） | A 级验证失败的会话在 `agent/turn-stopping` 收到一条「测试未通过」提醒；模型修好重跑通过时记录「已修复，通过 ✓」、本轮以 `done` 收尾、不进需介入；被拦后没重跑就收尾时记「模型已回复，没重跑」，状态 `failing`、`failingOwned` 为真，项目板放在近期完成带 ✕，Dock 不计红；下一轮同一 runner 又失败、拦到上限仍收尾时当轮升级（↑ 要你看）；`maxRepeats = 1` 时第一次拦后收尾就升级；B 级失败不建原因；提醒关闭、failing 关闭、会话不能投递、本轮没经过 `turn-stopping` 时直接进需介入（旧行为）；同一轮已送出 regress / loop 时不另建 failing，每步只一条；failing 与 gap 同时在时只送 failing；「知道了」后不再提醒也不升级，仍不进需介入；重启读回 `pending` / `model-replied` 的 failing 不冒进需介入；`dispatchFixInPlace` 对未升级原因返回 `slate/cause-not-found`、会话在跑返回 `slate/session-busy`，成功时经 `session/prompt` `mode: 'queue'` 投到原会话并记 `replied` | FR-23, FR-24 |
| AC-35 | 该写交接了的 Strata 依赖 | 只装 v1 Strata：该写交接了在设置页、档说明和自定义里都不出现，也不触发；用模拟的 v2 `lines()`：比例到达交接线时按档触发 1 次；`lines()` 抛错或返回 `null` 时不触发且无异常；源码里没有读取 Strata 内部接口（X20） | FR-31 |
| AC-37 | 重启后查看历史轮次输出（0.2.3，M13） | 隔离 DSH：会话第 1 轮跑一次失败测试（输出含伪造的 token）、第 2–3 轮跑别的命令；重启宿主后，第 1 轮证据不在 `getSessionDetail` 里，用它的 id 调 `getEvidenceOutput`：返回内容含测试名、token 被脱敏、不含绝对路径与宿主临时路径，伪造 id 返回 `evidence-not-found`。0.2.3 提醒记录：重启宿主后，在 Slate 提醒记录里展开第 1 轮那条失败提醒，点那一次的「查看输出」能读到同样的输出（同样脱敏）；升级前留下的旧提醒没有这个按钮。单元测试覆盖：≥ 50 帧夹具里第 1 轮、中间轮、最后一轮都能读到；调用与结果分在不同帧、行跨帧（含一行跨多帧）；超过 8 MiB 时 `output-unavailable` 且再查继续往前并找到；> 64 MiB 不解码；> 64 KiB 截断；伪造与跨会话 id 为 `evidence-not-found`；同一伪造 id 10 分钟内不重复解码；每 Client 每秒最多 2 次冷查找；`callId` 重复时取离文件尾最近的一次；每文件超过 2000 条调用仍正确。**扫描期间日志还在追加**：扫描中追加整帧（本次只依据快照、不报错；下次只补扫新帧，解码帧数可断言）、末尾追加半帧（不入索引，补齐后能找到）、文件被替换 / 截短 / 同大小改写末帧（按 `dev` / `ino` / `size` / `tailProbe` 判失效并整个重建，断言重建计数），全程不报错、不返回错的输出 | FR-32 |
| AC-38 | 重启后过早点「查看输出」（0.2.3 修正） | 重启宿主后，目标会话还没进 Slate 快照时在提醒记录点「查看输出」：面板保持「正在读取输出…」，不出现「输出已不可用」；对账把会话纳入快照后自动读到并显示，不用收起重开。30 秒仍未纳入才显示「输出已不可用」；`evidence-not-found` 立刻显示。单元测试：`sidebar-model.test`「view output: …」3 项；`ui-stress`：RPC 桩先回 `slate/session-not-found`、推新快照后回内容，面板先「正在读取输出…」再显示内容 | FR-32 |
| AC-39 | 多窗口查看输出不互相限流（0.2.3 修正） | 窗口 A 一秒内读两次早期证据后，窗口 B 第一次点「查看输出」能读到；`getEvidenceOutput` 带各自窗口的 `clientId`，每秒 2 次的上限按窗口算、不放宽；被限流时返回 `slate/rate-limited`，面板保持「正在读取输出…」并在 1 秒后重读，最多 5 次，超过才「输出已不可用」；伪造 id 仍立刻 `evidence-not-found`。单元测试：`rpc.test` 限流码与两个窗口互不影响；`sidebar-model.test` 带 clientId、限流后重试成功、超上限不可用；`ui-stress`：读取带 clientId，RPC 桩先回 `slate/rate-limited` 再回内容，面板全程不出现「输出已不可用」 | FR-14, FR-32 |

### 6.3 测试矩阵

#### 6.3.1 单元测试（`node --test`，零网络、零 DSH）

| 文件 | 覆盖 |
|---|---|
| `test/zero-token.test.mjs` | 用模拟 ctx 加载插件：`tools.register`、`systemPrompt.section` 和 `system-prompt/assemble` 的调用次数都为 0；无 `connection` 时什么都不挂载。新方向：没有触发时 pre-step / post-execute 监听器原样返回 `next()` 的结果（深比较相等）、`inject` / `followup` 调用 0 次；只有触发时才追加且只追加 1 条；强度「关闭」时 0 条 |
| `test/coldlog.test.mjs` | 帧索引、可跳过帧、增量追加、尾部损坏、魔数巧合、8 MiB 上限、zstd 不可用时的降级；0.2.3 `findEvidenceCall`（AC-37 单元部分：各轮证据、跨帧行、上限与续查、`callId` 重复、扫描中追加 / 半帧 / 替换 / 截短 / 改写、2000 条上限） |
| `test/state-machine.test.mjs` | §2.7.2 每一行的迁移（含 `turn/end` 各 `reason.kind`、`question` 的进入与解除、pending 列表兜底），以及 §2.7.3 的 8 条防误报规则 |
| `test/failing-intent.test.mjs`（0.2.2） | §2.7.3 第 2 条验证分级与 PowerShell / cmd 探测、第 8 条 runner 抽取与 Windows 路径引号、§2.11.2 重启时旧键作废，AC-08 的 0.2.2 用例；含守卫用例（真 `npm test` 连失败仍报 loop + `failing`） |
| `test/identity.test.mjs` | origin、common-dir、cwd、home、默认工作区、alias 归并、显示名规范化；vendor sha256 |
| `test/observer.test.mjs` | 保留原有噪声过滤与掩盖用例，新增 `counts` 识别；0.2.2：`cmd; echo "[exit: $?]"` / `exit=$?` / `EXIT: $?` 这类显式回显 `$?` 的写法，输出最后一行正是回显的数字时按它判通过 / 失败，不再算被掩盖（§2.7.3） |
| `test/legacy.test.mjs` | v1 和 v2 读取、目标优先级、迁移后旧文件不变（导出已随「旧版记录」卡片删除，§2.9.4） |
| `test/store.test.mjs` | 锁、原子写、并发 ≥ 50 次、revision 冲突 |
| `test/rpc.test.mjs` | 端点表、参数校验、旧端点返回 `unknown-endpoint`、越权 id 被拒；0.2.3 重启后读更早一轮的输出（脱敏、无临时路径、64 KiB 截断、负缓存、每 Client 限流、`dispatchFix` 仍只认会话证据） |
| `test/dock.test.mjs` | 短句表、字数、驻留与暂停、「最近」列表（上限、顺序、替换保留、旧事件过滤）、`dockDetails` 两种模式、闪动条件、不可用态 |
| `test/interop.test.mjs` | `strataBudget` 缺失、版本不符或抛错；`fold-landed` 坏载荷；`mem0Context` 各种返回值 |
| `test/redact.test.mjs` | §5.6 全部模式 |
| `test/i18n.test.mjs` | 键集、占位符、禁用词 |
| `test/remind-engine.test.mjs`（新方向） | §2.11.1 八种提醒（测试未通过见 `remind-failing.test.mjs`）的触发与不触发、回应判定、代码 / 文档文件区分、反复重试与宿主重复提醒的边界、多个会话改同一文件的时间窗与来源限制、需介入状态下暂停 |
| `test/remind-failing.test.mjs`（0.2.2） | AC-36 的引擎部分：拦截与修好、甲（`model-replied`）、当轮升级、`maxRepeats = 1`、B 级不建原因、关闭 / 种类关闭 / 不能投递 / 没有 turn-stopping 时直接进需介入、与 regress / loop / stale / gap 的去重和优先级、用户回复与知道了、重启读回、E8（gap 被拦后下一轮记模型未回应）、`dispatchFixInPlace`（升级原因与兜底路径的 failing / error） |
| `test/failing-owned-model.test.mjs`（0.2.2） | `needsAttention` / `displayRank` 的 owned 参数；项目板分组（Slate 在管的 failing 在近期完成）；Dock 不计红、不驻留；`sbCanFix` / `sbFixTarget` / `sbFixHere`（在原会话修复只在升级或兜底的行上，会话在跑时置灰） |
| `test/remind-evidence-id.test.mjs`（0.2.3） | 提醒记录 `evidenceId`（§5.3）：failing / loop / regress / stale 存本会话那次验证的 id，gap / conflict / recon 不存；快照带字段、只带本会话的 id；重启后读回；旧记录无字段；格式不对的不传出 |
| `test/remind-causes.test.mjs`（新方向） | 原因去重、再提醒间隔、上限、升级与解除、优先级取舍（每步一条）、失效清理 |
| `test/remind-deliver.test.mjs`（新方向） | 4 档与自定义的投递矩阵；prepend 顺序下看到 Strata `notice` 时顺延；`inject` / `followup` / 唤醒预算；绝不调用 `steer` 与 `send(…'next-turn'…)`；`agent/created` 补发；持久队列的读写与损坏恢复 |
| `test/remind-text.test.mjs`（新方向） | 全部模板 × 中英 × 最长占位：≤ 120 token（`countTokens` 与回退估算两种）、固定声明、无绝对路径、脱敏、不含偏好句式（§3.6.1 M1） |
| `test/checklist.test.mjs`（新方向） | 来源顺序、根目录与 `docs/`、手动指定不回退、小节范围、复选框识别（代码块排除、嵌套拉平）、中段窗口与 gap 文案、2000 条上限、路径校验、只读 |
| `test/away.test.mjs`（新方向） | 离开判定、汇总计数（已验证的定义）、只显示非零项、只算离开期间、没事不显示、只有「等你处理」不显示、用户操作收起而模型自己继续跑不收起（`userActedAt` 信号） |
| `test/inbox.test.mjs`（新方向） | `pendingInteraction` 形状夹具（0.2.2-rc.5）：approval / question / plan-review 的作答参数；形状不符、`answerable` 为假、没有 `uiSession` 时退回跳转 |
| `test/dock-motion.test.mjs`（新方向） | 动效 D 的状态机：事件到动效的映射、优先级、扫光停止条件、空心节点、`flashUntil` 不被新事件提前结束、首次加载不播、减少动效只变色 |

#### 6.3.2 UI 压测（`npm run test:ui-stress`，无头 Chromium，0 Token）

- 夹具：30 个项目、200 个会话，标题为中英混排超长文本，包含所有状态、各档水位和无 Strata / Mem0 的变体。
- 维度：360 / 420 / 600px × 中 / 英 × 浅 / 深色。
- 断言：X5–X7、X10–X17；Dock 在 Mem0 和 Strata 模拟件并排、composer 宽 360px 时不换行；悬停冻结；展开详情限高；浏览器 console error 为 0。
- 新方向夹具：带清单（正常 / 三种提示 / 2000 条）、带提醒记录（7 种 × 各种回应、升级）、回来摘要开与关、4 档强度下的提醒记录、需要确认标签展开；Dock 动效各状态逐帧截图（浅 / 深）。

#### 6.3.3 隔离 DSH 实机测试（`scripts/e2e-020.mjs`）

- 环境：新建临时 `DSH_HOME` 与 Profile，`127.0.0.1` 随机端口，`--no-open`；模型走 Magpie，固定 `workbuddy/deepseek-v4.1-flash`，结果中写明 model id。
- 覆盖：AC-01 至 AC-04、AC-06、AC-08、AC-10、AC-14 至 AC-16、AC-19；新方向 AC-24、AC-25（真实会话部分）、AC-26、AC-27、AC-29、AC-33、AC-34。提醒用例的模型行为有随机性，断言只针对 Slate 可控的部分（是否投递、投递时机、条数、前缀、记录），模型是否照做只记录不断言。
- 结束后清理：停止服务；删除临时 `DSH_HOME`、项目和运行时；校验 `~/.dsh/profiles/{desktop,web}/package.json` 前后 SHA-256 不变。

#### 6.3.4 三件套联合测试（T 系列，参考 interop J 系列写法）

环境：在一个临时 Profile 里同时安装 Slate、Strata、Mem0。

- Mem0 后端用 `DSH-Mem0/scripts/mock-mem0-server.mjs`，配置写死 `backend: server`，并设 `translateMemories: false`、`hygieneEnabled: false`。
- 需要分区的用例另做一次本地 OSS 冒烟：临时 collection、临时 history-db、测试 user id，跑完删除 collection。

| 编号 | 阶段 | 场景 | 通过标准 |
|---|---|---|---|
| T1 | 1 | 把另一会话的上下文推过显示门槛和红线（Strata 只有 v1 时为 65% 和 75%；有 v2 `lines()` 时为交接线和 `autoFoldForcePct`，§4.6） | Slate 那一行先后显示过 warning 色与 error 色（error 来自轮次结束时的采样；Strata 随后整理上下文、下一次采样低于红线时变回 warning 或消失，属预期）；当前会话不显示；同一时刻 Slate 数字与该会话 Strata 卡片的 `上下文 %` 相差 ≤ 1 个百分点 |
| T2 | 1 | 触发一次 L2 折叠 | 该会话详情的「阶段」出现 topic；Slate 存储与快照中 grep 不到 `summary` 原文 |
| T3 | 1 | 带 origin 的仓库开两个 worktree，各开一个会话（Mem0 为 OSS 冒烟环境） | Slate 只有一个项目；项目名与 Mem0 chip 文本逐字相等 |
| T4 | 1 | 在 `~` 和 `default-workspace` 各开一个会话 | Slate 归入「未归属项目」；Mem0 chip 显示全局 |
| T5 | 1 | Mem0 使用 server（mock）后端 | 没有项目背景，没有「存入记忆」，没有任何占位，console 无错误 |
| T6 | 2 | OSS、分区开启、已有项目摘要 | 「项目背景 (N)」出现且文本已脱敏；关闭 `projectPartitions` 后下一份快照里隐藏 |
| T7 | 2 | 对一个 `done` 会话点「存入记忆」 | 测试 user id 的项目分区里新增 1 条记忆，metadata 为 `source: dsh`、`via: dsh-slate`；再次点击不重复写；测试结束后删除 |
| T8 | 1 | 三个 Dock 并排，右侧栏打开，composer 宽 560px | 顺序依次为 Mem0、Strata、Slate；不换行、不重叠；Slate 短句 ≤ 12 汉字宽 |
| T9 | 1 | 同一脚本（新方向：脚本不触发任何提醒，或强度为「关闭」）分别在只装 Mem0 + Strata、三者都装的环境下跑（Mem0 状态相同） | 两种环境发给模型的**前两个**请求（系统提示词 + tools + 全部 messages；此时模型的回复尚未让两边分叉）在屏蔽宿主自己写入的两类字段后逐字节相同：①宿主时间戳（runtime-context 中的 ISO 日期时间，含可选的 `[时区]`），②宿主 Web 地址的端口（`http://127.0.0.1:<port>`）。两种环境先后在同一固定端口上运行 |
| T10 | 1 | 3 个会话并发运行，Slate 周期设为 10 秒 | 宿主侧「用户消息提交 → 请求离开宿主」的中位数，装与不装 Slate 相差 ≤ 5 ms；装 Slate 时宿主事件循环卡顿 p99 ≤ 10 ms。不比较首字延迟（上游网络噪声远大于 Slate 的影响）。新方向：提醒强度为默认「克制」、脚本不触发提醒时重测，结论不变 |
| T11 | 新方向 | 三者都装，触发一条 Slate 提醒（改后没重测） | 同 AC-24：前缀逐字节不变，新增只有一条 Slate `notice`；Mem0 的系统提示段与 Strata 的保护层不变 |
| T12 | 新方向 | 构造 Strata 与 Slate 在同一步都要提醒（`STRATA_NUDGE_GROWTH_TOKENS` 调低） | 同 AC-28：每步插件 `notice` ≤ 1 条，Slate 顺延到下一步 |
| T13 | 新方向 | Strata 提供 v2 `lines()`（Strata 分支或模拟件） | 该写交接了按交接线触发；只装 v1 时整项隐藏（AC-35） |

### 6.4 分阶段实施拆单

每个 PR 必须保持 `npm run verify` 全绿。所有改动走 GitHub PR，用 merge commit 合入；推功能分支可以，推 main、打 tag、建 Release、`npm publish` 都要用户明确下令。M0–M5 已于 2026-11-29 合入 main（PR #1–#7）。M2/M3/M4 当时并行开发，接口以 §5.2 / §5.3 为准。

| 里程碑 | PR | 内容 | 依赖 | 出口验收 |
|---|---|---|---|---|
| M0 | PR-0 探针与契约冻结 | 在隔离 DSH 中跑 P2–P9、P16–P18 探针，写 `probes.md`；vendor `project-scope.js` 与 sha256；生成快照 schema 夹具 `test/fixtures/snapshot-v3.json` | — | 探针结论由主控确认；P18 决定 `question` 是否实现 |
| M1 | PR-1 退役与存储 v3 | 删除 §1.5 全部内容；`index.js` 改为条件挂载；`store` v3；`legacy.js` 与迁移；`zero-token.test`；Client 暂时只显示空壳 Tab | M0 | AC-01（单元部分）、AC-09、AC-10（单元部分） |
| M2 | PR-2 采集引擎 | `tracker`、`reconcile`、`discovery`、`coldlog`、`identity`、`state-machine`、`snapshot`、`redact`；RPC 与 SSE 重写；Strata Phase 1 | M1 | AC-02 至 AC-08、AC-16、AC-19、AC-22（单元与夹具部分） |
| M3 | PR-3 右侧栏 UI | §4.2–§4.7，用夹具快照开发；悬停冻结；导航；派发与修复 | M1（可与 M2 并行） | AC-11 至 AC-15，`test:ui-stress` |
| M4 | PR-4 Dock、设置页与图标 | §4.8–§4.10；`lib/config.js`；`cordis.patch.yml`；热生效 | M1（可与 M2、M3 并行） | AC-17、AC-18、X10、X11 |
| M5 | PR-5 集成与 Phase 1 实机验收 | 联调 M2–M4；跑完整 `e2e-020`；T1–T5、T8–T10；文档与截图；`TESTING.md` | M2、M3、M4 | AC-01 至 AC-23（Phase 1 范围）全绿，由主控评审 |
| M6 | PR-6a（Mem0 仓库）+ PR-6b（Slate） | Mem0：`mem0Context` v1 与 milestone 监听（独立 PR，由 Mem0 主控评审）；Slate：项目背景与「存入记忆」 | M5，且 Mem0 已按 §3.6.1 M2 实现（方案 2026-12-03 已定） | T6、T7；AC-20 中的 Phase 2 各行 |
| M7（可选） | PR-7 诊断状态块 | `dshDiagnosisSlate` | M6，且 Mem0 诊断 v3 已合入 main | 共用 fixture 契约测试通过 |

**新方向里程碑（2026-11-29 追加，并入 0.2.0）**。开工前提：SPEC 修订经用户审定。M8、M10 可并行；M9 用夹具快照可与 M8 并行开发，联调依赖 M8 的快照字段；接口以 §5.2 / §5.3 为准。

| 里程碑 | PR | 内容 | 依赖 | 出口验收 |
|---|---|---|---|---|
| M8 | 提醒引擎 | 先在隔离 DSH 补测两项未实测的宿主能力：`agent/created` 恢复补发（P23）、`session/rename`（P24）。§2.8.1 逐会话文件改动；§2.11 全部（`remind/engine`、`causes`、`deliver`、`text`、`store`）；状态机升级标记；RPC `getReminderLog`、`spawnTakeover`；快照 `reminder` / `escalated` / `reminderLog` / `settings.remind`；`lib/config.js` 与 `cordis.patch.yml` 的提醒键、环境变量；门禁 X2（新）、X16、X18、X20、X21；改写 `zero-token.test`；更新快照夹具 | main（M5） | AC-01、AC-24 至 AC-29、AC-35（用模拟 v2）；单元测试全绿 |
| M9 | 项目板 P4 与清单 | §2.12 清单（查找、解析、中段窗口、三种提示、指定文件、让模型新建 / 整理、从清单派发）；§2.9.6 旧目标只读保留、删除 `setGoal` / `clearGoal`；§4.2–§4.5 的 P4 布局、需要确认标签行、提醒行、提醒记录一节、近期完成一行；X7 白名单、X15 新值、X19 | M8（快照字段）；可先用夹具并行 | AC-09、AC-10、AC-11、AC-12、AC-32，`test:ui-stress` |
| M10 | Dock 动效 D、配色与设置页 | §4.8.1「要你看」短句与完整句；§4.8.2 家族三色；§4.8.3 动效 D；§4.9 新卡片、4 档设置条（§4.9.4）、自定义、其他会话出问题时、项目板卡；X17 | main（M5）；联调依赖 M8 | AC-17、AC-18、AC-30、AC-31 |
| M11 | 收件箱与回来摘要 | §4.2.4 就地审批与回答（`src/inbox.js` 适配层，按宿主版本固定）；§2.13 回来摘要与提醒记录分段；§4.4「续跑」；需要确认里的「开新会话接手」按钮 | M9 | AC-33、AC-34 |
| M12 | 集成验收 | 联调 M8–M11；完整 `e2e-020`（含新方向用例）；T1–T5、T8–T13（T13 无 Strata v2 时用模拟件）；文档、截图与 `TESTING.md`；`HANDOFF.md` 更新 | M8、M9、M10、M11 | AC-01 至 AC-35（Phase 1 范围）全绿，由主控评审；之后交用户亲测 |
| M13 | 重启后历史轮次的「查看输出」（0.2.3） | `coldlog.findEvidenceCall`、`getEvidenceOutput` 冷查找分支（§2.5.4、§5.2）；单元测试；`e2e-020` AC-16 第 1 部分改为第 1 轮失败测试 + 第 2–3 轮别的命令后重启 | 0.2.2 | AC-37；AC-16 |
| （Strata 仓库） | `strataBudget` v2 `lines()` | 由 Strata 主控评审与实现（§3.2.1），只增不改 v1；不单独出 0.5.3，和别的改动一起发 | Strata 主控已定（2026-12-03，§3.6.1 S1） | Strata 自己的测试；Slate T13 用真实 v2 重跑。未就绪时 0.2.0 照常发布，该写交接了隐藏 |

发版门禁：M12（以及选做的 M6）完成后交用户亲测；用户明确下令前，不推 main、不打 tag、不建 Release、不 publish。版本号与 tag 另开单独的 PR。

---

## 7. 用户确认事项

### 7.1 开工前请用户确认的默认值（已确认）

以下 4 项默认值已于 2026-11-28 由用户全部接受，按此执行：

1. **已确认** · **Dock 统计范围**：全部项目中除当前会话以外的会话。备选是只统计当前项目。
2. **已确认** · **0.1.2 的旧任务、检查、问题**：不进入新界面，只读保留在磁盘上（2026-11-30 起不再导出，见 #17）。备选是在 `当前项目` 显示一行可折叠的只读遗留清单。
3. **已确认** · **`question`（待回答）状态**：已由 M0 探针确认实现（信号是 `typertGateway.getPendingRemoteEvents()` 的 `user-questions/request` 与 `ask_user_question` 的 `tool/call`，§2.7.2），不做文本猜测。
4. **已确认** · **Mem0 的 `captureSlateMilestones` 默认开启**：理由是只有用户点击才会触发。Mem0 主控 2026-12-03 已按此定（§3.6.1 M2）。

### 7.2 新方向的默认值（已确认）

以下 16 项是用户 2026-11-29 的决定里没有覆盖到、本 SPEC 先写了建议值的地方。2026-11-29 用户全部按建议确认（原话「都按建议」），按此执行：

1. **已确认（用户 2026-11-29）** · **「其他会话出问题时」里的「其他会话」指哪些**：出问题时**没有在运行**的会话（不论用户在看哪个）；正在运行的会话一律按档直接提醒它自己（§2.11.4、§2.11.5）。
2. **已确认（用户 2026-11-29）** · **「开新会话接手」是否每次先问用户**：先问：在「需要确认」里给按钮，用户点了才开（§2.11.5、§4.2.4）。
3. **已确认（用户 2026-11-29）** · **积极档唤醒预算**：每个会话每 6 小时最多唤醒 1 次，全局每小时最多 3 次，超出改排队（§2.11.4）。（**已被 2026-12-03 取代**：改为按会话的间隔（第一次后隔 30 分钟、每次多隔 30 分钟、最长 6 小时，可调）、每会话最多 5 次、用户发消息清零、全局每小时 6 次，§2.11.4）
4. **已确认（用户 2026-11-29）** · **多个会话改同一文件的时间窗**：30 分钟（§2.11.1）。
5. **已确认（用户 2026-11-29）** · **提醒用哪种语言**：跟随该会话最近一条用户消息（含汉字用中文，否则英文）（§2.11.7）。
6. **已确认（用户 2026-11-29）** · **环境变量名与总开关**：`DSH_SLATE_REMINDERS=off|restrained|standard|active`；总开关关掉等同「关闭」但保留所选档（§2.11.3）。
7. **已确认（用户 2026-11-29）** · **Dock 短句里「提醒未回应」的位置与文案**：排在 `interrupted` 之后、`running` 之前；`{n} 未回应` / `{n} unanswered`（§4.8.1）。0.2.1 起改叫 `{n} 要你看` / `{n} for you`（用户 2026-12-04）。
8. **已确认（用户 2026-11-29）** · **冰蓝期间出现报错时显示哪种颜色**：红优先显示，`flashUntil` 不清零，红解除后若仍在 8 秒内回到冰蓝（§4.8.2）。
9. **已确认（用户 2026-11-29）** · **减少动效时是否保留静态形状**：保留等你处理的空心节点和不可用的虚线（不是动效），其余只变色（§4.8.3）。
10. **已确认（用户 2026-11-29）** · **带提醒行的会话行高度**：74±1px（2 行 54px + 提醒行 18px + 间距）（§4.3、X15）。
11. **已确认（用户 2026-11-29）** · **`idle` 会话是否还在 `当前项目` 出现**：不出现（P4 只有需要确认、运行中、近期完成）（§4.2.1）。
12. **已确认（用户 2026-11-29）** · **回来摘要的「离开」阈值**：所有窗口不可见持续 ≥ 30 分钟（§2.13）。
13. **已确认（用户 2026-11-29）** · **清单的项目根（多 worktree 时）**：先看主工作树根，找不到再看侧栏所在会话的工作树根（§2.12.1）。
14. **已确认（用户 2026-11-29）** · **「中断续跑」与「让模型新建 PROGRESS.md」的固定措辞**：采用正文里的文本（§4.4、§2.12.5）。
15. **已确认（用户 2026-11-29）** · **旧目标的去处**：不在项目板显示（§2.9.6）。2026-11-30 起也不再导出，见 #17。
16. **已确认（用户 2026-11-29）** · **强度档的英文名**：`Off / Light / Standard / Active`（§4.9.4）。
17. **已确认（用户 2026-11-30）** · **「旧版记录」卡片**：去掉。设置页不再列出、导出 0.1.x 旧记录，连同导出代码、RPC、i18n、样式一并删除；旧文件保留在 `~/.dsh/storages/dsh-slate/projects/`，不删不改；迁移不变（§2.9.4、§2.9.6、§4.9.2）。
18. **已确认（用户 2026-12-12）** · **Strata（或 Mem0）升大版本后三件套是否继续联动**：继续联动，取代 2026-12-03 的「只提示需要更新 Slate」。做法：`version` 只表示提供到哪一级，新版本只增不改；真要破坏老读者时提供方用 `compat` 声明，读方据此判断（§3.1 第 5 条，`plugin/src/family.js` 三边同步）。

另有需要兄弟插件回答的事项（不由用户定），2026-12-03 已全部答复，状态与退路见 §3.6.1：Strata S1 已定、等实现（v2 `lines()`，交接线 `max(0, autoFoldPct − 0.05)`），S2、S3 已确认；Mem0 M1、M3 已确认，M2 方案已定、等实现。
