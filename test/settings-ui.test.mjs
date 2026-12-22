import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_EXPERT_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_SMART_PROMPT, MAX_EXPERT_PROMPT_CHARS, MAX_SYSTEM_PROMPT_CHARS,
  normalizeExpertPrompt, normalizeSystemPrompt, parsePromptGroups,
} from '../src/client/prompt-assets.js'
import {
  byAction, byField, bySection, findAll, flush, loadClientDefinition, mountSettings, oneByAction, textOf,
} from './helpers/settings-harness.mjs'

const defaults = () => ({
  optimizeBeforeSend: true,
  selectedGroupId: 'smart',
  systemPrompt: '',
  expertPrompt: '',
  groupsJson: '',
})

async function mount(overrides = {}, options = {}) {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: { ...defaults(), ...overrides } }, options)
  return { ui, tree: ui.render() }
}

const saveButton = tree => oneByAction(tree, 'save-settings')
const saveFeedback = tree => findAll(tree, node => node.props?.['data-dsh-po-save-feedback'] !== undefined)[0]

test('default page follows the native plugin layout: everyday controls first, four collapsed disclosures, one save and one reset', async () => {
  const { ui, tree } = await mount()
  assert.equal(findAll(tree, node => node.props?.['data-dsh-prompt-optimizer'] === 'settings').length, 1)
  assert.deepEqual(findAll(tree, node => node.type === 'h3').map(textOf), ['日常使用', '提示词专家迭代', '按需定制'], 'iteration setting is separate from inline optimization and no duplicated hero title')
  assert.equal(findAll(tree, node => node.props?.className === 'dsh-po-settings-hero').length, 0)

  const copy = textOf(tree)
  for (const required of [
    '日常使用', '自动优化', '默认场景', '智能场景（推荐）', '提示词专家迭代', '全局迭代档位', '免打扰直接运行', '轻量快筛（推荐）', '标准双跑', '深度评测', '最坏调用数', '不影响输入框', '按需定制', '通用改写规则', '优化场景', '提示词专家角色', '智能场景提示词预览',
    '关闭后直接发送原文', '自动选择合适的场景', '只用于「提示词专家」会话', '不影响输入框的 ✦ 优化',
  ]) assert.ok(copy.includes(required), `missing plain-language text: ${required}`)
  for (const jargon of ['总占用', '智能提示词和所有场景合并后的最终内容', '提示词专家提示词', '触发条件（每行一条']) {
    assert.equal(copy.includes(jargon), false, `obsolete engineering copy remains: ${jargon}`)
  }

  const auto = oneByAction(tree, 'settings-auto')
  assert.equal(auto.props.role, 'switch')
  assert.equal(auto.props['aria-checked'], true)
  assert.equal(auto.props['aria-labelledby'], 'dsh-po-auto-label')
  assert.ok(auto.props['aria-describedby'])
  const scene = byField(tree, 'selectedGroupId')
  assert.equal(scene.type, 'select')
  assert.equal(scene.props.value, 'smart')
  assert.ok(scene.props['aria-describedby'])

  const essentials = bySection(tree, 'essentials')
  const customize = bySection(tree, 'customize')
  const ids = ['standard', 'prompt-groups', 'expert-prompt', 'smart-preview']
  const sections = ids.map(id => bySection(tree, id))
  assert.ok(sections.every(Boolean), 'all four advanced editors remain available')
  const order = [essentials, customize, ...sections, saveButton(tree)].map(node => JSON.stringify(node).indexOf('data-dsh-po-section'))
  assert.ok(order.slice(0, 6).every(index => index >= 0), 'sections and their controls are discoverable in document order')

  for (const [id, title] of [['standard', '通用改写规则'], ['prompt-groups', '优化场景'], ['expert-prompt', '提示词专家角色'], ['smart-preview', '智能场景提示词预览']]) {
    const section = bySection(tree, id)
    const toggle = findAll(section, node => node.type === 'button' && node.props['aria-expanded'] !== undefined)[0]
    assert.ok(toggle, `${id} has a disclosure control`)
    assert.equal(toggle.props['aria-expanded'], false, `${id} starts collapsed`)
    assert.ok(textOf(toggle).includes(title))
  }
  for (const field of ['systemPrompt', 'expertPrompt', 'groupLabel', 'groupDescription', 'groupTriggers', 'groupPrompt']) {
    assert.equal(byField(tree, field), undefined, `${field} stays out of the initial DOM`)
  }

  assert.equal(saveButton(tree).props.disabled, true)
  assert.equal(textOf(saveButton(tree)), '保存')
  assert.equal(findAll(tree, node => node.type === 'button' && node.props['data-dsh-po-action'] === 'restore-defaults').length, 1)
  assert.equal(oneByAction(tree, 'restore-defaults').props.disabled, false)
  assert.equal(oneByAction(tree, 'restore-defaults').props['aria-expanded'], false)
  ui.dispose()
})

