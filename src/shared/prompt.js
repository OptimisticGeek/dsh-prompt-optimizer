/**
 * Pure prompt-domain logic. The model-facing smart prompt and scene files are
 * NOT embedded here: they live as independent Markdown files under prompt/ and
 * are supplied to createPromptKit by the Node loader or the browser build.
 * User customizations stay in plugin settings, separate from built-in files.
 */
export const PLUGIN_ID = 'dsh-prompt-optimizer'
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
export const MAX_GROUP_TRIGGERS_CHARS = 360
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

/** Built-in scene order/codes. All display metadata and prompt text come from each ${id}_default.md file. */
export const BUILTIN_SCENE_IDS = Object.freeze(['dev'])

/** Only an explicit stored `false` disables a scene; legacy records without the field stay enabled. */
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
 * Reusable scene section extracted from the built-in smart prompt: the nearest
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

function parseFrontMatterScalar(raw) {
  const value = String(raw ?? '').trim()
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    const parsed = JSON.parse(value)
    if (typeof parsed === 'string') return parsed
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) return value.slice(1, -1).replace(/''/gu, "'")
  return value
}

const SCENE_FRONT_MATTER_KEYS = Object.freeze(['id', 'label', 'description'])

/**
 * Parse one self-contained scene Markdown file:
 *   ---
 *   id: dev
 *   label: 代码开发
 *   description: 界面摘要
 *   triggers:
 *     - 一行触发条件
 *   ---
 *   ## 代码开发
 *   ...scene prompt...
 * The front matter is a deliberately small YAML subset: plain or quoted
 * single-line scalars for id/label/description and a block list for triggers.
 */
export function parseScenePromptFile(id, raw) {
  const filename = id + '_default.md'
  const normalized = normalizePromptAsset(raw)
  if (normalized === '') throw new Error(filename + ': scene file is empty or missing')
  const lines = normalized.split('\n')
  if (lines[0] !== '---') throw new Error(filename + ': expected YAML front matter starting with --- on line 1')
  let closing = -1
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index] === '---') { closing = index; break }
  }
  if (closing < 0) throw new Error(filename + ': front matter is missing its closing --- line')
  const prompt = lines.slice(closing + 1).join('\n').trim()
  if (prompt === '') throw new Error(filename + ': scene prompt body after front matter is empty')
  const meta = {}
  let listKey = null
  for (let index = 1; index < closing; index += 1) {
    const line = lines[index]
    if (line.trim() === '') continue
    const item = line.match(/^[ \t]+-[ \t]+(.*)$/u)
    if (item) {
      if (listKey !== 'triggers') throw new Error(filename + ': list item on line ' + (index + 1) + ' is only allowed under triggers')
      const value = parseFrontMatterScalar(item[1])
      if (value === '') throw new Error(filename + ': trigger on line ' + (index + 1) + ' is empty')
      meta.triggers.push(value)
      continue
    }
    if (/^[ \t]/u.test(line)) throw new Error(filename + ': unexpected indentation on line ' + (index + 1))
    listKey = null
    const field = line.match(/^([a-z][a-z0-9]*):(?:[ \t]+(.*))?$/u)
    if (!field) throw new Error(filename + ': expected a key: value entry on line ' + (index + 1))
    const key = field[1]
    const value = (field[2] ?? '').trim()
    if (Object.hasOwn(meta, key)) throw new Error(filename + ': duplicate field ' + key)
    if (key === 'triggers') {
      if (value !== '') throw new Error(filename + ': triggers must be a YAML block list (put each - item on its own indented line)')
      meta.triggers = []
      listKey = 'triggers'
      continue
    }
    if (!SCENE_FRONT_MATTER_KEYS.includes(key)) throw new Error(filename + ': unknown front matter field ' + key)
    meta[key] = parseFrontMatterScalar(value)
  }
  if (!Object.hasOwn(meta, 'id') || meta.id === '') throw new Error(filename + ': front matter field id is required')
  if (meta.id !== id) throw new Error(filename + ': front matter id "' + meta.id + '" must match filename code "' + id + '"')
  if (!Object.hasOwn(meta, 'label') || meta.label.trim() === '') throw new Error(filename + ': front matter field label is required')
  if (!Object.hasOwn(meta, 'description')) throw new Error(filename + ': front matter field description is required (use an empty value if optional)')
  if (!Array.isArray(meta.triggers)) throw new Error(filename + ': front matter field triggers is required')
  const label = meta.label.trim()
  const description = meta.description.trim()
  if (lines[closing + 1] !== undefined && lines[closing + 1].trim() !== '') throw new Error(filename + ': leave one blank line between front matter and the scene heading')
  if (prompt.split('\n')[0] !== '## ' + label) throw new Error(filename + ': scene prompt must start with its heading "## ' + label + '" matching label')
  return { id, label, description, triggers: meta.triggers, prompt }
}
/**
 * Bind pure policy logic to loaded Markdown assets. Host passes runtime file
 * contents; the browser build passes text modules bundled from the same files.
 */
