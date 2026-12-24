import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FAN_GAP_PX, HOLD_TO_CHOOSE_MS, HOLD_TO_REVEAL_MS, IDLE_GESTURE, MODE_BUTTON_GAP, MODE_BUTTON_HEIGHT,
  MODE_BUTTON_WIDTH, MODE_COLUMNS, hitTestModeButton, isPointInFan, layoutModeButtons, reduceHoldSlide,
} from '../src/client/hold-slide-gesture.js'

const OPT = { modeCount: 3 }
const down = (extra = {}) => ({ type: 'down', pointerId: 1, button: 0, overTrigger: true, ...extra })
const tick = (pointerId = 1) => ({ type: 'tick', pointerId })
const up = (pointerId = 1) => ({ type: 'up', pointerId })
const cancel = (pointerId = 1) => ({ type: 'cancel', pointerId })
const step = (state, event, options = OPT) => reduceHoldSlide(state, event, options)
const threeRects = layoutModeButtons({ modeCount: 3, anchorX: 1394, anchorTop: 900, viewportWidth: 1806 })
const center = index => ({ x: (threeRects.rects[index].left + threeRects.rects[index].right) / 2, y: (threeRects.rects[index].top + threeRects.rects[index].bottom) / 2 })
const moveTo = (index, extra = {}) => ({ type: 'move', pointerId: 1, hitIndex: index, overTrigger: false, ...extra })
const moveOutside = () => ({ type: 'move', pointerId: 1, hitIndex: -1, overTrigger: false })
const revealed = (extra = {}) => {
  let r = step(IDLE_GESTURE, down(extra))
  r = step(r.state, tick())
  assert.equal(r.state.phase, 'revealed')
  return r.state
}

test('gesture constants describe a 100ms hold, not directional travel', () => {
  assert.equal(HOLD_TO_REVEAL_MS, 100)
  assert.equal(HOLD_TO_CHOOSE_MS, 100)
  assert.deepEqual([MODE_COLUMNS, MODE_BUTTON_WIDTH, MODE_BUTTON_HEIGHT, MODE_BUTTON_GAP, FAN_GAP_PX], [3, 88, 32, 8, 10])
  assert.equal('PRESS_SLOP_PX' in IDLE_GESTURE, false)
  assert.equal('REVEAL_UP_PX' in IDLE_GESTURE, false)
  assert.equal('CANCEL_BACK_PX' in IDLE_GESTURE, false)
})

test('small-button fan still lays out every mode above the trigger, bottom-up, with centered short rows and viewport clamping', () => {
  assert.deepEqual(threeRects, {
    left: 1254, top: 858, width: 280, height: 32, rows: 1, columns: 3,
    rects: [
      { index: 0, left: 1254, top: 858, right: 1342, bottom: 890 },
      { index: 1, left: 1350, top: 858, right: 1438, bottom: 890 },
      { index: 2, left: 1446, top: 858, right: 1534, bottom: 890 },
    ],
  })
  const seven = layoutModeButtons({ modeCount: 7, anchorX: 1394, anchorTop: 900, viewportWidth: 1806 })
  assert.equal(seven.rows, 3)
  assert.equal(seven.height, 112)
  assert.deepEqual(seven.rects.map(rect => rect.top), [858, 858, 858, 818, 818, 818, 778])
  assert.equal(seven.rects[6].left, 1350, 'single button in the final row is centered')
  const many = layoutModeButtons({ modeCount: 31, anchorX: 1394, anchorTop: 900, viewportWidth: 1806 })
  assert.equal(many.rects.length, 31)
  assert.equal(many.rows, 11)
  assert.equal(many.rects[30].top, many.top)
  assert.equal(many.rects[30].left, 1350)
  assert.deepEqual(layoutModeButtons({ modeCount: 0, anchorX: 100, anchorTop: 100 }), { left: 0, top: 0, width: 0, height: 0, rows: 0, columns: 0, rects: [] })
  assert.equal(layoutModeButtons({ modeCount: 3, anchorX: 1430, anchorTop: 900, viewportWidth: 1440 }).left, 1152)
  assert.equal(layoutModeButtons({ modeCount: 3, anchorX: 20, anchorTop: 900, viewportWidth: 1440 }).left, 8)
})

