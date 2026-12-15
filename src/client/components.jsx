import { createElement as h, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { isComposerUndoContext, isUndoOptimizationShortcut } from './undo-shortcut.js'
import {
  DEFAULT_NOTICE_DURATION_MS, DEFAULT_PROMPT_GROUPS, DEFAULT_SYSTEM_PROMPT,
  MAX_GROUP_DESCRIPTION_CHARS, MAX_GROUP_LABEL_CHARS, MAX_GROUP_PROMPT_CHARS, MAX_PROMPT_GROUPS,
  MAX_SYSTEM_PROMPT_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL, getBuiltinPromptGroups, isSmartGroupId,
  normalizeNoticeDurationMs, normalizeSystemPrompt, parsePromptGroups, resolveSelectedGroup, resolveStoredSystemPrompt,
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

function CheckIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7" />
    </svg>
  )
}

function AlertIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 7.5v5.5" />
      <circle cx="12" cy="16.7" r="0.9" fill="currentColor" stroke="none" />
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

function CloseIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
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

/** Compact toolbar: group selector and icon-only manual action; automatic mode lives only in plugin config. */
export function PromptOptimizeToolbar({ controller, form, sessionId, useInput, inputActions }) {
  const input = useInput((value) => value)
  const config = useFormSnapshot(form)
  const state = useOptimizerState(controller, sessionId)
  const [pendingGroup, setPendingGroup] = useState(null)
  const [settingError, setSettingError] = useState('')
  const draftRef = useRef('')
  const draft = typeof input?.draft === 'string' ? input.draft : ''
  draftRef.current = draft
  const phase = input?.phase ?? 'plain'
  const ready = config.status === 'ready' && config.value !== undefined && typeof inputActions?.setDraft === 'function'
  const writable = config.status === 'ready' && config.writable === true
  const loading = state.status === 'loading'
  const groups = parsePromptGroups(config.status === 'ready' ? config.value?.groupsJson : undefined)
  const configuredGroupId = config.status === 'ready' && typeof config.value?.selectedGroupId === 'string' && config.value.selectedGroupId !== '' ? config.value.selectedGroupId : SMART_GROUP_ID
  const selectedGroup = resolveSelectedGroup(groups, configuredGroupId)
  const smartSelected = isSmartGroupId(selectedGroup.id)
  const displayedGroupId = pendingGroup ?? selectedGroup.id
  const hasReferences = (input?.occurrences?.length ?? 0) > 0
  const isCommand = draft.trimStart().startsWith('/')
  const empty = draft.trim() === ''
  // A finished optimization stays locked while its result is still in the editor.
  const optimizedUnchanged = (state.status === 'success' || state.status === 'auto-sent')
    && typeof state.optimized === 'string' && draft === state.optimized
  const canOptimize = ready && !loading && !optimizedUnchanged && !empty && phase === 'plain' && !hasReferences && !isCommand
  const canUndo = state.status === 'success' && state.changed === true && phase === 'plain' && draft === state.optimized
  let reason = ''
  if (!ready) reason = '配置未就绪'
  else if (loading) reason = '优化中'
  else if (optimizedUnchanged) reason = '已优化，修改内容后可再次优化'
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
      setSettingError(typeof error?.message === 'string' ? error.message : '分组保存失败')
    } finally {
      setPendingGroup(null)
    }
  }, [controller, pendingGroup, selectedGroup.id])

  const manualTitle = canOptimize ? '优化提示词' : `优化提示词（${reason}）`
  return (
    <div className="dsh-po-toolbar" data-dsh-prompt-optimizer="toolbar">
      <select
        className="dsh-po-group"
        value={displayedGroupId}
        onChange={(event) => { void handleGroup(event) }}
        disabled={!ready || !writable || loading || pendingGroup !== null}
        title={smartSelected ? `提示词分组：${SMART_GROUP_LABEL}（根据草稿自动选择最合适的提示词）` : `提示词分组：${selectedGroup.label}`}
        aria-label="提示词分组"
        data-dsh-po-action="group"
      >
        <option value={SMART_GROUP_ID}>{SMART_GROUP_LABEL}</option>
        {groups.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}
      </select>
      <button
        type="button"
        className="dsh-po-action"
        onClick={handleManual}
        disabled={!canOptimize}
        title={manualTitle}
        aria-label="优化提示词"
        aria-busy={loading ? 'true' : 'false'}
        data-dsh-po-action="manual"
      >
        {loading ? <Spinner /> : <SparklesIcon />}
      </button>
      {settingError !== '' ? <span className="dsh-po-toolbar-error" role="alert" title={settingError} aria-label={settingError}>!</span> : null}
    </div>
  )
}

