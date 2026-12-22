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
  MAX_GROUP_PROMPT_CHARS, MAX_GROUP_TRIGGERS_CHARS, MAX_SYSTEM_PROMPT_CHARS,
  SMART_GROUP_ID, isGroupEnabled, normalizeExpertPrompt, normalizeSystemPrompt, parsePromptGroups,
  resolveGroupSelection, serializePromptGroups,
  DEFAULT_ITERATION_PROFILES, copyIterationProfile, parseIterationProfiles, serializeIterationProfiles,
  validateIterationProfiles, maxIterationCalls,
} from './prompt-assets.js'

/** One trigger per line; surrounding and repeated whitespace is ignored. */
export function conditionLines(text) {
  return String(text ?? '').split(/\r?\n/u).map(line => line.replace(/\s+/gu, ' ').trim()).filter(Boolean)
}

/** Character count of the normalized trigger lines, joined with one newline. */
export function conditionLength(lines) {
  return lines.reduce((total, line) => total + line.length + (total === 0 ? 0 : 1), 0)
}

function storedTexts(value) {
  const raw = value !== null && typeof value === 'object' ? value : {}
  return {
    auto: raw.optimizeBeforeSend === true,
    groups: parsePromptGroups(raw.groupsJson),
    systemStored: normalizeSystemPrompt(raw.systemPrompt),
    expertStored: normalizeExpertPrompt(raw.expertPrompt),
    rawSelection: typeof raw.selectedGroupId === 'string' && raw.selectedGroupId !== '' ? raw.selectedGroupId : DEFAULT_SELECTED_GROUP_ID,
    iterationProfiles: parseIterationProfiles(raw.iterationProfilesJson),
    iterationProfileId: typeof raw.iterationProfileId === 'string' ? raw.iterationProfileId : '',
    autoIterateWithoutAsking: raw.autoIterateWithoutAsking === true,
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
    triggersText: (group.triggers ?? []).join('\n'),
    prompt: group.prompt,
    enabled: isGroupEnabled(group),
  }
}

/** Build the full editable draft from the accepted Host configuration. */
export function createSettingsDraft(value) {
  const accepted = storedTexts(value)
  return {
    auto: accepted.auto,
    selectedGroupId: validSelection(accepted.rawSelection, accepted.groups),
    systemPrompt: accepted.systemStored === '' ? DEFAULT_SMART_PROMPT : accepted.systemStored,
    expertPrompt: accepted.expertStored === '' ? DEFAULT_EXPERT_PROMPT : accepted.expertStored,
    groups: accepted.groups.map(groupForEdit),
    iterationProfiles: accepted.iterationProfiles.map(copyIterationProfile),
    iterationProfileId: accepted.iterationProfileId,
    autoIterateWithoutAsking: accepted.autoIterateWithoutAsking,
  }
}

