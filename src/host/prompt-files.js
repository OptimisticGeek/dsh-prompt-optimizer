/**
 * Node/Host prompt asset loader. The default smart prompt and every scene file
 * are read at runtime from the independent Markdown files in <plugin>/prompt/.
 * The built browser bundle receives the same files as text modules instead.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  BUILTIN_SCENE_IDS, SMART_PROMPT_FILENAME,
  createPromptKit, normalizePromptAsset,
} from '../shared/prompt.js'
import { EXPERT_PROMPT_FILENAME, normalizeExpertPrompt } from '../shared/expert-prompt.js'

export * from '../shared/prompt.js'

export const PROMPT_FILES = Object.freeze({
  smart: SMART_PROMPT_FILENAME,
  expert: EXPERT_PROMPT_FILENAME,
  scenes: Object.freeze(Object.fromEntries(BUILTIN_SCENE_IDS.map(id => [id, id + '_default.md']))),
})

function resolvePromptDirectory() {
  const override = typeof process.env.DSH_PROMPT_DIR === 'string' && process.env.DSH_PROMPT_DIR.trim() !== '' ? path.resolve(process.env.DSH_PROMPT_DIR) : undefined
  const here = path.dirname(fileURLToPath(import.meta.url))
  const candidates = override === undefined
    ? [path.join(here, 'prompt'), path.join(here, '..', '..', 'prompt')]
    : [override]
  const found = candidates.find(directory => existsSync(path.join(directory, SMART_PROMPT_FILENAME)))
  if (found === undefined) throw new Error('无法定位 prompt 目录（需要 ' + SMART_PROMPT_FILENAME + '）：' + candidates.join(' ; '))
  return found
}

export const PROMPT_DIRECTORY = resolvePromptDirectory()

function readPromptFile(directory, filename) {
  const file = path.join(directory, filename)
  let raw
  try { raw = readFileSync(file, 'utf8') } catch (error) { throw new Error('无法读取提示词文件：' + file, { cause: error }) }
  const text = normalizePromptAsset(raw)
  if (text === '') throw new Error('提示词文件为空：' + file)
  return text
}

/** Load raw normalized Markdown assets from a prompt directory (defaults to <plugin>/prompt). */
export function loadPromptAssets(directory = PROMPT_DIRECTORY) {
  return {
    smartDefault: readPromptFile(directory, PROMPT_FILES.smart),
    expertDefault: normalizeExpertPrompt(readPromptFile(directory, PROMPT_FILES.expert)),
    sceneFiles: Object.fromEntries(BUILTIN_SCENE_IDS.map(id => [id, readPromptFile(directory, PROMPT_FILES.scenes[id])])),
  }
}

const promptAssets = loadPromptAssets()
export const promptKit = createPromptKit(promptAssets)
export const DEFAULT_EXPERT_PROMPT = promptAssets.expertDefault

export const {
  DEFAULT_SMART_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON,
  isSmartGroupId, serializePromptGroups, getBuiltinPromptGroups, normalizeSystemPrompt, resolveSmartPrompt,
  parsePromptGroups, enabledPromptGroups, findPromptGroup, resolveGroupSelection, resolveSelectedGroup,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, templates,
} = promptKit
