import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CONTEXT_AGENT_LABEL, CONTEXT_TRUNCATION_MARK, CONTEXT_USER_LABEL,
  MAX_AGENT_MESSAGE_CHARS, MAX_CONTEXT_CHARS, MAX_CONTEXT_ROUNDS, MAX_RELAXED_AGENT_MESSAGE_CHARS, RELAXED_AGENT_THRESHOLD_CHARS,
  HISTORY_EVENT_TAIL_WINDOW, buildConversationContext, extractConversationRounds, readConversationContext, readSessionEvents,
  truncateAgentMessage, visibleMessageText,
} from '../src/host/conversation-context.js'
import { CONVERSATION_CONTEXT_HEADING, INPUT_SECTION_HEADING, buildOptimizationUserPrompt, templates as TEMPLATES } from '../src/host/prompt-files.js'

const user = (text, source = 'user') => ({
  type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text }], source: { kind: source } },
})
const assistant = (turn, content, extra = {}) => ({
  type: 'assistant/message', surfaceOp: 'append', data: { turn, step: 1, message: { role: 'assistant', content }, ...extra },
})
const start = turn => ({ type: 'turn/start', data: { turn } })
const end = (turn, kind = 'completed') => ({ type: 'turn/end', data: { turn, reason: { kind } } })
const text = value => ({ type: 'text', text: value })
const reasoning = value => ({ type: 'reasoning', text: value })
const toolCall = { type: 'tool-call', id: 'call-1', name: 'read', arguments: '{"path":"secret"}' }

test('visibleMessageText reads only original visible text blocks', () => {
  assert.equal(visibleMessageText({
    content: [reasoning('private thought'), toolCall, text('第一段'), { type: 'image' }, text('第二段')],
  }), '第一段第二段')
  assert.equal(visibleMessageText([reasoning('only thought'), toolCall]), '')
  assert.equal(visibleMessageText(undefined), '')
})

test('extractConversationRounds keeps completed direct human turns and the final visible agent reply', () => {
  const events = [
    start(1), user('请写登录 PRD', 'runtime-context'), user('请写登录 PRD'),
    assistant(1, [reasoning('hidden'), text('我先查一下资料'), toolCall]),
    { type: 'tool/result', surfaceOp: 'append', data: {} },
    assistant(1, [text('最终 PRD 正文')]),
    end(1),
    start(2), user('补充异常流程'), assistant(2, [reasoning('only thinking')]), assistant(2, [text('已补充完整')]), end(2),
    start(3), user('这条被取消了'), assistant(3, [text('半截回复')]), end(3, 'aborted'),
    start(4), user('这条还没结束'), assistant(4, [text('未完成')]),
  ]
  assert.deepEqual(extractConversationRounds(events), [
    { userText: '请写登录 PRD', agentText: '最终 PRD 正文' },
    { userText: '补充异常流程', agentText: '已补充完整' },
  ])
})

test('extractConversationRounds keeps the original visible transcript, ignores replacement records, and skips rounds without both visible sides', () => {
  const events = [
    start(1), user('用户原先发送的消息'), assistant(1, [text('agent 原先的最终回复')]), end(1),
    { ...user('替换后的用户消息'), surfaceOp: { op: 'replace', startSeq: 1, endSeq: 2 } },
    { ...assistant(1, [text('替换后的回复')]), surfaceOp: { op: 'replace', startSeq: 1, endSeq: 2 } },
    start(2), user('只有用户消息'), assistant(2, [reasoning('only reasoning'), toolCall]), end(2),
    start(3), user('注入内容不算用户消息', 'runtime-context'), assistant(3, [text('这条回复没有对应的真人用户消息')]), end(3),
    start(4), user('只有中间进度正文'), assistant(4, [text('我先查一下'), toolCall]), assistant(4, [reasoning('没有最终正文')]), end(4),
  ]
  assert.deepEqual(extractConversationRounds(events), [
    { userText: '用户原先发送的消息', agentText: 'agent 原先的最终回复' },
  ])
})

