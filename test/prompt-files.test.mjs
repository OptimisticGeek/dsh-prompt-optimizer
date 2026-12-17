import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { access, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createPromptKit, normalizePromptAsset, parseScenePromptFile } from '../src/shared/prompt.js'
import {
  BUILTIN_SCENE_IDS, DEFAULT_PROMPT_GROUPS, DEFAULT_SYSTEM_PROMPT, PROMPT_DIRECTORY, PROMPT_FILES,
  buildOptimizationSystemPrompt, buildOptimizationUserPrompt, loadPromptAssets,
} from '../src/host/prompt-files.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const promptDir = path.join(root, 'prompt')
const providerUrl = pathToFileURL(path.join(root, 'src', 'host', 'prompt-files.js')).href
const builtUrl = pathToFileURL(path.join(root, 'index.js')).href

test('prompt directory holds one self-headed markdown scene per code, the base, and exactly two plain templates', async () => {
  assert.equal(PROMPT_DIRECTORY, promptDir)
  assert.equal(PROMPT_FILES.base, 'base_default.md')
  assert.deepEqual(Object.keys(PROMPT_FILES.scenes), [...BUILTIN_SCENE_IDS])
  for (const id of BUILTIN_SCENE_IDS) assert.equal(PROMPT_FILES.scenes[id], id + '_default.md')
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
    const parsed = parseScenePromptFile(group.id, raw)
    assert.ok(raw.startsWith('---\nid: ' + group.id + '\nlabel: ' + group.label + '\n'), group.id + '_default.md starts with its own front matter')
    assert.equal(parsed.id, group.id)
    assert.equal(parsed.label, group.label, 'name comes from the scene file')
    assert.equal(parsed.description, group.description, 'summary comes from the scene file')
    assert.deepEqual(parsed.triggers, [...group.triggers], 'triggers come from the scene file')
    assert.equal(parsed.prompt, group.prompt, 'prompt body comes from the same scene file')
    assert.ok(parsed.prompt.startsWith('## ' + group.label + '\n\n'), group.id + '_default.md declares its scene with a ## heading')
    assert.equal((parsed.prompt.match(/^## /gm) || []).length, 1, group.id + ' has exactly one ## scene declaration')
    assert.ok(raw.includes('\n---\n\n## ' + group.label + '\n\n'), 'metadata is separated from the rendered prompt body')
  }
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(g => g.description), ['梳理或评审需求、PRD 与需求文档。', '设计或评审界面、交互与用户体验。', '实现、修改、重构或评审代码。', '设计、执行或评估软件测试与质量。', '部署发布、监控告警、故障恢复与稳定性。', '面向同事或领导的职场消息、回复与汇报沟通。'])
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
    const reqFile = path.join(temp, 'req_default.md')
    await writeFile(reqFile, (await readFile(reqFile, 'utf8')).replace('label: 需求拆解', 'label: 需求规划').replace('description: 梳理或评审需求、PRD 与需求文档。', 'description: 文件摘要标记。').replace('  - 要把模糊', '  - 文件触发标记：要把模糊').replace('## 需求拆解', '## 需求规划').trimEnd() + ' CUSTOM_REQ_FILE_MARKER\n', 'utf8')
    const sceneFile = path.join(temp, 'scene_template.md')
    await writeFile(sceneFile, (await readFile(sceneFile, 'utf8')).replace('{{scenePrompt}}', '{{scenePrompt}}\n\nSCENE_TEMPLATE_FILE_MARKER').replace('改写末尾原文。', '请按文件场景模板改写。'), 'utf8')
    const smartFile = path.join(temp, 'smart_template.md')
    await writeFile(smartFile, (await readFile(smartFile, 'utf8')).replace('## 场景规则', '## 文件智能模板标记').replace('{{scenes}}', '{{scenes}}\n\nSMART_TEMPLATE_FILE_MARKER').replace('改写末尾原文。', '请按文件智能模板改写。'), 'utf8')
    const script = [
      'const src = await import(' + JSON.stringify(providerUrl) + ')',
      'const built = await import(' + JSON.stringify(builtUrl) + ')',
      'const groups = src.getBuiltinPromptGroups()',
      'const reqGroup = groups.find(g => g.id === "req")',
      'const base = src.DEFAULT_SYSTEM_PROMPT',
      'const explicit = src.buildOptimizationSystemPrompt({ basePrompt: base, groups, groupId: "req" })',
      'const smart = src.buildOptimizationSystemPrompt({ basePrompt: base, groups })',
      'const builtProfile = built.currentOptimizationProfile({ selectedGroupId: "req", systemPrompt: "", groupsJson: "" }, "req")',
      'console.log(JSON.stringify({ base, req: reqGroup.prompt, reqMeta: { label: reqGroup.label, description: reqGroup.description, triggers: reqGroup.triggers }, explicit, smart, userExplicit: src.buildOptimizationUserPrompt("原话", { smart: false, sceneLabel: reqGroup.label }), userSmart: src.buildOptimizationUserPrompt("原话", { smart: true }), built: builtProfile.systemPrompt, builtLabel: builtProfile.group.label }))',
    ].join('; ')
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, env: { ...process.env, DSH_PROMPT_DIR: temp }, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    const seen = JSON.parse(result.stdout.trim().split('\n').at(-1))
    assert.ok(seen.base.endsWith('CUSTOM_BASE_FILE_MARKER'))
    assert.ok(seen.req.startsWith('## 需求规划\n\n') && seen.req.endsWith('CUSTOM_REQ_FILE_MARKER'))
    assert.equal(seen.reqMeta.label, '需求规划', 'renamed label is read from the edited scene file')
    assert.equal(seen.reqMeta.description, '文件摘要标记。', 'edited summary is read from the same file')
    assert.ok(seen.reqMeta.triggers[0].startsWith('文件触发标记：') && seen.reqMeta.triggers.length === 2, 'edited triggers are read from the same file')
    assert.equal(seen.builtLabel, '需求规划', 'built Host also reads display metadata from runtime files')
    assert.ok(seen.explicit.includes('CUSTOM_BASE_FILE_MARKER') && seen.explicit.includes('## 需求规划\n\n') && seen.explicit.includes('CUSTOM_REQ_FILE_MARKER'))
    assert.ok(seen.explicit.includes('SCENE_TEMPLATE_FILE_MARKER'), 'concrete system comes from edited scene_template.md')
    assert.ok(seen.explicit.includes('{{basePrompt}}') === false && seen.explicit.includes('### 需求拆解') === false, 'no unresolved placeholder or duplicate synthetic title')
    assert.ok(seen.userExplicit.startsWith('请按文件场景模板改写。按“需求规划”场景的侧重点改写。'), 'user wrapper also uses the label parsed from the scene file')
    assert.ok(seen.smart.includes('## 文件智能模板标记') && seen.smart.includes('SMART_TEMPLATE_FILE_MARKER'), 'smart system comes from edited marker-free smart_template.md')
    assert.ok(seen.smart.includes('先看原话是在向 AI/助手要工作成果') && seen.smart.includes('## 需求规划\n\n触发条件：\n- 文件触发标记：'), 'smart routing uses the edited scene name and triggers from the file')
    assert.ok(seen.userSmart.startsWith('请按文件智能模板改写。'))
    assert.equal(seen.built, seen.explicit, 'built Host entry must use the same runtime-loaded files')
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('invalid or incomplete prompt templates and scene files fail fast with actionable errors', () => {
  const good = loadPromptAssets()
  const variants = overrides => createPromptKit({ ...good, ...overrides })
  assert.throws(() => variants({ baseDefault: '  \n' }), /base_default\.md: base prompt is empty/)
  assert.throws(() => variants({ sceneFiles: { ...good.sceneFiles, req: '' } }), /req_default\.md: scene file is empty or missing/)
  const req = good.sceneFiles.req
  const changed = text => variants({ sceneFiles: { ...good.sceneFiles, req: text } })
  assert.throws(() => changed('## 需求拆解\n\n正文'), /req_default\.md: expected YAML front matter starting with ---/)
  assert.throws(() => changed(req.replace('id: req', 'id: dev')), /req_default\.md: front matter id "dev" must match filename code "req"/)
  assert.throws(() => changed(req.replace(/^label: .*\n/mu, '')), /req_default\.md: front matter field label is required/)
  assert.throws(() => changed(req.replace(/^description: .*\n/mu, '')), /req_default\.md: front matter field description is required/)
  assert.throws(() => changed(req.replace('triggers:\n', 'owner: someone\ntriggers:\n')), /req_default\.md: unknown front matter field owner/)
  assert.throws(() => changed(req.replace('triggers:\n', 'triggers: []\n')), /triggers must be a YAML block list/)
  assert.throws(() => changed(req.replace(/^  - .*\n/gmu, '')), /req_default\.md: triggers must contain at least one list item/)
  assert.throws(() => changed(req.replace('## 需求拆解', '## 别的名字')), /req_default\.md: scene prompt must start with its heading "## 需求拆解" matching label/)
  assert.throws(() => changed(req.replace('---\n\n## 需求拆解', '---\n## 需求拆解')), /req_default\.md: leave one blank line between front matter and the scene heading/)
  assert.throws(() => changed(req.replace('label: 需求拆解', 'label: 这是一个超过二十四个字符长度限制的场景名称用来测试校验').replace('## 需求拆解', '## 这是一个超过二十四个字符长度限制的场景名称用来测试校验')), /req_default\.md: label exceeds 24 characters/)
  assert.throws(() => changed(req.replace('  - 主要成品是需求规则、PRD、需求文档或评审意见。', '  - ' + '超长触发条件'.repeat(70))), /triggers exceed 360 characters in total/)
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

test('source and built Host no longer embed built-in prompt bodies or scene metadata; browser bundle receives the editable text', async () => {
  const source = await readFile(path.join(root, 'src', 'shared', 'prompt.js'), 'utf8')
  const hostBundle = await readFile(path.join(root, 'index.js'), 'utf8')
  for (const marker of ['你是文字与提示词优化器', '只交一份可直接使用的成品', '先看原话是在向 AI/助手要工作成果', '梳理或评审需求、PRD 与需求文档。', '要把模糊的想法整理为明确需求', '面向同事或领导的职场消息、回复与汇报沟通。', "Object.freeze({ id: 'req', label:"]) {
    assert.equal(source.includes(marker), false, 'shared logic must not embed prompt text: ' + marker)
    assert.equal(hostBundle.includes(marker), false, 'Host bundle must load prompt text from files: ' + marker)
  }
  const clientBundle = await readFile(path.join(root, 'client.js'), 'utf8')
  assert.ok(clientBundle.includes('只交一份可直接使用的成品') && clientBundle.includes('先看原话是在向 AI/助手要工作成果') && clientBundle.includes('{{scenePrompt}}') && clientBundle.includes('## 需求拆解') && clientBundle.includes('description: 梳理或评审需求、PRD 与需求文档。') && clientBundle.includes('triggers:'), 'browser text modules include full scene files with metadata from prompt/')
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('prompt'), 'packaged artifact includes prompt directory')
})
