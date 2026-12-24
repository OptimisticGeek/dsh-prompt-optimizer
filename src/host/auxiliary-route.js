/**
 * Optimizer model-source resolution.
 *
 * The optimizer's single rewrite call always follows this DSH installation's
 * shared auxiliary-model selection — the same choice the user makes in DSH's
 * settings: an exact provider/model, or "automatic" over the deployment's
 * candidate order. The plugin keeps no model or reasoning-effort choice of its
 * own; both come from the shared service at request time.
 *
 * Compatibility is a runtime property, never an import: compositions without
 * the auxiliary-model service (older DSH releases) and every resolution
 * failure degrade to the primary model without throwing, so model resolution
 * can never block or error an optimization call.
 */
import { normalizeReasoningEffort } from '../shared/reasoning-config.js'
import { resolveModelRoute } from './optimizer.js'

const AUXILIARY_MODEL_SERVICE = 'auxiliaryModel'

/** The auxiliary-model service when this DSH version provides one; undefined otherwise. */
export function getAuxiliaryModelService(ctx) {
  try {
    return ctx?.get?.(AUXILIARY_MODEL_SERVICE) ?? ctx?.[AUXILIARY_MODEL_SERVICE] ?? undefined
  } catch {
    return undefined
  }
}

function validRoute(selection) {
  return selection !== null && typeof selection === 'object'
    && typeof selection.provider === 'string' && selection.provider !== ''
    && typeof selection.model === 'string' && selection.model !== ''
}

/**
 * Read one shared auxiliary selection from the service configuration.
 * An exact route wins; "automatic" walks the deployment candidates and takes
 * the first one the LLM catalog confirms, mirroring the service's own policy.
 * Anything unreadable yields undefined so the caller falls back to primary.
 */
async function resolveSharedAuxiliaryRoute({ service, llm, signal }) {
  try {
    const config = service?.config
    const selection = typeof config?.model?.get === 'function' ? config.model.get() : undefined
    if (validRoute(selection)) return { provider: selection.provider, model: selection.model }
    if (selection === 'automatic' && typeof llm?.isModelInCatalog === 'function') {
      for (const candidate of Array.isArray(config?.candidates) ? config.candidates : []) {
        if (!validRoute(candidate)) continue
        if (signal?.aborted === true) return undefined
        try {
          if (await llm.isModelInCatalog(candidate.provider, candidate.model)) {
            return { provider: candidate.provider, model: candidate.model }
          }
        } catch {
          // A failed provider listing allows the next candidate, like the service itself.
        }
      }
    }
  } catch {
    // Unreadable service configuration degrades to the primary model below.
  }
  return undefined
}

/**
 * Resolve the route the optimizer must use for one call. The shared auxiliary
 * selection always wins; the session's primary model (or the deployment
 * default) is the fallback whenever the service is missing, the selection is
 * unreadable, or the automatic candidates are exhausted.
 * @param {object} options - ctx, sessionId and an optional abort signal.
 * @returns {Promise<{ route: { provider: string, model: string } | undefined, source: 'auxiliary' | 'primary', auxiliaryAvailable: boolean }>}
 * `route` is undefined only when no session model and no deployment default exists.
 */
export async function resolveEffectiveModelRoute({ ctx, sessionId, signal } = {}) {
  const primary = resolveModelRoute(ctx, sessionId)
  const service = getAuxiliaryModelService(ctx)
  const auxiliaryAvailable = service !== undefined
  if (service === undefined) {
    return { route: primary, source: 'primary', auxiliaryAvailable }
  }
  const llm = ctx?.llm ?? ctx?.get?.('llm')
  const route = await resolveSharedAuxiliaryRoute({ service, llm, signal })
  if (route === undefined) return { route: primary, source: 'primary', auxiliaryAvailable: true }
  return { route, source: 'auxiliary', auxiliaryAvailable: true }
}

/**
 * Read the shared auxiliary reasoning-effort the user selected in DSH. Effort
 * ids are adapter-owned opaque strings; an unset or unreadable configuration
 * yields undefined so the caller applies its built-in floor and validates the
 * result against the resolved model's own published efforts.
 * @param {object} options - ctx.
 * @returns {string | undefined}
 */
export function resolveSharedAuxiliaryEffort({ ctx } = {}) {
  try {
    const service = getAuxiliaryModelService(ctx)
    if (service === undefined) return undefined
    const value = typeof service?.config?.reasoningEffort?.get === 'function'
      ? service.config.reasoningEffort.get()
      : undefined
    return normalizeReasoningEffort(value) || undefined
  } catch {
    // An unreadable service configuration simply means "no shared preference".
    return undefined
  }
}
