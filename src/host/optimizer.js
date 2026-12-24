import { MAX_OUTPUT_TOKENS, OPTIMIZER_TIMEOUT_MS, buildOptimizationUserPrompt } from './prompt-files.js'
import { normalizeReasoningEffort } from '../shared/reasoning-config.js'

/** Error whose code and message are safe to return to the browser. */
export class OptimizerError extends Error {
  constructor(code, message, status = 502, cause) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'OptimizerError'
    this.code = code
    this.status = status
  }
}

/**
 * Public text for every failure this plugin raises itself. A code coming from
 * the model service is deliberately absent: it is reported with the generic
 * message below, so no upstream detail ever reaches the browser.
 */
const KNOWN_MESSAGES = {
  EMPTY_INPUT: '请先输入需要优化的内容。',
  INPUT_TOO_LONG: '输入内容过长，请精简后重试。',
  SYSTEM_PROMPT_TOO_LONG: '智能提示词超出长度上限，请在插件配置中缩短后重试。',
  EXPERT_PROMPT_TOO_LONG: '提示词专家的自定义提示词超出长度上限，请在插件配置中缩短后重试。',
  NO_MODEL: '未找到可用的模型，请先在 DSH 中选择模型或配置默认模型。',
  LLM_UNAVAILABLE: '模型服务尚未就绪，请稍后重试。',
  TIMEOUT: '模型响应超时，原始文本未改动，请稍后重试。',
  EMPTY_RESPONSE: '模型没有返回可用的优化结果，原始文本未改动，请重试。',
  OUTPUT_TRUNCATED: '优化结果超出长度上限，原始文本未改动，请缩短输入后重试。',
  UNEXPECTED_OUTPUT: '模型返回了非文本结果，原始文本未改动，请重试。',
  EMPTY_OPTIMIZED: '模型返回了空结果，原始文本未改动，请重试。',
  MODEL_MISSING_INPUT: '模型反馈没有收到待优化原文，原始文本未改动，请重试。',
}

const GENERIC_MESSAGE = '优化失败，原始文本未改动，请稍后重试。'

const STATUS_BY_CODE = Object.freeze({
  EMPTY_INPUT: 400,
  INPUT_TOO_LONG: 413,
  SYSTEM_PROMPT_TOO_LONG: 400,
  EXPERT_PROMPT_TOO_LONG: 400,
  NO_MODEL: 503,
  LLM_UNAVAILABLE: 503,
  TIMEOUT: 504,
})

/** Friendly public message for a failure code. Unknown codes never leak upstream detail. */
export function publicMessageForCode(code) {
  return typeof code === 'string' && Object.hasOwn(KNOWN_MESSAGES, code) ? KNOWN_MESSAGES[code] : GENERIC_MESSAGE
}

