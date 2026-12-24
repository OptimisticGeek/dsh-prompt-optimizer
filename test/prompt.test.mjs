import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  SMART_GROUP_ID, SMART_GROUP_LABEL,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, findPromptGroup, getBuiltinPromptGroups,
  isSmartGroupId, normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup, resolveSmartPrompt,
  serializePromptGroups,
} from '../src/host/prompt-files.js'

test('built-in smart prompt and pure Markdown role assets satisfy the format contract without locking length or wording', () => {
  assert.ok(DEFAULT_SMART_PROMPT.trim().length > 0)
  assert.ok(DEFAULT_SMART_PROMPT.includes('{{scenes}}'), 'the historical placeholder token is the only required template insertion')
  assert.ok(DEFAULT_SMART_PROMPT.includes('## 职业'))
  assert.equal(DEFAULT_SMART_PROMPT.includes('触发条件'), false)
  assert.equal(DEFAULT_SMART_PROMPT.includes('{{input}}'), false, 'the input placeholder is code-owned')
  assert.equal(/^##[ \t]+待优化(?:正文|原文)[ \t]*$/mu.test(DEFAULT_SMART_PROMPT), false, 'editable rules cannot own the fixed input section')
  assert.equal(DEFAULT_PROMPT_GROUPS.length, 7)
  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.equal(typeof group.id, 'string')
    assert.equal(typeof group.label, 'string')
    assert.equal(typeof group.description, 'string')
    assert.equal(typeof group.prompt, 'string')
    assert.equal(typeof group.enabled, 'boolean')
    assert.ok(group.label.trim().length > 0 && group.description.trim().length > 0 && group.prompt.trim().length > 0)
    assert.equal('triggers' in group, false, 'trigger metadata is removed')
    assert.equal(group.prompt.startsWith('#'), false, 'guidance is stored without repeating the role title')
  }
})

test('built-in catalogue keeps code craftsmanship first and ships every role description, focus and output requirements', () => {
  const groups = getBuiltinPromptGroups()
  assert.deepEqual(groups.map(group => [group.id, group.label]), [
    ['dev', '代码匠人'],
    ['expression', '润色师'],
    ['report', '汇报策划师'],
    ['product', '产品操盘手'],
    ['ui', '界面画师'],
    ['bug-fix', '故障侦探'],
    ['comm', '沟通军师'],
  ])
  for (const group of groups) {
    assert.equal(group.enabled, true, group.label + ' is enabled by default')
    assert.ok(group.description.trim().length > 0, group.label + ' has a functional description')
    assert.ok(group.prompt.length > 20, group.label + ' has rewrite guidance')
  }
  for (const group of groups) {
    assert.match(group.prompt, /\n- [^\n]*重点：|\n- 功能与实现：/u, group.label + ' declares its focus')
  }
  for (const group of groups.slice(1)) {
    assert.ok(group.prompt.includes('- 输出要求：'), group.label + ' declares its output requirements')
  }
})

test('rendering accepts a completely different format-valid prompt strategy with different structure and length', () => {
  const alternateSmart = '只做这一件事：把结果写成三步。\n\n{{scenes}}\n\n不要加入其他章节。'
  const alternateGroups = [{ id: 'alt', label: '另一种结构', description: '另一种说明', prompt: '短段。\n\n- 只有一条要点。' }]
  const system = buildOptimizationSystemPrompt({ smartPrompt: alternateSmart, groups: alternateGroups })
  assert.ok(system.includes('只做这一件事：把结果写成三步。'))
  assert.ok(system.includes('### 另一种结构\n> 另一种说明\n\n短段。\n\n- 只有一条要点。'))
  assert.equal(system.includes('{{scenes}}'), false)
  assert.equal(system.includes('{{input}}'), false)
})

test('built-in role objects expose only stable fields and copies cannot mutate frozen defaults', () => {
  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.deepEqual(Object.keys(group), ['id', 'label', 'description', 'prompt', 'enabled'], group.id + ' schema')
  }
  assert.equal(DEFAULT_PROMPT_GROUPS[0].enabled, true, 'built-in roles are enabled by default')
  const copy = getBuiltinPromptGroups()
  copy[0].prompt += '（已修改）'
  assert.notEqual(DEFAULT_PROMPT_GROUPS[0].prompt, copy[0].prompt)
  assert.equal(DEFAULT_PROMPT_GROUPS[0].prompt.endsWith('（已修改）'), false, 'fresh copies must not mutate frozen defaults')
})

