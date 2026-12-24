import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { handleOptimizeRequest, handleReasoningEffortsRequest, currentReasoningEffort } from '../index.js'
import { pickOptimizationReasoningEffort, runOptimization } from '../src/host/optimizer.js'

process.env.DSH_PROMPT_OPTIMIZER_LOG_DIR = mkdtempSync(path.join(tmpdir(), 'dsh-po-reasoning-logs-'))

const route = { provider: 'third-party', model: 'vendor-model' }
const deepseekEfforts = {
  defaultEffort: 'high',
  efforts: [
    { id: 'off', name: 'Off', description: 'Do not think.' },
    { id: 'low', name: 'Low', description: 'Fast.' },
    { id: 'high', name: 'High' },
    { id: 'max', name: 'Max' },
  ],
}
const thirdPartyInfo = {
  provider: 'third-party', id: 'vendor-model', name: 'Vendor Model',
  reasoning: {
    defaultEffort: 'medium',
    efforts: [
      { id: 'off', name: 'Off' },
      { id: 'minimal', name: 'Minimal' },
      { id: 'medium', name: 'Medium' },
      { id: 'turbo', name: 'Turbo', description: 'Configured by the provider.' },
    ],
  },
}

function config(overrides = {}) {
  const values = {
    systemPrompt: '', expertPrompt: '', optimizeBeforeSend: false, reasoningEffort: 'low',
    selectedGroupId: 'smart', groupsJson: '', historyConfigJson: '', ...overrides,
  }
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { get: () => value }]))
}

function streamOf(text) {
  return { async *[Symbol.asyncIterator]() {
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'finish', reason: { kind: 'stop' } }
  } }
}

function harness({ info = deepseekEfforts, metadataFails = false, chunks } = {}) {
  const seen = []
  let metadataCalls = 0
  const llm = {
    async resolveModelInfo(provider, model) {
      metadataCalls += 1
      if (metadataFails) throw new Error('upstream secret detail')
      if (info === undefined) return undefined
      const normalized = Array.isArray(info.efforts) ? { name: 'Model', reasoning: info } : info
      return { provider, id: model, name: normalized.name ?? 'Model', ...(normalized.reasoning === undefined ? {} : { reasoning: normalized.reasoning }) }
    },
    stream(options) { seen.push(options); return streamOf(chunks ?? '优化结果') },
  }
  const ctx = {
    llm,
    logger: { warn() {} },
    get(name) {
      if (name === 'llm') return llm
      if (name === 'agents') return { get(id) { return id === 's1' ? { model: { current: () => ({ provider: route.provider, model: route.model }) } } : undefined } }
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }
      return undefined
    },
  }
  return { ctx, seen, metadataCalls: () => metadataCalls }
}

function optimizeRequest(body) {
  return new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
}

function effortsRequest(sessionId) {
  const suffix = sessionId === undefined ? '' : `?sessionId=${encodeURIComponent(sessionId)}`
  return new Request(`http://127.0.0.1/api/dsh-prompt-optimizer/reasoning-efforts${suffix}`, { method: 'GET' })
}

test('currentReasoningEffort reads the live value and defaults missing, empty or malformed values to low', () => {
  assert.equal(currentReasoningEffort(config()), 'low')
  assert.equal(currentReasoningEffort(config({ reasoningEffort: '  off  ' })), 'off')
  assert.equal(currentReasoningEffort(config({ reasoningEffort: 'high' })), 'high')
  assert.equal(currentReasoningEffort(config({ reasoningEffort: '' })), 'low')
  assert.equal(currentReasoningEffort({ reasoningEffort: 7 }), 'low')
  assert.equal(currentReasoningEffort(undefined), 'low')
})

