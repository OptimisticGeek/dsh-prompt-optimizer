/**
 * Prompt optimizer settings: a native-looking DSH plugin form.
 *
 * Settings are grouped by feature: inline composer optimization and the
 * prompt-expert session mode. Low-frequency editors disclose on demand, every
 * edit stages in one draft written by the single footer Save, and the footer
 * alone offers one atomic restore of the plugin's entire global configuration.
 */
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { buildSmartPromptPreview, parseReadablePrompt } from './smart-prompt-preview.js'
import {
  DEFAULT_EXPERT_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_SELECTED_GROUP_ID, DEFAULT_SMART_PROMPT,
  MAX_EXPERT_PROMPT_CHARS, MAX_GROUP_DESCRIPTION_CHARS, MAX_GROUP_LABEL_CHARS, MAX_GROUP_PROMPT_CHARS,
  MAX_PROMPT_GROUPS, MAX_SYSTEM_PROMPT_CHARS, SMART_GROUP_ID, SMART_GROUP_LABEL,
  isGroupEnabled, normalizeExpertPrompt, normalizeSystemPrompt, resolveGroupSelection,
} from './prompt-assets.js'
import { checkSettingsDraft, createSettingsDraft } from './settings-draft.js'
import { DEFAULT_HISTORY_CONFIG, HISTORY_CONFIG_LIMITS } from '../shared/history-config.js'
import { DEFAULT_REASONING_EFFORT, normalizeReasoningEffort } from '../shared/reasoning-config.js'

const BUILTIN_IDS = new Set(DEFAULT_PROMPT_GROUPS.map(group => group.id))
const DEFAULT_SYSTEM_TEXT = normalizeSystemPrompt(DEFAULT_SMART_PROMPT)
const DEFAULT_EXPERT_TEXT = normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT)
const SYSTEM_HELP = '用于所有职业的基础要求，只影响之后的优化。请保留 {{scenes}}，插件会在那里填入各职业的规则；清空或改回内置内容并保存，可恢复默认。'
const EXPERT_HELP = '在这里定义「提示词专家」会话的身份、工作方式和输出习惯。只影响该模式的后续请求；清空或改回内置内容并保存，可恢复默认。'
const EFFORT_LABELS = Object.freeze({ minimal: '最低', low: '低', medium: '中', high: '高', xhigh: '很高', max: '最高' })
const UNAVAILABLE_EFFORTS_MESSAGE = '无法读取当前模型的思考档位，优化将沿用默认策略。'

/** Presentation label only; option values always remain the adapter-owned opaque ids. */
function reasoningEffortLabel(effort) {
  if (effort.id === 'off') return '关闭'
  const known = EFFORT_LABELS[effort.id]
  if (known !== undefined) return `${known}（${effort.id}）`
  return effort.name && effort.name !== effort.id ? `${effort.name}（${effort.id}）` : effort.id
}