test('each iteration profile keeps its three standards, worst-call total and actions on one compact row', async () => {
  const { ui, tree } = await mount({ iterationProfileId: 'fast' })
  const rows = findAll(tree, node => node.props?.['data-dsh-po-profile'] !== undefined)
  assert.deepEqual(rows.map(row => row.props['data-dsh-po-profile']), ['fast', 'standard', 'deep'])
  for (const row of rows) {
    assert.match(row.props.className, /dsh-po-iteration-profile/)
    const groups = findAll(row, node => node.props?.className === 'dsh-po-iteration-fields')
    assert.equal(groups.length, 1, 'one standards grid per profile row')
    assert.equal(groups[0].props.role, 'group')
    const fields = findAll(groups[0], node => ['casesMax', 'runsPerCase', 'maxIterations'].includes(node.props?.['data-dsh-po-field']))
    assert.deepEqual(fields.map(field => field.props['data-dsh-po-field']), ['casesMax', 'runsPerCase', 'maxIterations'], 'the three numeric standards share one row instead of stacking')
    assert.ok(fields.every(field => field.props.className.includes('dsh-po-iteration-input')))
    const total = findAll(row, node => node.props?.['data-dsh-po-max-calls'] !== undefined)
    assert.equal(total.length, 1)
    assert.ok(textOf(row).includes('最坏调用数'))
    assert.equal(findAll(row, node => node.props?.['data-dsh-po-action'] === 'delete-iteration-profile').length, 0, 'built-in rows have no delete action')
  }
  const fastTotal = () => findAll(ui.render(), node => node.props?.['data-dsh-po-max-calls'] === 'fast')[0]
  assert.equal(fastTotal().props['aria-label'], '最坏调用数：3 × 1 × 1 = 3 次')

  const fastCases = findAll(rows[0], node => node.props?.['data-dsh-po-field'] === 'casesMax')[0]
  fastCases.props.onChange({ target: { value: '4' } })
  let next = ui.render()
  assert.equal(fastTotal().props['aria-label'], '最坏调用数：4 × 1 × 1 = 4 次', 'the inline total updates without leaving the row')
  assert.ok(textOf(fastTotal()).includes('4 × 1 × 1 ='))
  assert.equal(saveButton(next).props.disabled, false)

  oneByAction(next, 'new-iteration-profile').props.onClick()
  next = ui.render()
  const customRow = findAll(next, node => typeof node.props?.['data-dsh-po-profile'] === 'string' && node.props['data-dsh-po-profile'].startsWith('custom-'))[0]
  assert.ok(customRow, 'a custom profile uses the same compact row')
  assert.match(customRow.props.className, /dsh-po-iteration-profile/)
  assert.equal(findAll(customRow, node => node.props?.['data-dsh-po-field'] === 'iterationProfileName').length, 1)
  assert.ok(byAction(customRow, 'delete-iteration-profile')[0].props.className.includes('dsh-po-iteration-delete'))
  assert.equal(findAll(customRow, node => node.props?.className === 'dsh-po-iteration-fields').length, 1)

  saveButton(next).props.onClick()
  await flush()
  assert.equal(ui.mutateCalls.length, 1, 'editing the compact row still saves through the single atomic mutation')
  const ops = ui.mutateCalls[0].ops
  const profiles = JSON.parse(ops.find(op => op.path[0] === 'iterationProfilesJson').value)
  assert.equal(profiles.find(profile => profile.id === 'fast').casesMax, 4)
  assert.equal(profiles.length, 4)
  ui.dispose()
})

