import test from 'node:test'
import assert from 'node:assert/strict'
import { PromptOptimizerClientError, requestReasoningEfforts } from '../src/client/api.js'
import { PromptOptimizerController, REASONING_EFFORTS_RETRY_DELAYS_MS } from '../src/client/controller.js'
import { checkSettingsDraft, createSettingsDraft } from '../src/client/settings-draft.js'

const thirdPartyPayload = {
  ok: true,
  model: { provider: 'vendor', id: 'm1', name: 'Vendor One', secret: 'not forwarded' },
  efforts: [
    { id: 'off', name: 'Off' },
    { id: 'off', name: 'Duplicate' },
    { id: 'turbo', name: 'Turbo', description: 'Provider configured', private: true },
    { id: '   ', name: 'Blank' },
    null,
  ],
  defaultEffort: 'turbo',
  usage: { private: true },
}

test('requestReasoningEfforts GETs adapter-published levels for the active session and returns only the safe shape', async () => {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ url, options })
    return Response.json(thirdPartyPayload)
  }
  const result = await requestReasoningEfforts({ sessionId: 'session / 1' }, undefined, fetchImpl)
  assert.equal(calls[0].url, '/api/dsh-prompt-optimizer/reasoning-efforts?sessionId=session%20%2F%201')
  assert.equal(calls[0].options.method, 'GET')
  assert.equal(calls[0].options.headers['x-dsh-prompt-optimizer-client'], '1')
  assert.equal('body' in calls[0].options, false)
  assert.deepEqual(result, {
    model: { provider: 'vendor', id: 'm1', name: 'Vendor One' },
    efforts: [{ id: 'off', name: 'Off' }, { id: 'turbo', name: 'Turbo', description: 'Provider configured' }],
    defaultEffort: 'turbo',
  })

  await requestReasoningEfforts(undefined, undefined, fetchImpl)
  assert.equal(calls[1].url, '/api/dsh-prompt-optimizer/reasoning-efforts', 'no active session lets Host resolve the default model')
})

test('requestReasoningEfforts tolerates a model without reasoning metadata and drops a default it did not publish', async () => {
  const fetchImpl = async () => Response.json({ ok: true, model: { provider: 'p', id: 'plain' }, efforts: [], defaultEffort: 'high' })
  const result = await requestReasoningEfforts({}, undefined, fetchImpl)
  assert.deepEqual(result, { model: { provider: 'p', id: 'plain', name: 'plain' }, efforts: [] })
})

test('requestReasoningEfforts sends safe errors, sanitizes transport failures, and lets aborts propagate', async () => {
  const hostFailure = async () => Response.json({ ok: false, error: { code: 'MODEL_EFFORTS_UNAVAILABLE', message: '无法读取当前模型的思考档位，优化将沿用默认策略。' } }, { status: 502 })
  await assert.rejects(() => requestReasoningEfforts({ sessionId: 's1' }, undefined, hostFailure), (error) => {
    assert.ok(error instanceof PromptOptimizerClientError)
    assert.equal(error.code, 'MODEL_EFFORTS_UNAVAILABLE')
    assert.equal(error.status, 502)
    return true
  })
  const nonJson = async () => new Response('not found', { status: 404 })
  await assert.rejects(() => requestReasoningEfforts({}, undefined, nonJson), (error) => {
    assert.equal(error.code, 'ROUTE_UNAVAILABLE')
    assert.equal(error.status, 404)
    assert.match(error.message, /插件后台.*旧版本.*重新打开 DSH.*再回来设置档位/)
    return true
  })
  const serverError = async () => new Response('broken', { status: 500 })
  await assert.rejects(() => requestReasoningEfforts({}, undefined, serverError), (error) => {
    assert.equal(error.code, 'HTTP_500')
    assert.match(error.message, /HTTP 500.*沿用默认策略/)
    return true
  })
  const offline = async () => { throw new TypeError('network down') }
  await assert.rejects(() => requestReasoningEfforts({}, undefined, offline), (error) => {
    assert.equal(error.code, 'NETWORK')
    assert.match(error.message, /无法连接插件的档位读取服务.*沿用默认策略/)
    return true
  })
  await assert.rejects(() => requestReasoningEfforts({}, undefined, undefined), (error) => error.code === 'NETWORK' && /无法连接插件的档位读取服务/.test(error.message), 'relative fetch failure in Node follows the same safe network path')
  const controller = new AbortController()
  const aborted = async () => { controller.abort(); const error = new Error('aborted'); error.name = 'AbortError'; throw error }
  await assert.rejects(() => requestReasoningEfforts({}, controller.signal, aborted), (error) => error.name === 'AbortError')
})

