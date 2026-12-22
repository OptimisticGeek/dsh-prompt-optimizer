/**
 * Preset-scoped registration of the Prompt Expert workflow tool.
 *
 * The preset row selects the tool only for 提示词专家 sessions. Its session
 * state lives in this plugin instance and disappears on reload, which also
 * invalidates any temporary session authorization.
 */
import { PROMPT_EXPERT_POLICY_SERVICE } from '../../src/shared/iteration-policy.js'
import {
  PromptExpertWorkflow, PROMPT_EXPERT_WORKFLOW_TOOL, createPromptExpertWorkflowTool,
} from '../../src/shared/prompt-expert-workflow.js'

export const name = 'prompt-expert-workflow'
export const inject = ['tools', PROMPT_EXPERT_POLICY_SERVICE]

export function apply(ctx) {
  const workflow = new PromptExpertWorkflow({
    policy: () => ctx.get?.(PROMPT_EXPERT_POLICY_SERVICE) ?? ctx[PROMPT_EXPERT_POLICY_SERVICE],
  })
  const tool = createPromptExpertWorkflowTool(workflow)
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => ctx.tools.register(tool))
  } else {
    ctx.tools.register(tool)
  }
  return workflow
}

export { PROMPT_EXPERT_WORKFLOW_TOOL }
