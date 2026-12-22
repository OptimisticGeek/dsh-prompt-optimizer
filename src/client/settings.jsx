/**
 * Prompt optimizer settings: a native-looking DSH plugin form.
 *
 * Everyday controls come first. Four low-frequency editors are disclosed on
 * demand, while every change is staged in one draft and written by the single
 * footer Save, following DSH's built-in plugin pages and SettingsForm.
 */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { buildSmartPromptPreview, parseReadablePrompt } from './smart-prompt-preview.js'
import {
  DEFAULT_EXPERT_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  MAX_EXPERT_PROMPT_CHARS, MAX_GROUP_DESCRIPTION_CHARS, MAX_GROUP_LABEL_CHARS, MAX_GROUP_PROMPT_CHARS,
  MAX_GROUP_TRIGGERS_CHARS, MAX_PROMPT_GROUPS, MAX_SYSTEM_PROMPT_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL,
  isGroupEnabled, normalizeExpertPrompt, normalizeSystemPrompt, resolveGroupSelection,
  copyIterationProfile, createCustomIterationProfile, getDefaultIterationProfiles, maxIterationCalls,
  RECOMMENDED_ITERATION_PROFILE_ID, serializeIterationProfiles, validateIterationProfiles,
} from './prompt-assets.js'
import { checkSettingsDraft, conditionLength, conditionLines, createSettingsDraft } from './settings-draft.js'

const BUILTIN_IDS = new Set(DEFAULT_PROMPT_GROUPS.map(group => group.id))
const DEFAULT_SYSTEM_TEXT = normalizeSystemPrompt(DEFAULT_SMART_PROMPT)
const DEFAULT_EXPERT_TEXT = normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT)
const SYSTEM_HELP = '用于所有场景的基础要求，只影响之后的优化。请保留 {{scenes}}，插件会在那里填入各场景的规则；清空或改回内置内容并保存，可恢复默认。'
const EXPERT_HELP = '在这里定义「提示词专家」会话的身份、工作方式和输出习惯。只影响该模式的后续请求；清空或改回内置内容并保存，可恢复默认。'

function newGroupId() {
  const random = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `custom-${random}`
}