test('controller reads the active main session id and passes it to the read-only efforts API', async () => {
  const calls = []
  const signal = new AbortController().signal
  const effortsResult = { model: { provider: 'p', id: 'm', name: 'M' }, efforts: [{ id: 'off', name: 'Off' }] }
  const ctx = { get(name) { return name === 'uiSession' ? { current: { value: { key: 'active-session', props: { sessionId: 'nested' } } } } : undefined } }
  const controller = new PromptOptimizerController({ ctx, effortsApi: async (request, receivedSignal) => { calls.push({ request, receivedSignal }); return effortsResult } })
  try {
    assert.equal(controller.getCurrentSessionId(), 'active-session')
    assert.equal(await controller.loadReasoningEfforts({ signal }), effortsResult)
    assert.deepEqual(calls, [{ request: { sessionId: 'active-session' }, receivedSignal: signal }])
    assert.equal(calls.length, 1, 'reading metadata never triggers another request or writes settings')
  } finally { controller.dispose() }
})

test('controller falls back through uiSession binding props and then to undefined for older hosts', async () => {
  const seen = []
  const form = undefined
  const nested = new PromptOptimizerController({
    ctx: { uiSession: { current: { value: { props: { sessionId: 'nested-session' } } } } },
    effortsApi: async ({ sessionId }) => { seen.push(sessionId); return { model: null, efforts: [] } },
  })
  const older = new PromptOptimizerController({ ctx: {}, effortsApi: async ({ sessionId }) => { seen.push(sessionId); return { model: null, efforts: [] } } })
  const throwing = new PromptOptimizerController({ ctx: { get() { throw new Error('no uiSession') } }, form, effortsApi: async ({ sessionId }) => { seen.push(sessionId); return { model: null, efforts: [] } } })
  try {
    await nested.loadReasoningEfforts()
    await older.loadReasoningEfforts()
    await throwing.loadReasoningEfforts()
    assert.deepEqual(seen, ['nested-session', undefined, undefined])
  } finally {
    nested.dispose(); older.dispose(); throwing.dispose()
  }
})

test('controller retries a transient metadata failure with bounded backoff and then recovers', async () => {
  assert.deepEqual(REASONING_EFFORTS_RETRY_DELAYS_MS, [500, 1500, 3000])
  const calls = []
  const sleeps = []
  const expected = { model: { provider: 'deepseek-official', id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }, efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] }
  const controller = new PromptOptimizerController({
    ctx: {},
    effortsApi: async (request) => {
      calls.push(request)
      if (calls.length < 3) throw Object.assign(new Error('temporarily unavailable'), { code: 'MODEL_EFFORTS_UNAVAILABLE' })
      return expected
    },
    sleep: async delay => { sleeps.push(delay) },
  })
  try {
    assert.deepEqual(await controller.loadReasoningEfforts(), expected)
    assert.equal(calls.length, 3)
    assert.deepEqual(sleeps, [500, 1500], 'the third attempt succeeds before the last scheduled delay')
  } finally { controller.dispose() }
})

test('controller retries at most three times, then surfaces the latest safe error for manual refresh', async () => {
  const calls = []
  const sleeps = []
  const failure = Object.assign(new Error('无法读取当前模型的思考档位，优化将沿用默认策略。'), { code: 'MODEL_EFFORTS_UNAVAILABLE' })
  const controller = new PromptOptimizerController({
    ctx: {},
    effortsApi: async () => { calls.push(1); throw failure },
    sleep: async delay => { sleeps.push(delay) },
  })
  try {
    await assert.rejects(() => controller.loadReasoningEfforts(), error => error === failure)
    assert.equal(calls.length, 4, 'one initial attempt plus exactly three automatic retries')
    assert.deepEqual(sleeps, [500, 1500, 3000])
  } finally { controller.dispose() }
})

