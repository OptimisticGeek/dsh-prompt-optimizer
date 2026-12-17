/**
 * Node/Host prompt asset loader. Every default prompt and injection template is
 * read at runtime from the independent Markdown files in <plugin>/prompt/.
 * The built browser bundle receives the same files as text modules instead.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  BASE_PROMPT_FILENAME, BUILTIN_SCENES, SCENE_TEMPLATE_FILENAME, SMART_TEMPLATE_FILENAME,
  createPromptKit, normalizePromptAsset,
} from '../shared/prompt.js'

export * from '../shared/prompt.js'

export const PROMPT_FILES = Object.freeze({
  base: BASE_PROMPT_FILENAME,
  scenes: Object.freeze(Object.fromEntries(BUILTIN_SCENES.map(scene => [scene.id, scene.id + '_default.md']))),
  sceneTemplate: SCENE_TEMPLATE_FILENAME,
  smartTemplate: SMART_TEMPLATE_FILENAME,
})

function resolvePromptDirectory() {
  const override = typeof process.env.DSH_PROMPT_DIR === 'string' && process.env.DSH_PROMPT_DIR.trim() !== '' ? path.resolve(process.env.DSH_PROMPT_DIR) : undefined
  const here = path.dirname(fileURLToPath(import.meta.url))
  const candidates = override === undefined
    ? [path.join(here, 'prompt'), path.join(here, '..', '..', 'prompt')]
    : [override]
  const found = candidates.find(directory => existsSync(path.join(directory, BASE_PROMPT_FILENAME)))
  if (found === undefined) throw new Error('无法定位 prompt 目录（需要 ' + BASE_PROMPT_FILENAME + '）：' + candidates.join(' ; '))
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
    baseDefault: readPromptFile(directory, PROMPT_FILES.base),
    sceneDefaults: Object.fromEntries(BUILTIN_SCENES.map(scene => [scene.id, readPromptFile(directory, PROMPT_FILES.scenes[scene.id])])),
    sceneTemplate: readPromptFile(directory, PROMPT_FILES.sceneTemplate),
    smartTemplate: readPromptFile(directory, PROMPT_FILES.smartTemplate),
  }
}

export const promptKit = createPromptKit(loadPromptAssets())

export const {
  DEFAULT_SYSTEM_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON,
  isSmartGroupId, serializePromptGroups, getBuiltinPromptGroups, normalizeSystemPrompt, resolveSystemPrompt,
  parsePromptGroups, findPromptGroup, resolveSelectedGroup, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, templates,
} = promptKit
