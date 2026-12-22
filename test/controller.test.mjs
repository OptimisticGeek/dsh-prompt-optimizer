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
      value: { systemPrompt: '规则', optimizeBeforeSend: false, selectedGroupId: 'dev', ...value },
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

function makeHarness(t, { auto = false, config = {}, sessionIds = ['s1'], api = createApi(), formOptions = {} } = {}) {
  class FakeShell {
    constructor(sessionId) {
      this.calls = []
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
  const form = new FakeForm({ optimizeBeforeSend: auto, ...config }, formOptions)
  const controller = new PromptOptimizerController({ ctx, form, api: api.optimize })
  controller.src = { api, form, hub, bindings, controller, originalShellFor, originalSubmit }
  controller.shellForTest = (id = 's1') => hub.shellFor(bindings[id])
  t.after(() => { controller.dispose() })
  return controller
}

test('manual optimization shows loading, refills the draft on success, and undo restores the original', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写周报')
  const pending = c.optimize('s1', { mode: 'manual', text: '帮我写周报' })
  assert.deepEqual(c.getSessionState('s1'), { status: 'loading', mode: 'manual', original: '帮我写周报' })
  assert.equal(shell.state.getSnapshot().draft, '帮我写周报')
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '帮我写周报', groupId: 'dev', mode: 'manual' })
  c.src.api.calls[0].succeed('请帮我写一份结构清晰的本周工作周报。')
  await pending
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.getSessionState('s1').changed, true)
  assert.equal(shell.state.getSnapshot().draft, '请帮我写一份结构清晰的本周工作周报。')
  assert.equal(shell.calls.length, 0, 'manual optimization never sends the message')
  assert.equal(c.undo('s1'), true)
  assert.equal(shell.state.getSnapshot().draft, '帮我写周报')
  assert.equal(c.getSessionState('s1').status, 'undone')
  assert.equal(c.getSessionState('s1').message, '已恢复原文。')
})

test('a failed optimization reports the failure and leaves the original draft untouched; retry can succeed', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('原始需求')
  const first = c.optimize('s1', { mode: 'manual', text: '原始需求' })
  const failure = Object.assign(new Error('模型请求过于频繁，请稍后重试。'), { code: 'RATE_LIMIT' })
  c.src.api.calls[0].fail(failure)
  await first
  const state = c.getSessionState('s1')
  assert.equal(state.status, 'error')
  assert.match(state.message, /过于频繁/)
  assert.equal(shell.state.getSnapshot().draft, '原始需求')
  assert.equal(shell.calls.length, 0)
  const retry = c.retry('s1')
  assert.equal(c.getSessionState('s1').status, 'loading')
  c.src.api.calls[1].succeed('经过优化的清晰需求')
  await retry
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(shell.state.getSnapshot().draft, '经过优化的清晰需求')
  assert.equal(c.src.api.calls[1].request.text, '原始需求')
})

test('edits made while optimizing are never overwritten; the stale result is discarded', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('第一版需求')
  const pending = c.optimize('s1', { mode: 'manual', text: '第一版需求' })
  shell.setDraft('第一版需求\n补充：必须使用中文')
  c.src.api.calls[0].succeed('模型返回的第一版优化结果')
  await pending
  assert.equal(shell.state.getSnapshot().draft, '第一版需求\n补充：必须使用中文')
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.match(c.getSessionState('s1').message, /未应用本次结果/)
  assert.equal(c.undo('s1'), false)
})

test('a reference chip inserted while optimizing prevents refill and keeps the edited draft', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('请参考这个内容')
  const pending = c.optimize('s1', { mode: 'manual', text: '请参考这个内容' })
  shell.state.update({ occurrences: [{ start: 3, end: 9 }] })
  c.src.api.calls[0].succeed('模型返回结果')
  await pending
  assert.equal(shell.state.getSnapshot().draft, '请参考这个内容')
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.match(c.getSessionState('s1').message, /内容已变化/)
})

test('cancel aborts loading and keeps the draft; late settlement is ignored', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('保持原文')
  const pending = c.optimize('s1', { mode: 'manual', text: '保持原文' })
  assert.equal(c.cancel('s1'), true)
  assert.equal(c.getSessionState('s1').status, 'idle')
  assert.equal(shell.state.getSnapshot().draft, '保持原文')
  assert.equal(c.src.api.calls[0].aborted, true)
  c.src.api.calls[0].succeed('迟到的结果')
  await pending; await tick()
  assert.equal(shell.state.getSnapshot().draft, '保持原文')
  assert.equal(c.getSessionState('s1').status, 'idle')
})

