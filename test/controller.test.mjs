import test from 'node:test'
import assert from 'node:assert/strict'
import { PromptOptimizerController } from '../src/client/controller.js'

const tick = () => new Promise((resolve) => setImmediate(resolve))

class FakeForm {
  constructor(value = {}, { writable = true, accept = true } = {}) {
    this.accept = accept
    this.setCalls = []
    this.listeners = new Set()
    this.snapshot = {
      status: 'ready', writable, revision: 1, base: {}, user: {},
      value: { systemPrompt: '规则', selectedGroupId: 'dev', ...value },
    }
  }
  subscribe(listener) { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  getSnapshot() { return this.snapshot }
  async set(field, value) {
    this.setCalls.push([field, value])
    if (!this.accept) return false
    this.snapshot = {
      ...this.snapshot, revision: this.snapshot.revision + 1,
      value: { ...this.snapshot.value, [field]: value },
      user: { ...this.snapshot.user, [field]: value },
    }
    for (const listener of [...this.listeners]) listener()
    return true
  }
}

function createApi() {
  const calls = []
  const optimize = (request, signal) => {
    let resolve
    let reject
    const promise = new Promise((res, rej) => { resolve = res; reject = rej })
    const call = {
      request, signal, resolve, reject, settled: false, aborted: false,
      succeed(value) { call.settled = true; resolve(value) },
      fail(error) { call.settled = true; reject(error) },
    }
    signal.addEventListener('abort', () => {
      call.aborted = true
      if (!call.settled) {
        call.settled = true
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      }
    })
    calls.push(call)
    return promise
  }
  return { calls, optimize }
}

function makeHarness(t, { config = {}, sessionIds = ['s1'], api = createApi(), formOptions = {}, nativeThrows = false, sleep, notify } = {}) {
  class FakeShell {
    constructor(sessionId) {
      this.sessionId = sessionId
      this.calls = []
      this.nativeThrows = nativeThrows
      const snapshot = { draft: '', phase: 'plain', occurrences: [], attachmentIds: [], draftRev: 0 }
      this._snapshot = snapshot
      this.state = {
        getSnapshot: () => this._snapshot,
        update: (patch) => { this._snapshot = { ...this._snapshot, ...patch } },
      }
    }
    setDraft(text) {
      this._snapshot = { ...this._snapshot, draft: text, draftRev: this._snapshot.draftRev + 1 }
    }
    submit(mode = 'queue', source, allowEmpty = false) {
      this.calls.push({ mode, source, allowEmpty, draft: this._snapshot.draft })
      if (this.nativeThrows) throw new Error('native submit rejected')
    }
  }
  class FakeHub {
    constructor() { this.shells = new WeakMap() }
    shellFor(binding) {
      let shell = this.shells.get(binding)
      if (shell === undefined) { shell = new FakeShell(binding.sessionId); this.shells.set(binding, shell) }
      return shell
    }
  }
  const hub = new FakeHub()
  const originalShellFor = FakeHub.prototype.shellFor
  const originalSubmit = FakeShell.prototype.submit
  const bindings = Object.fromEntries(sessionIds.map(id => [id, { sessionId: id, ctx: {} }]))
  const sessions = {
    binding: (id) => bindings[id],
    list: { getSnapshot: () => ({ ids: [...sessionIds], byId: Object.fromEntries(sessionIds.map(id => [id, {}])) }) },
  }
  const ctx = { sessions, conversation: { input: hub } }
  const form = new FakeForm(config, formOptions)
  const controller = new PromptOptimizerController({ ctx, form, api: api.optimize, sleep, notifyMessage: notify })
  controller.src = { api, form, hub, bindings, controller, originalShellFor, originalSubmit }
  controller.shellForTest = (id = 's1') => hub.shellFor(bindings[id])
  t.after(() => { controller.dispose() })
  return controller
}

test('manual optimize shows loading, refills for review, never sends, and undo restores the original', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写周报')
  const pending = c.optimize('s1', { mode: 'manual', text: '帮我写周报' })
  assert.deepEqual(c.getSessionState('s1'), { status: 'loading', mode: 'manual', original: '帮我写周报' })
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '帮我写周报', groupId: 'dev', mode: 'manual' })
  c.src.api.calls[0].succeed('请帮我写一份结构清晰的本周工作周报。')
  await pending
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.getSessionState('s1').changed, true)
  assert.equal(shell.state.getSnapshot().draft, '请帮我写一份结构清晰的本周工作周报。')
  assert.equal(shell.calls.length, 0, 'click/manual optimization only refills and leaves sending to the user')
  assert.equal(c.undo('s1'), true)
  assert.equal(shell.state.getSnapshot().draft, '帮我写周报')
  assert.equal(c.getSessionState('s1').status, 'undone')
})

