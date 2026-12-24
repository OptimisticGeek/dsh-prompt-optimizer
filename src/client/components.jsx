import { createElement as h, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isComposerUndoContext, isUndoOptimizationShortcut } from './undo-shortcut.js'
import { shouldOccupyComposer, takeOverComposerCard } from './composer-busy.js'
import {
  HOLD_TO_CHOOSE_MS, IDLE_GESTURE, hitTestModeButton, layoutModeButtons, reduceHoldSlide,
} from './hold-slide-gesture.js'
import { SMART_GROUP_ID, isGroupEnabled, parsePromptGroups } from './prompt-assets.js'
import {
  DEFAULT_OPTIMIZE_MOUSE_ACTIONS, DEFAULT_OPTIMIZE_SEND_DELAY_MS, describeOptimizeButton, describeRoleOption, formatWaitSeconds,
  mouseActionsEnabled, mouseButtonAction, normalizeOptimizeMouseActions, normalizeSendDelayMs,
} from '../shared/mouse-strategy.js'

function SparklesIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 3l1.65 4.85L17.5 9.5l-4.85 1.65L11 16l-1.65-4.85L4.5 9.5l4.85-1.65L11 3Z" />
      <path d="M18.5 14.5l.85 2.15L21.5 17.5l-2.15.85-.85 2.15-.85-2.15L15.5 17.5l2.15-.85.85-2.15Z" />
    </svg>
  )
}

function UndoIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 7 4.5 11.5 9 16" /><path d="M5 11.5h8.5a5 5 0 0 1 0 10H11" />
    </svg>
  )
}