/** Slim, auto-dismissing status line above the composer. The refilled draft or sent bubble is the result view. */
export function PromptOptimizeDock({ controller, form, sessionId, useInput, inputActions }) {
  const input = useInput((value) => value)
  const config = useFormSnapshot(form)
  const state = useOptimizerState(controller, sessionId)
  const [actionError, setActionError] = useState('')
  const draftRef = useRef('')
  const actionsRef = useRef(inputActions)
  const draft = typeof input?.draft === 'string' ? input.draft : ''
  const phase = input?.phase ?? 'plain'
  draftRef.current = draft
  actionsRef.current = inputActions
  const noticeDurationMs = normalizeNoticeDurationMs(config.status === 'ready' ? config.value?.noticeDurationMs : DEFAULT_NOTICE_DURATION_MS)
  useEffect(() => { setActionError('') }, [state.status, state.optimized, state.original, sessionId])

  // Operation notices disappear after the configured delay; loading stays until settled or cancelled.
  const noticeStatus = state.status
  const noticeHidden = state.noticeHidden === true
  useEffect(() => {
    if (noticeHidden) return undefined
    if (noticeStatus !== 'success' && noticeStatus !== 'error' && noticeStatus !== 'undone' && noticeStatus !== 'auto-sent') return undefined
    if (noticeDurationMs <= 0) return undefined
    const timer = setTimeout(() => {
      const current = controller.getSessionState(sessionId)
      if (current.status === noticeStatus && current.noticeHidden !== true) controller.dismiss(sessionId)
    }, noticeDurationMs)
    return () => clearTimeout(timer)
  }, [controller, noticeDurationMs, noticeHidden, noticeStatus, sessionId])

  const actions = useCallback(() => ({
    getDraft: () => draftRef.current,
    setDraft: (text) => actionsRef.current.setDraft(text),
  }), [])

  const handleUndo = useCallback(() => {
    setActionError('')
    if (!controller.undo(sessionId, actions())) {
      setActionError('无法撤销：内容已变化')
    }
  }, [actions, controller, sessionId])

  const handleRetry = useCallback(() => {
    setActionError('')
    void controller.retry(sessionId, actions()).catch(() => {
      setActionError('重试失败，原文未改动')
    })
  }, [actions, controller, sessionId])

  if (state.status === 'idle' || noticeHidden) return null

  if (state.status === 'loading') {
    return (
      <div className="dsh-po-dock" role="status" aria-live="polite" data-dsh-prompt-optimizer="status" data-status="loading">
        <span className="dsh-po-dock-status is-info">
          <Spinner />
          <span>{state.mode === 'auto' ? '正在自动优化…' : '正在优化…'}</span>
        </span>
        <button type="button" className="dsh-po-dock-link" onClick={() => { controller.cancel(sessionId) }} data-dsh-po-action="cancel">取消</button>
      </div>
    )
  }

  if (state.status === 'success') {
    const canUndo = state.changed === true && phase === 'plain' && draft === state.optimized
    const groupSuffix = typeof state.groupLabel === 'string' && state.groupLabel !== '' ? ` · ${state.groupLabel}` : ''
    const label = state.changed !== true ? '内容已足够清晰，未改动' : state.mode === 'auto' ? `已自动优化并回填${groupSuffix}` : `已优化并回填${groupSuffix}`
    const hint = state.sendDeferred === true ? '自动发送未完成，请检查后再次发送' : state.changed !== true ? '未对输入框做任何修改' : state.mode === 'auto' ? '检查后再次发送即可' : '可继续编辑，或撤销恢复原文'
    const undoTitle = canUndo ? '恢复为优化前的原始文本' : '输入内容已修改，无法安全撤销'
    return (
      <div className="dsh-po-dock" role="status" aria-live="polite" title={hint} data-dsh-prompt-optimizer="status" data-status="success">
        <span className="dsh-po-dock-status is-success">
          <CheckIcon size={12} />
          <span>{label}</span>
        </span>
        {state.changed === true ? (
          <button type="button" className="dsh-po-dock-link is-primary" onClick={handleUndo} disabled={!canUndo} title={undoTitle} data-dsh-po-action="undo">
            <UndoIcon size={12} />撤销优化
          </button>
        ) : null}
        {state.changed === true && !canUndo && actionError === '' ? <span className="dsh-po-dock-note">内容已编辑</span> : null}
        {actionError !== '' ? <span className="dsh-po-dock-error" role="alert">{actionError}</span> : null}
        <button type="button" className="dsh-po-icon-btn" onClick={() => { controller.dismiss(sessionId) }} title="关闭提示" aria-label="关闭提示"><CloseIcon size={12} /></button>
      </div>
    )
  }

  if (state.status === 'auto-sent') {
    const groupSuffix = typeof state.groupLabel === 'string' && state.groupLabel !== '' ? state.groupLabel : ''
    const label = state.changed === true ? (groupSuffix !== '' ? `已按「${groupSuffix}」优化并发送` : '已优化并发送') : '内容已足够清晰，已发送'
    return (
      <div className="dsh-po-dock" role="status" aria-live="polite" title="优化后的消息已提交发送" data-dsh-prompt-optimizer="status" data-status="auto-sent">
        <span className="dsh-po-dock-status is-success">
          <CheckIcon size={12} />
          <span>{label}</span>
        </span>
        <button type="button" className="dsh-po-icon-btn" onClick={() => { controller.dismiss(sessionId) }} title="关闭提示" aria-label="关闭提示"><CloseIcon size={12} /></button>
      </div>
    )
  }

  if (state.status === 'error') {
    const unchanged = /原文未改动|原文已保留|当前输入已保留|原始文本未改动/.test(state.message)
    const retryTitle = state.mode === 'auto' ? '重新优化当前输入；成功后按自动发送设置处理' : '重新优化当前输入'
    return (
      <div className="dsh-po-dock" role="alert" data-dsh-prompt-optimizer="status" data-status="error">
        <span className="dsh-po-dock-status is-error">
          <AlertIcon size={13} />
          <span>{state.message}</span>
        </span>
        {!unchanged ? <span className="dsh-po-dock-note">原文未改动</span> : null}
        {actionError !== '' ? <span className="dsh-po-dock-error">{actionError}</span> : null}
        <button type="button" className="dsh-po-dock-link" onClick={handleRetry} disabled={draft.trim() === ''} title={retryTitle} data-dsh-po-action="retry">重试</button>
        <button type="button" className="dsh-po-icon-btn" onClick={() => { controller.dismiss(sessionId) }} title="关闭提示" aria-label="关闭提示"><CloseIcon size={12} /></button>
      </div>
    )
  }

  if (state.status === 'undone') {
    return (
      <div className="dsh-po-dock" role="status" aria-live="polite" title={state.message} data-dsh-prompt-optimizer="status" data-status="undone">
        <span className="dsh-po-dock-status is-info">
          <UndoIcon size={12} />
          <span>已恢复原文</span>
        </span>
        <button type="button" className="dsh-po-icon-btn" onClick={() => { controller.dismiss(sessionId) }} title="关闭提示" aria-label="关闭提示"><CloseIcon size={12} /></button>
      </div>
    )
  }

  return null
}

