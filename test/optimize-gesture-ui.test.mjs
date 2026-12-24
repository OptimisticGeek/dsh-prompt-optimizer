import test from 'node:test'
import assert from 'node:assert/strict'
import {
  byAction, dispatchWindowEvent, findAll, loadClientDefinition, mountToolbar, oneByAction, textOf,
} from './helpers/settings-harness.mjs'
import { HOLD_TO_REVEAL_MS, layoutModeButtons } from '../src/client/hold-slide-gesture.js'
import { describeOptimizeButton, describeRoleOption } from '../src/shared/mouse-strategy.js'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const groups = [
  { id: 'req', label: '需求拆解', prompt: '需求规则', enabled: true },
  { id: 'qa', label: '软件测试', prompt: '测试规则', enabled: false },
  { id: 'dev', label: '代码开发', prompt: '代码规则', enabled: true },
]
const anchorBox = { left: 1360, top: 900, width: 68, height: 28, right: 1428, bottom: 928 }
// Only the two enabled rewrite roles pop up; smart mode is the direct release on the trigger itself.
const fan = layoutModeButtons({ modeCount: 2, anchorX: 1394, anchorTop: 900, viewportWidth: 1806 })
const center = index => ({ x: (fan.rects[index].left + fan.rects[index].right) / 2, y: (fan.rects[index].top + fan.rects[index].bottom) / 2 })
const START = { clientX: 1394, clientY: 914 }

function makeUi(definition, draft = '帮我写周报', config = {}, runtime = {}) {
  const calls = { optimize: [], send: [], undo: [], setDraft: [], setAuto: [], setPreSend: [] }
  const controller = {
    optimize(sessionId, options) { calls.optimize.push({ sessionId, ...options }); return Promise.resolve() },
    optimizeAndSend(sessionId, options) { calls.send.push({ sessionId, ...options }); return Promise.resolve() },
    undo(sessionId, actions) { calls.undo.push({ sessionId, actions }); return runtime.undoResult ?? true },
    setAuto(value) { calls.setAuto.push(value) },
    setPreSendOptimize(sessionId, value) { calls.setPreSend.push({ sessionId, value }); return Promise.resolve(true) },
  }
  const ui = mountToolbar(definition, {
    status: 'ready', writable: true, revision: 1,
    value: { selectedGroupId: 'dev', groupsJson: JSON.stringify(groups), reasoningEffort: 'low', optimizeMouseLeftAction: 'optimize', optimizeMouseRightAction: 'send', optimizeMouseStrategy: '', optimizeMouseButtonsSwapped: false, optimizeSendDelayMs: 3000, ...config },
  }, {
    controller,
    sessionState: runtime.state ?? { status: 'idle' },
    input: { draft, phase: 'plain', occurrences: [] },
    entryProps: { inputActions: { setDraft(text) { calls.setDraft.push(text) } } },
  })
  return { ui, calls }
}

function pointer(ui, type, extra = {}) {
  const tree = ui.render()
  const button = byAction(tree, 'optimize-gesture')[0]
  const captured = []
  const { x, y, parentBox, ...rest } = extra
  const event = {
    pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, ...START,
    ...(x === undefined ? {} : { clientX: x }),
    ...(y === undefined ? {} : { clientY: y }),
    currentTarget: {
      getBoundingClientRect: () => anchorBox,
      ...(parentBox === undefined ? {} : { parentElement: { getBoundingClientRect: () => parentBox } }),
      setPointerCapture(id) { captured.push(id) },
      releasePointerCapture(id) { const at = captured.indexOf(id); if (at >= 0) captured.splice(at, 1) },
    },
    preventDefault() {}, stopPropagation() {},
    ...rest,
  }
  const handler = button.props[{ down: 'onPointerDown', move: 'onPointerMove', up: 'onPointerUp', cancel: 'onPointerCancel', lost: 'onLostPointerCapture', click: 'onClick', contextmenu: 'onContextMenu' }[type]]
  assert.equal(typeof handler, 'function', `button exposes ${type} handler`)
  handler(event)
  return event
}

async function hold(ui, extra = {}) {
  pointer(ui, 'down', extra)
  await wait(HOLD_TO_REVEAL_MS + 45)
}
async function release(ui, extra = {}) {
  pointer(ui, 'up', extra)
  pointer(ui, 'click', extra)
}
const gesture = ui => byAction(ui.render(), 'optimize-gesture')[0].props['data-dsh-po-gesture']
const picker = ui => findAll(ui.render(), node => node.props?.['data-dsh-po-mode-fan'] !== undefined)[0]
const modeButtons = tree => findAll(tree, node => node.type === 'button' && node.props?.['data-dsh-po-mode-id'] !== undefined)

