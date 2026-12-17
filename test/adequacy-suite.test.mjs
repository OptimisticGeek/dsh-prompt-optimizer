import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const suite = JSON.parse(await readFile(new URL('../docs/optimization-eval/output-adequacy/cases.json', import.meta.url), 'utf8'))

test('adequacy suite separates complex briefs from simple non-expansion controls', () => {
  assert.equal(suite.cases.length, 10)
  const counts = Object.groupBy(suite.cases, c => c.category)
  assert.equal(counts['高复杂度但输入简略'].length, 6)
  assert.equal(counts['一句话功能需求也允许充分展开'].length, 1)
  assert.equal(counts['短而清楚也允许增强'].length, 1)
  assert.equal(counts['简单任务不过度膨胀'].length, 2)
  assert.equal(new Set(suite.cases.map(c => c.id)).size, suite.cases.length)
  for (const c of suite.cases) {
    for (const key of ['id', 'category', 'input', 'expectedForm', 'mustDo', 'mustNot']) assert.ok(c[key], `${c.id}: ${key}`)
    assert.ok(c.mustDo.length >= 1 && c.mustNot.length >= 1, c.id + ' needs both positive coverage and anti-pattern criteria')
  }
})

test('adequacy expectations reward substantive depth without treating length alone as quality', () => {
  const complex = suite.cases.filter(c => c.category === '高复杂度但输入简略')
  for (const c of complex) {
    assert.ok(c.mustDo.some(line => /展开|覆盖|维度|方面|结构|环节|模块|框架/.test(line)), c.id + ' should ask for substantive coverage')
    assert.ok(c.mustNot.some(line => /只|空泛|编造|固定|机械|凑长度/.test(line)), c.id + ' should reject thin or padded output')
  }
  const controls = suite.cases.filter(c => c.category === '简单任务不过度膨胀')
  assert.deepEqual(controls.map(c => c.id), ['simple-message-control', 'simple-edit-control'])
  assert.ok(controls.every(c => c.mustDo.some(line => /保留|简短|仅/.test(line))))
  const d11 = suite.cases.find(c => c.id === 'double11-campaign-plan')
  assert.ok(d11.mustNot.some(line => line.includes('编造具体折扣')))
  const incident = suite.cases.find(c => c.id === 'incident-response-plan')
  assert.ok(incident.mustNot.some(line => line.includes('编造实际告警阈值')))
})
