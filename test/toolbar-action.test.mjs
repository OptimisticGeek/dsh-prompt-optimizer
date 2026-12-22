import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveToolbarAction } from '../src/client/toolbar-action.js'

test('an undoable optimized draft shows the undo icon even though optimizing is locked', () => {
  const action = resolveToolbarAction({
    loading: false,
    canUndo: true,
    canOptimize: false,
    reason: '已按当前职业优化，修改内容或切换职业后可再次优化',
  })
  assert.deepEqual(action, {
    kind: 'undo',
    icon: 'undo',
    label: '撤销优化',
    title: '撤销优化（恢复为优化前的原始文本）',
    disabled: false,
    dataAction: 'undo',
  })
})

test('after editing the optimized draft or undoing, the icon returns to optimize and is enabled', () => {
  const afterEdit = resolveToolbarAction({ loading: false, canUndo: false, canOptimize: true })
  const afterUndo = resolveToolbarAction({ loading: false, canUndo: false, canOptimize: true })
  for (const action of [afterEdit, afterUndo]) {
    assert.deepEqual(action, {
      kind: 'optimize',
      icon: 'optimize',
      label: '优化提示词',
      title: '优化提示词',
      disabled: false,
      dataAction: 'manual',
    })
  }
})

test('undo wins when the result is still undoable and a scene change also makes the draft optimizable', () => {
  const action = resolveToolbarAction({ loading: false, canUndo: true, canOptimize: true })
  assert.equal(action.kind, 'undo')
  assert.equal(action.icon, 'undo')
  assert.equal(action.label, '撤销优化')
  assert.equal(action.disabled, false)
})

test('loading shows a spinner button that cancels when clicked', () => {
  const action = resolveToolbarAction({ loading: true, canUndo: false, canOptimize: false })
  assert.equal(action.kind, 'loading')
  assert.equal(action.icon, 'spinner')
  assert.equal(action.label, '取消优化')
  assert.equal(action.title, '正在优化…点击取消')
  assert.equal(action.disabled, false)
  assert.equal(action.dataAction, 'cancel')
})

test('a matching failed attempt keeps the optimize icon, exposes the error in its title, and retries on click', () => {
  const action = resolveToolbarAction({
    loading: false, canUndo: false, canOptimize: true, errorMessage: '模型响应超时，原始文本未改动，请稍后重试。',
  })
  assert.deepEqual(action, {
    kind: 'retry',
    icon: 'optimize',
    label: '重试优化',
    title: '重试优化：模型响应超时，原始文本未改动，请稍后重试。',
    disabled: false,
    dataAction: 'retry',
  })
})

test('without undo or optimize availability the optimize icon stays disabled with the reason in its title', () => {
  const action = resolveToolbarAction({ loading: false, canUndo: false, canOptimize: false, reason: '先输入内容' })
  assert.equal(action.kind, 'optimize')
  assert.equal(action.icon, 'optimize')
  assert.equal(action.label, '优化提示词')
  assert.equal(action.title, '优化提示词（先输入内容）')
  assert.equal(action.disabled, true)
})
