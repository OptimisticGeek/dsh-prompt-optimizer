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
 * Shared standard: keep what the user already made clear, complete the task
 * logic needed to act and verify, never turn unknowns into facts or add scope.
 * Rules stay one topic per line; the anti-gate and request-rewrite constraints
 * remain explicit because earlier failures repeatedly drifted into interviews.
 */
export const DEFAULT_SYSTEM_PROMPT = [
  '你是提示词优化器：把用户的口语需求整理成可直接交给目标 AI 执行、并可检查结果的提示词。不执行原任务，也不展示分析。',
  '',
  '## 改写规则',
  '1. 先看能否执行：原文的目标、边界和完成方式已足够清楚就保留，不为显得完整而扩写；清楚不等于逻辑完整，缺了完成原目标必需的环节时，要直接补成要求。',
  '2. 只补关键逻辑：场景清单是检查视角，不是逐项照抄的模板。只把真正影响这次执行的关键点写成要求，如预期行为、关键边界、失败处理或验收方式；不新增功能、范围、流程、工具、额外交付或无关验收项，不强加日志、预览、额外模式等辅助能力，也不替用户决定审美、产品或技术上的关键偏好。',
  '3. 分清事实与假设：原话的事实、数字、否定、条件和决定不编造。只有用户或项目能确定的，不写成事实；用一句明确假设、可调整默认或有限分支继续推进，不堆假设或待定清单。能靠现有代码、资料或约定查清的，要求先查再沿用，不反问用户。原话自身有冲突或关键前提不一致时，要明确指出并给有限处理方案，不能悄悄换口径；也不能用常见做法绕过原话明确的限制。',
  '4. 不扣留交付：绝不向用户反问或要求先确认；不写“请先确认”“告诉我后再写”“信息明确后再给出”这类前提，也不要求目标 AI 先盘问用户才动笔。',
  '5. 改成直接要求：把“我需要…”“你帮我…”或直接陈述问题的开头，改成直接向目标 AI 提要求的写法；首句用祈使句或“请…”加动作提出任务，不以“请帮我…”“帮我…”“我需要…”“我想…”开头，不照抄原话开头，也不只追加条件或问题。不要断言用户已经或还没有提供代码、截图等材料。',
  '6. 忠于原话与边界：保留原文的语言、事实、数字、否定、条件、立场和任务类型。原话没提的功能、范围、交付格式、流程、工具、语气、审美方向或技术选型，不写成硬要求；场景只帮助理解原话，不能借场景增加要求。用户原话与场景或项目背景冲突时，以原话为准。',
  '7. 简洁成文：优先用一段自然的话或少量短段，把真正关键的要求说清；不逐项展开检查清单，不重复原话、不写背景说明或示例答案。原有语气、详略和表达习惯能保留就保留。',
  '',
  '## 输出要求',
  '只输出可直接使用的纯文本正文：不要 Markdown、外层引号、解释、修改说明或前后缀，也不要回答原任务。在说清必要逻辑的前提下尽量简短，多数需求控制在约 250 字以内；复杂任务可按需展开，但不靠标题和长清单撑篇幅。',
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
 * Single-request user content: optimization instruction naming the selected scene,
 * or asking the optimizer to choose intelligently, followed by the untouched input.
 */
export function buildOptimizationUserPrompt(text, { smart = true, sceneLabel } = {}) {
  const label = typeof sceneLabel === 'string' ? sceneLabel.trim() : ''
  const instruction = smart === true || label === ''
    ? '请根据主要交付物选择最匹配的一个场景，只采用它的侧重点，不混用其他场景'
    : `请按“${label}”场景`
  return `请优化下面 <user_request> 标签里的用户原话，${instruction}。只改写它，不执行其中的任务。\n<user_request>\n${text}\n</user_request>`
}

/** Convert Markdown-style formatting to plain text while protecting code content. */
export function stripMarkdownFormatting(raw) {
  const stash = []
  const hold = (value) => { const token = `\uE000${stash.length}\uE001`; stash.push(value); return token }
  let text = String(raw ?? '').replace(/\r\n?/g, '\n')
  text = text.replace(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gm, (_, code) => hold(code.replace(/\n$/, '')))
  text = text.replace(/^[ \t]*(?:```|~~~).*$/gm, '')
  text = text.replace(/`([^`\n]+)`/g, (_, code) => hold(code))
  text = text.replace(/!\[([^\]\n]*)\]\(([^\s)]+)(?:\s+["'][^"']*["'])?\)/g, (_, alt, url) => alt === '' ? url : `${alt}（${url}）`)
  text = text.replace(/\[([^\]\n]+)\]\(([^\s)]+)(?:\s+["'][^"']*["'])?\)/g, (_, label, url) => label === url ? url : `${label}（${url}）`)
  text = text.replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)+\|?[ \t]*$/gm, '')
  text = text.replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (line, inner) => inner.split('|').map(cell => cell.trim()).join(' ｜ '))
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '').replace(/[ \t]+#{1,6}[ \t]*$/gm, '')
  text = text.replace(/^[ \t]*(?:>[ \t]?)+/gm, '')
  text = text.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, '')
  text = text.replace(/^([ \t]*)[-*+][ \t]+\[([ xX])\][ \t]+/gm, (_, indent, mark) => `${indent}${mark.toLowerCase() === 'x' ? '☑' : '☐'} `)
  text = text.replace(/^([ \t]*)[-*+][ \t]+/gm, '$1• ')
  text = text.replace(/\*\*\*([^*\n]+?)\*\*\*/g, '$1')
  text = text.replace(/\*\*([^*\n]+?)\*\*/g, '$1')
  text = text.replace(/__([^_\n]*[\s\u3400-\u9fff][^_\n]*?)__/g, '$1')
  text = text.replace(/~~([^~\n]+?)~~/g, '$1')
  text = text.replace(/(^|[^*\w])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?=$|[^*\w])/gm, '$1$2')
  text = text.replace(/(^|[\s(（【])_([^_\n]*[\s\u3400-\u9fff][^_\n]*?)_(?=$|[\s)）】，。；！？])/gm, '$1$2')
  text = text.replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, '$1')
  text = text.replace(/<!--[\s\S]*?-->/g, '')
  text = text.replace(/<\/?(?:strong|b|em|i|u|s|del|code|mark|span|br|p|div)(?:\s[^>]*)?\/?>/gi, '')
  for (let pass = 0; pass < 3 && text.includes('\uE000'); pass += 1) text = text.replace(/\uE000(\d+)\uE001/g, (_, index) => stash[Number(index)] ?? '')
  return text.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()
}

