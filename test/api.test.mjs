import test from 'node:test'
import assert from 'node:assert/strict'
import { PromptOptimizerClientError, requestOptimization } from '../src/client/api.js'

test('requestOptimization posts the draft and returns only the rewritten text and its scene', async () => {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ url, options })
    return Response.json({ ok: true, optimizedText: '请修复图片粘贴后的上传失败问题。', group: { id: 'dev', label: '代码开发' } })
  }
  const result = await requestOptimization({ sessionId: 's1', text: '图片上传失败', groupId: 'smart' }, undefined, fetchImpl)
  assert.deepEqual(result, { optimizedText: '请修复图片粘贴后的上传失败问题。', group: { id: 'dev', label: '代码开发' } })
  assert.equal(calls[0].url, '/api/dsh-prompt-optimizer/optimize')
  assert.equal(calls[0].options.method, 'POST')
  assert.deepEqual(JSON.parse(calls[0].options.body), { sessionId: 's1', text: '图片上传失败', groupId: 'smart', mode: 'manual' })
  await requestOptimization({ sessionId: 's1', text: '图片上传失败', groupId: 'smart', mode: 'auto' }, undefined, fetchImpl)
  assert.deepEqual(JSON.parse(calls[1].options.body), { sessionId: 's1', text: '图片上传失败', groupId: 'smart', mode: 'auto' })
})

test('requestOptimization tolerates a missing scene and never returns extra Host fields', async () => {
  const fetchImpl = async () => Response.json({ ok: true, optimizedText: '优化结果', usage: { inputTokens: 1 }, durationMs: 12 })
  const result = await requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, undefined, fetchImpl)
  assert.deepEqual(result, { optimizedText: '优化结果', group: null })
})

test('requestOptimization turns Host failures into safe client errors', async () => {
  const failing = async () => Response.json({ ok: false, error: { code: 'TIMEOUT', message: '模型响应超时，原始文本未改动，请稍后重试。' } }, { status: 504 })
  await assert.rejects(() => requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, undefined, failing), (error) => {
    assert.ok(error instanceof PromptOptimizerClientError)
    assert.equal(error.code, 'TIMEOUT')
    assert.equal(error.status, 504)
    return true
  })
  const missingRoute = async () => new Response('not found', { status: 404 })
  await assert.rejects(() => requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, undefined, missingRoute), (error) => error.code === 'ROUTE_UNAVAILABLE')
  const empty = async () => Response.json({ ok: true, optimizedText: '   ' })
  await assert.rejects(() => requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, undefined, empty), (error) => error.code === 'EMPTY_RESPONSE')
  const offline = async () => { throw new TypeError('network down') }
  await assert.rejects(() => requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, undefined, offline), (error) => error.code === 'NETWORK')
  await assert.rejects(() => requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, undefined, undefined), (error) => error.code === 'NETWORK')
})

test('requestOptimization lets an abort propagate instead of reporting a network failure', async () => {
  const controller = new AbortController()
  const fetchImpl = async () => { const error = new Error('aborted'); error.name = 'AbortError'; throw error }
  controller.abort()
  await assert.rejects(() => requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, controller.signal, fetchImpl), (error) => error.name === 'AbortError')
})
