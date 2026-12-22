/**
 * Legacy explicit send waits under the full overlay. An SSE preview is written
 * into the editor, so both manual and send streaming lock editing while keeping
 * the preview visible behind the compact cancel bar.
 */
export function shouldOccupyComposer(state) {
  return state?.status === 'waiting-send'
    || (state?.status === 'loading' && (state.mode === 'send' || state.streaming === true))
}

/**
 * Make the whole composer card read-only while our overlay (a descendant of
 * anchor) stays interactive. Inline anchor styles are required because DSH's
 * hashed overlay class sets height:0 and its stylesheet can load after ours.
 * Returns a cleanup callback; the caller handles focus.
 */
export function takeOverComposerCard({ card, anchor, root }) {
  const previousAnchorStyle = {
    position: anchor.style.position,
    inset: anchor.style.inset,
    height: anchor.style.height,
    pointerEvents: anchor.style.pointerEvents,
    zIndex: anchor.style.zIndex,
  }
  const children = []
  for (const child of [...card.children]) {
    if (child === anchor) continue
    children.push([child, child.inert === true])
    child.inert = true
  }
  anchor.classList.add('dsh-po-lock-anchor')
  anchor.style.position = 'absolute'
  anchor.style.inset = '0'
  anchor.style.height = 'auto'
  anchor.style.pointerEvents = 'auto'
  anchor.style.zIndex = '30'
  try { root.focus({ preventScroll: true }) } catch { /* focus is optional for pointer users */ }
  return () => {
    anchor.classList.remove('dsh-po-lock-anchor')
    for (const [key, value] of Object.entries(previousAnchorStyle)) anchor.style[key] = value
    for (const [child, wasInert] of children) child.inert = wasInert
  }
}
