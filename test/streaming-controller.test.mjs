import test from 'node:test'
import assert from 'node:assert/strict'
import { PromptOptimizerController, IDLE_STATE } from '../src/client/controller.js'

const tick = () => new Promise(resolve => setImmediate(resolve))
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

class Form {
  constructor(value = {}) {
    this.snapshot = { status: 'ready', writable: true, revision: 1, value: { selectedGroupId: 'dev', ...value } }
  }
  subscribe() { return () => {} }
  getSnapshot() { return this.snapshot }
}

function streamHarness(t, { nativeThrows = false, config = {} } = {}) {
  const calls = []
  const streamApi = (request, handlers, signal) => {
    let resolve
    let reject
    const promise = new Promise((res, rej) => { resolve = res; reject = rej })
    const call = {
      request, handlers, signal, resolve, reject, aborted: false,
      preview(text) { handlers.onPreview(text) },
    }
    signal.addEventListener('abort', () => {
      call.aborted = true
      const error = new Error('aborted')
      error.name = 'AbortError'
      reject(error)
    }, { once: true })
    calls.push(call)
    return promise
  }
  class Shell {
    constructor() {
      this.calls = []
      this._snapshot = { draft: '', phase: 'plain', occurrences: [], draftRev: 0 }
      this.state = {
        getSnapshot: () => this._snapshot,
        update: patch => { this._snapshot = { ...this._snapshot, ...patch } },
      }
    }
    setDraft(text) { this._snapshot = { ...this._snapshot, draft: text, draftRev: this._snapshot.draftRev + 1 } }
    submit(mode, source) {
      this.calls.push({ mode, source, draft: this._snapshot.draft })
      if (nativeThrows) throw new Error('native submit rejected')
    }
  }
  class Hub {
    constructor() { this.shells = new WeakMap() }
    shellFor(binding) {
      let shell = this.shells.get(binding)
      if (shell === undefined) { shell = new Shell(); this.shells.set(binding, shell) }
      return shell
    }
  }
  const hub = new Hub()
  const binding = { sessionId: 's1', ctx: {} }
  const ctx = {
    sessions: { binding: id => id === 's1' ? binding : undefined, list: { getSnapshot: () => ({ ids: ['s1'], byId: { s1: {} } }) } },
    conversation: { input: hub },
  }
  const controller = new PromptOptimizerController({ ctx, form: new Form(config), api: async () => { throw new Error('buffered transport must not be used') }, streamApi })
  const shell = hub.shellFor(binding)
  t.after(() => controller.dispose())
  return { controller, shell, calls, call: () => calls[calls.length - 1] }
}

test('real controller defaults to the SSE transport; explicit fake streamApi replaces only transport', (t) => {
  const c = new PromptOptimizerController({ ctx: {}, form: new Form() })
  assert.equal(typeof c.streamApi, 'function')
  assert.notEqual(c.streamApi, undefined)
  c.dispose()
  const fake = streamHarness(t)
  assert.equal(typeof fake.controller.streamApi, 'function')
})

test('SSE deltas update the actual draft as preview; validated manual completion keeps final text for review and never sends or undoes preview', async (t) => {
  const { controller: c, shell, call } = streamHarness(t)
  shell.setDraft('帮我写周报')
  const pending = c.optimize('s1', { mode: 'manual', text: '帮我写周报', groupId: 'smart' })
  assert.deepEqual(call().request, { sessionId: 's1', text: '帮我写周报', groupId: 'smart', mode: 'manual' })
  assert.equal(call().signal.aborted, false)
  assert.equal(shell.state.getSnapshot().draft, '帮我写周报', 'opening stream does not replace the draft before first visible text')

  call().preview('请帮我写')
  assert.equal(shell.state.getSnapshot().draft, '请帮我写', 'partial visible text is written into the real input')
  let state = c.getSessionState('s1')
  assert.equal(state.status, 'loading')
  assert.equal(state.streaming, true)
  assert.equal(state.preview, '请帮我写')
  assert.equal(state.mode, 'manual')
  assert.equal(state.original, '帮我写周报')

  call().preview('请帮我写一份周报')
  assert.equal(shell.state.getSnapshot().draft, '请帮我写一份周报')
  assert.equal(c.getSessionState('s1').preview, '请帮我写一份周报')
  call().preview('请帮我写一份周报') // identical repeated delta is harmless
  call().resolve({ optimizedText: '请帮我写一份结构清晰的周报。', group: { id: 'smart', label: '智能匹配' } })
  await pending
  state = c.getSessionState('s1')
  assert.equal(state.status, 'success')
  assert.equal(state.mode, 'manual')
  assert.equal(state.groupId, 'smart')
  assert.equal(state.optimized, '请帮我写一份结构清晰的周报。')
  assert.equal(state.changed, true)
  assert.equal(shell.state.getSnapshot().draft, '请帮我写一份结构清晰的周报。')
  assert.equal(shell.calls.length, 0, 'left/default manual mode keeps the optimized draft for selection/review and never auto-sends')
  assert.equal(c.pendingResumes.size, 0)
})

