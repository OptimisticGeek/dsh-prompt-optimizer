/**
 * Client-side preview of the exact smart prompt smart mode sends.
 * It reuses the same shared builder as the Host, fed only with accepted
 * (saved) settings so unsaved drafts never appear in the preview.
 */
import { HISTORY_VARIABLE, buildOptimizationSystemPrompt, buildOptimizationUserPrompt, enabledPromptGroups, resolveSmartPrompt } from './prompt-assets.js'

/** @returns {{ text: string, total: number, base: number, scenes: number, sceneCount: number }} */
export function buildSmartPromptPreview({ systemPrompt = '', groupsJson = '' } = {}) {
  const smartPrompt = resolveSmartPrompt(systemPrompt)
  const groups = enabledPromptGroups(groupsJson)
  const systemText = buildOptimizationSystemPrompt({ smartPrompt, groups, groupId: undefined })
  // Show the code-owned template contract: history and input are separate variables.
  const injection = buildOptimizationUserPrompt('{{input}}', { conversationContext: HISTORY_VARIABLE, smartPrompt })
  const text = systemText + '\n\n' + injection
  const base = smartPrompt.includes('{{scenes}}') ? smartPrompt.replace('{{scenes}}', '').length : smartPrompt.length
  return {
    text,
    total: text.length,
    base,
    scenes: text.length - base,
    sceneCount: groups.length,
  }
}

/**
 * Turn the prompt's plain Markdown into readable blocks without changing its
 * wording. Raw mode keeps the byte-for-byte string; this model is only for
 * the default readable view.
 */
export function parseReadablePrompt(text) {
  return parseLines(String(text ?? '').replace(/\r\n?/gu, '\n').split('\n'))
}

function parseLines(lines) {
  const blocks = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim() === '') { i += 1; continue }
    const heading = line.match(/^(#{2,4})\s+(.*)$/u)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] })
      i += 1
      continue
    }
    if (line.startsWith('>')) {
      const inner = []
      while (i < lines.length && lines[i].startsWith('>')) {
        inner.push(lines[i].replace(/^> ?/u, ''))
        i += 1
      }
      blocks.push({ type: 'quote', blocks: parseLines(inner) })
      continue
    }
    if (/^- /u.test(line)) {
      const items = []
      while (i < lines.length && /^- /u.test(lines[i])) { items.push(lines[i].slice(2)); i += 1 }
      blocks.push({ type: 'list', ordered: false, items })
      continue
    }
    if (/^\s*\d+\.\s+/u.test(line)) {
      const items = []
      while (i < lines.length && /^\s*\d+\.\s+/u.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/u, '')); i += 1 }
      blocks.push({ type: 'list', ordered: true, items })
      continue
    }
    const paragraph = []
    while (i < lines.length && lines[i].trim() !== '' && !/^(#{2,4}\s|>|- |\s*\d+\.\s)/u.test(lines[i])) {
      paragraph.push(lines[i])
      i += 1
    }
    blocks.push({ type: 'paragraph', text: paragraph.join('\n') })
  }
  return blocks
}
