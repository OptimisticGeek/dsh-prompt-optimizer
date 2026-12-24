/**
 * Deterministic conversation-history extraction for inline optimization.
 * No model is involved here: the script reads committed session events, keeps
 * recent completed human/agent rounds, and renders the capped chat transcript.
 */

import { DEFAULT_HISTORY_CONFIG, validateHistoryConfig } from '../shared/history-config.js'

/** Built-in defaults remain exported for callers that only need to display or test them. */
export const MAX_CONTEXT_ROUNDS = DEFAULT_HISTORY_CONFIG.maxRounds
export const MAX_AGENT_MESSAGE_CHARS = DEFAULT_HISTORY_CONFIG.agentTailChars
/** When the normal two-round transcript is under this size, the newest agent reply may use a larger tail. */
export const RELAXED_AGENT_THRESHOLD_CHARS = DEFAULT_HISTORY_CONFIG.relaxThresholdChars
export const MAX_RELAXED_AGENT_MESSAGE_CHARS = DEFAULT_HISTORY_CONFIG.relaxedAgentTailChars
export const MAX_CONTEXT_CHARS = DEFAULT_HISTORY_CONFIG.maxTotalChars
export const CONTEXT_USER_LABEL = DEFAULT_HISTORY_CONFIG.userLabel
export const CONTEXT_AGENT_LABEL = DEFAULT_HISTORY_CONFIG.agentLabel
export const CONTEXT_TRUNCATION_MARK = DEFAULT_HISTORY_CONFIG.omissionMark

/** Count Unicode code points, so a tail never splits a surrogate pair. */
function characterCount(value) {
  return Array.from(value).length
}

