#!/usr/bin/env node
/**
 * Semantic regression runner for the default smart mode.
 *
 * Usage:
 *   node scripts/prompt-intent-eval.mjs --round r1-before --variants baseline --repeats 3
 *   node scripts/prompt-intent-eval.mjs --round r2-after --variants baseline,current --repeats 3
 *
 * The baseline module is read from a fixed git ref, never from the working tree,
 * so later edits cannot silently change the comparison point. Raw outputs are
 * saved for manual or independent semantic review; this script does not pretend
 * a length metric proves understanding.
 */
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = new Map()
for (let i = 2; i < process.argv.length; i += 1) {
  const key = process.argv[i]
  if (!key.startsWith('--')) continue
  const next = process.argv[i + 1]
  args.set(key.slice(2), next === undefined || next.startsWith('--') ? true : process.argv[++i])
}
const suiteDir = path.join(root, 'docs', 'optimization-eval', 'intent-understanding')
const casesPath = typeof args.get('suite') === 'string' ? path.resolve(root, args.get('suite')) : path.join(suiteDir, 'cases.json')
const suite = JSON.parse(await readFile(casesPath, 'utf8'))
const cases = Array.isArray(suite.cases) ? suite.cases : []
if (cases.length === 0) throw new Error('suite has no cases: ' + casesPath)
const round = typeof args.get('round') === 'string' ? args.get('round') : 'intent-' + Date.now()
const baselineRef = typeof args.get('baseline-ref') === 'string' ? args.get('baseline-ref') : (suite.baselineRef ?? '7f83c9c')
const repeats = Math.max(1, Number(args.get('repeats') ?? 1))
const concurrency = Math.max(1, Number(args.get('concurrency') ?? 4))
const requested = String(args.get('variants') ?? 'current').split(',').map(x => x.trim()).filter(Boolean)
const outDir = path.join(path.dirname(casesPath), 'rounds')
const apiBase = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, '')
const model = process.env.PROMPT_INTENT_MODEL ?? 'deepseek-flash'
const timeoutMs = Number(process.env.PROMPT_INTENT_TIMEOUT_MS ?? 180000)