test('composer ships the optimize button plus the requested pre-send switch; no dropdown, sparkle icon or streaming leftovers at rest', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition)
  const tree = ui.render()
  assert.equal(findAll(tree, node => node.type === 'select').length, 0)
  // Product decision 2026-12-24: the composer now carries the pre-send switch
  // beside the optimize button; the retired auto-send switch stays gone.
  assert.equal(findAll(tree, node => node.type === 'button').length, 2)
  const switches = findAll(tree, node => node.type === 'button' && node.props.role === 'switch')
  assert.equal(switches.length, 1, 'the only switch is the requested pre-send toggle')
  assert.equal(switches[0].props['data-dsh-po-action'], 'pre-send-optimize')
  const button = oneByAction(tree, 'optimize-gesture')
  assert.equal(button.props['aria-label'], '优化')
  assert.equal(button.props['data-dsh-po-gesture'], 'idle')
  assert.equal(button.props.disabled, false)
  assert.ok(textOf(button).includes('优化'))
  const defaultHint = describeOptimizeButton({ left: 'optimize', right: 'send' }, 3000)
  assert.equal(button.props.title, defaultHint, 'hover hint is generated from actual actions and configured wait')
  assert.equal(button.props.title, '左键：仅优化；右键：优化并发送。发送前等待 3 秒。', 'tooltip contains only what each button does and the wait in seconds')
  for (const verbose of ['100ms', '改写角色选项', '智能模式', '不发送', '松开', '关闭，无动作', '右键无效果']) {
    assert.equal(button.props.title.includes(verbose), false, `tooltip omits tutorial wording: ${verbose}`)
  }
  assert.ok(textOf(tree).includes(defaultHint), 'screen-reader hint carries the same current behavior')
  assert.equal(picker(ui), undefined)
  // Keyboard accessibility follows the mapped primary (left) action; pointer taps are not this path.
  button.props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.equal(calls.optimize.length, 1)
  assert.equal(calls.optimize[0].mode, 'manual')
  assert.equal(calls.optimize[0].groupId, 'smart')
  assert.equal(calls.send.length, 0)
  ui.dispose()
})

test('a plain click under ~100ms runs the mapped button action exactly once and never pops the career buttons', async () => {
  const definition = await loadClientDefinition()
  for (const button of [0, 2]) {
    const { ui, calls } = makeUi(definition)
    pointer(ui, 'down', { button, buttons: button === 2 ? 2 : 1 })
    await wait(25)
    assert.equal(gesture(ui), 'pressing')
    assert.equal(picker(ui), undefined, 'short press keeps the fan closed')
    await release(ui, { button, buttons: 0 })
    await wait(5)
    assert.equal(gesture(ui), 'idle')
    assert.equal(picker(ui), undefined)
    if (button === 0) {
      assert.equal(calls.optimize.length, 1, 'left plain click runs the mapped optimize action once')
      assert.equal(calls.optimize[0].mode, 'manual')
      assert.equal(calls.send.length, 0)
    } else {
      assert.equal(calls.send.length, 1, 'right plain click runs the mapped send action once')
      assert.equal(calls.optimize.length, 0)
    }
    ui.dispose()
  }
})

test('after optimize-only or a cancelled pending send, the same sole button becomes 撤回 and restores the original through undo', async () => {
  const definition = await loadClientDefinition()
  for (const state of [
    { status: 'success', mode: 'manual', original: '原文', optimized: '优化稿', changed: true, groupId: 'smart' },
    { status: 'success', mode: 'send', original: '原文', optimized: '优化稿', changed: true, groupId: 'dev' },
    { status: 'success', mode: 'send', original: '原文', optimized: '优化稿', changed: true, groupId: 'smart' },
  ]) {
    const { ui, calls } = makeUi(definition, '优化稿', {}, { state })
    const tree = ui.render()
    assert.equal(findAll(tree, node => node.type === 'button').length, 2, 'the optimize control (now showing undo) plus the pre-send switch')
    const button = oneByAction(tree, 'optimize-gesture')
    assert.equal(button.props['data-dsh-po-mode'], 'undo')
    assert.equal(button.props['aria-label'], '撤回优化')
    assert.equal(button.props.disabled, false)
    assert.equal(textOf(button), '撤回')
    assert.equal(button.props.title, '撤回本次优化，恢复原文。')
    assert.ok(textOf(tree).includes('撤回本次优化，恢复原文。'))
    button.props.onClick({ preventDefault() {}, stopPropagation() {} })
    assert.equal(calls.undo.length, 1, `${state.mode}/${state.groupId} completed result is undoable`)
    assert.equal(calls.undo[0].sessionId, 's1')
    assert.equal(typeof calls.undo[0].actions.setDraft, 'function')
    assert.equal(calls.optimize.length + calls.send.length, 0, 'undo click never starts another optimization')
    ui.dispose()
  }

  const viaRight = makeUi(definition, '优化稿', {}, { state: { status: 'success', mode: 'manual', original: '原文', optimized: '优化稿', changed: true, groupId: 'smart' } })
  const rightButton = oneByAction(viaRight.ui.render(), 'optimize-gesture')
  let prevented = false
  let stopped = false
  rightButton.props.onContextMenu({ preventDefault() { prevented = true }, stopPropagation() { stopped = true } })
  assert.deepEqual([prevented, stopped], [true, true], 'native menu remains suppressed on the undo button')
  assert.equal(viaRight.calls.undo.length, 1, 'right click on undo button also recalls instead of opening a gesture')
  viaRight.ui.dispose()
})

