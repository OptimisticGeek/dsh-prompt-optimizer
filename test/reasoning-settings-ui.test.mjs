import test from 'node:test'
import assert from 'node:assert/strict'
import {
  byAction, byField, findAll, flush, loadClientDefinition, mountSettings, oneByAction, textOf,
} from './helpers/settings-harness.mjs'

const base = () => ({ optimizeBeforeSend: false, selectedGroupId: 'smart', systemPrompt: '', expertPrompt: '', groupsJson: '' })
const statusNode = tree => findAll(tree, node => node.props?.['data-dsh-po-reasoning-status'] !== undefined)[0]
const saveButton = tree => oneByAction(tree, 'save-settings')
const optionValues = select => findAll(select, node => node.type === 'option').map(node => node.props.value)

async function mountReady(overrides = {}, options = {}) {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: { ...base(), ...overrides } }, options)
  ui.render()
  await flush()
  return { ui, tree: ui.render() }
}

test('settings shows one always-enabled effort select, defaults to low, and offers the adapter-published 关闭 option without an independent switch', async () => {
  const { ui, tree } = await mountReady()
  assert.equal(byAction(tree, 'settings-reasoning-restriction').length, 0, 'no independent thinking restriction toggle is rendered')
  const select = byField(tree, 'reasoningEffort')
  assert.equal(select.type, 'select')
  assert.equal(select.props.disabled, false, 'the choice itself is active by default')
  assert.equal(select.props.value, 'low', 'default is thinking on at the low level')
  assert.equal(select.props['aria-invalid'], 'false')
  assert.deepEqual(optionValues(select), ['off', 'low', 'high'], 'only ids published by the model are listed')
  const selectCopy = textOf(select)
  assert.deepEqual(selectCopy.trim(), '关闭低高', 'options display Chinese labels only')
  assert.equal(/[A-Za-z0-9]/u.test(selectCopy), false, 'no parenthetical English ids or mixed Chinese/English labels')
  const copy = textOf(tree)
  for (const text of ['思考档位', '刷新', '关闭', '低', '高']) assert.ok(copy.includes(text), `missing strategy settings control: ${text}`)
  for (const removedHint of ['默认 low（开启低档思考）', '选择「关闭」可关闭思考', '当前模型：', 'test-provider', 'test-model']) {
    assert.equal(copy.includes(removedHint), false, `ready reasoning field must not show extra explanations: ${removedHint}`)
  }
  assert.equal(statusNode(tree), undefined, 'no status paragraph or hidden tooltip is rendered for a normal ready state')
  const settings = findAll(tree, node => node.props?.['data-dsh-po-reasoning-settings'] !== undefined)[0]
  assert.equal(findAll(settings, node => node.props?.title !== undefined || node.props?.['data-dsh-po-info'] !== undefined).length, 0, 'no info icon or hover hint is attached to reasoning')
  assert.equal(select.props['aria-describedby'], undefined, 'normal state has no extra description')
  assert.equal(saveButton(tree).props.disabled, true)
  assert.equal(ui.mutateCalls.length, 0)
  ui.dispose()
})

test('choosing 关闭 stages one atomic reasoningEffort operation and saves off without any extra toggle field', async () => {
  const { ui, tree } = await mountReady()
  const select = byField(tree, 'reasoningEffort')
  select.props.onChange({ target: { value: 'off' } })
  let next = ui.render()
  assert.equal(byField(next, 'reasoningEffort').props.value, 'off')
  assert.equal(saveButton(next).props.disabled, false)
  assert.equal(ui.mutateCalls.length, 0, 'changing the choice alone writes nothing')
  byField(next, 'reasoningEffort').props.onChange({ target: { value: 'not-published' } })
  next = ui.render()
  assert.equal(byField(next, 'reasoningEffort').props.value, 'off', 'unpublished values are ignored, not forwarded')

  saveButton(next).props.onClick()
  await flush()
  next = ui.render()
  assert.deepEqual(ui.mutateCalls, [{ ops: [{ op: 'set', path: ['reasoningEffort'], value: 'off' }], revision: 1 }])
  assert.equal(ui.snapshot.value.reasoningEffort, 'off')
  assert.equal('reasoningRestrictionEnabled' in ui.snapshot.value, false)
  assert.equal(saveButton(next).props.disabled, true)
  assert.equal(textOf(oneByAction(next, 'save-settings')), '保存')
  ui.dispose()
})

