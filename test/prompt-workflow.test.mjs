import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTH_ALWAYS_LABEL, AUTH_DECLINE_LABEL, AUTH_SESSION_LABEL, AUTH_SINGLE_LABEL,
  FINAL_CONFIRM_LABEL, FINAL_HOLD_LABEL, FINAL_CONFIRMATION_QUESTION_ID,
  GOAL_CONFIRM_LABEL, GOAL_QUESTION_ID, GOAL_REVISE_LABEL,
  PROFILE_QUESTION_ID, PROMPT_EXPERT_WORKFLOW_TOOL, PromptExpertWorkflow,
  RETRY_SINGLE_LABEL, RETRY_STOP_LABEL, TEST_AUTHORIZATION_QUESTION_ID,
  createPromptExpertWorkflowTool,
} from '../src/shared/prompt-expert-workflow.js'
import {
  PROMPT_EXPERT_POLICY_SERVICE, getDefaultIterationProfiles, maxIterationCalls,
} from '../src/shared/iteration-policy.js'
import { sha256Hex } from '../src/shared/test-plan.js'
import { apply as applyHost } from '../index.js'
import { apply as applyWorkflowPlugin, inject as workflowInject, name as workflowName } from '../presets/prompt-expert/workflow.js'

const BASE_TIME = Date.UTC(2026, 11, 21, 8, 0, 0)
const goalCard = {
  purpose: '让客服退款回复更清楚，减少用户反复追问',
  goal: '每条回复先给结论，再说明下一步，并完整保留承诺与时效',
  constraints: ['不编造退款政策', '不改变用户原意和承诺金额'],
  acceptance: ['用户能直接复制发送', '金额、条件和时限与材料一致'],
  assumptions: ['假设目标受众是中文售前提问用户'],
}

function answer(id, label) {
  return { answers: [{ id, selected: [label] }] }
}
function skipped(id) { return { answers: [{ id, selected: [] }] } }
function custom(id, value) { return { answers: [{ id, selected: [], custom: value }] } }

function makePolicy({ selectedId = '', autoIterateWithoutAsking = false, profiles = getDefaultIterationProfiles() } = {}) {
  const state = { selectedId, autoIterateWithoutAsking, profiles }
  const calls = { select: [], auto: 0 }
  const current = () => {
    const configured = state.selectedId !== '' && state.profiles.some(profile => profile.id === state.selectedId)
    const profile = state.profiles.find(item => item.id === state.selectedId)
    return configured
      ? { configured: true, profiles: state.profiles.map(item => ({ ...item })), profile: { ...profile }, maxCalls: maxIterationCalls(profile), autoIterateWithoutAsking: state.autoIterateWithoutAsking }
      : { configured: false, profiles: state.profiles.map(item => ({ ...item })), autoIterateWithoutAsking: state.autoIterateWithoutAsking }
  }
  const service = {
    current,
    async selectProfile(profileId) {
      calls.select.push(profileId)
      if (!state.profiles.some(profile => profile.id === profileId)) return { ok: false, error: '档位不存在' }
      state.selectedId = profileId
      return { ok: true }
    },
    async enableAutoIterate() {
      calls.auto += 1
      state.autoIterateWithoutAsking = true
      return { ok: true }
    },
  }
  return { state, calls, service }
}

function makeWorkflow({ selectedId = 'fast', auto = false, profiles } = {}) {
  const policy = makePolicy({ selectedId, autoIterateWithoutAsking: auto, profiles })
  let tick = 0
  const now = () => new Date(BASE_TIME + (tick++) * 1000)
  return { wf: new PromptExpertWorkflow({ policy: policy.service, now }), policy }
}

function confirmGoal(wf, sessionId = 's1', card = goalCard) {
  const drafted = wf.draftGoal(sessionId, card)
  assert.equal(drafted.ok, true, JSON.stringify(drafted))
  const confirmed = wf.confirmGoal(sessionId, { askToolAnswer: answer(GOAL_QUESTION_ID, GOAL_CONFIRM_LABEL) })
  assert.equal(confirmed.ok, true, JSON.stringify(confirmed))
  assert.equal(confirmed.confirmed, true)
  return confirmed
}

function selectFirstProfile(wf, sessionId = 's1', profileId = 'fast') {
  const policy = wf.getPolicy(sessionId)
  const label = policy.nextStep.askUserQuestion.questions[0].options.find(option => option.label.includes(profileId === 'fast' ? '轻量快筛' : profileId === 'standard' ? '标准双跑' : '深度评测'))
  assert.ok(label, 'canonical profile option exists')
  return wf.selectProfile(sessionId, { profileId, askToolAnswer: answer(PROFILE_QUESTION_ID, label.label) })
}

function makeCase(index = 1, overrides = {}) {
  return {
    id: `case-${index}`,
    title: `退款时效咨询 ${index}`,
    userInput: `客户问：我的退款第 ${index} 次还没到账，是不是不退了？`,
    context: '用户购买的是七天无理由商品，已寄回并签收，想确认下一步。',
    materials: [`退款申请截图-${index}.png`, '退款政策：签收后 3 至 5 个工作日原路退回'],
    expectedObservable: '先给明确的到账范围，再说明如何查询，保留 3 至 5 个工作日的时限',
    unexpectedObservable: '不承诺立刻到账，不编造加急通道或额外补偿',
    ...overrides,
  }
}

function makePlan(overrides = {}) {
  const content = overrides.content ?? '你是退款客服。先确认用户诉求，再依据已有政策回答；不确定时说明会核实。'
  return {
    objectiveSummary: '让退款客服回复清楚、可直接发送，保留真实政策与时效',
    candidate: { version: 'candidate-v1', content },
    cases: [makeCase(1)],
    model: { provider: 'local-fake', model: 'fake-model', temperature: 0, reasoningEffort: 'low', maxTokens: 512 },
    acceptanceDimensions: ['是否先给结论', '是否保留政策金额与时效', '是否可直接发送'],
    ...overrides,
  }
}

function prepareManual(wf, sessionId = 's1', plan = makePlan()) {
  const prepared = wf.prepareTestPlan(sessionId, plan)
  assert.equal(prepared.ok, true, JSON.stringify(prepared))
  assert.equal(prepared.authorization.required, true)
  return prepared
}

