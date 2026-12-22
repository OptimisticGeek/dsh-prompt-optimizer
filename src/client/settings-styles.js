/**
 * Settings-page styles aligned with DSH's built-in plugin pages and SettingsForm.
 * Only DSH theme tokens are used here (no literal colors), so the form follows
 * the host's light and dark appearances. Every selector is scoped to dsh-po-*.
 */
export const SETTINGS_CSS = `
/* Settings: native-looking page rhythm, typography and state notices. */
.dsh-po-settings{display:flex;flex-direction:column;width:100%;min-width:0;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.5}
.dsh-po-settings *,.dsh-po-settings *::before,.dsh-po-settings *::after{box-sizing:border-box}
.dsh-po-settings h3,.dsh-po-settings h4,.dsh-po-settings h5,.dsh-po-settings h6,.dsh-po-settings p{margin:0}
.dsh-po-state{padding:16px 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5}
.dsh-po-state.is-error{color:var(--dsw-alias-state-error-primary)}
.dsh-po-readonly{margin:0 0 12px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-section{display:flex;flex-direction:column;min-width:0}
.dsh-po-section+.dsh-po-section{margin-top:24px}
.dsh-po-section-title{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5}
.dsh-po-section-heading{display:flex;flex-direction:column;gap:4px}
.dsh-po-fields{display:flex;flex-direction:column;margin-top:4px}
.dsh-po-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-po-fields>.dsh-po-field{padding:12px 0}
.dsh-po-fields>.dsh-po-field+.dsh-po-field{border-top:0.5px solid var(--dsw-alias-border-l2)}
.dsh-po-label{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}
.dsh-po-label-row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;min-width:0}
.dsh-po-optional{margin-left:4px;color:var(--dsw-alias-label-tertiary);font-size:12px;font-weight:400}
.dsh-po-hint{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-count{flex:none;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums;white-space:nowrap}
.dsh-po-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.5}

/* Settings: switches, inputs and selects share the host's field appearance. */
.dsh-po-switch-field{flex-direction:row;align-items:flex-start;justify-content:space-between;gap:24px}
.dsh-po-field-copy{display:flex;flex:1 1 auto;flex-direction:column;gap:6px;min-width:0}
.dsh-po-switch{position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background .12s ease}
.dsh-po-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary)}
.dsh-po-switch:disabled{cursor:default;opacity:.5}
.dsh-po-switch:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.dsh-po-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-switch-thumb);transition:transform .12s ease,background .12s ease}
.dsh-po-switch[aria-checked="true"] .dsh-po-switch-thumb{transform:translateX(16px);background:var(--dsw-alias-label-primary-foreground)}
.dsh-po-select,.dsh-po-input,.dsh-po-textarea{box-sizing:border-box;width:100%;min-width:0;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5;outline:none;transition:border-color .15s ease}
.dsh-po-select,.dsh-po-input{height:34px}
.dsh-po-select{display:block;appearance:auto;-webkit-appearance:auto;color-scheme:inherit;cursor:pointer}
.dsh-po-select option{background-color:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
.dsh-po-textarea{display:block;padding:8px 12px;font-family:inherit;font-size:13px;line-height:1.65;resize:vertical;tab-size:2}
.dsh-po-textarea.is-rule{min-height:240px}
.dsh-po-textarea.is-triggers{min-height:88px;line-height:1.6}
.dsh-po-textarea.is-scene{min-height:150px}
.dsh-po-input::placeholder,.dsh-po-textarea::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.dsh-po-select:disabled,.dsh-po-input:disabled,.dsh-po-textarea:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}
.dsh-po-input[aria-invalid="true"],.dsh-po-textarea[aria-invalid="true"]{border-color:var(--dsw-alias-state-error-primary)}
.dsh-po-select:focus-visible,.dsh-po-input:focus-visible,.dsh-po-textarea:focus-visible{border-color:var(--dsw-alias-state-business-primary);outline:none}

/* Settings: prompt editors. */
.dsh-po-editor{display:flex;flex-direction:column;gap:8px;min-width:0}
.dsh-po-editor-meta{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.dsh-po-editor-meta .dsh-po-hint{flex:1 1 auto;min-width:0}
.dsh-po-editor-meta .dsh-po-count{padding-top:0}

/* Settings: on-demand disclosures are flat rows with hairlines, not nested cards. */
.dsh-po-disclosures{display:flex;flex-direction:column;margin-top:12px;border-top:0.5px solid var(--dsw-alias-border-l2)}
.dsh-po-disclosure{border-bottom:0.5px solid var(--dsw-alias-border-l2);min-width:0}
.dsh-po-disclosure-head{appearance:none;-webkit-appearance:none;display:flex;align-items:center;justify-content:space-between;gap:16px;width:calc(100% + 20px);margin:0 -10px;padding:12px 10px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .15s ease}
.dsh-po-disclosure-head:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}
.dsh-po-disclosure-copy{display:flex;flex:1 1 auto;flex-direction:column;gap:3px;min-width:0}
.dsh-po-disclosure-title{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}
.dsh-po-disclosure-hint{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.dsh-po-disclosure-meta{display:inline-flex;align-items:center;flex:none;gap:8px}
.dsh-po-chevron{display:block;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .16s ease}
.dsh-po-chevron.is-open{transform:rotate(180deg)}
.dsh-po-disclosure-panel{display:flex;flex-direction:column;min-width:0;padding:4px 0 18px}
.dsh-po-tag{display:inline-flex;align-items:center;flex:none;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:500;line-height:17px;white-space:nowrap}
.dsh-po-tag.is-neutral{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary)}
.dsh-po-tag.is-quiet{color:var(--dsw-alias-label-tertiary)}
.dsh-po-tag.is-info{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);color:var(--dsw-alias-state-business-primary)}

/* Settings: buttons follow the host's filled save, outline, ghost and danger variants. */
.dsh-po-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:none;height:36px;padding:0 14px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px;white-space:nowrap;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease,opacity .15s ease}
.dsh-po-btn:disabled{cursor:not-allowed;opacity:.4}
.dsh-po-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-po-btn.is-small{height:28px;padding:0 10px;border-radius:var(--dsw-radius-sm);font-size:12px;line-height:18px}
.dsh-po-btn.is-outline{border:0.5px solid transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l3))}
.dsh-po-btn.is-text{padding:0 6px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;height:28px}
.dsh-po-btn.is-danger{border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,transparent);background:transparent;color:var(--dsw-alias-state-error-primary)}
.dsh-po-btn.is-save{height:auto;padding:5px 14px;border:1px solid transparent;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3);font-size:13px;font-weight:400;line-height:1.5}
.dsh-po-btn.is-save:disabled{cursor:default;opacity:.4}

/* Settings: iteration profiles keep one profile's standards and total on one compact row. */
.dsh-po-iteration-profiles-head{flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 12px}
.dsh-po-iteration-profiles{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-po-iteration-profile{display:grid;grid-template-columns:minmax(120px,.9fr) minmax(250px,1.8fr) minmax(180px,1.15fr) auto;align-items:center;gap:8px 12px;min-width:0;padding:8px 10px;border:0.5px solid transparent;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);transition:background .15s ease,border-color .15s ease}
.dsh-po-iteration-profile.is-active{border-color:var(--dsw-alias-state-business-primary)}
.dsh-po-iteration-identity{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-po-iteration-identity .dsh-po-label{overflow-wrap:anywhere}
.dsh-po-iteration-name-field{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-po-iteration-name-input{height:28px;padding:0 8px}
.dsh-po-iteration-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;min-width:0}
.dsh-po-iteration-param{display:flex;flex-direction:column;gap:2px;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-iteration-param-label{white-space:nowrap}
.dsh-po-iteration-input{height:30px;padding:0 8px;font-variant-numeric:tabular-nums}
.dsh-po-iteration-total{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 5px;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums}
.dsh-po-iteration-total-label,.dsh-po-iteration-formula{white-space:nowrap}
.dsh-po-iteration-total-value{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.35}
.dsh-po-iteration-delete{align-self:center}

/* Settings: scene directory and its editor; panels use the host's nested-surface token. */
.dsh-po-scenes{display:flex;flex-direction:column;gap:12px;min-width:0}
.dsh-po-scenes-intro{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.dsh-po-scenes-intro .dsh-po-hint{flex:1 1 auto;min-width:0}
.dsh-po-scene-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:8px;margin:0;padding:0;list-style:none}
.dsh-po-scene-entry{display:flex;align-items:center;min-width:0;border:0.5px solid transparent;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);transition:background .15s ease,border-color .15s ease}
.dsh-po-scene-entry.is-disabled{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform)}
.dsh-po-scene-entry.is-editing{border-color:var(--dsw-alias-state-business-primary)}
.dsh-po-scene-row{appearance:none;-webkit-appearance:none;display:flex;align-items:center;justify-content:space-between;gap:10px;flex:1 1 auto;width:auto;min-width:0;padding:10px 4px 10px 12px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.dsh-po-scene-row:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-1px}
.dsh-po-scene-row:disabled{cursor:default;opacity:.5}
.dsh-po-scene-copy{display:flex;flex:1 1 auto;flex-direction:column;gap:2px;min-width:0}
.dsh-po-scene-label{display:flex;align-items:center;gap:6px;min-width:0}
.dsh-po-scene-label strong{min-width:0;overflow:hidden;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5;text-overflow:ellipsis;white-space:nowrap}
.dsh-po-scene-entry.is-disabled .dsh-po-scene-label strong{color:var(--dsw-alias-label-secondary)}
.dsh-po-scene-desc{overflow-wrap:anywhere;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-scene-toggle{display:flex;align-items:center;gap:8px;flex:none;padding:0 12px 0 2px}
.dsh-po-scene-state{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5;white-space:nowrap}
.dsh-po-scene-state.is-on{color:var(--dsw-alias-state-success-primary)}
.dsh-po-scene-editor{display:flex;flex-direction:column;gap:12px;min-width:0;padding:16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform)}
.dsh-po-scene-editor-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.dsh-po-scene-editor-title{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}
.dsh-po-scene-editor-title h5{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5}
.dsh-po-scene-editor .dsh-po-tag.is-neutral{background:var(--dsw-alias-bg-layer-3)}
.dsh-po-form-grid{display:grid;grid-template-columns:minmax(0,.82fr) minmax(0,1.26fr);gap:12px}
.dsh-po-scene-editor-footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.dsh-po-scene-editor-footer .dsh-po-hint{flex:1 1 180px;min-width:0}

/* Settings: read-only effective-prompt preview. */
.dsh-po-preview{display:flex;flex-direction:column;gap:10px;min-width:0}
.dsh-po-preview-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px}
.dsh-po-preview-facts{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 12px;min-width:0}
.dsh-po-preview-total{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5;white-space:nowrap;font-variant-numeric:tabular-nums}
.dsh-po-segmented{display:inline-flex;align-items:center;gap:2px;flex:none;padding:2px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform)}
.dsh-po-segmented button{appearance:none;-webkit-appearance:none;height:26px;padding:0 10px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:500;line-height:18px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease}
.dsh-po-segmented button[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}
.dsh-po-segmented button:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-po-preview-body{max-height:360px;overflow:auto;padding:14px 16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.75;overscroll-behavior:contain}
.dsh-po-preview-body:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-po-readable{display:flex;flex-direction:column;gap:8px;min-width:0}
.dsh-po-readable-heading{margin:4px 0 0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.6}
.dsh-po-readable-heading:first-child{margin-top:0}
.dsh-po-readable-heading.is-scene{margin-top:8px;font-size:13px}
.dsh-po-readable-heading.is-nested{margin-top:4px;padding-left:12px;color:var(--dsw-alias-label-secondary);font-size:12.5px;font-weight:500}
.dsh-po-readable-heading.is-quoted{margin:0;color:var(--dsw-alias-label-secondary);font-size:12.5px;font-weight:600;line-height:1.65}
.dsh-po-readable-p{color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-po-readable-p.is-label{color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;line-height:1.6}
.dsh-po-readable-list{display:flex;flex-direction:column;gap:4px;margin:0;padding-left:22px;color:var(--dsw-alias-label-primary)}
.dsh-po-readable-list.is-ordered{list-style:decimal}
.dsh-po-readable-list:not(.is-ordered){list-style:disc}
.dsh-po-readable-list li{padding-left:2px;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-po-readable-list li::marker{color:var(--dsw-alias-label-tertiary);font-size:12px;font-variant-numeric:tabular-nums}
.dsh-po-readable-quote{display:flex;flex-direction:column;gap:5px;margin:1px 0 3px;padding:8px 12px;border-left:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 48%,transparent);border-radius:0 var(--dsw-radius-sm) var(--dsw-radius-sm) 0;background:var(--dsw-alias-bg-layer-3)}
.dsh-po-readable-quote .dsh-po-readable-p{color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.7}
.dsh-po-preview-raw{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12.5px;line-height:1.7;tab-size:2}

/* Settings: footer save, status copy and the explicit restore-defaults command. */
.dsh-po-footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;padding-top:16px}
.dsh-po-save-status{flex:1 1 120px;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}
.dsh-po-save-status.is-success{color:var(--dsw-alias-state-success-primary)}
.dsh-po-save-status.is-error{color:var(--dsw-alias-state-error-primary)}
.dsh-po-reset-trigger{appearance:none;-webkit-appearance:none;flex:none;padding:2px 0;border:0;background:none;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:1.5;cursor:pointer;transition:color .15s ease}
.dsh-po-reset-trigger:disabled{cursor:not-allowed;opacity:.45}
.dsh-po-reset-trigger.is-armed{color:var(--dsw-alias-state-error-primary)}
.dsh-po-reset-trigger:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:3px;border-radius:var(--dsw-radius-sm)}
.dsh-po-reset-confirm{display:flex;flex-direction:column;gap:14px;margin-top:12px;padding:16px;border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 36%,var(--dsw-alias-border-l2));border-radius:var(--dsw-radius-md);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 5%,var(--dsw-alias-bg-module-platform))}
.dsh-po-reset-copy{display:flex;flex-direction:column;gap:4px}
.dsh-po-reset-copy h4{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.5}
.dsh-po-reset-copy p{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}
.dsh-po-reset-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.dsh-po-feedback{margin-top:10px;padding:8px 12px;border-radius:var(--dsw-radius-md);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.dsh-po-feedback.is-success{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent);color:var(--dsw-alias-state-success-primary)}
.dsh-po-feedback.is-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}

@media (hover:hover){
.dsh-po-disclosure-head:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-po-btn.is-outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-po-btn.is-text:hover:not(:disabled){color:var(--dsw-alias-label-primary)}
.dsh-po-btn.is-danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent)}
.dsh-po-scene-entry:hover:not(.is-disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-po-scene-entry.is-editing:hover:not(.is-disabled){background:var(--dsw-alias-bg-layer-3)}
.dsh-po-scene-row:hover:not(:disabled){background:transparent}
.dsh-po-segmented button[aria-pressed="false"]:hover{color:var(--dsw-alias-label-primary)}
.dsh-po-reset-trigger:hover:not(:disabled){color:var(--dsw-alias-state-error-primary)}
}
@media (pointer:coarse){
.dsh-po-select,.dsh-po-input,.dsh-po-textarea{font-size:16px}
}
@media (max-width:640px){
.dsh-po-form-grid{grid-template-columns:minmax(0,1fr)}
.dsh-po-disclosure-head{gap:10px}
.dsh-po-editor-meta{flex-direction:column;gap:4px}
.dsh-po-scenes-intro{flex-direction:column;gap:10px}
.dsh-po-preview-bar{align-items:flex-start;flex-direction:column}
.dsh-po-reset-actions{justify-content:flex-start}
}
@media (max-width:760px){
.dsh-po-iteration-profile{grid-template-columns:minmax(0,1fr) auto;align-items:start}
.dsh-po-iteration-identity{grid-column:1;grid-row:1}
.dsh-po-iteration-delete{grid-column:2;grid-row:1}
.dsh-po-iteration-fields{grid-column:1/-1;grid-row:2}
.dsh-po-iteration-total{grid-column:1/-1;grid-row:3}
}
@media (prefers-reduced-motion:reduce){
.dsh-po-switch,.dsh-po-switch-thumb,.dsh-po-chevron,.dsh-po-disclosure-head,.dsh-po-btn,.dsh-po-iteration-profile,.dsh-po-scene-entry,.dsh-po-scene-row,.dsh-po-segmented button,.dsh-po-select,.dsh-po-input,.dsh-po-textarea,.dsh-po-reset-trigger{transition:none}
}
`
