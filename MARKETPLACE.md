# Marketplace Handoff

This document is the release & DSH Marketplace submission checklist for **DSH-Slate**.

## Package

- npm package name: `@lightcheng/dsh-slate` (<https://www.npmjs.com/package/@lightcheng/dsh-slate>)
- Publishable root: `plugin/` (`private: false`)
- Latest version target: `0.3.1` (published npm baseline `0.3.0`, see `plugin/package.json`)
- License: `MIT` ([LICENSE](LICENSE))
- Keywords include `dsh-plugin`
- `dsh.bundle.patch` points to `./cordis.patch.yml` (`name: '@lightcheng/dsh-slate'`)

## Publishing Checklist (npm + GitHub Release — Live via OIDC)

1. **Public GitHub repository**: <https://github.com/light-cheng/DSH-Slate>
   - Topics: `dsh-plugin`, `dsh`, `deepseek`, `session-status`, `sidebar`; default branch `main`.
2. **npm Trusted Publisher (OIDC)** configured on [npmjs.com](https://www.npmjs.com/) for `@lightcheng/dsh-slate`:
   - **Organization / Owner**: `light-cheng`
   - **Repository**: `DSH-Slate`
   - **Workflow filename**: `release.yml`
   - **Environment**: *(empty)*
3. **Verify before tagging a new release**:
   ```sh
   cd plugin
   npm run verify
   npm pack --dry-run
   ```
4. **Push & publish GitHub Release**:
   - Update `plugin/package.json` `version`, `RELEASE.md`, and `plugin/RELEASE.md`, and merge them into `main` through a release PR (no direct pushes to `main`).
   - Publish a GitHub Release tagged `vX.Y.Z` matching `plugin/package.json`'s `version`.
   - `.github/workflows/release.yml` verifies `TAG#v == version`, runs `npm run verify` inside `plugin/`, and executes `npm publish --access public --tag latest` with automatic provenance via OIDC (`v0.1.0`–`v0.2.8` already published; `v0.2.9` pending release).

## awesome-dsh-plugin Submission

The entry `data/plugins/light-cheng__DSH-Slate--plugin.yml` was added in [awesome-dsh-plugin/awesome-dsh-plugin#17699](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/17699) (0.1.x). The update [awesome-dsh-plugin/awesome-dsh-plugin#21162](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/21162) is still open, so the entry merged upstream still carries the 0.1.x description and the name `light-cheng/DSH-Slate#plugin`. Recommended entry text updated for `0.3.0`:

```yaml
url: https://github.com/light-cheng/DSH-Slate/tree/main/plugin
name: light-cheng/DSH-Slate
category: workflow
description:
  en: "Per-project Spec, Context, Decision, and Progress documents with quiet first-turn handoffs and a 4-tab status overlay next to the composer for DeepSeek Harness. Keeps managed docs out of workspace files by default, or syncs repo docs/ via a guided 5-step setup wizard with external-edit conflict protection. Process reminders default to off in 0.3.x; pairs optionally with DSH-Strata (compact timing and read-only archive links) and DSH-Mem0 (shared project context, superseded decision sync, and cross-project rule promotion)."
  zh: "为 DeepSeek Harness 提供按项目维护的 Spec、Context、Decision、Progress 文档、安静开场交接与输入框旁 4 Tab 状态浮窗。默认内部托管不污染工作区文件，也可通过 5 步建档向导按需同步进仓库 docs/ 并保护外部手改不覆盖。0.3.x 过程提醒默认关闭，可按需与 DSH-Strata（折叠协调与只读归档链接）、DSH-Mem0（共享项目背景、决策作废同步与跨项目规则升级）联动。"
icon: https://raw.githubusercontent.com/light-cheng/DSH-Slate/main/plugin/icon.png
```

Notes verified against `dshmarket` and `awesome-dsh-plugin`:
- Using `/tree/main/plugin` in `url` sets `subpath = "plugin"` (filename slug `light-cheng__DSH-Slate--plugin.yml`) so `dshmarket` resolves `plugin/package.json`, `plugin/screenshots.json`, and `repository.directory = "plugin"`.
- `screenshots.json` is kept in sync at both repository root (`plugin/assets/screenshots/...`) and `plugin/screenshots.json` (`assets/screenshots/...`) with 6 PNGs (`<= MAX_SCREENSHOTS = 6`), all from the English UI: 4-tab overlay Overview (light and dark), Docs tab (edit mode, diff/quote, and `docs/` setup entry), status-bar icon states, reminder level bar, and **Rule learning** settings card (off by default, 0 model calls). Refreshed for 0.3.0 from neutral test fixtures. The README shows 12 screenshots per language (the English README only `-en-` shots, the Chinese README only `-zh-` shots, same scenes in the same order); `npm run verify` checks this.
- Because npm publishing ships `@lightcheng/dsh-slate`, users can install directly via `dsh plugin --profile desktop add @lightcheng/dsh-slate` or from DSH Plugin Marketplace.
