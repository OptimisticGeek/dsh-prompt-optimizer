#!/usr/bin/env node
/** Legacy routing-only probe kept for historical comparison; its old cases do not describe the current five-scene system. */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'docs', 'optimization-eval', 'layered-redesign')
const baseline = await import(pathToFileURL(path.join(dir, 'baseline-prompt.mjs')).href)
const current = await import(pathToFileURL(path.join(root, 'src', 'shared', 'prompt.js')).href)
const cases = JSON.parse(await readFile(path.join(dir, 'cases.json'), 'utf8'))
const boundaryCases = JSON.parse(await readFile(path.join(dir, 'routing-boundary-cases.json'), 'utf8'))
const routingCases = [...cases.map(c => ({ id: c.id, sceneId: c.sceneId, input: c.input })), ...boundaryCases.map(c => ({ id: c.id, sceneId: c.expected, input: c.input }))]
const model = process.env.PROMPT_ROUTE_MODEL ?? 'deepseek-flash'
const apiBase = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, '')
async function loadApiKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY
  const home = process.env.DSH_HOME ?? path.join(os.homedir(), '.dsh')
  const text = await readFile(path.join(home, '.credentials.yaml'), 'utf8')
  const refs = text.split(/^refs:\s*$/m)[1] ?? ''
  const match = refs.match(/^\s*DEEPSEEK_API_KEY:\s*['"]?([^\s'"]+)['"]?\s*$/m)
  if (!match) throw new Error('DEEPSEEK_API_KEY unavailable')
  return match[1]
}
const key = await loadApiKey()
function baselineCatalog(groups) {
  return groups.map(g => `### ${g.label}（${g.id}）\n适用：${g.description}`).join('\n\n')
}
function currentCatalog(groups) {
  return groups.map(g => `### ${g.label}（${g.id}）\n触发条件：\n${g.triggers.map(x => '- ' + x).join('\n')}`).join('\n\n')
}
const groupsByVariant = { baseline: baseline.getBuiltinPromptGroups(), current: current.getBuiltinPromptGroups() }
const catalogs = { baseline: baselineCatalog(groupsByVariant.baseline), current: currentCatalog(groupsByVariant.current) }
function resolveScene(variant, raw) {
  const choice = String(raw ?? '').trim()
  const match = groupsByVariant[variant].find(g => g.id === choice || g.label === choice)
  return match?.id ?? choice
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function classify(variant, record) {
  const system = ['你是场景路由器。只根据下面的正向触发条件，判断用户原话主要应由哪个场景处理。','若同时符合多个场景，选主要目标、主要成品或主要操作最匹配的一个。','只输出 JSON：{"scene":"场景 id"}，不要解释。','', catalogs[variant]].join('\n')
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(apiBase + '/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: record.input }], max_tokens: 1024, temperature: 0, reasoning_effort: 'low', stream: false }), signal: AbortSignal.timeout(60000) })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const text = data?.choices?.[0]?.message?.content ?? ''
      const match = text.match(/\{[\s\S]*?\}/)
      const rawChoice = JSON.parse(match ? match[0] : text).scene
      const choice = resolveScene(variant, rawChoice)
      return { variant, caseId: record.id, expected: record.sceneId, predicted: choice, rawChoice, ok: choice === record.sceneId }
    } catch (error) { if (attempt === 4) return { variant, caseId: record.id, expected: record.sceneId, predicted: null, ok: false, error: String(error?.message ?? error) }; await sleep(1000 * attempt) }
  }
}
async function mapLimit(items, limit, worker) { const results = new Array(items.length); let cursor = 0; async function run() { while (cursor < items.length) { const i = cursor++; results[i] = await worker(items[i]) } } await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run)); return results }
const tasks = Object.keys(catalogs).flatMap(variant => routingCases.map(record => ({ variant, record })))
const results = await mapLimit(tasks, 4, ({ variant, record }) => classify(variant, record))
const scenes = ['general', 'office', 'dev', 'product', 'chat']
const summary = {}
for (const variant of Object.keys(catalogs)) {
  const rows = results.filter(r => r.variant === variant)
  const boundaryIds = new Set(boundaryCases.map(c => c.id))
  const boundary = rows.filter(r => boundaryIds.has(r.caseId))
  summary[variant] = { correct: rows.filter(r => r.ok).length, total: rows.length, accuracy: Number((rows.filter(r => r.ok).length / rows.length * 100).toFixed(1)), boundaryCorrect: boundary.filter(r => r.ok).length, boundaryTotal: boundary.length, byScene: Object.fromEntries(scenes.map(s => { const part = rows.filter(r => r.expected === s); return [s, { correct: part.filter(r => r.ok).length, total: part.length }] })) }
}
const report = { evaluatedAt: new Date().toISOString(), probe: 'routing-only classification from scene routing metadata, separate from production optimizer call', model, catalogs, summary, results }
await mkdir(path.join(dir, 'grades'), { recursive: true })
await writeFile(path.join(dir, 'routing-probe.json'), JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log(JSON.stringify(summary, null, 2))
for (const r of results.filter(r => !r.ok)) console.log('MISS', r.variant, r.caseId, 'expected=' + r.expected, 'predicted=' + r.predicted, r.error ?? '')
