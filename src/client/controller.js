/** Browser-side optimizer state machine, undo history, scene selection, preferences, and pre-submit gate. */
import { requestOptimization, requestOptimizationStream, requestReasoningEfforts } from './api.js'
import {
  DEFAULT_SELECTED_GROUP_ID, isGroupEnabled, parsePromptGroups, resolveSelectedGroup,
} from './prompt-assets.js'
import { DEFAULT_OPTIMIZE_SEND_DELAY_MS, normalizeSendDelayMs } from '../shared/mouse-strategy.js'

export const IDLE_STATE = Object.freeze({ status: 'idle' })
/** Bounded recovery for a settings read racing a plugin/host reload; manual refresh remains available afterwards. */
export const REASONING_EFFORTS_RETRY_DELAYS_MS = Object.freeze([500, 1500, 3000])
/** Auto-retry budget for one failed optimization: at most two extra attempts (three calls in total). */
export const OPTIMIZE_MAX_RETRIES = 2
/** Wall-clock gap between auto-retries; long enough to let a transient hiccup clear, short enough to stay responsive. */
export const OPTIMIZE_RETRY_DELAY_MS = 800
/**
 * Only "the model returned no usable result" hiccups are auto-retried. Service-level
 * failures (TIMEOUT, LLM_UNAVAILABLE, NO_MODEL, INPUT_TOO_LONG, ...) surface immediately:
 * retrying them during an outage would only compound latency without helping.
 */
export const RETRYABLE_OPTIMIZE_ERROR_CODES = Object.freeze(['EMPTY_RESPONSE', 'EMPTY_OPTIMIZED'])

/** Whether one optimization failure is worth an automatic retry (never an abort). */
export function isRetryableOptimizeError(error) {
  if (error === null || typeof error !== 'object' || error.name === 'AbortError') return false
  return RETRYABLE_OPTIMIZE_ERROR_CODES.includes(typeof error.code === 'string' ? error.code : '')
}

function asMessage(error) {
  const message = typeof error?.message === 'string' ? error.message.trim() : ''
  return message === '' ? '优化失败，原文未改动。' : message
}

function abortError() {
  const error = new Error('aborted')
  error.name = 'AbortError'
  return error
}

/**
 * Owns everything that must stay consistent across the toolbar and submit
 * wrapper: per-session states, cancellation, refill and undo, scene selection
 * and one-shot explicit optimize-and-send. Ordinary native sends pass through
 * untouched unless the optional pre-send optimization switch is enabled, in
 * which case an un-optimized draft is rewritten once before its submit resumes
 * and an already-optimized draft is never rewritten. React components only
 * render immutable snapshots.
 */
export class PromptOptimizerController {
  constructor({ ctx, form, api = requestOptimization, streamApi, effortsApi = requestReasoningEfforts, effortsRetryDelaysMs = REASONING_EFFORTS_RETRY_DELAYS_MS, sleep, notifyMessage }) {
    this.ctx = ctx
    this.form = form
    this.api = api
    // Real clients use SSE previews. Tests supplying a custom buffered api keep that transport unless streamApi is injected.
    this.streamApi = streamApi === undefined ? (api === requestOptimization ? requestOptimizationStream : undefined) : streamApi
    this.effortsApi = effortsApi
    this.effortsRetryDelaysMs = Array.isArray(effortsRetryDelaysMs) ? effortsRetryDelaysMs.filter(delay => Number.isFinite(delay) && delay >= 0) : []
    this.sleep = sleep ?? (delay => new Promise(resolve => { setTimeout(resolve, delay) }))
    // Unified user-facing notice hook (retry progress + final failure), wired to DSH Messages by the client entry.
    this.notifyMessage = typeof notifyMessage === 'function' ? notifyMessage : () => {}
    this.disposed = false
    this.selectedGroupId = DEFAULT_SELECTED_GROUP_ID
    this.optimizeSendDelayMs = DEFAULT_OPTIMIZE_SEND_DELAY_MS
    this.groups = parsePromptGroups(undefined)
    this.states = new Map()
    this.ops = new Map()
    this.pendingResumes = new Map()
    this.listeners = new Set()
    this.opSeq = 0
    this.shellSessions = new WeakMap()
    this.nativeSubmits = new WeakMap()
    this.patchedProtos = new Map()
    this.uninstallers = []
    this.subscribe = this.subscribe.bind(this)
    this.getSessionState = this.getSessionState.bind(this)
    this.unsubscribeConfig = this.form?.subscribe?.(() => this.syncConfig()) ?? (() => {})
    this.syncConfig()
    this.installGate()
  }

