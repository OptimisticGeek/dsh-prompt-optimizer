/**
 * Decide what the single icon-only toolbar button should be right now.
 *
 * Undo wins whenever the refilled result is still undoable. That stays true even
 * if another scene also makes the draft optimizable again: while the optimized
 * text is still in the editor, the visible action should be "undo". Editing the
 * draft or undoing clears canUndo, and the optimize icon returns.
 */
export function resolveToolbarAction({ loading = false, canUndo = false, canOptimize = false, reason = '', errorMessage = '' } = {}) {
  if (loading) {
    return {
      kind: 'loading',
      icon: 'spinner',
      label: '取消优化',
      title: '正在优化…点击取消',
      disabled: false,
      dataAction: 'cancel',
    }
  }
  if (canUndo) {
    return {
      kind: 'undo',
      icon: 'undo',
      label: '撤销优化',
      title: '撤销优化（恢复为优化前的原始文本）',
      disabled: false,
      dataAction: 'undo',
    }
  }
  if (canOptimize) {
    if (errorMessage !== '') {
      return {
        kind: 'retry',
        icon: 'optimize',
        label: '重试优化',
        title: `重试优化：${errorMessage}`,
        disabled: false,
        dataAction: 'retry',
      }
    }
    return {
      kind: 'optimize',
      icon: 'optimize',
      label: '优化提示词',
      title: '优化提示词',
      disabled: false,
      dataAction: 'manual',
    }
  }
  return {
    kind: 'optimize',
    icon: 'optimize',
    label: '优化提示词',
    title: reason === '' ? '优化提示词' : `优化提示词（${reason}）`,
    disabled: true,
    dataAction: 'manual',
  }
}
