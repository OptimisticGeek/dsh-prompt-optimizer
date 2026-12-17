#!/usr/bin/env node
/** Inspect the live file-backed prompt assets without sending anything to a model. */
import { createHash } from 'node:crypto'
import { PROMPT_DIRECTORY, PROMPT_FILES, DEFAULT_SYSTEM_PROMPT, getBuiltinPromptGroups, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, templates } from '../src/host/prompt-files.js'

const sha = text => createHash('sha256').update(text).digest('hex')
const lines = [
  'prompt directory: ' + PROMPT_DIRECTORY,
  PROMPT_FILES.base + ': ' + DEFAULT_SYSTEM_PROMPT.length + ' chars sha256=' + sha(DEFAULT_SYSTEM_PROMPT),
  ...getBuiltinPromptGroups().map(g => PROMPT_FILES.scenes[g.id] + ': ' + g.prompt.length + ' chars sha256=' + sha(g.prompt)),
  PROMPT_FILES.sceneTemplate + ': system=' + templates.scene.system.length + ' user=' + templates.scene.user.length + ' chars',
  PROMPT_FILES.smartTemplate + ': system=' + templates.smart.system.length + ' user=' + templates.smart.user.length + ' chars',
  'rendered smart system: ' + buildOptimizationSystemPrompt().length + ' chars sha256=' + sha(buildOptimizationSystemPrompt()),
  'rendered explicit example user: ' + buildOptimizationUserPrompt('<原文>', { smart: false, sceneLabel: '代码开发' }).length + ' chars',
]
console.log(lines.join('\n'))