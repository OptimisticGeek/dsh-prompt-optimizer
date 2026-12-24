/** Host half: volatile plugin config and the optimize route. */
import z from '@deepseek-ai/schemastery'
import {
  API_PREFIX, DEFAULT_EXPERT_PROMPT, DEFAULT_SELECTED_GROUP_ID, MAX_INPUT_CHARS, MAX_SYSTEM_PROMPT_CHARS, PLUGIN_ID,
  buildOptimizationSystemPrompt, enabledPromptGroups, isSmartGroupId,
  parsePromptGroups, resolveSelectedGroup, resolveSmartPrompt,
} from './prompt-files.js'
import { EXPERT_PROMPT_SERVICE, MAX_EXPERT_PROMPT_CHARS, resolveExpertPrompt } from '../shared/expert-prompt.js'
import {
  OptimizerError, compressBlankLines, optimizationTimeoutMsFor, publicError, readConfigValue, runOptimization,
} from './optimizer.js'
import { resolveEffectiveModelRoute } from './auxiliary-route.js'
import { migrateLegacyGroupsJson, migrateLegacySystemPrompt } from './compat.js'
import { appendOptimizationLog } from './optimization-log.js'
import { readConversationContext } from './conversation-context.js'
import { parseHistoryConfig } from '../shared/history-config.js'
import { DEFAULT_REASONING_EFFORT, normalizeReasoningEffort } from '../shared/reasoning-config.js'
import { DEFAULT_MODEL_SOURCE, normalizeModelSource } from '../shared/model-source.js'
import { DEFAULT_OPTIMIZE_MOUSE_ACTIONS, DEFAULT_OPTIMIZE_SEND_DELAY_MS } from '../shared/mouse-strategy.js'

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
  /** Retired automatic-send preference kept only for saved-config compatibility; never read or shown. */
  optimizeBeforeSend: z.boolean().default(false).volatile(),
  /** Retired two-state preference read only to migrate old configs into optimizeMouseStrategy. */
  optimizeMouseButtonsSwapped: z.boolean().default(false).volatile(),
  /** Retired preset id kept only to migrate existing saved configs into the two independent actions. */
  optimizeMouseStrategy: z.string().default('').volatile(),
  /** Independent left-button action: off | optimize | send. Default preserves optimize-only. */
  optimizeMouseLeftAction: z.string().default(DEFAULT_OPTIMIZE_MOUSE_ACTIONS.left).volatile(),
  /** Independent right-button action: off | optimize | send. Default preserves optimize-and-send. */
  optimizeMouseRightAction: z.string().default(DEFAULT_OPTIMIZE_MOUSE_ACTIONS.right).volatile(),
  /** Countdown after a successful streamed rewrite before an explicit auto-send submits. */
  optimizeSendDelayMs: z.number().default(DEFAULT_OPTIMIZE_SEND_DELAY_MS).volatile(),
  /** Selected adapter-owned reasoning effort: default low (thinking on); off closes thinking. */
  reasoningEffort: z.string().default(DEFAULT_REASONING_EFFORT).volatile(),
  /** Optimizer model source: 'auxiliary' (default) follows DSH's shared auxiliary model; 'primary' uses the session model. Releases without the auxiliary-model service always resolve to the primary model. */
  modelSource: z.string().default(DEFAULT_MODEL_SOURCE).volatile(),
  /** When enabled, a native send of an un-optimized draft is rewritten once before submitting; already-optimized drafts pass through untouched. Default off. */
  preSendOptimize: z.boolean().default(false).volatile(),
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

/** Read the saved reasoning effort live; an empty/malformed stored value falls back to low. */
export function currentReasoningEffort(config) {
  return normalizeReasoningEffort(readConfigValue(config?.reasoningEffort, DEFAULT_REASONING_EFFORT), DEFAULT_REASONING_EFFORT)
}

