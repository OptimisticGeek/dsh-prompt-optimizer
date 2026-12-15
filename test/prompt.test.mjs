import test from 'node:test'
import assert from 'node:assert/strict'
import * as promptApi from '../src/shared/prompt.js'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SYSTEM_PROMPT,
  LEGACY_BUILTIN_PROMPTS, LEGACY_BUILTIN_V2_PROMPTS, LEGACY_BUILTIN_V3_PROMPTS, LEGACY_BUILTIN_V4_PROMPTS, LEGACY_BUILTIN_V5_PROMPTS, LEGACY_BUILTIN_V6_PROMPTS,
  LEGACY_DEFAULT_SYSTEM_PROMPT_V5, LEGACY_DEFAULT_SYSTEM_PROMPT_V6, LEGACY_DEFAULT_SYSTEM_PROMPT_V7, NEW_BUILTIN_GROUP_IDS,
  PROMPT_GROUPS_SCHEMA_VERSION, SMART_GROUP_ID, SMART_GROUP_LABEL, buildOptimizationSystemPrompt, buildOptimizationUserPrompt,
  findPromptGroup, getBuiltinPromptGroups, isSmartGroupId, normalizeNoticeDurationMs, normalizeSystemPrompt, parsePromptGroups,
  resolveSelectedGroup, resolveStoredSystemPrompt,
  sanitizeOptimizedText,
  serializePromptGroups,
} from '../src/shared/prompt.js'

test('normative specification standard is built-in but demands plain text, and migrates untouched old defaults', () => {
  assert.ok(DEFAULT_SYSTEM_PROMPT.startsWith('你是 Prompt Engineering Expert。你的唯一任务是：把用户提供的口语化、简略或含糊的需求'))
  assert.equal(DEFAULT_SYSTEM_PROMPT.length, 785)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不展示分析、判断或优化过程/)
  for (const label of ['**规范，而非建议**', '**只补缺失，不重复已有**', '**保留原文事实与立场**', '**补充与任务规模相称**']) assert.ok(DEFAULT_SYSTEM_PROMPT.includes(label))
  assert.match(DEFAULT_SYSTEM_PROMPT, /你输出的是一条“规格说明”，而不是“改写建议”/)
  assert.ok(DEFAULT_SYSTEM_PROMPT.includes('只输出适合纯文本输入框显示的正文'))
  assert.ok(DEFAULT_SYSTEM_PROMPT.includes('不要使用 Markdown 或其他富文本标记：不要 # 标题、** 加粗、反引号、代码围栏、引用、表格、HTML 标签或 Markdown 链接'))
  assert.ok(DEFAULT_SYSTEM_PROMPT.includes('需要分层时，用短段落、换行、带序号的中文小标题（如“一、目标”）或简单的“1.”“•”列表'))
  assert.match(DEFAULT_SYSTEM_PROMPT, /不为了“看起来结构化”而堆砌小标题、列表或模板/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /篇幅参考：通常 80–180 个中文字符；简单任务尽量 ≤120 字符；原文复杂时可延长，上限约 800 字符/)
  assert.equal(DEFAULT_SYSTEM_PROMPT.includes('用 Markdown 的**短段落、小标题或列表**组织正文'), false)
  assert.equal(resolveStoredSystemPrompt(LEGACY_DEFAULT_SYSTEM_PROMPT_V5), DEFAULT_SYSTEM_PROMPT)
  assert.equal(resolveStoredSystemPrompt(LEGACY_DEFAULT_SYSTEM_PROMPT_V6), DEFAULT_SYSTEM_PROMPT)
  assert.equal(resolveStoredSystemPrompt(LEGACY_DEFAULT_SYSTEM_PROMPT_V7), DEFAULT_SYSTEM_PROMPT)
  assert.equal(resolveStoredSystemPrompt('  我的自定义规则  '), '我的自定义规则')
  assert.equal(resolveStoredSystemPrompt('   '), '')
})
test('v7 focused groups are normative domain instructions without embedded output templates', () => {
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.id), ['general', 'office', 'dev', 'interface', 'product', 'data', 'chat', 'expression'])
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.label), ['日常问答', '办公写作', '代码实现', '界面体验', '产品需求', '数据洞察', '沟通表达', '文字润色'])
  assert.deepEqual([...NEW_BUILTIN_GROUP_IDS], ['interface', 'data', 'product'])
  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.ok(group.prompt.length >= 120 && group.prompt.length <= 170, `${group.label}: ${group.prompt.length}`)
    assert.equal(group.prompt.includes('示例：') || group.prompt.includes('→ 优化后'), false, `${group.label} should not hard-code an output template`)
    assert.notEqual(group.prompt, LEGACY_BUILTIN_V6_PROMPTS[group.id].prompt)
    assert.equal(group.description, LEGACY_BUILTIN_V6_PROMPTS[group.id].description)
  }
  const byId = Object.fromEntries(DEFAULT_PROMPT_GROUPS.map(group => [group.id, group]))
  assert.match(byId.general.prompt, /关键信息不足时，应要求目标 AI 先澄清，再按定义、原因、步骤或要点给出清楚、可操作的回答/)
  assert.match(byId.office.prompt, /应按该文种最合适的结构组织/)
  assert.match(byId.office.prompt, /应要求目标 AI 先询问或明确标注待补充，不虚构数据、成果或承诺/)
  assert.match(byId.dev.prompt, /简单脚本或修复只提关键澄清和约束，不强行加入企业级架构、具体库或大量参数/)
  assert.match(byId.dev.prompt, /复杂任务应要求给出实现思路、关键代码和验证步骤/)
  assert.match(byId.interface.prompt, /应要求按设计目标、方案、关键交互与验收要点组织/)
  assert.match(byId.interface.prompt, /层级清晰、留白充足、配色克制、重点突出/)
  assert.match(byId.product.prompt, /应要求按背景目标、范围、核心流程与规则、验收标准分节输出/)
  assert.match(byId.product.prompt, /不虚构调研或业务规则/)
  assert.match(byId.data.prompt, /应要求目标 AI 先校准口径与数据质量，再按总体表现、趋势与异常、可能原因与待验证假设、行动建议或下一步数据需求组织/)
  assert.match(byId.data.prompt, /不把相关当因果，不编造数值或归因/)
  assert.match(byId.chat.prompt, /应请目标 AI 提供几种不同立场或力度的说法并说明适用场景，或先问清关键信息/)
  assert.match(byId.chat.prompt, /不编造理由或承诺，不写成公文模板/)
  assert.match(byId.expression.prompt, /应以改写稿为主，只有用户需要解释时才简要说明关键修改点/)
  const copy = getBuiltinPromptGroups()
  copy[0].label = 'changed'
  assert.equal(DEFAULT_PROMPT_GROUPS[0].label, '日常问答')
})

