import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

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
  for (const removed of [
    'PromptOptimizeDock', 'conversation.input.dock', 'dsh-po-dock', '已优化并回填', '已自动优化并回填',
    '已自动优化并发送', 'ptask 参考：', 'ptask 已安装，未找到相关任务', '操作提示自动消失',
    'noticeDurationMs', 'useProjectContext', 'setProjectContext', '项目任务上下文',
  ]) {
    assert.equal(source.includes(removed), false, `dock/notice artifact should be removed: ${removed}`)
  }
  for (const kept of ['优化提示词', '撤销优化', '重试优化', '正在优化…点击取消']) {
    assert.ok(source.includes(kept), `missing icon-only state copy: ${kept}`)
  }
  assert.equal(source.includes('dsh-po-result'), false)
  assert.equal(source.includes('优化完成，已回填到输入框'), false)
  assert.equal(source.includes('原文已保留，可继续编辑'), false)
})

test('built bundle exposes six scenes plus smart, the original scene selector labels, the auto-optimize switch and single-request behavior', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  for (const text of ['优化提示词', '自动优化', '场景', '新建场景', '恢复默认', '确认恢复默认？', '智能提示词', '融合提示词']) {
    assert.ok(source.includes(text), `missing new UI text: ${text}`)
  }
  assert.equal(source.includes('基础提示词'), false, 'old base-prompt wording is fully renamed to 智能提示词')
  for (const scene of ['需求拆解', 'UI/UE设计', '代码开发', '软件测试', '运维保障', '同事与领导沟通']) {
    assert.ok(source.includes(scene), `missing built-in scene in browser bundle: ${scene}`)
  }
  for (const stale of ['发送前优化', '提示词分组', '新建分组', '恢复内置分组', '恢复内置场景', '确认恢复内置', '已智能优化并发送']) {
    assert.equal(source.includes(stale), false, `old UI text should be removed: ${stale}`)
  }
  for (const unrequested of ['未选择场景', '仅通用规则', '全部场景', '通用场景', 'smart-v2', 'normalizeStoredSceneId']) {
    assert.equal(source.includes(unrequested), false, `unrequested scene mode or suffix must not remain in browser bundle: ${unrequested}`)
  }
  for (const removed of ['groupExclusions', '禁止条件', '命中任一项即不选本场景']) {
    assert.equal(source.includes(removed), false, `removed exclusion UI must not remain in browser bundle: ${removed}`)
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
  assert.ok(source.includes('"aria-label": "场景"'))
  assert.ok(source.includes('智能场景'))
  assert.equal(source.includes('（默认）'), false, 'default annotations should not be shown in the client UI')
  assert.ok(source.includes('dsh-po-scene-guide'))
  // Enhancement levels and any client-side classifier logic are removed from the shipped bundle.
  assert.equal(source.includes('enhancementLevel'), false)
  assert.equal(source.includes('data-dsh-po-setting="enhancementLevel"'), false)
  assert.equal(source.includes('补充力度已设为'), false)
  assert.equal(source.includes('routePromptGroup'), false)
  assert.equal(source.includes('正在优化…'), true)
  // 自动优化 is a real composer switch and the settings-page switch stays synchronized through the controller.
  assert.ok(source.includes('"data-dsh-po-action": "auto"'))
  assert.ok(source.includes('role: "switch"'))
  assert.ok(source.includes('"aria-checked": autoEnabled'))
  assert.ok(source.includes('controller.setAuto(!autoEnabled)'))
  assert.ok(source.includes('"aria-label": "自动优化"'))
  assert.ok(source.includes('"data-dsh-po-action": "settings-auto"'))
  // No separate direct-send preference or obsolete copy remains in the client.
  assert.equal(source.includes('"data-dsh-po-action": "settings-autosend"'), false)
  assert.equal(source.includes('优化后直接发送'), false)
  assert.equal(source.includes('autoSendOptimized'), false)
  // One-shot guard and composer-scoped Ctrl+Z handler are present in the shipped client.
  assert.ok(source.includes('已按当前场景优化，修改内容或切换场景后可再次优化'))
  assert.ok(source.includes('场景：智能场景。不用先选，优化器会按主要交付物选最匹配的一个场景。'))
  assert.ok(source.includes('`场景：${selectedGroup.label}。什么时候选：${selectedGroup.description || "未填写说明"}`'))
  assert.equal(source.includes('（全部场景）'), false, 'smart scene label must stay plain without an added suffix')
  assert.equal(source.includes('（仅通用规则）'), false)
  assert.ok(source.includes('window.addEventListener("keydown", onKeyDown, true)'))
  assert.ok(source.includes('controller.undo(sessionId, readActions())'))
  // 智能场景 remains the existing virtual routing choice; a concrete scene injects only itself.
  for (const text of ['智能场景', '需求拆解', '「智能场景」选择均已还原', '默认由「智能场景」自动选用', '点击即可编辑']) {
    assert.ok(source.includes(text), `missing original scene UI text: ${text}`)
  }
  for (const oldLabel of ['自动判断（默认）', '场景：自动判断', '恢复为「自动判断」', '当前优化模式仍为「自动判断」']) {
    assert.equal(source.includes(oldLabel), false, `old smart-scene label should be removed: ${oldLabel}`)
  }
  for (const text of ['由优化模型根据内容选择合适场景', '智能优化']) {
    assert.equal(source.includes(text), false, `stale smart-mode copy should be removed: ${text}`)
  }
  const components = await readFile(new URL('../src/client/components.jsx', import.meta.url), 'utf8')
  const smartOption = components.indexOf('<option value={SMART_GROUP_ID}>{SMART_GROUP_LABEL}</option>')
  const realOptions = components.indexOf('{groups.map(group => <option key={group.id} value={group.id} title={group.description}>{group.label}</option>)}')
  assert.ok(smartOption > 0 && realOptions > smartOption, 'composer lists only the plain smart choice followed by real scenes')
  assert.equal(components.includes('<option value={NO_SCENE_GROUP_ID}'), false)
  assert.equal(components.includes('（全部场景）'), false)
  assert.equal(components.includes('未选择场景'), false)
  assert.ok(components.includes('serializePromptGroups(nextGroups)'))
})

