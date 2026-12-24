import test from 'node:test'
import assert from 'node:assert/strict'
import { byAction, byField, findAll, flush, loadClientDefinition, mountSettings, textOf } from './helpers/settings-harness.mjs'

const baseValue = () => ({ reasoningEffort: 'low' })

async function mountReady(value = {}, options = {}) {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: { ...baseValue(), ...value } }, options)
  return { ui, tree: ui.render() }
}

const hintOf = tree => findAll(tree, node => node.props?.['data-dsh-po-model-source-hint'] !== undefined)[0]

test('the settings page offers the auxiliary/primary model choice and defaults to auxiliary', async () => {
  const { ui, tree } = await mountReady()
  const select = byField(tree, 'modelSource')
  assert.ok(select, 'the model-source select renders')
  assert.equal(select.props.value, 'auxiliary')
  assert.equal(select.props.disabled, false)
  const options = findAll(select, node => node.type === 'option')
  assert.deepEqual(options.map(option => textOf(option)), ['辅助模型（默认）', '主模型'])
  ui.dispose()
})

test('staging and saving the primary choice writes exactly one modelSource operation', async () => {
  const { ui } = await mountReady()
  let tree = ui.render()
  byField(tree, 'modelSource').props.onChange({ target: { value: 'primary' } })
  tree = ui.render()
  assert.equal(byField(tree, 'modelSource').props.value, 'primary', 'the staged value shows immediately')
  assert.equal(ui.mutateCalls.length, 0, 'staging alone writes nothing')
  byAction(tree, 'save-settings')[0].props.onClick()
  await flush()
  tree = ui.render()
  assert.deepEqual(ui.mutateCalls, [{ ops: [{ op: 'set', path: ['modelSource'], value: 'primary' }], revision: 1 }])
  assert.equal(ui.snapshot.value.modelSource, 'primary')
  assert.equal(byField(tree, 'modelSource').props.value, 'primary', 'the saved value survives the reload reset')
  ui.dispose()
})

test('an unsupported DSH version shows the silent primary fallback instead of an error', async () => {
  const { ui, tree } = await mountReady({}, {
    loadReasoningEfforts: async () => ({
      model: { provider: 'session-provider', id: 'session-model', name: 'Session Model' },
      efforts: [{ id: 'low', name: 'Low' }],
      modelSource: 'auxiliary',
      effectiveSource: 'primary',
      auxiliaryAvailable: false,
    }),
  })
  await flush()
  const settled = hintOf(ui.render())
  assert.ok(settled)
  assert.match(textOf(settled), /当前 DSH 版本不支持辅助模型，已自动使用主模型/)
  assert.equal(byField(ui.render(), 'modelSource').props.disabled, false, 'the choice stays editable; the Host keeps resolving safely')
  ui.dispose()
})

test('the hint names the effective model when the auxiliary choice resolves', async () => {
  const { ui } = await mountReady({}, {
    loadReasoningEfforts: async () => ({
      model: { provider: 'aux-provider', id: 'aux-model', name: 'Aux Model' },
      efforts: [{ id: 'low' }],
      modelSource: 'auxiliary',
      effectiveSource: 'auxiliary',
      auxiliaryAvailable: true,
    }),
  })
  await flush()
  assert.match(textOf(hintOf(ui.render())), /当前生效：Aux Model（辅助模型）/)
  ui.dispose()
})

test('an exhausted automatic selection explains the primary fallback', async () => {
  const { ui } = await mountReady({}, {
    loadReasoningEfforts: async () => ({
      model: { provider: 'session-provider', id: 'session-model', name: 'Session Model' },
      efforts: [{ id: 'low' }],
      modelSource: 'auxiliary',
      effectiveSource: 'primary',
      auxiliaryAvailable: true,
    }),
  })
  await flush()
  assert.match(textOf(hintOf(ui.render())), /未找到可用的辅助模型，已使用主模型/)
  ui.dispose()
})

test('while model metadata is still loading the hint states the neutral policy', async () => {
  const { ui, tree } = await mountReady()
  assert.match(textOf(hintOf(tree)), /辅助模型取自 DSH 设置中的共享辅助模型/)
  await flush()
  assert.match(textOf(hintOf(ui.render())), /当前生效：Test Model（主模型）/, 'an older Host payload still names the resolved model')
  ui.dispose()
})

test('a read-only configuration disables the model-source select', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: false, revision: 1, value: baseValue() })
  const tree = ui.render()
  assert.equal(byField(tree, 'modelSource').props.disabled, true)
  ui.dispose()
})