test('a transport AbortError raised outside cancel releases loading so the draft can be optimized again', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('保持原文')
  const pending = c.optimize('s1', { mode: 'manual', text: '保持原文' })
  const transportAbort = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })
  c.src.api.calls[0].fail(transportAbort)
  await pending
  assert.equal(c.src.api.calls[0].aborted, false, 'the controller itself did not cancel the request')
  assert.equal(c.getSessionState('s1').status, 'idle', 'loading must not stick after an external abort')
  assert.equal(shell.state.getSnapshot().draft, '保持原文')
  const again = c.optimize('s1', { mode: 'manual', text: '保持原文' })
  assert.equal(c.getSessionState('s1').status, 'loading', 'a fresh attempt is accepted instead of being ignored as still in flight')
  assert.equal(c.src.api.calls.length, 2)
  c.src.api.calls[1].succeed('重新优化后的结果')
  await again
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(shell.state.getSnapshot().draft, '重新优化后的结果')
})

test('automatic mode optimizes on send, refills, and submits the optimized draft automatically once', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('写一个发布计划')
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 0, 'the raw draft must not be sent before optimization completes')
  assert.equal(c.src.api.calls.length, 1)
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '写一个发布计划', groupId: 'dev', mode: 'auto' })
  assert.deepEqual(c.getSessionState('s1'), { status: 'loading', mode: 'auto', original: '写一个发布计划' })
  shell.submit('queue', 'enter')
  assert.equal(c.src.api.calls.length, 1, 'a second send while loading must not start another request')
  assert.equal(shell.calls.length, 0, 'a second send while loading stays blocked')
  c.src.api.calls[0].succeed('请制定一个包含目标、时间表和责任人的软件发布计划。')
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(c.getSessionState('s1').changed, true)
  assert.equal(c.getSessionState('s1').groupId, 'dev')
  assert.equal(shell.state.getSnapshot().draft, '请制定一个包含目标、时间表和责任人的软件发布计划。')
  assert.equal(shell.calls.length, 1, 'the intercepted send resumes automatically with the optimized text')
  assert.equal(shell.calls[0].draft, '请制定一个包含目标、时间表和责任人的软件发布计划。')
  assert.equal(shell.calls[0].source, 'enter')
  assert.equal(c.src.api.calls.length, 1)
})

test('automatic failure keeps the original and does not send; sending again retries and then auto-sends the optimized text', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我分析数据')
  shell.submit()
  c.src.api.calls[0].fail(Object.assign(new Error('当前模型缺少凭据，请先在 DSH 中登录或配置 API Key。'), { code: 'MISSING_CREDENTIAL' }))
  await tick()
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.equal(c.getSessionState('s1').mode, 'auto')
  assert.equal(shell.state.getSnapshot().draft, '帮我分析数据')
  assert.equal(shell.calls.length, 0, 'failed auto optimization never sends raw or partial text')
  shell.submit()
  assert.equal(c.src.api.calls.length, 2)
  assert.equal(c.getSessionState('s1').status, 'loading')
  c.src.api.calls[1].succeed('请分析附件中的数据，说明趋势、异常点和结论。')
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请分析附件中的数据，说明趋势、异常点和结论。')
})

test('turning automatic mode off cancels an automatic in-flight call, allowing the untouched original to send', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('原始输入')
  shell.submit()
  assert.equal(c.src.api.calls[0].aborted, false)
  await c.src.form.set('optimizeBeforeSend', false)
  await tick()
  assert.equal(c.src.api.calls[0].aborted, true)
  assert.equal(c.getSessionState('s1').status, 'idle')
  assert.equal(shell.state.getSnapshot().draft, '原始输入')
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '原始输入')
  assert.equal(c.src.api.calls.length, 1)
})

test('turning automatic mode off does not cancel a manual optimization already in flight', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('手动优化中')
  const pending = c.optimize('s1', { mode: 'manual', text: '手动优化中' })
  await c.src.form.set('optimizeBeforeSend', false)
  assert.equal(c.src.api.calls[0].aborted, false)
  assert.equal(c.getSessionState('s1').status, 'loading')
  c.src.api.calls[0].succeed('手动优化结果')
  await pending
  assert.equal(shell.state.getSnapshot().draft, '手动优化结果')
  assert.equal(c.getSessionState('s1').mode, 'manual')
})