test('auto-optimization is staged, enables the single save, and writes atomically before showing 已保存', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'settings-auto').props.onClick()
  let staged = ui.render()
  assert.equal(oneByAction(staged, 'settings-auto').props['aria-checked'], false)
  assert.equal(saveButton(staged).props.disabled, false)
  assert.equal(ui.snapshot.value.optimizeBeforeSend, true, 'clicking the switch alone writes nothing')
  assert.equal(ui.mutateCalls.length, 0)
  assert.equal(ui.setCalls.length, 0)

  saveButton(staged).props.onClick()
  await flush()
  let saved = ui.render()
  assert.deepEqual(ui.mutateCalls, [{ ops: [{ op: 'set', path: ['optimizeBeforeSend'], value: false }], revision: 1 }])
  assert.equal(ui.snapshot.value.optimizeBeforeSend, false)
  assert.equal(ui.mutateCalls.length, 1, 'every staged change goes through one atomic mutation')
  assert.equal(saveButton(saved).props.disabled, true)
  assert.equal(textOf(saveButton(saved)), '保存')
  assert.equal(saveFeedback(saved).props['data-dsh-po-save-feedback'], 'saved')
  assert.equal(textOf(saveFeedback(saved)), '已保存')

  oneByAction(saved, 'settings-auto').props.onClick()
  staged = ui.render()
  assert.equal(saveButton(staged).props.disabled, false, 'a new edit after saving is staged again')
  assert.equal(saveFeedback(staged).props['data-dsh-po-save-feedback'], 'idle')
  assert.equal(textOf(saveFeedback(staged)), '')
  ui.dispose()
})

test('everyday controls, both prompts and scene edits save together in a single revision-fenced request', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'settings-auto').props.onClick()
  let next = ui.render()
  byField(next, 'selectedGroupId').props.onChange({ target: { value: 'dev' } })
  oneByAction(next, 'toggle-standard').props.onClick()
  next = ui.render()
  const customSystem = `${normalizeSystemPrompt(DEFAULT_SMART_PROMPT)}\n\n## 我的补充\n回答先给结论。`
  byField(next, 'systemPrompt').props.onChange({ target: { value: customSystem } })
  oneByAction(next, 'toggle-expert-prompt').props.onClick()
  next = ui.render()
  const customExpert = `${normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT)}\n\n## 我的补充\n语气更克制。`
  byField(next, 'expertPrompt').props.onChange({ target: { value: customExpert } })
  oneByAction(next, 'toggle-scenes').props.onClick()
  next = ui.render()
  oneByAction(next, 'edit-group').props.onClick()
  next = ui.render()
  const description = '把开发想法整理成清晰、有边界的需求。'
  byField(next, 'groupDescription').props.onChange({ target: { value: description } })
  next = ui.render()
  assert.equal(saveButton(next).props.disabled, false)
  assert.equal(ui.mutateCalls.length, 0)

  saveButton(next).props.onClick()
  await flush()
  const saved = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.equal(ui.mutateCalls[0].revision, 1)
  assert.deepEqual(ui.mutateCalls[0].ops.map(op => op.path[0]), ['optimizeBeforeSend', 'systemPrompt', 'expertPrompt', 'groupsJson', 'selectedGroupId'])
  assert.equal(ui.snapshot.value.optimizeBeforeSend, false)
  assert.equal(ui.snapshot.value.systemPrompt, customSystem)
  assert.equal(ui.snapshot.value.expertPrompt, customExpert)
  assert.equal(ui.snapshot.value.selectedGroupId, 'dev')
  assert.equal(parsePromptGroups(ui.snapshot.value.groupsJson)[0].description, description)
  assert.equal(ui.setCalls.length, 0)
  assert.equal(saveButton(saved).props.disabled, true)
  assert.equal(saveFeedback(saved).props['data-dsh-po-save-feedback'], 'saved')
  assert.ok(textOf(oneByAction(saved, 'toggle-standard')).includes('已自定义'))
  assert.ok(textOf(oneByAction(saved, 'toggle-expert-prompt')).includes('已自定义'))
  ui.dispose()
})

