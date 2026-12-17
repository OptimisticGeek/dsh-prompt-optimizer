/**
 * Browser prompt runtime: esbuild loads the independent Markdown files as text
 * modules and bundles snapshots from the same prompt/ directory used by Host.
 */
import { createPromptKit } from '../shared/prompt.js'
import smartDefault from '../../prompt/smart_default.md'
import reqDefault from '../../prompt/req_default.md'
import uiUeDefault from '../../prompt/ui-ue_default.md'
import devDefault from '../../prompt/dev_default.md'
import qaDefault from '../../prompt/qa_default.md'
import opsDefault from '../../prompt/ops_default.md'
import commDefault from '../../prompt/comm_default.md'

export * from '../shared/prompt.js'

export const promptKit = createPromptKit({
  smartDefault,
  sceneFiles: { req: reqDefault, 'ui-ue': uiUeDefault, dev: devDefault, qa: qaDefault, ops: opsDefault, comm: commDefault },
})

export const {
  DEFAULT_SMART_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_PROMPT_GROUPS_JSON,
  isSmartGroupId, serializePromptGroups, getBuiltinPromptGroups, normalizeSystemPrompt, resolveSmartPrompt,
  parsePromptGroups, findPromptGroup, resolveSelectedGroup, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, templates,
} = promptKit
