/**
 * Session-scoped Prompt Expert workflow.
 *
 * The model supplies semantic judgement (goal card, requirements, cases,
 * candidate and conclusions); this deterministic controller records state,
 * generates the user-facing packets, and refuses calls that lack an explicit
 * goal confirmation, an allowed authorization path, a passed local preflight
 * or remaining budget.
 */
import {
  budgetSummary, copyIterationProfile, findIterationProfile, getDefaultIterationProfiles,
  maxIterationCalls,
} from './iteration-policy.js'
import {
  DEFAULT_PROTOCOL_FIXTURE, isPlainObject, profileMaxCalls, sha256Hex, stableStringify,
  summarizeTestResults, validatePlanProtocol, validateTestPlan,
} from './test-plan.js'

export const PROMPT_EXPERT_WORKFLOW_TOOL = 'prompt_expert_workflow'
export const GOAL_QUESTION_ID = 'goal_confirmation'
export const PROFILE_QUESTION_ID = 'profile_selection'
export const TEST_AUTHORIZATION_QUESTION_ID = 'test_authorization'
export const FINAL_CONFIRMATION_QUESTION_ID = 'final_confirmation'

export const GOAL_CONFIRM_LABEL = '确认目标并继续'
export const GOAL_REVISE_LABEL = '修改目标后再确认'
export const GOAL_STOP_LABEL = '暂不优化'

export const AUTH_SINGLE_LABEL = '仅本次运行'
export const AUTH_SESSION_LABEL = '本会话内自动运行'
export const AUTH_ALWAYS_LABEL = '始终自动运行（全局免打扰）'
export const AUTH_DECLINE_LABEL = '暂不测试'
export const RETRY_SINGLE_LABEL = '仅重试这一次'
export const RETRY_STOP_LABEL = '先停下看结果'

export const FINAL_CONFIRM_LABEL = '确认最终成稿并交付'
export const FINAL_HOLD_LABEL = '暂不交付，继续修改'

const RECOMMENDED_SUFFIX = ' (Recommended)'

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

function fail(code, message, extra = {}) {
  return { ok: false, code, message, ...extra }
}

function nowIso(source) {
  const value = source()
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== ''
}

function normalizeTextList(value) {
  if (typeof value === 'string') return value.trim() === '' ? [] : [value.trim()]
  if (!Array.isArray(value)) return []
  return value.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean)
}

export function normalizeOptionLabel(label) {
  return String(label ?? '').trim().replace(/\s*[（(]\s*(?:recommended|推荐)\s*[）)]\s*$/iu, '').trim()
}

function recommended(label) {
  return label + RECOMMENDED_SUFFIX
}

function parseAskToolAnswer(answer, questionId) {
  if (!isPlainObject(answer) || !Array.isArray(answer.answers)) return { ok: false, reason: 'missing' }
  const matches = answer.answers.filter(item => isPlainObject(item) && item.id === questionId)
  if (matches.length !== 1) return { ok: false, reason: matches.length === 0 ? 'missing' : 'ambiguous' }
  const item = matches[0]
  const selected = Array.isArray(item.selected) ? item.selected.filter(value => typeof value === 'string') : []
  const custom = typeof item.custom === 'string' ? item.custom.trim() : ''
  if (selected.length !== 1 || custom !== '') return { ok: false, reason: selected.length === 0 && custom === '' ? 'skipped' : 'ambiguous' }
  return { ok: true, label: normalizeOptionLabel(selected[0]) }
}

function formatGoalCard(card) {
  const lines = [
    '优化目标卡',
    `目的：${card.purpose}`,
    `可观察目标：${card.goal}`,
    '约束与非目标：',
    ...card.constraints.map(item => `- ${item}`),
    '满意标准／验收关注：',
    ...card.acceptance.map(item => `- ${item}`),
  ]
  if (card.assumptions.length > 0) {
    lines.push('待确认的推断（均标为假设）：', ...card.assumptions.map(item => `- ${item}`))
  }
  return lines.join('\n')
}

function normalizeGoalCard(raw) {
  if (!isPlainObject(raw)) return { ok: false, errors: ['goalCard must be an object'] }
  const errors = []
  const purpose = typeof raw.purpose === 'string' ? raw.purpose.trim() : ''
  const goal = typeof raw.goal === 'string' ? raw.goal.trim() : ''
  const constraints = normalizeTextList(raw.constraints)
  const acceptance = normalizeTextList(raw.acceptance)
  const assumptionsRaw = raw.assumptions === undefined ? [] : normalizeTextList(raw.assumptions)
  if (purpose === '') errors.push('purpose is required')
  if (goal === '') errors.push('goal is required')
  if (constraints.length === 0) errors.push('constraints must contain at least one non-empty item')
  if (acceptance.length === 0) errors.push('acceptance must contain at least one non-empty item')
  if (raw.assumptions !== undefined && (!Array.isArray(raw.assumptions) && typeof raw.assumptions !== 'string')) errors.push('assumptions must be a string array')
  if (assumptionsRaw.length !== (Array.isArray(raw.assumptions) ? raw.assumptions.filter(item => typeof item === 'string' && item.trim() !== '').length : raw.assumptions === undefined || typeof raw.assumptions === 'string' && raw.assumptions.trim() === '' ? 0 : -1)) errors.push('assumptions must contain only non-empty strings')
  for (const assumption of assumptionsRaw) if (!/假设/u.test(assumption)) errors.push('each inferred assumption must be explicitly marked with “假设”')
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, value: { purpose, goal, constraints, acceptance, assumptions: assumptionsRaw } }
}

function goalCardKey(card) {
  return stableStringify({
    purpose: card.purpose,
    goal: card.goal,
    constraints: card.constraints,
    acceptance: card.acceptance,
    assumptions: card.assumptions,
  })
}

function profileOptionLabel(profile) {
  return `${profile.name}：最多 ${maxIterationCalls(profile)} 次调用`
}

function formatRequestBudget(snapshot, { attempted, requested }) {
  const maxCalls = maxIterationCalls(snapshot)
  return `${snapshot.casesMax} 个代表用例 × 每例 ${snapshot.runsPerCase} 轮 × 最多 ${snapshot.maxIterations} 次迭代 = 最多 ${maxCalls} 次调用；此前已用 ${attempted} 次；本次申请新增最多 ${requested} 次`
}

function makeGoalQuestion(card) {
  const text = formatGoalCard(card)
  const question = {
    id: GOAL_QUESTION_ID,
    header: '确认优化目标',
    question: `请确认下面的优化目标卡。推断项已标为假设；确认只代表目标一致，不代表授权任何模型测试调用。\n\n${text}`,
    options: [
      { label: recommended(GOAL_CONFIRM_LABEL), description: '按此目标继续；仍不会自动生成测试许可或调用模型测试。' },
      { label: GOAL_REVISE_LABEL, description: '先不按这张目标卡继续；请说明要修改的目的、目标、约束或满意标准。' },
      { label: GOAL_STOP_LABEL, description: '停止这次提示词优化，不写候选稿、不调用测试模型。' },
    ],
    multi_select: false,
  }
  return { question, askUserQuestion: { questions: [question] }, goalText: text }
}

function makeProfileQuestion(profiles) {
  const recommendedFirst = [...profiles].sort((a, b) => Number(b.id === 'fast') - Number(a.id === 'fast'))
  const options = recommendedFirst.map(profile => {
    const isRecommended = profile.id === 'fast'
    return {
      label: profileOptionLabel(profile) + (isRecommended ? RECOMMENDED_SUFFIX : ''),
      description: `${profile.casesMax} 个代表用例 × 每例 ${profile.runsPerCase} 轮 × 最多 ${profile.maxIterations} 次迭代。${isRecommended ? '先做一轮小样本快筛；这不是自动继续消耗的授权。' : '选择后会写入全局档位设置，可在设置页调整。'}`,
    }
  })
  const question = {
    id: PROFILE_QUESTION_ID,
    header: '选择迭代档位',
    question: '当前还没有指定全局迭代档位。请选择用于提示词专家优化的档位；选择会保存为全局设置，只决定预算上限，不等于授权开始测试。',
    options,
    multi_select: false,
  }
  return { question, askUserQuestion: { questions: [question] } }
}

function scenarioText(caseRecord, index) {
  const materialLines = caseRecord.materials.length === 0
    ? ['已有材料：没有附原稿或其他材料。']
    : ['已有材料：', ...caseRecord.materials.map(item => `- ${item}`)]
  const lines = [
    `${index + 1}. ${caseRecord.title}`,
    `用户原话：${caseRecord.userInput}`,
    `完整背景：${caseRecord.context}`,
    ...materialLines,
    `观察点：${caseRecord.expectedObservable}`,
    `期望看到的行为：${caseRecord.expectedObservable}`,
    `不应出现的行为：${caseRecord.unexpectedObservable}`,
  ]
  if (caseRecord.missingMaterialExpectation) lines.push(`缺材料时的正确预期（单列，不误判候选）：${caseRecord.missingMaterialExpectation}`)
  return lines.join('\n')
}

function confirmationText(card) {
  const settings = card.testSettings
  const lines = [
    '测试确认单',
    '',
    `已确认目标：${card.objective}`,
    `候选稿：${card.candidate.version}`,
    '',
    '代表用例与场景说明：',
    ...card.scenarios.map(scenarioText),
    '',
    `本次模型：${settings.model.provider} / ${settings.model.model}`,
    `参数：温度 ${settings.model.temperature}，最大输出 ${settings.model.maxTokens} tokens${settings.model.reasoningEffort ? `，推理强度 ${settings.model.reasoningEffort}` : ''}。`,
    `测试节奏：${card.caseCount} 个代表用例，每例 ${settings.runsPerCase} 轮，本次执行 1 轮；本任务全局档位最多 ${settings.maxIterations} 次迭代，本次提供候选稿测试许可时只执行一轮。`,
    `验收维度：${settings.acceptanceDimensions.join('；')}`,
    `预算口径（以此为准）：${card.budgetSummary}`,
  ]
  return lines.join('\n')
}

function candidateText(card) {
  return [
    `重试确认单`,
    '',
    `原因：${card.reason}`,
    `失败发生在：${card.caseTitle}`,
    `用户原话：${card.userInput}`,
    '该失败属于基础设施/测试壳问题，不计为候选表现。',
    '',
    `预算口径（以此为准）：${card.budgetSummary}`,
  ].join('\n')
}

function finalText(card) {
  const lines = [
    '最终成稿确认单',
    `已确认目的：${card.purpose}`,
    `已确认目标：${card.goal}`,
    `最终成稿版本：${card.version}`,
    ...(card.summary ? [`交付摘要：${card.summary}`] : []),
    '确认只表示可以交付这份成稿；工作流不会自动提交代码、推送、发布或替换任何线上提示词或用户提示词文件。',
  ]
  return lines.join('\n')
}

export class PromptExpertWorkflow {
  /**
   * @param {object} options
   * @param {() => object} [options.policy] - returns the live policy source/service (or its plain value)
   * @param {() => Date|number} [options.now]
   */
  constructor({ policy, now = () => new Date() } = {}) {
    this.policySource = typeof policy === 'function' ? policy : () => policy
    this.now = now
    this.sessions = new Map()
    this.sequence = 0
  }

  _stamp() { return nowIso(this.now) }

  _policySource() {
    try { return this.policySource() } catch { return undefined }
  }

  _readPolicy() {
    const source = this._policySource()
    let value
    if (source !== null && typeof source === 'object' && typeof source.current === 'function') value = source.current()
    else value = source
    if (!isPlainObject(value)) {
      return { configured: false, profiles: getDefaultIterationProfiles(), autoIterateWithoutAsking: false, error: '无法读取全局迭代设置。' }
    }
    return value
  }

