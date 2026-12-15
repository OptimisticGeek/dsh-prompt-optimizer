import {
  MAX_OUTPUT_TOKENS, OPTIMIZER_TIMEOUT_MS, buildOptimizationUserPrompt, looksLikeClarificationGate,
  sanitizeOptimizedText,
} from '../shared/prompt.js'

/** Error whose code and message are safe to return to the browser. */
export class OptimizerError extends Error {
  constructor(code, message, status = 502, cause) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'OptimizerError'
    this.code = code
    this.status = status
  }
}

const KNOWN_MESSAGES = {
  EMPTY_INPUT: '请先输入需要优化的内容。',
  INPUT_TOO_LONG: '输入内容过长，请精简后重试。',
  ABORTED: '优化已取消，原文未改动。',
  EMPTY_SYSTEM_PROMPT: '优化器的 system prompt 不能为空，请在插件配置中填写或恢复默认。',
  NO_MODEL: '未找到可用的模型，请先在 DSH 中选择模型或配置默认模型。',
  LLM_UNAVAILABLE: '模型服务尚未就绪，请稍后重试。',
  TIMEOUT: '模型响应超时，原始文本未改动，请稍后重试。',
  EMPTY_RESPONSE: '模型没有返回可用的优化结果，原始文本未改动，请重试。',
  OUTPUT_TRUNCATED: '优化结果超出长度上限，原始文本未改动，请缩短输入后重试。',
  UNEXPECTED_OUTPUT: '模型返回了非文本结果，原始文本未改动，请重试。',
  MISSING_CREDENTIAL: '当前模型缺少凭据，请先在 DSH 中登录或配置 API Key。',
  INVALID_CREDENTIAL: '当前模型的凭据无效，请检查 DSH 的登录状态或 API Key。',
  AUTH: '模型认证失败，请检查 DSH 的登录状态或 API Key。',
  ACCOUNT_TOKEN_INVALID: '模型认证失败，请检查 DSH 的登录状态或 API Key。',
  RATE_LIMIT: '模型请求过于频繁，请稍后重试。',
  QUOTA: '模型额度不足，请检查账户余额或配额。',
  ACCOUNT_QUOTA: '模型额度不足，请检查账户余额或配额。',
  CONTEXT_WINDOW_EXCEEDED: '输入内容超过模型上下文长度，请精简后重试。',
  TOO_LARGE_FOR_CONTEXT: '输入内容超过模型上下文长度，请精简后重试。',
  EXCEEDS_MODEL_CONTEXT: '输入内容超过模型上下文长度，请精简后重试。',
  STRUCTURED_CONTEXT_OVERFLOW: '输入内容超过模型上下文长度，请精简后重试。',
  NO_ADAPTER: '当前选择的模型不可用，请检查 DSH 的模型配置。',
  UNKNOWN_MODEL: '所选模型不存在或已不可用，请在 DSH 中重新选择模型。',
  MODEL_UNSUPPORTED: '当前模型不支持该请求，请更换模型后重试。',
  INVALID_REQUEST: '模型服务无法处理该请求，原文未改动，请检查模型配置后重试。',
  INVALID_RESPONSE: '模型服务返回了无法识别的响应，原文未改动，请稍后重试。',
  NO_CREDENTIAL_STORE: 'DSH 尚未配置凭据存储，请先完成登录或 API Key 配置。',
  NETWORK: '无法连接到模型服务，请检查网络后重试。',
  EMPTY_OPTIMIZED: '模型返回了空结果，原始文本未改动，请重试。',
}

/** Friendly public message for a provider-neutral failure code. */
export function publicMessageForCode(code, fallback) {
  if (typeof code === 'string' && KNOWN_MESSAGES[code] !== undefined) return KNOWN_MESSAGES[code]
  if (typeof code === 'string' && /^HTTP_\d+$/u.test(code)) {
    return `模型服务返回错误（HTTP ${code.slice(5)}），请稍后重试。`
  }
  const detail = String(fallback ?? '').trim()
  return detail === '' ? '优化失败，原始文本未改动，请稍后重试。' : detail.slice(0, 300)
}

/** Read the current session model, then the deployment default. */
export function resolveModelRoute(ctx, sessionId) {
  const service = (name) => {
    try { return ctx?.get?.(name) ?? ctx?.[name] } catch { return undefined }
  }
  const valid = (selection) => selection !== null && typeof selection === 'object'
    && typeof selection.provider === 'string' && selection.provider !== ''
    && typeof selection.model === 'string' && selection.model !== ''
  if (typeof sessionId === 'string' && sessionId !== '') {
    try {
      const agent = service('agents')?.get?.(sessionId)
      const selection = agent?.model?.current?.() ?? agent?.agent?.model?.current?.()
      if (valid(selection)) return { provider: selection.provider, model: selection.model }
    } catch { /* fall through to the deployment default */ }
  }
  try {
    const selection = service('agentDefaultModel')?.currentSelection?.()
    if (valid(selection)) return { provider: selection.provider, model: selection.model }
  } catch { /* report no route below */ }
  return undefined
}

