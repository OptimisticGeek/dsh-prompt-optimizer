import test from 'node:test'
import assert from 'node:assert/strict'
import { Config, apply, currentOptimizationProfile, currentSystemPrompt, handleOptimizeRequest } from '../index.js'
import { OPTIMIZATION_REASONING_EFFORT, publicError, publicMessageForCode, runOptimization, selectReasoningEffort } from '../src/host/optimizer.js'
import {
  DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SMART_PROMPT, SMART_GROUP_ID, buildOptimizationSystemPrompt, buildOptimizationUserPrompt,
  getBuiltinPromptGroups, parsePromptGroups, serializePromptGroups,
} from '../src/host/prompt-files.js'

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
    systemPrompt: '', optimizeBeforeSend: false,
    selectedGroupId: 'req', groupsJson: '', ...overrides,
  }
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { get: () => value }]))
}

test('Config exposes only the smart prompt, the auto-optimize switch, the scene selection and the scene catalogue', () => {
  const resolved = Config({})
  assert.equal(resolved.systemPrompt.get(), '', 'empty means the built-in default')
  assert.equal(resolved.optimizeBeforeSend.get(), false)
  assert.equal(resolved.selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(resolved.groupsJson.get(), '', 'empty means the built-in catalogue')
  assert.equal(Config({ selectedGroupId: SMART_GROUP_ID }).selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(Config({ selectedGroupId: 'dev' }).selectedGroupId.get(), 'dev')
  assert.deepEqual(Object.keys(Config.dict).sort(), ['groupsJson', 'optimizeBeforeSend', 'selectedGroupId', 'systemPrompt'])
  assert.deepEqual(parsePromptGroups(resolved.groupsJson.get()).map(group => group.label), ['需求拆解', 'UI/UE设计', '代码开发', '软件测试', '运维保障', '同事与领导沟通'])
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

test('runOptimization returns model text with only outer whitespace trimmed and makes no correction call', async () => {
  const raw = '  # 优化后的提示词\n\n**核心要求**：说明结果。\n\n'
  const seen = []
  const llm = { stream(options) { seen.push(options); return chunkStream(textTurn(raw)) } }
  const result = await runOptimization({ llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '客户说："先看看"，帮我回复' })
  assert.equal(seen.length, 1)
  assert.equal(result.optimizedText, raw.trim())
  assert.deepEqual(Object.keys(result), ['optimizedText'])
})

test('runOptimization collects visible text only and accepts block-end text', async () => {
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'reasoning' }, { type: 'reasoning-delta', index: 0, text: 'private reasoning' }, { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'private reasoning' } },
    { type: 'block-start', index: 1, blockType: 'text' }, { type: 'text-delta', index: 1, text: '# 标题\n\n- **重点**：' }, { type: 'block-end', index: 1, block: { type: 'text', text: '# 标题\n\n- **重点**：内容' } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }, { type: 'finish', reason: { kind: 'stop' } },
  ]
  const { ctx, seen } = harness(chunks)
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' })
  assert.equal(result.optimizedText, '# 标题\n\n- **重点**：内容')
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('原文'))
})

test('runOptimization classifies provider, truncation, unexpected and empty failures', async () => {
  const cases = [
    [[{ type: 'finish', reason: { kind: 'error', failure: { code: 'RATE_LIMIT', message: 'raw secret' } } }], 'OPTIMIZE_FAILED'],
    [[{ type: 'text-delta', index: 0, text: 'partial' }, { type: 'finish', reason: { kind: 'max-tokens' } }], 'OUTPUT_TRUNCATED'],
    [[{ type: 'finish', reason: { kind: 'tool-calls' } }], 'UNEXPECTED_OUTPUT'],
    [[{ type: 'finish', reason: { kind: 'stop' } }], 'EMPTY_RESPONSE'],
    [[{ type: 'text-delta', index: 0, text: '   ' }, { type: 'finish', reason: { kind: 'stop' } }], 'EMPTY_OPTIMIZED'],
  ]
  for (const [chunks, code] of cases) {
    const { ctx } = harness(chunks)
    await assert.rejects(() => runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' }), (error) => error.code === code)
  }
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

test('optimization selects high reasoning when supported and omits it for models without metadata', async () => {
  assert.equal(OPTIMIZATION_REASONING_EFFORT, 'high')
  const seen = []
  const llm = {
    async resolveModelInfo(provider, model) { return { provider, id: model, name: model, reasoning: { defaultEffort: 'off', efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } } },
    stream(options) { seen.push(options); return chunkStream(textTurn('优化结果')) },
  }
  const route = { provider: 'p', model: 'm' }
  assert.equal(await selectReasoningEffort({ llm, route }), 'high')
  await runOptimization({ llm, route, systemPrompt: '规则', text: '原文' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].reasoningEffort, 'high')
  const lowOnly = { async resolveModelInfo() { return { reasoning: { efforts: [{ id: 'off' }, { id: 'low' }] } } } }
  assert.equal(await selectReasoningEffort({ llm: lowOnly, route }), 'low')
  assert.equal(await selectReasoningEffort({ llm: { stream() {} }, route }), undefined)
  const failing = { async resolveModelInfo() { throw new Error('no metadata') }, stream() {} }
  assert.equal(await selectReasoningEffort({ llm: failing, route }), undefined)
})

test('handleOptimizeRequest with the saved smart scene sends one request with all scenes and the smart instruction', async () => {
  const { ctx, seen } = harness(textTurn('请给我一份**清晰**的需求说明。'))
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '帮我写客户管理导出需求' }))
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.deepEqual(payload, { ok: true, optimizedText: '请给我一份**清晰**的需求说明。', group: { id: 'smart', label: '智能场景' } })
  assert.equal(seen.length, 1, 'smart mode must never issue a second routing request')
  assert.equal(seen[0].provider, 'session-provider')
  assert.equal(seen[0].system, buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups: getBuiltinPromptGroups() }))
  assert.equal(seen[0].system.includes('禁止条件'), false)
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('帮我写客户管理导出需求'))
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n帮我写客户管理导出需求')
})

