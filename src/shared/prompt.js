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

/** Built-in scene metadata only; each prompt body is loaded from ${id}_default.md. */
export const BUILTIN_SCENES = Object.freeze([
  Object.freeze({ id: 'req', label: '需求拆解', description: '梳理或评审需求、PRD 与需求文档。', triggers: Object.freeze(['要把模糊的想法整理为明确需求，或起草、改写、评审 PRD、需求文档。', '主要成品是需求规则、PRD、需求文档或评审意见。']) }),
  Object.freeze({ id: 'ui-ue', label: 'UI/UE设计', description: '设计或评审界面、交互与用户体验。', triggers: Object.freeze(['要设计、改进或评审界面、交互流程、视觉方案或用户体验。', '主要成品是 UI/UE 方案、交互说明、设计评审或改进建议。']) }),
  Object.freeze({ id: 'dev', label: '代码开发', description: '实现、修改、重构或评审代码。', triggers: Object.freeze(['要新增、修改、重构或评审代码、脚本、接口、算法，或排查代码报错。', '要检查或同步更新接口、技术配置、开发配套资产（如使用说明、skills），或排查技术故障。']) }),
  Object.freeze({ id: 'qa', label: '软件测试', description: '设计、执行或评估软件测试与质量。', triggers: Object.freeze(['要制定测试策略、设计用例、编写自动化测试、分析缺陷或评估质量与风险。', '主要成品是测试方案、用例、测试脚本、缺陷报告或质量评审意见。']) }),
  Object.freeze({ id: 'ops', label: '运维保障', description: '部署发布、监控告警、故障恢复与稳定性。', triggers: Object.freeze(['要部署发布、回滚、变更配置、维护环境、建设监控告警、备份容量，或排查故障、提升稳定性。', '主要成品是部署或监控方案、运维步骤、排障路径、应急预案或稳定性改进。']) }),
  Object.freeze({ id: 'comm', label: '同事与领导沟通', description: '面向同事或领导的职场消息、回复与汇报沟通。', triggers: Object.freeze(['要直接给同事或领导发消息、回复、汇报、请示、催办、拒绝或协商，需要把握措辞与分寸。', '主要成品是可直接发送的沟通文本，或对此类内容做润色。']) }),
])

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

/**
 * Bind pure policy logic to loaded Markdown assets. Host passes runtime file
 * contents; the browser build passes text modules bundled from the same files.
 */
export function createPromptKit({ baseDefault, sceneDefaults, sceneTemplate, smartTemplate } = {}) {
  const base = normalizePromptAsset(baseDefault)
  if (base === '') throw new Error(BASE_PROMPT_FILENAME + ': base prompt is empty')
  const bodies = {}
  for (const scene of BUILTIN_SCENES) {
    const filename = scene.id + '_default.md'
    const body = normalizePromptAsset(sceneDefaults?.[scene.id])
    if (body === '') throw new Error(filename + ': scene prompt is empty or missing')
    bodies[scene.id] = body
  }
  const templates = Object.freeze({
    scene: Object.freeze(compileTemplate(SCENE_TEMPLATE_FILENAME, 'scene', sceneTemplate)),
    smart: Object.freeze(compileTemplate(SMART_TEMPLATE_FILENAME, 'smart', smartTemplate)),
  })

  const DEFAULT_SYSTEM_PROMPT = base
  const DEFAULT_PROMPT_GROUPS = Object.freeze(BUILTIN_SCENES.map(scene => Object.freeze({
    id: scene.id, label: scene.label, description: scene.description, triggers: scene.triggers, prompt: bodies[scene.id],
  })))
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