test('a failed optimization surfaces its message beside the optimize button and disappears with the next state', async () => {
  const definition = await loadClientDefinition()
  const failed = makeUi(definition, '原文', {}, { state: { status: 'error', mode: 'manual', original: '原文', message: '模型未返回结果，原文已恢复。' } })
  const failedTree = failed.ui.render()
  const notes = findAll(failedTree, node => node.props?.['data-dsh-po-error-note'] !== undefined)
  assert.equal(notes.length, 1, 'the error state message is rendered as a live-region note')
  assert.equal(textOf(notes[0]), '模型未返回结果，原文已恢复。')
  assert.equal(notes[0].props.role, 'status')
  failed.ui.dispose()

  const idle = makeUi(definition, '原文', {}, { state: { status: 'idle' } })
  const idleNotes = findAll(idle.ui.render(), node => node.props?.['data-dsh-po-error-note'] !== undefined)
  assert.equal(idleNotes.length, 0, 'no error note outside the error state')
  idle.ui.dispose()
})

test('with both mouse actions off, an undoable result still keeps the recall control available', async () => {
  const definition = await loadClientDefinition()
  const offConfig = { optimizeMouseLeftAction: 'off', optimizeMouseRightAction: 'off' }
  const off = makeUi(definition, '优化稿', offConfig, { state: { status: 'success', mode: 'manual', original: '原文', optimized: '优化稿', changed: true, groupId: 'smart' } })
  const tree = off.ui.render()
  // The pre-send switch stays available (independent setting); the optimize
  // control itself becomes the undo recall while both actions are off.
  assert.equal(findAll(tree, node => node.type === 'button').length, 2, 'pre-send switch plus the undo recall remain with both actions off')
  const button = oneByAction(tree, 'optimize-gesture')
  assert.equal(button.props['data-dsh-po-mode'], 'undo')
  assert.equal(button.props.disabled, false)
  button.props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.equal(off.calls.undo.length, 1)
  off.ui.dispose()

  // Idle with both actions off keeps the pre-existing contract: the toolbar
  // renders nothing at all (the switch lives inside the toolbar).
  const idleOff = makeUi(definition, '原文', offConfig)
  const idleTree = idleOff.ui.render()
  const idleButtons = idleTree === null || idleTree === undefined ? [] : findAll(idleTree, node => node.type === 'button')
  assert.equal(idleButtons.length, 0, 'idle with both actions off still renders nothing')
  idleOff.ui.dispose()
})

test('the composer pre-send switch mirrors the accepted config and writes through the controller', async () => {
  const definition = await loadClientDefinition()
  const on = makeUi(definition, '原文', { preSendOptimize: true })
  const onSwitch = byAction(on.ui.render(), 'pre-send-optimize')[0]
  assert.equal(onSwitch.props['aria-checked'], 'true')
  assert.equal(onSwitch.props['data-dsh-po-action'], 'pre-send-optimize')
  onSwitch.props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.deepEqual(on.calls.setPreSend, [{ sessionId: 's1', value: false }], 'clicking the on-switch turns the setting off through the controller')
  on.ui.dispose()

  const off = makeUi(definition, '原文', {})
  const offSwitch = byAction(off.ui.render(), 'pre-send-optimize')[0]
  assert.equal(offSwitch.props['aria-checked'], 'false')
  offSwitch.props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.deepEqual(off.calls.setPreSend, [{ sessionId: 's1', value: true }])
  off.ui.dispose()
})

test('sent messages, unchanged results and manually edited drafts are not undoable; sent state never exposes recall', async () => {
  const definition = await loadClientDefinition()
  const sentState = { status: 'sent', mode: 'send', original: '原文', optimized: '优化稿', changed: true, groupId: 'smart' }
  for (const groupId of ['smart', 'dev']) {
    const sent = makeUi(definition, '优化稿', {}, { state: { ...sentState, groupId } })
    const button = oneByAction(sent.ui.render(), 'optimize-gesture')
    assert.notEqual(button.props['data-dsh-po-mode'], 'undo', 'a sent message is handed to DSH and never recalled')
    assert.notEqual(textOf(button), '撤回')
    button.props.onClick({ preventDefault() {}, stopPropagation() {} })
    button.props.onContextMenu({ preventDefault() {}, stopPropagation() {} })
    assert.equal(sent.calls.undo.length, 0)
    sent.ui.dispose()
  }

  const unchanged = makeUi(definition, '原文', {}, { state: { status: 'success', mode: 'manual', original: '原文', optimized: '原文', changed: false, groupId: 'smart' } })
  assert.equal(oneByAction(unchanged.ui.render(), 'optimize-gesture').props['data-dsh-po-mode'], 'optimize')
  assert.equal(unchanged.calls.undo.length, 0)
  unchanged.ui.dispose()

  const edited = makeUi(definition, '用户手动改过的优化稿', {}, { state: { status: 'success', mode: 'manual', original: '原文', optimized: '优化稿', changed: true, groupId: 'smart' } })
  const editedButton = oneByAction(edited.ui.render(), 'optimize-gesture')
  assert.equal(editedButton.props['data-dsh-po-mode'], 'optimize', 'editing the optimized draft releases the result from undo')
  assert.equal(editedButton.props.disabled, false)
  assert.equal(textOf(editedButton), '优化')
  editedButton.props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.equal(edited.calls.undo.length, 0, 'edited text is never overwritten by undo')
  assert.equal(edited.calls.optimize.length, 1, 'the button is optimize again for the edited draft')
  edited.ui.dispose()
})

