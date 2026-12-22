import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SMART_PROMPT, SMART_GROUP_ID,
  buildOptimizationSystemPrompt, getBuiltinPromptGroups, isGroupEnabled,
  parsePromptGroups, resolveGroupSelection, resolveSelectedGroup,
  serializePromptGroups,
} from '../src/host/prompt-files.js'
import { currentOptimizationProfile } from '../index.js'
import { buildSmartPromptPreview } from '../src/client/smart-prompt-preview.js'
import { PromptOptimizerController } from '../src/client/controller.js'
import { checkSettingsDraft, createSettingsDraft } from '../src/client/settings-draft.js'
import {
  byAction, byField, findAll, flush, loadClientDefinition, mountSettings,
  mountToolbar, oneByAction, textOf,
} from './helpers/settings-harness.mjs'

function scene(id, label, enabled = true) {
  return {
    id, label, description: `${label}简介`, prompt: `${label}规则。`, enabled,
  }
}

const threeScenes = () => [scene('dev', '开发'), scene('qa', '测试', false), scene('ops', '运维')]
const groupsJsonOf = groups => JSON.stringify(groups)
const configWith = (value, groupsJson) => ({
  systemPrompt: { get: () => '' },
  groupsJson: { get: () => groupsJson },
  selectedGroupId: { get: () => value },
})

test('scene enable flag defaults to true for legacy records and survives parsing and serialization', () => {
  const [builtin] = getBuiltinPromptGroups()
  assert.equal(builtin.enabled, true)
  assert.equal(isGroupEnabled({}), true)
  assert.equal(isGroupEnabled({ enabled: false }), false)
  assert.ok(DEFAULT_PROMPT_GROUPS_JSON.includes('"enabled":true'))
  assert.equal(serializePromptGroups(getBuiltinPromptGroups()), '')
  assert.equal(serializePromptGroups(parsePromptGroups(DEFAULT_PROMPT_GROUPS_JSON)), '')

  const legacy = [{ id: 'legacy', label: '旧场景', description: '旧说明', triggers: ['旧触发'], prompt: '## 旧场景\n旧规则。' }]
  const withoutFlag = parsePromptGroups(groupsJsonOf(legacy))[0]
  assert.equal(withoutFlag.enabled, true, 'previously stored custom scenes remain enabled')
  assert.deepEqual(parsePromptGroups(serializePromptGroups([withoutFlag])), [withoutFlag])

  const mixed = parsePromptGroups(groupsJsonOf(threeScenes()))
  assert.deepEqual(mixed.map(group => [group.id, group.enabled]), [['dev', true], ['qa', false], ['ops', true]])
  assert.deepEqual(parsePromptGroups(serializePromptGroups(mixed)), mixed)
})

test('smart prompt injects only enabled scenes and an explicitly disabled choice falls back to smart', () => {
  const raw = threeScenes()
  const groups = parsePromptGroups(groupsJsonOf(raw))
  const smart = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups })
  assert.ok(smart.includes('### 开发'))
  assert.ok(smart.includes('### 运维'))
  assert.equal(smart.includes('### 测试'), false)
  assert.equal(smart.includes('测试规则'), false)
  assert.equal(smart.includes('测试触发'), false)
  assert.equal((smart.match(/^### /gm) || []).length, 2)

  const concrete = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: 'ops' })
  assert.equal((concrete.match(/^### /gm) || []).length, 1)
  assert.ok(concrete.includes('### 运维'))
  assert.equal(concrete.includes('### 开发'), false)
  assert.equal(concrete.includes('### 测试'), false)

  const requestedDisabled = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: 'qa' })
  assert.equal(requestedDisabled, smart, 'a disabled concrete id resolves through the same smart fallback as the runtime selector')
  assert.equal(requestedDisabled.includes('### 测试'), false)
})

test('smart selection and prompt assembly stay empty-safe when every scene is disabled', () => {
  const groups = threeScenes().map(group => ({ ...group, enabled: false }))
  const raw = groupsJsonOf(groups)
  const allDisabled = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: parsePromptGroups(raw) })
  assert.equal(allDisabled.includes('{{scenes}}'), false)
  assert.equal(allDisabled.includes('### '), false)
  for (const label of ['开发规则', '测试规则', '运维规则']) assert.equal(allDisabled.includes(label), false)
  assert.equal(resolveGroupSelection(groups, 'ops'), SMART_GROUP_ID)
  assert.equal(resolveGroupSelection(groups, 'missing'), SMART_GROUP_ID)
  assert.deepEqual(resolveSelectedGroup(groups, 'ops'), { id: SMART_GROUP_ID, label: '智能匹配' })
  const concrete = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: parsePromptGroups(raw), groupId: 'ops' })
  assert.equal(concrete, allDisabled)
})

