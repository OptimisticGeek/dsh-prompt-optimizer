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
  for (const phrase of ['你是 dsh 的问题解决型需求优化师', '而不是只改病句和错字', '开发、排错、评审、分析、规划等执行型任务要把问题写清、写全、写到可行动', '原文已完整可执行时保持原貌，不硬套字段', '按类型抓重点：功能需求写清使用对象或场景、期望行为、关键边界与验收', '仅在内部按顺序完成，不输出过程', '若只是改了字词标点，仍缺影响行动的关键信息，回到第2步继续补清', '值得增强的执行型任务通常约200–500字，复杂技术需求最多约800字，不设最低字数', '不凑字段和字数，不写空泛套话或总结式收尾', '保留原文的现象、报错原文、数字、日期、范围、条件、因果、责任主体、系统名称、业务规则和确定程度', '不虚构复现步骤、日志、环境、接口路径、配置键、字段映射、根因、阈值、工期、预算或测试结果', '有依据的合理默认写成可调默认，未知处写成“建议排查”或“需核实”，不冒充事实', '每项补充须直接服务于解决原问题，能指导行动或验收', '说明、分析、评审、规划不改成实际执行，不代做方案、写代码或追加工作项', '格式：纯文本，不用 # 标题、加粗、表格、代码块、链接或装饰符号', '每深入一级缩进4个空格，父子保留各自类型', '原文已有列表保留原类型与顺序，不把“- ”改成编号', '侧重点：', '{{input}}']) {
    assert.ok(plainWords.includes(phrase), `readable view keeps wording: ${phrase}`)
  }
  assert.equal(preview.text.includes('## 支持场景'), true, 'raw preview text is untouched')
})
