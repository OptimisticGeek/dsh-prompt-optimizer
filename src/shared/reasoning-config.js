/**
 * Reasoning-effort value normalization for the optimizer's Host-side effort
 * resolution. Effort ids are adapter-owned opaque strings; the DSH shared
 * auxiliary effort is trimmed as-is and never rewritten. The optimizer's own
 * built-in floor lives in host/optimizer.js (OPTIMIZATION_REASONING_EFFORT).
 */
export function normalizeReasoningEffort(value, fallback = '') {
  const effort = typeof value === 'string' ? value.trim() : ''
  return effort === '' ? fallback : effort
}