test('parsePromptGroups migrates untouched v1 built-ins, adds new task groups, and preserves custom groups', () => {
  const legacyOffice = LEGACY_BUILTIN_PROMPTS.office
  const stored = [
    { id: 'general', label: '通用', description: 'custom description', prompt: LEGACY_BUILTIN_PROMPTS.general.prompt },
    { id: 'office', label: '办公', description: legacyOffice.description, prompt: legacyOffice.prompt },
    { id: 'dev', label: '我的开发', description: '自己的说明', prompt: '只按我自己的开发规范检查代码' },
    { id: 'custom-style', label: '我的风格', description: '自定义', prompt: '保持短句和口语化' },
  ]
  const parsed = parsePromptGroups(JSON.stringify(stored))
  const general = parsed.find(group => group.id === 'general')
  const office = parsed.find(group => group.id === 'office')
  const dev = parsed.find(group => group.id === 'dev')
  assert.equal(general.label, '日常问答', 'untouched legacy label is refreshed')
  assert.equal(general.prompt, DEFAULT_PROMPT_GROUPS[0].prompt, 'legacy prompt upgraded even when description was customized')
  assert.equal(general.description, 'custom description')
  assert.equal(office.label, '办公写作')
  assert.equal(office.prompt, DEFAULT_PROMPT_GROUPS.find(group => group.id === 'office').prompt)
  assert.equal(office.description, DEFAULT_PROMPT_GROUPS.find(group => group.id === 'office').description)
  assert.equal(dev.label, '我的开发')
  assert.equal(dev.description, '自己的说明')
  assert.equal(dev.prompt, '只按我自己的开发规范检查代码')
  assert.ok(parsed.some(group => group.id === 'interface') && parsed.some(group => group.id === 'data') && parsed.some(group => group.id === 'product'), 'new built-in groups are added to legacy configs')
  const custom = parsed.find(group => group.id === 'custom-style')
  assert.deepEqual(custom, { id: 'custom-style', label: '我的风格', description: '自定义', prompt: '保持短句和口语化' })
  assert.deepEqual(parsed.slice(0, 6).map(group => group.id), ['general', 'office', 'dev', 'interface', 'product', 'data'])
  assert.equal(parsed.at(-1).id, 'custom-style')
})

