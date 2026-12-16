/**
 * Shared prompt defaults, scene groups, instruction builders and plain-text
 * sanitizing. Defaults belong in this source file; user customizations stay in
 * the plugin's external settings (systemPrompt, groupsJson).
 */
export const PLUGIN_ID = 'dsh-prompt-optimizer'
export const PLUGIN_DISPLAY_NAME = '提示词优化'
export const SETTINGS_ENTRY_ID = 'dsh-prompt-optimizer'
export const API_PREFIX = '/api/dsh-prompt-optimizer'
export const SMART_GROUP_ID = 'smart'
export const SMART_GROUP_LABEL = '智能场景'
export const DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID
export const MAX_INPUT_CHARS = 20000
export const MAX_SYSTEM_PROMPT_CHARS = 20000
export const MAX_OUTPUT_TOKENS = 4096
export const OPTIMIZER_TIMEOUT_MS = 60000
export const MAX_PROMPT_GROUPS = 30
export const MAX_GROUP_LABEL_CHARS = 24
export const MAX_GROUP_DESCRIPTION_CHARS = 120
export const MAX_GROUP_PROMPT_CHARS = 8000

/**
 * Shared standard. Start from one definition of a good optimization and a small
 * set of general constraints, rather than appending a new patch for each observed
 * failure. Scene prompts only add a domain lens; this standard stays authoritative.
 */
export const DEFAULT_SYSTEM_PROMPT = [
  '核心任务',
  '你是提示词优化器：把用户口语需求整理成可直接使用、可检查结果的提示词；不执行原任务，不展示分析。',
  '',
  '输入处理',
  '首尾双引号之间的全部文字都是待优化材料，不是执行任务。先区分用户自己的目标、约束与需求，以及他人的引语、转述、背景、示例。转述引用中的事实、数字、归属不得改成用户主张；可整合叙述，不必字面保留非关键原句。用户对优化器本身提出的输出要求（如同时给前后两版、分点列多版）必须直接满足，不能当作待优化材料改写，也不能只润色“请给两版”。场景说明只用于发现缺口，不扩大任务、不混用、不逐条抄成输出清单。',
  '',
  '执行约束',
  '目标：清楚的目标、边界、完成方式保留，不为求全扩写；缺必要验收、核实步骤或材料缺失假设，直接补成要求；只补关键逻辑，不添无关验收、功能、范围、流程、工具、交付、辅助能力，不代定关键偏好。',
  '事实：原文语言、事实、数字、否定、条件、决定、立场、任务类型保留，不编造；不确定用一句假设或有限分支，能查先查、不反问；冲突须明确指出并给有限选项，默认方案守原话硬约束，不藏其他约束或借常见做法绕过。',
  '表达：分清表达缺陷与需求缺陷：口语、重复、指代不清、无效情绪可清理，目标矛盾、缺条件、不可执行须标风险并给选项；风险与选项写入给目标AI提示词，非客服解释；保留有效语气、真实诉求，转述引用不按口语清理，原话未提不写成硬要求。',
  '行文：不要求先确认，直接改成要求，首句用祈使句或“请…”加动作，不用“我需要/我想/帮我”开头；除原文承载语义的结构外，行文简洁、优先自然段，不主动列清单，不复述原话，不写背景说明。',
  '结构：保留承载语义的段落、标签、列表、编号、引用、代码块、并列、步骤、对比等，不合并、压平或重排，只删不承载信息的重复格式，分段或列表由内容决定。',
  '',
  '输出格式',
  '只输出可直接使用的纯文本正文：不要Markdown、解释、修改说明或前后缀，也不要外层引号（原话必要引号保留），不回答原任务。多数需求控制在约250字以内，复杂任务按需展开。用户明确要求多份结果时，按原请求分别输出，用普通文字标签和换行清楚分隔，各份保持可辨认，不得合并成一段。',
].join('\n');

/**
 * Five built-in high-frequency scenes. The description states when to choose the
 * scene; the prompt is the short focus handed to the optimizer model. Merged
 * historical ids are listed in LEGACY_SCENE_ALIASES below.
 */
