import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Config, apply, currentExpertPrompt, currentOptimizationProfile, currentSystemPrompt, handleOptimizeRequest, handleOptimizeStreamRequest } from '../index.js'
import {
  OPTIMIZATION_REASONING_EFFORT, OPTIMIZER_OUTPUT_TOKEN_CEILING, OPTIMIZER_OUTPUT_TOKENS_PER_INPUT_CHAR,
  OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN, desiredOutputTokens, optimizationTimeoutMsFor, outputTokenBudgetFor,
  publicError, publicMessageForCode, runOptimization,
} from '../src/host/optimizer.js'
import { LOG_DIRECTORY_ENV, LOG_RETENTION_DAYS, appendOptimizationLog, logFilePathFor, pruneOldLogFiles, resolveLogDirectory } from '../src/host/optimization-log.js'

process.env[LOG_DIRECTORY_ENV] = mkdtempSync(path.join(tmpdir(), 'dsh-po-logs-'))
import {
  DEFAULT_EXPERT_PROMPT, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SMART_PROMPT, MAX_OUTPUT_TOKENS, OPTIMIZER_TIMEOUT_MS, SMART_GROUP_ID, buildOptimizationSystemPrompt, buildOptimizationUserPrompt,
  getBuiltinPromptGroups, parsePromptGroups, serializePromptGroups,
} from '../src/host/prompt-files.js'
import { EXPERT_PROMPT_SERVICE, MAX_EXPERT_PROMPT_CHARS } from '../src/shared/expert-prompt.js'

function chunkStream(chunks) { return { async *[Symbol.asyncIterator]() { for (const chunk of chunks) yield chunk } } }
function textTurn(text) { return [{ type: 'text-delta', index: 0, text }, { type: 'finish', reason: { kind: 'stop' } }] }
function bodyRequest(body) {
  return new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
}
function harness(chunks, { sessionId = 's1', resolveReasoning = false, sessionEvents } = {}) {
  const seen = []
  const llm = {
    ...(resolveReasoning ? { async resolveModelInfo(provider, model) { return { provider, id: model, name: model, reasoning: { defaultEffort: 'high', efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] } } } } : {}),
    stream(options) { seen.push(options); return chunkStream(chunks) },
  }
  const ctx = {
    llm, logger: { warn() {} },
    get(name) {
      if (name === 'llm') return llm
      if (name === 'agents') return { get(id) { return id === sessionId ? { model: { current: () => ({ provider: 'session-provider', model: 'session-model' }) }, ...(sessionEvents === undefined ? {} : { session: { snapshotEvents: () => sessionEvents } }) } : undefined } }
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }
      return undefined
    },
  }
  return { ctx, seen }
}
function plainConfig(overrides = {}) {
  const values = {
    systemPrompt: '', expertPrompt: '', optimizeBeforeSend: false,
    selectedGroupId: 'dev', groupsJson: '', historyConfigJson: '', ...overrides,
  }
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { get: () => value }]))
}

test('Config exposes the smart and expert prompts, the auto-optimize switch, the scene selection and the scene catalogue', () => {
  const resolved = Config({})
  assert.equal(resolved.systemPrompt.get(), '', 'empty means the built-in default')
  assert.equal(resolved.expertPrompt.get(), '', 'empty means the built-in expert default')
  assert.equal(resolved.optimizeBeforeSend.get(), false)
  assert.equal(resolved.reasoningEffort.get(), 'low', 'thinking is enabled at the low level by default; off is a selectable option')
  assert.equal(resolved.optimizeMouseButtonsSwapped.get(), false, 'legacy two-state swap is dormant')
  assert.equal(resolved.optimizeMouseStrategy.get(), '', 'the retired preset id defaults to empty so new independent fields take effect')
  assert.equal(resolved.optimizeMouseLeftAction.get(), 'optimize', 'left defaults to optimize-only')
  assert.equal(resolved.optimizeMouseRightAction.get(), 'send', 'right defaults to optimize-and-send')
  assert.equal(resolved.optimizeSendDelayMs.get(), 3000, 'review delay before automatic send defaults to 3000ms')
  assert.equal(resolved.selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(resolved.groupsJson.get(), '', 'empty means the built-in catalogue')
  assert.equal(resolved.iterationProfilesJson.get(), '', 'retired workflow field stays parseable with its old default')
  assert.equal(resolved.iterationProfileId.get(), '', 'retired workflow field stays parseable with its old default')
  assert.equal(resolved.autoIterateWithoutAsking.get(), false, 'retired workflow field stays parseable with its old default')
  assert.equal(Config({ selectedGroupId: SMART_GROUP_ID }).selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(Config({ selectedGroupId: 'dev' }).selectedGroupId.get(), 'dev')
  assert.deepEqual(Object.keys(Config.dict).sort(), ['autoIterateWithoutAsking', 'expertPrompt', 'groupsJson', 'historyConfigJson', 'iterationProfileId', 'iterationProfilesJson', 'modelSource', 'optimizeBeforeSend', 'optimizeMouseButtonsSwapped', 'optimizeMouseLeftAction', 'optimizeMouseRightAction', 'optimizeMouseStrategy', 'optimizeSendDelayMs', 'preSendOptimize', 'reasoningEffort', 'selectedGroupId', 'systemPrompt'])
  assert.equal(resolved.historyConfigJson.get(), '', 'empty history settings follow the built-in defaults')
  assert.deepEqual(parsePromptGroups(resolved.groupsJson.get()).map(group => group.label), getBuiltinPromptGroups().map(group => group.label))
})

test('one model call receives the rules and scenes, forcibly appends the original under 待优化原文 even for a legacy custom prompt, and returns the rewritten text', async () => {
  const { ctx, seen } = harness(textTurn('优化后的提示词正文'))
  const smartPrompt = '自定义提示词 {{scenes}}\n\n## 待优化原文\n\n{{input}}'
  const systemPrompt = buildOptimizationSystemPrompt({ smartPrompt, groups: getBuiltinPromptGroups() })
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'session-provider', model: 'session-model' }, systemPrompt, smartPrompt, text: '写个脚本' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].system, systemPrompt)
  assert.deepEqual(seen[0].messages, [{ role: 'user', content: [{ type: 'text', text: buildOptimizationUserPrompt('写个脚本', { smartPrompt }) }] }])
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n写个脚本', 'the original is forcibly appended under the 待优化原文 heading')
  assert.equal(seen[0].system.includes('## 待优化'), false, 'legacy injection section is stripped from custom system rules')
  assert.equal(seen[0].system.includes('{{input}}'), false)
  assert.deepEqual(result, { optimizedText: '优化后的提示词正文' })
  assert.equal(seen[0].temperature, 0)
  assert.equal('tools' in seen[0], false)
})

