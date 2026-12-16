import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Config, apply, currentOptimizationProfile, currentSystemPrompt, handleOptimizeRequest } from '../index.js'
import { OPTIMIZATION_REASONING_EFFORT, publicMessageForCode, runOptimization, selectReasoningEffort } from '../src/host/optimizer.js'
import {
  DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SYSTEM_PROMPT, SMART_GROUP_ID, buildOptimizationSystemPrompt, buildOptimizationUserPrompt,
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
    systemPrompt: DEFAULT_SYSTEM_PROMPT, optimizeBeforeSend: false,
    selectedGroupId: 'req', groupsJson: DEFAULT_PROMPT_GROUPS_JSON, ...overrides,
  }
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { get: () => value }]))
}

test('Config exposes base prompt, auto-optimize default off, scene selection and groups only', () => {
  const resolved = Config({})
  assert.equal(resolved.systemPrompt.get(), DEFAULT_SYSTEM_PROMPT)
  assert.equal(resolved.optimizeBeforeSend.get(), false)
  assert.equal(resolved.selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(Config({ selectedGroupId: SMART_GROUP_ID }).selectedGroupId.get(), SMART_GROUP_ID, 'saving the smart scene is preserved exactly')
  assert.equal(Config({ selectedGroupId: 'dev' }).selectedGroupId.get(), 'dev')
  for (const removed of ['enhancementLevel', 'autoOptimize', 'autoSendOptimized', 'noticeDurationMs']) assert.equal(resolved[removed], undefined, `${removed} must be removed`)
  const storedGroups = JSON.parse(resolved.groupsJson.get())
  assert.ok(Array.isArray(storedGroups))
  assert.equal(storedGroups.length, 6)
  assert.deepEqual(parsePromptGroups(resolved.groupsJson.get()).map(group => group.label), ['需求拆解', 'UI/UE设计', '代码开发', '软件测试', '运维保障', '同事与领导沟通'])
  const enabled = Config({ optimizeBeforeSend: true, selectedGroupId: 'dev' })
  assert.equal(enabled.optimizeBeforeSend.get(), true)
  assert.equal(enabled.noticeDurationMs, undefined, 'notice duration is no longer part of plugin config')
  assert.equal(enabled.selectedGroupId.get(), 'dev')
})

test('one model call receives base plus scenes, appends quoted original input, and returns rewritten text directly', async () => {
  const { ctx, seen } = harness(textTurn('优化后的提示词正文'))
  const systemPrompt = buildOptimizationSystemPrompt({ basePrompt: '基础规则', groups: getBuiltinPromptGroups() })
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'session-provider', model: 'session-model' }, systemPrompt, text: '写个脚本', smart: false, sceneLabel: '代码开发' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].system, systemPrompt)
  assert.equal(seen[0].messages.length, 1)
  assert.equal(seen[0].messages[0].role, 'user')
  assert.deepEqual(seen[0].messages[0].content, [{ type: 'text', text: buildOptimizationUserPrompt('写个脚本', { smart: false, sceneLabel: '代码开发' }) }])
  assert.ok(seen[0].messages[0].content[0].text.endsWith('\n"写个脚本"'), 'input appends the user original inside straight double quotes')
  assert.equal(result.optimizedText, '优化后的提示词正文')
  assert.equal(result.appendedText, undefined, 'result is the rewritten prompt only, not original plus supplement')
  assert.equal(result.repairAttempted, undefined, 'no repair-call metadata exists')
  assert.equal(result.reasoningEffort, null)
  assert.equal(seen[0].temperature, 0)
})

test('runOptimization makes one call and returns model text trimmed without regex sanitizing or correction calls', async () => {
  const raw = '  # 优化后的提示词\n\n**核心要求**：说明结果。\n\n'
  const seen = []
  const llm = { stream(options) { seen.push(options); return chunkStream(textTurn(raw)) } }
  const result = await runOptimization({ llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '客户说："先看看"，帮我回复' })
  assert.equal(seen.length, 1, 'clarification phrases, Markdown and placeholders never trigger hidden repair logic')
  assert.equal(result.optimizedText, raw.trim(), 'only outer whitespace is trimmed; model output is returned directly')
  assert.equal(Object.hasOwn(result, 'repairAttempted'), false)
})

test('runOptimization collects visible text only, accepts block-end text, and returns it unchanged', async () => {
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'reasoning' }, { type: 'reasoning-delta', index: 0, text: 'private reasoning' }, { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'private reasoning' } },
    { type: 'block-start', index: 1, blockType: 'text' }, { type: 'text-delta', index: 1, text: '# 标题\n\n- **重点**：' }, { type: 'block-end', index: 1, block: { type: 'text', text: '# 标题\n\n- **重点**：内容' } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }, { type: 'finish', reason: { kind: 'stop' } },
  ]
  const { ctx, seen } = harness(chunks)
  const result = await runOptimization({ llm: ctx.llm, route: { provider: 'p', model: 'm' }, systemPrompt: '规则', text: '原文' })
  assert.equal(result.optimizedText, '# 标题\n\n- **重点**：内容')
  assert.equal(Object.hasOwn(result, 'appendedText'), false)
  assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 5 })
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('原文'))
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