test('an empty setting means the built-in default, and only a real difference is stored', () => {
  assert.equal(resolveSmartPrompt(''), DEFAULT_SMART_PROMPT)
  assert.equal(resolveSmartPrompt('   '), DEFAULT_SMART_PROMPT)
  assert.equal(resolveSmartPrompt('  我的规则  '), '我的规则')
  assert.equal(resolveSmartPrompt('我的规则\n\n## 待优化正文\n\n{{input}}'), '我的规则', 'legacy saved injection section is stripped')
  assert.equal(resolveSmartPrompt('我的规则\n\n## 待优化原文\n\n{{input}}'), '我的规则', 'either legacy heading is stripped from old saved rules')
  assert.equal(resolveSmartPrompt('## 待优化原文\n\n{{input}}'), DEFAULT_SMART_PROMPT, 'a saved prompt containing only the old wrapper falls back to built-in rules')
  assert.equal(serializePromptGroups(DEFAULT_PROMPT_GROUPS), '', 'the untouched catalogue is stored as empty')
  const custom = [{ id: 'custom', label: '自定义', description: '说明', prompt: '只写规则。', enabled: true }]
  const stored = serializePromptGroups(custom)
  assert.notEqual(stored, '')
  assert.deepEqual(parsePromptGroups(stored), custom)
  assert.deepEqual(parsePromptGroups(DEFAULT_PROMPT_GROUPS_JSON), DEFAULT_PROMPT_GROUPS)
})

test('legacy custom roles stay readable while removed trigger and exclusion fields are ignored', () => {
  const parsed = parsePromptGroups(JSON.stringify([
    { id: 'legal', label: '法务', description: '起草或审阅合同', exclusions: ['写代码'], prompt: '严谨审阅' },
    { id: 'academic', label: '学术', description: '论文写作', triggers: [' 写论文 ', '', '改论文'], exclusions: [' 写代码 '], prompt: '关注证据与引用' },
    { id: 'old-shaped', label: '旧版职业', description: '旧说明', triggers: ['旧触发'], prompt: '## 旧版职业\n\n只保留正文。' },
    { id: 'empty', label: '空', description: '', prompt: '规则' },
    { id: 'academic', label: '重复', prompt: 'x' },
    { id: 'smart', label: '伪智能', prompt: 'x' },
    { id: '', label: '空 id', prompt: 'x' },
    null,
    { id: 'no-prompt', label: '缺提示词', prompt: '  ' },
  ]))
  assert.deepEqual(parsed, [
    { id: 'legal', label: '法务', description: '起草或审阅合同', prompt: '严谨审阅', enabled: true },
    { id: 'academic', label: '学术', description: '论文写作', prompt: '关注证据与引用', enabled: true },
    { id: 'old-shaped', label: '旧版职业', description: '旧说明', prompt: '只保留正文。', enabled: true },
    { id: 'empty', label: '空', description: '', prompt: '规则', enabled: true },
  ])
  for (const value of parsed) {
    assert.equal('exclusions' in value, false)
    assert.equal('triggers' in value, false)
  }
  for (const raw of ['not json', '[]', {}, { schemaVersion: 7, groups: [] }, null]) assert.deepEqual(parsePromptGroups(raw), DEFAULT_PROMPT_GROUPS)
})