test('runOptimization trims outer whitespace, removes blank lines and makes no correction call', async () => {
  const raw = '  # 优化后的提示词\n\n**核心要求**：说明结果。\n\n'
  const seen = []
  const llm = { stream(options) { seen.push(options); return chunkStream(textTurn(raw)) } }
  const result = await runOptimization({ llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '客户说："先看看"，帮我回复' })
  assert.equal(seen.length, 1)
  assert.equal(result.optimizedText, '# 优化后的提示词\n**核心要求**：说明结果。')
  assert.deepEqual(Object.keys(result), ['optimizedText'])
})

test('runOptimization removes blank lines while keeping unordered, ordered and four-space nested indentation', async () => {
  const raw = '第一行\r\n\r\n\r\n\r\n第二行\n\n   \n  - 子项\n\n\n第三行\n\n\n1. 父项一\n2. 父项二\n    具体要求如下：\n    - 子项一\n    - 子项二\n        1. 孙项\n3. 父项三\n\n\n'
  const seen = []
  const llm = { stream(options) { seen.push(options); return chunkStream(textTurn(raw)) } }
  const result = await runOptimization({ llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' })
  assert.equal(result.optimizedText, '第一行\n第二行\n  - 子项\n第三行\n1. 父项一\n2. 父项二\n    具体要求如下：\n    - 子项一\n    - 子项二\n        1. 孙项\n3. 父项三')
  assert.ok(result.optimizedText.includes('\n2. 父项二\n    具体要求如下：\n    - 子项一\n'), 'a four-space child block stays nested under its ordered parent')
  assert.ok(result.optimizedText.includes('\n    - 子项二\n        1. 孙项\n3. 父项三'), 'an eight-space ordered grandchild and the next top-level parent keep distinct levels')
  assert.equal(seen.length, 1, 'blank-line removal never adds a correction call')
})

test('runOptimization collects visible text only and accepts block-end text', async () => {
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'reasoning' }, { type: 'reasoning-delta', index: 0, text: 'private reasoning' }, { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'private reasoning' } },
    { type: 'block-start', index: 1, blockType: 'text' }, { type: 'text-delta', index: 1, text: '# 标题\n\n- **重点**：' }, { type: 'block-end', index: 1, block: { type: 'text', text: '# 标题\n\n- **重点**：内容' } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }, { type: 'finish', reason: { kind: 'stop' } },
  ]
  const { ctx, seen } = harness(chunks)
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' })
  assert.equal(result.optimizedText, '# 标题\n- **重点**：内容')
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('原文'))
})

test('runOptimization classifies provider, unexpected and empty failures; a max-tokens finish returns the generated text', async () => {
  const cases = [
    [[{ type: 'finish', reason: { kind: 'error', failure: { code: 'RATE_LIMIT', message: 'raw secret' } } }], 'OPTIMIZE_FAILED'],
    [[{ type: 'finish', reason: { kind: 'tool-calls' } }], 'UNEXPECTED_OUTPUT'],
    [[{ type: 'finish', reason: { kind: 'stop' } }], 'EMPTY_RESPONSE'],
    [[{ type: 'text-delta', index: 0, text: '   ' }, { type: 'finish', reason: { kind: 'stop' } }], 'EMPTY_OPTIMIZED'],
  ]
  for (const [chunks, code] of cases) {
    const { ctx } = harness(chunks)
    await assert.rejects(() => runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === code)
  }
  // The tokens of a max-tokens finish are already spent: the generated text is
  // returned for the user to review and decide, not discarded as an error.
  const { ctx: cutCtx } = harness([{ type: 'text-delta', index: 0, text: 'partial' }, { type: 'finish', reason: { kind: 'max-tokens' } }])
  const cutResult = await runOptimization({ llm: cutCtx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' })
  assert.equal(cutResult.optimizedText, 'partial')
  const { ctx: emptyCutCtx } = harness([{ type: 'finish', reason: { kind: 'max-tokens' } }])
  await assert.rejects(() => runOptimization({ llm: emptyCutCtx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === 'EMPTY_RESPONSE')
  const { ctx } = harness([])
  await assert.rejects(() => runOptimization({ llm: null, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === 'LLM_UNAVAILABLE')
  await assert.rejects(() => runOptimization({ llm: ctx.llm, route: undefined, systemPrompt: '规则', text: '原文' }), (error) => error.code === 'NO_MODEL')
})

test('only this plugin\'s own codes are exposed; upstream detail never reaches the browser', () => {
  for (const code of ['EMPTY_INPUT', 'INPUT_TOO_LONG', 'SYSTEM_PROMPT_TOO_LONG', 'NO_MODEL', 'LLM_UNAVAILABLE', 'TIMEOUT', 'EMPTY_RESPONSE', 'OUTPUT_TRUNCATED', 'UNEXPECTED_OUTPUT', 'EMPTY_OPTIMIZED']) {
    assert.notEqual(publicMessageForCode(code), publicMessageForCode('SOMETHING_ELSE'), code)
    assert.equal(publicError(code).code, code)
  }
  for (const upstream of ['RATE_LIMIT', 'MISSING_CREDENTIAL', 'ACCOUNT_TOKEN_INVALID', 'HTTP_500', undefined, 'toString']) {
    assert.equal(publicError(upstream).code, 'OPTIMIZE_FAILED', String(upstream))
    assert.equal(publicMessageForCode(upstream), '优化失败，原始文本未改动，请稍后重试。', String(upstream))
  }
  assert.equal(publicError('EMPTY_INPUT').status, 400)
  assert.equal(publicError('INPUT_TOO_LONG').status, 413)
  assert.equal(publicError('TIMEOUT').status, 504)
  assert.equal(publicError('NO_MODEL').status, 503)
  assert.equal(publicError('RATE_LIMIT').status, 502)
})

test('runOptimization stops when the signal is already aborted or the stream throws', async () => {
  const { ctx } = harness(textTurn('never'))
  const controller = new AbortController(); controller.abort()
  await assert.rejects(() => runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文', signal: controller.signal }), (error) => error.code === 'TIMEOUT')
  const throwing = { stream() { throw Object.assign(new Error('bad'), { code: 'NETWORK' }) } }
  await assert.rejects(() => runOptimization({ llm: throwing, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === 'OPTIMIZE_FAILED')
})

test('the buffered optimize handler never probes auxiliary candidates once the client signal is aborted', async () => {
  let catalogCalls = 0
  const llm = {
    async isModelInCatalog() { catalogCalls += 1; return true },
    stream() { return chunkStream(textTurn('优化结果')) },
  }
  const ctx = {
    llm, logger: { warn() {} },
    get(name) {
      if (name === 'llm') return llm
      if (name === 'auxiliaryModel') return { config: { model: { get: () => 'automatic' }, candidates: [{ provider: 'aux-p', model: 'aux-m' }] } }
      if (name === 'agents') return { get() { return { model: { current: () => ({ provider: 'session-provider', model: 'session-model' }) } } } }
      return undefined
    },
  }
  const controller = new AbortController()
  controller.abort()
  const request = new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 's1', text: '原文' }), signal: controller.signal,
  })
  const response = await handleOptimizeRequest(ctx, { modelSource: 'auxiliary' }, request)
  const payload = await response.json()
  assert.equal(response.status, 499)
  assert.equal(payload.error.code, 'CLIENT_ABORTED')
  assert.equal(catalogCalls, 0, 'an aborted request never probes auxiliary candidates')
})

test('the stream handler stops auxiliary candidate probing once the client cancels mid-resolution', async () => {
  let catalogCalls = 0
  const controller = new AbortController()
  const llm = {
    // The first candidate probe cancels the request; with the signal threaded
    // through route resolution, the candidate loop must stop right there.
    async isModelInCatalog() { catalogCalls += 1; if (catalogCalls === 1) controller.abort(); return false },
    stream() { return chunkStream(textTurn('优化结果')) },
  }
  const ctx = {
    llm, logger: { warn() {} },
    get(name) {
      if (name === 'llm') return llm
      if (name === 'auxiliaryModel') return { config: { model: { get: () => 'automatic' }, candidates: [{ provider: 'aux-p', model: 'aux-m' }, { provider: 'aux-q', model: 'aux-n' }] } }
      if (name === 'agents') return { get() { return { model: { current: () => ({ provider: 'session-provider', model: 'session-model' }) } } } }
      return undefined
    },
  }
  const request = new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize/stream', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 's1', text: '原文' }), signal: controller.signal,
  })
  const response = await handleOptimizeStreamRequest(ctx, { modelSource: 'auxiliary' }, request)
  await response.text()
  assert.equal(catalogCalls, 1, 'candidate probing stops at the cancelled signal instead of walking every candidate')
})

test('optimization selects low reasoning when supported and omits it for models without metadata', async () => {
  assert.equal(OPTIMIZATION_REASONING_EFFORT, 'low')
  const seen = []
  const llm = {
    async resolveModelInfo(provider, model) { return { provider, id: model, name: model, reasoning: { defaultEffort: 'off', efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } } },
    stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) },
  }
  const route = { provider: 'p', model: 'm' }
  await runOptimization({ llm, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].reasoningEffort, 'low')
  const lowOnly = { async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'off' }, { id: 'low' }] } } }, stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) } }
  await runOptimization({ llm: lowOnly, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen.at(-1).reasoningEffort, 'low')
  const noLow = { async resolveModelInfo() { return { reasoning: { defaultEffort: 'medium', efforts: [{ id: 'off' }, { id: 'medium' }, { id: 'high' }] } } }, stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) } }
  await runOptimization({ llm: noLow, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen.at(-1).reasoningEffort, 'medium', 'falls back to the first thinking-enabled tier when low is unavailable')
  const noMetadata = { stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) } }
  await runOptimization({ llm: noMetadata, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen.at(-1).reasoningEffort, undefined, 'models without reasoning metadata omit the option')
  const failing = { async resolveModelInfo() { throw new Error('no metadata') }, stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) } }
  await runOptimization({ llm: failing, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen.at(-1).reasoningEffort, undefined, 'metadata failure degrades to the conservative default')
})

