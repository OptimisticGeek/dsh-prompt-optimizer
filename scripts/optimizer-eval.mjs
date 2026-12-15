#!/usr/bin/env node
/**
 * Reproducible optimizer evaluation against an OpenAI-compatible local model.
 * Usage: node scripts/optimizer-eval.mjs --round 0-baseline [--baseline-scenes]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_SYSTEM_PROMPT, buildOptimizationSystemPrompt,
  buildOptimizationUserPrompt, getBuiltinPromptGroups, sanitizeOptimizedText,
} from '../src/shared/prompt.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = new Map()
for (let index = 2; index < process.argv.length; index += 1) {
  const key = process.argv[index]
  if (!key.startsWith('--')) continue
  const value = process.argv[index + 1]?.startsWith('--') === false ? process.argv[++index] : true
  args.set(key.slice(2), value)
}

const round = typeof args.get('round') === 'string' ? args.get('round') : `adhoc-${Date.now()}`
const useBaselineScenes = args.has('baseline-scenes')
const casePath = path.join(root, 'docs', 'optimization-eval', 'cases.json')
const cases = JSON.parse(await readFile(casePath, 'utf8'))
const baseUrl = process.env.OPTIMIZER_EVAL_BASE_URL ?? 'http://10.10.192.238:30082/v1'
const model = process.env.OPTIMIZER_EVAL_MODEL ?? 'qwen4-35b-a3b'
const concurrency = Number(process.env.OPTIMIZER_EVAL_CONCURRENCY ?? 3)
const timeoutMs = Number(process.env.OPTIMIZER_EVAL_TIMEOUT_MS ?? 180000)
const seed = 20261215

const groups = getBuiltinPromptGroups()
const groupById = new Map(groups.map(group => [group.id, group]))
const allScenesSystem = buildOptimizationSystemPrompt({ basePrompt: DEFAULT_SYSTEM_PROMPT, groups })
const systemByScene = {}
for (const group of groups) {
  systemByScene[group.id] = buildOptimizationSystemPrompt({
    basePrompt: DEFAULT_SYSTEM_PROMPT, groups, groupId: group.id,
  })
}
const systemCharsByScene = Object.fromEntries(Object.entries(systemByScene).map(([id, text]) => [id, text.length]))

function resolveCaseScene(record) {
  const id = useBaselineScenes ? (record.baselineSceneId ?? record.sceneId) : record.sceneId
  return groupById.get(id) ?? groupById.get('general') ?? groups[0]
}

async function optimize(record) {
  const group = resolveCaseScene(record)
  const system = systemByScene[group.id] ?? allScenesSystem
  const smart = group.id === 'smart'
  const user = buildOptimizationUserPrompt(record.input, { smart, sceneLabel: smart ? undefined : group.label })
  const startedAt = Date.now()
  let response
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        max_tokens: 4096,
        temperature: 0,
        top_p: 1,
        seed,
        stream: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    return { ...baseResult(record, group, system), ok: false, error: String(error?.message ?? error), elapsedMs: Date.now() - startedAt }
  }
  let payload
  try { payload = await response.json() } catch { payload = null }
  if (!response.ok) {
    return {
      ...baseResult(record, group, system), ok: false, elapsedMs: Date.now() - startedAt,
      error: `HTTP ${response.status}: ${JSON.stringify(payload).slice(0, 500)}`,
    }
  }
  const choice = payload?.choices?.[0]
  const rawText = choice?.message?.content ?? ''
  const output = sanitizeOptimizedText(typeof rawText === 'string' ? rawText : '')
  return {
    ...baseResult(record, group, system),
    ok: typeof output === 'string' && output.trim() !== '',
    finishReason: choice?.finish_reason ?? null,
    output,
    inputChars: record.input.length,
    outputChars: output.length,
    lengthDelta: output.length - record.input.length,
    expansionRatio: Number((output.length / record.input.length).toFixed(2)),
    usage: payload?.usage ?? null,
    elapsedMs: Date.now() - startedAt,
  }
}

function baseResult(record, group, system) {
  return {
    id: record.id,
    sceneId: group.id,
    sceneLabel: group.label,
    input: record.input,
    watchFor: record.watchFor,
    systemChars: system.length,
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

const results = await mapLimit(cases, concurrency, async (record) => {
  const result = await optimize(record)
  console.log(`${round} ${record.id} ${result.sceneId} ${result.ok ? 'ok' : 'FAIL'} ${result.outputChars ?? 0} chars ${result.elapsedMs}ms`)
  return result
})

const okResults = results.filter(result => result.ok)
const average = (values) => values.length === 0 ? null : Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1))
const report = {
  round,
  generatedAt: new Date().toISOString(),
  model,
  parameters: { max_tokens: 4096, temperature: 0, top_p: 1, seed, concurrency },
  mode: useBaselineScenes ? 'baseline scenes from cases.json' : 'current scene ids from cases.json',
  promptSnapshot: {
    baseChars: DEFAULT_SYSTEM_PROMPT.length,
    groups: groups.map(group => ({ id: group.id, label: group.label, descriptionChars: group.description.length, promptChars: group.prompt.length, prompt: group.prompt })),
    allScenesSystemChars: allScenesSystem.length,
    fixedSystemCharsByScene: systemCharsByScene,
  },
  summary: {
    cases: results.length,
    ok: okResults.length,
    failed: results.length - okResults.length,
    totalInputChars: okResults.reduce((sum, result) => sum + result.inputChars, 0),
    totalOutputChars: okResults.reduce((sum, result) => sum + result.outputChars, 0),
    averageOutputChars: average(okResults.map(result => result.outputChars)),
    averageExpansionRatio: average(okResults.map(result => result.expansionRatio)),
    averageElapsedMs: average(okResults.map(result => result.elapsedMs)),
  },
  results,
}
const outDir = path.join(root, 'docs', 'optimization-eval', 'rounds')
await mkdir(outDir, { recursive: true })
const outPath = path.join(outDir, `${round}.json`)
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
console.log(`saved ${path.relative(root, outPath)}`)
console.log(JSON.stringify(report.summary))
