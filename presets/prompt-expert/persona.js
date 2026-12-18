/**
 * Prompt-scoped persona for 提示词专家.
 *
 * Unlike the static dsh-persona row, its prefix is resolved at each prompt
 * assembly from the optimizer Host's live, user-editable expertPrompt service.
 * Empty custom text follows the built-in prompt in prompt/expert_default.md.
 * The prefix is literal: users may include double-brace examples without DSH
 * treating them as template variables.
 */
import { readFileSync } from 'node:fs'
import { EXPERT_PROMPT_SERVICE, normalizeExpertPrompt } from '../../src/shared/expert-prompt.js'

const DEFAULT_EXPERT_PROMPT = normalizeExpertPrompt(readFileSync(new URL('../../prompt/expert_default.md', import.meta.url), 'utf8'))
const PREFIX_SECTION = 'deployment:persona-prefix'
const SUFFIX_SECTION = 'deployment:persona-suffix'

export const name = 'prompt-expert-persona'
export const inject = ['systemPrompt']

export function apply(ctx) {
  const currentPrompt = () => {
    const provider = ctx.get?.(EXPERT_PROMPT_SERVICE)
    const value = provider?.current?.()
    const normalized = normalizeExpertPrompt(value)
    return normalized === '' ? DEFAULT_EXPERT_PROMPT : normalized
  }
  ctx.systemPrompt.section({
    name: PREFIX_SECTION,
    order: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'),
    text: currentPrompt,
    interpolate: false,
  })
  ctx.systemPrompt.section({
    name: SUFFIX_SECTION,
    order: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX'),
    text: '',
    interpolate: false,
  })
}
