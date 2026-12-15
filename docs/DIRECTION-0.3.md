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
1. **Links to Strata L3 archives:** `PROGRESS` entries store links pointing to Strata L3 archives so users can open raw logs on demand without Slate duplicating large outputs.
2. **Capture decisions when Strata folds:** Even though L3 preserves raw logs, folded turns leave active attention. When Strata finishes an L2 fold or model-free auto-extract, it emits a lightweight event carrying the archive link (*contract to be agreed with Strata*), allowing Slate to extract confirmed decisions, user corrections, and milestone evidence into project documents with that link attached.
3. **Shared terms and rules during `compress`:** When the model invokes Strata `compress` to write an L2 summary, it reads Slate's `CONTEXT` terms and active project rules so terminology stays consistent and constraints are not summarized away (preserving Strata auto-extract's zero-model-call rule).
4. **Preparing handoffs early:** Slate reuses `strataBudget` v2 (`lines()`) to watch long-session context usage and prepare the next handoff summary in the background (without nagging the user to switch windows), while honoring `source.form === 'notice'` turn-taking.

#### With DSH-Mem0
1. **Clear split & deduplication:** Project-specific facts live in Slate (`CONTEXT` / managed records); cross-project user preferences live in Mem0. Before saving a project-scoped fact, Mem0 checks Slate to avoid duplicating what is already recorded (*to be coordinated with Mem0*).
2. **Expiring outdated memories together:** When Slate marks a decision obsolete or a milestone done, it notifies Mem0 (or Mem0 checks Slate during periodic cleanup) to mark matching old memories outdated or lower-priority so old and new facts never clash (*to be coordinated with Mem0*).
3. **Promoting recurring rules to global preferences:** When a rule learned or added in Slate recurs across multiple projects (or the user promotes it manually), Slate can push it to Mem0 as a global user preference (*to be coordinated with Mem0*).

#### Coordinated context turn-taking (`family.js`)
At session start, Mem0 (personal preferences) and Slate (project handoff) deduplicate and share one token budget; mid-session, Strata and Slate keep the `pre-step` one-notice-at-a-time rule.

### 6. UI (status-bar icon + popover, no side panel)

No side panel. Slate drops activity-feed summaries that overlap with the host Timeline (such as "Completed today") and surfaces through a status-bar icon (with an indicator dot when something needs attention), a 4-second handoff flash pill, and a focused popover with **4 core blocks**:

1. **Needs your attention:** Two sessions editing the same file (with an optional suggestion on which to pause), outdated-doc alerts with one-click sync.
2. **Recent handoffs:** What was handed off to new conversations, source tags, whether temporary backfill was used, and one-click sync back to docs.
3. **Automatic doc edits:** Recent edits with **expandable diff, source quote/test evidence, and one-click undo** (plus pending approvals under *Confirm every change*).
4. **Reminders & rules:** Log of reminders sent to the model with reasons, manual rule input, save-as-rule and **"Don't block this again"** actions, plus the engineering-project **"Initialize `docs/`"** entry (full document previews and section-by-section init review open in a larger window on demand).

### 7. Rollout phases & cross-repo checklist

#### Milestones
- **M1 (Core loop):** Internal managed records for general/default projects, extended user-message + `message id` capture, seamless first-turn handoff with automatic backfill, and the 4-block status-bar popover with diff preview & undo.
- **M2 (Engineering `docs/` & write guards):** `docs/.slate.json` + `slate_init` section-by-section setup, queued single write path (`slate_propose`/`slate_record`), normalized quote / `userMessageId` checks, and direct-edit detection.
- **M3 (Learned rules & sibling integration):** Decision-model rule extraction + manual / "Don't block again" loop, and cross-plugin protocols with Strata and Mem0.

#### Cross-repo coordination checklist
- **DSH-Strata:** (1) Lightweight event when L2 fold / auto-extract completes carrying the L3 archive link; (2) `compress` reading Slate `CONTEXT` terms and active rules; (3) continued `strataBudget` v2 (`lines()`) and `pre-step` turn-taking.
- **DSH-Mem0:** (1) Pre-save deduplication check against Slate `CONTEXT` / managed records; (2) outdated-memory expiry / de-prioritization sync when Slate supersedes a decision or finishes a milestone; (3) API to promote recurring project rules into global user preferences.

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
1. **只存存档链接：** `PROGRESS` 里的证据直接指向 Strata 的 L3 存档，想看原始输出时点开就行，Slate 不自己重复抄大段日志。
2. **折叠时顺手记下来：** L3 虽然保留了原文，但折叠掉的轮次会退出当前注意力。Strata 在 L2 折叠或自动摘录完成时发一条轻通知带上存档链接（*具体接口待与 Strata 约定*），Slate 就顺手把里面拍板的决定、你纠正过的规则和阶段测试结果写进项目文档，并挂上这条存档链接。
3. **压缩摘要用同一套词和规则：** 模型调用 Strata `compress` 写 L2 摘要时，顺便读取 Slate 的 `CONTEXT` 术语表和生效中的规则，免得用词跑偏或把关键限制总结没了（不破坏 Strata 自动摘录「不调模型」的原则）。
4. **看上下文占用提前准备：** 继续用 `strataBudget` v2 的 `lines()` 看长对话占了多少空间，提前在后台把下一轮交接内容准备好（不催你换窗口），并保持 `source.form === 'notice'` 错开发送。

