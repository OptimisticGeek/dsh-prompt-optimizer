import test from 'node:test'
import assert from 'node:assert/strict'
import { Config, apply, currentOptimizationProfile, currentSystemPrompt, handleOptimizeRequest } from '../index.js'
import { OPTIMIZATION_REASONING_EFFORT, runOptimization, selectReasoningEffort } from '../src/host/optimizer.js'
import {
  DEFAULT_NOTICE_DURATION_MS, DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SYSTEM_PROMPT,
  LEGACY_DEFAULT_SYSTEM_PROMPT_V5, LEGACY_DEFAULT_SYSTEM_PROMPT_V6, LEGACY_DEFAULT_SYSTEM_PROMPT_V7,
  PROMPT_GROUPS_SCHEMA_VERSION, SMART_GROUP_ID, buildOptimizationSystemPrompt, buildOptimizationUserPrompt,
  getBuiltinPromptGroups, parsePromptGroups, serializePromptGroups,
} from '../src/shared/prompt.js'

function chunkStream(chunks) { return { async *[Symbol.asyncIterator]() { for (const chunk of chunks) yield chunk } } }
function textTurn(text) { return [{ type: 'text-delta', index: 0, text }, { type: 'finish', reason: { kind: 'stop' } }] }
function bodyRequest(body) {
  return new Request('http://127.0.0.1/api/dsh-prompt-optimizer/optimize', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
}
function harness(chunks, { sessionId = 's1', resolveReasoning = false } = {}) {
  const seen = []
  const llm = {
    ...(resolveReasoning ? { async resolveModelInfo(provider, model) { return { provider, id: model, name: model, reasoning: { defaultEffort: 'high', efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] } } } } : {}),
    stream(options) { seen.push(options); return chunkStream(chunks) },
  }
  const ctx = {
    llm, logger: { warn() {} },
    get(name) {
      if (name === 'llm') return llm
      if (name === 'agents') return { get(id) { return id === sessionId ? { model: { current: () => ({ provider: 'session-provider', model: 'session-model' }) } } : undefined } }
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }
      return undefined
    },
  }
  return { ctx, seen }
}
function plainConfig(overrides = {}) {
  const values = {
    systemPrompt: DEFAULT_SYSTEM_PROMPT, optimizeBeforeSend: false, noticeDurationMs: DEFAULT_NOTICE_DURATION_MS,
    selectedGroupId: 'general', groupsJson: DEFAULT_PROMPT_GROUPS_JSON, ...overrides,
  }
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { get: () => value }]))
}

test('Config exposes base prompt, single pre-send switch, notice, scene selection and groups only', () => {
  const resolved = Config({})
  assert.equal(resolved.systemPrompt.get(), DEFAULT_SYSTEM_PROMPT)
  assert.equal(resolved.optimizeBeforeSend.get(), false)
  assert.equal(resolved.noticeDurationMs.get(), 10000)
  assert.equal(resolved.selectedGroupId.get(), 'smart')
  for (const removed of ['enhancementLevel', 'autoOptimize', 'autoSendOptimized']) assert.equal(resolved[removed], undefined, `${removed} must be removed`)
  assert.equal(JSON.parse(resolved.groupsJson.get()).schemaVersion, PROMPT_GROUPS_SCHEMA_VERSION)
  assert.deepEqual(parsePromptGroups(resolved.groupsJson.get()).map(group => group.label), ['日常问答', '办公写作', '代码实现', '界面体验', '产品需求', '数据洞察', '沟通表达', '文字润色'])
  const enabled = Config({ optimizeBeforeSend: true, noticeDurationMs: 3000, selectedGroupId: 'dev' })
  assert.equal(enabled.optimizeBeforeSend.get(), true)
  assert.equal(enabled.noticeDurationMs.get(), 3000)
  assert.equal(enabled.selectedGroupId.get(), 'dev')
})