test('hit-testing returns a mode only inside one small-button rect; gaps remain inside the geometric fan', () => {
  for (let index = 0; index < 3; index += 1) {
    const point = center(index)
    assert.equal(hitTestModeButton(point.x, point.y, threeRects.rects), index)
  }
  assert.equal(hitTestModeButton(1346, 874, threeRects.rects), -1, 'gap hits nothing')
  assert.equal(hitTestModeButton(1200, 874, threeRects.rects), -1)
  assert.equal(isPointInFan(1346, 874, threeRects), true)
  assert.equal(isPointInFan(1200, 874, threeRects), false)
})

test('release before the hold timer is a plain click: position-resolved smart action for the pressed button, native click swallowed', () => {
  for (const button of [0, 2]) {
    let r = step(IDLE_GESTURE, down({ button }))
    assert.equal(r.state.phase, 'pressing')
    assert.equal(r.action, null, 'pressing alone never triggers')
    r = step(r.state, up())
    assert.deepEqual(r.state, IDLE_GESTURE)
    assert.deepEqual(r.action, { type: 'optimize', modeIndex: null, button }, 'a plain click runs the pressed button action in smart mode')
    assert.equal(r.consumeClick, true)
    const late = step(r.state, tick())
    assert.equal(late.action, null)
    assert.deepEqual(late.state, IDLE_GESTURE)
  }
})

test('a plain click resolves by the last release position: career rects pick that mode, gaps and outside cancel', () => {
  for (const button of [0, 2]) {
    const onCareer = step(step(IDLE_GESTURE, down({ button })).state, moveTo(1))
    assert.deepEqual(step(onCareer.state, up()).action, { type: 'optimize', modeIndex: 1, button })
    const outside = step(step(IDLE_GESTURE, down({ button })).state, moveOutside())
    const cancelled = step(outside.state, up())
    assert.equal(cancelled.action, null, 'a click that leaves the trigger cancels')
    assert.equal(cancelled.consumeClick, true)
  }
})

test('timer tick reveals the fan without executing; release on the trigger selects smart mode for that mouse button', () => {
  for (const button of [0, 2]) {
    let r = step(IDLE_GESTURE, down({ button }))
    r = step(r.state, tick())
    assert.equal(r.state.phase, 'revealed')
    assert.equal(r.state.heldLong, true)
    assert.equal(r.state.overTrigger, true)
    assert.equal(r.state.selectedIndex, null)
    assert.equal(r.action, null, 'revealing never triggers optimization by itself')
    r = step(r.state, up())
    assert.deepEqual(r.action, { type: 'optimize', modeIndex: null, button })
    assert.equal(r.consumeClick, true)
    assert.deepEqual(r.state, IDLE_GESTURE)
  }
})

test('release over a career small button emits that mode and remembers left/right button independently', () => {
  for (const button of [0, 2]) {
    let r = step(IDLE_GESTURE, down({ button }))
    r = step(r.state, tick())
    r = step(r.state, moveTo(1))
    assert.equal(r.state.overTrigger, false)
    assert.equal(r.state.selectedIndex, 1)
    assert.equal(r.action, null)
    r = step(r.state, up())
    assert.deepEqual(r.action, { type: 'optimize', modeIndex: 1, button })
    assert.deepEqual(r.state, IDLE_GESTURE)
  }
})

test('moving across career buttons updates highlight; only the button under release is emitted', () => {
  let state = revealed()
  for (const index of [0, 2, 1]) {
    const r = step(state, moveTo(index))
    assert.equal(r.state.selectedIndex, index)
    assert.equal(r.state.overTrigger, false)
    state = r.state
  }
  assert.deepEqual(step(state, up()).action, { type: 'optimize', modeIndex: 1, button: 0 })
})

test('moving to a career before the timer still resolves by release position after reveal', () => {
  let r = step(IDLE_GESTURE, down())
  r = step(r.state, moveTo(2))
  assert.equal(r.state.phase, 'pressing')
  r = step(r.state, tick())
  assert.equal(r.state.phase, 'revealed')
  assert.equal(r.state.selectedIndex, 2)
  assert.deepEqual(step(r.state, up()).action, { type: 'optimize', modeIndex: 2, button: 0 })
})

