# DSH-Slate

[English](README.md) | **简体中文**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="plugin/assets/icon-dark.png" />
    <img src="plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate 图标" />
  </picture>
</p>

给 DeepSeek Harness（DSH）使用的项目文档（`Spec`、`Context`、`Decision`、`Progress`）、安静开场交接与状态浮窗插件。

Slate 默认在托管目录里按项目记下进度回顾、项目记忆和待办事项，不改写工作区文件；仓库 `docs/` 模式可选。开启新对话时安静带上这些进度，输入框旁的状态图标点开就是项目账本浮窗。

仓库：<https://github.com/light-cheng/DSH-Slate> · npm：[`@lightcheng/dsh-slate`](https://www.npmjs.com/package/@lightcheng/dsh-slate)

## 安静开场交接与两条文档工具

- **安静开场交接：** 在项目里开新对话时，Slate 会附上一条不超过 800 字的交接摘要（开头固定写明 `【Slate 自动交接，不是用户发的】`），让模型一开场就了解近期规范、决策、上下文和进度，同时不改动历史消息前缀缓存。
- **状态栏 4 秒轻提示：** 新会话收到交接摘要时，状态栏图标上方会弹出 4 秒轻提示，写明已交接的项目；点一下即可直接打开对应项目的浮窗详情。
- **超过 24 小时自动补齐：** 如果项目超过 24 小时没有新记录，Slate 会把近期提交进展补齐进交接摘要，并在浮窗里提供待写回卡片，点一下即可同步写回托管文档。
- **两条轻量文档工具：** 插件只注册 `slate_propose`（提出对 `Spec`、`Context`、`Decision` 的修改建议，并拦截对已作废条目的重复作废；默认模式下改规范需核对对话里的用户原话）和 `slate_record`（记录 `Progress`，并在通过用例数下降或声称测试未通过时优先拦截）。

![状态栏上方的 4 秒交接轻提示（中文浅色）](plugin/assets/screenshots/05-handoff-toast-zh-light.png)

![状态栏上方的 4 秒交接轻提示（中文深色）](plugin/assets/screenshots/05-handoff-toast-zh-dark.png)

## 底部栏浮窗：项目账本

点输入框旁的状态图标，会在上方打开一个小浮窗。顶栏只有项目切换（`项目名 ▾`）、🔍 搜索、**复制摘要** 和 ×。不加左右侧栏，也不加全高抽屉。

### 进度回顾、项目记忆与待办事项

![项目账本浮窗（中文浅色）：已同步另一个对话的轻条、进度回顾、带着进度开新对话、项目记忆与「边聊边记」开关](plugin/assets/screenshots/01-overlay-ledger-zh-light.png)

![项目账本浮窗（中文深色）：已同步另一个对话的轻条、进度回顾、带着进度开新对话、项目记忆与「边聊边记」开关](plugin/assets/screenshots/01-overlay-ledger-zh-dark.png)

- **进度回顾：** 当前对话进展到哪一步。装了 DSH-Strata 时，点 **看折叠摘要** 在浮窗里原地翻看。
- **边聊边记**（页脚开关，默认开启）：聊天里出现新约定、改主意、新待办、确认完成时自动更新。改主意会替换旧条；装了 DSH-Mem0 时，旧条对应的全局记忆标为过期。图标轻闪 `+1`，每条自动改动都能撤回，闲聊不记。
- **同项目并行对话同步：** 同一项目的另一个对话记下新内容后，这边下一轮会静默附带一次。你的消息下方有一行灰字说明，浮窗里显示来自哪个对话，可以直接跳过去。

### 跨对话搜索

![搜索（中文浅色）：输入框、搜索范围，以及按时间从新到旧的折叠摘要、待办和项目记忆结果](plugin/assets/screenshots/02-overlay-search-zh-light.png)

![搜索（中文深色）：输入框、搜索范围，以及按时间从新到旧的折叠摘要、待办和项目记忆结果](plugin/assets/screenshots/02-overlay-search-zh-dark.png)

🔍 同时查项目记忆（含已替换的旧条）、待办事项；装了 DSH-Strata 时还查本项目所有对话的折叠摘要。点结果在浮窗里原地打开，可以跳回原对话。只装 Slate 时，范围行会说明不含折叠摘要。

### 带着进度开新对话

![带着进度开的新对话（中文浅色）：看带了什么、回原对话](plugin/assets/screenshots/03-overlay-relay-zh-light.png)

![带着进度开的新对话（中文深色）：看带了什么、回原对话](plugin/assets/screenshots/03-overlay-relay-zh-dark.png)

对话上下文快满时（装了 DSH-Strata 时状态图标会微亮），点 **带着进度开新对话**，新对话第一轮会静默带上折叠摘要（只装 Slate 时是 Slate 整理的两句进度）、项目记忆和未完成的待办。原对话完整保留，点 **看带了什么** 能看到带过去的全部内容。

### 折叠摘要

![折叠摘要页（中文浅色）：主题、压缩后的阶段总结、原始对话片段与跳回原对话](plugin/assets/screenshots/04-overlay-fold-zh-light.png)

![折叠摘要页（中文深色）：主题、压缩后的阶段总结、原始对话片段与跳回原对话](plugin/assets/screenshots/04-overlay-fold-zh-dark.png)

DSH-Strata 的折叠摘要在浮窗里逐段翻看，可按需展开原文，并跳回原对话。项目没有折叠记录时不显示这个入口。

## 状态栏图标

![输入框旁的状态栏图标（中文浅色）：待命、运行中、报错、等你处理、刚完成与不可用状态](plugin/assets/screenshots/06-dock-states-zh-light.png)

