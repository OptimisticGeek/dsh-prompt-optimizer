import { createElement as h } from 'react'
import { SETTINGS_ENTRY_ID } from '../shared/prompt.js'
import { PromptOptimizerController } from './controller.js'
import { PromptOptimizeBusyOverlay, PromptOptimizeToolbar } from './components.jsx'
import { PromptOptimizerSettings } from './settings.jsx'
import { CSS } from './styles.js'

/** Services required before the controller and slot entries can mount. */
export const inject = ['slots', 'configForms', 'conversation', 'sessions']

/** Mount the optimizer controller, composer controls and Plugins-page form. */
export function apply(ctx) {
  const form = ctx.configForms.get(SETTINGS_ENTRY_ID)
  const controller = new PromptOptimizerController({ ctx, form })
  ctx.effect(() => () => { controller.dispose() }, 'prompt-optimizer: controller and submit gate')

  ctx.effect(() => {
    if (typeof document === 'undefined') return () => {}
    for (const stale of document.querySelectorAll('style[data-dsh-prompt-optimizer]')) stale.remove()
    const style = document.createElement('style')
    style.setAttribute('data-dsh-prompt-optimizer', 'styles')
    style.textContent = CSS
    document.head.appendChild(style)
    return () => { style.remove() }
  }, 'prompt-optimizer: scoped stylesheet')

  const ToolbarEntry = (props) => h(PromptOptimizeToolbar, { ...props, controller, form })
  const BusyOverlayEntry = (props) => h(PromptOptimizeBusyOverlay, { ...props, controller })
  const SettingsEntry = (props) => h(PromptOptimizerSettings, { ...props, controller, form })

  ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
    name: 'conversation.input.right',
    id: 'prompt-optimizer',
    order: 20,
  }, ToolbarEntry))

  ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name: 'conversation.input.overlay',
    id: 'prompt-optimizer-busy',
    order: 20,
  }, BusyOverlayEntry))

  ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config',
    key: SETTINGS_ENTRY_ID,
  }, SettingsEntry))
}
