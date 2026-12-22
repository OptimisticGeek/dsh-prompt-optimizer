/**
 * Explicit, budgeted test plans and a local-only executor.
 *
 * This module never chooses a prompt, picks cases, adds retries, opens another
 * iteration, or scores output quality. A caller supplies the complete plan and
 * a transport (a local fake in tests, or an HTTP adapter in the CLI). Every
 * actual request is reserved first and recorded with wall-clock elapsedMs,
 * usage, finish reason, retry state and an evidence classification.
 */
import { createHash } from 'node:crypto'

export class TestPlanError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'TestPlanError'
    this.code = code
  }
}

export const DEFAULT_PROTOCOL_FIXTURE = Object.freeze({
  response: Object.freeze({
    model: 'local-fixture',
    choices: Object.freeze([Object.freeze({
      message: Object.freeze({ role: 'assistant', content: 'ok' }),
      finish_reason: 'stop',
    })]),
    usage: Object.freeze({ prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }),
  }),
})

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function sha256Hex(value) {
  return createHash('sha256').update(String(value), 'utf8').digest('hex')
}

/** Stable JSON used only for hashing the exact test requirements a user confirmed. */
export function stableStringify(value) {
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']'
  if (isPlainObject(value)) {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableStringify(value[key])).join(',') + '}'
  }
  return JSON.stringify(value)
}

function positiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0
}

function nonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== ''
}

export function profileMaxCalls(snapshot) {
  if (!isPlainObject(snapshot)
    || !positiveInteger(snapshot.casesMax)
    || !positiveInteger(snapshot.runsPerCase)
    || !positiveInteger(snapshot.maxIterations)) return NaN
  const total = snapshot.casesMax * snapshot.runsPerCase * snapshot.maxIterations
  return Number.isSafeInteger(total) ? total : NaN
}

function validateToolDeclarations(tools, label, errors) {
  if (tools === undefined) return
  if (!Array.isArray(tools)) {
    errors.push(`${label} must be an array`)
    return
  }
  tools.forEach((tool, index) => {
    const at = `${label}[${index}]`
    if (!isPlainObject(tool)) { errors.push(`${at} must be an object`); return }
    if (tool.type !== 'function') errors.push(`${at}.type must be "function"`)
    const fn = tool.function
    if (!isPlainObject(fn) || !nonEmptyString(fn.name)) {
      errors.push(`${at}.function.name is required`)
      return
    }
    if (fn.parameters !== undefined && !isPlainObject(fn.parameters)) errors.push(`${at}.function.parameters must be a JSON Schema object`)
  })
}

/** Validate the OpenAI-compatible shape of a response used for local parsing checks. */
export function parseModelResponse(payload) {
  if (!isPlainObject(payload)) throw new TestPlanError('PROTOCOL_ERROR', 'response must be a JSON object')
  if (!Array.isArray(payload.choices) || payload.choices.length === 0) throw new TestPlanError('PROTOCOL_ERROR', 'response.choices must be a non-empty array')
  const choice = payload.choices[0]
  if (!isPlainObject(choice)) throw new TestPlanError('PROTOCOL_ERROR', 'response.choices[0] must be an object')
  if (!isPlainObject(choice.message)) throw new TestPlanError('PROTOCOL_ERROR', 'response.choices[0].message must be an object')
  if (typeof choice.finish_reason !== 'string' || choice.finish_reason === '') throw new TestPlanError('PROTOCOL_ERROR', 'response.choices[0].finish_reason must be a non-empty string')
  const message = choice.message
  if (message.content !== undefined && message.content !== null && typeof message.content !== 'string') throw new TestPlanError('PROTOCOL_ERROR', 'response.choices[0].message.content must be a string or null')
  if (message.tool_calls !== undefined && !Array.isArray(message.tool_calls)) throw new TestPlanError('PROTOCOL_ERROR', 'response.choices[0].message.tool_calls must be an array')
  const content = typeof message.content === 'string' ? message.content : null
  const finishReason = choice.finish_reason
  const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : []
  return {
    content,
    finishReason,
    toolCalls,
    usage: isPlainObject(payload.usage) ? payload.usage : null,
    responseModel: typeof payload.model === 'string' ? payload.model : null,
    ok: finishReason === 'stop' && content !== null && content.trim() !== '' && toolCalls.length === 0,
  }
}

