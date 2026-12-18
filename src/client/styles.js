/**
 * Scoped styles for dsh-prompt-optimizer.
 * Composer chrome stays compact; settings typography and controls live in
 * settings-styles.js and follow DSH's built-in plugin pages and SettingsForm.
 */
import { SETTINGS_CSS } from './settings-styles.js'

const COMPOSER_CSS = `
/* Toolbar and shared auto-optimize switch (composer surface stays untouched). */
.dsh-po-toolbar{display:inline-flex;align-items:center;gap:2px;flex:none;min-width:0}
.dsh-po-action,.dsh-po-auto{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:20px;font-weight:500;height:28px;padding:0 8px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease}
.dsh-po-action:focus-visible,.dsh-po-auto:focus-visible,.dsh-po-group:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
@media (hover:hover){
.dsh-po-action:not(:disabled):hover,.dsh-po-auto:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.15));color:var(--dsw-alias-label-primary,inherit)}
}
.dsh-po-action:disabled,.dsh-po-auto:disabled{opacity:.45;cursor:not-allowed}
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
.dsh-po-group option{background-color:var(--dsw-alias-bg-base,#1f1f24);color:var(--dsw-alias-label-primary,#eee)}
@media (prefers-reduced-motion:reduce){
.dsh-po-spinner{animation-duration:1.8s}
.dsh-po-auto-track,.dsh-po-auto-thumb,.dsh-po-action,.dsh-po-auto{transition:none}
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

export const CSS = COMPOSER_CSS + SETTINGS_CSS
