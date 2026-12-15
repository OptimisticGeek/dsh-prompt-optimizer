import test from 'node:test'
import assert from 'node:assert/strict'
import * as promptApi from '../src/shared/prompt.js'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SYSTEM_PROMPT,
  LEGACY_SCENE_ALIASES, SMART_GROUP_ID, SMART_GROUP_LABEL, buildOptimizationSystemPrompt,
  buildOptimizationUserPrompt, findPromptGroup, getBuiltinPromptGroups, isSmartGroupId,
  normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup,
  sanitizeOptimizedText, serializePromptGroups,
} from '../src/shared/prompt.js'

test('default standard uses the adopted condensed role-aware final prompt', () => {
  assert.equal(DEFAULT_SYSTEM_PROMPT.length, 900)
  assert.ok(DEFAULT_SYSTEM_PROMPT.startsWith('核心任务\n你是提示词优化器：把用户口语需求整理成可直接使用、可检查结果的提示词；不执行原任务，不展示分析。'))
  assert.deepEqual([...DEFAULT_SYSTEM_PROMPT.matchAll(/^(\S+)$/gm)].map(match => match[1]).filter(line => ['核心任务', '输入处理', '执行约束', '输出格式'].includes(line)),
    ['核心任务', '输入处理', '执行约束', '输出格式'])
  for (const phrase of [
    '转述引用中的事实、数字、归属不得改成用户主张；可整合叙述，不必字面保留非关键原句。',
    '用户对优化器本身提出的输出要求（如同时给前后两版、分点列多版）必须直接满足',
    '不能当作待优化材料改写，也不能只润色“请给两版”。',
    '场景说明只用于发现缺口，不扩大任务、不混用、不逐条抄成输出清单。',
    '缺必需环节时直接补成要求，包括必要验收、核实步骤或材料缺失时的假设。',
    '只补关键逻辑，不新增无关验收、功能、范围、流程、工具、交付或辅助能力，不替用户决定关键偏好。',
    '不确定用一句假设或有限分支推进；能查先查，不反问。',
    '默认方案须在原话硬约束内，不隐藏另一约束或用常见做法绕过。',
    '风险与选项写入给目标AI的提示词，不是客服式解释。',
    '转述引用不按口语清理。',
    '首句用祈使句或“请…”加动作，不以“我需要/我想/帮我”开头。',
    '原话没提的不写成硬要求。',
    '简洁成文，优先自然段；不逐项展开清单，不重复原话，不写背景说明。',
    '保留段落、标签、列表、编号、引用、代码块、并列、步骤、对比等承载语义的结构，不合并、压平或重排',
    '分段或列表由内容决定。',
    '不要Markdown、解释、修改说明或前后缀，也不要外层引号（原话必要引号保留），不回答原任务。',
    '多数需求控制在约250字以内，复杂任务按需展开。',
    '用户明确要求多份结果时，按原请求分别输出，用普通文字标签和换行清楚分隔，各份保持可辨认，不得合并成一段。',
  ]) assert.ok(DEFAULT_SYSTEM_PROMPT.includes(phrase), phrase)
})

test('legacy default snapshots and migration exports are gone', () => {
  for (const removed of [
    'LEGACY_BUILTIN_PROMPTS', 'LEGACY_BUILTIN_V2_PROMPTS', 'LEGACY_BUILTIN_V3_PROMPTS',
    'LEGACY_BUILTIN_V4_PROMPTS', 'LEGACY_BUILTIN_V5_PROMPTS', 'LEGACY_BUILTIN_V6_PROMPTS', 'LEGACY_BUILTIN_VERSIONS',
    'LEGACY_DEFAULT_SYSTEM_PROMPT_V5', 'LEGACY_DEFAULT_SYSTEM_PROMPT_V6', 'LEGACY_DEFAULT_SYSTEM_PROMPT_V7',
    'LEGACY_DEFAULT_SYSTEM_PROMPT_V8', 'LEGACY_DEFAULT_SYSTEM_PROMPT_V9', 'NEW_BUILTIN_GROUP_IDS',
    'PROMPT_GROUPS_SCHEMA_VERSION', 'resolveStoredSystemPrompt',
  ]) assert.equal(promptApi[removed], undefined, `${removed} should be deleted`)
})