  subscribe(listener) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSessionState(sessionId) {
    return this.states.get(sessionId) ?? IDLE_STATE
  }

  notify() {
    for (const listener of [...this.listeners]) {
      try { listener() } catch { /* a subscriber must not break other subscribers */ }
    }
  }

  setState(sessionId, state) {
    if (this.disposed) return
    if (state.status === 'idle') this.states.delete(sessionId)
    else this.states.set(sessionId, Object.freeze(state))
    // Every terminal error state is surfaced once through Messages instead of an inline note.
    if (state.status === 'error' && typeof state.message === 'string' && state.message !== '') {
      this.notifyOptimize(state.message, 'error')
    }
    this.notify()
  }

  /** Track accepted Host config. Retired optimizeBeforeSend is deliberately never read. */
  syncConfig() {
    const snapshot = this.form?.getSnapshot?.()
    const value = snapshot?.status === 'ready' && snapshot.value !== null && typeof snapshot.value === 'object' ? snapshot.value : {}
    this.selectedGroupId = typeof value.selectedGroupId === 'string' && value.selectedGroupId !== '' ? value.selectedGroupId : DEFAULT_SELECTED_GROUP_ID
    this.optimizeSendDelayMs = normalizeSendDelayMs(value.optimizeSendDelayMs)
    this.groups = parsePromptGroups(value.groupsJson)
    this.preSendOptimize = value.preSendOptimize === true
  }

  /**
   * Programmatic settings writer shared by controller-level flows. The shipped
   * UI edits settings through the settings-page draft instead; this method stays
   * covered by tests for controller-level callers.
   */
  async writeSetting(field, value, rejectionMessage, failureMessage) {
    const snapshot = this.form?.getSnapshot?.()
    if (snapshot?.status !== 'ready' || snapshot?.writable !== true) {
      throw new Error('插件配置尚未就绪或当前不可写，请稍后重试。')
    }
    let accepted = false
    try { accepted = await this.form.set(field, value) }
    catch { throw new Error(failureMessage) }
    if (!accepted) throw new Error(rejectionMessage)
    this.syncConfig()
    return true
  }

  /**
   * Toggle the pre-send optimization switch from the composer. The write goes
   * through the same accepted-config path as the settings page, so the submit
   * gate, the toolbar and the settings form observe one value in both
   * directions; a rejected write surfaces as the session error note instead of
   * silently flipping the switch back.
   */
  async setPreSendOptimize(sessionId, enabled) {
    const next = enabled === true
    if (this.disposed || this.preSendOptimize === next) return true
    try {
      await this.writeSetting('preSendOptimize', next, '发送前优化开关保存被拒绝，请检查插件配置权限后重试。', '发送前优化开关保存失败，请检查与 DSH Host 的连接后重试。')
      return true
    } catch (error) {
      const current = this.getSessionState(sessionId)
      if (current.status === 'idle' || current.status === 'error') {
        this.setState(sessionId, { status: 'error', mode: 'manual', original: this.readDraft(sessionId) ?? '', message: asMessage(error) })
      }
      return false
    }
  }

  /**
   * Persist the composer selection: 'smart' for all scenes or a real group id for
   * one fixed scene. Reserved for programmatic callers; the shipped toolbar picks
   * roles through the hold-slide gesture, which performs no settings write.
   */
  async setGroup(groupId) {
    const id = typeof groupId === 'string' ? groupId.trim() : ''
    if (id === '') throw new Error('请选择有效的改写角色。')
    const target = this.groups.find(group => group.id === id)
    if (target !== undefined && !isGroupEnabled(target)) throw new Error('该改写角色已停用，请先启用后再选择。')
    return await this.writeSetting('selectedGroupId', id, '改写角色保存被拒绝，请检查插件配置权限后重试。', '改写角色保存失败，请检查与 DSH Host 的连接后重试。')
  }

