import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { Config } from '../index.js'
import {
  DEFAULT_PROMPT_GROUPS_JSON, DEFAULT_SYSTEM_PROMPT, SMART_GROUP_ID, getBuiltinPromptGroups,
} from '../src/shared/prompt.js'
import {
  LEGACY_GROUPS_JSON_HASHES, LEGACY_SYSTEM_PROMPT_HASHES, migrateLegacyGroupsJson,
  migrateLegacySystemPrompt,
} from '../src/host/compat.js'

const sha = value => createHash('sha256').update(value, 'utf8').digest('hex')

test('known legacy default fingerprints are pinned and new defaults are not treated as legacy', () => {
  assert.deepEqual(LEGACY_SYSTEM_PROMPT_HASHES, [
    '2cffd2bb78fe31f6c5e4fbe550243c7107575468fde52e6e6835b6028ee747ed',
    'cf011e5f1db2fb3aca10cd84e13e97ea921176831b8e132b6071e5e9e75ae15f',
    '8cf3159c10a53af0c9b74752d330e66a29ecedb4d31f8b1d88581e77e57eb5df',
  ])
  assert.deepEqual(LEGACY_GROUPS_JSON_HASHES, [
    'c178eeb0f800af89b5f29439f4e8deb5e1d7c081b140f8dc9c4727e930e4ead6',
    '143166608caf4d8b35f8e362d452e94ebada28367ae70ce452815f4a7fd4a288',
    '5e1c6c83f1f88d652cd531ae592319f12066dd2d063ad3321b8be83cf19c90b4',
  ])
  assert.equal(migrateLegacySystemPrompt(DEFAULT_SYSTEM_PROMPT), DEFAULT_SYSTEM_PROMPT)
  assert.equal(migrateLegacyGroupsJson(DEFAULT_PROMPT_GROUPS_JSON), DEFAULT_PROMPT_GROUPS_JSON)
  assert.equal(sha(DEFAULT_SYSTEM_PROMPT), '530eee74ea25fd4058c29c2c7ae72528bac0d389bfaeb4ee44568e86b693c1fe')
  assert.equal(LEGACY_SYSTEM_PROMPT_HASHES.includes(sha(DEFAULT_SYSTEM_PROMPT)), false)
  assert.equal(LEGACY_GROUPS_JSON_HASHES.includes(sha(DEFAULT_PROMPT_GROUPS_JSON)), false)
})

test('an exact untouched legacy default upgrades, while any edited custom text is preserved byte for byte', () => {
  const oldBase = '旧的内置基础规则'
  const editedBase = '我的自定义基础规则'
  assert.equal(migrateLegacySystemPrompt(oldBase, [sha(oldBase)]), DEFAULT_SYSTEM_PROMPT)
  assert.equal(migrateLegacySystemPrompt('  ' + oldBase + '  ', [sha(oldBase)]), DEFAULT_SYSTEM_PROMPT)
  assert.equal(migrateLegacySystemPrompt(editedBase, [sha(oldBase)]), editedBase)
  assert.equal(migrateLegacySystemPrompt('  ' + editedBase + '  ', [sha(oldBase)]), '  ' + editedBase + '  ')
  assert.equal(migrateLegacySystemPrompt('', [sha('')]), '')
  assert.equal(migrateLegacySystemPrompt(undefined, [sha(oldBase)]), undefined)

  const oldGroups = JSON.stringify([{ id: 'old', label: '旧场景', prompt: '旧规则' }])
  const customGroups = JSON.stringify([{ id: 'mine', label: '我的场景', prompt: '我的规则', triggers: ['自定义条件'] }])
  assert.equal(migrateLegacyGroupsJson(oldGroups, [sha(oldGroups)]), DEFAULT_PROMPT_GROUPS_JSON)
  assert.equal(migrateLegacyGroupsJson('\uFEFF  ' + oldGroups + '  ', [sha(oldGroups)]), DEFAULT_PROMPT_GROUPS_JSON)
  assert.equal(migrateLegacyGroupsJson(customGroups, [sha(oldGroups)]), customGroups)
  assert.equal(migrateLegacyGroupsJson('not json', [sha(oldGroups)]), 'not json')
  assert.equal(migrateLegacyGroupsJson(null, [sha(oldGroups)]), null)
})