export function createPromptKit({ smartDefault, sceneFiles } = {}) {
  const smartRules = compileSmartRules(SMART_PROMPT_FILENAME, smartDefault)
  const scenes = []
  for (const id of BUILTIN_SCENE_IDS) {
    const filename = id + '_default.md'
    let scene
    try {
      scene = parseScenePromptFile(id, sceneFiles?.[id])
    } catch (error) {
      if (error instanceof Error && error.message.startsWith(filename + ':')) throw error
      throw new Error(filename + ': ' + (error?.message || 'invalid scene file'))
    }
    if (scene.label.length > MAX_GROUP_LABEL_CHARS) throw new Error(filename + ': label exceeds ' + MAX_GROUP_LABEL_CHARS + ' characters')
    if (scene.description.length > MAX_GROUP_DESCRIPTION_CHARS) throw new Error(filename + ': description exceeds ' + MAX_GROUP_DESCRIPTION_CHARS + ' characters')
    if (scene.prompt.length > MAX_GROUP_PROMPT_CHARS) throw new Error(filename + ': prompt exceeds ' + MAX_GROUP_PROMPT_CHARS + ' characters')
    const triggers = normalizeConditionList(scene.triggers, Number.MAX_SAFE_INTEGER)
    if (triggers.length === 0) throw new Error(filename + ': triggers must contain at least one list item')
    if (triggers.join('\n').length > MAX_GROUP_TRIGGERS_CHARS) throw new Error(filename + ': triggers exceed ' + MAX_GROUP_TRIGGERS_CHARS + ' characters in total')
    if (triggers.length !== scene.triggers.length) throw new Error(filename + ': triggers must not be empty')
    scenes.push(Object.freeze({ id, label: scene.label, description: scene.description, triggers: Object.freeze(triggers), prompt: scene.prompt, enabled: true }))
  }
  // system is the editable rules/scenes only; user is the immutable code-owned input suffix.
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

  function copyGroup(group) {
    return { ...group, ...(Array.isArray(group.triggers) ? { triggers: [...group.triggers] } : {}) }
  }

  function getBuiltinPromptGroups() { return DEFAULT_PROMPT_GROUPS.map(copyGroup) }

  function normalizeSystemPrompt(raw) { return String(raw ?? '').replace(/^\uFEFF/u, '').trim() }

  function resolveSmartPrompt(raw) {
    const normalized = normalizeSystemPrompt(raw)
    if (normalized === '') return DEFAULT_SMART_PROMPT
    // Old saved custom prompts may include a prior input section; strip it and use the fixed suffix instead.
    const rules = stripLegacyInputSection(normalized)
    return rules === '' ? DEFAULT_SMART_PROMPT : rules
  }

  function normalizeConditionList(value, maxChars) {
    const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/u) : []
    const result = []
    let used = 0
    for (const item of items) {
      if (typeof item !== 'string') continue
      const line = item.replace(/\s+/gu, ' ').trim()
      if (line === '') continue
      const separator = result.length === 0 ? 0 : 1
      const remaining = maxChars - used - separator
      if (remaining <= 0) break
      const bounded = line.slice(0, remaining)
      result.push(bounded)
      used += separator + bounded.length
    }
    return result
  }

  /** Parse saved custom scenes; empty, invalid or empty-result input follows the built-in catalogue. */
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
      const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
      const description = typeof item.description === 'string' ? item.description.trim().slice(0, MAX_GROUP_DESCRIPTION_CHARS) : ''
      if (id === '' || label === '' || prompt === '' || seen.has(id) || isSmartGroupId(id)) continue
      if (id.length > 80 || label.length > MAX_GROUP_LABEL_CHARS || prompt.length > MAX_GROUP_PROMPT_CHARS) continue
      let triggers = normalizeConditionList(item.triggers, MAX_GROUP_TRIGGERS_CHARS)
      if (triggers.length === 0 && description !== '') triggers = [description]
      seen.add(id)
      parsed.push({ id, label, description, triggers, prompt, enabled: item.enabled !== false })
      if (parsed.length >= MAX_PROMPT_GROUPS) break
    }
    return parsed.length === 0 ? getBuiltinPromptGroups() : parsed
  }

  /** Enabled scenes only; disabled scenes stay in settings but never enter prompts or selection menus. */
  function enabledPromptGroups(groupsOrRaw) {
    const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw)
    return groups.filter(isGroupEnabled)
  }

  function findPromptGroup(groupsOrRaw, preferredId) {
    const groups = enabledPromptGroups(groupsOrRaw)
    return groups.find(group => group.id === preferredId) ?? groups[0]
  }

  /**
   * Resolve a saved or requested scene id to the id that may actually be used.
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

  /**
   * A scene prompt owns its Markdown heading. Built-in files start with
   * "## 场景名"; older/custom prompts with another heading are preserved, and
   * heading-less custom prompts get one generated "## label" heading. The
   * builder never prepends a second title.
   */
  function sceneParts(group) {
    const normalized = String(group.prompt ?? '').replace(/\r\n?/g, '\n').trim()
    const lines = normalized.split('\n')
    const heading = lines[0]?.match(/^#{1,6}[ \t]+(.+?)[ \t]*$/u)
    if (heading !== null && heading !== undefined) {
      return { heading: lines[0].trimEnd(), body: lines.slice(1).join('\n').trim() }
    }
    return { heading: '## ' + String(group.label ?? '').trim(), body: normalized }
  }

  /**
   * Every scene is nested under "## 支持场景", so its own title is rendered as
   * "### 场景名称". The title is taken from the scene's own heading instead of
   * being printed a second time, and body headings are kept strictly below it
   * so the injected hierarchy stays unambiguous.
   */
  function demoteHeading(line, level) {
    const match = String(line ?? '').match(/^#{1,6}[ \t]+(.+?)[ \t]*$/u)
    return match === null ? String(line ?? '') : '#'.repeat(level) + ' ' + match[1]
  }

  function smartSceneProfile(group) {
    const { heading, body } = sceneParts(group)
    const triggers = normalizeConditionList(group.triggers, MAX_GROUP_TRIGGERS_CHARS)
    const legacy = triggers.length === 0 ? String(group.description ?? '').trim() : ''
    const triggerLines = triggers.length > 0 ? triggers : legacy === '' ? [] : [legacy]
    const nested = body.split('\n').map(line => {
      const match = line.match(/^(#{1,6})[ \t]+/u)
      return match !== null && match[1].length <= 3 ? demoteHeading(line, 4) : line
    }).join('\n')
    const profile = [demoteHeading(heading, 3), '']
    if (triggerLines.length > 0) profile.push('触发条件：', ...triggerLines.map(line => '- ' + line), '')
    profile.push('侧重点：', '', nested)
    return profile.join('\n')
  }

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
      if (focused.length === 0 || defaultSceneBlock === '') return systemSource
      systemSource += '\n\n' + defaultSceneBlock
    }
    const sceneProfiles = focused.map(smartSceneProfile).join('\n\n')
    const rendered = renderTemplate(SMART_PROMPT_FILENAME, 'system', systemSource, { scenes: sceneProfiles })
    return sceneProfiles === '' ? rendered.replace(/\n{3,}/gu, '\n\n').trim() : rendered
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
    templates,
  })
}