test('the selected effort wins only when the resolved model advertises it; otherwise the lowest-tier fallback applies', () => {
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'low'), 'low', 'low is the default enabled level')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, undefined), 'low', 'missing preference still defaults to low')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'off'), 'off', 'off closes thinking when the model publishes it')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'high'), 'high')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: thirdPartyInfo.reasoning }, 'turbo'), 'turbo', 'opaque third-party ids are passed through unchanged')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'turbo'), 'low', 'an unpublished saved value falls back to low')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, ''), 'low')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: { defaultEffort: 'medium', efforts: [{ id: 'medium' }, { id: 'high' }] } }, 'low'), 'medium', 'the fallback takes the lowest published tier when the saved one is unavailable')
  assert.equal(pickOptimizationReasoningEffort({}, 'off'), undefined, 'models without reasoning metadata never receive an invented option')
  assert.equal(pickOptimizationReasoningEffort(undefined, 'off'), undefined, 'failed metadata lookup falls back by omitting the effort')
})

test('runOptimization sends the selected level verbatim and still resolves model metadata only once', async () => {
  for (const [effort, expected] of [['off', 'off'], ['low', 'low'], ['high', 'high'], ['max', 'max'], ['unsupported', 'low']]) {
    const { ctx, seen, metadataCalls } = harness()
    await runOptimization({ llm: ctx.llm, route, systemPrompt: '规则', text: '原文', reasoningPreference: effort })
    assert.equal(seen.length, 1)
    assert.equal(seen[0].reasoningEffort, expected, `selected ${effort}`)
    assert.equal(seen[0].temperature, 0)
    assert.equal(metadataCalls(), 1)
  }
})

test('runOptimization forwards an opaque third-party effort and falls back without rejecting when metadata fails or is absent', async () => {
  const third = harness({ info: thirdPartyInfo })
  await runOptimization({ llm: third.ctx.llm, route, systemPrompt: '规则', text: '原文', reasoningPreference: 'turbo' })
  assert.equal(third.seen[0].reasoningEffort, 'turbo')

  const failing = harness({ metadataFails: true })
  const result = await runOptimization({ llm: failing.ctx.llm, route, systemPrompt: '规则', text: '原文', reasoningPreference: 'off' })
  assert.deepEqual(result, { optimizedText: '优化结果' }, 'a metadata failure must not fail the rewrite')
  assert.equal('reasoningEffort' in failing.seen[0], false, 'failed lookup omits the option instead of blindly sending off/high')
  assert.equal(failing.seen[0].maxTokens, 4096)

  const noReasoning = harness({ info: { name: 'Plain model' } })
  await runOptimization({ llm: noReasoning.ctx.llm, route, systemPrompt: '规则', text: '原文', reasoningPreference: 'high' })
  assert.equal('reasoningEffort' in noReasoning.seen[0], false)
})

test('handleOptimizeRequest applies the saved effort from volatile config, including off and high', async () => {
  const off = harness()
  const response = await handleOptimizeRequest(off.ctx, config({ reasoningEffort: 'off' }), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).ok, true)
  assert.equal(off.seen[0].reasoningEffort, 'off')

  const high = harness()
  await handleOptimizeRequest(high.ctx, config({ reasoningEffort: 'high' }), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(high.seen[0].reasoningEffort, 'high')

  const defaults = harness()
  await handleOptimizeRequest(defaults.ctx, config({ reasoningEffort: undefined }), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(defaults.seen[0].reasoningEffort, 'low', 'missing configuration follows the default low level')
})

test('handleOptimizeRequest still succeeds with the default fallback when selected effort lookup fails or is unsupported', async () => {
  const failing = harness({ metadataFails: true })
  const failedMetadata = await handleOptimizeRequest(failing.ctx, config({ reasoningEffort: 'high' }), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(failedMetadata.status, 200)
  assert.equal(failing.seen.length, 1)
  assert.equal(failing.seen[0].maxTokens, 4096, 'metadata failure also keeps the conservative output budget')
  assert.equal('reasoningEffort' in failing.seen[0], false)

  const unsupported = harness()
  await handleOptimizeRequest(unsupported.ctx, config({ reasoningEffort: 'turbo' }), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(unsupported.seen[0].reasoningEffort, 'low')
})

test('handleReasoningEffortsRequest returns the active session model efforts from exact adapter metadata', async () => {
  const { ctx } = harness({ info: thirdPartyInfo })
  const response = await handleReasoningEffortsRequest(ctx, config(), effortsRequest('s1'))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), {
    ok: true,
    model: { provider: 'third-party', id: 'vendor-model', name: 'Vendor Model' },
    efforts: thirdPartyInfo.reasoning.efforts,
    defaultEffort: 'medium',
    modelSource: 'auxiliary',
    effectiveSource: 'primary',
    auxiliaryAvailable: false,
  })
})

test('handleReasoningEffortsRequest reads DeepSeek official model metadata including off, low, high and max', async () => {
  const { ctx } = harness({ info: deepseekEfforts })
  const payload = await (await handleReasoningEffortsRequest(ctx, config(), effortsRequest('s1'))).json()
  assert.equal(payload.ok, true)
  assert.deepEqual(payload.model, { provider: 'third-party', id: 'vendor-model', name: 'Model' })
  assert.deepEqual(payload.efforts.map(effort => effort.id), ['off', 'low', 'high', 'max'])
  assert.equal(payload.defaultEffort, 'high')
})

test('handleReasoningEffortsRequest uses the deployment default when no active session id is available', async () => {
  const lookedUp = []
  const llm = { async resolveModelInfo(provider, model) { lookedUp.push([provider, model]); return { provider, id: model, name: 'Default Model', reasoning: deepseekEfforts } } }
  const ctx = { llm, get(name) { if (name === 'agents') return { get() { return undefined } }; if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }; return undefined } }
  const response = await handleReasoningEffortsRequest(ctx, config(), effortsRequest())
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.deepEqual(lookedUp, [['default-provider', 'default-model']])
  assert.equal(payload.model.provider, 'default-provider')
  assert.deepEqual(payload.efforts.map(effort => effort.id), ['off', 'low', 'high', 'max'])
})

