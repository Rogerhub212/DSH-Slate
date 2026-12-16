# DSH-Slate

[English](README.md) | **简体中文**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="plugin/assets/icon-dark.png" />
    <img src="plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate 图标" />
  </picture>
</p>

给 DeepSeek Harness（DSH）使用的项目文档（`Spec`、`Context`、`Decision`、`Progress`）、安静开场交接与状态浮窗插件。

Slate 默认在托管目录里整理每个项目的文档，不改写工作区文件；工程仓库也可以通过 5 步向导建档进 `docs/` 目录。开启新会话时安静附带一条精简交接，并在输入框旁提供状态图标与 4 Tab 浮窗。

仓库：<https://github.com/light-cheng/DSH-Slate> · npm：[`@lightcheng/dsh-slate`](https://www.npmjs.com/package/@lightcheng/dsh-slate)

## 安静开场交接与两条文档工具

- **安静开场交接：** 在项目里开新对话时，Slate 会附上一条不超过 800 字的交接摘要（开头固定写明 `【Slate 自动交接，不是用户发的】`），让模型一开场就了解近期规范、决策、上下文和进度，同时不改动历史消息前缀缓存。
- **状态栏 4 秒轻提示：** 新会话收到交接摘要时，状态栏图标上方会弹出 4 秒轻提示，写明已交接的项目；点一下即可直接打开对应项目的浮窗详情。
- **超过 24 小时自动补齐：** 如果项目超过 24 小时没有新记录，Slate 会把近期提交进展补齐进交接摘要，并在浮窗里提供待写回卡片，点一下即可同步写回托管文档。
- **两条轻量文档工具：** 插件只注册 `slate_propose`（提出对 `Spec`、`Context`、`Decision` 的修改建议，并拦截对已作废条目的重复作废；默认模式下改规范需核对对话里的用户原话）和 `slate_record`（记录 `Progress`，并在通过用例数下降或声称测试未通过时优先拦截）。

![状态栏上方的 4 秒交接轻提示（中文浅色）](plugin/assets/screenshots/05-handoff-toast-zh-light.png)

![状态栏上方的 4 秒交接轻提示（中文深色）](plugin/assets/screenshots/05-handoff-toast-zh-dark.png)

## 底部栏 4 Tab 浮窗

从 0.3.x 起，Slate 收起了旧版右侧边栏面板，改为直接锚定在输入框旁状态图标上方的 4 Tab 浮窗（**总览 / 文档 / 规则 / 联动**），随看随关，不占编辑器或终端空间。

### 总览

![底部栏 4 Tab 浮窗「总览」页（中文浅色）：待确认修改、并行改同文件提醒、待写回补齐交接与快捷跳转](plugin/assets/screenshots/01-overlay-overview-zh-light.png)

![底部栏 4 Tab 浮窗「总览」页（中文深色）：待确认修改、并行改同文件提醒、待写回补齐交接与快捷跳转](plugin/assets/screenshots/01-overlay-overview-zh-dark.png)

- **待处理事项：** 集中展示待确认的文档修改建议（「每次确认」模式或规范变更）、多会话并行修改同一文件的提醒，以及需要审批、回答或排查报错的会话。
- **待写回的补齐交接：** 超过 24 小时未记录自动补齐的进展，可在总览里一键写回托管文档或忽略。
- **最近交接与快捷入口：** 查看最近一次交接内容，并一键切到「文档」「规则」或设置页。

### 文档

![底部栏 4 Tab 浮窗「文档」页（中文浅色）：修改自主度切换、可展开红绿对比、来源原话与同意/拒绝/撤销按钮](plugin/assets/screenshots/02-overlay-docs-zh-light.png)

![底部栏 4 Tab 浮窗「文档」页（中文深色）：修改自主度切换、可展开红绿对比、来源原话与同意/拒绝/撤销按钮](plugin/assets/screenshots/02-overlay-docs-zh-dark.png)

