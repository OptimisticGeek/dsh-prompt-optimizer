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

test('apply registers toolbar, dock and Plugins-page settings at the documented slots', async () => {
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
    ['conversation.input.dock', 'prompt-optimizer', 20],
    ['plugins.bundle.config', 'dsh-prompt-optimizer', undefined],
  ])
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
  const dockTree = registrations[1].component(toolbarProps)
  assert.equal(dockTree.type.name, 'PromptOptimizeDock')
  assert.equal(toolbarTree.props.controller, dockTree.props.controller)
  const settingsTree = registrations[2].component({})
  assert.equal(settingsTree.type.name, 'PromptOptimizerSettings')
  assert.equal(typeof settingsTree.props.form.getSnapshot, 'function')
  for (const dispose of effects.reverse()) dispose()
})

test('stylesheet is scoped to the plugin prefix and honors reduced motion', async () => {
  const source = await readFile(new URL('../src/client/styles.js', import.meta.url), 'utf8')
  assert.match(source, /prefers-reduced-motion:reduce/)
  assert.match(source, /\.dsh-po-dock/)
  assert.match(source, /\.dsh-po-dock[^}]*background:transparent/)
  assert.match(source, /\.dsh-po-group\{/)
  assert.doesNotMatch(source, /\.dsh-po-result/)
  assert.doesNotMatch(source, /(^|[}\n])\s*(button|textarea|body|\*)\s*\{/)
})

test('built browser bundle uses lightweight single-line feedback without embedding a result preview', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  for (const label of ['已优化并回填', '已自动优化并回填', '撤销优化', '已恢复原文', '正在优化…']) {
    assert.ok(source.includes(label), `missing lightweight label: ${label}`)
  }
  assert.equal(source.includes('dsh-po-result'), false)
  assert.equal(source.includes('优化完成，已回填到输入框'), false)
  assert.equal(source.includes('原文已保留，可继续编辑'), false)
  assert.match(source, /\.dsh-po-dock\{[^}]*background:transparent;border:0;box-shadow:none/)
})

test('built bundle exposes scene capabilities, icon-only manual action, single-request copy and configurable preferences', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  for (const text of ['优化提示词', '提示词分组', '操作提示自动消失', '不再追加补充力度', '新建分组', '恢复内置分组', '发送前优化', '通用提示词标准', '已按「']) {
    assert.ok(source.includes(text), `missing new UI text: ${text}`)
  }
  // The manual button is icon-only: no visible label node, while title/aria-label keep the hover text.
  assert.equal(source.includes('dsh-po-action-label'), false)
  assert.match(source, /"aria-label":\s*"优化提示词"/)
  assert.ok(source.includes('const manualTitle = canOptimize ? "优化提示词"'))
  assert.match(source, /className:\s*"dsh-po-group"/)
  // Enhancement levels and any client-side classifier logic are removed from the shipped bundle.
  assert.equal(source.includes('enhancementLevel'), false)
  assert.equal(source.includes('data-dsh-po-setting="enhancementLevel"'), false)
  assert.equal(source.includes('补充力度已设为'), false)
  assert.equal(source.includes('routePromptGroup'), false)
  assert.equal(source.includes('正在优化…'), true)
  // Automatic mode is configured only on the plugin page: the composer toolbar owns no auto switch.
  assert.equal(source.includes('"data-dsh-po-action": "auto"'), false)
  assert.ok(source.includes('"data-dsh-po-action": "settings-auto"'))
  // 发送前优化 is one merged option: no separate direct-send setting or copy remains in the client.
  assert.equal(source.includes('"data-dsh-po-action": "settings-autosend"'), false)
  assert.equal(source.includes('优化后直接发送'), false)
  assert.equal(source.includes('autoSendOptimized'), false)
  assert.equal(source.includes('发送前优化'), true)
  // One-shot guard and composer-scoped Ctrl+Z handler are present in the shipped client.
  assert.ok(source.includes('已优化，修改内容后可再次优化'))
  assert.ok(source.includes('window.addEventListener("keydown", onKeyDown, true)'))
  assert.ok(source.includes('controller.undo(sessionId, readActions())'))
  // Smart is an instruction to the optimizer model, not a second routing request.
  for (const text of ['智能优化', '产品需求', '由优化模型按内容判断', '恢复为「智能优化」', '全程只发送一次优化请求']) {
    assert.ok(source.includes(text), `missing smart/product UI text: ${text}`)
  }
  const components = await readFile(new URL('../src/client/components.jsx', import.meta.url), 'utf8')
  const smartOption = components.indexOf('<option value={SMART_GROUP_ID}>{SMART_GROUP_LABEL}</option>')
  const realOptions = components.indexOf('{groups.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}')
  assert.ok(smartOption > 0 && realOptions > smartOption, 'smart option must render before real groups in the composer')
  assert.ok(components.includes('serializePromptGroups(nextGroups)'))
})
