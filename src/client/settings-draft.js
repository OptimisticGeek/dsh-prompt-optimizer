/**
 * Pure draft model for the plugin settings page.
 *
 * The page edits one revision-fenced draft in the same spirit as DSH's built-in
 * SettingsForm: controls only stage changes, and one Save computes the atomic
 * set-operation list from the accepted snapshot. Nothing here performs I/O.
 */
import {
  DEFAULT_EXPERT_PROMPT, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  MAX_EXPERT_PROMPT_CHARS, MAX_GROUP_DESCRIPTION_CHARS, MAX_GROUP_LABEL_CHARS,
  MAX_GROUP_PROMPT_CHARS, MAX_SYSTEM_PROMPT_CHARS,
  SMART_GROUP_ID, isGroupEnabled, normalizeExpertPrompt, normalizeSystemPrompt, parsePromptGroups,
  resolveGroupSelection, serializePromptGroups,
} from './prompt-assets.js'
import {
  copyHistoryConfig, parseHistoryConfig, serializeHistoryConfig, validateHistoryConfig,
} from '../shared/history-config.js'
import { DEFAULT_REASONING_EFFORT, normalizeReasoningEffort } from '../shared/reasoning-config.js'
import { DEFAULT_MODEL_SOURCE, normalizeModelSource } from '../shared/model-source.js'
import {
  MAX_OPTIMIZE_SEND_DELAY_MS, normalizeOptimizeMouseActions, normalizeSendDelayMs,
} from '../shared/mouse-strategy.js'

function storedTexts(value) {
  const raw = value !== null && typeof value === 'object' ? value : {}
  return {
    // optimizeBeforeSend is retired and deliberately not read into the draft.
    mouseActions: normalizeOptimizeMouseActions({
      left: raw.optimizeMouseLeftAction, right: raw.optimizeMouseRightAction,
      legacyStrategy: raw.optimizeMouseStrategy, legacySwapped: raw.optimizeMouseButtonsSwapped === true,
    }),
    sendDelayMs: normalizeSendDelayMs(raw.optimizeSendDelayMs),
    // Missing/empty legacy values follow the default enabled low level.
    reasoningEffort: normalizeReasoningEffort(raw.reasoningEffort, DEFAULT_REASONING_EFFORT),
    // Missing/unknown values follow the auxiliary default; Host resolves an
    // unavailable auxiliary model to the primary model at request time.
    modelSource: normalizeModelSource(raw.modelSource),
    // Opt-in pre-send rewrite gate; missing values stay off.
    preSendOptimize: raw.preSendOptimize === true,
    groups: parsePromptGroups(raw.groupsJson),
    history: parseHistoryConfig(raw.historyConfigJson),
    systemStored: normalizeSystemPrompt(raw.systemPrompt),
    expertStored: normalizeExpertPrompt(raw.expertPrompt),
    rawSelection: typeof raw.selectedGroupId === 'string' && raw.selectedGroupId !== '' ? raw.selectedGroupId : DEFAULT_SELECTED_GROUP_ID,
  }
}

function validSelection(raw, groups) {
  return resolveGroupSelection(groups, raw)
}

function groupForEdit(group) {
  return {
    id: group.id,
    label: group.label,
    description: group.description ?? '',
    prompt: group.prompt,
    enabled: isGroupEnabled(group),
  }
}

/** Build the full editable draft from the accepted Host configuration. */
export function createSettingsDraft(value) {
  const accepted = storedTexts(value)
  return {
    leftMouseAction: accepted.mouseActions.left,
    rightMouseAction: accepted.mouseActions.right,
    sendDelayMs: String(accepted.sendDelayMs),
    reasoningEffort: accepted.reasoningEffort,
    modelSource: accepted.modelSource,
    preSendOptimize: accepted.preSendOptimize,
    selectedGroupId: validSelection(accepted.rawSelection, accepted.groups),
    systemPrompt: accepted.systemStored === '' ? DEFAULT_SMART_PROMPT : accepted.systemStored,
    expertPrompt: accepted.expertStored === '' ? DEFAULT_EXPERT_PROMPT : accepted.expertStored,
    history: copyHistoryConfig(accepted.history),
    groups: accepted.groups.map(groupForEdit),
  }
}

/** Trimmed, serializable role record; the title and description are stored separately. */
export function normalizeGroupDraft(group) {
  return {
    id: group.id,
    label: String(group.label ?? '').trim(),
    description: String(group.description ?? '').trim(),
    prompt: String(group.prompt ?? '').trim(),
    enabled: group.enabled !== false,
  }
}

