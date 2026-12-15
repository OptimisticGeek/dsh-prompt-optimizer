#!/usr/bin/env node
/**
 * Compare prompt sets on the same cases, model and sampling parameters.
 * Usage: node scripts/optimizer-scene-eval.mjs --round r1
 * Variants default to the frozen HEAD baseline and the current working tree.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as baseline from '../docs/optimization-eval/scene-redesign/baseline-prompt.mjs'
import * as r7 from '../docs/optimization-eval/scene-redesign/r7-prompt.mjs'
import * as current from '../src/shared/prompt.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = new Map()
for (let index = 2; index < process.argv.length; index += 1) {
  const key = process.argv[index]
  if (!key.startsWith('--')) continue
  const value = process.argv[index + 1]?.startsWith('--') === false ? process.argv[++index] : true
  args.set(key.slice(2), value)
}

const round = typeof args.get('round') === 'string' ? args.get('round') : `scene-${Date.now()}`
const variants = String(args.get('variants') ?? 'baseline,current').split(',').map(value => value.trim()).filter(Boolean)
const casePath = typeof args.get('cases') === 'string'
  ? path.resolve(root, args.get('cases'))
  : path.join(root, 'docs', 'optimization-eval', 'scene-redesign', 'cases.json')
const cases = JSON.parse(await readFile(casePath, 'utf8'))
const baseUrl = process.env.OPTIMIZER_EVAL_BASE_URL ?? 'http://10.10.192.238:30082/v1'
const model = process.env.OPTIMIZER_EVAL_MODEL ?? 'qwen4-35b-a3b'
const concurrency = Number(process.env.OPTIMIZER_EVAL_CONCURRENCY ?? 4)
const timeoutMs = Number(process.env.OPTIMIZER_EVAL_TIMEOUT_MS ?? 180000)
const seed = Number(args.get('seed') ?? 20261216)
const maxTokens = Number(args.get('max-tokens') ?? 4096)

const candidatePrompt = (await readFile(path.join(root, 'docs', 'optimization-eval', 'scene-redesign', 'user-candidate-prompt.txt'), 'utf8')).replace(/\r\n?/g, '\n').trim()
const finalUserPrompt = (await readFile(path.join(root, 'docs', 'optimization-eval', 'scene-redesign', 'user-final-prompt.txt'), 'utf8')).replace(/\r\n?/g, '\n').trim()
const modules = {
  baseline, r7, current,
  candidate: { ...current, DEFAULT_SYSTEM_PROMPT: candidatePrompt },
  candidate2: { ...current, DEFAULT_SYSTEM_PROMPT: finalUserPrompt },
}
const profiles = new Map()
for (const variant of variants) {
  const module = modules[variant]
  if (module === undefined) throw new Error(`unknown variant: ${variant}`)
  const groups = module.getBuiltinPromptGroups()
  profiles.set(variant, {
    module,
    groups,
    snapshot: {
      baseChars: module.DEFAULT_SYSTEM_PROMPT.length,
      descriptionsChars: groups.reduce((sum, group) => sum + group.description.length, 0),
      promptsChars: groups.reduce((sum, group) => sum + group.prompt.length, 0),
      groups,
    },
    system: module.buildOptimizationSystemPrompt({ basePrompt: module.DEFAULT_SYSTEM_PROMPT, groups }),
  })
}

async function optimize(variant, record) {
  const profile = profiles.get(variant)
  const user = profile.module.buildOptimizationUserPrompt(record.input, { smart: true })
  const startedAt = Date.now()
  let response
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: profile.system }, { role: 'user', content: user }],
        max_tokens: maxTokens,
        temperature: 0,
        top_p: 1,
        seed,
        stream: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    return { variant, caseId: record.id, ok: false, error: String(error?.message ?? error), elapsedMs: Date.now() - startedAt }
  }
  let payload
  try { payload = await response.json() } catch { payload = null }
  if (!response.ok) {
    return { variant, caseId: record.id, ok: false, elapsedMs: Date.now() - startedAt, error: `HTTP ${response.status}: ${JSON.stringify(payload).slice(0, 500)}` }
  }
  const choice = payload?.choices?.[0]
  const rawText = typeof choice?.message?.content === 'string' ? choice.message.content : ''
  const output = profile.module.sanitizeOptimizedText(rawText)
  return {
    variant,
    caseId: record.id,
    expectedSceneId: record.sceneId,
    input: record.input,
    ok: output.trim() !== '',
    finishReason: choice?.finish_reason ?? null,
    output,
    inputChars: record.input.length,
    outputChars: output.length,
    usage: payload?.usage ?? null,
    elapsedMs: Date.now() - startedAt,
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

const tasks = variants.flatMap(variant => cases.map(record => ({ variant, record })))
const results = await mapLimit(tasks, concurrency, async ({ variant, record }) => {
  const result = await optimize(variant, record)
  console.log(`${round} ${variant} ${result.caseId} ${result.ok ? 'ok' : 'FAIL'} ${result.outputChars ?? 0} chars ${result.elapsedMs}ms`)
  return result
})

const summary = {}
for (const variant of variants) {
  const rows = results.filter(result => result.variant === variant)
  const okRows = rows.filter(result => result.ok)
  summary[variant] = {
    cases: rows.length,
    ok: okRows.length,
    averageOutputChars: okRows.length === 0 ? null : Number((okRows.reduce((sum, row) => sum + row.outputChars, 0) / okRows.length).toFixed(1)),
    averageElapsedMs: okRows.length === 0 ? null : Number((okRows.reduce((sum, row) => sum + row.elapsedMs, 0) / okRows.length).toFixed(1)),
  }
}

const report = {
  round,
  generatedAt: new Date().toISOString(),
  model,
  mode: 'smart',
  parameters: { max_tokens: maxTokens, temperature: 0, top_p: 1, seed, concurrency },
  promptSnapshots: Object.fromEntries([...profiles].map(([variant, profile]) => [variant, { ...profile.snapshot, smartSystemChars: profile.system.length }])),
  cases,
  summary,
  results,
}
const outDir = path.join(root, 'docs', 'optimization-eval', 'scene-redesign', 'rounds')
await mkdir(outDir, { recursive: true })
const outPath = path.join(outDir, `${round}.json`)
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
console.log(`saved ${path.relative(root, outPath)}`)
console.log(JSON.stringify(summary))
