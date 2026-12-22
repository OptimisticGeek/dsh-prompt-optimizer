import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_EXPERT_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_SMART_PROMPT, MAX_EXPERT_PROMPT_CHARS, MAX_GROUP_DESCRIPTION_CHARS,
  MAX_GROUP_LABEL_CHARS, MAX_GROUP_PROMPT_CHARS, MAX_SYSTEM_PROMPT_CHARS,
  normalizeExpertPrompt, normalizeSystemPrompt, parsePromptGroups, serializePromptGroups,
} from '../src/client/prompt-assets.js'
import { checkSettingsDraft, createSettingsDraft } from '../src/client/settings-draft.js'

const freshValue = () => JSON.parse(JSON.stringify({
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
  assert.equal('auto' in draft, false, 'the retired automatic-optimization flag is neither editable nor read into drafts')
  assert.equal(draft.selectedGroupId, 'smart')
  assert.equal(draft.systemPrompt, normalizeSystemPrompt(DEFAULT_SMART_PROMPT))
  assert.equal(draft.expertPrompt, normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT))
  assert.equal(draft.groups.length, DEFAULT_PROMPT_GROUPS.length)
  assert.deepEqual(draft.groups.map(group => group.id), DEFAULT_PROMPT_GROUPS.map(group => group.id))
  assert.equal(draft.groups[0].id, 'dev')
  assert.equal(draft.groups[0].prompt, DEFAULT_PROMPT_GROUPS[0].prompt)
  assert.equal('triggersText' in draft.groups[0], false)
  assert.equal('triggers' in draft.groups[0], false)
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
  draft.selectedGroupId = 'dev'
  draft.systemPrompt = `${draft.systemPrompt}\n\n## 额外要求\n称呼我时使用「你」。`
  draft.expertPrompt = `${draft.expertPrompt}\n\n## 额外角色要求\n先给结论。`
  draft.groups[0].description = '把开发想法整理成可以执行的需求。'
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.dirty, true)
  assert.equal(checked.invalid, false)
  assert.deepEqual(checked.ops.map(op => op.path[0]), ['systemPrompt', 'expertPrompt', 'groupsJson', 'selectedGroupId'])
  assert.ok(checked.ops[0].value.includes('## 额外要求'))
  assert.ok(checked.ops[1].value.includes('## 额外角色要求'))
  assert.equal(parsePromptGroups(checked.ops[2].value)[0].description, '把开发想法整理成可以执行的需求。')
  assert.equal(checked.ops[3].value, 'dev')
})

test('independent left/right actions stage freely, clear retired markers and round-trip through save', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  assert.deepEqual([draft.leftMouseAction, draft.rightMouseAction], ['optimize', 'send'], 'defaults keep left optimize-only and right optimize-and-send')
  assert.equal(draft.sendDelayMs, '3000')
  draft.leftMouseAction = 'send'
  draft.rightMouseAction = 'optimize'
  const changed = checkSettingsDraft(value, draft)
  assert.equal(changed.invalid, false)
  assert.equal(changed.dirty, true)
  assert.deepEqual(changed.ops, [
    { op: 'set', path: ['optimizeMouseLeftAction'], value: 'send' },
    { op: 'set', path: ['optimizeMouseRightAction'], value: 'optimize' },
    { op: 'set', path: ['optimizeMouseStrategy'], value: '' },
    { op: 'set', path: ['optimizeMouseButtonsSwapped'], value: false },
  ])
  assert.deepEqual([changed.normalized.leftMouseAction, changed.normalized.rightMouseAction], ['send', 'optimize'])

  const saved = { ...value, optimizeMouseStrategy: '', optimizeMouseButtonsSwapped: false, optimizeMouseLeftAction: 'off', optimizeMouseRightAction: 'send', optimizeSendDelayMs: 1500 }
  const restored = createSettingsDraft(saved)
  assert.deepEqual([restored.leftMouseAction, restored.rightMouseAction], ['off', 'send'], 'one side can be off independently')
  assert.equal(restored.sendDelayMs, '1500')
  restored.leftMouseAction = 'send'
  restored.rightMouseAction = 'send'
  restored.sendDelayMs = '4500'
  assert.deepEqual(checkSettingsDraft(saved, restored).ops, [
    { op: 'set', path: ['optimizeMouseLeftAction'], value: 'send' },
    { op: 'set', path: ['optimizeMouseRightAction'], value: 'send' },
    { op: 'set', path: ['optimizeMouseStrategy'], value: '' },
    { op: 'set', path: ['optimizeMouseButtonsSwapped'], value: false },
    { op: 'set', path: ['optimizeSendDelayMs'], value: 4500 },
  ])
  restored.leftMouseAction = 'off'
  restored.rightMouseAction = 'off'
  restored.sendDelayMs = '1500'
  const bothOff = checkSettingsDraft(saved, restored)
  assert.equal(bothOff.invalid, false, 'both off is a valid free combination')
  assert.equal(bothOff.normalized.leftMouseAction, 'off')
  assert.equal(bothOff.normalized.rightMouseAction, 'off')
})