test('holding still for ~100ms pops only real enabled role buttons without smart; release on the trigger still runs smart mode for that mouse button', async () => {
  const definition = await loadClientDefinition()
  const left = makeUi(definition)
  await hold(left.ui)
  let tree = left.ui.render()
  assert.equal(byAction(tree, 'optimize-gesture')[0].props['data-dsh-po-gesture'], 'revealed')
  const group = picker(left.ui)
  assert.ok(group)
  assert.equal(group.props['data-dsh-po-over-trigger'], 'true')
  assert.equal(group.props['data-dsh-po-selected-mode'], '')
  const buttons = modeButtons(tree)
  assert.deepEqual(buttons.map(button => button.type), ['button', 'button'])
  assert.deepEqual(buttons.map(button => button.props['data-dsh-po-mode-id']), ['req', 'dev'], 'smart is never a popped option, disabled roles are absent')
  assert.equal(textOf(group).includes('智能匹配'), false, 'the popup does not label smart optimization as a choice')
  assert.ok(buttons.every(button => button.props['aria-pressed'] === false && button.props.tabIndex === -1))
  assert.deepEqual(buttons.map(button => button.props.title), [
    describeRoleOption('需求拆解', 'optimize', 3000), describeRoleOption('代码开发', 'optimize', 3000),
  ])
  assert.ok(buttons.every(button => button.props.title.endsWith('：仅优化。') && !button.props.title.includes('发送前等待')))
  assert.ok(textOf(tree).includes('将按智能模式仅优化'))
  assert.equal(left.calls.optimize.length + left.calls.send.length, 0, 'expansion alone executes nothing')
  await release(left.ui)
  assert.equal(left.calls.optimize.length, 1, 'default left button keeps the optimized result for choice/review')
  assert.equal(left.calls.optimize[0].mode, 'manual')
  assert.equal(left.calls.optimize[0].groupId, 'smart', 'release on the trigger always means smart mode')
  assert.equal(left.calls.send.length, 0)
  assert.equal(picker(left.ui), undefined)
  left.ui.dispose()

  const right = makeUi(definition)
  await hold(right.ui, { button: 2, buttons: 2 })
  assert.ok(picker(right.ui))
  assert.equal(picker(right.ui).props['data-dsh-po-over-trigger'], 'true')
  const rightRoleTitles = modeButtons(right.ui.render()).map(button => button.props.title)
  assert.deepEqual(rightRoleTitles, [describeRoleOption('需求拆解', 'send', 3000), describeRoleOption('代码开发', 'send', 3000)])
  assert.ok(rightRoleTitles.every(title => title.includes('优化并发送，发送前等待 3 秒。')))
  assert.ok(textOf(right.ui.render()).includes('将按智能模式优化并发送，发送前等待 3 秒'))
  await release(right.ui, { button: 2, buttons: 0 })
  assert.equal(right.calls.optimize.length, 0)
  assert.equal(right.calls.send.length, 1, 'default right button auto-sends after optimization')
  assert.equal(right.calls.send[0].groupId, 'smart')
  right.ui.dispose()
})

