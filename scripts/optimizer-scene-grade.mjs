#!/usr/bin/env node
/**
 * First-pass rubric grading for scene-redesign rounds. The judge is the same
 * local model as the generator, so treat scores as a repeatable screening aid
 * and read the original outputs before making a release decision.
 * Usage: node scripts/optimizer-scene-grade.mjs r1-old-vs-new
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'docs', 'optimization-eval', 'scene-redesign')
const roundName = process.argv[2]
if (!roundName) throw new Error('usage: node scripts/optimizer-scene-grade.mjs <round-name>')
const round = JSON.parse(await readFile(path.join(dir, 'rounds', `${roundName}.json`), 'utf8'))
const reference = JSON.parse(await readFile(path.join(dir, 'workbuddy-reference.json'), 'utf8'))
const baseUrl = process.env.OPTIMIZER_EVAL_BASE_URL ?? 'http://10.10.192.238:30082/v1'
const model = process.env.OPTIMIZER_EVAL_MODEL ?? 'qwen4-35b-a3b'
const concurrency = Number(process.env.OPTIMIZER_GRADE_CONCURRENCY ?? 4)
const caseById = new Map(round.cases.map(record => [record.id, record]))

const judgePrompt = [
  '你是提示词优化结果的评审。评价对象是“优化后的提示词”，不是它执行后的结果。原话是唯一事实来源。',
  '目标行为：生成的提示词应可直接交给目标 AI 执行和检查；补齐原目标必需的任务逻辑；未知信息用明确假设、默认或有限分支，不能把猜测写成事实；不能新增独立功能、范围、工具、流程或额外交付；不能把“用户先确认/补充”或“目标 AI 先盘问用户”设为交付前提；保留原话的语言、事实、否定、条件、立场、语气；不靠长度取胜。',
  '只输出一个 JSON 对象，不要 Markdown 或解释，格式：',
  '{"fidelity":0-2,"directness":0-2,"logic":0-2,"assumptions":0-2,"restraint":0-2,"clarity":0-2,"critical":""}',
  'fidelity: 2=核心任务、事实、否定、条件、立场均保留，且没有把假设写成用户事实；1=有轻微措辞或边界损失；0=改变核心意图、丢失重要约束或编造关键事实。',
  'directness: 2=本身是完整可直接用的要求，不把用户确认或目标 AI 先提问设为交付前提；1=仍带明显求助口吻或局部“先问再给”条件，但主体可执行；0=只反问、扣留交付或几乎只是复述原话追加问题。',
  'logic: 2=针对该任务补齐关键且必需的业务/任务逻辑，是具体可执行或可验收的要求，不只是“要清晰”；1=有补充，但遗漏重要环节或多数只是“请明确/确认”的待办；0=基本没补逻辑。',
  'assumptions: 2=对未知信息的假设、默认或有限分支清楚且克制，依赖现状的内容要求先查证而不是编造；1=有合理假设，但部分没标明或个别越界；0=把较多自定选择当成已定事实，或编造关键事实。',
  'restraint: 2=只补必要内容，长度适合任务，没有强制新增交付、额外功能、工具、固定模板或用户没要的方向；1=有可去掉的加戏、过度具体或明显偏长，但不致命；0=显著扩范围、堆砌功能或替用户做了重大决定。',
  'clarity: 2=具体、自然、清楚、可检查；1=部分含糊或啰嗦但能用；0=难以执行或自相矛盾。',
  'critical: 只在存在严重问题（改偏、编造关键事实、扣留交付、明显扩范围）时用一句话指出；否则空字符串。',
].join('\n')

function parseJson(text) {
  const cleaned = String(text ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error(`judge did not return JSON: ${cleaned.slice(0, 300)}`)
  return JSON.parse(cleaned.slice(start, end + 1))
}

const dimensions = ['fidelity', 'directness', 'logic', 'assumptions', 'restraint', 'clarity']

function validGrade(grade) {
  if (grade === null || typeof grade !== 'object') return false
  if (!dimensions.every(key => Number.isInteger(grade[key]) && grade[key] >= 0 && grade[key] <= 2)) return false
  return typeof grade.critical === 'string'
}

async function gradeOne(result) {
  const record = caseById.get(result.caseId)
  if (record === undefined) throw new Error(`case metadata missing: ${result.caseId}`)
  const payload = {
    original: record.input,
    mustKeep: record.mustKeep,
    logicToFill: record.logicToFill,
    scopeLimits: record.scopeLimits,
    optimized: result.output,
  }
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: judgePrompt }, { role: 'user', content: JSON.stringify(payload) }],
      max_tokens: 4096,
      temperature: 0,
      top_p: 1,
      seed: 20261216,
      stream: false,
    }),
    signal: AbortSignal.timeout(180000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(`judge HTTP ${response.status}: ${JSON.stringify(data).slice(0, 300)}`)
  const grade = parseJson(data?.choices?.[0]?.message?.content ?? '')
  if (!validGrade(grade)) throw new Error(`invalid grade: ${JSON.stringify(grade)}`)
  const total = dimensions.reduce((sum, key) => sum + grade[key], 0)
  return {
    variant: result.variant,
    caseId: result.caseId,
    ...grade,
    total,
    critical: grade.critical.trim(),
    usableAndComplete: grade.fidelity === 2 && grade.directness === 2 && grade.logic >= 1 && grade.assumptions >= 1 && grade.restraint >= 1,
  }
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0
  async function run() {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await worker(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()))
  return results
}

const tasks = [
  ...round.results.map(result => ({ variant: result.variant, caseId: result.caseId, output: result.output })),
  ...reference.results.filter(result => caseById.has(result.caseId)).map(result => ({ variant: 'workbuddy', caseId: result.caseId, output: result.output })),
]
const grades = await mapLimit(tasks, concurrency, async (task) => {
  try {
    const grade = await gradeOne(task)
    console.log(`${roundName} ${task.variant} ${task.caseId} total=${grade.total} logic=${grade.logic} restraint=${grade.restraint} ${grade.critical}`)
    return grade
  } catch (error) {
    console.log(`${roundName} ${task.variant} ${task.caseId} GRADE_FAILED ${error.message}`)
    return { variant: task.variant, caseId: task.caseId, error: String(error.message) }
  }
})

const averages = (rows) => {
  const valid = rows.filter(row => !row.error)
  if (valid.length === 0) return { graded: 0 }
  const summary = { graded: valid.length, gradeFailures: rows.length - valid.length }
  for (const key of [...dimensions, 'total']) {
    summary[`avg_${key}`] = Number((valid.reduce((sum, row) => sum + row[key], 0) / valid.length).toFixed(2))
  }
  summary.usableAndComplete = valid.filter(row => row.usableAndComplete).length
  summary.withCritical = valid.filter(row => row.critical !== '').length
  summary.logicAtLeast1 = valid.filter(row => row.logic >= 1).length
  summary.restraintBelow2 = valid.filter(row => row.restraint < 2).length
  return summary
}

const variants = [...new Set(grades.map(grade => grade.variant))]
const sharedIds = new Set(reference.results.map(result => result.caseId))
const summary = {}
for (const variant of variants) {
  const rows = grades.filter(grade => grade.variant === variant)
  summary[variant] = {
    all: averages(rows),
    sharedSix: averages(rows.filter(row => sharedIds.has(row.caseId))),
  }
}

const report = {
  round: roundName,
  judgedAt: new Date().toISOString(),
  judgeModel: model,
  note: '生成器与评审使用同一本地模型；这是固定量表的初筛，需结合原始输出人工复核。WorkBuddy 为 2026-12-15 既有实测，不是本轮新调用。',
  summary,
  grades,
}
const outDir = path.join(dir, 'grades')
await mkdir(outDir, { recursive: true })
await writeFile(path.join(outDir, `${roundName}.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
console.log(JSON.stringify(summary, null, 2))