test('the output allowance grows with draft length, stays capped, and respects the adapter-configured model limit', () => {
  assert.equal(OPTIMIZER_OUTPUT_TOKENS_PER_INPUT_CHAR, 2)
  assert.equal(OPTIMIZER_OUTPUT_TOKEN_CEILING, 16384)
  assert.equal(desiredOutputTokens(''), MAX_OUTPUT_TOKENS)
  assert.equal(desiredOutputTokens('x'.repeat(1024)), MAX_OUTPUT_TOKENS, 'short drafts keep the original baseline')
  assert.equal(desiredOutputTokens('x'.repeat(2048)), MAX_OUTPUT_TOKENS, 'the baseline is the floor up to its own size')
  assert.equal(desiredOutputTokens('x'.repeat(3507)), 7014, 'a draft that previously truncated at 4096 now gets room to expand')
  assert.equal(desiredOutputTokens('x'.repeat(5260)), 10520)
  assert.equal(desiredOutputTokens('x'.repeat(20000)), 16384, 'very long drafts stop at the hard ceiling')
  assert.equal(outputTokenBudgetFor('x'.repeat(5000), undefined), MAX_OUTPUT_TOKENS, 'unknown model metadata keeps the conservative baseline')
  assert.equal(outputTokenBudgetFor('x'.repeat(5000), 16384), 10000)
  assert.equal(outputTokenBudgetFor('x'.repeat(5000), 6000), 6000, 'the adapter-configured per-request cap wins over the scaled want')
  assert.equal(outputTokenBudgetFor('x'.repeat(5000), 2048), 2048, 'a smaller model cap is never exceeded')
  assert.equal(outputTokenBudgetFor('x'.repeat(5000), 0), MAX_OUTPUT_TOKENS, 'invalid metadata is ignored')
})

test('request timeouts start at the baseline and grow only with the extra output allowance', () => {
  assert.equal(optimizationTimeoutMsFor('短输入'), OPTIMIZER_TIMEOUT_MS)
  assert.equal(OPTIMIZER_TIMEOUT_MS, 60000)
  assert.equal(optimizationTimeoutMsFor('x'.repeat(3507)), 60000 + (7014 - 4096) * OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN)
  assert.equal(optimizationTimeoutMsFor('x'.repeat(5260)), 60000 + (10520 - 4096) * OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN)
  assert.equal(optimizationTimeoutMsFor('x'.repeat(20000)), 60000 + (16384 - 4096) * OPTIMIZER_TIMEOUT_MS_PER_EXTRA_OUTPUT_TOKEN)
})

