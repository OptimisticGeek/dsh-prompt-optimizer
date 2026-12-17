import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

async function loadDefinition() {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  let definition
  vm.runInNewContext(source, { window: { __ModuleLoader__: { load(value) { definition = value } } } }, { filename: 'client.js' })
  return definition
}

function mountSettings(definition, snapshot, { setImpl, controller = {} } = {}) {
  const state = []
  const refs = []
  let cursor = 0
  let refCursor = 0
  const calls = []
  const groupCalls = []
  const form = {
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
    set: async (key, value) => { calls.push([key, value]); if (setImpl) return setImpl(key, value); snapshot.value[key] = value; snapshot.revision += 1; return true },
  }
  const ctrl = { ...controller, setGroup: async (id) => { groupCalls.push(id); snapshot.value.selectedGroupId = id } }
  const React = {
    Fragment: Symbol.for('react.fragment'),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useRef: (value) => { const index = refCursor++; if (!(index in refs)) refs[index] = { current: value }; return refs[index] },
    useState: (initial) => { const index = cursor++; if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial; return [state[index], (next) => { state[index] = typeof next === 'function' ? next(state[index]) : next }] },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useEffect: () => {},
  }
  const exported = definition.factory(() => React)
  const registrations = []
  exported.apply({ configForms: { get: () => form }, effect(fn) { fn() }, slots: { inject(_name, register) { register() }, register(_options, component) { registrations.push(component); return () => {} } } })
  const wrapper = registrations[2]({})
  const component = wrapper.type
  const render = () => { cursor = 0; refCursor = 0; return component({ ...wrapper.props, controller: ctrl, form }) }
  const tree = render()
  return { tree, render, calls, groupCalls, form, snapshot }
}

function findAll(node, predicate, out = []) {
  if (node == null || typeof node !== 'object') return out
  if (Array.isArray(node)) { for (const child of node) findAll(child, predicate, out); return out }
  if (predicate(node)) out.push(node)
  if (Array.isArray(node.children)) for (const child of node.children) findAll(child, predicate, out)
  return out
}
const byAction = (tree, name) => findAll(tree, node => node.props?.['data-dsh-po-action'] === name)[0]
const byConfirm = (tree, name) => findAll(tree, node => node.props?.['data-dsh-po-confirm'] === name)[0]
const byFeedback = (tree, kind) => findAll(tree, node => node.props?.[`data-dsh-po-${kind}`] !== undefined)[0]
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('settings exposes one global restore-defaults button, not separate base and scene reset actions', async () => {
  const definition = await loadDefinition()
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  for (const removed of ['data-dsh-po-action="reset-prompt"', 'data-dsh-po-action="restore-groups"']) assert.equal(source.includes(removed), false, removed + ' is removed')
  const snapshot = { status: 'ready', writable: true, revision: 1, value: { optimizeBeforeSend: false, systemPrompt: '自定义基础规则', groupsJson: JSON.stringify([{ id: 'mine', label: '我的场景', description: '', triggers: ['需要'], prompt: '自定义规则' }]), selectedGroupId: 'mine' } }
  const ui = mountSettings(definition, snapshot)
  const restoreButtons = findAll(ui.tree, node => node.type === 'button' && node.children?.includes?.('恢复默认'))
  assert.equal(restoreButtons.length, 1, 'exactly one visible 恢复默认 button')
  assert.equal(byAction(ui.tree, 'restore-defaults'), restoreButtons[0])
  const smartGroup = findAll(ui.tree, node => node.props?.['data-dsh-po-section'] === 'smart-preview')[0]
  assert.ok(smartGroup, 'smart-scene group renders')
  assert.equal(findAll(smartGroup, node => node.props?.['data-dsh-po-action'] === 'restore-defaults')[0], restoreButtons[0], 'the only reset button sits inside the smart-scene group')
  assert.equal(findAll(ui.tree, node => node.props?.['data-dsh-po-section'] === 'restore-defaults').length, 0, 'restore no longer owns a separate group')
  const classes = restoreButtons[0].props.className.split(/\s+/u)
  assert.ok(classes.includes('is-warning') && !classes.includes('is-danger') && !classes.includes('is-primary'), 'reset uses the muted warning tone, not error-danger or primary')
  assert.equal(byAction(ui.tree, 'restore-defaults').props.disabled, false)
  assert.equal(byAction(ui.tree, 'restore-defaults').props['aria-expanded'], false)
  assert.equal(byConfirm(ui.tree, 'restore-defaults'), undefined, 'confirmation dialog starts closed')
  assert.equal(byAction(ui.tree, 'reset-prompt'), undefined, 'base editor no longer has a separate reset button')
  assert.equal(byAction(ui.tree, 'restore-groups'), undefined, 'scene editor no longer has a separate restore button')
})