test('send mode streams previews, waits the configured review delay, then invokes native submit exactly once', async (t) => {
  const { controller: c, shell, call } = streamHarness(t, { config: { optimizeSendDelayMs: 35 } })
  assert.equal(c.optimizeSendDelayMs, 35)
  shell.setDraft('帮我修复接口')
  const pending = c.optimizeAndSend('s1', { text: '帮我修复接口', groupId: 'dev' })
  assert.equal(call().request.mode, 'send')
  assert.equal(call().request.groupId, 'dev')
  call().preview('请定位并修复')
  assert.equal(shell.state.getSnapshot().draft, '请定位并修复')
  assert.equal(shell.calls.length, 0, 'preview is not sent before the validated done event')
  assert.equal(c.getSessionState('s1').mode, 'send')
  const sendAtBefore = Date.now()
  call().resolve({ optimizedText: '请定位并修复该接口问题并补充回归测试。', group: { id: 'dev', label: '代码开发' } })
  await pending
  let state = c.getSessionState('s1')
  assert.equal(state.status, 'waiting-send')
  assert.equal(state.mode, 'send')
  assert.equal(state.optimized, '请定位并修复该接口问题并补充回归测试。')
  assert.equal(state.delayMs, 35)
  assert.ok(state.sendAt >= sendAtBefore + 30 && state.sendAt <= Date.now() + 35)
  assert.equal(shell.state.getSnapshot().draft, '请定位并修复该接口问题并补充回归测试。', 'final optimized text is already visible during countdown')
  assert.equal(shell.calls.length, 0, 'nothing is submitted while the review countdown runs')
  await wait(70)
  assert.deepEqual(shell.calls, [{ mode: 'queue', source: 'click', draft: '请定位并修复该接口问题并补充回归测试。' }])
  state = c.getSessionState('s1')
  assert.equal(state.status, 'sent')
  assert.equal(state.groupId, 'dev')
})

test('default send countdown is 3000ms; cancelling during review keeps optimized draft, never sends, and allows undo', async (t) => {
  const { controller: c, shell, call } = streamHarness(t)
  assert.equal(c.optimizeSendDelayMs, 3000)
  shell.setDraft('原始任务')
  const pending = c.optimizeAndSend('s1', { text: '原始任务', groupId: 'smart' })
  call().preview('优化后的任务')
  const started = Date.now()
  call().resolve({ optimizedText: '优化后的任务。', group: { id: 'smart' } })
  await pending
  const waiting = c.getSessionState('s1')
  assert.equal(waiting.status, 'waiting-send')
  assert.equal(waiting.delayMs, 3000)
  assert.ok(waiting.sendAt >= started + 2990 && waiting.sendAt <= Date.now() + 3000, 'timer uses the default three seconds')
  assert.equal(shell.state.getSnapshot().draft, '优化后的任务。')
  await tick()
  assert.equal(shell.calls.length, 0, 'native submit has not run during review')
  assert.equal(c.beforeSubmit(shell).action, 'block', 'manual submit is blocked while the managed countdown owns the composer')
  assert.equal(c.cancel('s1'), true)
  const state = c.getSessionState('s1')
  assert.equal(state.status, 'success', 'cancelling only the pending send leaves a successful reviewable draft')
  assert.equal(state.mode, 'send')
  assert.equal(state.optimized, '优化后的任务。')
  assert.equal(shell.state.getSnapshot().draft, '优化后的任务。', 'optimized draft is kept rather than reverted to the original')
  assert.equal(shell.calls.length, 0)
  assert.equal(c.pendingResumes.size, 0)
  assert.equal(c.ops.size, 0)
  await wait(20)
  assert.equal(shell.calls.length, 0, 'cancelled timer cannot fire later')
  assert.equal(c.undo('s1', { getDraft: () => shell.state.getSnapshot().draft, setDraft: text => shell.setDraft(text) }), true)
  assert.equal(shell.state.getSnapshot().draft, '原始任务')
  assert.equal(shell.calls.length, 0)
})

