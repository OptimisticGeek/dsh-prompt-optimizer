#!/usr/bin/env node
/**
 * Feedback loop for the "optimizer only repeats the request and asks the user
 * to clarify instead of producing a usable prompt" bug.
 *
 * Run with: node scripts/optimizer-regression.mjs
 * Exits non-zero when the live local model falls back into the reported pattern.
 */
import {
  DEFAULT_PROMPT_GROUPS, DEFAULT_SYSTEM_PROMPT, buildOptimizationSystemPrompt,
  buildOptimizationUserPrompt, looksLikeClarificationGate, sanitizeOptimizedText,
} from '../src/shared/prompt.js'

const baseUrl = process.env.OPTIMIZER_EVAL_BASE_URL ?? 'http://10.10.192.238:30082/v1'
const model = process.env.OPTIMIZER_EVAL_MODEL ?? 'qwen4-35b-a3b'
const input = '我需要写一个车载机器人的提示词，你帮我写下'

function normalize(text) {
  return String(text).replace(/[\s，。！？、：；,.!?:;（）()“”"'‘’]/gu, '')
}

export function failureReasons(output) {
  const reasons = []
  const text = String(output ?? '').trim()
  const normalized = normalize(text)
  const original = normalize(input)
  if (text === '' || normalized === '') reasons.push('空输出')
  if (normalized.includes(original + original)) reasons.push('把用户原话重复两遍')
  // The bug is the optimizer withholding its deliverable pending an answer from
  // the user, not legitimate safety copy such as "risky actions need confirmation".
  if (looksLikeClarificationGate(text)) {
    reasons.push('要求用户先确认后才继续')
  }
  if (/(?:请先|先|需要).{0,12}(?:告诉我|说明|补充|确认).{0,40}(?:场景|用途|给哪个|什么 AI)/su.test(text) && /[？?]/u.test(text)) {
    reasons.push('把场景/用途选择作为反问丢回给用户')
  }
  if (normalized.startsWith(original) && normalized.length > original.length) {
    reasons.push('开头原样复述后追加条件或反问')
  } else if (/^(?:我)?需要(?:写|做).{0,30}(?:提示词|prompt)[。\n]/.test(text) && /[？?]/u.test(text) && text.length < 220) {
    reasons.push('只复述原起句加反问，没有形成可用的提示词')
  }
  return reasons
}

async function optimize(text) {
  const system = buildOptimizationSystemPrompt({
    basePrompt: DEFAULT_SYSTEM_PROMPT, groups: DEFAULT_PROMPT_GROUPS,
  })
  const user = buildOptimizationUserPrompt(text, { smart: true })
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_tokens: 4096, temperature: 0, top_p: 1, seed: 20261215, stream: false,
    }),
    signal: AbortSignal.timeout(180000),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${JSON.stringify(data).slice(0, 300)}`)
  return sanitizeOptimizedText(data?.choices?.[0]?.message?.content ?? '')
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').at(-1))) {
  const output = await optimize(input)
  const reasons = failureReasons(output)
  console.log(`INPUT: ${input}\nOUTPUT:\n${output}\n`)
  if (reasons.length > 0) {
    console.error(`RED: ${reasons.join('；')}`)
    process.exitCode = 1
  } else {
    console.log('GREEN: 没有复现“原话加反问、要求先确认再继续”的模式')
  }
}