test('runOptimization resolves model metadata once and applies the scaled budget together with the chosen reasoning effort', async () => {
  const seen = []
  let metadataCalls = 0
  const llm = {
    async resolveModelInfo(provider, model) {
      metadataCalls += 1
      return {
        provider, id: model, name: model, defaultMaxTokens: 16384,
        reasoning: { defaultEffort: 'high', efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] },
      }
    },
    stream(options) { seen.push(options); return chunkStream(textTurn('优化后的长文本')) },
  }
  const route = { provider: 'p', model: 'm' }
  const result = await runOptimization({ llm, route, systemPrompt: '规则', text: '长'.repeat(3507) })
  assert.equal(result.optimizedText, '优化后的长文本')
  assert.equal(metadataCalls, 1, 'one model-info lookup feeds both effort and token budget')
  assert.equal(seen.length, 1, 'still exactly one streaming model call')
  assert.equal(seen[0].maxTokens, 7014)
  assert.equal(seen[0].reasoningEffort, 'low')
  await runOptimization({ llm, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen[1].maxTokens, MAX_OUTPUT_TOKENS, 'short drafts keep the baseline')
  assert.equal(seen[1].reasoningEffort, 'low')
  assert.equal(metadataCalls, 2, 'the lookup still happens once per optimization')
})

test('runOptimization respects a lower model output cap, falls back safely without metadata, and keeps explicit budgets', async () => {
  const seen = []
  const capped = {
    async resolveModelInfo(provider, model) { return { provider, id: model, name: model, defaultMaxTokens: 6000 } },
    stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) },
  }
  const route = { provider: 'p', model: 'm' }
  await runOptimization({ llm: capped, route, systemPrompt: '规则', text: 'x'.repeat(5000) })
  assert.equal(seen[0].maxTokens, 6000)
  assert.equal('reasoningEffort' in seen[0], false, 'a model without reasoning metadata receives no effort option')

  const failing = {
    async resolveModelInfo() { throw new Error('metadata unavailable') },
    stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) },
  }
  await assert.doesNotReject(() => runOptimization({ llm: failing, route, systemPrompt: '规则', text: 'x'.repeat(5000) }))
  assert.equal(seen[1].maxTokens, MAX_OUTPUT_TOKENS, 'metadata failure degrades to the baseline instead of failing the rewrite')
  assert.equal('reasoningEffort' in seen[1], false)

  await runOptimization({ llm: capped, route, systemPrompt: '规则', text: 'x'.repeat(5000), maxTokens: 7000, reasoningEffort: 'high' })
  assert.equal(seen[2].maxTokens, 7000, 'an explicit budget still wins for callers that need it')
  assert.equal(seen[2].reasoningEffort, 'high')
})

test('runOptimization emits only accumulated visible text deltas during streaming, never private reasoning', async () => {
  const deltas = []
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'reasoning' }, { type: 'reasoning-delta', index: 0, text: 'private' }, { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'private' } },
    { type: 'text-delta', index: 1, text: '优化' }, { type: 'text-delta', index: 1, text: '后的\n\n' }, { type: 'text-delta', index: 1, text: '正文' },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  const { ctx } = harness(chunks)
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文', onDelta: text => deltas.push(text) })
  assert.deepEqual(deltas, ['优化', '优化后的\n\n', '优化后的\n\n正文'])
  assert.equal(result.optimizedText, '优化后的\n正文', 'blank lines are removed while the newline separating non-blank lines stays')
  assert.ok(deltas.every(text => !text.includes('private')))
})

function parseSSE(text) {
  return text.split('\n\n').filter(Boolean).map(block => {
    const lines = block.split('\n'); const event = lines.find(line => line.startsWith('event: '))?.slice(7)
    const data = lines.filter(line => line.startsWith('data: ')).map(line => line.slice(6)).join('\n')
    return { event, data: JSON.parse(data) }
  })
}

test('SSE optimize route emits progressive cleaned preview deltas and a final done with resolved group in one model call', async () => {
  const { ctx, seen } = harness([])
  // Paced past the preview send gate so each accumulated frame is observable.
  ctx.llm.stream = (options) => {
    seen.push(options)
    return { async *[Symbol.asyncIterator]() {
      yield { type: 'text-delta', index: 0, text: '请先复现' }
      await new Promise(resolve => setTimeout(resolve, 70))
      yield { type: 'text-delta', index: 0, text: '问题\n\n再' }
      await new Promise(resolve => setTimeout(resolve, 70))
      yield { type: 'text-delta', index: 0, text: '修复' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    } }
  }
  const response = await handleOptimizeStreamRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '报错了', groupId: 'dev', mode: 'send' }))
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^text\/event-stream/)
  assert.equal(response.headers.get('cache-control'), 'no-cache, no-transform')
  const events = parseSSE(await response.text())
  assert.deepEqual(events.map(entry => entry.event), ['delta', 'delta', 'delta', 'done'])
  assert.deepEqual(events.slice(0, 3).map(entry => entry.data.text), ['请先复现', '请先复现问题\n再', '请先复现问题\n再修复'])
  assert.deepEqual(events[3].data, { ok: true, optimizedText: '请先复现问题\n再修复', group: { id: 'dev', label: '代码匠人' } })
  assert.equal(seen.length, 1, 'all preview deltas and final come from the same single model call')
})

test('bursty SSE preview deltas collapse to the first frame while done still carries the full text', async () => {
  const chunks = [
    { type: 'text-delta', index: 0, text: '一' }, { type: 'text-delta', index: 0, text: '二' }, { type: 'text-delta', index: 0, text: '三' },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  const { ctx } = harness(chunks)
  const response = await handleOptimizeStreamRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '原文', groupId: 'smart' }))
  const events = parseSSE(await response.text())
  assert.deepEqual(events.map(entry => entry.event), ['delta', 'done'], 'a synchronous burst collapses to the first preview frame')
  assert.equal(events[0].data.text, '一')
  assert.equal(events[1].data.optimizedText, '一二三')
})

test('SSE route sends an error event after partial preview and never a done event when the model fails', async () => {
  const { ctx } = harness([{ type: 'text-delta', index: 0, text: '半成品' }, { type: 'finish', reason: { kind: 'error', failure: { code: 'RATE_LIMIT', message: 'secret detail' } } }])
  const response = await handleOptimizeStreamRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '原文', groupId: 'smart' }))
  const events = parseSSE(await response.text())
  assert.deepEqual(events.map(entry => entry.event), ['delta', 'error'])
  assert.equal(events[0].data.text, '半成品')
  assert.equal(events[1].data.ok, false)
  assert.equal(events[1].data.error.code, 'OPTIMIZE_FAILED')
  assert.equal(JSON.stringify(events).includes('secret detail'), false)
})

test('SSE route commits a max-tokens finish as a done event carrying the generated text', async () => {
  const { ctx } = harness([{ type: 'text-delta', index: 0, text: '半成品' }, { type: 'finish', reason: { kind: 'max-tokens' } }])
  const response = await handleOptimizeStreamRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '原文', groupId: 'smart' }))
  const events = parseSSE(await response.text())
  assert.deepEqual(events.map(entry => entry.event), ['delta', 'done'])
  assert.equal(events[0].data.text, '半成品')
  assert.equal(events[1].data.ok, true)
  assert.equal(events[1].data.optimizedText, '半成品')
})

