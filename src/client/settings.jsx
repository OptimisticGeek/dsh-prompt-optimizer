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
  MAX_PROMPT_GROUPS, MAX_SYSTEM_PROMPT_CHARS, SMART_GROUP_ID,
  isGroupEnabled, normalizeExpertPrompt, normalizeSystemPrompt, resolveGroupSelection,
} from './prompt-assets.js'
import { checkSettingsDraft, createSettingsDraft } from './settings-draft.js'
import { DEFAULT_HISTORY_CONFIG, HISTORY_CONFIG_LIMITS } from '../shared/history-config.js'
import { DEFAULT_REASONING_EFFORT, normalizeReasoningEffort } from '../shared/reasoning-config.js'
import { DEFAULT_MODEL_SOURCE, MODEL_SOURCES, normalizeModelSource } from '../shared/model-source.js'
import {
  DEFAULT_OPTIMIZE_MOUSE_ACTIONS, DEFAULT_OPTIMIZE_SEND_DELAY_MS, MAX_OPTIMIZE_SEND_DELAY_MS, OPTIMIZE_MOUSE_ACTIONS,
  normalizeOptimizeMouseActions, normalizeSendDelayMs,
} from '../shared/mouse-strategy.js'

const BUILTIN_IDS = new Set(DEFAULT_PROMPT_GROUPS.map(group => group.id))
const DEFAULT_SYSTEM_TEXT = normalizeSystemPrompt(DEFAULT_SMART_PROMPT)
const DEFAULT_EXPERT_TEXT = normalizeExpertPrompt(DEFAULT_EXPERT_PROMPT)
const SYSTEM_HELP = '所有改写角色共用的规则。请保留 {{scenes}}；清空并保存可恢复内置默认。'
const EXPERT_HELP = '只影响「提示词专家」会话模式。清空并保存可恢复内置默认。'
const EFFORT_LABELS = Object.freeze({ minimal: '最低', low: '低', medium: '中', high: '高', xhigh: '很高', max: '最高' })
const UNAVAILABLE_EFFORTS_MESSAGE = '无法读取当前模型的思考档位，优化将沿用默认策略。'

/**
 * Presentation label only; option values always remain adapter-owned opaque ids.
 * Built-in levels are displayed in Chinese alone. Third-party levels with a
 * Chinese-only name use it; other opaque ids fall back to a Chinese label.
 */
