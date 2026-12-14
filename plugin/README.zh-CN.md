# DSH-Slate

[English](https://github.com/light-cheng/DSH-Slate/blob/main/README.md) | **简体中文**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-dark.png" />
    <img src="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate 图标" />
  </picture>
</p>

给 DeepSeek Harness（DSH）使用的项目板插件。

按项目查看 DSH 各会话的工作状态：哪些会话需要你、哪些在运行、哪些刚完成，以及项目的进度清单做到了哪一项。正在工作的会话出现 Slate 看得到的问题时，Slate 会给那个会话留一条短提醒。界面在右侧栏「项目」Tab、输入框旁的一行短句，以及设置页。

## Token：没有问题时 0 Token，有问题时一条短提醒

- **没有问题，什么都不加。** 不注册工具，不加系统提示段，不往 runtime context 放东西；在默认的 **规则学习** 关闭状态下 Slate 自己从不调用模型。监控本身 0 Token。
- **可选规则学习（默认关闭）：** 在 **插件 → Slate** 手动开启后，仅在会话外使用 DSH 默认模型整理历史提醒与反馈（严格脱敏、token 封顶、不改动会话内请求）。
- **有问题，只追加一条短提醒**到那个会话末尾：约 120 token 以内，开头写明「【Slate 自动提醒，不是用户发的】」，只说事实，加一句可选建议。已缓存的提示词前缀不变；每一步最多一条插件提醒。
- **有上限：** 同一问题最多提醒 2 次（「积极」档 3 次），之后转给你：会话出现在项目板的「需要确认」里，标上 `↑`。
- **不动手：** Slate 从不改文件、不调工具、不替你审批、不替模型勾清单。所有会开一轮的操作都要你点了才发生。

## 提醒强度

| 档 | 提醒哪些 |
|---|---|
| **关闭** | 不提醒，问题只在项目板显示 |
| **克制** | 没跑测试、测试未通过、改后没重测、反复重试、多个会话改同一文件、测试又失败；改了没测、验证仍未通过或改后没重测时，在收尾前提醒；不叫醒已经停下的会话 |
| **标准**（默认） | 克制的全部，加该勾清单了、该写交接了；运行中的会话即时提醒 |
| **积极** | 标准的全部，加叫醒已经停下的会话（之后两次叫醒至少隔 30 分钟、每次多隔 30 分钟、最长 6 小时，每个会话最多 5 次，都可调）；同一问题最多 3 次；消耗明显更多的 token |

「自定义」可逐项开关每种提醒。「该写交接了」需要支持折叠线的 DSH-Strata 版本（`strataBudget` v2 `lines()`），没有时整项隐藏。

**怎么关闭提醒：** 在 **插件 → Slate** 把「提醒强度」设为 **关闭**；或关掉「提醒模型」开关（所选的档会保留）；或用 `DSH_SLATE_REMINDERS=off` 启动 DSH（覆盖设置页）。无论哪种，项目板照常显示各会话的状态。

## 能看到什么

- **当前项目：** 离开 30 分钟以上回来时的回来摘要；项目卡提供 **通用任务** / **代码开发** / **自动** 模式切换（非代码工作区自动归为通用任务并关闭代码检查类提醒）、项目规则与建议入口，以及进度清单（只读，只认复选框，取你指定的文件，或项目根目录 / `docs/` 下的 `MAINTENANCE.md`、`PROGRESS.md`、`SPEC.md`），未勾条目可「派发新会话」，任一条目可「在此会话中修改」（把这一项填进当前会话输入框，不发送）。项目板还列出运行中会话、Slate 提醒记录（支持 **这条不对** 一键写入 0 Token 快捷规则）和「近期完成」。Slate 仍在提醒模型的验证失败会话带 ✕ 列在「近期完成」。
- **需要确认：** 点开标签可查看操作。DSH `0.2.2-rc.5` / `0.3.0-rc.1` 支持就地审批与回答。中断的会话可「续跑」。报错和未通过行可选「知道了」「在原会话修复」或「新建会话修复」。其他带 ↑ 的提醒可选「知道了」或「在原会话处理」。
- **全部：** 所有项目的会话，分成「需介入」「运行中」「近期完成」。
- **底部栏：** 一行短句，例如 `1 待审批`、`2 运行`；报错或有需要你处理的验证失败时图标变红，会话完成后 8 秒为冰蓝，有会话运行时轻微动起来（开启「减少动态效果」时不动）。

![当前项目监控台，中文浅色](assets/screenshots/01-board-zh-light.png)

![当前项目监控台，中文深色](assets/screenshots/02-board-zh-dark.png)

![Slate 提醒记录：不同回应和一件转给你的问题，中文浅色](assets/screenshots/04-reminder-log-zh-light.png)

![回来摘要横幅，中文浅色](assets/screenshots/05-away-summary-zh-light.png)

![底部栏图标各状态，中文浅色](assets/screenshots/06-dock-states-zh-light.png)

![设置页的 4 档提醒强度条，中文浅色](assets/screenshots/08-settings-strength-zh-light.png)

![项目模式切换、规则抽屉与「这条不对」快捷规则，中文浅色](assets/screenshots/10-rules-wrong-zh-light.png)

![设置页「规则学习」卡片：决策模型选择与人话版「Slate 学到了什么」，中文浅色](assets/screenshots/11-settings-learn-zh-light.png)

![「让 DSH 帮我配决策模型」确认弹窗：选工作区、选模型与提示词预览，中文浅色](assets/screenshots/13-settings-learn-assist-zh-light.png)

![设置页底部栏与联动卡片、恢复默认按钮与未保存修改时的悬浮保存条，中文浅色](assets/screenshots/15-settings-savebar-zh-light.png)

更多截图（底部栏和设置页的深色、清单的三种提示）见[仓库 README](https://github.com/light-cheng/DSH-Slate/blob/main/README.zh-CN.md)。截图数据来自测试夹具。

## 与 DSH-Strata、DSH-Mem0 联动

两者都是可选的。装了 [DSH-Strata](https://github.com/light-cheng/dsh-strata) 时，其他活跃会话的行上显示上下文用量：Strata 提供每会话折叠线（`strataBudget` v2 `lines()`）时，从自动折叠线提前 5 个百分点起为琥珀色，到强制折叠线变红；否则 65% 起琥珀色，75% 起红色。Strata 在同一步有提示时，Slate 的提醒顺延到下一步。项目名与 [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0) 用同一规则；装有支持 `mem0Recall` v1 的 Mem0 时，可选 **规则学习** 还可只读召回脱敏后的非 Slate 项目记忆（0 自我循环）。缺任何一个时，对应部分完全不出现。

## 安装

| DSH 运行方式 | 命令 |
|---|---|
| 桌面应用 | `dsh plugin --profile desktop add @lightcheng/dsh-slate` |
| `dsh web` | `dsh plugin --profile web add @lightcheng/dsh-slate` |

试用本地构建时安装 tarball（在 `plugin/` 里 `npm pack`，再 `dsh plugin --profile <名称> add ./lightcheng-dsh-slate-<版本>.tgz`）。`link:` 方式安装时设置页加载不到 schema，设置会回退为默认值。

如果 `dsh` 不在 `PATH` 中：macOS 为 `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`，Windows 为 `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`。可装在 DSH `>=0.2.1-rc.5 <0.4.0-0`，在 `0.2.2-rc.5` 上开发和测试。安装后重启 DSH。

## 设置

在 DSH 的 **插件 → Slate**：「提醒模型」（开关、提醒强度、自定义、其他会话出问题时）、「规则学习」（默认关闭、整理频率、token 上限、**现在整理**、暂停学到的规则、**Slate 学到了什么**）、「项目板」（回来摘要、手动指定的清单文件、恢复清单提示）、「刷新」、「底部栏」和「联动」（只显示，没有开关：DSH-Strata、DSH-Mem0 各显示已联动、已安装或未安装，后面一句话说明联动后多了什么，或为什么没联动）。点「保存设置」后生效，不用重启。

## 从 0.1.x 升级

0.2.0 不再有汇报进度的工具、任务看板和可编辑的项目目标，进度清单取代了目标。旧文件不会被改动。0.1.x 的旧记录保存在 `~/.dsh/storages/dsh-slate/projects/`（JSON 文件），0.2.0 不再显示。

源码、问题反馈与更新说明：<https://github.com/light-cheng/DSH-Slate> · [MIT](https://github.com/light-cheng/DSH-Slate/blob/main/LICENSE)

## 发布说明

发布说明为双语，英文在前：[RELEASE.md](https://github.com/light-cheng/DSH-Slate/blob/main/RELEASE.md)。