test('SSE validation errors stay ordinary JSON responses without opening the model stream', async () => {
  const { ctx, seen } = harness(textTurn('never used'))
  for (const [request, status, code] of [
    [bodyRequest({ sessionId: 's1', text: '   ' }), 400, 'EMPTY_INPUT'],
    [bodyRequest({ sessionId: 's1', text: 'x'.repeat(20001) }), 413, 'INPUT_TOO_LONG'],
    [new Request('http://127.0.0.1/x', { method: 'POST', body: 'not json' }), 400, 'INVALID_JSON'],
  ]) {
    const response = await handleOptimizeStreamRequest(ctx, plainConfig(), request)
    assert.equal(response.status, status)
    assert.match(response.headers.get('content-type'), /application\/json/)
    const payload = await response.json()
    assert.equal(payload.ok, false)
    assert.equal(payload.error.code, code)
  }
  assert.equal(seen.length, 0)
})

test('client abort during an SSE stream cancels the LLM signal, emits no later done, and logs CLIENT_ABORTED', async () => {
  const { ctx } = harness([])
  let seenSignal
  let calls = 0
  ctx.llm.stream = options => {
    seenSignal = options.signal
    calls += 1
    return { async *[Symbol.asyncIterator]() {
      yield { type: 'text-delta', index: 0, text: '第一段' }
      await new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { code: 'ABORT_ERR' })), { once: true }))
    } }
  }
  const client = new AbortController()
  const request = new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize/stream', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: 's1', text: '原文', groupId: 'smart' }), signal: client.signal,
  })
  const response = await handleOptimizeStreamRequest(ctx, plainConfig(), request)
  const reader = response.body.getReader()
  const first = new TextDecoder().decode((await reader.read()).value)
  assert.match(first, /event: delta/)
  assert.match(first, /第一段/)
  client.abort()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    rest += new TextDecoder().decode(value)
  }
  assert.equal(seenSignal.aborted, true, 'closing request aborts the upstream model call')
  assert.equal(rest.includes('event: done'), false, 'no completion is sent after cancellation')
  assert.equal(rest.includes('event: error'), false, 'client cancellation is not reported as a model error event')
  assert.equal(calls, 1, 'there is no second/retry call')
})

test('handleOptimizeRequest gives a long draft a larger model budget and a proportionally longer timeout', async () => {
  const seen = []
  let metadataCalls = 0
  const llm = {
    async resolveModelInfo(provider, model) {
      metadataCalls += 1
      return {
        provider, id: model, name: model, defaultMaxTokens: 16384,
        reasoning: { defaultEffort: 'low', efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] },
      }
    },
    stream(options) { seen.push(options); return chunkStream(textTurn('优化后的长需求')) },
  }
  const ctx = {
    llm, logger: { warn() {} },
    get(name) {
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }
      return undefined
    },
  }
  const draft = '请完成以下长需求：' + '内容'.repeat(2500)
  assert.ok(draft.length > 4096)
  const delays = []
  const originalSetTimeout = globalThis.setTimeout
  globalThis.setTimeout = (callback, delay, ...args) => { delays.push(delay); return originalSetTimeout(callback, delay, ...args) }
  try {
    const response = await handleOptimizeRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: draft }))
    assert.equal(response.status, 200)
    assert.equal((await response.json()).optimizedText, '优化后的长需求')
  } finally {
    globalThis.setTimeout = originalSetTimeout
  }
  assert.equal(seen.length, 1)
  assert.equal(metadataCalls, 1)
  assert.equal(seen[0].maxTokens, desiredOutputTokens(draft))
  assert.ok(seen[0].maxTokens > MAX_OUTPUT_TOKENS)
  assert.equal(seen[0].reasoningEffort, 'low')
  assert.ok(delays.includes(optimizationTimeoutMsFor(draft)), 'the request timer uses the scaled timeout')
  assert.ok(delays.includes(optimizationTimeoutMsFor(draft)) && optimizationTimeoutMsFor(draft) > OPTIMIZER_TIMEOUT_MS)
})

test('handleOptimizeRequest with saved smart matching sends one request with all roles and no separate routing call', async () => {
  const { ctx, seen } = harness(textTurn('请给我一份**清晰**的需求说明。'))
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '帮我写客户管理导出需求' }))
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.deepEqual(payload, { ok: true, optimizedText: '请给我一份**清晰**的需求说明。', group: { id: 'smart', label: '智能匹配' } })
  assert.equal(seen.length, 1, 'smart mode must never issue a second routing request')
  assert.equal(seen[0].provider, 'session-provider')
  assert.equal(seen[0].system, buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: getBuiltinPromptGroups() }))
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('帮我写客户管理导出需求'))
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n帮我写客户管理导出需求')
})

test('handleOptimizeRequest injects the two latest completed session rounds verbatim before the final draft, with every agent reply capped at 300 characters', async () => {
  const events = [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: '更早的用户消息' }], source: { kind: 'user' } } },
    { type: 'assistant/message', surfaceOp: 'append', data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: '更早的回复' }] } } },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
    { type: 'turn/start', data: { turn: 2 } },
    { type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: '请先检查代码' }], source: { kind: 'runtime-context' } } },
    { type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: '倒数第二轮 用户原文' }], source: { kind: 'user' } } },
    { type: 'assistant/message', surfaceOp: 'append', data: { turn: 2, step: 1, message: { role: 'assistant', content: [{ type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' }] } } },
    { type: 'assistant/message', surfaceOp: 'append', data: { turn: 2, step: 2, message: { role: 'assistant', content: [{ type: 'text', text: '旧文' + '甲'.repeat(300) }] } } },
    { type: 'turn/end', data: { turn: 2, reason: { kind: 'completed' } } },
    { type: 'turn/start', data: { turn: 3 } },
    { type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: '最近一轮 用户原文\n保留换行' }], source: { kind: 'user' } } },
    { type: 'assistant/message', surfaceOp: 'append', data: { turn: 3, step: 1, message: { role: 'assistant', content: [{ type: 'reasoning', text: '不应注入' }, { type: 'text', text: '最近一轮回复' }] } } },
    { type: 'turn/end', data: { turn: 3, reason: { kind: 'completed' } } },
    { type: 'turn/start', data: { turn: 4 } },
    { type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: '尚未完成的用户消息' }], source: { kind: 'user' } } },
  ]
  const draft = '再具体一点，把异常流程也补上'
  const { ctx, seen } = harness(textTurn('请把倒数第二轮和最近一轮的用户要求再具体一点，补充异常流程。'), { sessionEvents: events })
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: draft }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).optimizedText, '请把倒数第二轮和最近一轮的用户要求再具体一点，补充异常流程。')
  assert.equal(seen.length, 1)
  const sent = seen[0].messages[0].content[0].text
  assert.equal(sent, [
    '## 最近会话',
    '',
    '老板(用户)：倒数第二轮 用户原文',
    '员工(Agent)：…[前文已省略]',
    '甲'.repeat(300),
    '老板(用户)：最近一轮 用户原文',
    '保留换行',
    '员工(Agent)：最近一轮回复',
    '',
    '## 待优化原文',
    '',
    draft,
  ].join('\n'))
  assert.equal(sent.includes('更早的用户消息'), false)
  assert.equal(sent.includes('runtime-context'), false)
  assert.equal(sent.includes('不应注入'), false)
  assert.equal(sent.includes('尚未完成'), false)
  assert.equal(sent.split(draft).length - 1, 1, 'the current draft is injected only as {{input}}, never added to history')
  assert.ok(sent.endsWith('## 待优化原文\n\n' + draft))
  assert.ok(seen[0].system.includes('「最近会话」是老板已确认的背景'))
  assert.ok(seen[0].system.includes('将“刚才那版／它”等指代换成前文写明的对象、数字、范围和限制'))
})

