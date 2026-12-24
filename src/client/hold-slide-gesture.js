/**
 * Pure 100ms press-and-release gesture for the sole optimize button.
 *
 * A plain click (release before the hold timer) is an ordinary activation: it
 * executes the pressed mouse button's mapped action in smart mode, exactly like
 * keyboard activation of the button. Holding still (or moving) for about 100ms
 * instead reveals a fan of real small mode buttons above the trigger; release is
 * resolved by position only: the trigger means smart mode, a career rect means
 * that career, and anywhere else cancels the operation. There is no directional
 * travel threshold and no latch after moving away.
 */

export const HOLD_TO_REVEAL_MS = 100
/** Backward-compatible export name used by existing wiring. */
export const HOLD_TO_CHOOSE_MS = HOLD_TO_REVEAL_MS
export const MODE_COLUMNS = 3
export const MODE_BUTTON_WIDTH = 88
export const MODE_BUTTON_HEIGHT = 32
export const MODE_BUTTON_GAP = 8
export const FAN_GAP_PX = 10
export const VIEWPORT_MARGIN_PX = 8

export const IDLE_GESTURE = Object.freeze({
  phase: 'idle', pointerId: null, button: null, heldLong: false, selectedIndex: null, overTrigger: false,
})

function active(pointerId, button, overTrigger) {
  return { phase: 'pressing', pointerId, button, heldLong: false, selectedIndex: null, overTrigger }
}

/**
 * Lay out all enabled modes as small buttons in up to three columns above the
 * trigger. Earlier modes sit nearer the finger (bottom rows); a short final row
 * is centred horizontally. The fan is clamped to the viewport and every rect is
 * returned in viewport coordinates for direct pointer hit-testing.
 */
export function layoutModeButtons({ modeCount, anchorX, anchorTop, viewportWidth = 1024 }) {
  const count = Number.isInteger(modeCount) && modeCount > 0 ? modeCount : 0
  if (count === 0) return { left: 0, top: 0, width: 0, height: 0, rows: 0, columns: 0, rects: [] }
  const columns = Math.min(MODE_COLUMNS, count)
  const rows = Math.ceil(count / columns)
  const width = columns * MODE_BUTTON_WIDTH + (columns - 1) * MODE_BUTTON_GAP
  const height = rows * MODE_BUTTON_HEIGHT + (rows - 1) * MODE_BUTTON_GAP
  const safeViewport = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1024
  const maxLeft = Math.max(VIEWPORT_MARGIN_PX, Math.round(safeViewport - width - VIEWPORT_MARGIN_PX))
  const left = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN_PX, Math.round(anchorX - width / 2)))
  const top = Math.max(VIEWPORT_MARGIN_PX, Math.round(anchorTop - FAN_GAP_PX - height))
  const rects = []
  for (let row = 0; row < rows; row += 1) {
    const first = row * columns
    const inRow = Math.min(columns, count - first)
    const insetColumns = (columns - inRow) / 2
    for (let offset = 0; offset < inRow; offset += 1) {
      const index = first + offset
      const rectLeft = Math.round(left + (insetColumns + offset) * (MODE_BUTTON_WIDTH + MODE_BUTTON_GAP))
      // Row zero is the bottom row, closest to the trigger.
      const rectTop = top + (rows - 1 - row) * (MODE_BUTTON_HEIGHT + MODE_BUTTON_GAP)
      rects[index] = {
        index, left: rectLeft, top: rectTop, right: rectLeft + MODE_BUTTON_WIDTH, bottom: rectTop + MODE_BUTTON_HEIGHT,
      }
    }
  }
  return { left, top, width, height, rows, columns, rects }
}

/** Return the mode-button index at a viewport point, or -1 for gaps/outside. */
export function hitTestModeButton(x, y, rects) {
  if (!Array.isArray(rects)) return -1
  for (const rect of rects) {
    if (rect !== null && rect !== undefined && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return rect.index
  }
  return -1
}

export function isPointInFan(x, y, fan) {
  return fan !== null && fan !== undefined && fan.rects.length > 0
    && x >= fan.left && x <= fan.left + fan.width && y >= fan.top && y <= fan.top + fan.height
}

function validHit(index, modeCount) {
  return Number.isInteger(index) && index >= 0 && index < modeCount ? index : null
}

/**
 * @param {object} state Current gesture state.
 * @param {{type:'down'|'move'|'tick'|'up'|'cancel', pointerId?: number, button?: number, hitIndex?: number, overTrigger?: boolean}} event
 * @param {{modeCount?: number}} options
 * @returns {{state: object, action: null | {type:'optimize', modeIndex:number|null, button:0|2}, consumeClick: boolean}}
 */
export function reduceHoldSlide(state, event, { modeCount = 0 } = {}) {
  const unchanged = (consumeClick = false) => ({ state, action: null, consumeClick })
  if (event.type === 'down') {
    if (state.phase !== 'idle' || event.pointerId === undefined) return unchanged()
    return {
      state: active(event.pointerId, event.button === 2 ? 2 : 0, event.overTrigger !== false),
      action: null, consumeClick: false,
    }
  }
  if (state.phase === 'idle') return unchanged()
  if (event.pointerId !== undefined && event.pointerId !== state.pointerId) return unchanged()
  if (event.type === 'cancel') return { state: IDLE_GESTURE, action: null, consumeClick: true }

  if (event.type === 'tick') {
    if (state.phase !== 'pressing') return unchanged(true)
    return { state: { ...state, phase: 'revealed', heldLong: true }, action: null, consumeClick: true }
  }

  if (event.type === 'move') {
    const selectedIndex = validHit(event.hitIndex, modeCount)
    const overTrigger = selectedIndex === null && event.overTrigger === true
    return { state: { ...state, selectedIndex, overTrigger }, action: null, consumeClick: true }
  }

  if (event.type === 'up') {
    if (Number.isInteger(state.selectedIndex) && state.selectedIndex >= 0 && state.selectedIndex < modeCount) {
      return { state: IDLE_GESTURE, action: { type: 'optimize', modeIndex: state.selectedIndex, button: state.button }, consumeClick: true }
    }
    if (state.overTrigger) {
      return { state: IDLE_GESTURE, action: { type: 'optimize', modeIndex: null, button: state.button }, consumeClick: true }
    }
    // Release resolves by position in both phases: over the trigger (including a
    // plain click before the hold timer) the pressed button's mapped action runs
    // in smart mode; anywhere else cancels.
    return { state: IDLE_GESTURE, action: null, consumeClick: true }
  }
  return unchanged()
}
