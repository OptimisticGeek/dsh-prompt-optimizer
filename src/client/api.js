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

/** Call the Host optimizer. Never mutates the draft; resolves to cleaned optimized text. */
export async function requestOptimization({ sessionId, text, groupId, mode }, signal, fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch
  if (typeof fetchFn !== 'function') {
    throw new PromptOptimizerClientError('NETWORK', '无法发起请求，原文未改动。')
  }
  const runMode = mode === 'auto' ? 'auto' : 'manual'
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