test('smart overrides a saved concrete scene and still uses one call', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'), { resolveReasoning: true })
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: 'ops' }), bodyRequest({ sessionId: 's1', text: '帮我分析销量', groupId: 'smart' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].reasoningEffort, 'high')
  assert.deepEqual(payload.group, { id: 'smart', label: '智能场景' })
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n帮我分析销量')
})

test('a concrete scene injects only its own scene profile, overrides the saved choice, and still uses one call', async () => {
  const groups = [
    { id: 'req', label: '需求拆解', description: '需求', prompt: '需求规则：写清目标与验收。' },
    { id: 'qa', label: '软件测试', description: '测试说明', prompt: '测试规则：写清依据、用例与验收。' },
    { id: 'dev', label: '代码开发', description: '开发说明', prompt: '开发规则：写清目标、约束与验收。' },
  ]
  const { ctx, seen } = harness(textTurn('优化结果'))
  const config = plainConfig({ selectedGroupId: SMART_GROUP_ID, groupsJson: serializePromptGroups(groups) })
  const response = await handleOptimizeRequest(ctx, config, bodyRequest({ sessionId: 's1', text: '这个接口报错了', groupId: 'dev' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.deepEqual(payload.group, { id: 'dev', label: '代码开发' })
  assert.equal(seen[0].system, buildOptimizationSystemPrompt({ smartPrompt: DEFAULT_SMART_PROMPT, groups, groupId: 'dev' }))
  assert.ok(seen[0].system.includes('## 支持场景\n\n### 代码开发\n\n触发条件：\n- 开发说明\n\n侧重点：\n\n开发规则：写清目标、约束与验收。'))
  assert.equal((seen[0].system.match(/^### /gm) || []).length, 1)
  assert.equal(seen[0].system.includes('### 需求拆解') || seen[0].system.includes('### 软件测试'), false)
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n这个接口报错了')
})

test('an unknown concrete id falls back to the first available scene and labels its instruction accordingly', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '原文', groupId: 'missing-group' }))
  const payload = await response.json()
  assert.deepEqual(payload.group, { id: 'req', label: '需求拆解' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].messages[0].content[0].text, '## 待优化原文\n\n原文')
  assert.equal((seen[0].system.match(/^### /gm) || []).length, 1)
  assert.equal(seen[0].system.split('### 需求拆解').length - 1, 1)
  assert.ok(seen[0].system.includes('### 需求拆解\n\n触发条件：\n'))
  assert.equal(seen[0].system.includes('### 代码开发'), false)
})

test('handleOptimizeRequest falls back to the default model and uses the saved custom smart prompt verbatim', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const noSessionCtx = { llm: ctx.llm, get(name) { if (name === 'agents') return { get() { return undefined } }; if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }; return undefined }, logger: ctx.logger }
  const response = await handleOptimizeRequest(noSessionCtx, plainConfig({ systemPrompt: '我的自定义智能规则', selectedGroupId: 'dev' }), bodyRequest({ sessionId: 's1', text: '写一份接口说明' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].provider, 'default-provider')
  assert.equal(seen[0].system.startsWith('我的自定义智能规则\n\n## 场景选择与融合'), true)
  assert.equal(seen[0].system.split('### 代码开发').length - 1, 1, 'the scene file declares its own title once under 支持场景')
  assert.deepEqual(payload.group, { id: 'dev', label: '代码开发' })
  assert.equal(seen[0].system.includes('### 需求拆解'), false)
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

test('apply registers only POST optimize on the shared /api channel', () => {
  const routes = []
  const ctx = { fiber: {}, inject(names, callback) { if (names[0] === 'settings') { callback({ effect(fn) { fn() }, settings: { configure(policy, fiber) { assert.deepEqual(policy, { auto: false }); assert.equal(fiber, ctx.fiber) } } }); return } assert.deepEqual(names, ['connection']); callback({ effect(fn) { fn() }, connection: { fetch: { register(route) { routes.push(route); return () => {} } } } }) } }
  apply(ctx, plainConfig())
  assert.deepEqual(routes.map(route => [route.path, route.methods]), [['/api/dsh-prompt-optimizer/optimize', ['POST']]])
  assert.equal(routes[0].requestBody, 'buffered')
})

test('currentSystemPrompt follows the built-in smart prompt for an empty setting and preserves custom text verbatim', () => {
  assert.equal(currentSystemPrompt(plainConfig()), DEFAULT_SMART_PROMPT)
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: DEFAULT_SMART_PROMPT })), DEFAULT_SMART_PROMPT)
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: '  我的自定义规则  ' })), '我的自定义规则')
  assert.throws(() => currentSystemPrompt(plainConfig({ systemPrompt: 'x'.repeat(20001) })), (error) => error.code === 'SYSTEM_PROMPT_TOO_LONG')
})