/**
 * Validate a local fixture, including tool history. Assistant messages that
 * carry tool_calls in a replayed history must include reasoning_content; those
 * fields are required by thinking/tool-call APIs and are easy to omit in a
 * hand-written test shell.
 */
export function validateProtocolFixture(fixture) {
  const errors = []
  if (!isPlainObject(fixture)) return ['protocolFixture must be an object']
  validateToolDeclarations(fixture.toolDeclarations, 'protocolFixture.toolDeclarations', errors)
  if (fixture.simulatedHistory !== undefined) {
    if (!Array.isArray(fixture.simulatedHistory)) {
      errors.push('protocolFixture.simulatedHistory must be an array')
    } else {
      const pendingToolCalls = new Set()
      fixture.simulatedHistory.forEach((message, index) => {
        const at = `protocolFixture.simulatedHistory[${index}]`
        if (!isPlainObject(message)) { errors.push(`${at} must be an object`); return }
        if (!['system', 'user', 'assistant', 'tool'].includes(message.role)) { errors.push(`${at}.role is not supported`); return }
        if (message.content !== undefined && message.content !== null && typeof message.content !== 'string') errors.push(`${at}.content must be a string or null`)
        if (message.role === 'tool') {
          if (!nonEmptyString(message.tool_call_id)) errors.push(`${at}.tool_call_id is required for a tool result`)
          else if (!pendingToolCalls.has(message.tool_call_id)) errors.push(`${at}.tool_call_id does not answer an earlier tool call`)
          else pendingToolCalls.delete(message.tool_call_id)
          if (typeof message.content !== 'string') errors.push(`${at}.content must be a string for a tool result`)
          return
        }
        if (message.role !== 'assistant') return
        const hasToolCalls = message.tool_calls !== undefined
        if (hasToolCalls && (!Array.isArray(message.tool_calls) || message.tool_calls.length === 0)) {
          errors.push(`${at}.tool_calls must be a non-empty array when present`)
          return
        }
        if (!hasToolCalls) return
        if (typeof message.reasoning_content !== 'string') errors.push(`${at}.reasoning_content is required when assistant history contains tool_calls`)
        message.tool_calls.forEach((call, callIndex) => {
          const callAt = `${at}.tool_calls[${callIndex}]`
          if (!isPlainObject(call) || !nonEmptyString(call.id)) { errors.push(`${callAt}.id is required`); return }
          if (call.type !== 'function') errors.push(`${callAt}.type must be "function"`)
          if (!isPlainObject(call.function) || !nonEmptyString(call.function.name)) errors.push(`${callAt}.function.name is required`)
          if (typeof call.function?.arguments !== 'string') errors.push(`${callAt}.function.arguments must be a JSON string`)
          else {
            try { JSON.parse(call.function.arguments) } catch { errors.push(`${callAt}.function.arguments must be valid JSON`) }
          }
          pendingToolCalls.add(call.id)
        })
      })
      if (pendingToolCalls.size > 0) errors.push(`protocolFixture.simulatedHistory leaves tool_calls without tool results: ${[...pendingToolCalls].join(', ')}`)
    }
  }
  if (fixture.response === undefined) errors.push('protocolFixture.response is required')
  else {
    try { parseModelResponse(fixture.response) } catch (error) { errors.push(error.message) }
  }
  return errors
}