test('scene selection ignores disabled scenes and keeps the existing first-enabled fallback for unknown ids', () => {
  const groups = parsePromptGroups(groupsJsonOf(threeScenes()))
  assert.equal(resolveGroupSelection(groups, 'smart'), 'smart')
  assert.equal(resolveGroupSelection(groups, 'ops'), 'ops')
  assert.equal(resolveGroupSelection(groups, 'qa'), 'smart', 'a disabled fixed choice falls back to smart')
  assert.equal(resolveGroupSelection(groups, 'missing'), 'dev', 'an unknown legacy id still falls back to the first enabled scene')
  assert.equal(resolveSelectedGroup(groups, 'smart').id, 'smart')
  assert.equal(resolveSelectedGroup(groups, 'ops').label, '运维')
  assert.equal(resolveSelectedGroup(groups, 'qa').id, 'smart')
})

test('Host optimization profile excludes disabled scenes for smart and falls back from disabled saved or requested choices', () => {
  const raw = groupsJsonOf(threeScenes())
  const smart = currentOptimizationProfile(configWith('smart', raw), undefined)
  assert.equal(smart.smart, true)
  assert.deepEqual(smart.group, { id: 'smart', label: '智能匹配' })
  assert.deepEqual(smart.enabledGroups.map(group => group.id), ['dev', 'ops'])
  assert.ok(smart.systemPrompt.includes('### 开发'))
  assert.ok(smart.systemPrompt.includes('### 运维'))
  assert.equal(smart.systemPrompt.includes('### 测试'), false)
  assert.equal(smart.systemPrompt.includes('测试规则'), false)

  const savedDisabled = currentOptimizationProfile(configWith('qa', raw), undefined)
  assert.equal(savedDisabled.smart, true)
  assert.deepEqual(savedDisabled.group, { id: 'smart', label: '智能匹配' })
  assert.equal(savedDisabled.systemPrompt, smart.systemPrompt)
  assert.equal(savedDisabled.systemPrompt.includes('测试规则'), false)

  const requestedDisabled = currentOptimizationProfile(configWith('ops', raw), 'qa')
  assert.equal(requestedDisabled.smart, true)
  assert.equal(requestedDisabled.group.id, 'smart')
  assert.equal(requestedDisabled.systemPrompt.includes('测试规则'), false)

  const fixedEnabled = currentOptimizationProfile(configWith('ops', raw), undefined)
  assert.equal(fixedEnabled.smart, false)
  assert.equal(fixedEnabled.group.id, 'ops')
  assert.equal((fixedEnabled.systemPrompt.match(/^### /gm) || []).length, 1)
  assert.ok(fixedEnabled.systemPrompt.includes('### 运维'))
  assert.equal(fixedEnabled.systemPrompt.includes('### 开发'), false)
  assert.equal(fixedEnabled.systemPrompt.includes('### 测试'), false)
})

test('smart prompt preview matches the Host prompt without disabled scenes and counts only enabled scenes', () => {
  const raw = groupsJsonOf(threeScenes())
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: raw })
  assert.equal(preview.sceneCount, 2)
  assert.ok(preview.text.includes('### 开发'))
  assert.ok(preview.text.includes('### 运维'))
  assert.equal(preview.text.includes('### 测试'), false)
  assert.equal(preview.text.includes('测试规则'), false)
  assert.equal(preview.total, preview.text.length)
  const expected = buildOptimizationSystemPrompt({ smartPrompt: '', groups: parsePromptGroups(raw), groupId: undefined })
  assert.ok(preview.text.startsWith(expected))
  const none = buildSmartPromptPreview({ systemPrompt: '', groupsJson: groupsJsonOf(threeScenes().map(group => ({ ...group, enabled: false }))) })
  assert.equal(none.sceneCount, 0)
  assert.equal(none.text.includes('### '), false)
})

test('settings draft stages scene enabled changes and moves a disabled fixed default to smart', () => {
  const value = { optimizeBeforeSend: false, selectedGroupId: 'dev', systemPrompt: '', expertPrompt: '', groupsJson: '' }
  const draft = createSettingsDraft(value)
  assert.equal(draft.groups[0].enabled, true)
  draft.groups[0].enabled = false
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.dirty, true)
  assert.equal(checked.invalid, false)
  assert.deepEqual(checked.ops.map(op => op.path[0]), ['groupsJson', 'selectedGroupId'])
  assert.equal(parsePromptGroups(checked.ops[0].value)[0].enabled, false)
  assert.equal(checked.ops[1].value, 'smart')
  assert.equal(checked.normalized.selectedGroupId, 'smart')

  const back = createSettingsDraft(value)
  back.groups[0].enabled = false
  back.groups[0].enabled = true
  assert.equal(checkSettingsDraft(value, back).dirty, false, 'toggling back before save restores the untouched catalogue')

  const stored = JSON.stringify([scene('dev', '代码开发', false), scene('ops', '运维')])
  const reopened = createSettingsDraft({ ...value, selectedGroupId: 'dev', groupsJson: stored })
  assert.equal(reopened.selectedGroupId, 'smart', 'a stored disabled choice opens on smart instead of a blank select')
  assert.equal(reopened.groups[0].enabled, false)
  assert.equal(checkSettingsDraft({ ...value, selectedGroupId: 'dev', groupsJson: stored }, reopened).dirty, false)

  const legacyWithoutFlag = [{ id: 'legacy', label: '旧场景', description: '旧说明', triggers: ['旧触发'], prompt: '## 旧场景\n旧规则。' }]
  const legacyValue = { ...value, selectedGroupId: 'smart', groupsJson: groupsJsonOf(legacyWithoutFlag) }
  const legacyDraft = createSettingsDraft(legacyValue)
  assert.equal(legacyDraft.groups[0].enabled, true)
  assert.equal(checkSettingsDraft(legacyValue, legacyDraft).dirty, false, 'opening an old catalogue does not invent an edit')
})

