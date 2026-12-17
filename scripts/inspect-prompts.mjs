#!/usr/bin/env node
/** Inspect the live file-backed prompt assets without sending anything to a model. */
import { createHash } from 'node:crypto'
import { PROMPT_DIRECTORY, PROMPT_FILES, DEFAULT_SMART_PROMPT, getBuiltinPromptGroups, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, templates } from '../src/host/prompt-files.js'

const sha = text => createHash('sha256').update(text).digest('hex')
const lines = [
  'prompt directory: ' + PROMPT_DIRECTORY,
  PROMPT_FILES.smart + ': ' + DEFAULT_SMART_PROMPT.length + ' chars sha256=' + sha(DEFAULT_SMART_PROMPT),
  ...getBuiltinPromptGroups().map(g => PROMPT_FILES.scenes[g.id] + ': ' + g.prompt.length + ' chars sha256=' + sha(g.prompt)),
  PROMPT_FILES.smart + ': system template=' + templates.system.length + ' user template=' + templates.user.length + ' chars',
  'rendered smart system: ' + buildOptimizationSystemPrompt().length + ' chars sha256=' + sha(buildOptimizationSystemPrompt()),
  'rendered user prompt: ' + buildOptimizationUserPrompt('<原文>').length + ' chars',
]
console.log(lines.join('\n'))