test('every agent reply keeps at most the last 300 body characters, counting code points without splitting emoji', () => {
  assert.equal(MAX_AGENT_MESSAGE_CHARS, 300)
  const exact = '开头' + '😀'.repeat(298)
  assert.equal(Array.from(exact).length, 300)
  assert.equal(truncateAgentMessage(exact), exact)
  const long = '应省略的前文' + '中'.repeat(299) + '尾'
  const truncated = truncateAgentMessage(long)
  assert.equal(truncated, CONTEXT_TRUNCATION_MARK + '\n' + '中'.repeat(299) + '尾')
  assert.equal(Array.from(truncated.slice(CONTEXT_TRUNCATION_MARK.length + 1)).length, 300)
})

test('conversation rendering takes at most two newest rounds, renders them oldest to newest, and caps the newest agent too', () => {
  assert.equal(MAX_CONTEXT_ROUNDS, 2)
  const longAgent = '旧开头' + '新'.repeat(300)
  const context = buildConversationContext([
    { userText: '第一轮用户', agentText: '第一轮回复' },
    { userText: '第二轮用户', agentText: longAgent },
    { userText: '第三轮用户', agentText: '第三轮完整回复' },
  ])
  assert.equal(context, [
    `${CONTEXT_USER_LABEL}第二轮用户`,
    `${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}`,
    '新'.repeat(300),
    `${CONTEXT_USER_LABEL}第三轮用户`,
    `${CONTEXT_AGENT_LABEL}第三轮完整回复`,
  ].join('\n'))
  assert.equal(context.includes('第一轮用户'), false)
})

test('when the normal two-round transcript is under 1000 characters, only the newest agent reply is automatically relaxed to retain up to 500 trailing characters', () => {
  assert.equal(RELAXED_AGENT_THRESHOLD_CHARS, 1000)
  assert.equal(MAX_RELAXED_AGENT_MESSAGE_CHARS, 500)
  const context = buildConversationContext([
    { userText: '短一', agentText: '乙'.repeat(400) },
    { userText: '短二', agentText: '甲'.repeat(400) },
  ])
  assert.equal(context, [
    `${CONTEXT_USER_LABEL}短一`,
    `${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}`,
    '乙'.repeat(300),
    `${CONTEXT_USER_LABEL}短二`,
    `${CONTEXT_AGENT_LABEL}${'甲'.repeat(400)}`,
  ].join('\n'))
  assert.equal(Array.from(context).length, Array.from([
    `${CONTEXT_USER_LABEL}短一`, `${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}`, '乙'.repeat(300),
    `${CONTEXT_USER_LABEL}短二`, `${CONTEXT_AGENT_LABEL}${'甲'.repeat(400)}`,
  ].join('\n')).length)
})

test('relaxation restores a newest agent reply of 301–310 characters in full even when dropping the omission marker makes it shorter than the default rendering', () => {
  for (const length of [301, 308, 309, 310]) {
    const original = '正'.repeat(length)
    const context = buildConversationContext([{ userText: '短', agentText: original }])
    assert.equal(context, `${CONTEXT_USER_LABEL}短\n${CONTEXT_AGENT_LABEL}${original}`, `length ${length}`)
    assert.equal(context.includes(CONTEXT_TRUNCATION_MARK), false)
  }
})

test('the relaxed newest agent is still truncated to its last 500 characters and the 1500 total stays a hard ceiling', () => {
  const context = buildConversationContext([
    { userText: '第一轮', agentText: '旧回复' },
    { userText: '第二轮', agentText: '丢'.repeat(80) + '留'.repeat(500) },
  ])
  assert.ok(Array.from(context).length < 1500)
  assert.equal(context.includes('丢'), false)
  assert.ok(context.endsWith(`${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}\n${'留'.repeat(500)}`))
})