export function validateTestPlan(plan) {
  const errors = []
  if (!isPlainObject(plan)) return ['plan must be a JSON object']
  if (!nonEmptyString(plan.planId)) errors.push('planId must be a non-empty string')
  if (!nonEmptyString(plan.objectiveSummary)) errors.push('objectiveSummary must be a non-empty string')
  const snapshot = plan.profileSnapshot
  const maximum = profileMaxCalls(snapshot)
  if (!Number.isSafeInteger(maximum)) errors.push('profileSnapshot must contain positive integer casesMax, runsPerCase and maxIterations with a safe product')
  if (!Array.isArray(plan.cases) || plan.cases.length === 0) {
    errors.push('cases must be a non-empty array')
  } else {
    if (Number.isSafeInteger(maximum) && plan.cases.length > snapshot.casesMax) errors.push(`cases count ${plan.cases.length} exceeds profileSnapshot.casesMax ${snapshot.casesMax}`)
    const ids = new Set()
    plan.cases.forEach((item, index) => {
      if (!isPlainObject(item)) { errors.push(`cases[${index}] must be an object`); return }
      if (!nonEmptyString(item.id)) errors.push(`cases[${index}].id is required`)
      else if (ids.has(item.id)) errors.push(`cases[${index}].id duplicates ${JSON.stringify(item.id)}`)
      else ids.add(item.id)
      if (!nonEmptyString(item.input)) errors.push(`cases[${index}].input must be a non-empty string`)
    })
  }
  const model = plan.model
  if (!isPlainObject(model)) {
    errors.push('model must be an object')
  } else {
    if (!nonEmptyString(model.provider)) errors.push('model.provider must be a non-empty string')
    if (!nonEmptyString(model.model)) errors.push('model.model must be a non-empty string')
    if (typeof model.temperature !== 'number' || !Number.isFinite(model.temperature)) errors.push('model.temperature must be a finite number')
    if (!positiveInteger(model.maxTokens)) errors.push('model.maxTokens must be a positive integer')
    if (model.reasoningEffort !== undefined && model.reasoningEffort !== null && !nonEmptyString(model.reasoningEffort)) errors.push('model.reasoningEffort must be a non-empty string when present')
  }
  const iterations = plan.iterations ?? 1
  if (!positiveInteger(iterations)) errors.push('iterations must be a positive integer')
  else if (isPlainObject(snapshot) && positiveInteger(snapshot.maxIterations) && iterations > snapshot.maxIterations) errors.push(`iterations ${iterations} exceeds profileSnapshot.maxIterations ${snapshot.maxIterations}`)
  if (plan.runsPerCase !== undefined) {
    if (!positiveInteger(plan.runsPerCase)) errors.push('runsPerCase must be a positive integer when present')
    else if (isPlainObject(snapshot) && positiveInteger(snapshot.runsPerCase) && plan.runsPerCase !== snapshot.runsPerCase) errors.push(`runsPerCase ${plan.runsPerCase} must match profileSnapshot.runsPerCase ${snapshot.runsPerCase}`)
  }
  const retryLimit = plan.retryLimit ?? 0
  if (!nonNegativeInteger(retryLimit)) errors.push('retryLimit must be a non-negative integer')
  if (Array.isArray(plan.cases) && plan.cases.length > 0 && isPlainObject(snapshot) && positiveInteger(snapshot.runsPerCase) && positiveInteger(iterations) && nonNegativeInteger(retryLimit) && Number.isSafeInteger(maximum)) {
    const runs = plan.runsPerCase ?? snapshot.runsPerCase
    const baseCalls = plan.cases.length * runs * iterations
    const expectedMaxCalls = baseCalls * (1 + retryLimit)
    if (!Number.isSafeInteger(expectedMaxCalls) || expectedMaxCalls > maximum) errors.push(`worst-case calls ${expectedMaxCalls} exceed profile maximum ${maximum}`)
    if (!positiveInteger(plan.maxCalls)) errors.push('maxCalls must be a positive integer')
    else if (plan.maxCalls !== expectedMaxCalls) errors.push(`maxCalls ${plan.maxCalls} must equal cases × runsPerCase × iterations × (1 + retryLimit) = ${expectedMaxCalls}`)
  }
  if (plan.systemPrompt !== undefined && typeof plan.systemPrompt !== 'string') errors.push('systemPrompt must be a string when present')
  validateToolDeclarations(plan.tools, 'tools', errors)
  if (plan.protocolFixture !== undefined) errors.push(...validateProtocolFixture(plan.protocolFixture).map(error => error.replace(/^protocolFixture/, 'plan.protocolFixture')))
  return errors
}

export function buildCaseRequest(plan, caseRecord) {
  const system = nonEmptyString(plan.systemPrompt)
    ? plan.systemPrompt
    : isPlainObject(plan.candidate) && nonEmptyString(plan.candidate.content) ? plan.candidate.content : null
  const messages = []
  if (system !== null) messages.push({ role: 'system', content: system })
  messages.push({ role: 'user', content: caseRecord.input })
  const body = {
    model: plan.model.model,
    messages,
    max_tokens: plan.model.maxTokens,
    temperature: plan.model.temperature,
    stream: false,
  }
  if (nonEmptyString(plan.model.reasoningEffort)) body.reasoning_effort = plan.model.reasoningEffort
  if (Array.isArray(plan.tools) && plan.tools.length > 0) body.tools = plan.tools
  if (plan.toolChoice !== undefined) body.tool_choice = plan.toolChoice
  return body
}

