window.__ModuleLoader__.load({
  id: "@lightcheng/dsh-slate",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    const STYLE_CSS = "/* DSH-Slate 0.2.0 — right sidebar \"Projects\" tab (SPEC §4.1–§4.7). M3-owned.\n   Host variable names as DSH 0.2.2-rc.5 defines them (same as DSH-Strata / DSH-Mem0):\n   --dsw-alias-state-error-primary, --dsw-alias-state-warn-primary, --dsw-alias-label-dimmed.\n   verify.mjs rejects any --dsw-* name the host does not define.\n   Graphite only: DSH host tokens with grey fallbacks. No green, no blue (gate X5),\n   no forced mid-word breaks (X6), no progress bars (X7) except the checklist's\n   2px `.slate-ck-bar` in the project card (SPEC §2.12.3, §4.1). Red / yellow only through\n   --dsw-alias-state-error-primary / --dsw-alias-state-warn-primary. */\n\n.slate-root {\n  box-sizing: border-box;\n  display: flex;\n  flex-direction: column;\n  height: 100%;\n  min-height: 0;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, \"PingFang SC\", sans-serif);\n  font-size: 14px;\n  line-height: 1.45;\n  overflow-wrap: anywhere;\n  word-break: normal;\n}\n\n.slate-root *,\n.slate-root *::before,\n.slate-root *::after {\n  box-sizing: border-box;\n}\n\n.slate-root button {\n  font-family: inherit;\n}\n\n.slate-root :focus-visible {\n  outline: 2px solid var(--dsw-alias-border-l3, #9a9a9a);\n  outline-offset: -2px;\n}\n\n/* ---------------------------------------------------------------- header (32px) */\n\n.sl-head {\n  height: 32px;\n  flex: none;\n  padding: 0 10px 0 12px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-seg {\n  display: inline-flex;\n  align-items: center;\n  flex: none;\n  padding: 2px;\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-seg-btn {\n  border: 0;\n  background: transparent;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-size: 12px;\n  line-height: 18px;\n  padding: 0 9px;\n  border-radius: 5px;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-seg-btn:hover {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-seg-btn[data-active=\"true\"] {\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 500;\n  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);\n}\n\n.sl-head-right {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  min-width: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-updated {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-updated[data-error=\"true\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-refresh-btn {\n  width: 22px;\n  height: 22px;\n  flex: none;\n  border: 0;\n  padding: 0;\n  background: transparent;\n  border-radius: 5px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  display: grid;\n  place-items: center;\n}\n\n.sl-refresh-btn:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n@keyframes sl-spin {\n  to {\n    transform: rotate(360deg);\n  }\n}\n\n.sl-refresh-btn[aria-busy=\"true\"] svg {\n  animation: sl-spin 0.7s linear infinite;\n}\n\n/* ---------------------------------------------------------------- body */\n\n.sl-body {\n  flex: 1;\n  min-height: 0;\n  overflow-x: hidden;\n  overflow-y: auto;\n  display: flex;\n  flex-direction: column;\n}\n\n.sl-view {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n}\n\n.sl-empty {\n  padding: 18px 12px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ---------------------------------------------------------------- inputs and buttons */\n\n.sl-input,\n.sl-textarea {\n  width: 100%;\n  min-width: 0;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 5px 8px;\n  font: inherit;\n  font-size: 13px;\n  outline: none;\n}\n\n.sl-textarea {\n  resize: vertical;\n  min-height: 72px;\n  line-height: 1.5;\n}\n\n.sl-input:focus,\n.sl-textarea:focus {\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-input::placeholder,\n.sl-textarea::placeholder {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-inline-error {\n  margin-top: 4px;\n  font-size: 12px;\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n/* ---------------------------------------------------------------- buttons */\n\n.sl-btn-sm {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  border-radius: 6px;\n  padding: 2px 9px;\n  font-size: 12px;\n  line-height: 18px;\n  cursor: pointer;\n  white-space: nowrap;\n  flex: none;\n}\n\n.sl-btn-sm:hover:not(:disabled) {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-btn-sm.is-primary {\n  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, #1f1f1f));\n  border-color: transparent;\n  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #ffffff));\n}\n\n.sl-btn-sm.is-primary:hover:not(:disabled) {\n  background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, #1f1f1f)));\n  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #ffffff));\n}\n\n.sl-btn-sm:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sl-text-btn {\n  border: 0;\n  background: transparent;\n  padding: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  text-decoration: underline;\n  text-underline-offset: 2px;\n  cursor: pointer;\n  flex: none;\n  white-space: nowrap;\n}\n\n.sl-text-btn:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* ---------------------------------------------------------------- sections */\n\n.sl-sec {\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-sec:last-child {\n  border-bottom: 0;\n}\n\n.sl-sec-head {\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 8px 12px 4px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  text-align: left;\n}\n\n.sl-sec-head.is-toggle {\n  cursor: pointer;\n}\n\n.sl-sec-head.is-toggle:hover {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-chev {\n  font-size: 10px;\n}\n\n.sl-more-rows {\n  display: block;\n  width: 100%;\n  border: 0;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: transparent;\n  padding: 7px 12px;\n  text-align: left;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n}\n\n.sl-more-rows:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n/* ---------------------------------------------------------------- session row (2 lines, 54px) */\n\n.sl-row-wrap {\n  position: relative;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  border-left: 2px solid transparent;\n  min-width: 0;\n}\n\n.sl-sec-head + .sl-row-wrap {\n  border-top: 0;\n}\n\n.sl-row-wrap[data-attention=\"error\"] {\n  border-left-color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-row-wrap[data-attention=\"warning\"] {\n  border-left-color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n.sl-row {\n  height: 54px;\n  padding: 7px 12px 7px 10px;\n  display: flex;\n  flex-direction: column;\n  justify-content: center;\n  gap: 2px;\n  cursor: pointer;\n  min-width: 0;\n  overflow: hidden;\n}\n\n.sl-row:hover,\n.sl-row[aria-expanded=\"true\"] {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-line1 {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  height: 20px;\n  min-width: 0;\n}\n\n.sl-glyph {\n  width: 14px;\n  flex: none;\n  text-align: center;\n  font-size: 12px;\n  line-height: 1;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-glyph[data-s=\"error\"],\n.sl-glyph[data-s=\"failing\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-glyph[data-s=\"approval\"],\n.sl-glyph[data-s=\"question\"],\n.sl-glyph[data-s=\"interrupted\"] {\n  color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n.sl-glyph[data-s=\"done\"] {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-glyph[data-s=\"idle\"] {\n  color: var(--dsw-alias-label-dimmed, #b5b5b5);\n}\n\n.sl-proj-prefix {\n  flex: 0 1 auto;\n  max-width: 34%;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-title {\n  flex: 1 1 0;\n  min-width: 48px;\n  font-size: 14px;\n  line-height: 20px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-branch {\n  flex: 0 1 auto;\n  max-width: 28%;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ratio {\n  flex: none;\n  font-size: 12px;\n  font-weight: 500;\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-ratio[data-tone=\"warning\"] {\n  color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n.sl-ratio[data-tone=\"error\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-time {\n  flex: none;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-line2 {\n  height: 18px;\n  line-height: 18px;\n  padding-left: 20px;\n  padding-right: 22px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-line2[data-empty=\"true\"] {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ⋯ overflow button: visible on hover / keyboard focus */\n.sl-more-btn {\n  position: absolute;\n  right: 8px;\n  top: 28px;\n  width: 24px;\n  height: 20px;\n  border: 0;\n  padding: 0;\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  line-height: 1;\n  opacity: 0;\n  transition: opacity 0.12s;\n}\n\n.sl-row-wrap:hover .sl-more-btn,\n.sl-row-wrap:focus-within .sl-more-btn,\n.sl-more-btn[aria-expanded=\"true\"] {\n  opacity: 1;\n}\n\n.sl-more-btn:hover {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-menu {\n  position: absolute;\n  right: 8px;\n  top: 50px;\n  z-index: 40;\n  min-width: 128px;\n  max-width: calc(100% - 16px);\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);\n  padding: 4px;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n\n.sl-menu-item {\n  border: 0;\n  background: transparent;\n  padding: 5px 8px;\n  border-radius: 5px;\n  text-align: left;\n  font-size: 12px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-menu-item:hover:not(:disabled) {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-menu-item:disabled {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: default;\n}\n\n.sl-row-notice {\n  padding: 0 12px 7px 30px;\n  font-size: 12px;\n  color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n/* ---------------------------------------------------------------- expanded detail (≤320px) */\n\n.sl-detail {\n  max-height: 320px;\n  overflow-y: auto;\n  overflow-x: hidden;\n  padding: 8px 12px 10px 30px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  font-size: 12px;\n  min-width: 0;\n}\n\n.sl-detail-block {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.sl-detail-label {\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-detail-note {\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ev {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n}\n\n.sl-ev-row {\n  display: flex;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-ev-text {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ev-text[data-s=\"failed\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-ev-text[data-s=\"passed\"] .sl-ev-mark {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-output {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n}\n\n.sl-output-box {\n  margin: 4px 0 0;\n  max-height: 240px;\n  overflow: auto;\n  padding: 8px 10px;\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  font-family: \"SF Mono\", ui-monospace, Menlo, Consolas, monospace;\n  font-size: 11.5px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n}\n\n.sl-output-bar {\n  display: flex;\n  justify-content: flex-end;\n  align-items: baseline;\n  gap: 10px;\n  margin-top: 4px;\n  min-width: 0;\n}\n\n.sl-output-bar.is-left {\n  justify-content: flex-start;\n}\n\n.sl-output-trunc {\n  margin-right: auto;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-path-list,\n.sl-plain-list {\n  margin: 0;\n  padding: 0;\n  list-style: none;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  min-width: 0;\n}\n\n.sl-path-list li,\n.sl-plain-list li {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-path-list li {\n  font-family: \"SF Mono\", ui-monospace, Menlo, Consolas, monospace;\n  font-size: 11.5px;\n}\n\n.sl-todo {\n  display: flex;\n  gap: 8px;\n}\n\n.sl-todo-status {\n  flex: none;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-todo[data-status=\"in_progress\"] .sl-todo-status {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-todo-text {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-todo[data-status=\"completed\"] .sl-todo-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-detail-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n  padding-top: 2px;\n}\n\n.sl-dispatch-box {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n}\n\n/* ---------------------------------------------------------------- project background (Phase 2) */\n\n.sl-bg-body {\n  padding: 2px 12px 10px;\n  font-size: 12px;\n  line-height: 1.6;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: pre-line;\n}\n\n.sl-bg-src {\n  margin-top: 6px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ---------------------------------------------------------------- tab title */\n\n.sl-tab-title {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  line-height: 1;\n}\n\n.sl-tab-icon {\n  width: 16px;\n  height: 16px;\n  flex: none;\n  display: block;\n  object-fit: contain;\n}\n\n.sl-tab-icon-dark {\n  display: none;\n}\n\nbody[data-ds-dark-theme] .sl-tab-icon-light {\n  display: none;\n}\n\nbody[data-ds-dark-theme] .sl-tab-icon-dark {\n  display: block;\n}\n\n/* ---------------------------------------------------------------- M9: monitoring desk P4 (§4.2.1, §4.3) */\n\n/* Session row with the reminder line: 2 lines + 1 = 74px ±1 (X15). */\n.sl-row[data-remind=\"true\"] {\n  height: 74px;\n}\n\n.sl-remind {\n  height: 18px;\n  line-height: 18px;\n  padding-left: 20px;\n  padding-right: 22px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-remind {\n  display: flex;\n  min-width: 0;\n}\n\n.sl-remind-pre,\n.sl-remind-kind,\n.sl-remind-arrow {\n  flex: none;\n  white-space: pre;\n}\n\n.sl-remind-resp {\n  flex: 1 1 0;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-remind-kind {\n  font-weight: 500;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-remind-resp[data-tone=\"escalated\"] {\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-up {\n  flex: none;\n  font-size: 12px;\n  font-weight: 700;\n  line-height: 1;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-row-wrap[data-attention=\"escalated\"] {\n  border-left-color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-visually-hidden {\n  position: absolute;\n  width: 1px;\n  height: 1px;\n  overflow: hidden;\n  clip: rect(0 0 0 0);\n  white-space: nowrap;\n}\n\n/* ① away summary banner (data from M11) */\n.sl-away {\n  margin: 8px 10px 2px;\n  padding: 8px 8px 8px 10px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  gap: 8px;\n  align-items: flex-start;\n  min-width: 0;\n}\n\n.sl-away-main {\n  flex: 1;\n  min-width: 0;\n}\n\n.sl-away-title {\n  font-size: 13px;\n  font-weight: 500;\n  line-height: 18px;\n}\n\n.sl-away-sum {\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-away-num {\n  font-variant-numeric: tabular-nums;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-away-err,\n.sl-away-err .sl-away-num {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-away-x {\n  flex: none;\n  width: 22px;\n  height: 22px;\n  border: 0;\n  border-radius: 5px;\n  background: transparent;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  font-size: 13px;\n  line-height: 1;\n}\n\n.sl-away-x:hover {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* ② project card */\n.sl-pcard {\n  padding: 10px 12px 8px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-pc-top {\n  display: flex;\n  align-items: baseline;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-pc-name {\n  flex: 0 1 auto;\n  min-width: 0;\n  font-size: 14px;\n  font-weight: 600;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-pc-meta {\n  flex: 1 1 0;\n  min-width: 0;\n  display: flex;\n  overflow: hidden;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-pc-branch {\n  flex: 0 1 auto;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.sl-pc-sep,\n.sl-pc-count {\n  flex: none;\n}\n\n.sl-pc-sep {\n  white-space: pre;\n}\n\n.sl-ck-prog {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin-top: 6px;\n  font-size: 12px;\n  min-width: 0;\n}\n\n.sl-ck-count {\n  flex: none;\n  font-weight: 600;\n  font-variant-numeric: tabular-nums;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* The only bar allowed in the plugin (X7 whitelist): 2px, checkbox counts only. */\n.slate-ck-bar {\n  flex: 1 1 0;\n  min-width: 40px;\n  height: 2px;\n  border-radius: 1px;\n  background: var(--dsw-alias-border-l2, #dcdcdc);\n  overflow: hidden;\n}\n\n.slate-ck-bar > i {\n  display: block;\n  height: 100%;\n  border-radius: 1px;\n  background: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ck-file {\n  flex: 0 1 auto;\n  min-width: 0;\n  max-width: 96px;\n  font-family: \"SF Mono\", ui-monospace, Menlo, monospace;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ck-prog .sl-text-btn {\n  flex: none;\n}\n\n.sl-ck-list {\n  list-style: none;\n  margin: 6px -6px 0;\n  padding: 0;\n  min-width: 0;\n}\n\n.sl-ck-list.is-all {\n  max-height: 300px;\n  overflow-y: auto;\n}\n\n.sl-ck-item {\n  position: relative;\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-height: 26px;\n  padding: 3px 6px;\n  border-radius: 6px;\n  font-size: 13px;\n  line-height: 18px;\n  min-width: 0;\n}\n\n.sl-ck-item:hover,\n.sl-ck-item:focus-within,\n.sl-ck-item.is-next {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ck-box {\n  flex: none;\n  width: 12px;\n  height: 12px;\n  border-radius: 3px;\n  border: 1px solid var(--dsw-alias-label-tertiary, #8a8a8a);\n  display: grid;\n  place-items: center;\n}\n\n.sl-ck-box svg {\n  width: 9px;\n  height: 9px;\n}\n\n.sl-ck-item[data-done=\"true\"] .sl-ck-box {\n  background: var(--dsw-alias-label-tertiary, #8a8a8a);\n  border-color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  color: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.sl-ck-item.is-next .sl-ck-box {\n  border: 1.5px solid var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ck-text {\n  flex: 1 1 0;\n  min-width: 0;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ck-item[data-done=\"true\"] .sl-ck-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ck-item.is-next .sl-ck-text {\n  font-weight: 600;\n}\n\n.sl-ck-tag {\n  flex: none;\n  font-size: 11px;\n  line-height: 16px;\n  padding: 0 5px;\n  border-radius: 4px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: nowrap;\n}\n\n.sl-ck-tag.is-solid {\n  background: var(--dsw-alias-label-primary, #1f1f1f);\n  border-color: transparent;\n  color: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.sl-ck-acts {\n  position: absolute;\n  right: 4px;\n  top: 50%;\n  transform: translateY(-50%);\n  display: flex;\n  gap: 4px;\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 0.12s;\n}\n\n.sl-ck-item:hover .sl-ck-acts,\n.sl-ck-item:focus-within .sl-ck-acts {\n  opacity: 1;\n  pointer-events: auto;\n}\n\n.sl-ck-go,\n.sl-ck-edit {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 0 8px;\n  font-size: 12px;\n  line-height: 20px;\n  white-space: nowrap;\n  cursor: pointer;\n}\n\n.sl-ck-go:hover,\n.sl-ck-edit:hover {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n}\n\n.sl-ck-gap-li {\n  list-style: none;\n}\n\n.sl-ck-gap {\n  display: block;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 2px 6px;\n  text-align: left;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n}\n\n.sl-ck-gap:hover {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ck-dispatch {\n  list-style: none;\n  margin: 2px 0 6px 20px;\n  padding: 8px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.sl-ck-dispatch-label {\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ck-dispatch-actions,\n.sl-ck-source-actions {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  align-items: center;\n}\n\n.sl-ck-source {\n  margin-top: 6px;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.sl-ck-note {\n  list-style: none;\n  margin-top: 4px;\n  padding: 0 6px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n/* checklist hint: one faint line with inline text buttons (§2.12.5) */\n.sl-ck-hint-wrap {\n  margin-top: 6px;\n  min-width: 0;\n}\n\n.sl-ck-hint {\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ck-hint .sl-code {\n  font-family: \"SF Mono\", ui-monospace, Menlo, monospace;\n  font-size: 11px;\n}\n\n.sl-ck-hint-btn {\n  border: 0;\n  padding: 0;\n  background: transparent;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  text-decoration: underline;\n  text-decoration-color: var(--dsw-alias-border-l3, #9a9a9a);\n  text-underline-offset: 2px;\n  cursor: pointer;\n}\n\n.sl-ck-hint-btn:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ck-hint-btn:disabled {\n  cursor: default;\n  text-decoration: none;\n  color: var(--dsw-alias-label-dimmed, #b5b5b5);\n}\n\n.sl-ck-hint-dot {\n  margin: 0 5px;\n  color: var(--dsw-alias-label-dimmed, #b5b5b5);\n}\n\n/* project background line (Phase 2) */\n.sl-pc-bg {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  width: 100%;\n  margin-top: 8px;\n  padding: 5px 0 0;\n  border: 0;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: transparent;\n  font-size: 12px;\n  text-align: left;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-pc-bg-k,\n.sl-pc-bg-src {\n  flex: none;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-pc-bg-src {\n  font-size: 11px;\n}\n\n.sl-pc-bg-v {\n  flex: 1 1 0;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-pc-bg-wrap .sl-bg-body {\n  padding: 4px 0 2px;\n}\n\n/* ③ needs you: chips */\n.sl-need {\n  padding-bottom: 8px;\n}\n\n.sl-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 5px;\n  padding: 0 12px;\n  min-width: 0;\n}\n\n.sl-chip {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  max-width: 100%;\n  min-width: 0;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 1px 8px 1px 6px;\n  font-size: 12px;\n  line-height: 20px;\n  white-space: nowrap;\n  cursor: pointer;\n}\n\n.sl-chip:hover,\n.sl-chip[aria-expanded=\"true\"] {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-chip .sl-glyph {\n  width: 12px;\n}\n\n.sl-chip-t {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.sl-chip-open {\n  margin-top: 8px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-chip-open .sl-row-wrap {\n  border-top: 0;\n}\n\n/* ③ inbox: in-place actions under the open \"Needs you\" row (§4.2.4, M11). Grey only. */\n.sl-inbox {\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  padding: 6px 12px 8px 30px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ib-block {\n  min-width: 0;\n}\n\n/* 0.2.1: the escalated block uses the reminder log's three layers (.sl-rl-st, .sl-rl-hint). */\n.sl-ib-block[data-inbox=\"escalated\"] {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.sl-ib-l1 {\n  font-size: 13px;\n  line-height: 20px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-l1 .sl-ib-kind {\n  font-weight: 600;\n  margin-right: 6px;\n}\n\n.sl-ib-label {\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n  font-weight: 500;\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-text {\n  line-height: 18px;\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-kind {\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n  font-weight: 500;\n}\n\n.sl-ib-count {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ib-reason {\n  margin: 2px 0 0;\n  font-family: \"SF Mono\", ui-monospace, Menlo, Consolas, monospace;\n  font-size: 12px;\n  line-height: 18px;\n  max-height: 54px;\n  overflow: hidden;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ib-reason.is-open {\n  max-height: 240px;\n  overflow: auto;\n}\n\n.sl-ib-q {\n  margin: 0 0 6px;\n  padding: 0;\n  border: 0;\n  min-width: 0;\n}\n\n.sl-ib-qt {\n  padding: 0;\n  margin-bottom: 4px;\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-qh {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ib-opts {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.sl-ib-opt {\n  font: inherit;\n  font-size: 12px;\n  line-height: 20px;\n  padding: 0 8px;\n  max-width: 100%;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ib-opt:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n}\n\n.sl-ib-opt[aria-checked=\"true\"] {\n  border-color: var(--dsw-alias-label-primary, #1a1a1a);\n  background: var(--dsw-alias-bg-layer-2, #f4f4f4);\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n}\n\n.sl-ib-check {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  max-width: 100%;\n  cursor: pointer;\n}\n\n.sl-ib-check input {\n  accent-color: var(--dsw-alias-label-primary, #1a1a1a);\n  margin: 0;\n}\n\n.sl-ib-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.sl-ib-note {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ⑤ reminder log */\n.sl-sec-right {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-sec-sub {\n  font-weight: 400;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n/* 0.2.1 (user 2026-12-04, third mock-up): three layers.\n   1 = kind + subject (13px; kind 600 label-primary, subject label-secondary);\n   2 = status tag + one sentence (12px; tag 500, 「要你看」 600);\n   3 = how it goes away, session · times (11px, label-tertiary).\n   Order: for you → waiting for the model → 「已处理 N」 → done (compact, grey, no opacity). */\n.sl-rl {\n  position: relative;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-sec-head + .sl-rl,\n.sl-rl-div + .sl-rl,\n.sl-rl-group + .sl-rl {\n  border-top: 0;\n}\n\n/* handed to you: the escalation rail of the session row ([data-attention=\"escalated\"]), inset so nothing shifts */\n.sl-rl[data-status=\"handed\"] {\n  box-shadow: inset 2px 0 0 var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rl-main {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 10px 12px 0;\n  text-align: left;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-rl-main:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-rl-l1 {\n  display: flex;\n  align-items: baseline;\n  gap: 8px;\n  min-width: 0;\n  font-size: 13px;\n  line-height: 20px;\n}\n\n.sl-rl-kind {\n  flex: none;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  white-space: nowrap;\n}\n\n.sl-rl-subj {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl-st {\n  display: block;\n  font-size: 12px;\n  line-height: 20px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl-st > .sl-tag {\n  margin-right: 6px;\n}\n\n.sl-rl-lead {\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-tag {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  height: 20px;\n  padding: 0 7px;\n  border: 1px solid transparent;\n  border-radius: 5px;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 18px;\n  white-space: nowrap;\n  vertical-align: top;\n}\n\n.sl-tag-ic {\n  font-size: 11px;\n  line-height: 1;\n}\n\n.sl-tag svg {\n  flex: none;\n}\n\n/* strongest: filled, the same fill / foreground as .sl-btn-sm.is-primary */\n.sl-tag[data-tone=\"handed\"] {\n  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, #1f1f1f));\n  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #ffffff));\n  font-weight: 600;\n}\n\n/* middle: outlined */\n.sl-tag[data-tone=\"waiting\"] {\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* weakest: no box, icon + grey text */\n.sl-tag[data-tone=\"handled\"] {\n  padding: 0;\n  font-weight: 400;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-variant-numeric: tabular-nums;\n}\n\n/* commands: a monospace chip; the host's markdown code family, else a system stack.\n   Scoped: the checklist hint keeps its own plain .sl-code. */\n.sl-rl .sl-code,\n.sl-ib-block .sl-code {\n  display: inline-block;\n  max-width: 100%;\n  vertical-align: top;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, \"SF Mono\", Menlo, Consolas, monospace);\n  font-size: 11px;\n  line-height: 16px;\n  padding: 1px 5px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  border-radius: 4px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rl-cmd {\n  display: block;\n  min-width: 0;\n  line-height: 0;\n}\n\n/* file names: base name shown, full path in the title; the dotted underline says \"hover me\" */\n.sl-file {\n  text-decoration: underline dotted var(--dsw-alias-border-l3, #9a9a9a);\n  text-underline-offset: 3px;\n}\n\n.sl-rl-hint {\n  display: block;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  min-height: 24px;\n  padding: 4px 12px 10px;\n  min-width: 0;\n}\n\n.sl-rl-meta {\n  display: flex;\n  min-width: 0;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-rl-who {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.sl-rl-times {\n  flex: none;\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-rl-acts {\n  flex: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.sl-rl-more {\n  border: 0;\n  border-radius: 4px;\n  background: transparent;\n  padding: 0 4px;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-rl-more:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl-err {\n  padding: 0 12px 8px;\n}\n\n/* 「已处理 N」: after every open problem; its rows compact and grey */\n.sl-rl-group {\n  position: relative;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  padding: 10px 12px 0;\n  font-size: 11px;\n  line-height: 16px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-main {\n  padding-top: 6px;\n  gap: 0;\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-kind {\n  font-weight: 500;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-subj {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-foot {\n  padding-top: 0;\n  padding-bottom: 6px;\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-st {\n  line-height: 18px;\n}\n\n.sl-rl[data-done=\"true\"] .sl-tag {\n  height: 18px;\n}\n\n/* details: a light inset block, 12px between reminders */\n.sl-rl-each {\n  list-style: none;\n  margin: 0 12px 10px;\n  padding: 10px;\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n}\n\n.sl-rl-one {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n  font-size: 12px;\n  line-height: 18px;\n}\n\n.sl-rl-one-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-rl-one-resp {\n  flex: none;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* 0.2.3 「查看输出」 on the 「第 N 次」 line: the line's 11px, not the detail's 12px */\n.sl-rl-one-head .sl-text-btn {\n  font-size: 11px;\n  line-height: 16px;\n}\n\n.sl-rl-one-sum {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow-wrap: anywhere;\n}\n\n.sl-rl-each .sl-code {\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  vertical-align: -3px;\n}\n\n.sl-rl-one.is-end {\n  padding-top: 10px;\n  border-top: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n}\n\n.sl-rl-off {\n  padding: 4px 12px 10px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl-div {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 6px 12px 2px;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl-div::before,\n.sl-rl-div::after {\n  content: \"\";\n  flex: 1;\n  height: 1px;\n  background: var(--dsw-alias-border-l1, #ececec);\n}\n\n/* ⑥ recently done: one line */\n.sl-done-line {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 8px 12px;\n  text-align: left;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-done-line:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-done-n {\n  flex: none;\n  font-weight: 500;\n}\n\n.sl-done-titles {\n  flex: 1 1 0;\n  min-width: 0;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n/* ---------------------------------------------------------------- reduced motion */\n\n@media (prefers-reduced-motion: reduce) {\n  .sl-refresh-btn[aria-busy=\"true\"] svg {\n    animation: none;\n  }\n\n  .sl-more-btn,\n  .sl-ck-acts {\n    transition: none;\n  }\n}\n\n/* ---------------------------------------------------------------- 0.2.2: failing / error rows\n   (NOTES 「知道了」「在原会话修复」, user 2026-12-05). Red only on the state tag text. */\n\n.sl-fail {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.sl-tag[data-tone=\"fail\"] {\n  border-color: var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n  font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, \"SF Mono\", Menlo, Consolas, monospace);\n  font-weight: 400;\n}\n\n.sl-rl-when {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-variant-numeric: tabular-nums;\n}\n\n/* the whole command / error text, wrapped, at most 3 lines */\n.sl-ib-block .sl-code.is-wrap {\n  display: -webkit-box;\n  -webkit-box-orient: vertical;\n  -webkit-line-clamp: 3;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  text-overflow: clip;\n  font-size: 12px;\n  line-height: 18px;\n  padding: 2px 6px;\n}\n\n.sl-fix {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n}\n\n.sl-fix-note {\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-fix-more {\n  position: relative;\n  display: inline-flex;\n}\n\n.sl-fix-menu {\n  top: 26px;\n  right: auto;\n  left: 0;\n}\n\n/* hover preview of 在原会话修复 / 处理: the text that is sent, as is */\n.sl-fix-preview {\n  position: absolute;\n  top: 30px;\n  left: 0;\n  right: 0;\n  z-index: 40;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);\n  padding: 8px 10px 10px;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-fix-preview-head b {\n  font-weight: 600;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-fix-preview-text {\n  margin: 6px 0 0;\n  max-height: 240px;\n  overflow: auto;\n  padding: 8px;\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  font: inherit;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n}\n\n/* the row under an open chip opens its session: 「打开 ↗」 in place of the time on hover */\n.sl-open-hint {\n  display: none;\n  flex: none;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: nowrap;\n}\n\n.sl-row[data-opens=\"session\"]:hover .sl-open-hint,\n.sl-row[data-opens=\"session\"]:focus-visible .sl-open-hint {\n  display: inline;\n}\n\n.sl-row[data-opens=\"session\"]:hover .sl-time,\n.sl-row[data-opens=\"session\"]:focus-visible .sl-time {\n  display: none;\n}\n\n.sl-row[data-opens=\"session\"]:hover .sl-title {\n  text-decoration: underline;\n  text-underline-offset: 3px;\n}\n\n/* 「已处理 N」: acknowledged failing / error, grey, until the session's next turn */\n.sl-acked {\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  padding: 6px 0 4px;\n}\n\n.sl-acked .sl-rl-group {\n  padding: 0 12px 2px;\n}\n\n.sl-acked-row {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 4px 12px;\n  text-align: left;\n  font: inherit;\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-acked-row:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-acked[data-variant=\"row\"] .sl-acked-row {\n  min-height: 46px;\n  justify-content: center;\n}\n\n.sl-acked-l1 {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n  font-size: 13px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-acked-l1 .sl-glyph {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-acked-t {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-acked-tag {\n  flex: none;\n  font-size: 12px;\n  white-space: nowrap;\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-acked-l2 {\n  padding-left: 20px;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-detail-line {\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n/* ---------------------------------------------------------------- 0.2.x: project mode, rules, feedback & rule learning (FR-33, FR-36, FR-38) */\n\n.sl-mode-btn {\n  flex: none;\n  margin-left: auto;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  padding: 0 6px;\n  font-size: 11px;\n  line-height: 18px;\n  white-space: nowrap;\n  cursor: pointer;\n}\n\n.sl-mode-btn:hover,\n.sl-mode-btn[aria-expanded=\"true\"] {\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-mode-picker {\n  margin-top: 6px;\n  padding: 6px 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  min-width: 0;\n}\n\n.sl-mode-opts {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n}\n\n.sl-mode-opt {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  padding: 1px 8px;\n  font-size: 12px;\n  line-height: 18px;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-mode-opt:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-mode-opt[aria-pressed=\"true\"] {\n  border-color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 500;\n}\n\n.sl-mode-opt:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sl-mode-hint {\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rules-wrap {\n  margin-top: 8px;\n  padding-top: 5px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-rules-bar {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  width: 100%;\n  border: 0;\n  padding: 0;\n  background: transparent;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  text-align: left;\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-rules-bar:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rules-label {\n  flex: none;\n}\n\n.sl-rules-badge {\n  flex: none;\n  font-size: 11px;\n  line-height: 16px;\n  padding: 0 5px;\n  border-radius: 4px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  white-space: nowrap;\n}\n\n.sl-rules-bar .sl-chev {\n  margin-left: auto;\n}\n\n.sl-rules-warn {\n  margin-top: 4px;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rules-drawer {\n  margin-top: 6px;\n  padding: 8px;\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-rules-sec {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.sl-rules-sec-title {\n  font-size: 11px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rules-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 12px;\n  line-height: 18px;\n  min-width: 0;\n}\n\n.sl-rules-row.is-disabled .sl-rules-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  text-decoration: line-through;\n}\n\n.sl-rules-text {\n  flex: 1 1 0;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rules-acts {\n  flex: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.sl-rules-tag {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-rl-wrong {\n  border: 0;\n  border-radius: 4px;\n  background: transparent;\n  padding: 0 4px;\n  font-size: 11px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-rl-wrong:hover,\n.sl-rl-wrong[aria-expanded=\"true\"] {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-wrong-box {\n  margin: 0 12px 10px;\n  padding: 8px 10px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n  min-width: 0;\n}\n\n.sl-wrong-head {\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-wrong-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n}\n\n.sl-wrong-chip {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  padding: 1px 7px;\n  font-size: 11px;\n  line-height: 18px;\n  cursor: pointer;\n  max-width: 100%;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-wrong-chip:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-wrong-chip[aria-pressed=\"true\"] {\n  border-color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 500;\n}\n\n.sl-wrong-note {\n  font-size: 12px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.sl-quick-rules {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding-top: 4px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-quick-title {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-quick-list {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.sl-quick-btn {\n  display: block;\n  width: 100%;\n  text-align: left;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 4px 8px;\n  font-size: 12px;\n  line-height: 18px;\n  cursor: pointer;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-quick-btn:hover:not(:disabled) {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-quick-btn[data-applied=\"true\"],\n.sl-quick-btn:disabled {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: default;\n}\n\n.sl-wrong-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.sl-wrong-status {\n  font-size: 11px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n/* Settings page: Rule learning card (FR-38, graphite only) */\n\n.slate-learn-meta {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  min-width: 0;\n}\n\n.slate-learn-line {\n  display: flex;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 12px;\n  font-size: 12px;\n  min-width: 0;\n}\n\n.slate-learn-val {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.slate-learn-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 10px;\n}\n\n.slate-learn-head-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.slate-learn-list {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.slate-learn-item {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 10px;\n  font-size: 12px;\n  line-height: 18px;\n  min-width: 0;\n}\n\n.slate-learn-item-main {\n  flex: 1 1 0;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n}\n\n.slate-learn-item-meta {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-learn-item.is-disabled .slate-learn-item-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  text-decoration: line-through;\n}\n\n.slate-learn-item-text {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  line-height: 18px;\n}\n\n.slate-learn-item-reason {\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-learn-detail-btn {\n  padding: 0;\n  border: 0;\n  background: transparent;\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n}\n\n.slate-learn-detail-btn:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-tech-detail {\n  margin-top: 2px;\n  padding: 4px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  font-size: 11px;\n  line-height: 16px;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  word-break: break-word;\n}\n\n.slate-learn-item-acts {\n  flex: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n}\n\n.slate-learn-tag {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.slate-learn-bugs {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding-top: 6px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n/* Phase 2: 3-state decision model selector box (host CSS tokens only, X5/M5 compliant) */\n.slate-learn-model-box {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 12px;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  min-width: 0;\n}\n\n.slate-learn-model-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.slate-learn-pill {\n  font-size: 11px;\n  line-height: 16px;\n  padding: 2px 8px;\n  border-radius: 999px;\n  font-weight: 500;\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-learn-pill.is-success {\n  background: var(--dsw-alias-state-success-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-success-primary, #1f1f1f);\n}\n\n.slate-learn-pill.is-warn {\n  background: var(--dsw-alias-state-warn-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-warn-primary, #1f1f1f);\n}\n\n.slate-learn-env {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-learn-rec-banner {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n  padding: 8px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-state-success-secondary, #dcdcdc);\n  background: var(--dsw-alias-state-success-tertiary, #f5f5f5);\n  font-size: 12px;\n  line-height: 17px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-rec-text {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  min-width: 0;\n}\n\n.slate-learn-dot {\n  width: 7px;\n  height: 7px;\n  border-radius: 999px;\n  flex: none;\n  background: var(--dsw-alias-state-success-primary, #1f1f1f);\n}\n\n.slate-learn-cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));\n  gap: 8px;\n}\n\n.slate-learn-opt-card {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding: 10px;\n  text-align: left;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  cursor: pointer;\n  min-width: 0;\n}\n\n.slate-learn-opt-card:hover:not(:disabled) {\n  background: var(--dsw-alias-card-fill-hover, #f5f5f5);\n}\n\n.slate-learn-opt-card[data-active=\"true\"] {\n  border-color: var(--dsw-alias-border-selected, #1f1f1f);\n  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-selected, #1f1f1f);\n}\n\n.slate-learn-opt-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n}\n\n.slate-learn-opt-title {\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-opt-mono {\n  font-size: 11px;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.slate-learn-opt-desc {\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.slate-learn-badge {\n  font-size: 11px;\n  line-height: 15px;\n  padding: 1px 6px;\n  border-radius: 4px;\n  font-weight: 500;\n  white-space: nowrap;\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-learn-badge.is-success {\n  background: var(--dsw-alias-state-success-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-success-primary, #1f1f1f);\n}\n\n.slate-learn-badge.is-warn {\n  background: var(--dsw-alias-state-warn-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-warn-primary, #1f1f1f);\n}\n\n.slate-learn-fallback-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n  padding: 9px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.slate-learn-fallback-copy {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n}\n\n.slate-learn-warn-box {\n  padding: 8px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-state-warn-secondary, #dcdcdc);\n  background: var(--dsw-alias-state-warn-tertiary, #f5f5f5);\n  font-size: 12px;\n  line-height: 17px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-setup-row {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.slate-learn-btn-sm {\n  font-size: 12px;\n  padding: 4px 10px;\n}\n\n.slate-learn-assist-hint {\n  padding: 8px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  font-size: 12px;\n  line-height: 17px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-assist-hint.is-warn {\n  border-color: var(--dsw-alias-state-warn-secondary, #dcdcdc);\n  background: var(--dsw-alias-state-warn-tertiary, #f5f5f5);\n}\n\n.slate-learn-manual {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 10px 12px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.slate-learn-manual-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.slate-learn-manual-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));\n  gap: 8px;\n}\n\n.slate-learn-input-wrap {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.slate-learn-input-full {\n  grid-column: 1 / -1;\n}\n\n.slate-learn-input {\n  width: 100%;\n  box-sizing: border-box;\n  padding: 5px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 12px;\n}\n\n.slate-learn-manual-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.slate-learn-manual-btns {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n}\n\n.slate-learn-conf {\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n/* Decision-model assist dialog (aligned with DSH-Mem0 modal; host tokens only) */\n.slate-modal-bg {\n  position: fixed;\n  inset: 0;\n  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.35));\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 16px;\n  z-index: 1000;\n}\n\n.slate-modal {\n  width: min(480px, 92vw);\n  max-height: 88vh;\n  overflow-y: auto;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 14px;\n  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.22);\n  padding: 18px;\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-size: 13px;\n}\n\n.slate-modal-title {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 600;\n  line-height: 21px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-modal-intro {\n  margin: 0;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-modal-field {\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  min-width: 0;\n}\n\n.slate-select {\n  width: 100%;\n  box-sizing: border-box;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 7px 9px;\n  font: inherit;\n  font-size: 12px;\n  line-height: 18px;\n  outline: none;\n}\n\n.slate-select:focus {\n  border-color: var(--dsw-alias-border-selected, #1f1f1f);\n}\n\n.slate-select:disabled {\n  opacity: 0.6;\n  cursor: default;\n}\n\n.slate-assist-prompt {\n  margin: 0;\n  padding: 8px 10px;\n  max-height: 132px;\n  overflow-y: auto;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11px;\n  line-height: 16px;\n  white-space: pre-wrap;\n  word-break: break-word;\n}\n\n.slate-modal-actions {\n  display: flex;\n  align-items: center;\n  justify-content: flex-end;\n  flex-wrap: wrap;\n  gap: 8px;\n  margin-top: 2px;\n}\n\n/* Settings page: dot of the floating save bar (layout in dock.css), colours as DSH-Mem0's .mem0-dot. */\n.slate-savebar-dot {\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n  flex: none;\n  background: var(--dsw-alias-state-success-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-success-tertiary);\n}\n.slate-savebar-dot[data-tone=\"warn\"] {\n  background: var(--dsw-alias-state-warn-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-warn-tertiary);\n}\n.slate-savebar-dot[data-tone=\"error\"] {\n  background: var(--dsw-alias-state-error-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-warn-tertiary);\n}\n";
    const ICON_DARK_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAACdElEQVR4nOyYO2/TUBTHz7Fj8sAJcRQVOy1DKhClW6WiMrAwMPAYGfgIbMx8A0Y+AisjLIydQBVYYkACFSEBgobWJTiJ82pt34MtwdBHrtM8fBvk32LL95x7z98+554rSzDjSDDjJAJEkwgQTSJANIkA0aSiDL4TZam5V1F8NwMx4spK37fTW9Uq9nl2XAGmaSqpZu8O832ZQbzIvguKxlZMoueriO4gO24KVRYXjTB4EES4dsW2DZ5NZAqJxmcZnzfO/QKGptUYSg4IgiFrXSjntng2CENgWZbaYtkcxIh6Xu3oiJ0ou6EEnGaSRiaa/78TxwURSdt291Zwc4UB+y3LyrpezH6J8oss4lqrVUaP1ghkDcYAwbezUuF1sYj24bFGg7SO77xEwLV/z4hgTwJ8YJTVp/x5OdSIclh3nhGiAhMAiVz0uvd1XT+wPdbqzpPg8vAYF1c6Awt6Pm8NmpNbA9hoX51U8CHhXJQ+u3rkOdC1AS4KebAMHGKvAcbIPYk9MeSegrlfgHrO2+D1/IJJgbTzqZR/c3QhNAd4MDkN74A3JUSwTpRaarSvE+ECjAX7uqnlN24geodHthu9KvO8jSCauQMDhI8rZfURb9ZTc5QIttH0jt29GVyXwm0UFHg1XyhsRvklZyHRJAJEM1QfsJr9iz5zx9yFjkeWlB9z5zKfYUS4RWwRqW7dMRHxMkyXD0ZJXQnW2YcTwk0h127fjSH4kOWfdec2jMDM1wA3hXZ3Kb8vtT8GRvMwVeibUcpfQs4PrEFENrKgMyo1u3MvuJlKKgUBvA/y/8Uowf/1n22SRiaaRIBoEgGiSQSIZuYF/AEAAP//4OwUfAAAAAZJREFUAwC8O9jNZcxhJwAAAABJRU5ErkJggg==";
    const ICON_LIGHT_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAACaklEQVR4nOyYz28SQRTH38zuUIpKQmJN3GxBAQW5mWjqwasHfxw9+Cd48+x/4NE/watHTRqPnjSNNvFg0gBxKWwpCcZIrCXCwu5z1oMaCrNbfuyUZj4JyWbem+F9Yd68t0NhyaGw5CgBslECZKMEyEYJkI0e5GCa5iohcYOsxOIQIdh3epo23K/X6z2RX5AARtmZ+5RSDRAhUmIMPE+7zp9e8c9gkptwCxnZ7MU/wUvC/24/BpFP4BaSDXV0V2gXGVu1WgvR/QmSQHAPms3qvsiHQAjW1kpnabKfgCg5POy22+1ukFsoAScZVchkc/orcYTQTPbKXUDtmkfwO3XhbaNR2Q2aFJjEhnH1PIvjBiJNwQwQ4nVw2H9v23Zn1JZOp1NET7zh0Wz8G8W+B+TxnlV+IVxXZDQMI6HHky+5F4N5gDDodzuPRo/HdLbwnBDyZMyMQQ8GZtuyvk5aUpgDNJa8ObfgffhabDV14+gwuTVhBmMuK4GAyHPAw8mN2XhQ2AUL/wHPOfjIu9BvMC88aLca5Q9jLNvj3BHRc4jzCQSEqcS6eal4mxI0YRYI1u1adYs/DUdNmUzhMmiwxTP9wv/jvIN/ZtfKT4XLwkkhn19Je/odglD0j1EX4V1rt1IJmqZ6IdkoAbIJVQfMXC4PLpvtFJqENmg2LesLTIkwif03scQ5d5sfbwVYIPy+Y8e2KL+B2HHgmAi3UDw5fLDo4H34r1hazw3vwRSc7iT+9YNsIqDwVmAuIDT2rOomTEGYQsbWs8WH3HEhW4mv+7lRK78GOG6T93f+cqMKmWyUANkoAbJRAmSz9AJ+AwAA//9pCEz8AAAABklEQVQDAPstshb1t1YQAAAAAElFTkSuQmCC";
    const SLATE_I18N = (() => {
      const zh = {"app.title":"项目","app.description":"本机各工作区的会话状态，按项目归并","shell.loading":"正在加载…","shell.empty":"暂时没有会话","shell.unavailable":"状态不可用","error.requestFailedHttp":"请求失败 ({endpoint}): HTTP {status}","error.requestFailed":"请求失败 ({endpoint})","dock.short.error.one":"{n} 报错","dock.short.error.other":"{n} 报错","dock.short.approval":"{n} 待审批","dock.short.question":"{n} 待回答","dock.short.failing":"{n} 未通过","dock.short.interrupted":"{n} 中断","dock.short.running":"{n} 运行","dock.short.ready":"待命","dock.short.unavailable":"状态不可用","dock.full.error":"Slate · {title} 报错了","dock.full.approval":"Slate · {title} 等你审批","dock.full.question":"Slate · {title} 等你回答","dock.full.failing":"Slate · {title} 测试未通过","dock.full.interrupted":"Slate · {title} 中断了","dock.full.done":"Slate · {title} 已完成","dock.full.multi":"Slate · {n} 个会话需要你","dock.full.running.one":"Slate · {n} 个会话运行中","dock.full.running.other":"Slate · {n} 个会话运行中","dock.full.ready":"Slate · 没有需要你处理的会话","dock.full.unavailable":"Slate · 状态不可用","dock.unavailableHint":"暂时读不到会话状态，稍后会自动重试。","dock.state.error":"报错","dock.state.approval":"待审批","dock.state.question":"待回答","dock.state.failing":"未通过","dock.state.interrupted":"中断","dock.card.title":"Slate · 会话","dock.card.summary":"运行中 {running} · 近期完成 {done}","dock.card.openPanel":"打开面板","dock.card.settings":"设置","dock.short.unanswered":"{n} 要你看","dock.full.unanswered":"Slate · {title} 要你看","dock.state.unanswered":"要你看","settings.title":"Slate","settings.subtitle":"监控本机各工作区的会话状态与验证记录，按项目归并；发现问题时提醒正在工作的模型。","settings.card.refresh":"刷新","settings.refreshSeconds":"刷新频率","settings.refresh.10":"10 秒","settings.refresh.30":"30 秒","settings.refresh.60":"60 秒","settings.refresh.300":"5 分钟","settings.refresh.0":"手动","settings.refreshHint":"审批、报错、轮次结束会立即更新；这里只决定多久核对一次全部会话。窗口不在前台时暂停。监控本身不调用模型，不占对话 Token；只有触发提醒时才往那个会话追加一条短提醒。","settings.recentDoneHours":"近期完成保留","settings.recent.2":"2 小时","settings.recent.24":"24 小时","settings.recent.72":"3 天","settings.card.dock":"底部栏","settings.dockEnabled":"在底部栏显示","settings.dockDetails":"底部栏显示详情","settings.dockDetailsHint":"打开后底部栏一直显示完整详情；关闭时只显示简短状态，新提示会先停留 8 秒，再收进悬停时的浮窗。只影响显示。立即生效。","settings.card.interop":"联动","settings.family.state.linked":"已联动","settings.family.state.installed":"已安装","settings.family.state.absent":"未安装","settings.family.strata.linked":"看板显示每个会话的上下文用量","settings.family.strata.installed":"上下文用量等 Strata 更新后自动显示","settings.family.strata.absent":"安装后显示每个会话的上下文用量","settings.family.strata.linkedV2":"看板显示每个会话的上下文用量，快到折叠线时提醒写交接","settings.family.strata.installedNew":"这版 Slate 读不了新版 Strata，更新 Slate 后自动显示","settings.family.strata.installedError":"暂时读不到 Strata，下次刷新再试","settings.family.mem0.linked":"看板显示项目背景","settings.family.mem0.installed":"项目背景等 Mem0 更新后自动显示","settings.family.mem0.absent":"安装后显示项目背景","settings.family.mem0.installedOff":"Mem0 关着或不是按项目分区的本地存储，不显示项目背景","settings.family.mem0.installedNew":"这版 Slate 读不了新版 Mem0，更新 Slate 后自动显示","settings.family.mem0.installedError":"暂时读不到 Mem0，下次刷新再试","settings.save":"保存设置","settings.saving":"正在保存…","settings.unsaved":"有未保存的修改","settings.discard":"放弃","settings.saved":"已保存","settings.reset":"恢复默认","settings.resetConfirm":"确定恢复全部默认设置？","settings.resetDone":"已恢复默认","settings.saveFailed":"保存设置失败。","settings.restartHint":"重启 DSH 后生效","settings.readOnly":"这个配置在这里是只读的。","settings.loading":"正在加载…","settings.card.remind":"提醒模型","settings.remindLevel":"提醒强度","settings.level.off":"关闭","settings.level.restrained":"克制","settings.level.standard":"标准","settings.level.active":"积极","settings.level.default":"默认","settings.levelDesc.sep":"：","settings.levelDesc.off":"不提醒模型，问题只在项目板显示。","settings.levelDesc.restrained":"遇到这几种情况会提醒模型：改了代码没测；测了没通过；测过之后又改了；反复失败、一直重试；和别的会话改了同一个文件；原来测过的东西又失败了。模型说「完成」之前如果发现还没测，会先拦下来提醒一次。不会打扰已经停下的会话。同一件事最多提醒 2 次。","settings.levelDesc.standard":"包括克制的全部。另外，做完时会提醒把 PROGRESS.md 这类清单里的项勾掉；上下文快满时会提醒先写交接（需要装 Strata）。会话运行中发现问题，马上提醒。同一件事最多提醒 2 次。","settings.levelDesc.active":"包括标准的全部。另外，会话停下以后才发现的问题，会叫醒它来处理。反复重试 2 次就提醒。同一件事最多提醒 3 次。","settings.levelDesc.custom":"自定义","settings.levelDesc.customBase":"（基于{level}）","settings.levelDesc.customBody":"{types} · 反复重试 {n} 次 · 最多 {m} 次。","settings.levelDesc.customNone":"不提醒模型","settings.typesJoin":"、","settings.remindHint":"Slate 发现问题时，往出问题的会话末尾追加一条短提醒，并写明不是你发的。同一问题提醒到上限仍没回应，就转给你：会话出现在项目板「需要确认」里，带 ↑。没有问题时什么都不加。","settings.wake.warn":"⚠ 积极档会在你不在时叫醒会话处理问题。会话会多跑很多轮，消耗明显更多的 token。","settings.wake.spacing":"叫醒间隔","settings.wake.first":"第一次后隔","settings.wake.then":"分钟，之后每次多隔","settings.wake.upTo":"分钟，最长","settings.wake.hours":"小时","settings.wake.max":"同一会话最多叫醒","settings.wake.maxUnit":"次，你给它发消息后重新计","settings.custom":"自定义","settings.customOffHint":"「关闭」档不提醒模型；选一个档后才能逐项调整。","settings.kind.failing":"测试未通过","settings.kind.stale":"改后没重测","settings.kind.gap":"没跑测试","settings.kind.loop":"反复重试","settings.kind.conflict":"多个会话改同一文件","settings.kind.regress":"测试又失败","settings.kind.relay":"该写交接了","settings.kind.recon":"该勾清单了","settings.kindList.failing":"测试未通过","settings.kindList.stale":"改后没重测","settings.kindList.gap":"没跑测试","settings.kindList.loop":"反复重试","settings.kindList.conflict":"多个会话改同一文件","settings.kindList.regress":"测试又失败","settings.kindList.relay":"该写交接了","settings.kindList.recon":"该勾清单了","settings.kindHint.failing":"验证失败了还没再通过，就要结束","settings.kindHint.stale":"验证通过后又改了代码，还在用改动前的结果","settings.kindHint.gap":"改了代码，没跑验证就要结束","settings.kindHint.loop":"同一条验证换了参数仍失败，或连续几轮都失败；同一处一直失败着收尾的情况由「测试未通过」处理","settings.kindHint.conflict":"另一个会话也在改同一个文件","settings.kindHint.regress":"别的会话里通过的验证，这里失败了","settings.kindHint.relay":"上下文快到 Strata 的折叠线时，提醒写交接","settings.kindHint.recon":"验证通过收尾时，提醒勾选清单","settings.loopThreshold":"反复重试：同一处失败几次算","settings.maxRepeats":"同一问题提醒几次后，转给你","settings.times":"{n} 次","settings.timesOne":"{n} 次","settings.backToPreset":"回到「{level}」预设","settings.otherSessionAction":"其他会话出问题时","settings.other.board":"只标在项目板","settings.other.send":"发给那个会话","settings.other.spawn":"开新会话接手","settings.defaultSuffix":"（默认）","settings.otherDesc.board":"不打扰那个会话，只在项目板和提醒记录里标出来。","settings.otherDesc.send":"排队发给出问题的会话，随它下一轮送到；只有「积极」档会唤醒空闲会话。","settings.otherDesc.spawn":"新开一个会话，带上问题和交接接手。","settings.otherScope":"三项都只对本窗口里的活跃会话生效，其他会话只标在项目板。","settings.card.board":"项目板","settings.awaySummary":"回来时显示摘要","settings.checklist":"进度清单","settings.checklistRow":"{project} · {file} › {section}","settings.checklistRowFile":"{project} · {file}","settings.checklistClear":"清除","settings.checklistHint":"进度清单只认复选框 - [ ] / - [x]，按「手动指定 → MAINTENANCE.md → PROGRESS.md → SPEC.md」查找项目根目录和 docs/。","settings.checklistRestoreHints":"恢复所有清单提示","settings.checklistHintsRestored":"已恢复清单提示","settings.checklistFailed":"没有成功，请稍后重试","sidebar.view.current":"当前项目","sidebar.view.all":"全部","sidebar.view.label":"视图","sidebar.updated":"更新于 {time}","sidebar.updatedFailed":"刷新失败","sidebar.refresh":"刷新","sidebar.time.justNow":"刚刚","sidebar.time.minutesAgo":"{n} 分钟前","sidebar.state.error":"报错","sidebar.state.approval":"待审批","sidebar.state.question":"待回答","sidebar.state.failing":"未通过","sidebar.state.interrupted":"中断","sidebar.state.running":"运行中","sidebar.state.done":"已完成","sidebar.state.idle":"空闲","sidebar.line2.approval":"待审批：{text}","sidebar.line2.question":"待回答：{text}","sidebar.line2.questionBare":"等待回答","sidebar.line2.error":"报错：{text}","sidebar.line2.interrupted":"上次运行未结束","sidebar.line2.milestone":"阶段：{text}","sidebar.section.attention":"需介入 ({n})","sidebar.section.running":"运行中 ({n})","sidebar.section.recentDone":"近期完成 ({n})","sidebar.background.source":"来自 DSH-Mem0","sidebar.empty.all":"没有进行中的会话","sidebar.empty.noProject":"当前会话还没有可显示的状态","sidebar.ratio.title":"上下文已用 {n}%（{time}读取）","sidebar.ratio.titleNoTime":"上下文已用 {n}%","sidebar.more":"更多操作","sidebar.menu.open":"打开会话","sidebar.menu.saveMemory":"存入记忆","sidebar.menu.savedMemory":"已存入","sidebar.detail.loading":"正在加载…","sidebar.detail.failed":"详情加载失败","sidebar.detail.retry":"重试","sidebar.detail.checks":"验证记录","sidebar.detail.viewOutput":"查看输出","sidebar.detail.outputLoading":"正在读取输出…","sidebar.detail.outputUnavailable":"输出已不可用","sidebar.detail.outputTruncated":"输出较长，只显示前 64 KiB","sidebar.detail.copy":"复制","sidebar.detail.copied":"已复制","sidebar.detail.collapse":"收起","sidebar.detail.changes.one":"改动 {n} 个文件 +{added} −{removed}","sidebar.detail.changes.other":"改动 {n} 个文件 +{added} −{removed}","sidebar.detail.todo":"待办","sidebar.detail.todo.completed":"已完成","sidebar.detail.todo.inProgress":"进行中","sidebar.detail.todo.pending":"未开始","sidebar.detail.folds":"阶段","sidebar.detail.empty":"暂时没有更多细节","sidebar.action.open":"打开会话","sidebar.action.fix":"新建会话修复","sidebar.action.dispatch":"派发到此会话…","sidebar.action.dispatchPlaceholder":"写一句要做的事","sidebar.action.dispatchSend":"派发","sidebar.action.dispatchCancel":"取消","sidebar.action.working":"正在发送…","sidebar.action.failed":"没有发出去：{message}","sidebar.nav.archived":"这个会话已归档，无法打开","sidebar.nav.missing":"这个会话已删除或不可用","sidebar.nav.failed":"没能打开这个会话","sidebar.project.unassigned":"未归属项目","sidebar.error.generic":"请稍后再试","sidebar.error.stateUnreadable":"这个项目的数据文件读不出来，为避免覆盖，改动没有保存","sidebar.error.stateNewer":"这个项目的数据由更新版本的插件写入，请先升级插件，改动没有保存","sidebar.error.rulesUnreadable":"规则文件有误，修好文件前不会改动规则","sidebar.error.historyIncomplete":"规则历史已不完整，无法回到这个版本","session.untitled":"会话 {id}","sidebar.background.label":"背景","project.sessions.one":"{n} 个会话","project.sessions.other":"{n} 个会话","board.need":"需要确认 ({n})","board.remindLog":"Slate 提醒记录 ({n})","board.remindLog.sub":"{e} 件要你看 · {u} 件在等模型","board.remindLog.done":"已处理 {n}","board.remindLog.ack":"知道了","board.remindLog.expand":"展开","board.remindLog.collapse":"收起","board.remindLog.nth":"第 {n} 次","board.remindLog.off":"模型提醒已关闭，问题只在项目板显示（设置 › 提醒强度）。","board.remindLog.away":"你离开后（{time}）","board.remindLog.earlier":"更早","board.done":"近期完成 {n}","remind.kind.failing":"测试未通过","remind.kind.stale":"改后没重测","remind.kind.gap":"没跑测试","remind.kind.loop":"反复重试","remind.kind.conflict":"多个会话改同一文件","remind.kind.regress":"测试又失败","remind.kind.relay":"该写交接了","remind.kind.recon":"该勾清单了","remind.rowPrefix":"Slate · ","remind.escalated":"提醒没回应，转给你了","remind.off":"模型提醒已关闭","remind.takenOverBy":"已由「{title}」接手","remind.delivery.queued":"排队中","remind.delivery.delivered":"已送达","remind.delivery.board":"只标在项目板","remind.delivery.sent":"已发给「{title}」","remind.delivery.spawned":"已开新会话「{title}」","remind.delivery.expired":"已失效","remind.response.pending":"等待回应","remind.response.none":"模型未回应","remind.response.escalated":"提醒 {n} 次没回应 → 转给你了","remind.response.replied":"你已在会话里回应","remind.response.acknowledged":"你已确认","remind.tag.handed":"要你看","remind.tag.waiting":"在等模型","remind.tag.handled":"已处理","remind.tag.acked":"你已确认 · {time}","remind.tag.replied":"你已在会话里回应 · {time}","remind.lookPlease":"请你看一下","remind.otherSession":"另一个会话","remind.wait.stale":"已提醒模型，等它重跑","remind.wait.staleBare":"已提醒模型，等它重跑测试","remind.wait.gap":"已提醒模型，等它补跑测试或构建","remind.wait.loop":"已提醒模型，等它停下来换个做法","remind.wait.conflict":"已提醒模型，等它先看「{other}」的改动","remind.wait.regress":"已提醒模型，等它查 {runner} 为什么失败","remind.wait.failing":"已提醒模型，等它修好重跑","remind.wait.relay":"已提醒模型，等它写交接","remind.wait.recon":"已提醒模型，等它勾 {file} 里做完的项","remind.lead.stale":"提醒 {n} 次模型没重跑 →","remind.lead.gap":"提醒 {n} 次模型没补跑 →","remind.lead.loop":"提醒 {n} 次模型还在重试 {runner} →","remind.lead.conflict":"提醒 {n} 次模型还在改 {file} →","remind.lead.regress":"提醒 {n} 次模型没查 →","remind.lead.failing":"提醒 {n} 次没修好 →","remind.lead.relay":"提醒 {n} 次模型没写交接 →","remind.lead.recon":"提醒 {n} 次模型没勾 →","remind.ask.stale":"让它重跑 {cmd}","remind.ask.staleBare":"让它重跑测试","remind.ask.gap":"让它补跑测试或构建","remind.ask.loop":"让它停下来换个思路","remind.ask.conflict":"让它先看「{other}」的改动","remind.ask.regress":"让它确认是不是本会话改坏的","remind.ask.failing":"让它修好后重跑 {runner}","remind.ask.relay":"让它写一段交接","remind.ask.recon":"让它勾掉做完的项","remind.when.stale":"模型重跑这条命令","remind.when.staleBare":"模型重跑测试","remind.when.gap":"模型补跑测试或构建","remind.when.loop":"模型停止重试，或 {runner} 通过","remind.when.conflict":"模型不再改 {file}，或对方停手 30 分钟","remind.when.regress":"{runner} 在这里重新通过","remind.when.failing":"{runner} 在这里重新通过","remind.when.relay":"模型写了交接，或上下文已经折叠","remind.when.recon":"模型改了 {file}","remind.hint.waiting":"{when}后自动消失；你在那个会话里回复，或点「知道了」，也会消掉","remind.hint.handed":"{when}，或你在那个会话里回复，都会自动消失","remind.hint.inbox":"{when}，或你在会话里回复，都会自动消失","remind.response.rerun-pass":"已重跑，通过 ✓","remind.response.rerun-fail":"已重跑，未通过","remind.response.check-pass":"已补跑，通过 ✓","remind.response.check-fail":"已补跑，未通过","remind.response.fixed":"已修复，通过 ✓","remind.response.model-replied":"模型已回复，没重跑","remind.response.stopped":"已停手","remind.response.handoff":"已写交接 ✓","remind.response.ticked":"已勾选 ✓","remind.response.lapsed":"已失效","remind.envOverride":"已被环境变量 DSH_SLATE_REMINDERS 覆盖","remind.kind.other":"提醒","remind.delivery.sentBare":"已发给那个会话","remind.delivery.spawnedBare":"已开新会话","checklist.barLabel":"清单已完成 {a} / {b}","checklist.expandAll":"展开全部","checklist.collapse":"收起","checklist.truncated":"只显示前 2000 项","checklist.loadFailed":"清单加载失败","checklist.next":"下一项","checklist.dispatched":"已派发","checklist.item.done":"已完成","checklist.item.open":"未完成","checklist.gap.allDone":"全部 {n} 项已完成","checklist.gap.beforeDone":"前 {n} 项已完成","checklist.gap.before":"前面还有 {n} 项","checklist.gap.after":"后面还有 {n} 项","checklist.gap.afterOpen":"还有 {n} 项未完成","checklist.editHere":"在此会话中修改","checklist.editHere.text":"关于 {file} 里这一项：「{text}」——","checklist.editHere.busy":"输入框正在提交或刚被改动，稍后再试","checklist.dispatch.open":"派发新会话","checklist.dispatch.label":"新会话的第一句（可改）","checklist.dispatch.brief":"完成 {file} 第 {n} 项「{text}」。做完跑相关验证，再勾选这一项。","checklist.dispatch.send":"派发","checklist.dispatch.cancel":"取消","checklist.hint.nofile":"没有找到进度清单（找过项目根目录和 docs/ 下的 MAINTENANCE.md、PROGRESS.md、SPEC.md）","checklist.hint.nobox":"{file} 里没有复选框（只认 `- [ ]` / `- [x]`）","checklist.hint.nosection":"{file} › 「{section}」里没有复选框","checklist.hint.create":"让模型新建 PROGRESS.md","checklist.hint.organize":"让模型整理成清单","checklist.hint.specify":"指定文件","checklist.hint.respecify":"重新指定","checklist.hint.off":"不再提示","checklist.ask.prompted":"已发给当前会话","checklist.ask.queued":"当前会话在忙，已排队，等它停下后送到","checklist.ask.board":"当前会话在忙，等它停下再点","checklist.ask.spawned":"已开一个新会话来做","checklist.source.file":"文件（项目相对路径）","checklist.source.section":"小节标题（可选）","checklist.source.save":"保存","checklist.source.cancel":"取消","checklist.source.clear":"恢复默认查找","checklist.error.conflict":"已被其他窗口修改，请刷新后再试","checklist.error.invalidFile":"只接受项目根目录或 docs/ 下已存在的 .md 文件","checklist.error.changed":"清单已经变了，请刷新后再试","away.title":"你离开了 {time}","away.done":"完成 {n}","away.verified":"（{k} 个已验证）","away.failing":"✕ {n} 未通过","away.errors":"! {n} 报错","away.waiting":"{n} 等你处理","away.checklist":"清单","away.reminders":"提醒 {n} 条","away.unanswered":"（{u} 模型未回应）","away.close":"知道了","sidebar.empty.current":"这个项目暂时没有进行中的会话","settings.remindNotLoaded":"提醒功能未加载，修改会在重启 DSH 后生效","inbox.approval":"待审批：{tool}","inbox.allowOnce":"允许一次","inbox.reject":"拒绝","inbox.submit":"提交","inbox.skip":"跳过","inbox.openToAnswer":"打开会话回答","inbox.working":"处理中…","inbox.noEffect":"没有生效，请打开会话处理","inbox.more":"展开","inbox.resume":"续跑","inbox.resumed":"已让这个会话接着做","inbox.resumeElsewhere":"这个会话在另一个 DSH 窗口里运行","inbox.takeover":"开新会话接手","inbox.reminded.one":"提醒 {n} 次","inbox.reminded.other":"提醒 {n} 次","sidebar.action.fixHere":"在原会话修复","inbox.handleHere":"在原会话处理","sidebar.fix.ctxHigh":"上下文 {pct}%，建议新会话","sidebar.fix.running":"会话正在运行，停下后才能发到原会话","sidebar.fix.sent":"已发送","sidebar.fix.previewHead":"以你的身份发到{target}，然后打开它","sidebar.fix.previewTarget":"这个会话","sidebar.fix.previewLoading":"正在准备…","sidebar.row.openHint":"打开 ↗","inbox.failing.title":"未通过","inbox.failing.what":"最后一条验证命令失败，之后没再跑通过","inbox.error.title":"报错","inbox.error.what":"会话停在一次报错上，模型没有继续","inbox.failing.nth":"本轮第 {n} 次","inbox.failing.remindedShort":"已提醒模型 {n} 次，没修好","inbox.hint.failingHanded":"已提醒模型 {n} 次{times}，它没修好就收尾了，现在交给你。","inbox.hint.times":"（{times}）","inbox.hint.failingOff":"模型提醒已关闭，所以直接交给你。","inbox.hint.failingDirect":"Slate 没能先提醒模型，所以直接交给你。","inbox.hint.failingWhen":"命令再跑通过，或这个会话开始下一轮，会自动消失；判断是误报就点「知道了」","inbox.hint.error":"会话停在报错上，模型已经停了，Slate 没法先提醒它，所以直接交给你。这个会话开始下一轮会自动消失；不用处理就点「知道了」","inbox.hint.both":"命令再跑通过、{when}，或你在会话里回复，都会自动消失；点「知道了」两件一起消掉","inbox.detailRemind":"Slate 提醒","inbox.detailRemindFailing":"{kind} · 已提醒模型 {n} 次{times}，没修好 → 交给你","away.minutes.one":"{n} 分钟","away.minutes.other":"{n} 分钟","away.hours.one":"{n} 小时","away.hours.other":"{n} 小时","away.days.one":"{n} 天","away.days.other":"{n} 天","project.mode.label":"工作模式","project.mode.general":"通用任务","project.mode.code":"代码开发","project.mode.auto":"自动","project.mode.autoTag":"{mode}（自动）","project.mode.switchToGeneral":"切为通用任务","project.mode.switchToCode":"切为代码开发","project.mode.resetAuto":"恢复自动识别","project.mode.generalHint":"通用任务模式下，已自动关闭代码检查类提醒","remind.wrong":"这条不对","remind.wrong.title":"哪里不对？","remind.wrong.reason.notCode":"改的不是代码","remind.wrong.reason.isCheck":"这个命令就是验证","remind.wrong.reason.expectedFail":"这次失败在预期之内","remind.wrong.reason.notSame":"不该算同一件事","remind.wrong.reason.wrongMode":"本项目不是代码测试项目","remind.wrong.reason.other":"其他","remind.wrong.notePlaceholder":"补充一句说明（可选）","remind.wrong.submit":"提交反馈","remind.wrong.cancel":"取消","remind.wrong.quickTitle":"顺便加一条规则（立即生效）","remind.wrong.applied":"已记录并生效","remind.wrong.recorded":"已记录","project.rules.btn":"规则 ({n})","project.rules.suggestions":"{n} 条建议","project.rules.empty":"当前项目还没有自定义规则","project.rules.activeTitle":"已生效规则","project.rules.suggestionsTitle":"待采纳建议","project.rules.adopt":"采纳","project.rules.dismiss":"忽略","project.rules.undo":"撤销","project.rules.restore":"恢复","project.rules.disabled":"已撤销","project.rules.source.user":"手动","project.rules.source.learned":"学到","project.rules.source.repo":"仓库","project.rules.fileError":"项目规则文件有误，正在用上一版；修好文件前不会改动规则","project.rules.type.pathClass":"改 {glob} 按{cls}处理","project.rules.type.pathClass.ignore":"改 {glob} 不再提醒跑测试","project.rules.type.pathClass.doc":"改 {glob} 按文档处理（不提醒跑测试）","project.rules.type.pathClass.code":"改 {glob} 按代码处理（改动后需验证）","project.rules.type.verifyCommand":"运行 {cmd} 归为{tier}","project.rules.type.verifyCommand.A":"运行 {cmd} 算作正式验证","project.rules.type.verifyCommand.B":"运行 {cmd} 算作脚本验证","project.rules.type.verifyCommand.none":"运行 {cmd} 不算跑过测试","project.rules.type.probeCommand":"把 {cmd} 当作只读查看命令（失败不报错）","project.rules.type.runnerCoverage":"{runner} 只覆盖 {covers} 的改动","project.rules.type.fileDependency":"改 {from} 后需要重跑 {readBy}","project.rules.type.projectMode":"该项目按{mode}处理","project.rules.type.projectMode.general":"该项目按通用任务处理（不触发代码测试提醒）","project.rules.type.projectMode.code":"该项目按代码开发处理（开启代码测试提醒）","project.rules.class.code":"代码","project.rules.class.doc":"非代码","project.rules.class.ignore":"忽略","project.rules.tier.A":"正式验证","project.rules.tier.B":"脚本验证","project.rules.tier.none":"非验证","settings.learn.title":"规则学习","settings.learn.hint":"默认关闭；关闭时不调用模型。开启后在会话外使用 DSH 默认模型整理历史提醒与你的反馈，主要用于减少误报，不改会话内请求，也不会超出下方 token 上限。","settings.learn.enabled":"开启规则学习","settings.learn.model":"整理所用模型","settings.learn.modelDefault":"跟随 DSH 默认（{model}）","settings.learn.modelNone":"未选择默认模型","settings.learn.pill.decision":"当前：决策模型（推荐）","settings.learn.pill.default":"当前：DSH 默认模型（关思考）","settings.learn.pill.forced":"当前：DSH 默认模型（强制推理）","settings.learn.pill.custom":"当前：手动决策模型","settings.learn.recBanner":"已自动感知到可用决策模型 {model}（毫秒级分类、不触发长思考截断）","settings.learn.useRec":"切换为推荐模型","settings.learn.optDecision.title":"自动使用决策模型","settings.learn.optDecision.badge":"推荐","settings.learn.optDecision.desc":"闭合分类 + 把握度分流，极低开销","settings.learn.optDefault.title":"跟随 DSH 默认模型","settings.learn.optDefault.badge":"关思考","settings.learn.optDefault.sub":"DSH 默认模型（自动关闭思考）","settings.learn.optDefault.desc":"免额外配置，自动请求关闭深度思考","settings.learn.none.title":"跟随 DSH 默认模型","settings.learn.none.sub":"已默认请求关闭深度思考（减少耗时与输出截断）","settings.learn.none.badge":"默认关思考","settings.learn.none.hint":"未在 DSH 中自动检测到决策模型，当前免配置直接复用 DSH 默认模型。如果想获得更快、更省、零截断的分类效果，可让 DSH 帮你配或手动填写：","settings.learn.forced.title":"跟随 DSH 默认模型","settings.learn.forced.sub":"已优先请求最低/关闭思考档位","settings.learn.forced.badge":"模型不支持关闭思考","settings.learn.forced.warn":"当前 DSH 默认模型未开放「关闭思考」档位，整理时可能耗时较长。Slate 已启用 120 秒超时与分批预算保护；建议配置一个决策模型（或切到非推理默认模型）：","settings.learn.askDsh":"让 DSH 帮我配决策模型","settings.learn.askDshHint":"已在新会话中启动引导（不读写你的密钥原文）；配好回到本页将自动重新检测。","settings.learn.askDshUnavailable":"当前环境暂不支持自动打开引导会话，请复制下方提示词手动发起，或使用手动配置。","settings.learn.assist.title":"让 DSH 帮我配决策模型","settings.learn.assist.intro":"将在所选工作区用所选模型新建一个会话并发送下方引导提示词（全程不读写你的密钥原文）。配好切回本页后会自动重新检测。","settings.learn.assist.loading":"正在读取工作区与可用模型…","settings.learn.assist.workspace":"新建会话所在工作区","settings.learn.assist.workspaceDefault":"{name}（默认）","settings.learn.assist.workspaceFallback":"默认工作区","settings.learn.assist.model":"本次会话所用模型","settings.learn.assist.modelDefault":"{name}（当前默认）","settings.learn.assist.promptLabel":"将发送的配置提示词预览","settings.learn.assist.start":"新建会话并发送","settings.learn.assist.opening":"正在新建会话…","settings.learn.assist.close":"取消","settings.learn.assist.copy":"复制提示词","settings.learn.assist.copied":"已复制配置提示词，粘贴到任意 DSH 会话即可开始引导；配好切回本页将自动重新检测。","settings.learn.assist.copyFailed":"复制提示词失败，请手动选中上方预览文本复制。","settings.learn.assist.failed":"未能启动引导会话：{reason}。你可以点击「复制提示词」手动发起。","settings.learn.assist.unavailable":"当前环境不支持自动新建会话，请点击「复制提示词」后在任意 DSH 会话中粘贴发送。","settings.learn.manualOpen":"手动配置 ▸","settings.learn.manualClose":"收起手动配置 ▾","settings.learn.rescan":"重新检测","settings.learn.rescanning":"检测中…","settings.learn.rescanFound":"已检测到决策模型 {model}","settings.learn.rescanNone":"未检测到决策模型，继续跟随 DSH 默认模型","settings.learn.manual.title":"手动指定决策模型（OpenAI 兼容接口）","settings.learn.manual.hint":"留空则继续用 DSH 默认模型","settings.learn.manual.baseUrl":"Base URL","settings.learn.manual.model":"模型 ID","settings.learn.manual.apiKey":"API Key 或环境变量名（存放在本地配置，不入日志）","settings.learn.manual.apiKeyPlaceholder":"输入 API Key 或填写环境变量名，如 DECISION_API_KEY","settings.learn.manual.savedKeyPlaceholder":"已保存密钥（留空则保持不变）","settings.learn.manual.testHint":"启用前会先测试 1 次分类连通性","settings.learn.manual.test":"测试连接","settings.learn.manual.testing":"测试中…","settings.learn.manual.testOk":"✓ 连接成功（延迟 {ms}ms，支持闭合分类）","settings.learn.manual.testOkProb":"✓ 连接成功（延迟 {ms}ms，支持闭合分类与校准把握度）","settings.learn.manual.testFail":"连接测试失败：{message}","settings.learn.manual.saveEnable":"测试并启用","settings.learn.decisionModeLine":"模式：决策模型闭合分类（低耗时、无思考链截断）","settings.learn.lastRunDecision":"上次整理 {time} · 耗时 {sec} 秒 · {n} 次分类","settings.learn.fallbackNotice":"决策模型暂不可用，本次已自动回退到 DSH 默认模型（关思考）完成整理","settings.learn.confidence":"把握度 {pct}%","settings.learn.frequency":"整理频率","settings.learn.freq.daily":"每天","settings.learn.freq.3days":"每 3 天","settings.learn.freq.weekly":"每周","settings.learn.freq.manual":"仅手动","settings.learn.caps":"每次上限 {in} 输入 · {out} 输出 · 每月 {month} token","settings.learn.lastRun":"上次整理 {time} · 输入 {in} / 输出 {out} token","settings.learn.neverRun":"尚未整理","settings.learn.monthUsed":"本月已用 {used} / {month} token","settings.learn.runNow":"现在整理","settings.learn.running":"正在整理…","settings.learn.runDone":"整理完成：生效 {applied} · 建议 {suggestions} · 观察 {watching}","settings.learn.runPartial":"已整理部分内容（生效 {applied} · 建议 {suggestions} · 观察 {watching}），达到本次上限，剩余将在下次继续","settings.learn.runFailed":"整理未完成：{message}","settings.learn.err.MAX_TOKENS":"模型输出达到上限而被截断（若使用的是深度思考/推理模型，思考过程可能占满输出上限；可在 DSH 默认模型设置中切换非推理模型，或在插件配置文件中调高单次输出上限）","settings.learn.err.TIMEOUT":"模型请求超时，请稍后重试","settings.learn.err.BAD_JSON":"模型返回内容格式无效，未能解析为规则结果","settings.learn.err.ABORTED":"本次整理已取消","settings.learn.err.NO_MODEL":"未选择默认模型，请先在 DSH 中配置默认模型","settings.learn.err.NO_SERVICE":"模型服务当前不可用，请检查 DSH 模型配置","settings.learn.err.MONTHLY_CAP":"已达到本月整理上限","settings.learn.err.TOKEN_CAP":"已达到单次整理上限","settings.learn.err.INSECURE_URL":"决策模型地址必须以 https 开头（http 只允许本机地址）","settings.learn.err.LLM_FAILED":"模型调用失败，请检查模型配置或网络后重试","settings.learn.disableApplied":"先不用学到的规则（保留，不删除）","settings.learn.learnedHeader":"Slate 学到了什么","settings.learn.scopeGlobal":"全局","settings.learn.confirmTitle":"需要你点一下确认","settings.learn.activeTitle":"已记住的规则","settings.learn.remember":"好的，记住","settings.learn.skip":"不用","settings.learn.techDetails":"技术详情 ▸","settings.learn.hideDetails":"收起详情 ▾","settings.learn.detailLine":"作用域：{scope} · 规则：{expr}","settings.learn.target.files":"这些文件","settings.learn.target.folder":"{name} 文件夹","settings.learn.target.ext":"{ext} 文件","settings.learn.target.dirExt":"{dir} 里的 {ext} 文件","settings.learn.plain.pathClass.ignore.project":"在 {scope} 里改 {target}时，别再提醒我“没跑测试”","settings.learn.plain.pathClass.ignore.global":"在所有项目里改 {target}时，别再提醒我“没跑测试”","settings.learn.plain.pathClass.doc.project":"在 {scope} 里改 {target}时，不当成改代码","settings.learn.plain.pathClass.doc.global":"在所有项目里，改 {target}时不当成改代码","settings.learn.plain.pathClass.code.project":"在 {scope} 里改 {target}时，按改代码处理（改后提醒跑测试）","settings.learn.plain.pathClass.code.global":"在所有项目里改 {target}时，按改代码处理（改后提醒跑测试）","settings.learn.plain.verifyCommand.A.project":"在 {scope} 里运行 {cmd} 时，算作跑过正式测试","settings.learn.plain.verifyCommand.A.global":"在所有项目里运行 {cmd} 时，算作跑过正式测试","settings.learn.plain.verifyCommand.B.project":"在 {scope} 里运行 {cmd} 时，算作跑过脚本检查","settings.learn.plain.verifyCommand.B.global":"在所有项目里运行 {cmd} 时，算作跑过脚本检查","settings.learn.plain.verifyCommand.none.project":"在 {scope} 里运行 {cmd} 时，不算跑过测试","settings.learn.plain.verifyCommand.none.global":"在所有项目里运行 {cmd} 时，不算跑过测试","settings.learn.plain.probeCommand.project":"在 {scope} 里运行 {cmd} 只当查看信息，失败不报错","settings.learn.plain.probeCommand.global":"在所有项目里运行 {cmd} 只当查看信息，失败不报错","settings.learn.plain.runnerCoverage.project":"在 {scope} 里，{runner} 只负责检查 {target} 的改动","settings.learn.plain.runnerCoverage.global":"在所有项目里，{runner} 只负责检查 {target} 的改动","settings.learn.plain.fileDependency.project":"在 {scope} 里改了 {target} 后，需要重跑 {readBy}","settings.learn.plain.fileDependency.global":"在所有项目里改了 {target} 后，需要重跑 {readBy}","settings.learn.plain.projectMode.code":"把 {scope} 当作代码项目，开启“改代码后提醒跑测试”","settings.learn.plain.projectMode.general":"把 {scope} 当作通用任务项目，关闭“改代码后提醒跑测试”","settings.learn.summary":"已记住 {applied} · 待确认 {suggestions} · 观察中 {watching}","settings.learn.bugs":"给开发者 {n} 条","settings.learn.copyBugs":"复制","settings.learn.copied":"已复制","settings.learn.mem0Note":"提示：当前已装的 Mem0 未声明排除学习请求","settings.learn.empty":"还没有学到的规则"};
      const en = {"app.title":"Projects","app.description":"Session status across your workspaces, grouped by project","shell.loading":"Loading…","shell.empty":"No sessions yet","shell.unavailable":"Status unavailable","error.requestFailedHttp":"Request failed ({endpoint}): HTTP {status}","error.requestFailed":"Request failed ({endpoint})","dock.short.error.one":"{n} error","dock.short.error.other":"{n} errors","dock.short.approval":"{n} to approve","dock.short.question":"{n} to answer","dock.short.failing":"{n} failing","dock.short.interrupted":"{n} stopped","dock.short.running":"{n} running","dock.short.ready":"Ready","dock.short.unavailable":"Unavailable","dock.full.error":"Slate · {title} hit an error","dock.full.approval":"Slate · {title} needs approval","dock.full.question":"Slate · {title} needs an answer","dock.full.failing":"Slate · {title} is failing","dock.full.interrupted":"Slate · {title} stopped","dock.full.done":"Slate · {title} is done","dock.full.multi":"Slate · {n} sessions need you","dock.full.running.one":"Slate · {n} session running","dock.full.running.other":"Slate · {n} sessions running","dock.full.ready":"Slate · Nothing needs you","dock.full.unavailable":"Slate · Status unavailable","dock.unavailableHint":"Session status could not be read just now; it retries on its own.","dock.state.error":"Error","dock.state.approval":"Needs approval","dock.state.question":"Needs answer","dock.state.failing":"Failing","dock.state.interrupted":"Stopped","dock.card.title":"Slate · Sessions","dock.card.summary":"Running {running} · Recently done {done}","dock.card.openPanel":"Open panel","dock.card.settings":"Settings","dock.short.unanswered":"{n} for you","dock.full.unanswered":"Slate · {title} needs a look from you","dock.state.unanswered":"For you","settings.title":"Slate","settings.subtitle":"Watches session status and checks across your workspaces, grouped by project, and reminds the working model when something is off.","settings.card.refresh":"Refresh","settings.refreshSeconds":"Refresh","settings.refresh.10":"10 s","settings.refresh.30":"30 s","settings.refresh.60":"60 s","settings.refresh.300":"5 min","settings.refresh.0":"Manual","settings.refreshHint":"Approvals, errors and turn ends update right away; this only sets how often all sessions are checked. Paused while the window is in the background. Watching makes no model calls and uses no conversation tokens; only a reminder adds one short note to that session.","settings.recentDoneHours":"Keep done for","settings.recent.2":"2 hours","settings.recent.24":"24 hours","settings.recent.72":"3 days","settings.card.dock":"Status bar","settings.dockEnabled":"Show in status bar","settings.dockDetails":"Show details in the status bar","settings.dockDetailsHint":"On: the status bar always shows the full details. Off: it shows a short status, and a new notice stays for 8 seconds before moving into the hover card. Display only. Applies immediately.","settings.card.interop":"Works with","settings.family.state.linked":"Linked","settings.family.state.installed":"Installed","settings.family.state.absent":"Not installed","settings.family.strata.linked":"the board shows each session's context usage","settings.family.strata.installed":"context usage appears once Strata is updated","settings.family.strata.absent":"install it to show each session's context usage","settings.family.mem0.linked":"the board shows the project background","settings.family.mem0.installed":"the project background appears once Mem0 is updated","settings.family.mem0.absent":"install it to show the project background","settings.family.strata.linkedV2":"the board shows each session's context usage, and sessions are reminded to write a hand-off before they fold","settings.family.strata.installedNew":"this Slate can't read the newer Strata; update Slate to show context usage","settings.family.strata.installedError":"Strata could not be read; it is checked again on the next refresh","settings.family.mem0.installedOff":"Mem0 is off or not on per-project local storage, so no project background","settings.family.mem0.installedNew":"this Slate can't read the newer Mem0; update Slate to show the project background","settings.family.mem0.installedError":"Mem0 could not be read; it is checked again on the next refresh","settings.save":"Save settings","settings.saving":"Saving…","settings.unsaved":"Unsaved changes","settings.discard":"Discard","settings.saved":"Saved","settings.reset":"Restore defaults","settings.resetConfirm":"Restore all defaults?","settings.resetDone":"Defaults restored","settings.saveFailed":"Could not save settings.","settings.restartHint":"Takes effect after restarting DSH","settings.readOnly":"This configuration is read-only here.","settings.loading":"Loading…","settings.card.remind":"Remind the model","settings.remindLevel":"Reminder level","settings.level.off":"Off","settings.level.restrained":"Light","settings.level.standard":"Standard","settings.level.active":"Active","settings.level.default":"Default","settings.levelDesc.sep":": ","settings.levelDesc.off":"no reminders; problems only show on the board.","settings.levelDesc.restrained":"Reminds the model in these cases: code changed but not tested; tested but not passing; changed again after testing; failing again and again, retrying over and over; the same file changed by another session; something that passed before fails again. If the model is about to say it's done without testing, it is stopped and reminded once first. Sessions that have already stopped are left alone. At most 2 reminders per problem.","settings.levelDesc.standard":"Everything in Light. Also, when the work is done, it reminds the model to tick finished items in a checklist such as PROGRESS.md; when the context is nearly full, it reminds it to write a hand-off first (needs Strata). Problems found while a session is running are reminded right away. At most 2 reminders per problem.","settings.levelDesc.active":"Everything in Standard. Also, a problem found after a session has stopped wakes it up to deal with it. Retrying over and over is flagged after 2 failures. At most 3 reminders per problem.","settings.levelDesc.custom":"Custom","settings.levelDesc.customBase":" (from {level})","settings.levelDesc.customBody":"{types} · retries after {n} · at most {m}.","settings.levelDesc.customNone":"no reminders","settings.typesJoin":"; ","settings.remindHint":"When Slate spots a problem, it appends one short reminder to that session, marked as not from you. If the same problem still has no response after the limit, it is handed to you: the session shows under \"Needs you\" on the board, marked ↑. Nothing is added when there is no problem.","settings.wake.warn":"⚠ Active wakes sessions to deal with problems while you are away. They run many more turns and use noticeably more tokens.","settings.wake.spacing":"Time between wakes","settings.wake.first":"After the first, wait","settings.wake.then":"minutes, then","settings.wake.upTo":"more minutes each time, up to","settings.wake.hours":"hours","settings.wake.max":"Wake the same session at most","settings.wake.maxUnit":"times; resets when you message it","settings.custom":"Custom","settings.customOffHint":"Off sends no reminders; pick a level to adjust each kind.","settings.kind.failing":"Tests not passing","settings.kind.stale":"Not retested after changes","settings.kind.gap":"No tests run","settings.kind.loop":"Retrying over and over","settings.kind.conflict":"Same file, several sessions","settings.kind.regress":"Tests failing again","settings.kind.relay":"Time to write a hand-off","settings.kind.recon":"Time to tick the checklist","settings.kindList.failing":"tests not passing","settings.kindList.stale":"not retested after changes","settings.kindList.gap":"no tests run","settings.kindList.loop":"retrying over and over","settings.kindList.conflict":"same file, several sessions","settings.kindList.regress":"tests failing again","settings.kindList.relay":"time to write a hand-off","settings.kindList.recon":"time to tick the checklist","settings.kindHint.failing":"A check failed and the turn is ending before it passes again","settings.kindHint.stale":"Code changed after a check passed, and the old result is still being relied on","settings.kindHint.gap":"Code changed and the turn is ending without a check","settings.kindHint.loop":"The same check keeps failing with new arguments, or across turns; a turn that keeps ending on the same failure is handled by \"Tests not passing\"","settings.kindHint.conflict":"Another session is editing the same file","settings.kindHint.regress":"A check that passed in another session fails here","settings.kindHint.relay":"Context is near Strata's fold line; ask for a hand-off","settings.kindHint.recon":"Checks passed at the end of a turn; ask to tick the checklist","settings.loopThreshold":"Retrying over and over: failures before it counts","settings.maxRepeats":"Hand a problem to you after reminding it","settings.times":"{n} times","settings.timesOne":"{n} time","settings.backToPreset":"Back to the \"{level}\" preset","settings.otherSessionAction":"When another session has a problem","settings.other.board":"Board only","settings.other.send":"Send to that session","settings.other.spawn":"Start a new session","settings.defaultSuffix":" (default)","settings.otherDesc.board":"Leaves that session alone; it is only marked on the board and in the reminder log.","settings.otherDesc.send":"Queued for that session and delivered with its next turn; only Active wakes an idle session.","settings.otherDesc.spawn":"Opens a new session that takes over with the problem and a hand-off.","settings.otherScope":"All three apply only to active sessions in this window; other sessions are only marked on the board.","settings.card.board":"Board","settings.awaySummary":"Show a summary when you come back","settings.checklist":"Checklist","settings.checklistRow":"{project} · {file} › {section}","settings.checklistRowFile":"{project} · {file}","settings.checklistClear":"Clear","settings.checklistHint":"Checklists only count checkboxes (- [ ] / - [x]) and are looked up in the project root and docs/ in this order: your choice → MAINTENANCE.md → PROGRESS.md → SPEC.md.","settings.checklistRestoreHints":"Restore all checklist hints","settings.checklistHintsRestored":"Checklist hints restored","settings.checklistFailed":"That did not work; try again later","sidebar.view.current":"This project","sidebar.view.all":"All","sidebar.view.label":"View","sidebar.updated":"Updated {time}","sidebar.updatedFailed":"Refresh failed","sidebar.refresh":"Refresh","sidebar.time.justNow":"just now","sidebar.time.minutesAgo":"{n} min ago","sidebar.state.error":"Error","sidebar.state.approval":"Needs approval","sidebar.state.question":"Needs answer","sidebar.state.failing":"Failing","sidebar.state.interrupted":"Stopped","sidebar.state.running":"Running","sidebar.state.done":"Done","sidebar.state.idle":"Idle","sidebar.line2.approval":"Needs approval: {text}","sidebar.line2.question":"Needs answer: {text}","sidebar.line2.questionBare":"Waiting for an answer","sidebar.line2.error":"Error: {text}","sidebar.line2.interrupted":"Last run did not finish","sidebar.line2.milestone":"Phase: {text}","sidebar.section.attention":"Needs attention ({n})","sidebar.section.running":"Running ({n})","sidebar.section.recentDone":"Recently done ({n})","sidebar.background.source":"From DSH-Mem0","sidebar.empty.all":"Nothing running","sidebar.empty.noProject":"Nothing to show for this session yet","sidebar.ratio.title":"Context {n}% (read {time})","sidebar.ratio.titleNoTime":"Context {n}%","sidebar.more":"More actions","sidebar.menu.open":"Open session","sidebar.menu.saveMemory":"Save to memory","sidebar.menu.savedMemory":"Saved","sidebar.detail.loading":"Loading…","sidebar.detail.failed":"Could not load details","sidebar.detail.retry":"Retry","sidebar.detail.checks":"Checks","sidebar.detail.viewOutput":"View output","sidebar.detail.outputLoading":"Reading output…","sidebar.detail.outputUnavailable":"Output is no longer available","sidebar.detail.outputTruncated":"Long output, showing the first 64 KiB","sidebar.detail.copy":"Copy","sidebar.detail.copied":"Copied","sidebar.detail.collapse":"Hide","sidebar.detail.changes.one":"{n} file changed +{added} −{removed}","sidebar.detail.changes.other":"{n} files changed +{added} −{removed}","sidebar.detail.todo":"To-dos","sidebar.detail.todo.completed":"Done","sidebar.detail.todo.inProgress":"In progress","sidebar.detail.todo.pending":"Not started","sidebar.detail.folds":"Phases","sidebar.detail.empty":"No more details yet","sidebar.action.open":"Open session","sidebar.action.fix":"Fix in new session","sidebar.action.dispatch":"Send to this session…","sidebar.action.dispatchPlaceholder":"Describe the task in one line","sidebar.action.dispatchSend":"Send","sidebar.action.dispatchCancel":"Cancel","sidebar.action.working":"Sending…","sidebar.action.failed":"Not sent: {message}","sidebar.nav.archived":"This session is archived and cannot be opened","sidebar.nav.missing":"This session was deleted or is unavailable","sidebar.nav.failed":"Could not open this session","sidebar.project.unassigned":"No project","sidebar.error.generic":"Try again later","sidebar.error.stateUnreadable":"This project's data file can't be read; nothing was saved so it isn't overwritten","sidebar.error.stateNewer":"This project's data was saved by a newer version of this plugin; update it first. Nothing was saved","sidebar.error.rulesUnreadable":"The rules file has an error; rules stay unchanged until it's fixed","sidebar.error.historyIncomplete":"The rules history no longer reaches that version, so it can't be restored","session.untitled":"Session {id}","sidebar.background.label":"Background","project.sessions.one":"{n} session","project.sessions.other":"{n} sessions","board.need":"Needs you ({n})","board.remindLog":"Slate reminders ({n})","board.remindLog.sub":"{e} for you · {u} waiting on the model","board.remindLog.done":"Handled {n}","board.remindLog.ack":"Got it","board.remindLog.expand":"Details","board.remindLog.collapse":"Hide","board.remindLog.nth":"Reminder {n}","board.remindLog.off":"Model reminders are off; problems show only on the board (Settings › Reminder level).","board.remindLog.away":"Since you left ({time})","board.remindLog.earlier":"Earlier","board.done":"Recently done {n}","remind.kind.failing":"Tests not passing","remind.kind.stale":"Not retested after changes","remind.kind.gap":"No tests run","remind.kind.loop":"Retrying over and over","remind.kind.conflict":"Same file, several sessions","remind.kind.regress":"Tests failing again","remind.kind.relay":"Time to write a hand-off","remind.kind.recon":"Time to tick the checklist","remind.rowPrefix":"Slate · ","remind.escalated":"No response, handed to you","remind.off":"Reminders are off","remind.takenOverBy":"Taken over by \"{title}\"","remind.delivery.queued":"Queued","remind.delivery.delivered":"Delivered","remind.delivery.board":"Board only","remind.delivery.sent":"Sent to \"{title}\"","remind.delivery.spawned":"New session \"{title}\"","remind.delivery.expired":"No longer applies","remind.response.pending":"Waiting","remind.response.none":"Model didn't respond","remind.response.escalated":"Reminded {n}×, no response → handed to you","remind.response.replied":"You replied in the session","remind.response.acknowledged":"Marked as seen","remind.tag.handed":"For you","remind.tag.waiting":"Waiting on model","remind.tag.handled":"Handled","remind.tag.acked":"Marked as seen · {time}","remind.tag.replied":"You replied in the session · {time}","remind.lookPlease":"take a look","remind.otherSession":"another session","remind.wait.stale":"Model reminded, waiting for it to rerun","remind.wait.staleBare":"Model reminded, waiting for it to rerun the tests","remind.wait.gap":"Model reminded, waiting for it to run a test or build","remind.wait.loop":"Model reminded, waiting for it to stop and try another way","remind.wait.conflict":"Model reminded, waiting for it to check the changes in \"{other}\"","remind.wait.regress":"Model reminded, waiting for it to find out why {runner} fails","remind.wait.failing":"Model reminded, waiting for it to fix and rerun","remind.wait.relay":"Model reminded, waiting for it to write a hand-off","remind.wait.recon":"Model reminded, waiting for it to tick finished items in {file}","remind.lead.stale":"Reminded {n}×, model didn't rerun →","remind.lead.gap":"Reminded {n}×, model didn't run a check →","remind.lead.loop":"Reminded {n}×, model still retrying {runner} →","remind.lead.conflict":"Reminded {n}×, model still editing {file} →","remind.lead.regress":"Reminded {n}×, model didn't look into it →","remind.lead.failing":"Reminded {n}×, still not fixed →","remind.lead.relay":"Reminded {n}×, no hand-off yet →","remind.lead.recon":"Reminded {n}×, nothing ticked →","remind.ask.stale":"ask it to rerun {cmd}","remind.ask.staleBare":"ask it to rerun the tests","remind.ask.gap":"ask it to run a test or build","remind.ask.loop":"ask it to stop and rethink","remind.ask.conflict":"ask it to check the changes in \"{other}\" first","remind.ask.regress":"ask it whether this session broke it","remind.ask.failing":"ask it to fix it and rerun {runner}","remind.ask.relay":"ask it to write a hand-off","remind.ask.recon":"ask it to tick finished items","remind.when.stale":"the model reruns this command","remind.when.staleBare":"the model reruns the tests","remind.when.gap":"the model runs a test or build","remind.when.loop":"the model stops retrying or {runner} passes","remind.when.conflict":"the model stops editing {file} or the other session leaves it for 30 min","remind.when.regress":"{runner} passes here again","remind.when.failing":"{runner} passes here again","remind.when.relay":"the model writes a hand-off or the context folds","remind.when.recon":"the model edits {file}","remind.hint.waiting":"Clears once {when}; a reply from you in that session, or Got it, also clears it","remind.hint.handed":"Clears once {when}, or when you reply in that session","remind.hint.inbox":"Clears once {when}, or when you reply in the session","remind.response.rerun-pass":"Rerun, passed ✓","remind.response.rerun-fail":"Rerun, failed","remind.response.check-pass":"Checked, passed ✓","remind.response.check-fail":"Checked, failed","remind.response.fixed":"Fixed, passed ✓","remind.response.model-replied":"Model replied without rerunning","remind.response.stopped":"Stopped","remind.response.handoff":"Hand-off written ✓","remind.response.ticked":"Ticked ✓","remind.response.lapsed":"No longer applies","remind.envOverride":"Overridden by the DSH_SLATE_REMINDERS environment variable","remind.kind.other":"Reminder","remind.delivery.sentBare":"Sent to that session","remind.delivery.spawnedBare":"New session started","checklist.barLabel":"Checklist {a} / {b} done","checklist.expandAll":"Show all","checklist.collapse":"Collapse","checklist.truncated":"Showing the first 2000 items","checklist.loadFailed":"Couldn't load the checklist","checklist.next":"Next","checklist.dispatched":"Dispatched","checklist.item.done":"done","checklist.item.open":"open","checklist.gap.allDone":"All {n} items done","checklist.gap.beforeDone":"First {n} items done","checklist.gap.before":"{n} more above","checklist.gap.after":"{n} more below","checklist.gap.afterOpen":"{n} more to do","checklist.editHere":"Edit in this session","checklist.editHere.text":"About this item in {file}: \"{text}\" — ","checklist.editHere.busy":"The message box is busy; try again in a moment.","checklist.dispatch.open":"New session","checklist.dispatch.label":"First message of the new session (editable)","checklist.dispatch.brief":"Finish item {n} in {file}: \"{text}\". Run the relevant checks when done, then check this item.","checklist.dispatch.send":"Dispatch","checklist.dispatch.cancel":"Cancel","checklist.hint.nofile":"No checklist found (looked for MAINTENANCE.md, PROGRESS.md and SPEC.md in the project root and docs/)","checklist.hint.nobox":"{file} has no checkboxes (only `- [ ]` / `- [x]` count)","checklist.hint.nosection":"{file} › \"{section}\" has no checkboxes","checklist.hint.create":"Ask the model to create PROGRESS.md","checklist.hint.organize":"Ask the model to make a checklist","checklist.hint.specify":"Choose file","checklist.hint.respecify":"Choose again","checklist.hint.off":"Don't show again","checklist.ask.prompted":"Sent to this session","checklist.ask.queued":"This session is busy; queued for when it stops","checklist.ask.board":"This session is busy. Try again when it stops","checklist.ask.spawned":"Started a new session for it","checklist.source.file":"File (path in the project)","checklist.source.section":"Section heading (optional)","checklist.source.save":"Save","checklist.source.cancel":"Cancel","checklist.source.clear":"Use the default lookup","checklist.error.conflict":"Changed in another window. Refresh and try again","checklist.error.invalidFile":"Only an existing .md file in the project root or docs/ works","checklist.error.changed":"The checklist changed. Refresh and try again","away.title":"You were away {time}","away.done":"{n} done","away.verified":" ({k} verified)","away.failing":"✕ {n} failing","away.errors":"! {n} errors","away.waiting":"{n} waiting for you","away.checklist":"Checklist","away.reminders":"{n} reminders","away.unanswered":" ({u} model didn't respond)","away.close":"Got it","sidebar.empty.current":"Nothing running in this project","settings.remindNotLoaded":"Reminders are not loaded; changes take effect after DSH restarts.","inbox.approval":"Waiting for approval: {tool}","inbox.allowOnce":"Allow once","inbox.reject":"Reject","inbox.submit":"Submit","inbox.skip":"Skip","inbox.openToAnswer":"Open session to answer","inbox.working":"Working…","inbox.noEffect":"That did not take effect. Open the session to handle it.","inbox.more":"Show more","inbox.resume":"Resume","inbox.resumed":"Sent. The session will pick up where it stopped.","inbox.resumeElsewhere":"This session is running in another DSH window","inbox.takeover":"Start a new session to take over","inbox.reminded.one":"reminded {n} time","inbox.reminded.other":"reminded {n} times","sidebar.action.fixHere":"Fix in this session","inbox.handleHere":"Handle in this session","sidebar.fix.ctxHigh":"Context {pct}%, a new session is better","sidebar.fix.running":"The session is running; it can take this once it stops","sidebar.fix.sent":"Sent","sidebar.fix.previewHead":"Sent as you to {target}, which then opens","sidebar.fix.previewTarget":"this session","sidebar.fix.previewLoading":"Preparing…","sidebar.row.openHint":"Open ↗","inbox.failing.title":"Failing","inbox.failing.what":"The last check failed and has not passed since","inbox.error.title":"Error","inbox.error.what":"The session stopped on an error and the model did not go on","inbox.failing.nth":"failure {n} this turn","inbox.failing.remindedShort":"Model reminded {n} times, not fixed","inbox.hint.failingHanded":"The model was reminded {n} times{times} and ended without fixing it, so it is yours now. ","inbox.hint.times":" ({times})","inbox.hint.failingOff":"Model reminders are off, so this comes straight to you. ","inbox.hint.failingDirect":"Slate could not remind the model first, so this comes straight to you. ","inbox.hint.failingWhen":"It goes away when the command passes, or when this session starts its next turn; if it is a false alarm, press Got it","inbox.hint.error":"The session stopped on an error and the model has stopped, so Slate could not remind it first and this comes straight to you. It goes away when this session starts its next turn; if nothing needs doing, press Got it","inbox.hint.both":"Both go away when the command passes, {when}, or you reply in the session; Got it clears both","inbox.detailRemind":"Slate reminders","inbox.detailRemindFailing":"{kind} · model reminded {n} times{times}, not fixed → yours now","away.minutes.one":"{n} minute","away.minutes.other":"{n} minutes","away.hours.one":"{n} hour","away.hours.other":"{n} hours","away.days.one":"{n} day","away.days.other":"{n} days","project.mode.label":"Project mode","project.mode.general":"General task","project.mode.code":"Code project","project.mode.auto":"Auto","project.mode.autoTag":"{mode} (auto)","project.mode.switchToGeneral":"Switch to general task","project.mode.switchToCode":"Switch to code project","project.mode.resetAuto":"Reset to auto","project.mode.generalHint":"Code-check reminders are off in general task mode","remind.wrong":"This is wrong","remind.wrong.title":"What was wrong?","remind.wrong.reason.notCode":"Not a code change","remind.wrong.reason.isCheck":"This command is a check","remind.wrong.reason.expectedFail":"Failure was expected","remind.wrong.reason.notSame":"Not the same issue","remind.wrong.reason.wrongMode":"Not a code-testing project","remind.wrong.reason.other":"Other","remind.wrong.notePlaceholder":"Add a short note (optional)","remind.wrong.submit":"Send feedback","remind.wrong.cancel":"Cancel","remind.wrong.quickTitle":"Also add a rule (applies right away)","remind.wrong.applied":"Recorded and applied","remind.wrong.recorded":"Recorded","project.rules.btn":"Rules ({n})","project.rules.suggestions":"{n} suggested","project.rules.empty":"No custom rules for this project yet","project.rules.activeTitle":"Active rules","project.rules.suggestionsTitle":"Suggested rules","project.rules.adopt":"Apply","project.rules.dismiss":"Dismiss","project.rules.undo":"Undo","project.rules.restore":"Restore","project.rules.disabled":"Disabled","project.rules.source.user":"Manual","project.rules.source.learned":"Learned","project.rules.source.repo":"Repo","project.rules.fileError":"The project rules file has an error; using the previous version. Rules stay unchanged until the file is fixed","project.rules.type.pathClass":"Treat {glob} as {cls}","project.rules.type.pathClass.ignore":"Edits to {glob} won't trigger test reminders","project.rules.type.pathClass.doc":"Treat {glob} as docs/non-code (no test reminders)","project.rules.type.pathClass.code":"Treat {glob} as code (require checks after edits)","project.rules.type.verifyCommand":"Treat {cmd} as {tier}","project.rules.type.verifyCommand.A":"Running {cmd} counts as a full check","project.rules.type.verifyCommand.B":"Running {cmd} counts as a script check","project.rules.type.verifyCommand.none":"Running {cmd} doesn't count as a test check","project.rules.type.probeCommand":"Treat {cmd} as a read-only probe (failures ignored)","project.rules.type.runnerCoverage":"{runner} only covers changes in {covers}","project.rules.type.fileDependency":"Changes to {from} require rerunning {readBy}","project.rules.type.projectMode":"Treat this project as {mode}","project.rules.type.projectMode.general":"Treat this project as general tasks (no code-test reminders)","project.rules.type.projectMode.code":"Treat this project as a code project (enable code-test reminders)","project.rules.class.code":"code","project.rules.class.doc":"non-code","project.rules.class.ignore":"ignore","project.rules.tier.A":"tier A","project.rules.tier.B":"tier B","project.rules.tier.none":"not a check","settings.learn.title":"Rule learning","settings.learn.hint":"Off by default; when off, no model calls are made. When enabled, uses the DSH default model outside sessions to organize past reminders and your feedback, mainly to cut false alarms without changing in-session requests or exceeding the token caps below.","settings.learn.enabled":"Enable rule learning","settings.learn.model":"Model","settings.learn.modelDefault":"Follow DSH default ({model})","settings.learn.modelNone":"No default model selected","settings.learn.pill.decision":"Active: Decision model (recommended)","settings.learn.pill.default":"Active: DSH default (thinking off)","settings.learn.pill.forced":"Active: DSH default (forced reasoning)","settings.learn.pill.custom":"Active: Custom decision model","settings.learn.recBanner":"Detected decision model {model} (millisecond classification, no long-thinking cutoff)","settings.learn.useRec":"Use recommended","settings.learn.optDecision.title":"Use decision model automatically","settings.learn.optDecision.badge":"Recommended","settings.learn.optDecision.desc":"Closed-set classification + confidence routing, minimal overhead","settings.learn.optDefault.title":"Follow DSH default model","settings.learn.optDefault.badge":"Thinking off","settings.learn.optDefault.sub":"DSH default model (thinking disabled automatically)","settings.learn.optDefault.desc":"Zero extra setup; requests thinking disabled automatically","settings.learn.none.title":"Follow DSH default model","settings.learn.none.sub":"Requests thinking disabled by default to reduce latency and cutoffs","settings.learn.none.badge":"Thinking off","settings.learn.none.hint":"No decision model was auto-detected in DSH; reusing the DSH default model with zero setup. For faster, cutoff-free classification, let DSH help configure one or enter it manually:","settings.learn.forced.title":"Follow DSH default model","settings.learn.forced.sub":"Requests the lowest available reasoning level","settings.learn.forced.badge":"Thinking cannot be disabled","settings.learn.forced.warn":"The current DSH default model does not offer a thinking-off level, so runs may take longer. Slate enables a 120s timeout and batch budget guard; configuring a decision model (or a non-reasoning default) is recommended:","settings.learn.askDsh":"Let DSH set up a decision model","settings.learn.askDshHint":"Opened a guided DSH session (never reads or writes your raw keys). Returning to this page will re-detect automatically.","settings.learn.askDshUnavailable":"Guided session dispatch is unavailable here. Copy the prompt below to start manually, or use Manual setup.","settings.learn.assist.title":"Let DSH set up a decision model","settings.learn.assist.intro":"Opens a new session in the chosen workspace using the chosen model and sends the setup prompt below (never reads or writes raw keys). Returning here re-detects automatically.","settings.learn.assist.loading":"Loading workspaces and available models…","settings.learn.assist.workspace":"Workspace for the new session","settings.learn.assist.workspaceDefault":"{name} (default)","settings.learn.assist.workspaceFallback":"Default workspace","settings.learn.assist.model":"Model for this session","settings.learn.assist.modelDefault":"{name} (current default)","settings.learn.assist.promptLabel":"Setup prompt preview","settings.learn.assist.start":"Start session & send","settings.learn.assist.opening":"Opening session…","settings.learn.assist.close":"Cancel","settings.learn.assist.copy":"Copy prompt","settings.learn.assist.copied":"Setup prompt copied. Paste it into any DSH session to start; returning here will re-detect automatically.","settings.learn.assist.copyFailed":"Could not copy prompt; select and copy the preview text above.","settings.learn.assist.failed":"Could not start guided session: {reason}. Click \"Copy prompt\" to start it manually.","settings.learn.assist.unavailable":"Automatic session creation is unavailable here. Click \"Copy prompt\" and paste it into any DSH session.","settings.learn.manualOpen":"Manual setup ▸","settings.learn.manualClose":"Hide manual setup ▾","settings.learn.rescan":"Re-detect","settings.learn.rescanning":"Detecting…","settings.learn.rescanFound":"Detected decision model {model}","settings.learn.rescanNone":"No decision model detected; continuing with DSH default model","settings.learn.manual.title":"Custom decision model (OpenAI-compatible)","settings.learn.manual.hint":"Leave blank to keep using DSH default model","settings.learn.manual.baseUrl":"Base URL","settings.learn.manual.model":"Model ID","settings.learn.manual.apiKey":"API Key or env var name (stored locally, never logged)","settings.learn.manual.apiKeyPlaceholder":"Enter API Key or env var name, e.g. DECISION_API_KEY","settings.learn.manual.savedKeyPlaceholder":"Key saved (leave blank to keep current)","settings.learn.manual.testHint":"Runs one classification check before enabling","settings.learn.manual.test":"Test connection","settings.learn.manual.testing":"Testing…","settings.learn.manual.testOk":"✓ Connected ({ms}ms, closed-set classification ready)","settings.learn.manual.testOkProb":"✓ Connected ({ms}ms, closed-set + calibrated confidence ready)","settings.learn.manual.testFail":"Connection test failed: {message}","settings.learn.manual.saveEnable":"Test & enable","settings.learn.decisionModeLine":"Mode: Decision model closed-set classification (fast, no thinking cutoff)","settings.learn.lastRunDecision":"Last run {time} · {sec}s · {n} classifications","settings.learn.fallbackNotice":"Decision model was unavailable; fell back to DSH default model (thinking off) for this run","settings.learn.confidence":"{pct}% confidence","settings.learn.frequency":"Frequency","settings.learn.freq.daily":"Daily","settings.learn.freq.3days":"Every 3 days","settings.learn.freq.weekly":"Weekly","settings.learn.freq.manual":"Manual only","settings.learn.caps":"Per run: {in} in · {out} out · {month} tokens/month","settings.learn.lastRun":"Last run {time} · {in} in / {out} out tokens","settings.learn.neverRun":"Not run yet","settings.learn.monthUsed":"This month: {used} / {month} tokens","settings.learn.runNow":"Run now","settings.learn.running":"Running…","settings.learn.runDone":"Done: {applied} applied · {suggestions} suggested · {watching} watching","settings.learn.runPartial":"Partially organized ({applied} applied · {suggestions} suggested · {watching} watching); reached the per-run limit, remaining items will continue next time","settings.learn.runFailed":"Run did not finish: {message}","settings.learn.err.MAX_TOKENS":"Model output was cut off at the output limit (a reasoning/thinking model may spend the limit on thinking; switch to a non-reasoning model in DSH default model settings, or raise the per-run output limit in the plugin config file)","settings.learn.err.TIMEOUT":"Model request timed out; please try again later","settings.learn.err.BAD_JSON":"Model response could not be parsed as valid rule output","settings.learn.err.ABORTED":"This run was cancelled","settings.learn.err.NO_MODEL":"No default model is selected; choose one in DSH first","settings.learn.err.NO_SERVICE":"Model service is unavailable; check your DSH model settings","settings.learn.err.MONTHLY_CAP":"Monthly learning limit reached","settings.learn.err.TOKEN_CAP":"Per-run learning limit reached","settings.learn.err.INSECURE_URL":"The decision model address must start with https (plain http only works for this computer)","settings.learn.err.LLM_FAILED":"Model call failed; check your model setup or network and try again","settings.learn.disableApplied":"Pause learned rules for now (kept)","settings.learn.learnedHeader":"What Slate learned","settings.learn.scopeGlobal":"Global","settings.learn.confirmTitle":"Needs your confirmation","settings.learn.activeTitle":"Remembered rules","settings.learn.remember":"Remember","settings.learn.skip":"Skip","settings.learn.techDetails":"Details ▸","settings.learn.hideDetails":"Hide details ▾","settings.learn.detailLine":"Scope: {scope} · Rule: {expr}","settings.learn.target.files":"these files","settings.learn.target.folder":"the {name} folder","settings.learn.target.ext":"{ext} files","settings.learn.target.dirExt":"{ext} files in {dir}","settings.learn.plain.pathClass.ignore.project":"Don't remind me to run tests when editing {target} in {scope}","settings.learn.plain.pathClass.ignore.global":"Don't remind me to run tests when editing {target} in any project","settings.learn.plain.pathClass.doc.project":"Don't treat edits to {target} in {scope} as code changes","settings.learn.plain.pathClass.doc.global":"Don't treat edits to {target} in any project as code changes","settings.learn.plain.pathClass.code.project":"Treat edits to {target} in {scope} as code (remind to run tests)","settings.learn.plain.pathClass.code.global":"Treat edits to {target} in any project as code (remind to run tests)","settings.learn.plain.verifyCommand.A.project":"Running {cmd} in {scope} counts as a full test check","settings.learn.plain.verifyCommand.A.global":"Running {cmd} in any project counts as a full test check","settings.learn.plain.verifyCommand.B.project":"Running {cmd} in {scope} counts as a script check","settings.learn.plain.verifyCommand.B.global":"Running {cmd} in any project counts as a script check","settings.learn.plain.verifyCommand.none.project":"Running {cmd} in {scope} doesn't count as running tests","settings.learn.plain.verifyCommand.none.global":"Running {cmd} in any project doesn't count as running tests","settings.learn.plain.probeCommand.project":"Treat {cmd} in {scope} as read-only (ignore failures)","settings.learn.plain.probeCommand.global":"Treat {cmd} in any project as read-only (ignore failures)","settings.learn.plain.runnerCoverage.project":"In {scope}, {runner} only checks changes in {target}","settings.learn.plain.runnerCoverage.global":"In any project, {runner} only checks changes in {target}","settings.learn.plain.fileDependency.project":"In {scope}, rerun {readBy} after editing {target}","settings.learn.plain.fileDependency.global":"In any project, rerun {readBy} after editing {target}","settings.learn.plain.projectMode.code":"Treat {scope} as a code project (remind to run tests after code edits)","settings.learn.plain.projectMode.general":"Treat {scope} as a general task project (no code-test reminders)","settings.learn.summary":"Remembered {applied} · to confirm {suggestions} · watching {watching}","settings.learn.bugs":"For developers: {n}","settings.learn.copyBugs":"Copy","settings.learn.copied":"Copied","settings.learn.mem0Note":"Note: installed Mem0 does not advertise excluding learning requests","settings.learn.empty":"No learned rules yet"};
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

const name = 'dsh-slate';
const inject = [
  'sidebarRightTabs',
  'sidebarRight',
  'slots',
  'layout',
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
  // Passive watchers see the same updates but never open or keep the stream (away tracker).
  const watchers = new Set();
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
    for (const fn of [...listeners, ...watchers]) {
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
    /** Watch state changes without opening the stream (only while someone else subscribes). */
    watch(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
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

/**
 * M11 (§2.13): tracks this window's visibility in `localStorage('dsh-slate:away')` (helpers in
 * src/away.js) and publishes the last absence. One per window; the sidebar reads it.
 */
function createAwayTracker({ clientId, getSnapshot, subscribeSnapshot }) {
  const listeners = new Set();
  let started = false;
  let heartbeat = null;
  const read = () => {
    try {
      return awayParse(typeof localStorage !== 'undefined' ? localStorage.getItem(AWAY_STORAGE_KEY) : null);
    } catch {
      return awayParse(null);
    }
  };
  let state = read();
  const notify = () => {
    for (const fn of [...listeners]) {
      try {
        fn();
      } catch {
        // Isolate subscriber errors.
      }
    }
  };
  const write = (next) => {
    const before = JSON.stringify(state.last);
    state = next;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(AWAY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage may be unavailable; the summary simply does not show.
    }
    if (JSON.stringify(next.last) !== before) notify();
  };
  const hidden = () => typeof document !== 'undefined' && Boolean(document.hidden);
  const onHidden = () => write(awayOnHidden(read(), { clientId, now: Date.now(), checklist: awayChecklistCounts(getSnapshot()) }));
  // The snapshot this window held when it came back is stale; later ones give each project's
  // checklist count after coming back, as each checklist loads.
  let backFrom;
  const onVisible = () => {
    const { state: next, returned } = awayOnVisible(read(), { clientId, now: Date.now() });
    if (returned) backFrom = getSnapshot();
    write(next);
  };
  // user 2026-12-01: the user's first action after coming back hides the banner, like ✕.
  const onSnapshot = () => {
    const snap = getSnapshot();
    if (!snap) return;
    const current = read();
    if (awayUserActed(current.last, snap)) {
      write(awayDismiss(current));
      return;
    }
    // Per project, until every project counted when you left is known (a fresh Host start
    // sends snapshots before the checklists load).
    if (snap === backFrom || !current.last || current.last.dismissed || !awayPendingBack(current.last).length) return;
    const next = awayOnBackSnapshot(current, snap);
    if (next !== current) write(next);
  };
  let offSnapshot = null;
  const onVisibility = () => (hidden() ? onHidden() : onVisible());
  const onStorage = (e) => {
    if (e && e.key !== AWAY_STORAGE_KEY) return;
    const before = JSON.stringify(state.last);
    state = read();
    if (JSON.stringify(state.last) !== before) notify();
  };
  const start = () => {
    if (started || typeof document === 'undefined') return;
    started = true;
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', onHidden);
      window.addEventListener('storage', onStorage);
    }
    if (typeof subscribeSnapshot === 'function') offSnapshot = subscribeSnapshot(onSnapshot);
    heartbeat = setInterval(() => {
      if (!hidden()) write(awayHeartbeat(read(), { clientId, now: Date.now() }));
    }, AWAY_HEARTBEAT_MS);
    onVisibility();
  };
  const stop = () => {
    if (!started) return;
    started = false;
    document.removeEventListener('visibilitychange', onVisibility);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', onHidden);
      window.removeEventListener('storage', onStorage);
    }
    if (heartbeat !== null) clearInterval(heartbeat);
    heartbeat = null;
    if (offSnapshot) offSnapshot();
    offSnapshot = null;
  };
  return {
    start,
    stop,
    getLast: () => state.last,
    dismiss: () => write(awayDismiss(read())),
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
    reportWrongReminder: (payload) => callRpc('reportWrongReminder', payload),
    getQuickRules: (payload) => callRpc('getQuickRules', payload),
    applyQuickRule: (payload) => callRpc('applyQuickRule', payload),
    getRules: (payload) => callRpc('getRules', payload || {}),
    revokeRule: (payload) => callRpc('revokeRule', payload),
    restoreRule: (payload) => callRpc('restoreRule', payload),
    revertRules: (payload) => callRpc('revertRules', payload),
    acceptSuggestion: (payload) => callRpc('acceptSuggestion', payload),
    dismissSuggestion: (payload) => callRpc('dismissSuggestion', payload),
    learnNow: (payload) => callRpc('learnNow', payload || {}),
    getLearnState: (payload) => callRpc('getLearnState', payload || {}),
    detectLearnModels: (payload) => callRpc('detectLearnModels', payload || {}),
    testDecisionModel: (payload) => callRpc('testDecisionModel', payload || {}),
    prepareDecisionAssist: (payload) => callRpc('prepareDecisionAssist', payload || {}),
    assistDecisionModelSetup: (payload) => callRpc('assistDecisionModelSetup', payload || {}),
  };
}

/**
 * "Projects" tab (M3, SPEC §4.2–§4.7). The body lives in `src/ui/sidebar.js`
 * (`SlateSidebar`); this wrapper keeps the M1 props contract and the first-open width
 * request (never overriding a width the user dragged).
 */
function App(props) {
  const { useTabInfo, feed, requestWidth, getLocale, subscribeLocale } = props;
  const { sidebar, panel, tab } = useTabInfo();
  const [locale, setLocaleState] = useState(() => (getLocale ? getLocale() : 'zh'));

  useEffect(() => {
    if (!subscribeLocale || !getLocale) return undefined;
    setLocaleState(getLocale());
    return subscribeLocale((next) => setLocaleState(next));
  }, [getLocale, subscribeLocale]);

  const t = useMemo(() => SLATE_I18N.createTranslator(locale), [locale]);
  const feedState = useFeedState(feed);

  useEffect(() => {
    if (
      !tab.visible ||
      !sidebar.expanded ||
      sidebar.fullscreen ||
      panel.isFloating ||
      panel.isSoleDockedPane === false
    ) {
      return undefined;
    }
    return requestWidth(INITIAL_RIGHTBAR_WIDTH);
  }, [tab.visible, sidebar.expanded, sidebar.fullscreen, panel.isFloating, panel.isSoleDockedPane, requestWidth]);

  return h(SlateSidebar, {
    t,
    locale,
    feed,
    feedState,
    callRpc: props.callRpc,
    api: props.api,
    openSession: props.openSession,
    sessionId: props.sessionId,
    useSessions: props.useSessions,
    useWorkspaces: props.useWorkspaces,
    uiSessionHolder: props.uiSessionHolder,
    away: props.away,
    // §2.12.4 (user 2026-12-02): this session's composer, from the session-scoped tab slot.
    inputActions: props.inputActions || null,
  });
}

function TabTitle({ getLocale, subscribeLocale }) {
  const [locale, setLocaleState] = useState(() => (getLocale ? getLocale() : 'zh'));
  useEffect(() => {
    if (!subscribeLocale || !getLocale) return undefined;
    setLocaleState(getLocale());
    return subscribeLocale((next) => setLocaleState(next));
  }, [getLocale, subscribeLocale]);

  const title = useMemo(() => SLATE_I18N.createTranslator(locale)('app.title'), [locale]);
  const icons = [
    ['light', typeof ICON_LIGHT_DATA_URL === 'string' ? ICON_LIGHT_DATA_URL : ''],
    ['dark', typeof ICON_DARK_DATA_URL === 'string' ? ICON_DARK_DATA_URL : ''],
  ];

  // M4: the 18px monochrome S1 glyph (SPEC §4.10); the PNG data URLs remain as a fallback.
  const glyph = typeof SLATE_M4 === 'object' && SLATE_M4?.SlateGlyph ? h(SLATE_M4.SlateGlyph, { className: 'slate-tab-glyph' }) : null;
  return h(
    'span',
    { className: 'sl-tab-title' },
    glyph ||
      icons.map(([variant, src]) =>
        src
          ? h('img', {
              key: variant,
              className: `sl-tab-icon sl-tab-icon-${variant}`,
              src,
              alt: '',
              'aria-hidden': 'true',
              width: 16,
              height: 16,
            })
          : null
      ),
    h('span', null, title)
  );
}


function apply(ctx) {
  ctx.effect(() => {
    const style = document.createElement('style');
    style.dataset.dshSlateStyles = 'true';
    style.textContent = typeof STYLE_CSS === 'string' ? STYLE_CSS : '';
    document.head.appendChild(style);
    return () => style.remove();
  }, 'dsh-slate: sidebar styles');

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

  // Cross-session navigation that keeps the Slate tab open in the target session (FR-12).
  let pendingNav = null;
  let retryTimer = null;

  const stopRetryTimer = () => {
    if (retryTimer !== null) {
      clearInterval(retryTimer);
      retryTimer = null;
    }
  };

  const reconcileNavigation = () => {
    if (!pendingNav) return;
    if (Date.now() > pendingNav.deadline) {
      pendingNav = null;
      stopRetryTimer();
      return;
    }
    const targetId = pendingNav.sessionId;
    const mountedId = ctx.sidebarRight?.mounted?.getSnapshot?.();
    if (mountedId !== targetId) return;

    const tabs = ctx.sidebarRight?.tabsIn?.(targetId) || [];
    const hasSlateTab = tabs.some((t) => t.kind === TYPE_ID);
    if (!pendingNav.calledOnMounted) {
      pendingNav.calledOnMounted = true;
      ctx.sidebarRight?.openTabIn?.(targetId, TYPE_ID);
      return;
    }
    if (!hasSlateTab) {
      ctx.sidebarRight?.openTabIn?.(targetId, TYPE_ID);
      return;
    }
    if (!pendingNav.confirmedWithTabs) {
      pendingNav.confirmedWithTabs = true;
      ctx.sidebarRight?.openTabIn?.(targetId, TYPE_ID);
      return;
    }
    pendingNav = null;
    stopRetryTimer();
  };

  ctx.effect(() => {
    const unsubMounted = ctx.sidebarRight?.mounted?.subscribe?.(reconcileNavigation);
    const unsubTabs = ctx.sidebarRight?.openTabs?.subscribe?.(reconcileNavigation);
    return () => {
      pendingNav = null;
      stopRetryTimer();
      unsubMounted?.();
      unsubTabs?.();
    };
  }, 'dsh-slate: cross-session sidebar persistence');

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
    pendingNav = {
      sessionId: targetSessionId,
      deadline: Date.now() + 8000,
      calledOnMounted: false,
      confirmedWithTabs: false,
    };
    try {
      ctx.uiWorkspace.openSession(targetSessionId);
    } catch {
      pendingNav = null;
      stopRetryTimer();
      return;
    }
    reconcileNavigation();
    stopRetryTimer();
    retryTimer = setInterval(reconcileNavigation, 60);
  };

  // First-open width request only; never overrides a width the user dragged.
  const requestWidth = (width) => {
    if (typeof ctx.layout?.requestRightbarWidth === 'function') {
      const handle = ctx.layout.requestRightbarWidth(width);
      return () => handle?.dispose?.();
    }
    if (!initialWidthApplied) {
      initialWidthApplied = true;
      ctx.layout?.panels?.setRightbar?.(width);
    }
    return undefined;
  };

  const feed = createSnapshotFeed({ callRpc, isLiveHttp });

  // M11: optional `uiSession` for in-place approval / answer (§4.2.4, src/inbox.js).
  const uiSessionHolder = createUiSessionHolder();
  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject(['uiSession'], (c) => {
        uiSessionHolder.set(c.uiSession);
        if (typeof c.effect === 'function') c.effect(() => () => uiSessionHolder.set(null), 'dsh-slate: uiSession for the inbox');
      });
    } catch {
      // No uiSession on this host: the inbox jumps to the session instead.
    }
  }

  // M11: come-back summary (§2.13).
  const away = createAwayTracker({ clientId: feed.clientId, getSnapshot: () => feed.getState().snapshot, subscribeSnapshot: (fn) => feed.watch(fn) });
  ctx.effect(() => {
    away.start();
    return () => away.stop();
  }, 'dsh-slate: away tracking');

  ctx.effect(
    () =>
      ctx.sidebarRightTabs.register({
        id: TYPE_ID,
        kind: TYPE_ID,
        title: () => SLATE_I18N.createTranslator(getLocale())('app.title'),
        keepMounted: true,
        guide: [
          {
            id: 'overview',
            order: 10,
            title: () => SLATE_I18N.createTranslator(getLocale())('app.title'),
            description: () => SLATE_I18N.createTranslator(getLocale())('app.description'),
          },
        ],
      }),
    'dsh-slate: sidebarRightTab registration'
  );

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: TYPE_ID,
            inject: () => ({
              feed,
              callRpc,
              api,
              openSession,
              requestWidth,
              isLiveHttp,
              getLocale,
              subscribeLocale,
              uiSessionHolder,
              away,
            }),
          },
          App
        )
      ),
    'dsh-slate: sidebar right pane tab body'
  );

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab.title', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab.title',
            key: TYPE_ID,
            inject: () => ({
              getLocale,
              subscribeLocale,
            }),
          },
          TabTitle
        )
      ),
    'dsh-slate: sidebar right pane tab title'
  );

  // ---- M4: Composer Dock (conversation.composer.dock, order 0) and settings page
  // (plugins.bundle.config). Both reuse the module-level `feed`: no second SSE.
  SLATE_M4.mountSlateDock(ctx, { feed, openSession, getLocale, subscribeLocale });
  SLATE_M4.mountSlateSettings(ctx, { feed, callRpc, api, openSession, getLocale, subscribeLocale });
}

module.exports = { name, inject, apply };

// ---- src/shell-command.js
/**
 * Inside double quotes `\"` normally escapes the quote. A Windows path ending in a backslash
 * (`cd "C:\proj\" && npm test`) would then swallow the rest of the line, so when `\"` is
 * followed by whitespace, the end, or a shell operator, the backslash is literal and the
 * quote closes (§2.7.3 rule 8). Only when the quoted text so far looks like a Windows path
 * (starts with a drive `C:` or already holds a `\` separator), so `"a \"b\" c"` keeps its
 * escaped quotes.
 * @param {string} text
 * @param {number} i index of the backslash
 * @param {number} quoteStart index of the opening quote
 */
function isWindowsPathQuoteEnd(text, i, quoteStart) {
  if (text[i + 1] !== '"') return false;
  const after = text[i + 2];
  if (!(after === undefined || /[\s&|;)]/.test(after))) return false;
  const inside = text.slice(quoteStart + 1, i);
  return /^[A-Za-z]:/.test(inside) || /\\[^"]/.test(inside);
}
const DIRECTORY_COMMANDS = new Set([
  'cd',
  'chdir',
  'pushd',
  'popd',
  'set-location',
  'sl',
  'push-location',
  'pop-location',
]);

const GROUP_REDIRECT_RE = /^(?:[ \t]*(?:\d*>>?&\d+|\d*>>?[ \t]*[^\s;&|()]+|&>>?[ \t]*[^\s;&|()]+|<[ \t]*[^\s;&|()]+))+/;

/**
 * Index of the `)` closing the command substitution `$(` at `i` (or of the closing backtick
 * when `text[i]` is one), quote-aware and nested; the last index when it never closes.
 */
function substitutionEnd(text, i) {
  if (text[i] === '`') {
    for (let j = i + 1; j < text.length; j++) {
      if (text[j] === '\\') j += 1;
      else if (text[j] === '`') return j;
    }
    return text.length - 1;
  }
  let depth = 1;
  let quote = '';
  for (let j = i + 1; j < text.length; j++) {
    const ch = text[j];
    if (quote) {
      if (ch === '\\' && quote === '"') j += 1;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '\\') {
      j += 1;
      continue;
    }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return text.length - 1;
}

/**
 * Read simple commands and their separator offsets. Runner analysis opens shell groups
 * after removing heredoc bodies. Display only reads leading segments at the top level.
 */
function* scanShellSegments(command, { flattenGroups = true } = {}) {
  let current = '';
  let quote = '';
  let quoteStart = -1;
  let escaped = false;
  let groups = 0;

  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      current += ch;
      if (!(quote === '"' && isWindowsPathQuoteEnd(command, i, quoteStart))) escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = '';
      else if (quote === '"' && ch === '$' && command[i + 1] === '(') {
        const end = substitutionEnd(command, i + 1);
        current += command.slice(i, end + 1);
        i = end;
        continue;
      }
      current += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      quoteStart = i;
      current += ch;
      continue;
    }
    if ((ch === '$' && command[i + 1] === '(') || ch === '`') {
      const end = substitutionEnd(command, ch === '$' ? i + 1 : i);
      current += command.slice(i, end + 1);
      i = end;
      continue;
    }
    if (!flattenGroups && ch === '#' && (i === 0 || /[ \t\n]/.test(command[i - 1]))) {
      const end = command.indexOf('\n', i);
      if (!current.trim() || end === -1) break;
      i = end - 1;
      continue;
    }
    if (!current.trim() && (ch === '(' || (ch === '{' && /\s/.test(command[i + 1] || '')))) {
      if (!flattenGroups) return;
      groups += 1;
      continue;
    }
    if (groups > 0 && (ch === ')' || (ch === '}' && !current.trim()))) {
      groups -= 1;
      if (current.trim()) yield { text: current.trim() };
      current = '';
      // Redirections of the whole group (`( … ) 2>&1`, `{ …; } > log`) are not a command.
      const tail = command.slice(i + 1).match(GROUP_REDIRECT_RE);
      if (tail) i += tail[0].length;
      continue;
    }
    if (ch === '\n' || ch === ';' || ch === '|' || (ch === '&' && command[i + 1] === '&')) {
      const repeated = (ch === '&' || ch === '|') && command[i + 1] === ch;
      const nextStart = i + (repeated ? 2 : 1);
      if (current.trim()) yield { text: current.trim(), separator: command.slice(i, nextStart), nextStart };
      i = nextStart - 1;
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) yield { text: current.trim() };
}
function tokenizeSegment(segment) {
  const tokens = [];
  let current = '';
  let quote = '';
  let quoteStart = -1;
  let escaped = false;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      if (quote === '"' && isWindowsPathQuoteEnd(segment, i, quoteStart)) {
        current += ch;
        continue;
      }
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = '';
      } else if (quote === '"' && ch === '$' && segment[i + 1] === '(') {
        const end = substitutionEnd(segment, i + 1);
        current += segment.slice(i, end + 1);
        i = end;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      quoteStart = i;
      continue;
    }
    if ((ch === '$' && segment[i + 1] === '(') || ch === '`') {
      // A substitution is one word, whatever spaces or quotes it holds.
      const end = substitutionEnd(segment, ch === '$' ? i + 1 : i);
      current += segment.slice(i, end + 1);
      i = end;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    if (!current && ch === '#') {
      break;
    }
    current += ch;
  }
  if (current) tokens.push(current);
  return tokens;
}

/**
 * Keep the raw command suffix for display after sequential directory changes. The
 * caller shortens that suffix; a command made entirely of directory changes stays intact.
 */
function stripLeadingDirectoryCommands(command) {
  let next = 0;
  for (const { text, separator, nextStart } of scanShellSegments(command, { flattenGroups: false })) {
    const [exe] = tokenizeSegment(text);
    if (!DIRECTORY_COMMANDS.has(exe?.toLowerCase())) break;
    if (!separator) return command;
    if (separator === '|' || separator === '||') break;
    next = nextStart;
  }
  const rest = command.slice(next);
  return rest.trim() ? rest : command;
}

// ---- src/ui/model.js
// DSH-Slate sidebar view model (SPEC §4.2–§4.7). Pure functions only: no DOM, no React,
// no host access. Imported by unit tests as ESM and concatenated into lib/client.js by
// scripts/build.mjs (ESM syntax stripped). Every top-level name starts with `sb` or `SB_`
// so it cannot collide with other concatenated client sources.
const SB_STATES = ['error', 'approval', 'question', 'failing', 'interrupted', 'running', 'done', 'idle'];
const SB_ATTENTION = new Set(['error', 'approval', 'question', 'failing', 'interrupted']);
const SB_GLYPHS = {
  running: '◐',
  approval: '◇',
  question: '?',
  failing: '✕',
  error: '!',
  interrupted: '‖',
  done: '✓',
  idle: '·',
};
const SB_LIST_LIMIT = 30;
const SB_UNASSIGNED_KIND = 'unassigned';
/** Phase 2 gate for "save to memory" (§4.7). Phase 1 keeps the slot but never shows it. */
const SB_SAVE_TO_MEMORY_PHASE = false;
const SB_DISPATCH_PROTOCOLS = new Set(['http:', 'https:', 'dsh-app:']);
function sbStateRank(state) {
  const i = SB_STATES.indexOf(state);
  return i === -1 ? SB_STATES.length : i;
}
function sbIsAttention(state) {
  return SB_ATTENTION.has(state);
}

/** `error` / `warning` / '' — the 2px bar and glyph tone (§2.7.1). */
function sbStateTone(state) {
  if (state === 'error' || state === 'failing') return 'error';
  if (state === 'approval' || state === 'question' || state === 'interrupted') return 'warning';
  return '';
}

function toMs(iso) {
  if (typeof iso === 'number' && Number.isFinite(iso)) return iso;
  if (typeof iso !== 'string' || !iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}
function sbActivityMs(session) {
  return toMs(session?.lastActivityAt) || toMs(session?.stateAt) || 0;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Time label per §4.2: < 60 s "just now"; < 1 h "N min ago"; same day "HH:mm";
 * another day "MM-DD". Returns '' for a missing time.
 */
function sbFormatTime(t, iso, now = Date.now()) {
  const ms = toMs(iso);
  if (!ms) return '';
  const diff = Math.max(0, now - ms);
  if (diff < 60_000) return t('sidebar.time.justNow');
  if (diff < 3_600_000) return t('sidebar.time.minutesAgo', { n: Math.floor(diff / 60_000) });
  const d = new Date(ms);
  const n = new Date(now);
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  if (sameDay) return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Clock time for evidence rows (`14:02`), or `MM-DD HH:mm` on another day. */
function sbFormatClock(iso, now = Date.now()) {
  const ms = toMs(iso);
  if (!ms) return '';
  const d = new Date(ms);
  const n = new Date(now);
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  return sameDay ? hm : `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
}

/**
 * Time column of the reminder log (§4.2.1 ⑤, §4.11 #7): `HH:mm` today, `MM-DD` on another
 * day, so the column stays one line wide.
 */
function sbFormatLogTime(iso, now = Date.now()) {
  const ms = toMs(iso);
  if (!ms) return '';
  const d = new Date(ms);
  const n = new Date(now);
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  return sameDay ? `${pad2(d.getHours())}:${pad2(d.getMinutes())}` : `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** "Updated" time: the newer of `reconciledAt` and `eventAt` (§4.2). */
function sbSnapshotUpdatedAt(snapshot) {
  const a = toMs(snapshot?.reconciledAt);
  const b = toMs(snapshot?.eventAt);
  const m = Math.max(a, b);
  return m ? new Date(m).toISOString() : '';
}

/** Plural helper: `key.one` for n === 1, `key.other` otherwise (both locales define both). */
function sbPlural(t, key, n, vars = {}) {
  return t(`${key}.${n === 1 ? 'one' : 'other'}`, { n, ...vars });
}

/**
 * Shorten a command in the expanded Checks list using the same directory-prefix
 * rule as the snapshot's second line (§4.3).
 */
function sbCompactCommand(cmd, max = 48) {
  const s = stripLeadingDirectoryCommands(String(cmd ?? '')).replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

const MILESTONE_PREFIX = /^(?:阶段[:：]\s*|Phase:\s*)/i;

/**
 * Second line (§4.3). The host sends `line2: { kind, text }` already chosen by priority;
 * the client only adds the localized prefix. Returns `{ text, empty }`; `empty` renders
 * a tertiary `—` (an in-row empty value, not a degradation placeholder).
 */
function sbLine2(t, session) {
  const state = session?.state;
  const kind = session?.line2?.kind || '';
  const raw = typeof session?.line2?.text === 'string' ? session.line2.text.trim() : '';
  if (state === 'approval' || kind === 'approval') {
    if (raw) return { text: t('sidebar.line2.approval', { text: raw }), empty: false };
  }
  if (state === 'question' || kind === 'question') {
    return { text: raw ? t('sidebar.line2.question', { text: raw }) : t('sidebar.line2.questionBare'), empty: false };
  }
  if (state === 'error' || kind === 'error') {
    if (raw) return { text: t('sidebar.line2.error', { text: raw }), empty: false };
  }
  if (state === 'interrupted' || kind === 'interrupted') {
    return { text: t('sidebar.line2.interrupted'), empty: false };
  }
  if (kind === 'milestone' && raw) {
    const topic = raw.replace(MILESTONE_PREFIX, '').trim();
    if (topic) return { text: t('sidebar.line2.milestone', { text: topic }), empty: false };
  }
  if (raw) return { text: raw, empty: false };
  return { text: '—', empty: true };
}

/** Fixed board thresholds (§4.6, user 2026-12-01) for sessions without Strata v2 lines. */
const SB_RATIO_SHOW_MIN = 0.65;
const SB_RATIO_RED_MIN = 0.75;

function sbFraction(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
}

/**
 * Context level (§4.6): only for other sessions, only when Strata is linked. Shown from
 * `ratioShowMin`, red from `ratioRedMin` (this session's Strata v2 lines) when the snapshot
 * carries a consistent pair, else hidden below 0.65 and red from 0.75.
 * Returns null (render nothing) or `{ pct, tone, at }`.
 */
function sbRatio(session, { currentSessionId, settings, capabilities } = {}) {
  if (!session || session.id === currentSessionId) return null;
  if (capabilities && capabilities.strata === false) return null;
  const r = session.ratio;
  let showMin = sbFraction(session.ratioShowMin);
  let redMin = sbFraction(session.ratioRedMin);
  if (showMin === null || redMin === null || redMin < showMin) {
    showMin = SB_RATIO_SHOW_MIN;
    redMin = SB_RATIO_RED_MIN;
  }
  if (typeof r !== 'number' || !Number.isFinite(r) || r < 0 || r < showMin) return null;
  const at = typeof session.ratioAt === 'string' && session.ratioAt ? session.ratioAt : null;
  return { pct: Math.round(r * 100), tone: r >= redMin ? 'error' : 'warning', at };
}

/** Branch label: hidden for main / master / detached / empty (§4.3). */
function sbBranch(session) {
  const b = typeof session?.branch === 'string' ? session.branch.trim() : '';
  if (!b || b === 'main' || b === 'master' || b === 'HEAD' || /^detached\b/i.test(b) || /^\(HEAD/.test(b)) return '';
  return b;
}
function sbByActivityDesc(a, b) {
  return sbActivityMs(b) - sbActivityMs(a);
}

function byRankThenActivity(a, b) {
  return sbStateRank(a.state) - sbStateRank(b.state) || sbByActivityDesc(a, b);
}

/** Sessions with a usable id and a known state; later duplicates of an id are dropped. */
function sbSessions(snapshot) {
  const list = Array.isArray(snapshot?.sessions) ? snapshot.sessions : [];
  const seen = new Set();
  const out = [];
  for (const s of list) {
    if (!s || typeof s.id !== 'string' || !s.id || seen.has(s.id)) continue;
    if (!SB_STATES.includes(s.state)) continue;
    seen.add(s.id);
    out.push(s);
  }
  return out;
}
function sbProjectsById(snapshot) {
  const map = new Map();
  for (const p of Array.isArray(snapshot?.projects) ? snapshot.projects : []) {
    if (p && typeof p.projectId === 'string') map.set(p.projectId, p);
  }
  return map;
}

/** Escalated (§2.7.1): Slate reminded up to the limit without an answer. Not a state. */
function sbIsEscalated(session) {
  return session?.escalated === true;
}

/**
 * 0.2.2 (user 2026-12-05, E2): a `failing` the reminder engine still handles (it held the
 * turn with a reminder; `failingOwned` in the snapshot) and that has not escalated. It is
 * not "needs you": it sits under recently done, still with its ✕.
 */
function sbOwnedFailing(session) {
  return session?.state === 'failing' && session.failingOwned === true && !sbIsEscalated(session);
}

/** "Needs you" (§4.2.1 ③, §4.2.2): attention states plus escalated sessions, minus a `failing` Slate still handles. */
function sbNeedsYou(session) {
  if (sbOwnedFailing(session)) return false;
  return sbIsAttention(session?.state) || sbIsEscalated(session);
}

/** Recently done (§4.2.1, §4.2.2): `done`, and a `failing` Slate still handles (E2). */
function sbInDone(session) {
  return session.state === 'done' || sbOwnedFailing(session);
}

/** Order inside "needs you": state priority; escalated non-attention after `interrupted`. */
function sbNeedRank(session) {
  return sbIsAttention(session.state) ? sbStateRank(session.state) : SB_ATTENTION.size;
}

function byNeedThenStateTime(a, b) {
  return sbNeedRank(a) - sbNeedRank(b) || toMs(b.stateAt) - toMs(a.stateAt) || sbByActivityDesc(a, b);
}

/**
 * "This project" — monitoring desk P4 (§4.2.1). Resolves the project of the session the
 * sidebar is mounted in, then splits its sessions into needs-you (chips), running and
 * recently done. `idle` sessions are not shown. No session is in two groups.
 */
function sbCurrentView(snapshot, currentSessionId, fallbackProjectId = '') {
  const sessions = sbSessions(snapshot);
  const projects = sbProjectsById(snapshot);
  const mine = sessions.find((s) => s.id === currentSessionId) || null;
  // A blank draft is not in the snapshot (§2.5.3); the Host resolves its project
  // through `resolveProject` and keeps that project listed.
  const projectId = mine?.projectId || (typeof fallbackProjectId === 'string' ? fallbackProjectId : '');
  const project = projectId ? projects.get(projectId) || null : null;
  const empty = { projectId: '', project: null, unassigned: false, need: [], running: [], done: [], acked: [], mine: null };
  if (!projectId) return empty;
  const inProject = sessions.filter((s) => s.projectId === projectId);
  const need = inProject.filter(sbNeedsYou).sort(byNeedThenStateTime);
  const running = inProject.filter((s) => !sbNeedsYou(s) && s.state === 'running').sort(sbByActivityDesc);
  const done = inProject.filter((s) => !sbNeedsYou(s) && sbInDone(s)).sort(sbByActivityDesc);
  const unassigned = project?.kind === SB_UNASSIGNED_KIND || projectId === SB_UNASSIGNED_KIND;
  // 0.2.2: acknowledged failing / error, grey under 「已处理 N」 at the bottom of 需要确认.
  const acked = inProject.filter(sbIsAcked).sort((a, b) => toMs(b.ackedAt) - toMs(a.ackedAt));
  return { projectId, project, unassigned, need, running, done, acked, mine };
}

/** "All" view (§4.2.2): needs-you (with escalated) / running / recently done; idle never appears. */
function sbAllView(snapshot) {
  const sessions = sbSessions(snapshot);
  const attention = sessions.filter(sbNeedsYou).sort(byNeedThenStateTime);
  const running = sessions.filter((s) => !sbNeedsYou(s) && s.state === 'running').sort(sbByActivityDesc);
  const done = sessions.filter((s) => !sbNeedsYou(s) && sbInDone(s)).sort(sbByActivityDesc);
  const acked = sessions.filter(sbIsAcked).sort((a, b) => toMs(b.ackedAt) - toMs(a.ackedAt));
  return { attention, running, done, acked };
}

/**
 * The session's escalated `failing` reminder (its latest one), or null. It keeps the fix
 * buttons even after the state moved on (a next turn that ended without the runner).
 */
function sbEscalatedFailing(session) {
  const r = session?.reminder;
  return sbIsEscalated(session) && r && r.kind === 'failing' && r.response === 'escalated' ? r : null;
}

/**
 * Which failure the fix buttons are for (0.2.2, user 2026-12-05): an `error`; a `failing`
 * that came straight to the user (Slate could not remind it: `failingOwned` false); or an
 * escalated `failing` reminder (whatever the state is now). A `failing` Slate still handles
 * gets none. Returns `{ kind: 'error'|'failing', causeId }` (causeId only for an escalated
 * reminder), or null.
 */
function sbFixTarget(session) {
  if (!session) return null;
  const esc = sbEscalatedFailing(session);
  if (esc) return { kind: 'failing', causeId: typeof esc.causeId === 'string' ? esc.causeId : null };
  if (session.state === 'error') return { kind: 'error', causeId: null };
  if (session.state === 'failing' && session.failingOwned !== true) return { kind: 'failing', causeId: null };
  if (session.state === 'failing' && sbIsEscalated(session)) return { kind: 'failing', causeId: null };
  return null;
}

/** "Fix in new session" (§4.4): see `sbFixTarget`; live origin, host can dispatch. */
function sbCanFix(session, { protocol, capabilities } = {}) {
  if (!sbFixTarget(session)) return false;
  if (!SB_DISPATCH_PROTOCOLS.has(String(protocol || '').toLowerCase())) return false;
  return capabilities?.dispatch === true;
}

/**
 * "Fix in this session" (RPC `dispatchFixInPlace`, §5.2): offered where `sbCanFix` is.
 * `busy`: the session is running (or waits on approval / an answer), so the button is
 * greyed; `elsewhere`: it runs in another DSH window. The Host checks again on click
 * (`slate/session-busy`, `slate/session-elsewhere`).
 * @returns {null | { causeId: string | null, busy: boolean, elsewhere: boolean }}
 */
function sbFixHere(session, opts = {}) {
  if (!sbCanFix(session, opts)) return null;
  const target = sbFixTarget(session);
  return {
    causeId: target.causeId,
    busy: ['running', 'approval', 'question'].includes(session.state),
    elsewhere: session.elsewhere === true,
  };
}

/**
 * 0.2.2 「知道了」 on a failing / error row (RPC `acknowledgeState`; NOTES decisions 1–4):
 * wherever the fix buttons are for (`sbFixTarget`), whatever the page's origin.
 */
function sbCanAckState(session) {
  return Boolean(sbFixTarget(session));
}

/** Whether the session's context is past its red line (§4.6; no Strata or no sample → low). */
function sbContextHigh(session, { settings, capabilities } = {}) {
  const r = sbRatio(session, { currentSessionId: '', settings, capabilities });
  return r && r.tone === 'error' ? r.pct : 0;
}

/**
 * The fix buttons of a failing / error row (NOTES 「按钮方案」, decisions 6–8 and 11):
 * `here` (在原会话修复, or 在原会话处理 for a 「要你看」 row) and `fresh` (新建会话修复 / 开新会话接手).
 * The primary one is always rightmost: `here` when the session is idle and its context low;
 * `fresh` when the context is past the red line (`ratioRedMin`, default 75%) or the session
 * runs (here or in another DSH window, `here` greyed). `note` is the small line under them.
 * @param {{ here: object|null, fresh: boolean }} avail
 * @returns {{ order: ('here'|'fresh')[], primary: 'here'|'fresh'|'', hereDisabled: boolean, note: null | { kind: 'running'|'elsewhere'|'ctxHigh', pct?: number } }}
 */
function sbFixLayout(session, avail, opts = {}) {
  const here = avail?.here || null;
  const fresh = Boolean(avail?.fresh);
  const busy = Boolean(here && here.busy);
  const elsewhere = Boolean(here && here.elsewhere);
  const pct = here ? sbContextHigh(session, opts) : 0;
  let note = null;
  if (busy) note = { kind: 'running' };
  else if (elsewhere) note = { kind: 'elsewhere' };
  else if (pct && fresh) note = { kind: 'ctxHigh', pct };
  const herePrimary = !(busy || elsewhere || pct);
  let order;
  if (here && fresh) order = herePrimary ? ['fresh', 'here'] : ['here', 'fresh'];
  else order = here ? ['here'] : fresh ? ['fresh'] : [];
  const primary = order.length ? order[order.length - 1] : '';
  return { order, primary: primary === 'here' && (busy || elsewhere) ? '' : primary, hereDisabled: busy || elsewhere, note };
}

/**
 * 「在原会话处理」 on a 「要你看」 row (an escalated reminder of another kind): like
 * `sbFixHere`, for the reminder's cause. Null without a cause id or a dispatching host.
 * @returns {null | { causeId: string, busy: boolean, elsewhere: boolean }}
 */
function sbHandleHere(session, reminder, { protocol, capabilities } = {}) {
  if (!session || !reminder || reminder.response !== 'escalated' || !sbIsEscalated(session)) return null;
  if (typeof reminder.causeId !== 'string' || !/^c[0-9a-f]{16}$/.test(reminder.causeId)) return null;
  if (!SB_DISPATCH_PROTOCOLS.has(String(protocol || '').toLowerCase()) || capabilities?.dispatch !== true) return null;
  return { causeId: reminder.causeId, busy: ['running', 'approval', 'question'].includes(session.state), elsewhere: session.elsewhere === true };
}

/** A session whose failing / error the user acknowledged (grey 「已处理」 row; `ackedAt` in the snapshot). */
function sbIsAcked(session) {
  return session?.state === 'idle' && typeof session.ackedAt === 'string' && Boolean(session.ackedAt) && (session.ackedState === 'failing' || session.ackedState === 'error');
}

/** Acknowledged sessions, newest acknowledgement first (`projectId` limits them to one project). */
function sbAckedSessions(snapshot, projectId = null) {
  return sbSessions(snapshot)
    .filter((s) => sbIsAcked(s) && (projectId === null || s.projectId === projectId))
    .sort((a, b) => toMs(b.ackedAt) - toMs(a.ackedAt));
}

/**
 * A session's problems handed to the user (latest entry of each cause `escalated`), newest
 * first, from the project's reminder log; the session's own latest reminder counts too (the
 * log in the snapshot may be cut). Lets a row with both a failing and a 「要你看」 reminder
 * find each (`session.reminder` is only the newest one).
 */
function sbEscalatedEntries(project, session) {
  if (!session || !sbIsEscalated(session)) return [];
  const latest = new Map();
  const log = (Array.isArray(project?.reminderLog) ? project.reminderLog : []).filter((e) => e && e.sessionId === session.id && typeof e.causeId === 'string');
  for (const e of log.slice().sort((a, b) => toMs(a.at) - toMs(b.at))) latest.set(e.causeId, e);
  const r = session.reminder;
  if (r && typeof r.causeId === 'string' && r.causeId) {
    const prev = latest.get(r.causeId);
    if (!prev || toMs(r.at) >= toMs(prev.at)) latest.set(r.causeId, { sessionId: session.id, ...r });
  }
  return [...latest.values()].filter((e) => e.response === 'escalated').sort((a, b) => toMs(b.at) - toMs(a.at));
}

/** Reminder times of one cause from the project log, oldest first: `17:20、17:31` / `17:20, 17:31`. */
function sbCauseTimes(project, sessionId, causeId, sep = '、', now = Date.now()) {
  if (!causeId) return '';
  const list = (Array.isArray(project?.reminderLog) ? project.reminderLog : [])
    .filter((e) => e && e.sessionId === sessionId && e.causeId === causeId)
    .sort((a, b) => toMs(a.at) - toMs(b.at));
  return list.map((e) => sbFormatClock(e.at, now)).filter(Boolean).join(sep);
}

/** "Send to this session…" (§4.4): idle / done, live origin, host can dispatch. */
function sbCanDispatch(session, { protocol, capabilities } = {}) {
  if (!session || (session.state !== 'idle' && session.state !== 'done')) return false;
  if (!SB_DISPATCH_PROTOCOLS.has(String(protocol || '').toLowerCase())) return false;
  return capabilities?.dispatch === true;
}

/** "Save to memory" (§4.7). Phase 1: always false (SB_SAVE_TO_MEMORY_PHASE). */
function sbCanSaveToMemory(session, project, { settings, capabilities, phase2 = SB_SAVE_TO_MEMORY_PHASE } = {}) {
  if (!phase2) return false;
  if (!session || session.state !== 'done') return false;
  if (!capabilities?.mem0Context || !capabilities?.mem0Milestone) return false;
  if (settings && settings.offerSaveToMemory === false) return false;
  if (!project || project.kind === SB_UNASSIGNED_KIND || project.projectId === SB_UNASSIGNED_KIND) return false;
  return true;
}

/** Project background (§4.2 #4): Phase 2 only, non-empty, Mem0 `mem0Context` linked. */
function sbBackground(project, { settings, capabilities } = {}) {
  const bg = project?.background;
  if (!bg || !capabilities?.mem0Context) return null;
  const text = typeof bg === 'string' ? bg : typeof bg.text === 'string' ? bg.text : '';
  if (!text.trim()) return null;
  const items = Number.isFinite(bg.items) ? bg.items : Array.isArray(bg.items) ? bg.items.length : 1;
  return { text: text.length > 600 ? `${text.slice(0, 599)}…` : text, items };
}

/**
 * Normalize a `getSessionDetail` response (§5.2) defensively; unknown fields are ignored
 * and missing sections come back empty so the UI can hide them.
 */
function sbNormalizeDetail(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const evidence = (Array.isArray(d.evidence) ? d.evidence : [])
    .filter((e) => e && typeof e === 'object')
    .slice(0, 5)
    .map((e) => ({
      id: typeof e.id === 'string' ? e.id : typeof e.evidenceId === 'string' ? e.evidenceId : '',
      status: e.status === 'failed' || e.status === 'passed' ? e.status : 'other',
      exitCode: Number.isInteger(e.exitCode) ? e.exitCode : null,
      command: String(e.command ?? ''),
      counts: e.counts && Number.isFinite(e.counts.passed) && Number.isFinite(e.counts.total) ? e.counts : null,
      at: e.finishedAt || e.at || '',
    }));
  let changes = null;
  if (d.changes && typeof d.changes === 'object') {
    const paths = (Array.isArray(d.changes.paths) ? d.changes.paths : Array.isArray(d.changes.top) ? d.changes.top : Array.isArray(d.changes.files) ? d.changes.files : [])
      .map((p) => (typeof p === 'string' ? p : typeof p?.path === 'string' ? p.path : ''))
      .filter(Boolean);
    const count = Number.isFinite(d.changes.count)
      ? d.changes.count
      : Number.isFinite(d.changes.total)
        ? d.changes.total
        : Number.isFinite(d.changes.files)
          ? d.changes.files
          : paths.length;
    if (count > 0) {
      changes = {
        count,
        added: Number.isFinite(d.changes.added) ? d.changes.added : 0,
        removed: Number.isFinite(d.changes.removed) ? d.changes.removed : Number.isFinite(d.changes.deleted) ? d.changes.deleted : 0,
        paths: paths.slice(0, 5),
      };
    }
  }
  const todoRaw = Array.isArray(d.todo) ? d.todo : Array.isArray(d.todo?.items) ? d.todo.items : [];
  const todo = todoRaw
    .filter((it) => it && (typeof it.text === 'string' || typeof it.content === 'string'))
    .slice(0, 8)
    .map((it) => ({
      text: String(it.text ?? it.content),
      status: it.status === 'completed' || it.status === 'in_progress' ? it.status : 'pending',
    }));
  const folds = (Array.isArray(d.folds) ? d.folds : [])
    .map((f) => (typeof f === 'string' ? f : typeof f?.topic === 'string' ? f.topic : ''))
    .filter(Boolean)
    .slice(0, 3);
  return { evidence, changes, todo, folds };
}

/** One evidence line: `exit 1 · npm test · 14:02` or `55/55 PASS · npm test · 14:02`. */
function sbEvidenceText(ev, now = Date.now()) {
  const parts = [];
  if (ev.counts) parts.push(`${ev.counts.passed}/${ev.counts.total} ${ev.status === 'failed' ? 'FAIL' : 'PASS'}`);
  else if (ev.exitCode !== null) parts.push(`exit ${ev.exitCode}`);
  if (ev.command) parts.push(sbCompactCommand(ev.command, 48));
  const clock = sbFormatClock(ev.at, now);
  if (clock) parts.push(clock);
  return parts.join(' · ');
}

/** How long a 查看输出 panel keeps 正在读取输出… for a session Slate has not listed yet. */
const SB_OUTPUT_WAIT_MS = 30000;
/** A `slate/rate-limited` read (2 log lookups a second per window) is tried again after 1 s, at most 5 times. */
const SB_OUTPUT_RATE_DELAY_MS = 1000;
const SB_OUTPUT_RATE_RETRIES = 5;

/** `getEvidenceOutput` payload: this window's client id when it has the Host's shape, so each window gets its own lookup budget. */
function sbOutputPayload(sessionId, evidenceId, clientId) {
  const payload = { sessionId, evidenceId };
  if (typeof clientId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(clientId)) payload.clientId = clientId;
  return payload;
}

/** A snapshot's stamp: the feed takes a new snapshot when its revision or reconcile time moves. */
function sbFeedStamp(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return '';
  return `${snapshot.revision ?? ''}|${snapshot.reconciledAt ?? ''}`;
}

/**
 * What a 查看输出 panel does after `getEvidenceOutput` failed (§4.2.1, 0.2.3). Right after
 * a Host restart the reminder log can name a session the startup reconcile has not put in
 * the index yet: the read answers `slate/session-not-found` until it has. The panel then
 * keeps loading (`wait`) and reads again on the next snapshot (`retry` at once when one
 * already came while the read was out: `latest` differs from `readAt`, both
 * `sbFeedStamp`s), for up to `waitMs` from the click. Over the per-window lookup limit
 * (`slate/rate-limited`) it reads again after `SB_OUTPUT_RATE_DELAY_MS` (`later`), at most
 * `SB_OUTPUT_RATE_RETRIES` times (`rateRetries` = how many it has had). Any other error, or
 * a limit spent, shows 输出已不可用 (`unavailable`).
 */
function sbOutputAfterError(err, { startedAt, now = Date.now(), readAt = '', latest = '', waitMs = SB_OUTPUT_WAIT_MS, rateRetries = 0, maxRateRetries = SB_OUTPUT_RATE_RETRIES } = {}) {
  const code = err?.code;
  if (code !== 'slate/session-not-found' && code !== 'slate/rate-limited') return 'unavailable';
  if (!(now - startedAt < waitMs)) return 'unavailable';
  if (code === 'slate/rate-limited') return rateRetries < maxRateRetries ? 'later' : 'unavailable';
  return latest !== readAt ? 'retry' : 'wait';
}

/** Session title, or `会话 <short id>` / `Session <short id>` when the Host sends ''. */
function sbSessionTitle(t, session) {
  const title = typeof session?.title === 'string' ? session.title.trim() : '';
  if (title) return title;
  const short = String(session?.id || '').replace(/^session-/, '').slice(0, 8);
  return t('session.untitled', { id: short });
}

/**
 * Hover and aria text of the context level (§4.6): `上下文已用 68%（3 分钟前读取）` /
 * `Context 68% (read 3 min ago)`. The time follows §4.2; without a sample time the
 * label omits it.
 */
function sbRatioLabel(t, ratio, now = Date.now()) {
  if (!ratio) return '';
  const time = ratio.at ? sbFormatTime(t, ratio.at, now) : '';
  return time ? t('sidebar.ratio.title', { n: ratio.pct, time }) : t('sidebar.ratio.titleNoTime', { n: ratio.pct });
}

/* ---------------------------------------------------------------- M9: checklist (§2.12) */

/** Same FNV-1a 32-bit hash as `checklistTextHash` in `src/checklist.js`. */
function sbChecklistTextHash(text) {
  let h = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Grey lines around the middle window (§2.12.3), from the snapshot counts alone.
 * `before`: items above the window (all checked → "前 N 项已完成", else "前面还有 N 项").
 * `after`: items below it (any checked → "后面还有 M 项", else "还有 M 项未完成").
 */
function sbChecklistGaps(ck) {
  const win = Array.isArray(ck?.window) ? ck.window : [];
  const total = Number.isFinite(ck?.total) ? ck.total : 0;
  const done = Number.isFinite(ck?.done) ? ck.done : 0;
  const next = Number.isInteger(ck?.next) ? ck.next : null;
  if (!win.length) return { before: 0, beforeAllDone: true, after: 0, afterHasDone: false, allDone: total > 0 && done === total };
  const first = win[0].index;
  const last = win[win.length - 1].index;
  const before = Math.max(0, first - 1);
  const beforeAllDone = next === null || first <= next;
  const after = Math.max(0, total - last);
  let doneThroughLast = done;
  if (next !== null) {
    const openShown = win.filter((w) => w.index >= next).length;
    doneThroughLast = next - 1 + Math.max(0, last - next + 1 - openShown);
  }
  return { before, beforeAllDone, after, afterHasDone: done - doneThroughLast > 0, allDone: next === null && total > 0 };
}

/** Width of the 2px bar: checked / total from the checklist alone (X7 exception). */
function sbChecklistRatio(ck) {
  const total = Number.isFinite(ck?.total) ? ck.total : 0;
  const done = Number.isFinite(ck?.done) ? ck.done : 0;
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, done / total));
}

/** Visible checklist block: 'list', a hint kind, or '' (hidden). Unassigned shows nothing. */
function sbChecklistMode(project, unassigned) {
  const ck = project?.checklist;
  if (unassigned || !ck || typeof ck !== 'object') return '';
  if (ck.status === 'ok' && Number.isFinite(ck.total) && ck.total > 0) return 'list';
  if (['nofile', 'nobox', 'nosection'].includes(ck.hint)) return ck.hint;
  return '';
}

/* ---------------------------------------------------------------- M9: reminders (§4.2.1 ⑤, §4.3) */
const SB_REMIND_KINDS = ['failing', 'stale', 'gap', 'loop', 'conflict', 'regress', 'relay', 'recon'];
const SB_HOUR = 3_600_000;

/** Reminders on (§2.11.3): level not `off` and the master switch on. Missing settings → on. */
function sbRemindOn(settings) {
  const r = settings?.remind;
  if (!r || typeof r !== 'object') return true;
  return r.enabled !== false && r.level !== 'off';
}

/**
 * Response half of a reminder (§2.11.6) as `{ text, tone }`; tone is `ok` / `none` (○) /
 * `escalated` (↑, bold) / `delivery`. The Host sends a locale-neutral `responseCode`
 * (M8); the text comes from the UI dictionary (`remind.response.<code>`). While the
 * response is pending the delivery is shown; `sent` names the reminded session and
 * `spawned` the new one, both looked up by id through `titleOf`.
 */
function sbReminderResponse(t, entry, titleOf = () => '') {
  const response = entry?.response;
  const code = typeof entry?.responseCode === 'string' ? entry.responseCode : '';
  const known = (key) => {
    const text = t(key, { n: Number.isInteger(entry?.attempt) ? entry.attempt : 1 });
    return text && text !== key ? text : '';
  };
  const hostText = typeof entry?.responseText === 'string' ? entry.responseText.trim() : '';
  if (response === 'escalated') return { text: known('remind.response.escalated'), tone: 'escalated' };
  if (response === 'none') return { text: known('remind.response.none'), tone: 'none' };
  if (response === 'ok') return { text: (code && known(`remind.response.${code}`)) || hostText || known('remind.response.pending'), tone: 'ok' };
  const delivery = entry?.delivery;
  if (delivery === 'sent' || delivery === 'spawned') {
    const id = delivery === 'sent' ? entry.sessionId : entry.spawnedSessionId;
    const title = (id && titleOf(id)) || '';
    if (title) return { text: t(`remind.delivery.${delivery}`, { title }), tone: 'delivery' };
  }
  if (['queued', 'delivered', 'board', 'expired'].includes(delivery)) return { text: t(`remind.delivery.${delivery}`), tone: 'delivery' };
  if (delivery === 'sent' || delivery === 'spawned') return { text: t(`remind.delivery.${delivery}Bare`), tone: 'delivery' };
  return { text: t('remind.delivery.queued'), tone: 'delivery' };
}
function sbReminderKind(t, kind) {
  return SB_REMIND_KINDS.includes(kind) ? t(`remind.kind.${kind}`) : t('remind.kind.other');
}

/**
 * The one reminder line under a session row (§4.3), or null. Hidden when reminders are
 * off, or the latest reminder expired more than an hour ago.
 */
function sbReminderLine(t, session, settings, now = Date.now(), titleOf = () => '') {
  const r = session?.reminder;
  if (!r || typeof r !== 'object' || !sbRemindOn(settings)) return null;
  const at = toMs(r.at);
  if (r.delivery === 'expired' && (!at || now - at > SB_HOUR)) return null;
  let resp = sbReminderResponse(t, { sessionId: session.id, ...r }, titleOf);
  // 0.2.1: handed to you reads "提醒 2 次模型没补跑 → 请你看一下" (what happened, then the ask).
  if (resp.tone === 'escalated') {
    const w = sbReminderWording(t, r, { status: 'handed' });
    if (w) resp = { text: `${sbPartsText(w.lead)} ${t('remind.lookPlease')}`, tone: 'escalated' };
  }
  const summary = typeof r.summary === 'string' ? r.summary.trim() : '';
  const clock = sbFormatClock(r.at, now);
  return { kind: sbReminderKind(t, r.kind), resp, title: [clock, summary].filter(Boolean).join(' ') };
}

/** Reminder log entries (newest first, ≤ 50) and the raw unanswered / escalated counts. */
function sbReminderLog(project) {
  const list = (Array.isArray(project?.reminderLog) ? project.reminderLog : [])
    .filter((e) => e && typeof e === 'object')
    .slice()
    .sort((a, b) => toMs(b.at) - toMs(a.at))
    .slice(0, 50);
  return {
    entries: list,
    unanswered: list.filter((e) => e.response === 'none').length,
    escalated: list.filter((e) => e.response === 'escalated').length,
  };
}

/*
 * The thing a reminder is about (a file, a command), read back from its board summary with
 * the same templates the engine fills (src/remind/text.js SUMMARIES; user 2026-12-03). Only
 * the placeholder in `[]` is captured; `null` when the summary does not match (clipped, or
 * written by another version), and the row then shows the summary itself.
 */
const SB_SUBJECT_TEMPLATES = {
  failing: ['[runner] 失败（exit {code}），之后没再通过', '[runner] failed (exit {code}), not passed since'],
  stale: ['改了 [files]，还在用改动前 {cmd} 的通过结果', 'Changed [files] after {cmd} passed'],
  gap: ['改了 [files]，之后没有跑验证', 'Changed [files], no check afterwards', '最后一次验证之后又改了 [files]', 'Changed [files] after the last check'],
  loop: ['[runner] 换了参数仍失败 {n} 次', '[runner] failed {n} times with new arguments'],
  conflict: ['和「{other}」同时改了 [file]', 'Also changed [file] in "{other}"'],
  regress: ['[runner] 在「{other}」通过，这里失败', '[runner] passed in "{other}", fails here'],
  recon: ['验证通过，提醒勾选 [file]', 'Checks passed, asked to tick [file]'],
};
const sbReEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SB_SUBJECT_RE = Object.fromEntries(
  Object.entries(SB_SUBJECT_TEMPLATES).map(([kind, list]) => [
    kind,
    list.map((tpl) => new RegExp(`^${tpl.split(/(\[[a-z]+\]|\{[a-z]+\})/).map((part) => (/^\[/.test(part) ? '(.+?)' : /^\{/.test(part) ? '.*?' : sbReEscape(part))).join('')}$`)),
  ])
);

/** What a reminder is about, or '' (relay has none). Falls back to the summary. */
function sbReminderSubject(entry) {
  const summary = typeof entry?.summary === 'string' ? entry.summary.trim() : '';
  if (entry?.kind === 'relay') return '';
  for (const re of SB_SUBJECT_RE[entry?.kind] || []) {
    const m = re.exec(summary);
    if (m && m[1]) return m[1];
  }
  return summary;
}

/*
 * 0.2.1 three-layer log (user 2026-12-04): the placeholders of a board summary read back by
 * name (`cmd`, `runner`, `files`, `file`, `other`, `n`), with the template they came from.
 * The snapshot carries no placeholders (they stay on the Host), so the summary is the source.
 */
const SB_SUMMARY_TEMPLATES = {
  failing: ['{runner} 失败（exit {code}），之后没再通过', '{runner} failed (exit {code}), not passed since'],
  stale: ['改了 {files}，还在用改动前 {cmd} 的通过结果', 'Changed {files} after {cmd} passed'],
  gap: ['改了 {files}，之后没有跑验证', 'Changed {files}, no check afterwards', '最后一次验证之后又改了 {files}', 'Changed {files} after the last check'],
  loop: ['{runner} 换了参数仍失败 {n} 次', '{runner} failed {n} times with new arguments'],
  conflict: ['和「{other}」同时改了 {file}', 'Also changed {file} in "{other}"'],
  regress: ['{runner} 在「{other}」通过，这里失败', '{runner} passed in "{other}", fails here'],
  recon: ['验证通过，提醒勾选 {file}', 'Checks passed, asked to tick {file}'],
};
const SB_SUMMARY_RE = Object.fromEntries(
  Object.entries(SB_SUMMARY_TEMPLATES).map(([kind, list]) => [
    kind,
    list.map((tpl) => {
      const names = [];
      const src = tpl.split(/(\{[a-z]+\})/).map((part) => {
        const m = /^\{([a-z]+)\}$/.exec(part);
        if (!m) return sbReEscape(part);
        names.push(m[1]);
        return '(.+?)';
      }).join('');
      return { tpl, names, re: new RegExp(`^${src}$`) };
    }),
  ])
);

/** `{ tpl, values }` of a summary, or null when it matches no template (clipped, or another version). */
function sbSummaryParse(entry) {
  const summary = typeof entry?.summary === 'string' ? entry.summary.trim() : '';
  for (const { tpl, names, re } of SB_SUMMARY_RE[entry?.kind] || []) {
    const m = re.exec(summary);
    if (!m) continue;
    const values = {};
    names.forEach((n, i) => {
      values[n] = m[i + 1];
    });
    return { tpl, values };
  }
  return null;
}

/** The last path segment: `a/b/detector_gui.py` → `detector_gui.py`. */
function sbPathBase(path) {
  const s = String(path || '');
  const parts = s.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : s;
}

/**
 * A file list as the engine writes it (`a、b 等 3 个文件` / `a, b and 1 more`) → parts: each
 * file shows its base name and keeps the full path for the hover title.
 */
function sbFileListParts(text) {
  const s = String(text || '');
  const zhMore = /^(.*?)( 等 \d+ 个文件)$/.exec(s);
  const enMore = /^(.*?)( and \d+ more)$/.exec(s);
  const head = zhMore ? zhMore[1] : enMore ? enMore[1] : s;
  const tail = zhMore ? zhMore[2] : enMore ? enMore[2] : '';
  const sep = head.includes('、') ? '、' : ', ';
  const out = [];
  head.split(sep).forEach((f, i) => {
    if (i) out.push({ type: 'text', text: sep });
    out.push({ type: 'file', text: sbPathBase(f), title: f });
  });
  if (tail) out.push({ type: 'text', text: tail });
  return out;
}

/**
 * A template (`…{cmd}…{file}…`) filled into display parts: commands and runners become
 * monospace chips (`code`), files show their base name (`file`, full path in `title`).
 * A placeholder without a value becomes empty text.
 * @returns {{ type: 'text'|'code'|'file', text: string, title?: string }[]}
 */
function sbFillParts(template, values = {}) {
  const out = [];
  for (const part of String(template || '').split(/(\{[a-z]+\})/)) {
    const m = /^\{([a-z]+)\}$/.exec(part);
    if (!m) {
      if (part) out.push({ type: 'text', text: part });
      continue;
    }
    const v = values[m[1]];
    if (v === undefined || v === null || v === '') {
      // No value: drop the space it leaves behind (`重试  →`).
      const prev = out[out.length - 1];
      if (prev && prev.type === 'text') prev.text = prev.text.replace(/ $/, '');
      continue;
    }
    if (m[1] === 'cmd' || m[1] === 'runner') out.push({ type: 'code', text: String(v), title: String(v) });
    else if (m[1] === 'files') out.push(...sbFileListParts(v));
    else if (m[1] === 'file') out.push({ type: 'file', text: sbPathBase(v), title: String(v) });
    else out.push({ type: 'text', text: String(v) });
  }
  return out;
}

/** A summary as display parts (files by base name, commands as chips); plain text when it matches no template. */
function sbSummaryParts(entry) {
  const parsed = sbSummaryParse(entry);
  if (parsed) return sbFillParts(parsed.tpl, parsed.values);
  const summary = typeof entry?.summary === 'string' ? entry.summary.trim() : '';
  return summary ? [{ type: 'text', text: summary }] : [];
}

/** The subject (layer 1) as display parts: file names with their full path on hover. */
function sbSubjectParts(entry) {
  const parsed = sbSummaryParse(entry);
  if (parsed) {
    const v = parsed.values;
    if (entry.kind === 'stale' || entry.kind === 'gap') return sbFillParts('{files}', v);
    if (entry.kind === 'conflict' || entry.kind === 'recon') return sbFillParts('{file}', v);
    return [{ type: 'text', text: v.runner || '' }];
  }
  const subject = sbReminderSubject(entry);
  return subject ? [{ type: 'text', text: subject }] : [];
}

/**
 * Layer 2 and the hint of an open problem (user 2026-12-04, wording table in the 0.2.1 spec).
 * - waiting: `{ sentence, cmd, hint }`: the sentence after 「◷ 在等模型」; stale puts its command
 *   on a line of its own (`cmd`);
 * - handed: `{ lead, ask, hint }`: bold "what happened →", then what to do.
 * Each text is a list of display parts. `where` is `log` or `inbox` (shorter hint).
 */
function sbReminderWording(t, entry, { status = sbReminderStatus(entry), where = 'log' } = {}) {
  const kind = SB_REMIND_KINDS.includes(entry?.kind) ? entry.kind : '';
  if (!kind) return null;
  const v = { ...(sbSummaryParse(entry)?.values || {}) };
  if (!v.other) v.other = t('remind.otherSession');
  const bare = kind === 'stale' && !v.cmd;
  const k = bare ? 'staleBare' : kind;
  const n = Number.isInteger(entry?.attempt) && entry.attempt > 0 ? entry.attempt : 1;
  const when = t(`remind.when.${k}`);
  if (status === 'handed') {
    return {
      lead: sbFillParts(t(`remind.lead.${kind}`, { n }), v),
      ask: sbFillParts(t(`remind.ask.${k}`), v),
      hint: sbFillParts(t(where === 'inbox' ? 'remind.hint.inbox' : 'remind.hint.handed', { when }), v),
    };
  }
  if (status === 'waiting') {
    return {
      sentence: sbFillParts(t(`remind.wait.${k}`), kind === 'stale' ? {} : v),
      cmd: kind === 'stale' && v.cmd ? v.cmd : '',
      hint: sbFillParts(t('remind.hint.waiting', { when }), v),
    };
  }
  return null;
}

/**
 * The grey tag of a problem in the "已处理" group: `✓ 你已确认 · 18:02`,
 * `↩ 你已在会话里回应 · 17:49` (U+FE0E keeps ↩ a text glyph), `○ 模型未回应`
 * (response none, user 2026-12-04), else `✓ 已处理`.
 * @returns {{ icon: string, text: string, kind: 'acked'|'replied'|'none'|'handled' }}
 */
function sbReminderDoneTag(t, entry, now = Date.now()) {
  const time = sbFormatClock(entry?.respondedAt || entry?.at, now);
  if (entry?.response === 'acknowledged') return { icon: '✓', text: t('remind.tag.acked', { time }), kind: 'acked' };
  if (entry?.response === 'replied') return { icon: '↩︎', text: t('remind.tag.replied', { time }), kind: 'replied' };
  if (entry?.response === 'none') return { icon: '○', text: t('remind.response.none'), kind: 'none' };
  return { icon: '✓', text: t('remind.tag.handled'), kind: 'handled' };
}

/** Plain text of display parts (titles, the session row's reminder line). */
function sbPartsText(parts) {
  return (parts || []).map((p) => p.text).join('');
}

/**
 * Board status of one problem (user 2026-12-03): only three wordings.
 * - `handed`: reminded up to the limit with no response, now the user's ("转给你了");
 * - `waiting`: reminded, no answer yet;
 * - `handled`: answered, or it no longer holds (a response came in, the reminder lapsed);
 * - `acked` (0.2.1): the user pressed 知道了. Counted with `handled` (`sbReminderDone`).
 */
function sbReminderStatus(entry) {
  if (entry?.response === 'escalated') return 'handed';
  if (entry?.response === 'acknowledged') return 'acked';
  // The user wrote to the session: answered, grey (user 2026-12-04).
  if (entry?.response === 'replied') return 'handled';
  if (entry?.response === 'pending' || !entry?.response) return entry?.delivery === 'expired' ? 'handled' : 'waiting';
  return 'handled';
}

/** Reminder times `10:50 / 11:20 / 13:30`; a date goes in front only when the day changes and it is not today. */
function sbReminderTimes(entries, now = Date.now()) {
  const out = [];
  let lastDay = '';
  const today = new Date(now).toDateString();
  for (const e of entries) {
    const ms = toMs(e.at);
    if (!ms) continue;
    const d = new Date(ms);
    const day = d.toDateString();
    const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    out.push(day !== lastDay && day !== today ? `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}` : hm);
    lastDay = day;
  }
  return out.join(' / ');
}

/**
 * The reminder log as one row per problem (user 2026-12-03): entries of the same cause in the
 * same session (the engine's `causeId`, i.e. session + kind + the key it uses to tell "the same
 * problem"; older entries without one fall back to session + kind + summary) fold into one
 * group, oldest first inside it. A cause that was answered or handed over and later comes back
 * starts a new group. Groups are newest first; `forYou` / `waiting` count groups.
 */
function sbReminderGroups(project) {
  const asc = sbReminderLog(project).entries.slice().reverse();
  const open = new Map();
  const groups = [];
  for (const e of asc) {
    const key = `${e.sessionId || ''}\u0000${typeof e.causeId === 'string' && e.causeId ? e.causeId : `${e.kind || ''}\u0000${e.summary || ''}`}`;
    let g = open.get(key);
    if (!g || g.closed) {
      g = { key: `${key}@${e.at}`, entries: [], closed: false };
      open.set(key, g);
      groups.push(g);
    }
    g.entries.push(e);
    g.closed = sbReminderStatus(e) !== 'waiting';
  }
  const out = groups.map((g) => {
    const latest = g.entries[g.entries.length - 1];
    const attempt = Number.isInteger(latest.attempt) ? latest.attempt : 0;
    return {
      key: g.key,
      entries: g.entries,
      latest,
      sessionId: latest.sessionId || '',
      kind: latest.kind,
      subject: sbReminderSubject(latest),
      status: sbReminderStatus(latest),
      count: Math.max(g.entries.length, attempt),
      at: latest.at,
    };
  });
  // 0.2.1 (user 2026-12-04): for you → waiting for the model → done; newest first in each.
  out.sort((a, b) => (SB_STATUS_ORDER[a.status] - SB_STATUS_ORDER[b.status]) || (toMs(b.at) - toMs(a.at)));
  return {
    groups: out,
    forYou: out.filter((g) => g.status === 'handed').length,
    waiting: out.filter((g) => g.status === 'waiting').length,
    done: out.filter((g) => sbReminderDone(g.status)).length,
  };
}

const SB_STATUS_ORDER = { handed: 0, waiting: 1, handled: 2, acked: 2 };

/**
 * 0.2.3 「查看输出」 in the reminder log (user 2026-12-06): the check one reminder is about —
 * the entry's own `evidenceId`, only when it is the group's session (the output is read with
 * that session id). '' for older entries and kinds without a command: no button.
 */
function sbReminderOutputId(entry, sessionId) {
  const id = entry && typeof entry.evidenceId === 'string' ? entry.evidenceId : '';
  if (!/^e[0-9a-f]{16}$/.test(id)) return '';
  if (!sessionId || entry.sessionId !== sessionId) return '';
  return id;
}

/** Key of the i-th reminder of a group, for the one output panel the reminder log keeps open. */
function sbReminderOutputKey(groupKey, i) {
  return `${groupKey}\u0001${i}`;
}

/**
 * The open output panel after an action: `{ toggle: key }` opens it (closing any other: one
 * at a time in the whole log) or closes it again; `{ closeGroup: groupKey }` (that problem was
 * folded) closes a panel of that group. '' = none open.
 */
function sbReminderOutputNext(current, action) {
  const cur = typeof current === 'string' ? current : '';
  if (action && typeof action.toggle === 'string') return cur === action.toggle ? '' : action.toggle;
  if (action && typeof action.closeGroup === 'string') return cur.startsWith(`${action.closeGroup}\u0001`) ? '' : cur;
  return cur;
}

/**
 * The reminder log's rows in display order (§4.2.1): `{ type: 'row', g }`, the come-back split
 * lines `{ type: 'div', mode: 'away' | 'earlier' }` and the `{ type: 'done' }` heading.
 * Without `away`: 要你看 → 在等模型 → 「已处理 N」 → done (the order of `log.groups`).
 * With `away` (the come-back banner shows; user 2026-12-04): the open ones split once by time —
 * newer than `untilMs` on top without a line, then 「你离开后」, then 「更早」 — each part
 * 要你看 before 在等模型, newest first; an empty part gets no line. The done ones follow unsplit.
 */
function sbReminderLayout(groups, away) {
  const out = [];
  const open = groups.filter((g) => !sbReminderDone(g.status));
  const done = groups.filter((g) => sbReminderDone(g.status));
  if (away && away.sinceMs) {
    const part = (g) => {
      const at = toMs(g.at);
      return at > away.untilMs ? 'after' : at >= away.sinceMs ? 'away' : 'earlier';
    };
    for (const mode of ['after', 'away', 'earlier']) {
      const rows = open.filter((g) => part(g) === mode);
      if (!rows.length) continue;
      if (mode !== 'after') out.push({ type: 'div', mode });
      for (const g of rows) out.push({ type: 'row', g });
    }
  } else {
    for (const g of open) out.push({ type: 'row', g });
  }
  if (done.length) out.push({ type: 'done' });
  for (const g of done) out.push({ type: 'row', g });
  return out;
}

/** Whether a problem sits in the "已处理 N" group at the bottom of the log. */
function sbReminderDone(status) {
  return status === 'handled' || status === 'acked';
}

/** Whether 知道了 is offered for a problem: still open (for you or waiting), and the Host knows its cause. */
function sbCanAcknowledge(entry) {
  const s = sbReminderStatus(entry);
  return (s === 'handed' || s === 'waiting') && typeof entry?.causeId === 'string' && /^c[0-9a-f]{16}$/.test(entry.causeId);
}

/**
 * "Edit in this session" on a checklist item (§2.12.4, user 2026-12-02): only while the
 * sidebar is mounted on a session of this very project, and only when the Host hands this
 * tab the session's composer (`inputActions` of the `sidebar.right.pane.tab` slot) with the
 * two methods used: `captureInsertion()` and `insertText(text, span)`. Slate never sends.
 * @param {{ currentSessionId?: string, sessionProjectId?: string, projectId?: string, inputActions?: object }} o
 */
function sbCanEditHere({ currentSessionId, sessionProjectId, projectId, inputActions } = {}) {
  if (!currentSessionId || !projectId || sessionProjectId !== projectId) return false;
  return Boolean(inputActions && typeof inputActions.captureInsertion === 'function' && typeof inputActions.insertText === 'function');
}

/** The text put into the composer: `关于 <file> 里这一项：「<item>」——` (the user finishes it). */
function sbEditHereText(t, file, text) {
  return t('checklist.editHere.text', { file: String(file || ''), text: String(text || '').trim() });
}

/**
 * Put `text` into the session's composer at the caret, without sending. Returns true when the
 * Host took it (false: the draft is being submitted, changed in between, or the call threw).
 */
function sbInsertIntoComposer(inputActions, text) {
  try {
    const span = inputActions.captureInsertion();
    return inputActions.insertText(text, span) === true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------ 0.2.x: project mode, rules & learning */
const SB_WRONG_REASONS = ['not-code', 'is-check', 'expected-fail', 'not-same', 'wrong-mode', 'other'];

const SB_WRONG_REASON_KEY = {
  'not-code': 'remind.wrong.reason.notCode',
  'is-check': 'remind.wrong.reason.isCheck',
  'expected-fail': 'remind.wrong.reason.expectedFail',
  'not-same': 'remind.wrong.reason.notSame',
  'wrong-mode': 'remind.wrong.reason.wrongMode',
  other: 'remind.wrong.reason.other',
};
function sbWrongReasonKey(reason) {
  return SB_WRONG_REASON_KEY[reason] || 'remind.wrong.reason.other';
}

/**
 * Project working mode metadata (FR-33): normalizes `mode`, `detectedMode` and `effectiveMode`
 * from a snapshot project object so the sidebar mode pill and inline picker stay consistent.
 */
function sbProjectModeInfo(project) {
  const rawMode = project?.mode;
  const mode = rawMode === 'code' || rawMode === 'general' || rawMode === 'auto' ? rawMode : 'auto';
  const detectedMode = project?.detectedMode === 'general' ? 'general' : 'code';
  const effectiveMode =
    project?.effectiveMode === 'general' || project?.effectiveMode === 'code'
      ? project.effectiveMode
      : mode === 'auto'
        ? detectedMode
        : mode;
  return {
    mode,
    detectedMode,
    effectiveMode,
    isAuto: mode === 'auto',
    isGeneral: effectiveMode === 'general',
    hasModeData: Boolean(project && (project.mode || project.effectiveMode || project.detectedMode)),
  };
}

/**
 * Compact token count formatting (FR-38): `850`, `1.5k`, `60k`, `412k`, `2M`.
 * Tokens only — never currency.
 */
function sbFormatTokenCount(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num < 1000) return String(Math.round(num));
  if (num < 1_000_000) {
    if (num >= 999_500) return '1M';
    if (num >= 10_000 || num % 1000 === 0) return `${Math.round(num / 1000)}k`;
    const k = Number((num / 1000).toFixed(1));
    return k >= 1000 ? '1M' : `${k}k`;
  }
  const m = Number((num / 1_000_000).toFixed(1));
  return `${m}M`;
}

/**
 * Whether "This is wrong" feedback is offered on a reminder log entry (FR-36):
 * available for both active and handled rows as long as the entry carries a `causeId`.
 */
function sbCanReportWrong(entry) {
  return Boolean(entry && typeof entry.causeId === 'string' && entry.causeId.trim().length > 0);
}

/**
 * Extract structured `{ files, file, cmd, runner }` params for `getQuickRules` from a reminder
 * entry (prefers `entry.params`, falls back to parsed summary placeholders).
 */
function sbWrongQuickParams(entry) {
  const out = {};
  const parsed = sbSummaryParse(entry)?.values || {};
  const src = entry?.params && typeof entry.params === 'object' ? entry.params : {};
  if (Array.isArray(src.files) && src.files.length) out.files = src.files;
  else if (typeof src.files === 'string' && src.files.trim()) out.files = src.files.trim();
  else if (typeof parsed.files === 'string' && parsed.files.trim()) out.files = parsed.files.trim();
  if (typeof src.file === 'string' && src.file.trim()) out.file = src.file.trim();
  else if (typeof parsed.file === 'string' && parsed.file.trim()) out.file = parsed.file.trim();
  if (typeof src.cmd === 'string' && src.cmd.trim()) out.cmd = src.cmd.trim();
  else if (typeof parsed.cmd === 'string' && parsed.cmd.trim()) out.cmd = parsed.cmd.trim();
  if (typeof src.runner === 'string' && src.runner.trim()) out.runner = src.runner.trim();
  else if (typeof parsed.runner === 'string' && parsed.runner.trim()) out.runner = parsed.runner.trim();
  return out;
}

function sbFormatCommandMatch(match) {
  if (!match || typeof match !== 'object') return '';
  const parts = [];
  if (typeof match.exe === 'string' && match.exe) parts.push(match.exe);
  if (Array.isArray(match.args) && match.args.length) parts.push(...match.args.map(String));
  if (typeof match.script === 'string' && match.script) parts.push(match.script);
  if (typeof match.path === 'string' && match.path) parts.push(match.path);
  return parts.join(' ').trim();
}

/**
 * Concise localized one-line summary of any declarative rule (FR-35 / FR-38).
 */
function sbRuleSummaryText(rule, t) {
  if (!rule || typeof rule !== 'object') return '';
  const tr = typeof t === 'function' ? t : (k) => k;
  const type = rule.type;
  const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
  const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
  if (type === 'pathClass') {
    const glob = Array.isArray(match.glob) ? match.glob.join(', ') : '';
    if (effect.class === 'ignore' || effect.class === 'doc' || effect.class === 'code') {
      return tr(`project.rules.type.pathClass.${effect.class}`, { glob });
    }
    const cls = String(effect.class || '');
    return tr('project.rules.type.pathClass', { glob, cls });
  }
  if (type === 'verifyCommand') {
    const cmd = sbFormatCommandMatch(match);
    if (effect.tier === 'A' || effect.tier === 'B' || effect.tier === 'none') {
      return tr(`project.rules.type.verifyCommand.${effect.tier}`, { cmd });
    }
    const tier = String(effect.tier || '');
    return tr('project.rules.type.verifyCommand', { cmd, tier });
  }
  if (type === 'probeCommand') {
    return tr('project.rules.type.probeCommand', { cmd: sbFormatCommandMatch(match) });
  }
  if (type === 'runnerCoverage') {
    const runner = typeof match.runner === 'string' ? match.runner : '';
    const covers = Array.isArray(effect.covers) ? effect.covers.join(', ') : '';
    return tr('project.rules.type.runnerCoverage', { runner, covers });
  }
  if (type === 'fileDependency') {
    const from = Array.isArray(match.from) ? match.from.join(', ') : '';
    const readBy = Array.isArray(effect.readBy) ? effect.readBy.join(', ') : '';
    return tr('project.rules.type.fileDependency', { from, readBy });
  }
  if (type === 'projectMode') {
    if (effect.mode === 'general' || effect.mode === 'code') {
      return tr(`project.rules.type.projectMode.${effect.mode}`);
    }
    const mode = effect.mode === 'general' ? tr('project.mode.general') : tr('project.mode.code');
    return tr('project.rules.type.projectMode', { mode });
  }
  return String(rule.label || rule.note || rule.id || '');
}

// Turn a glob list into a plain, wildcard-free target phrase for humans (v2 learn UI).
// Examples:
// - `['tmp/**']` -> zh: `tmp 文件夹`, en: `the tmp folder`
// - `['**/*.dat']` -> zh: `.dat 文件`, en: `.dat files`
// - `['tmp/*.ps1']` -> zh: `tmp 里的 .ps1 文件`, en: `.ps1 files in tmp`
function sbHumanGlobTarget(globs, t) {
  const tr = typeof t === 'function' ? t : (k) => k;
  const list = Array.isArray(globs) ? globs.map((g) => String(g || '').trim()).filter(Boolean) : [];
  if (!list.length) return tr('settings.learn.target.files');
  const formatOne = (raw) => {
    const g = raw.replace(/^\.\//, '');
    if (g.endsWith('/**') && !g.slice(0, -3).includes('*')) {
      return tr('settings.learn.target.folder', { name: g.slice(0, -3) });
    }
    if (g.endsWith('/*') && !g.slice(0, -2).includes('*')) {
      return tr('settings.learn.target.folder', { name: g.slice(0, -2) });
    }
    const extOnly = g.match(/^(?:\*\*\/)?\*(\.[A-Za-z0-9_-]+)$/);
    if (extOnly) {
      return tr('settings.learn.target.ext', { ext: extOnly[1] });
    }
    const dirExt = g.match(/^([^*?{}]+)\/\*(\.[A-Za-z0-9_-]+)$/);
    if (dirExt) {
      return tr('settings.learn.target.dirExt', { dir: dirExt[1], ext: dirExt[2] });
    }
    return g.replace(/\/\*\*$/, '').replace(/\/\*$/, '');
  };
  return list.map(formatOne).join(tr('settings.typesJoin'));
}

/**
 * Compact technical expression for the collapsible "Technical details" panel.
 */
function sbRuleTechDetail(rule) {
  if (!rule || typeof rule !== 'object') return '';
  const type = rule.type || '';
  const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
  const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
  if (type === 'pathClass') {
    const globs = Array.isArray(match.glob) ? match.glob.join(', ') : '';
    return `pathClass(${globs}) → ${effect.class || ''}`;
  }
  if (type === 'verifyCommand') {
    return `verifyCommand(${sbFormatCommandMatch(match)}) → ${effect.tier || ''}`;
  }
  if (type === 'probeCommand') {
    return `probeCommand(${sbFormatCommandMatch(match)}) → probe`;
  }
  if (type === 'runnerCoverage') {
    const covers = Array.isArray(effect.covers) ? effect.covers.join(', ') : '';
    return `runnerCoverage(${match.runner || ''}) → ${covers}`;
  }
  if (type === 'fileDependency') {
    const from = Array.isArray(match.from) ? match.from.join(', ') : '';
    const readBy = Array.isArray(effect.readBy) ? effect.readBy.join(', ') : '';
    return `fileDependency(${from}) → ${readBy}`;
  }
  if (type === 'projectMode') {
    return `projectMode → ${effect.mode || ''}`;
  }
  return String(rule.id || '');
}

/**
 * v2 plain-language headline for "What Slate learned" (zero jargon, no raw glob wildcards).
 * Incorporates project scope ("in <project>" / "in any project") directly into the sentence.
 */
function sbLearnPlainText(item, t) {
  if (!item || typeof item !== 'object') return '';
  const tr = typeof t === 'function' ? t : (k) => k;
  const rule = item.rule && typeof item.rule === 'object' ? item.rule : item;
  const isGlobal = item.scope === 'global' || rule.scope === 'global';
  const scopeName = isGlobal
    ? ''
    : (typeof item.projectName === 'string' && item.projectName.trim()
        ? item.projectName.trim()
        : (typeof item.projectId === 'string' && item.projectId.trim() ? item.projectId.trim() : tr('sidebar.project.unassigned')));
  const scopeKey = isGlobal ? 'global' : 'project';
  const type = rule.type;
  const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
  const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};

  if (type === 'pathClass') {
    const target = sbHumanGlobTarget(match.glob, tr);
    const cls = effect.class === 'ignore' || effect.class === 'doc' || effect.class === 'code' ? effect.class : 'ignore';
    return tr(`settings.learn.plain.pathClass.${cls}.${scopeKey}`, { scope: scopeName, target });
  }
  if (type === 'verifyCommand') {
    const cmd = sbFormatCommandMatch(match);
    const tier = effect.tier === 'A' || effect.tier === 'B' || effect.tier === 'none' ? effect.tier : 'none';
    return tr(`settings.learn.plain.verifyCommand.${tier}.${scopeKey}`, { scope: scopeName, cmd });
  }
  if (type === 'probeCommand') {
    const cmd = sbFormatCommandMatch(match);
    return tr(`settings.learn.plain.probeCommand.${scopeKey}`, { scope: scopeName, cmd });
  }
  if (type === 'runnerCoverage') {
    const runner = typeof match.runner === 'string' ? match.runner : '';
    const target = sbHumanGlobTarget(effect.covers, tr);
    return tr(`settings.learn.plain.runnerCoverage.${scopeKey}`, { scope: scopeName, runner, target });
  }
  if (type === 'fileDependency') {
    const target = sbHumanGlobTarget(match.from, tr);
    const readBy = Array.isArray(effect.readBy) ? effect.readBy.join(', ') : '';
    return tr(`settings.learn.plain.fileDependency.${scopeKey}`, { scope: scopeName, target, readBy });
  }
  if (type === 'projectMode') {
    const mode = effect.mode === 'general' ? 'general' : 'code';
    return tr(`settings.learn.plain.projectMode.${mode}`, { scope: scopeName });
  }
  return sbRuleSummaryText(rule, tr);
}

// ---- src/inbox.js
/**
 * Inbox adapter (M11, SPEC §4.2.4, FR-29): read and answer a session's pending approval or
 * question from the Client, through `ctx.uiSession`:
 * - `0.3.0-rc.1+`: `ctx.uiSession.pendingInteractions` (`ReadonlyMap<SessionId, PendingApproval | PendingQuestion>`)
 * - `0.2.2-rc.5`: `ctx.uiSession.sessionStatus` (`ReadonlyMap<SessionId, { pendingInteraction }>`)
 * (probe Q4 / P29).
 *
 * Contract risk: these objects are public classes of the host UI packages
 * (`dsh-client-ui-approval` `PendingApproval`, `dsh-client-ui-user-questions`
 * `PendingQuestion`), not a documented plugin contract. So this adapter:
 *
 * - is pinned to host versions whose shape was verified (`INBOX_VERIFIED_HOSTS`; the Host
 *   reads its version into `capabilities.hostVersion`, src/host-version.js). Any other or
 *   unknown version → `null` here, and the board offers "Open session" only;
 * - checks the shape on every read; a mismatch → `null`;
 * - answers only through the object's own methods, and turns every failure into a rejected
 *   promise the caller shows as "did not take effect, open the session".
 *
 * There is no Host-side approval responder anywhere in Slate (gate X18).
 *
 * Shapes at 0.2.2-rc.5 / 0.3.0-rc.1:
 * - approval: `{ kind: 'approval', key, sessionId, toolName, callId?, reason?, answerable (getter),
 *   answer('allowed-once' | 'rejected') }`;
 * - question / plan-review: `{ kind, key, sessionId, questions: [{ id, question, header?, detail?,
 *   options?: [{ label, description? }], multiSelect? }], callId?, review?, dismissal: 'hide' | 'cancel',
 *   snapshot(): { channel: 'waterfall' | 'rpc' | 'none', closed }, answer({ answers: [{ id, selected, custom? }] }),
 *   dismiss() }`. A question card has no `answerable`; `snapshot().channel !== 'none'` and
 *   `!closed` stand in for it. `dismiss()` on a card keyed by a tool call (`dismissal: 'hide'`)
 *   only hides the composer panel and leaves the request standing, so "Skip" is offered only
 *   for `dismissal: 'cancel'`.
 *
 * Pure helpers (no React, no DOM); concatenated into lib/client.js and imported by tests.
 */

/** Host versions whose `pendingInteraction` shape was verified (unit fixtures + AC-33 live run). */
const INBOX_VERIFIED_HOSTS = Object.freeze(['0.2.2-rc.5', '0.3.0-rc.1']);
const INBOX_DECISIONS = Object.freeze(['allowed-once', 'rejected']);
/** More questions than this, or any free-text question, go to the session instead (§4.2.4). */
const INBOX_MAX_QUESTIONS = 3;
/** No visible change this long after a click → "did not take effect" (§4.2.4). */
const INBOX_SETTLE_MS = 3000;
function inboxHostVerified(version) {
  return typeof version === 'string' && INBOX_VERIFIED_HOSTS.includes(version);
}

function isFn(v) {
  return typeof v === 'function';
}

function str(v, max = 2000) {
  return typeof v === 'string' ? Array.from(v).slice(0, max).join('') : '';
}

function inboxPendingSource(uiSession) {
  if (!uiSession || typeof uiSession !== 'object') return null;
  if (uiSession.pendingInteractions && isFn(uiSession.pendingInteractions.getSnapshot) && isFn(uiSession.pendingInteractions.subscribe)) {
    return { source: uiSession.pendingInteractions, direct: true };
  }
  if (uiSession.sessionStatus && isFn(uiSession.sessionStatus.getSnapshot) && isFn(uiSession.sessionStatus.subscribe)) {
    return { source: uiSession.sessionStatus, direct: false };
  }
  return null;
}

/** The status / pending-interactions snapshot map, or null when `uiSession` is missing or not shaped as expected. */
function inboxStatusMap(uiSession) {
  try {
    const resolved = inboxPendingSource(uiSession);
    if (!resolved) return null;
    const snap = resolved.source.getSnapshot();
    return snap && isFn(snap.get) ? snap : null;
  } catch {
    return null;
  }
}

function readQuestions(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const out = [];
  for (const q of list) {
    if (!q || typeof q.id !== 'string' || !q.id || typeof q.question !== 'string') return null;
    if (q.options !== undefined && !Array.isArray(q.options)) return null;
    const options = [];
    for (const o of q.options || []) {
      if (!o || typeof o.label !== 'string' || !o.label) return null;
      options.push({ label: o.label, description: str(o.description, 200) });
    }
    out.push({ id: q.id, question: str(q.question, 300), header: str(q.header, 60), options, multiSelect: q.multiSelect === true });
  }
  return out;
}

/**
 * Read one session's pending interaction as the inbox can use it.
 * @param {object | null | undefined} uiSession  the Client's `ctx.uiSession`
 * @param {string} sessionId
 * @param {string | null | undefined} hostVersion  `snapshot.capabilities.hostVersion`
 * @returns {null | { kind: 'approval', key: string, toolName: string, reason: string, target: object }
 *   | { kind: 'question' | 'plan-review', key: string, questions: object[], inline: boolean, canSkip: boolean, target: object }}
 *   `null` = nothing answerable here: the board shows "Open session" only.
 */
function inboxRead(uiSession, sessionId, hostVersion) {
  if (!inboxHostVerified(hostVersion) || typeof sessionId !== 'string' || !sessionId) return null;
  const resolved = inboxPendingSource(uiSession);
  if (!resolved) return null;
  let p;
  try {
    const map = resolved.source.getSnapshot();
    if (!map || !isFn(map.get)) return null;
    const entry = map.get(sessionId);
    p = resolved.direct ? entry : entry?.pendingInteraction;
  } catch {
    return null;
  }
  if (!p || typeof p !== 'object' || p.sessionId !== sessionId || typeof p.key !== 'string' || !p.key) return null;
  try {
    if (p.kind === 'approval') {
      if (typeof p.toolName !== 'string' || !isFn(p.answer) || p.answerable !== true) return null;
      if (p.reason !== undefined && typeof p.reason !== 'string') return null;
      return { kind: 'approval', key: p.key, toolName: str(p.toolName, 80), reason: str(p.reason, 2000), target: p };
    }
    if (p.kind === 'question' || p.kind === 'plan-review') {
      if (!isFn(p.answer) || !isFn(p.dismiss) || !isFn(p.snapshot) || p.review !== undefined) return null;
      const snap = p.snapshot();
      if (!snap || snap.closed === true || !['waterfall', 'rpc'].includes(snap.channel)) return null;
      const questions = readQuestions(p.questions);
      if (!questions) return null;
      // Free text (a question without options) or a long batch: answer in the session.
      const inline = questions.length <= INBOX_MAX_QUESTIONS && questions.every((q) => q.options.length > 0);
      return { kind: p.kind, key: p.key, questions, inline, canSkip: p.dismissal === 'cancel', target: p };
    }
  } catch {
    return null;
  }
  return null;
}

/** Subscribe to pending-interaction / status changes; returns an unsubscribe (a no-op when unavailable). */
function inboxSubscribe(uiSession, listener) {
  try {
    const resolved = inboxPendingSource(uiSession);
    if (!resolved) return () => {};
    const off = resolved.source.subscribe(listener);
    return isFn(off) ? off : () => {};
  } catch {
    return () => {};
  }
}

/**
 * The answer batch from per-question selections, or null while a question has none.
 * @param {{ id: string, options: { label: string }[], multiSelect: boolean }[]} questions
 * @param {Record<string, string[]>} selections  question id → selected labels
 */
function inboxBuildAnswers(questions, selections) {
  const answers = [];
  for (const q of questions || []) {
    const labels = new Set(q.options.map((o) => o.label));
    const picked = (Array.isArray(selections?.[q.id]) ? selections[q.id] : []).filter((l) => labels.has(l));
    const selected = q.multiSelect ? [...new Set(picked)] : picked.slice(-1);
    if (!selected.length) return null;
    answers.push({ id: q.id, selected });
  }
  return answers.length ? { answers } : null;
}

/** Answer an approval. Rejects when the decision is not supported or the request moved on. */
async function inboxAnswerApproval(read, decision) {
  if (!read || read.kind !== 'approval' || !INBOX_DECISIONS.includes(decision)) throw new Error('not answerable');
  const p = read.target;
  if (p.answerable !== true) throw new Error('not answerable');
  await p.answer(decision);
}

/** Answer a question / plan review with a full batch (see `inboxBuildAnswers`). */
async function inboxAnswerQuestion(read, batch) {
  if (!read || (read.kind !== 'question' && read.kind !== 'plan-review') || !read.inline) throw new Error('not answerable');
  if (!batch || !Array.isArray(batch.answers) || !batch.answers.length) throw new Error('empty answer');
  await read.target.answer(batch);
}

/** Skip (cancel) a question card the Host never named; others only hide, so they are refused. */
async function inboxSkip(read) {
  if (!read || !read.canSkip) throw new Error('not skippable');
  await read.target.dismiss();
}

// ---- src/away.js
/**
 * Come-back summary (M11, SPEC §2.13, FR-30). Client only, no new RPC.
 *
 * "Away" = every window of this Client is hidden for ≥ 30 minutes; "back" = one of them is
 * shown again. Windows share `localStorage('dsh-slate:away')` (never uploaded):
 *
 *   { v: 1, windows: { [clientId]: { visible, at, checklist? } }, last: { since, until, checklist, checklistBack?, dismissed } | null }
 *
 * - A window going hidden (or closing: `pagehide`) records `{ visible: false, at, checklist }`,
 *   where `checklist` is each project's checked count at that moment.
 * - A visible window refreshes `at` every minute; a visible entry not refreshed for 3 minutes
 *   is a window that closed without saying so and does not count as watching.
 * - Becoming visible: when no other window is visible and the last one hid ≥ 30 minutes ago,
 *   `last` becomes that absence (`since` = when the last window hid, `until` = now, and the
 *   checklist counts recorded then). `checklistBack` = each of those projects' count after coming
 *   back, recorded project by project from the first snapshot (after the stale one this window
 *   held) where that project's checklist has loaded: a number when its status is `ok`, null when
 *   it settled on a hint (no file / no boxes). A project whose checklist is not loaded yet (fresh
 *   Host start) has no key and is retried on the next snapshot. `last` stays until ✕ or the user's first action after coming back
 *   (`dismissed`, snapshot `userActedAt`), or the next absence.
 *
 * The summary itself (`awaySummary`) counts only what happened between `since` and `until`
 * (user 2026-12-01): `doneAt`, `stateAt`, reminder `at`, checklist `checklist` → `checklistBack`.
 * Nothing happened → no banner; "waiting" alone never shows one.
 *
 * Pure helpers; concatenated into lib/client.js and imported by tests.
 */
const AWAY_STORAGE_KEY = 'dsh-slate:away';
const AWAY_MS = 30 * 60_000;
const AWAY_HEARTBEAT_MS = 60_000;
const AWAY_WINDOW_STALE_MS = 3 * 60_000;
const AWAY_HIDDEN_KEEP_MS = 7 * 24 * 3_600_000;
const AWAY_WINDOWS_MAX = 20;

function awayEmpty() {
  return { v: 1, windows: {}, last: null };
}

function awayFinite(n) {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

function awayCleanChecklist(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [k, v] of Object.entries(value)) if (typeof k === 'string' && Number.isInteger(v) && v >= 0) out[k] = v;
  return out;
}

/** `checklistBack`: a count, or null for a checklist that loaded without a usable count. */
function awayCleanBack(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [k, v] of Object.entries(value)) if (v === null || (Number.isInteger(v) && v >= 0)) out[k] = v;
  return out;
}

/** Parse the stored state; anything malformed reads as empty. */
function awayParse(raw) {
  try {
    const s = typeof raw === 'string' ? JSON.parse(raw) : null;
    if (!s || typeof s !== 'object' || s.v !== 1) return awayEmpty();
    const windows = {};
    for (const [id, w] of Object.entries(s.windows && typeof s.windows === 'object' ? s.windows : {})) {
      if (!w || typeof w !== 'object' || !awayFinite(w.at)) continue;
      windows[id] = { visible: w.visible === true, at: w.at, ...(w.visible === true ? {} : { checklist: awayCleanChecklist(w.checklist) }) };
    }
    const l = s.last;
    const last = l && awayFinite(l.since) && awayFinite(l.until) && l.until >= l.since
      ? {
        since: l.since,
        until: l.until,
        checklist: awayCleanChecklist(l.checklist),
        ...(l.checklistBack && typeof l.checklistBack === 'object' ? { checklistBack: awayCleanBack(l.checklistBack) } : {}),
        dismissed: l.dismissed === true,
      }
      : null;
    return { v: 1, windows, last };
  } catch {
    return awayEmpty();
  }
}

/** Drop closed windows: visible entries without a heartbeat, hidden ones older than a week. */
function awayPrune(state, now) {
  const windows = {};
  const entries = Object.entries(state.windows)
    .filter(([, w]) => (w.visible ? now - w.at <= AWAY_WINDOW_STALE_MS : now - w.at <= AWAY_HIDDEN_KEEP_MS))
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, AWAY_WINDOWS_MAX);
  for (const [id, w] of entries) windows[id] = w;
  return { ...state, windows };
}

/** Each project's checked count, from a snapshot (projects without a usable checklist are left out). */
function awayChecklistCounts(snapshot) {
  const out = {};
  for (const p of Array.isArray(snapshot?.projects) ? snapshot.projects : []) {
    const ck = p?.checklist;
    if (p && typeof p.projectId === 'string' && ck && ck.status === 'ok' && Number.isInteger(ck.done)) out[p.projectId] = ck.done;
  }
  return out;
}

/** This window was hidden (or is closing). */
function awayOnHidden(state, { clientId, now, checklist }) {
  const next = awayPrune(state, now);
  next.windows = { ...next.windows, [clientId]: { visible: false, at: now, checklist: awayCleanChecklist(checklist) } };
  return next;
}

/** A visible window's heartbeat. */
function awayHeartbeat(state, { clientId, now }) {
  const next = awayPrune(state, now);
  next.windows = { ...next.windows, [clientId]: { visible: true, at: now } };
  return next;
}

/**
 * This window became visible (or loaded visible). Returns the new state and the absence that
 * just ended, if any.
 */
function awayOnVisible(state, { clientId, now }) {
  const pruned = awayPrune(state, now);
  let returned = null;
  const others = Object.entries(pruned.windows).filter(([id]) => id !== clientId).map(([, w]) => w);
  if (!others.some((w) => w.visible)) {
    const hidden = Object.values(pruned.windows).filter((w) => !w.visible);
    // When the last window hid; this window's own entry counts only if it was hidden.
    const lastHid = hidden.reduce((best, w) => (!best || w.at > best.at ? w : best), null);
    if (lastHid && now - lastHid.at >= AWAY_MS) returned = { since: lastHid.at, until: now, checklist: lastHid.checklist || {}, dismissed: false };
  }
  const next = { ...pruned, windows: { ...pruned.windows, [clientId]: { visible: true, at: now } } };
  if (returned) next.last = returned;
  return { state: next, returned };
}

/** ✕, or the user's first action after coming back: hide the banner until the next absence. */
function awayDismiss(state) {
  return state.last ? { ...state, last: { ...state.last, dismissed: true } } : state;
}

/** Projects counted when you left whose count after coming back is not known yet. */
function awayPendingBack(last) {
  if (!last) return [];
  const back = last.checklistBack || {};
  return Object.keys(last.checklist || {}).filter((pid) => !Object.prototype.hasOwnProperty.call(back, pid));
}

/**
 * Record, project by project, the checked count after coming back (user 2026-12-01). Only
 * projects counted when you left; only once each; a project whose checklist has not loaded
 * in this snapshot (null, missing) waits for the next one. Stops once every project is known
 * or the banner is closed. Returns the same object when nothing new was learned.
 */
function awayOnBackSnapshot(state, snapshot) {
  const l = state.last;
  if (!l || l.dismissed || !snapshot) return state;
  const pending = awayPendingBack(l);
  if (!pending.length) return state;
  const byId = new Map((Array.isArray(snapshot.projects) ? snapshot.projects : []).filter((p) => p && typeof p.projectId === 'string').map((p) => [p.projectId, p]));
  const learned = {};
  for (const pid of pending) {
    const ck = byId.get(pid)?.checklist;
    if (!ck || typeof ck !== 'object' || typeof ck.status !== 'string') continue;
    learned[pid] = ck.status === 'ok' && Number.isInteger(ck.done) ? ck.done : null;
  }
  if (!Object.keys(learned).length) return state;
  return { ...state, last: { ...l, checklistBack: { ...(l.checklistBack || {}), ...learned } } };
}

/**
 * Whether the user acted after coming back (user 2026-12-01): the Host's `userActedAt`
 * (a message the user sent, an approval they decided, a question they answered; never a
 * model's own step, a follow-up wake or another plugin's note) is later than `until`.
 */
function awayUserActed(last, snapshot) {
  if (!last || last.dismissed) return false;
  const at = awayMs(snapshot?.userActedAt);
  return at > last.until;
}

/** `N 分钟` / `N 小时` / `N 天` (§2.13), rounded down, at least one minute. */
function awayDurationText(t, ms) {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) return t(minutes === 1 ? 'away.minutes.one' : 'away.minutes.other', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t(hours === 1 ? 'away.hours.one' : 'away.hours.other', { n: hours });
  const days = Math.floor(hours / 24);
  return t(days === 1 ? 'away.days.one' : 'away.days.other', { n: days });
}

function awayMs(iso) {
  const ms = typeof iso === 'string' ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) ? ms : 0;
}

const AWAY_WAITING_STATES = new Set(['approval', 'question', 'interrupted']);

/**
 * The banner's numbers (§2.13 content), for one project (`projectId`) or all (`null`). Only
 * events between `since` and `until` count (user 2026-12-01), so what happens after coming
 * back never changes the banner:
 * - done / verified: sessions now `done` whose `doneAt` is in the absence (verified = the
 *   Host's `verified`: last check passed, no code change after it);
 * - failing / errors: sessions now `failing` / `error` whose `stateAt` is in the absence;
 * - reminders / unanswered: reminder log entries whose `at` is in the absence;
 * - checklist: this project's checked count when you left → after you came back (project view;
 *   left out while the count after coming back is still loading, so a banner with nothing else
 *   to say waits for it);
 * - waiting: sessions that need you now (approval, question, interrupted, or escalated while
 *   not failing / error). Shown alongside, never a reason for the banner on its own.
 * Returns null when nothing happened in the absence.
 * @returns {null | { sinceMs, untilMs, durationText, done, verified, failing, errors, waiting, checklistFrom, checklistTo, reminders, unanswered }}
 */
function awaySummary(t, snapshot, last, { projectId = null } = {}) {
  if (!last || last.dismissed || !snapshot) return null;
  const since = last.since;
  const until = last.until;
  const during = (ms) => ms >= since && ms <= until;
  const inScope = (pid) => projectId === null || pid === projectId;
  let done = 0;
  let verified = 0;
  let failing = 0;
  let errors = 0;
  let waiting = 0;
  for (const s of Array.isArray(snapshot.sessions) ? snapshot.sessions : []) {
    if (!s || !inScope(s.projectId)) continue;
    if (s.state === 'done' && during(awayMs(s.doneAt || s.stateAt))) {
      done += 1;
      if (s.verified === true) verified += 1;
    } else if (s.state === 'failing' && during(awayMs(s.stateAt))) failing += 1;
    else if (s.state === 'error' && during(awayMs(s.stateAt))) errors += 1;
    else if (AWAY_WAITING_STATES.has(s.state) || (s.escalated === true && s.state !== 'failing' && s.state !== 'error')) waiting += 1;
  }
  let reminders = 0;
  let unanswered = 0;
  let checklistFrom = NaN;
  let checklistTo = NaN;
  const back = last.checklistBack || {};
  for (const p of Array.isArray(snapshot.projects) ? snapshot.projects : []) {
    if (!p || !inScope(p.projectId)) continue;
    for (const e of Array.isArray(p.reminderLog) ? p.reminderLog : []) {
      if (!e || !during(awayMs(e.at))) continue;
      reminders += 1;
      if (e.response === 'none') unanswered += 1;
    }
    if (projectId !== null && Number.isInteger(last.checklist?.[p.projectId])) {
      // Only the count after coming back; never today's count (it may include later ticks).
      if (Number.isInteger(back[p.projectId])) {
        checklistFrom = last.checklist[p.projectId];
        checklistTo = back[p.projectId];
      }
    }
  }
  const checklistMoved = Number.isFinite(checklistFrom) && checklistTo !== checklistFrom;
  // Nothing to report: no banner — unless this project's checklist count after coming back is
  // still loading; then the decision waits for it (null for now, re-checked on the next snapshot).
  if (!done && !failing && !errors && !reminders && !checklistMoved) return null;
  return {
    sinceMs: since,
    untilMs: until,
    durationText: awayDurationText(t, until - since),
    done,
    verified,
    failing,
    errors,
    waiting,
    checklistFrom,
    checklistTo,
    reminders,
    unanswered,
  };
}

// ---- src/ui/sidebar.js
// DSH-Slate right sidebar "Projects" tab (SPEC §4.2–§4.7). M3-owned.
// Concatenated into lib/client.js after src/client.js (which defines `React` and `h`) and
// src/ui/model.js (the pure `sb*` helpers). Not an ES module: no import / export here.

const {
  useCallback: sbUseCallback,
  useEffect: sbUseEffect,
  useMemo: sbUseMemo,
  useRef: sbUseRef,
  useState: sbUseState,
} = React;

const SB_VIEW_KEY = 'dsh-slate:view';
const SB_COLLAPSED_KEY = 'dsh-slate:collapsed';
const SB_FREEZE_RELEASE_MS = 150;
// 知道了 lets the next newer snapshot through a hover freeze (§4.5); the pass lapses after this.
const SB_ACK_PASS_MS = 3000;
const SB_TICK_MS = 30_000;
const SB_REFRESH_ERROR_MS = 3000;
const SB_NOTICE_MS = 4000;

function sbReadStorage(key, fallback) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    return raw === null || raw === undefined ? fallback : raw;
  } catch {
    return fallback;
  }
}

function sbWriteStorage(key, value) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable (private mode, sandbox); the UI keeps working.
  }
}

function sbReadCollapsed() {
  try {
    const parsed = JSON.parse(sbReadStorage(SB_COLLAPSED_KEY, '{}'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const SB_ERROR_KEYS = {
  'slate/state-unreadable': 'sidebar.error.stateUnreadable',
  'slate/state-newer': 'sidebar.error.stateNewer',
  'slate/rules-file-unreadable': 'sidebar.error.rulesUnreadable',
  'slate/history-incomplete': 'sidebar.error.historyIncomplete',
};

function sbErrorMessage(t, err) {
  const key = err && typeof err.code === 'string' ? SB_ERROR_KEYS[err.code] : '';
  if (key) return t(key);
  const msg = err && typeof err.message === 'string' ? err.message.trim() : '';
  return msg || t('sidebar.error.generic');
}

function sbProtocol() {
  try {
    return typeof location !== 'undefined' ? String(location.protocol || '') : '';
  } catch {
    return '';
  }
}

function sbToIdSet(value) {
  if (!value) return new Set();
  if (value instanceof Set) return value;
  if (Array.isArray(value)) return new Set(value);
  if (typeof value[Symbol.iterator] === 'function') return new Set([...value]);
  if (typeof value === 'object') return new Set(Object.keys(value).filter((k) => value[k]));
  return new Set();
}

function SbIcon({ name }) {
  if (name === 'refresh') {
    return h(
      'svg',
      { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
      h('path', {
        d: 'M13.2 6.4A5.5 5.5 0 1 0 13.5 9',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
      }),
      h('path', { d: 'M13.6 2.8v3.8H9.8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' })
    );
  }
  return null;
}

/* ------------------------------------------------------------------ header */

function SbHeader({ t, view, setView, snapshot, failures, headerNow, refreshing, refreshFailed, onRefresh }) {
  let updatedText = '';
  let updatedError = false;
  if (refreshFailed) {
    updatedText = t('sidebar.updatedFailed');
    updatedError = true;
  } else if (failures >= 2) {
    updatedText = t('shell.unavailable');
  } else if (snapshot) {
    const at = sbSnapshotUpdatedAt(snapshot);
    const label = at ? sbFormatTime(t, at, headerNow) : '';
    updatedText = label ? t('sidebar.updated', { time: label }) : '';
  }
  const segBtn = (id, label) =>
    h(
      'button',
      {
        key: id,
        type: 'button',
        className: 'sl-seg-btn',
        'data-view': id,
        'data-active': view === id ? 'true' : 'false',
        'aria-pressed': view === id ? 'true' : 'false',
        onClick: () => setView(id),
      },
      label
    );
  return h(
    'div',
    { className: 'sl-head' },
    h(
      'div',
      { className: 'sl-seg', role: 'group', 'aria-label': t('sidebar.view.label') },
      segBtn('current', t('sidebar.view.current')),
      segBtn('all', t('sidebar.view.all'))
    ),
    h(
      'div',
      { className: 'sl-head-right' },
      updatedText
        ? h('span', { className: 'sl-updated', 'data-error': updatedError ? 'true' : 'false', 'aria-live': 'polite' }, updatedText)
        : null,
      h(
        'button',
        {
          type: 'button',
          className: 'sl-refresh-btn',
          'aria-label': t('sidebar.refresh'),
          title: t('sidebar.refresh'),
          'aria-busy': refreshing ? 'true' : 'false',
          onClick: onRefresh,
        },
        h(SbIcon, { name: 'refresh' })
      )
    )
  );
}

/* --------------------------------------------------- away summary slot (§2.13, data: M11) */

/**
 * "You were away" banner (§4.2.1 ①). M9 places it; M11 computes `away` from the
 * snapshot and `localStorage('dsh-slate:away')`. Only non-zero parts are shown.
 * `away`: { durationText, done, verified, failing, errors, waiting, checklistFrom, checklistTo, reminders, unanswered }
 */
function SbAwayBanner({ t, away, onClose }) {
  if (!away) return null;
  const num = (n) => h('span', { className: 'sl-away-num' }, String(n));
  const parts = [];
  if (away.done > 0) parts.push(h('span', { key: 'done' }, ...sbAwayText(t, 'away.done', away.done, num), away.verified > 0 ? t('away.verified', { k: away.verified }) : null));
  if (away.failing > 0) parts.push(h('span', { key: 'failing', className: 'sl-away-err' }, ...sbAwayText(t, 'away.failing', away.failing, num)));
  if (away.errors > 0) parts.push(h('span', { key: 'errors', className: 'sl-away-err' }, ...sbAwayText(t, 'away.errors', away.errors, num)));
  if (away.waiting > 0) parts.push(h('span', { key: 'waiting' }, ...sbAwayText(t, 'away.waiting', away.waiting, num)));
  if (Number.isFinite(away.checklistFrom) && Number.isFinite(away.checklistTo) && away.checklistTo !== away.checklistFrom) {
    parts.push(h('span', { key: 'ck' }, t('away.checklist'), ' ', num(`${away.checklistFrom} → ${away.checklistTo}`)));
  }
  if (away.reminders > 0) parts.push(h('span', { key: 'rem' }, ...sbAwayText(t, 'away.reminders', away.reminders, num), away.unanswered > 0 ? t('away.unanswered', { u: away.unanswered }) : null));
  const joined = [];
  parts.forEach((p, i) => {
    if (i) joined.push(h('span', { key: `sep${i}`, className: 'sl-away-sep' }, ' · '));
    joined.push(p);
  });
  return h(
    'div',
    { className: 'sl-away', role: 'status', 'data-section': 'away' },
    h('div', { className: 'sl-away-main' }, h('div', { className: 'sl-away-title' }, t('away.title', { time: away.durationText || '' })), joined.length ? h('div', { className: 'sl-away-sum' }, joined) : null),
    h('button', { type: 'button', className: 'sl-away-x', 'aria-label': t('away.close'), title: t('away.close'), onClick: onClose }, '✕')
  );
}

/** `{n}` rendered as a monospace number inside a localized phrase. */
function sbAwayText(t, key, n, num) {
  const text = t(key, { n: '\u0000' });
  const [head, tail = ''] = text.split('\u0000');
  return [head, num(n), tail];
}

/* ------------------------------------------------------------- project card (§4.2.1 ②) */

const SB_CHECK_SVG = () =>
  h(
    'svg',
    { viewBox: '0 0 12 12', 'aria-hidden': 'true' },
    h('path', { d: 'M2.5 6.3l2.3 2.3 4.7-5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' })
  );

/** Text with `code` spans (hint copy quotes `- [ ]` / `- [x]`). */
function sbCodeText(text) {
  return String(text)
    .split('`')
    .map((part, i) => (i % 2 ? h('code', { key: i, className: 'sl-code' }, part) : part));
}

function sbBaseName(file) {
  const parts = String(file || '').split('/');
  return parts[parts.length - 1] || '';
}

function sbCkErrorText(t, err) {
  if (err?.code === 'slate/conflict') return t('checklist.error.conflict');
  if (err?.code === 'slate/invalid-file') return t('checklist.error.invalidFile');
  if (err?.code === 'slate/checklist-changed') return t('checklist.error.changed');
  return t('sidebar.action.failed', { message: sbErrorMessage(t, err) });
}

/** Inline "file (project-relative) + optional section" editor (§2.12.5). */
function SbChecklistSource({ t, project, ck, onWrite, onDone }) {
  const [file, setFile] = sbUseState(() => (ck?.manual && ck.file ? ck.file : ''));
  const [section, setSection] = sbUseState(() => (ck?.manual && ck.section ? ck.section : ''));
  const [busy, setBusy] = sbUseState(false);
  const [error, setError] = sbUseState('');
  const save = async () => {
    if (busy || !file.trim()) return;
    setBusy(true);
    setError('');
    try {
      const payload = { projectId: project.projectId, file: file.trim(), section: section.trim() || null };
      if (Number.isInteger(project.revision)) payload.revision = project.revision;
      await onWrite('setChecklistSource', payload);
      onDone(true);
    } catch (err) {
      setError(sbCkErrorText(t, err));
    } finally {
      setBusy(false);
    }
  };
  const onKey = (e) => {
    if (e.key === 'Enter' && !e.nativeEvent?.isComposing) {
      e.preventDefault();
      void save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onDone(false);
    }
  };
  return h(
    'div',
    { className: 'sl-ck-source', 'data-ck-source': 'true' },
    h('input', { className: 'sl-input', type: 'text', value: file, maxLength: 200, autoFocus: true, disabled: busy, placeholder: t('checklist.source.file'), 'aria-label': t('checklist.source.file'), onChange: (e) => setFile(e.target.value), onKeyDown: onKey }),
    h('input', { className: 'sl-input', type: 'text', value: section, maxLength: 120, disabled: busy, placeholder: t('checklist.source.section'), 'aria-label': t('checklist.source.section'), onChange: (e) => setSection(e.target.value), onKeyDown: onKey }),
    h(
      'div',
      { className: 'sl-ck-source-actions' },
      h('button', { type: 'button', className: 'sl-btn-sm is-primary', disabled: busy || !file.trim(), onClick: () => void save() }, busy ? t('sidebar.action.working') : t('checklist.source.save')),
      h('button', { type: 'button', className: 'sl-btn-sm', disabled: busy, onClick: () => onDone(false) }, t('checklist.source.cancel')),
      ck?.manual
        ? h(
            'button',
            {
              type: 'button',
              className: 'sl-text-btn',
              disabled: busy,
              onClick: async () => {
                setBusy(true);
                setError('');
                try {
                  const payload = { projectId: project.projectId };
                  if (Number.isInteger(project.revision)) payload.revision = project.revision;
                  await onWrite('clearChecklistSource', payload);
                  onDone(true);
                } catch (err) {
                  setError(sbCkErrorText(t, err));
                } finally {
                  setBusy(false);
                }
              },
            },
            t('checklist.source.clear')
          )
        : null
    ),
    error ? h('div', { className: 'sl-inline-error', role: 'alert' }, error) : null
  );
}

/** One faint hint line with inline text buttons (§2.12.5). */
function SbChecklistHint({ t, project, ck, mode, ctx, onWrite, setNote }) {
  const [editing, setEditing] = sbUseState(false);
  const [busy, setBusy] = sbUseState(false);
  const [error, setError] = sbUseState('');
  const kind = mode;
  const markShown = () => onWrite('setChecklistHint', { projectId: project.projectId, kind, action: 'shown' }).catch(() => {});
  const ask = async (askKind) => {
    if (busy || !ctx.currentSessionId) return;
    setBusy(true);
    setError('');
    try {
      const res = await ctx.callRpc('askChecklist', { projectId: project.projectId, sessionId: ctx.currentSessionId, kind: askKind, locale: ctx.locale });
      const delivery = ['prompted', 'queued', 'board', 'spawned'].includes(res?.delivery) ? res.delivery : 'prompted';
      setNote(t(`checklist.ask.${delivery}`));
    } catch (err) {
      setError(sbCkErrorText(t, err));
    } finally {
      setBusy(false);
    }
  };
  const off = () => {
    setBusy(true);
    onWrite('setChecklistHint', { projectId: project.projectId, kind, action: 'off' })
      .catch((err) => setError(sbCkErrorText(t, err)))
      .finally(() => setBusy(false));
  };
  let text = '';
  if (kind === 'nofile') text = t('checklist.hint.nofile');
  else if (kind === 'nobox') text = t('checklist.hint.nobox', { file: ck.file || '' });
  else text = t('checklist.hint.nosection', { file: ck.file || '', section: ck.section || '' });
  const btn = (key, label, onClick, extra = {}) =>
    h('button', { key, type: 'button', className: 'sl-ck-hint-btn', 'data-hint-action': key, disabled: busy || extra.disabled, onClick }, label);
  const buttons = [];
  if (kind === 'nofile') buttons.push(btn('create', t('checklist.hint.create'), () => void ask('create'), { disabled: !ctx.currentSessionId || !ctx.canAsk }));
  if (kind === 'nobox') buttons.push(btn('organize', t('checklist.hint.organize'), () => void ask('organize'), { disabled: !ctx.currentSessionId || !ctx.canAsk }));
  buttons.push(btn('specify', kind === 'nosection' ? t('checklist.hint.respecify') : t('checklist.hint.specify'), () => setEditing(true)));
  buttons.push(btn('off', t('checklist.hint.off'), off));
  const joined = [];
  buttons.forEach((b, i) => {
    if (i) joined.push(h('span', { key: `d${i}`, className: 'sl-ck-hint-dot', 'aria-hidden': 'true' }, '·'));
    joined.push(b);
  });
  return h(
    'div',
    { className: 'sl-ck-hint-wrap', 'data-hint': kind },
    h('div', { className: 'sl-ck-hint', role: 'note' }, h('span', { className: 'sl-ck-hint-text' }, ...sbCodeText(text)), ' ', joined),
    editing
      ? h(SbChecklistSource, {
          t,
          project,
          ck,
          onWrite,
          onDone: (saved) => {
            setEditing(false);
            if (saved) void markShown();
          },
        })
      : null,
    error ? h('div', { className: 'sl-inline-error', role: 'alert' }, error) : null
  );
}

function SbChecklistItem({ t, item, ck, next, project, ctx, dispatchOpen, setDispatchOpen }) {
  const [brief, setBrief] = sbUseState('');
  const [busy, setBusy] = sbUseState(false);
  const [error, setError] = sbUseState('');
  const isNext = !item.done && item.index === next;
  const canGo = !item.done && !item.dispatched && ctx.canDispatchNew;
  // §2.12.4 (user 2026-12-02): fill the mounted session's composer, never send. Any item,
  // checked or not: the point is to correct what the item says.
  const canEdit = sbCanEditHere({ currentSessionId: ctx.currentSessionId, sessionProjectId: ctx.sessionProjectId, projectId: project.projectId, inputActions: ctx.inputActions });
  const editHere = () => {
    setError('');
    if (!sbInsertIntoComposer(ctx.inputActions, sbEditHereText(t, ck.file, item.text))) setError(t('checklist.editHere.busy'));
  };
  const open = () => {
    setBrief(t('checklist.dispatch.brief', { file: ck.file || '', n: item.index, text: item.text }));
    setError('');
    setDispatchOpen(item.index);
  };
  const send = async () => {
    const text = brief.trim().slice(0, 2000);
    if (!text || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await ctx.callRpc('dispatchSession', {
        projectId: project.projectId,
        brief: text,
        checklistItem: { file: ck.file, index: item.index, textHash: sbChecklistTextHash(item.text) },
      });
      setDispatchOpen(0);
      if (res && typeof res.sessionId === 'string' && res.sessionId) ctx.navigate(res.sessionId, { force: true });
    } catch (err) {
      setError(sbCkErrorText(t, err));
    } finally {
      setBusy(false);
    }
  };
  const row = h(
    'li',
    {
      key: `i${item.index}`,
      className: `sl-ck-item${isNext ? ' is-next' : ''}`,
      'data-index': item.index,
      'data-done': item.done ? 'true' : 'false',
      'data-next': isNext ? 'true' : undefined,
      tabIndex: canGo || canEdit ? 0 : undefined,
    },
    h('span', { className: 'sl-ck-box', 'aria-hidden': 'true' }, item.done ? SB_CHECK_SVG() : null),
    h('span', { className: 'sl-ck-text', title: item.text }, item.text),
    h('span', { className: 'sl-visually-hidden' }, item.done ? t('checklist.item.done') : t('checklist.item.open')),
    isNext ? h('span', { className: 'sl-ck-tag is-solid' }, t('checklist.next')) : null,
    item.dispatched ? h('span', { className: 'sl-ck-tag', 'data-tag': 'dispatched' }, t('checklist.dispatched')) : null,
    (canEdit || canGo) && dispatchOpen !== item.index
      ? h(
        'span',
        { className: 'sl-ck-acts' },
        canEdit ? h('button', { type: 'button', className: 'sl-ck-edit', 'data-action': 'ck-edit-here', onClick: editHere }, t('checklist.editHere')) : null,
        canGo ? h('button', { type: 'button', className: 'sl-ck-go', 'data-action': 'ck-dispatch', onClick: open }, t('checklist.dispatch.open')) : null
      )
      : null
  );
  const editError = error && dispatchOpen !== item.index
    ? h('li', { key: `e${item.index}`, className: 'sl-ck-dispatch', 'data-ck-edit-error': item.index }, h('div', { className: 'sl-inline-error', role: 'alert' }, error))
    : null;
  if (dispatchOpen !== item.index) return editError ? [row, editError] : row;
  return [
    row,
    h(
      'li',
      { key: `d${item.index}`, className: 'sl-ck-dispatch', 'data-ck-dispatch': item.index },
      h('span', { className: 'sl-ck-dispatch-label' }, t('checklist.dispatch.label')),
      h('textarea', {
        className: 'sl-textarea',
        rows: 3,
        value: brief,
        maxLength: 2000,
        autoFocus: true,
        disabled: busy,
        'aria-label': t('checklist.dispatch.label'),
        onChange: (e) => setBrief(e.target.value),
        onKeyDown: (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setDispatchOpen(0);
          } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void send();
          }
        },
      }),
      h(
        'div',
        { className: 'sl-ck-dispatch-actions' },
        h('button', { type: 'button', className: 'sl-btn-sm is-primary', 'data-action': 'ck-dispatch-send', disabled: busy || !brief.trim(), onClick: () => void send() }, busy ? t('sidebar.action.working') : t('checklist.dispatch.send')),
        h('button', { type: 'button', className: 'sl-btn-sm', disabled: busy, onClick: () => setDispatchOpen(0) }, t('checklist.dispatch.cancel'))
      ),
      error ? h('div', { className: 'sl-inline-error', role: 'alert' }, error) : null
    ),
  ];
}

/** Checklist middle window, progress row and "expand all" (§2.12.3). */
function SbChecklist({ t, project, ck, ctx, onWrite }) {
  const [all, setAll] = sbUseState(false);
  const [full, setFull] = sbUseState({ status: 'idle', items: [], truncated: false });
  const [dispatchOpen, setDispatchOpen] = sbUseState(0);
  const [editing, setEditing] = sbUseState(false);
  const fileKey = `${ck.file}|${ck.section || ''}|${ck.done}/${ck.total}`;

  sbUseEffect(() => {
    if (!all) return undefined;
    let alive = true;
    setFull((f) => ({ ...f, status: f.items.length ? 'ready' : 'loading' }));
    ctx
      .callRpc('getChecklist', { projectId: project.projectId })
      .then((res) => alive && setFull({ status: 'ready', items: Array.isArray(res?.items) ? res.items : [], truncated: res?.truncated === true }))
      .catch(() => alive && setFull({ status: 'failed', items: [], truncated: false }));
    return () => {
      alive = false;
    };
  }, [all, project.projectId, fileKey, ctx.callRpc]);

  const ratio = sbChecklistRatio(ck);
  const gaps = sbChecklistGaps(ck);
  const label = t('checklist.barLabel', { a: ck.done, b: ck.total });
  const pathTitle = ck.section ? `${ck.file} › ${ck.section}` : ck.file;
  const expand = () => setAll(true);
  const gap = (key, text) => h('li', { key, className: 'sl-ck-gap-li' }, h('button', { type: 'button', className: 'sl-ck-gap', 'data-gap': key, onClick: expand }, text));

  let items;
  if (all) {
    if (full.status === 'loading') items = [h('li', { key: 'loading', className: 'sl-ck-note' }, t('sidebar.detail.loading'))];
    else if (full.status === 'failed') items = [h('li', { key: 'failed', className: 'sl-ck-note' }, t('checklist.loadFailed'))];
    else items = full.items.map((it) => h(SbChecklistItem, { key: it.index, t, item: it, ck, next: ck.next, project, ctx, dispatchOpen, setDispatchOpen }));
  } else {
    items = [];
    if (gaps.allDone) items.push(gap('all-done', t('checklist.gap.allDone', { n: ck.total })));
    else if (gaps.before > 0) items.push(gap('before', gaps.beforeAllDone ? t('checklist.gap.beforeDone', { n: gaps.before }) : t('checklist.gap.before', { n: gaps.before })));
    for (const it of ck.window) items.push(h(SbChecklistItem, { key: it.index, t, item: it, ck, next: ck.next, project, ctx, dispatchOpen, setDispatchOpen }));
    if (!gaps.allDone && gaps.after > 0) items.push(gap('after', gaps.afterHasDone ? t('checklist.gap.after', { n: gaps.after }) : t('checklist.gap.afterOpen', { n: gaps.after })));
  }

  return h(
    'div',
    { className: 'sl-ck', 'data-checklist': 'ok' },
    h(
      'div',
      { className: 'sl-ck-prog' },
      h('span', { className: 'sl-ck-count' }, `${ck.done}/${ck.total}`),
      h('span', { className: 'slate-ck-bar', role: 'img', 'aria-label': label, title: label }, h('i', { style: { width: `${Math.round(ratio * 1000) / 10}%` } })),
      h('span', { className: 'sl-ck-file', title: pathTitle }, sbBaseName(ck.file)),
      all ? h('button', { type: 'button', className: 'sl-text-btn', 'data-action': 'ck-specify', onClick: () => setEditing((v) => !v) }, t('checklist.hint.specify')) : null,
      h('button', { type: 'button', className: 'sl-text-btn', 'data-action': 'ck-all', 'aria-expanded': all ? 'true' : 'false', onClick: () => { setAll(!all); setEditing(false); } }, all ? t('checklist.collapse') : t('checklist.expandAll'))
    ),
    editing ? h(SbChecklistSource, { t, project, ck, onWrite, onDone: () => setEditing(false) }) : null,
    h('ul', { className: `sl-ck-list${all ? ' is-all' : ''}` }, items),
    all && full.truncated ? h('div', { className: 'sl-ck-note' }, t('checklist.truncated')) : null,
    !all && ck.truncated ? h('div', { className: 'sl-ck-note' }, t('checklist.truncated')) : null
  );
}

function SbBackgroundLine({ t, background }) {
  const [open, setOpen] = sbUseState(false);
  const first = String(background.text).split(/(?<=[。！？.!?])\s*/)[0] || background.text;
  return h(
    'div',
    { className: 'sl-pc-bg-wrap', 'data-section': 'background' },
    h(
      'button',
      { type: 'button', className: 'sl-pc-bg', 'aria-expanded': open ? 'true' : 'false', onClick: () => setOpen(!open) },
      h('span', { className: 'sl-pc-bg-k' }, t('sidebar.background.label')),
      h('span', { className: 'sl-pc-bg-v' }, open ? '' : first),
      h('span', { className: 'sl-pc-bg-src' }, t('sidebar.background.source')),
      h('span', { className: 'sl-chev', 'aria-hidden': 'true' }, open ? '▾' : '▸')
    ),
    open ? h('div', { className: 'sl-bg-body' }, background.text) : null
  );
}

function SbProjectRulesDrawer({ t, project, ctx }) {
  const [open, setOpen] = sbUseState(false);
  const [state, setState] = sbUseState({ status: 'idle', rules: [], suggestions: [], fileError: false });
  const [busyId, setBusyId] = sbUseState('');
  const [error, setError] = sbUseState('');
  const rulesCount = Number.isFinite(project?.rulesCount) ? project.rulesCount : 0;
  const suggestionsCount = Number.isFinite(project?.suggestionsCount) ? project.suggestionsCount : 0;
  const fileError = Boolean(project?.rulesFileError || state.fileError);

  const load = sbUseCallback(() => {
    if (!project?.projectId) return undefined;
    let alive = true;
    setState((prev) => ({ ...prev, status: prev.rules.length || prev.suggestions.length ? 'ready' : 'loading' }));
    setError('');
    ctx.api
      .getRules({ projectId: project.projectId })
      .then((res) => {
        if (!alive) return;
        const rules = Array.isArray(res?.rules) ? res.rules : [];
        const suggestions = (Array.isArray(res?.suggestions) ? res.suggestions : []).filter((s) => !s.status || s.status === 'suggestion');
        setState({ status: 'ready', rules, suggestions, fileError: Boolean(res?.fileError) });
      })
      .catch((err) => {
        if (!alive) return;
        setState((prev) => ({ ...prev, status: 'failed' }));
        setError(sbErrorMessage(t, err));
      });
    return () => {
      alive = false;
    };
  }, [project?.projectId, ctx.api, t]);

  sbUseEffect(() => {
    if (!open) return undefined;
    return load();
  }, [open, load, rulesCount, suggestionsCount]);

  if (!project?.projectId || (rulesCount <= 0 && suggestionsCount <= 0 && !fileError)) return null;

  const act = async (id, fn) => {
    if (busyId) return;
    setBusyId(id);
    setError('');
    ctx.letNextThrough?.();
    try {
      await fn();
      load();
    } catch (err) {
      ctx.letNextThrough?.(false);
      setError(sbErrorMessage(t, err));
    } finally {
      setBusyId('');
    }
  };

  const sourceLabel = (rule) => {
    const kind = rule?.source?.kind;
    if (kind === 'learned') return t('project.rules.source.learned');
    if (kind === 'repo') return t('project.rules.source.repo');
    return t('project.rules.source.user');
  };

  return h(
    'div',
    { className: 'sl-rules-wrap', 'data-section': 'project-rules' },
    h(
      'button',
      {
        type: 'button',
        className: 'sl-rules-bar',
        'data-action': 'toggle-rules',
        'aria-expanded': open ? 'true' : 'false',
        onClick: () => setOpen((v) => !v),
      },
      h('span', { className: 'sl-rules-label' }, t('project.rules.btn', { n: rulesCount })),
      suggestionsCount > 0 ? h('span', { className: 'sl-rules-badge' }, t('project.rules.suggestions', { n: suggestionsCount })) : null,
      h('span', { className: 'sl-chev', 'aria-hidden': 'true' }, open ? '▾' : '▸')
    ),
    fileError ? h('div', { className: 'sl-rules-warn', role: 'status' }, t('project.rules.fileError')) : null,
    open
      ? h(
          'div',
          { className: 'sl-rules-drawer', 'data-rules-drawer': 'true' },
          state.status === 'loading' ? h('div', { className: 'sl-detail-note' }, t('sidebar.detail.loading')) : null,
          state.status === 'ready' && !state.suggestions.length && !state.rules.length
            ? h('div', { className: 'sl-detail-note' }, t('project.rules.empty'))
            : null,
          state.suggestions.length
            ? h(
                'div',
                { className: 'sl-rules-sec' },
                h('div', { className: 'sl-rules-sec-title' }, t('project.rules.suggestionsTitle')),
                state.suggestions.map((cand) => {
                  const cid = cand.id || cand.candidateId || '';
                  const text = sbRuleSummaryText(cand.rule || cand, t);
                  return h(
                    'div',
                    { key: cid || text, className: 'sl-rules-row', 'data-suggestion-id': cid },
                    h('span', { className: 'sl-rules-text', title: text }, text),
                    h(
                      'span',
                      { className: 'sl-rules-acts' },
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'sl-btn-sm is-primary',
                          'data-action': 'adopt-suggestion',
                          disabled: Boolean(busyId),
                          onClick: () => void act(cid, () => ctx.api.acceptSuggestion({ projectId: project.projectId, candidateId: cid })),
                        },
                        t('project.rules.adopt')
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'sl-text-btn',
                          'data-action': 'dismiss-suggestion',
                          disabled: Boolean(busyId),
                          onClick: () => void act(cid, () => ctx.api.dismissSuggestion({ projectId: project.projectId, candidateId: cid })),
                        },
                        t('project.rules.dismiss')
                      )
                    )
                  );
                })
              )
            : null,
          state.rules.length
            ? h(
                'div',
                { className: 'sl-rules-sec' },
                h('div', { className: 'sl-rules-sec-title' }, t('project.rules.activeTitle')),
                state.rules.map((rule) => {
                  const rid = rule.id || '';
                  const disabled = rule.enabled === false;
                  const readOnly = rule.source?.kind === 'repo';
                  const text = sbRuleSummaryText(rule, t);
                  return h(
                    'div',
                    { key: rid || text, className: `sl-rules-row${disabled ? ' is-disabled' : ''}`, 'data-rule-id': rid },
                    h('span', { className: 'sl-rules-text', title: text }, text),
                    h(
                      'span',
                      { className: 'sl-rules-acts' },
                      h('span', { className: 'sl-rules-tag' }, disabled ? t('project.rules.disabled') : sourceLabel(rule)),
                      !readOnly && rid
                        ? h(
                            'button',
                            {
                              type: 'button',
                              className: 'sl-text-btn',
                              'data-action': disabled ? 'restore-rule' : 'revoke-rule',
                              disabled: Boolean(busyId),
                              onClick: () =>
                                void act(rid, () =>
                                  disabled
                                    ? ctx.api.restoreRule({ scope: 'project', projectId: project.projectId, ruleId: rid })
                                    : ctx.api.revokeRule({ scope: 'project', projectId: project.projectId, ruleId: rid })
                                ),
                            },
                            disabled ? t('project.rules.restore') : t('project.rules.undo')
                          )
                        : null
                    )
                  );
                })
              )
            : null,
          error ? h('div', { className: 'sl-inline-error', role: 'alert' }, error) : null
        )
      : null
  );
}

function SbProjectCard({ t, view, ctx, onWrite }) {
  const [note, setNoteState] = sbUseState('');
  const [modeOpen, setModeOpen] = sbUseState(false);
  const [modeBusy, setModeBusy] = sbUseState(false);
  const [modeError, setModeError] = sbUseState('');
  const [localMode, setLocalMode] = sbUseState(null);
  sbUseEffect(() => {
    if (!note) return undefined;
    const id = setTimeout(() => setNoteState(''), 6000);
    return () => clearTimeout(id);
  }, [note]);
  const project = view.project || { projectId: view.projectId, name: '', kind: '' };
  sbUseEffect(() => {
    setLocalMode(null);
    setModeOpen(false);
    setModeError('');
  }, [project.projectId]);
  const name = view.unassigned ? t('sidebar.project.unassigned') : project.name || '';
  const branch = sbBranch(view.mine && view.mine.branch ? view.mine : project);
  const count = Number.isFinite(project.sessionCount) ? project.sessionCount : 0;
  const countText = count > 0 ? sbPlural(t, 'project.sessions', count) : '';
  const mode = sbChecklistMode(project, view.unassigned);
  const ck = project.checklist;
  const background = sbBackground(project, { settings: ctx.settings, capabilities: ctx.capabilities });
  const mergedProject = localMode ? { ...project, ...localMode } : project;
  const modeInfo = sbProjectModeInfo(mergedProject);
  const showMode = !view.unassigned && Boolean(project.projectId);
  const modeText = modeInfo.isGeneral ? t('project.mode.general') : t('project.mode.code');
  const modeTitle = modeInfo.isAuto ? t('project.mode.autoTag', { mode: modeText }) : modeText;
  const pickMode = async (nextMode) => {
    if (modeBusy || !project.projectId) return;
    setModeBusy(true);
    setModeError('');
    ctx.letNextThrough?.();
    try {
      const res = await ctx.api.setProjectMode({ projectId: project.projectId, mode: nextMode });
      setLocalMode({
        mode: res?.mode || nextMode,
        detectedMode: res?.detectedMode || modeInfo.detectedMode,
        effectiveMode: res?.effectiveMode || (nextMode === 'auto' ? modeInfo.detectedMode : nextMode),
      });
      setModeOpen(false);
    } catch (err) {
      ctx.letNextThrough?.(false);
      setModeError(sbErrorMessage(t, err));
    } finally {
      setModeBusy(false);
    }
  };
  return h(
    'section',
    { className: 'sl-pcard', 'data-section': 'project', 'aria-label': name || t('sidebar.view.current') },
    h(
      'div',
      { className: 'sl-pc-top' },
      name ? h('span', { className: 'sl-pc-name', title: name }, name) : null,
      branch || countText
        ? h(
            'span',
            { className: 'sl-pc-meta' },
            branch ? h('span', { className: 'sl-pc-branch', title: branch }, branch) : null,
            branch && countText ? h('span', { className: 'sl-pc-sep', 'aria-hidden': 'true' }, ' · ') : null,
            countText ? h('span', { className: 'sl-pc-count' }, countText) : null
          )
        : null,
      showMode
        ? h(
            'button',
            {
              type: 'button',
              className: 'sl-mode-btn',
              'data-action': 'project-mode',
              'data-mode': modeInfo.effectiveMode,
              'data-auto': modeInfo.isAuto ? 'true' : 'false',
              'aria-expanded': modeOpen ? 'true' : 'false',
              title: modeTitle,
              onClick: () => setModeOpen((v) => !v),
            },
            modeText
          )
        : null
    ),
    showMode && modeOpen
      ? h(
          'div',
          { className: 'sl-mode-picker', role: 'group', 'aria-label': t('project.mode.label'), 'data-mode-picker': 'true' },
          h(
            'div',
            { className: 'sl-mode-opts' },
            [
              ['auto', t('project.mode.auto')],
              ['general', t('project.mode.general')],
              ['code', t('project.mode.code')],
            ].map(([val, label]) =>
              h(
                'button',
                {
                  key: val,
                  type: 'button',
                  className: 'sl-mode-opt',
                  'data-mode-choice': val,
                  'aria-pressed': modeInfo.mode === val ? 'true' : 'false',
                  disabled: modeBusy,
                  onClick: () => void pickMode(val),
                },
                label
              )
            )
          ),
          modeInfo.isGeneral ? h('div', { className: 'sl-mode-hint' }, t('project.mode.generalHint')) : null,
          modeError ? h('div', { className: 'sl-inline-error', role: 'alert' }, modeError) : null
        )
      : null,
    mode === 'list' ? h(SbChecklist, { key: `${project.projectId}|${ck.file}|${ck.section || ''}`, t, project, ck, ctx, onWrite }) : null,
    mode && mode !== 'list' ? h(SbChecklistHint, { key: `${project.projectId}|${mode}`, t, project, ck, mode, ctx, onWrite, setNote: setNoteState }) : null,
    note ? h('div', { className: 'sl-ck-note sl-ck-asknote', role: 'status' }, note) : null,
    !view.unassigned ? h(SbProjectRulesDrawer, { key: `rules-${project.projectId}`, t, project, ctx }) : null,
    background ? h(SbBackgroundLine, { t, background }) : null
  );
}

/* ---------------------------------------------------------- needs you: chips (§4.2.1 ③) */

function SbNeedChips({ t, sessions, projects, ctx, acked = [] }) {
  const [openId, setOpenId] = sbUseState('');
  const open = sessions.find((s) => s.id === openId) || null;
  return h(
    'section',
    { className: 'sl-sec sl-need', 'data-section': 'need' },
    h('div', { className: 'sl-sec-head' }, t('board.need', { n: sessions.length })),
    sessions.length === 0 ? null : h(
      'div',
      { className: 'sl-chips' },
      sessions.map((s) => {
        const title = sbSessionTitle(t, s);
        const up = sbIsEscalated(s);
        const stateLabel = t(`sidebar.state.${s.state}`);
        return h(
          'button',
          {
            key: s.id,
            type: 'button',
            className: 'sl-chip',
            'data-session-id': s.id,
            'data-escalated': up ? 'true' : undefined,
            'aria-expanded': openId === s.id ? 'true' : 'false',
            title: up ? `${title} · ${stateLabel} · ${t('remind.escalated')}` : `${title} · ${stateLabel}`,
            onClick: () => {
              ctx.setExpandedId('');
              setOpenId(openId === s.id ? '' : s.id);
            },
          },
          h('span', { className: 'sl-glyph', 'data-s': s.state, 'aria-hidden': 'true' }, SB_GLYPHS[s.state]),
          h('span', { className: 'sl-chip-t' }, title),
          up ? h('span', { className: 'sl-up', 'aria-label': t('remind.escalated') }, '↑') : null
        );
      })
    ),
    open
      ? h(
          'div',
          { className: 'sl-chip-open' },
          h(SbRow, { t, session: open, project: projects.get(open.projectId) || null, showProject: false, ctx, chipOpen: true }),
          h(SbInbox, { key: open.id, t, session: open, project: projects.get(open.projectId) || null, ctx })
        )
      : null,
    h(SbAckedGroup, { t, sessions: acked, ctx, variant: 'line' })
  );
}

/* ------------------------------------------------- inbox: in-place actions (§4.2.4, M11) */

/** Re-render when the Client's session status changes (or `uiSession` arrives / leaves). */
function sbUseUiStatus(holder) {
  const [, setTick] = sbUseState(0);
  sbUseEffect(() => {
    if (!holder || typeof holder.subscribe !== 'function') return undefined;
    let offStatus = () => {};
    const bind = () => {
      offStatus();
      offStatus = inboxSubscribe(holder.get(), () => setTick((n) => n + 1));
      setTick((n) => n + 1);
    };
    bind();
    const offHolder = holder.subscribe(bind);
    return () => {
      offHolder();
      offStatus();
    };
  }, [holder]);
  return holder && typeof holder.get === 'function' ? holder.get() : null;
}

/** "Resume" (§4.4): the fixed request to an interrupted session. */
function SbResumeButton({ t, session, project, ctx, setNote, setError }) {
  const [busy, setBusy] = sbUseState(false);
  if (session.state !== 'interrupted' || !ctx.canDispatchNew) return null;
  const elsewhere = session.elsewhere === true;
  const go = async () => {
    if (busy || elsewhere) return;
    setBusy(true);
    setError('');
    try {
      await ctx.callRpc('dispatchSession', { projectId: session.projectId || project?.projectId, targetSessionId: session.id, resume: true, brief: '', locale: ctx.locale });
      setNote(t('inbox.resumed'));
    } catch (err) {
      setError(err?.code === 'slate/session-elsewhere' ? t('inbox.resumeElsewhere') : t('sidebar.action.failed', { message: sbErrorMessage(t, err) }));
    } finally {
      setBusy(false);
    }
  };
  return h(
    'button',
    { type: 'button', className: 'sl-btn-sm is-primary', 'data-action': 'resume', disabled: busy || elsewhere, title: elsewhere ? t('inbox.resumeElsewhere') : undefined, onClick: () => void go() },
    busy ? t('inbox.working') : t('inbox.resume')
  );
}

/** One question of an in-place answer: single choice = button group, multi = check boxes. */
function SbInboxQuestion({ q, picked, disabled, onPick }) {
  const set = new Set(picked || []);
  return h(
    'fieldset',
    { className: 'sl-ib-q', 'data-question-id': q.id, disabled },
    h('legend', { className: 'sl-ib-qt' }, q.header ? h('span', { className: 'sl-ib-qh' }, `${q.header} · `) : null, q.question),
    h(
      'div',
      { className: 'sl-ib-opts', role: q.multiSelect ? 'group' : 'radiogroup' },
      q.options.map((o) =>
        q.multiSelect
          ? h(
              'label',
              { key: o.label, className: 'sl-ib-check', title: o.description || undefined },
              h('input', { type: 'checkbox', checked: set.has(o.label), onChange: (e) => onPick(o.label, e.target.checked) }),
              h('span', null, o.label)
            )
          : h(
              'button',
              { key: o.label, type: 'button', role: 'radio', className: 'sl-ib-opt', 'aria-checked': set.has(o.label) ? 'true' : 'false', title: o.description || undefined, onClick: () => onPick(o.label, true) },
              o.label
            )
      )
    )
  );
}

/* ------------------------------- 0.2.2: failing / error rows (NOTES 「知道了」「在原会话修复」) */

const SB_PREVIEW_DELAY_MS = 400;

/**
 * Buttons of a failing / error / 「要你看」 row: 知道了 (text button, leftmost) · the secondary
 * fix (outlined) · the primary fix (filled, always rightmost; `sbFixLayout`), a small note
 * under them, and the prompt preview while 「在原会话修复 / 处理」 is hovered.
 * - `ack`: `{ endpoint, payload }` for 知道了, or null;
 * - `here`: `{ causeId, busy, elsewhere }` (`sbFixHere` / `sbHandleHere`) and `hereLabel`;
 * - `fresh`: `{ label, endpoint, payload, action }` for the new-session button, or null;
 * - `menu`: extra `{ label, endpoint, payload, action }` items behind 「⋯」 (decision 14).
 */
function SbFixActions({ t, session, ctx, ack, here, hereLabel, fresh, menu = [] }) {
  const [busy, setBusy] = sbUseState('');
  const [sent, setSent] = sbUseState(false);
  const [error, setError] = sbUseState('');
  const [menuOpen, setMenuOpen] = sbUseState(false);
  const [preview, setPreview] = sbUseState({ open: false, text: '', loading: false });
  const timer = sbUseRef(null);
  const cache = sbUseRef('');
  sbUseEffect(() => () => clearTimeout(timer.current), []);
  const layout = sbFixLayout(session, { here, fresh: Boolean(fresh) }, { settings: ctx.settings, capabilities: ctx.capabilities });
  const herePayload = { sessionId: session.id, locale: ctx.locale, ...(here && here.causeId ? { causeId: here.causeId } : {}) };

  const run = async (key, fn) => {
    if (busy) return;
    setBusy(key);
    setError('');
    try {
      await fn();
    } catch (err) {
      const code = err?.code || '';
      setError(code === 'slate/session-busy' ? t('sidebar.fix.running') : code === 'slate/session-elsewhere' ? t('inbox.resumeElsewhere') : t('sidebar.action.failed', { message: sbErrorMessage(t, err) }));
    } finally {
      setBusy('');
    }
  };
  const doAck = () =>
    run('ack', async () => {
      ctx.letNextThrough?.();
      try {
        await ctx.callRpc(ack.endpoint, ack.payload);
      } catch (err) {
        ctx.letNextThrough?.(false);
        throw err;
      }
    });
  const doHere = () =>
    run('here', async () => {
      setPreview({ open: false, text: cache.current, loading: false });
      const res = await ctx.callRpc('dispatchFixInPlace', herePayload);
      setSent(true);
      ctx.navigate((res && res.sessionId) || session.id, { force: true });
    });
  const doCall = (item) =>
    run(item.action, async () => {
      const res = await ctx.callRpc(item.endpoint, item.payload);
      if (res && typeof res.sessionId === 'string' && res.sessionId) ctx.navigate(res.sessionId, { force: true });
    });

  const showPreview = () => {
    clearTimeout(timer.current);
    if (!here || layout.hereDisabled || sent) return;
    timer.current = setTimeout(() => {
      if (cache.current) {
        setPreview({ open: true, text: cache.current, loading: false });
        return;
      }
      setPreview({ open: true, text: '', loading: true });
      ctx.callRpc('dispatchFixInPlace', { ...herePayload, preview: true }).then(
        (res) => {
          cache.current = typeof res?.prompt === 'string' ? res.prompt : '';
          setPreview((p) => (p.open ? { open: true, text: cache.current, loading: false } : p));
        },
        () => setPreview({ open: false, text: '', loading: false })
      );
    }, SB_PREVIEW_DELAY_MS);
  };
  const hidePreview = () => {
    clearTimeout(timer.current);
    setPreview((p) => (p.open ? { ...p, open: false } : p));
  };

  const buttons = [];
  if (ack) buttons.push(h('button', { key: 'ack', type: 'button', className: 'sl-text-btn', 'data-action': 'ack', disabled: Boolean(busy), onClick: () => void doAck() }, t('board.remindLog.ack')));
  for (const k of layout.order) {
    const primary = layout.primary === k;
    if (k === 'here') {
      buttons.push(
        h(
          'button',
          {
            key: 'here',
            type: 'button',
            className: `sl-btn-sm${primary ? ' is-primary' : ''}`,
            'data-action': 'fix-here',
            disabled: Boolean(busy) || sent || layout.hereDisabled,
            title: layout.hereDisabled ? (layout.note?.kind === 'elsewhere' ? t('inbox.resumeElsewhere') : t('sidebar.fix.running')) : undefined,
            onMouseEnter: showPreview,
            onMouseLeave: hidePreview,
            onFocus: showPreview,
            onBlur: hidePreview,
            onClick: () => void doHere(),
          },
          sent ? t('sidebar.fix.sent') : busy === 'here' ? t('inbox.working') : hereLabel
        )
      );
    } else if (fresh) {
      buttons.push(
        h(
          'button',
          { key: 'fresh', type: 'button', className: `sl-btn-sm${primary ? ' is-primary' : ''}`, 'data-action': fresh.action, disabled: Boolean(busy), onClick: () => void doCall(fresh) },
          busy === fresh.action ? t('inbox.working') : fresh.label
        )
      );
    }
  }
  if (menu.length) {
    buttons.push(
      h(
        'span',
        { key: 'more', className: 'sl-fix-more' },
        h('button', { type: 'button', className: 'sl-btn-sm', 'data-action': 'more', 'aria-haspopup': 'menu', 'aria-expanded': menuOpen ? 'true' : 'false', 'aria-label': t('sidebar.more'), title: t('sidebar.more'), onClick: () => setMenuOpen(!menuOpen) }, '⋯'),
        menuOpen
          ? h(
              'div',
              { className: 'sl-menu sl-fix-menu', role: 'menu', onKeyDown: (e) => e.key === 'Escape' && setMenuOpen(false) },
              menu.map((item) =>
                h('button', { key: item.action, type: 'button', role: 'menuitem', className: 'sl-menu-item', 'data-action': item.action, disabled: Boolean(busy), onClick: () => { setMenuOpen(false); void doCall(item); } }, item.label)
              )
            )
          : null
      )
    );
  }
  let note = '';
  if (layout.note?.kind === 'running') note = t('sidebar.fix.running');
  else if (layout.note?.kind === 'elsewhere') note = t('inbox.resumeElsewhere');
  else if (layout.note?.kind === 'ctxHigh') note = t('sidebar.fix.ctxHigh', { pct: layout.note.pct });
  const head = t('sidebar.fix.previewHead', { target: '\u0000' }).split('\u0000');
  return h(
    'div',
    { className: 'sl-fix', 'data-fix-for': session.id },
    h('div', { className: 'sl-ib-actions' }, buttons),
    note ? h('div', { className: 'sl-fix-note', 'data-note': layout.note.kind }, note) : null,
    preview.open
      ? h(
          'div',
          { className: 'sl-fix-preview', role: 'tooltip', 'data-preview-for': session.id },
          h('div', { className: 'sl-fix-preview-head' }, head[0], h('b', null, t('sidebar.fix.previewTarget')), head[1] || ''),
          h('pre', { className: 'sl-fix-preview-text' }, preview.loading ? t('sidebar.fix.previewLoading') : preview.text)
        )
      : null,
    error ? h('div', { className: 'sl-inline-error', role: 'alert' }, error) : null
  );
}

/**
 * The failure of a failing / error row in three layers (NOTES 「收件箱内容改成三层」):
 * 1. 「未通过」/「报错」 + what happened; 2. the red outlined tag 「✕ exit 1」/「! 报错」 + time;
 * the whole command / error text in a monospace block (≤ 3 lines); 3. the small hint (how it
 * goes away, when to press 知道了). `meta` replaces the time line's tail; `hint` false drops it.
 */
function SbFailureBlock({ t, session, kind, failingEsc, project, ctx, meta = '', hint = true }) {
  const now = ctx.rowNow;
  if (kind === 'error') {
    const raw = typeof session.line2?.text === 'string' ? session.line2.text.trim() : '';
    return h(
      'div',
      { className: 'sl-ib-block sl-fail', 'data-inbox': 'error' },
      h('div', { className: 'sl-ib-l1' }, h('span', { className: 'sl-ib-kind' }, t('inbox.error.title')), t('inbox.error.what')),
      h('div', { className: 'sl-rl-st' }, h('span', { className: 'sl-tag', 'data-tone': 'fail' }, h('span', { className: 'sl-tag-ic', 'aria-hidden': 'true' }, '!'), t('inbox.error.title')), h('span', { className: 'sl-rl-when' }, sbFormatClock(session.stateAt, now))),
      raw ? h('code', { className: 'sl-code is-wrap', title: raw }, raw) : null,
      hint ? h('div', { className: 'sl-rl-hint' }, t('inbox.hint.error')) : null
    );
  }
  const f = session.failure || null;
  const code = f && Number.isInteger(f.exitCode) ? f.exitCode : null;
  const when = [sbFormatClock(f?.at || session.stateAt, now)];
  if (meta) when.push(meta);
  else if (f && f.nth >= 2) when.push(t('inbox.failing.nth', { n: f.nth }));
  const command = f?.command || (typeof session.line2?.text === 'string' ? session.line2.text.replace(/^exit -?\d+ · /, '') : '');
  let lead = '';
  if (failingEsc) {
    const n = Number.isInteger(failingEsc.attempt) ? failingEsc.attempt : 1;
    const times = sbCauseTimes(project, session.id, failingEsc.causeId, ctx.locale === 'en' ? ', ' : '、', now);
    lead = t('inbox.hint.failingHanded', { n, times: times && n > 1 ? t('inbox.hint.times', { times }) : '' });
  } else {
    lead = sbRemindOn(ctx.settings) ? t('inbox.hint.failingDirect') : t('inbox.hint.failingOff');
  }
  return h(
    'div',
    { className: 'sl-ib-block sl-fail', 'data-inbox': 'failing' },
    h('div', { className: 'sl-ib-l1' }, h('span', { className: 'sl-ib-kind' }, t('inbox.failing.title')), t('inbox.failing.what')),
    h(
      'div',
      { className: 'sl-rl-st' },
      h('span', { className: 'sl-tag', 'data-tone': 'fail' }, h('span', { className: 'sl-tag-ic', 'aria-hidden': 'true' }, '✕'), code === null ? t('inbox.failing.title') : `exit ${code}`),
      h('span', { className: 'sl-rl-when' }, when.filter(Boolean).join(' · '))
    ),
    command ? h('code', { className: 'sl-code is-wrap', title: command }, command) : null,
    hint ? h('div', { className: 'sl-rl-hint' }, `${lead}${t('inbox.hint.failingWhen')}`) : null
  );
}

/**
 * 「已处理 N」 at the bottom of 需要确认 (NOTES decision 4): sessions whose failing / error the
 * user acknowledged, grey, until their next turn. `variant` `line` (project board: one line,
 * the tag on the right) or `row` (All: a compressed two-line row, what it was after the tag).
 * A click opens the session.
 */
function SbAckedGroup({ t, sessions, ctx, variant = 'line', showProject = false, projects = null }) {
  if (!sessions.length) return null;
  return h(
    'div',
    { className: 'sl-acked', 'data-variant': variant },
    h('div', { className: 'sl-rl-group' }, t('board.remindLog.done', { n: sessions.length })),
    sessions.map((s) => {
      const title = sbSessionTitle(t, s);
      const tag = `✓ ${t('remind.tag.acked', { time: sbFormatClock(s.ackedAt, ctx.rowNow) })}`;
      const project = showProject && projects ? projects.get(s.projectId) : null;
      const prefix = project ? (project.kind === SB_UNASSIGNED_KIND ? t('sidebar.project.unassigned') : project.name || '') : '';
      const line2 = sbLine2(t, { ...s, state: s.ackedState });
      return h(
        'button',
        { key: s.id, type: 'button', className: 'sl-acked-row', 'data-session-id': s.id, 'data-acked': s.ackedState, onClick: () => ctx.navigate(s.id) },
        h(
          'span',
          { className: 'sl-acked-l1' },
          h('span', { className: 'sl-glyph', 'aria-hidden': 'true' }, SB_GLYPHS[s.ackedState]),
          prefix ? h('span', { className: 'sl-proj-prefix' }, `${prefix} ·`) : null,
          h('span', { className: 'sl-acked-t', title }, title),
          variant === 'line' ? h('span', { className: 'sl-acked-tag' }, tag) : h('span', { className: 'sl-time' }, sbFormatTime(t, s.ackedAt, ctx.rowNow))
        ),
        variant === 'row' ? h('span', { className: 'sl-acked-l2' }, line2.empty ? tag : `${tag} · ${line2.text}`) : null
      );
    })
  );
}

/**
 * The inbox / detail parts of a failing or error row (0.2.2): the failure block, the 「要你看」
 * block when the session also has an escalated reminder of another kind (one 知道了 for both,
 * decision 3; 开新会话接手 behind 「⋯」, decision 14), and `SbFixActions`.
 */
function sbFixParts({ t, session, project, ctx, target }) {
  const escalated = sbEscalatedEntries(project, session);
  const failingEsc = sbEscalatedFailing(session) || escalated.find((e) => e.kind === 'failing') || null;
  const other = escalated.find((e) => e.kind !== 'failing') || null;
  const blocks = [];
  if (target.kind === 'error') blocks.push(h(SbFailureBlock, { key: 'fail', t, session, kind: 'error', project, ctx }));
  else {
    const meta = other && failingEsc ? t('inbox.failing.remindedShort', { n: Number.isInteger(failingEsc.attempt) ? failingEsc.attempt : 1 }) : '';
    blocks.push(h(SbFailureBlock, { key: 'fail', t, session, kind: 'failing', failingEsc, project, ctx, meta, hint: !other }));
  }
  if (other) blocks.push(sbEscalatedBlock({ t, r: other, both: target.kind === 'failing' }));
  const fixHere = ctx.fixHere(session);
  const here = fixHere ? { ...fixHere, causeId: target.kind === 'failing' ? (failingEsc?.causeId || fixHere.causeId || null) : null } : null;
  const fresh = ctx.canFix(session) ? { label: t('sidebar.action.fix'), endpoint: 'dispatchFix', payload: { sessionId: session.id }, action: 'fix' } : null;
  const menu = [];
  if (other && sbCanTakeover(ctx, session, other)) menu.push({ label: t('inbox.takeover'), endpoint: 'spawnTakeover', payload: { sessionId: session.id, causeId: other.causeId }, action: 'takeover' });
  const actions = h(SbFixActions, {
    key: 'fix',
    t,
    session,
    ctx,
    ack: { endpoint: 'acknowledgeState', payload: { sessionId: session.id } },
    here,
    hereLabel: t('sidebar.action.fixHere'),
    fresh,
    menu,
  });
  return { blocks, actions };
}

/** 「开新会话接手」: the setting is 「开新会话接手」, the session runs in this window, a cause id. */
function sbCanTakeover(ctx, session, r) {
  return ctx.settings?.otherSessionAction === 'spawn' && session.live === true && typeof r?.causeId === 'string' && Boolean(r.causeId) && ctx.canDispatchNew && !session.takenOverBy;
}

/** The 「↑ 要你看」 block (0.2.1 three layers); `both`: its hint says one 知道了 clears both. */
function sbEscalatedBlock({ t, r, both = false }) {
  const w = sbReminderWording(t, r, { status: 'handed', where: 'inbox' });
  const summary = sbSummaryParts(r);
  let hint = w ? sbRenderParts(w.hint) : null;
  if (both) {
    const v = { ...(sbSummaryParse(r)?.values || {}) };
    hint = sbRenderParts(sbFillParts(t('inbox.hint.both', { when: t(`remind.when.${r.kind === 'stale' && !v.cmd ? 'staleBare' : r.kind}`) }), v));
  }
  return h(
    'div',
    { key: 'esc', className: 'sl-ib-block', 'data-inbox': 'escalated' },
    h('div', { className: 'sl-ib-l1' }, h('span', { className: 'sl-ib-kind' }, sbReminderKind(t, r.kind)), sbRenderParts(summary)),
    w ? h('div', { className: 'sl-rl-st' }, h(SbTag, { tone: 'handed', t }), h('span', { className: 'sl-rl-lead' }, sbRenderParts(w.lead)), ' ', sbRenderParts(w.ask)) : null,
    hint ? h('div', { className: 'sl-rl-hint' }, hint) : null
  );
}

/**
 * Action area under the open "Needs you" row (§4.2.4). Approvals and questions are answered
 * in place only through src/inbox.js; anything it cannot read (no `uiSession`, unverified
 * host version, wrong shape, a session in another process) leaves "Open session" only.
 */
function SbInbox({ t, session, project, ctx }) {
  const uiSession = sbUseUiStatus(ctx.uiSessionHolder);
  const [pending, setPending] = sbUseState(null);
  const [note, setNote] = sbUseState('');
  const [error, setError] = sbUseState('');
  const [selections, setSelections] = sbUseState({});
  const [moreReason, setMoreReason] = sbUseState(false);
  const [busy, setBusy] = sbUseState(false);
  const asks = session.state === 'approval' || session.state === 'question';
  const read = asks ? inboxRead(uiSession, session.id, ctx.capabilities?.hostVersion) : null;
  const readKey = read ? read.key : '';

  // After a click: done when the request is gone or replaced; no change in 3 s → say so.
  sbUseEffect(() => {
    if (!pending) return undefined;
    if (readKey !== pending.key) {
      setPending(null);
      return undefined;
    }
    const id = setTimeout(() => {
      setPending(null);
      setError(t('inbox.noEffect'));
    }, Math.max(0, pending.at + INBOX_SETTLE_MS - Date.now()));
    return () => clearTimeout(id);
  }, [pending, readKey]);
  sbUseEffect(() => setSelections({}), [readKey]);

  const act = async (fn) => {
    if (!read || pending) return;
    setError('');
    setPending({ key: read.key, at: Date.now() });
    try {
      await fn();
    } catch {
      setPending(null);
      setError(t('inbox.noEffect'));
    }
  };
  const call = async (endpoint, payload) => {
    if (busy) return;
    setBusy(true);
    setError('');
    const ack = endpoint === 'acknowledgeReminder';
    if (ack) ctx.letNextThrough?.();
    try {
      const res = await ctx.callRpc(endpoint, payload);
      if (res && typeof res.sessionId === 'string' && res.sessionId) ctx.navigate(res.sessionId, { force: true });
    } catch (err) {
      if (ack) ctx.letNextThrough?.(false);
      setError(t('sidebar.action.failed', { message: sbErrorMessage(t, err) }));
    } finally {
      setBusy(false);
    }
  };
  const working = Boolean(pending);
  const openBtn = (label = t('sidebar.action.open')) => h('button', { key: 'open', type: 'button', className: 'sl-btn-sm', 'data-action': 'open', onClick: () => ctx.navigate(session.id) }, label);
  const blocks = [];
  const buttons = [];

  // 0.2.2: a failing / error row (and an escalated failing whose state moved on): three
  // layers, 知道了 · secondary fix · primary fix; 打开会话 is the session row above.
  const target = sbFixTarget(session);
  if (target && !asks && session.state !== 'interrupted') {
    const parts = sbFixParts({ t, session, project, ctx, target });
    return h(
      'div',
      { className: 'sl-inbox', 'data-inbox-for': session.id, 'data-inbox-mode': 'fix' },
      parts.blocks,
      parts.actions,
      session.takenOverBy ? h('div', { className: 'sl-ib-note' }, t('remind.takenOverBy', { title: ctx.titleOf(session.takenOverBy) || session.takenOverBy })) : null
    );
  }
  // 0.2.2: a 「要你看」 row alone (state not needing you): 知道了 · 开新会话接手 · 在原会话处理.
  if (!asks && session.state !== 'interrupted' && session.state !== 'error' && session.state !== 'failing' && sbIsEscalated(session) && session.reminder) {
    const r = session.reminder;
    const here = ctx.handleHere(session, r);
    const fresh = sbCanTakeover(ctx, session, r) ? { label: t('inbox.takeover'), endpoint: 'spawnTakeover', payload: { sessionId: session.id, causeId: r.causeId }, action: 'takeover' } : null;
    return h(
      'div',
      { className: 'sl-inbox', 'data-inbox-for': session.id, 'data-inbox-mode': 'escalated' },
      sbEscalatedBlock({ t, r }),
      h(SbFixActions, {
        t,
        session,
        ctx,
        ack: sbCanAcknowledge(r) ? { endpoint: 'acknowledgeReminder', payload: { sessionId: session.id, causeId: r.causeId } } : null,
        here,
        hereLabel: t('inbox.handleHere'),
        fresh,
      }),
      session.takenOverBy ? h('div', { className: 'sl-ib-note' }, t('remind.takenOverBy', { title: ctx.titleOf(session.takenOverBy) || session.takenOverBy })) : null
    );
  }

  if (session.state === 'approval') {
    if (read) {
      const long = read.reason.split('\n').length > 3 || read.reason.length > 160;
      blocks.push(
        h(
          'div',
          { key: 'ap', className: 'sl-ib-block', 'data-inbox': 'approval' },
          h('div', { className: 'sl-ib-label' }, t('inbox.approval', { tool: read.toolName })),
          read.reason ? h('pre', { className: `sl-ib-reason${moreReason ? ' is-open' : ''}` }, read.reason) : null,
          read.reason && long ? h('button', { type: 'button', className: 'sl-text-btn', onClick: () => setMoreReason(!moreReason) }, moreReason ? t('sidebar.detail.collapse') : t('inbox.more')) : null
        )
      );
      buttons.push(
        h('button', { key: 'allow', type: 'button', className: 'sl-btn-sm is-primary', 'data-action': 'allow-once', disabled: working, onClick: () => void act(() => inboxAnswerApproval(read, 'allowed-once')) }, working ? t('inbox.working') : t('inbox.allowOnce')),
        h('button', { key: 'reject', type: 'button', className: 'sl-btn-sm', 'data-action': 'reject', disabled: working, onClick: () => void act(() => inboxAnswerApproval(read, 'rejected')) }, t('inbox.reject'))
      );
    }
    buttons.push(openBtn());
  } else if (session.state === 'question') {
    if (read && read.inline) {
      const batch = inboxBuildAnswers(read.questions, selections);
      blocks.push(
        h(
          'div',
          { key: 'q', className: 'sl-ib-block', 'data-inbox': read.kind },
          read.questions.map((q) =>
            h(SbInboxQuestion, {
              key: q.id,
              q,
              picked: selections[q.id],
              disabled: working,
              onPick: (label, on) =>
                setSelections((cur) => {
                  const prev = Array.isArray(cur[q.id]) ? cur[q.id] : [];
                  const next = q.multiSelect ? (on ? [...new Set([...prev, label])] : prev.filter((l) => l !== label)) : [label];
                  return { ...cur, [q.id]: next };
                }),
            })
          )
        )
      );
      buttons.push(
        h('button', { key: 'submit', type: 'button', className: 'sl-btn-sm is-primary', 'data-action': 'submit', disabled: working || !batch, onClick: () => void act(() => inboxAnswerQuestion(read, batch)) }, working ? t('inbox.working') : t('inbox.submit'))
      );
      if (read.canSkip) buttons.push(h('button', { key: 'skip', type: 'button', className: 'sl-btn-sm', 'data-action': 'skip', disabled: working, onClick: () => void act(() => inboxSkip(read)) }, t('inbox.skip')));
      buttons.push(openBtn());
    } else buttons.push(openBtn(read ? t('inbox.openToAnswer') : t('sidebar.action.open')));
  } else if (session.state === 'error' || session.state === 'failing') {
    const line2 = sbLine2(t, session);
    if (!line2.empty) blocks.push(h('div', { key: 'err', className: 'sl-ib-block sl-ib-text', 'data-inbox': session.state }, line2.text));
    if (ctx.canFix(session)) {
      buttons.push(h('button', { key: 'fix', type: 'button', className: 'sl-btn-sm is-primary', 'data-action': 'fix', disabled: busy, onClick: () => void call('dispatchFix', { sessionId: session.id }) }, busy ? t('inbox.working') : t('sidebar.action.fix')));
    }
    buttons.push(openBtn());
  } else if (session.state === 'interrupted') {
    blocks.push(h('div', { key: 'int', className: 'sl-ib-block sl-ib-text', 'data-inbox': 'interrupted' }, t('sidebar.line2.interrupted')));
    buttons.push(h(SbResumeButton, { key: 'resume', t, session, project, ctx, setNote, setError }), openBtn());
  } else {
    buttons.push(openBtn());
  }

  // Escalation mark (§4.2.4 last row): the latest reminder and its count; with the setting
  // "start a new session", the take-over button. Slate never opens one by itself.
  if (sbIsEscalated(session) && session.reminder) {
    const r = session.reminder;
    // 0.2.1: the same three layers as the reminder log (kind + summary; 「↑ 要你看」 + what
    // happened → what to do; how it goes away), then 打开会话 → 知道了 → 开新会话接手.
    const w = sbReminderWording(t, r, { status: 'handed', where: 'inbox' });
    const summary = sbSummaryParts(r);
    blocks.push(
      h(
        'div',
        { key: 'esc', className: 'sl-ib-block', 'data-inbox': 'escalated' },
        h('div', { className: 'sl-ib-l1' }, h('span', { className: 'sl-ib-kind' }, sbReminderKind(t, r.kind)), sbRenderParts(summary)),
        w ? h('div', { className: 'sl-rl-st' }, h(SbTag, { tone: 'handed', t }), h('span', { className: 'sl-rl-lead' }, sbRenderParts(w.lead)), ' ', sbRenderParts(w.ask)) : null,
        w ? h('div', { className: 'sl-rl-hint' }, sbRenderParts(w.hint)) : null
      )
    );
    if (sbCanAcknowledge(r)) {
      buttons.push(h('button', { key: 'ack', type: 'button', className: 'sl-btn-sm', 'data-action': 'ack', disabled: busy, onClick: () => void call('acknowledgeReminder', { sessionId: session.id, causeId: r.causeId }) }, t('board.remindLog.ack')));
    }
    if (session.takenOverBy) {
      blocks.push(h('div', { key: 'took', className: 'sl-ib-note' }, t('remind.takenOverBy', { title: ctx.titleOf(session.takenOverBy) || session.takenOverBy })));
    } else if (ctx.settings?.otherSessionAction === 'spawn' && session.live === true && typeof r.causeId === 'string' && r.causeId && ctx.canDispatchNew) {
      buttons.push(h('button', { key: 'takeover', type: 'button', className: 'sl-btn-sm', 'data-action': 'takeover', disabled: busy, onClick: () => void call('spawnTakeover', { sessionId: session.id, causeId: r.causeId }) }, busy ? t('inbox.working') : t('inbox.takeover')));
    }
  }

  return h(
    'div',
    { className: 'sl-inbox', 'data-inbox-for': session.id, 'data-inbox-mode': read ? (read.kind === 'approval' || read.inline ? 'inline' : 'open') : 'jump' },
    blocks,
    h('div', { className: 'sl-ib-actions' }, buttons),
    note ? h('div', { className: 'sl-ib-note', role: 'status' }, note) : null,
    error ? h('div', { className: 'sl-inline-error', role: 'alert' }, error) : null
  );
}

/* ----------------------------------------------------------- reminder log (§4.2.1 ⑤) */

/** Display parts (model `sbFillParts`) as nodes: commands in `.sl-code`, files by base name in `.sl-file`. */
function sbRenderParts(parts) {
  return (parts || []).map((p, i) => {
    if (p.type === 'code') return h('code', { key: i, className: 'sl-code', title: p.title || p.text }, p.text);
    if (p.type === 'file') return h('span', { key: i, className: 'sl-file', title: p.title || p.text }, p.text);
    return p.text;
  });
}

/** The clock glyph of 「在等模型」: inline SVG in currentColor (⏳ is a colour emoji on macOS). */
function SbClockIcon() {
  return h(
    'svg',
    { viewBox: '0 0 12 12', width: 11, height: 11, 'aria-hidden': 'true' },
    h('circle', { cx: 6, cy: 6, r: 4.6, fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 }),
    h('path', { d: 'M6 3.5V6l1.7 1.1', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' })
  );
}

/**
 * Status tag (0.2.1): 「↑ 要你看」 filled, 「◷ 在等模型」 outlined, done ones only an icon and
 * grey text (`done` = sbReminderDoneTag).
 */
function SbTag({ tone, t, done = null }) {
  if (tone === 'handed') return h('span', { className: 'sl-tag', 'data-tone': 'handed' }, h('span', { className: 'sl-tag-ic', 'aria-hidden': 'true' }, '↑'), t('remind.tag.handed'));
  if (tone === 'waiting') return h('span', { className: 'sl-tag', 'data-tone': 'waiting' }, h(SbClockIcon), t('remind.tag.waiting'));
  return h('span', { className: 'sl-tag', 'data-tone': 'handled', 'data-done': done?.kind || 'handled' }, h('span', { className: 'sl-tag-ic', 'aria-hidden': 'true' }, done?.icon || '✓'), done?.text || t('remind.tag.handled'));
}

function SbWrongReminderBox({ t, projectId, g, ctx, onClose }) {
  const [reason, setReason] = sbUseState('not-code');
  const [note, setNote] = sbUseState('');
  const [quickRules, setQuickRules] = sbUseState([]);
  const [busy, setBusy] = sbUseState(false);
  const [submitted, setSubmitted] = sbUseState(false);
  const [appliedId, setAppliedId] = sbUseState('');
  const [status, setStatus] = sbUseState('');
  const [error, setError] = sbUseState('');

  sbUseEffect(() => {
    if (!projectId || !g?.latest) return undefined;
    let alive = true;
    ctx.api
      .getQuickRules({
        projectId,
        kind: g.kind,
        causeKey: g.latest.causeKey || '',
        params: sbWrongQuickParams(g.latest),
      })
      .then((res) => {
        if (!alive) return;
        if (Array.isArray(res?.quickRules)) setQuickRules(res.quickRules);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [projectId, g?.key, ctx.api]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    ctx.letNextThrough?.();
    try {
      const res = await ctx.api.reportWrongReminder({
        projectId,
        sessionId: g.sessionId,
        causeId: g.latest.causeId,
        reason,
        note: note.trim().slice(0, 200),
      });
      if (Array.isArray(res?.quickRules) && res.quickRules.length) setQuickRules(res.quickRules);
      setSubmitted(true);
      setStatus(t('remind.wrong.recorded'));
    } catch (err) {
      ctx.letNextThrough?.(false);
      setError(sbErrorMessage(t, err));
    } finally {
      setBusy(false);
    }
  };

  const applyQuick = async (qr) => {
    if (busy || !qr?.rule) return;
    setBusy(true);
    setError('');
    ctx.letNextThrough?.();
    try {
      if (!submitted) {
        await ctx.api.reportWrongReminder({
          projectId,
          sessionId: g.sessionId,
          causeId: g.latest.causeId,
          reason,
          note: note.trim().slice(0, 200),
          quickRule: qr.rule,
        });
        setSubmitted(true);
      } else {
        await ctx.api.applyQuickRule({ projectId, rule: qr.rule });
      }
      setAppliedId(qr.id || qr.label || 'done');
      setStatus(t('remind.wrong.applied'));
    } catch (err) {
      ctx.letNextThrough?.(false);
      setError(sbErrorMessage(t, err));
    } finally {
      setBusy(false);
    }
  };

  return h(
    'div',
    { className: 'sl-wrong-box', 'data-wrong-for': g.latest.causeId },
    h('div', { className: 'sl-wrong-head' }, t('remind.wrong.title')),
    h(
      'div',
      { className: 'sl-wrong-chips', role: 'group', 'aria-label': t('remind.wrong.title') },
      SB_WRONG_REASONS.map((r) =>
        h(
          'button',
          {
            key: r,
            type: 'button',
            className: 'sl-wrong-chip',
            'data-reason': r,
            'aria-pressed': reason === r ? 'true' : 'false',
            disabled: busy,
            onClick: () => setReason(r),
          },
          t(sbWrongReasonKey(r))
        )
      )
    ),
    h('input', {
      className: 'sl-input sl-wrong-note',
      type: 'text',
      value: note,
      maxLength: 200,
      disabled: busy,
      placeholder: t('remind.wrong.notePlaceholder'),
      'aria-label': t('remind.wrong.notePlaceholder'),
      onChange: (e) => setNote(e.target.value),
      onKeyDown: (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        } else if (e.key === 'Enter' && !e.nativeEvent?.isComposing) {
          e.preventDefault();
          void submit();
        }
      },
    }),
    quickRules.length
      ? h(
          'div',
          { className: 'sl-quick-rules' },
          h('div', { className: 'sl-quick-title' }, t('remind.wrong.quickTitle')),
          h(
            'div',
            { className: 'sl-quick-list' },
            quickRules.map((qr) => {
              const id = qr.id || qr.label;
              const isApplied = appliedId === id;
              return h(
                'button',
                {
                  key: id,
                  type: 'button',
                  className: 'sl-quick-btn',
                  'data-action': 'apply-quick-rule',
                  'data-applied': isApplied ? 'true' : undefined,
                  disabled: busy || isApplied,
                  onClick: () => void applyQuick(qr),
                },
                qr.label || sbRuleSummaryText(qr.rule, t)
              );
            })
          )
        )
      : null,
    h(
      'div',
      { className: 'sl-wrong-actions' },
      h(
        'button',
        {
          type: 'button',
          className: 'sl-btn-sm is-primary',
          'data-action': 'wrong-submit',
          disabled: busy || submitted,
          onClick: () => void submit(),
        },
        busy ? t('sidebar.action.working') : t('remind.wrong.submit')
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'sl-btn-sm',
          disabled: busy,
          onClick: onClose,
        },
        t('remind.wrong.cancel')
      ),
      status ? h('span', { className: 'sl-wrong-status', role: 'status' }, status) : null
    ),
    error ? h('div', { className: 'sl-inline-error', role: 'alert' }, error) : null
  );
}

function SbReminderLog({ t, project, sessionsById, ctx, collapsed, toggleCollapsed, away: awayProp }) {
  // Which problems are opened to show each reminder (user 2026-12-03); not stored.
  const [opened, setOpened] = sbUseState(() => new Set());
  // 知道了 in flight (cause ids) and the last failure, per problem.
  const [acking, setAcking] = sbUseState(() => new Set());
  const [ackError, setAckError] = sbUseState(null);
  // 0.2.3: the one reminder whose output is shown (sbReminderOutputKey), '' = none; not stored.
  const [openOutput, setOpenOutput] = sbUseState('');
  // 0.2.x: the one reminder whose "This is wrong" feedback panel is open, '' = none.
  const [wrongOpenKey, setWrongOpenKey] = sbUseState('');
  const on = sbRemindOn(ctx.settings);
  const log = sbReminderGroups(project);
  if (on && !log.groups.length) return null;
  const acknowledge = async (g) => {
    const causeId = g.latest.causeId;
    if (acking.has(causeId)) return;
    setAckError(null);
    setAcking((prev) => new Set(prev).add(causeId));
    ctx.letNextThrough?.();
    try {
      await ctx.callRpc('acknowledgeReminder', { sessionId: g.sessionId, causeId });
    } catch (err) {
      ctx.letNextThrough?.(false);
      setAckError({ key: g.key, text: t('sidebar.action.failed', { message: sbErrorMessage(t, err) }) });
    } finally {
      setAcking((prev) => {
        const next = new Set(prev);
        next.delete(causeId);
        return next;
      });
    }
  };
  const isCollapsed = collapsed.remindLog === true;
  const right = on ? t('board.remindLog.sub', { e: log.forYou, u: log.waiting }) : '';
  const toggleOpen = (key) => {
    // Folding a problem closes its output panel too.
    if (opened.has(key)) setOpenOutput((cur) => sbReminderOutputNext(cur, { closeGroup: key }));
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const toggleOutput = (key) => setOpenOutput((cur) => sbReminderOutputNext(cur, { toggle: key }));
  const toggleWrong = (key) => setWrongOpenKey((cur) => (cur === key ? '' : key));
  // Split into "since you left" / "earlier" only while the come-back banner shows (§2.13).
  // Same window as the banner (user 2026-12-01): problems last reminded after coming back sit
  // on top without a heading, the absence gets "since you left", anything before it "earlier".
  const away = awayProp && awayProp.sinceMs ? awayProp : null;
  const rows = [];
  if (!isCollapsed) {
    if (!on) rows.push(h('div', { key: 'off', className: 'sl-rl-off' }, t('board.remindLog.off')));
    else {
      // Order (user 2026-12-04): for you → waiting for the model → 「已处理 N」 and the done ones.
      // While the banner shows, the open ones split once (each part: for you, then waiting).
      for (const item of sbReminderLayout(log.groups, away)) {
        if (item.type === 'done') {
          rows.push(h('div', { key: 'done-group', className: 'sl-rl-group' }, t('board.remindLog.done', { n: log.done })));
        } else if (item.type === 'div') {
          rows.push(h('div', { key: `div-${item.mode}`, className: 'sl-rl-div' }, item.mode === 'away' ? t('board.remindLog.away', { time: away.durationText || '' }) : t('board.remindLog.earlier')));
        } else {
          const g = item.g;
          rows.push(
            sbReminderRow({
              t,
              projectId: project?.projectId || '',
              g,
              ctx,
              sessionsById,
              isOpen: opened.has(g.key),
              toggleOpen,
              openOutput,
              toggleOutput,
              wrongOpen: wrongOpenKey === g.key,
              toggleWrong,
              acknowledge,
              acking: acking.has(g.latest.causeId),
              error: ackError && ackError.key === g.key ? ackError.text : '',
            })
          );
        }
      }
    }
  }
  return h(
    'section',
    { className: 'sl-sec', 'data-section': 'remind-log' },
    h(
      'button',
      {
        type: 'button',
        className: 'sl-sec-head is-toggle',
        'aria-expanded': isCollapsed ? 'false' : 'true',
        onClick: () => {
          // Collapsing the reminder log closes its output and feedback panels.
          if (!isCollapsed) {
            setOpenOutput('');
            setWrongOpenKey('');
          }
          toggleCollapsed('remindLog', !isCollapsed);
        },
      },
      h('span', null, t('board.remindLog', { n: on ? log.groups.length : 0 })),
      h('span', { className: 'sl-sec-right' }, right ? h('span', { className: 'sl-sec-sub' }, right) : null, h('span', { className: 'sl-chev', 'aria-hidden': 'true' }, isCollapsed ? '▸' : '▾'))
    ),
    rows
  );
}

/**
 * One problem of the reminder log, in three layers (0.2.1, user 2026-12-04):
 * 1. kind + subject (file names, full path on hover);
 * 2. status tag + one sentence (waiting: what the model is asked to do, the command on its own
 *    line; for you: bold "what happened →" + what to do; done: the grey tag only);
 * 3. how it goes away (open ones), then session · times with 知道了 / 这条不对 / ▸ 展开 on the right.
 * Opened: each reminder in a light inset block, and the closing tag when the user answered.
 */
function sbReminderRow({ t, projectId = '', g, ctx, sessionsById, isOpen, toggleOpen, openOutput = '', toggleOutput = () => {}, wrongOpen = false, toggleWrong = () => {}, acknowledge, acking, error }) {
  const s = sessionsById.get(g.sessionId) || null;
  const title = s ? sbSessionTitle(t, s) : sbSessionTitle(t, { id: g.sessionId || '' });
  const done = sbReminderDone(g.status);
  const doneTag = done ? sbReminderDoneTag(t, g.latest, ctx.rowNow) : null;
  const w = done ? null : sbReminderWording(t, { ...g.latest, attempt: g.count }, { status: g.status });
  const canAck = !done && sbCanAcknowledge(g.latest);
  const canWrong = sbCanReportWrong(g.latest);
  let status;
  if (g.status === 'handed') {
    status = h('span', { className: 'sl-rl-st' }, h(SbTag, { tone: 'handed', t }), w ? h('span', { className: 'sl-rl-lead' }, sbRenderParts(w.lead)) : null, w ? ' ' : null, w ? sbRenderParts(w.ask) : null);
  } else if (g.status === 'waiting') {
    status = h('span', { className: 'sl-rl-st' }, h(SbTag, { tone: 'waiting', t }), w ? sbRenderParts(w.sentence) : null);
  } else {
    status = h('span', { className: 'sl-rl-st' }, h(SbTag, { tone: 'handled', t, done: doneTag }));
  }
  const answered = doneTag && doneTag.kind !== 'handled';
  return h(
    'div',
    { key: g.key, className: 'sl-rl', 'data-session-id': g.sessionId, 'data-status': doneTag && doneTag.kind !== 'handled' ? doneTag.kind : g.status, 'data-done': done ? 'true' : undefined, 'data-count': String(g.entries.length) },
    h(
      'button',
      { type: 'button', className: 'sl-rl-main', onClick: () => g.sessionId && ctx.navigate(g.sessionId) },
      h('span', { className: 'sl-rl-l1' }, h('span', { className: 'sl-rl-kind' }, sbReminderKind(t, g.kind)), g.subject ? h('span', { className: 'sl-rl-subj' }, sbRenderParts(sbSubjectParts(g.latest))) : null),
      status,
      w && w.cmd ? h('span', { className: 'sl-rl-cmd' }, h('code', { className: 'sl-code', title: w.cmd }, w.cmd)) : null,
      w ? h('span', { className: 'sl-rl-hint' }, sbRenderParts(w.hint)) : null
    ),
    h(
      'div',
      { className: 'sl-rl-foot' },
      h('span', { className: 'sl-rl-meta' }, h('span', { className: 'sl-rl-who' }, title), h('span', { className: 'sl-rl-times' }, ` · ${sbReminderTimes(g.entries, ctx.rowNow)}`)),
      h(
        'span',
        { className: 'sl-rl-acts' },
        canAck ? h('button', { type: 'button', className: 'sl-btn-sm', 'data-action': 'ack', disabled: acking, onClick: () => void acknowledge(g) }, t('board.remindLog.ack')) : null,
        canWrong
          ? h(
              'button',
              {
                type: 'button',
                className: 'sl-rl-wrong',
                'data-action': 'report-wrong',
                'aria-expanded': wrongOpen ? 'true' : 'false',
                onClick: () => toggleWrong(g.key),
              },
              t('remind.wrong')
            )
          : null,
        h('button', { type: 'button', className: 'sl-rl-more', 'aria-expanded': isOpen ? 'true' : 'false', onClick: () => toggleOpen(g.key) }, isOpen ? `▾ ${t('board.remindLog.collapse')}` : `▸ ${t('board.remindLog.expand')}`)
      )
    ),
    error ? h('div', { className: 'sl-inline-error sl-rl-err', role: 'alert' }, error) : null,
    wrongOpen && canWrong ? h(SbWrongReminderBox, { key: `wrong-${g.key}`, t, projectId, g, ctx, onClose: () => toggleWrong(g.key) }) : null,
    isOpen
      ? h(
          'ol',
          { className: 'sl-rl-each' },
          g.entries.map((e, i) => {
            const resp = sbReminderResponse(t, e, ctx.titleOf);
            // 0.2.3 「查看输出」: the check this reminder was about, read from its own session.
            const evId = sbReminderOutputId(e, g.sessionId);
            const outKey = sbReminderOutputKey(g.key, i);
            const outOpen = Boolean(evId) && openOutput === outKey;
            const respEl = resp.text ? h('span', { className: 'sl-rl-one-resp' }, resp.text) : null;
            return h(
              'li',
              { key: `${e.at}-${i}`, className: 'sl-rl-one' },
              h(
                'span',
                { className: 'sl-rl-one-head' },
                h('span', null, `${t('board.remindLog.nth', { n: i + 1 })} · ${sbFormatClock(e.at, ctx.rowNow)}`),
                evId
                  ? h(
                      'span',
                      { className: 'sl-rl-acts' },
                      respEl,
                      h('button', { type: 'button', className: 'sl-text-btn', 'data-action': 'view-output', 'aria-expanded': outOpen ? 'true' : 'false', onClick: () => toggleOutput(outKey) }, outOpen ? t('sidebar.detail.collapse') : t('sidebar.detail.viewOutput'))
                    )
                  : respEl
              ),
              e.summary ? h('span', { className: 'sl-rl-one-sum' }, sbRenderParts(sbSummaryParts(e))) : null,
              outOpen ? h(SbOutput, { t, sessionId: g.sessionId, evidenceId: evId, callRpc: ctx.callRpc, feedStamp: ctx.feedStamp, clientId: ctx.clientId, onClose: () => toggleOutput(outKey) }) : null
            );
          }),
          answered ? h('li', { key: 'end', className: 'sl-rl-one is-end' }, h(SbTag, { tone: 'handled', t, done: doneTag })) : null
        )
      : null
  );
}

/* --------------------------------------------------------- recently done line (§4.2.1 ⑥) */

function SbDoneLine({ t, sessions, projects, ctx }) {
  const [open, setOpen] = sbUseState(false);
  const titles = sessions.map((s) => sbSessionTitle(t, s)).join(' · ');
  return h(
    'section',
    { className: 'sl-sec', 'data-section': 'done' },
    h(
      'button',
      { type: 'button', className: 'sl-done-line', 'aria-expanded': open ? 'true' : 'false', onClick: () => setOpen(!open) },
      h('span', { className: 'sl-done-n' }, t('board.done', { n: sessions.length })),
      h('span', { className: 'sl-done-titles' }, open ? t('checklist.collapse') : titles)
    ),
    open ? h(SbRows, { t, sessions, projects, showProject: false, ctx }) : null
  );
}

/* ------------------------------------------------------------------ detail */

function SbOutput({ t, sessionId, evidenceId, callRpc, feedStamp = '', clientId = '', onClose }) {
  const [state, setState] = sbUseState({ status: 'loading', content: '', truncated: false });
  const [copied, setCopied] = sbUseState(false);
  const [attempt, setAttempt] = sbUseState(0);
  // 0.2.3: right after a restart the session may not be in Slate's index yet
  // (slate/session-not-found). Keep 正在读取输出… and read again on each new snapshot,
  // for up to SB_OUTPUT_WAIT_MS from the click (sbOutputAfterError).
  const stampRef = sbUseRef(feedStamp);
  stampRef.current = feedStamp;
  const startedRef = sbUseRef(Date.now());
  const waitingRef = sbUseRef(null); // stamp the last session-not-found was read at
  // 0.2.3: over the per-window lookup limit (slate/rate-limited) read again a second later.
  const rateRef = sbUseRef(0);
  sbUseEffect(() => {
    startedRef.current = Date.now();
    waitingRef.current = null;
    rateRef.current = 0;
    const timer = setTimeout(() => {
      if (waitingRef.current === null) return;
      waitingRef.current = null;
      setState({ status: 'unavailable', content: '', truncated: false });
    }, SB_OUTPUT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [sessionId, evidenceId]);
  sbUseEffect(() => {
    let alive = true;
    let later = null;
    const readAt = stampRef.current;
    callRpc('getEvidenceOutput', sbOutputPayload(sessionId, evidenceId, clientId))
      .then((res) => {
        if (!alive) return;
        waitingRef.current = null;
        setState({ status: 'ready', content: String(res?.content ?? ''), truncated: res?.truncated === true });
      })
      .catch((err) => {
        if (!alive) return;
        const next = sbOutputAfterError(err, { startedAt: startedRef.current, now: Date.now(), readAt, latest: stampRef.current, rateRetries: rateRef.current });
        if (next === 'later') {
          rateRef.current += 1;
          later = setTimeout(() => {
            if (alive) setAttempt((n) => n + 1);
          }, SB_OUTPUT_RATE_DELAY_MS);
        } else if (next === 'retry') {
          waitingRef.current = null;
          setAttempt((n) => n + 1);
        } else if (next === 'wait') {
          waitingRef.current = readAt;
        } else {
          waitingRef.current = null;
          setState({ status: 'unavailable', content: '', truncated: false });
        }
      });
    return () => {
      alive = false;
      if (later !== null) clearTimeout(later);
    };
  }, [callRpc, sessionId, evidenceId, clientId, attempt]);
  sbUseEffect(() => {
    if (waitingRef.current === null || waitingRef.current === feedStamp) return;
    waitingRef.current = null;
    setAttempt((n) => n + 1);
  }, [feedStamp]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(state.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be blocked; the text stays selectable in the box.
    }
  };

  if (state.status === 'loading') return h('div', { className: 'sl-detail-note' }, t('sidebar.detail.outputLoading'));
  if (state.status === 'unavailable') {
    return h(
      'div',
      { className: 'sl-output-bar is-left' },
      h('span', { className: 'sl-detail-note' }, t('sidebar.detail.outputUnavailable')),
      h('button', { type: 'button', className: 'sl-text-btn', onClick: onClose }, t('sidebar.detail.collapse'))
    );
  }
  return h(
    'div',
    { className: 'sl-output' },
    h('pre', { className: 'sl-output-box', tabIndex: 0 }, state.content),
    h(
      'div',
      { className: 'sl-output-bar' },
      state.truncated ? h('span', { className: 'sl-detail-note sl-output-trunc' }, t('sidebar.detail.outputTruncated')) : null,
      h('button', { type: 'button', className: 'sl-text-btn', onClick: copy }, copied ? t('sidebar.detail.copied') : t('sidebar.detail.copy')),
      h('button', { type: 'button', className: 'sl-text-btn', onClick: onClose }, t('sidebar.detail.collapse'))
    )
  );
}

function SbDetail({ t, session, project, ctx }) {
  const { callRpc, navigate, canFix, canDispatch, now } = ctx;
  const [state, setState] = sbUseState({ status: 'loading', data: null });
  const [attempt, setAttempt] = sbUseState(0);
  const [openOutput, setOpenOutput] = sbUseState('');
  const [dispatchOpen, setDispatchOpen] = sbUseState(false);
  const [brief, setBrief] = sbUseState('');
  const [busy, setBusy] = sbUseState(false);
  const [actionError, setActionError] = sbUseState('');

  sbUseEffect(() => {
    let alive = true;
    setState({ status: 'loading', data: null });
    callRpc('getSessionDetail', { sessionId: session.id })
      .then((res) => alive && setState({ status: 'ready', data: sbNormalizeDetail(res) }))
      .catch(() => alive && setState({ status: 'failed', data: null }));
    return () => {
      alive = false;
    };
  }, [callRpc, session.id, attempt]);

  const data = state.data;
  const runAction = async (fn) => {
    if (busy) return;
    setBusy(true);
    setActionError('');
    try {
      const res = await fn();
      if (res && typeof res.sessionId === 'string' && res.sessionId) navigate(res.sessionId, { force: true });
      setDispatchOpen(false);
      setBrief('');
    } catch (err) {
      setActionError(t('sidebar.action.failed', { message: sbErrorMessage(t, err) }));
    } finally {
      setBusy(false);
    }
  };

  const fix = () => {
    const failed = data?.evidence?.find((e) => e.status === 'failed' && e.id);
    return runAction(() => callRpc('dispatchFix', failed ? { sessionId: session.id, evidenceId: failed.id } : { sessionId: session.id }));
  };
  const sendBrief = () => {
    const text = brief.trim().slice(0, 2000);
    if (!text) return undefined;
    return runAction(() =>
      callRpc('dispatchSession', { projectId: session.projectId || project?.projectId, brief: text, targetSessionId: session.id })
    );
  };

  const blocks = [];
  if (state.status === 'loading') {
    blocks.push(h('div', { key: 'loading', className: 'sl-detail-note' }, t('sidebar.detail.loading')));
  } else if (state.status === 'failed') {
    blocks.push(
      h(
        'div',
        { key: 'failed', className: 'sl-detail-note' },
        t('sidebar.detail.failed'),
        ' ',
        h('button', { type: 'button', className: 'sl-text-btn', onClick: () => setAttempt((n) => n + 1) }, t('sidebar.detail.retry'))
      )
    );
  } else if (data) {
    if (data.evidence.length) {
      blocks.push(
        h(
          'div',
          { key: 'checks', className: 'sl-detail-block', 'data-block': 'checks' },
          h('div', { className: 'sl-detail-label' }, t('sidebar.detail.checks')),
          data.evidence.map((ev, i) => {
            const key = ev.id || `ev-${i}`;
            const isOpen = openOutput === key;
            return h(
              'div',
              { key, className: 'sl-ev' },
              h(
                'div',
                { className: 'sl-ev-row' },
                h(
                  'span',
                  { className: 'sl-ev-text', 'data-s': ev.status, title: ev.command },
                  h('span', { className: 'sl-ev-mark', 'aria-hidden': 'true' }, ev.status === 'failed' ? '✕' : ev.status === 'passed' ? '✓' : '·'),
                  ' ',
                  sbEvidenceText(ev, now)
                ),
                ev.id
                  ? h(
                      'button',
                      { type: 'button', className: 'sl-text-btn', 'aria-expanded': isOpen ? 'true' : 'false', onClick: () => setOpenOutput(isOpen ? '' : key) },
                      isOpen ? t('sidebar.detail.collapse') : t('sidebar.detail.viewOutput')
                    )
                  : null
              ),
              isOpen ? h(SbOutput, { t, sessionId: session.id, evidenceId: ev.id, callRpc, feedStamp: ctx.feedStamp, clientId: ctx.clientId, onClose: () => setOpenOutput('') }) : null
            );
          })
        )
      );
    }
    if (data.changes) {
      blocks.push(
        h(
          'div',
          { key: 'changes', className: 'sl-detail-block', 'data-block': 'changes' },
          h(
            'div',
            { className: 'sl-detail-label' },
            sbPlural(t, 'sidebar.detail.changes', data.changes.count, { added: data.changes.added, removed: data.changes.removed })
          ),
          data.changes.paths.length
            ? h('ul', { className: 'sl-path-list' }, data.changes.paths.map((p) => h('li', { key: p, title: p }, p)))
            : null
        )
      );
    }
    if (data.todo.length) {
      const statusKey = { completed: 'sidebar.detail.todo.completed', in_progress: 'sidebar.detail.todo.inProgress', pending: 'sidebar.detail.todo.pending' };
      blocks.push(
        h(
          'div',
          { key: 'todo', className: 'sl-detail-block', 'data-block': 'todo' },
          h('div', { className: 'sl-detail-label' }, t('sidebar.detail.todo')),
          h(
            'ul',
            { className: 'sl-plain-list' },
            data.todo.map((it, i) =>
              h(
                'li',
                { key: i, className: 'sl-todo', 'data-status': it.status },
                h('span', { className: 'sl-todo-status' }, t(statusKey[it.status])),
                h('span', { className: 'sl-todo-text', title: it.text }, it.text)
              )
            )
          )
        )
      );
    }
    if (data.folds.length) {
      blocks.push(
        h(
          'div',
          { key: 'folds', className: 'sl-detail-block', 'data-block': 'folds' },
          h('div', { className: 'sl-detail-label' }, t('sidebar.detail.folds')),
          h('ul', { className: 'sl-plain-list' }, data.folds.map((f, i) => h('li', { key: i, title: f }, f)))
        )
      );
    }
    if (!blocks.length) blocks.push(h('div', { key: 'empty', className: 'sl-detail-note' }, t('sidebar.detail.empty')));
  }

  const fixable = canFix(session);
  const dispatchable = canDispatch(session);
  const [resumeNote, setResumeNote] = sbUseState('');
  // 0.2.2 (NOTES decision 13, shot-session-row): a failing / error row gets the inbox's buttons
  // (知道了 · secondary fix · primary fix); 打开会话 is in the row's 「⋯」 menu. An escalated
  // failing opens with a 「Slate 提醒」 block saying how often the model was reminded.
  const target = sbFixTarget(session);
  if (target) {
    const escalated = sbEscalatedEntries(project, session);
    const failingEsc = target.kind === 'failing' ? sbEscalatedFailing(session) || escalated.find((e) => e.kind === 'failing') || null : null;
    const other = escalated.find((e) => e.kind !== 'failing') || null;
    const fixHere = ctx.fixHere(session);
    const failedEv = data?.evidence?.find((e) => e.status === 'failed' && e.id);
    const menu = other && sbCanTakeover(ctx, session, other) ? [{ label: t('inbox.takeover'), endpoint: 'spawnTakeover', payload: { sessionId: session.id, causeId: other.causeId }, action: 'takeover' }] : [];
    let remindBlock = null;
    if (failingEsc) {
      const n = Number.isInteger(failingEsc.attempt) ? failingEsc.attempt : 1;
      const times = sbCauseTimes(project, session.id, failingEsc.causeId, ctx.locale === 'en' ? ', ' : '、', now);
      const text = t('inbox.detailRemindFailing', { kind: sbReminderKind(t, 'failing'), n, times: times && n > 1 ? t('inbox.hint.times', { times }) : '' });
      remindBlock = h('div', { key: 'remind', className: 'sl-detail-block', 'data-block': 'remind' }, h('div', { className: 'sl-detail-label' }, t('inbox.detailRemind')), h('div', { className: 'sl-detail-line', title: text }, text));
    }
    return h(
      'div',
      { className: 'sl-detail', id: `sl-detail-${session.id}`, 'data-detail-for': session.id },
      remindBlock,
      blocks,
      h(SbFixActions, {
        t,
        session,
        ctx,
        ack: { endpoint: 'acknowledgeState', payload: { sessionId: session.id } },
        here: fixHere ? { ...fixHere, causeId: target.kind === 'failing' ? (failingEsc?.causeId || fixHere.causeId || null) : null } : null,
        hereLabel: t('sidebar.action.fixHere'),
        fresh: fixable ? { label: t('sidebar.action.fix'), endpoint: 'dispatchFix', payload: failedEv ? { sessionId: session.id, evidenceId: failedEv.id } : { sessionId: session.id }, action: 'fix' } : null,
        menu,
      })
    );
  }
  return h(
    'div',
    { className: 'sl-detail', id: `sl-detail-${session.id}`, 'data-detail-for': session.id },
    blocks,
    h(
      'div',
      { className: 'sl-detail-actions' },
      h('button', { type: 'button', className: 'sl-btn-sm', 'data-action': 'open', onClick: () => navigate(session.id) }, t('sidebar.action.open')),
      fixable
        ? h(
            'button',
            { type: 'button', className: 'sl-btn-sm is-primary', 'data-action': 'fix', disabled: busy, onClick: fix },
            busy ? t('sidebar.action.working') : t('sidebar.action.fix')
          )
        : null,
      dispatchable && !dispatchOpen
        ? h(
            'button',
            { type: 'button', className: 'sl-btn-sm', 'data-action': 'dispatch', onClick: () => setDispatchOpen(true) },
            t('sidebar.action.dispatch')
          )
        : null,
      // §4.4 "Resume" (M11): interrupted sessions only.
      h(SbResumeButton, { t, session, project, ctx, setNote: setResumeNote, setError: setActionError })
    ),
    resumeNote ? h('div', { className: 'sl-ib-note', role: 'status' }, resumeNote) : null,
    dispatchable && dispatchOpen
      ? h(
          'div',
          { className: 'sl-dispatch-box', 'data-dispatch-box': 'true' },
          h('input', {
            className: 'sl-input',
            type: 'text',
            value: brief,
            maxLength: 2000,
            autoFocus: true,
            disabled: busy,
            placeholder: t('sidebar.action.dispatchPlaceholder'),
            'aria-label': t('sidebar.action.dispatchPlaceholder'),
            onChange: (e) => setBrief(e.target.value),
            onKeyDown: (e) => {
              if (e.key === 'Enter' && !e.nativeEvent?.isComposing) {
                e.preventDefault();
                void sendBrief();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDispatchOpen(false);
              }
            },
          }),
          h(
            'button',
            { type: 'button', className: 'sl-btn-sm is-primary', disabled: busy || !brief.trim(), onClick: () => void sendBrief() },
            busy ? t('sidebar.action.working') : t('sidebar.action.dispatchSend')
          ),
          h(
            'button',
            { type: 'button', className: 'sl-btn-sm', disabled: busy, onClick: () => setDispatchOpen(false) },
            t('sidebar.action.dispatchCancel')
          )
        )
      : null,
    actionError ? h('div', { className: 'sl-inline-error', role: 'alert' }, actionError) : null
  );
}

/* --------------------------------------------------------------------- row */

function SbRow({ t, session, project, showProject, ctx, chipOpen = false }) {
  const { expandedId, setExpandedId, menuId, setMenuId, notice, navigate, rowNow, currentSessionId, settings, capabilities } = ctx;
  const escalated = sbIsEscalated(session);
  const reminder = sbReminderLine(t, session, settings, rowNow, ctx.titleOf);
  const expanded = expandedId === session.id;
  const menuOpen = menuId === session.id;
  const tone = sbStateTone(session.state);
  const line2 = sbLine2(t, session);
  const ratio = sbRatio(session, { currentSessionId, settings, capabilities });
  const branch = sbBranch(session);
  const time = sbFormatTime(t, session.lastActivityAt || session.stateAt, rowNow);
  const stateLabel = t(`sidebar.state.${session.state}`);
  const title = sbSessionTitle(t, session);
  const projectName = showProject && project ? (project.kind === SB_UNASSIGNED_KIND ? t('sidebar.project.unassigned') : project.name || '') : '';
  const canSave = sbCanSaveToMemory(session, project, { settings, capabilities });

  // 0.2.2 (NOTES 「打开会话」): the row under an open chip opens its session (the inbox below
  // it is the detail); hovering says so with 「打开 ↗」 in place of the time.
  const toggle = () => {
    setMenuId('');
    if (chipOpen) {
      navigate(session.id);
      return;
    }
    setExpandedId(expanded ? '' : session.id);
  };

  return h(
    'div',
    {
      className: 'sl-row-wrap',
      'data-session-id': session.id,
      'data-state': session.state,
      'data-attention': tone && sbIsAttention(session.state) ? tone : escalated ? 'escalated' : undefined,
      'data-escalated': escalated ? 'true' : undefined,
      'data-chip-open': chipOpen ? 'true' : undefined,
      'data-current': session.id === currentSessionId ? 'true' : undefined,
    },
    h(
      'div',
      {
        className: 'sl-row',
        'data-remind': reminder ? 'true' : undefined,
        role: 'button',
        tabIndex: 0,
        'aria-expanded': chipOpen ? undefined : expanded ? 'true' : 'false',
        'aria-controls': expanded && !chipOpen ? `sl-detail-${session.id}` : undefined,
        'data-opens': chipOpen ? 'session' : undefined,
        title: chipOpen ? t('sidebar.action.open') : undefined,
        onClick: toggle,
        onKeyDown: (e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        },
      },
      h(
        'div',
        { className: 'sl-line1' },
        h('span', { className: 'sl-glyph', 'data-s': session.state, role: 'img', 'aria-label': stateLabel, title: stateLabel }, SB_GLYPHS[session.state]),
        projectName ? h('span', { className: 'sl-proj-prefix', title: projectName }, `${projectName} ·`) : null,
        h('span', { className: 'sl-title', title }, title),
        escalated ? h('span', { className: 'sl-up', role: 'img', 'aria-label': t('remind.escalated'), title: t('remind.escalated') }, '↑') : null,
        branch ? h('span', { className: 'sl-branch', title: branch }, branch) : null,
        ratio
          ? h(
              'span',
              {
                className: 'sl-ratio',
                'data-tone': ratio.tone,
                title: sbRatioLabel(t, ratio, rowNow),
                'aria-label': sbRatioLabel(t, ratio, rowNow),
              },
              `${ratio.pct}%`
            )
          : null,
        time ? h('span', { className: 'sl-time' }, time) : null,
        chipOpen ? h('span', { className: 'sl-open-hint', 'aria-hidden': 'true' }, t('sidebar.row.openHint')) : null
      ),
      h('div', { className: 'sl-line2', 'data-empty': line2.empty ? 'true' : 'false', title: line2.empty ? undefined : line2.text }, line2.text),
      // §4.3 reminder line: only the newest Slate reminder, one line.
      reminder
        ? h(
            'div',
            { className: 'sl-remind', title: reminder.title || undefined },
            h('span', { className: 'sl-remind-pre' }, 'Slate · '),
            h('span', { className: 'sl-remind-kind' }, reminder.kind),
            h('span', { className: 'sl-remind-arrow' }, ' → '),
            h('span', { className: 'sl-remind-resp', 'data-tone': reminder.resp.tone }, reminder.resp.tone === 'escalated' ? '↑ ' : reminder.resp.tone === 'none' ? '○ ' : '', reminder.resp.text)
          )
        : null
    ),
    h(
      'button',
      {
        type: 'button',
        className: 'sl-more-btn',
        'aria-label': t('sidebar.more'),
        title: t('sidebar.more'),
        'aria-haspopup': 'menu',
        'aria-expanded': menuOpen ? 'true' : 'false',
        onClick: (e) => {
          e.stopPropagation();
          setMenuId(menuOpen ? '' : session.id);
        },
      },
      '⋯'
    ),
    menuOpen
      ? h(
          'div',
          {
            className: 'sl-menu',
            role: 'menu',
            onKeyDown: (e) => {
              if (e.key === 'Escape') setMenuId('');
            },
          },
          h(
            'button',
            {
              type: 'button',
              role: 'menuitem',
              className: 'sl-menu-item',
              onClick: () => {
                setMenuId('');
                navigate(session.id);
              },
            },
            t('sidebar.menu.open')
          ),
          // Phase 2 slot (§4.7): "save to memory" — sbCanSaveToMemory is false in Phase 1.
          canSave
            ? h(
                'button',
                { type: 'button', role: 'menuitem', className: 'sl-menu-item', disabled: session.milestoneSaved === true },
                session.milestoneSaved ? t('sidebar.menu.savedMemory') : t('sidebar.menu.saveMemory')
              )
            : null
        )
      : null,
    notice && notice.id === session.id ? h('div', { className: 'sl-row-notice', role: 'status' }, notice.text) : null,
    expanded && !chipOpen ? h(SbDetail, { t, session, project, ctx }) : null
  );
}

function SbRows({ t, sessions, projects, showProject, ctx }) {
  return sessions.map((s) =>
    h(SbRow, { key: s.id, t, session: s, project: projects.get(s.projectId) || null, showProject, ctx })
  );
}

/* ---------------------------------------------------------------- sections */

function SbSection({ id, title, collapsible, collapsed, onToggle, children }) {
  return h(
    'section',
    { className: 'sl-sec', 'data-section': id },
    collapsible
      ? h(
          'button',
          {
            type: 'button',
            className: 'sl-sec-head is-toggle',
            'aria-expanded': collapsed ? 'false' : 'true',
            onClick: onToggle,
          },
          h('span', null, title),
          h('span', { className: 'sl-chev', 'aria-hidden': 'true' }, collapsed ? '▸' : '▾')
        )
      : h('div', { className: 'sl-sec-head' }, title),
    collapsed ? null : children
  );
}

function SbCurrentView({ t, snapshot, ctx, collapsed, toggleCollapsed, onWrite, projectOverride }) {
  const projects = sbUseMemo(() => sbProjectsById(snapshot), [snapshot]);
  const sessionsById = sbUseMemo(() => new Map(sbSessions(snapshot).map((s) => [s.id, s])), [snapshot]);
  const base = sbUseMemo(() => sbCurrentView(snapshot, ctx.currentSessionId, ctx.resolvedProjectId), [snapshot, ctx.currentSessionId, ctx.resolvedProjectId]);

  if (!base.projectId) return h('div', { className: 'sl-view', 'data-view': 'current' }, h('div', { className: 'sl-empty' }, t('sidebar.empty.noProject')));

  // A checklist write shows at once; the next snapshot with a newer revision takes over.
  let v = base;
  if (projectOverride && projectOverride.projectId === base.projectId && !(snapshot.revision > projectOverride.baseRevision)) {
    v = { ...base, project: { ...(base.project || {}), ...projectOverride.project } };
  }
  const project = v.project || { projectId: v.projectId, name: '', kind: '' };
  const nothing = !v.need.length && !v.running.length && !v.done.length && !v.acked.length;
  const away = ctx.awayOn ? awaySummary(t, snapshot, ctx.awayLast, { projectId: v.projectId }) : null;

  return h(
    'div',
    { className: 'sl-view', 'data-view': 'current', 'data-project-id': v.projectId },
    h(SbAwayBanner, { t, away, onClose: ctx.closeAway }),
    h(SbProjectCard, { t, view: v, ctx, onWrite }),
    v.need.length || v.acked.length ? h(SbNeedChips, { t, sessions: v.need, projects, ctx, acked: v.acked }) : null,
    v.running.length
      ? h(SbSection, { id: 'running', title: t('sidebar.section.running', { n: v.running.length }) }, h(SbRows, { t, sessions: v.running, projects, showProject: false, ctx }))
      : null,
    h(SbReminderLog, { t, project, sessionsById, ctx, collapsed, toggleCollapsed, away }),
    v.done.length ? h(SbDoneLine, { t, sessions: v.done, projects, ctx }) : null,
    nothing ? h('div', { className: 'sl-empty' }, t('sidebar.empty.current')) : null
  );
}

function SbAllView({ t, snapshot, ctx, collapsed, toggleCollapsed }) {
  const projects = sbUseMemo(() => sbProjectsById(snapshot), [snapshot]);
  const v = sbUseMemo(() => sbAllView(snapshot), [snapshot]);
  const groups = [
    ['attention', 'sidebar.section.attention', v.attention],
    ['running', 'sidebar.section.running', v.running],
    ['done', 'sidebar.section.recentDone', v.done],
  ].filter(([id, , list]) => list.length > 0 || (id === 'attention' && v.acked.length > 0));
  // §4.2.2: the come-back banner counts every project and leaves the checklist out.
  const away = ctx.awayOn ? awaySummary(t, snapshot, ctx.awayLast, { projectId: null }) : null;
  const banner = h(SbAwayBanner, { t, away, onClose: ctx.closeAway });
  if (!groups.length) return h('div', { className: 'sl-view', 'data-view': 'all' }, banner, h('div', { className: 'sl-empty' }, t('sidebar.empty.all')));
  return h(
    'div',
    { className: 'sl-view', 'data-view': 'all' },
    banner,
    groups.map(([id, key, list]) =>
      h(
        SbSection,
        {
          key: id,
          id,
          title: t(key, { n: list.length }),
          collapsible: true,
          collapsed: collapsed[id] === true,
          onToggle: () => toggleCollapsed(id, !(collapsed[id] === true)),
        },
        h(SbRows, { t, sessions: list, projects, showProject: true, ctx }),
        // 0.2.2: acknowledged failing / error rows, grey and compressed, under 「已处理 N」.
        id === 'attention' ? h(SbAckedGroup, { t, sessions: v.acked, ctx, variant: 'row', showProject: true, projects }) : null
      )
    )
  );
}

/* -------------------------------------------------------------------- root */

/**
 * Sidebar body. `feedState` comes from the shared module-level feed (§5.1); everything
 * the list shows is taken from `shown`, which stops following the feed while the list is
 * hovered or focused (§4.5) and catches up 150 ms after both end.
 */
function SlateSidebar(props) {
  const { t, locale, feed, feedState, callRpc, api: apiProp, openSession, sessionId, useSessions, useWorkspaces, uiSessionHolder, away: awayTracker, inputActions } = props;
  const api = sbUseMemo(() => apiProp || createSlateApi(callRpc), [apiProp, callRpc]);
  const currentSessionId = typeof sessionId === 'string' ? sessionId : '';

  const hostById = typeof useSessions === 'function' ? useSessions((s) => s?.byId) : null;
  const archivedRaw = typeof useWorkspaces === 'function' ? useWorkspaces((w) => w?.archivedSessionIds) : null;
  const archived = sbUseMemo(() => sbToIdSet(archivedRaw), [archivedRaw]);

  const [view, setViewState] = sbUseState(() => (sbReadStorage(SB_VIEW_KEY, 'current') === 'all' ? 'all' : 'current'));
  const [collapsed, setCollapsed] = sbUseState(sbReadCollapsed);
  const [shown, setShown] = sbUseState(() => feedState.snapshot);
  const [rowNow, setRowNow] = sbUseState(() => Date.now());
  const [headerNow, setHeaderNow] = sbUseState(() => Date.now());
  const [expandedId, setExpandedId] = sbUseState('');
  const [menuId, setMenuId] = sbUseState('');
  const [notice, setNotice] = sbUseState(null);
  const [refreshing, setRefreshing] = sbUseState(false);
  const [refreshFailed, setRefreshFailed] = sbUseState(false);
  const [projectOverride, setProjectOverride] = sbUseState(null);
  // M11 (§2.13): the last absence this Client saw, shared by its windows.
  const [awayLast, setAwayLast] = sbUseState(() => (awayTracker && typeof awayTracker.getLast === 'function' ? awayTracker.getLast() : null));
  sbUseEffect(() => {
    if (!awayTracker || typeof awayTracker.subscribe !== 'function') return undefined;
    setAwayLast(awayTracker.getLast());
    return awayTracker.subscribe(() => setAwayLast(awayTracker.getLast()));
  }, [awayTracker]);

  const latestRef = sbUseRef(feedState.snapshot);
  const frozenRef = sbUseRef(false);
  const hoverRef = sbUseRef(false);
  const focusRef = sbUseRef(false);
  const releaseTimer = sbUseRef(null);
  const bodyRef = sbUseRef(null);
  latestRef.current = feedState.snapshot;

  // §4.2: "This project" follows the mounted session's working directory. A blank draft
  // is filtered out of the snapshot (§2.5.3), so ask the Host once per session id.
  const [resolved, setResolved] = sbUseState({ sessionId: '', projectId: '' });
  const mountedListed = Boolean(
    currentSessionId && Array.isArray(feedState.snapshot?.sessions) && feedState.snapshot.sessions.some((s) => s && s.id === currentSessionId)
  );
  const hasSnapshot = Boolean(feedState.snapshot);
  sbUseEffect(() => {
    if (!currentSessionId || mountedListed || !hasSnapshot || resolved.sessionId === currentSessionId) return undefined;
    let cancelled = false;
    Promise.resolve()
      .then(() => callRpc('resolveProject', { sessionId: currentSessionId }))
      .then(
        (value) => {
          if (!cancelled) setResolved({ sessionId: currentSessionId, projectId: typeof value?.projectId === 'string' ? value.projectId : '' });
        },
        () => {
          if (!cancelled) setResolved({ sessionId: currentSessionId, projectId: '' });
        }
      );
    return () => {
      cancelled = true;
    };
  }, [currentSessionId, mountedListed, hasSnapshot, resolved.sessionId, callRpc]);
  const resolvedProjectId = resolved.sessionId === currentSessionId ? resolved.projectId : '';

  // Follow the feed unless frozen. Nothing shown yet means nothing to hold still.
  const shownRef = sbUseRef(shown);
  shownRef.current = shown;
  // One-shot pass (§4.5): after 知道了 the snapshot carrying the answer shows at once, even
  // with the pointer still on the list; the freeze then holds as before.
  const passRef = sbUseRef(null);
  sbUseEffect(() => {
    const pass = passRef.current;
    if (pass && Date.now() > pass.until) passRef.current = null;
    const through = Boolean(passRef.current) && (Number(feedState.snapshot?.revision) || 0) > passRef.current.revision;
    if (through) passRef.current = null;
    if (!frozenRef.current || !shownRef.current || through) setShown(feedState.snapshot);
  }, [feedState.snapshot]);
  const letNextThrough = (on = true) => {
    passRef.current = on ? { revision: Number(latestRef.current?.revision) || 0, until: Date.now() + SB_ACK_PASS_MS } : null;
  };

  const clearRelease = () => {
    if (releaseTimer.current !== null) {
      clearTimeout(releaseTimer.current);
      releaseTimer.current = null;
    }
  };
  // `data-frozen` on the list mirrors the freeze for tests and debugging; it is set on the
  // element directly so freezing itself never re-renders the list.
  const markFrozen = (value) => {
    frozenRef.current = value;
    if (bodyRef.current) bodyRef.current.setAttribute('data-frozen', value ? 'true' : 'false');
  };
  const freeze = () => {
    clearRelease();
    markFrozen(true);
  };
  const focusInside = () => {
    const el = bodyRef.current;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    return Boolean(el && active && el !== active && el.contains(active));
  };
  // Live pointer check: a missed pointerleave (content swapped under a still pointer) must
  // not leave the list frozen, so the flags are re-read from the DOM before releasing.
  const hoverInside = () => {
    const el = bodyRef.current;
    try {
      return Boolean(el && el.matches(':hover'));
    } catch {
      return hoverRef.current;
    }
  };
  const scheduleRelease = () => {
    clearRelease();
    releaseTimer.current = setTimeout(() => {
      releaseTimer.current = null;
      focusRef.current = focusInside();
      hoverRef.current = hoverInside();
      if (hoverRef.current || focusRef.current) return;
      markFrozen(false);
      setShown(latestRef.current);
      setRowNow(Date.now());
    }, SB_FREEZE_RELEASE_MS);
  };
  sbUseEffect(() => clearRelease, []);

  // Watchdog: a focused element that unmounts (e.g. the goal input after saving) fires no
  // blur in every engine, and a pointerleave can be missed; re-check every 500 ms so the
  // list never stays frozen with nothing hovered or focused.
  sbUseEffect(() => {
    const id = setInterval(() => {
      if (frozenRef.current && releaseTimer.current === null && !hoverInside() && !focusInside()) {
        hoverRef.current = false;
        focusRef.current = false;
        scheduleRelease();
      }
    }, 500);
    return () => clearInterval(id);
  }, []);

  // Clocks: header text always ticks; row times only tick while not frozen (§4.5).
  sbUseEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setHeaderNow(now);
      if (!frozenRef.current) setRowNow(now);
    }, SB_TICK_MS);
    return () => clearInterval(id);
  }, []);

  sbUseEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), SB_NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  sbUseEffect(() => {
    if (!refreshFailed) return undefined;
    const id = setTimeout(() => setRefreshFailed(false), SB_REFRESH_ERROR_MS);
    return () => clearTimeout(id);
  }, [refreshFailed]);

  // Close the overflow menu on any outside click.
  sbUseEffect(() => {
    if (!menuId) return undefined;
    const onDown = (e) => {
      const wrap = e.target && typeof e.target.closest === 'function' ? e.target.closest('.sl-row-wrap') : null;
      if (!wrap || wrap.getAttribute('data-session-id') !== menuId) setMenuId('');
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [menuId]);

  const setView = (next) => {
    setViewState(next);
    setExpandedId('');
    setMenuId('');
    sbWriteStorage(SB_VIEW_KEY, next);
  };

  const toggleCollapsed = (id, value) => {
    setCollapsed((prev) => {
      const next = { ...prev, [id]: value };
      sbWriteStorage(SB_COLLAPSED_KEY, JSON.stringify(next));
      return next;
    });
  };

  const onRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshFailed(false);
    try {
      await callRpc('refresh', feed?.clientId ? { clientId: feed.clientId } : {});
      if (feed && typeof feed.refreshNow === 'function') await feed.refreshNow();
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  };

  // FR-12: archived / deleted sessions get an in-place notice instead of a jump.
  const navigate = sbUseCallback(
    (id, opts = {}) => {
      if (!id) return;
      if (!opts.force) {
        if (archived.has(id)) {
          setNotice({ id, text: t('sidebar.nav.archived') });
          return;
        }
        if (hostById && typeof hostById === 'object' && Object.keys(hostById).length > 0 && !hostById[id]) {
          setNotice({ id, text: t('sidebar.nav.missing') });
          return;
        }
      }
      try {
        openSession(id);
      } catch {
        setNotice({ id, text: t('sidebar.nav.failed') });
      }
    },
    [archived, hostById, openSession, t]
  );

  const snapshot = shown;
  const protocol = sbProtocol();
  const ctx = {
    callRpc,
    api,
    // The live feed, not the (maybe frozen) shown snapshot: 查看输出 retries follow it.
    feedStamp: sbFeedStamp(feedState.snapshot),
    // This window's id (SSE / presence): its own budget for log lookups (§5.2).
    clientId: typeof feed?.clientId === 'string' ? feed.clientId : '',
    navigate,
    letNextThrough,
    expandedId,
    setExpandedId,
    menuId,
    setMenuId,
    notice,
    rowNow,
    currentSessionId,
    resolvedProjectId,
    settings: snapshot?.settings || {},
    capabilities: snapshot?.capabilities || {},
    now: rowNow,
    canFix: (s) => sbCanFix(s, { protocol, capabilities: snapshot?.capabilities }),
    // 0.2.2: 在原会话修复 / 在原会话处理 (RPC dispatchFixInPlace).
    fixHere: (s) => sbFixHere(s, { protocol, capabilities: snapshot?.capabilities }),
    handleHere: (s, r) => sbHandleHere(s, r, { protocol, capabilities: snapshot?.capabilities }),
    canDispatch: (s) => sbCanDispatch(s, { protocol, capabilities: snapshot?.capabilities }),
    // M9: new-session dispatch from a checklist item, and "ask the model" hint buttons.
    canDispatchNew: SB_DISPATCH_PROTOCOLS.has(String(protocol || '').toLowerCase()) && snapshot?.capabilities?.dispatch === true,
    canAsk: SB_DISPATCH_PROTOCOLS.has(String(protocol || '').toLowerCase()) && snapshot?.capabilities?.dispatch === true,
    locale,
    // Reminder delivery names a session by id (M8 `sessionId` / `spawnedSessionId`).
    titleOf: (id) => {
      const s = Array.isArray(snapshot?.sessions) ? snapshot.sessions.find((x) => x && x.id === id) : null;
      return s ? sbSessionTitle(t, s) : '';
    },
    // M11: come-back summary (§2.13) and in-place inbox (§4.2.4).
    awayLast,
    awayOn: snapshot?.settings?.awaySummary !== false,
    closeAway: () => {
      if (awayTracker && typeof awayTracker.dismiss === 'function') awayTracker.dismiss();
    },
    uiSessionHolder: uiSessionHolder || null,
    // §2.12.4 "Edit in this session": the mounted session's project and its composer.
    sessionProjectId:
      (Array.isArray(snapshot?.sessions) ? snapshot.sessions.find((x) => x && x.id === currentSessionId)?.projectId : '') || resolvedProjectId || '',
    inputActions: inputActions || null,
  };

  // Checklist writes (§2.12.5): the reply carries the project as the Host now sees it.
  const onWrite = async (endpoint, payload) => {
    const res = await callRpc(endpoint, payload);
    const project = res && typeof res === 'object' ? res.project : null;
    if (project && typeof project.projectId === 'string') {
      setProjectOverride({ projectId: project.projectId, project, baseRevision: Number(latestRef.current?.revision) || 0 });
    }
    return res;
  };

  let body;
  if (!snapshot) {
    body = h('div', { className: 'sl-empty' }, feedState.failures >= 2 ? t('shell.unavailable') : t('shell.loading'));
  } else if (view === 'all') {
    body = h(SbAllView, { t, snapshot, ctx, collapsed, toggleCollapsed });
  } else {
    body = h(SbCurrentView, { t, snapshot, ctx, collapsed, toggleCollapsed, onWrite, projectOverride });
  }

  return h(
    'div',
    {
      className: 'slate-root',
      'data-slate-shell': 'projects',
      'data-slate-session': currentSessionId,
      'data-slate-locale': locale,
      lang: locale,
    },
    h(SbHeader, {
      t,
      view,
      setView,
      snapshot: feedState.snapshot,
      failures: feedState.failures,
      headerNow,
      refreshing,
      refreshFailed,
      onRefresh,
    }),
    h(
      'div',
      {
        ref: bodyRef,
        className: 'sl-body',
        'data-frozen-scope': 'true',
        onPointerEnter: () => {
          hoverRef.current = true;
          freeze();
        },
        onPointerLeave: () => {
          hoverRef.current = false;
          if (!focusRef.current) scheduleRelease();
        },
        onFocus: () => {
          focusRef.current = true;
          freeze();
        },
        onBlur: (e) => {
          const next = e.relatedTarget;
          if (next && bodyRef.current && bodyRef.current.contains(next)) return;
          focusRef.current = false;
          if (!hoverRef.current) scheduleRelease();
        },
      },
      body
    )
  );
}
    const SLATE_M4 = (() => {
      const DOCK_CSS = "/* DSH-Slate Composer Dock (SPEC §4.8), S1 glyph (§4.10) and settings page (§4.9).\n   Host tokens only. The two ice-blue values appear only in `.slate-glyph.is-success`\n   (gate X5 / X10). Theme selector follows DSH-Mem0: body[data-ds-dark-theme]. */\n\n.slate-dock-wrap { position: relative; display: inline-flex; max-width: 100%; }\n.slate-dock { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 11px; line-height: 1.5; padding: 0 2px; cursor: pointer; white-space: nowrap; max-width: 100%; }\n.slate-dock:hover { color: var(--dsw-alias-label-secondary); }\n.slate-dock:focus-visible { outline: 1px solid var(--dsw-alias-border-l3); outline-offset: 1px; border-radius: 4px; }\n/* M10 glyph colours (§4.8.2): three family colours plus light grey, never yellow (gate X17).\n   Resting colour is the foreground (label-primary, black / white with the theme), as on the\n   Mem0 and Strata docks; the short line stays grey. Theme selector as in DSH-Mem0. */\n.slate-glyph { width: 18px; height: 18px; flex: none; overflow: visible; color: var(--dsw-alias-label-primary); transition: color .25s ease, filter .25s ease, opacity .25s ease; }\n.slate-glyph.is-error { color: var(--dsw-alias-state-error-primary); }\nbody[data-ds-dark-theme] .slate-glyph.is-success { color: #7dd3fc; filter: drop-shadow(0 0 2px color-mix(in srgb, #7dd3fc 65%, transparent)); }\nbody:not([data-ds-dark-theme]) .slate-glyph.is-success { color: #38bdf8; filter: drop-shadow(0 0 2px color-mix(in srgb, #38bdf8 65%, transparent)); }\n.slate-glyph.is-unavailable { color: var(--dsw-alias-label-tertiary); opacity: .55; }\n/* Motion D (§4.8.3): the S1 lanes move. Running: one CSS transform inside the middle lane's clip.\n   Events run as short requestAnimationFrame loops in dock.js; idle is 0 frames. */\n.slate-glyph .slate-sweep { opacity: 0; }\n.slate-glyph.is-sweep .slate-t2 { opacity: .5; }\n.slate-glyph.is-sweep .slate-sweep { animation: slate-sweep 3.4s ease-in-out infinite; }\n@keyframes slate-sweep { 0% { transform: translateX(0); opacity: 0; } 8% { opacity: 1; } 60% { transform: translateX(19px); opacity: 1; } 66%, 100% { transform: translateX(19px); opacity: 0; } }\n/* Waiting for you: after the raise the node is a ring until every waiting session clears. */\n.slate-glyph.is-hollow:not([data-motion=\"raise\"]) .slate-pulse { fill: none; stroke: currentColor; stroke-width: 1.5px; }\n.slate-dock-text { overflow: hidden; text-overflow: ellipsis; animation: slate-fade .25s ease; }\n@keyframes slate-fade { from { opacity: .25; } to { opacity: 1; } }\n/* Reduced motion: colour only. The hollow node and the dashed lanes are static shapes and stay. */\n@media (prefers-reduced-motion: reduce) {\n  .slate-dock-text, .slate-glyph, .slate-glyph *, .slate-glyph.is-sweep .slate-sweep { animation: none; transition: none; }\n  .slate-glyph.is-sweep .slate-t2 { opacity: .72; }\n}\n.slate-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }\n\n/* Hover card: same box as .strata-dock-card, opens upwards, 8px transparent bridge. */\n.slate-dock-card { position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 60; box-sizing: border-box; width: max-content; min-width: 240px; max-width: min(380px, 90vw); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 6px 20px rgba(0, 0, 0, .14); padding: 8px 10px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); white-space: normal; text-align: left; display: none; flex-direction: column; gap: 2px; }\n.slate-dock-card::after { content: ''; position: absolute; left: 0; right: 0; top: 100%; height: 8px; }\n.slate-dock-wrap:hover .slate-dock-card, .slate-dock-wrap:focus-within .slate-dock-card { display: flex; }\n.slate-dock-card-title { font-weight: 600; color: var(--dsw-alias-label-primary); }\n.slate-dock-card-lead { color: var(--dsw-alias-label-primary); margin-bottom: 2px; overflow-wrap: anywhere; }\n.slate-dock-card-line { color: var(--dsw-alias-label-secondary); }\n.slate-dock-card-recent { display: flex; flex-direction: column; gap: 1px; padding: 3px 0; margin: 2px 0; border-top: 1px solid var(--dsw-alias-border-l1); border-bottom: 1px solid var(--dsw-alias-border-l1); }\n.slate-dock-card-attention { display: flex; flex-direction: column; gap: 1px; }\n.slate-dock-card-item { display: block; max-width: 100%; border: 0; background: transparent; padding: 0; font: inherit; color: var(--dsw-alias-label-secondary); text-align: left; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.slate-dock-card-item:hover { color: var(--dsw-alias-label-primary); text-decoration: underline; }\n.slate-dock-card-foot { display: flex; align-items: center; gap: 10px; margin-top: 4px; color: var(--dsw-alias-label-tertiary); font-size: 11px; }\n.slate-dock-link { border: 0; background: transparent; padding: 0; font: inherit; color: var(--dsw-alias-label-secondary); cursor: pointer; text-decoration: underline; }\n.slate-dock-link:hover { color: var(--dsw-alias-label-primary); }\n\n/* Tab title glyph (18px, monochrome). */\n.slate-tab-glyph { width: 18px; height: 18px; flex: none; display: block; color: currentColor; }\n\n/* ---- Settings page (§4.9.1): same layout as the Strata page, graphite only. ---- */\n.slate-page { display: flex; flex-direction: column; gap: 14px; max-width: 820px; padding: 2px 0 18px; color: var(--dsw-alias-label-primary); font-family: var(--dsw-font-family, inherit); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }\n.slate-title { font-size: 16px; font-weight: 600; margin: 0 0 4px; }\n.slate-sub { color: var(--dsw-alias-label-tertiary); margin: 0; font-size: 12px; }\n.slate-card { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }\n.slate-card-title { font-size: 13px; font-weight: 600; margin: 0; }\n.slate-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }\n.slate-label { font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 500; }\n.slate-segments { display: grid; grid-template-columns: repeat(var(--slate-segments, 3), minmax(0, 1fr)); gap: 8px; }\n.slate-segment { border: 1px solid var(--dsw-alias-border-l2); border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); padding: 7px 8px; font: inherit; font-size: 12px; cursor: pointer; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.slate-segment:hover { background: var(--dsw-alias-bg-layer-2); }\n.slate-segment[data-active=\"true\"] { border-color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-segment:disabled { opacity: .5; cursor: default; }\n.slate-hint { font-size: 11px; color: var(--dsw-alias-label-tertiary); margin: 0; }\n.slate-toggle-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }\n.slate-toggle-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }\n.slate-toggle-label { font-size: 12px; font-weight: 500; }\n.slate-toggle { position: relative; flex: 0 0 auto; width: 34px; height: 20px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-3); padding: 0; cursor: pointer; }\n.slate-toggle span { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-label-tertiary); transition: left .12s; }\n.slate-toggle[data-on=\"true\"] { background: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-primary); }\n.slate-toggle[data-on=\"true\"] span { left: 16px; background: var(--dsw-alias-bg-layer-1); }\n.slate-toggle:disabled { opacity: .5; cursor: default; }\n@media (prefers-reduced-motion: reduce) { .slate-toggle span { transition: none; } }\n.slate-family { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }\n.slate-family-row { display: grid; grid-template-columns: 84px minmax(0, 1fr); column-gap: 12px; align-items: baseline; font-size: 12px; }\n.slate-family-name { font-weight: 500; color: var(--dsw-alias-label-primary); white-space: nowrap; }\n.slate-family-status { color: var(--dsw-alias-label-tertiary); min-width: 0; }\n.slate-family-state { color: var(--dsw-alias-label-secondary); font-weight: 500; }\n.slate-family-state[data-state=\"linked\"] { color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-list-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.slate-list-row > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.slate-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n.slate-primary, .slate-secondary { border-radius: 8px; padding: 7px 14px; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; border: 1px solid transparent; white-space: nowrap; }\n.slate-primary { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-1); }\n.slate-secondary { background: transparent; color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l2); }\n.slate-primary:disabled, .slate-secondary:disabled { opacity: .5; cursor: default; }\n.slate-ok { color: var(--dsw-alias-label-secondary); font-size: 12px; }\n.slate-error { color: var(--dsw-alias-state-error-primary); font-size: 12px; margin: 0; }\n/* Floating save bar: same values as DSH-Mem0's .mem0-savebar / .mem0-sm. The dot colours are in\n   styles.css, because this file may not use the warning token (gate X17). */\n.slate-sm { padding: 4px 10px; font-size: 11px; }\n.slate-savebar { position: sticky; bottom: 12px; z-index: 6; align-self: center; box-sizing: border-box; display: flex; align-items: center; gap: 10px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); box-shadow: 0 8px 30px rgba(0, 0, 0, .16); border-radius: 12px; padding: 8px 10px 8px 14px; font-size: 12px; max-width: 100%; }\n.slate-savebar button { flex: none; }\n.slate-savebar-text { min-width: 0; }\n\n/* ---- M10 settings: remind card, level bar (§4.9.4), custom list, board card. Host tokens only. ---- */\n.slate-card-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; }\n.slate-level-line { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); min-height: 18px; }\n.slate-level-line b { font-weight: 600; color: var(--dsw-alias-label-primary); }\n.slate-level-base { color: var(--dsw-alias-label-tertiary); }\n.slate-text-button { align-self: flex-start; border: 0; background: transparent; padding: 0; font: inherit; font-size: 12px; color: var(--dsw-alias-label-secondary); text-decoration: underline; cursor: pointer; }\n.slate-text-button:hover { color: var(--dsw-alias-label-primary); }\n.slate-text-button:disabled { opacity: .5; cursor: default; }\n.slate-inline { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }\n.slate-custom { display: flex; flex-direction: column; gap: 8px; }\n.slate-disclosure { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; padding: 0; font: inherit; font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-secondary); cursor: pointer; }\n.slate-disclosure:hover { color: var(--dsw-alias-label-primary); }\n.slate-disclosure:focus-visible { outline: 2px solid var(--dsw-alias-border-l3); outline-offset: 2px; border-radius: 4px; }\n.slate-disclosure-mark { width: 0; height: 0; border-style: solid; border-width: 4px 0 4px 5px; border-color: transparent transparent transparent currentColor; transition: transform .15s ease; }\n.slate-disclosure[aria-expanded=\"true\"] .slate-disclosure-mark { transform: rotate(90deg); }\n.slate-custom-body { display: flex; flex-direction: column; gap: 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); padding: 12px 14px; }\n.slate-other-line { margin-top: -2px; }\n\n/* Level bar: four stops on one rail; the walked part is label-primary. */\n.slate-steps { position: relative; padding: 4px 28px 0; user-select: none; }\n.slate-steps[aria-disabled=\"true\"] { opacity: .5; }\n.slate-steps-inner { position: relative; height: 58px; }\n.slate-steps-rail, .slate-steps-fill { position: absolute; left: 0; right: 0; top: 8px; height: 2px; border-radius: 1px; }\n.slate-steps-rail { background: var(--dsw-alias-border-l2); }\n.slate-steps-fill { background: var(--dsw-alias-label-primary); transform-origin: left center; transform: scaleX(0); }\n.slate-steps-grains { position: absolute; inset: 0; pointer-events: none; overflow: visible; }\n.slate-steps-grain { position: absolute; width: 2px; height: 2px; margin-left: -1px; border-radius: .5px; background: var(--dsw-alias-label-primary); will-change: transform, opacity; }\n.slate-step { position: absolute; top: -1px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 7px; border: 0; background: transparent; padding: 0; font: inherit; font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-tertiary); cursor: pointer; white-space: nowrap; outline: none; }\n.slate-step:disabled { cursor: default; }\n.slate-step-dot { position: relative; box-sizing: border-box; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--dsw-alias-bg-layer-1); border: 1.5px solid var(--dsw-alias-border-l2); transition: background .18s, border-color .18s, box-shadow .2s; }\n.slate-step-dot > span { grid-area: 1 / 1; }\n.slate-step-check { width: 3.5px; height: 6.5px; margin-top: -2px; border: solid var(--dsw-alias-bg-layer-1); border-width: 0 1.6px 1.6px 0; transform: rotate(45deg) scale(.6); opacity: 0; transition: opacity .15s, transform .18s; }\n.slate-step-inner { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-bg-layer-1); transform: scale(0); transition: transform .2s; }\n.slate-step:not(:disabled):hover .slate-step-dot { border-color: var(--dsw-alias-border-l3); }\n.slate-step:not(:disabled):hover { color: var(--dsw-alias-label-secondary); }\n.slate-step:focus-visible .slate-step-dot { outline: 2px solid var(--dsw-alias-border-l3); outline-offset: 3px; }\n.slate-step[data-st=\"done\"] { color: var(--dsw-alias-label-secondary); }\n.slate-step[data-st=\"done\"] .slate-step-dot { background: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-primary); }\n.slate-step[data-st=\"done\"] .slate-step-check { opacity: 1; transform: rotate(45deg) scale(1); }\n/* Current stop: solid dot, a small hollow centre and a soft halo; no double ring. */\n.slate-step[data-st=\"current\"] { color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-step[data-st=\"current\"] .slate-step-dot { background: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-primary); box-shadow: 0 0 0 5px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); }\n.slate-step[data-st=\"current\"] .slate-step-inner { transform: scale(1); }\n.slate-step-name { display: flex; flex-direction: column; align-items: center; }\n.slate-step-default { font-weight: 400; font-size: 11px; line-height: 14px; color: var(--dsw-alias-label-tertiary); }\n@media (prefers-reduced-motion: reduce) {\n  .slate-step-dot, .slate-step-check, .slate-step-inner, .slate-disclosure-mark { transition: none; }\n}\n/* Active-level waking (user 2026-12-03): plain text warning, a select and two number fields. Host tokens only. */\n.slate-wake { display: flex; flex-direction: column; gap: 8px; }\n.slate-wake-warn { margin: 0; font-size: 12px; color: var(--dsw-alias-label-primary); }\n.slate-wake-row { display: grid; grid-template-columns: 150px minmax(0, 1fr); column-gap: 12px; align-items: center; }\n.slate-select { font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 5px 8px; min-width: 0; max-width: 100%; }\n.slate-select:disabled { opacity: .5; }\n.slate-number { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }\n.slate-number-input { width: 64px; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 5px 8px; }\n.slate-number-input:disabled { opacity: .5; }\n.slate-wake-sentence { gap: 6px; }\n.slate-wake-lines { display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.slate-wake-sentence .slate-number-input { width: 52px; }\n";
      /**
       * Settings defaults and resolution (SPEC §4.9.2 / §4.9.3, reminders §2.11.3).
       * Zero dependencies so the Host works even when `lib/config.js` (schemastery) fails to load.
       * M4 builds the settings page on top of this.
       */
      const REFRESH_SECONDS_CHOICES = Object.freeze([10, 30, 60, 300, 0]);
      const RECENT_DONE_HOURS_CHOICES = Object.freeze([2, 24, 72]);
      const REMIND_LEVELS = Object.freeze(['off', 'restrained', 'standard', 'active']);
      const AUTONOMY_LEVELS = Object.freeze(['auto', 'default', 'confirm']);
      const OTHER_SESSION_ACTIONS = Object.freeze(['board', 'send', 'spawn']);
      const REMIND_LOOP_THRESHOLD_CHOICES = Object.freeze([2, 3, 4]);
      const REMIND_MAX_REPEATS_CHOICES = Object.freeze([1, 2, 3]);
      /**
       * The eight reminder kinds, in the §2.11.2 rule 9 priority order. `failing` (0.2.2, user
       * 2026-12-05) comes first: a check that ended failed is held at the turn's end before
       * anything else, and only escalates once reminding it is not enough.
       */
      const REMIND_KINDS = Object.freeze(['failing', 'gap', 'stale', 'regress', 'loop', 'conflict', 'relay', 'recon']);
      /**
       * Active level waking (user 2026-12-03, §2.11.4): the first wake is immediate; the k-th
       * gap between two wakes of one session is min(first + (k − 1) × step, cap) minutes, where
       * cap = max(maxHours × 60, first) (a cap shorter than the first gap counts as the first gap;
       * step 0 = a fixed gap). `remindWakeMax` wakes per session; all of it starts over after the
       * user writes to the session.
       */
      const REMIND_WAKE_FIRST_RANGE = Object.freeze([5, 720]);
      const REMIND_WAKE_STEP_RANGE = Object.freeze([0, 720]);
      const REMIND_WAKE_HOURS_RANGE = Object.freeze([1, 24]);
      const REMIND_WAKE_MAX_RANGE = Object.freeze([1, 50]);
      const LEARN_FREQUENCIES = Object.freeze(['daily', '3days', 'weekly', 'manual']);
      const LEARN_MODEL_MODES = Object.freeze(['auto', 'default', 'custom']);
      const LEARN_RUN_INPUT_CAP_RANGE = Object.freeze([1000, 1000000]);
      const LEARN_RUN_OUTPUT_CAP_RANGE = Object.freeze([500, 100000]);
      const LEARN_MONTHLY_CAP_RANGE = Object.freeze([50000, 50000000]);
      /** Minimum gap (ms) after the k-th wake (k ≥ 1). */
      function wakeGapMs(wake, k) {
        const capMin = Math.max(wake.maxHours * 60, wake.first);
        return Math.min(wake.first + (k - 1) * wake.step, capMin) * 60 * 1000;
      }
      /** Whole number inside an inclusive [min, max] range. */
      function inRange(value, [min, max]) {
        return Number.isInteger(value) && value >= min && value <= max;
      }
      /** Environment override of the level (§2.11.3): off | restrained | standard | active. */
      const REMIND_ENV = 'DSH_SLATE_REMINDERS';

      const NONE = Object.freeze({ failing: false, stale: false, gap: false, loop: false, conflict: false, regress: false, relay: false, recon: false });
      /**
       * Level presets (§2.11.3, user 2026-12-03): Light = failing, gap, stale, loop, conflict,
       * regress; Standard (default) adds recon and relay; Active adds waking. `relay` is further
       * gated on Strata `strataBudget` v2. `failing` is on at every level but off: it only ever
       * holds the turn open at its end (user 2026-12-05).
       */
      const REMIND_PRESETS = Object.freeze({
        off: Object.freeze({ types: NONE, loopThreshold: 3, maxRepeats: 2 }),
        restrained: Object.freeze({ types: Object.freeze({ ...NONE, failing: true, stale: true, gap: true, loop: true, conflict: true, regress: true }), loopThreshold: 3, maxRepeats: 2 }),
        standard: Object.freeze({ types: Object.freeze({ ...NONE, failing: true, stale: true, gap: true, loop: true, conflict: true, regress: true, relay: true, recon: true }), loopThreshold: 3, maxRepeats: 2 }),
        active: Object.freeze({ types: Object.freeze({ failing: true, stale: true, gap: true, loop: true, conflict: true, regress: true, relay: true, recon: true }), loopThreshold: 2, maxRepeats: 3 }),
      });

      /** Must stay identical to the `config` block in `cordis.patch.yml`. */
      const DEFAULT_SETTINGS = Object.freeze({
        refreshSeconds: 60,
        recentDoneHours: 24,
        dockEnabled: true,
        dockDetails: false,
        offerSaveToMemory: true,
        autonomyLevel: 'default',
        handoffEnabled: true,
        remindEnabled: false,
        remindLevel: 'standard',
        otherSessionAction: 'send',
        awaySummary: true,
        remindWakeFirstMinutes: 30,
        remindWakeStepMinutes: 30,
        remindWakeMaxHours: 6,
        remindWakeMax: 5,
        learnEnabled: false,
        learnModelMode: 'auto',
        learnFrequency: 'daily',
        learnOnSessionEnd: false,
        learnDisableApplied: false,
        learnRunInputCap: 60000,
        learnRunOutputCap: 16000,
        learnMonthlyCap: 2000000,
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
        const pickRange = (key, range) => (inRange(input[key], range) ? input[key] : DEFAULT_SETTINGS[key]);
        return {
          refreshSeconds: pickChoice('refreshSeconds', REFRESH_SECONDS_CHOICES),
          recentDoneHours: pickChoice('recentDoneHours', RECENT_DONE_HOURS_CHOICES),
          dockEnabled: pickBool('dockEnabled'),
          dockDetails: pickBool('dockDetails'),
          offerSaveToMemory: pickBool('offerSaveToMemory'),
          autonomyLevel: pickChoice('autonomyLevel', AUTONOMY_LEVELS),
          handoffEnabled: pickBool('handoffEnabled'),
          remindEnabled: pickBool('remindEnabled'),
          remindLevel: pickChoice('remindLevel', REMIND_LEVELS),
          otherSessionAction: pickChoice('otherSessionAction', OTHER_SESSION_ACTIONS),
          awaySummary: pickBool('awaySummary'),
          remindWakeFirstMinutes: pickRange('remindWakeFirstMinutes', REMIND_WAKE_FIRST_RANGE),
          remindWakeStepMinutes: pickRange('remindWakeStepMinutes', REMIND_WAKE_STEP_RANGE),
          remindWakeMaxHours: pickRange('remindWakeMaxHours', REMIND_WAKE_HOURS_RANGE),
          remindWakeMax: pickRange('remindWakeMax', REMIND_WAKE_MAX_RANGE),
          learnEnabled: pickBool('learnEnabled'),
          learnModelMode: pickChoice('learnModelMode', LEARN_MODEL_MODES),
          learnFrequency: pickChoice('learnFrequency', LEARN_FREQUENCIES),
          learnOnSessionEnd: pickBool('learnOnSessionEnd'),
          learnDisableApplied: pickBool('learnDisableApplied'),
          learnRunInputCap: pickRange('learnRunInputCap', LEARN_RUN_INPUT_CAP_RANGE),
          learnRunOutputCap: pickRange('learnRunOutputCap', LEARN_RUN_OUTPUT_CAP_RANGE),
          learnMonthlyCap: pickRange('learnMonthlyCap', LEARN_MONTHLY_CAP_RANGE),
          ...pickCustomDecision(input),
          // Custom reminder keys exist only once the user customises (§4.9.3): absent = follow the level.
          ...pickCustomRemind(input),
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

      function pickCustomRemind(input) {
        const out = {};
        const types = input.remindTypes;
        if (types && typeof types === 'object' && !Array.isArray(types)) {
          const picked = {};
          for (const kind of REMIND_KINDS) if (typeof types[kind] === 'boolean') picked[kind] = types[kind];
          if (Object.keys(picked).length > 0) out.remindTypes = picked;
        }
        if (REMIND_LOOP_THRESHOLD_CHOICES.includes(input.remindLoopThreshold)) out.remindLoopThreshold = input.remindLoopThreshold;
        if (REMIND_MAX_REPEATS_CHOICES.includes(input.remindMaxRepeats)) out.remindMaxRepeats = input.remindMaxRepeats;
        return out;
      }

      /** The environment override value, or null (§2.11.3). */
      function remindEnvOverride(env = process.env) {
        const raw = typeof env?.[REMIND_ENV] === 'string' ? env[REMIND_ENV].trim().toLowerCase() : '';
        return REMIND_LEVELS.includes(raw) ? raw : null;
      }

      /**
       * Effective reminder settings (§2.11.3, snapshot `settings.remind`, §5.3): level, master
       * switch, custom toggles and the environment override merged.
       * - The env override replaces the level (and the switch): `off` forces reminders off.
       * - The master switch off reads as `off` but keeps the chosen level.
       * - Custom toggles start from the level preset; equal to the preset means "not custom".
       * - `relay` needs Strata `strataBudget` v2 `lines()` (`strataLines`); without it the kind is off.
       * @param {ReturnType<typeof resolveSettings>} settings
       * @param {{ env?: object, strataLines?: boolean }} [opts]
       */
      function effectiveRemind(settings, opts = {}) {
        const s = settings && typeof settings === 'object' ? settings : DEFAULT_SETTINGS;
        const envOverride = remindEnvOverride(opts.env ?? process.env);
        const chosen = REMIND_LEVELS.includes(s.remindLevel) ? s.remindLevel : DEFAULT_SETTINGS.remindLevel;
        const level = envOverride || chosen;
        const enabled = envOverride ? envOverride !== 'off' : (s.remindEnabled !== false && level !== 'off');
        const preset = REMIND_PRESETS[level];
        const types = { ...preset.types };
        let custom = false;
        if (level !== 'off') {
          for (const [kind, on] of Object.entries(s.remindTypes || {})) {
            if (REMIND_KINDS.includes(kind) && types[kind] !== on) {
              types[kind] = on;
              custom = true;
            }
          }
        }
        const loopThreshold = level !== 'off' && REMIND_LOOP_THRESHOLD_CHOICES.includes(s.remindLoopThreshold) ? s.remindLoopThreshold : preset.loopThreshold;
        const maxRepeats = level !== 'off' && REMIND_MAX_REPEATS_CHOICES.includes(s.remindMaxRepeats) ? s.remindMaxRepeats : preset.maxRepeats;
        if (loopThreshold !== preset.loopThreshold || maxRepeats !== preset.maxRepeats) custom = true;
        if (!opts.strataLines) types.relay = false;
        if (!enabled) for (const kind of REMIND_KINDS) types[kind] = false;
        const wake = {
          first: inRange(s.remindWakeFirstMinutes, REMIND_WAKE_FIRST_RANGE) ? s.remindWakeFirstMinutes : DEFAULT_SETTINGS.remindWakeFirstMinutes,
          step: inRange(s.remindWakeStepMinutes, REMIND_WAKE_STEP_RANGE) ? s.remindWakeStepMinutes : DEFAULT_SETTINGS.remindWakeStepMinutes,
          maxHours: inRange(s.remindWakeMaxHours, REMIND_WAKE_HOURS_RANGE) ? s.remindWakeMaxHours : DEFAULT_SETTINGS.remindWakeMaxHours,
          max: inRange(s.remindWakeMax, REMIND_WAKE_MAX_RANGE) ? s.remindWakeMax : DEFAULT_SETTINGS.remindWakeMax,
        };
        return { enabled, level: enabled ? level : 'off', chosenLevel: chosen, custom: enabled && custom, envOverride, types, loopThreshold, maxRepeats, wake };
      }

      /**
       * The `settings` object of the snapshot (§5.3): display keys, the effective `remind`, the
       * other-session action and the away summary switch. Raw reminder keys stay on the Host.
       * `opts.remind` passes the engine's own effective value (env override, hooks mounted).
       */
      function snapshotSettings(settings, opts = {}) {
        const s = settings && typeof settings === 'object' ? settings : DEFAULT_SETTINGS;
        const { chosenLevel: _chosen, ...remind } = opts.remind && typeof opts.remind === 'object' ? opts.remind : effectiveRemind(s, opts);
        return {
          refreshSeconds: s.refreshSeconds,
          recentDoneHours: s.recentDoneHours,
          dockEnabled: s.dockEnabled,
          dockDetails: s.dockDetails,
          offerSaveToMemory: s.offerSaveToMemory,
          remind,
          otherSessionAction: OTHER_SESSION_ACTIONS.includes(s.otherSessionAction) ? s.otherSessionAction : DEFAULT_SETTINGS.otherSessionAction,
          awaySummary: s.awaySummary !== false,
          learn: {
            enabled: s.learnEnabled === true,
            modelMode: LEARN_MODEL_MODES.includes(s.learnModelMode) ? s.learnModelMode : DEFAULT_SETTINGS.learnModelMode,
            customBaseUrl: sanitizeDecisionBaseUrl(s.learnDecisionBaseUrl),
            customModel: typeof s.learnDecisionModel === 'string' ? s.learnDecisionModel.trim() : '',
            customHasApiKey: typeof s.learnDecisionApiKey === 'string' && s.learnDecisionApiKey.trim().length > 0,
            frequency: LEARN_FREQUENCIES.includes(s.learnFrequency) ? s.learnFrequency : DEFAULT_SETTINGS.learnFrequency,
            onSessionEnd: s.learnOnSessionEnd === true,
            disableApplied: s.learnDisableApplied === true,
            runInputCap: inRange(s.learnRunInputCap, LEARN_RUN_INPUT_CAP_RANGE) ? s.learnRunInputCap : DEFAULT_SETTINGS.learnRunInputCap,
            runOutputCap: inRange(s.learnRunOutputCap, LEARN_RUN_OUTPUT_CAP_RANGE) ? s.learnRunOutputCap : DEFAULT_SETTINGS.learnRunOutputCap,
            monthlyCap: inRange(s.learnMonthlyCap, LEARN_MONTHLY_CAP_RANGE) ? s.learnMonthlyCap : DEFAULT_SETTINGS.learnMonthlyCap,
          },
        };
      }
      const LEARN_SETTINGS_KEYS = Object.freeze([
        'learnEnabled',
        'learnModelMode',
        'learnDecisionBaseUrl',
        'learnDecisionModel',
        'learnDecisionApiKey',
        'learnFrequency',
        'learnOnSessionEnd',
        'learnDisableApplied',
        'learnRunInputCap',
        'learnRunOutputCap',
        'learnMonthlyCap',
      ]);

      /**
       * Keys the current settings page edits, in page order (SPEC §4.9.2). The reminder and
       * board cards (M10) extend the page; their keys are in DEFAULT_SETTINGS already.
       */
      const SETTINGS_KEYS = Object.freeze(['refreshSeconds', 'recentDoneHours', 'dockEnabled', 'dockDetails', 'offerSaveToMemory']);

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

      /** "Restore defaults": every key unset. */
      function settingsResetOps() {
        return SETTINGS_KEYS.map((key) => ({ op: 'unset', path: [key] }));
      }
      /**
       * Settings page, new cards (SPEC §4.9.2 / §4.9.4, M10): the reminder level, the
       * per-kind "custom" overrides, "when another session has a problem" and the
       * board card's switch. Pure functions, no React; shared by the Client bundle
       * (scripts/build.mjs strips the ESM syntax; src/settings.js comes first in the
       * same scope) and `test/settings-remind.test.mjs`.
       *
       * Levels, kinds, presets, choices and defaults are M8's (src/settings.js), the
       * same definitions the Host merges into `settings.remind`; this file only adds
       * the page's display order and the draft / save logic.
       */

      /** The eight kinds in the order the "custom" list shows them (§4.9.4); REMIND_KINDS is the priority order. */
      const REMIND_DISPLAY_KINDS = Object.freeze(['failing', 'stale', 'gap', 'loop', 'conflict', 'regress', 'relay', 'recon']);

      /** Plain keys of the remind and board cards, with M8's defaults (§4.9.3). */
      const REMIND_PLAIN_KEYS = Object.freeze(['remindEnabled', 'remindLevel', 'otherSessionAction', 'awaySummary', 'remindWakeFirstMinutes', 'remindWakeStepMinutes', 'remindWakeMaxHours', 'remindWakeMax']);
      const REMIND_DEFAULTS = Object.freeze(Object.fromEntries(REMIND_PLAIN_KEYS.map((key) => [key, DEFAULT_SETTINGS[key]])));

      function unwrap(raw) {
        let value = raw;
        try {
          value = raw && typeof raw.get === 'function' ? raw.get() : raw;
        } catch {
          value = null;
        }
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      }

      /** The preset of a level as `{ types: {kind: bool}, loopThreshold, maxRepeats }`. */
      function remindPreset(level) {
        const preset = REMIND_PRESETS[level] || REMIND_PRESETS[REMIND_DEFAULTS.remindLevel];
        return {
          types: Object.fromEntries(REMIND_DISPLAY_KINDS.map((kind) => [kind, preset.types[kind] === true])),
          loopThreshold: preset.loopThreshold,
          maxRepeats: preset.maxRepeats,
        };
      }

      /**
       * Read the form row into a draft. Overrides keep only values that differ from
       * the preset of the stored level ("not set = follow the level", §4.9.2).
       * @returns {{ remindEnabled: boolean, remindLevel: string, otherSessionAction: string, awaySummary: boolean,
       *             overrides: { types: Record<string, boolean>, loopThreshold?: number, maxRepeats?: number } }}
       */
      function resolveRemindDraft(raw) {
        const input = unwrap(raw);
        const pick = (key, ok) => (ok(input[key]) ? input[key] : REMIND_DEFAULTS[key]);
        const draft = {
          remindEnabled: pick('remindEnabled', (v) => typeof v === 'boolean'),
          remindLevel: pick('remindLevel', (v) => REMIND_LEVELS.includes(v)),
          otherSessionAction: pick('otherSessionAction', (v) => OTHER_SESSION_ACTIONS.includes(v)),
          awaySummary: pick('awaySummary', (v) => typeof v === 'boolean'),
          remindWakeFirstMinutes: pick('remindWakeFirstMinutes', (v) => inRange(v, REMIND_WAKE_FIRST_RANGE)),
          remindWakeStepMinutes: pick('remindWakeStepMinutes', (v) => inRange(v, REMIND_WAKE_STEP_RANGE)),
          remindWakeMaxHours: pick('remindWakeMaxHours', (v) => inRange(v, REMIND_WAKE_HOURS_RANGE)),
          remindWakeMax: pick('remindWakeMax', (v) => inRange(v, REMIND_WAKE_MAX_RANGE)),
          overrides: { types: {} },
        };
        const types = input.remindTypes && typeof input.remindTypes === 'object' && !Array.isArray(input.remindTypes) ? input.remindTypes : {};
        for (const kind of REMIND_DISPLAY_KINDS) if (typeof types[kind] === 'boolean') draft.overrides.types[kind] = types[kind];
        if (REMIND_LOOP_THRESHOLD_CHOICES.includes(input.remindLoopThreshold)) draft.overrides.loopThreshold = input.remindLoopThreshold;
        if (REMIND_MAX_REPEATS_CHOICES.includes(input.remindMaxRepeats)) draft.overrides.maxRepeats = input.remindMaxRepeats;
        return normalizeRemindDraft(draft);
      }

      /** Drop overrides equal to the preset of the draft's level, so a match goes back to the level. */
      function normalizeRemindDraft(draft) {
        const preset = remindPreset(draft.remindLevel);
        const types = {};
        for (const kind of REMIND_DISPLAY_KINDS) {
          const value = draft.overrides?.types?.[kind];
          if (typeof value === 'boolean' && value !== preset.types[kind]) types[kind] = value;
        }
        const overrides = { types };
        if (draft.overrides?.loopThreshold != null && draft.overrides.loopThreshold !== preset.loopThreshold) overrides.loopThreshold = draft.overrides.loopThreshold;
        if (draft.overrides?.maxRepeats != null && draft.overrides.maxRepeats !== preset.maxRepeats) overrides.maxRepeats = draft.overrides.maxRepeats;
        return { ...draft, overrides };
      }

      /** True when any override is left (the level line says "Custom (from {level})"). */
      function remindIsCustom(draft) {
        const o = draft?.overrides || {};
        return Object.keys(o.types || {}).length > 0 || o.loopThreshold != null || o.maxRepeats != null;
      }

      /** What the page shows: preset merged with overrides. */
      function remindEffective(draft) {
        const preset = remindPreset(draft.remindLevel);
        const o = draft.overrides || {};
        return {
          types: Object.fromEntries(REMIND_DISPLAY_KINDS.map((kind) => [kind, typeof o.types?.[kind] === 'boolean' ? o.types[kind] : preset.types[kind]])),
          loopThreshold: o.loopThreshold ?? preset.loopThreshold,
          maxRepeats: o.maxRepeats ?? preset.maxRepeats,
        };
      }

      /** Flip one kind / pick a threshold; the result is normalised against the level. */
      function remindSetType(draft, kind, on) {
        return normalizeRemindDraft({ ...draft, overrides: { ...draft.overrides, types: { ...draft.overrides.types, [kind]: on } } });
      }
      function remindSetNumber(draft, key, value) {
        return normalizeRemindDraft({ ...draft, overrides: { ...draft.overrides, [key]: value } });
      }
      /**
       * Picking a level starts from that level's preset (overrides cleared), as in the
       * approved board prototype; "Back to the {level} preset" does the same.
       */
      function remindSetLevel(draft, level) {
        return { ...draft, remindLevel: level, overrides: { types: {} } };
      }

      /**
       * The waking settings (warning + spacing + count) show only while Active is the level the
       * page shows (user 2026-12-03); Light and Standard never wake a session.
       */
      function remindShowsWake(draft) {
        return Boolean(draft?.remindEnabled) && draft?.remindLevel === 'active';
      }

      /** A typed number for a wake field: a whole number inside its range, else null (not saved). */
      function remindWakeNumber(key, text) {
        const range = { remindWakeFirstMinutes: REMIND_WAKE_FIRST_RANGE, remindWakeStepMinutes: REMIND_WAKE_STEP_RANGE, remindWakeMaxHours: REMIND_WAKE_HOURS_RANGE }[key] || REMIND_WAKE_MAX_RANGE;
        const n = typeof text === 'number' ? text : (/^\s*\d+\s*$/.test(String(text ?? '')) ? Number(text) : NaN);
        return inRange(n, range) ? n : null;
      }

      /** Kinds to list (relay only with Strata's v2 fold lines, §2.11.3). */
      function remindVisibleKinds(hasRelay) {
        return REMIND_DISPLAY_KINDS.filter((kind) => kind !== 'relay' || hasRelay);
      }

      /**
       * The one-line description under the level bar (§4.9.4).
       * @returns {{ name: string, base: string, body: string }} the name is shown bold
       */
      function remindLevelLine(t, draft, { hasRelay = false } = {}) {
        const levelName = t(`settings.level.${draft.remindLevel}`);
        if (remindIsCustom(draft) && draft.remindLevel !== 'off') {
          const eff = remindEffective(draft);
          const on = remindVisibleKinds(hasRelay).filter((kind) => eff.types[kind]);
          const types = on.length ? on.map((kind) => t(`settings.kindList.${kind}`)).join(t('settings.typesJoin')) : t('settings.levelDesc.customNone');
          return {
            name: t('settings.levelDesc.custom'),
            base: t('settings.levelDesc.customBase', { level: levelName }),
            body: t('settings.levelDesc.customBody', { types, n: eff.loopThreshold, m: eff.maxRepeats }),
          };
        }
        // One description per level (user 2026-12-03); Standard's says Strata is needed for hand-offs.
        const name = draft.remindLevel === REMIND_DEFAULTS.remindLevel ? `${levelName}${t('settings.defaultSuffix')}` : levelName;
        return { name, base: '', body: t(`settings.levelDesc.${draft.remindLevel}`) };
      }

      /**
       * Config-form ops that turn `initial` into `draft` (Strata semantics): plain keys
       * equal to their default are `unset`; overrides equal to the level's preset are
       * `unset` (they are already dropped by normalisation); anything else is `set`.
       * Kinds are written one by one under `remindTypes`.
       */
      function remindSaveOps(draft, initial) {
        const ops = [];
        for (const key of REMIND_PLAIN_KEYS) {
          if (draft[key] === initial[key]) continue;
          ops.push(draft[key] === REMIND_DEFAULTS[key] ? { op: 'unset', path: [key] } : { op: 'set', path: [key], value: draft[key] });
        }
        const a = normalizeRemindDraft(draft).overrides;
        const b = initial.overrides || { types: {} };
        for (const kind of REMIND_DISPLAY_KINDS) {
          const next = a.types[kind];
          const before = b.types?.[kind];
          if (next === before) continue;
          ops.push(next === undefined ? { op: 'unset', path: ['remindTypes', kind] } : { op: 'set', path: ['remindTypes', kind], value: next });
        }
        for (const [field, key] of [['loopThreshold', 'remindLoopThreshold'], ['maxRepeats', 'remindMaxRepeats']]) {
          if (a[field] === b[field]) continue;
          ops.push(a[field] === undefined ? { op: 'unset', path: [key] } : { op: 'set', path: [key], value: a[field] });
        }
        return ops;
      }

      /** "Restore defaults": every key this module owns unset. */
      function remindResetOps() {
        return [...REMIND_PLAIN_KEYS, 'remindTypes', 'remindLoopThreshold', 'remindMaxRepeats'].map((key) => ({ op: 'unset', path: [key] }));
      }
      function remindDefaultDraft() {
        return { ...REMIND_DEFAULTS, overrides: { types: {} } };
      }

      /**
       * The level the Host actually uses when `DSH_SLATE_REMINDERS` overrides it
       * (`settings.remind.envOverride` in the snapshot, §2.11.3), or null. (M8's
       * `remindEnvOverride(env)` in src/settings.js reads the variable on the Host.)
       */
      function remindSnapshotEnvLevel(snapshotSettings) {
        const value = snapshotSettings?.remind?.envOverride;
        return REMIND_LEVELS.includes(value) ? value : null;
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
      /**
       * M10 (§4.8.1): a session with the escalation mark (`escalated: true`, set by the
       * reminder engine) and no attention state of its own counts as "unanswered".
       * A session with both counts by its state only.
       */
      const DOCK_ALERT_KINDS = Object.freeze([...DOCK_ATTENTION_STATES, 'unanswered']);
      /** Red kinds (§4.8.2): the glyph stays red while any of these is present. */
      const DOCK_RED_KINDS = Object.freeze(['error', 'failing']);
      /** "Waiting for you" kinds (§4.8.3): no colour change, a raise and a hollow node. */
      const DOCK_WAITING_KINDS = Object.freeze(['approval', 'question', 'interrupted', 'unanswered']);
      /** Short-line priority (§4.8.1 table): "unanswered" after interrupted, before running. */
      const DOCK_SHORT_ORDER = Object.freeze([...DOCK_ATTENTION_STATES, 'unanswered', 'running']);
      /** State priority (§2.7.1, plus "unanswered" from §4.8.1); lower is more important. */
      const DOCK_RANK = Object.freeze({ error: 1, approval: 2, question: 3, failing: 4, interrupted: 5, unanswered: 6, running: 7, done: 8, idle: 9 });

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

      /**
       * What the dock calls a session: its state when that needs you, `unanswered` when
       * only the escalation mark does (§4.8.1), otherwise its state.
       */
      function dockKind(session) {
        const state = session?.state;
        if (dockOwnedFailing(session)) return DOCK_OWNED_FAILING;
        if (DOCK_ATTENTION_STATES.includes(state)) return state;
        if (session?.escalated === true) return 'unanswered';
        return state;
      }

      /**
       * 0.2.2 (user 2026-12-05): a `failing` the reminder engine still handles (`failingOwned`,
       * not escalated) does not need you yet: no red, no count, no dwell. Once it escalates it is
       * a red `failing` again.
       */
      const DOCK_OWNED_FAILING = 'owned-failing';
      function dockOwnedFailing(session) {
        return session?.state === 'failing' && session.failingOwned === true && session.escalated !== true;
      }
      function dockCounts(sessions) {
        const counts = { error: 0, approval: 0, question: 0, failing: 0, interrupted: 0, unanswered: 0, running: 0, done: 0, idle: 0 };
        for (const session of sessions || []) {
          if (dockOwnedFailing(session)) continue;
          if (Object.prototype.hasOwnProperty.call(counts, session?.state)) counts[session.state] += 1;
          // The mark adds a count only where the state does not already need you (no double count).
          if (dockKind(session) === 'unanswered') counts.unanswered += 1;
        }
        return counts;
      }

      /** Sessions that need you: attention states plus "unanswered". */
      function dockAttentionTotal(counts) {
        return DOCK_ALERT_KINDS.reduce((sum, kind) => sum + (counts?.[kind] || 0), 0);
      }

      /**
       * The short line: the highest-priority category only, number first (§4.8, §4.11).
       * @returns {{ kind: string, text: string }}
       */
      function dockShort(t, { counts, unavailable = false } = {}) {
        if (unavailable) return { kind: 'unavailable', text: t('dock.short.unavailable') };
        for (const state of DOCK_SHORT_ORDER) {
          const n = counts?.[state] || 0;
          if (n > 0) {
            const key = state === 'error' ? (n === 1 ? 'dock.short.error.one' : 'dock.short.error.other') : `dock.short.${state}`;
            return { kind: state, text: t(key, { n }) };
          }
        }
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
      function dockSummaryFull(t, { others, counts, unavailable = false }) {
        if (unavailable) return t('dock.full.unavailable');
        const attention = dockAttentionTotal(counts);
        if (attention >= 2) return t('dock.full.multi', { n: attention });
        if (attention === 1) {
          const session = others.find((item) => DOCK_ALERT_KINDS.includes(dockKind(item)));
          if (session) return dockSessionSentence(t, session);
        }
        const running = counts?.running || 0;
        if (running > 0) return t(running === 1 ? 'dock.full.running.one' : 'dock.full.running.other', { n: running });
        return t('dock.full.ready');
      }

      /**
       * Compare a snapshot with what the dock saw before (§4.8 triggers).
       *
       * - A dwell fires when an attention category's count goes up (which covers a
       *   higher-priority category appearing) or a non-current session goes
       *   `running → done`. M10: "unanswered" (the escalation mark) is a category too.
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

      /**
       * When the change behind `kind` happened. The escalation mark carries no time of
       * its own in the snapshot (§5.3); `escalatedAt` is used when the Host sends one,
       * otherwise a live change of the mark counts as fresh.
       */
      function dockEventTime(session, kind, now) {
        if (kind === 'unanswered') return session.escalatedAt ? toTime(session.escalatedAt) || now : now;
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
            // The mark was lifted while the state stayed put: a live change (no time on the mark).
            if (kind === 'unanswered' && session.state === memo.states.get(id)) return true;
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
          if (!session || dockOwnedFailing(session)) return false;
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
        const short = dockShort(t, { counts, unavailable });
        const summary = dockSummaryFull(t, { others, counts, unavailable });
        const liveDwell = !unavailable && dockDwellActive(dwell, now) && dockTriggerValid(dwell.notice, others) ? dwell : null;
        const liveTrigger = !unavailable && dockTriggerValid(lastTrigger, others) ? lastTrigger : null;
        const full = details ? liveTrigger?.text || summary : liveDwell?.notice.text || summary;
        const label = details ? full : liveDwell ? liveDwell.notice.text : short.text;
        const attention = others
          .filter((session) => DOCK_ALERT_KINDS.includes(dockKind(session)))
          .sort((a, b) => DOCK_RANK[dockKind(a)] - DOCK_RANK[dockKind(b)] || dockStateTime(b) - dockStateTime(a));
        const look = dockAppearance({ counts, unavailable, success: !unavailable && now < flashUntil });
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
      function dockAppearance({ counts, unavailable = false, success = false } = {}) {
        if (unavailable) return { tone: 'unavailable', hollow: false, sweep: false };
        const red = DOCK_RED_KINDS.some((kind) => (counts?.[kind] || 0) > 0);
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

      function SlateDock({ ctx, feed, openSession, getLocale, subscribeLocale, sessionId }) {
        const locale = useDockLocale(getLocale, subscribeLocale);
        const t = React.useMemo(() => SLATE_I18N.createTranslator(locale), [locale]);
        const tRef = React.useRef(t);
        tRef.current = t;
        const [feedState, setFeedState] = React.useState(() => feed.getState());
        const [dwell, setDwell] = React.useState(null);
        const [lastTrigger, setLastTrigger] = React.useState(null);
        const [flashUntil, setFlashUntil] = React.useState(0);
        const [announce, setAnnounce] = React.useState('');
        const [recent, setRecent] = React.useState(() => dockRecentMemory.list);
        const [motion, setMotion] = React.useState(null);
        const reduced = useDockReducedMotion();
        const [frozen, setFrozen] = React.useState(null);
        const [, setTick] = React.useState(0);
        const hovered = React.useRef(false);
        const memo = React.useRef(null);
        const seenSnapshot = React.useRef(null);

        React.useEffect(() => {
          const sync = () => setFeedState(feed.getState());
          const unsubscribe = feed.subscribe(sync);
          sync();
          return unsubscribe;
        }, [feed]);

        React.useEffect(() => {
          const sync = () => setRecent(dockRecentMemory.list);
          dockRecentMemory.listeners.add(sync);
          return () => {
            dockRecentMemory.listeners.delete(sync);
          };
        }, []);

        // Another session in this composer: start over silently.
        React.useEffect(() => {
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
          dockRememberTrigger(trigger);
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
        // The card holds still while it is open; it takes the latest data once the pointer leaves.
        const card = frozen || { view, recent };

        const openPanel = () => {
          try {
            if (sessionId) ctx.sidebarRight?.openTabIn?.(sessionId, DOCK_TYPE_ID);
          } catch {
            // Navigation is optional.
          }
        };
        const openSettings = () => {
          try {
            ctx.get?.('pluginNavigation')?.openBundle?.(DOCK_PKG);
          } catch {
            // Navigation is optional.
          }
        };
        const goTo = (targetId) => {
          if (targetId) openSession(targetId);
          else openPanel();
        };
        const pause = () => {
          if (hovered.current) return;
          hovered.current = true;
          setDwell((current) => dockPauseDwell(current, Date.now()));
          setFrozen({ view, recent });
        };
        const resume = () => {
          if (!hovered.current) return;
          hovered.current = false;
          setDwell((current) => dockResumeDwell(current, Date.now()));
          setFrozen(null);
        };
        const onBlur = (event) => {
          if (event.currentTarget.contains?.(event.relatedTarget)) return;
          resume();
        };

        const cardId = `slate-dock-card-${sessionId || 'none'}`;
        const cardView = card.view;
        return h(
          'span',
          { className: 'slate-dock-wrap', 'data-state': view.state, onMouseEnter: pause, onMouseLeave: resume, onFocus: pause, onBlur, lang: locale },
          h(
            'button',
            {
              type: 'button',
              className: 'slate-dock',
              'aria-label': view.full,
              'aria-describedby': cardId,
              onClick: openPanel,
              'data-state': view.state,
              'data-dwell': view.dwelling ? 'true' : undefined,
              'data-details': view.details ? 'true' : undefined,
            },
            h(SlateDockGlyph, { tone: view.tone, hollow: view.hollow, sweep: view.sweep, motion, reduced }),
            // Keyed by the text so the swap back to the short line fades in (not under reduce-motion).
            h('span', { key: view.label, className: 'slate-dock-text', 'aria-hidden': 'true' }, view.label)
          ),
          h('span', { className: 'slate-sr', role: 'status', 'aria-live': 'polite' }, announce),
          h(
            'span',
            { id: cardId, className: 'slate-dock-card', 'data-frozen': frozen ? 'true' : undefined },
            h('span', { className: 'slate-dock-card-title' }, t('dock.card.title')),
            h('span', { className: 'slate-dock-card-lead' }, cardView.full),
            cardView.state === 'unavailable' ? h('span', { className: 'slate-dock-card-line' }, t('dock.unavailableHint')) : null,
            card.recent.length
              ? h(
                  'span',
                  { className: 'slate-dock-card-recent', 'data-slate-recent': 'true' },
                  card.recent.map((entry, index) =>
                    h('button', { key: `${entry.at}-${index}`, type: 'button', className: 'slate-dock-card-item', onClick: () => goTo(entry.sessionId) }, entry.text)
                  )
                )
              : null,
            cardView.attentionRows.length
              ? h(
                  'span',
                  { className: 'slate-dock-card-attention' },
                  cardView.attentionRows.map((row) =>
                    h('button', { key: row.sessionId, type: 'button', className: 'slate-dock-card-item', 'data-state': row.state, onClick: () => goTo(row.sessionId) }, row.text)
                  )
                )
              : null,
            cardView.state === 'unavailable' ? null : h('span', { className: 'slate-dock-card-line' }, cardView.summaryLine),
            h(
              'span',
              { className: 'slate-dock-card-foot' },
              h('button', { type: 'button', className: 'slate-dock-link', onClick: openPanel }, t('dock.card.openPanel')),
              h('button', { type: 'button', className: 'slate-dock-link', onClick: openSettings }, t('dock.card.settings'))
            )
          )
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
      function mountSlateDock(ctx, { feed, openSession, getLocale, subscribeLocale }) {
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
                (props) => h(SlateDock, { ctx, feed, openSession, getLocale, subscribeLocale, sessionId: props?.sessionId })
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

      const SETTINGS_REFRESH_CHOICES = REFRESH_SECONDS_CHOICES;
      const SETTINGS_RECENT_CHOICES = RECENT_DONE_HOURS_CHOICES;
      const SETTINGS_LEARN_FREQUENCIES = typeof LEARN_FREQUENCIES !== 'undefined' ? LEARN_FREQUENCIES : Object.freeze(['daily', '3days', 'weekly', 'manual']);
      const SETTINGS_LEARN_MODEL_MODES = typeof LEARN_MODEL_MODES !== 'undefined' ? LEARN_MODEL_MODES : Object.freeze(['auto', 'default', 'custom']);
      const SETTINGS_LEARN_DEFAULTS = Object.freeze({
        learnEnabled: false,
        learnModelMode: 'auto',
        learnDecisionBaseUrl: '',
        learnDecisionModel: '',
        learnDecisionApiKey: '',
        learnFrequency: 'daily',
        learnDisableApplied: false,
      });
      const SETTINGS_LEARN_KEYS = Object.freeze([
        'learnEnabled',
        'learnModelMode',
        'learnDecisionBaseUrl',
        'learnDecisionModel',
        'learnDecisionApiKey',
        'learnFrequency',
        'learnDisableApplied',
      ]);

      function settingsResolveLearnDraft(raw) {
        const input = unwrapConfig(raw);
        return {
          learnEnabled: typeof input.learnEnabled === 'boolean' ? input.learnEnabled : SETTINGS_LEARN_DEFAULTS.learnEnabled,
          learnModelMode: SETTINGS_LEARN_MODEL_MODES.includes(input.learnModelMode) ? input.learnModelMode : SETTINGS_LEARN_DEFAULTS.learnModelMode,
          learnDecisionBaseUrl: typeof input.learnDecisionBaseUrl === 'string' ? input.learnDecisionBaseUrl.trim() : '',
          learnDecisionModel: typeof input.learnDecisionModel === 'string' ? input.learnDecisionModel.trim() : '',
          learnDecisionApiKey: typeof input.learnDecisionApiKey === 'string' ? input.learnDecisionApiKey.trim() : '',
          learnFrequency: SETTINGS_LEARN_FREQUENCIES.includes(input.learnFrequency) ? input.learnFrequency : SETTINGS_LEARN_DEFAULTS.learnFrequency,
          learnDisableApplied: typeof input.learnDisableApplied === 'boolean' ? input.learnDisableApplied : SETTINGS_LEARN_DEFAULTS.learnDisableApplied,
        };
      }

      function settingsLearnSaveOps(draft, initial) {
        const ops = [];
        for (const key of SETTINGS_LEARN_KEYS) {
          if (draft[key] === initial[key]) continue;
          ops.push(draft[key] === SETTINGS_LEARN_DEFAULTS[key] ? { op: 'unset', path: [key] } : { op: 'set', path: [key], value: draft[key] });
        }
        return ops;
      }

      function settingsLearnResetOps() {
        return SETTINGS_LEARN_KEYS.map((key) => ({ op: 'unset', path: [key] }));
      }

      function settingsDedupeOps(ops) {
        const map = new Map();
        for (const op of ops) {
          if (!op || !Array.isArray(op.path)) continue;
          map.set(op.path.join('.'), op);
        }
        return [...map.values()];
      }

      function settingsFormatTokens(n) {
        if (typeof sbFormatTokenCount === 'function') return sbFormatTokenCount(n);
        const num = Number(n);
        if (!Number.isFinite(num) || num <= 0) return '0';
        if (num < 1000) return String(Math.round(num));
        if (num < 1_000_000) {
          if (num >= 999_500) return '1M';
          if (num >= 10_000 || num % 1000 === 0) return `${Math.round(num / 1000)}k`;
          return `${Number((num / 1000).toFixed(1))}k`;
        }
        return `${Number((num / 1_000_000).toFixed(1))}M`;
      }

      function settingsFormatRunTime(t, at) {
        if (!at) return '';
        if (typeof sbFormatClock === 'function') return sbFormatClock(at);
        const ms = typeof at === 'number' ? at : Date.parse(at);
        if (!Number.isFinite(ms)) return '';
        const d = new Date(ms);
        const pad = (x) => String(x).padStart(2, '0');
        return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }

      function settingsRuleSummary(rule, t) {
        if (typeof sbRuleSummaryText === 'function') return sbRuleSummaryText(rule, t);
        return String(rule?.label || rule?.id || '');
      }

      function settingsLearnPlainText(item, t) {
        if (typeof sbLearnPlainText === 'function') return sbLearnPlainText(item, t);
        return settingsRuleSummary(item?.rule || item, t);
      }

      function settingsLearnTechExpr(item) {
        const rule = item?.rule && typeof item.rule === 'object' ? item.rule : item;
        if (typeof sbRuleTechDetail === 'function') return sbRuleTechDetail(rule);
        return String(rule?.id || '');
      }

      function settingsLearnScopeLabel(item, t) {
        if (item?.scope === 'global') return t('settings.learn.scopeGlobal');
        const name = typeof item?.projectName === 'string' ? item.projectName.trim() : '';
        if (name) return name;
        const pid = typeof item?.projectId === 'string' ? item.projectId.trim() : '';
        return pid || t('sidebar.project.unassigned');
      }

      function settingsLearnReasonText(item) {
        const raw = item?.reason || item?.note || item?.rule?.note || item?.rule?.source?.reason || item?.source?.reason || '';
        return typeof raw === 'string' ? raw.trim() : '';
      }

      const SETTINGS_LEARN_ERROR_CODES = new Set([
        'MAX_TOKENS',
        'TIMEOUT',
        'BAD_JSON',
        'ABORTED',
        'NO_MODEL',
        'NO_SERVICE',
        'MONTHLY_CAP',
        'TOKEN_CAP',
        'LLM_FAILED',
        'INSECURE_URL',
      ]);

      function settingsFormatLearnError(t, errorCode, fallbackMessage) {
        let code = typeof errorCode === 'string' ? errorCode.trim() : '';
        const raw = typeof fallbackMessage === 'string' ? fallbackMessage.trim() : '';
        if (!code && raw) {
          if (raw === 'monthly-cap-reached') code = 'MONTHLY_CAP';
          else if (raw === 'token-cap-reached') code = 'TOKEN_CAP';
          else if (/max tokens/i.test(raw)) code = 'MAX_TOKENS';
        }
        if (code && SETTINGS_LEARN_ERROR_CODES.has(code)) {
          return t(`settings.learn.err.${code}`);
        }
        return raw || t('settings.learn.err.LLM_FAILED');
      }
      /**
       * Hot reload (§4.9.3) was verified on a real Host in M4 (scripts/dock-ui-test.mjs):
       * a saved value reaches the next snapshot without a restart. Flip to true only
       * if that check fails, so the page says "takes effect after restarting DSH".
       */
      const SETTINGS_NEEDS_RESTART = false;

      function SlateSegments({ label, value, choices, labelOf, onChange, disabled }) {
        return h(
          'div',
          { className: 'slate-field' },
          h('span', { className: 'slate-label' }, label),
          h(
            'div',
            { className: 'slate-segments', role: 'radiogroup', 'aria-label': label, style: { '--slate-segments': choices.length } },
            choices.map((choice) =>
              h(
                'button',
                {
                  key: String(choice),
                  type: 'button',
                  role: 'radio',
                  'aria-checked': value === choice,
                  className: 'slate-segment',
                  'data-active': value === choice ? 'true' : 'false',
                  disabled,
                  onClick: () => onChange(choice),
                },
                labelOf(choice)
              )
            )
          )
        );
      }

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
       * A whole-number field (active-level waking, user 2026-12-03). The typed text stays local
       * until it is a whole number inside the range; leaving the field puts back the saved value.
       */
      function SlateNumber({ label, value, unit, parse, onChange, disabled, testid }) {
        const [text, setText] = React.useState(String(value));
        React.useEffect(() => setText(String(value)), [value]);
        return h(
          'label',
          { className: 'slate-number' },
          label ? h('span', { className: 'slate-number-label' }, label) : null,
          h('input', {
            type: 'number',
            inputMode: 'numeric',
            className: 'slate-number-input',
            'data-slate-number': testid,
            value: text,
            disabled,
            onChange: (e) => {
              const next = e.target.value;
              setText(next);
              const n = parse(next);
              if (n !== null) onChange(n);
            },
            onBlur: () => setText(String(value)),
          }),
          unit ? h('span', { className: 'slate-number-unit' }, unit) : null
        );
      }

      /**
       * Active level only (user 2026-12-03): the token warning, the spacing between two wakes and
       * the wakes per session. Not drawn for Light / Standard.
       */
      function SlateWakeFields({ t, rdraft, setR, disabled }) {
        const num = (key, testid) =>
          h(SlateNumber, {
            testid,
            value: rdraft[key],
            parse: (text) => remindWakeNumber(key, text),
            onChange: (n) => setR({ ...rdraft, [key]: n }),
            disabled,
          });
        return h(
          'div',
          { className: 'slate-wake', 'data-slate-wake': 'true' },
          h('p', { className: 'slate-wake-warn', 'data-slate-wake-warn': 'true' }, t('settings.wake.warn')),
          h(
            'div',
            { className: 'slate-wake-row' },
            h('span', { className: 'slate-label' }, t('settings.wake.spacing')),
            h(
              'div',
              { className: 'slate-wake-lines' },
              // One sentence with three numbers (user 2026-12-03): step 0 keeps the gap fixed.
              h(
                'div',
                { className: 'slate-inline slate-wake-sentence', 'data-slate-wake-spacing': 'true' },
                h('span', null, t('settings.wake.first')),
                num('remindWakeFirstMinutes', 'first'),
                h('span', null, t('settings.wake.then')),
                num('remindWakeStepMinutes', 'step'),
                h('span', null, t('settings.wake.upTo')),
                num('remindWakeMaxHours', 'hours'),
                h('span', null, t('settings.wake.hours'))
              ),
              // Right under the spacing, in the same group (user 2026-12-03): one sentence, so it
              // does not read as a second "at most" beside the per-problem limit.
              h(
                'div',
                { className: 'slate-inline slate-wake-sentence', 'data-slate-wake-max': 'true' },
                h('span', null, t('settings.wake.max')),
                h(SlateNumber, {
                  testid: 'max',
                  value: rdraft.remindWakeMax,
                  unit: t('settings.wake.maxUnit'),
                  parse: (text) => remindWakeNumber('remindWakeMax', text),
                  onChange: (n) => setR({ ...rdraft, remindWakeMax: n }),
                  disabled,
                })
              )
            )
          )
        );
      }

      const SETTINGS_STEP_EASE = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

      /**
       * Reminder level bar (§4.9.4): a radiogroup of four stops on one rail. The fill
       * walks from the old stop to the new one in 340 + 180 × stops crossed ms (cubic
       * ease-in-out) trailing a few 2px grains; on arrival the current stop shows its
       * small hollow centre and halo. Reduced motion jumps straight there, no grains.
       */
      function SlateLevelBar({ t, value, onChange, disabled, reduced, label }) {
        const index = Math.max(0, REMIND_LEVELS.indexOf(value));
        const last = REMIND_LEVELS.length - 1;
        const [frac, setFrac] = React.useState(index / last);
        // The stop the fill last reached; only that stop is drawn as current (no flash before the walk).
        const [arrivedAt, setArrivedAt] = React.useState(index);
        const fracRef = React.useRef(index / last);
        const anim = React.useRef(0);
        const grains = React.useRef(null);
        const buttons = React.useRef([]);
        const focusAfter = React.useRef(false);

        React.useEffect(() => {
          const from = fracRef.current;
          const to = index / last;
          if (anim.current) cancelAnimationFrame(anim.current);
          anim.current = 0;
          if (reduced || from === to || typeof requestAnimationFrame !== 'function') {
            fracRef.current = to;
            setFrac(to);
            setArrivedAt(index);
          } else {
            const duration = 340 + 180 * Math.round(Math.abs(to - from) * last);
            const dir = to > from ? 1 : -1;
            let start = 0;
            let lastGrain = 0;
            setArrivedAt(-1);
            const frame = (now) => {
              if (!start) start = now;
              const k = Math.min(1, (now - start) / duration);
              const f = from + (to - from) * SETTINGS_STEP_EASE(k);
              fracRef.current = f;
              setFrac(f);
              if (k < 1) {
                if (now - lastGrain > 150) {
                  lastGrain = now;
                  settingsSpawnGrain(grains.current, f, dir);
                }
                anim.current = requestAnimationFrame(frame);
              } else {
                anim.current = 0;
                setArrivedAt(index);
              }
            };
            anim.current = requestAnimationFrame(frame);
          }
          if (focusAfter.current) {
            focusAfter.current = false;
            buttons.current[index]?.focus?.();
          }
          return undefined;
        }, [index, reduced]);
        React.useEffect(() => () => {
          if (anim.current) cancelAnimationFrame(anim.current);
        }, []);

        const pick = (i, focus = false) => {
          if (disabled) return;
          const next = Math.max(0, Math.min(last, i));
          focusAfter.current = focus;
          onChange(REMIND_LEVELS[next]);
        };
        const onKeyDown = (event) => {
          const keys = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: last };
          if (!(event.key in keys)) return;
          event.preventDefault();
          pick(keys[event.key], true);
        };

        return h(
          'div',
          { className: 'slate-steps', role: 'radiogroup', 'aria-label': label, 'aria-disabled': disabled ? 'true' : undefined, 'data-slate-level': value, onKeyDown },
          h(
            'div',
            { className: 'slate-steps-inner' },
            h('span', { className: 'slate-steps-rail', 'aria-hidden': 'true' }),
            h('span', { className: 'slate-steps-fill', 'aria-hidden': 'true', style: { transform: `scaleX(${frac.toFixed(4)})` } }),
            h('span', { className: 'slate-steps-grains', 'aria-hidden': 'true', ref: grains }),
            REMIND_LEVELS.map((level, i) => {
              const pos = i / last;
              const st = i === index && arrivedAt === index ? 'current' : i !== index && pos <= frac + 1e-4 ? 'done' : 'todo';
              return h(
                'button',
                {
                  key: level,
                  ref: (el) => {
                    buttons.current[i] = el;
                  },
                  type: 'button',
                  role: 'radio',
                  className: 'slate-step',
                  'aria-checked': i === index,
                  tabIndex: i === index ? 0 : -1,
                  'data-st': st,
                  'data-level': level,
                  disabled,
                  style: { left: `${pos * 100}%` },
                  onClick: () => pick(i),
                },
                h('span', { className: 'slate-step-dot', 'aria-hidden': 'true' }, h('span', { className: 'slate-step-check' }), h('span', { className: 'slate-step-inner' })),
                h(
                  'span',
                  { className: 'slate-step-name' },
                  h('span', null, t(`settings.level.${level}`)),
                  level === REMIND_DEFAULTS.remindLevel ? h('span', { className: 'slate-step-default' }, t('settings.level.default')) : null
                )
              );
            })
          )
        );
      }

      /** One 2px grain at the end of the moving fill, fading out in 380–640 ms (Web Animations, no React). */
      function settingsSpawnGrain(container, frac, dir) {
        if (!container || typeof container.animate !== 'function' || typeof document === 'undefined') return;
        const grain = document.createElement('span');
        grain.className = 'slate-steps-grain';
        grain.style.left = `${(frac * 100).toFixed(3)}%`;
        grain.style.top = `${(8 + (Math.random() - 0.5) * 8).toFixed(1)}px`;
        container.appendChild(grain);
        const dx = -dir * (6 + Math.random() * 14);
        const dy = (Math.random() - 0.5) * 8;
        const run = grain.animate(
          [
            { transform: 'translate(0, 0) scale(1)', opacity: 0.9 },
            { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(.4)`, opacity: 0 },
          ],
          { duration: 380 + Math.random() * 260, easing: 'ease-out' }
        );
        run.onfinish = () => grain.remove();
      }

      /** "Remind the model" card (§4.9.2, first card). */
      function SlateRemindCard({ t, rdraft, setR, writable, reduced, hasRelay, envLevel, notLoaded }) {
        const [open, setOpen] = React.useState(false);
        const locked = !writable || Boolean(envLevel);
        const off = !rdraft.remindEnabled;
        const shown = envLevel ? { ...rdraft, remindLevel: envLevel, overrides: { types: {} } } : rdraft;
        const line = remindLevelLine(t, shown, { hasRelay });
        const eff = remindEffective(rdraft);
        const custom = remindIsCustom(rdraft);
        const kinds = remindVisibleKinds(hasRelay);
        const bodyDisabled = locked || off;
        return h(
          'section',
          { className: 'slate-card', 'data-slate-remind': 'true', 'data-off': off ? 'true' : undefined },
          h(
            'div',
            { className: 'slate-card-head' },
            h('h4', { className: 'slate-card-title' }, t('settings.card.remind')),
            h(SlateSwitch, { label: t('settings.card.remind'), checked: rdraft.remindEnabled, disabled: !writable, onChange: (on) => setR({ ...rdraft, remindEnabled: on }) })
          ),
          h(
            'div',
            { className: 'slate-field' },
            h('span', { className: 'slate-label' }, t('settings.remindLevel')),
            h(SlateLevelBar, { t, label: t('settings.remindLevel'), value: shown.remindLevel, disabled: bodyDisabled, reduced, onChange: (level) => setR(remindSetLevel(rdraft, level)) }),
            h(
              'p',
              { className: 'slate-level-line', 'data-slate-level-line': 'true' },
              h('b', null, line.name),
              line.base ? h('span', { className: 'slate-level-base' }, line.base) : null,
              t('settings.levelDesc.sep'),
              line.body
            ),
            envLevel ? h('p', { className: 'slate-hint', 'data-slate-env': 'true' }, t('remind.envOverride')) : null,
            // The Host did not mount the reminder hooks (`capabilities.remind === false`): the card stays
            // editable; the change applies after DSH restarts.
            notLoaded ? h('p', { className: 'slate-hint', 'data-slate-remind-unloaded': 'true' }, t('settings.remindNotLoaded')) : null
          ),
          remindShowsWake(shown) ? h(SlateWakeFields, { t, rdraft, setR, disabled: bodyDisabled }) : null,
          h('p', { className: 'slate-hint' }, t('settings.remindHint')),
          h(
            'div',
            { className: 'slate-custom' },
            h(
              'button',
              { type: 'button', className: 'slate-disclosure', 'aria-expanded': open, 'data-slate-custom-toggle': 'true', onClick: () => setOpen(!open) },
              h('span', { className: 'slate-disclosure-mark', 'aria-hidden': 'true' }),
              t('settings.custom')
            ),
            open
              ? h(
                  'div',
                  { className: 'slate-custom-body', 'data-slate-custom': 'true' },
                  rdraft.remindLevel === 'off'
                    ? h('p', { className: 'slate-hint' }, t('settings.customOffHint'))
                    : [
                        ...kinds.map((kind) =>
                          h(SlateToggle, {
                            key: kind,
                            label: t(`settings.kind.${kind}`),
                            hint: t(`settings.kindHint.${kind}`),
                            checked: eff.types[kind],
                            disabled: bodyDisabled,
                            onChange: (on) => setR(remindSetType(rdraft, kind, on)),
                          })
                        ),
                        h(SlateSegments, {
                          key: 'loop',
                          label: t('settings.loopThreshold'),
                          value: eff.loopThreshold,
                          choices: REMIND_LOOP_THRESHOLD_CHOICES,
                          labelOf: (n) => t(n === 1 ? 'settings.timesOne' : 'settings.times', { n }),
                          onChange: (n) => setR(remindSetNumber(rdraft, 'loopThreshold', n)),
                          disabled: bodyDisabled,
                        }),
                        h(SlateSegments, {
                          key: 'max',
                          label: t('settings.maxRepeats'),
                          value: eff.maxRepeats,
                          choices: REMIND_MAX_REPEATS_CHOICES,
                          labelOf: (n) => t(n === 1 ? 'settings.timesOne' : 'settings.times', { n }),
                          onChange: (n) => setR(remindSetNumber(rdraft, 'maxRepeats', n)),
                          disabled: bodyDisabled,
                        }),
                        custom
                          ? h(
                              'button',
                              { key: 'back', type: 'button', className: 'slate-text-button', 'data-slate-back-to-preset': 'true', disabled: bodyDisabled, onClick: () => setR(remindSetLevel(rdraft, rdraft.remindLevel)) },
                              t('settings.backToPreset', { level: t(`settings.level.${rdraft.remindLevel}`) })
                            )
                          : null,
                      ]
                )
              : null
          ),
          h(SlateSegments, {
            label: t('settings.otherSessionAction'),
            value: rdraft.otherSessionAction,
            choices: OTHER_SESSION_ACTIONS,
            labelOf: (choice) => `${t(`settings.other.${choice}`)}${choice === REMIND_DEFAULTS.otherSessionAction ? t('settings.defaultSuffix') : ''}`,
            onChange: (choice) => setR({ ...rdraft, otherSessionAction: choice }),
            disabled: bodyDisabled,
          }),
          h('p', { className: 'slate-level-line slate-other-line' }, t(`settings.otherDesc.${rdraft.otherSessionAction}`)),
          h('p', { className: 'slate-hint' }, t('settings.otherScope'))
        );
      }

      /** "Rule learning" card (0.2.x, FR-38): opt-in, default off, 3-state decision model selector. */
      const SETTINGS_ASSIST_RECHECK_COOLDOWN_MS = 2500;
      const SETTINGS_ASSIST_RECHECK_TTL_MS = 30 * 60 * 1000;

      function settingsAssistModelKey(selection) {
        const provider = typeof selection?.provider === 'string' ? selection.provider.trim() : '';
        const model = typeof selection?.model === 'string' ? selection.model.trim() : '';
        return provider && model ? `${provider}/${model}` : '';
      }

      function settingsAssistFallbackPrompt(locale) {
        if (locale === 'en') {
          return [
            'Please help me configure a dedicated decision model (for fast closed-set classification) in DSH so DSH-Slate rule learning can auto-detect and use it.',
            '',
            'Guidelines:',
            '1. Check what OpenAI-compatible decision model providers or model entries are currently registered in DSH (read-only check; NEVER read, print, or echo any raw API key or secret value).',
            '2. Guide me step-by-step to add a decision model entry (for example with a model ID containing `decision` or `jev`, or declared decision capability) and reference my API key via a DSH credential or environment variable name rather than pasting secrets into chat.',
            '3. Once configured, let me know so I can return to DSH-Slate settings and click "Re-detect".',
          ].join('\n');
        }
        return [
          '请帮我在 DSH 中接入一个决策模型（用于毫秒级闭合分类），让 DSH-Slate 的「规则学习」能够自动感知并启用它。',
          '',
          '要求：',
          '1. 先帮我检查当前 DSH 里已有哪些模型配置方向（严格遵守安全边界：绝不读取、打印或要求我发送任何 API Key / 密钥原文）。',
          '2. 一步步引导我添加一个 OpenAI 兼容的决策模型配置（例如模型 ID 包含 `decision` 或 `jev`，或声明决策能力），并通过环境变量名 / DSH 本地凭证库引用密钥。',
          '3. 配好后告诉我，我回到 DSH-Slate 设置页点「重新检测」即可自动识别并切换。',
        ].join('\n');
      }

      function settingsAssistWorkspaceOptions(ctx, prepared, fallbackLabel) {
        const out = [];
        const seen = new Set();
        const push = (raw) => {
          if (!raw || typeof raw !== 'object') return;
          const id = typeof raw.workspaceId === 'string' ? raw.workspaceId.trim() : '';
          const path = typeof raw.path === 'string' ? raw.path.trim() : '';
          if (!id && !path) return;
          const key = id || path;
          if (seen.has(key)) return;
          seen.add(key);
          const tail = path ? path.split(/[\\/]/).filter(Boolean).pop() || '' : '';
          const label = (typeof raw.title === 'string' && raw.title.trim()) || tail || id || fallbackLabel;
          out.push({ value: id || path, workspaceId: id, path, label });
        };
        for (const item of Array.isArray(prepared?.workspaces) ? prepared.workspaces : []) push(item);
        try {
          const clientItems = ctx?.workspaces?.list?.getSnapshot?.()?.items;
          for (const item of Array.isArray(clientItems) ? clientItems : []) push(item);
        } catch {
          // Optional client workspace list.
        }
        if (out.length === 0) {
          out.push({ value: '__default__', workspaceId: '', path: '', label: fallbackLabel });
        }
        return out;
      }

      function settingsNormalizeModelCatalog(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const groups = [];
        const options = [];
        const seen = new Set();
        const rawGroups = Array.isArray(raw.groups) ? raw.groups : [];
        for (const g of rawGroups) {
          const gid = typeof g?.id === 'string' ? g.id.trim() : '';
          const gname = typeof g?.name === 'string' && g.name.trim() ? g.name.trim() : gid;
          const gModels = [];
          for (const m of Array.isArray(g?.models) ? g.models : []) {
            const mid = typeof m?.id === 'string' ? m.id.trim() : (typeof m?.model === 'string' ? m.model.trim() : '');
            const prov = typeof m?.provider === 'string' && m.provider.trim() ? m.provider.trim() : gid;
            if (!prov || !mid) continue;
            const value = `${prov}/${mid}`;
            if (seen.has(value)) continue;
            seen.add(value);
            const label = (typeof m?.name === 'string' && m.name.trim()) || mid;
            const selection = { provider: prov, model: mid };
            gModels.push({ id: mid, name: label, provider: prov, value });
            options.push({ value, label, group: gname || prov, groupId: prov, selection });
          }
          if (gModels.length > 0) {
            groups.push({ id: gid || gModels[0].provider, name: gname || gModels[0].provider, models: gModels });
          }
        }
        if (options.length === 0 && Array.isArray(raw.options)) {
          const byGroup = new Map();
          for (const opt of raw.options) {
            const sel = opt?.selection;
            const value = settingsAssistModelKey(sel) || (typeof opt?.value === 'string' ? opt.value.trim() : '');
            if (!value || seen.has(value)) continue;
            const [fallbackProv, ...rest] = value.split('/');
            const provider = sel?.provider || fallbackProv || '';
            const model = sel?.model || rest.join('/') || '';
            if (!provider || !model) continue;
            seen.add(value);
            const label = (typeof opt?.label === 'string' && opt.label.trim()) || model;
            const groupName = (typeof opt?.group === 'string' && opt.group.trim()) || provider;
            const selection = { provider, model };
            options.push({ value, label, group: groupName, groupId: provider, selection });
            let grp = byGroup.get(provider);
            if (!grp) {
              grp = { id: provider, name: groupName, models: [] };
              byGroup.set(provider, grp);
            }
            grp.models.push({ id: model, name: label, provider, value });
          }
          groups.push(...byGroup.values());
        }
        if (options.length === 0) return null;
        const candidateDefault = (typeof raw.defaultKey === 'string' && raw.defaultKey.trim())
          || settingsAssistModelKey(raw.defaultModel || raw.default);
        const defaultKey = options.some((o) => o.value === candidateDefault) ? candidateDefault : '';
        return { defaultKey, groups, options };
      }

      async function settingsAssistModelOptions(ctx, prepared) {
        const fromHost = settingsNormalizeModelCatalog(prepared?.models);
        if (fromHost) return fromHost;
        try {
          const read = ctx?.remote?.session?.modelCatalog;
          if (typeof read !== 'function') return null;
          const result = await read.call(ctx.remote.session);
          const catalog = result?.ok === false ? null : (result?.value ?? result);
          return settingsNormalizeModelCatalog(catalog);
        } catch {
          return null;
        }
      }

      function settingsAssistDialogState({ ctx, prepared, models, locale, fallbackWorkspaceLabel }) {
        const workspaces = settingsAssistWorkspaceOptions(ctx, prepared, fallbackWorkspaceLabel);
        const preferredWs = typeof prepared?.defaultWorkspaceId === 'string' ? prepared.defaultWorkspaceId.trim() : '';
        const defaultWorkspace = (preferredWs && workspaces.some((w) => w.value === preferredWs))
          ? preferredWs
          : (workspaces[0]?.value || '__default__');
        const defaultModel = models?.defaultKey || models?.options?.[0]?.value || '';
        const prompt = (typeof prepared?.prompt === 'string' && prepared.prompt.trim())
          ? prepared.prompt.trim()
          : settingsAssistFallbackPrompt(locale);
        const canDispatch = prepared?.canDispatch !== false;
        return {
          view: 'form',
          phase: 'idle',
          message: '',
          canDispatch,
          workspaces,
          defaultWorkspace,
          workspace: defaultWorkspace,
          models,
          model: defaultModel,
          prompt,
        };
      }

      function SlateAssistDialog({ t, dialog, on }) {
        React.useEffect(() => {
          if (!dialog || typeof document === 'undefined') return undefined;
          const onKey = (event) => {
            if (event.key === 'Escape') on.close();
          };
          document.addEventListener('keydown', onKey);
          return () => document.removeEventListener('keydown', onKey);
        }, [dialog]);

        if (!dialog) return null;
        const opening = dialog.phase === 'opening';
        const showCopy = dialog.phase === 'error' || dialog.canDispatch === false;

        let body;
        if (dialog.view === 'loading') {
          body = [h('p', { key: 'l', className: 'slate-hint', 'data-slate-assist-loading': 'true' }, t('settings.learn.assist.loading'))];
        } else {
          const models = dialog.models;
          const useGroups = Array.isArray(models?.groups) && models.groups.length > 1;
          body = [
            h(
              'label',
              { key: 'w', className: 'slate-modal-field' },
              h('span', { className: 'slate-label' }, t('settings.learn.assist.workspace')),
              h(
                'select',
                {
                  className: 'slate-select',
                  'data-slate-assist-workspace': 'true',
                  value: dialog.workspace,
                  disabled: opening || dialog.canDispatch === false,
                  onChange: (event) => on.set({ workspace: event.target.value }),
                },
                (dialog.workspaces || []).map((option) =>
                  h(
                    'option',
                    { key: option.value, value: option.value },
                    option.value === dialog.defaultWorkspace && option.value !== '__default__'
                      ? t('settings.learn.assist.workspaceDefault', { name: option.label })
                      : option.label
                  )
                )
              )
            ),
            models
              ? h(
                  'label',
                  { key: 'm', className: 'slate-modal-field' },
                  h('span', { className: 'slate-label' }, t('settings.learn.assist.model')),
                  h(
                    'select',
                    {
                      className: 'slate-select',
                      'data-slate-assist-model': 'true',
                      value: dialog.model,
                      disabled: opening || dialog.canDispatch === false,
                      onChange: (event) => on.set({ model: event.target.value }),
                    },
                    useGroups
                      ? models.groups.map((group) =>
                          h(
                            'optgroup',
                            { key: group.id, label: group.name },
                            group.models.map((item) =>
                              h(
                                'option',
                                { key: item.value, value: item.value },
                                item.value === models.defaultKey
                                  ? t('settings.learn.assist.modelDefault', { name: item.name })
                                  : item.name
                              )
                            )
                          )
                        )
                      : models.options.map((option) =>
                          h(
                            'option',
                            { key: option.value, value: option.value },
                            option.value === models.defaultKey
                              ? t('settings.learn.assist.modelDefault', { name: option.label })
                              : `${option.label} · ${option.group}`
                          )
                        )
                  )
                )
              : null,
            h(
              'div',
              { key: 'p', className: 'slate-modal-field' },
              h('span', { className: 'slate-label' }, t('settings.learn.assist.promptLabel')),
              h('pre', { className: 'slate-assist-prompt', 'data-slate-assist-prompt': 'true' }, dialog.prompt)
            ),
            dialog.canDispatch === false
              ? h('p', { key: 'u', className: 'slate-error', role: 'status', 'data-slate-assist-error': 'true' }, t('settings.learn.assist.unavailable'))
              : null,
            dialog.phase === 'error' && dialog.message
              ? h('p', { key: 'e', className: 'slate-error', role: 'status', 'data-slate-assist-error': 'true' }, dialog.message)
              : null,
            h(
              'div',
              { key: 'a', className: 'slate-modal-actions' },
              showCopy && dialog.prompt
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'slate-secondary',
                      'data-slate-assist-copy': 'true',
                      disabled: opening,
                      onClick: on.copy,
                    },
                    t('settings.learn.assist.copy')
                  )
                : null,
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-secondary',
                  'data-slate-assist-close': 'true',
                  disabled: opening,
                  onClick: on.close,
                },
                t('settings.learn.assist.close')
              ),
              dialog.canDispatch !== false
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'slate-primary',
                      'data-slate-assist-start': 'true',
                      disabled: opening,
                      autoFocus: true,
                      onClick: on.start,
                    },
                    opening ? t('settings.learn.assist.opening') : t('settings.learn.assist.start')
                  )
                : null
            ),
          ];
        }

        return h(
          'div',
          {
            className: 'slate-modal-bg',
            'data-slate-assist-backdrop': 'true',
            onClick: (event) => {
              if (event.target === event.currentTarget && !opening) on.close();
            },
          },
          h(
            'div',
            {
              className: 'slate-modal',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': 'slate-assist-title',
              'data-slate-assist-dialog': 'true',
            },
            h('h3', { id: 'slate-assist-title', className: 'slate-modal-title' }, t('settings.learn.assist.title')),
            h('p', { className: 'slate-modal-intro' }, t('settings.learn.assist.intro')),
            ...body
          )
        );
      }

      function SlateLearnCard({ t, locale, ctx, ldraft, setL, writable, hostSettings, caps, learnSummary, callRpc, api, openSession }) {
        const rpc = api || {
          getLearnState: (p) => callRpc('getLearnState', p || {}),
          getRules: (p) => callRpc('getRules', p || {}),
          learnNow: (p) => callRpc('learnNow', p || {}),
          revokeRule: (p) => callRpc('revokeRule', p),
          restoreRule: (p) => callRpc('restoreRule', p),
          acceptSuggestion: (p) => callRpc('acceptSuggestion', p),
          dismissSuggestion: (p) => callRpc('dismissSuggestion', p),
          detectLearnModels: (p) => callRpc('detectLearnModels', p || {}),
          testDecisionModel: (p) => callRpc('testDecisionModel', p || {}),
          prepareDecisionAssist: (p) => callRpc('prepareDecisionAssist', p || {}),
          assistDecisionModelSetup: (p) => callRpc('assistDecisionModelSetup', p || {}),
        };
        const [live, setLive] = React.useState(null);
        const [open, setOpen] = React.useState(false);
        const [details, setDetails] = React.useState({ status: 'idle', rules: [], suggestions: [], watching: [], bugs: [] });
        const [running, setRunning] = React.useState(false);
        const [runMsg, setRunMsg] = React.useState({ tone: '', text: '' });
        const [busyId, setBusyId] = React.useState('');
        const [copiedBugs, setCopiedBugs] = React.useState(false);
        const [expandedDetails, setExpandedDetails] = React.useState({});
        const [manualOpen, setManualOpen] = React.useState(false);
        const [manualUrl, setManualUrl] = React.useState(ldraft.learnDecisionBaseUrl || '');
        const [manualModel, setManualModel] = React.useState(ldraft.learnDecisionModel || '');
        const [manualKey, setManualKey] = React.useState('');
        const [manualTesting, setManualTesting] = React.useState(false);
        const [manualMsg, setManualMsg] = React.useState({ tone: '', text: '' });
        const [rescanning, setRescanning] = React.useState(false);
        const [rescanMsg, setRescanMsg] = React.useState('');
        const [scannedEnv, setScannedEnv] = React.useState(null);
        const [assistState, setAssistState] = React.useState({ shown: false, tone: '', text: '' });
        const [assistDialog, setAssistDialog] = React.useState(null);
        const assistBusyRef = React.useRef(false);
        const rescanningRef = React.useRef(false);
        const lastAutoRecheckRef = React.useRef(0);
        const assistArmedUntilRef = React.useRef(0);
        const toggleDetail = (key) => setExpandedDetails((prev) => ({ ...prev, [key]: !prev[key] }));

        React.useEffect(() => {
          setScannedEnv(null);
        }, [learnSummary?.modelEnv]);

        React.useEffect(() => {
          setManualUrl(ldraft.learnDecisionBaseUrl || '');
          setManualModel(ldraft.learnDecisionModel || '');
        }, [ldraft.learnDecisionBaseUrl, ldraft.learnDecisionModel]);

        const loadState = React.useCallback(() => {
          let alive = true;
          rpc
            .getLearnState({})
            .then((res) => {
              if (alive && res && typeof res === 'object') setLive(res);
            })
            .catch(() => {});
          return () => {
            alive = false;
          };
        }, [callRpc, api]);

        const loadRules = React.useCallback(() => {
          let alive = true;
          setDetails((prev) => ({ ...prev, status: prev.rules.length || prev.suggestions.length ? 'ready' : 'loading' }));
          rpc
            .getRules({})
            .then((res) => {
              if (!alive || !res || typeof res !== 'object') return;
              const rules = (Array.isArray(res.rules) ? res.rules : []).filter((r) => r?.source?.kind === 'learned');
              const suggestions = (Array.isArray(res.suggestions) ? res.suggestions : []).filter((s) => !s.status || s.status === 'suggestion');
              const watching = Array.isArray(res.watching) ? res.watching : [];
              const bugs = Array.isArray(res.bugs) ? res.bugs : [];
              setDetails({ status: 'ready', rules, suggestions, watching, bugs });
            })
            .catch(() => {
              if (alive) setDetails((prev) => ({ ...prev, status: 'failed' }));
            });
          return () => {
            alive = false;
          };
        }, [callRpc, api]);

        React.useEffect(() => loadState(), [loadState]);
        React.useEffect(() => {
          if (!open) return undefined;
          return loadRules();
        }, [open, loadRules]);

        const summary = (live && live.summary) || learnSummary || {};
        const modelEnv = scannedEnv || learnSummary?.modelEnv || summary.modelEnv || null;
        const learnCfg = hostSettings?.learn || {};
        const runInputCap = Number(learnCfg.runInputCap) || 60000;
        const runOutputCap = Number(learnCfg.runOutputCap) || 16000;
        const monthlyCap = Number(summary.monthlyCap || learnCfg.monthlyCap) || 2000000;
        const monthTokens = Number(summary.monthTokens) || 0;
        const lastRun = summary.lastRun || (Array.isArray(live?.runs) && live.runs.length ? live.runs[live.runs.length - 1] : null);
        const rawModel = summary.model;
        const model = typeof rawModel === 'string'
          ? rawModel.trim()
          : (rawModel && typeof rawModel === 'object' && typeof rawModel.model === 'string' && rawModel.model.trim()
              ? (typeof rawModel.provider === 'string' && rawModel.provider.trim() ? `${rawModel.provider.trim()} / ${rawModel.model.trim()}` : rawModel.model.trim())
              : '');
        const detectedDecision = modelEnv?.detectedDecision || null;
        const customBaseUrl = ldraft.learnDecisionBaseUrl || learnCfg.customBaseUrl || '';
        const customModel = ldraft.learnDecisionModel || learnCfg.customModel || '';
        const customConfigured = Boolean(customBaseUrl && customModel);
        const customHasSavedKey = Boolean(ldraft.learnDecisionApiKey || learnCfg.customHasApiKey || modelEnv?.customDecision?.hasApiKey);
        const defaultModelInfo = modelEnv?.defaultModel || null;
        const forcedThinking = Boolean(defaultModelInfo?.forcedThinking);
        const envState = (detectedDecision || (ldraft.learnModelMode === 'custom' && customConfigured))
          ? 'detected'
          : (forcedThinking ? 'forced_thinking' : 'none');
        const activeDecisionName = ldraft.learnModelMode === 'custom' && customConfigured
          ? customModel
          : (detectedDecision?.model || customModel || '');
        const usingDecision = (ldraft.learnModelMode === 'auto' && Boolean(detectedDecision))
          || (ldraft.learnModelMode === 'custom' && customConfigured);
        const defaultModelDisplay = defaultModelInfo?.model
          ? (defaultModelInfo.provider ? `${defaultModelInfo.provider} / ${defaultModelInfo.model}` : defaultModelInfo.model)
          : (model || t('settings.learn.optDefault.sub'));
        const pillKey = ldraft.learnModelMode === 'custom' && customConfigured
          ? 'settings.learn.pill.custom'
          : (usingDecision
              ? 'settings.learn.pill.decision'
              : (forcedThinking ? 'settings.learn.pill.forced' : 'settings.learn.pill.default'));
        const pillTone = usingDecision ? 'success' : (forcedThinking ? 'warn' : 'neutral');

        const rescanModels = React.useCallback(async ({ silent = false } = {}) => {
          if (rescanningRef.current) return null;
          rescanningRef.current = true;
          setRescanning(true);
          if (!silent) setRescanMsg('');
          try {
            const fn = typeof rpc.detectLearnModels === 'function'
              ? rpc.detectLearnModels
              : (p) => callRpc('detectLearnModels', p || {});
            const res = await fn({});
            const nextEnv = res?.modelEnv || null;
            if (nextEnv) {
              setScannedEnv(nextEnv);
              setLive((prev) => ({
                ...(prev || {}),
                summary: { ...(prev?.summary || summary), modelEnv: nextEnv },
              }));
            }
            if (nextEnv?.detectedDecision?.model) {
              assistArmedUntilRef.current = 0;
              setRescanMsg(t('settings.learn.rescanFound', { model: nextEnv.detectedDecision.model }));
            } else if (!silent) {
              setRescanMsg(t('settings.learn.rescanNone'));
            }
            return nextEnv;
          } catch {
            if (!silent) loadState();
            return null;
          } finally {
            rescanningRef.current = false;
            setRescanning(false);
          }
        }, [rpc, callRpc, t, loadState, summary]);

        // Auto-recheck when returning to the settings page (focus / visibilitychange),
        // debounced & deduped so back-to-back events only trigger one detectLearnModels RPC.
        React.useEffect(() => {
          if (typeof window === 'undefined' && typeof document === 'undefined') return undefined;
          const triggerAutoRecheck = () => {
            const nowMs = Date.now();
            if (rescanningRef.current) return;
            if (nowMs - lastAutoRecheckRef.current < SETTINGS_ASSIST_RECHECK_COOLDOWN_MS) return;
            lastAutoRecheckRef.current = nowMs;
            const armed = assistArmedUntilRef.current > nowMs;
            void rescanModels({ silent: !armed });
          };
          const onFocus = () => triggerAutoRecheck();
          const onVisible = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
              triggerAutoRecheck();
            }
          };
          if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('focus', onFocus);
          }
          if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            document.addEventListener('visibilitychange', onVisible);
          }
          return () => {
            if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
              window.removeEventListener('focus', onFocus);
            }
            if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
              document.removeEventListener('visibilitychange', onVisible);
            }
          };
        }, [rescanModels]);

        const patchAssistDialog = (next) => {
          setAssistDialog((prev) => (prev ? { ...prev, ...next } : prev));
        };

        const copyAssistPrompt = async (promptText) => {
          const text = typeof promptText === 'string' ? promptText.trim() : '';
          try {
            if (!text || !navigator?.clipboard?.writeText) throw new Error('clipboard unavailable');
            await navigator.clipboard.writeText(text);
            assistArmedUntilRef.current = Date.now() + SETTINGS_ASSIST_RECHECK_TTL_MS;
            setAssistDialog(null);
            setAssistState({ shown: true, tone: 'info', text: t('settings.learn.assist.copied') });
          } catch {
            patchAssistDialog({ phase: 'error', message: t('settings.learn.assist.copyFailed') });
          }
        };

        const openAssistDialog = async () => {
          if (assistBusyRef.current) return;
          setAssistState({ shown: false, tone: '', text: '' });
          setAssistDialog({ view: 'loading', phase: 'idle', message: '', canDispatch: true });
          let prepared = null;
          try {
            const fn = typeof rpc.prepareDecisionAssist === 'function'
              ? rpc.prepareDecisionAssist
              : (p) => callRpc('prepareDecisionAssist', p || {});
            prepared = await fn({ locale });
          } catch {
            prepared = {
              canDispatch: caps?.dispatch !== false,
              workspaces: [],
              defaultWorkspaceId: '',
              models: null,
              prompt: settingsAssistFallbackPrompt(locale),
            };
          }
          const models = await settingsAssistModelOptions(ctx, prepared);
          setAssistDialog(
            settingsAssistDialogState({
              ctx,
              prepared,
              models,
              locale,
              fallbackWorkspaceLabel: t('settings.learn.assist.workspaceFallback'),
            })
          );
        };

        const startAssistSession = async () => {
          if (!assistDialog || assistDialog.view !== 'form' || assistBusyRef.current) return;
          assistBusyRef.current = true;
          patchAssistDialog({ phase: 'opening', message: '' });
          try {
            const pickedWs = (assistDialog.workspaces || []).find((w) => w.value === assistDialog.workspace) || null;
            const pickedModel = assistDialog.models?.options?.find((opt) => opt.value === assistDialog.model)?.selection || null;
            const fn = typeof rpc.assistDecisionModelSetup === 'function'
              ? rpc.assistDecisionModelSetup
              : (p) => callRpc('assistDecisionModelSetup', p || {});
            const res = await fn({
              locale,
              ...(pickedWs?.workspaceId ? { workspaceId: pickedWs.workspaceId } : {}),
              ...(pickedWs?.path ? { workspacePath: pickedWs.path } : {}),
              ...(pickedModel ? { model: pickedModel } : {}),
            });
            if (!res?.sessionId) {
              throw new Error(t('settings.learn.askDshUnavailable'));
            }
            assistArmedUntilRef.current = Date.now() + SETTINGS_ASSIST_RECHECK_TTL_MS;
            setAssistDialog(null);
            setAssistState({ shown: true, tone: 'info', text: t('settings.learn.askDshHint') });
            if (typeof openSession === 'function') {
              openSession(res.sessionId);
            }
            try {
              ctx?.layout?.selectPanel?.(null);
            } catch {
              // Optional layout panel close.
            }
          } catch (err) {
            const reason = (err && typeof err.message === 'string' && err.message.trim()) || t('sidebar.error.generic');
            patchAssistDialog({
              phase: 'error',
              message: t('settings.learn.assist.failed', { reason }),
            });
          } finally {
            assistBusyRef.current = false;
          }
        };

        const assistDialogHandlers = {
          set: patchAssistDialog,
          close: () => {
            if (!assistBusyRef.current) setAssistDialog(null);
          },
          start: () => void startAssistSession(),
          copy: () => {
            if (!assistDialog) return;
            void copyAssistPrompt(assistDialog.prompt);
          },
        };

        const runManualTest = async (enableOnSuccess) => {
          if (manualTesting) return;
          const baseUrl = manualUrl.trim();
          const modelId = manualModel.trim();
          const apiKey = manualKey.trim() || ldraft.learnDecisionApiKey || '';
          setManualTesting(true);
          setManualMsg({ tone: '', text: t('settings.learn.manual.testing') });
          try {
            const fn = typeof rpc.testDecisionModel === 'function'
              ? rpc.testDecisionModel
              : (p) => callRpc('testDecisionModel', p || {});
            const res = await fn({ baseUrl, model: modelId, apiKey });
            if (res?.ok) {
              const ms = Number.isFinite(Number(res.latencyMs)) ? Math.round(Number(res.latencyMs)) : 0;
              setManualMsg({
                tone: 'ok',
                text: t(res.supportsProbabilities ? 'settings.learn.manual.testOkProb' : 'settings.learn.manual.testOk', { ms }),
              });
              if (enableOnSuccess && writable) {
                setL({
                  ...ldraft,
                  learnModelMode: 'custom',
                  learnDecisionBaseUrl: baseUrl,
                  learnDecisionModel: modelId,
                  learnDecisionApiKey: apiKey,
                });
                setManualOpen(false);
              }
            } else {
              setManualMsg({
                tone: 'error',
                text: t('settings.learn.manual.testFail', { message: res?.errorCode === 'INSECURE_URL' ? t('settings.learn.err.INSECURE_URL') : (res?.error || res?.errorCode || t('settings.learn.err.LLM_FAILED')) }),
              });
            }
          } catch (err) {
            setManualMsg({
              tone: 'error',
              text: t('settings.learn.manual.testFail', { message: err?.message || t('settings.learn.err.LLM_FAILED') }),
            });
          } finally {
            setManualTesting(false);
          }
        };
        const isRunning = running || summary.running === true;
        const appliedCount = Number.isFinite(summary.appliedCount)
          ? summary.appliedCount
          : details.rules.filter((r) => r.enabled !== false && r.source?.kind === 'learned').length;
        const suggestionCount = Number.isFinite(summary.suggestionCount) ? summary.suggestionCount : details.suggestions.length;
        const watchingCount = Number.isFinite(summary.watchingCount) ? summary.watchingCount : details.watching.length;
        const bugs = Array.isArray(live?.bugs) && live.bugs.length ? live.bugs : details.bugs;
        const bugCount = Number.isFinite(summary.bugCount) ? Math.max(summary.bugCount, bugs.length) : bugs.length;

        const runNow = async () => {
          if (isRunning) return;
          setRunning(true);
          setRunMsg({ tone: '', text: '' });
          try {
            const res = await rpc.learnNow({});
            const applied = Array.isArray(res?.applied) ? res.applied.length : Number(res?.applied) || 0;
            const suggestions = Array.isArray(res?.suggestions) ? res.suggestions.length : Number(res?.suggestions) || 0;
            const watching = Array.isArray(res?.watching) ? res.watching.length : Number(res?.watching) || 0;
            const batchesDone = Number(res?.batchesDone) || 0;
            const partialBudgetCap = res?.status === 'budget-cap' && (batchesDone > 0 || applied > 0 || suggestions > 0 || watching > 0);
            if (partialBudgetCap) {
              setRunMsg({ tone: 'ok', text: t('settings.learn.runPartial', { applied, suggestions, watching }) });
            } else if (res?.error || res?.errorCode) {
              const msg = settingsFormatLearnError(t, res.errorCode, res.error);
              setRunMsg({ tone: 'error', text: t('settings.learn.runFailed', { message: msg }) });
            } else if (res?.fallbackUsed) {
              setRunMsg({ tone: 'ok', text: `${t('settings.learn.runDone', { applied, suggestions, watching })} · ${t('settings.learn.fallbackNotice')}` });
            } else {
              setRunMsg({ tone: 'ok', text: t('settings.learn.runDone', { applied, suggestions, watching }) });
            }
            loadState();
            if (open) loadRules();
          } catch (err) {
            const msg = err && typeof err.message === 'string' ? err.message : t('settings.checklistFailed');
            setRunMsg({ tone: 'error', text: t('settings.learn.runFailed', { message: msg }) });
          } finally {
            setRunning(false);
          }
        };

        const actRule = async (id, fn) => {
          if (busyId) return;
          setBusyId(id);
          try {
            await fn();
            loadState();
            loadRules();
          } catch {
            // Errors surface via next refresh.
          } finally {
            setBusyId('');
          }
        };

        const copyBugs = async () => {
          if (!bugs.length) return;
          try {
            await navigator.clipboard.writeText(JSON.stringify(bugs, null, 2));
            setCopiedBugs(true);
            setTimeout(() => setCopiedBugs(false), 1800);
          } catch {
            // Clipboard may be blocked.
          }
        };

        const lastRunText = lastRun && (lastRun.at || lastRun.finishedAt)
          ? (lastRun.engine === 'decision'
              ? t('settings.learn.lastRunDecision', {
                  time: settingsFormatRunTime(t, lastRun.at || lastRun.finishedAt),
                  sec: Number(((Number(lastRun.durationMs) || 0) / 1000).toFixed(1)),
                  n: Number(lastRun.classifications) || 0,
                })
              : t('settings.learn.lastRun', {
                  time: settingsFormatRunTime(t, lastRun.at || lastRun.finishedAt),
                  in: settingsFormatTokens(lastRun.inputTokens),
                  out: settingsFormatTokens(lastRun.outputTokens),
                }))
          : t('settings.learn.neverRun');

        const bodyDisabled = !writable || !ldraft.learnEnabled;

        const manualFormNode = manualOpen
          ? h(
              'div',
              { className: 'slate-learn-manual', 'data-slate-learn-manual-form': 'true' },
              h(
                'div',
                { className: 'slate-learn-manual-head' },
                h('span', { className: 'slate-label' }, t('settings.learn.manual.title')),
                h('span', { className: 'slate-hint' }, t('settings.learn.manual.hint'))
              ),
              h(
                'div',
                { className: 'slate-learn-manual-grid' },
                h(
                  'label',
                  { className: 'slate-learn-input-wrap' },
                  h('span', { className: 'slate-hint' }, t('settings.learn.manual.baseUrl')),
                  h('input', {
                    type: 'text',
                    className: 'slate-learn-input',
                    'data-slate-learn-manual-url': 'true',
                    placeholder: 'https://api.example.com/v1',
                    value: manualUrl,
                    disabled: !writable || manualTesting,
                    onChange: (e) => setManualUrl(e.target.value),
                  })
                ),
                h(
                  'label',
                  { className: 'slate-learn-input-wrap' },
                  h('span', { className: 'slate-hint' }, t('settings.learn.manual.model')),
                  h('input', {
                    type: 'text',
                    className: 'slate-learn-input',
                    'data-slate-learn-manual-model': 'true',
                    placeholder: 'decision-1',
                    value: manualModel,
                    disabled: !writable || manualTesting,
                    onChange: (e) => setManualModel(e.target.value),
                  })
                ),
                h(
                  'label',
                  { className: 'slate-learn-input-wrap slate-learn-input-full' },
                  h('span', { className: 'slate-hint' }, t('settings.learn.manual.apiKey')),
                  h('input', {
                    type: 'password',
                    className: 'slate-learn-input',
                    'data-slate-learn-manual-key': 'true',
                    placeholder: customHasSavedKey ? t('settings.learn.manual.savedKeyPlaceholder') : t('settings.learn.manual.apiKeyPlaceholder'),
                    value: manualKey,
                    disabled: !writable || manualTesting,
                    onChange: (e) => setManualKey(e.target.value),
                  })
                )
              ),
              h(
                'div',
                { className: 'slate-learn-manual-foot' },
                h(
                  'span',
                  {
                    className: manualMsg.tone === 'error' ? 'slate-error' : (manualMsg.tone === 'ok' ? 'slate-ok' : 'slate-hint'),
                    'data-slate-learn-manual-msg': 'true',
                  },
                  manualMsg.text || t('settings.learn.manual.testHint')
                ),
                h(
                  'div',
                  { className: 'slate-learn-manual-btns' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'slate-secondary',
                      'data-slate-learn-manual-test': 'true',
                      disabled: !writable || manualTesting || !manualUrl.trim() || !manualModel.trim(),
                      onClick: () => void runManualTest(false),
                    },
                    manualTesting ? t('settings.learn.manual.testing') : t('settings.learn.manual.test')
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'slate-primary',
                      'data-slate-learn-manual-save': 'true',
                      disabled: !writable || manualTesting || !manualUrl.trim() || !manualModel.trim(),
                      onClick: () => void runManualTest(true),
                    },
                    t('settings.learn.manual.saveEnable')
                  )
                )
              )
            )
          : null;

        return h(
          'section',
          { className: 'slate-card', 'data-slate-learn': 'true', 'data-off': !ldraft.learnEnabled ? 'true' : undefined },
          h(
            'div',
            { className: 'slate-card-head' },
            h('h4', { className: 'slate-card-title' }, t('settings.learn.title')),
            h(SlateSwitch, {
              label: t('settings.learn.enabled'),
              checked: ldraft.learnEnabled,
              disabled: !writable,
              onChange: (on) => setL({ ...ldraft, learnEnabled: on }),
            })
          ),
          h('p', { className: 'slate-hint' }, t('settings.learn.hint')),
          h(
            'div',
            { className: 'slate-learn-model-box', 'data-slate-learn-model-box': 'true', 'data-env-state': envState },
            h(
              'div',
              { className: 'slate-learn-model-head' },
              h('span', { className: 'slate-label' }, t('settings.learn.model')),
              h(
                'span',
                {
                  className: `slate-learn-pill is-${pillTone}`,
                  'data-slate-learn-mode-pill': 'true',
                  'data-slate-learn-model': 'true',
                },
                t(pillKey)
              )
            ),
            envState === 'detected'
              ? h(
                  'div',
                  { className: 'slate-learn-env', 'data-slate-learn-env': 'detected' },
                  h(
                    'div',
                    { className: 'slate-learn-rec-banner', 'data-slate-learn-rec-banner': 'true' },
                    h(
                      'span',
                      { className: 'slate-learn-rec-text' },
                      h('span', { className: 'slate-learn-dot', 'aria-hidden': 'true' }),
                      t('settings.learn.recBanner', { model: activeDecisionName })
                    ),
                    !usingDecision
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'slate-primary slate-learn-btn-sm',
                            'data-slate-learn-use-rec': 'true',
                            disabled: !writable,
                            onClick: () => setL({ ...ldraft, learnModelMode: detectedDecision ? 'auto' : 'custom' }),
                          },
                          t('settings.learn.useRec')
                        )
                      : null
                  ),
                  h(
                    'div',
                    { className: 'slate-learn-cards', role: 'radiogroup', 'aria-label': t('settings.learn.model'), 'data-slate-learn-model-cards': 'true' },
                    h(
                      'button',
                      {
                        type: 'button',
                        role: 'radio',
                        'aria-checked': usingDecision,
                        className: 'slate-learn-opt-card',
                        'data-active': usingDecision ? 'true' : 'false',
                        'data-slate-learn-opt': 'decision',
                        disabled: !writable,
                        onClick: () => setL({ ...ldraft, learnModelMode: detectedDecision ? 'auto' : 'custom' }),
                      },
                      h(
                        'div',
                        { className: 'slate-learn-opt-head' },
                        h('span', { className: 'slate-learn-opt-title' }, t('settings.learn.optDecision.title')),
                        h('span', { className: 'slate-learn-badge is-success' }, t('settings.learn.optDecision.badge'))
                      ),
                      h('div', { className: 'slate-learn-opt-mono' }, activeDecisionName),
                      h('div', { className: 'slate-learn-opt-desc' }, t('settings.learn.optDecision.desc'))
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        role: 'radio',
                        'aria-checked': !usingDecision,
                        className: 'slate-learn-opt-card',
                        'data-active': !usingDecision ? 'true' : 'false',
                        'data-slate-learn-opt': 'default',
                        disabled: !writable,
                        onClick: () => setL({ ...ldraft, learnModelMode: 'default' }),
                      },
                      h(
                        'div',
                        { className: 'slate-learn-opt-head' },
                        h('span', { className: 'slate-learn-opt-title' }, t('settings.learn.optDefault.title')),
                        h('span', { className: 'slate-learn-badge' }, t('settings.learn.optDefault.badge'))
                      ),
                      h('div', { className: 'slate-learn-opt-mono' }, defaultModelDisplay),
                      h('div', { className: 'slate-learn-opt-desc' }, t('settings.learn.optDefault.desc'))
                    )
                  ),
                  h(
                    'div',
                    { className: 'slate-learn-setup-row' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'slate-secondary slate-learn-btn-sm',
                        'data-slate-learn-manual-toggle': 'true',
                        'aria-expanded': manualOpen,
                        onClick: () => setManualOpen((v) => !v),
                      },
                      manualOpen ? t('settings.learn.manualClose') : t('settings.learn.manualOpen')
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'slate-text-button',
                        'data-slate-learn-rescan': 'true',
                        disabled: rescanning,
                        onClick: () => void rescanModels(),
                      },
                      rescanning ? t('settings.learn.rescanning') : t('settings.learn.rescan')
                    ),
                    rescanMsg ? h('span', { className: 'slate-hint', 'data-slate-learn-rescan-msg': 'true' }, rescanMsg) : null
                  ),
                  manualFormNode
                )
              : h(
                  'div',
                  { className: 'slate-learn-env', 'data-slate-learn-env': envState },
                  h(
                    'div',
                    { className: 'slate-learn-fallback-row' },
                    h(
                      'div',
                      { className: 'slate-learn-fallback-copy' },
                      h('div', { className: 'slate-learn-opt-title' }, t(envState === 'forced_thinking' ? 'settings.learn.forced.title' : 'settings.learn.none.title')),
                      h('div', { className: 'slate-hint' }, t(envState === 'forced_thinking' ? 'settings.learn.forced.sub' : 'settings.learn.none.sub'))
                    ),
                    h(
                      'span',
                      { className: `slate-learn-badge${envState === 'forced_thinking' ? ' is-warn' : ''}` },
                      t(envState === 'forced_thinking' ? 'settings.learn.forced.badge' : 'settings.learn.none.badge')
                    )
                  ),
                  envState === 'forced_thinking'
                    ? h('div', { className: 'slate-learn-warn-box', 'data-slate-learn-forced-warn': 'true' }, t('settings.learn.forced.warn'))
                    : h('p', { className: 'slate-hint', 'data-slate-learn-none-hint': 'true' }, t('settings.learn.none.hint')),
                  h(
                    'div',
                    { className: 'slate-learn-setup-row' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'slate-primary slate-learn-btn-sm',
                        'data-slate-learn-ask-dsh': 'true',
                        onClick: () => void openAssistDialog(),
                      },
                      t('settings.learn.askDsh')
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'slate-secondary slate-learn-btn-sm',
                        'data-slate-learn-manual-toggle': 'true',
                        'aria-expanded': manualOpen,
                        onClick: () => setManualOpen((v) => !v),
                      },
                      manualOpen ? t('settings.learn.manualClose') : t('settings.learn.manualOpen')
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'slate-text-button',
                        'data-slate-learn-rescan': 'true',
                        disabled: rescanning,
                        onClick: () => void rescanModels(),
                      },
                      rescanning ? t('settings.learn.rescanning') : t('settings.learn.rescan')
                    ),
                    rescanMsg ? h('span', { className: 'slate-hint', 'data-slate-learn-rescan-msg': 'true' }, rescanMsg) : null
                  ),
                  assistState.shown
                    ? h('div', { className: `slate-learn-assist-hint is-${assistState.tone || 'info'}`, 'data-slate-learn-assist-hint': 'true' }, assistState.text)
                    : null,
                  manualFormNode
                )
          ),
          h(SlateAssistDialog, { t, dialog: assistDialog, on: assistDialogHandlers }),
          h(SlateSegments, {
            label: t('settings.learn.frequency'),
            value: ldraft.learnFrequency,
            choices: SETTINGS_LEARN_FREQUENCIES,
            labelOf: (choice) => t(`settings.learn.freq.${choice}`),
            onChange: (choice) => setL({ ...ldraft, learnFrequency: choice }),
            disabled: bodyDisabled,
          }),
          h(
            'div',
            { className: 'slate-learn-meta' },
            usingDecision
              ? h('p', { className: 'slate-hint', 'data-slate-learn-decision-line': 'true' }, t('settings.learn.decisionModeLine'))
              : h('p', { className: 'slate-hint' }, t('settings.learn.caps', { in: settingsFormatTokens(runInputCap), out: settingsFormatTokens(runOutputCap), month: settingsFormatTokens(monthlyCap) })),
            h('p', { className: 'slate-hint', 'data-slate-learn-last': 'true' }, lastRunText),
            lastRun?.fallbackUsed ? h('p', { className: 'slate-hint', 'data-slate-learn-fallback-note': 'true' }, t('settings.learn.fallbackNotice')) : null,
            !usingDecision ? h('p', { className: 'slate-hint', 'data-slate-learn-month': 'true' }, t('settings.learn.monthUsed', { used: settingsFormatTokens(monthTokens), month: settingsFormatTokens(monthlyCap) })) : null
          ),
          h(
            'div',
            { className: 'slate-learn-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'slate-secondary',
                'data-slate-learn-run': 'true',
                disabled: isRunning,
                onClick: () => void runNow(),
              },
              isRunning ? t('settings.learn.running') : t('settings.learn.runNow')
            ),
            runMsg.text ? h('span', { className: runMsg.tone === 'error' ? 'slate-error' : 'slate-ok', role: runMsg.tone === 'error' ? 'alert' : 'status' }, runMsg.text) : null
          ),
          h(SlateToggle, {
            label: t('settings.learn.disableApplied'),
            checked: ldraft.learnDisableApplied,
            disabled: !writable,
            onChange: (on) => setL({ ...ldraft, learnDisableApplied: on }),
          }),
          caps?.mem0ExcludesSlate === false
            ? h('p', { className: 'slate-hint', 'data-slate-learn-mem0': 'true' }, t('settings.learn.mem0Note'))
            : null,
          h(
            'div',
            { className: 'slate-custom' },
            h(
              'div',
              { className: 'slate-learn-head-row' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'slate-disclosure',
                  'aria-expanded': open,
                  'data-slate-learned-toggle': 'true',
                  onClick: () => setOpen((v) => !v),
                },
                h('span', { className: 'slate-disclosure-mark', 'aria-hidden': 'true' }),
                t('settings.learn.learnedHeader')
              ),
              h('span', { className: 'slate-hint' }, t('settings.learn.summary', { applied: appliedCount, suggestions: suggestionCount, watching: watchingCount }))
            ),
            open
              ? h(
                  'div',
                  { className: 'slate-custom-body', 'data-slate-learned': 'true' },
                  details.status === 'loading' ? h('p', { className: 'slate-hint' }, t('settings.loading')) : null,
                  details.status === 'ready' && !details.suggestions.length && !details.rules.length
                    ? h('p', { className: 'slate-hint' }, t('settings.learn.empty'))
                    : null,
                  details.suggestions.length
                    ? h(
                        'div',
                        { className: 'slate-learn-list' },
                        h('span', { className: 'slate-label' }, t('settings.learn.confirmTitle')),
                        details.suggestions.map((cand) => {
                          const cid = cand.id || cand.candidateId || '';
                          const pid = cand.projectId || '';
                          const scope = cand.scope === 'global' ? 'global' : 'project';
                          const scopeLabel = settingsLearnScopeLabel(cand, t);
                          const text = settingsLearnPlainText(cand, t);
                          const reason = settingsLearnReasonText(cand);
                          const detailKey = `s:${cid || text}`;
                          const detailOpen = Boolean(expandedDetails[detailKey]);
                          const techExpr = settingsLearnTechExpr(cand);
                          return h(
                            'div',
                            { key: cid || text, className: 'slate-learn-item' },
                            h(
                              'div',
                              { className: 'slate-learn-item-main' },
                              h('span', { className: 'slate-learn-item-text', title: text }, text),
                              h(
                                'div',
                                { className: 'slate-learn-item-meta' },
                                reason ? h('span', { className: 'slate-learn-item-reason', title: reason }, reason) : null,
                                Number.isFinite(Number(cand.confidence))
                                  ? h('span', { className: 'slate-learn-conf', 'data-slate-learn-conf': 'true' }, t('settings.learn.confidence', { pct: Math.round(Number(cand.confidence) * 100) }))
                                  : null,
                                techExpr
                                  ? h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: 'slate-learn-detail-btn',
                                        'aria-expanded': detailOpen,
                                        'data-slate-learn-detail-toggle': 'true',
                                        onClick: () => toggleDetail(detailKey),
                                      },
                                      detailOpen ? t('settings.learn.hideDetails') : t('settings.learn.techDetails')
                                    )
                                  : null
                              ),
                              detailOpen && techExpr
                                ? h(
                                    'div',
                                    { className: 'slate-learn-tech-detail', 'data-slate-learn-detail': 'true', 'data-slate-learn-scope': scope },
                                    t('settings.learn.detailLine', { scope: scopeLabel, expr: techExpr })
                                  )
                                : null
                            ),
                            h(
                              'span',
                              { className: 'slate-learn-item-acts' },
                              h(
                                'button',
                                {
                                  type: 'button',
                                  className: 'slate-secondary',
                                  disabled: Boolean(busyId),
                                  onClick: () => void actRule(cid, () => rpc.acceptSuggestion({ projectId: pid, candidateId: cid })),
                                },
                                t('settings.learn.remember')
                              ),
                              h(
                                'button',
                                {
                                  type: 'button',
                                  className: 'slate-text-button',
                                  disabled: Boolean(busyId),
                                  onClick: () => void actRule(cid, () => rpc.dismissSuggestion({ projectId: pid, candidateId: cid })),
                                },
                                t('settings.learn.skip')
                              )
                            )
                          );
                        })
                      )
                    : null,
                  details.rules.length
                    ? h(
                        'div',
                        { className: 'slate-learn-list' },
                        h('span', { className: 'slate-label' }, t('settings.learn.activeTitle')),
                        details.rules.map((rule) => {
                          const rid = rule.id || '';
                          const disabled = rule.enabled === false;
                          const scope = rule.scope === 'global' ? 'global' : 'project';
                          const scopeLabel = settingsLearnScopeLabel(rule, t);
                          const pid = rule.projectId || '';
                          const readOnly = rule.source?.kind === 'repo';
                          const text = settingsLearnPlainText(rule, t);
                          const reason = settingsLearnReasonText(rule);
                          const detailKey = `r:${rid || text}`;
                          const detailOpen = Boolean(expandedDetails[detailKey]);
                          const techExpr = settingsLearnTechExpr(rule);
                          return h(
                            'div',
                            { key: rid || text, className: `slate-learn-item${disabled ? ' is-disabled' : ''}` },
                            h(
                              'div',
                              { className: 'slate-learn-item-main' },
                              h('span', { className: 'slate-learn-item-text', title: text }, text),
                              h(
                                'div',
                                { className: 'slate-learn-item-meta' },
                                reason ? h('span', { className: 'slate-learn-item-reason', title: reason }, reason) : null,
                                techExpr
                                  ? h(
                                      'button',
                                      {
                                        type: 'button',
                                        className: 'slate-learn-detail-btn',
                                        'aria-expanded': detailOpen,
                                        'data-slate-learn-detail-toggle': 'true',
                                        onClick: () => toggleDetail(detailKey),
                                      },
                                      detailOpen ? t('settings.learn.hideDetails') : t('settings.learn.techDetails')
                                    )
                                  : null
                              ),
                              detailOpen && techExpr
                                ? h(
                                    'div',
                                    { className: 'slate-learn-tech-detail', 'data-slate-learn-detail': 'true', 'data-slate-learn-scope': scope },
                                    t('settings.learn.detailLine', { scope: scopeLabel, expr: techExpr })
                                  )
                                : null
                            ),
                            h(
                              'span',
                              { className: 'slate-learn-item-acts' },
                              h('span', { className: 'slate-learn-tag' }, disabled ? t('project.rules.disabled') : rule.source?.kind === 'learned' ? t('project.rules.source.learned') : rule.source?.kind === 'repo' ? t('project.rules.source.repo') : t('project.rules.source.user')),
                              !readOnly && rid
                                ? h(
                                    'button',
                                    {
                                      type: 'button',
                                      className: 'slate-text-button',
                                      disabled: Boolean(busyId),
                                      onClick: () =>
                                        void actRule(rid, () =>
                                          disabled
                                            ? rpc.restoreRule({ scope, projectId: pid || undefined, ruleId: rid })
                                            : rpc.revokeRule({ scope, projectId: pid || undefined, ruleId: rid })
                                        ),
                                    },
                                    disabled ? t('project.rules.restore') : t('project.rules.undo')
                                  )
                                : null
                            )
                          );
                        })
                      )
                    : null,
                  bugCount > 0
                    ? h(
                        'div',
                        { className: 'slate-learn-bugs' },
                        h('span', { className: 'slate-hint' }, t('settings.learn.bugs', { n: bugCount })),
                        bugs.length
                          ? h(
                              'button',
                              { type: 'button', className: 'slate-text-button', 'data-slate-copy-bugs': 'true', onClick: () => void copyBugs() },
                              copiedBugs ? t('settings.learn.copied') : t('settings.learn.copyBugs')
                            )
                          : null
                      )
                    : null
                )
              : null
          )
        );
      }

      /** "Board" card (§4.9.2): the come-back summary switch and manually chosen checklists. */
      function SlateBoardCard({ t, rdraft, setR, writable, projects, callRpc }) {
        const [status, setStatus] = React.useState({});
        const manual = (projects || []).filter((project) => project?.checklist?.manual === true && project.checklist.file);
        const clear = async (project) => {
          try {
            await callRpc('clearChecklistSource', { projectId: project.projectId, revision: project.revision ?? 0 });
            setStatus((current) => ({ ...current, [project.projectId]: 'cleared' }));
          } catch {
            setStatus((current) => ({ ...current, [project.projectId]: 'failed' }));
          }
        };
        const restore = async () => {
          try {
            for (const project of projects || []) {
              if (project?.projectId) await callRpc('setChecklistHint', { projectId: project.projectId, kind: null, action: 'resetAll' });
            }
            setStatus((current) => ({ ...current, hints: 'restored' }));
          } catch {
            setStatus((current) => ({ ...current, hints: 'failed' }));
          }
        };
        return h(
          'section',
          { className: 'slate-card', 'data-slate-board': 'true' },
          h('h4', { className: 'slate-card-title' }, t('settings.card.board')),
          h(SlateToggle, { label: t('settings.awaySummary'), checked: rdraft.awaySummary, disabled: !writable, onChange: (on) => setR({ ...rdraft, awaySummary: on }) }),
          manual.length
            ? h(
                'div',
                { className: 'slate-field', 'data-slate-checklists': 'true' },
                h('span', { className: 'slate-label' }, t('settings.checklist')),
                manual.map((project) =>
                  h(
                    'div',
                    { key: project.projectId, className: 'slate-list-row' },
                    h(
                      'span',
                      null,
                      project.checklist.section
                        ? t('settings.checklistRow', { project: project.name || t('sidebar.project.unassigned'), file: project.checklist.file, section: project.checklist.section })
                        : t('settings.checklistRowFile', { project: project.name || t('sidebar.project.unassigned'), file: project.checklist.file })
                    ),
                    status[project.projectId] === 'failed' ? h('span', { className: 'slate-error' }, t('settings.checklistFailed')) : null,
                    h('button', { type: 'button', className: 'slate-secondary', disabled: status[project.projectId] === 'cleared', onClick: () => void clear(project) }, t('settings.checklistClear'))
                  )
                )
              )
            : null,
          h('p', { className: 'slate-hint' }, t('settings.checklistHint')),
          h(
            'div',
            { className: 'slate-inline' },
            h('button', { type: 'button', className: 'slate-text-button', 'data-slate-restore-hints': 'true', onClick: () => void restore() }, t('settings.checklistRestoreHints')),
            status.hints === 'restored' ? h('span', { className: 'slate-ok' }, t('settings.checklistHintsRestored')) : null,
            status.hints === 'failed' ? h('span', { className: 'slate-error' }, t('settings.checklistFailed')) : null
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
        // M10: reminder / board keys (§4.9.2), kept apart from the M4 keys in src/settings.js.
        const [rdraft, setRdraft] = React.useState(null);
        const [rinitial, setRinitial] = React.useState(null);
        // 0.2.x: rule learning keys (FR-38).
        const [ldraft, setLdraft] = React.useState(null);
        const [linitial, setLinitial] = React.useState(null);
        const [hostSettings, setHostSettings] = React.useState(() => feed.getState().snapshot?.settings || null);
        const [projects, setProjects] = React.useState(() => feed.getState().snapshot?.projects || []);
        const [learnSummary, setLearnSummary] = React.useState(() => feed.getState().snapshot?.learnSummary || null);
        const reduced = useDockReducedMotion();

        React.useEffect(() => (form?.subscribe ? form.subscribe(() => setSnapshot(form.getSnapshot())) : undefined), [form]);
        React.useEffect(() => {
          const sync = () => {
            const snap = feed.getState().snapshot;
            setCapabilities(snap?.capabilities || null);
            setHostSettings(snap?.settings || null);
            setProjects(Array.isArray(snap?.projects) ? snap.projects : []);
            setLearnSummary(snap?.learnSummary || null);
          };
          const unsubscribe = feed.subscribe(sync);
          sync();
          return unsubscribe;
        }, [feed]);
        React.useEffect(() => {
          if (snapshot?.status !== 'ready') return;
          const next = resolveSettings(snapshot.value);
          // Follow outside changes while nothing is being edited.
          setInitial((current) => {
            if (!current || !draft || JSON.stringify(draft) === JSON.stringify(current)) setDraft(next);
            return next;
          });
          const nextR = resolveRemindDraft(snapshot.value);
          setRinitial((current) => {
            if (!current || !rdraft || JSON.stringify(rdraft) === JSON.stringify(current)) setRdraft(nextR);
            return nextR;
          });
          const nextL = settingsResolveLearnDraft(snapshot.value);
          setLinitial((current) => {
            if (!current || !ldraft || JSON.stringify(ldraft) === JSON.stringify(current)) setLdraft(nextL);
            return nextL;
          });
        }, [snapshot]);

        // As in DSH-Mem0: the saved message goes away by itself.
        React.useEffect(() => {
          if (state.phase !== 'saved') return undefined;
          const timer = setTimeout(() => setState((current) => (current.phase === 'saved' ? { phase: 'idle', message: '' } : current)), 2600);
          return () => clearTimeout(timer);
        }, [state]);

        const header = h('div', null, h('h3', { className: 'slate-title' }, t('settings.title')), h('p', { className: 'slate-sub' }, t('settings.subtitle')));
        if (!form || !draft || !initial || !rdraft || !rinitial || !ldraft || !linitial) {
          return h('div', { className: 'slate-page', 'data-slate-settings': 'true', lang: locale }, header, h('p', { className: 'slate-sub' }, t('settings.loading')));
        }

        const writable = snapshot.writable !== false;
        const dirty = JSON.stringify(draft) !== JSON.stringify(initial) || remindSaveOps(rdraft, rinitial).length > 0 || settingsLearnSaveOps(ldraft, linitial).length > 0;
        const clearStatus = () => {
          setState({ phase: 'idle', message: '' });
          setResetState({ phase: 'idle', message: '' });
        };
        const set = (key) => (value) => {
          setDraft({ ...draft, [key]: value });
          clearStatus();
        };
        const setR = (next) => {
          setRdraft(next);
          clearStatus();
        };
        const setL = (next) => {
          setLdraft(next);
          clearStatus();
        };
        const discard = () => {
          setDraft(initial);
          setRdraft(rinitial);
          setLdraft(linitial);
          clearStatus();
        };

        const save = async () => {
          const baseOps = [...settingsSaveOps(draft, initial), ...remindSaveOps(rdraft, rinitial)];
          const ops = settingsDedupeOps([...baseOps, ...settingsLearnSaveOps(ldraft, linitial)]);
          if (!ops.length) return;
          setResetState({ phase: 'idle', message: '' });
          setState({ phase: 'saving', message: '' });
          try {
            const accepted = await form.mutate(ops, snapshot.revision);
            if (accepted) {
              setInitial({ ...draft });
              setRinitial(normalizeRemindDraft(rdraft));
              setLinitial({ ...ldraft });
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
          try {
            const accepted = await form.mutate(settingsDedupeOps([...settingsResetOps(), ...remindResetOps(), ...settingsLearnResetOps()]), snapshot.revision);
            if (accepted) {
              setDraft({ ...DEFAULT_SETTINGS });
              setInitial({ ...DEFAULT_SETTINGS });
              setRdraft(remindDefaultDraft());
              setRinitial(remindDefaultDraft());
              setLdraft({ ...SETTINGS_LEARN_DEFAULTS });
              setLinitial({ ...SETTINGS_LEARN_DEFAULTS });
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
          // Card order (§4.9.2 + FR-38): remind → rule learning → board → refresh → status bar → works with.
          h(SlateRemindCard, { t, rdraft, setR, writable, reduced, hasRelay: caps.strataLines === true, envLevel: remindSnapshotEnvLevel(hostSettings), notLoaded: known && caps.remind === false }),
          h(SlateLearnCard, { t, locale, ctx, ldraft, setL, writable, hostSettings, caps, learnSummary, callRpc, api, openSession }),
          h(SlateBoardCard, { t, rdraft, setR, writable, projects, callRpc }),
          h(
            'section',
            { className: 'slate-card', 'data-slate-refresh': 'true' },
            h('h4', { className: 'slate-card-title' }, t('settings.card.refresh')),
            h(SlateSegments, {
              label: t('settings.refreshSeconds'),
              value: draft.refreshSeconds,
              choices: SETTINGS_REFRESH_CHOICES,
              labelOf: (choice) => t(`settings.refresh.${choice}`),
              onChange: set('refreshSeconds'),
              disabled: !writable,
            }),
            h('p', { className: 'slate-hint' }, t('settings.refreshHint')),
            h(SlateSegments, {
              label: t('settings.recentDoneHours'),
              value: draft.recentDoneHours,
              choices: SETTINGS_RECENT_CHOICES,
              labelOf: (choice) => t(`settings.recent.${choice}`),
              onChange: set('recentDoneHours'),
              disabled: !writable,
            })
          ),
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
