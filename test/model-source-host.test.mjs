import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Config, handleOptimizeRequest } from '../index.js'
import { resolveEffectiveModelRoute, resolveSharedAuxiliaryEffort } from '../src/host/auxiliary-route.js'
import { pickOptimizationReasoningEffort } from '../src/host/optimizer.js'

process.env.DSH_PROMPT_OPTIMIZER_LOG_DIR = mkdtempSync(path.join(tmpdir(), 'dsh-po-model-source-logs-'))

const sessionRoute = { provider: 'session-provider', model: 'session-model' }
const defaultRoute = { provider: 'default-provider', model: 'default-model' }
const auxRoute = { provider: 'aux-provider', model: 'aux-model' }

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

function auxiliaryService({ model, candidates = [], reasoningEffort, getThrows = false, effortThrows = false } = {}) {
  return {
    config: {
      model: { get() { if (getThrows) throw new Error('unreadable selection'); return model } },
      reasoningEffort: { get() { if (effortThrows) throw new Error('unreadable effort'); return reasoningEffort } },
      candidates,
    },
  }
}

function harness({ auxiliary, reasoning, catalog } = {}) {
  const seen = []
  const llm = {
    async resolveModelInfo(provider, model) {
      return { provider, id: model, name: `Model ${model}`, ...(reasoning === undefined ? {} : { reasoning }) }
    },
    async isModelInCatalog(provider, model) {
      if (typeof catalog === 'function') return catalog(provider, model)
      return Array.isArray(catalog?.[provider]) ? catalog[provider].includes(model) : false
    },
    stream(options) { seen.push(options); return streamOf('优化结果') },
  }
  const services = {
    llm,
    agents: { get(id) { return id === 's1' ? { model: { current: () => ({ ...sessionRoute }) } } : undefined } },
    agentDefaultModel: { currentSelection: () => ({ ...defaultRoute }) },
  }
  if (auxiliary !== undefined) services.auxiliaryModel = auxiliary
  const ctx = { llm, logger: { warn() {} }, get(name) { return services[name] } }
  return { ctx, seen }
}

function optimizeRequest(body) {
  return new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
}

test('the retired modelSource/reasoningEffort fields stay parseable volatile strings with their old defaults', () => {
  assert.equal(Config.type, 'object')
  assert.equal(Config.dict.modelSource.type, 'string')
  assert.equal(Config.dict.modelSource.meta.volatile, true)
  assert.equal(Config.dict.reasoningEffort.type, 'string')
  assert.equal(Config.dict.reasoningEffort.meta.volatile, true)
  assert.equal(Config({}).modelSource.get(), 'auxiliary', 'the retired field keeps its old default so saved configs still parse')
  assert.equal(Config({}).reasoningEffort.get(), 'low', 'the retired field keeps its old default so saved configs still parse')
  assert.equal(Config({ modelSource: 'primary', reasoningEffort: 'xhigh' }).modelSource.get(), 'primary')
  assert.equal(Config({ modelSource: 'primary', reasoningEffort: 'xhigh' }).reasoningEffort.get(), 'xhigh')
})

test('the optimize handler ignores retired saved model/effort values and follows DSH instead', async () => {
  const reasoning = { defaultEffort: 'high', efforts: [{ id: 'off' }, { id: 'low' }, { id: 'high' }] }
  const { ctx, seen } = harness({
    auxiliary: auxiliaryService({ model: auxRoute, reasoningEffort: 'high' }),
    reasoning,
  })
  // Legacy saved values must not steer the call: the shared DSH selection wins.
  const response = await handleOptimizeRequest(
    ctx, config({ modelSource: 'primary', reasoningEffort: 'low' }),
    optimizeRequest({ sessionId: 's1', text: '原文' }),
  )
  assert.equal(response.status, 200)
  assert.equal(seen[0].provider, auxRoute.provider, 'the shared auxiliary model is used even when the retired config says primary')
  assert.equal(seen[0].model, auxRoute.model)
  assert.equal(seen[0].reasoningEffort, 'high', 'the shared DSH effort is used even when the retired config says low')
})

test('without the auxiliary-model service the optimizer silently uses the primary model', async () => {
  const { ctx, seen } = harness({})
  const resolved = await resolveEffectiveModelRoute({ ctx, sessionId: 's1' })
  assert.deepEqual(resolved, { route: sessionRoute, source: 'primary', auxiliaryAvailable: false })
  const response = await handleOptimizeRequest(ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).ok, true, 'the rewrite still succeeds on releases without the service')
  assert.equal(seen[0].provider, sessionRoute.provider)
  assert.equal(seen[0].model, sessionRoute.model)
})