function useFormSnapshot(form) {
  const subscribe = useCallback((listener) => form.subscribe(listener), [form])
  const getSnapshot = useCallback(() => form.getSnapshot(), [form])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function useOptimizerState(controller, sessionId) {
  const subscribe = useCallback((listener) => controller.subscribe(listener), [controller])
  const getSnapshot = useCallback(() => controller.getSessionState(sessionId), [controller, sessionId])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** The sole composer control: one 优化 button with left/right click actions and an upward hold-slide fan of career buttons. */
export function PromptOptimizeToolbar({ controller, form, sessionId, useInput, inputActions }) {
  const input = useInput((value) => value)
  const config = useFormSnapshot(form)
  const state = useOptimizerState(controller, sessionId)
  const [gestureView, setGestureView] = useState({ phase: 'idle', selectedIndex: null, overTrigger: false, button: null })
  const gestureRef = useRef(IDLE_GESTURE)
  const gestureTimerRef = useRef(null)
  const suppressTimerRef = useRef(null)
  const suppressClickRef = useRef(false)
  const suppressContextMenuRef = useRef(false)
  const contextMenuTimerRef = useRef(null)
  const gestureModesRef = useRef([])
  const modesAtPressRef = useRef([])
  const gestureModeKeyRef = useRef('')
  const fanLayoutRef = useRef(null)
  const fanOriginRef = useRef({ left: 0, top: 0 })
  const triggerBoxRef = useRef(null)
  const canOptimizeRef = useRef(false)
  const canUndoRef = useRef(false)
  const mouseActionsRef = useRef(DEFAULT_OPTIMIZE_MOUSE_ACTIONS)
  const draftRef = useRef('')
  const draft = typeof input?.draft === 'string' ? input.draft : ''
  draftRef.current = draft
  const phase = input?.phase ?? 'plain'
  const ready = config.status === 'ready' && config.value !== undefined && typeof inputActions?.setDraft === 'function'
  const loading = state.status === 'loading' || state.status === 'waiting-send'
  const mouseActions = config.status === 'ready'
    ? normalizeOptimizeMouseActions({
      left: config.value?.optimizeMouseLeftAction, right: config.value?.optimizeMouseRightAction,
      legacyStrategy: config.value?.optimizeMouseStrategy, legacySwapped: config.value?.optimizeMouseButtonsSwapped === true,
    })
    : { ...DEFAULT_OPTIMIZE_MOUSE_ACTIONS }
  mouseActionsRef.current = mouseActions
  const mouseStrategyEnabled = mouseActionsEnabled(mouseActions)
  const sendDelayMs = config.status === 'ready' ? normalizeSendDelayMs(config.value?.optimizeSendDelayMs) : DEFAULT_OPTIMIZE_SEND_DELAY_MS
  // The composer switch mirrors the accepted config; writes go back through the
  // controller so the settings form and the submit gate observe one value.
  const preSendEnabled = config.status === 'ready' && config.value?.preSendOptimize === true
  const groupsJson = config.status === 'ready' ? config.value?.groupsJson : undefined
  const groups = useMemo(() => parsePromptGroups(groupsJson), [groupsJson])
  const enabledGroups = useMemo(() => groups.filter(isGroupEnabled), [groups])
  // Popped options are real enabled rewrite roles only. Smart mode is the direct release on the trigger, never a button here.
  const gestureModes = useMemo(() => enabledGroups.map(group => ({ id: group.id, label: group.label.trim() || '未命名改写角色' })), [enabledGroups])
  gestureModesRef.current = gestureModes
  const gestureModeKey = gestureModes.map(mode => mode.id).join('\u0001')
  const hasReferences = (input?.occurrences?.length ?? 0) > 0
  const isCommand = draft.trimStart().startsWith('/')
  const empty = draft.trim() === ''
  // Only a completed, unchanged, unsent optimization can be recalled. Sent messages are never undoable here.
  // Undo recall is a safety net, not a mouse action: it stays available even
  // when both configured actions are off (product decision, review item C-7).
  const canUndo = ready && state.status === 'success' && state.changed === true
    && phase === 'plain' && typeof state.optimized === 'string' && draft === state.optimized
  canUndoRef.current = canUndo
  // A finished smart-mode optimization stays locked only while its result and draft are unchanged.
  const optimizedUnchanged = (state.status === 'success' || state.status === 'sent')
    && typeof state.optimized === 'string' && draft === state.optimized && state.groupId === SMART_GROUP_ID
  const canOptimize = ready && mouseStrategyEnabled && !loading && !canUndo && !optimizedUnchanged && !empty && phase === 'plain' && !hasReferences && !isCommand
  canOptimizeRef.current = canOptimize
  let reason = ''
  if (!ready) reason = '配置未就绪'
  else if (loading) reason = '优化中'
  else if (optimizedUnchanged) reason = '已按智能匹配优化，修改内容后可再次优化'
  else if (empty) reason = '先输入内容'
  else if (phase !== 'plain') reason = '正在提交'
  else if (hasReferences) reason = '含引用时暂不可优化'
  else if (isCommand) reason = '命令不支持优化'

  const readActions = useCallback(() => ({
    getDraft: () => draftRef.current,
    setDraft: (text) => inputActions.setDraft(text),
  }), [inputActions])

  // Keyboard activation shortcuts and the post-stream auto handling keep the
  // same mapped semantics. Pointer clicks themselves are only press gestures.
  const runOptimizeOnly = useCallback(() => {
    if (!canOptimizeRef.current) return
    void controller.optimize(sessionId, {
      mode: 'manual', groupId: SMART_GROUP_ID, text: draftRef.current, actions: readActions(),
    }).catch(() => {})
  }, [controller, readActions, sessionId])

  const runOptimizeAndSend = useCallback(() => {
    if (!canOptimizeRef.current) return
    void controller.optimizeAndSend(sessionId, {
      groupId: SMART_GROUP_ID, text: draftRef.current, actions: readActions(),
    }).catch(() => {})
  }, [controller, readActions, sessionId])

  const runMouseButtonAction = useCallback((button) => {
    const action = mouseButtonAction(mouseActionsRef.current, button)
    if (action === 'send') runOptimizeAndSend()
    else if (action === 'optimize') runOptimizeOnly()
  }, [runOptimizeAndSend, runOptimizeOnly])

  function clearGestureTimer() {
    if (gestureTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(gestureTimerRef.current)
      gestureTimerRef.current = null
    }
  }

  function clearSuppressReset() {
    if (suppressTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(suppressTimerRef.current)
      suppressTimerRef.current = null
    }
  }

  function dispatchGesture(event) {
    const previous = gestureRef.current
    const modes = modesAtPressRef.current
    const result = reduceHoldSlide(previous, event, { modeCount: modes.length })
    gestureRef.current = result.state
    if (result.consumeClick) suppressClickRef.current = true
    if (previous.phase !== result.state.phase || previous.selectedIndex !== result.state.selectedIndex || previous.overTrigger !== result.state.overTrigger) {
      setGestureView({ phase: result.state.phase, selectedIndex: result.state.selectedIndex, overTrigger: result.state.overTrigger, button: result.state.button })
    }
    if (result.action?.type === 'optimize' && canOptimizeRef.current) {
      const modeId = result.action.modeIndex === null ? SMART_GROUP_ID : modes[result.action.modeIndex]?.id
      if (modeId !== undefined) {
        const action = mouseButtonAction(mouseActionsRef.current, result.action.button)
        const options = { groupId: modeId, text: draftRef.current, actions: readActions() }
        // Real controllers use SSE preview; injected test controllers may expose either method.
        if (action === 'send') {
          if (typeof controller.optimizeAndSend === 'function') void controller.optimizeAndSend(sessionId, options).catch(() => {})
        } else if (action === 'optimize' && typeof controller.optimize === 'function') {
          void controller.optimize(sessionId, { ...options, mode: 'manual' }).catch(() => {})
        }
      }
    }
    return result
  }

  function cancelActiveGesture({ terminal = false } = {}) {
    if (gestureRef.current.phase === 'idle') return
    clearGestureTimer()
    if (terminal) {
      // OS cancellation, lost capture, blur, a second pointer or disablement:
      // end the whole press immediately and never expect a usable pointerup.
      const wasRightButton = gestureRef.current.button === 2
      gestureRef.current = IDLE_GESTURE
      modesAtPressRef.current = []
      fanLayoutRef.current = null
      // If the browser still emits a same-task synthetic click, swallow it;
      // the zero-delay reset keeps the next deliberate keyboard click usable.
      suppressClickRef.current = true
      scheduleSuppressReset()
      if (wasRightButton) {
        suppressContextMenuRef.current = true
        scheduleContextMenuReset()
      }
      setGestureView({ phase: 'idle', selectedIndex: null, overTrigger: false, button: null })
      return
    }
    // Escape keeps the press latched as cancelled so its eventual click is swallowed.
    modesAtPressRef.current = modesAtPressRef.current.length > 0 ? modesAtPressRef.current : gestureModesRef.current
    dispatchGesture({ type: 'cancel' })
  }

  function clearContextMenuReset() {
    if (contextMenuTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(contextMenuTimerRef.current)
      contextMenuTimerRef.current = null
    }
  }

  function scheduleContextMenuReset() {
    if (typeof window === 'undefined') return
    clearContextMenuReset()
    contextMenuTimerRef.current = window.setTimeout(() => {
      contextMenuTimerRef.current = null
      suppressContextMenuRef.current = false
    }, 150)
  }

  function scheduleSuppressReset() {
    if (typeof window === 'undefined') return
    clearSuppressReset()
    suppressTimerRef.current = window.setTimeout(() => {
      suppressTimerRef.current = null
      suppressClickRef.current = false
    }, 0)
  }

  const handleOptimizePointerDown = useCallback((event) => {
    if (!canOptimizeRef.current) return
    if (mouseButtonAction(mouseActionsRef.current, event.button) === null) return
    if (gestureRef.current.phase !== 'idle') {
      cancelActiveGesture({ terminal: true })
      return
    }
    clearSuppressReset()
    clearContextMenuReset()
    suppressClickRef.current = false
    suppressContextMenuRef.current = false
    modesAtPressRef.current = [...gestureModesRef.current]
    gestureModeKeyRef.current = gestureModeKey
    let box
    try { box = event.currentTarget.getBoundingClientRect?.() } catch { /* synthetic pointer without layout */ }
    if (box === undefined || !Number.isFinite(box.left) || !Number.isFinite(box.width)) {
      box = { left: event.clientX - 34, top: event.clientY - 14, width: 68, height: 28, right: event.clientX + 34, bottom: event.clientY + 14 }
    }
    triggerBoxRef.current = box
    // Geometry stays in viewport coordinates for hit-testing. The rendered fan
    // is absolute inside the toolbar (not fixed): DSH's composer seat uses
    // will-change: transform and would otherwise become the fixed containing block.
    let hostBox
    try { hostBox = event.currentTarget.parentElement?.getBoundingClientRect?.() } catch { /* synthetic pointer without layout */ }
    fanOriginRef.current = {
      left: Number.isFinite(hostBox?.left) ? hostBox.left : 0,
      top: Number.isFinite(hostBox?.top) ? hostBox.top : 0,
    }
    fanLayoutRef.current = layoutModeButtons({
      modeCount: modesAtPressRef.current.length,
      anchorX: box.left + box.width / 2,
      anchorTop: box.top,
      viewportWidth: typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth : 1024,
    })
    const result = dispatchGesture({ type: 'down', pointerId: event.pointerId, button: event.button, overTrigger: true })
    if (result.state.phase !== 'pressing') return
    // Right-button gestures own the browser context-menu event even if the
    // pointer is released over the editor or another non-button element.
    suppressContextMenuRef.current = event.button === 2
    try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch { /* capture is best-effort for synthetic pointers */ }
    clearGestureTimer()
    gestureTimerRef.current = window.setTimeout(() => {
      gestureTimerRef.current = null
      if (gestureRef.current.phase === 'pressing') dispatchGesture({ type: 'tick', pointerId: gestureRef.current.pointerId })
    }, HOLD_TO_CHOOSE_MS)
  }, [controller, sessionId, readActions, gestureModeKey])

  const handleOptimizePointerMove = useCallback((event) => {
    if (gestureRef.current.phase === 'idle' || event.pointerId !== gestureRef.current.pointerId) return
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      cancelActiveGesture({ terminal: true })
      return
    }
    const fan = fanLayoutRef.current
    const box = triggerBoxRef.current
    const overTrigger = box !== null && event.clientX >= box.left && event.clientX <= (box.right ?? box.left + box.width)
      && event.clientY >= box.top && event.clientY <= (box.bottom ?? box.top + box.height)
    dispatchGesture({
      type: 'move', pointerId: event.pointerId,
      hitIndex: hitTestModeButton(event.clientX, event.clientY, fan?.rects),
      overTrigger,
    })
  }, [controller, sessionId, readActions])

  const handleOptimizePointerUp = useCallback((event) => {
    const active = gestureRef.current
    if (active.phase === 'idle' || event.pointerId !== active.pointerId) return
    clearGestureTimer()
    dispatchGesture({ type: 'up', pointerId: event.pointerId })
    try { event.currentTarget.releasePointerCapture?.(event.pointerId) } catch { /* capture may already be released */ }
    modesAtPressRef.current = []
    fanLayoutRef.current = null
    triggerBoxRef.current = null
    // Every pointer release on this button is gesture-owned: short presses and
    // releases outside valid targets must never become native optimize clicks.
    suppressClickRef.current = true
    scheduleSuppressReset()
    if (active.button === 2) {
      suppressContextMenuRef.current = true
      scheduleContextMenuReset()
    }
  }, [controller, sessionId, readActions])

  const handleOptimizePointerCancel = useCallback((event) => {
    if (gestureRef.current.phase === 'idle' || (event?.pointerId !== undefined && event.pointerId !== gestureRef.current.pointerId)) return
    cancelActiveGesture({ terminal: true })
  }, [controller, sessionId, readActions])

  const handleUndoResult = useCallback(() => {
    if (!canUndoRef.current) return
    controller.undo(sessionId, readActions())
  }, [controller, readActions, sessionId])

  const handleOptimizeClick = useCallback((event) => {
    if (event?.button === 2) return
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      clearSuppressReset()
      event?.preventDefault?.()
      event?.stopPropagation?.()
      return
    }
    if (canUndoRef.current) {
      handleUndoResult()
      return
    }
    // Keyboard activation has no pointer gesture and follows the left-button policy.
    runMouseButtonAction(0)
  }, [handleUndoResult, runMouseButtonAction])

  const handleOptimizeContextMenu = useCallback((event) => {
    event.preventDefault()
    event.stopPropagation()
    if (canUndoRef.current) handleUndoResult()
  }, [handleUndoResult])

  // Only the native menu produced by a gesture that started with right-click on
  // this button is suppressed. A normal right-click in the editor never sets
  // the flag; a fresh pointerdown also clears any pending post-release window.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onPointerDownCapture = () => {
      if (gestureRef.current.phase === 'idle' || gestureRef.current.button !== 2) {
        suppressContextMenuRef.current = false
        clearContextMenuReset()
      }
    }
    const onContextMenuCapture = (event) => {
      if (!suppressContextMenuRef.current) return
      event.preventDefault()
      event.stopPropagation()
      if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
    }
    window.addEventListener('pointerdown', onPointerDownCapture, true)
    window.addEventListener('contextmenu', onContextMenuCapture, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDownCapture, true)
      window.removeEventListener('contextmenu', onContextMenuCapture, true)
    }
  }, [])

  // Explicit cancellation while the pointer is down: Escape, focus loss, hidden
  // page, disablement or a changed mode catalogue. No asynchronous path can fire after this.
  useEffect(() => {
    if (gestureView.phase === 'idle' || typeof window === 'undefined' || typeof document === 'undefined') return undefined
    if (!canOptimize || gestureModeKeyRef.current !== gestureModeKey) {
      cancelActiveGesture({ terminal: true })
      return undefined
    }
    const onKeyDown = (event) => { if (event.key === 'Escape') cancelActiveGesture({ terminal: true }) }
    const onBlur = () => { cancelActiveGesture({ terminal: true }) }
    const onVisibility = () => { if (document.visibilityState === 'hidden') cancelActiveGesture({ terminal: true }) }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [gestureView.phase, canOptimize, gestureModeKey])

  useEffect(() => () => {
    clearGestureTimer()
    clearSuppressReset()
    clearContextMenuReset()
  }, [])

  // Ctrl+Z / Cmd+Z on an untouched optimized draft restores the original text.
  useEffect(() => {
    if (!canUndo || typeof window === 'undefined' || typeof document === 'undefined') return undefined
    const onKeyDown = (event) => {
      if (!isUndoOptimizationShortcut(event)) return
      const focused = document.activeElement
      const target = event.target !== null && event.target !== undefined && event.target.nodeType === 1 ? event.target : focused
      const rootFocus = target === document.body || target === document.documentElement || target === document
        || focused === null || focused === document.body || focused === document.documentElement
      // UIA/command clicks may leave focus on the document root; the visible session still owns its undo record.
      if (!isComposerUndoContext(target) && !isComposerUndoContext(focused) && !rootFocus) return
      if (!controller.undo(sessionId, readActions())) return
      event.preventDefault()
      event.stopPropagation()
      if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [canUndo, controller, readActions, sessionId])

  if (!mouseStrategyEnabled && !canUndo) return null
  const buttonHint = describeOptimizeButton(mouseActions, sendDelayMs)
  const gestureAction = gestureView.button === 0 || gestureView.button === 2 ? mouseButtonAction(mouseActions, gestureView.button) : null
  const actionOutcome = gestureAction === 'send'
    ? `优化并发送，发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒`
    : '仅优化'
  return (
    <div className="dsh-po-toolbar" data-dsh-prompt-optimizer="toolbar">
      <button
        type="button"
        className={`dsh-po-action dsh-po-presend${preSendEnabled ? ' is-on' : ''}`}
        role="switch"
        aria-checked={preSendEnabled ? 'true' : 'false'}
        disabled={!ready}
        title={preSendEnabled
          ? '发送前优化：开启。未优化的草稿在发送前先优化一次，已优化的草稿原样发送。点击关闭。'
          : '发送前优化：关闭。原生发送原样直发。点击开启。'}
        aria-label="发送前优化"
        data-dsh-po-action="pre-send-optimize"
        onClick={() => { void controller.setPreSendOptimize(sessionId, !preSendEnabled) }}
      >
        <span className="dsh-po-presend-track" aria-hidden="true"><span className="dsh-po-presend-thumb" /></span>
        <span className="dsh-po-presend-label">发送前优化</span>
      </button>
      <button
        type="button"
        className={`dsh-po-action dsh-po-optimize${gestureView.overTrigger || gestureView.selectedIndex !== null ? ' is-arming' : ''}${state.status === 'loading' ? ' is-loading' : ''}`}
        onClick={handleOptimizeClick}
        onPointerDown={handleOptimizePointerDown}
        onPointerMove={handleOptimizePointerMove}
        onPointerUp={handleOptimizePointerUp}
        onPointerCancel={handleOptimizePointerCancel}
        onLostPointerCapture={(event) => {
          if (gestureRef.current.phase !== 'idle') handleOptimizePointerCancel(event)
        }}
        onContextMenu={handleOptimizeContextMenu}
        disabled={canUndo ? false : !canOptimize}
        title={canUndo ? '撤回本次优化，恢复原文。' : !canOptimize && reason !== '' ? `优化（${reason}）` : buttonHint}
        aria-label={canUndo ? '撤回优化' : '优化'}
        aria-describedby={`dsh-po-optimize-gesture-hint-${sessionId}`}
        aria-busy={loading ? 'true' : 'false'}
        data-dsh-po-action="optimize-gesture"
        data-dsh-po-mode={canUndo ? 'undo' : 'optimize'}
        data-dsh-po-gesture={gestureView.phase}
      >
        {canUndo ? <UndoIcon /> : <SparklesIcon />}<span className="dsh-po-optimize-label">{canUndo ? '撤回' : '优化'}</span>
      </button>
      {state?.status === 'error' && typeof state.message === 'string' && state.message !== '' ? (
        <span className="dsh-po-error-note" role="status" data-dsh-po-error-note>{state.message}</span>
      ) : null}
      <span id={`dsh-po-optimize-gesture-hint-${sessionId}`} className="dsh-po-visually-hidden">{canUndo ? '撤回本次优化，恢复原文。' : `${buttonHint}流式结果实时显示在输入框中，可取消；触屏与键盘等效左键。`}</span>
      {gestureView.phase === 'revealed' && fanLayoutRef.current !== null && modesAtPressRef.current.length > 0 ? (
        <div
          className="dsh-po-mode-fan"
          role="group"
          aria-label="选择改写角色并执行优化"
          data-dsh-po-mode-fan="revealed"
          data-dsh-po-selected-mode={gestureView.selectedIndex === null ? '' : modesAtPressRef.current[gestureView.selectedIndex]?.id ?? ''}
          data-dsh-po-over-trigger={gestureView.overTrigger ? 'true' : 'false'}
          style={{ left: `${fanLayoutRef.current.left - fanOriginRef.current.left}px`, top: `${fanLayoutRef.current.top - fanOriginRef.current.top}px`, width: `${fanLayoutRef.current.width}px`, height: `${fanLayoutRef.current.height}px` }}
        >
          {modesAtPressRef.current.map((mode, index) => {
            const rect = fanLayoutRef.current.rects[index]
            const selected = gestureView.selectedIndex === index
            return (
              <button
                key={mode.id}
                type="button"
                tabIndex={-1}
                className={`dsh-po-mode-button${selected ? ' is-selected' : ''}`}
                aria-pressed={selected}
                title={describeRoleOption(mode.label, gestureAction, sendDelayMs)}
                data-dsh-po-mode-id={mode.id}
                data-dsh-po-mode-index={index}
                data-dsh-po-mode-selected={selected ? 'true' : 'false'}
                style={{ left: `${rect.left - fanLayoutRef.current.left}px`, top: `${rect.top - fanLayoutRef.current.top}px` }}
              >{mode.label}</button>
            )
          })}
        </div>
      ) : null}
      <span className="dsh-po-visually-hidden" aria-live="polite">
        {gestureView.phase === 'revealed'
          ? gestureView.selectedIndex !== null && modesAtPressRef.current.length > 0
            ? `已选中${modesAtPressRef.current[gestureView.selectedIndex]?.label ?? ''}，松开后${actionOutcome}`
            : gestureView.overTrigger
              ? `松开停留在优化按钮上，将按智能模式${actionOutcome}`
              : '当前位置不在优化按钮或改写角色选项上，松开将取消'
          : ''}
      </span>
    </div>
  )
}

/**
 * Temporarily take over the composer card while explicit optimize-and-send
 * waits for its rewrite. The overlay is inside the card itself (not above it);
 * siblings are made inert, so typing, pasting and other composer controls
 * cannot change the in-flight draft. Cancelling is the only available action.
 */
export function PromptOptimizeBusyOverlay({ controller, sessionId }) {
  const state = useOptimizerState(controller, sessionId)
  const occupying = shouldOccupyComposer(state)
  const rootRef = useRef(null)
  const [elapsed, setElapsed] = useState(0)
  // The review countdown re-renders through its own tick; it must never depend
  // on the streaming elapsed timer that happens to re-render this component.
  const [, setCountdownTick] = useState(0)
  const waitingSend = state?.status === 'waiting-send'

  useEffect(() => {
    if (!occupying || typeof window === 'undefined' || typeof document === 'undefined') return undefined
    const root = rootRef.current
    const anchor = root?.closest?.('[data-composer-overlay]')
    const card = anchor?.closest?.('[data-composer-card]')
    if (root === null || root === undefined || anchor === null || anchor === undefined || card === null || card === undefined) return undefined
    const previousFocus = document.activeElement
    const release = takeOverComposerCard({ card, anchor, root })
    return () => {
      release()
      if (previousFocus !== null && previousFocus !== undefined && previousFocus.isConnected === true) {
        try { previousFocus.focus({ preventScroll: true }) } catch { /* the previous control may have been removed */ }
      }
    }
  }, [occupying, sessionId])

  useEffect(() => {
    if (!occupying || typeof window === 'undefined') return undefined
    const startedAt = Date.now()
    setElapsed(0)
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000))
    }, 500)
    return () => { window.clearInterval(timer) }
  }, [occupying, sessionId])

  useEffect(() => {
    if (!waitingSend || typeof window === 'undefined') return undefined
    const timer = window.setInterval(() => { setCountdownTick(value => value + 1) }, 250)
    return () => { window.clearInterval(timer) }
  }, [waitingSend])

  if (!occupying) return null
  const previewing = state?.streaming === true
  const autoSend = state?.mode === 'send'
  const cancel = (event) => {
    event.stopPropagation()
    controller.cancel(sessionId)
  }
  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    controller.cancel(sessionId)
  }
  if (state?.status === 'waiting-send') {
    const remainingSeconds = Math.max(0, Math.ceil(((state.sendAt ?? Date.now()) - Date.now()) / 1000))
    // Thin remaining-time track: the review countdown stays readable as both a
    // number and a shrinking bar; the 250ms tick above re-renders it smoothly.
    const waitTotalMs = typeof state.delayMs === 'number' && state.delayMs > 0 ? state.delayMs : 0
    const waitRemainingMs = Math.max(0, (state.sendAt ?? Date.now()) - Date.now())
    const waitProgressPercent = waitTotalMs > 0 ? Math.round(Math.max(0, Math.min(1, waitRemainingMs / waitTotalMs)) * 100) : 0
    return (
      <div
        ref={rootRef}
        className="dsh-po-busy dsh-po-preview-bar is-waiting"
        role="group"
        tabIndex={-1}
        aria-label="优化已完成，倒计时结束后自动发送，可取消发送"
        aria-busy="true"
        data-dsh-po-busy="waiting-send"
        data-dsh-po-auto="send"
        onPointerDown={(event) => { event.stopPropagation() }}
        onMouseDown={(event) => { event.stopPropagation() }}
        onClick={(event) => { event.stopPropagation() }}
        onKeyDown={onKeyDown}
      >
        <span className="dsh-po-busy-spinner" aria-hidden="true" />
        <div className="dsh-po-busy-copy" aria-hidden="true">
          <span className="dsh-po-busy-title">{remainingSeconds} 秒后自动发送</span>
          <span className="dsh-po-busy-meta">请确认优化稿<span className="dsh-po-busy-dot">·</span>取消后保留优化稿</span>
        </div>
        <div className="dsh-po-wait-track" aria-hidden="true">
          <div className="dsh-po-wait-fill" style={{ width: `${waitProgressPercent}%` }} />
        </div>
        <button
          type="button"
          className="dsh-po-busy-cancel"
          onClick={cancel}
          title="取消自动发送并保留优化稿"
          aria-label="取消自动发送并保留优化稿"
        >取消发送</button>
      </div>
    )
  }
  if (previewing) {
    return (
      <div
        ref={rootRef}
        className="dsh-po-busy dsh-po-preview-bar"
        role="group"
        tabIndex={-1}
        aria-label="正在流式优化，预览实时显示在输入框中，可随时取消"
        aria-busy="true"
        data-dsh-po-busy="preview"
        data-dsh-po-auto={autoSend ? 'send' : 'manual'}
        onPointerDown={(event) => { event.stopPropagation() }}
        onMouseDown={(event) => { event.stopPropagation() }}
        onClick={(event) => { event.stopPropagation() }}
        onKeyDown={onKeyDown}
      >
        <span className="dsh-po-busy-spinner" aria-hidden="true" />
        <div className="dsh-po-busy-copy" aria-hidden="true">
          <span className="dsh-po-busy-title">正在优化预览…</span>
          <span className="dsh-po-busy-meta">{autoSend ? '完成后自动发送' : '完成后保留优化稿供选择'}<span className="dsh-po-busy-dot">·</span>已等待 {elapsed} 秒</span>
        </div>
        <button
          type="button"
          className="dsh-po-busy-cancel"
          onClick={cancel}
          title="取消优化并恢复原文"
          aria-label="取消优化并恢复原文"
        >取消</button>
      </div>
    )
  }
  return (
    <div
      ref={rootRef}
      className="dsh-po-busy"
      role="group"
      tabIndex={-1}
      aria-label="正在优化提示词，完成后会自动发送"
      aria-busy="true"
      data-dsh-po-busy="send"
      onPointerDown={(event) => { event.stopPropagation() }}
      onMouseDown={(event) => { event.stopPropagation() }}
      onClick={(event) => { event.stopPropagation() }}
      onKeyDown={onKeyDown}
    >
      <span className="dsh-po-busy-spinner" aria-hidden="true" />
      <div className="dsh-po-busy-copy" aria-hidden="true">
        <span className="dsh-po-busy-title">正在优化提示词…</span>
        <span className="dsh-po-busy-meta">完成后会自动发送<span className="dsh-po-busy-dot">·</span>已等待 {elapsed} 秒</span>
      </div>
      <button
        type="button"
        className="dsh-po-busy-cancel"
        onClick={cancel}
        title="取消本次优化，返回编辑"
        aria-label="取消优化并返回编辑"
      >取消</button>
    </div>
  )
}