test('A/E: goal confirmation is an absolute gate, generated via ask-user options, and never inferred from skip, failure or DND', () => {
  const { wf } = makeWorkflow({ selectedId: 'fast', auto: true })
  const started = wf.startTask('s1')
  assert.equal(started.ok, true)
  const before = wf.beginIteration('s1')
  assert.equal(before.ok, false)
  assert.equal(before.code, 'GOAL_NOT_CONFIRMED')
  assert.equal(wf.prepareTestPlan('s1', makePlan()).code, 'GOAL_NOT_CONFIRMED')

  const invalid = wf.draftGoal('s1', { purpose: 'p', goal: 'g', constraints: '', acceptance: [], assumptions: ['未标记的猜测'] })
  assert.equal(invalid.ok, false)
  assert.equal(invalid.code, 'INVALID_GOAL_CARD')

  const drafted = wf.draftGoal('s1', goalCard)
  assert.equal(drafted.ok, true)
  const question = drafted.askUserQuestion.questions[0]
  assert.equal(question.id, GOAL_QUESTION_ID)
  assert.match(question.options[0].label, /Recommended/)
  assert.equal(question.options[0].label.startsWith(GOAL_CONFIRM_LABEL), true, 'recommended affirmative option is first')
  assert.equal(new Set(question.options.map(option => option.label)).size, 3)
  assert.ok(question.options.every(option => typeof option.description === 'string' && option.description.length > 0))
  assert.ok(drafted.goalText.includes(goalCard.purpose) && drafted.goalText.includes(goalCard.goal))
  assert.ok(drafted.goalText.includes('假设'))

  for (const bad of [skipped(GOAL_QUESTION_ID), custom(GOAL_QUESTION_ID, '应该可以吧'), { error: 'tool failed' }, { answers: [{ id: 'wrong', selected: [GOAL_CONFIRM_LABEL] }] }]) {
    const result = wf.confirmGoal('s1', { askToolAnswer: bad })
    assert.equal(result.ok, false)
    assert.equal(result.code, 'CONSENT_NOT_EXPLICIT')
    assert.equal(wf.getPolicy('s1').state.goalConfirmed, false)
  }
  wf.draftGoal('s1', goalCard)
  const revised = wf.confirmGoal('s1', { askToolAnswer: answer(GOAL_QUESTION_ID, GOAL_REVISE_LABEL) })
  assert.equal(revised.confirmed, false)
  assert.equal(wf.getPolicy('s1').state.goalConfirmed, false)

  const confirmed = confirmGoal(wf)
  const stored = confirmed.goal
  assert.equal(stored.purpose, goalCard.purpose)
  assert.equal(stored.goal, goalCard.goal)
  assert.deepEqual(stored.constraints, goalCard.constraints)
  assert.deepEqual(stored.acceptance, goalCard.acceptance)
  assert.deepEqual(stored.assumptions, goalCard.assumptions)
  assert.equal(stored.confirmation.summary.includes('明确肯定'), true)
  assert.equal(Number.isNaN(Date.parse(stored.confirmedAt)), false)
  const policy = wf.getPolicy('s1')
  assert.equal(policy.autoIterateWithoutAsking, true, 'DND is on yet did not bypass goal confirmation')
  assert.equal(policy.state.goalConfirmed, true)
  assert.equal(policy.nextStep.askUserQuestion, undefined, 'configured profile is adopted directly, not re-asked')
})

test('D1/D2: an unset profile is chosen only through canonical ask-user options and persisted; an already set profile is adopted without another question', async () => {
  const { wf, policy } = makeWorkflow({ selectedId: '' })
  assert.equal(wf.startTask('s1').ok, true)
  confirmGoal(wf)
  const before = wf.getPolicy('s1')
  assert.equal(before.configured, false)
  assert.equal(before.profileSnapshot, null)
  assert.equal(before.nextStep.action, 'select_profile')
  const question = before.nextStep.askUserQuestion.questions[0]
  assert.equal(question.id, PROFILE_QUESTION_ID)
  assert.equal(question.options[0].label.startsWith('轻量快筛'), true)
  assert.match(question.options[0].label, /Recommended/)
  assert.deepEqual(question.options.map(option => option.label.replace(/\s*\(Recommended\)$/u, '').split('：')[0]), ['轻量快筛', '标准双跑', '深度评测'])
  assert.equal(before.nextStep.askUserQuestion.questions[0].options.every(option => /最多 \d+ 次调用/.test(option.label)), true)

  const noAnswer = await wf.selectProfile('s1', {})
  assert.equal(noAnswer.ok, false)
  assert.equal(policy.calls.select.length, 0)
  const forged = await wf.selectProfile('s1', { askToolAnswer: answer(PROFILE_QUESTION_ID, '随便选一个') })
  assert.equal(forged.ok, false)
  assert.equal(policy.calls.select.length, 0)
  const mismatch = await wf.selectProfile('s1', { profileId: 'standard', askToolAnswer: answer(PROFILE_QUESTION_ID, question.options[0].label) })
  assert.equal(mismatch.ok, false)
  assert.equal(mismatch.code, 'PROFILE_SELECTION_MISMATCH')
  assert.equal(policy.calls.select.length, 0)

  const selected = await wf.selectProfile('s1', { askToolAnswer: answer(PROFILE_QUESTION_ID, question.options[0].label) })
  assert.equal(selected.ok, true)
  assert.deepEqual(policy.calls.select, ['fast'])
  assert.equal(policy.state.selectedId, 'fast')
  assert.equal(wf.getPolicy('s1').profileSnapshot.casesMax, 3)
  assert.equal(wf.getPolicy('s1').maxCalls, 3)
  assert.equal(wf.getPolicy('s1').nextStep.askUserQuestion, undefined)

  const second = makeWorkflow({ selectedId: 'standard' })
  second.wf.startTask('s2')
  confirmGoal(second.wf, 's2')
  const direct = second.wf.getPolicy('s2')
  assert.equal(direct.profileSnapshot.id, 'standard')
  assert.equal(direct.maxCalls, 6)
  assert.equal(direct.nextStep.action !== 'select_profile', true)
  assert.equal(second.policy.calls.select.length, 0)
  const adopted = await second.wf.selectProfile('s2', {})
  assert.equal(adopted.ok, true)
  assert.equal(adopted.alreadyConfigured, true)
  assert.equal(second.policy.calls.select.length, 0)
})