function reasoningEffortLabel(effort) {
  if (effort.id === 'off') return '关闭'
  const known = EFFORT_LABELS[effort.id]
  if (known !== undefined) return known
  const name = typeof effort.name === 'string' ? effort.name.trim() : ''
  return name !== '' && /[\u3400-\u9fff]/u.test(name) && !/[A-Za-z0-9]/u.test(name) ? name : '自定义档位'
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

/** One advanced row: title, optional quiet tag and a chevron. Details live in the expanded panel or tooltip. */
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
        title={hint}
        data-dsh-po-action={action}
      >
        <span className="dsh-po-disclosure-copy">
          <span className="dsh-po-disclosure-title" id={titleId} role="heading" aria-level={4}>{title}</span>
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
        <p className="dsh-po-hint">点击编辑；停用后不参与优化，配置仍保留。最多 {MAX_PROMPT_GROUPS} 个。</p>
        <button type="button" className="dsh-po-btn is-outline is-small" onClick={onNew} disabled={locked || groups.length >= MAX_PROMPT_GROUPS} data-dsh-po-action="new-group">
          <PlusIcon />新建改写角色
        </button>
      </div>
      <ul className="dsh-po-scene-list" aria-label="改写角色列表，点击可编辑">
        {groups.map(group => {
          const isEditing = editingId === group.id
          const enabled = isGroupEnabled(group)
          const displayLabel = group.label.trim() || '新改写角色（未完成）'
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
                  aria-label={`启用改写角色：${displayLabel}`}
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
              <h5>{creating ? '新建改写角色' : '编辑改写角色'}</h5>
              <span className={`dsh-po-tag ${BUILTIN_IDS.has(editingGroup.id) ? 'is-neutral' : 'is-quiet'}`}>{BUILTIN_IDS.has(editingGroup.id) ? '内置改写角色' : '自定义改写角色'}</span>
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
                <label className="dsh-po-label" htmlFor="dsh-po-group-label">改写角色名称</label>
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
              <label className="dsh-po-label" htmlFor="dsh-po-group-prompt">角色改写要求</label>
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
              placeholder="选用这个改写角色时，要额外关注什么、输出成什么样、哪些不要改？"
              aria-invalid={invalidField(editingGroup, 'prompt') ? 'true' : 'false'}
              aria-describedby={shown(editingGroup, 'prompt') === null ? 'dsh-po-group-prompt-hint' : 'dsh-po-group-prompt-hint dsh-po-group-prompt-error'}
              data-dsh-po-field="groupPrompt"
            />
            <p id="dsh-po-group-prompt-hint" className="dsh-po-hint">只在选用这个改写角色时生效，用来补充上面的通用规则。</p>
            {shown(editingGroup, 'prompt') === null ? null : <p id="dsh-po-group-prompt-error" role="alert" className="dsh-po-error">{shown(editingGroup, 'prompt')}</p>}
          </div>
          <div className="dsh-po-scene-editor-footer">
            {creating ? (
              <button type="button" className="dsh-po-btn is-outline is-small" onClick={onCancelNew} disabled={locked} data-dsh-po-action="cancel-new-group">取消新建</button>
            ) : (
              <button type="button" className="dsh-po-btn is-danger is-small" onClick={() => { onDelete(editingGroup.id) }} disabled={locked || groups.length <= 1} data-dsh-po-action="delete-group">删除改写角色</button>
            )}
            <span className="dsh-po-hint">{groups.length <= 1 ? '至少保留一个改写角色。' : creating ? '填写后点页面底部的「保存」创建。' : '修改后点页面底部的「保存」生效。'}</span>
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
          <span className="dsh-po-hint" data-dsh-po-preview-breakdown="">改写规则 {smartPreview.base} 字符 + 角色部分 {smartPreview.scenes} 字符（{smartPreview.sceneCount} 个改写角色）</span>
        </div>
        <div className="dsh-po-segmented" role="group" aria-label="提示词展示形式">
          <button type="button" aria-pressed={previewView === 'readable'} onClick={() => { onView('readable') }} data-dsh-po-preview-view="readable">可读文本</button>
          <button type="button" aria-pressed={previewView === 'raw'} onClick={() => { onView('raw') }} data-dsh-po-preview-view="raw">原始文本</button>
        </div>
      </div>
      <p className="dsh-po-hint">仅预览已保存设置生效后的完整提示词。</p>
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
      <p className="dsh-po-hint">只带入已完成的最近对话；当前草稿始终由 <code>{'{{input}}'}</code> 单独注入。</p>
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
 * atomic restore operation. The retired automatic-send flag is cleared together
 * with all prompt, career, reasoning and history settings. Retired workflow
 * fields are cleared in the same full restore for users upgrading from old versions.
 */
export const GLOBAL_DEFAULT_OPERATIONS = Object.freeze([
  Object.freeze({ op: 'set', path: Object.freeze(['optimizeBeforeSend']), value: false }),
  Object.freeze({ op: 'set', path: Object.freeze(['optimizeMouseButtonsSwapped']), value: false }),
  Object.freeze({ op: 'set', path: Object.freeze(['optimizeMouseStrategy']), value: '' }),
  Object.freeze({ op: 'set', path: Object.freeze(['optimizeMouseLeftAction']), value: DEFAULT_OPTIMIZE_MOUSE_ACTIONS.left }),
  Object.freeze({ op: 'set', path: Object.freeze(['optimizeMouseRightAction']), value: DEFAULT_OPTIMIZE_MOUSE_ACTIONS.right }),
  Object.freeze({ op: 'set', path: Object.freeze(['optimizeSendDelayMs']), value: DEFAULT_OPTIMIZE_SEND_DELAY_MS }),
  Object.freeze({ op: 'set', path: Object.freeze(['preSendOptimize']), value: false }),
  Object.freeze({ op: 'set', path: Object.freeze(['modelSource']), value: DEFAULT_MODEL_SOURCE }),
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
  optimizeBeforeSend: '旧版自动优化偏好',
  optimizeMouseButtonsSwapped: '旧版鼠标交换偏好',
  optimizeMouseStrategy: '旧版鼠标预设',
  optimizeMouseLeftAction: '左键动作',
  optimizeMouseRightAction: '右键动作',
  optimizeSendDelayMs: '发送前等待',
  preSendOptimize: '发送前优化',
  modelSource: '优化模型',
  reasoningEffort: '思考档位',
  selectedGroupId: '兼容的默认改写角色',
  systemPrompt: '改写规则',
  groupsJson: '改写角色',
  historyConfigJson: '历史消息',
  expertPrompt: '角色与工作规则',
})

export function PromptOptimizerSettings({ controller, form }) {
  const config = useFormSnapshot(form)
  const ready = config.status === 'ready' && config.value !== undefined
  const accepted = ready ? config.value : undefined
  const writable = ready && config.writable === true
  const acceptedMouseActions = ready ? normalizeOptimizeMouseActions({
    left: accepted.optimizeMouseLeftAction, right: accepted.optimizeMouseRightAction,
    legacyStrategy: accepted.optimizeMouseStrategy, legacySwapped: accepted.optimizeMouseButtonsSwapped === true,
  }) : { ...DEFAULT_OPTIMIZE_MOUSE_ACTIONS }
  const acceptedSendDelayMs = ready ? normalizeSendDelayMs(accepted.optimizeSendDelayMs) : DEFAULT_OPTIMIZE_SEND_DELAY_MS
  const acceptedModelSource = ready ? normalizeModelSource(accepted.modelSource) : ''
  const acceptedKey = ready
    ? [config.revision ?? '', acceptedModelSource, accepted.preSendOptimize === true, accepted.reasoningEffort, acceptedMouseActions.left, acceptedMouseActions.right, acceptedSendDelayMs, accepted.selectedGroupId, accepted.systemPrompt, accepted.expertPrompt, accepted.groupsJson, accepted.historyConfigJson].join('\u0001')
    : ''

  const [draft, setDraft] = useState(() => createSettingsDraft(accepted))
  const [saveState, setSaveState] = useState('idle')
  const [effortState, setEffortState] = useState({ status: 'loading', efforts: [], model: null, error: '', auxiliaryAvailable: undefined, effectiveSource: undefined, configuredSource: undefined })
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
    setEffortState(previous => ({ status: 'loading', efforts: previous.efforts, model: previous.model, error: '', auxiliaryAvailable: previous.auxiliaryAvailable, effectiveSource: previous.effectiveSource, configuredSource: previous.configuredSource }))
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
        const auxiliaryAvailable = typeof result?.auxiliaryAvailable === 'boolean' ? result.auxiliaryAvailable : undefined
        const effectiveSource = result?.effectiveSource === 'auxiliary' || result?.effectiveSource === 'primary' ? result.effectiveSource : undefined
        const configuredSource = typeof result?.modelSource === 'string' && result.modelSource !== '' ? result.modelSource : undefined
        setEffortState({ status: efforts.length > 0 ? 'ready' : 'unsupported', efforts, model, error: '', auxiliaryAvailable, effectiveSource, configuredSource })
      })
      .catch((error) => {
        if (!active || abort?.signal.aborted) return
        const message = typeof error?.message === 'string' && error.message.trim() !== '' ? error.message.trim() : UNAVAILABLE_EFFORTS_MESSAGE
        const code = typeof error?.code === 'string' && error.code !== '' ? error.code : ''
        setEffortState({ status: 'error', efforts: [], model: null, error: message, code })
      })
    return () => { active = false; abort?.abort() }
  }, [controller, effortReloadKey, acceptedModelSource])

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
  // One hint explains the effective model: an unsupported DSH version, an
  // exhausted auxiliary selection, or the resolved model itself. An older Host
  // that omits the metadata leaves the neutral description in place.
  const modelSourceHint = effortState.auxiliaryAvailable === false
    ? '当前 DSH 版本不支持辅助模型，已自动使用主模型。'
    : effortState.auxiliaryAvailable === true && effortState.effectiveSource === 'primary' && effortState.configuredSource === 'auxiliary'
      ? '未找到可用的辅助模型，已使用主模型。'
      : effortState.status === 'ready' && effortState.model !== null
        ? `当前生效：${effortState.model.name}（${effortState.effectiveSource === 'auxiliary' ? '辅助模型' : '主模型'}）`
        : '辅助模型取自 DSH 设置中的共享辅助模型；主模型为当前会话的模型。'

  const markEdited = useCallback(() => {
    setSaveState(previous => previous === 'saving' ? previous : 'idle')
    setResetFeedback(null)
  }, [])

  const editPrompt = useCallback((field, value) => {
    if (locked) return
    setDraft(previous => ({ ...previous, [field]: value }))
    markEdited()
  }, [locked, markEdited])

  const handleMouseActionChange = useCallback((side, event) => {
    if (locked) return
    const key = side === 'left' ? 'leftMouseAction' : 'rightMouseAction'
    setDraft(previous => ({ ...previous, [key]: event.target.value }))
    markEdited()
  }, [locked, markEdited])

  const handleSendDelayChange = useCallback((event) => {
    if (locked) return
    setDraft(previous => ({ ...previous, sendDelayMs: event.target.value }))
    markEdited()
  }, [locked, markEdited])

  const handleReasoningEffortChange = useCallback((event) => {
    if (locked) return
    const next = event.target.value
    if (!effortState.efforts.some(effort => effort.id === next)) return
    setDraft(previous => ({ ...previous, reasoningEffort: next }))
    markEdited()
  }, [effortState.efforts, locked, markEdited])

  const handleModelSourceChange = useCallback((event) => {
    if (locked) return
    setDraft(previous => ({ ...previous, modelSource: normalizeModelSource(event.target.value) }))
    markEdited()
  }, [locked, markEdited])

  const handlePreSendOptimizeToggle = useCallback(() => {
    if (locked) return
    setDraft(previous => ({ ...previous, preSendOptimize: previous.preSendOptimize !== true }))
    markEdited()
  }, [locked, markEdited])

  const patchHistory = useCallback((field, value) => {
    if (locked) return
    setDraft(previous => ({ ...previous, history: { ...previous.history, [field]: value } }))
    markEdited()
  }, [locked, markEdited])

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
      setResetFeedback({ tone: 'success', text: '已恢复默认设置。' })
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
    saveMessage = waitingForNewScene ? '请补全新建的改写角色名称和角色要求，或取消新建。' : '请先修正标出的问题，再保存。'
    saveTone = 'is-error'
  }

  const groupErrors = evaluation.errors
  return (
    <div className="dsh-po-settings" data-dsh-prompt-optimizer="settings">
      {!writable ? <p className="dsh-po-readonly" role="status">当前配置为只读，暂时无法修改或保存。</p> : null}

      <section className="dsh-po-section" data-dsh-po-section="inline" data-dsh-po-group="inline" aria-labelledby="dsh-po-inline-title">
        <div className="dsh-po-section-heading">
          <h3 className="dsh-po-section-title" id="dsh-po-inline-title">输入框优化</h3>
        </div>
        <div className="dsh-po-primary-grid" data-dsh-po-primary="">
          <div className="dsh-po-field" data-dsh-po-model-source-settings="">
            <label className="dsh-po-label" htmlFor="dsh-po-model-source">优化模型</label>
            <div className="dsh-po-control">
              <select
                id="dsh-po-model-source"
                className="dsh-po-select"
                value={draft.modelSource}
                onChange={handleModelSourceChange}
                disabled={locked}
                aria-describedby="dsh-po-model-source-hint"
                data-dsh-po-field="modelSource"
              >
                {MODEL_SOURCES.map(source => (
                  <option key={source.id} value={source.id}>
                    {source.label}{source.id === DEFAULT_MODEL_SOURCE ? '（默认）' : ''}
                  </option>
                ))}
              </select>
              <p id="dsh-po-model-source-hint" className="dsh-po-hint" data-dsh-po-model-source-hint="" data-dsh-po-effective-source={effortState.effectiveSource || undefined}>
                {modelSourceHint}
              </p>
            </div>
          </div>
          <div className="dsh-po-field" data-dsh-po-reasoning-settings="">
            <label className="dsh-po-label" htmlFor="dsh-po-reasoning-effort">思考档位</label>
            <div className="dsh-po-control">
              <div className="dsh-po-select-row">
                {effortState.status === 'ready' ? (
                  <select
                    id="dsh-po-reasoning-effort"
                    className="dsh-po-select"
                    value={chosenEffort}
                    onChange={handleReasoningEffortChange}
                    disabled={locked}
                    aria-invalid={savedEffortUnsupported ? 'true' : 'false'}
                    aria-describedby={savedEffortUnsupported ? 'dsh-po-reasoning-error' : undefined}
                    data-dsh-po-field="reasoningEffort"
                  >
                    {savedEffortUnsupported ? <option value={chosenEffort} disabled>已保存的档位（当前模型不支持）</option> : null}
                    {availableEfforts.map(effort => <option key={effort.id} value={effort.id}>{reasoningEffortLabel(effort)}</option>)}
                  </select>
                ) : null}
                <button
                  type="button"
                  className="dsh-po-btn is-text is-small dsh-po-refresh"
                  onClick={() => { setEffortReloadKey(previous => previous + 1) }}
                  disabled={effortState.status === 'loading'}
                  data-dsh-po-action="refresh-reasoning-efforts"
                >{effortState.status === 'loading' ? '读取中…' : '刷新'}</button>
              </div>
              {effortState.status !== 'ready' ? (
                <p
                  id="dsh-po-reasoning-efforts-status"
                  className={effortState.status === 'error' ? 'dsh-po-error' : 'dsh-po-hint'}
                  role={effortState.status === 'error' ? 'alert' : 'status'}
                  data-dsh-po-reasoning-status={effortState.status}
                  data-dsh-po-reasoning-code={effortState.code || undefined}
                >
                  {effortState.status === 'loading' ? '正在读取思考档位…'
                    : effortState.status === 'unsupported' ? '当前模型未公布思考档位，优化将沿用默认策略。'
                      : `${effortState.error}${effortState.code ? `（${effortState.code}）` : ''}`}
                </p>
              ) : null}
              {savedEffortUnsupported ? (
                <p id="dsh-po-reasoning-error" role="alert" className="dsh-po-error" data-dsh-po-reasoning-error="unsupported">当前模型不支持已保存的档位「{reasoningEffortLabel({ id: chosenEffort })}」，请改选；改选前后续优化会回退到最低可用档位。</p>
              ) : null}
            </div>
          </div>
          <div className="dsh-po-field">
            <label className="dsh-po-label" htmlFor="dsh-po-mouse-left">左键动作</label>
            <select
              id="dsh-po-mouse-left"
              className="dsh-po-select"
              value={draft.leftMouseAction}
              onChange={event => { handleMouseActionChange('left', event) }}
              disabled={locked}
              data-dsh-po-field="optimizeMouseLeftAction"
            >
              {OPTIMIZE_MOUSE_ACTIONS.map(action => <option key={action.id} value={action.id}>{action.label}</option>)}
            </select>
          </div>
          <div className="dsh-po-field">
            <label className="dsh-po-label" htmlFor="dsh-po-mouse-right">右键动作</label>
            <select
              id="dsh-po-mouse-right"
              className="dsh-po-select"
              value={draft.rightMouseAction}
              onChange={event => { handleMouseActionChange('right', event) }}
              disabled={locked}
              data-dsh-po-field="optimizeMouseRightAction"
            >
              {OPTIMIZE_MOUSE_ACTIONS.map(action => <option key={action.id} value={action.id}>{action.label}</option>)}
            </select>
          </div>
          <div className="dsh-po-field">
            <label className="dsh-po-label" htmlFor="dsh-po-send-delay">发送前等待（毫秒）</label>
            <input
              id="dsh-po-send-delay"
              className="dsh-po-input"
              type="number"
              inputMode="numeric"
              min="0"
              max={MAX_OPTIMIZE_SEND_DELAY_MS}
              step="100"
              value={draft.sendDelayMs}
              onChange={handleSendDelayChange}
              disabled={locked}
              aria-invalid={evaluation.sendDelayError ? 'true' : 'false'}
              aria-describedby={evaluation.sendDelayError ? 'dsh-po-send-delay-error' : undefined}
              data-dsh-po-field="optimizeSendDelayMs"
            />
            {evaluation.sendDelayError ? <p id="dsh-po-send-delay-error" role="alert" className="dsh-po-error">{evaluation.sendDelayError}</p> : null}
          </div>
          <div className="dsh-po-field" data-dsh-po-pre-send-settings="">
            <label className="dsh-po-label" htmlFor="dsh-po-pre-send-optimize">发送前优化</label>
            <div className="dsh-po-control">
              <button
                type="button"
                id="dsh-po-pre-send-optimize"
                role="switch"
                aria-checked={draft.preSendOptimize === true ? 'true' : 'false'}
                className="dsh-po-switch"
                disabled={locked}
                onClick={handlePreSendOptimizeToggle}
                aria-describedby="dsh-po-pre-send-hint"
                data-dsh-po-field="preSendOptimize"
              >
                <span className="dsh-po-switch-thumb" />
              </button>
              <p id="dsh-po-pre-send-hint" className="dsh-po-hint">开启后，发送未优化的草稿会先优化一次，再经「发送前等待」可取消等待条提交；已优化内容原样发送、不重复优化。等待毫秒数设为 0 即改写完成立即发送。默认关闭。</p>
            </div>
          </div>
        </div>
        <div className="dsh-po-disclosures">
          <Disclosure
            section="standard"
            title="改写规则"
            hint="所有改写角色共用的基础要求"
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
            hint="带入的最近对话与长度上限"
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
            title="改写角色"
            hint="管理内置与自定义改写角色"
            tag={enabledSceneCount === draft.groups.length ? `${draft.groups.length} 个改写角色` : `${enabledSceneCount} 个已启用 / ${draft.groups.length} 个改写角色`}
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
            hint="只读查看当前生效的完整改写提示词"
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
          <p className="dsh-po-hint">仅影响「提示词专家」会话模式。</p>
        </div>
        <div className="dsh-po-disclosures">
          <Disclosure
            section="expert-prompt"
            title="角色与工作规则"
            hint="定义该模式的身份、工作方式和输出习惯"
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
            <p id="dsh-po-reset-confirm-desc">将把插件的全局配置一次恢复为内置默认：清除旧版自动优化偏好，把「思考档位」恢复为默认低档（开启低档思考），把左键动作恢复为「仅优化」、右键动作恢复为「优化并发送」，把「发送前等待」恢复为 3000 毫秒，并把兼容的默认改写角色切回「智能匹配」；还原改写规则、历史消息参数、改写角色和提示词专家的角色与工作规则。尚未保存的修改也会丢失，此操作无法撤销。</p>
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
