import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  MAX_GROUP_TRIGGERS_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, findPromptGroup, getBuiltinPromptGroups,
  isSmartGroupId, normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup, resolveSmartPrompt,
  serializePromptGroups,
} from '../src/host/prompt-files.js'

test('built-in smart prompt and scene assets satisfy the format contract without locking length, headings or wording', () => {
  assert.ok(DEFAULT_SMART_PROMPT.trim().length > 0)
  assert.ok(DEFAULT_SMART_PROMPT.includes('{{scenes}}'), 'the scene placeholder is the only required template insertion')
  assert.equal(DEFAULT_SMART_PROMPT.includes('{{input}}'), false, 'the input placeholder is code-owned')
  assert.equal(/^##[ \t]+待优化(?:正文|原文)[ \t]*$/mu.test(DEFAULT_SMART_PROMPT), false, 'editable rules cannot own the fixed input section')
  assert.ok(DEFAULT_PROMPT_GROUPS.length >= 1)
  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.equal(typeof group.id, 'string')
    assert.equal(typeof group.label, 'string')
    assert.equal(typeof group.description, 'string')
    assert.equal(Array.isArray(group.triggers), true)
    assert.equal(typeof group.prompt, 'string')
    assert.ok(group.label.trim().length > 0 && group.prompt.trim().length > 0)
    assert.ok(group.triggers.length > 0 && group.triggers.every(item => typeof item === 'string' && item.trim() !== ''))
    assert.equal(typeof group.enabled, 'boolean')
    assert.ok(group.prompt.startsWith('## ' + group.label + '\n\n'), 'scene format needs its own heading once')
  }
})

test('rendering accepts a completely different format-valid prompt strategy with different structure and length', () => {
  const alternateSmart = '只做这一件事：把结果写成三步。\n\n{{scenes}}\n\n不要加入其他章节。'
  const alternateGroups = [{ id: 'alt', label: '另一种结构', prompt: '## 另一种结构\n\n短段。\n\n- 只有一条要点。' }]
  const system = buildOptimizationSystemPrompt({ smartPrompt: alternateSmart, groups: alternateGroups })
  assert.ok(system.includes('只做这一件事：把结果写成三步。'))
  assert.ok(system.includes('短段。\n\n- 只有一条要点。'))
  assert.equal(system.includes('{{scenes}}'), false)
  assert.equal(system.includes('{{input}}'), false)
})

test('built-in scene objects expose the parsed front matter fields and fresh copies', () => {
  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.deepEqual(Object.keys(group), ['id', 'label', 'description', 'triggers', 'prompt', 'enabled'], group.id + ' schema')
  }
  assert.equal(DEFAULT_PROMPT_GROUPS[0].enabled, true, 'built-in scenes are enabled by default')
  const long = Array.from({ length: 20 }, (_, index) => '条件' + index + '很长的说明'.repeat(20))
  const [bounded] = parsePromptGroups(JSON.stringify([{ id: 'bounded', label: '受限', prompt: '正文', triggers: long }]))
  assert.ok(bounded.triggers.length < long.length, 'resource-bound list is clipped instead of overflowing')
  assert.ok(bounded.triggers.join('').length <= MAX_GROUP_TRIGGERS_CHARS)
})

