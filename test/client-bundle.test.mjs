import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { DEFAULT_PROMPT_GROUPS } from '../src/host/prompt-files.js'

async function loadUiSource() {
  const names = ['api.js', 'components.jsx', 'composer-busy.js', 'controller.js', 'index.jsx', 'prompt-assets.browser.js', 'prompt-assets.js', 'settings-draft.js', 'settings-styles.js', 'settings.jsx', 'smart-prompt-preview.js', 'styles.js', 'toolbar-action.js', 'undo-shortcut.js']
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
    assert.equal(id, 'react')
    return fakeReact()
  })
  assert.equal(typeof exported.apply, 'function')
  assert.deepEqual([...exported.inject], ['slots', 'configForms', 'conversation', 'sessions'])
})

test('apply registers toolbar, in-composer busy overlay and Plugins-page settings; no dock row above', async () => {
  const definition = await loadDefinition()
  const exported = definition.factory(() => fakeReact())
  const registrations = []
  const effects = []
  const snapshot = { status: 'ready', writable: true, value: { optimizeBeforeSend: false, systemPrompt: '规则' }, revision: 1 }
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
  assert.ok(toolbarDump.includes('优化提示词'), 'toolbar exposes the manual optimization action')
  const busyTree = registrations[1].component({ sessionId: 's1' })
  assert.equal(busyTree.type.name, 'PromptOptimizeBusyOverlay')
  assert.notEqual(busyTree.props.controller, null)
  assert.equal(busyTree.type({ ...busyTree.props, sessionId: 's1' }), null, 'idle composer is not covered')
  busyTree.props.controller.setState('s1', { status: 'loading', mode: 'manual', original: '原文' })
  assert.equal(busyTree.type({ ...busyTree.props, sessionId: 's1' }), null, 'manual refill leaves the editor available')
  busyTree.props.controller.setState('s1', { status: 'loading', mode: 'auto', original: '原文' })
  const busyElement = busyTree.type({ ...busyTree.props, sessionId: 's1' })
  const busyDump = JSON.stringify(busyElement)
  for (const text of ['正在优化提示词…', '完成后会自动发送', '取消优化并返回编辑', 'data-dsh-po-busy']) {
    assert.ok(busyDump.includes(text), `missing busy overlay content: ${text}`)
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
  assert.match(source, /\.dsh-po-group\{/)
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
  for (const kept of ['优化提示词', '撤销优化', '重试优化', '正在优化…点击取消']) {
    assert.ok(source.includes(kept), `missing icon-only state copy: ${kept}`)
  }
  assert.equal(uiSource.includes('dsh-po-result'), false)
  assert.equal(uiSource.includes('优化完成，已回填到输入框'), false)
  assert.equal(uiSource.includes('原文已保留，可继续编辑'), false)
})

test('built bundle exposes the built-in roles plus smart matching, role selector labels, the auto-optimize switch and single-request behavior', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const uiSource = await loadUiSource()
  for (const text of ['优化提示词', '发送前自动优化', '新建职业', '恢复默认设置', '确认恢复全部默认', '改写规则', '角色与工作规则', '优化职业', '提示词预览', '智能匹配', '职业改写要求', '功能说明', '思考档位限制', '默认 low（开启低档思考）', '选择「关闭」可关闭思考', '刷新档位']) {
    assert.ok(source.includes(text), `missing new UI text: ${text}`)
  }
  assert.equal(uiSource.includes('基础提示词'), false, 'old base-prompt wording is fully renamed to 智能提示词')
  for (const role of DEFAULT_PROMPT_GROUPS.map(group => group.label)) {
    assert.ok(source.includes(role), `missing built-in role in browser bundle: ${role}`)
  }
  for (const stale of ['发送前优化', '提示词分组', '新建分组', '恢复内置分组', '恢复内置场景', '确认恢复内置', '已智能优化并发送', '新建场景', '编辑场景', '删除场景', '优化场景', '默认场景', '智能场景', '适用请求', '触发条件', 'groupTriggers']) {
    assert.equal(uiSource.includes(stale), false, `old UI text should be removed from client code: ${stale}`)
  }
  for (const unrequested of ['未选择场景', '仅通用规则', '全部场景', '通用场景', 'smart-v2', 'normalizeStoredSceneId']) {
    assert.equal(uiSource.includes(unrequested), false, `unrequested scene mode or suffix must not remain in client code: ${unrequested}`)
  }
  for (const removed of ['groupExclusions', '禁止条件', '命中任一项即不选本场景']) {
    assert.equal(uiSource.includes(removed), false, `removed exclusion or trigger UI must not remain in client code: ${removed}`)
  }
  // The manual button is icon-only: no visible label node, while title/aria-label keep the hover text.
  assert.equal(source.includes('dsh-po-action-label'), false)
  assert.ok(source.includes('resolveToolbarAction'))
  assert.ok(source.includes('const toolbarAction = resolveToolbarAction({'))
  assert.ok(source.includes('handleToolbarPrimary'))
  assert.ok(source.includes('toolbarAction.icon === "undo"'))
  assert.ok(source.includes('撤销优化（恢复为优化前的原始文本）'))
  assert.ok(source.includes('重试优化'))
  assert.ok(source.includes('正在优化…点击取消'))
  assert.ok(source.includes('takeOverComposerCard'))
  assert.ok(source.includes('closest?.("[data-composer-overlay]")'))
  assert.ok(source.includes('event.key !== "Escape"'))
  assert.ok(source.includes('controller.retry(sessionId, readActions())'))
  assert.ok(source.includes('handleToolbarCancel'))
  assert.ok(source.includes('data-dsh-po-state'))
  assert.ok(source.includes('"aria-label": toolbarAction.label'))
  assert.match(source, /className:\s*"dsh-po-group"/)
  assert.ok(source.includes('"aria-label": "职业"'))
  assert.ok(source.includes('智能匹配'))
  assert.equal(source.includes('"aria-label": "场景"'), false)
  assert.equal(uiSource.includes('（默认）'), false, 'default annotations should not be shown in the client UI')
  assert.ok(source.includes('dsh-po-scene-list'))
  // Enhancement levels and any client-side classifier logic are removed from the shipped bundle.
  assert.equal(uiSource.includes('enhancementLevel'), false)
  assert.equal(uiSource.includes('data-dsh-po-setting="enhancementLevel"'), false)
  assert.equal(uiSource.includes('补充力度已设为'), false)
  assert.equal(uiSource.includes('routePromptGroup'), false)
  assert.equal(source.includes('正在优化…'), true)
  // 自动优化 is a real composer switch and the settings-page switch stays synchronized through the controller.
  assert.ok(source.includes('"data-dsh-po-action": "auto"'))
  assert.ok(source.includes('role: "switch"'))
  assert.ok(source.includes('"aria-checked": autoEnabled'))
  assert.ok(source.includes('controller.setAuto(!autoEnabled)'))
  assert.ok(source.includes('"aria-label": "自动优化"'))
  assert.ok(source.includes('"data-dsh-po-action": "settings-auto"'))
  // No separate direct-send preference or obsolete copy remains in the client.
  assert.equal(uiSource.includes('"data-dsh-po-action": "settings-autosend"'), false)
  assert.equal(uiSource.includes('优化后直接发送'), false)
  assert.equal(uiSource.includes('autoSendOptimized'), false)
  // One-shot guard and composer-scoped Ctrl+Z handler are present in the shipped client.
  assert.ok(source.includes('已按当前职业优化，修改内容或切换职业后可再次优化'))
  assert.ok(source.includes('职业：智能匹配。不用先选，优化器会按主要交付物选最匹配的一个职业。'))
  assert.ok(source.includes('`职业：${selectedGroup.label}。功能说明：${selectedGroup.description || "未填写说明"}`'))
  assert.equal(uiSource.includes('（全部职业）'), false, 'smart role label must stay plain without an added suffix')
  assert.equal(uiSource.includes('（仅通用规则）'), false)
  assert.ok(source.includes('window.addEventListener("keydown", onKeyDown, true)'))
  assert.ok(source.includes('controller.undo(sessionId, readActions())'))
  // Smart matching remains the virtual routing choice; a concrete role injects only itself.
  for (const text of ['智能匹配', DEFAULT_PROMPT_GROUPS[0].label, '已恢复默认设置', '关闭自动优化', '切回「智能匹配」', '点击即可编辑']) {
    assert.ok(source.includes(text), `missing role UI text: ${text}`)
  }
  for (const oldLabel of ['自动判断（默认）', '场景：自动判断', '恢复为「自动判断」', '当前优化模式仍为「自动判断」']) {
    assert.equal(uiSource.includes(oldLabel), false, `old smart-scene label should be removed from client code: ${oldLabel}`)
  }
  for (const text of ['由优化模型根据内容选择合适场景', '智能优化']) {
    assert.equal(uiSource.includes(text), false, `stale smart-mode copy should be removed from client code: ${text}`)
  }
  const components = await readFile(new URL('../src/client/components.jsx', import.meta.url), 'utf8')
  const smartOption = components.indexOf('<option value={SMART_GROUP_ID}>{SMART_GROUP_LABEL}</option>')
  const realOptions = components.indexOf('{enabledGroups.map(group => <option key={group.id} value={group.id} title={group.description}>{group.label}</option>)}')
  assert.ok(smartOption > 0 && realOptions > smartOption, 'composer lists only the plain smart choice followed by enabled real roles')
  assert.equal(components.includes('<option value={NO_SCENE_GROUP_ID}'), false)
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
    '输入框优化', '发送前自动优化', '思考档位限制', '默认 low（开启低档思考）', '选择「关闭」可关闭思考', '刷新档位', '默认职业', '改写规则', '历史消息', '最近轮数', '员工回复默认保留字数', '自动放宽阈值', '老板消息标识', '员工消息标识', '优化职业', '提示词预览',
    '提示词专家', '角色与工作规则', '只影响「提示词专家」会话模式，不影响输入框的 ✦ 内联优化', '恢复插件的全部默认设置？', '恢复默认设置失败', '内置默认', '已自定义',
  ]) assert.ok(bundle.includes(text), `missing redesigned settings text: ${text}`)
  assert.ok(settings.includes('{SMART_GROUP_LABEL}（推荐）'), 'smart matching is marked as the recommended default')
  for (const jargon of ['提示词专家提示词', '「智能场景」融合提示词', '总占用', '原文注入段由程序自动追加', 'dsh-po-settings-hero', 'dsh-po-settings-card', 'dsh-po-section-icon', '触发条件', '适用请求', 'groupTriggers', 'is-triggers']) {
    assert.equal(uiSource.includes(jargon), false, `obsolete settings design or jargon remains in client code: ${jargon}`)
    assert.equal(settings.includes(jargon), false, `obsolete settings source copy remains: ${jargon}`)
  }
  for (const obsolete of ['PromptGroupsManager', 'PromptExpertPromptEditor', 'ReadablePromptBlock', 'dsh-po-settings-hero']) {
    assert.equal(components.includes(obsolete), false, `old settings code was left behind in composer source: ${obsolete}`)
  }
  assert.equal(uiSource.includes('dsh-po-settings-hero'), false)
  assert.equal(bundle.includes('dsh-po-preview-total'), true)
  assert.ok(bundle.includes('按已保存设置合并后的提示词'))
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
  for (const field of ['groupLabel', 'groupDescription', 'groupPrompt', 'selectedGroupId', 'reasoningEffort']) {
    assert.ok(bundle.includes(`"data-dsh-po-field": "${field}"`), `missing editable field: ${field}`)
  }
  for (const removedField of ['groupTriggers', 'triggersText']) assert.equal(bundle.includes(removedField), false, `removed trigger field must not ship: ${removedField}`)
  assert.ok(settings.includes('data-dsh-po-field={field}') && settings.includes('field="systemPrompt"') && settings.includes('field="expertPrompt"'), 'both prompt editors expose their data field hooks')
  assert.equal(bundle.includes('"data-dsh-po-action": "settings-reasoning-restriction"'), false, 'the effort dropdown is the only control; no independent thinking toggle ships')
  assert.equal(bundle.includes('reasoningRestrictionEnabled'), false, 'the retired independent toggle flag is absent from the client')
  for (const action of ['settings-auto', 'refresh-reasoning-efforts', 'edit-group', 'toggle-group', 'new-group', 'delete-group', 'save-settings', 'restore-defaults']) {
    assert.ok(bundle.includes(`"data-dsh-po-action": "${action}"`), `missing interaction hook: ${action}`)
  }
  for (const action of ['toggle-standard', 'toggle-history', 'toggle-scenes', 'toggle-expert-prompt', 'toggle-preview']) {
    assert.ok(settings.includes(`action="${action}"`) && bundle.includes(`"${action}"`), `missing disclosure interaction hook: ${action}`)
  }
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