function newGroupId() {
  const random = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `custom-${random}`
}

/** Manage editable prompt groups; every save writes the accepted JSON string setting. */
export function PromptGroupsManager({ controller, form, config, writable }) {
  const initialGroups = parsePromptGroups(config.value?.groupsJson ?? '')
  const initialSelectedId = typeof config.value?.selectedGroupId === 'string' && config.value.selectedGroupId !== '' ? config.value.selectedGroupId : SMART_GROUP_ID
  const initialGroup = initialGroups.find(group => group.id === initialSelectedId) ?? initialGroups.find(group => group.id === 'general') ?? initialGroups[0]
  const [editingId, setEditingId] = useState(initialGroup.id)
  const [creating, setCreating] = useState(false)
  const [label, setLabel] = useState(initialGroup.label)
  const [description, setDescription] = useState(initialGroup.description ?? '')
  const [prompt, setPrompt] = useState(initialGroup.prompt)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [localFeedback, setLocalFeedback] = useState(null)
  const groups = parsePromptGroups(config.value?.groupsJson ?? '')
  const selectedGroupId = typeof config.value?.selectedGroupId === 'string' && config.value.selectedGroupId !== '' ? config.value.selectedGroupId : SMART_GROUP_ID
  const groupsJson = config.value?.groupsJson ?? ''

  // Follow accepted Host changes when the user has no unsaved local edits.
  useEffect(() => {
    if (dirty || creating) return
    const nextGroups = parsePromptGroups(groupsJson)
    const next = nextGroups.find(group => group.id === editingId) ?? nextGroups.find(group => group.id === 'general') ?? nextGroups[0]
    if (next === undefined) return
    setEditingId(next.id)
    setLabel(next.label)
    setDescription(next.description ?? '')
    setPrompt(next.prompt)
  }, [groupsJson, editingId, creating, dirty])

  const applyGroup = (group) => {
    setEditingId(group.id)
    setLabel(group.label)
    setDescription(group.description ?? '')
    setPrompt(group.prompt)
  }

  const startCreate = useCallback(() => {
    if (busy || !writable || groups.length >= MAX_PROMPT_GROUPS) return
    setCreating(true)
    setEditingId('')
    setLabel('')
    setDescription('')
    setPrompt('')
    setDirty(false)
    setConfirmReset(false)
    setLocalFeedback(null)
  }, [busy, groups.length, writable])

  const handleSelect = useCallback((event) => {
    const id = event.target.value
    if (id === '__new__') return
    const next = groups.find(group => group.id === id) ?? groups.find(group => group.id === 'general') ?? groups[0]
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
  const duplicateLabel = !labelEmpty && groups.some(group => group.label === trimmedLabel && group.id !== editingId)
  const activeGroup = groups.find(group => group.id === editingId)
  const changedFromActive = creating || activeGroup === undefined
    || trimmedLabel !== activeGroup.label || trimmedPrompt !== activeGroup.prompt
    || trimmedDescription !== (activeGroup.description ?? '')
  const canSaveGroup = writable && !busy && !labelEmpty && !labelTooLong && !promptEmpty && !promptTooLong
    && !descriptionTooLong && !duplicateLabel && changedFromActive
  const builtinIds = new Set(DEFAULT_PROMPT_GROUPS.map(group => group.id))

  const handleSaveGroup = useCallback(async () => {
    if (!canSaveGroup || busy) return
    setBusy(true)
    setLocalFeedback(null)
    const wasCreating = creating
    const id = wasCreating ? newGroupId() : editingId
    const record = { id, label: trimmedLabel, description: trimmedDescription, prompt: trimmedPrompt }
    const nextGroups = wasCreating ? [...groups, record] : groups.map(group => group.id === id ? record : group)
    try {
      const accepted = await form.set('groupsJson', serializePromptGroups(nextGroups))
      if (!accepted) {
        setLocalFeedback({ tone: 'error', text: '保存分组失败：配置被拒绝或版本已变化，请重试。' })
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
      setPrompt(trimmedPrompt)
      setDirty(false)
      setConfirmReset(false)
      setLocalFeedback({
        tone: selected ? 'success' : 'error',
        text: selected ? (wasCreating ? `已新建分组「${trimmedLabel}」并设为当前分组。` : `已保存分组「${trimmedLabel}」。`) : '分组已保存，但设为当前分组失败，请在输入框左侧下拉框手动选择。',
      })
    } catch (error) {
      setLocalFeedback({ tone: 'error', text: `保存分组失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setBusy(false)
    }
  }, [busy, canSaveGroup, controller, creating, editingId, form, groups, trimmedDescription, trimmedLabel, trimmedPrompt])

  const handleDeleteGroup = useCallback(async () => {
    if (busy || !writable || creating || activeGroup === undefined) return
    if (groups.length <= 1) {
      setLocalFeedback({ tone: 'error', text: '至少保留一个提示词分组。' })
      return
    }
    setBusy(true)
    setLocalFeedback(null)
    const nextGroups = groups.filter(group => group.id !== editingId)
    const target = nextGroups.find(group => group.id === 'general') ?? nextGroups[0]
    try {
      const accepted = await form.set('groupsJson', serializePromptGroups(nextGroups))
      if (!accepted) {
        setLocalFeedback({ tone: 'error', text: '删除分组失败：配置被拒绝或版本已变化，请重试。' })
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
      const selectionText = smartMode ? '当前优化模式仍为「智能优化」。' : (selectionPreserved ? `当前选中的固定分组仍为「${nextGroups.find(group => group.id === selectedGroupId)?.label ?? target.label}」。` : `当前分组为「${target.label}」。`)
      setLocalFeedback({
        tone: selectionOk ? 'success' : 'error',
        text: selectionOk ? `已删除分组「${trimmedLabel}」；${selectionText}` : `已删除分组，但当前分组保存失败，请在输入框左侧下拉框手动选择。`,
      })
    } catch (error) {
      setLocalFeedback({ tone: 'error', text: `删除分组失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setBusy(false)
    }
  }, [activeGroup, busy, controller, creating, editingId, form, groups, selectedGroupId, trimmedLabel, writable])

  const handleRestoreGroups = useCallback(async () => {
    if (busy || !writable) return
    if (!confirmReset) {
      setConfirmReset(true)
      setLocalFeedback({ tone: 'info', text: '再次点击“确认恢复”将移除自定义分组，并还原内置分组提示词。' })
      return
    }
    setBusy(true)
    setLocalFeedback(null)
    const defaults = getBuiltinPromptGroups()
    try {
      const accepted = await form.set('groupsJson', serializePromptGroups(defaults))
      if (!accepted) {
        setLocalFeedback({ tone: 'error', text: '恢复内置分组失败：配置被拒绝或版本已变化，请重试。' })
        return
      }
      let selectionOk = true
      try { await controller.setGroup(SMART_GROUP_ID) } catch { selectionOk = false }
      const general = defaults.find(group => group.id === 'general') ?? defaults[0]
      applyGroup(general)
      setCreating(false)
      setDirty(false)
      setConfirmReset(false)
      setLocalFeedback({
        tone: selectionOk ? 'success' : 'error',
        text: selectionOk ? '已恢复内置分组，当前优化模式恢复为「智能优化」（自动选择分组），编辑区显示「日常问答」。' : '内置分组已恢复，但当前分组保存失败，请在输入框左侧下拉框手动选择。',
      })
    } catch (error) {
      setLocalFeedback({ tone: 'error', text: `恢复内置分组失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setBusy(false)
    }
  }, [busy, confirmReset, controller, form, writable])

  return (
    <div className="dsh-po-settings-card" data-dsh-po-section="prompt-groups">
      <div className="dsh-po-settings-row">
        <div className="dsh-po-settings-row-text">
          <div className="dsh-po-settings-row-title">提示词分组 <span className="dsh-po-settings-count">{groups.length} / {MAX_PROMPT_GROUPS}</span></div>
          <p>每个分组代表一种场景或能力，其提示词会追加到基础提示词后。输入框左侧默认「智能优化」：优化模型会根据原始内容自行选择合适场景；选择具体分组后，会在原始输入前明确要求使用该场景。全程只发送一次优化请求。可新建、编辑、删除分组，或恢复内置默认。当前选择：{isSmartGroupId(selectedGroupId) ? '智能优化（由优化模型按内容判断）' : `指定「${groups.find(group => group.id === selectedGroupId)?.label ?? selectedGroupId}」场景`}。</p>
        </div>
        <button type="button" className="dsh-po-settings-btn" onClick={startCreate} disabled={!writable || busy || groups.length >= MAX_PROMPT_GROUPS} data-dsh-po-action="new-group">＋ 新建分组</button>
      </div>
      <label className="dsh-po-settings-label" htmlFor="dsh-po-group-manager">
        <span>编辑分组</span>
      </label>
      <select id="dsh-po-group-manager" className="dsh-po-settings-select" value={creating ? '__new__' : editingId} onChange={handleSelect} disabled={busy || !writable}>
        {creating ? <option value="__new__">新分组（未保存）</option> : null}
        {groups.map(group => <option key={group.id} value={group.id}>{group.label}{group.id === selectedGroupId ? '（当前）' : ''}{builtinIds.has(group.id) ? '' : ' · 自定义'}</option>)}
      </select>
      <div className="dsh-po-settings-grid">
        <div className="dsh-po-settings-field">
          <label className="dsh-po-settings-label" htmlFor="dsh-po-group-label"><span>分组名称</span><span className="dsh-po-settings-count">{label.length} / {MAX_GROUP_LABEL_CHARS}</span></label>
          <input id="dsh-po-group-label" className="dsh-po-settings-input" value={label} onChange={markEdited(setLabel)} disabled={busy || !writable} placeholder="例如：学术写作" aria-invalid={labelTooLong || duplicateLabel ? 'true' : 'false'} data-dsh-po-field="groupLabel" />
        </div>
        <div className="dsh-po-settings-field">
          <label className="dsh-po-settings-label" htmlFor="dsh-po-group-description"><span>说明（可选）</span><span className="dsh-po-settings-count">{description.length} / {MAX_GROUP_DESCRIPTION_CHARS}</span></label>
          <input id="dsh-po-group-description" className="dsh-po-settings-input" value={description} onChange={markEdited(setDescription)} disabled={busy || !writable} placeholder="这个分组适合什么场景" aria-invalid={descriptionTooLong ? 'true' : 'false'} data-dsh-po-field="groupDescription" />
        </div>
      </div>
      <label className="dsh-po-settings-label" htmlFor="dsh-po-group-prompt"><span>分组提示词</span><span className="dsh-po-settings-count">{prompt.length} / {MAX_GROUP_PROMPT_CHARS}</span></label>
      <textarea id="dsh-po-group-prompt" className="dsh-po-settings-textarea is-compact" value={prompt} onChange={markEdited(setPrompt)} disabled={busy || !writable} spellCheck={false} placeholder="描述该分组关注的信息、输出标准与不要过度扩写的边界" aria-invalid={promptTooLong ? 'true' : 'false'} data-dsh-po-field="groupPrompt" />
      {labelTooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">分组名称不能超过 {MAX_GROUP_LABEL_CHARS} 个字符。</p> : null}
      {duplicateLabel ? <p role="alert" className="dsh-po-settings-feedback is-error">已有同名分组，请换一个名称。</p> : null}
      {descriptionTooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">分组说明不能超过 {MAX_GROUP_DESCRIPTION_CHARS} 个字符。</p> : null}
      {promptTooLong ? <p role="alert" className="dsh-po-settings-feedback is-error">分组提示词不能超过 {MAX_GROUP_PROMPT_CHARS} 个字符。</p> : null}
      {!creating && groups.length <= 1 ? <p className="dsh-po-settings-placeholder">至少保留一个分组。</p> : null}
      <div className="dsh-po-settings-actions">
        <span className="dsh-po-settings-dirty">{creating ? '正在新建分组（未保存）' : changedFromActive ? '有未保存的分组更改' : '分组已同步'}</span>
        <div className="dsh-po-settings-buttons">
          {creating ? (
            <button type="button" className="dsh-po-settings-btn" onClick={() => { const fallback = groups.find(group => group.id === editingId) ?? groups.find(group => group.id === 'general') ?? groups[0]; if (fallback) { applyGroup(fallback); setCreating(false); setDirty(false); setLocalFeedback(null) } }} disabled={busy} data-dsh-po-action="cancel-new-group">取消新建</button>
          ) : (
            <button type="button" className="dsh-po-settings-btn is-danger" onClick={() => { void handleDeleteGroup() }} disabled={!writable || busy || groups.length <= 1} data-dsh-po-action="delete-group">删除分组</button>
          )}
          <button type="button" className={`dsh-po-settings-btn${confirmReset ? ' is-danger' : ''}`} onClick={() => { void handleRestoreGroups() }} disabled={!writable || busy} data-dsh-po-action="restore-groups">{confirmReset ? '确认恢复内置' : '恢复内置分组'}</button>
          <button type="button" className="dsh-po-settings-btn is-primary" onClick={() => { void handleSaveGroup() }} disabled={!canSaveGroup} aria-busy={busy ? 'true' : 'false'} data-dsh-po-action="save-group">{busy ? '保存中…' : creating ? '创建分组' : '保存分组'}</button>
        </div>
        {localFeedback !== null ? <p role={localFeedback.tone === 'error' ? 'alert' : 'status'} className={`dsh-po-settings-feedback is-${localFeedback.tone}`} data-dsh-po-group-feedback={localFeedback.tone}>{localFeedback.text}</p> : null}
      </div>
    </div>
  )
}

/** Plugins-page form: model behaviour, notice lifetime, grouped prompts, and shared standard. */
export function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot(form)
  const ready = config.status === 'ready' && config.value !== undefined
  const acceptedPrompt = ready ? resolveStoredSystemPrompt(config.value.systemPrompt) : DEFAULT_SYSTEM_PROMPT
  const acceptedAuto = ready && config.value.optimizeBeforeSend === true
  const acceptedNotice = normalizeNoticeDurationMs(config.value?.noticeDurationMs ?? DEFAULT_NOTICE_DURATION_MS)
  const writable = ready && config.writable === true
  const [draft, setDraft] = useState(acceptedPrompt)
  const [dirtyState, setDirtyState] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pendingAuto, setPendingAuto] = useState(false)
  const [pendingSetting, setPendingSetting] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const acceptedRef = useRef(acceptedPrompt)

  useEffect(() => {
    const changed = acceptedRef.current !== acceptedPrompt
    acceptedRef.current = acceptedPrompt
    if (changed && !dirtyState) setDraft(acceptedPrompt)
  }, [acceptedPrompt, dirtyState])

  const normalized = normalizeSystemPrompt(draft)
  const invalid = normalized === ''
  const tooLong = normalized.length > MAX_SYSTEM_PROMPT_CHARS
  const changed = normalized !== acceptedPrompt
  const canSave = writable && !saving && !invalid && !tooLong && changed
  const canReset = writable && !saving && (acceptedPrompt !== DEFAULT_SYSTEM_PROMPT || normalized !== DEFAULT_SYSTEM_PROMPT)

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
    try {
      const accepted = await form.set('systemPrompt', normalized)
      if (!accepted) {
        setFeedback({ tone: 'error', text: '保存失败：配置被拒绝或版本已变化，请检查草稿后重试。' })
        return
      }
      setDraft(normalized)
      setDirtyState(false)
      acceptedRef.current = normalized
      setFeedback({ tone: 'success', text: '已保存通用标准，后续优化将使用新配置。' })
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
      const accepted = await form.set('systemPrompt', DEFAULT_SYSTEM_PROMPT)
      if (!accepted) {
        setFeedback({ tone: 'error', text: '恢复默认失败：配置被拒绝或版本已变化，请重试。' })
        return
      }
      setDraft(DEFAULT_SYSTEM_PROMPT)
      setDirtyState(false)
      acceptedRef.current = DEFAULT_SYSTEM_PROMPT
      setFeedback({ tone: 'success', text: '已恢复默认通用标准。' })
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
      setFeedback({ tone: 'success', text: acceptedAuto ? '已关闭发送前优化：发送消息前不再自动优化。' : '已开启发送前优化：发送前会自动优化并直接发送优化后的消息；手动优化仍只回填。' })
    } catch (error) {
      setFeedback({ tone: 'error', text: typeof error?.message === 'string' ? error.message : '发送前优化开关保存失败。' })
    } finally {
      setPendingAuto(false)
    }
  }, [acceptedAuto, controller, pendingAuto, writable])

  const commitSetting = useCallback(async (field, value, successText) => {
    if (!writable || pendingSetting !== null) return
    setPendingSetting(field)
    setFeedback(null)
    try {
      const accepted = await form.set(field, value)
      if (!accepted) {
        setFeedback({ tone: 'error', text: '设置保存失败：配置被拒绝或版本已变化，请重试。' })
        return
      }
      setFeedback({ tone: 'success', text: successText })
    } catch (error) {
      setFeedback({ tone: 'error', text: `设置保存失败：${typeof error?.message === 'string' ? error.message : '请检查与 DSH Host 的连接。'}` })
    } finally {
      setPendingSetting(null)
    }
  }, [form, pendingSetting, writable])

  const noticeOptions = [3000, 5000, 10000, 20000, 30000, 60000, 0]
  if (!noticeOptions.includes(acceptedNotice)) noticeOptions.splice(noticeOptions.length - 1, 0, acceptedNotice)
  const noticeLabel = (ms) => ms === 0 ? '不自动消失' : `${Math.round(ms / 1000)} 秒`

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
        <p>目标是让 AI 更准确地理解需求，而不是把提示词写得更长。优化默认只补必要信息，不编造事实、不过度扩写；只有点击“保存”后相应设置才会生效。</p>
      </div>
      <div className="dsh-po-settings-card" data-dsh-po-section="behavior">
        <div className="dsh-po-settings-row">
          <div className="dsh-po-settings-row-text">
            <div className="dsh-po-settings-row-title">发送前优化</div>
            <p>{acceptedAuto ? '已开启：发送消息前自动优化提示词，并直接发送优化后的消息。手动点击优化图标仍只回填、不自动发送。' : '已关闭：发送前不会自动优化，只有点击输入框的优化图标时才会优化并回填。'}</p>
          </div>
          <button type="button" role="switch" aria-checked={acceptedAuto} aria-label="发送前优化" className={`dsh-po-auto dsh-po-settings-switch${acceptedAuto ? ' is-on' : ''}`} onClick={() => { void handleAuto() }} disabled={!writable || pendingAuto} data-dsh-po-action="settings-auto">
            <span className="dsh-po-auto-track" aria-hidden="true"><span className="dsh-po-auto-thumb" /></span>
            <span>{pendingAuto ? '保存中…' : acceptedAuto ? '已开启' : '已关闭'}</span>
          </button>
        </div>
        <div className="dsh-po-settings-row">
          <div className="dsh-po-settings-row-text">
            <div className="dsh-po-settings-row-title">操作提示自动消失</div>
            <p>优化成功、失败和撤销等提示默认停留约 10 秒后自动关闭；加载中的提示不会提前消失。选择“不自动消失”则需手动关闭。</p>
          </div>
          <select className="dsh-po-settings-select is-inline" value={acceptedNotice} onChange={(event) => { const ms = Number(event.target.value); void commitSetting('noticeDurationMs', ms, ms === 0 ? '操作提示将保持到手动关闭。' : `操作提示将在约 ${Math.round(ms / 1000)} 秒后自动消失。`) }} disabled={!writable || pendingSetting !== null} aria-label="操作提示自动消失时间" data-dsh-po-setting="noticeDurationMs">
            {noticeOptions.map(ms => <option key={ms} value={ms}>{noticeLabel(ms)}</option>)}
          </select>
        </div>
      </div>
      <PromptGroupsManager controller={controller} form={form} config={config} writable={writable} />
      <div className="dsh-po-settings-card" data-dsh-po-section="standard">
        <label className="dsh-po-settings-label" htmlFor="dsh-po-system-prompt">
          <span>通用提示词标准（所有分组共用）</span>
          <span className="dsh-po-settings-count">{draft.length} / {MAX_SYSTEM_PROMPT_CHARS}</span>
        </label>
        <p>这是所有场景共用的基础提示词，规定角色边界、改写原则、篇幅与输出要求。实际请求会把基础提示词、全部场景能力以及原始输入前的场景选择说明合并到一次优化调用；不再追加补充力度。</p>
        <textarea id="dsh-po-system-prompt" className="dsh-po-settings-textarea" value={draft} onChange={handleDraft} disabled={!writable || saving} spellCheck={false} aria-invalid={invalid || tooLong ? 'true' : 'false'} aria-describedby="dsh-po-system-prompt-help" data-dsh-po-field="systemPrompt" />
        <p id="dsh-po-system-prompt-help">修改不会影响各分组已保存的提示词；保存后仅用于后续新请求。不要删除“只输出优化后的提示词正文”等输出约束，除非你确实想改变输出行为。</p>
        {invalid ? <p role="alert" className="dsh-po-settings-feedback is-error">通用提示词标准不能为空；可以填写自己的规则，或点击“恢复默认”。</p> : null}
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