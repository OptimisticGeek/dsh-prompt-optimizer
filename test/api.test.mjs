import test from 'node:test'
import assert from 'node:assert/strict'
import { PromptOptimizerClientError, createSSEParser, requestOptimization, requestOptimizationStream } from '../src/client/api.js'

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
  await requestOptimization({ sessionId: 's1', text: '图片上传失败', groupId: 'smart', mode: 'send' }, undefined, fetchImpl)
  assert.deepEqual(JSON.parse(calls[1].options.body), { sessionId: 's1', text: '图片上传失败', groupId: 'smart', mode: 'send' })
  await requestOptimization({ sessionId: 's1', text: '兼容旧调用', groupId: 'smart', mode: 'auto' }, undefined, fetchImpl)
  assert.deepEqual(JSON.parse(calls[2].options.body), { sessionId: 's1', text: '兼容旧调用', groupId: 'smart', mode: 'send' }, 'legacy auto wire mode maps to explicit send')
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

const encoder = new TextEncoder()
const sse = (event, data) => encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
const sseResponse = stream => new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache' } })

test('incremental SSE parser tolerates arbitrary chunk splits, CRLF, comments and multi-line JSON data', () => {
  const events = []
  const parser = createSSEParser((event, data) => events.push([event, data]))
  const bytes = encoder.encode(': heartbeat\r\n\r\nevent: delta\r\ndata: {"text":"第一"}\r\n\r\nevent: done\ndata: {"ok":true,\ndata: "optimizedText":"最终"}\n\n')
  // Split into tiny chunks, including between every CR and LF and inside UTF-8 characters.
  const decoder = new TextDecoder()
  for (let i = 0; i < bytes.length; i += 3) parser.feed(decoder.decode(bytes.slice(i, i + 3), { stream: true }))
  parser.feed(decoder.decode())
  parser.end()
  assert.deepEqual(events, [['delta', { text: '第一' }], ['done', { ok: true, optimizedText: '最终' }]])
})

test('requestOptimizationStream POSTs the SSE route, forwards ordered visible previews and resolves only validated done', async () => {
  const calls = []
  const previews = []
  const fetchImpl = async (url, options) => {
    calls.push({ url, options })
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(': ready\n\n'))
        controller.enqueue(sse('delta', { text: '请先' }))
        controller.enqueue(sse('delta', { text: '请先复现问题，' }))
        controller.enqueue(sse('delta', { text: '请先复现问题，再修复。' }))
        controller.enqueue(sse('done', { ok: true, optimizedText: '请先复现问题，再修复。', group: { id: 'dev', label: '代码开发' } }))
        controller.close()
      },
    })
    return sseResponse(stream)
  }
  const result = await requestOptimizationStream({ sessionId: 's1', text: '报错了', groupId: 'dev', mode: 'send' }, { onPreview: text => previews.push(text) }, undefined, fetchImpl)
  assert.deepEqual(result, { optimizedText: '请先复现问题，再修复。', group: { id: 'dev', label: '代码开发' } })
  assert.deepEqual(previews, ['请先', '请先复现问题，', '请先复现问题，再修复。'])
  assert.equal(calls[0].url, '/api/dsh-prompt-optimizer/optimize/stream')
  assert.equal(calls[0].options.method, 'POST')
  assert.equal(calls[0].options.headers.accept, 'text/event-stream')
  assert.deepEqual(JSON.parse(calls[0].options.body), { sessionId: 's1', text: '报错了', groupId: 'dev', mode: 'send' })
})

test('SSE error event rejects with Host code/message after earlier previews; missing final is never success', async () => {
  const previews = []
  const failed = async () => sseResponse(new ReadableStream({
    start(controller) {
      controller.enqueue(sse('delta', { text: '半成品' }))
      controller.enqueue(sse('error', { ok: false, error: { code: 'TIMEOUT', message: '模型响应超时，原始文本未改动，请稍后重试。' } }))
      controller.close()
    },
  }))
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, { onPreview: text => previews.push(text) }, undefined, failed), (error) => {
    assert.ok(error instanceof PromptOptimizerClientError)
    assert.equal(error.code, 'TIMEOUT')
    assert.match(error.message, /超时/)
    return true
  })
  assert.deepEqual(previews, ['半成品'])
  const truncated = async () => sseResponse(new ReadableStream({
    start(controller) { controller.enqueue(sse('delta', { text: '未完成' })); controller.close() },
  }))
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {}, undefined, truncated), error => error.code === 'EMPTY_RESPONSE')
  const invalidFinal = async () => sseResponse(new ReadableStream({
    start(controller) { controller.enqueue(sse('done', { ok: true, optimizedText: '   ' })); controller.close() },
  }))
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {}, undefined, invalidFinal), error => error.code === 'EMPTY_RESPONSE')
})

test('stream transport failures are safe errors; JSON Host errors and non-SSE/404 responses stay distinguishable', async () => {
  const interrupted = async () => sseResponse(new ReadableStream({
    start(controller) {
      controller.enqueue(sse('delta', { text: '片段' }))
      controller.error(new Error('socket reset'))
    },
  }))
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {}, undefined, interrupted), error => error instanceof PromptOptimizerClientError && error.code === 'STREAM_INTERRUPTED' && error.status === 502)
  const hostFailure = async () => Response.json({ ok: false, error: { code: 'INPUT_TOO_LONG', message: '输入内容过长。' } }, { status: 413 })
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {}, undefined, hostFailure), error => error.code === 'INPUT_TOO_LONG' && error.status === 413)
  const oldHost = async () => Response.json({ ok: true, optimizedText: '非流式旧路由' })
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {}, undefined, oldHost), error => error.code === 'STREAM_UNAVAILABLE')
  const missing = async () => new Response('not found', { status: 404 })
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {}, undefined, missing), error => error.code === 'STREAM_UNAVAILABLE')
  const offline = async () => { throw new TypeError('down') }
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {}, undefined, offline), error => error.code === 'NETWORK')
})

test('aborting during an SSE preview cancels the reader, rejects AbortError, and cannot resolve with late done', async () => {
  const controller = new AbortController()
  let readerCancelled = false
  let previewCount = 0
  const fetchImpl = async (url, options) => {
    options.signal.addEventListener('abort', () => { try { /* real fetch also aborts its stream */ } catch {} }, { once: true })
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(sse('delta', { text: '第一段' }))
        c.enqueue(sse('delta', { text: '第二段' }))
        c.enqueue(sse('done', { ok: true, optimizedText: '最终' }))
      },
      cancel() { readerCancelled = true },
    })
    return sseResponse(stream)
  }
  await assert.rejects(() => requestOptimizationStream({ sessionId: 's1', text: '原文', groupId: 'smart' }, {
    onPreview(text) {
      previewCount += 1
      assert.equal(text, '第一段')
      controller.abort()
    },
  }, controller.signal, fetchImpl), error => error.name === 'AbortError')
  assert.equal(previewCount, 1)
  assert.equal(readerCancelled, true)
})
