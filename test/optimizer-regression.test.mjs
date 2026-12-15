import test from 'node:test'
import assert from 'node:assert/strict'
import { failureReasons } from '../scripts/optimizer-regression.mjs'

test('captured car-robot failure is rejected: echoed request plus a request to confirm first', () => {
  const captured = '我需要写一个车载机器人的提示词，你帮我写下。请先确认这个车载机器人主要用在什么场景、要它做什么（比如车内语音助手、车外服务还是其他），以及给哪个 AI 使用，这样我才能写到位。'
  const reasons = failureReasons(captured)
  assert.ok(reasons.some(reason => reason.includes('先确认')), reasons.join('；'))
  assert.ok(reasons.some(reason => reason.includes('复述') || reason.includes('只复述')), reasons.join('；'))
})

test('local-model failure is rejected: confirm first, then I will continue writing', () => {
  const earlier = '帮我写一个车载机器人的提示词（system prompt）。\n\n先确认一件事：你说的“车载机器人”是指车机里的语音助手，还是实体服务机器人？确认后我再往下写。'
  const reasons = failureReasons(earlier)
  assert.ok(reasons.some(reason => reason.includes('先确认')), reasons.join('；'))
})

test('real DeepSeek failure is rejected even when it avoids repeating the original request verbatim', () => {
  const realLive = '请帮我写一版可直接使用的车载机器人提示词。先确认这个车载机器人的核心用途和主要交互场景，再给出完整提示词，写清角色定位、任务范围、交互方式、安全边界和输出风格。'
  const reasons = failureReasons(realLive)
  assert.ok(reasons.some(reason => reason.includes('先确认')), reasons.join('；'))
})

test('conditional delivery after more information is rejected', () => {
  const conditional = '请根据车载机器人的用途、交互场景和回应风格来写；如果这些关键信息不完整，请先指出需要补充哪些内容，不要自行编造；信息明确后再给出可直接使用的完整提示词。'
  const reasons = failureReasons(conditional)
  assert.ok(reasons.some(reason => reason.includes('先确认')), reasons.join('；'))
})

test('real DeepSeek gate using “before writing, first explain … I will write based on it” is rejected', () => {
  const actual = '帮我写一个车载机器人的提示词。写之前请先说明这个机器人主要做什么、在什么场景下使用、面向哪些用户，以及这份提示词要达到什么效果；我会根据这些内容来写。'
  const reasons = failureReasons(actual)
  assert.ok(reasons.some(reason => reason.includes('先确认')), reasons.join('；'))
})

test('a complete prompt that merely contains safety confirmation inside the prompt is accepted', () => {
  const good = '帮我写一份车载机器人的系统提示词。设定是它运行在车机里，是车内语音助手，通过语音和驾驶员、乘客对话。\n\n安全优先：驾驶中回复要短、适合语音播报；涉及要驾驶员确认或有一定风险的操作，先确认再执行。\n\n请直接给出可用的提示词正文。'
  assert.deepEqual(failureReasons(good), [])
})

test('a task-requested prerequisite step is not mistaken for withholding the prompt', () => {
  const legitimate = '请先确认预算，再输出方案；涉及有风险的车控时先确认再执行。'
  assert.deepEqual(failureReasons(legitimate), [])
})
