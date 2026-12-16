import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SYSTEM_PROMPT, buildOptimizationSystemPrompt, getBuiltinPromptGroups, parsePromptGroups,
} from '../src/shared/prompt.js'
import { buildSmartPromptPreview, parseReadablePrompt } from '../src/client/smart-prompt-preview.js'

test('smart preview equals the Host builder output and shows each clean scene section once', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const expected = buildOptimizationSystemPrompt({ basePrompt: '', groups: getBuiltinPromptGroups(), groupId: undefined })
  assert.equal(preview.text, expected)
  assert.equal(preview.base, DEFAULT_SYSTEM_PROMPT.length)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
  assert.equal(preview.sceneCount, 6)
  assert.deepEqual({ base: preview.base, scenes: preview.scenes, total: preview.total }, { base: 1013, scenes: 1710, total: 2723 })
  assert.ok(preview.total < 2735, 'merged prompt is smaller than the previous default')
  assert.equal(preview.text.includes('\n> '), false, 'scene policies are no longer blockquoted')
  for (const group of getBuiltinPromptGroups()) {
    assert.equal(preview.text.split(`### ${group.label}`).length - 1, 1, `scene heading appears once: ${group.label}`)
    assert.equal(preview.text.includes(`> ## ${group.label}`), false, `duplicate quoted heading is gone: ${group.label}`)
    assert.ok(preview.text.includes(`\n\n侧重点：\n\n${group.prompt}`), `missing plain lens body for ${group.label}`)
    for (const trigger of group.triggers) assert.ok(preview.text.includes(`- ${trigger}`), `missing trigger for ${group.label}`)
  }
})

test('smart preview follows customized saved base prompt and scenes and drops only a duplicate matching title', () => {
  const groups = [{ id: 'custom-review', label: '自定义审阅', description: '审阅文本', triggers: ['需要审阅时'], prompt: '## 自定义审阅\n只指出关键问题。' }]
  const groupsJson = JSON.stringify(groups)
  const preview = buildSmartPromptPreview({ systemPrompt: '自定义基础规则。', groupsJson })
  const expected = buildOptimizationSystemPrompt({ basePrompt: '自定义基础规则。', groups: parsePromptGroups(groupsJson), groupId: undefined })
  assert.equal(preview.text, expected)
  assert.equal(preview.sceneCount, 1)
  assert.equal(preview.base, '自定义基础规则。'.length)
  assert.ok(preview.text.endsWith('### 自定义审阅\n触发条件：\n- 需要审阅时\n\n侧重点：\n\n只指出关键问题。'))
  assert.equal(preview.text.split('### 自定义审阅').length - 1, 1)
  assert.equal(preview.text.includes('> ## 自定义审阅'), false)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
})

test('readable prompt view keeps the full wording and exposes headings, grouped lists and scene labels', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const blocks = parseReadablePrompt(preview.text)
  const topHeadings = blocks.filter(block => block.type === 'heading' && block.level === 2).map(block => block.text)
  assert.deepEqual(topHeadings, ['先分类，再定力度', '只补必要的', '成品与篇幅', '尺度示例（只学幅度，不照搬）', '场景规则'])
  assert.equal(blocks.filter(block => block.type === 'heading' && block.level === 3).length, 6)
  assert.deepEqual(blocks.filter(block => block.type === 'list' && block.ordered).map(block => block.items.length), [3], 'three AI-task intensity tiers render as one ordered list')
  assert.deepEqual(blocks.filter(block => block.type === 'list' && !block.ordered).map(block => block.items.length), [2, 4, 3, 2, 2, 2, 2, 2, 2])
  assert.equal(blocks.filter(block => block.type === 'quote').length, 0, 'built-in scene policies no longer render as quotes')
  assert.equal(blocks.filter(block => block.type === 'paragraph' && (block.text === '触发条件：' || block.text === '侧重点：')).length, 12)
  const plainWords = JSON.stringify(blocks)
  for (const phrase of ['给人消息：只润色成可直接发送的成品', '不能新增原文没有的决定', '新功能、新行为、新规则、数字阈值、权限、数据范围', '只取最能决定结果的一到三项', '对同事平等协作，对领导先说结论或诉求', '侧重点：']) {
    assert.ok(plainWords.includes(phrase), `readable view keeps wording: ${phrase}`)
  }
  assert.equal(preview.text.includes('## 先分类，再定力度'), true, 'raw preview text is untouched')
})
