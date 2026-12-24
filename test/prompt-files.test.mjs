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

test('prompt directory holds readable UTF-8 assets and every pure Markdown role file derives its fields from the file', async () => {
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
  assert.equal(smartRaw.includes('{{scenes}}'), true, 'the compatibility placeholder is present in the editable template')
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
    assert.equal(raw.startsWith('---'), false, group.id + '_default.md has no YAML front matter')
    assert.equal(/^(id|label|description|triggers):/mu.test(raw), false, group.id + '_default.md has no metadata keys')
    assert.deepEqual(parsed, { id: group.id, label: group.label, description: group.description, prompt: group.prompt })
    assert.equal(parsed.id, group.id, 'id comes from the filename')
    assert.ok(raw.startsWith('## ' + group.label + '\n> ' + group.description + '\n\n'), 'name is the ## heading and description is the blockquote directly below it')
    assert.ok(raw.endsWith(group.prompt + '\n'), 'remaining pure Markdown is stored as guidance')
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

test('Host runtime reads edited pure Markdown role files from DSH_PROMPT_DIR even when strategy and structure differ', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dsh-prompt-files-'))
  try {
    await cp(promptDir, temp, { recursive: true })
    const alternateSmart = 'ALT_SMART_HEAD：直接输出一段可发送的短句，不列章节。\n\n{{scenes}}\n\nALT_SMART_TAIL 保留变量 {字面量}。'
    await writeFile(path.join(temp, 'smart_default.md'), alternateSmart, 'utf8')
    const alternateRole = [
      '## 文件替代角色',
      '> 另一个摘要。',
      '',
      '这是完全不同结构、长度和措辞的策略，只有一段。CUSTOM_DEV_FILE_MARKER',
      '',
    ].join('\n')
    await writeFile(path.join(temp, 'dev_default.md'), alternateRole, 'utf8')
    const script = [
      'const src = await import(' + JSON.stringify(providerUrl) + ')',
      'const built = await import(' + JSON.stringify(builtUrl) + ')',
      'const groups = src.getBuiltinPromptGroups()',
      'const devGroup = groups.find(g => g.id === "dev")',
      'const smartPrompt = src.DEFAULT_SMART_PROMPT',
      'const explicit = src.buildOptimizationSystemPrompt({ smartPrompt, groups, groupId: "dev" })',
      'const smart = src.buildOptimizationSystemPrompt({ smartPrompt, groups })',
      'const builtProfile = built.currentOptimizationProfile({ selectedGroupId: "dev", systemPrompt: "", groupsJson: "" }, "dev")',
      'console.log(JSON.stringify({ smartPrompt, dev: devGroup.prompt, devMeta: { label: devGroup.label, description: devGroup.description, keys: Object.keys(devGroup) }, explicit, smart, userExplicit: src.buildOptimizationUserPrompt("原话", { smartPrompt }), built: builtProfile.systemPrompt, builtLabel: builtProfile.group.label }))',
    ].join('; ')
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, env: { ...process.env, DSH_PROMPT_DIR: temp }, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    const seen = JSON.parse(result.stdout.trim().split('\n').at(-1))
    assert.ok(seen.smartPrompt.includes('ALT_SMART_HEAD') && seen.smartPrompt.includes('ALT_SMART_TAIL'))
    assert.equal(seen.smartPrompt.includes('## Role'), false, 'a strategy without RISEN headings is valid')
    assert.equal(seen.smartPrompt.includes('{{input}}') || seen.smartPrompt.includes('## 待优化原文'), false)
    assert.ok(seen.dev.includes('CUSTOM_DEV_FILE_MARKER') && seen.dev.length < 100)
    assert.equal(seen.devMeta.label, '文件替代角色')
    assert.equal(seen.devMeta.description, '另一个摘要。')
    assert.deepEqual(seen.devMeta.keys, ['id', 'label', 'description', 'prompt', 'enabled'])
    assert.ok(seen.explicit.includes('ALT_SMART_HEAD') && seen.explicit.includes('CUSTOM_DEV_FILE_MARKER'))
    assert.equal(seen.explicit.includes('{{scenes}}') || seen.explicit.includes('{{input}}'), false, 'no unresolved placeholder in rendered system prompt')
    assert.equal(seen.userExplicit, '## 待优化原文\n\n原话', 'the code-owned suffix wraps raw input regardless of strategy')
    assert.ok(seen.smart.includes('ALT_SMART_TAIL') && seen.smart.includes('### 文件替代角色\n> 另一个摘要。\n\n这是完全不同结构'))
    assert.equal(seen.smart.includes('触发条件：'), false)
    assert.equal(seen.smart.split('### 文件替代角色').length - 1, 1, 'smart injects the edited built-in role once')
    assert.equal((seen.smart.match(/^### /gm) || []).length, BUILTIN_SCENE_IDS.length, 'smart injects every unchanged built-in role alongside the edited one')
    assert.equal(seen.builtLabel, '文件替代角色')
    assert.equal(seen.built, seen.explicit, 'built Host entry uses the same runtime-loaded files')
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('invalid pure Markdown role formats fail fast with actionable errors, without judging policy content', () => {
  const good = loadPromptAssets()
  const validRole = ['## 测试角色', '> 说明', '', '正文。'].join('\n')
  const assets = { ...good, sceneFiles: { ...good.sceneFiles, dev: validRole } }
  const variants = overrides => createPromptKit({ ...assets, ...overrides })
  assert.doesNotThrow(() => createPromptKit(assets))
  assert.throws(() => variants({ smartDefault: '  \n' }), /smart_default\.md: smart prompt is empty/)
  assert.throws(() => createPromptKit(), /smart_default\.md: smart prompt is empty/)
  assert.throws(() => variants({ sceneFiles: { ...assets.sceneFiles, dev: '' } }), /dev_default\.md: role file is empty or missing/)
  const changed = text => variants({ sceneFiles: { ...assets.sceneFiles, dev: text } })
  assert.throws(() => changed('---\nid: dev\n---\n## 测试角色\n> 说明\n\n正文。'), /dev_default\.md: expected a "## 职业名" heading on line 1/)
  assert.throws(() => changed(validRole.replace('## 测试角色', '测试角色')), /dev_default\.md: expected a "## 职业名" heading on line 1/)
  assert.throws(() => changed(validRole.replace('> 说明\n', '')), /dev_default\.md: expected a "> 功能说明" blockquote directly below "## 测试角色"/)
  assert.throws(() => changed(validRole.replace('> 说明', '>')), /dev_default\.md: blockquote description must not be empty/)
  assert.throws(() => changed(validRole.replace('> 说明\n\n', '> 说明\n')), /dev_default\.md: leave one blank line after the blockquote description/)
  assert.throws(() => changed('## 测试角色\n> 说明\n\n'), /dev_default\.md: role guidance after the blockquote description is empty/)
  const longLabel = '这是一个超过二十四个字符长度限制的职业名称用来测试校验'
  assert.throws(() => changed(`## ${longLabel}\n> 说明\n\n正文。`), /dev_default\.md: label exceeds 24 characters/)
  assert.throws(() => changed(`## 测试角色\n> ${'长'.repeat(121)}\n\n正文。`), /dev_default\.md: description exceeds 120 characters/)
  assert.throws(() => changed(`## 测试角色\n> 说明\n\n${'长'.repeat(8001)}`), /dev_default\.md: prompt exceeds 8000 characters/)
  assert.doesNotThrow(() => changed('## 测试角色一\n> 第一行说明。\n> 第二行说明。\n\n第一行正文。\n第二行正文。'))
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
  const customGroups = [{ id: 'x', label: 'X角色', description: '', prompt: '正文保留 {{basePrompt}} {{input}} 字面量' }]
  const sys = kit.buildOptimizationSystemPrompt({ smartPrompt: customPrompt, groups: customGroups })
  assert.equal(sys, '自定义智能提示词 ### X角色\n\n正文保留 {{basePrompt}} {{input}} 字面量' + '\n\n' + kit.REFINEMENT_RULES, 'role values are inserted once, literal braces stay untouched, and the refinement clause closes the prompt')
  const user = kit.buildOptimizationUserPrompt('原文 {{input}} $& 引号“保留”', { smartPrompt: customPrompt })
  assert.equal(user, '## 待优化原文\n\n原文 {{input}} $& 引号“保留”', 'user text is appended byte for byte without second-pass substitution')
  const explicitUser = kit.buildOptimizationUserPrompt('X {{roleLabel}}', { smartPrompt: '没有注入段的自定义规则' })
  assert.equal(explicitUser, '## 待优化原文\n\nX {{roleLabel}}')
  const emptyRoles = kit.buildOptimizationSystemPrompt({ smartPrompt: customPrompt, groups: [] })
  assert.equal(emptyRoles.includes('{{scenes}}'), false)
  assert.ok(emptyRoles.startsWith('自定义智能提示词'))
})

test('source and built Host do not embed prompt bodies; browser bundle carries the current editable smart prompt and pure Markdown roles', async () => {
  const source = await readFile(path.join(root, 'src', 'shared', 'prompt.js'), 'utf8')
  const hostBundle = await readFile(path.join(root, 'index.js'), 'utf8')
  const smartNeedle = longestWordRun(DEFAULT_SMART_PROMPT)
  const roleNeedle = longestWordRun(DEFAULT_PROMPT_GROUPS[0].prompt)
  const expertNeedle = longestWordRun(DEFAULT_EXPERT_PROMPT)
  for (const [label, needle] of [['smart prompt', smartNeedle], ['role prompt', roleNeedle], ['expert prompt', expertNeedle]]) {
    if (needle === '') continue
    assert.equal(source.includes(needle), false, 'shared logic must not embed the current ' + label + ' body')
    assert.equal(hostBundle.includes(needle), false, 'Host bundle must load the current ' + label + ' from files')
  }
  const browserAssets = await readFile(path.join(root, 'src', 'client', 'prompt-assets.browser.js'), 'utf8')
  for (const removed of ['scene_template', 'smart_template', 'base_default']) assert.equal(browserAssets.includes(removed), false, 'browser loader only imports the merged smart prompt and roles: ' + removed)
  const clientBundle = await readFile(path.join(root, 'client.js'), 'utf8')
  assert.ok(clientBundle.includes('{{scenes}}') && clientBundle.includes('{{input}}') && clientBundle.includes('## 待优化原文'), 'browser text modules include template markers')
  if (smartNeedle !== '') assert.ok(clientBundle.includes(smartNeedle), 'browser bundle includes a run from the current smart prompt')
  if (roleNeedle !== '') assert.ok(clientBundle.includes(roleNeedle), 'browser bundle includes a run from the current role prompt')
  assert.ok(clientBundle.includes('## 代码匠人') && clientBundle.includes('> 把开发、实现、重构或评审代码的请求'), 'browser bundle preserves pure Markdown role files for parsing and preview')
  assert.equal(clientBundle.includes('triggers:'), false, 'browser bundle no longer embeds YAML trigger metadata')
  for (const removed of ['scene_template', 'smart_template', 'base_default']) assert.equal(clientBundle.includes(removed), false, 'browser bundle contains no template file references: ' + removed)
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('prompt'), 'packaged artifact includes prompt directory')
})