test('a failed manual optimization leaves the original untouched; retry can succeed', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('原文')
  const first = c.optimize('s1', { mode: 'manual', text: '原文' })
  c.src.api.calls[0].fail(Object.assign(new Error('模型响应超时，原文未改动。'), { code: 'TIMEOUT' }))
  await first
  assert.deepEqual(c.getSessionState('s1'), { status: 'error', mode: 'manual', original: '原文', message: '模型响应超时，原文未改动。' })
  assert.equal(shell.state.getSnapshot().draft, '原文')
  assert.equal(shell.calls.length, 0)
  const retried = c.retry('s1')
  c.src.api.calls[1].succeed('优化结果')
  await retried
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(shell.state.getSnapshot().draft, '优化结果')
  assert.equal(shell.calls.length, 0)
})

test('edits or a reference chip arriving during optimization prevent a stale refill', async (t) => {
  const edited = makeHarness(t)
  const a = edited.shellForTest('s1')
  a.setDraft('原文')
  const first = edited.optimize('s1', { mode: 'manual', text: '原文' })
  a.setDraft('用户刚改过')
  edited.src.api.calls[0].succeed('旧结果')
  await first
  assert.equal(edited.getSessionState('s1').status, 'error')
  assert.match(edited.getSessionState('s1').message, /内容已变化/)
  assert.equal(a.state.getSnapshot().draft, '用户刚改过')

  const chipped = makeHarness(t)
  const b = chipped.shellForTest('s1')
  b.setDraft('原文')
  const second = chipped.optimize('s1', { mode: 'manual', text: '原文' })
  b.state.update({ occurrences: [{ start: 0, end: 2 }] })
  chipped.src.api.calls[0].succeed('优化结果')
  await second
  assert.equal(chipped.getSessionState('s1').status, 'error')
  assert.equal(b.state.getSnapshot().draft, '原文')
})

test('cancel and external AbortError release loading without modifying the draft or sending', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('保持原文')
  const pending = c.optimize('s1', { mode: 'manual', text: '保持原文' })
  assert.equal(c.cancel('s1'), true)
  assert.equal(c.src.api.calls[0].aborted, true)
  await pending
  assert.equal(c.getSessionState('s1').status, 'idle')
  assert.equal(shell.state.getSnapshot().draft, '保持原文')
  assert.equal(shell.calls.length, 0)

  const second = c.optimize('s1', { mode: 'manual', text: '保持原文' })
  c.src.api.calls[1].fail(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }))
  await second
  assert.equal(c.src.api.calls[1].aborted, false)
  assert.equal(c.getSessionState('s1').status, 'idle')
  assert.equal(shell.state.getSnapshot().draft, '保持原文')
})

test('ordinary native sends always pass raw, even with retired automatic flags set or after a manual result', async (t) => {
  const c = makeHarness(t, { config: { optimizeBeforeSend: true, autoOptimize: true, autoSendOptimized: true } })
  const shell = c.shellForTest('s1')
  for (const draft of ['帮我写周报', '第二条原始消息', '/goal 完成插件', '']) {
    if (draft === '') break
    shell.setDraft(draft)
    shell.submit('queue', 'enter')
  }
  assert.equal(shell.calls.length, 3)
  assert.deepEqual(shell.calls.map(call => call.draft), ['帮我写周报', '第二条原始消息', '/goal 完成插件'])
  assert.equal(c.src.api.calls.length, 0, 'no implicit optimizer request may originate from native send')
  assert.equal(c.getSessionState('s1').status, 'idle')

  shell.setDraft('原始文本')
  const manual = c.optimize('s1', { mode: 'manual', text: '原始文本' })
  c.src.api.calls[0].succeed('优化后的文本')
  await manual
  assert.equal(shell.calls.length, 3, 'manual optimize itself sends nothing')
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 4)
  assert.equal(shell.calls[3].draft, '优化后的文本')
  assert.equal(c.src.api.calls.length, 1, 'ordinary send of the reviewed result sends it once without another optimizer call')
  assert.equal(c.getSessionState('s1').status, 'idle')
})

