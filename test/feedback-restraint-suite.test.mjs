import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const suite = JSON.parse(await readFile(new URL('../docs/optimization-eval/feedback-restraint/cases.json', import.meta.url), 'utf8'))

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

// The case file stays as a manual reference for real failures. Prompt wording is
// deliberately not asserted here: a different format-valid strategy must pass.