test('自动优化 on still leaves manual icon optimization refill-only; after undo the next send auto-optimizes again', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('原始文本')
  const pending = c.optimize('s1', { mode: 'manual', text: '原始文本' })
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '原始文本', groupId: 'dev', mode: 'manual' })
  c.src.api.calls[0].succeed('优化后的文本')
  await pending
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(shell.calls.length, 0, 'manual optimization never auto-sends even when 自动优化 is on')
  assert.equal(c.undo('s1'), true)
  assert.equal(shell.state.getSnapshot().draft, '原始文本')
  assert.equal(c.getSessionState('s1').status, 'undone')
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 0, 'with 自动优化 on, sending after undo must wait for a fresh optimization')
  assert.equal(c.src.api.calls.length, 2)
  assert.deepEqual(c.src.api.calls[1].request, { sessionId: 's1', text: '原始文本', groupId: 'dev', mode: 'auto' })
  assert.equal(c.getSessionState('s1').status, 'loading')
  c.src.api.calls[1].succeed('重新优化后的文本')
  await tick()
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '重新优化后的文本')
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
})

test('manual optimization with 自动优化 on only refills; sending an edited result auto-optimizes the edited draft', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('原始文本')
  const pending = c.optimize('s1', { mode: 'manual', text: '原始文本' })
  c.src.api.calls[0].succeed('优化后的文本')
  await pending
  assert.equal(shell.calls.length, 0)
  assert.equal(c.getSessionState('s1').status, 'success')
  shell.setDraft('优化后的文本，再加一句我的修改')
  assert.equal(c.undo('s1'), false)
  assert.equal(shell.state.getSnapshot().draft, '优化后的文本，再加一句我的修改')
  shell.submit()
  assert.equal(shell.calls.length, 0, 'an edited draft is optimizable even when the previous result came from the manual icon')
  assert.equal(c.src.api.calls.length, 2)
  assert.deepEqual(c.src.api.calls[1].request, {
    sessionId: 's1', text: '优化后的文本，再加一句我的修改', groupId: 'dev', mode: 'auto',
  })
  assert.equal(c.getSessionState('s1').status, 'loading')
  c.src.api.calls[1].succeed('请把优化后的文本再补一句我的修改，保持原意。')
  await tick()
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请把优化后的文本再补一句我的修改，保持原意。')
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
})

test('with 自动优化 on, sending an untouched manual result does not optimize it twice', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('原始文本')
  const pending = c.optimize('s1', { mode: 'manual', text: '原始文本' })
  c.src.api.calls[0].succeed('优化后的文本')
  await pending
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.getSessionState('s1').optimized, '优化后的文本')
  shell.submit()
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '优化后的文本', 'the reviewed result is already optimized')
  assert.equal(c.src.api.calls.length, 1, 'no second optimizer call for the untouched result')
  assert.equal(c.getSessionState('s1').status, 'idle')
})

test('with 自动优化 off, sending after undo still sends the restored original directly', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('原始文本')
  const pending = c.optimize('s1', { mode: 'manual', text: '原始文本' })
  c.src.api.calls[0].succeed('优化后的文本')
  await pending
  assert.equal(c.undo('s1'), true)
  assert.equal(c.getSessionState('s1').status, 'undone')
  shell.submit()
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '原始文本')
  assert.equal(c.src.api.calls.length, 1)
  assert.equal(c.getSessionState('s1').status, 'idle')
})

test('automatic mode skips slash commands and drafts with reference chips, and manual mode is disabled while loading another optimization', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('/goal 完成插件')
  shell.submit()
  assert.equal(shell.calls.length, 1)
  assert.equal(c.src.api.calls.length, 0)
  shell.setDraft('参考这个文件')
  shell.state.update({ occurrences: [{ start: 0, end: 2 }] })
  shell.submit()
  assert.equal(shell.calls.length, 2)
  assert.equal(c.src.api.calls.length, 0)
  shell.state.update({ occurrences: [] })
  shell.setDraft('普通消息')
  await c.src.form.set('optimizeBeforeSend', false)
  const pending = c.optimize('s1', { mode: 'manual', text: '普通消息' })
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 2, 'submit is blocked while a manual optimization is in flight')
  c.src.api.calls[0].succeed('优化结果')
  await pending
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 3)
  assert.equal(shell.calls[2].draft, '优化结果')
})