test('additional official LLM failure codes map to friendly messages without raw detail', () => {
  const cases = {
    ABORTED: /取消/,
    ACCOUNT_TOKEN_INVALID: /认证/,
    UNKNOWN_MODEL: /模型/,
    MODEL_UNSUPPORTED: /模型/,
    INVALID_REQUEST: /请求/,
    INVALID_RESPONSE: /响应/,
    NO_CREDENTIAL_STORE: /凭据/,
    TOO_LARGE_FOR_CONTEXT: /上下文/,
    EXCEEDS_MODEL_CONTEXT: /上下文/,
    STRUCTURED_CONTEXT_OVERFLOW: /上下文/,
  }
  for (const [code, pattern] of Object.entries(cases)) {
    const message = publicMessageForCode(code, 'provider raw detail')
    assert.match(message, pattern, code)
    assert.equal(message.includes('provider raw detail'), false, code)
  }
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

test('handleOptimizeRequest with saved smart scene sends one model request with all scenes and smart instruction', async () => {
  const { ctx, seen } = harness(textTurn('请给我一份**清晰**的需求说明。'))
  const config = plainConfig({ selectedGroupId: SMART_GROUP_ID })
  const response = await handleOptimizeRequest(ctx, config, bodyRequest({ sessionId: 's1', text: '帮我写客户管理导出需求' }))
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.optimizedText, '请给我一份**清晰**的需求说明。')
  assert.equal('appendedText' in payload, false, 'API returns only the rewritten prompt')
  assert.equal(seen.length, 1, 'smart mode must never issue a second routing request')
  assert.equal(payload.model.provider, 'session-provider')
  assert.equal(payload.model.model, 'session-model')
  assert.deepEqual(payload.group, { id: 'smart', label: '智能场景' })
  assert.equal('level' in payload, false, 'enhancement level is removed')
  assert.deepEqual(payload.reasoning, { optimization: null })
  assert.equal(seen[0].provider, 'session-provider')
  assert.equal(seen[0].system, buildOptimizationSystemPrompt({ basePrompt: DEFAULT_SYSTEM_PROMPT, groups: getBuiltinPromptGroups() }))
  for (const group of getBuiltinPromptGroups()) assert.ok(seen[0].system.includes(`### ${group.label}\n触发条件：\n${group.triggers.map(line => '- ' + line).join('\n')}\n${group.prompt.split('\n').map(line => '> ' + line).join('\n')}`))
  assert.equal(seen[0].system.includes('禁止条件'), false)
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('帮我写客户管理导出需求'))
  assert.equal('tools' in seen[0], false)
})

test('smart is a direct instruction even when it overrides a saved concrete scene; only one call carries high reasoning', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'), { resolveReasoning: true })
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: 'ops' }), bodyRequest({ sessionId: 's1', text: '帮我分析销量', groupId: 'smart' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].reasoningEffort, 'high')
  assert.deepEqual(payload.reasoning, { optimization: 'high' })
  assert.deepEqual(payload.group, { id: 'smart', label: '智能场景' })
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('帮我分析销量'))
})

function attachPtaskFixture(ctx, root, { active = true } = {}) {
  const originalGet = ctx.get.bind(ctx)
  return {
    ...ctx,
    get(name) {
      if (name === 'pluginManager') {
        return { async listPlugins() { return active ? [{ moduleName: 'dsh-project-task', enabled: true, fiberPhase: 'active' }] : [] } }
      }
      if (name === 'workingDirectory') return { get: () => root }
      if (name === 'agents') {
        const original = originalGet('agents')
        return {
          get(id) {
            const agent = original?.get(id)
            return agent === undefined ? undefined : { ...agent, session: { header: { cwd: root } } }
          },
        }
      }
      return originalGet(name)
    },
  }
}