test('one model call receives base plus all scenes as system and selected-scene instruction before raw input', async () => {
  const { ctx, seen } = harness(textTurn('优化后的**纯文本**'))
  const systemPrompt = buildOptimizationSystemPrompt({ basePrompt: '基础规则', groups: getBuiltinPromptGroups() })
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'session-provider', model: 'session-model' }, systemPrompt, text: '写个脚本', smart: false, sceneLabel: '代码实现' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].system, systemPrompt)
  assert.equal(seen[0].messages.length, 1)
  assert.equal(seen[0].messages[0].role, 'user')
  assert.deepEqual(seen[0].messages[0].content, [{ type: 'text', text: '请优化以下提示词，请使用“代码实现”场景：\n写个脚本' }])
  assert.equal(result.optimizedText, '优化后的纯文本')
  assert.equal(result.reasoningEffort, null)
})

test('runOptimization collects visible text only, accepts block-end text, and strips Markdown from model output', async () => {
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'reasoning' }, { type: 'reasoning-delta', index: 0, text: 'private reasoning' }, { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'private reasoning' } },
    { type: 'block-start', index: 1, blockType: 'text' }, { type: 'text-delta', index: 1, text: '# 标题\n\n- **重点**：' }, { type: 'block-end', index: 1, block: { type: 'text', text: '# 标题\n\n- **重点**：内容' } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }, { type: 'finish', reason: { kind: 'stop' } },
  ]
  const { ctx, seen } = harness(chunks)
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' })
  assert.equal(result.optimizedText, '标题\n\n• 重点：内容')
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 5 })
  assert.equal(seen[0].messages[0].content[0].text, '请优化以下提示词，请根据内容的场景智能优化：\n原文')
})

test('runOptimization classifies provider, truncation, unexpected and empty failures', async () => {
  const cases = [
    [[{ type: 'finish', reason: { kind: 'error', failure: { code: 'RATE_LIMIT', message: 'raw secret' } } }], 'RATE_LIMIT'],
    [[{ type: 'text-delta', index: 0, text: 'partial' }, { type: 'finish', reason: { kind: 'max-tokens' } }], 'OUTPUT_TRUNCATED'],
    [[{ type: 'finish', reason: { kind: 'tool-calls' } }], 'UNEXPECTED_OUTPUT'],
    [[{ type: 'finish', reason: { kind: 'stop' } }], 'EMPTY_RESPONSE'],
  ]
  for (const [chunks, code] of cases) {
    const { ctx } = harness(chunks)
    await assert.rejects(() => runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === code)
  }
  const missing = harness([])
  await assert.rejects(() => runOptimization({ llm: null, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === 'LLM_UNAVAILABLE')
})

test('runOptimization stops when the signal is already aborted or stream throws', async () => {
  const { ctx } = harness(textTurn('never'))
  const controller = new AbortController(); controller.abort()
  await assert.rejects(() => runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文', signal: controller.signal }), (error) => error.code === 'TIMEOUT')
  const throwing = { stream() { throw Object.assign(new Error('bad'), { code: 'NETWORK' }) } }
  await assert.rejects(() => runOptimization({ llm: throwing, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === 'NETWORK')
})

test('optimization explicitly selects high reasoning when supported and omits it for models without metadata', async () => {
  assert.equal(OPTIMIZATION_REASONING_EFFORT, 'high')
  const seen = []
  const llm = {
    async resolveModelInfo(provider, model) { return { provider, id: model, name: model, reasoning: { defaultEffort: 'off', efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } } },
    stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) },
  }
  const route = { provider: 'p', model: 'm' }
  assert.equal(await selectReasoningEffort({ llm, route }), 'high')
  const result = await runOptimization({ llm, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].reasoningEffort, 'high')
  assert.equal(result.reasoningEffort, 'high')
  const lowOnly = { async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'off' }, { id: 'low' }] } } } }
  assert.equal(await selectReasoningEffort({ llm: lowOnly, route }), 'low')
  assert.equal(await selectReasoningEffort({ llm: { stream() {} }, route }), undefined)
})

