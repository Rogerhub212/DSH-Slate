# DSH-Slate

**English** | [简体中文](https://github.com/light-cheng/DSH-Slate/blob/main/README.zh-CN.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-dark.png" />
    <img src="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate icon" />
  </picture>
</p>

Project docs, quiet first-turn handoffs, and session status for DeepSeek Harness (DSH).

Slate maintains per-project documents (`Spec`, `Context`, `Decision`, `Progress`) in managed storage by default without altering workspace files (or syncs them into repo `docs/` via a 5-step setup wizard), quietly passes a compact brief when a new session starts, and sits right next to the composer as a status bar icon with a 4-tab overlay.

## Status bar & 4-tab overlay

- **Quiet first-turn handoff:** When a new session starts in a project, Slate appends one bounded brief (`<= 800` chars, marked as `[Slate auto-handoff, not from the user]`) and displays a 4-second light toast next to the status bar icon. After more than 24 hours away, it auto-fills recent commit progress and lets you sync it back in one click.
- **Two lightweight doc tools:** Slate registers only `slate_propose` (for spec/context/decision updates with `old → new` supersede diffs and invalid-re-supersede checks—backed by a verified user quote in Default mode) and `slate_record` (for progress, guarding against pass-count regressions and failing claims).
- **4-tab overlay (`Overview` / `Docs` / `Rules` / `Links`):**
  - **Overview:** pending edit approvals, parallel file conflict alerts, unsynced handoff backfills, recent handoff items with read-only Strata archive links, and quick tab jumps.
  - **Docs:** switch edit mode (`Auto` / `Default` / `Ask every time`), optionally run the 5-step `docs/` setup wizard, acknowledge external file edits, expand red/green diff lines and user quotes, undo edits safely, and open the read-only full-doc modal.
  - **Rules:** inspect recent handoffs and reminders (`Send again`, `Save as rule`, persistent `Mute` + restore), add/toggle/delete project rules (synced with `docs/RULES.md` in `docs/` mode), optionally learn correction rules via decision model, and promote cross-project recurring rules to **DSH-Mem0** on confirmation.
  - **Links:** live compatibility contracts (`strataBudget` v2, `strataArchive` v1, `mem0Context` v1, `mem0Sync` v1) and live sync counters with DSH-Strata and DSH-Mem0.

![4-second handoff light toast above the status bar dock, English, light](assets/screenshots/05-handoff-toast-en-light.png)

![4-tab status bar overlay Overview tab, English, light](assets/screenshots/01-overlay-overview-en-light.png)

![4-tab status bar overlay Docs tab with expanded diff and source quote, English, light](assets/screenshots/02-overlay-docs-en-light.png)

![4-tab status bar overlay Rules tab with handoff delivery log and project rules, English, light](assets/screenshots/03-overlay-rules-en-light.png)

![4-tab status bar overlay Links tab for DSH-Strata and DSH-Mem0, English, light](assets/screenshots/04-overlay-links-en-light.png)

![Read-only full project docs preview modal, English, light](assets/screenshots/10-doc-modal-en-light.png)

![Status bar icon states, English, light](assets/screenshots/06-dock-states-en-light.png)

![Settings page with the four-step reminder level bar, English, light](assets/screenshots/08-settings-strength-en-light.png)

![Settings page Rule learning card with decision model selector and plain-language What Slate learned, English, light](assets/screenshots/11-settings-learn-en-light.png)

![Decision-model setup dialog with workspace selector, grouped model picker and prompt preview, English, light](assets/screenshots/13-settings-learn-assist-en-light.png)

![Settings page Status bar and Works with cards, Restore defaults and the floating save bar on unsaved changes, English, light](assets/screenshots/15-settings-savebar-en-light.png)

Dark mode screenshots are in the [repository README](https://github.com/light-cheng/DSH-Slate#readme). Screenshot data uses synthetic test fixtures.

## Tokens & reminders

- **Off by default in 0.3.x:** Watching makes 0 model calls and leaves the system prompt and conversation untouched. You can enable **Remind the model** (`Off` / `Light` / `Standard` / `Active`, plus `Custom`) or optional **Rule learning** anytime under **Plugins → Slate**.
- **Bounded reminders:** When enabled, Slate appends one short note (at most about 120 tokens, starting with `[Slate auto-reminder, not from the user]`) on untested edits, failing checks, repeated failures, or parallel file edits, and stops after the repeat cap.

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
