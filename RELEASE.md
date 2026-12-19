# Release notes

English is the default; the Chinese version follows below ([简体中文](#zh)).

## English

### Publishing

Creating a GitHub release publishes `plugin/` (`@lightcheng/dsh-slate`) to npm automatically (`.github/workflows/release.yml`, npm trusted publishing via OIDC, no npm token or secret). Tag the release `vX.Y.Z`, matching `plugin/package.json`'s `version`; a mismatch fails the workflow before anything is published. A release marked **pre-release** is published to the `next` dist-tag; a stable release goes to `latest`.

### v0.3.3 — 2026-12-19

When Slate works alongside DSH-Mem0, the decisions it notes while you chat now also land in Mem0, and a changed mind there is handled precisely. Windows test runs are steadier (PR #68). Upgrading from 0.3.2 needs no manual steps.

#### What changes for you

- **Decisions are copied to Mem0 (PR #68).** When Slate is linked to DSH-Mem0, each decision it records while you chat (and each decision written into the project documents) is also saved to Mem0, so Mem0 keeps it with this project's memories. This needs DSH-Mem0 0.6.5 or later with project partitions turned on; otherwise Mem0 does not store it and Slate simply skips it. If copying to Mem0 fails, Slate's own ledger is unaffected and nothing is shown as an error.
- **Changing your mind updates Mem0 exactly (PR #68).** When you replace, undo or delete a decision that was copied to Mem0, Slate tells Mem0 which entry it was by its id, so Mem0 finds that exact old entry and marks it as outdated instead of guessing by text.
- **Steadier tests on Windows (PR #68).** Two tests that sometimes failed on Windows (temporary-folder cleanup and many writers waiting on one file lock) now retry briefly and wait longer. Product behavior is unchanged.

#### How it was checked

- `cd plugin && npm run build && npm run verify`: `516/528` tests passed (`12` optional host/sibling checks skipped, 0 failed) across 59 suites and 470 i18n keys.
- `TRIO_REQUIRED=1 npm run verify` with DSH-Strata and DSH-Mem0 (`main`, including Mem0 PR #121) checkouts: `526/528` passed (`2` skipped, 0 failed).
- GitHub Actions CI (`ubuntu-latest`, `macos-latest`, `windows-latest`, `trio-contract`) passed.

### v0.3.2 — 2026-12-18

Turns the overlay into a project ledger that keeps itself current while you chat: agreements, todos and "done" are noted from your own messages, everything is searchable in place, a new chat can start with the progress carried over, and parallel chats in one project pick up each other's new conclusions. To make room, several older pieces are removed: the read-only MCP server, the export modal and `brief.md` sync, guess-based reminders and their reminder-model settings, the old rule learning, and the unused sidebar (PR #65, PR #66, PR #67). Old stored settings for the removed features are ignored and dropped on the next save, so upgrading from 0.3.1 needs no manual steps.

#### What changes for you

- **Note as you chat (PR #67).** When you state an agreement, a todo or that something is done, Slate writes it into the project ledger after the reply ends, each entry with its own undo. Acks, code-only lines, slash commands and pasted paths are skipped; with a decision model each other line is judged once per turn, and without one a conservative keyword fallback catches phrases such as "tomorrow I need to", "by Friday" or "remind me to". A bare "done" ticks the only open todo. The switch is at the bottom of the overlay and on the settings page.
- **Search from the overlay (PR #67).** The 🔍 button searches project memory, todos and fold summaries in place, newest first. It works with Slate alone.
- **New chat with progress (PR #67).** Starts and names a clean chat with nothing prefilled; its first turn carries the fold summary (with DSH-Strata) or a two-line progress recap (Slate alone), plus project memory and open todos. The original chat is left untouched.
- **Parallel-chat sync (PR #67).** New conclusions from another chat in the same project reach this chat's next turn once, quietly, with a light strip and a jump link in the overlay.
- **Readable summaries (PR #67).** Fold summaries read like a person wrote them (a one-sentence topic and a 1–3 sentence summary). Copy summary, the progress recap and the `/recap` capsule are plain text without Markdown leftovers.
- **Simpler overlay and settings (PR #65, PR #66, PR #67).** The top bar keeps only the project picker, 🔍, Copy summary and ×. The settings page keeps Note as you chat (with the decision model choice), Status bar and Works with; the Works with card says what each link to DSH-Strata and DSH-Mem0 does. Refresh interval, keep-done time and the come-back summary are now fixed internal values.
- **Removed (PR #67).** The read-only MCP server (`slate-mcp`), the export modal, `brief.md` sync, the "MCP & single file" tab, conflict / relay / guess-based reminders with their reminder-model settings, the old out-of-session rule learning, and the unused sidebar. Corrections in a manual fold summary now become project memories through the ledger instead.
- **Fixes from live use (PR #66, PR #67).** Inline Strata fold detail view, handoff todos, a guard against deleting Mem0 memories by mistake, and input-method (IME) composition protection so Chinese input is not cut off.

#### How it was checked

- `cd plugin && npm run build && npm run verify`: `501/511` tests passed (`10` optional host/sibling checks skipped, 0 failed) across 57 suites and 470 i18n keys.
- `TRIO_REQUIRED=1 npm run verify` with DSH-Strata and DSH-Mem0 checkouts: `509/511` passed (`2` skipped, 0 failed).
- Playwright Chromium checks (`ui-stress-test.mjs` 48 checks with 0 browser errors, `dock-ui-test.mjs` 30 checks) and GitHub Actions CI (`ubuntu-latest`, `macos-latest`, `windows-latest`, `trio-contract`) passed. Live runs against a real DSH in an isolated profile passed for recording, skipping chit-chat, the switch, Slate-only search, parallel sync and new chat with progress.

### v0.3.1 — 2026-12-17

Fixes four UI and display issues reported in Issue #62 (PR #63) alongside privacy/secret redaction and snapshot consistency hardening. No breaking changes or migration steps when upgrading from 0.3.0.

#### What changes for you

- **Readable project names across overlay, header, and toast (PR #63, Fixes #62).** Resolves real project names and folder basenames across POSIX, Windows (`\` / drive-relative), and UNC paths without exposing full OS paths; disambiguates duplicate names using parent folder or short ID suffix consistently across snapshots, handoff toasts, and overlay selectors, while hardening credential/secret redaction and private-name scrubbing.
- **Bounded settings layout alongside the right Timeline sidebar (PR #63, Fixes #62).** Keeps `.slate-page`, segmented controls, step rails, save bars, and wake controls properly bounded and wrapped inside narrow containers (`<= 360px` / `220px`) so content never overflows behind the expanded Timeline sidebar.
- **Full-viewport modals via `document.body` portal (PR #63, Fixes #62).** Mounts overlay and settings modals into `document.body` at `z-index: 1200` with guarded outside-click handling, Escape dismissal, and full `Tab`/`Shift+Tab` focus trapping and restoration.
- **Left-aligned Docs tab "Documents & Autonomy" card (PR #63, Fixes #62).** Aligns description copy, mapped paths, autonomy selector, and action buttons consistently on the left edge with balanced vertical gaps in light/dark themes and EN/ZH locales.

#### How it was checked

- `cd plugin && npm run build && npm run verify`: `672/672` tests passed (`10` optional host/sibling checks skipped) across 59 suites and 855 i18n keys.
- Playwright Chromium checks (`ui-stress-test.mjs` 20/20 across `zh`/`en` × `light`/`dark`, `dock-ui-test.mjs` 36/36) and GitHub Actions CI (`ubuntu-latest`, `macos-latest`, `windows-latest`, `trio-contract`) passed.

### v0.3.0 — 2026-12-16

Moves Slate to per-project documents (`Spec`, `Context`, `Decision`, `Progress`) with quiet first-turn handoffs, replaces the right-sidebar panel with a 4-tab status overlay (`Overview` / `Docs` / `Rules` / `Links`), adds an optional in-repo `docs/` mode, turns process reminders off by default, and wires live coordination with DSH-Strata and DSH-Mem0. Also brings DSH `0.3.x` compatibility and desktop live-test fixes merged since 0.2.9.

#### Upgrading from 0.2.9

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Process reminders default to `off` in 0.3.0:** unless you explicitly saved a setting before, Slate stays quiet with zero model calls of its own. Turn **Remind the model** back on anytime under **Plugins → Slate**.
3. **Existing rules and project data keep working:** prior 0.1.x/0.2.x records under `$DSH_HOME/storages/dsh-slate/` stay intact, and managed 0.3.0 project documents live cleanly under `v3/docs/<projectId>/` without creating files in your repository unless you run the `docs/` setup wizard.

#### What changes for you

- **Managed project docs & quiet first-turn handoffs (PR #52, #54, #55).** Slate maintains per-project `Spec`, `Context`, `Decision`, and `Progress` via two lightweight tools (`slate_propose` and `slate_record`) and exposes the read-only `slateContext` v1 service. In `Default` mode, `Spec` updates verify an actual user quote from the session; new sessions quietly receive a compact handoff brief (`<= 800` chars) with automatic >24h progress backfill and a 4-second status-bar toast.
- **4-tab status overlay (`Overview` / `Docs` / `Rules` / `Links`) (PR #56, #59).** Replaces the old right-sidebar panel and dock hover card with a compact overlay above the status bar icon: inspect approvals and parallel file conflicts in **Overview**, expand red/green diffs (`old → new` supersede summaries) and safely undo edits in **Docs** (plus a read-only full-doc modal), manage handoff/reminder logs and project rules in **Rules**, and check companion status in **Links**.
- **Optional repository `docs/` mode with 5-step setup wizard (PR #57).** Opt any git repository into `docs/.slate.json` via a one-time `slate_init` preview/commit flow writing `docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` and `docs/adr/`. Slate modifies only its marked sections, preserves handwritten Markdown prose, and pauses with an in-overlay acknowledgment banner if files were edited externally.
- **Two-source rule learning, persistent mute & Strata/Mem0 linkage (PR #58, #59, #60).** Combines manual/quick-save rules and one-click deletion (syncing `docs/RULES.md`) with optional decision-model correction extraction (0 model calls when off, on auto-folds, or outside corrections) and cross-session mute suppression (`meta.mutedRules`). Integrates `strataArchive` v1 (read-only archive viewer & `strata/fold-landed` links), `strataBudget` v2 (`lines()` relay), `mem0Sync` v1 (user-confirmed promotion of recurring rules to global Mem0 preferences), `slate/decision-superseded` notifications, and stricter `slate_propose`/`slate_record` guards against re-superseding superseded items or claimed test regressions.
- **DSH 0.3.x compatibility & Windows lock hardening (PR #49, #50, #51).** Widens `engines.dsh` to `>=0.2.1-rc.5 <0.4.0-0`, adapts inbox tracking to DSH `0.3.0-rc.1` `ctx.uiSession.pendingInteractions`, treats transient Windows lock errors cleanly, and updates all bilingual overlay/toast/modal screenshots and docs for 0.3.0.

#### How it was checked

- `npm run verify` in `plugin/`: 667 pass / 0 fail (10 skipped across 59 suites, 855 bilingual i18n keys aligned, static gates and README screenshot language checks pass).
- Real sibling Trio suite (`TRIO_REQUIRED=1` against `DSH-Strata` and `DSH-Mem0`): 15 pass / 0 fail (`trio-contract` + `trio-learning-m3`); `remind-gates.test.mjs`: 7 pass / 0 fail.
- `npm pack --dry-run` (129 files, zero workspace/internal artifacts) and secret/path scan on the unpacked package tree (0 real leaks).

#### Included PRs

#49 Windows run-lock transition handling · #50 widen `engines.dsh` for DSH 0.3.x · #51 DSH `0.3.0-rc.1` `pendingInteractions` inbox support · #52 0.3.x direction spec · #54 M1-A managed doc store & `slateContext` v1 · #55 M1-B write tools & silent handoff · #56 M1-C 4-tab status overlay & sidebar retirement · #57 M2 repository `docs/` mode & 5-step `slate_init` wizard · #58 M3 rule learning, persistent mute & Strata/Mem0 linkage · #59 Round-1 live-testing fixes (claimed pass count, spec in handoff, supersede diff summary, rule deletion) · #60 Round-2 live-testing fixes (reject re-supersede, prioritize `test-count-regressed`)

### v0.2.9 — 2026-12-12

Adds the floating settings save bar (aligned across the DSH trio), hardens data safety and runtime robustness, removes dead observer code, upgrades sibling-plugin forward compatibility (`family.js` + `compat`), and adds bilingual light/dark screenshots of the floating save bar.

#### Upgrading from 0.2.8

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **No migration required.** Existing rules, project state, and learning settings continue to work; custom decision-model URLs using plain `http://` now work only for loopback addresses (`localhost`, `127.0.0.0/8`, `[::1]`).

#### What changes for you

- **Floating settings save bar & screenshots (PR #42, #47).** Unsaved changes in **Plugins → Slate** now surface a sticky bottom bar (**Unsaved changes · Discard · Save settings**) consistent with DSH-Strata and DSH-Mem0, accompanied by new English and Chinese light/dark screenshots.
- **Data safety & redaction hardening (PR #43).** Unreadable rules or project state files are never overwritten (writes refuse with a clear error and preserve unknown fields from newer versions); rule history trimming writes per-scope checkpoints so `revertTo` stays exact and 30-day revocations survive trimming; secret redaction expands to cover quoted keys/values, common vendor prefixes, Basic auth, cookies, `curl -u`, `mysql -p`, and Azure keys; custom decision-model endpoints require `https://` except for local loopback hosts.
- **Reminder & learning runtime robustness (PR #44).** Failed reminder disk writes retry with exponential backoff (1s–60s) without losing newer updates; queue merges keep the latest entry per cause; fix-in-place, take-over, and checklist actions use single-flight guards against double-clicks; fix prompts use dynamic backtick fences and explicit data markers; the learning lock heartbeats during long runs and uses an atomic eviction lock; CI tests both Node 22 and Node 24 across all three OSes.
- **Cleanup & forward-compatible sibling linking (PR #45, #46).** Removes 245 lines of unused legacy passive-observer code and harmonizes DSH version wording across docs; updates shared `family.js` so Slate keeps linking when DSH-Strata or DSH-Mem0 ships a newer compatible version (`compat` check + capability detection), backed by a new cross-repo `trio-contract` CI job.

#### How it was checked

- `npm run verify` in `plugin/`: 626 pass / 0 fail (53 suites, 621 bilingual i18n keys aligned, all static anti-regression gates pass), plus cross-repo `trio-contract` CI across DSH-Slate × DSH-Strata × DSH-Mem0.

#### Included PRs

#42 floating settings save bar · #43 data-safety hardening, checkpointed rule revert, wider redaction & HTTPS-only remote decision URLs · #44 reminder persist retries, single-flight guards, dynamic code fences, learning lock heartbeat & Node 22/24 CI · #45 remove dead observer code & doc cleanup · #46 forward-compatible family contracts (`family.js` + `compat` + `trio-contract`) · #47 floating save bar bilingual light/dark screenshots

### v0.2.8 — 2026-12-10

Upgrades the **Let DSH help set up a decision model** flow in settings with a full confirmation dialog (workspace picker, provider-grouped model selector, prompt preview, **Copy prompt** fallback, and focus-triggered auto re-detection) and refreshes bilingual light/dark settings screenshots across README and plugin docs.

#### Upgrading from 0.2.7

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **No migration required.** Rule learning stays off by default, and existing decision-model settings continue to work as before.

#### What changes for you

- **Upgraded "Let DSH help set up a decision model" confirmation dialog (PR #40).** Clicking the guided setup action now opens a confirmation dialog where you can choose the workspace for the new session, pick the session's model grouped by provider (defaulting to DSH's current default model, applying the selected model when creating the session, and restoring the original default model afterward), and preview the setup prompt before launching. When session creation is unavailable or fails, a **Copy prompt** fallback lets you copy the prompt directly. Switching back to the settings page triggers a debounced automatic re-detection once the window regains focus.
- **Refreshed bilingual light/dark settings screenshots (PR #40).** Updated the English and Chinese light/dark settings screenshots in the README and plugin docs to reflect the new decision-model recommendation card and v2 plain-language **What Slate learned** UI, and added light/dark screenshots of the new decision-model assist dialog in both languages.

#### How it was checked

- `npm run verify` in `plugin/`: 601 of 601 tests pass across 47 test suites, 614 bilingual i18n keys aligned, and all static anti-regression gates pass.

#### Included PRs

#40 upgrade decision-model assist dialog (workspace/model picker, prompt preview, copy fallback, focus re-detect) and refresh bilingual light/dark settings screenshots

### v0.2.7 — 2026-12-10

Hardens opt-in **Rule learning** with longer timeouts, graceful budget-aware partial completion, a plain-language v2 "What Slate learned" UI, and smarter rule deduplication; expands built-in file, toolchain, read-only probe, and project-manifest recognition; and adds an optional decision-model classifier engine with a 3-state settings card.

#### Upgrading from 0.2.6

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Rule learning stays off by default, and the decision-model engine is optional.** When rule learning is enabled, Slate defaults to `auto` engine detection (using a host decision model when available and safely falling back to DSH's default model otherwise). No manual migration is needed.

#### What changes for you

- **More reliable rule learning and plain-language v2 settings UI (PR #36).** Raises the per-call rule-learning timeout from `45s` to `120s`, tunes per-batch sizing, and adds a multi-batch remaining output budget gate (`< 4000` tokens): when remaining budget drops below the threshold, the run finishes gracefully as a partial completion without flashing red errors or triggering failure backoff. In **Plugins → Slate**, **What Slate learned** gets a v2 plain-language redesign with jargon-free headlines, a collapsed-by-default **Technical details ▸** drawer, and clearer confirmation prompts (**Needs your confirmation** with **Got it, remember** / **No thanks**). Also adds same-scope subsumption deduplication and built-in common-sense filtering so redundant rules are not re-suggested.
- **Expanded built-in rules for modern files, toolchains, probes, and manifests (PR #37).** Systematically broadens built-in file and directory classification to cover mainstream AI agent / IDE / scratch directories, non-`.md` agent rule files, standard build / cache / vendor directories, generated / log / temp / design extensions, and extensionless docs and ignore configs (without hardcoding lockfiles). Adds 2025–2026 modern toolchains (`ty`, `pyrefly`, `tsgo`, `tsgolint`, `oxfmt`, `dprint`, `knip`, `gotestsum`, and `uvx` / `mise` / `pixi` wrappers), package-manager and container read-only query subcommands, and additional project manifests plus `*.xcodeproj` / `*.xcworkspace` directory recognition.
- **Optional decision-model classifier engine and 3-state settings card (PR #38).** Adds an optional decision-model engine for rule learning that auto-detects host decision models and supports three modes (`auto`, `default`, `custom`), both OpenAI-compatible and System One style endpoints with protocol caching, deterministic pre-clustering plus three closed-set classifiers with calibrated-probability 3-tier routing, and safe fallback to DSH's default model (preferring disabled reasoning) on errors. The settings UI now presents a 3-state card: recommended dual cards when a decision model is detected, guided setup when none is configured, and a collapsible manual configuration panel with **Test connection** and **Re-detect**.

#### How it was checked

- `npm run verify` in `plugin/`: 598 of 598 tests pass across 47 test suites, 597 bilingual i18n keys aligned, and all static anti-regression gates pass.

#### Included PRs

#36 raise rule-learning timeout to 120s, add batch budget gate, dedup/filter rules, and v2 plain-language UI · #37 expand built-in file classification, 2025–2026 toolchains, read-only probes, and project manifests · #38 add optional decision-model classifier engine and 3-state settings card

### v0.2.6 — 2026-12-10

Improves opt-in **Rule learning** reliability on reasoning / deep-thinking models, adds bilingual user-facing error messages, scopes **What Slate learned** in settings strictly to learned rules, and stabilizes Windows CI cold-start test timing.

#### Upgrading from 0.2.5

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Default output token cap for rule learning rises from `4000` to `16000`.** If you kept the default value, Slate uses `16000` automatically; custom values stay as you set them. Rule learning remains off by default.

#### What changes for you

- **Rule learning adapts to reasoning / deep-thinking models.** When a model advertises reasoning-effort levels, Slate now prefers the lowest or disabled level (`none` / `off` / `minimal` / `low`) for out-of-session rule extraction, and raises the default per-run output cap (`learnRunOutputCap`) from `4000` to `16000` so reasoning tokens do not truncate the JSON response. Learning input token accounting also includes prompt cache read and write tokens (`cacheReadTokens` / `cacheWriteTokens`).
- **Structured bilingual error messages for rule learning.** Learning failures now propagate structured error codes through the runner and RPC, and render clear English and Chinese messages in **Plugins → Slate** instead of showing raw English error text in the Chinese UI.
- **Settings "What Slate learned" strictly shows learned rules.** The collapsible **What Slate learned** section and its count in **Plugins → Slate** now include only learned rules (`source.kind === 'learned'`). Manual and repository rules stay in the project sidebar **Rules** panel.
- **More stable Windows CI runs.** Relaxed the Windows CI cold-start budget in AC-22 tests (PR #33) to reduce intermittent filesystem I/O flakiness.

#### How it was checked

- `npm run verify` in `plugin/`: 578 of 578 tests pass across 46 test suites, 508 bilingual i18n keys aligned, and all static anti-regression gates pass.

#### Included PRs

#33 relax Windows CI cold-start budget in AC-22 · #34 adapt reasoning effort, raise output cap, localize errors, and scope learned rules

### v0.2.5 — 2026-12-08

Slate now adapts to general-task workspaces (reports, hardware testing, data analysis) as well as software repositories, adds a declarative rules layer with one-click **This is wrong** quick rules, and introduces optional out-of-session **Rule learning** (off by default, 0 tokens when off) with optional DSH-Mem0 `mem0Recall` v1 linkage.

#### Upgrading from 0.2.4

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Existing projects auto-detect their mode.** Projects without a software build manifest default to **General task** mode (turning off code-check reminders while keeping general collaboration reminders). You can switch any project between **General task**, **Code project**, and **Auto** on its project card at any time; a manual choice always takes precedence.
3. **Rule learning is off by default.** Unless you turn it on in **Plugins → Slate**, Slate makes zero model calls and keeps your existing zero-token baseline unchanged.

#### What changes for you

**General-task mode and fewer false alarms**

- **Project mode (`Auto` / `General task` / `Code project`).** Slate splits its eight reminders into four general collaboration reminders (*Same file, several sessions*, *Retrying over and over*, *Time to write a hand-off*, *Time to tick the checklist*) and four code-check reminders (*Tests not passing*, *No tests run*, *Not retested after changes*, *Tests failing again*). Workspaces without a software manifest (`package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `CMakeLists.txt`, `Makefile`, etc.) are automatically detected as **General task** and turn off the four code-check reminders. Switch or reset a project's mode right on its project card.
- **Non-code outputs no longer look like code edits.** Reports, charts, office documents, images, media, archives, fonts, and binaries (`.pdf`, `.png`, `.pptx`, `.docx`, `.xlsx`, `.csv`, `.zip`, etc.) are now classified as non-code by default so generating deliverables does not trigger *No tests run* or *Not retested after changes*.
- **Language-scoped checkers and quieter turns.** Built-in single-language checkers (`py_compile`, `pytest`, `ruff`, `mypy`, `tsc`, `cargo`, `go`, etc.) only cover files in their own language and config scope, and ad-hoc name-guessed scripts no longer trigger *Not retested after changes*.
- **At most one pre-end hold per turn, with accurate turn-diff timing.** Even when multiple checks go stale in the same turn, Slate holds the turn open at most once so the model is never forced into repeated wrap-up loops. Files generated before a passing check or deleted during cleanup are no longer stamped as post-check code edits.

**Declarative rules and "This is wrong" quick rules**

- **Report a bad reminder and fix it in one click.** Every row in the Slate reminders log now offers **This is wrong**. Picking a reason (such as *Not a code change*, *This command is a check*, *Failure was expected*, or *Not a code-testing project*) closes that problem like **Got it**, records your feedback locally, and offers 1–3 deterministic quick rules (for example switching the project to General task, ignoring an extension or folder, or treating a command as not a check). Clicking a quick rule writes a project user rule and applies it immediately with 0 tokens.
- **Layered, safe, reversible rules.** Supports six rule types (`pathClass`, `verifyCommand`, `probeCommand`, `runnerCoverage`, `fileDependency`, `projectMode`) merged in six layers (`builtin` → `global.learned` → `global.user` → `project.learned` → optional read-only `<project>/.dsh/slate-rules.json` → `project.user`). Slate stores rules only under `$DSH_HOME/storages/dsh-slate/v3/rules/` and never writes into your project folder. Regular expressions and unsafe globs are disallowed; corrupted or oversized rule files fall back to the last good version with an inline note. Manage active rules with **Undo** / **Restore** on the project card or settings page.

**Opt-in rule learning (off by default)**

- **Zero model calls when off.** A new **Rule learning** card in **Plugins → Slate** starts turned **off**. When off, Slate makes no model calls of its own.
- **Out-of-session analysis with strict privacy and token caps.** When enabled, Slate analyzes past reminders and your feedback outside your active sessions using DSH's default model (tagged `dsh-slate/rule-learning`, with no `sessionId` and no tools), leaving in-session requests and prompt caches untouched. Payloads exclude `request/context` and `system/message`, redact absolute paths and secrets before truncation, and respect configurable per-run input/output and monthly token caps. Run on schedule (*Daily*, *Every 3 days*, *Weekly*, *Manual only*) or click **Run now**.
- **Two-track rollout with safe replay.** Replay verification distinguishes hard positives (reruns that caught a real failure or fixed one) from neutral reruns so recurring false alarms can be eliminated without regressing real catches. Safe local project rules can auto-apply; higher-impact or single-sample rules appear under **Suggested rules** for one-click **Apply** or **Dismiss**. Includes a **Pause learned rules for now** switch, a 30-day cooldown after **Undo**, and copyable developer bug summaries.

**Optional DSH-Mem0 `mem0Recall` v1 linkage**

- **Standalone or enhanced with DSH-Mem0.** Rule learning works fully on local session logs and feedback without DSH-Mem0. When a compatible DSH-Mem0 exposing `mem0Recall` v1 is installed, Slate can read redacted project memories during learning while strictly filtering out any `slate` / `slate-learning` origin entries and never feeding learning calls back into Mem0 (0 self-feedback loop). Memory-only clues stay suggestions and are never auto-applied.

#### How it was checked

- `npm run verify` in `plugin/`: 574 of 574 tests pass across 46 test suites, 499 bilingual i18n keys aligned, and all static anti-regression gates pass.
- Playwright browser UI verification: `npm run test:ui-stress` (72/72 across en/zh × light/dark) and `node scripts/dock-ui-test.mjs` (32/32) pass with 0 browser errors.
- Isolated live E2E (`scripts/e2e-02x-general-learning.mjs`) on a temporary `DSH_HOME` with a live model and DSH-Mem0 `mem0Recall` v1: 5/5 scenarios pass (general-task workspace with 0 code-check reminders, code workspace non-code artifacts + **This is wrong** quick rules + undo/restore, live out-of-session rule learning with 0 path/secret leaks, Mem0 `mem0Recall` v1 filtering with 0 self-loop writes, and light/dark UI captures), with real DSH profiles untouched.

#### Included PRs

#32 release 0.2.5: general-task mode, declarative rules & opt-in rule learning

### v0.2.4 — 2026-12-06

A fix for tests that passed but stayed marked as failing. This release has only this fix, from PR #30.

#### Upgrading from 0.2.3

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. Nothing else to do. Slate keeps your sessions, reminders and settings as they are.

#### What was wrong

Models often run a test as `npm test; echo "EXIT: $?"`, so the exit code is printed as the last line. Slate only looked for that line at the very end of the output. When something came after it, such as npm's update notice, the separator DSH adds before error output, or the note DSH adds when it cuts a long output, Slate did not find the line, could not tell whether the test passed, and kept the session at “Test failed again” even after the test passed.

#### What changes for you

- **A passing test now counts as passed.** Slate finds the printed exit code (`EXIT: $?`, `[exit: $?]`, `exit=$?`, `[exit code: ${PIPESTATUS[0]}]` and the like) even when npm notices, the error-output separator or a cut-output note follow it, or when the printed line looks like DSH's own `[exit code: 0]`. The session leaves “Test failed again” as soon as the test passes.
- **A failing test that was cut short still counts as failed.**
- **Nothing is counted as a pass by guess.** If the printed line is missing, Slate still does not count the run as a pass.

#### How it was checked

- `npm run verify` in `plugin/`: 522 of 522 checks pass, including new cases for each of the outputs above.
- A real run in DSH (driven by Codex, in a separate test profile): a session whose test printed its exit code before npm notices moved from failing to passed, as expected.

#### Included PRs

#30 read an echoed exit code even when npm notices follow it · #31 release 0.2.4

### v0.2.3 — 2026-12-06

Slate keeps the host's temp-file paths out of everything it shows you or sends to the model. You can now open a check's command output from the Slate reminder log, and for earlier turns too, also after DSH restarts.

#### Upgrading from 0.2.2

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Saved check summaries are rebuilt once.** Summaries saved by earlier versions may still hold temp paths, so Slate rebuilds them from the session logs once after the upgrade.

#### What changes for you

**Temp paths are hidden**

- **Host temp-file paths no longer show up in Slate.** When DSH cuts a long tool result, it adds a last line naming a temp file (`(Omitted N bytes. Full formatted result stored at: /var/folders/…)`). Slate now keeps the byte count and shows `[host temp file]` instead of the path, in check summaries, “View output”, both fix requests (new session and in place, including the hover preview) and the board’s second line.
- **Other temp paths show as `[temp path]`.** This covers `/tmp/…`, `/var/folders/…`, `%TEMP%\…`, `C:\Users\…\AppData\Local\Temp\…` and the like, and also `file://` links into a temp directory, such as the locations test runners print; the whole link is replaced and its `:line:col` is kept.
- **The prompt says when a path is hidden.** When a command Slate sends to the model (in a reminder or a fix request) carries `[temp path]`, the prompt says the path was hidden, so the model uses the command it actually ran instead of copying the placeholder. Prompts without a placeholder are unchanged.
- **The session cache no longer stores absolute paths.** Slate’s session cache no longer keeps working directories or other absolute paths; after a restart Slate looks them up again, and sessions keep their project from the first refresh.

**View output**

- **View output works for earlier turns, also after DSH restarts.** When a check is no longer in Slate’s memory, such as one from an earlier turn or from before a restart, “View output” finds that command in the session log. The output is redacted the same way as elsewhere and shows the first 64 KiB.
- **View output in the Slate reminder log.** Expand a reminder under **Slate reminders** (**Details**): each **Reminder N** line now has **View output**, which shows the output of the command that reminder was about. Reminders left from before the upgrade have no button, and neither do reminders that are not about a command (such as **No tests run**). In a very long session the first click may say “Output is no longer available”; clicking again searches further back.
- **Right after a restart, View output waits instead of failing.** If you open it before Slate has found the session again, the panel keeps showing “Reading output…” and reads again as Slate catches up. It says “Output is no longer available” only after 30 seconds.
- **Each window has its own lookup limit.** Looking up output in session logs is limited per DSH window, so one busy window does not block another. When the limit is hit, the panel keeps showing “Reading output…” and tries again by itself.

#### Included PRs

#27 hide host temp paths, View output from the reminder log and after restarts · #28 release 0.2.3

### v0.2.2 — 2026-12-05

Slate gives the model a chance to fix a failed check before asking you to step in. When a session needs you, you can dismiss the issue or send a follow-up to that session from the board. This release also improves how Slate identifies the command that ran and reads its result.

#### Upgrading from 0.2.1

1. **Installed from the plugin marketplace:** the update shows up within a day (the marketplace syncs from npm nightly). To get it right away, uninstall DSH-Slate and install it again. For other installs, update the package as usual and restart DSH if prompted.
2. **Reminders that named a setup step no longer apply.** A reminder written by 0.2.1 that named a setup step instead of a command (`cd`, `pushd`, `set`, `$env:…`, `Set-Location`, …) can never be answered now, so after the upgrade it shows as "No longer applies" under "Handled", and a session flagged only because of it loses the `↑`.
3. **Reminders keyed by a wrapper no longer apply either.** Reminders 0.2.1 keyed by the wrapper (`npx vitest`, `sudo`, `time`, …) show as "No longer applies" after the upgrade, like `cd`.

#### What changes for you

**When a check fails**

- **Slate reminds the model before the turn ends.** If the check passes on a rerun, the log shows “Fixed, passed ✓”. If the model ends the turn without rerunning and the reminder limit has not been reached, the log shows “Model replied without rerunning” and the session stays under **Recently done** with a ✕. If the check still fails in a later turn, Slate can remind again. A failure still unresolved after the last reminder goes to **Needs attention** in that turn. If Slate could not send a reminder before the turn ended, the failure goes straight to **Needs attention**.
- **Light includes failed checks.** The level description now includes “tested but not passing”. This reminder appears as **Tests not passing**.
- **A repeat failure can get one more reminder before the turn ends.** If Slate already sent **Retrying over and over** for that check and the problem is still open, the reminder before the turn ends counts toward the same problem’s limit.

**Actions under Needs you**

- **Got it clears the item.** Use it on failing checks and errors that need your attention, or reminders marked ↑. Acknowledged items appear in grey under **Handled**.
- **Fix in this session sends the repair request as you.** It opens with “I want you to fix this now.” and includes the failed command or error. For other reminders marked ↑, use **Handle in this session**. Hover over either button to preview the message. Click to send it and open the session.

**The command that runs**

- **The real command is the runner.** In `cd X && npm test`, `pushd x && pytest`, `set FOO=1 && npm test`, `$env:CI="1"; npm test` or `Set-Location …; npm test`, the runner is `npm test` / `pytest`, not `cd` or `set`. Reminders name it ("Retrying over and over: `npm test` …"). Different commands after the same `cd` are no longer one runner: a failing `npm test` is not cleared by a passing `npm run lint`, and one failure of each is not "retrying over and over".
- **Wrappers are not the runner.** `sudo npm test`, `time cargo test`, `timeout 300 pytest`, `npx vitest` and `pnpm exec jest` are the runners `npm test`, `cargo test`, `pytest`, `vitest` and `jest`.
- **Windows paths ending in a backslash are read correctly.** `cd "C:\project\" && npm test` is now read correctly; 0.2.1 could miss a test failure behind it.
- **Slate reads exit codes printed by the shell.** If the final output line matches the trailing `echo`, Slate can use the exit code printed by `; echo "[exit: $?]"`. After a pipeline, a trailing `echo` of Bash’s `${PIPESTATUS[N]}` or Zsh’s `$pipestatus[N]` records the result for the command at that index.

**Commands that are not tests**

- **A failing ad-hoc check script no longer marks the session failing.** A script Slate only guesses is a check from its name (`python check_backup.py`, `node scripts/verify.mjs`, `./check.sh`) still counts as a check when it passes, so it answers "No tests run" and "Not retested after changes". When it fails, the session is not marked failing and it does not count towards "Retrying over and over" or "Tests failing again". Real tests (`npm test`, `pytest`, `cargo test`, test files such as `tests/x.py`) count as before, pass or fail.
- **Failed PowerShell and cmd probes are ignored.** Failures of `Test-Path`, `Get-ChildItem`, `Get-Item`, `Get-Content`, `Resolve-Path`, `Select-String` and file operations such as `Move-Item`, `Rename-Item`, `Remove-Item`, `Copy-Item`, `del`, `robocopy` are ignored, like `ls`, `mv` and `rm`.
- **Writing files and setting variables are not checks.** `cat > x.mjs <<'EOF' … EOF`, `cat >> …`, `tee` and `Set-Content` are file operations, and `SIM=$(node -p …)` is just an assignment: when they fail, nothing is recorded. Text inside a here-document is file content, so a `npm test` written into a script is not a command. A script the same command writes and then runs (`cat > x.mjs <<'EOF' … EOF` then `node x.mjs`) is treated like an ad-hoc check script.

**Checks list**

- **The checks list shows checks only.** A session's checks list (and the evidence line under its title) no longer shows ✕ rows for failed probes, temp scripts or other commands that are not checks.
- **The evidence line shows the check command.** Slate strips leading directory changes such as `cd`, `pushd` and `Set-Location` before shortening the command. For example, `cd /long/path && npm test` shows `npm test`.
- **No tests run names the files changed after the last check.** If a check ran earlier in the turn, the board and the reminder list only the files edited after it, for example “Changed `cart.js` after the last check”. Files that were already checked are no longer listed.

#### Other changes

- Tests only: new test file `test/failing-intent.test.mjs` (in `npm test`).
- Expanded end-to-end and UI tests for failing checks and inbox actions. AC-22 now takes the median of seven five-run CPU averages for reconciliation, with a 3× time budget on Windows CI.

#### Included PRs

#23 no false "failing" from compound commands and ad-hoc check scripts · #25 failing reminded in-turn first, inbox actions, exit codes from echo and PIPESTATUS · #26 release 0.2.2

### v0.2.1 — 2026-12-04

A patch release. Open problems in the reminder log, and `↑` rows under *Needs you*, get a **Got it** button. The reminder log is easier to read, and several names are plainer: the status bar says "for you", and four reminder kinds are renamed. Reminders still waiting for an answer now come back after DSH restarts.

#### Upgrading from 0.2.0

1. **Reminders that 0.2.0 left waiting are handed to you.** A waiting reminder written by 0.2.0 lacks the details needed to remind again, so after the upgrade it is handed to you. Problems you closed stay closed.
2. **Some names on screen change.** The status bar says `{n} for you` (was `{n} unanswered`). A reminder the model let pass reads `○ Model didn't respond` (was "No response" / `✓ Handled`). Four kinds are renamed: Changed after testing → Not retested after changes; Changed, not tested → No tests run; Going in circles → Retrying over and over; Same file as another session → Same file, several sessions.

#### What changes for you

**Got it**

- **Got it closes a problem for good.** Problems in the reminder log that are still open (waiting on the model, or for you) have a **Got it** button, and so does a `↑` row under *Needs you* (Open session → Got it → Start a new session to take over). The row moves under "Handled" as "Marked as seen · 18:02", a reminder of it still queued is withdrawn, and if it was the only reason the session was flagged, the flag and the status bar's "for you" count go too. Slate never reminds you of that problem again, even after DSH restarts. A new problem is reminded from 1 as usual.
- **Got it takes effect at once.** The board holds still while the pointer is over it, but a **Got it** click still updates the row right away.

**Reminder log**

- **Three layers.** Kind and file name (hover for the full path); a status tag with one sentence (`↑ For you` filled, `◷ Waiting on model` outlined, grey `✓ Handled` / `✓ Marked as seen` / `↩ You replied in the session`); a small line on how it clears by itself, then session and times. Order: for you → waiting on the model → "Handled N", compact and grey. Commands show in a monospace chip. Details sit in a light inset block.

**Plainer names**

- **"For you" everywhere.** The status bar says `{n} for you` (was `{n} unanswered`), the log title reads "N for you · N waiting on the model", and a session handed to you shows `↑` on its row and under *Needs you*.
- **"Model didn't respond".** A reminder the model let pass, closed when the turn ended, reads `○ Model didn't respond` on the session row and as a grey tag under "Handled" in the log (was "No response" / `✓ Handled`); the come-back banner says `(1 model didn't respond)`.
- **Four kinds renamed.** Changed after testing → Not retested after changes; Changed, not tested → No tests run; Going in circles → Retrying over and over; Same file as another session → Same file, several sessions.

**When a problem counts as answered**

- **Replying counts.** When you write in a session, the problems you could see there (handed to you, or reminded in the conversation) count as answered: "You replied in the session · 17:49". A reminder still queued has not reached you yet, so it stays open.
- **Handed over in the same turn.** If the model ignores the last reminder and ends its turn anyway, the problem is handed to you in that turn, not the next one.
- **Reminders survive a restart.** Reminders still waiting for an answer come back after DSH restarts, for example after installing a new version. Slate reminds again or hands the problem to you as before. In 0.2.0 such a row stayed at "waiting" until it aged out after 7 days.

#### Other changes

- Tests only: the `e2e-remind-hot` test closes its model proxy and exits on its own.

#### Included PRs

#21 Got it, three-layer reminder log, renamed kinds, restored reminders · #22 release 0.2.1

### v0.2.0 — 2026-12-04

A rewrite. Slate no longer asks the model to report progress; it watches sessions from the host side. It adds nothing to any request unless a session runs into a problem, and then only one short reminder. **Read "Upgrading from 0.1.2" first.**

#### Upgrading from 0.1.2

1. **The progress tools and the old board are removed.** Gone: the `project_progress_report` / `project_progress_get` tools, the `dsh-slate:project-progress` system-prompt section, the task / check / issue board, Quick Init, the passive "unlinked checks" list and the editable project goal. Slate registers no tools, adds no system-prompt section and puts nothing into the runtime context.
2. **Goals and acceptance criteria are migrated once per project and no longer shown.** The old files stay byte-for-byte unchanged. 0.1.x records are kept in `~/.dsh/storages/dsh-slate/projects/` (JSON files); 0.2.0 no longer shows them.

#### What changes for you

**Tokens and reminders**

- **Zero tokens when nothing is wrong.** With no reminder due, requests to the model are byte-for-byte the same as without Slate, and Slate never calls a model itself.
- **Reminders to the working model.** Seven kinds (No tests run; Not retested after changes; Retrying over and over; Same file, several sessions; Tests failing again; Time to write a hand-off; Time to tick the checklist; names as of 0.2.1), judged only from what Slate observed: checks, file changes, session states and context levels. Each is one message appended to the end of the session (about 120 tokens at most, starting with "[Slate auto-reminder, not from the user]"), so the prompt cache prefix stays intact; it is delivered once the session's status shows it idle. Guardrails: facts only, one reminder per cause, at most 2 (3 on Active), then handed to you under *Needs you* with `↑`; at most one plugin reminder per step, stepping aside for DSH-Strata's notices; reminders that no longer apply are dropped; Slate never edits files or acts for the model. Pending reminders survive a host restart and are re-delivered when the session comes back.
- **Reminder levels.** Off, Light, Standard (default), Active, plus Custom per kind. Light, Standard and Active all hold a turn open once before it ends with code untested, changed after testing, or (Standard and up) the checklist untouched; only Active wakes a session that has already stopped (first wake at once, then 30 minutes, 30 more each time, up to 6 hours between wakes, 5 wakes per session, all adjustable and shown only on Active, counting from zero again once you write in that session, at most 6 an hour overall); a master switch; `DSH_SLATE_REMINDERS=off|restrained|standard|active` overrides the setting. *When another session has a problem*: Board only, Send to that session (default) or Start a new session (only after you click **Start a new session to take over**).
- **Time to write a hand-off fires at the hand-off line.** That is 5 percentage points before DSH-Strata's auto-fold line for that session (`max(0, autoFoldPct − 0.05)`, from `strataBudget` v2 `lines()`). Slate uses only these lines. Until a Strata release provides them, this reminder is hidden everywhere and cannot be turned on.

**Projects tab**

- **This project as a board.** Come-back summary → project card with the progress checklist → *Needs you* tags → Running → Slate reminders log → Recently done. The reminders log has one row per problem: kind and what it is about, where it stands (waiting for a response, handled, or reminded N times with no response and handed to you), then the session and each reminder's time, with **Details** listing every reminder. Two-line session rows, plus a third line with the latest reminder; details with checks and full output, changed files, to-dos and context folds; the list holds still while the pointer is over it. *All* lists every project in *Needs attention* / *Running* / *Recently done*.
- **Progress checklist.** Read-only, checkboxes only, from the file you choose or `MAINTENANCE.md` / `PROGRESS.md` / `SPEC.md` in the project root or `docs/`, optionally one section. Shows checked / total with a thin bar, the window around the next item, **Show all**, **New session** to dispatch an open item, and **Edit in this session**, which puts a note about the item into the current session's message box without sending it. Three one-time hints when there is no file, no checkboxes or no checkboxes in the chosen section, with *Ask the model to create PROGRESS.md* / *make a checklist*, *Choose file* and *Don't show again*.
- **In-place approvals and answers.** *Needs you* rows offer **Allow once** / **Reject** and question answers through the DSH client, pinned to DSH 0.2.2-rc.5; any other version, a session in another process, or an unexpected shape falls back to **Open session**. Slate never answers approvals on its own.
- **Resume and take over.** **Resume** on an interrupted session sends a fixed request to pick up where it stopped; **Fix in new session** on a failing one; **Send to this session…** on an idle or finished one.
- **Come-back summary.** After every window has been hidden for 30 minutes, a banner with time away, sessions done (and verified), failing / errors in red, waiting for you, checklist progress and reminders. It counts only what happened while you were away and does not appear if nothing did; it closes on your first message, approval or answer, or with **Got it**. The reminder log splits into "Since you left" and "Earlier". Can be switched off.

**Status bar and settings page**

- **Status bar.** Short statuses including `{n} unanswered` (`{n} for you` from 0.2.1), an 8-second full sentence, a hover card with a recent list. Icon colors: foreground at rest, red on errors and failing checks, ice blue for 8 seconds when a session finishes, never yellow. Motion "D": a running sweep, a nudge on a new error, a lift and hollow node while something waits for you, a stretch on done; color only with *reduce motion*, 0 frames when idle.
- **Settings page** (Plugins → Slate). *Remind the model* (switch, the four-step level bar, Custom, when another session has a problem), *Board* (come-back summary, chosen checklist files, restore hints), *Refresh*, *Status bar*, *Works with*. *Works with* is status only, with no switches: one line each for DSH-Strata and DSH-Mem0 saying **Linked** (bold), Installed or Not installed, plus one sentence. Linked says what it adds (with Strata `strataBudget` v2, also hand-off reminders); Installed says why it is not linked: older or newer than this Slate can read, Mem0 off or not on per-project local storage, or not readable this time (checked again on the next refresh). Saved changes apply within a second, without a restart.

**Sessions and projects**

- **Live and periodic updates.** Sessions in this process update within a second from host events; every session on the machine, including other processes and `dsh headless`, is reconciled every 60 s by default from the session list, projcache and multi-frame zstd session logs, only while a window is visible. States: running, needs approval, needs an answer, error, failing check, interrupted, done, idle, with guards against false alarms.
- **Projects.** Grouped with the same rules as DSH-Mem0; worktrees merge; home and the default workspace go under *No project*. Subagent sessions, blank drafts and archived sessions are left out.
- **DSH-Strata and DSH-Mem0 are optional.** With Strata, other sessions show their context use and fold topics. When Strata provides per-session fold lines (`strataBudget` v2 `lines()`), context use shows from that session's hand-off line and turns red at Strata's forced fold line (`autoFoldForcePct`); without them it shows from 65% and turns red at 75%. Same look either way; project names match the Mem0 chip. Missing plugins leave no placeholders.

#### Other changes

- For other plugins and tools: authenticated RPC and SSE under `api/dsh-slate/*`, one stream per window, relative paths that work under a `/dsh/` sub-path, secrets masked, no absolute paths in snapshots or reminders.

#### Included PRs

#1–#7 the 0.2.0 rebuild series (spec, retired tools and store v3, collection engine, Dock and settings, Projects tab, acceptance) · #8 new-direction spec · #9 project board and progress checklist · #10 Dock motion, family colours, settings cards · #11 cross-process lock race · #12 reminder engine · #13 inbox and come-back summary · #15 integration acceptance · #16 README screenshots per language · #17 legacy-records card removed · #18 #19 hands-on fixes and cross-plugin alignment · #20 release docs

### v0.1.2 — `ops_bash` Evidence Verification & Windows Command Matching

- **Support `dsh-ops` shell tools in FR-05 verifier**: `extractShellExecutions` now inspects `ops_bash` (`ops_pwsh`, `ops_shell`, `powershell`, `cmd`) in addition to built-in `bash`/`pwsh`/`shell`, including `script_path` invocations and `workdir` metadata.
- **Strict `dsh-ops` failure & background detection**: `parseShellOutputStatus` recognizes `[cancelled]`, `[signal: ...]`, `[error: ...]`, structured `[CODE; effects: ...; retry: ...]` markers, `[POLICY_DENIED: ...]` / sandbox refusal markers, and `dsh-ops` promoted background jobs (`[still running after ...ms; moved to background job ...]`) so aborted/denied/running commands are never counted as passed.
- **Windows path/quote command matching**: `findMatchingExecution` adds normalized slash/quote fallback matching (`\` / `\\` / `/` and `"` / `'`) so Windows commands like `icacls "C:\..."` match reported checks reliably.

### v0.1.1 — Missing-Session Guard, Task Deletion & Windows Fixes

- **Missing / archived session navigation guard**: clicking task titles, `最近通过`, check/issue source buttons, or bootstrap session chips validates session availability against live `useSessions` and `archivedSessionIds`. Multi-session tasks automatically fall back to another surviving live session; deleted or archived sessions stay on the current view without kicking DSH back to the Home screen, showing an inline notice plus `会话已删除` / `会话已归档` cues.
- **Inline two-step task deletion**: added `deleteTask` RPC (`删除任务` → `确认删除` / `取消`) so obsolete or orphaned quick-init tasks can be removed cleanly, clearing task-bound checks while detaching linked issues to workspace level.
- **Windows path & workspace matching**: fixed `workspaceDisplayName` and path normalization to handle `\` separators and Windows drive-letter casing in both client headers and Quick Init workspace matching (`collectWorkspaceSessions`).
- **Polling & store queue resilience**: transient `Failed to fetch` notices automatically clear once `getState` polling recovers, and `store.mutate` queue cleanup now handles updater rejections cleanly without emitting Node `unhandledRejection`.

### v0.1.0 — Initial Release Candidate

- **Workspace-isolated project store**: stores each canonical (`realpath`) workspace under `${DSH_HOME}/storages/dsh-slate/projects/` using an in-process serial queue, `O_EXCL` cross-process lock files, stale-lock eviction, atomic writes, and workspace file watchers. Concurrent Web and Headless sessions write safely without overwriting each other.
- **Authoritative identity & evidence verification (`project_progress_report`)**: resolves `sessionId` and `workspacePath` directly from DSH's `exec.agent` context (no spoofable `sessionId` input parameter) and cross-checks reported `passed` checks against actual `tool/call` and `tool/result` shell executions (`exitCode === 0`). Cross-session executed checks automatically clear stale unexecuted `todo` placeholders and resolved `failed` checks on the same `taskId`; same-session TDD red-to-green renames reuse the active unverified task automatically; user-verified tasks clear stale top priority alerts while preserving honest historical check records.
- **Automatic reporting & compact guidance (`systemPrompt.section`)**: conditionally injects `dsh-slate:project-progress` when `systemPrompt` and the reporting tool are available in a session.
- **Zero-token bootstrap hints & bounded Quick Init**: empty projects surface read-only Git facts (`branch`, `latestTag`, uncommitted count, latest commit) and an expandable full-width vertical list of real sidebar sessions (excluding archived, blank, deleted, and subagent sessions) without spending model tokens, plus a bounded **Quick Init** button via `typertGateway`.
- **Manual overrides & cross-session navigation**: manual edits on project goal, acceptance criteria, task priority, per-task estimate, and next deliverable survive subsequent session reports until restored. Clicking historical sessions, tasks, or verified items opens the target `sessionId` while keeping the right sidebar tab active.
- **Native monochrome DSH UI, dual-theme icons & localized Plugin Manager entry**: built around `--dsw-*` semantic tokens with `16px` goal typography, initial ~`420px` width without clobbering user drags, `16px` mineral slate light/dark tab icons, and concise en/zh plugin detail pages.

<a name="zh"></a>
## 简体中文

### 如何发布

发布 GitHub Release 会通过 `.github/workflows/release.yml` 自动把 [plugin/](plugin/)（包名 `@lightcheng/dsh-slate`）发布到 npm（采用 npm OIDC Trusted Publishing，无需长期 `NPM_TOKEN`）。Release tag 需为 `vX.Y.Z`，且与 `plugin/package.json` 的 `version` 一致；勾选 **pre-release** 会发布到 `next` 标签，正式 Release 发布到 `latest`。

### v0.3.3 — 2026-12-19

Slate 与 DSH-Mem0 联动时，边聊边记下的决策会同步一份到 Mem0，改主意时 Mem0 也能精确更新；Windows 上的测试更稳（PR #68）。从 0.3.2 升级无需手动操作。

#### 你能看到的变化

- **决策同步到 Mem0（PR #68）。** 联动 DSH-Mem0 时，Slate 边聊边记下的每条决策（以及写进项目文档的决策）会同步一份到 Mem0，Mem0 会把它记进这个项目的记忆。这需要 DSH-Mem0 0.6.5 及以上，并且 Mem0 开了项目分区；不满足时 Mem0 不写入，Slate 直接跳过。同步失败不影响 Slate 自己记账，也不会报错打扰你。
- **改主意时 Mem0 精确更新（PR #68）。** 你替换、撤回或删除一条已同步的决策时，Slate 会把这条的 id 告诉 Mem0，Mem0 按 id 精确找到旧条并标成过期，不再靠文字去猜。
- **Windows 上的测试更稳（PR #68）。** 两项在 Windows 上偶尔失败的测试（清理临时目录、大量写入同时等一把文件锁）改为短暂重试、等得更久。产品行为不变。

#### 怎么验证的

- `cd plugin && npm run build && npm run verify`：`528` 项测试中 `516` 项通过（`12` 项可选的宿主 / 兄弟插件检查跳过，0 失败），覆盖 59 组测试与 470 个 i18n 键。
- 带 DSH-Strata 和 DSH-Mem0 检出（`main`，含 Mem0 PR #121）跑 `TRIO_REQUIRED=1 npm run verify`：`526/528` 通过（`2` 项跳过，0 失败）。
- GitHub Actions CI（`ubuntu-latest`、`macos-latest`、`windows-latest`、`trio-contract`）通过。

### v0.3.2 — 2026-12-18

把浮窗改成会自己更新的项目账本：聊天中说出的约定、待办和「做完了」会被记下，所有内容可在浮窗里直接搜索，开新对话时可以带上进度，同一项目里并行的对话会互相带上新结论。为此删掉了几块旧功能：只读 MCP 服务、导出弹窗与 `brief.md` 同步、靠猜测的提醒及「提醒模型」设置、旧的规则学习，以及没用到的侧栏（PR #65、PR #66、PR #67）。已删功能的旧设置读取时忽略、下次保存时清掉，从 0.3.1 升级无需手动操作。

#### 你能看到的变化

- **边聊边记（PR #67）。** 你说出约定、待办或「做完了」时，Slate 在回复结束后把它记进项目账本，每条都能单独撤回。「好的 / 嗯」这类应答、纯代码、斜杠命令和粘贴的路径不记；有决策模型时其余每行每轮只判断一次，没有模型时用保守的关键词兜底，能识别「明天要」「周五前要」「别忘了」等说法。只说一句「搞定了」会勾掉唯一一条未完成的待办。开关在浮窗底部和设置页。
- **浮窗内搜索（PR #67）。** 🔍 在浮窗里直接搜索项目记忆、待办和折叠摘要，最新的在前。只装 Slate 也能用。
- **带着进度开新对话（PR #67）。** 新建并命名一个干净对话，不预填消息；它的第一轮带上折叠摘要（装了 DSH-Strata 时）或两行进度回顾（只装 Slate 时），以及项目记忆和未完成的待办。原对话不动。
- **并行对话汇流（PR #67）。** 同一项目里另一个对话的新结论，会在本对话下一轮安静地带上一次，浮窗里显示一条浅色提示和跳转链接。
- **摘要更好读（PR #67）。** 折叠摘要像人写的：主题一句话，摘要一到三句。复制摘要、进度回顾和 `/recap` 胶囊都是纯文本，不再残留 Markdown 符号。
- **浮窗和设置页更简洁（PR #65、PR #66、PR #67）。** 顶栏只留项目选择、🔍、复制摘要和 ×。设置页只留边聊边记（含决策模型选择）、状态栏和联动三块；联动卡片写明与 DSH-Strata、DSH-Mem0 的每项联动做什么。刷新间隔、已完成保留时长和回来时的摘要改为内部固定值。
- **删除的功能（PR #67）。** 只读 MCP 服务（`slate-mcp`）、导出弹窗、`brief.md` 同步、「MCP 与单文件」页签、冲突 / 接力 / 猜测式提醒及其「提醒模型」设置、旧的会话外规则学习，以及没用到的侧栏。手动折叠摘要里的纠正，现在经账本记成项目记忆。
- **实测修复（PR #66、PR #67）。** Strata 折叠详情在浮窗内展开、交接带上待办、防止误删 Mem0 记忆，以及输入法组字保护，中文输入不再被截断。

#### 怎么验证的

- `cd plugin && npm run build && npm run verify`：`511` 项测试中 `501` 项通过（`10` 项可选的宿主 / 兄弟插件检查跳过，0 失败），覆盖 57 组测试与 470 个 i18n 键。
- 带 DSH-Strata 和 DSH-Mem0 检出跑 `TRIO_REQUIRED=1 npm run verify`：`509/511` 通过（`2` 项跳过，0 失败）。
- Playwright Chromium 检查（`ui-stress-test.mjs` 48 项、浏览器 0 报错，`dock-ui-test.mjs` 30 项）与 GitHub Actions CI（`ubuntu-latest`、`macos-latest`、`windows-latest`、`trio-contract`）通过。在隔离 profile 里接真实 DSH 实测：记录约定、闲聊不记、开关、只装 Slate 搜索、并行汇流和带进度开新对话均通过。

### v0.3.1 — 2026-12-17

修复 Issue #62 反馈的 4 项界面与显示问题（PR #63），并同步完善凭据脱敏、隐私词替换与快照一致性。从 0.3.0 升级无需迁移操作。

#### 你能看到的变化

- **浮窗、顶栏与轻提示显示真实项目名称（PR #63，Fixes #62）。** 支持从运行内存、已保存状态及项目目录名解析显示名称（兼容 macOS/Linux `/`、Windows `\` 与 UNC 路径），绝不暴露本机完整路径；同名项目按父目录或短 ID 区分，并确保快照、交接轻提示与浮窗下拉保持一致，同时强化路径/命令/URL 中的凭据脱敏与私有名称替换。
- **窄容器与右侧时间线展开时的设置页排版（PR #63，Fixes #62）。** 为 `.slate-page`、分段按钮、步骤条、保存栏与唤醒配置补齐宽度约束与容器断点换行，避免内容在右侧时间线侧栏展开或窄宽度下溢出或被截断。
- **全屏遮罩弹窗挂载到 `document.body`（PR #63，Fixes #62）。** 将浮窗与设置页弹窗统一通过 `document.body` Portal 渲染在 `z-index: 1200`，兼容主题 CSS 变量、Escape 关闭、完整 `Tab`/`Shift+Tab` 焦点循环与还原，且不会误触发外点关闭。
- **「文档与自主度」卡片左对齐与间距统一（PR #63，Fixes #62）。** 修复文档页签内说明文字、映射路径、自主度切换与操作按钮的左对齐与纵向间距，在浅/深色和中/英文界面下均保持对齐。

### v0.3.0 — 2026-12-16

把 Slate 升级为围绕项目文档（`Spec`、`Context`、`Decision`、`Progress`）工作的 0.3.0 架构：用输入框旁的 4 Tab 浮窗（总览 / 文档 / 规则 / 联动）替代旧右侧栏，开启新对话时安静带去精简交接，提供可选仓库 `docs/` 建档模式，默认关闭过程提醒，并接入 DSH-Strata 与 DSH-Mem0 实时联动。同时合入 0.2.9 之后的 DSH 0.3.x 兼容修复与两轮桌面实测修补。

#### 从 0.2.9 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **过程提醒在 0.3.0 默认关闭：** 除非你之前主动保存过配置，否则升级后保持安静不调用模型；需要时可在 **插件 → Slate** 随时打开 **提醒模型**。
3. **旧规则和项目记录保留：** 0.1.x/0.2.x 的旧目录继续保留，0.3.0 新文档默认放在 `$DSH_HOME/storages/dsh-slate/v3/docs/<projectId>/`，不主动向工作区写入文件；只有你主动走完 5 步 `docs/` 建档向导才会建档进仓库。

#### 你能看到的变化

- **托管项目文档与安静开场交接（PR #52、#54、#55）。** Slate 通过两条轻量工具（`slate_propose`、`slate_record`）整理项目的 `Spec`、`Context`、`Decision`、`Progress`，并提供只读服务 `slateContext` v1；默认模式下改规范需核对对话里的用户原话。开新对话时自动附带不超过 800 字的交接摘要，隔天回来自动补齐近期进展并弹出状态栏 4 秒轻提示。
- **底部栏 4 Tab 浮窗与只读文档弹窗（PR #56、#59）。** 收起旧右侧边栏与悬停旧卡片，点状态栏图标即打开浮窗：**总览** 处理待确认改动与并行文件冲突；**文档** 切换修改自主度、查看红绿改动对比（含 `旧 → 新` 决策替换摘要）与安全撤销，并支持打开完整文档只读弹窗；**规则** 管理提醒交接日志与固定规则；**联动** 查看三件套协议状态。
- **可选仓库 `docs/` 模式与 5 步建档向导（PR #57）。** 可通过一次性令牌保护的 5 步向导把项目文档建档进仓库 `docs/.slate.json`、`docs/{SPEC,CONTEXT,PROGRESS,RULES}.md` 和 `docs/adr/`。Slate 只写入带标记的管理区块、保留手写正文，并在检测到外部手动改过文件时先停下提醒，确认后才继续同步。
- **两种来源学规则、跨会话静音与三件套联动（PR #58、#59、#60）。** 支持手动增删与开关规则（`docs/` 模式下同步 `docs/RULES.md`）、可选决策模型纠偏规则抽取（关闭、自动折叠或非纠偏语境时 0 模型调用），以及跨会话持续屏蔽同类提醒并在规则页签随时恢复。接入 `strataArchive` v1 只读归档预览与 `strata/fold-landed` 挂接、`strataBudget` v2 节奏错开、`mem0Sync` v1 确认升级跨项目规则为全局偏好、`slate/decision-superseded` 通知，并拦截对已作废条目的重复作废与通过数回退。
- **DSH 0.3.x 兼容、Windows 文件锁处理与截图文档刷新（PR #49、#50、#51）。** 将 `engines.dsh` 放宽至 `>=0.2.1-rc.5 <0.4.0-0`，适配 DSH `0.3.0-rc.1` `ctx.uiSession.pendingInteractions`，修复 Windows 文件锁瞬态报错，并刷新 0.3.0 全套 24 张浮窗/轻提示/弹窗中英浅深色截图及双语文档。

#### 怎么验证的

- `plugin/` 下 `npm run verify`：667 项通过、0 失败（10 项跳过，覆盖 59 个测试套件、855 条双语词条对齐、全套静态门禁与 README 截图语言检查）。
- 真实三件套联调（`TRIO_REQUIRED=1` 对齐 `DSH-Strata` 与 `DSH-Mem0`）：15 项通过、0 失败（`trio-contract` + `trio-learning-m3`）；`remind-gates.test.mjs` 7 项通过。
- `npm pack --dry-run`（共 129 个文件，无仓库内部文件混入）与解包目录敏感扫描（0 处真实泄漏）。

#### 包含的 PR

#49 Windows 运行锁切换处理 · #50 放宽 `engines.dsh` 适配 DSH 0.3.x · #51 DSH `0.3.0-rc.1` `pendingInteractions` 适配 · #52 0.3.x 方向说明 · #54 M1-A 托管文档存储与 `slateContext` v1 · #55 M1-B 写入工具与安静交接 · #56 M1-C 4 Tab 状态浮窗与旧侧边栏退场 · #57 M2 仓库 `docs/` 模式与 5 步 `slate_init` 向导 · #58 M3 纠偏学规则、持久静音与 Strata/Mem0 联动 · #59 第一轮桌面实测修复（通过数核对、交接保留规范、作废替换摘要、删除规则） · #60 第二轮桌面实测修复（拦截重复作废、优先拦下声称测试回退）

### v0.2.9 — 2026-12-12

新增设置页悬浮保存栏（与 DSH 三件套统一），全面加固数据安全与运行期健壮性，清理旧被动观察器死代码，升级跨插件前向兼容契约（`family.js` + `compat`），并补充悬浮保存栏中英 × 浅深色 README 截图。

#### 从 0.2.8 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **无需手动迁移。** 现有规则、项目状态与学习配置照常生效；自定义决策模型地址若使用明文 `http://`，现在仅允许本机回环地址（`localhost` / `127.0.0.0/8` / `[::1]`），远程地址须使用 `https://`。

#### 你能看到的变化

- **设置页悬浮保存栏与新截图（PR #42、#47）。** 在 **插件 → Slate** 中修改配置时，底部浮出居中操作条（`有未保存的修改 · 放弃 · 保存设置`），与 DSH-Strata、DSH-Mem0 保持一致；同步补充中英 × 浅深色悬浮保存栏截图。
- **数据安全与脱敏加固（PR #43）。** 规则文件或项目状态文件不可读时拒绝覆盖并给出清晰提示（同时保留新版写入的未知字段）；规则历史超过 2000 行裁剪时生成按作用域聚合的 `checkpoint`，确保版本回滚精确且 30 天撤销窗不丢失；脱敏规则扩大覆盖引号键值、常见厂商密钥前缀、Basic Auth、Cookie、`curl -u`、`mysql -p` 与 Azure 密钥；自定义决策模型地址限制非本机必须走 `https://`。
- **提醒写入、派发与学习锁健壮性（PR #44）。** 提醒写盘失败后自动指数退避重试（1s–60s）且不丢失期间新数据；队列合并按最新更新时间胜出；原会话修复、接手与清单派发增加单飞防连点锁；修复提示词改用动态反引号围栏并标明输出仅为数据；学习锁增加长任务心跳与原子过期驱逐；CI 扩展为三平台 × Node 22/24 矩阵。
- **死代码清理与跨插件前向兼容（PR #45、#46）。** 移除 245 行不再使用的旧被动观察器代码并统一各 README 的 DSH 版本范围说明；升级三仓共享 `family.js`，DSH-Strata 或 DSH-Mem0 升大版本后只要兼容（`compat`）且具备对应能力即照常联动，并新增跨三仓 `trio-contract` CI 门禁。

#### 怎么验证的

- `plugin/` 下 `npm run verify`：626 项通过、0 失败（53 个套件、621 条双语词条对齐、全套静态反回归门禁通过），并经 DSH-Slate × DSH-Strata × DSH-Mem0 跨仓 `trio-contract` CI 验证。

#### 包含的 PR

#42 设置页悬浮保存栏 · #43 不可读文件防覆盖、规则历史 checkpoint 精确回滚、脱敏扩大与非本机 http 拦截 · #44 提醒写盘重试、防连点单飞锁、动态代码围栏、学习锁心跳与 Node 22/24 CI · #45 移除旧观察器死代码与文档整理 · #46 跨三件套前向兼容契约（`family.js` + `compat` + `trio-contract`） · #47 悬浮保存栏中英浅深色截图

### v0.2.8 — 2026-12-10

全面升级设置页「让 DSH 帮我配决策模型」弹窗交互（支持选工作区、按 provider 分组选模型、预览提示词、复制提示词兜底及切回设置页自动防抖重检），并刷新双语 README 与插件文档的中英 × 浅深色设置页截图。

#### 从 0.2.7 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **无需手动迁移。** 规则学习继续默认关闭，已有决策模型配置保持生效。

#### 你能看到的变化

- **「让 DSH 帮我配决策模型」弹窗全面升级（PR #40）。** 点击引导配置后弹出确认对话框，支持选择新建会话所在工作区、按 provider 分组选择本次会话所用模型（默认选中当前 DSH 默认模型，建会话时真实应用并在结束后恢复原默认模型），以及预览配置提示词。当建会话不可用或失败时提供「复制提示词」兜底；切回设置页重新获得焦点时自动防抖重检决策模型状态。
- **刷新双语 README 与插件文档设置页截图（PR #40）。** 同步更新中英 × 浅深色设置页截图（新版决策模型推荐卡片 + v2 极简人话「Slate 学到了什么」），并新增帮配决策模型弹窗的中英浅深色截图。

#### 怎么验证的

- 在 `plugin/` 里跑 `npm run verify`：601 项测试（47 个测试套件）全部通过，614 条中英双语词条对齐，全部静态反回归门禁通过。

#### 包含的 PR

#40 升级决策模型帮配弹窗（工作区/模型选择、提示词预览、复制兜底、焦点防抖重检）并刷新双语浅深色设置页截图

### v0.2.7 — 2026-12-10

全面加固可选 **规则学习** 的超时、多批预算收尾、人话化 v2 展示与去重过滤；系统补齐现代文件/目录、2025–2026 工具链、只读查询子命令与工程 Manifest 内置识别；并新增可选决策模型分类引擎与 3 态设置卡 UI。

#### 从 0.2.6 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **规则学习继续默认关闭，决策模型引擎为可选增强。** 开启规则学习后默认采用 `auto` 自动感知模式（检测到宿主决策模型时自动启用，未配置或异常时安全回退至 DSH 默认模型），无需手动迁移。

#### 你能看到的变化

- **规则学习更稳、设置页 v2 极简人话改版（PR #36）。** 单次规则学习超时由 `45s` 放宽至 `120s`，优化单批规模，并加入多批残余输出预算门槛（剩余预算 `< 4000` 时体面按部分完成收尾，不再报红字或触发失败退避）。设置页「Slate 学到了什么」升级为 v2 极简人话界面：零黑话直出标题、默认折叠「技术详情 ▸」、更直观的待确认区（「需要你点一下确认」与「好的，记住 / 不用」）。同时加入同作用域 subsumption 去重与内置常识过滤，减少冗余建议。
- **系统补齐内置文件分类、现代工具链、只读查询与工程 Manifest（PR #37）。** 补齐主流 AI Agent / IDE / 临时演草目录、非 `.md` Agent 规则文件、标准构建 / 缓存 / Vendor 目录、生成物 / 日志 / 临时 / 设计稿后缀，以及无后缀文档与忽略配置（不硬编码 lockfile）。新增 2025–2026 现代工具链（`ty`、`pyrefly`、`tsgo`、`tsgolint`、`oxfmt`、`dprint`、`knip`、`gotestsum` 等及 `uvx` / `mise` / `pixi` 包装器）、包管理与容器只读查询子命令，以及更多工程 Manifest 与 `*.xcodeproj` / `*.xcworkspace` 目录识别。
- **可选决策模型分类引擎与 3 态设置卡 UI（PR #38）。** 规则学习新增可选决策模型分类引擎：自动感知宿主决策模型，支持 `auto` / `default` / `custom` 3 种模式；兼容 OpenAI-compatible 与 System One 风格端点并支持协议缓存；内置前置确定性聚类 + 3 类封闭集分类器 + 校准概率三档路由；异常时安全回退至 DSH 默认模型并优先关闭思考。设置页同步升级为 3 态卡片：推荐双卡片、引导配置、以及带「测试连接」与「重新检测」的折叠手动配置。

#### 怎么验证的

- 在 `plugin/` 里跑 `npm run verify`：598 项测试（47 个测试套件）全部通过，597 条中英双语词条对齐，全部静态反回归门禁通过。

#### 包含的 PR

#36 规则学习 120s 超时、残余预算体面收尾、v2 极简人话界面与去重过滤 · #37 系统补齐内置文件/目录分类、2025–2026 工具链、只读查询与工程 Manifest · #38 可选决策模型分类引擎与 3 态设置卡 UI

### v0.2.6 — 2026-12-10

提升可选 **规则学习** 在推理/深度思考模型上的稳定性，补齐中英双语友好错误提示，统一设置页「Slate 学到了什么」的展示与计数口径，并放宽 Windows CI 冷启动测试预算。

#### 从 0.2.5 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **规则学习默认单次输出上限由 `4000` 提升至 `16000`。** 未手动改过该项时会自动生效；已自定义的值保持不变。规则学习依然默认关闭。

#### 你能看到的变化

- **规则学习适配推理/深度思考模型。** 当模型声明了思考档位时，Slate 在会话外整理规则会优先选择最低或关闭思考档位（`none` / `off` / `minimal` / `low`），并将默认单次输出上限（`learnRunOutputCap`）由 `4000` 提升至 `16000`，避免思考过程挤占 JSON 输出空间；学习任务的输入 token 统计现已纳入 prompt cache 读写 token（`cacheReadTokens` / `cacheWriteTokens`）。
- **规则学习错误码结构化透传与双语友好提示。** 规则学习失败时会通过 runner 与 RPC 透传结构化错误码，在 **插件 → Slate** 设置页渲染中英文双语说明，不再在中文界面裸露底层英文错误。
- **设置页「Slate 学到了什么」仅展示学到的规则。** 折叠区列表与计数口径现已统一，仅统计和展示 `source.kind === 'learned'` 的学到规则；手动规则与仓库规则继续保留在项目侧栏规则面板中。
- **Windows CI 更稳定。** 放宽 AC-22 测试在 Windows CI 下的冷启动时间预算（PR #33），减少 CI 偶发抖动。

#### 怎么验证的

- 在 `plugin/` 里跑 `npm run verify`：578 项测试（46 个测试套件）全部通过，508 条中英双语词条对齐，全部静态反回归门禁通过。

#### 包含的 PR

#33 放宽 AC-22 在 Windows CI 下的冷启动预算 · #34 规则学习适配推理模型、提升输出上限、双语错误提示与学到规则口径收束

### v0.2.5 — 2026-12-08

Slate 现在同时适配通用任务工作区（报告、硬件测试、数据分析等）与软件代码仓库，新增声明式规则层与一键「这条不对」快捷规则，并加入默认关闭（关闭时 0 Token）的可选「规则学习」与可选 DSH-Mem0 `mem0Recall` v1 联动。

#### 从 0.2.4 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **已有项目会自动识别工作模式。** 没有软件工程清单文件的工作区默认归为「通用任务」模式（自动关闭代码检查类提醒，保留通用协作提醒）。你可以在项目卡上随时把任意项目切换为「通用任务」「代码开发」或「自动」，手动选择永远优先。
3. **规则学习默认关闭。** 在 **插件 → Slate** 手动开启之前，Slate 自己不会调用任何模型，保持原有的 0 Token 基线不变。

#### 你能看到的变化

**通用任务模式与减少误报**

- **项目工作模式（自动 / 通用任务 / 代码开发）。** 八种提醒拆分为通用协作组（多个会话改同一文件、反复重试、该写交接了、该勾清单了）和代码验证组（测试未通过、没跑测试、改后没重测、测试又失败）。不含常见软件工程清单文件（`package.json`、`pyproject.toml`、`Cargo.toml`、`go.mod`、`CMakeLists.txt`、`Makefile` 等）的工作区会自动识别为「通用任务」，关闭四类代码验证提醒；项目卡支持一键切换或恢复自动识别。
- **非代码产出默认不再当成代码改动。** 报告、图表、办公文档、图片、音视频、压缩包、字体与二进制产物（`.pdf`、`.png`、`.pptx`、`.docx`、`.xlsx`、`.csv`、`.zip` 等）默认归为非代码文件，生成交付物不再误触「没跑测试」或「改后没重测」。
- **内置单语言检查器范围与更克制的单轮拦截。** Python（`py_compile`、`pytest`、`ruff`、`mypy` 等）、TypeScript（`tsc`）、Rust（`cargo`）、Go（`go`）等内置检查器只覆盖对应语言与配置文件；按文件名猜测的临时脚本不再触发「改后没重测」。
- **单轮最多拦截一次，修正改动时间戳漂移。** 即使同一轮有多个检查同时过期，收尾前最多拦一次，不再逼模型反复复读收尾；本轮验证前生成的产物和纯删除清理操作不再被误标为验证后的代码改动。

**声明式规则层与「这条不对」快捷规则**

- **一键反馈并当场加规则。** 提醒记录每条记录新增 **这条不对**。选择理由（如「改的不是代码」「这个命令就是验证」「这次失败在预期之内」「本项目不是代码测试项目」）并可选补充说明后，会像「知道了」一样关闭当前问题、本地记入反馈日志，同时给出 1–3 条确定性快捷规则（例如切为通用任务、忽略某后缀或目录、不再把某命令视为验证）。点击快捷规则当场写入项目用户规则并立即生效（0 Token）。
- **六层合并、安全可撤销的规则系统。** 支持 6 类规则（`pathClass`、`verifyCommand`、`probeCommand`、`runnerCoverage`、`fileDependency`、`projectMode`），按 `builtin → 全局学到 → 全局手动 → 项目学到 → 仓库只读 .dsh/slate-rules.json → 项目手动` 合并。Slate 只读写 `$DSH_HOME/storages/dsh-slate/v3/rules/`，绝不写入项目目录；禁止正则表达式与不安全通配符；规则文件损坏或超限时自动回退上一可用版本并在界面提示。可在项目卡与设置页随时 **撤销** / **恢复**。

**可选规则学习（默认关闭）**

- **关闭时 0 模型调用。** 设置页 **插件 → Slate** 新增 **规则学习** 卡片，默认关闭；关闭时不调用任何模型。
- **会话外整理，严格脱敏与预算封顶。** 开启后，Slate 在会话外使用 DSH 默认模型整理历史提醒与你的反馈（标记 `dsh-slate/rule-learning`、不带 `sessionId`、不挂载工具），不改动任何会话内请求或前缀缓存；输入排除 `request/context` 与 `system/message`，先脱敏绝对路径与密钥再截断，并受单次输入/输出与月度 token 上限约束。支持按「每天 / 每 3 天 / 每周 / 仅手动」运行，或点 **现在整理** 立即执行。
- **回放安全门禁与双轨落地。** 回放判定区分硬正例（重跑确实抓到失败或修好失败）与中性重跑，避免误报锁死无法消除。通过安全门禁的项目级局部规则可自动写入，高影响或单样本候选归入 **待采纳建议** 供一键 **采纳** / **忽略**；提供 **先不用学到的规则** 暂停开关、撤销后 30 天冷静期，以及可复制的开发者问题单摘要。

**可选与 DSH-Mem0 `mem0Recall` v1 联动**

- **可独立运行，也可与 DSH-Mem0 联动。** 不装 DSH-Mem0 时规则学习同样完整可用。安装了提供 `mem0Recall` v1 的 DSH-Mem0 时，整理阶段可只读召回脱敏后的项目记忆作为辅助背景，同时严格过滤 `slate` / `slate-learning` 来源条目、且学习请求不回流写入 Mem0（0 自我循环）；仅凭记忆得到的线索只进入待采纳建议，不自动写入。

#### 怎么验证的

- 在 `plugin/` 里跑 `npm run verify`：574 项测试（46 个测试套件）全部通过，499 条中英双语词条对齐，全部静态反回归门禁通过。
- Playwright 浏览器界面验收：`npm run test:ui-stress`（72/72，中英 × 浅深色 4 组）与 `node scripts/dock-ui-test.mjs`（32/32）全过，0 浏览器报错。
- 隔离实机 E2E（`scripts/e2e-02x-general-learning.mjs`），在临时 `DSH_HOME` 下接入真实模型与 DSH-Mem0 `mem0Recall` v1：5/5 场景全过（通用任务工作区 0 代码误报、代码仓非代码产出与「这条不对」快捷规则及撤销/恢复、真实会话外规则学习 0 路径/密钥泄露、Mem0 `mem0Recall` v1 召回过滤与 0 自我循环、浅深色截图复核），真实 DSH profile 逐字节未动。

#### 包含的 PR

#32 发版 0.2.5：通用任务模式、声明式规则层与可选规则自学习

### v0.2.4 — 2026-12-06

修复「测试其实已经通过，会话却一直显示失败」的问题。这一版只有这一处修复，来自 PR #30。

#### 从 0.2.3 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. 不用做别的。会话、提醒和设置都保持原样。

#### 之前的问题

模型常把测试写成 `npm test; echo "EXIT: $?"`，让退出码打印在最后一行。Slate 以前只在输出的最末尾找这一行。只要它后面还有别的内容，比如 npm 的更新提示、DSH 在错误输出前加的分隔行，或者 DSH 截短长输出时加的说明，Slate 就找不到它，判断不了测试是否通过，于是测试明明过了，会话还一直停在「测试又失败」。

#### 你能看到的变化

- **测试通过就算通过。** 即使后面跟着 npm 提示、错误输出分隔行或截短说明，或者这一行和 DSH 自己的 `[exit code: 0]` 长得一样，Slate 也能找到打印的退出码（`EXIT: $?`、`[exit: $?]`、`exit=$?`、`[exit code: ${PIPESTATUS[0]}]` 等）。测试一通过，会话就离开「测试又失败」。
- **被截短的失败输出仍算失败。**
- **不会靠猜算通过。** 打印的这一行没出现时，仍不算通过。

#### 怎么验证的

- 在 `plugin/` 里跑 `npm run verify`：522 项全部通过，上面每种输出都加了用例。
- 在 DSH 里实机复验（由 Codex 操作，用单独的测试 profile）：测试的退出码后面跟着 npm 提示的会话，如预期从失败变为通过。

#### 包含的 PR

#30 读出后面跟着 npm 提示的回显退出码 · #31 release 0.2.4

### v0.2.3 — 2026-12-06

Slate 显示给你和发给模型的内容里，不再出现宿主的临时文件路径。现在可以在 Slate 提醒记录里查看某次验证的命令输出，早几轮的也能看，DSH 重启后也一样。

#### 从 0.2.2 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **已保存的验证摘要会重建一次。** 旧版本保存的摘要里可能还有临时路径，升级后 Slate 会从会话日志重建一次。

#### 有什么变化

**临时路径已隐去**

- **Slate 不再显示宿主的临时文件路径。** DSH 截断较长的工具结果时，会在最后一行写上临时文件路径（`(Omitted N bytes. Full formatted result stored at: /var/folders/…)`）。现在 Slate 保留省略的字节数，把路径换成 `[host temp file]`，验证记录摘要、「查看输出」、两种修复（新建会话修复、在原会话修复，含悬停预览）和看板第二行都是如此。
- **其他临时路径显示为 `[temp path]`。** 包括 `/tmp/…`、`/var/folders/…`、`%TEMP%\…`、`C:\Users\…\AppData\Local\Temp\…` 等，也包括指向临时目录的 `file://` 链接（比如测试工具打印的出错位置）：整条链接被替换，保留末尾的 `:行:列`。
- **路径隐去时，提示词会说明。** Slate 发给模型的命令（提醒或修复请求里）带有 `[temp path]` 时，提示词会说明路径已隐去，模型改用它实际跑过的命令，不照抄占位。没有占位的提示词不变。
- **会话缓存不再保存绝对路径。** Slate 的会话缓存不再保存工作目录和其他绝对路径；重启后 Slate 重新查找，会话从第一次刷新起就归到原来的项目。

**查看输出**

- **早几轮的输出也能看，DSH 重启后也一样。** 某次验证已不在 Slate 的内存里（比如早几轮的，或重启前的），「查看输出」会到会话日志里找那条命令。输出照样脱敏，最多显示前 64 KiB。
- **Slate 提醒记录里也能查看输出。** 在 Slate 提醒记录里展开一条提醒，每一次提醒那行（「第 N 次」）有「查看输出」，能看到那次提醒所指命令的输出。升级前留下的旧提醒没有这个按钮，不指向某条命令的提醒（比如「没跑测试」）也没有。很长的会话第一次点可能显示「输出已不可用」，再点一次会继续往前找。
- **重启后点得太早，会等着而不是报错。** Slate 还没重新找到这个会话时就点开，面板会一直显示「正在读取输出…」，等 Slate 跟上后再读。超过 30 秒还读不到，才显示「输出已不可用」。
- **每个窗口单独限额。** 到会话日志里查输出按 DSH 窗口分别限额，一个窗口查得多不会挡住别的窗口。被限流时，面板保持「正在读取输出…」，自动重试。

#### 包含的 PR

#27 隐去宿主临时路径、在提醒记录里和重启后查看输出 · #28 release 0.2.3

### v0.2.2 — 2026-12-05

验证失败时，Slate 会在收尾前给模型一次修复机会。会话需要你介入时，可以在项目板上确认该问题，或把处理要求发回原会话。这一版也改进了 Slate 识别实际执行的命令和读取退出码的方式。

#### 从 0.2.1 升级

1. **从插件市场安装：** 插件市场每晚从 npm 同步，更新会在一天内出现。想立即更新，可以卸载 DSH-Slate 后重新安装。其他安装方式照常更新，DSH 提示重启时再重启。
2. **点名准备步骤的提醒不再适用。** 0.2.1 写下的提醒如果点名的是准备步骤而不是命令（`cd`、`pushd`、`set`、`$env:…`、`Set-Location` 等），现在再也等不到回应，升级后在「已处理」里显示「已失效」；会话只因为它带 `↑` 的，一并去掉。
3. **以包装命令为键的提醒也一样。** 0.2.1 以包装命令为键的提醒（`npx vitest`、`sudo`、`time` 等）升级后跟 `cd` 一样显示「已失效」。

#### 有什么变化

**验证失败时**

- **收尾前提醒模型。** 重跑通过后，记录显示「已修复，通过 ✓」。模型没重跑就收尾且提醒未达上限时，记录显示「模型已回复，没重跑」，会话带 ✕ 留在「近期完成」。下一轮同一条验证仍失败时，Slate 可以再提醒。最后一次提醒后仍未修好，会话当轮进入「需介入」。如果 Slate 没能在收尾前提醒模型，失败会直接进入「需介入」。
- **克制档也提醒验证失败。** 档位说明新增「测了没通过」，对应的提醒叫「测试未通过」。
- **反复重试可在收尾前再提醒一次。** 同一条验证本轮已收到「反复重试」且问题仍未解除时，收尾前可再发一次，计入同一个问题的提醒上限。

**「需要确认」里的操作**

- **「知道了」可以清除待处理项。** 交给你的验证失败、报错和带 ↑ 的提醒都可确认。确认后会在「已处理」里留下灰色记录。
- **「在原会话修复」以你的身份发送修复要求。** 消息以「我现在要你把它修好。」开头，附上失败命令或报错。其他带 ↑ 的提醒可用「在原会话处理」。悬停在这两个按钮上可预览消息，点击后发送并打开会话。

**真正执行的命令**

- **按真正执行的命令算。** `cd X && npm test`、`pushd x && pytest`、`set FOO=1 && npm test`、`$env:CI="1"; npm test`、`Set-Location …; npm test` 的 runner 是 `npm test` / `pytest`，不再是 `cd` 或 `set`，提醒里也写它（「反复重试：`npm test` …」）。同一个 `cd` 后面的不同命令不再算一个：`npm test` 失败不会被 `npm run lint` 通过盖掉，两个各失败一次也不算反复重试。
- **包装命令不算 runner。** `sudo npm test`、`time cargo test`、`timeout 300 pytest`、`npx vitest`、`pnpm exec jest` 的 runner 是 `npm test`、`cargo test`、`pytest`、`vitest`、`jest`。
- **以反斜杠结尾的 Windows 路径能正确识别。** `cd "C:\project\" && npm test` 现在能正确识别；0.2.1 可能漏掉它后面的测试失败。
- **读取命令回显的退出码。** 输出末行与末尾的 `echo` 匹配时，Slate 可读取 `; echo "[exit: $?]"` 回显的退出码。管道后用 `echo` 回显 Bash 的 `${PIPESTATUS[N]}` 或 Zsh 的 `$pipestatus[N]` 时，Slate 会记录指定命令的结果。

**不算测试的命令**

- **临时检查脚本失败时不再标未通过。** 只凭文件名猜是检查的脚本（`python check_backup.py`、`node scripts/verify.mjs`、`./check.sh`）通过时照样算验证，能回应「没跑测试」「改后没重测」；失败时不标未通过，也不计入「反复重试」「测试又失败」。真正的测试（`npm test`、`pytest`、`cargo test`、`tests/x.py` 这类测试文件）通过、失败都照旧算。
- **PowerShell 和 cmd 的探测失败一律忽略。** `Test-Path`、`Get-ChildItem`、`Get-Item`、`Get-Content`、`Resolve-Path`、`Select-String` 以及 `Move-Item`、`Rename-Item`、`Remove-Item`、`Copy-Item`、`del`、`robocopy` 等文件操作失败时，跟 `ls`、`mv`、`rm` 一样忽略。
- **写文件和设变量不算验证。** `cat > x.mjs <<'EOF' … EOF`、`cat >> …`、`tee`、`Set-Content` 算文件操作，`SIM=$(node -p …)` 只是赋值，失败时都不留记录。here-document 里的文字是文件内容，写进脚本的 `npm test` 不算命令。同一条命令里写好又执行的脚本（`cat > x.mjs <<'EOF' … EOF` 后接 `node x.mjs`）按临时检查脚本算。

**验证记录**

- **验证记录只列验证。** 会话的「验证记录」和标题下的证据行，不再为失败的探测、临时脚本等非验证命令显示 ✕。
- **证据行显示验证命令。** Slate 去掉开头的 `cd`、`pushd`、`Set-Location` 等目录切换，再缩短命令。例如，`cd /long/path && npm test` 显示为 `npm test`。
- **「没跑测试」只列本轮最后一次验证后又改的文件。** 本轮跑过验证时，项目板和提醒只列那次验证之后改的文件，例如「最后一次验证之后又改了 `cart.js`」；已经验证过的文件不再列出。

#### 其他变化

- 只涉及测试：新增测试文件 `test/failing-intent.test.mjs`（进 `npm test`）。
- 补充验证失败和收件箱操作的端到端与界面测试。AC-22 的对账 CPU 耗时每组跑 5 次取均值，再取 7 组的中位数。Windows CI 的对账 CPU 预算为本地的 3 倍。

#### 包含的 PR

#23 复合命令和临时检查脚本不再误报「测试未通过」 · #25 测试未通过先在当轮提醒、收件箱操作、读取 echo 与 PIPESTATUS 回显的退出码 · #26 release 0.2.2

### v0.2.1 — 2026-12-04

小版本更新。提醒记录里还没处理完的问题，以及「需要确认」里带 `↑` 的行，都多了 **知道了** 按钮。提醒记录更好读，几处名字更直白：底部栏统一写「要你看」，四种提醒改了名。还在等回应的提醒，DSH 重启后会恢复。

#### 从 0.2.0 升级

1. **0.2.0 留下的待回应提醒会转给你。** 0.2.0 写下的待回应记录缺少再提醒所需的信息，升级后直接转给你。你关掉的问题仍然关着。
2. **界面上有几处名字变了。** 底部栏 `{n} 未回应` 改成 `{n} 要你看`。模型没理会的提醒写 `○ 模型未回应`（原来分别是「未回应」和 `✓ 已处理`）。四种提醒改名：测过又改 → 改后没重测；改了没测 → 没跑测试；原地打转 → 反复重试；改了同一文件 → 多个会话改同一文件。

#### 有什么变化

**知道了**

- **点「知道了」，这个问题就不再提醒。** 提醒记录里还没处理完的问题（在等模型、要你看）右侧有 **知道了**，「需要确认」里带 `↑` 的行也有（打开会话 → 知道了 → 开新会话接手）。点了这一行归到「已处理」，写「你已确认 · 18:02」；还在排队的提醒撤下；会话只因为它带 `↑` 时一并去掉，底部栏「要你看」跟着减。同一个问题以后不再提醒，宿主重启后也一样；出现新问题照常从第 1 次提醒。
- **点了马上生效。** 鼠标停在项目板上时列表保持不动，但点 **知道了** 后这一行立刻更新。

**提醒记录**

- **分三层。** 种类和文件名（悬停看完整路径）；状态标签加一句话（实心 `↑ 要你看`、描边 `◷ 在等模型`、灰色 `✓ 已处理` / `✓ 你已确认` / `↩ 你已在会话里回应`）；一行小字写怎么会自动消失，最后是会话名和时间。排序：要你看 → 在等模型 → 「已处理 N」（压紧、变灰）。命令放在等宽小块里，展开的详情放在浅底块里。

**更直白的名字**

- **统一叫「要你看」。** 底部栏 `{n} 未回应` 改成 `{n} 要你看`，提醒记录标题写「N 件要你看 · N 件在等模型」，转给你的会话在会话行和「需要确认」里带 `↑`。
- **统一叫「模型未回应」。** 模型没理会、本轮结束时关掉的提醒，会话行写 `○ 模型未回应`，提醒记录「已处理」组里的灰色标签也写 `○ 模型未回应`（原来分别是「未回应」和 `✓ 已处理`）；回来横幅写「（1 模型未回应）」。
- **四种提醒改名。** 测过又改 → 改后没重测；改了没测 → 没跑测试；原地打转 → 反复重试；改了同一文件 → 多个会话改同一文件。

**什么时候算回应了**

- **回复也算。** 你在会话里发消息，就算回应了你在那里看得到的问题（已转给你的，或提醒已送进对话的），显示「你已在会话里回应 · 17:49」。还在排队、没送到的提醒不算，照常送出。
- **当轮转给你。** 最后一次提醒发出后模型仍然收尾，这一轮就转给你，不再等下一轮。
- **重启后接着管。** 还在等回应的提醒，DSH 重启后（比如装了新版本）会恢复，照常再提醒或转给你。0.2.0 里这种行会一直停在「等回应」，7 天后才过期。

#### 其他变化

- 只涉及测试：`e2e-remind-hot` 测试会关掉模型代理，自己退出。

#### 包含的 PR

#21 知道了、三层提醒记录、种类改名、重启后恢复提醒 · #22 发版 0.2.1

### v0.2.0 — 2026-12-04

整体重写。Slate 不再让模型汇报进度，而是从宿主侧观察会话。只有会话出了问题时才往请求里加一条短提醒，其余时候什么都不加。**请先看「从 0.1.2 升级」。**

#### 从 0.1.2 升级

1. **汇报进度的工具和旧看板已移除。** 移除的有：`project_progress_report` / `project_progress_get` 工具、`dsh-slate:project-progress` 系统提示段、任务 / 检查 / 问题看板、快速初始化、被动「未关联检查」列表和可编辑的项目目标。Slate 不注册工具，不加系统提示段，不往 runtime context 放东西。
2. **目标和验收标准按项目迁移一次，之后不再显示。** 旧文件逐字节不变。0.1.x 的旧记录保存在 `~/.dsh/storages/dsh-slate/projects/`（JSON 文件），0.2.0 不再显示。

#### 有什么变化

**Token 与提醒**

- **没有问题时 0 Token。** 没有提醒要发时，发给模型的请求与不装 Slate 时逐字节相同；Slate 自己从不调用模型。
- **提醒正在工作的模型。** 七种提醒（没跑测试、改后没重测、反复重试、多个会话改同一文件、测试又失败、该写交接了、该勾清单了；按 0.2.1 起的名称），只依据 Slate 观察到的事实：验证记录、文件改动、会话状态和上下文水位。每条是追加在会话末尾的一条消息（约 120 token 以内，开头写明「【Slate 自动提醒，不是用户发的】」），提示词缓存前缀不变；等会话状态变为空闲时才送达。护栏：只说事实；同一原因只提醒一次，最多 2 次（积极档 3 次），之后转给你，出现在「需要确认」里并标 `↑`；每步最多一条插件提醒，避让 DSH-Strata 的提示；不再成立的提醒会被撤下；Slate 从不改文件、不替模型动手。待发的提醒在宿主重启后、会话恢复时补发。
- **提醒强度。** 关闭、克制、标准（默认）、积极，另可按种类自定义。克制、标准、积极三档在模型要结束这一轮、而改了代码没测、改后没重测或（标准起）没勾清单时，先拦下来提醒一次；只有积极档会叫醒已经停下的会话（第一次立刻叫醒，之后至少隔 30 分钟、每次多隔 30 分钟、最长 6 小时，每个会话最多 5 次，都可调，只在积极档显示；你在那个会话里发了消息就重新计数；全局每小时最多 6 次）；有总开关；环境变量 `DSH_SLATE_REMINDERS=off|restrained|standard|active` 覆盖设置。「其他会话出问题时」：只标在项目板、发给那个会话（默认）、开新会话接手（只在你点了「开新会话接手」后才开）。
- **「该写交接了」在交接线触发。** 交接线是该会话 DSH-Strata 自动折叠线提前 5 个百分点（`max(0, autoFoldPct − 0.05)`，取自 `strataBudget` v2 `lines()`）。只用这组折叠线。在 Strata 提供之前，这一项在所有地方都隐藏，也无法开启。

**「项目」Tab**

- **当前项目改为监控台。** 回来摘要 → 带进度清单的项目卡 →「需要确认」标签 → 运行中 → Slate 提醒记录 → 近期完成。提醒记录一个问题一行：种类和涉及的对象、当前状态（等待回应、已处理，或提醒 N 次没回应、转给你），再是会话和每次提醒的时间；「详情」列出每一次提醒。会话行两行，有提醒时第三行显示最新一条；详情里有验证记录与完整输出、改动文件、待办和上下文折叠；鼠标悬停时列表保持不动。「全部」按「需介入 / 运行中 / 近期完成」列出所有项目。
- **进度清单。** 只读，只认复选框，取你指定的文件，或项目根目录 / `docs/` 下的 `MAINTENANCE.md`、`PROGRESS.md`、`SPEC.md`，可只看某一节。显示已勾 / 总数和细进度条、下一项附近的窗口、「展开全部」，未勾条目可「派发新会话」；任一条目可「在此会话中修改」，把关于这一条的开头填进当前会话的输入框，不发送。找不到文件、没有复选框、指定小节没有复选框时，各显示一次提示，附「让模型新建 PROGRESS.md」/「让模型整理成清单」「指定文件」「不再提示」。
- **就地审批与回答。** 「需要确认」里的会话行提供「允许一次」/「拒绝」和提问作答，经 DSH 客户端完成，固定在 DSH 0.2.2-rc.5；其他版本、其他进程里的会话或形状不符时退回「打开会话」。Slate 从不自己应答审批。
- **续跑与接手。** 中断的会话可「续跑」（发一段固定要求，接着做完）；未通过的会话可「新建会话修复」；空闲或已完成的会话可「派发到此会话…」。
- **回来摘要。** 所有窗口不可见 30 分钟后再回来，顶部横幅显示离开时长、完成数（含已验证）、红色的未通过 / 报错、等你处理、清单进度和提醒数。只统计离开期间发生的事，什么都没发生就不显示；回来后你第一次发消息、审批或回答时自动收起，也可点「知道了」。提醒记录分成「你离开后」和「更早」两段。可在设置里关闭。

**底部栏与设置页**

- **底部栏。** 短句新增 `{n} 未回应`（0.2.1 起改为 `{n} 要你看`），新情况显示 8 秒完整句，悬停浮窗带「最近」列表。图标配色：平时前景色，报错或未通过时红色，会话完成后 8 秒冰蓝，从不用黄色。动效 D：运行时扫光、新报错时撞一下、等你处理时节点升起并变空心、完成时轨道延伸；减少动态效果时只变色，空闲时 0 帧。
- **设置页**（插件 → Slate）。「提醒模型」（开关、4 档强度条、自定义、其他会话出问题时）、「项目板」（回来摘要、手动指定的清单文件、恢复清单提示）、「刷新」「底部栏」「联动」。「联动」只显示状态，没有开关：DSH-Strata、DSH-Mem0 各一行，写**已联动**（加粗）、已安装或未安装，后面跟一句话。已联动写明多了什么（Strata `strataBudget` v2 还会提醒写交接）；已安装写明为什么没联动：对方版本比这版 Slate 能读的旧或新、Mem0 关着或不是按项目分区的本地存储、这次没读到（下次刷新再试）。保存后 1 秒内生效，不用重启。

**会话与项目**

- **实时与定时更新。** 本进程内的会话由宿主事件在 1 秒内更新；本机全部会话（包括其他进程和 `dsh headless`）默认每 60 秒依据会话列表、projcache 和多帧 zstd 会话日志核对一次，且只在有窗口可见时进行。状态：运行中、待审批、待回答、报错、测试未通过、中断、已完成、空闲，并防误报。
- **项目。** 与 DSH-Mem0 同一规则归并；worktree 合并；主目录和默认工作区归入「未归属项目」。子代理会话、空白草稿和已归档会话不列出。
- **DSH-Strata 与 DSH-Mem0 均为可选。** 有 Strata 时显示其他会话的上下文用量和折叠主题。Strata 提供每会话折叠线（`strataBudget` v2 `lines()`）时，从该会话的交接线起显示，到 Strata 的强制折叠线（`autoFoldForcePct`）变红；没有时仍是 65% 起显示、75% 起变红。外观不变；项目名与 Mem0 chip 一致。缺插件时不留占位。

#### 其他变化

- 给其他插件和工具：`api/dsh-slate/*` 下的已鉴权 RPC 与 SSE，每个窗口一条连接，相对路径兼容 `/dsh/` 子路径，密钥已遮盖，快照与提醒里不含绝对路径。

#### 包含的 PR

#1–#7 0.2.0 重构系列（规格、退役旧工具与存储 v3、采集引擎、Dock 与设置页、「项目」Tab、验收） · #8 新方向规格 · #9 项目板与进度清单 · #10 Dock 动效、家族配色、设置页卡片 · #11 跨进程锁竞态 · #12 提醒引擎 · #13 收件箱与回来摘要 · #15 集成验收 · #16 README 截图分语言 · #17 去掉「旧版记录」卡片 · #18 #19 亲测小修与跨插件对齐 · #20 发版文档

### v0.1.2 — 兼容 `ops_bash` 证据核验与 Windows 命令匹配

- **自动证据核验支持 `dsh-ops` 工具链**：`extractShellExecutions` 在原有内置 `bash`/`pwsh`/`shell` 基础上纳入 `ops_bash`（及 `ops_pwsh`/`ops_shell`/`powershell`/`cmd`），并支持读取 `script_path` 与 `workdir`。
- **补全 `dsh-ops` 失败与后台标记识别**：`parseShellOutputStatus` 识别 `[cancelled]`、`[signal: ...]`、`[error: ...]`、结构化 `[CODE; effects: ...; retry: ...]`、`[POLICY_DENIED: ...]` / 沙箱拒绝标记及后台升级标记（`[still running after ...ms; moved to background job ...]`），确保中断、报错或策略拒绝绝不会被误判为通过。
- **Windows 引号与路径斜杠兼容匹配**：`findMatchingExecution` 增加引号/斜杠归一化兜底匹配，解决类似带双引号或反斜杠的 Windows 命令（如 `icacls`）因汇报口径差异导致的漏配问题。

### v0.1.1 — 失效会话跳转保护、任务删除与 Windows 兼容修复

- **失效 / 已归档会话跳转保护**：任务标题、「最近通过」、验收记录/待修问题来源按钮与空态历史会话跳转前均先核对实时会话状态；多会话任务主会话缺失时自动回退至同任务其他活跃会话；目标已删除或归档时阻止误跳回「探索未至之境」空主界面并原地展示引导提示，同时标注 `会话已删除` / `会话已归档`。
- **行内二次确认删除任务**：新增 `deleteTask` 领域与 RPC 接口，并在任务操作区提供 `删除任务` → `确认删除` / `取消`，清理旧初始化或已删会话残留的任务卡及其绑定检查项，保留关联问题为工作区级跟进项。
- **Windows 路径与盘符大小写兼容**：修复侧栏顶栏按 `/` 和 `\` 提取项目名称，修复 `collectWorkspaceSessions` 与客户端工作区快照对 Windows 盘符大小写不一致导致的匹配遗漏。
- **轮询恢复与存储队列异常处理**：后台 `getState` 轮询恢复后自动清除瞬时 `Failed to fetch` 提示，同时修复 `store.mutate` 拒绝路径中 `Promise.prototype.finally` 产生的未捕获拒绝隐患。

### v0.1.0 — 首个公开发布候选版

- **工作区隔离与跨进程安全存储**：按 `realpath` 规范化工作区路径隔离落盘至 `${DSH_HOME}/storages/dsh-slate/projects/`，结合进程内串行队列、`O_EXCL` 跨进程文件锁、陈旧锁回收与原子替换写入，多 Web / Headless 会话并发写入不丢更新。
- **权威身份与真实命令证据核对（`project_progress_report`）**：直接从 `exec.agent` 读取真实 `sessionId` 与工作区路径，不提供可伪造入参；声称 `passed` 必须匹配本会话真实的 `tool/call` 与 `tool/result` 执行记录（`exitCode === 0`），否则降级为 `todo` 或覆写为 `failed`。同一任务下后续实测通过后，自动清理早期遗留的 `todo` 占位与已解决的旧 `failed` 检查；同会话 TDD 由红转绿改名自动复用未验收任务；人工确认「验收通过」后清除顶部优先告警并诚实保留历史检查记录。
- **日常会话主动汇报（`systemPrompt.section`）**：条件注入 `dsh-slate:project-progress` 引导段。
- **0 token 工作区线索与可控「快速初始化」**：空项目零消耗读取本地 Git 状态与全宽纵向可展开的真实历史会话列表（过滤已归档、空白草稿、失效与子代理会话），支持一键触发受控初始化新会话。
- **手动覆盖保护与跨会话保持**：手动修改项目目标、验收标准或任务预估/优先级/交付物后不被会话报告静默覆写，随时支持「恢复会话汇报」；点击历史会话或任务直接跳转来源真实会话并保持右侧栏打开。
- **DSH 原生石墨单色界面、双主题图标与双语插件详情**：全量跟随 `--dsw-*` 变量、收敛 `16px` 目标标题、保留约 `420px` 初始宽度且不覆写用户拖动宽度，随深/浅色模式自动切换 `16px` 矿石板岩 Tab 图标，并在插件页提供精简中英说明。