test('an exact shared auxiliary route always wins over the session model', async () => {
  const { ctx, seen } = harness({ auxiliary: auxiliaryService({ model: auxRoute }) })
  const resolved = await resolveEffectiveModelRoute({ ctx, sessionId: 's1' })
  assert.deepEqual(resolved, { route: auxRoute, source: 'auxiliary', auxiliaryAvailable: true })
  await handleOptimizeRequest(ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(seen[0].provider, auxRoute.provider)
  assert.equal(seen[0].model, auxRoute.model)
})

test('without a session the primary fallback is the deployment default model', async () => {
  const { ctx } = harness({})
  const resolved = await resolveEffectiveModelRoute({ ctx, sessionId: undefined })
  assert.deepEqual(resolved, { route: defaultRoute, source: 'primary', auxiliaryAvailable: false })
})

test('automatic walks the deployment candidates and falls back to the primary model when none is listed', async () => {
  const candidates = [
    { provider: 'deepseek-account', model: 'deepseek-flash' },
    { provider: 'deepseek-official', model: 'deepseek-flash' },
  ]
  const firstHit = harness({ auxiliary: auxiliaryService({ model: 'automatic', candidates }), catalog: { 'deepseek-account': ['deepseek-flash'] } })
  assert.deepEqual(
    await resolveEffectiveModelRoute({ ctx: firstHit.ctx, sessionId: 's1' }),
    { route: candidates[0], source: 'auxiliary', auxiliaryAvailable: true },
  )
  const secondHit = harness({ auxiliary: auxiliaryService({ model: 'automatic', candidates }), catalog: provider => provider === 'deepseek-official' })
  assert.deepEqual(
    await resolveEffectiveModelRoute({ ctx: secondHit.ctx, sessionId: 's1' }),
    { route: candidates[1], source: 'auxiliary', auxiliaryAvailable: true },
  )
  const noneListed = harness({ auxiliary: auxiliaryService({ model: 'automatic', candidates }), catalog: {} })
  assert.deepEqual(
    await resolveEffectiveModelRoute({ ctx: noneListed.ctx, sessionId: 's1' }),
    { route: sessionRoute, source: 'primary', auxiliaryAvailable: true },
  )
})

test('a failed catalog lookup, unreadable configuration or cancelled signal degrades to the primary model', async () => {
  const candidates = [{ provider: 'p', model: 'm' }, { provider: 'q', model: 'n' }]
  const flaky = harness({
    auxiliary: auxiliaryService({ model: 'automatic', candidates }),
    catalog: provider => { if (provider === 'p') throw new Error('listing failed'); return provider === 'q' },
  })
  assert.deepEqual(
    await resolveEffectiveModelRoute({ ctx: flaky.ctx, sessionId: 's1' }),
    { route: candidates[1], source: 'auxiliary', auxiliaryAvailable: true },
    'a failed first listing allows the next candidate',
  )
  const unreadable = harness({ auxiliary: auxiliaryService({ model: 'automatic', getThrows: true }) })
  assert.deepEqual(
    await resolveEffectiveModelRoute({ ctx: unreadable.ctx, sessionId: 's1' }),
    { route: sessionRoute, source: 'primary', auxiliaryAvailable: true },
  )
  const shapeless = harness({ auxiliary: {} })
  const shapelessResolved = await resolveEffectiveModelRoute({ ctx: shapeless.ctx, sessionId: 's1' })
  assert.equal(shapelessResolved.source, 'primary')
  assert.equal(shapelessResolved.auxiliaryAvailable, true, 'the service is still present on this DSH version')
  const aborted = new AbortController()
  aborted.abort()
  const abortedResolved = await resolveEffectiveModelRoute({
    ctx: flaky.ctx, sessionId: 's1', signal: aborted.signal,
  })
  assert.equal(abortedResolved.source, 'primary', 'cancellation never blocks the call')
})

test('resolveSharedAuxiliaryEffort reads the DSH shared effort and degrades to undefined safely', () => {
  assert.equal(resolveSharedAuxiliaryEffort({ ctx: harness({ auxiliary: auxiliaryService({ reasoningEffort: 'xhigh' }) }).ctx }), 'xhigh')
  assert.equal(resolveSharedAuxiliaryEffort({ ctx: harness({ auxiliary: auxiliaryService({ reasoningEffort: '  off  ' }) }).ctx }), 'off', 'opaque ids are trimmed but never rewritten')
  assert.equal(resolveSharedAuxiliaryEffort({ ctx: harness({ auxiliary: auxiliaryService({}) }).ctx }), undefined, 'an unset shared effort means no preference')
  assert.equal(resolveSharedAuxiliaryEffort({ ctx: harness({ auxiliary: auxiliaryService({ reasoningEffort: 7 }) }).ctx }), undefined, 'a malformed saved effort is ignored')
  assert.equal(resolveSharedAuxiliaryEffort({ ctx: harness({ auxiliary: auxiliaryService({ effortThrows: true }) }).ctx }), undefined, 'an unreadable service configuration means no preference')
  assert.equal(resolveSharedAuxiliaryEffort({ ctx: harness({ auxiliary: {} }).ctx }), undefined, 'a shapeless service means no preference')
  assert.equal(resolveSharedAuxiliaryEffort({ ctx: harness({}).ctx }), undefined, 'releases without the service have no shared effort')
  assert.equal(resolveSharedAuxiliaryEffort(), undefined)
})

test('a shared effort that disappears falls back to the lowest published tier', () => {
  const deepseek = { defaultEffort: 'high', efforts: [{ id: 'off' }, { id: 'low' }, { id: 'high' }, { id: 'max' }] }
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseek }, 'low'), 'low')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: deepseek }, 'xhigh'), 'low', 'the shared tier disappeared after a model switch: the lowest thinking tier wins; off is the opt-out, not a tier')
  const vendor = { defaultEffort: 'medium', efforts: [{ id: 'off' }, { id: 'minimal' }, { id: 'medium' }, { id: 'turbo' }] }
  assert.equal(pickOptimizationReasoningEffort({ reasoning: vendor }, 'turbo'), 'turbo')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: vendor }, 'high'), 'minimal', 'a tier the new model does not publish falls back to its lowest published tier')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: { efforts: [{ id: 'off' }] } }, 'low'), 'off', 'off is sent only when the model publishes nothing else')
  assert.equal(pickOptimizationReasoningEffort({ reasoning: { efforts: [] } }, 'low'), undefined)
  assert.equal(pickOptimizationReasoningEffort({}, 'low'), undefined, 'missing metadata still omits the option')
})

