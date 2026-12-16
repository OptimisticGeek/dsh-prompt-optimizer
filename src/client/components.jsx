import { createElement as h, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isComposerUndoContext, isUndoOptimizationShortcut } from './undo-shortcut.js'
import { resolveToolbarAction } from './toolbar-action.js'
import { shouldOccupyComposer, takeOverComposerCard } from './composer-busy.js'
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SYSTEM_PROMPT,
  MAX_GROUP_DESCRIPTION_CHARS, MAX_GROUP_LABEL_CHARS, MAX_GROUP_PROMPT_CHARS, MAX_GROUP_TRIGGERS_CHARS, MAX_PROMPT_GROUPS,
  MAX_SYSTEM_PROMPT_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL,
  getBuiltinPromptGroups, isSmartGroupId,
  normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup,
  serializePromptGroups,
} from '../shared/prompt.js'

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
        {groups.map(group => <option key={group.id} value={group.id} title={group.description}>{group.label}</option>)}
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

function conditionLines(text) {
  return String(text ?? '').split(/\r?\n/u).map(line => line.replace(/\s+/gu, ' ').trim()).filter(Boolean)
}

function conditionLength(lines) {
  return lines.reduce((total, line) => total + line.length + (total === 0 ? 0 : 1), 0)
}

function newGroupId() {
  const random = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `custom-${random}`
}