test('scene settings stay compact by default, open the editor on demand, and describe scenes and the shared standard in one sentence each', async () => {
  const components = await readFile(new URL('../src/client/components.jsx', import.meta.url), 'utf8')
  const css = await readFile(new URL('../src/client/styles.js', import.meta.url), 'utf8')
  const bundle = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const sceneDesc = components.match(/data-dsh-po-desc="scenes">([^<]+)<\/p>/)?.[1]
  const standardDesc = components.match(/data-dsh-po-desc="standard">([^<]+)<\/p>/)?.[1]
  for (const [name, text] of [['scene', sceneDesc], ['standard', standardDesc]]) {
    assert.ok(typeof text === 'string' && text.length > 0, `${name} description is rendered`)
    assert.ok(text.endsWith('。'), `${name} description ends as a sentence`)
    assert.equal((text.match(/[。！？!?]/gu) ?? []).length, 1, `${name} description contains exactly one sentence`)
    assert.ok(bundle.includes(text), `built bundle includes the ${name} description`)
  }
  assert.match(components, /const \[editorOpen, setEditorOpen\] = useState\(false\)/, 'editor starts collapsed')
  const conditional = components.indexOf('{editorOpen ? (')
  const editor = components.indexOf('id="dsh-po-scene-editor"')
  assert.ok(conditional > 0 && editor > conditional, 'scene editor is rendered only while editorOpen is true')
  for (const hook of ['edit-group', 'new-group', 'close-group', 'cancel-new-group', 'save-group', 'delete-group']) {
    assert.ok(components.includes(`data-dsh-po-action="${hook}"`), `missing scene action: ${hook}`)
  }
  for (const field of ['groupLabel', 'groupDescription', 'groupTriggers', 'groupPrompt', 'systemPrompt']) {
    assert.ok(bundle.includes(`data-dsh-po-field="${field}"`) || components.includes(`data-dsh-po-field="${field}"`), `missing editable field: ${field}`)
  }
  assert.ok(css.includes('.dsh-po-scene-card:focus-visible{'), 'scene cards are keyboard focusable')
  assert.ok(css.includes('.dsh-po-scene-card.is-editing{'), 'active editor target has a visible state')
})