test('parsePromptGroups migrates untouched v2 built-ins and adds product without resurrecting deleted earlier groups', () => {
  const v2Stored = [
    { id: 'general', label: '通用', description: LEGACY_BUILTIN_V2_PROMPTS.general.description, prompt: LEGACY_BUILTIN_V2_PROMPTS.general.prompt },
    { id: 'chat', label: '聊天', description: LEGACY_BUILTIN_V2_PROMPTS.chat.description, prompt: LEGACY_BUILTIN_V2_PROMPTS.chat.prompt },
  ]
  const migrated = parsePromptGroups(JSON.stringify(v2Stored))
  assert.equal(migrated.find(group => group.id === 'general').label, '日常问答')
  assert.equal(migrated.find(group => group.id === 'general').prompt, DEFAULT_PROMPT_GROUPS[0].prompt)
  assert.equal(migrated.find(group => group.id === 'chat').label, '沟通表达')
  assert.equal(migrated.find(group => group.id === 'chat').prompt, DEFAULT_PROMPT_GROUPS.find(group => group.id === 'chat').prompt)
  assert.ok(migrated.some(group => group.id === 'interface') && migrated.some(group => group.id === 'data') && migrated.some(group => group.id === 'product'))
  const v3WithoutNew = getBuiltinPromptGroups().filter(group => group.id !== 'interface' && group.id !== 'data')
  const kept = parsePromptGroups(JSON.stringify(v3WithoutNew))
  assert.deepEqual(kept.map(group => group.label), ['日常问答', '办公写作', '代码实现', '产品需求', '沟通表达', '文字润色'])
})

test('parsePromptGroups accepts custom-only groups, drops malformed rows and falls back safely', () => {
  const custom = parsePromptGroups(JSON.stringify([{ id: 'legal', label: '法务', description: '合同', prompt: '严谨审阅' }, { id: 'legal', label: '重复', prompt: 'x' }, { id: '', label: '空', prompt: 'x' }, null]))
  assert.deepEqual(custom, [{ id: 'legal', label: '法务', description: '合同', prompt: '严谨审阅' }])
  assert.equal(parsePromptGroups('not json').length, 8)
  assert.equal(parsePromptGroups('[]').length, 8)
  assert.deepEqual(findPromptGroup(custom, 'missing'), custom[0])
  assert.equal(findPromptGroup(custom, 'legal').label, '法务')
})

test('v3/v4/v5/v6 stored defaults upgrade to v7 while custom edits and v7 deletions are preserved', () => {
  const oldV3 = Object.entries(LEGACY_BUILTIN_V3_PROMPTS).map(([id, group]) => ({ id, ...group }))
  const upgradedV3 = parsePromptGroups(JSON.stringify(oldV3))
  assert.deepEqual(upgradedV3.map(group => group.id), ['general', 'office', 'dev', 'interface', 'product', 'data', 'chat', 'expression'])
  for (const current of DEFAULT_PROMPT_GROUPS) assert.equal(upgradedV3.find(group => group.id === current.id).prompt, current.prompt, `v3 ${current.id} should upgrade`)
  const oldV4 = Object.entries(LEGACY_BUILTIN_V4_PROMPTS).map(([id, group]) => ({ id, ...group }))
  oldV4[0] = { ...oldV4[0], label: '我的日常', prompt: '我的自定义通用规则' }
  const migratedV4 = parsePromptGroups(JSON.stringify({ schemaVersion: 4, groups: oldV4 }))
  assert.equal(migratedV4.find(group => group.id === 'general').prompt, '我的自定义通用规则')
  assert.equal(migratedV4.find(group => group.id === 'general').label, '我的日常')
  assert.equal(migratedV4.find(group => group.id === 'office').prompt, DEFAULT_PROMPT_GROUPS.find(group => group.id === 'office').prompt)
  const oldV5 = Object.entries(LEGACY_BUILTIN_V5_PROMPTS).map(([id, group]) => ({ id, ...group }))
  oldV5.find(group => group.id === 'data').prompt = '我的自定义数据分析规则'
  const migratedV5 = parsePromptGroups(JSON.stringify({ schemaVersion: 5, groups: oldV5 }))
  assert.equal(migratedV5.find(group => group.id === 'data').prompt, '我的自定义数据分析规则')
  for (const current of DEFAULT_PROMPT_GROUPS.filter(group => group.id !== 'data')) assert.equal(migratedV5.find(group => group.id === current.id).prompt, current.prompt, `v5 ${current.id} should upgrade`)
  const oldV6 = Object.entries(LEGACY_BUILTIN_V6_PROMPTS).map(([id, group]) => ({ id, ...group }))
  oldV6.find(group => group.id === 'chat').prompt = '我的自定义沟通规则'
  const migratedV6 = parsePromptGroups(JSON.stringify({ schemaVersion: 6, groups: oldV6 }))
  assert.equal(migratedV6.find(group => group.id === 'chat').prompt, '我的自定义沟通规则')
  for (const current of DEFAULT_PROMPT_GROUPS.filter(group => group.id !== 'chat')) assert.equal(migratedV6.find(group => group.id === current.id).prompt, current.prompt, `v6 ${current.id} should upgrade`)
  assert.equal(PROMPT_GROUPS_SCHEMA_VERSION, 7)
  assert.equal(DEFAULT_SELECTED_GROUP_ID, 'smart')
  const envelope = JSON.parse(DEFAULT_PROMPT_GROUPS_JSON)
  assert.equal(envelope.schemaVersion, 7)
  assert.equal(envelope.groups.length, 8)
  assert.equal(parsePromptGroups(DEFAULT_PROMPT_GROUPS_JSON).length, 8)
  const deleted = getBuiltinPromptGroups().filter(group => group.id !== 'product' && group.id !== 'interface')
  const kept = parsePromptGroups(serializePromptGroups(deleted))
  assert.deepEqual(kept.map(group => group.id), ['general', 'office', 'dev', 'data', 'chat', 'expression'])
})

