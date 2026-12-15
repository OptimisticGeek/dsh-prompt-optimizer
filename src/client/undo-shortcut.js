/** Pure recognition helpers for composer-local undo of a completed optimization. */

/** Ctrl+Z on Windows/Linux or Cmd+Z on macOS, without Alt/Shift or IME composition. */
export function isUndoOptimizationShortcut(event) {
  if (event === null || typeof event !== 'object' || event.defaultPrevented || event.isComposing) return false
  if (!(event.ctrlKey === true || event.metaKey === true) || event.altKey === true || event.shiftKey === true) return false
  return typeof event.key === 'string' && event.key.toLowerCase() === 'z'
}

/** Accept the DSH Lexical composer editor or the optimizer toolbar focused after clicking its icon. */
export function isComposerUndoContext(target) {
  if (target === null || target === undefined || typeof target.closest !== 'function') return false
  if (target.closest('[data-dsh-prompt-optimizer="toolbar"]') !== null) return true
  const editable = target.closest('[contenteditable="true"]')
  if (editable === null) return false
  return editable.getAttribute('data-lexical-editor') === 'true'
    || editable.getAttribute('role') === 'textbox'
    || editable.getAttribute('aria-multiline') === 'true'
}
