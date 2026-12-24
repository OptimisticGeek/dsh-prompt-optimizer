import test from 'node:test'
import assert from 'node:assert/strict'
import {
  byAction, byField, bySection, findAll, flush, loadClientDefinition, mountSettings, oneByAction, textOf,
} from './helpers/settings-harness.mjs'

// Saved legacy values from the withdrawn workflow remain parseable and are cleared by a full restore.
const customIterationProfiles = JSON.stringify([{ id: 'custom-one', name: '自定义档位', casesMax: 2, runsPerCase: 1, maxIterations: 1 }])

const customValue = () => ({
  optimizeBeforeSend: true,
  optimizeMouseButtonsSwapped: false,
  optimizeMouseStrategy: 'disabled',
  optimizeMouseLeftAction: 'send',
  optimizeMouseRightAction: 'off',
  optimizeSendDelayMs: 4500,
  preSendOptimize: true,
  reasoningEffort: 'high',
  modelSource: 'primary',
  systemPrompt: '自定义通用规则',
  expertPrompt: '自定义专家角色',
  groupsJson: JSON.stringify([{ id: 'mine', label: '我的职业', description: '自定义功能说明', prompt: '自定义职业要求', enabled: true }]),
  historyConfigJson: JSON.stringify({ maxRounds: 4, agentTailChars: 180 }),
  iterationProfilesJson: customIterationProfiles,
  iterationProfileId: 'custom-one',
  autoIterateWithoutAsking: true,
  selectedGroupId: 'mine',
})

const feedback = tree => findAll(tree, node => node.props?.['data-dsh-po-reset-feedback'] !== undefined)[0]

const EXPECTED_DEFAULT_OPS = [
  { op: 'set', path: ['optimizeBeforeSend'], value: false },
  { op: 'set', path: ['optimizeMouseButtonsSwapped'], value: false },
  { op: 'set', path: ['optimizeMouseStrategy'], value: '' },
  { op: 'set', path: ['optimizeMouseLeftAction'], value: 'optimize' },
  { op: 'set', path: ['optimizeMouseRightAction'], value: 'send' },
  { op: 'set', path: ['optimizeSendDelayMs'], value: 3000 },
  { op: 'set', path: ['preSendOptimize'], value: false },
  { op: 'set', path: ['modelSource'], value: 'auxiliary' },
  { op: 'set', path: ['reasoningEffort'], value: 'low' },
  { op: 'set', path: ['selectedGroupId'], value: 'smart' },
  { op: 'set', path: ['systemPrompt'], value: '' },
  { op: 'set', path: ['groupsJson'], value: '' },
  { op: 'set', path: ['historyConfigJson'], value: '' },
  { op: 'set', path: ['expertPrompt'], value: '' },
  { op: 'set', path: ['iterationProfilesJson'], value: '' },
  { op: 'set', path: ['iterationProfileId'], value: '' },
  { op: 'set', path: ['autoIterateWithoutAsking'], value: false },
]

test('settings exposes one footer restore-defaults command and no per-feature restore buttons', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: customValue() })
  let tree = ui.render()
  const buttons = byAction(tree, 'restore-defaults')
  assert.equal(buttons.length, 1)
  assert.equal(textOf(buttons[0]), '恢复默认设置…')
  assert.equal(buttons[0].props['aria-expanded'], false)
  assert.equal(buttons[0].props.disabled, false)
  for (const removed of ['reset-prompt', 'restore-groups', 'reset-iteration-profiles', 'restore-history', 'save-prompt', 'save-expert-prompt', 'save-group']) {
    assert.equal(byAction(tree, removed).length, 0, `${removed} is not a separate feature reset/save path`)
  }
  for (const toggle of ['toggle-standard', 'toggle-history', 'toggle-scenes', 'toggle-expert-prompt', 'toggle-preview']) {
    oneByAction(tree, toggle).props.onClick()
  }
  tree = ui.render()
  assert.equal(byAction(tree, 'restore-defaults').length, 1, 'opening every editor still exposes only the single global reset')
  assert.equal(textOf(tree).includes('恢复内置档位'), false, 'no per-feature iteration reset button exists')
  assert.equal(textOf(tree).includes('迭代评测设置'), false, 'the withdrawn iteration editor is not reopened')
  assert.equal(byAction(tree, 'save-settings').length, 1, 'all sections still share one save')
  ui.dispose()
})