  /**
   * The model whose efforts the settings page presents is the active main
   * session's model, because that is also the route the optimizer prefers.
   * Older hosts without uiSession fall back to undefined, letting Host report
   * the configured default model instead.
   */
  getCurrentSessionId() {
    try {
      const uiSession = this.ctx?.get?.('uiSession') ?? this.ctx?.uiSession
      const binding = uiSession?.current?.value ?? uiSession?.current?.getSnapshot?.()
      const directly = typeof binding?.key === 'string' ? binding.key : undefined
      const nested = typeof binding?.props?.sessionId === 'string' ? binding.props.sessionId : undefined
      const id = directly ?? nested
      return typeof id === 'string' && id !== '' ? id : undefined
    } catch { return undefined }
  }

  /**
   * Read adapter-published reasoning efforts for the current model; never writes
   * settings or calls a model. A bounded retry covers the short window where a
   * plugin disable/enable or Host recomposition is still finishing, so an
   * already-open settings page recovers without needing a manual reload.
   */
  async loadReasoningEfforts({ signal } = {}) {
    if (typeof this.effortsApi !== 'function') throw new Error('无法读取当前模型的思考档位，优化将沿用默认策略。')
    let attempt = 0
    for (;;) {
      try {
        return await this.effortsApi({ sessionId: this.getCurrentSessionId() }, signal)
      } catch (error) {
        if (error?.name === 'AbortError' || signal?.aborted === true) throw error
        const delay = this.effortsRetryDelaysMs[attempt]
        if (delay === undefined) throw error
        attempt += 1
        await this.sleepWithAbort(delay, signal)
        if (signal?.aborted === true) throw abortError()
      }
    }
  }

