# Marketplace Handoff

Package metadata for DSH Marketplace & npm publishing:

- npm package name: `@lightcheng/dsh-slate` (<https://www.npmjs.com/package/@lightcheng/dsh-slate>)
- Version: see [package.json](https://github.com/light-cheng/DSH-Slate/blob/main/plugin/package.json) (release target `0.3.0`; latest published `0.2.9`)
- Marketplace submission PR: <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/21162> (entry `light-cheng/DSH-Slate`; updated `0.2.5` description in the repository root `MARKETPLACE.md`)
- `private: false`, `license: "MIT"`, `publishConfig.access: "public"`
- `dsh.bundle.patch`: `./cordis.patch.yml` (`name: '@lightcheng/dsh-slate'`)
- `icon`: `./icon.png` (S1 scale-track icon, rendered from `./icon.svg`; dark & light variants in `./assets/`)
- `screenshots.json`: 6 PNG screenshots under `assets/screenshots/` (refreshed for 0.3.0 from neutral test fixtures; English UI: 4-tab overlay Overview in light and dark, Docs tab with diff/quote & `docs/` setup entry, status-bar icon states, reminder level bar, and Rule learning settings card)

## Recent versions

- **0.3.0:** Pivots to project documents (`Spec`, `Context`, `Decision`, `Progress`) with quiet first-turn handoffs (`<= 800` chars) and 4-second status-bar toast, replaces the right-sidebar panel with the 4-tab status overlay (`Overview` / `Docs` / `Rules` / `Links`), adds optional repo `docs/` mode (`docs/.slate.json`, 5-step token-guarded `slate_init` wizard, external-edit conflict detection, handwritten-section preservation), two-source rule learning + persistent mute + rule deletion + Mem0 cross-project promotion, read-only Strata archive inspection & `strata/fold-landed` links, DSH `0.3.x` `pendingInteractions` inbox compatibility, and refreshed 0.3.0 overlay/toast/modal screenshots.
- **0.2.9:** Adds the floating settings save bar (aligned with DSH-Mem0 and DSH-Strata) with updated bilingual light/dark screenshots, hardens data safety (never overwrites unreadable rules/project files, checkpointed exact rule revert, wider secret redaction, HTTPS-only remote custom decision endpoints), adds reminder persistence backoff retries, single-flight click guards, dynamic prompt code fences, and learning lock heartbeat/eviction, removes dead passive observer code, and upgrades sibling-plugin forward compatibility (`family.js` + `compat` + `trio-contract` CI).
- **0.2.8:** Upgrades the **Let DSH help set up a decision model** settings flow with a confirmation dialog (workspace picker, provider-grouped model selector defaulting to and applying DSH's current default model during session creation then restoring it, prompt preview, **Copy prompt** fallback when session creation is unavailable or fails, and debounced auto re-detection on settings page focus), and refreshes bilingual light/dark settings screenshots in README and plugin docs (updated decision-model recommendation card, v2 plain-language "What Slate learned", and new assist-dialog screenshots).
- **0.2.7:** Hardens opt-in **Rule learning** (120s timeout, tuned batch size, graceful partial completion under remaining output budget `< 4000`, v2 plain-language "What Slate learned" UI, same-scope subsumption dedup & built-in filtering), expands built-in file/directory classification, 2025–2026 toolchains, read-only probes, and project manifests, and adds an optional decision-model classifier engine (`auto` / `default` / `custom`, OpenAI-compatible & System One endpoints, calibrated 3-tier routing, safe fallback) with a 3-state settings card.
- **0.2.6:** Rule learning adapts to reasoning models (prefers lowest/disabled reasoning effort, raises default per-run output cap from `4000` to `16000`, includes prompt cache read/write tokens in input accounting), propagates structured bilingual error messages, scopes **What Slate learned** strictly to learned rules, and relaxes the Windows CI cold-start test budget.
- **0.2.5:** General-task vs. code project mode, non-code artifact defaults and language-scoped checkers, declarative rules with one-click **This is wrong** quick rules, optional out-of-session **Rule learning** (off by default, 0 tokens when off), and optional DSH-Mem0 `mem0Recall` v1 linkage.
- **0.2.4:** A test that passed is now recorded as passed when npm notices or DSH's notes follow the exit code the model printed, so the session no longer stays at “Test failed again”.
- **0.2.3:** Host temp-file paths are hidden everywhere Slate shows or sends them. **View output** works from the Slate reminder log and for earlier turns, also after DSH restarts.
- **0.2.2:** Slate reminds the model about failed checks in the same turn and asks you to step in if the failure stays unresolved. Use **Fix in this session** to follow up from the board.
- **0.2.1:** **Got it** for open reminders, a clearer reminder log, plainer names, and waiting reminders restored after DSH restarts.

See the repository root [MARKETPLACE.md](https://github.com/light-cheng/DSH-Slate/blob/main/MARKETPLACE.md) for the OIDC Trusted Publishing setup and `awesome-dsh-plugin` submission manifest (`light-cheng__DSH-Slate--plugin.yml`).
