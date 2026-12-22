/** Pure, browser-safe configuration for script-extracted inline-optimizer history. */

export const DEFAULT_HISTORY_CONFIG = Object.freeze({
  maxRounds: 2,
  agentTailChars: 300,
  relaxThresholdChars: 1000,
  relaxedAgentTailChars: 500,
  maxTotalChars: 1500,
  userLabel: '老板(用户)：',
  agentLabel: '员工(Agent)：',
  omissionMark: '…[前文已省略]',
})

export const HISTORY_CONFIG_LIMITS = Object.freeze({
  maxRounds: Object.freeze({ min: 1, max: 20 }),
  agentTailChars: Object.freeze({ min: 1, max: 10000 }),
  relaxThresholdChars: Object.freeze({ min: 0, max: 100000 }),
  relaxedAgentTailChars: Object.freeze({ min: 1, max: 10000 }),
  maxTotalChars: Object.freeze({ min: 100, max: 100000 }),
  userLabel: Object.freeze({ maxChars: 30 }),
  agentLabel: Object.freeze({ maxChars: 30 }),
  omissionMark: Object.freeze({ maxChars: 40 }),
})

const INTEGER_FIELDS = Object.freeze(['maxRounds', 'agentTailChars', 'relaxThresholdChars', 'relaxedAgentTailChars', 'maxTotalChars'])
const LABEL_FIELDS = Object.freeze(['userLabel', 'agentLabel', 'omissionMark'])

export function copyHistoryConfig(value = DEFAULT_HISTORY_CONFIG) {
  return {
    maxRounds: value.maxRounds,
    agentTailChars: value.agentTailChars,
    relaxThresholdChars: value.relaxThresholdChars,
    relaxedAgentTailChars: value.relaxedAgentTailChars,
    maxTotalChars: value.maxTotalChars,
    userLabel: value.userLabel,
    agentLabel: value.agentLabel,
    omissionMark: value.omissionMark,
  }
}

function toInteger(raw) {
  if (typeof raw === 'number') return Number.isSafeInteger(raw) ? raw : NaN
  if (typeof raw !== 'string' || !/^\d+$/u.test(raw.trim())) return NaN
  const value = Number(raw.trim())
  return Number.isSafeInteger(value) ? value : NaN
}

/**
 * Validate a complete or partial history configuration. Missing fields use the
 * confirmed defaults; numeric fields may be numbers or decimal strings from UI inputs.
 * @returns {{ok: boolean, value: object, errors: Record<string, string>}}
 */
export function validateHistoryConfig(input = {}) {
  const source = input !== null && typeof input === 'object' ? input : {}
  const value = {}
  const errors = {}
  for (const field of INTEGER_FIELDS) {
    const raw = source[field] === undefined ? DEFAULT_HISTORY_CONFIG[field] : source[field]
    const number = toInteger(raw)
    const label = {
      maxRounds: '最近轮数', agentTailChars: '每条员工回复默认保留字数', relaxThresholdChars: '自动放宽阈值',
      relaxedAgentTailChars: '放宽后最新员工回复字数', maxTotalChars: '历史总字数上限',
    }[field]
    const { min, max } = HISTORY_CONFIG_LIMITS[field]
    if (!Number.isSafeInteger(number)) errors[field] = `${label}必须是整数。`
    else if (number < min || number > max) errors[field] = `${label}必须在 ${min}–${max} 之间。`
    value[field] = Number.isSafeInteger(number) ? number : DEFAULT_HISTORY_CONFIG[field]
  }
  for (const field of LABEL_FIELDS) {
    const raw = source[field] === undefined ? DEFAULT_HISTORY_CONFIG[field] : source[field]
    const text = typeof raw === 'string' ? raw.trim() : ''
    const name = field === 'userLabel' ? '老板消息标识' : field === 'agentLabel' ? '员工消息标识' : '省略标记'
    const max = HISTORY_CONFIG_LIMITS[field].maxChars
    if (typeof raw !== 'string') errors[field] = `${name}必须是文本。`
    else if (field !== 'omissionMark' && text === '') errors[field] = `${name}不能为空。`
    else if (Array.from(text).length > max) errors[field] = `${name}不能超过 ${max} 个字符。`
    value[field] = text
  }
  if (!errors.agentTailChars && !errors.relaxedAgentTailChars && value.relaxedAgentTailChars < value.agentTailChars) {
    errors.relaxedAgentTailChars = '放宽后的字数不能小于默认保留字数。'
  }
  if (!errors.maxTotalChars && !errors.relaxedAgentTailChars && value.relaxedAgentTailChars > value.maxTotalChars) {
    errors.relaxedAgentTailChars = '放宽后的字数不能超过历史总字数上限。'
  }
  if (!errors.relaxThresholdChars && !errors.maxTotalChars && value.relaxThresholdChars > value.maxTotalChars) {
    errors.relaxThresholdChars = '自动放宽阈值不能超过历史总字数上限。'
  }
  return { ok: Object.keys(errors).length === 0, value, errors }
}

/** Parse the persisted JSON string; empty or invalid values follow built-in defaults. */
export function parseHistoryConfig(raw) {
  if (raw !== null && typeof raw === 'object') {
    const checked = validateHistoryConfig(raw)
    return checked.ok ? checked.value : copyHistoryConfig()
  }
  if (typeof raw !== 'string' || raw.trim() === '') return copyHistoryConfig()
  try {
    const checked = validateHistoryConfig(JSON.parse(raw))
    return checked.ok ? checked.value : copyHistoryConfig()
  } catch {
    return copyHistoryConfig()
  }
}

/** Serialize a valid config; the built-in defaults are represented by an empty setting. */
export function serializeHistoryConfig(value) {
  const checked = validateHistoryConfig(value)
  if (!checked.ok) throw new Error(Object.values(checked.errors).join(' '))
  const text = JSON.stringify(checked.value)
  return text === JSON.stringify(DEFAULT_HISTORY_CONFIG) ? '' : text
}
