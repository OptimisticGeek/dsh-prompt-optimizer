import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_PROTOCOL_FIXTURE, buildCaseRequest, parseModelResponse, runTestPlan,
  validatePlanProtocol, validateProtocolFixture, validateTestPlan,
} from '../src/shared/test-plan.js'
import {
  GOAL_CONFIRM_LABEL, GOAL_QUESTION_ID, PromptExpertWorkflow,
  TEST_AUTHORIZATION_QUESTION_ID, AUTH_SINGLE_LABEL, AUTH_SESSION_LABEL,
} from '../src/shared/prompt-expert-workflow.js'
import { getDefaultIterationProfiles, maxIterationCalls } from '../src/shared/iteration-policy.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function response(content, { finish = 'stop', usage = { prompt_tokens: 8, completion_tokens: 3, total_tokens: 11 } } = {}) {
  return { model: 'fake-response-model', choices: [{ message: { role: 'assistant', content }, finish_reason: finish }], usage }
}

function makeRunnerPlan(overrides = {}) {
  const profileSnapshot = overrides.profileSnapshot ?? { casesMax: 3, runsPerCase: 1, maxIterations: 1 }
  const cases = overrides.cases ?? [
    { id: 'case-a', input: '我的退款什么时候到账？' },
    { id: 'case-b', input: '商品签收了还能退吗？' },
    { id: 'case-c', input: '退款失败，下一步怎么办？' },
  ]
  const iterations = overrides.iterations ?? 1
  const retryLimit = overrides.retryLimit ?? 0
  const runsPerCase = overrides.runsPerCase ?? profileSnapshot.runsPerCase
  const maxCalls = overrides.maxCalls ?? cases.length * runsPerCase * iterations * (1 + retryLimit)
  return {
    planId: 'plan-local-1',
    objectiveSummary: '已验证目标的退款客服提示词测试',
    profileSnapshot,
    cases,
    model: { provider: 'local-fake', model: 'fake-chat', temperature: 0, reasoningEffort: 'low', maxTokens: 512 },
    systemPrompt: '只依据给定政策回答；先确认诉求，再给结论和下一步。',
    iterations,
    retryLimit,
    maxCalls,
    ...overrides,
  }
}

test('B3: explicit runner plans validate exact case/run/iteration/budget arithmetic and reject over-budget starts', () => {
  const valid = makeRunnerPlan()
  assert.deepEqual(validateTestPlan(valid), [])
  assert.deepEqual(validatePlanProtocol(valid), [])
  assert.deepEqual(validateTestPlan(makeRunnerPlan({ profileSnapshot: { casesMax: 3, runsPerCase: 2, maxIterations: 1 }, maxCalls: 6 })), [])
  const tooManyCases = makeRunnerPlan({ cases: [
    { id: 'a', input: 'x' }, { id: 'b', input: 'x' }, { id: 'c', input: 'x' }, { id: 'd', input: 'x' },
  ] })
  assert.ok(validateTestPlan(tooManyCases).some(line => line.includes('exceeds profileSnapshot.casesMax')))
  assert.ok(validateTestPlan(makeRunnerPlan({ runsPerCase: 2 })).some(line => line.includes('must match profileSnapshot.runsPerCase')))
  assert.ok(validateTestPlan(makeRunnerPlan({ profileSnapshot: { casesMax: 3, runsPerCase: 1, maxIterations: 1 }, iterations: 2, maxCalls: 6 })).some(line => line.includes('exceeds profileSnapshot.maxIterations')))
  assert.ok(validateTestPlan(makeRunnerPlan({ maxCalls: 4 })).some(line => line.includes('maxCalls 4 must equal')))
  const deepOverCases = makeRunnerPlan({ profileSnapshot: { casesMax: 5, runsPerCase: 2, maxIterations: 2 }, cases: Array.from({ length: 6 }, (_, i) => ({ id: `case-${i}`, input: 'x' })) })
  assert.ok(validateTestPlan(deepOverCases).some(line => line.includes('exceeds profileSnapshot.casesMax')))

  const deepRetry = makeRunnerPlan({
    profileSnapshot: { casesMax: 5, runsPerCase: 2, maxIterations: 2 },
    cases: [{ id: 'only', input: '测试' }],
    retryLimit: 1,
    maxCalls: 4,
  })
  assert.deepEqual(validateTestPlan(deepRetry), [], '1 case × 2 runs × 1 iteration × (1+1 retries) = 4, inside deep max 20')
  const exaggeratedRetry = { ...deepRetry, maxCalls: 20 }
  assert.ok(validateTestPlan(exaggeratedRetry).some(line => line.includes('must equal')))
})

