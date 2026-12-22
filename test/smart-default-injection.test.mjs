import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SMART_PROMPT, INPUT_SECTION_TEMPLATE, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, getBuiltinPromptGroups,
} from '../src/host/prompt-files.js'
import { runOptimization } from '../src/host/optimizer.js'

const draft = '帮我把这个接口报错排查一下'

test('rules-only smart prompt plus the code-forced original suffix sends a non-empty draft and never leaks {{input}} or the section into system', async () => {
  const groups = getBuiltinPromptGroups()
  const system = buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups })
  const user = buildOptimizationUserPrompt(draft, { smartPrompt: DEFAULT_SMART_PROMPT })
  assert.equal(INPUT_SECTION_TEMPLATE, '## 待优化原文\n\n{{input}}')
  assert.equal(user, '## 待优化原文\n\n' + draft)
  assert.equal(user.includes('{{input}}'), false)
  assert.equal(system.includes('## 待优化'), false, 'the input section belongs only to the user message')
  assert.equal(DEFAULT_SMART_PROMPT.includes('## 待优化') || DEFAULT_SMART_PROMPT.includes('{{input}}'), false, 'editable rules no longer carry the injection template')
  assert.equal(system.includes('## 职业'), true)
  assert.equal(system.includes('触发条件：'), false, 'role routing cues are no longer sent as a trigger list')
  assert.equal(system.includes('> ' + groups[0].description), true, 'role descriptions are sent as blockquotes below the role title')
  let captured
  const llm = { stream(options) { captured = options; return (async function* () { yield { type: 'text-delta', index: 0, text: '请排查这个接口的报错并给出原因与修复建议。' }; yield { type: 'finish', reason: { kind: 'stop' } } })() } }
  const result = await runOptimization({ llm, route: { provider: 'test', model: 'test' }, systemPrompt: system, smartPrompt: DEFAULT_SMART_PROMPT, text: draft, reasoningEffort: 'off' })
  assert.equal(result.optimizedText, '请排查这个接口的报错并给出原因与修复建议。')
  assert.equal(captured.system, system)
  assert.equal(captured.messages.length, 1)
  assert.equal(captured.messages[0].role, 'user')
  assert.equal(captured.messages[0].content[0].text, '## 待优化原文\n\n' + draft, 'the model request carries the actual draft under the fixed heading, not an empty section')
})

test('a model complaint that the input is empty is surfaced as an error, never returned as optimized text', async () => {
  const complaint = '待优化正文为空。请粘贴需要改写的原文，我再按规则补缺并输出成品。'
  const llm = { stream() { return (async function* () { yield { type: 'text-delta', index: 0, text: complaint }; yield { type: 'finish', reason: { kind: 'stop' } } })() } }
  await assert.rejects(
    runOptimization({ llm, route: { provider: 'test', model: 'test' }, systemPrompt: '规则', smartPrompt: DEFAULT_SMART_PROMPT, text: draft, reasoningEffort: 'off' }),
    (error) => {
      assert.equal(error.code, 'MODEL_MISSING_INPUT')
      assert.equal(error.message, '模型反馈没有收到待优化原文，原始文本未改动，请重试。')
      return true
    },
  )
})

test('ordinary polished messages that mention providing a source document are still accepted', async () => {
  const polished = '请提供原文，方便我继续处理。'
  const llm = { stream() { return (async function* () { yield { type: 'text-delta', index: 0, text: polished }; yield { type: 'finish', reason: { kind: 'stop' } } })() } }
  const result = await runOptimization({ llm, route: { provider: 'test', model: 'test' }, systemPrompt: '规则', smartPrompt: DEFAULT_SMART_PROMPT, text: '跟对方说请提供原文方便继续处理', reasoningEffort: 'off' })
  assert.equal(result.optimizedText, polished)
})

test('legacy custom prompts cannot override or duplicate the code-owned suffix; either old heading is stripped from system', () => {
  const groups = getBuiltinPromptGroups()
  for (const legacy of [
    '自定义规则 {{scenes}}\n\n## 待优化正文\n\n旧包装一：{{input}}',
    '自定义规则 {{scenes}}\n\n## 待优化原文\n\n旧包装二：{{input}}',
  ]) {
    const system = buildOptimizationSystemPrompt({ smartPrompt: legacy, groups })
    assert.ok(system.startsWith(`自定义规则 ### ${groups[0].label}`), 'custom rules and the current role stay intact')
    assert.equal(system.includes('## 待优化') || system.includes('{{input}}') || system.includes('旧包装'), false)
    assert.equal(buildOptimizationUserPrompt(draft, { smartPrompt: legacy }), '## 待优化原文\n\n' + draft)
  }
})