test('smart prompt comes before scenes, starts collapsed, uses plain copy, and the smart merged preview closes the page', async () => {
  const components = await readFile(new URL('../src/client/components.jsx', import.meta.url), 'utf8')
  const css = await readFile(new URL('../src/client/styles.js', import.meta.url), 'utf8')
  const bundle = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const standard = components.indexOf('data-dsh-po-section="standard"')
  const scenes = components.indexOf('<PromptGroupsManager controller={controller} form={form} config={config} writable={writable} resetVersion={resetVersion} />')
  const preview = components.indexOf('data-dsh-po-section="smart-preview"')
  const previewActions = components.indexOf('className="dsh-po-preview-actions"')
  const resetAction = components.indexOf('data-dsh-po-action="restore-defaults"')
  assert.ok(standard > 0 && scenes > standard && preview > scenes, 'page order is smart prompt → scenes → smart merged preview which closes the page')
  assert.ok(previewActions > preview && resetAction > previewActions, 'reset button lives inside the smart-scene preview action row')
  assert.equal(components.includes('data-dsh-po-section="restore-defaults"'), false, 'reset no longer owns a standalone settings card')
  assert.ok(components.includes('is-warning${resetConfirmOpen'), 'reset uses the warning button tone')
  assert.equal(components.includes('is-danger" onClick={() => { void confirmRestoreDefaults()'), false, 'reset confirmation no longer uses the bright error-danger tone')
  assert.match(css, /\.dsh-po-settings-btn\.is-warning\{[^}]*#b4534b/s, 'warning button uses a muted brick red background, not primary red')
  assert.equal(css.includes('.dsh-po-reset-card{'), false, 'standalone reset card CSS is removed')
  assert.ok(components.includes('data-dsh-po-action="toggle-standard"'), 'smart prompt editor has an expand/collapse control')
  assert.match(components, /const \[standardOpen, setStandardOpen\] = useState\(false\)/, 'smart prompt starts collapsed')
  const standardConditional = components.indexOf('{standardOpen ? (')
  const standardTextarea = components.indexOf('id="dsh-po-system-prompt"')
  assert.ok(standardConditional > standard && standardTextarea > standardConditional, 'smart prompt textarea renders only after expanding')
  assert.ok(components.includes('handleCloseStandard'), 'collapsing smart prompt discards the draft')
  const heroLead = components.match(/className="dsh-po-settings-lead">([^<]+)<\/p>/)?.[1]
  const standardDesc = components.match(/data-dsh-po-desc="standard">([^<]+)<\/p>/)?.[1]
  assert.equal(heroLead, '把输入的话改得更清楚、自然，尽量保留原意。')
  assert.equal(standardDesc, '所有场景都按这份智能提示词改写。')
  for (const [name, text] of [['hero', heroLead], ['base', standardDesc]]) {
    assert.equal((text.match(/[。！？!?]/gu) ?? []).length, 1, `${name} copy is one plain sentence`)
  }
  for (const gone of ['dsh-po-settings-hint', '通用提示词标准', '通用标准', '决定统一的改写尺度', '基础提示词']) {
    assert.equal(bundle.includes(gone), false, `verbose or obsolete UI copy is removed: ${gone}`)
    assert.equal(components.includes(gone), false, `verbose or obsolete source copy is removed: ${gone}`)
  }
  assert.ok(components.includes("useState('readable')"), 'readable text is the default preview form')
  assert.ok(components.includes('data-dsh-po-preview-view="readable"') && components.includes('data-dsh-po-preview-view="raw"'), 'preview form can be switched')
  assert.ok(bundle.includes('总占用') && bundle.includes('场景部分') && bundle.includes('按已保存的设置计算'), 'preview shows total, breakdown, and accepted-only scope')
  assert.ok(components.includes('data-dsh-po-auto-feedback={autoFeedback.tone}') && components.includes('setAutoFeedback('), 'auto-optimize feedback stays visible outside the collapsed base editor')
  for (const cls of ['.dsh-po-preview-total{', '.dsh-po-view-switch{', '.dsh-po-preview-body{', '.dsh-po-readable-heading{', '.dsh-po-readable-quote{', '.dsh-po-preview-raw{']) {
    assert.ok(css.includes(cls), `missing preview style: ${cls}`)
  }
})

test('expanded smart prompt renders with the real Fragment binding instead of crashing the settings plugin', async () => {
  const definition = await loadDefinition()
  // State index 6 is standardOpen in PromptOptimizerSettings: force the expanded branch.
  const exported = definition.factory(() => fakeReact({ 6: true }))
  const snapshot = { status: 'ready', writable: true, value: { optimizeBeforeSend: true, systemPrompt: '', groupsJson: '', selectedGroupId: 'req' }, revision: 1 }
  const form = { subscribe: () => () => {}, getSnapshot: () => snapshot, set: async () => true }
  const registrations = []
  const ctx = {
    configForms: { get: () => form },
    effect(fn) { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
    slots: { inject(name, register) { register() }, register(options, component) { registrations.push({ options, component }); return () => {} } },
  }
  exported.apply(ctx)
  const wrapper = registrations[2].component({})
  const tree = wrapper.type({ ...wrapper.props, controller: {}, form })
  assert.equal(tree.type, 'div')
  const found = []
  const walk = (node) => {
    if (node == null || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (typeof node.type === 'function') return
    if (node.props && typeof node.props === 'object') {
      if (node.props['data-dsh-po-action'] === 'toggle-standard') found.push(`toggle:${node.children.join('')}`)
      if (node.props.id === 'dsh-po-system-prompt') found.push(`textarea:${String(node.props.value).length}`)
      if (node.props['data-dsh-po-action'] === 'save-prompt') found.push('save-prompt')
      if (node.props['data-dsh-po-action'] === 'restore-defaults') found.push('restore-defaults')
      if (node.props['data-dsh-po-preview-total'] !== undefined) found.push(`preview:${node.children.join('')}`)
    }
    walk(node.children)
  }
  walk(tree)
  assert.ok(found.includes('toggle:收起'), 'expanded smart prompt offers collapse')
  assert.ok(found.includes('textarea:1484'), 'expanded smart prompt renders its editable rules draft without the code-owned suffix')
  assert.ok(found.includes('save-prompt') && !found.includes('reset-prompt'), 'expanded smart prompt only saves; reset is no longer a separate action')
  assert.ok(found.includes('restore-defaults'), 'one global restore-defaults action renders outside the smart prompt editor')
  assert.ok(found.includes('preview:总占用 3492 字符'), 'smart preview remains rendered with total occupancy')
})
