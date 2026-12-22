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
  return {
    model: { provider, id, name },
    efforts,
    ...(defaultEffort === undefined ? {} : { defaultEffort }),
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