test('setAuto persists the merged 自动优化 option through the config form and reports rejected or unwritable writes', async (t) => {
  const c = makeHarness(t)
  assert.equal(await c.setAuto(true), true)
  assert.deepEqual(c.src.form.setCalls.at(-1), ['optimizeBeforeSend', true])
  assert.equal(c.autoEnabled, true)
  c.src.form.accept = false
  await assert.rejects(() => c.setAuto(false), /保存被拒绝/)
  assert.equal(c.autoEnabled, true)
  c.src.form.snapshot = { ...c.src.form.snapshot, writable: false }
  await assert.rejects(() => c.setAuto(false), /不可写/)
})

test('自动优化 defaults off: Enter sends the raw draft with no optimizer call or interception', async (t) => {
  const c = makeHarness(t)
  assert.equal(c.autoEnabled, false)
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写周报')
  shell.submit()
  assert.equal(c.src.api.calls.length, 0)
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '帮我写周报')
  assert.equal(c.getSessionState('s1').status, 'idle')
})

test('toggling 自动优化 on intercepts the next send once and turning it off restores direct sending', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  await c.setAuto(true)
  shell.setDraft('把需求说清楚')
  shell.submit()
  assert.equal(shell.calls.length, 0, 'send waits for the optimizer while 自动优化 is on')
  assert.equal(c.src.api.calls.length, 1)
  c.src.api.calls[0].succeed('请把需求的目标、范围和验收标准说清楚。')
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请把需求的目标、范围和验收标准说清楚。')

  await c.setAuto(false)
  shell.setDraft('这是一条不再自动优化的新消息')
  shell.submit()
  assert.equal(c.src.api.calls.length, 1, 'off sends directly without another optimizer request')
  assert.equal(shell.calls.length, 2)
  assert.equal(shell.calls[1].draft, '这是一条不再自动优化的新消息')
})

test('dispose aborts work and restores the wrapped hub and shell prototypes', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('待优化')
  shell.submit()
  assert.equal(c.src.hub.shellFor, c.src.hub.shellFor)
  assert.notEqual(Object.getPrototypeOf(c.src.hub).shellFor, c.src.originalShellFor)
  assert.notEqual(Object.getPrototypeOf(shell).submit, c.src.originalSubmit)
  c.dispose()
  assert.equal(c.src.api.calls[0].aborted, true)
  assert.equal(Object.getPrototypeOf(c.src.hub).shellFor, c.src.originalShellFor)
  assert.equal(Object.getPrototypeOf(shell).submit, c.src.originalSubmit)
  shell.submit('queue', 'enter')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '待优化')
})

test('non-throwing unchanged optimizations do not offer an undo and sessions keep independent states', async (t) => {
  const c = makeHarness(t, { sessionIds: ['one', 'two'] })
  const one = c.shellForTest('one'), two = c.shellForTest('two')
  one.setDraft('原文'); two.setDraft('另一个会话')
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
test('manual optimization routes to the group selected through setGroup and returns its metadata', async (t) => {
  const groups = [
    { id: 'req', label: '需求拆解', prompt: '需求规则' },
    { id: 'ops', label: '运维保障', prompt: '运维规则' },
    { id: 'dev', label: '代码开发', prompt: '代码规则' },
  ]
  const c = makeHarness(t, { config: { groupsJson: JSON.stringify(groups), selectedGroupId: 'ops' } })
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写接口文档')
  assert.equal(await c.setGroup('dev'), true)
  assert.deepEqual(c.src.form.setCalls.at(-1), ['selectedGroupId', 'dev'])
  const pending = c.optimize('s1', { mode: 'manual', text: '帮我写接口文档' })
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '帮我写接口文档', groupId: 'dev', mode: 'manual' })
  c.src.api.calls[0].succeed({ optimizedText: '请为登录接口编写文档，说明请求、响应与错误码。', group: { id: 'dev', label: '代码开发' } })
  await pending
  assert.equal(shell.state.getSnapshot().draft, '请为登录接口编写文档，说明请求、响应与错误码。')
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.getSessionState('s1').changed, true)
  assert.equal(c.getSessionState('s1').groupId, 'dev')
  assert.equal(shell.calls.length, 0, 'manual optimization never auto-sends')
})