test('the optimize route combines the auxiliary model with the shared effort end to end', async () => {
  const reasoning = { defaultEffort: 'high', efforts: [{ id: 'off' }, { id: 'low' }, { id: 'high' }] }
  const published = harness({ auxiliary: auxiliaryService({ model: auxRoute, reasoningEffort: 'high' }), reasoning })
  const publishedResponse = await handleOptimizeRequest(published.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(publishedResponse.status, 200)
  assert.equal(published.seen[0].provider, auxRoute.provider, 'the call runs on the shared auxiliary model')
  assert.equal(published.seen[0].reasoningEffort, 'high', 'the shared DSH effort is forwarded verbatim when the model publishes it')

  const unpublished = harness({ auxiliary: auxiliaryService({ model: auxRoute, reasoningEffort: 'xhigh' }), reasoning })
  await handleOptimizeRequest(unpublished.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(unpublished.seen[0].reasoningEffort, 'low', 'the unpublished shared effort fell back to the lowest published tier')

  const unset = harness({ auxiliary: auxiliaryService({ model: auxRoute }), reasoning })
  await handleOptimizeRequest(unset.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(unset.seen[0].reasoningEffort, 'low', 'an unset shared effort follows the built-in low floor')

  const noService = harness({ reasoning })
  await handleOptimizeRequest(noService.ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(noService.seen[0].reasoningEffort, 'low', 'releases without the service keep the built-in low floor')
})

test('the optimization log records the effective model source and route for verification', async () => {
  const { ctx } = harness({ auxiliary: auxiliaryService({ model: auxRoute }) })
  await handleOptimizeRequest(ctx, config(), optimizeRequest({ sessionId: 's1', text: '原文' }))
  const directory = process.env.DSH_PROMPT_OPTIMIZER_LOG_DIR
  const files = readdirSync(directory).filter(name => name.endsWith('.log')).sort()
  assert.ok(files.length > 0, 'the optimization log was written')
  const records = readFileSync(path.join(directory, files.at(-1)), 'utf8').trim().split('\n').map(line => JSON.parse(line))
  const last = records.at(-1)
  assert.equal(last.success, true)
  assert.equal(last.modelSource, 'auxiliary')
  assert.equal(last.model, `${auxRoute.provider}/${auxRoute.model}`)
})
