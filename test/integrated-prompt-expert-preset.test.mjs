import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const read = path => readFile(new URL(path, root), 'utf8')

test('the main bundle patch registers the inline optimizer and the optional prompt-expert agent preset together', async () => {
  const patch = await read('cordis.patch.yml')
  assert.equal((patch.match(/^- insert:\s*$/gm) || []).length, 1, 'one insert list keeps declaration order deterministic')
  const optimizerAt = patch.indexOf('    - id: dsh-prompt-optimizer\n      name: \'dsh-prompt-optimizer\'')
  const presetAt = patch.indexOf('    - id: preset-prompt-expert\n      name: \'@deepseek-ai/dsh-agent-preset\'')
  assert.ok(optimizerAt >= 0, 'inline optimizer row remains registered by the main bundle')
  assert.ok(presetAt > optimizerAt, 'prompt-expert preset is registered inside the same main bundle insert list')
  assert.equal((patch.match(/^    - id: preset-prompt-expert$/gm) || []).length, 1, 'preset row appears once')
  for (const expected of [
    '        id: prompt-expert',
    '        name: 提示词专家',
    '        order: 40',
    "          - id: persona\n            name: '@deepseek-ai/dsh-persona'",
    '              prefix: |-',
    "          - id: tool-ask-user\n            name: '@deepseek-ai/dsh-tool-ask-user'",
  ]) {
    assert.ok(patch.includes(expected), expected)
  }
  const persona = patch.slice(patch.indexOf('              prefix: |-'), patch.indexOf('          - id: agent-instructions'))
  assert.equal((persona.match(/\{\{/g) || []).length, 0, 'integrated persona contains no unregistered double-brace prompt variables')
  assert.ok(persona.includes('config.json') && persona.includes('schema_version": "2.0"'), 'integrated persona keeps the slim core-demands snapshot rules')
})

test('the package ships the integrated preset docs and no standalone preset manifest remains', async () => {
  const raw = await read('package.json')
  const pkg = JSON.parse(raw)
  assert.equal(pkg.name, 'dsh-prompt-optimizer')
  assert.equal(pkg.version, '1.2.0')
  assert.ok(pkg.files.includes('presets'), 'package files include the integrated preset documentation')
  const readme = await read('presets/prompt-expert/README.md')
  assert.ok(readme.includes('主插件 **dsh-prompt-optimizer** 自带的可选 DSH 会话模式'))
  assert.ok(readme.includes('../../cordis.patch.yml'))
  assert.equal(readme.includes('](./package.json)') || readme.includes('](./cordis.patch.yml)'), false, 'docs no longer point at vanished standalone-bundle files')
  for (const removed of ['prompt-expert-preset/package.json', 'prompt-expert-preset/cordis.patch.yml', 'prompt-expert-preset/locale/zh.json', 'prompt-expert-preset/icon.svg']) {
    await assert.rejects(access(new URL(removed, root)), removed + ' must be migrated or removed')
  }
})