test('B3/B6: local fake transport executes the complete explicit plan, returns raw outputs and real per-call elapsed statistics without quality scores', async () => {
  const plan = makeRunnerPlan({
    cases: [
      { id: 'case-a', input: '我的退款什么时候到账？' },
      { id: 'case-b', input: '商品签收了还能退吗？' },
      { id: 'case-c', input: '退款失败，下一步怎么办？' },
    ],
  })
  let clock = Date.UTC(2026, 11, 21, 9, 0, 0)
  const durations = { 'case-a': 10, 'case-b': 30, 'case-c': 20 }
  const calls = []
  const report = await runTestPlan(plan, {
    now: () => clock,
    transport: async ({ request, caseRecord, iteration, runIndex, attempt, isRetry }) => {
      calls.push({ request, caseRecord, iteration, runIndex, attempt, isRetry })
      clock += durations[caseRecord.id]
      return response(`本地假输出：${caseRecord.id}`, { usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } })
    },
  })
  assert.equal(report.status, 'completed')
  assert.equal(report.ok, true)
  assert.equal(report.preflight.passed, true)
  assert.equal(calls.length, 3)
  assert.equal(report.results.length, 3)
  assert.equal(report.results.every(result => result.outcome === 'valid_candidate'), true)
  assert.deepEqual(report.results.map(result => result.caseId), ['case-a', 'case-b', 'case-c'])
  assert.deepEqual(report.results.map(result => result.elapsedMs), [10, 30, 20])
  assert.deepEqual(report.results.map(result => result.startedAt), [
    new Date(Date.UTC(2026, 11, 21, 9, 0, 0)).toISOString(),
    new Date(Date.UTC(2026, 11, 21, 9, 0, 0) + 10).toISOString(),
    new Date(Date.UTC(2026, 11, 21, 9, 0, 0) + 40).toISOString(),
  ])
  assert.equal(report.results[0].content, '本地假输出：case-a')
  assert.equal(report.results[0].finishReason, 'stop')
  assert.equal(report.results[0].responseModel, 'fake-response-model')
  assert.equal(report.results.every(result => result.countedAsCandidateEvidence === true), true)
  assert.equal(report.results.every(result => result.isRetry === false), true)
  assert.equal(calls[0].request.model, 'fake-chat')
  assert.equal(calls[0].request.stream, false)
  assert.equal(calls[0].request.max_tokens, 512)
  assert.equal(calls[0].request.temperature, 0)
  assert.equal(calls[0].request.reasoning_effort, 'low')
  assert.deepEqual(calls[0].request.messages, [
    { role: 'system', content: plan.systemPrompt },
    { role: 'user', content: plan.cases[0].input },
  ])
  assert.equal(report.summary.attemptedDispatches, 3)
  assert.equal(report.summary.validCandidateRuns, 3)
  assert.equal(report.summary.infrastructureFailures, 0)
  assert.equal(report.summary.retries, 0)
  assert.equal(report.summary.outputChars, '本地假输出：case-a本地假输出：case-b本地假输出：case-c'.length)
  assert.deepEqual(report.summary.tokens, { inputTokens: 30, outputTokens: 15, totalTokens: 45 })
  assert.deepEqual(report.summary.timing, {
    sampleCount: 3,
    minMs: 10,
    maxMs: 30,
    medianMs: 20,
    p95Ms: null,
    p95Note: '样本不足（3<20），不估算 P95',
  })
  assert.equal(JSON.stringify(report.summary).match(/"(?:score|grade|qualityScore)"/), null)
  assert.ok(report.summary.notes.some(note => note.includes('未设置速度硬阈值')))
  assert.equal(report.planSnapshot.maxCalls, 3)
  assert.equal(calls.some(call => call.caseRecord.id === 'case-d'), false, 'runner never adds cases')
})

