import test from 'node:test'
import assert from 'node:assert/strict'
import { PromptOptimizerController } from '../src/client/controller.js'
import { checkSettingsDraft, createSettingsDraft } from '../src/client/settings-draft.js'
import { byAction, byField, flush, loadClientDefinition, mountSettings } from './helpers/settings-harness.mjs'

const settle = () => new Promise(resolve => setImmediate(resolve))

class Form {
  constructor(value = {}) {
    this.snapshot = { status: 'ready', writable: true, revision: 1, value: { selectedGroupId: 'smart', ...value } }
  }
  subscribe() { return () => {} }
  getSnapshot() { return this.snapshot }
}

function harness(t, { config = {} } = {}) {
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
      this.submits = []
      this._snapshot = { draft: '', phase: 'plain', occurrences: [] }
      this.state = {
        getSnapshot: () => this._snapshot,
        update: patch => { this._snapshot = { ...this._snapshot, ...patch } },
      }
    }
    setDraft(text) { this._snapshot = { ...this._snapshot, draft: text } }
    submit(mode, source) { this.submits.push({ mode, source, draft: this._snapshot.draft }) }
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
  return { controller, shell, calls }
}

test('with the switch off (default), native submits always pass through untouched', async (t) => {
  const { controller, shell, calls } = harness(t)
  shell.setDraft('原始草稿')
  const decision = controller.beforeSubmit(shell)
  assert.equal(decision.action, 'pass')
  await settle()
  assert.equal(calls.length, 0, 'no optimization is started while the switch is off')
  assert.equal(shell.submits.length, 0)
})

test('with the switch on, an un-optimized send is owned by one optimization and resumes the native submit once', async (t) => {
  const { controller, shell, calls } = harness(t, { config: { preSendOptimize: true, optimizeSendDelayMs: 0 } })
  shell.setDraft('原始草稿')
  const decision = controller.beforeSubmit(shell)
  assert.deepEqual(decision, { action: 'block', clear: false }, 'the submit waits for the rewrite')
  await settle()
  assert.equal(calls.length, 1, 'exactly one optimization pass owns the send')
  assert.equal(calls[0].request.mode, 'send')
  assert.equal(calls[0].request.text, '原始草稿')
  calls[0].resolve({ optimizedText: '优化后的草稿', group: { id: 'smart', label: '智能匹配' } })
  await settle()
  assert.equal(shell.submits.length, 1, 'the native submit resumes exactly once')
  assert.equal(shell.submits[0].draft, '优化后的草稿', 'the submitted text is the rewrite')
  assert.equal(calls.length, 1, 'the resumed submit is not optimized again')
})

test('an already-optimized draft is never re-optimized: the send passes through with no model call', async (t) => {
  const { controller, shell, calls } = harness(t, { config: { preSendOptimize: true } })
  shell.setDraft('优化后的草稿')
  controller.setState('s1', { status: 'success', mode: 'manual', original: '原始草稿', optimized: '优化后的草稿', changed: true, groupId: 'smart' })
  const decision = controller.beforeSubmit(shell)
  assert.equal(decision.action, 'pass')
  await settle()
  assert.equal(calls.length, 0, 'already-optimized content skips the pre-send pass')
  assert.equal(shell.submits.length, 0)
})

test('an empty draft passes through even with the switch on', async (t) => {
  const { controller, shell, calls } = harness(t, { config: { preSendOptimize: true } })
  shell.setDraft('   ')
  const decision = controller.beforeSubmit(shell)
  assert.equal(decision.action, 'pass')
  await settle()
  assert.equal(calls.length, 0)
})

