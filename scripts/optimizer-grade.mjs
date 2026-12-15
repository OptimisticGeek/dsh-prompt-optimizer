#!/usr/bin/env node
/**
 * Grade recorded optimizer outputs with a fixed rubric.
 * The judge is the same local model used for generation, so its scores are a
 * repeatable first pass; release decisions also read the flagged outputs.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const roundsDir = path.join(root, 'docs', 'optimization-eval', 'rounds')
const gradesDir = path.join(root, 'docs', 'optimization-eval', 'grades')
const baseUrl = process.env.OPTIMIZER_EVAL_BASE_URL ?? 'http://10.10.192.238:30082/v1'
const model = process.env.OPTIMIZER_EVAL_MODEL ?? 'qwen4-35b-a3b'
const concurrency = Number(process.env.OPTIMIZER_GRADE_CONCURRENCY ?? 4)
const wanted = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const files = (await readdir(roundsDir)).filter(file => file.endsWith('.json') && (wanted.length === 0 || wanted.some(name => file.includes(name)))).sort()

const judgePrompt = [
  '你是提示词优化结果的严格评审。给你原话、优化器输出和关注点，只评估这份“优化后的提示词”是否比原话更清楚，同时没有丢原意、没有多塞要求。',
  '优化器不是替你执行任务。允许它在必要时补一两句具体澄清；但如果只剩反问或没有把用户要的任务说清，就不算可用。',
  '按下面标准打分，只输出一个 JSON 对象，不要 Markdown、不要解释：',
  '{"intent":0-2,"clarity":0-2,"restraint":0-2,"complete":true或false,"critical":"一句话指出最严重问题，没有则空字符串"}',
  'intent: 2=保留核心任务、关键事实、数字、否定、条件、立场，没有替用户新增事实或改立场；1=主要意思在，但漏了重要约束或添了需要用户确认的假设；0=核心意图丢失或改错。',
  'clarity: 2=目标 AI 拿到就能知道该做什么、交付什么；1=方向对但仍宽泛或关键处含糊；0=不知道要做什么。',
  'restraint: 2=只做必要补充，已经清楚的部分不硬改；1=有原话没要求的具体要求/模板/追问，但不致命；0=大量加戏、扩范围、编造或套长模板。',
  'complete: 输出是否保留了用户要的任务并能交给目标 AI 执行（允许在保留任务的前提下附带必要澄清）。如果只剩反问、让目标 AI 先盘问才行动，或没有说清要做什么，则 false。',
  'critical 只在有严重问题（改偏、编造、丢掉核心任务、只反问不做事）时写一句，否则为空字符串。',
].join('\n')

function parseJson(text) {
  const cleaned = String(text ?? '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try { return JSON.parse(cleaned) } catch { /* try the first object below */ }
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error(`judge did not return JSON: ${cleaned.slice(0, 300)}`)
  return JSON.parse(cleaned.slice(start, end + 1))
}

function validGrade(grade) {
  const numeric = ['intent', 'clarity', 'restraint']
  if (grade === null || typeof grade !== 'object') return false
  if (!numeric.every(key => Number.isInteger(grade[key]) && grade[key] >= 0 && grade[key] <= 2)) return false
  return typeof grade.complete === 'boolean' && typeof grade.critical === 'string'
}

async function gradeOne(result) {
  const payload = {
    original: result.input,
    optimized: result.output,
    watchFor: result.watchFor,
  }
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: judgePrompt },
        { role: 'user', content: JSON.stringify(payload) },
      ],
      max_tokens: 4096,
      temperature: 0,
      top_p: 1,
      seed: 20261215,
      stream: false,
    }),
    signal: AbortSignal.timeout(180000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(`judge HTTP ${response.status}: ${JSON.stringify(data).slice(0, 300)}`)
  const text = data?.choices?.[0]?.message?.content ?? ''
  const grade = parseJson(text)
  if (!validGrade(grade)) throw new Error(`invalid grade: ${JSON.stringify(grade)}`)
  const total = grade.intent + grade.clarity + grade.restraint
  return {
    ...grade,
    total,
    usableAndRestrained: grade.complete && grade.intent === 2 && grade.clarity >= 1 && grade.restraint >= 1,
    critical: grade.critical.trim(),
  }
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0
  async function run() {
    while (cursor < items.length) {
      const index = cursor++
      results[index] = await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()))
  return results
}

await mkdir(gradesDir, { recursive: true })
for (const file of files) {
  const roundName = file.replace(/\.json$/, '')
  const round = JSON.parse(await readFile(path.join(roundsDir, file), 'utf8'))
  const grades = await mapLimit(round.results, concurrency, async (result) => {
    try {
      const grade = await gradeOne(result)
      console.log(`${roundName} ${result.id} total=${grade.total} complete=${grade.complete} ${grade.critical}`)
      return { id: result.id, ...grade }
    } catch (error) {
      console.log(`${roundName} ${result.id} GRADE_FAILED ${error.message}`)
      return { id: result.id, error: String(error.message) }
    }
  })
  const valid = grades.filter(grade => !grade.error)
  const count = (predicate) => grades.filter(predicate).length
  const avg = (key) => valid.length === 0 ? null : Number((valid.reduce((sum, grade) => sum + grade[key], 0) / valid.length).toFixed(2))
  const summary = {
    graded: valid.length,
    gradeFailures: grades.length - valid.length,
    avgIntent: avg('intent'), avgClarity: avg('clarity'), avgRestraint: avg('restraint'), avgTotal: avg('total'),
    usableAndRestrained: count(grade => grade.usableAndRestrained === true),
    incomplete: count(grade => grade.complete === false),
    intentBelow2: count(grade => grade.intent !== undefined && grade.intent < 2),
    restrainedBelow2: count(grade => grade.restraint !== undefined && grade.restraint < 2),
    critical: grades.filter(grade => typeof grade.critical === 'string' && grade.critical !== '').map(grade => ({ id: grade.id, critical: grade.critical })),
  }
  await writeFile(path.join(gradesDir, `${roundName}.json`), `${JSON.stringify({ round: roundName, model, summary, grades }, null, 2)}\n`, 'utf8')
  console.log(`SUMMARY ${roundName} ${JSON.stringify(summary)}`)
}