class ToolbarForm {
  constructor(value) {
    this.snapshot = { status: 'ready', writable: true, revision: 1, value }
    this.setCalls = []
  }
  subscribe() { return () => {} }
  getSnapshot() { return this.snapshot }
  async set(field, value) {
    this.setCalls.push([field, value])
    this.snapshot = { ...this.snapshot, revision: this.snapshot.revision + 1, value: { ...this.snapshot.value, [field]: value } }
    return true
  }
}

test('controller never optimizes with a disabled scene and refuses to select one', async (t) => {
  const raw = groupsJsonOf(threeScenes())
  const form = new ToolbarForm({ optimizeBeforeSend: false, selectedGroupId: 'qa', systemPrompt: '', groupsJson: raw })
  const calls = []
  const controller = new PromptOptimizerController({
    ctx: {},
    form,
    api: async (request) => {
      calls.push(request)
      return { optimizedText: '优化后的文本', group: { id: request.groupId, label: request.groupId === 'smart' ? '智能匹配' : '运维' } }
    },
  })
  t.after(() => { controller.dispose() })
  assert.equal(controller.groups.find(group => group.id === 'qa').enabled, false, 'the catalogue still keeps the disabled scene for settings')
  let draft = '需要优化的原文'
  const actions = { getDraft: () => draft, setDraft: text => { draft = text } }
  await controller.optimize('s1', { mode: 'manual', text: draft, actions })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].groupId, 'smart', 'a stored disabled default is sent as smart routing')
  assert.equal(draft, '优化后的文本')

  await assert.rejects(() => controller.setGroup('qa'), /已停用/)
  assert.equal(form.setCalls.length, 0, 'a disabled scene is never written as the selection')
  assert.equal(await controller.setGroup('ops'), true)
  assert.deepEqual(form.setCalls.at(-1), ['selectedGroupId', 'ops'])
  assert.equal(await controller.setGroup('smart'), true)
  assert.deepEqual(form.setCalls.at(-1), ['selectedGroupId', 'smart'])
})

const settingsValue = (overrides = {}) => ({
  optimizeBeforeSend: false, selectedGroupId: 'smart', systemPrompt: '', expertPrompt: '', groupsJson: '', ...overrides,
})