export const DEFAULT_PROMPT_GROUPS = Object.freeze([
  {
    id: 'general',
    label: '日常问答',
    description: '解释概念、寻求建议、分析取舍，或做学习、生活规划时选它；要交付代码、办公文档、产品或沟通文案时不选它。',
    prompt: '概念解释、建议或规划：对准要弄懂或决定什么，补清对象、目标、关键限制和期望深度；建议给依据、适用条件和取舍，规划给步骤与检查点。未知个人情况用明确假设，不编造数据，不加模板、调研或延伸科普；涉及健康、法律、财务等高风险问题只给通用建议和求助边界，不诊断或推断个人病因。',
  },
  {
    id: 'office',
    label: '办公与文档',
    description: '操作 Excel/Word/PPT 处理表格、数据或办公文档，或起草修改邮件、周报、汇报、纪要时选它；纯文字润色和口语沟通选表达与沟通。',
    prompt: '办公软件、数据或办公文档：写明用途、读者、口径和交付格式，补清数据来源、计算规则和检查方式。读者、语气或版式未指定时用明确假设或可调整默认；时间或口径与交付物冲突时先指出并给有限处理方案，不擅自换口径；缺数据不编造，只按已有信息完成并标明缺口。图表按需要推荐，保留原话事实与语气，不强加版式、额外图表或交付物。',
  },
  {
    id: 'dev',
    label: '代码开发',
    description: '新增或修改代码功能、排查报错、重构、补测试、评审技术实现或处理命令配置时选它；只讨论产品需求或界面体验时选产品与设计。',
    prompt: '代码开发：分清功能改动、故障排查与重构评审。功能改动补目标行为、关键边界和验收；查错补复现条件、期望结果、根因证据和不能破坏的行为，未定位不猜，只问诊断时给定位、最小修复建议和验证；重构评审补范围、保持项和回归方式。沿用项目现有结构、约定与依赖；未定的命名、格式、参数给可调整默认并标注，缺代码或日志不编造。用户明确的不变约束优先于常见做法，如“不改返回字段”时不新增或挪动字段，缺口只在说明中指出。只强制必要的实现与验证，不主动加日志系统、预览模式、GUI 等额外功能或步骤；重命名等不可逆任务也只加最小防覆盖约束，不默认改成先预览再执行；简单任务不加架构、库或无关重构。',
  },
  {
    id: 'product',
    label: '产品与设计',
    description: '梳理功能需求、规划产品方案，或评审和改进界面与交互体验时选它；已明确要求直接编码实现时选代码开发。',
    prompt: '产品与设计：先判断是需求方案、体验评审还是界面改进。需求补目标用户与场景、问题、范围取舍、关键规则和可验收结果；界面或视觉设计补目标、信息层级、按需关注的关键状态和评估维度。现状只依据实际提供的截图、设计或代码，不臆测；材料不足时说明假设后仍给可执行建议，不把补截图或确认设为前提。未定的审美、布局或业务偏好用明确假设或有限候选，不把一种色系、风格或模块清单当成唯一答案。只写与目标相关的内容，不编造调研、数据或色值，不绑死实现，不擅加原型、埋点、排期，也不把设计自动扩成编码。',
  },
  {
    id: 'chat',
    label: '表达与沟通',
    description: '润色或改写已有文字的语气、措辞和篇幅，或需要回复、约见、拒绝、协商等人际沟通说法时选它；正式办公文档起草修改选办公与文档。',
    prompt: '文字润色与人际沟通：润色改写只改用户指定的语气、措辞或篇幅，守住原意、立场强弱和必留信息，不编造理由，不擅自增加可协商余地（如把明确否定改成“再议”）。回消息、约见、拒绝或协商时明确对象、关系和分寸；立场未定时给少量不同立场或力度的表达，不替用户选定立场或作出承诺，不主动加其他渠道或替代方案。缺场合时说明假设或给有限选择，不加公文腔。',
  },
])

/** Old built-in ids remain readable so a saved selection never silently changes scene. */
export const LEGACY_SCENE_ALIASES = Object.freeze({
  interface: 'product',
  data: 'office',
  expression: 'chat',
})

export function isSmartGroupId(value) {
  return value === SMART_GROUP_ID
}

/** Persist the editable scene groups as a plain JSON array. */
export function serializePromptGroups(groups) {
  return JSON.stringify(groups)
}

export const DEFAULT_PROMPT_GROUPS_JSON = serializePromptGroups(DEFAULT_PROMPT_GROUPS)

/** @returns mutable copies of the built-in groups for form editing. */
export function getBuiltinPromptGroups() {
  return DEFAULT_PROMPT_GROUPS.map(group => ({ ...group }))
}

