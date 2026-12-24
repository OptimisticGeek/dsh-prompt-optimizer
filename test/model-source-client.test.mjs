import test from 'node:test'
import assert from 'node:assert/strict'
import { requestReasoningEfforts } from '../src/client/api.js'
import { checkSettingsDraft, createSettingsDraft } from '../src/client/settings-draft.js'

const freshValue = () => ({ optimizeBeforeSend: false })

test('the draft defaults the model source to auxiliary and keeps a saved primary choice', () => {
  assert.equal(createSettingsDraft(freshValue()).modelSource, 'auxiliary')
  assert.equal(createSettingsDraft({ ...freshValue(), modelSource: 'primary' }).modelSource, 'primary')
  assert.equal(createSettingsDraft({ ...freshValue(), modelSource: ' PRIMARY ' }).modelSource, 'primary')
  assert.equal(createSettingsDraft({ ...freshValue(), modelSource: 'bogus' }).modelSource, 'auxiliary', 'a corrupted saved value follows the default instead of blocking the page')
})

test('staging a model-source change produces one atomic set operation before the effort operation', () => {
  const draft = createSettingsDraft(freshValue())
  assert.equal(checkSettingsDraft(freshValue(), draft).dirty, false)
  draft.modelSource = 'primary'
  const checked = checkSettingsDraft(freshValue(), draft)
  assert.equal(checked.dirty, true)
  assert.deepEqual(checked.ops, [{ op: 'set', path: ['modelSource'], value: 'primary' }])
  assert.equal(checked.normalized.modelSource, 'primary')
  assert.equal(checked.baseline.modelSource, 'auxiliary')
  draft.reasoningEffort = 'off'
  const both = checkSettingsDraft(freshValue(), draft)
  assert.deepEqual(both.ops.map(op => op.path[0]), ['modelSource', 'reasoningEffort'], 'the source precedes the effort it selects tiers for')
})

test('requestReasoningEfforts forwards the optional model-source metadata and ignores its absence', async () => {
  const withMeta = async () => Response.json({
    ok: true,
    model: { provider: 'aux-provider', id: 'aux-model', name: 'Aux' },
    efforts: [{ id: 'low' }],
    modelSource: 'auxiliary',
    effectiveSource: 'auxiliary',
    auxiliaryAvailable: true,
  })
  const result = await requestReasoningEfforts({}, undefined, withMeta)
  assert.equal(result.modelSource, 'auxiliary')
  assert.equal(result.effectiveSource, 'auxiliary')
  assert.equal(result.auxiliaryAvailable, true)

  const withoutMeta = async () => Response.json({ ok: true, model: { provider: 'p', id: 'm' }, efforts: [] })
  const legacy = await requestReasoningEfforts({}, undefined, withoutMeta)
  assert.deepEqual(Object.keys(legacy).sort(), ['efforts', 'model'], 'an older Host payload keeps the previous safe shape')
})