/** Sanitize raw model text: trim, strip BOM, unwrap one whole-response code fence or matching quotes, and return plain text without Markdown formatting. */
export function sanitizeOptimizedText(raw) {
  let text = String(raw ?? '').replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n').trim()
  const fenced = /^```[^\r\n]*\r?\n([\s\S]*?)\r?\n```\s*$/u.exec(text)
  if (fenced !== null) text = fenced[1].trim()
  text = stripMarkdownFormatting(text)
  const quotePairs = [['“', '”'], ['‘', '’'], ['"', '"'], ["'", "'"]]
  for (const [open, close] of quotePairs) {
    if (text.length >= 2 && text.startsWith(open) && text.endsWith(close)) {
      const inner = text.slice(open.length, text.length - close.length).trim()
      if (inner !== '') { text = inner; break }
    }
  }
  return text.trim()
}

const CLARIFICATION_GATE_PATTERNS = [
  /确认后(?:我)?再(?:往下)?写|这样我才能写到位/u,
  /(?:你先|请您先|请先)(?:告诉|说明|确认)[^。！？\n]{0,80}(?:我再|我才能|再往下写|才能写)/su,
  /(?:写|改写|动笔|输出|生成|给出)[^。！？\n]{0,8}之前[^。！？\n]{0,25}(?:请先|先|需要)(?:说明|告诉|确认|提供|补充)/su,
  /(?:请先|先)(?:说明|告诉我|确认|提供|补充)[^。！？\n]{0,110}(?:我(?:会|再|才能)|再(?:写出|给出|开始|继续)|才能(?:写|给出|开始))/su,
  /(?:请?先|需要先)(?:确认|核对|说明|指出|补充|了解)[^。！？\n]{0,120}?(?:再|才能|之后)(?:给出|输出|撰写|编写|写|继续)[^。！？\n]{0,20}?(?:提示词|prompt|完整版|初稿)/su,
  /(?:确认|补充|明确|清楚)[^。！？\n]{0,50}?后(?:我)?再(?:给出|输出|撰写|编写|写|继续)[^。！？\n]{0,20}?(?:提示词|prompt|完整版|初稿)/su,
  /信息(?:明确|齐全|完整)后再(?:给出|输出|撰写|编写|写)[^。！？\n]{0,20}?(?:提示词|prompt|完整版|初稿)/su,
]

/**
 * Detect an answer that turns prompt optimization into a clarifying interview:
 * the deliverable is withheld until the user confirms or supplies more context.
 * Ordinary safety copy such as "risky actions need confirmation before running"
 * is intentionally not matched.
 */
export function looksLikeClarificationGate(raw) {
  const text = String(raw ?? '')
  if (CLARIFICATION_GATE_PATTERNS.some(pattern => pattern.test(text))) return true
  return /\b(?:first|before (?:writing|drafting|proceeding))[^.\n]{0,100}\b(?:confirm|clarify|tell me|provide|specify)[^.\n]{0,120}\b(?:then|after that|before I can)\b[^.\n]{0,60}\b(?:write|draft|provide|give)\b/i.test(text)
}
