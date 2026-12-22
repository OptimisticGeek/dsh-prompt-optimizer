import test from 'node:test'
import assert from 'node:assert/strict'
import { shouldOccupyComposer, takeOverComposerCard } from '../src/client/composer-busy.js'

test('editing is locked while legacy send waits or any SSE preview streams; idle/finished previews release the composer', () => {
  assert.equal(shouldOccupyComposer({ status: 'loading', mode: 'send', original: '原文' }), true)
  assert.equal(shouldOccupyComposer({ status: 'loading', mode: 'manual', original: '原文' }), false, 'legacy buffered manual refill keeps old behavior')
  assert.equal(shouldOccupyComposer({ status: 'loading', mode: 'manual', streaming: true, original: '原文' }), true, 'streaming preview locks editing in both mapped modes')
  assert.equal(shouldOccupyComposer({ status: 'loading', mode: 'send', streaming: true, original: '原文' }), true)
  assert.equal(shouldOccupyComposer({ status: 'waiting-send', mode: 'send', original: '原文', optimized: '优化稿', sendAt: Date.now() + 3000 }), true, 'review countdown owns the composer until send or cancel')
  assert.equal(shouldOccupyComposer({ status: 'success', mode: 'manual', streaming: true, original: '原文' }), false)
  assert.equal(shouldOccupyComposer({ status: 'success', mode: 'send', original: '原文' }), false, 'cancelled countdown releases the editor')
  assert.equal(shouldOccupyComposer({ status: 'error', mode: 'manual', streaming: true, original: '原文' }), false)
  assert.equal(shouldOccupyComposer({ status: 'success', mode: 'send', original: '原文' }), false)
  assert.equal(shouldOccupyComposer({ status: 'error', mode: 'send', original: '原文' }), false)
  assert.equal(shouldOccupyComposer({ status: 'loading', mode: 'auto', original: '旧协议不会隐式发送' }), false)
  assert.equal(shouldOccupyComposer({ status: 'idle' }), false)
  assert.equal(shouldOccupyComposer(undefined), false)
})

test('taking over the card expands the real overlay anchor, keeps its own slot interactive, and restores everything', () => {
  const fakeClassList = () => {
    const values = new Set()
    return { add: (name) => values.add(name), remove: (name) => values.delete(name), contains: (name) => values.has(name) }
  }
  const fakeElement = (extra = {}) => ({
    inert: false,
    style: { position: 'static', inset: 'auto', height: '0px', pointerEvents: 'none', zIndex: 'auto' },
    classList: fakeClassList(),
    focus() { this.focused = true },
    ...extra,
  })
  const sibling = fakeElement({ inert: false })
  const anchoredSibling = fakeElement({ inert: true })
  const anchor = fakeElement()
  const wrapper = fakeElement()
  const root = fakeElement()
  anchor.children = [anchoredSibling, wrapper]
  wrapper.children = [root]
  const card = fakeElement({ children: [anchor, sibling] })
  anchor.closest = (selector) => selector === '[data-composer-card]' ? card : null
  root.closest = (selector) => selector === '[data-composer-overlay]' ? anchor : selector === '[data-composer-card]' ? card : null

  const release = takeOverComposerCard({ card, anchor, root })
  assert.equal(anchor.inert, false, 'the overlay anchor must stay interactive so its Cancel button works')
  assert.equal(root.inert, false, 'the overlay and its Cancel button are not covered by inert')
  assert.equal(sibling.inert, true)
  assert.equal(anchoredSibling.inert, true)
  assert.equal(anchor.style.position, 'absolute')
  assert.equal(anchor.style.inset, '0')
  assert.equal(anchor.style.height, 'auto')
  assert.equal(anchor.style.pointerEvents, 'auto')
  assert.equal(anchor.style.zIndex, '30')
  assert.equal(anchor.classList.contains('dsh-po-lock-anchor'), true)
  assert.equal(root.focused, true)

  release()
  assert.equal(anchor.inert, false)
  assert.equal(sibling.inert, false)
  assert.equal(anchoredSibling.inert, true, 'pre-existing inert is preserved')
  assert.equal(anchor.style.height, '0px')
  assert.equal(anchor.style.position, 'static')
  assert.equal(anchor.classList.contains('dsh-po-lock-anchor'), false)
})