test('ordinary native send after undo sends the restored original raw; manual mode still blocks a concurrent native submit', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('原始文本')
  const pending = c.optimize('s1', { mode: 'manual', text: '原始文本' })
  c.src.api.calls[0].succeed('优化后的文本')
  await pending
  assert.equal(c.undo('s1'), true)
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '原始文本')
  assert.equal(c.src.api.calls.length, 1)

  shell.setDraft('正在手动优化')
  const inFlight = c.optimize('s1', { mode: 'manual', text: '正在手动优化' })
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 1, 'native send is blocked while the optimizer holds the draft')
  assert.equal(c.src.api.calls.length, 2)
  c.src.api.calls[1].succeed('手动优化结果')
  await inFlight
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 2)
  assert.equal(shell.calls[1].draft, '手动优化结果')
})

test('optimizeAndSend optimizes with the saved group and sends the optimized draft exactly once on success', async (t) => {
  const c = makeHarness(t, { config: { selectedGroupId: 'smart', optimizeSendDelayMs: 0 } })
  const shell = c.shellForTest('s1')
  shell.setDraft('写一个发布计划')
  const pending = c.optimizeAndSend('s1', {})
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '写一个发布计划', groupId: 'smart', mode: 'send' })
  assert.deepEqual(c.getSessionState('s1'), { status: 'loading', mode: 'send', original: '写一个发布计划' })
  assert.equal(shell.calls.length, 0, 'nothing is sent before optimization succeeds')
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 0, 'native submit stays blocked while explicit optimize-and-send is in flight')
  assert.equal(c.src.api.calls.length, 1, 'repeat activation cannot start another optimizer request')
  await c.optimizeAndSend('s1', {})
  assert.equal(c.src.api.calls.length, 1)

  c.src.api.calls[0].succeed({ optimizedText: '请制定包含目标、时间表和责任人的发布计划。', group: { id: 'smart', label: '智能匹配' } })
  await pending
  await tick()
  assert.equal(c.getSessionState('s1').status, 'sent')
  assert.equal(c.getSessionState('s1').changed, true)
  assert.equal(c.getSessionState('s1').groupId, 'smart')
  assert.equal(shell.state.getSnapshot().draft, '请制定包含目标、时间表和责任人的发布计划。')
  assert.equal(shell.calls.length, 1)
  assert.deepEqual(shell.calls[0], { mode: 'queue', source: 'click', allowEmpty: false, draft: '请制定包含目标、时间表和责任人的发布计划。' })
})

test('the buffered transport opens the same cancellable review window before sending', async (t) => {
  const c = makeHarness(t, { config: { optimizeSendDelayMs: 40 } })
  const shell = c.shellForTest('s1')
  shell.setDraft('写一个发布计划')
  const pending = c.optimizeAndSend('s1', {})
  c.src.api.calls[0].succeed({ optimizedText: '请制定包含目标、时间表和责任人的发布计划。', group: { id: 'smart', label: '智能匹配' } })
  await pending
  assert.equal(c.getSessionState('s1').status, 'waiting-send', 'the buffered path no longer submits immediately')
  assert.equal(shell.calls.length, 0, 'no submit during the review window')
  assert.equal(shell.state.getSnapshot().draft, '请制定包含目标、时间表和责任人的发布计划。')
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 0, 'native submit stays blocked while the review window is open')
  await new Promise(resolve => setTimeout(resolve, 90))
  assert.equal(c.getSessionState('s1').status, 'sent')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请制定包含目标、时间表和责任人的发布计划。')
})

test('the composer pre-send switch writes the accepted config and surfaces a rejected write as the error note', async (t) => {
  const c = makeHarness(t, { config: { preSendOptimize: false } })
  const shell = c.shellForTest('s1')
  shell.setDraft('原文')
  assert.equal(await c.setPreSendOptimize('s1', true), true)
  assert.deepEqual(c.src.form.setCalls.at(-1), ['preSendOptimize', true])
  assert.equal(c.preSendOptimize, true, 'the submit gate observes the new value immediately')
  assert.equal(c.getSessionState('s1').status, 'idle', 'a successful toggle leaves no error note')

  const rejecting = makeHarness(t, { config: { preSendOptimize: true }, formOptions: { accept: false } })
  rejecting.shellForTest('s1')
  assert.equal(await rejecting.setPreSendOptimize('s1', false), false)
  const failed = rejecting.getSessionState('s1')
  assert.equal(failed.status, 'error')
  assert.ok(failed.message.includes('发送前优化开关保存被拒绝'), failed.message)
  rejecting.dispose()
})

