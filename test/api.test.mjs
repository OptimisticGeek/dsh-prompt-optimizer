import test from 'node:test'
import assert from 'node:assert/strict'
import { requestOptimization } from '../src/client/api.js'

test('requestOptimization keeps ptask attribution metadata returned by the Host', async () => {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ url, options })
    return Response.json({
      ok: true,
      optimizedText: '请修复图片粘贴后的上传失败问题。',
      group: { id: 'dev', label: '代码实现' },
      ptask: { installed: true, used: true, tasks: [{ id: 'T-0197', title: '图片粘贴与上传', status: 'doing' }] },
    })
  }
  const result = await requestOptimization({ sessionId: 's1', text: '图片上传失败', groupId: 'smart' }, undefined, fetchImpl)
  assert.equal(result.optimizedText, '请修复图片粘贴后的上传失败问题。')
  assert.deepEqual(result.group, { id: 'dev', label: '代码实现' })
  assert.deepEqual(result.ptask, {
    installed: true, used: true,
    tasks: [{ id: 'T-0197', title: '图片粘贴与上传', status: 'doing' }],
  })
  assert.equal(calls[0].url, '/api/dsh-prompt-optimizer/optimize')
  assert.equal(calls[0].options.method, 'POST')
})

test('requestOptimization returns null ptask when the Host has no ptask metadata', async () => {
  const fetchImpl = async () => Response.json({ ok: true, optimizedText: '优化结果', group: { id: 'smart', label: '智能优化' } })
  const result = await requestOptimization({ sessionId: 's1', text: '原文', groupId: 'smart' }, undefined, fetchImpl)
  assert.equal(result.optimizedText, '优化结果')
  assert.equal(result.ptask, null)
})
