# DSH-Slate 0.3.x direction: project documents, seamless handoff & learned project rules

English is the default; the Chinese version follows below ([简体中文](#zh)).

> **Status: design proposal (revised).** This document captures the confirmed 0.3.x direction after consolidating design reviews and the status-overlay prototype. It contains no implementation, changes no behaviour of the current release, and implementation PRs will each carry their own spec and acceptance items. Details marked *Open question* remain to be decided.

## English

### 1. Positioning & what retires

DSH's built-in **Timeline** now covers per-project session lists, running/completed status, periodic reports, and pending actions. Slate drops everything that duplicates the host Timeline and focuses on what the host cannot easily replace:

> **Core mission:** Keep project documents up to date automatically, hand off smoothly to new conversations, and learn project rules from sessions to nudge the model when it drifts.

- **Retired / frozen:** The right-hand side panel (Projects tab and board) and the 0.2.x fixed 8-kind behavioral reminder engine (levels, waking stopped sessions) give way to the host Timeline. The 0.2.x reminder engine and generic behavioral rule learning are frozen (critical fixes only, no new reminder kinds).
- **Kept and reused:**
  - **Session capture** (tracker, discovery, identity, redaction) — extended to cache recent user messages with their `message id` so quoted-word checks can run deterministically;
  - **AC-08 evidence parsing** (exit-code echoes, masked pipes, retry vs. real failure) as the primary source of execution evidence;
  - **Optional decision-model framework** from 0.2.x (re-scoped in §4) and **`family.js`** sibling-plugin contracts.

### 2. Two storage modes: managed records vs. repo `docs/`

To keep small projects and non-code workspaces clean while giving engineering repositories versioned files the user owns, Slate supports two storage modes:

- **Small / non-code projects (default, managed inside Slate):** Slate stores lightweight progress, conventions, and rules internally without creating any files in the workspace—keeping `git status` clean and avoiding setup friction when starting out.
- **Engineering projects (`docs/` mode):** Projects can initialize or migrate into repository `docs/` files (`docs/.slate.json` + a `slate_init` tool protected by a one-time token, matching DSH-Mem0's setup pattern):

| File | Contents | Required source |
|---|---|---|
| `CONTEXT.md` | Terms, conventions, **How to verify** (commands & expected pass count), module map | Actual usage in code or captured sessions |
| `SPEC.md` | Goals, acceptance items, milestones | Matched quote of the user's own words |
| `PROGRESS.md` | Current state, next steps, open decisions, hand-overs | Execution evidence (exit code, diff, commit id) |
| `docs/adr/` (DECISIONS) | Append-only decision records, including failed approaches ("do not do this") | User's own words, or a plan the user confirmed |

`CHANGELOG` and release notes are **not** managed by Slate; they stay with the project's existing release process.

Initializing `docs/` follows five steps: read-only scan → conflict handling (`AGENTS.md` / `CLAUDE.md` keep agent rules intact and `AGENTS.md` is untouched by default, at most proposing a one-line pointer; an existing root `PROGRESS.md` can stay in place with its path stored in `docs/.slate.json`) → token cost shown before drafting (`SPEC.md` never invents missing requirements, leaving gaps as open questions) → section-by-section review → write to `docs/` without running `git commit`.

#### Single write path, source checks & undo

- **Queued single write path:** The model updates project documents through Slate's tools (`slate_propose`, `slate_record`). Slate serializes concurrent writes across sessions so parallel sessions do not overwrite each other, and checks the required source before writing.
- **Detecting direct file edits:** If managed `docs/` files are modified externally outside Slate tools, Slate detects the hash mismatch, marks the change as unverified in the popover, and warns the model or user when needed.
- **Deterministic quote matching:** Quotes for `SPEC.md` and DECISIONS are matched deterministically against captured user messages (supporting whitespace normalization or direct `userMessageId` reference so minor formatting or redaction differences do not cause false blocks), and the `message id` is stored with the change. Editing `SPEC.md` without a matching quote is blocked outright.
- **Autonomy levels:** **Fully automatic** (apply and list) · **Default** (auto for non-`SPEC`, matched user quote required for `SPEC.md`) · **Confirm every change** (wait for user approval before writing).
- **Patch-based undo & diff inspection:** Every edit stores a patch and base-text hash (independent of `git revert`, reporting a conflict if that section was edited by hand afterward). **In the popover, users can expand every automatic edit's diff and source quote/evidence directly and undo it in one click.**

### 3. Seamless handoff

When a new conversation starts, Slate passes context over without interrupting the user:

- **Silent first-turn injection:** On the first turn of a new conversation, Slate quietly injects a concise handoff summary covering **Current stage**, **Agreed rules / do-not-revisit decisions**, and **Open issues & parallel file conflicts**, each tagged with its source (`PROGRESS.md`, `adr/xxxx`, `SPEC.md`, or recent capture).
- **Never block the user with a popup:** If project documents lag behind recent commits or sessions, Slate does **not** interrupt the user with a modal before sending. Instead, it automatically combines existing documents with recent test runs and git commits to fill the gap and complete the handoff.
- **Visible record & one-click sync:** The status bar briefly flashes a 4-second confirmation pill on handoff, and the status-bar popover lists recent handoffs—showing what was handed off, its sources, whether temporary backfill was used because docs were outdated, and a one-click **Sync back to docs** button.

### 4. Learned project rules & quiet reminders (two sources)

Instead of reviving 0.2.x's 8 generic behavioral reminder kinds, Slate uses two focused rule sources and stays silent unless the model drifts:

- **Two rule sources (both kept):**
  1. **Decision-model judgment:** Reuses the optional decision-model framework, strictly scoped to extracting user corrections, explicit rejections ("do not do X"), and repeatedly emphasized project rules from sessions. It can be toggled off at any time and never guesses generic behavioral habits.
  2. **Manual rules & popover actions:** Users can add project rules manually at any time, and can act directly on any reminder in the popover—saving it as a permanent rule, undoing it, or clicking **"Don't block this again"**.
- **Quiet in-context reminders:** Silent while work matches the project's docs and rules.
  - **2 direct blocks:** Editing `SPEC.md` without a matching user quote; claiming completion while the test count is below the last count recorded in `CONTEXT.md`.
  - **Gentle reminders:** Contradicting a recorded decision or learned rule; terminology mismatch against `CONTEXT.md`; changes outside `SPEC.md` scope; claiming completion without evidence; parallel sessions editing the same file.
- **Noise control & auditability:** Each gentle reminder is injected at most once per session with a per-turn token cap. Every reminder is logged in the popover with its reason and exact text sent to the model, and can be muted in one click.

### 5. Working with sibling plugins (works standalone too)

Slate works standalone. When Strata and Mem0 are installed, they complement each other while respecting `family.js` contracts:

#### With DSH-Strata (layered restorable memory: L1 cards / L2 `compress` or model-free extract / L3 local archives)
1. **Links to Strata L3 archives:** `PROGRESS` entries store `strata://archive/...` links pointing to Strata L3 archives (`strataArchive` v1 read-only inspection) so users can open raw logs on demand without Slate duplicating large outputs.
2. **Capture decisions when Strata folds:** Even though L3 preserves raw logs, folded turns leave active attention. When Strata finishes an L2 fold or model-free auto-extract, it emits `strata/fold-landed` carrying `archiveRef` via `setImmediate`, allowing Slate to capture confirmed decisions, user corrections, and milestone evidence with that link attached.
3. **Shared terms and rules during `compress`:** When the model invokes Strata `compress` to write an L2 summary, it reads `slateContext.promptTerms()` (`CONTEXT` terms and active project rules, deterministically ordered and truncated to `maxChars`, default `800`) so terminology stays consistent and constraints are not summarized away (preserving Strata auto-extract's zero-model-call rule).
4. **Preparing handoffs early:** Slate reuses `strataBudget` v2 (`lines()`) to watch long-session context usage and prepare the next handoff summary in the background (without nagging the user to switch windows), while honoring `source.form === 'notice'` turn-taking.

#### With DSH-Mem0
1. **Project identity, clear split & deduplication:** When Mem0 is active, Slate adopts `mem0Context.projectOf()` (`projectId` and `aliases`). Project-specific facts live in Slate (`CONTEXT` / managed records); before saving an inferred `project`-partition memory (local `oss` backend), Mem0 reads `slateContext.projectFacts()` to avoid duplicating facts Slate already holds.
2. **Session-start summary split:** At the start of each session, Mem0 checks `slateContext.isManagedProject()` once and locks the result for that session. Only when the project is managed by Slate (has `docs/.slate.json` or at least one non-empty managed doc record) does Mem0 inject solely `# Global` preferences while Slate injects project handoff; unmanaged projects keep Mem0's normal project background injection.
3. **Expiring outdated memories together:** When Slate marks a decision superseded, it emits `slate/decision-superseded` (in addition to keeping `slate/milestone-accepted`, with no `slate/milestone-completed` event); Mem0 lowers recall weight for matching old `project`-partition memories (exempting pinned, manual, and global entries) and lets users restore or delete them in the UI, while periodic maintenance cross-checks `projectFacts({ includeSuperseded: true })`.
4. **Promoting recurring rules to global preferences:** When a rule learned or added in Slate recurs across multiple projects (or the user promotes it manually), Slate pushes it to Mem0 via `mem0Sync.promoteRule()` (`confirmedByUser === true`, across `oss` / `server` / `platform`).

#### Coordinated context turn-taking (`family.js`)
At session start, Mem0 (injecting `# Global` in Slate-managed projects, or normal project background otherwise) and Slate (`slate/handoff`) keep clean boundaries; mid-session, Strata and Slate keep the `pre-step` one-notice-at-a-time rule.

### 6. UI (status-bar icon + 4-tab popover, no side panel)

No side panel. Slate drops activity-feed summaries that overlap with the host Timeline (such as "Completed today") and surfaces through a status-bar icon (with an indicator dot when something needs attention), a 4-second handoff flash pill, and a **4-tab status popover** (**Overview / Docs / Rules / Ecosystem**):

1. **Overview tab:** Two sessions editing the same file (with an optional suggestion on which to pause), outdated-doc alerts with one-click sync, and **recent handoffs** (what was handed off, source tags, temporary backfill indicator, and one-click sync back to docs).
2. **Docs tab:** **Automatic doc edits** with expandable diff, source quote/test evidence, and one-click undo (plus pending approvals under *Confirm every change*) and direct-edit mismatch notices.
3. **Rules tab:** Log of reminders sent to the model with reasons, manual rule input, save-as-rule and **"Don't block this again"** actions, plus rules recurring across projects ready to promote to Mem0.
4. **Ecosystem tab:** Live integration cards for DSH-Strata (L3 archive inspection & `strata/fold-landed` linkage) and DSH-Mem0 (global vs. project split, `# Global` promotion, and superseded-decision sync), plus the engineering-project **"Initialize `docs/`"** entry (full document previews and section-by-section init review open in a larger window on demand).

### 7. Rollout phases & cross-repo checklist

#### Milestones
- **M1 (Core loop):** Managed records (`v3/docs/<projectId>/`), extended user-message + `message id` capture, deterministic quote verification + unified write tools (`slate_propose` / `slate_record`), `slateContext` v1 service, seamless first-turn handoff with automatic backfill, and the 4-tab status-bar popover with diff preview & undo.
- **M2 (Engineering `docs/` & write guards):** `docs/.slate.json` + `slate_init` section-by-section setup, markdown sync in repo `docs/`, and direct-edit detection.
- **M3 (Learned rules & sibling integration):** Decision-model rule extraction + manual / "Don't block again" loop, and cross-plugin consumers with Strata (`strata/fold-landed` + `strataArchive` + `promptTerms`) and Mem0 (`mem0Sync` + `slate/decision-superseded` + `# Global` handoff split).

#### Cross-repo coordination checklist
- **DSH-Strata:** (1) `strata/fold-landed` payload extended with `archiveRef` and dispatched via `setImmediate`; (2) read-only `strataArchive` v1 service (`exists`, `get`); (3) `compress` reading `slateContext.promptTerms()`; (4) continued `strataBudget` v2 (`lines()`) and `pre-step` turn-taking.
- **DSH-Mem0:** (1) `mem0Context.projectOf()` alignment + pre-capture dedup against `slateContext.projectFacts()`; (2) `slateContext.isManagedProject()` session-start lock so Mem0 injects `# Global` only in Slate-managed projects; (3) `slate/milestone-accepted` + `slate/decision-superseded` sync (`slate/milestone-completed` dropped); (4) `mem0Sync` v1 (`promoteRule`) across `oss` / `server` / `platform`.

#### Open questions
- *Open question 1 (Where init runs):* Should first-time `docs/` initialization run in a dedicated visible conversation (recommended) or in the background (with later **Rescan** runs in the background)?
- *Open question 2 (Parallel file conflict):* When two sessions edit the same file, should Slate suggest pausing the later-started session using a simple deterministic rule, or let the user choose?
- *Open question 3 (Release order):* Ship pending `main` fixes first as `0.2.10` before starting `0.3.0`, or cut `0.3.0` directly?

---

<a name="zh"></a>

## 简体中文

> **状态：设计提案（修订版）。** 本文汇总了 0.3.x 方向讨论和状态栏浮窗原型后的最新方案，不含代码实现，也不改变当前线上版本行为；后续每个实现 PR 会各自带上详细规格和验收项。标为「未决」的地方还待最终定夺。

### 1. 定位和保留的部分

DSH 宿主自带的「时间线」已经覆盖了按项目看会话、运行和完成状态、周期报告以及待办操作。Slate 把和宿主时间线重叠的功能都退掉，只做宿主不容易替代的事情：

> **一句话定位：自动维护项目文档 + 新对话自然交接 + 从对话里学规则并顺手提醒 AI。**

- **不再做的：** 去掉右侧栏（「项目」Tab 和看板）以及 0.2.x 那套固定的 8 类行为提醒引擎（包括档位和唤醒已停止会话），交给宿主时间线。0.2.x 的提醒引擎和旧版行为规则学习就此冻结，以后只修严重 bug，不再加新功能。
- **留下来继续用的：**
  - **会话采集**（tracker、discovery、identity、脱敏）——需要补上近期用户消息和 `message id` 的缓存，方便后面核对原话；
  - **AC-08 证据解析**（退出码回显、管道遮蔽、区分重试和真失败），继续用来核对测试和命令结果；
  - **0.2.x 现有的可选决策模型框架**（第 4 节里专门用来学项目规则）和 **`family.js`** 兄弟插件对接层。

### 2. 两种存储方式：内部托管 vs 仓库 `docs/`

为了兼顾小项目不乱建文件、工程项目又能把文档放进 Git 自己管理，Slate 提供两种保存方式：

- **小项目或不写代码的任务（默认，Slate 内部托管）：** 进度、约定和规则只记在 Slate 自己的库里，不在项目里新建任何文件，`git status` 干干净净，刚开始用也没什么门槛。
- **工程项目（仓库 `docs/` 模式）：** 检测到 `docs/.slate.json` 或通过带一次性令牌的 `slate_init` 工具建档后，把文档写进仓库 `docs/` 下：

| 文件 | 放什么 | 改之前必须附上什么 |
|---|---|---|
| `CONTEXT.md` | 统一叫法、约定、「怎么验证」（测试命令和上次通过数）、模块地图 | 代码或对话里的实际用法 |
| `SPEC.md` | 要做什么、验收项、里程碑 | 能对上的用户原话 |
| `PROGRESS.md` | 当前阶段、下一步、待决定、交接 | 执行结果（退出码、diff、commit id） |
| `docs/adr/`（DECISIONS） | 只追加的决策记录，试错废弃的方案也记作「不要这样做」 | 用户原话，或用户确认过的方案 |

`CHANGELOG` 和发版说明**不归 Slate 管**，继续走项目原来的发版流程。

工程项目建 `docs/` 分五步：**只读扫描 → 处理旧文件 → 先报 token 花费再起草 → 按节看过 → 写入文件（不帮你 `git commit`）**。其中 `AGENTS.md` / `CLAUDE.md` 保留给 AI 的规则，**默认不改 `AGENTS.md`**，最多建议末尾加一行指路；根目录原来就有 `PROGRESS.md` 的话，可以搬进来也能留在原地，把路径记进 `docs/.slate.json` 就行。起草 `SPEC.md` 时，没说过的内容绝不瞎编，直接留白作待定问题。

#### 统一写入、来源核对和撤销

- **单入口排队写入：** AI 不直接改这些文档，所有修改都走 Slate 工具（如 `slate_propose`、`slate_record`）。多会话同时写时会排队依次写，不会互相盖掉，写之前先核对来源。
- **发现直接修改文件时提醒：** 如果外部或其它工具绕开 Slate 直接改了 `docs/`，Slate 比对文件哈希发现后，会在浮窗标成「未经核对」，必要时提醒 AI 或用户确认。
- **原话直接比对：** `SPEC.md` 和 DECISIONS 引用的用户原话，用程序在采集到的用户消息里直接匹配（允许空白符微调，也支持直接传 `userMessageId`，免得因为换行或脱敏微差误拦），并把 `message id` 一起记下来。找不到原话就想改 `SPEC.md`，会被直接拦下。
- **三档自主度：** **全自动**（直接写入并列出来）· **默认**（改 `SPEC.md` 必须能对上原话，其余自动写入）· **每次都确认**（你点同意前不写入文件）。
- **按补丁撤销、直接看改动：** 每次改动都保存补丁和当时那段文字的哈希（不靠 `git revert`）。如果这段后来被手改过，撤销时会提示冲突，不硬盖回去。**在浮窗里点开就能看到每次自动改动的 diff 和原话/测试来源，点一下就能撤销。**

### 3. 新对话自动交接

开新对话时，Slate 顺手把上次的上下文带过去，不打断你做事：

- **开场悄悄带进上下文：** 新对话第一轮，Slate 静默塞进一份精简交接包，包含**当前阶段**、**定死不再改什么**、**还没解决的问题和并行文件冲突**，每条都标明出自哪个文件或哪次测试。
- **绝不弹窗打断用户：** 就算文档几天没更新、落后于最近的代码提交和对话，Slate 也**不会弹窗卡住你发消息**，而是自动把现有文档和最近的测试结果、git 提交拼到一起，先补齐再交接。
- **浮窗里交代清楚、一键写回：** 交接完，状态栏会闪 4 秒小提示；点开浮窗能看到刚交接了什么、出处在哪、有没有因为文档旧了临时补齐，并能点一下「把补齐的内容写回文档」。

### 4. 两种来源学规则 + 静默提醒 AI

不再走 0.2.x 猜测通用 8 类行为规则的老路，改成更准、随时可控的两种来源，平时安静不打扰：

- **两种规则来源（都保留）：**
  1. **决策模型判断：** 复用 0.2.x 的可选决策模型，只专心从对话里找你纠正过 AI、明确说「不要这样做」或者反复强调的项目规则；随时可以关掉。
  2. **手动添加和浮窗点选：** 你在浮窗里随时能手动加规则；看到某条提醒，也能一键「存成固定规则」、撤销，或者点「以后别拦这条」让 Slate 记下来不再提醒。
- **平时静音，只在该拦时发给 AI：**
  - **2 类直接拦下：** 没找到用户原话就想改 `SPEC.md`；说做完了，但测试通过数比 `CONTEXT.md` 上次记录的少。
  - **顺手提醒（温和提醒）：** 违背已定决策或刚学到的规则；用词和 `CONTEXT.md` 不一致；改了超出 `SPEC.md` 范围的东西；说做完了但拿不出测试或提交证据；两个对话同时在改同一个文件。
- **控制打扰、有据可查：** 同一条顺手提醒，一个对话只发一次，每轮字数也有上限。每次发给 AI 的话和触发原因都会记在浮窗里，点开就能看，不喜欢可以直接关掉。

### 5. 三件套配合（单装也能用）

Slate 自己一个人装就能完整工作；如果同时装了 Strata 和 Mem0，三个插件按 `family.js` 约定配合：

#### 和 DSH-Strata 配合（L1 卡片 / L2 模型 `compress` 摘要或无模型自动摘录 / L3 本地全量存档）
1. **只存存档链接：** `PROGRESS` 里的证据保存指向 Strata L3 的 `strata://archive/...` 链接（通过只读服务 `strataArchive` v1 查看），想看原始输出时按需打开，Slate 不自己重复抄大段日志。
2. **折叠时顺手记下来：** L3 虽然保留了原文，但折叠掉的轮次会退出当前注意力。Strata 在 L2 折叠或自动摘录完成时通过 `setImmediate` 异步发出带有 `archiveRef` 的 `strata/fold-landed` 轻通知，Slate 顺手把里面拍板的决定、你纠正过的规则和阶段测试结果写进项目文档，并挂上这条存档链接。
3. **压缩摘要用同一套词和规则：** 模型调用 Strata `compress` 写 L2 摘要时，调用 `slateContext.promptTerms()` 读取 Slate 的 `CONTEXT` 术语表和生效中的规则（排序稳定、按 `maxChars` 截断，默认 `800` 字），免得用词跑偏或把关键限制总结没了（不破坏 Strata 自动摘录「不调模型」的原则）。
4. **看上下文占用提前准备：** 继续用 `strataBudget` v2 的 `lines()` 看长对话占了多少空间，提前在后台把下一轮交接内容准备好（不催你换窗口），并保持 `source.form === 'notice'` 错开发送。

#### 和 DSH-Mem0 配合
1. **项目标识对齐、分工与写前去重：** 装有 Mem0 时 Slate 优先复用 `mem0Context.projectOf()` 提供的项目 ID 与别名。项目里的事实放 Slate（`CONTEXT` 或内部托管记录），跨项目的个人偏好放 Mem0；本地 `oss` 后端写入项目分区记忆前，Mem0 先读取 `slateContext.projectFacts()` 去重，避免重复记录已有事实。
2. **开场摘要按项目是否由 Slate 托管分工：** 每次新对话首次拼装系统提示词时，Mem0 调用一次 `slateContext.isManagedProject()` 并锁定本会话结果：仅在 Slate 托管项目（存在 `docs/.slate.json` 或托管库至少有 1 条非空记录）中只注入 `# Global` 全局偏好，把项目上下文交接让给 Slate；普通未托管项目保持 Mem0 原有项目背景注入。
3. **旧决策作废同步：** Slate 把某条决策标成作废时，在保留 `slate/milestone-accepted` 的同时发出 `slate/decision-superseded` 事件（不再新增 `slate/milestone-completed`，避免阶段完成时因相似词误伤其它记忆）；Mem0 收到后对匹配的项目记忆调低召回权重并柔和标灰为 `已过时`（置顶、手动、全局记忆豁免），列表旁保留「恢复正常」和「删除」按钮，定期巡检也会用 `projectFacts({ includeSuperseded: true })` 补漏。
4. **多项目重复规则设成全局偏好：** Slate 里学到或手动记下的规则，如果在多个项目都出现过（或者你手动点一下），可经 `mem0Sync.promoteRule()`（需 `confirmedByUser === true`，兼容 `oss` / `server` / `platform`）存入 Mem0 全局偏好。

#### 错开发送和共用预算（`family.js`）
新对话开场时，Mem0（在 Slate 托管项目只送 `# Global`，普通项目送项目背景）与 Slate（`slate/handoff`）各司其职；对话中间，Strata 和 Slate 继续按 `pre-step` 一次只插一条的约定错开发送。

### 6. 界面（只有状态栏图标 + 4-Tab 浮窗，不要侧面板）

去掉侧面板，也砍掉「今天做完了」这类和宿主时间线重复的流水账。只保留**状态栏图标 + 4 秒交接小提示 + 4-Tab 状态浮窗**（**总览 / 文档 / 规则 / 协同**）：

1. **总览 Tab：** 两个对话改同一文件的冲突提醒（可附建议先停哪边）、文档旧了的一键同步，以及**给新对话交接过了**（最近交接了什么、出自哪里、有没有临时补齐、一键写回文档）。
2. **文档 Tab：** **文档自动改动记录**（展开看改动 diff 和原话/测试来源，一键撤销；开启「每次都确认」时，待你点同意的修改也列在这里）以及外部直接修改文件后的核对提示。
3. **规则 Tab：** 发给 AI 的提醒原文和依据、手动加规则、存成固定规则或「以后别拦」，以及可同步到 Mem0 全局偏好的跨项目规则。
4. **协同 Tab：** DSH-Strata（L3 存档原文按需查看与折叠提取联动）与 DSH-Mem0（全局与项目分工、`# Global` 写入、作废决策同步）实时协同状态，外加工程项目「帮它建一份 `docs/`」入口（要看完整文档或建文档按节确认时，点一下打开独立大窗口）。

### 7. 分阶段安排和待协调清单

#### 分阶段安排
- **M1（先把核心流程跑通）：** 内部托管库（`v3/docs/<projectId>/`）+ 补全近期用户消息和 `message id` 采集 + 确定性原话匹配与统一写入工具（`slate_propose` / `slate_record`）+ `slateContext` v1 服务 + 开场无感交接和自动补齐 + 4-Tab 状态浮窗（带看 diff 和撤销）。
- **M2（工程 `docs/` 和直接修改提醒）：** `docs/.slate.json` + `slate_init` 按节确认建档 + 仓库 `docs/` 读写同步 + 发现外部直接改文件时提醒。
- **M3（学规则和三件套消费端落地）：** 决策模型抽取项目规则 + 手动/「以后别拦」+ 与 Strata（`strata/fold-landed`、`strataArchive`、`promptTerms`）、Mem0（`mem0Sync`、`slate/decision-superseded`、`# Global` 分工）的联动落地。

#### 跨插件对接清单
- **DSH-Strata：** ① `strata/fold-landed` 扩展 `archiveRef` 并用 `setImmediate` 异步派发；② 新增只读 `strataArchive` v1 服务（`exists`、`get`）；③ `compress` 调用 `slateContext.promptTerms()`；④ 继续沿用 `strataBudget` v2（`lines()`）和 `pre-step` 错开发送。
- **DSH-Mem0：** ① `mem0Context.projectOf()` 对齐项目身份，写入前查 `slateContext.projectFacts()` 去重；② 会话开场锁定 `slateContext.isManagedProject()`，仅托管项目下 Mem0 只注 `# Global`；③ 监听 `slate/milestone-accepted` 与 `slate/decision-superseded`（不发 `slate/milestone-completed`）；④ 新增 `mem0Sync` v1（`promoteRule`）兼容 `oss` / `server` / `platform`。

#### 仅剩的 3 个未决小问题
1. **工程项目第一次建 `docs/` 放哪跑：** 放在专门的可见对话里跑（推荐），还是放后台跑（后面的「重新扫描」可以放后台）？
2. **并行改同一文件怎么处理：** 浮窗里是按简单规则推荐「先停后开始的那个」，还是只列出来由你挑？
3. **发版节奏：** 先把 `main` 上攒着的 PR #49–#51 发成 `0.2.10` 再开 `0.3.0`，还是直接切 `0.3.0`？