/** Local request/protocol check. No transport is called here. */
export function validatePlanProtocol(plan, fixture = plan?.protocolFixture ?? DEFAULT_PROTOCOL_FIXTURE) {
  const errors = []
  if (!isPlainObject(plan)) return ['plan must be a JSON object']
  try {
    const request = buildCaseRequest(plan, plan.cases[0])
    if (!isPlainObject(request)) errors.push('request builder did not return an object')
    if (request.model !== plan.model?.model) errors.push('request.model does not match plan.model.model')
    if (!Array.isArray(request.messages) || request.messages.length === 0) errors.push('request.messages must not be empty')
    else if (request.messages.at(-1)?.role !== 'user' || !nonEmptyString(request.messages.at(-1)?.content)) errors.push('request must end with a non-empty user message')
    if (request.stream !== false) errors.push('request.stream must be false')
    if (request.max_tokens !== plan.model?.maxTokens) errors.push('request.max_tokens does not match plan.model.maxTokens')
    if (Array.isArray(request.tools)) validateToolDeclarations(request.tools, 'request.tools', errors)
    const history = fixture?.simulatedHistory
    if (Array.isArray(history) && history.some(message => message?.role === 'assistant' && Array.isArray(message.tool_calls) && message.tool_calls.length > 0)) {
      if (!Array.isArray(request.tools) || request.tools.length === 0) {
        // A replay fixture with tool history is only meaningful when the plan also declares tools.
        if (!Array.isArray(fixture.toolDeclarations) || fixture.toolDeclarations.length === 0) errors.push('tool history fixture requires tool declarations in the request or fixture')
      }
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error))
  }
  errors.push(...validateProtocolFixture(fixture).map(error => error.replace(/^protocolFixture/, 'protocolFixture')))
  return [...new Set(errors)]
}

function numericToken(usage, ...keys) {
  if (!isPlainObject(usage)) return null
  for (const key of keys) {
    const value = usage[key]
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  }
  return null
}

export function normalizeUsage(usage) {
  const inputTokens = numericToken(usage, 'inputTokens', 'input_tokens', 'prompt_tokens')
  const outputTokens = numericToken(usage, 'outputTokens', 'output_tokens', 'completion_tokens')
  const totalTokens = numericToken(usage, 'totalTokens', 'total_tokens') ?? (inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null)
  return { inputTokens, outputTokens, totalTokens }
}

function sumUsage(results) {
  const totals = { inputTokens: 0, outputTokens: 0, totalTokens: 0 }
  for (const result of results) {
    const usage = normalizeUsage(result.usage)
    if (usage.inputTokens !== null) totals.inputTokens += usage.inputTokens
    if (usage.outputTokens !== null) totals.outputTokens += usage.outputTokens
    if (usage.totalTokens !== null) totals.totalTokens += usage.totalTokens
  }
  return totals
}

function median(sorted) {
  if (sorted.length === 0) return null
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function classifyTransportError(error) {
  const status = typeof error?.status === 'number' ? error.status : undefined
  const code = typeof error?.code === 'string' ? error.code : ''
  const message = String(error?.message ?? error ?? '')
  if (error?.name === 'TestPlanError' || error?.name === 'SyntaxError') return 'protocol'
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || ['ETIMEDOUT', 'TIMEOUT', 'ABORT_ERR'].includes(code) || status === 408 || status === 504 || /timeout|timed out|aborted/i.test(message)) return 'timeout'
  if (typeof status === 'number') return 'provider_http'
  if (/^HTTP \d{3}\b/.test(message)) return 'provider_http'
  if (/protocol|JSON/i.test(message)) return 'protocol'
  return 'transport'
}

function errorText(error) {
  return String(error?.message ?? error ?? 'unknown error').slice(0, 500)
}