![输入框旁的状态栏图标（中文深色）：待命、运行中、报错、等你处理、刚完成与不可用状态](plugin/assets/screenshots/07-dock-states-zh-dark.png)

输入框旁用一句短状态说明当前情况（`1 报错`、`1 待审批`、`1 待回答`、`1 未通过`、`1 中断`、`1 待确认`、`2 运行` 或 `待命`）；有待确认的文档改动、并行文件冲突或待写回交接时图标同样会变红提醒。点击即可打开项目账本浮窗；每次新会话收到开场交接时，上方会弹出 4 秒轻提示。

- **图标与配色：** 三条轨道与一个节点，与 DSH-Mem0、DSH-Strata 同一色系：待命/运行/等你处理时用前景色，报错或需要你介入的失败用红色，会话完成后冰蓝 8 秒；不用黄色。
- **动效：** 运行时中轨有轻扫光效，需要处理时节点空心抬起，遵循系统的减少动效设置。

## 设置

![设置页「边聊边记」卡片（中文浅色）：开关，以及决策模型正在用哪个模型、地址、模型 ID 与 API 密钥](plugin/assets/screenshots/11-settings-ledger-zh-light.png)

![设置页「边聊边记」卡片（中文深色）：开关，以及决策模型正在用哪个模型、地址、模型 ID 与 API 密钥](plugin/assets/screenshots/12-settings-ledger-zh-dark.png)

![设置页底部与悬浮保存条（中文浅色）：底部栏与联动卡片、恢复默认按钮与未保存修改时的悬浮保存条](plugin/assets/screenshots/15-settings-savebar-zh-light.png)

![设置页底部与悬浮保存条（中文深色）：底部栏与联动卡片、恢复默认按钮与未保存修改时的悬浮保存条](plugin/assets/screenshots/16-settings-savebar-zh-dark.png)

在 DSH 里打开 **插件 → Slate**：

| 卡片 | 设置 | 取值 | 默认 |
|---|---|---|---|
| 边聊边记 | 边聊边记（开关） | 开 / 关（关闭时不调用模型） | 开 |
| | 决策模型 | 边聊边记用哪个模型判断约定和待办：OpenAI 兼容地址、模型 ID、API 密钥，可「重新检测」「测试连接」；不填就用 DSH 的决策模型或默认模型 | 不填 |
| 底部栏 | 在底部栏显示 | 开 / 关 | 开 |
| | 底部栏显示详情 | 开 / 关 | 关 |
| 联动 | DSH-Strata、DSH-Mem0 各一行状态 | 只读状态（**已联动**、已安装或未安装） | — |

点 **保存设置** 后立即生效，无需重启 DSH。Slate 每 60 秒核对一次全部会话（审批、报错、轮次结束会立即更新），完成的会话保留 24 小时的「完成」标记；这两项不再提供设置。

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
dsh plugin --profile web add ./lightcheng-dsh-slate-0.3.2.tgz
```

用 `link:` 方式安装时，设置页读不到配置 schema（可选依赖 `@deepseek-ai/schemastery` 无法从链接目录解析），设置会回退为默认值。请用 tarball 或 npm 包。

`dsh` 不在 `PATH` 里时：macOS 用 `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`，Windows 用 `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`。可装在 DSH `>=0.2.1-rc.5 <0.4.0-0`。安装后重启 DSH。在反向代理的子路径（如 `/dsh/`）下使用时，用 `--trusted-host <代理主机:端口>` 启动 `dsh web`。

## 工作原理

状态与托管项目文档保存在 `$DSH_HOME/storages/dsh-slate/v3/`（`docs/<projectId>/` 下保存 `Spec`、`Context`、`Decision`、`Progress` 及对应的 `rules.json`、`edits.json`、`handoffs.json`、`injections.json`；另存会话与提醒记录）。默认不改写工作区文件；选择开启仓库 `docs/` 模式的工程，会在 `docs/.slate.json`、`docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` 和 `docs/adr/` 的 Slate 管理区块内同步，同时保留手写正文不覆盖。状态栏与浮窗通过 DSH 已登录的 `/api` 路由通信。

## 开发

```sh
cd plugin
npm run build            # src/ → lib/client.js
npm run verify           # 构建、i18n 键一致性、静态检查、单元测试
npm run test:ui-stress   # 在真实 DSH web 上跑无头 Chromium：360/420/600/1440 px × 中/英 × 浅/深
node scripts/dock-ui-test.mjs   # 在临时 DSH 上测底部栏、浮窗和设置页
npm pack --dry-run
```

浏览器脚本需要 Playwright：装在 `plugin/` 下，或把 `PLAYWRIGHT_ENTRY` 指向某个 `playwright/index.mjs`。实机测试脚本会在 `.test-runtime/` 下创建临时 `DSH_HOME`、`HOME` 和 profile，绑定 `127.0.0.1` 的随机端口，结束后全部删除。验证说明见 [TESTING.md](TESTING.md)，需求见 [SPEC.md](SPEC.md)，发布见 [RELEASE.md](RELEASE.md) 和 [MARKETPLACE.md](MARKETPLACE.md)。

## 发布说明

发布说明为双语，英文在前：[RELEASE.md](RELEASE.md)。

在 GitHub 上新建 release 就会自动发到 npm：tag 写成 `vX.Y.Z`，和 `plugin/package.json` 的 `version` 一致。勾选 **pre-release** 时发布到 `next` 标签。详见 [RELEASE.md](RELEASE.md) 的「如何发布」。

## 许可

[MIT](LICENSE)