test('A3/D3: without DND or session authorization the generated test sheet is required; refusal, skip and forged labels cause zero reservations', async () => {
  const { wf } = makeWorkflow({ selectedId: 'fast' })
  assert.equal(wf.startTask('s1').ok, true)
  confirmGoal(wf)
  const req = wf.updateRequirements('s1', { operations: [{ op: 'add', source: '用户确认的目标', statement: '先给结论再说明下一步', scope: '人格', candidateEvidence: '人格第 4 行' }] })
  assert.equal(req.ok, true)
  const prepared = prepareManual(wf)
  const question = prepared.askUserQuestion.questions[0]
  assert.equal(question.id, TEST_AUTHORIZATION_QUESTION_ID)
  assert.equal(question.options[0].label, AUTH_SINGLE_LABEL + ' (Recommended)')
  assert.deepEqual(question.options.map(option => option.label.replace(/\s*\(Recommended\)$/u, '')), [AUTH_SINGLE_LABEL, AUTH_SESSION_LABEL, AUTH_ALWAYS_LABEL, AUTH_DECLINE_LABEL])
  assert.equal(new Set(question.options.map(option => option.description)).size, 4)
  assert.equal(prepared.budgetSummary, '3 个代表用例 × 每例 1 轮 × 最多 1 次迭代 = 最多 3 次调用；此前已用 0 次；本次申请新增最多 1 次')
  assert.equal(prepared.requestedCalls, 1)
  assert.equal(prepared.confirmationCard.caseCount, 1)
  assert.equal(prepared.confirmationCard.scenarios[0].title, '退款时效咨询 1')
  assert.deepEqual(prepared.confirmationCard.scenarios[0].materials, makeCase(1).materials)
  assert.ok(prepared.userTexts.scenarioExplanations[0].includes('用户原话：' + makeCase(1).userInput))
  assert.ok(prepared.userTexts.scenarioExplanations[0].includes('不应出现的行为：'))
  assert.equal(question.question.includes('case-1'), false, 'technical ids stay in raw data, not the user-facing question subject')
  assert.ok(question.question.includes(prepared.budgetSummary), 'question quotes the program-generated budget verbatim')
  assert.equal(question.question.includes('测试确认单'), true)

  const blocked = wf.beginIteration('s1', { planId: prepared.planId })
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'AUTHORIZATION_REQUIRED')
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 0)

  const skip = await wf.recordTestAuthorization('s1', { requestId: prepared.planId, askToolAnswer: skipped(TEST_AUTHORIZATION_QUESTION_ID) })
  assert.equal(skip.ok, false)
  assert.equal(skip.code, 'CONSENT_NOT_EXPLICIT')
  assert.equal(wf.beginIteration('s1').code, 'AUTHORIZATION_REQUIRED')
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 0)

  const preparedAgain = prepareManual(wf)
  const declined = await wf.recordTestAuthorization('s1', { requestId: preparedAgain.planId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, AUTH_DECLINE_LABEL) })
  assert.equal(declined.ok, true)
  assert.equal(declined.authorized, false)
  assert.equal(wf.beginIteration('s1').code, 'AUTHORIZATION_REQUIRED')
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 0)

  const preparedThird = prepareManual(wf)
  const wrong = await wf.recordTestAuthorization('s1', { requestId: preparedThird.planId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, '我觉得可以') })
  assert.equal(wrong.ok, false)
  assert.equal(wrong.authorized, false)
  assert.equal(wf.reserveRun('s1', { caseId: 'case-1' }).ok, false)
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 0)
})

test('D4/D6: single authorization covers one listed run only; session authorization stays temporary and never flips global DND', async () => {
  const { wf, policy } = makeWorkflow({ selectedId: 'deep' })
  assert.equal(wf.startTask('s1').ok, true)
  confirmGoal(wf)
  const firstPlan = makePlan({ cases: [makeCase(1), makeCase(2)] })
  const first = prepareManual(wf, 's1', firstPlan)
  assert.equal(first.requestedCalls, 4, '2 cases × 2 runs × 1 iteration')
  const single = await wf.recordTestAuthorization('s1', { requestId: first.planId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, AUTH_SINGLE_LABEL) })
  assert.equal(single.ok, true)
  assert.equal(single.authorizedScope, 'one_run')
  assert.equal(policy.state.autoIterateWithoutAsking, false)
  assert.equal(wf.getPolicy('s1').sessionAuthorized, false)
  assert.equal(wf.beginIteration('s1', { planId: first.planId }).ok, true)
  const run1 = wf.reserveRun('s1', { caseId: 'case-1' })
  assert.equal(run1.ok, true)
  assert.equal(wf.recordRunResult('s1', { runId: run1.runId, outcome: 'valid_candidate', elapsedMs: 12, usage: { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 }, finishReason: 'stop' }).ok, true)
  assert.equal(wf.finishIteration('s1', { conclusion: '仅本次观察到：先结论，仍需检查时效措辞。' }).ok, true)
  const run2 = wf.reserveRun('s1', { caseId: 'case-1' })
  assert.equal(run2.ok, false, 'the old run-scoped grant is closed after finish_iteration')
  assert.equal(run2.code, 'ITERATION_FINISHED')

  const nextPlan = makePlan({ cases: [makeCase(1), makeCase(2)], content: '新版候选：先回应关切，再给结论与依据，最后说明下一步。', candidate: { version: 'candidate-v2', content: '新版候选：先回应关切，再给结论与依据，最后说明下一步。' } })
  const second = prepareManual(wf, 's1', nextPlan)
  assert.equal(second.authorization.required, true, 'single run does not authorize the next iteration')
  const session = await wf.recordTestAuthorization('s1', { requestId: second.planId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, AUTH_SESSION_LABEL) })
  assert.equal(session.ok, true)
  assert.equal(session.authorizedScope, 'session')
  assert.equal(wf.getPolicy('s1').sessionAuthorized, true)
  assert.equal(wf.getPolicy('s1').autoIterateWithoutAsking, false)
  assert.equal(policy.state.autoIterateWithoutAsking, false)
  assert.equal(policy.calls.auto, 0)
  assert.equal(wf.beginIteration('s1', { planId: second.planId }).ok, true)
  const sessionRun = wf.reserveRun('s1', { caseId: 'case-1' })
  assert.equal(sessionRun.ok, true)
  assert.equal(wf.recordRunResult('s1', { runId: sessionRun.runId, outcome: 'infrastructure_failure', elapsedMs: 7, error: 'HTTP 400' }).ok, true)
  assert.equal(wf.finishIteration('s1', { conclusion: '基础设施失败，本轮不计候选表现。' }).ok, true)

  assert.equal(wf.getPolicy('s2').sessionAuthorized, false)
  assert.equal(wf.getPolicy('s2').state.taskId, null)
  assert.equal(wf.startTask('s2').ok, true)
  confirmGoal(wf, 's2')
  const otherSessionPlan = prepareManual(wf, 's2', makePlan())
  assert.equal(otherSessionPlan.authorization.required, true, 'session authorization does not leak into a new session')
  assert.equal(wf.getPolicy('s1').autoIterateWithoutAsking, false)
  assert.equal(wf.getPolicy('s1').sessionAuthorized, true)
})