test('release on a career button uses that career, with left/right mapping deciding manual review vs auto-send', async () => {
  const definition = await loadClientDefinition()
  const left = makeUi(definition)
  await hold(left.ui)
  pointer(left.ui, 'move', { ...center(0) })
  let tree = left.ui.render()
  assert.equal(picker(left.ui).props['data-dsh-po-selected-mode'], 'req')
  assert.deepEqual(modeButtons(tree).map(button => [button.props['data-dsh-po-mode-id'], button.props['aria-pressed'], button.props.className.includes('is-selected')]), [
    ['req', true, true], ['dev', false, false],
  ])
  assert.ok(textOf(tree).includes('已选中需求拆解，松开后仅优化'))
  assert.equal(modeButtons(tree)[0].props.title, '需求拆解：仅优化。')
  assert.equal(left.calls.optimize.length + left.calls.send.length, 0, 'highlight is not execution')
  await release(left.ui)
  assert.equal(left.calls.optimize.length, 1)
  assert.equal(left.calls.optimize[0].mode, 'manual')
  assert.equal(left.calls.optimize[0].groupId, 'req')
  assert.equal(left.calls.send.length, 0)
  assert.equal(picker(left.ui), undefined)
  left.ui.dispose()

  const right = makeUi(definition)
  await hold(right.ui, { button: 2, buttons: 2 })
  pointer(right.ui, 'move', { buttons: 2, ...center(1) })
  assert.equal(picker(right.ui).props['data-dsh-po-selected-mode'], 'dev')
  assert.equal(modeButtons(right.ui.render())[1].props.title, '代码开发：优化并发送，发送前等待 3 秒。')
  assert.equal(right.calls.send.length, 0)
  await release(right.ui, { button: 2, buttons: 0 })
  assert.equal(right.calls.send.length, 1)
  assert.equal(right.calls.send[0].groupId, 'dev')
  assert.equal(right.calls.optimize.length, 0)
  right.ui.dispose()
})

test('independent left=send/right=optimize assigns actions without changing target selection or smart/role resolution', async () => {
  const definition = await loadClientDefinition()
  const left = makeUi(definition, '帮我写周报', { optimizeMouseLeftAction: 'send', optimizeMouseRightAction: 'optimize' })
  const leftTree = left.ui.render()
  const leftHint = describeOptimizeButton({ left: 'send', right: 'optimize' }, 3000)
  assert.equal(byAction(leftTree, 'optimize-gesture')[0].props.title, leftHint)
  assert.equal(byAction(leftTree, 'optimize-gesture')[0].props.title, '左键：优化并发送；右键：仅优化。发送前等待 3 秒。')
  await hold(left.ui)
  await release(left.ui)
  assert.equal(left.calls.send.length, 1)
  assert.equal(left.calls.send[0].groupId, 'smart')
  assert.equal(left.calls.optimize.length, 0)
  left.ui.dispose()

  const leftCareer = makeUi(definition, '帮我写周报', { optimizeMouseLeftAction: 'send', optimizeMouseRightAction: 'optimize' })
  await hold(leftCareer.ui)
  pointer(leftCareer.ui, 'move', { ...center(0) })
  assert.deepEqual(modeButtons(leftCareer.ui.render()).map(button => button.props.title), [
    describeRoleOption('需求拆解', 'send', 3000), describeRoleOption('代码开发', 'send', 3000),
  ], 'role option tooltips follow the sending left button and state its wait')
  await release(leftCareer.ui)
  assert.equal(leftCareer.calls.send.length, 1)
  assert.equal(leftCareer.calls.send[0].groupId, 'req')
  leftCareer.ui.dispose()

  const right = makeUi(definition, '帮我写周报', { optimizeMouseLeftAction: 'send', optimizeMouseRightAction: 'optimize' })
  await hold(right.ui, { button: 2, buttons: 2 })
  assert.ok(picker(right.ui), 'right button still opens the same career fan')
  await release(right.ui, { button: 2, buttons: 0 })
  assert.equal(right.calls.optimize.length, 1)
  assert.equal(right.calls.optimize[0].mode, 'manual')
  assert.equal(right.calls.optimize[0].groupId, 'smart')
  assert.equal(right.calls.send.length, 0)
  right.ui.dispose()
})

test('highlight follows pointer among multiple career buttons; position at release alone decides the outcome', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition)
  await hold(ui)
  for (const index of [0, 1, 0]) {
    pointer(ui, 'move', { ...center(index) })
    assert.equal(picker(ui).props['data-dsh-po-selected-mode'], ['req', 'dev'][index])
  }
  pointer(ui, 'move', START)
  assert.equal(picker(ui).props['data-dsh-po-selected-mode'], '')
  assert.equal(picker(ui).props['data-dsh-po-over-trigger'], 'true')
  pointer(ui, 'move', { ...center(1) })
  pointer(ui, 'move', START)
  await release(ui)
  assert.equal(calls.optimize.length, 1)
  assert.equal(calls.optimize[0].groupId, 'smart', 'returning to the trigger commits smart, not the previously hovered career')
  assert.equal(calls.send.length, 0)
  ui.dispose()
})

test('release anywhere outside the trigger and every career button cancels: gaps, below the fan, or past its edge trigger nothing and swallows click', async () => {
  const definition = await loadClientDefinition()
  for (const move of [{ x: 1394, y: 874 }, { x: 1394, y: 950 }, { x: 1200, y: 820 }]) {
    const { ui, calls } = makeUi(definition)
    await hold(ui)
    pointer(ui, 'move', move)
    const target = picker(ui)
    assert.equal(target.props['data-dsh-po-selected-mode'], '')
    assert.equal(target.props['data-dsh-po-over-trigger'], 'false')
    assert.ok(textOf(ui.render()).includes('松开将取消'))
    await release(ui)
    assert.equal(calls.optimize.length + calls.send.length, 0, `release at ${move.x},${move.y} cancels`)
    assert.equal(calls.setDraft.length, 0)
    ui.dispose()
  }
})