test('controller retry wait is cancellable and never retries an abort', async () => {
  const abort = new AbortController()
  let calls = 0
  const waiting = new PromptOptimizerController({
    ctx: {},
    effortsApi: async () => { calls += 1; throw Object.assign(new Error('down'), { code: 'NETWORK' }) },
    sleep: async () => { abort.abort() },
  })
  try {
    await assert.rejects(() => waiting.loadReasoningEfforts({ signal: abort.signal }), error => error.name === 'AbortError')
    assert.equal(calls, 1, 'no further attempt is made after cancellation during backoff')
  } finally { waiting.dispose() }

  let abortedCalls = 0
  const alreadyAborted = new AbortController()
  alreadyAborted.abort()
  const direct = new PromptOptimizerController({
    ctx: {},
    effortsApi: async () => { abortedCalls += 1; throw Object.assign(new Error('aborted'), { name: 'AbortError' }) },
    sleep: async () => { throw new Error('must not wait after an abort') },
  })
  try {
    await assert.rejects(() => direct.loadReasoningEfforts({ signal: alreadyAborted.signal }), error => error.name === 'AbortError')
    assert.equal(abortedCalls, 1)
  } finally { direct.dispose() }
})

test('cancellation during a bounded retry backoff rejects immediately instead of waiting out the interval', async () => {
  const controller = new PromptOptimizerController({
    ctx: {},
    effortsApi: async () => { throw Object.assign(new Error('down'), { code: 'NETWORK' }) },
    effortsRetryDelaysMs: [30000],
  })
  const abort = new AbortController()
  const started = Date.now()
  const timer = setTimeout(() => abort.abort(), 20)
  try {
    await assert.rejects(() => controller.loadReasoningEfforts({ signal: abort.signal }), error => error.name === 'AbortError')
    assert.ok(Date.now() - started < 5000, 'cancellation rejects as soon as the signal aborts instead of waiting 30s')
  } finally {
    clearTimeout(timer)
    controller.dispose()
  }
})

const freshValue = () => ({ optimizeBeforeSend: false })

test('settings draft defaults to enabled low thinking and canonicalizes missing or empty stored values to low', () => {
  const draft = createSettingsDraft(freshValue())
  assert.equal(draft.reasoningEffort, 'low')
  assert.equal('reasoningRestrictionEnabled' in draft, false, 'there is no independent toggle in the draft model')
  assert.equal(checkSettingsDraft(freshValue(), draft).dirty, false)
  assert.equal(checkSettingsDraft(freshValue(), draft).invalid, false)

  const legacyEmpty = createSettingsDraft({ ...freshValue(), reasoningEffort: '', reasoningRestrictionEnabled: false })
  assert.equal(legacyEmpty.reasoningEffort, 'low', 'older empty/extra fields follow the current enabled low default')
  assert.equal(checkSettingsDraft(freshValue(), legacyEmpty).dirty, false)

  const saved = createSettingsDraft({ ...freshValue(), reasoningEffort: ' max ' })
  assert.equal(saved.reasoningEffort, 'max')
  assert.equal(checkSettingsDraft({ ...freshValue(), reasoningEffort: 'max' }, saved).dirty, false)
})

test('settings draft stages a single reasoning choice, including off, without a separate enable flag', () => {
  const value = freshValue()
  const draft = createSettingsDraft(value)
  draft.reasoningEffort = '  off  '
  const off = checkSettingsDraft(value, draft)
  assert.equal(off.invalid, false)
  assert.equal(off.dirty, true)
  assert.equal(off.normalized.reasoningEffort, 'off')
  assert.deepEqual(off.ops, [{ op: 'set', path: ['reasoningEffort'], value: 'off' }])

  draft.reasoningEffort = ''
  const cleared = checkSettingsDraft(value, draft)
  assert.equal(cleared.invalid, false)
  assert.equal(cleared.normalized.reasoningEffort, 'low', 'an empty draft is canonicalized to the default rather than disabling thinking')
  assert.equal(cleared.dirty, false)
  assert.deepEqual(cleared.ops, [])

  const saved = { ...value, reasoningEffort: 'high' }
  const editing = createSettingsDraft(saved)
  editing.reasoningEffort = 'low'
  assert.deepEqual(checkSettingsDraft(saved, editing).ops, [{ op: 'set', path: ['reasoningEffort'], value: 'low' }])
  editing.reasoningEffort = 'off'
  assert.deepEqual(checkSettingsDraft(saved, editing).ops, [{ op: 'set', path: ['reasoningEffort'], value: 'off' }])
  assert.equal(checkSettingsDraft(saved, editing).invalid, false)
})