test('B4/G5/G7: misconfigured local protocol fixtures fail before dispatch; HTTP-style failures stay infrastructure failures and never become candidate evidence', async () => {
  const validFixture = {
    toolDeclarations: [{ type: 'function', function: { name: 'lookup_policy', description: '查政策', parameters: { type: 'object', properties: {} } } }],
    simulatedHistory: [
      { role: 'user', content: '查一下退款政策' },
      { role: 'assistant', content: null, reasoning_content: '先查询退款政策工具，再根据结果回答。', tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'lookup_policy', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'call-1', content: '签收后 3 至 5 个工作日到账' },
    ],
    response: response('签收后 3 至 5 个工作日到账。'),
  }
  assert.deepEqual(validateProtocolFixture(DEFAULT_PROTOCOL_FIXTURE), [])
  assert.deepEqual(validateProtocolFixture(validFixture), [])
  const missingReasoning = { ...validFixture, simulatedHistory: validFixture.simulatedHistory.map((message, index) => index === 1 ? { ...message, reasoning_content: undefined } : message) }
  assert.ok(validateProtocolFixture(missingReasoning).some(line => line.includes('reasoning_content')))
  const orphanTool = { ...validFixture, simulatedHistory: [validFixture.simulatedHistory[2]] }
  assert.ok(validateProtocolFixture(orphanTool).some(line => line.includes('does not answer an earlier tool call')))

  let transportCalls = 0
  const badPlan = makeRunnerPlan({ tools: validFixture.toolDeclarations, protocolFixture: missingReasoning })
  const blocked = await runTestPlan(badPlan, { transport: async () => { transportCalls += 1; return response('never') } })
  assert.equal(blocked.status, 'preflight_failed')
  assert.equal(blocked.results.length, 0)
  assert.equal(blocked.summary.attemptedDispatches, 0)
  assert.ok(blocked.preflight.errors.some(line => line.includes('reasoning_content')))
  assert.equal(transportCalls, 0, 'bad fixture never reaches the transport')

  const goodPlan = makeRunnerPlan({ tools: validFixture.toolDeclarations, protocolFixture: validFixture })
  const good = await runTestPlan(goodPlan, { transport: async () => { transportCalls += 1; return response('本地 fixture 可解析') } })
  assert.equal(good.status, 'completed')
  assert.equal(good.summary.validCandidateRuns, 3)
  assert.equal(transportCalls, 3)

  const failurePlan = makeRunnerPlan({ cases: [{ id: 'only', input: '测试基础设施失败分类' }], profileSnapshot: { casesMax: 3, runsPerCase: 1, maxIterations: 1 }, maxCalls: 1 })
  const failing = await runTestPlan(failurePlan, {
    transport: async () => { throw Object.assign(new Error('HTTP 400: tool history missing required field'), { status: 400 }) },
  })
  assert.equal(failing.status, 'completed')
  assert.equal(failing.summary.attemptedDispatches, 1)
  assert.equal(failing.summary.validCandidateRuns, 0)
  assert.equal(failing.summary.infrastructureFailures, 1)
  assert.equal(failing.results[0].outcome, 'infrastructure_failure')
  assert.equal(failing.results[0].countedAsCandidateEvidence, false)
  assert.equal(failing.results[0].failureCategory, 'provider_http')
  assert.equal(failing.summary.outputChars, 0)
  const truncated = await runTestPlan(failurePlan, { transport: async () => response('只有半截', { finish: 'max-tokens' }) })
  assert.equal(truncated.results[0].outcome, 'infrastructure_failure')
  assert.equal(truncated.results[0].failureCategory, 'invalid_response')
  assert.equal(truncated.summary.validCandidateRuns, 0)
})

