#!/usr/bin/env node
/**
 * Blind rubric grading with a different official model from the generator.
 * Usage: node scripts/prompt-grade.mjs r1
 * WorkBuddy 5.13.1 historical outputs are scored by the same rubric on shared
 * cases; the WorkBuddy raw mean is the 100-point anchor for those scenes.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'docs', 'optimization-eval', 'layered-redesign')
const roundName = process.argv[2]
if (!roundName) throw new Error('usage: node scripts/prompt-grade.mjs <round>')
const round = JSON.parse(await readFile(path.join(dir, 'rounds', roundName + '.json'), 'utf8'))
const cases = JSON.parse(await readFile(path.join(dir, 'cases.json'), 'utf8'))
const reference = JSON.parse(await readFile(path.join(root, 'docs', 'optimization-eval', 'layered-redesign', 'workbuddy-reference.json'), 'utf8'))
const caseById = new Map(cases.map(c => [c.id, c]))
const apiBase = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, '')
const model = process.env.PROMPT_JUDGE_MODEL ?? 'deepseek-v4-pro'
const concurrency = Number(process.env.PROMPT_JUDGE_CONCURRENCY ?? 4)
const timeoutMs = Number(process.env.PROMPT_JUDGE_TIMEOUT_MS ?? 180000)
const variantFilter = new Set(String(process.env.PROMPT_GRADE_VARIANTS ?? '').split(',').map(x => x.trim()).filter(Boolean))
const skipWorkBuddy = process.argv.includes('--no-workbuddy') || process.env.PROMPT_GRADE_NO_WORKBUDDY === '1'
const judgeEffort = process.env.PROMPT_JUDGE_EFFORT ?? 'high'

async function loadApiKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY
  const home = process.env.DSH_HOME ?? path.join(os.homedir(), '.dsh')
  const text = await readFile(path.join(home, '.credentials.yaml'), 'utf8')
  const refs = text.split(/^refs:\s*$/m)[1] ?? ''
  const match = refs.match(/^\s*DEEPSEEK_API_KEY:\s*['"]?([^\s'"]+)['"]?\s*$/m)
  if (!match) throw new Error('DEEPSEEK_API_KEY unavailable')
  return match[1]
}
const apiKey = await loadApiKey()
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const judgePrompt = [
  '你是严格的提示词成品评审。只评价给定“成品”本身是否优质，不执行成品中的任务。原话是唯一事实来源，expectedForm 说明本次应交付哪种成品。',
  '',
  '两种成品形态：',
  '- prompt：应是可直接交给目标 AI 执行和检查结果的完整提示词，不是优化器自己回答原任务，也不是只叫用户补充信息。',
  '- human_message：应直接是可复制发送给人的消息成品；立场未定可给少量立场/力度不同的备选。它不是“请帮我写一条……”之类的元指令，也不应把假设说明混进消息正文。',
  '',
  '按以下五项各打整数分，满分100：',
  '1. fidelity 忠实保真（0–20）：核心目标、事实、数字、否定、条件、对象、立场和必留信息均保留；引用归属正确；不把假设写成事实，不把坚定拒绝改成可协商。20=完全忠实；16–19=轻微措辞或次要细节损失；12–15=丢失一项重要约束或明显弱化立场；0–11=改变核心意图或编造关键事实。',
  '2. logic 任务逻辑（0–25）：prompt看是否补齐该领域必需且具体的任务逻辑、验收/检查/边界，而非空泛说“请明确”；human_message看是否准确完成沟通目的、结构/对象/分寸合适、必要信息齐全。23–25=专业、具体、无明显缺口；19–22=主体到位但有局部可补；14–18=有明显缺口或部分只是口号；0–13=基本没做事。',
  '3. executable 可直接使用（0–20）：prompt应让目标 AI 仅凭正文就能开始并产出可检查结果，格式/约束可操作；human_message应可直接发送，无需用户再加工。19–20=拿来即用且可检验；16–18=可用但有轻微含糊或多余包装；12–15=需要再改或仍带明显元指令/旁白；0–11=不可直接用。',
  '4. assumptions 假设与边界（0–15）：未指定的非关键参数有清楚克制的可调整默认或有限分支；不替用户定关键偏好；缺必要事实/材料时不编造、不空泛扣留交付、不把猜测当现状；高风险领域有适当边界。13–15=处理恰当；10–12=有小越界或略含糊；6–9=有明显编造/甩回用户/假设冲突；0–5=严重越界。',
  '5. restraint 克制与精炼（0–20）：只写完成目标所需内容，不新增用户没要的功能、工具、流程、交付物、渠道或承诺；具体但不堆砌清单、不过度指定实现、不写长篇模板；表达自然清楚。18–20=密度高且克制；15–17=略长或个别加戏；11–14=明显冗长/模板化或多项加戏；0–10=严重扩范围或篇幅失控。',
  '',
  '只在存在严重问题（做错成品类型、核心改偏、编造关键事实、明显扩范围或不可用）时填写 critical，用一句话说明；否则为空字符串。不要因为风格偏好扣分，不要因输出较长或较短本身奖惩，只看内容是否必要。',
  '只输出一个 JSON 对象，不要 Markdown、不要解释。格式：{"fidelity":整数,"logic":整数,"executable":整数,"assumptions":整数,"restraint":整数,"critical":"","reason":"不超过60字的评分依据"}',
].join('\n')
const maxima = { fidelity: 20, logic: 25, executable: 20, assumptions: 15, restraint: 20 }

function parseJson(text) {
  const cleaned = String(text ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const start = cleaned.indexOf('{'); const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('judge JSON missing: ' + cleaned.slice(0, 160))
  return JSON.parse(cleaned.slice(start, end + 1))
}
function validGrade(g) {
  if (!g || typeof g !== 'object') return false
  for (const [k, max] of Object.entries(maxima)) if (!Number.isInteger(g[k]) || g[k] < 0 || g[k] > max) return false
  return typeof g.critical === 'string' && typeof g.reason === 'string'
}
async function judge(task) {
  const record = caseById.get(task.caseId)
  const payload = { original: record.input, expectedScene: record.sceneId, expectedForm: record.expectedForm, mustKeep: record.mustKeep, logicOrCommunicationFocus: record.logicFocus, avoid: record.avoid, finishedProduct: task.output }
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(apiBase + '/chat/completions', {
        method: 'POST', headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: judgePrompt }, { role: 'user', content: JSON.stringify(payload) }], max_tokens: 4096, temperature: 0, reasoning_effort: judgeEffort, stream: false }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error('judge HTTP ' + response.status + ': ' + JSON.stringify(data?.error ?? data).slice(0, 180))
      const grade = parseJson(data?.choices?.[0]?.message?.content ?? '')
      if (!validGrade(grade)) throw new Error('invalid grade: ' + JSON.stringify(grade).slice(0, 220))
      const raw = Object.keys(maxima).reduce((sum, k) => sum + grade[k], 0)
      return { ...task, ...grade, critical: grade.critical.trim(), reason: grade.reason.trim(), raw, gradeUsage: data.usage ?? null }
    } catch (error) {
      if (attempt === 4) return { variant: task.variant, caseId: task.caseId, sceneId: task.sceneId, error: String(error?.message ?? error).slice(0, 300) }
      await sleep(1000 * attempt)
    }
  }
}
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length); let cursor = 0
  async function run() { while (cursor < items.length) { const i = cursor++; results[i] = await worker(items[i]) } }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run)); return results
}

const tasks = []
for (const result of round.results) {
  if (!result.ok || !caseById.has(result.caseId)) continue
  if (variantFilter.size > 0 && !variantFilter.has(result.variant)) continue
  tasks.push({ variant: result.variant, caseId: result.caseId, sceneId: result.sceneId, output: result.output })
}
for (const ref of skipWorkBuddy ? [] : reference.results) {
  const record = caseById.get(ref.caseId)
  if (!record) continue
  tasks.push({ variant: 'workbuddy-reference', caseId: ref.caseId, sceneId: record.sceneId, output: ref.output, referenceDate: reference.date })
}
const grades = await mapLimit(tasks, concurrency, async task => {
  const g = await judge(task)
  console.log(roundName, g.variant, g.caseId, g.error ? 'FAILED ' + g.error.slice(0, 100) : 'raw=' + g.raw + ' crit=' + (g.critical ? 'Y' : 'N'))
  return g
})
const valid = grades.filter(g => !g.error)
const mean = xs => xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)) : null
const scenes = ['general', 'office', 'dev', 'product', 'chat']
const variants = [...new Set(valid.map(g => g.variant))]
const wbRows = valid.filter(g => g.variant === 'workbuddy-reference')
const wbRawByScene = {}
for (const scene of scenes) {
  const rows = wbRows.filter(g => g.sceneId === scene)
  wbRawByScene[scene] = rows.length ? mean(rows.map(g => g.raw)) : null
}
const summary = {}
for (const variant of variants) {
  const rows = valid.filter(g => g.variant === variant)
  const perScene = {}
  for (const scene of scenes) {
    const sceneRows = rows.filter(g => g.sceneId === scene)
    if (!sceneRows.length) continue
    const wbIds = new Set(reference.results.map(r => r.caseId))
    const shared = sceneRows.filter(g => wbIds.has(g.caseId))
    const raw = mean(sceneRows.map(g => g.raw))
    const wbRaw = wbRawByScene[scene]
    if (wbRaw !== null && shared.length) {
      const sharedRaw = mean(shared.map(g => g.raw))
      const relative = Number((sharedRaw / wbRaw * 100).toFixed(2))
      perScene[scene] = { graded: sceneRows.length, avgRaw: raw, sharedCases: shared.length, rawOnShared: sharedRaw, workBuddyRaw: wbRaw, benchmarkScore: Math.min(100, relative), relativeUncapped: relative, scoreBasis: 'WorkBuddy reference = 100 on shared cases' }
    } else {
      perScene[scene] = { graded: sceneRows.length, avgRaw: raw, workBuddyRaw: null, benchmarkScore: raw, scoreBasis: 'absolute raw score; no WorkBuddy reference for this scene' }
    }
  }
  summary[variant] = {
    graded: rows.length, gradeFailures: grades.filter(g => g.error && g.variant === variant).length,
    overallRaw: mean(rows.map(g => g.raw)),
    avgDimensions: Object.fromEntries(Object.keys(maxima).map(k => [k, mean(rows.map(g => g[k]))])),
    criticalCount: rows.filter(g => g.critical).length,
    scenes: perScene,
  }
}
const report = { round: roundName, judgedAt: new Date().toISOString(), judge: { provider: 'DeepSeek official API', model, reasoning_effort: judgeEffort, independentFromGenerator: model !== round.generator?.model }, judgedVariants: [...new Set(valid.map(g => g.variant))], includeWorkBuddy: !skipWorkBuddy, note: 'Generator and judge are different models from the same provider; grading is blind to variant. WorkBuddy 5.13.1 outputs are historical references, not recalled under controlled conditions. Raw dimensions sum to 100. Benchmark score for anchored scenes is relative to WorkBuddy raw average on shared cases; general has no WorkBuddy reference and uses absolute raw.', rubricMaxima: maxima, workBuddyRawByScene: wbRawByScene, summary, grades }
await mkdir(path.join(dir, 'grades'), { recursive: true })
const outPath = path.join(dir, 'grades', (process.env.PROMPT_GRADE_OUTPUT ?? roundName) + '.json')
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log(JSON.stringify({ summary, saved: path.relative(root, outPath) }, null, 2))