test('an empty setting means the built-in default, and only a real difference is stored', () => {
  assert.equal(resolveSmartPrompt(''), DEFAULT_SMART_PROMPT)
  assert.equal(resolveSmartPrompt('   '), DEFAULT_SMART_PROMPT)
  assert.equal(resolveSmartPrompt('  我的规则  '), '我的规则')
  assert.equal(resolveSmartPrompt('我的规则\n\n## 待优化正文\n\n{{input}}'), '我的规则', 'legacy saved injection section is stripped')
  assert.equal(resolveSmartPrompt('我的规则\n\n## 待优化原文\n\n{{input}}'), '我的规则', 'either legacy heading is stripped from old saved rules')
  assert.equal(resolveSmartPrompt('## 待优化原文\n\n{{input}}'), DEFAULT_SMART_PROMPT, 'a saved prompt containing only the old wrapper falls back to built-in rules')
  assert.equal(serializePromptGroups(DEFAULT_PROMPT_GROUPS), '', 'the untouched catalogue is stored as empty')
  const custom = [{ id: 'custom', label: '自定义', description: '说明', triggers: ['触发'], prompt: '## 自定义\n\n规则' }]
  const stored = serializePromptGroups(custom)
  assert.notEqual(stored, '')
  assert.deepEqual(parsePromptGroups(stored).map(group => group.id), ['custom'])
  const copy = getBuiltinPromptGroups()
  const originalTriggerCount = DEFAULT_PROMPT_GROUPS[0].triggers.length
  copy[0].triggers.push('changed')
  assert.equal(DEFAULT_PROMPT_GROUPS[0].triggers.length, originalTriggerCount, 'built-in copies must not mutate the frozen defaults')
  assert.deepEqual(parsePromptGroups(DEFAULT_PROMPT_GROUPS_JSON), DEFAULT_PROMPT_GROUPS)
})

test('legacy custom groups stay readable; old exclusions and the virtual smart id are ignored', () => {
  const parsed = parsePromptGroups(JSON.stringify([
    { id: 'legal', label: '法务', description: '起草或审阅合同', exclusions: ['写代码'], prompt: '严谨审阅' },
    { id: 'academic', label: '学术', description: '论文写作', triggers: [' 写论文 ', '', '改论文'], exclusions: [' 写代码 '], prompt: '关注证据与引用' },
    { id: 'empty', label: '空', description: '', prompt: '规则' },
    { id: 'academic', label: '重复', prompt: 'x' },
    { id: 'smart', label: '伪智能', prompt: 'x' },
    { id: '', label: '空 id', prompt: 'x' },
    null,
    { id: 'no-prompt', label: '缺提示词', prompt: '  ' },
  ]))
  assert.deepEqual(parsed, [
    { id: 'legal', label: '法务', description: '起草或审阅合同', triggers: ['起草或审阅合同'], prompt: '严谨审阅', enabled: true },
    { id: 'academic', label: '学术', description: '论文写作', triggers: ['写论文', '改论文'], prompt: '关注证据与引用', enabled: true },
    { id: 'empty', label: '空', description: '', triggers: [], prompt: '规则', enabled: true },
  ])
  for (const value of parsed) assert.equal('exclusions' in value, false)
  for (const raw of ['not json', '[]', {}, { schemaVersion: 7, groups: [] }, null]) assert.deepEqual(parsePromptGroups(raw), DEFAULT_PROMPT_GROUPS)
})

test('trigger conditions are bounded and normalized to one line per condition', () => {
  const long = Array.from({ length: 20 }, (_, index) => '条件' + index + '很长的说明'.repeat(20))
  const [group] = parsePromptGroups(JSON.stringify([{ id: 'x', label: 'X', prompt: '规则', triggers: long }]))
  assert.ok(group.triggers.length < long.length)
  assert.ok(group.triggers.join('').length <= MAX_GROUP_TRIGGERS_CHARS)
  assert.equal(group.triggers.some(item => /\n|\r/.test(item)), false)
  const [single] = parsePromptGroups(JSON.stringify([{ id: 'x', label: 'X', prompt: '规则', triggers: ['  第一行\n第二行  '] }]))
  assert.deepEqual(single.triggers, ['第一行 第二行'])
})