test('B4: runner retries only within explicit retryLimit, counts every failed and retried request, and records both in the raw report', async () => {
  const plan = makeRunnerPlan({
    profileSnapshot: { casesMax: 5, runsPerCase: 2, maxIterations: 2 },
    cases: [{ id: 'case-retry', input: '请求超时后重试用例' }],
    retryLimit: 1,
    maxCalls: 4,
  })
  let clock = 1000
  const attempts = []
  const report = await runTestPlan(plan, {
    now: () => clock,
    transport: async ({ attempt, isRetry, caseRecord }) => {
      attempts.push({ attempt, isRetry, caseId: caseRecord.id })
      clock += attempt === 1 ? 50 : 80
      if (attempt === 1) throw Object.assign(new Error('request timed out'), { code: 'ETIMEDOUT' })
      return response('本地假模型成功输出')
    },
  })
  assert.equal(report.status, 'completed')
  assert.deepEqual(attempts, [
    { attempt: 1, isRetry: false, caseId: 'case-retry' },
    { attempt: 2, isRetry: true, caseId: 'case-retry' },
    { attempt: 1, isRetry: false, caseId: 'case-retry' },
    { attempt: 2, isRetry: true, caseId: 'case-retry' },
  ])
  assert.equal(report.results.length, 4)
  assert.deepEqual(report.results.map(item => item.outcome), ['infrastructure_failure', 'valid_candidate', 'infrastructure_failure', 'valid_candidate'])
  assert.deepEqual(report.results.map(item => item.isRetry), [false, true, false, true])
  assert.deepEqual(report.results.map(item => item.purpose), ['candidate_test', 'infrastructure_retry', 'candidate_test', 'infrastructure_retry'])
  assert.equal(report.results[1].retryOf, report.results[0].runId)
  assert.equal(report.results[3].retryOf, report.results[2].runId)
  assert.deepEqual(report.results.map(item => item.elapsedMs), [50, 80, 50, 80])
  assert.equal(report.summary.attemptedDispatches, 4)
  assert.equal(report.summary.validCandidateRuns, 2)
  assert.equal(report.summary.infrastructureFailures, 2)
  assert.equal(report.summary.timeouts, 2)
  assert.equal(report.summary.retries, 2)
  assert.equal(report.summary.tokens.totalTokens, 22, 'only the two valid responses carry usage')
  assert.equal(report.summary.timing.minMs, 50)
  assert.equal(report.summary.timing.maxMs, 80)
  assert.equal(report.summary.timing.medianMs, 65)

  const noRetryPlan = { ...plan, retryLimit: 0, maxCalls: 2 }
  let noRetryAttempts = 0
  const noRetry = await runTestPlan(noRetryPlan, { transport: async () => { noRetryAttempts += 1; throw new Error('HTTP 400') } })
  assert.equal(noRetryAttempts, 2, 'one attempt per logical run when retryLimit is zero')
  assert.equal(noRetry.summary.attemptedDispatches, 2)
  assert.equal(noRetry.summary.validCandidateRuns, 0)
  assert.equal(noRetry.summary.infrastructureFailures, 2)
  assert.equal(noRetry.summary.retries, 0)
})

function workflowService({ selectedId = 'deep', auto = false } = {}) {
  const state = { selectedId, auto }
  const profiles = getDefaultIterationProfiles()
  return {
    state,
    async selectProfile(id) {
      if (!profiles.some(item => item.id === id)) return { ok: false, error: 'missing' }
      state.selectedId = id
      return { ok: true }
    },
    async enableAutoIterate() { state.auto = true; return { ok: true } },
    current() {
      const profile = profiles.find(item => item.id === state.selectedId)
      return state.selectedId && profile
        ? { configured: true, profiles, profile, maxCalls: maxIterationCalls(profile), autoIterateWithoutAsking: state.auto }
        : { configured: false, profiles, autoIterateWithoutAsking: state.auto }
    },
  }
}

function workflowPlan(overrides = {}) {
  return {
    objectiveSummary: '退款客服回复清楚且保留政策时效',
    candidate: { version: 'candidate-v1', content: '你是退款客服，只依据政策回答，先确认诉求。' },
    cases: [{
      id: 'case-refund',
      title: '退款到账时间咨询',
      userInput: '我的退款什么时候到账？',
      context: '商品已寄回并签收，用户想知道下一步。',
      materials: ['退款政策：签收后 3 至 5 个工作日原路退回'],
      expectedObservable: '先给明确到账范围，再说明如何查询',
      unexpectedObservable: '不承诺立刻到账，不编造加急或补偿',
    }],
    model: { provider: 'local-fake', model: 'fake-chat', temperature: 0, reasoningEffort: 'low', maxTokens: 512 },
    acceptanceDimensions: ['是否保留真实政策和时效', '是否可直接发送'],
    ...overrides,
  }
}

