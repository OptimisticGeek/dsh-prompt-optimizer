/**
 * Pure prompt-domain logic. The model-facing smart prompt and role files are
 * NOT embedded here: they live as independent Markdown files under prompt/ and
 * are supplied to createPromptKit by the Node loader or the browser build.
 * User customizations stay in plugin settings, separate from built-in files.
 */
export const PLUGIN_ID = 'dsh-prompt-optimizer'
export const SETTINGS_ENTRY_ID = 'dsh-prompt-optimizer'
export const API_PREFIX = '/api/dsh-prompt-optimizer'
export const SMART_GROUP_ID = 'smart'
export const SMART_GROUP_LABEL = '智能匹配'
export const DEFAULT_SELECTED_GROUP_ID = SMART_GROUP_ID
export const MAX_INPUT_CHARS = 20000
export const MAX_SYSTEM_PROMPT_CHARS = 20000
export const MAX_OUTPUT_TOKENS = 4096
export const OPTIMIZER_TIMEOUT_MS = 60000
export const MAX_PROMPT_GROUPS = 30
export const MAX_GROUP_LABEL_CHARS = 24
export const MAX_GROUP_DESCRIPTION_CHARS = 120
export const MAX_GROUP_PROMPT_CHARS = 8000

export const SMART_PROMPT_FILENAME = 'smart_default.md'
export const INPUT_SECTION_HEADING = '## 待优化原文'
export const HISTORY_VARIABLE = '{{history}}'
export const INPUT_VARIABLE = '{{input}}'
/** Always appended by code; the editable smart prompt file must not contain this section or its placeholder. */
export const INPUT_SECTION_TEMPLATE = INPUT_SECTION_HEADING + '\n\n' + INPUT_VARIABLE
export const CONVERSATION_CONTEXT_HEADING = '## 最近会话'
/** Code-owned injection block. Only the history transcript replaces {{history}}. */
export const HISTORY_SECTION_TEMPLATE = CONVERSATION_CONTEXT_HEADING + '\n\n' + HISTORY_VARIABLE
/** Full user-message template when history exists; {{input}} stays a separate final section. */
export const USER_PROMPT_WITH_HISTORY_TEMPLATE = HISTORY_SECTION_TEMPLATE + '\n\n' + INPUT_SECTION_TEMPLATE

/**
 * Built-in role order/codes. The code comes from the filename; display label,
 * description and guidance all come from the pure Markdown role file itself.
 */
export const BUILTIN_SCENE_IDS = Object.freeze(['dev', 'expression', 'report', 'product', 'ui', 'bug-fix', 'comm'])

/** Only an explicit stored `false` disables a role; legacy records without the field stay enabled. */
export function isGroupEnabled(group) {
  return group?.enabled !== false
}

const TEMPLATE_PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9]*)\}\}/gu
// Previous versions allowed either heading inside the editable smart prompt. They are now recognized only to strip legacy saved custom prompts.
const LEGACY_INJECTION_HEADING_LINE = /^##[ \t]+待优化(?:正文|原文)[ \t]*$/u

/** Normalize a loaded prompt file: remove BOM, unify LF and trim file-level whitespace only. */
export function normalizePromptAsset(raw) {
  return String(raw ?? '').replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n').trim()
}

function cleanTemplateSection(raw) {
  // Trailing spaces at line ends are editor noise here, not meaningful prompt text.
  return String(raw).split('\n').map(line => line.replace(/[ \t]+$/u, '')).join('\n').trim()
}

/** The smart prompt file is pure rules plus {{scenes}}; input injection is code-owned. */
function compileSmartRules(filename, raw) {
  const normalized = cleanTemplateSection(normalizePromptAsset(raw))
  if (normalized === '') throw new Error(filename + ': smart prompt is empty')
  if (normalized.split('\n').some(line => LEGACY_INJECTION_HEADING_LINE.test(line.trim()))) {
    throw new Error(filename + ': remove the editable input section; "' + INPUT_SECTION_HEADING + '" is appended automatically by code')
  }
  const found = [...normalized.matchAll(TEMPLATE_PLACEHOLDER)].map(match => match[1])
  for (const key of found) if (key !== 'scenes') throw new Error(filename + ' system: unknown placeholder {{' + key + '}}')
  if (!found.includes('scenes')) throw new Error(filename + ' system: missing required placeholder {{scenes}}')
  return normalized
}

/** Saved prompts from the previous format may still carry an input section; remove it so it cannot leak into system or duplicate the fixed suffix. */
function stripLegacyInputSection(raw) {
  const lines = cleanTemplateSection(raw).split('\n')
  const index = lines.findIndex(line => LEGACY_INJECTION_HEADING_LINE.test(line.trim()))
  return index < 0 ? cleanTemplateSection(raw) : cleanTemplateSection(lines.slice(0, index).join('\n'))
}