  _session(sessionId, create = false) {
    if (!nonEmptyString(sessionId)) return undefined
    let session = this.sessions.get(sessionId)
    if (session === undefined && create) {
      session = { sessionId, sessionAuthorized: false, task: null, createdAt: this._stamp() }
      this.sessions.set(sessionId, session)
    }
    return session
  }

  _task(sessionId) {
    const session = this._session(sessionId)
    if (session === undefined) return { error: fail('SESSION_REQUIRED', '缺少当前会话标识，无法读取工作流状态。') }
    if (session.task === null) return { error: fail('NO_ACTIVE_TASK', '当前会话还没有优化任务；先调用 start_task。') }
    return { session, task: session.task }
  }

  _nextStep(session, live = this._readPolicy()) {
    const task = session?.task
    const stop = (action, message, extra = {}) => ({ action, message, ...extra })
    if (!task) return stop('start_task', '先开始新的提示词优化任务，并起草四项目标卡；未确认前不得写候选稿或调用测试模型。')
    if (task.completed) return stop('none', '本任务已完成最终成稿确认并交付；没有执行任何发布、提交或线上写入。新的优化任务可调用 start_task。')
    if (!task.goal) {
      if (task.goalDraft) return stop('confirm_goal', '必须调用 ask_user_question 原样询问返回的目标确认卡；只有明确肯定才算确认。', { askUserQuestion: makeGoalQuestion(task.goalDraft).askUserQuestion })
      return stop('draft_goal', '起草目的、可观察目标、约束与非目标、满意标准四项目标卡；推断项必须标明为假设。')
    }
    if (live.error) return stop('fix_global_settings', `全局迭代设置无效：${live.error} 请用提问工具请用户在设置中修正后再继续；不要静默选档或调用模型。`)
    if (!task.profileSnapshot) {
      if (live.configured && live.profile) return stop('select_profile', '全局档位已设置，调用 select_profile 采用它；无需重复询问档位。')
      const profiles = Array.isArray(live.profiles) && live.profiles.length > 0 ? live.profiles : getDefaultIterationProfiles()
      const packet = makeProfileQuestion(profiles)
      return stop('select_profile', '全局档位未指定。必须用 ask_user_question 原样询问下面的档位选择；推荐项第一，不要替用户决定。', { askUserQuestion: packet.askUserQuestion })
    }
    if (task.pendingFinal) {
      return stop('finish_task', '最终成稿必须由用户明确肯定后才可标记交付；调用 ask_user_question 原样询问最终确认单，再调用 finish_task。', { askUserQuestion: task.pendingFinal.askUserQuestion })
    }
    const active = task.activeIteration
    if (active && !active.finished) {
      if (active.paused) return stop('finish_iteration', '需求台账在测试中发生变化，当前计划已暂停且不能继续预占调用；先结束本次迭代并重新评估候选与预算。')
      const pendingRetry = task.pendingRequest?.kind === 'retry' && task.pendingRequest.status === 'pending' ? task.pendingRequest : undefined
      if (pendingRetry) return stop('record_test_authorization', '重试必须单独获得本次许可；用提问工具原样提交返回的重试确认单，拒绝则停止。', { askUserQuestion: pendingRetry.askUserQuestion })
      return stop('reserve_or_finish_iteration', '当前迭代尚未结束。按计划用 reserve_run 预占额度；基础设施失败后的重试在免打扰/会话授权下受计划重试额度限制，否则先 prepare_retry 并单独获准；完成后调用 finish_iteration。')
    }
    const pending = task.pendingRequest
    if (pending && pending.kind === 'candidate') {
      if (pending.status === 'pending') return stop('record_test_authorization', '测试尚未获准。必须用 ask_user_question 原样提交测试确认单，再用 record_test_authorization 记录答复；拒绝或跳过时不得调用模型。', { askUserQuestion: pending.askUserQuestion })
      if (pending.status === 'authorized') return stop('begin_iteration', '预检通过且测试许可已绑定；调用 begin_iteration 冻结本次快照，再按计划预占每次调用。')
      if (pending.status === 'rejected') return stop('stop', '用户未授权这次测试；停止并说明，不调用模型，也不要把正文提问当替代。')
    }
    if (task.candidate === null || task.iterationsStarted === 0) return stop('prepare_test_plan', '准备候选稿、需求台账和逐条用户能懂的测试确认单，调用 prepare_test_plan 做本地预检并生成预算摘要。')
    if (task.iterationsStarted >= task.profileSnapshot.maxIterations) return stop('request_final_confirmation', '已达到快照的迭代上限，不得开启下一轮；提交最终成稿给用户确认。')
    if (task.attemptedDispatches >= maxIterationCalls(task.profileSnapshot)) return stop('request_final_confirmation', '已达到快照的调用上限，不得追加预算；提交最终成稿给用户确认。')
    return stop('prepare_test_plan', '准备下一轮候选稿，沿用已确认的测试要求，调用 prepare_test_plan 重新预检和取得本轮许可。')
  }

  _stateSummary(session) {
    const task = session?.task
    if (!task) return { taskId: null, phase: 'idle' }
    const requirementCounts = { active: 0, superseded: 0, rejected: 0 }
    for (const item of task.requirements) requirementCounts[item.status] += 1
    const active = task.activeIteration
    return {
      taskId: task.taskId,
      phase: task.completed ? 'completed' : task.goal ? (active && !active.finished ? 'testing' : task.pendingFinal ? 'awaiting_final_confirmation' : task.pendingRequest?.kind === 'candidate' && task.pendingRequest.status === 'pending' ? 'awaiting_test_authorization' : 'in_progress') : (task.goalDraft ? 'goal_pending_confirmation' : 'goal_not_drafted'),
      completed: task.completed,
      delivered: task.delivered,
      goalConfirmed: task.goal !== null,
      goalVersion: task.goalVersion,
      requirements: { active: requirementCounts.active, superseded: requirementCounts.superseded, rejected: requirementCounts.rejected, ids: task.requirements.map(item => item.id) },
      candidate: task.candidate ? clone(task.candidate) : null,
      iterationsStarted: task.iterationsStarted,
      iterationsFinished: task.iterationsFinished,
      activeIteration: active ? { iteration: active.iteration, planId: active.planId, finished: active.finished, paused: active.paused, conclusion: active.conclusion } : null,
      pendingRequest: task.pendingRequest ? { requestId: task.pendingRequest.requestId, kind: task.pendingRequest.kind, status: task.pendingRequest.status } : null,
      pendingFinal: task.pendingFinal ? { status: task.pendingFinal.status, version: task.pendingFinal.finalDraft.version } : null,
      deliveredDraft: task.deliveredDraft ? clone(task.deliveredDraft) : null,
    }
  }

  getPolicy(sessionId) {
    if (!nonEmptyString(sessionId)) return fail('SESSION_REQUIRED', '缺少当前会话标识，无法读取工作流策略。')
    const session = this._session(sessionId)
    const task = session?.task
    const live = this._readPolicy()
    const profiles = Array.isArray(live.profiles) ? live.profiles.map(copyIterationProfile) : []
    const snapshot = task?.profileSnapshot ? clone(task.profileSnapshot) : null
    const maximum = snapshot ? maxIterationCalls(snapshot) : live.configured && live.profile ? maxIterationCalls(live.profile) : null
    const attempted = task?.attemptedDispatches ?? 0
    const remaining = maximum === null ? null : Math.max(0, maximum - attempted)
    let budgetText = null
    if (snapshot) budgetText = formatRequestBudget(snapshot, { attempted, requested: 0 }).replace('；本次申请新增最多 0 次', '')
    else if (live.configured && live.profile && Number.isFinite(maximum)) budgetText = budgetSummary(live.profile, { attempted })
    return {
      ok: true,
      sessionId,
      configured: live.configured === true,
      profileId: live.profile?.id ?? null,
      profileName: live.profile?.name ?? null,
      profiles,
      profileSnapshot: snapshot,
      maxCalls: maximum,
      autoIterateWithoutAsking: live.autoIterateWithoutAsking === true,
      sessionAuthorized: session?.sessionAuthorized === true,
      error: live.error ?? null,
      usage: {
        attemptedDispatches: attempted,
        remainingCalls: remaining,
      },
      budgetSummary: budgetText,
      state: this._stateSummary(session),
      nextStep: this._nextStep(session, live),
    }
  }

