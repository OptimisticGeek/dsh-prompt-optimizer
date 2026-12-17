/**
 * Pure prompt-domain logic. Model-facing defaults and injection templates are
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

export const BASE_PROMPT_FILENAME = 'base_default.md'
export const SCENE_TEMPLATE_FILENAME = 'scene_template.md'
export const SMART_TEMPLATE_FILENAME = 'smart_template.md'
export const SYSTEM_SECTION_MARKER = '<!-- dsh:system -->'
export const USER_SECTION_MARKER = '<!-- dsh:user -->'

/** Built-in scene order/codes. All display metadata and prompt text come from each ${id}_default.md file. */
export const BUILTIN_SCENE_IDS = Object.freeze(['req', 'ui-ue', 'dev', 'qa', 'ops', 'comm'])

const TEMPLATE_PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9]*)\}\}/gu
const SECTION_MARKER = /^<!--\s*dsh:(system|user)\s*-->\s*$/gmu
const TEMPLATE_RULES = Object.freeze({
  scene: Object.freeze({
    system: Object.freeze({ required: ['basePrompt', 'scenePrompt'], allowed: ['basePrompt', 'scenePrompt'] }),
    user: Object.freeze({ required: ['sceneLabel', 'input'], allowed: ['sceneLabel', 'input'] }),
  }),
  smart: Object.freeze({
    system: Object.freeze({ required: ['basePrompt', 'scenes'], allowed: ['basePrompt', 'scenes'] }),
    user: Object.freeze({ required: ['input'], allowed: ['input'] }),
  }),
})

/** Normalize a loaded prompt file: remove BOM, unify LF and trim file-level whitespace only. */
export function normalizePromptAsset(raw) {
  return String(raw ?? '').replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n').trim()
}

function cleanTemplateSection(raw) {
  // Trailing spaces at line ends are editor noise here, not meaningful prompt text.
  return String(raw).split('\n').map(line => line.replace(/[ \t]+$/u, '')).join('\n').trim()
}

function parseInjectionTemplate(filename, raw) {
  const normalized = normalizePromptAsset(raw)
  if (normalized === '') throw new Error(filename + ': template is empty')
  const markers = [...normalized.matchAll(SECTION_MARKER)]
  let systemRaw
  let userRaw
  if (markers.length > 0) {
    if (markers.length !== 2 || markers[0].index !== 0 || markers[0][1] !== 'system' || markers[1][1] !== 'user') {
      throw new Error(filename + ': expected exactly two sections in order: <!-- dsh:system --> then <!-- dsh:user -->')
    }
    systemRaw = normalized.slice(markers[0][0].length, markers[1].index)
    userRaw = normalized.slice(markers[1].index + markers[1][0].length)
  } else {
    // Marker-free templates are the normal authoring format: everything before
    // the final paragraph containing {{input}} is system; that paragraph to EOF
    // is the user wrapper. Blank lines may separate paragraphs inside system.
    const lines = normalized.split('\n')
    let inputLine = -1
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      if (lines[index].includes('{{input}}')) { inputLine = index; break }
    }
    if (inputLine < 0) throw new Error(filename + ': cannot find the user paragraph containing {{input}} (or add <!-- dsh:system --> / <!-- dsh:user --> markers)')
    let start = inputLine
    while (start > 0 && lines[start - 1].trim() !== '') start -= 1
    if (start === 0) throw new Error(filename + ': needs a blank line between system text and the user paragraph containing {{input}}')
    systemRaw = lines.slice(0, start).join('\n')
    userRaw = lines.slice(start).join('\n')
  }
  const system = cleanTemplateSection(systemRaw)
  const user = cleanTemplateSection(userRaw)
  if (system === '' || user === '') throw new Error(filename + ': both system and user template sections must be non-empty')
  return { system, user }
}

function compileTemplate(filename, kind, raw) {
  const sections = parseInjectionTemplate(filename, raw)
  for (const name of ['system', 'user']) {
    const rule = TEMPLATE_RULES[kind][name]
    const found = [...sections[name].matchAll(TEMPLATE_PLACEHOLDER)].map(match => match[1])
    for (const key of found) if (!rule.allowed.includes(key)) throw new Error(filename + ' ' + name + ': unknown placeholder {{' + key + '}}')
    for (const key of rule.required) if (!found.includes(key)) throw new Error(filename + ' ' + name + ': missing required placeholder {{' + key + '}}')
  }
  return sections
}

