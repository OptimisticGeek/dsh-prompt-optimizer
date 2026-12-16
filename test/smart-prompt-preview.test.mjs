import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SYSTEM_PROMPT, buildOptimizationSystemPrompt, getBuiltinPromptGroups, parsePromptGroups,
} from '../src/shared/prompt.js'
import { buildSmartPromptPreview, parseReadablePrompt } from '../src/client/smart-prompt-preview.js'

test('smart preview equals the Host builder output for built-in defaults', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const expected = buildOptimizationSystemPrompt({ basePrompt: '', groups: getBuiltinPromptGroups(), groupId: undefined })
  assert.equal(preview.text, expected)
  assert.equal(preview.base, DEFAULT_SYSTEM_PROMPT.length)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
  assert.equal(preview.sceneCount, 6)
  assert.deepEqual({ base: preview.base, scenes: preview.scenes, total: preview.total }, { base: 1013, scenes: 1722, total: 2735 })
  for (const group of getBuiltinPromptGroups()) {
    assert.ok(preview.text.includes(`### ${group.label}`), `missing scene heading: ${group.label}`)
    for (const line of group.prompt.split('\n')) assert.ok(preview.text.includes(`> ${line}`), `missing scene prompt line for ${group.label}`)
    for (const trigger of group.triggers) assert.ok(preview.text.includes(trigger), `missing trigger for ${group.label}`)
  }
})

test('smart preview follows customized saved base prompt and scenes and ignores blank drafts', () => {
  const groups = [{ id: 'custom-review', label: '自定义审阅', description: '审阅文本', triggers: ['需要审阅时'], prompt: '## 自定义审阅\n只指出关键问题。' }]
  const groupsJson = JSON.stringify(groups)
  const preview = buildSmartPromptPreview({ systemPrompt: '自定义基础规则。', groupsJson })
  const expected = buildOptimizationSystemPrompt({ basePrompt: '自定义基础规则。', groups: parsePromptGroups(groupsJson), groupId: undefined })
  assert.equal(preview.text, expected)
  assert.equal(preview.sceneCount, 1)
  assert.equal(preview.base, '自定义基础规则。'.length)
  assert.ok(preview.text.startsWith('自定义基础规则。'))
  assert.ok(preview.text.includes('### 自定义审阅'))
  assert.ok(preview.text.includes('触发条件：'))
  assert.ok(preview.text.includes('> ## 自定义审阅'))
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
})

test('readable prompt view keeps the full wording and exposes headings, lists and scene quotes', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const blocks = parseReadablePrompt(preview.text)
  const topHeadings = blocks.filter(block => block.type === 'heading' && block.level === 2).map(block => block.text)
  assert.deepEqual(topHeadings, ['先判断再改', '只写有用的', '篇幅与成品', '场景侧重点'])
  assert.equal(blocks.filter(block => block.type === 'heading' && block.level === 3).length, 6)
  assert.equal(blocks.filter(block => block.type === 'list' && block.ordered).length, 3)
  assert.equal(blocks.filter(block => block.type === 'list' && !block.ordered).length, 6)
  const quotes = blocks.filter(block => block.type === 'quote')
  assert.equal(quotes.length, 6)
  assert.equal(quotes[0].blocks[0].text, '需求拆解')
  assert.ok(quotes[0].blocks[1].text.includes('只定义需求'))
  const plainWords = JSON.stringify(blocks)
  for (const phrase of ['清晰明确的要求', '只交一份成品', '主要成品是部署或监控方案', '只输出可直接发送给对方的成品']) {
    assert.ok(plainWords.includes(phrase), `readable view keeps wording: ${phrase}`)
  }
  assert.equal(preview.text.includes('## 先判断再改'), true, 'raw preview text is untouched')
})
