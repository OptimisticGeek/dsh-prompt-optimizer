/** Host half: volatile plugin config, optimization route, and health route. */
import z from '@deepseek-ai/schemastery'
import {
  API_PREFIX, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SYSTEM_PROMPT,
  MAX_INPUT_CHARS, MAX_SYSTEM_PROMPT_CHARS, OPTIMIZER_TIMEOUT_MS, PLUGIN_ID,
  SMART_GROUP_ID, SMART_GROUP_LABEL, buildOptimizationSystemPrompt, findPromptGroup, isSmartGroupId,
  normalizeSystemPrompt, parsePromptGroups,
} from '../shared/prompt.js'
import {
  OptimizerError, publicMessageForCode, readConfigValue, resolveModelRoute, runOptimization,
} from './optimizer.js'
import { collectPtaskContext } from './ptask.js'
import { migrateLegacyGroupsJson, migrateLegacySystemPrompt } from './compat.js'

export const name = PLUGIN_ID
export const inject = ['llm']

/** Editable, live plugin settings. Values persist through the DSH settings service. */
export const Config = z.object({
  /** Shared quality standard; legacy defaults are migrated on read, never inside the config schema. */
  systemPrompt: z.string().default(DEFAULT_SYSTEM_PROMPT).volatile(),
  /** Composer 自动优化 switch: off sends the raw draft, on optimizes before sending. */
  optimizeBeforeSend: z.boolean().default(false).volatile(),
  /** Composer scene selection: 'smart' injects all scenes for routing; any real group id injects only that scene. */
  selectedGroupId: z.string().default(DEFAULT_SELECTED_GROUP_ID).volatile(),
  /** Editable groups as a JSON array string; legacy defaults are migrated on read, never inside the config schema. */
  groupsJson: z.string().default(DEFAULT_PROMPT_GROUPS_JSON).volatile(),
})

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

function errorResponse(error) {
  const known = error instanceof OptimizerError ? error : undefined
  const code = known?.code ?? (typeof error?.code === 'string' ? error.code : 'OPTIMIZE_FAILED')
  let status = known?.status ?? (code === 'NO_MODEL' || code === 'LLM_UNAVAILABLE' ? 503 : 502)
  if (code === 'NO_MODEL' || code === 'LLM_UNAVAILABLE') status = 503
  if (code === 'TIMEOUT') status = 504
  const message = known?.message ?? publicMessageForCode(code, error?.message)
  return json({ ok: false, error: { code, message } }, status)
}

function statusForPublicError(code) {
  if (code === 'NO_MODEL' || code === 'LLM_UNAVAILABLE') return 503
  if (code === 'TIMEOUT') return 504
  return 502
}

/** Read the accepted system prompt at request time so unsaved drafts never leak into calls. */
export function currentSystemPrompt(config) {
  const raw = readConfigValue(config?.systemPrompt, DEFAULT_SYSTEM_PROMPT)
  const prompt = normalizeSystemPrompt(migrateLegacySystemPrompt(raw))
  if (prompt === '' || prompt.length > MAX_SYSTEM_PROMPT_CHARS) throw new OptimizerError('EMPTY_SYSTEM_PROMPT', publicMessageForCode('EMPTY_SYSTEM_PROMPT'), 400)
  return prompt
}

/**
 * Resolve the request's scene selection once: smart is the one mode that
 * injects every scene, while a concrete choice injects just that scene.
 */
export function currentOptimizationProfile(config, requestedGroupId) {
  const basePrompt = currentSystemPrompt(config)
  const groups = parsePromptGroups(migrateLegacyGroupsJson(readConfigValue(config?.groupsJson, DEFAULT_PROMPT_GROUPS_JSON)))
  const selectedGroupId = readConfigValue(config?.selectedGroupId, DEFAULT_SELECTED_GROUP_ID)
  const preferredId = typeof requestedGroupId === 'string' && requestedGroupId !== '' ? requestedGroupId : selectedGroupId
  const smart = isSmartGroupId(preferredId)
  const group = smart ? { id: SMART_GROUP_ID, label: SMART_GROUP_LABEL } : findPromptGroup(groups, preferredId)
  return {
    group, groups, smart,
    systemPrompt: buildOptimizationSystemPrompt({
      basePrompt, groups, groupId: smart ? undefined : group.id,
    }),
  }
}

