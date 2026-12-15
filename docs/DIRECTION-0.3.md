# DSH-Slate 0.3.x direction: live project truth, seamless handoff & self-learned corrections

English is the default; the Chinese version follows below ([简体中文](#zh)).

> **Status: design proposal (revised).** This document captures the confirmed 0.3.x direction after consolidating design reviews and the status-overlay prototype. It contains no implementation, changes no behaviour of the current release, and implementation PRs will each carry their own spec and acceptance items. Details marked *Open question* remain to be decided.

## English

### 1. Positioning & retirement boundaries

DSH's built-in **Timeline** now covers per-project session lists, running/completed status, periodic reports, and pending actions. Slate retires everything that duplicates the host Timeline and narrows to what the host cannot easily replace:

> **Core mission:** Automatically maintain a project's live truth, hand off seamlessly to new conversations, and learn project corrections for quiet in-context injection.

- **Retired:** The right-hand side panel (Projects tab / board) and the 0.2.x fixed 8-kind behavioral reminder engine (levels, waking stopped sessions) give way to the host Timeline. The 0.2.x reminder engine and generic behavioral rule learning are frozen (critical fixes only, no new reminder kinds).
- **Retained & reused foundation:**
  - **Session capture** (tracker, discovery, identity, redaction) — extended to cache recent user messages with their `message id` so quoted-word verification can run deterministically;
  - **AC-08 evidence parsing** (exit-code echoes, masked pipes, retry vs. real failure) as the primary source of execution evidence;
  - **Optional decision-model framework** from 0.2.x (re-scoped in §4) and **`family.js`** sibling-plugin contracts.

### 2. Dual-mode truth storage (managed vs. repo `docs/`)

To avoid polluting small projects and non-code workspaces while still giving engineering repositories versioned files the user owns, Slate supports two storage modes:

- **General projects / default mode (internal managed truth):** Slate stores lightweight project truth internally with zero file intrusion—keeping the workspace and `git status` clean and removing cold-start friction for non-code tasks or quick workspaces.
- **Engineering projects (`docs/` mode):** Projects can initialize or migrate into repository `docs/` files (`docs/.slate.json` + a `slate_init` tool protected by a one-time token, matching DSH-Mem0's setup pattern):

| File | Contents | Required source |
|---|---|---|
| `CONTEXT.md` | Terms, conventions, **How to verify** (commands & expected pass count), module map | Actual usage in code or captured sessions |
| `SPEC.md` | Goals, acceptance items, milestones | Verified quote of the user's own words |
| `PROGRESS.md` | Current state, next steps, open decisions, hand-overs | Execution evidence (exit code, diff, commit id) |
| `docs/adr/` (DECISIONS) | Append-only decision records, including failed approaches ("do not do this") | User's own words, or a plan the user confirmed |

`CHANGELOG` and release notes are **not** managed by Slate; they stay with the project's existing release process.

During `docs/` initialization (read-only scan → conflict check → model draft with token cost shown upfront → section-by-section review → write without committing), `AGENTS.md` / `CLAUDE.md` keep agent rules intact (`AGENTS.md` is untouched by default; at most a one-line pointer is proposed), and an existing root `PROGRESS.md` may be migrated or left in place with its path recorded in `docs/.slate.json`.

#### Single write path, trust checks & undo

- **Single queued write path:** The model edits project truth through Slate's tools (`slate_propose`, `slate_record`). Slate serializes concurrent writes across sessions so parallel sessions do not overwrite each other, and validates the required source before writing.
- **Bypass detection:** If managed `docs/` files are modified externally outside Slate tools, Slate detects the drift (e.g., hash mismatch), flags the edit as an unverified change in the popover, and injects a verification/correction note when appropriate.
- **Deterministic quote verification:** Quotes for `SPEC.md` and DECISIONS are matched deterministically against captured user messages (supporting whitespace normalization or direct `userMessageId` reference so minor formatting or redaction differences do not cause false blocks), and the `message id` is stored with the change. Missing sources on `SPEC.md` are hard-blocked.
- **Autonomy levels:** **Fully automatic** (apply & list) · **Default** (auto for non-`SPEC`, verified user quote required for `SPEC.md`) · **Confirm every change** (hold until user approves).
- **Patch-based undo & diff inspection:** Every change stores a patch and base-text hash (independent of `git revert`, reporting a conflict if manually edited afterward). **In the popover, users can expand every automatic edit's diff and source quote/evidence directly and undo it in one click.**

### 3. Seamless handoff

When a new conversation starts, Slate removes manual context-rebuilding without interrupting the user:

- **Silent first-turn injection:** On the first turn of a new conversation, Slate silently injects a minimal handoff bundle covering **Current state**, **Agreed redlines / decisions**, and **Open issues & parallel file conflicts**, each tagged with its source (`PROGRESS.md`, `adr/xxxx`, `SPEC.md`, or recent session capture).
- **Never block the user with a popup:** If project truth or `docs/` lag behind recent commits or sessions, Slate does **not** interrupt the user with a modal before sending. Instead, it automatically combines existing truth with recent captured evidence and git commits to backfill on the fly and complete the handoff seamlessly.
- **Explicit visibility & one-click sync:** The status-bar briefly flashes a 4-second confirmation pill on handoff, and the status-bar popover explicitly records each handoff—showing what was handed off, its sources, whether a temporary backfill was synthesized due to stale docs, and a one-click **Sync to project truth / docs** button.

### 4. Dual-track self-learned corrections & quiet injection

Slate keeps the project on course without turning back into 0.2.x's noisy behavioral reminder engine:

- **Dual-track rule sources (both kept):**
  1. **Decision-model judgment:** Reuses the optional decision-model framework, strictly scoped to extracting project-specific user corrections, rejections ("do not do X"), and repeatedly emphasized conventions from sessions. It is toggleable/controllable and explicitly abandons 0.2.x's path of guessing generic 8-kind behavioral rules.
  2. **Manual rules & popover feedback:** Users can manually add project redlines/rules at any time, and can act directly on any recorded correction in the popover—confirming it as a persistent rule, undoing it, or clicking **"Don't block this again"** as negative feedback.
- **Quiet in-context injection:** Silent when work aligns with the baseline.
  - **2 hard blocks:** Editing `SPEC.md` without a verified source; claiming completion while the test count is below `CONTEXT.md`'s baseline.
  - **High-signal soft hints:** Contradicting a recorded decision or learned rule; terminology mismatch against `CONTEXT.md`; out-of-scope changes against `SPEC.md`; claiming completion without evidence; parallel sessions modifying the same file.
- **Noise control & auditability:** Each soft hint is injected at most once per session with a per-turn token cap. Every injection leaves an auditable entry in the popover showing its basis, with a one-click mute/dismiss control that feeds back into future filtering.

### 5. Trio ecosystem synergy (static layering + dynamic closed loop)

Slate works standalone. When sibling plugins are installed, the three plugins form a complementary pipeline while respecting `family.js` contracts:

#### With DSH-Strata (layered restorable memory: L1 cards / L2 `compress` or model-free extract / L3 local archives)
1. **L3 evidence pointers:** `PROGRESS` evidence links point to Strata L3 archives so raw outputs can be opened on demand without Slate duplicating large logs.
2. **Capture truth on fold:** Although L3 keeps full archives, folded turns leave active attention. When Strata lands an L2 fold or model-free auto-extract, it emits a lightweight event carrying the L3 pointer (*contract to be agreed with Strata*), allowing Slate to extract confirmed decisions, user corrections, and milestone evidence into project truth with that L3 pointer attached.
3. **Terminology & redlines in `compress`:** When the model calls Strata `compress` to author an L2 summary, it reads Slate's `CONTEXT` glossary and active project redlines so terms remain consistent and constraints are not summarized away (preserving Strata auto-extract's zero-model-call rule).
4. **Context-pressure awareness & pre-warming:** Slate reuses `strataBudget` v2 (`lines()`) to gauge long-session pressure and pre-warm handoff bundles in the background (without nagging the user to open a new window), while honoring `source.form === 'notice'` courtesy.

#### With DSH-Mem0
1. **Static hard boundary:** Project-scoped facts live in Slate (`CONTEXT` / managed truth); cross-project user preferences live in Mem0. Before saving a project-scoped fact, Mem0 checks Slate to avoid duplication (*contract to be coordinated with Mem0*).
2. **Stale-memory co-review:** When Slate marks a decision superseded/deprecated or a milestone complete, it notifies Mem0 (or Mem0 queries Slate during periodic review) to down-rank or expire outdated project memories so old and new facts do not contradict (*contract to be coordinated with Mem0*).
3. **Cross-project promotion of corrections:** When a correction rule learned via Slate's dual-track pipeline recurs across multiple projects (or is explicitly promoted by the user), Slate can push it to Mem0 to graduate into a global user preference (*contract to be coordinated with Mem0*).

#### Unified context courtesy (`family.js`)
At session start, Mem0 (user preferences) and Slate (project truth handoff) deduplicate and share a strict token budget; mid-session, Strata and Slate preserve `pre-step` single-notice courtesy.

### 6. UI consolidation (status-bar icon + popover, no side panel)

No side panel. Slate surfaces through a status-bar icon (with an unread dot when attention is needed), a 4-second status-bar flash pill on automatic handoff, and a focused popover card. Activity-feed summaries that overlap with the host Timeline (such as "Completed today") are dropped.

The popover focuses on **4 core blocks**:

1. **Needs attention:** Parallel sessions editing the same file (with optional heuristic recommendation on which session to pause), stale-doc alerts with one-click sync.
2. **Handoff log:** Recent new-conversation handoffs, injected items with source tags, and temporary-backfill status with one-click sync back to docs.
3. **Truth edit trail:** Auto-maintained changes with **expandable diff, source quote/evidence, and one-click undo** (plus pending approvals under *Confirm every change*).
4. **Corrections & rules:** Quiet-injection traces with basis, manual rule entry, confirm-as-rule and **"Don't block again"** feedback controls, plus the engineering-project **"Initialize into `docs/`"** entry (full document views or section-by-section init review open in a dedicated larger view/window on demand).

### 7. Phased rollout & cross-repo coordination

#### Milestones
- **M1 (Core loop):** Internal managed truth for general/default projects, extended user-message + `message id` capture, seamless first-turn handoff with silent backfill, and the 4-block status-bar popover with expandable diff & undo.
- **M2 (Engineering `docs/` & trust):** `docs/.slate.json` + `slate_init` flow with section-by-section review, queued single write path (`slate_propose`/`slate_record`), quote normalization/`userMessageId` checks, and external-edit bypass detection.
- **M3 (Dual-track learning & trio synergy):** Decision-model correction extraction + manual/"Don't block again" loop, and cross-plugin protocols with Strata and Mem0.

#### Cross-repo coordination checklist
- **DSH-Strata:** (1) Lightweight event on L2 fold / auto-extract landing carrying the L3 archive pointer; (2) `compress` reading Slate `CONTEXT` terms and active redlines; (3) continued `strataBudget` v2 (`lines()`) and `pre-step` notice courtesy.
- **DSH-Mem0:** (1) Pre-save deduplication check against Slate `CONTEXT` / managed truth; (2) stale-memory down-rank / expiry sync when Slate supersedes a decision or finishes a milestone; (3) API to promote recurring project corrections into global user preferences.

#### Open questions
- *Open question 1 (Initialization execution):* Should first-time `docs/` initialization run in a dedicated, visible conversation (recommended) or in the background (with later **Rescan** runs in the background)?
- *Open question 2 (Parallel conflict action):* When two sessions edit the same file, should Slate suggest pausing the later-started session via a simple deterministic heuristic, or leave choosing which session to pause entirely to the user?
- *Open question 3 (Release sequencing):* Ship the pending `main` fixes first as `0.2.10` before starting `0.3.0`, or branch `0.3.0` directly?

---

<a name="zh"></a>

## 简体中文

> **状态：设计提案（修订版）。** 本文汇总 0.3.x 方向讨论与状态栏悬浮卡原型后的定稿口径，不含代码实现，不改变当前线上版本行为；后续各实现 PR 将分别携带独立规格与验收项。标为「未决」的条目仍待最终拍板。

### 1. 定位与退场边界

DSH 宿主内置的「时间线」已覆盖按项目的会话列表、运行/完成状态、周期报告与待操作。Slate 退掉与宿主时间线重叠的部分，收口到宿主不易替代的差异化价值：

> **一句话主旨：自动维护项目活真相 + 新对话精准无感交接 + 自学习纠偏与无感注入。**

- **退场与冻结：** 退役右侧栏（「项目」Tab 与看板）以及 0.2.x 固定的 8 类行为提醒引擎（含档位与唤醒已停止会话），让位给宿主时间线；0.2.x 提醒引擎与旧版通用行为规则学习冻结（只修严重问题，不再扩展新提醒种类）。
- **保留与复用底座：**
  - **会话采集**（tracker、discovery、identity、脱敏）——注明需补全近期用户消息缓存与 `message id` 留存，以支撑原话确定性验真；
  - **AC-08 证据解析**（退出码回显、被管道遮蔽的结果、重试与真失败的区分），继续作为执行证据来源；
  - **0.2.x 现有可选决策模型框架**（在第 4 节重新聚焦用途）与 **`family.js`** 兄弟插件契约层。

### 2. 双模式真相存储（托管 vs 工程 `docs/`）

为兼顾零侵入冷启动与工程仓库的可版本化诉求，Slate 采用双模式真相存储：

- **通用项目 / 默认态（内部托管轻量真相）：** 由 Slate 内部托管轻量项目真相，零文件侵入，不弄脏工作区或 `git status`，解决小项目与非代码任务的冷启动门槛。
- **工程项目（`docs/` 模式）：** 可经初始化（检测 `docs/.slate.json` + 受一次性 token 保护的 `slate_init` 工具，同 DSH-Mem0 初始化模式）迁移或进入仓库 `docs/`：

| 文件 | 内容 | 必需的来源 |
|---|---|---|
| `CONTEXT.md` | 术语与领域知识、约定、「如何验证」（测试命令与预期通过数）、简短模块地图 | 代码或会话中的实际用法 |
| `SPEC.md` | 要做什么、验收项、里程碑 | 经过验真的用户原话引用 |
| `PROGRESS.md` | 现状、下一步、待决定、交接 | 执行证据（退出码、diff、commit id） |
| `docs/adr/`（DECISIONS） | 只追加的决策记录；失败方案也记作「不要这样做」 | 用户原话，或用户确认过的方案 |

`CHANGELOG` 与发版说明**不归 Slate 管**，仍由项目原有发版流程维护。

工程初始化流程为：**只读扫描 → 冲突处理 → 模型起草（先显示 token 成本）→ 按节审阅 → 写入但不自动提交**。`AGENTS.md` / `CLAUDE.md` 保留 agent 规则（默认不改 `AGENTS.md`，最多提议加一行指针）；旧的根目录 `PROGRESS.md` 可迁移也可原地保留，路径记入 `docs/.slate.json`。

#### 统一写入、信任校验与撤销

- **单入口排队写入：** 模型不直接改这些文件，所有改动走 Slate 工具（如 `slate_propose`、`slate_record`）。单入口负责并发排队顺序写入（避免多会话覆盖）与写入前来源校验。
- **防绕过检测：** 若托管中的 `docs/` 文件被外部或绕过工具直接修改，Slate 通过比对哈希检测到偏离后，在浮窗标为「未验真改动」并按需注入核验/纠偏提示。
- **原话确定性验真：** `SPEC.md` 与 DECISIONS 的用户原话引用，在已采集的用户消息中做确定性匹配（支持空白归一化或直接引用 `userMessageId`，避免因脱敏/换行微差造成误拦截），并将 `message id` 随改动一并记录；无来源改 `SPEC.md` 硬拦截。
- **三档自主度：** **全自动**（直接写入并列出）· **默认**（非 `SPEC` 自动写入，改 `SPEC.md` 须验真用户原话）· **每次都确认**（用户批准前不写入）。
- **补丁撤销与 diff 展开：** 每次改动保存补丁和所基于文本的哈希（不依赖 `git revert`，若该段之后被人手改过则报冲突不硬覆盖）。**浮窗中可直接展开查看每次自动改动的 diff 与原话/证据来源，并一键撤销。**

### 3. 无感交接（Handoff）

新对话启动时，Slate 自动完成上下文衔接，做到精准且零打扰：

- **首轮开场静默注入：** 新对话第一轮静默注入极简交接包，包含**现状**、**已定红线/决策**、**未解事项与并行文件冲突**，每条均附带来源标签（`PROGRESS.md`、`adr/xxxx`、`SPEC.md` 或近期采集）。
- **绝不弹窗打断用户：** 当文档落后于最新代码提交或会话进度时，Slate **不弹阻断框卡住用户发消息**，而是自动结合现有文档/托管真相与最近采集证据、git 提交即时补齐，完成无感交接。
- **浮窗显式留痕与一键同步：** 交接完成时状态栏闪现 4 秒轻提示；状态栏浮窗中显式展示刚交接的内容、出处、是否因文档落后做了临时补齐，并提供**一键同步回文档/项目真相**入口。

### 4. 自学习纠偏 + 无感注入（双轨）

不走 0.2.x 猜测通用 8 类行为规则的扩张路线，改为高信号、可控的双轨纠偏：

- **双轨来源均保留：**
  1. **决策模型判断：** 复用 0.2.x 可选决策模型框架，专门聚焦从会话中识别**用户纠偏、明确否决（「不要这样做」）与反复强调的项目规矩**；全程可控可关，不再学习通用行为提醒规则。
  2. **手动添加与浮窗反馈：** 支持用户在浮窗中手动添加项目红线/规矩；也支持对浮窗里记录的单次纠偏点击**确认为长期规矩**、**撤销**或**「以后别拦」**，形成正/负反馈闭环。
- **无感注入：** 平时完全静音，仅在偏离时向模型上下文注入：
  - **2 类硬拦截：** 未经原话验真修改 `SPEC.md`；声称完成但测试数低于 `CONTEXT.md` 基线。
  - **高信号软提示：** 违背已定决策或自学习规矩；术语与 `CONTEXT.md` 不一致；改动超出 `SPEC.md` 范围；声称完成但缺少证据；并行会话修改同一文件冲突。
- **降噪与可审计：** 同一软提示每会话最多注入一次且受每轮 token 上限约束；每次注入都在浮窗留痕（含依据），并可一键关闭形成负反馈。

### 5. 三件套生态联动（静态分层 + 动态闭环；单装均可用）

Slate 独立安装即可完整使用；同时装有兄弟插件时，通过 `family.js` 契约形成生态壁垒：

#### 与 DSH-Strata 联动（严格贴合 Strata 分层可还原架构：L1 确定性卡片 / L2 模型 `compress` 摘要或无模型自动摘录 / L3 全量本地存档）
1. **L3 证据指针：** `PROGRESS` 中的证据链接直接指向 Strata L3 存档，需要时可点开看原文，Slate 不重复存储大段原始输出。
2. **折叠落地顺手沉淀真相：** L3 虽不丢原文，但被折轮次会沉出当前注意力。Strata 在 L2 折叠或无模型自动摘录落地时发出轻量事件（携带该 L3 指针，*待与 Strata 约定事件接口*），Slate 顺手从中抽提拍板决定、用户纠偏与阶段证据写入项目真相，并挂上该 L3 指针。
3. **`compress` 读写一致：** 模型调用 Strata `compress` 写 L2 摘要时，读取 Slate 的 `CONTEXT` 术语表与当前生效项目红线，确保术语一致、关键约束不被概括丢失（同时不破坏 Strata 自动摘录「不调模型」的原则）。
4. **水位感知与交接预热：** 复用现有 `strataBudget` v2（`lines()`）感知长会话上下文水位，在后台预热新对话交接包（不催促用户换窗口），并继续保持 `source.form === 'notice'` 礼让。

#### 与 DSH-Mem0 联动
1. **静态硬边界：** 项目内事实归 Slate（`CONTEXT` / 托管真相），跨项目用户偏好归 Mem0。请求 Mem0 保存项目事实前先查 Slate 去重，已记录的不再重复存（*待与 Mem0 协调*）。
2. **过期记忆联审：** Slate 标记某决策「推翻/废弃」或阶段完成时，通知 Mem0（或 Mem0 巡检时查询 Slate）给对应旧项目记忆降权或标过期，杜绝新旧事实打架（*待与 Mem0 协调*）。
3. **纠偏跨项目升维：** Slate 双轨自学习沉淀的纠偏规矩在多个项目重复出现（或用户手动点选升级）时，可推送给 Mem0 升级为全局个人习惯（*待与 Mem0 协调*）。

#### 统一上下文礼让（`family.js`）
会话开场由 Mem0（个人偏好）+ Slate（项目真相交接）协同去重并控制总预算；会话盘中由 Strata + Slate 延续 `pre-step` 单条礼让。

### 6. 界面收口（状态栏图标 + 浮窗，无侧栏）

取消右侧栏看板，保留**状态栏图标 + 4 秒交接轻提示 + 浮窗**形态，并砍掉「今天做完了」等与宿主时间线重叠的流水汇总。

浮窗聚焦 **4 块核心信息**：

1. **需关注项：** 并行会话改同文件冲突（可附轻量暂停建议）、文档落后提醒与一键同步。
2. **新对话交接记录：** 近期交接内容、来源标签、是否因文档落后做过临时补齐及一键回写入口。
3. **真相改动留痕：** 自动改动列表，**支持直接展开查看 diff 与原话/证据来源，并一键撤销**（*每次都确认* 档位下的待审批改动亦在此处理）。
4. **纠偏与规矩：** 静默注入留痕与依据、手动添加项目红线、「确认为规矩 / 以后别拦」负反馈开关，以及工程项目的**「初始化进入 `docs/`」**入口（查看完整文档或初始化按节审阅可按需展开独立大视图）。

### 7. 分阶段落地与跨仓协调清单

#### 分阶段里程碑
- **M1（核心闭环）：** 通用/默认态内部托管轻量真相 + 近期用户消息与 `message id` 采集补全 + 首轮无感交接与自动临时补齐 + 收口 4 块浮窗（含展开 diff 与一键撤销）。
- **M2（工程 `docs/` 与写入信任）：** `docs/.slate.json` + `slate_init` 按节审阅初始化 + 单入口排队写工具（`slate_propose`/`slate_record`）+ 原话归一化/`userMessageId` 验真 + 外部修改绕过检测。
- **M3（双轨自学习与三件套联动）：** 决策模型纠偏抽取 + 手动/「以后别拦」闭环 + Strata / Mem0 跨插件联调协议落地。

#### 待协调接口清单
- **DSH-Strata：** ① L2 折叠/自动摘录落地轻量事件（附 L3 存档指针）；② `compress` 读取 Slate `CONTEXT` 术语与生效红线；③ 延续 `strataBudget` v2（`lines()`）与 `pre-step` 礼让。
- **DSH-Mem0：** ① 保存项目事实前的 `CONTEXT`/托管真相去重查询；② 决策废弃/阶段完成时的旧记忆降权/标过期联审接口；③ 跨项目纠偏规则升维为全局偏好的推送接口。

#### 精简后的未决项
- *未决 1（首次初始化运行位置）：* 工程项目首次 `docs/` 初始化是在专门的可见对话里跑（推荐），还是在后台跑（后续「重新扫描」可在后台跑）？
- *未决 2（并行改同文件处理）：* 并行冲突时，浮窗是用极简确定性规则推荐「先停后开始的会话」，还是仅提示冲突由用户自选？
- *未决 3（发版节奏）：* 是先将 `main` 上待发的 PR #49–#51 发一版 `0.2.10`，再开启 `0.3.0` 开发分支，还是直接切入 `0.3.0`？