/** Browser-safe error for one failure. Only this plugin's own codes are ever exposed. */
export function publicError(code, cause) {
  const known = typeof code === 'string' && Object.hasOwn(KNOWN_MESSAGES, code) ? code : 'OPTIMIZE_FAILED'
  return new OptimizerError(known, publicMessageForCode(known), STATUS_BY_CODE[known] ?? 502, cause)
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

// Only a narrow class of "the input is empty" meta replies is rejected here.
// It is never applied to ordinary rewritten text.
const EMPTY_INPUT_META_REPLY = /^(?:待优化(?:正文|原文)(?:内容)?(?:为空|缺失|未提供)|(?:未|没有)(?:看到|收到|提供|检测到|识别到).{0,12}待优化(?:正文|原文)|请(?:先)?(?:粘贴|提供|输入|补充|发送).{0,12}(?:待优化(?:正文|原文)|需要改写的原文))/u

export const OPTIMIZATION_REASONING_EFFORT = 'low'

/** Hard ceiling for one rewrite's output allowance, independent of the input. */
export const OPTIMIZER_OUTPUT_TOKEN_CEILING = 16384
/** Output tokens reserved per input character: a long draft may legitimately expand while being clarified. */
export const OPTIMIZER_OUTPUT_TOKENS_PER_INPUT_CHAR = 2
/** Extra wall-clock allowance per output token above the baseline, sized for roughly 60 tokens/s. */
export const OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN = 16

/** Output allowance derived from draft length alone, before applying any model-specific limit. */
export function desiredOutputTokens(text) {
  const chars = typeof text === 'string' ? text.length : 0
  const scaled = Math.ceil(chars * OPTIMIZER_OUTPUT_TOKENS_PER_INPUT_CHAR)
  return Math.min(OPTIMIZER_OUTPUT_TOKEN_CEILING, Math.max(MAX_OUTPUT_TOKENS, scaled))
}

/**
 * Per-call output allowance. Long drafts need more room than short ones, so the
 * baseline grows with input length. The adapter-configured per-request cap
 * (defaultMaxTokens from resolveModelInfo) is always respected. Without model
 * metadata the baseline is kept rather than guessing a limit above the adapter default.
 */
export function outputTokenBudgetFor(text, modelDefaultMaxTokens) {
  const desired = desiredOutputTokens(text)
  if (Number.isSafeInteger(modelDefaultMaxTokens) && modelDefaultMaxTokens > 0) return Math.min(desired, modelDefaultMaxTokens)
  return Math.min(desired, MAX_OUTPUT_TOKENS)
}

/** Total wall-clock budget for one request; larger output allowances need proportionally more generation time. */
export function optimizationTimeoutMsFor(text) {
  const extraTokens = Math.max(0, desiredOutputTokens(text) - MAX_OUTPUT_TOKENS)
  return OPTIMIZER_TIMEOUT_MS + extraTokens * OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN
}

/** Resolve model metadata once; metadata failure degrades to the conservative defaults, cancellation is TIMEOUT. */
async function resolveOptimizationModelInfo({ llm, route, signal } = {}) {
  if (!llm || typeof llm.resolveModelInfo !== 'function' || !route || typeof route.provider !== 'string' || typeof route.model !== 'string') return undefined
  let info
  try {
    info = await llm.resolveModelInfo(route.provider, route.model, signal)
  } catch (error) {
    if (signal?.aborted) throw publicError('TIMEOUT', error)
    return undefined
  }
  if (signal?.aborted) throw publicError('TIMEOUT')
  return info
}

/** Pick a reasoning effort from already-resolved model metadata. */
export function pickReasoningEffort(info) {
  const reasoning = info?.reasoning
  const efforts = Array.isArray(reasoning?.efforts)
    ? reasoning.efforts.map(effort => effort?.id).filter(id => typeof id === 'string' && id !== '')
    : []
  if (efforts.length === 0) return undefined
  for (const preferred of [OPTIMIZATION_REASONING_EFFORT, reasoning?.defaultEffort]) {
    if (typeof preferred === 'string' && efforts.includes(preferred)) return preferred
  }
  const nonOff = efforts.filter(effort => effort !== 'off')
  return nonOff.length > 0 ? nonOff[nonOff.length - 1] : efforts[efforts.length - 1]
}

/**
 * Honor the selected effort only when the currently resolved model actually
 * advertises it. `off` is a real choice. When the selected effort has
 * disappeared — the user switched model or provider and the saved level is no
 * longer published — or when no preference exists, the call falls back to the
 * lowest thinking-enabled tier the model publishes: `off` is the explicit
 * opt-out rather than a tier, so it is sent only when nothing else is
 * published. Missing reasoning metadata still omits the option entirely.
 * Effort ids stay opaque and are forwarded verbatim.
 */
export function pickOptimizationReasoningEffort(info, preferredEffort) {
  const efforts = Array.isArray(info?.reasoning?.efforts)
    ? info.reasoning.efforts.map(effort => effort?.id).filter(id => typeof id === 'string' && id !== '')
    : []
  if (efforts.length === 0) return undefined
  const wanted = normalizeReasoningEffort(preferredEffort)
  if (wanted !== '' && efforts.includes(wanted)) return wanted
  const enabled = efforts.filter(effort => effort !== 'off')
  return enabled.length > 0 ? enabled[0] : efforts[0]
}

/**
 * Select an adapter-supported effort through the public model-info API.
 * Prompt optimization explicitly uses low reasoning when available to keep the
 * single rewrite call fast. Models without reasoning metadata omit the option entirely.
 */
export async function selectReasoningEffort({ llm, route, signal } = {}) {
  return pickReasoningEffort(await resolveOptimizationModelInfo({ llm, route, signal }))
}

/** Streaming collector for one call. It reads only visible text. */
async function streamModelText({ llm, route, systemPrompt, messages, signal, maxTokens, reasoningEffort, onDelta }) {
  if (!llm || typeof llm.stream !== 'function') throw publicError('LLM_UNAVAILABLE')
  if (!route || typeof route.provider !== 'string' || typeof route.model !== 'string') throw publicError('NO_MODEL')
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
  const visibleText = () => order
    .filter(index => partials.get(index).type === 'text')
    .map(index => partials.get(index).text)
    .join('')
  let lastNotified = ''
  // Incremental visible-text notifications only. Reasoning/other blocks never leak into previews.
  const notify = () => {
    if (typeof onDelta !== 'function') return
    const text = visibleText()
    if (text === lastNotified) return
    lastNotified = text
    onDelta(text)
  }
  let finish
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
    throw signal?.aborted === true ? publicError('TIMEOUT', error) : publicError(error?.code, error)
  }
  try {
    for await (const chunk of stream) {
      if (chunk?.type === 'text-delta') {
        const partial = ensure(chunk.index, 'text')
        if (partial.type === 'text' && !partial.closed) {
          partial.text += chunk.text
          notify()
        }
      } else if (chunk?.type === 'block-start') {
        ensure(chunk.index, chunk.blockType)
      } else if (chunk?.type === 'block-end') {
        const partial = ensure(chunk.index, chunk.block?.type)
        if (!partial.closed) {
          partial.closed = true
          if (chunk.block?.type === 'text' && typeof chunk.block.text === 'string') partial.text = chunk.block.text
          notify()
        }
      } else if (chunk?.type === 'finish') {
        finish = chunk.reason
      }
    }
  } catch (error) {
    throw signal?.aborted === true ? publicError('TIMEOUT', error) : publicError(error?.code, error)
  }
  if (signal?.aborted === true) throw publicError('TIMEOUT')
  if (finish === undefined) throw publicError('EMPTY_RESPONSE')
  if (finish.kind === 'error' || finish.kind === 'aborted') throw publicError(finish.failure?.code)
  if (finish.kind === 'max-tokens') throw publicError('OUTPUT_TRUNCATED')
  if (finish.kind !== 'stop') throw publicError('UNEXPECTED_OUTPUT')
  if (order.filter(index => partials.get(index).type === 'text').length === 0) throw publicError('EMPTY_RESPONSE')
  return visibleText()
}

