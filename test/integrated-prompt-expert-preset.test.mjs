import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const read = path => readFile(new URL(path, root), 'utf8')

test('the main bundle patch registers the inline optimizer and the optional prompt-expert agent preset together', async () => {
  const patch = await read('cordis.patch.yml')
  assert.equal((patch.match(/^- insert:\s*$/gm) || []).length, 1, 'one insert list keeps declaration order deterministic')
  const optimizerAt = patch.indexOf('    - id: dsh-prompt-optimizer\n      name: \'dsh-prompt-optimizer\'')
  const presetAt = patch.indexOf('    - id: preset-prompt-expert\n      name: \'dsh-prompt-optimizer/presets/prompt-expert\'')
  assert.ok(optimizerAt >= 0, 'inline optimizer row remains registered by the main bundle')
  assert.ok(presetAt > optimizerAt, 'prompt-expert preset is registered inside the same main bundle insert list')
  assert.equal((patch.match(/^    - id: preset-prompt-expert$/gm) || []).length, 1, 'preset row appears once')
  for (const expected of [
    '        id: prompt-expert',
    '        name: 提示词专家',
    '        description: 通过专业引导与一次只问一个问题的确认方式创作、优化和评审提示词，也能直接处理代码文件、修改现有代码并编写运行脚本；开发任务直接实施与验证。',
    '        order: 40',
    "          - id: persona\n            name: 'dsh-prompt-optimizer/presets/prompt-expert/persona'",
    "          - id: tool-fs\n            name: '@deepseek-ai/dsh-tool-fs'",
    "          - id: tool-fs-search\n            name: '@deepseek-ai/dsh-tool-fs-search'",
    "          - id: tool-pwsh\n            name: '@deepseek-ai/dsh-tool-pwsh'",
    "          - id: tool-bash\n            name: '@deepseek-ai/dsh-tool-bash'",
    "          - id: tool-jobs\n            name: '@deepseek-ai/dsh-tool-jobs'",
    "          - id: tool-ask-user\n            name: '@deepseek-ai/dsh-tool-ask-user'",
  ]) {
    assert.ok(patch.includes(expected), expected)
  }
  assert.equal(patch.includes("name: '@deepseek-ai/dsh-persona'"), false, 'persona no longer uses the static inline prefix')
  assert.equal(/prompt-expert-workflow|presets\/prompt-expert\/workflow|prompt_expert_workflow/.test(patch), false, 'the withdrawn workflow tool is not injected into the preset')
  assert.equal(/dsh-workflow-ptc|dsh-tool-workflow/.test(patch), false, 'the workflow packages retired in DSH 0.3.0-rc.3 are not referenced by the preset')
  assert.equal(/workflowEngine/.test(patch), false, 'the workflowEngine isolation that only served the retired workflow rows is removed')
})

test('the package ships the integrated preset docs and no standalone preset manifest remains', async () => {
  const raw = await read('package.json')
  const pkg = JSON.parse(raw)
  assert.equal(pkg.name, 'dsh-prompt-optimizer')
  assert.equal(pkg.version, '1.3.0')
  assert.ok(pkg.files.includes('presets'), 'package files include the integrated preset documentation')
  assert.equal(pkg.exports['./presets/prompt-expert'], './presets/prompt-expert/index.js')
  assert.equal(pkg.exports['./presets/prompt-expert/persona'], './presets/prompt-expert/persona.js')
  assert.equal(pkg.exports['./presets/prompt-expert/workflow'], undefined, 'the withdrawn workflow is not exported')
  assert.equal(pkg.exports['./presets/prompt-expert/locale/*.json'], './presets/prompt-expert/locale/*.json')
  assert.equal(pkg.exports['./presets/prompt-expert/icon'], './presets/prompt-expert/icon.svg')
  const readme = await read('presets/prompt-expert/README.md')
  assert.ok(readme.includes('主插件 **dsh-prompt-optimizer** 自带的可选 DSH 会话模式'))
  assert.ok(readme.includes('../../cordis.patch.yml'))
  assert.equal(readme.includes('](./package.json)') || readme.includes('](./cordis.patch.yml)'), false, 'docs no longer point at vanished standalone-bundle files')
  for (const removed of ['prompt-expert-preset/package.json', 'prompt-expert-preset/cordis.patch.yml', 'prompt-expert-preset/locale/zh.json', 'prompt-expert-preset/icon.svg', 'presets/prompt-expert/workflow.js', 'src/shared/prompt-expert-workflow.js', 'src/shared/iteration-policy.js', 'src/shared/test-plan.js']) {
    await assert.rejects(access(new URL(removed, root)), removed + ' must be removed with the withdrawn workflow')
  }
})

test('the integrated subpath plugin is self-contained and registers and disposes its declaration through Cordis symbols', async () => {
  const wrapper = await read('presets/prompt-expert/index.js')
  const code = wrapper.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.equal(/@deepseek-ai\/|require\s*\(|\bfrom\s+['"]|\bimport\s+['"]/.test(code), false, 'linked workspace entry has no bare package imports outside its own node_modules')
  const { default: Preset } = await import('../presets/prompt-expert/index.js')
  assert.equal(typeof Preset, 'function')
  assert.deepEqual(Preset.inject, ['agentPresets'])
  assert.equal(Preset[Symbol.for('cordis.group')], true, 'child annotations are preserved for the loader')

  const registrations = []
  const disposer = () => {}
  const config = { id: 'prompt-expert', name: '提示词专家', plugins: [{ id: 'persona', config: { literal: '!!js stays child-owned' } }] }
  const preset = new Preset({ agentPresets: { async register(value) { registrations.push(value); return disposer } } }, config)
  const iterator = preset[Symbol.for('cordis.init')]()
  assert.equal(typeof iterator.next, 'function')
  const step = await iterator.next()
  assert.equal(step.done, false)
  assert.equal(step.value, disposer, 'the registration disposer is yielded back to Cordis')
  assert.deepEqual(registrations, [config])
  await iterator.return?.()
})

test('the integrated subpath plugin provides localized display name, brief introduction and original icon', async () => {
  const zh = JSON.parse(await read('presets/prompt-expert/locale/zh.json'))
  const en = JSON.parse(await read('presets/prompt-expert/locale/en.json'))
  assert.equal(zh.meta.title, '提示词专家')
  assert.ok(zh.meta.description.includes('一次只问一个问题') && zh.meta.description.includes('专业引导'))
  assert.equal(/三节点|人工确认|工作流|免打扰/.test(zh.meta.description), false, 'retired workflow promises are not advertised')
  assert.ok(zh.meta.description.includes('代码文件') && zh.meta.description.includes('编写运行脚本'))
  assert.equal(en.meta.title, 'Prompt Expert')
  assert.ok(en.meta.description.length > 40 && en.meta.description.length < 260)
  assert.ok(en.meta.description.includes('one focused question at a time') && en.meta.description.includes('code files') && en.meta.description.includes('scripts'))
  assert.equal(/batched questions|confirmation gates|workflow/.test(en.meta.description), false)
  const icon = await read('presets/prompt-expert/icon.svg')
  assert.match(icon, /<svg[^>]*width="36"[^>]*height="36"[^>]*viewBox="0 0 36 36"/)
  assert.equal(/<script\b|<style\b|<image\b|<foreignObject\b|<text\b/i.test(icon), false)
})
