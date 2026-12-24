import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { DEFAULT_PROMPT_GROUPS } from '../src/host/prompt-files.js'

async function loadUiSource() {
  const names = ['api.js', 'components.jsx', 'composer-busy.js', 'controller.js', 'index.jsx', 'prompt-assets.browser.js', 'prompt-assets.js', 'settings-draft.js', 'settings-styles.js', 'settings.jsx', 'smart-prompt-preview.js', 'styles.js', 'undo-shortcut.js']
  return (await Promise.all(names.map(name => readFile(new URL(`../src/client/${name}`, import.meta.url), 'utf8')))).join('\n')
}

async function loadDefinition() {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  let definition
  const sandbox = { window: { __ModuleLoader__: { load(value) { definition = value } } } }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  return definition
}

function fakeReact(stateOverrides = {}) {
  let stateIndex = 0
  return {
    Fragment: Symbol.for('react.fragment'),
    createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useRef: (value) => ({ current: value }),
    useState: (value) => { const index = stateIndex++; const initial = typeof value === 'function' ? value() : value; return [Object.hasOwn(stateOverrides, index) ? stateOverrides[index] : initial, () => {}] },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useEffect: () => {},
  }
}

test('browser bundle loads with the DSH module loader shape and exports apply/inject', async () => {
  const definition = await loadDefinition()
  assert.equal(definition.id, 'dsh-prompt-optimizer')
  assert.equal(typeof definition.factory, 'function')
  const exported = definition.factory((id) => {
    if (id === 'react') return fakeReact()
    assert.equal(id, '@deepseek-ai/dsh-client-ui-primitives/client')
    return { Toast: () => null, IconWarningOutlineRegular: () => null }
  })
  assert.equal(typeof exported.apply, 'function')
  assert.deepEqual([...exported.inject], ['slots', 'configForms', 'conversation', 'sessions'])
})

