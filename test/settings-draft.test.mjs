import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_EXPERT_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_SMART_PROMPT, MAX_EXPERT_PROMPT_CHARS, MAX_GROUP_DESCRIPTION_CHARS,
  MAX_GROUP_LABEL_CHARS, MAX_GROUP_PROMPT_CHARS, MAX_GROUP_TRIGGERS_CHARS, MAX_SYSTEM_PROMPT_CHARS,
  normalizeExpertPrompt, normalizeSystemPrompt, parsePromptGroups, serializePromptGroups,
} from '../src/client/prompt-assets.js'
import { checkSettingsDraft, conditionLength, conditionLines, createSettingsDraft } from '../src/client/settings-draft.js'

const freshValue = () => JSON.parse(JSON.stringify({
  optimizeBeforeSend: true,
  selectedGroupId: 'smart',
  systemPrompt: '',
  expertPrompt: '',
  groupsJson: '',
  systemPromptDefault: '',
  revision: 1,
}))

test('a fresh draft mirrors the accepted defaults and produces no write', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  assert.equal(draft.auto, true)
  assert.equal(draft.selectedGroupId, 'smart')
  assert.equal(draft.systemPrompt, normalizeSystemPrompt(DEFAULT_SMART_PROMPT))
  assert.equal(draft.expertPrompt, normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT))
  assert.equal(draft.groups.length, 1)
  assert.equal(draft.groups[0].id, 'dev')
  assert.equal(draft.groups[0].triggersText, DEFAULT_PROMPT_GROUPS[0].triggers.join('\n'))
  assert.deepEqual(draft.history, {
    maxRounds: 2, agentTailChars: 300, relaxThresholdChars: 1000, relaxedAgentTailChars: 500, maxTotalChars: 1500,
    userLabel: '老板(用户)：', agentLabel: '员工(Agent)：', omissionMark: '…[前文已省略]',
  })
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.dirty, false)
  assert.equal(checked.invalid, false)
  assert.deepEqual(checked.ops, [])
})

test('every everyday and prompt change is staged as one atomic operation list', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.auto = false
  draft.selectedGroupId = 'dev'
  draft.systemPrompt = `${draft.systemPrompt}\n\n## 额外要求\n称呼我时使用「你」。`
  draft.expertPrompt = `${draft.expertPrompt}\n\n## 额外角色要求\n先给结论。`
  draft.groups[0].description = '把开发想法整理成可以执行的需求。'
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.dirty, true)
  assert.equal(checked.invalid, false)
  assert.deepEqual(checked.ops.map(op => op.path[0]), ['optimizeBeforeSend', 'systemPrompt', 'expertPrompt', 'groupsJson', 'selectedGroupId'])
  assert.equal(checked.ops[0].value, false)
  assert.ok(checked.ops[1].value.includes('## 额外要求'))
  assert.ok(checked.ops[2].value.includes('## 额外角色要求'))
  assert.equal(parsePromptGroups(checked.ops[3].value)[0].description, '把开发想法整理成可以执行的需求。')
  assert.equal(checked.ops[4].value, 'dev')
})

test('whitespace-only differences do not dirty the form, and clearing or restoring the default stores blank', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.systemPrompt = `  ${normalizeSystemPrompt(DEFAULT_SMART_PROMPT)}\n\n  `
  draft.expertPrompt = `${normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT)}\n  `
  draft.groups[0].label += '   '
  draft.groups[0].triggersText += '\n\n'
  const same = checkSettingsDraft(value, draft)
  assert.equal(same.dirty, false)
  assert.deepEqual(same.ops, [])

  const custom = createSettingsDraft({ ...value, systemPrompt: '只回答结论。', expertPrompt: '你是严格的评审员。' })
  custom.systemPrompt = ''
  custom.expertPrompt = ''
  const cleared = checkSettingsDraft({ ...value, systemPrompt: '只回答结论。', expertPrompt: '你是严格的评审员。' }, custom)
  assert.equal(cleared.dirty, true)
  assert.equal(cleared.invalid, false)
  assert.deepEqual(cleared.ops, [
    { op: 'set', path: ['systemPrompt'], value: '' },
    { op: 'set', path: ['expertPrompt'], value: '' },
  ])

  const editedBack = createSettingsDraft(value)
  editedBack.systemPrompt = '临时修改'
  editedBack.systemPrompt = normalizeSystemPrompt(DEFAULT_SMART_PROMPT)
  assert.equal(checkSettingsDraft(value, editedBack).dirty, false, 'typing back to the built-in default needs no write')
})

test('overlong prompts are invalid and never produce a save', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.systemPrompt = '长'.repeat(MAX_SYSTEM_PROMPT_CHARS + 1)
  draft.expertPrompt = '长'.repeat(MAX_EXPERT_PROMPT_CHARS + 1)
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.dirty, true)
  assert.equal(checked.invalid, true)
})

test('scene drafts normalize names, summaries and trigger lines, and restore the built-in catalogue when unchanged', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.groups[0].label = '  代码开发  '
  draft.groups[0].description = '  把开发想法整理成清晰需求。  '
  draft.groups[0].triggersText = '  新增一个功能  或脚本  \n\n  排查报错\t与性能问题  \n'
  draft.groups[0].prompt = `  ${draft.groups[0].prompt}  `
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.invalid, false)
  assert.equal(checked.dirty, true)
  const [group] = checked.normalized.groups
  assert.equal(group.label, '代码开发')
  assert.equal(group.description, '把开发想法整理成清晰需求。')
  assert.deepEqual(group.triggers, ['新增一个功能 或脚本', '排查报错 与性能问题'])
  assert.equal(checked.ops[0].path[0], 'groupsJson')
  assert.deepEqual(JSON.parse(checked.ops[0].value)[0], group)

  // Saving the untouched built-in catalogue again canonicalizes to the empty string.
  const original = createSettingsDraft({ ...value, groupsJson: JSON.stringify(parsePromptGroups('')) })
  const restored = checkSettingsDraft({ ...value, groupsJson: JSON.stringify(parsePromptGroups('')) }, original)
  assert.equal(restored.dirty, false)
  assert.equal(serializePromptGroups(restored.normalized.groups), '')
})

