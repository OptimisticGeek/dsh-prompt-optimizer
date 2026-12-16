/**
 * Compatibility helpers for settings written by earlier plugin versions.
 *
 * IMPORTANT: these helpers run on read paths only. Config fields stay plain
 * volatile strings; putting transforms in the DSH config schema broke Host
 * startup and could persist a partially merged scene array.
 *
 * Migration is conservative: only untouched built-in defaults are replaced;
 * edited or custom text/JSON is returned byte-for-byte unchanged.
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
])

export const LEGACY_GROUPS_JSON_HASHES = Object.freeze([
  // Persisted five-scene catalogue without the later communication scene.
  'c178eeb0f800af89b5f29439f4e8deb5e1d7c081b140f8dc9c4727e930e4ead6',
  // Last six-scene exhaustive catalogue before the restrained rewrite.
  '143166608caf4d8b35f8e362d452e94ebada28367ae70ce452815f4a7fd4a288',
  // Earlier committed five-scene catalogue.
  '5e1c6c83f1f88d652cd531ae592319f12066dd2d063ad3321b8be83cf19c90b4',
])

const LEGACY_SCENE_HASHES = Object.freeze({
  req: '3b05044dd211e8d12a659df0f61a107b64c266b3a3e01f1d0df3be352037be9a',
  'ui-ue': '819715412ed60fff297a1c6af90f19a0f98c3e68e482aa03b4f2ca66231d7008',
  dev: '33ee4c2e6f4d1bbb491bf671a59aaf06141c94b48b0193a8029f0e6c7acd2859',
  qa: 'a2e383ec70d876cbbb25d390bbd6c648f37d7af3b0e4c08072b1e1879c7a1f9e',
  ops: '0b18a889aa8fc871d21e5f4915372b4d403310b6448286cfee44db04f16e647c',
  comm: '29f4514f2a6c774ac18c4b96892df5ff0679ce6b4f000e250d84b2f2d788b116',
})

const CURRENT_SCENE_HASHES = Object.freeze({
  req: '918dbf30b66d6ea81d74f2eb4a2897d1d9c735a9cb6c20e863bca676e59db6ba',
  'ui-ue': 'b8e74fc252518a93c3015b5f7ccc78b2e4a7a788f574805e6c3e4cc81681a1a4',
  dev: '39b5e45264efb57311da5a440d2b5d0879701203bc51f7343fd227228f7cb179',
  qa: '5caa12e34d4034f669d4b824187872cfbadd3c6def7eb841c4c86f5fe0115cd7',
  ops: '432528419904bad37a34d02770855ce5327e98abb616dd76b2b894e0894a095a',
  comm: 'b540276b194943314446d73a2109b62e3bfa9a0a586a470dc2d0feb64f2e715e',
})

function fingerprint(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

/** Stable JSON stringify (sorted object keys, array order preserved) for fingerprinting scenes. */
function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}'
  }
  return JSON.stringify(value)
}

/**
 * Earlier builds could persist a partially merged default: five scenes where
 * req came from the current defaults and the other four were untouched legacy
 * entries. Recognize only that exact mixed built-in shape, never arbitrary
 * custom groups that happen to omit a scene.
 */
function isPartiallyMigratedBuiltin(groups) {
  const order = ['req', 'ui-ue', 'dev', 'qa', 'ops']
  if (!Array.isArray(groups) || groups.length !== order.length) return false
  if (groups.some((group, index) => group === null || typeof group !== 'object' || group.id !== order[index])) return false
  let currentCount = 0
  let legacyCount = 0
  for (const group of groups) {
    const digest = fingerprint(canonicalJson(group))
    if (digest === CURRENT_SCENE_HASHES[group.id]) currentCount += 1
    else if (digest === LEGACY_SCENE_HASHES[group.id]) legacyCount += 1
    else return false
  }
  return currentCount > 0 && legacyCount > 0
}

/** Replace an untouched old default base prompt, leaving any custom text byte-for-byte intact. */
export function migrateLegacySystemPrompt(raw, known = LEGACY_SYSTEM_PROMPT_HASHES) {
  if (typeof raw !== 'string') return raw
  const normalized = normalizeSystemPrompt(raw)
  if (normalized === '' || normalized === DEFAULT_SYSTEM_PROMPT) return raw
  return known.includes(fingerprint(normalized)) ? DEFAULT_SYSTEM_PROMPT : raw
}

/** Replace untouched old built-in catalogues (including the partial-merge artifact), leaving custom JSON intact. */
export function migrateLegacyGroupsJson(raw, known = LEGACY_GROUPS_JSON_HASHES) {
  if (typeof raw !== 'string') return raw
  const normalized = raw.replace(/^\uFEFF/u, '').trim()
  if (normalized === '' || normalized === DEFAULT_PROMPT_GROUPS_JSON) return raw
  if (known.includes(fingerprint(normalized))) return DEFAULT_PROMPT_GROUPS_JSON
  try {
    if (isPartiallyMigratedBuiltin(JSON.parse(normalized))) return DEFAULT_PROMPT_GROUPS_JSON
  } catch { /* malformed or custom JSON stays untouched */ }
  return raw
}
