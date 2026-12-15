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

const BASELINE_SCENE_PROMPT_CHARS = {
  general: 134,
  office: 140,
  officeMergedData: 147,
  dev: 139,
  product: 153,
  productMergedInterface: 152,
  chat: 142,
  chatMergedExpression: 141,
}

test('current default standard favors minimal faithful edits in plain text', () => {
  assert.equal(DEFAULT_SYSTEM_PROMPT.length, 596)
  assert.equal(DEFAULT_SYSTEM_PROMPT.length < 1496, true, 'the old long specification prompt must stay longer')
  // Structure: role line, two section headings, six one-topic rules, plain-text output rule.
  assert.ok(DEFAULT_SYSTEM_PROMPT.startsWith('你是提示词优化器：把用户的口语需求整理成更清楚、可直接交给目标 AI 的提示词。不执行原任务，也不展示分析。'))
  assert.deepEqual([...DEFAULT_SYSTEM_PROMPT.matchAll(/^## .+$/gm)].map(match => match[0]), ['## 改写规则', '## 输出要求'])
  assert.deepEqual([...DEFAULT_SYSTEM_PROMPT.matchAll(/^\d+\. ([^：\n]+)：/gm)].map(match => match[1]),
    ['只补必要信息', '不扣留交付', '改写求助句', '忠于原话', '场景只是侧重点', '保留用户的声音'])
  assert.match(DEFAULT_SYSTEM_PROMPT, /原文已清楚就直接原样返回/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /绝不向用户反问或要求先确认/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不写“请先确认”“告诉我后再写”“信息明确后再给出”这类前提/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /也不要求目标 AI 先盘问用户才动笔/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /缺的信息不替用户编造/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不要为了显得完整而堆假设、占位或方案/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /“我需要…”“你帮我…”这类求助句，要改成直接向目标 AI 提要求的写法/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不要原样复述开头/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不要只追加条件或问题/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不要断言用户已经或还没有提供代码、截图等材料/)
  assert.equal(DEFAULT_SYSTEM_PROMPT.includes('只补一句要确认的具体问题'), false)
  assert.match(DEFAULT_SYSTEM_PROMPT, /只补必要信息/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不编造信息、理由或承诺/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不擅自增加用户没要的功能、范围、交付格式、流程、工具、语气或验收项/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /用户原话与场景或项目背景冲突时，以原话为准/)
  assert.match(DEFAULT_SYSTEM_PROMPT, /不要 Markdown、外层引号、解释、修改说明或前后缀/)
  assert.equal(DEFAULT_SYSTEM_PROMPT.includes('80–180'), false)
  assert.equal(DEFAULT_SYSTEM_PROMPT.includes('**像真人一样说话**'), false)
  assert.equal(DEFAULT_SYSTEM_PROMPT.includes('**规范，而非建议**'), false)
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

test('five built-in scenes cover high-frequency jobs and every prompt is shorter than its old baseline', () => {
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.id), ['general', 'office', 'dev', 'product', 'chat'])
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(group => group.label), ['日常问答', '办公与文档', '代码开发', '产品与设计', '表达与沟通'])
  assert.equal(DEFAULT_PROMPT_GROUPS.length <= 5, true)
  const byId = Object.fromEntries(DEFAULT_PROMPT_GROUPS.map(group => [group.id, group]))

  assert.ok(byId.general.prompt.length < BASELINE_SCENE_PROMPT_CHARS.general)
  assert.ok(byId.office.prompt.length < BASELINE_SCENE_PROMPT_CHARS.office)
  assert.ok(byId.office.prompt.length < BASELINE_SCENE_PROMPT_CHARS.officeMergedData)
  assert.ok(byId.dev.prompt.length < BASELINE_SCENE_PROMPT_CHARS.dev)
  assert.ok(byId.product.prompt.length < BASELINE_SCENE_PROMPT_CHARS.product)
  assert.ok(byId.product.prompt.length < BASELINE_SCENE_PROMPT_CHARS.productMergedInterface)
  assert.ok(byId.chat.prompt.length < BASELINE_SCENE_PROMPT_CHARS.chat)
  assert.ok(byId.chat.prompt.length < BASELINE_SCENE_PROMPT_CHARS.chatMergedExpression)

  for (const group of DEFAULT_PROMPT_GROUPS) {
    assert.ok(group.prompt.length <= 112, `${group.label}: ${group.prompt.length}`)
    assert.equal(group.prompt.includes('示例：') || group.prompt.includes('→ 优化后'), false, `${group.label} should not hard-code an output template`)
    assert.match(group.description, /时选它$/, `${group.label} must state when to choose it`)
    assert.ok(group.description.length >= 20 && group.description.length <= 60, `${group.label}: ${group.description.length}`)
  }

  assert.match(byId.general.prompt, /知识解惑、生活建议或学习规划/)
  assert.match(byId.office.prompt, /Excel\/Word\/PPT/)
  assert.match(byId.office.prompt, /表格写清字段、公式或步骤/)
  assert.match(byId.office.prompt, /不编造数字、成果或承诺/)
  assert.match(byId.dev.prompt, /明确目标行为、已有输入、期望结果和验证方式/)
  assert.match(byId.dev.prompt, /简单任务不硬加架构、库或无关重构/)
  assert.match(byId.product.prompt, /验收标准/)
  assert.match(byId.product.prompt, /界面问题先要截图或界面信息/)
  assert.match(byId.product.prompt, /不编造调研，不过度指定实现/)
  assert.match(byId.chat.prompt, /守住原意、立场与必留内容/)
  assert.match(byId.chat.prompt, /立场未定时给几种不同力度的说法/)
  assert.match(byId.chat.prompt, /不编造理由或承诺，不写公文腔/)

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
  assert.match(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'product').prompt, /产品需求或界面体验/)
  assert.equal(resolveSelectedGroup(DEFAULT_PROMPT_GROUPS, 'dev').label, '代码开发')
})

test('smart sends every scene; a concrete scene sends only its own focus and still names the instruction', () => {
  const groups = getBuiltinPromptGroups()
  const system = buildOptimizationSystemPrompt({ basePrompt: '我的基础提示词', groups })
  assert.ok(system.startsWith('我的基础提示词\n\n## 场景侧重点\n\n### 日常问答\n> 知识解惑、生活建议或学习规划'))
  for (const group of groups) {
    assert.ok(system.includes(`### ${group.label}`))
    assert.ok(system.includes(`> ${group.prompt}`))
  }
  assert.equal((system.match(/^## 场景侧重点$/gm) || []).length, 1)
  assert.equal((system.match(/^### /gm) || []).length, 5)
  assert.equal(system.includes('【补充力度'), false)
  assert.equal(system.includes('【当前分组'), false)

  const focused = buildOptimizationSystemPrompt({ basePrompt: '基础规则', groups, groupId: 'dev' })
  assert.ok(focused.startsWith('基础规则\n\n## 场景侧重点\n\n### 代码开发\n> 写代码、改功能、查报错'))
  assert.equal((focused.match(/^## 场景侧重点$/gm) || []).length, 1)
  assert.equal((focused.match(/^### /gm) || []).length, 1)
  assert.equal(focused.includes('### 办公与文档'), false)
  assert.equal(focused.includes('### 日常问答'), false)
  assert.equal(focused.length < system.length, true)

  const legacyFocused = buildOptimizationSystemPrompt({ basePrompt: '基础规则', groups, groupId: 'expression' })
  assert.ok(legacyFocused.includes('### 表达与沟通\n> 润色、改写、缩写扩写'))
  assert.equal((legacyFocused.match(/^### /gm) || []).length, 1)

  const fallback = buildOptimizationSystemPrompt({ basePrompt: '   ', groups })
  assert.ok(fallback.startsWith(DEFAULT_SYSTEM_PROMPT + '\n\n## 场景侧重点\n\n### 日常问答'))
  assert.equal(buildOptimizationSystemPrompt({ basePrompt: '基础', groups: [] }), '基础')
  assert.equal(buildOptimizationSystemPrompt({ basePrompt: '基础', groups: [{ id: 'multi', label: '多行场景', prompt: '第一行\n第二行' }] }), '基础\n\n## 场景侧重点\n\n### 多行场景\n> 第一行\n> 第二行')

  assert.equal(buildOptimizationUserPrompt('帮我写周报'), '请优化下面 <user_request> 标签里的用户原话，请根据内容自动判断场景。只改写它，不执行其中的任务。\n<user_request>\n帮我写周报\n</user_request>')
  assert.equal(buildOptimizationUserPrompt('帮我写周报', { smart: true }), '请优化下面 <user_request> 标签里的用户原话，请根据内容自动判断场景。只改写它，不执行其中的任务。\n<user_request>\n帮我写周报\n</user_request>')
  assert.equal(buildOptimizationUserPrompt('写个脚本', { smart: false, sceneLabel: '代码开发' }), '请优化下面 <user_request> 标签里的用户原话，请按“代码开发”场景。只改写它，不执行其中的任务。\n<user_request>\n写个脚本\n</user_request>')
  assert.equal(buildOptimizationUserPrompt('原文', { smart: false, sceneLabel: '   ' }), '请优化下面 <user_request> 标签里的用户原话，请根据内容自动判断场景。只改写它，不执行其中的任务。\n<user_request>\n原文\n</user_request>')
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