  /**
   * Wait one bounded-retry interval, but reject with an AbortError the moment
   * the signal aborts, so cancellation never waits out a full retry interval.
   */
  async sleepWithAbort(delay, signal) {
    if (signal?.aborted === true) throw abortError()
    if (signal === undefined) {
      await this.sleep(delay)
      return
    }
    let onAbort
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(abortError())
      signal.addEventListener('abort', onAbort, { once: true })
    })
    try {
      await Promise.race([this.sleep(delay), aborted])
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  }

  /** Emit a user-facing notice through the injected Messages hook; a broken notifier must never break the flow. */
  notifyOptimize(message, level) {
    try { this.notifyMessage(message, level) } catch { /* notifications are best-effort */ }
  }

  announceRetry(attempt) {
    this.notifyOptimize(`优化未成功，正在自动重试（第 ${attempt}/${OPTIMIZE_MAX_RETRIES} 次）…`, 'warning')
  }

  /** Wait one retry interval, abortable; returns false when the wait was cancelled. */
  async waitBeforeRetry(signal) {
    try {
      await this.sleepWithAbort(OPTIMIZE_RETRY_DELAY_MS, signal)
      return true
    } catch {
      return false
    }
  }

  getShell(sessionId) {
    try {
      const binding = this.ctx?.sessions?.binding?.(sessionId)
      const input = this.ctx?.conversation?.input
      if (binding !== undefined && input !== null && typeof input?.shellFor === 'function') return input.shellFor(binding)
    } catch { /* fall back to component-supplied draft actions */ }
    return undefined
  }

  readDraft(sessionId, actions) {
    const shell = this.getShell(sessionId)
    if (shell !== undefined) {
      try { return shell.state.getSnapshot().draft } catch { /* fall through */ }
    }
    if (typeof actions?.getDraft === 'function') return actions.getDraft()
    return null
  }

  writeDraft(sessionId, text, actions) {
    const shell = this.getShell(sessionId)
    if (shell !== undefined && typeof shell.setDraft === 'function') { shell.setDraft(text); return true }
    if (typeof actions?.setDraft === 'function') { actions.setDraft(text); return true }
    return false
  }

  /** Refuse to refill when the editor became busy or gained reference chips mid-flight. */
  shellAllowsTextRefill(sessionId) {
    const shell = this.getShell(sessionId)
    if (shell === undefined) return true
    try {
      const live = shell.state.getSnapshot()
      return live.phase === 'plain' && (live.occurrences?.length ?? 0) === 0
    } catch { return false }
  }

  /**
   * Optimize one captured draft and apply the result only while the live draft still
   * matches it. `manual` only refills for review. Explicit `send` requires a native
   * submit callback and invokes it once after the optimized text is written.
   * `groupId` is a one-operation career override used by hold-slide mode selection;
   * it never changes the saved default. Every failure path preserves the draft.
   */
  /** Restore the captured original only while the composer still holds our own preview. */
  restorePreview(sessionId, op) {
    if (!op.previewActive || op.userDiverged) return false
    const live = this.readDraft(sessionId, op.actions)
    if (live !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) return false
    try { return this.writeDraft(sessionId, op.original, op.actions) } catch { return false }
  }

  /**
   * Finish a reviewed optimize-and-send countdown. The native submit is still
   * attempted at most once. The settled state is published before the resume so
   * a pre-send gate re-entering through the wrapped submit sees the optimized
   * draft as already optimized and lets the native submit through.
   */
  completePendingSend(sessionId, op) {
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return
    op.timer = null
    const baseState = op.sendBaseState
    const live = this.readDraft(sessionId, op.actions)
    if (live !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId)
      this.pendingResumes.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode: 'send', original: op.original, message: '内容已变化，已取消自动发送。' })
      return
    }
    this.ops.delete(sessionId)
    try {
      this.setState(sessionId, { ...baseState, status: 'sent' })
      op.resume()
      this.pendingResumes.delete(sessionId)
    } catch {
      this.pendingResumes.delete(sessionId)
      this.setState(sessionId, { ...baseState, status: 'success' })
    }
  }

  /**
   * One SSE optimization with incremental composer preview. Cancellation and
   * every failure restore the original while we still own the draft. Only a
   * validated terminal `done` may refill the final text and, for `send`, call
   * the captured native submit exactly once. `manual` keeps the result for review.
   */
  async optimizeStreaming(sessionId, { mode = 'manual', text, actions, resume, groupId: requestedGroupId } = {}) {
    if (this.disposed || this.ops.has(sessionId)) return
    if (mode !== 'manual' && mode !== 'send') return
    if (mode === 'send' && typeof resume !== 'function') return
    const shell = this.getShell(sessionId)
    if (shell !== undefined) {
      try {
        const live = shell.state.getSnapshot()
        if (live.phase !== 'plain' || (live.occurrences?.length ?? 0) > 0) return
      } catch { return }
    }
    let original = text
    if (original === undefined) original = this.readDraft(sessionId, actions)
    if (typeof original !== 'string' || original.trim() === '') return
    const group = resolveSelectedGroup(this.groups, requestedGroupId ?? this.selectedGroupId)
    const prior = this.states.get(sessionId)
    if (mode === 'manual' && (prior?.status === 'success' || prior?.status === 'sent')
      && prior.optimized === original && prior.groupId === group.id) return
    if (mode === 'manual') this.pendingResumes.delete(sessionId)
    else this.pendingResumes.set(sessionId, resume)
    const op = {
      id: ++this.opSeq, mode, original, abort: new AbortController(), actions,
      resume: mode === 'send' ? this.pendingResumes.get(sessionId) ?? resume : undefined, groupId: group.id,
      previewActive: false, expectedDraft: original, userDiverged: false,
    }
    this.ops.set(sessionId, op)
    this.setState(sessionId, { status: 'loading', mode, original, groupId: group.id, streaming: true, preview: '' })
    const loadingState = { status: 'loading', mode, original, groupId: group.id, streaming: true }
    let response
    let failure
    // Auto-retry transient "no usable result" failures (see RETRYABLE_OPTIMIZE_ERROR_CODES);
    // the op, abort signal and send intent stay owned by this single operation across attempts.
    for (let attempt = 0; ; attempt += 1) {
      try {
        response = await this.streamApi({ sessionId, text: original, groupId: group.id, mode }, {
          onPreview: (preview) => {
            if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return
            if (typeof preview !== 'string' || preview === '' || preview === op.expectedDraft) return
            const live = this.readDraft(sessionId, op.actions)
            if (live === null || live !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) {
              op.userDiverged = true
              op.abort.abort()
              return
            }
            try {
              if (!this.writeDraft(sessionId, preview, op.actions)) throw new Error('no writable draft')
            } catch {
              op.userDiverged = true
              op.abort.abort()
              return
            }
            op.previewActive = true
            op.expectedDraft = preview
            this.setState(sessionId, { ...loadingState, preview })
          },
        }, op.abort.signal)
        failure = undefined
        break
      } catch (error) {
        failure = error
        if (this.ops.get(sessionId) !== op) return
        if (op.abort.signal.aborted || error?.name === 'AbortError') break
        if (!isRetryableOptimizeError(error) || attempt >= OPTIMIZE_MAX_RETRIES) break
        this.announceRetry(attempt + 1)
        if (!await this.waitBeforeRetry(op.abort.signal)) break
        if (op.abort.signal.aborted || this.ops.get(sessionId) !== op) return
      }
    }
    if (failure !== undefined) {
      this.ops.delete(sessionId)
      this.restorePreview(sessionId, op)
      if (op.abort.signal.aborted || failure?.name === 'AbortError') {
        this.pendingResumes.delete(sessionId)
        if (op.userDiverged) {
          this.setState(sessionId, { status: 'error', mode, original, message: '内容已变化，已取消后续处理。' })
        } else {
          this.setState(sessionId, IDLE_STATE)
        }
        return
      }
      // Send-mode resumes are intentionally kept here (bounded, per session):
      // the next explicit send preserves the intent; dispose() clears them.
      this.setState(sessionId, { status: 'error', mode, original, message: asMessage(failure) })
      return
    }
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return
    const optimized = typeof response === 'string' ? response : response?.optimizedText
    const resolvedGroupId = typeof response?.group?.id === 'string' && response.group.id !== '' ? response.group.id : op.groupId
    if (typeof optimized !== 'string' || optimized.trim() === '') {
      this.ops.delete(sessionId)
      this.restorePreview(sessionId, op)
      this.pendingResumes.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, message: '模型未返回结果，原文已恢复。' })
      return
    }
    const live = this.readDraft(sessionId, op.actions)
    if (live === null) {
      this.ops.delete(sessionId)
      this.restorePreview(sessionId, op)
      this.setState(sessionId, { status: 'error', mode, original, message: '无法定位输入框，原文未改动。' })
      return
    }
    if (live !== op.expectedDraft || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId)
      this.pendingResumes.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, message: '内容已变化，未应用本次结果。' })
      return
    }
    try {
      if (optimized !== op.expectedDraft && !this.writeDraft(sessionId, optimized, op.actions)) throw new Error('no writable draft')
    } catch {
      this.ops.delete(sessionId)
      this.restorePreview(sessionId, op)
      this.setState(sessionId, { status: 'error', mode, original, message: '无法回填结果，原文未改动。' })
      return
    }
    const changed = optimized !== original
    const baseState = { mode, original, optimized, changed, groupId: resolvedGroupId }
    if (mode === 'send' && typeof op.resume === 'function') {
      // The explicit gesture and the pre-send gate share one contract: the
      // configured cancellable wait runs after the rewrite, zero submits now.
      const delayMs = normalizeSendDelayMs(this.optimizeSendDelayMs)
      op.expectedDraft = optimized
      op.previewActive = true
      op.sendBaseState = baseState
      op.waitingSend = true
      if (delayMs <= 0) {
        this.completePendingSend(sessionId, op)
        return
      }
      const sendAt = Date.now() + delayMs
      op.sendAt = sendAt
      op.timer = setTimeout(() => { this.completePendingSend(sessionId, op) }, delayMs)
      // Keep the operation owned during the review window; native submit is not called yet.
      this.setState(sessionId, { ...baseState, status: 'waiting-send', delayMs, sendAt })
      return
    }
    this.ops.delete(sessionId)
    this.pendingResumes.delete(sessionId)
    this.setState(sessionId, { ...baseState, status: 'success' })
  }

  async optimize(sessionId, { mode = 'manual', text, actions, resume, groupId: requestedGroupId } = {}) {
    if (typeof this.streamApi === 'function') {
      return await this.optimizeStreaming(sessionId, { mode, text, actions, resume, groupId: requestedGroupId })
    }
    if (this.disposed || this.ops.has(sessionId)) return
    if (mode !== 'manual' && mode !== 'send') return
    if (mode === 'send' && typeof resume !== 'function') return
    const shell = this.getShell(sessionId)
    if (shell !== undefined) {
      try {
        const live = shell.state.getSnapshot()
        if (live.phase !== 'plain' || (live.occurrences?.length ?? 0) > 0) return
      } catch { return }
    }
    let original = text
    if (original === undefined) original = this.readDraft(sessionId, actions)
    if (typeof original !== 'string' || original.trim() === '') return
    // Smart sends the virtual 'smart' selection; Host injects all scenes for routing in the same single call. A real id sends only itself.
    const group = resolveSelectedGroup(this.groups, requestedGroupId ?? this.selectedGroupId)
    // Do not re-optimize the same text for the same scene; edits, an undo, or an explicit scene change unlock it.
    const prior = this.states.get(sessionId)
    if (mode === 'manual' && (prior?.status === 'success' || prior?.status === 'sent')
      && prior.optimized === original && prior.groupId === group.id) return
    if (mode === 'manual') this.pendingResumes.delete(sessionId)
    else this.pendingResumes.set(sessionId, resume)
    const op = { id: ++this.opSeq, mode, original, abort: new AbortController(), actions, resume: mode === 'send' ? this.pendingResumes.get(sessionId) ?? resume : undefined, groupId: group.id }
    this.ops.set(sessionId, op)
    this.setState(sessionId, { status: 'loading', mode, original })
    let response
    let failure
    // Same auto-retry contract as the streamed path; the buffered transport never
    // touched the draft, so there is no preview to restore between attempts.
    for (let attempt = 0; ; attempt += 1) {
      try {
        response = await this.api({ sessionId, text: original, groupId: group.id, mode }, op.abort.signal)
        failure = undefined
        break
      } catch (error) {
        failure = error
        if (this.ops.get(sessionId) !== op) return
        if (op.abort.signal.aborted || error?.name === 'AbortError') break
        if (!isRetryableOptimizeError(error) || attempt >= OPTIMIZE_MAX_RETRIES) break
        this.announceRetry(attempt + 1)
        if (!await this.waitBeforeRetry(op.abort.signal)) break
        if (op.abort.signal.aborted || this.ops.get(sessionId) !== op) return
      }
    }
    if (failure !== undefined) {
      this.ops.delete(sessionId)
      if (op.abort.signal.aborted || failure?.name === 'AbortError') {
        // An abort raised outside cancel() (for example by the transport) must
        // still release the loading state, otherwise the toolbar and submit
        // gate would stay locked forever.
        this.pendingResumes.delete(sessionId)
        this.setState(sessionId, IDLE_STATE)
        return
      }
      // Send-mode resumes are intentionally kept here (bounded, per session):
      // the next explicit send preserves the intent; dispose() clears them.
      this.setState(sessionId, { status: 'error', mode, original, message: asMessage(failure) })
      return
    }
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return
    const optimized = typeof response === 'string' ? response : response?.optimizedText
    const resolvedGroupId = typeof response?.group?.id === 'string' && response.group.id !== '' ? response.group.id : op.groupId
    if (typeof optimized !== 'string' || optimized.trim() === '') {
      this.ops.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, message: '模型未返回结果，原文未改动。' })
      return
    }
    const live = this.readDraft(sessionId, op.actions)
    if (live === null) {
      this.ops.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, message: '无法定位输入框，原文未改动。' })
      return
    }
    if (live !== original || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, message: '内容已变化，未应用本次结果。' })
      return
    }
    const changed = optimized !== original
    if (changed) {
      try {
        if (!this.writeDraft(sessionId, optimized, op.actions)) throw new Error('no writable draft')
      } catch {
        this.ops.delete(sessionId)
        this.setState(sessionId, { status: 'error', mode, original, message: '无法回填结果，原文未改动。' })
        return
      }
    }
    const baseState = { mode, original, optimized, changed, groupId: resolvedGroupId }
    // Only an explicit optimize-and-send gesture owns a native submit callback.
    if (mode === 'send' && typeof op.resume === 'function') {
      // The buffered transport honors the same cancellable review window as the
      // streamed path: no submit until the configured wait elapses or is cancelled.
      const delayMs = normalizeSendDelayMs(this.optimizeSendDelayMs)
      op.expectedDraft = optimized
      op.previewActive = true
      op.sendBaseState = baseState
      op.waitingSend = true
      if (delayMs <= 0) {
        this.completePendingSend(sessionId, op)
        return
      }
      const sendAt = Date.now() + delayMs
      op.sendAt = sendAt
      op.timer = setTimeout(() => { this.completePendingSend(sessionId, op) }, delayMs)
      // Keep the operation owned during the review window; native submit is not called yet.
      this.setState(sessionId, { ...baseState, status: 'waiting-send', delayMs, sendAt })
      return
    }
    this.ops.delete(sessionId)
    this.pendingResumes.delete(sessionId)
    this.setState(sessionId, { ...baseState, status: 'success' })
  }

  /**
   * Abort one in-flight request. A legacy buffered call never touched the draft;
   * an SSE preview restores the captured original only while it still owns the
   * composer text. The op is removed before aborting, so late events cannot apply.
   */
  cancel(sessionId) {
    const op = this.ops.get(sessionId)
    if (op === undefined) return false
    if (op.waitingSend === true) {
      if (op.timer !== null && op.timer !== undefined) clearTimeout(op.timer)
      op.timer = null
      this.ops.delete(sessionId)
      this.pendingResumes.delete(sessionId)
      op.abort.abort()
      // The rewrite is complete: cancelling only the pending send keeps the optimized draft for review.
      this.setState(sessionId, { ...op.sendBaseState, status: 'success' })
      return true
    }
    this.ops.delete(sessionId)
    this.pendingResumes.delete(sessionId)
    op.abort.abort()
    this.restorePreview(sessionId, op)
    this.setState(sessionId, IDLE_STATE)
    return true
  }

  /**
   * Retry the failed optimization for the current draft, preserving an explicit
   * send intent. Reserved for programmatic/test callers: the shipped toolbar no
   * longer surfaces a retry control (see the client-bundle guards).
   */
  async retry(sessionId, actions) {
    const state = this.states.get(sessionId)
    if (this.disposed || state?.status !== 'error' || this.ops.has(sessionId)) return
    const mode = state.mode === 'send' && this.pendingResumes.has(sessionId) ? 'send' : 'manual'
    const resume = mode === 'send' ? this.pendingResumes.get(sessionId) : undefined
    const text = typeof state.original === 'string' && state.original === this.readDraft(sessionId, actions) ? state.original : undefined
    await this.optimize(sessionId, { mode, actions, resume, text, groupId: state.groupId })
  }

  /** Restore the draft captured before a reviewable successful optimization. */
  undo(sessionId, actions) {
    if (this.disposed || this.ops.has(sessionId)) return false
    const state = this.states.get(sessionId)
    if (state?.status !== 'success' || state.changed !== true) return false
    const live = this.readDraft(sessionId, actions)
    if (live !== state.optimized || !this.shellAllowsTextRefill(sessionId)) return false
    try {
      if (!this.writeDraft(sessionId, state.original, actions)) return false
    } catch { return false }
    this.setState(sessionId, {
      status: 'undone', original: state.original, message: '已恢复原文。',
    })
    return true
  }

  /**
   * Decide what a native composer submit should do right now. With the pre-send
   * optimization switch enabled, a non-empty draft that this session has not
   * already optimized is owned by one optimization pass: the submit is blocked
   * and resumes itself through the captured native submit after the rewrite.
   * Already-optimized drafts and every other case pass through untouched.
   */
  beforeSubmit(shell) {
    if (this.disposed) return { action: 'pass', clear: false }
    const sessionId = this.shellSessions.get(shell)
    if (sessionId === undefined) return { action: 'pass', clear: false }
    const state = this.states.get(sessionId)
    if (this.ops.has(sessionId) || state?.status === 'loading') return { action: 'block', clear: false }
    if (this.preSendOptimize && this.shellAllowsTextRefill(sessionId)) {
      const live = this.readDraft(sessionId, undefined)
      if (typeof live === 'string' && live.trim() !== '') {
        const alreadyOptimized = (state?.status === 'success' || state?.status === 'sent') && state.optimized === live
        if (!alreadyOptimized) {
          this.beginPreSendOptimize(sessionId, live, shell)
          return { action: 'block', clear: false }
        }
      }
    }
    return { action: 'pass', clear: state !== undefined && state.status !== 'idle' }
  }

  /**
   * One pre-send optimization pass for an intercepted submit: rewrite the
   * captured draft, run the same cancellable send-delay wait as the explicit
   * gesture, then resume the shell's original native submit exactly once.
   * Failures keep the draft, publish an error state and leave the send blocked,
   * so the next explicit send retries instead of silently sending un-optimized.
   */
  beginPreSendOptimize(sessionId, text, shell) {
    const nativeSubmit = this.nativeSubmits.get(shell)
    if (typeof nativeSubmit !== 'function') {
      this.setState(sessionId, { status: 'error', mode: 'send', original: text, message: '发送前优化未能连接消息输入区，内容未发送，原文未改动。' })
      return
    }
    void this.optimize(sessionId, {
      mode: 'send', text,
      resume: () => nativeSubmit('queue', 'click'),
    }).catch(() => {})
  }

  /**
   * Explicit long-slide confirmation: optimize with a one-operation career
   * override and, only after a successful rewrite, invoke the current shell's
   * original native submit exactly once. Never used by ordinary Enter/click sends.
   */
  async optimizeAndSend(sessionId, { text, actions, groupId } = {}) {
    if (this.disposed || this.ops.has(sessionId)) return
    const shell = this.getShell(sessionId)
    const nativeSubmit = shell === undefined ? undefined : this.nativeSubmits.get(shell)
    let original = text
    if (original === undefined) original = this.readDraft(sessionId, actions)
    if (typeof nativeSubmit !== 'function') {
      if (typeof original === 'string' && original.trim() !== '') {
        this.setState(sessionId, { status: 'error', mode: 'send', original, message: '优化成功前无法连接消息输入区，原文未改动。' })
      }
      return
    }
    await this.optimize(sessionId, {
      mode: 'send', text: original, actions, groupId,
      resume: () => nativeSubmit('queue', 'click'),
    })
  }

  clearOnSubmit(shell) {
    const sessionId = this.shellSessions.get(shell)
    if (sessionId === undefined) return
    this.pendingResumes.delete(sessionId)
    if (this.states.delete(sessionId)) this.notify()
  }

  attachShell(shell, sessionId) {
    if (shell === null || shell === undefined || sessionId === undefined) return
    this.shellSessions.set(shell, sessionId)
    const proto = Object.getPrototypeOf(shell)
    if (proto === null) return
    let originalSubmit = this.patchedProtos.get(proto)
    if (originalSubmit === undefined) {
      originalSubmit = proto.submit
      if (typeof originalSubmit !== 'function') return
      const controller = this
      const wrappedSubmit = function wrappedOptimizerSubmit() {
        const decision = controller.beforeSubmit(this)
        if (decision.action === 'block') return undefined
        if (decision.clear) controller.clearOnSubmit(this)
        return originalSubmit.apply(this, arguments)
      }
      proto.submit = wrappedSubmit
      this.patchedProtos.set(proto, originalSubmit)
      this.uninstallers.push(() => { if (proto.submit === wrappedSubmit) proto.submit = originalSubmit })
    }
    // Every shell gets a bound pass-through to the original, including shells
    // sharing an already-patched prototype. Only explicit gesture confirmation reads it.
    this.nativeSubmits.set(shell, (...args) => originalSubmit.apply(shell, args))
  }

  /** Wrap InputHub.shellFor and the shared SessionInputShell.submit prototype. */
  installGate() {
    const input = this.ctx?.conversation?.input
    const hubProto = input === undefined ? undefined : Object.getPrototypeOf(input)
    if (hubProto === undefined || typeof hubProto.shellFor !== 'function') return
    const originalShellFor = hubProto.shellFor
    const controller = this
    const wrappedShellFor = function wrappedOptimizerShellFor(binding) {
      const shell = originalShellFor.call(this, binding)
      controller.attachShell(shell, binding?.sessionId)
      return shell
    }
    hubProto.shellFor = wrappedShellFor
    this.uninstallers.push(() => { if (hubProto.shellFor === wrappedShellFor) hubProto.shellFor = originalShellFor })
    try {
      const list = this.ctx?.sessions?.list?.getSnapshot?.()
      const ids = new Set([...(list?.ids ?? []), ...Object.keys(list?.byId ?? {})])
      for (const id of ids) {
        const binding = this.ctx.sessions.binding?.(id)
        if (binding !== undefined) input.shellFor(binding)
      }
    } catch { /* future shellFor calls still patch their shell prototype */ }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const op of [...this.ops.values()]) {
      if (op.timer !== null && op.timer !== undefined) clearTimeout(op.timer)
      op.timer = null
      op.abort.abort()
    }
    this.ops.clear()
    this.pendingResumes.clear()
    this.states.clear()
    this.unsubscribeConfig?.()
    for (const uninstall of this.uninstallers.reverse()) {
      try { uninstall() } catch { /* already disposed with the client context */ }
    }
    this.uninstallers.length = 0
    this.patchedProtos.clear()
    this.listeners.clear()
  }
}