test('leaving after hovering a career button is not latched: releasing outside cancels, while still holding and returning to a target selects it', async () => {
  const definition = await loadClientDefinition()
  const cancel = makeUi(definition)
  await hold(cancel.ui)
  pointer(cancel.ui, 'move', { ...center(0) })
  assert.equal(picker(cancel.ui).props['data-dsh-po-selected-mode'], 'req')
  pointer(cancel.ui, 'move', { x: 1200, y: 820 })
  assert.equal(picker(cancel.ui).props['data-dsh-po-selected-mode'], '')
  await release(cancel.ui)
  assert.equal(cancel.calls.optimize.length + cancel.calls.send.length, 0)
  cancel.ui.dispose()

  const back = makeUi(definition)
  await hold(back.ui)
  pointer(back.ui, 'move', { x: 1200, y: 820 })
  pointer(back.ui, 'move', { ...center(1) })
  assert.equal(picker(back.ui).props['data-dsh-po-selected-mode'], 'dev')
  await release(back.ui)
  assert.equal(back.calls.optimize.length, 1)
  assert.equal(back.calls.optimize[0].groupId, 'dev')
  back.ui.dispose()
})

test('pointercancel cancels without action and swallows the click; a following fresh hold still works', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition)
  await hold(ui)
  pointer(ui, 'move', { ...center(1) })
  pointer(ui, 'cancel')
  pointer(ui, 'click')
  assert.equal(calls.optimize.length + calls.send.length, 0)
  assert.equal(picker(ui), undefined)
  assert.equal(gesture(ui), 'idle')
  await wait(10)
  await hold(ui)
  await release(ui)
  assert.equal(calls.optimize.length, 1, 'after cancellation a fresh deliberate hold is usable')
  assert.equal(calls.optimize[0].groupId, 'smart')
  ui.dispose()
})

test('right mouse context menu is always suppressed, including while holding and after release', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition)
  let prevented = 0
  let stopped = 0
  pointer(ui, 'contextmenu', { button: 2, preventDefault() { prevented += 1 }, stopPropagation() { stopped += 1 } })
  assert.deepEqual([prevented, stopped], [1, 1])
  await hold(ui, { button: 2, buttons: 2 })
  pointer(ui, 'contextmenu', { button: 2, preventDefault() { prevented += 1 }, stopPropagation() { stopped += 1 } })
  await release(ui, { button: 2, buttons: 0 })
  assert.deepEqual([prevented, stopped], [2, 2])
  assert.equal(calls.send.length, 1)
  ui.dispose()
})

function contextMenuOn(target = 'input') {
  const event = {
    type: 'contextmenu', target: { tagName: target.toUpperCase() }, defaultPrevented: false,
    propagationStopped: false, immediateStopped: false,
    preventDefault() { this.defaultPrevented = true },
    stopPropagation() { this.propagationStopped = true },
    stopImmediatePropagation() { this.immediateStopped = true },
  }
  dispatchWindowEvent('contextmenu', event)
  return event
}

function nativeRightPointerDownOn(target = 'input') {
  dispatchWindowEvent('pointerdown', { type: 'pointerdown', target: { tagName: target.toUpperCase() }, button: 2, pointerType: 'mouse', isTrusted: true })
}

test('normal right-click in the editor is untouched at rest and after a fresh pointerdown elsewhere', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition)
  ui.render()
  const atRest = contextMenuOn('input')
  assert.equal(atRest.defaultPrevented, false, 'no plugin gesture owns a normal input contextmenu')
  assert.equal(atRest.propagationStopped, false)
  assert.equal(atRest.immediateStopped, false)
  nativeRightPointerDownOn('input')
  const fresh = contextMenuOn('input')
  assert.equal(fresh.defaultPrevented, false, 'a fresh right pointerdown clears only gestures that belong to the optimize button')
  assert.equal(fresh.propagationStopped, false)
  assert.equal(calls.optimize.length + calls.send.length, 0)
  ui.dispose()
})

