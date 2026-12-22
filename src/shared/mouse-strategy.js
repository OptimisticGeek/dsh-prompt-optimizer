/** Independent left/right actions for the sole optimize button and its bounded send countdown. */
export const OPTIMIZE_MOUSE_ACTIONS = Object.freeze([
  Object.freeze({ id: 'off', label: '关闭' }),
  Object.freeze({ id: 'optimize', label: '仅优化' }),
  Object.freeze({ id: 'send', label: '优化并发送' }),
])
export const OPTIMIZE_MOUSE_ACTION_IDS = Object.freeze(OPTIMIZE_MOUSE_ACTIONS.map(action => action.id))
export const DEFAULT_OPTIMIZE_MOUSE_ACTIONS = Object.freeze({ left: 'optimize', right: 'send' })
export const DEFAULT_OPTIMIZE_SEND_DELAY_MS = 3000
export const MAX_OPTIMIZE_SEND_DELAY_MS = 60000

export function isOptimizeMouseAction(value) {
  return OPTIMIZE_MOUSE_ACTION_IDS.includes(value)
}

// Previous released configuration used one preset id; keep it readable only for migration.
const LEGACY_STRATEGY_ACTIONS = Object.freeze({
  disabled: Object.freeze({ left: 'off', right: 'off' }),
  'left-only': Object.freeze({ left: 'optimize', right: 'off' }),
  'left-only-right-send': Object.freeze({ left: 'optimize', right: 'send' }),
  'left-send-right-only': Object.freeze({ left: 'send', right: 'optimize' }),
})

/**
 * Resolve independent actions. A saved legacy preset id or the even older
 * swapped boolean wins only while present; saving new settings clears both.
 * With no legacy markers, each new field falls back independently to the old
 * default behavior: left optimize-only, right optimize-and-send.
 */
export function normalizeOptimizeMouseActions({ left, right, legacyStrategy, legacySwapped = false } = {}) {
  if (typeof legacyStrategy === 'string' && Object.hasOwn(LEGACY_STRATEGY_ACTIONS, legacyStrategy)) {
    return { ...LEGACY_STRATEGY_ACTIONS[legacyStrategy] }
  }
  if (legacySwapped === true) return { left: 'send', right: 'optimize' }
  return {
    left: isOptimizeMouseAction(left) ? left : DEFAULT_OPTIMIZE_MOUSE_ACTIONS.left,
    right: isOptimizeMouseAction(right) ? right : DEFAULT_OPTIMIZE_MOUSE_ACTIONS.right,
  }
}

/** Action owned by one mouse button: 'optimize', 'send' or null when that side is off/unassigned. */
export function mouseButtonAction(actions, button) {
  if (button !== 0 && button !== 2) return null
  const action = button === 0 ? actions?.left : actions?.right
  return action === 'optimize' || action === 'send' ? action : null
}

export function mouseActionsEnabled(actions) {
  return actions?.left === 'optimize' || actions?.left === 'send' || actions?.right === 'optimize' || actions?.right === 'send'
}

export function mouseActionsUseSend(actions) {
  return mouseButtonAction(actions, 0) === 'send' || mouseButtonAction(actions, 2) === 'send'
}

export function optimizeMouseActionLabel(action) {
  return OPTIMIZE_MOUSE_ACTIONS.find(option => option.id === action)?.label ?? '关闭'
}

/** Review delay is configured in milliseconds but described compactly in seconds. */
export function formatWaitSeconds(sendDelayMs) {
  return String(normalizeSendDelayMs(sendDelayMs) / 1000)
}

/** Short action wording; waiting is summarized once for the whole button, only when some side can send. */
export function describeMouseActionEffect(action) {
  if (action === 'send') return '优化并发送'
  if (action === 'optimize') return '仅优化'
  return '关闭'
}

/** Minimal hover hint: what the left button does, what the right does, and the send wait in seconds. */
export function describeOptimizeButton(actions, sendDelayMs) {
  const left = actions?.left === 'send' || actions?.left === 'optimize' ? actions.left : 'off'
  const right = actions?.right === 'send' || actions?.right === 'optimize' ? actions.right : 'off'
  if (left === 'off' && right === 'off') return ''
  const waits = left === 'send' || right === 'send' ? `发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒。` : ''
  return `左键：${describeMouseActionEffect(left)}；右键：${describeMouseActionEffect(right)}。${waits}`
}

/** Minimal hover hint for one popped role option; follows the action of the mouse button that opened it. */
export function describeRoleOption(label, action, sendDelayMs) {
  if (action === 'send') return `${label}：优化并发送，发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒。`
  if (action === 'optimize') return `${label}：仅优化。`
  return label
}

export function normalizeSendDelayMs(value, fallback = DEFAULT_OPTIMIZE_SEND_DELAY_MS) {
  const number = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN)
  return Number.isInteger(number) && number >= 0 && number <= MAX_OPTIMIZE_SEND_DELAY_MS ? number : fallback
}
