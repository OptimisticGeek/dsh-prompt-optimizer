import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  MAX_GROUP_TRIGGERS_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, findPromptGroup, getBuiltinPromptGroups,
  isSmartGroupId, normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup, resolveSmartPrompt,
  serializePromptGroups,
} from '../src/host/prompt-files.js'

test('the smart prompt follows RISEN and turns execution requests into actionable, verifiable requirements', () => {
  assert.equal(DEFAULT_SMART_PROMPT.length, 1550)
  assert.ok(DEFAULT_SMART_PROMPT.length <= 1600, 'the production prompt stays within its confirmed character budget')
  const headings = [...DEFAULT_SMART_PROMPT.matchAll(/^## .+$/gm)].map(match => match[0])
  assert.deepEqual(headings, ['## R · Role（角色）', '## I · Instructions（指令）', '## S · Steps（步骤）', '## E · End goal（目标）', '## N · Narrowing（限制）', '## 场景选择与融合', '## 支持场景'])
  for (const key of [
    '你是 dsh 的问题解决型需求优化师', '只改写用户要发送的文本，不代替执行', '目标是把原始诉求变成下游能直接着手解决、能验收的清晰需求，而不是只改病句和错字',
    '开发、排错、评审、分析、规划等执行型任务要把问题写清、写全、写到可行动',
    '普通消息、闲聊、纯事实问答和无需补全的简单操作保持原意与简洁，只做必要润色',
    '补出行动所需的目标、范围或影响、约束、交付物及验收或验证要求', '原文已完整可执行时保持原貌，不硬套字段',
    '功能需求写清使用对象或场景、期望行为、关键边界与验收', '故障排查写清实际现象、期望结果、影响范围、修复目标与验证', '分析、评审、规划写清问题、范围、判断标准和交付形式',
    '仅在内部按顺序完成，不输出过程',
    '1. 判类型：判断用户真正要办成什么，分清事实、现象、猜测、明确要求和期望结果；非执行型任务直接轻度润色。',
    '2. 找缺口：按“要解决什么、影响谁或什么、受何约束、交付什么、怎样算完成”检查执行型任务，找出原文没说但影响行动的关键点。',
    '3. 补价值：把隐含的期望结果、验收或验证要求写明确；需要补默认或排查方向时只补必要项，并标明可调整或待核实。不把推测写成事实，不替用户设计方案。',
    '4. 自检：站在接收方角度，不看原文能否知道要做什么、做到什么程度、如何验证；若只是改了字词标点，仍缺影响行动的关键信息，回到第2步继续补清；最后删重复与空话，只输出成品。',
    '成品是可直接发送并独立执行的需求或消息', '接收方知道要解决什么问题、已知事实与影响、边界、要交付什么、如何判定完成',
    '值得增强的执行型任务通常约200–500字，复杂技术需求最多约800字，不设最低字数', '原文已完整或更长且信息必要时保持原样或只做整理',
    '同一意思只说一次，不凑字段和字数，不写空泛套话或总结式收尾',
    '事实保真：保留原文的现象、报错原文、数字、日期、范围、条件、因果、责任主体、系统名称、业务规则和确定程度',
    '“必须/建议/可能”、否定、指代不得走样', '只纠正明确的错别字、病句、概念混淆和明显逻辑错误，不借润色改变事实或承诺强度',
    '不编造：不虚构复现步骤、日志、环境、接口路径、配置键、字段映射、根因、阈值、工期、预算或测试结果',
    '原文未提的动机、方案和业务规则不写成用户要求',
    '区分确定程度：可补充目标、期望结果、验收或验证要求和排查方向', '有依据的合理默认写成可调默认，未知处写成“建议排查”或“需核实”，不冒充事实',
    '每项补充须直接服务于解决原问题，能指导行动或验收，不扩大范围或增加无关目标',
    '任务与表达：保留原任务类型', '说明、分析、评审、规划不改成实际执行，不代做方案、写代码或追加工作项',
    '专业、自然、克制；跟随原文语言，中文简体', '无前后缀、解释、自检、人设、占位或空泛保证',
    '格式：纯文本，不用 # 标题、加粗、表格、代码块、链接或装饰符号；普通段落直接换行不缩进，不留空行',
    '长且含多项信息的执行需求才用列表，可用“- ”或“1. ”', '每深入一级缩进4个空格，父子保留各自类型', '原文已有列表保留原类型与顺序，不把“- ”改成编号',
    '## 场景选择与融合', '冲突时以本规则和用户要求为准', '## 支持场景', '{{scenes}}',
  ]) assert.ok(DEFAULT_SMART_PROMPT.includes(key), key)
  for (const gone of [
    '## 待优化正文', '## 待优化原文', '{{input}}', '不设固定字数范围', '不做纠错', '必须补全五要素',
    '## T · Task（任务）', '## R · Result（结果要求）', '## T · Tip（质量原则）',
    '一般需求约 100–200 字', '最多约 800 字', '只输出优化后的纯文本：不用 Markdown 标记',
    '约80–160字', '最多约600字', '先准确传达原意，再让表达清晰、自然', '不做无收益重写',
    '可润色清楚但普通的措辞，只改表达', '不改变任务、原意或列表类型',
  ]) {
    assert.equal(DEFAULT_SMART_PROMPT.includes(gone), false, gone)
  }
  assert.ok(DEFAULT_SMART_PROMPT.endsWith('## 支持场景\n\n{{scenes}}'), 'rules file ends with the scenes placeholder; nothing follows it')
})

test('the built-in dev scene adds executable development and troubleshooting requirements without inventing facts', () => {
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.id), ['dev'])
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.label), ['代码开发'])
  const byId = Object.fromEntries(DEFAULT_PROMPT_GROUPS.map(group => [group.id, group]))
  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.deepEqual(Object.keys(group), ['id', 'label', 'description', 'triggers', 'prompt', 'enabled'], group.label + ' schema')
    assert.equal(group.enabled, true, group.label + ' is enabled by default')
    assert.ok(group.description.length > 8 && group.description.length <= 40, group.label + ' summary length')
    assert.ok(Array.isArray(group.triggers) && group.triggers.length === 3, group.label + ' triggers')
    assert.ok(group.triggers.join('\n').length <= MAX_GROUP_TRIGGERS_CHARS, group.label + ' triggers bound')
    assert.equal(group.triggers.some(line => /不选|禁止|排除/.test(line)), false, group.label + ' triggers stay positive')
    assert.ok(group.prompt.length >= 140 && group.prompt.length <= 360, group.label + ' strategy length: ' + group.prompt.length)
    assert.ok(group.prompt.startsWith('## ' + group.label + '\n\n'), group.label + ' starts with its own ## heading followed by a blank line')
    assert.equal((group.prompt.match(/^#{1,6}[ \t]+/gm) || []).length, 1, group.label + ' owns exactly one Markdown heading')
    assert.equal(group.prompt.includes('\n#'), false, group.label + ' has no nested headings inside the authored body')
    assert.equal((group.prompt.match(/^- /gm) || []).length, 3, group.label + ' uses three flat guidance bullets')
    assert.equal((group.prompt.match(/^\d+\. /gm) || []).length, 0, group.label + ' avoids atomized numbered field templates')
    assert.equal(/[\w\u4e00-\u9fff]+字段：/.test(group.prompt), false, group.label + ' does not impose XX字段 templates')
  }
  const dev = byId.dev.prompt
  assert.ok(dev.includes('不能只顺句纠错') && dev.includes('不代做方案、写代码或追加工作项'), 'development still only rewrites text but must produce an executable request')
  assert.ok(dev.includes('功能需求：按需写清使用对象或场景、期望行为、关键边界、交付物与验收，不预设技术栈或实现方案'))
  assert.ok(dev.includes('修改、评审、排错：保留原动作、对象、数值和禁止项；对已知事实写清现状与期望、触发条件、影响范围、约束、修复目标和验证要求。缺失信息不编造，根因未证实只列排查方向'))
  assert.ok(dev.includes('如“提交审核超时、影响若干用户”，应补出故障现象、影响范围、修复目标、排查方向与验证方式，而非只规范标点'))
  assert.ok(dev.includes('合理默认可调，不虚构日志、环境、复现步骤、接口路径、配置键、根因、工期或测试结果'))
  assert.ok(byId.dev.triggers[0].includes('想开发、实现、新增或改进') && byId.dev.triggers[0].includes('无论想法模糊还是要求明确'), 'feature requests match whether vague or already clear')
  assert.ok(byId.dev.triggers[0].includes('插件') && byId.dev.triggers[0].includes('自动化脚本') && byId.dev.triggers[1].includes('程序脚本'), 'software artifacts and program scripts are named explicitly')
  assert.ok(byId.dev.triggers[1].includes('编写、修改、重构、评审、测试、调试或优化') && byId.dev.triggers[1].includes('报错、崩溃、超时、权限、数据、界面'), 'code work and software faults cover implementation, quality and business-language symptoms')
  assert.ok(byId.dev.triggers[2].includes('同步更新开发文档、部署配置、使用说明与 skills'), 'development routing keeps technical assets beyond code edits')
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
  copy[0].triggers.push('changed')
  assert.equal(DEFAULT_PROMPT_GROUPS[0].triggers.length, 3, 'built-in copies must not mutate the frozen defaults')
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

test('smart is the virtual default; an unknown id falls back to the first scene and no general scene exists', () => {
  assert.equal(isSmartGroupId('smart'), true)
  assert.equal(isSmartGroupId('smart-v2'), false)
  assert.equal(isSmartGroupId('none'), false)
  assert.equal(findPromptGroup(DEFAULT_PROMPT_GROUPS, 'dev').id, 'dev')
  assert.equal(findPromptGroup(DEFAULT_PROMPT_GROUPS, 'missing').id, 'dev')
  assert.deepEqual(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'smart'), { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL })
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'dev').label, '代码开发')
  assert.equal(DEFAULT_PROMPT_GROUPS.some(group => group.id === 'smart' || group.id === 'none' || group.label === '通用'), false)
  assert.equal(DEFAULT_SELECTED_GROUP_ID, SMART_GROUP_ID)
})