test('apply registers toolbar, in-composer busy overlay and Plugins-page settings; no dock row above', async () => {
  const definition = await loadDefinition()
  const exported = definition.factory(() => fakeReact())
  const registrations = []
  const effects = []
  const snapshot = { status: 'ready', writable: true, value: { systemPrompt: '规则', groupsJson: '' }, revision: 1 }
  const form = { subscribe: () => () => {}, getSnapshot: () => snapshot, set: async () => true }
  let formKey
  const ctx = {
    configForms: { get(key) { formKey = key; return form } },
    effect(fn) { const dispose = fn(); if (typeof dispose === 'function') effects.push(dispose) },
    slots: { inject(name, register) { register() }, register(options, component) { registrations.push({ options, component }); return () => {} } },
  }
  exported.apply(ctx)
  assert.equal(formKey, 'dsh-prompt-optimizer')
  assert.deepEqual(registrations.map(r => [r.options.name, r.options.id ?? r.options.key, r.options.order]), [
    ['conversation.input.right', 'prompt-optimizer', 20],
    ['conversation.input.overlay', 'prompt-optimizer-busy', 20],
    ['plugins.bundle.config', 'dsh-prompt-optimizer', undefined],
    ['shell.overlay', 'prompt-optimizer-toast', 20],
  ])
  assert.equal(registrations.some(r => r.options.name === 'conversation.input.dock'), false)
  const toolbarProps = {
    sessionId: 's1',
    useInput: (selector) => selector({ draft: '原文', phase: 'plain', occurrences: [] }),
    inputActions: { setDraft() {} },
  }
  const toolbarTree = registrations[0].component(toolbarProps)
  assert.equal(typeof toolbarTree.type, 'function')
  assert.equal(toolbarTree.type.name, 'PromptOptimizeToolbar')
  assert.equal(typeof toolbarTree.props.controller, 'object')
  assert.notEqual(toolbarTree.props.controller, null)
  const toolbarDump = JSON.stringify(toolbarTree.type(toolbarTree.props))
  assert.ok(toolbarDump.includes('dsh-po-toolbar'), 'toolbar renders through its actual React hook imports')
  for (const hook of ['optimize-gesture', 'data-dsh-po-gesture', 'data-dsh-po-mode":"optimize', 'aria-describedby', 'title":"左键：仅优化；右键：优化并发送。发送前等待 3 秒。', '流式结果实时显示在输入框中，可取消']) {
    assert.ok(toolbarDump.includes(hook), `toolbar exposes unified optimize control with hold-slide wiring: ${hook}`)
  }
  assert.equal(toolbarDump.includes('"type":"select"'), false, 'composer role dropdown is removed')
  // Product decision 2026-12-24: optimize button plus the pre-send switch each
  // contribute their element type and type="button" prop; nothing else icons in.
  assert.equal((toolbarDump.match(/"type":"button"/g) ?? []).length, 4, 'optimize button and pre-send switch only; no further icon buttons')
  assert.equal(toolbarDump.includes('"data-dsh-po-action":"auto"'), false, 'automatic optimization switch is removed from composer toolbar')
  const busyTree = registrations[1].component({ sessionId: 's1' })
  assert.equal(busyTree.type.name, 'PromptOptimizeBusyOverlay')
  assert.notEqual(busyTree.props.controller, null)
  assert.equal(busyTree.type({ ...busyTree.props, sessionId: 's1' }), null, 'idle composer is not covered')
  busyTree.props.controller.setState('s1', { status: 'loading', mode: 'manual', original: '原文' })
  assert.equal(busyTree.type({ ...busyTree.props, sessionId: 's1' }), null, 'manual refill leaves the editor available')
  busyTree.props.controller.setState('s1', { status: 'loading', mode: 'auto', original: '原文' })
  assert.equal(busyTree.type({ ...busyTree.props, sessionId: 's1' }), null, 'legacy auto mode no longer occupies or auto-sends')
  busyTree.props.controller.setState('s1', { status: 'loading', mode: 'send', original: '原文' })
  const busyElement = busyTree.type({ ...busyTree.props, sessionId: 's1' })
  const busyDump = JSON.stringify(busyElement)
  for (const text of ['正在优化提示词…', '完成后会自动发送', '取消优化并返回编辑', 'data-dsh-po-busy']) {
    assert.ok(busyDump.includes(text), `missing busy overlay content: ${text}`)
  }
  // Live SSE preview uses a compact cancel bar over the still-visible editor rather than an opaque full-card cover.
  busyTree.props.controller.setState('s1', { status: 'loading', mode: 'manual', streaming: true, preview: '正在生成的优化稿', original: '原文' })
  const previewDump = JSON.stringify(busyTree.type({ ...busyTree.props, sessionId: 's1' }))
  for (const text of ['dsh-po-preview-bar', 'data-dsh-po-busy":"preview"', '正在优化预览…', '完成后保留优化稿供选择', 'data-dsh-po-auto":"manual"', '取消优化并恢复原文']) {
    assert.ok(previewDump.includes(text), `missing streaming preview cancel bar: ${text}`)
  }
  // After a successful stream, send mode waits in a visible review countdown before native submit.
  busyTree.props.controller.setState('s1', { status: 'waiting-send', mode: 'send', original: '原文', optimized: '优化稿', changed: true, groupId: 'smart', delayMs: 3000, sendAt: Date.now() + 3000 })
  const waitingDump = JSON.stringify(busyTree.type({ ...busyTree.props, sessionId: 's1' }))
  for (const text of ['dsh-po-preview-bar is-waiting', 'data-dsh-po-busy":"waiting-send"', '秒后自动发送', '请确认优化稿', '取消后保留优化稿', '取消发送', 'dsh-po-wait-track', 'dsh-po-wait-fill']) {
    assert.ok(waitingDump.includes(text), `missing review countdown content: ${text}`)
  }
  busyTree.props.controller.setState('s1', { status: 'loading', mode: 'send', streaming: true, preview: '正在生成的优化稿', original: '原文' })
  const previewSendDump = JSON.stringify(busyTree.type({ ...busyTree.props, sessionId: 's1' }))
  for (const text of ['data-dsh-po-busy":"preview"', '完成后自动发送', 'data-dsh-po-auto":"send"', '取消优化并恢复原文']) {
    assert.ok(previewSendDump.includes(text), `missing send-mode streaming preview status: ${text}`)
  }
  const settingsTree = registrations[2].component({})
  assert.equal(settingsTree.type.name, 'PromptOptimizerSettings')
  assert.equal(typeof settingsTree.props.form.getSnapshot, 'function')
  for (const dispose of effects.reverse()) dispose()
})