test('saved legacy presets and older swapped boolean migrate without a spurious save and are cleared on next action edit', () => {
  const value = freshValue()
  for (const [legacy, expected] of [
    [{ optimizeMouseStrategy: 'disabled' }, ['off', 'off']],
    [{ optimizeMouseStrategy: 'left-only' }, ['optimize', 'off']],
    [{ optimizeMouseStrategy: 'left-only-right-send' }, ['optimize', 'send']],
    [{ optimizeMouseStrategy: 'left-send-right-only' }, ['send', 'optimize']],
    [{ optimizeMouseButtonsSwapped: true }, ['send', 'optimize']],
  ]) {
    const legacyValue = { ...value, ...legacy }
    const migrated = createSettingsDraft(legacyValue)
    assert.deepEqual([migrated.leftMouseAction, migrated.rightMouseAction], expected)
    assert.equal(checkSettingsDraft(legacyValue, migrated).dirty, false, `${JSON.stringify(legacy)} is understood without saving`)
  }
  const legacy = { ...value, optimizeMouseStrategy: 'left-send-right-only', optimizeMouseButtonsSwapped: true }
  const migrated = createSettingsDraft(legacy)
  migrated.leftMouseAction = 'optimize'
  migrated.rightMouseAction = 'optimize'
  assert.deepEqual(checkSettingsDraft(legacy, migrated).ops, [
    { op: 'set', path: ['optimizeMouseLeftAction'], value: 'optimize' },
    { op: 'set', path: ['optimizeMouseRightAction'], value: 'optimize' },
    { op: 'set', path: ['optimizeMouseStrategy'], value: '' },
    { op: 'set', path: ['optimizeMouseButtonsSwapped'], value: false },
  ], 'saving new independent actions clears both legacy markers so they cannot override them on reload')
})

test('send review delay validates bounded whole milliseconds, stages numbers and blocks invalid values', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.sendDelayMs = '4500'
  let checked = checkSettingsDraft(value, draft)
  assert.equal(checked.invalid, false)
  assert.deepEqual(checked.ops, [{ op: 'set', path: ['optimizeSendDelayMs'], value: 4500 }])
  assert.equal(checked.normalized.sendDelayMs, 4500)
  draft.sendDelayMs = '0'
  assert.deepEqual(checkSettingsDraft(value, draft).ops, [{ op: 'set', path: ['optimizeSendDelayMs'], value: 0 }])
  draft.sendDelayMs = '60000'
  assert.equal(checkSettingsDraft(value, draft).invalid, false)
  for (const invalid of ['', '-1', '3.5', 'abc', '60001']) {
    draft.sendDelayMs = invalid
    checked = checkSettingsDraft(value, draft)
    assert.equal(checked.invalid, true, `${invalid} blocks save`)
    assert.match(checked.sendDelayError, /0–60000.*整数毫秒/)
    assert.equal(checked.ops.some(op => op.path[0] === 'optimizeSendDelayMs'), false, 'invalid delay never reaches the atomic write')
  }
})

test('whitespace-only differences do not dirty the form, and clearing or restoring the default stores blank', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.systemPrompt = `  ${normalizeSystemPrompt(DEFAULT_SMART_PROMPT)}\n\n  `
  draft.expertPrompt = `${normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT)}\n  `
  draft.groups[0].label += '   '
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

test('role drafts normalize names, functional descriptions and guidance, and restore the built-in catalogue when unchanged', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.groups[0].label = '  代码匠人  '
  draft.groups[0].description = '  把开发想法整理成清晰需求。  '
  draft.groups[0].prompt = `  ${draft.groups[0].prompt}  `
  const checked = checkSettingsDraft(value, draft)
  assert.equal(checked.invalid, false)
  assert.equal(checked.dirty, true)
  const [group] = checked.normalized.groups
  assert.equal(group.label, '代码匠人')
  assert.equal(group.description, '把开发想法整理成清晰需求。')
  assert.equal('triggers' in group, false, 'saved roles no longer contain trigger metadata')
  assert.deepEqual(Object.keys(group), ['id', 'label', 'description', 'prompt', 'enabled'])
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
  draft.groups.push({ id: blankId, label: '', description: '', prompt: '' })
  const blank = checkSettingsDraft(value, draft)
  assert.equal(blank.dirty, true)
  assert.equal(blank.invalid, true)
  assert.equal(blank.errors[blankId].label, '请填写改写角色名称。')
  assert.equal(blank.errors[blankId].prompt, '请填写这个改写角色的角色要求。')

  const duplicate = createSettingsDraft(value)
  duplicate.groups.push({ id: 'custom-two', label: DEFAULT_PROMPT_GROUPS[0].label, description: '', prompt: '一套要求' })
  const duplicated = checkSettingsDraft(value, duplicate)
  assert.equal(duplicated.invalid, true)
  assert.equal(duplicated.errors.dev.label, '已有同名改写角色，请换一个名称。')
  assert.equal(duplicated.errors['custom-two'].label, '已有同名改写角色，请换一个名称。')

  const long = createSettingsDraft(value)
  long.groups[0].label = '长'.repeat(MAX_GROUP_LABEL_CHARS + 1)
  long.groups[0].description = '长'.repeat(MAX_GROUP_DESCRIPTION_CHARS + 1)
  long.groups[0].prompt = '长'.repeat(MAX_GROUP_PROMPT_CHARS + 1)
  const limited = checkSettingsDraft(value, long)
  assert.equal(limited.invalid, true)
  assert.match(limited.errors.dev.label, /不能超过/)
  assert.match(limited.errors.dev.description, /功能说明不能超过/)
  assert.equal('triggers' in limited.errors.dev, false, 'removed trigger field has no validation')
  assert.match(limited.errors.dev.prompt, /不能超过/)
})

test('a new valid scene saves the catalogue before selecting it, and selection alone is an ordinary staged write', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  const id = 'custom-weekly'
  draft.groups.push({ id, label: '工作周报', description: '把零散进展整理成周报。', prompt: '只保留进展、风险和下一步。' })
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