test('relaxation is automatic only below 1000 rendered characters: 999 expands the newest agent, 1000 keeps both at 300', () => {
  const older = agentText => ({ userText: '旧'.repeat(172), agentText })
  const below = buildConversationContext([older('乙'.repeat(400)), { userText: '新'.repeat(172), agentText: '甲'.repeat(400) }])
  const atLimit = buildConversationContext([older('乙'.repeat(400)), { userText: '新'.repeat(173), agentText: '甲'.repeat(400) }])
  const olderFull = Array.from(`${CONTEXT_USER_LABEL}${'旧'.repeat(172)}\n${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}\n${'乙'.repeat(300)}`).length
  const newestCapped = Array.from(`${CONTEXT_USER_LABEL}${'新'.repeat(173)}\n${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}\n${'甲'.repeat(300)}`).length
  const newestCappedBelow = Array.from(`${CONTEXT_USER_LABEL}${'新'.repeat(172)}\n${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}\n${'甲'.repeat(300)}`).length
  assert.equal(olderFull + 1 + newestCapped, 1000, 'the at-limit rendering is exactly 1000 characters')
  assert.equal(olderFull + 1 + newestCappedBelow, 999, 'one fewer user character makes the normal rendering 999')
  assert.equal(Array.from(below).length, 1090)
  assert.ok(below.endsWith(`${CONTEXT_AGENT_LABEL}${'甲'.repeat(400)}`), '999 characters under normal caps triggers the up-to-500 newest-agent allowance')
  assert.equal(Array.from(atLimit).length, 1000)
  assert.ok(atLimit.endsWith(`${CONTEXT_AGENT_LABEL}${CONTEXT_TRUNCATION_MARK}\n${'甲'.repeat(300)}`), '1000 characters is not under the threshold and the normal 300 cap remains')
})

test('1500-character total is counted on rendered history including labels, newlines and omission mark; whole older rounds are omitted', () => {
  assert.equal(MAX_CONTEXT_CHARS, 1500)
  const newestUser = '新'.repeat(700)
  const newestAgent = '末'.repeat(300)
  const olderUser = '旧'.repeat(500)
  const context = buildConversationContext([
    { userText: olderUser, agentText: '早'.repeat(300) },
    { userText: newestUser, agentText: newestAgent },
  ])
  assert.ok(Array.from(context).length <= 1500)
  assert.ok(context.startsWith(CONTEXT_USER_LABEL + newestUser))
  assert.ok(context.endsWith(CONTEXT_AGENT_LABEL + newestAgent))
  assert.equal(context.includes(olderUser), false, 'an older round that cannot fit is omitted whole')

  const withMark = buildConversationContext([{ userText: '短', agentText: '头' + '甲'.repeat(501) }])
  assert.ok(Array.from(withMark).length <= 1500)
  assert.ok(withMark.includes(CONTEXT_TRUNCATION_MARK))
  assert.ok(withMark.endsWith('甲'.repeat(500)), 'a short transcript relaxes the newest agent cap to its last 500 characters, not unlimited')

  const oversized = '长'.repeat(1300)
  assert.equal(buildConversationContext([{ userText: oversized, agentText: '回复'.repeat(100) }]), '',
    'an unsplittable newest user message is not silently truncated and the total limit still holds')
})

test('readConversationContext reads the live agent session without invoking a model and degrades safely when unavailable', async () => {
  const events = [start(1), user('历史问题'), assistant(1, [text('历史最终回复')]), end(1)]
  const reads = []
  const ctx = {
    get(name) {
      if (name !== 'agents') return undefined
      return { get(id) { reads.push(id); return id === 's1' ? { session: { snapshotEvents: () => events } } : undefined } }
    },
  }
  const historyOnly = `${CONTEXT_USER_LABEL}历史问题\n${CONTEXT_AGENT_LABEL}历史最终回复`
  assert.equal(CONTEXT_USER_LABEL, '老板(用户)：')
  assert.equal(CONTEXT_AGENT_LABEL, '员工(Agent)：')
  assert.equal(await readConversationContext(ctx, 's1'), historyOnly)
  assert.deepEqual(reads, ['s1'])
  assert.equal(await readConversationContext(ctx, 'other'), '')
  assert.equal(await readConversationContext({
    get(name) { return name === 'agents' ? { get() { throw new Error('gone') } } : undefined },
  }, 's1'), '')
  assert.equal(await readConversationContext({ get(name) { return name === 'sessions' ? { get: () => ({ snapshotEvents: () => events }) } : undefined } }, 's1'), historyOnly)
})

