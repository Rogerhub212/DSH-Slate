window.__ModuleLoader__.load({
  id: "@lightcheng/dsh-slate",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    const STYLE_CSS = "/* DSH-Slate 0.2.0 — right sidebar \"Projects\" tab (SPEC §4.1–§4.7). M3-owned.\n   Host variable names as DSH 0.2.2-rc.5 defines them (same as DSH-Strata / DSH-Mem0):\n   --dsw-alias-state-error-primary, --dsw-alias-state-warn-primary, --dsw-alias-label-dimmed.\n   verify.mjs rejects any --dsw-* name the host does not define.\n   Graphite only: DSH host tokens with grey fallbacks. No green, no blue (gate X5),\n   no forced mid-word breaks (X6), no progress bars (X7) except the checklist's\n   2px `.slate-ck-bar` in the project card (SPEC §2.12.3, §4.1). Red / yellow only through\n   --dsw-alias-state-error-primary / --dsw-alias-state-warn-primary. */\n\n.slate-root {\n  box-sizing: border-box;\n  display: flex;\n  flex-direction: column;\n  height: 100%;\n  min-height: 0;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, \"PingFang SC\", sans-serif);\n  font-size: 14px;\n  line-height: 1.45;\n  overflow-wrap: anywhere;\n  word-break: normal;\n}\n\n.slate-root *,\n.slate-root *::before,\n.slate-root *::after {\n  box-sizing: border-box;\n}\n\n.slate-root button {\n  font-family: inherit;\n}\n\n.slate-root :focus-visible {\n  outline: 2px solid var(--dsw-alias-border-l3, #9a9a9a);\n  outline-offset: -2px;\n}\n\n/* ---------------------------------------------------------------- header (32px) */\n\n.sl-head {\n  height: 32px;\n  flex: none;\n  padding: 0 10px 0 12px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-seg {\n  display: inline-flex;\n  align-items: center;\n  flex: none;\n  padding: 2px;\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-seg-btn {\n  border: 0;\n  background: transparent;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-size: 12px;\n  line-height: 18px;\n  padding: 0 9px;\n  border-radius: 5px;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-seg-btn:hover {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-seg-btn[data-active=\"true\"] {\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 500;\n  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);\n}\n\n.sl-head-right {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  min-width: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-updated {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-updated[data-error=\"true\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-refresh-btn {\n  width: 22px;\n  height: 22px;\n  flex: none;\n  border: 0;\n  padding: 0;\n  background: transparent;\n  border-radius: 5px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  display: grid;\n  place-items: center;\n}\n\n.sl-refresh-btn:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n@keyframes sl-spin {\n  to {\n    transform: rotate(360deg);\n  }\n}\n\n.sl-refresh-btn[aria-busy=\"true\"] svg {\n  animation: sl-spin 0.7s linear infinite;\n}\n\n/* ---------------------------------------------------------------- body */\n\n.sl-body {\n  flex: 1;\n  min-height: 0;\n  overflow-x: hidden;\n  overflow-y: auto;\n  display: flex;\n  flex-direction: column;\n}\n\n.sl-view {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n}\n\n.sl-empty {\n  padding: 18px 12px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ---------------------------------------------------------------- inputs and buttons */\n\n.sl-input,\n.sl-textarea {\n  width: 100%;\n  min-width: 0;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 5px 8px;\n  font: inherit;\n  font-size: 13px;\n  outline: none;\n}\n\n.sl-textarea {\n  resize: vertical;\n  min-height: 72px;\n  line-height: 1.5;\n}\n\n.sl-input:focus,\n.sl-textarea:focus {\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-input::placeholder,\n.sl-textarea::placeholder {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-inline-error {\n  margin-top: 4px;\n  font-size: 12px;\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n/* ---------------------------------------------------------------- buttons */\n\n.sl-btn-sm {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  border-radius: 6px;\n  padding: 2px 9px;\n  font-size: 12px;\n  line-height: 18px;\n  cursor: pointer;\n  white-space: nowrap;\n  flex: none;\n}\n\n.sl-btn-sm:hover:not(:disabled) {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-btn-sm.is-primary {\n  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, #1f1f1f));\n  border-color: transparent;\n  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #ffffff));\n}\n\n.sl-btn-sm.is-primary:hover:not(:disabled) {\n  background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, #1f1f1f)));\n  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #ffffff));\n}\n\n.sl-btn-sm:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sl-text-btn {\n  border: 0;\n  background: transparent;\n  padding: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  text-decoration: underline;\n  text-underline-offset: 2px;\n  cursor: pointer;\n  flex: none;\n  white-space: nowrap;\n}\n\n.sl-text-btn:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* ---------------------------------------------------------------- sections */\n\n.sl-sec {\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-sec:last-child {\n  border-bottom: 0;\n}\n\n.sl-sec-head {\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 8px 12px 4px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  text-align: left;\n}\n\n.sl-sec-head.is-toggle {\n  cursor: pointer;\n}\n\n.sl-sec-head.is-toggle:hover {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-chev {\n  font-size: 10px;\n}\n\n.sl-more-rows {\n  display: block;\n  width: 100%;\n  border: 0;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: transparent;\n  padding: 7px 12px;\n  text-align: left;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n}\n\n.sl-more-rows:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n/* ---------------------------------------------------------------- session row (2 lines, 54px) */\n\n.sl-row-wrap {\n  position: relative;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  border-left: 2px solid transparent;\n  min-width: 0;\n}\n\n.sl-sec-head + .sl-row-wrap {\n  border-top: 0;\n}\n\n.sl-row-wrap[data-attention=\"error\"] {\n  border-left-color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-row-wrap[data-attention=\"warning\"] {\n  border-left-color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n.sl-row {\n  height: 54px;\n  padding: 7px 12px 7px 10px;\n  display: flex;\n  flex-direction: column;\n  justify-content: center;\n  gap: 2px;\n  cursor: pointer;\n  min-width: 0;\n  overflow: hidden;\n}\n\n.sl-row:hover,\n.sl-row[aria-expanded=\"true\"] {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-line1 {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  height: 20px;\n  min-width: 0;\n}\n\n.sl-glyph {\n  width: 14px;\n  flex: none;\n  text-align: center;\n  font-size: 12px;\n  line-height: 1;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-glyph[data-s=\"error\"],\n.sl-glyph[data-s=\"failing\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-glyph[data-s=\"approval\"],\n.sl-glyph[data-s=\"question\"],\n.sl-glyph[data-s=\"interrupted\"] {\n  color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n.sl-glyph[data-s=\"done\"] {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-glyph[data-s=\"idle\"] {\n  color: var(--dsw-alias-label-dimmed, #b5b5b5);\n}\n\n.sl-proj-prefix {\n  flex: 0 1 auto;\n  max-width: 34%;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-title {\n  flex: 1 1 0;\n  min-width: 48px;\n  font-size: 14px;\n  line-height: 20px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-branch {\n  flex: 0 1 auto;\n  max-width: 28%;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ratio {\n  flex: none;\n  font-size: 12px;\n  font-weight: 500;\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-ratio[data-tone=\"warning\"] {\n  color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n.sl-ratio[data-tone=\"error\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-time {\n  flex: none;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-line2 {\n  height: 18px;\n  line-height: 18px;\n  padding-left: 20px;\n  padding-right: 22px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-line2[data-empty=\"true\"] {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ⋯ overflow button: visible on hover / keyboard focus */\n.sl-more-btn {\n  position: absolute;\n  right: 8px;\n  top: 28px;\n  width: 24px;\n  height: 20px;\n  border: 0;\n  padding: 0;\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  line-height: 1;\n  opacity: 0;\n  transition: opacity 0.12s;\n}\n\n.sl-row-wrap:hover .sl-more-btn,\n.sl-row-wrap:focus-within .sl-more-btn,\n.sl-more-btn[aria-expanded=\"true\"] {\n  opacity: 1;\n}\n\n.sl-more-btn:hover {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-menu {\n  position: absolute;\n  right: 8px;\n  top: 50px;\n  z-index: 40;\n  min-width: 128px;\n  max-width: calc(100% - 16px);\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);\n  padding: 4px;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n\n.sl-menu-item {\n  border: 0;\n  background: transparent;\n  padding: 5px 8px;\n  border-radius: 5px;\n  text-align: left;\n  font-size: 12px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-menu-item:hover:not(:disabled) {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-menu-item:disabled {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: default;\n}\n\n.sl-row-notice {\n  padding: 0 12px 7px 30px;\n  font-size: 12px;\n  color: var(--dsw-alias-state-warn-primary, #c98a1b);\n}\n\n/* ---------------------------------------------------------------- expanded detail (≤320px) */\n\n.sl-detail {\n  max-height: 320px;\n  overflow-y: auto;\n  overflow-x: hidden;\n  padding: 8px 12px 10px 30px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  font-size: 12px;\n  min-width: 0;\n}\n\n.sl-detail-block {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.sl-detail-label {\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-detail-note {\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ev {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n}\n\n.sl-ev-row {\n  display: flex;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-ev-text {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ev-text[data-s=\"failed\"] {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-ev-text[data-s=\"passed\"] .sl-ev-mark {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-output {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n}\n\n.sl-output-box {\n  margin: 4px 0 0;\n  max-height: 240px;\n  overflow: auto;\n  padding: 8px 10px;\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  font-family: \"SF Mono\", ui-monospace, Menlo, Consolas, monospace;\n  font-size: 11.5px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n}\n\n.sl-output-bar {\n  display: flex;\n  justify-content: flex-end;\n  align-items: baseline;\n  gap: 10px;\n  margin-top: 4px;\n  min-width: 0;\n}\n\n.sl-output-bar.is-left {\n  justify-content: flex-start;\n}\n\n.sl-output-trunc {\n  margin-right: auto;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-path-list,\n.sl-plain-list {\n  margin: 0;\n  padding: 0;\n  list-style: none;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  min-width: 0;\n}\n\n.sl-path-list li,\n.sl-plain-list li {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-path-list li {\n  font-family: \"SF Mono\", ui-monospace, Menlo, Consolas, monospace;\n  font-size: 11.5px;\n}\n\n.sl-todo {\n  display: flex;\n  gap: 8px;\n}\n\n.sl-todo-status {\n  flex: none;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-todo[data-status=\"in_progress\"] .sl-todo-status {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-todo-text {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-todo[data-status=\"completed\"] .sl-todo-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-detail-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n  padding-top: 2px;\n}\n\n.sl-dispatch-box {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n}\n\n/* ---------------------------------------------------------------- project background (Phase 2) */\n\n.sl-bg-body {\n  padding: 2px 12px 10px;\n  font-size: 12px;\n  line-height: 1.6;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: pre-line;\n}\n\n.sl-bg-src {\n  margin-top: 6px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ---------------------------------------------------------------- tab title */\n\n.sl-tab-title {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  line-height: 1;\n}\n\n.sl-tab-icon {\n  width: 16px;\n  height: 16px;\n  flex: none;\n  display: block;\n  object-fit: contain;\n}\n\n.sl-tab-icon-dark {\n  display: none;\n}\n\nbody[data-ds-dark-theme] .sl-tab-icon-light {\n  display: none;\n}\n\nbody[data-ds-dark-theme] .sl-tab-icon-dark {\n  display: block;\n}\n\n/* ---------------------------------------------------------------- M9: monitoring desk P4 (§4.2.1, §4.3) */\n\n/* Session row with the reminder line: 2 lines + 1 = 74px ±1 (X15). */\n.sl-row[data-remind=\"true\"] {\n  height: 74px;\n}\n\n.sl-remind {\n  height: 18px;\n  line-height: 18px;\n  padding-left: 20px;\n  padding-right: 22px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-remind {\n  display: flex;\n  min-width: 0;\n}\n\n.sl-remind-pre,\n.sl-remind-kind,\n.sl-remind-arrow {\n  flex: none;\n  white-space: pre;\n}\n\n.sl-remind-resp {\n  flex: 1 1 0;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-remind-kind {\n  font-weight: 500;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-remind-resp[data-tone=\"escalated\"] {\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-up {\n  flex: none;\n  font-size: 12px;\n  font-weight: 700;\n  line-height: 1;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-row-wrap[data-attention=\"escalated\"] {\n  border-left-color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-visually-hidden {\n  position: absolute;\n  width: 1px;\n  height: 1px;\n  overflow: hidden;\n  clip: rect(0 0 0 0);\n  white-space: nowrap;\n}\n\n/* ① away summary banner (data from M11) */\n.sl-away {\n  margin: 8px 10px 2px;\n  padding: 8px 8px 8px 10px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  gap: 8px;\n  align-items: flex-start;\n  min-width: 0;\n}\n\n.sl-away-main {\n  flex: 1;\n  min-width: 0;\n}\n\n.sl-away-title {\n  font-size: 13px;\n  font-weight: 500;\n  line-height: 18px;\n}\n\n.sl-away-sum {\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-away-num {\n  font-variant-numeric: tabular-nums;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-away-err,\n.sl-away-err .sl-away-num {\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n}\n\n.sl-away-x {\n  flex: none;\n  width: 22px;\n  height: 22px;\n  border: 0;\n  border-radius: 5px;\n  background: transparent;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  font-size: 13px;\n  line-height: 1;\n}\n\n.sl-away-x:hover {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* ② project card */\n.sl-pcard {\n  padding: 10px 12px 8px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-pc-top {\n  display: flex;\n  align-items: baseline;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-pc-name {\n  flex: 0 1 auto;\n  min-width: 0;\n  font-size: 14px;\n  font-weight: 600;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-pc-meta {\n  flex: 1 1 0;\n  min-width: 0;\n  display: flex;\n  overflow: hidden;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-pc-branch {\n  flex: 0 1 auto;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.sl-pc-sep,\n.sl-pc-count {\n  flex: none;\n}\n\n.sl-pc-sep {\n  white-space: pre;\n}\n\n.sl-ck-prog {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin-top: 6px;\n  font-size: 12px;\n  min-width: 0;\n}\n\n.sl-ck-count {\n  flex: none;\n  font-weight: 600;\n  font-variant-numeric: tabular-nums;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* The only bar allowed in the plugin (X7 whitelist): 2px, checkbox counts only. */\n.slate-ck-bar {\n  flex: 1 1 0;\n  min-width: 40px;\n  height: 2px;\n  border-radius: 1px;\n  background: var(--dsw-alias-border-l2, #dcdcdc);\n  overflow: hidden;\n}\n\n.slate-ck-bar > i {\n  display: block;\n  height: 100%;\n  border-radius: 1px;\n  background: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ck-file {\n  flex: 0 1 auto;\n  min-width: 0;\n  max-width: 96px;\n  font-family: \"SF Mono\", ui-monospace, Menlo, monospace;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ck-prog .sl-text-btn {\n  flex: none;\n}\n\n.sl-ck-list {\n  list-style: none;\n  margin: 6px -6px 0;\n  padding: 0;\n  min-width: 0;\n}\n\n.sl-ck-list.is-all {\n  max-height: 300px;\n  overflow-y: auto;\n}\n\n.sl-ck-item {\n  position: relative;\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-height: 26px;\n  padding: 3px 6px;\n  border-radius: 6px;\n  font-size: 13px;\n  line-height: 18px;\n  min-width: 0;\n}\n\n.sl-ck-item:hover,\n.sl-ck-item:focus-within,\n.sl-ck-item.is-next {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ck-box {\n  flex: none;\n  width: 12px;\n  height: 12px;\n  border-radius: 3px;\n  border: 1px solid var(--dsw-alias-label-tertiary, #8a8a8a);\n  display: grid;\n  place-items: center;\n}\n\n.sl-ck-box svg {\n  width: 9px;\n  height: 9px;\n}\n\n.sl-ck-item[data-done=\"true\"] .sl-ck-box {\n  background: var(--dsw-alias-label-tertiary, #8a8a8a);\n  border-color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  color: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.sl-ck-item.is-next .sl-ck-box {\n  border: 1.5px solid var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ck-text {\n  flex: 1 1 0;\n  min-width: 0;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ck-item[data-done=\"true\"] .sl-ck-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ck-item.is-next .sl-ck-text {\n  font-weight: 600;\n}\n\n.sl-ck-tag {\n  flex: none;\n  font-size: 11px;\n  line-height: 16px;\n  padding: 0 5px;\n  border-radius: 4px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: nowrap;\n}\n\n.sl-ck-tag.is-solid {\n  background: var(--dsw-alias-label-primary, #1f1f1f);\n  border-color: transparent;\n  color: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.sl-ck-acts {\n  position: absolute;\n  right: 4px;\n  top: 50%;\n  transform: translateY(-50%);\n  display: flex;\n  gap: 4px;\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 0.12s;\n}\n\n.sl-ck-item:hover .sl-ck-acts,\n.sl-ck-item:focus-within .sl-ck-acts {\n  opacity: 1;\n  pointer-events: auto;\n}\n\n.sl-ck-go,\n.sl-ck-edit {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 0 8px;\n  font-size: 12px;\n  line-height: 20px;\n  white-space: nowrap;\n  cursor: pointer;\n}\n\n.sl-ck-go:hover,\n.sl-ck-edit:hover {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n}\n\n.sl-ck-gap-li {\n  list-style: none;\n}\n\n.sl-ck-gap {\n  display: block;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 2px 6px;\n  text-align: left;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n}\n\n.sl-ck-gap:hover {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ck-dispatch {\n  list-style: none;\n  margin: 2px 0 6px 20px;\n  padding: 8px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.sl-ck-dispatch-label {\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ck-dispatch-actions,\n.sl-ck-source-actions {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  align-items: center;\n}\n\n.sl-ck-source {\n  margin-top: 6px;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.sl-ck-note {\n  list-style: none;\n  margin-top: 4px;\n  padding: 0 6px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n/* checklist hint: one faint line with inline text buttons (§2.12.5) */\n.sl-ck-hint-wrap {\n  margin-top: 6px;\n  min-width: 0;\n}\n\n.sl-ck-hint {\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ck-hint .sl-code {\n  font-family: \"SF Mono\", ui-monospace, Menlo, monospace;\n  font-size: 11px;\n}\n\n.sl-ck-hint-btn {\n  border: 0;\n  padding: 0;\n  background: transparent;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  text-decoration: underline;\n  text-decoration-color: var(--dsw-alias-border-l3, #9a9a9a);\n  text-underline-offset: 2px;\n  cursor: pointer;\n}\n\n.sl-ck-hint-btn:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ck-hint-btn:disabled {\n  cursor: default;\n  text-decoration: none;\n  color: var(--dsw-alias-label-dimmed, #b5b5b5);\n}\n\n.sl-ck-hint-dot {\n  margin: 0 5px;\n  color: var(--dsw-alias-label-dimmed, #b5b5b5);\n}\n\n/* project background line (Phase 2) */\n.sl-pc-bg {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  width: 100%;\n  margin-top: 8px;\n  padding: 5px 0 0;\n  border: 0;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: transparent;\n  font-size: 12px;\n  text-align: left;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-pc-bg-k,\n.sl-pc-bg-src {\n  flex: none;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-pc-bg-src {\n  font-size: 11px;\n}\n\n.sl-pc-bg-v {\n  flex: 1 1 0;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-pc-bg-wrap .sl-bg-body {\n  padding: 4px 0 2px;\n}\n\n/* ③ needs you: chips */\n.sl-need {\n  padding-bottom: 8px;\n}\n\n.sl-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 5px;\n  padding: 0 12px;\n  min-width: 0;\n}\n\n.sl-chip {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  max-width: 100%;\n  min-width: 0;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 1px 8px 1px 6px;\n  font-size: 12px;\n  line-height: 20px;\n  white-space: nowrap;\n  cursor: pointer;\n}\n\n.sl-chip:hover,\n.sl-chip[aria-expanded=\"true\"] {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-chip .sl-glyph {\n  width: 12px;\n}\n\n.sl-chip-t {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.sl-chip-open {\n  margin-top: 8px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-chip-open .sl-row-wrap {\n  border-top: 0;\n}\n\n/* ③ inbox: in-place actions under the open \"Needs you\" row (§4.2.4, M11). Grey only. */\n.sl-inbox {\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  padding: 6px 12px 8px 30px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ib-block {\n  min-width: 0;\n}\n\n/* 0.2.1: the escalated block uses the reminder log's three layers (.sl-rl-st, .sl-rl-hint). */\n.sl-ib-block[data-inbox=\"escalated\"] {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.sl-ib-l1 {\n  font-size: 13px;\n  line-height: 20px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-l1 .sl-ib-kind {\n  font-weight: 600;\n  margin-right: 6px;\n}\n\n.sl-ib-label {\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n  font-weight: 500;\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-text {\n  line-height: 18px;\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-kind {\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n  font-weight: 500;\n}\n\n.sl-ib-count {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ib-reason {\n  margin: 2px 0 0;\n  font-family: \"SF Mono\", ui-monospace, Menlo, Consolas, monospace;\n  font-size: 12px;\n  line-height: 18px;\n  max-height: 54px;\n  overflow: hidden;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-ib-reason.is-open {\n  max-height: 240px;\n  overflow: auto;\n}\n\n.sl-ib-q {\n  margin: 0 0 6px;\n  padding: 0;\n  border: 0;\n  min-width: 0;\n}\n\n.sl-ib-qt {\n  padding: 0;\n  margin-bottom: 4px;\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n  overflow-wrap: anywhere;\n}\n\n.sl-ib-qh {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-ib-opts {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.sl-ib-opt {\n  font: inherit;\n  font-size: 12px;\n  line-height: 20px;\n  padding: 0 8px;\n  max-width: 100%;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-ib-opt:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n}\n\n.sl-ib-opt[aria-checked=\"true\"] {\n  border-color: var(--dsw-alias-label-primary, #1a1a1a);\n  background: var(--dsw-alias-bg-layer-2, #f4f4f4);\n  color: var(--dsw-alias-label-primary, #1a1a1a);\n}\n\n.sl-ib-check {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  max-width: 100%;\n  cursor: pointer;\n}\n\n.sl-ib-check input {\n  accent-color: var(--dsw-alias-label-primary, #1a1a1a);\n  margin: 0;\n}\n\n.sl-ib-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.sl-ib-note {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* ⑤ reminder log */\n.sl-sec-right {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-sec-sub {\n  font-weight: 400;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n/* 0.2.1 (user 2026-12-04, third mock-up): three layers.\n   1 = kind + subject (13px; kind 600 label-primary, subject label-secondary);\n   2 = status tag + one sentence (12px; tag 500, 「要你看」 600);\n   3 = how it goes away, session · times (11px, label-tertiary).\n   Order: for you → waiting for the model → 「已处理 N」 → done (compact, grey, no opacity). */\n.sl-rl {\n  position: relative;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-sec-head + .sl-rl,\n.sl-rl-div + .sl-rl,\n.sl-rl-group + .sl-rl {\n  border-top: 0;\n}\n\n/* handed to you: the escalation rail of the session row ([data-attention=\"escalated\"]), inset so nothing shifts */\n.sl-rl[data-status=\"handed\"] {\n  box-shadow: inset 2px 0 0 var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rl-main {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 10px 12px 0;\n  text-align: left;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-rl-main:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-rl-l1 {\n  display: flex;\n  align-items: baseline;\n  gap: 8px;\n  min-width: 0;\n  font-size: 13px;\n  line-height: 20px;\n}\n\n.sl-rl-kind {\n  flex: none;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  white-space: nowrap;\n}\n\n.sl-rl-subj {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl-st {\n  display: block;\n  font-size: 12px;\n  line-height: 20px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl-st > .sl-tag {\n  margin-right: 6px;\n}\n\n.sl-rl-lead {\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-tag {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  height: 20px;\n  padding: 0 7px;\n  border: 1px solid transparent;\n  border-radius: 5px;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 18px;\n  white-space: nowrap;\n  vertical-align: top;\n}\n\n.sl-tag-ic {\n  font-size: 11px;\n  line-height: 1;\n}\n\n.sl-tag svg {\n  flex: none;\n}\n\n/* strongest: filled, the same fill / foreground as .sl-btn-sm.is-primary */\n.sl-tag[data-tone=\"handed\"] {\n  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary, #1f1f1f));\n  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-layer-1, #ffffff));\n  font-weight: 600;\n}\n\n/* middle: outlined */\n.sl-tag[data-tone=\"waiting\"] {\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n/* weakest: no box, icon + grey text */\n.sl-tag[data-tone=\"handled\"] {\n  padding: 0;\n  font-weight: 400;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-variant-numeric: tabular-nums;\n}\n\n/* commands: a monospace chip; the host's markdown code family, else a system stack.\n   Scoped: the checklist hint keeps its own plain .sl-code. */\n.sl-rl .sl-code,\n.sl-ib-block .sl-code {\n  display: inline-block;\n  max-width: 100%;\n  vertical-align: top;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, \"SF Mono\", Menlo, Consolas, monospace);\n  font-size: 11px;\n  line-height: 16px;\n  padding: 1px 5px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  border-radius: 4px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rl-cmd {\n  display: block;\n  min-width: 0;\n  line-height: 0;\n}\n\n/* file names: base name shown, full path in the title; the dotted underline says \"hover me\" */\n.sl-file {\n  text-decoration: underline dotted var(--dsw-alias-border-l3, #9a9a9a);\n  text-underline-offset: 3px;\n}\n\n.sl-rl-hint {\n  display: block;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  min-height: 24px;\n  padding: 4px 12px 10px;\n  min-width: 0;\n}\n\n.sl-rl-meta {\n  display: flex;\n  min-width: 0;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-rl-who {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n.sl-rl-times {\n  flex: none;\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-rl-acts {\n  flex: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.sl-rl-more {\n  border: 0;\n  border-radius: 4px;\n  background: transparent;\n  padding: 0 4px;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-rl-more:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl-err {\n  padding: 0 12px 8px;\n}\n\n/* 「已处理 N」: after every open problem; its rows compact and grey */\n.sl-rl-group {\n  position: relative;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  padding: 10px 12px 0;\n  font-size: 11px;\n  line-height: 16px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-main {\n  padding-top: 6px;\n  gap: 0;\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-kind {\n  font-weight: 500;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-subj {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-foot {\n  padding-top: 0;\n  padding-bottom: 6px;\n}\n\n.sl-rl[data-done=\"true\"] .sl-rl-st {\n  line-height: 18px;\n}\n\n.sl-rl[data-done=\"true\"] .sl-tag {\n  height: 18px;\n}\n\n/* details: a light inset block, 12px between reminders */\n.sl-rl-each {\n  list-style: none;\n  margin: 0 12px 10px;\n  padding: 10px;\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n}\n\n.sl-rl-one {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n  font-size: 12px;\n  line-height: 18px;\n}\n\n.sl-rl-one-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-rl-one-resp {\n  flex: none;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n/* 0.2.3 「查看输出」 on the 「第 N 次」 line: the line's 11px, not the detail's 12px */\n.sl-rl-one-head .sl-text-btn {\n  font-size: 11px;\n  line-height: 16px;\n}\n\n.sl-rl-one-sum {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow-wrap: anywhere;\n}\n\n.sl-rl-each .sl-code {\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  vertical-align: -3px;\n}\n\n.sl-rl-one.is-end {\n  padding-top: 10px;\n  border-top: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n}\n\n.sl-rl-off {\n  padding: 4px 12px 10px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl-div {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 6px 12px 2px;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rl-div::before,\n.sl-rl-div::after {\n  content: \"\";\n  flex: 1;\n  height: 1px;\n  background: var(--dsw-alias-border-l1, #ececec);\n}\n\n/* ⑥ recently done: one line */\n.sl-done-line {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 8px 12px;\n  text-align: left;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-done-line:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-done-n {\n  flex: none;\n  font-weight: 500;\n}\n\n.sl-done-titles {\n  flex: 1 1 0;\n  min-width: 0;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n/* ---------------------------------------------------------------- reduced motion */\n\n@media (prefers-reduced-motion: reduce) {\n  .sl-refresh-btn[aria-busy=\"true\"] svg {\n    animation: none;\n  }\n\n  .sl-more-btn,\n  .sl-ck-acts {\n    transition: none;\n  }\n}\n\n/* ---------------------------------------------------------------- 0.2.2: failing / error rows\n   (NOTES 「知道了」「在原会话修复」, user 2026-12-05). Red only on the state tag text. */\n\n.sl-fail {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.sl-tag[data-tone=\"fail\"] {\n  border-color: var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-state-error-primary, #d23c3c);\n  font-family: var(--dsw-font-markdown-code-font-family, ui-monospace, \"SF Mono\", Menlo, Consolas, monospace);\n  font-weight: 400;\n}\n\n.sl-rl-when {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  font-variant-numeric: tabular-nums;\n}\n\n/* the whole command / error text, wrapped, at most 3 lines */\n.sl-ib-block .sl-code.is-wrap {\n  display: -webkit-box;\n  -webkit-box-orient: vertical;\n  -webkit-line-clamp: 3;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  text-overflow: clip;\n  font-size: 12px;\n  line-height: 18px;\n  padding: 2px 6px;\n}\n\n.sl-fix {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n}\n\n.sl-fix-note {\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-fix-more {\n  position: relative;\n  display: inline-flex;\n}\n\n.sl-fix-menu {\n  top: 26px;\n  right: auto;\n  left: 0;\n}\n\n/* hover preview of 在原会话修复 / 处理: the text that is sent, as is */\n.sl-fix-preview {\n  position: absolute;\n  top: 30px;\n  left: 0;\n  right: 0;\n  z-index: 40;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);\n  padding: 8px 10px 10px;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-fix-preview-head b {\n  font-weight: 600;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.sl-fix-preview-text {\n  margin: 6px 0 0;\n  max-height: 240px;\n  overflow: auto;\n  padding: 8px;\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  font: inherit;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n}\n\n/* the row under an open chip opens its session: 「打开 ↗」 in place of the time on hover */\n.sl-open-hint {\n  display: none;\n  flex: none;\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  white-space: nowrap;\n}\n\n.sl-row[data-opens=\"session\"]:hover .sl-open-hint,\n.sl-row[data-opens=\"session\"]:focus-visible .sl-open-hint {\n  display: inline;\n}\n\n.sl-row[data-opens=\"session\"]:hover .sl-time,\n.sl-row[data-opens=\"session\"]:focus-visible .sl-time {\n  display: none;\n}\n\n.sl-row[data-opens=\"session\"]:hover .sl-title {\n  text-decoration: underline;\n  text-underline-offset: 3px;\n}\n\n/* 「已处理 N」: acknowledged failing / error, grey, until the session's next turn */\n.sl-acked {\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  padding: 6px 0 4px;\n}\n\n.sl-acked .sl-rl-group {\n  padding: 0 12px 2px;\n}\n\n.sl-acked-row {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  width: 100%;\n  border: 0;\n  background: transparent;\n  padding: 4px 12px;\n  text-align: left;\n  font: inherit;\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-acked-row:hover {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-acked[data-variant=\"row\"] .sl-acked-row {\n  min-height: 46px;\n  justify-content: center;\n}\n\n.sl-acked-l1 {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n  font-size: 13px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-acked-l1 .sl-glyph {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-acked-t {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-acked-tag {\n  flex: none;\n  font-size: 12px;\n  white-space: nowrap;\n  font-variant-numeric: tabular-nums;\n}\n\n.sl-acked-l2 {\n  padding-left: 20px;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-detail-line {\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n/* ---------------------------------------------------------------- 0.2.x: project mode, rules, feedback & rule learning (FR-33, FR-36, FR-38) */\n\n.sl-mode-btn {\n  flex: none;\n  margin-left: auto;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  padding: 0 6px;\n  font-size: 11px;\n  line-height: 18px;\n  white-space: nowrap;\n  cursor: pointer;\n}\n\n.sl-mode-btn:hover,\n.sl-mode-btn[aria-expanded=\"true\"] {\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-mode-picker {\n  margin-top: 6px;\n  padding: 6px 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  min-width: 0;\n}\n\n.sl-mode-opts {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n}\n\n.sl-mode-opt {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  padding: 1px 8px;\n  font-size: 12px;\n  line-height: 18px;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-mode-opt:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-mode-opt[aria-pressed=\"true\"] {\n  border-color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 500;\n}\n\n.sl-mode-opt:disabled {\n  opacity: 0.55;\n  cursor: default;\n}\n\n.sl-mode-hint {\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rules-wrap {\n  margin-top: 8px;\n  padding-top: 5px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-rules-bar {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  width: 100%;\n  border: 0;\n  padding: 0;\n  background: transparent;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  text-align: left;\n  cursor: pointer;\n  min-width: 0;\n}\n\n.sl-rules-bar:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rules-label {\n  flex: none;\n}\n\n.sl-rules-badge {\n  flex: none;\n  font-size: 11px;\n  line-height: 16px;\n  padding: 0 5px;\n  border-radius: 4px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  white-space: nowrap;\n}\n\n.sl-rules-bar .sl-chev {\n  margin-left: auto;\n}\n\n.sl-rules-warn {\n  margin-top: 4px;\n  font-size: 11px;\n  line-height: 16px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rules-drawer {\n  margin-top: 6px;\n  padding: 8px;\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-rules-sec {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.sl-rules-sec-title {\n  font-size: 11px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-rules-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 12px;\n  line-height: 18px;\n  min-width: 0;\n}\n\n.sl-rules-row.is-disabled .sl-rules-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  text-decoration: line-through;\n}\n\n.sl-rules-text {\n  flex: 1 1 0;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-rules-acts {\n  flex: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.sl-rules-tag {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.sl-rl-wrong {\n  border: 0;\n  border-radius: 4px;\n  background: transparent;\n  padding: 0 4px;\n  font-size: 11px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-rl-wrong:hover,\n.sl-rl-wrong[aria-expanded=\"true\"] {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-wrong-box {\n  margin: 0 12px 10px;\n  padding: 8px 10px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 7px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n  min-width: 0;\n}\n\n.sl-wrong-head {\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-wrong-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n}\n\n.sl-wrong-chip {\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 5px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  padding: 1px 7px;\n  font-size: 11px;\n  line-height: 18px;\n  cursor: pointer;\n  max-width: 100%;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-wrong-chip:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-wrong-chip[aria-pressed=\"true\"] {\n  border-color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 500;\n}\n\n.sl-wrong-note {\n  font-size: 12px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.sl-quick-rules {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding-top: 4px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  min-width: 0;\n}\n\n.sl-quick-title {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.sl-quick-list {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.sl-quick-btn {\n  display: block;\n  width: 100%;\n  text-align: left;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 6px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 4px 8px;\n  font-size: 12px;\n  line-height: 18px;\n  cursor: pointer;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.sl-quick-btn:hover:not(:disabled) {\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  border-color: var(--dsw-alias-border-l3, #9a9a9a);\n}\n\n.sl-quick-btn[data-applied=\"true\"],\n.sl-quick-btn:disabled {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: default;\n}\n\n.sl-wrong-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.sl-wrong-status {\n  font-size: 11px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n/* Settings page: Rule learning card (FR-38, graphite only) */\n\n.slate-learn-meta {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  min-width: 0;\n}\n\n.slate-learn-line {\n  display: flex;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 12px;\n  font-size: 12px;\n  min-width: 0;\n}\n\n.slate-learn-val {\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.slate-learn-actions {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 10px;\n}\n\n.slate-learn-head-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.slate-learn-list {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  min-width: 0;\n}\n\n.slate-learn-item {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 10px;\n  font-size: 12px;\n  line-height: 18px;\n  min-width: 0;\n}\n\n.slate-learn-item-main {\n  flex: 1 1 0;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n}\n\n.slate-learn-item-meta {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-learn-item.is-disabled .slate-learn-item-text {\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  text-decoration: line-through;\n}\n\n.slate-learn-item-text {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  line-height: 18px;\n}\n\n.slate-learn-item-reason {\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-learn-detail-btn {\n  padding: 0;\n  border: 0;\n  background: transparent;\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  cursor: pointer;\n}\n\n.slate-learn-detail-btn:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-tech-detail {\n  margin-top: 2px;\n  padding: 4px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  font-size: 11px;\n  line-height: 16px;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  word-break: break-word;\n}\n\n.slate-learn-item-acts {\n  flex: none;\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n}\n\n.slate-learn-tag {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n  white-space: nowrap;\n}\n\n.slate-learn-bugs {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding-top: 6px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n/* Phase 2: 3-state decision model selector box (host CSS tokens only, X5/M5 compliant) */\n.slate-learn-model-box {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 12px;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  min-width: 0;\n}\n\n.slate-learn-model-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.slate-learn-pill {\n  font-size: 11px;\n  line-height: 16px;\n  padding: 2px 8px;\n  border-radius: 999px;\n  font-weight: 500;\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-learn-pill.is-success {\n  background: var(--dsw-alias-state-success-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-success-primary, #1f1f1f);\n}\n\n.slate-learn-pill.is-warn {\n  background: var(--dsw-alias-state-warn-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-warn-primary, #1f1f1f);\n}\n\n.slate-learn-env {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-learn-rec-banner {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n  padding: 8px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-state-success-secondary, #dcdcdc);\n  background: var(--dsw-alias-state-success-tertiary, #f5f5f5);\n  font-size: 12px;\n  line-height: 17px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-rec-text {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  min-width: 0;\n}\n\n.slate-learn-dot {\n  width: 7px;\n  height: 7px;\n  border-radius: 999px;\n  flex: none;\n  background: var(--dsw-alias-state-success-primary, #1f1f1f);\n}\n\n.slate-learn-cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr));\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-learn-opt-card {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding: 10px;\n  text-align: left;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  cursor: pointer;\n  min-width: 0;\n}\n\n.slate-learn-opt-card:hover:not(:disabled) {\n  background: var(--dsw-alias-card-fill-hover, #f5f5f5);\n}\n\n.slate-learn-opt-card[data-active=\"true\"] {\n  border-color: var(--dsw-alias-border-selected, #1f1f1f);\n  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-selected, #1f1f1f);\n}\n\n.slate-learn-opt-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 6px;\n  min-width: 0;\n}\n\n.slate-learn-opt-title {\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-opt-mono {\n  font-size: 11px;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n.slate-learn-opt-desc {\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-tertiary, #8a8a8a);\n}\n\n.slate-learn-badge {\n  font-size: 11px;\n  line-height: 15px;\n  padding: 1px 6px;\n  border-radius: 4px;\n  font-weight: 500;\n  max-width: 100%;\n  white-space: normal;\n  background: var(--dsw-alias-bg-layer-3, #ebebeb);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-learn-badge.is-success {\n  background: var(--dsw-alias-state-success-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-success-primary, #1f1f1f);\n}\n\n.slate-learn-badge.is-warn {\n  background: var(--dsw-alias-state-warn-tertiary, #ebebeb);\n  color: var(--dsw-alias-state-warn-primary, #1f1f1f);\n}\n\n.slate-learn-fallback-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n  padding: 9px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.slate-learn-fallback-copy {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n}\n\n.slate-learn-warn-box {\n  padding: 8px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-state-warn-secondary, #dcdcdc);\n  background: var(--dsw-alias-state-warn-tertiary, #f5f5f5);\n  font-size: 12px;\n  line-height: 17px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-setup-row {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n\n.slate-learn-btn-sm {\n  font-size: 12px;\n  padding: 4px 10px;\n}\n\n.slate-learn-assist-hint {\n  padding: 8px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  font-size: 12px;\n  line-height: 17px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-learn-assist-hint.is-warn {\n  border-color: var(--dsw-alias-state-warn-secondary, #dcdcdc);\n  background: var(--dsw-alias-state-warn-tertiary, #f5f5f5);\n}\n\n.slate-learn-manual {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 10px 12px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  min-width: 0;\n  max-width: 100%;\n  box-sizing: border-box;\n}\n\n.slate-learn-manual-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.slate-learn-manual-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(170px, 100%), 1fr));\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-learn-input-wrap {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.slate-learn-input-full {\n  grid-column: 1 / -1;\n}\n\n.slate-learn-input {\n  width: 100%;\n  box-sizing: border-box;\n  padding: 5px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 12px;\n}\n\n.slate-learn-manual-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px;\n  min-width: 0;\n}\n\n.slate-learn-manual-btns {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n  max-width: 100%;\n}\n\n.slate-learn-conf {\n  font-size: 11px;\n  line-height: 15px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n/* Decision-model assist dialog (aligned with DSH-Mem0 modal; host tokens only) */\n.slate-modal-bg {\n  position: fixed;\n  inset: 0;\n  box-sizing: border-box;\n  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, \"PingFang SC\", sans-serif);\n  overflow-wrap: anywhere;\n  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.35));\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 16px;\n  z-index: 1200;\n}\n\n.slate-modal-bg *,\n.slate-modal-bg *::before,\n.slate-modal-bg *::after {\n  box-sizing: border-box;\n}\n\n.slate-modal {\n  width: min(480px, 92vw);\n  max-height: 88vh;\n  overflow-y: auto;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 14px;\n  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.22);\n  padding: 18px;\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-size: 13px;\n}\n\n.slate-modal-title {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 600;\n  line-height: 21px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.slate-modal-intro {\n  margin: 0;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n}\n\n.slate-modal-field {\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  min-width: 0;\n}\n\n.slate-select {\n  width: 100%;\n  box-sizing: border-box;\n  border: 1px solid var(--dsw-alias-border-l2, #dcdcdc);\n  border-radius: 8px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  padding: 7px 9px;\n  font: inherit;\n  font-size: 12px;\n  line-height: 18px;\n  outline: none;\n}\n\n.slate-select:focus {\n  border-color: var(--dsw-alias-border-selected, #1f1f1f);\n}\n\n.slate-select:disabled {\n  opacity: 0.6;\n  cursor: default;\n}\n\n.slate-assist-prompt {\n  margin: 0;\n  padding: 8px 10px;\n  max-height: 132px;\n  overflow-y: auto;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #5c5c5c);\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11px;\n  line-height: 16px;\n  white-space: pre-wrap;\n  word-break: break-word;\n}\n\n.slate-modal-actions {\n  display: flex;\n  align-items: center;\n  justify-content: flex-end;\n  flex-wrap: wrap;\n  gap: 8px;\n  margin-top: 2px;\n}\n\n/* Settings page: dot of the floating save bar (layout in dock.css), colours as DSH-Mem0's .mem0-dot. */\n.slate-savebar-dot {\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n  flex: none;\n  background: var(--dsw-alias-state-success-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-success-tertiary);\n}\n.slate-savebar-dot[data-tone=\"warn\"] {\n  background: var(--dsw-alias-state-warn-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-warn-tertiary);\n}\n.slate-savebar-dot[data-tone=\"error\"] {\n  background: var(--dsw-alias-state-error-primary);\n  box-shadow: 0 0 0 3px var(--dsw-alias-state-warn-tertiary);\n}\n\n/* ---- 0.3.0 M1 Status bar 4-tab overlay, 4s handoff toast, and full-doc modal ---- */\n\n.slate-dock-wrap[data-overlay-open=\"true\"] .slate-dock-card {\n  display: none;\n}\n\n.sl-handoff-toast {\n  position: absolute;\n  left: 0;\n  bottom: calc(100% + 6px);\n  z-index: 65;\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  max-width: min(360px, 85vw);\n  padding: 5px 11px;\n  border-radius: 999px;\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  box-shadow: var(--dsw-elevation-soft, 0 4px 14px rgba(0, 0, 0, 0.14));\n  font: inherit;\n  font-size: 11px;\n  font-weight: 500;\n  line-height: 1.4;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  cursor: pointer;\n  animation: sl-ov-fade-in 0.18s ease;\n}\n\n.sl-handoff-toast:hover {\n  border-color: var(--dsw-alias-border-l3, #a3a3a3);\n}\n\n.sl-handoff-toast-mark {\n  color: var(--dsw-alias-state-success-primary);\n  font-weight: 700;\n  flex: none;\n}\n\n.sl-handoff-toast-text {\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n@keyframes sl-ov-fade-in {\n  from { opacity: 0; transform: translateY(3px); }\n  to { opacity: 1; transform: translateY(0); }\n}\n\n.sl-ov-card {\n  z-index: 80;\n  box-sizing: border-box;\n  width: min(440px, calc(100vw - 24px));\n  max-height: min(560px, calc(100vh - 96px));\n  display: flex;\n  flex-direction: column;\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  border-radius: 12px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  box-shadow: var(--dsw-elevation-prominent, 0 12px 32px rgba(0, 0, 0, 0.18));\n  font: inherit;\n  font-size: 13px;\n  line-height: 1.5;\n  overflow: hidden;\n  overflow-wrap: anywhere;\n  text-align: left;\n}\n\n.sl-ov-card.is-fallback {\n  position: absolute;\n  left: 0;\n  bottom: calc(100% + 8px);\n}\n\n.sl-ov-card *,\n.sl-ov-card *::before,\n.sl-ov-card *::after,\n.sl-ov-modal *,\n.sl-ov-modal *::before,\n.sl-ov-modal *::after {\n  box-sizing: border-box;\n}\n\n.sl-ov-top {\n  flex: none;\n  padding: 12px 14px 10px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.sl-ov-head-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  min-width: 0;\n}\n\n.sl-ov-head-meta {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  min-width: 0;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #737373);\n}\n\n.sl-ov-proj-name {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 600;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  max-width: 160px;\n}\n\n.sl-ov-proj-select {\n  font: inherit;\n  font-size: 11px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  border-radius: 6px;\n  padding: 2px 6px;\n  max-width: 165px;\n}\n\n.sl-ov-head-right {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  flex: none;\n}\n\n.sl-ov-close-x {\n  border: 0;\n  background: transparent;\n  color: var(--dsw-alias-label-tertiary, #737373);\n  font: inherit;\n  font-size: 16px;\n  line-height: 1;\n  padding: 2px 4px;\n  border-radius: 4px;\n  cursor: pointer;\n}\n\n.sl-ov-close-x:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ov-head-title {\n  font-size: 14px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-head-title.is-calm {\n  color: var(--dsw-alias-label-secondary, #525252);\n}\n\n.sl-ov-banner {\n  margin-top: 4px;\n  padding: 5px 8px;\n  border-radius: 7px;\n  font-size: 11px;\n  line-height: 1.4;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-banner.is-ok {\n  border-color: var(--dsw-alias-state-success-primary);\n  background: var(--dsw-alias-state-success-tertiary);\n}\n\n.sl-ov-banner.is-warn {\n  border-color: var(--dsw-alias-state-warn-primary);\n  background: var(--dsw-alias-state-warn-tertiary);\n}\n\n.sl-ov-banner.is-error {\n  border-color: var(--dsw-alias-state-error-primary);\n  color: var(--dsw-alias-state-error-primary);\n}\n\n.sl-ov-tabs {\n  flex: none;\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: 4px;\n  padding: 6px 10px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ov-tab {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 5px;\n  border: 1px solid transparent;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #525252);\n  font: inherit;\n  font-size: 12px;\n  font-weight: 500;\n  line-height: 1.3;\n  padding: 5px 6px;\n  border-radius: 7px;\n  cursor: pointer;\n  white-space: nowrap;\n  min-width: 0;\n}\n\n.sl-ov-tab:hover {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-tab.is-on {\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  border-color: var(--dsw-alias-border-l2, #d4d4d4);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 600;\n}\n\n.sl-ov-tab-cnt {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  min-width: 16px;\n  height: 16px;\n  padding: 0 4px;\n  border-radius: 999px;\n  font-size: 10px;\n  font-weight: 600;\n  background: var(--dsw-alias-bg-layer-3, #e5e5e5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-body {\n  flex: 1;\n  min-height: 0;\n  overflow-y: auto;\n  padding: 10px;\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ov-mod-card {\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  border-radius: 10px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  padding: 10px 12px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.sl-ov-mod-card.is-highlight {\n  border-color: var(--dsw-alias-state-success-primary);\n}\n\n.sl-ov-mod-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n}\n\n.sl-ov-mod-title {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-mod-stat {\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #737373);\n}\n\n.sl-ov-ico {\n  width: 7px;\n  height: 7px;\n  border-radius: 2px;\n  background: var(--dsw-alias-label-tertiary, #737373);\n  flex: none;\n}\n\n.sl-ov-ico.is-ok {\n  background: var(--dsw-alias-state-success-primary);\n}\n\n.sl-ov-ico.is-warn {\n  background: var(--dsw-alias-state-warn-primary);\n}\n\n.sl-ov-row {\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  padding-top: 7px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-ov-row.is-muted {\n  opacity: 0.6;\n}\n\n.sl-ov-row-top {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 8px;\n}\n\n.sl-ov-row-title {\n  font-size: 12px;\n  font-weight: 500;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  min-width: 0;\n  overflow-wrap: anywhere;\n}\n\n.sl-ov-row-sub {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n  font-size: 11px;\n  color: var(--dsw-alias-label-tertiary, #737373);\n}\n\n.sl-ov-inline-acts {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.sl-ov-acts {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n}\n\n.sl-ov-badge {\n  display: inline-flex;\n  align-items: center;\n  padding: 1px 6px;\n  border-radius: 5px;\n  font-size: 10px;\n  font-weight: 500;\n  line-height: 1.5;\n  white-space: nowrap;\n  flex: none;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-secondary, #525252);\n}\n\n.sl-ov-badge.is-ok {\n  border-color: var(--dsw-alias-state-success-primary);\n  background: var(--dsw-alias-state-success-tertiary);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-badge.is-warn {\n  border-color: var(--dsw-alias-state-warn-primary);\n  background: var(--dsw-alias-state-warn-tertiary);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-btn {\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  border-radius: 6px;\n  padding: 3px 9px;\n  font: inherit;\n  font-size: 11px;\n  font-weight: 500;\n  line-height: 1.45;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-ov-btn:hover:not(:disabled) {\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ov-btn.is-pri {\n  background: var(--dsw-alias-label-primary, #1f1f1f);\n  border-color: var(--dsw-alias-label-primary, #1f1f1f);\n  color: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n.sl-ov-btn.is-pri:hover:not(:disabled) {\n  opacity: 0.88;\n}\n\n.sl-ov-btn:disabled {\n  opacity: 0.5;\n  cursor: default;\n}\n\n.sl-ov-link {\n  border: 0;\n  background: transparent;\n  padding: 0;\n  font: inherit;\n  font-size: 11px;\n  color: var(--dsw-alias-label-secondary, #525252);\n  text-decoration: underline;\n  cursor: pointer;\n  white-space: nowrap;\n}\n\n.sl-ov-link:hover:not(:disabled) {\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-code {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11px;\n  padding: 1px 4px;\n  border-radius: 4px;\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-detail-box {\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  padding: 7px 9px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ov-diff-line {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;\n  font-size: 11px;\n  line-height: 1.45;\n  padding: 2px 6px;\n  border-radius: 4px;\n  overflow-wrap: anywhere;\n}\n\n.sl-ov-diff-line.is-del {\n  background: var(--dsw-alias-file-diff-deleted-bg);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  border-left: 3px solid var(--dsw-alias-state-error-primary);\n}\n\n.sl-ov-diff-line.is-add {\n  background: var(--dsw-alias-file-diff-added-bg);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  border-left: 3px solid var(--dsw-alias-state-success-primary);\n}\n\n.sl-ov-quote {\n  font-size: 11px;\n  line-height: 1.45;\n  color: var(--dsw-alias-label-secondary, #525252);\n  padding: 4px 7px;\n  border-left: 2px solid var(--dsw-alias-border-l3, #a3a3a3);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  border-radius: 0 5px 5px 0;\n  overflow-wrap: anywhere;\n}\n\n.sl-ov-conflict-box {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  padding: 7px 9px;\n  border-radius: 7px;\n  border: 1px solid var(--dsw-alias-state-warn-primary);\n  background: var(--dsw-alias-state-warn-tertiary);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-size: 11px;\n}\n\n.sl-ov-handoff-item {\n  display: flex;\n  align-items: flex-start;\n  gap: 6px;\n  font-size: 11px;\n  line-height: 1.45;\n}\n\n.sl-ov-handoff-text {\n  color: var(--dsw-alias-label-secondary, #525252);\n  min-width: 0;\n  overflow-wrap: anywhere;\n}\n\n.sl-ov-jump {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  border: 0;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: transparent;\n  padding: 7px 0 2px;\n  font: inherit;\n  text-align: left;\n  cursor: pointer;\n}\n\n.sl-ov-jump:hover .sl-ov-row-title {\n  text-decoration: underline;\n}\n\n.sl-ov-row.sl-ov-docs-mode {\n  gap: 10px;\n  padding-top: 8px;\n}\n\n.sl-ov-docs-mode .sl-ov-row-sub,\n.sl-ov-docs-mode-desc {\n  justify-content: flex-start;\n  text-align: left;\n  width: 100%;\n}\n\n.sl-ov-auto-row {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  width: 100%;\n  box-sizing: border-box;\n  margin: 0;\n  padding: 0;\n}\n\n.sl-ov-label {\n  display: block;\n  margin: 0;\n  padding: 0;\n  font-size: 11px;\n  line-height: 1.4;\n  font-weight: 500;\n  text-align: left;\n  color: var(--dsw-alias-label-secondary, #525252);\n}\n\n.sl-ov-seg {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 6px;\n  width: 100%;\n  box-sizing: border-box;\n  margin: 0;\n  padding: 0;\n}\n\n.sl-ov-seg-btn {\n  box-sizing: border-box;\n  min-width: 0;\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #525252);\n  border-radius: 7px;\n  padding: 5px 8px;\n  font: inherit;\n  font-size: 11px;\n  line-height: 1.35;\n  cursor: pointer;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  text-align: center;\n}\n\n.sl-ov-seg-btn.is-on {\n  border-color: var(--dsw-alias-label-primary, #1f1f1f);\n  background: var(--dsw-alias-bg-layer-3, #e5e5e5);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  font-weight: 600;\n}\n\n.sl-ov-docs-mode .sl-ov-acts {\n  gap: 8px;\n  margin-top: 2px;\n  padding: 0;\n}\n\n.sl-ov-rule-row {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 8px;\n  padding-top: 7px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-ov-rule-row.is-off {\n  opacity: 0.6;\n}\n\n.sl-ov-rule-main {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n}\n\n.sl-ov-add-rule {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  padding-top: 7px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-ov-input {\n  flex: 1;\n  min-width: 0;\n  font: inherit;\n  font-size: 11px;\n  padding: 5px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-eco-row {\n  display: grid;\n  grid-template-columns: 76px minmax(0, 1fr);\n  gap: 8px;\n  padding-top: 6px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  font-size: 11px;\n}\n\n.sl-ov-eco-k {\n  color: var(--dsw-alias-label-tertiary, #737373);\n  font-weight: 500;\n}\n\n.sl-ov-eco-v {\n  color: var(--dsw-alias-label-secondary, #525252);\n  overflow-wrap: anywhere;\n}\n\n.sl-ov-empty {\n  padding: 10px 4px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-tertiary, #737373);\n  text-align: center;\n}\n\n.sl-ov-foot {\n  flex: none;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  padding: 8px 12px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n}\n\n/* ---- Full-doc preview modal ---- */\n\n.sl-ov-modal-backdrop {\n  position: fixed;\n  inset: 0;\n  z-index: 1200;\n  box-sizing: border-box;\n  background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.45));\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 16px;\n}\n\n.sl-ov-modal {\n  width: min(620px, 100%);\n  max-height: min(640px, 88vh);\n  display: flex;\n  flex-direction: column;\n  border: 1px solid var(--dsw-alias-border-l2, #d4d4d4);\n  border-radius: 12px;\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  box-shadow: var(--dsw-elevation-prominent, 0 16px 40px rgba(0, 0, 0, 0.25));\n  overflow: hidden;\n  font: inherit;\n  font-size: 13px;\n}\n\n.sl-ov-modal-head {\n  flex: none;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 12px 16px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n}\n\n.sl-ov-modal-title {\n  margin: 0;\n  font-size: 14px;\n  font-weight: 600;\n}\n\n.sl-ov-modal-tabs {\n  flex: none;\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n  padding: 10px 16px;\n  border-bottom: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ov-pill-cnt {\n  margin-left: 4px;\n  font-size: 10px;\n  opacity: 0.75;\n}\n\n.sl-ov-modal-body {\n  flex: 1;\n  min-height: 0;\n  overflow-y: auto;\n  padding: 14px 16px;\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n}\n\n.sl-ov-meta-box {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding: 9px 11px;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  font-size: 12px;\n}\n\n.sl-ov-meta-row {\n  display: flex;\n  align-items: baseline;\n  gap: 6px;\n  flex-wrap: wrap;\n}\n\n.sl-ov-doc-list {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.sl-ov-doc-item {\n  padding: 9px 11px;\n  border-radius: 8px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-1, #ffffff);\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n}\n\n.sl-ov-doc-item.is-superseded {\n  opacity: 0.6;\n}\n\n.sl-ov-doc-item.is-superseded .sl-ov-doc-text {\n  text-decoration: line-through;\n}\n\n.sl-ov-doc-item-top {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 8px;\n}\n\n.sl-ov-doc-text {\n  font-size: 12px;\n  line-height: 1.5;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  overflow-wrap: anywhere;\n}\n\n.sl-ov-ext-card {\n  border-color: var(--dsw-alias-state-warn-primary);\n}\n\n.sl-ov-path-list {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 5px;\n  margin-top: 2px;\n}\n\n.sl-ov-init-steps {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n}\n\n.sl-ov-init-opt {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 12px;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n  cursor: pointer;\n}\n\n.sl-ov-init-section-list {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.sl-ov-init-pre {\n  margin: 4px 0 0;\n  padding: 8px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;\n  font-size: 11px;\n  line-height: 1.45;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  max-height: 140px;\n  overflow-y: auto;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-modal-foot {\n  flex: none;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 10px 16px;\n  border-top: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n}\n\n.sl-ov-archive-pre {\n  margin: 0;\n  padding: 10px 12px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;\n  font-size: 11px;\n  line-height: 1.5;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-stat-grid {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 6px;\n  margin-top: 4px;\n}\n\n.sl-ov-stat-cell {\n  padding: 6px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l1, #ececec);\n  background: var(--dsw-alias-bg-layer-2, #f5f5f5);\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n\n.sl-ov-stat-num {\n  font-size: 13px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-primary, #1f1f1f);\n}\n\n.sl-ov-stat-lbl {\n  font-size: 10.5px;\n  color: var(--dsw-alias-label-secondary, #666);\n}\n";
    const ICON_DARK_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAACdElEQVR4nOyYO2/TUBTHz7Fj8sAJcRQVOy1DKhClW6WiMrAwMPAYGfgIbMx8A0Y+AisjLIydQBVYYkACFSEBgobWJTiJ82pt34MtwdBHrtM8fBvk32LL95x7z98+554rSzDjSDDjJAJEkwgQTSJANIkA0aSiDL4TZam5V1F8NwMx4spK37fTW9Uq9nl2XAGmaSqpZu8O832ZQbzIvguKxlZMoueriO4gO24KVRYXjTB4EES4dsW2DZ5NZAqJxmcZnzfO/QKGptUYSg4IgiFrXSjntng2CENgWZbaYtkcxIh6Xu3oiJ0ou6EEnGaSRiaa/78TxwURSdt291Zwc4UB+y3LyrpezH6J8oss4lqrVUaP1ghkDcYAwbezUuF1sYj24bFGg7SO77xEwLV/z4hgTwJ8YJTVp/x5OdSIclh3nhGiAhMAiVz0uvd1XT+wPdbqzpPg8vAYF1c6Awt6Pm8NmpNbA9hoX51U8CHhXJQ+u3rkOdC1AS4KebAMHGKvAcbIPYk9MeSegrlfgHrO2+D1/IJJgbTzqZR/c3QhNAd4MDkN74A3JUSwTpRaarSvE+ECjAX7uqnlN24geodHthu9KvO8jSCauQMDhI8rZfURb9ZTc5QIttH0jt29GVyXwm0UFHg1XyhsRvklZyHRJAJEM1QfsJr9iz5zx9yFjkeWlB9z5zKfYUS4RWwRqW7dMRHxMkyXD0ZJXQnW2YcTwk0h127fjSH4kOWfdec2jMDM1wA3hXZ3Kb8vtT8GRvMwVeibUcpfQs4PrEFENrKgMyo1u3MvuJlKKgUBvA/y/8Uowf/1n22SRiaaRIBoEgGiSQSIZuYF/AEAAP//4OwUfAAAAAZJREFUAwC8O9jNZcxhJwAAAABJRU5ErkJggg==";
    const ICON_LIGHT_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAACaklEQVR4nOyYz28SQRTH38zuUIpKQmJN3GxBAQW5mWjqwasHfxw9+Cd48+x/4NE/watHTRqPnjSNNvFg0gBxKWwpCcZIrCXCwu5z1oMaCrNbfuyUZj4JyWbem+F9Yd68t0NhyaGw5CgBslECZKMEyEYJkI0e5GCa5iohcYOsxOIQIdh3epo23K/X6z2RX5AARtmZ+5RSDRAhUmIMPE+7zp9e8c9gkptwCxnZ7MU/wUvC/24/BpFP4BaSDXV0V2gXGVu1WgvR/QmSQHAPms3qvsiHQAjW1kpnabKfgCg5POy22+1ukFsoAScZVchkc/orcYTQTPbKXUDtmkfwO3XhbaNR2Q2aFJjEhnH1PIvjBiJNwQwQ4nVw2H9v23Zn1JZOp1NET7zh0Wz8G8W+B+TxnlV+IVxXZDQMI6HHky+5F4N5gDDodzuPRo/HdLbwnBDyZMyMQQ8GZtuyvk5aUpgDNJa8ObfgffhabDV14+gwuTVhBmMuK4GAyHPAw8mN2XhQ2AUL/wHPOfjIu9BvMC88aLca5Q9jLNvj3BHRc4jzCQSEqcS6eal4mxI0YRYI1u1adYs/DUdNmUzhMmiwxTP9wv/jvIN/ZtfKT4XLwkkhn19Je/odglD0j1EX4V1rt1IJmqZ6IdkoAbIJVQfMXC4PLpvtFJqENmg2LesLTIkwif03scQ5d5sfbwVYIPy+Y8e2KL+B2HHgmAi3UDw5fLDo4H34r1hazw3vwRSc7iT+9YNsIqDwVmAuIDT2rOomTEGYQsbWs8WH3HEhW4mv+7lRK78GOG6T93f+cqMKmWyUANkoAbJRAmSz9AJ+AwAA//9pCEz8AAAABklEQVQDAPstshb1t1YQAAAAAElFTkSuQmCC";
    const SLATE_I18N = (() => {
      const zh = {"app.title":"项目","app.description":"本机各工作区的会话状态，按项目归并","shell.loading":"正在加载…","shell.empty":"暂时没有会话","shell.unavailable":"状态不可用","error.requestFailedHttp":"请求失败 ({endpoint}): HTTP {status}","error.requestFailed":"请求失败 ({endpoint})","dock.short.error.one":"{n} 报错","dock.short.error.other":"{n} 报错","dock.short.approval":"{n} 待审批","dock.short.question":"{n} 待回答","dock.short.failing":"{n} 未通过","dock.short.interrupted":"{n} 中断","dock.short.running":"{n} 运行","dock.short.ready":"待命","dock.short.unavailable":"状态不可用","dock.full.error":"Slate · {title} 报错了","dock.full.approval":"Slate · {title} 等你审批","dock.full.question":"Slate · {title} 等你回答","dock.full.failing":"Slate · {title} 测试未通过","dock.full.interrupted":"Slate · {title} 中断了","dock.full.done":"Slate · {title} 已完成","dock.full.multi":"Slate · {n} 个会话需要你","dock.full.running.one":"Slate · {n} 个会话运行中","dock.full.running.other":"Slate · {n} 个会话运行中","dock.full.ready":"Slate · 没有需要你处理的会话","dock.full.unavailable":"Slate · 状态不可用","dock.unavailableHint":"暂时读不到会话状态，稍后会自动重试。","dock.state.error":"报错","dock.state.approval":"待审批","dock.state.question":"待回答","dock.state.failing":"未通过","dock.state.interrupted":"中断","dock.card.title":"Slate · 会话","dock.card.summary":"运行中 {running} · 近期完成 {done}","dock.card.openPanel":"打开面板","dock.card.settings":"设置","dock.short.unanswered":"{n} 要你看","dock.full.unanswered":"Slate · {title} 要你看","dock.state.unanswered":"要你看","dock.short.m1Pending":"{n} 待确认","dock.full.m1Pending":"Slate · 有 {n} 项文档或交接需要确认","settings.title":"Slate","settings.subtitle":"监控本机各工作区的会话状态与验证记录，按项目归并；发现问题时提醒正在工作的模型。","settings.card.refresh":"刷新","settings.refreshSeconds":"刷新频率","settings.refresh.10":"10 秒","settings.refresh.30":"30 秒","settings.refresh.60":"60 秒","settings.refresh.300":"5 分钟","settings.refresh.0":"手动","settings.refreshHint":"审批、报错、轮次结束会立即更新；这里只决定多久核对一次全部会话。窗口不在前台时暂停。监控本身不调用模型，不占对话 Token；只有触发提醒时才往那个会话追加一条短提醒。","settings.recentDoneHours":"近期完成保留","settings.recent.2":"2 小时","settings.recent.24":"24 小时","settings.recent.72":"3 天","settings.card.dock":"底部栏","settings.dockEnabled":"在底部栏显示","settings.dockDetails":"底部栏显示详情","settings.dockDetailsHint":"打开后底部栏一直显示完整详情；关闭时只显示简短状态，新提示会先停留 8 秒，再收进悬停时的浮窗。只影响显示。立即生效。","settings.card.interop":"联动","settings.family.state.linked":"已联动","settings.family.state.installed":"已安装","settings.family.state.absent":"未安装","settings.family.strata.linked":"看板显示每个会话的上下文用量","settings.family.strata.installed":"上下文用量等 Strata 更新后自动显示","settings.family.strata.absent":"安装后显示每个会话的上下文用量","settings.family.strata.linkedV2":"看板显示每个会话的上下文用量，快到折叠线时提醒写交接","settings.family.strata.installedNew":"这版 Slate 读不了新版 Strata，更新 Slate 后自动显示","settings.family.strata.installedError":"暂时读不到 Strata，下次刷新再试","settings.family.mem0.linked":"看板显示项目背景","settings.family.mem0.installed":"项目背景等 Mem0 更新后自动显示","settings.family.mem0.absent":"安装后显示项目背景","settings.family.mem0.installedOff":"Mem0 关着或不是按项目分区的本地存储，不显示项目背景","settings.family.mem0.installedNew":"这版 Slate 读不了新版 Mem0，更新 Slate 后自动显示","settings.family.mem0.installedError":"暂时读不到 Mem0，下次刷新再试","settings.save":"保存设置","settings.saving":"正在保存…","settings.unsaved":"有未保存的修改","settings.discard":"放弃","settings.saved":"已保存","settings.reset":"恢复默认","settings.resetConfirm":"确定恢复全部默认设置？","settings.resetDone":"已恢复默认","settings.saveFailed":"保存设置失败。","settings.restartHint":"重启 DSH 后生效","settings.readOnly":"这个配置在这里是只读的。","settings.loading":"正在加载…","settings.card.remind":"提醒模型","settings.remindLevel":"提醒强度","settings.level.off":"关闭","settings.level.restrained":"克制","settings.level.standard":"标准","settings.level.active":"积极","settings.level.default":"默认","settings.levelDesc.sep":"：","settings.levelDesc.off":"不提醒模型，问题只在项目板显示。","settings.levelDesc.restrained":"遇到这几种情况会提醒模型：改了代码没测；测了没通过；测过之后又改了；反复失败、一直重试；和别的会话改了同一个文件；原来测过的东西又失败了。模型说「完成」之前如果发现还没测，会先拦下来提醒一次。不会打扰已经停下的会话。同一件事最多提醒 2 次。","settings.levelDesc.standard":"包括克制的全部。另外，做完时会提醒把 PROGRESS.md 这类清单里的项勾掉；上下文快满时会提醒先写交接（需要装 Strata）。会话运行中发现问题，马上提醒。同一件事最多提醒 2 次。","settings.levelDesc.active":"包括标准的全部。另外，会话停下以后才发现的问题，会叫醒它来处理。反复重试 2 次就提醒。同一件事最多提醒 3 次。","settings.levelDesc.custom":"自定义","settings.levelDesc.customBase":"（基于{level}）","settings.levelDesc.customBody":"{types} · 反复重试 {n} 次 · 最多 {m} 次。","settings.levelDesc.customNone":"不提醒模型","settings.typesJoin":"、","settings.remindHint":"Slate 发现问题时，往出问题的会话末尾追加一条短提醒，并写明不是你发的。同一问题提醒到上限仍没回应，就转给你：会话出现在项目板「需要确认」里，带 ↑。没有问题时什么都不加。","settings.wake.warn":"⚠ 积极档会在你不在时叫醒会话处理问题。会话会多跑很多轮，消耗明显更多的 token。","settings.wake.spacing":"叫醒间隔","settings.wake.first":"第一次后隔","settings.wake.then":"分钟，之后每次多隔","settings.wake.upTo":"分钟，最长","settings.wake.hours":"小时","settings.wake.max":"同一会话最多叫醒","settings.wake.maxUnit":"次，你给它发消息后重新计","settings.custom":"自定义","settings.customOffHint":"「关闭」档不提醒模型；选一个档后才能逐项调整。","settings.kind.failing":"测试未通过","settings.kind.stale":"改后没重测","settings.kind.gap":"没跑测试","settings.kind.loop":"反复重试","settings.kind.conflict":"多个会话改同一文件","settings.kind.regress":"测试又失败","settings.kind.relay":"该写交接了","settings.kind.recon":"该勾清单了","settings.kindList.failing":"测试未通过","settings.kindList.stale":"改后没重测","settings.kindList.gap":"没跑测试","settings.kindList.loop":"反复重试","settings.kindList.conflict":"多个会话改同一文件","settings.kindList.regress":"测试又失败","settings.kindList.relay":"该写交接了","settings.kindList.recon":"该勾清单了","settings.kindHint.failing":"验证失败了还没再通过，就要结束","settings.kindHint.stale":"验证通过后又改了代码，还在用改动前的结果","settings.kindHint.gap":"改了代码，没跑验证就要结束","settings.kindHint.loop":"同一条验证换了参数仍失败，或连续几轮都失败；同一处一直失败着收尾的情况由「测试未通过」处理","settings.kindHint.conflict":"另一个会话也在改同一个文件","settings.kindHint.regress":"别的会话里通过的验证，这里失败了","settings.kindHint.relay":"上下文快到 Strata 的折叠线时，提醒写交接","settings.kindHint.recon":"验证通过收尾时，提醒勾选清单","settings.loopThreshold":"反复重试：同一处失败几次算","settings.maxRepeats":"同一问题提醒几次后，转给你","settings.times":"{n} 次","settings.timesOne":"{n} 次","settings.backToPreset":"回到「{level}」预设","settings.otherSessionAction":"其他会话出问题时","settings.other.board":"只标在项目板","settings.other.send":"发给那个会话","settings.other.spawn":"开新会话接手","settings.defaultSuffix":"（默认）","settings.otherDesc.board":"不打扰那个会话，只在项目板和提醒记录里标出来。","settings.otherDesc.send":"排队发给出问题的会话，随它下一轮送到；只有「积极」档会唤醒空闲会话。","settings.otherDesc.spawn":"新开一个会话，带上问题和交接接手。","settings.otherScope":"三项都只对本窗口里的活跃会话生效，其他会话只标在项目板。","settings.card.board":"项目板","settings.awaySummary":"回来时显示摘要","settings.checklist":"进度清单","settings.checklistRow":"{project} · {file} › {section}","settings.checklistRowFile":"{project} · {file}","settings.checklistClear":"清除","settings.checklistHint":"进度清单只认复选框 - [ ] / - [x]，按「手动指定 → MAINTENANCE.md → PROGRESS.md → SPEC.md」查找项目根目录和 docs/。","settings.checklistRestoreHints":"恢复所有清单提示","settings.checklistHintsRestored":"已恢复清单提示","settings.checklistFailed":"没有成功，请稍后重试","sidebar.view.current":"当前项目","sidebar.view.all":"全部","sidebar.view.label":"视图","sidebar.updated":"更新于 {time}","sidebar.updatedFailed":"刷新失败","sidebar.refresh":"刷新","sidebar.time.justNow":"刚刚","sidebar.time.minutesAgo":"{n} 分钟前","sidebar.state.error":"报错","sidebar.state.approval":"待审批","sidebar.state.question":"待回答","sidebar.state.failing":"未通过","sidebar.state.interrupted":"中断","sidebar.state.running":"运行中","sidebar.state.done":"已完成","sidebar.state.idle":"空闲","sidebar.line2.approval":"待审批：{text}","sidebar.line2.question":"待回答：{text}","sidebar.line2.questionBare":"等待回答","sidebar.line2.error":"报错：{text}","sidebar.line2.interrupted":"上次运行未结束","sidebar.line2.milestone":"阶段：{text}","sidebar.section.attention":"需介入 ({n})","sidebar.section.running":"运行中 ({n})","sidebar.section.recentDone":"近期完成 ({n})","sidebar.background.source":"来自 DSH-Mem0","sidebar.empty.all":"没有进行中的会话","sidebar.empty.noProject":"当前会话还没有可显示的状态","sidebar.ratio.title":"上下文已用 {n}%（{time}读取）","sidebar.ratio.titleNoTime":"上下文已用 {n}%","sidebar.more":"更多操作","sidebar.menu.open":"打开会话","sidebar.menu.saveMemory":"存入记忆","sidebar.menu.savedMemory":"已存入","sidebar.detail.loading":"正在加载…","sidebar.detail.failed":"详情加载失败","sidebar.detail.retry":"重试","sidebar.detail.checks":"验证记录","sidebar.detail.viewOutput":"查看输出","sidebar.detail.outputLoading":"正在读取输出…","sidebar.detail.outputUnavailable":"输出已不可用","sidebar.detail.outputTruncated":"输出较长，只显示前 64 KiB","sidebar.detail.copy":"复制","sidebar.detail.copied":"已复制","sidebar.detail.collapse":"收起","sidebar.detail.changes.one":"改动 {n} 个文件 +{added} −{removed}","sidebar.detail.changes.other":"改动 {n} 个文件 +{added} −{removed}","sidebar.detail.todo":"待办","sidebar.detail.todo.completed":"已完成","sidebar.detail.todo.inProgress":"进行中","sidebar.detail.todo.pending":"未开始","sidebar.detail.folds":"阶段","sidebar.detail.empty":"暂时没有更多细节","sidebar.action.open":"打开会话","sidebar.action.fix":"新建会话修复","sidebar.action.dispatch":"派发到此会话…","sidebar.action.dispatchPlaceholder":"写一句要做的事","sidebar.action.dispatchSend":"派发","sidebar.action.dispatchCancel":"取消","sidebar.action.working":"正在发送…","sidebar.action.failed":"没有发出去：{message}","sidebar.nav.archived":"这个会话已归档，无法打开","sidebar.nav.missing":"这个会话已删除或不可用","sidebar.nav.failed":"没能打开这个会话","sidebar.project.unassigned":"未归属项目","sidebar.error.generic":"请稍后再试","sidebar.error.stateUnreadable":"这个项目的数据文件读不出来，为避免覆盖，改动没有保存","sidebar.error.stateNewer":"这个项目的数据由更新版本的插件写入，请先升级插件，改动没有保存","sidebar.error.rulesUnreadable":"规则文件有误，修好文件前不会改动规则","sidebar.error.historyIncomplete":"规则历史已不完整，无法回到这个版本","session.untitled":"会话 {id}","sidebar.background.label":"背景","project.sessions.one":"{n} 个会话","project.sessions.other":"{n} 个会话","board.need":"需要确认 ({n})","board.remindLog":"Slate 提醒记录 ({n})","board.remindLog.sub":"{e} 件要你看 · {u} 件在等模型","board.remindLog.done":"已处理 {n}","board.remindLog.ack":"知道了","board.remindLog.expand":"展开","board.remindLog.collapse":"收起","board.remindLog.nth":"第 {n} 次","board.remindLog.off":"模型提醒已关闭，问题只在项目板显示（设置 › 提醒强度）。","board.remindLog.away":"你离开后（{time}）","board.remindLog.earlier":"更早","board.done":"近期完成 {n}","remind.kind.failing":"测试未通过","remind.kind.stale":"改后没重测","remind.kind.gap":"没跑测试","remind.kind.loop":"反复重试","remind.kind.conflict":"多个会话改同一文件","remind.kind.regress":"测试又失败","remind.kind.relay":"该写交接了","remind.kind.recon":"该勾清单了","remind.rowPrefix":"Slate · ","remind.escalated":"提醒没回应，转给你了","remind.off":"模型提醒已关闭","remind.takenOverBy":"已由「{title}」接手","remind.delivery.queued":"排队中","remind.delivery.delivered":"已送达","remind.delivery.board":"只标在项目板","remind.delivery.sent":"已发给「{title}」","remind.delivery.spawned":"已开新会话「{title}」","remind.delivery.expired":"已失效","remind.response.pending":"等待回应","remind.response.none":"模型未回应","remind.response.escalated":"提醒 {n} 次没回应 → 转给你了","remind.response.replied":"你已在会话里回应","remind.response.acknowledged":"你已确认","remind.tag.handed":"要你看","remind.tag.waiting":"在等模型","remind.tag.handled":"已处理","remind.tag.acked":"你已确认 · {time}","remind.tag.replied":"你已在会话里回应 · {time}","remind.lookPlease":"请你看一下","remind.otherSession":"另一个会话","remind.wait.stale":"已提醒模型，等它重跑","remind.wait.staleBare":"已提醒模型，等它重跑测试","remind.wait.gap":"已提醒模型，等它补跑测试或构建","remind.wait.loop":"已提醒模型，等它停下来换个做法","remind.wait.conflict":"已提醒模型，等它先看「{other}」的改动","remind.wait.regress":"已提醒模型，等它查 {runner} 为什么失败","remind.wait.failing":"已提醒模型，等它修好重跑","remind.wait.relay":"已提醒模型，等它写交接","remind.wait.recon":"已提醒模型，等它勾 {file} 里做完的项","remind.lead.stale":"提醒 {n} 次模型没重跑 →","remind.lead.gap":"提醒 {n} 次模型没补跑 →","remind.lead.loop":"提醒 {n} 次模型还在重试 {runner} →","remind.lead.conflict":"提醒 {n} 次模型还在改 {file} →","remind.lead.regress":"提醒 {n} 次模型没查 →","remind.lead.failing":"提醒 {n} 次没修好 →","remind.lead.relay":"提醒 {n} 次模型没写交接 →","remind.lead.recon":"提醒 {n} 次模型没勾 →","remind.ask.stale":"让它重跑 {cmd}","remind.ask.staleBare":"让它重跑测试","remind.ask.gap":"让它补跑测试或构建","remind.ask.loop":"让它停下来换个思路","remind.ask.conflict":"让它先看「{other}」的改动","remind.ask.regress":"让它确认是不是本会话改坏的","remind.ask.failing":"让它修好后重跑 {runner}","remind.ask.relay":"让它写一段交接","remind.ask.recon":"让它勾掉做完的项","remind.when.stale":"模型重跑这条命令","remind.when.staleBare":"模型重跑测试","remind.when.gap":"模型补跑测试或构建","remind.when.loop":"模型停止重试，或 {runner} 通过","remind.when.conflict":"模型不再改 {file}，或对方停手 30 分钟","remind.when.regress":"{runner} 在这里重新通过","remind.when.failing":"{runner} 在这里重新通过","remind.when.relay":"模型写了交接，或上下文已经折叠","remind.when.recon":"模型改了 {file}","remind.hint.waiting":"{when}后自动消失；你在那个会话里回复，或点「知道了」，也会消掉","remind.hint.handed":"{when}，或你在那个会话里回复，都会自动消失","remind.hint.inbox":"{when}，或你在会话里回复，都会自动消失","remind.response.rerun-pass":"已重跑，通过 ✓","remind.response.rerun-fail":"已重跑，未通过","remind.response.check-pass":"已补跑，通过 ✓","remind.response.check-fail":"已补跑，未通过","remind.response.fixed":"已修复，通过 ✓","remind.response.model-replied":"模型已回复，没重跑","remind.response.stopped":"已停手","remind.response.handoff":"已写交接 ✓","remind.response.ticked":"已勾选 ✓","remind.response.lapsed":"已失效","remind.envOverride":"已被环境变量 DSH_SLATE_REMINDERS 覆盖","remind.kind.other":"提醒","remind.delivery.sentBare":"已发给那个会话","remind.delivery.spawnedBare":"已开新会话","checklist.barLabel":"清单已完成 {a} / {b}","checklist.expandAll":"展开全部","checklist.collapse":"收起","checklist.truncated":"只显示前 2000 项","checklist.loadFailed":"清单加载失败","checklist.next":"下一项","checklist.dispatched":"已派发","checklist.item.done":"已完成","checklist.item.open":"未完成","checklist.gap.allDone":"全部 {n} 项已完成","checklist.gap.beforeDone":"前 {n} 项已完成","checklist.gap.before":"前面还有 {n} 项","checklist.gap.after":"后面还有 {n} 项","checklist.gap.afterOpen":"还有 {n} 项未完成","checklist.editHere":"在此会话中修改","checklist.editHere.text":"关于 {file} 里这一项：「{text}」——","checklist.editHere.busy":"输入框正在提交或刚被改动，稍后再试","checklist.dispatch.open":"派发新会话","checklist.dispatch.label":"新会话的第一句（可改）","checklist.dispatch.brief":"完成 {file} 第 {n} 项「{text}」。做完跑相关验证，再勾选这一项。","checklist.dispatch.send":"派发","checklist.dispatch.cancel":"取消","checklist.hint.nofile":"没有找到进度清单（找过项目根目录和 docs/ 下的 MAINTENANCE.md、PROGRESS.md、SPEC.md）","checklist.hint.nobox":"{file} 里没有复选框（只认 `- [ ]` / `- [x]`）","checklist.hint.nosection":"{file} › 「{section}」里没有复选框","checklist.hint.create":"让模型新建 PROGRESS.md","checklist.hint.organize":"让模型整理成清单","checklist.hint.specify":"指定文件","checklist.hint.respecify":"重新指定","checklist.hint.off":"不再提示","checklist.ask.prompted":"已发给当前会话","checklist.ask.queued":"当前会话在忙，已排队，等它停下后送到","checklist.ask.board":"当前会话在忙，等它停下再点","checklist.ask.spawned":"已开一个新会话来做","checklist.source.file":"文件（项目相对路径）","checklist.source.section":"小节标题（可选）","checklist.source.save":"保存","checklist.source.cancel":"取消","checklist.source.clear":"恢复默认查找","checklist.error.conflict":"已被其他窗口修改，请刷新后再试","checklist.error.invalidFile":"只接受项目根目录或 docs/ 下已存在的 .md 文件","checklist.error.changed":"清单已经变了，请刷新后再试","away.title":"你离开了 {time}","away.done":"完成 {n}","away.verified":"（{k} 个已验证）","away.failing":"✕ {n} 未通过","away.errors":"! {n} 报错","away.waiting":"{n} 等你处理","away.checklist":"清单","away.reminders":"提醒 {n} 条","away.unanswered":"（{u} 模型未回应）","away.close":"知道了","sidebar.empty.current":"这个项目暂时没有进行中的会话","settings.remindNotLoaded":"提醒功能未加载，修改会在重启 DSH 后生效","inbox.approval":"待审批：{tool}","inbox.allowOnce":"允许一次","inbox.reject":"拒绝","inbox.submit":"提交","inbox.skip":"跳过","inbox.openToAnswer":"打开会话回答","inbox.working":"处理中…","inbox.noEffect":"没有生效，请打开会话处理","inbox.more":"展开","inbox.resume":"续跑","inbox.resumed":"已让这个会话接着做","inbox.resumeElsewhere":"这个会话在另一个 DSH 窗口里运行","inbox.takeover":"开新会话接手","inbox.reminded.one":"提醒 {n} 次","inbox.reminded.other":"提醒 {n} 次","sidebar.action.fixHere":"在原会话修复","inbox.handleHere":"在原会话处理","sidebar.fix.ctxHigh":"上下文 {pct}%，建议新会话","sidebar.fix.running":"会话正在运行，停下后才能发到原会话","sidebar.fix.sent":"已发送","sidebar.fix.previewHead":"以你的身份发到{target}，然后打开它","sidebar.fix.previewTarget":"这个会话","sidebar.fix.previewLoading":"正在准备…","sidebar.row.openHint":"打开 ↗","inbox.failing.title":"未通过","inbox.failing.what":"最后一条验证命令失败，之后没再跑通过","inbox.error.title":"报错","inbox.error.what":"会话停在一次报错上，模型没有继续","inbox.failing.nth":"本轮第 {n} 次","inbox.failing.remindedShort":"已提醒模型 {n} 次，没修好","inbox.hint.failingHanded":"已提醒模型 {n} 次{times}，它没修好就收尾了，现在交给你。","inbox.hint.times":"（{times}）","inbox.hint.failingOff":"模型提醒已关闭，所以直接交给你。","inbox.hint.failingDirect":"Slate 没能先提醒模型，所以直接交给你。","inbox.hint.failingWhen":"命令再跑通过，或这个会话开始下一轮，会自动消失；判断是误报就点「知道了」","inbox.hint.error":"会话停在报错上，模型已经停了，Slate 没法先提醒它，所以直接交给你。这个会话开始下一轮会自动消失；不用处理就点「知道了」","inbox.hint.both":"命令再跑通过、{when}，或你在会话里回复，都会自动消失；点「知道了」两件一起消掉","inbox.detailRemind":"Slate 提醒","inbox.detailRemindFailing":"{kind} · 已提醒模型 {n} 次{times}，没修好 → 交给你","away.minutes.one":"{n} 分钟","away.minutes.other":"{n} 分钟","away.hours.one":"{n} 小时","away.hours.other":"{n} 小时","away.days.one":"{n} 天","away.days.other":"{n} 天","project.mode.label":"工作模式","project.mode.general":"通用任务","project.mode.code":"代码开发","project.mode.auto":"自动","project.mode.autoTag":"{mode}（自动）","project.mode.switchToGeneral":"切为通用任务","project.mode.switchToCode":"切为代码开发","project.mode.resetAuto":"恢复自动识别","project.mode.generalHint":"通用任务模式下，已自动关闭代码检查类提醒","remind.wrong":"这条不对","remind.wrong.title":"哪里不对？","remind.wrong.reason.notCode":"改的不是代码","remind.wrong.reason.isCheck":"这个命令就是验证","remind.wrong.reason.expectedFail":"这次失败在预期之内","remind.wrong.reason.notSame":"不该算同一件事","remind.wrong.reason.wrongMode":"本项目不是代码测试项目","remind.wrong.reason.other":"其他","remind.wrong.notePlaceholder":"补充一句说明（可选）","remind.wrong.submit":"提交反馈","remind.wrong.cancel":"取消","remind.wrong.quickTitle":"顺便加一条规则（立即生效）","remind.wrong.applied":"已记录并生效","remind.wrong.recorded":"已记录","project.rules.btn":"规则 ({n})","project.rules.suggestions":"{n} 条建议","project.rules.empty":"当前项目还没有自定义规则","project.rules.activeTitle":"已生效规则","project.rules.suggestionsTitle":"待采纳建议","project.rules.adopt":"采纳","project.rules.dismiss":"忽略","project.rules.undo":"撤销","project.rules.restore":"恢复","project.rules.disabled":"已撤销","project.rules.source.user":"手动","project.rules.source.learned":"学到","project.rules.source.repo":"仓库","project.rules.fileError":"项目规则文件有误，正在用上一版；修好文件前不会改动规则","project.rules.type.pathClass":"改 {glob} 按{cls}处理","project.rules.type.pathClass.ignore":"改 {glob} 不再提醒跑测试","project.rules.type.pathClass.doc":"改 {glob} 按文档处理（不提醒跑测试）","project.rules.type.pathClass.code":"改 {glob} 按代码处理（改动后需验证）","project.rules.type.verifyCommand":"运行 {cmd} 归为{tier}","project.rules.type.verifyCommand.A":"运行 {cmd} 算作正式验证","project.rules.type.verifyCommand.B":"运行 {cmd} 算作脚本验证","project.rules.type.verifyCommand.none":"运行 {cmd} 不算跑过测试","project.rules.type.probeCommand":"把 {cmd} 当作只读查看命令（失败不报错）","project.rules.type.runnerCoverage":"{runner} 只覆盖 {covers} 的改动","project.rules.type.fileDependency":"改 {from} 后需要重跑 {readBy}","project.rules.type.projectMode":"该项目按{mode}处理","project.rules.type.projectMode.general":"该项目按通用任务处理（不触发代码测试提醒）","project.rules.type.projectMode.code":"该项目按代码开发处理（开启代码测试提醒）","project.rules.class.code":"代码","project.rules.class.doc":"非代码","project.rules.class.ignore":"忽略","project.rules.tier.A":"正式验证","project.rules.tier.B":"脚本验证","project.rules.tier.none":"非验证","settings.learn.title":"规则学习","settings.learn.hint":"默认关闭；关闭时不调用模型。开启后在会话外使用 DSH 默认模型整理历史提醒与你的反馈，主要用于减少误报，不改会话内请求，也不会超出下方 token 上限。","settings.learn.enabled":"开启规则学习","settings.learn.model":"整理所用模型","settings.learn.modelDefault":"跟随 DSH 默认（{model}）","settings.learn.modelNone":"未选择默认模型","settings.learn.pill.decision":"当前：决策模型（推荐）","settings.learn.pill.default":"当前：DSH 默认模型（关思考）","settings.learn.pill.forced":"当前：DSH 默认模型（强制推理）","settings.learn.pill.custom":"当前：手动决策模型","settings.learn.recBanner":"已自动感知到可用决策模型 {model}（毫秒级分类、不触发长思考截断）","settings.learn.useRec":"切换为推荐模型","settings.learn.optDecision.title":"自动使用决策模型","settings.learn.optDecision.badge":"推荐","settings.learn.optDecision.desc":"闭合分类 + 把握度分流，极低开销","settings.learn.optDefault.title":"跟随 DSH 默认模型","settings.learn.optDefault.badge":"关思考","settings.learn.optDefault.sub":"DSH 默认模型（自动关闭思考）","settings.learn.optDefault.desc":"免额外配置，自动请求关闭深度思考","settings.learn.none.title":"跟随 DSH 默认模型","settings.learn.none.sub":"已默认请求关闭深度思考（减少耗时与输出截断）","settings.learn.none.badge":"默认关思考","settings.learn.none.hint":"未在 DSH 中自动检测到决策模型，当前免配置直接复用 DSH 默认模型。如果想获得更快、更省、零截断的分类效果，可让 DSH 帮你配或手动填写：","settings.learn.forced.title":"跟随 DSH 默认模型","settings.learn.forced.sub":"已优先请求最低/关闭思考档位","settings.learn.forced.badge":"模型不支持关闭思考","settings.learn.forced.warn":"当前 DSH 默认模型未开放「关闭思考」档位，整理时可能耗时较长。Slate 已启用 120 秒超时与分批预算保护；建议配置一个决策模型（或切到非推理默认模型）：","settings.learn.askDsh":"让 DSH 帮我配决策模型","settings.learn.askDshHint":"已在新会话中启动引导（不读写你的密钥原文）；配好回到本页将自动重新检测。","settings.learn.askDshUnavailable":"当前环境暂不支持自动打开引导会话，请复制下方提示词手动发起，或使用手动配置。","settings.learn.assist.title":"让 DSH 帮我配决策模型","settings.learn.assist.intro":"将在所选工作区用所选模型新建一个会话并发送下方引导提示词（全程不读写你的密钥原文）。配好切回本页后会自动重新检测。","settings.learn.assist.loading":"正在读取工作区与可用模型…","settings.learn.assist.workspace":"新建会话所在工作区","settings.learn.assist.workspaceDefault":"{name}（默认）","settings.learn.assist.workspaceFallback":"默认工作区","settings.learn.assist.model":"本次会话所用模型","settings.learn.assist.modelDefault":"{name}（当前默认）","settings.learn.assist.promptLabel":"将发送的配置提示词预览","settings.learn.assist.start":"新建会话并发送","settings.learn.assist.opening":"正在新建会话…","settings.learn.assist.close":"取消","settings.learn.assist.copy":"复制提示词","settings.learn.assist.copied":"已复制配置提示词，粘贴到任意 DSH 会话即可开始引导；配好切回本页将自动重新检测。","settings.learn.assist.copyFailed":"复制提示词失败，请手动选中上方预览文本复制。","settings.learn.assist.failed":"未能启动引导会话：{reason}。你可以点击「复制提示词」手动发起。","settings.learn.assist.unavailable":"当前环境不支持自动新建会话，请点击「复制提示词」后在任意 DSH 会话中粘贴发送。","settings.learn.manualOpen":"手动配置 ▸","settings.learn.manualClose":"收起手动配置 ▾","settings.learn.rescan":"重新检测","settings.learn.rescanning":"检测中…","settings.learn.rescanFound":"已检测到决策模型 {model}","settings.learn.rescanNone":"未检测到决策模型，继续跟随 DSH 默认模型","settings.learn.manual.title":"手动指定决策模型（OpenAI 兼容接口）","settings.learn.manual.hint":"留空则继续用 DSH 默认模型","settings.learn.manual.baseUrl":"Base URL","settings.learn.manual.model":"模型 ID","settings.learn.manual.apiKey":"API Key 或环境变量名（存放在本地配置，不入日志）","settings.learn.manual.apiKeyPlaceholder":"输入 API Key 或填写环境变量名，如 DECISION_API_KEY","settings.learn.manual.savedKeyPlaceholder":"已保存密钥（留空则保持不变）","settings.learn.manual.testHint":"启用前会先测试 1 次分类连通性","settings.learn.manual.test":"测试连接","settings.learn.manual.testing":"测试中…","settings.learn.manual.testOk":"✓ 连接成功（延迟 {ms}ms，支持闭合分类）","settings.learn.manual.testOkProb":"✓ 连接成功（延迟 {ms}ms，支持闭合分类与校准把握度）","settings.learn.manual.testFail":"连接测试失败：{message}","settings.learn.manual.saveEnable":"测试并启用","settings.learn.decisionModeLine":"模式：决策模型闭合分类（低耗时、无思考链截断）","settings.learn.lastRunDecision":"上次整理 {time} · 耗时 {sec} 秒 · {n} 次分类","settings.learn.fallbackNotice":"决策模型暂不可用，本次已自动回退到 DSH 默认模型（关思考）完成整理","settings.learn.confidence":"把握度 {pct}%","settings.learn.frequency":"整理频率","settings.learn.freq.daily":"每天","settings.learn.freq.3days":"每 3 天","settings.learn.freq.weekly":"每周","settings.learn.freq.manual":"仅手动","settings.learn.caps":"每次上限 {in} 输入 · {out} 输出 · 每月 {month} token","settings.learn.lastRun":"上次整理 {time} · 输入 {in} / 输出 {out} token","settings.learn.neverRun":"尚未整理","settings.learn.monthUsed":"本月已用 {used} / {month} token","settings.learn.runNow":"现在整理","settings.learn.running":"正在整理…","settings.learn.runDone":"整理完成：生效 {applied} · 建议 {suggestions} · 观察 {watching}","settings.learn.runPartial":"已整理部分内容（生效 {applied} · 建议 {suggestions} · 观察 {watching}），达到本次上限，剩余将在下次继续","settings.learn.runFailed":"整理未完成：{message}","settings.learn.err.MAX_TOKENS":"模型输出达到上限而被截断（若使用的是深度思考/推理模型，思考过程可能占满输出上限；可在 DSH 默认模型设置中切换非推理模型，或在插件配置文件中调高单次输出上限）","settings.learn.err.TIMEOUT":"模型请求超时，请稍后重试","settings.learn.err.BAD_JSON":"模型返回内容格式无效，未能解析为规则结果","settings.learn.err.ABORTED":"本次整理已取消","settings.learn.err.NO_MODEL":"未选择默认模型，请先在 DSH 中配置默认模型","settings.learn.err.NO_SERVICE":"模型服务当前不可用，请检查 DSH 模型配置","settings.learn.err.MONTHLY_CAP":"已达到本月整理上限","settings.learn.err.TOKEN_CAP":"已达到单次整理上限","settings.learn.err.INSECURE_URL":"决策模型地址必须以 https 开头（http 只允许本机地址）","settings.learn.err.LLM_FAILED":"模型调用失败，请检查模型配置或网络后重试","settings.learn.disableApplied":"先不用学到的规则（保留，不删除）","settings.learn.learnedHeader":"Slate 学到了什么","settings.learn.scopeGlobal":"全局","settings.learn.confirmTitle":"需要你点一下确认","settings.learn.activeTitle":"已记住的规则","settings.learn.remember":"好的，记住","settings.learn.skip":"不用","settings.learn.techDetails":"技术详情 ▸","settings.learn.hideDetails":"收起详情 ▾","settings.learn.detailLine":"作用域：{scope} · 规则：{expr}","settings.learn.target.files":"这些文件","settings.learn.target.folder":"{name} 文件夹","settings.learn.target.ext":"{ext} 文件","settings.learn.target.dirExt":"{dir} 里的 {ext} 文件","settings.learn.plain.pathClass.ignore.project":"在 {scope} 里改 {target}时，别再提醒我“没跑测试”","settings.learn.plain.pathClass.ignore.global":"在所有项目里改 {target}时，别再提醒我“没跑测试”","settings.learn.plain.pathClass.doc.project":"在 {scope} 里改 {target}时，不当成改代码","settings.learn.plain.pathClass.doc.global":"在所有项目里，改 {target}时不当成改代码","settings.learn.plain.pathClass.code.project":"在 {scope} 里改 {target}时，按改代码处理（改后提醒跑测试）","settings.learn.plain.pathClass.code.global":"在所有项目里改 {target}时，按改代码处理（改后提醒跑测试）","settings.learn.plain.verifyCommand.A.project":"在 {scope} 里运行 {cmd} 时，算作跑过正式测试","settings.learn.plain.verifyCommand.A.global":"在所有项目里运行 {cmd} 时，算作跑过正式测试","settings.learn.plain.verifyCommand.B.project":"在 {scope} 里运行 {cmd} 时，算作跑过脚本检查","settings.learn.plain.verifyCommand.B.global":"在所有项目里运行 {cmd} 时，算作跑过脚本检查","settings.learn.plain.verifyCommand.none.project":"在 {scope} 里运行 {cmd} 时，不算跑过测试","settings.learn.plain.verifyCommand.none.global":"在所有项目里运行 {cmd} 时，不算跑过测试","settings.learn.plain.probeCommand.project":"在 {scope} 里运行 {cmd} 只当查看信息，失败不报错","settings.learn.plain.probeCommand.global":"在所有项目里运行 {cmd} 只当查看信息，失败不报错","settings.learn.plain.runnerCoverage.project":"在 {scope} 里，{runner} 只负责检查 {target} 的改动","settings.learn.plain.runnerCoverage.global":"在所有项目里，{runner} 只负责检查 {target} 的改动","settings.learn.plain.fileDependency.project":"在 {scope} 里改了 {target} 后，需要重跑 {readBy}","settings.learn.plain.fileDependency.global":"在所有项目里改了 {target} 后，需要重跑 {readBy}","settings.learn.plain.projectMode.code":"把 {scope} 当作代码项目，开启“改代码后提醒跑测试”","settings.learn.plain.projectMode.general":"把 {scope} 当作通用任务项目，关闭“改代码后提醒跑测试”","settings.learn.summary":"已记住 {applied} · 待确认 {suggestions} · 观察中 {watching}","settings.learn.bugs":"给开发者 {n} 条","settings.learn.copyBugs":"复制","settings.learn.copied":"已复制","settings.learn.mem0Note":"提示：当前已装的 Mem0 未声明排除学习请求","settings.learn.empty":"还没有学到的规则","overlay.ariaLabel":"Slate 项目文档与交接浮窗","overlay.defaultProject":"当前项目","overlay.projectSelect":"切换项目","overlay.loadFailed":"读取项目文档状态失败","overlay.actionFailed":"操作失败","overlay.error.unavailable":"文档托管服务暂未就绪","overlay.error.invalidProject":"未找到对应的项目记录","overlay.error.invalidParams":"操作参数无效，请刷新后重试","overlay.mode.managed":"Slate 托管","overlay.mode.docsDetected":"已检测到 docs/","overlay.autonomy.auto":"全自动","overlay.autonomy.default":"默认","overlay.autonomy.confirm":"每次确认","overlay.headline.attention":"有 {n} 件事需要确认","overlay.headline.ready":"项目文档与交接都正常","overlay.headline.calm":"按计划推进中","overlay.tab.overview":"总览","overlay.tab.docs":"文档","overlay.tab.rules":"规则","overlay.tab.eco":"联动","overlay.handoff.toast":"已给 {project} 的新对话交接好了","overlay.handoff.backfillTitle":"交接时自动补齐了近期进展","overlay.handoff.backfillNote":"同步写回托管文档后，后续新对话可直接沿用。","overlay.handoff.recentSession":"新开会话","overlay.badge.pending":"待你确认","overlay.badge.conflict":"并行改动","overlay.badge.backfill":"待写回","overlay.badge.backfilled":"含自动补齐","overlay.badge.synced":"已同步","overlay.badge.delivered":"已交接","overlay.overview.attentionTitle":"需要确认","overlay.overview.attentionCount":"{n} 项待处理","overlay.overview.handoffTitle":"最近交接","overlay.overview.noneYet":"暂无记录","overlay.overview.handoffEmpty":"下次开新对话时，Slate 会把规范、约束和进展安静带过去。","overlay.overview.modulesTitle":"更多分栏","overlay.overview.modulesHint":"点一下切到对应页","overlay.overview.docsSub":"规范 {spec} · 上下文 {context} · 决策 {decision} · 进展 {progress}","overlay.overview.rulesSub":"{rules} 条规则生效 · {inj} 条注入记录","overlay.conflict.title":"{file} 正被多个会话同时改动","overlay.conflict.sessions":"涉及会话：{sessions}","overlay.conflict.keepGoing":"知道了，继续","overlay.conflict.ignore":"不再提醒","overlay.docs.storageTitle":"文档与自主度","overlay.docs.activeItems":"{n} 条有效内容","overlay.docs.managedDesc":"写操作通过 Slate 排队保存，不直接改动工作区文件，随时可按条撤销。","overlay.docs.detectedDesc":"工作区已有 docs/；当前自动记录先保存在 Slate 托管区，不直接覆盖仓库文件。","overlay.docs.autonomyLabel":"修改自主度","overlay.docs.editsTitle":"最近改动记录","overlay.docs.editsCount":"{n} 条记录","overlay.docs.noEdits":"还没有自动记录的文档改动。","overlay.docs.showDiff":"看改动与来源","overlay.docs.hideDiff":"收起","overlay.docs.undoConflictBanner":"这条改动后来又有新变化，已停下没有覆盖","overlay.docs.undoConflictDetail":"原内容校验为 {expected}，当前为 {current}。为避免误盖最新修改，请先查看完整文档后再决定。","overlay.editStatus.applied":"已保存","overlay.editStatus.pending":"待确认","overlay.editStatus.rejected":"已取消","overlay.editStatus.undone":"已撤销","overlay.editStatus.superseded":"已替换","overlay.editStatus.conflict":"冲突未写入","overlay.sourceLabel":"来源","overlay.rules.injectionsTitle":"最近提醒与交接记录","overlay.rules.injectionsCount":"{n} 条","overlay.rules.noInjections":"还没有交接或提醒记录。","overlay.rules.kindHandoff":"开场交接","overlay.rules.kindReminder":"过程提醒","overlay.rules.muted":"已静音","overlay.rules.promoted":"已存为规则","overlay.rules.showDetail":"展开详情","overlay.rules.sentText":"实际发给 AI 的内容","overlay.rules.activeTitle":"项目规则","overlay.rules.activeCount":"{n} 条生效","overlay.rules.noRules":"还没有固定规则，可在下方直接添加。","overlay.rules.sourceManual":"手动添加","overlay.rules.sourceAuto":"整理生成","overlay.rules.stateOn":"生效中","overlay.rules.stateOff":"已关闭","overlay.rules.addPlaceholder":"加一条项目规则（回车保存）…","overlay.eco.handoffKey":"折叠与交接","overlay.eco.syncKey":"记忆同步","overlay.eco.reserveKey":"协同分工","overlay.eco.strataDesc":"结合上下文水位与折叠节奏安排开场交接，不重复塞入旧提示。","overlay.eco.strataReserve":"只读检测 Strata 服务状态；后续可联动更细的阶段边界。","overlay.eco.mem0Desc":"项目决策变更后会通知 Mem0 核对旧记忆，避免与最新决定打架。","overlay.eco.mem0Reserve":"项目事实由 Slate 统一维护，Mem0 专注个人习惯与跨项目经验。","overlay.section.spec":"规范 (Spec)","overlay.section.context":"上下文 (Context)","overlay.section.decision":"决策 (Decision)","overlay.section.progress":"进展 (Progress)","overlay.modal.title":"完整项目文档（只读浏览）","overlay.modal.verifyCmd":"验证命令：","overlay.modal.expectedPass":"参考通过数：","overlay.modal.terms":"统一术语：","overlay.modal.notes":"补充说明：","overlay.modal.emptySection":"「{section}」里还没有内容。","overlay.doc.superseded":"已过期","overlay.action.approve":"同意保存","overlay.action.reject":"取消","overlay.action.undo":"撤销","overlay.action.syncBackfill":"同步写回","overlay.action.reinject":"再提醒一次","overlay.action.promoteRule":"存成规则","overlay.action.mute":"以后别拦这条","overlay.action.unmute":"恢复提醒","overlay.action.openArchive":"查看归档","overlay.action.promoteMem0":"设为 Mem0 全局偏好","overlay.action.promotedMem0":"已同步全局","overlay.action.queuedMem0":"排队待入库","overlay.action.resyncMem0":"重新同步","overlay.action.enable":"打开","overlay.action.disable":"关闭","overlay.action.deleteRule":"删除","overlay.action.addRule":"+ 添加","overlay.action.viewFullDocs":"查看完整文档 ›","overlay.action.fullDocsShort":"文档 ›","overlay.action.close":"关闭","overlay.action.retry":"重试","overlay.action.dismiss":"知道了","overlay.notice.approved":"已同意并保存到托管文档","overlay.notice.rejected":"已取消这条改动","overlay.notice.testRegression":"通过数量低于上次（上次 {expected}，当前 {observed}），已拦下保存","overlay.notice.evidenceMismatch":"填报的通过数（{observed}）与最近测试记录（{expected}）不一致，已拦下保存","overlay.notice.missingPassingEvidence":"缺少通过验证记录（需至少 {expected} 项通过），暂不能保存","overlay.notice.cannotLowerExpectedPass":"不能下调已有通过标准（当前要求至少 {expected} 项通过）","overlay.notice.quoteNotFound":"对话里未找到对应的用户原话，暂不能保存规范改动","overlay.notice.conflictBlocked":"内容版本冲突，未能直接写入，已刷新最新状态","overlay.notice.notPending":"这条待确认改动已处理或不存在，已刷新列表","overlay.notice.notApplied":"这条改动当前不是已保存状态，无法撤销","overlay.notice.nothingToUndo":"没有可撤销的改动记录","overlay.notice.duplicateTargetId":"存在重复的目标决策标识，已中止保存","overlay.notice.ruleNotFound":"没有找到对应的项目规则，已刷新列表","overlay.notice.injNotFound":"没有找到这条提醒或交接记录，已刷新列表","overlay.notice.handoffNotFound":"没有找到对应的补齐交接记录，已刷新列表","overlay.notice.emptyRuleText":"规则正文不能为空","overlay.notice.undone":"已撤销这条改动","overlay.notice.synced":"已把补齐的进展写回托管文档","overlay.notice.conflictResolved":"已记下这次确认","overlay.notice.conflictIgnored":"已忽略这条并行改动提醒","overlay.notice.autonomySaved":"已切换为「{level}」","overlay.notice.ruleEnabled":"已打开这条规则","overlay.notice.ruleDisabled":"已关闭这条规则","overlay.notice.ruleDeleted":"已删除这条规则","overlay.notice.ruleAdded":"新规则已添加并生效","overlay.notice.injMuted":"已将这条记录设为静音","overlay.notice.injUnmuted":"已取消这条记录的静音","overlay.notice.injPromoted":"已保存为项目规则","overlay.notice.reinjected":"已排队在下一步提醒当前会话","overlay.notice.reinjectBlocked":"当前会话暂时无法接收重复提醒","overlay.notice.noOpenSession":"当前会话暂不可用，或不属于所选项目","overlay.docs.unverifiedTitle":"未重新核对的外部修改","overlay.docs.unverifiedBadge":"未经核对","overlay.docs.unverifiedDesc":"以下仓库文档在 Slate 之外被修改过，重读或确认后可刷新校验状态：","overlay.docs.pathsLabel":"映射文件：","overlay.docs.openQuestionsLabel":"待确认问题：","overlay.action.ackExternalEdits":"已知悉，刷新校验","overlay.action.initRepoDocs":"帮它建一份 docs/","overlay.action.reinitRepoDocs":"查看 docs/ 初始化预览","overlay.notice.externalEditsAcked":"已确认外部改动并刷新校验","overlay.notice.missingRepoRoot":"未找到项目工作区目录，暂无法扫描或写入","overlay.notice.repoRootMismatch":"当前工作区目录与已绑定仓库不一致，已阻止写入","overlay.notice.initParamsMismatch":"初始化选项已变化，请先刷新预览后再确认写入","overlay.notice.extPartialMismatch":"部分文件在操作期间又有新改动，已保留在提醒列表中","overlay.notice.initTokenInvalid":"初始化确认凭证已失效或已使用，请重新预览","overlay.notice.initApplied":"已写入 {n} 个文件到仓库（未执行 git commit）","overlay.extKind.modified":"外部改过","overlay.extKind.added":"外部新增","overlay.extKind.deleted":"已被删除","overlay.extSection.spec":"规范","overlay.extSection.context":"上下文","overlay.extSection.decision":"决策","overlay.extSection.progress":"进展","overlay.extSection.rules":"规则","overlay.extSection.doc":"文档","overlay.eco.docsBridgeTitle":"仓库 docs/ 文档","overlay.eco.docsBridgeReady":"已关联","overlay.eco.docsBridgeNone":"未建立","overlay.eco.docsBridgeDesc":"可将项目规范、上下文、决策、进展与规则同步到仓库 docs/ 目录；需你在预览后人工确认才会写入。","overlay.eco.contractsTitle":"实时接口连接与统计","overlay.eco.contractLinked":"已连接 {v}","overlay.eco.contractOff":"未开启","overlay.eco.statsArchive":"已关联归档","overlay.eco.statsSuperseded":"决策失效通知","overlay.eco.statsPromoted":"升级全局偏好","overlay.rules.recurringTitle":"跨项目常出现规则","overlay.rules.recurringDesc":"仅在你点击确认后才写入 Mem0 全局偏好，不会自动修改其它项目：","overlay.rules.recurringProjects":"已在 {n} 个项目出现","overlay.rules.mutedTitle":"已屏蔽的提醒策略","overlay.rules.mutedCount":"{n} 条","overlay.rules.sourceLearned":"决策学习","overlay.notice.mem0PromotedAdd":"已写入 Mem0 全局偏好","overlay.notice.mem0PromotedDedup":"Mem0 已有相近全局偏好，已跳过重复写入","overlay.notice.mem0PromotedQueued":"已排队等待同步到 Mem0 全局偏好","overlay.notice.mem0Unavailable":"Mem0 同步服务当前未启用或不可用","overlay.notice.mem0Unconfirmed":"需要人工确认后才可写入 Mem0 全局偏好","overlay.notice.mem0Unsafe":"规则内容为空或含有本地路径，已停止写入全局偏好","overlay.notice.mem0LocalSaveFailed":"已写入 Mem0 全局偏好，但本地记录保存未成功，请刷新确认","overlay.notice.ruleInactive":"这条规则已停用，无法升级为全局偏好","overlay.notice.ruleTextMismatch":"规则内容在确认期间发生了变化，已刷新列表","overlay.notice.cannotMuteHandoff":"开场交接条不支持按提醒规则屏蔽","overlay.notice.mutePolicySaved":"已设为以后不再提醒同类内容","overlay.notice.mutePolicyRemoved":"已恢复该条提醒","overlay.archive.title":"Strata 对话归档（只读）","overlay.archive.loading":"正在读取归档…","overlay.archive.partial":"内容较长，仅展示前段摘录","overlay.archive.rotated":"这条归档已随 Strata 对话轮转清理，暂不可查看全文。","overlay.archive.missing":"暂未找到对应的 Strata 归档条目。","overlay.archive.unavailable":"Strata 归档服务当前未连接或已关闭。","overlay.archive.invalidRef":"归档引用格式无效，已跳过读取。","overlay.archive.forbidden":"这条归档不属于当前项目，已阻止读取。","overlay.archive.error":"读取 Strata 归档失败，请稍后重试。","overlay.initModal.title":"为项目建一份 docs/（五步预览与确认）","overlay.initModal.stepScan":"1. 扫描项目","overlay.initModal.stepConflicts":"2. 处理已有文件","overlay.initModal.stepEstimate":"3. 体量估算与待确认问题","overlay.initModal.stepPreview":"4. 分段文件预览","overlay.initModal.stepConfirm":"5. 确认写入（不运行 git commit）","overlay.initModal.detectedCmd":"识别到的验证命令：","overlay.initModal.noneFound":"无","overlay.initModal.agentsNote":"默认完全不改动 AGENTS.md / CLAUDE.md。","overlay.initModal.agentsUntouched":"保持 AGENTS.md / CLAUDE.md 原样（默认）","overlay.initModal.agentsAppend":"在末尾附一行指向 docs/.slate.json 的说明","overlay.initModal.progressKeep":"保留根目录现有的 PROGRESS.md","overlay.initModal.progressMigrate":"汇总迁移到 docs/PROGRESS.md","overlay.initModal.existingFound":"发现已有非空文件：","overlay.initModal.existingMerge":"保留并合并现有仓库文档（默认）","overlay.initModal.existingOverwrite":"用当前托管记录覆盖已有文件","overlay.initModal.estimatedChars":"预计生成 {files} 个文件，约 {chars} 字（约 {tokens} tokens）","overlay.initModal.migratedItems":"保留并转入已有条目 {n} 条","overlay.initModal.refreshPreview":"刷新预览","overlay.initModal.confirmWrite":"确认写入以上文件","overlay.initModal.writing":"正在写入…"};
      const en = {"app.title":"Projects","app.description":"Session status across your workspaces, grouped by project","shell.loading":"Loading…","shell.empty":"No sessions yet","shell.unavailable":"Status unavailable","error.requestFailedHttp":"Request failed ({endpoint}): HTTP {status}","error.requestFailed":"Request failed ({endpoint})","dock.short.error.one":"{n} error","dock.short.error.other":"{n} errors","dock.short.approval":"{n} to approve","dock.short.question":"{n} to answer","dock.short.failing":"{n} failing","dock.short.interrupted":"{n} stopped","dock.short.running":"{n} running","dock.short.ready":"Ready","dock.short.unavailable":"Unavailable","dock.full.error":"Slate · {title} hit an error","dock.full.approval":"Slate · {title} needs approval","dock.full.question":"Slate · {title} needs an answer","dock.full.failing":"Slate · {title} is failing","dock.full.interrupted":"Slate · {title} stopped","dock.full.done":"Slate · {title} is done","dock.full.multi":"Slate · {n} sessions need you","dock.full.running.one":"Slate · {n} session running","dock.full.running.other":"Slate · {n} sessions running","dock.full.ready":"Slate · Nothing needs you","dock.full.unavailable":"Slate · Status unavailable","dock.unavailableHint":"Session status could not be read just now; it retries on its own.","dock.state.error":"Error","dock.state.approval":"Needs approval","dock.state.question":"Needs answer","dock.state.failing":"Failing","dock.state.interrupted":"Stopped","dock.card.title":"Slate · Sessions","dock.card.summary":"Running {running} · Recently done {done}","dock.card.openPanel":"Open panel","dock.card.settings":"Settings","dock.short.unanswered":"{n} for you","dock.full.unanswered":"Slate · {title} needs a look from you","dock.state.unanswered":"For you","dock.short.m1Pending":"{n} pending","dock.full.m1Pending":"Slate · {n} doc or handoff items need a look","settings.title":"Slate","settings.subtitle":"Watches session status and checks across your workspaces, grouped by project, and reminds the working model when something is off.","settings.card.refresh":"Refresh","settings.refreshSeconds":"Refresh","settings.refresh.10":"10 s","settings.refresh.30":"30 s","settings.refresh.60":"60 s","settings.refresh.300":"5 min","settings.refresh.0":"Manual","settings.refreshHint":"Approvals, errors and turn ends update right away; this only sets how often all sessions are checked. Paused while the window is in the background. Watching makes no model calls and uses no conversation tokens; only a reminder adds one short note to that session.","settings.recentDoneHours":"Keep done for","settings.recent.2":"2 hours","settings.recent.24":"24 hours","settings.recent.72":"3 days","settings.card.dock":"Status bar","settings.dockEnabled":"Show in status bar","settings.dockDetails":"Show details in the status bar","settings.dockDetailsHint":"On: the status bar always shows the full details. Off: it shows a short status, and a new notice stays for 8 seconds before moving into the hover card. Display only. Applies immediately.","settings.card.interop":"Works with","settings.family.state.linked":"Linked","settings.family.state.installed":"Installed","settings.family.state.absent":"Not installed","settings.family.strata.linked":"the board shows each session's context usage","settings.family.strata.installed":"context usage appears once Strata is updated","settings.family.strata.absent":"install it to show each session's context usage","settings.family.mem0.linked":"the board shows the project background","settings.family.mem0.installed":"the project background appears once Mem0 is updated","settings.family.mem0.absent":"install it to show the project background","settings.family.strata.linkedV2":"the board shows each session's context usage, and sessions are reminded to write a hand-off before they fold","settings.family.strata.installedNew":"this Slate can't read the newer Strata; update Slate to show context usage","settings.family.strata.installedError":"Strata could not be read; it is checked again on the next refresh","settings.family.mem0.installedOff":"Mem0 is off or not on per-project local storage, so no project background","settings.family.mem0.installedNew":"this Slate can't read the newer Mem0; update Slate to show the project background","settings.family.mem0.installedError":"Mem0 could not be read; it is checked again on the next refresh","settings.save":"Save settings","settings.saving":"Saving…","settings.unsaved":"Unsaved changes","settings.discard":"Discard","settings.saved":"Saved","settings.reset":"Restore defaults","settings.resetConfirm":"Restore all defaults?","settings.resetDone":"Defaults restored","settings.saveFailed":"Could not save settings.","settings.restartHint":"Takes effect after restarting DSH","settings.readOnly":"This configuration is read-only here.","settings.loading":"Loading…","settings.card.remind":"Remind the model","settings.remindLevel":"Reminder level","settings.level.off":"Off","settings.level.restrained":"Light","settings.level.standard":"Standard","settings.level.active":"Active","settings.level.default":"Default","settings.levelDesc.sep":": ","settings.levelDesc.off":"no reminders; problems only show on the board.","settings.levelDesc.restrained":"Reminds the model in these cases: code changed but not tested; tested but not passing; changed again after testing; failing again and again, retrying over and over; the same file changed by another session; something that passed before fails again. If the model is about to say it's done without testing, it is stopped and reminded once first. Sessions that have already stopped are left alone. At most 2 reminders per problem.","settings.levelDesc.standard":"Everything in Light. Also, when the work is done, it reminds the model to tick finished items in a checklist such as PROGRESS.md; when the context is nearly full, it reminds it to write a hand-off first (needs Strata). Problems found while a session is running are reminded right away. At most 2 reminders per problem.","settings.levelDesc.active":"Everything in Standard. Also, a problem found after a session has stopped wakes it up to deal with it. Retrying over and over is flagged after 2 failures. At most 3 reminders per problem.","settings.levelDesc.custom":"Custom","settings.levelDesc.customBase":" (from {level})","settings.levelDesc.customBody":"{types} · retries after {n} · at most {m}.","settings.levelDesc.customNone":"no reminders","settings.typesJoin":"; ","settings.remindHint":"When Slate spots a problem, it appends one short reminder to that session, marked as not from you. If the same problem still has no response after the limit, it is handed to you: the session shows under \"Needs you\" on the board, marked ↑. Nothing is added when there is no problem.","settings.wake.warn":"⚠ Active wakes sessions to deal with problems while you are away. They run many more turns and use noticeably more tokens.","settings.wake.spacing":"Time between wakes","settings.wake.first":"After the first, wait","settings.wake.then":"minutes, then","settings.wake.upTo":"more minutes each time, up to","settings.wake.hours":"hours","settings.wake.max":"Wake the same session at most","settings.wake.maxUnit":"times; resets when you message it","settings.custom":"Custom","settings.customOffHint":"Off sends no reminders; pick a level to adjust each kind.","settings.kind.failing":"Tests not passing","settings.kind.stale":"Not retested after changes","settings.kind.gap":"No tests run","settings.kind.loop":"Retrying over and over","settings.kind.conflict":"Same file, several sessions","settings.kind.regress":"Tests failing again","settings.kind.relay":"Time to write a hand-off","settings.kind.recon":"Time to tick the checklist","settings.kindList.failing":"tests not passing","settings.kindList.stale":"not retested after changes","settings.kindList.gap":"no tests run","settings.kindList.loop":"retrying over and over","settings.kindList.conflict":"same file, several sessions","settings.kindList.regress":"tests failing again","settings.kindList.relay":"time to write a hand-off","settings.kindList.recon":"time to tick the checklist","settings.kindHint.failing":"A check failed and the turn is ending before it passes again","settings.kindHint.stale":"Code changed after a check passed, and the old result is still being relied on","settings.kindHint.gap":"Code changed and the turn is ending without a check","settings.kindHint.loop":"The same check keeps failing with new arguments, or across turns; a turn that keeps ending on the same failure is handled by \"Tests not passing\"","settings.kindHint.conflict":"Another session is editing the same file","settings.kindHint.regress":"A check that passed in another session fails here","settings.kindHint.relay":"Context is near Strata's fold line; ask for a hand-off","settings.kindHint.recon":"Checks passed at the end of a turn; ask to tick the checklist","settings.loopThreshold":"Retrying over and over: failures before it counts","settings.maxRepeats":"Hand a problem to you after reminding it","settings.times":"{n} times","settings.timesOne":"{n} time","settings.backToPreset":"Back to the \"{level}\" preset","settings.otherSessionAction":"When another session has a problem","settings.other.board":"Board only","settings.other.send":"Send to that session","settings.other.spawn":"Start a new session","settings.defaultSuffix":" (default)","settings.otherDesc.board":"Leaves that session alone; it is only marked on the board and in the reminder log.","settings.otherDesc.send":"Queued for that session and delivered with its next turn; only Active wakes an idle session.","settings.otherDesc.spawn":"Opens a new session that takes over with the problem and a hand-off.","settings.otherScope":"All three apply only to active sessions in this window; other sessions are only marked on the board.","settings.card.board":"Board","settings.awaySummary":"Show a summary when you come back","settings.checklist":"Checklist","settings.checklistRow":"{project} · {file} › {section}","settings.checklistRowFile":"{project} · {file}","settings.checklistClear":"Clear","settings.checklistHint":"Checklists only count checkboxes (- [ ] / - [x]) and are looked up in the project root and docs/ in this order: your choice → MAINTENANCE.md → PROGRESS.md → SPEC.md.","settings.checklistRestoreHints":"Restore all checklist hints","settings.checklistHintsRestored":"Checklist hints restored","settings.checklistFailed":"That did not work; try again later","sidebar.view.current":"This project","sidebar.view.all":"All","sidebar.view.label":"View","sidebar.updated":"Updated {time}","sidebar.updatedFailed":"Refresh failed","sidebar.refresh":"Refresh","sidebar.time.justNow":"just now","sidebar.time.minutesAgo":"{n} min ago","sidebar.state.error":"Error","sidebar.state.approval":"Needs approval","sidebar.state.question":"Needs answer","sidebar.state.failing":"Failing","sidebar.state.interrupted":"Stopped","sidebar.state.running":"Running","sidebar.state.done":"Done","sidebar.state.idle":"Idle","sidebar.line2.approval":"Needs approval: {text}","sidebar.line2.question":"Needs answer: {text}","sidebar.line2.questionBare":"Waiting for an answer","sidebar.line2.error":"Error: {text}","sidebar.line2.interrupted":"Last run did not finish","sidebar.line2.milestone":"Phase: {text}","sidebar.section.attention":"Needs attention ({n})","sidebar.section.running":"Running ({n})","sidebar.section.recentDone":"Recently done ({n})","sidebar.background.source":"From DSH-Mem0","sidebar.empty.all":"Nothing running","sidebar.empty.noProject":"Nothing to show for this session yet","sidebar.ratio.title":"Context {n}% (read {time})","sidebar.ratio.titleNoTime":"Context {n}%","sidebar.more":"More actions","sidebar.menu.open":"Open session","sidebar.menu.saveMemory":"Save to memory","sidebar.menu.savedMemory":"Saved","sidebar.detail.loading":"Loading…","sidebar.detail.failed":"Could not load details","sidebar.detail.retry":"Retry","sidebar.detail.checks":"Checks","sidebar.detail.viewOutput":"View output","sidebar.detail.outputLoading":"Reading output…","sidebar.detail.outputUnavailable":"Output is no longer available","sidebar.detail.outputTruncated":"Long output, showing the first 64 KiB","sidebar.detail.copy":"Copy","sidebar.detail.copied":"Copied","sidebar.detail.collapse":"Hide","sidebar.detail.changes.one":"{n} file changed +{added} −{removed}","sidebar.detail.changes.other":"{n} files changed +{added} −{removed}","sidebar.detail.todo":"To-dos","sidebar.detail.todo.completed":"Done","sidebar.detail.todo.inProgress":"In progress","sidebar.detail.todo.pending":"Not started","sidebar.detail.folds":"Phases","sidebar.detail.empty":"No more details yet","sidebar.action.open":"Open session","sidebar.action.fix":"Fix in new session","sidebar.action.dispatch":"Send to this session…","sidebar.action.dispatchPlaceholder":"Describe the task in one line","sidebar.action.dispatchSend":"Send","sidebar.action.dispatchCancel":"Cancel","sidebar.action.working":"Sending…","sidebar.action.failed":"Not sent: {message}","sidebar.nav.archived":"This session is archived and cannot be opened","sidebar.nav.missing":"This session was deleted or is unavailable","sidebar.nav.failed":"Could not open this session","sidebar.project.unassigned":"No project","sidebar.error.generic":"Try again later","sidebar.error.stateUnreadable":"This project's data file can't be read; nothing was saved so it isn't overwritten","sidebar.error.stateNewer":"This project's data was saved by a newer version of this plugin; update it first. Nothing was saved","sidebar.error.rulesUnreadable":"The rules file has an error; rules stay unchanged until it's fixed","sidebar.error.historyIncomplete":"The rules history no longer reaches that version, so it can't be restored","session.untitled":"Session {id}","sidebar.background.label":"Background","project.sessions.one":"{n} session","project.sessions.other":"{n} sessions","board.need":"Needs you ({n})","board.remindLog":"Slate reminders ({n})","board.remindLog.sub":"{e} for you · {u} waiting on the model","board.remindLog.done":"Handled {n}","board.remindLog.ack":"Got it","board.remindLog.expand":"Details","board.remindLog.collapse":"Hide","board.remindLog.nth":"Reminder {n}","board.remindLog.off":"Model reminders are off; problems show only on the board (Settings › Reminder level).","board.remindLog.away":"Since you left ({time})","board.remindLog.earlier":"Earlier","board.done":"Recently done {n}","remind.kind.failing":"Tests not passing","remind.kind.stale":"Not retested after changes","remind.kind.gap":"No tests run","remind.kind.loop":"Retrying over and over","remind.kind.conflict":"Same file, several sessions","remind.kind.regress":"Tests failing again","remind.kind.relay":"Time to write a hand-off","remind.kind.recon":"Time to tick the checklist","remind.rowPrefix":"Slate · ","remind.escalated":"No response, handed to you","remind.off":"Reminders are off","remind.takenOverBy":"Taken over by \"{title}\"","remind.delivery.queued":"Queued","remind.delivery.delivered":"Delivered","remind.delivery.board":"Board only","remind.delivery.sent":"Sent to \"{title}\"","remind.delivery.spawned":"New session \"{title}\"","remind.delivery.expired":"No longer applies","remind.response.pending":"Waiting","remind.response.none":"Model didn't respond","remind.response.escalated":"Reminded {n}×, no response → handed to you","remind.response.replied":"You replied in the session","remind.response.acknowledged":"Marked as seen","remind.tag.handed":"For you","remind.tag.waiting":"Waiting on model","remind.tag.handled":"Handled","remind.tag.acked":"Marked as seen · {time}","remind.tag.replied":"You replied in the session · {time}","remind.lookPlease":"take a look","remind.otherSession":"another session","remind.wait.stale":"Model reminded, waiting for it to rerun","remind.wait.staleBare":"Model reminded, waiting for it to rerun the tests","remind.wait.gap":"Model reminded, waiting for it to run a test or build","remind.wait.loop":"Model reminded, waiting for it to stop and try another way","remind.wait.conflict":"Model reminded, waiting for it to check the changes in \"{other}\"","remind.wait.regress":"Model reminded, waiting for it to find out why {runner} fails","remind.wait.failing":"Model reminded, waiting for it to fix and rerun","remind.wait.relay":"Model reminded, waiting for it to write a hand-off","remind.wait.recon":"Model reminded, waiting for it to tick finished items in {file}","remind.lead.stale":"Reminded {n}×, model didn't rerun →","remind.lead.gap":"Reminded {n}×, model didn't run a check →","remind.lead.loop":"Reminded {n}×, model still retrying {runner} →","remind.lead.conflict":"Reminded {n}×, model still editing {file} →","remind.lead.regress":"Reminded {n}×, model didn't look into it →","remind.lead.failing":"Reminded {n}×, still not fixed →","remind.lead.relay":"Reminded {n}×, no hand-off yet →","remind.lead.recon":"Reminded {n}×, nothing ticked →","remind.ask.stale":"ask it to rerun {cmd}","remind.ask.staleBare":"ask it to rerun the tests","remind.ask.gap":"ask it to run a test or build","remind.ask.loop":"ask it to stop and rethink","remind.ask.conflict":"ask it to check the changes in \"{other}\" first","remind.ask.regress":"ask it whether this session broke it","remind.ask.failing":"ask it to fix it and rerun {runner}","remind.ask.relay":"ask it to write a hand-off","remind.ask.recon":"ask it to tick finished items","remind.when.stale":"the model reruns this command","remind.when.staleBare":"the model reruns the tests","remind.when.gap":"the model runs a test or build","remind.when.loop":"the model stops retrying or {runner} passes","remind.when.conflict":"the model stops editing {file} or the other session leaves it for 30 min","remind.when.regress":"{runner} passes here again","remind.when.failing":"{runner} passes here again","remind.when.relay":"the model writes a hand-off or the context folds","remind.when.recon":"the model edits {file}","remind.hint.waiting":"Clears once {when}; a reply from you in that session, or Got it, also clears it","remind.hint.handed":"Clears once {when}, or when you reply in that session","remind.hint.inbox":"Clears once {when}, or when you reply in the session","remind.response.rerun-pass":"Rerun, passed ✓","remind.response.rerun-fail":"Rerun, failed","remind.response.check-pass":"Checked, passed ✓","remind.response.check-fail":"Checked, failed","remind.response.fixed":"Fixed, passed ✓","remind.response.model-replied":"Model replied without rerunning","remind.response.stopped":"Stopped","remind.response.handoff":"Hand-off written ✓","remind.response.ticked":"Ticked ✓","remind.response.lapsed":"No longer applies","remind.envOverride":"Overridden by the DSH_SLATE_REMINDERS environment variable","remind.kind.other":"Reminder","remind.delivery.sentBare":"Sent to that session","remind.delivery.spawnedBare":"New session started","checklist.barLabel":"Checklist {a} / {b} done","checklist.expandAll":"Show all","checklist.collapse":"Collapse","checklist.truncated":"Showing the first 2000 items","checklist.loadFailed":"Couldn't load the checklist","checklist.next":"Next","checklist.dispatched":"Dispatched","checklist.item.done":"done","checklist.item.open":"open","checklist.gap.allDone":"All {n} items done","checklist.gap.beforeDone":"First {n} items done","checklist.gap.before":"{n} more above","checklist.gap.after":"{n} more below","checklist.gap.afterOpen":"{n} more to do","checklist.editHere":"Edit in this session","checklist.editHere.text":"About this item in {file}: \"{text}\" — ","checklist.editHere.busy":"The message box is busy; try again in a moment.","checklist.dispatch.open":"New session","checklist.dispatch.label":"First message of the new session (editable)","checklist.dispatch.brief":"Finish item {n} in {file}: \"{text}\". Run the relevant checks when done, then check this item.","checklist.dispatch.send":"Dispatch","checklist.dispatch.cancel":"Cancel","checklist.hint.nofile":"No checklist found (looked for MAINTENANCE.md, PROGRESS.md and SPEC.md in the project root and docs/)","checklist.hint.nobox":"{file} has no checkboxes (only `- [ ]` / `- [x]` count)","checklist.hint.nosection":"{file} › \"{section}\" has no checkboxes","checklist.hint.create":"Ask the model to create PROGRESS.md","checklist.hint.organize":"Ask the model to make a checklist","checklist.hint.specify":"Choose file","checklist.hint.respecify":"Choose again","checklist.hint.off":"Don't show again","checklist.ask.prompted":"Sent to this session","checklist.ask.queued":"This session is busy; queued for when it stops","checklist.ask.board":"This session is busy. Try again when it stops","checklist.ask.spawned":"Started a new session for it","checklist.source.file":"File (path in the project)","checklist.source.section":"Section heading (optional)","checklist.source.save":"Save","checklist.source.cancel":"Cancel","checklist.source.clear":"Use the default lookup","checklist.error.conflict":"Changed in another window. Refresh and try again","checklist.error.invalidFile":"Only an existing .md file in the project root or docs/ works","checklist.error.changed":"The checklist changed. Refresh and try again","away.title":"You were away {time}","away.done":"{n} done","away.verified":" ({k} verified)","away.failing":"✕ {n} failing","away.errors":"! {n} errors","away.waiting":"{n} waiting for you","away.checklist":"Checklist","away.reminders":"{n} reminders","away.unanswered":" ({u} model didn't respond)","away.close":"Got it","sidebar.empty.current":"Nothing running in this project","settings.remindNotLoaded":"Reminders are not loaded; changes take effect after DSH restarts.","inbox.approval":"Waiting for approval: {tool}","inbox.allowOnce":"Allow once","inbox.reject":"Reject","inbox.submit":"Submit","inbox.skip":"Skip","inbox.openToAnswer":"Open session to answer","inbox.working":"Working…","inbox.noEffect":"That did not take effect. Open the session to handle it.","inbox.more":"Show more","inbox.resume":"Resume","inbox.resumed":"Sent. The session will pick up where it stopped.","inbox.resumeElsewhere":"This session is running in another DSH window","inbox.takeover":"Start a new session to take over","inbox.reminded.one":"reminded {n} time","inbox.reminded.other":"reminded {n} times","sidebar.action.fixHere":"Fix in this session","inbox.handleHere":"Handle in this session","sidebar.fix.ctxHigh":"Context {pct}%, a new session is better","sidebar.fix.running":"The session is running; it can take this once it stops","sidebar.fix.sent":"Sent","sidebar.fix.previewHead":"Sent as you to {target}, which then opens","sidebar.fix.previewTarget":"this session","sidebar.fix.previewLoading":"Preparing…","sidebar.row.openHint":"Open ↗","inbox.failing.title":"Failing","inbox.failing.what":"The last check failed and has not passed since","inbox.error.title":"Error","inbox.error.what":"The session stopped on an error and the model did not go on","inbox.failing.nth":"failure {n} this turn","inbox.failing.remindedShort":"Model reminded {n} times, not fixed","inbox.hint.failingHanded":"The model was reminded {n} times{times} and ended without fixing it, so it is yours now. ","inbox.hint.times":" ({times})","inbox.hint.failingOff":"Model reminders are off, so this comes straight to you. ","inbox.hint.failingDirect":"Slate could not remind the model first, so this comes straight to you. ","inbox.hint.failingWhen":"It goes away when the command passes, or when this session starts its next turn; if it is a false alarm, press Got it","inbox.hint.error":"The session stopped on an error and the model has stopped, so Slate could not remind it first and this comes straight to you. It goes away when this session starts its next turn; if nothing needs doing, press Got it","inbox.hint.both":"Both go away when the command passes, {when}, or you reply in the session; Got it clears both","inbox.detailRemind":"Slate reminders","inbox.detailRemindFailing":"{kind} · model reminded {n} times{times}, not fixed → yours now","away.minutes.one":"{n} minute","away.minutes.other":"{n} minutes","away.hours.one":"{n} hour","away.hours.other":"{n} hours","away.days.one":"{n} day","away.days.other":"{n} days","project.mode.label":"Project mode","project.mode.general":"General task","project.mode.code":"Code project","project.mode.auto":"Auto","project.mode.autoTag":"{mode} (auto)","project.mode.switchToGeneral":"Switch to general task","project.mode.switchToCode":"Switch to code project","project.mode.resetAuto":"Reset to auto","project.mode.generalHint":"Code-check reminders are off in general task mode","remind.wrong":"This is wrong","remind.wrong.title":"What was wrong?","remind.wrong.reason.notCode":"Not a code change","remind.wrong.reason.isCheck":"This command is a check","remind.wrong.reason.expectedFail":"Failure was expected","remind.wrong.reason.notSame":"Not the same issue","remind.wrong.reason.wrongMode":"Not a code-testing project","remind.wrong.reason.other":"Other","remind.wrong.notePlaceholder":"Add a short note (optional)","remind.wrong.submit":"Send feedback","remind.wrong.cancel":"Cancel","remind.wrong.quickTitle":"Also add a rule (applies right away)","remind.wrong.applied":"Recorded and applied","remind.wrong.recorded":"Recorded","project.rules.btn":"Rules ({n})","project.rules.suggestions":"{n} suggested","project.rules.empty":"No custom rules for this project yet","project.rules.activeTitle":"Active rules","project.rules.suggestionsTitle":"Suggested rules","project.rules.adopt":"Apply","project.rules.dismiss":"Dismiss","project.rules.undo":"Undo","project.rules.restore":"Restore","project.rules.disabled":"Disabled","project.rules.source.user":"Manual","project.rules.source.learned":"Learned","project.rules.source.repo":"Repo","project.rules.fileError":"The project rules file has an error; using the previous version. Rules stay unchanged until the file is fixed","project.rules.type.pathClass":"Treat {glob} as {cls}","project.rules.type.pathClass.ignore":"Edits to {glob} won't trigger test reminders","project.rules.type.pathClass.doc":"Treat {glob} as docs/non-code (no test reminders)","project.rules.type.pathClass.code":"Treat {glob} as code (require checks after edits)","project.rules.type.verifyCommand":"Treat {cmd} as {tier}","project.rules.type.verifyCommand.A":"Running {cmd} counts as a full check","project.rules.type.verifyCommand.B":"Running {cmd} counts as a script check","project.rules.type.verifyCommand.none":"Running {cmd} doesn't count as a test check","project.rules.type.probeCommand":"Treat {cmd} as a read-only probe (failures ignored)","project.rules.type.runnerCoverage":"{runner} only covers changes in {covers}","project.rules.type.fileDependency":"Changes to {from} require rerunning {readBy}","project.rules.type.projectMode":"Treat this project as {mode}","project.rules.type.projectMode.general":"Treat this project as general tasks (no code-test reminders)","project.rules.type.projectMode.code":"Treat this project as a code project (enable code-test reminders)","project.rules.class.code":"code","project.rules.class.doc":"non-code","project.rules.class.ignore":"ignore","project.rules.tier.A":"tier A","project.rules.tier.B":"tier B","project.rules.tier.none":"not a check","settings.learn.title":"Rule learning","settings.learn.hint":"Off by default; when off, no model calls are made. When enabled, uses the DSH default model outside sessions to organize past reminders and your feedback, mainly to cut false alarms without changing in-session requests or exceeding the token caps below.","settings.learn.enabled":"Enable rule learning","settings.learn.model":"Model","settings.learn.modelDefault":"Follow DSH default ({model})","settings.learn.modelNone":"No default model selected","settings.learn.pill.decision":"Active: Decision model (recommended)","settings.learn.pill.default":"Active: DSH default (thinking off)","settings.learn.pill.forced":"Active: DSH default (forced reasoning)","settings.learn.pill.custom":"Active: Custom decision model","settings.learn.recBanner":"Detected decision model {model} (millisecond classification, no long-thinking cutoff)","settings.learn.useRec":"Use recommended","settings.learn.optDecision.title":"Use decision model automatically","settings.learn.optDecision.badge":"Recommended","settings.learn.optDecision.desc":"Closed-set classification + confidence routing, minimal overhead","settings.learn.optDefault.title":"Follow DSH default model","settings.learn.optDefault.badge":"Thinking off","settings.learn.optDefault.sub":"DSH default model (thinking disabled automatically)","settings.learn.optDefault.desc":"Zero extra setup; requests thinking disabled automatically","settings.learn.none.title":"Follow DSH default model","settings.learn.none.sub":"Requests thinking disabled by default to reduce latency and cutoffs","settings.learn.none.badge":"Thinking off","settings.learn.none.hint":"No decision model was auto-detected in DSH; reusing the DSH default model with zero setup. For faster, cutoff-free classification, let DSH help configure one or enter it manually:","settings.learn.forced.title":"Follow DSH default model","settings.learn.forced.sub":"Requests the lowest available reasoning level","settings.learn.forced.badge":"Thinking cannot be disabled","settings.learn.forced.warn":"The current DSH default model does not offer a thinking-off level, so runs may take longer. Slate enables a 120s timeout and batch budget guard; configuring a decision model (or a non-reasoning default) is recommended:","settings.learn.askDsh":"Let DSH set up a decision model","settings.learn.askDshHint":"Opened a guided DSH session (never reads or writes your raw keys). Returning to this page will re-detect automatically.","settings.learn.askDshUnavailable":"Guided session dispatch is unavailable here. Copy the prompt below to start manually, or use Manual setup.","settings.learn.assist.title":"Let DSH set up a decision model","settings.learn.assist.intro":"Opens a new session in the chosen workspace using the chosen model and sends the setup prompt below (never reads or writes raw keys). Returning here re-detects automatically.","settings.learn.assist.loading":"Loading workspaces and available models…","settings.learn.assist.workspace":"Workspace for the new session","settings.learn.assist.workspaceDefault":"{name} (default)","settings.learn.assist.workspaceFallback":"Default workspace","settings.learn.assist.model":"Model for this session","settings.learn.assist.modelDefault":"{name} (current default)","settings.learn.assist.promptLabel":"Setup prompt preview","settings.learn.assist.start":"Start session & send","settings.learn.assist.opening":"Opening session…","settings.learn.assist.close":"Cancel","settings.learn.assist.copy":"Copy prompt","settings.learn.assist.copied":"Setup prompt copied. Paste it into any DSH session to start; returning here will re-detect automatically.","settings.learn.assist.copyFailed":"Could not copy prompt; select and copy the preview text above.","settings.learn.assist.failed":"Could not start guided session: {reason}. Click \"Copy prompt\" to start it manually.","settings.learn.assist.unavailable":"Automatic session creation is unavailable here. Click \"Copy prompt\" and paste it into any DSH session.","settings.learn.manualOpen":"Manual setup ▸","settings.learn.manualClose":"Hide manual setup ▾","settings.learn.rescan":"Re-detect","settings.learn.rescanning":"Detecting…","settings.learn.rescanFound":"Detected decision model {model}","settings.learn.rescanNone":"No decision model detected; continuing with DSH default model","settings.learn.manual.title":"Custom decision model (OpenAI-compatible)","settings.learn.manual.hint":"Leave blank to keep using DSH default model","settings.learn.manual.baseUrl":"Base URL","settings.learn.manual.model":"Model ID","settings.learn.manual.apiKey":"API Key or env var name (stored locally, never logged)","settings.learn.manual.apiKeyPlaceholder":"Enter API Key or env var name, e.g. DECISION_API_KEY","settings.learn.manual.savedKeyPlaceholder":"Key saved (leave blank to keep current)","settings.learn.manual.testHint":"Runs one classification check before enabling","settings.learn.manual.test":"Test connection","settings.learn.manual.testing":"Testing…","settings.learn.manual.testOk":"✓ Connected ({ms}ms, closed-set classification ready)","settings.learn.manual.testOkProb":"✓ Connected ({ms}ms, closed-set + calibrated confidence ready)","settings.learn.manual.testFail":"Connection test failed: {message}","settings.learn.manual.saveEnable":"Test & enable","settings.learn.decisionModeLine":"Mode: Decision model closed-set classification (fast, no thinking cutoff)","settings.learn.lastRunDecision":"Last run {time} · {sec}s · {n} classifications","settings.learn.fallbackNotice":"Decision model was unavailable; fell back to DSH default model (thinking off) for this run","settings.learn.confidence":"{pct}% confidence","settings.learn.frequency":"Frequency","settings.learn.freq.daily":"Daily","settings.learn.freq.3days":"Every 3 days","settings.learn.freq.weekly":"Weekly","settings.learn.freq.manual":"Manual only","settings.learn.caps":"Per run: {in} in · {out} out · {month} tokens/month","settings.learn.lastRun":"Last run {time} · {in} in / {out} out tokens","settings.learn.neverRun":"Not run yet","settings.learn.monthUsed":"This month: {used} / {month} tokens","settings.learn.runNow":"Run now","settings.learn.running":"Running…","settings.learn.runDone":"Done: {applied} applied · {suggestions} suggested · {watching} watching","settings.learn.runPartial":"Partially organized ({applied} applied · {suggestions} suggested · {watching} watching); reached the per-run limit, remaining items will continue next time","settings.learn.runFailed":"Run did not finish: {message}","settings.learn.err.MAX_TOKENS":"Model output was cut off at the output limit (a reasoning/thinking model may spend the limit on thinking; switch to a non-reasoning model in DSH default model settings, or raise the per-run output limit in the plugin config file)","settings.learn.err.TIMEOUT":"Model request timed out; please try again later","settings.learn.err.BAD_JSON":"Model response could not be parsed as valid rule output","settings.learn.err.ABORTED":"This run was cancelled","settings.learn.err.NO_MODEL":"No default model is selected; choose one in DSH first","settings.learn.err.NO_SERVICE":"Model service is unavailable; check your DSH model settings","settings.learn.err.MONTHLY_CAP":"Monthly learning limit reached","settings.learn.err.TOKEN_CAP":"Per-run learning limit reached","settings.learn.err.INSECURE_URL":"The decision model address must start with https (plain http only works for this computer)","settings.learn.err.LLM_FAILED":"Model call failed; check your model setup or network and try again","settings.learn.disableApplied":"Pause learned rules for now (kept)","settings.learn.learnedHeader":"What Slate learned","settings.learn.scopeGlobal":"Global","settings.learn.confirmTitle":"Needs your confirmation","settings.learn.activeTitle":"Remembered rules","settings.learn.remember":"Remember","settings.learn.skip":"Skip","settings.learn.techDetails":"Details ▸","settings.learn.hideDetails":"Hide details ▾","settings.learn.detailLine":"Scope: {scope} · Rule: {expr}","settings.learn.target.files":"these files","settings.learn.target.folder":"the {name} folder","settings.learn.target.ext":"{ext} files","settings.learn.target.dirExt":"{ext} files in {dir}","settings.learn.plain.pathClass.ignore.project":"Don't remind me to run tests when editing {target} in {scope}","settings.learn.plain.pathClass.ignore.global":"Don't remind me to run tests when editing {target} in any project","settings.learn.plain.pathClass.doc.project":"Don't treat edits to {target} in {scope} as code changes","settings.learn.plain.pathClass.doc.global":"Don't treat edits to {target} in any project as code changes","settings.learn.plain.pathClass.code.project":"Treat edits to {target} in {scope} as code (remind to run tests)","settings.learn.plain.pathClass.code.global":"Treat edits to {target} in any project as code (remind to run tests)","settings.learn.plain.verifyCommand.A.project":"Running {cmd} in {scope} counts as a full test check","settings.learn.plain.verifyCommand.A.global":"Running {cmd} in any project counts as a full test check","settings.learn.plain.verifyCommand.B.project":"Running {cmd} in {scope} counts as a script check","settings.learn.plain.verifyCommand.B.global":"Running {cmd} in any project counts as a script check","settings.learn.plain.verifyCommand.none.project":"Running {cmd} in {scope} doesn't count as running tests","settings.learn.plain.verifyCommand.none.global":"Running {cmd} in any project doesn't count as running tests","settings.learn.plain.probeCommand.project":"Treat {cmd} in {scope} as read-only (ignore failures)","settings.learn.plain.probeCommand.global":"Treat {cmd} in any project as read-only (ignore failures)","settings.learn.plain.runnerCoverage.project":"In {scope}, {runner} only checks changes in {target}","settings.learn.plain.runnerCoverage.global":"In any project, {runner} only checks changes in {target}","settings.learn.plain.fileDependency.project":"In {scope}, rerun {readBy} after editing {target}","settings.learn.plain.fileDependency.global":"In any project, rerun {readBy} after editing {target}","settings.learn.plain.projectMode.code":"Treat {scope} as a code project (remind to run tests after code edits)","settings.learn.plain.projectMode.general":"Treat {scope} as a general task project (no code-test reminders)","settings.learn.summary":"Remembered {applied} · to confirm {suggestions} · watching {watching}","settings.learn.bugs":"For developers: {n}","settings.learn.copyBugs":"Copy","settings.learn.copied":"Copied","settings.learn.mem0Note":"Note: installed Mem0 does not advertise excluding learning requests","settings.learn.empty":"No learned rules yet","overlay.ariaLabel":"Slate project docs and handoff overlay","overlay.defaultProject":"Current project","overlay.projectSelect":"Switch project","overlay.loadFailed":"Could not load project docs state","overlay.actionFailed":"Action failed","overlay.error.unavailable":"Managed doc service is unavailable right now","overlay.error.invalidProject":"Project record was not found","overlay.error.invalidParams":"Invalid request details; refresh and try again","overlay.mode.managed":"Slate managed","overlay.mode.docsDetected":"docs/ detected","overlay.autonomy.auto":"Auto","overlay.autonomy.default":"Default","overlay.autonomy.confirm":"Ask every time","overlay.headline.attention":"{n} items need a look","overlay.headline.ready":"Docs & handoffs are in order","overlay.headline.calm":"Everything on track","overlay.tab.overview":"Overview","overlay.tab.docs":"Docs","overlay.tab.rules":"Rules","overlay.tab.eco":"Links","overlay.handoff.toast":"Handoff ready for {project}","overlay.handoff.backfillTitle":"Handoff auto-filled recent project progress","overlay.handoff.backfillNote":"Sync it back to managed docs so future sessions can reuse it directly.","overlay.handoff.recentSession":"New session","overlay.badge.pending":"Needs confirm","overlay.badge.conflict":"Parallel edit","overlay.badge.backfill":"Unsynced","overlay.badge.backfilled":"Backfilled","overlay.badge.synced":"Synced","overlay.badge.delivered":"Handed off","overlay.overview.attentionTitle":"Needs your look","overlay.overview.attentionCount":"{n} waiting","overlay.overview.handoffTitle":"Recent handoff","overlay.overview.noneYet":"None yet","overlay.overview.handoffEmpty":"When a new session starts, Slate carries project constraints and progress forward.","overlay.overview.modulesTitle":"Jump to","overlay.overview.modulesHint":"Click to switch tab","overlay.overview.docsSub":"Spec {spec} · Context {context} · Decision {decision} · Progress {progress}","overlay.overview.rulesSub":"{rules} active rules · {inj} deliveries","overlay.conflict.title":"Multiple sessions edited {file}","overlay.conflict.sessions":"Sessions: {sessions}","overlay.conflict.keepGoing":"Got it, keep going","overlay.conflict.ignore":"Ignore","overlay.docs.storageTitle":"Docs & autonomy","overlay.docs.activeItems":"{n} active items","overlay.docs.managedDesc":"Edits queue through Slate storage without changing workspace files, and stay undoable per entry.","overlay.docs.detectedDesc":"Repo docs/ found; automatic entries stay in Slate storage without overwriting repo files.","overlay.docs.autonomyLabel":"Edit mode","overlay.docs.editsTitle":"Recent doc edits","overlay.docs.editsCount":"{n} records","overlay.docs.noEdits":"No automatic doc edits yet.","overlay.docs.showDiff":"Diff & source","overlay.docs.hideDiff":"Hide","overlay.docs.undoConflictBanner":"Newer edits were found after this change; stopped without overwriting","overlay.docs.undoConflictDetail":"Expected hash {expected}, current {current}. Review the full docs before replacing.","overlay.editStatus.applied":"Saved","overlay.editStatus.pending":"Pending","overlay.editStatus.rejected":"Rejected","overlay.editStatus.undone":"Undone","overlay.editStatus.superseded":"Replaced","overlay.editStatus.conflict":"Conflict","overlay.sourceLabel":"Source","overlay.rules.injectionsTitle":"Recent reminders & handoffs","overlay.rules.injectionsCount":"{n} entries","overlay.rules.noInjections":"No handoffs or reminders recorded yet.","overlay.rules.kindHandoff":"Handoff","overlay.rules.kindReminder":"Reminder","overlay.rules.muted":"Muted","overlay.rules.promoted":"Saved as rule","overlay.rules.showDetail":"Details","overlay.rules.sentText":"Sent to model","overlay.rules.activeTitle":"Project rules","overlay.rules.activeCount":"{n} active","overlay.rules.noRules":"No rules yet. Add one below.","overlay.rules.sourceManual":"Manual","overlay.rules.sourceAuto":"Auto","overlay.rules.stateOn":"On","overlay.rules.stateOff":"Off","overlay.rules.addPlaceholder":"Add a project rule (Enter to save)…","overlay.eco.handoffKey":"Handoffs","overlay.eco.syncKey":"Memory sync","overlay.eco.reserveKey":"Roles","overlay.eco.strataDesc":"Coordinates handoff timing with context compaction so notes do not pile up.","overlay.eco.strataReserve":"Reads Strata capability state cleanly; reserved for deeper compaction coordination.","overlay.eco.mem0Desc":"Notifies Mem0 when a decision is replaced so outdated memories do not conflict with project docs.","overlay.eco.mem0Reserve":"Project docs stay managed in Slate while Mem0 focuses on cross-project preferences.","overlay.section.spec":"Spec","overlay.section.context":"Context","overlay.section.decision":"Decision","overlay.section.progress":"Progress","overlay.modal.title":"Full project docs (read-only)","overlay.modal.verifyCmd":"Verify cmd:","overlay.modal.expectedPass":"Expected passes:","overlay.modal.terms":"Terms:","overlay.modal.notes":"Notes:","overlay.modal.emptySection":"No entries in {section} yet.","overlay.doc.superseded":"Superseded","overlay.action.approve":"Approve","overlay.action.reject":"Reject","overlay.action.undo":"Undo","overlay.action.syncBackfill":"Sync backfill","overlay.action.reinject":"Send again","overlay.action.promoteRule":"Save as rule","overlay.action.mute":"Do not remind again","overlay.action.unmute":"Resume reminder","overlay.action.openArchive":"View archive","overlay.action.promoteMem0":"Promote to Mem0 global","overlay.action.promotedMem0":"Synced to Mem0","overlay.action.queuedMem0":"Queued for sync","overlay.action.resyncMem0":"Resync","overlay.action.enable":"Enable","overlay.action.disable":"Disable","overlay.action.deleteRule":"Delete","overlay.action.addRule":"+ Add","overlay.action.viewFullDocs":"View full docs ›","overlay.action.fullDocsShort":"Docs ›","overlay.action.close":"Close","overlay.action.retry":"Retry","overlay.action.dismiss":"Dismiss","overlay.notice.approved":"Approved and saved to managed docs","overlay.notice.rejected":"Rejected pending edit","overlay.notice.testRegression":"Blocked: expected {expected} passing tests, saw {observed}","overlay.notice.evidenceMismatch":"Blocked: claimed {observed} passing tests differs from verified {expected}","overlay.notice.missingPassingEvidence":"Blocked: a passing check run is required (expected at least {expected})","overlay.notice.cannotLowerExpectedPass":"Blocked: cannot lower expected pass count below {expected}","overlay.notice.quoteNotFound":"Blocked: could not match a verified user quote in conversation","overlay.notice.conflictBlocked":"Version conflict; could not save directly, refreshed view","overlay.notice.notPending":"This pending edit is no longer pending; refreshed list","overlay.notice.notApplied":"This edit is not in saved state and cannot be undone","overlay.notice.nothingToUndo":"No saved edit found to undo","overlay.notice.duplicateTargetId":"Duplicate decision target ID found; save cancelled","overlay.notice.ruleNotFound":"Project rule was not found; refreshed list","overlay.notice.injNotFound":"Entry was not found; refreshed list","overlay.notice.handoffNotFound":"Backfill handoff entry was not found; refreshed list","overlay.notice.emptyRuleText":"Rule text cannot be empty","overlay.notice.undone":"Edit undone","overlay.notice.synced":"Synced backfilled progress to managed docs","overlay.notice.conflictResolved":"Recorded confirmation","overlay.notice.conflictIgnored":"Ignored parallel edit warning","overlay.notice.autonomySaved":"Switched to {level}","overlay.notice.ruleEnabled":"Rule enabled","overlay.notice.ruleDisabled":"Rule disabled","overlay.notice.ruleDeleted":"Rule deleted","overlay.notice.ruleAdded":"Rule added and active","overlay.notice.injMuted":"Muted this entry","overlay.notice.injUnmuted":"Unmuted this entry","overlay.notice.injPromoted":"Saved as a project rule","overlay.notice.reinjected":"Queued reminder for the active session","overlay.notice.reinjectBlocked":"Could not resend to this session right now","overlay.notice.noOpenSession":"Current session is unavailable or belongs to another project","overlay.docs.unverifiedTitle":"Unverified external edits","overlay.docs.unverifiedBadge":"Unverified","overlay.docs.unverifiedDesc":"These repo files were modified outside Slate. Re-read or acknowledge to refresh checks:","overlay.docs.pathsLabel":"Mapped files:","overlay.docs.openQuestionsLabel":"Open questions:","overlay.action.ackExternalEdits":"Acknowledge & refresh","overlay.action.initRepoDocs":"Initialize docs/","overlay.action.reinitRepoDocs":"Preview docs/ setup","overlay.notice.externalEditsAcked":"Synced external changes and refreshed checks","overlay.notice.missingRepoRoot":"Could not locate a workspace directory for this project","overlay.notice.repoRootMismatch":"Workspace root does not match the bound repository; write blocked","overlay.notice.initParamsMismatch":"Init options changed; refresh preview before confirming write","overlay.notice.extPartialMismatch":"Some files changed again during confirmation and stay unverified","overlay.notice.initTokenInvalid":"Init confirmation expired or already used; refresh preview first","overlay.notice.initApplied":"Wrote {n} files to repo (no git commit run)","overlay.extKind.modified":"Modified","overlay.extKind.added":"Added","overlay.extKind.deleted":"Deleted","overlay.extSection.spec":"Spec","overlay.extSection.context":"Context","overlay.extSection.decision":"Decision","overlay.extSection.progress":"Progress","overlay.extSection.rules":"Rules","overlay.extSection.doc":"Doc","overlay.eco.docsBridgeTitle":"Repository docs/","overlay.eco.docsBridgeReady":"Linked","overlay.eco.docsBridgeNone":"Not set up","overlay.eco.docsBridgeDesc":"Mirror spec, context, decisions, progress, and rules into repo docs/ files; writes only after your explicit confirmation.","overlay.eco.contractsTitle":"Live contracts & counts","overlay.eco.contractLinked":"Linked {v}","overlay.eco.contractOff":"Off","overlay.eco.statsArchive":"Linked archives","overlay.eco.statsSuperseded":"Superseded syncs","overlay.eco.statsPromoted":"Promoted globals","overlay.rules.recurringTitle":"Cross-project recurring rules","overlay.rules.recurringDesc":"Only written to Mem0 global preferences after you click confirm:","overlay.rules.recurringProjects":"Seen in {n} projects","overlay.rules.mutedTitle":"Muted reminder rules","overlay.rules.mutedCount":"{n} muted","overlay.rules.sourceLearned":"Learned","overlay.notice.mem0PromotedAdd":"Saved to Mem0 global preferences","overlay.notice.mem0PromotedDedup":"Matching global preference already exists in Mem0","overlay.notice.mem0PromotedQueued":"Queued for Mem0 global preference sync","overlay.notice.mem0Unavailable":"Mem0 sync service is unavailable or turned off","overlay.notice.mem0Unconfirmed":"Explicit user confirmation is required for Mem0 sync","overlay.notice.mem0Unsafe":"Rule text is empty or contains unsafe path content","overlay.notice.mem0LocalSaveFailed":"Saved in Mem0 global preferences, but local metadata failed to update","overlay.notice.ruleInactive":"This rule is disabled and cannot be promoted","overlay.notice.ruleTextMismatch":"Rule text changed before confirmation; refreshed list","overlay.notice.cannotMuteHandoff":"Handoff summaries cannot be muted as rule reminders","overlay.notice.mutePolicySaved":"Saved persistent rule mute policy","overlay.notice.mutePolicyRemoved":"Removed rule mute policy","overlay.archive.title":"Strata conversation archive (read-only)","overlay.archive.loading":"Loading archive…","overlay.archive.partial":"Truncated preview","overlay.archive.rotated":"This archive was rotated out by Strata and is no longer available.","overlay.archive.missing":"Requested Strata archive entry was not found.","overlay.archive.unavailable":"Strata archive service is unavailable or disabled.","overlay.archive.invalidRef":"Archive reference format is invalid.","overlay.archive.forbidden":"This archive does not belong to the active project.","overlay.archive.error":"Failed to read Strata archive.","overlay.initModal.title":"Initialize repo docs/ (5-step preview & confirm)","overlay.initModal.stepScan":"1. Scan repository","overlay.initModal.stepConflicts":"2. Handle existing files","overlay.initModal.stepEstimate":"3. Size estimate & open questions","overlay.initModal.stepPreview":"4. Section preview","overlay.initModal.stepConfirm":"5. Confirm write (never runs git commit)","overlay.initModal.detectedCmd":"Detected verify command:","overlay.initModal.noneFound":"None","overlay.initModal.agentsNote":"AGENTS.md and CLAUDE.md stay untouched by default.","overlay.initModal.agentsUntouched":"Keep AGENTS.md / CLAUDE.md untouched (default)","overlay.initModal.agentsAppend":"Append a one-line note pointing to docs/.slate.json","overlay.initModal.progressKeep":"Keep existing root PROGRESS.md","overlay.initModal.progressMigrate":"Import into docs/PROGRESS.md","overlay.initModal.existingFound":"Existing non-empty files:","overlay.initModal.existingMerge":"Merge with existing repo docs (default)","overlay.initModal.existingOverwrite":"Overwrite existing files with managed draft","overlay.initModal.estimatedChars":"Estimated output: {files} files, ~{chars} chars (~{tokens} tokens)","overlay.initModal.migratedItems":"Carrying over {n} existing items","overlay.initModal.refreshPreview":"Refresh preview","overlay.initModal.confirmWrite":"Write files to repo","overlay.initModal.writing":"Writing…"};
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

  // ---- Composer Dock (conversation.composer.dock, order 0), 4-tab overlay, and settings page
  // (plugins.bundle.config). Both reuse the module-level `feed`: no second SSE.
  SLATE_M4.mountSlateDock(ctx, { feed, api, openSession, getLocale, subscribeLocale });
  SLATE_M4.mountSlateSettings(ctx, { feed, callRpc, api, openSession, getLocale, subscribeLocale });
}

module.exports = { name, inject, apply, renderInBodyPortal };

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
  if (reason === 'test-count-regressed') {
    return {
      key: 'overlay.notice.testRegression',
      params: { expected: res?.expectedPassCount ?? '?', observed: res?.observedPassed ?? '?' },
      refresh: false,
    };
  }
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
  return handoffs.filter((h) => h && h.backfilled && !h.synced);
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

// ---- src/ui/overlay.js
/* Slate Status Bar Overlay UI (0.3.0 PR-M1-C).
 *
 * Client-only script fragment bundled by scripts/build.mjs inside the closure
 * after src/client.js and src/ui/overlay-model.js, sharing `React`, `h`, and
 * pure helpers (`ov*`, `OVERLAY_*`). All user/backend strings render strictly
 * through React text nodes (never raw HTML).
 */

function SlateHandoffToast({ toast, t, onClick }) {
  if (!toast) return null;
  const text = t('overlay.handoff.toast', { project: toast.projectName || t('overlay.defaultProject') });
  return h(
    'button',
    {
      type: 'button',
      className: 'sl-handoff-toast',
      'data-slate-handoff-toast': 'true',
      'data-handoff-id': toast.id || undefined,
      onClick,
    },
    h('span', { className: 'sl-handoff-toast-mark', 'aria-hidden': 'true' }, '✓'),
    h('span', { className: 'sl-handoff-toast-text' }, text)
  );
}

function SlateFullDocModal({ open, doc, activeSection, onSelectSection, onOpenArchive, onClose, t, locale }) {
  const modalRef = React.useRef(null);
  const closeBtnRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = closeBtnRef.current || modalRef.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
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
        setTimeout(() => prev.focus(), 0);
      }
    };
  }, [open]);

  if (!open) return null;
  const sec = OVERLAY_DOC_SECTIONS.includes(activeSection) ? activeSection : 'context';
  const items = Array.isArray(doc?.[sec]) ? doc[sec] : [];
  const meta = sec === 'context' && doc?.contextMeta ? doc.contextMeta : null;

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-ov-modal-backdrop',
        'data-slate-doc-modal': 'true',
        lang: locale,
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        },
      },
    h(
      'div',
      { ref: modalRef, className: 'sl-ov-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('overlay.modal.title'), tabIndex: -1 },
      h(
        'div',
        { className: 'sl-ov-modal-head' },
        h('h3', { className: 'sl-ov-modal-title' }, t('overlay.modal.title')),
        h('button', { ref: closeBtnRef, type: 'button', className: 'sl-ov-btn', 'data-slate-doc-modal-close': 'true', onClick: onClose }, t('overlay.action.close'))
      ),
      h(
        'div',
        { className: 'sl-ov-modal-tabs', role: 'tablist' },
        OVERLAY_DOC_SECTIONS.map((key) => {
          const list = Array.isArray(doc?.[key]) ? doc[key] : [];
          return h(
            'button',
            {
              key,
              type: 'button',
              role: 'tab',
              'aria-selected': sec === key ? 'true' : 'false',
              className: `sl-ov-btn${sec === key ? ' is-pri' : ''}`,
              'data-slate-modal-sec': key,
              onClick: () => onSelectSection(key),
            },
            t(`overlay.section.${key}`),
            h('span', { className: 'sl-ov-pill-cnt' }, String(list.length))
          );
        })
      ),
      h(
        'div',
        { className: 'sl-ov-modal-body' },
        meta && (meta.verifyCmd || Number.isInteger(meta.expectedPassCount) || (Array.isArray(meta.terms) && meta.terms.length > 0) || meta.notes)
          ? h(
              'div',
              { className: 'sl-ov-meta-box' },
              meta.verifyCmd ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.verifyCmd')), h('code', { className: 'sl-ov-code' }, meta.verifyCmd)) : null,
              Number.isInteger(meta.expectedPassCount)
                ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.expectedPass')), h('span', null, String(meta.expectedPassCount)))
                : null,
              Array.isArray(meta.terms) && meta.terms.length > 0
                ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.terms')), h('span', null, meta.terms.join(' · ')))
                : null,
              meta.notes ? h('div', { className: 'sl-ov-meta-row' }, h('strong', null, t('overlay.modal.notes')), h('span', null, meta.notes)) : null
            )
          : null,
        items.length === 0
          ? h('div', { className: 'sl-ov-empty' }, t('overlay.modal.emptySection', { section: t(`overlay.section.${sec}`) }))
          : h(
              'div',
              { className: 'sl-ov-doc-list' },
              items.map((item, idx) => {
                const superseded = item?.status === 'superseded';
                return h(
                  'div',
                  { key: item?.id || `${sec}-${idx}`, className: `sl-ov-doc-item${superseded ? ' is-superseded' : ''}` },
                  h(
                    'div',
                    { className: 'sl-ov-doc-item-top' },
                    h('span', { className: 'sl-ov-doc-text' }, item?.text || ''),
                    h(
                      'span',
                      { className: `sl-ov-badge${superseded ? '' : ' is-ok'}` },
                      superseded ? t('overlay.doc.superseded') : (item?.source || 'user')
                    )
                  ),
                  item?.quote || item?.sourceRef
                    ? h(
                        'div',
                        { className: 'sl-ov-quote' },
                        item?.sourceRef ? h('strong', null, `${item.sourceRef}: `) : null,
                        item?.quote || ''
                      )
                    : null,
                  item?.archiveRef && onOpenArchive
                    ? h(
                        'div',
                        { className: 'sl-ov-acts' },
                        h('button', {
                          type: 'button',
                          className: 'sl-ov-link',
                          'data-slate-open-archive': item.archiveRef,
                          onClick: () => onOpenArchive(item.archiveRef),
                        }, t('overlay.action.openArchive'))
                      )
                    : null
                );
              })
            )
      )
    )
    )
  );
}