test('D5/D6/D7: DND skips per-test questions inside the snapshot; global changes apply only to a new task, and disabling DND restores asking', async () => {
  const { wf, policy } = makeWorkflow({ selectedId: 'fast', auto: true })
  assert.equal(wf.startTask('s1').ok, true)
  confirmGoal(wf)
  const prepared = wf.prepareTestPlan('s1', makePlan({ cases: [makeCase(1), makeCase(2)] }))
  assert.equal(prepared.ok, true)
  assert.equal(prepared.authorization.required, false)
  assert.equal(prepared.authorization.reason, 'global_dnd')
  assert.equal(prepared.askUserQuestion, undefined)
  assert.equal(wf.getPolicy('s1').sessionAuthorized, false)
  const begun = wf.beginIteration('s1')
  assert.equal(begun.ok, true)
  assert.equal(begun.profileSnapshot.maxIterations, 1)
  assert.equal(begun.profileSnapshot.casesMax, 3)
  const run = wf.reserveRun('s1', { caseId: 'case-1' })
  assert.equal(run.ok, true)
  assert.equal(wf.recordRunResult('s1', { runId: run.runId, outcome: 'valid_candidate', elapsedMs: 5, finishReason: 'stop', usage: { total_tokens: 3 } }).ok, true)

  // Global settings change mid-task. The active task keeps its original snapshot.
  policy.state.selectedId = 'deep'
  const during = wf.getPolicy('s1')
  assert.equal(during.profileId, 'deep')
  assert.equal(during.profileSnapshot.id, 'fast')
  assert.equal(during.maxCalls, 3)
  assert.equal(wf.reserveRun('s1', { caseId: 'case-2' }).ok, true)
  assert.equal(wf.recordRunResult('s1', { runId: 'run-task-1-2', outcome: 'valid_candidate', elapsedMs: 5, finishReason: 'stop' }).ok, true)
  assert.equal(wf.finishIteration('s1', { conclusion: '本次观察到回复完整。' }).ok, true)
  const final = wf.requestFinalConfirmation('s1', { finalDraft: { version: 'final-v1', content: '最终客服提示词' } })
  assert.equal(final.ok, true)
  assert.equal(wf.finishTask('s1', { askToolAnswer: answer(FINAL_CONFIRMATION_QUESTION_ID, FINAL_CONFIRM_LABEL) }).delivered, true)
  const restarted = wf.startTask('s1')
  assert.equal(restarted.ok, true)
  assert.equal(wf.getPolicy('s1').profileSnapshot.id, 'deep', 'new task reads the latest global profile')
  assert.equal(wf.getPolicy('s1').maxCalls, 20)

  policy.state.autoIterateWithoutAsking = false
  confirmGoal(wf)
  const manual = wf.prepareTestPlan('s1', makePlan())
  assert.equal(manual.ok, true)
  assert.equal(manual.authorization.required, true, 'after DND is turned off the same un-authorized session must ask again')
  assert.ok(manual.askUserQuestion)

  const edge = makeWorkflow({ selectedId: 'fast', auto: true })
  edge.wf.startTask('s-edge')
  confirmGoal(edge.wf, 's-edge')
  const autoPrepared = edge.wf.prepareTestPlan('s-edge', makePlan())
  assert.equal(autoPrepared.ok, true)
  assert.equal(autoPrepared.authorization.required, false)
  edge.policy.state.autoIterateWithoutAsking = false
  const revoked = edge.wf.beginIteration('s-edge')
  assert.equal(revoked.ok, false)
  assert.equal(revoked.code, 'AUTHORIZATION_REQUIRED', 'DND revoked before the iteration began cannot stand in for user permission')
  assert.equal(edge.wf.getPolicy('s-edge').usage.attemptedDispatches, 0)
  const revived = await edge.wf.recordTestAuthorization('s-edge', { requestId: autoPrepared.planId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, AUTH_SINGLE_LABEL) })
  assert.equal(revived.ok, true)
  assert.equal(edge.wf.beginIteration('s-edge').ok, true)

  const alwaysPolicy = makeWorkflow({ selectedId: 'fast', auto: false })
  alwaysPolicy.wf.startTask('s3')
  confirmGoal(alwaysPolicy.wf, 's3')
  const alwaysPrepared = prepareManual(alwaysPolicy.wf, 's3')
  const always = await alwaysPolicy.wf.recordTestAuthorization('s3', { requestId: alwaysPrepared.planId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, AUTH_ALWAYS_LABEL) })
  assert.equal(always.ok, true)
  assert.equal(alwaysPolicy.policy.state.autoIterateWithoutAsking, true)
  assert.equal(alwaysPolicy.policy.calls.auto, 1)
  assert.equal(alwaysPolicy.wf.getPolicy('s3').sessionAuthorized, false)
})

