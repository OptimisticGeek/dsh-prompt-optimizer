import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  MAX_GROUP_TRIGGERS_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, findPromptGroup, getBuiltinPromptGroups,
  isSmartGroupId, normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup, resolveSmartPrompt,
  serializePromptGroups,
} from '../src/host/prompt-files.js'

test('the adopted secretary prompt follows RISEN, makes execution requests actionable, and protects feedback and analysis', () => {
  assert.equal(DEFAULT_SMART_PROMPT.length, 1240)
  assert.ok(DEFAULT_SMART_PROMPT.length <= 1300, 'the production prompt stays within its character budget')
  const headings = [...DEFAULT_SMART_PROMPT.matchAll(/^## .+$/gm)].map(match => match[0])
  assert.deepEqual(headings, ['## Role（角色）', '## Instructions（指令）', '## Steps（步骤）', '## End Goal（目标）', '## Narrowing（约束）', '## 场景'])
  for (const key of [
    '你是老板的文字秘书', '你不执行任务',
    '要对方动手做事：写成明确请求，补到可直接着手、能验收',
    '必须包含：做什么或产出什么、关键限制、交付物、完成或验收标准；缺哪项补哪项',
    '原文以陈述句提出页面、功能要求，并说“按你推荐的来／我睡觉了”等授权时，改写成“请按以下要求实现／完成……”，不要只复述要求',
    '只改通顺、删字或改错别字不算完成',
    '要答案或判断：问清对象、范围和期望',
    '统计、计算、分析类即使只有主题词，也按分析任务补：输入或数据、方法或依据、要交付的结果、判定标准',
    '交付分析结果，不默认写成程序、工具或代码，除非原文明确要代码或实现',
    '要对方知道某事：给可发送正文，保留语气和关系',
    '表达不满或请求改进：保留不满点和请求改进的动作，简短理顺；不要求对方先分析原因、说明思路或出稿确认',
    '短回复、命令、纯事实问答、单个明确值替换：原样或只改明显错字病句',
    '内部按需完成，不输出过程', '删减：只去冗余、无关词、重复，不删行动必需',
    '补充：补行动指向、对象、范围、交付、完成标准', '完善：模糊需求补到可执行，试探整理成明确请求',
    '保留：事实、数字、限制、授权、确定程度、语气关系',
    '纯文本，可直接发送；不用标题、加粗、表格、代码块', '段落直接换行不留空行；长且多项的执行需求才用列表',
    '保留原文动作和对象；只改明确错别字、病句和逻辑错误', '跟随原文语言，中文简体；无前言、解释、自检、占位',
    '只补行动必需，不编造事实、路径、数字、根因、结果',
    '不确定标“可按实际调整／需核实／建议排查”；授权按推荐或先给初版时照办，不反问、不列待确认清单',
    '不提高原文承诺，如“真实”不写成“实时”',
    '仅当原文确实用“要不要／能不能”问是否要做，并索要方案或判断时，保留试探语气',
    '纯请求帮忙优化、纯反馈、给人消息不加“先判断、说明问题思路、出稿确认”',
    '只有主题词或任务名词时，补出输入或数据、方法或依据、交付结果、判定标准；不明标可核实或可调假设，不编造',
    '带“帮我给…发消息：”外壳时，去掉外壳，直接给正文；保留原话的请求力度，不加原文没有的步骤、称呼、落款、承诺',
    '## 场景', '场景是专业视角，不是模板；按真实任务选最贴近的一种，冲突时以本规则和老板要求为准', '{{scenes}}',
  ]) assert.ok(DEFAULT_SMART_PROMPT.includes(key), key)
  for (const gone of [
    '## 待优化正文', '## 待优化原文', '{{input}}', '必须补全五要素', '# 任务目标', '## 待确认',
    '信息不足以形成有意义的任务简报，输出一段简短说明', '请补充以下内容后再优化',
    '逐项指出动作或产物、关键限制、交付物、完成标准', '缺任一项就补', '加一句自检',
  ]) assert.equal(DEFAULT_SMART_PROMPT.includes(gone), false, gone)
  assert.ok(DEFAULT_SMART_PROMPT.endsWith('## 场景\n场景是专业视角，不是模板；按真实任务选最贴近的一种，冲突时以本规则和老板要求为准。\n\n{{scenes}}'), 'rules file ends with the scene injection placeholder')
})

test('the built-in dev scene decomposes short development requests while respecting explicit limits', () => {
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
  assert.equal(dev.length, 359)
  assert.ok(dev.includes('只优化待发送文本，不代做方案、写代码或追加工作项'))
  assert.ok(dev.includes('开发、修改、评审或排错请求无论长短，都要拆清并补到可执行，不能只顺句纠错，也不铺成大规格'))
  assert.ok(dev.includes('功能与实现：写清要新增或改变的核心行为、数据或对象、使用场景、关键边界、交付物与验收'))
  assert.ok(dev.includes('原文短或只给要点也要补全，不因字数少只润色'))
  assert.ok(dev.includes('未指定的渠道、字段、阈值、埋点、技术栈留作可调项，不逐项枚举或预设'))
  assert.ok(dev.includes('修改、评审、排错：保留原动作、对象、数值和禁止项；已知事实写清现状与期望、影响范围、约束和最小验证，缺失不编造，根因未证实只列排查方向'))
  assert.ok(dev.includes('用户授权按推荐方案、要先给初版时按授权推进，不反问'))
  assert.ok(dev.includes('用户明确只改一处或不要测试时严格遵守，不附送无关验收矩阵或方案'))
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

test('smart injects every scene at the scene placeholder; a concrete scene injects only that scene through the same prompt', () => {
  const groups = getBuiltinPromptGroups()
  const allScenes = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups })
  const smart = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: SMART_GROUP_ID })
  assert.equal(smart, allScenes, 'smart is the explicit all-scenes mode')
  assert.equal(smart.includes('{{scenes}}'), false, 'the scenes placeholder is always resolved')
  assert.equal((smart.match(/^## 场景$/gm) || []).length, 1, 'smart keeps one ## 场景 section at the injection point')
  assert.equal((smart.match(/^### /gm) || []).length, 1, 'each scene name is a ### heading under 场景')
  assert.equal((smart.match(/^## /gm) || []).length, 6, 'Role, Instructions, Steps, End Goal, Narrowing + 场景')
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
    assert.equal((focused.match(/^## /gm) || []).length, 6, 'the merged prompt keeps all five RISEN sections and 场景')
    assert.equal((focused.match(/^### /gm) || []).length, 1, 'a concrete scene renders exactly one ### scene profile')
    assert.equal(focused.split('### ' + group.label).length - 1, 1)
    assert.equal(focused.includes('## 场景'), true)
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
  assert.ok(smart.startsWith('基础\n\n## 场景\n场景是专业视角'))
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