async function writePtaskBoard(root) {
  const tasks = [
    {
      id: 'T-2001', title: '图片粘贴与上传', status: 'doing', priority: 'P1', tags: ['EDITOR'],
      notes: '粘贴、拖拽上传，失败重试与占位图。验收：10MB 图片 3 秒内可预览。',
      context: {
        goal: '图文笔记占内容大头，图片链路必须先通。',
        progress: '上传链路打通，失败重试待补',
        decisions: [{ text: '客户端先压到 1600px 再上传，避免原图流量' }],
        openLoops: [{ text: '确认对象存储跨域配置' }],
      },
    },
    {
      id: 'T-2002', title: '手机号验证码登录', status: 'doing', priority: 'P1', tags: ['AUTH'],
      notes: '6 位验证码发送、校验、倒计时与失败提示。',
      context: { goal: '把登录从邮箱密码迁到短信验证码，降低找回成本。', progress: '短信通道联调完成，待补发送频率限制' },
    },
    {
      id: 'T-2003', title: '更新日志与帮助文档', status: 'done', priority: 'P4', tags: ['OPS'],
      notes: 'v1.0 更新日志、新手引导与常见问题。',
      context: { goal: '降低首批用户的学习成本与支持量。' },
      doneEvidence: '帮助入口覆盖 100%；截图 32 张复核',
    },
  ]
  await mkdir(path.join(root, 'docs', 'ptask'), { recursive: true })
  await writeFile(path.join(root, 'docs', 'ptask', 'tasks.json'), JSON.stringify({ version: 3, project: 'fixture', tasks }))
}

test('installed ptask adds relevant task context to the same single optimization call and reports used tasks', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-po-host-ptask-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writePtaskBoard(root)
  const base = harness(textTurn('优化后的图片上传需求'))
  const ctx = attachPtaskFixture(base.ctx, root)
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '帮我修复图片粘贴上传失败，重试没有反应的问题' }))
  const payload = await response.json()
  assert.equal(response.status, 200)
  assert.equal(payload.ok, true)
  assert.equal(base.seen.length, 1, 'ptask context is added without a second model call')
  assert.equal(payload.ptask.installed, true)
  assert.equal(payload.ptask.used, true)
  assert.deepEqual(payload.ptask.tasks.map(task => task.id), ['T-2001'])
  const expectedBase = buildOptimizationSystemPrompt({ basePrompt: DEFAULT_SYSTEM_PROMPT, groups: getBuiltinPromptGroups() })
  assert.ok(base.seen[0].system.startsWith(expectedBase + '\n\n## 当前项目 ptask 任务上下文'))
  assert.ok(base.seen[0].system.includes('### T-2001《图片粘贴与上传》'))
  assert.ok(base.seen[0].system.includes('客户端先压到 1600px 再上传，避免原图流量'))
  assert.ok(base.seen[0].system.includes('10MB 图片 3 秒内可预览'))
  assert.equal(base.seen[0].system.includes('T-2002'), false)
  assert.equal(base.seen[0].system.includes('更新日志与帮助文档'), false)
  assert.equal(base.seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('帮我修复图片粘贴上传失败，重试没有反应的问题'))
})

test('installed ptask without a relevant task sends no task section or task text and reports installed-but-unused', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-po-host-ptask-none-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writePtaskBoard(root)
  const base = harness(textTurn('优化后的周报需求'))
  const ctx = attachPtaskFixture(base.ctx, root)
  const response = await handleOptimizeRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '帮我写一份周报' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.deepEqual(payload.ptask, { installed: true, used: false, tasks: [] })
  assert.equal(base.seen[0].system, buildOptimizationSystemPrompt({ basePrompt: DEFAULT_SYSTEM_PROMPT, groups: getBuiltinPromptGroups(), groupId: 'req' }))
  assert.equal(base.seen[0].system.includes('ptask 任务上下文'), false)
})

test('a project board is ignored when ptask is not installed, and ptask metadata is then absent', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-po-host-no-ptask-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writePtaskBoard(root)
  const base = harness(textTurn('优化结果'))
  const ctx = attachPtaskFixture(base.ctx, root, { active: false })
  const response = await handleOptimizeRequest(ctx, plainConfig(), bodyRequest({ sessionId: 's1', text: '帮我修复图片粘贴上传失败' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal('ptask' in payload, false)
  assert.equal(base.seen[0].system, buildOptimizationSystemPrompt({ basePrompt: DEFAULT_SYSTEM_PROMPT, groups: getBuiltinPromptGroups(), groupId: 'req' }))
  assert.equal(base.seen[0].system.includes('T-2001'), false)
})

test('concrete scene sends only its own prompt, overrides the saved choice, and still uses one call', async () => {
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
  assert.equal(payload.reasoning.optimization, null)
  assert.equal(seen[0].system, `${DEFAULT_SYSTEM_PROMPT}\n\n## 场景侧重点\n\n### 代码开发\n> 开发规则：写清目标、约束与验收。`)
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('这个接口报错了', { smart: false, sceneLabel: '代码开发' }))
})

test('unknown concrete group falls back to the first available scene and labels its instruction accordingly', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const response = await handleOptimizeRequest(ctx, plainConfig({ selectedGroupId: SMART_GROUP_ID }), bodyRequest({ sessionId: 's1', text: '原文', groupId: 'missing-group' }))
  const payload = await response.json()
  assert.deepEqual(payload.group, { id: 'req', label: '需求拆解' })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('原文', { smart: false, sceneLabel: '需求拆解' }))
  assert.ok(seen[0].system.endsWith(getBuiltinPromptGroups()[0].prompt.split('\n').map(line => '> ' + line).join('\n')))
  assert.equal((seen[0].system.match(/^### /gm) || []).length, 1)
})

test('handleOptimizeRequest falls back to default model, migrates a legacy selected id, and sends only that scene', async () => {
  const { ctx, seen } = harness(textTurn('优化结果'))
  const noSessionCtx = { llm: ctx.llm, get(name) { if (name === 'agents') return { get() { return undefined } }; if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'default-provider', model: 'default-model' }) }; return undefined }, logger: ctx.logger }
  const response = await handleOptimizeRequest(noSessionCtx, plainConfig({ systemPrompt: '我的自定义基础规则', selectedGroupId: 'product' }), bodyRequest({ sessionId: 's1', text: '写一份需求文档' }))
  const payload = await response.json()
  assert.equal(payload.ok, true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].provider, 'default-provider')
  assert.ok(seen[0].system.startsWith('我的自定义基础规则\n\n## 场景侧重点\n\n### 需求拆解\n> ## 需求拆解\n> 原文只提出一个想法或方向时'))
  assert.deepEqual(payload.group, { id: 'req', label: '需求拆解' })
  assert.equal(seen[0].messages[0].content[0].text, buildOptimizationUserPrompt('写一份需求文档', { smart: false, sceneLabel: '需求拆解' }))
  assert.equal(seen[0].system.includes('### 代码开发'), false)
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