  /** Return a frozen authorized plan for the in-process batch executor (or an explicit-plan caller). */
  getExecutionPlan(sessionId) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const active = found.task.activeIteration
    if (!active) return fail('NO_ACTIVE_ITERATION', '没有已开始并冻结的迭代计划；先完成预检、授权和 begin_iteration。')
    if (active.finished) return fail('ITERATION_FINISHED', '当前迭代已结束，不能再执行其计划。')
    return {
      ok: true,
      planId: active.planId,
      iteration: active.iteration,
      // The executor accepts extra descriptive fields. Keeping case `input` lets it use the same frozen plan.
      plan: clone(active.plan),
      profileSnapshot: clone(active.profileSnapshot),
      grant: clone(active.grant),
      message: '显式计划已冻结。将它交给 runTestPlan（bundled workflow）执行时，每次请求前仍会通过 reserveRun 预占额度。',
    }
  }

  startTask(sessionId, { goalCard } = {}) {
    if (!nonEmptyString(sessionId)) return fail('SESSION_REQUIRED', '缺少当前会话标识，不能开始任务。')
    const session = this._session(sessionId, true)
    const previous = session.task
    if (previous && !previous.completed && (previous.attemptedDispatches > 0 || previous.activeIteration !== null)) {
      return fail('TASK_IN_PROGRESS', '当前仍有已启动或已消耗预算的任务；先交付并确认最终成稿，不能通过重新开始任务绕过预算。')
    }
    const live = this._readPolicy()
    const task = {
      taskId: `task-${++this.sequence}`,
      createdAt: this._stamp(),
      updatedAt: this._stamp(),
      completed: false,
      delivered: false,
      goalDraft: null,
      goal: null,
      goalHistory: [],
      goalVersion: 0,
      requirements: [],
      requirementSeq: 0,
      candidate: null,
      confirmedTestRequirements: null,
      profileSnapshot: null,
      iterationsStarted: 0,
      iterationsFinished: 0,
      attemptedDispatches: 0,
      planSeq: 0,
      requestSeq: 0,
      runSeq: 0,
      pendingRequest: null,
      pendingFinal: null,
      activeIteration: null,
      iterations: [],
      runs: [],
      failedPlanSignatures: [],
      lastPreflight: null,
      finalDraft: null,
      deliveredDraft: null,
      deliveredAt: null,
    }
    if (!live.error && live.configured && live.profile) task.profileSnapshot = copyIterationProfile(live.profile)
    session.task = task
    if (goalCard !== undefined) {
      const drafted = this.draftGoal(sessionId, goalCard)
      if (!drafted.ok) return drafted
      return { ...drafted, started: true, taskId: task.taskId }
    }
    return { ok: true, started: true, taskId: task.taskId, state: this._stateSummary(session), nextStep: this._nextStep(session, live) }
  }

  _updateGoalDraft(session, task, card) {
    const sameAsConfirmed = task.goal !== null && goalCardKey(task.goal) === goalCardKey(card)
    let changed = false
    if (task.goal !== null && !sameAsConfirmed) {
      task.goalHistory.push(clone(task.goal))
      task.goal = null
      task.pendingRequest = null
      task.confirmedTestRequirements = null
      task.pendingFinal = null
      if (task.activeIteration && !task.activeIteration.finished) {
        task.activeIteration.paused = true
        task.activeIteration.pausedReason = 'goal_changed'
        task.activeIteration.pausedAt = this._stamp()
      }
      for (const item of task.requirements) {
        if (item.status === 'active') {
          item.status = 'superseded'
          item.supersededBy = null
          item.updatedAt = this._stamp()
          item.supersededReason = 'goal_changed'
        }
      }
      changed = true
    }
    if (task.goalDraft && goalCardKey(task.goalDraft) !== goalCardKey(card)) changed = true
    task.goalDraft = clone(card)
    task.updatedAt = this._stamp()
    return changed
  }

  draftGoal(sessionId, goalCard) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付；新的优化请先调用 start_task。')
    const normalized = normalizeGoalCard(goalCard)
    if (!normalized.ok) return fail('INVALID_GOAL_CARD', `目标卡不完整：${normalized.errors.join('；')}`, { errors: normalized.errors })
    const changed = this._updateGoalDraft(found.session, task, normalized.value)
    const packet = makeGoalQuestion(normalized.value)
    return {
      ok: true,
      taskId: task.taskId,
      goalChanged: changed,
      paused: changed && (task.goalHistory.length > 0 || task.activeIteration?.paused === true),
      goalCard: clone(normalized.value),
      goalText: packet.goalText,
      askUserQuestion: packet.askUserQuestion,
      message: changed && task.goalHistory.length > 0
        ? '目标已改变，旧目标暂停且旧测试要求与未用许可失效。必须重新用提问工具确认目标卡；确认前不得写候选稿或调用模型测试。'
        : '目标卡已起草但尚未确认。必须调用 ask_user_question 原样提交这些问题；只有明确肯定才算确认。',
    }
  }

  confirmGoal(sessionId, { goalCard, askToolAnswer } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付；新的优化请先调用 start_task。')
    if (goalCard !== undefined) {
      const normalized = normalizeGoalCard(goalCard)
      if (!normalized.ok) return fail('INVALID_GOAL_CARD', `目标卡不完整：${normalized.errors.join('；')}`, { errors: normalized.errors })
      this._updateGoalDraft(found.session, task, normalized.value)
    }
    if (!task.goalDraft) return fail('GOAL_CARD_REQUIRED', '还没有起草目标卡；先调用 draft_goal 或向 confirm_goal 提供完整的四项目标卡。')
    const answer = parseAskToolAnswer(askToolAnswer, GOAL_QUESTION_ID)
    if (!answer.ok) {
      return fail('CONSENT_NOT_EXPLICIT', '没有拿到提问工具返回的明确答复，目标未确认；停止并说明，不要改用正文要求用户回复，也不要调用模型测试。', { confirmed: false, reason: answer.reason, nextStep: { action: 'stop', message: '目标未确认，禁止写候选稿和调用测试模型。' } })
    }
    if (answer.label !== GOAL_CONFIRM_LABEL) {
      task.goalDraft = null
      task.updatedAt = this._stamp()
      return { ok: true, confirmed: false, code: 'GOAL_NOT_CONFIRMED', message: '用户没有肯定目标卡；停止，不写候选稿、不调用测试模型。', state: this._stateSummary(found.session) }
    }
    const confirmed = {
      ...clone(task.goalDraft),
      confirmedAt: this._stamp(),
      confirmation: { selected: [GOAL_CONFIRM_LABEL], summary: '用户通过提问工具明确肯定目标卡' },
      goalVersion: task.goalVersion + 1,
    }
    task.goalVersion += 1
    task.goal = confirmed
    task.goalDraft = null
    task.updatedAt = this._stamp()
    return {
      ok: true,
      confirmed: true,
      goal: clone(confirmed),
      state: this._stateSummary(found.session),
      nextStep: this._nextStep(found.session),
    }
  }

  async selectProfile(sessionId, { profileId, askToolAnswer } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付；新的优化请先调用 start_task。')
    if (!task.goal) return fail('GOAL_NOT_CONFIRMED', '必须先通过提问工具确认目的、目标、约束和满意标准，才能读取或选择档位。')
    const live = this._readPolicy()
    if (live.error) return fail('INVALID_GLOBAL_SETTINGS', live.error)
    if (live.configured && live.profile) {
      if (task.profileSnapshot === null) task.profileSnapshot = copyIterationProfile(live.profile)
      return { ok: true, alreadyConfigured: true, selected: false, profileSnapshot: clone(task.profileSnapshot), message: '全局档位已设置，直接采用，不重复询问档位。', nextStep: this._nextStep(session, live) }
    }
    const profiles = Array.isArray(live.profiles) ? live.profiles : []
    const answer = parseAskToolAnswer(askToolAnswer, PROFILE_QUESTION_ID)
    if (!answer.ok) return fail('CONSENT_NOT_EXPLICIT', '用户没有明确选择档位；不要静默采用默认档，也不要调用模型测试。', { selected: false, reason: answer.reason, nextStep: { action: 'stop', message: '档位未确认，停止并等待用户明确选择。' } })
    const profile = profiles.find(item => normalizeOptionLabel(profileOptionLabel(item)) === answer.label)
    if (!profile) return fail('PROFILE_SELECTION_INVALID', '答复不是返回选项中的有效档位；停止，不采用任何档位、不调用模型。', { selected: false })
    if (profileId !== undefined && profileId !== profile.id) return fail('PROFILE_SELECTION_MISMATCH', 'profileId 与用户实际选择的档位不一致；以用户明确选择为准并停止核对。', { selected: false })
    const source = this._policySource()
    if (typeof source?.selectProfile !== 'function') return fail('PROFILE_PERSIST_FAILED', '当前运行环境不能保存全局档位；不要开始模型测试。', { selected: false })
    let persisted
    try { persisted = await source.selectProfile(profile.id) } catch (error) { persisted = { ok: false, error: String(error?.message ?? error) } }
    if (!persisted?.ok) return fail('PROFILE_PERSIST_FAILED', `保存全局档位失败：${persisted?.error ?? '设置未被接受'}。未开始任何模型测试。`, { selected: false })
    const after = this._readPolicy()
    if (after.error || !after.configured || after.profile?.id !== profile.id) return fail('PROFILE_PERSIST_FAILED', '全局档位保存后未验证到所选档位；未开始任何模型测试。', { selected: false })
    task.profileSnapshot = copyIterationProfile(after.profile)
    task.updatedAt = this._stamp()
    return {
      ok: true,
      selected: true,
      profileSnapshot: clone(task.profileSnapshot),
      budgetSummary: budgetSummary(after.profile),
      state: this._stateSummary(session),
      nextStep: this._nextStep(session, after),
    }
  }

  updateRequirements(sessionId, { operations } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付；新的优化请先调用 start_task。')
    if (!task.goal) return fail('GOAL_NOT_CONFIRMED', '需求台账属于已确认目标；先确认目标卡。')
    if (!Array.isArray(operations) || operations.length === 0) return fail('INVALID_REQUIREMENTS', 'operations 必须是非空数组。')
    const next = clone(task.requirements)
    let seq = task.requirementSeq
    const now = this._stamp()
    for (const [index, operation] of operations.entries()) {
      if (!isPlainObject(operation) || typeof operation.op !== 'string') return fail('INVALID_REQUIREMENTS', `operations[${index}] 格式无效。`)
      if (operation.op === 'add') {
        if (!nonEmptyString(operation.source) || !nonEmptyString(operation.statement) || !nonEmptyString(operation.scope)) {
          return fail('INVALID_REQUIREMENTS', `operations[${index}] 缺少 source、statement 或 scope。`)
        }
        const supersedes = operation.supersedes === undefined ? [] : Array.isArray(operation.supersedes) ? operation.supersedes : [operation.supersedes]
        for (const id of supersedes) {
          const old = next.find(item => item.id === id)
          if (!old || old.status !== 'active') return fail('INVALID_REQUIREMENTS', `operations[${index}] 要替代的旧要求不是 active：${id}`)
        }
        const id = `req-${++seq}`
        const evidence = typeof operation.candidateEvidence === 'string' ? operation.candidateEvidence.trim() : ''
        const entry = {
          id,
          source: operation.source.trim(),
          statement: operation.statement.trim(),
          status: 'active',
          scope: operation.scope.trim(),
          candidateEvidence: evidence,
          gap: operation.gap === true || evidence === '',
          createdAt: now,
          updatedAt: now,
        }
        for (const oldId of new Set(supersedes)) {
          const old = next.find(item => item.id === oldId)
          old.status = 'superseded'
          old.supersededBy = id
          old.updatedAt = now
        }
        next.push(entry)
      } else if (operation.op === 'set_evidence') {
        const item = next.find(entry => entry.id === operation.id)
        if (!item) return fail('INVALID_REQUIREMENTS', `找不到要求 ${operation.id}。`)
        if (!nonEmptyString(operation.candidateEvidence) || operation.gap === true) {
          item.candidateEvidence = typeof operation.candidateEvidence === 'string' ? operation.candidateEvidence.trim() : ''
          item.gap = true
        } else {
          item.candidateEvidence = operation.candidateEvidence.trim()
          item.gap = false
        }
        item.updatedAt = now
      } else if (operation.op === 'supersede') {
        const item = next.find(entry => entry.id === operation.id)
        if (!item || item.status !== 'active') return fail('INVALID_REQUIREMENTS', `只能替代 active 要求：${operation.id}`)
        item.status = 'superseded'
        item.supersededBy = typeof operation.by === 'string' ? operation.by : null
        item.updatedAt = now
      } else if (operation.op === 'reject') {
        const item = next.find(entry => entry.id === operation.id)
        if (!item || item.status !== 'active') return fail('INVALID_REQUIREMENTS', `只能拒绝 active 要求：${operation.id}`)
        item.status = 'rejected'
        item.updatedAt = now
      } else {
        return fail('INVALID_REQUIREMENTS', `不支持的台账操作：${operation.op}`)
      }
    }
    task.requirements = next
    task.requirementSeq = seq
    task.updatedAt = now
    const mutating = operations.some(operation => ['add', 'supersede', 'reject'].includes(operation.op))
    let paused = false
    if (mutating && task.activeIteration && !task.activeIteration.finished && !task.activeIteration.paused) {
      task.activeIteration.paused = true
      task.activeIteration.pausedReason = 'requirements_changed'
      task.activeIteration.pausedAt = now
      paused = true
    }
    const unresolved = task.requirements.filter(item => item.status === 'active' && (item.gap || !nonEmptyString(item.candidateEvidence)))
    return {
      ok: true,
      requirements: clone(task.requirements),
      activeCount: task.requirements.filter(item => item.status === 'active').length,
      unresolvedRequirementIds: unresolved.map(item => item.id),
      paused,
      message: paused
        ? '测试中需求台账发生变化，当前计划已暂停，旧测试许可不能继续用于新要求；先收束本次迭代，再重新评估候选和预算。'
        : '台账只核对来源、状态和落实位置；语义是否真正落实由候选自检与用户判断，程序不替模型判定质量。',
      nextStep: this._nextStep(found.session),
    }
  }

  _normalizeCandidate(raw, systemPrompt) {
    if (!isPlainObject(raw)) return { errors: ['candidate must be an object with version and content or sha256'] }
    const errors = []
    const version = typeof raw.version === 'string' ? raw.version.trim() : ''
    if (version === '') errors.push('candidate.version is required')
    let content = typeof raw.content === 'string' && raw.content.trim() !== '' ? raw.content : null
    if (raw.content !== undefined && content === null) errors.push('candidate.content must be a non-empty string when present')
    if (content === null && nonEmptyString(systemPrompt)) content = systemPrompt
    let sha256 = typeof raw.sha256 === 'string' ? raw.sha256.trim().toLowerCase() : ''
    if (sha256 !== '' && !/^[0-9a-f]{64}$/.test(sha256)) errors.push('candidate.sha256 must be a 64-character hex digest when present')
    if (content !== null) {
      const computed = sha256Hex(content)
      if (sha256 !== '' && sha256 !== computed) errors.push('candidate.sha256 does not match candidate content')
      sha256 = computed
    }
    if (content === null) errors.push('candidate.content (or systemPrompt) is required so the candidate exists, can be hashed, and can be executed by the runner')
    return errors.length > 0 ? { errors } : { candidate: { version, sha256, ...(content !== null ? { content } : {}) } }
  }

  _normalizeCases(rawCases) {
    const errors = []
    const cases = []
    if (!Array.isArray(rawCases) || rawCases.length === 0) return { errors: ['cases must be a non-empty array'], cases: [] }
    const ids = new Set()
    rawCases.forEach((raw, index) => {
      const at = `cases[${index}]`
      if (!isPlainObject(raw)) { errors.push(`${at} must be an object`); return }
      const id = typeof raw.id === 'string' ? raw.id.trim() : ''
      const title = typeof raw.title === 'string' ? raw.title.trim() : ''
      const userInput = typeof raw.userInput === 'string' ? raw.userInput.trim() : ''
      const context = typeof raw.context === 'string' ? raw.context.trim() : ''
      const expectedObservable = typeof raw.expectedObservable === 'string' ? raw.expectedObservable.trim() : ''
      const unexpectedObservable = typeof raw.unexpectedObservable === 'string' ? raw.unexpectedObservable.trim() : ''
      const materials = Array.isArray(raw.materials) ? raw.materials.map(item => typeof item === 'string' ? item.trim() : '').filter(Boolean) : []
      const missingMaterialExpectation = typeof raw.missingMaterialExpectation === 'string' ? raw.missingMaterialExpectation.trim() : ''
      if (id === '') errors.push(`${at}.id is required`)
      else if (ids.has(id)) errors.push(`${at}.id duplicates ${JSON.stringify(id)}`)
      else ids.add(id)
      if (title === '') errors.push(`${at}.title is required (everyday-language scenario title)`)
      if (userInput === '') errors.push(`${at}.userInput is required`)
      if (context === '') errors.push(`${at}.context is required`)
      if (!Array.isArray(raw.materials) || raw.materials.some(item => typeof item !== 'string' || item.trim() === '')) errors.push(`${at}.materials must be an array of non-empty strings`)
      if (expectedObservable === '') errors.push(`${at}.expectedObservable is required`)
      if (unexpectedObservable === '') errors.push(`${at}.unexpectedObservable is required`)
      if (materials.length === 0 && missingMaterialExpectation === '') errors.push(`${at}.missingMaterialExpectation is required when materials is empty`)
      cases.push({
        id, title, input: userInput, userInput, context, materials, expectedObservable, unexpectedObservable,
        ...(missingMaterialExpectation !== '' ? { missingMaterialExpectation } : {}),
      })
    })
    return { errors, cases }
  }

  _confirmRequirements(task, pending, confirmedBy) {
    if (task.confirmedTestRequirements === null) {
      task.confirmedTestRequirements = {
        ...clone(pending.plan.testRequirements),
        confirmedAt: this._stamp(),
        requestId: pending.requestId,
        confirmedBy,
      }
    }
  }

  _testAuthorizationPacket(task, plan, kind = 'candidate') {
    const snapshot = task.profileSnapshot
    const attempted = task.attemptedDispatches
    const budgetText = formatRequestBudget(snapshot, { attempted, requested: plan.maxCalls })
    if (kind === 'candidate') {
      const card = {
        title: '测试确认单',
        objective: plan.objectiveSummary,
        candidate: { version: plan.candidate.version, sha256: plan.candidate.sha256 },
        scenarios: clone(plan.cases),
        caseCount: plan.cases.length,
        testSettings: {
          model: clone(plan.model),
          runsPerCase: plan.runsPerCase,
          iterations: plan.iterations,
          retryLimit: plan.retryLimit,
          maxIterations: snapshot.maxIterations,
          acceptanceDimensions: clone(plan.acceptanceDimensions),
        },
        requestedCalls: plan.maxCalls,
        baseCalls: plan.baseCalls,
        budgetSummary: budgetText,
      }
      const text = confirmationText(card)
      const question = {
        id: TEST_AUTHORIZATION_QUESTION_ID,
        header: '确认测试计划',
        question: `请确认下面的测试确认单。预算数字由工作流生成，请直接引用，不要自行重算另一套。\n\n${text}`,
        options: [
          { label: recommended(AUTH_SINGLE_LABEL), description: `只授权本次确认单列出的 ${plan.baseCalls} 次初始测试；补测、重试、下一轮迭代和新增用例都必须重新征求同意。` },
          { label: AUTH_SESSION_LABEL, description: '仅当前会话内后续按已确认测试要求自动运行；新会话或重载后失效，不改变全局免打扰设置。' },
          { label: AUTH_ALWAYS_LABEL, description: '会写入全局设置：以后各会话不再逐次征求测试许可；仍会先确认目标和最终成稿，到预算即停，可随时在设置页关闭。' },
          { label: AUTH_DECLINE_LABEL, description: '不授权任何测试调用，当前不开始模型测试。' },
        ],
        multi_select: false,
      }
      return { card, text, budgetSummary: budgetText, question: { ...question, question: question.question.replace('预算数字由工作流生成，请直接引用，不要自行重算另一套。\n\n', '') } }
    }
    const targetRun = plan.targetRun
    const card = {
      title: '重试确认单',
      reason: plan.reason,
      caseTitle: plan.caseTitle,
      userInput: plan.userInput,
      targetRunId: targetRun.runId,
      requestedCalls: 1,
      budgetSummary: budgetText,
    }
    const text = candidateText(card)
    const question = {
      id: TEST_AUTHORIZATION_QUESTION_ID,
      header: '确认是否重试',
      question: `请确认下面的重试确认单。\n\n${text}`,
      options: [
        { label: recommended(RETRY_STOP_LABEL), description: '不追加调用，先查看已有结果和失败信息，再决定是否继续。' },
        { label: RETRY_SINGLE_LABEL, description: '只授权本次补测 1 次调用；若再失败或需要更多补测，仍需重新确认。' },
        { label: AUTH_SESSION_LABEL, description: '仅当前会话内后续按已确认测试要求自动运行；新会话或重载后失效，不改变全局免打扰设置。' },
        { label: AUTH_ALWAYS_LABEL, description: '写入全局免打扰设置，以后在预算内自动运行；仍确认目标和最终成稿，可随时在设置页关闭。' },
      ],
      multi_select: false,
    }
    return { card, text, budgetSummary: budgetText, question }
  }

  prepareTestPlan(sessionId, rawPlan) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付；新的优化请先调用 start_task。')
    if (!task.goal) return fail('GOAL_NOT_CONFIRMED', '未通过预检：目的与目标未由提问工具明确确认，禁止生成候选测试计划。')
    if (task.pendingFinal) return fail('FINAL_CONFIRMATION_PENDING', '正在等待最终成稿确认；若要继续测试请先处理最终确认。')
    if (!task.profileSnapshot) return fail('PROFILE_NOT_SELECTED', '未通过预检：还没有已确认并快照的全局档位。')
    if (task.activeIteration && !task.activeIteration.finished) return fail('ITERATION_IN_PROGRESS', '当前迭代尚未结束，不能并行申请新计划。')
    const snapshot = task.profileSnapshot
    const maximum = maxIterationCalls(snapshot)
    if (task.iterationsStarted >= snapshot.maxIterations) return fail('ITERATION_LIMIT', `已达到档位快照的最多 ${snapshot.maxIterations} 次迭代上限，拒绝追加。`)
    if (!isPlainObject(rawPlan)) return fail('PREFLIGHT_FAILED', '未通过预检：plan 必须是对象。', { preflight: { passed: false, errors: ['plan must be an object'] } })

    const errors = []
    const checks = []
    const live = this._readPolicy()
    const auto = live.autoIterateWithoutAsking === true || session.sessionAuthorized === true
    const autoReason = live.autoIterateWithoutAsking === true ? 'global_dnd' : session.sessionAuthorized === true ? 'session' : null

    if (!nonEmptyString(rawPlan.objectiveSummary)) errors.push('objectiveSummary is required and must reference the confirmed purpose/goal')
    const candidateResult = this._normalizeCandidate(rawPlan.candidate, rawPlan.systemPrompt)
    if (candidateResult.errors) errors.push(...candidateResult.errors)
    const caseResult = this._normalizeCases(rawPlan.cases)
    errors.push(...caseResult.errors)
    if (caseResult.cases.length > snapshot.casesMax) errors.push(`cases count ${caseResult.cases.length} exceeds profileSnapshot.casesMax ${snapshot.casesMax}`)
    if (rawPlan.runsPerCase !== undefined && rawPlan.runsPerCase !== snapshot.runsPerCase) errors.push(`runsPerCase must equal snapshot value ${snapshot.runsPerCase}`)
    if (rawPlan.maxIterations !== undefined && rawPlan.maxIterations !== snapshot.maxIterations) errors.push(`maxIterations must equal snapshot value ${snapshot.maxIterations}`)
    if (rawPlan.iterations !== undefined && rawPlan.iterations !== 1) errors.push('iterations must be omitted or 1; each authorized batch targets one iteration')
    const retryLimit = rawPlan.retryLimit === undefined ? 0 : rawPlan.retryLimit
    if (!Number.isSafeInteger(retryLimit) || retryLimit < 0) errors.push('retryLimit must be a non-negative integer')
    if (typeof retryLimit === 'number' && retryLimit > 0 && !auto) errors.push('retryLimit > 0 requires active DND or session authorization; otherwise request each retry separately')
    const model = isPlainObject(rawPlan.model) ? {
      provider: rawPlan.model.provider,
      model: rawPlan.model.model,
      temperature: rawPlan.model.temperature,
      ...(rawPlan.model.reasoningEffort !== undefined ? { reasoningEffort: rawPlan.model.reasoningEffort } : {}),
      maxTokens: rawPlan.model.maxTokens,
    } : rawPlan.model
    const acceptanceDimensions = rawPlan.acceptanceDimensions === undefined
      ? ['用户可见行为是否解决已确认的真实问题并符合满意标准']
      : normalizeTextList(rawPlan.acceptanceDimensions)
    if (acceptanceDimensions.length === 0) errors.push('acceptanceDimensions must be a non-empty string array when provided')

    if (caseResult.cases.length > 0 && Number.isSafeInteger(maximum) && Number.isSafeInteger(retryLimit) && retryLimit >= 0) {
      const baseCalls = caseResult.cases.length * snapshot.runsPerCase
      const requested = baseCalls * (1 + retryLimit)
      if (!Number.isSafeInteger(requested) || requested > maximum) errors.push(`requested calls ${requested} exceed snapshot maximum ${maximum}`)
      if (task.attemptedDispatches + requested > maximum) errors.push(`requested calls ${requested} plus already used ${task.attemptedDispatches} exceed remaining budget ${maximum - task.attemptedDispatches}`)
      if (rawPlan.maxCalls !== undefined && rawPlan.maxCalls !== requested) errors.push(`maxCalls must equal ${requested} for ${caseResult.cases.length} cases × ${snapshot.runsPerCase} runs × 1 iteration × (1 + ${retryLimit} retries)`)
    }

    const unresolved = task.requirements.filter(item => item.status === 'active' && (item.gap || !nonEmptyString(item.candidateEvidence)))
    checks.push({ name: 'goal_confirmed', passed: task.goal !== null && ['purpose', 'goal'].every(key => nonEmptyString(task.goal[key])) && task.goal.constraints.length > 0 && task.goal.acceptance.length > 0 })
    checks.push({ name: 'requirements_evidence_complete', passed: unresolved.length === 0 })
    if (unresolved.length > 0) errors.push(`active requirements lack candidateEvidence or are marked gap: ${unresolved.map(item => item.id).join(', ')}`)

    let requestedCalls = null
    let baseCalls = null
    let plan = null
    let preflight = null
    if (candidateResult.candidate && model !== undefined && caseResult.errors.length === 0 && Number.isSafeInteger(retryLimit) && retryLimit >= 0) {
      baseCalls = caseResult.cases.length * snapshot.runsPerCase
      requestedCalls = baseCalls * (1 + retryLimit)
      const casesHash = sha256Hex(stableStringify(caseResult.cases))
      const testRequirements = {
        version: 1,
        casesHash,
        hashes: {
          cases: casesHash,
          model: sha256Hex(stableStringify(model)),
          acceptanceDimensions: sha256Hex(stableStringify(acceptanceDimensions)),
        },
        cases: clone(caseResult.cases),
        model: clone(model),
        runsPerCase: snapshot.runsPerCase,
        maxIterations: snapshot.maxIterations,
        acceptanceDimensions: clone(acceptanceDimensions),
      }
      testRequirements.hash = sha256Hex(stableStringify({
        cases: testRequirements.cases,
        model: testRequirements.model,
        runsPerCase: testRequirements.runsPerCase,
        maxIterations: testRequirements.maxIterations,
        acceptanceDimensions: testRequirements.acceptanceDimensions,
      }))
      if (task.confirmedTestRequirements !== null && task.confirmedTestRequirements.hash !== testRequirements.hash) {
        errors.push('TEST_REQUIREMENTS_CHANGED: confirmed cases, model, parameters or acceptance dimensions cannot be silently changed; keep the confirmed requirements or start a new task with explicit user agreement')
      }
      const signature = sha256Hex(stableStringify({ candidateSha256: candidateResult.candidate.sha256, testRequirementsHash: testRequirements.hash }))
      if (task.failedPlanSignatures.includes(signature) && !nonEmptyString(rawPlan.newApproach)) {
        errors.push('REPEATED_FAILED_PLAN: this same candidate and test plan already failed; change the candidate/cases or explain the new approach before asking again')
      }
      const planId = nonEmptyString(rawPlan.planId) ? rawPlan.planId.trim() : `plan-${task.taskId}-${task.planSeq + 1}`
      const existingIds = new Set([...task.iterations.map(item => item.planId), task.pendingRequest?.planId].filter(Boolean))
      if (existingIds.has(planId)) errors.push(`DUPLICATE_PLAN_ID: ${planId} was already used in this task`)
      if (Number.isSafeInteger(requestedCalls) && Number.isFinite(maximum) && requestedCalls > maximum) errors.push(`requested calls ${requestedCalls} exceed budget ${maximum}`)
      plan = {
        planId,
        objectiveSummary: typeof rawPlan.objectiveSummary === 'string' ? rawPlan.objectiveSummary.trim() : '',
        profileSnapshot: clone(snapshot),
        candidate: clone(candidateResult.candidate),
        cases: clone(caseResult.cases),
        model: isPlainObject(model) ? clone(model) : model,
        runsPerCase: snapshot.runsPerCase,
        maxIterations: snapshot.maxIterations,
        iterations: 1,
        baseCalls,
        retryLimit,
        maxCalls: requestedCalls,
        acceptanceDimensions: clone(acceptanceDimensions),
        testRequirements,
        signature,
        newApproach: typeof rawPlan.newApproach === 'string' ? rawPlan.newApproach.trim() : '',
        ...(rawPlan.tools !== undefined ? { tools: clone(rawPlan.tools) } : {}),
        ...(rawPlan.toolChoice !== undefined ? { toolChoice: clone(rawPlan.toolChoice) } : {}),
        ...(rawPlan.protocolFixture !== undefined ? { protocolFixture: clone(rawPlan.protocolFixture) } : {}),
      }
      if (candidateResult.candidate.content !== undefined) plan.systemPrompt = candidateResult.candidate.content
      const planErrors = validateTestPlan(plan)
      const protocolErrors = validatePlanProtocol(plan, rawPlan.protocolFixture ?? DEFAULT_PROTOCOL_FIXTURE)
      for (const item of planErrors) if (!errors.includes(item)) errors.push(item)
      for (const item of protocolErrors) if (!errors.includes(item)) errors.push(item)
      checks.push({ name: 'case_fields_complete', passed: caseResult.errors.length === 0 })
      checks.push({ name: 'candidate_version_and_hash_fixed', passed: (candidateResult.errors?.length ?? 0) === 0 })
      checks.push({ name: 'plan_shape_and_budget', passed: planErrors.length === 0 })
      checks.push({ name: 'local_protocol_fixture', passed: protocolErrors.length === 0 })
      checks.push({ name: 'test_requirements_unchanged', passed: task.confirmedTestRequirements === null || task.confirmedTestRequirements.hash === testRequirements.hash })
      checks.push({ name: 'not_a_repeated_failed_plan', passed: !task.failedPlanSignatures.includes(signature) || nonEmptyString(rawPlan.newApproach) })
    }
    preflight = { passed: errors.length === 0, errors: [...new Set(errors)], checks }
    task.lastPreflight = clone(preflight)
    if (!preflight.passed) {
      return fail('PREFLIGHT_FAILED', `未通过预检，未生成测试许可，也不会调用模型：${preflight.errors.join('；')}`, { preflight, attemptedDispatches: task.attemptedDispatches })
    }
    const planId = plan.planId
    task.planSeq += 1
    task.candidate = { version: plan.candidate.version, sha256: plan.candidate.sha256 }
    const pending = {
      kind: 'candidate',
      requestId: planId,
      planId,
      status: auto ? 'authorized' : 'pending',
      createdAt: this._stamp(),
      plan: clone(plan),
      question: null,
      askUserQuestion: null,
      grant: null,
    }
    const packet = this._testAuthorizationPacket(task, plan, 'candidate')
    pending.confirmationCard = packet.card
    pending.budgetSummary = packet.budgetSummary
    pending.userTexts = { scenarioExplanations: plan.cases.map(scenarioText), budgetSummary: packet.budgetSummary, confirmationText: packet.text }
    pending.question = packet.question
    pending.askUserQuestion = { questions: [packet.question] }
    if (auto) {
      pending.grant = { grantId: `grant-${task.taskId}-${planId}`, kind: 'candidate', mode: 'auto', maxCalls: plan.maxCalls, baseCalls: plan.baseCalls, callsUsed: 0, authorizedAt: this._stamp(), authorization: autoReason }
      this._confirmRequirements(task, pending, autoReason)
    }
    if (task.pendingRequest?.status === 'pending' || task.pendingRequest?.status === 'authorized') task.pendingRequest.status = 'superseded'
    task.pendingRequest = pending
    task.updatedAt = this._stamp()
    return {
      ok: true,
      planId,
      preflight: clone(preflight),
      confirmationCard: clone(packet.card),
      userTexts: clone(pending.userTexts),
      budgetSummary: packet.budgetSummary,
      requestedCalls: plan.maxCalls,
      baseCalls: plan.baseCalls,
      authorization: auto
        ? { required: false, reason: autoReason, message: '已有免打扰或会话授权，不需要再次询问测试许可；仍受本确认单预算与预检约束。' }
        : { required: true, message: '尚未获得本次测试许可。必须用 ask_user_question 原样提交返回的问题，再调用 record_test_authorization。' },
      ...(auto ? {} : { askUserQuestion: clone(pending.askUserQuestion) }),
      state: this._stateSummary(session),
      nextStep: this._nextStep(session, live),
    }
  }

  async recordTestAuthorization(sessionId, { requestId, askToolAnswer } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付；新的优化请先调用 start_task。')
    const pending = task.pendingRequest
    if (!pending || pending.status !== 'pending') return fail('NO_PENDING_AUTHORIZATION', '没有等待用户答复的测试或重试许可请求。')
    if (!nonEmptyString(requestId) || requestId !== pending.requestId) return fail('AUTHORIZATION_REQUEST_MISMATCH', `requestId 必须与当前待确认请求一致：${pending.requestId}`)
    const answer = parseAskToolAnswer(askToolAnswer, TEST_AUTHORIZATION_QUESTION_ID)
    if (!answer.ok) {
      pending.status = 'rejected'
      pending.rejectedReason = answer.reason
      task.updatedAt = this._stamp()
      return fail('CONSENT_NOT_EXPLICIT', '没有拿到提问工具返回的明确许可答复（跳过、取消、模糊或工具失败都不算同意）；停止，不调用测试模型，也不要改用正文要求手动回复。', { authorized: false, reason: answer.reason, nextStep: { action: 'stop', message: '未获许可，零模型调用。' } })
    }
    const isRetry = pending.kind === 'retry'
    const declineLabel = isRetry ? RETRY_STOP_LABEL : AUTH_DECLINE_LABEL
    const singleLabel = isRetry ? RETRY_SINGLE_LABEL : AUTH_SINGLE_LABEL
    const valid = [singleLabel, AUTH_SESSION_LABEL, AUTH_ALWAYS_LABEL, declineLabel]
    if (!valid.includes(answer.label)) {
      pending.status = 'rejected'
      pending.rejectedReason = 'invalid_label'
      task.updatedAt = this._stamp()
      return fail('CONSENT_NOT_EXPLICIT', '答复不是确认单中的互斥选项，不算许可；停止，不调用测试模型。', { authorized: false, nextStep: { action: 'stop', message: '未获许可，零模型调用。' } })
    }
    if (answer.label === declineLabel) {
      pending.status = 'rejected'
      pending.rejectedReason = 'declined'
      task.updatedAt = this._stamp()
      return {
        ok: true,
        authorized: false,
        status: 'declined',
        requestId: pending.requestId,
        message: '用户没有授权；停止，不调用测试模型。',
        state: this._stateSummary(session),
        nextStep: { action: 'stop', message: '用户拒绝或选择先停下；零模型调用。' },
      }
    }
    let mode = 'single'
    let authorization = 'single'
    if (answer.label === AUTH_SESSION_LABEL) {
      session.sessionAuthorized = true
      mode = 'auto'
      authorization = 'session'
    } else if (answer.label === AUTH_ALWAYS_LABEL) {
      const source = this._policySource()
      let persisted
      if (typeof source?.enableAutoIterate !== 'function') persisted = { ok: false, error: '当前运行环境不能保存全局免打扰设置' }
      else {
        try { persisted = await source.enableAutoIterate() } catch (error) { persisted = { ok: false, error: String(error?.message ?? error) } }
      }
      if (!persisted?.ok) {
        pending.status = 'rejected'
        pending.rejectedReason = 'dnd_persist_failed'
        task.updatedAt = this._stamp()
        return fail('DND_PERSIST_FAILED', `没有保存全局免打扰设置：${persisted?.error ?? '设置未被接受'}。不算授权，未调用任何模型。`, { authorized: false, nextStep: { action: 'stop', message: '设置保存失败，停止并如实说明。' } })
      }
      const after = this._readPolicy()
      if (after.error || after.autoIterateWithoutAsking !== true) {
        pending.status = 'rejected'
        pending.rejectedReason = 'dnd_persist_unverified'
        return fail('DND_PERSIST_FAILED', '全局免打扰保存后未验证为开启；不算授权，未调用任何模型。', { authorized: false })
      }
      mode = 'auto'
      authorization = 'global_dnd'
    }
    if (isRetry) {
      const active = task.activeIteration
      if (!active || active.finished || active.paused) return fail('RETRY_TARGET_UNAVAILABLE', '重试所针对的迭代已结束、暂停或不存在，不能用旧许可调用模型。')
      const grant = {
        grantId: `grant-${task.taskId}-${pending.requestId}`,
        kind: 'retry',
        caseId: pending.caseId,
        targetRunId: pending.targetRunId,
        iteration: active.iteration,
        mode,
        maxCalls: 1,
        callsUsed: 0,
        authorizedAt: this._stamp(),
        authorization,
      }
      active.retryGrants.push(grant)
      pending.grant = grant
      pending.status = 'authorized'
    } else {
      const plan = pending.plan
      const grant = {
        grantId: `grant-${task.taskId}-${pending.planId}`,
        kind: 'candidate',
        planId: pending.planId,
        mode,
        maxCalls: mode === 'single' ? plan.baseCalls : plan.maxCalls,
        baseCalls: plan.baseCalls,
        callsUsed: 0,
        authorizedAt: this._stamp(),
        authorization,
      }
      pending.grant = grant
      pending.status = 'authorized'
      this._confirmRequirements(task, pending, authorization)
    }
    task.updatedAt = this._stamp()
    return {
      ok: true,
      authorized: true,
      status: 'authorized',
      requestId: pending.requestId,
      authorization,
      authorizedScope: mode === 'single' ? (isRetry ? 'retry_once' : 'one_run') : authorization === 'session' ? 'session' : 'global_dnd',
      grant: clone(pending.grant),
      autoIterateWithoutAsking: authorization === 'global_dnd' ? true : this._readPolicy().autoIterateWithoutAsking === true,
      sessionAuthorized: session.sessionAuthorized === true,
      confirmedTestRequirements: task.confirmedTestRequirements ? clone(task.confirmedTestRequirements) : null,
      message: isRetry
        ? (mode === 'auto' ? '重试已获准；该许可只覆盖本次 1 次重试调用，且计入总预算。' : '仅本次重试获准；只覆盖这 1 次调用，若需再次重试继续单独确认。')
        : (mode === 'single' ? `只获准本次列出的 ${pending.plan.baseCalls} 次初始调用；后续迭代、补测、重试需另行确认。` : authorization === 'session' ? '本会话内已获自动运行授权；全局免打扰仍保持关闭，新会话或重载后需要重新授权。' : '已保存全局免打扰设置；后续按全局档位预算自动运行，仍会确认目标和最终成稿。'),
      state: this._stateSummary(session),
      nextStep: this._nextStep(session),
    }
  }

  beginIteration(sessionId, { planId } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付；新的优化请先调用 start_task。')
    if (!task.goal) return fail('GOAL_NOT_CONFIRMED', '没有已确认的目标，beginIteration 被拒绝。')
    if (!task.profileSnapshot) return fail('PROFILE_NOT_SELECTED', '没有已确认的全局档位快照，beginIteration 被拒绝。')
    if (task.activeIteration && !task.activeIteration.finished) return fail('ITERATION_IN_PROGRESS', '已经有一个尚未结束的迭代。')
    const pending = task.pendingRequest
    if (!pending || pending.kind !== 'candidate') return fail('NO_TEST_PLAN', '没有已完成预检的候选测试计划。')
    if (nonEmptyString(planId) && pending.planId !== planId) return fail('PLAN_ID_MISMATCH', `当前计划是 ${pending.planId}，不是 ${planId}。`)
    if (pending.status === 'rejected') return fail('AUTHORIZATION_REQUIRED', '用户未授权这次测试，beginIteration 被拒绝；零调用。')
    if (pending.status !== 'pending' && pending.status !== 'authorized') return fail('PLAN_NOT_AVAILABLE', `当前测试计划状态为 ${pending.status}，不能开始。`)
    const live = this._readPolicy()
    if (pending.status === 'authorized' && pending.grant?.mode === 'auto' && pending.grant?.authorization === 'global_dnd'
      && live.autoIterateWithoutAsking !== true && session.sessionAuthorized !== true) {
      pending.status = 'pending'
      pending.grant = null
      task.confirmedTestRequirements = null
      return fail('AUTHORIZATION_REQUIRED', '全局免打扰在此次测试开始前已关闭；之前的自动准备不能替代用户许可，请用提问工具确认返回的测试确认单。', { nextStep: this._nextStep(session, live) })
    }
    if (pending.status === 'pending') {
      const auto = live.autoIterateWithoutAsking === true || session.sessionAuthorized === true
      if (!auto) {
        return fail('AUTHORIZATION_REQUIRED', '没有全局免打扰，也没有本会话授权；必须先通过提问工具取得本次许可，beginIteration 被拒绝。', { nextStep: this._nextStep(session, live) })
      }
      pending.status = 'authorized'
      pending.grant = { grantId: `grant-${task.taskId}-${pending.planId}`, kind: 'candidate', mode: 'auto', maxCalls: pending.plan.maxCalls, baseCalls: pending.plan.baseCalls, callsUsed: 0, authorizedAt: this._stamp(), authorization: live.autoIterateWithoutAsking === true ? 'global_dnd' : 'session' }
      this._confirmRequirements(task, pending, pending.grant.authorization)
    }
    if (!pending.plan?.testRequirements || !pending.grant) return fail('PLAN_NOT_AVAILABLE', '测试计划缺少冻结的需求或授权。')
    if (!task.confirmedTestRequirements || task.confirmedTestRequirements.hash !== pending.plan.testRequirements.hash) {
      return fail('TEST_REQUIREMENTS_UNCONFIRMED', '测试要求尚未随用户许可固化，beginIteration 被拒绝。')
    }
    const snapshot = task.profileSnapshot
    if (pending.plan.profileSnapshot.casesMax !== snapshot.casesMax
      || pending.plan.profileSnapshot.runsPerCase !== snapshot.runsPerCase
      || pending.plan.profileSnapshot.maxIterations !== snapshot.maxIterations
      || pending.plan.profileSnapshot.id !== snapshot.id) {
      return fail('PROFILE_SNAPSHOT_MISMATCH', '计划的档位快照与任务冻结快照不一致，请重新预检。')
    }
    if (task.iterationsStarted >= snapshot.maxIterations) return fail('ITERATION_LIMIT', `已达到快照的最多 ${snapshot.maxIterations} 次迭代，拒绝开始下一轮。`)
    const maximum = maxIterationCalls(snapshot)
    if (task.attemptedDispatches + pending.plan.maxCalls > maximum) {
      return fail('BUDGET_EXCEEDED', `剩余预算 ${maximum - task.attemptedDispatches} 次不足以覆盖本计划的 ${pending.plan.maxCalls} 次上限；拒绝并请重新申请，不自动加预算。`)
    }
    const active = {
      iteration: task.iterationsStarted + 1,
      planId: pending.planId,
      plan: clone(pending.plan),
      profileSnapshot: clone(snapshot),
      grant: pending.grant,
      retryGrants: [],
      startedAt: this._stamp(),
      finished: false,
      finishedAt: null,
      paused: false,
      pausedReason: null,
      conclusion: null,
      runs: [],
      maxCalls: maximum,
    }
    task.iterationsStarted += 1
    task.activeIteration = active
    task.iterations.push(active)
    pending.status = 'active'
    pending.grant.planId = pending.planId
    task.updatedAt = this._stamp()
    return {
      ok: true,
      iteration: active.iteration,
      planId: active.planId,
      profileSnapshot: clone(snapshot),
      grant: clone(pending.grant),
      confirmedTestRequirements: clone(task.confirmedTestRequirements),
      budgetSummary: formatRequestBudget(snapshot, { attempted: task.attemptedDispatches, requested: pending.plan.maxCalls }),
      message: '档位快照、测试要求与本轮授权已冻结。每次真实调用前必须 reserve_run；运行中改全局设置只影响下一次新任务。',
      state: this._stateSummary(session),
      nextStep: this._nextStep(session, live),
    }
  }

  reserveRun(sessionId, { caseId, retryOf, planId } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { task } = found
    if (task.completed) return fail('TASK_COMPLETED', '任务已交付，不能再预占测试调用。')
    const active = task.activeIteration
    if (!active) return fail('NO_ACTIVE_ITERATION', '没有正在进行的迭代；先完成预检、许可和 begin_iteration。')
    if (active.finished) return fail('ITERATION_FINISHED', '当前迭代已结束，不能继续预占或执行旧计划。')
    if (active.paused) return fail('ITERATION_PAUSED', '当前计划已暂停（目标或需求发生变化），旧许可不能继续用于新要求；先结束本次迭代并重新评估。')
    if (nonEmptyString(planId) && planId !== active.planId) return fail('PLAN_ID_MISMATCH', `当前进行中的计划是 ${active.planId}，不是 ${planId}。`)
    if (!nonEmptyString(caseId) || !active.plan.cases.some(item => item.id === caseId)) return fail('UNKNOWN_CASE', 'caseId 不在已获准的测试计划中，拒绝临时增加或替换用例。')
    const maximum = maxIterationCalls(active.profileSnapshot)
    if (task.attemptedDispatches >= maximum) return fail('BUDGET_EXCEEDED', `已达到档位快照的最多 ${maximum} 次调用上限，拒绝继续，不自动增加预算。`)
    let grant
    let isRetry = false
    let attempt = 1
    let retryRootId = null
    let previous = null
    if (retryOf !== undefined) {
      if (!nonEmptyString(retryOf)) return fail('UNKNOWN_RUN_TO_RETRY', 'retryOf 必须是已记录失败的基础设施调用 runId。')
      previous = active.runs.find(item => item.runId === retryOf)
      if (!previous) return fail('UNKNOWN_RUN_TO_RETRY', `找不到要重试的调用 ${retryOf}。`)
      if (previous.caseId !== caseId) return fail('RETRY_CASE_MISMATCH', '重试的 caseId 必须与被重试调用一致。')
      if (previous.outcome === 'reserved') return fail('RUN_RESULT_PENDING', '上一次调用还没有记录结果，不能重试。')
      if (previous.outcome !== 'infrastructure_failure') return fail('RETRY_NOT_INFRASTRUCTURE', '只有基础设施失败的调用可以重试；候选有效输出或候选表现问题不能被当作基础设施重试。')
      retryRootId = previous.retryRootId ?? previous.runId
      attempt = previous.attempt + 1
      isRetry = true
      if (active.grant.mode === 'auto' && active.plan.retryLimit > 0 && attempt <= 1 + active.plan.retryLimit && active.grant.callsUsed < active.grant.maxCalls) {
        grant = active.grant
      } else {
        grant = active.retryGrants.find(item => item.caseId === caseId && item.callsUsed < item.maxCalls)
        if (!grant) {
          return fail('RETRY_AUTHORIZATION_REQUIRED', '重试需要单独获准，原许可不覆盖重试，本次未预占也未调用模型。请先停下报告并调用 prepare_retry 生成重试确认单，再用提问工具征求同意。', {
            nextStep: { action: 'prepare_retry', caseId, retryOf: previous.runId, message: '先请示重试；推荐项是停下看结果。' },
            attemptedDispatches: task.attemptedDispatches,
          })
        }
      }
    } else {
      grant = active.grant
      if (grant.callsUsed >= grant.maxCalls) return fail('GRANT_EXHAUSTED', '本次获准的调用额度已用完；补测、下一轮或额外调用需要重新申请，不能扩大原许可。')
      const initialForCase = active.runs.filter(item => !item.isRetry && item.caseId === caseId).length
      if (initialForCase >= active.plan.runsPerCase) return fail('CASE_RUNS_EXHAUSTED', `用例 ${caseId} 已预占完计划中的 ${active.plan.runsPerCase} 轮，不能追加轮数。`)
      const initialTotal = active.runs.filter(item => !item.isRetry).length
      if (initialTotal >= active.plan.baseCalls) return fail('PLAN_CALLS_EXHAUSTED', '本计划列出的初始调用已全部预占，不能扩大测试集。')
    }
    const runId = `run-${task.taskId}-${++task.runSeq}`
    const run = {
      runId,
      planId: active.planId,
      iteration: active.iteration,
      caseId,
      runIndex: active.runs.filter(item => !item.isRetry && item.caseId === caseId).length + 1,
      attempt,
      isRetry,
      retryOf: isRetry ? previous.runId : null,
      retryRootId: isRetry ? retryRootId : null,
      reservedAt: this._stamp(),
      startedAt: null,
      completedAt: null,
      elapsedMs: null,
      usage: null,
      finishReason: null,
      responseModel: null,
      outcome: 'reserved',
      failureCategory: null,
      countedAsCandidateEvidence: false,
      error: null,
      content: null,
      grantId: grant.grantId,
      purpose: isRetry ? 'infrastructure_retry' : 'candidate_test',
      candidateVersion: active.plan.candidate.version,
      candidateSha256: active.plan.candidate.sha256,
      model: clone(active.plan.model),
    }
    active.runs.push(run)
    task.runs.push(run)
    task.attemptedDispatches += 1
    grant.callsUsed += 1
    task.updatedAt = this._stamp()
    return {
      ok: true,
      runId,
      caseId,
      attempt,
      isRetry,
      retryOf: run.retryOf,
      grantId: grant.grantId,
      grantMode: grant.mode,
      attemptedDispatches: task.attemptedDispatches,
      remainingCalls: maximum - task.attemptedDispatches,
      grantRemaining: grant.maxCalls - grant.callsUsed,
      message: '额度已预占；只有收到本成功结果后才可实际发起这一次模型请求，并必须随后 record_run_result。',
    }
  }

  recordRunResult(sessionId, { runId, outcome, startedAt, elapsedMs, usage = null, finishReason = null, error = null } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { task } = found
    const run = task.runs.find(item => item.runId === runId)
    if (!run) return fail('UNKNOWN_RUN', `找不到预占记录 ${runId}。`)
    if (run.outcome !== 'reserved') return fail('RUN_ALREADY_RECORDED', `调用 ${runId} 已有结果，不能重复记账或用重试覆盖。`)
    if (outcome !== 'valid_candidate' && outcome !== 'infrastructure_failure') return fail('INVALID_RUN_OUTCOME', 'outcome 必须是 valid_candidate 或 infrastructure_failure。')
    if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return fail('INVALID_ELAPSED_MS', 'elapsedMs 必须是非负有限毫秒数。')
    if (usage !== null && usage !== undefined && !isPlainObject(usage)) return fail('INVALID_USAGE', 'usage 必须是对象或 null。')
    if (finishReason !== null && finishReason !== undefined && typeof finishReason !== 'string') return fail('INVALID_FINISH_REASON', 'finishReason 必须是字符串或 null。')
    if (startedAt !== undefined && (typeof startedAt !== 'string' || Number.isNaN(Date.parse(startedAt)))) return fail('INVALID_STARTED_AT', 'startedAt 必须是有效 ISO 时间字符串。')
    run.startedAt = startedAt ?? run.reservedAt
    run.completedAt = this._stamp()
    run.elapsedMs = elapsedMs
    run.usage = isPlainObject(usage) ? clone(usage) : null
    run.finishReason = finishReason ?? null
    run.error = typeof error === 'string' ? error.slice(0, 500) : error === null || error === undefined ? null : String(error).slice(0, 500)
    run.outcome = outcome
    run.countedAsCandidateEvidence = outcome === 'valid_candidate'
    run.failureCategory = outcome === 'infrastructure_failure'
      ? (run.finishReason === null && typeof run.error === 'string' && /timeout|timed out|aborted/i.test(run.error) ? 'timeout' : /HTTP (\d{3})/.exec(run.error ?? '') ? 'provider_http' : 'infrastructure')
      : null
    const active = task.activeIteration
    if (outcome === 'infrastructure_failure' && active) {
      const signature = active.plan.signature
      if (signature && !task.failedPlanSignatures.includes(signature)) task.failedPlanSignatures.push(signature)
    }
    task.updatedAt = this._stamp()
    return {
      ok: true,
      run: clone(run),
      attemptedDispatches: task.attemptedDispatches,
      remainingCalls: maxIterationCalls(task.profileSnapshot) - task.attemptedDispatches,
      classification: outcome === 'valid_candidate'
        ? { attempted: true, countedAsCandidateEvidence: true, infrastructureFailure: false }
        : { attempted: true, countedAsCandidateEvidence: false, infrastructureFailure: true },
    }
  }

  async prepareRetry(sessionId, { caseId, reason, retryOf } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    const active = task.activeIteration
    if (!active) return fail('NO_ACTIVE_ITERATION', '没有可重试的进行中迭代。')
    if (active.finished) return fail('ITERATION_FINISHED', '当前迭代已结束，不能对其追加重试；请把基础设施失败写入结论并重新规划。')
    if (active.paused) return fail('ITERATION_PAUSED', '当前计划已暂停，不能重试旧计划。')
    if (!nonEmptyString(reason)) return fail('RETRY_REASON_REQUIRED', '重试确认单必须写明基础设施失败原因。')
    const caseRecord = active.plan.cases.find(item => item.id === caseId)
    if (!caseRecord) return fail('UNKNOWN_CASE', '只能重试已获准计划中的原用例。')
    const failures = active.runs.filter(item => item.caseId === caseId && item.outcome === 'infrastructure_failure')
    const targetRun = retryOf ? failures.find(item => item.runId === retryOf) : failures.at(-1)
    if (!targetRun) return fail('NO_INFRASTRUCTURE_FAILURE_TO_RETRY', '没有找到该用例已记录的基础设施失败调用；有效候选输出不能作为基础设施失败重试。')
    if (targetRun.outcome === 'reserved') return fail('RUN_RESULT_PENDING', '调用结果尚未记录，不能重试。')
    const maximum = maxIterationCalls(active.profileSnapshot)
    if (task.attemptedDispatches >= maximum) return fail('BUDGET_EXCEEDED', `已达到档位快照的最多 ${maximum} 次调用上限，拒绝重试。`)
    if (task.pendingRequest?.kind === 'retry' && task.pendingRequest.status === 'pending') {
      return fail('AUTHORIZATION_PENDING', `已经有等待答复的重试请求 ${task.pendingRequest.requestId}；先处理它，不要重复询问。`)
    }
    const live = this._readPolicy()
    const auto = live.autoIterateWithoutAsking === true || session.sessionAuthorized === true
    const autoReason = live.autoIterateWithoutAsking === true ? 'global_dnd' : session.sessionAuthorized === true ? 'session' : null
    const requestId = `retry-${task.taskId}-${++task.requestSeq}`
    const retryPlan = {
      caseId,
      caseTitle: caseRecord.title,
      userInput: caseRecord.userInput,
      reason: reason.trim(),
      targetRun: { runId: targetRun.runId },
      maxCalls: 1,
    }
    const packet = this._testAuthorizationPacket(task, retryPlan, 'retry')
    const pending = {
      kind: 'retry',
      requestId,
      caseId,
      targetRunId: targetRun.runId,
      reason: reason.trim(),
      status: auto ? 'authorized' : 'pending',
      createdAt: this._stamp(),
      question: null,
      askUserQuestion: null,
      confirmationCard: packet.card,
      budgetSummary: packet.budgetSummary,
      userTexts: { retryExplanation: packet.text, budgetSummary: packet.budgetSummary },
      grant: null,
    }
    if (auto) {
      const grant = {
        grantId: `grant-${task.taskId}-${requestId}`,
        kind: 'retry',
        caseId,
        targetRunId: targetRun.runId,
        iteration: active.iteration,
        mode: 'auto',
        maxCalls: 1,
        callsUsed: 0,
        authorizedAt: this._stamp(),
        authorization: autoReason,
      }
      active.retryGrants.push(grant)
      pending.grant = grant
    } else {
      pending.question = packet.question
      pending.askUserQuestion = { questions: [packet.question] }
    }
    task.pendingRequest = pending
    task.updatedAt = this._stamp()
    return {
      ok: true,
      requestId,
      caseId,
      budgetSummary: packet.budgetSummary,
      confirmationCard: clone(packet.card),
      userTexts: clone(pending.userTexts),
      authorization: auto
        ? { required: false, reason: autoReason, grant: clone(pending.grant), message: '当前已有自动授权；本次补测只占 1 次额外额度，仍计入总预算。' }
        : { required: true, message: '基础设施失败重试必须单独获准；用 ask_user_question 原样提交返回的问题，再调用 record_test_authorization。推荐项是停下看结果。' },
      ...(auto ? {} : { askUserQuestion: clone(pending.askUserQuestion) }),
      targetRunId: targetRun.runId,
      nextStep: this._nextStep(session, live),
    }
  }

  finishIteration(sessionId, { conclusion, usage } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    const active = task.activeIteration
    if (!active) return fail('NO_ACTIVE_ITERATION', '没有可结束的迭代。')
    if (active.finished) return fail('ITERATION_ALREADY_FINISHED', '本次迭代已经结束，不能重复记账。')
    if (!nonEmptyString(conclusion)) return fail('CONCLUSION_REQUIRED', 'finish_iteration 需要写明本轮结论（仅本次观察；区分候选、场景与基础设施问题）。')
    const pendingRuns = active.runs.filter(item => item.outcome === 'reserved')
    if (pendingRuns.length > 0) return fail('RUN_RESULTS_PENDING', `仍有已预占调用没有记录结果：${pendingRuns.map(item => item.runId).join(', ')}；先调用 record_run_result。`)
    active.finished = true
    active.finishedAt = this._stamp()
    active.conclusion = conclusion.trim()
    if (isPlainObject(usage)) active.reportedUsage = clone(usage)
    task.iterationsFinished += 1
    if (task.pendingRequest && ['candidate', 'retry'].includes(task.pendingRequest.kind)) task.pendingRequest.status = 'consumed'
    task.updatedAt = this._stamp()
    const summary = summarizeTestResults(active.runs)
    active.summary = summary
    const maximum = maxIterationCalls(task.profileSnapshot)
    return {
      ok: true,
      iteration: active.iteration,
      planId: active.planId,
      conclusion: active.conclusion,
      summary,
      attemptedDispatches: task.attemptedDispatches,
      remainingCalls: maximum - task.attemptedDispatches,
      iterationsRemaining: task.profileSnapshot.maxIterations - task.iterationsStarted,
      message: '本轮结束。报告请分列候选观察、场景设计问题、基础设施问题与尚未验证；单轮只写本次观察，不生成总分或稳定达标结论。',
      state: this._stateSummary(session),
      nextStep: this._nextStep(session),
    }
  }

  requestFinalConfirmation(sessionId, { finalDraft, summary } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    if (task.completed) return fail('TASK_COMPLETED', '最终成稿已经确认交付，不能重复确认。')
    if (!task.goal) return fail('GOAL_NOT_CONFIRMED', '尚未确认目标，不能进入最终交付确认。')
    if (task.activeIteration && !task.activeIteration.finished) return fail('ITERATION_IN_PROGRESS', '当前迭代尚未结束，不能跳过结论直接请求最终确认。')
    const normalized = this._normalizeCandidate(finalDraft)
    if (normalized.errors) return fail('INVALID_FINAL_DRAFT', normalized.errors.join('；'), { errors: normalized.errors })
    if (summary !== undefined && typeof summary !== 'string') return fail('INVALID_SUMMARY', 'summary 必须是字符串。')
    const draft = clone(normalized.candidate)
    const card = {
      purpose: task.goal.purpose,
      goal: task.goal.goal,
      version: draft.version,
      sha256: draft.sha256,
      summary: typeof summary === 'string' ? summary.trim() : '',
    }
    const text = finalText(card)
    const question = {
      id: FINAL_CONFIRMATION_QUESTION_ID,
      header: '确认最终成稿',
      question: `请确认下面的最终成稿是否可以交付。即使开启免打扰或已授权本会话自动运行，这一步仍必须由用户明确肯定。\n\n${text}`,
      options: [
        { label: recommended(FINAL_CONFIRM_LABEL), description: '确认这份成稿可交付；不会自动提交代码、推送、发布或写入线上/用户提示词。' },
        { label: FINAL_HOLD_LABEL, description: '不标记交付；保留修改或重新讨论目标的空间。' },
      ],
      multi_select: false,
    }
    task.pendingFinal = {
      status: 'pending',
      requestId: `final-${task.taskId}`,
      finalDraft: draft,
      card,
      userText: text,
      askUserQuestion: { questions: [question] },
      createdAt: this._stamp(),
    }
    task.updatedAt = this._stamp()
    return {
      ok: true,
      requestId: task.pendingFinal.requestId,
      finalCard: clone(card),
      userText: text,
      askUserQuestion: clone(task.pendingFinal.askUserQuestion),
      message: '最终成稿仍必须调用 ask_user_question 取得明确肯定，再用 finish_task 记录；免打扰不能跳过。',
      nextStep: this._nextStep(session),
    }
  }

  finishTask(sessionId, { askToolAnswer } = {}) {
    const found = this._task(sessionId)
    if (found.error) return found.error
    const { session, task } = found
    if (!task.pendingFinal) return fail('FINAL_CONFIRMATION_REQUIRED', '最终成稿还没有经过提问工具确认，不能标记已交付或执行发布。')
    if (task.pendingFinal.status !== 'pending') return fail('FINAL_CONFIRMATION_CLOSED', '最终确认已处理过；如要重新交付需重新请求最终确认。')
    const answer = parseAskToolAnswer(askToolAnswer, FINAL_CONFIRMATION_QUESTION_ID)
    if (!answer.ok) {
      task.pendingFinal.status = 'rejected'
      task.pendingFinal.rejectedReason = answer.reason
      return fail('CONSENT_NOT_EXPLICIT', '没有拿到明确的最终成稿答复（跳过、取消、模糊或工具失败均不算肯定）；任务不能标记已交付，也不能发布或改写任何提示词。', { delivered: false, nextStep: { action: 'stop', message: '最终成稿未确认，不得声称已交付。' } })
    }
    if (answer.label !== FINAL_CONFIRM_LABEL) {
      task.pendingFinal.status = 'declined'
      task.updatedAt = this._stamp()
      return {
        ok: true,
        delivered: false,
        published: false,
        code: 'FINAL_NOT_CONFIRMED',
        message: '用户未确认最终成稿；任务保持未交付，可继续修改。',
        state: this._stateSummary(session),
      }
    }
    task.pendingFinal.status = 'confirmed'
    task.pendingFinal.confirmedAt = this._stamp()
    task.completed = true
    task.delivered = true
    task.deliveredDraft = clone(task.pendingFinal.finalDraft)
    task.deliveredAt = this._stamp()
    task.updatedAt = this._stamp()
    return {
      ok: true,
      delivered: true,
      published: false,
      wroteUserPrompt: false,
      committed: false,
      finalDraft: clone(task.deliveredDraft),
      message: '用户已通过提问工具肯定最终成稿；任务标记为已交付。未执行任何自动提交、推送、发布或提示词文件写入。',
      state: this._stateSummary(session),
      nextStep: this._nextStep(session),
    }
  }
}