async function loadApiKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY
  const home = process.env.DSH_HOME ?? path.join(os.homedir(), '.dsh')
  const text = await readFile(path.join(home, '.credentials.yaml'), 'utf8')
  const refs = text.split(/^refs:\s*$/m)[1] ?? ''
  const match = refs.match(/^\s*DEEPSEEK_API_KEY:\s*['\"]?([^\s'\"]+)['\"]?\s*$/m)
  if (!match) throw new Error('DEEPSEEK_API_KEY unavailable')
  return match[1]
}
const apiKey = await loadApiKey()
const hash = text => crypto.createHash('sha256').update(text).digest('hex')
const currentModule = await import(pathToFileURL(path.join(root, 'src', 'host', 'prompt-files.js')).href)
function gitShow(filename, ref = baselineRef) {
  return execFileSync('git', ['show', ref + ':' + filename], { cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
}
async function loadBaseline(ref) {
  // Current commits keep optimizer text in prompt/*.md. Bind those frozen files
  // to the pure prompt kit so the baseline stays reproducible after later edits.
  try {
    const smartDefault = currentModule.normalizePromptAsset(gitShow('prompt/smart_default.md', ref))
    const sceneFiles = {}
    for (const id of currentModule.BUILTIN_SCENE_IDS) sceneFiles[id] = currentModule.normalizePromptAsset(gitShow('prompt/' + id + '_default.md', ref))
    return currentModule.createPromptKit({ smartDefault, sceneFiles })
  } catch {
    // Older refs embedded their prompts in src/shared/prompt.js.
    const source = gitShow('src/shared/prompt.js', ref)
    const file = path.join(os.tmpdir(), 'dsh-prompt-intent-baseline-' + process.pid + '-' + Date.now() + '.mjs')
    await writeFile(file, source, 'utf8')
    try { return await import(pathToFileURL(file).href) } finally { await rm(file, { force: true }) }
  }
}
const baselineModule = await loadBaseline(baselineRef)
const modules = { baseline: baselineModule, current: currentModule }
for (const variant of requested) if (!modules[variant]) throw new Error('unknown variant: ' + variant)
const snapshots = {}
for (const variant of requested) {
  const mod = modules[variant]
  const groups = mod.getBuiltinPromptGroups()
  const smartPrompt = mod.DEFAULT_SMART_PROMPT ?? mod.DEFAULT_SYSTEM_PROMPT
  const system = mod.buildOptimizationSystemPrompt({ smartPrompt, basePrompt: smartPrompt, groups })
  snapshots[variant] = {
    smartPromptChars: smartPrompt.length, smartPromptSha256: hash(smartPrompt),
    groups: groups.map(g => ({ id: g.id, lensChars: g.prompt.length, triggerChars: g.triggers.join('').length })),
    smartSystemChars: system.length, smartSystemSha256: hash(system),
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function complete({ system, user }) {
  let lastError
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(apiBase + '/chat/completions', {
        method: 'POST', headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 4096, temperature: 0, reasoning_effort: 'low', stream: false }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) { const error = new Error('HTTP ' + response.status + ': ' + JSON.stringify(payload?.error ?? payload).slice(0, 160)); if (response.status === 429 || response.status >= 500) { lastError = error; await sleep(1500 * attempt); continue } throw error }
      const choice = payload?.choices?.[0]
      const content = typeof choice?.message?.content === 'string' ? choice.message.content.trim() : ''
      if (!content) { lastError = new Error('empty model response'); await sleep(1000 * attempt); continue }
      return { content, finishReason: choice?.finish_reason ?? null, responseModel: payload?.model ?? model, usage: payload?.usage ?? null }
    } catch (error) { lastError = error; if (attempt < 4) await sleep(1200 * attempt) }
  }
  throw lastError
}

async function runOne({ variant, repeat, c }) {
  const mod = modules[variant]
  const groups = mod.getBuiltinPromptGroups()
  const smartPrompt = mod.DEFAULT_SMART_PROMPT ?? mod.DEFAULT_SYSTEM_PROMPT
  const system = mod.buildOptimizationSystemPrompt({ smartPrompt, basePrompt: smartPrompt, groups })
  const user = mod.buildOptimizationUserPrompt(c.input, { smart: true })
  const startedAt = Date.now()
  try {
    const reply = await complete({ system, user })
    console.log(variant, 'run' + repeat, c.id, 'ok', reply.content.length + ' chars', (Date.now() - startedAt) + 'ms')
    return { variant, repeat, caseId: c.id, category: c.category, expectedForm: c.expectedForm, input: c.input, ok: reply.finishReason === 'stop', output: reply.content, finishReason: reply.finishReason, responseModel: reply.responseModel, usage: reply.usage, elapsedMs: Date.now() - startedAt, systemChars: system.length, userChars: user.length }
  } catch (error) {
    console.log(variant, 'run' + repeat, c.id, 'FAIL', String(error?.message ?? error).slice(0, 180))
    return { variant, repeat, caseId: c.id, category: c.category, expectedForm: c.expectedForm, input: c.input, ok: false, error: String(error?.message ?? error), elapsedMs: Date.now() - startedAt }
  }
}

const tasks = []
for (const variant of requested) for (let repeat = 1; repeat <= repeats; repeat += 1) for (const c of cases) tasks.push({ variant, repeat, c })
const results = new Array(tasks.length)
let cursor = 0
async function worker() { while (cursor < tasks.length) { const i = cursor++; results[i] = await runOne(tasks[i]) } }
await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()))
const report = {
  round, generatedAt: new Date().toISOString(), suite: path.relative(root, casesPath).replaceAll('\\', '/'), baselineRef,
  generator: { provider: 'DeepSeek official API', model, parameters: { max_tokens: 4096, temperature: 0, reasoning_effort: 'low' }, mode: 'smart', repeats, concurrency },
  review: 'Raw outputs only. Judge each against the suite mustDo/mustNot criteria; output length is descriptive, not a semantic score.',
  promptSnapshots: snapshots, cases: cases.map(c => ({ id: c.id, category: c.category, input: c.input, expectedForm: c.expectedForm, mustDo: c.mustDo, mustNot: c.mustNot })), results,
}
await mkdir(outDir, { recursive: true })
const outPath = path.join(outDir, round + '.json')
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
for (const variant of requested) {
  const rows = results.filter(r => r.variant === variant)
  const ok = rows.filter(r => r.ok)
  console.log('SUMMARY', variant, JSON.stringify({ calls: rows.length, finished: ok.length, avgChars: ok.length ? Math.round(ok.reduce((n, r) => n + r.output.length, 0) / ok.length) : null }))
}
console.log('saved', path.relative(root, outPath).replaceAll('\\', '/'))