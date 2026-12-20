import { createElement as h, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isComposerUndoContext, isUndoOptimizationShortcut } from './undo-shortcut.js'
import { resolveToolbarAction } from './toolbar-action.js'
import { shouldOccupyComposer, takeOverComposerCard } from './composer-busy.js'
import {
  DEFAULT_SELECTED_GROUP_ID, SMART_GROUP_ID, SMART_GROUP_LABEL,
  isGroupEnabled, isSmartGroupId, parsePromptGroups, resolveSelectedGroup,
} from './prompt-assets.js'

function SparklesIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 3l1.65 4.85L17.5 9.5l-4.85 1.65L11 16l-1.65-4.85L4.5 9.5l4.85-1.65L11 3Z" />
      <path d="M18.5 14.5l.85 2.15L21.5 17.5l-2.15.85-.85 2.15-.85-2.15L15.5 17.5l2.15-.85.85-2.15Z" />
    </svg>
  )
}

function UndoIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 7L4.5 11.5 9 16" />
      <path d="M5 11.5h8.5a5 5 0 010 10H11" transform="translate(0 -3)" />
    </svg>
  )
}

function Spinner() {
  return <span className="dsh-po-spinner" aria-hidden="true" />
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

/** Compact toolbar: scene selector, auto-optimize switch and icon-only manual action. */
export function PromptOptimizeToolbar({ controller, form, sessionId, useInput, inputActions }) {
  const input = useInput((value) => value)
  const config = useFormSnapshot(form)
  const state = useOptimizerState(controller, sessionId)
  const [pendingGroup, setPendingGroup] = useState(null)
  const [pendingAuto, setPendingAuto] = useState(false)
  const [settingError, setSettingError] = useState('')
  const draftRef = useRef('')
  const draft = typeof input?.draft === 'string' ? input.draft : ''
  draftRef.current = draft
  const phase = input?.phase ?? 'plain'
  const ready = config.status === 'ready' && config.value !== undefined && typeof inputActions?.setDraft === 'function'
  const writable = config.status === 'ready' && config.writable === true
  const loading = state.status === 'loading'
  const groupsJson = config.status === 'ready' ? config.value?.groupsJson : undefined
  const groups = useMemo(() => parsePromptGroups(groupsJson), [groupsJson])
  const enabledGroups = useMemo(() => groups.filter(isGroupEnabled), [groups])
  const configuredGroupId = config.status === 'ready' && typeof config.value?.selectedGroupId === 'string' && config.value.selectedGroupId !== '' ? config.value.selectedGroupId : DEFAULT_SELECTED_GROUP_ID
  const selectedGroup = resolveSelectedGroup(groups, configuredGroupId)
  const smartSelected = isSmartGroupId(selectedGroup.id)
  const autoEnabled = config.status === 'ready' && config.value?.optimizeBeforeSend === true
  const displayedGroupId = pendingGroup ?? selectedGroup.id
  const hasReferences = (input?.occurrences?.length ?? 0) > 0
  const isCommand = draft.trimStart().startsWith('/')
  const empty = draft.trim() === ''
  // A finished optimization stays locked only while its result and scene are both unchanged.
  const optimizedUnchanged = (state.status === 'success' || state.status === 'auto-sent')
    && typeof state.optimized === 'string' && draft === state.optimized && state.groupId === selectedGroup.id
  const canOptimize = ready && !loading && !optimizedUnchanged && !empty && phase === 'plain' && !hasReferences && !isCommand
  const canUndo = state.status === 'success' && state.changed === true && phase === 'plain' && draft === state.optimized
  let reason = ''
  if (!ready) reason = '配置未就绪'
  else if (loading) reason = '优化中'
  else if (optimizedUnchanged) reason = '已按当前场景优化，修改内容或切换场景后可再次优化'
  else if (empty) reason = '先输入内容'
  else if (phase !== 'plain') reason = '正在提交'
  else if (hasReferences) reason = '含引用时暂不可优化'
  else if (isCommand) reason = '命令不支持优化'

  const readActions = useCallback(() => ({
    getDraft: () => draftRef.current,
    setDraft: (text) => inputActions.setDraft(text),
  }), [inputActions])

  const handleManual = useCallback(() => {
    if (!canOptimize) return
    void controller.optimize(sessionId, { mode: 'manual', text: draftRef.current, actions: readActions() }).catch(() => {})
  }, [canOptimize, controller, readActions, sessionId])

  const handleToolbarUndo = useCallback(() => {
    if (!canUndo) return
    controller.undo(sessionId, readActions())
  }, [canUndo, controller, readActions, sessionId])

  const retryMessage = state.status === 'error' && state.original === draft && typeof state.message === 'string'
    ? state.message
    : ''

  const handleToolbarRetry = useCallback(() => {
    if (!canOptimize || retryMessage === '') return
    void controller.retry(sessionId, readActions()).catch(() => {})
  }, [canOptimize, controller, readActions, retryMessage, sessionId])

  const handleToolbarCancel = useCallback(() => {
    if (loading) controller.cancel(sessionId)
  }, [controller, loading, sessionId])

  // Ctrl+Z / Cmd+Z on an untouched optimized draft performs exactly the same undo as the button.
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

  const handleGroup = useCallback(async (event) => {
    const next = event.target.value
    if (pendingGroup !== null || next === selectedGroup.id) return
    setPendingGroup(next)
    setSettingError('')
    try {
      await controller.setGroup(next)
    } catch (error) {
      setSettingError(typeof error?.message === 'string' ? error.message : '场景保存失败')
    } finally {
      setPendingGroup(null)
    }
  }, [controller, pendingGroup, selectedGroup.id])

  const handleAuto = useCallback(async () => {
    if (pendingAuto || !writable) return
    setPendingAuto(true)
    setSettingError('')
    try {
      await controller.setAuto(!autoEnabled)
    } catch (error) {
      setSettingError(typeof error?.message === 'string' ? error.message : '自动优化开关保存失败')
    } finally {
      setPendingAuto(false)
    }
  }, [autoEnabled, controller, pendingAuto, writable])

  const toolbarAction = resolveToolbarAction({ loading, canUndo, canOptimize, reason, errorMessage: retryMessage })
  const handleToolbarPrimary = toolbarAction.kind === 'undo'
    ? handleToolbarUndo
    : toolbarAction.kind === 'retry'
      ? handleToolbarRetry
      : toolbarAction.kind === 'loading'
        ? handleToolbarCancel
        : handleManual
  const autoTitle = !writable
    ? '自动优化：当前配置不可修改'
    : pendingAuto
      ? '正在保存自动优化设置'
      : autoEnabled
        ? '自动优化已开启：发送时先优化，再发送优化后的内容'
        : '自动优化已关闭：发送时直接发送原话；手动优化仍只回填、不发送'
  const sceneTitle = smartSelected
    ? '场景：智能场景。不用先选，优化器会按主要交付物选最匹配的一个场景。'
    : `场景：${selectedGroup.label}。什么时候选：${selectedGroup.description || '未填写说明'}`
  return (
    <div className="dsh-po-toolbar" data-dsh-prompt-optimizer="toolbar">
      <select
        className="dsh-po-group"
        value={displayedGroupId}
        onChange={(event) => { void handleGroup(event) }}
        disabled={!ready || !writable || loading || pendingGroup !== null}
        title={sceneTitle}
        aria-label="场景"
        data-dsh-po-action="group"
      >
        <option value={SMART_GROUP_ID}>{SMART_GROUP_LABEL}</option>
        {enabledGroups.map(group => <option key={group.id} value={group.id} title={group.description}>{group.label}</option>)}
      </select>
      <button
        type="button"
        role="switch"
        aria-checked={autoEnabled}
        className={`dsh-po-auto dsh-po-toolbar-auto${autoEnabled ? ' is-on' : ''}`}
        onClick={() => { void handleAuto() }}
        disabled={!writable || pendingAuto}
        title={autoTitle}
        aria-label="自动优化"
        aria-busy={pendingAuto ? 'true' : 'false'}
        data-dsh-po-action="auto"
      >
        <span className="dsh-po-auto-track" aria-hidden="true"><span className="dsh-po-auto-thumb" /></span>
        <span>{pendingAuto ? '保存中…' : '自动优化'}</span>
      </button>
      <button
        type="button"
        className={`dsh-po-action${toolbarAction.kind === 'undo' ? ' is-undo' : toolbarAction.kind === 'retry' ? ' is-retry' : ''}`}
        onClick={handleToolbarPrimary}
        disabled={toolbarAction.disabled}
        title={toolbarAction.title}
        aria-label={toolbarAction.label}
        aria-busy={toolbarAction.kind === 'loading' ? 'true' : 'false'}
        data-dsh-po-action={toolbarAction.dataAction}
        data-dsh-po-state={toolbarAction.kind}
      >
        {toolbarAction.icon === 'spinner' ? <Spinner /> : toolbarAction.icon === 'undo' ? <UndoIcon size={14} /> : <SparklesIcon />}
      </button>
      {settingError !== '' ? <span className="dsh-po-toolbar-error" role="alert" title={settingError} aria-label={settingError}>!</span> : null}
    </div>
  )
}

/**
 * Temporarily take over the composer card while an automatic send waits for the
 * optimizer. The overlay is inside the card itself (not above it); siblings are
 * made inert, so typing, pasting and other composer controls cannot change the
 * in-flight draft. Cancelling is the only available action.
 */
export function PromptOptimizeBusyOverlay({ controller, sessionId }) {
  const state = useOptimizerState(controller, sessionId)
  const occupying = shouldOccupyComposer(state)
  const rootRef = useRef(null)
  const [elapsed, setElapsed] = useState(0)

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

  if (!occupying) return null
  const cancel = (event) => {
    event.stopPropagation()
    controller.cancel(sessionId)
  }
  return (
    <div
      ref={rootRef}
      className="dsh-po-busy"
      role="group"
      tabIndex={-1}
      aria-label="正在优化提示词，完成后会自动发送"
      aria-busy="true"
      data-dsh-po-busy="auto"
      onPointerDown={(event) => { event.stopPropagation() }}
      onMouseDown={(event) => { event.stopPropagation() }}
      onClick={(event) => { event.stopPropagation() }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        controller.cancel(sessionId)
      }}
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
