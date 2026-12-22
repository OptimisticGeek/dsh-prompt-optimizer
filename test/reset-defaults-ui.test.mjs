import test from 'node:test'
import assert from 'node:assert/strict'
import {
  byAction, bySection, findAll, flush, loadClientDefinition, mountSettings, oneByAction, textOf,
} from './helpers/settings-harness.mjs'

const customValue = () => ({
  optimizeBeforeSend: true,
  systemPrompt: '自定义通用规则',
  expertPrompt: '自定义专家角色',
  groupsJson: JSON.stringify([{ id: 'mine', label: '我的场景', description: '', triggers: ['需要'], prompt: '自定义场景要求' }]),
  selectedGroupId: 'mine',
})

const feedback = tree => findAll(tree, node => node.props?.['data-dsh-po-reset-feedback'] !== undefined)[0]

test('settings exposes one quiet restore-defaults command beside the single save, not a separate reset card or per-editor resets', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: customValue() })
  const tree = ui.render()
  const buttons = byAction(tree, 'restore-defaults')
  assert.equal(buttons.length, 1)
  assert.equal(textOf(buttons[0]), '恢复默认设置…')
  assert.equal(buttons[0].props['aria-expanded'], false)
  assert.equal(buttons[0].props.disabled, false)
  assert.equal(bySection(tree, 'restore-defaults'), undefined)
  assert.equal(findAll(tree, node => node.type === 'button' && node.props.className?.includes('is-warning')).length, 0, 'the old filled warning button is gone')
  for (const removed of ['reset-prompt', 'restore-groups', 'save-prompt', 'save-expert-prompt', 'save-group']) {
    assert.equal(byAction(tree, removed).length, 0, `${removed} is not a separate save/reset path`)
  }
  assert.equal(byAction(tree, 'save-settings').length, 1)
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
  for (const phrase of ['恢复默认设置？', '通用改写规则', '提示词专家角色', '场景', '自定义场景', '「智能场景」', '尚未保存的修改也会丢失', '无法撤销', '自动优化开关不受影响', '取消', '确认恢复默认']) {
    assert.ok(copy.includes(phrase), 'dialog explains: ' + phrase)
  }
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

test('confirming restores both prompts, the built-in scene catalogue and smart selection together while keeping auto-optimize and discarding drafts', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: customValue() })
  let tree = ui.render()
  // Leave unsaved staged edits in two controls to prove the confirmed reset drops them.
  oneByAction(tree, 'settings-auto').props.onClick()
  oneByAction(tree, 'toggle-standard').props.onClick()
  tree = ui.render()
  byAction(tree, 'restore-defaults')[0].props.onClick()
  tree = ui.render()
  byAction(tree, 'confirm-restore-defaults')[0].props.onClick()
  await flush()
  tree = ui.render()

  assert.deepEqual(ui.setCalls, [['systemPrompt', ''], ['groupsJson', ''], ['expertPrompt', ''], ['iterationProfilesJson', ''], ['iterationProfileId', ''], ['autoIterateWithoutAsking', false]], 'one confirmed command clears prompt/scene overrides and restores iteration defaults with DND off')
  assert.deepEqual(ui.groupCalls, ['smart'])
  assert.equal(ui.snapshot.value.systemPrompt, '')
  assert.equal(ui.snapshot.value.expertPrompt, '')
  assert.equal(ui.snapshot.value.groupsJson, '')
  assert.equal(ui.snapshot.value.selectedGroupId, 'smart')
  assert.equal(ui.snapshot.value.optimizeBeforeSend, true, 'restore defaults never changes the auto-optimize switch')
  assert.equal(oneByAction(tree, 'settings-auto').props['aria-checked'], true, 'the unsaved staged switch was discarded with the reset')
  assert.equal(bySection(tree, 'standard').props.className.includes('is-open'), false)
  assert.equal(findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults').length, 0)
  assert.equal(oneByAction(tree, 'restore-defaults').props['aria-expanded'], false)
  const status = feedback(tree)
  assert.equal(status.props['data-dsh-po-reset-feedback'], 'success')
  assert.match(textOf(status), /已恢复默认设置.*自动优化开关保持不变/)
  assert.equal(byAction(tree, 'save-settings')[0].props.disabled, true)
  assert.equal(oneByAction(tree, 'restore-defaults').props.disabled, false)
  ui.dispose()
})

test('partial or rejected restore stays open, names what failed and never claims success', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, {
    status: 'ready', writable: true, revision: 1, value: customValue(),
  }, {
    behavior: {
      setImpl: async (field, value, snapshot) => {
        if (field === 'systemPrompt') return false
        snapshot.value[field] = value
        snapshot.revision += 1
        return true
      },
    },
  })
  let tree = ui.render()
  byAction(tree, 'restore-defaults')[0].props.onClick()
  tree = ui.render()
  byAction(tree, 'confirm-restore-defaults')[0].props.onClick()
  await flush()
  tree = ui.render()
  assert.deepEqual(ui.setCalls, [['systemPrompt', ''], ['groupsJson', ''], ['expertPrompt', ''], ['iterationProfilesJson', ''], ['iterationProfileId', ''], ['autoIterateWithoutAsking', false]], 'all parts are attempted as one operation')
  assert.equal(ui.groupCalls.includes('smart'), true)
  assert.ok(findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults')[0], 'confirmation stays open for retry')
  const status = feedback(tree)
  assert.equal(status.props['data-dsh-po-reset-feedback'], 'error')
  assert.match(textOf(status), /未能恢复/)
  assert.ok(textOf(status).includes('通用改写规则'))
  assert.equal(textOf(tree).includes('已恢复默认设置'), false)
  assert.equal(byAction(tree, 'confirm-restore-defaults')[0].props.disabled, false)
  ui.dispose()
})

test('restored content with a failed selection change is reported instead of being shown as fully reset', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: customValue() }, {
    controller: { async setGroup() { throw new Error('denied') } },
  })
  let tree = ui.render()
  byAction(tree, 'restore-defaults')[0].props.onClick()
  tree = ui.render()
  byAction(tree, 'confirm-restore-defaults')[0].props.onClick()
  await flush()
  tree = ui.render()
  assert.equal(ui.snapshot.value.systemPrompt, '')
  assert.equal(ui.snapshot.value.groupsJson, '')
  assert.equal(ui.snapshot.value.expertPrompt, '')
  assert.equal(findAll(tree, node => node.props?.['data-dsh-po-confirm'] === 'restore-defaults').length, 0)
  const status = feedback(tree)
  assert.equal(status.props['data-dsh-po-reset-feedback'], 'error')
  assert.match(textOf(status), /默认场景未能切回「智能场景」/)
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