/** Read a Volatile config reference or a plain value. */
export function readConfigValue(ref, fallback) {
  if (ref !== null && typeof ref === 'object' && typeof ref.get === 'function') {
    const value = ref.get()
    return value === undefined ? fallback : value
  }
  return ref === undefined ? fallback : ref
}

export const OPTIMIZATION_REASONING_EFFORT = 'high'

/**
 * Select an adapter-supported effort through the public model-info API.
 * Prompt optimization explicitly uses high reasoning when available. Models without
 * reasoning metadata omit the option entirely.
 */
export async function selectReasoningEffort({ llm, route, signal } = {}) {
  if (!llm || typeof llm.resolveModelInfo !== 'function' || !route || typeof route.provider !== 'string' || typeof route.model !== 'string') return undefined
  let info
  try { info = await llm.resolveModelInfo(route.provider, route.model, signal) } catch (error) {
    if (signal?.aborted) throw new OptimizerError('TIMEOUT', KNOWN_MESSAGES.TIMEOUT, 504, error)
    return undefined
  }
  const reasoning = info?.reasoning
  const efforts = Array.isArray(reasoning?.efforts)
    ? reasoning.efforts.map(effort => effort?.id).filter(id => typeof id === 'string' && id !== '')
    : []
  if (efforts.length === 0) return undefined
  for (const preferred of [OPTIMIZATION_REASONING_EFFORT, route.reasoningEffort, reasoning?.defaultEffort]) {
    if (typeof preferred === 'string' && efforts.includes(preferred)) return preferred
  }
  const nonOff = efforts.filter(effort => effort !== 'off')
  return nonOff.length > 0 ? nonOff[nonOff.length - 1] : efforts[efforts.length - 1]
}

/** Shared streaming collector for one auxiliary call. It reads only visible text and usage. */
async function streamModelText({ llm, route, systemPrompt, messages, signal, maxTokens, reasoningEffort }) {
  if (!llm || typeof llm.stream !== 'function') throw new OptimizerError('LLM_UNAVAILABLE', KNOWN_MESSAGES.LLM_UNAVAILABLE, 503)
  if (!route || typeof route.provider !== 'string' || typeof route.model !== 'string') {
    throw new OptimizerError('NO_MODEL', KNOWN_MESSAGES.NO_MODEL, 503)
  }
  const partials = new Map()
  const order = []
  const ensure = (index, type) => {
    let partial = partials.get(index)
    if (partial === undefined) {
      partial = { type, text: '', closed: false }
      partials.set(index, partial)
      order.push(index)
    }
    return partial
  }
  let finish
  let usage
  const options = {
    provider: route.provider,
    model: route.model,
    system: systemPrompt,
    messages,
    maxTokens,
    temperature: 0,
    ...(typeof reasoningEffort === 'string' && reasoningEffort !== '' ? { reasoningEffort } : {}),
    ...(signal === undefined ? {} : { signal }),
  }
  let stream
  try {
    stream = llm.stream(options)
  } catch (error) {
    if (signal?.aborted) throw new OptimizerError('TIMEOUT', KNOWN_MESSAGES.TIMEOUT, 504, error)
    const code = typeof error?.code === 'string' ? error.code : 'OPTIMIZE_FAILED'
    throw new OptimizerError(code, publicMessageForCode(code, error?.message), 502, error)
  }
  try {
    for await (const chunk of stream) {
      if (chunk?.type === 'text-delta') {
        const partial = ensure(chunk.index, 'text')
        if (partial.type === 'text' && !partial.closed) partial.text += chunk.text
      } else if (chunk?.type === 'block-start') {
        ensure(chunk.index, chunk.blockType)
      } else if (chunk?.type === 'block-end') {
        const partial = ensure(chunk.index, chunk.block?.type)
        if (!partial.closed) {
          partial.closed = true
          if (chunk.block?.type === 'text' && typeof chunk.block.text === 'string') partial.text = chunk.block.text
        }
      } else if (chunk?.type === 'usage') {
        usage = chunk.usage
      } else if (chunk?.type === 'finish') {
        finish = chunk.reason
      }
    }
  } catch (error) {
    if (signal?.aborted) throw new OptimizerError('TIMEOUT', KNOWN_MESSAGES.TIMEOUT, 504, error)
    const code = typeof error?.code === 'string' ? error.code : 'OPTIMIZE_FAILED'
    throw new OptimizerError(code, publicMessageForCode(code, error?.message), 502, error)
  }
  if (signal?.aborted) throw new OptimizerError('TIMEOUT', KNOWN_MESSAGES.TIMEOUT, 504)
  if (finish === undefined) throw new OptimizerError('EMPTY_RESPONSE', KNOWN_MESSAGES.EMPTY_RESPONSE, 502)
  if (finish.kind === 'error' || finish.kind === 'aborted') {
    const failure = finish.failure ?? {}
    const code = typeof failure.code === 'string' ? failure.code : 'OPTIMIZE_FAILED'
    throw new OptimizerError(code, publicMessageForCode(code, failure.message), code === 'TIMEOUT' ? 504 : 502)
  }
  if (finish.kind === 'max-tokens') throw new OptimizerError('OUTPUT_TRUNCATED', KNOWN_MESSAGES.OUTPUT_TRUNCATED, 502)
  if (finish.kind !== 'stop') throw new OptimizerError('UNEXPECTED_OUTPUT', KNOWN_MESSAGES.UNEXPECTED_OUTPUT, 502)
  const textPartials = order
    .filter(index => partials.get(index).type === 'text')
    .map(index => partials.get(index).text)
  if (textPartials.length === 0) throw new OptimizerError('EMPTY_RESPONSE', KNOWN_MESSAGES.EMPTY_RESPONSE, 502)
  return { text: textPartials.join(''), usage: usage ?? null }
}

