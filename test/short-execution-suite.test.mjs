import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DEFAULT_SMART_PROMPT, DEFAULT_PROMPT_GROUPS } from '../src/host/prompt-files.js'

const suite = JSON.parse(await readFile(new URL('../docs/optimization-eval/short-execution/cases.json', import.meta.url), 'utf8'))
const smart = DEFAULT_SMART_PROMPT
const dev = DEFAULT_PROMPT_GROUPS.find(group => group.id === 'dev').prompt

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

test('adopted rules turn authorized statements into implementation requests and keep statistics out of software development', () => {
  for (const guard of [
    '要对方动手做事：写成明确请求，补到可直接着手、能验收',
    '必须包含：做什么或产出什么、关键限制、交付物、完成或验收标准；缺哪项补哪项',
    '原文以陈述句提出页面、功能要求，并说“按你推荐的来／我睡觉了”等授权时，改写成“请按以下要求实现／完成……”，不要只复述要求',
    '只改通顺、删字或改错别字不算完成',
    '统计、计算、分析类即使只有主题词，也按分析任务补：输入或数据、方法或依据、要交付的结果、判定标准',
    '交付分析结果，不默认写成程序、工具或代码，除非原文明确要代码或实现',
    '只有主题词或任务名词时，补出输入或数据、方法或依据、交付结果、判定标准；不明标可核实或可调假设，不编造',
    '只补行动必需，不编造事实、路径、数字、根因、结果',
  ]) assert.ok(smart.includes(guard), guard)
  for (const guard of [
    '开发、修改、评审或排错请求无论长短，都要拆清并补到可执行，不能只顺句纠错，也不铺成大规格',
    '原文短或只给要点也要补全，不因字数少只润色',
    '用户授权按推荐方案、要先给初版时按授权推进，不反问',
    '用户明确只改一处或不要测试时严格遵守，不附送无关验收矩阵或方案',
  ]) assert.ok(dev.includes(guard), guard)
})