test('saved off or high is restored as the selected value, and changing high back to off writes only the effort', async () => {
  const offUi = await mountReady({ reasoningEffort: 'off' })
  assert.equal(byField(offUi.tree, 'reasoningEffort').props.value, 'off', 'saved off survives reload')
  assert.equal(offUi.ui.mutateCalls.length, 0)
  offUi.ui.dispose()

  const { ui, tree } = await mountReady({ reasoningEffort: 'high' })
  let select = byField(tree, 'reasoningEffort')
  assert.equal(select.props.value, 'high')
  assert.equal(select.props['aria-invalid'], 'false')
  select.props.onChange({ target: { value: 'off' } })
  const changed = ui.render()
  assert.equal(byField(changed, 'reasoningEffort').props.value, 'off')
  saveButton(changed).props.onClick()
  await flush()
  assert.deepEqual(ui.mutateCalls[0].ops, [{ op: 'set', path: ['reasoningEffort'], value: 'off' }])
  assert.equal(ui.snapshot.value.reasoningEffort, 'off')
  ui.dispose()
})

test('third-party ids come from adapter metadata verbatim; refresh reflects a changed model and flags a stored level no longer published', async () => {
  const reads = []
  const results = [
    { model: { provider: 'vendor', id: 'v1', name: 'Vendor One' }, efforts: [{ id: 'off', name: 'Off' }, { id: 'minimal', name: 'Minimal' }, { id: 'low', name: 'Low' }, { id: 'turbo', name: 'Turbo' }] },
    { model: { provider: 'vendor', id: 'v2', name: 'Vendor Two' }, efforts: [{ id: 'off', name: 'Off' }, { id: 'high', name: 'High' }] },
  ]
  const { ui, tree } = await mountReady({ reasoningEffort: 'turbo' }, { loadReasoningEfforts: async () => results[reads.length++] })
  let select = byField(tree, 'reasoningEffort')
  assert.deepEqual(optionValues(select), ['off', 'minimal', 'low', 'turbo'])
  assert.deepEqual(findAll(select, node => node.type === 'option').map(textOf), ['关闭', '最低', '低', '自定义档位'], 'known ids localize; opaque third-party ids get a Chinese-only fallback')
  assert.equal(/[A-Za-z]/u.test(textOf(select)), false, 'adapter ids remain values only, never mixed into visible labels')
  assert.equal(textOf(tree).includes('vendor'), false, 'ready reasoning field hides model metadata')
  assert.equal(reads.length, 1)

  oneByAction(tree, 'refresh-reasoning-efforts').props.onClick()
  ui.render()
  await flush()
  const refreshed = ui.render()
  select = byField(refreshed, 'reasoningEffort')
  assert.equal(reads.length, 2)
  assert.deepEqual(optionValues(select), ['turbo', 'off', 'high'], 'only the disabled saved marker plus actually published ids')
  assert.equal(findAll(select, node => node.type === 'option' && node.props.value === 'turbo')[0].props.disabled, true)
  const refreshedSelect = byField(refreshed, 'reasoningEffort')
  assert.deepEqual(findAll(refreshedSelect, node => node.type === 'option').map(textOf), ['已保存的档位（当前模型不支持）', '关闭', '高'], 'the disabled saved marker and published labels contain no English ids')
  assert.equal(/[A-Za-z]/u.test(textOf(refreshedSelect)), false)
  assert.equal(textOf(refreshed).includes('Turbo'), false)
  const warning = findAll(refreshed, node => node.props?.['data-dsh-po-reasoning-error'] === 'unsupported')[0]
  assert.match(textOf(warning), /不支持已保存的档位「自定义档位」.*回退到最低可用档位/)
  assert.equal(/[A-Za-z]/u.test(textOf(warning)), false, 'the warning also uses the Chinese-only presentation label')
  ui.dispose()
})