test('optimizeAndSend failure keeps the original and sends nothing; retry preserves the explicit send intent', async (t) => {
  const c = makeHarness(t, { config: { optimizeSendDelayMs: 0 } })
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写邮件')
  const first = c.optimizeAndSend('s1', {})
  c.src.api.calls[0].fail(Object.assign(new Error('模型响应超时，原文未改动。'), { code: 'TIMEOUT' }))
  await first
  assert.deepEqual(c.getSessionState('s1'), { status: 'error', mode: 'send', original: '帮我写邮件', message: '模型响应超时，原文未改动。' })
  assert.equal(shell.state.getSnapshot().draft, '帮我写邮件')
  assert.equal(shell.calls.length, 0)

  const retried = c.retry('s1')
  assert.equal(c.src.api.calls.length, 2)
  assert.deepEqual(c.src.api.calls[1].request, { sessionId: 's1', text: '帮我写邮件', groupId: 'dev', mode: 'send' })
  c.src.api.calls[1].succeed('请写一封简洁的请假邮件，说明时间和工作交接安排。')
  await retried
  await tick()
  assert.equal(c.getSessionState('s1').status, 'sent')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请写一封简洁的请假邮件，说明时间和工作交接安排。')
})

test('cancelling optimize-and-send aborts without sending and late success is ignored', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('原始输入')
  const pending = c.optimizeAndSend('s1', {})
  assert.equal(c.cancel('s1'), true)
  assert.equal(c.src.api.calls[0].aborted, true)
  await pending
  await tick()
  assert.equal(c.getSessionState('s1').status, 'idle')
  assert.equal(shell.state.getSnapshot().draft, '原始输入')
  assert.equal(shell.calls.length, 0)
  await c.retry('s1')
  assert.equal(c.src.api.calls.length, 1, 'a cancelled send operation is not retried implicitly')
  assert.equal(c.getSessionState('s1').status, 'idle')
})

test('the gesture career override applies only to that optimize-and-send operation and never changes the saved default', async (t) => {
  const groups = [
    { id: 'req', label: '需求拆解', prompt: '需求规则' },
    { id: 'ops', label: '运维保障', prompt: '运维规则', enabled: false },
    { id: 'dev', label: '代码开发', prompt: '代码规则' },
  ]
  const c = makeHarness(t, { config: { groupsJson: JSON.stringify(groups), selectedGroupId: 'dev', optimizeSendDelayMs: 0 } })
  const shell = c.shellForTest('s1')
  shell.setDraft('整理会议纪要')
  const setCallsBefore = c.src.form.setCalls.length
  const pending = c.optimizeAndSend('s1', { groupId: 'req' })
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '整理会议纪要', groupId: 'req', mode: 'send' })
  assert.equal(c.src.form.setCalls.length, setCallsBefore, 'gesture selection performs no settings write')
  assert.equal(c.src.form.snapshot.value.selectedGroupId, 'dev')
  c.src.api.calls[0].succeed({ optimizedText: '请整理会议结论、负责人和截止时间。', group: { id: 'req', label: '需求拆解' } })
  await pending
  await tick()
  assert.equal(c.getSessionState('s1').status, 'sent')
  assert.equal(c.getSessionState('s1').groupId, 'req')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请整理会议结论、负责人和截止时间。')

  // A disabled/invalid gesture career resolves to smart instead of using a disabled role or leaking into settings.
  shell.setDraft('下一条')
  const next = c.optimizeAndSend('s1', { groupId: 'ops' })
  assert.equal(c.src.api.calls[1].request.groupId, 'smart')
  assert.equal(c.src.api.calls[1].request.mode, 'send')
  c.src.api.calls[1].succeed({ optimizedText: '请补充下一条的目标、范围与验收。', group: { id: 'smart', label: '智能匹配' } })
  await next
  await tick()
  assert.equal(c.getSessionState('s1').status, 'sent')
  assert.equal(c.src.form.snapshot.value.selectedGroupId, 'dev')
})

test('a native submit exception after successful optimization keeps the optimized draft and never retries or re-sends automatically', async (t) => {
  const c = makeHarness(t, { nativeThrows: true, config: { optimizeSendDelayMs: 0 } })
  const shell = c.shellForTest('s1')
  shell.setDraft('原文')
  const pending = c.optimizeAndSend('s1', {})
  c.src.api.calls[0].succeed('优化稿')
  await pending
  await tick()
  const state = c.getSessionState('s1')
  assert.equal(state.status, 'success', 'the result is retained for manual recovery rather than claiming it was sent')
  assert.equal(shell.state.getSnapshot().draft, '优化稿')
  assert.equal(shell.calls.length, 1, 'native submit was attempted exactly once')
  assert.equal(c.src.api.calls.length, 1, 'the controller does not automatically retry or re-send')
})