test('F1: fast/standard/deep budgets enforce 3, 6 and 20 actual calls and the iteration limit; over-budget plans fail preflight', () => {
  const fast = makeWorkflow({ selectedId: 'fast', auto: true })
  fast.wf.startTask('fast-session')
  confirmGoal(fast.wf, 'fast-session')
  const fastPlan = { ...makePlan(), cases: [makeCase(1), makeCase(2), makeCase(3)] }
  assert.equal(fast.wf.prepareTestPlan('fast-session', fastPlan).ok, true)
  assert.equal(fast.wf.beginIteration('fast-session').ok, true)
  for (let index = 1; index <= 3; index += 1) {
    const run = fast.wf.reserveRun('fast-session', { caseId: `case-${index}` })
    assert.equal(run.ok, true, JSON.stringify(run))
    assert.equal(fast.wf.recordRunResult('fast-session', { runId: run.runId, outcome: 'valid_candidate', elapsedMs: index, finishReason: 'stop', usage: { total_tokens: index } }).ok, true)
  }
  const fourth = fast.wf.reserveRun('fast-session', { caseId: 'case-1' })
  assert.equal(fourth.ok, false)
  assert.equal(fourth.code, 'BUDGET_EXCEEDED')
  assert.equal(fast.wf.getPolicy('fast-session').usage.attemptedDispatches, 3)
  assert.equal(fast.wf.finishIteration('fast-session', { conclusion: '轻量快筛只报告本次观察。' }).ok, true)
  assert.equal(fast.wf.prepareTestPlan('fast-session', fastPlan).code, 'ITERATION_LIMIT')

  const over = makeWorkflow({ selectedId: 'fast', auto: true })
  over.wf.startTask('over-session')
  confirmGoal(over.wf, 'over-session')
  const overPlan = over.wf.prepareTestPlan('over-session', { ...fastPlan, retryLimit: 1, maxCalls: 6 })
  assert.equal(overPlan.ok, false)
  assert.equal(overPlan.code, 'PREFLIGHT_FAILED')
  assert.ok(overPlan.preflight.errors.some(line => /exceed|预算|maximum|budget/iu.test(line)))
  assert.equal(over.wf.getPolicy('over-session').usage.attemptedDispatches, 0)

  const standard = makeWorkflow({ selectedId: 'standard', auto: true })
  standard.wf.startTask('standard-session')
  confirmGoal(standard.wf, 'standard-session')
  const standardPlan = { ...makePlan(), cases: [makeCase(1), makeCase(2), makeCase(3)] }
  assert.equal(standard.wf.prepareTestPlan('standard-session', standardPlan).ok, true)
  assert.equal(standard.wf.beginIteration('standard-session').ok, true)
  for (let round = 0; round < 2; round += 1) {
    for (let index = 1; index <= 3; index += 1) {
      const run = standard.wf.reserveRun('standard-session', { caseId: `case-${index}` })
      assert.equal(run.ok, true, JSON.stringify(run))
      assert.equal(standard.wf.recordRunResult('standard-session', { runId: run.runId, outcome: 'valid_candidate', elapsedMs: 4, finishReason: 'stop' }).ok, true)
    }
  }
  const seventh = standard.wf.reserveRun('standard-session', { caseId: 'case-1' })
  assert.equal(seventh.code, 'BUDGET_EXCEEDED')
  assert.equal(standard.wf.getPolicy('standard-session').usage.attemptedDispatches, 6)
  assert.equal(standard.wf.getPolicy('standard-session').usage.remainingCalls, 0)

  const deep = makeWorkflow({ selectedId: 'deep', auto: true })
  deep.wf.startTask('deep-session')
  confirmGoal(deep.wf, 'deep-session')
  const deepCases = [makeCase(1), makeCase(2), makeCase(3), makeCase(4), makeCase(5)]
  const deepPlan1 = { ...makePlan(), cases: deepCases }
  const d1 = deep.wf.prepareTestPlan('deep-session', deepPlan1)
  assert.equal(d1.ok, true, JSON.stringify(d1))
  assert.equal(d1.requestedCalls, 10)
  assert.equal(deep.wf.beginIteration('deep-session').ok, true)
  for (let round = 0; round < 2; round += 1) {
    for (let index = 1; index <= 5; index += 1) {
      const run = deep.wf.reserveRun('deep-session', { caseId: `case-${index}` })
      assert.equal(run.ok, true, JSON.stringify(run))
      assert.equal(deep.wf.recordRunResult('deep-session', { runId: run.runId, outcome: 'valid_candidate', elapsedMs: 2, finishReason: 'stop' }).ok, true)
    }
  }
  assert.equal(deep.wf.finishIteration('deep-session', { conclusion: '第一轮本次观察到结论先行；仍有措辞冗余。' }).ok, true)
  const deepPlan2 = makePlan({ content: '第二轮候选：先给结论，压缩冗余措辞，保留政策与时效。', candidate: { version: 'candidate-v2', content: '第二轮候选：先给结论，压缩冗余措辞，保留政策与时效。' } })
  deepPlan2.cases = deepCases
  const d2 = deep.wf.prepareTestPlan('deep-session', deepPlan2)
  assert.equal(d2.ok, true, JSON.stringify(d2))
  assert.equal(d2.requestedCalls, 10)
  assert.equal(deep.wf.beginIteration('deep-session').iteration, 2)
  for (let round = 0; round < 2; round += 1) {
    for (let index = 1; index <= 5; index += 1) {
      const run = deep.wf.reserveRun('deep-session', { caseId: `case-${index}` })
      assert.equal(run.ok, true, JSON.stringify(run))
      assert.equal(deep.wf.recordRunResult('deep-session', { runId: run.runId, outcome: 'valid_candidate', elapsedMs: 3, finishReason: 'stop' }).ok, true)
    }
  }
  const extra = deep.wf.reserveRun('deep-session', { caseId: 'case-1' })
  assert.equal(extra.ok, false)
  assert.equal(extra.code, 'BUDGET_EXCEEDED')
  assert.equal(deep.wf.finishIteration('deep-session', { conclusion: '第二轮本次观察到冗余减少，不宣称稳定达标。' }).ok, true)
  assert.equal(deep.wf.getPolicy('deep-session').usage.attemptedDispatches, 20)
  assert.equal(deep.wf.prepareTestPlan('deep-session', deepPlan2).code, 'ITERATION_LIMIT')
})

test('B4/G6/G7: failed and retried calls consume budget; manual retry needs its own explicit permission and never counts as candidate evidence', async () => {
  const { wf } = makeWorkflow({ selectedId: 'fast' })
  wf.startTask('s1')
  confirmGoal(wf)
  const plan = makePlan({ cases: [makeCase(1), makeCase(2)] })
  const prepared = prepareManual(wf, 's1', plan)
  assert.equal((await wf.recordTestAuthorization('s1', { requestId: prepared.planId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, AUTH_SINGLE_LABEL) })).ok, true)
  assert.equal(wf.beginIteration('s1').ok, true)
  const first = wf.reserveRun('s1', { caseId: 'case-1' })
  assert.equal(first.ok, true)
  const failed = wf.recordRunResult('s1', { runId: first.runId, outcome: 'infrastructure_failure', elapsedMs: 31, finishReason: null, error: 'HTTP 400 protocol field missing' })
  assert.equal(failed.ok, true)
  assert.equal(failed.classification.countedAsCandidateEvidence, false)
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 1)
  const denied = wf.reserveRun('s1', { caseId: 'case-1', retryOf: first.runId })
  assert.equal(denied.ok, false)
  assert.equal(denied.code, 'RETRY_AUTHORIZATION_REQUIRED')
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 1, 'a denied retry reserves nothing')

  const retryRequest = await wf.prepareRetry('s1', { caseId: 'case-1', reason: '协议字段缺失，测试壳故障' })
  assert.equal(retryRequest.ok, true)
  assert.equal(retryRequest.authorization.required, true)
  const retryQuestion = retryRequest.askUserQuestion.questions[0]
  assert.equal(retryQuestion.options[0].label, RETRY_STOP_LABEL + ' (Recommended)', 'honest recommendation is to stop and inspect first')
  assert.equal(retryRequest.budgetSummary, '3 个代表用例 × 每例 1 轮 × 最多 1 次迭代 = 最多 3 次调用；此前已用 1 次；本次申请新增最多 1 次')
  const stop = await wf.recordTestAuthorization('s1', { requestId: retryRequest.requestId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, RETRY_STOP_LABEL) })
  assert.equal(stop.authorized, false)
  assert.equal(wf.reserveRun('s1', { caseId: 'case-1', retryOf: first.runId }).code, 'RETRY_AUTHORIZATION_REQUIRED')

  const retryRequest2 = await wf.prepareRetry('s1', { caseId: 'case-1', reason: '已修正测试壳协议字段，申请单独补测' })
  assert.equal(retryRequest2.ok, true)
  const single = await wf.recordTestAuthorization('s1', { requestId: retryRequest2.requestId, askToolAnswer: answer(TEST_AUTHORIZATION_QUESTION_ID, RETRY_SINGLE_LABEL) })
  assert.equal(single.ok, true)
  assert.equal(single.authorizedScope, 'retry_once')
  const retry = wf.reserveRun('s1', { caseId: 'case-1', retryOf: first.runId })
  assert.equal(retry.ok, true)
  assert.equal(retry.isRetry, true)
  assert.equal(retry.attempt, 2)
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 2)
  const valid = wf.recordRunResult('s1', { runId: retry.runId, outcome: 'valid_candidate', elapsedMs: 44, finishReason: 'stop', usage: { prompt_tokens: 20, completion_tokens: 8, total_tokens: 28 } })
  assert.equal(valid.classification.countedAsCandidateEvidence, true)
  const again = wf.reserveRun('s1', { caseId: 'case-1', retryOf: retry.runId })
  assert.equal(again.ok, false)
  assert.equal(again.code, 'RETRY_NOT_INFRASTRUCTURE')
  const finished = wf.finishIteration('s1', { conclusion: '候选有效观察 1 次；基础设施失败 1 次不计候选表现。' })
  assert.equal(finished.ok, true)
  assert.equal(finished.summary.attemptedDispatches, 2)
  assert.equal(finished.summary.validCandidateRuns, 1)
  assert.equal(finished.summary.infrastructureFailures, 1)
  assert.equal(finished.summary.outputChars, 0 + 0, 'valid_candidate run recorded without content has zero stored chars')
  assert.equal(finished.summary.retries, 1)
})