- **三种修改自主度与可选仓库 `docs/` 模式：** 按项目切换 **全自动**（直接应用修改）、**默认**（改规范前核对用户原话，上下文与决策直接应用）或 **每次确认**（所有修改建议都等你点一次同意）。默认保存在不污染工作区的托管存储里；也可通过一次性令牌保护的 5 步建档向导，在仓库建起 `docs/.slate.json`、`docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` 和 `docs/adr/`，只写入带标记的 Slate 管理区块，保留你的手写正文。
- **可展开红绿对比、`旧 → 新` 替换摘要与外部手改保护：** 点击展开具体增删行、`旧 → 新` 决策替换摘要以及来源原话，一键 **同意**、**拒绝** 或 **撤销**。点撤销或同步 `docs/` 前都会先核对文件哈希——发现工作区文件被手动改过就先停下提醒，确认后再同步，不覆盖你的内容。
- **完整项目文档只读弹窗：** 一键打开只读全屏弹窗，集中查看 `Spec`、`Context`、`Decision`、`Progress` 全文与复制导出。

![完整项目文档只读弹窗（中文浅色）](plugin/assets/screenshots/10-doc-modal-zh-light.png)

![完整项目文档只读弹窗（中文深色）](plugin/assets/screenshots/10-doc-modal-zh-dark.png)

### 规则

![底部栏 4 Tab 浮窗「规则」页（中文浅色）：最近提醒与交接记录、再提醒一次/静音/存成规则，以及固定项目规则管理](plugin/assets/screenshots/03-overlay-rules-zh-light.png)

![底部栏 4 Tab 浮窗「规则」页（中文深色）：最近提醒与交接记录、再提醒一次/静音/存成规则，以及固定项目规则管理](plugin/assets/screenshots/03-overlay-rules-zh-dark.png)

- **两种来源学规则与持久静音：** 随时手动增删或开关规则（`docs/` 模式下同步更新 `docs/RULES.md`），也可开启可选的决策模型纠偏规则抽取（关闭或无纠偏语境时 0 模型调用）；点「不再提醒 / 静音」后跨会话持续屏蔽同类提示，并可在规则页签随时一键恢复（开场交接记录不可全局静音）。
- **Mem0 全局偏好升级与最近记录：** 支持对交接/提醒再提醒一次、存成项目规则，以及针对多项目共同出现的规则点确认 **设为 Mem0 全局偏好**（`ADD`/`DEDUP`）。规则保存在 `$DSH_HOME/storages/dsh-slate/v3/docs/<projectId>/rules.json`（另支持仓库 `docs/RULES.md` 或只读 `<项目>/.dsh/slate-rules.json`），不使用正则表达式。

### 联动

![底部栏 4 Tab 浮窗「联动」页（中文浅色）：DSH-Strata 与 DSH-Mem0 实时协同状态](plugin/assets/screenshots/04-overlay-links-zh-light.png)

![底部栏 4 Tab 浮窗「联动」页（中文深色）：DSH-Strata 与 DSH-Mem0 实时协同状态](plugin/assets/screenshots/04-overlay-links-zh-dark.png)

实时显示与 **DSH-Strata**、**DSH-Mem0** 的联动协议状态（`strataBudget` v2、`strataArchive` v1、`mem0Context` v1、`mem0Sync` v1）以及关联归档数、决策作废通知数与跨项目规则同步计数，支持在浮窗内只读查看已关联的 Strata 归档内容；未安装或暂停时也会明确提示，不留空白占位。

## 状态栏图标

![输入框旁的状态栏图标（中文浅色）：待命、运行中、报错、等你处理、要你看、刚完成与不可用状态](plugin/assets/screenshots/06-dock-states-zh-light.png)

![输入框旁的状态栏图标（中文深色）：待命、运行中、报错、等你处理、要你看、刚完成与不可用状态](plugin/assets/screenshots/07-dock-states-zh-dark.png)

输入框旁用一句短状态说明当前情况（`1 报错`、`1 待审批`、`1 待回答`、`1 未通过`、`1 中断`、`1 要你看`、`1 待确认`、`2 运行` 或 `待命`）；有待确认的文档改动、并行文件冲突或待写回交接时图标同样会变红提醒。点击即可打开 4 Tab 浮窗；每次新会话收到开场交接时，上方会弹出 4 秒轻提示。

- **图标与配色：** 三条轨道与一个节点，与 DSH-Mem0、DSH-Strata 同一色系：待命/运行/等你处理时用前景色，报错或需要你介入的失败用红色，会话完成后冰蓝 8 秒；不用黄色。
- **动效：** 运行时中轨有轻扫光效，需要处理时节点空心抬起，遵循系统的减少动效设置。

## 过程提醒（0.3.x 默认关闭）

