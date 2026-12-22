/** Host half: volatile plugin config and the optimize route. */
import z from '@deepseek-ai/schemastery'
import {
  API_PREFIX, DEFAULT_EXPERT_PROMPT, DEFAULT_SELECTED_GROUP_ID, MAX_INPUT_CHARS, MAX_SYSTEM_PROMPT_CHARS, PLUGIN_ID,
  buildOptimizationSystemPrompt, enabledPromptGroups, isSmartGroupId,
  parsePromptGroups, resolveSelectedGroup, resolveSmartPrompt,
} from './prompt-files.js'
import { EXPERT_PROMPT_SERVICE, MAX_EXPERT_PROMPT_CHARS, resolveExpertPrompt } from '../shared/expert-prompt.js'
import {
  OptimizerError, optimizationTimeoutMsFor, publicError, readConfigValue, resolveModelRoute, runOptimization,
} from './optimizer.js'
import { migrateLegacyGroupsJson, migrateLegacySystemPrompt } from './compat.js'
import { appendOptimizationLog } from './optimization-log.js'
import { readConversationContext } from './conversation-context.js'
import { parseHistoryConfig } from '../shared/history-config.js'

export const name = PLUGIN_ID
export const inject = ['llm']

/**
 * Editable, live plugin settings. An empty systemPrompt or groupsJson means "not
 * customized": the current built-in default is used, so later built-in upgrades
 * apply automatically. Values persist through the DSH settings service.
 */
export const Config = z.object({
  /** Editable smart prompt; empty follows the built-in default. */
  systemPrompt: z.string().default('').volatile(),
  /** Editable 提示词专家 persona; empty follows prompt/expert_default.md. Read live by the integrated preset. */
  expertPrompt: z.string().default('').volatile(),
  /** Composer 自动优化 switch: off sends the raw draft, on optimizes before sending. */
  optimizeBeforeSend: z.boolean().default(false).volatile(),
  /** Composer scene selection: 'smart' injects all scenes for routing; any real group id injects only that scene. */
  selectedGroupId: z.string().default(DEFAULT_SELECTED_GROUP_ID).volatile(),
  /** Editable scenes as a JSON array string; empty follows the built-in catalogue. */
  groupsJson: z.string().default('').volatile(),
  /** Editable history-injection parameters as JSON; empty follows the built-in defaults. */
  historyConfigJson: z.string().default('').volatile(),
  /** Retired workflow setting kept only so older saved configs still parse; never read or shown. */
  iterationProfilesJson: z.string().default('').volatile(),
  /** Retired workflow setting kept only so older saved configs still parse; never read or shown. */
  iterationProfileId: z.string().default('').volatile(),
  /** Retired workflow setting kept only so older saved configs still parse; never read or shown. */
  autoIterateWithoutAsking: z.boolean().default(false).volatile(),
})

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

function errorResponse(error) {
  const failure = error instanceof OptimizerError ? error : publicError(error?.code, error)
  return json({ ok: false, error: { code: failure.code, message: failure.message } }, failure.status)
}

function writeOptimizationLog(ctx, record) {
  try {
    appendOptimizationLog(record)
  } catch (error) {
    ctx?.logger?.warn?.(`${PLUGIN_ID}: failed to write optimization log`)
  }
}

/** Read the accepted smart prompt at request time so unsaved drafts never leak into calls. */
export function currentSystemPrompt(config) {
  const prompt = resolveSmartPrompt(migrateLegacySystemPrompt(readConfigValue(config?.systemPrompt, '')))
  if (prompt.length > MAX_SYSTEM_PROMPT_CHARS) throw publicError('SYSTEM_PROMPT_TOO_LONG')
  return prompt
}

/**
 * Resolve the current 提示词专家 persona for prompt assembly. The integrated
 * preset reads this through a shared Host service on every assembly, so an
 * accepted setting applies without reinstalling the bundle or restarting DSH.
 */
export function currentExpertPrompt(config) {
  const raw = readConfigValue(config?.expertPrompt, '')
  const prompt = resolveExpertPrompt(raw, DEFAULT_EXPERT_PROMPT)
  if (prompt.length > MAX_EXPERT_PROMPT_CHARS) throw publicError('EXPERT_PROMPT_TOO_LONG')
  return prompt
}

/**
 * Resolve the request's scene selection once: smart injects every enabled
 * scene, while an enabled concrete choice injects just that scene. A disabled
 * saved/requested choice falls back to smart; disabled scenes never enter the
 * model-facing prompt.
 */