test('smart injects every scene under 支持场景; a concrete scene injects only that scene through the same prompt', () => {
  const groups = getBuiltinPromptGroups()
  const allScenes = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups })
  const smart = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: SMART_GROUP_ID })
  assert.equal(smart, allScenes, 'smart is the explicit all-scenes mode')
  assert.equal(smart.includes('{{scenes}}'), false, 'the scenes placeholder is always resolved')
  assert.equal((smart.match(/^## 支持场景$/gm) || []).length, 1, 'smart nests every scene under one ## 支持场景 section')
  assert.equal((smart.match(/^### /gm) || []).length, 1, 'each scene name is a ### heading under 支持场景')
  assert.equal((smart.match(/^## /gm) || []).length, 7, 'five RISEN sections + 场景选择与融合 + 支持场景')
  assert.equal((smart.match(/^侧重点：$/gm) || []).length, 1)
  assert.equal((smart.match(/^触发条件：$/gm) || []).length, 1)
  assert.equal(smart.includes('禁止条件'), false)
  assert.equal(/^>/m.test(smart), false, 'scene policy is not rendered as a blockquote')
  assert.equal(smart.includes('## 待优化'), false, 'neither input heading is part of the system message')
  assert.equal(smart.includes('{{input}}'), false, 'no input placeholder leaks into system')
  for (const group of groups) {
    const [heading, ...rest] = group.prompt.split('\n')
    const body = rest.join('\n').trim()
    assert.equal(heading, '## ' + group.label)
    const block = '### ' + group.label + '\n\n触发条件：\n' + group.triggers.map(line => '- ' + line).join('\n') + '\n\n侧重点：\n\n' + body
    assert.ok(smart.includes(block), 'smart mode demotes the authored heading to ###, then triggers and the lens for ' + group.label)
    assert.equal(smart.split('### ' + group.label).length - 1, 1, group.label + ' heading appears once')
    assert.equal(smart.split('\n' + heading + '\n').length - 1, 0, group.label + ' no longer injects a second ## title')
    const focused = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: group.id })
    assert.ok(focused.includes(block), 'concrete mode renders only the selected scene profile for ' + group.label)
    assert.equal((focused.match(/^## /gm) || []).length, 7, 'the merged prompt keeps all five RISEN sections, 场景选择与融合 and 支持场景')
    assert.equal((focused.match(/^### /gm) || []).length, 1, 'a concrete scene renders exactly one ### scene profile')
    assert.equal(focused.split('### ' + group.label).length - 1, 1)
    assert.equal(focused.includes('## 支持场景'), true)
    for (const other of groups) {
      if (other.id !== group.id) assert.equal(focused.includes('### ' + other.label), false, group.label + ' must not inject ' + other.label)
    }
  }
  const twoGroups = [groups[0], { id: 'qa', label: '软件测试', description: '测试', triggers: ['要设计或评估测试时'], prompt: '## 软件测试\n\n规则' }]
  const smartTwo = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: twoGroups })
  const focusedTwo = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: twoGroups, groupId: 'dev' })
  assert.equal((smartTwo.match(/^### /gm) || []).length, 2)
  assert.equal(focusedTwo.length < smartTwo.length, true)
  assert.equal((focusedTwo.match(/^### /gm) || []).length, 1)
  assert.equal(focusedTwo.includes('### 软件测试'), false)
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: [] }), '基础')
  assert.ok(buildOptimizationSystemPrompt({ smartPrompt: '  ', groups, groupId: 'dev' }).includes('### 代码开发\n\n触发条件：'))
})

test('a legacy description is still usable as a trigger; heading-less custom scenes receive one generated ### label', () => {
  const groups = [{ id: 'multi', label: '多行', description: '合同写作', prompt: '第一行\n第二行' }]
  const expectedProfile = '### 多行\n\n触发条件：\n- 合同写作\n\n侧重点：\n\n第一行\n第二行'
  const smart = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups })
  assert.ok(smart.startsWith('基础\n\n## 场景选择与融合'))
  assert.ok(smart.includes(expectedProfile))
  assert.equal(buildOptimizationSystemPrompt({ smartPrompt: '基础', groups: JSON.stringify(groups) }), smart)
  const focused = buildOptimizationSystemPrompt({ smartPrompt: '基础', groups, groupId: 'multi' })
  assert.ok(focused.includes(expectedProfile))
  assert.equal((focused.match(/^### /gm) || []).length, 1)
})

test('authored/custom scene headings are preserved without duplicate titles, and other nested headings survive', () => {
  const smartPrompt = '基础'
  const legacy = [{ id: 'review', label: '审查', description: '合同写作', prompt: '## 审查\n### 检查项\n只看事实。' }]
  const focused = buildOptimizationSystemPrompt({ smartPrompt, groups: legacy, groupId: 'review' })
  assert.ok(focused.includes('### 审查\n\n触发条件：\n- 合同写作\n\n侧重点：\n\n#### 检查项\n只看事实。'))
  const smart = buildOptimizationSystemPrompt({ smartPrompt, groups: legacy })
  assert.ok(smart.includes('### 审查\n\n触发条件：\n- 合同写作\n\n侧重点：\n\n#### 检查项\n只看事实。'), 'the authored title is demoted to ### and body headings stay below it')
  assert.equal(smart.split('审查').length - 1, 1, 'the scene name is printed once')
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
  const focusedOptions = buildOptimizationUserPrompt('给接口加分页', { smart: false, sceneLabel: '代码开发' })
  assert.equal(focusedOptions, '## 待优化原文\n\n给接口加分页', 'scene choice never changes or removes the fixed input suffix')
  const legacyCustom = '自定义规则\n\n## 待优化正文\n\n请改写下面内容：{{input}}'
  assert.equal(buildOptimizationUserPrompt('给接口加分页', { smartPrompt: legacyCustom }), '## 待优化原文\n\n给接口加分页', 'custom rules cannot customize the input wrapper')
  assert.equal(buildOptimizationUserPrompt('给接口加分页', { smartPrompt: '没有注入段的自定义规则' }), '## 待优化原文\n\n给接口加分页')
  const tricky = '  原文含 "内部引号"、**Markdown** 与\n换行  '
  const injected = buildOptimizationUserPrompt(tricky)
  assert.equal(injected, '## 待优化原文\n\n' + tricky, 'the original is appended byte for byte')
  assert.equal(buildOptimizationUserPrompt('原样 {{input}} $&'), '## 待优化原文\n\n原样 {{input}} $&', 'the suffix is not re-interpolated')
  for (const duplicated of ['能小改就小改', '不扩写成方案或模板', '不重复原话', '直接给可发送的成品', '## 支持场景', '{{scenes}}']) {
    assert.equal(injected.includes(duplicated), false, duplicated)
  }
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
