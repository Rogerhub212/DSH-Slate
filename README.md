# DSH-Slate

**English** | [简体中文](README.zh-CN.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="plugin/assets/icon-dark.png" />
    <img src="plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate icon" />
  </picture>
</p>

Project docs (`Spec`, `Context`, `Decision`, `Progress`), quiet first-turn handoffs, and session status for DeepSeek Harness (DSH).

Slate keeps a per-project ledger (progress recap, project memory, todos) in managed storage by default without altering files in your workspace; repository `docs/` mode is optional. New chats quietly start with that progress, and a status bar icon next to the composer opens the project ledger overlay.

Repository: <https://github.com/light-cheng/DSH-Slate> · npm: [`@lightcheng/dsh-slate`](https://www.npmjs.com/package/@lightcheng/dsh-slate)

## Quiet first-turn handoff & two doc tools

- **Quiet first-turn handoff:** When a new session starts in a project, Slate appends one bounded brief (`<= 800` chars, starting with `[Slate auto-handoff, not from the user]`) so the model immediately knows recent specs, decisions, context, and progress without changing earlier prompt prefixes.
- **4-second handoff light toast:** Right when a new session receives its handoff brief, a 4-second light toast appears above the status bar icon showing the project handoff status; click it to jump straight to that project in the overlay.
- **>24h inactivity auto-backfill:** If a project has had no updates for over 24 hours, Slate automatically fills recent commit progress into the handoff and surfaces an unsynced backfill card so you can inspect or sync it back to managed docs in one click.
- **Two lightweight doc tools:** Slate registers only `slate_propose` (propose updates to `Spec`, `Context`, or `Decision`, plus reject invalid re-supersedes—in `Default` mode, spec updates require a verified user quote from the conversation) and `slate_record` (record `Progress` and guard against unexpected pass-count regressions or failing claims).

![4-second handoff light toast above the status bar dock in English light mode](plugin/assets/screenshots/05-handoff-toast-en-light.png)

![4-second handoff light toast above the status bar dock in English dark mode](plugin/assets/screenshots/05-handoff-toast-en-dark.png)

## Status bar overlay: project ledger

Click the status bar icon to open one compact overlay above the composer. The top bar holds the project switcher (`project name ▾`), 🔍 search, **Copy summary**, and ×. There are no side panels or full-height drawers.

### Progress recap, project memory and todos

![Project ledger overlay in English light mode: synced-from-another-chat line, progress recap, New chat with progress, project memory, and the Note as you chat switch](plugin/assets/screenshots/01-overlay-ledger-en-light.png)

![Project ledger overlay in English dark mode: synced-from-another-chat line, progress recap, New chat with progress, project memory, and the Note as you chat switch](plugin/assets/screenshots/01-overlay-ledger-en-dark.png)

- **Progress recap** for the current chat. With DSH-Strata, **Fold summary** opens the folded summaries in place.
- **Note as you chat** (footer switch, on by default): new agreements, changed decisions, new todos and confirmed completions are updated while you chat. A changed decision replaces the old item; with DSH-Mem0 the old global memory entry is marked outdated. The icon flashes `+1`, every automatic change can be undone, and small talk is never noted.
- **Synced from a parallel chat:** when another chat in the same project notes something new, the next turn here quietly carries it once. A grey line under your message says so, and the overlay shows which chat it came from with a jump to it.

### Search across chats

![Search in English light mode: query box, search scope, and results from fold summaries, todos and project memory, newest first](plugin/assets/screenshots/02-overlay-search-en-light.png)

![Search in English dark mode: query box, search scope, and results from fold summaries, todos and project memory, newest first](plugin/assets/screenshots/02-overlay-search-en-dark.png)

🔍 searches project memory (including replaced items), todos and, with DSH-Strata, the fold summaries of every chat in the project. A result opens in place and links back to the chat it came from. With Slate alone, the scope line explains that fold summaries are not included.

### New chat with progress

![New chat that carried progress in English light mode: what was carried, back to the original chat](plugin/assets/screenshots/03-overlay-relay-en-light.png)

![New chat that carried progress in English dark mode: what was carried, back to the original chat](plugin/assets/screenshots/03-overlay-relay-en-dark.png)

When a chat's context gets full (with DSH-Strata the status icon glows softly), **New chat with progress** starts a clean chat whose first turn quietly carries the fold summary (or Slate's two-line progress recap with Slate alone), project memory and open todos. The original chat stays as it is, and **What was carried** shows exactly what went along.

### Fold summaries

![Fold summary page in English light mode: topic, compressed stage summary, source excerpt, and a jump to the source chat](plugin/assets/screenshots/04-overlay-fold-en-light.png)

![Fold summary page in English dark mode: topic, compressed stage summary, source excerpt, and a jump to the source chat](plugin/assets/screenshots/04-overlay-fold-en-dark.png)

DSH-Strata fold summaries open page by page inside the overlay, with the source excerpt on demand and a jump to the source chat. The entry is hidden when the project has none.

## Status bar icon

![Status bar icon states next to the composer in English light mode: ready, running, new error, waiting for you, done in ice blue, and unavailable](plugin/assets/screenshots/06-dock-states-en-light.png)

![Status bar icon states next to the composer in English dark mode: ready, running, new error, waiting for you, done in ice blue, and unavailable](plugin/assets/screenshots/07-dock-states-en-dark.png)