test('automatic optimization routes by the saved group and auto-sends with the group-specific result', async (t) => {
  const groups = [
    { id: 'req', label: '需求拆解', prompt: '需求规则' },
    { id: 'qa', label: '软件测试', prompt: '测试规则' },
  ]
  const c = makeHarness(t, { auto: true, config: { groupsJson: JSON.stringify(groups), selectedGroupId: 'qa' } })
  const shell = c.shellForTest('s1')
  shell.setDraft('整理会议纪要')
  shell.submit('queue', 'click')
  assert.equal(c.src.api.calls[0].request.groupId, 'qa')
  c.src.api.calls[0].succeed({ optimizedText: '请将会议讨论整理为纪要，列出结论、负责人和截止时间，不编造未提及的信息。', group: { id: 'qa', label: '软件测试' } })
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(c.getSessionState('s1').groupId, 'qa')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请将会议讨论整理为纪要，列出结论、负责人和截止时间，不编造未提及的信息。')
})

test('explicit retry of a failed automatic optimization keeps the resume callback and auto-sends on success', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写邮件')
  shell.submit()
  c.src.api.calls[0].fail(Object.assign(new Error('模型响应超时，原文未改动。'), { code: 'TIMEOUT' }))
  await tick()
  assert.equal(c.getSessionState('s1').status, 'error')
  assert.equal(shell.calls.length, 0)
  const retry = c.retry('s1')
  assert.equal(c.getSessionState('s1').status, 'loading')
  c.src.api.calls[1].succeed('请写一封简洁的请假邮件，说明时间和工作交接安排。')
  await retry
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请写一封简洁的请假邮件，说明时间和工作交接安排。')
})

test('自动优化 is one merged option and ignores obsolete separate auto flags', async (t) => {
  const c = makeHarness(t, { auto: true, config: { autoOptimize: false, autoSendOptimized: false } })
  assert.equal(c.autoEnabled, true)
  assert.equal('autoSend' in c, false, 'no separate direct-send preference remains')
  const shell = c.shellForTest('s1')
  shell.setDraft('整理需求')
  shell.submit()
  c.src.api.calls[0].succeed('请整理需求的目标、范围和验收标准。')
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent', 'legacy autoSendOptimized=false does not split the merged option')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请整理需求的目标、范围和验收标准。')
})

test('group selection syncs while removed notice duration and enhancement level are ignored', async (t) => {
  const c = makeHarness(t, { config: { noticeDurationMs: 3500, enhancementLevel: 'detailed', selectedGroupId: 'ui-ue' } })
  assert.equal('noticeDurationMs' in c, false)
  assert.equal(c.selectedGroupId, 'ui-ue')
  assert.equal('enhancementLevel' in c, false)
  await c.src.form.set('noticeDurationMs', 0)
  await c.src.form.set('enhancementLevel', 'minimal')
  assert.equal('noticeDurationMs' in c, false)
  assert.equal('enhancementLevel' in c, false)
})

test('setGroup rejects empty ids and unwritable or refused writes', async (t) => {
  const c = makeHarness(t)
  await assert.rejects(() => c.setGroup('   '), /有效的场景/)
  c.src.form.accept = false
  await assert.rejects(() => c.setGroup('ops'), /保存被拒绝/)
  c.src.form.snapshot = { ...c.src.form.snapshot, writable: false }
  await assert.rejects(() => c.setGroup('ops'), /不可写/)
})

test('manual optimization is locked after success until the draft changes or is explicitly undone', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写周报')
  const first = c.optimize('s1', { mode: 'manual', text: '帮我写周报' })
  c.src.api.calls[0].succeed('请帮我写一份结构清晰的本周工作周报，包含本周完成事项、问题与下周计划。')
  await first
  assert.equal(c.getSessionState('s1').status, 'success')
  const optimized = shell.state.getSnapshot().draft
  assert.equal(c.src.api.calls.length, 1)
  // Second click on the untouched optimized draft must be a no-op.
  await c.optimize('s1', { mode: 'manual', text: optimized })
  assert.equal(c.src.api.calls.length, 1)
  assert.equal(shell.state.getSnapshot().draft, optimized)
  // Editing the draft unlocks a new manual optimization.
  shell.setDraft(optimized + ' 语气更正式一些')
  const second = c.optimize('s1', { mode: 'manual', text: shell.state.getSnapshot().draft })
  assert.equal(c.src.api.calls.length, 2)
  c.src.api.calls[1].succeed('请帮我写一份结构清晰、语气正式的本周工作周报，包含本周完成事项、遇到的问题与下周计划。')
  await second
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(shell.state.getSnapshot().draft, '请帮我写一份结构清晰、语气正式的本周工作周报，包含本周完成事项、遇到的问题与下周计划。')
})