/** Trimmed, serializable scene record; triggers become the normalized string array. */
export function normalizeGroupDraft(group) {
  const lines = conditionLines(group.triggersText)
  return {
    id: group.id,
    label: String(group.label ?? '').trim(),
    description: String(group.description ?? '').trim(),
    triggers: lines,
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
  const normalizedGroups = draft.groups.map(normalizeGroupDraft)
  const groupsJson = serializePromptGroups(normalizedGroups)
  const systemValue = normalizedSystem === '' || normalizedSystem === DEFAULT_SMART_PROMPT ? '' : normalizedSystem
  const expertValue = normalizedExpert === '' || normalizedExpert === DEFAULT_EXPERT_PROMPT ? '' : normalizedExpert

  const labelCounts = new Map()
  for (const group of normalizedGroups) labelCounts.set(group.label, (labelCounts.get(group.label) ?? 0) + 1)

  const errors = {}
  normalizedGroups.forEach((group, index) => {
    const visible = String(draft.groups[index]?.triggersText ?? draft.groups[index]?.triggers ?? '')
    const fieldErrors = {}
    if (group.label === '') fieldErrors.label = '请填写场景名称。'
    else if (group.label.length > MAX_GROUP_LABEL_CHARS) fieldErrors.label = `场景名称不能超过 ${MAX_GROUP_LABEL_CHARS} 个字符。`
    else if ((labelCounts.get(group.label) ?? 0) > 1) fieldErrors.label = '已有同名场景，请换一个名称。'
    if (group.description.length > MAX_GROUP_DESCRIPTION_CHARS) fieldErrors.description = `一句话简介不能超过 ${MAX_GROUP_DESCRIPTION_CHARS} 个字符。`
    if (conditionLength(conditionLines(visible)) > MAX_GROUP_TRIGGERS_CHARS) fieldErrors.triggers = `适用请求合计不能超过 ${MAX_GROUP_TRIGGERS_CHARS} 个字符。`
    if (group.prompt === '') fieldErrors.prompt = '请填写这个场景的改写要求。'
    else if (group.prompt.length > MAX_GROUP_PROMPT_CHARS) fieldErrors.prompt = `场景改写要求不能超过 ${MAX_GROUP_PROMPT_CHARS} 个字符。`
    if (Object.keys(fieldErrors).length > 0) errors[group.id] = fieldErrors
  })

  const selectedGroup = draft.selectedGroupId === SMART_GROUP_ID
    ? undefined
    : normalizedGroups.find(group => group.id === draft.selectedGroupId)
  const selectedMissing = draft.selectedGroupId !== SMART_GROUP_ID && selectedGroup === undefined
  // Disabling the currently fixed scene moves the selection to smart (or the
  // first enabled scene when the old id was unknown), never to a disabled one.
  const selectedGroupId = validSelection(draft.selectedGroupId, normalizedGroups)
  const fieldInvalid = normalizedSystem.length > MAX_SYSTEM_PROMPT_CHARS
    || normalizedExpert.length > MAX_EXPERT_PROMPT_CHARS
    || Object.keys(errors).length > 0
    || selectedMissing
  const autoDirty = draft.auto !== accepted.auto
  const systemDirty = normalizedSystem !== baselineSystem
  const expertDirty = normalizedExpert !== baselineExpert
  const groupsDirty = groupsJson !== baselineGroupsJson
  const selectedDirty = !selectedMissing && selectedGroupId !== baselineSelected
  const normalizedIterationProfiles = (Array.isArray(draft.iterationProfiles) ? draft.iterationProfiles : []).map(copyIterationProfile)
  const iterationErrors = validateIterationProfiles(normalizedIterationProfiles)
  const iterationProfilesJson = iterationErrors.length === 0 ? serializeIterationProfiles(normalizedIterationProfiles) : ''
  const iterationProfileId = normalizedIterationProfiles.some(profile => profile.id === draft.iterationProfileId) ? draft.iterationProfileId : ''
  const baselineIterationProfilesJson = serializeIterationProfiles(accepted.iterationProfiles)
  const iterationProfilesDirty = iterationErrors.length === 0 && iterationProfilesJson !== baselineIterationProfilesJson
  const iterationProfileDirty = iterationErrors.length === 0 && iterationProfileId !== accepted.iterationProfileId
  const autoIterateDirty = (draft.autoIterateWithoutAsking === true) !== accepted.autoIterateWithoutAsking
  const iterationInvalid = iterationErrors.length > 0
  const ops = []

  if (autoDirty) ops.push({ op: 'set', path: ['optimizeBeforeSend'], value: Boolean(draft.auto) })
  if (systemDirty) ops.push({ op: 'set', path: ['systemPrompt'], value: systemValue })
  if (expertDirty) ops.push({ op: 'set', path: ['expertPrompt'], value: expertValue })
  // Save the catalogue before a selection that may point at a newly created scene.
  if (groupsDirty) ops.push({ op: 'set', path: ['groupsJson'], value: groupsJson })
  if (selectedDirty) ops.push({ op: 'set', path: ['selectedGroupId'], value: selectedGroupId })
  if (iterationProfilesDirty) ops.push({ op: 'set', path: ['iterationProfilesJson'], value: iterationProfilesJson })
  if (iterationProfileDirty) ops.push({ op: 'set', path: ['iterationProfileId'], value: iterationProfileId })
  if (autoIterateDirty) ops.push({ op: 'set', path: ['autoIterateWithoutAsking'], value: draft.autoIterateWithoutAsking === true })

  return {
    dirty: autoDirty || systemDirty || expertDirty || groupsDirty || selectedDirty || selectedMissing || iterationProfilesDirty || iterationProfileDirty || autoIterateDirty,
    invalid: fieldInvalid || iterationInvalid,
    errors,
    iterationErrors,
    ops,
    baseline: {
      auto: accepted.auto,
      selectedGroupId: baselineSelected,
      systemPrompt: baselineSystem,
      expertPrompt: baselineExpert,
      groups: accepted.groups,
      iterationProfiles: accepted.iterationProfiles,
      iterationProfileId: accepted.iterationProfileId,
      autoIterateWithoutAsking: accepted.autoIterateWithoutAsking,
    },
    normalized: {
      auto: Boolean(draft.auto),
      selectedGroupId: selectedMissing ? baselineSelected : selectedGroupId,
      systemPrompt: normalizedSystem,
      systemPromptValue: systemValue,
      expertPrompt: normalizedExpert,
      expertPromptValue: expertValue,
      groups: normalizedGroups,
      groupsJson,
      iterationProfiles: normalizedIterationProfiles,
      iterationProfilesJson,
      iterationProfileId,
      autoIterateWithoutAsking: draft.autoIterateWithoutAsking === true,
    },
  }
}