test('right-button gesture released over the editor cancels without optimize/send and suppresses the native input contextmenu before it reaches the editor', async () => {
  const definition = await loadClientDefinition()
  for (const heldLong of [false, true]) {
    const { ui, calls } = makeUi(definition)
    await ui.render()
    pointer(ui, 'down', { button: 2, buttons: 2 })
    if (heldLong) {
      await wait(HOLD_TO_REVEAL_MS + 45)
      pointer(ui, 'move', { button: 2, buttons: 2, x: 700, y: 820 })
      assert.ok(picker(ui), 'fan is open while the right button is held over non-button input space')
      assert.equal(picker(ui).props['data-dsh-po-over-trigger'], 'false')
      assert.equal(picker(ui).props['data-dsh-po-selected-mode'], '')
    } else {
      // Pointer capture keeps the later pointerup on the optimize button; the
      // move is what records the release point inside the editor.
      pointer(ui, 'move', { button: 2, buttons: 2, x: 700, y: 820 })
    }
    // Pointer capture keeps pointerup on the optimize button although the release point is inside the editor.
    pointer(ui, 'up', { button: 2, buttons: 0 })
    const menu = contextMenuOn('input')
    assert.equal(menu.defaultPrevented, true, `native editor contextmenu is cancelled (heldLong=${heldLong})`)
    assert.equal(menu.propagationStopped, true, 'editor contextmenu handlers do not receive the gesture-owned event')
    assert.equal(menu.immediateStopped, true)
    assert.equal(calls.optimize.length + calls.send.length, 0, 'release outside every valid target cancels, no optimize or send')
    assert.equal(calls.setDraft.length, 0)
    assert.equal(gesture(ui), 'idle')
    assert.equal(picker(ui), undefined)
    ui.dispose()
  }
})

test('contextmenu suppression is scoped: a fresh right-click in the editor after the gesture or after its short guard window works normally', async () => {
  const definition = await loadClientDefinition()
  const immediate = makeUi(definition)
  await immediate.ui.render()
  await hold(immediate.ui, { button: 2, buttons: 2 })
  pointer(immediate.ui, 'move', { button: 2, buttons: 2, x: 700, y: 820 })
  pointer(immediate.ui, 'up', { button: 2, buttons: 0 })
  assert.equal(contextMenuOn('input').defaultPrevented, true, 'the release-generated menu belongs to the cancelled gesture')
  nativeRightPointerDownOn('input')
  const fresh = contextMenuOn('input')
  assert.equal(fresh.defaultPrevented, false, 'the very next deliberate right click is already allowed again')
  assert.equal(fresh.propagationStopped, false)
  immediate.ui.dispose()

  const later = makeUi(definition)
  await later.ui.render()
  pointer(later.ui, 'down', { button: 2, buttons: 2 })
  pointer(later.ui, 'up', { button: 2, buttons: 0 })
  assert.equal(contextMenuOn('input').defaultPrevented, true, 'a short right press on the optimize button also owns its released menu')
  await wait(220)
  const allowed = contextMenuOn('input')
  assert.equal(allowed.defaultPrevented, false, 'guard timer expires and never suppresses later editor menus')
  assert.equal(allowed.propagationStopped, false)
  later.ui.dispose()
})

test('right-button gesture that executes on the trigger still suppresses its release contextmenu and calls the mapped send exactly once', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition)
  await hold(ui, { button: 2, buttons: 2 })
  await release(ui, { button: 2, buttons: 0 })
  assert.equal(calls.send.length, 1)
  assert.equal(calls.optimize.length, 0)
  const menu = contextMenuOn('button')
  assert.equal(menu.defaultPrevented, true)
  assert.equal(menu.propagationStopped, true)
  ui.dispose()
})

test('both sides off renders no optimizer button at all in the editor toolbar', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition, '原文', { optimizeMouseLeftAction: 'off', optimizeMouseRightAction: 'off' })
  const tree = ui.render()
  assert.equal(byAction(tree, 'optimize-gesture').length, 0)
  assert.equal(findAll(tree, node => node.type === 'button').length, 0)
  assert.equal(picker(ui), undefined)
  assert.equal(calls.optimize.length + calls.send.length, 0)
  ui.dispose()
})

test('right=off ignores right completely while left=optimize still selects smart or a role for optimize-only', async () => {
  const definition = await loadClientDefinition()
  const ignored = makeUi(definition, '原文', { optimizeMouseLeftAction: 'optimize', optimizeMouseRightAction: 'off' })
  const ignoredHint = describeOptimizeButton({ left: 'optimize', right: 'off' }, 3000)
  assert.equal(byAction(ignored.ui.render(), 'optimize-gesture')[0].props.title, ignoredHint)
  assert.equal(ignoredHint, '左键：仅优化；右键：关闭。')
  assert.equal(ignoredHint.includes('发送前等待'), false, 'no wait wording when the only active side cannot send')
  pointer(ignored.ui, 'down', { button: 2, buttons: 2 })
  await wait(HOLD_TO_REVEAL_MS + 45)
  assert.equal(gesture(ignored.ui), 'idle')
  assert.equal(picker(ignored.ui), undefined, 'right button never opens the role buttons in left-only mode')
  pointer(ignored.ui, 'up', { button: 2, buttons: 0 })
  pointer(ignored.ui, 'click', { button: 2 })
  assert.equal(ignored.calls.optimize.length + ignored.calls.send.length, 0, 'right button has no effect')
  ignored.ui.dispose()

  const left = makeUi(definition, '原文', { optimizeMouseLeftAction: 'optimize', optimizeMouseRightAction: 'off' })
  await hold(left.ui, { button: 0, buttons: 1 })
  pointer(left.ui, 'move', { ...center(0) })
  await release(left.ui)
  assert.equal(left.calls.optimize.length, 1)
  assert.equal(left.calls.optimize[0].mode, 'manual')
  assert.equal(left.calls.optimize[0].groupId, 'req')
  assert.equal(left.calls.send.length, 0, 'no control in this strategy may auto-send')
  left.ui.dispose()
})

