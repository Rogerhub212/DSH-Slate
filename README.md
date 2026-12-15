# DSH-Slate

**English** | [简体中文](README.zh-CN.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="plugin/assets/icon-dark.png" />
    <img src="plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate icon" />
  </picture>
</p>

Project docs, quiet first-turn handoffs, and session status for DeepSeek Harness (DSH).

Slate maintains per-project documents (`Spec`, `Context`, `Decision`, `Progress`) in managed storage without modifying files in your workspace, quietly adds a compact handoff brief when a new session starts, and sits right next to the composer as a status bar icon with a 4-tab overlay.

Repository: <https://github.com/light-cheng/DSH-Slate> · npm: [`@lightcheng/dsh-slate`](https://www.npmjs.com/package/@lightcheng/dsh-slate)

## Quiet first-turn handoff & two doc tools

- **Quiet first-turn handoff:** When a new session starts in a project, Slate appends one bounded brief (`<= 800` chars, starting with `[Slate auto-handoff, not from the user]`) so the model immediately knows recent specs, decisions, context, and progress without changing earlier prompt prefixes.
- **4-second handoff light toast:** Right when a new session receives its handoff brief, a 4-second light toast appears above the status bar icon showing the project handoff status; click it to jump straight to that project in the overlay.
- **>24h inactivity auto-backfill:** If a project has had no updates for over 24 hours, Slate automatically fills recent commit progress into the handoff and surfaces an unsynced backfill card so you can inspect or sync it back to managed docs in one click.
- **Two lightweight doc tools:** Slate registers only `slate_propose` (propose updates to `Spec`, `Context`, or `Decision`—in `Default` mode, spec updates require a verified user quote from the conversation) and `slate_record` (record `Progress`, guarding against unexpected pass-count drops).

![4-second handoff light toast above the status bar dock in English light mode](plugin/assets/screenshots/05-handoff-toast-en-light.png)

![4-second handoff light toast above the status bar dock in English dark mode](plugin/assets/screenshots/05-handoff-toast-en-dark.png)

## 4-tab status bar overlay

Starting in 0.3.x, Slate replaces the old right-sidebar panel with a compact 4-tab overlay anchored directly above the composer status bar icon (`Overview` / `Docs` / `Rules` / `Links`). Opening it never crowds your workspace editor or terminal.

### Overview

![4-tab status bar overlay Overview tab in English light mode: pending edit approvals, parallel edit warning, unsynced handoff backfill, and quick jumps](plugin/assets/screenshots/01-overlay-overview-en-light.png)

![4-tab status bar overlay Overview tab in English dark mode: pending edit approvals, parallel edit warning, unsynced handoff backfill, and quick jumps](plugin/assets/screenshots/01-overlay-overview-en-dark.png)

- **Needs attention:** Pending doc edit proposals (in `Ask every time` mode or sensitive spec edits), parallel file edit warnings across running sessions, and sessions awaiting approval, answer, or error review.
- **Unsynced handoff backfills:** When a >24h handoff auto-fills commit progress, sync it back to `Progress` or dismiss it right from Overview.
- **Recent handoff & quick jumps:** See the latest handoff summary and jump straight to `Docs`, `Rules`, or `Settings`.

### Docs

![Docs tab in English light mode: edit mode switcher, expandable red/green diff lines, user quote source, and one-click Approve/Reject/Undo](plugin/assets/screenshots/02-overlay-docs-en-light.png)

![Docs tab in English dark mode: edit mode switcher, expandable red/green diff lines, user quote source, and one-click Approve/Reject/Undo](plugin/assets/screenshots/02-overlay-docs-en-dark.png)

- **Three edit modes:** Switch per project between `Auto` (apply updates automatically), `Default` (spec changes verify a user quote; context/decision updates apply directly), and `Ask every time` (hold all proposals for your one-click review).
- **Expandable red/green diffs & user quote source:** Inspect exact added/removed lines and the verified user quote behind any spec change, then **Approve**, **Reject**, or **Undo**.
- **Safe undo with conflict guard:** Undoing checks the document hash first—if the document changed externally after that edit, Slate pauses without overwriting so you can inspect the full project docs or dismiss the warning.
- **Full project docs modal:** Open a clean read-only full-screen modal showing `Spec`, `Context`, `Decision`, and `Progress` side by side with copy and quick edit actions.

![Read-only full project docs modal in English light mode](plugin/assets/screenshots/10-doc-modal-en-light.png)

![Read-only full project docs modal in English dark mode](plugin/assets/screenshots/10-doc-modal-en-dark.png)

### Rules

![Rules tab in English light mode: recent handoff and reminder feed with Resend, Save as rule, Mute, and manual project rules](plugin/assets/screenshots/03-overlay-rules-en-light.png)

![Rules tab in English dark mode: recent handoff and reminder feed with Resend, Save as rule, Mute, and manual project rules](plugin/assets/screenshots/03-overlay-rules-en-dark.png)

- **Recent handoffs & reminders:** Re-send a handoff or reminder to the active session in that project, mute that log entry, or promote an entry into a fixed project rule.
- **Manual project rules:** Add or toggle rules on/off anytime. Rules are stored under `$DSH_HOME/storages/dsh-slate/v3/docs/<projectId>/rules.json` (with optional read-only `<project>/.dsh/slate-rules.json`), never using regular expressions.

### Links

![Links tab in English light mode: live coordination status for DSH-Strata and DSH-Mem0](plugin/assets/screenshots/04-overlay-links-en-light.png)

![Links tab in English dark mode: live coordination status for DSH-Strata and DSH-Mem0](plugin/assets/screenshots/04-overlay-links-en-dark.png)

Shows live compatibility and active coordination status for **DSH-Strata** and **DSH-Mem0**, or clearly explains when an optional companion plugin is not installed or paused.

## Status bar icon

![Status bar icon states next to the composer in English light mode: ready, running, new error, waiting for you, reminder for you, done in ice blue, and unavailable](plugin/assets/screenshots/06-dock-states-en-light.png)

![Status bar icon states next to the composer in English dark mode: ready, running, new error, waiting for you, reminder for you, done in ice blue, and unavailable](plugin/assets/screenshots/07-dock-states-en-dark.png)

Next to the composer, Slate shows one compact status (`1 error`, `1 to approve`, `1 to answer`, `1 failing`, `1 stopped`, `1 for you`, `1 pending`, `2 running`, or `Ready`). Pending doc edits, file conflicts, or unsynced handoffs also light the status bar glyph red; clicking opens the 4-tab overlay, and a 4-second handoff light toast pops up when a new session receives its brief.

- **Glyph & colours:** Three tracks and a node matching DSH-Mem0 and DSH-Strata—foreground colour when ready, running, or waiting; red on errors or failing checks that need you; ice blue for 8 seconds after a session completes. No yellow.
- **Motion:** A subtle light sweeps while sessions run, lifts hollow when waiting on your action, and honors `prefers-reduced-motion`.

## Process reminders (off by default in 0.3.x)

In 0.3.x, **Remind the model** defaults to **off** so Slate runs quietly with zero model calls of its own and without interrupting turns unless you enable it under **Plugins → Slate**. When enabled:

| Level | Behaviour |
|---|---|
| **Off** | Quiet mode. Problems only show in the overlay and status bar. |
| **Light** | Holds a turn open once before ending if code changed without tests or checks are failing; never wakes stopped sessions (max 2 per problem). |
| **Standard** | Everything in Light, plus end-of-turn progress checklist reminders and in-run alerts. |
| **Active** | Everything in Standard, plus bounded wake-ups for stopped sessions with backoff and hourly caps. |
| **Custom** | Toggle individual reminder types (untested edits, failing tests, repeated failures, parallel file edits, stale retest, hand-off timing) and caps. |

### Turning reminders off anytime

1. Keep **Remind the model** toggled off (0.3.x default) or pick **Off** on the level bar.
2. Start DSH with `DSH_SLATE_REMINDERS=off` (`restrained`, `standard`, and `active` are also supported and override the settings page).

## Settings

![Settings page, Remind the model card in English light mode: Off / Light / Standard / Active reminder level bar](plugin/assets/screenshots/08-settings-strength-en-light.png)

![Settings page, Remind the model card in English dark mode: Off / Light / Standard / Active reminder level bar](plugin/assets/screenshots/09-settings-strength-en-dark.png)

![Settings page, Rule learning card in English light mode: decision model selector, frequency picker, and plain-language What Slate learned](plugin/assets/screenshots/11-settings-learn-en-light.png)

![Settings page, Rule learning card in English dark mode: decision model selector, frequency picker, and plain-language What Slate learned](plugin/assets/screenshots/12-settings-learn-en-dark.png)

![Decision-model setup dialog in English light mode: workspace selector, grouped model picker, and prompt preview](plugin/assets/screenshots/13-settings-learn-assist-en-light.png)

![Decision-model setup dialog in English dark mode: workspace selector, grouped model picker, and prompt preview](plugin/assets/screenshots/14-settings-learn-assist-en-dark.png)

![Settings page in English light mode: Status bar and Works with cards, Restore defaults button, and floating save bar](plugin/assets/screenshots/15-settings-savebar-en-light.png)

![Settings page in English dark mode: Status bar and Works with cards, Restore defaults button, and floating save bar](plugin/assets/screenshots/16-settings-savebar-en-dark.png)

In DSH, **Plugins → Slate**:

| Card | Setting | Values | Default |
|---|---|---|---|
| Remind the model | Remind the model (switch) | on / off | off |
| | Reminder level | Off / Light / Standard / Active, plus Custom | Standard (when enabled) |
| | When another session has a problem | Board only / Send to that session / Start a new session | Send to that session |
| Rule learning | Enable rule learning (switch) | on / off (no model calls when off) | off |
| | Frequency | Daily / Every 3 days / Weekly / Manual only | Daily |
| | Run now & Pause learned rules | Manual trigger, pause switch, and expandable **What Slate learned** (**Undo** / **Restore**, **Apply** / **Dismiss**) | — |
| Board | Show a summary when you come back | on / off | on |
| | Checklist | Per-project custom checklist file with **Clear**; **Restore all checklist hints** | — |
| Refresh | Refresh | 10 s / 30 s / 60 s / 5 min / Manual | 60 s |
| | Keep done for | 2 hours / 24 hours / 3 days | 24 hours |
| Status bar | Show in status bar | on / off | on |
| | Show details in the status bar | on / off | off |
| Works with | Status lines for DSH-Strata and DSH-Mem0 | Read-only status (**Linked**, Installed, or Not installed) | — |

Changes apply immediately after clicking **Save settings** without restarting DSH.

## Works with DSH-Strata and DSH-Mem0

Both are optional; Slate on its own is fully usable.

| Installed | What changes in Slate |
|---|---|
| [DSH-Strata](https://github.com/light-cheng/dsh-strata) | Shares per-session context compaction lines (`strataBudget` v2 `lines()`), coordinates hand-off timing so Slate stays out of Strata's compaction turns, and uses Strata's token budget helper for bounded notes. |
| [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0) | Uses the same project identity rules, reads non-Slate redacted project memories in optional Rule learning (`mem0Recall` v1), and emits decision-replacement events when a project `Decision` changes so stale memories are superseded. |
| Neither | Coordination sections reflect unavailable/not-installed state cleanly with no clutter. |

## Install

| DSH runtime | Command |
|---|---|
| Desktop app | `dsh plugin --profile desktop add @lightcheng/dsh-slate` |
| `dsh web` | `dsh plugin --profile web add @lightcheng/dsh-slate` |

To try a local build, install its tarball:

```sh
cd plugin
npm pack
dsh plugin --profile web add ./lightcheng-dsh-slate-0.2.9.tgz
```

A `link:` install cannot load the settings page's schema (the optional `@deepseek-ai/schemastery` peer is not resolved from a linked folder), so settings fall back to the defaults. Use the tarball or the npm package.

If `dsh` is not on your `PATH`: macOS `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`, Windows `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`. Installs on DSH `>=0.2.1-rc.5 <0.4.0-0`. Restart DSH after installing. Behind a reverse proxy under a sub-path such as `/dsh/`, start `dsh web` with `--trusted-host <proxy-host:port>`.

## How it works

State and project documents live under `$DSH_HOME/storages/dsh-slate/v3/` (`docs/<projectId>/` for managed `Spec` / `Context` / `Decision` / `Progress` alongside `rules.json`, `edits.json`, `handoffs.json`, and `injections.json`; `learn/` for optional rule-learning state; plus session and reminder logs). Slate never modifies files inside your workspace directory. The status bar icon and 4-tab overlay communicate with DSH through signed-in `/api` routes.

## Development

```sh
cd plugin
npm run build            # src/ → lib/client.js
npm run verify           # build, i18n key parity, static gates, unit tests
npm run test:ui-stress   # headless Chromium on a real DSH web: 360/420/600/1440 px × zh/en × light/dark
node scripts/dock-ui-test.mjs   # status bar, 4-tab overlay, and settings page on a temporary DSH
npm pack --dry-run
```

The browser scripts need Playwright: install it in `plugin/` or set `PLAYWRIGHT_ENTRY` to a `playwright/index.mjs`. Live test scripts create temporary `DSH_HOME`, `HOME`, and profiles under `.test-runtime/`, bind `127.0.0.1` on random ports, and remove temporary data afterwards. See [TESTING.md](TESTING.md) for verification details, [SPEC.md](SPEC.md) for requirements, and [RELEASE.md](RELEASE.md) / [MARKETPLACE.md](MARKETPLACE.md) for publishing.

## Release notes

Release notes are bilingual with English first: [RELEASE.md](RELEASE.md).

Creating a GitHub release publishes the package to npm automatically: tag it `vX.Y.Z`, matching the `version` in `plugin/package.json`. A release marked **pre-release** is published to the `next` dist-tag. See "Publishing" in [RELEASE.md](RELEASE.md).

## License

[MIT](LICENSE)