/**
 * Compare one draft with the accepted configuration.
 * @returns {{
 *   dirty: boolean, invalid: boolean,
 *   errors: Record<string, Record<string, string>>,
 *   ops: Array<{op: 'set', path: string[], value: unknown}>,
 *   baseline: object, normalized: object
 * }}
 */
export function checkSettingsDraft(value, draft) {
  const accepted = storedTexts(value)
  const baselineSelected = validSelection(accepted.rawSelection, accepted.groups)
  const baselineSystem = accepted.systemStored === '' ? DEFAULT_SMART_PROMPT : accepted.systemStored
  const baselineExpert = accepted.expertStored === '' ? DEFAULT_EXPERT_PROMPT : accepted.expertStored
  const baselineGroupsJson = serializePromptGroups(accepted.groups)

  const normalizedSystem = normalizeSystemPrompt(draft.systemPrompt)
  const normalizedExpert = normalizeExpertPrompt(draft.expertPrompt)
  const reasoningEffort = normalizeReasoningEffort(draft.reasoningEffort, DEFAULT_REASONING_EFFORT)
  const modelSource = normalizeModelSource(draft.modelSource)
  const preSendOptimize = draft.preSendOptimize === true
  const normalizedGroups = draft.groups.map(normalizeGroupDraft)
  const groupsJson = serializePromptGroups(normalizedGroups)
  const historyCheck = validateHistoryConfig(draft.history)
  const normalizedHistory = historyCheck.value
  let historyConfigJson = ''
  try { historyConfigJson = historyCheck.ok ? serializeHistoryConfig(normalizedHistory) : '' } catch { /* invalid fields carry their own errors */ }
  const baselineHistoryConfigJson = serializeHistoryConfig(accepted.history)
  const systemValue = normalizedSystem === '' || normalizedSystem === DEFAULT_SMART_PROMPT ? '' : normalizedSystem
  const expertValue = normalizedExpert === '' || normalizedExpert === DEFAULT_EXPERT_PROMPT ? '' : normalizedExpert

  const labelCounts = new Map()
  for (const group of normalizedGroups) labelCounts.set(group.label, (labelCounts.get(group.label) ?? 0) + 1)

  const errors = {}
  normalizedGroups.forEach((group) => {
    const fieldErrors = {}
    if (group.label === '') fieldErrors.label = '请填写改写角色名称。'
    else if (group.label.length > MAX_GROUP_LABEL_CHARS) fieldErrors.label = `改写角色名称不能超过 ${MAX_GROUP_LABEL_CHARS} 个字符。`
    else if ((labelCounts.get(group.label) ?? 0) > 1) fieldErrors.label = '已有同名改写角色，请换一个名称。'
    if (group.description.length > MAX_GROUP_DESCRIPTION_CHARS) fieldErrors.description = `功能说明不能超过 ${MAX_GROUP_DESCRIPTION_CHARS} 个字符。`
    if (group.prompt === '') fieldErrors.prompt = '请填写这个改写角色的角色要求。'
    else if (group.prompt.length > MAX_GROUP_PROMPT_CHARS) fieldErrors.prompt = `角色改写要求不能超过 ${MAX_GROUP_PROMPT_CHARS} 个字符。`
    if (Object.keys(fieldErrors).length > 0) errors[group.id] = fieldErrors
  })

  const selectedGroup = draft.selectedGroupId === SMART_GROUP_ID
    ? undefined
    : normalizedGroups.find(group => group.id === draft.selectedGroupId)
  const selectedMissing = draft.selectedGroupId !== SMART_GROUP_ID && selectedGroup === undefined
  // Disabling the currently fixed role moves the selection to smart (or the
  // first enabled role when the old id was unknown), never to a disabled one.
  const selectedGroupId = validSelection(draft.selectedGroupId, normalizedGroups)
  const historyErrors = historyCheck.errors
  const historyInvalid = !historyCheck.ok
  const delayRaw = typeof draft.sendDelayMs === 'number' ? String(draft.sendDelayMs) : String(draft.sendDelayMs ?? '').trim()
  const delayNumber = /^\d+$/.test(delayRaw) ? Number(delayRaw) : Number.NaN
  const delayValid = Number.isInteger(delayNumber) && delayNumber >= 0 && delayNumber <= MAX_OPTIMIZE_SEND_DELAY_MS
  const sendDelayMs = delayValid ? delayNumber : accepted.sendDelayMs
  const sendDelayError = delayValid ? '' : `请输入 0–${MAX_OPTIMIZE_SEND_DELAY_MS} 之间的整数毫秒数。`
  const fieldInvalid = normalizedSystem.length > MAX_SYSTEM_PROMPT_CHARS
    || normalizedExpert.length > MAX_EXPERT_PROMPT_CHARS
    || Object.keys(errors).length > 0
    || selectedMissing
    || historyInvalid
    || !delayValid
  const reasoningEffortDirty = reasoningEffort !== accepted.reasoningEffort
  const modelSourceDirty = modelSource !== accepted.modelSource
  const preSendOptimizeDirty = preSendOptimize !== accepted.preSendOptimize
  const mouseActions = normalizeOptimizeMouseActions({ left: draft.leftMouseAction, right: draft.rightMouseAction })
  const mouseActionsDirty = mouseActions.left !== accepted.mouseActions.left || mouseActions.right !== accepted.mouseActions.right
  const sendDelayDirty = !delayValid || sendDelayMs !== accepted.sendDelayMs
  const systemDirty = normalizedSystem !== baselineSystem
  const expertDirty = normalizedExpert !== baselineExpert
  const groupsDirty = groupsJson !== baselineGroupsJson
  // An invalid edited history draft still unlocks the footer so its inline errors can explain why saving is blocked.
  const historyDirty = historyCheck.ok ? historyConfigJson !== baselineHistoryConfigJson : true
  const selectedDirty = !selectedMissing && selectedGroupId !== baselineSelected
  const ops = []

  if (preSendOptimizeDirty) ops.push({ op: 'set', path: ['preSendOptimize'], value: preSendOptimize })
  if (modelSourceDirty) ops.push({ op: 'set', path: ['modelSource'], value: modelSource })
  if (reasoningEffortDirty) ops.push({ op: 'set', path: ['reasoningEffort'], value: reasoningEffort })
  if (mouseActionsDirty) {
    ops.push({ op: 'set', path: ['optimizeMouseLeftAction'], value: mouseActions.left })
    ops.push({ op: 'set', path: ['optimizeMouseRightAction'], value: mouseActions.right })
    ops.push({ op: 'set', path: ['optimizeMouseStrategy'], value: '' })
    ops.push({ op: 'set', path: ['optimizeMouseButtonsSwapped'], value: false })
  }
  if (delayValid && sendDelayDirty) ops.push({ op: 'set', path: ['optimizeSendDelayMs'], value: sendDelayMs })
  if (systemDirty) ops.push({ op: 'set', path: ['systemPrompt'], value: systemValue })
  if (expertDirty) ops.push({ op: 'set', path: ['expertPrompt'], value: expertValue })
  // Save the catalogue before a selection that may point at a newly created role.
  if (groupsDirty) ops.push({ op: 'set', path: ['groupsJson'], value: groupsJson })
  if (historyDirty && historyCheck.ok) ops.push({ op: 'set', path: ['historyConfigJson'], value: historyConfigJson })
  if (selectedDirty) ops.push({ op: 'set', path: ['selectedGroupId'], value: selectedGroupId })

  return {
    dirty: preSendOptimizeDirty || modelSourceDirty || reasoningEffortDirty || mouseActionsDirty || sendDelayDirty || systemDirty || expertDirty || groupsDirty || historyDirty || selectedDirty || selectedMissing,
    invalid: fieldInvalid,
    errors,
    historyErrors,
    sendDelayError,
    ops,
    baseline: {
      reasoningEffort: accepted.reasoningEffort,
      modelSource: accepted.modelSource,
      preSendOptimize: accepted.preSendOptimize,
      leftMouseAction: accepted.mouseActions.left,
      rightMouseAction: accepted.mouseActions.right,
      sendDelayMs: accepted.sendDelayMs,
      selectedGroupId: baselineSelected,
      systemPrompt: baselineSystem,
      expertPrompt: baselineExpert,
      groups: accepted.groups,
      history: accepted.history,
    },
    normalized: {
      reasoningEffort,
      modelSource,
      preSendOptimize,
      leftMouseAction: mouseActions.left,
      rightMouseAction: mouseActions.right,
      sendDelayMs,
      sendDelayValid: delayValid,
      selectedGroupId: selectedMissing ? baselineSelected : selectedGroupId,
      systemPrompt: normalizedSystem,
      systemPromptValue: systemValue,
      expertPrompt: normalizedExpert,
      expertPromptValue: expertValue,
      groups: normalizedGroups,
      groupsJson,
      history: normalizedHistory,
      historyConfigJson,
      historyConfigValue: historyCheck.ok ? historyConfigJson : '',
    },
  }
}
