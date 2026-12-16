# DSH Slate

Slate watches the sessions on this machine, manages per-project docs (`Spec`, `Context`, `Decision`, `Progress`) in internal storage by default or optionally inside repo `docs/` via a 5-step setup wizard, and quietly passes a compact brief when a new session begins. Click the Slate icon in the status bar to open the 4-tab overlay.

- **Quiet first-turn handoff:** When a new session starts in a project, Slate appends one brief note (at most 800 characters, clearly marked as auto-handoff) and shows a 4-second light toast next to the status bar icon. When you return after more than 24 hours, Slate auto-fills recent progress and lets you sync it back in one click.
- **Quiet by default:** Slate registers only two lightweight project-doc write tools (`slate_propose`, `slate_record`) and adds nothing to the system prompt or conversation unless needed. When **Remind the model** is turned on and a working session hits an issue Slate can see (code changed after tests passed, no check run, repeated failures, parallel edits), it adds one short reminder and hands repeated items to you.
- **4-tab status bar overlay (Overview / Docs / Rules / Links):**
  - **Overview:** items needing confirmation (pending doc edits, parallel file conflicts, unsynced handoff backfills), recent handoffs with read-only Strata archive links, and quick jumps.
  - **Docs:** switch edit autonomy (`Auto` / `Default` / `Ask every time`), optionally run the 5-step `docs/` setup wizard, acknowledge external file edits, inspect diffs (`old → new`) & user quotes, undo edits safely, or open the full-doc preview modal.
  - **Rules:** review recent reminders & handoffs, resend once, persistently mute/restore entries, add/toggle/delete project rules (synced with `docs/RULES.md` in `docs/` mode), optionally learn correction rules via decision model, and confirm promoting recurring rules to **DSH-Mem0**.
  - **Links:** live coordination contracts (`strataBudget` v2, `strataArchive` v1, `mem0Context` v1, `mem0Sync` v1) and sync counts with DSH-Strata and DSH-Mem0.
- **Process reminders (off by default in 0.3.x):** Toggle *Remind the model* below to turn reminders on (Off, Light, Standard, Active, or Custom) or override with `DSH_SLATE_REMINDERS=off`.
- **Status bar:** a short status next to the composer, for example `1 to approve`; the icon turns red on errors and failing checks that need your attention, ice blue when a session finishes, and never yellow.
- **Upgrading from 0.1.x:** 0.1.x records are kept in `~/.dsh/storages/dsh-slate/projects/` (JSON files).

Settings are below on this page and apply without a restart. Source, issues and release notes: https://github.com/light-cheng/DSH-Slate
