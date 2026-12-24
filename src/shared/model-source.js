/**
 * Shared shape of the optimizer's model-source choice. The user decides whether
 * the single rewrite call runs on DSH's shared auxiliary model (the default) or
 * on the session's primary model. Whether an auxiliary model actually exists —
 * including DSH releases without the auxiliary-model service — is resolved on
 * the Host at request time and silently falls back to the primary model, so
 * this normalization never invents availability.
 */
export const MODEL_SOURCE_AUXILIARY = 'auxiliary'
export const MODEL_SOURCE_PRIMARY = 'primary'
export const DEFAULT_MODEL_SOURCE = MODEL_SOURCE_AUXILIARY

/** Selectable sources in display order; ids are stable config values. */
export const MODEL_SOURCES = Object.freeze([
  Object.freeze({ id: MODEL_SOURCE_AUXILIARY, label: '辅助模型' }),
  Object.freeze({ id: MODEL_SOURCE_PRIMARY, label: '主模型' }),
])

/** Canonicalize a saved/drafted value; anything unrecognized follows the auxiliary default. */
export function normalizeModelSource(value) {
  const source = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return source === MODEL_SOURCE_PRIMARY ? MODEL_SOURCE_PRIMARY : DEFAULT_MODEL_SOURCE
}
