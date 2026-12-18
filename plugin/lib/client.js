window.__ModuleLoader__.load({
  id: "@lightcheng/dsh-slate",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    const STYLE_CSS = "/* DSH-Slate styles: settings page, status bar overlay (project ledger, recap capsule, fold detail,\n   search, new chat with progress), handoff toast and full-doc modal.\n   Host variable names as DSH 0.2.2-rc.5 defines them (same as DSH-Strata / DSH-Mem0):\n   --dsw-alias-state-error-primary, --dsw-alias-state-warn-primary, --dsw-alias-label-dimmed.\n   verify.mjs rejects any --dsw-* name the host does not define.\n   Graphite only: DSH host tokens with grey fallbacks. No green, no blue (gate X5),\n   no forced mid-word breaks (X6), no progress bars (X7) except the checklist's\n   2px `.slate-ck-bar` (SPEC §2.12.3). Red / yellow only through\n   --dsw-alias-state-error-primary / --dsw-alias-state-warn-primary. */\n\n.slate-root {\n  box-sizing: border-box;\n  display: flex;\n  flex-direction: column;\n  height: 100%;\n  min-height: 0;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, \"PingFang SC\", sans-serif);\n  font-size: 14px;\n  line-height: 1.45;\n  overflow-wrap: anywhere;\n  word-break: normal;\n}\n\n.slate-root *,\n.slate-root *::before,\n.slate-root *::after {\n  box-sizing: border-box;\n}\n\n.slate-root button {\n  font-family: inherit;\n}\n\n.slate-root :focus-visible {\n  outline: 2px solid var(--dsw-alias-border-l3, #9a9a9a);\n  outline-offset: -2px;\n}\n\n/* The only bar allowed in the plugin (X7 whitelist): 2px, checkbox counts only. */\n.slate-ck-bar {\n  flex: 1 1 0;\n  min-width: 40px;\n  height: 2px;\n  border-radius: 1px;\n  background: var(--dsw-alias-border-l2, #dcdcdc);\n  overflow: hidden;\n}\n\n.slate-ck-bar > i {\n  display: block;\n  height: 100%;\n  border-radius: 1px;\n  background: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n/* Settings page: 边聊边记 card, 决策模型 item (graphite only) */\n\n.slate-decision {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  padding: 10px 12px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  min-width: 0;\n  max-width: 100%;\n  box-sizing: border-box;\n}\n\n.slate-decision-row {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n  min-width: 0;\n}\n\n/* Address and model ID share one row (wrapping when narrow); the API key takes a row of its own. */\n.slate-decision-grid {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-decision-field {\n  display: flex;\n  flex-direction: column;\n  flex: 1 1 200px;\n  gap: 4px;\n  min-width: 0;\n}\n\n.slate-decision-full {\n  flex-basis: 100%;\n}\n\n.slate-decision-input {\n  width: 100%;\n  box-sizing: border-box;\n  padding: 5px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 12px;\n}\n\n.slate-decision-using {\n  font-size: 12px;\n  line-height: 17px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  overflow-wrap: anywhere;\n}\n\n.slate-decision-btn {\n  font-size: 12px;\n  padding: 4px 10px;\n}\n\n/* Settings page: dot of the floating save bar (layout in dock.css), colours as DSH-Mem0's .mem0-dot. */\n.slate-savebar-dot {\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n  flex: none;\n  background: var(--dsw-alias-state-success-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-success-tertiary);\n}\n.slate-savebar-dot[data-tone=\"warn\"] {\n  background: var(--dsw-alias-state-warn-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-warn-tertiary);\n}\n.slate-savebar-dot[data-tone=\"error\"] {\n  background: var(--dsw-alias-state-error-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-warn-tertiary);\n}\n\n/* ---- 0.3.0 M1 Status bar 4-tab overlay, 4s handoff toast, and full-doc modal ---- */\n\n.slate-dock-wrap[data-overlay-open=\"true\"] .slate-dock-card {\n  display: none;\n}\n\n/* ---- 0.3.2: v3 Single-Layer Invisible Project Ledger, Recap Capsule, Strata Drawer & Copy Summary ---- */\n\n.sl-v3-pop,\n.sl-v3-recap-cap {\n  --sl-bg-surface: var(--dsw-alias-bg-layer-1, #ffffff);\n  --sl-bg-subtle: var(--dsw-alias-bg-layer-2, #f4f4f5);\n  --sl-bg-hover: var(--dsw-alias-bg-layer-3, #efeff1);\n  --sl-bg-mask: var(--dsw-alias-bg-mask-1, rgba(18, 18, 20, 0.36));\n  --sl-text-1: var(--dsw-alias-label-primary, #18181b);\n  --sl-text-2: var(--dsw-alias-label-secondary, #52525b);\n  --sl-text-3: var(--dsw-alias-label-tertiary, #8c8c96);\n  --sl-line-1: var(--dsw-alias-border-l1, rgba(24, 24, 27, 0.07));\n  --sl-line-2: var(--dsw-alias-border-l2, rgba(24, 24, 27, 0.12));\n  --sl-pri-bg: var(--dsw-alias-label-primary, #18181b);\n  --sl-pri-fg: var(--dsw-alias-bg-layer-1, #ffffff);\n  --sl-red: var(--dsw-alias-state-error-primary, #d14343);\n  --sl-red-soft: rgba(209, 67, 67, 0.1);\n  --sl-shadow-sm: 0 1px 4px rgba(0, 0, 0, 0.04);\n  --sl-shadow-pop: 0 14px 40px rgba(0, 0, 0, 0.11), 0 2px 8px rgba(0, 0, 0, 0.05);\n  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Hiragino Sans GB\", \"Microsoft YaHei\", sans-serif);\n  font-size: 13px;\n  line-height: 1.5;\n  color: var(--sl-text-1);\n  box-sizing: border-box;\n  overflow-wrap: anywhere;\n  word-break: normal;\n}\n\nbody[data-ds-dark-theme] .sl-v3-pop,\nbody[data-ds-dark-theme] .sl-v3-recap-cap {\n  --sl-bg-surface: var(--dsw-alias-bg-layer-1, #1c1c1f);\n  --sl-bg-subtle: var(--dsw-alias-bg-layer-2, #242428);\n  --sl-bg-hover: var(--dsw-alias-bg-layer-3, #2b2b30);\n  --sl-bg-mask: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.6));\n  --sl-text-1: var(--dsw-alias-label-primary, #ececf0);\n  --sl-text-2: var(--dsw-alias-label-secondary, #a1a1aa);\n  --sl-text-3: var(--dsw-alias-label-tertiary, #71717a);\n  --sl-line-1: var(--dsw-alias-border-l1, rgba(255, 255, 255, 0.07));\n  --sl-line-2: var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.13));\n  --sl-pri-bg: var(--dsw-alias-label-primary, #ececf0);\n  --sl-pri-fg: var(--dsw-alias-bg-layer-1, #141416);\n  --sl-red: var(--dsw-alias-state-error-primary, #ef6b6b);\n  --sl-red-soft: rgba(239, 107, 107, 0.14);\n  --sl-shadow-sm: 0 1px 4px rgba(0, 0, 0, 0.25);\n  --sl-shadow-pop: 0 18px 48px rgba(0, 0, 0, 0.5), 0 2px 10px rgba(0, 0, 0, 0.25);\n}\n\n.sl-v3-pop *,\n.sl-v3-recap-cap * {\n  box-sizing: border-box;\n}\n\n.sl-v3-pop button,\n.sl-v3-pop input,\n.sl-v3-pop select,\n.sl-v3-recap-cap button {\n  font-family: inherit;\n}\n\n.sl-v3-pop :focus-visible,\n.sl-v3-recap-cap :focus-visible {\n  outline: 2px solid var(--dsw-alias-border-l3, #9a9a9a);\n  outline-offset: -2px;\n}\n\n.sl-v3-pop {\n  position: fixed;\n  z-index: 1120;\n  width: min(490px, calc(100vw - 24px));\n  max-height: min(525px, calc(100vh - 140px));\n  display: flex;\n  flex-direction: column;\n  background: var(--sl-bg-surface);\n  border: 1px solid var(--sl-line-2);\n  border-radius: 14px;\n  box-shadow: var(--sl-shadow-pop);\n  overflow: hidden;\n}\n\n.sl-v3-pop-top {\n  flex: none;\n  min-height: 44px;\n  padding: 4px 12px 4px 14px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  border-bottom: 1px solid var(--sl-line-1);\n}\n\n.sl-v3-proj-select {\n  appearance: none;\n  -webkit-appearance: none;\n  max-width: 260px;\n  min-width: 0;\n  border: 0;\n  background: transparent;\n  color: var(--sl-text-1);\n  font-size: 13.5px;\n  font-weight: 600;\n  padding: 4px 20px 4px 4px;\n  border-radius: 6px;\n  cursor: pointer;\n  outline: none;\n  text-overflow: ellipsis;\n  background-image: linear-gradient(45deg, transparent 50%, var(--sl-text-3) 50%),\n    linear-gradient(135deg, var(--sl-text-3) 50%, transparent 50%);\n  background-position: calc(100% - 10px) 52%, calc(100% - 5px) 52%;\n  background-size: 5px 5px, 5px 5px;\n  background-repeat: no-repeat;\n}\n\n.sl-v3-proj-select:hover,\n.sl-v3-proj-select:focus-visible {\n  background-color: var(--sl-bg-subtle);\n}\n\n.sl-v3-pop-top-right {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  flex: none;\n}\n\n.sl-v3-ghost-btn {\n  border: 0;\n  background: transparent;\n  color: var(--sl-text-2);\n  font-size: 12px;\n  font-weight: 500;\n  padding: 4px 9px;\n  border-radius: 6px;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-v3-ghost-btn:hover {\n  background: var(--sl-bg-subtle);\n  color: var(--sl-text-1);\n}\n\n.sl-v3-close-x {\n  border: 0;\n  background: transparent;\n  color: var(--sl-text-3);\n  font-size: 16px;\n  line-height: 1;\n  width: 26px;\n  height: 26px;\n  border-radius: 6px;\n  cursor: pointer;\n  display: inline-grid;\n  place-items: center;\n}\n\n.sl-v3-close-x:hover {\n  background: var(--sl-bg-subtle);\n  color: var(--sl-text-1);\n}\n\n.sl-v3-jump-strip {\n  flex: none;\n  padding: 8px 14px;\n  background: var(--sl-bg-subtle);\n  border-bottom: 1px solid var(--sl-line-1);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  font-size: 12px;\n  color: var(--sl-text-1);\n}\n\n.sl-v3-jump-left {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  min-width: 0;\n}\n\n.sl-v3-jump-dot,\n.sl-v3-recap-dot {\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: var(--sl-pri-bg);\n  flex: none;\n}\n\n.sl-v3-mini-btn {\n  border: 1px solid var(--sl-line-2);\n  background: var(--sl-bg-surface);\n  color: var(--sl-text-1);\n  border-radius: 6px;\n  padding: 3px 9px;\n  font-size: 11.5px;\n  font-weight: 500;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-v3-mini-btn:hover {\n  background: var(--sl-bg-hover);\n}\n\n.sl-v3-mini-btn.is-pri {\n  background: var(--sl-pri-bg);\n  border-color: var(--sl-pri-bg);\n  color: var(--sl-pri-fg);\n}\n\n.sl-v3-mini-btn:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sl-v3-pop-body {\n  flex: 1;\n  min-height: 0;\n  overflow-y: auto;\n  padding: 11px 16px 12px;\n  display: flex;\n  flex-direction: column;\n  gap: 13px;\n}\n\n.sl-v3-sec {\n  display: flex;\n  flex-direction: column;\n}\n\n.sl-v3-sec-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  margin-bottom: 5px;\n}\n\n.sl-v3-sec-title {\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--sl-text-3);\n}\n\n.sl-v3-sec-action {\n  border: 0;\n  background: transparent;\n  padding: 0;\n  font-size: 11.5px;\n  color: var(--sl-text-2);\n  cursor: pointer;\n}\n\n.sl-v3-sec-action:hover {\n  color: var(--sl-text-1);\n  text-decoration: underline;\n}\n\n.sl-v3-recap-box {\n  padding: 8px 11px;\n  border-radius: 8px;\n  background: var(--sl-bg-subtle);\n  font-size: 12.5px;\n  line-height: 1.55;\n  color: var(--sl-text-1);\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n\n.sl-v3-recap-muted {\n  font-size: 12px;\n  color: var(--sl-text-2);\n}\n\n.sl-v3-mem-row {\n  position: relative;\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-height: 33px;\n  padding: 4px 4px 4px 6px;\n  border-bottom: 1px solid var(--sl-line-1);\n  border-radius: 5px;\n  transition: background 0.12s ease;\n}\n\n.sl-v3-mem-row:hover,\n.sl-v3-mem-row:focus-within {\n  background: var(--sl-bg-subtle);\n}\n\n.sl-v3-mem-dot {\n  width: 5px;\n  height: 5px;\n  border-radius: 50%;\n  flex: none;\n  background: transparent;\n}\n\n.sl-v3-mem-row.is-veto .sl-v3-mem-dot {\n  background: var(--sl-red);\n}\n\n.sl-v3-mem-text {\n  flex: 1;\n  min-width: 0;\n  font-size: 12.5px;\n  color: var(--sl-text-1);\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.sl-v3-mem-global-tag {\n  flex: none;\n  font-size: 11px;\n  color: var(--sl-text-3);\n  white-space: nowrap;\n}\n\n.sl-v3-mem-row:hover .sl-v3-mem-global-tag,\n.sl-v3-mem-row:focus-within .sl-v3-mem-global-tag {\n  display: none;\n}\n\n.sl-v3-mem-acts {\n  display: none;\n  align-items: center;\n  gap: 4px;\n  flex: none;\n}\n\n.sl-v3-mem-row:hover .sl-v3-mem-acts,\n.sl-v3-mem-row:focus-within .sl-v3-mem-acts {\n  display: inline-flex;\n}\n\n@media (hover: none) {\n  .sl-v3-mem-acts {\n    display: inline-flex;\n  }\n  .sl-v3-mem-global-tag {\n    display: none;\n  }\n}\n\n.sl-v3-row-act {\n  border: 0;\n  background: transparent;\n  padding: 2px 5px;\n  font-size: 11px;\n  color: var(--sl-text-2);\n  cursor: pointer;\n  border-radius: 4px;\n  white-space: nowrap;\n}\n\n.sl-v3-row-act:hover {\n  background: var(--sl-bg-surface);\n  color: var(--sl-text-1);\n}\n\n.sl-v3-row-del {\n  border: 0;\n  background: transparent;\n  padding: 0 5px;\n  font-size: 14px;\n  line-height: 1;\n  color: var(--sl-text-3);\n  cursor: pointer;\n  border-radius: 4px;\n}\n\n.sl-v3-row-del:hover {\n  color: var(--sl-red);\n  background: var(--sl-red-soft);\n}\n\n.sl-v3-add-form {\n  margin-top: 6px;\n}\n\n.sl-v3-add-input {\n  width: 100%;\n  border: 0;\n  background: var(--sl-bg-subtle);\n  color: var(--sl-text-1);\n  border-radius: 7px;\n  padding: 6px 10px;\n  font-size: 12px;\n  outline: none;\n}\n\n.sl-v3-add-input::placeholder {\n  color: var(--sl-text-3);\n}\n\n.sl-v3-add-input:focus {\n  background: var(--sl-bg-surface);\n  box-shadow: 0 0 0 1px var(--sl-line-2);\n}\n\n.sl-v3-todo-row {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-height: 30px;\n  padding: 3px 4px;\n  border-bottom: 1px solid var(--sl-line-1);\n  cursor: pointer;\n  font-size: 12.5px;\n  color: var(--sl-text-1);\n}\n\n.sl-v3-todo-row input[type=\"checkbox\"] {\n  margin: 0;\n  accent-color: var(--sl-text-1);\n  cursor: pointer;\n  flex: none;\n}\n\n.sl-v3-todo-row.is-done .sl-v3-todo-text {\n  color: var(--sl-text-3);\n  text-decoration: line-through;\n}\n\n.sl-v3-todo-text {\n  flex: 1 1 auto;\n  min-width: 0;\n}\n\n/* ④ 边聊边记: quiet tags on auto-updated rows, footer switch */\n.sl-v3-auto-tag {\n  flex: none;\n  font-size: 10.5px;\n  line-height: 16px;\n  padding: 0 5px;\n  border-radius: 4px;\n  color: var(--sl-text-2);\n  background: var(--sl-bg-subtle);\n  white-space: nowrap;\n}\n\n.sl-v3-todo-row .sl-v3-row-act {\n  flex: none;\n}\n\n.sl-v3-switch-inline {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  flex: none;\n  font-size: 11.5px;\n  color: var(--sl-text-2);\n  white-space: nowrap;\n}\n\n.sl-v3-pop-foot-text {\n  flex: 1 1 auto;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-v3-toggle-pill:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sl-v3-todo-add-trigger {\n  align-self: flex-start;\n  border: 0;\n  background: transparent;\n  padding: 5px 4px 1px;\n  font-size: 12px;\n  color: var(--sl-text-3);\n  cursor: pointer;\n}\n\n.sl-v3-todo-add-trigger:hover {\n  color: var(--sl-text-1);\n}\n\n.sl-v3-empty-hint {\n  font-size: 12px;\n  color: var(--sl-text-3);\n  padding: 2px 4px;\n}\n\n.sl-v3-undo-strip {\n  flex: none;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 7px 14px;\n  background: var(--sl-pri-bg);\n  color: var(--sl-pri-fg);\n  font-size: 11.5px;\n}\n\n.sl-v3-undo-btn {\n  border: 0;\n  background: transparent;\n  color: inherit;\n  font-size: 11.5px;\n  font-weight: 600;\n  text-decoration: underline;\n  text-underline-offset: 2px;\n  cursor: pointer;\n  flex: none;\n}\n\n.sl-v3-pop-foot {\n  flex: none;\n  min-height: 26px;\n  padding: 2px 14px;\n  border-top: 1px solid var(--sl-line-1);\n  display: flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 10px;\n  font-size: 11px;\n  color: var(--sl-text-3);\n}\n\n/* ---- Recap Capsule (Claude Code style above composer) ---- */\n\n.sl-v3-recap-cap {\n  position: fixed;\n  z-index: 1110;\n  width: min(680px, calc(100vw - 24px));\n  padding: 9px 14px;\n  border-radius: 11px;\n  background: var(--sl-bg-surface);\n  border: 1px solid var(--sl-line-2);\n  box-shadow: var(--sl-shadow-sm);\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 12px;\n  cursor: pointer;\n}\n\n.sl-v3-recap-cap:hover {\n  border-color: var(--sl-text-3);\n}\n\n.sl-v3-recap-main {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n\n.sl-v3-recap-head {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--sl-text-2);\n}\n\n.sl-v3-recap-text {\n  font-size: 12.5px;\n  color: var(--sl-text-1);\n  line-height: 1.5;\n}\n\n.sl-v3-recap-detail {\n  margin-top: 4px;\n  padding-top: 6px;\n  border-top: 1px solid var(--sl-line-1);\n  font-size: 12px;\n  color: var(--sl-text-2);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  flex-wrap: wrap;\n}\n\n/* ---- Inline Strata Fold Detail View ---- */\n\n.sl-v3-back-btn {\n  border: 0;\n  background: transparent;\n  padding: 4px 8px;\n  border-radius: 6px;\n  font-size: 12.5px;\n  font-weight: 600;\n  color: var(--sl-text-1);\n  cursor: pointer;\n}\n\n.sl-v3-back-btn:hover {\n  background: var(--sl-bg-subtle);\n}\n\n.sl-v3-empty-guide {\n  padding: 8px 10px;\n  border-radius: 8px;\n  background: var(--sl-bg-subtle);\n  font-size: 12px;\n  line-height: 1.5;\n  color: var(--sl-text-2);\n}\n\n.sl-v3-fold-layer {\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n}\n\n.sl-v3-fold-topic {\n  font-size: 13px;\n  font-weight: 600;\n  color: var(--sl-text-1);\n}\n\n.sl-v3-fold-raw {\n  max-height: 165px;\n  overflow-y: auto;\n}\n\n.sl-v3-fold-foot {\n  flex: none;\n  padding: 9px 14px;\n  border-top: 1px solid var(--sl-line-1);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 11px;\n  color: var(--sl-text-3);\n}\n\n.sl-v3-fold-foot > span:first-child {\n  flex: 1;\n  min-width: 0;\n}\n\n.sl-v3-strata-meta {\n  font-size: 11.5px;\n  color: var(--sl-text-3);\n}\n\n.sl-v3-strata-card {\n  padding: 11px 13px;\n  border-radius: 9px;\n  background: var(--sl-bg-subtle);\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n  font-size: 12.5px;\n  line-height: 1.55;\n  color: var(--sl-text-1);\n}\n\n.sl-v3-strata-card-title {\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--sl-text-2);\n}\n\n.sl-v3-strata-bullets {\n  margin: 0;\n  padding-left: 16px;\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.sl-v3-raw-pre {\n  margin: 0;\n  padding: 10px 12px;\n  border-radius: 8px;\n  border: 1px solid var(--sl-line-1);\n  background: var(--sl-bg-subtle);\n  font-family: ui-monospace, \"SF Mono\", Menlo, Monaco, Consolas, monospace;\n  font-size: 11.5px;\n  line-height: 1.5;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  color: var(--sl-text-1);\n}\n\n.sl-v3-toggle-pill {\n  position: relative;\n  flex: none;\n  width: 34px;\n  height: 20px;\n  border-radius: 999px;\n  border: 0;\n  background: var(--sl-line-2);\n  padding: 0;\n  cursor: pointer;\n}\n\n.sl-v3-toggle-pill span {\n  position: absolute;\n  top: 3px;\n  left: 3px;\n  width: 14px;\n  height: 14px;\n  border-radius: 50%;\n  background: var(--sl-bg-surface);\n  transition: left 0.14s ease;\n}\n\n.sl-v3-toggle-pill[aria-checked=\"true\"] {\n  background: var(--sl-pri-bg);\n}\n\n.sl-v3-toggle-pill[aria-checked=\"true\"] span {\n  left: 17px;\n  background: var(--sl-pri-fg);\n}\n\n/* ---- 0.3.2 ③ Search this project's history ---- */\n\n.sl-v3-icon-btn {\n  border: 0;\n  background: transparent;\n  font-size: 13px;\n  line-height: 1;\n  width: 26px;\n  height: 26px;\n  border-radius: 6px;\n  cursor: pointer;\n  display: inline-grid;\n  place-items: center;\n}\n\n.sl-v3-icon-btn:hover:not(:disabled) {\n  background: var(--sl-bg-subtle);\n}\n\n.sl-v3-icon-btn:disabled {\n  opacity: 0.4;\n  cursor: default;\n}\n\n.sl-v3-search-input {\n  flex: 1;\n  min-width: 0;\n  border: 1px solid var(--sl-line-1);\n  border-radius: 7px;\n  background: var(--sl-bg-subtle);\n  color: var(--sl-text-1);\n  font: inherit;\n  font-size: 12.5px;\n  padding: 5px 9px;\n  outline: none;\n}\n\n.sl-v3-search-input:focus {\n  border-color: var(--sl-text-3);\n}\n\n.sl-v3-search-esc {\n  font-size: 11px;\n  color: var(--sl-text-3);\n  white-space: nowrap;\n  padding: 0 4px;\n}\n\n.sl-v3-search-list {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.sl-v3-search-row {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  text-align: left;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  padding: 7px 9px;\n  cursor: pointer;\n  color: var(--sl-text-1);\n  font: inherit;\n}\n\n.sl-v3-search-row:hover,\n.sl-v3-search-row:focus-visible {\n  background: var(--sl-bg-subtle);\n}\n\n.sl-v3-search-row-meta {\n  display: flex;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 11px;\n  color: var(--sl-text-3);\n}\n\n.sl-v3-search-type {\n  font-weight: 600;\n}\n\n.sl-v3-search-row-text {\n  font-size: 12.5px;\n  line-height: 1.5;\n}\n\n.sl-v3-search-row.is-stopped .sl-v3-search-row-text,\n.sl-v3-search-row.is-done .sl-v3-search-row-text {\n  color: var(--sl-text-3);\n  text-decoration: line-through;\n}\n\n.sl-v3-search-row-sub {\n  font-size: 11.5px;\n  color: var(--sl-text-2);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-v3-search-detail-text {\n  font-size: 13px;\n}\n\n.sl-v3-search-detail-lines {\n  margin: 0;\n  padding-left: 16px;\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  font-size: 12px;\n  color: var(--sl-text-2);\n}\n\n/* ---- 0.3.2 ① New chat with progress ---- */\n\n.sl-v3-relay-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  margin-top: 6px;\n}\n\n.sl-v3-relay-hint {\n  flex: 1;\n  min-width: 0;\n  font-size: 11.5px;\n  color: var(--sl-text-3);\n}\n\n.sl-v3-relay-hint.is-accent {\n  color: var(--dsw-alias-state-warn-primary);\n}\n\n.sl-v3-relay-card {\n  flex: none;\n  margin: 10px 14px 0;\n  padding: 9px 11px;\n  border-radius: 9px;\n  background: var(--sl-bg-subtle);\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  font-size: 12px;\n  color: var(--sl-text-1);\n}\n\n.sl-v3-relay-card-head {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  font-weight: 600;\n}\n\n.sl-v3-relay-card-sub {\n  font-size: 11.5px;\n  color: var(--sl-text-2);\n  line-height: 1.5;\n}\n\n.sl-v3-relay-card-acts {\n  display: flex;\n  gap: 6px;\n}\n\n/* ---- 0.3.2 ② Synced from a parallel chat (light strip) ---- */\n\n.sl-v3-jump-dot.is-quiet {\n  background: var(--sl-text-3);\n}\n";
    const ICON_DARK_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAACdElEQVR4nOyYO2/TUBTHz7Fj8sAJcRQVOy1DKhClW6WiMrAwMPAYGfgIbMx8A0Y+AisjLIydQBVYYkACFSEBgobWJTiJ82pt34MtwdBHrtM8fBvk32LL95x7z98+554rSzDjSDDjJAJEkwgQTSJANIkA0aSiDL4TZam5V1F8NwMx4spK37fTW9Uq9nl2XAGmaSqpZu8O832ZQbzIvguKxlZMoueriO4gO24KVRYXjTB4EES4dsW2DZ5NZAqJxmcZnzfO/QKGptUYSg4IgiFrXSjntng2CENgWZbaYtkcxIh6Xu3oiJ0ou6EEnGaSRiaa/78TxwURSdt291Zwc4UB+y3LyrpezH6J8oss4lqrVUaP1ghkDcYAwbezUuF1sYj24bFGg7SO77xEwLV/z4hgTwJ8YJTVp/x5OdSIclh3nhGiAhMAiVz0uvd1XT+wPdbqzpPg8vAYF1c6Awt6Pm8NmpNbA9hoX51U8CHhXJQ+u3rkOdC1AS4KebAMHGKvAcbIPYk9MeSegrlfgHrO2+D1/IJJgbTzqZR/c3QhNAd4MDkN74A3JUSwTpRaarSvE+ECjAX7uqnlN24geodHthu9KvO8jSCauQMDhI8rZfURb9ZTc5QIttH0jt29GVyXwm0UFHg1XyhsRvklZyHRJAJEM1QfsJr9iz5zx9yFjkeWlB9z5zKfYUS4RWwRqW7dMRHxMkyXD0ZJXQnW2YcTwk0h127fjSH4kOWfdec2jMDM1wA3hXZ3Kb8vtT8GRvMwVeibUcpfQs4PrEFENrKgMyo1u3MvuJlKKgUBvA/y/8Uowf/1n22SRiaaRIBoEgGiSQSIZuYF/AEAAP//4OwUfAAAAAZJREFUAwC8O9jNZcxhJwAAAABJRU5ErkJggg==";
    const ICON_LIGHT_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAACaklEQVR4nOyYz28SQRTH38zuUIpKQmJN3GxBAQW5mWjqwasHfxw9+Cd48+x/4NE/watHTRqPnjSNNvFg0gBxKWwpCcZIrCXCwu5z1oMaCrNbfuyUZj4JyWbem+F9Yd68t0NhyaGw5CgBslECZKMEyEYJkI0e5GCa5iohcYOsxOIQIdh3epo23K/X6z2RX5AARtmZ+5RSDRAhUmIMPE+7zp9e8c9gkptwCxnZ7MU/wUvC/24/BpFP4BaSDXV0V2gXGVu1WgvR/QmSQHAPms3qvsiHQAjW1kpnabKfgCg5POy22+1ukFsoAScZVchkc/orcYTQTPbKXUDtmkfwO3XhbaNR2Q2aFJjEhnH1PIvjBiJNwQwQ4nVw2H9v23Zn1JZOp1NET7zh0Wz8G8W+B+TxnlV+IVxXZDQMI6HHky+5F4N5gDDodzuPRo/HdLbwnBDyZMyMQQ8GZtuyvk5aUpgDNJa8ObfgffhabDV14+gwuTVhBmMuK4GAyHPAw8mN2XhQ2AUL/wHPOfjIu9BvMC88aLca5Q9jLNvj3BHRc4jzCQSEqcS6eal4mxI0YRYI1u1adYs/DUdNmUzhMmiwxTP9wv/jvIN/ZtfKT4XLwkkhn19Je/odglD0j1EX4V1rt1IJmqZ6IdkoAbIJVQfMXC4PLpvtFJqENmg2LesLTIkwif03scQ5d5sfbwVYIPy+Y8e2KL+B2HHgmAi3UDw5fLDo4H34r1hazw3vwRSc7iT+9YNsIqDwVmAuIDT2rOomTEGYQsbWs8WH3HEhW4mv+7lRK78GOG6T93f+cqMKmWyUANkoAbJRAmSz9AJ+AwAA//9pCEz8AAAABklEQVQDAPstshb1t1YQAAAAAElFTkSuQmCC";
    const SLATE_I18N = (() => {
      const zh = {"app.title":"项目","app.description":"本机各工作区的会话状态，按项目归并","shell.loading":"正在加载…","shell.empty":"暂时没有会话","error.requestFailedHttp":"请求失败 ({endpoint}): HTTP {status}","error.requestFailed":"请求失败 ({endpoint})","dock.short.error.one":"{n} 报错","dock.short.error.other":"{n} 报错","dock.short.approval":"{n} 待审批","dock.short.question":"{n} 待回答","dock.short.failing":"{n} 未通过","dock.short.interrupted":"{n} 中断","dock.short.running":"{n} 运行","dock.short.ready":"待命","dock.short.unavailable":"状态不可用","dock.full.error":"Slate · {title} 报错了","dock.full.approval":"Slate · {title} 等你审批","dock.full.question":"Slate · {title} 等你回答","dock.full.failing":"Slate · {title} 测试未通过","dock.full.interrupted":"Slate · {title} 中断了","dock.full.done":"Slate · {title} 已完成","dock.full.multi":"Slate · {n} 个会话需要你","dock.full.running.one":"Slate · {n} 个会话运行中","dock.full.running.other":"Slate · {n} 个会话运行中","dock.full.ready":"Slate · 没有需要你处理的会话","dock.full.unavailable":"Slate · 状态不可用","dock.unavailableHint":"暂时读不到会话状态，稍后会自动重试。","dock.state.error":"报错","dock.state.approval":"待审批","dock.state.question":"待回答","dock.state.failing":"未通过","dock.state.interrupted":"中断","dock.card.title":"Slate · 会话","dock.card.summary":"运行中 {running} · 近期完成 {done}","dock.card.openPanel":"打开面板","dock.card.settings":"设置","dock.short.m1Pending":"{n} 待确认","dock.full.m1Pending":"Slate · 有 {n} 项文档或交接需要确认","settings.title":"Slate","settings.subtitle":"在底部栏显示各会话的状态；边聊边记把约定和待办写进项目记忆，开新对话时带上进度。","settings.card.dock":"底部栏","settings.dockEnabled":"在底部栏显示","settings.dockDetails":"底部栏显示详情","settings.dockDetailsHint":"打开后底部栏一直显示完整详情；关闭时只显示简短状态，新提示会先停留 8 秒，再收进悬停时的浮窗。只影响显示。立即生效。","settings.card.interop":"联动","settings.family.state.linked":"已联动","settings.family.state.installed":"已安装","settings.family.state.absent":"未安装","settings.family.strata.linked":"上下文偏满时提醒开新对话，进度回顾里有折叠摘要","settings.family.strata.installed":"Strata 更新后提醒上下文偏满，并显示折叠摘要","settings.family.strata.absent":"安装后上下文偏满时会提醒，进度回顾里有折叠摘要","settings.family.strata.linkedV2":"上下文偏满时提醒开新对话，进度回顾里有折叠摘要","settings.family.strata.installedNew":"这版 Slate 读不了新版 Strata，更新 Slate 后自动联动","settings.family.strata.installedError":"暂时读不到 Strata，下次刷新再试","settings.family.mem0.linked":"项目记忆可写入全局记忆，决定改了会通知 Mem0 核对旧条目","settings.family.mem0.installed":"Mem0 更新后可把项目记忆写入全局记忆","settings.family.mem0.absent":"安装后可把项目记忆写入全局记忆","settings.family.mem0.installedOff":"Mem0 关着或不是按项目分区的本地存储，暂不联动","settings.family.mem0.installedNew":"这版 Slate 读不了新版 Mem0，更新 Slate 后自动联动","settings.family.mem0.installedError":"暂时读不到 Mem0，下次刷新再试","settings.save":"保存设置","settings.saving":"正在保存…","settings.unsaved":"有未保存的修改","settings.discard":"放弃","settings.saved":"已保存","settings.reset":"恢复默认","settings.resetConfirm":"确定恢复全部默认设置？","settings.resetDone":"已恢复默认","settings.saveFailed":"保存设置失败。","settings.restartHint":"重启 DSH 后生效","settings.readOnly":"这个配置在这里是只读的。","settings.loading":"正在加载…","settings.typesJoin":"、","sidebar.detail.retry":"重试","sidebar.project.unassigned":"未归属项目","sidebar.error.generic":"请稍后再试","session.untitled":"会话 {id}","away.minutes.one":"{n} 分钟","away.minutes.other":"{n} 分钟","away.hours.one":"{n} 小时","away.hours.other":"{n} 小时","away.days.one":"{n} 天","away.days.other":"{n} 天","project.mode.general":"通用任务","project.mode.code":"代码开发","project.mode.switchToGeneral":"切为通用任务","project.mode.switchToCode":"切为代码开发","project.mode.resetAuto":"恢复自动识别","settings.card.ledger":"边聊边记","settings.ledger.hint":"聊天里说到新的约定、改主意、新待办或做完的事，自动更新项目记忆和待办事项；闲聊、提问和贴代码不记，每条改动都能撤销。","settings.ledger.switchFailed":"开关没有切换成功，请稍后再试","settings.decision.title":"决策模型","settings.decision.desc":"边聊边记用哪个模型判断约定和待办；不填就用默认模型。","settings.decision.using.custom":"现在用：{model}（下面填的模型）","settings.decision.using.host":"现在用：{model}（DSH 的决策模型）","settings.decision.using.default":"现在用：{model}（默认模型）","settings.decision.using.none":"现在没有可用的模型，边聊边记只按关键词判断","settings.decision.rescan":"重新检测","settings.decision.rescanning":"正在检测…","settings.decision.baseUrl":"地址（OpenAI 兼容）","settings.decision.model":"模型 ID","settings.decision.apiKey":"API 密钥","settings.decision.test":"测试连接","settings.decision.testing":"正在测试…","settings.decision.testOk":"连接成功，用时 {ms} 毫秒","settings.decision.testFail":"连接失败：{message}","settings.decision.err.insecure":"地址要用 https；只有本机地址可以用 http","settings.decision.err.missing":"先填地址和模型 ID","settings.decision.err.failed":"没有拿到回复","overlay.ariaLabel":"Slate 项目文档与交接浮窗","overlay.defaultProject":"当前项目","overlay.projectSelect":"切换项目","overlay.loadFailed":"读取项目文档状态失败","overlay.actionFailed":"操作失败","overlay.error.unavailable":"文档托管服务暂未就绪","overlay.error.invalidProject":"未找到对应的项目记录","overlay.error.invalidParams":"操作参数无效，请刷新后重试","overlay.mode.managed":"Slate 托管","overlay.mode.docsDetected":"已检测到 docs/","overlay.autonomy.auto":"全自动","overlay.autonomy.default":"默认","overlay.autonomy.confirm":"每次确认","overlay.headline.attention":"有 {n} 件事需要确认","overlay.headline.ready":"项目文档与交接都正常","overlay.headline.calm":"按计划推进中","overlay.tab.overview":"总览","overlay.tab.docs":"文档","overlay.tab.rules":"规则","overlay.tab.eco":"联动","overlay.handoff.toast":"已给 {project} 的新对话交接好了","overlay.handoff.backfillTitle":"交接时自动补齐了近期进展","overlay.handoff.backfillNote":"同步写回托管文档后，后续新对话可直接沿用。","overlay.handoff.recentSession":"新开会话","overlay.badge.pending":"待你确认","overlay.badge.conflict":"并行改动","overlay.badge.backfill":"待写回","overlay.badge.backfilled":"含自动补齐","overlay.badge.synced":"已同步","overlay.badge.delivered":"已交接","overlay.overview.attentionTitle":"需要确认","overlay.overview.attentionCount":"{n} 项待处理","overlay.overview.handoffTitle":"最近交接","overlay.overview.noneYet":"暂无记录","overlay.overview.handoffEmpty":"下次开新对话时，Slate 会把规范、约束和进展安静带过去。","overlay.overview.modulesTitle":"更多分栏","overlay.overview.modulesHint":"点一下切到对应页","overlay.overview.docsSub":"规范 {spec} · 上下文 {context} · 决策 {decision} · 进展 {progress}","overlay.overview.rulesSub":"{rules} 条规则生效 · {inj} 条注入记录","overlay.conflict.title":"{file} 正被多个会话同时改动","overlay.conflict.sessions":"涉及会话：{sessions}","overlay.conflict.keepGoing":"知道了，继续","overlay.conflict.ignore":"不再提醒","overlay.docs.storageTitle":"文档与自主度","overlay.docs.activeItems":"{n} 条有效内容","overlay.docs.managedDesc":"写操作通过 Slate 排队保存，不直接改动工作区文件，随时可按条撤销。","overlay.docs.detectedDesc":"工作区已有 docs/；当前自动记录先保存在 Slate 托管区，不直接覆盖仓库文件。","overlay.docs.autonomyLabel":"修改自主度","overlay.docs.editsTitle":"最近改动记录","overlay.docs.editsCount":"{n} 条记录","overlay.docs.noEdits":"还没有自动记录的文档改动。","overlay.docs.showDiff":"看改动与来源","overlay.docs.hideDiff":"收起","overlay.docs.undoConflictBanner":"这条改动后来又有新变化，已停下没有覆盖","overlay.docs.undoConflictDetail":"原内容校验为 {expected}，当前为 {current}。为避免误盖最新修改，请先查看完整文档后再决定。","overlay.editStatus.applied":"已保存","overlay.editStatus.pending":"待确认","overlay.editStatus.rejected":"已取消","overlay.editStatus.undone":"已撤销","overlay.editStatus.superseded":"已替换","overlay.editStatus.conflict":"冲突未写入","overlay.sourceLabel":"来源","overlay.rules.injectionsTitle":"最近提醒与交接记录","overlay.rules.injectionsCount":"{n} 条","overlay.rules.noInjections":"还没有交接或提醒记录。","overlay.rules.kindHandoff":"开场交接","overlay.rules.kindReminder":"过程提醒","overlay.rules.muted":"已静音","overlay.rules.promoted":"已存为规则","overlay.rules.showDetail":"展开详情","overlay.rules.sentText":"实际发给 AI 的内容","overlay.rules.activeTitle":"项目规则","overlay.rules.activeCount":"{n} 条生效","overlay.rules.noRules":"还没有固定规则，可在下方直接添加。","overlay.rules.sourceManual":"手动添加","overlay.rules.sourceAuto":"整理生成","overlay.rules.stateOn":"生效中","overlay.rules.stateOff":"已关闭","overlay.rules.addPlaceholder":"加一条项目规则（回车保存）…","overlay.eco.handoffKey":"折叠与交接","overlay.eco.syncKey":"记忆同步","overlay.eco.reserveKey":"协同分工","overlay.eco.strataDesc":"结合上下文水位与折叠节奏安排开场交接，不重复塞入旧提示。","overlay.eco.strataReserve":"只读检测 Strata 服务状态；后续可联动更细的阶段边界。","overlay.eco.mem0Desc":"项目决策变更后会通知 Mem0 核对旧记忆，避免与最新决定打架。","overlay.eco.mem0Reserve":"项目事实由 Slate 统一维护，Mem0 专注个人习惯与跨项目经验。","overlay.section.spec":"规范 (Spec)","overlay.section.context":"上下文 (Context)","overlay.section.decision":"决策 (Decision)","overlay.section.progress":"进展 (Progress)","overlay.modal.title":"完整项目文档（只读浏览）","overlay.modal.verifyCmd":"验证命令：","overlay.modal.expectedPass":"参考通过数：","overlay.modal.terms":"统一术语：","overlay.modal.notes":"补充说明：","overlay.modal.emptySection":"「{section}」里还没有内容。","overlay.doc.superseded":"已过期","overlay.action.approve":"同意保存","overlay.action.reject":"取消","overlay.action.undo":"撤销","overlay.action.syncBackfill":"同步写回","overlay.action.reinject":"再提醒一次","overlay.action.promoteRule":"存成规则","overlay.action.mute":"以后别拦这条","overlay.action.unmute":"恢复提醒","overlay.action.openArchive":"查看归档","overlay.action.promoteMem0":"设为 Mem0 全局偏好","overlay.action.promotedMem0":"已同步全局","overlay.action.queuedMem0":"排队待入库","overlay.action.resyncMem0":"重新同步","overlay.action.enable":"打开","overlay.action.disable":"关闭","overlay.action.deleteRule":"删除","overlay.action.addRule":"+ 添加","overlay.action.viewFullDocs":"查看完整文档 ›","overlay.action.fullDocsShort":"文档 ›","overlay.action.close":"关闭","overlay.action.retry":"重试","overlay.action.dismiss":"知道了","overlay.notice.approved":"已同意并保存到托管文档","overlay.notice.rejected":"已取消这条改动","overlay.notice.testRegression":"通过数量低于上次（上次 {expected}，当前 {observed}），已拦下保存","overlay.notice.evidenceMismatch":"填报的通过数（{observed}）与最近测试记录（{expected}）不一致，已拦下保存","overlay.notice.missingPassingEvidence":"缺少通过验证记录（需至少 {expected} 项通过），暂不能保存","overlay.notice.cannotLowerExpectedPass":"不能下调已有通过标准（当前要求至少 {expected} 项通过）","overlay.notice.quoteNotFound":"对话里未找到对应的用户原话，暂不能保存规范改动","overlay.notice.conflictBlocked":"内容版本冲突，未能直接写入，已刷新最新状态","overlay.notice.notPending":"这条待确认改动已处理或不存在，已刷新列表","overlay.notice.notApplied":"这条改动当前不是已保存状态，无法撤销","overlay.notice.nothingToUndo":"没有可撤销的改动记录","overlay.notice.duplicateTargetId":"存在重复的目标决策标识，已中止保存","overlay.notice.ruleNotFound":"没有找到对应的项目规则，已刷新列表","overlay.notice.injNotFound":"没有找到这条提醒或交接记录，已刷新列表","overlay.notice.handoffNotFound":"没有找到对应的补齐交接记录，已刷新列表","overlay.notice.emptyRuleText":"规则正文不能为空","overlay.notice.undone":"已撤销这条改动","overlay.notice.synced":"已把补齐的进展写回托管文档","overlay.notice.conflictResolved":"已记下这次确认","overlay.notice.conflictIgnored":"已忽略这条并行改动提醒","overlay.notice.autonomySaved":"已切换为「{level}」","overlay.notice.ruleEnabled":"已打开这条规则","overlay.notice.ruleDisabled":"已关闭这条规则","overlay.notice.ruleDeleted":"已删除这条规则","overlay.notice.ruleAdded":"新规则已添加并生效","overlay.notice.injMuted":"已将这条记录设为静音","overlay.notice.injUnmuted":"已取消这条记录的静音","overlay.notice.injPromoted":"已保存为项目规则","overlay.notice.reinjected":"已排队在下一步提醒当前会话","overlay.notice.reinjectBlocked":"当前会话暂时无法接收重复提醒","overlay.notice.noOpenSession":"当前会话暂不可用，或不属于所选项目","overlay.docs.unverifiedTitle":"未重新核对的外部修改","overlay.docs.unverifiedBadge":"未经核对","overlay.docs.unverifiedDesc":"以下仓库文档在 Slate 之外被修改过，重读或确认后可刷新校验状态：","overlay.docs.pathsLabel":"映射文件：","overlay.docs.openQuestionsLabel":"待确认问题：","overlay.action.ackExternalEdits":"已知悉，刷新校验","overlay.action.initRepoDocs":"帮它建一份 docs/","overlay.action.reinitRepoDocs":"查看 docs/ 初始化预览","overlay.notice.externalEditsAcked":"已确认外部改动并刷新校验","overlay.notice.missingRepoRoot":"未找到项目工作区目录，暂无法扫描或写入","overlay.notice.repoRootMismatch":"当前工作区目录与已绑定仓库不一致，已阻止写入","overlay.notice.initParamsMismatch":"初始化选项已变化，请先刷新预览后再确认写入","overlay.notice.extPartialMismatch":"部分文件在操作期间又有新改动，已保留在提醒列表中","overlay.notice.initTokenInvalid":"初始化确认凭证已失效或已使用，请重新预览","overlay.notice.initApplied":"已写入 {n} 个文件到仓库（未执行 git commit）","overlay.extKind.modified":"外部改过","overlay.extKind.added":"外部新增","overlay.extKind.deleted":"已被删除","overlay.extSection.spec":"规范","overlay.extSection.context":"上下文","overlay.extSection.decision":"决策","overlay.extSection.progress":"进展","overlay.extSection.rules":"规则","overlay.extSection.doc":"文档","overlay.eco.docsBridgeTitle":"仓库 docs/ 文档","overlay.eco.docsBridgeReady":"已关联","overlay.eco.docsBridgeNone":"未建立","overlay.eco.docsBridgeDesc":"可将项目规范、上下文、决策、进展与规则同步到仓库 docs/ 目录；需你在预览后人工确认才会写入。","overlay.eco.contractsTitle":"实时接口连接与统计","overlay.eco.contractLinked":"已连接 {v}","overlay.eco.contractOff":"未开启","overlay.eco.statsArchive":"已关联归档","overlay.eco.statsSuperseded":"决策失效通知","overlay.eco.statsPromoted":"升级全局偏好","overlay.rules.recurringTitle":"跨项目常出现规则","overlay.rules.recurringDesc":"仅在你点击确认后才写入 Mem0 全局偏好，不会自动修改其它项目：","overlay.rules.recurringProjects":"已在 {n} 个项目出现","overlay.rules.mutedTitle":"已屏蔽的提醒策略","overlay.rules.mutedCount":"{n} 条","overlay.rules.sourceLearned":"决策学习","overlay.notice.mem0PromotedAdd":"已写入 Mem0 全局偏好","overlay.notice.mem0PromotedDedup":"Mem0 已有相近全局偏好，已跳过重复写入","overlay.notice.mem0PromotedQueued":"已排队等待同步到 Mem0 全局偏好","overlay.notice.mem0Unavailable":"Mem0 同步服务当前未启用或不可用","overlay.notice.mem0Unconfirmed":"需要人工确认后才可写入 Mem0 全局偏好","overlay.notice.mem0Unsafe":"规则内容为空或含有本地路径，已停止写入全局偏好","overlay.notice.mem0LocalSaveFailed":"已写入 Mem0 全局偏好，但本地记录保存未成功，请刷新确认","overlay.notice.ruleInactive":"这条规则已停用，无法升级为全局偏好","overlay.notice.ruleTextMismatch":"规则内容在确认期间发生了变化，已刷新列表","overlay.notice.cannotMuteHandoff":"开场交接条不支持按提醒规则屏蔽","overlay.notice.mutePolicySaved":"已设为以后不再提醒同类内容","overlay.notice.mutePolicyRemoved":"已恢复该条提醒","overlay.archive.title":"Strata 对话归档（只读）","overlay.archive.loading":"正在读取归档…","overlay.archive.partial":"内容较长，仅展示前段摘录","overlay.archive.rotated":"这条归档已随 Strata 对话轮转清理，暂不可查看全文。","overlay.archive.missing":"暂未找到对应的 Strata 归档条目。","overlay.archive.unavailable":"Strata 归档服务当前未连接或已关闭。","overlay.archive.invalidRef":"归档引用格式无效，已跳过读取。","overlay.archive.forbidden":"这条归档不属于当前项目，已阻止读取。","overlay.archive.error":"读取 Strata 归档失败，请稍后重试。","overlay.initModal.title":"为项目建一份 docs/（五步预览与确认）","overlay.initModal.stepScan":"1. 扫描项目","overlay.initModal.stepConflicts":"2. 处理已有文件","overlay.initModal.stepEstimate":"3. 体量估算与待确认问题","overlay.initModal.stepPreview":"4. 分段文件预览","overlay.initModal.stepConfirm":"5. 确认写入（不运行 git commit）","overlay.initModal.detectedCmd":"识别到的验证命令：","overlay.initModal.noneFound":"无","overlay.initModal.agentsNote":"默认完全不改动 AGENTS.md / CLAUDE.md。","overlay.initModal.agentsUntouched":"保持 AGENTS.md / CLAUDE.md 原样（默认）","overlay.initModal.agentsAppend":"在末尾附一行指向 docs/.slate.json 的说明","overlay.initModal.progressKeep":"保留根目录现有的 PROGRESS.md","overlay.initModal.progressMigrate":"汇总迁移到 docs/PROGRESS.md","overlay.initModal.existingFound":"发现已有非空文件：","overlay.initModal.existingMerge":"保留并合并现有仓库文档（默认）","overlay.initModal.existingOverwrite":"用当前托管记录覆盖已有文件","overlay.initModal.estimatedChars":"预计生成 {files} 个文件，约 {chars} 字（约 {tokens} tokens）","overlay.initModal.migratedItems":"保留并转入已有条目 {n} 条","overlay.initModal.refreshPreview":"刷新预览","overlay.initModal.confirmWrite":"确认写入以上文件","overlay.initModal.writing":"正在写入…","ledger.dialogLabel":"Slate 项目面板","ledger.dock.count":"Slate · {n} 条","ledger.dock.pendingBadge":"{n} 条待确认","ledger.project.noSessionSuffix":"（未开对话）","ledger.action.close":"收起","ledger.action.viewFoldSummary":"看折叠摘要","ledger.action.promoteGlobal":"写入全局记忆","ledger.action.delete":"删除","ledger.action.undo":"撤销","ledger.action.recall":"撤回","ledger.action.jumpToSession":"去查看","ledger.session.awaiting":"另一个对话「{title}」正在等你确认","ledger.session.awaitingAnon":"另一个对话正在等你确认","ledger.session.justDone":"另一个对话「{title}」刚刚完成","ledger.session.justDoneAnon":"另一个对话刚刚完成","ledger.section.recap":"进度回顾","ledger.section.memory":"项目记忆","ledger.section.todo":"待办事项","ledger.recap.emptyWithRules":"尚未开始对话，已自动读取项目内的既有约定。","ledger.recap.emptyNow":"暂无进度记录，直接输入问题即可继续。","ledger.recap.emptyNext":"下一步：确认当前待办或直接开启下一轮对话。","ledger.memory.vetoTitle":"约束边界","ledger.memory.globalTag":"已写入全局记忆","ledger.memory.empty":"还没有项目记忆。聊天里说「以后都按…」会自动记下，也可以手动补一条。","ledger.memory.placeholder":"补充一条项目记忆，回车记下…","ledger.todo.empty":"暂无待办","ledger.todo.addTrigger":"+ 新增待办","ledger.todo.placeholder":"写一条待办事项，回车添加…","ledger.undo.deletedTrio":"已删除「{text}」，全局记忆里的这条已标为过期","ledger.undo.deletedSolo":"已删除「{text}」","ledger.undo.promoted":"已写入全局记忆（Mem0），跨项目可复用","ledger.undo.promotedDedup":"这条已在全局记忆（Mem0）里，跨项目可复用","ledger.footer.trio":"已联动 Strata 折叠摘要 · Mem0 全局记忆","ledger.recapCap.titleAway":"进度回顾 · 刚才离开 {m} 分钟","ledger.recapCap.titleManual":"进度回顾 · 当前项目","ledger.recapCap.sub":"由上次进度与近期操作整理，未插入正式对话","ledger.recapCap.openPanel":"展开项目面板","ledger.recapCap.close":"收起回顾","ledger.drawer.autoTopic":"自动整理的 {n} 条消息","ledger.drawer.title":"Strata 折叠摘要","ledger.drawer.back":"← 返回","ledger.drawer.meta":"来自 {session} · {time}","ledger.drawer.metaDefault":"项目当前上下文摘要","ledger.drawer.anonSession":"历史会话","ledger.drawer.recentSession":"近期对话","ledger.drawer.topicLabel":"主题","ledger.drawer.cardTitle":"压缩后的阶段总结","ledger.drawer.rawLabel":"原始对话片段","ledger.drawer.emptyBullets":"暂无可展示的折叠摘要条目，可直接查看或继续当前进度。","ledger.drawer.expandRaw":"展开原文","ledger.drawer.collapseRaw":"收起原文","ledger.drawer.loadingRaw":"正在读取原文片段…","ledger.drawer.rawUnavailable":"当前未关联可展开的 Strata 对话原文。","ledger.drawer.footTrio":"本项目共 {n} 段折叠摘要 · 按需展开原文","ledger.drawer.footSolo":"独立模式 · 安装 Strata 后可关联完整跨会话摘要","ledger.drawer.jumpSource":"去这场对话 ›","ledger.emptyGuide":"新项目可直接开始对话，或随时记下项目约束与待办；后续进度会自动汇总在这里。","ledger.undo.restoredDelete":"已撤回删除","ledger.tag.autoAdded":"自动记下","ledger.tag.replaced":"刚替换","ledger.tag.autoDone":"自动勾选","ledger.tag.replacedTitle":"原为「{old}」","ledger.auto.addMemory":"已记下项目记忆「{text}」","ledger.auto.replaceTrio":"已把「{old}」换成新约定，全局记忆里的旧条已标为过期","ledger.auto.replace":"已把「{old}」换成新约定","ledger.auto.addTodo":"已加待办「{text}」","ledger.auto.doneTodo":"已勾掉待办「{text}」","ledger.undone.addMemory":"已撤回：{text}","ledger.undone.replaceTrio":"已撤回，恢复「{old}」，全局记忆里的过期标记已取消","ledger.undone.replace":"已撤回，恢复「{old}」","ledger.undone.addTodo":"已撤回待办：{text}","ledger.undone.doneTodo":"已撤回，「{text}」恢复为未完成","ledger.auto.switch":"边聊边记","ledger.auto.switchTitle":"聊天里出现新约定、改主意、新待办或确认完成时自动更新这里，闲聊不记；每条都能撤回","ledger.auto.switchOn":"边聊边记已开启","ledger.auto.switchOff":"边聊边记已关闭","ledger.footer.solo":"未装 Strata、Mem0：折叠摘要和全局记忆不显示","ledger.search.open":"搜索本项目历史","ledger.search.placeholder":"搜项目记忆、折叠摘要、待办…","ledger.search.placeholderSolo":"搜项目记忆、待办…","ledger.search.scopeTrio":"只在「{project}」内查找：项目记忆、折叠摘要、待办事项","ledger.search.scopeSolo":"只在「{project}」内查找：项目记忆、待办事项（未装 Strata，不含折叠摘要）","ledger.search.count":"{n} 条结果，按时间从新到旧","ledger.search.empty":"没找到和「{q}」相关的内容","ledger.search.hint":"输入关键词，查这个项目以往所有对话留下的记录","ledger.search.esc":"Esc 收起","ledger.search.loading":"正在查找…","ledger.search.typeMemoryActive":"项目记忆 · 在用","ledger.search.typeMemoryStopped":"项目记忆 · 已停用","ledger.search.typeFold":"折叠摘要","ledger.search.typeTodoDone":"待办事项 · 已完成","ledger.search.typeTodoOpen":"待办事项 · 未完成","ledger.search.notedIn":"在「{title}」里记下","ledger.search.notedInAuto":"在「{title}」里记下（自动）","ledger.search.notedAuto":"聊天中自动记下","ledger.search.stoppedFor":"停用：改为「{text}」","ledger.search.replacedFrom":"替换了「{text}」","ledger.search.globalExpired":"全局记忆里的这条已标为过期","ledger.search.at":"时间：{time}","dock.contextHigh":"当前对话上下文偏满，可以带着进度开新对话","ledger.relay.start":"带着进度开新对话","ledger.relay.hintHigh":"本对话已聊 {n} 轮，上下文偏满","ledger.relay.hintTrio":"换个干净对话继续，进度不丢","ledger.relay.hintSolo":"只装 Slate：接力内容不含折叠摘要","ledger.relay.failed":"没能开新对话，请稍后再试","ledger.relay.cardDone":"已带上进度，接着「{title}」","ledger.relay.cardPending":"发第一条消息时会带上「{title}」的进度","ledger.relay.cardSubFold":"折叠摘要 1 段 · 项目记忆 {m} 条 · 未完待办 {t} 条；原对话完整保留","ledger.relay.cardSubRecap":"最近进展 2 句 · 项目记忆 {m} 条 · 未完待办 {t} 条；原对话完整保留","ledger.relay.view":"看带了什么","ledger.relay.backToSource":"回原对话","ledger.relay.backToSourceLink":"回原对话 ›","ledger.relay.pageFrom":"接着「{title}」","ledger.relay.stageFold":"折叠摘要","ledger.relay.stageRecap":"最近进展（Slate 整理）","ledger.relay.memories":"项目记忆 {n} 条","ledger.relay.todos":"未完待办 {n} 条","ledger.relay.none":"无","ledger.relay.keep":"原对话完整保留","ledger.crossSync.strip":"已同步「{title}」的最新进展","ledger.crossSync.title":"同项目另一个对话有了新结论，已在你这一轮消息里静默附带给 AI","ledger.summary.copy":"复制摘要","ledger.summary.copied":"已复制","ledger.summary.projLine":"【{project}】","ledger.summary.recapHeading":"进度回顾","ledger.summary.memoryHeading":"项目记忆","ledger.summary.todoHeading":"未完待办","ledger.summary.none":"无","ledger.summary.globalSuffix":"（已写入全局记忆）"};
      const en = {"app.title":"Projects","app.description":"Session status across your workspaces, grouped by project","shell.loading":"Loading…","shell.empty":"No sessions yet","error.requestFailedHttp":"Request failed ({endpoint}): HTTP {status}","error.requestFailed":"Request failed ({endpoint})","dock.short.error.one":"{n} error","dock.short.error.other":"{n} errors","dock.short.approval":"{n} to approve","dock.short.question":"{n} to answer","dock.short.failing":"{n} failing","dock.short.interrupted":"{n} stopped","dock.short.running":"{n} running","dock.short.ready":"Ready","dock.short.unavailable":"Unavailable","dock.full.error":"Slate · {title} hit an error","dock.full.approval":"Slate · {title} needs approval","dock.full.question":"Slate · {title} needs an answer","dock.full.failing":"Slate · {title} is failing","dock.full.interrupted":"Slate · {title} stopped","dock.full.done":"Slate · {title} is done","dock.full.multi":"Slate · {n} sessions need you","dock.full.running.one":"Slate · {n} session running","dock.full.running.other":"Slate · {n} sessions running","dock.full.ready":"Slate · Nothing needs you","dock.full.unavailable":"Slate · Status unavailable","dock.unavailableHint":"Session status could not be read just now; it retries on its own.","dock.state.error":"Error","dock.state.approval":"Needs approval","dock.state.question":"Needs answer","dock.state.failing":"Failing","dock.state.interrupted":"Stopped","dock.card.title":"Slate · Sessions","dock.card.summary":"Running {running} · Recently done {done}","dock.card.openPanel":"Open panel","dock.card.settings":"Settings","dock.short.m1Pending":"{n} pending","dock.full.m1Pending":"Slate · {n} doc or handoff items need a look","settings.title":"Slate","settings.subtitle":"Shows each session's status in the status bar. Note as you chat keeps agreements and todos as project memory and carries progress into a new chat.","settings.card.dock":"Status bar","settings.dockEnabled":"Show in status bar","settings.dockDetails":"Show details in the status bar","settings.dockDetailsHint":"On: the status bar always shows the full details. Off: it shows a short status, and a new notice stays for 8 seconds before moving into the hover card. Display only. Applies immediately.","settings.card.interop":"Works with","settings.family.state.linked":"Linked","settings.family.state.installed":"Installed","settings.family.state.absent":"Not installed","settings.family.strata.linked":"warns when the context is nearly full; fold summaries show in Progress Recap","settings.family.strata.installed":"context warnings and fold summaries start once Strata is updated","settings.family.strata.absent":"install it to get context warnings and fold summaries in Progress Recap","settings.family.mem0.linked":"project memory can go to global memory; changed decisions tell Mem0 to check old entries","settings.family.mem0.installed":"project memory can go to global memory once Mem0 is updated","settings.family.mem0.absent":"install it to send project memory to global memory","settings.family.strata.linkedV2":"warns when the context is nearly full; fold summaries show in Progress Recap","settings.family.strata.installedNew":"this Slate can't read the newer Strata; update Slate to link them","settings.family.strata.installedError":"Strata could not be read; it is checked again on the next refresh","settings.family.mem0.installedOff":"Mem0 is off or not on per-project local storage, so they are not linked","settings.family.mem0.installedNew":"this Slate can't read the newer Mem0; update Slate to link them","settings.family.mem0.installedError":"Mem0 could not be read; it is checked again on the next refresh","settings.save":"Save settings","settings.saving":"Saving…","settings.unsaved":"Unsaved changes","settings.discard":"Discard","settings.saved":"Saved","settings.reset":"Restore defaults","settings.resetConfirm":"Restore all defaults?","settings.resetDone":"Defaults restored","settings.saveFailed":"Could not save settings.","settings.restartHint":"Takes effect after restarting DSH","settings.readOnly":"This configuration is read-only here.","settings.loading":"Loading…","settings.typesJoin":"; ","sidebar.detail.retry":"Retry","sidebar.project.unassigned":"No project","sidebar.error.generic":"Try again later","session.untitled":"Session {id}","away.minutes.one":"{n} minute","away.minutes.other":"{n} minutes","away.hours.one":"{n} hour","away.hours.other":"{n} hours","away.days.one":"{n} day","away.days.other":"{n} days","project.mode.general":"General task","project.mode.code":"Code project","project.mode.switchToGeneral":"Switch to general task","project.mode.switchToCode":"Switch to code project","project.mode.resetAuto":"Reset to auto","settings.card.ledger":"Note as you chat","settings.ledger.hint":"When chat states a new agreement, a change of mind, a new todo or a finished one, project memory and todos update by themselves; small talk, questions and pasted code are skipped, and every change can be undone.","settings.ledger.switchFailed":"The switch did not change; try again in a moment","settings.decision.title":"Decision model","settings.decision.desc":"The model Note as you chat uses to judge agreements and todos; leave it empty to use the default model.","settings.decision.using.custom":"Using: {model} (the model below)","settings.decision.using.host":"Using: {model} (DSH's decision model)","settings.decision.using.default":"Using: {model} (default model)","settings.decision.using.none":"No model available; Note as you chat only goes by keywords","settings.decision.rescan":"Check again","settings.decision.rescanning":"Checking…","settings.decision.baseUrl":"Address (OpenAI-compatible)","settings.decision.model":"Model ID","settings.decision.apiKey":"API key","settings.decision.test":"Test connection","settings.decision.testing":"Testing…","settings.decision.testOk":"Connected in {ms} ms","settings.decision.testFail":"Connection failed: {message}","settings.decision.err.insecure":"The address must use https; only local addresses may use http","settings.decision.err.missing":"Fill in the address and model ID first","settings.decision.err.failed":"No reply came back","overlay.ariaLabel":"Slate project docs and handoff overlay","overlay.defaultProject":"Current project","overlay.projectSelect":"Switch project","overlay.loadFailed":"Could not load project docs state","overlay.actionFailed":"Action failed","overlay.error.unavailable":"Managed doc service is unavailable right now","overlay.error.invalidProject":"Project record was not found","overlay.error.invalidParams":"Invalid request details; refresh and try again","overlay.mode.managed":"Slate managed","overlay.mode.docsDetected":"docs/ detected","overlay.autonomy.auto":"Auto","overlay.autonomy.default":"Default","overlay.autonomy.confirm":"Ask every time","overlay.headline.attention":"{n} items need a look","overlay.headline.ready":"Docs & handoffs are in order","overlay.headline.calm":"Everything on track","overlay.tab.overview":"Overview","overlay.tab.docs":"Docs","overlay.tab.rules":"Rules","overlay.tab.eco":"Links","overlay.handoff.toast":"Handoff ready for {project}","overlay.handoff.backfillTitle":"Handoff auto-filled recent project progress","overlay.handoff.backfillNote":"Sync it back to managed docs so future sessions can reuse it directly.","overlay.handoff.recentSession":"New session","overlay.badge.pending":"Needs confirm","overlay.badge.conflict":"Parallel edit","overlay.badge.backfill":"Unsynced","overlay.badge.backfilled":"Backfilled","overlay.badge.synced":"Synced","overlay.badge.delivered":"Handed off","overlay.overview.attentionTitle":"Needs your look","overlay.overview.attentionCount":"{n} waiting","overlay.overview.handoffTitle":"Recent handoff","overlay.overview.noneYet":"None yet","overlay.overview.handoffEmpty":"When a new session starts, Slate carries project constraints and progress forward.","overlay.overview.modulesTitle":"Jump to","overlay.overview.modulesHint":"Click to switch tab","overlay.overview.docsSub":"Spec {spec} · Context {context} · Decision {decision} · Progress {progress}","overlay.overview.rulesSub":"{rules} active rules · {inj} deliveries","overlay.conflict.title":"Multiple sessions edited {file}","overlay.conflict.sessions":"Sessions: {sessions}","overlay.conflict.keepGoing":"Got it, keep going","overlay.conflict.ignore":"Ignore","overlay.docs.storageTitle":"Docs & autonomy","overlay.docs.activeItems":"{n} active items","overlay.docs.managedDesc":"Edits queue through Slate storage without changing workspace files, and stay undoable per entry.","overlay.docs.detectedDesc":"Repo docs/ found; automatic entries stay in Slate storage without overwriting repo files.","overlay.docs.autonomyLabel":"Edit mode","overlay.docs.editsTitle":"Recent doc edits","overlay.docs.editsCount":"{n} records","overlay.docs.noEdits":"No automatic doc edits yet.","overlay.docs.showDiff":"Diff & source","overlay.docs.hideDiff":"Hide","overlay.docs.undoConflictBanner":"Newer edits were found after this change; stopped without overwriting","overlay.docs.undoConflictDetail":"Expected hash {expected}, current {current}. Review the full docs before replacing.","overlay.editStatus.applied":"Saved","overlay.editStatus.pending":"Pending","overlay.editStatus.rejected":"Rejected","overlay.editStatus.undone":"Undone","overlay.editStatus.superseded":"Replaced","overlay.editStatus.conflict":"Conflict","overlay.sourceLabel":"Source","overlay.rules.injectionsTitle":"Recent reminders & handoffs","overlay.rules.injectionsCount":"{n} entries","overlay.rules.noInjections":"No handoffs or reminders recorded yet.","overlay.rules.kindHandoff":"Handoff","overlay.rules.kindReminder":"Reminder","overlay.rules.muted":"Muted","overlay.rules.promoted":"Saved as rule","overlay.rules.showDetail":"Details","overlay.rules.sentText":"Sent to model","overlay.rules.activeTitle":"Project rules","overlay.rules.activeCount":"{n} active","overlay.rules.noRules":"No rules yet. Add one below.","overlay.rules.sourceManual":"Manual","overlay.rules.sourceAuto":"Auto","overlay.rules.stateOn":"On","overlay.rules.stateOff":"Off","overlay.rules.addPlaceholder":"Add a project rule (Enter to save)…","overlay.eco.handoffKey":"Handoffs","overlay.eco.syncKey":"Memory sync","overlay.eco.reserveKey":"Roles","overlay.eco.strataDesc":"Coordinates handoff timing with context compaction so notes do not pile up.","overlay.eco.strataReserve":"Reads Strata capability state cleanly; reserved for deeper compaction coordination.","overlay.eco.mem0Desc":"Notifies Mem0 when a decision is replaced so outdated memories do not conflict with project docs.","overlay.eco.mem0Reserve":"Project docs stay managed in Slate while Mem0 focuses on cross-project preferences.","overlay.section.spec":"Spec","overlay.section.context":"Context","overlay.section.decision":"Decision","overlay.section.progress":"Progress","overlay.modal.title":"Full project docs (read-only)","overlay.modal.verifyCmd":"Verify cmd:","overlay.modal.expectedPass":"Expected passes:","overlay.modal.terms":"Terms:","overlay.modal.notes":"Notes:","overlay.modal.emptySection":"No entries in {section} yet.","overlay.doc.superseded":"Superseded","overlay.action.approve":"Approve","overlay.action.reject":"Reject","overlay.action.undo":"Undo","overlay.action.syncBackfill":"Sync backfill","overlay.action.reinject":"Send again","overlay.action.promoteRule":"Save as rule","overlay.action.mute":"Do not remind again","overlay.action.unmute":"Resume reminder","overlay.action.openArchive":"View archive","overlay.action.promoteMem0":"Promote to Mem0 global","overlay.action.promotedMem0":"Synced to Mem0","overlay.action.queuedMem0":"Queued for sync","overlay.action.resyncMem0":"Resync","overlay.action.enable":"Enable","overlay.action.disable":"Disable","overlay.action.deleteRule":"Delete","overlay.action.addRule":"+ Add","overlay.action.viewFullDocs":"View full docs ›","overlay.action.fullDocsShort":"Docs ›","overlay.action.close":"Close","overlay.action.retry":"Retry","overlay.action.dismiss":"Dismiss","overlay.notice.approved":"Approved and saved to managed docs","overlay.notice.rejected":"Rejected pending edit","overlay.notice.testRegression":"Blocked: expected {expected} passing tests, saw {observed}","overlay.notice.evidenceMismatch":"Blocked: claimed {observed} passing tests differs from verified {expected}","overlay.notice.missingPassingEvidence":"Blocked: a passing check run is required (expected at least {expected})","overlay.notice.cannotLowerExpectedPass":"Blocked: cannot lower expected pass count below {expected}","overlay.notice.quoteNotFound":"Blocked: could not match a verified user quote in conversation","overlay.notice.conflictBlocked":"Version conflict; could not save directly, refreshed view","overlay.notice.notPending":"This pending edit is no longer pending; refreshed list","overlay.notice.notApplied":"This edit is not in saved state and cannot be undone","overlay.notice.nothingToUndo":"No saved edit found to undo","overlay.notice.duplicateTargetId":"Duplicate decision target ID found; save cancelled","overlay.notice.ruleNotFound":"Project rule was not found; refreshed list","overlay.notice.injNotFound":"Entry was not found; refreshed list","overlay.notice.handoffNotFound":"Backfill handoff entry was not found; refreshed list","overlay.notice.emptyRuleText":"Rule text cannot be empty","overlay.notice.undone":"Edit undone","overlay.notice.synced":"Synced backfilled progress to managed docs","overlay.notice.conflictResolved":"Recorded confirmation","overlay.notice.conflictIgnored":"Ignored parallel edit warning","overlay.notice.autonomySaved":"Switched to {level}","overlay.notice.ruleEnabled":"Rule enabled","overlay.notice.ruleDisabled":"Rule disabled","overlay.notice.ruleDeleted":"Rule deleted","overlay.notice.ruleAdded":"Rule added and active","overlay.notice.injMuted":"Muted this entry","overlay.notice.injUnmuted":"Unmuted this entry","overlay.notice.injPromoted":"Saved as a project rule","overlay.notice.reinjected":"Queued reminder for the active session","overlay.notice.reinjectBlocked":"Could not resend to this session right now","overlay.notice.noOpenSession":"Current session is unavailable or belongs to another project","overlay.docs.unverifiedTitle":"Unverified external edits","overlay.docs.unverifiedBadge":"Unverified","overlay.docs.unverifiedDesc":"These repo files were modified outside Slate. Re-read or acknowledge to refresh checks:","overlay.docs.pathsLabel":"Mapped files:","overlay.docs.openQuestionsLabel":"Open questions:","overlay.action.ackExternalEdits":"Acknowledge & refresh","overlay.action.initRepoDocs":"Initialize docs/","overlay.action.reinitRepoDocs":"Preview docs/ setup","overlay.notice.externalEditsAcked":"Synced external changes and refreshed checks","overlay.notice.missingRepoRoot":"Could not locate a workspace directory for this project","overlay.notice.repoRootMismatch":"Workspace root does not match the bound repository; write blocked","overlay.notice.initParamsMismatch":"Init options changed; refresh preview before confirming write","overlay.notice.extPartialMismatch":"Some files changed again during confirmation and stay unverified","overlay.notice.initTokenInvalid":"Init confirmation expired or already used; refresh preview first","overlay.notice.initApplied":"Wrote {n} files to repo (no git commit run)","overlay.extKind.modified":"Modified","overlay.extKind.added":"Added","overlay.extKind.deleted":"Deleted","overlay.extSection.spec":"Spec","overlay.extSection.context":"Context","overlay.extSection.decision":"Decision","overlay.extSection.progress":"Progress","overlay.extSection.rules":"Rules","overlay.extSection.doc":"Doc","overlay.eco.docsBridgeTitle":"Repository docs/","overlay.eco.docsBridgeReady":"Linked","overlay.eco.docsBridgeNone":"Not set up","overlay.eco.docsBridgeDesc":"Mirror spec, context, decisions, progress, and rules into repo docs/ files; writes only after your explicit confirmation.","overlay.eco.contractsTitle":"Live contracts & counts","overlay.eco.contractLinked":"Linked {v}","overlay.eco.contractOff":"Off","overlay.eco.statsArchive":"Linked archives","overlay.eco.statsSuperseded":"Superseded syncs","overlay.eco.statsPromoted":"Promoted globals","overlay.rules.recurringTitle":"Cross-project recurring rules","overlay.rules.recurringDesc":"Only written to Mem0 global preferences after you click confirm:","overlay.rules.recurringProjects":"Seen in {n} projects","overlay.rules.mutedTitle":"Muted reminder rules","overlay.rules.mutedCount":"{n} muted","overlay.rules.sourceLearned":"Learned","overlay.notice.mem0PromotedAdd":"Saved to Mem0 global preferences","overlay.notice.mem0PromotedDedup":"Matching global preference already exists in Mem0","overlay.notice.mem0PromotedQueued":"Queued for Mem0 global preference sync","overlay.notice.mem0Unavailable":"Mem0 sync service is unavailable or turned off","overlay.notice.mem0Unconfirmed":"Explicit user confirmation is required for Mem0 sync","overlay.notice.mem0Unsafe":"Rule text is empty or contains unsafe path content","overlay.notice.mem0LocalSaveFailed":"Saved in Mem0 global preferences, but local metadata failed to update","overlay.notice.ruleInactive":"This rule is disabled and cannot be promoted","overlay.notice.ruleTextMismatch":"Rule text changed before confirmation; refreshed list","overlay.notice.cannotMuteHandoff":"Handoff summaries cannot be muted as rule reminders","overlay.notice.mutePolicySaved":"Saved persistent rule mute policy","overlay.notice.mutePolicyRemoved":"Removed rule mute policy","overlay.archive.title":"Strata conversation archive (read-only)","overlay.archive.loading":"Loading archive…","overlay.archive.partial":"Truncated preview","overlay.archive.rotated":"This archive was rotated out by Strata and is no longer available.","overlay.archive.missing":"Requested Strata archive entry was not found.","overlay.archive.unavailable":"Strata archive service is unavailable or disabled.","overlay.archive.invalidRef":"Archive reference format is invalid.","overlay.archive.forbidden":"This archive does not belong to the active project.","overlay.archive.error":"Failed to read Strata archive.","overlay.initModal.title":"Initialize repo docs/ (5-step preview & confirm)","overlay.initModal.stepScan":"1. Scan repository","overlay.initModal.stepConflicts":"2. Handle existing files","overlay.initModal.stepEstimate":"3. Size estimate & open questions","overlay.initModal.stepPreview":"4. Section preview","overlay.initModal.stepConfirm":"5. Confirm write (never runs git commit)","overlay.initModal.detectedCmd":"Detected verify command:","overlay.initModal.noneFound":"None","overlay.initModal.agentsNote":"AGENTS.md and CLAUDE.md stay untouched by default.","overlay.initModal.agentsUntouched":"Keep AGENTS.md / CLAUDE.md untouched (default)","overlay.initModal.agentsAppend":"Append a one-line note pointing to docs/.slate.json","overlay.initModal.progressKeep":"Keep existing root PROGRESS.md","overlay.initModal.progressMigrate":"Import into docs/PROGRESS.md","overlay.initModal.existingFound":"Existing non-empty files:","overlay.initModal.existingMerge":"Merge with existing repo docs (default)","overlay.initModal.existingOverwrite":"Overwrite existing files with managed draft","overlay.initModal.estimatedChars":"Estimated output: {files} files, ~{chars} chars (~{tokens} tokens)","overlay.initModal.migratedItems":"Carrying over {n} existing items","overlay.initModal.refreshPreview":"Refresh preview","overlay.initModal.confirmWrite":"Write files to repo","overlay.initModal.writing":"Writing…","ledger.dialogLabel":"Slate project ledger","ledger.dock.count":"Slate · {n}","ledger.dock.pendingBadge":"{n} pending","ledger.project.noSessionSuffix":" (no active session)","ledger.action.close":"Close","ledger.action.viewFoldSummary":"Fold summary","ledger.action.promoteGlobal":"Save to global","ledger.action.delete":"Delete","ledger.action.undo":"Undo","ledger.action.recall":"Revert","ledger.action.jumpToSession":"Open","ledger.session.awaiting":"Another session \"{title}\" needs your input","ledger.session.awaitingAnon":"Another session needs your input","ledger.session.justDone":"Another session \"{title}\" just finished","ledger.session.justDoneAnon":"Another session just finished","ledger.section.recap":"Progress Recap","ledger.section.memory":"Project Memory","ledger.section.todo":"Todos","ledger.recap.emptyWithRules":"No session started yet; existing project notes are loaded.","ledger.recap.emptyNow":"No progress logged yet; send a message to continue.","ledger.recap.emptyNext":"Next: review open todos or start the next turn.","ledger.memory.vetoTitle":"Constraint","ledger.memory.globalTag":"Synced to global","ledger.memory.empty":"No project memory yet. Say \"from now on…\" in chat and it is noted automatically, or add one by hand.","ledger.memory.placeholder":"Add a project memory, press Enter…","ledger.todo.empty":"No todos yet","ledger.todo.addTrigger":"+ Add todo","ledger.todo.placeholder":"Write a todo item, press Enter…","ledger.undo.deletedTrio":"Deleted \"{text}\"; the global memory entry is marked as outdated","ledger.undo.deletedSolo":"Deleted \"{text}\"","ledger.undo.promoted":"Saved to global memory (Mem0) across projects","ledger.undo.promotedDedup":"Already in global memory (Mem0) across projects","ledger.footer.trio":"Linked with Strata fold summaries · Mem0 global memory","ledger.recapCap.titleAway":"Progress recap · Away {m} min","ledger.recapCap.titleManual":"Progress recap · Active project","ledger.recapCap.sub":"Summarized from recent progress; not added to the chat history","ledger.recapCap.openPanel":"Open ledger","ledger.recapCap.close":"Hide recap","ledger.drawer.autoTopic":"Automatic digest of {n} messages","ledger.drawer.title":"Strata fold summary","ledger.drawer.back":"← Back","ledger.drawer.meta":"From {session} · {time}","ledger.drawer.metaDefault":"Active project context summary","ledger.drawer.anonSession":"Previous session","ledger.drawer.recentSession":"Recent conversation","ledger.drawer.topicLabel":"Topic","ledger.drawer.cardTitle":"Compressed stage summary","ledger.drawer.rawLabel":"Source conversation excerpt","ledger.drawer.emptyBullets":"No fold summary items stored yet for this project.","ledger.drawer.expandRaw":"Show excerpt","ledger.drawer.collapseRaw":"Hide excerpt","ledger.drawer.loadingRaw":"Loading source excerpt…","ledger.drawer.rawUnavailable":"No expandable Strata conversation excerpt is linked yet.","ledger.drawer.footTrio":"Fold summaries in this project: {n} · expand the original on demand","ledger.drawer.footSolo":"Standalone mode · Strata optional","ledger.drawer.jumpSource":"Open conversation ›","ledger.emptyGuide":"Start chatting or add project constraints and todos anytime; progress updates summarize here automatically.","ledger.undo.restoredDelete":"Delete reverted","ledger.tag.autoAdded":"Auto-noted","ledger.tag.replaced":"Just replaced","ledger.tag.autoDone":"Auto-checked","ledger.tag.replacedTitle":"Was \"{old}\"","ledger.auto.addMemory":"Noted project memory \"{text}\"","ledger.auto.replaceTrio":"Replaced \"{old}\" with the new agreement; the old global memory entry is marked as outdated","ledger.auto.replace":"Replaced \"{old}\" with the new agreement","ledger.auto.addTodo":"Added todo \"{text}\"","ledger.auto.doneTodo":"Checked off todo \"{text}\"","ledger.undone.addMemory":"Reverted: {text}","ledger.undone.replaceTrio":"Reverted; \"{old}\" is back and its global memory entry is no longer outdated","ledger.undone.replace":"Reverted; \"{old}\" is back","ledger.undone.addTodo":"Todo reverted: {text}","ledger.undone.doneTodo":"Reverted; \"{text}\" is open again","ledger.auto.switch":"Note as you chat","ledger.auto.switchTitle":"Updates this panel when chat states a new agreement, a change of mind, a new todo or a finished one; small talk is ignored and every entry can be reverted","ledger.auto.switchOn":"Note as you chat is on","ledger.auto.switchOff":"Note as you chat is off","ledger.footer.solo":"Strata and Mem0 not installed: fold summaries and global memory are hidden","ledger.search.open":"Search this project's history","ledger.search.placeholder":"Search project memory, fold summaries, todos…","ledger.search.placeholderSolo":"Search project memory, todos…","ledger.search.scopeTrio":"Only within \"{project}\": project memory, fold summaries, todos","ledger.search.scopeSolo":"Only within \"{project}\": project memory, todos (Strata not installed, so no fold summaries)","ledger.search.count":"Results: {n}, newest first","ledger.search.empty":"Nothing found for \"{q}\"","ledger.search.hint":"Type a keyword to search what earlier chats in this project left behind","ledger.search.esc":"Esc to close","ledger.search.loading":"Searching…","ledger.search.typeMemoryActive":"Project memory · in use","ledger.search.typeMemoryStopped":"Project memory · stopped","ledger.search.typeFold":"Fold summary","ledger.search.typeTodoDone":"Todo · done","ledger.search.typeTodoOpen":"Todo · open","ledger.search.notedIn":"Noted in \"{title}\"","ledger.search.notedInAuto":"Noted in \"{title}\" (automatically)","ledger.search.notedAuto":"Noted automatically from chat","ledger.search.stoppedFor":"Stopped: changed to \"{text}\"","ledger.search.replacedFrom":"Replaced \"{text}\"","ledger.search.globalExpired":"The global memory entry for this is marked as outdated","ledger.search.at":"Time: {time}","dock.contextHigh":"This chat's context is getting full. You can start a new chat with your progress","ledger.relay.start":"New chat with progress","ledger.relay.hintHigh":"This chat has run {n} turns and its context is getting full","ledger.relay.hintTrio":"Continue in a clean chat without losing progress","ledger.relay.hintSolo":"Slate only: what carries over has no fold summary","ledger.relay.failed":"Could not start a new chat. Try again in a moment","ledger.relay.cardDone":"Progress carried over, continuing \"{title}\"","ledger.relay.cardPending":"Your first message will carry the progress of \"{title}\"","ledger.relay.cardSubFold":"Fold summary · project memory: {m} · open todos: {t}; the original chat stays as it is","ledger.relay.cardSubRecap":"2-line progress recap · project memory: {m} · open todos: {t}; the original chat stays as it is","ledger.relay.view":"What was carried","ledger.relay.backToSource":"Back to original chat","ledger.relay.backToSourceLink":"Back to original chat ›","ledger.relay.pageFrom":"Continuing \"{title}\"","ledger.relay.stageFold":"Fold summary","ledger.relay.stageRecap":"Recent progress (by Slate)","ledger.relay.memories":"Project memory: {n}","ledger.relay.todos":"Open todos: {n}","ledger.relay.none":"None","ledger.relay.keep":"The original chat stays as it is","ledger.crossSync.strip":"Synced the latest from \"{title}\"","ledger.crossSync.title":"Another chat in this project reached something new; it was quietly included with your message this turn","ledger.summary.copy":"Copy summary","ledger.summary.copied":"Copied","ledger.summary.projLine":"[{project}]","ledger.summary.recapHeading":"Progress recap","ledger.summary.memoryHeading":"Project memory","ledger.summary.todoHeading":"Open todos","ledger.summary.none":"None","ledger.summary.globalSuffix":" (saved to global memory)"};
      const DICTIONARIES = { zh, en };

      /**
       * Normalize a BCP-47 / POSIX locale tag to `'zh'`, `'en'`, or `''` (when empty/missing).
       * Maps `zh`, `zh-CN`, `zh-TW`, `zh-Hans`, `zh-Hant`, `zh_CN`, etc. to `'zh'`,
       * and any other non-empty locale string to `'en'`.
       *
       * @param {unknown} raw
       * @returns {'zh' | 'en' | ''}
       */
      function normalizeLocale(raw) {
        if (typeof raw !== 'string') return '';
        const clean = raw.trim();
        if (!clean) return '';
        if (/^zh(?:[-_]|$)/i.test(clean)) return 'zh';
        return 'en';
      }

      /**
       * Resolve active UI locale strictly following priority:
       * `storedLocale -> hostLocale -> docLang -> navLang -> 'zh'`.
       *
       * @param {{ storedLocale?: string, hostLocale?: string, docLang?: string, navLang?: string }} [sources]
       * @returns {'zh' | 'en'}
       */
      function detectLocale(sources = {}) {
        const input = sources && typeof sources === 'object' ? sources : {};
        return (
          normalizeLocale(input.storedLocale) ||
          normalizeLocale(input.hostLocale) ||
          normalizeLocale(input.docLang) ||
          normalizeLocale(input.navLang) ||
          'zh'
        );
      }

      /**
       * Create a translator function `t(key, vars)` for the given locale.
       * Supports `{name}` placeholder interpolation and falls back from target locale -> `'en'` -> `key`.
       *
       * @param {string} [locale]
       * @returns {(key: string, vars?: Record<string, unknown>) => string}
       */
      function createTranslator(locale = 'zh') {
        const lang = normalizeLocale(locale) || 'zh';
        const primary = DICTIONARIES[lang] || en;

        return function t(key, vars) {
          const keyStr = String(key);
          const template = Object.prototype.hasOwnProperty.call(primary, keyStr)
            ? primary[keyStr]
            : Object.prototype.hasOwnProperty.call(en, keyStr)
              ? en[keyStr]
              : keyStr;

          if (!vars || typeof vars !== 'object') {
            return template;
          }

          return String(template).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => {
            if (!Object.prototype.hasOwnProperty.call(vars, name)) return match;
            const value = vars[name];
            return value === undefined || value === null ? '' : String(value);
          });
        };
      }
      return { zh, en, DICTIONARIES, normalizeLocale, detectLocale, createTranslator };
    })();
// ---- src/client.js
const React = require('react');
const h = React.createElement;
const { useEffect, useMemo, useState } = React;
let ReactDOM = null;
try {
  ReactDOM = require('react-dom');
} catch {
  ReactDOM = null;
}

function renderInBodyPortal(node) {
  if (!node) return null;
  const createPortalFn = ReactDOM && typeof ReactDOM.createPortal === 'function'
    ? ReactDOM.createPortal
    : (typeof globalThis !== 'undefined' && globalThis.ReactDOM && typeof globalThis.ReactDOM.createPortal === 'function'
        ? globalThis.ReactDOM.createPortal
        : null);
  if (createPortalFn && typeof document !== 'undefined' && document.body) {
    return createPortalFn(node, document.body);
  }
  return node;
}

const name = 'dsh-slate';
const inject = [
  'slots',
  'uiWorkspace',
  'connection',
];

const TYPE_ID = 'dsh-slate';
const RPC_RELATIVE_PATH = 'api/dsh-slate/rpc';
const SSE_RELATIVE_PATH = 'api/dsh-slate/events';
const LOCALE_STORAGE_KEY = 'dsh-slate:locale';
const POLL_BACKOFF_STEPS = [3000, 6000, 12000];
const INITIAL_RIGHTBAR_WIDTH = 420;

let initialWidthApplied = false;

/**
 * Resolve a document-relative Slate API path (e.g. `api/dsh-slate/rpc`) against the
 * active deployment prefix so both root (`/`) and reverse-proxy subpaths (`/dsh/`,
 * `/dsh`, `/dsh/index.html`, `/dsh/session/abc`) resolve without losing the prefix.
 *
 * Resolution rules:
 * 1. If an explicit `<base href>` tag is present, resolve against `document.baseURI`
 *    (normalizing extensionless directory paths to end with `/`).
 * 2. Otherwise derive from `window.location.href` (falling back to `document.baseURI`):
 *    - Strip known DSH SPA session subroutes (`/session/<id>`, `/sessions/<id>`) while
 *      preserving any prefix before them (`/dsh/session/abc` -> `/dsh/`).
 *    - Strip trailing HTML/file names (`/dsh/index.html` -> `/dsh/`).
 *    - Treat extensionless paths without a trailing slash (`/dsh`) as a directory (`/dsh/`).
 *
 * @param {string} relativePath
 * @param {{ baseUrl?: string, hasBaseTag?: boolean }} [env]
 * @returns {string}
 */
function resolveApiUrl(relativePath, env) {
  const cleanRel = String(relativePath || '').replace(/^\/+/, '');
  const hasExplicitBase =
    typeof env?.hasBaseTag === 'boolean'
      ? env.hasBaseTag
      : Boolean(
          typeof document !== 'undefined' &&
            typeof document.querySelector === 'function' &&
            document.querySelector('base[href]')
        );

  const rawBase =
    (typeof env?.baseUrl === 'string' && env.baseUrl) ||
    (hasExplicitBase && typeof document !== 'undefined' && document.baseURI) ||
    (typeof window !== 'undefined' && window.location && window.location.href) ||
    (typeof location !== 'undefined' && location.href) ||
    (typeof document !== 'undefined' && document.baseURI) ||
    '';

  if (!rawBase) {
    return `/${cleanRel}`;
  }

  let base;
  try {
    base = new URL(rawBase);
  } catch {
    return `/${cleanRel}`;
  }

  base.search = '';
  base.hash = '';

  if (hasExplicitBase) {
    if (!base.pathname.endsWith('/')) {
      const lastSeg = base.pathname.split('/').pop() || '';
      if (!lastSeg.includes('.')) {
        base.pathname = `${base.pathname}/`;
      }
    }
    return new URL(cleanRel, base).toString();
  }

  let pathname = base.pathname || '/';
  const spaSessionRoute = /\/(?:session|sessions)\/.+$/i;
  if (spaSessionRoute.test(pathname)) {
    pathname = pathname.replace(spaSessionRoute, '/');
  } else if (!pathname.endsWith('/')) {
    const lastSeg = pathname.split('/').pop() || '';
    if (/\.[^./]+$/.test(lastSeg)) {
      pathname = pathname.slice(0, pathname.lastIndexOf('/') + 1) || '/';
    } else {
      pathname = `${pathname}/`;
    }
  }

  base.pathname = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return new URL(cleanRel, base).toString();
}

function isLiveHostOrigin(loc) {
  const proto = typeof loc?.protocol === 'string' ? loc.protocol.toLowerCase() : '';
  return proto === 'http:' || proto === 'https:' || proto === 'dsh-app:';
}

function readStoredLocale() {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      return localStorage.getItem(LOCALE_STORAGE_KEY) || '';
    }
  } catch {
    // Ignore storage access restrictions.
  }
  return '';
}