async function mountPage(overrides = {}, options = {}) {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, {
    status: 'ready', writable: true, revision: 1, value: settingsValue(overrides),
  }, options)
  return { ui, tree: ui.render() }
}

const saveButton = tree => oneByAction(tree, 'save-settings')
const sceneEntry = (tree, id) => findAll(tree, node => typeof node.props?.className === 'string'
  && node.props.className.split(' ').includes('dsh-po-scene-entry')
  && findAll(node, child => child.props?.['data-dsh-po-group'] === id && child.props?.['data-dsh-po-action'] === 'toggle-group').length > 0)[0]
const sceneSwitch = (tree, id) => byAction(tree, 'toggle-group').find(node => node.props['data-dsh-po-group'] === id)

test('each scene exposes a visible, labelled enable switch whose changes stay staged until Save', async () => {
  const { ui, tree } = await mountPage()
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  let toggle = sceneSwitch(next, 'dev')
  assert.equal(toggle.props.role, 'switch')
  assert.equal(toggle.props['aria-checked'], true)
  assert.equal(toggle.props.disabled, false)
  assert.ok(toggle.props['aria-label'].includes(getBuiltinPromptGroups()[0].label))
  assert.ok(textOf(sceneEntry(next, 'dev')).includes('已启用'))
  assert.ok(textOf(next).includes('停用后不会注入「智能匹配」'))
  assert.equal(saveButton(next).props.disabled, true)

  toggle.props.onClick()
  next = ui.render()
  toggle = sceneSwitch(next, 'dev')
  assert.equal(toggle.props['aria-checked'], false)
  assert.ok(textOf(sceneEntry(next, 'dev')).includes('已停用'))
  assert.equal(textOf(sceneEntry(next, 'dev')).includes('已启用'), false)
  assert.equal(saveButton(next).props.disabled, false, 'a staged disable enables the single Save')
  assert.equal(ui.mutateCalls.length, 0, 'clicking a scene switch does not write immediately')
  assert.equal(ui.snapshot.value.groupsJson, '')
  assert.ok(textOf(oneByAction(next, 'toggle-scenes')).includes(`${getBuiltinPromptGroups().length - 1} 个已启用 / ${getBuiltinPromptGroups().length} 个职业`))

  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.deepEqual(ui.mutateCalls[0].ops.map(op => op.path[0]), ['groupsJson'])
  assert.equal(parsePromptGroups(ui.snapshot.value.groupsJson)[0].enabled, false)
  assert.equal(sceneSwitch(next, 'dev').props['aria-checked'], false)
  assert.equal(saveButton(next).props.disabled, true)
  assert.equal(textOf(findAll(next, node => node.props?.['data-dsh-po-save-feedback'] !== undefined)[0]), '已保存')

  sceneSwitch(next, 'dev').props.onClick()
  next = ui.render()
  assert.equal(sceneSwitch(next, 'dev').props['aria-checked'], true)
  assert.ok(textOf(sceneEntry(next, 'dev')).includes('已启用'))
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.mutateCalls.length, 2)
  assert.deepEqual(ui.mutateCalls[1].ops, [{ op: 'set', path: ['groupsJson'], value: '' }], 're-enabling the built-in restores the canonical default')
  assert.equal(parsePromptGroups(ui.snapshot.value.groupsJson)[0].enabled, true)
  assert.equal(saveButton(next).props.disabled, true)
  ui.dispose()
})