test('position-only selection: returning from a career to the trigger commits smart; leaving both later commits the career, with no latch', () => {
  let state = revealed()
  state = step(state, moveTo(2)).state
  state = step(state, { type: 'move', pointerId: 1, hitIndex: -1, overTrigger: true }).state
  assert.equal(state.phase, 'revealed')
  assert.equal(state.selectedIndex, null)
  assert.equal(state.overTrigger, true)
  assert.deepEqual(step(state, up()).action, { type: 'optimize', modeIndex: null, button: 0 })

  let second = revealed()
  second = step(second, moveTo(0)).state
  second = step(second, moveOutside()).state
  assert.equal(second.phase, 'revealed', 'leaving does not permanently cancel while still holding')
  second = step(second, moveTo(2)).state
  assert.equal(second.selectedIndex, 2)
  assert.deepEqual(step(second, up()).action, { type: 'optimize', modeIndex: 2, button: 0 })
})

test('releasing outside the trigger and every career button cancels, including gaps between buttons or outside the fan', () => {
  const outside = revealed()
  assert.equal(step(outside, moveOutside()).state.phase, 'revealed')
  const released = step(step(outside, moveOutside()).state, up())
  assert.equal(released.action, null)
  assert.equal(released.consumeClick, true)
  assert.deepEqual(released.state, IDLE_GESTURE)
  for (const event of [
    { type: 'move', pointerId: 1, hitIndex: -1, overTrigger: false },
    { type: 'move', pointerId: 1, hitIndex: 99, overTrigger: false },
    { type: 'move', pointerId: 1, hitIndex: -1, overTrigger: false, x: 1346, y: 874 },
  ]) {
    const r = step(step(outside, event).state, up())
    assert.equal(r.action, null)
  }
})

test('explicit cancellation from pressing or revealed fires nothing, consumes click, and ignores later events', () => {
  for (const state of [step(IDLE_GESTURE, down()).state, revealed()]) {
    const cancelled = step(state, cancel())
    assert.equal(cancelled.state.phase, 'idle')
    assert.equal(cancelled.action, null)
    assert.equal(cancelled.consumeClick, true)
    assert.equal(step(cancelled.state, tick()).action, null)
    assert.equal(step(cancelled.state, up()).action, null)
  }
})

test('other pointers and repeated ticks are inert; A fresh press after release starts over', () => {
  const pressing = step(IDLE_GESTURE, down()).state
  assert.deepEqual(step(pressing, tick(2)).state, pressing)
  assert.deepEqual(step(pressing, moveTo(1, { pointerId: 2 })).state, pressing)
  assert.deepEqual(step(pressing, up(2)).state, pressing)
  const shown = step(pressing, tick()).state
  assert.deepEqual(step(shown, tick()).state, shown)
  const released = step(shown, up()).state
  let again = step(released, down({ button: 2 }))
  again = step(again.state, tick())
  assert.deepEqual(step(again.state, up()).action, { type: 'optimize', modeIndex: null, button: 2 })
})

test('31 modes: the last small button is geometrically hit and emitted as mode index 30', () => {
  const many = layoutModeButtons({ modeCount: 31, anchorX: 1394, anchorTop: 900, viewportWidth: 1806 })
  const last = many.rects[30]
  const hit = hitTestModeButton((last.left + last.right) / 2, (last.top + last.bottom) / 2, many.rects)
  assert.equal(hit, 30)
  let r = step(IDLE_GESTURE, down(), { modeCount: 31 })
  r = step(r.state, tick(), { modeCount: 31 })
  r = step(r.state, moveTo(hit), { modeCount: 31 })
  r = step(r.state, up(), { modeCount: 31 })
  assert.deepEqual(r.action, { type: 'optimize', modeIndex: 30, button: 0 })
})

test('an index outside the active mode count is treated as no career, not emitted as a mode', () => {
  let state = revealed()
  state = step(state, moveTo(2), { modeCount: 2 }).state
  assert.equal(state.selectedIndex, null)
  assert.equal(state.overTrigger, false)
  assert.equal(step(state, up(), { modeCount: 2 }).action, null)
})