function useFormSnapshot(form) {
  const subscribe = useCallback((listener) => form.subscribe(listener), [form])
  const getSnapshot = useCallback(() => form.getSnapshot(), [form])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function ChevronIcon({ open }) {
  return (
    <svg className={`dsh-po-chevron${open ? ' is-open' : ''}`} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

/** Readable rendering of the saved prompt; wording is identical to the raw text. */
function ReadablePromptBlock({ block, inQuote = false }) {
  if (block.type === 'heading') {
    if (inQuote) return <p className="dsh-po-readable-heading is-quoted">{block.text}</p>
    if (block.level === 2) return <h5 className="dsh-po-readable-heading">{block.text}</h5>
    return <h6 className={`dsh-po-readable-heading${block.level === 3 ? ' is-scene' : ' is-nested'}`}>{block.text}</h6>
  }
  if (block.type === 'quote') {
    return <blockquote className="dsh-po-readable-quote">{block.blocks.map((child, index) => <ReadablePromptBlock key={index} block={child} inQuote />)}</blockquote>
  }
  if (block.type === 'list') {
    const items = block.items.map((item, index) => <li key={index}>{item}</li>)
    return block.ordered
      ? <ol className="dsh-po-readable-list is-ordered">{items}</ol>
      : <ul className="dsh-po-readable-list">{items}</ul>
  }
  return <p className={`dsh-po-readable-p${block.text === '触发条件：' || block.text === '侧重点：' ? ' is-label' : ''}`}>{block.text}</p>
}

function ReadablePrompt({ text }) {
  const blocks = useMemo(() => parseReadablePrompt(text), [text])
  return <div className="dsh-po-readable">{blocks.map((block, index) => <ReadablePromptBlock key={index} block={block} />)}</div>
}

/** One advanced row: plain title and hint, a neutral state tag and a rotating chevron. */
function Disclosure({ section, title, hint, tag, tagTone = 'neutral', open, onToggle, action, children }) {
  const titleId = `dsh-po-${section}-title`
  const panelId = `dsh-po-${section}-panel`
  return (
    <div className={`dsh-po-disclosure${open ? ' is-open' : ''}`} data-dsh-po-section={section}>
      <button
        type="button"
        className="dsh-po-disclosure-head"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={onToggle}
        data-dsh-po-action={action}
      >
        <span className="dsh-po-disclosure-copy">
          <span className="dsh-po-disclosure-title" id={titleId} role="heading" aria-level={4}>{title}</span>
          <span className="dsh-po-disclosure-hint">{hint}</span>
        </span>
        <span className="dsh-po-disclosure-meta">
          {tag === null ? null : <span className={`dsh-po-tag is-${tagTone}`}>{tag}</span>}
          <ChevronIcon open={open} />
        </span>
      </button>
      {open ? (
        <div id={panelId} className="dsh-po-disclosure-panel" role="region" aria-labelledby={titleId}>
          {children}
        </div>
      ) : null}
    </div>
  )
}

function PromptEditor({ id, value, help, count, max, error, tooLong, locked, onChange, field }) {
  const helpId = `${id}-help`
  const errorId = `${id}-error`
  const describedBy = [helpId, tooLong ? errorId : ''].filter(Boolean).join(' ')
  return (
    <div className="dsh-po-editor">
      <textarea
        id={id}
        className="dsh-po-textarea is-rule"
        value={value}
        onChange={onChange}
        disabled={locked}
        spellCheck={false}
        aria-invalid={tooLong ? 'true' : 'false'}
        aria-describedby={describedBy}
        data-dsh-po-field={field}
      />
      <div className="dsh-po-editor-meta">
        <p id={helpId} className="dsh-po-hint">{help}</p>
        <span className="dsh-po-count" aria-label={`已输入 ${count} 个字符，最多 ${max} 个`}>{count} / {max}</span>
      </div>
      {tooLong ? <p id={errorId} role="alert" className="dsh-po-error">{error}</p> : null}
    </div>
  )
}

function ScenesPanel({
  groups, editingId, newSceneId, touched, errors, locked,
  onEdit, onCloseEditor, onCancelNew, onNew, onDelete, onPatch, onBlurField, onToggleEnabled,
}) {
  const editingGroup = groups.find(group => group.id === editingId)
  const creating = newSceneId !== null && editingId === newSceneId
  const shown = (group, field) => {
    const message = errors[group.id]?.[field]
    if (message === undefined) return null
    // A brand-new blank scene stays calm until any of its fields was typed in or blurred.
    const started = Object.keys(touched[group.id] ?? {}).length > 0
    if (group.id === newSceneId && String(group[field] ?? '') === '' && !started) return null
    return message
  }
  const invalidField = (group, field) => shown(group, field) !== null
  const countTriggers = conditionLength(conditionLines(editingGroup?.triggersText))
  return (
    <div className="dsh-po-scenes">
      <div className="dsh-po-scenes-intro">
        <p className="dsh-po-hint">每个场景是一套专门的改写要求，点击即可编辑；「智能场景」会按适用请求自动挑选已启用的场景。停用后不会注入「智能场景」，也不会出现在场景下拉选项中，配置仍会保留，可随时重新启用。最多可保留 {MAX_PROMPT_GROUPS} 个场景。</p>
        <button type="button" className="dsh-po-btn is-outline is-small" onClick={onNew} disabled={locked || groups.length >= MAX_PROMPT_GROUPS} data-dsh-po-action="new-group">
          <PlusIcon />新建场景
        </button>
      </div>
      <ul className="dsh-po-scene-list" aria-label="场景列表，点击可编辑">
        {groups.map(group => {
          const isEditing = editingId === group.id
          const enabled = isGroupEnabled(group)
          const displayLabel = group.label.trim() || '新场景（未完成）'
          return (
            <li key={group.id} className={`dsh-po-scene-entry${isEditing ? ' is-editing' : ''}${enabled ? '' : ' is-disabled'}`}>
              <button
                type="button"
                className="dsh-po-scene-row"
                onClick={() => { onEdit(group.id) }}
                disabled={locked}
                aria-expanded={isEditing}
                aria-controls={isEditing ? 'dsh-po-scene-editor' : undefined}
                data-dsh-po-action="edit-group"
                data-dsh-po-group={group.id}
              >
                <span className="dsh-po-scene-copy">
                  <span className="dsh-po-scene-label">
                    <strong>{displayLabel}</strong>
                    {group.id === newSceneId ? <span className="dsh-po-tag is-info">未保存</span> : null}
                  </span>
                  <span className="dsh-po-scene-desc">{group.description.trim() || '暂无简介'}</span>
                </span>
                <ChevronIcon open={isEditing} />
              </button>
              <div className="dsh-po-scene-toggle">
                <span className={`dsh-po-scene-state${enabled ? ' is-on' : ''}`} aria-hidden="true">{enabled ? '已启用' : '已停用'}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`启用场景：${displayLabel}`}
                  title={enabled ? '已启用，点击停用' : '已停用，点击启用'}
                  className="dsh-po-switch dsh-po-scene-switch"
                  onClick={() => { onToggleEnabled(group.id) }}
                  disabled={locked}
                  data-dsh-po-action="toggle-group"
                  data-dsh-po-field="groupEnabled"
                  data-dsh-po-group={group.id}
                >
                  <span className="dsh-po-switch-thumb" aria-hidden="true" />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {editingGroup !== undefined ? (
        <div id="dsh-po-scene-editor" className="dsh-po-scene-editor">
          <div className="dsh-po-scene-editor-head">
            <div className="dsh-po-scene-editor-title">
              <h5>{creating ? '新建场景' : '编辑场景'}</h5>
              <span className={`dsh-po-tag ${BUILTIN_IDS.has(editingGroup.id) ? 'is-neutral' : 'is-quiet'}`}>{BUILTIN_IDS.has(editingGroup.id) ? '内置场景' : '自定义场景'}</span>
            </div>
            <button
              type="button"
              className="dsh-po-btn is-text is-small"
              onClick={creating ? onCancelNew : onCloseEditor}
              disabled={locked}
              data-dsh-po-action={creating ? 'cancel-new-group' : 'close-group'}
            >{creating ? '取消新建' : '收起编辑'}</button>
          </div>
          <div className="dsh-po-form-grid">
            <div className="dsh-po-field">
              <div className="dsh-po-label-row">
                <label className="dsh-po-label" htmlFor="dsh-po-group-label">场景名称</label>
                <span className="dsh-po-count">{editingGroup.label.length} / {MAX_GROUP_LABEL_CHARS}</span>
              </div>
              <input
                id="dsh-po-group-label"
                className="dsh-po-input"
                value={editingGroup.label}
                onChange={event => { onPatch(editingGroup.id, { label: event.target.value }, 'label') }}
                onBlur={() => { onBlurField(editingGroup.id, 'label') }}
                disabled={locked}
                placeholder="例如：学术写作"
                autoComplete="off"
                aria-invalid={invalidField(editingGroup, 'label') ? 'true' : 'false'}
                aria-describedby={shown(editingGroup, 'label') === null ? undefined : 'dsh-po-group-label-error'}
                data-dsh-po-field="groupLabel"
              />
              {shown(editingGroup, 'label') === null ? null : <p id="dsh-po-group-label-error" role="alert" className="dsh-po-error">{shown(editingGroup, 'label')}</p>}
            </div>
            <div className="dsh-po-field">
              <div className="dsh-po-label-row">
                <label className="dsh-po-label" htmlFor="dsh-po-group-description">一句话简介 <span className="dsh-po-optional">可选</span></label>
                <span className="dsh-po-count">{editingGroup.description.length} / {MAX_GROUP_DESCRIPTION_CHARS}</span>
              </div>
              <input
                id="dsh-po-group-description"
                className="dsh-po-input"
                value={editingGroup.description}
                onChange={event => { onPatch(editingGroup.id, { description: event.target.value }, 'description') }}
                onBlur={() => { onBlurField(editingGroup.id, 'description') }}
                disabled={locked}
                placeholder="用一句话说明它适合什么任务"
                autoComplete="off"
                aria-invalid={invalidField(editingGroup, 'description') ? 'true' : 'false'}
                aria-describedby={shown(editingGroup, 'description') === null ? undefined : 'dsh-po-group-description-error'}
                data-dsh-po-field="groupDescription"
              />
              {shown(editingGroup, 'description') === null ? null : <p id="dsh-po-group-description-error" role="alert" className="dsh-po-error">{shown(editingGroup, 'description')}</p>}
            </div>
          </div>
          <div className="dsh-po-field">
            <div className="dsh-po-label-row">
              <label className="dsh-po-label" htmlFor="dsh-po-group-triggers">适用请求 <span className="dsh-po-optional">每行一条</span></label>
              <span className="dsh-po-count">{countTriggers} / {MAX_GROUP_TRIGGERS_CHARS}</span>
            </div>
            <textarea
              id="dsh-po-group-triggers"
              className="dsh-po-textarea is-triggers"
              value={editingGroup.triggersText}
              onChange={event => { onPatch(editingGroup.id, { triggersText: event.target.value }, 'triggers') }}
              onBlur={() => { onBlurField(editingGroup.id, 'triggers') }}
              disabled={locked}
              rows={3}
              placeholder={'用户会提出什么请求，或想要什么成品？\n例如：总结会议纪要、写周报'}
              aria-invalid={invalidField(editingGroup, 'triggers') ? 'true' : 'false'}
              aria-describedby={shown(editingGroup, 'triggers') === null ? 'dsh-po-group-triggers-hint' : 'dsh-po-group-triggers-hint dsh-po-group-triggers-error'}
              data-dsh-po-field="groupTriggers"
            />
            <p id="dsh-po-group-triggers-hint" className="dsh-po-hint">「智能场景」会看这些线索决定是否选用本场景，满足其中一条就会考虑。</p>
            {shown(editingGroup, 'triggers') === null ? null : <p id="dsh-po-group-triggers-error" role="alert" className="dsh-po-error">{shown(editingGroup, 'triggers')}</p>}
          </div>
          <div className="dsh-po-field">
            <div className="dsh-po-label-row">
              <label className="dsh-po-label" htmlFor="dsh-po-group-prompt">场景改写要求</label>
              <span className="dsh-po-count">{editingGroup.prompt.length} / {MAX_GROUP_PROMPT_CHARS}</span>
            </div>
            <textarea
              id="dsh-po-group-prompt"
              className="dsh-po-textarea is-scene"
              value={editingGroup.prompt}
              onChange={event => { onPatch(editingGroup.id, { prompt: event.target.value }, 'prompt') }}
              onBlur={() => { onBlurField(editingGroup.id, 'prompt') }}
              disabled={locked}
              spellCheck={false}
              placeholder="选用这个场景时，要额外关注什么、输出成什么样、哪些不要改？"
              aria-invalid={invalidField(editingGroup, 'prompt') ? 'true' : 'false'}
              aria-describedby={shown(editingGroup, 'prompt') === null ? 'dsh-po-group-prompt-hint' : 'dsh-po-group-prompt-hint dsh-po-group-prompt-error'}
              data-dsh-po-field="groupPrompt"
            />
            <p id="dsh-po-group-prompt-hint" className="dsh-po-hint">只在选用这个场景时生效，用来补充上面的通用改写规则。</p>
            {shown(editingGroup, 'prompt') === null ? null : <p id="dsh-po-group-prompt-error" role="alert" className="dsh-po-error">{shown(editingGroup, 'prompt')}</p>}
          </div>
          <div className="dsh-po-scene-editor-footer">
            {creating ? (
              <button type="button" className="dsh-po-btn is-outline is-small" onClick={onCancelNew} disabled={locked} data-dsh-po-action="cancel-new-group">取消新建</button>
            ) : (
              <button type="button" className="dsh-po-btn is-danger is-small" onClick={() => { onDelete(editingGroup.id) }} disabled={locked || groups.length <= 1} data-dsh-po-action="delete-group">删除场景</button>
            )}
            <span className="dsh-po-hint">{groups.length <= 1 ? '至少保留一个场景。' : creating ? '填写后点页面底部的「保存」创建。' : '修改后点页面底部的「保存」生效。'}</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function PreviewPanel({ smartPreview, previewView, onView }) {
  return (
    <div className="dsh-po-preview">
      <div className="dsh-po-preview-bar">
        <div className="dsh-po-preview-facts">
          <strong className="dsh-po-preview-total" data-dsh-po-preview-total="">共 {smartPreview.total} 字符</strong>
          <span className="dsh-po-hint" data-dsh-po-preview-breakdown="">通用改写规则 {smartPreview.base} 字符 + 场景部分 {smartPreview.scenes} 字符（{smartPreview.sceneCount} 个场景）</span>
        </div>
        <div className="dsh-po-segmented" role="group" aria-label="提示词展示形式">
          <button type="button" aria-pressed={previewView === 'readable'} onClick={() => { onView('readable') }} data-dsh-po-preview-view="readable">可读文本</button>
          <button type="button" aria-pressed={previewView === 'raw'} onClick={() => { onView('raw') }} data-dsh-po-preview-view="raw">原始文本</button>
        </div>
      </div>
      <p className="dsh-po-hint">仅展示「智能场景」按已保存设置合并后的提示词；保存新的修改后，这里会同步更新。</p>
      <div className="dsh-po-preview-body" role="region" aria-label="智能场景最终生效提示词" tabIndex={0} data-dsh-po-preview-mode={previewView}>
        {previewView === 'readable'
          ? <ReadablePrompt text={smartPreview.text} />
          : <pre className="dsh-po-preview-raw" data-dsh-po-preview-raw="">{smartPreview.text}</pre>}
      </div>
    </div>
  )
}

export function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot(form)
  const ready = config.status === 'ready' && config.value !== undefined
  const accepted = ready ? config.value : undefined
  const writable = ready && config.writable === true
  const acceptedKey = ready
    ? [config.revision ?? '', accepted.optimizeBeforeSend, accepted.selectedGroupId, accepted.systemPrompt, accepted.expertPrompt, accepted.groupsJson, accepted.iterationProfilesJson, accepted.iterationProfileId, accepted.autoIterateWithoutAsking].join('\u0001')
    : ''

  const [draft, setDraft] = useState(() => createSettingsDraft(accepted))
  const [saveState, setSaveState] = useState('idle')
  const [panels, setPanels] = useState({ standard: false, scenes: false, expert: false, preview: false })
  const [previewView, setPreviewView] = useState('readable')
  const [editingSceneId, setEditingSceneId] = useState(null)
  const [newSceneId, setNewSceneId] = useState(null)
  const [touched, setTouched] = useState({})
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [resetFeedback, setResetFeedback] = useState(null)
  const newSceneReturnRef = useRef(SMART_GROUP_ID)

  // A new accepted revision is the new baseline. Unsaved local drafts are dropped,
  // just as leaving a built-in plugin page drops its staged edits.
  useEffect(() => {
    if (!ready) return
    setDraft(createSettingsDraft(config.value))
    setTouched({})
  }, [acceptedKey])

  const evaluation = useMemo(() => checkSettingsDraft(accepted, draft), [acceptedKey, draft])
  const normalized = evaluation.normalized
  const systemTooLong = normalized.systemPrompt.length > MAX_SYSTEM_PROMPT_CHARS
  const expertTooLong = normalized.expertPrompt.length > MAX_EXPERT_PROMPT_CHARS
  const systemIsDefault = normalized.systemPrompt === '' || normalized.systemPrompt === DEFAULT_SYSTEM_TEXT
  const expertIsDefault = normalized.expertPrompt === '' || normalized.expertPrompt === DEFAULT_EXPERT_TEXT
  const saving = saveState === 'saving'
  const locked = !writable || saving || resetting
  const dirty = ready && evaluation.dirty
  const iterationErrors = evaluation.iterationErrors ?? []
  const canSave = writable && dirty && !evaluation.invalid && !saving && !resetting
  const canRestoreDefaults = writable && !saving && !resetting
  const enabledSceneCount = draft.groups.filter(isGroupEnabled).length
  const smartPreview = useMemo(() => buildSmartPromptPreview({
    systemPrompt: ready ? accepted.systemPrompt : '',
    groupsJson: ready ? accepted.groupsJson : '',
  }), [ready, acceptedKey])

  const markEdited = useCallback(() => {
    setSaveState(previous => previous === 'saving' ? previous : 'idle')
    setResetFeedback(null)
  }, [])

  const editPrompt = useCallback((field, value) => {
    if (locked) return
    setDraft(previous => ({ ...previous, [field]: value }))
    markEdited()
  }, [locked, markEdited])

  const handleAuto = useCallback(() => {
    if (locked) return
    setDraft(previous => ({ ...previous, auto: !previous.auto }))
    markEdited()
  }, [locked, markEdited])

  const handleIterationChoice = useCallback((event) => {
    if (locked) return
    setDraft(previous => ({ ...previous, iterationProfileId: event.target.value }))
    markEdited()
  }, [locked, markEdited])

  const handleAutoIterate = useCallback(() => {
    if (locked) return
    setDraft(previous => ({ ...previous, autoIterateWithoutAsking: !previous.autoIterateWithoutAsking }))
    markEdited()
  }, [locked, markEdited])

  const patchIterationProfile = useCallback((id, field, value) => {
    if (locked) return
    setDraft(previous => ({ ...previous, iterationProfiles: previous.iterationProfiles.map(profile => profile.id === id ? { ...profile, [field]: field === 'name' ? value : Number(value) } : profile) }))
    markEdited()
  }, [locked, markEdited])

  const handleAddIterationProfile = useCallback(() => {
    if (locked) return
    setDraft(previous => {
      const profile = createCustomIterationProfile(previous.iterationProfiles)
      return { ...previous, iterationProfiles: [...previous.iterationProfiles, profile], iterationProfileId: profile.id }
    })
    markEdited()
  }, [locked, markEdited])

  const handleDeleteIterationProfile = useCallback((id) => {
    if (locked) return
    setDraft(previous => {
      const target = previous.iterationProfiles.find(profile => profile.id === id)
      if (!target || target.builtin) return previous
      const iterationProfiles = previous.iterationProfiles.filter(profile => profile.id !== id)
      return { ...previous, iterationProfiles, iterationProfileId: previous.iterationProfileId === id ? '' : previous.iterationProfileId }
    })
    markEdited()
  }, [locked, markEdited])

  const handleResetIterationProfiles = useCallback(() => {
    if (locked) return
    setDraft(previous => ({ ...previous, iterationProfiles: getDefaultIterationProfiles(), iterationProfileId: previous.iterationProfileId.startsWith('custom-') ? '' : previous.iterationProfileId }))
    markEdited()
  }, [locked, markEdited])

  const handleSceneChoice = useCallback((event) => {
    if (locked) return
    const next = event.target.value
    if (next !== SMART_GROUP_ID && !draft.groups.some(group => group.id === next && isGroupEnabled(group))) return
    setDraft(previous => ({ ...previous, selectedGroupId: next }))
    markEdited()
  }, [draft.groups, locked, markEdited])

  const togglePanel = useCallback((key) => {
    setPanels(previous => {
      const nextOpen = !previous[key]
      if (key === 'scenes' && !nextOpen) setEditingSceneId(null)
      return { ...previous, [key]: nextOpen }
    })
  }, [])

  const handleOpenScene = useCallback((id) => {
    if (locked) return
    setEditingSceneId(previous => previous === id ? null : id)
  }, [locked])

  const handleTouchScene = useCallback((id, field) => {
    setTouched(previous => ({ ...previous, [id]: { ...(previous[id] ?? {}), [field]: true } }))
  }, [])

  const handlePatchScene = useCallback((id, patch, field) => {
    if (locked) return
    setDraft(previous => ({ ...previous, groups: previous.groups.map(group => group.id === id ? { ...group, ...patch } : group) }))
    if (field !== undefined) handleTouchScene(id, field)
    markEdited()
  }, [handleTouchScene, locked, markEdited])

  const handleToggleSceneEnabled = useCallback((id) => {
    if (locked) return
    setDraft(previous => {
      const target = previous.groups.find(group => group.id === id)
      if (target === undefined) return previous
      const groups = previous.groups.map(group => group.id === id ? { ...group, enabled: !isGroupEnabled(group) } : group)
      return { ...previous, groups, selectedGroupId: resolveGroupSelection(groups, previous.selectedGroupId) }
    })
    markEdited()
  }, [locked, markEdited])

  const handleNewScene = useCallback(() => {
    if (locked || draft.groups.length >= MAX_PROMPT_GROUPS) return
    if (newSceneId !== null && draft.groups.some(group => group.id === newSceneId)) {
      setPanels(previous => ({ ...previous, scenes: true }))
      setEditingSceneId(newSceneId)
      return
    }
    const id = newGroupId()
    newSceneReturnRef.current = draft.selectedGroupId
    setDraft(previous => ({
      ...previous,
      groups: [...previous.groups, { id, label: '', description: '', triggersText: '', prompt: '', enabled: true }],
      // Creating a scene makes it the default, matching the existing one-step create-and-select flow;
      // both changes are now saved together at the footer.
      selectedGroupId: id,
    }))
    setNewSceneId(id)
    setEditingSceneId(id)
    setTouched({})
    markEdited()
  }, [draft.groups, draft.selectedGroupId, locked, markEdited, newSceneId])

  const handleCancelNewScene = useCallback(() => {
    if (locked || newSceneId === null) return
    const id = newSceneId
    setDraft(previous => {
      const remaining = previous.groups.filter(group => group.id !== id)
      let selection = previous.selectedGroupId
      if (selection === id) {
        const preferred = newSceneReturnRef.current
        selection = resolveGroupSelection(remaining, preferred)
      }
      return { ...previous, groups: remaining, selectedGroupId: selection }
    })
    setNewSceneId(null)
    setEditingSceneId(null)
    setTouched({})
    markEdited()
  }, [locked, markEdited, newSceneId])

  const handleDeleteScene = useCallback((id) => {
    if (locked || draft.groups.length <= 1) return
    const remaining = draft.groups.filter(group => group.id !== id)
    const deletingNew = id === newSceneId
    const fallbackSelection = remaining.find(isGroupEnabled)?.id ?? SMART_GROUP_ID
    setDraft(previous => {
      let selection = previous.selectedGroupId
      if (selection === id) {
        if (deletingNew) {
          const preferred = newSceneReturnRef.current
          selection = resolveGroupSelection(remaining, preferred)
        } else {
          selection = fallbackSelection
        }
      }
      return { ...previous, groups: previous.groups.filter(group => group.id !== id), selectedGroupId: selection }
    })
    if (deletingNew) {
      setNewSceneId(null)
      setEditingSceneId(null)
    } else {
      setEditingSceneId(remaining[0]?.id ?? null)
    }
    setTouched({})
    markEdited()
  }, [draft.groups, locked, markEdited, newSceneId])

  const handleSave = useCallback(async () => {
    if (!canSave) return
    setSaveState('saving')
    setResetFeedback(null)
    try {
      let acceptedWrite = false
      if (typeof form.mutate === 'function') {
        acceptedWrite = Boolean(await form.mutate(evaluation.ops, config.revision))
      } else {
        // Small test/form doubles may only provide set(); production ConfigForm has mutate().
        acceptedWrite = true
        for (const op of evaluation.ops) {
          if (!await form.set(op.path[0], op.value)) { acceptedWrite = false; break }
        }
      }
      if (!acceptedWrite) {
        setSaveState('error')
        return
      }
      setSaveState('saved')
      setTouched({})
      setNewSceneId(null)
    } catch {
      setSaveState('error')
    }
  }, [canSave, config.revision, evaluation.ops, form])

  const openRestoreDefaults = useCallback(() => {
    if (!canRestoreDefaults) return
    setResetConfirmOpen(true)
    setResetFeedback(null)
  }, [canRestoreDefaults])

  const cancelRestoreDefaults = useCallback(() => {
    if (resetting) return
    setResetConfirmOpen(false)
    setResetFeedback(null)
  }, [resetting])

  // Reset is one explicit destructive command, not a staged field. Nothing is
  // written before confirmation; a partial failure stays visible for retry.
  const confirmRestoreDefaults = useCallback(async () => {
    if (!canRestoreDefaults || !resetConfirmOpen) return
    setResetting(true)
    setResetFeedback(null)
    let promptOk = false
    let groupsOk = false
    let expertOk = false
    let iterationOk = false
    let errorDetail = ''
    try { promptOk = Boolean(await form.set('systemPrompt', '')) } catch (error) { errorDetail = typeof error?.message === 'string' ? error.message : '' }
    try { groupsOk = Boolean(await form.set('groupsJson', '')) } catch (error) { errorDetail = typeof error?.message === 'string' ? error.message : '' }
    try { expertOk = Boolean(await form.set('expertPrompt', '')) } catch (error) { errorDetail = typeof error?.message === 'string' ? error.message : '' }
    try {
      const profilesOk = await form.set('iterationProfilesJson', '')
      const selectionOk = profilesOk && await form.set('iterationProfileId', '')
      const quietOk = selectionOk && await form.set('autoIterateWithoutAsking', false)
      iterationOk = Boolean(quietOk)
    } catch (error) { errorDetail = typeof error?.message === 'string' ? error.message : errorDetail }
    let selectionOk = true
    try { await controller.setGroup(DEFAULT_SELECTED_GROUP_ID) } catch { selectionOk = false }
    if (promptOk && groupsOk && expertOk && iterationOk && selectionOk) {
      setResetConfirmOpen(false)
      setSaveState('idle')
      setNewSceneId(null)
      setEditingSceneId(null)
      setTouched({})
      setPanels(previous => ({ ...previous, standard: false, scenes: false, expert: false }))
      setResetFeedback({ tone: 'success', text: '已恢复默认设置：提示词、场景、迭代档位与免打扰均已还原；输入框自动优化开关保持不变。' })
    } else if (promptOk && groupsOk && expertOk && iterationOk) {
      setResetConfirmOpen(false)
      setResetFeedback({ tone: 'error', text: '已有内容恢复默认，但默认场景未能切回「智能场景」，请在页面上方重新选择并保存。' })
    } else {
      const missing = [!promptOk ? '通用改写规则' : '', !expertOk ? '提示词专家角色' : '', !groupsOk ? '内置场景' : '', !iterationOk ? '迭代档位与免打扰' : ''].filter(Boolean).join('、')
      setResetFeedback({ tone: 'error', text: `恢复默认未完成：${missing}未能恢复${errorDetail ? `（${errorDetail}）` : ''}，请检查与 DSH Host 的连接后重试。` })
    }
    setResetting(false)
  }, [canRestoreDefaults, controller, form, resetConfirmOpen])

  if (config.status === 'loading') {
    return <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings"><p className="dsh-po-state" role="status">正在读取提示词优化设置…</p></div>
  }
  if (!ready) {
    return <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings"><p role="alert" className="dsh-po-state is-error">无法读取提示词优化设置，请确认插件 Host 已启用，并刷新页面后重试。</p></div>
  }

  let saveMessage = ''
  let saveTone = ''
  if (saveState === 'saving') { saveMessage = '正在保存修改…'; saveTone = '' }
  else if (saveState === 'saved') { saveMessage = '已保存'; saveTone = 'is-success' }
  else if (saveState === 'error') { saveMessage = '保存失败，修改仍保留。请检查连接后重试。'; saveTone = 'is-error' }
  else if (dirty && evaluation.invalid) {
    const waitingForNewScene = newSceneId !== null && draft.groups.some(group => group.id === newSceneId)
      && evaluation.errors[newSceneId] !== undefined
    saveMessage = waitingForNewScene ? '请补全新场景的名称和改写要求，或取消新建。' : '请先修正标出的问题，再保存。'
    saveTone = 'is-error'
  }

  const groupErrors = evaluation.errors
  return (
    <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings">
      {!writable ? <p className="dsh-po-readonly" role="status">当前配置为只读，暂时无法修改或保存。</p> : null}

      <section className="dsh-po-section" data-dsh-po-section="essentials" aria-labelledby="dsh-po-essentials-title">
        <h3 className="dsh-po-section-title" id="dsh-po-essentials-title">日常使用</h3>
        <div className="dsh-po-fields">
          <div className="dsh-po-field dsh-po-switch-field">
            <div className="dsh-po-field-copy">
              <span className="dsh-po-label" id="dsh-po-auto-label">自动优化</span>
              <p className="dsh-po-hint" id="dsh-po-auto-hint">开启后，发送消息前会先改写，再自动发送；关闭后直接发送原文。点输入框旁的 ✦ 始终可以手动优化。</p>
            </div>
            <button
              id="dsh-po-auto"
              type="button"
              role="switch"
              aria-checked={draft.auto === true}
              aria-labelledby="dsh-po-auto-label"
              aria-describedby="dsh-po-auto-hint"
              className="dsh-po-switch"
              onClick={handleAuto}
              disabled={locked}
              data-dsh-po-action="settings-auto"
            >
              <span className="dsh-po-switch-thumb" aria-hidden="true" />
            </button>
          </div>
          <div className="dsh-po-field">
            <label className="dsh-po-label" htmlFor="dsh-po-default-scene">默认场景</label>
            <select
              id="dsh-po-default-scene"
              className="dsh-po-select"
              value={draft.selectedGroupId}
              onChange={handleSceneChoice}
              disabled={locked}
              aria-describedby="dsh-po-default-scene-hint"
              data-dsh-po-field="selectedGroupId"
            >
              <option value={SMART_GROUP_ID}>{SMART_GROUP_LABEL}（推荐）</option>
              {draft.groups.filter(isGroupEnabled).map(group => <option key={group.id} value={group.id}>{group.label.trim() || '新场景（未填写名称）'}</option>)}
            </select>
            <p className="dsh-po-hint" id="dsh-po-default-scene-hint">「智能场景」会按每次要优化的内容自动选择合适的场景；也可以固定使用某一个已启用的场景。</p>
          </div>
        </div>
      </section>

      <section className="dsh-po-section" data-dsh-po-section="iteration" aria-labelledby="dsh-po-iteration-title">
        <h3 className="dsh-po-section-title" id="dsh-po-iteration-title">提示词专家迭代</h3>
        <p className="dsh-po-hint">只控制「提示词专家」会话的提示词优化与评测迭代，不影响输入框的 ✦ 单次改写。档位只设预算上限，具体测试用例仍需你确认。</p>
        <div className="dsh-po-fields">
          <div className="dsh-po-field">
            <label className="dsh-po-label" htmlFor="dsh-po-iteration-profile">全局迭代档位</label>
            <select id="dsh-po-iteration-profile" className="dsh-po-select" value={draft.iterationProfileId} onChange={handleIterationChoice} disabled={locked} data-dsh-po-field="iterationProfileId">
              <option value="">未指定（首次优化时推荐并询问）</option>
              {normalized.iterationProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}{profile.id === RECOMMENDED_ITERATION_PROFILE_ID ? '（推荐）' : ''} · 最多 {Number.isFinite(maxIterationCalls(profile)) ? maxIterationCalls(profile) : '—'} 次</option>)}
            </select>
            <p className="dsh-po-hint">每次新的优化先读取此全局设置；未指定时先请你选择并记录。运行中修改只影响下一次优化。</p>
          </div>
          <div className="dsh-po-field dsh-po-switch-field">
            <div className="dsh-po-field-copy">
              <span className="dsh-po-label" id="dsh-po-iteration-quiet-label">免打扰直接运行</span>
              <p className="dsh-po-hint" id="dsh-po-iteration-quiet-hint">默认关闭。开启后按全局档位自动改稿与评测，不再逐次询问档位和测试许可；仍须先确认目的与目标，最终成稿仍交你确认，不自动提交、发布或替换线上提示词。达到预算或停止条件即停。</p>
            </div>
            <button id="dsh-po-iteration-quiet" type="button" role="switch" aria-checked={draft.autoIterateWithoutAsking === true} aria-labelledby="dsh-po-iteration-quiet-label" aria-describedby="dsh-po-iteration-quiet-hint" className="dsh-po-switch" onClick={handleAutoIterate} disabled={locked} data-dsh-po-action="settings-auto-iterate">
              <span className="dsh-po-switch-thumb" aria-hidden="true" />
            </button>
          </div>
          <div className="dsh-po-field">
            <div className="dsh-po-section-heading dsh-po-iteration-profiles-head">
              <span className="dsh-po-label">档位参数（三个内置档位可编辑，也可新建自定义档位）</span>
              <div>
                <button type="button" className="dsh-po-btn is-outline is-small" onClick={handleAddIterationProfile} disabled={locked} data-dsh-po-action="new-iteration-profile"><PlusIcon />新建档位</button>{' '}
                <button type="button" className="dsh-po-btn is-outline is-small" onClick={handleResetIterationProfiles} disabled={locked} data-dsh-po-action="reset-iteration-profiles">恢复内置档位</button>
              </div>
            </div>
            {iterationErrors.length > 0 ? <p className="dsh-po-error" role="alert">{iterationErrors.join(' ')}</p> : null}
            <div className="dsh-po-iteration-profiles" data-dsh-po-iteration-profiles>
              {normalized.iterationProfiles.map(profile => {
                const calls = maxIterationCalls(profile)
                const active = draft.iterationProfileId === profile.id
                return (
                  <div key={profile.id} className={`dsh-po-iteration-profile${active ? ' is-active' : ''}`} data-dsh-po-profile={profile.id}>
                    <div className="dsh-po-iteration-identity">
                      {profile.builtin ? (
                        <span className="dsh-po-label">{profile.name}{profile.id === RECOMMENDED_ITERATION_PROFILE_ID ? '（推荐）' : ''} · 内置{active ? ' · 当前档位' : ''}</span>
                      ) : (
                        <label className="dsh-po-iteration-name-field">
                          <span className="dsh-po-hint">自定义档位{active ? ' · 当前档位' : ''}</span>
                          <input className="dsh-po-select dsh-po-iteration-name-input" aria-label="自定义档位名称" value={profile.name} disabled={locked} onChange={event => { patchIterationProfile(profile.id, 'name', event.target.value) }} data-dsh-po-field="iterationProfileName" />
                        </label>
                      )}
                    </div>
                    <div className="dsh-po-iteration-fields" role="group" aria-label={`${profile.name || '自定义档位'}的三个参数`}>
                      <label className="dsh-po-iteration-param">
                        <span className="dsh-po-iteration-param-label">代表用例数上限</span>
                        <input className="dsh-po-select dsh-po-iteration-input" type="number" min="1" step="1" value={Number.isFinite(profile.casesMax) ? profile.casesMax : ''} disabled={locked} onChange={event => { patchIterationProfile(profile.id, 'casesMax', event.target.value) }} data-dsh-po-field="casesMax" />
                      </label>
                      <label className="dsh-po-iteration-param">
                        <span className="dsh-po-iteration-param-label">每例测试轮数</span>
                        <input className="dsh-po-select dsh-po-iteration-input" type="number" min="1" step="1" value={Number.isFinite(profile.runsPerCase) ? profile.runsPerCase : ''} disabled={locked} onChange={event => { patchIterationProfile(profile.id, 'runsPerCase', event.target.value) }} data-dsh-po-field="runsPerCase" />
                      </label>
                      <label className="dsh-po-iteration-param">
                        <span className="dsh-po-iteration-param-label">最大迭代次数</span>
                        <input className="dsh-po-select dsh-po-iteration-input" type="number" min="1" step="1" value={Number.isFinite(profile.maxIterations) ? profile.maxIterations : ''} disabled={locked} onChange={event => { patchIterationProfile(profile.id, 'maxIterations', event.target.value) }} data-dsh-po-field="maxIterations" />
                      </label>
                    </div>
                    <div className="dsh-po-iteration-total" data-dsh-po-max-calls={profile.id} aria-label={Number.isFinite(calls) ? `最坏调用数：${profile.casesMax} × ${profile.runsPerCase} × ${profile.maxIterations} = ${calls} 次` : '最坏调用数：参数无效'}>
                      <span className="dsh-po-iteration-total-label">最坏调用数</span>
                      <span className="dsh-po-iteration-formula">{profile.casesMax} × {profile.runsPerCase} × {profile.maxIterations} =</span>
                      <strong className="dsh-po-iteration-total-value">{Number.isFinite(calls) ? calls : '参数无效'}</strong>
                      {Number.isFinite(calls) ? <span>次</span> : null}
                    </div>
                    {profile.builtin ? null : <button type="button" className="dsh-po-btn is-outline is-small dsh-po-iteration-delete" onClick={() => { handleDeleteIterationProfile(profile.id) }} disabled={locked} data-dsh-po-action="delete-iteration-profile">删除档位</button>}
                  </div>
                )
              })}
            </div>
            <p className="dsh-po-hint">测试调用数 = 代表用例数 × 每例测试轮数 × 迭代次数。轻量档只能发现明显问题，不代表稳定。一次迭代是“优化提示词 → 测试新稿 → 给结论”；超时、失败与重试都计入实际调用。开启免打扰前请确认当前档位最大调用量。当前会话的“仅本次授权”不保存在这里，会话结束即失效。</p>
          </div>
        </div>
      </section>

      <section className="dsh-po-section" data-dsh-po-section="customize" aria-labelledby="dsh-po-customize-title">
        <div className="dsh-po-section-heading">
          <h3 className="dsh-po-section-title" id="dsh-po-customize-title">按需定制</h3>
          <p className="dsh-po-hint">默认配置已经可用。想调整改写效果时，再展开对应项目。</p>
        </div>
        <div className="dsh-po-disclosures">
          <Disclosure
            section="standard"
            title="通用改写规则"
            hint="所有优化共用的基础要求，默认由插件提供。"
            tag={systemIsDefault ? '内置默认' : '已自定义'}
            tagTone={systemIsDefault ? 'neutral' : 'info'}
            open={panels.standard}
            onToggle={() => { togglePanel('standard') }}
            action="toggle-standard"
          >
            <PromptEditor
              id="dsh-po-system-prompt"
              field="systemPrompt"
              value={draft.systemPrompt}
              help={SYSTEM_HELP}
              count={draft.systemPrompt.length}
              max={MAX_SYSTEM_PROMPT_CHARS}
              error={`通用改写规则不能超过 ${MAX_SYSTEM_PROMPT_CHARS} 个字符。`}
              tooLong={systemTooLong}
              locked={locked}
              onChange={event => { editPrompt('systemPrompt', event.target.value) }}
            />
          </Disclosure>

          <Disclosure
            section="prompt-groups"
            title="优化场景"
            hint="为不同任务准备不同的改写要求；可逐个启用或停用，智能场景只挑选已启用的场景。"
            tag={enabledSceneCount === draft.groups.length ? `${draft.groups.length} 个场景` : `${enabledSceneCount} 个已启用 / ${draft.groups.length} 个场景`}
            tagTone={enabledSceneCount === draft.groups.length ? 'neutral' : 'info'}
            open={panels.scenes}
            onToggle={() => { togglePanel('scenes') }}
            action="toggle-scenes"
          >
            <ScenesPanel
              groups={draft.groups}
              editingId={editingSceneId}
              newSceneId={newSceneId}
              touched={touched}
              errors={groupErrors}
              locked={locked}
              onEdit={handleOpenScene}
              onCloseEditor={() => { setEditingSceneId(null) }}
              onCancelNew={handleCancelNewScene}
              onNew={handleNewScene}
              onDelete={handleDeleteScene}
              onPatch={handlePatchScene}
              onBlurField={handleTouchScene}
              onToggleEnabled={handleToggleSceneEnabled}
            />
          </Disclosure>

          <Disclosure
            section="expert-prompt"
            title="提示词专家角色"
            hint="只用于「提示词专家」会话的角色与工作规则，不影响输入框的 ✦ 优化。"
            tag={expertIsDefault ? '内置默认' : '已自定义'}
            tagTone={expertIsDefault ? 'neutral' : 'info'}
            open={panels.expert}
            onToggle={() => { togglePanel('expert') }}
            action="toggle-expert-prompt"
          >
            <PromptEditor
              id="dsh-po-expert-prompt"
              field="expertPrompt"
              value={draft.expertPrompt}
              help={EXPERT_HELP}
              count={draft.expertPrompt.length}
              max={MAX_EXPERT_PROMPT_CHARS}
              error={`提示词专家角色不能超过 ${MAX_EXPERT_PROMPT_CHARS} 个字符。`}
              tooLong={expertTooLong}
              locked={locked}
              onChange={event => { editPrompt('expertPrompt', event.target.value) }}
            />
          </Disclosure>

          <Disclosure
            section="smart-preview"
            title="智能场景提示词预览"
            hint="只读查看「智能场景」合并后的完整提示词与字符数；固定其他场景时，实际发送的提示词只包含所选场景。"
            tag="只读"
            tagTone="quiet"
            open={panels.preview}
            onToggle={() => { togglePanel('preview') }}
            action="toggle-preview"
          >
            <PreviewPanel smartPreview={smartPreview} previewView={previewView} onView={setPreviewView} />
          </Disclosure>
        </div>
      </section>

      <div className="dsh-po-footer">
        <button
          type="button"
          className="dsh-po-btn is-save"
          onClick={() => { void handleSave() }}
          disabled={!canSave}
          aria-busy={saving ? 'true' : 'false'}
          data-dsh-po-action="save-settings"
        >{saving ? '保存中…' : '保存'}</button>
        <span className={`dsh-po-save-status ${saveTone}`} role="status" data-dsh-po-save-feedback={saveState}>{saveMessage}</span>
        <button
          type="button"
          className={`dsh-po-reset-trigger${resetConfirmOpen ? ' is-armed' : ''}`}
          onClick={openRestoreDefaults}
          disabled={!canRestoreDefaults}
          aria-haspopup="dialog"
          aria-expanded={resetConfirmOpen}
          aria-controls="dsh-po-reset-confirm"
          data-dsh-po-action="restore-defaults"
        >恢复默认设置…</button>
      </div>

      {resetConfirmOpen ? (
        <div
          id="dsh-po-reset-confirm"
          className="dsh-po-reset-confirm"
          role="alertdialog"
          aria-modal="false"
          aria-labelledby="dsh-po-reset-confirm-title"
          aria-describedby="dsh-po-reset-confirm-desc"
          data-dsh-po-confirm="restore-defaults"
          onKeyDown={(event) => { if (event.key === 'Escape') cancelRestoreDefaults() }}
        >
          <div className="dsh-po-reset-copy">
            <h4 id="dsh-po-reset-confirm-title">恢复默认设置？</h4>
            <p id="dsh-po-reset-confirm-desc">将还原内置的通用改写规则、提示词专家角色和场景，移除自定义场景并把默认场景切回「智能场景」。同时把“提示词专家迭代”的三个档位参数恢复内置默认、移除自定义档位、档位选择回到“未指定”，并关闭“免打扰直接运行”。尚未保存的修改也会丢失，此操作无法撤销；输入框自动优化开关不受影响。</p>
          </div>
          <div className="dsh-po-reset-actions">
            <button type="button" className="dsh-po-btn is-outline" onClick={cancelRestoreDefaults} disabled={resetting} autoFocus data-dsh-po-action="cancel-restore-defaults">取消</button>
            <button type="button" className="dsh-po-btn is-danger" onClick={() => { void confirmRestoreDefaults() }} disabled={!writable || resetting} aria-busy={resetting ? 'true' : 'false'} data-dsh-po-action="confirm-restore-defaults">{resetting ? '恢复中…' : '确认恢复默认'}</button>
          </div>
        </div>
      ) : null}

      {resetFeedback === null ? null : (
        <p role={resetFeedback.tone === 'error' ? 'alert' : 'status'} className={`dsh-po-feedback is-${resetFeedback.tone}`} data-dsh-po-reset-feedback={resetFeedback.tone}>{resetFeedback.text}</p>
      )}
    </div>
  )
}