test('switching to a different scene unlocks manual optimization of the same draft', async (t) => {
  const groups = [
    { id: 'req', label: '需求拆解', prompt: '需求规则' },
    { id: 'qa', label: '软件测试', prompt: '测试规则' },
  ]
  const c = makeHarness(t, { config: { groupsJson: JSON.stringify(groups), selectedGroupId: 'smart' } })
  const shell = c.shellForTest('s1')
  shell.setDraft('帮我写个周报')
  const first = c.optimize('s1', { mode: 'manual', text: '帮我写个周报' })
  c.src.api.calls[0].succeed({ optimizedText: '帮我写一份周报', group: { id: 'smart', label: '智能优化' } })
  await first
  assert.equal(c.getSessionState('s1').groupId, 'smart')
  // Same scene and same draft: still locked.
  await c.optimize('s1', { mode: 'manual', text: '帮我写一份周报' })
  assert.equal(c.src.api.calls.length, 1)
  // Choosing another scene is an explicit new optimization intent.
  assert.equal(await c.setGroup('qa'), true)
  const second = c.optimize('s1', { mode: 'manual', text: '帮我写一份周报' })
  assert.equal(c.src.api.calls.length, 2)
  assert.equal(c.src.api.calls[1].request.groupId, 'qa')
  assert.equal(c.src.api.calls[1].request.text, '帮我写一份周报')
  c.src.api.calls[1].succeed({ optimizedText: '请按软件测试的方法补充本周质量检查要点。', group: { id: 'qa', label: '软件测试' } })
  await second
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.getSessionState('s1').groupId, 'qa')
  assert.equal(shell.state.getSnapshot().draft, '请按软件测试的方法补充本周质量检查要点。')
})

test('a successful state carries only what the UI uses; extra Host fields are dropped', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('图片粘贴后上传失败')
  const pending = c.optimize('s1', { mode: 'manual', text: '图片粘贴后上传失败' })
  c.src.api.calls[0].succeed({
    optimizedText: '请修复图片粘贴后的上传失败问题，并补上失败重试。',
    group: { id: 'dev', label: '代码开发' },
    usage: { inputTokens: 12 }, durationMs: 34, ptask: { installed: true },
  })
  await pending
  const state = c.getSessionState('s1')
  assert.deepEqual(Object.keys(state).sort(), ['changed', 'groupId', 'mode', 'optimized', 'original', 'status'])
  assert.equal(state.groupId, 'dev')
  assert.equal(shell.state.getSnapshot().draft, '请修复图片粘贴后的上传失败问题，并补上失败重试。')
})

test('manual optimization also stays locked when the model returns the original unchanged, then unlocks on edit or undo', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('请总结本周工作进展')
  const first = c.optimize('s1', { mode: 'manual', text: '请总结本周工作进展' })
  c.src.api.calls[0].succeed('请总结本周工作进展')
  await first
  assert.equal(c.getSessionState('s1').changed, false)
  await c.optimize('s1', { mode: 'manual', text: '请总结本周工作进展' })
  assert.equal(c.src.api.calls.length, 1, 'unchanged result must not be repeatedly optimized')
  shell.setDraft('请总结本周工作进展，并列出风险和下周计划')
  const second = c.optimize('s1', { mode: 'manual', text: shell.state.getSnapshot().draft })
  assert.equal(c.src.api.calls.length, 2)
  c.src.api.calls[1].succeed('请总结本周工作进展，列出已完成事项、风险和下周计划。')
  await second
  assert.equal(c.undo('s1'), true)
  assert.equal(shell.state.getSnapshot().draft, '请总结本周工作进展，并列出风险和下周计划')
  const third = c.optimize('s1', { mode: 'manual', text: shell.state.getSnapshot().draft })
  assert.equal(c.src.api.calls.length, 3, 'undo counts as an explicit change and unlocks optimization')
  c.src.api.calls[2].succeed('请总结本周工作进展、主要风险以及下周计划。')
  await third
  assert.equal(c.getSessionState('s1').status, 'success')
})