test('handleOptimizeRequest applies user-customized history rounds, labels, caps and marker from config without adding the draft to history', async () => {
  const events = [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: '旧问题' }], source: { kind: 'user' } } },
    { type: 'assistant/message', surfaceOp: 'append', data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: '旧员工很长很长的回复' }] } } },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } },
    { type: 'turn/start', data: { turn: 2 } },
    { type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: '新问题' }], source: { kind: 'user' } } },
    { type: 'assistant/message', surfaceOp: 'append', data: { turn: 2, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: '一二三四五六七八九十' }] } } },
    { type: 'turn/end', data: { turn: 2, reason: { kind: 'completed' } } },
  ]
  const custom = {
    maxRounds: 1, agentTailChars: 5, relaxThresholdChars: 0, relaxedAgentTailChars: 8, maxTotalChars: 100,
    userLabel: '老板：', agentLabel: '助手：', omissionMark: '[略]',
  }
  const draft = '按刚才那版继续'
  const { ctx, seen } = harness(textTurn('请按刚才那版继续。'), { sessionEvents: events })
  const response = await handleOptimizeRequest(ctx, plainConfig({ historyConfigJson: JSON.stringify(custom) }), bodyRequest({ sessionId: 's1', text: draft }))
  assert.equal(response.status, 200)
  assert.equal(seen.length, 1)
  const sent = seen[0].messages[0].content[0].text
  assert.equal(sent, `## 最近会话\n\n老板：新问题\n助手：[略]\n六七八九十\n\n## 待优化原文\n\n${draft}`)
  assert.equal(sent.includes('旧问题'), false, 'configured maxRounds=1 keeps only the newest completed round')
  assert.equal(sent.includes(draft), true)
  assert.equal(sent.split('## 待优化原文')[1].includes(draft), true)
  assert.equal(sent.split('## 待优化原文')[0].includes(draft), false, 'the draft is never added to the history variable')
})

test('smart overrides a saved concrete role and still uses one call', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'), { resolveReasoning: true })
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: 'dev' }), bodyRequest({ sessionId: 's1', text: '帮我分析销量', groupId: 'smart' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].reasoningEffort, 'low')
  assert.deepEqual(payload.group, { id: 'smart', label: '智能匹配' })
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n帮我分析销量')
})

test('a concrete role injects only its own profile, overrides the saved choice, and still uses one call', async () => {
  const groups = [
    { id: 'req', label: '需求拆解', description: '需求', prompt: '需求规则：写清目标与验收。' },
    { id: 'qa', label: '软件测试', description: '测试说明', prompt: '测试规则：写清依据、用例与验收。' },
    { id: 'dev', label: '代码匠人', description: '开发说明', prompt: '开发规则：写清目标、约束与验收。' },
  ]
  const { ctx, seen } = harness(textTurn('优化结果'))
  const config = plainConfig({ selectedGroupId: SMART_GROUP_ID, groupsJson: serializePromptGroups(groups) })
  const response = await handleOptimizeRequest(ctx, config, bodyRequest({ sessionId: 's1', text: '这个接口报错了', groupId: 'dev' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.deepEqual(payload.group, { id: 'dev', label: '代码匠人' })
  assert.equal(seen[0].system, buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: 'dev' }))
  assert.ok(seen[0].system.includes('### 代码匠人\n> 开发说明\n\n开发规则：写清目标、约束与验收。'))
  assert.equal(seen[0].system.includes('触发条件：'), false, 'no trigger list is injected')
  assert.equal(seen[0].system.includes('### 需求拆解') || seen[0].system.includes('### 软件测试'), false)
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n这个接口报错了')
})

test('an unknown concrete id falls back to the first available role and labels its instruction accordingly', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '原文', groupId: 'missing-group' }))
  const payload = await response.json()
  assert.deepEqual(payload.group, { id: 'dev', label: getBuiltinPromptGroups()[0].label })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n原文')
  assert.ok(seen[0].system.includes(`### ${getBuiltinPromptGroups()[0].label}\n> ${getBuiltinPromptGroups()[0].description}\n\n${getBuiltinPromptGroups()[0].prompt}`))
})

test('handleOptimizeRequest falls back to the default model and uses the saved custom smart prompt verbatim', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const noSessionCtx = { llm: ctx.llm, get(name) { if (name === 'agents') return { get() { return undefined } }; if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }; return undefined }, logger: ctx.logger }
  const response = await handleOptimizeRequest(noSessionCtx, plainConfig({ systemPrompt: '我的自定义智能规则', selectedGroupId: 'dev' }), bodyRequest({ sessionId: 's1', text: '写一份接口说明' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].provider, 'default-provider')
  assert.ok(seen[0].system.startsWith('我的自定义智能规则\n'))
  assert.ok(seen[0].system.includes('## 职业'))
  const builtin = getBuiltinPromptGroups()[0]
  assert.equal(seen[0].system.split('### ' + builtin.label).length - 1, 1, 'the role file is rendered once under the role section')
  assert.deepEqual(payload.group, { id: 'dev', label: builtin.label })
  assert.ok(seen[0].system.includes(`### ${builtin.label}\n> ${builtin.description}\n\n${builtin.prompt}`))
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n写一份接口说明')
})