在 0.3.x 中，**提醒模型** 默认设为 **关闭**：日常运行不主动调用模型，也不打断对话。你可以在 **插件 → Slate** 按需打开：

| 档位 | 行为 |
|---|---|
| **关闭** | 静默运行，问题只在状态栏和浮窗中提示。 |
| **克制** | 改了代码没跑测试或验证仍失败就要收尾时，在轮次结束前拦截提醒一次；不叫醒已停止的会话（同问题最多 2 次）。 |
| **标准** | 包含克制全部能力，加上运行中即时提示与清单提醒。 |
| **积极** | 包含标准全部能力，并对停下后才出现的问题做有上限的定时唤醒（退避与每小时总次数受控）。 |
| **自定义** | 逐项开关各类提醒（改后未测、测试未通过、反复重试、并行改同文件、改后未重测、该写交接等）及次数上限。 |

### 随时关闭提醒

1. 保持 **提醒模型** 开关关闭（0.3.x 默认状态），或在强度条上选 **关闭**。
2. 用环境变量 `DSH_SLATE_REMINDERS=off` 启动 DSH（也支持 `restrained`、`standard`、`active`，设置后会覆盖设置页选项）。

## 设置

![设置页「提醒模型」卡片（中文浅色）：关闭 / 克制 / 标准 / 积极四档提醒强度条](plugin/assets/screenshots/08-settings-strength-zh-light.png)

![设置页「提醒模型」卡片（中文深色）：关闭 / 克制 / 标准 / 积极四档提醒强度条](plugin/assets/screenshots/09-settings-strength-zh-dark.png)

![设置页「规则学习」卡片（中文浅色）：决策模型选择器、整理频率与人话版「Slate 学到了什么」](plugin/assets/screenshots/11-settings-learn-zh-light.png)

![设置页「规则学习」卡片（中文深色）：决策模型选择器、整理频率与人话版「Slate 学到了什么」](plugin/assets/screenshots/12-settings-learn-zh-dark.png)

![「让 DSH 帮我配决策模型」确认弹窗（中文浅色）：选择新建会话工作区、模型与提示词预览](plugin/assets/screenshots/13-settings-learn-assist-zh-light.png)

![「让 DSH 帮我配决策模型」确认弹窗（中文深色）：选择新建会话工作区、模型与提示词预览](plugin/assets/screenshots/14-settings-learn-assist-zh-dark.png)

![设置页底部与悬浮保存条（中文浅色）：底部栏与联动卡片、恢复默认按钮与未保存修改时的悬浮保存条](plugin/assets/screenshots/15-settings-savebar-zh-light.png)

![设置页底部与悬浮保存条（中文深色）：底部栏与联动卡片、恢复默认按钮与未保存修改时的悬浮保存条](plugin/assets/screenshots/16-settings-savebar-zh-dark.png)

在 DSH 里打开 **插件 → Slate**：

| 卡片 | 设置 | 取值 | 默认 |
|---|---|---|---|
| 提醒模型 | 提醒模型（开关） | 开 / 关 | 关 |
| | 提醒强度 | 关闭 / 克制 / 标准 / 积极，另可自定义 | 标准（开启后） |
| | 其他会话出问题时 | 只标在项目板 / 发给那个会话 / 开新会话接手 | 发给那个会话 |
| 规则学习 | 开启规则学习（开关） | 开 / 关（关闭时不调用模型） | 关 |
| | 整理频率 | 每天 / 每 3 天 / 每周 / 仅手动 | 每天 |
| | 现在整理与暂停学到的规则 | 立即触发整理、暂停开关，以及 **Slate 学到了什么**（**撤销** / **恢复**、**采纳** / **忽略**） | — |
| 项目板 | 回来时显示摘要 | 开 / 关 | 开 |
| | 进度清单 | 各项目手动指定的文件，可「清除」；「恢复所有清单提示」 | — |
| 刷新 | 刷新频率 | 10 秒 / 30 秒 / 60 秒 / 5 分钟 / 手动 | 60 秒 |
| | 近期完成保留 | 2 小时 / 24 小时 / 3 天 | 24 小时 |
| 底部栏 | 在底部栏显示 | 开 / 关 | 开 |
| | 底部栏显示详情 | 开 / 关 | 关 |
| 联动 | DSH-Strata、DSH-Mem0 各一行状态 | 只读状态（**已联动**、已安装或未安装） | — |

