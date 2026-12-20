import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  MAX_GROUP_TRIGGERS_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, findPromptGroup, getBuiltinPromptGroups,
  isSmartGroupId, normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup, resolveSmartPrompt,
  serializePromptGroups,
} from '../src/host/prompt-files.js'

test('the smart prompt follows RISEN, stays within budget and carries the intent, hierarchy and list contracts', () => {
  assert.equal(DEFAULT_SMART_PROMPT.length, 1365)
  assert.ok(DEFAULT_SMART_PROMPT.length <= 1366, 'the production prompt stays within its confirmed character budget')
  const headings = [...DEFAULT_SMART_PROMPT.matchAll(/^## .+$/gm)].map(match => match[0])
  assert.deepEqual(headings, ['## R · Role（角色）', '## I · Instructions（指令）', '## S · Steps（步骤）', '## E · End goal（目标）', '## N · Narrowing（限制）', '## 场景选择与融合', '## 支持场景'])
  for (const key of [
    '你是 dsh 的需求优化器、资深需求分析师', '只优化待发送文本，不执行原任务或产出原任务要求的交付物，除非原文明确要求',
    '准确传达原意，再让表达清晰、自然',
    '一次成型，不追问。把原文改得清晰、准确、可直接发送', '可润色清楚但普通的措辞，只改表达，不改变任务、原意或列表类型', '必要时按限制理顺层级，不做无收益重写',
    '仅在内部按顺序判断，不输出过程',
    '1. 读懂：判断原文的任务、对象和期望回应，分清明确要求、背景、举例与猜测，留意歧义、错漏、语气和条目从属。',
    '2. 定改法：逐处选择保留、润色、纠错或补全。普通但清楚的表达可顺句或去重复，不逐词替换同义词；拿不准就保留原意，不扩大范围。',
    '3. 改写：先纠明确错误、消除歧义、补关键缺口，再做必要润色；删去重复和多余铺垫，长内容按限制分条、排层级。',
    '4. 核验：对照原文检查有无意思偏移、无关新增、格式或层级错误；有则改回，确认只输出成品。',
    '成品可直接发送：接收方知道要做什么或回应什么，原文意思不变', '约80–160字，通常不超过240字，不强求用满',
    '最多约600字，原文更长且信息必要以保真为先', '同一意思只说一次，不写总结式收尾',
    '保真：不改变任务类型、动作、对象、数字、日期、范围、条件、因果、责任主体和确定程度', '“必须/建议/可能”、否定、指代及整体与举例不得走样',
    '纠错限于错别字、病句、概念混淆和明显错误', '无可靠依据时改为中性准确的说法，不把不确定内容改成另一事实',
    '边界：不编造事实，不替用户定方案、流程、字段、阈值或验收；推断只写成建议或可调默认', '不加角色、场景、交付物、客套、承诺、占位或新事实',
    '原文前提不合理或做不到时，改成可行且保留真实意图的表述，必要时简短提醒风险，不说教、不盲从',
    '结构：任务列表、步骤、需求条目保留原结构、顺序和分项，不合并、不拆散、不套模板', '原文是说明、分析、评审或写需求，不改成直接执行',
    '语言：专业、自然、克制；跟随原文语言，中文简体，不加人设、前后缀、解释或自检，只输出成品',
    '格式：纯文本，不用 # 标题、加粗、表格、代码块、链接或装饰符号；各段直接换行，不留空行，普通段落不缩进',
    '分条：整段较长、多项信息密集难读，或需逐项回答多个问题时，才用无序或有序列表，一项一个意思',
    '短句、连贯说明、简短并列、已清楚分段的文字保持原样', '列表用“- ”或“1. ”等标记，同级同类型，不把“- ”改成编号',
    '层级：子项另起一行，同级对齐，每深入一级缩进4个空格；父项保留原类型，子项用自身类型',
    '原文未缩进但语义明显从属的（如“具体要求如下”引出的条目及引导语），应一并归入所指父项下；真正并列的列表不强行嵌套',
    '## 场景选择与融合', '冲突时以本规则和用户要求为准', '## 支持场景', '{{scenes}}',
  ]) assert.ok(DEFAULT_SMART_PROMPT.includes(key), key)
  for (const gone of [
    '## 待优化正文', '## 待优化原文', '{{input}}', '不设固定字数范围', '不做纠错', '必须补全五要素',
    '## T · Task（任务）', '## R · Result（结果要求）', '## T · Tip（质量原则）',
    '一般需求约 100–200 字', '最多约 800 字', '只输出优化后的纯文本：不用 Markdown 标记',
    '有3项及以上并列要点', '先理解，再改写', '通读全文，分清真正要求',
    '不用 # 标题、加粗、表格、代码块、链接或装饰符号；各段直接换行，不留空行或首行缩进', '不留空行或首行缩进',
  ]) {
    assert.equal(DEFAULT_SMART_PROMPT.includes(gone), false, gone)
  }
  assert.ok(DEFAULT_SMART_PROMPT.endsWith('## 支持场景\n\n{{scenes}}'), 'rules file ends with the scenes placeholder; nothing follows it')
})

test('the built-in dev scene prompt declares its own heading and only the bounded development-specific heuristic', () => {
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.id), ['dev'])
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.label), ['代码开发'])
  const byId = Object.fromEntries(DEFAULT_PROMPT_GROUPS.map(group => [group.id, group]))
  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.deepEqual(Object.keys(group), ['id', 'label', 'description', 'triggers', 'prompt', 'enabled'], group.label + ' schema')
    assert.equal(group.enabled, true, group.label + ' is enabled by default')
    assert.ok(group.description.length > 8 && group.description.length <= 40, group.label + ' summary length')
    assert.ok(Array.isArray(group.triggers) && group.triggers.length === 3, group.label + ' triggers')
    assert.ok(group.triggers.join('').length <= MAX_GROUP_TRIGGERS_CHARS, group.label + ' triggers bound')
    assert.equal(group.triggers.some(line => /不选|禁止|排除/.test(line)), false, group.label + ' triggers stay positive')
    assert.ok(group.prompt.length >= 140 && group.prompt.length <= 280, group.label + ' strategy length: ' + group.prompt.length)
    assert.ok(group.prompt.startsWith('## ' + group.label + '\n\n'), group.label + ' starts with its own ## heading followed by a blank line')
    assert.equal((group.prompt.match(/^#{1,6}[ \t]+/gm) || []).length, 1, group.label + ' owns exactly one Markdown heading')
    assert.equal(group.prompt.split(group.label).length - 1, 1, group.label + ' name appears only in its heading')
    assert.equal(group.prompt.includes('\n#'), false, group.label + ' body after the heading stays plain policy prose')
    assert.equal((group.prompt.match(/^\d+\. /gm) || []).length, 0, group.label + ' uses connected prose instead of atomized numbered fields')
    assert.equal(/[\w\u4e00-\u9fff]+字段：/.test(group.prompt), false, group.label + ' does not impose XX字段 templates')
    assert.equal((group.prompt.match(/[（）()【】\[\]]/gu) || []).length, 0, group.label + ' carries no parenthetical asides')
    assert.equal((group.prompt.match(/例如|比如|示例|举例/gu) || []).length, 0, group.label + ' carries no worked examples')
  }
  assert.ok(byId.dev.prompt.includes('不代做方案、写代码或追加工作项') && byId.dev.prompt.includes('功能想法仅在必要时，择要写清目标用户、使用场景、核心结果、关键边界或验收，不预设技术方案、不堆字段') && byId.dev.prompt.includes('保留原动作、对象、数值、禁止项与原有结构，可顺表达、纠错、补必要限定或最小验证') && byId.dev.prompt.includes('不臆造接口路径、配置键、技术栈、工期或根因'))
  assert.ok(byId.dev.triggers.join('\n').length <= MAX_GROUP_TRIGGERS_CHARS, 'three development triggers stay within the runtime bound')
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