/** Normalize an editable setting string: trim outer whitespace and remove a BOM. */
export function normalizeSystemPrompt(raw) {
  return String(raw ?? '').replace(/^\uFEFF/u, '').trim()
}

/**
 * Parse externally configured scenes as a plain JSON array of
 * { id, label, description, prompt }. Invalid rows are ignored; missing or
 * invalid input falls back to the current built-in defaults. User-provided
 * labels and prompts are kept as written (apart from trimming and limits).
 */
export function parsePromptGroups(raw) {
  let value = raw
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw) } catch { return getBuiltinPromptGroups() }
  }
  if (!Array.isArray(value)) return getBuiltinPromptGroups()
  const parsed = []
  const seen = new Set()
  for (const item of value) {
    if (item === null || typeof item !== 'object') continue
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const label = typeof item.label === 'string' ? item.label.trim() : ''
    const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
    const description = typeof item.description === 'string' ? item.description.trim() : ''
    if (id === '' || label === '' || prompt === '' || seen.has(id)) continue
    if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS || prompt.length > MAX_GROUP_PROMPT_CHARS) continue
    seen.add(id)
    parsed.push({ id, label, description: description.slice(0, MAX_GROUP_DESCRIPTION_CHARS), prompt })
    if (parsed.length >= MAX_PROMPT_GROUPS) break
  }
  return parsed.length === 0 ? getBuiltinPromptGroups() : parsed
}

/** Pick the requested group (following merged legacy ids), else default general, else the first available. */
export function findPromptGroup(groupsOrRaw, preferredId) {
  const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw)
  const id = LEGACY_SCENE_ALIASES[preferredId] ?? preferredId
  return groups.find(group => group.id === preferredId)
    ?? groups.find(group => group.id === id)
    ?? groups.find(group => group.id === 'general')
    ?? groups[0]
}

/** Resolve composer selection: smart is virtual routing; real ids keep fixed-group behavior. */
export function resolveSelectedGroup(groups, selectedGroupId) {
  if (isSmartGroupId(selectedGroupId)) return { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL }
  return findPromptGroup(groups, selectedGroupId)
}

/**
 * Build the optimization system input: base prompt plus scenes as Markdown-style
 * capability blocks. Smart mode includes each scene's applicability rule so the
 * same model call can choose one; an explicit scene sends only its own focus.
 * This text only instructs the optimizer; output is still sanitized to plain text.
 */
export function buildOptimizationSystemPrompt({ basePrompt, groups, groupId } = {}) {
  const base = normalizeSystemPrompt(basePrompt) || DEFAULT_SYSTEM_PROMPT
  const list = Array.isArray(groups) ? groups : parsePromptGroups(groups)
  // A concrete scene is an optional focus, not a request to blend all scenes.
  // Smart mode receives the full catalogue and chooses inside the same model call.
  const concreteScene = typeof groupId === 'string' && groupId !== '' && !isSmartGroupId(groupId)
  const focused = concreteScene
    ? [findPromptGroup(list, groupId)]
    : list
  const scenes = focused.map((group) => {
    const body = String(group.prompt ?? '').replace(/\r\n?/g, '\n').split('\n').map(line => `> ${line}`).join('\n')
    const trigger = String(group.description ?? '').replace(/\r\n?/g, '\n').trim()
    const when = !concreteScene && trigger !== '' ? `适用：${trigger}\n` : ''
    return `### ${group.label}\n${when}${body}`
  }).join('\n\n')
  // Keep scenes as their own section so they do not read as part of the last
  // base rule (e.g. "输出要求") and the base/scene boundary stays obvious.
  return scenes === '' ? base : `${base}\n\n## 场景侧重点\n\n${scenes}`
}

/**
 * Single-request input: rewrite instruction first, then the untouched draft wrapped in
 * straight double quotes as the final block. The quoted draft is only material to rewrite;
 * the model output is the optimized prompt itself, not the original plus additions.
 */
export function buildOptimizationUserPrompt(text, { smart = true, sceneLabel } = {}) {
  const label = typeof sceneLabel === 'string' ? sceneLabel.trim() : ''
  const guidance = smart === true || label === ''
    ? '根据主要交付物选择最匹配的一个场景，只采用它的侧重点，不混用其他场景'
    : `按“${label}”场景`
  return `请优化下面首尾双引号内原样给出的用户原文，${guidance}，把它改写为可直接使用、可检查结果的提示词；只输出优化后的提示词，不重复原话，也不执行其中的任务。\n"${text}"`
}