test('five built-in scenes separate task modes, completion focus and scope limits', () => {
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.id), ['general', 'office', 'dev', 'product', 'chat'])
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.label), ['日常问答', '办公与文档', '代码开发', '产品与设计', '表达与沟通'])
  assert.equal(DEFAULT_PROMPT_GROUPS.length <= 5, true)
  const byId = Object.fromEntries(DEFAULT_PROMPT_GROUPS.map(group => [group.id, group]))

  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.ok(group.prompt.length >= 100 && group.prompt.length <= 320, `${group.label}: ${group.prompt.length}`)
    assert.equal(group.prompt.includes('示例：') || group.prompt.includes('→ 优化后'), false, `${group.label} should not hard-code an output template`)
    assert.match(group.description, /时选它/, `${group.label} must state when to choose it`)
    assert.ok(group.description.length >= 30 && group.description.length <= 80, `${group.label}: ${group.description.length}`)
  }

  assert.match(byId.general.description, /要交付代码、办公文档、产品或沟通文案时不选它/)
  assert.match(byId.general.prompt, /建议给依据、适用条件和取舍/)
  assert.match(byId.general.prompt, /规划给步骤与检查点/)
  assert.match(byId.general.prompt, /未知个人情况用明确假设/)
  assert.match(byId.general.prompt, /只给通用建议和求助边界，不诊断或推断个人病因/)
  assert.match(byId.office.description, /纯文字润色和口语沟通选表达与沟通/)
  assert.match(byId.office.prompt, /写明用途、读者、口径和交付格式/)
  assert.match(byId.office.prompt, /补清数据来源、计算规则和检查方式/)
  assert.match(byId.office.prompt, /读者、语气或版式未指定时用明确假设或可调整默认/)
  assert.match(byId.office.prompt, /时间或口径与交付物冲突时先指出并给有限处理方案/)
  assert.match(byId.office.prompt, /缺数据不编造/)
  assert.match(byId.office.prompt, /不强加版式、额外图表或交付物/)
  assert.match(byId.dev.description, /只讨论产品需求或界面体验时选产品与设计/)
  assert.match(byId.dev.prompt, /分清功能改动、故障排查与重构评审/)
  assert.match(byId.dev.prompt, /复现条件、期望结果、根因证据和不能破坏的行为/)
  assert.match(byId.dev.prompt, /只问诊断时给定位、最小修复建议和验证/)
  assert.match(byId.dev.prompt, /沿用项目现有结构、约定与依赖/)
  assert.match(byId.dev.prompt, /未定的命名、格式、参数给可调整默认并标注/)
  assert.match(byId.dev.prompt, /用户明确的不变约束优先于常见做法/)
  assert.match(byId.dev.prompt, /如“不改返回字段”时不新增或挪动字段/)
  assert.match(byId.dev.prompt, /不主动加日志系统、预览模式、GUI 等额外功能或步骤/)
  assert.match(byId.dev.prompt, /重命名等不可逆任务也只加最小防覆盖约束，不默认改成先预览再执行/)
  assert.match(byId.dev.prompt, /简单任务不加架构、库或无关重构/)
  assert.match(byId.product.description, /已明确要求直接编码实现时选代码开发/)
  assert.match(byId.product.prompt, /先判断是需求方案、体验评审还是界面改进/)
  assert.match(byId.product.prompt, /按需关注的关键状态和评估维度/)
  assert.match(byId.product.prompt, /不臆测/)
  assert.match(byId.product.prompt, /材料不足时说明假设后仍给可执行建议，不把补截图或确认设为前提/)
  assert.match(byId.product.prompt, /不把一种色系、风格或模块清单当成唯一答案/)
  assert.match(byId.product.prompt, /不擅加原型、埋点、排期/)
  assert.match(byId.product.prompt, /也不把设计自动扩成编码/)
  assert.match(byId.chat.description, /正式办公文档起草修改选办公与文档/)
  assert.match(byId.chat.prompt, /守住原意、立场强弱和必留信息/)
  assert.match(byId.chat.prompt, /不擅自增加可协商余地（如把明确否定改成“再议”）/)
  assert.match(byId.chat.prompt, /立场未定时给少量不同立场或力度的表达/)
  assert.match(byId.chat.prompt, /不替用户选定立场或作出承诺，不主动加其他渠道或替代方案/)

  assert.deepEqual(LEGACY_SCENE_ALIASES, { interface: 'product', data: 'office', expression: 'chat' })
  const copy = getBuiltinPromptGroups()
  copy[0].label = 'changed'
  assert.equal(DEFAULT_PROMPT_GROUPS[0].label, '日常问答')
})