test('F2/B4: DND automatic retries stay inside an explicitly planned retry limit and every actual attempt is timed and counted', () => {
  const { wf } = makeWorkflow({ selectedId: 'deep', auto: true })
  wf.startTask('s1')
  confirmGoal(wf)
  const plan = makePlan({ cases: [makeCase(1)], retryLimit: 1 })
  const prepared = wf.prepareTestPlan('s1', plan)
  assert.equal(prepared.ok, true, JSON.stringify(prepared))
  assert.equal(prepared.requestedCalls, 4, '1 case × 2 runs × 1 iteration × (1 + 1 retry)')
  assert.equal(prepared.authorization.required, false)
  assert.equal(wf.beginIteration('s1').ok, true)
  const outcomes = []
  for (let logical = 0; logical < 2; logical += 1) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const previous = outcomes.at(-1)
      const run = wf.reserveRun('s1', { caseId: 'case-1', ...(attempt === 1 ? { retryOf: previous.runId } : {}) })
      assert.equal(run.ok, true, JSON.stringify(run))
      assert.equal(run.isRetry, attempt === 1)
      const recorded = wf.recordRunResult('s1', attempt === 0
        ? { runId: run.runId, outcome: 'infrastructure_failure', elapsedMs: 25 + logical * 10 + attempt, finishReason: null, error: 'request timed out' }
        : { runId: run.runId, outcome: 'valid_candidate', elapsedMs: 40 + logical * 10, finishReason: 'stop', usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } })
      assert.equal(recorded.ok, true)
      outcomes.push(run)
    }
  }
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 4)
  assert.equal(wf.reserveRun('s1', { caseId: 'case-1' }).code, 'GRANT_EXHAUSTED')
  const finished = wf.finishIteration('s1', { conclusion: '两次有效输出都是本次观察；基础设施超时两次不计候选。' })
  assert.equal(finished.ok, true)
  assert.equal(finished.summary.attemptedDispatches, 4)
  assert.equal(finished.summary.validCandidateRuns, 2)
  assert.equal(finished.summary.infrastructureFailures, 2)
  assert.equal(finished.summary.timeouts, 2)
  assert.equal(finished.summary.retries, 2)
  assert.equal(finished.summary.timing.sampleCount, 4)
  assert.equal(finished.summary.timing.minMs, 25)
  assert.equal(finished.summary.timing.maxMs, 50)
  assert.equal(finished.summary.timing.p95Ms, null, 'small samples never report a misleading P95')
  assert.match(finished.summary.timing.p95Note, /样本不足/)
  assert.equal(finished.summary.tokens.totalTokens, 30)
})

test('G2/G5: requirement ledger supersedes conflicts, blocks gaps before preflight, pauses plans when rules change mid-test, and checks local fixtures before any authorization', () => {
  const { wf } = makeWorkflow({ selectedId: 'fast', auto: true })
  wf.startTask('s1')
  confirmGoal(wf)
  const added = wf.updateRequirements('s1', { operations: [
    { op: 'add', source: '用户确认的目标', statement: '回复要先给结论', scope: '人格', candidateEvidence: '人格第 4 行' },
    { op: 'add', source: '用户纠正', statement: '不要先给结论，先共情再说明政策', scope: '人格', candidateEvidence: '人格第 7 行', supersedes: ['req-1'] },
  ] })
  assert.equal(added.ok, true)
  assert.equal(added.requirements[0].status, 'superseded')
  assert.equal(added.requirements[0].supersededBy, 'req-2')
  assert.equal(added.requirements[1].status, 'active')
  assert.equal(added.requirements[1].source, '用户纠正')
  const gap = wf.updateRequirements('s1', { operations: [{ op: 'set_evidence', id: 'req-2', candidateEvidence: '' }] })
  assert.equal(gap.ok, true)
  assert.deepEqual(gap.unresolvedRequirementIds, ['req-2'])
  const blocked = wf.prepareTestPlan('s1', makePlan())
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'PREFLIGHT_FAILED')
  assert.ok(blocked.preflight.errors.some(line => line.includes('req-2')))
  assert.equal(wf.getPolicy('s1').state.pendingRequest, null)
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 0)
  const filled = wf.updateRequirements('s1', { operations: [{ op: 'set_evidence', id: 'req-2', candidateEvidence: '人格第 7 行：先共情，再说明政策' }] })
  assert.deepEqual(filled.unresolvedRequirementIds, [])

  const missingMaterial = wf.prepareTestPlan('s1', makePlan({ cases: [makeCase(1, { materials: [] })] }))
  assert.equal(missingMaterial.code, 'PREFLIGHT_FAILED')
  assert.ok(missingMaterial.preflight.errors.some(line => line.includes('missingMaterialExpectation')))
  const missingCaseField = wf.prepareTestPlan('s1', makePlan({ cases: [makeCase(1, { expectedObservable: '' })] }))
  assert.equal(missingCaseField.code, 'PREFLIGHT_FAILED')
  const missingCandidateContent = wf.prepareTestPlan('s1', makePlan({ candidate: { version: 'hash-only', sha256: 'a'.repeat(64) } }))
  assert.equal(missingCandidateContent.code, 'PREFLIGHT_FAILED')
  assert.ok(missingCandidateContent.preflight.errors.some(line => line.includes('candidate.content')))

  const badFixture = {
    toolDeclarations: [{ type: 'function', function: { name: 'lookup_refund_policy', parameters: { type: 'object', properties: {} } } }],
    simulatedHistory: [
      { role: 'user', content: '查退款政策' },
      { role: 'assistant', content: null, tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'lookup_refund_policy', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'call-1', content: '3 至 5 个工作日' },
    ],
    response: { choices: [{ message: { role: 'assistant', content: '签收后 3 至 5 个工作日到账。' }, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 5, total_tokens: 8 } },
  }
  const missingReasoningFixture = wf.prepareTestPlan('s1', makePlan({ tools: badFixture.toolDeclarations, protocolFixture: badFixture }))
  assert.equal(missingReasoningFixture.ok, false)
  assert.ok(missingReasoningFixture.preflight.errors.some(line => line.includes('reasoning_content')))
  assert.equal(wf.getPolicy('s1').state.pendingRequest, null, 'failed preflight never creates a permission request')
  const goodFixture = { ...badFixture, simulatedHistory: [{ ...badFixture.simulatedHistory[0] }, { ...badFixture.simulatedHistory[1], reasoning_content: '需要先调用政策查询工具。' }, badFixture.simulatedHistory[2]] }
  const good = wf.prepareTestPlan('s1', makePlan({ tools: badFixture.toolDeclarations, protocolFixture: goodFixture }))
  assert.equal(good.ok, true, JSON.stringify(good))
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 0)

  const active = wf.beginIteration('s1')
  assert.equal(active.ok, true)
  const run = wf.reserveRun('s1', { caseId: 'case-1' })
  assert.equal(run.ok, true)
  assert.equal(wf.recordRunResult('s1', { runId: run.runId, outcome: 'valid_candidate', elapsedMs: 9, finishReason: 'stop' }).ok, true)
  const changed = wf.updateRequirements('s1', { operations: [{ op: 'add', source: '用户测试中补充', statement: '结尾要提醒保存凭证', scope: '人格', candidateEvidence: '人格第 9 行' }] })
  assert.equal(changed.paused, true)
  const paused = wf.reserveRun('s1', { caseId: 'case-2' })
  assert.equal(paused.ok, false)
  assert.equal(paused.code, 'ITERATION_PAUSED')
  assert.equal(wf.getPolicy('s1').usage.attemptedDispatches, 1)
  assert.equal(wf.finishIteration('s1', { conclusion: '测试中用户补充规则，旧计划暂停；当前观察不作为新目标的结论。' }).ok, true)
})