test('explicit optimize-and-send without an attached native shell reports failure without calling the optimizer', async (t) => {
  const c = makeHarness(t)
  c.getShell = () => undefined
  const before = c.src.api.calls.length
  await c.optimizeAndSend('s1', { text: '原文' })
  assert.equal(c.src.api.calls.length, before)
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.equal(c.getSessionState('s1').mode, 'send')
})

test('dispose aborts explicit send work and restores the wrapped hub and shell prototypes', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('待优化')
  const pending = c.optimizeAndSend('s1', {})
  assert.notEqual(Object.getPrototypeOf(c.src.hub).shellFor, c.src.originalShellFor)
  assert.notEqual(Object.getPrototypeOf(shell).submit, c.src.originalSubmit)
  c.dispose()
  assert.equal(c.src.api.calls[0].aborted, true)
  await pending
  assert.equal(Object.getPrototypeOf(c.src.hub).shellFor, c.src.originalShellFor)
  assert.equal(Object.getPrototypeOf(shell).submit, c.src.originalSubmit)
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '待优化')
})

test('manual optimization stays locked for the same optimized text and career, unlocks on edit, undo, or another career', async (t) => {
  const groups = [
    { id: 'req', label: '需求拆解', prompt: '需求规则' },
    { id: 'qa', label: '软件测试', prompt: '测试规则' },
  ]
  const c = makeHarness(t, { config: { groupsJson: JSON.stringify(groups), selectedGroupId: 'smart' } })
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写周报')
  const first = c.optimize('s1', { mode: 'manual', text: '帮我写周报' })
  c.src.api.calls[0].succeed({ optimizedText: '请帮我写一份结构清晰的本周工作周报。', group: { id: 'smart', label: '智能匹配' } })
  await first
  assert.equal(c.getSessionState('s1').status, 'success')
  await c.optimize('s1', { mode: 'manual', text: '请帮我写一份结构清晰的本周工作周报。' })
  assert.equal(c.src.api.calls.length, 1)
  assert.equal(shell.calls.length, 0)

  assert.equal(await c.setGroup('qa'), true)
  const next = c.optimize('s1', { mode: 'manual', text: shell.state.getSnapshot().draft })
  assert.equal(c.src.api.calls.length, 2)
  assert.equal(c.src.api.calls[1].request.groupId, 'qa')
  c.src.api.calls[1].succeed({ optimizedText: '请按软件测试方法补充验证点。', group: { id: 'qa', label: '软件测试' } })
  await next
  assert.equal(shell.state.getSnapshot().draft, '请按软件测试方法补充验证点。')
  assert.equal(shell.calls.length, 0)
})

test('non-throwing unchanged optimizations do not offer undo and sessions keep independent states', async (t) => {
  const c = makeHarness(t, { sessionIds: ['one', 'two'] })
  const one = c.shellForTest('one')
  const two = c.shellForTest('two')
  one.setDraft('原文')
  two.setDraft('另一个会话')
  const p1 = c.optimize('one', { mode: 'manual', text: '原文' })
  const p2 = c.optimize('two', { mode: 'manual', text: '另一个会话' })
  c.src.api.calls[0].succeed('原文')
  await p1
  assert.equal(c.getSessionState('one').status, 'success')
  assert.equal(c.getSessionState('one').changed, false)
  assert.equal(c.undo('one'), false)
  assert.equal(c.getSessionState('two').status, 'loading')
  c.src.api.calls[1].succeed('另一个会话的优化结果')
  await p2
  assert.equal(two.state.getSnapshot().draft, '另一个会话的优化结果')
  assert.equal(one.state.getSnapshot().draft, '原文')
})