function modelDisplayName(model) {
  if (model === null || model === undefined) return ''
  const provider = typeof model.provider === 'string' ? model.provider : ''
  const id = typeof model.id === 'string' ? model.id : ''
  if (id === '') return provider
  const named = typeof model.name === 'string' && model.name !== '' && model.name !== id
  return `${provider === '' ? '' : `${provider} / `}${named ? `${model.name}（${id}）` : id}`
}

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
  return <p className="dsh-po-readable-p">{block.text}</p>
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
  return (
    <div className="dsh-po-scenes">
      <div className="dsh-po-scenes-intro">
        <p className="dsh-po-hint">每个职业是一套专门的改写视角，点击即可编辑；「智能匹配」会根据任务内容与该职业的名称、功能说明自动挑选已启用的职业。停用后不会注入「智能匹配」，也不会出现在默认职业下拉选项中，配置仍会保留，可随时重新启用。最多可保留 {MAX_PROMPT_GROUPS} 个职业。</p>
        <button type="button" className="dsh-po-btn is-outline is-small" onClick={onNew} disabled={locked || groups.length >= MAX_PROMPT_GROUPS} data-dsh-po-action="new-group">
          <PlusIcon />新建职业
        </button>
      </div>
      <ul className="dsh-po-scene-list" aria-label="职业列表，点击可编辑">
        {groups.map(group => {
          const isEditing = editingId === group.id
          const enabled = isGroupEnabled(group)
          const displayLabel = group.label.trim() || '新职业（未完成）'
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
                  aria-label={`启用职业：${displayLabel}`}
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
              <h5>{creating ? '新建职业' : '编辑职业'}</h5>
              <span className={`dsh-po-tag ${BUILTIN_IDS.has(editingGroup.id) ? 'is-neutral' : 'is-quiet'}`}>{BUILTIN_IDS.has(editingGroup.id) ? '内置职业' : '自定义职业'}</span>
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
                <label className="dsh-po-label" htmlFor="dsh-po-group-label">职业名称</label>
                <span className="dsh-po-count">{editingGroup.label.length} / {MAX_GROUP_LABEL_CHARS}</span>
              </div>
              <input
                id="dsh-po-group-label"
                className="dsh-po-input"
                value={editingGroup.label}
                onChange={event => { onPatch(editingGroup.id, { label: event.target.value }, 'label') }}
                onBlur={() => { onBlurField(editingGroup.id, 'label') }}
                disabled={locked}
                placeholder="例如：学术润色师"
                autoComplete="off"
                aria-invalid={invalidField(editingGroup, 'label') ? 'true' : 'false'}
                aria-describedby={shown(editingGroup, 'label') === null ? undefined : 'dsh-po-group-label-error'}
                data-dsh-po-field="groupLabel"
              />
              {shown(editingGroup, 'label') === null ? null : <p id="dsh-po-group-label-error" role="alert" className="dsh-po-error">{shown(editingGroup, 'label')}</p>}
            </div>
            <div className="dsh-po-field">
              <div className="dsh-po-label-row">
                <label className="dsh-po-label" htmlFor="dsh-po-group-description">功能说明 <span className="dsh-po-optional">可选</span></label>
                <span className="dsh-po-count">{editingGroup.description.length} / {MAX_GROUP_DESCRIPTION_CHARS}</span>
              </div>
              <input
                id="dsh-po-group-description"
                className="dsh-po-input"
                value={editingGroup.description}
                onChange={event => { onPatch(editingGroup.id, { description: event.target.value }, 'description') }}
                onBlur={() => { onBlurField(editingGroup.id, 'description') }}
                disabled={locked}
                placeholder="用一句话说明它适合什么任务、能帮上什么忙"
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
              <label className="dsh-po-label" htmlFor="dsh-po-group-prompt">职业改写要求</label>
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
              placeholder="选用这个职业时，要额外关注什么、输出成什么样、哪些不要改？"
              aria-invalid={invalidField(editingGroup, 'prompt') ? 'true' : 'false'}
              aria-describedby={shown(editingGroup, 'prompt') === null ? 'dsh-po-group-prompt-hint' : 'dsh-po-group-prompt-hint dsh-po-group-prompt-error'}
              data-dsh-po-field="groupPrompt"
            />
            <p id="dsh-po-group-prompt-hint" className="dsh-po-hint">只在选用这个职业时生效，用来补充上面的通用改写规则。</p>
            {shown(editingGroup, 'prompt') === null ? null : <p id="dsh-po-group-prompt-error" role="alert" className="dsh-po-error">{shown(editingGroup, 'prompt')}</p>}
          </div>
          <div className="dsh-po-scene-editor-footer">
            {creating ? (
              <button type="button" className="dsh-po-btn is-outline is-small" onClick={onCancelNew} disabled={locked} data-dsh-po-action="cancel-new-group">取消新建</button>
            ) : (
              <button type="button" className="dsh-po-btn is-danger is-small" onClick={() => { onDelete(editingGroup.id) }} disabled={locked || groups.length <= 1} data-dsh-po-action="delete-group">删除职业</button>
            )}
            <span className="dsh-po-hint">{groups.length <= 1 ? '至少保留一个职业。' : creating ? '填写后点页面底部的「保存」创建。' : '修改后点页面底部的「保存」生效。'}</span>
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
          <span className="dsh-po-hint" data-dsh-po-preview-breakdown="">改写规则 {smartPreview.base} 字符 + 职业部分 {smartPreview.scenes} 字符（{smartPreview.sceneCount} 个职业）</span>
        </div>
        <div className="dsh-po-segmented" role="group" aria-label="提示词展示形式">
          <button type="button" aria-pressed={previewView === 'readable'} onClick={() => { onView('readable') }} data-dsh-po-preview-view="readable">可读文本</button>
          <button type="button" aria-pressed={previewView === 'raw'} onClick={() => { onView('raw') }} data-dsh-po-preview-view="raw">原始文本</button>
        </div>
      </div>
      <p className="dsh-po-hint">仅展示「智能匹配」按已保存设置合并后的提示词；保存新的修改后，这里会同步更新。</p>
      <div className="dsh-po-preview-body" role="region" aria-label="智能匹配最终生效提示词" tabIndex={0} data-dsh-po-preview-mode={previewView}>
        {previewView === 'readable'
          ? <ReadablePrompt text={smartPreview.text} />
          : <pre className="dsh-po-preview-raw" data-dsh-po-preview-raw="">{smartPreview.text}</pre>}
      </div>
    </div>
  )
}

const HISTORY_FIELDS = Object.freeze([
  { key: 'maxRounds', label: '最近轮数', hint: '最多带入最近多少个已完成轮次。', min: HISTORY_CONFIG_LIMITS.maxRounds.min, max: HISTORY_CONFIG_LIMITS.maxRounds.max, unit: '轮' },
  { key: 'agentTailChars', label: '员工回复默认保留字数', hint: '每条员工(Agent)消息默认只从末尾保留这么多字。', min: HISTORY_CONFIG_LIMITS.agentTailChars.min, max: HISTORY_CONFIG_LIMITS.agentTailChars.max, unit: '字' },
  { key: 'relaxThresholdChars', label: '自动放宽阈值', hint: '按默认字数装填后，历史合计低于此值时才自动放宽最新一条员工回复。', min: HISTORY_CONFIG_LIMITS.relaxThresholdChars.min, max: HISTORY_CONFIG_LIMITS.relaxThresholdChars.max, unit: '字' },
  { key: 'relaxedAgentTailChars', label: '放宽后最新员工回复字数', hint: '仅最新一条员工消息可保留到这么多字；更早的仍用默认字数。', min: HISTORY_CONFIG_LIMITS.relaxedAgentTailChars.min, max: HISTORY_CONFIG_LIMITS.relaxedAgentTailChars.max, unit: '字' },
  { key: 'maxTotalChars', label: '历史总字数上限', hint: '所有历史消息渲染后的合计上限，含消息标识、换行和省略标记。', min: HISTORY_CONFIG_LIMITS.maxTotalChars.min, max: HISTORY_CONFIG_LIMITS.maxTotalChars.max, unit: '字' },
  { key: 'userLabel', label: '老板消息标识', hint: '标在每条历史用户消息前，用于区分老板与员工。', type: 'text' },
  { key: 'agentLabel', label: '员工消息标识', hint: '标在每条历史 agent 最终回复前，用于区分消息来源。', type: 'text' },
  { key: 'omissionMark', label: '超长省略标记', hint: '员工回复被截断时加在保留的末尾内容前；留空表示不显示标记。', type: 'text' },
])

function HistorySettingsPanel({ history, errors, locked, onPatch }) {
  return (
    <div className="dsh-po-history-panel" data-dsh-po-history-settings>
      <p className="dsh-po-hint">控制内联优化带入的最近会话。默认值就是当前生效的规则；修改保存后只影响后续优化。历史中只含已完成的旧对话，当前待优化草稿仍由 <code>{'{{input}}'}</code> 单独注入。</p>
      <div className="dsh-po-form-grid">
        {HISTORY_FIELDS.map(field => {
          const id = `dsh-po-history-${field.key}`
          const message = errors?.[field.key]
          return (
            <div className="dsh-po-field" key={field.key}>
              <div className="dsh-po-label-row">
                <label className="dsh-po-label" htmlFor={id}>{field.label}</label>
                <span className="dsh-po-count">默认 {field.type === 'text' ? (DEFAULT_HISTORY_CONFIG[field.key] || '（空）') : `${DEFAULT_HISTORY_CONFIG[field.key]}${field.unit}`}</span>
              </div>
              <input
                id={id}
                className="dsh-po-input"
                type={field.type === 'text' ? 'text' : 'number'}
                {...(field.type === 'text' ? {} : { min: field.min, max: field.max, step: 1 })}
                {...(field.type === 'text' ? { maxLength: HISTORY_CONFIG_LIMITS[field.key].maxChars, spellCheck: false } : {})}
                value={history?.[field.key] ?? ''}
                onChange={event => { onPatch(field.key, event.target.value) }}
                disabled={locked}
                aria-invalid={message ? 'true' : 'false'}
                aria-describedby={message ? `${id}-error` : `${id}-hint`}
                data-dsh-po-field={`history-${field.key}`}
              />
              <p id={`${id}-hint`} className="dsh-po-hint">{field.hint}</p>
              {message ? <p id={`${id}-error`} role="alert" className="dsh-po-error">{message}</p> : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Every editable field owned by the plugin's global configuration, in one
 * atomic restore operation. The auto-optimize switch is part of the plugin
 * configuration and therefore returns to its default (off) together with all
 * prompt, scene and history settings. Retired workflow fields are cleared as
 * part of the same full restore for users upgrading from older versions.
 */
export const GLOBAL_DEFAULT_OPERATIONS = Object.freeze([
  Object.freeze({ op: 'set', path: Object.freeze(['optimizeBeforeSend']), value: false }),
  Object.freeze({ op: 'set', path: Object.freeze(['reasoningEffort']), value: DEFAULT_REASONING_EFFORT }),
  Object.freeze({ op: 'set', path: Object.freeze(['selectedGroupId']), value: DEFAULT_SELECTED_GROUP_ID }),
  Object.freeze({ op: 'set', path: Object.freeze(['systemPrompt']), value: '' }),
  Object.freeze({ op: 'set', path: Object.freeze(['groupsJson']), value: '' }),
  Object.freeze({ op: 'set', path: Object.freeze(['historyConfigJson']), value: '' }),
  Object.freeze({ op: 'set', path: Object.freeze(['expertPrompt']), value: '' }),
  Object.freeze({ op: 'set', path: Object.freeze(['iterationProfilesJson']), value: '' }),
  Object.freeze({ op: 'set', path: Object.freeze(['iterationProfileId']), value: '' }),
  Object.freeze({ op: 'set', path: Object.freeze(['autoIterateWithoutAsking']), value: false }),
])

const DEFAULT_FIELD_NAMES = Object.freeze({
  optimizeBeforeSend: '自动优化',
  reasoningEffort: '思考档位',
  selectedGroupId: '默认职业',
  systemPrompt: '改写规则',
  groupsJson: '优化职业',
  historyConfigJson: '历史消息',
  expertPrompt: '角色与工作规则',
})

export function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot(form)
  const ready = config.status === 'ready' && config.value !== undefined
  const accepted = ready ? config.value : undefined
  const writable = ready && config.writable === true
  const acceptedKey = ready
    ? [config.revision ?? '', accepted.optimizeBeforeSend, accepted.reasoningEffort, accepted.selectedGroupId, accepted.systemPrompt, accepted.expertPrompt, accepted.groupsJson, accepted.historyConfigJson].join('\u0001')
    : ''

  const [draft, setDraft] = useState(() => createSettingsDraft(accepted))
  const [saveState, setSaveState] = useState('idle')
  const [effortState, setEffortState] = useState({ status: 'loading', efforts: [], model: null, error: '' })
  const [effortReloadKey, setEffortReloadKey] = useState(0)
  const [panels, setPanels] = useState({ standard: false, history: false, scenes: false, expert: false, preview: false })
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

  // Read-only metadata lookup. It never calls a model or writes settings. A
  // failed/empty lookup leaves the restriction unavailable; Host independently
  // falls back to the default policy on every optimization when needed.
  useEffect(() => {
    let active = true
    const abort = typeof globalThis.AbortController === 'function' ? new globalThis.AbortController() : undefined
    if (typeof controller?.loadReasoningEfforts !== 'function') {
      setEffortState({ status: 'error', efforts: [], model: null, error: UNAVAILABLE_EFFORTS_MESSAGE })
      return () => { active = false; abort?.abort() }
    }
    setEffortState(previous => ({ status: 'loading', efforts: previous.efforts, model: previous.model, error: '' }))
    Promise.resolve()
      .then(() => controller.loadReasoningEfforts({ signal: abort?.signal }))
      .then((result) => {
        if (!active) return
        const seen = new Set()
        const efforts = []
        for (const effort of Array.isArray(result?.efforts) ? result.efforts : []) {
          if (effort === null || typeof effort !== 'object' || typeof effort.id !== 'string' || effort.id.trim() === '' || seen.has(effort.id)) continue
          seen.add(effort.id)
          efforts.push({
            id: effort.id,
            name: typeof effort.name === 'string' && effort.name !== '' ? effort.name : effort.id,
            ...(typeof effort.description === 'string' && effort.description !== '' ? { description: effort.description } : {}),
          })
        }
        const model = result?.model !== null && typeof result?.model === 'object' ? result.model : null
        setEffortState({ status: efforts.length > 0 ? 'ready' : 'unsupported', efforts, model, error: '' })
      })
      .catch((error) => {
        if (!active || abort?.signal.aborted) return
        const message = typeof error?.message === 'string' && error.message.trim() !== '' ? error.message.trim() : UNAVAILABLE_EFFORTS_MESSAGE
        const code = typeof error?.code === 'string' && error.code !== '' ? error.code : ''
        setEffortState({ status: 'error', efforts: [], model: null, error: message, code })
      })
    return () => { active = false; abort?.abort() }
  }, [controller, effortReloadKey])

  const evaluation = useMemo(() => checkSettingsDraft(accepted, draft), [acceptedKey, draft])
  const normalized = evaluation.normalized
  const systemTooLong = normalized.systemPrompt.length > MAX_SYSTEM_PROMPT_CHARS
  const expertTooLong = normalized.expertPrompt.length > MAX_EXPERT_PROMPT_CHARS
  const systemIsDefault = normalized.systemPrompt === '' || normalized.systemPrompt === DEFAULT_SYSTEM_TEXT
  const expertIsDefault = normalized.expertPrompt === '' || normalized.expertPrompt === DEFAULT_EXPERT_TEXT
  const saving = saveState === 'saving'
  const locked = !writable || saving || resetting
  const dirty = ready && evaluation.dirty
  const historyErrors = evaluation.historyErrors ?? {}
  const historyIsDefault = normalized.historyConfigValue === ''
  const canSave = writable && dirty && !evaluation.invalid && !saving && !resetting
  const canRestoreDefaults = writable && !saving && !resetting
  const enabledSceneCount = draft.groups.filter(isGroupEnabled).length
  const smartPreview = useMemo(() => buildSmartPromptPreview({
    systemPrompt: ready ? accepted.systemPrompt : '',
    groupsJson: ready ? accepted.groupsJson : '',
  }), [ready, acceptedKey])

  const chosenEffort = normalizeReasoningEffort(draft.reasoningEffort, DEFAULT_REASONING_EFFORT)
  const availableEfforts = effortState.efforts
  const chosenEffortSupported = availableEfforts.some(effort => effort.id === chosenEffort)
  const savedEffortUnsupported = effortState.status === 'ready' && !chosenEffortSupported
  const reasoningModelName = modelDisplayName(effortState.model)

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

  const handleReasoningEffortChange = useCallback((event) => {
    if (locked) return
    const next = event.target.value
    if (!effortState.efforts.some(effort => effort.id === next)) return
    setDraft(previous => ({ ...previous, reasoningEffort: next }))
    markEdited()
  }, [effortState.efforts, locked, markEdited])

  const patchHistory = useCallback((field, value) => {
    if (locked) return
    setDraft(previous => ({ ...previous, history: { ...previous.history, [field]: value } }))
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
      groups: [...previous.groups, { id, label: '', description: '', prompt: '', enabled: true }],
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

  // One confirmed command restores every field of the plugin's global config.
  // Production ConfigForm.mutate() applies the whole operation list atomically;
  // the sequential fallback exists only for minimal form doubles.
  const confirmRestoreDefaults = useCallback(async () => {
    if (!canRestoreDefaults || !resetConfirmOpen) return
    setResetting(true)
    setResetFeedback(null)
    const ops = GLOBAL_DEFAULT_OPERATIONS.map(op => ({ op: op.op, path: [...op.path], value: op.value }))
    const atomic = typeof form.mutate === 'function'
    let accepted = false
    let errorDetail = ''
    let failedField = ''
    try {
      if (atomic) {
        accepted = Boolean(await form.mutate(ops, config.revision))
      } else {
        accepted = true
        for (const op of ops) {
          if (!await form.set(op.path[0], op.value)) {
            accepted = false
            failedField = DEFAULT_FIELD_NAMES[op.path[0]] ?? op.path[0]
            break
          }
        }
      }
    } catch (error) {
      errorDetail = typeof error?.message === 'string' ? error.message : ''
      accepted = false
    }
    if (accepted) {
      setResetConfirmOpen(false)
      setSaveState('idle')
      setNewSceneId(null)
      setEditingSceneId(null)
      setTouched({})
      setPanels(previous => ({ ...previous, standard: false, history: false, scenes: false, expert: false, preview: false }))
      setResetFeedback({ tone: 'success', text: '已恢复默认设置：插件的全部全局配置已还原为默认值，包括关闭自动优化、把思考档位恢复为默认 low（开启低档思考）、默认使用智能匹配，并还原改写规则、历史消息、角色与工作规则和优化职业。' })
    } else {
      const consequence = atomic ? '全局配置未确认恢复' : `「${failedField || '配置'}」未能恢复，部分设置可能已改动`
      setResetFeedback({
        tone: 'error',
        text: `恢复默认设置失败：${consequence}${errorDetail ? `（${errorDetail}）` : ''}，请检查与 DSH Host 的连接后重试。`,
      })
    }
    setResetting(false)
  }, [canRestoreDefaults, config.revision, form, resetConfirmOpen])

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
    saveMessage = waitingForNewScene ? '请补全新职业的名称和改写要求，或取消新建。' : '请先修正标出的问题，再保存。'
    saveTone = 'is-error'
  }

  const groupErrors = evaluation.errors
  return (
    <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings">
      {!writable ? <p className="dsh-po-readonly" role="status">当前配置为只读，暂时无法修改或保存。</p> : null}

      <section className="dsh-po-section" data-dsh-po-section="inline" data-dsh-po-group="inline" aria-labelledby="dsh-po-inline-title">
        <div className="dsh-po-section-heading">
          <h3 className="dsh-po-section-title" id="dsh-po-inline-title">输入框优化</h3>
          <p className="dsh-po-hint">作用于输入框旁的 ✦ 单次改写和发送前自动优化。常用开关放前面，规则与预览可按需展开。</p>
        </div>
        <div className="dsh-po-fields">
          <div className="dsh-po-field dsh-po-switch-field">
            <div className="dsh-po-field-copy">
              <span className="dsh-po-label" id="dsh-po-auto-label">发送前自动优化</span>
              <p className="dsh-po-hint" id="dsh-po-auto-hint">开启后，发送消息前会先改写，再自动发送；关闭后发送原文，仍可随时点输入框旁的 ✦ 手动优化。</p>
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
            <label className="dsh-po-label" htmlFor="dsh-po-default-scene">默认职业</label>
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
              {draft.groups.filter(isGroupEnabled).map(group => <option key={group.id} value={group.id}>{group.label.trim() || '新职业（未填写名称）'}</option>)}
            </select>
            <p className="dsh-po-hint" id="dsh-po-default-scene-hint">「智能匹配」会按每次要优化的内容自动选择最合适的职业，也可以固定为某个已启用的职业。</p>
          </div>
          <div className="dsh-po-field" data-dsh-po-reasoning-settings="">
            <div className="dsh-po-label-row">
              <label className="dsh-po-label" htmlFor="dsh-po-reasoning-effort">思考档位限制</label>
              <button
                type="button"
                className="dsh-po-btn is-text is-small"
                onClick={() => { setEffortReloadKey(previous => previous + 1) }}
                disabled={effortState.status === 'loading'}
                data-dsh-po-action="refresh-reasoning-efforts"
              >{effortState.status === 'loading' ? '读取中…' : '刷新档位'}</button>
            </div>
            {effortState.status === 'ready' ? (
              <select
                id="dsh-po-reasoning-effort"
                className="dsh-po-select"
                value={chosenEffort}
                onChange={handleReasoningEffortChange}
                disabled={locked}
                aria-invalid={savedEffortUnsupported ? 'true' : 'false'}
                aria-describedby="dsh-po-reasoning-efforts-status"
                data-dsh-po-field="reasoningEffort"
              >
                {savedEffortUnsupported ? <option value={chosenEffort} disabled>已保存：{chosenEffort}（当前模型不支持）</option> : null}
                {availableEfforts.map(effort => <option key={effort.id} value={effort.id}>{reasoningEffortLabel(effort)}</option>)}
              </select>
            ) : null}
            <p
              id="dsh-po-reasoning-efforts-status"
              className={effortState.status === 'error' ? 'dsh-po-error' : 'dsh-po-hint'}
              role={effortState.status === 'error' ? 'alert' : 'status'}
              data-dsh-po-reasoning-status={effortState.status}
              data-dsh-po-reasoning-code={effortState.code || undefined}
            >
              {effortState.status === 'loading' ? '正在读取当前模型的思考档位…'
                : effortState.status === 'ready' ? `当前模型：${reasoningModelName}。默认 low（开启低档思考），选择「关闭」可关闭思考；档位来自模型实际公布的能力，更换模型或模型配置后可刷新。`
                  : effortState.status === 'unsupported' ? '当前模型没有公布可调思考档位，无法指定档位；优化调用沿用默认策略。'
                    : `${effortState.error}${effortState.code ? `（${effortState.code}）` : ''}`}
            </p>
            {savedEffortUnsupported ? (
              <p role="alert" className="dsh-po-error" data-dsh-po-reasoning-error="unsupported">当前模型不支持已保存的档位「{chosenEffort}」。请改选当前模型支持的档位；在改选前，后续优化会回退到默认策略。</p>
            ) : null}
          </div>
        </div>
        <div className="dsh-po-disclosures">
          <Disclosure
            section="standard"
            title="改写规则"
            hint="所有内联优化共用的基础要求，默认由插件提供。"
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
            section="history"
            title="历史消息"
            hint="控制内联优化带入多少最近会话、保留多少字数，以及聊天记录里的消息标识。"
            tag={historyIsDefault ? '内置默认' : '已自定义'}
            tagTone={historyIsDefault ? 'neutral' : 'info'}
            open={panels.history}
            onToggle={() => { togglePanel('history') }}
            action="toggle-history"
          >
            <HistorySettingsPanel history={draft.history} errors={historyErrors} locked={locked} onPatch={patchHistory} />
          </Disclosure>

          <Disclosure
            section="prompt-groups"
            title="优化职业"
            hint="为不同任务准备不同的职业视角；可启用、停用、新建或编辑职业。"
            tag={enabledSceneCount === draft.groups.length ? `${draft.groups.length} 个职业` : `${enabledSceneCount} 个已启用 / ${draft.groups.length} 个职业`}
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
            section="smart-preview"
            title="提示词预览"
            hint="只读查看「智能匹配」下合并后的完整提示词、历史与原文变量、字符统计；固定其他职业时，实际发送的提示词只包含所选职业。"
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

      <section className="dsh-po-section" data-dsh-po-section="expert" data-dsh-po-group="expert" aria-labelledby="dsh-po-expert-title">
        <div className="dsh-po-section-heading">
          <h3 className="dsh-po-section-title" id="dsh-po-expert-title">提示词专家</h3>
          <p className="dsh-po-hint">只影响「提示词专家」会话模式，不影响输入框的 ✦ 内联优化。这里集中管理它的角色与工作规则。</p>
        </div>
        <div className="dsh-po-disclosures">
          <Disclosure
            section="expert-prompt"
            title="角色与工作规则"
            hint="定义提示词专家的身份、工作方式和输出习惯，只影响该模式的后续请求。"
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
            <h4 id="dsh-po-reset-confirm-title">恢复插件的全部默认设置？</h4>
            <p id="dsh-po-reset-confirm-desc">将把插件的全局配置一次恢复为内置默认：关闭「发送前自动优化」，把「思考档位限制」恢复为默认的 low（开启低档思考），并把默认职业切回「智能匹配」；还原改写规则、历史消息参数、优化职业和提示词专家的角色与工作规则。尚未保存的修改也会丢失，此操作无法撤销。</p>
          </div>
          <div className="dsh-po-reset-actions">
            <button type="button" className="dsh-po-btn is-outline" onClick={cancelRestoreDefaults} disabled={resetting} autoFocus data-dsh-po-action="cancel-restore-defaults">取消</button>
            <button type="button" className="dsh-po-btn is-danger" onClick={() => { void confirmRestoreDefaults() }} disabled={!writable || resetting} aria-busy={resetting ? 'true' : 'false'} data-dsh-po-action="confirm-restore-defaults">{resetting ? '恢复中…' : '确认恢复全部默认'}</button>
          </div>
        </div>
      ) : null}

      {resetFeedback === null ? null : (
        <p role={resetFeedback.tone === 'error' ? 'alert' : 'status'} className={`dsh-po-feedback is-${resetFeedback.tone}`} data-dsh-po-reset-feedback={resetFeedback.tone}>{resetFeedback.text}</p>
      )}
    </div>
  )
}