test('zero review delay submits immediately; editing the draft during countdown cancels automatic send safely', async (t) => {
  const immediate = streamHarness(t, { config: { optimizeSendDelayMs: 0 } })
  immediate.shell.setDraft('原文')
  const pending = immediate.controller.optimizeAndSend('s1', { text: '原文', groupId: 'smart' })
  immediate.call().preview('新稿')
  immediate.call().resolve({ optimizedText: '新稿', group: { id: 'smart' } })
  await pending
  assert.equal(immediate.controller.getSessionState('s1').status, 'sent')
  assert.equal(immediate.shell.calls.length, 1)

  const edited = streamHarness(t, { config: { optimizeSendDelayMs: 30 } })
  edited.shell.setDraft('原文')
  const review = edited.controller.optimizeAndSend('s1', { text: '原文', groupId: 'smart' })
  edited.call().preview('新稿')
  edited.call().resolve({ optimizedText: '新稿', group: { id: 'smart' } })
  await review
  assert.equal(edited.controller.getSessionState('s1').status, 'waiting-send')
  edited.shell.setDraft('用户修改')
  await wait(65)
  assert.equal(edited.shell.calls.length, 0, 'modified input is never auto-sent')
  assert.equal(edited.controller.getSessionState('s1').status, 'error')
  assert.match(edited.controller.getSessionState('s1').message, /内容已变化.*取消自动发送/)
  assert.equal(edited.shell.state.getSnapshot().draft, '用户修改')
})

test('swapped mapping is expressed by choosing manual for right and send for left; chosen career is passed as one-operation override without changing saved default', async (t) => {
  const { controller: c, shell, call } = streamHarness(t, { config: { selectedGroupId: 'smart' } })
  shell.setDraft('原文')
  const rightManual = c.optimize('s1', { mode: 'manual', text: '原文', groupId: 'dev' })
  assert.equal(call().request.mode, 'manual')
  assert.equal(call().request.groupId, 'dev')
  call().preview('代码优化稿')
  call().resolve({ optimizedText: '代码优化稿', group: { id: 'dev', label: '代码匠人' } })
  await rightManual
  assert.equal(shell.calls.length, 0)
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.selectedGroupId, 'smart', 'saved default career is untouched')
})

test('cancel during SSE preview aborts transport, restores original input, drops late deltas/final, and never sends', async (t) => {
  const sendHarness = streamHarness(t)
  const { controller: c, shell, call } = sendHarness
  shell.setDraft('原始草稿')
  const pending = c.optimizeAndSend('s1', { text: '原始草稿', groupId: 'smart' })
  call().preview('优化到一半')
  assert.equal(shell.state.getSnapshot().draft, '优化到一半')
  assert.equal(c.cancel('s1'), true)
  assert.equal(call().aborted, true, 'abort signal propagates to fetch/reader')
  assert.equal(shell.state.getSnapshot().draft, '原始草稿', 'cancellation restores the captured original immediately')
  await pending
  call().preview('取消后的迟到增量')
  call().resolve({ optimizedText: '取消后的迟到完成', group: { id: 'smart' } })
  await tick()
  assert.equal(shell.state.getSnapshot().draft, '原始草稿', 'late delta/final cannot change the restored input')
  assert.equal(shell.calls.length, 0, 'no native auto-send after cancel')
  assert.deepEqual(c.getSessionState('s1'), IDLE_STATE)
  assert.equal(c.pendingResumes.size, 0)
  assert.equal(c.cancel('s1'), false)
})

