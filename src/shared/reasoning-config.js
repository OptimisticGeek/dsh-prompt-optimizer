/**
 * Shared shape of the optimizer's reasoning-effort choice. Effort ids are
 * adapter-owned opaque strings; `low` is the default enabled level and `off`
 * (shown as 关闭) is selected from the model's own published options.
 */
export const DEFAULT_REASONING_EFFORT = 'low'

export function normalizeReasoningEffort(value, fallback = '') {
  const effort = typeof value === 'string' ? value.trim() : ''
  return effort === '' ? fallback : effort
}
