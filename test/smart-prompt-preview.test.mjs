import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SYSTEM_PROMPT, buildOptimizationSystemPrompt, getBuiltinPromptGroups, parsePromptGroups,
} from '../src/host/prompt-files.js'
import { buildSmartPromptPreview, parseReadablePrompt } from '../src/client/smart-prompt-preview.js'

test('smart preview equals the Host builder output and shows each self-declared ## scene heading once', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const expected = buildOptimizationSystemPrompt({ basePrompt: '', groups: getBuiltinPromptGroups(), groupId: undefined })
  assert.equal(preview.text, expected)
  assert.equal(preview.base, DEFAULT_SYSTEM_PROMPT.length)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
  assert.equal(preview.sceneCount, 6)
  assert.deepEqual({ base: preview.base, scenes: preview.scenes, total: preview.total }, { base: 2050, scenes: 2150, total: 4200 })
  assert.equal(preview.text.includes('\n> '), false, 'scene policies are no longer blockquoted')
  for (const group of getBuiltinPromptGroups()) {
    const [heading, ...rest] = group.prompt.split('\n')
    const body = rest.join('\n').trim()
    assert.equal(heading, `## ${group.label}`)
    assert.equal(preview.text.split(`\n${heading}\n`).length - 1, 1, `authored scene heading appears once: ${group.label}`)
    assert.equal(preview.text.includes(`### ${group.label}`), false, `no synthetic duplicate title: ${group.label}`)
    assert.ok(preview.text.includes(`${heading}\n\n触发条件：\n${group.triggers.map(line => '- ' + line).join('\n')}\n\n侧重点：\n\n${body}`), `missing triggers and authored lens for ${group.label}`)
    for (const trigger of group.triggers) assert.ok(preview.text.includes(`- ${trigger}`), `missing trigger for ${group.label}`)
  }
})

test('smart preview follows customized saved base prompt and scenes and preserves their authored headings once', () => {
  const groups = [{ id: 'custom-review', label: '自定义审阅', description: '审阅文本', triggers: ['需要审阅时'], prompt: '## 自定义审阅\n只指出关键问题。' }]
  const groupsJson = JSON.stringify(groups)
  const preview = buildSmartPromptPreview({ systemPrompt: '自定义基础规则。', groupsJson })
  const expected = buildOptimizationSystemPrompt({ basePrompt: '自定义基础规则。', groups: parsePromptGroups(groupsJson), groupId: undefined })
  assert.equal(preview.text, expected)
  assert.equal(preview.sceneCount, 1)
  assert.equal(preview.base, '自定义基础规则。'.length)
  assert.ok(preview.text.endsWith('## 自定义审阅\n\n触发条件：\n- 需要审阅时\n\n侧重点：\n\n只指出关键问题。'))
  assert.equal(preview.text.split('## 自定义审阅').length - 1, 1)
  assert.equal(preview.text.includes('### 自定义审阅'), false)
  assert.equal(preview.text.includes('> ## 自定义审阅'), false)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
})

test('readable prompt view keeps the full wording and exposes headings, grouped lists and scene labels', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const blocks = parseReadablePrompt(preview.text)
  const topHeadings = blocks.filter(block => block.type === 'heading' && block.level === 2).map(block => block.text)
  assert.deepEqual(topHeadings, ['先读懂，再决定怎么改', '把模糊需求改成可执行任务', '只补必要的', '成品质量与篇幅', '尺度示例（只学幅度，不照搬）', '场景规则', '需求拆解', 'UI/UE设计', '代码开发', '软件测试', '运维保障', '同事与领导沟通'])
  assert.equal(blocks.filter(block => block.type === 'heading' && block.level === 3).length, 0, 'built-in scene headings are all ## declared in their own files')
  assert.equal(blocks.filter(block => block.type === 'list' && block.ordered).length, 0, 'the base now states one comprehension flow instead of nested intensity tiers')
  assert.deepEqual(blocks.filter(block => block.type === 'list' && !block.ordered).map(block => block.items.length), [3, 3, 4, 5, 4, 2, 2, 2, 2, 2, 2])
  assert.equal(blocks.filter(block => block.type === 'quote').length, 0, 'built-in scene policies no longer render as quotes')
  assert.equal(blocks.filter(block => block.type === 'paragraph' && (block.text === '触发条件：' || block.text === '侧重点：')).length, 12)
  const plainWords = JSON.stringify(blocks)
  for (const phrase of ['不要按字数、语气或像不像聊天决定改不改', '不能只顺字面当成无需优化', '请确认是否需要……；如需要，请完成……', '要求实际完成的动作（更新、补上、修改等）不能降格成只给方案、建议或说明', '篇幅由任务真正需要的信息决定，不向原文字数看齐，也不设固定字数范围', '不要为显得克制把复杂需求压成干瘪提纲，也不要为显得完整给简单任务加戏', '按任务范围和信息缺口决定展开程度', '改动小，或目标单一、范围明确的请求，只做必要润色，不附送完整方案、额外规则或验收矩阵', '宽泛复杂，或原话只点名一种成品（如方案、大纲、体系、课程、预案、策划、报告）却未给内容框架时', '不能只重复“结构清晰、内容完整”等空话', '先求到位，再求凝练', '让结构服务于内容', '每项补充都要服务原文目标', '从使用对象与场景、核心行为、关键规则与边界、交付内容与验收中，写出真正影响结果的方面', '对同事平等协作，对领导先说结论或诉求', '侧重点：']) {
    assert.ok(plainWords.includes(phrase), `readable view keeps wording: ${phrase}`)
  }
  assert.equal(preview.text.includes('## 先读懂，再决定怎么改'), true, 'raw preview text is untouched')
})
