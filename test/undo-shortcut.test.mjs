import test from 'node:test'
import assert from 'node:assert/strict'
import { isComposerUndoContext, isUndoOptimizationShortcut } from '../src/client/undo-shortcut.js'

test('undo shortcut recognizes Ctrl+Z and Cmd+Z only without Alt, Shift, IME composition or prior handling', () => {
  assert.equal(isUndoOptimizationShortcut({ key: 'z', ctrlKey: true }), true)
  assert.equal(isUndoOptimizationShortcut({ key: 'Z', metaKey: true }), true)
  assert.equal(isUndoOptimizationShortcut({ key: 'z' }), false)
  assert.equal(isUndoOptimizationShortcut({ key: 'z', ctrlKey: true, altKey: true }), false)
  assert.equal(isUndoOptimizationShortcut({ key: 'z', ctrlKey: true, shiftKey: true }), false)
  assert.equal(isUndoOptimizationShortcut({ key: 'y', ctrlKey: true }), false)
  assert.equal(isUndoOptimizationShortcut({ key: 'z', ctrlKey: true, defaultPrevented: true }), false)
  assert.equal(isUndoOptimizationShortcut({ key: 'z', ctrlKey: true, isComposing: true }), false)
  assert.equal(isUndoOptimizationShortcut(null), false)
})

function fakeTarget({ toolbar = false, editable = null, role = null, lexical = false, multiline = null } = {}) {
  return {
    closest(selector) {
      if (selector === '[data-dsh-prompt-optimizer="toolbar"]') return toolbar ? this : null
      if (selector === '[contenteditable="true"]') return editable === null ? null : editable
      return null
    },
    getAttribute(name) {
      if (name === 'role') return role
      if (name === 'data-lexical-editor') return lexical ? 'true' : null
      if (name === 'aria-multiline') return multiline
      return null
    },
  }
}

test('undo interception is scoped to the optimizer toolbar and DSH composer editor', () => {
  const toolbarButton = fakeTarget({ toolbar: true })
  const composerEditor = { closest: (selector) => selector === '[contenteditable="true"]' ? composerEditor : null, getAttribute: (name) => name === 'role' ? 'textbox' : (name === 'aria-multiline' ? 'true' : null) }
  const plainContentEditable = { closest: (selector) => selector === '[contenteditable="true"]' ? plainContentEditable : null, getAttribute: () => null }
  const plainInput = { closest: () => null }
  assert.equal(isComposerUndoContext(toolbarButton), true)
  assert.equal(isComposerUndoContext(composerEditor), true)
  assert.equal(isComposerUndoContext(plainContentEditable), false)
  assert.equal(isComposerUndoContext(plainInput), false)
  assert.equal(isComposerUndoContext(null), false)
})