export function currentOptimizationProfile(config, requestedGroupId) {
  const smartPrompt = currentSystemPrompt(config)
  const groups = parsePromptGroups(migrateLegacyGroupsJson(readConfigValue(config?.groupsJson, '')))
  const selectedGroupId = readConfigValue(config?.selectedGroupId, DEFAULT_SELECTED_GROUP_ID)
  const preferredId = typeof requestedGroupId === 'string' && requestedGroupId !== '' ? requestedGroupId : selectedGroupId
  const group = resolveSelectedGroup(groups, preferredId)
  const smart = isSmartGroupId(group.id)
  return {
    group, groups, enabledGroups: enabledPromptGroups(groups), smart, smartPrompt,
    systemPrompt: buildOptimizationSystemPrompt({
      smartPrompt, groups, groupId: smart ? undefined : group.id,
    }),
  }
}

/**
 * Fetch-compatible optimize handler. It returns JSON for every failure and never
 * touches the draft: the browser owns refill, undo, and original-text retention.
 */
export async function handleOptimizeRequest(ctx, config, request) {
  const startedAt = Date.now()
  let body
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, error: { code: 'INVALID_JSON', message: '请求体不是合法 JSON。' } }, 400)
  }
  const text = body?.text
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : undefined
  const mode = body?.mode === 'auto' ? 'auto' : 'manual'
  if (typeof text !== 'string' || text.trim() === '') return errorResponse(publicError('EMPTY_INPUT'))
  if (text.length > MAX_INPUT_CHARS) return errorResponse(publicError('INPUT_TOO_LONG'))
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), optimizationTimeoutMsFor(text))
  timeout.unref?.()
  const clientSignal = request.signal
  const abortOnClientCancel = () => { controller.abort() }
  if (clientSignal !== undefined) {
    if (clientSignal.aborted) controller.abort()
    else clientSignal.addEventListener('abort', abortOnClientCancel, { once: true })
  }
  try {
    const route = resolveModelRoute(ctx, sessionId)
    if (route === undefined) throw publicError('NO_MODEL')
    const llm = ctx?.llm ?? ctx?.get?.('llm')
    const { group, systemPrompt, smartPrompt } = currentOptimizationProfile(config, body?.groupId)
    const historyConfig = parseHistoryConfig(readConfigValue(config?.historyConfigJson, ''))
    const conversationContext = readConversationContext(ctx, sessionId, historyConfig)
    const { optimizedText } = await runOptimization({
      llm, route, text, signal: controller.signal, smartPrompt, systemPrompt, conversationContext,
    })
    writeOptimizationLog(ctx, {
      timestamp: new Date(startedAt).toISOString(),
      level: 'info',
      mode,
      durationMs: Date.now() - startedAt,
      success: true,
      sessionId,
      groupId: group.id,
      contextChars: Array.from(conversationContext).length,
      before: text,
      after: optimizedText,
    })
    return json({ ok: true, optimizedText, group: { id: group.id, label: group.label } })
  } catch (error) {
    if (clientSignal?.aborted) {
      writeOptimizationLog(ctx, {
        timestamp: new Date(startedAt).toISOString(),
        level: 'warn',
        mode,
        durationMs: Date.now() - startedAt,
        success: false,
        errorCode: 'CLIENT_ABORTED',
        sessionId,
        before: text,
        after: null,
      })
      return json({ ok: false, error: { code: 'CLIENT_ABORTED', message: '请求已取消。' } }, 499)
    }
    const failure = error instanceof OptimizerError
      ? error
      : publicError(controller.signal.aborted ? 'TIMEOUT' : error?.code, error)
    writeOptimizationLog(ctx, {
      timestamp: new Date(startedAt).toISOString(),
      level: 'error',
      mode,
      durationMs: Date.now() - startedAt,
      success: false,
      errorCode: failure.code,
      sessionId,
      before: text,
      after: null,
    })
    ctx?.logger?.warn?.(`${PLUGIN_ID}: optimization failed (${failure.code})`)
    return errorResponse(failure)
  } finally {
    clearTimeout(timeout)
    clientSignal?.removeEventListener('abort', abortOnClientCancel)
  }
}

/** Register the optimize route on the shared authenticated /api Fetch channel. */
export function apply(ctx, config) {
  // The preset-scoped dynamic persona injects this service and reads it at each assembly.
  if (typeof ctx.provide === 'function') {
    ctx.provide(EXPERT_PROMPT_SERVICE, { current: () => currentExpertPrompt(config) })
  }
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
  })
}
