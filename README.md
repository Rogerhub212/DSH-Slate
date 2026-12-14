# DSH-Slate

**English** | [简体中文](README.zh-CN.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="plugin/assets/icon-dark.png" />
    <img src="plugin/assets/icon-light.png" width="96" height="96" alt="DSH-Slate icon" />
  </picture>
</p>

A project board plugin for DeepSeek Harness (DSH).

Slate follows every session on this machine, groups them by project, and shows which ones need you, which are running and which just finished. When a working session goes wrong in a way Slate can see (code changed after the tests passed, nothing tested before finishing, the same check failing again and again, two sessions editing one file), it adds one short reminder to that session.

It lives in the right sidebar's **Projects** tab, as one gray line next to the composer, and on its settings page.

Repository: <https://github.com/light-cheng/DSH-Slate> · npm: [`@lightcheng/dsh-slate`](https://www.npmjs.com/package/@lightcheng/dsh-slate)

## Tokens: nothing unless something is wrong

- **No problem, 0 tokens.** With **Rule learning** left off (default), Slate makes no model calls of its own. It registers no tools, adds nothing to the system prompt and puts nothing in the conversation. With nothing to report, what DSH sends to the model is exactly the same with or without Slate.
- **Optional rule learning (off by default).** If you enable **Rule learning** in **Plugins → Slate**, Slate runs out-of-session analysis on past reminders and your feedback using DSH's default model (strictly redacted and bounded by per-run and monthly token caps), still without touching in-session requests or prompt caches.
- **A problem, one short reminder.** Slate appends one note to the end of that session, at most about 120 tokens. Its first line is always `[Slate auto-reminder, not from the user]`. It states what Slate saw (which command, when, which file, which session) and makes one suggestion. Earlier messages are left as they were, so the prompt cache still holds.
- **Bounded.** At most one Slate reminder per step, and Slate waits a step if DSH-Strata has just added a note of its own. The same problem is reminded once; if it goes unanswered, Slate tries again a limited number of times, then stops and hands it to you: the session shows under **Needs you** on the board with `↑`, and the status bar and reminder log call it "for you".
- **Slate never acts on its own.** It does not edit files, run tools, approve anything, roll back or tick the checklist. Buttons you click (Fix in this session, Handle in this session, Fix in new session, New session from the checklist, Resume, Start a new session to take over) run in the session they target and use that session's tokens.

## Reminder levels

Pick a level on the bar at the top of the settings page. The level names are the ones on the bar.

| Level | Reminders | How they arrive |
|---|---|---|
| **Off** | None. Problems only show on the board. | — |
| **Light** | No tests run; Tests not passing; not retested after changes; retrying over and over; same file, several sessions; tests failing again | Before the model ends a turn with code untested, a check still failing, or code changed after testing, the turn is held open once for a reminder; others are queued for the session's next step or turn. Never wakes a stopped session. At most 2 reminders per problem. |
| **Standard** (default) | Everything in Light, plus time to tick the checklist and time to write a hand-off | The checklist reminder is also given before the turn ends; running sessions are reminded right away. Never wakes a stopped session. At most 2 per problem. |
| **Active** | Everything in Standard | Also wakes a session that has already stopped when a problem turns up afterwards: the first wake at once, then at least 30 minutes, 30 more each time after that, up to 6 hours between wakes, and at most 5 wakes per session (all adjustable; counted again after you write to the session; at most 6 wakes an hour overall). Retrying over and over is flagged after 2 failures instead of 3; at most 3 per problem. Waking runs more turns and uses noticeably more tokens. |
| **Custom** | Turn each kind on or off, and set "Retrying over and over: failures before it counts" (2 / 3 / 4) and "Reminders per problem, at most" (1 / 2 / 3) | Follows the level it started from. Matching a level exactly returns to that level. |

The eight kinds:

| Reminder | When |
|---|---|
| Tests not passing | A test, build, lint or type check failed and has not passed when the turn is about to end |
| Not retested after changes | Code changed after a check passed, and the old result is still being relied on |
| No tests run | Code changed and the turn is ending without a check |
| Retrying over and over | The same check keeps failing with new arguments, or across turns (an identical command repeated is left to DSH's own repeat warning) |
| Same file, several sessions | Another session in the project changed the same file in the last 30 minutes |
| Tests failing again | A check that passed in another session in the last 24 hours fails here |
| Time to write a hand-off | Context has reached the hand-off line, 5 percentage points before DSH-Strata's auto-fold line for that session; ask for a hand-off note |
| Time to tick the checklist | Checks passed at the end of a turn and the checklist file was not touched; ask to tick it |

**Time to write a hand-off needs DSH-Strata's per-session fold lines** (the `lines()` reading of `strataBudget` version 2). Without it, this reminder is hidden in Custom and never sent; the Standard description says it needs Strata. The other seven kinds work without Strata.

### Project mode (`General task` vs. `Code project`)

DSH is used for general tasks as well as software repositories. Each project has a mode (`Auto`, `General task`, or `Code project`), shown and switchable right on the project card:

- **Auto (default):** workspaces containing a software build manifest (`package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `CMakeLists.txt`, `Makefile`, etc.) run in **Code project** mode; workspaces without one (such as reports, hardware testing, or data analysis) run in **General task** mode.
- **General task mode:** automatically turns off the four code-check reminders (*Tests not passing*, *No tests run*, *Not retested after changes*, *Tests failing again*) while keeping the four general collaboration reminders (*Same file, several sessions*, *Retrying over and over*, *Time to write a hand-off*, *Time to tick the checklist*).
- **Fewer false alarms in code mode too:** non-code deliverables (`.pdf`, `.png`, `.pptx`, `.docx`, `.xlsx`, `.csv`, archives, media, binaries) are classified as non-code by default, built-in language checkers (`py_compile`, `pytest`, `tsc`, `cargo`, `go`, etc.) only cover their own language scope, and Slate holds a turn open at most once before it ends.
- A manual mode choice on the project card always overrides auto-detection and any learned rule.

A reminder is written in the language of the session's last user message. Only sessions open in this DSH window can be reminded. **When another session has a problem** (one that is not running at that moment) you choose what happens: **Board only**, **Send to that session** (default; queued for its next turn) or **Start a new session** (Slate offers a button under Needs you and only opens the new session when you click it).

### Turning reminders off

Any one of these works. The board keeps showing session status and checks either way.

1. Pick **Off** on the reminder level bar.
2. Turn off the **Remind the model** switch on that card. This acts like Off but keeps your chosen level and custom settings for when you turn it back on.
3. Start DSH with the environment variable `DSH_SLATE_REMINDERS=off`. The variable also accepts `restrained` (Light), `standard` and `active`, and overrides the settings page; the page then shows "Overridden by the DSH_SLATE_REMINDERS environment variable" and the bar is read-only.

## The Projects tab

![Projects tab, This project board in English light mode: project card with the progress checklist, Needs you chips, Running, Slate reminders and Recently done](plugin/assets/screenshots/01-board-en-light.png)

![Projects tab, This project board in English dark mode: project card with the progress checklist, Needs you chips, Running, Slate reminders and Recently done](plugin/assets/screenshots/02-board-en-dark.png)

**This project**, from top to bottom:

1. **Come-back summary** (after you have been away, below).
2. **Project card:** project name, branch, session count, project mode toggle (**General task** / **Code project** / **Auto**), project rules & suggestions drawer when present, and the progress checklist (below). A line of project background will follow once DSH-Mem0 offers its project-background interface (not in Mem0 0.5.0 yet).
3. **Needs you (N):** one chip per session that needs you (error, a failing check that Slate handed to you, approval, question, interrupted run, or a reminder marked `↑` that is now for you). Click a chip to open that session's full row and act on it right there (Inbox, below).
4. **Running (N):** running sessions, each with its latest Slate reminder underneath, for example `Slate · Same file, several sessions → Sent to "Fix login"`.
5. **Slate reminders (N):** the reminder log, one row per problem, with `{e} for you · {u} waiting on the model` beside the title.
6. **Recently done N:** one line of titles; click to show the rows.

**All** groups every project's sessions into **Needs attention**, **Running** and **Recently done**, each row prefixed with its project name.

Each session row has two lines: the title (with branch, context use and time), then what matters now: a command waiting for approval, an error, a failing check (`exit 1 · npm test`), `Last run did not finish`, the latest check (`55/55 PASS · npm test`), the current to-do, or the last progress line. A third line shows the latest Slate reminder when there is one. Click a row for its details: **Checks** with full output (copyable, at most 64 KiB, secrets masked), changed files, to-dos, phases and the session's last 5 reminders, plus **Open session**, **Send to this session…** (idle or done) and **Resume** (interrupted). Rows for errors and failing checks that need you also offer **Got it**, **Fix in this session** and **Fix in new session**. Their **Open session** action is in the ⋯ menu. The list holds still while the pointer is over it.

Sessions from every workspace are included, as well as other DSH processes and `dsh headless` runs. Worktrees of one repository count as one project, named the same way as the DSH-Mem0 project chip. Sessions in your home folder or the DSH default workspace go under **No project**. Machine-maintained sessions, subagents, blank drafts and archived sessions are left out. Idle sessions are not shown.

### Progress checklist

The project card reads the project's checklist: lines written as `- [ ]` (open) or `- [x]` (done). Nothing else counts. Slate looks in the project root and `docs/`, in this order: a file you chose → `MAINTENANCE.md` → `PROGRESS.md` → `SPEC.md`, and you can narrow it to one section. Slate only reads the file; it never writes it.

The card shows a window of 5 items: the 2 most recently done before the **Next** item, then the next 3 open ones, with `First 10 items done` / `15 more to do` around them and **Show all** to expand. Beside the file name is the count, such as `12/30`, with a thin bar. That bar counts checkboxes only; Slate shows no overall project percentage anywhere. Hover an open item for **New session**: it opens a box with an editable first message ("Finish item {n} in {file}: …") and **Dispatch** starts a new session on it. When an item is wrong, **Edit in this session** (to its left, shown while the panel is on a session of this project) puts `About this item in PROGRESS.md: "…" — ` into the current session's message box without sending it, for you to finish.

When there is no usable checklist, the card shows one faint line instead, once per project per kind:

![The three checklist hints in English light mode: no checklist found, no checkboxes in the file, no checkboxes in the chosen section](plugin/assets/screenshots/03-checklist-hints-en-light.png)

| Hint | Buttons |
|---|---|
| No checklist found (looked for MAINTENANCE.md, PROGRESS.md and SPEC.md in the project root and docs/) | **Ask the model to create PROGRESS.md** · **Choose file** · **Don't show again** |
| {file} has no checkboxes (only `- [ ]` / `- [x]` count) | **Ask the model to make a checklist** · **Choose file** · **Don't show again** |
| {file} › "{section}" has no checkboxes | **Choose again** · **Don't show again** |

"Ask the model…" sends a fixed request to the session the sidebar is in (it keeps the file's existing text and only adds a checklist section at the top). If that session is busy, the "When another session has a problem" setting decides whether it is queued, left for you, or given to a new session. **Restore all checklist hints** on the settings page brings dismissed hints back.

### Slate reminders log

![Slate reminders log in English light mode: reminders with different responses, such as rerun and passed, stopped and model didn't respond, and one handed to you](plugin/assets/screenshots/04-reminder-log-en-light.png)

One row per problem: reminders about the same thing in the same session share a row. Line 1 is the kind and what it is about (a file name; hover for the full path). Line 2 is a status tag and one sentence: `↑ For you` (reminded up to the limit and the model still hasn't acted, e.g. "Reminded 2×, model didn't run a check → ask it to run a test or build"), `◷ Waiting on model` (the model was reminded and is expected to rerun a command, and so on), or a grey `✓ Handled` / `✓ Marked as seen` / `↩ You replied in the session` / `○ Model didn't respond` (the model let a reminder pass, say the checklist went unticked, and the turn closed it). Open rows add a small line on how they clear by themselves; the last line is the session and the time of each reminder. Rows are ordered for you → waiting on the model → "Handled N".

Open rows have **Got it** on the right: the row moves under "Handled" as "Marked as seen · time", and if that problem was the only reason the session sat under **Needs you**, it leaves there and the status bar's "for you" count drops. The same problem is not reminded again, also after DSH restarts; a new problem (say, code changed and left untested in a later turn) is reminded from 1 as usual. Replying in that session works like **Got it**, except that the count starts over once the problem is really fixed (for example the tests pass again). Every reminder row also offers **This is wrong**: pick a reason (and optional note) to close the problem, log feedback, and optionally apply an instant 0-token quick rule (such as switching the project to General task, ignoring an extension/folder, or excluding a command). Rules are stored under `$DSH_HOME/storages/dsh-slate/v3/rules/` (plus optional read-only `<project>/.dsh/slate-rules.json`), never use regular expressions, and can be undone or restored at any time. **Details** lists every reminder with what Slate saw and what happened. Click a row to open the session. The log keeps the last 7 days (at most 200 entries per project). With reminders off, it shows a single line saying so.

![Project mode switcher, project rules and suggestions drawer, and the This is wrong feedback box with instant quick rules in English light mode](plugin/assets/screenshots/10-rules-wrong-en-light.png)

### Inbox

Open a chip under **Needs you** to see the available actions. Click a failing, error or ↑ reminder row to open its session. **Got it** moves the item under **Handled**. While Slate is still handling a failing check, the session appears under **Recently done** with a ✕.

| Session | Shown | Buttons |
|---|---|---|
| Needs approval | `Waiting for approval: <tool>` and the command | **Allow once** · **Reject** · **Open session** |
| Needs answer | The questions and their options | **Submit** · **Skip** · **Open session** (free-text answers or more than 3 questions: **Open session to answer**) |
| Error / failing | The error or the failing command | **Got it** · **Fix in this session** · **Fix in new session** |
| Last run did not finish | — | **Resume** · **Open session** |
| For you (other reminders marked `↑`) | The latest reminder, what to do and how it clears by itself | **Got it** · **Handle in this session** · **Start a new session to take over** (when that option is chosen) |

Approving and answering in place is enabled only on **DSH 0.2.2-rc.5** and **0.3.0-rc.1**, the versions it was verified on; a newer DSH version is added in a later release once it passes the same checks. For approvals and questions on any other DSH version or in another DSH process or `dsh headless`, the chip offers **Open session** instead. You always click; Slate never approves or answers by itself. If nothing changes within 3 seconds, the row says "That did not take effect. Open the session to handle it."

**Resume** sends the interrupted session a fixed request: check how far it got, finish the rest and run the relevant checks.

### Come-back summary

![Come-back summary in English light mode: how long you were away, then done, failing, waiting for you, checklist change and reminder count](plugin/assets/screenshots/05-away-summary-en-light.png)

When every DSH window has been in the background for 30 minutes or more, the board greets you with one banner: `You were away 2 hours`, then `3 done (2 verified) · ✕ 1 failing · 1 waiting for you · Checklist 9 → 12 · 4 reminders (1 model didn't respond)`. It counts only what happened while you were away, and stays fixed after you are back; if nothing happened, there is no banner (sessions waiting for you do not raise it on their own). Only non-zero parts appear, and only failing and error counts are red. While it shows, the reminder log splits into **Since you left** and **Earlier**. It closes by itself once you send a message, approve or answer in any session, or with **Got it** (`✕`). You can turn it off with **Show a summary when you come back**.

## Status bar

![Status bar next to the composer in English light mode: the Slate glyph when ready, running, with an error, waiting for you, with a reminder for you, just after a session finished, and unavailable](plugin/assets/screenshots/06-dock-states-en-light.png)

![Status bar next to the composer in English dark mode: the Slate glyph when ready, running, with an error, waiting for you, with a reminder for you, just after a session finished, and unavailable](plugin/assets/screenshots/07-dock-states-en-dark.png)

Next to the composer, Slate shows one short status about your other sessions: `1 error`, `1 to approve`, `1 to answer`, `1 failing`, `1 stopped`, `1 for you`, `2 running` or `Ready`. Something new shows as a full sentence for 8 seconds (`Slate · Fix login is failing`, `Slate · Fix login needs a look from you`) and then moves into the hover card. The hover card lists recent notices, the sessions that need you, a running / recently done count, **Open panel** and **Settings**.

The glyph is three tracks and a node, in the same colour family as DSH-Mem0 and DSH-Strata:

- **Colours:** the foreground colour when ready, running or waiting for you; red while another session has an error or a failing check that needs your attention; ice blue for 8 seconds after a session finishes. No yellow.
- **Motion:** while sessions run, a light sweeps along the middle track. A new error makes the node knock left twice. A new approval, question, interruption or reminder for you makes the node lift and stay hollow until it is handled. A finished session stretches the middle track out to the node. When a problem clears, the tracks ripple once. Motion stops when your system asks for reduced motion; the colours and the hollow node stay.

## Settings

![Settings page, Remind the model card in English light mode: the Off / Light / Standard / Active reminder level bar, Standard by default](plugin/assets/screenshots/08-settings-strength-en-light.png)

![Settings page, Remind the model card in English dark mode: the Off / Light / Standard / Active reminder level bar, Standard by default](plugin/assets/screenshots/09-settings-strength-en-dark.png)

![Settings page, Rule learning card in English light mode: 3-state decision model selector (auto-detected decision model vs DSH default), frequency picker, and expanded What Slate learned section with plain-language headlines and collapsible technical details](plugin/assets/screenshots/11-settings-learn-en-light.png)

![Settings page, Rule learning card in English dark mode: 3-state decision model selector (auto-detected decision model vs DSH default), frequency picker, and expanded What Slate learned section with plain-language headlines and collapsible technical details](plugin/assets/screenshots/12-settings-learn-en-dark.png)

![Decision-model setup dialog in English light mode: workspace selector, grouped model selector with current default, and setup prompt preview](plugin/assets/screenshots/13-settings-learn-assist-en-light.png)

![Decision-model setup dialog in English dark mode: workspace selector, grouped model selector with current default, and setup prompt preview](plugin/assets/screenshots/14-settings-learn-assist-en-dark.png)

![Settings page in English light mode: Status bar and Works with cards, Restore defaults button, and the floating save bar that appears on unsaved changes with Discard and Save settings](plugin/assets/screenshots/15-settings-savebar-en-light.png)

![Settings page in English dark mode: Status bar and Works with cards, Restore defaults button, and the floating save bar that appears on unsaved changes with Discard and Save settings](plugin/assets/screenshots/16-settings-savebar-en-dark.png)

In DSH, **Plugins → Slate**:

| Card | Setting | Values | Default |
|---|---|---|---|
| Remind the model | Remind the model (switch) | on / off | on |
| | Reminder level | Off / Light / Standard / Active, plus Custom | Standard |
| | When another session has a problem | Board only / Send to that session / Start a new session | Send to that session |
| Rule learning | Enable rule learning (switch) | on / off (0 model calls when off) | off |
| | Frequency | Daily / Every 3 days / Weekly / Manual only | Daily |
| | Run now & Pause learned rules | Manual trigger, pause switch, and expandable **What Slate learned** (active rules with **Undo** / **Restore**, **Suggested rules** with **Apply** / **Dismiss**, watching count, and copyable developer bug summaries) | — |
| Board | Show a summary when you come back | on / off | on |
| | Checklist | files you chose per project, with **Clear**; **Restore all checklist hints** | — |
| Refresh | Refresh | 10 s / 30 s / 60 s / 5 min / Manual | 60 s |
| | Keep done for | 2 hours / 24 hours / 3 days | 24 hours |
| Status bar | Show in status bar | on / off | on |
| | Show details in the status bar | on / off | off |
| Works with | One status line each for DSH-Strata and DSH-Mem0 | status only, no switches: **Linked**, Installed or Not installed, plus one sentence. Linked says what it adds (with Strata version 2 or later, also hand-off reminders); Installed says why it is not linked: the plugin is older than this Slate can read or a newer one says it no longer works with it, Mem0 is off or not on per-project local storage, or it could not be read this time. Linked automatically when detected | — |

Under the level bar, one line says what the chosen level does. Changes apply after **Save settings**, without a restart. **Restore defaults** asks once more before it resets.

## Works with DSH-Strata and DSH-Mem0

Both are optional; Slate on its own is fully usable.

| Installed | What changes in Slate |
|---|---|
| [DSH-Strata](https://github.com/light-cheng/dsh-strata) | Another session's row shows its context use. With Strata's per-session fold lines (`strataBudget` version 2 `lines()`), it appears in amber from that session's hand-off line (Strata's auto-fold line minus 5 percentage points) and turns red at Strata's forced fold line; without them, amber from 65% and red from 75%. Context folds show as phases in its details. Reminder length is counted with Strata's token counter. Slate holds its reminder for a step when Strata has just added its own note. **Time to write a hand-off** needs Strata's per-session fold lines (`strataBudget` version 2); without them that reminder is hidden. |
| [DSH-Mem0](https://github.com/light-cheng/DSH-Mem0) | Project names follow the same rules as the Mem0 project chip. When a compatible DSH-Mem0 provides `mem0Recall` v1, optional **Rule learning** can read redacted non-Slate project memories as extra context (strictly excluding `slate` / `slate-learning` origins with 0 self-feedback loop; memory-only clues stay suggestions). Project background on the project card and **Save to memory** on finished sessions remain gated on Mem0's project-background interface. |
| Neither | Those parts do not appear; there are no empty placeholders. |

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

If `dsh` is not on your `PATH`: macOS `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`, Windows `"%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"`. Installs on DSH `>=0.2.1-rc.5 <0.4.0-0`; built and tested on `0.2.2-rc.5`. Restart DSH after installing. Behind a reverse proxy under a sub-path such as `/dsh/`, start `dsh web` with `--trusted-host <proxy-host:port>`.

**Tab not showing?** Check that you installed into the profile you run (`desktop` for the app, `web` for `dsh web`), that the profile's `package.json` lists `@lightcheng/dsh-slate`, then restart DSH and open the right sidebar.

## Upgrading from 0.1.x

0.1.x asked the model to report progress. 0.2.0 no longer does: Slate watches sessions from DSH's side, and the progress checklist from your own project file takes the place of the goal on the board. The old files are never changed or deleted. 0.1.x records are kept in `~/.dsh/storages/dsh-slate/projects/` (JSON files); 0.2.0 no longer shows them.

## How it works

```text
This DSH process                               Other processes / earlier sessions
  session events (approvals, turns, checks)      session list · session cache · session logs
            │ live, < 1 s                                    │ checked every 60 s (visible windows only)
            └──────────────┬─────────────────────────────────┘
                           ▼
          Sessions → states → projects (same rules as Mem0) → checklist (read-only)
                           │                                  │
                           ▼                                  ▼
          Board, status bar, settings page          Reminder checks → one short note
          (one stream per window, no paths)         appended to the session, or shown on the board
```

State lives under `$DSH_HOME/storages/dsh-slate/v3/` (per-project checklist and mode choices, declarative rules under `v3/rules/`, optional rule-learning feedback/state under `v3/learn/`, the reminder log and queue, a project-name index, and a session cache). Slate never writes into your project folder. The board and status bar talk to DSH through its signed-in `/api` routes.

## Development

```sh
cd plugin
npm run build            # src/ → lib/client.js
npm run verify           # build, i18n key parity, static gates, unit tests
npm run test:ui-stress   # headless Chromium on a real DSH web: 360/420/600 px × zh/en × light/dark
node scripts/dock-ui-test.mjs   # status bar and settings page on a temporary DSH
node scripts/e2e-020.mjs        # live acceptance on a temporary DSH_HOME (uses a model)
node scripts/trio-020.mjs       # joint tests with DSH-Strata and DSH-Mem0 (uses a model)
npm pack --dry-run
```

The browser scripts need Playwright: install it in `plugin/` or set `PLAYWRIGHT_ENTRY` to a `playwright/index.mjs`. The live scripts create a temporary `DSH_HOME`, `HOME` and profiles under `.test-runtime/`, bind `127.0.0.1` on a random port, and delete everything afterwards; they never touch your own DSH profiles. See [TESTING.md](TESTING.md) for the latest results, [SPEC.md](SPEC.md) for the requirements, and [RELEASE.md](RELEASE.md) / [MARKETPLACE.md](MARKETPLACE.md) for publishing.

## Release notes

Release notes are bilingual with English first: [RELEASE.md](RELEASE.md).

Creating a GitHub release publishes the package to npm automatically: tag it `vX.Y.Z`, matching the `version` in `plugin/package.json`. A release marked **pre-release** is published to the `next` dist-tag. See "Publishing" in [RELEASE.md](RELEASE.md).

## License

[MIT](LICENSE)