export function summarizeTestResults(results) {
  const elapsed = results.map(result => result.elapsedMs).filter(value => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b)
  const valid = results.filter(result => result.outcome === 'valid_candidate')
  const infrastructure = results.filter(result => result.outcome === 'infrastructure_failure')
  return {
    attemptedDispatches: results.length,
    validCandidateRuns: valid.length,
    infrastructureFailures: infrastructure.length,
    retries: results.filter(result => result.isRetry === true).length,
    timeouts: results.filter(result => result.failureCategory === 'timeout').length,
    failedRequests: infrastructure.length,
    outputChars: valid.reduce((total, result) => total + (typeof result.content === 'string' ? result.content.length : 0), 0),
    tokens: sumUsage(results),
    timing: {
      sampleCount: elapsed.length,
      minMs: elapsed.length > 0 ? elapsed[0] : null,
      maxMs: elapsed.length > 0 ? elapsed.at(-1) : null,
      medianMs: median(elapsed),
      p95Ms: elapsed.length >= 20 ? elapsed[Math.ceil(0.95 * elapsed.length) - 1] : null,
      p95Note: elapsed.length >= 20 ? null : `样本不足（${elapsed.length}<20），不估算 P95`,
    },
    notes: [
      '耗时是每次实际调用的端到端墙钟时间；小样本不估算 P95。',
      '只描述本次运行观察；未设置速度硬阈值、质量分或权重。',
    ],
  }
}

function cloneJson(value) {
  try { return JSON.parse(JSON.stringify(value)) } catch { return null }
}

/**
 * Execute one explicitly supplied plan. `transport({request,...})` must return
 * an OpenAI-compatible response object or throw. With `workflow` + `sessionId`,
 * every attempt also reserves budget through the workflow before dispatch.
 */