test('a failed read shows an actionable coded error, hides the select, and manual refresh recovers to the default low selection', async () => {
  let calls = 0
  const { ui, tree } = await mountReady({}, {
    loadReasoningEfforts: async () => {
      calls += 1
      if (calls === 1) throw Object.assign(new Error('当前插件后台还没有档位读取接口，通常是 Host 仍在运行旧版本。请完全退出并重新打开 DSH，再回来设置档位。'), { code: 'ROUTE_UNAVAILABLE' })
      return { model: { provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }, efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] }
    },
  })
  assert.equal(statusNode(tree).props['data-dsh-po-reasoning-status'], 'error')
  assert.equal(statusNode(tree).props['data-dsh-po-reasoning-code'], 'ROUTE_UNAVAILABLE')
  assert.equal(statusNode(tree).props.role, 'alert')
  assert.match(textOf(statusNode(tree)), /重新打开 DSH.*（ROUTE_UNAVAILABLE）/)
  assert.equal(byField(tree, 'reasoningEffort'), undefined)
  const reasoningField = findAll(tree, node => node.props?.['data-dsh-po-reasoning-settings'] !== undefined)[0]
  assert.equal(findAll(reasoningField, node => node.type === 'select' || node.type === 'option').length, 0, 'a failed reasoning lookup is never replaced with a guessed fixed menu; other controls are unrelated')

  oneByAction(tree, 'refresh-reasoning-efforts').props.onClick()
  ui.render()
  await flush()
  const recovered = ui.render()
  assert.equal(statusNode(recovered), undefined, 'recovery returns to the clean ready state without extra copy')
  assert.equal(calls, 2)
  const recoveredSelect = byField(recovered, 'reasoningEffort')
  assert.equal(recoveredSelect.props.value, 'low')
  assert.deepEqual(optionValues(recoveredSelect), ['off', 'low', 'high', 'max'])
  assert.deepEqual(findAll(recoveredSelect, node => node.type === 'option').map(textOf), ['关闭', '低', '高', '最高'], 'max is presented as 最高 and every label stays Chinese-only')
  assert.equal(textOf(recovered).includes('deepseek-official'), false)
  ui.dispose()
})

test('a model without published levels shows a clear fallback state and never fabricates options', async () => {
  const { ui, tree } = await mountReady({}, { reasoningEfforts: { model: { provider: 'p', id: 'plain', name: 'plain' }, efforts: [] } })
  assert.equal(statusNode(tree).props['data-dsh-po-reasoning-status'], 'unsupported')
  assert.match(textOf(tree), /未公布思考档位.*沿用默认策略/)
  assert.equal(byField(tree, 'reasoningEffort'), undefined)
  const reasoningField = findAll(tree, node => node.props?.['data-dsh-po-reasoning-settings'] !== undefined)[0]
  assert.equal(findAll(reasoningField, node => node.type === 'option').length, 0, 'unsupported reasoning model shows no fabricated options')
  ui.dispose()
})

test('the default low choice is flagged when the active model does not publish low, and choosing a published level fixes it with one saved operation', async () => {
  const { ui, tree } = await mountReady({}, {
    reasoningEfforts: { model: { provider: 'p', id: 'm', name: 'M' }, efforts: [{ id: 'off', name: 'Off' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }] },
  })
  let select = byField(tree, 'reasoningEffort')
  assert.equal(select.props.value, 'low')
  assert.equal(select.props['aria-invalid'], 'true')
  assert.equal(findAll(select, node => node.type === 'option' && node.props.value === 'low')[0].props.disabled, true)
  const warning = findAll(tree, node => node.props?.['data-dsh-po-reasoning-error'] === 'unsupported')[0]
  assert.ok(warning)
  assert.match(textOf(warning), /不支持已保存的档位「低」.*回退到最低可用档位/)
  assert.equal(saveButton(tree).props.disabled, true, 'opening the page with an unsupported value alone writes nothing')

  select.props.onChange({ target: { value: 'medium' } })
  const fixed = ui.render()
  select = byField(fixed, 'reasoningEffort')
  assert.equal(select.props.value, 'medium')
  assert.equal(select.props['aria-invalid'], 'false')
  assert.equal(findAll(fixed, node => node.props?.['data-dsh-po-reasoning-error'] === 'unsupported').length, 0)
  saveButton(fixed).props.onClick()
  await flush()
  assert.deepEqual(ui.mutateCalls[0].ops, [{ op: 'set', path: ['reasoningEffort'], value: 'medium' }])
  assert.equal(ui.snapshot.value.reasoningEffort, 'medium')
  ui.dispose()
})

test('read-only settings keep published levels visible but disable changing or saving the effort', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: false, revision: 1, value: { ...base(), reasoningEffort: 'low' } })
  ui.render()
  await flush()
  const tree = ui.render()
  const select = byField(tree, 'reasoningEffort')
  assert.equal(select.props.disabled, true)
  assert.equal(select.props.value, 'low')
  select.props.onChange({ target: { value: 'off' } })
  assert.equal(byField(ui.render(), 'reasoningEffort').props.value, 'low')
  assert.equal(saveButton(ui.render()).props.disabled, true)
  assert.equal(ui.mutateCalls.length + ui.setCalls.length, 0)
  ui.dispose()
})