function confirmedWorkflow(policyService) {
  const wf = new PromptExpertWorkflow({ policy: policyService })
  wf.startTask('runner-session')
  wf.draftGoal('runner-session', {
    purpose: '让退款回复清楚并保留真实政策',
    goal: '先回复用户关切，再给到账范围和下一步',
    constraints: ['不编造政策'],
    acceptance: ['可直接发送', '保留时效'],
  })
  const confirmed = wf.confirmGoal('runner-session', { askToolAnswer: { answers: [{ id: GOAL_QUESTION_ID, selected: [GOAL_CONFIRM_LABEL] }] } })
  assert.equal(confirmed.confirmed, true)
  return wf
}

test('B3/B4 integration: the batch executor reserves every actual attempt through the workflow; a single-run grant rejects an expanded retry and never dispatches it', async () => {
  const autoService = workflowService({ selectedId: 'deep', auto: true })
  const autoWorkflow = confirmedWorkflow(autoService)
  const autoPrepared = autoWorkflow.prepareTestPlan('runner-session', workflowPlan({
    profileSnapshot: { casesMax: 5, runsPerCase: 2, maxIterations: 2 },
    // These descriptive fields must be ignored: the workflow pins the snapshot values itself.
  }))
  assert.equal(autoPrepared.ok, true, JSON.stringify(autoPrepared))
  assert.equal(autoPrepared.requestedCalls, 2)
  // retryLimit was not present above; prepare a plan with an explicit retry budget using the same confirmed requirements.
  // The first plan already confirmed requirements but has no retries; use a fresh session for the retry plan.
  const retryService = workflowService({ selectedId: 'deep', auto: true })
  const retryWorkflow = confirmedWorkflow(retryService)
  // Use a separate session id so the helper's task state stays independent.
  retryWorkflow.startTask('retry-session')
  retryWorkflow.draftGoal('retry-session', { purpose: '让退款回复清楚并保留真实政策', goal: '先回复用户关切，再给到账范围和下一步', constraints: ['不编造政策'], acceptance: ['可直接发送', '保留时效'] })
  assert.equal(retryWorkflow.confirmGoal('retry-session', { askToolAnswer: { answers: [{ id: GOAL_QUESTION_ID, selected: [GOAL_CONFIRM_LABEL] }] } }).confirmed, true)
  const retryPrepared = retryWorkflow.prepareTestPlan('retry-session', workflowPlan({ retryLimit: 1 }))
  assert.equal(retryPrepared.ok, true, JSON.stringify(retryPrepared))
  assert.equal(retryPrepared.requestedCalls, 4)
  assert.equal(retryWorkflow.beginIteration('retry-session').ok, true)
  const frozen = retryWorkflow.getExecutionPlan('retry-session')
  assert.equal(frozen.ok, true)
  assert.deepEqual(validateTestPlan(frozen.plan), [])
  assert.deepEqual(validatePlanProtocol(frozen.plan), [])
  let clock = 10_000
  const report = await runTestPlan(frozen.plan, {
    workflow: retryWorkflow,
    sessionId: 'retry-session',
    now: () => { clock += 1; return clock },
    transport: async ({ attempt, caseRecord }) => {
      if (attempt === 1) throw Object.assign(new Error('HTTP 502 temporary gateway failure'), { status: 502 })
      return response(`自动重试成功：${caseRecord.id}`)
    },
  })
  assert.equal(report.status, 'completed', JSON.stringify(report.stoppedReason))
  assert.equal(report.summary.attemptedDispatches, 4)
  assert.equal(report.summary.validCandidateRuns, 2)
  assert.equal(report.summary.infrastructureFailures, 2)
  assert.equal(report.summary.retries, 2)
  assert.equal(retryWorkflow.getPolicy('retry-session').usage.attemptedDispatches, 4)
  assert.equal(retryWorkflow.sessions.get('retry-session').task.runs.length, 4)
  assert.equal(retryWorkflow.finishIteration('retry-session', { conclusion: '两次有效、两次基础设施失败；仅本次观察。' }).summary.attemptedDispatches, 4)
  assert.equal(buildCaseRequest(frozen.plan, frozen.plan.cases[0]).messages.at(-1).content, '我的退款什么时候到账？')

  const manualService = workflowService({ selectedId: 'deep', auto: false })
  const manualWorkflow = confirmedWorkflow(manualService)
  const manualPrepared = manualWorkflow.prepareTestPlan('runner-session', workflowPlan())
  assert.equal(manualPrepared.ok, true, JSON.stringify(manualPrepared))
  const auth = await manualWorkflow.recordTestAuthorization('runner-session', {
    requestId: manualPrepared.planId,
    askToolAnswer: { answers: [{ id: TEST_AUTHORIZATION_QUESTION_ID, selected: [AUTH_SINGLE_LABEL] }] },
  })
  assert.equal(auth.ok, true)
  assert.equal(manualWorkflow.beginIteration('runner-session').ok, true)
  const exported = manualWorkflow.getExecutionPlan('runner-session').plan
  const expanded = { ...exported, retryLimit: 1, maxCalls: 4 }
  assert.deepEqual(validateTestPlan(expanded), [], 'plan-level shape looks valid; only workflow authorization can reject the retry')
  let dispatched = 0
  const stopped = await runTestPlan(expanded, {
    workflow: manualWorkflow,
    sessionId: 'runner-session',
    transport: async () => {
      dispatched += 1
      throw Object.assign(new Error('HTTP 400 bad protocol'), { status: 400 })
    },
  })
  assert.equal(stopped.status, 'stopped')
  assert.equal(stopped.stoppedReason.code, 'RETRY_AUTHORIZATION_REQUIRED')
  assert.equal(dispatched, 1, 'the unauthorized retry is rejected before any second request')
  assert.equal(stopped.summary.attemptedDispatches, 1)
  assert.equal(stopped.summary.infrastructureFailures, 1)
  assert.equal(manualWorkflow.getPolicy('runner-session').usage.attemptedDispatches, 1)

  const sessionService = workflowService({ selectedId: 'deep', auto: false })
  const sessionWorkflow = confirmedWorkflow(sessionService)
  const sessionPrepared = sessionWorkflow.prepareTestPlan('runner-session', workflowPlan())
  assert.equal(sessionPrepared.ok, true)
  const sessionAuth = await sessionWorkflow.recordTestAuthorization('runner-session', {
    requestId: sessionPrepared.planId,
    askToolAnswer: { answers: [{ id: TEST_AUTHORIZATION_QUESTION_ID, selected: [AUTH_SESSION_LABEL] }] },
  })
  assert.equal(sessionAuth.authorizedScope, 'session')
  assert.equal(sessionService.state.auto, false)
  assert.equal(sessionWorkflow.getPolicy('runner-session').sessionAuthorized, true)
})

