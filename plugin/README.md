# DSH-Slate

**English** | [简体中文](https://github.com/light-cheng/DSH-Slate/blob/main/README.zh-CN.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-dark.png" />
    <img src="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate icon" />
  </picture>
</p>

Project docs, quiet first-turn handoffs, and session status for DeepSeek Harness (DSH).

Slate keeps a per-project ledger (progress recap, project memory, todos) in managed storage by default without altering workspace files (repo `docs/` mode is optional), quietly brings it into new chats, and sits next to the composer as a status bar icon that opens the project ledger overlay.

## Status bar & overlay

- **Quiet first-turn handoff:** When a new session starts in a project, Slate appends one bounded brief (`<= 800` chars, marked as `[Slate auto-handoff, not from the user]`) and displays a 4-second light toast next to the status bar icon. After more than 24 hours away, it auto-fills recent commit progress and lets you sync it back in one click.
- **Two lightweight doc tools:** Slate registers only `slate_propose` (for spec/context/decision updates with `old → new` supersede diffs and invalid-re-supersede checks—backed by a verified user quote in Default mode) and `slate_record` (for progress, guarding against pass-count regressions and failing claims).
- **Project ledger overlay:** one compact overlay above the composer. The top bar holds the project switcher, 🔍 search, **Copy summary** and ×.
  - **Progress recap, project memory and todos**, kept current by **Note as you chat** (new agreements, changed decisions, new todos, confirmed completions; every automatic change can be undone).
  - **Search across chats:** project memory (including replaced items), todos and, with DSH-Strata, every chat's fold summaries.
  - **New chat with progress:** a clean chat whose first turn quietly carries the progress, project memory and open todos.
  - **Parallel chats in one project** quietly pick up each other's new notes on their next turn.

![4-second handoff light toast above the status bar dock, English, light](assets/screenshots/05-handoff-toast-en-light.png)

![Project ledger overlay with progress recap, project memory and Note as you chat, English, light](assets/screenshots/01-overlay-ledger-en-light.png)

![Search across project memory, todos and fold summaries, English, light](assets/screenshots/02-overlay-search-en-light.png)

![New chat that carried progress, English, light](assets/screenshots/03-overlay-relay-en-light.png)

![Fold summary page inside the overlay, English, light](assets/screenshots/04-overlay-fold-en-light.png)

![Status bar icon states, English, light](assets/screenshots/06-dock-states-en-light.png)

![Settings page Note as you chat card with its switch and the Decision model in use, English, light](assets/screenshots/11-settings-ledger-en-light.png)

![Settings page Status bar and Works with cards, Restore defaults and the floating save bar on unsaved changes, English, light](assets/screenshots/15-settings-savebar-en-light.png)

Dark mode screenshots are in the [repository README](https://github.com/light-cheng/DSH-Slate#readme). Screenshot data uses synthetic test fixtures.

## Tokens

- **Watching makes no model calls** and leaves the system prompt and conversation untouched.
- **Note as you chat** asks the decision model only about a message that states an agreement, a change of mind or a todo; small talk, questions and pasted code are skipped without a call. Turn it off under **Plugins → Slate** and it makes no model calls.

## Works with DSH-Strata and DSH-Mem0

Both are optional. With [DSH-Strata](https://github.com/light-cheng/dsh-strata), Slate coordinates handoff timing with context compaction (`strataBudget` v2), links session archives (`strataArchive` v1) with a read-only modal viewer, and attaches auto-fold refs at zero extra model cost. With [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0), Slate shares project identity rules (`mem0Context` / `mem0Recall` v1), emits `slate/decision-superseded` events so outdated memories are retired, and lets you confirm promoting cross-project rules into global preferences (`mem0Sync` v1).

## Install

| DSH runtime | Command |
|---|---|
| Desktop app | `dsh plugin --profile desktop add @lightcheng/dsh-slate` |
| `dsh web` | `dsh plugin --profile web add @lightcheng/dsh-slate` |

To try a local build, install its tarball (`npm pack` in `plugin/`, then `dsh plugin --profile <name> add ./lightcheng-dsh-slate-<version>.tgz`).

If `dsh` is not on your `PATH`: macOS `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`, Windows `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`. Installs on DSH `>=0.2.1-rc.5 <0.4.0-0`. Restart DSH after installing.

Source, issues and release notes: <https://github.com/light-cheng/DSH-Slate> · [MIT](https://github.com/light-cheng/DSH-Slate/blob/main/LICENSE)
