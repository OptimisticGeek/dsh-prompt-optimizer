/** Deterministic iteration profiles and budget arithmetic for Prompt Expert. No model calls here. */
export const ITERATION_PROFILES_FIELD = 'iterationProfilesJson'
export const ITERATION_PROFILE_ID_FIELD = 'iterationProfileId'
export const AUTO_ITERATE_FIELD = 'autoIterateWithoutAsking'
export const PROMPT_EXPERT_POLICY_SERVICE = 'promptExpertIterationPolicy'
export const DEFAULT_ITERATION_PROFILES = Object.freeze([
  Object.freeze({ id: 'fast', name: '轻量快筛', builtin: true, casesMax: 3, runsPerCase: 1, maxIterations: 1 }),
  Object.freeze({ id: 'standard', name: '标准双跑', builtin: true, casesMax: 3, runsPerCase: 2, maxIterations: 1 }),
  Object.freeze({ id: 'deep', name: '深度评测', builtin: true, casesMax: 5, runsPerCase: 2, maxIterations: 2 }),
])
export const RECOMMENDED_ITERATION_PROFILE_ID = 'fast'
export function copyIterationProfile(profile) {
  return { id: profile.id, name: profile.name, builtin: profile.builtin === true, casesMax: profile.casesMax, runsPerCase: profile.runsPerCase, maxIterations: profile.maxIterations }
}
export function getDefaultIterationProfiles() { return DEFAULT_ITERATION_PROFILES.map(copyIterationProfile) }
function positiveInteger(value) { return Number.isSafeInteger(value) && value > 0 }
export function maxIterationCalls(profile) {
  if (!profile || !positiveInteger(profile.casesMax) || !positiveInteger(profile.runsPerCase) || !positiveInteger(profile.maxIterations)) return NaN
  const total = profile.casesMax * profile.runsPerCase * profile.maxIterations
  return Number.isSafeInteger(total) ? total : NaN
}
export function validateIterationProfile(profile) {
  if (!profile || typeof profile !== 'object') return ['档位格式无效。']
  const errors = []
  if (typeof profile.name !== 'string' || profile.name.trim() === '') errors.push('档位名称不能为空。')
  if (!positiveInteger(profile.casesMax)) errors.push('代表用例数必须是正整数。')
  if (!positiveInteger(profile.runsPerCase)) errors.push('每例测试轮数必须是正整数。')
  if (!positiveInteger(profile.maxIterations)) errors.push('最大迭代次数必须是正整数。')
  if (errors.length === 0 && !Number.isSafeInteger(maxIterationCalls(profile))) errors.push('最坏调用数超出可表示范围。')
  return errors
}
export function validateIterationProfiles(profiles) {
  if (!Array.isArray(profiles)) return ['档位列表格式无效。']
  const errors = []
  const ids = new Set()
  const names = new Set()
  for (const [index, profile] of profiles.entries()) {
    errors.push(...validateIterationProfile(profile).map(error => `档位 ${index + 1}：${error}`))
    if (typeof profile?.id !== 'string' || profile.id === '') errors.push(`档位 ${index + 1}：缺少 id。`)
    else if (ids.has(profile.id)) errors.push(`档位 ${index + 1}：id 重复。`)
    else ids.add(profile.id)
    const name = typeof profile?.name === 'string' ? profile.name.trim() : ''
    if (name !== '') { if (names.has(name)) errors.push(`档位 ${index + 1}：名称重复“${name}”。`); else names.add(name) }
  }
  for (const builtin of DEFAULT_ITERATION_PROFILES) if (!ids.has(builtin.id)) errors.push(`缺少内置档位 ${builtin.name}。`)
  return errors
}
export function parseIterationProfiles(raw) {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return getDefaultIterationProfiles()
  let value = raw
  if (typeof raw === 'string') value = JSON.parse(raw)
  if (!Array.isArray(value)) throw new Error('iteration profiles must be an array')
  const normalized = value.map(item => copyIterationProfile(item ?? {}))
  const errors = validateIterationProfiles(normalized)
  if (errors.length > 0) throw new Error(errors.join(' '))
  return normalized
}
export function defaultIterationProfilesJson() { return JSON.stringify(DEFAULT_ITERATION_PROFILES) }
export function serializeIterationProfiles(profiles) {
  const normalized = profiles.map(copyIterationProfile)
  return JSON.stringify(normalized) === defaultIterationProfilesJson() ? '' : JSON.stringify(normalized)
}
export function findIterationProfile(profiles, id) { return profiles.find(profile => profile.id === id) }
export function createCustomIterationProfile(profiles) {
  const id = 'custom-' + (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)
  return { ...getDefaultIterationProfiles()[0], id, name: '自定义档位', builtin: false }
}
export function budgetSummary(profile, usage = {}) {
  const perIteration = profile.casesMax * profile.runsPerCase
  const maxCalls = perIteration * profile.maxIterations
  const attempted = Math.max(0, Number(usage.attempted ?? 0))
  const remaining = Math.max(0, maxCalls - attempted)
  return `${profile.casesMax} 个代表用例 × 每例 ${profile.runsPerCase} 轮 × 最多 ${profile.maxIterations} 次迭代 = 最多 ${maxCalls} 次调用；已用 ${attempted} 次，剩余 ${remaining} 次`
}