/** Visible text only: reasoning, tool calls, images and files are not message body text. */
export function visibleMessageText(messageOrContent) {
  const content = Array.isArray(messageOrContent) ? messageOrContent : messageOrContent?.content
  if (!Array.isArray(content)) return ''
  return content
    .filter(block => block?.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('')
}

/**
 * Extract completed turns that contain both a direct human message and a
 * non-empty final assistant reply. Injected user-role context, reasoning,
 * tool calls/results, intermediate progress text and unfinished turns are not
 * conversation rounds.
 */
export function extractConversationRounds(events) {
  if (!Array.isArray(events)) return []
  const rounds = []
  let active

  for (const event of events) {
    if (event === null || typeof event !== 'object') continue
    const data = event.data
    if (event.type === 'turn/start') {
      active = { turn: data?.turn, userText: '', agentText: '' }
      continue
    }
    if (active === undefined) continue
    if (event.type === 'turn/end') {
      if (data?.turn !== active.turn) continue
      if (data?.reason?.kind === 'completed'
        && active.userText.trim() !== '' && active.agentText.trim() !== '') {
        rounds.push({ userText: active.userText, agentText: active.agentText })
      }
      active = undefined
      continue
    }
    if (event.surfaceOp !== undefined && event.surfaceOp !== 'append') continue
    if (event.type === 'user/message') {
      if (data?.source?.kind !== 'user') continue
      const text = visibleMessageText(data)
      if (text.trim() !== '') active.userText = text
      continue
    }
    if (event.type === 'assistant/message' && data?.turn === active.turn) {
      // Only the turn's last assembled assistant message is its final reply; earlier text in tool steps is progress.
      active.agentText = visibleMessageText(data?.message)
    }
  }
  return rounds
}

/** Trim one agent reply to the last at most maxChars body characters, preserving its ending. */
export function truncateAgentMessage(text, maxChars = MAX_AGENT_MESSAGE_CHARS, omissionMark = CONTEXT_TRUNCATION_MARK) {
  const chars = Array.from(String(text ?? ''))
  if (chars.length <= maxChars) return chars.join('')
  const mark = String(omissionMark ?? '')
  return (mark === '' ? '' : mark + '\n') + chars.slice(-maxChars).join('')
}

function renderRound(round, config, agentChars = config.agentTailChars) {
  return config.userLabel + round.userText + '\n' + config.agentLabel
    + truncateAgentMessage(round.agentText, agentChars, config.omissionMark)
}

function resolveConfig(options) {
  if (options === undefined) return DEFAULT_HISTORY_CONFIG
  const checked = validateHistoryConfig(options)
  return checked.ok ? checked.value : DEFAULT_HISTORY_CONFIG
}

/**
 * Select at most the configured number of newest complete rounds that fit the
 * configured total-character budget. A round is atomic: an older over-budget
 * round is omitted rather than cutting its user message.
 *
 * Agent replies normally keep their configured tail (300 by default). If the
 * selected transcript is below the configured relaxation threshold (1000 by
 * default), only the newest selected agent reply may keep its relaxed tail
 * (500 by default). The total budget (1500 by default) remains a hard ceiling.
 */
export function buildConversationContext(rounds, options) {
  if (!Array.isArray(rounds)) return ''
  const config = resolveConfig(options)
  const eligible = rounds.filter(round => round !== null && typeof round === 'object'
    && typeof round.userText === 'string' && round.userText.trim() !== ''
    && typeof round.agentText === 'string' && round.agentText.trim() !== '')
  const selected = []
  let used = 0
  for (let index = eligible.length - 1; index >= 0 && selected.length < config.maxRounds; index -= 1) {
    const round = eligible[index]
    const text = renderRound(round, config)
    const separator = selected.length === 0 ? 0 : 1
    const length = characterCount(text)
    if (used + separator + length > config.maxTotalChars) break
    selected.unshift({ round, text })
    used += separator + length
  }
  if (selected.length > 0 && used < config.relaxThresholdChars) {
    const newest = selected[selected.length - 1]
    const expanded = renderRound(newest.round, config, config.relaxedAgentTailChars)
    const extra = characterCount(expanded) - characterCount(newest.text)
    if (expanded !== newest.text && used + extra <= config.maxTotalChars) {
      newest.text = expanded
      used += extra
    }
  }
  return selected.map(item => item.text).join('\n')
}

function optionalService(ctx, name) {
  try { return ctx?.get?.(name) ?? ctx?.[name] } catch { return undefined }
}

/**
 * Upper bound on trailing events read for history extraction. Completed rounds
 * are atomic and few (maxRounds), so a generous fixed tail keeps memory bounded
 * even on very long sessions; a tail that cuts the oldest round in the window
 * simply omits that round rather than corrupting the transcript.
 */
export const HISTORY_EVENT_TAIL_WINDOW = 2000

/** Read the live Session behind the chat composer with a bounded read, or an empty list when unavailable. */
export async function readSessionEvents(ctx, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') return []
  let session
  try {
    const agent = optionalService(ctx, 'agents')?.get?.(sessionId)
    session = agent?.session ?? agent?.agent?.session
  } catch { /* fall through to the Session store */ }
  if (session === undefined) {
    try { session = optionalService(ctx, 'sessions')?.get?.(sessionId) } catch { /* no readable session */ }
  }
  try {
    if (typeof session?.readEvents === 'function') {
      // Preferred API: half-open range snapshots. Long logs read only the tail window.
      const total = typeof session.seq === 'number' ? session.seq : undefined
      const fromSeq = total !== undefined && total > HISTORY_EVENT_TAIL_WINDOW
        ? Math.max(0, total - HISTORY_EVENT_TAIL_WINDOW)
        : undefined
      return await session.readEvents(fromSeq)
    }
    // Legacy synchronous surface (deprecated upstream for new calls): kept only
    // for hosts that do not expose readEvents.
    return typeof session?.snapshotEvents === 'function' ? session.snapshotEvents() : []
  } catch {
    return []
  }
}

/** Build the injected transcript for one optimization request. History failures never block optimization. */
export async function readConversationContext(ctx, sessionId, options) {
  try {
    return buildConversationContext(extractConversationRounds(await readSessionEvents(ctx, sessionId)), options)
  } catch {
    return ''
  }
}
