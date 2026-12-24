/** Append-only optimization logs: one JSON line per run, grouped by local date under a fixed directory. */
import { appendFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const LOG_LEVELS = Object.freeze(['debug', 'info', 'warn', 'error'])
export const LOG_DIRECTORY_ENV = 'DSH_PROMPT_OPTIMIZER_LOG_DIR'

function resolvePluginRoot() {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const candidates = [here, path.join(here, '..', '..')]
  return candidates.find(directory => existsSync(path.join(directory, 'prompt', 'smart_default.md'))) ?? candidates[candidates.length - 1]
}

/** Fixed log directory by default: <plugin>/logs, overridable with DSH_PROMPT_OPTIMIZER_LOG_DIR. */
export function resolveLogDirectory() {
  const override = typeof process.env[LOG_DIRECTORY_ENV] === 'string' ? process.env[LOG_DIRECTORY_ENV].trim() : ''
  return override === '' ? path.join(resolvePluginRoot(), 'logs') : path.resolve(override)
}

function pad(value) {
  return String(value).padStart(2, '0')
}

export function logFilenameFor(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.log`
}

export function logFilePathFor(date = new Date()) {
  return path.join(resolveLogDirectory(), logFilenameFor(date))
}

/** Date-named log files older than this window are pruned best-effort on append. */
export const LOG_RETENTION_DAYS = 30

const RETENTION_MS = LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000

/**
 * Remove date-named `YYYY-MM-DD.log` files whose date is beyond the retention
 * window. Best-effort: a missing or unreadable directory is not an error, and
 * anything that is not a date-named log file is never touched.
 */
export function pruneOldLogFiles(now = new Date()) {
  const directory = resolveLogDirectory()
  const removed = []
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !/^\d{4}-\d{2}-\d{2}\.log$/.test(entry.name)) continue
      const fileDate = Date.parse(`${entry.name.slice(0, 10)}T00:00:00`)
      if (Number.isNaN(fileDate)) continue
      if (now.getTime() - fileDate > RETENTION_MS) {
        try {
          unlinkSync(path.join(directory, entry.name))
          removed.push(entry.name)
        } catch { /* best effort: leave the file for a later append */ }
      }
    }
  } catch { /* directory missing or unreadable: nothing to prune */ }
  return removed
}

/** Append one record; returns the file path so callers can report failures without throwing into the request path. */
export function appendOptimizationLog(record) {
  const file = logFilePathFor(new Date(record.timestamp ?? Date.now()))
  mkdirSync(path.dirname(file), { recursive: true })
  pruneOldLogFiles()
  appendFileSync(file, JSON.stringify(record) + '\n', 'utf8')
  return file
}
