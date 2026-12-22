import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_OPTIMIZE_MOUSE_ACTIONS, DEFAULT_OPTIMIZE_SEND_DELAY_MS, MAX_OPTIMIZE_SEND_DELAY_MS, OPTIMIZE_MOUSE_ACTIONS,
  describeMouseActionEffect, describeOptimizeButton, describeRoleOption,
  isOptimizeMouseAction, mouseActionsEnabled, mouseActionsUseSend, mouseButtonAction, normalizeOptimizeMouseActions,
  normalizeSendDelayMs, optimizeMouseActionLabel,
} from '../src/shared/mouse-strategy.js'

test('left and right actions are independent tri-state choices, never preset combinations', () => {
  assert.deepEqual(OPTIMIZE_MOUSE_ACTIONS.map(option => option.label), ['关闭', '仅优化', '优化并发送'])
  assert.deepEqual(DEFAULT_OPTIMIZE_MOUSE_ACTIONS, { left: 'optimize', right: 'send' })
  assert.deepEqual(OPTIMIZE_MOUSE_ACTIONS.map(option => [option.id, optimizeMouseActionLabel(option.id)]), [['off', '关闭'], ['optimize', '仅优化'], ['send', '优化并发送']])
  const sides = ['off', 'optimize', 'send']
  for (const left of sides) {
    for (const right of sides) {
      const actions = { left, right }
      assert.equal(isOptimizeMouseAction(left) && isOptimizeMouseAction(right), true)
      assert.equal(mouseButtonAction(actions, 0), left === 'off' ? null : left)
      assert.equal(mouseButtonAction(actions, 2), right === 'off' ? null : right)
      assert.equal(mouseButtonAction(actions, 1), null, 'middle button is never assigned')
      assert.equal(mouseActionsEnabled(actions), left !== 'off' || right !== 'off')
      assert.equal(mouseActionsUseSend(actions), left === 'send' || right === 'send')
    }
  }
  assert.deepEqual(normalizeOptimizeMouseActions({ left: 'send', right: 'send' }), { left: 'send', right: 'send' }, 'both sides may freely send')
  assert.deepEqual(normalizeOptimizeMouseActions({ left: 'optimize', right: 'optimize' }), { left: 'optimize', right: 'optimize' }, 'both sides may freely optimize only')
  assert.deepEqual(normalizeOptimizeMouseActions({ left: 'off', right: 'off' }), { left: 'off', right: 'off' }, 'both off is a valid stored pair')
})

test('invalid or absent independent actions fall back per side to left optimize-only and right send', () => {
  assert.deepEqual(normalizeOptimizeMouseActions({}), { left: 'optimize', right: 'send' })
  assert.deepEqual(normalizeOptimizeMouseActions({ left: 'bogus', right: 'off' }), { left: 'optimize', right: 'off' })
  assert.deepEqual(normalizeOptimizeMouseActions({ left: 'off', right: 'bogus' }), { left: 'off', right: 'send' })
})

test('legacy preset ids and the older swapped boolean migrate but saved new fields win after cleanup', () => {
  const migrated = {
    disabled: { left: 'off', right: 'off' },
    'left-only': { left: 'optimize', right: 'off' },
    'left-only-right-send': { left: 'optimize', right: 'send' },
    'left-send-right-only': { left: 'send', right: 'optimize' },
  }
  for (const [legacyStrategy, expected] of Object.entries(migrated)) {
    assert.deepEqual(normalizeOptimizeMouseActions({ left: 'off', right: 'off', legacyStrategy }), expected, `${legacyStrategy} migrates`)
  }
  assert.deepEqual(normalizeOptimizeMouseActions({ legacySwapped: true }), { left: 'send', right: 'optimize' })
  assert.deepEqual(normalizeOptimizeMouseActions({ legacySwapped: false }), { left: 'optimize', right: 'send' })
  assert.deepEqual(normalizeOptimizeMouseActions({ left: 'off', right: 'send', legacyStrategy: '', legacySwapped: false }), { left: 'off', right: 'send' }, 'empty retired markers leave each new field untouched')
})

test('hover hints are minimal: left action, right action and one send wait expressed in seconds', () => {
  assert.equal(describeMouseActionEffect('off'), '关闭')
  assert.equal(describeMouseActionEffect('optimize'), '仅优化')
  assert.equal(describeMouseActionEffect('send'), '优化并发送')
  assert.equal(describeOptimizeButton({ left: 'off', right: 'off' }, 3000), '', 'no button exists when both sides are off')

  assert.equal(describeOptimizeButton({ left: 'optimize', right: 'send' }, 3000), '左键：仅优化；右键：优化并发送。发送前等待 3 秒。')
  const defaultHint = describeOptimizeButton({ left: 'optimize', right: 'send' }, 3000)
  for (const verbose of ['100ms', '智能', '松开取消', '改写角色选项', '不发送']) assert.equal(defaultHint.includes(verbose), false, `brief tooltip omits tutorial wording: ${verbose}`)
  assert.equal(describeOptimizeButton({ left: 'optimize', right: 'optimize' }, 4500), '左键：仅优化；右键：仅优化。', 'no wait wording when neither side can send')
  assert.equal(describeOptimizeButton({ left: 'off', right: 'send' }, 1200), '左键：关闭；右键：优化并发送。发送前等待 1.2 秒。')
  assert.equal(describeOptimizeButton({ left: 'send', right: 'send' }, 2500), '左键：优化并发送；右键：优化并发送。发送前等待 2.5 秒。', 'wait appears once for the whole button')
  assert.equal(describeOptimizeButton({ left: 'send', right: 'optimize' }, 0), '左键：优化并发送；右键：仅优化。发送前等待 0 秒。')
  assert.equal(describeOptimizeButton({ left: 'optimize', right: 'off' }, 3000), '左键：仅优化；右键：关闭。')
  assert.equal(describeOptimizeButton({ left: 'send', right: 'off' }, 3500), '左键：优化并发送；右键：关闭。发送前等待 3.5 秒。')

  assert.equal(describeRoleOption('润色师', 'optimize', 3000), '润色师：仅优化。')
  assert.equal(describeRoleOption('润色师', 'send', 3000), '润色师：优化并发送，发送前等待 3 秒。')
  assert.equal(describeRoleOption('润色师', 'send', 4500), '润色师：优化并发送，发送前等待 4.5 秒。')
  assert.equal(describeRoleOption('润色师', null, 3000), '润色师')
})

test('send review delay accepts whole milliseconds from 0 through 60000 and falls back to 3000 otherwise', () => {
  assert.equal(DEFAULT_OPTIMIZE_SEND_DELAY_MS, 3000)
  assert.equal(MAX_OPTIMIZE_SEND_DELAY_MS, 60000)
  for (const value of [0, 1, 3000, 60000, '4500']) assert.equal(normalizeSendDelayMs(value), Number(value))
  for (const value of [-1, 60001, 3.5, '', 'abc', null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(normalizeSendDelayMs(value), 3000, `${String(value)} falls back`)
  }
  assert.equal(normalizeSendDelayMs('bad', 1200), 1200)
})