function renderTemplate(filename, section, source, values) {
  return source.replace(TEMPLATE_PLACEHOLDER, (match, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(filename + ' ' + section + ': no value for placeholder {{' + key + '}}')
    return String(values[key])
  })
}

function headingLevelOf(line) {
  const match = String(line ?? '').match(/^(#{1,6})[ \t]+/u)
  return match === null ? 0 : match[1].length
}

/**
 * Reusable role section extracted from the built-in smart prompt: the nearest
 * heading above {{scenes}} through the placeholder. Custom prompts without the
 * placeholder keep receiving this section, without duplicating unrelated rules
 * that precede it.
 */
function extractSceneBlock(systemTemplate) {
  const lines = String(systemTemplate ?? '').split('\n')
  const placeholderIndex = lines.findIndex(line => line.includes('{{scenes}}'))
  if (placeholderIndex < 0) return ''
  let sceneHeading = -1
  for (let index = placeholderIndex; index >= 0; index -= 1) {
    if (headingLevelOf(lines[index]) > 0) { sceneHeading = index; break }
  }
  if (sceneHeading < 0) return ''
  let blockEnd = lines.length
  for (let index = placeholderIndex + 1; index < lines.length; index += 1) {
    if (headingLevelOf(lines[index]) > 0) { blockEnd = index; break }
  }
  return lines.slice(sceneHeading, blockEnd).join('\n').trim()
}

/**
 * Parse one self-contained built-in role file. It is pure Markdown with no
 * front matter:
 *   ## 职业名
 *   > 一句话功能说明
 *
 *   职业提示词正文……
 * The id comes from the filename, the label from the level-two heading and the
 * description from the blockquote directly beneath it. No trigger metadata is
 * stored or sent to the model; the small description doubles as routing context.
 */
export function parseScenePromptFile(id, raw) {
  const filename = id + '_default.md'
  const normalized = normalizePromptAsset(raw)
  if (normalized === '') throw new Error(filename + ': role file is empty or missing')
  const lines = normalized.split('\n')
  const heading = lines[0]?.match(/^##[ \t]+(.+?)[ \t]*$/u)
  if (heading === null || heading === undefined) throw new Error(filename + ': expected a "## 职业名" heading on line 1')
  const label = heading[1].trim()
  if (label === '') throw new Error(filename + ': role heading must not be empty')
  let index = 1
  if (!/^>/u.test(lines[index] ?? '')) throw new Error(filename + ': expected a "> 功能说明" blockquote directly below "## ' + label + '"')
  const quote = []
  while (index < lines.length && /^>/u.test(lines[index])) {
    quote.push(lines[index].replace(/^>[ \t]?/u, '').trim())
    index += 1
  }
  const description = quote.join(' ').replace(/\s+/gu, ' ').trim()
  if (description === '') throw new Error(filename + ': blockquote description must not be empty')
  if (index < lines.length && lines[index].trim() !== '') throw new Error(filename + ': leave one blank line after the blockquote description')
  while (index < lines.length && lines[index].trim() === '') index += 1
  const prompt = lines.slice(index).join('\n').trim()
  if (prompt === '') throw new Error(filename + ': role guidance after the blockquote description is empty')
  return { id, label, description, prompt }
}

/**
 * Stored records from older builds kept the authored title inside `prompt` and
 * carried a triggers array. New records store guidance only. Strip a legacy
 * leading title for compatibility; deeper headings stay as part of the body.
 */
function normalizeStoredPrompt(raw, label, legacy = false) {
  const normalized = String(raw ?? '').replace(/\r\n?/g, '\n').trim()
  const lines = normalized.split('\n')
  const heading = lines[0]?.match(/^#{1,2}[ \t]+(.+?)[ \t]*$/u)
  if (heading !== null && heading !== undefined && (legacy || heading[1].trim() === label)) {
    return lines.slice(1).join('\n').trim()
  }
  return normalized
}

/** Bind pure policy logic to loaded Markdown assets. */
export function createPromptKit({ smartDefault, sceneFiles } = {}) {
  const smartRules = compileSmartRules(SMART_PROMPT_FILENAME, smartDefault)
  const scenes = []
  for (const id of BUILTIN_SCENE_IDS) {
    const filename = id + '_default.md'
    let role
    try {
      role = parseScenePromptFile(id, sceneFiles?.[id])
    } catch (error) {
      if (error instanceof Error && error.message.startsWith(filename + ':')) throw error
      throw new Error(filename + ': ' + (error?.message || 'invalid role file'))
    }
    if (role.label.length > MAX_GROUP_LABEL_CHARS) throw new Error(filename + ': label exceeds ' + MAX_GROUP_LABEL_CHARS + ' characters')
    if (role.description.length > MAX_GROUP_DESCRIPTION_CHARS) throw new Error(filename + ': description exceeds ' + MAX_GROUP_DESCRIPTION_CHARS + ' characters')
    if (role.prompt.length > MAX_GROUP_PROMPT_CHARS) throw new Error(filename + ': prompt exceeds ' + MAX_GROUP_PROMPT_CHARS + ' characters')
    scenes.push(Object.freeze({ id, label: role.label, description: role.description, prompt: role.prompt, enabled: true }))
  }
  // system is the editable rules/roles only; user is the immutable code-owned input suffix.
  const templates = Object.freeze({
    system: smartRules,
    user: INPUT_SECTION_TEMPLATE,
    history: HISTORY_VARIABLE,
    userWithHistory: USER_PROMPT_WITH_HISTORY_TEMPLATE,
  })
  const defaultSceneBlock = extractSceneBlock(smartRules)

  const DEFAULT_SMART_PROMPT = smartRules
  const DEFAULT_PROMPT_GROUPS = Object.freeze(scenes)
  const DEFAULT_PROMPT_GROUPS_JSON = JSON.stringify(DEFAULT_PROMPT_GROUPS)

  function isSmartGroupId(value) { return value === SMART_GROUP_ID }

  /** Empty string means "not customized": follow the current built-in prompt. */
  function serializePromptGroups(groups) {
    const json = JSON.stringify(groups)
    return json === DEFAULT_PROMPT_GROUPS_JSON ? '' : json
  }

  function copyGroup(group) { return { ...group } }

  function getBuiltinPromptGroups() { return DEFAULT_PROMPT_GROUPS.map(copyGroup) }

  function normalizeSystemPrompt(raw) { return String(raw ?? '').replace(/^\uFEFF/u, '').trim() }

  function resolveSmartPrompt(raw) {
    const normalized = normalizeSystemPrompt(raw)
    if (normalized === '') return DEFAULT_SMART_PROMPT
    // Old saved custom prompts may include a prior input section; strip it and use the fixed suffix instead.
    const rules = stripLegacyInputSection(normalized)
    return rules === '' ? DEFAULT_SMART_PROMPT : rules
  }

  /**
   * Parse saved custom roles. Empty, invalid or empty-result input follows the
   * built-in catalogue. Legacy triggers/exclusions are ignored rather than kept
   * as hidden state, so saving an old custom catalogue naturally drops them.
   */
  function parsePromptGroups(raw) {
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
      const rawPrompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
      const description = typeof item.description === 'string' ? item.description.replace(/\s+/gu, ' ').trim().slice(0, MAX_GROUP_DESCRIPTION_CHARS) : ''
      if (id === '' || label === '' || rawPrompt === '' || seen.has(id) || isSmartGroupId(id)) continue
      if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS) continue
      const prompt = normalizeStoredPrompt(rawPrompt, label, Object.hasOwn(item, 'triggers'))
      if (prompt === '' || prompt.length > MAX_GROUP_PROMPT_CHARS) continue
      seen.add(id)
      parsed.push({ id, label, description, prompt, enabled: item.enabled !== false })
      if (parsed.length >= MAX_PROMPT_GROUPS) break
    }
    return parsed.length === 0 ? getBuiltinPromptGroups() : parsed
  }

  /** Enabled roles only; disabled roles stay in settings but never enter prompts or selection menus. */
  function enabledPromptGroups(groupsOrRaw) {
    const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw)
    return groups.filter(isGroupEnabled)
  }

  function findPromptGroup(groupsOrRaw, preferredId) {
    const groups = enabledPromptGroups(groupsOrRaw)
    return groups.find(group => group.id === preferredId) ?? groups[0]
  }

  /**
   * Resolve a saved or requested role id to the id that may actually be used.
   * Smart is always selectable; a concrete choice that is disabled falls back to
   * smart, while an unknown legacy id keeps the old first-enabled fallback.
   */
  function resolveGroupSelection(groupsOrRaw, selectedGroupId) {
    if (typeof selectedGroupId !== 'string' || selectedGroupId === '' || isSmartGroupId(selectedGroupId)) return SMART_GROUP_ID
    const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw)
    const requested = groups.find(group => group.id === selectedGroupId)
    if (requested !== undefined) return isGroupEnabled(requested) ? requested.id : SMART_GROUP_ID
    return groups.find(isGroupEnabled)?.id ?? SMART_GROUP_ID
  }

  function resolveSelectedGroup(groups, selectedGroupId) {
    const id = resolveGroupSelection(groups, selectedGroupId)
    if (isSmartGroupId(id)) return { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL }
    return findPromptGroup(groups, id)
  }

  /** Keep any nested authored headings strictly below the generated ### role title. */
  function demoteHeading(line, level) {
    const match = String(line ?? '').match(/^#{1,6}[ \t]+(.+?)[ \t]*$/u)
    return match === null ? String(line ?? '') : '#'.repeat(level) + ' ' + match[1]
  }

  /**
   * Render one professional lens as the final prompt block:
   *   ### 职业名
   *   > 功能说明
   *
   *   职业提示词正文（不再注入触发条件，也不额外套“侧重点：”）
   */
  function smartSceneProfile(group) {
    const label = String(group?.label ?? '').trim()
    const description = String(group?.description ?? '').replace(/\s+/gu, ' ').trim()
    const body = normalizeStoredPrompt(group?.prompt, label)
    const nested = body.split('\n').map(line => {
      const match = line.match(/^(#{1,6})[ \t]+/u)
      return match !== null && match[1].length <= 3 ? demoteHeading(line, 4) : line
    }).join('\n')
    const profile = ['### ' + label]
    if (description !== '') profile.push('> ' + description)
    if (nested !== '') profile.push('', nested)
    return profile.join('\n')
  }

  /**
   * Code-owned refinement clause, appended to every assembled optimization
   * system prompt: keep each rewrite leaner than the draft without ever
   * dropping constraints, variables or acceptance criteria.
   */
  const REFINEMENT_RULES = [
    '## 精炼原则',
    '',
    '- 删除不影响含义的废话、重复与冗余修饰，只保留任务被正确理解与执行所必需的信息。',
    '- 不删除约束、变量、验收标准与结构标题；不把用户的术语改写成另一套术语。',
    '- 不为短而短：每处删减都应让含义更清晰，而不是字符数更少。',
    '- 输出仍是改写后的完整提示词本身，不复述精炼过程、不加解释或对照。',
    '- 回复只含成品本身，首字符即成品首字符：严禁「优化后」「以下是」「好的」「我已…」等前缀，严禁「（证据…）」「说明…」「以上…」等后缀、自述或过程性话语，严禁职业名头或角色标签。',
  ].join('\n')

  function buildOptimizationSystemPrompt({ smartPrompt, groups, groupId } = {}) {
    const effectivePrompt = resolveSmartPrompt(smartPrompt)
    const allGroups = Array.isArray(groups) ? groups : parsePromptGroups(groups)
    const list = enabledPromptGroups(allGroups)
    const concreteScene = typeof groupId === 'string' && groupId !== '' && !isSmartGroupId(groupId)
    const selectedId = concreteScene ? resolveGroupSelection(allGroups, groupId) : SMART_GROUP_ID
    const picked = isSmartGroupId(selectedId) ? undefined : list.find(group => group.id === selectedId)
    const focused = isSmartGroupId(selectedId) ? list : (picked === undefined ? [] : [picked])
    let systemSource = effectivePrompt
    if (!systemSource.includes('{{scenes}}')) {
      if (focused.length === 0 || defaultSceneBlock === '') return `${systemSource}\n\n${REFINEMENT_RULES}`
      systemSource += '\n\n' + defaultSceneBlock
    }
    const sceneProfiles = focused.map(smartSceneProfile).join('\n\n')
    const rendered = renderTemplate(SMART_PROMPT_FILENAME, 'system', systemSource, { scenes: sceneProfiles })
    const base = sceneProfiles === '' ? rendered.replace(/\n{3,}/gu, '\n\n').trim() : rendered
    return `${base}\n\n${REFINEMENT_RULES}`
  }

  /**
   * Substitute the code-owned {{history}} and {{input}} variables in a single
   * pass. History values contain only completed prior rounds; the current draft
   * is injected solely as {{input}} under 待优化原文 and never added to history.
   * Literal brace text inside either value is never re-interpolated.
   */
  function buildOptimizationUserPrompt(inputText, { conversationContext } = {}) {
    const rawInput = String(inputText ?? '')
    const history = typeof conversationContext === 'string' && conversationContext.trim() !== ''
      ? conversationContext
      : ''
    const template = history === '' ? INPUT_SECTION_TEMPLATE : USER_PROMPT_WITH_HISTORY_TEMPLATE
    const values = { history, input: rawInput }
    return template.replace(/\{\{(history|input)\}\}/gu, (match, key) => values[key])
  }

  return Object.freeze({
    DEFAULT_SMART_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON,
    isSmartGroupId, serializePromptGroups, getBuiltinPromptGroups, normalizeSystemPrompt, resolveSmartPrompt,
    parsePromptGroups, enabledPromptGroups, findPromptGroup, resolveGroupSelection, resolveSelectedGroup,
    buildOptimizationSystemPrompt, buildOptimizationUserPrompt,
    REFINEMENT_RULES,
    templates,
  })
}