test('handleOptimizeRequest default smart sends exactly one model request with all scenes and smart instruction', async () => {
  const { ctx, seen } = harness(textTurn('请给我一份**清晰**的需求说明。'))
  const config = plainConfig({ selectedGroupId: SMART_GROUP_ID })
  const response = await handleOptimizeRequest(ctx, config, bodyRequest({ sessionId: 's1', text: '帮我写客户管理导出需求' }))
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.optimizedText, '请给我一份清晰的需求说明。')
  assert.equal(seen.length, 1, 'smart mode must never issue a second routing request')
  assert.equal(payload.model.provider, 'session-provider')
  assert.equal(payload.model.model, 'session-model')
  assert.deepEqual(payload.group, { id: 'smart', label: '智能优化' })
  assert.equal('level' in payload, false, 'enhancement level is removed')
  assert.deepEqual(payload.reasoning, { optimization: null })
  assert.equal(seen[0].provider, 'session-provider')
  assert.equal(seen[0].system, buildOptimizationSystemPrompt({ basePrompt: DEFAULT_SYSTEM_PROMPT, groups: getBuiltinPromptGroups() }))
  for (const group of getBuiltinPromptGroups()) assert.ok(seen[0].system.includes(`### ${group.label}\n> ${group.prompt}`))
  assert.equal(seen[0].messages[0].content[0].text, '请优化以下提示词，请根据内容的场景智能优化：\n帮我写客户管理导出需求')
  assert.equal('tools' in seen[0], false)
})

test('smart is a direct instruction even when it overrides a saved concrete scene; only one call carries high reasoning', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'), { resolveReasoning: true })
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: 'office' }), bodyRequest({ sessionId: 's1', text: '帮我分析销量', groupId: 'smart' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].reasoningEffort, 'high')
  assert.deepEqual(payload.reasoning, { optimization: 'high' })
  assert.deepEqual(payload.group, { id: 'smart', label: '智能优化' })
  assert.equal(seen[0].messages[0].content[0].text, '请优化以下提示词，请根据内容的场景智能优化：\n帮我分析销量')
})

test('concrete scene is appended as an instruction, uses the requested group over saved choice, and still single-call', async () => {
  const groups = [
    { id: 'general', label: '通用', description: '通用', prompt: '通用规则' },
    { id: 'office', label: '办公', description: '办公说明', prompt: '办公规则：写清受众与格式。' },
    { id: 'dev', label: '开发', description: '开发说明', prompt: '开发规则：写清目标、约束与验收。' },
  ]
  const { ctx, seen } = harness(textTurn('优化结果'))
  const config = plainConfig({ selectedGroupId: 'smart', groupsJson: serializePromptGroups(groups) })
  const response = await handleOptimizeRequest(ctx, config, bodyRequest({ sessionId: 's1', text: '这个接口报错了', groupId: 'dev' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.deepEqual(payload.group, { id: 'dev', label: '开发' })
  assert.equal(payload.reasoning.optimization, null)
  assert.equal(seen[0].system, `${DEFAULT_SYSTEM_PROMPT}\n\n### 通用\n> 通用规则\n\n### 办公\n> 办公规则：写清受众与格式。\n\n### 开发\n> 开发规则：写清目标、约束与验收。`) 
  assert.equal(seen[0].messages[0].content[0].text, '请优化以下提示词，请使用“开发”场景：\n这个接口报错了')
})

test('unknown concrete group falls back to general scene and labels its instruction accordingly', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: 'smart' }), bodyRequest({ sessionId: 's1', text: '原文', groupId: 'missing-group' }))
  const payload = await response.json()
  assert.deepEqual(payload.group, { id: 'general', label: '日常问答' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].messages[0].content[0].text, '请优化以下提示词，请使用“日常问答”场景：\n原文')
  assert.ok(seen[0].system.endsWith(`> ${getBuiltinPromptGroups().find(group => group.id === 'expression').prompt}`))
})

test('handleOptimizeRequest falls back to default model and uses accepted custom base with all scenes', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const noSessionCtx = { llm: ctx.llm, get(name) { if (name === 'agents') return { get() { return undefined } }; if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }; return undefined }, logger: ctx.logger }
  const response = await handleOptimizeRequest(noSessionCtx, plainConfig({ systemPrompt: '我的自定义基础规则', selectedGroupId: 'data' }), bodyRequest({ sessionId: 's1', text: '分析销量' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].provider, 'default-provider')
  assert.ok(seen[0].system.startsWith('我的自定义基础规则\n\n### 日常问答'))
  assert.deepEqual(payload.group, { id: 'data', label: '数据洞察' })
  assert.equal(seen[0].messages[0].content[0].text, '请优化以下提示词，请使用“数据洞察”场景：\n分析销量')
})

