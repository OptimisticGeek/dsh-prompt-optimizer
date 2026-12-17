import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SMART_PROMPT, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, getBuiltinPromptGroups, parsePromptGroups,
} from '../src/host/prompt-files.js'
import { buildSmartPromptPreview, parseReadablePrompt } from '../src/client/smart-prompt-preview.js'

test('smart preview equals the Host builder output plus the code-forced ## 待优化原文 suffix and shows each scene as a ### heading', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const expected = buildOptimizationSystemPrompt({ smartPrompt: '', groups: getBuiltinPromptGroups(), groupId: undefined }) + '\n\n' + buildOptimizationUserPrompt('{{input}}')
  assert.equal(preview.text, expected)
  assert.equal(preview.base, DEFAULT_SMART_PROMPT.replace('{{scenes}}', '').length)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
  assert.equal(preview.sceneCount, 6)
  assert.equal(preview.text.includes('\n> '), false, 'scene policies are no longer blockquoted')
  assert.equal((preview.text.match(/^## 支持场景$/gm) || []).length, 1, 'one ## 支持场景 section wraps every scene')
  assert.equal(preview.text.endsWith('\n\n## 待优化原文\n\n{{input}}'), true, 'preview exposes the code-forced input suffix, not one stored in smart_default.md')
  for (const group of getBuiltinPromptGroups()) {
    const [heading, ...rest] = group.prompt.split('\n')
    const body = rest.join('\n').trim()
    assert.equal(heading, `## ${group.label}`)
    assert.equal(preview.text.split(`\n### ${group.label}\n`).length - 1, 1, `scene ### heading appears once: ${group.label}`)
    assert.equal(preview.text.split(`\n${heading}\n`).length - 1, 0, `no second ## title: ${group.label}`)
    assert.ok(preview.text.includes(`### ${group.label}\n\n触发条件：\n${group.triggers.map(line => '- ' + line).join('\n')}\n\n侧重点：\n\n${body}`), `missing triggers and authored lens for ${group.label}`)
    for (const trigger of group.triggers) assert.ok(preview.text.includes(`- ${trigger}`), `missing trigger for ${group.label}`)
  }
})

test('smart preview follows customized saved smart prompt and scenes and preserves their authored headings once', () => {
  const groups = [{ id: 'custom-review', label: '自定义审阅', description: '审阅文本', triggers: ['需要审阅时'], prompt: '## 自定义审阅\n只指出关键问题。' }]
  const groupsJson = JSON.stringify(groups)
  const preview = buildSmartPromptPreview({ systemPrompt: '自定义基础规则。', groupsJson })
  const expected = buildOptimizationSystemPrompt({ smartPrompt: '自定义基础规则。', groups: parsePromptGroups(groupsJson), groupId: undefined }) + '\n\n## 待优化原文\n\n{{input}}'
  assert.equal(preview.text, expected)
  assert.equal(preview.sceneCount, 1)
  assert.equal(preview.base, '自定义基础规则。'.length)
  assert.ok(preview.text.startsWith('自定义基础规则。\n\n## 场景选择与融合'))
  assert.ok(preview.text.includes('## 支持场景\n\n### 自定义审阅\n\n触发条件：\n- 需要审阅时\n\n侧重点：\n\n只指出关键问题。'))
  assert.ok(preview.text.endsWith('\n\n## 待优化原文\n\n{{input}}'))
  assert.equal(preview.text.split('自定义审阅').length - 1, 1, 'the scene name is printed once')
  assert.equal(preview.text.includes('> ## 自定义审阅'), false)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
})

test('readable prompt view keeps the full wording and exposes the 支持场景 hierarchy', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const blocks = parseReadablePrompt(preview.text)
  const topHeadings = blocks.filter(block => block.type === 'heading' && block.level === 2).map(block => block.text)
  assert.deepEqual(topHeadings, ['先判断类型', '缺口检查', '补充的写法', '展开档位', '改写规则', '红线', '结构', '交付闸门', '场景选择与融合', '支持场景', '待优化原文'])
  assert.deepEqual(blocks.filter(block => block.type === 'heading' && block.level === 3).map(block => block.text), ['需求拆解', 'UI/UE设计', '代码开发', '软件测试', '运维保障', '同事与领导沟通'], 'every scene name is a ### heading under 支持场景')
  assert.equal(blocks.filter(block => block.type === 'heading' && block.level === 4).length, 0, 'built-in scene bodies carry no nested headings')
  assert.equal(blocks.filter(block => block.type === 'quote').length, 0, 'built-in scene policies no longer render as quotes')
  assert.equal(blocks.filter(block => block.type === 'paragraph' && (block.text === '触发条件：' || block.text === '侧重点：')).length, 12)
  const plainWords = JSON.stringify(blocks)
  for (const phrase of ['逐项判断原文是否已给出：动作、对象、交付物、约束、完成标准', '未给出的必须补，不因原文没写就跳过', '能由原文直接推出的，写成明确要求', '不能推出但影响执行的，写成需确认的问题或可调整方向', '在下方支持场景中按场景名称匹配', '“待优化原文”是唯一需要改写的材料', '只输出改写后的成品正文，不加说明', '确定主场景与叠加策略后，按选定场景的策略项补齐缺口，再完成改写', '交付物字段', '侧重点：', '{{input}}']) {
    assert.ok(plainWords.includes(phrase), `readable view keeps wording: ${phrase}`)
  }
  assert.equal(preview.text.includes('## 支持场景'), true, 'raw preview text is untouched')
})