test('required fields, duplicate names and every length limit are explained per scene field', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  const blankId = 'custom-new'
  draft.groups.push({ id: blankId, label: '', description: '', triggersText: '', prompt: '' })
  const blank = checkSettingsDraft(value, draft)
  assert.equal(blank.dirty, true)
  assert.equal(blank.invalid, true)
  assert.equal(blank.errors[blankId].label, '请填写场景名称。')
  assert.equal(blank.errors[blankId].prompt, '请填写这个场景的改写要求。')

  const duplicate = createSettingsDraft(value)
  duplicate.groups.push({ id: 'custom-two', label: DEFAULT_PROMPT_GROUPS[0].label, description: '', triggersText: '', prompt: '一套要求' })
  const duplicated = checkSettingsDraft(value, duplicate)
  assert.equal(duplicated.invalid, true)
  assert.equal(duplicated.errors.dev.label, '已有同名场景，请换一个名称。')
  assert.equal(duplicated.errors['custom-two'].label, '已有同名场景，请换一个名称。')

  const long = createSettingsDraft(value)
  long.groups[0].label = '长'.repeat(MAX_GROUP_LABEL_CHARS + 1)
  long.groups[0].description = '长'.repeat(MAX_GROUP_DESCRIPTION_CHARS + 1)
  long.groups[0].prompt = '长'.repeat(MAX_GROUP_PROMPT_CHARS + 1)
  long.groups[0].triggersText = `${'长'.repeat(MAX_GROUP_TRIGGERS_CHARS)}\n第二行`
  const limited = checkSettingsDraft(value, long)
  assert.equal(limited.invalid, true)
  assert.match(limited.errors.dev.label, /不能超过/)
  assert.match(limited.errors.dev.description, /不能超过/)
  assert.match(limited.errors.dev.triggers, /不能超过/)
  assert.match(limited.errors.dev.prompt, /不能超过/)
})

test('a new valid scene saves the catalogue before selecting it, and selection alone is an ordinary staged write', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  const id = 'custom-weekly'
  draft.groups.push({ id, label: '工作周报', description: '把零散进展整理成周报。', triggersText: '写本周周报\n总结项目进展', prompt: '## 工作周报\n只保留进展、风险和下一步。' })
  draft.selectedGroupId = id
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.invalid, false)
  assert.deepEqual(checked.ops.map(op => op.path[0]), ['groupsJson', 'selectedGroupId'])
  assert.equal(checked.ops[1].value, id)
  assert.equal(parsePromptGroups(checked.ops[0].value).at(-1).label, '工作周报')

  const onlySelection = createSettingsDraft(value)
  onlySelection.selectedGroupId = 'dev'
  assert.deepEqual(checkSettingsDraft(value, onlySelection).ops, [{ op: 'set', path: ['selectedGroupId'], value: 'dev' }])
})

test('history settings are validated per field, serialized as one setting, and restore to blank at built-in defaults', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.history.maxRounds = '3'
  draft.history.agentTailChars = '200'
  draft.history.relaxThresholdChars = '800'
  draft.history.relaxedAgentTailChars = '400'
  draft.history.maxTotalChars = '1200'
  draft.history.userLabel = '  老板： '
  draft.history.agentLabel = '助手：'
  draft.history.omissionMark = ''
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.invalid, false)
  assert.equal(checked.dirty, true)
  assert.deepEqual(checked.ops.map(op => op.path[0]), ['historyConfigJson'])
  assert.deepEqual(JSON.parse(checked.ops[0].value), {
    maxRounds: 3, agentTailChars: 200, relaxThresholdChars: 800, relaxedAgentTailChars: 400, maxTotalChars: 1200,
    userLabel: '老板：', agentLabel: '助手：', omissionMark: '',
  })

  const invalid = createSettingsDraft(value)
  invalid.history.relaxedAgentTailChars = '100'
  const blocked = checkSettingsDraft(value, invalid)
  assert.equal(blocked.dirty, true, 'an invalid edit unlocks inline feedback')
  assert.equal(blocked.invalid, true)
  assert.match(blocked.historyErrors.relaxedAgentTailChars, /不能小于/)
  assert.deepEqual(blocked.ops, [], 'invalid history values never produce a save operation')

  const customAccepted = { ...value, historyConfigJson: JSON.stringify({ maxRounds: 4 }) }
  const resetDraft = createSettingsDraft(customAccepted)
  assert.equal(resetDraft.history.maxRounds, 4)
  resetDraft.history.maxRounds = '2'
  const reset = checkSettingsDraft(customAccepted, resetDraft)
  assert.equal(reset.invalid, false)
  assert.deepEqual(reset.ops, [{ op: 'set', path: ['historyConfigJson'], value: '' }], 'returning every field to defaults stores blank')
})

test('trigger whitespace helpers agree with the stored scene format', () => {
  assert.deepEqual(conditionLines('  a   b \r\n\n c\t d '), ['a b', 'c d'])
  assert.equal(conditionLength(['a b', 'c d']), 7)
  assert.equal(conditionLength([]), 0)
})