function randomClientId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // Fall through.
  }
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Module-level snapshot feed (SPEC §5.1): one SSE connection per Client window,
 * shared by the sidebar tab and (M4) the Composer Dock. While SSE is healthy the
 * Client never polls; on disconnect it polls `getSnapshot` with 3s → 6s → 12s
 * backoff and pauses while the page is hidden.
 *
 * State: `{ snapshot: object | null, status: 'idle' | 'connecting' | 'live' | 'degraded', failures: number }`.
 * `failures` counts consecutive failed snapshot fetches (M4: 2 → "status unavailable").
 *
 * @param {{ callRpc: (endpoint: string, payload?: object) => Promise<any>, isLiveHttp: boolean }} deps
 */
function createSnapshotFeed({ callRpc, isLiveHttp }) {
  const clientId = randomClientId();
  const listeners = new Set();
  let state = { snapshot: null, status: 'idle', failures: 0 };
  let source = null;
  let sseHealthy = false;
  let pollTimer = null;
  let backoffIndex = 0;
  let inFlight = false;
  let started = false;

  const canUseSse = () => Boolean(isLiveHttp && typeof EventSource !== 'undefined');
  const isHidden = () => typeof document !== 'undefined' && Boolean(document.hidden);

  const emit = (patch) => {
    state = { ...state, ...patch };
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        // Isolate subscriber errors.
      }
    }
  };

  const acceptSnapshot = (next) => {
    if (!next || typeof next !== 'object') return;
    const prev = state.snapshot;
    if (prev && prev.revision === next.revision && prev.reconciledAt === next.reconciledAt) {
      if (state.failures !== 0) emit({ failures: 0 });
      return;
    }
    emit({ snapshot: next, failures: 0 });
  };

  const clearPollTimer = () => {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  };

  const pollOnce = async () => {
    if (inFlight) return false;
    inFlight = true;
    try {
      acceptSnapshot(await callRpc('getSnapshot', {}));
      return true;
    } catch {
      emit({ failures: state.failures + 1 });
      return false;
    } finally {
      inFlight = false;
    }
  };

  const closeSource = () => {
    if (!source) return;
    try {
      source.close();
    } catch {
      // Ignore close errors.
    }
    source = null;
  };

  const schedulePoll = () => {
    clearPollTimer();
    if (!started || sseHealthy || isHidden()) return;
    const delay = POLL_BACKOFF_STEPS[Math.min(backoffIndex, POLL_BACKOFF_STEPS.length - 1)];
    pollTimer = setTimeout(async () => {
      pollTimer = null;
      if (!started || sseHealthy || isHidden()) return;
      const ok = await pollOnce();
      if (!started || sseHealthy) return;
      if (ok && canUseSse() && (!source || source.readyState === 2)) openSource();
      backoffIndex = Math.min(backoffIndex + 1, POLL_BACKOFF_STEPS.length - 1);
      schedulePoll();
    }, delay);
  };

  const enterDegraded = () => {
    sseHealthy = false;
    if (state.status !== 'degraded') {
      backoffIndex = 0;
      emit({ status: 'degraded' });
    }
    if (pollTimer === null) schedulePoll();
  };

  function openSource() {
    if (!started || !canUseSse()) return;
    closeSource();
    const qs = new URLSearchParams({ clientId });
    const es = new EventSource(`${resolveApiUrl(SSE_RELATIVE_PATH)}?${qs.toString()}`);
    source = es;
    if (state.status !== 'live') emit({ status: 'connecting' });
    const markHealthy = () => {
      if (source !== es) return;
      sseHealthy = true;
      backoffIndex = 0;
      clearPollTimer();
      if (state.status !== 'live') emit({ status: 'live' });
    };
    es.addEventListener('open', () => {
      markHealthy();
      // A stream (re)opened while the page is hidden must not count as visible.
      if (isHidden()) reportPresence();
    });
    es.addEventListener('snapshot', (event) => {
      if (source !== es) return;
      markHealthy();
      try {
        acceptSnapshot(JSON.parse(event.data));
      } catch {
        // Ignore malformed payloads.
      }
    });
    es.addEventListener('error', () => {
      if (source !== es) return;
      if (es.readyState === 1) return;
      enterDegraded();
    });
  }

  // §2.4.3 / §5.2: an open SSE stream counts as a visible window; tell the Host when the
  // page is hidden or shown again so timed reconciles pause and resume.
  const reportPresence = () => {
    if (!isLiveHttp) return;
    Promise.resolve()
      .then(() => callRpc('presence', { clientId, visible: !isHidden() }))
      .catch(() => {});
  };

  const onVisibility = () => {
    if (!started) return;
    reportPresence();
    if (isHidden()) {
      clearPollTimer();
      return;
    }
    if (!sseHealthy) {
      void pollOnce().then((ok) => {
        if (!started || sseHealthy) return;
        if (ok && canUseSse() && (!source || source.readyState === 2)) openSource();
        schedulePoll();
      });
    }
  };

  const start = () => {
    if (started) return;
    started = true;
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (canUseSse()) {
      openSource();
    } else if (isLiveHttp) {
      void pollOnce();
      enterDegraded();
    }
  };

  const stop = () => {
    if (!started) return;
    started = false;
    sseHealthy = false;
    clearPollTimer();
    closeSource();
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
    emit({ status: 'idle' });
  };

  return {
    clientId,
    getState: () => state,
    /** Subscribe to state changes; the first subscriber opens the stream, the last closes it. */
    subscribe(listener) {
      listeners.add(listener);
      start();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    /** One-off fetch (e.g. refresh button) without touching SSE. */
    refreshNow: () => pollOnce(),
  };
}

