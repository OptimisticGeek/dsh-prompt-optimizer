import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SMART_PROMPT, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, getBuiltinPromptGroups, parsePromptGroups,
} from '../src/host/prompt-files.js'
import { buildSmartPromptPreview, parseReadablePrompt } from '../src/client/smart-prompt-preview.js'

test('smart preview equals the Host builder output plus the code-forced input suffix and renders every enabled role block', () => {
  const groups = getBuiltinPromptGroups()
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const expected = buildOptimizationSystemPrompt({ smartPrompt: '', groups, groupId: undefined }) + '\n\n' + buildOptimizationUserPrompt('{{input}}', { conversationContext: '{{history}}' })
  assert.equal(preview.text, expected)
  assert.equal(preview.base, DEFAULT_SMART_PROMPT.replace('{{scenes}}', '').length)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
  assert.equal(preview.sceneCount, groups.filter(group => group.enabled !== false).length)
  assert.equal(preview.sceneCount, 6)
  assert.equal(preview.text.endsWith('\n\n## 最近会话\n\n{{history}}\n\n## 待优化原文\n\n{{input}}'), true, 'preview exposes the separate code-forced {{history}} and {{input}} variables')
  assert.equal(preview.text.includes('{{scenes}}'), false, 'placeholder is resolved in the preview')
  assert.equal(preview.text.includes('触发条件：'), false, 'removed trigger conditions never appear in the preview')
  assert.equal(preview.text.includes('侧重点：'), false, 'old wrapper label is not generated')
  for (const group of groups) {
    assert.equal(preview.text.split(`\n### ${group.label}\n`).length - 1, 1, `role ### heading appears once: ${group.label}`)
    assert.equal(preview.text.includes(`\n## ${group.label}\n`), false, `no second ## title: ${group.label}`)
    assert.ok(preview.text.includes(`### ${group.label}\n> ${group.description}\n\n${group.prompt}`), `missing title, blockquote description or guidance for ${group.label}`)
  }
})

test('smart preview accepts a completely different saved strategy and role text without format assumptions beyond placeholders', () => {
  const groups = [{ id: 'custom-review', label: '自定义审阅', description: '审阅文本，指出关键问题。', prompt: '只指出关键问题。\n\n- 任意结构都可以。' }]
  const groupsJson = JSON.stringify(groups)
  const strategy = '自定义基础规则：只写一段，不使用标题或列表。\n\n{{scenes}}'
  const preview = buildSmartPromptPreview({ systemPrompt: strategy, groupsJson })
  const expected = buildOptimizationSystemPrompt({ smartPrompt: strategy, groups: parsePromptGroups(groupsJson), groupId: undefined }) + '\n\n## 最近会话\n\n{{history}}\n\n## 待优化原文\n\n{{input}}'
  assert.equal(preview.text, expected)
  assert.equal(preview.sceneCount, 1)
  assert.equal(preview.base, strategy.replace('{{scenes}}', '').length)
  assert.ok(preview.text.includes(strategy.replace('{{scenes}}', '')))
  assert.ok(preview.text.includes('### 自定义审阅\n> 审阅文本，指出关键问题。\n\n只指出关键问题。\n\n- 任意结构都可以。'))
  assert.ok(preview.text.endsWith('\n\n## 待优化原文\n\n{{input}}'))
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
})

test('readable prompt view keeps rendered wording and exposes the role quote, history and input hierarchy', () => {
  const groups = getBuiltinPromptGroups()
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const blocks = parseReadablePrompt(preview.text)
  const topHeadings = blocks.filter(block => block.type === 'heading' && block.level === 2).map(block => block.text)
  assert.ok(topHeadings.length >= 2)
  assert.deepEqual(topHeadings.slice(-4), ['职业', '精炼原则', '最近会话', '待优化原文'], 'code-owned role, refinement, history and input blocks stay visible as headings')
  for (const group of groups) {
    const index = blocks.findIndex(block => block.type === 'heading' && block.level === 3 && block.text === group.label)
    assert.ok(index >= 0, 'role name is rendered under 职业: ' + group.label)
    const quote = blocks[index + 1]
    assert.equal(quote.type, 'quote')
    assert.equal(JSON.stringify(quote.blocks), JSON.stringify([{ type: 'paragraph', text: group.description }]))
    const plainWords = JSON.stringify(blocks)
    assert.ok(plainWords.includes(group.description), 'readable view keeps the blockquote description: ' + group.label)
  }
  assert.equal(preview.text.includes('## 职业'), true, 'raw preview text keeps the top-level role section')
  assert.equal(preview.text.includes('触发条件：'), false)
})
