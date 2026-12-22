#!/usr/bin/env node
/**
 * Explicit-plan executor for Prompt Expert candidate tests.
 *
 *   node scripts/prompt-test-runner.mjs --plan plan.json --validate-only
 *   node scripts/prompt-test-runner.mjs --plan plan.json --out report.json
 *
 * There is no default prompt, no default case set and no automatic extra
 * round. A real run requires an explicitly supplied plan and credentials; use
 * a local fixture/fake transport for training or CI. This script never edits
 * any prompt file and never publishes a result. As a standalone process it
 * accounts against the plan's own maxCalls; sharing a live in-memory workflow
 * ledger means calling runTestPlan(plan, { workflow, sessionId }) in the Host.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  runTestPlan, validatePlanProtocol, validateTestPlan,
} from '../src/shared/test-plan.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = new Map()
for (let index = 2; index < process.argv.length; index += 1) {
  const key = process.argv[index]
  if (!key.startsWith('--')) continue
  const next = process.argv[index + 1]
  argSet(key.slice(2), next === undefined || next.startsWith('--') ? true : process.argv[++index])
}
function argSet(key, value) { args.set(key, value) }

function printUsage() {
  console.error('Usage: node scripts/prompt-test-runner.mjs --plan <plan.json> [--validate-only] [--out <report.json>]')
  console.error('A real execution needs DEEPSEEK_API_KEY (or the DSH credential file) and optionally PROMPT_TEST_BASE_URL / PROMPT_TEST_TIMEOUT_MS.')
  console.error('No request is sent with --validate-only. This runner never selects cases, adds retries above plan.retryLimit or opens another iteration.')
}

if (args.get('help') === true) {
  printUsage()
  process.exit(0)
}
if (typeof args.get('plan') !== 'string') {
  printUsage()
  process.exit(2)
}

let plan
try {
  plan = JSON.parse(await readFile(path.resolve(process.cwd(), args.get('plan')), 'utf8'))
} catch (error) {
  console.error('Cannot read plan JSON: ' + String(error?.message ?? error))
  process.exit(2)
}

const planErrors = validateTestPlan(plan)
const errors = [...planErrors, ...(planErrors.length === 0 ? validatePlanProtocol(plan) : [])]
if (errors.length > 0) {
  console.error(JSON.stringify({ status: 'preflight_failed', errors }, null, 2))
  process.exit(2)
}

const validation = {
  status: 'validated',
  planId: plan.planId,
  objectiveSummary: plan.objectiveSummary,
  profileSnapshot: plan.profileSnapshot,
  cases: plan.cases.map(item => item.id),
  runsPerCase: plan.runsPerCase ?? plan.profileSnapshot.runsPerCase,
  iterations: plan.iterations ?? 1,
  retryLimit: plan.retryLimit ?? 0,
  maxCalls: plan.maxCalls,
  model: plan.model,
}
if (args.get('validate-only') === true) {
  console.log(JSON.stringify({ ...validation, dispatched: 0 }, null, 2))
  process.exit(0)
}

async function loadApiKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY
  const home = process.env.DSH_HOME ?? path.join(os.homedir(), '.dsh')
  const text = await readFile(path.join(home, '.credentials.yaml'), 'utf8')
  const refs = text.split(/^refs:\s*$/m)[1] ?? ''
  const match = refs.match(/^\s*DEEPSEEK_API_KEY:\s*['"]?([^\s'"]+)['"]?\s*$/m)
  if (!match) throw new Error('DEEPSEEK_API_KEY unavailable; sign in through DSH or set the environment variable for this explicit run')
  return match[1]
}

const apiBase = (process.env.PROMPT_TEST_BASE_URL ?? process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, '')
const timeoutMs = Number(process.env.PROMPT_TEST_TIMEOUT_MS ?? 180000)
if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
  console.error('PROMPT_TEST_TIMEOUT_MS must be a positive number')
  process.exit(2)
}
let apiKey
try { apiKey = await loadApiKey() } catch (error) {
  console.error(String(error?.message ?? error))
  process.exit(2)
}

async function fetchTransport({ request, signal }) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const combined = signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal])
  let response
  try {
    response = await fetch(apiBase + '/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: combined,
    })
  } catch (error) {
    const wrapped = new Error(timeoutSignal.aborted ? 'request timed out after ' + timeoutMs + 'ms' : 'network request failed: ' + String(error?.message ?? error))
    wrapped.code = timeoutSignal.aborted ? 'ETIMEDOUT' : (error?.code ?? 'NETWORK')
    throw wrapped
  }
  let payload = null
  try { payload = await response.json() } catch { /* reported below */ }
  if (!response.ok) {
    const detail = JSON.stringify(payload?.error ?? payload ?? {}).slice(0, 240)
    const error = new Error('HTTP ' + response.status + (detail !== '{}' ? ': ' + detail : ''))
    error.status = response.status
    throw error
  }
  if (payload === null) throw new SyntaxError('provider returned non-JSON response')
  return payload
}

const report = await runTestPlan(plan, { transport: fetchTransport })
const safeId = String(plan.planId).replace(/[^A-Za-z0-9._-]+/gu, '-').slice(0, 80) || 'plan'
const outPath = typeof args.get('out') === 'string'
  ? path.resolve(process.cwd(), args.get('out'))
  : path.join(root, 'prompt-runs', 'plan-reports', `${safeId}-${new Date().toISOString().replace(/[:.]/gu, '-')}.json`)
await mkdir(path.dirname(outPath), { recursive: true })
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log(JSON.stringify({
  status: report.status,
  planId: report.planId,
  report: outPath,
  summary: report.summary,
  ...(report.stoppedReason ? { stoppedReason: report.stoppedReason } : {}),
}, null, 2))
process.exit(report.status === 'completed' ? 0 : 1)