test('a refused save keeps every draft visible, reports failure beside save, and can be retried without retyping', async () => {
  const { ui, tree } = await mount()
  ui.behavior.mutateImpl = async () => false
  oneByAction(tree, 'settings-auto').props.onClick()
  let staged = ui.render()
  oneByAction(staged, 'toggle-standard').props.onClick()
  staged = ui.render()
  byField(staged, 'systemPrompt').props.onChange({ target: { value: '只输出结论，不解释。' } })
  staged = ui.render()
  saveButton(staged).props.onClick()
  await flush()
  const failed = ui.render()
  assert.equal(ui.snapshot.value.optimizeBeforeSend, true, 'a rejected write leaves the accepted config untouched')
  assert.equal(ui.snapshot.value.systemPrompt, '')
  assert.equal(oneByAction(failed, 'settings-auto').props['aria-checked'], false, 'the staged switch value is retained')
  assert.equal(byField(failed, 'systemPrompt').props.value, '只输出结论，不解释。', 'the staged prompt is retained')
  assert.equal(saveButton(failed).props.disabled, false, 'the user can retry immediately')
  assert.equal(saveFeedback(failed).props['data-dsh-po-save-feedback'], 'error')
  assert.match(textOf(saveFeedback(failed)), /保存失败.*修改仍保留/)

  ui.behavior.mutateImpl = null
  saveButton(failed).props.onClick()
  await flush()
  const retried = ui.render()
  assert.equal(ui.mutateCalls.length, 2)
  assert.equal(ui.snapshot.value.optimizeBeforeSend, false)
  assert.equal(ui.snapshot.value.systemPrompt, '只输出结论，不解释。')
  assert.equal(saveButton(retried).props.disabled, true)
  assert.equal(saveFeedback(retried).props['data-dsh-po-save-feedback'], 'saved')
  ui.dispose()
})

test('a thrown transport error uses the same inline failure state and never claims success', async () => {
  const { ui, tree } = await mount()
  ui.behavior.mutateImpl = async () => { throw new Error('offline') }
  oneByAction(tree, 'settings-auto').props.onClick()
  const staged = ui.render()
  saveButton(staged).props.onClick()
  await flush()
  const failed = ui.render()
  assert.equal(saveFeedback(failed).props['data-dsh-po-save-feedback'], 'error')
  assert.equal(saveButton(failed).props.disabled, false)
  assert.equal(oneByAction(failed, 'settings-auto').props['aria-checked'], false)
  assert.equal(ui.snapshot.value.optimizeBeforeSend, true)
  assert.equal(textOf(failed).includes('已保存'), false)
  ui.dispose()
})

