# Release notes

A short version. The complete notes are in the repository root [RELEASE.md](https://github.com/light-cheng/DSH-Slate/blob/main/RELEASE.md). English is the default; the Chinese version follows below ([简体中文](#zh)).

## English

### Publishing

Creating a GitHub release in `light-cheng/DSH-Slate` publishes `plugin/` (`@lightcheng/dsh-slate`) to npm automatically via `.github/workflows/release.yml` (npm OIDC trusted publishing, no npm token). Tag the release `vX.Y.Z`, matching `version` in `package.json`.

### v0.3.3 — 2026-12-19

Copies the decisions Slate notes to DSH-Mem0 and lets Mem0 retire the exact old entry when you change your mind; steadier Windows tests (PR #68). No manual steps when upgrading from 0.3.2.

#### What changes for you

- **Decisions copied to Mem0.** With DSH-Mem0 linked (0.6.5 or later, project partitions on), each decision Slate records while you chat, or writes into project documents, is also saved to Mem0, so Mem0 keeps it with this project's memories; otherwise Mem0 does not store it and Slate simply skips it. A failed copy never affects Slate's own ledger.
- **Changed decisions retired by id.** Replacing, undoing or deleting a copied decision tells Mem0 its id, so Mem0 marks that exact old entry as outdated.
- **Steadier Windows tests.** Temporary-folder cleanup retries briefly and the busy file-lock test waits longer; product behavior is unchanged.
- **Checked by** `npm run verify` (516 pass / 0 fail, 12 skipped across 59 suites, 470 i18n keys) and `TRIO_REQUIRED=1 npm run verify` (526 pass / 0 fail, 2 skipped).

#### Included PRs

#68 copy decisions to Mem0 via `recordDecision`, `kind` / `ruleId` on `slate/decision-superseded`, Windows test stability

### v0.3.2 — 2026-12-18

Turns the overlay into a self-updating project ledger and removes older pieces to make room (PR #65, PR #66, PR #67). No manual steps when upgrading from 0.3.1.

#### What changes for you

- **Note as you chat.** Agreements, todos and "done" from your own messages go into the project ledger after the reply, each with its own undo; acks, code, slash commands and pasted paths are skipped. Switch at the bottom of the overlay.
- **Search from the overlay.** 🔍 searches project memory, todos and fold summaries in place, newest first; works with Slate alone.
- **New chat with progress.** Starts a clean, named chat whose first turn carries the fold summary (with DSH-Strata) or a two-line recap, plus project memory and open todos.
- **Parallel-chat sync.** New conclusions from another chat in the same project reach this chat's next turn once, with a light strip in the overlay.
- **Readable summaries.** Fold summaries read like a person wrote them; Copy summary, progress recap and `/recap` are plain text.
- **Removed.** Read-only MCP server, export modal, `brief.md` sync, conflict / relay / guess-based reminders and their reminder-model settings, the old rule learning, and the unused sidebar. Old stored settings are dropped on the next save.
- **Checked by** `npm run verify` (501 pass / 0 fail, 10 skipped across 57 suites, 470 i18n keys), `TRIO_REQUIRED=1 npm run verify` (509 pass / 0 fail, 2 skipped) and Chromium `ui-stress` (48 checks, 0 browser errors).

#### Included PRs

#65 unified project ledger, `/recap` capsule and Strata drawer · #66 live-test polish (Strata fold detail, handoff todos, Mem0 delete guard, IME protection) · #67 note as you chat, search, new chat with progress, parallel-chat sync

### v0.3.1 — 2026-12-17

Fixes four UI and display issues reported in Issue #62 (PR #63) alongside secret-redaction and snapshot-consistency hardening.

#### What changes for you

- **Readable project names in overlay, header & toast (PR #63, Fixes #62).** Resolves project display names and folder basenames across POSIX/Windows/UNC paths without exposing full OS paths, disambiguates duplicate names consistently across snapshots and overlay, and hardens credential redaction.
- **Settings page overflow guard (PR #63, Fixes #62).** Keeps `.slate-page` controls, step rails, segments, and save bar bounded and wrapped when the Timeline sidebar is open or container width is narrow.
- **Full-viewport modals via `document.body` portal (PR #63, Fixes #62).** Portals overlay and settings modals to `document.body` (`z-index: 1200`) with guarded outside clicks, Escape close, and full `Tab`/`Shift+Tab` focus trap.
- **Docs tab "Documents & Autonomy" alignment (PR #63, Fixes #62).** Aligns description, mapped paths, autonomy controls, and buttons cleanly on the left edge across light/dark and EN/ZH.
- **Checked by** `npm run verify` (672 pass / 0 fail, 10 skipped across 59 suites, 855 i18n keys) and Chromium `ui-stress` (20/20).

#### Included PRs

#63 fix Issue #62 project display names, settings overflow, body-portaled modals & Docs tab alignment

### v0.3.0 — 2026-12-16

Pivots Slate to per-project documents (`Spec`, `Context`, `Decision`, `Progress`) with quiet first-turn handoffs, replaces the right-sidebar panel with the 4-tab status overlay (`Overview` / `Docs` / `Rules` / `Links`), adds optional repo `docs/` mode (`docs/.slate.json` + 5-step `slate_init` wizard), sets process reminders off by default, integrates DSH-Strata and DSH-Mem0 coordination, and includes DSH `0.3.x` compatibility and desktop live-test fixes since 0.2.9.

#### What changes for you

- **Managed project docs & quiet handoffs (PR #52, #54, #55).** Adds `slate_propose`, `slate_record`, `slateContext` v1, verified user quotes in `Default` mode, <=800-char first-turn handoffs, >24h backfill, and a 4-second status-bar toast.
- **4-tab status overlay & read-only doc modal (PR #56, #59).** Replaces the old sidebar and hover card with **Overview** / **Docs** (`old → new` supersede diffs, safe undo) / **Rules** (logs, manual + delete) / **Links**.
- **Optional repo `docs/` mode & 5-step wizard (PR #57).** Writes marked Slate sections inside `docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` and `docs/adr/` while preserving handwritten prose and guarding external edits.
- **Rule learning, persistent mute & Trio linkage (PR #58, #59, #60).** Optional decision-model correction learning (0 calls when off/auto-fold), cross-session mute/restore, `strataArchive` v1 read-only archive viewer, `mem0Sync` v1 user-confirmed rule promotion, `slate/decision-superseded`, plus re-supersede & claimed pass-count regression guards.
- **DSH 0.3.x compat, screenshots & docs (PR #49, #50, #51).** Widens `engines.dsh` (`>=0.2.1-rc.5 <0.4.0-0`), adapts DSH `0.3.0-rc.1` `pendingInteractions`, fixes Windows lock transitions, and refreshes 0.3.0 screenshots and bilingual docs.
- **Checked by** `npm run verify` (667 pass / 0 fail, 10 skipped across 59 suites, 855 i18n keys) and `TRIO_REQUIRED=1` real sibling Trio tests (15 pass / 0 fail).

#### Included PRs

#49 Windows run-lock transition · #50 DSH 0.3.x `engines.dsh` · #51 DSH `0.3.0-rc.1` `pendingInteractions` · #52 0.3.x direction · #54 M1-A managed store & `slateContext` v1 · #55 M1-B write tools & handoff · #56 M1-C 4-tab overlay · #57 M2 repo `docs/` & `slate_init` · #58 M3 rule learning, persistent mute & Trio linkage · #59 Round-1 live-test fixes · #60 Round-2 live-test fixes

### v0.2.9 — 2026-12-12

Adds the floating settings save bar (with bilingual light/dark screenshots), hardens data safety and runtime robustness, removes dead observer code, and upgrades sibling-plugin forward compatibility (`family.js` + `compat`). Nothing to migrate when upgrading from 0.2.8; plain `http://` custom decision URLs now apply only to loopback hosts.

#### What changes for you

- **Floating settings save bar & screenshots (PR #42, #47).** Sticky bottom save bar (**Unsaved changes · Discard · Save settings**) aligned with DSH-Strata and DSH-Mem0, plus bilingual light/dark screenshots.
- **Data safety & redaction hardening (PR #43).** Never overwrites unreadable rules/project files, checkpoints trimmed rule history for exact revert and 30-day revocations, widens secret redaction, and restricts plain `http://` decision URLs to loopback.
- **Runtime robustness & Node 22/24 CI (PR #44).** Exponential-backoff retry for failed reminder writes, single-flight click guards, dynamic prompt code fences, learning lock heartbeat/atomic eviction, and Node 22 + 24 CI matrix.
- **Cleanup & forward-compatible family contracts (PR #45, #46).** Removes unused legacy passive-observer code, aligns README DSH range wording, and keeps linking with newer compatible Strata/Mem0 versions via `family.js` `compat` + `trio-contract` CI.
- **Checked by** `npm run verify` (626 pass / 0 fail across 53 suites, 621 bilingual i18n keys aligned) and cross-repo `trio-contract` CI.

#### Included PRs

#42 floating settings save bar · #43 data-safety hardening & wider redaction · #44 reminder persist retries, single-flight guards, lock heartbeat & Node 22/24 CI · #45 dead observer cleanup · #46 forward-compatible family contracts · #47 floating save bar screenshots

### v0.2.8 — 2026-12-10

Upgrades the **Let DSH help set up a decision model** settings flow with a confirmation dialog (workspace/model picker, prompt preview, **Copy prompt** fallback, and focus-triggered auto re-detection) and refreshes bilingual light/dark settings screenshots across README and plugin docs. Nothing to migrate when upgrading from 0.2.7; rule learning remains off by default.

#### What changes for you

- **Upgraded "Let DSH help set up a decision model" dialog (PR #40).** Opens a confirmation dialog to choose the target workspace, select the session model grouped by provider (defaults to DSH's current default model, applies it during session creation, and restores the original default afterward), and preview the setup prompt; provides a **Copy prompt** fallback when session creation is unavailable or fails, and runs debounced automatic re-detection when the settings page regains focus.
- **Refreshed bilingual light/dark settings screenshots (PR #40).** Updates English and Chinese light/dark settings screenshots in README and plugin docs (new decision-model recommendation card + v2 plain-language **What Slate learned** UI) and adds assist-dialog screenshots in both languages and themes.
- **Checked by** `npm run verify` (601/601 pass across 47 suites, 614 bilingual i18n keys aligned).

#### Included PRs

#40 upgrade decision-model assist dialog and refresh bilingual light/dark settings screenshots

### v0.2.7 — 2026-12-10

Hardens opt-in **Rule learning** (120s timeout, budget-aware partial completion, v2 plain-language UI, rule dedup/filtering), expands built-in file/toolchain/probe/manifest coverage, and adds an optional decision-model classifier engine with a 3-state settings card. Nothing to migrate when upgrading from 0.2.6; rule learning remains off by default.

#### What changes for you

- **Rule learning reliability & v2 plain-language UI (PR #36).** Raises timeout from `45s` to `120s`, tunes batch sizing, finishes gracefully as partial completion when remaining output budget is `< 4000` (no red error or failure backoff), redesigns **What Slate learned** with jargon-free headlines, collapsed **Technical details ▸**, and clear confirmation actions, and adds same-scope subsumption dedup plus built-in common-sense filtering.
- **Expanded built-in rules & modern toolchains (PR #37).** Broadens built-in classification (AI agent/IDE/scratch dirs, non-`.md` agent rules, build/cache/vendor dirs, generated/log/temp/design extensions, extensionless docs and ignore configs, without hardcoding lockfiles), adds 2025–2026 toolchains (`ty`, `pyrefly`, `tsgo`, `tsgolint`, `oxfmt`, `dprint`, `knip`, `gotestsum`, `uvx`/`mise`/`pixi` wrappers), package-manager/container read-only query subcommands, and project manifests including `*.xcodeproj`/`*.xcworkspace`.
- **Optional decision-model classifier engine & 3-state settings card (PR #38).** Auto-detects host decision models with `auto` / `default` / `custom` modes, supports OpenAI-compatible and System One style endpoints with protocol caching, runs deterministic pre-clustering + 3 closed-set classifiers + calibrated 3-tier routing, safely falls back to DSH's default model (preferring disabled reasoning), and adds a 3-state settings card (recommended dual cards, guided setup, collapsible manual config with **Test connection** and **Re-detect**).
- **Checked by** `npm run verify` (598/598 pass across 47 suites, 597 bilingual i18n keys aligned).

#### Included PRs

#36 raise timeout to 120s, add budget gate, dedup/filter rules, and v2 plain-language UI · #37 expand built-in file classification, 2025–2026 toolchains, read-only probes, and manifests · #38 optional decision-model classifier engine and 3-state settings card

### v0.2.6 — 2026-12-10

Improves opt-in **Rule learning** on reasoning / deep-thinking models, adds bilingual error messages, scopes **What Slate learned** strictly to learned rules, and stabilizes Windows CI cold-start tests. Nothing to migrate when upgrading from 0.2.5; rule learning remains off by default.

#### What changes for you

- **Rule learning adapts to reasoning models.** Prefers the lowest/disabled reasoning effort tier advertised by the model, raises the default per-run output cap from `4000` to `16000`, and includes prompt cache read/write tokens (`cacheReadTokens` / `cacheWriteTokens`) in learning input token accounting.
- **Structured bilingual error messages.** Rule learning propagates structured error codes and shows clear English and Chinese messages in **Plugins → Slate** instead of raw English errors in the Chinese UI.
- **Consistent "What Slate learned" scope.** The collapsible section and count in settings now strictly show learned rules (`source.kind === 'learned'`); manual and repository rules remain in the project sidebar **Rules** panel.
- **Windows CI stability.** Relaxed the Windows CI cold-start test budget (PR #33) to reduce intermittent CI flakiness.
- **Checked by** `npm run verify` (578/578 pass across 46 suites, 508 bilingual i18n keys aligned).

#### Included PRs

#33 relax Windows CI cold-start budget in AC-22 · #34 adapt reasoning effort, raise output cap, localize errors, and scope learned rules

### v0.2.5 — 2026-12-08

General-task project mode, a declarative rules layer with one-click **This is wrong** quick rules, optional out-of-session **Rule learning** (off by default, 0 tokens when off), and optional DSH-Mem0 `mem0Recall` v1 linkage. Upgrading from 0.2.4 requires no manual migration: non-code workspaces auto-detect as **General task**, and rule learning stays off until you enable it.

#### What changes for you

- **General-task vs. code project mode.** Workspaces without a software build manifest default to **General task** mode, turning off code-check reminders (*Tests not passing*, *No tests run*, *Not retested after changes*, *Tests failing again*) while keeping general collaboration reminders. Switch any project between **Auto**, **General task**, and **Code project** on its project card.
- **Fewer false alarms.** Non-code outputs (`.pdf`, `.png`, `.pptx`, `.docx`, `.xlsx`, `.csv`, archives, media, binaries) are treated as non-code by default; built-in language checkers (`py_compile`, `pytest`, `tsc`, `cargo`, `go`, etc.) only cover their own language scope; ad-hoc guessed scripts skip *Not retested after changes*; at most one pre-end hold per turn; and pre-check artifacts or deletions are no longer stamped as post-check edits.
- **Declarative rules & "This is wrong" quick rules.** Click **This is wrong** on a reminder in the log to close it, record feedback, and optionally apply an instant 0-token quick rule. Supports 6 safe, non-regex rule types stored under `$DSH_HOME/storages/dsh-slate/v3/rules/` (plus optional read-only `<project>/.dsh/slate-rules.json`), automatic fallback on file errors, and **Undo** / **Restore**.
- **Opt-in rule learning (off by default).** Enable the new **Rule learning** card in **Plugins → Slate** to run out-of-session analysis on past reminders and feedback using DSH's default model (strict redaction, per-run/monthly token caps, never altering in-session requests). Safe project rules can auto-apply; higher-impact rules appear as **Suggested rules** for one-click **Apply** / **Dismiss**, with a **Pause learned rules for now** switch.
- **Optional DSH-Mem0 `mem0Recall` v1 linkage.** Works standalone; when a compatible DSH-Mem0 is installed, rule learning can read redacted non-Slate project memories as extra context with 0 self-feedback loop.
- **Checked by** `npm run verify` (574/574 pass across 46 suites), Playwright UI tests (`test:ui-stress` 72/72, `dock-ui-test` 32/32), and isolated live E2E with a real model and DSH-Mem0 `mem0Recall` v1 (5/5 pass).

#### Included PRs

#32 release 0.2.5: general-task mode, declarative rules & opt-in rule learning

### v0.2.4 — 2026-12-06

A fix for tests that passed but stayed marked as failing (PR #30). Nothing to do when upgrading from 0.2.3; marketplace installs get it within a day, or right away by reinstalling.

#### What changes for you

- **A passing test now counts as passed.** When the model runs a test as `npm test; echo "EXIT: $?"` (or `[exit: $?]`, `exit=$?`, `[exit code: ${PIPESTATUS[0]}]`), Slate finds that printed exit code even when npm's notices, the separator DSH adds before error output, or DSH's note on a cut output come after it, or when the line looks like DSH's own `[exit code: 0]`. Before, Slate missed it and kept the session at “Test failed again” after the test had passed.
- **A failing test that was cut short still counts as failed**, and a run without the printed line is still not counted as a pass.
- **Checked by** `npm run verify` (522 of 522 pass) and a real run in DSH driven by Codex in a separate test profile.

#### Included PRs

#30 read an echoed exit code even when npm notices follow it · #31 release 0.2.4

### v0.2.3 — 2026-12-06

Slate keeps the host's temp-file paths out of everything it shows you or sends to the model. You can now open a check's command output from the Slate reminder log, and for earlier turns too, also after DSH restarts.

#### Upgrading from 0.2.2

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Saved check summaries are rebuilt once** from the session logs after the upgrade.

#### What changes for you

- **Host temp-file paths no longer show up in Slate.** The note DSH adds to a cut tool result keeps its byte count and shows `[host temp file]` instead of the path, in check summaries, “View output”, both fix requests and the board. Other temp-directory paths, including `file://` links into a temp directory, show as `[temp path]`.
- **The prompt says when a path is hidden.** A command sent to the model that carries `[temp path]` comes with a note that the path was hidden.
- **The session cache no longer stores working directories** or other absolute paths; they are looked up again after a restart.
- **View output works for earlier turns, also after DSH restarts.** Slate finds the command in the session log (redacted, first 64 KiB).
- **View output in the Slate reminder log.** Each **Reminder N** line of an expanded reminder has **View output**. Reminders from before the upgrade, and reminders not about a command, have no button. In a very long session, click again if the first try says unavailable.
- **Right after a restart, View output waits.** It keeps showing “Reading output…” until Slate has found the session again, for up to 30 seconds.
- **Each window has its own lookup limit.** When the limit is hit, the panel keeps “Reading output…” and tries again by itself.

#### Included PRs

#27 hide host temp paths, View output from the reminder log and after restarts · #28 release 0.2.3

### v0.2.2 — 2026-12-05

Slate gives the model a chance to fix a failed check before asking you to step in. When a session needs you, you can dismiss the issue or send a follow-up to that session from the board. This release also improves how Slate identifies the command that ran and reads its result.

#### Upgrading from 0.2.1

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Reminders that named a setup step or a wrapper no longer apply.** Reminders 0.2.1 keyed by `cd`, `pushd`, `set`, `$env:…`, `Set-Location`, `npx vitest`, `sudo`, `time` and the like show as "No longer applies" under "Handled", and a session flagged only because of one loses the `↑`.

#### What changes for you

**When a check fails**

- **Slate reminds the model before the turn ends.** This applies from Light, whose description now says “tested but not passing”. If the model ends without rerunning and has reminders left, the session appears under **Recently done** with a ✕. If the last reminder leaves the check unresolved, or Slate could not send one before the turn ended, the session goes to **Needs attention**.
- **Retrying over and over can be sent once more before the turn ends.** It counts toward the same problem’s limit.

**Actions under Needs you**

- **Got it clears a failing check, error or ↑ reminder that needs your attention.** The item appears in grey under **Handled**.
- **Fix in this session sends a request that starts “I want you to fix this now.”** For other ↑ reminders, use **Handle in this session**. Hover to preview the message before sending it.

**The command that runs**

- **The real command is the runner.** In `cd X && npm test`, `set FOO=1 && npm test` or `Set-Location …; npm test` it is `npm test`; different commands after the same `cd` are no longer one runner.
- **Wrappers are not the runner.** `sudo npm test`, `time cargo test`, `timeout 300 pytest`, `npx vitest` and `pnpm exec jest` count as `npm test`, `cargo test`, `pytest`, `vitest` and `jest`.
- **Windows paths ending in a backslash are read correctly.** 0.2.1 could miss a test failure behind `cd "C:\project\"`.
- **Slate reads exit codes printed by the shell.** If the final output line matches the trailing `echo`, Slate can use the exit code printed by `; echo "[exit: $?]"`. After a pipeline, a trailing `echo` of Bash’s `${PIPESTATUS[N]}` or Zsh’s `$pipestatus[N]` records the result for the command at that index.

**Commands that are not tests**

- **A failing ad-hoc check script no longer marks the session failing.** A script guessed to be a check from its name (`python check_backup.py`, `./check.sh`) still counts when it passes; real tests count as before, pass or fail.
- **Failed PowerShell and cmd probes are ignored.** `Test-Path`, `Get-ChildItem`, `Remove-Item`, `robocopy` and similar, like `ls`, `mv` and `rm`.
- **Writing files and setting variables are not checks.** `cat > … <<'EOF'`, `tee`, `Set-Content` and `SIM=$(…)` record nothing when they fail; a script written and run in one command is treated like an ad-hoc check script.

**Checks list**

- **The checks list shows checks only.** No ✕ rows for failed probes, temp scripts or other commands that are not checks.
- **The evidence line shows the check command.** Slate strips leading directory changes such as `cd`, `pushd` and `Set-Location` before shortening the command. For example, `cd /long/path && npm test` shows `npm test`.
- **No tests run names the files changed after the last check.** If a check ran earlier in the turn, the board and the reminder list only the files edited after it, for example “Changed `cart.js` after the last check”. Files that were already checked are no longer listed.

#### Other changes

- Tests only: new test file `test/failing-intent.test.mjs`.
- Expanded end-to-end and UI tests for failing checks and inbox actions. AC-22 now takes the median of seven five-run CPU averages for reconciliation, with a 3× time budget on Windows CI.

#### Included PRs

#23 no false "failing" from compound commands and ad-hoc check scripts · #25 failing reminded in-turn first, inbox actions, exit codes from echo and PIPESTATUS · #26 release 0.2.2

### v0.2.1 — 2026-12-04

A patch release: a **Got it** button, a clearer reminder log, plainer names, and waiting reminders that come back after DSH restarts.

#### Upgrading from 0.2.0

1. **Reminders that 0.2.0 left waiting are handed to you.** Problems you closed stay closed.
2. **Some names on screen change.** The status bar says `{n} for you` (was `{n} unanswered`); a reminder the model let pass reads `○ Model didn't respond`. Four kinds are renamed: Not retested after changes; No tests run; Retrying over and over; Same file, several sessions.

#### What changes for you

- **Got it closes a problem for good.** Open problems in the reminder log and `↑` rows under *Needs you* have a **Got it** button. The row moves under "Handled" as "Marked as seen", a queued reminder of it is withdrawn, and the session's `↑` and the status bar's count go too if that was the only reason. The click takes effect at once, even while the board holds still under the pointer.
- **The reminder log has three layers.** Kind and file name; a status tag with one sentence (`↑ For you`, `◷ Waiting on model`, grey `✓ Handled` / `✓ Marked as seen` / `↩ You replied in the session`); how it clears by itself, then session and times.
- **Replying counts.** Writing in a session answers the problems you could see there; a reminder still queued stays open.
- **Handed over in the same turn.** If the model ignores the last reminder and ends its turn, the problem is handed to you in that turn.
- **Reminders survive a restart.** Reminders still waiting for an answer come back after DSH restarts and are reminded again or handed to you.

#### Other changes

- Tests only: the `e2e-remind-hot` test closes its model proxy and exits on its own.

#### Included PRs

#21 Got it, three-layer reminder log, renamed kinds, restored reminders · #22 release 0.2.1

### v0.2.0 — 2026-12-04

A rewrite: Slate watches sessions from the host side. Nothing is added to any request unless a session runs into a problem, and then only one short reminder. **Read "Upgrading from 0.1.2" first.**

#### Upgrading from 0.1.2

1. **The progress tools and the old board are removed.** The `project_progress_report` / `project_progress_get` tools, the system-prompt section, the task / check / issue board, Quick Init and the editable project goal are gone.
2. **Old records are kept but no longer shown.** Old files stay unchanged. 0.1.x records are kept in `~/.dsh/storages/dsh-slate/projects/` (JSON files).

#### What changes for you

- **Zero tokens when nothing is wrong.** Seven reminder kinds judged from observed facts only, each one message of about 120 tokens at most appended to the end of the session; one per cause, at most 2 (3 on Active), then handed to you under *Needs you*. Levels Off / Light / Standard (default) / Active plus Custom; `DSH_SLATE_REMINDERS=off` turns them off. Time to write a hand-off needs DSH-Strata's `strataBudget` v2 `lines()` and is hidden without it.
- **This project is a board.** Come-back summary, project card with the read-only progress checklist, *Needs you* tags with in-place approval and answers on DSH 0.2.2-rc.5, Running, Slate reminders log, Recently done; *All* lists every project.
- **DSH-Strata and DSH-Mem0 are optional.** With Strata, other sessions show their context use; project names match the Mem0 chip.
- **Status bar and settings page.** Colors (foreground, red, ice blue; never yellow) and motion "D"; *Remind the model*, *Board*, *Refresh*, *Status bar*, *Works with* (status only); hot-applied.
- **Updates.** Host events within a second for this process; every session on the machine reconciled every 60 s by default while a window is visible.

#### Other changes

- For other plugins and tools: authenticated RPC and SSE under `api/dsh-slate/*`.

#### Included PRs

#1–#7 the 0.2.0 rebuild series · #8 new-direction spec · #9 project board and progress checklist · #10 Dock motion, family colours, settings cards · #11 cross-process lock race · #12 reminder engine · #13 inbox and come-back summary · #15 integration acceptance · #16 README screenshots per language · #17 legacy-records card removed · #18 #19 hands-on fixes and cross-plugin alignment · #20 release docs

### v0.1.2 — `ops_bash` Evidence Verification & Windows Command Matching

- **Verify `dsh-ops` shell executions (`ops_bash`)**: extended `evidence.js` to match `ops_bash` (`ops_pwsh`, `ops_shell`, `powershell`, `cmd`) and `script_path` invocations rather than dropping `dsh-ops` tool calls as unexecuted.
- **Strict `dsh-ops` failure/background markers & Windows matching**: detect `[cancelled]`, `[signal: ...]`, `[error: ...]`, `[CODE; effects: ...; retry: ...]`, `[POLICY_DENIED: ...]`, and promoted background jobs (`[still running after ...ms; moved to background job ...]`), plus normalized quote/slash command matching for Windows paths (`icacls`).

### v0.1.1 — Missing-Session Guard, Task Deletion & Windows Fixes

- **Missing / archived session navigation guard**: checks live `useSessions` and `archivedSessionIds` before opening sessions, falls back to another surviving live session on multi-session tasks, prevents bouncing back to the DSH Home screen when a session is gone, and marks unavailable entries inline (`会话已删除` / `会话已归档`).
- **Inline two-step task deletion**: added `deleteTask` RPC and `删除任务` → `确认删除` / `取消` UI to remove obsolete or orphaned tasks and their bound checks while preserving workspace issues.
- **Windows workspace & queue fixes**: fixed `\` path parsing in header display names, Windows drive-letter casing matching in Quick Init / client workspace snapshots, auto-clearing transient `Failed to fetch` polling notices, and `store.mutate` rejection cleanup without `unhandledRejection`.

### v0.1.0 — Initial Release Candidate

- **Workspace-isolated project store**: per-workspace persistent state under `${DSH_HOME}/storages/dsh-slate/projects/` protected by in-process queues, `O_EXCL` cross-process locks, and atomic writes.
- **Authoritative identity & shell evidence verification (`project_progress_report`)**: binds real `sessionId` and `cwd` from `exec.agent`, verifies `passed` checks against actual `exitCode === 0` shell runs, clears stale `todo` placeholders and superseded `failed` checks across sessions, reuses the unverified session task on same-session TDD renames, and drops priority alerts for user-verified tasks while preserving honest historical records.
- **Automatic reporting & compact guidance (`systemPrompt.section`)**: keeps project reporting guidance active in coding/testing sessions without spamming read-only turns.
- **Zero-token bootstrap hints & Quick Init**: displays Git state and an expandable full-width vertical list of real sidebar sessions (excluding archived, blank, deleted, and subagent sessions) with 0 model tokens, plus bounded one-click **Quick Init** via `typertGateway`.
- **Manual overrides & native monochrome DSH sidebar**: protects manual edits with **Restore session sync**, supports click-through cross-session navigation, preserves dragged rightbar widths, ships paired light/dark mineral slate icons, and provides localized en/zh plugin-manager pages.

<a name="zh"></a>
## 简体中文

### 如何发布

在 `light-cheng/DSH-Slate` 发布 GitHub Release 会通过 `.github/workflows/release.yml` 自动把 `plugin/`（`@lightcheng/dsh-slate`）发布到 npm（npm OIDC Trusted Publishing，不用 npm token）。Release tag 写成 `vX.Y.Z`，和 `package.json` 的 `version` 一致。

### v0.3.3 — 2026-12-19

把 Slate 记下的决策同步到 DSH-Mem0，改主意时 Mem0 按 id 把旧条标成过期；Windows 测试更稳（PR #68）。从 0.3.2 升级无需手动操作。

#### 你能看到的变化

- **决策同步到 Mem0。** 联动 DSH-Mem0（0.6.5 及以上，且开了项目分区）时，Slate 边聊边记下的、或写进项目文档的每条决策都会同步一份到 Mem0，Mem0 会把它记进这个项目的记忆；不满足时 Mem0 不写入，Slate 直接跳过。同步失败不影响 Slate 自己记账。
- **改主意按 id 更新。** 替换、撤回或删除一条已同步的决策时，Slate 把它的 id 告诉 Mem0，Mem0 精确找到旧条并标成过期。
- **Windows 测试更稳。** 清理临时目录时短暂重试，多写入抢文件锁的测试等得更久；产品行为不变。
- **验证：** `npm run verify`（516 通过 / 0 失败，12 跳过，59 组测试，470 个 i18n 键）、`TRIO_REQUIRED=1 npm run verify`（526 通过 / 0 失败，2 跳过）。

#### 包含的 PR

#68 经 `recordDecision` 同步决策到 Mem0、`slate/decision-superseded` 增加 `kind` / `ruleId`、Windows 测试加固

### v0.3.2 — 2026-12-18

把浮窗改成会自己更新的项目账本，并删掉几块旧功能腾出位置（PR #65、PR #66、PR #67）。从 0.3.1 升级无需手动操作。

#### 你能看到的变化

- **边聊边记。** 你说出的约定、待办和「做完了」在回复结束后记进项目账本，每条可单独撤回；应答、代码、斜杠命令和粘贴的路径不记。开关在浮窗底部。
- **浮窗内搜索。** 🔍 直接搜索项目记忆、待办和折叠摘要，最新的在前；只装 Slate 也能用。
- **带着进度开新对话。** 新建并命名一个干净对话，第一轮带上折叠摘要（装了 DSH-Strata 时）或两行进度回顾，以及项目记忆和未完成待办。
- **并行对话汇流。** 同项目另一个对话的新结论，在本对话下一轮带上一次，浮窗显示浅色提示。
- **摘要更好读。** 折叠摘要像人写的；复制摘要、进度回顾和 `/recap` 都是纯文本。
- **删除的功能。** 只读 MCP 服务、导出弹窗、`brief.md` 同步、冲突 / 接力 / 猜测式提醒及「提醒模型」设置、旧的规则学习、没用到的侧栏。旧设置在下次保存时清掉。
- **验证：** `npm run verify`（501 通过 / 0 失败，10 跳过，57 组测试，470 个 i18n 键）、`TRIO_REQUIRED=1 npm run verify`（509 通过 / 0 失败，2 跳过）、Chromium `ui-stress`（48 项，浏览器 0 报错）。

#### 包含的 PR

#65 统一项目账本、`/recap` 胶囊与 Strata 抽屉 · #66 实测打磨（Strata 折叠详情、交接待办、Mem0 防误删、输入法保护） · #67 边聊边记、搜索、带进度开新对话、并行对话汇流

### v0.3.1 — 2026-12-17

修复 Issue #62 反馈的 4 项界面与显示问题（PR #63），并完善凭据脱敏与快照一致性。

#### 你能看到的变化

- **真实项目名显示与同名区分（PR #63，Fixes #62）。** 兼容 POSIX/Windows/UNC 路径解析目录名且绝不暴露本机完整路径，统一快照、轻提示与浮窗的同名区分，并强化凭据脱敏。
- **窄容器与右侧时间线侧栏设置页自适应（PR #63，Fixes #62）。** 修复 `.slate-page` 内部控件在窄宽下溢出或分段按钮截断的问题。
- **全屏弹窗挂载至 `document.body`（PR #63，Fixes #62）。** 统一以 `z-index: 1200` 挂载全屏遮罩弹窗，完善外点判定、Escape 关闭与 `Tab`/`Shift+Tab` 焦点循环。
- **「文档与自主度」左对齐与间距对齐（PR #63，Fixes #62）。** 统一中英文与浅深色下的左边缘对齐和垂直间距。

#### 包含的 PR

#63 修复 Issue #62 项目名显示、设置页窄宽溢出、全屏弹窗 Portal 与文档页卡片对齐

### v0.3.0 — 2026-12-16

将 Slate 升级为围绕项目文档（`Spec`、`Context`、`Decision`、`Progress`）工作的 0.3.0 架构：用状态栏 4 Tab 浮窗替代旧右侧栏，开启新对话时安静带去精简交接，支持可选仓库 `docs/` 模式，过程提醒默认关闭，接入 DSH-Strata 与 DSH-Mem0 联动，并包含 0.2.9 之后的 DSH 0.3.x 兼容修复与两轮桌面实测修补。

#### 你能看到的变化

- **托管文档与安静开场交接（PR #52、#54、#55）。** 新增 `slate_propose`、`slate_record` 与 `slateContext` v1，默认模式改规范核对用户原话，开新对话带去 <=800 字交接与 4 秒轻提示（隔天自动补齐）。
- **4 Tab 浮窗与只读完整文档弹窗（PR #56、#59）。** 退场旧侧边栏与悬停卡片，提供总览 / 文档（红绿对比、`旧 → 新` 替换摘要、安全撤销）/ 规则 / 联动。
- **可选仓库 `docs/` 模式与 5 步建档向导（PR #57）。** 在 `docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` 和 `docs/adr/` 仅写入 Slate 区块、保留手写正文，并在外部手改时先提醒不覆盖。
- **规则学习、持久静音与三件套联动（PR #58、#59、#60）。** 可选决策模型纠偏抽取、跨会话静音与恢复、`strataArchive` v1 只读归档预览、`mem0Sync` v1 确认升级跨项目规则、`slate/decision-superseded` 通知，并拦截重复作废与声称测试回退。
- **DSH 0.3.x 兼容与截图文档刷新（PR #49、#50、#51）。** 放宽 `engines.dsh`（`>=0.2.1-rc.5 <0.4.0-0`）、适配 `0.3.0-rc.1` `pendingInteractions`、修复 Windows 文件锁并刷新 0.3.0 截图与双语文档。
- **验证：** `npm run verify` 667 项通过（59 套件、855 条双语词条），真实 `TRIO_REQUIRED=1` 三件套测试 15 项全过。

#### 包含的 PR

#49 Windows 运行锁 · #50 DSH 0.3.x 范围 · #51 `0.3.0-rc.1` `pendingInteractions` · #52 0.3.x 方向 · #54 M1-A 底座与 `slateContext` v1 · #55 M1-B 写入与交接 · #56 M1-C 4 Tab 浮窗 · #57 M2 仓库 `docs/` · #58 M3 学规则与三件套联动 · #59 一轮实测修复 · #60 二轮实测修复

### v0.2.9 — 2026-12-12

新增设置页悬浮保存栏（附中英 × 浅深色截图），加固数据安全与运行期健壮性，移除旧观察器死代码，并升级跨插件前向兼容契约（`family.js` + `compat`）。从 0.2.8 升级无需手动迁移；自定义决策模型地址仅本机回环允许明文 `http://`。

#### 你能看到的变化

- **设置页悬浮保存栏与截图（PR #42、#47）。** 修改设置时底部浮出居中保存条（与 DSH-Strata / DSH-Mem0 一致），并补充中英 × 浅深色截图。
- **数据安全与脱敏加固（PR #43）。** 不可读规则/项目文件拒覆盖、规则历史裁剪生成 `checkpoint` 保住精确回滚与 30 天撤销窗、脱敏规则扩大、非本机自定义决策地址禁用 `http://`。
- **运行期健壮性与 Node 22/24 CI（PR #44）。** 提醒写盘退避重试、防连点单飞锁、动态反引号围栏、学习锁心跳与原子驱逐，CI 覆盖 Node 22/24。
- **清理与跨插件前向兼容（PR #45、#46）。** 移除旧被动观察器死代码并统一文档版本说明；`family.js` 升级 `compat` 前向兼容判定与跨三仓 `trio-contract` CI。
- **验证：** `npm run verify` 626 项通过（53 套件、621 条双语词条对齐）及跨仓 `trio-contract` CI 全绿。

#### 包含的 PR

#42 设置页悬浮保存栏 · #43 数据安全与脱敏加固 · #44 提醒写盘重试、单飞锁、学习锁心跳与 Node 22/24 CI · #45 死代码清理 · #46 跨三件套前向兼容契约 · #47 悬浮保存栏截图

### v0.2.8 — 2026-12-10

全面升级设置页「让 DSH 帮我配决策模型」弹窗交互（选工作区、按 provider 分组选模型、预览提示词、复制提示词兜底与焦点自动防抖重检），并刷新双语 README 与插件文档中英 × 浅深色设置页截图。从 0.2.7 升级无需手动迁移，规则学习仍默认关闭。

#### 你能看到的变化

- **「让 DSH 帮我配决策模型」弹窗升级（PR #40）。** 弹出确认对话框，支持选择新建会话所在工作区、按 provider 分组选择本次会话所用模型（默认选中当前 DSH 默认模型并在建会话时真实应用、结束后恢复原默认模型）及预览配置提示词；建会话不可用或失败时提供「复制提示词」兜底；切回设置页重新获得焦点时自动防抖重检。
- **刷新双语浅深色设置页截图（PR #40）。** 更新 README 与插件文档的中英 × 浅深色设置页截图（新版决策模型推荐卡片 + v2 人话「Slate 学到了什么」），并新增帮配弹窗中英浅深色截图。
- **验证：** `npm run verify` 601 项（47 套件）全过，614 条双语词条对齐。

#### 包含的 PR

#40 升级决策模型帮配弹窗并刷新双语浅深色设置页截图

### v0.2.7 — 2026-12-10

加固可选 **规则学习** 的超时、多批预算收尾、v2 极简人话界面与去重过滤，系统补齐内置文件/目录分类、2025–2026 现代工具链、只读查询子命令与工程 Manifest，并新增可选决策模型分类引擎与 3 态设置卡 UI。从 0.2.6 升级无需手动迁移，规则学习仍默认关闭。

#### 你能看到的变化

- **规则学习加固与 v2 极简人话改版（PR #36）。** 超时由 `45s` 放宽至 `120s`，优化单批规模，残余输出预算 `< 4000` 时体面部分完成收尾（不报红字/不触发失败退避）；设置页「Slate 学到了什么」升级为零黑话直出标题 + 默认折叠「技术详情 ▸」+ 「需要你点一下确认」（「好的，记住 / 不用」）；新增同作用域 subsumption 去重与内置常识过滤。
- **内置文件分类、现代工具链、只读查询与工程 Manifest 补齐（PR #37）。** 覆盖主流 AI Agent / IDE / 临时演草目录、非 `.md` Agent 规则文件、标准构建 / 缓存 / Vendor 目录、生成物 / 日志 / 临时 / 设计稿后缀、无后缀文档与忽略配置（不硬编码 lockfile）；新增 `ty`、`pyrefly`、`tsgo`、`tsgolint`、`oxfmt`、`dprint`、`knip`、`gotestsum` 等及 `uvx` / `mise` / `pixi` 包装器、包管理与容器只读查询子命令，以及更多工程 Manifest 与 `*.xcodeproj` / `*.xcworkspace` 目录识别。
- **可选决策模型分类引擎与 3 态设置卡 UI（PR #38）。** 自动感知宿主决策模型，支持 `auto` / `default` / `custom` 3 种模式、OpenAI-compatible 与 System One 风格端点及协议缓存、前置确定性聚类 + 3 类封闭集分类器 + 校准概率三档路由，异常安全回退至 DSH 默认模型并优先关闭思考；设置页提供推荐双卡片、引导配置与含「测试连接」「重新检测」的折叠手动配置。
- **验证：** `npm run verify` 598 项（47 套件）全过，597 条双语词条对齐。

#### 包含的 PR

#36 规则学习 120s 超时、残余预算收尾、v2 极简人话界面与去重过滤 · #37 补齐内置文件分类、2025–2026 工具链、只读查询与工程 Manifest · #38 可选决策模型分类引擎与 3 态设置卡 UI

### v0.2.6 — 2026-12-10

优化可选 **规则学习** 对推理/深度思考模型的适配，补齐双语友好错误提示，统一设置页「Slate 学到了什么」的展示与计数口径，并放宽 Windows CI 冷启动测试预算。从 0.2.5 升级无需手动迁移，规则学习仍默认关闭。

#### 你能看到的变化

- **规则学习适配推理/深度思考模型。** 在模型声明档位内优先选择最低/关闭思考档位，默认单次输出上限由 `4000` 提升至 `16000`；输入 token 统计纳入 prompt cache 读写 token（`cacheReadTokens` / `cacheWriteTokens`）。
- **错误码结构化透传与双语友好提示。** 规则学习失败后透传结构化错误码，在 **插件 → Slate** 中显示中英文友好提示，不再在中文界面裸露底层英文错误。
- **「Slate 学到了什么」口径统一。** 设置页折叠区与计数仅展示学到的规则（`source.kind === 'learned'`）；手动与仓库规则继续保留在项目侧栏规则面板。
- **Windows CI 更稳定。** 放宽 Windows CI 冷启动测试预算（PR #33），减少 CI 偶发抖动。
- **验证：** `npm run verify` 578 项（46 套件）全过，508 条双语词条对齐。

#### 包含的 PR

#33 放宽 AC-22 在 Windows CI 下的冷启动预算 · #34 规则学习适配推理模型、提升输出上限、双语错误提示与学到规则口径收束

### v0.2.5 — 2026-12-08

新增通用任务项目模式、声明式规则层与「这条不对」一键快捷规则、默认关闭（关闭时 0 Token）的可选「规则学习」，以及可选 DSH-Mem0 `mem0Recall` v1 联动。从 0.2.4 升级无需手动迁移：非代码工作区自动识别为「通用任务」，规则学习保持默认关闭。

#### 你能看到的变化

- **通用任务 / 代码开发项目模式。** 不含软件工程清单的工作区默认识别为「通用任务」，自动关闭四类代码检查提醒（测试未通过、没跑测试、改后没重测、测试又失败），保留通用协作提醒；项目卡可随时在「自动」「通用任务」「代码开发」间切换。
- **减少误报。** `.pdf`、`.png`、`.pptx`、`.docx`、`.xlsx`、`.csv` 等非代码产出默认不再算代码改动；Python / TypeScript / Rust / Go 等内置检查器只覆盖对应语言范围；临时猜测脚本不再触发「改后没重测」；单轮最多拦截一次；验证前产物和纯删除不再被误标为验证后修改。
- **声明式规则与「这条不对」快捷规则。** 提醒记录新增 **这条不对**，可关闭问题、记录反馈并一键写入立即生效的确定性快捷规则（0 Token）。支持 6 类无正则安全规则，仅存于 `$DSH_HOME/storages/dsh-slate/v3/rules/`（另支持只读 `<项目>/.dsh/slate-rules.json`），文件异常自动回退上一可用版，支持 **撤销** / **恢复**。
- **可选规则学习（默认关闭）。** 在 **插件 → Slate** 的 **规则学习** 卡片开启后，于会话外调用 DSH 默认模型整理历史提醒与反馈（严格脱敏、单次与月度 token 上限、不改动会话内请求）。安全的项目局部规则可自动生效，高影响或单样本候选归入 **待采纳建议** 供一键 **采纳** / **忽略**，支持 **先不用学到的规则** 暂停。
- **可选 DSH-Mem0 `mem0Recall` v1 联动。** 无 Mem0 亦可独立运行；装有兼容 Mem0 时可只读召回脱敏项目记忆（严格过滤 Slate 来源，0 自我循环）。
- **验证：** `npm run verify` 574 项（46 套件）全过；Playwright UI 验收（`test:ui-stress` 72/72、`dock-ui-test` 32/32）全过；隔离实机 E2E（真实模型 + DSH-Mem0 `mem0Recall` v1）5/5 全过。

#### 包含的 PR

#32 发版 0.2.5：通用任务模式、声明式规则层与可选规则自学习

### v0.2.4 — 2026-12-06

修复「测试其实已经通过，会话却一直显示失败」的问题（PR #30）。从 0.2.3 升级不用做别的；插件市场安装一天内会收到更新，想立即更新可以重装。

#### 你能看到的变化

- **测试通过就算通过。** 模型把测试写成 `npm test; echo "EXIT: $?"`（或 `[exit: $?]`、`exit=$?`、`[exit code: ${PIPESTATUS[0]}]`）时，即使这一行后面跟着 npm 提示、DSH 在错误输出前加的分隔行或截短说明，或者这一行和 DSH 自己的 `[exit code: 0]` 长得一样，Slate 也能找到它。以前 Slate 找不到，测试过了会话还停在「测试又失败」。
- **被截短的失败输出仍算失败**；打印的这一行没出现时，仍不算通过。
- **验证：** `npm run verify` 522 项全过；在 DSH 里由 Codex 用单独的测试 profile 实机复验通过。

#### 包含的 PR

#30 读出后面跟着 npm 提示的回显退出码 · #31 release 0.2.4

### v0.2.3 — 2026-12-06

Slate 显示给你和发给模型的内容里，不再出现宿主的临时文件路径。现在可以在 Slate 提醒记录里查看某次验证的命令输出，早几轮的也能看，DSH 重启后也一样。

#### 从 0.2.2 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **已保存的验证摘要**升级后会从会话日志重建一次。

#### 有什么变化

- **Slate 不再显示宿主的临时文件路径。** DSH 截断工具结果时加的那行提示保留省略字节数，路径显示为 `[host temp file]`，验证记录摘要、「查看输出」、两种修复和看板都是如此。其他临时目录路径，包括指向临时目录的 `file://` 链接，显示为 `[temp path]`。
- **路径隐去时，提示词会说明。** 发给模型的命令带有 `[temp path]` 时，会附上一句说明路径已隐去。
- **会话缓存不再保存工作目录**和其他绝对路径，重启后重新查找。
- **早几轮的输出也能看，DSH 重启后也一样。** Slate 到会话日志里找那条命令（照样脱敏，最多前 64 KiB）。
- **Slate 提醒记录里也能查看输出。** 展开一条提醒，每一次提醒那行（「第 N 次」）有「查看输出」。升级前的旧提醒和不指向命令的提醒没有这个按钮。很长的会话第一次显示不可用时再点一次。
- **重启后点得太早，会等着。** Slate 重新找到这个会话前，面板保持「正在读取输出…」，最多 30 秒。
- **每个窗口单独限额。** 被限流时，面板保持「正在读取输出…」，自动重试。

#### 包含的 PR

#27 隐去宿主临时路径、在提醒记录里和重启后查看输出 · #28 release 0.2.3

### v0.2.2 — 2026-12-05

验证失败时，Slate 会在收尾前给模型一次修复机会。会话需要你介入时，可以在项目板上确认该问题，或把处理要求发回原会话。这一版也改进了 Slate 识别实际执行的命令和读取退出码的方式。

#### 从 0.2.1 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **点名准备步骤或包装命令的提醒不再适用。** 0.2.1 以 `cd`、`pushd`、`set`、`$env:…`、`Set-Location`、`npx vitest`、`sudo`、`time` 等为键的提醒，升级后在「已处理」里显示「已失效」；会话只因为它带 `↑` 的，一并去掉。

#### 有什么变化

**验证失败时**

- **收尾前提醒模型。** 克制档起生效，档位说明新增「测了没通过」。模型没重跑就收尾且提醒未达上限时，会话带 ✕ 留在「近期完成」。最后一次提醒后仍未修好，或 Slate 没能在收尾前提醒，会话进入「需介入」。
- **「反复重试」可在收尾前再提醒一次。** 这次计入同一个问题的提醒上限。

**「需要确认」里的操作**

- **「知道了」可以清除交给你的验证失败、报错或带 ↑ 的提醒。** 确认后在「已处理」里留下灰色记录。
- **「在原会话修复」发送的消息以「我现在要你把它修好。」开头。** 其他带 ↑ 的提醒可用「在原会话处理」。悬停可预览将发送的消息。

**真正执行的命令**

- **按真正执行的命令算。** `cd X && npm test`、`set FOO=1 && npm test`、`Set-Location …; npm test` 算 `npm test`；同一个 `cd` 后面的不同命令不再算一个。
- **包装命令不算 runner。** `sudo npm test`、`time cargo test`、`timeout 300 pytest`、`npx vitest`、`pnpm exec jest` 按 `npm test`、`cargo test`、`pytest`、`vitest`、`jest` 算。
- **以反斜杠结尾的 Windows 路径能正确识别。** 0.2.1 可能漏掉 `cd "C:\project\"` 后面的测试失败。
- **读取命令回显的退出码。** 输出末行与末尾的 `echo` 匹配时，Slate 可读取 `; echo "[exit: $?]"` 回显的退出码。管道后用 `echo` 回显 Bash 的 `${PIPESTATUS[N]}` 或 Zsh 的 `$pipestatus[N]` 时，Slate 会记录指定命令的结果。

**不算测试的命令**

- **临时检查脚本失败时不再标未通过。** 只凭文件名猜是检查的脚本（`python check_backup.py`、`./check.sh`）通过时照样算验证；真正的测试通过、失败都照旧算。
- **PowerShell 和 cmd 的探测失败一律忽略。** `Test-Path`、`Get-ChildItem`、`Remove-Item`、`robocopy` 等，跟 `ls`、`mv`、`rm` 一样。
- **写文件和设变量不算验证。** `cat > … <<'EOF'`、`tee`、`Set-Content`、`SIM=$(…)` 失败时不留记录；同一条命令里写好又执行的脚本按临时检查脚本算。

**验证记录**

- **验证记录只列验证。** 失败的探测、临时脚本等非验证命令不再显示 ✕。
- **证据行显示验证命令。** Slate 去掉开头的 `cd`、`pushd`、`Set-Location` 等目录切换，再缩短命令。例如，`cd /long/path && npm test` 显示为 `npm test`。
- **「没跑测试」只列本轮最后一次验证后又改的文件。** 本轮跑过验证时，项目板和提醒只列那次验证之后改的文件，例如「最后一次验证之后又改了 `cart.js`」；已经验证过的文件不再列出。

#### 其他变化

- 只涉及测试：新增测试文件 `test/failing-intent.test.mjs`。
- 补充验证失败和收件箱操作的端到端与界面测试。AC-22 的对账 CPU 耗时每组跑 5 次取均值，再取 7 组的中位数。Windows CI 的对账 CPU 预算为本地的 3 倍。

#### 包含的 PR

#23 复合命令和临时检查脚本不再误报「测试未通过」 · #25 测试未通过先在当轮提醒、收件箱操作、读取 echo 与 PIPESTATUS 回显的退出码 · #26 release 0.2.2

### v0.2.1 — 2026-12-04

小版本更新：新增 **知道了** 按钮，提醒记录更好读，名字更直白，还在等回应的提醒在 DSH 重启后会恢复。

#### 从 0.2.0 升级

1. **0.2.0 留下的待回应提醒会转给你。** 你关掉的问题仍然关着。
2. **界面上有几处名字变了。** 底部栏 `{n} 未回应` 改成 `{n} 要你看`；模型没理会的提醒写 `○ 模型未回应`。四种提醒改名：改后没重测、没跑测试、反复重试、多个会话改同一文件。

#### 有什么变化

- **点「知道了」，这个问题就不再提醒。** 提醒记录里还没处理完的问题和「需要确认」里带 `↑` 的行有 **知道了**。点了这一行归到「已处理」，写「你已确认」；还在排队的提醒撤下；会话只因为它带 `↑` 时一并去掉，底部栏计数跟着减。鼠标停在项目板上时也立刻生效。
- **提醒记录分三层。** 种类和文件名；状态标签加一句话（`↑ 要你看`、`◷ 在等模型`、灰色 `✓ 已处理` / `✓ 你已确认` / `↩ 你已在会话里回应`）；怎么会自动消失，最后是会话名和时间。
- **回复也算。** 你在会话里发消息，就算回应了你在那里看得到的问题；还在排队的提醒不算。
- **当轮转给你。** 最后一次提醒发出后模型仍然收尾，这一轮就转给你。
- **重启后接着管。** 还在等回应的提醒，DSH 重启后会恢复，照常再提醒或转给你。

#### 其他变化

- 只涉及测试：`e2e-remind-hot` 测试会关掉模型代理，自己退出。

#### 包含的 PR

#21 知道了、三层提醒记录、种类改名、重启后恢复提醒 · #22 发版 0.2.1

### v0.2.0 — 2026-12-04

整体重写：Slate 从宿主侧观察会话。只有会话出了问题时才往请求里加一条短提醒，其余时候什么都不加。**请先看「从 0.1.2 升级」。**

#### 从 0.1.2 升级

1. **汇报进度的工具和旧看板已移除。** `project_progress_report` / `project_progress_get` 工具、系统提示段、任务 / 检查 / 问题看板、快速初始化和可编辑的项目目标都没有了。
2. **旧记录保留，但不再显示。** 旧文件不变。0.1.x 的旧记录保存在 `~/.dsh/storages/dsh-slate/projects/`（JSON 文件）。

#### 有什么变化

- **没有问题时 0 Token。** 七种提醒只依据观察到的事实，每条是追加在会话末尾的一条消息，约 120 token 以内；同一原因最多 2 次（积极档 3 次），之后转给你，出现在「需要确认」里。强度分关闭 / 克制 / 标准（默认）/ 积极，另可自定义；`DSH_SLATE_REMINDERS=off` 可关闭。「该写交接了」需要 DSH-Strata 的 `strataBudget` v2 `lines()`，没有时隐藏。
- **当前项目改为监控台。** 回来摘要、带只读进度清单的项目卡、「需要确认」标签（DSH 0.2.2-rc.5 上可就地审批与回答）、运行中、Slate 提醒记录、近期完成；「全部」列出所有项目。
- **DSH-Strata 与 DSH-Mem0 均为可选。** 有 Strata 时显示其他会话的上下文用量；项目名与 Mem0 chip 一致。
- **底部栏与设置页。** 配色（前景色、红、冰蓝，从不用黄色）和动效 D；「提醒模型」「项目板」「刷新」「底部栏」「联动」（只显示状态）；保存后即时生效。
- **更新。** 本进程内的会话由宿主事件在 1 秒内更新；本机全部会话默认每 60 秒核对一次，只在有窗口可见时进行。

#### 其他变化

- 给其他插件和工具：`api/dsh-slate/*` 下的已鉴权 RPC 与 SSE。

#### 包含的 PR

#1–#7 0.2.0 重构系列 · #8 新方向规格 · #9 项目板与进度清单 · #10 Dock 动效、家族配色、设置页卡片 · #11 跨进程锁竞态 · #12 提醒引擎 · #13 收件箱与回来摘要 · #15 集成验收 · #16 README 截图分语言 · #17 去掉「旧版记录」卡片 · #18 #19 亲测小修与跨插件对齐 · #20 发版文档

### v0.1.2 及更早

见根目录 [RELEASE.md](https://github.com/light-cheng/DSH-Slate/blob/main/RELEASE.md)。