test('smart is the virtual default with plain language label; an unknown id falls back to the first available role', () => {
  const first = DEFAULT_PROMPT_GROUPS[0]
  assert.equal(SMART_GROUP_LABEL, '智能匹配')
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

test('smart injects each role as a titled blockquote and guidance; a concrete role injects only itself without triggers', () => {
  const groups = getBuiltinPromptGroups()
  const first = groups[0]
  const smart = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: SMART_GROUP_ID })
  assert.equal(smart, buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups }), 'smart is the explicit all-roles mode')
  assert.equal(smart.includes('{{scenes}}'), false, 'the placeholder is always resolved')
  assert.equal(smart.includes('## 待优化'), false, 'neither input heading is part of the system message')
  assert.equal(smart.includes('{{input}}'), false, 'no input placeholder leaks into system')
  assert.equal(smart.includes('触发条件：'), false, 'trigger conditions are no longer injected')
  assert.equal(smart.includes('侧重点：'), false, 'roles are injected directly without the old wrapper label')
  assert.ok(smart.includes('## 精炼原则'), 'the code-owned refinement clause closes the assembled system prompt')
  assert.ok(smart.endsWith('- 回复只含成品本身，首字符即成品首字符：严禁「优化后」「以下是」「好的」「我已…」等前缀，严禁「（证据…）」「说明…」「以上…」等后缀、自述或过程性话语，严禁职业名头或角色标签。'), 'the anti-meta clause is the final block')
  for (const group of groups) {
    const block = `### ${group.label}\n> ${group.description}\n\n${group.prompt}`
    assert.ok(smart.includes(block), 'smart mode renders the role title, blockquote description and guidance for ' + group.label)
    assert.equal(smart.split('\n### ' + group.label + '\n').length - 1, 1, group.label + ' injected heading appears once')
    assert.equal(smart.includes('\n## ' + group.label), false, group.label + ' does not inject a duplicate ## title')
    const focused = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: group.id })
    assert.ok(focused.includes(block), 'concrete mode renders only the selected role for ' + group.label)
    assert.equal(focused.split('\n### ' + group.label + '\n').length - 1, 1)
    for (const other of groups) {
      if (other.id !== group.id) assert.equal(focused.includes('\n### ' + other.label + '\n'), false, group.label + ' must not inject ' + other.label)
    }
  }
  const twoGroups = [first, { id: 'qa', label: '软件测试', description: '测试', prompt: '规则' }]
  const smartTwo = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: twoGroups })
  const focusedTwo = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: twoGroups, groupId: first.id })
  assert.equal(smartTwo.includes('### 软件测试'), true)
  assert.equal(focusedTwo.length < smartTwo.length, true)
  assert.equal(focusedTwo.includes('### 软件测试'), false)
  const plain = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: [] })
  assert.ok(plain.startsWith('基础\n\n'), 'a custom prompt without the scenes placeholder keeps its own text first')
  assert.ok(plain.endsWith('## 精炼原则\n\n- 删除不影响含义的废话、重复与冗余修饰，只保留任务被正确理解与执行所必需的信息。\n- 不删除约束、变量、验收标准与结构标题；不把用户的术语改写成另一套术语。\n- 不为短而短：每处删减都应让含义更清晰，而不是字符数更少。\n- 输出仍是改写后的完整提示词本身，不复述精炼过程、不加解释或对照。\n- 回复只含成品本身，首字符即成品首字符：严禁「优化后」「以下是」「好的」「我已…」等前缀，严禁「（证据…）」「说明…」「以上…」等后缀、自述或过程性话语，严禁职业名头或角色标签。'), 'the refinement clause closes even the placeholder-less path')
  assert.ok(buildOptimizationSystemPrompt({ smartPrompt: '  ', groups, groupId: first.id }).includes('### ' + first.label + '\n> ' + first.description))
})

test('role rendering uses the separate label and description, omits an empty description, and demotes nested legacy headings', () => {
  const groups = [{ id: 'multi', label: '多行', description: '合同写作', prompt: '第一行\n第二行' }]
  const expectedProfile = '### 多行\n> 合同写作\n\n第一行\n第二行'
  const smart = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups })
  assert.ok(smart.includes(expectedProfile))
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: JSON.stringify(groups) }), smart)
  assert.ok(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups, groupId: 'multi' }).includes(expectedProfile))

  const legacy = [{ id: 'review', label: '审查', description: '合同写作', prompt: '## 审查\n### 检查项\n只看事实。' }]
  const focused = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: legacy, groupId: 'review' })
  assert.ok(focused.includes('### 审查\n> 合同写作\n\n#### 检查项\n只看事实。'))
  assert.ok(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: legacy }).includes('### 审查\n> 合同写作\n\n#### 检查项\n只看事实。'))

  const different = [{ id: 'rules', label: '自定义规则', description: '', prompt: '## 特别规则\n保留这句。' }]
  const differentFocused = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: different, groupId: 'rules' })
  assert.ok(differentFocused.includes('### 自定义规则\n\n#### 特别规则\n保留这句。'), 'label owns the generated title and legacy mismatched authored headings remain as demoted content')
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: different }).includes('### 自定义规则\n\n#### 特别规则'), true)

  const onlyHeading = [{ id: 'empty', label: '只有标题', description: '', prompt: '## 只有标题' }]
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: onlyHeading, groupId: 'empty' }).split('### 只有标题').length - 1, 1)
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: onlyHeading }).split('### 只有标题').length - 1, 1)
})

test('the user message always ends with the code-owned ## 待优化原文 section, regardless of template or options', () => {
  const fixed = '## 待优化原文\n\n帮我写PRD'
  assert.equal(buildOptimizationUserPrompt('帮我写PRD'), fixed)
  assert.equal(buildOptimizationUserPrompt('帮我写PRD', { smartPrompt: DEFAULT_SMART_PROMPT }), fixed)
  const focusedOptions = buildOptimizationUserPrompt('给接口加分页', { smart: false, roleLabel: '任意职业标签' })
  assert.equal(focusedOptions, '## 待优化原文\n\n给接口加分页', 'role choice never changes or removes the fixed input suffix')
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