test('prompt editors open on the complete default, mark custom drafts immediately, and store blank when restored', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-standard').props.onClick()
  let next = ui.render()
  const systemField = byField(next, 'systemPrompt')
  assert.equal(systemField.type, 'textarea')
  assert.equal(systemField.props.value, normalizeSystemPrompt(DEFAULT_SMART_PROMPT))
  assert.equal(systemField.props['aria-invalid'], 'false')
  assert.equal(systemField.props.spellCheck, false)
  assert.ok(textOf(oneByAction(next, 'toggle-standard')).includes('内置默认'))
  assert.ok(textOf(next).includes('{{scenes}}'), 'template placeholder guidance is visible in the editor')

  byField(next, 'systemPrompt').props.onChange({ target: { value: '只输出结论，不解释。' } })
  next = ui.render()
  assert.ok(textOf(oneByAction(next, 'toggle-standard')).includes('已自定义'))
  assert.equal(saveButton(next).props.disabled, false)
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.snapshot.value.systemPrompt, '只输出结论，不解释。')
  assert.ok(textOf(oneByAction(next, 'toggle-standard')).includes('已自定义'))

  byField(next, 'systemPrompt').props.onChange({ target: { value: DEFAULT_SMART_PROMPT } })
  next = ui.render()
  assert.ok(textOf(oneByAction(next, 'toggle-standard')).includes('内置默认'), 'tag previews the outcome of the staged draft')
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.snapshot.value.systemPrompt, '', 'saving the built-in text clears the override')
  assert.ok(textOf(oneByAction(next, 'toggle-standard')).includes('内置默认'))

  oneByAction(next, 'toggle-expert-prompt').props.onClick()
  next = ui.render()
  assert.equal(byField(next, 'expertPrompt').props.value, normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT))
  assert.ok(textOf(oneByAction(next, 'toggle-expert-prompt')).includes('内置默认'))
  const customExpert = `${normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT)}\n\n## 我的角色补充\n先给结论，再给依据。`
  byField(next, 'expertPrompt').props.onChange({ target: { value: customExpert } })
  next = ui.render()
  assert.ok(textOf(oneByAction(next, 'toggle-expert-prompt')).includes('已自定义'))
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.snapshot.value.expertPrompt, customExpert)
  assert.ok(textOf(oneByAction(next, 'toggle-expert-prompt')).includes('已自定义'))
  byField(next, 'expertPrompt').props.onChange({ target: { value: '' } })
  next = ui.render()
  assert.ok(textOf(oneByAction(next, 'toggle-expert-prompt')).includes('内置默认'))
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.snapshot.value.expertPrompt, '', 'clearing the expert editor restores the built-in persona')
  assert.ok(textOf(oneByAction(next, 'toggle-expert-prompt')).includes('内置默认'))
  ui.dispose()
})

test('overlong prompt drafts explain the limit, disable saving and never reach the form', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-standard').props.onClick()
  let next = ui.render()
  byField(next, 'systemPrompt').props.onChange({ target: { value: '长'.repeat(MAX_SYSTEM_PROMPT_CHARS + 1) } })
  next = ui.render()
  assert.equal(byField(next, 'systemPrompt').props['aria-invalid'], 'true')
  const alert = findAll(next, node => node.type === 'p' && node.props.role === 'alert')[0]
  assert.match(textOf(alert), new RegExp(String(MAX_SYSTEM_PROMPT_CHARS)))
  assert.equal(saveButton(next).props.disabled, true)
  assert.equal(saveFeedback(next).props['data-dsh-po-save-feedback'], 'idle')
  saveButton(next).props.onClick()
  assert.equal(ui.mutateCalls.length, 0)

  oneByAction(next, 'toggle-standard').props.onClick()
  next = ui.render()
  oneByAction(next, 'toggle-expert-prompt').props.onClick()
  next = ui.render()
  byField(next, 'expertPrompt').props.onChange({ target: { value: '长'.repeat(MAX_EXPERT_PROMPT_CHARS + 1) } })
  next = ui.render()
  assert.equal(byField(next, 'expertPrompt').props['aria-invalid'], 'true')
  assert.equal(saveButton(next).props.disabled, true)
  assert.equal(ui.mutateCalls.length, 0)
  ui.dispose()
})