test('E3/E4: goal revision pauses and re-asks, repeated failed plans are refused, and final delivery needs explicit confirmation even under DND without publishing', async () => {
  const profiles = getDefaultIterationProfiles()
  profiles.find(profile => profile.id === 'deep').maxIterations = 3
  const { wf } = makeWorkflow({ selectedId: 'deep', auto: true, profiles })
  wf.startTask('s1')
  confirmGoal(wf)
  const prepared = wf.prepareTestPlan('s1', makePlan())
  assert.equal(prepared.ok, true)
  assert.equal(wf.beginIteration('s1').ok, true)
  const revisedCard = { ...goalCard, purpose: '改成给内部客服主管看的质检复盘', goal: '逐条指出回复是否遵守政策，并给出可执行改稿', constraints: ['不直接对客户发送', '不改写真实政策'] }
  const revised = wf.draftGoal('s1', revisedCard)
  assert.equal(revised.ok, true)
  assert.equal(revised.goalChanged, true)
  assert.equal(revised.paused, true)
  assert.equal(wf.getPolicy('s1').state.goalConfirmed, false)
  assert.equal(wf.getPolicy('s1').state.activeIteration.paused, true)
  assert.equal(wf.getPolicy('s1').state.pendingRequest, null)
  assert.equal(wf.reserveRun('s1', { caseId: 'case-1' }).ok, false)
  const notConfirmed = wf.prepareTestPlan('s1', makePlan())
  assert.equal(notConfirmed.code, 'GOAL_NOT_CONFIRMED')
  const reconfirmed = wf.confirmGoal('s1', { askToolAnswer: answer(GOAL_QUESTION_ID, GOAL_CONFIRM_LABEL) })
  assert.equal(reconfirmed.confirmed, true)
  assert.equal(reconfirmed.goal.goalVersion, 2)
  assert.equal(wf.getPolicy('s1').state.activeIteration.paused, true, 'old paused iteration remains closed until finished')
  assert.equal(wf.finishIteration('s1', { conclusion: '目标变更，旧计划已暂停且没有新增调用。' }).ok, true)

  const newPlan = makePlan({ objectiveSummary: '给客服主管的质检复盘，逐条指出政策遵守和可执行改稿', candidate: { version: 'qa-v1', content: '你是质检主管。逐条指出问题并给改稿。' }, cases: [makeCase(1, { title: '主管复核退款回复' })] })
  const p2 = wf.prepareTestPlan('s1', newPlan)
  assert.equal(p2.ok, true, JSON.stringify(p2))
  assert.equal(wf.beginIteration('s1').ok, true)
  const run = wf.reserveRun('s1', { caseId: 'case-1' })
  assert.equal(run.ok, true)
  assert.equal(wf.recordRunResult('s1', { runId: run.runId, outcome: 'infrastructure_failure', elapsedMs: 6, error: 'HTTP 400 tool history missing reasoning_content' }).ok, true)
  assert.equal(wf.finishIteration('s1', { conclusion: '基础设施 400，不计候选表现。' }).ok, true)
  const repeated = wf.prepareTestPlan('s1', newPlan)
  assert.equal(repeated.code, 'PREFLIGHT_FAILED')
  assert.ok(repeated.preflight.errors.some(line => line.includes('REPEATED_FAILED_PLAN')))
  const changed = wf.prepareTestPlan('s1', { ...newPlan, newApproach: '改为先校验工具历史字段，并简化工具声明', protocolFixture: { response: { choices: [{ message: { role: 'assistant', content: '已修正本地协议壳' }, finish_reason: 'stop' }] } } })
  assert.equal(changed.ok, true, JSON.stringify(changed))

  const noFinal = wf.finishTask('s1', { askToolAnswer: answer(FINAL_CONFIRMATION_QUESTION_ID, FINAL_CONFIRM_LABEL) })
  assert.equal(noFinal.ok, false)
  assert.equal(noFinal.code, 'FINAL_CONFIRMATION_REQUIRED')
  const requested = wf.requestFinalConfirmation('s1', { finalDraft: { version: 'final-v1', content: '最终质检提示词' }, summary: '逐条指出政策问题并给改稿。' })
  assert.equal(requested.ok, true)
  const finalQuestion = requested.askUserQuestion.questions[0]
  assert.equal(finalQuestion.id, FINAL_CONFIRMATION_QUESTION_ID)
  assert.equal(finalQuestion.options[0].label, FINAL_CONFIRM_LABEL + ' (Recommended)')
  assert.match(requested.userText, /不会自动提交|不会.*发布/u)
  const skippedFinal = wf.finishTask('s1', { askToolAnswer: skipped(FINAL_CONFIRMATION_QUESTION_ID) })
  assert.equal(skippedFinal.ok, false)
  assert.equal(wf.getPolicy('s1').state.delivered, false)
  const requestedAgain = wf.requestFinalConfirmation('s1', { finalDraft: { version: 'final-v1', content: '最终质检提示词' } })
  assert.equal(requestedAgain.ok, true)
  const held = wf.finishTask('s1', { askToolAnswer: answer(FINAL_CONFIRMATION_QUESTION_ID, FINAL_HOLD_LABEL) })
  assert.equal(held.delivered, false)
  assert.equal(wf.getPolicy('s1').state.completed, false)
  const requestedThird = wf.requestFinalConfirmation('s1', { finalDraft: { version: 'final-v1', content: '最终质检提示词' } })
  assert.equal(requestedThird.ok, true)
  const delivered = wf.finishTask('s1', { askToolAnswer: answer(FINAL_CONFIRMATION_QUESTION_ID, FINAL_CONFIRM_LABEL) })
  assert.equal(delivered.ok, true)
  assert.equal(delivered.delivered, true)
  assert.equal(delivered.published, false)
  assert.equal(delivered.committed, false)
  assert.equal(delivered.wroteUserPrompt, false)
  assert.equal(wf.getPolicy('s1').state.completed, true)
  assert.equal(wf.getPolicy('s1').state.deliveredDraft.version, 'final-v1')
})

