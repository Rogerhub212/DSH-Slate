# DSH-Slate

[English](https://github.com/light-cheng/DSH-Slate/blob/main/README.md) | **简体中文**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-dark.png" />
    <img src="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate 图标" />
  </picture>
</p>

给 DeepSeek Harness（DSH）使用的项目文档、安静开场交接与状态浮窗插件。

Slate 默认在托管目录里整理每个项目的文档（`Spec`、`Context`、`Decision`、`Progress`），不改写工作区文件（也可通过 5 步建档向导按需同步进仓库 `docs/`）；开启新会话时安静带上精简交接摘要，并在输入框旁提供状态图标与 4 Tab 浮窗。

## 底部栏与 4 Tab 浮窗

- **安静开场交接：** 在项目里开新对话时，Slate 会附上一条精简交接（最多 800 字，开头写明「【Slate 自动交接，不是用户发的】」），并在状态栏图标旁显示 4 秒轻提示；超过 24 小时未记录时会自动补齐近期进展，点一下即可同步写回托管文档。
- **两条轻量文档工具：** 只注册 `slate_propose`（记录规范、上下文与决策变更及 `旧 → 新` 替换并拦截重复作废，默认模式下改规范需核对用户原话）和 `slate_record`（记录进度，并优先拦截通过用例数回退或失败声明）。
- **4 Tab 浮窗（总览 / 文档 / 规则 / 联动）：**
  - **总览：** 集中处理待确认改动、并行文件改动提醒、待写回的补齐交接，以及附带只读 Strata 归档链接的最近交接条目。
  - **文档：** 切换修改自主度（`全自动` / `默认` / `每次确认`），可选运行 5 步仓库 `docs/` 建档向导、确认外部手改、展开红绿改动对比与原话来源、支持一键安全撤销，也可打开完整项目文档只读弹窗。
  - **规则：** 查看最近提醒与交接记录（再提醒一次、持久化静音与恢复、存成规则），手动增删与开关固定项目规则（`docs/` 模式下同步 `docs/RULES.md`），可选开启纠偏规则学习，以及经确认将跨项目常出现规则升级为 **DSH-Mem0** 全局偏好。
  - **联动：** 查看与 DSH-Strata、DSH-Mem0 的实时联动协议（`strataBudget` v2、`strataArchive` v1、`mem0Context` v1、`mem0Sync` v1）与同步统计计数。

![状态栏上方的 4 秒交接轻提示，中文浅色](assets/screenshots/05-handoff-toast-zh-light.png)

![底部栏 4 Tab 浮窗「总览」页，中文浅色](assets/screenshots/01-overlay-overview-zh-light.png)

![底部栏 4 Tab 浮窗「文档」页（展开对比与来源原话），中文浅色](assets/screenshots/02-overlay-docs-zh-light.png)

![底部栏 4 Tab 浮窗「规则」页（提醒交接记录与项目规则），中文浅色](assets/screenshots/03-overlay-rules-zh-light.png)

![底部栏 4 Tab 浮窗「联动」页（Strata 与 Mem0 状态），中文浅色](assets/screenshots/04-overlay-links-zh-light.png)

![完整项目文档只读浏览弹窗，中文浅色](assets/screenshots/10-doc-modal-zh-light.png)

![底部栏图标各状态，中文浅色](assets/screenshots/06-dock-states-zh-light.png)

![设置页的 4 档提醒强度条，中文浅色](assets/screenshots/08-settings-strength-zh-light.png)

![设置页「规则学习」卡片：决策模型选择与人话版「Slate 学到了什么」，中文浅色](assets/screenshots/11-settings-learn-zh-light.png)

![「让 DSH 帮我配决策模型」确认弹窗：选工作区、选模型与提示词预览，中文浅色](assets/screenshots/13-settings-learn-assist-zh-light.png)

![设置页底部栏与联动卡片、恢复默认按钮与未保存修改时的悬浮保存条，中文浅色](assets/screenshots/15-settings-savebar-zh-light.png)

深色模式截图见[仓库 README](https://github.com/light-cheng/DSH-Slate/blob/main/README.zh-CN.md)。截图均使用脱敏示例数据。

## Token 与过程提醒

- **0.3.x 默认关闭提醒：** 监控本身不调用模型，也不改系统提示词或对话内容。需要时可在 **插件 → Slate** 手动打开 **提醒模型**（关闭 / 克制 / 标准 / 积极，支持自定义）或 **规则学习**。
- **有上限的短提醒：** 开启后检测到改后未测、验证未通过、反复重试或并行改同一文件时，只在末尾追加一条约 120 token 以内的短提醒（写明不是用户发的），到次数上限自动停止。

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