test('stylesheet is scoped to the plugin prefix and honors reduced motion', async () => {
  const source = await readFile(new URL('../src/client/styles.js', import.meta.url), 'utf8')
  assert.match(source, /prefers-reduced-motion:reduce/)
  assert.doesNotMatch(source, /\.dsh-po-dock/)
  assert.equal(source.includes('.dsh-po-group{'), false, 'removed composer role dropdown styles are gone')
  assert.match(source, /\.dsh-po-mode-fan\{position:absolute;z-index:120/, 'fan is absolute inside the positioned toolbar rather than fixed inside DSH transformed seat')
  assert.match(source, /\.dsh-po-lock-anchor\{/)
  assert.match(source, /\.dsh-po-busy\{/)
  assert.doesNotMatch(source, /\.dsh-po-result/)
  assert.doesNotMatch(source, /(^|[}\n])\s*(button|textarea|body|\*)\s*\{/)
})

test('built browser bundle has no dock, notice, undo-time copy or result preview above the composer', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const uiSource = await loadUiSource()
  for (const removed of [
    'PromptOptimizeDock', 'conversation.input.dock', 'dsh-po-dock', '已优化并回填', '已自动优化并回填',
    '已自动优化并发送', 'ptask 参考：', 'ptask 已安装，未找到相关任务', '操作提示自动消失',
    'noticeDurationMs', 'useProjectContext', 'setProjectContext', '项目任务上下文',
  ]) {
    assert.equal(uiSource.includes(removed), false, `dock/notice artifact should be removed from client code: ${removed}`)
  }
  for (const kept of ['正在优化提示词…', '完成后会自动发送', '取消优化并返回编辑']) {
    assert.ok(source.includes(kept), `missing explicit optimize-and-send busy copy: ${kept}`)
  }
  for (const removed of ['撤销优化', '重试优化', '正在优化…点击取消', '"aria-label": "优化提示词"']) {
    assert.equal(source.includes(removed), false, `old separate sparkle/recovery icon copy is not shipped: ${removed}`)
  }
  assert.equal(uiSource.includes('dsh-po-result'), false)
  assert.equal(uiSource.includes('优化完成，已回填到输入框'), false)
  assert.equal(uiSource.includes('原文已保留，可继续编辑'), false)
})

test('built bundle exposes built-in roles, the explicit optimize button with hold-slide wiring, retired auto-flag cleanup and single-request behavior', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const uiSource = await loadUiSource()
  for (const text of ['优化', '正在优化预览…', '完成后保留优化稿供选择', '完成后自动发送', '取消优化并恢复原文', '选择改写角色并执行优化', '将按智能模式', '已选中', '左键：${describeMouseActionEffect(left)}；右键：${describeMouseActionEffect(right)}。${waits}', '发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒。', '优化并发送', '撤回本次优化，恢复原文。', 'canUndoRef', 'handleUndoResult', '左键动作', '右键动作', '关闭', '仅优化', '优化并发送', '发送前等待（毫秒）', '发送前优化', '新建改写角色', '恢复默认设置', '确认恢复全部默认', '改写规则', '角色与工作规则', '改写角色', '提示词预览', '智能匹配', '角色改写要求', '功能说明', '思考档位', '刷新']) {
    assert.ok(source.includes(text), `missing new UI text: ${text}`)
  }
  assert.equal(uiSource.includes('基础提示词'), false, 'old base-prompt wording is fully renamed to 智能提示词')
  for (const role of DEFAULT_PROMPT_GROUPS.map(group => group.label)) {
    assert.ok(source.includes(role), `missing built-in role in browser bundle: ${role}`)
  }
  for (const stale of ['提示词分组', '新建分组', '恢复内置分组', '恢复内置场景', '确认恢复内置', '已智能优化并发送', '新建场景', '编辑场景', '删除场景', '优化场景', '默认场景', '智能场景', '适用请求', '触发条件', 'groupTriggers']) {
    assert.equal(uiSource.includes(stale), false, `old UI text should be removed from client code: ${stale}`)
  }
  for (const unrequested of ['未选择场景', '仅通用规则', '全部场景', '通用场景', 'smart-v2', 'normalizeStoredSceneId']) {
    assert.equal(uiSource.includes(unrequested), false, `unrequested scene mode or suffix must not remain in client code: ${unrequested}`)
  }
  for (const removed of ['groupExclusions', '禁止条件', '命中任一项即不选本场景']) {
    assert.equal(uiSource.includes(removed), false, `removed exclusion or trigger UI must not remain in client code: ${removed}`)
  }
  // The composer ships exactly one text-labelled optimize button; the old
  // sparkle/recovery icon and role dropdown are gone from rendered UI and bundle.
  for (const removed of ['resolveToolbarAction', 'toolbarAction', 'handleToolbarPrimary', 'handleToolbarCancel', 'data-dsh-po-state', 'aria-label": "职业"', 'className: "dsh-po-group"', 'dsh-po-action-label']) {
    assert.equal(source.includes(removed), false, `removed role dropdown / sparkle icon artifact remains in bundle: ${removed}`)
  }
  assert.ok(source.includes('takeOverComposerCard'))
  assert.ok(source.includes('closest?.("[data-composer-overlay]")'))
  assert.ok(source.includes('event.key !== "Escape"'))
  assert.ok(source.includes('智能匹配'))
  assert.equal(source.includes('"aria-label": "场景"'), false)
  assert.equal(uiSource.includes('（全部职业）'), false)
  assert.ok(source.includes('dsh-po-scene-list'))
  // Enhancement levels and any client-side classifier logic are removed from the shipped bundle.
  assert.equal(uiSource.includes('enhancementLevel'), false)
  assert.equal(uiSource.includes('data-dsh-po-setting="enhancementLevel"'), false)
  assert.equal(uiSource.includes('补充力度已设为'), false)
  assert.equal(uiSource.includes('routePromptGroup'), false)
  assert.equal(source.includes('正在优化…'), false, 'old icon-button loading copy is removed')
  assert.equal(source.includes('正在优化提示词…'), true, 'explicit optimize-and-send busy overlay copy remains')
  // The old automatic-optimization switch artifacts stay retired; the opt-in
  // pre-send switch is a separate setting (preSendOptimize) with its own wiring.
  for (const removed of ['"data-dsh-po-action": "auto"', '"data-dsh-po-action": "settings-auto"', 'controller.setAuto(!autoEnabled)', '"aria-checked": autoEnabled', 'aria-label": "自动优化"', 'role: "switch",\n                aria-checked: draft.auto']) {
    assert.equal(source.includes(removed), false, `retired auto-optimization UI/controller artifact remains: ${removed}`)
  }
  for (const kept of ['"data-dsh-po-action": "optimize-gesture"', 'handleOptimizePointerDown', 'controller.optimizeAndSend(sessionId', 'mode: "send"']) {
    assert.ok(source.includes(kept), `missing explicit gesture/send wiring: ${kept}`)
  }
  assert.ok(source.includes('handleOptimizePointerMove') && source.includes('handleOptimizePointerUp') && source.includes('handleOptimizePointerCancel'))
  assert.ok(source.includes('data-dsh-po-mode-fan') && source.includes('dsh-po-mode-button'), 'expanded modes are individual positioned buttons')
  for (const kept of ['requestOptimizationStream', '/optimize/stream', 'text/event-stream', 'optimizeStreaming', 'onPreview', 'restorePreview', '正在优化预览…', 'dsh-po-preview-bar', 'suppressContextMenuRef', 'onContextMenuCapture', 'scheduleContextMenuReset', 'event.stopImmediatePropagation()', 'describeOptimizeButton', 'describeRoleOption', 'formatWaitSeconds', '发送前等待 ${formatWaitSeconds(sendDelayMs)} 秒', 'data-dsh-po-mode', 'canUndoRef.current', 'controller.undo(sessionId, readActions())']) {
    assert.ok(source.includes(kept), `missing SSE preview/cancel wiring in shipped client: ${kept}`)
  }
  for (const removed of ['PRESS_SLOP_PX', 'REVEAL_UP_PX', 'CANCEL_BACK_PX', 'fanTouched', '已展开模式按钮，继续滑动到某个按钮后松开', '松开以优化并发送']) {
    assert.equal(source.includes(removed), false, `old directional up-slide/auto-send-only gesture artifact remains: ${removed}`)
  }
  for (const removed of ['data-dsh-po-gesture-picker', 'dsh-po-mode-picker', 'dsh-po-mode-option', 'role: "listbox"', 'role: "option"']) {
    assert.equal(source.includes(removed), false, `old single-list/ordinary-menu rendering is gone: ${removed}`)
  }
  assert.equal(uiSource.includes('shouldOccupyComposer(state)') && uiSource.includes("state.mode === 'send'") && uiSource.includes('state.streaming === true'), true)
  // No separate direct-send preference or obsolete copy remains in the client.
  assert.equal(uiSource.includes('"data-dsh-po-action": "settings-autosend"'), false)
  assert.equal(uiSource.includes('优化后直接发送'), false)
  assert.equal(uiSource.includes('autoSendOptimized'), false)
  // One-shot guard and composer-scoped Ctrl+Z handler are present in the shipped client.
  assert.ok(source.includes('已按智能匹配优化，修改内容后可再次优化'))
  assert.ok(source.includes('runMouseButtonAction'))
  assert.ok(source.includes('mouseButtonAction(mouseActionsRef.current'))
  assert.ok(source.includes('optimizeMouseLeftAction') && source.includes('optimizeMouseRightAction') && source.includes('optimizeSendDelayMs'))
  assert.ok(source.includes('waiting-send') && source.includes('completePendingSend') && source.includes('取消自动发送并保留优化稿'))
  assert.equal(uiSource.includes('（全部职业）'), false, 'smart role label must stay plain without an added suffix')
  assert.equal(uiSource.includes('（仅通用规则）'), false)
  assert.ok(source.includes('window.addEventListener("keydown", onKeyDown, true)'))
  assert.ok(source.includes('controller.undo(sessionId, readActions())'))
  // Smart matching remains the virtual routing choice; a concrete role injects only itself.
  for (const text of ['智能匹配', DEFAULT_PROMPT_GROUPS[0].label, '已恢复默认设置', '清除旧版自动优化偏好', '切回「智能匹配」', '点击编辑；停用后不参与优化']) {
    assert.ok(source.includes(text), `missing role UI text: ${text}`)
  }
  for (const oldLabel of ['自动判断（默认）', '场景：自动判断', '恢复为「自动判断」', '当前优化模式仍为「自动判断」']) {
    assert.equal(uiSource.includes(oldLabel), false, `old smart-scene label should be removed from client code: ${oldLabel}`)
  }
  for (const text of ['由优化模型根据内容选择合适场景', '智能优化']) {
    assert.equal(uiSource.includes(text), false, `stale smart-mode copy should be removed from client code: ${text}`)
  }
  const components = await readFile(new URL('../src/client/components.jsx', import.meta.url), 'utf8')
  assert.equal(components.includes('<select'), false, 'composer component renders no role dropdown')
  assert.equal(components.includes("{ id: SMART_GROUP_ID, label"), false, 'smart mode is never inserted into popped role options')
  assert.equal(components.includes('SMART_GROUP_LABEL'), false, 'popped buttons and live hints no longer present smart as a selectable option')
  assert.equal(components.includes('data-dsh-po-action="group"'), false)
  assert.ok(components.includes('function UndoIcon') && components.includes('canUndo ? <UndoIcon /> : <SparklesIcon />'), 'the same sole button swaps its icon and label to undo for an unsent result')
  assert.equal(components.includes('dsh-po-action-label'), false)
  assert.equal(components.includes('（全部职业）'), false)
  assert.equal(components.includes('未选择职业'), false)
  assert.ok(source.includes('serializePromptGroups(normalizedGroups)'))
})

test('redesigned settings ship the plain-language labels, native form structure and no old decorative-card vocabulary', async () => {
  const [bundle, settings, components] = await Promise.all([
    readFile(new URL('../client.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/client/settings.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/client/components.jsx', import.meta.url), 'utf8'),
  ])
  const uiSource = await loadUiSource()
  for (const text of [
    '输入框优化', '统一跟随 DSH 设置', '左键动作', '右键动作', '仅优化', '优化并发送', '发送前等待（毫秒）',
    '改写规则', '所有改写角色共用的基础要求', '历史消息', '带入的最近对话与长度上限', '最近轮数', '员工回复默认保留字数', '自动放宽阈值', '老板消息标识', '员工消息标识', '改写角色', '管理内置与自定义改写角色', '提示词预览', '只读查看当前生效的完整改写提示词',
    '提示词专家', '仅影响「提示词专家」会话模式。', '角色与工作规则', '定义该模式的身份、工作方式和输出习惯', '恢复插件的全部默认设置？', '恢复默认设置失败', '内置默认', '已自定义',
  ]) assert.ok(bundle.includes(text), `missing redesigned settings text: ${text}`)
  assert.ok(settings.includes('data-dsh-po-primary=""') && settings.includes('className="dsh-po-primary-grid"'), 'primary choices share the native responsive form grid')
  assert.ok(settings.includes("handleMouseActionChange('left', event)") && settings.includes("handleMouseActionChange('right', event)"), 'left and right selects update independent draft fields')
  for (const removedHint of ['InfoIcon', 'data-dsh-po-info', 'dsh-po-sr-only', '优化按钮使用说明', 'toggle-usage', 'dsh-po-usage', '鼠标按键分工', '优化按钮鼠标策略', '左键仅优化，右键无效果', '左键仅优化，右键优化发送', '左键优化并发送，右键仅优化', '不启用', '默认 low（开启低档思考）', '仅决定优化完成后的处理，不影响如何选择职业。']) {
    assert.equal(settings.includes(removedHint), false, `removed tooltip/usage clutter must not remain: ${removedHint}`)
  }
  for (const oldRoleText of ['优化职业', '职业名称', '职业改写要求', '新建职业', '编辑职业', '删除职业', '未命名职业', '内置职业', '自定义职业']) {
    assert.equal(settings.includes(oldRoleText), false, `old career wording is fully renamed in settings: ${oldRoleText}`)
  }
  assert.ok(settings.includes('title={hint}'), 'remaining complex disclosures may still keep a one-line hover hint')
  assert.equal(settings.includes('data-dsh-po-default-scene'), false, 'the retired default-career selector is not rendered')
  for (const jargon of ['提示词专家提示词', '「智能场景」融合提示词', '总占用', '原文注入段由程序自动追加', 'dsh-po-settings-hero', 'dsh-po-settings-card', 'dsh-po-section-icon', '触发条件', '适用请求', 'groupTriggers', 'is-triggers']) {
    assert.equal(uiSource.includes(jargon), false, `obsolete settings design or jargon remains in client code: ${jargon}`)
    assert.equal(settings.includes(jargon), false, `obsolete settings source copy remains: ${jargon}`)
  }
  for (const obsolete of ['PromptGroupsManager', 'PromptExpertPromptEditor', 'ReadablePromptBlock', 'dsh-po-settings-hero']) {
    assert.equal(components.includes(obsolete), false, `old settings code was left behind in composer source: ${obsolete}`)
  }
  assert.equal(uiSource.includes('dsh-po-settings-hero'), false)
  assert.equal(bundle.includes('dsh-po-preview-total'), true)
  assert.ok(bundle.includes('仅预览已保存设置生效后的完整提示词。'))
  for (const retired of ['迭代评测设置', '默认迭代档位', '免打扰自动运行', '最坏调用数', '轻量快筛', 'dsh-po-iteration-', 'settings-auto-iterate', 'promptExpertIterationPolicy']) {
    assert.equal(bundle.includes(retired), false, `withdrawn workflow copy or hook ships in the client: ${retired}`)
    assert.equal(uiSource.includes(retired), false, `withdrawn workflow copy or hook remains in client source: ${retired}`)
  }
  for (const retired of ['迭代评测设置', '默认迭代档位', '免打扰自动运行', '最坏调用数', '轻量快筛', 'draft.iterationProfileId', 'casesMax', 'handleIterationChoice', 'handleAutoIterate', 'data-dsh-po-profile']) {
    assert.equal(settings.includes(retired), false, `withdrawn workflow UI remains in settings source: ${retired}`)
  }
  for (const resetOnly of ['iterationProfilesJson', 'iterationProfileId', 'autoIterateWithoutAsking']) {
    assert.equal(bundle.includes(resetOnly), true, `retired config key stays parseable and is only cleared by the full restore: ${resetOnly}`)
    assert.equal(settings.split(resetOnly).length - 1, 1, `${resetOnly} appears only in the global default operations, never in an editable control`)
  }
  assert.ok(settings.includes("from './settings.jsx'") === false)
  assert.ok((await readFile(new URL('../src/client/index.jsx', import.meta.url), 'utf8')).includes("from './settings.jsx'"))
  for (const field of ['groupLabel', 'groupDescription', 'groupPrompt', 'preSendOptimize', 'optimizeMouseLeftAction', 'optimizeMouseRightAction', 'optimizeSendDelayMs']) {
    assert.ok(bundle.includes(`"data-dsh-po-field": "${field}"`), `missing editable field: ${field}`)
  }
  assert.equal(settings.includes('data-dsh-po-field="selectedGroupId"'), false, 'the legacy default-role selector is no longer a primary settings control')
  assert.equal(settings.includes('data-dsh-po-field="optimizeMouseButtonsSwapped"'), false, 'the retired boolean is not editable')
  assert.equal(settings.includes('data-dsh-po-field="optimizeMouseStrategy"'), false, 'the retired preset selector is replaced by two independent action selects')
  assert.ok(bundle.includes('data-dsh-po-primary') && settings.includes('dsh-po-primary-grid'), 'two primary controls share the native form-grid row')
  for (const removedField of ['groupTriggers', 'triggersText']) assert.equal(bundle.includes(removedField), false, `removed trigger field must not ship: ${removedField}`)
  assert.ok(settings.includes('data-dsh-po-field={field}') && settings.includes('field="systemPrompt"') && settings.includes('field="expertPrompt"'), 'both prompt editors expose their data field hooks')
  assert.equal(bundle.includes('"data-dsh-po-action": "settings-reasoning-restriction"'), false, 'no independent thinking toggle ships')
  assert.equal(bundle.includes('reasoningRestrictionEnabled'), false, 'the retired independent toggle flag is absent from the client')
  // The plugin's own model/effort pickers are withdrawn: the optimizer follows
  // DSH's shared auxiliary selection, so no selection UI or efforts fetch ships.
  for (const removedUi of ['dsh-po-model-source', 'dsh-po-reasoning', 'refresh-reasoning-efforts', 'loadReasoningEfforts', 'requestReasoningEfforts', 'reasoning-efforts', 'MODEL_SOURCES', 'EFFORT_LABELS', 'reasoningEffortLabel', 'dsh-po-select-row', 'dsh-po-refresh']) {
    assert.equal(bundle.includes(removedUi), false, `retired model/effort selection artifact ships in the client: ${removedUi}`)
    assert.equal(settings.includes(removedUi), false, `retired model/effort selection artifact remains in settings source: ${removedUi}`)
  }
  assert.equal(settings.includes('data-dsh-po-field="modelSource"'), false, 'the retired model source is not an editable control')
  assert.equal(settings.includes('data-dsh-po-field="reasoningEffort"'), false, 'the retired effort is not an editable control')
  for (const action of ['optimize-gesture', 'edit-group', 'toggle-group', 'new-group', 'delete-group', 'save-settings', 'restore-defaults']) {
    assert.ok(bundle.includes(`"data-dsh-po-action": "${action}"`), `missing interaction hook: ${action}`)
  }
  for (const action of ['toggle-standard', 'toggle-history', 'toggle-scenes', 'toggle-expert-prompt', 'toggle-preview']) {
    assert.ok(settings.includes(`action="${action}"`) && bundle.includes(`"${action}"`), `missing disclosure interaction hook: ${action}`)
  }
  assert.equal(settings.includes('toggle-usage') || bundle.includes('"toggle-usage"') || bundle.includes('"data-dsh-po-section": "usage"'), false, 'the entire usage disclosure is removed')
  for (const action of ['toggle-iteration', 'settings-auto-iterate', 'new-iteration-profile', 'delete-iteration-profile']) {
    assert.equal(settings.includes(`action="${action}"`) || settings.includes(`'${action}'`) || bundle.includes(`"${action}"`), false, `withdrawn workflow hook remains: ${action}`)
  }
  assert.ok(bundle.includes('dsh-po-history-settings') && bundle.includes('historyConfigJson'), 'configurable history panel and storage key ship in the browser bundle')
  assert.ok(settings.includes("'cancel-new-group' : 'close-group'") && bundle.includes('"cancel-new-group"') && bundle.includes('"close-group"'), 'role editor open/close actions stay addressable')
})

test('settings CSS is scoped, token-only and mirrors built-in plugin form styling', async () => {
  const css = await readFile(new URL('../src/client/settings-styles.js', import.meta.url), 'utf8')
  assert.match(css, /font-size:13px/)
  assert.match(css, /\.dsh-po-switch\{[^}]*width:36px;height:20px/m)
  assert.match(css, /\.dsh-po-switch\[aria-checked="true"\]\{background:var\(--dsw-alias-brand-primary\)\}/)
  assert.match(css, /\.dsh-po-select,\.dsh-po-input,\.dsh-po-textarea\{[^}]*background:var\(--dsw-alias-bg-layer-3\)/s)
  assert.ok(css.includes('.dsh-po-select[aria-invalid="true"]'), 'invalid reasoning selections share the native error border')
  assert.match(css, /\.dsh-po-btn\.is-save\{[^}]*background:var\(--dsw-alias-label-primary\);color:var\(--dsw-alias-bg-layer-3\)/s)
  assert.match(css, /\.dsh-po-disclosure-head\{[^}]*background:transparent/s)
  assert.match(css, /@media \(hover:hover\)/)
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/)
  assert.equal(css.includes('dsh-po-iteration'), false, 'styles for the withdrawn iteration editor are removed')
  for (const removed of ['.dsh-po-usage', '.dsh-po-info', '.dsh-po-sr-only', '.dsh-po-label-line', '.dsh-po-disclosure-hint']) {
    assert.equal(css.includes(removed), false, `removed hint/usage style must not ship: ${removed}`)
  }
  assert.equal(/#[0-9a-fA-F]{3,8}\b|rgba?\(/u.test(css), false, 'settings CSS uses DSH theme tokens instead of literal colors')
  for (const forbidden of ['.dsh-po-settings-card{', '.dsh-po-settings-hero{', '.dsh-po-section-icon{', 'background:linear-gradient', 'box-shadow:0 0 0 3px']) {
    assert.equal(css.includes(forbidden), false, `old decorative style remains: ${forbidden}`)
  }
  const sources = await Promise.all(['settings.jsx', 'settings-styles.js', 'settings-draft.js'].map(name => readFile(new URL(`../src/client/${name}`, import.meta.url), 'utf8')))
  for (const source of sources) {
    assert.equal(source.includes('@deepseek-ai/dsh-client-ui-'), false, 'settings UI does not import Harness Client packages')
    assert.equal(/from ['"]react-dom|from ['"]@deepseek-ai/.test(source), false)
  }
})
