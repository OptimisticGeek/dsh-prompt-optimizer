#!/usr/bin/env node
/**
 * Generate optimizer outputs with the official DeepSeek API. Baseline is the
 * frozen pre-refactor module; current is the working tree.
 * Usage: node scripts/prompt-eval.mjs --round r0-baseline --variants baseline
 * Optional --mode explicit|smart selects the scene mode (default explicit,
 * which sends one case.sceneId). --eval-dir stores a new suite elsewhere.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const legacyDir = path.join(root, 'docs', 'optimization-eval', 'layered-redesign')
const args = new Map()
for (let i = 2; i < process.argv.length; i += 1) {
  const key = process.argv[i]
  if (!key.startsWith('--')) continue
  const next = process.argv[i + 1]
  args.set(key.slice(2), next === undefined || next.startsWith('--') ? true : process.argv[++i])
}
const dir = typeof args.get('eval-dir') === 'string' ? path.resolve(root, args.get('eval-dir')) : legacyDir
const round = typeof args.get('round') === 'string' ? args.get('round') : 'baseline-' + Date.now()
const variants = String(args.get('variants') ?? 'baseline,current').split(',').map(x => x.trim()).filter(Boolean)
const mode = args.get('mode') === undefined ? 'explicit' : String(args.get('mode'))
if (!['explicit', 'smart'].includes(mode)) throw new Error('unknown mode: ' + mode)
const apiBase = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, '')
const model = process.env.PROMPT_EVAL_MODEL ?? 'deepseek-flash'
const concurrency = Number(process.env.PROMPT_EVAL_CONCURRENCY ?? 4)
const timeoutMs = Number(process.env.PROMPT_EVAL_TIMEOUT_MS ?? 180000)

async function loadApiKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY
  const home = process.env.DSH_HOME ?? path.join(os.homedir(), '.dsh')
  const text = await readFile(path.join(home, '.credentials.yaml'), 'utf8')
  const refs = text.split(/^refs:\s*$/m)[1] ?? ''
  const match = refs.match(/^\s*DEEPSEEK_API_KEY:\s*['"]?([^\s'"]+)['"]?\s*$/m)
  if (!match) throw new Error('DEEPSEEK_API_KEY unavailable: export it or sign in through DSH')
  return match[1]
}
const apiKey = await loadApiKey()
const casesPath = typeof args.get('cases') === 'string' ? path.resolve(root, args.get('cases')) : path.join(dir, 'cases.json')
const cases = JSON.parse(await readFile(casesPath, 'utf8'))
const only = typeof args.get('ids') === 'string' ? new Set(args.get('ids').split(',').map(x => x.trim())) : null
const selectedCases = only ? cases.filter(c => only.has(c.id)) : cases
const baseline = await import(pathToFileURL(path.join(legacyDir, 'baseline-prompt.mjs')).href)
const current = await import(pathToFileURL(path.join(root, 'src', 'shared', 'prompt.js')).href)
const modules = { baseline, current }

function profileOf(module, variant) {
  const groups = module.getBuiltinPromptGroups()
  const smartPrompt = module.DEFAULT_SMART_PROMPT ?? module.DEFAULT_SYSTEM_PROMPT
  return {
    groups,
    smartPrompt,
    snapshot: {
      variant,
      smartPromptChars: smartPrompt.length,
      descriptionsChars: groups.reduce((n, g) => n + (g.description ?? '').length, 0),
      promptsChars: groups.reduce((n, g) => n + g.prompt.length, 0),
      groups: JSON.parse(JSON.stringify(groups)),
    },
  }
}
const profiles = new Map()
for (const variant of variants) {
  if (modules[variant] === undefined) throw new Error('unknown variant: ' + variant)
  profiles.set(variant, profileOf(modules[variant], variant))
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function complete({ system, user, maxTokens = 4096 }) {
  let lastError
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(apiBase + '/chat/completions', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          max_tokens: maxTokens,
          temperature: 0,
          reasoning_effort: 'high',
          stream: false,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        const error = new Error('HTTP ' + response.status + ': ' + JSON.stringify(payload?.error ?? payload).slice(0, 240))
        if (response.status === 429 || response.status >= 500) { lastError = error; await sleep(1500 * attempt); continue }
        throw error
      }
      const choice = payload?.choices?.[0]
      const content = typeof choice?.message?.content === 'string' ? choice.message.content.trim() : ''
      if (!content) { lastError = new Error('empty model response'); await sleep(1000 * attempt); continue }
      return { content, finishReason: choice?.finish_reason ?? null, usage: payload?.usage ?? null, responseModel: payload?.model ?? model }
    } catch (error) {
      lastError = error
      if (attempt < 4) await sleep(1200 * attempt)
    }
  }
  throw lastError
}

async function optimize(variant, record) {
  const entry = profiles.get(variant)
  const module = modules[variant]
  const group = entry.groups.find(g => g.id === record.sceneId)
  if (!group) throw new Error('missing scene ' + record.sceneId)
  const smart = mode === 'smart'
  const system = module.buildOptimizationSystemPrompt({
    smartPrompt: entry.smartPrompt, basePrompt: entry.smartPrompt,
    groups: entry.groups, ...(smart ? {} : { groupId: group.id }),
  })
  const user = module.buildOptimizationUserPrompt(record.input, smart ? { smart: true } : { smart: false, sceneLabel: group.label })
  const startedAt = Date.now()
  try {
    const reply = await complete({ system, user })
    console.log(round, variant, record.id, 'ok', reply.content.length + ' chars', (Date.now() - startedAt) + 'ms')
    return { variant, caseId: record.id, sceneId: record.sceneId, mode, ok: reply.finishReason !== 'length', input: record.input, output: reply.content, finishReason: reply.finishReason, responseModel: reply.responseModel, usage: reply.usage, elapsedMs: Date.now() - startedAt, systemChars: system.length, userChars: user.length }
  } catch (error) {
    console.log(round, variant, record.id, 'FAIL', String(error?.message ?? error).slice(0, 200))
    return { variant, caseId: record.id, sceneId: record.sceneId, ok: false, input: record.input, error: String(error?.message ?? error), elapsedMs: Date.now() - startedAt }
  }
}
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0
  async function run() { while (cursor < items.length) { const i = cursor++; results[i] = await worker(items[i]) } }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return results
}

const tasks = variants.flatMap(variant => selectedCases.map(record => ({ variant, record })))
const results = await mapLimit(tasks, concurrency, ({ variant, record }) => optimize(variant, record))
const report = {
  round,
  generatedAt: new Date().toISOString(),
  generator: { provider: 'DeepSeek official API', model, parameters: { max_tokens: 4096, temperature: 0, reasoning_effort: 'high' }, mode: mode === 'smart' ? 'smart: all scenes in one call' : 'explicit scene per case', concurrency },
  promptSnapshots: Object.fromEntries([...profiles].map(([k, p]) => [k, p.snapshot])),
  cases: selectedCases.map(({ id, sceneId, expectedForm, workBuddy }) => ({ id, sceneId, expectedForm, workBuddy: workBuddy === true })),
  results,
}
await mkdir(path.join(dir, 'rounds'), { recursive: true })
const outPath = path.join(dir, 'rounds', round + '.json')
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
for (const variant of variants) {
  const rows = results.filter(r => r.variant === variant)
  const ok = rows.filter(r => r.ok)
  console.log('SUMMARY', variant, JSON.stringify({ total: rows.length, ok: ok.length, avgChars: ok.length ? Math.round(ok.reduce((n, r) => n + r.output.length, 0) / ok.length) : null }))
}
console.log('saved', path.relative(root, outPath))
