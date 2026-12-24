import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { Config } from '../index.js'
import {
  DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SMART_PROMPT, SMART_GROUP_ID, getBuiltinPromptGroups,
} from '../src/host/prompt-files.js'
import {
  LEGACY_GROUPS_JSON_HASHES, LEGACY_SYSTEM_PROMPT_HASHES, migrateLegacyGroupsJson,
  migrateLegacySystemPrompt,
} from '../src/host/compat.js'

const sha = value => createHash('sha256').update(value, 'utf8').digest('hex')

test('the legacy fingerprint lists are frozen and never contain the current defaults', () => {
  assert.equal(LEGACY_SYSTEM_PROMPT_HASHES.includes(sha(DEFAULT_SMART_PROMPT)), false)
  assert.equal(LEGACY_GROUPS_JSON_HASHES.includes(sha(DEFAULT_PROMPT_GROUPS_JSON)), false)
  assert.equal(new Set(LEGACY_SYSTEM_PROMPT_HASHES).size, LEGACY_SYSTEM_PROMPT_HASHES.length)
  assert.equal(new Set(LEGACY_GROUPS_JSON_HASHES).size, LEGACY_GROUPS_JSON_HASHES.length)
})

test('an untouched saved default becomes "not customized", so the current built-in applies', async () => {
  // Empty and the current default both mean "not customized".
  assert.equal(migrateLegacySystemPrompt(''), '')
  assert.equal(migrateLegacySystemPrompt('   '), '')
  assert.equal(migrateLegacySystemPrompt(DEFAULT_SMART_PROMPT), '')
  assert.equal(migrateLegacyGroupsJson(''), '')
  assert.equal(migrateLegacyGroupsJson(DEFAULT_PROMPT_GROUPS_JSON), '')

  // A real earlier factory catalogue, taken from the recorded evaluation snapshot.
  const baseline = JSON.parse(await readFile(new URL('../docs/optimization-eval/proportionality/rounds/r18-proportional-baseline-smart.json', import.meta.url), 'utf8'))
  const old = baseline.promptSnapshots.current.groups
  const oldSix = JSON.stringify(old)
  const oldFive = JSON.stringify(old.slice(0, 5))
  assert.equal(sha(oldSix), '143166608caf4d8b35f8e362d452e94ebada28367ae70ce452815f4a7fd4a288')
  assert.equal(sha(oldFive), 'c178eeb0f800af89b5f29439f4e8deb5e1d7c081b140f8dc9c4727e930e4ead6')
  assert.equal(migrateLegacyGroupsJson(oldSix), '', 'an untouched old catalogue follows the built-in again')
  assert.equal(migrateLegacyGroupsJson(oldFive), '')
})

test('any edited or custom text is preserved byte for byte', () => {
  const custom = '我的自定义智能提示词规则'
  assert.equal(migrateLegacySystemPrompt(custom), custom)
  assert.equal(migrateLegacySystemPrompt('  ' + custom + '  '), '  ' + custom + '  ')
  assert.equal(migrateLegacySystemPrompt(undefined), undefined)
  const customGroups = JSON.stringify([{ id: 'mine', label: '我的职业', prompt: '我的规则', triggers: ['自定义条件'] }])
  assert.equal(migrateLegacyGroupsJson(customGroups), customGroups)
  assert.equal(migrateLegacyGroupsJson('not json'), 'not json')
  assert.equal(migrateLegacyGroupsJson(null), null)
  // A catalogue that merely resembles a legacy one is never overwritten.
  const edited = JSON.parse(DEFAULT_PROMPT_GROUPS_JSON)
  edited[0].prompt += '（我的调整）'
  const editedRaw = JSON.stringify(edited)
  assert.equal(migrateLegacyGroupsJson(editedRaw), editedRaw)
})

test('Config stays plain volatile primitives and defaults to "not customized"', () => {
  assert.equal(Config.type, 'object')
  for (const field of ['systemPrompt', 'optimizeBeforeSend', 'optimizeMouseButtonsSwapped', 'optimizeMouseStrategy', 'optimizeMouseLeftAction', 'optimizeMouseRightAction', 'optimizeSendDelayMs', 'reasoningEffort', 'modelSource', 'preSendOptimize', 'selectedGroupId', 'groupsJson']) {
    assert.equal(Config.dict[field].meta.volatile, true, field + ' remains volatile')
    assert.notEqual(Config.dict[field].type, 'transform', field + ' must not put migration in the config schema')
  }
  assert.equal(Config.dict.systemPrompt.type, 'string')
  assert.equal(Config.dict.optimizeBeforeSend.type, 'boolean')
  assert.equal(Config.dict.optimizeMouseButtonsSwapped.type, 'boolean')
  assert.equal(Config.dict.optimizeMouseStrategy.type, 'string')
  assert.equal(Config.dict.optimizeMouseLeftAction.type, 'string')
  assert.equal(Config.dict.optimizeMouseRightAction.type, 'string')
  assert.equal(Config.dict.optimizeSendDelayMs.type, 'number')
  assert.equal(Config.dict.reasoningEffort.type, 'string')
  assert.equal(Config.dict.modelSource.type, 'string')
  assert.equal(Config.dict.preSendOptimize.type, 'boolean')
  assert.equal(Config.dict.selectedGroupId.type, 'string')
  assert.equal(Config.dict.groupsJson.type, 'string')
  const fresh = Config({})
  assert.equal(fresh.systemPrompt.get(), '', 'an empty smart prompt follows the built-in default')
  assert.equal(fresh.groupsJson.get(), '', 'an empty catalogue follows the built-in default')
  assert.equal(fresh.optimizeBeforeSend.get(), false)
  assert.equal(fresh.optimizeMouseButtonsSwapped.get(), false)
  assert.equal(fresh.optimizeMouseStrategy.get(), '')
  assert.equal(fresh.optimizeMouseLeftAction.get(), 'optimize')
  assert.equal(fresh.optimizeMouseRightAction.get(), 'send')
  assert.equal(fresh.optimizeSendDelayMs.get(), 3000)
  assert.equal(fresh.reasoningEffort.get(), 'low')
  assert.equal(fresh.modelSource.get(), 'auxiliary', 'the retired field keeps its old default so saved configs still parse; the optimizer follows DSH shared selection')
  assert.equal(fresh.preSendOptimize.get(), false, 'pre-send optimization stays opt-in')
  assert.equal(fresh.selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(getBuiltinPromptGroups().length, 7, 'all seven built-in scenes are enabled by default')
})

test('Config itself never rewrites saved values; only read-time helpers migrate', () => {
  const customBase = '  我的自定义规则  '
  const customGroups = JSON.stringify([{ id: 'mine', label: '自定义', triggers: ['写合同'], prompt: '审慎检查条款' }])
  const loaded = Config({ systemPrompt: customBase, groupsJson: customGroups, selectedGroupId: SMART_GROUP_ID })
  assert.equal(loaded.systemPrompt.get(), customBase)
  assert.equal(loaded.groupsJson.get(), customGroups)
  assert.equal(loaded.selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(JSON.parse(loaded.groupsJson.get())[0].label, '自定义')
})