/**
 * M11 (§4.2.4): the Client's `uiSession`, when the host provides it. Optional: it is not in
 * `inject`, so the plugin still loads without it; the inbox then offers "Open session" only.
 */
function createUiSessionHolder() {
  let current = null;
  const listeners = new Set();
  const notify = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        // Isolate subscriber errors.
      }
    }
  };
  return {
    get: () => current,
    set(next) {
      current = next || null;
      notify();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

function useFeedState(feed) {
  const [state, setState] = useState(() => feed.getState());
  useEffect(() => {
    const sync = () => setState(feed.getState());
    const unsubscribe = feed.subscribe(sync);
    sync();
    return unsubscribe;
  }, [feed]);
  return state;
}

function createSlateApi(callRpc) {
  return {
    setProjectMode: (payload) => callRpc('setProjectMode', payload),
    getRules: (payload) => callRpc('getRules', payload || {}),
    revokeRule: (payload) => callRpc('revokeRule', payload),
    restoreRule: (payload) => callRpc('restoreRule', payload),
    revertRules: (payload) => callRpc('revertRules', payload),
    detectDecisionModels: (payload) => callRpc('detectDecisionModels', payload || {}),
    testDecisionModel: (payload) => callRpc('testDecisionModel', payload || {}),
    getOverlayState: (payload) => callRpc('getOverlayState', payload || {}),
    undoDocEdit: (payload) => callRpc('undoDocEdit', payload),
    approvePendingEdit: (payload) => callRpc('approvePendingEdit', payload),
    rejectPendingEdit: (payload) => callRpc('rejectPendingEdit', payload),
    syncBackfill: (payload) => callRpc('syncBackfill', payload),
    addManualRule: (payload) => callRpc('addManualRule', payload),
    toggleRule: (payload) => callRpc('toggleRule', payload),
    deleteRule: (payload) => callRpc('deleteRule', payload),
    muteInjection: (payload) => callRpc('muteInjection', payload),
    promoteInjectionToRule: (payload) => callRpc('promoteInjectionToRule', payload),
    reinjectReminder: (payload) => callRpc('reinjectReminder', payload),
    resolveFileConflict: (payload) => callRpc('resolveFileConflict', payload),
    setAutonomy: (payload) => callRpc('setAutonomy', payload),
    previewRepoDocsInit: (payload) => callRpc('previewRepoDocsInit', payload),
    commitRepoDocsInit: (payload) => callRpc('commitRepoDocsInit', payload),
    acknowledgeExternalEdits: (payload) => callRpc('acknowledgeExternalEdits', payload),
    inspectStrataArchive: (payload) => callRpc('inspectStrataArchive', payload),
    promoteRuleToMem0: (payload) => callRpc('promoteRuleToMem0', payload),
    setMutePolicy: (payload) => callRpc('setMutePolicy', payload),
    addLedgerMemory: (payload) => callRpc('addLedgerMemory', payload),
    deleteLedgerMemory: (payload) => callRpc('deleteLedgerMemory', payload),
    restoreLedgerMemory: (payload) => callRpc('restoreLedgerMemory', payload),
    promoteLedgerMemory: (payload) => callRpc('promoteLedgerMemory', payload),
    unpromoteLedgerMemory: (payload) => callRpc('unpromoteLedgerMemory', payload),
    addLedgerTodo: (payload) => callRpc('addLedgerTodo', payload),
    toggleLedgerTodo: (payload) => callRpc('toggleLedgerTodo', payload),
    deleteLedgerTodo: (payload) => callRpc('deleteLedgerTodo', payload),
    readStrataFoldDetail: (payload) => callRpc('readStrataFoldDetail', payload),
    undoLedgerActivity: (payload) => callRpc('undoLedgerActivity', payload),
    searchLedger: (payload) => callRpc('searchLedger', payload),
    startRelaySession: (payload) => callRpc('startRelaySession', payload),
    setAutoLedger: (payload) => callRpc('setAutoLedger', payload),
  };
}

function apply(ctx) {
  ctx.effect(() => {
    const style = document.createElement('style');
    style.dataset.dshSlateStyles = 'true';
    style.textContent = typeof STYLE_CSS === 'string' ? STYLE_CSS : '';
    document.head.appendChild(style);
    return () => style.remove();
  }, 'dsh-slate: overlay styles');

  // Locale: localStorage -> host ctx.locale -> <html lang> -> navigator.language -> 'zh'
  let hostLocale = ctx.get?.('locale')?.getSnapshot?.()?.active || '';
  const storedLocale = readStoredLocale();

  const computeEffectiveLocale = () =>
    SLATE_I18N.detectLocale({
      storedLocale,
      hostLocale,
      docLang: typeof document !== 'undefined' ? document.documentElement?.lang || '' : '',
      navLang: typeof navigator !== 'undefined' ? navigator.language || '' : '',
    });

  let currentLocale = computeEffectiveLocale();
  const localeListeners = new Set();

  const notifyLocaleChange = () => {
    const next = computeEffectiveLocale();
    if (next === currentLocale) return;
    currentLocale = next;
    for (const fn of [...localeListeners]) {
      try {
        fn(currentLocale);
      } catch {
        // Isolate subscriber errors.
      }
    }
  };

  const getLocale = () => currentLocale;
  const subscribeLocale = (listener) => {
    localeListeners.add(listener);
    return () => {
      localeListeners.delete(listener);
    };
  };

  if (typeof ctx.inject === 'function') {
    ctx.inject(['locale'], (locCtx) => {
      const syncHostLocale = () => {
        const nextHost = locCtx.locale?.getSnapshot?.()?.active || '';
        if (nextHost === hostLocale) return;
        hostLocale = nextHost;
        notifyLocaleChange();
      };
      syncHostLocale();
      if (typeof locCtx.effect === 'function' && typeof locCtx.locale?.subscribe === 'function') {
        locCtx.effect(() => locCtx.locale.subscribe(syncHostLocale), 'dsh-slate: locale sync');
      }
    });
  }

  const isLiveHttp = isLiveHostOrigin(typeof location !== 'undefined' ? location : null);

  const callRpc = async (endpoint, payload) => {
    const t = SLATE_I18N.createTranslator(getLocale());
    const response = await fetch(resolveApiUrl(RPC_RELATIVE_PATH), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint, payload }),
    });
    if (!response.ok) {
      const err = new Error(t('error.requestFailedHttp', { endpoint, status: response.status }));
      err.httpStatus = response.status;
      throw err;
    }
    const res = await response.json();
    if (!res || !res.ok) {
      const err = new Error(res?.error?.message || t('error.requestFailed', { endpoint }));
      if (res?.error?.code) err.code = res.error.code;
      throw err;
    }
    return res.value;
  };

  const api = createSlateApi(callRpc);

  const openSession = (targetSessionId) => {
    if (!targetSessionId) return;
    try {
      ctx.uiWorkspace?.openSession?.(targetSessionId);
    } catch {
      // Navigation is optional.
    }
  };

  const feed = createSnapshotFeed({ callRpc, isLiveHttp });

  // Track window hide/return >= 3 min for Claude Code style Recap capsule (0.3.2).
  const recapTracker = (() => {
    const KEY = 'dsh-slate:recap-away';
    const AWAY_MS_3M = 3 * 60_000;
    const listeners = new Set();
    let current = { v: 1, hiddenAt: 0, awayMinutes: 0 };
    const readStore = () => {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && parsed.v === 1) return parsed;
      } catch {}
      return { v: 1, hiddenAt: 0, awayMinutes: 0 };
    };
    const writeStore = (next) => {
      current = next;
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
    };
    const notify = (mins) => {
      for (const fn of [...listeners]) {
        try {
          fn(mins);
        } catch {}
      }
    };
    const onHidden = () => {
      const s = readStore();
      writeStore({ v: 1, hiddenAt: s.hiddenAt > 0 ? s.hiddenAt : Date.now(), awayMinutes: s.awayMinutes || 0 });
    };
    const onVisible = () => {
      const s = readStore();
      const nowMs = Date.now();
      if (s.hiddenAt > 0 && nowMs - s.hiddenAt >= AWAY_MS_3M) {
        const mins = Math.max(3, Math.floor((nowMs - s.hiddenAt) / 60_000));
        writeStore({ v: 1, hiddenAt: 0, awayMinutes: mins });
        notify(mins);
      } else if (s.hiddenAt > 0) {
        writeStore({ v: 1, hiddenAt: 0, awayMinutes: 0 });
      }
    };
    if (typeof document !== 'undefined') {
      ctx.effect(() => {
        const onVis = () => (document.hidden ? onHidden() : onVisible());
        document.addEventListener('visibilitychange', onVis);
        if (typeof window !== 'undefined') window.addEventListener('pagehide', onHidden);
        return () => {
          document.removeEventListener('visibilitychange', onVis);
          if (typeof window !== 'undefined') window.removeEventListener('pagehide', onHidden);
        };
      }, 'dsh-slate: recap tracker');
    }
    return {
      getAwayMinutes: () => current.awayMinutes || 0,
      clearAway: () => writeStore({ v: 1, hiddenAt: 0, awayMinutes: 0 }),
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  })();

  // ---- Composer Dock (conversation.composer.dock, order 0) & v3 Floating Ledger
  // Both reuse the module-level `feed`: no second SSE.
  SLATE_M4.mountSlateDock(ctx, { feed, api, openSession, getLocale, subscribeLocale, recapTracker });
  SLATE_M4.mountSlateSettings(ctx, { feed, callRpc, api, openSession, getLocale, subscribeLocale });
}

