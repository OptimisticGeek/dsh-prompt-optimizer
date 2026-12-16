/**
 * One-time upgrade for settings written by earlier builds.
 *
 * Older builds persisted the built-in defaults into the user's profile, so an
 * untouched install kept an outdated prompt forever. Those exact factory
 * strings are recognised here and reported as "not customized" (an empty
 * string), which makes the caller use the current built-in default. Any edited
 * text is returned byte-for-byte.
 *
 * This list is frozen on purpose: a new default needs no entry, because an
 * empty setting always follows the built-in and a customized one is preserved.
 * Migration runs on read paths only; the config schema stays plain volatile
 * strings, because transforms there broke Host startup.
 */
import { createHash } from 'node:crypto'
import {
  DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SYSTEM_PROMPT, normalizeSystemPrompt,
} from '../shared/prompt.js'

export const LEGACY_SYSTEM_PROMPT_HASHES = Object.freeze([
  // 2026-12-16 persisted five-scene base (574 chars) observed in the desktop profile.
  '2cffd2bb78fe31f6c5e4fbe550243c7107575468fde52e6e6835b6028ee747ed',
  // Last six-scene base before the restrained rewrite (786 chars).
  'cf011e5f1db2fb3aca10cd84e13e97ea921176831b8e132b6071e5e9e75ae15f',
  // Earlier committed base (2011 chars).
  '8cf3159c10a53af0c9b74752d330e66a29ecedb4d31f8b1d88581e77e57eb5df',
  // Restrained base (783 chars) shipped before the routing-exit and length-follow rewrite.
  '530eee74ea25fd4058c29c2c7ae72528bac0d389bfaeb4ee44568e86b693c1fe',
])

export const LEGACY_GROUPS_JSON_HASHES = Object.freeze([
  // Persisted five-scene catalogue without the later communication scene.
  'c178eeb0f800af89b5f29439f4e8deb5e1d7c081b140f8dc9c4727e930e4ead6',
  // Last six-scene exhaustive catalogue before the restrained rewrite.
  '143166608caf4d8b35f8e362d452e94ebada28367ae70ce452815f4a7fd4a288',
  // Earlier committed five-scene catalogue.
  '5e1c6c83f1f88d652cd531ae592319f12066dd2d063ad3321b8be83cf19c90b4',
  // Restrained six-scene catalogue shipped before the three-beat scene rewrite.
  '8afaf129806755a6fb9294f211c35d24851da72b952860dc8f5e293b8f083fa8',
])

function fingerprint(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

/** @returns {string} '' when the saved base prompt is an untouched factory default. */
export function migrateLegacySystemPrompt(raw) {
  if (typeof raw !== 'string') return raw
  const normalized = normalizeSystemPrompt(raw)
  if (normalized === '' || normalized === DEFAULT_SYSTEM_PROMPT) return ''
  return LEGACY_SYSTEM_PROMPT_HASHES.includes(fingerprint(normalized)) ? '' : raw
}

/** @returns {string} '' when the saved scene catalogue is an untouched factory default. */
export function migrateLegacyGroupsJson(raw) {
  if (typeof raw !== 'string') return raw
  const normalized = raw.replace(/^\uFEFF/u, '').trim()
  if (normalized === '' || normalized === DEFAULT_PROMPT_GROUPS_JSON) return ''
  return LEGACY_GROUPS_JSON_HASHES.includes(fingerprint(normalized)) ? '' : raw
}