test('setGroup validation, notice-field retirement and smart selection still behave as before', async (t) => {
  const c = makeHarness(t, { config: { noticeDurationMs: 3500, enhancementLevel: 'detailed', selectedGroupId: 'ui-ue' } })
  assert.equal(c.selectedGroupId, 'ui-ue')
  assert.equal(c.optimizeSendDelayMs, 3000, 'a config without the new delay uses the three-second default')
  assert.equal('noticeDurationMs' in c, false)
  assert.equal('enhancementLevel' in c, false)
  await assert.rejects(() => c.setGroup('   '), /有效的改写角色/)
  c.src.form.accept = false
  await assert.rejects(() => c.setGroup('ops'), /保存被拒绝/)
  c.src.form.snapshot = { ...c.src.form.snapshot, writable: false }
  await assert.rejects(() => c.setGroup('ops'), /不可写/)
  assert.equal(typeof c.setAuto, 'undefined', 'the retired automatic-optimization setter is removed')
  assert.equal('autoEnabled' in c, false)
})

/** Wait (bounded macrotask turns) until at least `n` api calls exist. */
async function waitCalls(controller, n) {
  for (let i = 0; i < 100 && controller.src.api.calls.length < n; i += 1) await tick()
  assert.ok(controller.src.api.calls.length >= n, `expected at least ${n} api call(s), got ${controller.src.api.calls.length}`)
}

const emptyResultFailure = () => Object.assign(new Error('模型没有返回可用的优化结果，原始文本未改动，请重试。'), { code: 'EMPTY_RESPONSE' })

test('a retryable empty-result failure is retried automatically and reports each retry before succeeding', async (t) => {
  const notes = []
  const c = makeHarness(t, { sleep: () => Promise.resolve(), notify: (message, level) => notes.push([level, message]) })
  const shell = c.shellForTest('s1')
  shell.setDraft('原文')
  const pending = c.optimize('s1', { mode: 'manual', text: '原文' })
  await waitCalls(c, 1)
  c.src.api.calls[0].fail(emptyResultFailure())
  await waitCalls(c, 2)
  c.src.api.calls[1].fail(emptyResultFailure())
  await waitCalls(c, 3)
  c.src.api.calls[2].succeed('优化结果')
  await pending
  assert.equal(c.src.api.calls.length, 3, 'one initial call plus two automatic retries')
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(shell.state.getSnapshot().draft, '优化结果')
  assert.deepEqual(notes.map(note => note[0]), ['warning', 'warning'], 'two retry notices and no error once it succeeds')
  assert.match(notes[0][1], /自动重试（第 1\/2 次）/)
})

test('a persistently failing retryable error stops after two retries and surfaces the error once via Messages', async (t) => {
  const notes = []
  const c = makeHarness(t, { sleep: () => Promise.resolve(), notify: (message, level) => notes.push([level, message]) })
  const shell = c.shellForTest('s1')
  shell.setDraft('原文')
  const pending = c.optimize('s1', { mode: 'manual', text: '原文' })
  await waitCalls(c, 1)
  c.src.api.calls[0].fail(emptyResultFailure())
  await waitCalls(c, 2)
  c.src.api.calls[1].fail(emptyResultFailure())
  await waitCalls(c, 3)
  c.src.api.calls[2].fail(emptyResultFailure())
  await pending
  assert.equal(c.src.api.calls.length, 3, 'the retry budget caps at two extra attempts')
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.equal(shell.state.getSnapshot().draft, '原文', 'the original stays untouched after the final failure')
  assert.deepEqual(notes.map(note => note[0]), ['warning', 'warning', 'error'], 'two retry notices then a single final error')
})

test('a non-retryable failure is surfaced immediately without any automatic retry', async (t) => {
  const notes = []
  const c = makeHarness(t, { sleep: () => Promise.resolve(), notify: (message, level) => notes.push([level, message]) })
  const pending = c.optimize('s1', { mode: 'manual', text: '原文' })
  await waitCalls(c, 1)
  c.src.api.calls[0].fail(Object.assign(new Error('未找到可用的模型，请先在 DSH 中选择模型或配置默认模型。'), { code: 'NO_MODEL' }))
  await pending
  assert.equal(c.src.api.calls.length, 1, 'service/config failures are not retried')
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.deepEqual(notes.map(note => note[0]), ['error'], 'only the final error is reported')
})

test('cancelling during the retry wait stops the loop without starting another call', async (t) => {
  const notes = []
  const c = makeHarness(t, { sleep: () => Promise.resolve(), notify: (message, level) => notes.push([level, message]) })
  const pending = c.optimize('s1', { mode: 'manual', text: '原文' })
  await waitCalls(c, 1)
  c.src.api.calls[0].fail(emptyResultFailure())
  c.cancel('s1')
  await pending
  assert.equal(c.src.api.calls.length, 1, 'a cancel during the retry wait prevents the next attempt')
  assert.equal(c.getSessionState('s1').status, 'idle')
})