module.exports = { name, inject, apply, renderInBodyPortal };

// ---- src/plain-text.js
/**
 * Plain text for everything Slate shows or copies (summaries, the progress recap, the recap
 * capsule, relay notes): Markdown is removed before any truncation, so a cut never lands inside
 * a backtick, a `**` pair or a link. Pure; shared by the server and the Client bundle.
 */
function stripInlineMarkdown(text) {
  let s = String(text ?? '');
  if (!/[`*_~#>\[\]]|^\s*(?:[-+]|\d+[.)])\s/m.test(s)) return s;
  s = s
    // Fenced code: keep the words inside, drop the fences and the language tag.
    .replace(/```[^\n`]*\n?([\s\S]*?)(?:```|$)/g, ' $1 ')
    // Images and links: keep the label.
    .replace(/!\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\[([^\]\n]+)\]\((?:[^()\s]|\([^()\s]*\))+(?:\s+"[^"\n]*")?\)/g, '$1')
    // Line starts: headings, quotes, list markers, task boxes.
    .replace(/^[ \t]{0,3}(?:#{1,6}[ \t]+|>[ \t]?)/gm, '')
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?(?=\S)/gm, '')
    // Emphasis pairs.
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])/g, '$1$2')
    .replace(/(^|[^\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w])/g, '$1$2')
    // What is left of code spans and unpaired markers.
    .replace(/`+/g, '')
    .replace(/\*{2,}|~{2,}/g, '');
  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

/** Remove a placeholder or marker cut in half at the end of a truncated line (`[pa…`, `{{ACC…`). */
function trimCutMarker(text) {
  return String(text ?? '').replace(/\s*(?:\[[^\]\n]{0,24}|\{\{[^}\s]{0,40}|\{[^}\s]{0,8}|<[a-z/][^>\s]{0,16})$/i, '').trimEnd();
}

/** Plain text clipped to `max` characters with `…`, never inside Markdown or a marker. */
function plainClip(text, max) {
  const s = stripInlineMarkdown(text).replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  if (!max || chars.length <= max) return s;
  return `${trimCutMarker(chars.slice(0, Math.max(1, max - 1)).join('').trimEnd())}…`;
}

// ---- src/ui/overlay-model.js
/**
 * Pure state helpers for the M1 4-tab status overlay and 4s handoff light toast (0.3.0 PR-M1-C).
 * Zero DOM / React dependencies; shared between the Client bundle and Node tests.
 */
const OVERLAY_TABS = Object.freeze(['overview', 'docs', 'rules', 'eco']);
const OVERLAY_AUTONOMY_CHOICES = Object.freeze(['auto', 'default', 'confirm']);
const OVERLAY_DOC_SECTIONS = Object.freeze(['spec', 'context', 'decision', 'progress']);
const HANDOFF_TOAST_MS = 4000;
const HANDOFF_FRESH_MS = 15000;
function ovNormalizeTab(tab) {
  return OVERLAY_TABS.includes(tab) ? tab : 'overview';
}
function ovNormalizeAutonomy(value) {
  return OVERLAY_AUTONOMY_CHOICES.includes(value) ? value : 'default';
}
function ovFormatTime(at) {
  if (at == null || at === '') return '--:--';
  const ms = typeof at === 'number' ? at : Date.parse(at);
  if (!Number.isFinite(ms) || ms <= 0) return '--:--';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function ovResolveProjectId({ requestedProjectId = null, currentSessionId = null, snapshot = null, overlayState = null } = {}) {
  const reqPid = typeof requestedProjectId === 'string' ? requestedProjectId.trim() : '';
  if (reqPid) {
    return reqPid;
  }
  const projects = Array.isArray(overlayState?.projects) ? overlayState.projects : [];
  const knownIds = new Set(projects.map((p) => p?.projectId).filter(Boolean));
  if (currentSessionId && Array.isArray(snapshot?.sessions)) {
    const cur = snapshot.sessions.find((s) => s && s.id === currentSessionId);
    const sidPid = cur?.projectId;
    if (sidPid && sidPid !== 'unassigned' && (knownIds.size === 0 || knownIds.has(sidPid))) {
      return sidPid;
    }
  }
  if (overlayState?.projectId && (knownIds.size === 0 || knownIds.has(overlayState.projectId))) {
    return overlayState.projectId;
  }
  const managed = projects.find((p) => p && p.managed);
  if (managed?.projectId) return managed.projectId;
  return projects[0]?.projectId || null;
}
function ovAnonymousProjectName(projectId, fallbackName = '') {
  const raw = typeof projectId === 'string' ? projectId.trim() : '';
  if (raw.length > 6) return `Project ${raw.slice(-6)}`;
  return fallbackName || 'Project';
}
function ovExtractFolderInfo(rawPath) {
  if (typeof rawPath !== 'string') return { folder: '', parent: '' };
  const trimmed = rawPath.trim();
  if (!trimmed) return { folder: '', parent: '' };
  const isUnc = /^[\\/]{2}/.test(trimmed);
  const withoutDrive = !isUnc ? trimmed.replace(/^[A-Za-z]:/, '') : trimmed;
  const clean = withoutDrive.replace(/[\\/]+$/, '');
  if (!clean) return { folder: '', parent: '' };
  const parts = clean.split(/[\\/]+/).filter(Boolean);
  const cleanParts = parts.filter((seg, idx) => {
    if (idx === 0 && seg === '~') return false;
    return true;
  });
  if (isUnc && cleanParts.length <= 1) return { folder: '', parent: '' };
  if (cleanParts.length === 0) return { folder: '', parent: '' };
  const folder = cleanParts[cleanParts.length - 1] || '';
  if (!folder || folder === '.' || folder === '..') return { folder: '', parent: '' };
  const parentIdx = cleanParts.length - 2;
  let parent = parentIdx >= 0 ? cleanParts[parentIdx] : '';
  if (!parent || parent === '.' || parent === '..' || /^(?:users|home)$/i.test(parent)) {
    parent = '';
  } else if (isUnc && parentIdx === 0) {
    parent = '';
  } else if (parentIdx === 1 && /^(?:users|home)$/i.test(cleanParts[0])) {
    parent = '';
  }
  return { folder, parent };
}
function ovSanitizeProjectLabel(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/[\\/]/.test(trimmed) || /^[A-Za-z]:/.test(trimmed) || trimmed === '.' || trimmed === '..' || trimmed === '~') {
    return ovExtractFolderInfo(trimmed).folder;
  }
  return trimmed;
}
function ovResolveSafeLabelParts(nameCandidates = [], rootCandidates = [], isSafe = null) {
  const safeInput = (val) => {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed) return '';
    if (typeof isSafe === 'function' && !isSafe(trimmed)) return '';
    return trimmed;
  };
  let rootFolder = '';
  let rootParent = '';
  for (const rawRoot of rootCandidates) {
    const safeRoot = safeInput(rawRoot);
    if (!safeRoot) continue;
    const info = ovExtractFolderInfo(safeRoot);
    if (!info.folder) continue;
    rootFolder = typeof isSafe === 'function' && !isSafe(info.folder) ? '' : info.folder;
    rootParent = info.parent && (typeof isSafe !== 'function' || isSafe(info.parent)) ? info.parent : '';
    if (rootFolder) break;
  }
  let explicitName = '';
  let explicitParent = '';
  for (const raw of nameCandidates) {
    const safeRaw = safeInput(raw);
    if (!safeRaw) continue;
    const isConfirmedRootFolder = rootFolder && !/[\\/]/.test(safeRaw) && safeRaw === rootFolder;
    const label = isConfirmedRootFolder ? safeRaw : ovSanitizeProjectLabel(safeRaw);
    if (!label) continue;
    if (typeof isSafe === 'function' && !isSafe(label)) continue;
    explicitName = label;
    if (label !== safeRaw) {
      const parent = ovExtractFolderInfo(safeRaw).parent;
      explicitParent = parent && (typeof isSafe !== 'function' || isSafe(parent)) ? parent : '';
    }
    break;
  }
  return {
    baseName: explicitName || rootFolder || '',
    parent: explicitParent || rootParent || '',
  };
}
function ovDisambiguateProjectEntries(entries) {
  const baseCounts = new Map();
  for (const item of entries) {
    baseCounts.set(item.baseName, (baseCounts.get(item.baseName) || 0) + 1);
  }
  const groups = new Map();
  for (const item of entries) {
    if (!item.isFallback && (baseCounts.get(item.baseName) || 0) > 1) {
      if (!groups.has(item.baseName)) groups.set(item.baseName, []);
      groups.get(item.baseName).push(item);
    }
  }
  const allBaseNames = new Set(entries.map((e) => e.baseName));
  const claimed = new Set();
  const provisional = new Array(entries.length);
  for (let i = 0; i < entries.length; i += 1) {
    const item = entries[i];
    if ((baseCounts.get(item.baseName) || 0) === 1) {
      provisional[i] = item.baseName;
      claimed.add(item.baseName);
    }
  }
  for (let i = 0; i < entries.length; i += 1) {
    if (provisional[i] !== undefined) continue;
    const item = entries[i];
    const peers = (!item.isFallback ? groups.get(item.baseName) : null) || [];
    if (!item.isFallback && item.parent) {
      const parentUnique = peers.filter((p) => p.parent === item.parent).length === 1;
      const candidate = `${item.baseName} (${item.parent})`;
      if (parentUnique && !allBaseNames.has(candidate) && !claimed.has(candidate)) {
        provisional[i] = candidate;
        claimed.add(candidate);
        continue;
      }
    }
    const pid = String(item.projectId || '');
    const lengths = [4, 6, 8, 12, pid.length].filter((n, idx, arr) => n > 0 && arr.indexOf(n) === idx);
    let chosen = '';
    for (const len of lengths) {
      const suffix = pid.slice(-len);
      const candidate = `${item.baseName} (${suffix})`;
      const peerSharesSuffix = peers.some((p) => p !== item && String(p.projectId || '').slice(-len) === suffix);
      if (!peerSharesSuffix && !allBaseNames.has(candidate) && !claimed.has(candidate)) {
        chosen = candidate;
        break;
      }
    }
    if (!chosen) {
      for (const len of lengths) {
        const candidate = `${item.baseName} (${pid.slice(-len)})`;
        if (!allBaseNames.has(candidate) && !claimed.has(candidate)) {
          chosen = candidate;
          break;
        }
      }
    }
    if (!chosen) {
      let n = 2;
      while (claimed.has(`${item.baseName} (#${n})`)) n += 1;
      chosen = `${item.baseName} (#${n})`;
    }
    provisional[i] = chosen;
    claimed.add(chosen);
  }
  return entries.map((item, i) => ({
    projectId: item.projectId,
    name: provisional[i],
    baseName: item.baseName,
    parent: item.parent || '',
    isFallback: Boolean(item.isFallback),
  }));
}
function ovProjectDisplayName({ projectId = null, snapshot = null, overlayState = null, fallbackName = '' } = {}) {
  const pid = projectId || overlayState?.projectId || null;
  const trustedOrSanitized = (raw, alreadySanitized) => {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (alreadySanitized && !/[\\/]/.test(trimmed) && trimmed !== '.' && trimmed !== '..' && trimmed !== '~') {
      return trimmed;
    }
    return ovSanitizeProjectLabel(trimmed);
  };
  if (pid && Array.isArray(overlayState?.projects)) {
    const op = overlayState.projects.find((p) => p && p.projectId === pid);
    const opName = trustedOrSanitized(op?.name, true);
    if (opName) return opName;
  }
  const snapSanitized = snapshot?.v === 3;
  const latest = snapshot?.latestHandoff;
  const latestName = pid && latest && latest.projectId === pid ? trustedOrSanitized(latest.projectLabel, snapSanitized) : '';
  let spName = '';
  if (pid && pid !== 'unassigned' && Array.isArray(snapshot?.projects)) {
    const sp = snapshot.projects.find((p) => p && p.projectId === pid);
    spName = trustedOrSanitized(sp?.name, snapSanitized);
  }
  if (spName && (!latestName || (spName !== latestName && spName.startsWith(`${latestName} (`)))) {
    return spName;
  }
  if (latestName) return latestName;
  if (spName) return spName;
  if (pid) {
    return ovAnonymousProjectName(pid, fallbackName);
  }
  return fallbackName || 'Project';
}
function ovSafeErrorKey(err, fallbackKey = 'overlay.actionFailed') {
  const code = typeof err?.code === 'string' ? err.code : '';
  if (code === 'slate/unavailable') return 'overlay.error.unavailable';
  if (code === 'slate/invalid-project') return 'overlay.error.invalidProject';
  if (code === 'slate/invalid-params') return 'overlay.error.invalidParams';
  return fallbackKey;
}
function ovActionFailureSpec(res) {
  const reason = typeof res?.reason === 'string' ? res.reason : '';
  if (reason === 'evidence-mismatch') {
    return {
      key: 'overlay.notice.evidenceMismatch',
      params: { expected: res?.expectedPassCount ?? '?', observed: res?.observedPassed ?? '?' },
      refresh: false,
    };
  }
  if (reason === 'missing-passing-evidence') {
    return {
      key: 'overlay.notice.missingPassingEvidence',
      params: { expected: res?.expectedPassCount ?? '?' },
      refresh: false,
    };
  }
  if (reason === 'cannot-lower-expected-pass-count') {
    return {
      key: 'overlay.notice.cannotLowerExpectedPass',
      params: { expected: res?.expectedPassCount ?? '?' },
      refresh: false,
    };
  }
  if (reason === 'quote-not-found' || reason === 'quote-mismatch') {
    return { key: 'overlay.notice.quoteNotFound', params: undefined, refresh: false };
  }
  if (reason === 'conflict') {
    return { key: 'overlay.notice.conflictBlocked', params: undefined, refresh: true };
  }
  if (reason === 'edit-not-found' || reason === 'not-pending') {
    return { key: 'overlay.notice.notPending', params: undefined, refresh: true };
  }
  if (reason === 'not-applied') {
    return { key: 'overlay.notice.notApplied', params: undefined, refresh: true };
  }
  if (reason === 'nothing-to-undo') {
    return { key: 'overlay.notice.nothingToUndo', params: undefined, refresh: true };
  }
  if (reason === 'duplicate-target-id') {
    return { key: 'overlay.notice.duplicateTargetId', params: undefined, refresh: true };
  }
  if (reason === 'rule-not-found') {
    return { key: 'overlay.notice.ruleNotFound', params: undefined, refresh: true };
  }
  if (reason === 'injection-not-found') {
    return { key: 'overlay.notice.injNotFound', params: undefined, refresh: true };
  }
  if (reason === 'handoff-not-found') {
    return { key: 'overlay.notice.handoffNotFound', params: undefined, refresh: true };
  }
  if (reason === 'empty-rule-text') {
    return { key: 'overlay.notice.emptyRuleText', params: undefined, refresh: false };
  }
  if (reason === 'deliverer-unavailable' || reason === 'empty-notice' || reason === 'delivery-failed' || reason === 'duplicate-notice' || reason === 'budget-exhausted') {
    return { key: 'overlay.notice.reinjectBlocked', params: undefined, refresh: false };
  }
  if (reason === 'missing-repo-root' || reason === 'invalid-repo-root') {
    return { key: 'overlay.notice.missingRepoRoot', params: undefined, refresh: false };
  }
  if (reason === 'repo-root-mismatch' || reason === 'init-token-root-mismatch') {
    return { key: 'overlay.notice.repoRootMismatch', params: undefined, refresh: true };
  }
  if (reason === 'init-token-params-mismatch') {
    return { key: 'overlay.notice.initParamsMismatch', params: undefined, refresh: false };
  }
  if (reason === 'init-token-required' || reason === 'invalid-or-used-init-token' || reason === 'init-token-project-mismatch') {
    return { key: 'overlay.notice.initTokenInvalid', params: undefined, refresh: false };
  }
  if (reason === 'unavailable') {
    return { key: 'overlay.notice.mem0Unavailable', params: undefined, refresh: true };
  }
  if (reason === 'unconfirmed') {
    return { key: 'overlay.notice.mem0Unconfirmed', params: undefined, refresh: false };
  }
  if (reason === 'empty-or-unsafe' || reason === 'invalid-rule-id') {
    return { key: 'overlay.notice.mem0Unsafe', params: undefined, refresh: false };
  }
  if (reason === 'promoted-local-save-failed') {
    return { key: 'overlay.notice.mem0LocalSaveFailed', params: undefined, refresh: true };
  }
  if (reason === 'rule-inactive') {
    return { key: 'overlay.notice.ruleInactive', params: undefined, refresh: true };
  }
  if (reason === 'rule-text-mismatch') {
    return { key: 'overlay.notice.ruleTextMismatch', params: undefined, refresh: true };
  }
  if (reason === 'cannot-mute-handoff') {
    return { key: 'overlay.notice.cannotMuteHandoff', params: undefined, refresh: false };
  }
  return { key: 'overlay.actionFailed', params: undefined, refresh: false };
}

/** Deterministic 64-bit FNV-1a digest shared identically between Client UI and RPC verification. */
function ovTextDigest(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x84222325;
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code ^ ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `d_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}
function ovPendingEdits(overlayState) {
  const edits = Array.isArray(overlayState?.edits) ? overlayState.edits : [];
  return edits.filter((e) => e && e.status === 'pending');
}
function ovSortedEdits(overlayState) {
  const edits = Array.isArray(overlayState?.edits) ? [...overlayState.edits] : [];
  edits.sort((a, b) => (Number(b?.at) || 0) - (Number(a?.at) || 0));
  return edits;
}
function ovUnsyncedBackfills(overlayState) {
  const handoffs = Array.isArray(overlayState?.handoffs) ? overlayState.handoffs : [];
  // 0.3.2: relay pre-saves (`relayPrepared`) are an internal step of 带着进度开新对话, not a
  // decision for the user, so they never count as 待确认.
  return handoffs.filter((h) => h && h.backfilled && !h.synced && !h.relayPrepared);
}
function ovLatestHandoff(overlayState) {
  const handoffs = Array.isArray(overlayState?.handoffs) ? overlayState.handoffs : [];
  if (handoffs.length === 0) return null;
  const sorted = [...handoffs].sort((a, b) => (Number(b?.at) || 0) - (Number(a?.at) || 0));
  return sorted[0] || null;
}
function ovSortedInjections(overlayState) {
  const list = Array.isArray(overlayState?.injections) ? [...overlayState.injections] : [];
  list.sort((a, b) => (Number(b?.at) || 0) - (Number(a?.at) || 0));
  return list;
}
function ovAttentionCount(overlayState) {
  if (!overlayState || typeof overlayState !== 'object') return 0;
  const pending = ovPendingEdits(overlayState).length;
  const conflicts = Array.isArray(overlayState.conflicts) ? overlayState.conflicts.length : 0;
  const backfills = ovUnsyncedBackfills(overlayState).length;
  const externalEdits = Array.isArray(overlayState.externalEdits) ? overlayState.externalEdits.length : 0;
  return pending + conflicts + backfills + externalEdits;
}
function ovDocCounts(overlayState) {
  const doc = overlayState?.doc && typeof overlayState.doc === 'object' ? overlayState.doc : {};
  const counts = { spec: 0, context: 0, decision: 0, progress: 0, total: 0 };
  for (const key of OVERLAY_DOC_SECTIONS) {
    const items = Array.isArray(doc[key]) ? doc[key] : [];
    const active = items.filter((it) => it && it.status !== 'superseded').length;
    counts[key] = active;
    counts.total += active;
  }
  return counts;
}
function ovActiveRulesCount(overlayState) {
  const rules = Array.isArray(overlayState?.rules) ? overlayState.rules : [];
  return rules.filter((r) => r && r.active !== false).length;
}
function ovReinjectTargetSessionId({ projectId = null, currentSessionId = null, snapshot = null } = {}) {
  if (!projectId || !currentSessionId) return null;
  const sessions = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
  const cur = sessions.find((s) => s && s.id === currentSessionId);
  if (!cur || cur.projectId !== projectId) return null;
  return cur.id;
}
function ovDetectHandoffToast({ snapshot = null, overlayState = null, lastSeenId = null, now = Date.now(), fallbackName = 'Project' } = {}) {
  const h = snapshot?.latestHandoff;
  if (!h || typeof h !== 'object' || !h.id) return null;
  if (h.id === lastSeenId) return null;
  const atMs = typeof h.at === 'number' ? h.at : Date.parse(h.at);
  if (!Number.isFinite(atMs) || atMs <= 0) return null;
  const age = now - atMs;
  if (age > HANDOFF_FRESH_MS || age < -5000) return null;
  const projectName = ovProjectDisplayName({
    projectId: h.projectId || null,
    snapshot,
    overlayState,
    fallbackName,
  });
  return {
    id: h.id,
    projectId: h.projectId || null,
    sessionId: h.sessionId || null,
    projectName,
    at: atMs,
    backfilled: Boolean(h.backfilled),
  };
}
function ovFamilyRowInfo(caps, name) {
  const entry = caps?.family?.[name];
  if (entry && typeof entry === 'object' && entry.state) {
    return { state: entry.state, detail: entry.detail || '' };
  }
  if (typeof entry === 'string' && entry) {
    return { state: entry, detail: '' };
  }
  if (name === 'strata' && caps?.strata) return { state: 'linked', detail: caps.strataLines ? 'v2' : 'v1' };
  if (name === 'mem0' && caps?.mem0Context) return { state: 'linked', detail: 'v1' };
  return { state: 'absent', detail: '' };
}

/**
 * Pure helpers for the v3 invisible project ledger, Recap capsule, Strata drawer & copy summary (0.3.2).
 */
const V3_RECAP_AWAY_MINUTES_MIN = 3;
function ovSessionHasSubstantiveConversation(snapshot, currentSessionId) {
  if (!snapshot || !Array.isArray(snapshot.sessions) || !currentSessionId) return false;
  const rec = snapshot.sessions.find((s) => s && s.id === currentSessionId);
  if (!rec) return false;
  if (Number(rec.turn) >= 1) return true;
  if (rec.live === true) return true;
  if (typeof rec.progress === 'string' && rec.progress.trim()) return true;
  if (Array.isArray(rec.evidence) && rec.evidence.length > 0) return true;
  return false;
}
function ovDeterministicPendingSession({ snapshot = null, overlayState = null, currentProjectId = null, currentSessionId = null } = {}) {
  const ledgerPending = overlayState?.v3Ledger?.pendingSession;
  if (ledgerPending && ledgerPending.sessionId && ledgerPending.sessionId !== currentSessionId) {
    return ledgerPending;
  }
  const sessions = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
  let doneCandidate = null;
  for (const s of sessions) {
    if (!s || !s.id || s.id === currentSessionId) continue;
    if (currentProjectId && s.projectId && s.projectId !== currentProjectId) continue;
    if (s.state === 'approval' || s.state === 'question') {
      return {
        sessionId: s.id,
        title: typeof s.title === 'string' ? s.title : '',
        kind: s.state,
      };
    }
    if (s.state === 'done' && !doneCandidate && s.doneAt) {
      const doneAtMs = Date.parse(s.doneAt);
      if (Number.isFinite(doneAtMs) && Date.now() - doneAtMs <= 120_000) {
        doneCandidate = {
          sessionId: s.id,
          title: typeof s.title === 'string' ? s.title : '',
          kind: 'done',
        };
      }
    }
  }
  return doneCandidate;
}
function ovBuildPlainSummaryText(t, { projectName = '', ledger = null } = {}) {
  if (!ledger) return '';
  const nowLine = ledger.progressRecap?.now || t('ledger.recap.emptyNow');
  const nextLine = ledger.progressRecap?.next || t('ledger.recap.emptyNext');
  const memories = Array.isArray(ledger.memories) ? ledger.memories : [];
  const openTodos = Array.isArray(ledger.todos) ? ledger.todos.filter((td) => td && !td.done) : [];
  const none = `- ${t('ledger.summary.none')}`;
  const md = (x) => stripInlineMarkdown(x).replace(/\s+/g, ' ').trim();
  const lines = [
    t('ledger.summary.projLine', { project: projectName || ledger.projectName || '' }),
    '',
    t('ledger.summary.recapHeading'),
    `- ${md(nowLine)}`,
    `- ${md(nextLine)}`,
    '',
    t('ledger.summary.memoryHeading'),
    ...(memories.length
      ? memories.map((m) => `- ${md(m.text)}${m.global && ledger.trioActive ? t('ledger.summary.globalSuffix') : ''}`)
      : [none]),
    '',
    t('ledger.summary.todoHeading'),
    ...(openTodos.length ? openTodos.map((td) => `- ${md(td.text)}`) : [none]),
  ];
  return lines.join('\n');
}

/** ④ 边聊边记: text for the latest auto-ledger operation strip. */
function ovAutoActivityText(t, activity, trioActive = false) {
  const a = activity || {};
  if (a.kind === 'replace_memory') {
    return a.mem0Superseded && trioActive
      ? t('ledger.auto.replaceTrio', { old: a.oldText || '' })
      : t('ledger.auto.replace', { old: a.oldText || '' });
  }
  if (a.kind === 'add_todo') return t('ledger.auto.addTodo', { text: a.text || '' });
  if (a.kind === 'done_todo') return t('ledger.auto.doneTodo', { text: a.text || '' });
  return t('ledger.auto.addMemory', { text: a.text || '' });
}

/** ④ 边聊边记: text after an auto-ledger operation was reverted. */
function ovAutoUndoneText(t, res, trioActive = false) {
  const r = res || {};
  if (r.kind === 'replace_memory') {
    return r.mem0Restored && trioActive
      ? t('ledger.undone.replaceTrio', { old: r.oldText || '' })
      : t('ledger.undone.replace', { old: r.oldText || '' });
  }
  if (r.kind === 'add_todo') return t('ledger.undone.addTodo', { text: r.text || '' });
  if (r.kind === 'done_todo') return t('ledger.undone.doneTodo', { text: r.text || '' });
  return t('ledger.undone.addMemory', { text: r.text || '' });
}

// ---- src/ui/overlay.js
/* Slate v3 Invisible Project Ledger, Recap Capsule, Strata Drawer & Copy Summary (0.3.2).
 *
 * Client-only script fragment bundled by scripts/build.mjs inside the closure
 * after src/client.js and src/ui/overlay-model.js, sharing `React`, `h`, and
 * pure helpers (`ov*`). All user/backend strings render strictly through React text nodes.
 */

function useFocusTrap(active, containerRef, initialFocusRef, onEscape) {
  const returnFocusRef = React.useRef(null);
  const onEscapeRef = React.useRef(onEscape);
  onEscapeRef.current = onEscape;

  React.useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = initialFocusRef?.current || containerRef?.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onEscapeRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !containerRef?.current) return;
      const focusables = [
        ...containerRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ),
      ];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === containerRef.current || !containerRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === containerRef.current || !containerRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      const prev = returnFocusRef.current;
      returnFocusRef.current = null;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        setTimeout(() => {
          const activeEl = document.activeElement;
          if (!activeEl || activeEl === document.body || activeEl === document.documentElement) {
            prev.focus();
          }
        }, 0);
      }
    };
  }, [active, containerRef, initialFocusRef]);
}

function SlateRecapCapsule({
  open,
  awayMinutes = 0,
  expanded = false,
  recapNow = '',
  recapNext = '',
  onToggleExpand,
  onOpenLedger,
  onClose,
  anchorRef,
  locale,
  t,
}) {
  const [boxStyle, setBoxStyle] = React.useState(null);

  const updatePosition = React.useCallback(() => {
    if (!open || typeof window === 'undefined') return;
    const dockRect = anchorRef?.current?.getBoundingClientRect?.();
    const composerHost = anchorRef?.current?.closest?.('form, [data-composer], .composer-box');
    const hostRect = composerHost?.getBoundingClientRect?.();
    const rect = (hostRect && hostRect.width > 0 && hostRect.height > 0) ? hostRect : dockRect;
    let inputRect = null;
    if (typeof document !== 'undefined') {
      const inputs = document.querySelectorAll('[contenteditable="true"], textarea');
      for (let i = 0; i < inputs.length; i++) {
        const r = inputs[i]?.getBoundingClientRect?.();
        if (r && r.width > 120 && r.height > 16 && r.left > 80 && r.top > 100) {
          inputRect = r;
          break;
        }
      }
    }
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setBoxStyle({ left: '16px', bottom: '92px' });
      return;
    }
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const width = Math.min(680, Math.max(260, vw - 24));
    const anchorX = inputRect
      ? Math.round(inputRect.left) - 16
      : (dockRect && dockRect.width > 0
          ? (dockRect.left > 280 ? Math.round(dockRect.left) - 330 : Math.round(dockRect.left))
          : Math.round(rect.left));
    const left = Math.max(12, Math.min(anchorX, vw - width - 12));
    const anchorTop = (hostRect && hostRect.width > 0)
      ? hostRect.top
      : (inputRect ? inputRect.top - 48 : rect.top);
    const bottom = Math.max(16, Math.round(vh - anchorTop + 10));
    setBoxStyle({ left: `${left}px`, bottom: `${bottom}px`, width: `${width}px` });
  }, [open, anchorRef]);

  React.useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, expanded]);

  React.useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, updatePosition, onClose]);

  if (!open) return null;

  const title = awayMinutes >= 3
    ? t('ledger.recapCap.titleAway', { m: awayMinutes })
    : t('ledger.recapCap.titleManual');
  const summaryText = [recapNow || t('ledger.recap.emptyNow'), recapNext || ''].filter(Boolean).map((x) => stripInlineMarkdown(x)).join(' ');

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-v3-recap-cap',
        'data-slate-recap-capsule': 'true',
        role: 'region',
        'aria-label': title,
        tabIndex: 0,
        lang: locale,
        style: boxStyle || { left: '16px', bottom: '92px' },
        onClick: (e) => {
          if (e.target.closest('button')) return;
          onToggleExpand?.();
        },
        onKeyDown: (e) => {
          if (e.target.closest('button')) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand?.();
          }
        },
      },
      h(
        'div',
        { className: 'sl-v3-recap-main' },
        h(
          'div',
          { className: 'sl-v3-recap-head' },
          h('span', { className: 'sl-v3-recap-dot', 'aria-hidden': 'true' }),
          h('span', null, title)
        ),
        h('div', { className: 'sl-v3-recap-text' }, summaryText),
        expanded
          ? h(
              'div',
              { className: 'sl-v3-recap-detail' },
              h('span', null, t('ledger.recapCap.sub')),
              h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-mini-btn',
                  'data-slate-recap-open-panel': 'true',
                  onClick: () => onOpenLedger?.(),
                },
                t('ledger.recapCap.openPanel')
              )
            )
          : null
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'sl-v3-close-x',
          'data-slate-recap-close': 'true',
          title: t('ledger.recapCap.close'),
          'aria-label': t('ledger.recapCap.close'),
          onClick: onClose,
        },
        '×'
      )
    )
  );
}

function ovIsImeEvent(e, composingRef, compEndedAtRef) {
  return Boolean(
    e?.nativeEvent?.isComposing
    || e?.isComposing
    || e?.keyCode === 229
    || composingRef?.current
    || (compEndedAtRef?.current && Date.now() - compEndedAtRef.current < 40)
  );
}

function SlateStatusOverlay({
  open,
  initialProjectId = null,
  onClose,
  onJumpSession,
  sessionId = null,
  feedState,
  api,
  locale,
  t,
  anchorRef,
}) {
  const [selectedProjectId, setSelectedProjectId] = React.useState(null);
  const [overlayState, setOverlayState] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [memInput, setMemInput] = React.useState('');
  const [addingTodo, setAddingTodo] = React.useState(false);
  const [todoInput, setTodoInput] = React.useState('');
  const [undoBar, setUndoBar] = React.useState(null);
  const [dismissedPendingId, setDismissedPendingId] = React.useState('');
  const [foldViewRef, setFoldViewRef] = React.useState(null);
  const [foldDetailLoading, setFoldDetailLoading] = React.useState(false);
  const [foldDetail, setFoldDetail] = React.useState(null);
  const [foldShowRaw, setFoldShowRaw] = React.useState(false);
  const [foldRawLoading, setFoldRawLoading] = React.useState(false);
  const [foldRawResult, setFoldRawResult] = React.useState(null);
  const [summaryCopied, setSummaryCopied] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [searchRes, setSearchRes] = React.useState(null);
  const [searchLoading, setSearchLoading] = React.useState(false);
  const [searchDetail, setSearchDetail] = React.useState(null);
  const [relayView, setRelayView] = React.useState(false);
  const [dismissedSyncAt, setDismissedSyncAt] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [loadErrorKey, setLoadErrorKey] = React.useState('');
  const [boxStyle, setBoxStyle] = React.useState(null);

  const cardRef = React.useRef(null);
  const todoInputRef = React.useRef(null);
  const foldOpenRef = React.useRef(false);
  const memComposingRef = React.useRef(false);
  const memCompEndedAtRef = React.useRef(0);
  const todoComposingRef = React.useRef(false);
  const todoCompEndedAtRef = React.useRef(0);
  const reqSeqRef = React.useRef(0);
  const projectEpochRef = React.useRef(0);
  const wasOpenRef = React.useRef(false);
  const autoSeqRef = React.useRef(null);
  const infoTimerRef = React.useRef(null);
  const searchInputRef = React.useRef(null);
  const searchComposingRef = React.useRef(false);
  const searchSeqRef = React.useRef(0);
  const searchStateRef = React.useRef({ open: false, detail: false });
  const snapshot = feedState?.snapshot || null;

  foldOpenRef.current = Boolean(foldViewRef);
  searchStateRef.current = { open: searchOpen, detail: Boolean(searchDetail), relay: relayView };

  const fetchState = React.useCallback(async (explicitPid) => {
    if (!api?.getOverlayState) return;
    const seq = ++reqSeqRef.current;
    const epoch = projectEpochRef.current;
    setLoading(true);
    try {
      const targetPid = explicitPid !== undefined ? explicitPid : selectedProjectId;
      const res = await api.getOverlayState({
        ...(targetPid ? { projectId: targetPid } : {}),
        ...(sessionId ? { sessionId } : {}),
      });
      if (seq !== reqSeqRef.current || epoch !== projectEpochRef.current) return;
      if (targetPid && res?.projectId && res.projectId !== targetPid) return;
      setLoadErrorKey('');
      setOverlayState(res || null);
      if (res?.projectId && !targetPid) setSelectedProjectId(res.projectId);
    } catch (err) {
      if (seq === reqSeqRef.current && epoch === projectEpochRef.current) {
        setLoadErrorKey(ovSafeErrorKey(err, 'overlay.loadFailed'));
      }
    } finally {
      if (seq === reqSeqRef.current && epoch === projectEpochRef.current) setLoading(false);
    }
  }, [api, selectedProjectId, sessionId]);

  React.useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      setFoldViewRef(null);
      setSummaryCopied(false);
      setAddingTodo(false);
      setSearchOpen(false);
      setSearchQuery('');
      setSearchTerm('');
      setSearchRes(null);
      setSearchDetail(null);
      setRelayView(false);
      searchComposingRef.current = false;
      memComposingRef.current = false;
      todoComposingRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    const nextPid = initialProjectId || ovResolveProjectId({
      currentSessionId: sessionId,
      snapshot,
      overlayState,
    });
    if (justOpened && nextPid && nextPid !== selectedProjectId) {
      setSelectedProjectId(nextPid);
    }
    fetchState(nextPid || undefined);
  }, [open, initialProjectId]);

  React.useEffect(() => {
    if (!open || !snapshot) return;
    const seq = reqSeqRef.current;
    if (seq > 0 && !busy && !memComposingRef.current && !todoComposingRef.current) {
      fetchState(selectedProjectId || undefined);
    }
  }, [snapshot?.revision]);

  const updatePosition = React.useCallback(() => {
    if (!open || typeof window === 'undefined') return;
    const rect = anchorRef?.current?.getBoundingClientRect?.();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setBoxStyle({ left: '16px', bottom: '52px' });
      return;
    }
    const vw = window.innerWidth || 1024;
    const width = Math.min(490, Math.max(280, vw - 24));
    const left = Math.max(12, Math.min(Math.round(rect.left), vw - width - 12));
    const bottom = Math.max(12, Math.round((window.innerHeight || 768) - rect.top + 8));
    setBoxStyle({ left: `${left}px`, bottom: `${bottom}px`, width: `${width}px` });
  }, [open, anchorRef]);

  React.useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, overlayState, undoBar, foldViewRef]);

  React.useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open || !foldViewRef || !api?.readStrataFoldDetail) return undefined;
    const targetPid = selectedProjectId || overlayState?.projectId || null;
    if (!targetPid) return undefined;
    let cancelled = false;
    setFoldShowRaw(false);
    setFoldRawResult(null);
    setFoldDetailLoading(true);
    api.readStrataFoldDetail({
      projectId: targetPid,
      ...(foldViewRef.foldId ? { foldId: foldViewRef.foldId } : {}),
      ...(foldViewRef.archiveRef ? { archiveRef: foldViewRef.archiveRef } : {}),
      includeRaw: false,
    }).then((res) => {
      if (!cancelled) setFoldDetail(res || null);
    }).catch(() => {
      if (!cancelled) setFoldDetail(null);
    }).finally(() => {
      if (!cancelled) setFoldDetailLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, foldViewRef, selectedProjectId, overlayState?.projectId, api]);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (e.isComposing || e.keyCode === 229 || searchComposingRef.current) return;
      if (foldOpenRef.current) {
        setFoldViewRef(null);
        return;
      }
      if (searchStateRef.current.relay) {
        setRelayView(false);
        return;
      }
      if (searchStateRef.current.detail) {
        setSearchDetail(null);
        return;
      }
      if (searchStateRef.current.open) {
        setSearchOpen(false);
        setSearchQuery('');
        setSearchTerm('');
        setSearchRes(null);
        return;
      }
      onClose();
    };
    const onPointerDown = (e) => {
      const target = e.target;
      if (target && !document.contains(target)) return;
      if (cardRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, onClose, anchorRef]);

  // ④ 边聊边记: a new auto-ledger activity shows the latest-operation revert strip (no popup).
  const autoInfo = overlayState?.v3Ledger?.autoLedger || null;
  React.useEffect(() => {
    if (!open || !autoInfo) return;
    const seq = Number(autoInfo.seq) || 0;
    const prevSeq = autoSeqRef.current;
    autoSeqRef.current = seq;
    const latest = autoInfo.latest;
    if (!latest || !latest.id) return;
    const isNew = prevSeq === null
      ? Date.now() - (Number(latest.at) || 0) < 10 * 60_000
      : seq > prevSeq;
    if (!isNew) return;
    setUndoBar((cur) => (cur && cur.type !== 'auto' && cur.type !== 'info' ? cur : {
      type: 'auto',
      activityId: latest.id,
      // Text is rendered at paint time (see undoBarText) so a language switch updates it.
      render: (tt, trio) => ovAutoActivityText(tt, latest, trio),
      btnKey: 'ledger.action.recall',
    }));
  }, [open, autoInfo?.seq, overlayState?.projectId]);

  React.useEffect(() => () => {
    if (infoTimerRef.current) clearTimeout(infoTimerRef.current);
  }, []);

  // ③ 跨会话历史秒查: debounced search over this project's memory (incl. stopped), folds and todos.
  React.useEffect(() => {
    if (!open || !searchOpen) return undefined;
    const q = searchTerm.trim();
    const activePid = selectedProjectId || overlayState?.projectId || null;
    const seq = ++searchSeqRef.current;
    if (!q || !activePid || !api?.searchLedger) {
      setSearchRes(null);
      setSearchLoading(false);
      return undefined;
    }
    setSearchLoading(true);
    const timer = setTimeout(() => {
      api.searchLedger({ projectId: activePid, query: q }).then((res) => {
        if (seq === searchSeqRef.current) setSearchRes(res && res.ok ? res : { ok: false, results: [], total: 0 });
      }).catch(() => {
        if (seq === searchSeqRef.current) setSearchRes({ ok: false, results: [], total: 0 });
      }).finally(() => {
        if (seq === searchSeqRef.current) setSearchLoading(false);
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [open, searchOpen, searchTerm, selectedProjectId, overlayState?.projectId, api]);

  // The expanded original carries server-localized speaker labels: a language switch folds it
  // back so the next expand loads it in the new language.
  React.useEffect(() => {
    if (foldRawResult && foldRawResult.locale && foldRawResult.locale !== locale) {
      setFoldRawResult(null);
      setFoldShowRaw(false);
    }
  }, [locale]);

  if (!open) return null;

  const activePid = selectedProjectId || overlayState?.projectId || null;
  const projectsList = Array.isArray(overlayState?.projects) ? overlayState.projects : [];
  const projectName = ovProjectDisplayName({
    projectId: activePid,
    snapshot,
    overlayState,
    fallbackName: t('overlay.defaultProject'),
  });
  const ledger = overlayState?.v3Ledger || null;
  const isTrio = Boolean(ledger?.trioActive);
  const memories = Array.isArray(ledger?.memories) ? ledger.memories : [];
  const todos = Array.isArray(ledger?.todos) ? ledger.todos : [];
  const folds = Array.isArray(ledger?.strataFolds) ? ledger.strataFolds : [];
  const latestFold = folds[0] || null;
  const pending = ovDeterministicPendingSession({
    snapshot,
    overlayState,
    currentProjectId: activePid,
    currentSessionId: sessionId,
  });
  const showPendingBar = Boolean(pending && pending.sessionId && pending.sessionId !== dismissedPendingId);

  const recapNow = ledger?.progressRecap?.now
    || (memories.length > 0 && !ledger?.hasActiveSession ? t('ledger.recap.emptyWithRules') : t('ledger.recap.emptyNow'));
  const recapNext = ledger?.progressRecap?.next || t('ledger.recap.emptyNext');

  /** @param {(tt: Function, trio: boolean) => string} render translated at paint time */
  const showInfo = (render) => {
    if (infoTimerRef.current) clearTimeout(infoTimerRef.current);
    setUndoBar({ type: 'info', render });
    infoTimerRef.current = setTimeout(() => {
      setUndoBar((cur) => (cur && cur.type === 'info' ? null : cur));
    }, 3000);
  };

  const handleUndoActivity = async (activityId) => {
    if (!activePid || !activityId || !api?.undoLedgerActivity || busy) return;
    setBusy(true);
    try {
      const res = await api.undoLedgerActivity({ projectId: activePid, activityId, ...(sessionId ? { sessionId } : {}) });
      if (res?.overlayState) {
        autoSeqRef.current = Number(res.overlayState?.v3Ledger?.autoLedger?.seq) || autoSeqRef.current;
        setOverlayState(res.overlayState);
      }
      if (res?.ok) {
        setLoadErrorKey('');
        showInfo((tt, trio) => ovAutoUndoneText(tt, res, trio));
      } else {
        setUndoBar(null);
        setLoadErrorKey('overlay.actionFailed');
      }
    } catch {
      setUndoBar(null);
      setLoadErrorKey('overlay.actionFailed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAutoLedger = async () => {
    if (!api?.setAutoLedger || busy) return;
    const next = !(ledger?.autoLedger?.enabled !== false);
    setBusy(true);
    try {
      const res = await api.setAutoLedger({ enabled: next });
      if (res?.ok) {
        setOverlayState((cur) => (cur?.v3Ledger ? {
          ...cur,
          v3Ledger: { ...cur.v3Ledger, autoLedger: { ...(cur.v3Ledger.autoLedger || {}), enabled: res.enabled } },
        } : cur));
        showInfo((tt) => tt(res.enabled ? 'ledger.auto.switchOn' : 'ledger.auto.switchOff'));
      } else {
        setLoadErrorKey('overlay.actionFailed');
      }
    } catch {
      setLoadErrorKey('overlay.actionFailed');
    } finally {
      setBusy(false);
    }
  };

  const handleProjectChange = (nextPid) => {
    autoSeqRef.current = null;
    projectEpochRef.current += 1;
    setSelectedProjectId(nextPid);
    setFoldViewRef(null);
    setUndoBar(null);
    setAddingTodo(false);
    setSearchRes(null);
    setSearchDetail(null);
    setRelayView(false);
    setMemInput('');
    setTodoInput('');
    fetchState(nextPid);
  };

  const handleAddMemory = async (e) => {
    e.preventDefault();
    if (ovIsImeEvent(e, memComposingRef, memCompEndedAtRef)) return;
    const text = memInput.trim();
    if (!text || !activePid || !api?.addLedgerMemory || busy) return;
    setBusy(true);
    try {
      const nextState = await api.addLedgerMemory({ projectId: activePid, text, ...(sessionId ? { sessionId } : {}) });
      if (nextState) setOverlayState(nextState);
      setMemInput('');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMemory = async (m) => {
    if (!activePid || !m?.id || !api?.deleteLedgerMemory || busy) return;
    setBusy(true);
    try {
      const res = await api.deleteLedgerMemory({
        projectId: activePid,
        memoryId: m.id,
        sourceKind: m.sourceKind || 'rule',
        ...(m.docSection ? { docSection: m.docSection } : {}),
        ...(sessionId ? { sessionId } : {}),
      });
      if (res?.overlayState) setOverlayState(res.overlayState);
      if (res?.ok) {
        setLoadErrorKey('');
        setUndoBar({
          type: 'delete',
          render: (tt) => tt(res?.mem0Superseded === true ? 'ledger.undo.deletedTrio' : 'ledger.undo.deletedSolo', { text: m.text }),
          btnKey: 'ledger.action.undo',
          payload: res.undo,
        });
      } else {
        setLoadErrorKey('overlay.actionFailed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteMemory = async (m) => {
    if (!activePid || !m?.id || !api?.promoteLedgerMemory || busy) return;
    setBusy(true);
    try {
      const res = await api.promoteLedgerMemory({
        projectId: activePid,
        memoryId: m.id,
        expectedTextDigest: m.digest,
        confirmedByUser: true,
        ...(sessionId ? { sessionId } : {}),
      });
      if (res?.overlayState) setOverlayState(res.overlayState);
      if (res?.ok) {
        setLoadErrorKey('');
        if (res.event !== 'DEDUP') {
          setUndoBar({
            type: 'promote',
            render: (tt) => tt('ledger.undo.promoted'),
            btnKey: 'ledger.action.recall',
            payload: { projectId: activePid, memoryId: res.memoryId || m.id },
          });
        } else {
          // Already in global memory: still say so, nothing to take back.
          showInfo((tt) => tt('ledger.undo.promotedDedup'));
        }
      } else {
        setLoadErrorKey(ovActionFailureSpec(res)?.key || 'overlay.actionFailed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!undoBar || busy) return;
    if (undoBar.type === 'auto') {
      handleUndoActivity(undoBar.activityId);
      return;
    }
    setBusy(true);
    try {
      let res = null;
      if (undoBar.type === 'delete' && api?.restoreLedgerMemory) {
        res = await api.restoreLedgerMemory({ ...undoBar.payload, ...(sessionId ? { sessionId } : {}) });
      } else if (undoBar.type === 'promote' && api?.unpromoteLedgerMemory) {
        res = await api.unpromoteLedgerMemory({ ...undoBar.payload, ...(sessionId ? { sessionId } : {}) });
      }
      if (res?.overlayState) setOverlayState(res.overlayState);
      if (undoBar.type === 'delete' && res?.ok) showInfo((tt) => tt('ledger.undo.restoredDelete'));
      else setUndoBar(null);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTodo = async (td) => {
    if (!activePid || !td?.id || !api?.toggleLedgerTodo || busy) return;
    setBusy(true);
    try {
      const res = await api.toggleLedgerTodo({
        projectId: activePid,
        todoId: td.id,
        done: !td.done,
        ...(sessionId ? { sessionId } : {}),
      });
      if (res?.overlayState) setOverlayState(res.overlayState);
    } finally {
      setBusy(false);
    }
  };

  const handleAddTodo = async (e) => {
    e.preventDefault();
    if (ovIsImeEvent(e, todoComposingRef, todoCompEndedAtRef)) return;
    const text = todoInput.trim();
    setAddingTodo(false);
    setTodoInput('');
    if (!text || !activePid || !api?.addLedgerTodo || busy) return;
    setBusy(true);
    try {
      const res = await api.addLedgerTodo({ projectId: activePid, text, ...(sessionId ? { sessionId } : {}) });
      if (res?.overlayState) setOverlayState(res.overlayState);
    } finally {
      setBusy(false);
    }
  };

  const handleStartRelay = async () => {
    if (!sessionId || !api?.startRelaySession || busy) return;
    setBusy(true);
    try {
      const res = await api.startRelaySession({ sessionId, locale });
      if (res?.ok && res.sessionId) {
        setLoadErrorKey('');
        onClose();
        onJumpSession?.(res.sessionId);
      } else {
        setLoadErrorKey('ledger.relay.failed');
      }
    } catch {
      setLoadErrorKey('ledger.relay.failed');
    } finally {
      setBusy(false);
    }
  };

  const openSearch = () => {
    setSearchOpen(true);
    setSearchDetail(null);
    setTimeout(() => searchInputRef.current?.focus?.(), 0);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchTerm('');
    setSearchRes(null);
    setSearchDetail(null);
  };

  const searchTypeLabel = (r) => {
    if (r.type === 'fold') return t('ledger.search.typeFold');
    if (r.type === 'todo') return r.done ? t('ledger.search.typeTodoDone') : t('ledger.search.typeTodoOpen');
    return r.active === false ? t('ledger.search.typeMemoryStopped') : t('ledger.search.typeMemoryActive');
  };

  const openSearchResult = (r) => {
    if (!r) return;
    if (r.type === 'fold') {
      openFoldDetail(r.foldId, r.archiveRef, r);
      return;
    }
    setSearchDetail(r);
  };

  const openFoldDetail = (foldId, archiveRef, fallbackFold = null) => {
    setFoldDetail(null);
    setFoldShowRaw(false);
    setFoldRawResult(null);
    setFoldViewRef({
      foldId: foldId || latestFold?.foldId || null,
      archiveRef: archiveRef || latestFold?.archiveRef || null,
      fallbackFold: fallbackFold || latestFold,
    });
  };

  const activeFold = foldDetail?.fold || foldViewRef?.fallbackFold || null;
  const activeFoldBullets = Array.isArray(activeFold?.bullets) && activeFold.bullets.length > 0
    ? activeFold.bullets
    : (activeFold?.summary ? [activeFold.summary] : []);
  const activeFoldArchiveRef = activeFold?.archiveRef || foldViewRef?.archiveRef || null;

  const loadFoldRaw = async () => {
    if (!activeFoldArchiveRef || !activePid || !api?.readStrataFoldDetail) return;
    setFoldRawLoading(true);
    try {
      const res = await api.readStrataFoldDetail({
        projectId: activePid,
        ...(activeFold?.foldId ? { foldId: activeFold.foldId } : {}),
        archiveRef: activeFoldArchiveRef,
        includeRaw: true,
        locale,
      });
      // Speaker labels are localized on the server: remember which language they are in.
      setFoldRawResult({ ...(res?.rawArchive || { ok: false, status: 'unavailable' }), locale });
    } catch {
      setFoldRawResult({ ok: false, status: 'error', locale });
    } finally {
      setFoldRawLoading(false);
    }
  };
  const toggleFoldRaw = async () => {
    const next = !foldShowRaw;
    setFoldShowRaw(next);
    if (!next || (foldRawResult && foldRawResult.locale === locale)) return;
    await loadFoldRaw();
  };


  const renderFoldRawBody = () => {
    if (foldRawLoading) return h('div', { className: 'sl-v3-strata-meta' }, t('ledger.drawer.loadingRaw'));
    if (!activeFoldArchiveRef) return h('div', { className: 'sl-v3-strata-meta' }, t('ledger.drawer.rawUnavailable'));
    if (!foldRawResult) return null;
    if (!foldRawResult.ok) {
      const map = {
        rotated: 'overlay.archive.rotated',
        missing: 'overlay.archive.missing',
        unavailable: 'overlay.archive.unavailable',
        'invalid-ref': 'overlay.archive.invalidRef',
        forbidden: 'overlay.archive.forbidden',
      };
      return h('div', { className: 'sl-v3-strata-meta' }, t(map[foldRawResult.status] || 'overlay.archive.error'));
    }
    return h('pre', { className: 'sl-v3-raw-pre sl-v3-fold-raw', 'data-slate-fold-raw-text': 'true' }, foldRawResult.content || '');
  };

  const renderSearchList = () => {
    const q = searchTerm.trim();
    const results = Array.isArray(searchRes?.results) ? searchRes.results : [];
    let status = null;
    if (!q) status = h('div', { className: 'sl-v3-empty-guide', 'data-slate-search-hint': 'true' }, t('ledger.search.hint'));
    else if (searchLoading && !searchRes) status = h('div', { className: 'sl-v3-strata-meta' }, t('ledger.search.loading'));
    else if (searchRes && results.length === 0) status = h('div', { className: 'sl-v3-empty-guide', 'data-slate-search-empty': 'true' }, t('ledger.search.empty', { q }));
    return [
      h(
        'div',
        { key: 'search-body', className: 'sl-v3-pop-body', 'data-slate-search-view': 'true' },
        h(
          'div',
          { className: 'sl-v3-strata-meta', 'data-slate-search-scope': isTrio ? 'trio' : 'solo' },
          isTrio ? t('ledger.search.scopeTrio', { project: projectName }) : t('ledger.search.scopeSolo', { project: projectName })
        ),
        q && results.length > 0
          ? h('div', { className: 'sl-v3-strata-meta', 'data-slate-search-count': String(searchRes?.total || results.length) }, t('ledger.search.count', { n: searchRes?.total || results.length }))
          : null,
        status,
        q && results.length > 0
          ? h(
              'div',
              { className: 'sl-v3-search-list' },
              results.map((r, i) =>
                h(
                  'button',
                  {
                    key: `${r.type}:${r.id || r.foldId || i}`,
                    type: 'button',
                    className: `sl-v3-search-row${r.type === 'memory' && r.active === false ? ' is-stopped' : ''}${r.type === 'todo' && r.done ? ' is-done' : ''}`,
                    'data-slate-search-result': r.type,
                    onClick: () => openSearchResult(r),
                  },
                  h(
                    'span',
                    { className: 'sl-v3-search-row-meta' },
                    h('span', { className: `sl-v3-search-type is-${r.type}` }, searchTypeLabel(r)),
                    h('span', null, ovFormatTime(r.at || r.createdAt))
                  ),
                  h('span', { className: 'sl-v3-search-row-text' }, r.type === 'fold' ? (r.topic || r.summary || '') : r.text),
                  r.type === 'fold' && r.topic && r.summary ? h('span', { className: 'sl-v3-search-row-sub' }, r.summary) : null
                )
              )
            )
          : null
      ),
    ];
  };

  const relayInfo = ledger?.relay || null;
  const crossSync = ledger?.crossSync || null;
  const relayIncoming = relayInfo?.incoming || null;

  const renderRelayCard = () => {
    if (!relayIncoming) return null;
    const subKey = relayIncoming.stageKind === 'fold' ? 'ledger.relay.cardSubFold' : 'ledger.relay.cardSubRecap';
    return h(
      'div',
      { key: 'relay-card', className: 'sl-v3-relay-card', 'data-slate-relay-card': relayIncoming.delivered ? 'delivered' : 'pending' },
      h(
        'div',
        { className: 'sl-v3-relay-card-head' },
        h('span', { className: 'sl-v3-jump-dot', 'aria-hidden': 'true' }),
        h('span', null, relayIncoming.delivered
          ? t('ledger.relay.cardDone', { title: relayIncoming.fromTitle })
          : t('ledger.relay.cardPending', { title: relayIncoming.fromTitle }))
      ),
      h('div', { className: 'sl-v3-relay-card-sub' }, t(subKey, { m: relayIncoming.memories.length, t: relayIncoming.todos.length })),
      h(
        'div',
        { className: 'sl-v3-relay-card-acts' },
        h('button', { type: 'button', className: 'sl-v3-mini-btn', 'data-slate-relay-view': 'true', onClick: () => setRelayView(true) }, t('ledger.relay.view')),
        relayIncoming.fromSessionId
          ? h('button', {
              type: 'button',
              className: 'sl-v3-mini-btn',
              'data-slate-relay-source': 'true',
              onClick: () => {
                onClose();
                onJumpSession?.(relayIncoming.fromSessionId);
              },
            }, t('ledger.relay.backToSource'))
          : null
      )
    );
  };

  const renderRelayView = () => {
    const p = relayIncoming;
    const list = (items) => h('ul', { className: 'sl-v3-strata-bullets' }, items.length > 0 ? items.map((x, i) => h('li', { key: i }, x)) : h('li', null, t('ledger.relay.none')));
    return [
      h(
        'div',
        { key: 'relay-body', className: 'sl-v3-pop-body', 'data-slate-relay-page': p.stageKind },
        h(
          'div',
          { className: 'sl-v3-sec-head' },
          h('span', { className: 'sl-v3-sec-title' }, t('ledger.relay.pageFrom', { title: p.fromTitle })),
          h('span', { className: 'sl-v3-strata-meta' }, ovFormatTime(p.at))
        ),
        h(
          'div',
          { className: 'sl-v3-fold-layer' },
          h('div', { className: 'sl-v3-strata-card-title' }, p.stageKind === 'fold' ? t('ledger.relay.stageFold') : t('ledger.relay.stageRecap')),
          h('div', { className: 'sl-v3-strata-card' }, p.stageText || t('ledger.relay.none'))
        ),
        h(
          'div',
          { className: 'sl-v3-fold-layer' },
          h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.relay.memories', { n: p.memories.length })),
          list(p.memories)
        ),
        h(
          'div',
          { className: 'sl-v3-fold-layer' },
          h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.relay.todos', { n: p.todos.length })),
          list(p.todos)
        )
      ),
      h(
        'div',
        { key: 'relay-foot', className: 'sl-v3-fold-foot' },
        h('span', null, t('ledger.relay.keep')),
        p.fromSessionId
          ? h('button', {
              type: 'button',
              className: 'sl-v3-mini-btn is-pri',
              'data-slate-relay-source-link': 'true',
              onClick: () => {
                onClose();
                onJumpSession?.(p.fromSessionId);
              },
            }, t('ledger.relay.backToSourceLink'))
          : null
      ),
    ];
  };

  const renderSearchDetail = () => {
    const r = searchDetail;
    const lines = [];
    if (r.sessionTitle) lines.push(r.auto ? t('ledger.search.notedInAuto', { title: r.sessionTitle }) : t('ledger.search.notedIn', { title: r.sessionTitle }));
    else if (r.auto) lines.push(t('ledger.search.notedAuto'));
    if (r.type === 'memory' && r.active === false && r.replacedByText) lines.push(t('ledger.search.stoppedFor', { text: r.replacedByText }));
    if (r.type === 'memory' && r.replacesText) lines.push(t('ledger.search.replacedFrom', { text: r.replacesText }));
    if (r.globalExpired) lines.push(t('ledger.search.globalExpired'));
    if (r.at || r.createdAt) lines.push(t('ledger.search.at', { time: ovFormatTime(r.at || r.createdAt) }));
    return [
      h(
        'div',
        { key: 'search-detail', className: 'sl-v3-pop-body', 'data-slate-search-detail': r.type },
        h('div', { className: 'sl-v3-strata-card-title' }, searchTypeLabel(r)),
        h('div', { className: 'sl-v3-strata-card sl-v3-search-detail-text' }, r.text),
        lines.length > 0
          ? h('ul', { className: 'sl-v3-search-detail-lines' }, lines.map((line, i) => h('li', { key: i }, line)))
          : null
      ),
      r.sessionId
        ? h(
            'div',
            { key: 'search-detail-foot', className: 'sl-v3-fold-foot' },
            h('span', null, r.sessionTitle || ''),
            h(
              'button',
              {
                type: 'button',
                className: 'sl-v3-mini-btn is-pri',
                'data-slate-search-jump': 'true',
                onClick: () => {
                  onClose();
                  onJumpSession?.(r.sessionId);
                },
              },
              t('ledger.drawer.jumpSource')
            )
          )
        : null,
    ];
  };

  const hasStrataFolds = folds.length > 0;
  const isAllEmpty = !loading && !ledger?.progressRecap?.now && memories.length === 0 && todos.length === 0 && folds.length === 0;

  const pendingMsg = pending
    ? (pending.kind === 'done'
        ? (pending.title ? t('ledger.session.justDone', { title: pending.title }) : t('ledger.session.justDoneAnon'))
        : (pending.title ? t('ledger.session.awaiting', { title: pending.title }) : t('ledger.session.awaitingAnon')))
    : '';

  return renderInBodyPortal(
    h(
      React.Fragment,
      null,
      h(
        'div',
        {
          ref: cardRef,
          className: 'sl-v3-pop',
          'data-slate-overlay': 'true',
          ...(foldViewRef ? { 'data-slate-fold-detail': 'true' } : {}),
          ...(searchOpen ? { 'data-slate-search-mode': 'true' } : {}),
          role: 'dialog',
          'aria-label': t('ledger.dialogLabel'),
          lang: locale,
          style: boxStyle || { left: '16px', bottom: '52px' },
        },
        h(
          'div',
          { className: 'sl-v3-pop-top' },
          foldViewRef
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-back-btn',
                  'data-slate-fold-back': 'true',
                  onClick: () => setFoldViewRef(null),
                },
                t('ledger.drawer.back')
              )
            : relayView
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-back-btn',
                    'data-slate-relay-back': 'true',
                    onClick: () => setRelayView(false),
                  },
                  t('ledger.drawer.back')
                )
            : searchDetail
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-back-btn',
                    'data-slate-search-back': 'true',
                    onClick: () => setSearchDetail(null),
                  },
                  t('ledger.drawer.back')
                )
            : searchOpen
              ? h('input', {
                  ref: searchInputRef,
                  type: 'search',
                  className: 'sl-v3-search-input',
                  'data-slate-search-input': 'true',
                  'aria-label': t('ledger.search.open'),
                  placeholder: isTrio ? t('ledger.search.placeholder') : t('ledger.search.placeholderSolo'),
                  value: searchQuery,
                  maxLength: 80,
                  autoFocus: true,
                  onChange: (e) => {
                    setSearchQuery(e.target.value);
                    if (!searchComposingRef.current && !e.nativeEvent?.isComposing) setSearchTerm(e.target.value);
                  },
                  onCompositionStart: () => { searchComposingRef.current = true; },
                  onCompositionEnd: (e) => {
                    searchComposingRef.current = false;
                    setSearchTerm(e.target.value);
                  },
                })
            : h(
                'select',
                {
                  className: 'sl-v3-proj-select',
                  'data-slate-project-select': 'true',
                  'aria-label': t('overlay.projectSelect'),
                  value: activePid || '',
                  onChange: (e) => handleProjectChange(e.target.value),
                },
                projectsList.length > 0
                  ? projectsList.map((p) =>
                      h(
                        'option',
                        { key: p.projectId, value: p.projectId },
                        p.hasActiveSession === false ? `${p.name}${t('ledger.project.noSessionSuffix')}` : p.name
                      )
                    )
                  : h('option', { value: activePid || '' }, projectName)
              ),
          h(
            'div',
            { className: 'sl-v3-pop-top-right' },
            searchOpen && !searchDetail && !foldViewRef
              ? h('span', { className: 'sl-v3-search-esc', 'data-slate-search-esc': 'true' }, t('ledger.search.esc'))
              : null,
            !foldViewRef && !searchOpen && !relayView
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-icon-btn',
                    'data-slate-search-open': 'true',
                    title: t('ledger.search.open'),
                    'aria-label': t('ledger.search.open'),
                    disabled: !activePid || !api?.searchLedger,
                    onClick: openSearch,
                  },
                  '🔍'
                )
              : null,
            !foldViewRef && !searchOpen && !relayView
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-ghost-btn',
                    'data-slate-copy-summary': 'true',
                    disabled: !ledger,
                    onClick: () => {
                      const text = ovBuildPlainSummaryText(t, { projectName, ledger });
                      if (!text) return;
                      const copied = () => {
                        setSummaryCopied(true);
                        setTimeout(() => setSummaryCopied(false), 1500);
                      };
                      try {
                        if (!navigator?.clipboard?.writeText) throw new Error('no clipboard');
                        navigator.clipboard.writeText(text).then(copied, () => setLoadErrorKey('overlay.actionFailed'));
                      } catch {
                        setLoadErrorKey('overlay.actionFailed');
                      }
                    },
                  },
                  summaryCopied ? t('ledger.summary.copied') : t('ledger.summary.copy')
                )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'sl-v3-close-x',
                'data-slate-overlay-close': 'true',
                title: t('ledger.action.close'),
                'aria-label': t('ledger.action.close'),
                onClick: onClose,
              },
              '×'
            )
          )
        ),
        foldViewRef
          ? [
              h(
                'div',
                { key: 'fold-body', className: 'sl-v3-pop-body' },
                h(
                  'div',
                  { className: 'sl-v3-strata-meta', 'data-slate-fold-meta': 'true' },
                  activeFold
                    ? t('ledger.drawer.meta', {
                        session: activeFold.sessionTitle || t('ledger.drawer.recentSession'),
                        time: ovFormatTime(activeFold.at || activeFold.createdAt),
                      })
                    : t('ledger.drawer.metaDefault')
                ),
                h(
                  'div',
                  { className: 'sl-v3-fold-layer' },
                  h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.drawer.topicLabel')),
                  h('div', { className: 'sl-v3-fold-topic' }, activeFold?.topic || (activeFold?.autoCount ? t('ledger.drawer.autoTopic', { n: activeFold.autoCount }) : t('ledger.drawer.title')))
                ),
                h(
                  'div',
                  { className: 'sl-v3-strata-card' },
                  h('div', { className: 'sl-v3-strata-card-title' }, t('ledger.drawer.cardTitle')),
                  foldDetailLoading
                    ? h('div', { className: 'sl-v3-strata-meta' }, t('shell.loading'))
                    : (activeFoldBullets.length > 0
                        ? h('ul', { className: 'sl-v3-strata-bullets' }, activeFoldBullets.map((b, i) => h('li', { key: i }, b)))
                        : h('div', { className: 'sl-v3-strata-meta' }, t('ledger.drawer.emptyBullets')))
                ),
                h(
                  'div',
                  { className: 'sl-v3-fold-layer' },
                  h(
                    'div',
                    { className: 'sl-v3-sec-head' },
                    h('span', { className: 'sl-v3-strata-card-title' }, t('ledger.drawer.rawLabel')),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'sl-v3-mini-btn',
                        'data-slate-fold-toggle-raw': 'true',
                        onClick: toggleFoldRaw,
                      },
                      foldShowRaw ? t('ledger.drawer.collapseRaw') : t('ledger.drawer.expandRaw')
                    )
                  ),
                  foldShowRaw ? renderFoldRawBody() : null
                )
              ),
              h(
                'div',
                { key: 'fold-foot', className: 'sl-v3-fold-foot' },
                h('span', null, isTrio ? t('ledger.drawer.footTrio', { n: Math.max(Number(searchRes?.foldCount) || 0, folds.length, activeFold ? 1 : 0) }) : t('ledger.drawer.footSolo')),
                activeFold?.sessionId
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'sl-v3-mini-btn is-pri',
                        'data-slate-fold-jump': 'true',
                        onClick: () => {
                          onClose();
                          onJumpSession?.(activeFold.sessionId);
                        },
                      },
                      t('ledger.drawer.jumpSource')
                    )
                  : null
              ),
            ]
          : relayView && relayInfo?.incoming
            ? renderRelayView()
          : searchDetail
            ? renderSearchDetail()
          : searchOpen
            ? renderSearchList()
          : [
        renderRelayCard(),
        crossSync && crossSync.at !== dismissedSyncAt
          ? h(
              'div',
              { key: 'cross-sync', className: 'sl-v3-jump-strip sl-v3-sync-strip', 'data-slate-cross-sync': 'true', title: t('ledger.crossSync.title') },
              h(
                'div',
                { className: 'sl-v3-jump-left' },
                h('span', { className: 'sl-v3-jump-dot is-quiet', 'aria-hidden': 'true' }),
                h('span', null, t('ledger.crossSync.strip', { title: crossSync.fromTitle }))
              ),
              crossSync.fromSessionId
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-mini-btn',
                      'data-slate-cross-sync-jump': 'true',
                      onClick: () => {
                        setDismissedSyncAt(crossSync.at);
                        onClose();
                        onJumpSession?.(crossSync.fromSessionId);
                      },
                    },
                    t('ledger.drawer.jumpSource')
                  )
                : null
            )
          : null,
        showPendingBar
          ? h(
              'div',
              { key: 'pending', className: 'sl-v3-jump-strip', 'data-slate-session-jump': 'true' },
              h(
                'div',
                { className: 'sl-v3-jump-left' },
                h('span', { className: 'sl-v3-jump-dot', 'aria-hidden': 'true' }),
                h('span', null, pendingMsg)
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-mini-btn is-pri',
                  'data-slate-session-jump-btn': 'true',
                  onClick: () => {
                    setDismissedPendingId(pending.sessionId);
                    onJumpSession?.(pending.sessionId);
                  },
                },
                t('ledger.action.jumpToSession')
              )
            )
          : null,
        loadErrorKey
          ? h(
              'div',
              { key: 'err', className: 'sl-v3-jump-strip', 'data-slate-load-error': 'true' },
              h('span', null, t(loadErrorKey)),
              h(
                'button',
                {
                  type: 'button',
                  className: 'sl-v3-mini-btn is-pri',
                  'data-slate-retry': 'true',
                  onClick: () => fetchState(activePid || undefined),
                },
                t('sidebar.detail.retry')
              )
            )
          : null,
        h(
          'div',
          { key: 'main-body', className: 'sl-v3-pop-body' },
          isAllEmpty
            ? h('div', { className: 'sl-v3-empty-guide', 'data-slate-empty-guide': 'true' }, t('ledger.emptyGuide'))
            : null,
          h(
            'section',
            { className: 'sl-v3-sec', 'data-slate-v3-sec': 'recap' },
            h(
              'div',
              { className: 'sl-v3-sec-head' },
              h('span', { className: 'sl-v3-sec-title' }, t('ledger.section.recap')),
              hasStrataFolds
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-sec-action',
                      'data-slate-recap-strata': 'true',
                      onClick: () => openFoldDetail(ledger?.progressRecap?.strataRef, ledger?.progressRecap?.archiveRef, latestFold),
                    },
                    t('ledger.action.viewFoldSummary')
                  )
                : null
            ),
            h(
              'div',
              { className: 'sl-v3-recap-box' },
              h('div', null, loading && !overlayState ? t('shell.loading') : recapNow),
              h('div', { className: 'sl-v3-recap-muted' }, recapNext)
            ),
            relayInfo?.canStart && sessionId && api?.startRelaySession
              ? h(
                  'div',
                  { className: 'sl-v3-relay-row', 'data-slate-relay-row': relayInfo.contextHigh ? 'high' : (relayInfo.strataOn ? 'trio' : 'solo') },
                  h(
                    'span',
                    { className: `sl-v3-relay-hint${relayInfo.contextHigh ? ' is-accent' : ''}` },
                    relayInfo.contextHigh
                      ? t('ledger.relay.hintHigh', { n: relayInfo.turns })
                      : (relayInfo.strataOn ? t('ledger.relay.hintTrio') : t('ledger.relay.hintSolo'))
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: `sl-v3-mini-btn${relayInfo.contextHigh ? ' is-pri' : ''}`,
                      'data-slate-relay-start': 'true',
                      disabled: busy,
                      onClick: handleStartRelay,
                    },
                    t('ledger.relay.start')
                  )
                )
              : null
          ),
          h(
            'section',
            { className: 'sl-v3-sec', 'data-slate-v3-sec': 'memory' },
            h('div', { className: 'sl-v3-sec-head' }, h('span', { className: 'sl-v3-sec-title' }, t('ledger.section.memory'))),
            memories.length === 0
              ? h('div', { className: 'sl-v3-empty-hint' }, t('ledger.memory.empty'))
              : memories.map((m) =>
                  h(
                    'div',
                    {
                      key: m.id,
                      className: `sl-v3-mem-row ${m.veto ? 'is-veto' : ''}`,
                      'data-slate-memory-row': m.id,
                    },
                    h('span', { className: 'sl-v3-mem-dot', title: m.veto ? t('ledger.memory.vetoTitle') : '' }),
                    h('span', { className: 'sl-v3-mem-text', title: m.text }, m.text),
                    isTrio && m.global
                      ? h('span', { className: 'sl-v3-mem-global-tag' }, t('ledger.memory.globalTag'))
                      : null,
                    m.activity
                      ? h(
                          'span',
                          {
                            className: 'sl-v3-auto-tag',
                            'data-slate-auto-tag': m.activity.kind,
                            title: m.activity.kind === 'replace_memory' && m.activity.oldText ? t('ledger.tag.replacedTitle', { old: m.activity.oldText }) : '',
                          },
                          m.activity.kind === 'replace_memory' ? t('ledger.tag.replaced') : t('ledger.tag.autoAdded')
                        )
                      : null,
                    h(
                      'span',
                      { className: 'sl-v3-mem-acts' },
                      m.activity
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-act',
                              'data-slate-activity-undo': m.activity.id,
                              onClick: (e) => {
                                e.stopPropagation();
                                handleUndoActivity(m.activity.id);
                              },
                            },
                            t('ledger.action.recall')
                          )
                        : null,
                      isTrio && (m.strataRef || m.archiveRef)
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-act',
                              'data-slate-mem-strata': m.id,
                              onClick: (e) => {
                                e.stopPropagation();
                                openFoldDetail(m.strataRef, m.archiveRef);
                              },
                            },
                            t('ledger.action.viewFoldSummary')
                          )
                        : null,
                      isTrio && !m.global
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-act',
                              'data-slate-mem-promote': m.id,
                              onClick: (e) => {
                                e.stopPropagation();
                                handlePromoteMemory(m);
                              },
                            },
                            t('ledger.action.promoteGlobal')
                          )
                        : null,
                      !m.readonlyFromRepoDocs
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-v3-row-del',
                              'data-slate-mem-del': m.id,
                              title: t('ledger.action.delete'),
                              'aria-label': t('ledger.action.delete'),
                              onClick: (e) => {
                                e.stopPropagation();
                                handleDeleteMemory(m);
                              },
                            },
                            '×'
                          )
                        : null
                    )
                  )
                ),
            h(
              'form',
              { className: 'sl-v3-add-form', onSubmit: handleAddMemory },
              h('input', {
                type: 'text',
                className: 'sl-v3-add-input',
                'data-slate-memory-input': 'true',
                placeholder: t('ledger.memory.placeholder'),
                value: memInput,
                onCompositionStart: () => {
                  memComposingRef.current = true;
                },
                onCompositionEnd: (e) => {
                  memComposingRef.current = false;
                  memCompEndedAtRef.current = Date.now();
                  setMemInput(e.target.value);
                },
                onKeyDown: (e) => {
                  if (e.key === 'Enter' && ovIsImeEvent(e, memComposingRef, memCompEndedAtRef)) {
                    e.preventDefault();
                  }
                },
                onChange: (e) => setMemInput(e.target.value),
              })
            )
          ),
          h(
            'section',
            { className: 'sl-v3-sec', 'data-slate-v3-sec': 'todo' },
            h('div', { className: 'sl-v3-sec-head' }, h('span', { className: 'sl-v3-sec-title' }, t('ledger.section.todo'))),
            todos.length === 0 && !addingTodo
              ? h('div', { className: 'sl-v3-empty-hint' }, t('ledger.todo.empty'))
              : todos.map((td) =>
                  h(
                    'label',
                    {
                      key: td.id,
                      className: `sl-v3-todo-row ${td.done ? 'is-done' : ''}`,
                      'data-slate-todo-row': td.id,
                    },
                    h('input', {
                      type: 'checkbox',
                      checked: Boolean(td.done),
                      'data-slate-todo-checkbox': td.id,
                      onChange: () => handleToggleTodo(td),
                    }),
                    h('span', { className: 'sl-v3-todo-text' }, td.text),
                    td.activity
                      ? h(
                          'span',
                          { className: 'sl-v3-auto-tag', 'data-slate-auto-tag': td.activity.kind },
                          td.activity.kind === 'done_todo' ? t('ledger.tag.autoDone') : t('ledger.tag.autoAdded')
                        )
                      : null,
                    td.activity
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'sl-v3-row-act',
                            'data-slate-activity-undo': td.activity.id,
                            onClick: (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleUndoActivity(td.activity.id);
                            },
                          },
                          t('ledger.action.recall')
                        )
                      : null
                  )
                ),
            addingTodo
              ? h(
                  'form',
                  { className: 'sl-v3-add-form', onSubmit: handleAddTodo },
                  h('input', {
                    ref: todoInputRef,
                    type: 'text',
                    className: 'sl-v3-add-input',
                    'data-slate-todo-input': 'true',
                    placeholder: t('ledger.todo.placeholder'),
                    value: todoInput,
                    onCompositionStart: () => {
                      todoComposingRef.current = true;
                    },
                    onCompositionEnd: (e) => {
                      todoComposingRef.current = false;
                      todoCompEndedAtRef.current = Date.now();
                      setTodoInput(e.target.value);
                    },
                    onKeyDown: (e) => {
                      if (e.key === 'Enter' && ovIsImeEvent(e, todoComposingRef, todoCompEndedAtRef)) {
                        e.preventDefault();
                      }
                    },
                    onChange: (e) => setTodoInput(e.target.value),
                    onBlur: () => {
                      if (!todoComposingRef.current && !todoInput.trim()) setAddingTodo(false);
                    },
                  })
                )
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'sl-v3-todo-add-trigger',
                    'data-slate-todo-add': 'true',
                    onClick: () => {
                      setAddingTodo(true);
                      setTimeout(() => todoInputRef.current?.focus?.(), 0);
                    },
                  },
                  t('ledger.todo.addTrigger')
                )
          )
        ),
        undoBar
          ? h(
              'div',
              { key: 'undo', className: 'sl-v3-undo-strip', 'data-slate-undo-bar': 'true' },
              h('span', null, typeof undoBar.render === 'function' ? undoBar.render(t, Boolean(overlayState?.v3Ledger?.trioActive)) : ''),
              undoBar.type !== 'info'
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'sl-v3-undo-btn',
                      'data-slate-undo-btn': 'true',
                      onClick: handleUndo,
                    },
                    t(undoBar.btnKey || 'ledger.action.undo')
                  )
                : null
            )
          : null,
        h(
          'div',
          { key: 'foot', className: 'sl-v3-pop-foot', 'data-slate-pop-foot': isTrio ? 'trio' : 'solo' },
          h('span', { className: 'sl-v3-pop-foot-text' }, isTrio ? t('ledger.footer.trio') : t('ledger.footer.solo')),
          h(
            'span',
            { className: 'sl-v3-switch-inline', title: t('ledger.auto.switchTitle') },
            h('span', null, t('ledger.auto.switch')),
            h(
              'button',
              {
                type: 'button',
                role: 'switch',
                className: 'sl-v3-toggle-pill',
                'data-slate-auto-ledger-toggle': 'true',
                'aria-checked': ledger?.autoLedger?.enabled !== false ? 'true' : 'false',
                'aria-label': t('ledger.auto.switch'),
                disabled: busy || !ledger,
                onClick: handleToggleAutoLedger,
              },
              h('span', null)
            )
          )
        )
        ]
      )
    )
  );
}
    const SLATE_M4 = (() => {
      const DOCK_CSS = "/* DSH-Slate Composer Dock (SPEC §4.8), S1 glyph (§4.10) and settings page (§4.9).\n   Host tokens only. The two ice-blue values appear only in `.slate-glyph.is-success`\n   (gate X5 / X10). Theme selector follows DSH-Mem0: body[data-ds-dark-theme]. */\n\n.slate-dock-wrap { position: relative; display: inline-flex; max-width: 100%; }\n.slate-dock { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 11px; line-height: 1.5; padding: 0 2px; cursor: pointer; white-space: nowrap; max-width: 100%; }\n.slate-dock:hover { color: var(--dsw-alias-label-secondary); }\n.slate-dock:focus-visible { outline: 1px solid var(--dsw-alias-border-l3); outline-offset: 1px; border-radius: 4px; }\n/* M10 glyph colours (§4.8.2): three family colours plus light grey, never yellow (gate X17).\n   Resting colour is the foreground (label-primary, black / white with the theme), as on the\n   Mem0 and Strata docks; the short line stays grey. Theme selector as in DSH-Mem0. */\n.slate-glyph { width: 18px; height: 18px; flex: none; overflow: visible; color: var(--dsw-alias-label-primary); transition: color .25s ease, filter .25s ease, opacity .25s ease; }\n.slate-glyph.is-error { color: var(--dsw-alias-state-error-primary); }\nbody[data-ds-dark-theme] .slate-glyph.is-success { color: #7dd3fc; filter: drop-shadow(0 0 2px color-mix(in srgb, #7dd3fc 65%, transparent)); }\nbody:not([data-ds-dark-theme]) .slate-glyph.is-success { color: #38bdf8; filter: drop-shadow(0 0 2px color-mix(in srgb, #38bdf8 65%, transparent)); }\n.slate-glyph.is-unavailable { color: var(--dsw-alias-label-tertiary); opacity: .55; }\n/* Motion D (§4.8.3): the S1 lanes move. Running: one CSS transform inside the middle lane's clip.\n   Events run as short requestAnimationFrame loops in dock.js; idle is 0 frames. */\n.slate-glyph .slate-sweep { opacity: 0; }\n.slate-glyph.is-sweep .slate-t2 { opacity: .5; }\n.slate-glyph.is-sweep .slate-sweep { animation: slate-sweep 3.4s ease-in-out infinite; }\n@keyframes slate-sweep { 0% { transform: translateX(0); opacity: 0; } 8% { opacity: 1; } 60% { transform: translateX(19px); opacity: 1; } 66%, 100% { transform: translateX(19px); opacity: 0; } }\n/* Waiting for you: after the raise the node is a ring until every waiting session clears. */\n.slate-glyph.is-hollow:not([data-motion=\"raise\"]) .slate-pulse { fill: none; stroke: currentColor; stroke-width: 1.5px; }\n.slate-dock-text { overflow: hidden; text-overflow: ellipsis; animation: slate-fade .25s ease; }\n@keyframes slate-fade { from { opacity: .25; } to { opacity: 1; } }\n/* ④ 边聊边记: background ledger update -> a quiet \"+1\" next to the icon, no popup. */\n.slate-dock-plus { flex: none; font-size: 10.5px; font-weight: 600; line-height: 1; color: var(--dsw-alias-label-secondary); animation: slate-plus 2.4s ease forwards; }\n@keyframes slate-plus { 0% { opacity: 0; transform: translateY(2px); } 15% { opacity: 1; transform: none; } 80% { opacity: 1; } 100% { opacity: 0; } }\n/* ① 带着进度开新对话: the current chat's context is high (Strata only) -> the icon glows softly. */\n.slate-dock[data-context-high=\"true\"] .slate-glyph { color: var(--dsw-alias-label-primary); animation: slate-soft-glow 2.6s ease-in-out infinite; }\n@keyframes slate-soft-glow { 0%, 100% { opacity: 1; } 50% { opacity: .55; } }\n/* Reduced motion: colour only. The hollow node and the dashed lanes are static shapes and stay. */\n@media (prefers-reduced-motion: reduce) {\n  .slate-dock-text, .slate-dock-plus, .slate-glyph, .slate-glyph *, .slate-glyph.is-sweep .slate-sweep { animation: none; transition: none; }\n  .slate-glyph.is-sweep .slate-t2 { opacity: .72; }\n}\n.slate-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }\n\n/* Hover card: same box as .strata-dock-card, opens upwards, 8px transparent bridge. */\n.slate-dock-card { position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 60; box-sizing: border-box; width: max-content; min-width: 240px; max-width: min(380px, 90vw); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 6px 20px rgba(0, 0, 0, .14); padding: 8px 10px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); white-space: normal; text-align: left; display: none; flex-direction: column; gap: 2px; }\n.slate-dock-card::after { content: ''; position: absolute; left: 0; right: 0; top: 100%; height: 8px; }\n.slate-dock-wrap:hover .slate-dock-card, .slate-dock-wrap:focus-within .slate-dock-card { display: flex; }\n.slate-dock-card-title { font-weight: 600; color: var(--dsw-alias-label-primary); }\n.slate-dock-card-lead { color: var(--dsw-alias-label-primary); margin-bottom: 2px; overflow-wrap: anywhere; }\n.slate-dock-card-line { color: var(--dsw-alias-label-secondary); }\n.slate-dock-card-recent { display: flex; flex-direction: column; gap: 1px; padding: 3px 0; margin: 2px 0; border-top: 1px solid var(--dsw-alias-border-l1); border-bottom: 1px solid var(--dsw-alias-border-l1); }\n.slate-dock-card-attention { display: flex; flex-direction: column; gap: 1px; }\n.slate-dock-card-item { display: block; max-width: 100%; border: 0; background: transparent; padding: 0; font: inherit; color: var(--dsw-alias-label-secondary); text-align: left; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.slate-dock-card-item:hover { color: var(--dsw-alias-label-primary); text-decoration: underline; }\n.slate-dock-card-foot { display: flex; align-items: center; gap: 10px; margin-top: 4px; color: var(--dsw-alias-label-tertiary); font-size: 11px; }\n.slate-dock-link { border: 0; background: transparent; padding: 0; font: inherit; color: var(--dsw-alias-label-secondary); cursor: pointer; text-decoration: underline; }\n.slate-dock-link:hover { color: var(--dsw-alias-label-primary); }\n\n/* Tab title glyph (18px, monochrome). */\n.slate-tab-glyph { width: 18px; height: 18px; flex: none; display: block; color: currentColor; }\n\n/* ---- Settings page (§4.9.1): same layout as the Strata page, graphite only. ---- */\n.slate-page { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 820px; min-width: 0; box-sizing: border-box; container-type: inline-size; container-name: slate-page; padding: 2px 0 18px; color: var(--dsw-alias-label-primary); font-family: var(--dsw-font-family, inherit); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }\n.slate-page *, .slate-page *::before, .slate-page *::after { box-sizing: border-box; }\n.slate-title { font-size: 16px; font-weight: 600; margin: 0 0 4px; }\n.slate-sub { color: var(--dsw-alias-label-tertiary); margin: 0; font-size: 12px; }\n.slate-card { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; min-width: 0; max-width: 100%; }\n.slate-card-title { font-size: 13px; font-weight: 600; margin: 0; }\n.slate-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; }\n.slate-label { font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 500; }\n.slate-segments { display: grid; grid-template-columns: repeat(var(--slate-segments, 3), minmax(0, 1fr)); gap: 8px; width: 100%; min-width: 0; }\n.slate-segment { min-width: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); padding: 7px 6px; font: inherit; font-size: 12px; cursor: pointer; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.slate-segment:hover { background: var(--dsw-alias-bg-layer-2); }\n.slate-segment[data-active=\"true\"] { border-color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-segment:disabled { opacity: .5; cursor: default; }\n.slate-hint { font-size: 11px; color: var(--dsw-alias-label-tertiary); margin: 0; }\n.slate-toggle-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; min-width: 0; }\n.slate-toggle-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }\n.slate-toggle-label { font-size: 12px; font-weight: 500; }\n.slate-toggle { position: relative; flex: 0 0 auto; width: 34px; height: 20px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-3); padding: 0; cursor: pointer; }\n.slate-toggle span { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-label-tertiary); transition: left .12s; }\n.slate-toggle[data-on=\"true\"] { background: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-primary); }\n.slate-toggle[data-on=\"true\"] span { left: 16px; background: var(--dsw-alias-bg-layer-1); }\n.slate-toggle:disabled { opacity: .5; cursor: default; }\n@media (prefers-reduced-motion: reduce) { .slate-toggle span { transition: none; } }\n.slate-family { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.slate-family-row { display: grid; grid-template-columns: minmax(72px, 84px) minmax(0, 1fr); column-gap: 12px; align-items: baseline; font-size: 12px; min-width: 0; }\n.slate-family-name { font-weight: 500; color: var(--dsw-alias-label-primary); white-space: nowrap; }\n.slate-family-status { color: var(--dsw-alias-label-tertiary); min-width: 0; overflow-wrap: anywhere; }\n.slate-family-state { color: var(--dsw-alias-label-secondary); font-weight: 500; }\n.slate-family-state[data-state=\"linked\"] { color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-list-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; font-size: 12px; color: var(--dsw-alias-label-secondary); min-width: 0; }\n.slate-list-row > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.slate-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n.slate-primary, .slate-secondary { border-radius: 8px; padding: 7px 14px; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; border: 1px solid transparent; white-space: nowrap; }\n.slate-primary { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-1); }\n.slate-secondary { background: transparent; color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l2); }\n.slate-primary:disabled, .slate-secondary:disabled { opacity: .5; cursor: default; }\n.slate-ok { color: var(--dsw-alias-label-secondary); font-size: 12px; }\n.slate-error { color: var(--dsw-alias-state-error-primary); font-size: 12px; margin: 0; }\n/* Floating save bar: same values as DSH-Mem0's .mem0-savebar / .mem0-sm. The dot colours are in\n   styles.css, because this file may not use the warning token (gate X17). */\n.slate-sm { padding: 4px 10px; font-size: 11px; }\n.slate-savebar { position: sticky; bottom: 12px; z-index: 6; align-self: center; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 10px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); box-shadow: 0 8px 30px rgba(0, 0, 0, .16); border-radius: 12px; padding: 8px 10px 8px 14px; font-size: 12px; max-width: 100%; min-width: 0; }\n.slate-savebar button { flex: 0 1 auto; max-width: 100%; }\n.slate-savebar-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }\n\n/* ---- M10 settings: card head, custom list, board card. Host tokens only. ---- */\n.slate-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; min-width: 0; }\n.slate-text-button { align-self: flex-start; border: 0; background: transparent; padding: 0; font: inherit; font-size: 12px; color: var(--dsw-alias-label-secondary); text-decoration: underline; cursor: pointer; }\n.slate-text-button:hover { color: var(--dsw-alias-label-primary); }\n.slate-text-button:disabled { opacity: .5; cursor: default; }\n.slate-inline { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }\n@container slate-page (max-width: 360px) {\n  .slate-segments { grid-template-columns: repeat(auto-fit, minmax(64px, 1fr)); gap: 6px; }\n  .slate-segment { white-space: normal; overflow-wrap: anywhere; padding: 6px 8px; }\n  .slate-savebar { justify-content: flex-start; padding: 8px 10px; }\n  .slate-primary, .slate-secondary { white-space: normal; text-align: center; max-width: 100%; }\n}\n";
      /**
       * Settings defaults and resolution (SPEC §4.9.2 / §4.9.3).
       * Zero dependencies so the Host works even when `lib/config.js` (schemastery) fails to load.
       * M4 builds the settings page on top of this.
       */
      const AUTONOMY_LEVELS = Object.freeze(['auto', 'default', 'confirm']);
      const OTHER_SESSION_ACTIONS = Object.freeze(['board', 'send', 'spawn']);
      /** Whole number inside an inclusive [min, max] range. */
      function inRange(value, [min, max]) {
        return Number.isInteger(value) && value >= min && value <= max;
      }
      /**
       * Keys of the removed 「提醒模型」 settings card (reminder level, master switch, per-kind
       * overrides, loop / repeat limits, waking). A stored value is ignored on read and dropped
       * (`unset`) by the next save or reset of the settings page.
       */
      const LEGACY_REMIND_KEYS = Object.freeze([
        'remindEnabled',
        'remindLevel',
        'remindTypes',
        'remindLoopThreshold',
        'remindMaxRepeats',
        'remindWakeFirstMinutes',
        'remindWakeStepMinutes',
        'remindWakeMaxHours',
        'remindWakeMax',
      ]);
      /**
       * Keys of the removed 「规则学习」 settings card (switch, how often, model mode, token caps,
       * 先不用学到的规则). Same handling as the reminder keys: ignored on read, dropped by the next save
       * or reset. The custom decision model keys (`learnDecision*`) stay: they back 决策模型.
       */
      const LEGACY_LEARN_KEYS = Object.freeze([
        'learnEnabled',
        'learnModelMode',
        'learnFrequency',
        'learnOnSessionEnd',
        'learnDisableApplied',
        'learnRunInputCap',
        'learnRunOutputCap',
        'learnMonthlyCap',
      ]);
      /**
       * Keys of the removed 「项目板」 and 「刷新」 settings cards (come-back summary, refresh interval,
       * how long finished sessions stay recent). They are fixed internal values now (`DEFAULT_SETTINGS`):
       * a stored value is ignored on read and dropped by the next save or reset.
       */
      const LEGACY_BOARD_KEYS = Object.freeze(['refreshSeconds', 'recentDoneHours', 'awaySummary']);
      /** Every stored key of a removed settings card. */
      const LEGACY_SETTINGS_KEYS = Object.freeze([...LEGACY_REMIND_KEYS, ...LEGACY_LEARN_KEYS, ...LEGACY_BOARD_KEYS]);

      /**
       * Must stay identical to the `config` block in `cordis.patch.yml`. `refreshSeconds`,
       * `recentDoneHours` and `awaySummary` are internal values (no setting since 0.3.2).
       */
      const DEFAULT_SETTINGS = Object.freeze({
        refreshSeconds: 60,
        recentDoneHours: 24,
        dockEnabled: true,
        dockDetails: false,
        offerSaveToMemory: true,
        autonomyLevel: 'default',
        handoffEnabled: true,
        otherSessionAction: 'send',
        awaySummary: true,
      });

      /**
       * Unwrap a schemastery volatile reference, leaving plain objects as they are
       * (same contract as DSH-Strata `lib/settings.js`).
       * @param {unknown} raw
       * @returns {Record<string, unknown>}
       */
      function unwrapConfig(raw) {
        let value = raw;
        try {
          value = raw && typeof raw.get === 'function' ? raw.get() : raw;
        } catch {
          value = null;
        }
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      }

      /**
       * Resolve the effective settings: unknown or out-of-range values fall back to defaults.
       * @param {unknown} raw plugin `config` (plain object or volatile reference)
       * @returns {typeof DEFAULT_SETTINGS}
       */
      function resolveSettings(raw) {
        const input = unwrapConfig(raw);
        const pickChoice = (key, choices) => (choices.includes(input[key]) ? input[key] : DEFAULT_SETTINGS[key]);
        const pickBool = (key) => (typeof input[key] === 'boolean' ? input[key] : DEFAULT_SETTINGS[key]);
        return {
          refreshSeconds: DEFAULT_SETTINGS.refreshSeconds,
          recentDoneHours: DEFAULT_SETTINGS.recentDoneHours,
          dockEnabled: pickBool('dockEnabled'),
          dockDetails: pickBool('dockDetails'),
          offerSaveToMemory: pickBool('offerSaveToMemory'),
          autonomyLevel: pickChoice('autonomyLevel', AUTONOMY_LEVELS),
          handoffEnabled: pickBool('handoffEnabled'),
          otherSessionAction: pickChoice('otherSessionAction', OTHER_SESSION_ACTIONS),
          awaySummary: DEFAULT_SETTINGS.awaySummary,
          ...pickCustomDecision(input),
        };
      }

      function pickCustomDecision(input) {
        const out = {};
        if (typeof input.learnDecisionBaseUrl === 'string' && input.learnDecisionBaseUrl.trim()) {
          out.learnDecisionBaseUrl = input.learnDecisionBaseUrl.trim().slice(0, 500);
        }
        if (typeof input.learnDecisionModel === 'string' && input.learnDecisionModel.trim()) {
          out.learnDecisionModel = input.learnDecisionModel.trim().slice(0, 200);
        }
        if (typeof input.learnDecisionApiKey === 'string' && input.learnDecisionApiKey.trim()) {
          out.learnDecisionApiKey = input.learnDecisionApiKey.trim().slice(0, 500);
        }
        return out;
      }

      /**
       * True for `localhost`, `*.localhost`, 127.0.0.0/8 and `[::1]`.
       * @param {string} hostname as parsed by `URL` (IPv6 in brackets)
       */
      function isLoopbackHost(hostname) {
        const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
        if (h === 'localhost' || h.endsWith('.localhost')) return true;
        if (h === '[::1]' || h === '::1') return true;
        return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
      }

      /**
       * True when `raw` is a plain-http URL to another machine (refused as a decision model address).
       * @param {unknown} raw
       */
      function isInsecureDecisionBaseUrl(raw) {
        const text = typeof raw === 'string' ? raw.trim() : '';
        if (!text) return false;
        try {
          const u = new URL(text);
          return u.protocol === 'http:' && !isLoopbackHost(u.hostname);
        } catch {
          return false;
        }
      }

      /**
       * Strip userinfo/query/hash from a custom base URL before exposing it in snapshots or UI.
       * Plain http is accepted only for this machine (loopback); anything else returns ''.
       * @param {unknown} raw
       * @returns {string}
       */
      function sanitizeDecisionBaseUrl(raw) {
        const text = typeof raw === 'string' ? raw.trim() : '';
        if (!text) return '';
        try {
          const u = new URL(text);
          if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
          // The API key and project text travel to this address: plain http only to this machine.
          if (u.protocol === 'http:' && !isLoopbackHost(u.hostname)) return '';
          u.username = '';
          u.password = '';
          u.search = '';
          u.hash = '';
          return u.toString().replace(/\/+$/, '');
        } catch {
          return '';
        }
      }

      /**
       * The `settings` object of the snapshot (§5.3): display keys, the other-session action, the away
       * summary switch and the custom 决策模型 (address and ID only; never the API key).
       */
      function snapshotSettings(settings) {
        const s = settings && typeof settings === 'object' ? settings : DEFAULT_SETTINGS;
        return {
          refreshSeconds: s.refreshSeconds,
          recentDoneHours: s.recentDoneHours,
          dockEnabled: s.dockEnabled,
          dockDetails: s.dockDetails,
          offerSaveToMemory: s.offerSaveToMemory,
          otherSessionAction: OTHER_SESSION_ACTIONS.includes(s.otherSessionAction) ? s.otherSessionAction : DEFAULT_SETTINGS.otherSessionAction,
          awaySummary: s.awaySummary !== false,
          decisionModel: {
            customBaseUrl: sanitizeDecisionBaseUrl(s.learnDecisionBaseUrl),
            customModel: typeof s.learnDecisionModel === 'string' ? s.learnDecisionModel.trim() : '',
            customHasApiKey: typeof s.learnDecisionApiKey === 'string' && s.learnDecisionApiKey.trim().length > 0,
          },
        };
      }

      /** The custom 决策模型 (address, model ID, API key or env var name); empty means not set. */
      const DECISION_MODEL_KEYS = Object.freeze(['learnDecisionBaseUrl', 'learnDecisionModel', 'learnDecisionApiKey']);

      /** Keys the settings page edits, in page order (SPEC §4.9.2); the 决策模型 keys are separate. */
      const SETTINGS_KEYS = Object.freeze(['dockEnabled', 'dockDetails', 'offerSaveToMemory']);

      /**
       * Config-form ops that turn `initial` into `draft` (same semantics as DSH-Strata's
       * page): unchanged keys are skipped; a value equal to its default is `unset` so a
       * later default applies; anything else is `set`.
       * @returns {{ op: 'set' | 'unset', path: string[], value?: unknown }[]}
       */
      function settingsSaveOps(draft, initial) {
        const ops = [];
        for (const key of SETTINGS_KEYS) {
          if (draft[key] === initial[key]) continue;
          ops.push(draft[key] === DEFAULT_SETTINGS[key] ? { op: 'unset', path: [key] } : { op: 'set', path: [key], value: draft[key] });
        }
        return ops;
      }

      /**
       * "Restore defaults": every key unset (the custom 决策模型 too), and any stored key of the removed
       * reminder / rule learning / board / refresh cards.
       */
      function settingsResetOps() {
        return [...SETTINGS_KEYS, ...DECISION_MODEL_KEYS, ...LEGACY_SETTINGS_KEYS].map((key) => ({ op: 'unset', path: [key] }));
      }

      /**
       * `unset` ops for keys of the removed settings cards still present in the stored
       * config, so the next save drops them. Values are never read.
       * @param {unknown} raw stored config (plain object or volatile reference)
       */
      function settingsLegacyDropOps(raw) {
        const input = unwrapConfig(raw);
        return LEGACY_SETTINGS_KEYS.filter((key) => Object.prototype.hasOwnProperty.call(input, key)).map((key) => ({ op: 'unset', path: [key] }));
      }
      /**
       * Composer Dock model (SPEC §4.8): pure functions, no React, no DOM.
       *
       * Shared by the Client bundle (scripts/build.mjs concatenates this file with its
       * ESM syntax stripped) and by `test/dock.test.mjs`. Every function that produces
       * copy takes the translator `t` from `src/i18n/index.js` as an argument.
       *
       * Dwell semantics are copied from DSH-Strata `client.js` (`startDwell`,
       * `pauseDwell`, `resumeDwell`, `pushRecent`, `RECENT_MAX = 5`).
       */

      /** How long a new notice stays on the dock (and the ice-blue success colour). */
      const DOCK_SHOW_MS = 8000;
      /** An event first seen later than this after it happened is shown silently (§2.7.3 rule 5). */
      const DOCK_FRESH_MS = 15000;
      /** Notices kept for the hover card, window-wide, in Client memory only. */
      const DOCK_RECENT_MAX = 5;
      /** Consecutive failed snapshot fetches before the dock says the status is unavailable. */
      const DOCK_UNAVAILABLE_AFTER = 2;
      /** Titles inside full sentences are cut to this many characters. */
      const DOCK_TITLE_MAX = 16;
      /** Rows in the hover card's "needs you" block. */
      const DOCK_ATTENTION_ROWS = 5;
      /** Short-line limits (§4.8): CJK count and mixed width ≤ 12 for zh, ≤ 16 characters for en. */
      const DOCK_SHORT_MAX_ZH = 12;
      const DOCK_SHORT_MAX_EN = 16;
      const DOCK_ATTENTION_STATES = Object.freeze(['error', 'approval', 'question', 'failing', 'interrupted']);
      /** Kinds that need you (§4.8.1): the attention states. */
      const DOCK_ALERT_KINDS = DOCK_ATTENTION_STATES;
      /** Red kinds (§4.8.2): the glyph stays red while any of these is present. */
      const DOCK_RED_KINDS = Object.freeze(['error', 'failing']);
      /** "Waiting for you" kinds (§4.8.3): no colour change, a raise and a hollow node. */
      const DOCK_WAITING_KINDS = Object.freeze(['approval', 'question', 'interrupted']);
      /** Short-line priority (§4.8.1 table): the attention states, then running. */
      const DOCK_SHORT_ORDER = Object.freeze([...DOCK_ATTENTION_STATES, 'running']);
      /** State priority (§2.7.1); lower is more important. */
      const DOCK_RANK = Object.freeze({ error: 1, approval: 2, question: 3, failing: 4, interrupted: 5, running: 7, done: 8, idle: 9 });

      const PREFIX_RE = /^Slate\s·\s/;
      const CJK_RE = /[　-鿿＀-￯]/;

      /** Strata's `cjk()` counter: characters in [　-鿿＀-￯]. */
      function dockCjkCount(text) {
        return [...String(text ?? '')].filter((ch) => CJK_RE.test(ch)).length;
      }

      /** Mixed width: a CJK character counts 1, anything else 0.5. */
      function dockTextWidth(text) {
        return [...String(text ?? '')].reduce((sum, ch) => sum + (CJK_RE.test(ch) ? 1 : 0.5), 0);
      }

      /** True when a short line obeys §4.8 for its locale (and never names the product). */
      function dockShortFits(text, locale) {
        const value = String(text ?? '');
        if (/slate/i.test(value)) return false;
        if (locale === 'en') return [...value].length <= DOCK_SHORT_MAX_EN;
        return dockCjkCount(value) <= DOCK_SHORT_MAX_ZH && dockTextWidth(value) <= DOCK_SHORT_MAX_ZH;
      }

      /** Cut a session title to DOCK_TITLE_MAX characters (code points), adding an ellipsis. */
      function dockTruncateTitle(title, max = DOCK_TITLE_MAX) {
        const chars = [...String(title ?? '').replace(/\s+/g, ' ').trim()];
        if (chars.length <= max) return chars.join('');
        return `${chars.slice(0, max).join('').trimEnd()}…`;
      }

      /** `HH:mm` in local time. */
      function dockClock(at) {
        const date = new Date(at);
        if (Number.isNaN(date.getTime())) return '--:--';
        return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
      }

      function toTime(value) {
        const n = typeof value === 'number' ? value : Date.parse(value);
        return Number.isFinite(n) ? n : 0;
      }

      /** When a session entered its current state (done uses `doneAt`). */
      function dockStateTime(session) {
        if (session?.state === 'done' && session.doneAt) return toTime(session.doneAt);
        return toTime(session?.stateAt ?? session?.lastActivityAt);
      }

      /**
       * Sessions the dock counts: every session except the one the dock sits in
       * (§2.7.3 rule 6). Ids are counted once.
       */
      function dockOthers(snapshot, currentSessionId) {
        const list = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
        const seen = new Set();
        const out = [];
        for (const session of list) {
          if (!session || typeof session.id !== 'string' || seen.has(session.id)) continue;
          seen.add(session.id);
          if (currentSessionId && session.id === currentSessionId) continue;
          out.push(session);
        }
        return out;
      }

      /** What the dock calls a session: its state (§4.8.1). */
      function dockKind(session) {
        return session?.state;
      }
      function dockCounts(sessions) {
        const counts = { error: 0, approval: 0, question: 0, failing: 0, interrupted: 0, running: 0, done: 0, idle: 0 };
        for (const session of sessions || []) {
          if (Object.prototype.hasOwnProperty.call(counts, session?.state)) counts[session.state] += 1;
        }
        return counts;
      }

      /** Sessions that need you: the attention states. */
      function dockAttentionTotal(counts) {
        return DOCK_ALERT_KINDS.reduce((sum, kind) => sum + (counts?.[kind] || 0), 0);
      }
      function dockM1AttentionCount(snapshot) {
        const m1 = snapshot?.m1Attention;
        if (!m1 || typeof m1 !== 'object') return 0;
        const n = Number(m1.total);
        if (Number.isFinite(n) && n > 0) return n;
        return (Number(m1.pendingEdits) || 0) + (Number(m1.conflicts) || 0) + (Number(m1.unsyncedBackfills) || 0);
      }

      /**
       * The short line: the highest-priority category only, number first (§4.8, §4.11).
       * @returns {{ kind: string, text: string }}
       */
      function dockShort(t, { counts, m1Attention = 0, unavailable = false } = {}) {
        if (unavailable) return { kind: 'unavailable', text: t('dock.short.unavailable') };
        for (const state of DOCK_ALERT_KINDS) {
          const n = counts?.[state] || 0;
          if (n > 0) {
            const key = state === 'error' ? (n === 1 ? 'dock.short.error.one' : 'dock.short.error.other') : `dock.short.${state}`;
            return { kind: state, text: t(key, { n }) };
          }
        }
        if (m1Attention > 0) return { kind: 'm1Pending', text: t('dock.short.m1Pending', { n: m1Attention }) };
        const running = counts?.running || 0;
        if (running > 0) return { kind: 'running', text: t('dock.short.running', { n: running }) };
        return { kind: 'ready', text: t('dock.short.ready') };
      }

      /** One session's full sentence (`Slate · <title> …`); `kind` defaults to the session's dock kind. */
      function dockSessionSentence(t, session, kind = dockKind(session)) {
        return t(`dock.full.${kind}`, { title: dockTruncateTitle(dockSessionTitle(t, session)) });
      }

      /** The Host sends `title: ''` when it knows none; show `会话 <short id>` / `Session <short id>`. */
      function dockSessionTitle(t, session) {
        const title = String(session?.title ?? '').trim();
        if (title) return title;
        return t('session.untitled', { id: String(session?.id || '').replace(/^session-/, '').slice(0, 8) });
      }

      /** Drop the `Slate · ` prefix (hover-card "recent" entries). */
      function dockStripPrefix(text) {
        return String(text ?? '').replace(PREFIX_RE, '');
      }

      /**
       * The full description of the current short line (dockDetails on, or the hover
       * card lead when nothing is on show).
       */
      function dockSummaryFull(t, { others, counts, m1Attention = 0, unavailable = false }) {
        if (unavailable) return t('dock.full.unavailable');
        const attention = dockAttentionTotal(counts);
        if (attention >= 2) return t('dock.full.multi', { n: attention });
        if (attention === 1) {
          const session = others.find((item) => DOCK_ALERT_KINDS.includes(dockKind(item)));
          if (session) return dockSessionSentence(t, session);
        }
        if (m1Attention > 0) return t('dock.full.m1Pending', { n: m1Attention });
        const running = counts?.running || 0;
        if (running > 0) return t(running === 1 ? 'dock.full.running.one' : 'dock.full.running.other', { n: running });
        return t('dock.full.ready');
      }

      /**
       * Compare a snapshot with what the dock saw before (§4.8 triggers).
       *
       * - A dwell fires when an attention category's count goes up (which covers a
       *   higher-priority category appearing) or a non-current session goes
       *   `running → done`.
       * - Counts going down or states clearing update the short line silently.
       * - The first snapshot only records where we are. An event first seen more than
       *   DOCK_FRESH_MS after it happened (reconnect / reload) is recorded silently.
       * - The ice-blue flash needs a live `running → done` that is fresh.
       * - M10 (§4.8.3): `motion` names the one event animation to play, or null.
       *
       * @returns {{ memo: object, notices: object[], trigger: object | null, flash: boolean, cleared: boolean, motion: string | null }}
       */
      function dockObserve(memo, snapshot, { t, currentSessionId = null, now = Date.now() } = {}) {
        const others = dockOthers(snapshot, currentSessionId);
        const counts = dockCounts(others);
        const states = new Map(others.map((session) => [session.id, session.state]));
        const kinds = new Map(others.map((session) => [session.id, dockKind(session)]));
        const next = { states, kinds, counts };
        if (!memo) return { memo: next, notices: [], trigger: null, flash: false, cleared: false, motion: null };

        const notices = [];
        let flash = false;
        for (const session of others) {
          const kind = kinds.get(session.id);
          const beforeKind = memo.kinds ? memo.kinds.get(session.id) : memo.states.get(session.id);
          const beforeState = memo.states.get(session.id);
          if (beforeKind === kind && beforeState === session.state) continue;
          const at = dockEventTime(session, kind, now);
          const fresh = now - at <= DOCK_FRESH_MS;
          if (!fresh) continue;
          if (DOCK_ALERT_KINDS.includes(kind)) {
            if (beforeKind === kind) continue;
            if ((counts[kind] || 0) <= (memo.counts[kind] || 0)) continue;
          } else if (session.state === 'done') {
            if (beforeState !== 'running') continue;
            if (session.live === true) flash = true;
          } else {
            continue;
          }
          const text = dockSessionSentence(t, session, kind);
          notices.push({ kind, rank: DOCK_RANK[kind], at, sessionId: session.id, text, entry: dockStripPrefix(text) });
        }
        notices.sort((a, b) => a.rank - b.rank || b.at - a.at);
        const cleared = dockCleared(memo, next, others, now);
        return { memo: next, notices, trigger: dockTrigger(t, notices), flash, cleared, motion: dockMotionEvent({ notices, flash, cleared }) };
      }

      /** When the change behind a session's kind happened. */
      function dockEventTime(session, kind, now) {
        return dockStateTime(session) || now;
      }

      /**
       * "Cleared" (§4.8.3): some category that needs you dropped to 0, and at least one
       * of the sessions that left it did so recently (or left the list). Changes found
       * late by a reconcile pass or after a reconnect do not animate.
       */
      function dockCleared(memo, next, others, now) {
        const byId = new Map(others.map((session) => [session.id, session]));
        const beforeKinds = memo.kinds || memo.states;
        for (const kind of DOCK_ALERT_KINDS) {
          if (!(memo.counts[kind] > 0) || (next.counts[kind] || 0) !== 0) continue;
          for (const [id, before] of beforeKinds) {
            if (before !== kind) continue;
            const session = byId.get(id);
            // Gone from the list (archived) while the dock was watching.
            if (!session) return true;
            if (now - (dockStateTime(session) || now) <= DOCK_FRESH_MS) return true;
          }
        }
        return false;
      }

      /**
       * One dwell per observation: the top notice, or "{n} sessions need you" when
       * several sessions newly need attention at once.
       */
      function dockTrigger(t, notices) {
        if (!notices?.length) return null;
        const attention = notices.filter((notice) => DOCK_ALERT_KINDS.includes(notice.kind));
        if (attention.length >= 2) {
          const text = t('dock.full.multi', { n: attention.length });
          return {
            kind: 'multi',
            rank: attention[0].rank,
            at: Math.max(...attention.map((notice) => notice.at)),
            sessionId: null,
            members: attention.map((notice) => ({ sessionId: notice.sessionId, kind: notice.kind })),
            text,
            entry: dockStripPrefix(text),
          };
        }
        const top = notices[0];
        return { ...top, members: [{ sessionId: top.sessionId, kind: top.kind }] };
      }

      /** A trigger still describes the world while every member session keeps its state. */
      function dockTriggerValid(trigger, others) {
        if (!trigger) return false;
        const byId = new Map((others || []).map((session) => [session.id, session]));
        return (trigger.members || []).every((member) => {
          const session = byId.get(member.sessionId);
          if (!session) return false;
          return session.state === member.kind || dockKind(session) === member.kind;
        });
      }

      /** Newest first, at most DOCK_RECENT_MAX; a replaced notice stays in the list (Strata `pushRecent`). */
      function dockPushRecent(list, trigger) {
        if (!trigger) return list || [];
        const entry = { at: trigger.at, text: `${dockClock(trigger.at)} ${trigger.entry}`, sessionId: trigger.sessionId ?? null, kind: trigger.kind };
        return [entry, ...(list || [])].slice(0, DOCK_RECENT_MAX);
      }

      // ---- the 8 s notice on the dock (details off). Paused while hovered or focused (Strata semantics).
      function dockStartDwell(notice, now, paused = false) {
        return paused ? { notice, until: 0, left: DOCK_SHOW_MS } : { notice, until: now + DOCK_SHOW_MS, left: null };
      }
      function dockPauseDwell(dwell, now) {
        if (!dwell || dwell.left != null) return dwell;
        if (now >= dwell.until) return null;
        return { ...dwell, left: dwell.until - now };
      }
      function dockResumeDwell(dwell, now) {
        if (!dwell || dwell.left == null) return dwell;
        return { ...dwell, until: now + dwell.left, left: null };
      }
      function dockDwellActive(dwell, now) {
        return !!dwell && (dwell.left != null || now < dwell.until);
      }

      /**
       * A new trigger while a notice is on show: keep the more important of the two
       * (ties go to the new one) and start the 8 s again. With `others` (the sessions
       * the dock counts), a notice on show that no longer describes them (its session
       * moved on, e.g. error → approval) gives way, so the new notice is not lost.
       */
      function dockNextDwell(current, trigger, now, paused = false, others = null) {
        if (!trigger) return current;
        const stillTrue = !others || dockTriggerValid(current?.notice, others);
        const keep = dockDwellActive(current, now) && stillTrue && current.notice.rank < trigger.rank ? current.notice : trigger;
        return dockStartDwell(keep, now, paused);
      }

      /**
       * What the dock shows.
       * @param {Function} t translator
       * @param {{ snapshot: object | null, currentSessionId?: string | null, failures?: number, now?: number,
       *           dwell?: object | null, lastTrigger?: object | null, flashUntil?: number }} input
       */
      function dockView(t, { snapshot, currentSessionId = null, failures = 0, now = Date.now(), dwell = null, lastTrigger = null, flashUntil = 0 } = {}) {
        const settings = snapshot?.settings || {};
        const hidden = settings.dockEnabled === false;
        const details = settings.dockDetails === true;
        const unavailable = failures >= DOCK_UNAVAILABLE_AFTER;
        const others = dockOthers(snapshot, currentSessionId);
        const counts = dockCounts(others);
        const m1Attention = unavailable ? 0 : dockM1AttentionCount(snapshot);
        const short = dockShort(t, { counts, m1Attention, unavailable });
        const summary = dockSummaryFull(t, { others, counts, m1Attention, unavailable });
        const liveDwell = !unavailable && dockDwellActive(dwell, now) && dockTriggerValid(dwell.notice, others) ? dwell : null;
        const liveTrigger = !unavailable && dockTriggerValid(lastTrigger, others) ? lastTrigger : null;
        const full = details ? liveTrigger?.text || summary : liveDwell?.notice.text || summary;
        const label = details ? full : liveDwell ? liveDwell.notice.text : short.text;
        const attention = others
          .filter((session) => DOCK_ALERT_KINDS.includes(dockKind(session)))
          .sort((a, b) => DOCK_RANK[dockKind(a)] - DOCK_RANK[dockKind(b)] || dockStateTime(b) - dockStateTime(a));
        const look = dockAppearance({ counts, m1Attention, unavailable, success: !unavailable && now < flashUntil });
        const projects = new Map((Array.isArray(snapshot?.projects) ? snapshot.projects : []).map((project) => [project.projectId, project.kind === 'unassigned' ? t('sidebar.project.unassigned') : project.name]));
        return {
          hidden,
          details,
          state: unavailable ? 'unavailable' : short.kind,
          short: short.text,
          label,
          full,
          dwelling: !details && Boolean(liveDwell),
          success: !unavailable && now < flashUntil,
          running: !unavailable && counts.running > 0,
          m1Attention,
          tone: look.tone,
          hollow: look.hollow,
          sweep: look.sweep,
          counts,
          attentionRows: attention.slice(0, DOCK_ATTENTION_ROWS).map((session) => ({
            sessionId: session.id,
            state: dockKind(session),
            text: [t(`dock.state.${dockKind(session)}`), projects.get(session.projectId) || '', dockSessionTitle(t, session)].filter(Boolean).join(' · '),
          })),
          summaryLine: t('dock.card.summary', { running: counts.running, done: counts.done }),
        };
      }

      // ---------------------------------------------------------------------------
      // M10: colour and motion D, "the lanes themselves move" (SPEC §4.8.2 / §4.8.3).
      // Pure parts only: which event plays, the resting look, and the geometry of each
      // frame. src/dock.js drives the frames with a short requestAnimationFrame loop
      // that runs only while an event plays (idle: 0 frames).

      /** Event durations in ms (§4.8.3). `clear` = three 420 ms lanes, 90 ms apart. */
      const DOCK_MOTION_MS = Object.freeze({ bump: 540, raise: 1500, extend: 620, retract: 520, clear: 600 });
      /** Lane stagger and per-lane duration for `clear`. */
      const DOCK_CLEAR_STAGGER_MS = 90;
      const DOCK_CLEAR_LANE_MS = 420;
      /** Running sweep loop (CSS only), seconds. */
      const DOCK_SWEEP_S = 3.4;

      /**
       * One event per observation, by priority 报错 > 等你处理 > 完成 > 已清除 (rule 6).
       * Notices only exist for fresh, live changes, so reconcile passes, reconnects and
       * the first snapshot never animate (rule 5).
       */
      function dockMotionEvent({ notices = [], flash = false, cleared = false } = {}) {
        if (notices.some((notice) => DOCK_RED_KINDS.includes(notice.kind))) return 'bump';
        if (notices.some((notice) => DOCK_WAITING_KINDS.includes(notice.kind))) return 'raise';
        if (flash) return 'extend';
        if (cleared) return 'clear';
        return null;
      }

      /**
       * The resting look (§4.8.2 / §4.8.3):
       * - tone: `unavailable` (light grey, dashed lanes) > `error` (red while error /
       *   failing is present) > `success` (ice blue until flashUntil) > `fg`. Red wins
       *   over ice blue without clearing the flash, so blue comes back if red clears in time.
       * - hollow: a waiting kind is present (the node is a ring until all of them clear).
       * - sweep: running sessions and nothing red or waiting.
       */
      function dockAppearance({ counts, m1Attention = 0, unavailable = false, success = false } = {}) {
        if (unavailable) return { tone: 'unavailable', hollow: false, sweep: false };
        const red = DOCK_RED_KINDS.some((kind) => (counts?.[kind] || 0) > 0) || (Number(m1Attention) || 0) > 0;
        const waiting = DOCK_WAITING_KINDS.some((kind) => (counts?.[kind] || 0) > 0);
        return {
          tone: red ? 'error' : success ? 'success' : 'fg',
          hollow: waiting,
          sweep: !red && !waiting && (counts?.running || 0) > 0,
        };
      }

      /**
       * Resting geometry in viewBox units. `merged` is the ice-blue "done" shape: the
       * middle lane reaches the node (14 → 21.9) and the node is gone (r 1.6, opacity 0).
       */
      function dockRestGeometry({ merged = false } = {}) {
        return { t1w: 22, t2w: merged ? 21.9 : 14, t3w: 18, r: merged ? 1.6 : 2.4, nodeOpacity: merged ? 0 : 1, nodeDx: 0, nodeDy: 0 };
      }
      const dockEase = Object.freeze({
        in: (t) => t * t * t,
        out: (t) => 1 - Math.pow(1 - t, 3),
        inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
        outBack: (t) => {
          const c = 1.7;
          return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
        },
      });

      const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);
      /** One hit: 40 % in (ease-in), 60 % back (ease-out). */
      const hit = (u) => (u <= 0 || u >= 1 ? 0 : u < 0.4 ? dockEase.in(u / 0.4) : 1 - dockEase.out((u - 0.4) / 0.6));

      /**
       * Geometry of one frame, `elapsed` ms into event `kind`, around the resting
       * geometry `rest`. At or past the end it is exactly `rest`.
       * @param {'bump'|'raise'|'extend'|'retract'|'clear'} kind
       * @param {{ pop?: boolean }} [opts] clear: the node pops 0.7 → 1 (the resting look changed)
       */
      function dockMotionFrame(kind, elapsed, rest, { pop = false } = {}) {
        const duration = DOCK_MOTION_MS[kind];
        if (!duration || elapsed >= duration) return { ...rest };
        const t = clamp01(elapsed / duration);
        const f = { ...rest };
        if (kind === 'bump') {
          // Two knocks to the left: -3, then -1.8 (0.6x). At the bottom of a knock (> 75 %)
          // the middle lane is pushed 14 → 12.8 and springs back.
          const o = t < 0.5 ? hit(t / 0.5) : 0.6 * hit((t - 0.5) / 0.5);
          f.nodeDx = -3 * o;
          f.t2w = rest.t2w - 1.2 * Math.max(0, (o - 0.75) / 0.25);
        } else if (kind === 'raise') {
          // Up 3.4 in 35 % (ease-out), hold 25 %, down in 40 % (ease-in-out).
          const y = t < 0.35 ? dockEase.out(t / 0.35) : t < 0.6 ? 1 : 1 - dockEase.inOut((t - 0.6) / 0.4);
          f.nodeDy = -3.4 * y;
        } else if (kind === 'extend') {
          const e = dockEase.inOut(t);
          const k = Math.max(0, (e - 0.55) / 0.45);
          f.t2w = 14 + 7.9 * e;
          f.r = 2.4 - 0.8 * k;
          f.nodeOpacity = 1 - k;
        } else if (kind === 'retract') {
          const e = dockEase.inOut(t);
          const k = Math.max(0, (t - 0.35) / 0.65);
          f.t2w = 21.9 - 7.9 * e;
          f.r = 1.6 + 0.8 * dockEase.outBack(k);
          f.nodeOpacity = Math.min(1, k * 1.5);
        } else if (kind === 'clear') {
          const lanes = ['t1w', 't2w', 't3w'];
          lanes.forEach((key, i) => {
            const u = (elapsed - i * DOCK_CLEAR_STAGGER_MS) / DOCK_CLEAR_LANE_MS;
            if (u > 0 && u < 1) f[key] = rest[key] - 2.4 * Math.sin(u * Math.PI);
          });
          if (pop) {
            const u = clamp01(elapsed / DOCK_CLEAR_LANE_MS);
            f.r = rest.r * (0.7 + 0.3 * dockEase.outBack(u));
          }
        }
        return f;
      }

      /** ④ 边聊边记: ledger sequence of the current session's project (null when unknown). */
      /**
       * 0.3.2 ① 带着进度开新对话: the current chat's context is high (Strata only). The snapshot
       * carries `ratio` on a session only when Strata is present, the session is live and the ratio
       * passed the shown line, so its presence is the whole signal.
       */
      function dockContextHigh(snapshot, currentSessionId) {
        if (!snapshot || !currentSessionId) return false;
        const sessions = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
        const cur = sessions.find((s) => s && s.id === currentSessionId);
        return Boolean(cur && typeof cur.ratio === 'number' && Number.isFinite(cur.ratio));
      }
      function dockLedgerSeq(snapshot, currentSessionId) {
        if (!snapshot || !currentSessionId) return null;
        const sessions = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
        const cur = sessions.find((s) => s && s.id === currentSessionId);
        if (!cur || !cur.projectId) return null;
        const projects = Array.isArray(snapshot.projects) ? snapshot.projects : [];
        const p = projects.find((x) => x && x.projectId === cur.projectId);
        return p && Number.isInteger(p.ledgerSeq) ? p.ledgerSeq : null;
      }
      /* Composer Dock UI (SPEC §4.8) and the S1 glyph (§4.10).
       *
       * Client-only script fragment. scripts/build.mjs places it, together with
       * src/dock-model.js and src/settings-page.js, inside one closure after
       * src/client.js, so `React`, `h` and `SLATE_I18N` come from the bundle scope and
       * the dock-model functions are in scope. It is never imported by Node.
       *
       * Data: the module-level snapshot feed from client.js (one SSE per window),
       * passed in as `feed`. The dock never opens its own stream.
       */

      const DOCK_TYPE_ID = 'dsh-slate';
      const DOCK_PKG = '@lightcheng/dsh-slate';
      const DOCK_SLOT_ID = 'dsh-slate-status';
      const DOCK_LOCALE_NS = 'dsh-slate.dock';

      /** One empty paragraph: what DSH's Lexical composer holds when it is empty. */
      const LEXICAL_EMPTY_STATE = JSON.stringify({
        root: {
          children: [{ children: [], direction: null, format: '', indent: 0, type: 'paragraph', version: 1 }],
          direction: null,
          format: '',
          indent: 0,
          type: 'root',
          version: 1,
        },
      });

      /**
       * Window-wide "recent" list for the hover card (§4.8): newest first, ≤ 5,
       * Client memory only, so a reload or a DSH restart clears it.
       */
      const dockRecentMemory = { list: [], keys: new Set(), listeners: new Set() };

      function dockRememberTrigger(trigger) {
        const key = `${trigger.kind}|${trigger.sessionId || (trigger.members || []).map((m) => m.sessionId).join(',')}|${trigger.at}`;
        // Two docks (two composers) seeing the same change write it once.
        if (dockRecentMemory.keys.has(key)) return;
        dockRecentMemory.keys.add(key);
        if (dockRecentMemory.keys.size > 200) dockRecentMemory.keys = new Set([...dockRecentMemory.keys].slice(-50));
        dockRecentMemory.list = dockPushRecent(dockRecentMemory.list, trigger);
        for (const fn of [...dockRecentMemory.listeners]) {
          try {
            fn();
          } catch {
            // Isolate subscriber errors.
          }
        }
      }

      /** The 18px S1 glyph, static: three tracks and a pulse node, `fill="currentColor"` (tab title). */
      function SlateGlyph({ className = 'slate-glyph' } = {}) {
        return h(
          'svg',
          { className, viewBox: '0 0 32 32', width: 18, height: 18, fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' },
          h('rect', { x: 5, y: 7, width: 22, height: 3.2, rx: 1.6, opacity: 0.34 }),
          h('rect', { x: 5, y: 14.4, width: 14, height: 3.2, rx: 1.6, opacity: 0.72 }),
          h('circle', { className: 'slate-pulse', cx: 24.5, cy: 16, r: 2.4 }),
          h('rect', { x: 5, y: 21.8, width: 18, height: 3.2, rx: 1.6 })
        );
      }

      const DOCK_REDUCE_QUERY = '(prefers-reduced-motion: reduce)';
      function dockReducedNow() {
        try {
          return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DOCK_REDUCE_QUERY).matches;
        } catch {
          return false;
        }
      }
      /** `prefers-reduced-motion: reduce`, live. */
      function useDockReducedMotion() {
        const [reduced, setReduced] = React.useState(dockReducedNow);
        React.useEffect(() => {
          if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
          const query = window.matchMedia(DOCK_REDUCE_QUERY);
          const sync = () => setReduced(query.matches);
          sync();
          if (typeof query.addEventListener === 'function') {
            query.addEventListener('change', sync);
            return () => query.removeEventListener('change', sync);
          }
          query.addListener?.(sync);
          return () => query.removeListener?.(sync);
        }, []);
        return reduced;
      }

      let dockGlyphSerial = 0;

      /**
       * The dock glyph with colour and motion D (§4.8.2 / §4.8.3). The resting look comes
       * from props (React attributes); an event plays as a short requestAnimationFrame
       * loop that writes 3–4 SVG attributes per frame and puts the resting values back at
       * the end. Nothing runs while idle; running is one CSS transform (`.slate-sweep`).
       * Under reduced motion no event plays and the resting look changes colour only
       * (the hollow node and the dashed lanes are static shapes and stay).
       */
      function SlateDockGlyph({ tone = 'fg', hollow = false, sweep = false, motion = null, reduced = false }) {
        const ids = React.useRef(null);
        if (!ids.current) {
          dockGlyphSerial += 1;
          ids.current = { clip: `slate-sweep-clip-${dockGlyphSerial}`, mask: `slate-dash-mask-${dockGlyphSerial}` };
        }
        const merged = tone === 'success' && !reduced;
        const rest = dockRestGeometry({ merged });
        const restRef = React.useRef(rest);
        restRef.current = rest;
        const els = { t1: React.useRef(null), t2: React.useRef(null), t3: React.useRef(null), node: React.useRef(null), nodeG: React.useRef(null) };
        const handle = React.useRef(0);
        const [playing, setPlaying] = React.useState(null);
        const prev = React.useRef({ motionId: motion?.id ?? 0, merged, look: `${tone}|${hollow}` });

        const paint = (f) => {
          const t1 = els.t1.current;
          const t2 = els.t2.current;
          const t3 = els.t3.current;
          const node = els.node.current;
          const nodeG = els.nodeG.current;
          if (!t1 || !t2 || !t3 || !node || !nodeG) return;
          t1.setAttribute('width', f.t1w.toFixed(2));
          t2.setAttribute('width', f.t2w.toFixed(2));
          t3.setAttribute('width', f.t3w.toFixed(2));
          node.setAttribute('r', f.r.toFixed(2));
          node.setAttribute('opacity', f.nodeOpacity.toFixed(2));
          if (f.nodeDx || f.nodeDy) nodeG.setAttribute('transform', `translate(${f.nodeDx.toFixed(2)} ${f.nodeDy.toFixed(2)})`);
          else nodeG.removeAttribute('transform');
        };
        const stop = () => {
          if (!handle.current) return;
          cancelAnimationFrame(handle.current);
          handle.current = 0;
          paint(restRef.current);
          setPlaying(null);
        };
        const play = (kind, pop) => {
          if (handle.current) cancelAnimationFrame(handle.current);
          handle.current = 0;
          if (typeof requestAnimationFrame !== 'function') return;
          const duration = DOCK_MOTION_MS[kind];
          let start = 0;
          setPlaying(kind);
          const frame = (now) => {
            if (!start) start = now;
            const elapsed = now - start;
            paint(dockMotionFrame(kind, elapsed, restRef.current, { pop }));
            if (elapsed < duration) handle.current = requestAnimationFrame(frame);
            else {
              handle.current = 0;
              paint(restRef.current);
              setPlaying(null);
            }
          };
          handle.current = requestAnimationFrame(frame);
        };

        React.useLayoutEffect(() => {
          const before = prev.current;
          const look = `${tone}|${hollow}`;
          const motionId = motion?.id ?? 0;
          prev.current = { motionId, merged, look };
          if (reduced) {
            stop();
            return;
          }
          let kind = null;
          let pop = false;
          if (motion && motionId !== before.motionId) {
            kind = motion.kind;
            pop = kind === 'clear' && before.look !== look;
            // The done shape only plays while the glyph is actually ice blue (red wins).
            if (kind === 'extend' && !merged) kind = null;
          } else if (before.merged && !merged && tone !== 'unavailable' && tone !== 'error') {
            kind = 'retract';
          }
          if (kind) play(kind, pop);
        }, [motion?.id, merged, tone, hollow, reduced]);

        React.useEffect(() => () => {
          if (handle.current) cancelAnimationFrame(handle.current);
          handle.current = 0;
        }, []);

        const cls = ['slate-glyph', `is-${tone}`, hollow ? 'is-hollow' : '', sweep && !reduced ? 'is-sweep' : ''].filter(Boolean).join(' ');
        return h(
          'svg',
          { className: cls, viewBox: '0 0 32 32', width: 18, height: 18, fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false', 'data-motion': playing || undefined },
          h(
            'defs',
            null,
            h('clipPath', { id: ids.current.clip }, h('rect', { x: 5, y: 14.4, width: 14, height: 3.2, rx: 1.6 })),
            // Unavailable: the lanes break into dashes (cuts 1.8 wide at x 9.2 / 14.6 / 20).
            h(
              'mask',
              { id: ids.current.mask, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 32, height: 32 },
              h('rect', { x: 0, y: 0, width: 32, height: 32, fill: 'white' }),
              h('rect', { x: 9.2, y: 0, width: 1.8, height: 32, fill: 'black' }),
              h('rect', { x: 14.6, y: 0, width: 1.8, height: 32, fill: 'black' }),
              h('rect', { x: 20, y: 0, width: 1.8, height: 32, fill: 'black' })
            )
          ),
          h(
            'g',
            { className: 'slate-tracks', mask: tone === 'unavailable' ? `url(#${ids.current.mask})` : undefined },
            h('rect', { ref: els.t1, className: 'slate-t1', x: 5, y: 7, width: rest.t1w, height: 3.2, rx: 1.6, opacity: 0.34 }),
            h('rect', { ref: els.t2, className: 'slate-t2', x: 5, y: 14.4, width: rest.t2w, height: 3.2, rx: 1.6, opacity: 0.72 }),
            h('rect', { ref: els.t3, className: 'slate-t3', x: 5, y: 21.8, width: rest.t3w, height: 3.2, rx: 1.6 }),
            h('g', { clipPath: `url(#${ids.current.clip})` }, h('rect', { className: 'slate-sweep', x: 0, y: 14.4, width: 5, height: 3.2 }))
          ),
          h('g', { ref: els.nodeG, className: 'slate-node' }, h('circle', { ref: els.node, className: 'slate-pulse', cx: 24.5, cy: 16, r: rest.r, opacity: rest.nodeOpacity }))
        );
      }

      function useDockLocale(getLocale, subscribeLocale) {
        const [locale, setLocale] = React.useState(() => (getLocale ? getLocale() : 'zh'));
        React.useEffect(() => {
          if (!getLocale || !subscribeLocale) return undefined;
          setLocale(getLocale());
          return subscribeLocale((next) => setLocale(next));
        }, [getLocale, subscribeLocale]);
        return locale;
      }

      function SlateDock({ ctx, feed, api, openSession, getLocale, subscribeLocale, recapTracker, sessionId }) {
        const locale = useDockLocale(getLocale, subscribeLocale);
        const t = React.useMemo(() => SLATE_I18N.createTranslator(locale), [locale]);
        const tRef = React.useRef(t);
        tRef.current = t;
        const [feedState, setFeedState] = React.useState(() => feed.getState());
        const [dwell, setDwell] = React.useState(null);
        const [lastTrigger, setLastTrigger] = React.useState(null);
        const [flashUntil, setFlashUntil] = React.useState(0);
        const [announce, setAnnounce] = React.useState('');
        const [motion, setMotion] = React.useState(null);
        const reduced = useDockReducedMotion();
        const [, setTick] = React.useState(0);
        const [overlayOpen, setOverlayOpen] = React.useState(false);
        const [overlayTargetProjectId, setOverlayTargetProjectId] = React.useState(null);
        const [recapOpen, setRecapOpen] = React.useState(false);
        const [recapExpanded, setRecapExpanded] = React.useState(false);
        const [recapAwayMinutes, setRecapAwayMinutes] = React.useState(0);
        const [recapData, setRecapData] = React.useState({ now: '', next: '' });
        const [ledgerPulseUntil, setLedgerPulseUntil] = React.useState(0);
        const ledgerSeqRef = React.useRef(null);
        const hovered = React.useRef(false);
        const memo = React.useRef(null);
        const seenSnapshot = React.useRef(null);
        const dockBtnRef = React.useRef(null);
        const feedStateRef = React.useRef(feedState);
        feedStateRef.current = feedState;
        const sessionIdRef = React.useRef(sessionId);
        sessionIdRef.current = sessionId;

        React.useEffect(() => {
          const sync = () => setFeedState(feed.getState());
          const unsubscribe = feed.subscribe(sync);
          sync();
          return unsubscribe;
        }, [feed]);

        const loadAndShowRecap = React.useCallback(async ({ awayMinutes = 0, expanded = false } = {}) => {
          setOverlayOpen(false);
          setRecapAwayMinutes(awayMinutes);
          setRecapExpanded(Boolean(expanded));
          setRecapOpen(true);
          try {
            const ov = await api?.getOverlayState?.({ ...(sessionIdRef.current ? { sessionId: sessionIdRef.current } : {}) });
            const pr = ov?.v3Ledger?.progressRecap;
            if (ov?.v3Ledger) {
              setRecapData({ now: pr?.now || '', next: pr?.next || '' });
            }
          } catch {
            // Keep fallback strings when state fetch fails.
          }
        }, [api]);

        // Trigger Recap capsule when returning after >= 3 min away on a substantive session.
        React.useEffect(() => {
          if (!recapTracker || typeof recapTracker.subscribe !== 'function') return undefined;
          const maybeShow = (mins) => {
            if (mins < 3) return;
            const snap = feedStateRef.current?.snapshot;
            if (typeof ovSessionHasSubstantiveConversation === 'function'
              && !ovSessionHasSubstantiveConversation(snap, sessionIdRef.current)) {
              return;
            }
            loadAndShowRecap({ awayMinutes: mins, expanded: false });
          };
          const pendingMins = recapTracker.getAwayMinutes?.() || 0;
          if (pendingMins >= 3) maybeShow(pendingMins);
          return recapTracker.subscribe(maybeShow);
        }, [recapTracker, loadAndShowRecap]);

        // Intercept `/recap` command in the composer input (without sending to the model).
        React.useEffect(() => {
          if (typeof document === 'undefined') return undefined;
          const findComposerRoot = () => {
            let cur = dockBtnRef.current?.parentElement || null;
            while (cur && cur !== document.body) {
              if (cur.querySelector?.('[contenteditable], textarea')) return cur;
              cur = cur.parentElement;
            }
            return null;
          };
          const readEditorText = (el) => {
            if (!el) return '';
            if (el.isContentEditable) return String(el.textContent || '');
            return String(el.value || '');
          };
          const clearEditor = (el) => {
            if (!el) return;
            if (el.isContentEditable) {
              // Rich editors (ProseMirror / Lexical) keep their own document state: writing textContent
              // is undone on their next render, so delete through the selection, which they observe.
              // DSH's composer is Lexical: replace its state with one empty paragraph through the editor
              // instance, so the host's own composer state follows.
              const lex = el.__lexicalEditor;
              if (lex && typeof lex.parseEditorState === 'function' && typeof lex.setEditorState === 'function') {
                try {
                  lex.setEditorState(lex.parseEditorState(LEXICAL_EMPTY_STATE));
                  return; // Lexical reconciles the DOM on its own schedule.
                } catch {
                  // Fall through to the selection path.
                }
              }
              let ok = false;
              try {
                el.focus();
                const sel = window.getSelection?.();
                if (sel) {
                  const range = document.createRange();
                  range.selectNodeContents(el);
                  sel.removeAllRanges();
                  sel.addRange(range);
                  ok = document.execCommand?.('delete', false) === true;
                }
              } catch {
                ok = false;
              }
              if (ok && !readEditorText(el).trim()) return; // execCommand already fired the input event.
              el.textContent = '';
            } else {
              const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
              if (setter) setter.call(el, '');
              else el.value = '';
            }
            el.dispatchEvent(new Event('input', { bubbles: true }));
          };
          const onKeyDown = (e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
            const root = findComposerRoot();
            if (!root || !root.contains(e.target)) return;
            const editor = e.target.matches?.('[contenteditable], textarea') ? e.target : root.querySelector('[contenteditable], textarea');
            if (!editor) return;
            if (readEditorText(editor).trim().toLowerCase() !== '/recap') return;
            e.preventDefault();
            e.stopPropagation();
            clearEditor(editor);
            loadAndShowRecap({ awayMinutes: 0, expanded: true });
          };
          const onClickCapture = (e) => {
            const btn = e.target?.closest?.('button');
            if (!btn || btn === dockBtnRef.current) return;
            const root = findComposerRoot();
            if (!root || !root.contains(btn)) return;
            const editor = root.querySelector?.('[contenteditable], textarea');
            if (!editor || readEditorText(editor).trim().toLowerCase() !== '/recap') return;
            if (btn.type === 'submit' || /send|发送/i.test(btn.getAttribute('aria-label') || btn.textContent || '')) {
              e.preventDefault();
              e.stopPropagation();
              clearEditor(editor);
              loadAndShowRecap({ awayMinutes: 0, expanded: true });
            }
          };
          document.addEventListener('keydown', onKeyDown, true);
          document.addEventListener('click', onClickCapture, true);
          return () => {
            document.removeEventListener('keydown', onKeyDown, true);
            document.removeEventListener('click', onClickCapture, true);
          };
        }, [loadAndShowRecap]);

        // ④ 边聊边记: the ledger of this session's project changed in the background -> brief "+1" on the icon.
        const ledgerSeqNow = dockLedgerSeq(feedState.snapshot, sessionId || null);
        const contextHigh = dockContextHigh(feedState.snapshot, sessionId || null);
        React.useEffect(() => {
          const prev = ledgerSeqRef.current;
          ledgerSeqRef.current = ledgerSeqNow;
          if (prev === null || ledgerSeqNow === null || ledgerSeqNow <= prev) return undefined;
          const until = Date.now() + 2400;
          setLedgerPulseUntil(until);
          const timer = setTimeout(() => setLedgerPulseUntil(0), 2420);
          return () => clearTimeout(timer);
        }, [ledgerSeqNow]);

        // Another session in this composer: start over silently.
        React.useEffect(() => {
          ledgerSeqRef.current = null;
          setLedgerPulseUntil(0);
          memo.current = null;
          seenSnapshot.current = null;
          setDwell(null);
          setLastTrigger(null);
          setFlashUntil(0);
          setMotion(null);
        }, [sessionId]);

        // Observe each new snapshot once (§4.8 triggers; the first one only records).
        React.useEffect(() => {
          const snapshot = feedState.snapshot;
          if (!snapshot || snapshot === seenSnapshot.current) return;
          seenSnapshot.current = snapshot;
          const now = Date.now();
          const observed = dockObserve(memo.current, snapshot, { t: tRef.current, currentSessionId: sessionId || null, now });
          memo.current = observed.memo;
          if (observed.flash) setFlashUntil(now + DOCK_SHOW_MS);
          // One event animation per observation (§4.8.3 rule 6); the glyph skips it under reduced motion.
          if (observed.motion) setMotion((current) => ({ kind: observed.motion, id: (current?.id || 0) + 1 }));
          const trigger = observed.trigger;
          if (!trigger) return;
          setLastTrigger(trigger);
          setAnnounce(trigger.text);
          if (snapshot.settings?.dockDetails === true) setDwell(null);
          else {
            const others = dockOthers(snapshot, sessionId || null);
            setDwell((current) => dockNextDwell(current, trigger, now, hovered.current, others));
          }
        }, [feedState.snapshot, sessionId]);

        // Settle on time (end of the dwell or of the flash), not on the next snapshot.
        React.useEffect(() => {
          const now = Date.now();
          const ends = [];
          if (dwell && dwell.left == null && dwell.until > now) ends.push(dwell.until);
          if (flashUntil > now) ends.push(flashUntil);
          if (!ends.length) return undefined;
          const timer = setTimeout(() => setTick((value) => value + 1), Math.min(...ends) - now + 20);
          return () => clearTimeout(timer);
        }, [dwell, flashUntil]);

        const now = Date.now();
        const view = dockView(t, { snapshot: feedState.snapshot, currentSessionId: sessionId || null, failures: feedState.failures, now, dwell, lastTrigger, flashUntil });
        if (view.hidden) return null;

        const toggleOverlay = () => {
          setRecapOpen(false);
          setOverlayTargetProjectId(null);
          setOverlayOpen((prev) => !prev);
        };
        const openOverlayFromCapsule = () => {
          setRecapOpen(false);
          recapTracker?.clearAway?.();
          setOverlayTargetProjectId(null);
          setOverlayOpen(true);
        };
        const openSettings = () => {
          try {
            ctx.get?.('pluginNavigation')?.openBundle?.(DOCK_PKG);
          } catch {
            // Navigation is optional.
          }
        };
        const pause = () => {
          if (hovered.current) return;
          hovered.current = true;
          setDwell((current) => dockPauseDwell(current, Date.now()));
        };
        const resume = () => {
          if (!hovered.current) return;
          hovered.current = false;
          setDwell((current) => dockResumeDwell(current, Date.now()));
        };
        const onBlur = (event) => {
          if (event.currentTarget.contains?.(event.relatedTarget)) return;
          resume();
        };

        return h(
          'span',
          {
            className: 'slate-dock-wrap',
            'data-state': view.state,
            'data-session-id': sessionId || undefined,
            'data-overlay-open': overlayOpen ? 'true' : undefined,
            onMouseEnter: pause,
            onMouseLeave: resume,
            onFocus: pause,
            onBlur,
            lang: locale,
          },
          h(
            'button',
            {
              ref: dockBtnRef,
              type: 'button',
              className: 'slate-dock',
              'aria-label': view.full,
              'aria-expanded': overlayOpen ? 'true' : 'false',
              onClick: toggleOverlay,
              'data-state': view.state,
              'data-dwell': view.dwelling ? 'true' : undefined,
              'data-details': view.details ? 'true' : undefined,
              'data-context-high': contextHigh ? 'true' : undefined,
              ...(contextHigh ? { title: t('dock.contextHigh') } : {}),
            },
            h(SlateDockGlyph, { tone: view.tone, hollow: view.hollow, sweep: view.sweep, motion, reduced }),
            // Keyed by the text so the swap back to the short line fades in (not under reduce-motion).
            h('span', { key: view.label, className: 'slate-dock-text', 'aria-hidden': 'true' }, view.label),
            ledgerPulseUntil > now && !overlayOpen
              ? h('span', { className: 'slate-dock-plus', 'data-slate-ledger-pulse': 'true', 'aria-hidden': 'true' }, '+1')
              : null
          ),
          h('span', { className: 'slate-sr', role: 'status', 'aria-live': 'polite' }, announce),
          !overlayOpen && typeof SlateRecapCapsule === 'function'
            ? h(SlateRecapCapsule, {
                open: recapOpen,
                awayMinutes: recapAwayMinutes,
                expanded: recapExpanded,
                recapNow: recapData.now,
                recapNext: recapData.next,
                onToggleExpand: () => setRecapExpanded((prev) => !prev),
                onOpenLedger: openOverlayFromCapsule,
                onClose: () => {
                  setRecapOpen(false);
                  recapTracker?.clearAway?.();
                },
                anchorRef: dockBtnRef,
                locale,
                t,
              })
            : null,
          typeof SlateStatusOverlay === 'function'
            ? h(SlateStatusOverlay, {
                open: overlayOpen,
                initialProjectId: overlayTargetProjectId,
                onClose: () => {
                  setOverlayOpen(false);
                  setOverlayTargetProjectId(null);
                },
                onJumpSession: openSession,
                onOpenSettings: openSettings,
                sessionId,
                feedState,
                api,
                locale,
                t,
                anchorRef: dockBtnRef,
              })
            : null
        );
      }

      function mountSlateStyles(ctx, tagId, cssText, label) {
        ctx.effect(() => {
          if (typeof document === 'undefined' || !cssText) return undefined;
          if (document.querySelector(`style[data-plugin-css=${JSON.stringify(tagId)}]`) !== null) return undefined;
          const tag = document.createElement('style');
          tag.dataset.plugin = DOCK_TYPE_ID;
          tag.dataset.pluginCss = tagId;
          tag.textContent = cssText;
          document.head.appendChild(tag);
          return () => tag.remove();
        }, label);
      }

      function dictionariesWithPrefix(prefix) {
        const pick = (dict) => Object.fromEntries(Object.entries(dict).filter(([key]) => key.startsWith(prefix)));
        return { zh: pick(SLATE_I18N.zh), en: pick(SLATE_I18N.en) };
      }

      /** `conversation.composer.dock`, order 0: after Mem0 (-1) and Strata (-0.5). */
      function mountSlateDock(ctx, { feed, api, openSession, getLocale, subscribeLocale, recapTracker }) {
        mountSlateStyles(ctx, 'dsh-slate/dock.css', typeof DOCK_CSS === 'string' ? DOCK_CSS : '', 'dsh-slate: dock and settings styles');
        try {
          const localeService = ctx.get?.('locale');
          if (typeof localeService?.register === 'function') {
            ctx.effect(() => localeService.register(DOCK_LOCALE_NS, dictionariesWithPrefix('dock.')), 'dsh-slate: dock dictionaries');
          }
        } catch {
          // The dock carries its own dictionaries; host registration is optional.
        }
        ctx.effect(
          () =>
            ctx.slots.inject('conversation.composer.dock', () =>
              ctx.slots.register(
                { name: 'conversation.composer.dock', id: DOCK_SLOT_ID, order: 0, locale: DOCK_LOCALE_NS },
                (props) => h(SlateDock, { ctx, feed, api, openSession, getLocale, subscribeLocale, recapTracker, sessionId: props?.sessionId })
              )
            ),
          'dsh-slate: composer dock'
        );
      }
      /* Settings page (SPEC §4.9): `plugins.bundle.config`, entry id `dsh-slate`.
       *
       * Client-only script fragment, bundled after src/client.js together with
       * src/settings.js (defaults, resolveSettings, save ops), src/dock-model.js and src/dock.js (see scripts/build.mjs). Layout and save
       * semantics follow DSH-Strata's settings page: changes are written only on
       * "Save settings" in the floating save bar (same bar as DSH-Mem0), through `form.mutate(ops, snapshot.revision)`; a field equal to its
       * default is sent as `unset`, anything else as `set`.
       *
       * The "Works with" card only shows the family status the Host reports in the
       * snapshot's `capabilities.family` (no switches; a linked sibling is used
       * automatically, user 2026-12-01). The Client never reads `configForms` for
       * anything else (§4.9.3).
       */

      const SETTINGS_ENTRY_ID = 'dsh-slate';
      const SETTINGS_LOCALE_NS = 'dsh-slate.settings';

      /** 决策模型 (the model 边聊边记 uses): a custom endpoint; empty fields are `unset`. */
      const SETTINGS_DECISION_KEYS = DECISION_MODEL_KEYS;

      function settingsResolveDecisionDraft(raw) {
        const input = unwrapConfig(raw);
        const out = {};
        for (const key of SETTINGS_DECISION_KEYS) out[key] = typeof input[key] === 'string' ? input[key].trim() : '';
        return out;
      }

      function settingsDecisionSaveOps(draft, initial) {
        const ops = [];
        for (const key of SETTINGS_DECISION_KEYS) {
          const next = typeof draft[key] === 'string' ? draft[key].trim() : '';
          const prev = typeof initial[key] === 'string' ? initial[key].trim() : '';
          if (next === prev) continue;
          ops.push(next ? { op: 'set', path: [key], value: next } : { op: 'unset', path: [key] });
        }
        return ops;
      }

      function settingsDedupeOps(ops) {
        const map = new Map();
        for (const op of ops) {
          if (!op || !Array.isArray(op.path)) continue;
          map.set(op.path.join('.'), op);
        }
        return [...map.values()];
      }

      /** "现在用：…" line of 决策模型 from the Host's model environment (custom → DSH decision → default). */
      function settingsDecisionUsing(modelEnv, t) {
        const source = modelEnv?.activeSource;
        const model = modelEnv?.activeModel?.name || modelEnv?.activeModel?.model || '';
        if (source === 'custom-decision' && model) return { kind: 'custom', text: t('settings.decision.using.custom', { model }) };
        if (source === 'host-decision' && model) return { kind: 'host', text: t('settings.decision.using.host', { model }) };
        if (source === 'host-default' && model) return { kind: 'default', text: t('settings.decision.using.default', { model }) };
        return { kind: 'none', text: t('settings.decision.using.none') };
      }

      /**
       * Hot reload (§4.9.3) was verified on a real Host in M4 (scripts/dock-ui-test.mjs):
       * a saved value reaches the next snapshot without a restart. Flip to true only
       * if that check fails, so the page says "takes effect after restarting DSH".
       */
      const SETTINGS_NEEDS_RESTART = false;

      function SlateToggle({ label, hint, checked, onChange, disabled }) {
        return h(
          'div',
          { className: 'slate-toggle-row' },
          h('div', { className: 'slate-toggle-copy' }, h('span', { className: 'slate-toggle-label' }, label), hint ? h('span', { className: 'slate-hint' }, hint) : null),
          h(
            'button',
            { type: 'button', className: 'slate-toggle', role: 'switch', 'aria-checked': checked, 'aria-label': label, 'data-on': checked ? 'true' : 'false', disabled, onClick: () => onChange(!checked) },
            h('span')
          )
        );
      }

      /**
       * 「边聊边记」 card (0.3.2): only two items. The switch is a Slate preference shared with the
       * overlay and applies at once; 决策模型 fields are saved with the save bar.
       */
      function SlateLedgerCard({ t, ddraft, setD, writable, autoLedger, decisionModel, callRpc }) {
        const [enabled, setEnabled] = React.useState(autoLedger?.enabled !== false);
        const [switchBusy, setSwitchBusy] = React.useState(false);
        const [switchError, setSwitchError] = React.useState(false);
        const [scannedEnv, setScannedEnv] = React.useState(null);
        const [rescanning, setRescanning] = React.useState(false);
        const [testing, setTesting] = React.useState(false);
        const [testMsg, setTestMsg] = React.useState({ tone: '', text: '' });

        React.useEffect(() => {
          if (!switchBusy) setEnabled(autoLedger?.enabled !== false);
        }, [autoLedger?.enabled]);
        React.useEffect(() => {
          setScannedEnv(null);
        }, [decisionModel?.modelEnv]);

        const toggle = async (next) => {
          if (switchBusy) return;
          setSwitchBusy(true);
          setSwitchError(false);
          setEnabled(next);
          try {
            const res = await callRpc('setAutoLedger', { enabled: next });
            setEnabled(res?.enabled !== false);
          } catch {
            setEnabled(!next);
            setSwitchError(true);
          } finally {
            setSwitchBusy(false);
          }
        };

        const rescan = async () => {
          if (rescanning) return;
          setRescanning(true);
          try {
            const res = await callRpc('detectDecisionModels', {});
            if (res?.modelEnv) setScannedEnv(res.modelEnv);
          } catch {
            // Keep the last known state.
          } finally {
            setRescanning(false);
          }
        };

        const test = async () => {
          if (testing) return;
          setTesting(true);
          setTestMsg({ tone: '', text: t('settings.decision.testing') });
          try {
            const res = await callRpc('testDecisionModel', {
              baseUrl: ddraft.learnDecisionBaseUrl || '',
              model: ddraft.learnDecisionModel || '',
              apiKey: ddraft.learnDecisionApiKey || '',
            });
            if (res?.ok) {
              setTestMsg({ tone: 'ok', text: t('settings.decision.testOk', { ms: Math.max(0, Math.round(Number(res.latencyMs) || 0)) }) });
            } else {
              const message = res?.errorCode === 'INSECURE_URL'
                ? t('settings.decision.err.insecure')
                : res?.errorCode === 'INVALID_CONFIG'
                  ? t('settings.decision.err.missing')
                  : (res?.error || t('settings.decision.err.failed'));
              setTestMsg({ tone: 'error', text: t('settings.decision.testFail', { message }) });
            }
          } catch (err) {
            setTestMsg({ tone: 'error', text: t('settings.decision.testFail', { message: err?.message || t('settings.decision.err.failed') }) });
          } finally {
            setTesting(false);
          }
        };

        const modelEnv = scannedEnv || decisionModel?.modelEnv || null;
        const using = settingsDecisionUsing(modelEnv, t);
        const field = (key, label, extra = {}) =>
          h(
            'label',
            { className: `slate-decision-field${extra.full ? ' slate-decision-full' : ''}` },
            h('span', { className: 'slate-hint' }, label),
            h('input', {
              className: 'slate-decision-input',
              type: extra.type || 'text',
              value: ddraft[key] || '',
              placeholder: extra.placeholder || '',
              autoComplete: 'off',
              spellCheck: false,
              disabled: !writable,
              'data-slate-decision-input': key,
              onChange: (e) => {
                setD({ ...ddraft, [key]: e.target.value });
                setTestMsg({ tone: '', text: '' });
              },
            })
          );

        return h(
          'section',
          { className: 'slate-card', 'data-slate-ledger': 'true' },
          h(
            'div',
            { className: 'slate-card-head' },
            h('h4', { className: 'slate-card-title' }, t('settings.card.ledger')),
            h(SlateSwitch, {
              label: t('settings.card.ledger'),
              checked: enabled,
              disabled: !writable || switchBusy,
              onChange: (on) => void toggle(on),
            })
          ),
          h('p', { className: 'slate-hint', 'data-slate-ledger-hint': 'true' }, t('settings.ledger.hint')),
          switchError ? h('p', { className: 'slate-error', role: 'alert' }, t('settings.ledger.switchFailed')) : null,
          h(
            'div',
            { className: 'slate-decision', 'data-slate-decision-model': 'true', 'data-using': using.kind },
            h('span', { className: 'slate-label' }, t('settings.decision.title')),
            h('p', { className: 'slate-hint' }, t('settings.decision.desc')),
            h(
              'div',
              { className: 'slate-decision-row' },
              h('span', { className: 'slate-decision-using', 'data-slate-decision-using': using.kind }, using.text),
              h(
                'button',
                { type: 'button', className: 'slate-text-button', 'data-slate-decision-rescan': 'true', disabled: rescanning, onClick: () => void rescan() },
                rescanning ? t('settings.decision.rescanning') : t('settings.decision.rescan')
              )
            ),
            h(
              'div',
              { className: 'slate-decision-grid' },
              field('learnDecisionBaseUrl', t('settings.decision.baseUrl'), { placeholder: 'https://api.example.com/v1' }),
              field('learnDecisionModel', t('settings.decision.model'), { placeholder: 'decision-1' }),
              field('learnDecisionApiKey', t('settings.decision.apiKey'), { type: 'password', full: true, placeholder: 'DECISION_API_KEY' })
            ),
            h(
              'div',
              { className: 'slate-decision-row' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-secondary slate-decision-btn',
                  'data-slate-decision-test': 'true',
                  disabled: testing || !(ddraft.learnDecisionBaseUrl || '').trim() || !(ddraft.learnDecisionModel || '').trim(),
                  onClick: () => void test(),
                },
                testing ? t('settings.decision.testing') : t('settings.decision.test')
              ),
              testMsg.text
                ? h('span', { className: testMsg.tone === 'error' ? 'slate-error' : testMsg.tone === 'ok' ? 'slate-ok' : 'slate-hint', role: testMsg.tone === 'error' ? 'alert' : 'status', 'data-slate-decision-test-msg': 'true' }, testMsg.text)
                : null
            )
          )
        );
      }

      /** A bare switch (card title row). */
      function SlateSwitch({ label, checked, onChange, disabled }) {
        return h(
          'button',
          { type: 'button', className: 'slate-toggle', role: 'switch', 'aria-checked': checked, 'aria-label': label, 'data-on': checked ? 'true' : 'false', disabled, onClick: () => onChange(!checked) },
          h('span')
        );
      }

      /** Family rows on the "Works with" card, in this order (§4.9.2). */
      const SETTINGS_FAMILY = Object.freeze([
        { key: 'strata', name: 'DSH-Strata' },
        { key: 'mem0', name: 'DSH-Mem0' },
        // `mem0Milestone` (save to memory) adds no row in this phase; when it ships, it extends
        // the DSH-Mem0 description, not a switch (user 2026-12-01).
      ]);
      const SETTINGS_FAMILY_STATES = Object.freeze(['linked', 'installed', 'absent']);

      /**
       * Sentences that depend on `detail` (family spec §2.2, Slate's page). Strata linked v3 or later
       * reads like v2. Any other detail uses the state's base sentence: linked v1, installed old, absent. Strata never reports `off`.
       * "linked v1 + save to memory" waits for Phase 2.
       */
      const SETTINGS_FAMILY_DETAIL_KEYS = Object.freeze({
        strata: Object.freeze({ 'linked.v2': 'linkedV2', 'installed.new': 'installedNew', 'installed.error': 'installedError' }),
        mem0: Object.freeze({ 'installed.off': 'installedOff', 'installed.new': 'installedNew', 'installed.error': 'installedError' }),
      });

      /**
       * Row `{ state, detail }` from the snapshot's `capabilities.family[key]`: the `{ state, detail }`
       * object, or the older bare state string. Anything else reads as not installed.
       */
      function settingsFamilyState(caps, key) {
        const reported = caps?.family?.[key];
        const state = typeof reported === 'string' ? reported : reported?.state;
        if (!SETTINGS_FAMILY_STATES.includes(state)) return { state: 'absent', detail: null };
        const detail = typeof reported?.detail === 'string' ? reported.detail : null;
        return { state, detail: state === 'absent' ? null : detail };
      }

      function settingsFamilyTextKey(key, state, detail) {
        // Strata v2 and every later version that links offer lines() (user 2026-12-12, SPEC §3.1 rule 5).
        if (key === 'strata' && state === 'linked' && /^v\d+$/.test(detail || '') && Number(detail.slice(1)) >= 2) detail = 'v2';
        const variant = detail ? SETTINGS_FAMILY_DETAIL_KEYS[key]?.[`${state}.${detail}`] : null;
        return `settings.family.${key}.${variant || state}`;
      }

      function SlateFamilyRows({ t, caps }) {
        return h(
          'ul',
          { className: 'slate-family' },
          SETTINGS_FAMILY.map(({ key, name }) => {
            const { state: st, detail } = settingsFamilyState(caps, key);
            return h(
              'li',
              { key, className: 'slate-family-row', 'data-slate-family': key, 'data-state': st, 'data-detail': detail || undefined },
              h('span', { className: 'slate-family-name' }, name),
              h(
                'span',
                { className: 'slate-family-status' },
                h('span', { className: 'slate-family-state', 'data-state': st }, t(`settings.family.state.${st}`)),
                ` · ${t(settingsFamilyTextKey(key, st, detail))}`
              )
            );
          })
        );
      }

      /**
       * Floating save bar (§4.9.1), same as DSH-Mem0's SaveBar: only while something is unsaved, and
       * right after a save (saved / error). Last in the page's flow, so at the end of the page it
       * sits under the Reset row instead of over it.
       */
      function SlateSaveBar({ t, writable, dirty, state, onSave, onDiscard, disabled }) {
        if (!writable) return null;
        const { phase, message } = state;
        if (!dirty && phase !== 'saved' && phase !== 'error') return null;
        const tone = phase === 'error' ? 'error' : dirty ? 'warn' : 'ok';
        const busy = disabled || phase === 'saving';
        return h(
          'div',
          { className: 'slate-savebar', role: 'status', 'data-slate-savebar': tone },
          h('span', { className: 'slate-savebar-dot', 'data-tone': tone, 'aria-hidden': 'true' }),
          h('span', { className: tone === 'error' ? 'slate-savebar-text slate-error' : 'slate-savebar-text' }, tone === 'warn' ? t('settings.unsaved') : message),
          dirty ? h('button', { type: 'button', className: 'slate-secondary slate-sm', 'data-slate-discard': 'true', disabled: busy, onClick: onDiscard }, t('settings.discard')) : null,
          dirty
            ? h('button', { type: 'button', className: 'slate-primary slate-sm', 'data-slate-save': 'true', disabled: busy, onClick: onSave }, phase === 'saving' ? t('settings.saving') : t('settings.save'))
            : null
        );
      }

      function SlateSettingsPage({ ctx, feed, callRpc, api, openSession, getLocale, subscribeLocale }) {
        const locale = useDockLocale(getLocale, subscribeLocale);
        const t = React.useMemo(() => SLATE_I18N.createTranslator(locale), [locale]);
        const form = React.useMemo(() => {
          try {
            return ctx.configForms?.get?.(SETTINGS_ENTRY_ID) || null;
          } catch {
            return null;
          }
        }, [ctx]);
        const [snapshot, setSnapshot] = React.useState(() => form?.getSnapshot?.() || { status: 'loading' });
        const [draft, setDraft] = React.useState(null);
        const [initial, setInitial] = React.useState(null);
        const [state, setState] = React.useState({ phase: 'idle', message: '' });
        const [resetState, setResetState] = React.useState({ phase: 'idle', message: '' });
        const [confirmReset, setConfirmReset] = React.useState(false);
        const [capabilities, setCapabilities] = React.useState(() => feed.getState().snapshot?.capabilities || null);
        // 0.3.2: 决策模型 keys of the 边聊边记 card.
        const [ddraft, setDdraft] = React.useState(null);
        const [dinitial, setDinitial] = React.useState(null);
        const [autoLedger, setAutoLedger] = React.useState(() => feed.getState().snapshot?.autoLedger || null);
        const [decisionModel, setDecisionModel] = React.useState(() => feed.getState().snapshot?.decisionModel || null);
        const [savedMinRev, setSavedMinRev] = React.useState(0);

        React.useEffect(() => (form?.subscribe ? form.subscribe(() => setSnapshot(form.getSnapshot())) : undefined), [form]);
        React.useEffect(() => {
          const sync = () => {
            const snap = feed.getState().snapshot;
            setCapabilities(snap?.capabilities || null);
            setAutoLedger(snap?.autoLedger || null);
            setDecisionModel(snap?.decisionModel || null);
          };
          const unsubscribe = feed.subscribe(sync);
          sync();
          return unsubscribe;
        }, [feed]);
        React.useEffect(() => {
          if (snapshot?.status !== 'ready') return;
          if (savedMinRev > 0 && typeof snapshot.revision === 'number' && snapshot.revision < savedMinRev) return;
          if (savedMinRev > 0) setSavedMinRev(0);
          const next = resolveSettings(snapshot.value);
          // Follow outside changes while nothing is being edited.
          setInitial((current) => {
            if (!current || !draft || JSON.stringify(draft) === JSON.stringify(current)) setDraft(next);
            return next;
          });
          const nextD = settingsResolveDecisionDraft(snapshot.value);
          setDinitial((current) => {
            if (!current || !ddraft || JSON.stringify(ddraft) === JSON.stringify(current)) setDdraft(nextD);
            return nextD;
          });
        }, [snapshot, savedMinRev]);

        // As in DSH-Mem0: the saved message goes away by itself.
        React.useEffect(() => {
          if (state.phase !== 'saved') return undefined;
          const timer = setTimeout(() => setState((current) => (current.phase === 'saved' ? { phase: 'idle', message: '' } : current)), 2600);
          return () => clearTimeout(timer);
        }, [state]);

        const header = h('div', null, h('h3', { className: 'slate-title' }, t('settings.title')), h('p', { className: 'slate-sub' }, t('settings.subtitle')));
        if (!form || !draft || !initial || !ddraft || !dinitial) {
          return h('div', { className: 'slate-page', 'data-slate-settings': 'true', lang: locale }, header, h('p', { className: 'slate-sub' }, t('settings.loading')));
        }

        const writable = snapshot.writable !== false;
        const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || settingsDecisionSaveOps(ddraft, dinitial).length > 0;
        const clearStatus = () => {
          setState({ phase: 'idle', message: '' });
          setResetState({ phase: 'idle', message: '' });
        };
        const set = (key) => (value) => {
          setDraft({ ...draft, [key]: value });
          clearStatus();
        };
        const setD = (next) => {
          setDdraft(next);
          clearStatus();
        };
        const discard = () => {
          setDraft(initial);
          setDdraft(dinitial);
          clearStatus();
        };

        const save = async () => {
          const changes = [...settingsSaveOps(draft, initial), ...settingsDecisionSaveOps(ddraft, dinitial)];
          if (!changes.length) return;
          // Stored keys of removed settings cards go with the first save.
          const ops = settingsDedupeOps([...changes, ...settingsLegacyDropOps(snapshot.value)]);
          setResetState({ phase: 'idle', message: '' });
          setState({ phase: 'saving', message: '' });
          const revAtSave = snapshot?.revision;
          try {
            const accepted = await form.mutate(ops, revAtSave);
            if (accepted) {
              if (typeof revAtSave === 'number') setSavedMinRev(revAtSave + 1);
              setInitial({ ...draft });
              setDinitial({ ...ddraft });
            }
            setState(accepted ? { phase: 'saved', message: SETTINGS_NEEDS_RESTART ? `${t('settings.saved')} · ${t('settings.restartHint')}` : t('settings.saved') } : { phase: 'error', message: t('settings.saveFailed') });
          } catch {
            setState({ phase: 'error', message: t('settings.saveFailed') });
          }
        };

        const reset = async () => {
          if (!confirmReset) {
            setConfirmReset(true);
            return;
          }
          setConfirmReset(false);
          setState({ phase: 'idle', message: '' });
          setResetState({ phase: 'saving', message: '' });
          const revAtReset = snapshot?.revision;
          try {
            const accepted = await form.mutate(settingsDedupeOps(settingsResetOps()), revAtReset);
            if (accepted) {
              if (typeof revAtReset === 'number') setSavedMinRev(revAtReset + 1);
              setDraft({ ...DEFAULT_SETTINGS });
              setInitial({ ...DEFAULT_SETTINGS });
              setDdraft(settingsResolveDecisionDraft({}));
              setDinitial(settingsResolveDecisionDraft({}));
            }
            setResetState(accepted ? { phase: 'saved', message: t('settings.resetDone') } : { phase: 'error', message: t('settings.saveFailed') });
          } catch {
            setResetState({ phase: 'error', message: t('settings.saveFailed') });
          }
        };

        const caps = capabilities || {};
        const known = Boolean(capabilities);

        return h(
          'div',
          { className: 'slate-page', 'data-slate-settings': 'true', lang: locale },
          header,
          // Card order (0.3.2): 边聊边记 → status bar → works with.
          h(SlateLedgerCard, { t, ddraft, setD, writable, autoLedger, decisionModel, callRpc }),
          h(
            'section',
            { className: 'slate-card', 'data-slate-dock': 'true' },
            h('h4', { className: 'slate-card-title' }, t('settings.card.dock')),
            h(SlateToggle, { label: t('settings.dockEnabled'), checked: draft.dockEnabled, disabled: !writable, onChange: set('dockEnabled') }),
            h(SlateToggle, { label: t('settings.dockDetails'), hint: t('settings.dockDetailsHint'), checked: draft.dockDetails, disabled: !writable, onChange: set('dockDetails') })
          ),
          // Status only, no switches (user 2026-12-01).
          known ? h('section', { className: 'slate-card', 'data-slate-interop': 'true' }, h('h4', { className: 'slate-card-title' }, t('settings.card.interop')), h(SlateFamilyRows, { t, caps })) : null,
          h(
            'div',
            { className: 'slate-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'slate-secondary',
                'data-slate-reset': 'true',
                disabled: !writable || state.phase === 'saving' || resetState.phase === 'saving',
                onClick: () => void reset(),
                onBlur: () => setConfirmReset(false),
              },
              confirmReset ? t('settings.resetConfirm') : t('settings.reset')
            ),
            resetState.phase === 'saved' ? h('span', { className: 'slate-ok', role: 'status' }, SETTINGS_NEEDS_RESTART ? `${resetState.message} · ${t('settings.restartHint')}` : resetState.message) : null,
            resetState.phase === 'error' ? h('span', { className: 'slate-error', role: 'alert' }, resetState.message) : null
          ),
          !writable ? h('p', { className: 'slate-error' }, t('settings.readOnly')) : null,
          h(SlateSaveBar, { t, writable, dirty, state, onSave: () => void save(), onDiscard: discard, disabled: resetState.phase === 'saving' })
        );
      }

      /** `plugins.bundle.config` for `@lightcheng/dsh-slate`, only where the Host offers config forms. */
      function mountSlateSettings(ctx, { feed, callRpc, api, openSession, getLocale, subscribeLocale }) {
        if (typeof ctx.inject !== 'function') return;
        try {
          const localeService = ctx.get?.('locale');
          if (typeof localeService?.register === 'function') {
            ctx.effect(() => localeService.register(SETTINGS_LOCALE_NS, dictionariesWithPrefix('settings.')), 'dsh-slate: settings dictionaries');
          }
        } catch {
          // Optional.
        }
        ctx.inject(['configForms'], (child) => {
          child.slots.inject('plugins.bundle.config', () =>
            child.slots.register({ name: 'plugins.bundle.config', key: DOCK_PKG, locale: SETTINGS_LOCALE_NS }, () =>
              h(SlateSettingsPage, { ctx: child, feed, callRpc, api, openSession, getLocale, subscribeLocale })
            )
          );
        });
      }
      return { SlateGlyph, mountSlateDock, mountSlateSettings };
    })();
    return module.exports;
  }
});
