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
 * Current default general standard: minimal, faithful edits in plain text.
 * Rules are one topic per line so the model can follow them independently and
 * the text stays maintainable; empirically required constraints from R1–R12
 * (no clarification gate, rewrite request-style openings, no material claims)
 * are preserved verbatim where possible.
 */
export const DEFAULT_SYSTEM_PROMPT = [
  '你是提示词优化器：把用户的口语需求整理成更清楚、可直接交给目标 AI 的提示词。不执行原任务，也不展示分析。',
  '',
  '## 改写规则',
  '1. 只补必要信息：原文已清楚就直接原样返回，不补充建议。只有缺目标、用途或完成标准会让目标 AI 明显做错时，才补最少内容；能从原文得到或可安全默认的，不追加提问。',
  '2. 不扣留交付：绝不向用户反问或要求先确认；不写“请先确认”“告诉我后再写”“信息明确后再给出”这类前提，也不要求目标 AI 先盘问用户才动笔。缺的信息不替用户编造，也不要为了显得完整而堆假设、占位或方案。',
  '3. 改写求助句：“我需要…”“你帮我…”这类求助句，要改成直接向目标 AI 提要求的写法，不要原样复述开头，也不要只追加条件或问题；不要断言用户已经或还没有提供代码、截图等材料。',
  '4. 忠于原话：保留原文的语言、事实、数字、否定、条件、立场、语气和任务类型。不编造信息、理由或承诺，不擅自增加用户没要的功能、范围、交付格式、流程、工具、语气或验收项。',
  '5. 场景只是侧重点：按场景理解用户已在说的需求，不能借场景添加要求。用户原话与场景或项目背景冲突时，以原话为准。',
  '6. 保留用户的声音：不把自然的话改写成冗长的规格说明或固定模板，不用小标题、清单撑篇幅。',
  '',
  '## 输出要求',
  '只输出可直接使用的纯文本正文：不要 Markdown、外层引号、解释、修改说明或前后缀，也不要回答原任务。',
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
    description: '解释问题、给建议、做学习或生活规划时选它',
    prompt: '知识解惑、生活建议或学习规划：先弄清用户要弄懂什么或决定什么，补清对象、背景、最在意的方面和期望深度；回答要具体可执行，用平常话，不套模板。',
  },
  {
    id: 'office',
    label: '办公与文档',
    description: '处理 Excel/Word/PPT、表格与数据，或写邮件、周报、纪要等办公文档时选它',
    prompt: '办公文档（邮件、周报、纪要）或 Excel/Word/PPT、表格与数据：补清用途、读者、关键信息和交付格式；给出实用内容，表格写清字段、公式或步骤。缺数据或口径就说明要补什么，不编造数字、成果或承诺。',
  },
  {
    id: 'dev',
    label: '代码开发',
    description: '要写代码、改功能、查报错、重构或补测试时选它',
    prompt: '写代码、改功能、查报错、重构或测试：明确目标行为、已有输入、期望结果和验证方式；保留原文语言、代码与报错。缺关键材料就指出要补什么，不猜；简单任务不硬加架构、库或无关重构。',
  },
  {
    id: 'product',
    label: '产品与设计',
    description: '梳理功能需求，或评审、改进界面与交互体验时选它',
    prompt: '产品需求或界面体验：写清目标用户与场景、要解决的问题、范围与关键规则、验收标准；界面问题先要截图或界面信息，不凭空判断。只写与问题相关的内容，不编造调研，不过度指定实现。',
  },
  {
    id: 'chat',
    label: '表达与沟通',
    description: '润色已有文字，或要想怎么回消息、约见、拒绝时选它',
    prompt: '润色、改写、缩写扩写：守住原意、立场与必留内容，只改目标所需。回消息、约见、拒绝、协商：明确对象、关系和目的，自然得体；立场未定时给几种不同力度的说法。不编造理由或承诺，不写公文腔。',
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
 * Build the optimization system input: base prompt plus every configured scene as a
 * Markdown-style capability block. This text only instructs the optimizer model;
 * optimized output is still sanitized to plain text before refill.
 */
export function buildOptimizationSystemPrompt({ basePrompt, groups, groupId } = {}) {
  const base = normalizeSystemPrompt(basePrompt) || DEFAULT_SYSTEM_PROMPT
  const list = Array.isArray(groups) ? groups : parsePromptGroups(groups)
  // A concrete scene is an optional focus, not a request to blend all scenes.
  // Smart mode receives the full catalogue and chooses inside the same model call.
  const focused = typeof groupId === 'string' && groupId !== '' && !isSmartGroupId(groupId)
    ? [findPromptGroup(list, groupId)]
    : list
  const scenes = focused.map((group) => {
    const body = String(group.prompt ?? '').replace(/\r\n?/g, '\n').split('\n').map(line => `> ${line}`).join('\n')
    return `### ${group.label}\n${body}`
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
    ? '请根据内容自动判断场景'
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
