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

function fakeReact() {
  return {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useRef: (value) => ({ current: value }),
    useState: (value) => [typeof value === 'function' ? value() : value, () => {}],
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
  for (const text of ['优化提示词', '自动优化', '场景', '新建场景', '恢复内置场景', '通用提示词标准']) {
    assert.ok(source.includes(text), `missing new UI text: ${text}`)
  }
  for (const scene of ['需求拆解', 'UI/UE设计', '代码开发', '软件测试', '运维保障', '同事与领导沟通']) {
    assert.ok(source.includes(scene), `missing built-in scene in browser bundle: ${scene}`)
  }
  for (const stale of ['发送前优化', '提示词分组', '新建分组', '恢复内置分组', '已智能优化并发送']) {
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
  for (const text of ['智能场景', '需求拆解', '恢复为「智能场景」', '全程只发送一次优化请求', '只带该场景的侧重点']) {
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