function SlateArchiveModal({ open, loading, archiveRef, result, onClose, t, locale }) {
  const modalRef = React.useRef(null);
  const closeBtnRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = closeBtnRef.current || modalRef.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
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
        setTimeout(() => prev.focus(), 0);
      }
    };
  }, [open]);

  if (!open) return null;
  const st = result?.status || '';
  const statusKey = st === 'rotated'
    ? 'overlay.archive.rotated'
    : st === 'missing'
      ? 'overlay.archive.missing'
      : st === 'unavailable'
        ? 'overlay.archive.unavailable'
        : st === 'invalid-ref'
          ? 'overlay.archive.invalidRef'
          : st === 'forbidden'
            ? 'overlay.archive.forbidden'
            : 'overlay.archive.error';

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-ov-modal-backdrop',
        'data-slate-archive-modal': 'true',
        lang: locale,
        onClick: (e) => {
          if (e.target === e.currentTarget) onClose();
        },
      },
      h(
        'div',
        { ref: modalRef, className: 'sl-ov-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('overlay.archive.title'), tabIndex: -1 },
        h(
          'div',
          { className: 'sl-ov-modal-head' },
          h('h3', { className: 'sl-ov-modal-title' }, t('overlay.archive.title')),
          h('button', { ref: closeBtnRef, type: 'button', className: 'sl-ov-btn', 'data-slate-archive-modal-close': 'true', onClick: onClose }, t('overlay.action.close'))
        ),
        h(
          'div',
          { className: 'sl-ov-modal-body' },
          archiveRef ? h('div', { className: 'sl-ov-row-sub' }, h('code', { className: 'sl-ov-code' }, archiveRef)) : null,
          loading
            ? h('div', { className: 'sl-ov-empty' }, t('overlay.archive.loading'))
            : result?.ok
              ? [
                  result.label ? h('div', { key: 'lbl', className: 'sl-ov-row-title' }, result.label) : null,
                  result.partial ? h('span', { key: 'part', className: 'sl-ov-badge is-warn' }, t('overlay.archive.partial')) : null,
                  h('pre', { key: 'pre', className: 'sl-ov-archive-pre', 'data-slate-archive-content': 'true' }, result.content || ''),
                ]
              : h('div', { className: 'sl-ov-empty', 'data-slate-archive-status': st || 'error' }, t(statusKey))
        )
      )
    )
  );
}

