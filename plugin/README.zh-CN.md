# DSH-Slate

[English](https://github.com/light-cheng/DSH-Slate/blob/main/README.md) | **简体中文**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-dark.png" />
    <img src="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate 图标" />
  </picture>
</p>

给 DeepSeek Harness（DSH）使用的项目文档、安静开场交接与状态浮窗插件。

Slate 默认在托管目录里按项目记下进度回顾、项目记忆和待办事项，不改写工作区文件（仓库 `docs/` 模式可选）；开启新对话时安静带上这些内容，并在输入框旁提供状态图标，点开就是项目账本浮窗。

## 底部栏与浮窗

- **安静开场交接：** 在项目里开新对话时，Slate 会附上一条精简交接（最多 800 字，开头写明「【Slate 自动交接，不是用户发的】」），并在状态栏图标旁显示 4 秒轻提示；超过 24 小时未记录时会自动补齐近期进展，点一下即可同步写回托管文档。
- **两条轻量文档工具：** 只注册 `slate_propose`（记录规范、上下文与决策变更及 `旧 → 新` 替换并拦截重复作废，默认模式下改规范需核对用户原话）和 `slate_record`（记录进度，并优先拦截通过用例数回退或失败声明）。
- **项目账本浮窗：** 输入框旁的小浮窗，顶栏只有项目切换、🔍 搜索、**复制摘要** 和 ×。
  - **进度回顾、项目记忆与待办事项**，由 **边聊边记** 自动更新（新约定、改主意、新待办、确认完成；每条自动改动都能撤回）。
  - **跨对话搜索：** 查项目记忆（含已替换的旧条）、待办；装了 DSH-Strata 时还查所有对话的折叠摘要。
  - **带着进度开新对话：** 新对话第一轮静默带上进度、项目记忆和未完成的待办。
  - **同项目并行对话** 在下一轮静默获得彼此新记下的内容。

![状态栏上方的 4 秒交接轻提示，中文浅色](assets/screenshots/05-handoff-toast-zh-light.png)

![项目账本浮窗：进度回顾、项目记忆与「边聊边记」，中文浅色](assets/screenshots/01-overlay-ledger-zh-light.png)

![跨对话搜索项目记忆、待办与折叠摘要，中文浅色](assets/screenshots/02-overlay-search-zh-light.png)

![带着进度开的新对话，中文浅色](assets/screenshots/03-overlay-relay-zh-light.png)

![浮窗里的折叠摘要页，中文浅色](assets/screenshots/04-overlay-fold-zh-light.png)

![底部栏图标各状态，中文浅色](assets/screenshots/06-dock-states-zh-light.png)

![设置页「边聊边记」卡片：开关与决策模型正在用哪个模型，中文浅色](assets/screenshots/11-settings-ledger-zh-light.png)

![设置页底部栏与联动卡片、恢复默认按钮与未保存修改时的悬浮保存条，中文浅色](assets/screenshots/15-settings-savebar-zh-light.png)

深色模式截图见[仓库 README](https://github.com/light-cheng/DSH-Slate/blob/main/README.zh-CN.md)。截图均使用脱敏示例数据。

## Token

- **监控不调用模型**，也不改系统提示词或对话内容。
- **边聊边记**只在一句话说到约定、改主意或待办时才问决策模型；闲聊、提问和贴代码直接跳过，不调用模型。在 **插件 → Slate** 关掉后不调用模型。

## 与 DSH-Strata、DSH-Mem0 联动

两者均为可选。装了 [DSH-Strata](https://github.com/light-cheng/dsh-strata) 时，交接与上下文折叠节奏自动错开（`strataBudget` v2），挂接对话归档（`strataArchive` v1）并支持浮窗只读查看；装了 [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0) 时，共享项目归属与只读背景（`mem0Context` / `mem0Recall` v1），在决策作废时发出 `slate/decision-superseded` 通知，并支持确认升级跨项目规则为全局偏好（`mem0Sync` v1）。

## 安装

| DSH 运行方式 | 命令 |
|---|---|
| 桌面应用 | `dsh plugin --profile desktop add @lightcheng/dsh-slate` |
| `dsh web` | `dsh plugin --profile web add @lightcheng/dsh-slate` |

试用本地构建时安装 tarball（在 `plugin/` 里 `npm pack`，再 `dsh plugin --profile <名称> add ./lightcheng-dsh-slate-<版本>.tgz`）。

如果 `dsh` 不在 `PATH` 中：macOS 为 `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`，Windows 为 `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`。可装在 DSH `>=0.2.1-rc.5 <0.4.0-0`。安装后重启 DSH。

源码、问题反馈与更新说明：<https://github.com/light-cheng/DSH-Slate> · [MIT](https://github.com/light-cheng/DSH-Slate/blob/main/LICENSE)