test('currentOptimizationProfile injects all scenes only for smart and only one scene for a concrete choice', () => {
  const smart = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID }), undefined)
  assert.equal(smart.smart, true); assert.deepEqual(smart.group, { id: 'smart', label: '智能场景' })
  const fallback = currentOptimizationProfile(plainConfig({ selectedGroupId: undefined }), undefined)
  assert.equal(fallback.smart, true, 'a missing saved selection falls back to smart')
  assert.equal(fallback.systemPrompt, smart.systemPrompt)
  const customSmart = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID, systemPrompt: '  我的通用规则  ' }), undefined)
  assert.ok(customSmart.systemPrompt.startsWith('我的通用规则\n\n## 场景选择与融合'))
  assert.equal(customSmart.smartPrompt, '我的通用规则')
  const requestedSmart = currentOptimizationProfile(plainConfig({ selectedGroupId: 'dev' }), SMART_GROUP_ID)
  assert.equal(requestedSmart.smart, true)
  const concrete = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID }), 'ui-ue')
  assert.equal(concrete.smart, false); assert.equal(concrete.group.id, 'ui-ue')
  assert.ok(concrete.systemPrompt.length < smart.systemPrompt.length)
  assert.equal((smart.systemPrompt.match(/^### /gm) || []).length, 6, 'each scene name is a ### heading under 支持场景')
  assert.equal((smart.systemPrompt.match(/^## /gm) || []).length, 10, 'eight shared headings + 场景选择与融合 + 支持场景')
  assert.equal((smart.systemPrompt.match(/^## 支持场景$/gm) || []).length, 1, 'smart nests every scene under one ## 支持场景 section')
  assert.equal(smart.systemPrompt.includes('\n> '), false, 'scene rules are plain policy paragraphs, not quotes')
  for (const group of getBuiltinPromptGroups()) {
    const [heading, ...rest] = group.prompt.split('\n')
    const body = rest.join('\n').trim()
    assert.equal(heading, '## ' + group.label)
    assert.ok(smart.systemPrompt.includes(`### ${group.label}\n\n触发条件：\n${group.triggers.map(line => '- ' + line).join('\n')}\n\n侧重点：\n\n${body}`), `smart mode must demote the authored heading to ###, then triggers and lens for ${group.label}`)
    assert.equal(smart.systemPrompt.split('\n### ' + group.label + '\n').length - 1, 1, `scene ### heading appears once for ${group.label}`)
    assert.equal(smart.systemPrompt.split('\n' + heading + '\n').length - 1, 0, `no second ## title for ${group.label}`)
  }
  assert.equal((concrete.systemPrompt.match(/^### /gm) || []).length, 1)
  assert.equal(concrete.systemPrompt.split('### UI/UE设计').length - 1, 1)
  assert.equal(concrete.systemPrompt.includes('## 支持场景'), true)
  assert.ok(concrete.systemPrompt.includes('### UI/UE设计\n\n触发条件：\n'))
  assert.equal(concrete.systemPrompt.includes('### 代码开发'), false)
  assert.equal(smart.systemPrompt.includes('禁止条件'), false)
  // The saved catalogue is used when it differs from the built-in one.
  const custom = currentOptimizationProfile(plainConfig({ groupsJson: DEFAULT_PROMPT_GROUPS_JSON, selectedGroupId: 'qa' }), undefined)
  assert.equal(custom.smart, false)
  assert.equal(custom.group.id, 'qa')
})