test('smart is the virtual default; an unknown id falls back to the first available scene', () => {
  const first = DEFAULT_PROMPT_GROUPS[0]
  assert.equal(isSmartGroupId('smart'), true)
  assert.equal(isSmartGroupId('smart-v2'), false)
  assert.equal(isSmartGroupId('none'), false)
  assert.equal(findPromptGroup(DEFAULT_PROMPT_GROUPS, first.id).id, first.id)
  assert.equal(findPromptGroup(DEFAULT_PROMPT_GROUPS, 'missing').id, first.id)
  assert.deepEqual(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'smart'), { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL })
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, first.id).label, first.label)
  assert.equal(DEFAULT_PROMPT_GROUPS.some(group => group.id === 'smart' || group.id === 'none' || group.label === '通用'), false)
  assert.equal(DEFAULT_SELECTED_GROUP_ID, SMART_GROUP_ID)
})

test('smart injects every scene at the scene placeholder; a concrete scene injects only that scene through the same prompt', () => {
  const groups = getBuiltinPromptGroups()
  const first = groups[0]
  const allScenes = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups })
  const smart = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: SMART_GROUP_ID })
  assert.equal(smart, allScenes, 'smart is the explicit all-scenes mode')
  assert.equal(smart.includes('{{scenes}}'), false, 'the scenes placeholder is always resolved')
  assert.equal(smart.includes('## 待优化'), false, 'neither input heading is part of the system message')
  assert.equal(smart.includes('{{input}}'), false, 'no input placeholder leaks into system')
  for (const group of groups) {
    const [heading, ...rest] = group.prompt.split('\n')
    const body = rest.join('\n').trim()
    assert.equal(heading, '## ' + group.label)
    const block = '### ' + group.label + '\n\n触发条件：\n' + group.triggers.map(line => '- ' + line).join('\n') + '\n\n侧重点：\n\n' + body
    assert.ok(smart.includes(block), 'smart mode demotes the authored heading to ### and includes the parsed triggers and body')
    assert.equal(smart.split('### ' + group.label).length - 1, 1, group.label + ' injected scene heading appears once')
    assert.equal(smart.split('\n' + heading + '\n').length - 1, 0, group.label + ' does not inject a second ## title')
    const focused = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: group.id })
    assert.ok(focused.includes(block), 'concrete mode renders only the selected scene profile for ' + group.label)
    assert.equal(focused.split('### ' + group.label).length - 1, 1)
    for (const other of groups) {
      if (other.id !== group.id) assert.equal(focused.includes('### ' + other.label), false, group.label + ' must not inject ' + other.label)
    }
  }
  const twoGroups = [first, { id: 'qa', label: '软件测试', description: '测试', triggers: ['要设计或评估测试时'], prompt: '## 软件测试\n\n规则' }]
  const smartTwo = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: twoGroups })
  const focusedTwo = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: twoGroups, groupId: first.id })
  assert.equal(smartTwo.includes('### 软件测试'), true)
  assert.equal(focusedTwo.length < smartTwo.length, true)
  assert.equal(focusedTwo.includes('### 软件测试'), false)
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: [] }), '基础')
  assert.ok(buildOptimizationSystemPrompt({ smartPrompt: '  ', groups, groupId: first.id }).includes('### ' + first.label + '\n\n触发条件：'))
})

test('a legacy description is still usable as a trigger; heading-less custom scenes receive one generated ### label', () => {
  const groups = [{ id: 'multi', label: '多行', description: '合同写作', prompt: '第一行\n第二行' }]
  const expectedProfile = '### 多行\n\n触发条件：\n- 合同写作\n\n侧重点：\n\n第一行\n第二行'
  const smart = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups })
  assert.ok(smart.includes(expectedProfile))
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: JSON.stringify(groups) }), smart)
  const focused = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups, groupId: 'multi' })
  assert.ok(focused.includes(expectedProfile))
})