test('Config schema stays plain volatile primitives so real DSH settings service can load the Host', () => {
  assert.equal(Config.type, 'object')
  assert.equal(Config.dict.systemPrompt.type, 'string')
  assert.equal(Config.dict.optimizeBeforeSend.type, 'boolean')
  assert.equal(Config.dict.selectedGroupId.type, 'string')
  assert.equal(Config.dict.groupsJson.type, 'string')
  for (const field of ['systemPrompt', 'optimizeBeforeSend', 'selectedGroupId', 'groupsJson']) {
    assert.equal(Config.dict[field].meta.volatile, true, field + ' remains volatile')
    assert.notEqual(Config.dict[field].type, 'transform', field + ' must not put migration in the config schema')
  }
  const fresh = Config({})
  assert.equal(fresh.systemPrompt.get(), DEFAULT_SYSTEM_PROMPT)
  assert.equal(fresh.selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(fresh.groupsJson.get(), DEFAULT_PROMPT_GROUPS_JSON)
})

test('raw settings pass through Config untouched; read-time helpers perform migration without corrupting saved state', () => {
  const savedSmart = Config({ selectedGroupId: SMART_GROUP_ID })
  assert.equal(savedSmart.selectedGroupId.get(), SMART_GROUP_ID)

  const oldRawBase = '旧的内置基础规则'
  const oldRawGroups = JSON.stringify([{ id: 'legacy', label: '旧场景', prompt: '旧规则' }])
  const loaded = Config({ systemPrompt: oldRawBase, groupsJson: oldRawGroups })
  assert.equal(loaded.systemPrompt.get(), oldRawBase, 'Config itself does not rewrite the stored strings')
  assert.equal(loaded.groupsJson.get(), oldRawGroups)
  assert.equal(migrateLegacySystemPrompt(loaded.systemPrompt.get(), [sha(oldRawBase)]), DEFAULT_SYSTEM_PROMPT)
  assert.equal(migrateLegacyGroupsJson(loaded.groupsJson.get(), [sha(oldRawGroups)]), DEFAULT_PROMPT_GROUPS_JSON)

  const customBase = '  我的自定义规则  '
  const customGroups = JSON.stringify([{ id: 'mine', label: '自定义', triggers: ['写合同'], prompt: '审慎检查条款' }])
  const custom = Config({ systemPrompt: customBase, groupsJson: customGroups })
  assert.equal(custom.systemPrompt.get(), customBase)
  assert.equal(custom.groupsJson.get(), customGroups)
  assert.equal(JSON.parse(custom.groupsJson.get())[0].label, '自定义')

  const customWithSmart = Config({ selectedGroupId: SMART_GROUP_ID, groupsJson: customGroups })
  assert.equal(customWithSmart.selectedGroupId.get(), SMART_GROUP_ID)
  assert.equal(parseGroupId(customWithSmart.groupsJson.get()), 'mine')
  assert.equal(getBuiltinPromptGroups().length, 6)
})

test('read-time migration recovers untouched old built-ins and the partial-merge artifact, but preserves edited scenes', async () => {
  const baseline = JSON.parse(await readFile(new URL('../docs/optimization-eval/proportionality/rounds/r18-proportional-baseline-smart.json', import.meta.url), 'utf8'))
  const old = baseline.promptSnapshots.current.groups
  assert.equal(old.length, 6)
  const oldSix = JSON.stringify(old)
  const oldFive = JSON.stringify(old.slice(0, 5))
  const fresh = getBuiltinPromptGroups()
  const partialMerge = JSON.stringify([fresh[0], ...old.slice(1, 5)])
  assert.equal(sha(oldSix), '143166608caf4d8b35f8e362d452e94ebada28367ae70ce452815f4a7fd4a288')
  assert.equal(sha(oldFive), 'c178eeb0f800af89b5f29439f4e8deb5e1d7c081b140f8dc9c4727e930e4ead6')
  assert.equal(migrateLegacyGroupsJson(oldSix), DEFAULT_PROMPT_GROUPS_JSON)
  assert.equal(migrateLegacyGroupsJson(oldFive), DEFAULT_PROMPT_GROUPS_JSON)
  assert.equal(migrateLegacyGroupsJson(partialMerge), DEFAULT_PROMPT_GROUPS_JSON)
  const editedPartial = JSON.parse(partialMerge)
  editedPartial[1].prompt += '（我的自定义调整）'
  const editedRaw = JSON.stringify(editedPartial)
  assert.equal(migrateLegacyGroupsJson(editedRaw), editedRaw, 'a user-edited mixed catalogue is never overwritten')
  const customFive = JSON.stringify(old.slice(0, 5).map((group, index) => index === 0 ? { ...group, label: '我的需求' } : group))
  assert.equal(migrateLegacyGroupsJson(customFive), customFive)
  const freshFive = JSON.stringify(fresh.slice(0, 5))
  assert.equal(migrateLegacyGroupsJson(freshFive), freshFive, 'an intentionally removed scene from current defaults is not restored')
})

function parseGroupId(raw) { return JSON.parse(raw)[0].id }