点 **保存设置** 后立即生效，无需重启 DSH。

## 与 DSH-Strata、DSH-Mem0 联动

两者均为可选，只装 Slate 也能完整使用。

| 已安装 | Slate 多了什么 |
|---|---|
| [DSH-Strata](https://github.com/light-cheng/dsh-strata) | 读取每个会话的上下文折叠线（`strataBudget` v2 `lines()`），通过 `strataArchive` v1 与 `strata/fold-landed` 挂载 `strata://archive/...` 归档链接（自动折叠全程 0 模型调用），支持在浮窗内只读查看归档原文并自动错开折叠轮次。 |
| [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0) | 共享同一套项目归属与只读项目背景（`mem0Context` / `mem0Recall` v1），经你点确认后把跨项目常出现规则同步为 Mem0 全局偏好（`mem0Sync` v1），并在项目 `Decision` 作废时发出 `slate/decision-superseded` 通知，避免旧记忆和文档打架。 |
| 都没装 | 联动 Tab 会清晰说明未安装，不出现多余报错或占位。 |

## 安装

| DSH 运行方式 | 命令 |
|---|---|
| 桌面版 | `dsh plugin --profile desktop add @lightcheng/dsh-slate` |
| `dsh web` | `dsh plugin --profile web add @lightcheng/dsh-slate` |

试用本地构建时安装打包好的 tarball：

```sh
cd plugin
npm pack
dsh plugin --profile web add ./lightcheng-dsh-slate-0.3.0.tgz
```

用 `link:` 方式安装时，设置页读不到配置 schema（可选依赖 `@deepseek-ai/schemastery` 无法从链接目录解析），设置会回退为默认值。请用 tarball 或 npm 包。

`dsh` 不在 `PATH` 里时：macOS 用 `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`，Windows 用 `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`。可装在 DSH `>=0.2.1-rc.5 <0.4.0-0`。安装后重启 DSH。在反向代理的子路径（如 `/dsh/`）下使用时，用 `--trusted-host <代理主机:端口>` 启动 `dsh web`。

## 工作原理

状态与托管项目文档保存在 `$DSH_HOME/storages/dsh-slate/v3/`（`docs/<projectId>/` 下保存 `Spec`、`Context`、`Decision`、`Progress` 及对应的 `rules.json`、`edits.json`、`handoffs.json`、`injections.json`；`learn/` 保存可选规则学习状态，另存会话与提醒记录）。默认不改写工作区文件；选择通过 5 步建档向导开启仓库 `docs/` 模式的工程，会在 `docs/.slate.json`、`docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` 和 `docs/adr/` 的 Slate 管理区块内同步，同时保留手写正文不覆盖。状态栏与 4 Tab 浮窗通过 DSH 已登录的 `/api` 路由通信。

## 开发

```sh
cd plugin
npm run build            # src/ → lib/client.js
npm run verify           # 构建、i18n 键一致性、静态检查、单元测试
npm run test:ui-stress   # 在真实 DSH web 上跑无头 Chromium：360/420/600/1440 px × 中/英 × 浅/深
node scripts/dock-ui-test.mjs   # 在临时 DSH 上测底部栏、4 Tab 浮窗和设置页
npm pack --dry-run
```

浏览器脚本需要 Playwright：装在 `plugin/` 下，或把 `PLAYWRIGHT_ENTRY` 指向某个 `playwright/index.mjs`。实机测试脚本会在 `.test-runtime/` 下创建临时 `DSH_HOME`、`HOME` 和 profile，绑定 `127.0.0.1` 的随机端口，结束后全部删除。验证说明见 [TESTING.md](TESTING.md)，需求见 [SPEC.md](SPEC.md)，发布见 [RELEASE.md](RELEASE.md) 和 [MARKETPLACE.md](MARKETPLACE.md)。

## 发布说明

发布说明为双语，英文在前：[RELEASE.md](RELEASE.md)。

在 GitHub 上新建 release 就会自动发到 npm：tag 写成 `vX.Y.Z`，和 `plugin/package.json` 的 `version` 一致。勾选 **pre-release** 时发布到 `next` 标签。详见 [RELEASE.md](RELEASE.md) 的「如何发布」。

## 许可

[MIT](LICENSE)