function SlateInitWizardModal({
  open,
  loading,
  writing,
  errorText,
  preview,
  progressStrategy,
  agentsPolicy,
  onChangeProgressStrategy,
  onChangeAgentsPolicy,
  existingDocsPolicy,
  onChangeExistingDocsPolicy,
  onRefresh,
  onConfirm,
  onClose,
  t,
  locale,
}) {
  const modalRef = React.useRef(null);
  const closeBtnRef = React.useRef(null);
  const returnFocusRef = React.useRef(null);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    returnFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      const target = closeBtnRef.current || modalRef.current;
      target?.focus?.();
    }, 0);
    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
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
        setTimeout(() => prev.focus(), 0);
      }
    };
  }, [open]);

  if (!open) return null;

  const scan = preview?.scan || {};
  const conflicts = preview?.conflicts || {};
  const estimate = preview?.estimate || {};
  const sections = Array.isArray(preview?.sections) ? preview.sections : [];
  const openQuestions = Array.isArray(estimate.openQuestions) ? estimate.openQuestions : [];

  return renderInBodyPortal(
    h(
      'div',
      {
        className: 'sl-ov-modal-backdrop',
        'data-slate-init-modal': 'true',
        lang: locale,
        onClick: (e) => {
          if (e.target === e.currentTarget && !writing) onClose();
        },
      },
    h(
      'div',
      { ref: modalRef, className: 'sl-ov-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('overlay.initModal.title'), tabIndex: -1 },
      h(
        'div',
        { className: 'sl-ov-modal-head' },
        h('h3', { className: 'sl-ov-modal-title' }, t('overlay.initModal.title')),
        h('button', { ref: closeBtnRef, type: 'button', className: 'sl-ov-btn', disabled: writing, 'data-slate-init-modal-close': 'true', onClick: onClose }, t('overlay.action.close'))
      ),
      h(
        'div',
        { className: 'sl-ov-modal-body' },
        errorText
          ? h('div', { className: 'sl-ov-banner is-error' }, errorText)
          : null,
        loading && !preview
          ? h('div', { className: 'sl-ov-empty' }, t('shell.loading'))
          : h(
              'div',
              { className: 'sl-ov-init-steps' },
              h(
                'div',
                { className: 'sl-ov-meta-box' },
                h('strong', null, t('overlay.initModal.stepScan')),
                h(
                  'div',
                  { className: 'sl-ov-meta-row' },
                  h('span', null, t('overlay.initModal.detectedCmd')),
                  h('code', { className: 'sl-ov-code' }, scan.detectedVerifyCmd || t('overlay.initModal.noneFound'))
                ),
                Array.isArray(scan.detectedFiles) && scan.detectedFiles.length > 0
                  ? h(
                      'div',
                      { className: 'sl-ov-path-list' },
                      scan.detectedFiles.map((rel) => h('span', { key: rel, className: 'sl-ov-badge' }, rel))
                    )
                  : null
              ),
              h(
                'div',
                { className: 'sl-ov-meta-box' },
                h('strong', null, t('overlay.initModal.stepConflicts')),
                h('div', { className: 'sl-ov-row-sub' }, t('overlay.initModal.agentsNote')),
                h(
                  'label',
                  { className: 'sl-ov-init-opt' },
                  h('input', {
                    type: 'radio',
                    name: 'slate-init-agents',
                    checked: agentsPolicy !== 'append-pointer',
                    disabled: writing || loading,
                    onChange: () => onChangeAgentsPolicy('untouched'),
                  }),
                  h('span', null, t('overlay.initModal.agentsUntouched'))
                ),
                h(
                  'label',
                  { className: 'sl-ov-init-opt' },
                  h('input', {
                    type: 'radio',
                    name: 'slate-init-agents',
                    checked: agentsPolicy === 'append-pointer',
                    disabled: writing || loading,
                    onChange: () => onChangeAgentsPolicy('append-pointer'),
                  }),
                  h('span', null, t('overlay.initModal.agentsAppend'))
                ),
                conflicts.hasRootProgressMd
                  ? h(
                      React.Fragment,
                      null,
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-progress',
                          checked: progressStrategy !== 'migrate-to-docs',
                          disabled: writing || loading,
                          onChange: () => onChangeProgressStrategy('keep-root'),
                        }),
                        h('span', null, t('overlay.initModal.progressKeep'))
                      ),
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-progress',
                          checked: progressStrategy === 'migrate-to-docs',
                          disabled: writing || loading,
                          onChange: () => onChangeProgressStrategy('migrate-to-docs'),
                        }),
                        h('span', null, t('overlay.initModal.progressMigrate'))
                      )
                    )
                  : null,
                Array.isArray(conflicts.existingNonEmptyFiles) && conflicts.existingNonEmptyFiles.length > 0
                  ? h(
                      React.Fragment,
                      null,
                      h(
                        'div',
                        { className: 'sl-ov-row-sub', style: { marginTop: '4px' } },
                        t('overlay.initModal.existingFound'),
                        ' ',
                        conflicts.existingNonEmptyFiles.join(', ')
                      ),
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-existing',
                          checked: existingDocsPolicy !== 'overwrite',
                          disabled: writing || loading,
                          onChange: () => onChangeExistingDocsPolicy('merge'),
                        }),
                        h('span', null, t('overlay.initModal.existingMerge'))
                      ),
                      h(
                        'label',
                        { className: 'sl-ov-init-opt' },
                        h('input', {
                          type: 'radio',
                          name: 'slate-init-existing',
                          checked: existingDocsPolicy === 'overwrite',
                          disabled: writing || loading,
                          onChange: () => onChangeExistingDocsPolicy('overwrite'),
                        }),
                        h('span', null, t('overlay.initModal.existingOverwrite'))
                      )
                    )
                  : null
              ),
              h(
                'div',
                { className: 'sl-ov-meta-box' },
                h('strong', null, t('overlay.initModal.stepEstimate')),
                h('div', null, t('overlay.initModal.estimatedChars', {
                  files: estimate.fileCount ?? 5,
                  chars: estimate.estimatedChars ?? 0,
                  tokens: estimate.estimatedTokens ?? Math.max(1, Math.ceil((estimate.estimatedChars ?? 0) / 4)),
                })),
                h('div', { className: 'sl-ov-row-sub' }, t('overlay.initModal.migratedItems', { n: estimate.migratedItems ?? 0 })),
                openQuestions.length > 0
                  ? h(
                      'div',
                      { className: 'sl-ov-row-sub' },
                      h('strong', null, t('overlay.docs.openQuestionsLabel'), ' '),
                      openQuestions.join(' · ')
                    )
                  : null
              ),
              h(
                'div',
                { className: 'sl-ov-init-section-list' },
                h('strong', { style: { fontSize: '12px' } }, t('overlay.initModal.stepPreview')),
                sections.map((sec) =>
                  h(
                    'div',
                    { key: sec.key, className: 'sl-ov-doc-item', 'data-slate-init-sec': sec.key },
                    h(
                      'div',
                      { className: 'sl-ov-doc-item-top' },
                      h('code', { className: 'sl-ov-code' }, sec.relPath),
                      h('span', { className: 'sl-ov-badge' }, String(sec.count ?? 0))
                    ),
                    h('pre', { className: 'sl-ov-init-pre' }, sec.preview || '')
                  )
                )
              )
            )
      ),
      h(
        'div',
        { className: 'sl-ov-modal-foot' },
        h('button', { type: 'button', className: 'sl-ov-btn', disabled: loading || writing, onClick: onRefresh }, t('overlay.initModal.refreshPreview')),
        h(
          'button',
          {
            type: 'button',
            className: 'sl-ov-btn is-pri',
            disabled: loading || writing || !preview?.initToken,
            'data-slate-init-confirm': 'true',
            onClick: onConfirm,
          },
          writing ? t('overlay.initModal.writing') : t('overlay.initModal.confirmWrite')
        )
      )
    )
    )
  );
}