/**
 * Raw ToolDefinition-compatible definition. It has no bare DSH package import
 * so the workspace-linked preset can load it outside DSH's node_modules.
 */
export function createPromptExpertWorkflowTool(workflow, { name = PROMPT_EXPERT_WORKFLOW_TOOL } = {}) {
  const actions = [
    'get_policy', 'start_task', 'draft_goal', 'confirm_goal', 'select_profile', 'update_requirements',
    'prepare_test_plan', 'prepare_retry', 'record_test_authorization', 'begin_iteration', 'reserve_run',
    'record_run_result', 'finish_iteration', 'request_final_confirmation', 'finish_task',
  ]
  const object = properties => ({ type: 'object', properties, additionalProperties: true })
  const stringArray = { type: 'array', items: { type: 'string' } }
  const parameters = {
    type: 'object',
    additionalProperties: false,
    required: ['action'],
    properties: {
      action: { type: 'string', enum: actions, description: 'Workflow action. Read get_policy first and follow its returned nextStep.' },
      goalCard: {
        ...object({
          purpose: { type: 'string' }, goal: { type: 'string' }, constraints: { oneOf: [{ type: 'string' }, stringArray] },
          acceptance: { oneOf: [{ type: 'string' }, stringArray] }, assumptions: stringArray,
        }),
        description: 'Purpose, observable goal, constraints/non-goals, acceptance criteria; inferred items must be marked “假设” in assumptions.',
      },
      askToolAnswer: {
        ...object({ answers: { type: 'array', items: object({ id: { type: 'string' }, selected: stringArray, custom: { type: 'string' } }) } }),
        description: 'Exact structured answer returned by ask_user_question. Skipped, cancelled, ambiguous or failed answers never grant permission.',
      },
      profileId: { type: 'string', description: 'Optional cross-check only; the explicit selected label in askToolAnswer decides.' },
      operations: {
        type: 'array',
        description: 'Requirement ledger operations: add / set_evidence / supersede / reject. A conflicting correction must supersede the old active id.',
        items: object({ op: { type: 'string', enum: ['add', 'set_evidence', 'supersede', 'reject'] }, id: { type: 'string' }, source: { type: 'string' }, statement: { type: 'string' }, scope: { type: 'string' }, candidateEvidence: { type: 'string' }, gap: { type: 'boolean' }, supersedes: { oneOf: [{ type: 'string' }, stringArray] }, by: { type: 'string' } }),
      },
      plan: {
        ...object({
          planId: { type: 'string' }, objectiveSummary: { type: 'string' },
          candidate: object({ version: { type: 'string' }, sha256: { type: 'string' }, content: { type: 'string' } }),
          cases: { type: 'array', items: object({ id: { type: 'string' }, title: { type: 'string' }, userInput: { type: 'string' }, context: { type: 'string' }, materials: stringArray, expectedObservable: { type: 'string' }, unexpectedObservable: { type: 'string' }, missingMaterialExpectation: { type: 'string' } }) },
          model: object({ provider: { type: 'string' }, model: { type: 'string' }, temperature: { type: 'number' }, reasoningEffort: { type: 'string' }, maxTokens: { type: 'integer' } }),
          acceptanceDimensions: stringArray, retryLimit: { type: 'integer' }, maxCalls: { type: 'integer' }, maxIterations: { type: 'integer' }, iterations: { type: 'integer' }, runsPerCase: { type: 'integer' },
          tools: { type: 'array', items: object({}) },
          toolChoice: { oneOf: [{ type: 'string' }, object({})] },
          protocolFixture: object({}),
          newApproach: { type: 'string' },
        }),
        description: 'Complete test plan. The controller pins runsPerCase/maxIterations from the task snapshot, computes maxCalls itself and returns a canonical confirmation card plus budget summary.',
      },
      requestId: { type: 'string', description: 'requestId returned by prepare_test_plan or prepare_retry.' },
      caseId: { type: 'string' }, reason: { type: 'string' }, retryOf: { type: 'string' }, planId: { type: 'string' },
      runId: { type: 'string' }, outcome: { type: 'string', enum: ['valid_candidate', 'infrastructure_failure'] },
      startedAt: { type: 'string' }, elapsedMs: { type: 'number' }, usage: { oneOf: [{ type: 'null' }, object({})] }, finishReason: { type: 'string' }, error: { type: 'string' },
      conclusion: { type: 'string' },
      finalDraft: object({ version: { type: 'string' }, sha256: { type: 'string' }, content: { type: 'string' } }), summary: { type: 'string' },
    },
  }
  const dispatch = async (args, exec) => {
    const sessionId = exec?.agent?.session?.id ?? exec?.agent?.sessionId ?? exec?.agent?.id
    if (!nonEmptyString(sessionId)) return fail('SESSION_REQUIRED', '该工具只能在带有会话的提示词专家代理中调用。')
    if (!isPlainObject(args) || typeof args.action !== 'string') return fail('INVALID_ACTION', 'action 必须是字符串。')
    switch (args.action) {
      case 'get_policy': return workflow.getPolicy(sessionId)
      case 'start_task': return workflow.startTask(sessionId, { goalCard: args.goalCard })
      case 'draft_goal': return workflow.draftGoal(sessionId, args.goalCard)
      case 'confirm_goal': return workflow.confirmGoal(sessionId, { goalCard: args.goalCard, askToolAnswer: args.askToolAnswer })
      case 'select_profile': return workflow.selectProfile(sessionId, { profileId: args.profileId, askToolAnswer: args.askToolAnswer })
      case 'update_requirements': return workflow.updateRequirements(sessionId, { operations: args.operations })
      case 'prepare_test_plan': return workflow.prepareTestPlan(sessionId, args.plan)
      case 'prepare_retry': return workflow.prepareRetry(sessionId, { caseId: args.caseId, reason: args.reason, retryOf: args.retryOf })
      case 'record_test_authorization': return workflow.recordTestAuthorization(sessionId, { requestId: args.requestId, askToolAnswer: args.askToolAnswer })
      case 'begin_iteration': return workflow.beginIteration(sessionId, { planId: args.planId })
      case 'reserve_run': return workflow.reserveRun(sessionId, { caseId: args.caseId, retryOf: args.retryOf, planId: args.planId })
      case 'record_run_result': return workflow.recordRunResult(sessionId, { runId: args.runId, outcome: args.outcome, startedAt: args.startedAt, elapsedMs: args.elapsedMs, usage: args.usage, finishReason: args.finishReason, error: args.error })
      case 'finish_iteration': return workflow.finishIteration(sessionId, { conclusion: args.conclusion, usage: args.usage })
      case 'request_final_confirmation': return workflow.requestFinalConfirmation(sessionId, { finalDraft: args.finalDraft, summary: args.summary })
      case 'finish_task': return workflow.finishTask(sessionId, { askToolAnswer: args.askToolAnswer })
      default: return fail('INVALID_ACTION', `未知 action：${args.action}`)
    }
  }
  return {
    name,
    description: '提示词专家迭代优化的唯一状态与门禁入口。先 get_policy 并按其 nextStep 行动；所有选择、授权与最终确认都用 ask_user_question 原样提交工作流返回的问题，推荐项由工作流给出，不得用正文要求手动回复。流程：start_task → draft_goal → confirm_goal（明确肯定才生效，始终必需）→ select_profile（未指定档位才询问并持久化）→ update_requirements（新纠正进台账，冲突旧项 superseded，每条 active 都要 candidateEvidence 或显式 gap）→ prepare_test_plan（本地预检，程序生成用户可读场景说明、确认单与唯一预算摘要）→ 非免打扰/非会话授权时 record_test_authorization（区分仅本次/本会话/始终全局/拒绝）→ begin_iteration（冻结快照）→ 每次真实调用前 reserve_run，之后 record_run_result（失败重试也占额；无自动授权时重试先 prepare_retry 单独获准）→ finish_iteration → request_final_confirmation → finish_task。程序拒绝缺目标、缺档位、缺授权、超预算、超迭代、擅改已确认测试要求、重复失败计划及未确认交付；免打扰仍不能跳过目标与最终成稿确认，且从不自动提交、推送、发布或写提示词文件。',
    host: 'independent',
    parameters,
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      try { return await dispatch(args, exec) } catch (error) { return fail('WORKFLOW_INTERNAL_ERROR', String(error?.message ?? error)) }
    },
  }
}