test('smart is a virtual first selection that never becomes an editable prompt group', () => {
  assert.equal(SMART_GROUP_ID, 'smart')
  assert.equal(SMART_GROUP_LABEL, '智能优化')
  assert.equal(isSmartGroupId('smart'), true)
  assert.equal(isSmartGroupId('general'), false)
  assert.equal(DEFAULT_PROMPT_GROUPS.some(group => group.id === 'smart' || group.label === '智能优化'), false)
  assert.deepEqual(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'smart'), { id: 'smart', label: '智能优化' })
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'product').id, 'product')
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'product').label, '产品需求')
  assert.match(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'product').prompt, /聚焦需求梳理、功能规划、PRD、用户故事与验收标准/)
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'dev').label, '代码实现')
})

test('one optimization input appends every scene capability to the base prompt and names the selected or smart instruction', () => {
  const groups = getBuiltinPromptGroups()
  const system = buildOptimizationSystemPrompt({ basePrompt: '我的基础提示词', groups })
  assert.ok(system.startsWith('我的基础提示词\n\n### 日常问答\n> 聚焦知识解惑、学习理解'))
  for (const group of groups) {
    assert.ok(system.includes(`### ${group.label}`))
    assert.ok(system.includes(`> ${group.prompt}`))
  }
  assert.equal((system.match(/^### /gm) || []).length, 8)
  assert.equal(system.includes('【补充力度'), false)
  assert.equal(system.includes('【当前分组'), false)
  const fallback = buildOptimizationSystemPrompt({ basePrompt: '   ', groups })
  assert.ok(fallback.startsWith(DEFAULT_SYSTEM_PROMPT + '\n\n### 日常问答'))
  assert.equal(buildOptimizationSystemPrompt({ basePrompt: '基础', groups: [] }), '基础')
  assert.equal(buildOptimizationSystemPrompt({ basePrompt: '基础', groups: [{ id: 'multi', label: '多行场景', prompt: '第一行\n第二行' }] }), '基础\n\n### 多行场景\n> 第一行\n> 第二行')
  assert.equal(buildOptimizationUserPrompt('帮我写周报'), '请优化以下提示词，请根据内容的场景智能优化：\n帮我写周报')
  assert.equal(buildOptimizationUserPrompt('帮我写周报', { smart: true }), '请优化以下提示词，请根据内容的场景智能优化：\n帮我写周报')
  assert.equal(buildOptimizationUserPrompt('写个脚本', { smart: false, sceneLabel: '代码实现' }), '请优化以下提示词，请使用“代码实现”场景：\n写个脚本')
  assert.equal(buildOptimizationUserPrompt('原文', { smart: false, sceneLabel: '   ' }), '请优化以下提示词，请根据内容的场景智能优化：\n原文')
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

test('notice duration defaults to about ten seconds, allows zero and clamps unsafe values', () => {
  assert.equal(normalizeNoticeDurationMs(undefined), 10000)
  assert.equal(normalizeNoticeDurationMs(''), 0)
  assert.equal(normalizeNoticeDurationMs(0), 0)
  assert.equal(normalizeNoticeDurationMs('5000'), 5000)
  assert.equal(normalizeNoticeDurationMs(10), 1000)
  assert.equal(normalizeNoticeDurationMs(999999), 300000)
  assert.equal(normalizeNoticeDurationMs('abc'), 10000)
})

test('normalizeSystemPrompt only trims the editable standard', () => {
  assert.equal(normalizeSystemPrompt('\uFEFF  第一行\n第二行  \n'), '第一行\n第二行')
  assert.equal(normalizeSystemPrompt('   '), '')
})