test('handleReasoningEffortsRequest reports unsupported models as an empty supported list rather than inventing levels', async () => {
  const { ctx } = harness({ info: { name: 'Plain model' } })
  const response = await handleReasoningEffortsRequest(ctx, config(), effortsRequest('s1'))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true, model: { provider: 'third-party', id: 'vendor-model', name: 'Plain model' }, efforts: [], modelSource: 'auxiliary', effectiveSource: 'primary', auxiliaryAvailable: false })
})

test('handleReasoningEffortsRequest filters malformed/duplicate metadata and drops unknown defaults', async () => {
  const info = { name: 'Filtered', reasoning: { defaultEffort: 'missing', efforts: [
    { id: 'off', name: 'Off', extra: 'private' }, { id: 'off', name: 'Duplicate' }, { id: '   ', name: 'Blank' }, null, { id: 'high' },
  ] } }
  const { ctx } = harness({ info })
  const payload = await (await handleReasoningEffortsRequest(ctx, config(), effortsRequest('s1'))).json()
  assert.deepEqual(payload.efforts, [{ id: 'off', name: 'Off' }, { id: 'high', name: 'high' }])
  assert.equal('defaultEffort' in payload, false)
  assert.equal('extra' in payload.efforts[0], false)
})

test('handleReasoningEffortsRequest gives safe failures for missing model, missing service and adapter exceptions', async () => {
  const noModel = { llm: {}, get() { return undefined } }
  const missing = await handleReasoningEffortsRequest(noModel, config(), effortsRequest('s1'))
  assert.equal(missing.status, 503)
  assert.equal((await missing.json()).error.code, 'NO_MODEL')

  const { ctx } = harness()
  const unavailable = await handleReasoningEffortsRequest({ ...ctx, llm: {} }, config(), effortsRequest('s1'))
  assert.equal(unavailable.status, 502)
  assert.equal((await unavailable.json()).error.code, 'MODEL_EFFORTS_UNAVAILABLE')

  const failing = harness({ metadataFails: true })
  const failure = await handleReasoningEffortsRequest(failing.ctx, config(), effortsRequest('s1'))
  assert.equal(failure.status, 502)
  const payload = await failure.json()
  assert.equal(payload.ok, false)
  assert.equal(payload.error.code, 'MODEL_EFFORTS_UNAVAILABLE')
  assert.equal(JSON.stringify(payload).includes('secret'), false, 'adapter diagnostics never reach the browser')
})
