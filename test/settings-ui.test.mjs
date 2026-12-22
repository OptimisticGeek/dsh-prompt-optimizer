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

test('default page groups settings into two clear feature sections with five collapsed editors, one save and one global reset', async () => {
  const { ui, tree } = await mount()
  assert.equal(findAll(tree, node => node.props?.['data-dsh-prompt-optimizer'] === 'settings').length, 1)
  assert.deepEqual(findAll(tree, node => node.type === 'h3').map(textOf), ['输入框优化', '提示词专家'], 'top-level groups follow the two user-facing features, not internal storage or one giant daily section')
  assert.equal(findAll(tree, node => node.props?.className === 'dsh-po-settings-hero').length, 0)

  const copy = textOf(tree)
  for (const required of [
    '输入框优化', '发送前自动优化', '默认职业', '智能匹配（推荐）', '改写规则', '历史消息', '优化职业', '提示词预览',
    '提示词专家', '角色与工作规则', '只影响「提示词专家」会话模式，不影响输入框的 ✦ 内联优化',
    '关闭后发送原文', '自动选择最合适的职业', '内置默认', '只读',
  ]) assert.ok(copy.includes(required), `missing plain-language text: ${required}`)
  for (const jargon of ['总占用', '智能提示词和所有场景合并后的最终内容', '提示词专家提示词', '触发条件', '适用请求', '每行一条', '一句话简介', '智能场景', '优化场景', '默认场景', '日常使用', '按需定制']) {
    assert.equal(copy.includes(jargon), false, `obsolete or ambiguous group copy remains: ${jargon}`)
  }
  for (const retired of ['迭代评测设置', '默认迭代档位', '档位参数', '免打扰自动运行', '最坏调用数', '轻量快筛']) {
    assert.equal(copy.includes(retired), false, `withdrawn workflow copy remains in settings: ${retired}`)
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

  const inline = bySection(tree, 'inline')
  const expert = bySection(tree, 'expert')
  assert.ok(inline && expert)
  const inlineIds = ['standard', 'history', 'prompt-groups', 'smart-preview']
  const expertIds = ['expert-prompt']
  for (const id of [...inlineIds, ...expertIds]) assert.ok(findAll(inline, node => node.props?.['data-dsh-po-section'] === id).length > 0 || findAll(expert, node => node.props?.['data-dsh-po-section'] === id).length > 0, `${id} belongs to one visible feature group`)
  assert.deepEqual(findAll(inline, node => node.type === 'h3').map(textOf), ['输入框优化'])
  assert.deepEqual(findAll(expert, node => node.type === 'h3').map(textOf), ['提示词专家'])
  assert.equal(findAll(inline, node => node.props?.['data-dsh-po-section'] === 'expert-prompt').length, 0, 'prompt-expert settings do not leak into inline optimization')
  assert.equal(findAll(tree, node => node.props?.['data-dsh-po-section'] === 'iteration').length, 0, 'withdrawn iteration editor is not rendered')
  assert.equal(findAll(expert, node => ['standard', 'history', 'prompt-groups', 'smart-preview'].includes(node.props?.['data-dsh-po-section'])).length, 0, 'inline settings do not leak into the prompt-expert group')
  const serialized = JSON.stringify(tree)
  assert.ok(serialized.indexOf('"data-dsh-po-section":"inline"') < serialized.indexOf('"data-dsh-po-section":"expert"'))

  for (const [id, title] of [['standard', '改写规则'], ['history', '历史消息'], ['prompt-groups', '优化职业'], ['expert-prompt', '角色与工作规则'], ['smart-preview', '提示词预览']]) {
    const section = findAll(tree, node => node.props?.['data-dsh-po-section'] === id)[0]
    const toggle = findAll(section, node => node.type === 'button' && node.props['aria-expanded'] !== undefined)[0]
    assert.ok(toggle, `${id} has a disclosure control`)
    assert.equal(toggle.props['aria-expanded'], false, `${id} starts collapsed`)
    assert.ok(textOf(toggle).includes(title))
  }
  for (const field of ['systemPrompt', 'expertPrompt', 'history-maxRounds', 'history-userLabel', 'groupLabel', 'groupDescription', 'groupPrompt']) {
    assert.equal(byField(tree, field), undefined, `${field} stays out of the initial DOM`)
  }
  for (const field of ['iterationProfileId', 'iterationProfileName', 'casesMax', 'runsPerCase', 'maxIterations']) {
    assert.equal(findAll(tree, node => node.props?.['data-dsh-po-field'] === field).length, 0, `${field} belongs to the withdrawn workflow and is never rendered`)
  }

  assert.equal(saveButton(tree).props.disabled, true)
  assert.equal(textOf(saveButton(tree)), '保存')
  assert.equal(findAll(tree, node => node.type === 'button' && node.props['data-dsh-po-action'] === 'restore-defaults').length, 1)
  for (const removed of ['toggle-iteration', 'reset-iteration-profiles', 'settings-auto-iterate', 'new-iteration-profile', 'delete-iteration-profile']) {
    assert.equal(byAction(tree, removed).length, 0, `${removed} is withdrawn with the workflow`)
  }
  assert.equal(oneByAction(tree, 'restore-defaults').props.disabled, false)
  assert.equal(oneByAction(tree, 'restore-defaults').props['aria-expanded'], false)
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

test('history parameters are editable in one staged disclosure, validate inline, and save as a single historyConfigJson operation', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-history').props.onClick()
  let next = ui.render()
  const defaults = {
    'history-maxRounds': '2', 'history-agentTailChars': '300', 'history-relaxThresholdChars': '1000',
    'history-relaxedAgentTailChars': '500', 'history-maxTotalChars': '1500',
    'history-userLabel': '老板(用户)：', 'history-agentLabel': '员工(Agent)：', 'history-omissionMark': '…[前文已省略]',
  }
  for (const [field, value] of Object.entries(defaults)) assert.equal(String(byField(next, field).props.value), value)
  assert.ok(textOf(next).includes('内置默认'))
  assert.equal(textOf(next).includes('{{input}}'), true, 'panel explains the separate input variable')

  const edits = {
    'history-maxRounds': '4', 'history-agentTailChars': '220', 'history-relaxThresholdChars': '900',
    'history-relaxedAgentTailChars': '480', 'history-maxTotalChars': '1300',
    'history-userLabel': '老板：', 'history-agentLabel': '助手：', 'history-omissionMark': '',
  }
  for (const [field, value] of Object.entries(edits)) byField(next, field).props.onChange({ target: { value } })
  next = ui.render()
  assert.equal(saveButton(next).props.disabled, false)
  assert.ok(textOf(oneByAction(next, 'toggle-history')).includes('已自定义'))
  assert.equal(ui.mutateCalls.length, 0)
  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.equal(ui.mutateCalls.length, 1)
  assert.deepEqual(ui.mutateCalls[0].ops.map(op => op.path[0]), ['historyConfigJson'])
  assert.deepEqual(JSON.parse(ui.snapshot.value.historyConfigJson), {
    maxRounds: 4, agentTailChars: 220, relaxThresholdChars: 900, relaxedAgentTailChars: 480, maxTotalChars: 1300,
    userLabel: '老板：', agentLabel: '助手：', omissionMark: '',
  })
  assert.equal(saveButton(next).props.disabled, true)

  byField(next, 'history-relaxedAgentTailChars').props.onChange({ target: { value: '100' } })
  next = ui.render()
  assert.equal(byField(next, 'history-relaxedAgentTailChars').props['aria-invalid'], 'true')
  assert.match(textOf(next), /放宽后的字数不能小于默认保留字数/)
  assert.equal(saveButton(next).props.disabled, true, 'invalid history parameters cannot be saved')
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

test('role editor opens on demand, explains its fields, lists every built-in role and stages edits until save', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  assert.equal(byField(next, 'groupLabel'), undefined, 'scene fields stay collapsed until a scene is chosen')
  const cards = byAction(next, 'edit-group')
  assert.equal(cards.length, DEFAULT_PROMPT_GROUPS.length)
  for (const [index, group] of DEFAULT_PROMPT_GROUPS.entries()) assert.ok(textOf(cards[index]).includes(group.label))
  cards[0].props.onClick()
  next = ui.render()

  assert.equal(byField(next, 'groupLabel').props.value, DEFAULT_PROMPT_GROUPS[0].label)
  assert.ok(byField(next, 'groupDescription').props.value.length > 0)
  assert.ok(byField(next, 'groupPrompt').props.value.length > 0)
  assert.equal(byField(next, 'groupTriggers'), undefined, 'removed trigger field is not rendered')
  const copy = textOf(next)
  for (const label of ['职业名称', '功能说明', '可选', '职业改写要求', '「智能匹配」会根据任务内容', '只在选用这个职业时生效']) {
    assert.ok(copy.includes(label), `role editor explains: ${label}`)
  }
  for (const removed of ['适用请求', '每行一条', '触发条件', '一句话简介', '本场景']) assert.equal(copy.includes(removed), false, `removed trigger-oriented copy stays absent: ${removed}`)
  assert.equal(oneByAction(next, 'delete-group').props.disabled, false, 'a built-in scene can be removed while other scenes remain')
  assert.ok(copy.includes('修改后点页面底部的「保存」生效'))
  assert.equal(byField(next, 'groupLabel').props['aria-invalid'], 'false')

  byField(next, 'groupLabel').props.onChange({ target: { value: '工程开发' } })
  next = ui.render()
  byField(next, 'groupDescription').props.onChange({ target: { value: '把开发想法整理成清晰、能执行的职业要求。' } })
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
  assert.equal(group.description, '把开发想法整理成清晰、能执行的职业要求。')
  assert.equal('triggers' in group, false, 'saved role no longer contains trigger metadata')
  assert.ok(group.prompt.endsWith('补充：先列风险，再列验收。'))
  assert.equal(ui.snapshot.value.selectedGroupId, 'smart', 'editing a scene does not change the default selection')
  assert.equal(saveButton(saved).props.disabled, true)
  assert.equal(saveFeedback(saved).props['data-dsh-po-save-feedback'], 'saved')
  ui.dispose()
})

test('new role fills the staged draft, starts selected, validates inline and saves catalogue plus selection together', async () => {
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
  assert.match(textOf(saveFeedback(next)), /补全新职业|取消新建/)
  assert.equal(ui.mutateCalls.length, 0)

  byField(next, 'groupLabel').props.onChange({ target: { value: '工作周报策划师' } })
  next = ui.render()
  byField(next, 'groupDescription').props.onChange({ target: { value: '把零散进展整理成周报。' } })
  next = ui.render()
  byField(next, 'groupPrompt').props.onChange({ target: { value: '只保留进展、风险和下一步。' } })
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
  assert.equal(groups.length, DEFAULT_PROMPT_GROUPS.length + 1)
  assert.deepEqual(groups.slice(0, -1), DEFAULT_PROMPT_GROUPS, 'adding a scene keeps the six built-in scenes intact')
  assert.equal(groups.at(-1).id, newId)
  assert.equal(groups.at(-1).label, '工作周报策划师')
  assert.equal(groups.at(-1).description, '把零散进展整理成周报。')
  assert.equal(groups.at(-1).prompt, '只保留进展、风险和下一步。')
  assert.equal('triggers' in groups.at(-1), false)
  assert.equal(ui.snapshot.value.selectedGroupId, newId)
  assert.equal(saveButton(next).props.disabled, true)
  assert.equal(saveFeedback(next).props['data-dsh-po-save-feedback'], 'saved')
  assert.ok(textOf(next).includes(`${DEFAULT_PROMPT_GROUPS.length + 1} 个职业`))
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
  assert.equal(parsePromptGroups(ui.snapshot.value.groupsJson).length, DEFAULT_PROMPT_GROUPS.length)
  assert.equal(ui.snapshot.value.selectedGroupId, 'dev')
  assert.equal(ui.mutateCalls.length, 0)
  ui.dispose()
})

test('the only remaining role cannot be deleted and is kept with its hint visible', async () => {
  const { ui, tree } = await mount({ groupsJson: JSON.stringify([DEFAULT_PROMPT_GROUPS[0]]) })
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  assert.equal(byAction(next, 'edit-group').length, 1)
  byAction(next, 'edit-group')[0].props.onClick()
  next = ui.render()
  assert.equal(oneByAction(next, 'delete-group').props.disabled, true)
  assert.ok(textOf(next).includes('至少保留一个职业'))
  assert.ok(textOf(next).includes('1 个职业'))
  saveButton(next).props.onClick()
  assert.equal(ui.mutateCalls.length, 0)
  ui.dispose()
})

test('duplicate role names are flagged inline and block saving until the name is unique', async () => {
  const { ui, tree } = await mount()
  oneByAction(tree, 'toggle-scenes').props.onClick()
  let next = ui.render()
  oneByAction(next, 'new-group').props.onClick()
  next = ui.render()
  byField(next, 'groupLabel').props.onChange({ target: { value: DEFAULT_PROMPT_GROUPS[0].label } })
  next = ui.render()
  const alerts = findAll(next, node => node.type === 'p' && node.props.role === 'alert').map(textOf)
  assert.equal(alerts.filter(message => message.includes('已有同名职业')).length, 1, 'the open new-scene editor flags its duplicate name')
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
    { id: 'weekly', label: '周报', description: '整理周报。', prompt: '只写进展。' },
    { id: 'review', label: '评审', description: '整理评审意见。', prompt: '先说风险。' },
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
  assert.match(textOf(breakdown), new RegExp(`改写规则 \\d+ 字符 \\+ 职业部分 \\d+ 字符（${DEFAULT_PROMPT_GROUPS.length} 个职业）`))
  assert.ok(textOf(next).includes('仅展示「智能匹配」按已保存设置合并后的提示词'))
  assert.ok(textOf(next).includes('固定其他职业时，实际发送的提示词只包含所选职业'), 'preview scope is explicit when another default role is selected')
  assert.equal(textOf(next).includes('触发条件：'), false, 'preview no longer shows trigger conditions')
  assert.equal(textOf(next).includes('侧重点：'), false, 'preview no longer wraps roles in the old focus label')
  assert.ok(findAll(next, node => node.props?.className === 'dsh-po-readable-quote').length >= DEFAULT_PROMPT_GROUPS.length, 'preview exposes each role description as a blockquote')
  assert.ok(textOf(next).includes(DEFAULT_PROMPT_GROUPS[0].description), 'readable preview keeps the functional description text')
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
