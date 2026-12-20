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
  assert.deepEqual(topHeadings, ['R · Role（角色）', 'I · Instructions（指令）', 'S · Steps（步骤）', 'E · End goal（目标）', 'N · Narrowing（限制）', '场景选择与融合', '支持场景', '待优化原文'])
  assert.deepEqual(blocks.filter(block => block.type === 'heading' && block.level === 3).map(block => block.text), ['代码开发'], 'every scene name is a ### heading under 支持场景')
  assert.equal(blocks.filter(block => block.type === 'heading' && block.level === 4).length, 0, 'built-in scene bodies carry no nested headings')
  assert.equal(blocks.filter(block => block.type === 'quote').length, 0, 'built-in scene policies no longer render as quotes')
  assert.equal(blocks.filter(block => block.type === 'paragraph' && (block.text === '触发条件：' || block.text === '侧重点：')).length, 2)
  const plainWords = JSON.stringify(blocks)
  for (const phrase of ['准确传达原意，再让表达清晰、自然', '可润色清楚但普通的措辞，只改表达，不改变任务、原意或列表类型', '必要时按限制理顺层级', '仅在内部按顺序判断，不输出过程', '留意歧义、错漏、语气和条目从属', '普通但清楚的表达可顺句或去重复，不逐词替换同义词', '长内容按限制分条、排层级', '有无意思偏移、无关新增、格式或层级错误', '约80–160字，通常不超过240字', '不把不确定内容改成另一事实', '不改变任务类型、动作、对象、数字、日期、范围、条件、因果、责任主体和确定程度', '改成可行且保留真实意图的表述', '按原文真实任务选最贴近的一种', '纠错限于错别字、病句、概念混淆和明显错误', '纯文本，不用 # 标题、加粗、表格、代码块、链接或装饰符号', '每深入一级缩进4个空格', '原文未缩进但语义明显从属的', '真正并列的列表不强行嵌套', '同一意思只说一次，不写总结式收尾', '已清楚分段的文字保持原样', '不把“- ”改成编号', '侧重点：', '{{input}}']) {
    assert.ok(plainWords.includes(phrase), `readable view keeps wording: ${phrase}`)
  }
  assert.equal(preview.text.includes('## 支持场景'), true, 'raw preview text is untouched')
})