Next to the composer, Slate shows one compact status (`1 error`, `1 to approve`, `1 to answer`, `1 failing`, `1 stopped`, `1 pending`, `2 running`, or `Ready`). Pending doc edits, file conflicts, or unsynced handoffs also light the status bar glyph red; clicking opens the project ledger overlay, and a 4-second handoff light toast pops up when a new session receives its brief.

- **Glyph & colours:** Three tracks and a node matching DSH-Mem0 and DSH-Strata—foreground colour when ready, running, or waiting; red on errors or failing checks that need you; ice blue for 8 seconds after a session completes. No yellow.
- **Motion:** A subtle light sweeps while sessions run, lifts hollow when waiting on your action, and honors `prefers-reduced-motion`.

## Settings

![Settings page in English light mode: the Note as you chat card with its switch and the Decision model in use, address, model ID and API key](plugin/assets/screenshots/11-settings-ledger-en-light.png)

![Settings page in English dark mode: the Note as you chat card with its switch and the Decision model in use, address, model ID and API key](plugin/assets/screenshots/12-settings-ledger-en-dark.png)

![Settings page in English light mode: Status bar and Works with cards, Restore defaults button, and floating save bar](plugin/assets/screenshots/15-settings-savebar-en-light.png)

![Settings page in English dark mode: Status bar and Works with cards, Restore defaults button, and floating save bar](plugin/assets/screenshots/16-settings-savebar-en-dark.png)

In DSH, **Plugins → Slate**:

| Card | Setting | Values | Default |
|---|---|---|---|
| Note as you chat | Note as you chat (switch) | on / off (off: no model calls) | on |
| | Decision model | The model Note as you chat uses to judge agreements and todos: an OpenAI-compatible address, model ID and API key, with **Check again** and **Test connection**; left empty, DSH's decision model or the default model is used | empty |
| Status bar | Show in status bar | on / off | on |
| | Show details in the status bar | on / off | off |
| Works with | Status lines for DSH-Strata and DSH-Mem0 | Read-only status (**Linked**, Installed, or Not installed) | — |

Changes apply immediately after clicking **Save settings** without restarting DSH. Slate checks all sessions every 60 seconds (approvals, errors and turn ends show up right away), and a finished session stays marked as done for 24 hours; neither is a setting.

## Works with DSH-Strata and DSH-Mem0

Both are optional; Slate on its own is fully usable.

| Installed | What changes in Slate |
|---|---|
| [DSH-Strata](https://github.com/light-cheng/dsh-strata) | Shares per-session context compaction lines (`strataBudget` v2 `lines()`), links conversation archive refs (`strata://archive/...`) via `strataArchive` v1 and `strata/fold-landed` (0 model calls on automatic folds) with an in-overlay read-only viewer, and coordinates hand-off timing around compaction. |
| [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0) | Shares project identity and read-only context (`mem0Context` / `mem0Recall` v1), syncs cross-project recurring rules to global Mem0 preferences on your explicit confirmation (`mem0Sync` v1), and emits `slate/decision-superseded` events when a project `Decision` changes so stale memories are superseded. |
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
dsh plugin --profile web add ./lightcheng-dsh-slate-0.3.3.tgz
```

A `link:` install cannot load the settings page's schema (the optional `@deepseek-ai/schemastery` peer is not resolved from a linked folder), so settings fall back to the defaults. Use the tarball or the npm package.

If `dsh` is not on your `PATH`: macOS `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`, Windows `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`. Installs on DSH `>=0.2.1-rc.5 <0.4.0-0`. Restart DSH after installing. Behind a reverse proxy under a sub-path such as `/dsh/`, start `dsh web` with `--trusted-host <proxy-host:port>`.

## How it works

State and project documents live under `$DSH_HOME/storages/dsh-slate/v3/` (`docs/<projectId>/` for managed `Spec` / `Context` / `Decision` / `Progress` alongside `rules.json`, `edits.json`, `handoffs.json`, and `injections.json`; plus session and reminder logs). By default Slate never writes into your workspace directory; projects that opt into repository `docs/` mode keep `docs/.slate.json` and Slate-managed blocks inside `docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` and `docs/adr/` while leaving your handwritten Markdown sections intact. The status bar icon and overlay communicate with DSH through signed-in `/api` routes.

## Development

```sh
cd plugin
npm run build            # src/ → lib/client.js
npm run verify           # build, i18n key parity, static gates, unit tests
npm run test:ui-stress   # headless Chromium on a real DSH web: 360/420/600/1440 px × zh/en × light/dark
node scripts/dock-ui-test.mjs   # status bar, overlay, and settings page on a temporary DSH
npm pack --dry-run
```

The browser scripts need Playwright: install it in `plugin/` or set `PLAYWRIGHT_ENTRY` to a `playwright/index.mjs`. Live test scripts create temporary `DSH_HOME`, `HOME`, and profiles under `.test-runtime/`, bind `127.0.0.1` on random ports, and remove temporary data afterwards. See [TESTING.md](TESTING.md) for verification details, [SPEC.md](SPEC.md) for requirements, and [RELEASE.md](RELEASE.md) / [MARKETPLACE.md](MARKETPLACE.md) for publishing.

## Release notes

Release notes are bilingual with English first: [RELEASE.md](RELEASE.md).

Creating a GitHub release publishes the package to npm automatically: tag it `vX.Y.Z`, matching the `version` in `plugin/package.json`. A release marked **pre-release** is published to the `next` dist-tag. See "Publishing" in [RELEASE.md](RELEASE.md).

## License

[MIT](LICENSE)