function SlateOverlayDiffBox({ item, t }) {
  const delLines = Array.isArray(item?.delLines) ? item.delLines : [];
  const addLines = Array.isArray(item?.addLines) ? item.addLines : [];
  const quote = item?.quote || '';
  const sourceRef = item?.sourceRef || '';
  return h(
    'div',
    { className: 'sl-ov-detail-box' },
    delLines.map((line, i) => h('div', { key: `d-${i}`, className: 'sl-ov-diff-line is-del' }, `- ${line}`)),
    addLines.map((line, i) => h('div', { key: `a-${i}`, className: 'sl-ov-diff-line is-add' }, `+ ${line}`)),
    quote || sourceRef
      ? h(
          'div',
          { className: 'sl-ov-quote' },
          h('strong', null, sourceRef ? `${t('overlay.sourceLabel')} (${sourceRef}): ` : `${t('overlay.sourceLabel')}: `),
          quote || sourceRef
        )
      : null
  );
}

function SlateStatusOverlay({
  open,
  initialTab = 'overview',
  initialProjectId = null,
  highlightHandoffId = null,
  onClose,
  onOpenSettings,
  sessionId = null,
  feedState,
  api,
  locale,
  t,
  anchorRef,
}) {
  const [tab, setTab] = React.useState(() => ovNormalizeTab(initialTab));
  const [selectedProjectId, setSelectedProjectId] = React.useState(null);
  const [overlayState, setOverlayState] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState('');
  const [busyKey, setBusyKey] = React.useState('');
  const [bannerMsg, setBannerMsg] = React.useState(null);
  const [expandedDiffIds, setExpandedDiffIds] = React.useState(() => ({}));
  const [expandedInjIds, setExpandedInjIds] = React.useState(() => ({}));
  const [undoConflicts, setUndoConflicts] = React.useState(() => ({}));
  const [approveNotices, setApproveNotices] = React.useState(() => ({}));
  const [ruleInput, setRuleInput] = React.useState('');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [modalSec, setModalSec] = React.useState('context');
  const [archiveModalOpen, setArchiveModalOpen] = React.useState(false);
  const [archiveLoading, setArchiveLoading] = React.useState(false);
  const [archiveRefActive, setArchiveRefActive] = React.useState('');
  const [archiveResult, setArchiveResult] = React.useState(null);
  const [initModalOpen, setInitModalOpen] = React.useState(false);
  const [initLoading, setInitLoading] = React.useState(false);
  const [initWriting, setInitWriting] = React.useState(false);
  const [initPreview, setInitPreview] = React.useState(null);
  const [initError, setInitError] = React.useState('');
  const [initProgressStrategy, setInitProgressStrategy] = React.useState('keep-root');
  const [initAgentsPolicy, setInitAgentsPolicy] = React.useState('untouched');
  const [initExistingDocsPolicy, setInitExistingDocsPolicy] = React.useState('merge');
  const [boxStyle, setBoxStyle] = React.useState(null);

  const cardRef = React.useRef(null);
  const modalOpenRef = React.useRef(false);
  const archiveModalOpenRef = React.useRef(false);
  const initModalOpenRef = React.useRef(false);
  const initWritingRef = React.useRef(false);
  const reqSeqRef = React.useRef(0);
  const initReqSeqRef = React.useRef(0);
  const archiveReqSeqRef = React.useRef(0);
  const projectEpochRef = React.useRef(0);
  const wasOpenRef = React.useRef(false);
  const lastAppliedInitialRef = React.useRef(null);
  const snapshot = feedState?.snapshot || null;

  modalOpenRef.current = modalOpen;
  archiveModalOpenRef.current = archiveModalOpen;
  initModalOpenRef.current = initModalOpen;
  initWritingRef.current = initWriting;

  const resetProjectEphemeralState = React.useCallback((nextPid) => {
    projectEpochRef.current += 1;
    setRuleInput('');
    setBannerMsg(null);
    setExpandedDiffIds({});
    setExpandedInjIds({});
    setUndoConflicts({});
    setApproveNotices({});
    setArchiveModalOpen(false);
    setArchiveLoading(false);
    setArchiveRefActive('');
    setArchiveResult(null);
    setInitModalOpen(false);
    setInitPreview(null);
    setInitError('');
    setInitLoading(false);
    setInitWriting(false);
    setInitProgressStrategy('keep-root');
    setInitAgentsPolicy('untouched');
    setInitExistingDocsPolicy('merge');
    setLoadError('');
    setBusyKey('');
    setSelectedProjectId(nextPid || null);
  }, []);

  const fetchState = React.useCallback(async (explicitPid) => {
    if (!api?.getOverlayState) return;
    const seq = ++reqSeqRef.current;
    const epoch = projectEpochRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const targetPid = explicitPid !== undefined ? explicitPid : selectedProjectId;
      const res = await api.getOverlayState(targetPid ? { projectId: targetPid } : {});
      if (seq !== reqSeqRef.current || epoch !== projectEpochRef.current) return;
      if (targetPid && res?.projectId && res.projectId !== targetPid) return;
      setOverlayState(res || null);
      if (res?.projectId && !selectedProjectId) setSelectedProjectId(res.projectId);
    } catch (err) {
      if (seq !== reqSeqRef.current || epoch !== projectEpochRef.current) return;
      setOverlayState(null);
      setLoadError(t(ovSafeErrorKey(err, 'overlay.loadFailed')));
    } finally {
      if (seq === reqSeqRef.current && epoch === projectEpochRef.current) setLoading(false);
    }
  }, [api, selectedProjectId, t]);

  React.useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastAppliedInitialRef.current = null;
      setModalOpen(false);
      setArchiveModalOpen(false);
      setInitModalOpen(false);
      return;
    }
    const opening = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (opening) {
      setTab(ovNormalizeTab(initialTab));
    }
    if (initialProjectId && (opening || initialProjectId !== lastAppliedInitialRef.current)) {
      lastAppliedInitialRef.current = initialProjectId;
      if (initialProjectId !== selectedProjectId) {
        resetProjectEphemeralState(initialProjectId);
        return;
      }
    }
    const defaultPid = ovResolveProjectId({
      requestedProjectId: selectedProjectId,
      currentSessionId: sessionId,
      snapshot,
      overlayState,
    });
    void fetchState(defaultPid);
  }, [open, initialTab, initialProjectId, selectedProjectId, snapshot?.revision]);

  const updatePosition = React.useCallback(() => {
    if (!open || typeof window === 'undefined') {
      setBoxStyle(null);
      return;
    }
    const anchor = anchorRef?.current;
    const rect = anchor?.getBoundingClientRect?.();
    if (!rect || rect.width === 0 || rect.height === 0) {
      setBoxStyle(null);
      return;
    }
    const width = Math.min(440, Math.max(280, window.innerWidth - 24));
    const targetLeft = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const offsetLeft = Math.round(targetLeft - rect.left);
    const maxHeight = Math.max(240, Math.min(560, rect.top - 20));
    setBoxStyle({
      position: 'absolute',
      left: `${offsetLeft}px`,
      bottom: 'calc(100% + 8px)',
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
      right: 'auto',
      top: 'auto',
    });
  }, [open, anchorRef]);

  React.useEffect(() => {
    if (!open) return undefined;
    updatePosition();
    if (typeof window === 'undefined') return undefined;
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (archiveModalOpenRef.current) {
        setArchiveModalOpen(false);
        return;
      }
      if (initModalOpenRef.current) {
        if (!initWritingRef.current) setInitModalOpen(false);
        return;
      }
      if (modalOpenRef.current) {
        setModalOpen(false);
        return;
      }
      onClose();
    };
    const onPointerDown = (e) => {
      if (modalOpenRef.current || initModalOpenRef.current || archiveModalOpenRef.current) return;
      const target = e.target;
      if (target?.closest?.('.sl-ov-modal-backdrop')) return;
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

  if (!open) return null;

  const activePid = selectedProjectId || overlayState?.projectId || null;
  const loadedPid = overlayState?.projectId || null;
  const projectReady = Boolean(activePid && loadedPid && loadedPid === activePid && !loadError);
  const actionDisabled = Boolean(busyKey) || !projectReady;
  const scopedOverlay = projectReady ? overlayState : null;
  const projectName = ovProjectDisplayName({
    projectId: activePid,
    snapshot,
    overlayState,
    fallbackName: t('overlay.defaultProject'),
  });
  const autonomy = ovNormalizeAutonomy(scopedOverlay?.autonomy);
  const pendingEdits = ovPendingEdits(scopedOverlay);
  const sortedEdits = ovSortedEdits(scopedOverlay);
  const conflicts = Array.isArray(scopedOverlay?.conflicts) ? scopedOverlay.conflicts : [];
  const externalEdits = Array.isArray(scopedOverlay?.externalEdits) ? scopedOverlay.externalEdits : [];
  const openQuestions = Array.isArray(scopedOverlay?.openQuestions) ? scopedOverlay.openQuestions : [];
  const handoffs = Array.isArray(scopedOverlay?.handoffs) ? scopedOverlay.handoffs : [];
  const unsyncedBackfills = ovUnsyncedBackfills(scopedOverlay);
  const latestHandoff = ovLatestHandoff(scopedOverlay);
  const rules = Array.isArray(scopedOverlay?.rules) ? scopedOverlay.rules : [];
  const mutedRules = Array.isArray(scopedOverlay?.mutedRules) ? scopedOverlay.mutedRules : [];
  const recurringRules = Array.isArray(scopedOverlay?.recurringRules) ? scopedOverlay.recurringRules : [];
  const promotedMem0Rules = scopedOverlay?.promotedMem0Rules && typeof scopedOverlay.promotedMem0Rules === 'object'
    ? scopedOverlay.promotedMem0Rules
    : {};
  const trioStats = scopedOverlay?.trioStats && typeof scopedOverlay.trioStats === 'object'
    ? scopedOverlay.trioStats
    : { archiveLinksCount: 0, supersededSyncedCount: 0, promotedRulesCount: 0 };
  const trioContracts = scopedOverlay?.trioContracts && typeof scopedOverlay.trioContracts === 'object'
    ? scopedOverlay.trioContracts
    : null;
  const injections = ovSortedInjections(scopedOverlay);
  const attentionCount = ovAttentionCount(scopedOverlay);
  const docCounts = ovDocCounts(scopedOverlay);
  const activeRulesCnt = ovActiveRulesCount(scopedOverlay);
  const projectsList = Array.isArray(overlayState?.projects) ? overlayState.projects : [];

  const notify = (kind, text) => setBannerMsg(text ? { kind, text } : null);

  const runAction = async (key, fn, okMsg, opts = {}) => {
    if (!activePid || !projectReady) return null;
    const targetPid = activePid;
    const actionEpoch = projectEpochRef.current;
    setBusyKey(key);
    setBannerMsg(null);
    try {
      const res = await fn(targetPid);
      if (projectEpochRef.current !== actionEpoch) return null;
      if (res && res.ok === false) {
        const failSpec = ovActionFailureSpec(res);
        if (!opts.customFailureNotice) {
          notify('warn', t(failSpec.key, failSpec.params));
        }
        if (failSpec.refresh) {
          await fetchState(targetPid);
        }
        return res;
      }
      if (okMsg) notify('ok', okMsg);
      await fetchState(targetPid);
      return res;
    } catch (err) {
      if (projectEpochRef.current !== actionEpoch) return null;
      notify('error', t(ovSafeErrorKey(err, 'overlay.actionFailed')));
      return null;
    } finally {
      if (projectEpochRef.current === actionEpoch) setBusyKey('');
    }
  };

  const handleApprove = async (editId) => {
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      `approve:${editId}`,
      (pid) => api.approvePendingEdit({ projectId: pid, editId }),
      t('overlay.notice.approved'),
      { customFailureNotice: true }
    );
    if (projectEpochRef.current !== actionEpoch) return;
    if (res && res.ok === false) {
      setApproveNotices((prev) => ({ ...prev, [editId]: res }));
      const failSpec = ovActionFailureSpec(res);
      notify('warn', t(failSpec.key, failSpec.params));
    }
  };

  const handleReject = async (editId) => {
    await runAction(
      `reject:${editId}`,
      (pid) => api.rejectPendingEdit({ projectId: pid, editId }),
      t('overlay.notice.rejected')
    );
  };

  const handleUndo = async (editId) => {
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      `undo:${editId}`,
      (pid) => api.undoDocEdit({ projectId: pid, editId }),
      t('overlay.notice.undone'),
      { customFailureNotice: true }
    );
    if (projectEpochRef.current !== actionEpoch) return;
    if (res && res.ok === false) {
      if (res.reason === 'conflict') {
        setUndoConflicts((prev) => ({ ...prev, [editId]: res }));
        notify('warn', t('overlay.docs.undoConflictBanner'));
      } else {
        const failSpec = ovActionFailureSpec(res);
        notify('warn', t(failSpec.key, failSpec.params));
      }
    }
  };

  const handleSyncBackfill = async (handoffId) => {
    await runAction(
      `sync:${handoffId}`,
      (pid) => api.syncBackfill({ projectId: pid, handoffId }),
      t('overlay.notice.synced')
    );
  };

  const handleResolveConflict = async (conflictId, action) => {
    await runAction(
      `conflict:${conflictId}:${action}`,
      (pid) => api.resolveFileConflict({ projectId: pid, conflictId, action }),
      action === 'ignore' ? t('overlay.notice.conflictIgnored') : t('overlay.notice.conflictResolved')
    );
  };

  const handleAutonomyChange = async (nextLevel) => {
    if (nextLevel === autonomy) return;
    await runAction(
      `autonomy:${nextLevel}`,
      (pid) => api.setAutonomy({ projectId: pid, autonomy: nextLevel }),
      t('overlay.notice.autonomySaved', { level: t(`overlay.autonomy.${nextLevel}`) })
    );
  };

  const handleAckExternalEdits = async () => {
    const items = externalEdits.map((ext) => ({
      relPath: ext.relPath,
      expectedHash: ext.currentHash ?? null,
    }));
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      'ack-external-edits',
      (pid) => api.acknowledgeExternalEdits({ projectId: pid, items }),
      t('overlay.notice.externalEditsAcked'),
      { customFailureNotice: true }
    );
    if (projectEpochRef.current !== actionEpoch || !res) return;
    if (res.ok === false) {
      const failSpec = ovActionFailureSpec(res);
      notify('warn', t(failSpec.key, failSpec.params));
    } else if (Array.isArray(res.mismatchedRelPaths) && res.mismatchedRelPaths.length > 0) {
      notify('warn', t('overlay.notice.extPartialMismatch'));
    }
  };

  const loadInitPreview = async ({
    progressStrategy = initProgressStrategy,
    agentsPolicy = initAgentsPolicy,
    existingDocsPolicy = initExistingDocsPolicy,
  } = {}) => {
    if (!activePid || !projectReady || !api?.previewRepoDocsInit) return;
    const targetPid = activePid;
    const seq = ++initReqSeqRef.current;
    const epoch = projectEpochRef.current;
    // Invalidate any stale confirmation token immediately on option change or refresh.
    setInitPreview(null);
    setInitLoading(true);
    setInitError('');
    try {
      const res = await api.previewRepoDocsInit({
        projectId: targetPid,
        progressStrategy,
        agentsPolicy,
        existingDocsPolicy,
        locale,
      });
      if (seq !== initReqSeqRef.current || epoch !== projectEpochRef.current) return;
      if (res && res.ok === false) {
        const failSpec = ovActionFailureSpec(res);
        setInitPreview(null);
        setInitError(t(failSpec.key, failSpec.params));
        return;
      }
      setInitPreview(res || null);
    } catch (err) {
      if (seq !== initReqSeqRef.current || epoch !== projectEpochRef.current) return;
      setInitPreview(null);
      setInitError(t(ovSafeErrorKey(err, 'overlay.actionFailed')));
    } finally {
      if (seq === initReqSeqRef.current && epoch === projectEpochRef.current) {
        setInitLoading(false);
      }
    }
  };

  const openInitWizard = () => {
    if (!activePid || !projectReady) return;
    setInitProgressStrategy('keep-root');
    setInitAgentsPolicy('untouched');
    setInitExistingDocsPolicy('merge');
    setInitPreview(null);
    setInitError('');
    setInitModalOpen(true);
    void loadInitPreview({ progressStrategy: 'keep-root', agentsPolicy: 'untouched', existingDocsPolicy: 'merge' });
  };

  const handleChangeProgressStrategy = (nextStrategy) => {
    setInitProgressStrategy(nextStrategy);
    void loadInitPreview({ progressStrategy: nextStrategy, agentsPolicy: initAgentsPolicy, existingDocsPolicy: initExistingDocsPolicy });
  };

  const handleChangeAgentsPolicy = (nextPolicy) => {
    setInitAgentsPolicy(nextPolicy);
    void loadInitPreview({ progressStrategy: initProgressStrategy, agentsPolicy: nextPolicy, existingDocsPolicy: initExistingDocsPolicy });
  };

  const handleChangeExistingDocsPolicy = (nextExistingPolicy) => {
    setInitExistingDocsPolicy(nextExistingPolicy);
    void loadInitPreview({ progressStrategy: initProgressStrategy, agentsPolicy: initAgentsPolicy, existingDocsPolicy: nextExistingPolicy });
  };

  const handleConfirmInitWrite = async () => {
    if (!activePid || !projectReady || !initPreview?.initToken || !api?.commitRepoDocsInit) return;
    const targetPid = activePid;
    const epoch = projectEpochRef.current;
    setInitWriting(true);
    setInitError('');
    try {
      const effectiveProgressStrategy = initPreview.conflicts?.progressStrategy || initProgressStrategy;
      const effectiveAgentsPolicy = initPreview.conflicts?.agentsPolicy || initAgentsPolicy;
      const effectiveExistingDocsPolicy = initPreview.conflicts?.existingDocsPolicy || initExistingDocsPolicy;
      const res = await api.commitRepoDocsInit({
        projectId: targetPid,
        initToken: initPreview.initToken,
        draftDigest: initPreview.draftDigest,
        progressStrategy: effectiveProgressStrategy,
        agentsPolicy: effectiveAgentsPolicy,
        existingDocsPolicy: effectiveExistingDocsPolicy,
        locale,
      });
      if (projectEpochRef.current !== epoch) return;
      if (res && res.ok === false) {
        const failSpec = ovActionFailureSpec(res);
        setInitError(t(failSpec.key, failSpec.params));
        return;
      }
      setInitModalOpen(false);
      setInitPreview(null);
      notify('ok', t('overlay.notice.initApplied', { n: res?.writtenFiles?.length || 0 }));
      await fetchState(targetPid);
    } catch (err) {
      if (projectEpochRef.current !== epoch) return;
      setInitError(t(ovSafeErrorKey(err, 'overlay.actionFailed')));
    } finally {
      if (projectEpochRef.current === epoch) setInitWriting(false);
    }
  };

  const handleToggleRule = async (rule) => {
    await runAction(
      `rule:${rule.id}`,
      (pid) => api.toggleRule({ projectId: pid, ruleId: rule.id, active: rule.active === false }),
      rule.active === false ? t('overlay.notice.ruleEnabled') : t('overlay.notice.ruleDisabled')
    );
  };

  const handleDeleteRule = async (rule) => {
    if (!api?.deleteRule) return;
    await runAction(
      `delete-rule:${rule.id}`,
      (pid) => api.deleteRule({ projectId: pid, ruleId: rule.id }),
      t('overlay.notice.ruleDeleted')
    );
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    const text = ruleInput.trim();
    if (!text || !activePid || !projectReady) return;
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      'add-rule',
      (pid) => api.addManualRule({ projectId: pid, text }),
      t('overlay.notice.ruleAdded')
    );
    if (projectEpochRef.current === actionEpoch && res && res.ok !== false) setRuleInput('');
  };

  const handleMuteInj = async (inj) => {
    await runAction(
      `mute:${inj.id}`,
      (pid) => api.muteInjection({ projectId: pid, injectionId: inj.id, muted: !inj.muted }),
      inj.muted ? t('overlay.notice.injUnmuted') : t('overlay.notice.injMuted')
    );
  };

  const handlePromoteInj = async (inj) => {
    const bodyText = typeof inj?.body === 'string' && inj.body.trim() ? inj.body.trim() : '';
    const fallbackText = inj?.kind === 'handoff' ? '' : (typeof inj?.summary === 'string' ? inj.summary.trim() : '');
    const explicitText = bodyText || fallbackText;
    await runAction(
      `promote:${inj.id}`,
      (pid) => api.promoteInjectionToRule({
        projectId: pid,
        injectionId: inj.id,
        ...(explicitText ? { text: explicitText } : {}),
      }),
      t('overlay.notice.injPromoted')
    );
  };

  const handleReinject = async (inj) => {
    if (!projectReady) return;
    const targetSid = ovReinjectTargetSessionId({
      projectId: activePid,
      currentSessionId: sessionId,
      snapshot,
    });
    if (!targetSid) {
      notify('warn', t('overlay.notice.noOpenSession'));
      return;
    }
    await runAction(
      `reinject:${inj.id}`,
      (pid) => api.reinjectReminder({ projectId: pid, sessionId: targetSid, injectionId: inj.id }),
      t('overlay.notice.reinjected')
    );
  };

  const toggleDiff = (id) => setExpandedDiffIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleInj = (id) => setExpandedInjIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const openModal = (sec = 'context') => {
    setModalSec(sec);
    setModalOpen(true);
  };

  const handleOpenArchive = async (archiveRef) => {
    if (!archiveRef || !activePid || !api?.inspectStrataArchive) return;
    const seq = ++archiveReqSeqRef.current;
    const epoch = projectEpochRef.current;
    setArchiveRefActive(archiveRef);
    setArchiveResult(null);
    setArchiveLoading(true);
    setArchiveModalOpen(true);
    try {
      const res = await api.inspectStrataArchive({
        projectId: activePid,
        archiveRef,
      });
      if (seq !== archiveReqSeqRef.current || epoch !== projectEpochRef.current) return;
      setArchiveResult(res || { ok: false, status: 'error' });
    } catch {
      if (seq !== archiveReqSeqRef.current || epoch !== projectEpochRef.current) return;
      setArchiveResult({ ok: false, status: 'error' });
    } finally {
      if (seq === archiveReqSeqRef.current && epoch === projectEpochRef.current) setArchiveLoading(false);
    }
  };

  const handlePromoteRuleMem0 = async (ruleId, ruleText) => {
    if (!ruleId || !activePid || !api?.promoteRuleToMem0) return;
    const targetProjectId = activePid;
    const expectedTextDigest = ovTextDigest(ruleText);
    const actionEpoch = projectEpochRef.current;
    const res = await runAction(
      `mem0:${ruleId}`,
      () => api.promoteRuleToMem0({ projectId: targetProjectId, ruleId, expectedTextDigest, confirmedByUser: true }),
      null,
      { customFailureNotice: false }
    );
    if (projectEpochRef.current !== actionEpoch || !res || res.ok !== true) return;
    const ev = res.event === 'DEDUP'
      ? 'overlay.notice.mem0PromotedDedup'
      : res.event === 'QUEUED'
        ? 'overlay.notice.mem0PromotedQueued'
        : 'overlay.notice.mem0PromotedAdd';
    notify('ok', t(ev));
  };

  const handleUnmutePolicy = async (m) => {
    if (!m?.key || !api?.setMutePolicy) return;
    await runAction(
      `unmute-pol:${m.key}`,
      (pid) => api.setMutePolicy({ projectId: pid, key: m.key, muted: false }),
      t('overlay.notice.mutePolicyRemoved')
    );
  };

  const renderOverviewTab = () => {
    const blocks = [];

    if (attentionCount > 0) {
      blocks.push(
        h(
          'div',
          { key: 'attn', className: 'sl-ov-mod-card', 'data-slate-ov-attention': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-warn' }), t('overlay.overview.attentionTitle')),
            h('span', { className: 'sl-ov-mod-stat' }, t('overlay.overview.attentionCount', { n: attentionCount }))
          ),
          pendingEdits.map((ed) => {
            const exp = Boolean(expandedDiffIds[`ov-${ed.id}`]);
            const notice = approveNotices[ed.id];
            return h(
              'div',
              { key: ed.id, className: 'sl-ov-row', 'data-slate-pending-edit': ed.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, h('code', { className: 'sl-ov-code' }, ed.targetPath || 'doc'), ' · ', ed.summary || ''),
                h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.badge.pending'))
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                h('span', null, `${ovFormatTime(ed.at)}${ed.sourceRef ? ` · ${ed.sourceRef}` : ''}`),
                h(
                  'button',
                  { type: 'button', className: 'sl-ov-link', onClick: () => toggleDiff(`ov-${ed.id}`) },
                  exp ? t('overlay.docs.hideDiff') : t('overlay.docs.showDiff')
                )
              ),
              exp ? h(SlateOverlayDiffBox, { item: ed, t }) : null,
              notice
                ? (() => {
                    const failSpec = ovActionFailureSpec(notice);
                    return h('div', { className: 'sl-ov-conflict-box' }, t(failSpec.key, failSpec.params));
                  })()
                : null,
              h(
                'div',
                { className: 'sl-ov-acts' },
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn is-pri',
                  disabled: actionDisabled,
                  'data-slate-approve-edit': ed.id,
                  onClick: () => handleApprove(ed.id),
                }, t('overlay.action.approve')),
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn',
                  disabled: actionDisabled,
                  'data-slate-reject-edit': ed.id,
                  onClick: () => handleReject(ed.id),
                }, t('overlay.action.reject'))
              )
            );
          }),
          conflicts.map((cf) =>
            h(
              'div',
              { key: cf.conflictId || cf.file, className: 'sl-ov-row', 'data-slate-conflict': cf.conflictId || cf.file },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, t('overlay.conflict.title', { file: cf.file })),
                h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.badge.conflict'))
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                t('overlay.conflict.sessions', {
                  sessions: (cf.sessions || []).map((s) => s.title || s.sessionId).filter(Boolean).join(' · '),
                })
              ),
              h(
                'div',
                { className: 'sl-ov-acts' },
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn is-pri',
                  disabled: actionDisabled,
                  'data-slate-resolve-conflict': `${cf.conflictId}:ack`,
                  onClick: () => handleResolveConflict(cf.conflictId, 'ack'),
                }, t('overlay.conflict.keepGoing')),
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn',
                  disabled: actionDisabled,
                  'data-slate-resolve-conflict': `${cf.conflictId}:ignore`,
                  onClick: () => handleResolveConflict(cf.conflictId, 'ignore'),
                }, t('overlay.conflict.ignore'))
              )
            )
          ),
          unsyncedBackfills.map((hb) =>
            h(
              'div',
              { key: hb.id, className: 'sl-ov-row', 'data-slate-unsynced-backfill': hb.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, t('overlay.handoff.backfillTitle')),
                h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.badge.backfill'))
              ),
              h('div', { className: 'sl-ov-row-sub' }, hb.backfillNote || t('overlay.handoff.backfillNote')),
              h(
                'div',
                { className: 'sl-ov-acts' },
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn is-pri',
                  disabled: actionDisabled,
                  'data-slate-sync-backfill': hb.id,
                  onClick: () => handleSyncBackfill(hb.id),
                }, t('overlay.action.syncBackfill'))
              )
            )
          )
        )
      );
    }

    blocks.push(
      h(
        'div',
        {
          key: 'handoff',
          className: `sl-ov-mod-card${highlightHandoffId && latestHandoff?.id === highlightHandoffId ? ' is-highlight' : ''}`,
          'data-slate-ov-handoff': 'true',
        },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.overview.handoffTitle')),
          h(
            'span',
            { className: 'sl-ov-mod-stat' },
            latestHandoff ? `${ovFormatTime(latestHandoff.at)}${latestHandoff.backfilled ? ` · ${t('overlay.badge.backfilled')}` : ''}` : t('overlay.overview.noneYet')
          )
        ),
        latestHandoff
          ? h(
              'div',
              { className: 'sl-ov-row' },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, latestHandoff.sessionTitle || t('overlay.handoff.recentSession')),
                latestHandoff.synced
                  ? h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.badge.synced'))
                  : latestHandoff.backfilled
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn is-pri',
                        disabled: Boolean(busyKey),
                        onClick: () => handleSyncBackfill(latestHandoff.id),
                      }, t('overlay.action.syncBackfill'))
                    : h('span', { className: 'sl-ov-badge' }, t('overlay.badge.delivered'))
              ),
              (Array.isArray(latestHandoff.items) ? latestHandoff.items : []).map((it, idx) =>
                h(
                  'div',
                  { key: `${idx}-${it.section}`, className: 'sl-ov-handoff-item' },
                  h('span', { className: 'sl-ov-badge' }, it.sourceTag || it.section || 'note'),
                  h('span', { className: 'sl-ov-handoff-text' }, it.text || '')
                )
              ),
              latestHandoff.archiveRef && api?.inspectStrataArchive
                ? h(
                    'div',
                    { className: 'sl-ov-acts' },
                    h('button', {
                      type: 'button',
                      className: 'sl-ov-link',
                      'data-slate-open-archive': latestHandoff.archiveRef,
                      onClick: () => handleOpenArchive(latestHandoff.archiveRef),
                    }, t('overlay.action.openArchive'))
                  )
                : null
            )
          : h('div', { className: 'sl-ov-empty' }, t('overlay.overview.handoffEmpty'))
      )
    );

    const strataInfo = ovFamilyRowInfo(snapshot?.capabilities, 'strata');
    const mem0Info = ovFamilyRowInfo(snapshot?.capabilities, 'mem0');

    blocks.push(
      h(
        'div',
        { key: 'jump', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico' }), t('overlay.overview.modulesTitle')),
          h('span', { className: 'sl-ov-mod-stat' }, t('overlay.overview.modulesHint'))
        ),
        h(
          'button',
          { type: 'button', className: 'sl-ov-jump', onClick: () => setTab('docs') },
          h('div', null, h('div', { className: 'sl-ov-row-title' }, t('overlay.tab.docs')), h('div', { className: 'sl-ov-row-sub' }, t('overlay.overview.docsSub', docCounts))),
          h('span', { className: 'sl-ov-badge' }, `${sortedEdits.length} ›`)
        ),
        h(
          'button',
          { type: 'button', className: 'sl-ov-jump', onClick: () => setTab('rules') },
          h('div', null, h('div', { className: 'sl-ov-row-title' }, t('overlay.tab.rules')), h('div', { className: 'sl-ov-row-sub' }, t('overlay.overview.rulesSub', { rules: activeRulesCnt, inj: injections.length }))),
          h('span', { className: 'sl-ov-badge' }, `${activeRulesCnt} ›`)
        ),
        h(
          'button',
          { type: 'button', className: 'sl-ov-jump', onClick: () => setTab('eco') },
          h('div', null, h('div', { className: 'sl-ov-row-title' }, t('overlay.tab.eco')), h('div', { className: 'sl-ov-row-sub' }, `Strata: ${t(`settings.family.state.${strataInfo.state}`)} · Mem0: ${t(`settings.family.state.${mem0Info.state}`)}`)),
          h('span', { className: 'sl-ov-badge' }, '›')
        )
      )
    );

    return blocks;
  };

  const renderDocsTab = () => {
    const docsPaths = scopedOverlay?.docsPaths && typeof scopedOverlay.docsPaths === 'object'
      ? Object.values(scopedOverlay.docsPaths).filter((v) => typeof v === 'string' && v.trim())
      : [];
    const extBannerCard = externalEdits.length > 0
      ? h(
          'div',
          { key: 'ext-edits', className: 'sl-ov-mod-card sl-ov-ext-card', 'data-slate-external-edits': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-warn' }), t('overlay.docs.unverifiedTitle')),
            h('span', { className: 'sl-ov-badge is-warn' }, t('overlay.docs.unverifiedBadge'))
          ),
          h('div', { className: 'sl-ov-row-sub' }, t('overlay.docs.unverifiedDesc')),
          externalEdits.map((ext) => {
            const secKey = ['spec', 'context', 'decision', 'progress', 'rules', 'doc'].includes(ext.section) ? ext.section : 'doc';
            const kindKey = ['modified', 'added', 'deleted'].includes(ext.kind) ? ext.kind : 'modified';
            return h(
              'div',
              { key: ext.relPath, className: 'sl-ov-row', 'data-slate-external-edit-row': ext.relPath },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('code', { className: 'sl-ov-code' }, ext.relPath),
                h('span', { className: 'sl-ov-badge is-warn' }, `${t(`overlay.extSection.${secKey}`)} · ${t(`overlay.extKind.${kindKey}`)}`)
              )
            );
          }),
          h(
            'div',
            { className: 'sl-ov-acts' },
            h('button', {
              type: 'button',
              className: 'sl-ov-btn is-pri',
              disabled: actionDisabled,
              'data-slate-ack-external-edits': 'true',
              onClick: handleAckExternalEdits,
            }, t('overlay.action.ackExternalEdits'))
          )
        )
      : null;

    const modeCard = h(
      'div',
      { key: 'mode', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.docs.storageTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.docs.activeItems', { n: docCounts.total }))
      ),
      h(
        'div',
        { className: 'sl-ov-row sl-ov-docs-mode' },
        h('div', { className: 'sl-ov-row-sub sl-ov-docs-mode-desc' }, overlayState?.docsDetected ? t('overlay.docs.detectedDesc') : t('overlay.docs.managedDesc')),
        docsPaths.length > 0
          ? h(
              'div',
              { className: 'sl-ov-row-sub' },
              h('strong', null, t('overlay.docs.pathsLabel'), ' '),
              docsPaths.map((p) => h('code', { key: p, className: 'sl-ov-code', style: { marginRight: '4px' } }, p))
            )
          : null,
        openQuestions.length > 0
          ? h(
              'div',
              { className: 'sl-ov-row-sub' },
              h('strong', null, t('overlay.docs.openQuestionsLabel'), ' '),
              openQuestions.join(' · ')
            )
          : null,
        h(
          'div',
          { className: 'sl-ov-auto-row' },
          h('span', { className: 'sl-ov-label' }, t('overlay.docs.autonomyLabel')),
          h(
            'div',
            { className: 'sl-ov-seg', role: 'radiogroup', 'aria-label': t('overlay.docs.autonomyLabel') },
            OVERLAY_AUTONOMY_CHOICES.map((choice) =>
              h(
                'button',
                {
                  key: choice,
                  type: 'button',
                  role: 'radio',
                  'aria-checked': autonomy === choice ? 'true' : 'false',
                  disabled: actionDisabled,
                  className: `sl-ov-seg-btn${autonomy === choice ? ' is-on' : ''}`,
                  'data-slate-autonomy': choice,
                  onClick: () => handleAutonomyChange(choice),
                },
                t(`overlay.autonomy.${choice}`)
              )
            )
          )
        ),
        h(
          'div',
          { className: 'sl-ov-acts' },
          h('button', { type: 'button', className: 'sl-ov-btn is-pri', 'data-slate-open-full-docs': 'true', onClick: () => openModal('context') }, t('overlay.action.viewFullDocs')),
          api?.previewRepoDocsInit
            ? h('button', {
                type: 'button',
                className: 'sl-ov-btn',
                disabled: actionDisabled,
                'data-slate-open-init-wizard': 'true',
                onClick: openInitWizard,
              }, scopedOverlay?.docsDetected ? t('overlay.action.reinitRepoDocs') : t('overlay.action.initRepoDocs'))
            : null
        )
      )
    );

    const editsCard = h(
      'div',
      { key: 'edits', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico' }), t('overlay.docs.editsTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.docs.editsCount', { n: sortedEdits.length }))
      ),
      sortedEdits.length === 0
        ? h('div', { className: 'sl-ov-empty' }, t('overlay.docs.noEdits'))
        : sortedEdits.map((ed) => {
            const exp = Boolean(expandedDiffIds[ed.id]);
            const conflict = undoConflicts[ed.id] || null;
            const statusCls = ed.status === 'pending' ? ' is-warn' : ed.status === 'applied' ? ' is-ok' : '';
            const statusLabel = t(`overlay.editStatus.${ed.status || 'applied'}`);
            return h(
              'div',
              { key: ed.id, className: 'sl-ov-row', 'data-slate-edit-row': ed.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, h('code', { className: 'sl-ov-code' }, ed.targetPath || 'doc'), ' · ', ed.summary || ''),
                h('span', { className: `sl-ov-badge${statusCls}` }, statusLabel)
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                h('span', null, `${ovFormatTime(ed.at)}${ed.sourceKind ? ` · ${ed.sourceKind}` : ''}`),
                h(
                  'span',
                  { className: 'sl-ov-inline-acts' },
                  h('button', { type: 'button', className: 'sl-ov-link', 'data-slate-toggle-diff': ed.id, onClick: () => toggleDiff(ed.id) }, exp ? t('overlay.docs.hideDiff') : t('overlay.docs.showDiff')),
                  ed.status === 'applied'
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn',
                        disabled: actionDisabled,
                        'data-slate-undo-edit': ed.id,
                        onClick: () => handleUndo(ed.id),
                      }, t('overlay.action.undo'))
                    : null,
                  ed.status === 'pending'
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn is-pri',
                        disabled: actionDisabled,
                        onClick: () => handleApprove(ed.id),
                      }, t('overlay.action.approve'))
                    : null,
                  ed.status === 'pending'
                    ? h('button', {
                        type: 'button',
                        className: 'sl-ov-btn',
                        disabled: actionDisabled,
                        onClick: () => handleReject(ed.id),
                      }, t('overlay.action.reject'))
                    : null
                )
              ),
              exp ? h(SlateOverlayDiffBox, { item: ed, t }) : null,
              conflict
                ? h(
                    'div',
                    { className: 'sl-ov-conflict-box', 'data-slate-undo-conflict': ed.id },
                    h('div', null, t('overlay.docs.undoConflictDetail', {
                      expected: conflict.expectedHash || conflict.baseHash || '—',
                      current: conflict.currentHash || '—',
                    })),
                    h(
                      'div',
                      { className: 'sl-ov-acts' },
                      h('button', { type: 'button', className: 'sl-ov-btn', onClick: () => openModal('context') }, t('overlay.action.viewFullDocs')),
                      h('button', {
                        type: 'button',
                        className: 'sl-ov-link',
                        onClick: () => setUndoConflicts((prev) => {
                          const next = { ...prev };
                          delete next[ed.id];
                          return next;
                        }),
                      }, t('overlay.action.dismiss'))
                    )
                  )
                : null
            );
          })
    );

    return extBannerCard ? [extBannerCard, modeCard, editsCard] : [modeCard, editsCard];
  };

  const renderRulesTab = () => [
    recurringRules.length > 0
      ? h(
          'div',
          { key: 'recurring', className: 'sl-ov-mod-card', 'data-slate-recurring-card': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.rules.recurringTitle')),
            h('span', { className: 'sl-ov-mod-stat' }, String(recurringRules.length))
          ),
          h('div', { className: 'sl-ov-row-sub' }, t('overlay.rules.recurringDesc')),
          recurringRules.map((grp) => {
            const promoState = promotedMem0Rules[grp.ruleId] || grp.promoted || null;
            const isQueued = Boolean(promoState && (promoState.promoteStatus === 'queued' || promoState.event === 'QUEUED'));
            const isSynced = Boolean(promoState && !isQueued);
            const matchCount = Number.isInteger(grp.count) ? grp.count : (grp.sourceProjects?.length || 2);
            return h(
              'div',
              { key: grp.ruleId || grp.text, className: 'sl-ov-rule-row', 'data-slate-recurring-row': grp.ruleId },
              h(
                'div',
                { className: 'sl-ov-rule-main' },
                h('div', { className: 'sl-ov-row-title' }, grp.text),
                h(
                  'div',
                  { className: 'sl-ov-row-sub' },
                  h('span', { className: 'sl-ov-badge' }, t('overlay.rules.recurringProjects', { n: matchCount })),
                  isQueued ? h('span', { className: 'sl-ov-badge is-warn', 'data-slate-queued-mem0': grp.ruleId }, t('overlay.action.queuedMem0')) : null
                )
              ),
              isSynced
                ? h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.action.promotedMem0'))
                : api?.promoteRuleToMem0
                  ? h('button', {
                      type: 'button',
                      className: 'sl-ov-btn is-pri',
                      disabled: actionDisabled,
                      'data-slate-promote-mem0': grp.ruleId,
                      onClick: () => handlePromoteRuleMem0(grp.ruleId, grp.text),
                    }, isQueued ? t('overlay.action.resyncMem0') : t('overlay.action.promoteMem0'))
                  : null
            );
          })
        )
      : null,
    h(
      'div',
      { key: 'inj', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-warn' }), t('overlay.rules.injectionsTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.rules.injectionsCount', { n: injections.length }))
      ),
      injections.length === 0
        ? h('div', { className: 'sl-ov-empty' }, t('overlay.rules.noInjections'))
        : injections.map((inj) => {
            const exp = Boolean(expandedInjIds[inj.id]);
            const kindLabel = inj.kind === 'handoff' ? t('overlay.rules.kindHandoff') : t('overlay.rules.kindReminder');
            return h(
              'div',
              { key: inj.id, className: `sl-ov-row${inj.muted ? ' is-muted' : ''}`, 'data-slate-inj-row': inj.id },
              h(
                'div',
                { className: 'sl-ov-row-top' },
                h('div', { className: 'sl-ov-row-title' }, inj.summary || kindLabel),
                h('span', { className: `sl-ov-badge${inj.muted ? '' : inj.promotedRuleId ? ' is-ok' : ' is-warn'}` }, inj.muted ? t('overlay.rules.muted') : inj.promotedRuleId ? t('overlay.rules.promoted') : kindLabel)
              ),
              h(
                'div',
                { className: 'sl-ov-row-sub' },
                h('span', null, `${ovFormatTime(inj.at)}${inj.reason ? ` · ${inj.reason}` : ''}`),
                h('button', { type: 'button', className: 'sl-ov-link', 'data-slate-toggle-inj': inj.id, onClick: () => toggleInj(inj.id) }, exp ? t('overlay.docs.hideDiff') : t('overlay.rules.showDetail'))
              ),
              exp
                ? h(
                    'div',
                    { className: 'sl-ov-detail-box' },
                    inj.body ? h('div', { className: 'sl-ov-quote' }, h('strong', null, `${t('overlay.rules.sentText')}: `), inj.body) : null,
                    h(
                      'div',
                      { className: 'sl-ov-acts' },
                      h('button', {
                        type: 'button',
                        className: 'sl-ov-btn',
                        disabled: actionDisabled,
                        'data-slate-reinject': inj.id,
                        onClick: () => handleReinject(inj),
                      }, t('overlay.action.reinject')),
                      !inj.promotedRuleId
                        ? h('button', {
                            type: 'button',
                            className: 'sl-ov-btn is-pri',
                            disabled: actionDisabled,
                            'data-slate-promote-inj': inj.id,
                            onClick: () => handlePromoteInj(inj),
                          }, t('overlay.action.promoteRule'))
                        : null,
                      inj.kind !== 'handoff'
                        ? h('button', {
                            type: 'button',
                            className: 'sl-ov-link',
                            disabled: actionDisabled,
                            'data-slate-mute-inj': inj.id,
                            onClick: () => handleMuteInj(inj),
                          }, inj.muted ? t('overlay.action.unmute') : t('overlay.action.mute'))
                        : null
                    )
                  )
                : null
            );
          })
    ),
    h(
      'div',
      { key: 'rules', className: 'sl-ov-mod-card' },
      h(
        'div',
        { className: 'sl-ov-mod-head' },
        h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.rules.activeTitle')),
        h('span', { className: 'sl-ov-mod-stat' }, t('overlay.rules.activeCount', { n: activeRulesCnt }))
      ),
      rules.length === 0
        ? h('div', { className: 'sl-ov-empty' }, t('overlay.rules.noRules'))
        : rules.map((r) => {
            const isManual = r.source === 'manual' || r.source === 'promoted';
            const isLearned = r.source === 'decision-learned' || r.source === 'fold-learned';
            const srcLabel = isManual
              ? t('overlay.rules.sourceManual')
              : isLearned
                ? t('overlay.rules.sourceLearned')
                : t('overlay.rules.sourceAuto');
            const promoRec = promotedMem0Rules[r.id] || null;
            const queuedMem0 = Boolean(promoRec && (promoRec.promoteStatus === 'queued' || promoRec.event === 'QUEUED'));
            const syncedMem0 = Boolean(promoRec && !queuedMem0);
            return h(
              'div',
              { key: r.id, className: `sl-ov-rule-row${r.active === false ? ' is-off' : ''}`, 'data-slate-rule-row': r.id },
              h(
                'div',
                { className: 'sl-ov-rule-main' },
                h('div', { className: 'sl-ov-row-title' }, r.text || ''),
                h(
                  'div',
                  { className: 'sl-ov-row-sub' },
                  h('span', { className: 'sl-ov-badge' }, srcLabel),
                  h('span', null, r.active === false ? t('overlay.rules.stateOff') : t('overlay.rules.stateOn')),
                  syncedMem0 ? h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.action.promotedMem0')) : null,
                  queuedMem0 ? h('span', { className: 'sl-ov-badge is-warn', 'data-slate-queued-mem0': r.id }, t('overlay.action.queuedMem0')) : null
                )
              ),
              h(
                'div',
                { className: 'sl-ov-acts' },
                !syncedMem0 && r.active !== false && api?.promoteRuleToMem0 && trioContracts?.mem0Sync?.state === 'linked'
                  ? h('button', {
                      type: 'button',
                      className: 'sl-ov-link',
                      disabled: actionDisabled,
                      'data-slate-promote-rule-mem0': r.id,
                      onClick: () => handlePromoteRuleMem0(r.id, r.text),
                    }, queuedMem0 ? t('overlay.action.resyncMem0') : t('overlay.action.promoteMem0'))
                  : null,
                h('button', {
                  type: 'button',
                  className: 'sl-ov-btn',
                  disabled: actionDisabled,
                  'data-slate-toggle-rule': r.id,
                  onClick: () => handleToggleRule(r),
                }, r.active === false ? t('overlay.action.enable') : t('overlay.action.disable')),
                api?.deleteRule
                  ? h('button', {
                      type: 'button',
                      className: 'sl-ov-btn',
                      disabled: actionDisabled,
                      'data-slate-delete-rule': r.id,
                      onClick: () => handleDeleteRule(r),
                    }, t('overlay.action.deleteRule'))
                  : null
              )
            );
          }),
      h(
        'form',
        { className: 'sl-ov-add-rule', onSubmit: handleAddRule },
        h('input', {
          type: 'text',
          className: 'sl-ov-input',
          value: ruleInput,
          placeholder: t('overlay.rules.addPlaceholder'),
          'aria-label': t('overlay.rules.addPlaceholder'),
          'data-slate-add-rule-input': 'true',
          onChange: (e) => setRuleInput(e.target.value),
        }),
        h('button', { type: 'submit', className: 'sl-ov-btn is-pri', disabled: actionDisabled || !ruleInput.trim(), 'data-slate-add-rule-btn': 'true' }, t('overlay.action.addRule'))
      )
    ),
    mutedRules.length > 0
      ? h(
          'div',
          { key: 'muted-pol', className: 'sl-ov-mod-card', 'data-slate-muted-policies': 'true' },
          h(
            'div',
            { className: 'sl-ov-mod-head' },
            h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico' }), t('overlay.rules.mutedTitle')),
            h('span', { className: 'sl-ov-mod-stat' }, t('overlay.rules.mutedCount', { n: mutedRules.length }))
          ),
          mutedRules.map((m) =>
            h(
              'div',
              { key: m.key, className: 'sl-ov-rule-row is-off', 'data-slate-muted-policy-row': m.key },
              h(
                'div',
                { className: 'sl-ov-rule-main' },
                h('div', { className: 'sl-ov-row-title' }, m.summary || m.reason || m.key)
              ),
              api?.setMutePolicy
                ? h('button', {
                    type: 'button',
                    className: 'sl-ov-link',
                    disabled: actionDisabled,
                    'data-slate-unmute-policy': m.key,
                    onClick: () => handleUnmutePolicy(m),
                  }, t('overlay.action.unmute'))
                : null
            )
          )
        )
      : null,
  ];

  const renderContractBadge = (cState) => {
    if (cState?.state === 'linked') {
      return h('span', { className: 'sl-ov-badge is-ok' }, t('overlay.eco.contractLinked', { v: cState.detail || 'v1' }));
    }
    return h('span', { className: 'sl-ov-badge' }, t('overlay.eco.contractOff'));
  };

  const renderEcoTab = () => {
    const strataInfo = ovFamilyRowInfo(snapshot?.capabilities, 'strata');
    const mem0Info = ovFamilyRowInfo(snapshot?.capabilities, 'mem0');
    return [
      h(
        'div',
        { key: 'contracts', className: 'sl-ov-mod-card', 'data-slate-eco-contracts': 'true' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: 'sl-ov-ico is-ok' }), t('overlay.eco.contractsTitle'))
        ),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'strataBudget'), renderContractBadge(trioContracts?.strataBudget)),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'strataArchive'), renderContractBadge(trioContracts?.strataArchive)),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'mem0Context'), renderContractBadge(trioContracts?.mem0Context)),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, 'mem0Sync'), renderContractBadge(trioContracts?.mem0Sync)),
        h(
          'div',
          { className: 'sl-ov-stat-grid' },
          h('div', { className: 'sl-ov-stat-cell' }, h('span', { className: 'sl-ov-stat-num', 'data-slate-stat-archives': 'true' }, String(trioStats.archiveLinksCount || 0)), h('span', { className: 'sl-ov-stat-lbl' }, t('overlay.eco.statsArchive'))),
          h('div', { className: 'sl-ov-stat-cell' }, h('span', { className: 'sl-ov-stat-num', 'data-slate-stat-superseded': 'true' }, String(trioStats.supersededSyncedCount || 0)), h('span', { className: 'sl-ov-stat-lbl' }, t('overlay.eco.statsSuperseded'))),
          h('div', { className: 'sl-ov-stat-cell' }, h('span', { className: 'sl-ov-stat-num', 'data-slate-stat-promoted': 'true' }, String(trioStats.promotedRulesCount || 0)), h('span', { className: 'sl-ov-stat-lbl' }, t('overlay.eco.statsPromoted')))
        )
      ),
      h(
        'div',
        { key: 'strata', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: `sl-ov-ico${strataInfo.state === 'linked' ? ' is-ok' : ''}` }), 'DSH-Strata'),
          h('span', { className: `sl-ov-badge${strataInfo.state === 'linked' ? ' is-ok' : ''}` }, t(`settings.family.state.${strataInfo.state}`))
        ),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.handoffKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.strataDesc'))),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.reserveKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.strataReserve')))
      ),
      h(
        'div',
        { key: 'mem0', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: `sl-ov-ico${mem0Info.state === 'linked' ? ' is-ok' : ''}` }), 'DSH-Mem0'),
          h('span', { className: `sl-ov-badge${mem0Info.state === 'linked' ? ' is-ok' : ''}` }, t(`settings.family.state.${mem0Info.state}`))
        ),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.syncKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.mem0Desc'))),
        h('div', { className: 'sl-ov-eco-row' }, h('span', { className: 'sl-ov-eco-k' }, t('overlay.eco.reserveKey')), h('span', { className: 'sl-ov-eco-v' }, t('overlay.eco.mem0Reserve')))
      ),
      h(
        'div',
        { key: 'repo-docs', className: 'sl-ov-mod-card' },
        h(
          'div',
          { className: 'sl-ov-mod-head' },
          h('span', { className: 'sl-ov-mod-title' }, h('i', { className: `sl-ov-ico${scopedOverlay?.docsDetected ? ' is-ok' : ''}` }), t('overlay.eco.docsBridgeTitle')),
          h('span', { className: `sl-ov-badge${scopedOverlay?.docsDetected ? ' is-ok' : ''}` }, scopedOverlay?.docsDetected ? t('overlay.eco.docsBridgeReady') : t('overlay.eco.docsBridgeNone'))
        ),
        h('div', { className: 'sl-ov-row-sub' }, t('overlay.eco.docsBridgeDesc')),
        api?.previewRepoDocsInit
          ? h(
              'div',
              { className: 'sl-ov-acts' },
              h('button', {
                type: 'button',
                className: 'sl-ov-btn is-pri',
                disabled: actionDisabled,
                'data-slate-eco-init-wizard': 'true',
                onClick: openInitWizard,
              }, scopedOverlay?.docsDetected ? t('overlay.action.reinitRepoDocs') : t('overlay.action.initRepoDocs'))
            )
          : null
      ),
    ];
  };

  const headline = attentionCount > 0
    ? t('overlay.headline.attention', { n: attentionCount })
    : (sortedEdits.length > 0 || handoffs.length > 0 ? t('overlay.headline.ready') : t('overlay.headline.calm'));

  return h(
    React.Fragment,
    null,
    h(
      'div',
      {
        ref: cardRef,
        className: `sl-ov-card${boxStyle ? '' : ' is-fallback'}`,
        style: boxStyle || undefined,
        role: 'dialog',
        'aria-label': t('overlay.ariaLabel'),
        'data-slate-overlay': 'true',
        'data-tab': tab,
        lang: locale,
      },
      h(
        'div',
        { className: 'sl-ov-top' },
        h(
          'div',
          { className: 'sl-ov-head-top' },
          h(
            'div',
            { className: 'sl-ov-head-meta' },
            projectsList.length > 1
              ? h(
                  'select',
                  {
                    className: 'sl-ov-proj-select',
                    'aria-label': t('overlay.projectSelect'),
                    value: activePid || '',
                    onChange: (e) => {
                      const nextPid = e.target.value || null;
                      resetProjectEphemeralState(nextPid);
                    },
                  },
                  projectsList.map((p) =>
                    h(
                      'option',
                      { key: p.projectId, value: p.projectId },
                      ovProjectDisplayName({ projectId: p.projectId, snapshot, overlayState, fallbackName: p.name })
                    )
                  )
                )
              : h('strong', { className: 'sl-ov-proj-name' }, projectName),
            h('span', { 'aria-hidden': 'true' }, '·'),
            h('span', null, overlayState?.docsDetected ? t('overlay.mode.docsDetected') : t('overlay.mode.managed'))
          ),
          h(
            'div',
            { className: 'sl-ov-head-right' },
            h('span', { className: `sl-ov-badge${autonomy === 'confirm' ? ' is-warn' : ''}` }, t(`overlay.autonomy.${autonomy}`)),
            h('button', { type: 'button', className: 'sl-ov-link', onClick: () => openModal('context') }, t('overlay.action.fullDocsShort')),
            h('button', { type: 'button', className: 'sl-ov-close-x', 'aria-label': t('overlay.action.close'), 'data-slate-overlay-close': 'true', onClick: onClose }, '×')
          )
        ),
        h('div', { className: `sl-ov-head-title${attentionCount === 0 ? ' is-calm' : ''}` }, headline),
        bannerMsg ? h('div', { className: `sl-ov-banner is-${bannerMsg.kind}` }, bannerMsg.text) : null
      ),
      h(
        'div',
        { className: 'sl-ov-tabs', role: 'tablist' },
        OVERLAY_TABS.map((key) => {
          const badge = key === 'overview'
            ? (attentionCount > 0 ? String(attentionCount) : '')
            : key === 'docs'
              ? String(sortedEdits.length)
              : key === 'rules'
                ? String(activeRulesCnt)
                : '';
          return h(
            'button',
            {
              key,
              type: 'button',
              role: 'tab',
              'aria-selected': tab === key ? 'true' : 'false',
              className: `sl-ov-tab${tab === key ? ' is-on' : ''}`,
              'data-slate-ov-tab': key,
              onClick: () => setTab(key),
            },
            t(`overlay.tab.${key}`),
            badge ? h('span', { className: 'sl-ov-tab-cnt' }, badge) : null
          );
        })
      ),
      h(
        'div',
        { className: 'sl-ov-body' },
        loading && !scopedOverlay
          ? h('div', { className: 'sl-ov-empty' }, t('shell.loading'))
          : loadError
            ? h(
                'div',
                { className: 'sl-ov-empty', 'data-slate-load-error': 'true' },
                h('div', null, loadError),
                h('button', { type: 'button', className: 'sl-ov-btn', 'data-slate-retry': 'true', style: { marginTop: '8px' }, onClick: () => fetchState(activePid) }, t('overlay.action.retry'))
              )
            : tab === 'overview'
              ? renderOverviewTab()
              : tab === 'docs'
                ? renderDocsTab()
                : tab === 'rules'
                  ? renderRulesTab()
                  : renderEcoTab()
      ),
      h(
        'div',
        { className: 'sl-ov-foot' },
        h('button', { type: 'button', className: 'sl-ov-link', onClick: () => openModal('context') }, t('overlay.action.viewFullDocs')),
        h('button', { type: 'button', className: 'sl-ov-link', onClick: () => { onClose(); onOpenSettings?.(); } }, t('dock.card.settings'))
      )
    ),
    h(SlateFullDocModal, {
      open: modalOpen,
      doc: scopedOverlay?.doc || null,
      activeSection: modalSec,
      onSelectSection: setModalSec,
      onOpenArchive: api?.inspectStrataArchive ? handleOpenArchive : null,
      onClose: () => setModalOpen(false),
      t,
      locale,
    }),
    h(SlateArchiveModal, {
      open: archiveModalOpen,
      loading: archiveLoading,
      archiveRef: archiveRefActive,
      result: archiveResult,
      onClose: () => setArchiveModalOpen(false),
      t,
      locale,
    }),
    h(SlateInitWizardModal, {
      open: initModalOpen,
      loading: initLoading,
      writing: initWriting,
      errorText: initError,
      preview: initPreview,
      progressStrategy: initProgressStrategy,
      agentsPolicy: initAgentsPolicy,
      existingDocsPolicy: initExistingDocsPolicy,
      onChangeProgressStrategy: handleChangeProgressStrategy,
      onChangeAgentsPolicy: handleChangeAgentsPolicy,
      onChangeExistingDocsPolicy: handleChangeExistingDocsPolicy,
      onRefresh: () => loadInitPreview({ progressStrategy: initProgressStrategy, agentsPolicy: initAgentsPolicy, existingDocsPolicy: initExistingDocsPolicy }),
      onConfirm: handleConfirmInitWrite,
      onClose: () => setInitModalOpen(false),
      t,
      locale,
    })
  );
}
    const SLATE_M4 = (() => {
      const DOCK_CSS = "/* DSH-Slate Composer Dock (SPEC §4.8), S1 glyph (§4.10) and settings page (§4.9).\n   Host tokens only. The two ice-blue values appear only in `.slate-glyph.is-success`\n   (gate X5 / X10). Theme selector follows DSH-Mem0: body[data-ds-dark-theme]. */\n\n.slate-dock-wrap { position: relative; display: inline-flex; max-width: 100%; }\n.slate-dock { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 11px; line-height: 1.5; padding: 0 2px; cursor: pointer; white-space: nowrap; max-width: 100%; }\n.slate-dock:hover { color: var(--dsw-alias-label-secondary); }\n.slate-dock:focus-visible { outline: 1px solid var(--dsw-alias-border-l3); outline-offset: 1px; border-radius: 4px; }\n/* M10 glyph colours (§4.8.2): three family colours plus light grey, never yellow (gate X17).\n   Resting colour is the foreground (label-primary, black / white with the theme), as on the\n   Mem0 and Strata docks; the short line stays grey. Theme selector as in DSH-Mem0. */\n.slate-glyph { width: 18px; height: 18px; flex: none; overflow: visible; color: var(--dsw-alias-label-primary); transition: color .25s ease, filter .25s ease, opacity .25s ease; }\n.slate-glyph.is-error { color: var(--dsw-alias-state-error-primary); }\nbody[data-ds-dark-theme] .slate-glyph.is-success { color: #7dd3fc; filter: drop-shadow(0 0 2px color-mix(in srgb, #7dd3fc 65%, transparent)); }\nbody:not([data-ds-dark-theme]) .slate-glyph.is-success { color: #38bdf8; filter: drop-shadow(0 0 2px color-mix(in srgb, #38bdf8 65%, transparent)); }\n.slate-glyph.is-unavailable { color: var(--dsw-alias-label-tertiary); opacity: .55; }\n/* Motion D (§4.8.3): the S1 lanes move. Running: one CSS transform inside the middle lane's clip.\n   Events run as short requestAnimationFrame loops in dock.js; idle is 0 frames. */\n.slate-glyph .slate-sweep { opacity: 0; }\n.slate-glyph.is-sweep .slate-t2 { opacity: .5; }\n.slate-glyph.is-sweep .slate-sweep { animation: slate-sweep 3.4s ease-in-out infinite; }\n@keyframes slate-sweep { 0% { transform: translateX(0); opacity: 0; } 8% { opacity: 1; } 60% { transform: translateX(19px); opacity: 1; } 66%, 100% { transform: translateX(19px); opacity: 0; } }\n/* Waiting for you: after the raise the node is a ring until every waiting session clears. */\n.slate-glyph.is-hollow:not([data-motion=\"raise\"]) .slate-pulse { fill: none; stroke: currentColor; stroke-width: 1.5px; }\n.slate-dock-text { overflow: hidden; text-overflow: ellipsis; animation: slate-fade .25s ease; }\n@keyframes slate-fade { from { opacity: .25; } to { opacity: 1; } }\n/* Reduced motion: colour only. The hollow node and the dashed lanes are static shapes and stay. */\n@media (prefers-reduced-motion: reduce) {\n  .slate-dock-text, .slate-glyph, .slate-glyph *, .slate-glyph.is-sweep .slate-sweep { animation: none; transition: none; }\n  .slate-glyph.is-sweep .slate-t2 { opacity: .72; }\n}\n.slate-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }\n\n/* Hover card: same box as .strata-dock-card, opens upwards, 8px transparent bridge. */\n.slate-dock-card { position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 60; box-sizing: border-box; width: max-content; min-width: 240px; max-width: min(380px, 90vw); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 6px 20px rgba(0, 0, 0, .14); padding: 8px 10px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); white-space: normal; text-align: left; display: none; flex-direction: column; gap: 2px; }\n.slate-dock-card::after { content: ''; position: absolute; left: 0; right: 0; top: 100%; height: 8px; }\n.slate-dock-wrap:hover .slate-dock-card, .slate-dock-wrap:focus-within .slate-dock-card { display: flex; }\n.slate-dock-card-title { font-weight: 600; color: var(--dsw-alias-label-primary); }\n.slate-dock-card-lead { color: var(--dsw-alias-label-primary); margin-bottom: 2px; overflow-wrap: anywhere; }\n.slate-dock-card-line { color: var(--dsw-alias-label-secondary); }\n.slate-dock-card-recent { display: flex; flex-direction: column; gap: 1px; padding: 3px 0; margin: 2px 0; border-top: 1px solid var(--dsw-alias-border-l1); border-bottom: 1px solid var(--dsw-alias-border-l1); }\n.slate-dock-card-attention { display: flex; flex-direction: column; gap: 1px; }\n.slate-dock-card-item { display: block; max-width: 100%; border: 0; background: transparent; padding: 0; font: inherit; color: var(--dsw-alias-label-secondary); text-align: left; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.slate-dock-card-item:hover { color: var(--dsw-alias-label-primary); text-decoration: underline; }\n.slate-dock-card-foot { display: flex; align-items: center; gap: 10px; margin-top: 4px; color: var(--dsw-alias-label-tertiary); font-size: 11px; }\n.slate-dock-link { border: 0; background: transparent; padding: 0; font: inherit; color: var(--dsw-alias-label-secondary); cursor: pointer; text-decoration: underline; }\n.slate-dock-link:hover { color: var(--dsw-alias-label-primary); }\n\n/* Tab title glyph (18px, monochrome). */\n.slate-tab-glyph { width: 18px; height: 18px; flex: none; display: block; color: currentColor; }\n\n/* ---- Settings page (§4.9.1): same layout as the Strata page, graphite only. ---- */\n.slate-page { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 820px; min-width: 0; box-sizing: border-box; container-type: inline-size; container-name: slate-page; padding: 2px 0 18px; color: var(--dsw-alias-label-primary); font-family: var(--dsw-font-family, inherit); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }\n.slate-page *, .slate-page *::before, .slate-page *::after { box-sizing: border-box; }\n.slate-title { font-size: 16px; font-weight: 600; margin: 0 0 4px; }\n.slate-sub { color: var(--dsw-alias-label-tertiary); margin: 0; font-size: 12px; }\n.slate-card { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; min-width: 0; max-width: 100%; }\n.slate-card-title { font-size: 13px; font-weight: 600; margin: 0; }\n.slate-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; }\n.slate-label { font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 500; }\n.slate-segments { display: grid; grid-template-columns: repeat(var(--slate-segments, 3), minmax(0, 1fr)); gap: 8px; width: 100%; min-width: 0; }\n.slate-segment { min-width: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); padding: 7px 6px; font: inherit; font-size: 12px; cursor: pointer; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.slate-segment:hover { background: var(--dsw-alias-bg-layer-2); }\n.slate-segment[data-active=\"true\"] { border-color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-segment:disabled { opacity: .5; cursor: default; }\n.slate-hint { font-size: 11px; color: var(--dsw-alias-label-tertiary); margin: 0; }\n.slate-toggle-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; min-width: 0; }\n.slate-toggle-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }\n.slate-toggle-label { font-size: 12px; font-weight: 500; }\n.slate-toggle { position: relative; flex: 0 0 auto; width: 34px; height: 20px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-3); padding: 0; cursor: pointer; }\n.slate-toggle span { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-label-tertiary); transition: left .12s; }\n.slate-toggle[data-on=\"true\"] { background: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-primary); }\n.slate-toggle[data-on=\"true\"] span { left: 16px; background: var(--dsw-alias-bg-layer-1); }\n.slate-toggle:disabled { opacity: .5; cursor: default; }\n@media (prefers-reduced-motion: reduce) { .slate-toggle span { transition: none; } }\n.slate-family { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.slate-family-row { display: grid; grid-template-columns: minmax(72px, 84px) minmax(0, 1fr); column-gap: 12px; align-items: baseline; font-size: 12px; min-width: 0; }\n.slate-family-name { font-weight: 500; color: var(--dsw-alias-label-primary); white-space: nowrap; }\n.slate-family-status { color: var(--dsw-alias-label-tertiary); min-width: 0; overflow-wrap: anywhere; }\n.slate-family-state { color: var(--dsw-alias-label-secondary); font-weight: 500; }\n.slate-family-state[data-state=\"linked\"] { color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-list-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; font-size: 12px; color: var(--dsw-alias-label-secondary); min-width: 0; }\n.slate-list-row > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.slate-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n.slate-primary, .slate-secondary { border-radius: 8px; padding: 7px 14px; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; border: 1px solid transparent; white-space: nowrap; }\n.slate-primary { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-1); }\n.slate-secondary { background: transparent; color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l2); }\n.slate-primary:disabled, .slate-secondary:disabled { opacity: .5; cursor: default; }\n.slate-ok { color: var(--dsw-alias-label-secondary); font-size: 12px; }\n.slate-error { color: var(--dsw-alias-state-error-primary); font-size: 12px; margin: 0; }\n/* Floating save bar: same values as DSH-Mem0's .mem0-savebar / .mem0-sm. The dot colours are in\n   styles.css, because this file may not use the warning token (gate X17). */\n.slate-sm { padding: 4px 10px; font-size: 11px; }\n.slate-savebar { position: sticky; bottom: 12px; z-index: 6; align-self: center; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 10px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); box-shadow: 0 8px 30px rgba(0, 0, 0, .16); border-radius: 12px; padding: 8px 10px 8px 14px; font-size: 12px; max-width: 100%; min-width: 0; }\n.slate-savebar button { flex: 0 1 auto; max-width: 100%; }\n.slate-savebar-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }\n\n/* ---- M10 settings: remind card, level bar (§4.9.4), custom list, board card. Host tokens only. ---- */\n.slate-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; min-width: 0; }\n.slate-level-line { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); min-height: 18px; }\n.slate-level-line b { font-weight: 600; color: var(--dsw-alias-label-primary); }\n.slate-level-base { color: var(--dsw-alias-label-tertiary); }\n.slate-text-button { align-self: flex-start; border: 0; background: transparent; padding: 0; font: inherit; font-size: 12px; color: var(--dsw-alias-label-secondary); text-decoration: underline; cursor: pointer; }\n.slate-text-button:hover { color: var(--dsw-alias-label-primary); }\n.slate-text-button:disabled { opacity: .5; cursor: default; }\n.slate-inline { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }\n.slate-custom { display: flex; flex-direction: column; gap: 8px; }\n.slate-disclosure { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; padding: 0; font: inherit; font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-secondary); cursor: pointer; }\n.slate-disclosure:hover { color: var(--dsw-alias-label-primary); }\n.slate-disclosure:focus-visible { outline: 2px solid var(--dsw-alias-border-l3); outline-offset: 2px; border-radius: 4px; }\n.slate-disclosure-mark { width: 0; height: 0; border-style: solid; border-width: 4px 0 4px 5px; border-color: transparent transparent transparent currentColor; transition: transform .15s ease; }\n.slate-disclosure[aria-expanded=\"true\"] .slate-disclosure-mark { transform: rotate(90deg); }\n.slate-custom-body { display: flex; flex-direction: column; gap: 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); padding: 12px 14px; }\n.slate-other-line { margin-top: -2px; }\n\n/* Level bar: four stops on one rail; the walked part is label-primary. */\n.slate-steps { position: relative; padding: 4px 28px 0; user-select: none; }\n.slate-steps[aria-disabled=\"true\"] { opacity: .5; }\n.slate-steps-inner { position: relative; height: 58px; }\n.slate-steps-rail, .slate-steps-fill { position: absolute; left: 0; right: 0; top: 8px; height: 2px; border-radius: 1px; }\n.slate-steps-rail { background: var(--dsw-alias-border-l2); }\n.slate-steps-fill { background: var(--dsw-alias-label-primary); transform-origin: left center; transform: scaleX(0); }\n.slate-steps-grains { position: absolute; inset: 0; pointer-events: none; overflow: visible; }\n.slate-steps-grain { position: absolute; width: 2px; height: 2px; margin-left: -1px; border-radius: .5px; background: var(--dsw-alias-label-primary); will-change: transform, opacity; }\n.slate-step { position: absolute; top: -1px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 7px; border: 0; background: transparent; padding: 0; font: inherit; font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-tertiary); cursor: pointer; white-space: nowrap; outline: none; }\n.slate-step:disabled { cursor: default; }\n.slate-step-dot { position: relative; box-sizing: border-box; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--dsw-alias-bg-layer-1); border: 1.5px solid var(--dsw-alias-border-l2); transition: background .18s, border-color .18s, box-shadow .2s; }\n.slate-step-dot > span { grid-area: 1 / 1; }\n.slate-step-check { width: 3.5px; height: 6.5px; margin-top: -2px; border: solid var(--dsw-alias-bg-layer-1); border-width: 0 1.6px 1.6px 0; transform: rotate(45deg) scale(.6); opacity: 0; transition: opacity .15s, transform .18s; }\n.slate-step-inner { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-bg-layer-1); transform: scale(0); transition: transform .2s; }\n.slate-step:not(:disabled):hover .slate-step-dot { border-color: var(--dsw-alias-border-l3); }\n.slate-step:not(:disabled):hover { color: var(--dsw-alias-label-secondary); }\n.slate-step:focus-visible .slate-step-dot { outline: 2px solid var(--dsw-alias-border-l3); outline-offset: 3px; }\n.slate-step[data-st=\"done\"] { color: var(--dsw-alias-label-secondary); }\n.slate-step[data-st=\"done\"] .slate-step-dot { background: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-primary); }\n.slate-step[data-st=\"done\"] .slate-step-check { opacity: 1; transform: rotate(45deg) scale(1); }\n/* Current stop: solid dot, a small hollow centre and a soft halo; no double ring. */\n.slate-step[data-st=\"current\"] { color: var(--dsw-alias-label-primary); font-weight: 600; }\n.slate-step[data-st=\"current\"] .slate-step-dot { background: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-label-primary); box-shadow: 0 0 0 5px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); }\n.slate-step[data-st=\"current\"] .slate-step-inner { transform: scale(1); }\n.slate-step-name { display: flex; flex-direction: column; align-items: center; }\n.slate-step-default { font-weight: 400; font-size: 11px; line-height: 14px; color: var(--dsw-alias-label-tertiary); }\n@media (prefers-reduced-motion: reduce) {\n  .slate-step-dot, .slate-step-check, .slate-step-inner, .slate-disclosure-mark { transition: none; }\n}\n/* Active-level waking (user 2026-12-03): plain text warning, a select and two number fields. Host tokens only. */\n.slate-wake { display: flex; flex-direction: column; gap: 8px; }\n.slate-wake-warn { margin: 0; font-size: 12px; color: var(--dsw-alias-label-primary); }\n.slate-wake-row { display: grid; grid-template-columns: minmax(110px, 150px) minmax(0, 1fr); column-gap: 12px; align-items: center; min-width: 0; }\n.slate-select { font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 5px 8px; min-width: 0; max-width: 100%; }\n.slate-select:disabled { opacity: .5; }\n.slate-number { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); min-width: 0; max-width: 100%; }\n.slate-number-input { width: 64px; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 5px 8px; }\n.slate-number-input:disabled { opacity: .5; }\n.slate-wake-sentence { gap: 6px; }\n.slate-wake-lines { display: flex; flex-direction: column; gap: 8px; min-width: 0; max-width: 100%; }\n.slate-wake-sentence .slate-number-input { width: 52px; }\n@media (max-width: 640px) {\n  .slate-wake-row { grid-template-columns: minmax(0, 1fr); row-gap: 6px; }\n  .slate-steps { padding: 4px 18px 0; }\n}\n@container slate-page (max-width: 520px) {\n  .slate-wake-row { grid-template-columns: minmax(0, 1fr); row-gap: 6px; }\n  .slate-steps { padding: 4px 18px 0; }\n}\n@container slate-page (max-width: 360px) {\n  .slate-segments { grid-template-columns: repeat(auto-fit, minmax(64px, 1fr)); gap: 6px; }\n  .slate-segment { white-space: normal; overflow-wrap: anywhere; padding: 6px 8px; }\n  .slate-steps { padding: 4px 0 0; }\n  .slate-steps-inner { height: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }\n  .slate-steps-rail, .slate-steps-fill, .slate-steps-grains { display: none; }\n  .slate-step { position: static; left: auto !important; transform: none; flex-direction: row; align-items: center; justify-content: flex-start; gap: 6px; padding: 6px 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; white-space: normal; text-align: left; min-width: 0; }\n  .slate-step[data-st=\"current\"] { border-color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }\n  .slate-step-name { align-items: flex-start; min-width: 0; }\n  .slate-savebar { justify-content: flex-start; padding: 8px 10px; }\n  .slate-primary, .slate-secondary { white-space: normal; text-align: center; max-width: 100%; }\n}\n";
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

      function SlateDock({ ctx, feed, api, openSession, getLocale, subscribeLocale, sessionId }) {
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
        const [overlayTab, setOverlayTab] = React.useState('overview');
        const [highlightHandoffId, setHighlightHandoffId] = React.useState(null);
        const [overlayTargetProjectId, setOverlayTargetProjectId] = React.useState(null);
        const [handoffToast, setHandoffToast] = React.useState(null);
        const hovered = React.useRef(false);
        const memo = React.useRef(null);
        const seenSnapshot = React.useRef(null);
        const lastHandoffId = React.useRef(null);
        const dockBtnRef = React.useRef(null);

        React.useEffect(() => {
          const sync = () => setFeedState(feed.getState());
          const unsubscribe = feed.subscribe(sync);
          sync();
          return unsubscribe;
        }, [feed]);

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
          if (typeof ovDetectHandoffToast === 'function') {
            const detected = ovDetectHandoffToast({
              snapshot,
              lastSeenId: lastHandoffId.current,
              now,
              fallbackName: tRef.current('overlay.defaultProject'),
            });
            if (detected) {
              lastHandoffId.current = detected.id;
              setHandoffToast(detected);
            }
          }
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

        // Auto-hide the 4-second handoff light toast pill.
        React.useEffect(() => {
          if (!handoffToast) return undefined;
          const ms = typeof HANDOFF_TOAST_MS === 'number' ? HANDOFF_TOAST_MS : 4000;
          const timer = setTimeout(() => setHandoffToast(null), ms);
          return () => clearTimeout(timer);
        }, [handoffToast]);

        const now = Date.now();
        const view = dockView(t, { snapshot: feedState.snapshot, currentSessionId: sessionId || null, failures: feedState.failures, now, dwell, lastTrigger, flashUntil });
        if (view.hidden) return null;

        const toggleOverlay = () => {
          setHandoffToast(null);
          setHighlightHandoffId(null);
          setOverlayTargetProjectId(null);
          setOverlayTab('overview');
          setOverlayOpen((prev) => !prev);
        };
        const openOverlay = (targetTab = 'overview', handoffId = null, targetProjectId = null) => {
          setHandoffToast(null);
          setHighlightHandoffId(handoffId);
          setOverlayTargetProjectId(targetProjectId || null);
          setOverlayTab(targetTab);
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
            },
            h(SlateDockGlyph, { tone: view.tone, hollow: view.hollow, sweep: view.sweep, motion, reduced }),
            // Keyed by the text so the swap back to the short line fades in (not under reduce-motion).
            h('span', { key: view.label, className: 'slate-dock-text', 'aria-hidden': 'true' }, view.label)
          ),
          h('span', { className: 'slate-sr', role: 'status', 'aria-live': 'polite' }, announce),
          !overlayOpen && typeof SlateHandoffToast === 'function'
            ? h(SlateHandoffToast, {
                toast: handoffToast,
                t,
                onClick: () => openOverlay('overview', handoffToast?.id || null, handoffToast?.projectId || null),
              })
            : null,
          typeof SlateStatusOverlay === 'function'
            ? h(SlateStatusOverlay, {
                open: overlayOpen,
                initialTab: overlayTab,
                initialProjectId: overlayTargetProjectId,
                highlightHandoffId,
                onClose: () => {
                  setOverlayOpen(false);
                  setOverlayTargetProjectId(null);
                },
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
      function mountSlateDock(ctx, { feed, api, openSession, getLocale, subscribeLocale }) {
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
                (props) => h(SlateDock, { ctx, feed, api, openSession, getLocale, subscribeLocale, sessionId: props?.sessionId })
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

      function settingsFormatCommandMatch(match) {
        if (!match || typeof match !== 'object') return '';
        const parts = [];
        if (typeof match.exe === 'string' && match.exe) parts.push(match.exe);
        if (Array.isArray(match.args) && match.args.length) parts.push(...match.args.map(String));
        if (typeof match.script === 'string' && match.script) parts.push(match.script);
        if (typeof match.path === 'string' && match.path) parts.push(match.path);
        return parts.join(' ').trim();
      }

      function settingsHumanGlobTarget(globs, t) {
        const tr = typeof t === 'function' ? t : (k) => k;
        const list = Array.isArray(globs) ? globs.map((g) => String(g || '').trim()).filter(Boolean) : [];
        if (!list.length) return tr('settings.learn.target.files');
        const formatOne = (raw) => {
          const g = raw.replace(/^\.\//, '');
          if (g.endsWith('/**') && !g.slice(0, -3).includes('*')) return tr('settings.learn.target.folder', { name: g.slice(0, -3) });
          if (g.endsWith('/*') && !g.slice(0, -2).includes('*')) return tr('settings.learn.target.folder', { name: g.slice(0, -2) });
          const extOnly = g.match(/^(?:\*\*\/)?\*(\.[A-Za-z0-9_-]+)$/);
          if (extOnly) return tr('settings.learn.target.ext', { ext: extOnly[1] });
          const dirExt = g.match(/^([^*?{}]+)\/\*(\.[A-Za-z0-9_-]+)$/);
          if (dirExt) return tr('settings.learn.target.dirExt', { dir: dirExt[1], ext: dirExt[2] });
          return g.replace(/\/\*\*$/, '').replace(/\/\*$/, '');
        };
        return list.map(formatOne).join(tr('settings.typesJoin'));
      }

      function settingsRuleSummary(rule, t) {
        if (typeof sbRuleSummaryText === 'function') return sbRuleSummaryText(rule, t);
        if (!rule || typeof rule !== 'object') return '';
        const tr = typeof t === 'function' ? t : (k) => k;
        const type = rule.type;
        const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
        const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
        if (type === 'pathClass') {
          const glob = Array.isArray(match.glob) ? match.glob.join(', ') : '';
          if (effect.class === 'ignore' || effect.class === 'doc' || effect.class === 'code') return tr(`project.rules.type.pathClass.${effect.class}`, { glob });
          return tr('project.rules.type.pathClass', { glob, cls: String(effect.class || '') });
        }
        if (type === 'verifyCommand') {
          const cmd = settingsFormatCommandMatch(match);
          if (effect.tier === 'A' || effect.tier === 'B' || effect.tier === 'none') return tr(`project.rules.type.verifyCommand.${effect.tier}`, { cmd });
          return tr('project.rules.type.verifyCommand', { cmd, tier: String(effect.tier || '') });
        }
        if (type === 'probeCommand') return tr('project.rules.type.probeCommand', { cmd: settingsFormatCommandMatch(match) });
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
          if (effect.mode === 'general' || effect.mode === 'code') return tr(`project.rules.type.projectMode.${effect.mode}`);
          const mode = effect.mode === 'general' ? tr('project.mode.general') : tr('project.mode.code');
          return tr('project.rules.type.projectMode', { mode });
        }
        return String(rule.label || rule.note || rule.id || '');
      }

      function settingsLearnPlainText(item, t) {
        if (typeof sbLearnPlainText === 'function') return sbLearnPlainText(item, t);
        if (!item || typeof item !== 'object') return '';
        const tr = typeof t === 'function' ? t : (k) => k;
        const rule = item.rule && typeof item.rule === 'object' ? item.rule : item;
        const isGlobal = item.scope === 'global' || rule.scope === 'global';
        const scopeName = isGlobal ? '' : (typeof item.projectName === 'string' && item.projectName.trim() ? item.projectName.trim() : (typeof item.projectId === 'string' && item.projectId.trim() ? item.projectId.trim() : tr('sidebar.project.unassigned')));
        const scopeKey = isGlobal ? 'global' : 'project';
        const type = rule.type;
        const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
        const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
        if (type === 'pathClass') {
          const target = settingsHumanGlobTarget(match.glob, tr);
          const cls = effect.class === 'ignore' || effect.class === 'doc' || effect.class === 'code' ? effect.class : 'ignore';
          return tr(`settings.learn.plain.pathClass.${cls}.${scopeKey}`, { scope: scopeName, target });
        }
        if (type === 'verifyCommand') {
          const cmd = settingsFormatCommandMatch(match);
          const tier = effect.tier === 'A' || effect.tier === 'B' || effect.tier === 'none' ? effect.tier : 'none';
          return tr(`settings.learn.plain.verifyCommand.${tier}.${scopeKey}`, { scope: scopeName, cmd });
        }
        if (type === 'probeCommand') return tr(`settings.learn.plain.probeCommand.${scopeKey}`, { scope: scopeName, cmd: settingsFormatCommandMatch(match) });
        if (type === 'runnerCoverage') {
          const runner = typeof match.runner === 'string' ? match.runner : '';
          const target = settingsHumanGlobTarget(effect.covers, tr);
          return tr(`settings.learn.plain.runnerCoverage.${scopeKey}`, { scope: scopeName, runner, target });
        }
        if (type === 'fileDependency') {
          const target = settingsHumanGlobTarget(match.from, tr);
          const readBy = Array.isArray(effect.readBy) ? effect.readBy.join(', ') : '';
          return tr(`settings.learn.plain.fileDependency.${scopeKey}`, { scope: scopeName, target, readBy });
        }
        if (type === 'projectMode') {
          const mode = effect.mode === 'general' ? 'general' : 'code';
          return tr(`settings.learn.plain.projectMode.${mode}`, { scope: scopeName });
        }
        return settingsRuleSummary(rule, tr);
      }

      function settingsLearnTechExpr(item) {
        const rule = item?.rule && typeof item.rule === 'object' ? item.rule : item;
        if (typeof sbRuleTechDetail === 'function') return sbRuleTechDetail(rule);
        if (!rule || typeof rule !== 'object') return '';
        const type = rule.type || '';
        const match = rule.match && typeof rule.match === 'object' ? rule.match : {};
        const effect = rule.effect && typeof rule.effect === 'object' ? rule.effect : {};
        if (type === 'pathClass') return `pathClass(${Array.isArray(match.glob) ? match.glob.join(', ') : ''}) → ${effect.class || ''}`;
        if (type === 'verifyCommand') return `verifyCommand(${settingsFormatCommandMatch(match)}) → ${effect.tier || ''}`;
        if (type === 'probeCommand') return `probeCommand(${settingsFormatCommandMatch(match)}) → probe`;
        if (type === 'runnerCoverage') return `runnerCoverage(${match.runner || ''}) → ${Array.isArray(effect.covers) ? effect.covers.join(', ') : ''}`;
        if (type === 'fileDependency') return `fileDependency(${Array.isArray(match.from) ? match.from.join(', ') : ''}) → ${Array.isArray(effect.readBy) ? effect.readBy.join(', ') : ''}`;
        if (type === 'projectMode') return `projectMode → ${effect.mode || ''}`;
        return String(rule.id || '');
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

      function SlateAssistDialog({ t, locale, dialog, on }) {
        const isOpen = Boolean(dialog);
        const modalRef = React.useRef(null);
        const returnFocusRef = React.useRef(null);
        const openingRef = React.useRef(false);
        const onRef = React.useRef(on);
        openingRef.current = Boolean(dialog && dialog.phase === 'opening');
        onRef.current = on;

        React.useEffect(() => {
          if (!isOpen || typeof document === 'undefined') return undefined;
          returnFocusRef.current = document.activeElement;
          const focusTimer = setTimeout(() => {
            const root = modalRef.current;
            if (!root) return;
            if (!root.contains(document.activeElement) || document.activeElement === root) {
              const target = root.querySelector('[data-slate-assist-start], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
              (target || root).focus?.();
            }
          }, 0);
          const onKey = (event) => {
            if (event.key === 'Escape') {
              if (!openingRef.current) onRef.current?.close?.();
              return;
            }
            if (event.key !== 'Tab' || !modalRef.current) return;
            const focusables = [...modalRef.current.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
            if (focusables.length === 0) {
              event.preventDefault();
              modalRef.current.focus?.();
              return;
            }
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (event.shiftKey) {
              if (document.activeElement === first || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
                event.preventDefault();
                last.focus();
              }
            } else if (document.activeElement === last || document.activeElement === modalRef.current || !modalRef.current.contains(document.activeElement)) {
              event.preventDefault();
              first.focus();
            }
          };
          document.addEventListener('keydown', onKey, true);
          return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('keydown', onKey, true);
            const prev = returnFocusRef.current;
            returnFocusRef.current = null;
            if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
              setTimeout(() => prev.focus(), 0);
            }
          };
        }, [isOpen]);

        React.useEffect(() => {
          if (!isOpen || dialog?.view !== 'form' || typeof document === 'undefined') return undefined;
          const tmr = setTimeout(() => {
            const root = modalRef.current;
            if (!root) return;
            if (document.activeElement === root || !root.contains(document.activeElement)) {
              const target = root.querySelector('[data-slate-assist-start], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
              target?.focus?.();
            }
          }, 0);
          return () => clearTimeout(tmr);
        }, [isOpen, dialog?.view]);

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

        const modalNode = h(
          'div',
          {
            className: 'slate-modal-bg',
            'data-slate-assist-backdrop': 'true',
            lang: locale,
            onClick: (event) => {
              if (event.target === event.currentTarget && !opening) on.close();
            },
          },
          h(
            'div',
            {
              ref: modalRef,
              className: 'slate-modal',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': 'slate-assist-title',
              'data-slate-assist-dialog': 'true',
              tabIndex: -1,
            },
            h('h3', { id: 'slate-assist-title', className: 'slate-modal-title' }, t('settings.learn.assist.title')),
            h('p', { className: 'slate-modal-intro' }, t('settings.learn.assist.intro')),
            ...body
          )
        );
        return typeof renderInBodyPortal === 'function' ? renderInBodyPortal(modalNode) : modalNode;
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
          h(SlateAssistDialog, { t, locale, dialog: assistDialog, on: assistDialogHandlers }),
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
                      (() => {
                        const projectLabel = project.projectId === 'unassigned'
                          ? t('sidebar.project.unassigned')
                          : (project.name || ovAnonymousProjectName(project.projectId, t('sidebar.project.unassigned')));
                        return project.checklist.section
                          ? t('settings.checklistRow', { project: projectLabel, file: project.checklist.file, section: project.checklist.section })
                          : t('settings.checklistRowFile', { project: projectLabel, file: project.checklist.file });
                      })()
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
        const [savedMinRev, setSavedMinRev] = React.useState(0);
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
          if (savedMinRev > 0 && typeof snapshot.revision === 'number' && snapshot.revision < savedMinRev) return;
          if (savedMinRev > 0) setSavedMinRev(0);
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
        }, [snapshot, savedMinRev]);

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
          const revAtSave = snapshot?.revision;
          try {
            const accepted = await form.mutate(ops, revAtSave);
            if (accepted) {
              if (typeof revAtSave === 'number') setSavedMinRev(revAtSave + 1);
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
          const revAtReset = snapshot?.revision;
          try {
            const accepted = await form.mutate(settingsDedupeOps([...settingsResetOps(), ...remindResetOps(), ...settingsLearnResetOps()]), revAtReset);
            if (accepted) {
              if (typeof revAtReset === 'number') setSavedMinRev(revAtReset + 1);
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