test('handleOptimizeRequest validates input without calling the model', async () => {
  let called = 0
  const ctx = { llm: { stream() { called += 1; throw new Error('must not run') } }, get() { return undefined } }
  const empty = await handleOptimizeRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '   ' }))
  assert.equal(empty.status, 400); assert.equal((await empty.json()).error.code, 'EMPTY_INPUT')
  const tooLong = await handleOptimizeRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: 'x'.repeat(20001) }))
  assert.equal(tooLong.status, 413); assert.equal((await tooLong.json()).error.code, 'INPUT_TOO_LONG')
  const badJson = await handleOptimizeRequest(ctx, plainConfig(), new Request('http://127.0.0.1/x', { method: 'POST', body: 'not json' }))
  assert.equal(badJson.status, 400); assert.equal((await badJson.json()).error.code, 'INVALID_JSON')
  assert.equal(called, 0)
})

test('handleOptimizeRequest reports missing model, an overlong base and provider failures as JSON', async () => {
  const { ctx } = harness([])
  const noModelCtx = { llm: ctx.llm, get() { return undefined }, logger: ctx.logger }
  const noModel = await handleOptimizeRequest(noModelCtx, plainConfig(), bodyRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(noModel.status, 503); assert.equal((await noModel.json()).error.code, 'NO_MODEL')
  const tooLong = await handleOptimizeRequest(ctx, plainConfig({ systemPrompt: 'x'.repeat(20001) }), bodyRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(tooLong.status, 400); assert.equal((await tooLong.json()).error.code, 'SYSTEM_PROMPT_TOO_LONG')
  const failing = harness([{ type: 'finish', reason: { kind: 'error', failure: { code: 'MISSING_CREDENTIAL', message: 'secret-ish raw detail' } } }])
  const failed = await handleOptimizeRequest(failing.ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(failed.status, 502)
  const payload = await failed.json()
  assert.equal(payload.ok, false); assert.equal(payload.error.code, 'OPTIMIZE_FAILED')
  assert.equal(JSON.stringify(payload).includes('secret-ish'), false)
  assert.equal(JSON.stringify(payload).includes('MISSING_CREDENTIAL'), false)
})

test('apply registers POST optimize and GET reasoning metadata on the shared /api channel and provides the live expert-prompt service', () => {
  const routes = []
  const provided = new Map()
  const ctx = { fiber: {}, provide(name, value) { provided.set(name, value) }, inject(names, callback) { if (names[0] === 'settings') { callback({ effect(fn) { fn() }, settings: { configure(policy, fiber) { assert.deepEqual(policy, { auto: false }); assert.equal(fiber, ctx.fiber) } } }); return } assert.deepEqual(names, ['connection']); callback({ effect(fn) { fn() }, connection: { fetch: { register(route) { routes.push(route); return () => {} } } } }) } }
  const config = plainConfig()
  let expertValue = ''
  config.expertPrompt = { get: () => expertValue }
  apply(ctx, config)
  assert.equal(provided.has(EXPERT_PROMPT_SERVICE), true)
  assert.equal(provided.get(EXPERT_PROMPT_SERVICE).current(), DEFAULT_EXPERT_PROMPT)
  expertValue = '新的自定义专家规则'
  assert.equal(provided.get(EXPERT_PROMPT_SERVICE).current(), '新的自定义专家规则', 'same service object resolves the latest accepted volatile setting')
  assert.deepEqual([...provided.keys()], [EXPERT_PROMPT_SERVICE], 'the withdrawn workflow exposes no policy service to any session')
  assert.deepEqual(routes.map(route => [route.path, route.methods]), [
    ['/api/dsh-prompt-optimizer/optimize', ['POST']],
    ['/api/dsh-prompt-optimizer/optimize/stream', ['POST']],
    ['/api/dsh-prompt-optimizer/reasoning-efforts', ['GET']],
  ])
  assert.deepEqual(routes.map(route => route.requestBody), ['buffered', 'buffered', 'buffered'])
})

test('currentSystemPrompt follows the built-in smart prompt for an empty setting and preserves custom text verbatim', () => {
  assert.equal(currentSystemPrompt(plainConfig()), DEFAULT_SMART_PROMPT)
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: DEFAULT_SMART_PROMPT })), DEFAULT_SMART_PROMPT)
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: '  我的自定义规则  ' })), '我的自定义规则')
  assert.throws(() => currentSystemPrompt(plainConfig({ systemPrompt: 'x'.repeat(20001) })), (error) => error.code === 'SYSTEM_PROMPT_TOO_LONG')
})

test('currentExpertPrompt follows the full built-in expert persona for an empty setting and preserves a custom override live', () => {
  assert.equal(currentExpertPrompt(plainConfig()), DEFAULT_EXPERT_PROMPT)
  assert.equal(currentExpertPrompt(plainConfig({ expertPrompt: '  我的自定义专家规则  ' })), '我的自定义专家规则')
  assert.equal(currentExpertPrompt(plainConfig({ expertPrompt: '规则第一行\r\n\r\n包含 {{字面占位符}}，不插值。' })), '规则第一行\n\n包含 {{字面占位符}}，不插值。')
  assert.equal(currentExpertPrompt(plainConfig({ expertPrompt: '' })), DEFAULT_EXPERT_PROMPT)
  assert.throws(() => currentExpertPrompt(plainConfig({ expertPrompt: 'x'.repeat(MAX_EXPERT_PROMPT_CHARS + 1) })), (error) => error.code === 'EXPERT_PROMPT_TOO_LONG')
})

