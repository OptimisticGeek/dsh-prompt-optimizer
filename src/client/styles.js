/**
 * Scoped styles for dsh-prompt-optimizer.
 * Every selector stays under dsh-po-* and consumes DSH theme tokens with
 * light/dark-safe fallbacks. The settings page is laid out as one intro,
 * clearly separated surfaces, and compact controls with calm state cues.
 */
export const CSS = `
/* Toolbar and shared auto-optimize switch (composer surface stays untouched). */
.dsh-po-toolbar{display:inline-flex;align-items:center;gap:2px;flex:none;min-width:0}
.dsh-po-action,.dsh-po-auto{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:20px;font-weight:500;height:28px;padding:0 8px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease}
.dsh-po-action:focus-visible,.dsh-po-auto:focus-visible,.dsh-po-group:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
@media (hover:hover){
.dsh-po-action:not(:disabled):hover,.dsh-po-auto:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
}
.dsh-po-action:disabled,.dsh-po-auto:disabled,.dsh-po-settings button:disabled{opacity:.45;cursor:not-allowed}
.dsh-po-action svg,.dsh-po-auto svg{display:block;flex:none}
.dsh-po-action{width:28px;height:28px;padding:0;flex:none}
.dsh-po-action.is-retry{color:var(--dsw-alias-state-error-primary,#dc2626)}
.dsh-po-auto-track{position:relative;display:inline-block;flex:none;width:24px;height:14px;border-radius:999px;background:var(--dsw-alias-border-l3,rgba(127,127,127,.38));transition:background .16s ease}
.dsh-po-auto-thumb{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.22);transition:transform .16s ease}
.dsh-po-auto.is-on{color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-auto.is-on .dsh-po-auto-track{background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-auto.is-on .dsh-po-auto-thumb{transform:translateX(10px)}
.dsh-po-toolbar-auto{padding:0 6px;flex:none}
.dsh-po-toolbar-error{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;border-radius:50%;background:var(--dsw-alias-state-error-primary,#dc2626);color:#fff;font-size:11px;font-weight:700;line-height:16px}
.dsh-po-spinner{display:inline-block;flex:none;width:13px;height:13px;box-sizing:border-box;border:1.8px solid currentColor;border-right-color:transparent;border-radius:50%;animation:dsh-po-spin .8s linear infinite;vertical-align:-2px}
@keyframes dsh-po-spin{to{transform:rotate(360deg)}}
.dsh-po-group{appearance:auto;-webkit-appearance:auto;box-sizing:border-box;flex:none;max-width:120px;height:28px;margin:0;padding:0 2px;border:0;border-radius:7px;background-color:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;font-weight:500;line-height:20px;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease;color-scheme:inherit}
.dsh-po-group:disabled{opacity:.45;cursor:not-allowed}
@media (hover:hover){
.dsh-po-group:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
}
.dsh-po-group option,.dsh-po-settings-select option{background-color:var(--dsw-alias-bg-base,#1f1f24);color:var(--dsw-alias-label-primary,#eee)}
@media (prefers-reduced-motion:reduce){
.dsh-po-spinner{animation-duration:1.8s}
.dsh-po-auto-track,.dsh-po-auto-thumb,.dsh-po-action,.dsh-po-auto,.dsh-po-settings-btn,.dsh-po-settings-select,.dsh-po-settings-input,.dsh-po-settings-textarea,.dsh-po-scene-card,.dsh-po-view-switch button{transition:none}
}

/* Settings: buttons. */
.dsh-po-settings-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;height:32px;padding:0 14px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.32));background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12.5px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease,filter .15s ease,opacity .15s ease}
.dsh-po-settings-btn.is-primary{border-color:transparent;background:var(--dsw-alias-state-business-primary,#4d6bfe);color:#fff;font-weight:600}
.dsh-po-settings-btn.is-accent{color:var(--dsw-alias-state-business-primary,#4d6bfe);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 34%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 8%,transparent)}
.dsh-po-settings-btn.is-danger{color:var(--dsw-alias-state-error-primary,#dc2626);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 32%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 6%,transparent)}
.dsh-po-settings-btn.is-warning{border-color:color-mix(in srgb,#b4534b 82%,#7f1d1d);background:color-mix(in srgb,#b4534b 88%,#7f1d1d);color:#fff;font-weight:600}
.dsh-po-settings-btn.is-warning.is-armed{border-color:#9c403a;background:#9c403a}
.dsh-po-settings-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
@media (hover:hover){
.dsh-po-settings-btn:not(:disabled):not(.is-primary):not(.is-accent):not(.is-danger):not(.is-warning):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15))}
.dsh-po-settings-btn.is-primary:not(:disabled):hover{filter:brightness(1.08)}
.dsh-po-settings-btn.is-accent:not(:disabled):hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 15%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 48%,transparent)}
.dsh-po-settings-btn.is-danger:not(:disabled):hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 12%,transparent)}
.dsh-po-settings-btn.is-warning:not(:disabled):hover{filter:brightness(1.06)}
}

/* Settings: page rhythm, hero and section headers. */
.dsh-po-settings{display:flex;flex-direction:column;gap:16px;width:100%;max-width:820px;color:var(--dsw-alias-label-primary,inherit);font-size:13px;line-height:20px}
.dsh-po-settings *,.dsh-po-settings *::before,.dsh-po-settings *::after{box-sizing:border-box}
.dsh-po-settings h3{margin:0;font-size:18px;line-height:26px;font-weight:600;letter-spacing:-.01em;color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-settings h4{margin:0}
.dsh-po-settings p{margin:0}
.dsh-po-settings-hero{display:flex;flex-direction:column;gap:6px}
.dsh-po-settings-hero h3{display:flex;align-items:center;gap:9px}
.dsh-po-settings-hero h3::before{content:"";flex:none;width:3px;height:16px;border-radius:999px;background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-settings-lead{max-width:72ch;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-settings-card{display:flex;flex-direction:column;gap:14px;padding:18px 20px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));border-radius:var(--dsw-radius-lg,14px);background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.045))}
.dsh-po-scenes{display:flex;flex-direction:column;gap:12px}
.dsh-po-section-head{display:flex;align-items:flex-start;gap:12px}
.dsh-po-section-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 13%,transparent);color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-section-icon svg{display:block}
.dsh-po-section-copy{display:flex;flex-direction:column;gap:5px;flex:1 1 auto;min-width:0}
.dsh-po-section-title-line{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-height:34px}
.dsh-po-section-title{margin:0;font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-section-title label{cursor:pointer}
.dsh-po-section-head>.dsh-po-settings-btn{margin-left:auto}
.dsh-po-section-desc{max-width:70ch;font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-settings-count{font-size:11.5px;font-weight:400;line-height:17px;color:var(--dsw-alias-label-tertiary,#8b8f98);font-variant-numeric:tabular-nums}
.dsh-po-count-pill{padding:1px 8px;border-radius:999px;background:rgba(127,127,127,.12);color:var(--dsw-alias-label-secondary,#6b7280);font-weight:500}

/* Settings: automatic optimization row. */
.dsh-po-behavior-card{gap:10px;padding:16px 20px}
.dsh-po-behavior-row{display:flex;align-items:center;gap:12px}
.dsh-po-behavior-copy{display:flex;flex-direction:column;gap:3px;flex:1 1 auto;min-width:0}
.dsh-po-behavior-desc{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-settings-switch{flex:none;height:34px;padding:0 12px 0 10px;gap:8px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));border-radius:999px;background:var(--dsw-alias-bg-base,transparent);font-size:12px;line-height:18px}
.dsh-po-settings-switch .dsh-po-auto-track{width:30px;height:18px}
.dsh-po-settings-switch .dsh-po-auto-thumb{top:2px;left:2px;width:14px;height:14px}
.dsh-po-settings-switch.is-on{color:var(--dsw-alias-label-primary,inherit);border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 46%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 12%,transparent)}
.dsh-po-settings-switch.is-on .dsh-po-auto-track{background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-settings-switch.is-on .dsh-po-auto-thumb{transform:translateX(12px)}
@media (hover:hover){
.dsh-po-auto.dsh-po-settings-switch:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-auto.dsh-po-settings-switch.is-on:not(:disabled):hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 17%,transparent)}
}

/* Settings: compact scene directory. Each card is the collapsed edit trigger; triggers and prompts live only in the editor. */
.dsh-po-scene-guide{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:8px 10px;margin:0;padding:0;list-style:none}
.dsh-po-scene-entry{display:flex;min-width:0}
.dsh-po-scene-card{appearance:none;-webkit-appearance:none;display:flex;align-items:center;gap:7px;width:100%;min-width:0;min-height:40px;padding:8px 10px;border:1px solid transparent;border-radius:10px;background:rgba(127,127,127,.065);color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer;transition:background .15s ease,border-color .15s ease,box-shadow .15s ease}
.dsh-po-scene-card:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
.dsh-po-scene-card:disabled{opacity:.55;cursor:not-allowed}
.dsh-po-scene-card.is-current{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 30%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 8%,transparent)}
.dsh-po-scene-card.is-editing{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 48%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 11%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 16%,transparent)}
.dsh-po-scene-card-label{display:inline-flex;align-items:center;gap:6px;flex:none}
.dsh-po-scene-card-label strong{font-size:12.5px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary,inherit);white-space:nowrap}
.dsh-po-scene-card-flag{flex:none;padding:0 6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 18%,transparent);color:var(--dsw-alias-label-primary,inherit);font-size:11px;font-weight:600;line-height:17px}
.dsh-po-scene-card-desc{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-secondary,#6b7280);font-size:12px;font-weight:400;line-height:18px;overflow-wrap:anywhere}
@media (hover:hover){
.dsh-po-scene-card:not(:disabled):hover{border-color:var(--dsw-alias-border-l2,rgba(127,127,127,.32));background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15))}
}

/* Settings: scene picker and form controls. */
.dsh-po-scene-editor{gap:14px}
.dsh-po-settings-picker{display:flex;flex-direction:column;gap:7px;padding-bottom:14px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24))}
.dsh-po-editor-head{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:28px}
.dsh-po-settings-picker .dsh-po-settings-label{font-size:13px;font-weight:600;line-height:20px}
.dsh-po-settings-btn.is-small{height:28px;padding:0 10px;border-radius:8px;font-size:12px}
.dsh-po-settings-form{display:flex;flex-direction:column;gap:14px}
.dsh-po-settings-grid{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.3fr);gap:14px 12px}
.dsh-po-settings-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-po-settings-label{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;font-weight:500;line-height:19px;color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-settings-select,.dsh-po-settings-input,.dsh-po-settings-textarea{box-sizing:border-box;width:100%;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:9px;background:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:13px;line-height:20px;outline:none;transition:border-color .15s ease,box-shadow .15s ease,opacity .15s ease}
.dsh-po-settings-select,.dsh-po-settings-input{height:36px}
.dsh-po-settings-input{display:block;padding:0 11px}
.dsh-po-settings-select{display:block;min-width:0;padding:0 9px;cursor:pointer;color-scheme:inherit}
.dsh-po-settings-input::placeholder,.dsh-po-settings-textarea::placeholder{color:var(--dsw-alias-label-tertiary,#8b8f98);opacity:.8}
.dsh-po-settings-textarea{display:block;min-height:280px;padding:11px 12px;resize:vertical;background:var(--dsw-alias-bg-base,#16161a);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:13px;line-height:1.7;tab-size:2}
.dsh-po-settings-textarea.is-compact{min-height:156px;font-family:inherit;font-size:13px;line-height:1.7}
.dsh-po-settings-textarea.is-triggers{min-height:96px;font-family:inherit;font-size:13px;line-height:1.7}
.dsh-po-settings-select:disabled,.dsh-po-settings-input:disabled,.dsh-po-settings-textarea:disabled{opacity:.6;cursor:not-allowed}
.dsh-po-settings-input[aria-invalid="true"],.dsh-po-settings-textarea[aria-invalid="true"]{border-color:var(--dsw-alias-state-error-primary,#dc2626)}
.dsh-po-settings-select:focus-visible,.dsh-po-settings-input:focus-visible,.dsh-po-settings-textarea:focus-visible{border-color:var(--dsw-alias-state-business-primary,#4d6bfe);outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 22%,transparent)}

/* Settings: shared prompt standard. */
.dsh-po-standard-card{gap:14px}
.dsh-po-standard-status{display:flex;align-items:flex-start;gap:7px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-standard-status::before{content:"";flex:none;width:6px;height:6px;margin-top:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary,#16a34a)}
.dsh-po-standard-status.is-custom::before{background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-standard-editor{display:flex;flex-direction:column;gap:10px}
.dsh-po-settings-help{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#6b7280)}

/* Settings: compact reset control and confirmation inside the smart-scene card. */
.dsh-po-preview-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-left:auto}
.dsh-po-reset-confirm{display:flex;flex-direction:column;gap:12px;padding:12px 14px;border:1px solid color-mix(in srgb,#b4534b 44%,transparent);border-radius:10px;background:color-mix(in srgb,#b4534b 9%,transparent)}
.dsh-po-reset-confirm-copy{display:flex;flex-direction:column;gap:4px}
.dsh-po-reset-confirm h5{margin:0;font-size:13px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-reset-confirm p{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#6b7280)}

/* Settings: smart-mode merged prompt preview. */
.dsh-po-preview-card{gap:14px}
.dsh-po-preview-total{display:inline-flex;align-items:center;padding:1px 9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 30%,transparent);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 12%,transparent);color:var(--dsw-alias-label-primary,inherit);font-size:11.5px;font-weight:600;line-height:18px;font-variant-numeric:tabular-nums;white-space:nowrap}
.dsh-po-preview-breakdown{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#6b7280);font-variant-numeric:tabular-nums}
.dsh-po-preview-card .dsh-po-preview-actions{margin-left:auto}
.dsh-po-view-switch{display:inline-flex;align-items:center;gap:2px;flex:none;padding:2px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));border-radius:9px;background:rgba(127,127,127,.08)}
.dsh-po-view-switch button{appearance:none;-webkit-appearance:none;height:26px;padding:0 9px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:11.5px;line-height:18px;font-weight:500;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease}
.dsh-po-view-switch button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
.dsh-po-view-switch button[aria-pressed="true"]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 16%,transparent);color:var(--dsw-alias-label-primary,inherit);font-weight:600}
@media (hover:hover){
.dsh-po-view-switch button[aria-pressed="false"]:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
}
.dsh-po-preview-body{max-height:420px;overflow:auto;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));border-radius:10px;background:var(--dsw-alias-bg-base,#16161a);color:var(--dsw-alias-label-primary,inherit);font-size:13px;line-height:1.75;overscroll-behavior:contain}
.dsh-po-preview-body:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
.dsh-po-readable{display:flex;flex-direction:column;gap:8px;min-width:0}
.dsh-po-readable-heading{margin:4px 0 0;font-size:13px;font-weight:600;line-height:1.6;color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-readable-heading:first-child{margin-top:0}
.dsh-po-readable-heading.is-scene{margin-top:8px;font-size:13px;color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-readable-heading.is-nested{margin-top:4px;padding-left:12px;font-size:12.5px;font-weight:500;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-readable-heading.is-quoted{margin:0;font-size:12.5px;line-height:1.65;font-weight:600;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-readable-p{margin:0;color:var(--dsw-alias-label-primary,inherit);white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-po-readable-p.is-label{font-size:12px;font-weight:500;line-height:1.6;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-readable-list{display:flex;flex-direction:column;gap:4px;margin:0;padding-left:22px;color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-readable-list.is-ordered{list-style:decimal}
.dsh-po-readable-list:not(.is-ordered){list-style:disc}
.dsh-po-readable-list li{padding-left:2px;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-po-readable-list li::marker{color:var(--dsw-alias-label-tertiary,#8b8f98);font-size:12px;font-variant-numeric:tabular-nums}
.dsh-po-readable-quote{display:flex;flex-direction:column;gap:5px;margin:1px 0 3px;padding:8px 12px;border-left:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 48%,transparent);border-radius:0 8px 8px 0;background:rgba(127,127,127,.06)}
.dsh-po-readable-quote .dsh-po-readable-p{font-size:12.5px;line-height:1.7;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-preview-raw{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary,#6b7280);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12.5px;line-height:1.7;tab-size:2}

/* Settings: action footers, dirty indicators and feedback. */
.dsh-po-settings-actions{display:flex;align-items:center;justify-content:space-between;gap:10px 12px;flex-wrap:wrap;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24))}
.dsh-po-settings-buttons{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-left:auto}
.dsh-po-settings-dirty{display:inline-flex;align-items:center;gap:7px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#8b8f98)}
.dsh-po-settings-dirty::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-border-l3,rgba(127,127,127,.38))}
.dsh-po-settings-dirty.is-dirty{color:var(--dsw-alias-label-primary,inherit);font-weight:500}
.dsh-po-settings-dirty.is-dirty::before{background:var(--dsw-alias-state-business-primary,#4d6bfe);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 20%,transparent)}
.dsh-po-settings-feedback{min-height:0;margin:0;padding:8px 10px;border-radius:8px;font-size:12px;line-height:18px;overflow-wrap:anywhere}
.dsh-po-settings-actions .dsh-po-settings-feedback{flex:1 1 100%}
.dsh-po-settings-feedback.is-success{color:var(--dsw-alias-state-success-primary,#16a34a);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#16a34a) 10%,transparent)}
.dsh-po-settings-feedback.is-error{color:var(--dsw-alias-state-error-primary,#dc2626);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 10%,transparent)}
.dsh-po-settings-feedback.is-info{color:var(--dsw-alias-label-secondary,#6b7280);background:rgba(127,127,127,.1)}
.dsh-po-settings-placeholder{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary,#6b7280)}

/* Settings: narrow layout keeps labels above controls and actions readable. */
@media (max-width:640px){
.dsh-po-settings{gap:14px}
.dsh-po-settings-card{padding:16px}
.dsh-po-behavior-card{padding:14px 16px}
.dsh-po-section-head{flex-wrap:wrap}
.dsh-po-section-copy{flex-basis:calc(100% - 46px)}
.dsh-po-section-head>.dsh-po-settings-btn{margin-left:46px}
.dsh-po-behavior-row{flex-wrap:wrap}
.dsh-po-behavior-copy{flex-basis:calc(100% - 46px)}
.dsh-po-settings-switch{margin-left:46px}
.dsh-po-settings-grid{grid-template-columns:minmax(0,1fr)}
.dsh-po-settings-buttons{width:100%}
.dsh-po-preview-card .dsh-po-preview-actions{margin-left:46px;justify-content:flex-start}
.dsh-po-preview-body{max-height:360px;padding:12px}
}

/* Automatic-send wait: the overlay lives inside [data-composer-card] and takes over its whole surface. */
.dsh-po-lock-anchor{position:absolute;inset:0;height:auto;pointer-events:auto;z-index:30}
.dsh-po-busy{position:absolute;inset:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:12px;min-width:0;padding:18px 22px;border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-specific-input-major,#1c1c20);color:var(--dsw-alias-label-primary,inherit);cursor:progress;outline:none}
.dsh-po-busy:focus-visible{box-shadow:inset 0 0 0 2px var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-busy-spinner{display:inline-block;flex:none;width:20px;height:20px;box-sizing:border-box;border:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 24%,transparent);border-top-color:var(--dsw-alias-state-business-primary,#4d6bfe);border-right-color:var(--dsw-alias-state-business-primary,#4d6bfe);border-radius:50%;color:var(--dsw-alias-state-business-primary,#4d6bfe);animation:dsh-po-spin .8s linear infinite}
.dsh-po-busy-copy{display:flex;flex-direction:column;gap:2px;min-width:0;line-height:18px}
.dsh-po-busy-title{font-size:13.5px;font-weight:600;color:var(--dsw-alias-label-primary,inherit);white-space:nowrap}
.dsh-po-busy-meta{display:flex;align-items:center;gap:6px;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary,#8b8f98);white-space:nowrap;font-variant-numeric:tabular-nums}
.dsh-po-busy-dot{opacity:.65}
.dsh-po-busy-cancel{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:none;height:30px;padding:0 14px;margin-left:4px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.34));border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12.5px;font-weight:500;line-height:20px;cursor:pointer;transition:background .15s ease,color .15s ease,border-color .15s ease}
.dsh-po-busy-cancel:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
.dsh-po-busy-cancel:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
.dsh-po-busy-cancel:disabled{opacity:.45;cursor:not-allowed}
@media (max-width:560px){
.dsh-po-busy{gap:8px 10px;padding:14px 16px;flex-wrap:wrap}
.dsh-po-busy-copy{flex:1 1 170px}
.dsh-po-busy-cancel{height:28px;padding:0 12px}
}
@media (prefers-reduced-motion:reduce){
.dsh-po-busy-spinner{animation-duration:2.4s}
.dsh-po-busy-cancel{transition:none}
}
`
