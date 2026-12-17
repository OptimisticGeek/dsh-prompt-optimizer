/** Append-only optimization logs: one JSON line per run, grouped by local date under a fixed directory. */
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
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

/** Append one record; returns the file path so callers can report failures without throwing into the request path. */
export function appendOptimizationLog(record) {
  const file = logFilePathFor(new Date(record.timestamp ?? Date.now()))
  mkdirSync(path.dirname(file), { recursive: true })
  appendFileSync(file, JSON.stringify(record) + '\n', 'utf8')
  return file
}
