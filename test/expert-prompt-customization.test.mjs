import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { DEFAULT_EXPERT_PROMPT } from '../src/host/prompt-files.js'
import { EXPERT_PROMPT_SERVICE, MAX_EXPERT_PROMPT_CHARS } from '../src/shared/expert-prompt.js'
import { apply as applyPersona, inject as personaInject, name as personaName } from '../presets/prompt-expert/persona.js'

test('the integrated preset persona reads the live expert prompt on every assembly and keeps it literal', () => {
  let current = ''
  const sections = []
  const ctx = {
    get(name) { return name === EXPERT_PROMPT_SERVICE ? { current: () => current } : undefined },
    systemPrompt: {
      getSectionOrder(key) { return key === 'DEPLOYMENT_PERSONA_PREFIX' ? -100 : 10200 },
      section(definition) { sections.push(definition); return () => {} },
    },
  }
  assert.equal(personaName, 'prompt-expert-persona')
  assert.deepEqual(personaInject, ['systemPrompt'])
  applyPersona(ctx)
  const prefix = sections.find(section => section.name === 'deployment:persona-prefix')
  const suffix = sections.find(section => section.name === 'deployment:persona-suffix')
  assert.equal(typeof prefix.text, 'function', 'prefix is reevaluated at prompt assembly, not frozen at registration')
  assert.equal(prefix.interpolate, false, 'user-authored double-brace examples are preserved literally')
  assert.equal(prefix.text(), DEFAULT_EXPERT_PROMPT, 'empty setting uses the complete built-in default')
  current = '用户自定义角色。\n\n遇到示例 {{name}} 必须原样保留。'
  assert.equal(prefix.text(), current, 'the same live persona registration sees the accepted custom value')
  current = '  \r\n '
  assert.equal(prefix.text(), DEFAULT_EXPERT_PROMPT, 'clearing the override returns to the built-in prompt')
  assert.equal(suffix.order, 10200)
  assert.equal(suffix.text, '', 'the built-in expert preset has no suffix')
  assert.equal(sections.length, 2)
})