test('currentSystemPrompt uses the current default, preserves external custom standards verbatim, and rejects empty', () => {
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: DEFAULT_SYSTEM_PROMPT })), DEFAULT_SYSTEM_PROMPT)
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: '  我的自定义标准  ' })), '我的自定义标准')
  assert.equal(currentSystemPrompt(plainConfig({ systemPrompt: '一个不再改写的旧自定义标准' })), '一个不再改写的旧自定义标准')
  assert.throws(() => currentSystemPrompt(plainConfig({ systemPrompt: '  ' })), (error) => error.code === 'EMPTY_SYSTEM_PROMPT')
})

test('currentOptimizationProfile injects all scenes only for smart and only one scene for a concrete choice', () => {
  const smart = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID }), undefined)
  assert.equal(smart.smart, true); assert.deepEqual(smart.group, { id: 'smart', label: '智能场景' })
  const fallback = currentOptimizationProfile(plainConfig({ selectedGroupId: undefined }), undefined)
  assert.equal(fallback.smart, true, 'missing saved selection falls back to the existing default smart scene')
  assert.deepEqual(fallback.group, { id: 'smart', label: '智能场景' })
  assert.equal(fallback.systemPrompt, smart.systemPrompt)
  const customSmart = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID, systemPrompt: '  我的通用规则  ' }), undefined)
  assert.ok(customSmart.systemPrompt.startsWith('我的通用规则\n\n## 场景侧重点'))
  const requestedSmart = currentOptimizationProfile(plainConfig({ selectedGroupId: 'dev' }), SMART_GROUP_ID)
  assert.equal(requestedSmart.smart, true); assert.deepEqual(requestedSmart.group, { id: 'smart', label: '智能场景' })
  const concrete = currentOptimizationProfile(plainConfig({ selectedGroupId: SMART_GROUP_ID }), 'ui-ue')
  assert.equal(concrete.smart, false); assert.equal(concrete.group.id, 'ui-ue')
  assert.notEqual(smart.systemPrompt, concrete.systemPrompt)
  assert.ok(concrete.systemPrompt.length < smart.systemPrompt.length)
  assert.equal((smart.systemPrompt.match(/^### /gm) || []).length, 6)
  for (const group of getBuiltinPromptGroups()) {
    assert.ok(smart.systemPrompt.includes(`触发条件：\n- ${group.triggers[0]}`), `smart mode must carry triggers for ${group.label}`)
    assert.ok(smart.systemPrompt.includes(`触发条件：\n${group.triggers.map(line => '- ' + line).join('\n')}\n${group.prompt.split('\n').map(line => '> ' + line).join('\n')}`), `smart mode must carry triggers and lens for ${group.label}`)
    assert.equal('exclusions' in group, false)
  }
  assert.equal((concrete.systemPrompt.match(/^### /gm) || []).length, 1)
  assert.ok(concrete.systemPrompt.includes('### UI/UE设计\n> ## UI/UE设计\n> 原文只有目标或'))
  assert.equal(concrete.systemPrompt.includes('触发条件：'), false)
  assert.equal(smart.systemPrompt.includes('禁止条件'), false)
  assert.equal(concrete.systemPrompt.includes('适用：' + concrete.group.description), false)
  assert.equal(concrete.systemPrompt.includes('### 代码开发'), false)
})
