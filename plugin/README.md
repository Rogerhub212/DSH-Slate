# DSH-Slate

**English** | [简体中文](https://github.com/light-cheng/DSH-Slate/blob/main/README.zh-CN.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-dark.png" />
    <img src="https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate icon" />
  </picture>
</p>

A project board plugin for DeepSeek Harness (DSH).

Work status across your DSH sessions, grouped by project: which sessions need you, which are running, which just finished, and how far the project's checklist has got. When a working session runs into a problem Slate can see, Slate leaves that session one short reminder. It lives in the right sidebar's **Projects** tab, as one line next to the composer, and on its settings page.

## Tokens: zero when nothing is wrong, one short reminder when something is

- **Nothing wrong, nothing added.** No tools, no system-prompt section, nothing in the runtime context, and with **Rule learning** off (default) Slate never calls a model. Watching costs 0 tokens.
- **Optional rule learning (off by default):** enable it in **Plugins → Slate** to analyze past reminders and feedback outside sessions using DSH's default model (redacted, token-capped, never altering in-session requests).
- **Something wrong, one short reminder** appended to the end of that session: at most about 120 tokens, starting with `[Slate auto-reminder, not from the user]`, facts plus one optional suggestion. The cached prompt prefix stays intact, and there is at most one plugin reminder per step.
- **Bounded:** the same problem is reminded at most 2 times (3 on Active); after that it is handed to you: the session shows under *Needs you* on the board, marked `↑`.
- **Hands off:** Slate never edits files, runs tools, approves anything or ticks your checklist. Anything that starts a turn happens only when you click it.

## Reminder levels

| Level | Reminders |
|---|---|
| **Off** | none; problems only show on the board |
| **Light** | no tests run; Tests not passing; not retested after changes; retrying over and over; same file, several sessions; tests failing again; reminds before the turn ends if code is untested, a check is still failing, or code changed after the last check; never wakes a stopped session |
| **Standard** (default) | Light, plus time to tick the checklist and time to write a hand-off; immediate for running sessions |
| **Active** | Standard, plus waking a stopped session when a problem turns up later (30 minutes, then 30 more each time, up to 6 hours between wakes; 5 wakes per session; all adjustable); up to 3 reminders per problem; uses noticeably more tokens |

*Custom* switches each reminder on or off. Time to write a hand-off needs a DSH-Strata release with fold-line support (`strataBudget` v2 `lines()`); without it, it is hidden.

**Turning reminders off:** set the *Reminder level* bar in **Plugins → Slate** to **Off**, or turn off the *Remind the model* switch (your level is kept), or start DSH with `DSH_SLATE_REMINDERS=off` (overrides the settings page). The board keeps showing every session's state either way.

## What you see

- **This project:** a come-back summary after you have been away 30 minutes or more; the project card with the **General task** / **Code project** / **Auto** mode switcher (non-code workspaces auto-detect as General task and turn off code-check reminders), project rules/suggestions drawer, and the progress checklist (read-only, checkboxes only, from the file you chose or `MAINTENANCE.md` / `PROGRESS.md` / `SPEC.md` in the root or `docs/`), with **New session** on open items and **Edit in this session** on any item (fills the current session's message box, never sends). The board also lists running sessions, the Slate reminders log (with **This is wrong** instant 0-token quick rules) and **Recently done**, where failing checks Slate is still handling have a ✕.
- **Needs you:** open a tag to see what you can do. DSH `0.2.2-rc.5` and `0.3.0-rc.1` support approving and answering in place. You can **Resume** interrupted sessions. On failing and error rows, use **Got it**, **Fix in this session** or **Fix in new session**. Other ↑ reminders offer **Got it** and **Handle in this session**.
- **All:** every project's sessions in *Needs attention*, *Running* and *Recently done*.
- **Status bar:** a short status such as `1 to approve` or `2 running`; the icon turns red on errors and failing checks that need your attention, ice blue for 8 seconds when a session finishes, and moves gently while sessions run (no animation with *reduce motion*).

![This project board, English, light](assets/screenshots/01-board-en-light.png)

![This project board, English, dark](assets/screenshots/02-board-en-dark.png)

![Slate reminders log with different outcomes and one problem handed to you, English, light](assets/screenshots/04-reminder-log-en-light.png)

![Come-back summary banner, English, light](assets/screenshots/05-away-summary-en-light.png)

![Status bar icon states, English, light](assets/screenshots/06-dock-states-en-light.png)

![Settings page with the four-step reminder level bar, English, light](assets/screenshots/08-settings-strength-en-light.png)

![Project mode switcher, project rules and This is wrong quick rules, English, light](assets/screenshots/10-rules-wrong-en-light.png)

![Settings page Rule learning card with decision model selector and plain-language What Slate learned, English, light](assets/screenshots/11-settings-learn-en-light.png)

![Decision-model setup dialog with workspace selector, grouped model picker and prompt preview, English, light](assets/screenshots/13-settings-learn-assist-en-light.png)

![Settings page Status bar and Works with cards, Restore defaults and the floating save bar on unsaved changes, English, light](assets/screenshots/15-settings-savebar-en-light.png)

More screenshots (dark mode for the status bar and settings, the three checklist hints) are in the [repository README](https://github.com/light-cheng/DSH-Slate#readme). Screenshot data comes from test fixtures.

## Works with DSH-Strata and DSH-Mem0

Both are optional. With [DSH-Strata](https://github.com/light-cheng/dsh-strata), another live session's row shows its context use: in amber from 5 percentage points before Strata's auto-fold line and red at its forced fold line when Strata provides per-session fold lines (`strataBudget` v2 `lines()`), otherwise amber from 65% and red from 75%; and Slate's reminder steps aside when Strata has a notice for the same step. Project names follow the same rules as [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0); when a compatible Mem0 exposes `mem0Recall` v1, optional **Rule learning** can also read redacted non-Slate project memories with 0 self-feedback loop. When either is missing, its parts do not appear at all.

## Install

| DSH runtime | Command |
|---|---|
| Desktop app | `dsh plugin --profile desktop add @lightcheng/dsh-slate` |
| `dsh web` | `dsh plugin --profile web add @lightcheng/dsh-slate` |

To try a local build, install its tarball (`npm pack` in `plugin/`, then `dsh plugin --profile <name> add ./lightcheng-dsh-slate-<version>.tgz`). A `link:` install cannot load the settings page's schema, so settings fall back to the defaults.

If `dsh` is not on your `PATH`: macOS `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`, Windows `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`. Installs on DSH `>=0.2.1-rc.5 <0.4.0-0`; built and tested on `0.2.2-rc.5`. Restart DSH after installing.

## Settings

In DSH, **Plugins → Slate**: *Remind the model* (switch, reminder level, custom, when another session has a problem), *Rule learning* (off by default, schedule, token caps, **Run now**, pause learned rules, and **What Slate learned**), *Board* (come-back summary, chosen checklist files, restore checklist hints), *Refresh*, *Status bar* and *Works with* (status only, no switches: Linked, Installed or Not installed for DSH-Strata and DSH-Mem0, with one sentence on what linking adds or why it is not linked). Changes apply after **Save settings**, without a restart.

## Upgrading from 0.1.x

0.2.0 no longer has the progress-reporting tools, the task board or the editable project goal; the progress checklist takes the goal's place. The old files are left untouched. 0.1.x records are kept in `~/.dsh/storages/dsh-slate/projects/` (JSON files); 0.2.0 no longer shows them.

Source, issues and release notes: <https://github.com/light-cheng/DSH-Slate> · [MIT](https://github.com/light-cheng/DSH-Slate/blob/main/LICENSE)

## Release notes

Release notes are bilingual with English first: [RELEASE.md](https://github.com/light-cheng/DSH-Slate/blob/main/RELEASE.md).