test('scene groups are a plain JSON array and round-trip through the external config parser', () => {
  const stored = JSON.parse(DEFAULT_PROMPT_GROUPS_JSON)
  assert.ok(Array.isArray(stored))
  assert.equal(stored.length, 5)
  assert.deepEqual(parsePromptGroups(DEFAULT_PROMPT_GROUPS_JSON), DEFAULT_PROMPT_GROUPS)
  const custom = [{ id: 'legal', label: '法务', description: '合同', prompt: '严谨审阅' }]
  assert.equal(serializePromptGroups(custom), JSON.stringify(custom))
  assert.deepEqual(parsePromptGroups(serializePromptGroups(custom)), custom)
})

test('parsePromptGroups preserves user-configured scenes, drops malformed rows and falls back safely', () => {
  const parsed = parsePromptGroups(JSON.stringify([
    { id: 'general', label: '我的日常', description: '自己的说明', prompt: '按我自己的通用规则处理' },
    { id: 'legal', label: '  法务  ', description: ' 合同 ', prompt: ' 严谨审阅 ' },
    { id: 'legal', label: '重复', prompt: 'x' },
    { id: '', label: '空', prompt: 'x' },
    null,
    { id: 'no-prompt', label: '缺少提示词', prompt: '   ' },
  ]))
  assert.deepEqual(parsed, [
    { id: 'general', label: '我的日常', description: '自己的说明', prompt: '按我自己的通用规则处理' },
    { id: 'legal', label: '法务', description: '合同', prompt: '严谨审阅' },
  ])
  assert.equal(parsePromptGroups('not json').length, 5)
  assert.equal(parsePromptGroups('[]').length, 5)
  assert.equal(parsePromptGroups({ schemaVersion: 7, groups: [] }).length, 5)
  assert.deepEqual(findPromptGroup(parsed, 'missing'), parsed[0])
  assert.equal(findPromptGroup(parsed, 'legal').label, '法务')

  const deleted = getBuiltinPromptGroups().filter(group => group.id !== 'product')
  assert.deepEqual(parsePromptGroups(serializePromptGroups(deleted)).map(group => group.id), ['general', 'office', 'dev', 'chat'])
})

test('legacy built-in ids resolve to the merged high-frequency scenes', () => {
  assert.equal(findPromptGroup(DEFAULT_PROMPT_GROUPS, 'interface').id, 'product')
  assert.equal(findPromptGroup(DEFAULT_PROMPT_GROUPS, 'data').id, 'office')
  assert.equal(findPromptGroup(DEFAULT_PROMPT_GROUPS, 'expression').id, 'chat')
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'expression').label, '表达与沟通')
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'data').label, '办公与文档')
})

test('smart is a virtual first selection that never becomes an editable prompt group', () => {
  assert.equal(SMART_GROUP_ID, 'smart')
  assert.equal(SMART_GROUP_LABEL, '智能场景')
  assert.equal(DEFAULT_SELECTED_GROUP_ID, SMART_GROUP_ID)
  assert.equal(isSmartGroupId('smart'), true)
  assert.equal(isSmartGroupId('general'), false)
  assert.equal(DEFAULT_PROMPT_GROUPS.some(group => group.id === 'smart' || group.label === '智能场景'), false)
  assert.deepEqual(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'smart'), { id: 'smart', label: '智能场景' })
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'product').id, 'product')
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'product').label, '产品与设计')
  assert.match(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'product').prompt, /先判断是需求方案/)
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'dev').label, '代码开发')
})