test('stream failure after partial preview restores original, reports safe error, and does not auto-send', async (t) => {
  const { controller: c, shell, call } = streamHarness(t)
  shell.setDraft('原始草稿')
  const pending = c.optimizeAndSend('s1', { text: '原始草稿', groupId: 'smart' })
  call().preview('半成品')
  assert.equal(shell.state.getSnapshot().draft, '半成品')
  const failure = new Error('模型暂时不可用，原始文本未改动，请稍后重试。')
  failure.code = 'PROVIDER_ERROR'
  call().reject(failure)
  await pending
  assert.equal(shell.state.getSnapshot().draft, '原始草稿')
  const state = c.getSessionState('s1')
  assert.equal(state.status, 'error')
  assert.equal(state.message, '模型暂时不可用，原始文本未改动，请稍后重试。')
  assert.equal(shell.calls.length, 0)
})

test('invalid or empty final after preview restores original and never becomes success/sent', async (t) => {
  for (const final of ['', '   ']) {
    const { controller: c, shell, call } = streamHarness(t)
    shell.setDraft('原文')
    const pending = c.optimizeAndSend('s1', { text: '原文', groupId: 'smart' })
    call().preview('非空预览')
    call().resolve({ optimizedText: final, group: { id: 'smart' } })
    await pending
    assert.equal(shell.state.getSnapshot().draft, '原文')
    assert.equal(c.getSessionState('s1').status, 'error')
    assert.equal(shell.calls.length, 0)
  }
})

test('if the user changes the input while streaming, later preview/final are not applied and no send occurs', async (t) => {
  const { controller: c, shell, call } = streamHarness(t)
  shell.setDraft('原文')
  const pending = c.optimizeAndSend('s1', { text: '原文', groupId: 'smart' })
  call().preview('预览片段')
  shell.setDraft('用户自己修改')
  call().preview('新的模型片段')
  assert.equal(shell.state.getSnapshot().draft, '用户自己修改', 'controller never overwrites user edit')
  assert.equal(call().aborted, true)
  await pending
  assert.equal(shell.calls.length, 0)
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.equal(c.getSessionState('s1').message, '内容已变化，已取消后续处理。')
})

test('if native submit throws after a successful stream and countdown, final draft is retained in success state and never retried', async (t) => {
  const { controller: c, shell, call } = streamHarness(t, { nativeThrows: true, config: { optimizeSendDelayMs: 20 } })
  shell.setDraft('原文')
  const pending = c.optimizeAndSend('s1', { text: '原文', groupId: 'smart' })
  call().preview('预览')
  call().resolve({ optimizedText: '最终优化稿', group: { id: 'smart' } })
  await pending
  assert.equal(c.getSessionState('s1').status, 'waiting-send')
  await wait(55)
  assert.equal(shell.state.getSnapshot().draft, '最终优化稿')
  assert.equal(shell.calls.length, 1, 'native submit attempted exactly once')
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.getSessionState('s1').mode, 'send')
})

test('a second optimization cannot start while SSE preview is active; undo works only after successful manual completion', async (t) => {
  const { controller: c, shell, calls, call } = streamHarness(t)
  shell.setDraft('原文')
  const pending = c.optimize('s1', { mode: 'manual', text: '原文', groupId: 'smart' })
  await c.optimize('s1', { mode: 'send', text: '原文', groupId: 'dev', resume: () => { throw new Error('must not register') } })
  assert.equal(calls.length, 1)
  assert.equal(call().request.mode, 'manual')
  call().preview('新稿')
  assert.equal(c.undo('s1', { getDraft: () => '新稿', setDraft: text => shell.setDraft(text) }), false, 'cannot undo while stream loading')
  call().resolve({ optimizedText: '新稿最终', group: { id: 'smart' } })
  await pending
  assert.equal(shell.state.getSnapshot().draft, '新稿最终')
  assert.equal(c.undo('s1', { getDraft: () => shell.state.getSnapshot().draft, setDraft: text => shell.setDraft(text) }), true)
  assert.equal(shell.state.getSnapshot().draft, '原文')
  assert.equal(shell.calls.length, 0)
})