test('scene editor opens on demand, explains its fields, preserves the last scene and stages edits until save', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  assert.equal(byField(next, 'groupLabel'), undefined, 'scene fields stay collapsed until a scene is chosen')
  const cards = byAction(next, 'edit-group')
  assert.equal(cards.length, 1)
  assert.ok(textOf(cards[0]).includes(DEFAULT_PROMPT_GROUPS[0].label))
  cards[0].props.onClick()
  next = ui.render()

  assert.equal(byField(next, 'groupLabel').props.value, DEFAULT_PROMPT_GROUPS[0].label)
  assert.ok(byField(next, 'groupDescription').props.value.length > 0)
  assert.ok(byField(next, 'groupTriggers').props.value.length > 0)
  assert.ok(byField(next, 'groupPrompt').props.value.length > 0)
  const copy = textOf(next)
  for (const label of ['场景名称', '一句话简介', '适用请求', '每行一条', '「智能场景」会看这些线索', '场景改写要求', '只在选用这个场景时生效']) {
    assert.ok(copy.includes(label), `scene editor explains: ${label}`)
  }
  assert.equal(oneByAction(next, 'delete-group').props.disabled, true, 'the only remaining scene cannot be deleted')
  assert.ok(copy.includes('至少保留一个场景'))
  assert.equal(byField(next, 'groupLabel').props['aria-invalid'], 'false')

  byField(next, 'groupLabel').props.onChange({ target: { value: '工程开发' } })
  next = ui.render()
  byField(next, 'groupDescription').props.onChange({ target: { value: '把模糊开发请求整理成清晰需求。' } })
  next = ui.render()
  byField(next, 'groupTriggers').props.onChange({ target: { value: '新增功能或脚本\n\n  排查报错\t与性能问题  ' } })
  next = ui.render()
  byField(next, 'groupPrompt').props.onChange({ target: { value: `${byField(next, 'groupPrompt').props.value}\n\n补充：先列风险，再列验收。` } })
  next = ui.render()
  assert.equal(saveButton(next).props.disabled, false)
  assert.equal(ui.mutateCalls.length, 0)

  saveButton(next).props.onClick()
  await flush()
  const saved = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.deepEqual(ui.mutateCalls[0].ops.map(op => op.path[0]), ['groupsJson'])
  const [group] = parsePromptGroups(ui.snapshot.value.groupsJson)
  assert.equal(group.label, '工程开发')
  assert.equal(group.description, '把模糊开发请求整理成清晰需求。')
  assert.deepEqual(group.triggers, ['新增功能或脚本', '排查报错 与性能问题'])
  assert.ok(group.prompt.endsWith('补充：先列风险，再列验收。'))
  assert.equal(ui.snapshot.value.selectedGroupId, 'smart', 'editing a scene does not change the default selection')
  assert.equal(saveButton(saved).props.disabled, true)
  assert.equal(saveFeedback(saved).props['data-dsh-po-save-feedback'], 'saved')
  ui.dispose()
})

test('new scene fills the staged draft, starts selected, validates inline and saves catalogue plus selection together', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  oneByAction(next, 'new-group').props.onClick()
  next = ui.render()
  const newId = byField(next, 'selectedGroupId').props.value
  assert.match(newId, /^custom-/)
  assert.equal(byField(next, 'groupLabel').props.value, '')
  assert.equal(byField(next, 'groupPrompt').props.value, '')
  assert.equal(saveButton(next).props.disabled, true, 'an incomplete new scene blocks saving')
  assert.ok(textOf(next).includes('取消新建'))
  assert.match(textOf(saveFeedback(next)), /补全新场景|取消新建/)
  assert.equal(ui.mutateCalls.length, 0)

  byField(next, 'groupLabel').props.onChange({ target: { value: '工作周报' } })
  next = ui.render()
  byField(next, 'groupDescription').props.onChange({ target: { value: '把零散进展整理成周报。' } })
  next = ui.render()
  byField(next, 'groupTriggers').props.onChange({ target: { value: '写本周周报\n总结项目进展' } })
  next = ui.render()
  byField(next, 'groupPrompt').props.onChange({ target: { value: '## 工作周报\n只保留进展、风险和下一步。' } })
  next = ui.render()
  assert.equal(saveButton(next).props.disabled, false)
  assert.equal(findAll(next, node => node.type === 'p' && node.props.role === 'alert').length, 0)

  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.deepEqual(ui.mutateCalls[0].ops.map(op => op.path[0]), ['groupsJson', 'selectedGroupId'])
  assert.equal(ui.mutateCalls[0].ops[1].value, newId)
  const groups = parsePromptGroups(ui.snapshot.value.groupsJson)
  assert.equal(groups.length, 2)
  assert.equal(groups[1].id, newId)
  assert.equal(groups[1].label, '工作周报')
  assert.equal(ui.snapshot.value.selectedGroupId, newId)
  assert.equal(saveButton(next).props.disabled, true)
  assert.equal(saveFeedback(next).props['data-dsh-po-save-feedback'], 'saved')
  assert.ok(textOf(next).includes('2 个场景'))
  assert.equal(textOf(oneByAction(next, 'edit-group')?.props ? next : next).includes('未保存'), false)
  ui.dispose()
})