test('restore defaults first opens an explanatory confirmation; cancel and Escape write nothing', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: customValue() })
  let tree = ui.render()
  byAction(tree, 'restore-defaults')[0].props.onClick()
  tree = ui.render()
  assert.equal(ui.setCalls.length + ui.mutateCalls.length + ui.groupCalls.length, 0, 'opening the dialog performs no write')
  const dialog = findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults')[0]
  assert.ok(dialog)
  assert.equal(dialog.props.role, 'alertdialog')
  assert.equal(dialog.props['aria-modal'], 'false')
  const copy = textOf(dialog)
  for (const phrase of [
    '恢复插件的全部默认设置？', '全局配置', '清除旧版自动优化偏好', '旧版模型/档位设置', '统一跟随 DSH 设置', '把左键动作恢复为「仅优化」、右键动作恢复为「优化并发送」', '「发送前等待」恢复为 3000 毫秒', '兼容的默认改写角色', '「智能匹配」', '改写规则', '历史消息参数', '改写角色',
    '角色与工作规则', '尚未保存的修改也会丢失', '无法撤销', '取消', '确认恢复全部默认',
  ]) assert.ok(copy.includes(phrase), 'dialog explains: ' + phrase)
  for (const retired of ['迭代评测设置', '默认迭代档位', '档位参数', '免打扰']) assert.equal(copy.includes(retired), false, 'dialog no longer offers withdrawn workflow settings: ' + retired)
  assert.equal(oneByAction(tree, 'restore-defaults').props['aria-expanded'], true)
  assert.equal(byAction(tree, 'confirm-restore-defaults')[0].props.disabled, false)

  byAction(tree, 'cancel-restore-defaults')[0].props.onClick()
  tree = ui.render()
  assert.equal(findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults').length, 0)
  assert.equal(ui.setCalls.length + ui.mutateCalls.length + ui.groupCalls.length, 0)

  byAction(tree, 'restore-defaults')[0].props.onClick()
  const opened = ui.render()
  const reopened = findAll(opened, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults')[0]
  reopened.props.onKeyDown({ key: 'Escape', preventDefault() {} })
  tree = ui.render()
  assert.equal(findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults').length, 0)
  assert.equal(ui.setCalls.length + ui.mutateCalls.length + ui.groupCalls.length, 0)
  ui.dispose()
})

test('confirming atomically restores active fields plus retired workflow fields to defaults and discards unsaved drafts', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 7, value: customValue() })
  let tree = ui.render()
  // Open an editor and stage an unsaved prompt edit that the reset must discard.
  oneByAction(tree, 'toggle-standard').props.onClick()
  tree = ui.render()
  byField(tree, 'systemPrompt').props.onChange({ target: { value: '尚未保存的草稿' } })
  tree = ui.render()
  assert.equal(oneByAction(tree, 'save-settings').props.disabled, false)
  tree = ui.render()
  byAction(tree, 'restore-defaults')[0].props.onClick()
  tree = ui.render()
  byAction(tree, 'confirm-restore-defaults')[0].props.onClick()
  await flush()
  tree = ui.render()

  assert.deepEqual(ui.mutateCalls, [{ ops: EXPECTED_DEFAULT_OPS, revision: 7 }], 'one atomic mutation resets active fields and clears dormant legacy workflow values at the current revision')
  assert.deepEqual(ui.setCalls, [], 'reset does not use scattered per-field set calls')
  assert.deepEqual(ui.groupCalls, [], 'selectedGroupId is reset in the same atomic mutation')
  assert.equal(ui.snapshot.revision, 8, 'revision advances exactly once for the atomic reset')
  assert.deepEqual(ui.snapshot.value, {
    optimizeBeforeSend: false,
    optimizeMouseButtonsSwapped: false,
    optimizeMouseStrategy: '',
    optimizeMouseLeftAction: 'optimize',
    optimizeMouseRightAction: 'send',
    optimizeSendDelayMs: 3000,
    preSendOptimize: false,
    reasoningEffort: 'low',
    modelSource: 'auxiliary',
    systemPrompt: '',
    expertPrompt: '',
    groupsJson: '',
    historyConfigJson: '',
    iterationProfilesJson: '',
    iterationProfileId: '',
    autoIterateWithoutAsking: false,
    selectedGroupId: 'smart',
  })
  assert.equal(byAction(tree, 'confirm-restore-defaults').length, 0)
  assert.equal(oneByAction(tree, 'restore-defaults').props['aria-expanded'], false)
  assert.equal(bySection(tree, 'standard').props.className.includes('is-open'), false, 'open editor resets with the restored draft')
  const status = feedback(tree)
  assert.equal(status.props['data-dsh-po-reset-feedback'], 'success')
  const restoredCopy = textOf(status)
  assert.equal(restoredCopy, '已恢复默认设置。', 'success feedback stays concise; the explanatory detail lives in the on-demand confirmation')
  assert.equal(/迭代评测设置|免打扰|默认迭代档位|档位参数/.test(restoredCopy), false, 'restore feedback no longer advertises withdrawn workflow settings')
  assert.equal(byAction(tree, 'save-settings')[0].props.disabled, true)
  assert.equal(oneByAction(tree, 'restore-defaults').props.disabled, false)
  ui.dispose()
})

