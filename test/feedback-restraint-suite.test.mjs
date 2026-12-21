import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DEFAULT_SMART_PROMPT, DEFAULT_PROMPT_GROUPS } from '../src/host/prompt-files.js'

const suite = JSON.parse(await readFile(new URL('../docs/optimization-eval/feedback-restraint/cases.json', import.meta.url), 'utf8'))
const smart = DEFAULT_SMART_PROMPT
const dev = DEFAULT_PROMPT_GROUPS.find(group => group.id === 'dev').prompt

test('feedback regression suite covers the reported failure and generalizes beyond one mode name', () => {
  assert.equal(suite.cases.length, 7)
  const ids = suite.cases.map(c => c.id)
  assert.equal(new Set(ids).size, ids.length)
  const counts = Object.groupBy(suite.cases, c => c.category)
  assert.equal(counts['对模式的简短反馈'].length, 3)
  assert.equal(counts['反馈对象泛化'].length, 2)
  assert.equal(counts['缺信息但明确要先给初版'].length, 1)
  assert.equal(counts['明确给人消息对照'].length, 1)
  for (const c of suite.cases) {
    for (const key of ['id', 'category', 'input', 'expectedForm', 'mustDo', 'mustNot']) assert.ok(c[key], `${c.id}: ${key}`)
    assert.ok(['ai_prompt', 'human_message'].includes(c.expectedForm), c.id)
    assert.ok(c.mustDo.length >= 1 && c.mustNot.length >= 1, c.id + ' needs positive and negative criteria')
  }
  assert.equal(suite.cases.find(c => c.id === 'mode-feedback-short').input, '我觉得当前 提示词专家 模式不好用，因为我觉得优化出的提示词不顺手，请帮我优化。')
  assert.ok(suite.cases.find(c => c.id === 'draft-with-unknown-fields').input.includes('先给我一个能用的初版'))
  assert.ok(suite.cases.find(c => c.id === 'human-relay-mode-feedback').input.includes('帮我给负责人发条消息'))
})

test('adopted rules keep feedback short, do not leak solution steps into messages, and still protect direct human messages', () => {
  for (const guard of [
    '表达不满或请求改进：保留不满点和请求改进的动作，简短理顺；不要求对方先分析原因、说明思路或出稿确认',
    '仅当原文确实用“要不要／能不能”问是否要做，并索要方案或判断时，保留试探语气',
    '纯请求帮忙优化、纯反馈、给人消息不加“先判断、说明问题思路、出稿确认”',
    '带“帮我给…发消息：”外壳时，去掉外壳，直接给正文；保留原话的请求力度，不加原文没有的步骤、称呼、落款、承诺',
    '不确定标“可按实际调整／需核实／建议排查”；授权按推荐或先给初版时照办，不反问、不列待确认清单',
    '只补行动必需，不编造事实、路径、数字、根因、结果',
    '只改通顺、删字或改错别字不算完成',
  ]) assert.ok(smart.includes(guard), guard)
  for (const antiPattern of [
    '信息不足，无法形成可执行的任务简报',
    '请补充以下内容后再优化',
    '## 待确认',
    '# 任务目标',
    '输出长度不超过原文的 3 倍',
  ]) assert.equal(smart.includes(antiPattern), false, antiPattern)
  assert.ok(smart.includes('在保持原意的前提下改成可直接发送的文本'))
  assert.ok(dev.includes('开发、修改、评审或排错请求无论长短，都要拆清并补到可执行'))
  assert.ok(dev.includes('原文短或只给要点也要补全，不因字数少只润色'))
  assert.ok(dev.includes('用户明确只改一处或不要测试时严格遵守，不附送无关验收矩阵或方案'))
})