test('smart sends every scene with its applicability rule; a concrete scene sends only its own focus', () => {
  const groups = getBuiltinPromptGroups()
  const system = buildOptimizationSystemPrompt({ basePrompt: '我的基础提示词', groups })
  assert.ok(system.startsWith(`我的基础提示词\n\n## 场景侧重点\n\n### 日常问答\n适用：${groups[0].description}\n> ${groups[0].prompt}`))
  for (const group of groups) {
    assert.ok(system.includes(`### ${group.label}`))
    assert.ok(system.includes(`适用：${group.description}`))
    assert.ok(system.includes(`> ${group.prompt}`))
  }
  assert.equal((system.match(/^## 场景侧重点$/gm) || []).length, 1)
  assert.equal((system.match(/^### /gm) || []).length, 5)
  assert.equal((system.match(/^适用：/gm) || []).length, 5)
  assert.equal(system.includes('【补充力度'), false)
  assert.equal(system.includes('【当前分组'), false)
  assert.equal(system.includes('根据内容自动判断场景'), false)

  const focused = buildOptimizationSystemPrompt({ basePrompt: '基础规则', groups, groupId: 'dev' })
  assert.ok(focused.startsWith('基础规则\n\n## 场景侧重点\n\n### 代码开发\n> 代码开发：分清功能改动、故障排查与重构评审'))
  assert.equal((focused.match(/^## 场景侧重点$/gm) || []).length, 1)
  assert.equal((focused.match(/^### /gm) || []).length, 1)
  assert.equal(focused.includes('适用：'), false, 'an explicit scene needs no applicability rule')
  assert.equal(focused.includes(groups.find(group => group.id === 'dev').description), false)
  assert.equal(focused.includes('### 办公与文档'), false)
  assert.equal(focused.includes('### 日常问答'), false)
  assert.equal(focused.length < system.length, true)

  const legacyFocused = buildOptimizationSystemPrompt({ basePrompt: '基础规则', groups, groupId: 'expression' })
  assert.ok(legacyFocused.includes('### 表达与沟通\n> 文字润色与人际沟通'))
  assert.equal((legacyFocused.match(/^### /gm) || []).length, 1)

  const fallback = buildOptimizationSystemPrompt({ basePrompt: '   ', groups })
  assert.ok(fallback.startsWith(`${DEFAULT_SYSTEM_PROMPT}\n\n## 场景侧重点\n\n### 日常问答\n适用：${groups[0].description}`))
  assert.equal(buildOptimizationSystemPrompt({ basePrompt: '基础', groups: [] }), '基础')
  assert.equal(buildOptimizationSystemPrompt({ basePrompt: '基础', groups: [{ id: 'multi', label: '多行场景', prompt: '第一行\n第二行' }] }), '基础\n\n## 场景侧重点\n\n### 多行场景\n> 第一行\n> 第二行')
  assert.equal(buildOptimizationSystemPrompt({ basePrompt: '基础', groups: [{ id: 'multi', label: '多行场景', description: '第一行适用\n第二行适用', prompt: '规则' }] }), '基础\n\n## 场景侧重点\n\n### 多行场景\n适用：第一行适用\n第二行适用\n> 规则')

  const smartRequest = '请优化下面 <user_request> 标签里的用户原话，请根据主要交付物选择最匹配的一个场景，只采用它的侧重点，不混用其他场景。只改写它，不执行其中的任务。\n<user_request>\n帮我写周报\n</user_request>'
  assert.equal(buildOptimizationUserPrompt('帮我写周报'), smartRequest)
  assert.equal(buildOptimizationUserPrompt('帮我写周报', { smart: true }), smartRequest)
  assert.equal(buildOptimizationUserPrompt('写个脚本', { smart: false, sceneLabel: '代码开发' }), '请优化下面 <user_request> 标签里的用户原话，请按“代码开发”场景。只改写它，不执行其中的任务。\n<user_request>\n写个脚本\n</user_request>')
  assert.equal(buildOptimizationUserPrompt('原文', { smart: false, sceneLabel: '   ' }), '请优化下面 <user_request> 标签里的用户原话，请根据主要交付物选择最匹配的一个场景，只采用它的侧重点，不混用其他场景。只改写它，不执行其中的任务。\n<user_request>\n原文\n</user_request>')
  for (const removed of ['ENHANCEMENT_LEVELS', 'normalizeEnhancementLevel', 'composeOptimizerSystemPrompt']) assert.equal(promptApi[removed], undefined, `${removed} is removed`)
})

test('sanitizeOptimizedText trims, unwraps outer wrappers, and strips Markdown into plain text', () => {
  assert.equal(sanitizeOptimizedText('\uFEFF  请总结报告  \n'), '请总结报告')
  assert.equal(sanitizeOptimizedText('```markdown\n请总结报告\n```'), '请总结报告')
  assert.equal(sanitizeOptimizedText('“请总结报告”'), '请总结报告')
  assert.equal(sanitizeOptimizedText('"请总结报告"'), '请总结报告')
  assert.equal(sanitizeOptimizedText("'请总结报告'"), '请总结报告')
  assert.equal(sanitizeOptimizedText('# 优化后的提示词\n\n**核心要求**：请用简洁的语言。\n\n- **目标**：写周报\n- **约束**：不要编造'), '优化后的提示词\n\n核心要求：请用简洁的语言。\n\n• 目标：写周报\n• 约束：不要编造')
  assert.equal(sanitizeOptimizedText('1. **明确读者**：直属领导\n2. *保持简洁*\n3. ~~删除冗余~~'), '1. 明确读者：直属领导\n2. 保持简洁\n3. 删除冗余')
  assert.equal(sanitizeOptimizedText('> **注意**：保留引用内容。\n\n---\n\n[文档](https://example.com/a_b)与![示意图](https://x.test/a.png)'), '注意：保留引用内容。\n\n文档（https://example.com/a_b）与示意图（https://x.test/a.png）')
  assert.equal(sanitizeOptimizedText('| 项目 | 要求 |\n| --- | --- |\n| 语气 | 正式 |'), '项目 ｜ 要求\n\n语气 ｜ 正式')
  assert.equal(sanitizeOptimizedText('- [x] 已完成\n- [ ] 待验证'), '☑ 已完成\n☐ 待验证')
  assert.equal(sanitizeOptimizedText('```markdown\n# 标题\n- **重点**一\n- **重点二**\n```'), '标题\n• 重点一\n• 重点二')
})

test('sanitizeOptimizedText removes inline code ticks and fences while keeping code identifiers and operators intact', () => {
  const source = '请使用 `foo_bar` 和 `__init__` 保持原样，并说明 `a * b * c`。\n\n```python\ndef __init__(self):\n    self._x = 1 * 2\n    return self._x\n```'
  assert.equal(sanitizeOptimizedText(source), '请使用 foo_bar 和 __init__ 保持原样，并说明 a * b * c。\n\ndef __init__(self):\n    self._x = 1 * 2\n    return self._x')
  assert.equal(sanitizeOptimizedText('保留普通标识符 __version__、foo_bar 和算式 2 * 3 * 4。'), '保留普通标识符 __version__、foo_bar 和算式 2 * 3 * 4。')
  assert.equal(sanitizeOptimizedText('保留成对引号“示例”和<strong>纯文本</strong>，去掉<!-- 注释 -->HTML标签。'), '保留成对引号“示例”和纯文本，去掉HTML标签。')
  const clean = sanitizeOptimizedText('# 标题\n\n- **重点**\n\n`code_name`')
  assert.equal(sanitizeOptimizedText(clean), clean)
})

test('normalizeSystemPrompt only trims the editable standard', () => {
  assert.equal(normalizeSystemPrompt('\uFEFF  第一行\n第二行  \n'), '第一行\n第二行')
  assert.equal(normalizeSystemPrompt('  我的自定义规则  '), '我的自定义规则')
  assert.equal(normalizeSystemPrompt('   '), '')
})