test('a rejected atomic restore keeps dialog open, makes no partial changes and never claims success', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: customValue() }, {
    behavior: { mutateImpl: async () => false },
  })
  let tree = ui.render()
  byAction(tree, 'restore-defaults')[0].props.onClick()
  tree = ui.render()
  byAction(tree, 'confirm-restore-defaults')[0].props.onClick()
  await flush()
  tree = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.deepEqual(ui.mutateCalls[0].ops, EXPECTED_DEFAULT_OPS)
  assert.deepEqual(ui.setCalls, [])
  assert.deepEqual(ui.snapshot.value, customValue(), 'rejected atomic write changes nothing')
  assert.ok(findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults')[0], 'confirmation stays open for retry')
  const status = feedback(tree)
  assert.equal(status.props['data-dsh-po-reset-feedback'], 'error')
  assert.match(textOf(status), /恢复默认设置失败.*全局配置未确认恢复/)
  assert.equal(textOf(tree).includes('已恢复默认设置'), false)
  assert.equal(byAction(tree, 'confirm-restore-defaults')[0].props.disabled, false)
  ui.dispose()
})

test('a thrown atomic restore reports the failure without claiming defaults were restored', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: customValue() }, {
    behavior: { mutateImpl: async () => { throw new Error('connection lost') } },
  })
  let tree = ui.render()
  byAction(tree, 'restore-defaults')[0].props.onClick()
  tree = ui.render()
  byAction(tree, 'confirm-restore-defaults')[0].props.onClick()
  await flush()
  tree = ui.render()
  assert.deepEqual(ui.snapshot.value, customValue())
  const status = feedback(tree)
  assert.equal(status.props['data-dsh-po-reset-feedback'], 'error')
  assert.match(textOf(status), /恢复默认设置失败.*全局配置未确认恢复.*connection lost/)
  assert.ok(findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults')[0])
  assert.equal(textOf(tree).includes('已恢复默认设置'), false)
  ui.dispose()
})

test('non-writable settings disable opening global reset and restoring', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: false, revision: 1, value: customValue() })
  const tree = ui.render()
  assert.equal(byAction(tree, 'restore-defaults')[0].props.disabled, true)
  byAction(tree, 'restore-defaults')[0].props.onClick()
  assert.equal(findAll(ui.render(), node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults').length, 0)
  assert.equal(ui.setCalls.length + ui.mutateCalls.length + ui.groupCalls.length, 0)
  ui.dispose()
})