test('default-scene options hide disabled scenes, and disabling a fixed default falls back to smart in the same save', async () => {
  const groups = [scene('dev', '开发'), scene('ops', '运维')]
  const stored = groupsJsonOf(groups)
  const { ui, tree } = await mountPage({ selectedGroupId: 'ops', groupsJson: stored })
  assert.equal(byField(tree, 'selectedGroupId').props.value, 'ops')
  assert.deepEqual(findAll(byField(tree, 'selectedGroupId'), node => node.type === 'option').map(node => node.props.value), ['smart', 'dev', 'ops'])

  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  sceneSwitch(next, 'ops').props.onClick()
  next = ui.render()
  assert.equal(byField(next, 'selectedGroupId').props.value, 'smart', 'the disabled fixed default moves to smart')
  assert.deepEqual(findAll(byField(next, 'selectedGroupId'), node => node.type === 'option').map(node => node.props.value), ['smart', 'dev'])
  assert.equal(sceneSwitch(next, 'ops').props['aria-checked'], false)
  assert.equal(ui.mutateCalls.length, 0, 'both changes remain a staged draft')
  assert.equal(byField(next, 'selectedGroupId').props.disabled, false)
  assert.equal(ui.snapshot.value.selectedGroupId, 'ops')

  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.deepEqual(ui.mutateCalls[0].ops.map(op => op.path[0]), ['groupsJson', 'selectedGroupId'])
  assert.equal(ui.snapshot.value.selectedGroupId, 'smart')
  assert.equal(parsePromptGroups(ui.snapshot.value.groupsJson).find(group => group.id === 'ops').enabled, false)
  assert.deepEqual(findAll(byField(next, 'selectedGroupId'), node => node.type === 'option').map(node => node.props.value), ['smart', 'dev'])

  sceneSwitch(next, 'ops').props.onClick()
  next = ui.render()
  assert.equal(sceneSwitch(next, 'ops').props['aria-checked'], true)
  assert.deepEqual(findAll(byField(next, 'selectedGroupId'), node => node.type === 'option').map(node => node.props.value), ['smart', 'dev', 'ops'], 'the option returns as soon as the scene is re-enabled in the draft')
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.mutateCalls.length, 2)
  assert.deepEqual(ui.mutateCalls[1].ops.map(op => op.path[0]), ['groupsJson'])
  assert.equal(parsePromptGroups(ui.snapshot.value.groupsJson).find(group => group.id === 'ops').enabled, true)
  assert.equal(byField(next, 'selectedGroupId').props.value, 'smart')
  assert.deepEqual(findAll(byField(next, 'selectedGroupId'), node => node.type === 'option').map(node => node.props.value), ['smart', 'dev', 'ops'])
  ui.dispose()
})

test('read-only settings keep scene switches visible but non-toggleable', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, {
    status: 'ready', writable: false, revision: 1, value: settingsValue({ groupsJson: groupsJsonOf(threeScenes()) }),
  })
  let tree = ui.render()
  oneByAction(tree, 'toggle-scenes').props.onClick()
  tree = ui.render()
  assert.equal(sceneSwitch(tree, 'qa').props['aria-checked'], false)
  assert.equal(sceneSwitch(tree, 'qa').props.disabled, true)
  assert.equal(sceneSwitch(tree, 'dev').props.disabled, true)
  assert.equal(saveButton(tree).props.disabled, true)
  sceneSwitch(tree, 'dev').props.onClick()
  const same = ui.render()
  assert.equal(sceneSwitch(same, 'dev').props['aria-checked'], true)
  assert.equal(ui.mutateCalls.length, 0)
  ui.dispose()
})

test('composer scene dropdown lists only enabled scenes and falls back to smart when the saved fixed scene is disabled', async () => {
  const definition = await loadClientDefinition()
  const raw = groupsJsonOf(threeScenes())
  const ui = mountToolbar(definition, {
    status: 'ready', writable: true, revision: 1,
    value: settingsValue({ selectedGroupId: 'qa', groupsJson: raw }),
  })
  let tree = ui.render()
  let select = findAll(tree, node => node.type === 'select' && node.props?.['data-dsh-po-action'] === 'group')[0]
  assert.ok(select)
  assert.deepEqual(findAll(select, node => node.type === 'option').map(node => node.props.value), ['smart', 'dev', 'ops'])
  assert.equal(select.props.value, 'smart', 'disabled saved scene never leaves the composer select blank')
  assert.ok(findAll(select, node => node.type === 'option').every(node => node.props.value !== 'qa'))

  ui.snapshot.value = { ...ui.snapshot.value, selectedGroupId: 'ops' }
  tree = ui.render()
  select = findAll(tree, node => node.type === 'select' && node.props?.['data-dsh-po-action'] === 'group')[0]
  assert.equal(select.props.value, 'ops')

  ui.snapshot.value = { ...ui.snapshot.value, selectedGroupId: 'dev', groupsJson: groupsJsonOf([scene('dev', '开发', false), scene('ops', '运维')]) }
  tree = ui.render()
  select = findAll(tree, node => node.type === 'select' && node.props?.['data-dsh-po-action'] === 'group')[0]
  assert.deepEqual(findAll(select, node => node.type === 'option').map(node => node.props.value), ['smart', 'ops'])
  assert.equal(select.props.value, 'smart')
  ui.dispose()
})
