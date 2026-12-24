/**
 * Small observable store behind the plugin's unified Messages (DSH Toast) notices.
 * The client entry renders the latest notice through `@deepseek-ai/dsh-client-ui-primitives`
 * Toast inside the `shell.overlay` slot; this module only owns the state so the
 * controller can raise a notice without touching React.
 */
let sequence = 0
let current = null
const listeners = new Set()

/** HostObservable-shaped snapshot store ({ getSnapshot, subscribe }) for useSyncExternalStore. */
export const toastStore = {
  getSnapshot: () => current,
  subscribe(listener) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
}

function emit() {
  for (const listener of [...listeners]) listener()
}

/**
 * Raise one transient notice. `level` ('error' | 'warning') drives icon/hold time in the
 * entry; repeating the same text re-mounts through the bumped `seq` so the cycle restarts.
 */
export function showToast(text, level = 'error') {
  sequence += 1
  current = { seq: sequence, text: String(text ?? ''), level }
  emit()
}

/** Clear the current notice once its Toast has finished (onDone), so the entry unmounts. */
export function dismissToast() {
  if (current === null) return
  current = null
  emit()
}