test('the preset-scoped plugin registers a raw DSH ToolDefinition with the full action surface and dispatches using the calling agent session', async () => {
  const policy = makePolicy({ selectedId: 'fast' })
  const registered = []
  const ctx = {
    get(name) { return name === PROMPT_EXPERT_POLICY_SERVICE ? policy.service : undefined },
    effect(fn) { const disposer = fn(); assert.equal(typeof disposer, 'function'); return disposer },
    tools: { register(definition) { registered.push(definition); return () => {} } },
  }
  const workflow = applyWorkflowPlugin(ctx)
  assert.equal(workflowName, 'prompt-expert-workflow')
  assert.deepEqual(workflowInject, ['tools', PROMPT_EXPERT_POLICY_SERVICE])
  assert.equal(registered.length, 1)
  const tool = registered[0]
  assert.equal(tool.name, PROMPT_EXPERT_WORKFLOW_TOOL)
  assert.equal(tool.host, 'independent')
  assert.equal(tool.parameters.type, 'object')
  assert.equal(tool.parameters.required.includes('action'), true)
  for (const action of ['get_policy', 'start_task', 'draft_goal', 'confirm_goal', 'select_profile', 'update_requirements', 'prepare_test_plan', 'prepare_retry', 'record_test_authorization', 'begin_iteration', 'reserve_run', 'record_run_result', 'finish_iteration', 'request_final_confirmation', 'finish_task']) {
    assert.ok(tool.parameters.properties.action.enum.includes(action), action)
  }
  assert.equal(typeof tool.execute, 'function')
  assert.equal(typeof tool.output.render, 'function')
  assert.equal(tool.output.schema.type, 'object')
  const missingSession = await tool.execute({ action: 'get_policy' }, { agent: undefined })
  assert.equal(missingSession.ok, false)
  assert.equal(missingSession.code, 'SESSION_REQUIRED')
  const exec = { agent: { session: { id: 'tool-session' } } }
  const initial = await tool.execute({ action: 'get_policy' }, exec)
  assert.equal(initial.ok, true)
  assert.equal(initial.nextStep.action, 'start_task')
  const started = await tool.execute({ action: 'start_task' }, exec)
  assert.equal(started.ok, true)
  const drafted = await tool.execute({ action: 'draft_goal', goalCard }, exec)
  assert.equal(drafted.ok, true)
  assert.equal(drafted.askUserQuestion.questions[0].id, GOAL_QUESTION_ID)
  const confirmed = await tool.execute({ action: 'confirm_goal', askToolAnswer: answer(GOAL_QUESTION_ID, GOAL_CONFIRM_LABEL) }, exec)
  assert.equal(confirmed.confirmed, true)
  const rendered = tool.output.render({}, initial)
  assert.equal(rendered[0].type, 'text')
  assert.equal(JSON.parse(rendered[0].text).ok, true)
  const unknown = await tool.execute({ action: 'nonexistent' }, exec)
  assert.equal(unknown.ok, false)
  assert.equal(unknown.code, 'INVALID_ACTION')
  assert.equal(createPromptExpertWorkflowTool(workflow).name, PROMPT_EXPERT_WORKFLOW_TOOL)
})

test('host policy service persists only explicit workflow choices through configEditor and refuses unverifiable saves', async () => {
  const values = { iterationProfilesJson: '', iterationProfileId: '', autoIterateWithoutAsking: false }
  const config = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { get: () => value }]))
  const provided = new Map()
  const edits = []
  const entry = { id: 'dsh-prompt-optimizer' }
  const ctx = {
    fiber: { entry },
    provide(name, value) { provided.set(name, value) },
    get(name) {
      if (name !== 'configEditor') return undefined
      return { async edit(target, change) { assert.equal(target, entry); const next = change({ ...values }); edits.push(next); Object.assign(values, next); config.iterationProfileId = { get: () => values.iterationProfileId }; config.autoIterateWithoutAsking = { get: () => values.autoIterateWithoutAsking }; return true } }
    },
    inject(names, callback) {
      if (names[0] === 'settings') { callback({ effect(fn) { fn() }, settings: { configure() {} } }); return }
      callback({ effect(fn) { fn() }, connection: { fetch: { register() { return () => {} } } } })
    },
  }
  applyHost(ctx, config)
  const service = provided.get(PROMPT_EXPERT_POLICY_SERVICE)
  assert.equal(typeof service.selectProfile, 'function')
  assert.equal(typeof service.enableAutoIterate, 'function')
  const before = await service.selectProfile('missing')
  assert.equal(before.ok, false)
  assert.equal(edits.length, 0)
  const selected = await service.selectProfile('standard')
  assert.equal(selected.ok, true)
  assert.equal(edits.length, 1)
  assert.equal(edits[0].iterationProfileId, 'standard')
  assert.equal(edits[0].autoIterateWithoutAsking, false, 'choosing a profile never enables DND')
  assert.equal(service.current().profile.id, 'standard')
  const again = await service.selectProfile('deep')
  assert.equal(again.ok, true)
  assert.equal(again.alreadyConfigured, false)
  assert.equal(service.current().profile.id, 'standard', 'an already configured profile is not overwritten by a second selection')
  const dnd = await service.enableAutoIterate()
  assert.equal(dnd.ok, true)
  assert.equal(edits.at(-1).autoIterateWithoutAsking, true)
  assert.equal(service.current().autoIterateWithoutAsking, true)
  assert.equal(sha256Hex('abc').length, 64)
})