test('independent actions allow both buttons to send, both to optimize-only, or right-only operation outside any preset', async () => {
  const definition = await loadClientDefinition()
  const bothSend = makeUi(definition, '原文', { optimizeMouseLeftAction: 'send', optimizeMouseRightAction: 'send' })
  await hold(bothSend.ui, { button: 0, buttons: 1 })
  await release(bothSend.ui)
  assert.equal(bothSend.calls.send.length, 1)
  await hold(bothSend.ui, { button: 2, buttons: 2 })
  await release(bothSend.ui, { button: 2, buttons: 0 })
  assert.equal(bothSend.calls.send.length, 2, 'both sides can independently use optimize-and-send')
  assert.equal(bothSend.calls.optimize.length, 0)
  bothSend.ui.dispose()

  const bothOptimize = makeUi(definition, '原文', { optimizeMouseLeftAction: 'optimize', optimizeMouseRightAction: 'optimize' })
  await hold(bothOptimize.ui, { button: 2, buttons: 2 })
  assert.ok(modeButtons(bothOptimize.ui.render()).every(button => button.props.title.endsWith('：仅优化。') && !button.props.title.includes('发送前等待')))
  pointer(bothOptimize.ui, 'move', { buttons: 2, ...center(0) })
  await release(bothOptimize.ui, { button: 2, buttons: 0 })
  assert.equal(bothOptimize.calls.optimize.length, 1)
  assert.equal(bothOptimize.calls.optimize[0].mode, 'manual')
  assert.equal(bothOptimize.calls.optimize[0].groupId, 'req')
  assert.equal(bothOptimize.calls.send.length, 0, 'both sides can independently optimize without sending')
  bothOptimize.ui.dispose()

  const rightOnly = makeUi(definition, '原文', { optimizeMouseLeftAction: 'off', optimizeMouseRightAction: 'send' })
  const rightOnlyTree = rightOnly.ui.render()
  const rightOnlyHint = describeOptimizeButton({ left: 'off', right: 'send' }, 3000)
  assert.equal(byAction(rightOnlyTree, 'optimize-gesture')[0].props.title, rightOnlyHint)
  assert.equal(rightOnlyHint, '左键：关闭；右键：优化并发送。发送前等待 3 秒。')
  assert.ok(textOf(rightOnlyTree).includes(rightOnlyHint))
  pointer(rightOnly.ui, 'down', { button: 0, buttons: 1 })
  await wait(HOLD_TO_REVEAL_MS + 45)
  assert.equal(picker(rightOnly.ui), undefined, 'disabled left button has no effect even when right is active')
  pointer(rightOnly.ui, 'up', { button: 0, buttons: 0 })
  await hold(rightOnly.ui, { button: 2, buttons: 2 })
  await release(rightOnly.ui, { button: 2, buttons: 0 })
  assert.equal(rightOnly.calls.send.length, 1)
  assert.equal(rightOnly.calls.send[0].groupId, 'smart')
  rightOnly.ui.dispose()
})

test('legacy preset id and older swapped boolean still migrate when no explicit independent fields were saved', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition, '原文', { optimizeMouseButtonsSwapped: true })
  const legacyHint = describeOptimizeButton({ left: 'send', right: 'optimize' }, 3000)
  assert.equal(byAction(ui.render(), 'optimize-gesture')[0].props.title, legacyHint)
  assert.equal(legacyHint, '左键：优化并发送；右键：仅优化。发送前等待 3 秒。')
  await hold(ui, { button: 0, buttons: 1 })
  await release(ui)
  assert.equal(calls.send.length, 1)
  assert.equal(calls.send[0].groupId, 'smart')
  assert.equal(calls.optimize.length, 0)
  ui.dispose()
})

test('fan stays absolute relative to the positioned toolbar and accounts for composer-seat origin, while hit testing uses viewport coordinates', async () => {
  const definition = await loadClientDefinition()
  const { ui, calls } = makeUi(definition)
  const hostBox = { left: 1200, top: 850, width: 500, height: 28, right: 1700, bottom: 878 }
  await hold(ui, { parentBox: hostBox })
  const group = picker(ui)
  assert.equal(group.props.style.left, `${fan.left - hostBox.left}px`)
  assert.equal(group.props.style.top, `${fan.top - hostBox.top}px`)
  pointer(ui, 'move', { ...center(0) })
  assert.equal(picker(ui).props['data-dsh-po-selected-mode'], 'req')
  await release(ui)
  assert.equal(calls.optimize.length, 1)
  assert.equal(calls.optimize[0].groupId, 'req')
  ui.dispose()
})
