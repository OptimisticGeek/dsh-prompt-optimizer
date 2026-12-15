/** Browser-side optimizer state machine, undo history, grouped routing, preferences, and pre-submit gate. */
import { requestOptimization } from './api.js'
import {
  DEFAULT_NOTICE_DURATION_MS, DEFAULT_SELECTED_GROUP_ID, normalizeNoticeDurationMs, parsePromptGroups, resolveSelectedGroup,
} from '../shared/prompt.js'

export const IDLE_STATE = Object.freeze({ status: 'idle' })

function asMessage(error) {
  const message = typeof error?.message === 'string' ? error.message.trim() : ''
  return message === '' ? '优化失败，原文未改动。' : message
}

/**
 * Owns everything that must stay consistent across the toolbar, status line, and submit
 * wrapper: per-session states, cancellation, refill and undo, grouped routing, accepted
 * preferences, and the automatic gate. React components only render immutable snapshots.
 */
export class PromptOptimizerController {
  constructor({ ctx, form, api = requestOptimization }) {
    this.ctx = ctx
    this.form = form
    this.api = api
    this.disposed = false
    this.autoEnabled = false
    this.selectedGroupId = DEFAULT_SELECTED_GROUP_ID
    this.noticeDurationMs = DEFAULT_NOTICE_DURATION_MS
    this.groups = parsePromptGroups(undefined)
    this.states = new Map()
    this.ops = new Map()
    this.autoResume = new Map()
    this.listeners = new Set()
    this.opSeq = 0
    this.shellSessions = new WeakMap()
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
    if (state.status === 'idle' && state.bypassDraft === undefined) this.states.delete(sessionId)
    else this.states.set(sessionId, Object.freeze(state))
    this.notify()
  }

  /** Track accepted Host config. Turning automatic mode off cancels only automatic work. */
  syncConfig() {
    const snapshot = this.form?.getSnapshot?.()
    const value = snapshot?.status === 'ready' && snapshot.value !== null && typeof snapshot.value === 'object' ? snapshot.value : {}
    const auto = value.optimizeBeforeSend === true
    const wasEnabled = this.autoEnabled
    this.autoEnabled = auto
    this.selectedGroupId = typeof value.selectedGroupId === 'string' && value.selectedGroupId !== '' ? value.selectedGroupId : DEFAULT_SELECTED_GROUP_ID
    this.noticeDurationMs = normalizeNoticeDurationMs(value.noticeDurationMs ?? DEFAULT_NOTICE_DURATION_MS)
    this.groups = parsePromptGroups(value.groupsJson)
    if (wasEnabled && !auto) {
      for (const [sessionId, op] of [...this.ops]) {
        if (op.mode === 'auto') this.cancel(sessionId)
      }
    }
  }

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

  /** Persist the single merged 发送前优化 switch through the shared config form. */
  async setAuto(enabled) {
    return await this.writeSetting('optimizeBeforeSend', Boolean(enabled), '发送前优化开关保存被拒绝，请检查插件配置权限后重试。', '发送前优化开关保存失败，请检查与 DSH Host 的连接后重试。')
  }

