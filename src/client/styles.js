/**
 * Scoped styles for dsh-prompt-optimizer.
 * Composer chrome stays compact; settings typography and controls live in
 * settings-styles.js and follow DSH's built-in plugin pages and SettingsForm.
 */
import { SETTINGS_CSS } from './settings-styles.js'

const COMPOSER_CSS = `
/* Sole composer toolbar action: one optimize button plus its upward slide fan. */
.dsh-po-toolbar{position:relative;display:inline-flex;align-items:center;gap:2px;flex:none;min-width:0}
.dsh-po-error-note{max-width:260px;font-size:12px;line-height:20px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.dsh-po-presend{gap:6px;padding:0 8px;color:var(--dsw-alias-label-secondary,#6b7280)}
.dsh-po-presend.is-on{color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-presend:disabled{opacity:.5;cursor:not-allowed}
.dsh-po-presend-track{position:relative;display:inline-block;flex:none;width:24px;height:14px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.35));transition:background .15s ease}
.dsh-po-presend.is-on .dsh-po-presend-track{background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-presend-thumb{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);transition:transform .15s ease}
.dsh-po-presend.is-on .dsh-po-presend-thumb{transform:translateX(10px)}
.dsh-po-presend-label{font-size:12px;line-height:20px;white-space:nowrap}
.dsh-po-busy{animation:dsh-po-bar-in .18s ease-out}
.dsh-po-wait-track{position:absolute;left:12px;right:12px;bottom:3px;height:2px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-tertiary,#8b8f98) 26%,transparent);overflow:hidden}
.dsh-po-wait-fill{height:100%;border-radius:999px;background:var(--dsw-alias-state-business-primary,#4d6bfe);transition:width .25s linear}
.dsh-po-action.dsh-po-optimize.is-loading{animation:dsh-po-pulse 1.2s ease-in-out infinite}
@keyframes dsh-po-bar-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes dsh-po-pulse{0%,100%{opacity:1}50%{opacity:.72}}
.dsh-po-action{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;line-height:20px;font-weight:500;height:28px;padding:0 10px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;cursor:pointer;transition:background .15s ease,color .15s ease,opacity .15s ease,box-shadow .15s ease}
.dsh-po-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:2px}
.dsh-po-action:disabled{opacity:.45;cursor:not-allowed}
.dsh-po-action svg{display:block;flex:none}
.dsh-po-action.dsh-po-optimize{width:auto;min-width:58px;padding:0 10px;flex:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;color:var(--dsw-alias-state-business-primary,#4d6bfe);box-shadow:inset 0 0 0 .5px color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 9%,transparent)}
.dsh-po-action.dsh-po-optimize:not(:disabled):hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 16%,transparent);color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-action.dsh-po-optimize[data-dsh-po-gesture="pressing"],.dsh-po-action.dsh-po-optimize[data-dsh-po-gesture="revealed"]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4d6bfe) 20%,transparent);color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsh-po-action.dsh-po-optimize.is-arming{background:var(--dsw-alias-state-business-primary,#4d6bfe);color:var(--dsw-alias-label-primary-foreground,#fff)}
.dsh-po-action.dsh-po-optimize[data-dsh-po-gesture="cancelled"]{opacity:.6}
.dsh-po-visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.dsh-po-mode-fan{position:absolute;z-index:120;pointer-events:none;-webkit-user-select:none;user-select:none}
.dsh-po-mode-button{appearance:none;-webkit-appearance:none;position:absolute;box-sizing:border-box;width:88px;height:32px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.38));border-radius:999px;background:var(--dsw-alias-bg-layer-3,#1f1f24);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;font-weight:500;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,.28);pointer-events:none;cursor:pointer;animation:dsh-po-mode-pop .12s ease-out both;transition:background .1s ease,color .1s ease,border-color .1s ease,transform .1s ease}
.dsh-po-mode-button.is-selected{border-color:var(--dsw-alias-state-business-primary,#4d6bfe);background:var(--dsw-alias-state-business-primary,#4d6bfe);color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:600;transform:scale(1.06)}
@keyframes dsh-po-mode-pop{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){
.dsh-po-action,.dsh-po-mode-button{transition:none;animation:none}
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
.dsh-po-preview-bar{inset:auto 10px 8px auto;gap:8px;min-height:30px;padding:4px 6px 4px 12px;border:.5px solid var(--dsw-alias-border-l3,rgba(127,127,127,.38));border-radius:999px;background:var(--dsw-alias-bg-layer-3,#1f1f24);box-shadow:0 5px 18px rgba(0,0,0,.26);cursor:default}
.dsh-po-preview-bar .dsh-po-busy-spinner{width:15px;height:15px;border-width:1.8px}
.dsh-po-preview-bar .dsh-po-busy-copy{gap:0}
.dsh-po-preview-bar .dsh-po-busy-title{font-size:12px;line-height:16px}
.dsh-po-preview-bar .dsh-po-busy-meta{font-size:11px;line-height:15px}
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
.dsh-po-busy{animation:none}
.dsh-po-action.dsh-po-optimize.is-loading{animation:none}
.dsh-po-wait-fill{transition:none}
}
`

export const CSS = COMPOSER_CSS + SETTINGS_CSS