test('handleOptimizeRequest validates input without calling the model', async () => {
  let called = 0
  const ctx = { llm: { stream() { called += 1; throw new Error('must not run') } }, get() { return undefined } }
  const empty = await handleOptimizeRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '   ' }))
  assert.equal(empty.status, 400); assert.equal((await empty.json()).error.code, 'EMPTY_INPUT')
  const tooLong = await handleOptimizeRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: 'x'.repeat(20001) }))
  assert.equal(tooLong.status, 413); assert.equal((await tooLong.json()).error.code, 'INPUT_TOO_LONG')
  assert.equal(called, 0)
})

test('handleOptimizeRequest reports missing model, empty prompt and provider failures as JSON', async () => {
  const { ctx } = harness([])
  const noModelCtx = { llm: ctx.llm, get() { return undefined }, logger: ctx.logger }
  const noModel = await handleOptimizeRequest(noModelCtx, plainConfig(), bodyRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(noModel.status, 503); assert.equal((await noModel.json()).error.code, 'NO_MODEL')
  const emptyPrompt = await handleOptimizeRequest(ctx, plainConfig({ systemPrompt: '   ' }), bodyRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(emptyPrompt.status, 400); assert.equal((await emptyPrompt.json()).error.code, 'EMPTY_SYSTEM_PROMPT')
  const failing = harness([{ type: 'finish', reason: { kind: 'error', failure: { code: 'MISSING_CREDENTIAL', message: 'secret-ish raw detail' } } }])
  const failed = await handleOptimizeRequest(failing.ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '原文' }))
  assert.equal(failed.status, 502)
  const payload = await failed.json()
  assert.equal(payload.ok, false); assert.equal(payload.error.code, 'MISSING_CREDENTIAL')
  assert.equal(JSON.stringify(payload).includes('secret-ish'), false)
})

test('apply registers only POST optimize and GET health on the shared /api channel', () => {
  const routes = []
  const ctx = { fiber: {}, inject(names, callback) { if (names[0] === 'settings') { callback({ effect(fn) { fn() }, settings: { configure(policy, fiber) { assert.deepEqual(policy, { auto: false }); assert.equal(fiber, ctx.fiber) } } }); return } assert.deepEqual(names, ['connection']); callback({ effect(fn) { fn() }, connection: { fetch: { register(route) { routes.push(route); return () => {} } } } }) } }
  apply(ctx, plainConfig())
  assert.deepEqual(routes.map(route => [route.path, route.methods]), [['/api/dsh-prompt-optimizer/optimize', ['POST']], ['/api/dsh-prompt-optimizer/health', ['GET']]])
  assert.equal(routes[0].requestBody, 'buffered')
})

test('currentSystemPrompt upgrades untouched old defaults, preserves real custom standards, and rejects empty', () => {
  for (const legacy of [LEGACY_DEFAULT_SYSTEM_PROMPT_V5, LEGACY_DEFAULT_SYSTEM_PROMPT_V6, LEGACY_DEFAULT_SYSTEM_PROMPT_V7]) assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: legacy })), DEFAULT_SYSTEM_PROMPT)
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: '  我的自定义标准  ' })), '我的自定义标准')
  assert.throws(() => currentSystemPrompt(plainConfig({ systemPrompt: '  ' })), (error) => error.code === 'EMPTY_SYSTEM_PROMPT')
})

test('currentOptimizationProfile returns virtual smart or real concrete scene with the same composed capabilities', () => {
  const smart = currentOptimizationProfile(plainConfig({ selectedGroupId: 'smart' }), undefined)
  assert.equal(smart.smart, true); assert.deepEqual(smart.group, { id: 'smart', label: '智能优化' })
  const concrete = currentOptimizationProfile(plainConfig({ selectedGroupId: 'smart' }), 'product')
  assert.equal(concrete.smart, false); assert.equal(concrete.group.id, 'product')
  assert.equal(smart.systemPrompt, concrete.systemPrompt, 'all scenes are appended regardless of mode')
  assert.equal(smart.systemPrompt.includes('### 产品需求\n> 聚焦需求梳理'), true)
})