/** Remove blank lines, normalize line endings and keep non-blank lines' leading indentation. */
export function compressBlankLines(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter(line => line.trim() !== '')
    .join('\n')
}

/**
 * Optimize in one model call: append the fixed "## 待优化原文" section with the original, stream the
 * model's rewritten plain-text prompt, trim outer whitespace and remove blank lines.
 * No second correction call, no regex rewrite of the result and no placeholder gate is applied.
 * The only output check rejects a model meta-complaint that it received no input.
 */
export async function runOptimization({ llm, route, systemPrompt, smartPrompt, conversationContext, text, signal, maxTokens, reasoningEffort, reasoningPreference, onDelta }) {
  // Resolve model metadata once for the preferred effort and the output allowance.
  const info = reasoningEffort === undefined || maxTokens === undefined
    ? await resolveOptimizationModelInfo({ llm, route, signal })
    : undefined
  const effort = reasoningEffort === undefined
    ? pickOptimizationReasoningEffort(info, reasoningPreference ?? OPTIMIZATION_REASONING_EFFORT)
    : reasoningEffort
  const tokenBudget = maxTokens === undefined ? outputTokenBudgetFor(text, info?.defaultMaxTokens) : maxTokens
  const raw = await streamModelText({
    llm, route, systemPrompt, signal, maxTokens: tokenBudget, reasoningEffort: effort, onDelta,
    messages: [{ role: 'user', content: [{ type: 'text', text: buildOptimizationUserPrompt(text, { smartPrompt, conversationContext }) }] }],
  })
  const optimizedText = compressBlankLines(String(raw ?? '').trim())
  if (optimizedText === '') throw publicError('EMPTY_OPTIMIZED')
  // A model may occasionally answer with a meta complaint instead of rewriting.
  // Such a reply is an error, not a finished prompt: never refill it into the draft.
  if (EMPTY_INPUT_META_REPLY.test(optimizedText)) throw publicError('MODEL_MISSING_INPUT')
  return { optimizedText }
}
