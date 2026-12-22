import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SMART_PROMPT, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, getBuiltinPromptGroups, parsePromptGroups,
} from '../src/host/prompt-files.js'
import { buildSmartPromptPreview, parseReadablePrompt } from '../src/client/smart-prompt-preview.js'

test('smart preview equals the Host builder output plus the code-forced input suffix and renders every enabled scene block', () => {
  const groups = getBuiltinPromptGroups()
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const expected = buildOptimizationSystemPrompt({ smartPrompt: '', groups, groupId: undefined }) + '\n\n' + buildOptimizationUserPrompt('{{input}}', { conversationContext: '{{history}}' })
  assert.equal(preview.text, expected)
  assert.equal(preview.base, DEFAULT_SMART_PROMPT.replace('{{scenes}}', '').length)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
  assert.equal(preview.sceneCount, groups.filter(group => group.enabled !== false).length)
  assert.equal(preview.text.endsWith('\n\n## 最近会话\n\n{{history}}\n\n## 待优化原文\n\n{{input}}'), true, 'preview exposes the separate code-forced {{history}} and {{input}} variables')
  assert.equal(preview.text.includes('{{scenes}}'), false, 'scene placeholder is resolved in the preview')
  for (const group of groups) {
    const [heading, ...rest] = group.prompt.split('\n')
    const body = rest.join('\n').trim()
    assert.equal(heading, `## ${group.label}`)
    assert.equal(preview.text.split(`\n### ${group.label}\n`).length - 1, 1, `scene ### heading appears once: ${group.label}`)
    assert.equal(preview.text.split(`\n${heading}\n`).length - 1, 0, `no second ## title: ${group.label}`)
    assert.ok(preview.text.includes(`### ${group.label}\n\n触发条件：\n${group.triggers.map(line => '- ' + line).join('\n')}\n\n侧重点：\n\n${body}`), `missing parsed triggers and authored body for ${group.label}`)
    for (const trigger of group.triggers) assert.ok(preview.text.includes(`- ${trigger}`), `missing trigger for ${group.label}`)
  }
})

test('smart preview accepts a completely different saved strategy and scene text without format assumptions beyond placeholders', () => {
  const groups = [{ id: 'custom-review', label: '自定义审阅', description: '审阅文本', triggers: ['需要审阅时'], prompt: '## 自定义审阅\n只指出关键问题。\n\n- 任意结构都可以。' }]
  const groupsJson = JSON.stringify(groups)
  const strategy = '自定义基础规则：只写一段，不使用标题或列表。\n\n{{scenes}}'
  const preview = buildSmartPromptPreview({ systemPrompt: strategy, groupsJson })
  const expected = buildOptimizationSystemPrompt({ smartPrompt: strategy, groups: parsePromptGroups(groupsJson), groupId: undefined }) + '\n\n## 最近会话\n\n{{history}}\n\n## 待优化原文\n\n{{input}}'
  assert.equal(preview.text, expected)
  assert.equal(preview.sceneCount, 1)
  assert.equal(preview.base, strategy.replace('{{scenes}}', '').length)
  assert.ok(preview.text.includes(strategy.replace('{{scenes}}', '')))
  assert.ok(preview.text.includes('### 自定义审阅\n\n触发条件：\n- 需要审阅时\n\n侧重点：\n\n只指出关键问题。\n\n- 任意结构都可以。'))
  assert.ok(preview.text.endsWith('\n\n## 待优化原文\n\n{{input}}'))
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
})

test('readable prompt view keeps the rendered wording and exposes the code-owned scene and input hierarchy', () => {
  const groups = getBuiltinPromptGroups()
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const blocks = parseReadablePrompt(preview.text)
  const topHeadings = blocks.filter(block => block.type === 'heading' && block.level === 2).map(block => block.text)
  assert.ok(topHeadings.length >= 2)
  assert.deepEqual(topHeadings.slice(-3), ['场景', '最近会话', '待优化原文'], 'code-owned scene, history and input blocks stay visible as headings')
  for (const group of groups) {
    assert.ok(blocks.some(block => block.type === 'heading' && block.level === 3 && block.text === group.label), 'scene name is rendered under 场景: ' + group.label)
    for (const trigger of group.triggers) assert.ok(JSON.stringify(blocks).includes(trigger), 'readable view keeps parsed trigger wording: ' + trigger)
  }
  const plainWords = JSON.stringify(blocks)
  assert.ok(plainWords.includes('触发条件：') && plainWords.includes('侧重点：') && plainWords.includes('{{input}}'))
  assert.equal(preview.text.includes('## 场景'), true, 'raw preview text is untouched')
})
