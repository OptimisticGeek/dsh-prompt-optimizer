import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_HISTORY_CONFIG, HISTORY_CONFIG_LIMITS, copyHistoryConfig, parseHistoryConfig,
  serializeHistoryConfig, validateHistoryConfig,
} from '../src/shared/history-config.js'
import { buildConversationContext, truncateAgentMessage } from '../src/host/conversation-context.js'

test('history defaults are the previously confirmed rules plus the requested owner/employee labels', () => {
  assert.deepEqual(DEFAULT_HISTORY_CONFIG, {
    maxRounds: 2,
    agentTailChars: 300,
    relaxThresholdChars: 1000,
    relaxedAgentTailChars: 500,
    maxTotalChars: 1500,
    userLabel: '老板(用户)：',
    agentLabel: '员工(Agent)：',
    omissionMark: '…[前文已省略]',
  })
  assert.ok(Object.isFrozen(DEFAULT_HISTORY_CONFIG))
  assert.deepEqual(parseHistoryConfig(''), DEFAULT_HISTORY_CONFIG)
  assert.deepEqual(parseHistoryConfig('{broken json'), DEFAULT_HISTORY_CONFIG)
  assert.deepEqual(parseHistoryConfig('{"maxRounds":0}'), DEFAULT_HISTORY_CONFIG, 'invalid persisted values fall back to all defaults')
})

test('partial custom history settings merge with defaults; numeric strings from inputs normalize to integers and labels trim outer whitespace', () => {
  const checked = validateHistoryConfig({
    maxRounds: '3', agentTailChars: '120', relaxThresholdChars: '600', relaxedAgentTailChars: '240', maxTotalChars: '900',
    userLabel: '  老板： ', agentLabel: '助手：', omissionMark: '',
  })
  assert.equal(checked.ok, true)
  assert.deepEqual(checked.value, {
    maxRounds: 3, agentTailChars: 120, relaxThresholdChars: 600, relaxedAgentTailChars: 240, maxTotalChars: 900,
    userLabel: '老板：', agentLabel: '助手：', omissionMark: '',
  })
  assert.deepEqual(validateHistoryConfig({ maxRounds: 1 }).value.maxRounds, 1)
  assert.equal(validateHistoryConfig({ maxRounds: 1 }).value.maxTotalChars, 1500)
  const copy = copyHistoryConfig(checked.value)
  assert.deepEqual(copy, checked.value)
  assert.notEqual(copy, checked.value)
})

test('history validation rejects out-of-range, non-integer, inverted and empty required fields with field-specific messages', () => {
  const cases = [
    [{ maxRounds: '1.5' }, 'maxRounds'],
    [{ maxRounds: 0 }, 'maxRounds'],
    [{ maxRounds: HISTORY_CONFIG_LIMITS.maxRounds.max + 1 }, 'maxRounds'],
    [{ agentTailChars: 0 }, 'agentTailChars'],
    [{ relaxedAgentTailChars: 299 }, 'relaxedAgentTailChars'],
    [{ relaxedAgentTailChars: 1600 }, 'relaxedAgentTailChars'],
    [{ relaxThresholdChars: 1600 }, 'relaxThresholdChars'],
    [{ userLabel: '   ' }, 'userLabel'],
    [{ agentLabel: '' }, 'agentLabel'],
    [{ userLabel: '标'.repeat(HISTORY_CONFIG_LIMITS.userLabel.maxChars + 1) }, 'userLabel'],
    [{ omissionMark: '略'.repeat(HISTORY_CONFIG_LIMITS.omissionMark.maxChars + 1) }, 'omissionMark'],
  ]
  for (const [input, field] of cases) {
    const checked = validateHistoryConfig(input)
    assert.equal(checked.ok, false, JSON.stringify(input))
    assert.equal(typeof checked.errors[field], 'string', `${field} has a readable error`)
  }
})

test('serialization stores blank for defaults and JSON for custom settings', () => {
  assert.equal(serializeHistoryConfig(DEFAULT_HISTORY_CONFIG), '')
  const custom = { ...DEFAULT_HISTORY_CONFIG, maxRounds: 4, userLabel: '用户：', omissionMark: '' }
  const serialized = serializeHistoryConfig(custom)
  assert.deepEqual(parseHistoryConfig(serialized), custom)
  assert.throws(() => serializeHistoryConfig({ ...DEFAULT_HISTORY_CONFIG, maxRounds: 0 }), /最近轮数/)
})

test('rendering honors every configurable history parameter: rounds, labels, tail caps, relaxation, marker and total', () => {
  const custom = {
    maxRounds: 1,
    agentTailChars: 5,
    relaxThresholdChars: 0,
    relaxedAgentTailChars: 8,
    maxTotalChars: 100,
    userLabel: '老板：',
    agentLabel: '助手：',
    omissionMark: '[略]',
  }
  const context = buildConversationContext([
    { userText: '旧问题', agentText: '旧员工长回复内容' },
    { userText: '新问题', agentText: '一二三四五六七八九十' },
  ], custom)
  assert.equal(context, '老板：新问题\n助手：[略]\n六七八九十', 'maxRounds=1 keeps only newest; threshold 0 disables relaxation; custom labels/marker/tail apply')
  assert.equal(truncateAgentMessage('0123456789', 4, '[截]'), '[截]\n6789')
  assert.equal(truncateAgentMessage('0123456789', 4, ''), '6789', 'an empty marker keeps only the tail')
  assert.equal(truncateAgentMessage('01234', 5, '[截]'), '01234')
})

test('configured relaxation uses custom agent caps when below its own threshold and never exceeds the custom total', () => {
  const custom = {
    maxRounds: 2, agentTailChars: 5, relaxThresholdChars: 80, relaxedAgentTailChars: 8, maxTotalChars: 100,
    userLabel: 'U:', agentLabel: 'A:', omissionMark: '…',
  }
  const relaxed = buildConversationContext([{ userText: '问', agentText: '1234567890ABCD' }], custom)
  assert.equal(relaxed, 'U:问\nA:…\n7890ABCD', 'short rendered history below custom threshold uses the relaxed tail')
  const noRelax = buildConversationContext([
    { userText: '甲'.repeat(30), agentText: '旧'.repeat(20) },
    { userText: '乙'.repeat(30), agentText: '新'.repeat(20) },
  ], { ...custom, relaxThresholdChars: 0 })
  assert.ok(Array.from(noRelax).length <= custom.maxTotalChars)
  assert.ok(noRelax.endsWith('A:…\n' + '新'.repeat(5)))
})
