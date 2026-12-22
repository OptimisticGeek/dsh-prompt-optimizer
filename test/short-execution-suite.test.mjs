import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const suite = JSON.parse(await readFile(new URL('../docs/optimization-eval/short-execution/cases.json', import.meta.url), 'utf8'))

test('short execution suite covers real under-optimization logs and generalizes to other terse requests', () => {
  assert.equal(suite.cases.length, 6)
  assert.equal(new Set(suite.cases.map(c => c.id)).size, suite.cases.length)
  assert.equal(suite.cases.filter(c => c.category.startsWith('真实日志')).length, 3)
  for (const c of suite.cases) {
    for (const key of ['id', 'category', 'input', 'expectedForm', 'mustDo', 'mustNot']) assert.ok(c[key], `${c.id}: ${key}`)
    assert.equal(c.expectedForm, 'ai_prompt', c.id)
    assert.ok(c.mustDo.some(line => /拆|目标|范围|约束|交付|验证|验收|关键方面/.test(line)), c.id + ' requires decomposition, not just polishing')
    assert.ok(c.mustNot.some(line => /只做|只修|只改|只做措辞|仅润色|同义/.test(line)), c.id + ' rejects polish-only output')
  }
  assert.ok(suite.cases.find(c => c.id === 'excel-real-filter').input.includes('Clipboard_Screenshot.png'))
  assert.ok(suite.cases.find(c => c.id === 'significance-calculation').input === '显著性计算')
})

// Case data is retained as a manual reference; no built-in prompt wording is an
// automated quality gate.
