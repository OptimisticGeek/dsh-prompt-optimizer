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
  assert.equal(preview.sceneCount, 1)
  assert.equal(preview.text.includes('\n> '), false, 'scene policies are no longer blockquoted')
  assert.equal((preview.text.match(/^## 场景$/gm) || []).length, 1, 'one ## 场景 section wraps every scene')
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
  assert.ok(preview.text.startsWith('自定义基础规则。\n\n## 场景\n场景是专业视角'))
  assert.ok(preview.text.includes('## 场景\n场景是专业视角，不是模板；按真实任务选最贴近的一种，冲突时以本规则和老板要求为准。\n\n### 自定义审阅\n\n触发条件：\n- 需要审阅时\n\n侧重点：\n\n只指出关键问题。'))
  assert.ok(preview.text.endsWith('\n\n## 待优化原文\n\n{{input}}'))
  assert.equal(preview.text.split('自定义审阅').length - 1, 1, 'the scene name is printed once')
  assert.equal(preview.text.includes('> ## 自定义审阅'), false)
  assert.equal(preview.total, preview.text.length)
  assert.equal(preview.scenes, preview.total - preview.base)
})

test('readable prompt view keeps the full wording and exposes the 场景 hierarchy', () => {
  const preview = buildSmartPromptPreview({ systemPrompt: '', groupsJson: '' })
  const blocks = parseReadablePrompt(preview.text)
  const topHeadings = blocks.filter(block => block.type === 'heading' && block.level === 2).map(block => block.text)
  assert.deepEqual(topHeadings, ['Role（角色）', 'Instructions（指令）', 'Steps（步骤）', 'End Goal（目标）', 'Narrowing（约束）', '场景', '待优化原文'])
  assert.deepEqual(blocks.filter(block => block.type === 'heading' && block.level === 3).map(block => block.text), ['代码开发'], 'every scene name is a ### heading under 场景')
  assert.equal(blocks.filter(block => block.type === 'heading' && block.level === 4).length, 0, 'built-in scene bodies carry no nested headings')
  assert.equal(blocks.filter(block => block.type === 'quote').length, 0, 'built-in scene policies no longer render as quotes')
  assert.equal(blocks.filter(block => block.type === 'paragraph' && (block.text === '触发条件：' || block.text === '侧重点：')).length, 2)
  const plainWords = JSON.stringify(blocks)
  for (const phrase of ['你是老板的文字秘书', '你不执行任务', '要对方动手做事：写成明确请求，补到可直接着手、能验收', '做什么或产出什么、关键限制、交付物、完成或验收标准；缺哪项补哪项', '请按以下要求实现／完成……', '只改通顺、删字或改错别字不算完成', '统计、计算、分析类即使只有主题词，也按分析任务补', '交付分析结果，不默认写成程序、工具或代码', '简短理顺；不要求对方先分析原因、说明思路或出稿确认', '内部按需完成，不输出过程', '删减：只去冗余、无关词、重复，不删行动必需', '保留：事实、数字、限制、授权、确定程度、语气关系', '纯文本，可直接发送；不用标题、加粗、表格、代码块', '跟随原文语言，中文简体；无前言、解释、自检、占位', '只补行动必需，不编造事实、路径、数字、根因、结果', '授权按推荐或先给初版时照办，不反问、不列待确认清单', '不提高原文承诺，如“真实”不写成“实时”', '仅当原文确实用“要不要／能不能”问是否要做，并索要方案或判断时', '纯请求帮忙优化、纯反馈、给人消息不加“先判断、说明问题思路、出稿确认”', '只有主题词或任务名词时，补出输入或数据、方法或依据、交付结果、判定标准', '带“帮我给…发消息：”外壳时，去掉外壳，直接给正文', '侧重点：', '{{input}}']) {
    assert.ok(plainWords.includes(phrase), `readable view keeps wording: ${phrase}`)
  }
  assert.equal(preview.text.includes('## 场景'), true, 'raw preview text is untouched')
})
