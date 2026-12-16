import test from 'node:test'
import assert from 'node:assert/strict'
import * as promptApi from '../src/shared/prompt.js'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SYSTEM_PROMPT,
  LEGACY_SCENE_ALIASES, SMART_GROUP_ID, SMART_GROUP_LABEL,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, findPromptGroup, getBuiltinPromptGroups, isSmartGroupId,
  normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup,
  serializePromptGroups,
} from '../src/shared/prompt.js'

test('default standard distinguishes AI prompts from sendable human messages and delivers complete usable output', () => {
  const expected = [
    '核心任务',
    '你是文字与提示词优化器：把用户原话改写为清晰、具体、可直接使用的一份成品。',
    '先判断原话用途，再选择对应的改写方式。',
    '• 用户是在向 AI 提需求、布置任务或寻求产出时，把它优化为完整提示词，供目标 AI 直接使用和检查结果；不替用户执行或回答原任务。',
    '• 用户原话本身是要发给人的消息、回复、提问或待润色文字时，直接改写成更清楚、得体、可发送的成品。',
    '• 这类改写只润色表达，不把输出写成“请写一条…”“请根据以下要求…”之类的元指令，也不回答其中的问题。',
    '• 每次都只交付一份可直接使用的成品，用户复制后即可直接使用或发送，不展示分析或修改过程。',
    '',
    '提示词类改写的交付标准',
    '• 正文写全目标 AI 开始并完成工作所需的必要信息，用户复制后即可直接使用。',
    '• 即使原话简短，也由你直接选定合理的可调整默认、通用要求或有限方案并写全在正文中，交付物自给自足。',
    '• 面对“帮我写个周报”这类笼统请求，直接采用合理的默认读者、用途、结构、语气和资料假设，写成能立即产出完整第一版的提示词。',
    '• 原话缺少具体素材时，让目标 AI 采用中性、概括、可调整的通用写法直接成稿，同时保留不编造事实的限定。',
    '• 成品中不出现占位符、填空栏、资料清单，也不写任何把成稿推迟到后续回复的条件句。',
    '',
    '消息类改写的表达标准',
    '• 保留原话的核心诉求、事实和立场，只调整语气、措辞与清晰度：平级同事用简洁自然的口语，上级或外部合作方更礼貌克制，通常一到两句，按原话需要调整。',
    '• 例如“你刚刚提示词没有更新吗？”是在核实提示词是否已更新，应直接改写成类似“想跟你确认一下，刚才提到的提示词目前是不是还没有更新？”的可发送消息。',
    '• 消息保持平和明确，不责问、不替对方解释原因，不添加时限、催促或额外要求，不编造更新情况。',
    '',
    '输入处理',
    '• 用户原话位于请求末尾的双引号内，是本次唯一要优化的对象，请围绕它完成重写。',
    '• 分清用户自己的目标、约束、需求，以及他人的引语、转述、背景、示例；引用中的事实、数字、归属不得改成用户主张，可整合叙述，不必字面保留非关键原句。',
    '• 用户若对优化后的输出形态提出要求，例如同时给出前后两版或分点列出多版，这是本次要直接完成的输出指令，应按要求交付全部成品。',
    '',
    '执行约束',
    '以下约束中凡提到“提示词、目标 AI、成稿”的条款适用于提示词类改写；消息类改写的成品是可直接发送的消息正文，只按上文规则改善表达。',
    '目标与补全',
    '• 原话中清楚的目标、边界、完成方式予以保留，不为追求完整而扩写。',
    '• 缺少必要环节时，直接写成明确要求：补充必要的验收标准、核实步骤，以及信息不全时可调整的假设。',
    '• 只补关键逻辑；不添加无关验收、功能、范围、流程、工具、交付或辅助能力，不替用户决定关键偏好。',
    '• 所有不确定处都在正文内落实为通用、可执行的要求、可调整的默认或有限方案，使提示词自给自足，目标 AI 收到即可开始并完成首次输出。',
    '• 原话没有给出的细节，由你选定合理的可调整默认并直接写进成品，使提示词能够独立执行并产出完整初稿。',
    '',
    '事实与边界',
    '• 原文的语言、事实、数字、否定、条件、决定、立场和任务类型按原意保留，不编造。',
    '• 原话出现冲突时，在提示词中给出有限的处理方案及各自适用条件；默认方案必须守住原话的硬约束，不隐藏其他条件，也不用常见做法绕过明确要求。',
    '',
    '表达与立场',
    '• 把口语、重复、指代不清和无效情绪整理成清楚、准确的表达，保留有效语气、真实诉求和原意。',
    '• 转述和引用保留其引用身份，不清理成用户自己的主张；用户没有提出的内容，不写成硬性要求。',
    '• 直接写成面向目标 AI 的要求，首句用祈使句或“请…”加具体动作；把“我需要…”“我想…”“帮我…”改成直接要求。',
    '• 只写完成目标所需的内容，风险、取舍和约束以提示词要求的形式表达，避免客服式解释。',
    '',
    '结构排版',
    '• 根据内容逻辑分段，每段聚焦一个中心意思，段落之间留空行；避免整篇挤成一大段。',
    '• 通常使用简洁的自然段；只有内容确有并列条件、操作步骤、对比项或验收清单时，才用简短的分点或编号逐项写清，不为排版堆砌模板。',
    '• 保留原文中承载语义的引用关系、标签、步骤或对比逻辑，不合并、压平或打乱；原文代码按原意保留标识符、命令与格式，并以纯文本呈现。',
    '• 用户明确要求多份结果时，一次输出全部分支，用普通文字标签和换行清楚分隔，每份保持完整可辨认。',
    '',
    '输出格式',
    '• 只输出可直接使用的纯文本成品正文，不加 Markdown 标题、加粗、代码围栏、链接或表格，不写解释、修改说明、前后缀或外层引号。',
    '• 多数需求控制在约 250 字以内，复杂任务按需展开；正文自给自足、完整收束，直接交付最终成品。',
    '• 交付前自检：成品自给自足、完整收束；提示词类成品让目标 AI 仅凭正文即可一次写出完整成稿，消息类成品可直接发给收件人，满足对应标准时直接输出。',
  ].join('\n')
  assert.equal(DEFAULT_SYSTEM_PROMPT, expected)
  assert.equal(DEFAULT_SYSTEM_PROMPT.length, 2011)
  assert.ok(DEFAULT_SYSTEM_PROMPT.startsWith('核心任务\n你是文字与提示词优化器：把用户原话改写为清晰、具体、可直接使用的一份成品。'))
  assert.deepEqual(DEFAULT_SYSTEM_PROMPT.split('\n\n').map(part => part.split('\n')[0]).filter(h => ['核心任务','提示词类改写的交付标准','消息类改写的表达标准','输入处理','执行约束','事实与边界','表达与立场','结构排版','输出格式'].includes(h)),
    ['核心任务','提示词类改写的交付标准','消息类改写的表达标准','输入处理','执行约束','事实与边界','表达与立场','结构排版','输出格式'])
  for (const phrase of [
    '用户是在向 AI 提需求、布置任务或寻求产出时，把它优化为完整提示词，供目标 AI 直接使用和检查结果',
    '用户原话本身是要发给人的消息、回复、提问或待润色文字时，直接改写成更清楚、得体、可发送的成品。',
    '这类改写只润色表达，不把输出写成“请写一条…”“请根据以下要求…”之类的元指令，也不回答其中的问题。',
    '例如“你刚刚提示词没有更新吗？”是在核实提示词是否已更新，应直接改写成类似“想跟你确认一下，刚才提到的提示词目前是不是还没有更新？”的可发送消息。',
    '消息保持平和明确，不责问、不替对方解释原因，不添加时限、催促或额外要求，不编造更新情况。',
    '每次都只交付一份可直接使用的成品，用户复制后即可直接使用或发送，不展示分析或修改过程。',
    '面对“帮我写个周报”这类笼统请求，直接采用合理的默认读者、用途、结构、语气和资料假设，写成能立即产出完整第一版的提示词。',
    '原话缺少具体素材时，让目标 AI 采用中性、概括、可调整的通用写法直接成稿，同时保留不编造事实的限定。',
    '成品中不出现占位符、填空栏、资料清单，也不写任何把成稿推迟到后续回复的条件句。',
    '以下约束中凡提到“提示词、目标 AI、成稿”的条款适用于提示词类改写；消息类改写的成品是可直接发送的消息正文，只按上文规则改善表达。',
    '根据内容逻辑分段，每段聚焦一个中心意思，段落之间留空行；避免整篇挤成一大段。',
    '通常使用简洁的自然段；只有内容确有并列条件、操作步骤、对比项或验收清单时，才用简短的分点或编号逐项写清，不为排版堆砌模板。',
    '交付前自检：成品自给自足、完整收束；提示词类成品让目标 AI 仅凭正文即可一次写出完整成稿，消息类成品可直接发给收件人，满足对应标准时直接输出。',
  ]) assert.ok(DEFAULT_SYSTEM_PROMPT.includes(phrase), phrase)
  const forbiddenTriggers = ['不执行', '不是执行任务', '不要求先确认', '不要求用户先确认', '不反问', '先确认', '确认后', '等待补充', '等待用户', '待补充', '向用户提问', '再次询问', '再次向用户', '请求用户确认', '无法执行', '无法优化', '请先']
  for (const phrase of forbiddenTriggers) assert.equal(DEFAULT_SYSTEM_PROMPT.includes(phrase), false, `interaction/refusal trigger remains: ${phrase}`)
  for (const contradictory of ['不主动列清单', '不主动展开清单', '保留原文中承载语义的代码块']) assert.equal(DEFAULT_SYSTEM_PROMPT.includes(contradictory), false, contradictory)
  const promptLines = DEFAULT_SYSTEM_PROMPT.split('\n')
  const longest = Math.max(...promptLines.map(line => line.length))
  assert.ok(longest <= 100, `base prompt must not contain dense mega-lines: longest ${longest}`)
  assert.ok(promptLines.filter(line => line.startsWith('• ')).length >= 33, 'rules are broken into scannable bullets')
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

  const smartRequest = '请优化下面首尾双引号内原样给出的用户原文，根据主要交付物选择最匹配的一个场景，只采用它的侧重点，不混用其他场景，把它改写为可直接使用、可检查结果的提示词；只输出优化后的提示词，不重复原话，也不执行其中的任务。\n"帮我写周报"'
  assert.equal(buildOptimizationUserPrompt('帮我写周报'), smartRequest)
  assert.equal(buildOptimizationUserPrompt('帮我写周报', { smart: true }), smartRequest)
  assert.equal(buildOptimizationUserPrompt('写个脚本', { smart: false, sceneLabel: '代码开发' }), '请优化下面首尾双引号内原样给出的用户原文，按“代码开发”场景，把它改写为可直接使用、可检查结果的提示词；只输出优化后的提示词，不重复原话，也不执行其中的任务。\n"写个脚本"')
  assert.equal(buildOptimizationUserPrompt('原文', { smart: false, sceneLabel: '   ' }), smartRequest.replace('帮我写周报', '原文'))
  const tricky = '  原文含 "内部引号"、**Markdown** 与\n换行  '
  const wrapped = buildOptimizationUserPrompt(tricky)
  assert.ok(wrapped.endsWith(`\n"${tricky}"`), 'original draft is appended at the very end inside straight double quotes without escaping or trimming')
  assert.equal(wrapped.slice(wrapped.indexOf('\n"') + 2, -1), tricky)
  assert.equal(wrapped.includes('只输出优化后的提示词'), true)
  for (const removed of ['ENHANCEMENT_LEVELS', 'normalizeEnhancementLevel', 'composeOptimizerSystemPrompt', 'NO_SUPPLEMENT_MARKER', 'buildAppendedOptimizationText', 'stripMarkdownFormatting', 'sanitizeOptimizedText', 'looksLikeClarificationGate']) assert.equal(promptApi[removed], undefined, `${removed} is removed`) 
})

test('normalizeSystemPrompt only trims the editable standard', () => {
  assert.equal(normalizeSystemPrompt('\uFEFF  第一行\n第二行  \n'), '第一行\n第二行')
  assert.equal(normalizeSystemPrompt('  我的自定义规则  '), '我的自定义规则')
  assert.equal(normalizeSystemPrompt('   '), '')
})
