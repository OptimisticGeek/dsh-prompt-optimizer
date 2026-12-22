import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTO_ITERATE_FIELD, ITERATION_PROFILE_ID_FIELD, ITERATION_PROFILES_FIELD, budgetSummary,
  createCustomIterationProfile, getDefaultIterationProfiles, maxIterationCalls, parseIterationProfiles,
  serializeIterationProfiles, validateIterationProfiles,
} from '../src/shared/iteration-policy.js'
import { Config, currentIterationPolicy } from '../index.js'
import { checkSettingsDraft, createSettingsDraft } from '../src/client/settings-draft.js'

test('built-in iteration profiles have deterministic budgets and round-trip through editable configuration', () => {
  const profiles = getDefaultIterationProfiles()
  assert.deepEqual(profiles.map(profile => [profile.id, profile.casesMax, profile.runsPerCase, profile.maxIterations, maxIterationCalls(profile)]), [['fast', 3, 1, 1, 3], ['standard', 3, 2, 1, 6], ['deep', 5, 2, 2, 20]])
  assert.equal(serializeIterationProfiles(profiles), '')
  profiles[0].casesMax = 4
  profiles[1].runsPerCase = 3
  profiles[1].maxIterations = 2
  assert.equal(maxIterationCalls(profiles[0]), 4)
  assert.equal(maxIterationCalls(profiles[1]), 18, '3 cases x 3 rounds x 2 iterations')
  const encoded = serializeIterationProfiles(profiles)
  assert.notEqual(encoded, '')
  assert.deepEqual(parseIterationProfiles(encoded), profiles)
  assert.deepEqual(parseIterationProfiles(''), getDefaultIterationProfiles())
  const custom = createCustomIterationProfile(profiles)
  assert.equal(custom.builtin, false)
  assert.ok(custom.id.startsWith('custom-'))
  custom.casesMax = 4; custom.runsPerCase = 3; custom.maxIterations = 2
  assert.equal(maxIterationCalls(custom), 24)
})

test('invalid parameters are rejected and budget summaries expose unique arithmetic plus cumulative usage', () => {
  const profiles = getDefaultIterationProfiles()
  profiles[0].casesMax = 0
  profiles[1].runsPerCase = 1.5
  profiles[2].maxIterations = -1
  const errors = validateIterationProfiles(profiles)
  assert.equal(errors.length, 3)
  assert.equal(validateIterationProfiles(getDefaultIterationProfiles()).length, 0)
  assert.equal(budgetSummary(getDefaultIterationProfiles()[1], { attempted: 2 }), '3 个代表用例 × 每例 2 轮 × 最多 1 次迭代 = 最多 6 次调用；已用 2 次，剩余 4 次')
})

test('host policy reads live global setting, remains unconfigured when unset or invalid, and never selects silently', () => {
  const read = values => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { get: () => value }]))
  assert.equal(currentIterationPolicy(read({})).configured, false)
  const standard = currentIterationPolicy(read({ [ITERATION_PROFILE_ID_FIELD]: 'standard', [AUTO_ITERATE_FIELD]: true }))
  assert.equal(standard.configured, true)
  assert.equal(standard.profile.casesMax, 3)
  assert.equal(standard.maxCalls, 6)
  assert.equal(standard.autoIterateWithoutAsking, true)
  assert.match(standard.budgetSummary, /最多 6 次调用/)
  assert.equal(currentIterationPolicy(read({ [ITERATION_PROFILE_ID_FIELD]: 'missing' })).configured, false)
  assert.equal(currentIterationPolicy(read({ [ITERATION_PROFILES_FIELD]: '{bad json' })).configured, false)
})

test('settings draft stages custom profiles, active choice and DND as atomic setting operations', () => {
  const accepted = { status: 'ready', writable: true, value: {} }
  const draft = createSettingsDraft(accepted.value)
  assert.equal(draft.iterationProfileId, '')
  assert.equal(draft.autoIterateWithoutAsking, false)
  assert.deepEqual(draft.iterationProfiles.map(profile => maxIterationCalls(profile)), [3, 6, 20])
  draft.iterationProfileId = 'standard'
  draft.autoIterateWithoutAsking = true
  draft.iterationProfiles[2].casesMax = 4
  let evaluation = checkSettingsDraft(accepted.value, draft)
  assert.equal(evaluation.invalid, false)
  assert.deepEqual(evaluation.ops.map(op => op.path[0]), ['iterationProfilesJson', 'iterationProfileId', 'autoIterateWithoutAsking'])
  assert.deepEqual(evaluation.normalized.iterationProfiles.map(profile => profile.casesMax), [3, 3, 4])
  assert.equal(evaluation.normalized.autoIterateWithoutAsking, true)
  draft.iterationProfiles[0].runsPerCase = 0
  evaluation = checkSettingsDraft(accepted.value, draft)
  assert.equal(evaluation.invalid, true)
  assert.ok(evaluation.iterationErrors.some(line => line.includes('每例测试轮数')))
  assert.equal(evaluation.ops.some(op => op.path[0] === 'iterationProfilesJson' || op.path[0] === 'iterationProfileId'), false, 'invalid profile parameters are never written')
  assert.ok(Object.keys(Config.dict).includes(ITERATION_PROFILES_FIELD))
})
