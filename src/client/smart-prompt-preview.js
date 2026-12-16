/**
 * Client-side preview of the exact system prompt smart mode sends.
 * It reuses the same shared builder as the Host, fed only with accepted
 * (saved) settings so unsaved drafts never appear in the preview.
 */
import { buildOptimizationSystemPrompt, parsePromptGroups, resolveSystemPrompt } from '../shared/prompt.js'

/** @returns {{ text: string, total: number, base: number, scenes: number, sceneCount: number }} */
export function buildSmartPromptPreview({ systemPrompt = '', groupsJson = '' } = {}) {
  const basePrompt = resolveSystemPrompt(systemPrompt)
  const groups = parsePromptGroups(groupsJson)
  const text = buildOptimizationSystemPrompt({ basePrompt, groups, groupId: undefined })
  return {
    text,
    total: text.length,
    base: basePrompt.length,
    scenes: text.length - basePrompt.length,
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
    const heading = line.match(/^(#{2,3})\s+(.*)$/u)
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
    while (i < lines.length && lines[i].trim() !== '' && !/^(#{2,3}\s|>|- |\s*\d+\.\s)/u.test(lines[i])) {
      paragraph.push(lines[i])
      i += 1
    }
    blocks.push({ type: 'paragraph', text: paragraph.join('\n') })
  }
  return blocks
}