test('first click only opens confirmation; cancel makes no writes', async () => {
  const definition = await loadDefinition()
  const snapshot = { status: 'ready', writable: true, revision: 1, value: { optimizeBeforeSend: false, systemPrompt: '自定义基础规则', groupsJson: '[]', selectedGroupId: 'req' } }
  const ui = mountSettings(definition, snapshot)
  byAction(ui.tree, 'restore-defaults').props.onClick()
  const opened = ui.render()
  assert.equal(ui.calls.length, 0, 'opening confirmation does not mutate any setting')
  assert.ok(byConfirm(opened, 'restore-defaults'), 'confirmation dialog appears')
  const dialog = byConfirm(opened, 'restore-defaults')
  assert.equal(dialog.props.role, 'alertdialog')
  const text = JSON.stringify(dialog)
  for (const phrase of ['确认恢复默认？', '智能提示词', '自定义场景', '「智能场景」', '无法撤销', '取消']) assert.ok(text.includes(phrase), 'dialog explains: ' + phrase)
  assert.equal(byAction(opened, 'confirm-restore-defaults').props.disabled, false)
  assert.ok(byAction(opened, 'confirm-restore-defaults').props.className.split(/\s+/u).includes('is-warning'), 'confirm action uses the same warning tone')
  byAction(opened, 'cancel-restore-defaults').props.onClick()
  const closed = ui.render()
  assert.equal(byConfirm(closed, 'restore-defaults'), undefined)
  assert.equal(ui.calls.length, 0, 'cancel never writes systemPrompt or groupsJson')
  assert.equal(ui.groupCalls.length, 0)
})

test('confirming restores base prompt, scenes and smart selection together and reports success', async () => {
  const definition = await loadDefinition()
  const snapshot = { status: 'ready', writable: true, revision: 1, value: { optimizeBeforeSend: false, systemPrompt: '自定义基础规则', groupsJson: JSON.stringify([{ id: 'mine', label: '我的场景', description: '', triggers: ['需要'], prompt: '自定义规则' }]), selectedGroupId: 'mine' } }
  const ui = mountSettings(definition, snapshot)
  byAction(ui.tree, 'restore-defaults').props.onClick()
  const opened = ui.render()
  byAction(opened, 'confirm-restore-defaults').props.onClick()
  await tick()
  const done = ui.render()
  assert.deepEqual(ui.calls, [['systemPrompt', ''], ['groupsJson', '']], 'one confirmed operation clears both stored prompt settings')
  assert.deepEqual(ui.groupCalls, ['smart'], 'selection returns to the default smart mode')
  assert.equal(byConfirm(done, 'restore-defaults'), undefined, 'dialog closes after full success')
  assert.equal(byAction(done, 'restore-defaults').props['aria-expanded'], false)
  const feedback = byFeedback(done, 'reset-feedback')
  assert.equal(feedback.props['data-dsh-po-reset-feedback'], 'success')
  assert.ok(feedback.children.join('').includes('已恢复默认'))
  assert.equal(snapshot.value.systemPrompt, '')
  assert.equal(snapshot.value.groupsJson, '')
  assert.equal(snapshot.value.selectedGroupId, 'smart')
  const child = findAll(done, node => node.type?.name === 'PromptGroupsManager')[0]
  assert.equal(child.props.resetVersion, 1, 'children are told to discard custom draft state after reset')
  assert.equal(byAction(done, 'restore-defaults').props.disabled, false)
})

test('partial or rejected restore keeps confirmation visible with an error instead of claiming success', async () => {
  const definition = await loadDefinition()
  const snapshot = { status: 'ready', writable: true, revision: 1, value: { optimizeBeforeSend: false, systemPrompt: '自定义基础规则', groupsJson: '[]', selectedGroupId: 'dev' } }
  const ui = mountSettings(definition, snapshot, { setImpl: async (key, value) => { if (key === 'systemPrompt') return false; snapshot.value[key] = value; return true } })
  byAction(ui.tree, 'restore-defaults').props.onClick()
  const opened = ui.render()
  byAction(opened, 'confirm-restore-defaults').props.onClick()
  await tick()
  const after = ui.render()
  assert.deepEqual(ui.calls, [['systemPrompt', ''], ['groupsJson', '']], 'both parts are attempted and reported as one operation')
  assert.ok(byConfirm(after, 'restore-defaults'), 'confirmation stays open for retry')
  const feedback = byFeedback(after, 'reset-feedback')
  assert.equal(feedback.props['data-dsh-po-reset-feedback'], 'error')
  assert.ok(feedback.children.join('').includes('智能提示词') && feedback.children.join('').includes('未能恢复'))
  assert.equal(ui.groupCalls.includes('smart'), true, 'already-cleared scenes can still return selection to smart')
})

test('non-writable settings disable opening global reset', async () => {
  const definition = await loadDefinition()
  const snapshot = { status: 'ready', writable: false, revision: 1, value: { optimizeBeforeSend: false, systemPrompt: '', groupsJson: '', selectedGroupId: 'smart' } }
  const ui = mountSettings(definition, snapshot)
  assert.equal(byAction(ui.tree, 'restore-defaults').props.disabled, true)
  byAction(ui.tree, 'restore-defaults').props.onClick()
  assert.equal(byConfirm(ui.render(), 'restore-defaults'), undefined)
})