  /** Persist the composer selection: 'smart' for auto-routing or a real group id for fixed routing. */
  async setGroup(groupId) {
    const id = typeof groupId === 'string' ? groupId.trim() : ''
    if (id === '') throw new Error('请选择有效的提示词分组。')
    return await this.writeSetting('selectedGroupId', id, '提示词分组保存被拒绝，请检查插件配置权限后重试。', '提示词分组保存失败，请检查与 DSH Host 的连接后重试。')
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
   * matches it. Automatic mode optionally resumes the intercepted native submit with
   * the refilled text. Every failure path leaves the editor untouched.
   */
  async optimize(sessionId, { mode = 'manual', text, actions, resume } = {}) {
    if (this.disposed || this.ops.has(sessionId)) return
    if (mode === 'auto' && !this.autoEnabled) return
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
    // Do not optimize an already optimized draft again; edits (or an explicit undo) unlock it.
    const prior = this.states.get(sessionId)
    if (mode === 'manual' && (prior?.status === 'success' || prior?.status === 'auto-sent') && prior.optimized === original) return
    // Smart mode sends the virtual 'smart' selection; Host appends the intelligent-scene instruction to one optimization call.
    const group = resolveSelectedGroup(this.groups, this.selectedGroupId)
    if (mode === 'manual') this.autoResume.delete(sessionId)
    else if (typeof resume === 'function') this.autoResume.set(sessionId, resume)
    const op = { id: ++this.opSeq, mode, original, abort: new AbortController(), actions, resume: mode === 'auto' ? this.autoResume.get(sessionId) ?? resume : undefined, groupId: group.id, groupLabel: group.label }
    this.ops.set(sessionId, op)
    this.setState(sessionId, { status: 'loading', mode, original })
    let response
    try {
      response = await this.api({ sessionId, text: original, groupId: group.id }, op.abort.signal)
    } catch (error) {
      if (this.ops.get(sessionId) !== op) return
      this.ops.delete(sessionId)
      if (op.abort.signal.aborted || error?.name === 'AbortError') return
      this.setState(sessionId, {
        status: 'error', mode, original,
        code: typeof error?.code === 'string' ? error.code : 'OPTIMIZE_FAILED',
        message: asMessage(error),
      })
      return
    }
    if (this.disposed || op.abort.signal.aborted || this.ops.get(sessionId) !== op) return
    const optimized = typeof response === 'string' ? response : response?.optimizedText
    const groupLabel = typeof response?.group?.label === 'string' && response.group.label !== '' ? response.group.label : op.groupLabel
    const groupId = typeof response?.group?.id === 'string' && response.group.id !== '' ? response.group.id : op.groupId
    if (typeof optimized !== 'string' || optimized.trim() === '') {
      this.ops.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, code: 'EMPTY_RESPONSE', message: '模型未返回结果，原文未改动。' })
      return
    }
    const live = this.readDraft(sessionId, op.actions)
    if (live === null) {
      this.ops.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, code: 'APPLY_FAILED', message: '无法定位输入框，原文未改动。' })
      return
    }
    if (live !== original || !this.shellAllowsTextRefill(sessionId)) {
      this.ops.delete(sessionId)
      this.setState(sessionId, { status: 'error', mode, original, code: 'STALE', message: '内容已变化，未应用本次结果。' })
      return
    }
    const changed = optimized !== original
    if (changed) {
      try {
        if (!this.writeDraft(sessionId, optimized, op.actions)) throw new Error('no writable draft')
      } catch {
        this.ops.delete(sessionId)
        this.setState(sessionId, { status: 'error', mode, original, code: 'APPLY_FAILED', message: '无法回填结果，原文未改动。' })
        return
      }
    }
    this.ops.delete(sessionId)
    const baseState = { mode, original, optimized, changed, groupId, groupLabel }
    // 发送前优化 is one option: once an automatic submit was intercepted, success sends the optimized text.
    const shouldAutoSend = mode === 'auto' && typeof op.resume === 'function'
    if (shouldAutoSend) {
      try {
        op.resume()
        this.autoResume.delete(sessionId)
        this.setState(sessionId, { ...baseState, status: 'auto-sent' })
        return
      } catch {
        this.autoResume.delete(sessionId)
        this.setState(sessionId, { ...baseState, status: 'success', sendDeferred: true })
        return
      }
    }
    this.autoResume.delete(sessionId)
    this.setState(sessionId, { ...baseState, status: 'success' })
  }

  /** Abort one in-flight request. The draft is never touched by cancellation. */
  cancel(sessionId) {
    const op = this.ops.get(sessionId)
    if (op === undefined) return false
    this.ops.delete(sessionId)
    this.autoResume.delete(sessionId)
    op.abort.abort()
    this.setState(sessionId, IDLE_STATE)
    return true
  }

  /** Retry the failed optimization for the current draft, preserving auto-send when selected. */
  async retry(sessionId, actions) {
    const state = this.states.get(sessionId)
    if (this.disposed || state?.status !== 'error' || this.ops.has(sessionId)) return
    const mode = state.mode === 'auto' && this.autoEnabled ? 'auto' : 'manual'
    const resume = mode === 'auto' ? this.autoResume.get(sessionId) : undefined
    await this.optimize(sessionId, { mode, actions, resume })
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
      status: 'undone', original: state.original, bypassDraft: state.original, message: '已恢复原文。',
    })
    return true
  }

  /**
   * Hide a finished notice without erasing the optimization record. The record keeps
   * the manual optimize button locked and Ctrl+Z undo available after the notice fades.
   * In-flight work can only be cancelled, never dismissed.
   */
  dismiss(sessionId) {
    if (this.ops.has(sessionId)) return false
    const state = this.states.get(sessionId)
    if (state === undefined) return false
    if (state.noticeHidden === true) return true
    this.states.set(sessionId, Object.freeze({ ...state, noticeHidden: true }))
    this.notify()
    return true
  }

  /** Decide what a native composer submit should do right now. */
  beforeSubmit(shell) {
    if (this.disposed) return { action: 'pass', clear: false }
    const sessionId = this.shellSessions.get(shell)
    if (sessionId === undefined) return { action: 'pass', clear: false }
    const state = this.states.get(sessionId)
    if (this.ops.has(sessionId) || state?.status === 'loading') return { action: 'block', clear: false }
    let snapshot
    try { snapshot = shell.state.getSnapshot() } catch { return { action: 'pass', clear: false } }
    const draft = snapshot?.draft
    const transient = state !== undefined && state.status !== 'idle'
    if (snapshot?.phase !== 'plain' || typeof draft !== 'string' || draft.trim() === ''
      || (snapshot.occurrences?.length ?? 0) > 0 || draft.trimStart().startsWith('/')) {
      return { action: 'pass', clear: transient || state?.bypassDraft !== undefined }
    }
    if (state?.status === 'success') return { action: 'pass', clear: true }
    // An auto-sent record belongs to the previous message. A new draft is treated as new input.
    if (state?.status === 'auto-sent' && draft === state.optimized) return { action: 'pass', clear: true }
    if (!this.autoEnabled) return { action: 'pass', clear: transient || state?.bypassDraft !== undefined }
    if (typeof state?.bypassDraft === 'string' && state.bypassDraft === draft) return { action: 'pass', clear: true }
    return { action: 'optimize', clear: false }
  }

  clearOnSubmit(shell) {
    const sessionId = this.shellSessions.get(shell)
    if (sessionId === undefined) return
    if (this.states.delete(sessionId)) this.notify()
  }

  attachShell(shell, sessionId) {
    if (shell === null || shell === undefined || sessionId === undefined) return
    this.shellSessions.set(shell, sessionId)
    const proto = Object.getPrototypeOf(shell)
    if (proto === null || this.patchedProtos.has(proto)) return
    const originalSubmit = proto.submit
    if (typeof originalSubmit !== 'function') return
    const controller = this
    const wrappedSubmit = function wrappedOptimizerSubmit() {
      const decision = controller.beforeSubmit(this)
      if (decision.action === 'block') return undefined
      if (decision.action === 'optimize') {
        const id = controller.shellSessions.get(this)
        const nativeSubmit = () => originalSubmit.apply(this, arguments)
        void controller.optimize(id, { mode: 'auto', resume: nativeSubmit }).catch(() => {})
        return undefined
      }
      if (decision.clear) controller.clearOnSubmit(this)
      return originalSubmit.apply(this, arguments)
    }
    proto.submit = wrappedSubmit
    this.patchedProtos.set(proto, originalSubmit)
    this.uninstallers.push(() => { if (proto.submit === wrappedSubmit) proto.submit = originalSubmit })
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
    for (const op of [...this.ops.values()]) op.abort.abort()
    this.ops.clear()
    this.autoResume.clear()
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