export async function runTestPlan(plan, options = {}) {
  const { transport, now = () => Date.now(), workflow, sessionId, signal } = options
  const startedAt = new Date().toISOString()
  const planErrors = validateTestPlan(plan)
  const protocolErrors = planErrors.length === 0 ? validatePlanProtocol(plan) : []
  const preflightErrors = [...planErrors, ...protocolErrors]
  if (preflightErrors.length === 0 && typeof transport !== 'function') preflightErrors.push('transport function is required')
  if (preflightErrors.length > 0) {
    return {
      status: 'preflight_failed',
      ok: false,
      planId: isPlainObject(plan) && typeof plan.planId === 'string' ? plan.planId : null,
      objectiveSummary: isPlainObject(plan) && typeof plan.objectiveSummary === 'string' ? plan.objectiveSummary : null,
      startedAt,
      generatedAt: new Date().toISOString(),
      planSnapshot: cloneJson(plan),
      preflight: { passed: false, errors: preflightErrors },
      stoppedReason: { code: 'PREFLIGHT_FAILED', message: '未通过预检，未分发任何模型请求。' },
      results: [],
      summary: summarizeTestResults([]),
    }
  }
  const runsPerCase = plan.runsPerCase ?? plan.profileSnapshot.runsPerCase
  const iterations = plan.iterations ?? 1
  const retryLimit = plan.retryLimit ?? 0
  const results = []
  let stoppedReason = null
  let used = 0
  let completed = false
  outer:
  for (let iteration = 1; iteration <= iterations; iteration += 1) {
    for (const caseRecord of plan.cases) {
      for (let runIndex = 1; runIndex <= runsPerCase; runIndex += 1) {
        let previousRunId = null
        for (let attemptIndex = 0; attemptIndex <= retryLimit; attemptIndex += 1) {
          if (signal?.aborted) {
            stoppedReason = { code: 'ABORTED', message: '运行已取消；取消前已发出的调用仍保留在结果中。' }
            break outer
          }
          if (used >= plan.maxCalls) {
            stoppedReason = { code: 'BUDGET_EXCEEDED', message: `已达到计划上限 ${plan.maxCalls} 次调用，拒绝继续。` }
            break outer
          }
          const isRetry = attemptIndex > 0
          let runId = `run-${results.length + 1}`
          if (workflow !== undefined) {
            if (typeof workflow.reserveRun !== 'function') {
              stoppedReason = { code: 'WORKFLOW_UNAVAILABLE', message: '工作流无法预占调用额度，停止。' }
              break outer
            }
            let reservation
            try {
              reservation = await workflow.reserveRun(sessionId, {
                caseId: caseRecord.id,
                planId: plan.planId,
                ...(isRetry && previousRunId !== null ? { retryOf: previousRunId } : {}),
              })
            } catch (error) {
              reservation = { ok: false, code: 'WORKFLOW_ERROR', message: errorText(error) }
            }
            if (!reservation?.ok) {
              stoppedReason = {
                code: reservation?.code ?? 'RESERVATION_REJECTED',
                message: reservation?.message ?? '工作流拒绝了调用预占。',
                ...(reservation?.nextStep !== undefined ? { nextStep: reservation.nextStep } : {}),
              }
              break outer
            }
            runId = reservation.runId
          }
          used += 1
          const request = buildCaseRequest(plan, caseRecord)
          const startedMs = now()
          const base = {
            runId,
            planId: plan.planId,
            objectiveSummary: plan.objectiveSummary,
            purpose: isRetry ? 'infrastructure_retry' : 'candidate_test',
            candidateVersion: plan.candidate?.version ?? null,
            candidateSha256: plan.candidate?.sha256 ?? (typeof plan.systemPrompt === 'string' ? sha256Hex(plan.systemPrompt) : null),
            model: {
              provider: plan.model.provider,
              model: plan.model.model,
              temperature: plan.model.temperature,
              maxTokens: plan.model.maxTokens,
              ...(plan.model.reasoningEffort !== undefined ? { reasoningEffort: plan.model.reasoningEffort } : {}),
            },
            iteration,
            caseId: caseRecord.id,
            runIndex,
            attempt: attemptIndex + 1,
            isRetry,
            retryOf: isRetry ? previousRunId : null,
            startedAt: new Date(startedMs).toISOString(),
            elapsedMs: 0,
            usage: null,
            finishReason: null,
            responseModel: null,
            outcome: null,
            failureCategory: null,
            countedAsCandidateEvidence: false,
            error: null,
            content: null,
          }
          let result
          try {
            const payload = await transport({
              request,
              plan,
              caseRecord,
              iteration,
              runIndex,
              attempt: attemptIndex + 1,
              isRetry,
              retryOf: previousRunId,
              signal,
            })
            const elapsedMs = Math.max(0, now() - startedMs)
            let parsed
            try {
              parsed = parseModelResponse(payload)
            } catch (error) {
              result = {
                ...base,
                elapsedMs,
                outcome: 'infrastructure_failure',
                failureCategory: 'protocol',
                error: errorText(error),
              }
              results.push(result)
              previousRunId = runId
              if (workflow?.recordRunResult) await workflow.recordRunResult(sessionId, { runId, outcome: result.outcome, elapsedMs: result.elapsedMs, usage: null, finishReason: null, error: result.error })
              continue
            }
            const elapsed = Number.isFinite(elapsedMs) ? elapsedMs : Math.max(0, now() - startedMs)
            if (parsed.ok) {
              result = {
                ...base,
                elapsedMs: elapsed,
                usage: parsed.usage,
                finishReason: parsed.finishReason,
                responseModel: parsed.responseModel,
                outcome: 'valid_candidate',
                countedAsCandidateEvidence: true,
                content: parsed.content,
              }
            } else {
              result = {
                ...base,
                elapsedMs: elapsed,
                usage: parsed.usage,
                finishReason: parsed.finishReason,
                responseModel: parsed.responseModel,
                outcome: 'infrastructure_failure',
                failureCategory: 'invalid_response',
                error: `response was not a usable final text (finish_reason=${parsed.finishReason}, content=${parsed.content === null ? 'null' : 'present'})`,
              }
            }
          } catch (error) {
            const elapsedMs = Math.max(0, now() - startedMs)
            result = {
              ...base,
              elapsedMs,
              outcome: 'infrastructure_failure',
              failureCategory: classifyTransportError(error),
              error: errorText(error),
            }
          }
          results.push(result)
          if (workflow?.recordRunResult) {
            await workflow.recordRunResult(sessionId, {
              runId,
              outcome: result.outcome,
              elapsedMs: result.elapsedMs,
              usage: result.usage,
              finishReason: result.finishReason,
              error: result.error,
            })
          }
          if (result.outcome === 'valid_candidate') { completed = true; break }
          previousRunId = runId
          if (attemptIndex === retryLimit) { completed = true; break }
        }
      }
    }
  }
  const status = stoppedReason !== null ? 'stopped' : 'completed'
  return {
    status,
    ok: status === 'completed',
    planId: plan.planId,
    objectiveSummary: plan.objectiveSummary,
    startedAt,
    generatedAt: new Date().toISOString(),
    planSnapshot: cloneJson(plan),
    preflight: { passed: true, errors: [] },
    stoppedReason,
    results,
    summary: summarizeTestResults(results),
  }
}
