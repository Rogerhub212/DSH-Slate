# DSH-Slate 0.3.x direction: project documents as the baseline

English is the default; the Chinese version follows below ([简体中文](#zh)).

> **Status: design proposal.** This document describes the intended direction for the 0.3.x line. It contains no implementation, changes no behaviour of the current release, and may be revised before any of it ships. Details marked *Open question* are not decided yet.

## English

### 1. Background

DSH now ships a built-in **Timeline** (project view, tasks, time history, periodic reports, pending actions). It covers most of what Slate 0.2.x offers: the project board, the per-project session list and the "needs you" queue. Keeping a second board next to the host's own would duplicate work for users and for us.

So for 0.3.x:

- **Slate no longer builds a side panel or a reminder engine.** The Projects tab and the board are retired in favour of the host Timeline.
- **Frozen:** the reminder engine (the eight reminder kinds, levels, waking stopped sessions) and decision-model rule learning. They keep working in 0.2.x and receive only critical fixes; they will not be extended.
- **Kept:** session capture (tracker, discovery, identity, redaction) and evidence parsing. The evidence parser covered by AC-08 (exit-code echoes, masked pipes, retry vs. real failure) is reused as the source of evidence described below.

### 2. Positioning

**Slate maintains a project's documents, and uses them as the baseline to keep the model on course.**

The host Timeline shows what happened. Slate keeps what the project *is* and what it *agreed to*, in plain files the user owns, and checks the model's work against them.

Files live in `docs/` of the project:

| File | Contents |
|---|---|
| `CONTEXT.md` | Terms and domain knowledge, conventions, **How to verify** (test commands and the expected pass count), a short module map |
| `SPEC.md` | What to build, acceptance items, milestones |
| `PROGRESS.md` | Current state, next steps, open decisions, hand-overs; every entry carries evidence |
| `docs/adr/` (DECISIONS) | Append-only decision records. Approaches that failed are recorded too, as "do not do this" decisions |

Not Slate's: `CHANGELOG` and release notes. They stay with the project's existing release process.

### 3. Who maintains the files

The DSH model maintains all of them; the user gives direction. The main risk is a model quietly editing the baseline to match its own drift. So **every change must cite a source**:

| File | Required source |
|---|---|
| `PROGRESS.md` | Evidence: an exit code, a diff, a commit id |
| `CONTEXT.md` | Actual usage in the code or in a session |
| DECISIONS | The user's own words, or a plan the user confirmed |
| `SPEC.md` | A quote of the user's own words. An edit without one is blocked, and a correction note is injected into the model's context |

#### One write path

The model does not edit these files directly. Every change goes through Slate's tools (for example `slate_propose` and `slate_record`). This single entry point does two jobs:

- **Ordering.** Slate queues concurrent writes and applies them one after another, so several sessions writing `PROGRESS.md` at the same time do not overwrite each other.
- **Source checks.** Every change is checked against the table above before it is written.

#### Verifying quoted words

A "quote of the user's own words" (for `SPEC.md` and DECISIONS) must match, word for word, a user message in the captured session record, and Slate stores that message's id with the change. A quote that matches no user message counts as no source, and the change is blocked. This is a deterministic check that reuses Slate's existing session capture; no model judges whether a quote is genuine.

#### Undo

The Slate window lists recent changes with their sources; each can be undone with one click. Undo does not rely on `git revert`, because both the initial files and later changes may not be committed yet. Instead, Slate stores a patch and a hash of the text it was applied to for every change, and undo reverses only that patch. If that part of the file has been edited by hand since, Slate reports the conflict and does not overwrite it.

#### Autonomy levels

- **Fully automatic** — changes are applied and listed.
- **Default** — as above, but `SPEC.md` changes need a verified quote of the user.
- **Confirm every change** — nothing is written until the user approves it.

### 4. Course-correction checks

These checks produce notes **injected into the model's context, not pop-ups for the user**. Only two are hard blocks; the rest are soft hints:

| Check | Kind | Typical failure it targets |
|---|---|---|
| `SPEC.md` change without a verified source | **Hard block** | The baseline bent to fit the drift |
| Claims completion while the test count is below the `CONTEXT.md` baseline | **Hard block** | "Done" that is not actually done |
| Claims completion without other evidence | Soft hint | "Done" that is not actually done |
| Terms used differently from `CONTEXT.md` | Soft hint | A new session cannot pick up where the last one left off |
| Change outside the scope of `SPEC.md` | Soft hint | Drift during the work |
| Contradicts a recorded decision | Soft hint | Drift during the work; repeating an approach already marked "do not do this" |
| Parallel sessions in conflict (`PROGRESS.md` has one section per session) | Soft hint | Too many sessions to keep track of |

Keeping the noise down:

- The same soft hint is injected at most once per session.
- Hints injected in one turn have a token cap.
- The rule set stays small and deterministic. **There is no rule learning.** This is deliberate: the 0.2.x reminder engine grew many kinds, levels and learned rules, and that path is what this direction leaves behind.

### 5. Generated, not stored

Two views are generated on demand and never written to disk:

- **Opening brief** at session start: next steps, the relevant terms, the relevant decisions, the verify command.
- **Closing check** at session end: what changed in `PROGRESS.md` this session, plus proposed updates.

### 6. Working with sibling plugins

Slate works on its own. When siblings are installed:

- **DSH-Strata:** evidence links point to Strata L3 archives; Strata's folded summaries use the terms from `CONTEXT.md`.
- **DSH-Mem0:** project facts live in `CONTEXT.md` and are not duplicated in Mem0; cross-project user preferences stay in Mem0.

The Mem0 boundary needs a hard rule, not the model's good behaviour. Slate cannot control Mem0's automatic saving, so this is a request to DSH-Mem0: **before saving a project-scoped fact, Mem0 checks Slate's `CONTEXT.md`** and skips facts already recorded there. *Status: to be coordinated with DSH-Mem0; nothing is agreed or implemented yet.*

### 7. UI

No side panel. Clicking the status-bar icon opens a separate window with four blocks:

1. **SPEC acceptance progress** (for example 7/10), each item with its evidence.
2. **Pending proposals** for `CONTEXT.md` / `SPEC.md`, and recent changes with their sources (one-click undo).
3. **Open decisions.**
4. **Recent corrections** and what they were based on.

### 8. Initialization

Slate detects `docs/.slate.json`. If it is missing, the icon shows **Not initialized** with an **Initialize** button. There is also a `slate_init` tool, protected by a one-time token (the same pattern as DSH-Mem0's `mem0_apply_setup`).

Steps:

1. **Read-only scan:** `AGENTS.md`, `CLAUDE.md`, `README`, `docs/*`, PROGRESS-like and SPEC-like files, `git log`; if installed, DSH sessions, Strata archives and Mem0 project memories.
2. **Conflict handling:** `AGENTS.md` / `CLAUDE.md` keep the agent rules. Paragraphs about terms, spec or status are *proposed* for moving into the new files. `AGENTS.md` is not changed by default; at most a one-line pointer is proposed. An existing root `PROGRESS.md` can be migrated or left in place; its path is recorded in the config.
3. **Model drafts** the files and shows the token cost first. `SPEC.md` is never invented: gaps are left as open questions.
4. **Review by section** in the window.
5. **Write to `docs/`, without committing.** The user decides when to commit.

Empty project: Slate writes skeleton files, then the model interviews the user to fill them. Afterwards, **Rescan** produces incremental proposals. Document language follows the UI language or the user's choice and is stored in `.slate.json`.

### 9. Risks and what the host cannot easily replace

- **Boundary with Mem0.** Slate owns lifecycle entries that carry evidence; Mem0 owns facts. §6 asks for a hard check on the Mem0 side; until that is agreed, overlap is possible.
- **The host may add project memory.** Slate's lasting value is the combination of an evidence chain, files the user owns in their own repository, and data from sibling plugins — not storage alone.
- **Quality of model-written documents** depends on the source rules and the single write path in §3; without them the baseline is worthless.

### 10. Open questions

- *Open question:* should initialization run in a dedicated, visible conversation or in the background? To be decided by the user. Recommendation: run the **first initialization in a visible conversation** (two independent reviews of this proposal both favoured this); later **Rescan** incremental proposals can run in the background.

### 11. Version

This is the direction for 0.3.x. This document is design only; implementation will come in later PRs, each with its own spec and acceptance items.

---

<a id="zh"></a>

## 简体中文

> **状态：设计提案。** 本文描述 0.3.x 的预期方向，不含实现，不改变当前版本的任何行为，发布前仍可能调整。标为「未决」的内容尚未决定。

### 1. 背景

DSH 宿主新增了内置「时间线」（项目视图、任务、时间脉络、周期报告、待操作），覆盖了 Slate 0.2.x 的大部分功能：项目看板、按项目的会话列表、「需要你」队列。在宿主自带看板旁边再放一个，用户和我们都要做重复的事。

因此 0.3.x：

- **Slate 不再做侧面板和提醒引擎。** 「项目」Tab 和看板退役，交给宿主时间线。
- **冻结：** 提醒引擎（八类提醒、档位、唤醒已停止的会话）和决策模型规则学习。它们在 0.2.x 里继续可用，只修严重问题，不再扩展。
- **保留：** 会话采集（tracker、discovery、identity、脱敏）和证据解析。AC-08 覆盖的证据解析（退出码回显、被管道遮蔽的结果、重试与真失败的区分）复用为下文「证据」的来源。

### 2. 定位

**Slate 维护项目文档，并以它们为基线对模型纠偏。**

宿主时间线展示发生了什么；Slate 保存项目「是什么」「约定了什么」，放在用户自己的普通文件里，并拿模型的工作和它们对照。

文件放在项目的 `docs/` 下：

| 文件 | 内容 |
|---|---|
| `CONTEXT.md` | 术语与领域知识、约定、「如何验证」（测试命令与预期通过数）、简短模块地图 |
| `SPEC.md` | 要做什么、验收项、里程碑 |
| `PROGRESS.md` | 现状、下一步、待决定、交接；每条带证据 |
| `docs/adr/`（DECISIONS） | 只追加的决策记录；失败的方案也记下来，作为「不要这样做」的决策 |

不归 Slate 管：`CHANGELOG` 和发版说明，仍由项目原有的发版流程维护。

### 3. 谁来维护

DSH 模型维护全部文件，用户只给方向。主要风险是模型悄悄改基线来迁就自己的偏离，所以**每次改动都必须注明来源**：

| 文件 | 必需的来源 |
|---|---|
| `PROGRESS.md` | 证据：退出码、diff、commit id |
| `CONTEXT.md` | 代码或会话中的实际用法 |
| DECISIONS | 用户原话，或用户确认过的方案 |
| `SPEC.md` | 引用用户原话。没有来源的修改会被拦截，并向模型注入一条纠偏提示 |

#### 统一写入入口

模型不直接改这些文件，所有改动都走 Slate 的工具（例如 `slate_propose`、`slate_record`）。这个统一入口负责两件事：

- **排序：** Slate 把并发写入排成先后顺序依次执行，多个会话同时写 `PROGRESS.md` 也不会互相覆盖。
- **来源校验：** 每次改动写入前都按上表校验来源。

#### 原话验真

`SPEC.md` 和 DECISIONS 引用的「用户原话」，必须在已采集的会话记录里逐字匹配到一条用户消息，Slate 把这条消息的 id 和改动一起记录。匹配不上的引用视为没有来源，改动被拦截。这是确定性检查，复用 Slate 已有的会话采集，不靠模型判断引用真假。

#### 撤销

Slate 窗口列出最近的改动及来源，每条可一键撤销。撤销不依赖 `git revert`，因为初始化写入的文件和后续改动都可能还没提交。Slate 每次改动都保存补丁和所基于文本的哈希，撤销时只回退那一段补丁；如果那一段之后被人手改过，就提示冲突，不硬覆盖。

#### 自主度

- **全自动**：直接写入，并列出改动。
- **默认**：同上，但改 `SPEC.md` 需要经过验真的用户原话。
- **每次都确认**：用户批准前不写入任何改动。

### 4. 纠偏检查

这些检查的结果**注入给模型，不弹给用户**。只有两类硬拦截，其余都是软提示：

| 检查 | 类型 | 对应的常见错误 |
|---|---|---|
| 改 `SPEC.md` 但来源未通过验真 | **硬拦截** | 改基线迁就偏离 |
| 声称完成，但测试数低于 `CONTEXT.md` 基线 | **硬拦截** | 说做完了，其实没做完 |
| 声称完成但没有其他证据 | 软提示 | 说做完了，其实没做完 |
| 术语用法与 `CONTEXT.md` 不一致 | 软提示 | 新会话接不上上一个会话 |
| 改动超出 `SPEC.md` 范围 | 软提示 | 过程中跑偏 |
| 推翻已记录的决策 | 软提示 | 过程中跑偏；重复已标为「不要这样做」的方案 |
| 并行会话冲突（`PROGRESS.md` 按会话分节） | 软提示 | 会话太多管不过来 |

降噪：

- 同一条软提示，每个会话只注入一次。
- 每轮注入的提示有 token 上限。
- 检查规则保持少量、确定性，**不做规则学习**。这是有意为之：0.2.x 的提醒引擎越长越多（提醒种类、档位、学到的规则），本方向不再走那条路。

### 5. 生成而不存储

以下两项按需生成，不写入磁盘：

- **开场简报**（会话开始时）：下一步、相关术语、相关决策、验证命令。
- **收尾确认**（会话结束时）：本次会话中 `PROGRESS.md` 的变化，以及更新提议。

### 6. 与兄弟插件联动

Slate 单独也能用。装了兄弟插件时：

- **DSH-Strata：** 证据链接指向 Strata L3 归档；Strata 的折叠摘要使用 `CONTEXT.md` 里的术语。
- **DSH-Mem0：** 项目事实放在 `CONTEXT.md`，不在 Mem0 里重复；跨项目的用户偏好留在 Mem0。

Mem0 的边界要有硬规则，不能靠模型自觉。Slate 管不了 Mem0 的自动保存，因此这是对 DSH-Mem0 的跨插件请求：**Mem0 保存项目范围的事实前，先查 Slate 的 `CONTEXT.md`**，已记录的就不再保存。*状态：待与 DSH-Mem0 协调，尚未约定，也未实现。*

### 7. 界面

没有侧面板。点击状态栏图标弹出独立窗口，分四块：

1. **SPEC 验收进度**（例如 7/10），每项带证据。
2. **待处理的** `CONTEXT.md` / `SPEC.md` 改动提议，以及最近改动和来源（可一键撤销）。
3. **待决定事项。**
4. **最近的纠偏**及其依据。

### 8. 初始化

Slate 检测 `docs/.slate.json`。缺失时图标显示「未初始化」和「初始化」按钮。另有 `slate_init` 工具，用一次性 token 保护（与 DSH-Mem0 的 `mem0_apply_setup` 相同）。

步骤：

1. **只读扫描：** `AGENTS.md`、`CLAUDE.md`、`README`、`docs/*`、类似 PROGRESS / SPEC 的文件、`git log`；装了的话还有 DSH 会话、Strata 归档、Mem0 项目记忆。
2. **冲突处理：** `AGENTS.md` / `CLAUDE.md` 保留 agent 规则；术语、规格、状态类段落*提议*迁入新文件。默认不改 `AGENTS.md`，最多提议加一行指针。旧的根目录 `PROGRESS.md` 可迁移也可原地保留，路径记入配置。
3. **模型起草**，起草前先显示 token 成本。`SPEC.md` 不编造，空缺留作开放问题。
4. **在窗口里按节审阅。**
5. **写入 `docs/`，但不提交**，由用户决定何时提交。

空项目：先写骨架文件，再由模型访谈用户补全。之后可用「重新扫描」产出增量提议。文档语言跟随界面语言或用户指定，存在 `.slate.json`。

### 9. 风险与宿主不易替代之处

- **与 Mem0 的边界：** Slate 管带证据的生命周期条目，Mem0 管事实。第 6 节请求 Mem0 一侧做硬检查；约定之前仍可能重叠。
- **宿主可能加入项目记忆：** Slate 的长期价值在于证据链、用户仓库里自有的文件、兄弟插件数据三者结合，而不只是存储。
- **模型写文档的质量：** 依赖第 3 节的来源规则和统一写入入口；没有它们，基线就失去意义。

### 10. 未决

- *未决：* 初始化在专门的可见对话里运行，还是在后台运行？待用户决定。推荐：**首次初始化在可见对话里运行**（对本提案的两份独立审阅都赞成这样做）；之后「重新扫描」产出的增量提议可以在后台运行。

### 11. 版本

这是 0.3.x 的方向。本文只是设计文档；实现会在后续 PR 中进行，每个 PR 各自带规格和验收项。