test('cancelling a new scene restores the previous selection without touching accepted settings', async () => {
  const { ui, tree } = await mount({ selectedGroupId: 'dev' })
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  oneByAction(next, 'new-group').props.onClick()
  next = ui.render()
  assert.match(byField(next, 'selectedGroupId').props.value, /^custom-/)
  const cancels = byAction(next, 'cancel-new-group')
  assert.ok(cancels.length >= 1)
  cancels[0].props.onClick()
  next = ui.render()
  assert.equal(byField(next, 'selectedGroupId').props.value, 'dev')
  assert.equal(saveButton(next).props.disabled, true)
  assert.equal(parsePromptGroups(ui.snapshot.value.groupsJson).length, 1)
  assert.equal(ui.snapshot.value.selectedGroupId, 'dev')
  assert.equal(ui.mutateCalls.length, 0)
  ui.dispose()
})

test('duplicate scene names are flagged inline and block saving until the name is unique', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  oneByAction(next, 'new-group').props.onClick()
  next = ui.render()
  byField(next, 'groupLabel').props.onChange({ target: { value: DEFAULT_PROMPT_GROUPS[0].label } })
  next = ui.render()
  const alerts = findAll(next, node => node.type === 'p' && node.props.role === 'alert').map(textOf)
  assert.equal(alerts.filter(message => message.includes('已有同名场景')).length, 1, 'the open new-scene editor flags its duplicate name')
  assert.equal(saveButton(next).props.disabled, true)
  byField(next, 'groupLabel').props.onChange({ target: { value: '代码评审' } })
  next = ui.render()
  assert.equal(findAll(next, node => node.type === 'p' && node.props.role === 'alert' && node.props.className === 'dsh-po-error').length, 1, 'only the still-empty rewrite requirement remains flagged')
  byField(next, 'groupPrompt').props.onChange({ target: { value: '只评审改动，不重写整个方案。' } })
  next = ui.render()
  assert.equal(findAll(next, node => node.type === 'p' && node.props.role === 'alert').length, 0)
  assert.equal(saveButton(next).props.disabled, false)
  ui.dispose()
})

test('deleting an existing selected scene stages the removal and moves selection to a remaining scene in the same save', async () => {
  const groups = [
    { id: 'weekly', label: '周报', description: '整理周报。', triggers: ['写周报'], prompt: '## 周报\n只写进展。' },
    { id: 'review', label: '评审', description: '整理评审意见。', triggers: ['评审方案'], prompt: '## 评审\n先说风险。' },
  ]
  const { ui, tree } = await mount({ selectedGroupId: 'weekly', groupsJson: JSON.stringify(groups) })
  assert.equal(byField(tree, 'selectedGroupId').props.value, 'weekly')
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  assert.equal(byAction(next, 'edit-group').length, 2)
  byAction(next, 'edit-group')[0].props.onClick()
  next = ui.render()
  assert.equal(byField(next, 'groupLabel').props.value, '周报')
  assert.equal(oneByAction(next, 'delete-group').props.disabled, false)
  oneByAction(next, 'delete-group').props.onClick()
  next = ui.render()
  assert.equal(byField(next, 'selectedGroupId').props.value, 'review')
  assert.equal(byAction(next, 'edit-group').length, 1)
  assert.equal(saveButton(next).props.disabled, false)
  assert.equal(ui.snapshot.value.selectedGroupId, 'weekly', 'deleting is only staged until Save')
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.deepEqual(ui.mutateCalls[0].ops.map(op => op.path[0]), ['groupsJson', 'selectedGroupId'])
  assert.equal(ui.snapshot.value.selectedGroupId, 'review')
  assert.deepEqual(parsePromptGroups(ui.snapshot.value.groupsJson).map(group => group.id), ['review'])
  assert.equal(saveButton(next).props.disabled, true)
  ui.dispose()
})

