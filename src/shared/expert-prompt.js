/**
 * Pure helpers for the editable "提示词专家" persona prompt. The built-in
 * default lives in prompt/expert_default.md; a non-empty plugin setting is the
 * user's complete override, following the same blank-means-default contract as
 * the smart prompt.
 */
export const EXPERT_PROMPT_SERVICE = 'promptOptimizerExpertPrompt'
export const EXPERT_PROMPT_FILENAME = 'expert_default.md'
export const MAX_EXPERT_PROMPT_CHARS = 64000

/** Normalize a default or saved expert prompt: BOM-free LF text trimmed at the edges. */
export function normalizeExpertPrompt(raw) {
  return String(raw ?? '').replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n').trim()
}

/** Empty means "not customized"; any other normalized text overrides the built-in default. */
export function resolveExpertPrompt(raw, defaultPrompt) {
  const normalized = normalizeExpertPrompt(raw)
  return normalized === '' ? normalizeExpertPrompt(defaultPrompt) : normalized
}