export const TASK_FIRST_REPAIR_INSTRUCTION = [
  '【最后一次检查】上一份草稿把确认或补充信息放到了交付之前，不合格。请直接重写为一份完整、可直接使用的提示词：',
  '1. 一次给出全部正文，保留原意和已有细节，只补必要信息；缺细节时写成通用、可执行的要求或一句有限假设，不编造事实。',
  '2. 不向用户反问，不把确认或补充信息设为开始条件，不写“先确认…再给出”“信息明确后再给出”“补充后再写”这类前提，也不要复述原话开头。',
  '3. 把“我需要…你帮我…”改成对目标 AI 的直接要求。',
  '只输出修正后的提示词正文，不加解释。',
].join('\n')

function mergeUsage(first, second) {
  if (first === null || typeof first !== 'object') return second ?? first ?? null
  if (second === null || typeof second !== 'object') return first
  const merged = { ...first }
  for (const [key, value] of Object.entries(second)) {
    if (typeof value === 'number' && typeof merged[key] === 'number') merged[key] += value
    else if (merged[key] === undefined) merged[key] = value
  }
  return merged
}

/**
 * Optimize in one model call: append the scene instruction before the untouched input,
 * collect visible text only, then sanitize to plain text. If the result asks the user
 * to confirm or supply more information before it will write the prompt, make at most
 * one corrective call. If that still withholds the deliverable, return the original
 * unchanged instead of surfacing a clarification-only answer. Never executes tools or
 * mutates the caller draft.
 */
export async function runOptimization({ llm, route, systemPrompt, text, signal, maxTokens = MAX_OUTPUT_TOKENS, reasoningEffort, smart = true, sceneLabel }) {
  const effort = reasoningEffort === undefined ? await selectReasoningEffort({ llm, route, signal }) : reasoningEffort
  const messages = [{ role: 'user', content: [{ type: 'text', text: buildOptimizationUserPrompt(text, { smart, sceneLabel }) }] }]
  const result = await streamModelText({
    llm, route, systemPrompt, signal, maxTokens, reasoningEffort: effort,
    messages,
  })
  let optimizedText = sanitizeOptimizedText(result.text)
  if (optimizedText === '') throw new OptimizerError('EMPTY_OPTIMIZED', KNOWN_MESSAGES.EMPTY_OPTIMIZED, 502)
  let usage = result.usage
  let repairAttempted = false
  let repairSucceeded = false
  if (looksLikeClarificationGate(optimizedText)) {
    repairAttempted = true
    const repaired = await streamModelText({
      llm, route, signal, maxTokens, reasoningEffort: effort,
      systemPrompt: `${systemPrompt}\n\n${TASK_FIRST_REPAIR_INSTRUCTION}`,
      messages,
    })
    usage = mergeUsage(result.usage, repaired.usage)
    const repairedText = sanitizeOptimizedText(repaired.text)
    if (repairedText === '') throw new OptimizerError('EMPTY_OPTIMIZED', KNOWN_MESSAGES.EMPTY_OPTIMIZED, 502)
    if (looksLikeClarificationGate(repairedText)) {
      optimizedText = text
    } else {
      optimizedText = repairedText
      repairSucceeded = true
    }
  }
  return { optimizedText, usage, reasoningEffort: effort ?? null, repairAttempted, repairSucceeded }
}

export { OPTIMIZER_TIMEOUT_MS }
