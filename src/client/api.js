import { API_PREFIX } from '../shared/prompt.js'

/** Safe browser-facing failure from the optimizer route. */
export class PromptOptimizerClientError extends Error {
  constructor(code, message, status) {
    super(message)
    this.name = 'PromptOptimizerClientError'
    this.code = code
    this.status = status
  }
}

/**
 * Read the effective model's adapter-published reasoning efforts from Host.
 * Only ids returned here are selectable; failures stay safe and never invent a
 * fixed list. A missing session lets Host resolve the deployment default model.
 */
export async function requestReasoningEfforts({ sessionId } = {}, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch
  if (typeof fetchFn !== 'function') {
    throw new PromptOptimizerClientError('MODEL_EFFORTS_UNAVAILABLE', '无法读取当前模型的思考档位，优化将沿用默认策略。')
  }
  const query = typeof sessionId === 'string' && sessionId.trim() !== '' ? `?sessionId=${encodeURIComponent(sessionId.trim())}` : ''
  let response
  try {
    response = await fetchFn(`${API_PREFIX}/reasoning-efforts${query}`, {
      method: 'GET',
      headers: { 'x-dsh-prompt-optimizer-client': '1' },
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error
    throw new PromptOptimizerClientError('NETWORK', '无法连接插件的档位读取服务，请检查 Host 是否正在运行后重试；优化仍会沿用默认策略。')
  }
  let payload = null
  try { payload = await response.json() } catch { /* non-JSON carrier response */ }
  if (!response.ok || payload?.ok !== true) {
    const routeMissing = response.status === 404 && payload?.error === undefined
    const code = routeMissing ? 'ROUTE_UNAVAILABLE'
      : typeof payload?.error?.code === 'string' ? payload.error.code
        : `HTTP_${response.status}`
    const message = routeMissing
      ? '当前插件后台还没有档位读取接口，通常是 Host 仍在运行旧版本。请完全退出并重新打开 DSH（或在插件页停用后重新启用该插件），再回来设置档位。'
      : typeof payload?.error?.message === 'string' && payload.error.message.trim() !== ''
        ? payload.error.message
        : `读取思考档位失败（HTTP ${response.status}），优化将沿用默认策略。`
    throw new PromptOptimizerClientError(code, message, response.status)
  }
  const rawModel = payload.model !== null && typeof payload.model === 'object' ? payload.model : {}
  const provider = typeof rawModel.provider === 'string' ? rawModel.provider : ''
  const id = typeof rawModel.id === 'string' ? rawModel.id : ''
  const name = typeof rawModel.name === 'string' && rawModel.name !== '' ? rawModel.name : id
  const seen = new Set()
  const efforts = []
  for (const effort of Array.isArray(payload.efforts) ? payload.efforts : []) {
    if (effort === null || typeof effort !== 'object' || typeof effort.id !== 'string' || effort.id.trim() === '' || seen.has(effort.id)) continue
    seen.add(effort.id)
    efforts.push({
      id: effort.id,
      name: typeof effort.name === 'string' && effort.name !== '' ? effort.name : effort.id,
      ...(typeof effort.description === 'string' && effort.description !== '' ? { description: effort.description } : {}),
    })
  }
  const defaultEffort = typeof payload.defaultEffort === 'string' && seen.has(payload.defaultEffort) ? payload.defaultEffort : undefined
  // Model-source metadata is optional: an older Host omits it and the page
  // keeps its neutral hints instead of claiming any availability.
  const modelSource = typeof payload.modelSource === 'string' && payload.modelSource !== '' ? payload.modelSource : undefined
  const effectiveSource = payload.effectiveSource === 'auxiliary' || payload.effectiveSource === 'primary' ? payload.effectiveSource : undefined
  const auxiliaryAvailable = typeof payload.auxiliaryAvailable === 'boolean' ? payload.auxiliaryAvailable : undefined
  return {
    model: { provider, id, name },
    efforts,
    ...(defaultEffort === undefined ? {} : { defaultEffort }),
    ...(modelSource === undefined ? {} : { modelSource }),
    ...(effectiveSource === undefined ? {} : { effectiveSource }),
    ...(auxiliaryAvailable === undefined ? {} : { auxiliaryAvailable }),
  }
}

/** Call the Host optimizer. Never mutates the draft; resolves to cleaned optimized text. */
export async function requestOptimization({ sessionId, text, groupId, mode }, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch
  if (typeof fetchFn !== 'function') {
    throw new PromptOptimizerClientError('NETWORK', '无法发起请求，原文未改动。')
  }
  const runMode = mode === 'send' || mode === 'auto' ? 'send' : 'manual'
  let response
  try {
    response = await fetchFn(`${API_PREFIX}/optimize`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-prompt-optimizer-client': '1' },
      body: JSON.stringify({ sessionId, text, groupId, mode: runMode }),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error
    throw new PromptOptimizerClientError('NETWORK', '无法连接优化服务，原文未改动。')
  }
  let payload = null
  try { payload = await response.json() } catch { /* non-JSON carrier response */ }
  if (!response.ok || payload?.ok !== true) {
    let code = typeof payload?.error?.code === 'string' ? payload.error.code : `HTTP_${response.status}`
    let message = typeof payload?.error?.message === 'string' && payload.error.message.trim() !== ''
      ? payload.error.message
      : `优化失败（HTTP ${response.status}），原文未改动。`
    if (response.status === 404 && payload?.error === undefined) {
      code = 'ROUTE_UNAVAILABLE'
      message = '插件 Host 未加载，原文未改动。'
    }
    throw new PromptOptimizerClientError(code, message, response.status)
  }
  if (typeof payload.optimizedText !== 'string' || payload.optimizedText.trim() === '') {
    throw new PromptOptimizerClientError('EMPTY_RESPONSE', '模型未返回结果，原文未改动。', 502)
  }
  return {
    optimizedText: payload.optimizedText,
    group: payload.group ?? null,
  }
}

function abortFailure(cause) {
  const error = new Error('The operation was aborted.')
  error.name = 'AbortError'
  if (cause !== undefined) error.cause = cause
  return error
}

/**
 * Incremental SSE parser. Handles arbitrary chunk boundaries and multi-line
 * data; JSON payloads are supplied by this plugin only. Comments are ignored.
 */
export function createSSEParser(onEvent) {
  let buffer = ''
  const consume = (block) => {
    if (block === '') return
    let event = 'message'
    const data = []
    for (const line of block.split(/\r?\n/)) {
      if (line === '' || line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon < 0 ? line : line.slice(0, colon)
      let value = colon < 0 ? '' : line.slice(colon + 1)
      if (value.startsWith(' ')) value = value.slice(1)
      if (field === 'event') event = value
      else if (field === 'data') data.push(value)
    }
    if (data.length === 0) return
    let parsed
    try { parsed = JSON.parse(data.join('\n')) } catch {
      throw new PromptOptimizerClientError('INVALID_STREAM', '优化预览数据格式异常，原文已恢复。', 502)
    }
    onEvent(event, parsed)
  }
  return {
    feed(chunk) {
      buffer += chunk
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() ?? ''
      for (const block of blocks) consume(block)
    },
    end() {
      if (buffer.trim() !== '') consume(buffer)
      buffer = ''
    },
  }
}

/**
 * Open the Host SSE route. Preview callbacks receive cleaned accumulated text
 * for each visible delta; a valid `done` event is required before resolving.
 * Abort cancels the reader; the caller never receives a late success afterward.
 */
export async function requestOptimizationStream({ sessionId, text, groupId, mode }, { onPreview } = {}, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch
  if (typeof fetchFn !== 'function') throw new PromptOptimizerClientError('NETWORK', '无法发起请求，原文未改动。')
  const runMode = mode === 'send' || mode === 'auto' ? 'send' : 'manual'
  let response
  try {
    response = await fetchFn(`${API_PREFIX}/optimize/stream`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'x-dsh-prompt-optimizer-client': '1' },
      body: JSON.stringify({ sessionId, text, groupId, mode: runMode }),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error
    throw new PromptOptimizerClientError('NETWORK', '无法连接流式优化服务，原文未改动。')
  }
  const contentType = typeof response.headers?.get === 'function' ? response.headers.get('content-type') ?? '' : ''
  if (!response.ok || !contentType.toLowerCase().includes('text/event-stream')) {
    let payload = null
    try { payload = JSON.parse(await response.text()) } catch { /* non-JSON carrier response */ }
    let code = typeof payload?.error?.code === 'string' ? payload.error.code : `HTTP_${response.status}`
    let message = typeof payload?.error?.message === 'string' && payload.error.message.trim() !== ''
      ? payload.error.message
      : response.ok
        ? '当前插件后台不支持流式预览，请完全退出并重新打开 DSH 后再试；原文未改动。'
        : `优化失败（HTTP ${response.status}），原文未改动。`
    if (response.status === 404 && payload?.error === undefined) {
      code = 'STREAM_UNAVAILABLE'
      message = '当前插件后台没有流式预览接口，请完全退出并重新打开 DSH 后再试；原文未改动。'
    } else if (response.ok && !contentType.toLowerCase().includes('text/event-stream')) {
      code = 'STREAM_UNAVAILABLE'
    }
    throw new PromptOptimizerClientError(code, message, response.status)
  }
  if (typeof response.body?.getReader !== 'function') {
    throw new PromptOptimizerClientError('EMPTY_RESPONSE', '浏览器未提供流式读取能力，原文未改动。', 502)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let final = null
  let streamError = null
  let malformed = null
  const parser = createSSEParser((event, payload) => {
    if (event === 'delta') {
      if (typeof payload?.text === 'string') onPreview?.(payload.text)
    } else if (event === 'done') {
      if (payload?.ok === true) final = payload
      else streamError = payload?.error ?? { code: 'EMPTY_RESPONSE', message: '模型未返回完整结果，原文已恢复。' }
    } else if (event === 'error') {
      streamError = payload?.error ?? { code: 'OPTIMIZE_FAILED', message: '优化失败，原文已恢复。' }
    }
  })
  const onAbort = () => { try { void reader.cancel() } catch { /* reader already closed */ } }
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    for (;;) {
      if (signal?.aborted) throw abortFailure()
      const { done, value } = await reader.read()
      if (signal?.aborted) throw abortFailure()
      if (done) break
      const chunk = typeof value === 'string' ? value : decoder.decode(value, { stream: true })
      try { parser.feed(chunk) } catch (error) { malformed = error; break }
      if (signal?.aborted) throw abortFailure()
      if (streamError !== null) break
    }
    if (signal?.aborted) throw abortFailure()
    if (malformed === null && streamError === null) {
      try { parser.feed(decoder.decode()); parser.end() } catch (error) { malformed = error }
    }
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw abortFailure(error)
    if (error instanceof PromptOptimizerClientError) throw error
    throw new PromptOptimizerClientError('STREAM_INTERRUPTED', '优化预览连接中断，原文已恢复。', 502)
  } finally {
    signal?.removeEventListener('abort', onAbort)
    try { reader.releaseLock?.() } catch { /* a pending read is already cancelled */ }
  }
  if (signal?.aborted) throw abortFailure()
  if (malformed !== null) throw malformed
  if (streamError !== null) {
    const code = typeof streamError.code === 'string' ? streamError.code : 'OPTIMIZE_FAILED'
    const message = typeof streamError.message === 'string' && streamError.message.trim() !== ''
      ? streamError.message : '优化失败，原文已恢复。'
    throw new PromptOptimizerClientError(code, message, 502)
  }
  if (final === null) throw new PromptOptimizerClientError('EMPTY_RESPONSE', '模型未返回完整结果，原文已恢复。', 502)
  if (typeof final.optimizedText !== 'string' || final.optimizedText.trim() === '') {
    throw new PromptOptimizerClientError('EMPTY_RESPONSE', '模型未返回结果，原文已恢复。', 502)
  }
  return { optimizedText: final.optimizedText, group: final.group ?? null }
}