#### 和 DSH-Mem0 配合
1. **分工清楚、存前去重：** 项目里的事实放 Slate（`CONTEXT` 或内部托管记录），跨项目的个人偏好放 Mem0。Mem0 存项目事实前先查 Slate，已经记过的就不再重复存（*待与 Mem0 协调*）。
2. **过时记忆一起核对：** Slate 把某条决策标成作废，或者一个阶段做完时，通知 Mem0（或 Mem0 巡检时来查 Slate）把对应的旧记忆标成过期或不再优先召回，免得新旧打架（*待与 Mem0 协调*）。
3. **多项目重复规则设成全局偏好：** Slate 里学到或手动记下的规则，如果在多个项目都出现过（或者你手动点一下），可以同步给 Mem0 设为全局个人偏好，以后所有项目都能用（*待与 Mem0 协调*）。

#### 错开发送和共用预算（`family.js`）
新对话开场时，Mem0（个人偏好）和 Slate（项目交接）先去重、共用字数上限；对话中间，Strata 和 Slate 继续按 `pre-step` 一次只插一条的约定错开发送。

### 6. 界面（只有状态栏图标 + 浮窗，不要侧面板）

去掉侧面板，也砍掉「今天做完了」这类和宿主时间线重复的流水账。只保留**状态栏图标 + 4 秒交接小提示 + 浮窗**，浮窗里只放 **4 块核心内容**：

1. **要你看一下的：** 两个对话改同一文件的冲突提醒（可附建议先停哪边）、文档旧了的一键同步。
2. **给新对话交接过了：** 最近交接了什么、出自哪里、有没有临时补齐，以及一键写回文档。
3. **文档自动改动记录：** 展开看改动（diff）和原话/测试来源，一键撤销（开启「每次都确认」时，待你点同意的修改也列在这里）。
4. **提醒记录和规则：** 发给 AI 的提醒原文和依据、手动加规则、存成固定规则或「以后别拦」，外加工程项目「帮它建一份 `docs/`」入口（要看完整文档或建文档按节确认时，点一下打开独立大窗口）。

### 7. 分阶段安排和待协调清单

#### 分阶段安排
- **M1（先把核心流程跑通）：** 内部托管模式 + 补全近期用户消息和 `message id` 采集 + 开场无感交接和自动补齐 + 4 块浮窗（带看 diff 和撤销）。
- **M2（工程 `docs/` 和写入核对）：** `docs/.slate.json` + `slate_init` 按节确认建档 + 单入口排队写（`slate_propose`/`slate_record`）+ 原话宽松匹配 + 发现直接改文件时提醒。
- **M3（学规则和三件套配合）：** 决策模型抽取项目规则 + 手动/「以后别拦」+ 与 Strata、Mem0 的跨插件配合落地。

#### 待和兄弟插件敲定的接口
- **DSH-Strata：** ① L2 折叠或自动摘录完成时的轻通知（带 Strata 存档链接）；② `compress` 读取 Slate `CONTEXT` 术语和生效规则；③ 继续沿用 `strataBudget` v2（`lines()`）和 `pre-step` 错开发送。
- **DSH-Mem0：** ① 存项目事实前的去重查询；② 决策作废或阶段完成时把旧记忆标过期/不再优先召回的接口；③ 把多项目重复规则设为 Mem0 全局偏好的接口。

#### 仅剩的 3 个未决小问题
1. **工程项目第一次建 `docs/` 放哪跑：** 放在专门的可见对话里跑（推荐），还是放后台跑（后面的「重新扫描」可以放后台）？
2. **并行改同一文件怎么处理：** 浮窗里是按简单规则推荐「先停后开始的那个」，还是只列出来由你挑？
3. **发版节奏：** 先把 `main` 上攒着的 PR #49–#51 发成 `0.2.10` 再开 `0.3.0`，还是直接切 `0.3.0`？
