import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { handleOptimizeRequest } from '../index.js'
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
    systemPrompt: '', expertPrompt: '', optimizeBeforeSend: false,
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

/**
 * Build a test context. The auxiliary-model service mimics the DSH shared
 * selection: an exact (or absent) model choice plus one shared reasoning
 * effort. With `sharedEffort` unset the service reads as "no preference".
 */
function harness({ info = deepseekEfforts, metadataFails = false, chunks, withService = true, sharedEffort, effortThrows = false } = {}) {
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
  const services = {
    llm,
    agents: { get(id) { return id === 's1' ? { model: { current: () => ({ provider: route.provider, model: route.model }) } } : undefined } },
    agentDefaultModel: { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) },
  }
  if (withService) {
    services.auxiliaryModel = {
      config: {
        // No exact model and not "automatic": the route stays on the session model,
        // isolating the shared-effort behavior under test.
        model: { get: () => undefined },
        reasoningEffort: { get() { if (effortThrows) throw new Error('unreadable effort'); return sharedEffort } },
        candidates: [],
      },
    }
  }
  const ctx = {
    llm,
    logger: { warn() {} },
    get(name) { return services[name] },
  }
  return { ctx, seen, metadataCalls: () => metadataCalls }
}

function optimizeRequest(body) {
  return new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
}

test('the selected effort wins only when the resolved model advertises it; otherwise the lowest-tier fallback applies', () => {
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'low'), 'low', 'low is the built-in floor when no shared preference exists')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, undefined), 'low', 'missing preference still defaults to low')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'off'), 'off', 'off closes thinking when the model publishes it')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'high'), 'high')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: thirdPartyInfo.reasoning }, 'turbo'), 'turbo', 'opaque third-party ids are passed through unchanged')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, 'turbo'), 'low', 'an unpublished shared value falls back to low')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseekEfforts }, ''), 'low')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: { defaultEffort: 'medium', efforts: [{ id: 'medium' }, { id: 'high' }] } }, 'low'), 'medium', 'the fallback takes the lowest published tier when the shared one is unavailable')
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

test('handleOptimizeRequest applies the DSH shared effort, including off and high', async () => {
  const off = harness({ sharedEffort: 'off' })
  const response = await handleOptimizeRequest(off.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).ok, true)
  assert.equal(off.seen[0].reasoningEffort, 'off')

  const high = harness({ sharedEffort: 'high' })
  await handleOptimizeRequest(high.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(high.seen[0].reasoningEffort, 'high')
})

test('an unset, unreadable or missing shared effort follows the built-in low floor', async () => {
  const unset = harness({ sharedEffort: undefined })
  await handleOptimizeRequest(unset.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(unset.seen[0].reasoningEffort, 'low', 'an unset shared effort follows the built-in low level')

  const throwing = harness({ effortThrows: true })
  await handleOptimizeRequest(throwing.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(throwing.seen[0].reasoningEffort, 'low', 'an unreadable shared effort never blocks the rewrite')

  const noService = harness({ withService: false })
  await handleOptimizeRequest(noService.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(noService.seen[0].reasoningEffort, 'low', 'releases without the auxiliary-model service keep the built-in low floor')
})

test('an unpublished shared effort falls back to the lowest published tier', async () => {
  const unsupported = harness({ sharedEffort: 'turbo' })
  await handleOptimizeRequest(unsupported.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(unsupported.seen[0].reasoningEffort, 'low', 'the DeepSeek-like model publishes no turbo: the lowest thinking tier wins')
})

test('handleOptimizeRequest still succeeds with the default fallback when effort lookup fails', async () => {
  const failing = harness({ metadataFails: true, sharedEffort: 'high' })
  const failedMetadata = await handleOptimizeRequest(failing.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(failedMetadata.status, 200)
  assert.equal(failing.seen.length, 1)
  assert.equal(failing.seen[0].maxTokens, 4096, 'metadata failure also keeps the conservative output budget')
  assert.equal('reasoningEffort' in failing.seen[0], false, 'a failed model lookup omits the effort instead of guessing')
})
