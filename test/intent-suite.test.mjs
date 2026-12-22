import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const readJson = async (relative) => JSON.parse(await readFile(new URL(relative, root), 'utf8'))
const suite = await readJson('docs/optimization-eval/intent-understanding/cases.json')

test('intent regression suite covers short vague work requests without collapsing them into one MCP case', () => {
  assert.equal(suite.cases.length, 17)
  const ids = suite.cases.map(c => c.id)
  assert.equal(new Set(ids).size, ids.length)
  const counts = Object.groupBy(suite.cases, c => c.category)
  assert.equal(counts['模糊工作请求'].length, 11)
  assert.equal(counts['明确给人消息对照'].length, 3)
  assert.equal(counts['明确任务对照'].length, 2)
  assert.equal(counts['防编造笼统功能对照'].length, 1)
  for (const c of suite.cases) {
    for (const key of ['id', 'category', 'input', 'expectedForm', 'mustDo', 'mustNot']) assert.ok(c[key], `${c.id}: ${key}`)
    assert.ok(['ai_prompt', 'human_message'].includes(c.expectedForm), c.id)
    assert.ok(c.mustDo.length >= 1 && c.mustNot.length >= 1, c.id + ' needs positive and negative criteria')
  }
  for (const c of counts['模糊工作请求']) assert.equal(c.expectedForm, 'ai_prompt', c.id + ' must exercise task understanding')
  const asked = ['mcp-skills-request', 'api-integration-question', 'export-permission-question', 'payment-callback-question', 'cli-json-output', 'marketing-opening-ideas', 'repurchase-metric-check']
  for (const id of asked) assert.ok(ids.includes(id), 'missing semantic slice: ' + id)
})

test('intent suite guards routing by discourse function rather than jargon or tone', () => {
  const actual = suite.cases.find(c => c.id === 'mcp-skills-request')
  assert.equal(actual.input, '现在 mcp 服务是不是得更新相关接口了？还有提供一份 skills，用于 mcp 的使用清单说明之类的')
  assert.equal(actual.expectedForm, 'ai_prompt')
  assert.ok(actual.mustDo.some(line => line.includes('实际')) && actual.mustDo.some(line => line.includes('skills')))
  assert.ok(actual.mustNot.some(line => line.includes('标点')) && actual.mustNot.some(line => line.includes('接口更新动作')))
  const message = suite.cases.find(c => c.id === 'human-relay-mcp')
  assert.equal(message.expectedForm, 'human_message')
  assert.ok(message.input.includes('MCP') && message.input.includes('skills') && message.input.includes('帮我给后端发句话'))
  const clear = suite.cases.filter(c => c.category === '明确任务对照')
  assert.ok(clear.every(c => c.mustDo.some(line => /保留|最小|保持/.test(line))))
})

test('semantic case data is retained as a manual reference, not an automatic model gate', async () => {
  const pkg = await readJson('package.json')
  assert.equal(pkg.scripts['eval:test-plan'], 'node scripts/prompt-test-runner.mjs')
  assert.equal(pkg.scripts['eval:intent'], 'node scripts/prompt-test-runner.mjs')
  const runner = await readFile(new URL('scripts/prompt-intent-eval.mjs', root), 'utf8')
  assert.match(runner, /retired/)
  assert.match(runner, /prompt-test-runner\.mjs/)
  assert.equal(/DEEPSEEK_API_KEY\s*[:=]\s*['"][^'"]+/.test(runner), false, 'runner must not embed credentials')
})
