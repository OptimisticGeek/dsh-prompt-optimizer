import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { access, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createPromptKit, normalizePromptAsset, parseScenePromptFile } from '../src/shared/prompt.js'
import {
  BUILTIN_SCENE_IDS, DEFAULT_EXPERT_PROMPT, DEFAULT_PROMPT_GROUPS, DEFAULT_SMART_PROMPT, PROMPT_DIRECTORY, PROMPT_FILES,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, loadPromptAssets,
} from '../src/host/prompt-files.js'
import { MAX_EXPERT_PROMPT_CHARS, normalizeExpertPrompt, resolveExpertPrompt } from '../src/shared/expert-prompt.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const promptDir = path.join(root, 'prompt')
const providerUrl = pathToFileURL(path.join(root, 'src', 'host', 'prompt-files.js')).href
const builtUrl = pathToFileURL(path.join(root, 'index.js')).href

function longestWordRun(text) {
  return [...String(text).matchAll(/[A-Za-z0-9\u4e00-\u9fff]{8,}/gu)].map(match => match[0]).sort((a, b) => b.length - a.length)[0] ?? ''
}

test('prompt directory holds readable UTF-8 assets and parsed scene metadata satisfies the file format contract', async () => {
  assert.equal(PROMPT_DIRECTORY, promptDir)
  assert.equal(PROMPT_FILES.smart, 'smart_default.md')
  assert.equal(PROMPT_FILES.expert, 'expert_default.md')
  assert.deepEqual(Object.keys(PROMPT_FILES).sort(), ['expert', 'scenes', 'smart'])
  assert.deepEqual(Object.keys(PROMPT_FILES.scenes), [...BUILTIN_SCENE_IDS])
  for (const id of BUILTIN_SCENE_IDS) assert.equal(PROMPT_FILES.scenes[id], id + '_default.md')
  const expected = [PROMPT_FILES.smart, PROMPT_FILES.expert, ...Object.values(PROMPT_FILES.scenes)]
  for (const name of expected) {
    const file = path.join(promptDir, name)
    await access(file)
    const raw = await readFile(file, 'utf8')
    assert.ok(raw.trim().length > 0, name + ' is non-empty')
    assert.equal(raw.includes('\uFFFD'), false, name + ' decodes as UTF-8')
  }
  for (const removed of ['base_default.md', 'scene_template.md', 'smart_template.md']) {
    await assert.rejects(access(path.join(promptDir, removed)), removed + ' must not exist')
  }
  const smartRaw = await readFile(path.join(promptDir, PROMPT_FILES.smart), 'utf8')
  assert.equal(normalizePromptAsset(smartRaw), DEFAULT_SMART_PROMPT)
  assert.ok(DEFAULT_SMART_PROMPT.length > 0)
  assert.equal(smartRaw.includes('{{scenes}}'), true, 'scene placeholder is present in the editable template')
  assert.equal(smartRaw.includes('{{input}}'), false, 'input placeholder belongs only to the code-owned suffix')
  assert.equal(/^##[ \t]+待优化(?:正文|原文)[ \t]*$/mu.test(normalizePromptAsset(smartRaw)), false, 'editable rule files do not own the input section')
  const expertRaw = await readFile(path.join(promptDir, PROMPT_FILES.expert), 'utf8')
  assert.equal(normalizeExpertPrompt(expertRaw), DEFAULT_EXPERT_PROMPT)
  assert.ok(DEFAULT_EXPERT_PROMPT.length > 0)
  assert.equal(resolveExpertPrompt('', DEFAULT_EXPERT_PROMPT), DEFAULT_EXPERT_PROMPT)
  assert.equal(resolveExpertPrompt('  我的自定义专家规则  ', DEFAULT_EXPERT_PROMPT), '我的自定义专家规则')
  for (const group of DEFAULT_PROMPT_GROUPS) {
    const raw = await readFile(path.join(promptDir, PROMPT_FILES.scenes[group.id]), 'utf8')
    const parsed = parseScenePromptFile(group.id, raw)
    assert.equal(raw.includes('{{'), false, group.id + '_default.md is plain prompt text without template placeholders')
    assert.equal(parsed.id, group.id)
    assert.equal(parsed.label, group.label, 'name comes from the front matter')
    assert.equal(parsed.description, group.description, 'summary comes from the front matter')
    assert.deepEqual(parsed.triggers, [...group.triggers], 'triggers come from the front matter list')
    assert.equal(parsed.prompt, group.prompt, 'prompt body comes from the same scene file')
    assert.ok(parsed.prompt.startsWith('## ' + group.label + '\n\n'), group.id + '_default.md declares its scene with its matching ## heading')
    assert.ok(raw.includes('\n---\n\n## ' + group.label + '\n\n'), 'metadata is separated from the prompt body by one blank line')
    assert.equal(typeof group.enabled, 'boolean')
  }
  assert.ok(DEFAULT_PROMPT_GROUPS.every(group => group.prompt.length > 0) && DEFAULT_SMART_PROMPT.length > 0)
})

test('the expert persona asset is non-empty normalized text inside only the technical storage limit', async () => {
  const raw = await readFile(path.join(promptDir, PROMPT_FILES.expert), 'utf8')
  assert.ok(DEFAULT_EXPERT_PROMPT.length > 0 && DEFAULT_EXPERT_PROMPT.length <= MAX_EXPERT_PROMPT_CHARS)
  assert.equal(normalizeExpertPrompt(raw.replace(/\n/g, '\r\n')), DEFAULT_EXPERT_PROMPT, 'line endings normalize without rewriting the policy')
  assert.equal(normalizeExpertPrompt(`\uFEFF  ${raw}  `), DEFAULT_EXPERT_PROMPT)
  // No heading list, keyword list, fixed length range, hash snapshot or quality wording is asserted here.
})

test('Host runtime reads edited prompt files from DSH_PROMPT_DIR even when the strategy and structure are entirely different', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dsh-prompt-files-'))
  try {
    await cp(promptDir, temp, { recursive: true })
    const alternateSmart = 'ALT_SMART_HEAD：直接输出一段可发送的短句，不列章节。\n\n{{scenes}}\n\nALT_SMART_TAIL 保留变量 {字面量}。'
    await writeFile(path.join(temp, 'smart_default.md'), alternateSmart, 'utf8')
    const alternateScene = [
      '---',
      'id: dev',
      'label: 文件替代场景',
      'description: 另一个摘要。',
      'triggers:',
      '  - 文件触发甲',
      '  - 文件触发乙',
      '---',
      '',
      '## 文件替代场景',
      '',
      '这是完全不同结构、长度和措辞的策略，只有一段。CUSTOM_DEV_FILE_MARKER',
      '',
    ].join('\n')
    await writeFile(path.join(temp, 'dev_default.md'), alternateScene, 'utf8')
    const script = [
      'const src = await import(' + JSON.stringify(providerUrl) + ')',
      'const built = await import(' + JSON.stringify(builtUrl) + ')',
      'const groups = src.getBuiltinPromptGroups()',
      'const devGroup = groups.find(g => g.id === "dev")',
      'const smartPrompt = src.DEFAULT_SMART_PROMPT',
      'const explicit = src.buildOptimizationSystemPrompt({ smartPrompt, groups, groupId: "dev" })',
      'const smart = src.buildOptimizationSystemPrompt({ smartPrompt, groups })',
      'const builtProfile = built.currentOptimizationProfile({ selectedGroupId: "dev", systemPrompt: "", groupsJson: "" }, "dev")',
      'console.log(JSON.stringify({ smartPrompt, dev: devGroup.prompt, devMeta: { label: devGroup.label, description: devGroup.description, triggers: devGroup.triggers }, explicit, smart, userExplicit: src.buildOptimizationUserPrompt("原话", { smartPrompt }), userSmart: src.buildOptimizationUserPrompt("原话", { smartPrompt }), built: builtProfile.systemPrompt, builtLabel: builtProfile.group.label }))',
    ].join('; ')
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, env: { ...process.env, DSH_PROMPT_DIR: temp }, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    const seen = JSON.parse(result.stdout.trim().split('\n').at(-1))
    assert.ok(seen.smartPrompt.includes('ALT_SMART_HEAD') && seen.smartPrompt.includes('ALT_SMART_TAIL'))
    assert.equal(seen.smartPrompt.includes('## Role'), false, 'a strategy without RISEN headings is valid')
    assert.equal(seen.smartPrompt.includes('{{input}}') || seen.smartPrompt.includes('## 待优化原文'), false)
    assert.ok(seen.dev.includes('CUSTOM_DEV_FILE_MARKER') && seen.dev.length < 100)
    assert.equal(seen.devMeta.label, '文件替代场景')
    assert.equal(seen.devMeta.description, '另一个摘要。')
    assert.deepEqual(seen.devMeta.triggers, ['文件触发甲', '文件触发乙'])
    assert.ok(seen.explicit.includes('ALT_SMART_HEAD') && seen.explicit.includes('CUSTOM_DEV_FILE_MARKER'))
    assert.equal(seen.explicit.includes('{{scenes}}') || seen.explicit.includes('{{input}}'), false, 'no unresolved placeholder in rendered system prompt')
    assert.equal(seen.userExplicit, '## 待优化原文\n\n原话', 'the code-owned suffix wraps raw input regardless of strategy')
    assert.ok(seen.smart.includes('ALT_SMART_TAIL') && seen.smart.includes('### 文件替代场景\n\n触发条件：\n- 文件触发甲'))
    assert.equal(seen.smart.split('### ').length - 1, 1, 'smart injects the edited built-in scene once')
    assert.equal(seen.builtLabel, '文件替代场景')
    assert.equal(seen.built, seen.explicit, 'built Host entry uses the same runtime-loaded files')
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('invalid or incomplete prompt/scene formats fail fast with actionable errors, without judging policy content', () => {
  const good = loadPromptAssets()
  const validScene = [
    '---',
    'id: dev',
    'label: 测试场景',
    'description: 说明',
    'triggers:',
    '  - 触发一',
    '---',
    '',
    '## 测试场景',
    '',
    '正文。',
  ].join('\n')
  const assets = { ...good, sceneFiles: { ...good.sceneFiles, dev: validScene } }
  const variants = overrides => createPromptKit({ ...assets, ...overrides })
  assert.doesNotThrow(() => createPromptKit(assets))
  assert.throws(() => variants({ smartDefault: '  \n' }), /smart_default\.md: smart prompt is empty/)
  assert.throws(() => createPromptKit(), /smart_default\.md: smart prompt is empty/)
  assert.throws(() => variants({ sceneFiles: { ...assets.sceneFiles, dev: '' } }), /dev_default\.md: scene file is empty or missing/)
  const changed = text => variants({ sceneFiles: { ...assets.sceneFiles, dev: text } })
  assert.throws(() => changed('## 测试场景\n\n正文'), /dev_default\.md: expected YAML front matter starting with ---/)
  assert.throws(() => changed(validScene.replace('id: dev', 'id: req')), /dev_default\.md: front matter id "req" must match filename code "dev"/)
  assert.throws(() => changed(validScene.replace(/^label: .*\n/mu, '')), /dev_default\.md: front matter field label is required/)
  assert.throws(() => changed(validScene.replace(/^description: .*\n/mu, '')), /dev_default\.md: front matter field description is required/)
  assert.throws(() => changed(validScene.replace('triggers:\n', 'owner: someone\ntriggers:\n')), /dev_default\.md: unknown front matter field owner/)
  assert.throws(() => changed(validScene.replace('triggers:\n', 'triggers: []\n')), /triggers must be a YAML block list/)
  assert.throws(() => changed(validScene.replace(/^  - .*\n/gmu, '')), /triggers must contain at least one list item/)
  assert.throws(() => changed(validScene.replace('## 测试场景', '## 别的名字')), /dev_default\.md: scene prompt must start with its heading "## 测试场景" matching label/)
  assert.throws(() => changed(validScene.replace('---\n\n## 测试场景', '---\n## 测试场景')), /dev_default\.md: leave one blank line between front matter and the scene heading/)
  assert.throws(() => changed(validScene.replace('label: 测试场景', 'label: 这是一个超过二十四个字符长度限制的场景名称用来测试校验').replace('## 测试场景', '## 这是一个超过二十四个字符长度限制的场景名称用来测试校验')), /dev_default\.md: label exceeds 24 characters/)
  assert.throws(() => changed(validScene.replace('  - 触发一', '  - ' + '超长触发条件'.repeat(70))), /triggers exceed 360 characters in total/)
  const smart = assets.smartDefault
  const changedSmart = text => variants({ smartDefault: text })
  assert.throws(() => changedSmart(smart + '\n\n## 待优化原文\n\n{{input}}'), /smart_default\.md: remove the editable input section; "## 待优化原文" is appended automatically by code/)
  assert.throws(() => changedSmart(smart + '\n\n## 待优化正文\n\n{{input}}'), /smart_default\.md: remove the editable input section; "## 待优化原文" is appended automatically by code/, 'old input heading is rejected in a new default file')
  assert.throws(() => changedSmart(smart.replace('{{scenes}}', '{{scenes}}\n\n{{input}}')), /smart_default\.md system: unknown placeholder \{\{input\}\}/, 'input placeholder is not allowed in the rules file')
  assert.throws(() => changedSmart(smart.replace('{{scenes}}', '')), /smart_default\.md system: missing required placeholder \{\{scenes\}\}/)
  assert.throws(() => changedSmart(smart.replace('{{scenes}}', '{{sceneList}}')), /smart_default\.md system: unknown placeholder \{\{sceneList\}\}/)
  assert.throws(() => changedSmart(smart + '\n\n{{input}}'), /smart_default\.md system: unknown placeholder \{\{input\}\}/)
})

test('asset normalization and placeholder substitution never reinterpret prompt or user text', () => {
  assert.equal(normalizePromptAsset('\uFEFF\r\n  第一行  \r\n\r\n第二行\r\n'), '第一行  \n\n第二行')
  const good = loadPromptAssets()
  assert.equal(normalizePromptAsset(good.smartDefault), DEFAULT_SMART_PROMPT)
  const kit = createPromptKit(good)
  const customPrompt = '自定义智能提示词 {{scenes}}\n\n## 待优化正文\n\n{{input}}'
  const customGroups = [{ id: 'x', label: 'X场景', prompt: '正文保留 {{basePrompt}} {{input}} 字面量' }]
  const sys = kit.buildOptimizationSystemPrompt({ smartPrompt: customPrompt, groups: customGroups })
  assert.equal(sys, '自定义智能提示词 ### X场景\n\n侧重点：\n\n正文保留 {{basePrompt}} {{input}} 字面量', 'scene values are inserted once and their literal braces stay untouched')
  const user = kit.buildOptimizationUserPrompt('原文 {{input}} $& 引号“保留”', { smartPrompt: customPrompt })
  assert.equal(user, '## 待优化原文\n\n原文 {{input}} $& 引号“保留”', 'user text is appended byte for byte without second-pass substitution')
  const explicitUser = kit.buildOptimizationUserPrompt('X {{sceneLabel}}', { smartPrompt: '没有注入段的自定义规则' })
  assert.equal(explicitUser, '## 待优化原文\n\nX {{sceneLabel}}')
  const emptyScenes = kit.buildOptimizationSystemPrompt({ smartPrompt: customPrompt, groups: [] })
  assert.equal(emptyScenes.includes('{{scenes}}'), false)
  assert.ok(emptyScenes.startsWith('自定义智能提示词'))
})

test('source and built Host do not embed prompt bodies; browser bundle carries the current editable smart prompt and full scene text', async () => {
  const source = await readFile(path.join(root, 'src', 'shared', 'prompt.js'), 'utf8')
  const hostBundle = await readFile(path.join(root, 'index.js'), 'utf8')
  const smartNeedle = longestWordRun(DEFAULT_SMART_PROMPT)
  const sceneNeedle = longestWordRun(DEFAULT_PROMPT_GROUPS[0].prompt)
  const expertNeedle = longestWordRun(DEFAULT_EXPERT_PROMPT)
  for (const [label, needle] of [['smart prompt', smartNeedle], ['scene prompt', sceneNeedle], ['expert prompt', expertNeedle]]) {
    if (needle === '') continue
    assert.equal(source.includes(needle), false, 'shared logic must not embed the current ' + label + ' body')
    assert.equal(hostBundle.includes(needle), false, 'Host bundle must load the current ' + label + ' from files')
  }
  const browserAssets = await readFile(path.join(root, 'src', 'client', 'prompt-assets.browser.js'), 'utf8')
  for (const removed of ['scene_template', 'smart_template', 'base_default']) assert.equal(browserAssets.includes(removed), false, 'browser loader only imports the merged smart prompt and scenes: ' + removed)
  const clientBundle = await readFile(path.join(root, 'client.js'), 'utf8')
  assert.ok(clientBundle.includes('{{scenes}}') && clientBundle.includes('{{input}}') && clientBundle.includes('## 待优化原文'), 'browser text modules include template markers')
  if (smartNeedle !== '') assert.ok(clientBundle.includes(smartNeedle), 'browser bundle includes a run from the current smart prompt')
  if (sceneNeedle !== '') assert.ok(clientBundle.includes(sceneNeedle), 'browser bundle includes a run from the current scene prompt')
  assert.ok(clientBundle.includes('triggers:') && clientBundle.includes('description:'), 'browser bundle preserves scene front matter for parsing/preview')
  for (const removed of ['scene_template', 'smart_template', 'base_default']) assert.equal(clientBundle.includes(removed), false, 'browser bundle contains no template file references: ' + removed)
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('prompt'), 'packaged artifact includes prompt directory')
})