test('a successful result keeps the undo record and repeat-click lock until content changes', async (t) => {
  const c = makeHarness(t)
  const shell = c.shellForTest('s1')
  shell.setDraft('原始需求')
  const pending = c.optimize('s1', { mode: 'manual', text: '原始需求' })
  c.src.api.calls[0].succeed('优化后的清晰需求')
  await pending
  const kept = c.getSessionState('s1')
  assert.equal(kept.status, 'success')
  assert.equal('noticeHidden' in kept, false)
  assert.equal(kept.optimized, '优化后的清晰需求')
  await c.optimize('s1', { mode: 'manual', text: '优化后的清晰需求' })
  assert.equal(c.src.api.calls.length, 1, 'the same result and scene must not unlock another optimization')
  assert.equal(c.undo('s1'), true, 'the toolbar undo icon can still restore the original')
  assert.equal(shell.state.getSnapshot().draft, '原始需求')
  assert.equal(c.getSessionState('s1').status, 'undone')
})

test('a new draft after an auto-sent result is auto-optimized instead of being sent raw', async (t) => {
  const c = makeHarness(t, { auto: true })
  const shell = c.shellForTest('s1')
  shell.setDraft('第一条原始消息')
  shell.submit()
  c.src.api.calls[0].succeed('第一条优化后的消息')
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(shell.calls.length, 1)
  shell.setDraft('第二条原始消息')
  shell.submit('queue', 'enter')
  assert.equal(c.src.api.calls.length, 2)
  assert.equal(c.src.api.calls[1].request.text, '第二条原始消息')
  assert.equal(c.getSessionState('s1').status, 'loading')
  assert.equal(shell.calls.length, 1, 'second raw draft is intercepted, not sent directly')
  c.src.api.calls[1].succeed('第二条优化后的消息')
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(shell.calls.length, 2)
  assert.equal(shell.calls[1].draft, '第二条优化后的消息')
})

test('smart selection is default, sends one smart instruction request, and reports the selected smart mode', async (t) => {
  const unset = makeHarness(t, { config: { selectedGroupId: undefined } })
  assert.equal(unset.selectedGroupId, 'smart')
  const c = makeHarness(t, { config: { selectedGroupId: 'dev' } })
  const shell = c.shellForTest('s1')
  assert.equal(await c.setGroup('smart'), true)
  assert.deepEqual(c.src.form.setCalls.at(-1), ['selectedGroupId', 'smart'])
  assert.equal(c.selectedGroupId, 'smart')
  shell.setDraft('帮我写一个客户管理功能的需求文档')
  const pending = c.optimize('s1', { mode: 'manual', text: '帮我写一个客户管理功能的需求文档' })
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '帮我写一个客户管理功能的需求文档', groupId: 'smart', mode: 'manual' })
  c.src.api.calls[0].succeed({ optimizedText: '请帮我梳理客户管理功能的产品需求，包含目标用户、核心流程、范围边界和验收标准。', group: { id: 'smart', label: '智能优化' } })
  await pending
  assert.equal(c.src.api.calls.length, 1)
  assert.equal(c.getSessionState('s1').status, 'success')
  assert.equal(c.getSessionState('s1').groupId, 'smart')
  assert.equal(shell.state.getSnapshot().draft, '请帮我梳理客户管理功能的产品需求，包含目标用户、核心流程、范围边界和验收标准。')
})

test('choosing a concrete group after smart mode sends exactly that group and auto-sends with 自动优化 on', async (t) => {
  const c = makeHarness(t, { auto: true, config: { selectedGroupId: 'smart' } })
  const shell = c.shellForTest('s1')
  assert.equal(await c.setGroup('dev'), true)
  assert.deepEqual(c.src.form.setCalls.at(-1), ['selectedGroupId', 'dev'])
  shell.setDraft('帮我写一个客户管理功能的需求文档')
  shell.submit('queue', 'enter')
  assert.equal(c.src.api.calls.length, 1)
  assert.deepEqual(c.src.api.calls[0].request, { sessionId: 's1', text: '帮我写一个客户管理功能的需求文档', groupId: 'dev', mode: 'auto' })
  c.src.api.calls[0].succeed({ optimizedText: '请梳理客户管理功能的产品需求，说明用户场景、功能范围、优先级和验收标准。', group: { id: 'dev', label: '代码开发' } })
  await tick()
  assert.equal(c.getSessionState('s1').status, 'auto-sent')
  assert.equal(shell.calls.length, 1)
  assert.equal(shell.calls[0].draft, '请梳理客户管理功能的产品需求，说明用户场景、功能范围、优先级和验收标准。')
})