/**
 * Fetch-compatible optimize handler. It returns JSON for every failure and never
 * touches the draft: the browser owns refill, undo, and original-text retention.
 */
export async function handleOptimizeRequest(ctx, config, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, error: { code: 'INVALID_JSON', message: '请求体不是合法 JSON。' } }, 400)
  }
  const text = body?.text
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : undefined
  if (typeof text !== 'string' || text.trim() === '') {
    return errorResponse(new OptimizerError('EMPTY_INPUT', publicMessageForCode('EMPTY_INPUT'), 400))
  }
  if (text.length > MAX_INPUT_CHARS) {
    return json({ ok: false, error: { code: 'INPUT_TOO_LONG', message: `输入内容过长（最多 ${MAX_INPUT_CHARS} 个字符），请精简后重试。` } }, 413)
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), OPTIMIZER_TIMEOUT_MS)
  timeout.unref?.()
  const clientSignal = request.signal
  const abortOnClientCancel = () => { controller.abort() }
  if (clientSignal !== undefined) {
    if (clientSignal.aborted) controller.abort()
    else clientSignal.addEventListener('abort', abortOnClientCancel, { once: true })
  }
  try {
    const route = resolveModelRoute(ctx, sessionId)
    if (route === undefined) throw new OptimizerError('NO_MODEL', publicMessageForCode('NO_MODEL'), 503)
    const llm = ctx?.llm ?? ctx?.get?.('llm')
    const startedAt = Date.now()
    const { group, smart, systemPrompt: baseSystemPrompt } = currentOptimizationProfile(config, body?.groupId)
    // Optional project context: undefined when ptask is not installed, otherwise a
    // bounded result that also feeds the brief attribution shown in the dock.
    const ptaskContext = await collectPtaskContext(ctx, sessionId, text)
    const systemPrompt = ptaskContext?.block ? `${baseSystemPrompt}\n\n${ptaskContext.block}` : baseSystemPrompt
    const result = await runOptimization({
      llm, route, systemPrompt, text, signal: controller.signal,
      smart, sceneLabel: smart ? undefined : group.label,
    })
    const payload = {
      ok: true,
      optimizedText: result.optimizedText,
      model: { provider: route.provider, model: route.model },
      group: { id: group.id, label: group.label },
      usage: result.usage,
      reasoning: { optimization: result.reasoningEffort ?? null },
      durationMs: Date.now() - startedAt,
    }
    if (ptaskContext !== undefined) {
      payload.ptask = {
        installed: true,
        used: ptaskContext.used === true && ptaskContext.tasks.length > 0,
        tasks: ptaskContext.tasks.map(task => ({
          id: task.id,
          title: task.title,
          status: typeof task.status === 'string' ? task.status : '',
        })),
      }
    }
    return json(payload)
  } catch (error) {
    if (clientSignal?.aborted) {
      return json({ ok: false, error: { code: 'CLIENT_ABORTED', message: '请求已取消。' } }, 499)
    }
    let failure = error
    if (controller.signal.aborted && !(error instanceof OptimizerError)) {
      failure = new OptimizerError('TIMEOUT', publicMessageForCode('TIMEOUT'), 504, error)
    } else if (!(error instanceof OptimizerError)) {
      const code = typeof error?.code === 'string' ? error.code : 'OPTIMIZE_FAILED'
      failure = new OptimizerError(code, publicMessageForCode(code, error?.message), statusForPublicError(code), error)
    }
    ctx?.logger?.warn?.(`${PLUGIN_ID}: optimization failed (${failure.code})`)
    return errorResponse(failure)
  } finally {
    clearTimeout(timeout)
    clientSignal?.removeEventListener('abort', abortOnClientCancel)
  }
}

/** Register the plugin routes on the shared authenticated /api Fetch channel. */
export function apply(ctx, config) {
  // The bundle renders its own Plugins-page form instead of schema-generated fields.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })
  ctx.inject(['connection'], (scoped) => {
    scoped.effect(() => scoped.connection.fetch.register({
      path: `${API_PREFIX}/optimize`,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: (request) => handleOptimizeRequest(ctx, config, request),
    }))
    scoped.effect(() => scoped.connection.fetch.register({
      path: `${API_PREFIX}/health`,
      methods: ['GET'],
      fetch: () => json({ ok: true, plugin: PLUGIN_ID, version: '1.0.0' }),
    }))
  })
}