test('currentOptimizationProfile injects all roles only for smart and only one role for a concrete choice', () => {
  const smart = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID }), undefined)
  assert.equal(smart.smart, true); assert.deepEqual(smart.group, { id: 'smart', label: '智能匹配' })
  const fallback = currentOptimizationProfile(plainConfig({ selectedGroupId: undefined }), undefined)
  assert.equal(fallback.smart, true, 'a missing saved selection falls back to smart')
  assert.equal(fallback.systemPrompt, smart.systemPrompt)
  const customSmart = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID, systemPrompt: '  我的通用规则  ' }), undefined)
  assert.ok(customSmart.systemPrompt.startsWith('我的通用规则\n'))
  assert.ok(customSmart.systemPrompt.includes('## 职业'))
  assert.equal(customSmart.smartPrompt, '我的通用规则')
  const requestedSmart = currentOptimizationProfile(plainConfig({ selectedGroupId: 'dev' }), SMART_GROUP_ID)
  assert.equal(requestedSmart.smart, true)
  assert.equal((smart.systemPrompt.match(/^## 职业$/gm) || []).length, 1, 'smart keeps one ## 职业 section at the injection point')
  for (const group of getBuiltinPromptGroups()) {
    assert.ok(smart.systemPrompt.includes(`### ${group.label}\n> ${group.description}\n\n${group.prompt}`), `smart mode renders title, blockquote description and guidance for ${group.label}`)
    assert.equal(smart.systemPrompt.split('\n### ' + group.label + '\n').length - 1, 1, `role ### heading appears once for ${group.label}`)
    assert.equal(smart.systemPrompt.includes('\n## ' + group.label + '\n'), false, `no second ## title for ${group.label}`)
  }
  // With two custom roles, smart injects both while a concrete choice injects only that role.
  const customGroups = [
    { id: 'dev', label: '代码匠人', description: '开发', prompt: '开发规则：写清目标、约束与验收。' },
    { id: 'qa', label: '软件测试', description: '测试', prompt: '测试规则：写清依据、用例与验收。' },
  ]
  const customGroupsJson = serializePromptGroups(customGroups)
  const smartCustom = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID, groupsJson: customGroupsJson }), undefined)
  const concrete = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID, groupsJson: customGroupsJson }), 'dev')
  assert.equal(concrete.smart, false); assert.equal(concrete.group.id, 'dev')
  assert.ok(concrete.systemPrompt.length < smartCustom.systemPrompt.length)
  assert.ok(smartCustom.systemPrompt.includes('### 代码匠人\n> 开发\n\n开发规则：写清目标、约束与验收。'))
  assert.ok(smartCustom.systemPrompt.includes('### 软件测试\n> 测试\n\n测试规则：写清依据、用例与验收。'))
  assert.equal(concrete.systemPrompt.includes('### 软件测试'), false)
  assert.equal(concrete.systemPrompt.includes('## 职业'), true)
  assert.ok(concrete.systemPrompt.includes('### 代码匠人\n> 开发\n\n'))
  // The saved catalogue is used when it differs from the built-in one.
  const custom = currentOptimizationProfile(plainConfig({ groupsJson: DEFAULT_PROMPT_GROUPS_JSON, selectedGroupId: 'dev' }), undefined)
  assert.equal(custom.smart, false)
  assert.equal(custom.group.id, 'dev')
})

test('optimization logs every run with timestamp, duration, mode, before and after under the fixed directory', async () => {
  const logFile = logFilePathFor(new Date())
  rmSync(logFile, { force: true })
  const send = harness(textTurn('优化并发送后的结果'))
  const sendResponse = await handleOptimizeRequest(send.ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '优化并发送原文', mode: 'send' }))
  assert.equal(sendResponse.status, 200)
  const legacySend = harness(textTurn('旧协议映射的结果'))
  const legacyResponse = await handleOptimizeRequest(legacySend.ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '旧版调用原文', mode: 'auto' }))
  assert.equal(legacyResponse.status, 200)
  const manual = harness(textTurn('手动优化后的结果'))
  const manualResponse = await handleOptimizeRequest(manual.ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '手动优化原文' }))
  assert.equal(manualResponse.status, 200)
  const failing = harness([{ type: 'finish', reason: { kind: 'error', failure: { code: 'RATE_LIMIT' } } }])
  const failedResponse = await handleOptimizeRequest(failing.ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '失败原文', mode: 'manual' }))
  assert.equal(failedResponse.status, 502)

  assert.ok(resolveLogDirectory().startsWith(tmpdir()), 'test log directory comes from the override')
  assert.equal(path.dirname(logFile), resolveLogDirectory(), 'log file stays under the fixed directory')
  assert.match(path.basename(logFile), /^\d{4}-\d{2}-\d{2}\.log$/)
  const records = readFileSync(logFile, 'utf8').trim().split('\n').map(line => JSON.parse(line))
  assert.equal(records.length, 4)
  for (const record of records) {
    assert.equal(typeof record.timestamp, 'string')
    assert.equal(Number.isNaN(Date.parse(record.timestamp)), false, 'timestamp is a valid ISO time')
    assert.equal(typeof record.durationMs, 'number')
    assert.ok(record.durationMs >= 0)
    assert.ok(['send', 'manual'].includes(record.mode), 'legacy auto requests are logged as explicit send; retired implicit mode never returns')
  }
  assert.deepEqual({ level: records[0].level, mode: records[0].mode, success: records[0].success, before: records[0].before, after: records[0].after, contextChars: records[0].contextChars, modelSource: records[0].modelSource, model: records[0].model }, { level: 'info', mode: 'send', success: true, before: '优化并发送原文', after: '优化并发送后的结果', contextChars: 0, modelSource: 'primary', model: 'session-provider/session-model' })
  assert.deepEqual({ mode: records[1].mode, before: records[1].before, after: records[1].after }, { mode: 'send', before: '旧版调用原文', after: '旧协议映射的结果' })
  assert.deepEqual({ level: records[2].level, mode: records[2].mode, success: records[2].success, before: records[2].before, after: records[2].after, contextChars: records[2].contextChars, modelSource: records[2].modelSource, model: records[2].model }, { level: 'info', mode: 'manual', success: true, before: '手动优化原文', after: '手动优化后的结果', contextChars: 0, modelSource: 'primary', model: 'session-provider/session-model' })
  assert.deepEqual({ level: records[3].level, mode: records[3].mode, success: records[3].success, before: records[3].before, after: records[3].after, errorCode: records[3].errorCode }, { level: 'error', mode: 'manual', success: false, before: '失败原文', after: null, errorCode: 'OPTIMIZE_FAILED' })
})

test('optimization logs prune date files beyond the retention window and keep recent or foreign files', () => {
  assert.equal(LOG_RETENTION_DAYS, 30)
  const directory = resolveLogDirectory()
  const oldFile = logFilePathFor(new Date(Date.now() - 40 * 24 * 60 * 60 * 1000))
  const cutoffFile = logFilePathFor(new Date(Date.now() - LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000))
  const recentFile = logFilePathFor(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000))
  const strayFile = path.join(directory, 'notes.txt')
  writeFileSync(oldFile, 'old\n')
  writeFileSync(cutoffFile, 'cutoff\n')
  writeFileSync(recentFile, 'recent\n')
  writeFileSync(strayFile, 'stray\n')
  appendOptimizationLog({ timestamp: new Date().toISOString(), level: 'info', mode: 'manual', durationMs: 1, success: true })
  assert.equal(existsSync(oldFile), false, 'files past the retention window are pruned on append')
  assert.equal(existsSync(cutoffFile), false, 'a file dated exactly at the cutoff is pruned (filename midnight makes its age >= the window)')
  assert.equal(existsSync(recentFile), true, 'files inside the window are kept')
  assert.equal(existsSync(strayFile), true, 'non-log files are never touched')
  assert.deepEqual(pruneOldLogFiles(), [], 'a second prune finds nothing left beyond the window')
  rmSync(logFilePathFor(new Date()), { force: true })
  rmSync(recentFile, { force: true })
  rmSync(strayFile, { force: true })
})