/** Manage editable prompt groups; every save writes the accepted JSON string setting. */
export function PromptGroupsManager({ controller, form, config, writable }) {
  const groupsJson = config.value?.groupsJson ?? ''
  const groups = useMemo(() => parsePromptGroups(groupsJson), [groupsJson])
  const selectedGroupId = typeof config.value?.selectedGroupId === 'string' && config.value.selectedGroupId !== '' ? config.value.selectedGroupId : DEFAULT_SELECTED_GROUP_ID
  const selectedGroup = resolveSelectedGroup(groups, selectedGroupId)
  const initialGroup = groups.find(group => group.id === selectedGroupId) ?? groups[0]
  const [editingId, setEditingId] = useState(initialGroup.id)
  const [creating, setCreating] = useState(false)
  const [label, setLabel] = useState(initialGroup.label)
  const [description, setDescription] = useState(initialGroup.description ?? '')
  const [triggers, setTriggers] = useState((initialGroup.triggers ?? []).join('\n'))
  const [prompt, setPrompt] = useState(initialGroup.prompt)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [localFeedback, setLocalFeedback] = useState(null)

  // Follow accepted Host changes when the user has no unsaved local edits.
  useEffect(() => {
    if (dirty || creating) return
    const nextGroups = parsePromptGroups(groupsJson)
    const next = nextGroups.find(group => group.id === editingId) ?? nextGroups[0]
    if (next === undefined) return
    setEditingId(next.id)
    setLabel(next.label)
    setDescription(next.description ?? '')
    setTriggers((next.triggers ?? []).join('\n'))
    setPrompt(next.prompt)
  }, [groupsJson, editingId, creating, dirty])

  const applyGroup = (group) => {
    setEditingId(group.id)
    setLabel(group.label)
    setDescription(group.description ?? '')
    setTriggers((group.triggers ?? []).join('\n'))
    setPrompt(group.prompt)
  }

  const startCreate = useCallback(() => {
    if (busy || !writable || groups.length >= MAX_PROMPT_GROUPS) return
    setCreating(true)
    setEditingId('')
    setLabel('')
    setDescription('')
    setTriggers('')
    setPrompt('')
    setDirty(false)
    setConfirmReset(false)
    setLocalFeedback(null)
  }, [busy, groups.length, writable])

  const handleSelect = useCallback((event) => {
    const id = event.target.value
    if (id === '__new__') return
    const next = groups.find(group => group.id === id) ?? groups[0]
    if (next === undefined) return
    setCreating(false)
    applyGroup(next)
    setDirty(false)
    setConfirmReset(false)
    setLocalFeedback(null)
  }, [groups])

  const markEdited = (setter) => (event) => {
    setter(event.target.value)
    setDirty(true)
    setConfirmReset(false)
    setLocalFeedback(null)
  }

  const trimmedLabel = label.trim()
  const trimmedDescription = description.trim()
  const trimmedPrompt = prompt.trim()
  const labelEmpty = trimmedLabel === ''
  const labelTooLong = trimmedLabel.length > MAX_GROUP_LABEL_CHARS
  const promptEmpty = trimmedPrompt === ''
  const promptTooLong = trimmedPrompt.length > MAX_GROUP_PROMPT_CHARS
  const descriptionTooLong = trimmedDescription.length > MAX_GROUP_DESCRIPTION_CHARS
  const triggerLines = conditionLines(triggers)
  const triggersTooLong = conditionLength(triggerLines) > MAX_GROUP_TRIGGERS_CHARS
  const duplicateLabel = !labelEmpty && groups.some(group => group.label === trimmedLabel && group.id !== editingId)
  const activeGroup = groups.find(group => group.id === editingId)
  const changedFromActive = creating || activeGroup === undefined
    || trimmedLabel !== activeGroup.label || trimmedPrompt !== activeGroup.prompt
    || trimmedDescription !== (activeGroup.description ?? '')
    || triggerLines.join('\n') !== (activeGroup.triggers ?? []).join('\n')
  const canSaveGroup = writable && !busy && !labelEmpty && !labelTooLong && !promptEmpty && !promptTooLong
    && !descriptionTooLong && !triggersTooLong && !duplicateLabel && changedFromActive
  const builtinIds = new Set(DEFAULT_PROMPT_GROUPS.map(group => group.id))

  const handleSaveGroup = useCallback(async () => {
    if (!canSaveGroup || busy) return
    setBusy(true)
    setLocalFeedback(null)
    const wasCreating = creating
    const id = wasCreating ? newGroupId() : editingId
    const record = { id, label: trimmedLabel, description: trimmedDescription, triggers: triggerLines, prompt: trimmedPrompt }
    const nextGroups = wasCreating ? [...groups, record] : groups.map(group => group.id === id ? record : group)
    try {
      const accepted = await form.set('groupsJson', serializePromptGroups(nextGroups))
      if (!accepted) {
        setLocalFeedback({ tone: 'error', text: '保存场景失败：配置被拒绝或版本已变化，请重试。' })
        return
      }
      let selected = true
      if (wasCreating) {
        try { await controller.setGroup(id) } catch { selected = false }
      }
      setCreating(false)
      setEditingId(id)
      setLabel(trimmedLabel)
      setDescription(trimmedDescription)
      setTriggers(triggerLines.join('\n'))
      setPrompt(trimmedPrompt)
      setDirty(false)
      setConfirmReset(false)
      setLocalFeedback({
        tone: selected ? 'success' : 'error',
        text: selected ? (wasCreating ? `已新建场景「${trimmedLabel}」并设为当前场景。` : `已保存场景「${trimmedLabel}」。`) : '场景已保存，但设为当前场景失败，请在输入框左侧下拉框手动选择。',
      })
    } catch (error) {
      setLocalFeedback({ tone: 'error', text: `保存场景失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setBusy(false)
    }
  }, [busy, canSaveGroup, controller, creating, editingId, form, groups, triggerLines, triggers, trimmedDescription, trimmedLabel, trimmedPrompt])

  const handleDeleteGroup = useCallback(async () => {
    if (busy || !writable || creating || activeGroup === undefined) return
    if (groups.length <= 1) {
      setLocalFeedback({ tone: 'error', text: '至少保留一个场景。' })
      return
    }
    setBusy(true)
    setLocalFeedback(null)
    const nextGroups = groups.filter(group => group.id !== editingId)
    const target = nextGroups[0]
    try {
      const accepted = await form.set('groupsJson', serializePromptGroups(nextGroups))
      if (!accepted) {
        setLocalFeedback({ tone: 'error', text: '删除场景失败：配置被拒绝或版本已变化，请重试。' })
        return
      }
      let selectionOk = true
      const smartMode = isSmartGroupId(selectedGroupId)
      const selectionPreserved = nextGroups.some(group => group.id === selectedGroupId)
      if (!smartMode && (selectedGroupId === editingId || !selectionPreserved)) {
        try { await controller.setGroup(target.id) } catch { selectionOk = false }
      }
      applyGroup(target)
      setCreating(false)
      setDirty(false)
      setConfirmReset(false)
      const selectionText = smartMode ? '当前优化模式仍为「智能场景」。' : (selectionPreserved ? `当前选中的固定场景仍为「${nextGroups.find(group => group.id === selectedGroupId)?.label ?? target.label}」。` : `当前场景为「${target.label}」。`)
      setLocalFeedback({
        tone: selectionOk ? 'success' : 'error',
        text: selectionOk ? `已删除场景「${trimmedLabel}」；${selectionText}` : `已删除场景，但当前场景保存失败，请在输入框左侧下拉框手动选择。`,
      })
    } catch (error) {
      setLocalFeedback({ tone: 'error', text: `删除场景失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setBusy(false)
    }
  }, [activeGroup, busy, controller, creating, editingId, form, groups, selectedGroupId, trimmedLabel, writable])

  const handleRestoreGroups = useCallback(async () => {
    if (busy || !writable) return
    if (!confirmReset) {
      setConfirmReset(true)
      setLocalFeedback({ tone: 'info', text: '再次点击“确认恢复”将移除自定义场景，并还原内置场景提示词。' })
      return
    }
    setBusy(true)
    setLocalFeedback(null)
    try {
      // An empty setting means "not customized", so future built-in upgrades apply.
      const accepted = await form.set('groupsJson', '')
      if (!accepted) {
        setLocalFeedback({ tone: 'error', text: '恢复内置场景失败：配置被拒绝或版本已变化，请重试。' })
        return
      }
      let selectionOk = true
      try { await controller.setGroup(DEFAULT_SELECTED_GROUP_ID) } catch { selectionOk = false }
      const firstDefault = getBuiltinPromptGroups()[0]
      applyGroup(firstDefault)
      setCreating(false)
      setDirty(false)
      setConfirmReset(false)
      setLocalFeedback({
        tone: selectionOk ? 'success' : 'error',
        text: selectionOk ? `已恢复内置场景，当前优化模式恢复为「智能场景」，编辑区显示「${firstDefault.label}」。` : '内置场景已恢复，但当前场景保存失败，请在输入框左侧下拉框手动选择。',
      })
    } catch (error) {
      setLocalFeedback({ tone: 'error', text: `恢复内置场景失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setBusy(false)
    }
  }, [busy, confirmReset, controller, form, writable])

  return (
    <div className="dsh-po-settings-card" data-dsh-po-section="prompt-groups">
      <div className="dsh-po-settings-row">
        <div className="dsh-po-settings-row-text">
          <div className="dsh-po-settings-row-title">场景 <span className="dsh-po-settings-count">{groups.length} / {MAX_PROMPT_GROUPS}</span></div>
        <p>每个场景分开保存触发条件、简短摘要和领域侧重点。输入框默认「智能场景」：优化器先按各场景的触发条件选最匹配的一个，再只用它的侧重点；主动指定一个场景后，只带该场景的侧重点，不再发送路由条件。全程只发送一次优化请求。当前场景：{isSmartGroupId(selectedGroup.id) ? '智能场景' : `指定「${selectedGroup.label}」`}。</p>
        </div>
        <button type="button" className="dsh-po-settings-btn" onClick={startCreate} disabled={!writable || busy || groups.length >= MAX_PROMPT_GROUPS} data-dsh-po-action="new-group">＋ 新建场景</button>
      </div>
      <ul className="dsh-po-scene-guide" aria-label="各场景触发条件">
        {groups.map(group => <li key={group.id}>
          <strong>{group.label}</strong>{group.description ? `：${group.description}` : ''}
          <span> 触发：{(group.triggers ?? []).length > 0 ? (group.triggers ?? []).join('；') : '未填写'}。</span>
        </li>)}
      </ul>
      <label className="dsh-po-settings-label" htmlFor="dsh-po-group-manager">
        <span>编辑场景</span>
      </label>
      <select id="dsh-po-group-manager" className="dsh-po-settings-select" value={creating ? '__new__' : editingId} onChange={handleSelect} disabled={busy || !writable}>
        {creating ? <option value="__new__">新场景（未保存）</option> : null}
        {groups.map(group => <option key={group.id} value={group.id}>{group.label}{group.id === selectedGroup.id ? '（当前）' : ''}{builtinIds.has(group.id) ? '' : ' · 自定义'}</option>)}
      </select>
      <div className="dsh-po-settings-grid">
        <div className="dsh-po-settings-field">
          <label className="dsh-po-settings-label" htmlFor="dsh-po-group-label"><span>场景名称</span><span className="dsh-po-settings-count">{label.length} / {MAX_GROUP_LABEL_CHARS}</span></label>
          <input id="dsh-po-group-label" className="dsh-po-settings-input" value={label} onChange={markEdited(setLabel)} disabled={busy || !writable} placeholder="例如：学术写作" aria-invalid={labelTooLong || duplicateLabel ? 'true' : 'false'} data-dsh-po-field="groupLabel" />
        </div>
        <div className="dsh-po-settings-field">
          <label className="dsh-po-settings-label" htmlFor="dsh-po-group-description"><span>界面摘要（可选）</span><span className="dsh-po-settings-count">{description.length} / {MAX_GROUP_DESCRIPTION_CHARS}</span></label>
          <input id="dsh-po-group-description" className="dsh-po-settings-input" value={description} onChange={markEdited(setDescription)} disabled={busy || !writable} placeholder="用一句话说明这个场景管什么" aria-invalid={descriptionTooLong ? 'true' : 'false'} data-dsh-po-field="groupDescription" />
        </div>
      </div>
      <div className="dsh-po-settings-field">
        <label className="dsh-po-settings-label" htmlFor="dsh-po-group-triggers"><span>触发条件（每行一条，满足任一条考虑选它）</span><span className="dsh-po-settings-count">{conditionLength(triggerLines)} / {MAX_GROUP_TRIGGERS_CHARS}</span></label>
        <textarea id="dsh-po-group-triggers" className="dsh-po-settings-textarea is-compact" value={triggers} onChange={markEdited(setTriggers)} disabled={busy || !writable} rows={3} placeholder="用户提出什么请求、主要成品是什么" aria-invalid={triggersTooLong ? 'true' : 'false'} data-dsh-po-field="groupTriggers" />
      </div>
      <label className="dsh-po-settings-label" htmlFor="dsh-po-group-prompt"><span>场景提示词</span><span className="dsh-po-settings-count">{prompt.length} / {MAX_GROUP_PROMPT_CHARS}</span></label>
      <textarea id="dsh-po-group-prompt" className="dsh-po-settings-textarea is-compact" value={prompt} onChange={markEdited(setPrompt)} disabled={busy || !writable} spellCheck={false} placeholder="描述该场景关注的信息、输出标准与不要过度扩写的边界" aria-invalid={promptTooLong ? 'true' : 'false'} data-dsh-po-field="groupPrompt" />
      {labelTooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">场景名称不能超过 {MAX_GROUP_LABEL_CHARS} 个字符。</p> : null}
      {duplicateLabel ? <p role="alert" className="dsh-po-settings-feedback is-error">已有同名场景，请换一个名称。</p> : null}
      {descriptionTooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">界面摘要不能超过 {MAX_GROUP_DESCRIPTION_CHARS} 个字符。</p> : null}
      {triggersTooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">触发条件合计不能超过 {MAX_GROUP_TRIGGERS_CHARS} 个字符。</p> : null}
      {promptTooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">场景提示词不能超过 {MAX_GROUP_PROMPT_CHARS} 个字符。</p> : null}
      {!creating && groups.length <= 1 ? <p className="dsh-po-settings-placeholder">至少保留一个场景。</p> : null}
      <div className="dsh-po-settings-actions">
        <span className="dsh-po-settings-dirty">{creating ? '正在新建场景（未保存）' : changedFromActive ? '有未保存的场景更改' : '场景已同步'}</span>
        <div className="dsh-po-settings-buttons">
          {creating ? (
            <button type="button" className="dsh-po-settings-btn" onClick={() => { const fallback = groups.find(group => group.id === editingId) ?? groups[0]; if (fallback) { applyGroup(fallback); setCreating(false); setDirty(false); setLocalFeedback(null) } }} disabled={busy} data-dsh-po-action="cancel-new-group">取消新建</button>
          ) : (
            <button type="button" className="dsh-po-settings-btn is-danger" onClick={() => { void handleDeleteGroup() }} disabled={!writable || busy || groups.length <= 1} data-dsh-po-action="delete-group">删除场景</button>
          )}
          <button type="button" className={`dsh-po-settings-btn${confirmReset ? ' is-danger' : ''}`} onClick={() => { void handleRestoreGroups() }} disabled={!writable || busy} data-dsh-po-action="restore-groups">{confirmReset ? '确认恢复内置' : '恢复内置场景'}</button>
          <button type="button" className="dsh-po-settings-btn is-primary" onClick={() => { void handleSaveGroup() }} disabled={!canSaveGroup} aria-busy={busy ? 'true' : 'false'} data-dsh-po-action="save-group">{busy ? '保存中…' : creating ? '创建场景' : '保存场景'}</button>
        </div>
        {localFeedback !== null ? <p role={localFeedback.tone === 'error' ? 'alert' : 'status'} className={`dsh-po-settings-feedback is-${localFeedback.tone}`} data-dsh-po-group-feedback={localFeedback.tone}>{localFeedback.text}</p> : null}
      </div>
    </div>
  )
}

/** Plugins-page form: model behaviour, scenes, and shared standard. */
export function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot(form)
  const ready = config.status === 'ready' && config.value !== undefined
  // An empty setting means "not customized": the built-in default is in effect and follows plugin upgrades.
  const stored = ready ? normalizeSystemPrompt(config.value.systemPrompt) : ''
  const customized = stored !== ''
  const acceptedPrompt = stored === '' ? DEFAULT_SYSTEM_PROMPT : stored
  const acceptedAuto = ready && config.value.optimizeBeforeSend === true
  const writable = ready && config.writable === true
  const [draft, setDraft] = useState(acceptedPrompt)
  const [dirtyState, setDirtyState] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pendingAuto, setPendingAuto] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const acceptedRef = useRef(acceptedPrompt)

  useEffect(() => {
    const changed = acceptedRef.current !== acceptedPrompt
    acceptedRef.current = acceptedPrompt
    if (changed && !dirtyState) setDraft(acceptedPrompt)
  }, [acceptedPrompt, dirtyState])

  const normalized = normalizeSystemPrompt(draft)
  const tooLong = normalized.length > MAX_SYSTEM_PROMPT_CHARS
  const changed = normalized !== acceptedPrompt
  const canSave = writable && !saving && !tooLong && changed
  const canReset = writable && !saving && (customized || normalized !== DEFAULT_SYSTEM_PROMPT)

  const handleDraft = useCallback((event) => {
    const next = event.target.value
    setDraft(next)
    setDirtyState(normalizeSystemPrompt(next) !== acceptedPrompt)
    setFeedback(null)
  }, [acceptedPrompt])

  const handleSave = useCallback(async () => {
    if (!canSave) return
    setSaving(true)
    setFeedback(null)
    // Saving text identical to the built-in default stores "not customized" instead.
    const value = normalized === DEFAULT_SYSTEM_PROMPT ? '' : normalized
    const nextAccepted = value === '' ? DEFAULT_SYSTEM_PROMPT : value
    try {
      const accepted = await form.set('systemPrompt', value)
      if (!accepted) {
        setFeedback({ tone: 'error', text: '保存失败：配置被拒绝或版本已变化，请检查草稿后重试。' })
        return
      }
      setDraft(nextAccepted)
      setDirtyState(false)
      acceptedRef.current = nextAccepted
      setFeedback({
        tone: 'success',
        text: value === '' ? '已恢复内置默认通用标准，后续会随插件升级自动更新。' : '已保存通用标准，后续优化将使用新配置。',
      })
    } catch (error) {
      setFeedback({ tone: 'error', text: `保存失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setSaving(false)
    }
  }, [canSave, form, normalized])

  const handleReset = useCallback(async () => {
    if (!canReset) return
    setSaving(true)
    setFeedback(null)
    try {
      const accepted = await form.set('systemPrompt', '')
      if (!accepted) {
        setFeedback({ tone: 'error', text: '恢复默认失败：配置被拒绝或版本已变化，请重试。' })
        return
      }
      setDraft(DEFAULT_SYSTEM_PROMPT)
      setDirtyState(false)
      acceptedRef.current = DEFAULT_SYSTEM_PROMPT
      setFeedback({ tone: 'success', text: '已恢复内置默认通用标准，后续会随插件升级自动更新。' })
    } catch (error) {
      setFeedback({ tone: 'error', text: `恢复默认失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setSaving(false)
    }
  }, [canReset, form])

  const handleAuto = useCallback(async () => {
    if (pendingAuto || !writable) return
    setPendingAuto(true)
    setFeedback(null)
    try {
      await controller.setAuto(!acceptedAuto)
      setFeedback({ tone: 'success', text: acceptedAuto ? '已关闭自动优化：按 Enter 会直接发送原话，不再自动优化。' : '已开启自动优化：发送时先优化，并自动发送优化后的内容；手动点 ✦ 仍只回填。' })
    } catch (error) {
      setFeedback({ tone: 'error', text: typeof error?.message === 'string' ? error.message : '自动优化开关保存失败。' })
    } finally {
      setPendingAuto(false)
    }
  }, [acceptedAuto, controller, pendingAuto, writable])

  if (config.status === 'loading') {
    return <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings"><p className="dsh-po-settings-placeholder">正在读取提示词优化插件配置…</p></div>
  }
  if (!ready) {
    return <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings"><p role="alert" className="dsh-po-settings-feedback is-error">无法读取提示词优化插件配置：请确认插件 Host 半边已启用，并刷新页面后重试。</p></div>
  }

  return (
    <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings">
      <div>
        <h3>提示词优化</h3>
        <p>目标是按实际需要把话改写得更清楚、自然、好用，而不是更长、更结构化。原文清楚具体时尽量少改、保持简短；只有原文过于笼统或信息太少时，才补一两项真正影响结果的关键点；不编造事实、不新增范围、不套完整模板。场景和通用标准修改后点“保存”生效，下面的开关立即生效。</p>
      </div>
      <div className="dsh-po-settings-card" data-dsh-po-section="behavior">
        <div className="dsh-po-settings-row">
          <div className="dsh-po-settings-row-text">
            <div className="dsh-po-settings-row-title">自动优化</div>
        <p>{acceptedAuto ? '已开启：按 Enter 发送时先自动优化，再发送优化后的内容。手动点 ✦ 仍只回填、不自动发送。' : '已关闭：按 Enter 直接发送原话，不会自动优化；点 ✦ 仍可手动优化并回填。'}</p>
          </div>
          <button type="button" role="switch" aria-checked={acceptedAuto} aria-label="自动优化" className={`dsh-po-auto dsh-po-settings-switch${acceptedAuto ? ' is-on' : ''}`} onClick={() => { void handleAuto() }} disabled={!writable || pendingAuto} data-dsh-po-action="settings-auto">
            <span className="dsh-po-auto-track" aria-hidden="true"><span className="dsh-po-auto-thumb" /></span>
            <span>{pendingAuto ? '保存中…' : acceptedAuto ? '已开启' : '已关闭'}</span>
          </button>
        </div>
      </div>
      <PromptGroupsManager controller={controller} form={form} config={config} writable={writable} />
      <div className="dsh-po-settings-card" data-dsh-po-section="standard">
        <label className="dsh-po-settings-label" htmlFor="dsh-po-system-prompt">
          <span>通用提示词标准（所有场景共用）</span>
          <span className="dsh-po-settings-count">{draft.length} / {MAX_SYSTEM_PROMPT_CHARS}</span>
        </label>
        <p>这是所有场景共用的基础提示词：只在确有需要时做最少改写，简单清楚的内容保持简短自然，不替用户扩写内容或预设方案。智能场景时会把每个场景的触发条件与侧重点交给模型，由同一次优化选出最匹配的一个；指定场景时只附带该场景的侧重点，仍只调用一次模型。</p>
        <p>{customized ? '当前使用你保存的自定义内容，插件升级不会改动它。' : '当前使用内置默认内容，插件升级时会自动更新；保存与内置默认完全相同的文本也会回到这一状态。'}</p>
        <textarea id="dsh-po-system-prompt" className="dsh-po-settings-textarea" value={draft} onChange={handleDraft} disabled={!writable || saving} spellCheck={false} aria-invalid={tooLong ? 'true' : 'false'} aria-describedby="dsh-po-system-prompt-help" data-dsh-po-field="systemPrompt" />
        <p id="dsh-po-system-prompt-help">修改不会影响各场景已保存的提示词；保存后仅用于后续新请求。不要删除“只交一份纯文本成品”等输出约束，除非你确实想改变输出行为。</p>
        {normalized === '' ? <p className="dsh-po-settings-feedback is-info">保存后将使用内置默认通用标准。</p> : null}
        {tooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">通用提示词标准不能超过 {MAX_SYSTEM_PROMPT_CHARS} 个字符。</p> : null}
      </div>
      <div className="dsh-po-settings-actions">
        <span className="dsh-po-settings-dirty">{changed ? '有未保存的通用标准更改' : '通用标准已同步'}</span>
        <div className="dsh-po-settings-buttons">
          <button type="button" className="dsh-po-settings-btn" onClick={() => { void handleReset() }} disabled={!canReset} title="把通用提示词标准恢复为插件内置默认内容" data-dsh-po-action="reset-prompt">恢复默认</button>
          <button type="button" className="dsh-po-settings-btn is-primary" onClick={() => { void handleSave() }} disabled={!canSave} aria-busy={saving ? 'true' : 'false'} data-dsh-po-action="save-prompt">{saving ? '保存中…' : '保存'}</button>
        </div>
        {feedback !== null ? <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={`dsh-po-settings-feedback is-${feedback.tone}`} data-dsh-po-feedback={feedback.tone}>{feedback.text}</p> : null}
      </div>
    </div>
  )
}