test('readSessionEvents prefers the async readEvents API and bounds long logs to the trailing window', async () => {
  const total = HISTORY_EVENT_TAIL_WINDOW + 50
  const events = Array.from({ length: total }, (_, index) => ({ seq: index }))
  const ranges = []
  const longSession = { seq: total, readEvents: async (fromSeq) => { ranges.push(fromSeq); return events.slice(fromSeq ?? 0) } }
  const ctxFor = session => ({ get(name) { return name === 'agents' ? { get: () => ({ session }) } : undefined } })
  const bounded = await readSessionEvents(ctxFor(longSession), 's1')
  assert.deepEqual(ranges, [total - HISTORY_EVENT_TAIL_WINDOW])
  assert.equal(bounded.length, HISTORY_EVENT_TAIL_WINDOW)

  const shortRanges = []
  const shortSession = { seq: 4, readEvents: async (fromSeq) => { shortRanges.push(fromSeq); return events.slice(0, 4) } }
  assert.equal((await readSessionEvents(ctxFor(shortSession), 's1')).length, 4)
  assert.deepEqual(shortRanges, [undefined], 'short logs read the full range')

  const legacy = { snapshotEvents: () => events.slice(0, 2) }
  assert.equal((await readSessionEvents(ctxFor(legacy), 's1')).length, 2, 'hosts without readEvents keep the legacy synchronous surface')
  assert.deepEqual(await readSessionEvents({ get() { throw new Error('nope') } }, 's1'), [])
})

test('{{history}} carries only prior rounds and {{input}} is injected separately under 待优化原文, never inside history', () => {
  const draft = '再具体一点，把异常也补上'
  const history = '老板(用户)：写登录 PRD\n员工(Agent)：请确认范围'
  const prompt = buildOptimizationUserPrompt(draft, { conversationContext: history })
  assert.equal(prompt, `## 最近会话\n\n${history}\n\n${INPUT_SECTION_HEADING}\n\n${draft}`)
  assert.ok(prompt.startsWith(`${CONVERSATION_CONTEXT_HEADING}\n\n${history}\n\n${INPUT_SECTION_HEADING}\n\n`))
  assert.equal(prompt.split(draft).length - 1, 1, 'the current draft appears only in the separate input section')
  assert.equal(prompt.split(CONVERSATION_CONTEXT_HEADING).length - 1, 1)
  assert.equal(prompt.slice(prompt.indexOf(CONVERSATION_CONTEXT_HEADING), prompt.indexOf(INPUT_SECTION_HEADING)).includes(draft), false)
  assert.equal(buildOptimizationUserPrompt(draft, { conversationContext: '   ' }), `${INPUT_SECTION_HEADING}\n\n${draft}`)
  assert.equal(buildOptimizationUserPrompt(draft), `${INPUT_SECTION_HEADING}\n\n${draft}`)
})

test('{{history}} and {{input}} are single-pass variables: literal placeholders in either value stay untouched', () => {
  const draft = '保留字面 {{history}} 和 {{input}}'
  const history = `老板(用户)：历史里写 {{input}}\n${CONTEXT_AGENT_LABEL}保留 {{history}}`
  const prompt = buildOptimizationUserPrompt(draft, { conversationContext: history })
  assert.equal(prompt, `${CONVERSATION_CONTEXT_HEADING}\n\n${history}\n\n${INPUT_SECTION_HEADING}\n\n${draft}`)
  assert.equal(TEMPLATES.history, '{{history}}')
  assert.equal(TEMPLATES.user, INPUT_SECTION_HEADING + '\n\n{{input}}')
  assert.equal(TEMPLATES.userWithHistory, `${CONVERSATION_CONTEXT_HEADING}\n\n{{history}}\n\n${INPUT_SECTION_HEADING}\n\n{{input}}`)
})