test('preview is read-only, shows saved totals and rules, and switches between readable and raw forms', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-preview').props.onClick()
  let next = ui.render()
  const total = findAll(next, node => node.props?.['data-dsh-po-preview-total'] !== undefined)[0]
  const breakdown = findAll(next, node => node.props?.['data-dsh-po-preview-breakdown'] !== undefined)[0]
  assert.match(textOf(total), /^共 \d+ 字符$/)
  assert.match(textOf(breakdown), /通用改写规则 \d+ 字符 \+ 场景部分 \d+ 字符（1 个场景）/)
  assert.ok(textOf(next).includes('仅展示「智能场景」按已保存设置合并后的提示词'))
  assert.ok(textOf(next).includes('固定其他场景时，实际发送的提示词只包含所选场景'), 'preview scope is explicit when another default scene is selected')
  assert.equal(findAll(next, node => node.props?.['data-dsh-po-preview-raw'] !== undefined).length, 0)
  const readable = findAll(next, node => node.props?.['data-dsh-po-preview-view'] === 'readable')[0]
  const raw = findAll(next, node => node.props?.['data-dsh-po-preview-view'] === 'raw')[0]
  assert.equal(readable.props['aria-pressed'], true)
  assert.equal(raw.props['aria-pressed'], false)

  raw.props.onClick()
  next = ui.render()
  assert.equal(findAll(next, node => node.props?.['data-dsh-po-preview-view'] === 'raw')[0].props['aria-pressed'], true)
  const rawText = findAll(next, node => node.props?.['data-dsh-po-preview-raw'] !== undefined)[0]
  assert.ok(textOf(rawText).includes('## '), 'raw form preserves Markdown markers')
  assert.equal(ui.snapshot.value.systemPrompt, '', 'switching view never edits settings')
  assert.equal(saveButton(next).props.disabled, true)

  oneByAction(next, 'toggle-standard').props.onClick()
  next = ui.render()
  byField(next, 'systemPrompt').props.onChange({ target: { value: '只保留一个尚未保存的规则草稿。' } })
  next = ui.render()
  assert.equal(findAll(next, node => node.props?.['data-dsh-po-preview-total'] !== undefined).length, 1)
  assert.equal(textOf(findAll(next, node => node.props?.['data-dsh-po-preview-total'] !== undefined)[0]), textOf(total), 'preview still reflects saved settings, not the draft')
  assert.equal(ui.mutateCalls.length, 0)
  ui.dispose()
})

test('read-only, loading and unavailable states never offer a writable control', async () => {
  const definition = await loadClientDefinition()
  const readOnly = mountSettings(definition, { status: 'ready', writable: false, revision: 1, value: defaults() })
  const readTree = readOnly.render()
  assert.ok(textOf(readTree).includes('当前配置为只读'))
  assert.equal(oneByAction(readTree, 'settings-auto').props.disabled, true)
  assert.equal(byField(readTree, 'selectedGroupId').props.disabled, true)
  assert.equal(saveButton(readTree).props.disabled, true)
  assert.equal(oneByAction(readTree, 'restore-defaults').props.disabled, true)
  readOnly.dispose()

  const loading = mountSettings(definition, { status: 'loading', writable: false, value: undefined })
  assert.equal(textOf(loading.render()).trim(), '正在读取提示词优化设置…')
  loading.dispose()

  const unavailable = mountSettings(definition, { status: 'unavailable', writable: false, value: undefined })
  const unavailableTree = unavailable.render()
  assert.ok(textOf(unavailableTree).includes('无法读取提示词优化设置'))
  assert.equal(findAll(unavailableTree, node => node.props?.role === 'alert').length, 1)
  unavailable.dispose()
})
