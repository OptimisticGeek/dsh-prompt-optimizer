import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { access, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createPromptKit, normalizePromptAsset } from '../src/shared/prompt.js'
import {
  BUILTIN_SCENES, DEFAULT_PROMPT_GROUPS, DEFAULT_SYSTEM_PROMPT, PROMPT_DIRECTORY, PROMPT_FILES,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, loadPromptAssets,
} from '../src/host/prompt-files.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const promptDir = path.join(root, 'prompt')
const providerUrl = pathToFileURL(path.join(root, 'src', 'host', 'prompt-files.js')).href
const builtUrl = pathToFileURL(path.join(root, 'index.js')).href

test('prompt directory holds one self-headed markdown scene per code, the base, and exactly two plain templates', async () => {
  assert.equal(PROMPT_DIRECTORY, promptDir)
  assert.equal(PROMPT_FILES.base, 'base_default.md')
  assert.deepEqual(Object.keys(PROMPT_FILES.scenes), BUILTIN_SCENES.map(s => s.id))
  for (const id of BUILTIN_SCENES.map(s => s.id)) assert.equal(PROMPT_FILES.scenes[id], id + '_default.md')
  assert.equal(PROMPT_FILES.sceneTemplate, 'scene_template.md')
  assert.equal(PROMPT_FILES.smartTemplate, 'smart_template.md')
  const expected = [PROMPT_FILES.base, ...Object.values(PROMPT_FILES.scenes), PROMPT_FILES.sceneTemplate, PROMPT_FILES.smartTemplate]
  for (const name of expected) {
    const file = path.join(promptDir, name)
    await access(file)
    const raw = await readFile(file, 'utf8')
    assert.ok(raw.trim().length > 0, name + ' is non-empty')
    assert.equal(raw.includes('{{') && name.endsWith('_default.md') && !name.startsWith('scene_') && !name.startsWith('smart_'), false, name + ' is plain prompt text without template placeholders')
  }
  for (const group of DEFAULT_PROMPT_GROUPS) {
    const raw = await readFile(path.join(promptDir, PROMPT_FILES.scenes[group.id]), 'utf8')
    assert.ok(raw.startsWith('## ' + group.label + '\n\n'), group.id + '_default.md declares its scene with a ## heading')
    assert.equal((raw.match(/^## /gm) || []).length, 1, group.id + ' has exactly one ## scene declaration')
    assert.equal(group.prompt, raw.replace(/^\uFEFF/u, '').replace(/\r\n?/g, '\n').trim(), 'runtime prompt equals the independent file')
  }
  assert.equal(DEFAULT_SYSTEM_PROMPT.startsWith('#'), false, 'base_default.md is the shared policy, not a scene')
  const scene = await readFile(path.join(promptDir, PROMPT_FILES.sceneTemplate), 'utf8')
  const smart = await readFile(path.join(promptDir, PROMPT_FILES.smartTemplate), 'utf8')
  for (const raw of [scene, smart]) {
    assert.equal(raw.includes('<!-- dsh:'), false, 'default templates are plain readable Markdown without HTML markers')
    assert.ok(raw.trim().split('\n').at(-1) === '"{{input}}"', 'last line is the quoted input placeholder in the user paragraph')
    assert.ok(raw.includes('改写末尾原文。'))
  }
  assert.ok(scene.includes('{{scenePrompt}}') && scene.includes('{{basePrompt}}'))
  assert.ok(smart.includes('{{scenes}}') && smart.includes('先看原话是在向 AI/助手要工作成果'), 'smart routing guidance lives in the editable template')
  assert.ok(promptDir.length > 0 && DEFAULT_PROMPT_GROUPS.every(g => g.prompt.length > 0) && DEFAULT_SYSTEM_PROMPT.length > 0)
})

test('Host runtime reads edited prompt and template files from DSH_PROMPT_DIR, including built index.js', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dsh-prompt-files-'))
  try {
    await cp(promptDir, temp, { recursive: true })
    const append = async (name, text) => writeFile(path.join(temp, name), (await readFile(path.join(temp, name), 'utf8')).trimEnd() + text + '\n', 'utf8')
    await append('base_default.md', '\n\nCUSTOM_BASE_FILE_MARKER')
    await append('req_default.md', ' CUSTOM_REQ_FILE_MARKER')
    const sceneFile = path.join(temp, 'scene_template.md')
    await writeFile(sceneFile, (await readFile(sceneFile, 'utf8')).replace('{{scenePrompt}}', '{{scenePrompt}}\n\nSCENE_TEMPLATE_FILE_MARKER').replace('改写末尾原文。', '请按文件场景模板改写。'), 'utf8')
    const smartFile = path.join(temp, 'smart_template.md')
    await writeFile(smartFile, (await readFile(smartFile, 'utf8')).replace('## 场景规则', '## 文件智能模板标记').replace('{{scenes}}', '{{scenes}}\n\nSMART_TEMPLATE_FILE_MARKER').replace('改写末尾原文。', '请按文件智能模板改写。'), 'utf8')
    const script = [
      'const src = await import(' + JSON.stringify(providerUrl) + ')',
      'const built = await import(' + JSON.stringify(builtUrl) + ')',
      'const groups = src.getBuiltinPromptGroups()',
      'const base = src.DEFAULT_SYSTEM_PROMPT',
      'const explicit = src.buildOptimizationSystemPrompt({ basePrompt: base, groups, groupId: "req" })',
      'const smart = src.buildOptimizationSystemPrompt({ basePrompt: base, groups })',
      'const builtProfile = built.currentOptimizationProfile({ selectedGroupId: "req", systemPrompt: "", groupsJson: "" }, "req")',
      'console.log(JSON.stringify({ base, req: groups.find(g => g.id === "req").prompt, explicit, smart, userExplicit: src.buildOptimizationUserPrompt("原话", { smart: false, sceneLabel: "需求拆解" }), userSmart: src.buildOptimizationUserPrompt("原话", { smart: true }), built: builtProfile.systemPrompt }))',
    ].join('; ')
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, env: { ...process.env, DSH_PROMPT_DIR: temp }, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    const seen = JSON.parse(result.stdout.trim().split('\n').at(-1))
    assert.ok(seen.base.endsWith('CUSTOM_BASE_FILE_MARKER'))
    assert.ok(seen.req.startsWith('## 需求拆解\n\n') && seen.req.endsWith('CUSTOM_REQ_FILE_MARKER'))
    assert.ok(seen.explicit.includes('CUSTOM_BASE_FILE_MARKER') && seen.explicit.includes('## 需求拆解\n\n') && seen.explicit.includes('CUSTOM_REQ_FILE_MARKER'))
    assert.ok(seen.explicit.includes('SCENE_TEMPLATE_FILE_MARKER'), 'concrete system comes from edited scene_template.md')
    assert.ok(seen.explicit.includes('{{basePrompt}}') === false && seen.explicit.includes('### 需求拆解') === false, 'no unresolved placeholder or duplicate synthetic title')
    assert.ok(seen.userExplicit.startsWith('请按文件场景模板改写。按“需求拆解”场景的侧重点改写。'))
    assert.ok(seen.smart.includes('## 文件智能模板标记') && seen.smart.includes('SMART_TEMPLATE_FILE_MARKER'), 'smart system comes from edited marker-free smart_template.md')
    assert.ok(seen.smart.includes('先看原话是在向 AI/助手要工作成果') && seen.smart.includes('## 需求拆解\n\n触发条件：'))
    assert.ok(seen.userSmart.startsWith('请按文件智能模板改写。'))
    assert.equal(seen.built, seen.explicit, 'built Host entry must use the same runtime-loaded files')
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('invalid or incomplete prompt templates fail fast with actionable errors', () => {
  const good = loadPromptAssets()
  const variants = overrides => createPromptKit({ ...good, ...overrides })
  assert.throws(() => variants({ baseDefault: '  \n' }), /base_default\.md: base prompt is empty/)
  assert.throws(() => variants({ sceneDefaults: { ...good.sceneDefaults, req: '' } }), /req_default\.md: scene prompt is empty or missing/)
  assert.throws(() => variants({ sceneTemplate: good.sceneTemplate.replace('{{scenePrompt}}', '') }), /scene_template\.md system: missing required placeholder \{\{scenePrompt\}\}/)
  assert.throws(() => variants({ smartTemplate: good.smartTemplate.replace('{{scenes}}', '{{sceneList}}') }), /smart_template\.md system: unknown placeholder \{\{sceneList\}\}/)
  assert.throws(() => variants({ smartTemplate: good.smartTemplate.replace('{{input}}', '') }), /smart_template\.md: cannot find the user paragraph containing \{\{input\}\}/)
  assert.throws(() => variants({ sceneTemplate: good.sceneTemplate.replace('按“{{sceneLabel}}”场景的侧重点改写。', '') }), /scene_template\.md user: missing required placeholder \{\{sceneLabel\}\}/)
  assert.throws(() => variants({ smartTemplate: 'SYSTEM WITHOUT BLANK LINE\n"{{input}}"' }), /needs a blank line between system text and the user paragraph/)
  assert.throws(() => variants({ sceneTemplate: '<!-- dsh:system -->\nONLY SYSTEM\n<!-- wrong -->' }), /expected exactly two sections in order/)
  assert.throws(() => createPromptKit(), /base_default\.md: base prompt is empty/)
})

test('asset normalization and placeholder substitution never reinterpret prompt or user text', () => {
  assert.equal(normalizePromptAsset('\uFEFF\r\n  第一行  \r\n\r\n第二行\r\n'), '第一行  \n\n第二行')
  const good = loadPromptAssets()
  assert.equal(normalizePromptAsset(good.baseDefault), DEFAULT_SYSTEM_PROMPT)
  const kit = createPromptKit(good)
  const customBase = '基础 {{scenes}} {{input}}'
  const customGroups = [{ id: 'x', label: 'X场景', prompt: '正文保留 {{basePrompt}} 字面量' }]
  const sys = kit.buildOptimizationSystemPrompt({ basePrompt: customBase, groups: customGroups })
  assert.ok(sys.includes(customBase))
  assert.ok(sys.includes('## X场景\n\n侧重点：\n\n正文保留 {{basePrompt}} 字面量'), 'heading-less custom prompts get one generated ## heading while literal placeholders stay untouched')
  assert.equal(sys.split('## X场景').length - 1, 1)
  assert.ok(!sys.includes('{{scenes}} 替换值'))
  const user = kit.buildOptimizationUserPrompt('原文 {{input}} $& 引号“保留”', { smart: true })
  assert.ok(user.endsWith('\n"原文 {{input}} $& 引号“保留”"'))
  const explicitUser = kit.buildOptimizationUserPrompt('X {{sceneLabel}}', { smart: false, sceneLabel: '标签' })
  assert.ok(explicitUser.includes('按“标签”场景的侧重点改写。'))
  assert.ok(explicitUser.endsWith('\n"X {{sceneLabel}}"'))
  const groups = kit.getBuiltinPromptGroups()
  assert.equal(kit.buildOptimizationSystemPrompt({ basePrompt: kit.DEFAULT_SYSTEM_PROMPT, groups: [] }), kit.DEFAULT_SYSTEM_PROMPT)
})

test('source and built Host no longer embed built-in prompt bodies; browser bundle receives the editable text', async () => {
  const source = await readFile(path.join(root, 'src', 'shared', 'prompt.js'), 'utf8')
  const hostBundle = await readFile(path.join(root, 'index.js'), 'utf8')
  for (const marker of ['你是文字与提示词优化器', '只交一份可直接使用的成品', '先看原话是在向 AI/助手要工作成果']) {
    assert.equal(source.includes(marker), false, 'shared logic must not embed prompt text: ' + marker)
    assert.equal(hostBundle.includes(marker), false, 'Host bundle must load prompt text from files: ' + marker)
  }
  const clientBundle = await readFile(path.join(root, 'client.js'), 'utf8')
  assert.ok(clientBundle.includes('只交一份可直接使用的成品') && clientBundle.includes('先看原话是在向 AI/助手要工作成果') && clientBundle.includes('{{scenePrompt}}') && clientBundle.includes('## 需求拆解'), 'browser text modules come from prompt files')
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('prompt'), 'packaged artifact includes prompt directory')
})