/** Read the saved model source live; anything unrecognized follows the auxiliary default. */
export function currentModelSource(config) {
  return normalizeModelSource(readConfigValue(config?.modelSource, DEFAULT_MODEL_SOURCE))
}

/**
 * Report the selectable reasoning efforts of the model the optimizer would
 * actually use for this session — the shared auxiliary model when the user
 * selected it and this DSH version provides one, otherwise the session model
 * (or the deployment default when there is no session/model). The payload also
 * names the configured and effective model sources so the settings page can
 * explain a primary-model fallback without reading any provider detail.
 * DSH's exact-model metadata is the authority for both native and third-party
 * adapters; configured pi-ai reasoningEfforts are already reflected there.
 * Adapter errors stay private: the browser receives only a stable safe error.
 */
export async function handleReasoningEffortsRequest(ctx, config, request) {
  let sessionId
  try { sessionId = new URL(request.url).searchParams.get('sessionId')?.trim() || undefined } catch { /* treat as no session */ }
  const modelSource = currentModelSource(config)
  const { route, source, auxiliaryAvailable } = await resolveEffectiveModelRoute({ ctx, sessionId, modelSource })
  if (route === undefined) {
    return json({ ok: false, error: { code: 'NO_MODEL', message: '未找到当前会话或默认模型，无法读取思考档位。' } }, 503)
  }
  const llm = ctx?.llm ?? ctx?.get?.('llm')
  if (!llm || typeof llm.resolveModelInfo !== 'function') {
    return json({ ok: false, error: { code: 'MODEL_EFFORTS_UNAVAILABLE', message: '无法读取当前模型的思考档位，优化将沿用默认策略。' } }, 502)
  }
  let info
  try { info = await llm.resolveModelInfo(route.provider, route.model) } catch {
    ctx?.logger?.warn?.(`${PLUGIN_ID}: failed to read model reasoning efforts`)
    return json({ ok: false, error: { code: 'MODEL_EFFORTS_UNAVAILABLE', message: '无法读取当前模型的思考档位，优化将沿用默认策略。' } }, 502)
  }
  const seen = new Set()
  const efforts = []
  for (const effort of Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []) {
    if (effort === null || typeof effort !== 'object' || typeof effort.id !== 'string' || effort.id.trim() === '' || seen.has(effort.id)) continue
    seen.add(effort.id)
    const name = typeof effort.name === 'string' && effort.name.trim() !== '' ? effort.name : effort.id
    efforts.push({
      id: effort.id,
      name,
      ...(typeof effort.description === 'string' && effort.description !== '' ? { description: effort.description } : {}),
    })
  }
  const defaultEffort = typeof info?.reasoning?.defaultEffort === 'string' && seen.has(info.reasoning.defaultEffort) ? info.reasoning.defaultEffort : undefined
  return json({
    ok: true,
    model: {
      provider: route.provider,
      id: route.model,
      name: typeof info?.name === 'string' && info.name.trim() !== '' ? info.name : route.model,
    },
    efforts,
    ...(defaultEffort === undefined ? {} : { defaultEffort }),
    modelSource,
    effectiveSource: source,
    auxiliaryAvailable,
  })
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
  // "auto" is accepted only as a legacy wire alias for explicit optimize-and-send.
  const mode = body?.mode === 'send' || body?.mode === 'auto' ? 'send' : 'manual'
  if (typeof text !== 'string' || text.trim() === '') return errorResponse(publicError('EMPTY_INPUT'))
  if (text.length > MAX_INPUT_CHARS) return errorResponse(publicError('INPUT_TOO_LONG'))
  const controller = new AbortController()
  // The generation budget starts only after provider-independent preparation
  // (route resolution, profile parsing, session reads), so slow catalog probes
  // are not charged to the rewrite window. Client cancellation stays wired first.
  let timeout
  const clientSignal = request.signal
  const abortOnClientCancel = () => { controller.abort() }
  if (clientSignal !== undefined) {
    if (clientSignal.aborted) controller.abort()
    else clientSignal.addEventListener('abort', abortOnClientCancel, { once: true })
  }
  try {
    const { route, source: modelSourceUsed } = await resolveEffectiveModelRoute({ ctx, sessionId, modelSource: currentModelSource(config), signal: controller.signal })
    if (route === undefined) throw publicError('NO_MODEL')
    const llm = ctx?.llm ?? ctx?.get?.('llm')
    const { group, systemPrompt, smartPrompt } = currentOptimizationProfile(config, body?.groupId)
    const historyConfig = parseHistoryConfig(readConfigValue(config?.historyConfigJson, ''))
    const conversationContext = await readConversationContext(ctx, sessionId, historyConfig)
    timeout = setTimeout(() => controller.abort(), optimizationTimeoutMsFor(text))
    timeout.unref?.()
    const { optimizedText } = await runOptimization({
      llm, route, text, signal: controller.signal, smartPrompt, systemPrompt, conversationContext,
      reasoningPreference: currentReasoningEffort(config),
    })
    writeOptimizationLog(ctx, {
      timestamp: new Date(startedAt).toISOString(),
      level: 'info',
      mode,
      durationMs: Date.now() - startedAt,
      success: true,
      sessionId,
      groupId: group.id,
      modelSource: modelSourceUsed,
      model: `${route.provider}/${route.model}`,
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

function serverSentEvent(event, payload) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
}

/**
 * Preview deltas carry the whole accumulated text, so emitting every chunk is
 * quadratic in output length. A short send gate collapses bursty frames; the
 * `done` event remains the commit point with the final text either way.
 */
const DELTA_PREVIEW_THROTTLE_MS = 60

/**
 * Same single-call optimizer, delivered as Server-Sent Events. `delta` carries
 * the cleaned accumulated visible text for live composer preview; `done` is the
 * commit point with the final text and resolved career; failures use `error`.
 * Closing or aborting the request cancels the model call and suppresses every
 * later event, so no completion can trigger refill/send after cancellation.
 */
export async function handleOptimizeStreamRequest(ctx, config, request) {
  const startedAt = Date.now()
  let body
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, error: { code: 'INVALID_JSON', message: '请求体不是合法 JSON。' } }, 400)
  }
  const text = body?.text
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : undefined
  const mode = body?.mode === 'send' || body?.mode === 'auto' ? 'send' : 'manual'
  if (typeof text !== 'string' || text.trim() === '') return errorResponse(publicError('EMPTY_INPUT'))
  if (text.length > MAX_INPUT_CHARS) return errorResponse(publicError('INPUT_TOO_LONG'))

  const runtime = new AbortController()
  // Same budget placement as the buffered route: start it once preparation is
  // done, so catalog probes never consume the rewrite window.
  let timeout
  let lastDeltaSentAt = 0
  const clientSignal = request.signal
  const encoder = new TextEncoder()
  let closed = false
  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    clearTimeout(timeout)
    clientSignal?.removeEventListener('abort', onClientAbort)
  }
  function onClientAbort() {
    closed = true
    runtime.abort()
  }
  if (clientSignal?.aborted) onClientAbort()
  else clientSignal?.addEventListener('abort', onClientAbort, { once: true })

  const stream = new ReadableStream({
    start(output) {
      let streamClosed = false
      const send = (event, payload) => {
        if (closed || streamClosed) return
        try {
          output.enqueue(encoder.encode(serverSentEvent(event, payload)))
        } catch {
          closed = true
        }
      }
      const finish = () => {
        cleanup()
        if (streamClosed) return
        streamClosed = true
        try { output.close() } catch { /* client already closed the stream */ }
      }
      const run = async () => {
        try {
          if (closed || runtime.signal.aborted) return
          const { route, source: modelSourceUsed } = await resolveEffectiveModelRoute({ ctx, sessionId, modelSource: currentModelSource(config), signal: runtime.signal })
          if (route === undefined) throw publicError('NO_MODEL')
          const llm = ctx?.llm ?? ctx?.get?.('llm')
          const { group, systemPrompt, smartPrompt } = currentOptimizationProfile(config, body?.groupId)
          const historyConfig = parseHistoryConfig(readConfigValue(config?.historyConfigJson, ''))
          const conversationContext = await readConversationContext(ctx, sessionId, historyConfig)
          timeout = setTimeout(() => runtime.abort(), optimizationTimeoutMsFor(text))
          timeout.unref?.()
          const { optimizedText } = await runOptimization({
            llm, route, text, signal: runtime.signal, smartPrompt, systemPrompt, conversationContext,
            reasoningPreference: currentReasoningEffort(config),
            onDelta(raw) {
              if (closed || runtime.signal.aborted) return
              const preview = compressBlankLines(String(raw ?? '').trim())
              if (preview === '') return
              const now = Date.now()
              if (lastDeltaSentAt !== 0 && now - lastDeltaSentAt < DELTA_PREVIEW_THROTTLE_MS) return
              lastDeltaSentAt = now
              send('delta', { text: preview })
            },
          })
          if (closed || runtime.signal.aborted) return
          writeOptimizationLog(ctx, {
            timestamp: new Date(startedAt).toISOString(), level: 'info', mode,
            durationMs: Date.now() - startedAt, success: true, sessionId, groupId: group.id,
            modelSource: modelSourceUsed, model: `${route.provider}/${route.model}`,
            contextChars: Array.from(conversationContext).length, before: text, after: optimizedText,
          })
          send('done', { ok: true, optimizedText, group: { id: group.id, label: group.label } })
        } catch (error) {
          const clientAborted = clientSignal?.aborted === true
          const failure = error instanceof OptimizerError
            ? error
            : publicError(runtime.signal.aborted ? 'TIMEOUT' : error?.code, error)
          writeOptimizationLog(ctx, {
            timestamp: new Date(startedAt).toISOString(), level: clientAborted ? 'warn' : 'error', mode,
            durationMs: Date.now() - startedAt, success: false,
            errorCode: clientAborted ? 'CLIENT_ABORTED' : failure.code,
            sessionId, before: text, after: null,
          })
          if (!clientAborted) {
            ctx?.logger?.warn?.(`${PLUGIN_ID}: optimization stream failed (${failure.code})`)
            send('error', { ok: false, error: { code: failure.code, message: failure.message } })
          }
        } finally {
          finish()
        }
      }
      void run()
    },
    cancel() {
      closed = true
      runtime.abort()
      cleanup()
    },
  })
  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'connection': 'keep-alive',
      'x-accel-buffering': 'no',
    },
  })
}

/** Register the optimize route on the shared authenticated /api Fetch channel. */
export function apply(ctx, config) {
  // The preset-scoped dynamic persona injects this service and reads it at each assembly.
  if (typeof ctx.provide === 'function') {
    ctx.provide(EXPERT_PROMPT_SERVICE, {
      current: () => {
        try {
          return currentExpertPrompt(config)
        } catch (error) {
          // An out-of-band oversized expertPrompt must never break every assembly
          // of the preset's system prompt; fall back to the built-in persona and warn.
          ctx.logger?.warn?.(`${PLUGIN_ID}: expert prompt unavailable (${error?.code ?? 'UNKNOWN'}), using the built-in default`)
          return DEFAULT_EXPERT_PROMPT
        }
      },
    })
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
    scoped.effect(() => scoped.connection.fetch.register({
      path: `${API_PREFIX}/optimize/stream`,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: (request) => handleOptimizeStreamRequest(ctx, config, request),
    }))
    scoped.effect(() => scoped.connection.fetch.register({
      path: `${API_PREFIX}/reasoning-efforts`,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: (request) => handleReasoningEffortsRequest(ctx, config, request),
    }))
  })
}
