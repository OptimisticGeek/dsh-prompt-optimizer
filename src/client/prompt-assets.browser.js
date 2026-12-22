/**
 * Browser prompt runtime: esbuild loads the independent Markdown files as text
 * modules and bundles snapshots from the same prompt/ directory used by Host.
 */
import { createPromptKit } from '../shared/prompt.js'
import { normalizeExpertPrompt } from '../shared/expert-prompt.js'
import smartDefault from '../../prompt/smart_default.md'
import devDefault from '../../prompt/dev_default.md'
import expertDefault from '../../prompt/expert_default.md'

export * from '../shared/prompt.js'

export const promptKit = createPromptKit({
  smartDefault,
  sceneFiles: { dev: devDefault },
})
export const DEFAULT_EXPERT_PROMPT = normalizeExpertPrompt(expertDefault)
export * from '../shared/expert-prompt.js'
export * from '../shared/iteration-policy.js'

export const {
  DEFAULT_SMART_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON,
  isSmartGroupId, serializePromptGroups, getBuiltinPromptGroups, normalizeSystemPrompt, resolveSmartPrompt,
  parsePromptGroups, enabledPromptGroups, findPromptGroup, resolveGroupSelection, resolveSelectedGroup,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, templates,
} = promptKit