test('a failed pre-send optimization keeps the draft, publishes an error and never sends un-optimized text', async (t) => {
  const { controller, shell, calls } = harness(t, { config: { preSendOptimize: true } })
  shell.setDraft('原始草稿')
  const decision = controller.beforeSubmit(shell)
  assert.equal(decision.action, 'block')
  await settle()
  calls[0].reject(new Error('模型服务不可用'))
  await settle()
  assert.equal(shell.submits.length, 0, 'a failed rewrite must not send the original')
  assert.equal(shell.state.getSnapshot().draft, '原始草稿', 'the draft survives the failure')
  assert.equal(controller.getSessionState('s1').status, 'error')
  const retry = controller.beforeSubmit(shell)
  assert.equal(retry.action, 'block', 'the next explicit send retries the pre-send pass')
})

test('the pre-send pass honors the configured send delay as a cancellable wait before submitting', async (t) => {
  const { controller, shell, calls } = harness(t, { config: { preSendOptimize: true, optimizeSendDelayMs: 60 } })
  shell.setDraft('原始草稿')
  const decision = controller.beforeSubmit(shell)
  assert.equal(decision.action, 'block')
  await settle()
  calls[0].resolve({ optimizedText: '优化后的草稿', group: { id: 'smart', label: '智能匹配' } })
  await settle()
  assert.equal(controller.getSessionState('s1').status, 'waiting-send', 'the same review window opens as the gesture path')
  assert.equal(shell.submits.length, 0, 'the native submit waits for the countdown')
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(shell.submits.length, 1, 'the submit resumes after the wait')
  assert.equal(shell.submits[0].draft, '优化后的草稿')
})

test('a zero send delay submits the pre-send pass immediately', async (t) => {
  const { controller, shell, calls } = harness(t, { config: { preSendOptimize: true, optimizeSendDelayMs: 0 } })
  shell.setDraft('原始草稿')
  controller.beforeSubmit(shell)
  await settle()
  calls[0].resolve({ optimizedText: '优化后的草稿', group: { id: 'smart', label: '智能匹配' } })
  await settle()
  assert.equal(shell.submits.length, 1, 'zero delay keeps the immediate submit')
})

test('the settings draft defaults pre-send optimization off and stages one atomic operation', () => {
  assert.equal(createSettingsDraft({ optimizeBeforeSend: false }).preSendOptimize, false)
  assert.equal(createSettingsDraft({ preSendOptimize: true }).preSendOptimize, true)
  assert.equal(createSettingsDraft({ preSendOptimize: 'yes' }).preSendOptimize, false, 'only a real boolean stages on')
  const draft = createSettingsDraft({})
  assert.equal(checkSettingsDraft({}, draft).dirty, false)
  draft.preSendOptimize = true
  const checked = checkSettingsDraft({}, draft)
  assert.equal(checked.dirty, true)
  assert.deepEqual(checked.ops, [{ op: 'set', path: ['preSendOptimize'], value: true }])
  assert.equal(checked.normalized.preSendOptimize, true)
  assert.equal(checked.baseline.preSendOptimize, false)
})

test('the settings page renders the pre-send switch, stages a toggle and saves it once', async () => {
  const definition = await loadClientDefinition()
  const ui = mountSettings(definition, { status: 'ready', writable: true, revision: 1, value: {} })
  let tree = ui.render()
  const toggle = byField(tree, 'preSendOptimize')
  assert.ok(toggle, 'the pre-send switch renders')
  assert.equal(toggle.props['aria-checked'], 'false')
  assert.equal(toggle.props.disabled, false)
  toggle.props.onClick()
  await flush()
  tree = ui.render()
  assert.equal(byField(tree, 'preSendOptimize').props['aria-checked'], 'true', 'the staged toggle shows immediately')
  assert.equal(ui.mutateCalls.length, 0, 'staging alone writes nothing')
  byAction(tree, 'save-settings')[0].props.onClick()
  await flush()
  assert.deepEqual(ui.mutateCalls, [{ ops: [{ op: 'set', path: ['preSendOptimize'], value: true }], revision: 1 }])
  assert.equal(ui.snapshot.value.preSendOptimize, true)
  ui.dispose()
})