test('authored/custom scene headings are preserved without duplicate titles, and other nested headings survive', () => {
  const smartPrompt = '基础'
  const legacy = [{ id: 'review', label: '审查', description: '合同写作', prompt: '## 审查\n### 检查项\n只看事实。' }]
  const focused = buildOptimizationSystemPrompt({ smartPrompt, groups: legacy, groupId: 'review' })
  assert.ok(focused.includes('### 审查\n\n触发条件：\n- 合同写作\n\n侧重点：\n\n#### 检查项\n只看事实。'))
  const smart = buildOptimizationSystemPrompt({ smartPrompt, groups: legacy })
  assert.ok(smart.includes('### 审查\n\n触发条件：\n- 合同写作\n\n侧重点：\n\n#### 检查项\n只看事实。'), 'the authored title is demoted to ### and body headings stay below it')
  const different = [{ id: 'rules', label: '自定义规则', prompt: '## 特别规则\n保留这句。' }]
  const differentFocused = buildOptimizationSystemPrompt({ smartPrompt, groups: different, groupId: 'rules' })
  assert.ok(differentFocused.includes('### 特别规则\n\n侧重点：\n\n保留这句。'))
  const differentSmart = buildOptimizationSystemPrompt({ smartPrompt, groups: different })
  assert.ok(differentSmart.includes('### 特别规则\n\n侧重点：\n\n保留这句。'), 'an authored different heading is reused instead of adding a second label')
  assert.equal(differentSmart.includes('### 自定义规则'), false)
  const onlyHeading = [{ id: 'empty', label: '只有标题', prompt: '## 只有标题' }]
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt, groups: onlyHeading, groupId: 'empty' }).split('### 只有标题').length - 1, 1)
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt, groups: onlyHeading }).split('### 只有标题').length - 1, 1)
})
test('the user message always ends with the code-owned ## 待优化原文 section, regardless of template or options', () => {
  const fixed = '## 待优化原文\n\n帮我写PRD'
  assert.equal(buildOptimizationUserPrompt('帮我写PRD'), fixed)
  assert.equal(buildOptimizationUserPrompt('帮我写PRD', { smartPrompt: DEFAULT_SMART_PROMPT }), fixed)
  const focusedOptions = buildOptimizationUserPrompt('给接口加分页', { smart: false, sceneLabel: '任意场景标签' })
  assert.equal(focusedOptions, '## 待优化原文\n\n给接口加分页', 'scene choice never changes or removes the fixed input suffix')
  const legacyCustom = '自定义规则\n\n## 待优化正文\n\n请改写下面内容：{{input}}'
  assert.equal(buildOptimizationUserPrompt('给接口加分页', { smartPrompt: legacyCustom }), '## 待优化原文\n\n给接口加分页', 'custom rules cannot customize the input wrapper')
  assert.equal(buildOptimizationUserPrompt('给接口加分页', { smartPrompt: '没有注入段的自定义规则' }), '## 待优化原文\n\n给接口加分页')
  const tricky = '  原文含 "内部引号"、**Markdown** 与\n换行  '
  const injected = buildOptimizationUserPrompt(tricky)
  assert.equal(injected, '## 待优化原文\n\n' + tricky, 'the original is appended byte for byte')
  assert.equal(buildOptimizationUserPrompt('原样 {{input}} $&'), '## 待优化原文\n\n原样 {{input}} $&', 'the suffix is not re-interpolated')
})

test('the fixed input suffix is owned by code and cannot be overridden by any saved smart prompt', () => {
  const customPrompts = [
    '我的规则',
    '我的规则 {{scenes}}\n\n## 待优化正文\n\n请按旧模板：{{input}}',
    '我的规则 {{scenes}}\n\n## 待优化原文\n\n{{input}}',
  ]
  for (const smartPrompt of customPrompts) {
    assert.equal(buildOptimizationUserPrompt('真实原文', { smartPrompt }), '## 待优化原文\n\n真实原文', smartPrompt)
  }
})

test('normalizeSystemPrompt only trims the editable standard', () => {
  assert.equal(normalizeSystemPrompt('\uFEFF  第一行\n第二行  \n'), '第一行\n第二行')
  assert.equal(normalizeSystemPrompt('  我的自定义规则  '), '我的自定义规则')
  assert.equal(normalizeSystemPrompt('   '), '')
})