function renderTemplate(filename, section, source, values) {
  return source.replace(TEMPLATE_PLACEHOLDER, (match, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(filename + ' ' + section + ': no value for placeholder {{' + key + '}}')
    return String(values[key])
  })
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
 *   id: req
 *   label: 需求拆解
 *   description: 界面摘要
 *   triggers:
 *     - 一行触发条件
 *   ---
 *   ## 需求拆解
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
export function createPromptKit({ baseDefault, sceneFiles, sceneTemplate, smartTemplate } = {}) {
  const base = normalizePromptAsset(baseDefault)
  if (base === '') throw new Error(BASE_PROMPT_FILENAME + ': base prompt is empty')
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
    scenes.push(Object.freeze({ id, label: scene.label, description: scene.description, triggers: Object.freeze(triggers), prompt: scene.prompt }))
  }
  const templates = Object.freeze({
    scene: Object.freeze(compileTemplate(SCENE_TEMPLATE_FILENAME, 'scene', sceneTemplate)),
    smart: Object.freeze(compileTemplate(SMART_TEMPLATE_FILENAME, 'smart', smartTemplate)),
  })

  const DEFAULT_SYSTEM_PROMPT = base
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

  function resolveSystemPrompt(raw) { return normalizeSystemPrompt(raw) || DEFAULT_SYSTEM_PROMPT }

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
      parsed.push({ id, label, description, triggers, prompt })
      if (parsed.length >= MAX_PROMPT_GROUPS) break
    }
    return parsed.length === 0 ? getBuiltinPromptGroups() : parsed
  }

  function findPromptGroup(groupsOrRaw, preferredId) {
    const groups = Array.isArray(groupsOrRaw) ? groupsOrRaw : parsePromptGroups(groupsOrRaw)
    return groups.find(group => group.id === preferredId) ?? groups[0]
  }

  function resolveSelectedGroup(groups, selectedGroupId) {
    if (isSmartGroupId(selectedGroupId)) return { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL }
    return findPromptGroup(groups, selectedGroupId)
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

  function renderScenePrompt(group) {
    const { heading, body } = sceneParts(group)
    return body === '' ? heading : heading + '\n\n' + body
  }

  function smartSceneProfile(group) {
    const { heading, body } = sceneParts(group)
    const triggers = normalizeConditionList(group.triggers, MAX_GROUP_TRIGGERS_CHARS)
    const legacy = triggers.length === 0 ? String(group.description ?? '').trim() : ''
    const triggerLines = triggers.length > 0 ? triggers : legacy === '' ? [] : [legacy]
    const profile = [heading, '']
    if (triggerLines.length > 0) profile.push('触发条件：', ...triggerLines.map(line => '- ' + line), '')
    profile.push('侧重点：', '', body)
    return profile.join('\n')
  }

  function buildOptimizationSystemPrompt({ basePrompt, groups, groupId } = {}) {
    const effectiveBase = resolveSystemPrompt(basePrompt)
    const list = Array.isArray(groups) ? groups : parsePromptGroups(groups)
    const concreteScene = typeof groupId === 'string' && groupId !== '' && !isSmartGroupId(groupId)
    const picked = concreteScene ? findPromptGroup(list, groupId) : undefined
    const focused = concreteScene ? (picked === undefined ? [] : [picked]) : list
    if (focused.length === 0) return effectiveBase
    if (concreteScene) {
      const group = focused[0]
      return renderTemplate(SCENE_TEMPLATE_FILENAME, 'system', templates.scene.system, {
        basePrompt: effectiveBase, scenePrompt: renderScenePrompt(group),
      })
    }
    return renderTemplate(SMART_TEMPLATE_FILENAME, 'system', templates.smart.system, {
      basePrompt: effectiveBase, scenes: focused.map(smartSceneProfile).join('\n\n'),
    })
  }

  function buildOptimizationUserPrompt(inputText, { smart = true, sceneLabel } = {}) {
    const label = typeof sceneLabel === 'string' ? sceneLabel.trim() : ''
    const useSmart = smart === true || label === ''
    return useSmart
      ? renderTemplate(SMART_TEMPLATE_FILENAME, 'user', templates.smart.user, { input: String(inputText ?? '') })
      : renderTemplate(SCENE_TEMPLATE_FILENAME, 'user', templates.scene.user, { sceneLabel: label, input: String(inputText ?? '') })
  }

  return Object.freeze({
    DEFAULT_SYSTEM_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON,
    isSmartGroupId, serializePromptGroups, getBuiltinPromptGroups, normalizeSystemPrompt, resolveSystemPrompt,
    parsePromptGroups, findPromptGroup, resolveSelectedGroup, buildOptimizationSystemPrompt, buildOptimizationUserPrompt,
    templates,
  })
}