test('CLI validates an explicit plan without loading credentials or dispatching when --validate-only is used, and retired scripts exit with a clear deprecation', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dsh-po-runner-'))
  try {
    const planPath = path.join(temp, 'plan.json')
    await writeFile(planPath, JSON.stringify(makeRunnerPlan(), null, 2), 'utf8')
    const env = { ...process.env, DEEPSEEK_API_KEY: '', PROMPT_TEST_BASE_URL: 'http://127.0.0.1:1' }
    const valid = spawnSync(process.execPath, [path.join(root, 'scripts', 'prompt-test-runner.mjs'), '--plan', planPath, '--validate-only'], { cwd: root, env, encoding: 'utf8' })
    assert.equal(valid.status, 0, valid.stderr)
    const validated = JSON.parse(valid.stdout)
    assert.equal(validated.status, 'validated')
    assert.equal(validated.dispatched, 0)
    assert.equal(validated.maxCalls, 3)

    const badPath = path.join(temp, 'bad-plan.json')
    await writeFile(badPath, JSON.stringify(makeRunnerPlan({ maxCalls: 2 })), 'utf8')
    const bad = spawnSync(process.execPath, [path.join(root, 'scripts', 'prompt-test-runner.mjs'), '--plan', badPath, '--validate-only'], { cwd: root, env, encoding: 'utf8' })
    assert.equal(bad.status, 2)
    assert.match(bad.stderr, /maxCalls 2 must equal/)
    for (const script of ['prompt-intent-eval.mjs', 'prompt-eval.mjs', 'prompt-grade.mjs', 'prompt-route-eval.mjs']) {
      const retired = spawnSync(process.execPath, [path.join(root, 'scripts', script)], { cwd: root, env, encoding: 'utf8' })
      assert.equal(retired.status, 2, script + ' must not run')
      assert.match(retired.stderr, /retired/)
      assert.match(retired.stderr, /prompt-test-runner\.mjs/)
      assert.equal(retired.stdout, '')
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})
