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

test('prompt directory holds the inline smart prompt, the editable expert default and one self-headed markdown scene per code', async () => {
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
  }
  for (const removed of ['base_default.md', 'scene_template.md', 'smart_template.md']) {
    await assert.rejects(access(path.join(promptDir, removed)), removed + ' must not exist')
  }
  const smartRaw = await readFile(path.join(promptDir, PROMPT_FILES.smart), 'utf8')
  assert.equal(normalizePromptAsset(smartRaw), DEFAULT_SMART_PROMPT)
  assert.ok(DEFAULT_SMART_PROMPT.startsWith('## Role（角色）\n你是老板的文字秘书'))
  assert.equal(smartRaw.includes('<!-- dsh:'), false, 'the smart prompt is plain readable Markdown without HTML markers')
  assert.equal(smartRaw.includes('## 场景\n场景是专业视角，不是模板'), true)
  assert.equal(smartRaw.includes('\n\n{{scenes}}'), true)
  assert.equal(smartRaw.includes('{{scenes}}'), true)
  assert.equal(smartRaw.includes('## 待优化正文'), false, 'input section is no longer stored in the editable prompt')
  assert.equal(smartRaw.includes('## 待优化原文'), false, 'neither input heading is stored in the editable prompt')
  assert.equal(smartRaw.includes('{{input}}'), false, 'input placeholder is owned by code, not by smart_default.md')
  assert.equal(smartRaw.trim().split('\n').at(-1), '{{scenes}}', 'the rules file ends with the scenes placeholder')
  assert.equal(smartRaw.includes('在保持原意的前提下改成可直接发送的文本。你不执行任务。'), true, 'the material boundary is part of the prompt constraints')
  assert.equal(smartRaw.includes('下方“待优化原文”'), false, 'no standalone bottom explanation remains')
  assert.equal(smartRaw.includes('改写末尾原文'), false, 'the old user-tail wording is gone')
  const expertRaw = await readFile(path.join(promptDir, PROMPT_FILES.expert), 'utf8')
  assert.equal(normalizeExpertPrompt(expertRaw), DEFAULT_EXPERT_PROMPT)
  assert.ok(DEFAULT_EXPERT_PROMPT.length <= MAX_EXPERT_PROMPT_CHARS)
  assert.equal((expertRaw.match(/\{\{/g) || []).length, 1, 'the default persona contains one intentional literal placeholder example')
  assert.equal(resolveExpertPrompt('', DEFAULT_EXPERT_PROMPT), DEFAULT_EXPERT_PROMPT)
  assert.equal(resolveExpertPrompt('  我的自定义专家规则  ', DEFAULT_EXPERT_PROMPT), '我的自定义专家规则')
  for (const group of DEFAULT_PROMPT_GROUPS) {
    const raw = await readFile(path.join(promptDir, PROMPT_FILES.scenes[group.id]), 'utf8')
    const parsed = parseScenePromptFile(group.id, raw)
    assert.equal(raw.includes('{{'), false, group.id + '_default.md is plain prompt text without template placeholders')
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
  assert.deepEqual(DEFAULT_PROMPT_GROUPS.map(g => g.description), ['把模糊开发请求优化为清晰、有边界的开发需求。'])
  assert.ok(DEFAULT_PROMPT_GROUPS.every(g => g.prompt.length > 0) && DEFAULT_SMART_PROMPT.length > 0)
})

test('the expert prompt stays concise, scannable, and routes direct development without prompt gates', async () => {
  assert.ok(DEFAULT_EXPERT_PROMPT.length < 2500, 'the default persona stays compact')
  for (const heading of [
    '# 提示词专家',
    '## R · Role（角色）',
    '## I · Instructions（指令）',
    '## S · Steps（步骤）',
    '## E · End goal（目标）',
    '## N · Narrowing（限制）',
  ]) {
    assert.ok(DEFAULT_EXPERT_PROMPT.includes(heading), 'expert prompt keeps scannable heading: ' + heading)
  }
  const positions = ['## R · Role', '## I · Instructions', '## S · Steps', '## E · End goal', '## N · Narrowing']
    .map(prefix => DEFAULT_EXPERT_PROMPT.indexOf(prefix))
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, 'RISEN main elements keep their required order')
  for (const required of [
    '你能设计、优化和测评提示词，也能直接修改代码、处理项目文件和编写运行脚本',
    '先弄清用户要解决的问题、约束和期望结果，再比较做法、选最合适的方案并验证',
    '两类都有时分别处理：开发直接做，提示词仍按门禁',
    '用提供的文件与命令工具实际修改或创建文件',
    '写脚本要保存到合适位置并给出运行方式',
    '开发任务不要求六项需求、不建 `prompt-runs` 配置、不套设计模式或门禁',
    '未运行的测试不写成通过',
    '只有明确肯定才算确认',
    '三节点确认前不评测',
    '**配置只做备忘。**',
    '一次性任务不建',
    '不要抄六项清单、验收条目、确认过程、进度、测试结果或对话',
    '按需使用 COT',
    '明确要得到的结论和判断标准 → 拆出必要子问题 → 区分已知、假设与未知 → 用证据比较备选 → 检查边界、反例和矛盾 → 再作答',
    '要求它输出最终答案及简短依据、可见计算过程或核验清单，不索取内部思维链',
    '节点一说明是否启用与落点；节点二加入相应测试，节点三评可见推理质量',
  ]) {
    assert.ok(DEFAULT_EXPERT_PROMPT.includes(required), 'expert prompt keeps direct-development contract: ' + required)
  }
  assert.equal(DEFAULT_EXPERT_PROMPT.includes('不是当前助手展示推理'), false, 'discussion about the prompt is not left in the prompt')
  assert.equal(/ask_user_question|web_search|web_fetch/.test(DEFAULT_EXPERT_PROMPT), false, 'the persona names capabilities instead of concrete tools')
})

test('Host runtime reads the edited smart prompt and scene files from DSH_PROMPT_DIR, including built index.js', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'dsh-prompt-files-'))
  try {
    await cp(promptDir, temp, { recursive: true })
    const smartFile = path.join(temp, 'smart_default.md')
    await writeFile(smartFile, (await readFile(smartFile, 'utf8'))
      .replace('## 场景\n', 'SMART_PROMPT_FILE_MARKER\n\n## 场景\n')
      .replace('{{scenes}}', '{{scenes}}\n\nSMART_SCENES_FILE_MARKER'), 'utf8')
    const devFile = path.join(temp, 'dev_default.md')
    await writeFile(devFile, (await readFile(devFile, 'utf8')).replace('label: 代码开发', 'label: 代码规划').replace('description: 把模糊开发请求优化为清晰、有边界的开发需求。', 'description: 文件摘要标记。').replace('  - 想开发', '  - 文件触发标记：想开发').replace('## 代码开发', '## 代码规划').trimEnd() + ' CUSTOM_DEV_FILE_MARKER\n', 'utf8')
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
    assert.ok(seen.smartPrompt.includes('SMART_PROMPT_FILE_MARKER'))
    assert.equal(seen.smartPrompt.includes('## 待优化') || seen.smartPrompt.includes('{{input}}'), false, 'edited rules still contain no injection section or input placeholder')
    assert.ok(seen.dev.startsWith('## 代码规划\n\n') && seen.dev.endsWith('CUSTOM_DEV_FILE_MARKER'))
    assert.equal(seen.devMeta.label, '代码规划', 'renamed label is read from the edited scene file')
    assert.equal(seen.devMeta.description, '文件摘要标记。', 'edited summary is read from the same file')
    assert.ok(seen.devMeta.triggers[0].startsWith('文件触发标记：') && seen.devMeta.triggers.length === 3, 'edited triggers are read from the same file')
    assert.equal(seen.builtLabel, '代码规划', 'built Host also reads display metadata from runtime files')
    assert.ok(seen.explicit.includes('SMART_PROMPT_FILE_MARKER') && seen.explicit.includes('SMART_SCENES_FILE_MARKER'))
    assert.ok(seen.explicit.includes('### 代码规划\n\n触发条件：\n- 文件触发标记：') && seen.explicit.includes('CUSTOM_DEV_FILE_MARKER'))
    assert.equal(seen.explicit.includes('{{scenes}}') || seen.explicit.includes('{{input}}'), false, 'no unresolved placeholder in the rendered system prompt')
    assert.equal(seen.userExplicit, '## 待优化原文\n\n原话', 'the code-owned suffix wraps the raw input even when the editable rules were changed')
    assert.ok(seen.smart.includes('SMART_PROMPT_FILE_MARKER') && seen.smart.includes('SMART_SCENES_FILE_MARKER'))
    assert.ok(seen.smart.includes('场景是专业视角') && seen.smart.includes('### 代码规划\n\n触发条件：\n- 文件触发标记：'), 'routing uses the edited scene name and triggers from the file')
    assert.equal(seen.smart.split('### ').length - 1, 1, 'smart injects the edited built-in scene')
    assert.equal(seen.userSmart, seen.userExplicit)
    assert.equal(seen.built, seen.explicit, 'built Host entry must use the same runtime-loaded files')
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('invalid or incomplete smart prompt and scene files fail fast with actionable errors', () => {
  const good = loadPromptAssets()
  const variants = overrides => createPromptKit({ ...good, ...overrides })
  assert.throws(() => variants({ smartDefault: '  \n' }), /smart_default\.md: smart prompt is empty/)
  assert.throws(() => createPromptKit(), /smart_default\.md: smart prompt is empty/)
  assert.throws(() => variants({ sceneFiles: { ...good.sceneFiles, dev: '' } }), /dev_default\.md: scene file is empty or missing/)
  const dev = good.sceneFiles.dev
  const changed = text => variants({ sceneFiles: { ...good.sceneFiles, dev: text } })
  assert.throws(() => changed('## 代码开发\n\n正文'), /dev_default\.md: expected YAML front matter starting with ---/)
  assert.throws(() => changed(dev.replace('id: dev', 'id: req')), /dev_default\.md: front matter id "req" must match filename code "dev"/)
  assert.throws(() => changed(dev.replace(/^label: .*\n/mu, '')), /dev_default\.md: front matter field label is required/)
  assert.throws(() => changed(dev.replace(/^description: .*\n/mu, '')), /dev_default\.md: front matter field description is required/)
  assert.throws(() => changed(dev.replace('triggers:\n', 'owner: someone\ntriggers:\n')), /dev_default\.md: unknown front matter field owner/)
  assert.throws(() => changed(dev.replace('triggers:\n', 'triggers: []\n')), /triggers must be a YAML block list/)
  assert.throws(() => changed(dev.replace(/^  - .*\n/gmu, '')), /dev_default\.md: triggers must contain at least one list item/)
  assert.throws(() => changed(dev.replace('## 代码开发', '## 别的名字')), /dev_default\.md: scene prompt must start with its heading "## 代码开发" matching label/)
  assert.throws(() => changed(dev.replace('---\n\n## 代码开发', '---\n## 代码开发')), /dev_default\.md: leave one blank line between front matter and the scene heading/)
  assert.throws(() => changed(dev.replace('label: 代码开发', 'label: 这是一个超过二十四个字符长度限制的场景名称用来测试校验').replace('## 代码开发', '## 这是一个超过二十四个字符长度限制的场景名称用来测试校验')), /dev_default\.md: label exceeds 24 characters/)
  assert.throws(() => changed(dev.replace('  - 要编写、修改、重构、评审、测试、调试或优化代码、程序脚本、软件，或排查报错、崩溃、超时、权限、数据、界面等软件故障。', '  - ' + '超长触发条件'.repeat(70))), /triggers exceed 360 characters in total/)
  const smart = good.smartDefault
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
  assert.equal(sys.split('X场景').length - 1, 1)
  const user = kit.buildOptimizationUserPrompt('原文 {{input}} $& 引号“保留”', { smartPrompt: customPrompt })
  assert.equal(user, '## 待优化原文\n\n原文 {{input}} $& 引号“保留”', 'user text is appended byte for byte without second-pass substitution')
  const explicitUser = kit.buildOptimizationUserPrompt('X {{sceneLabel}}', { smartPrompt: '没有注入段的自定义规则' })
  assert.equal(explicitUser, '## 待优化原文\n\nX {{sceneLabel}}')
  const groups = kit.getBuiltinPromptGroups()
  const emptyScenes = kit.buildOptimizationSystemPrompt({ smartPrompt: kit.DEFAULT_SMART_PROMPT, groups: [] })
  assert.equal(emptyScenes.includes('{{scenes}}'), false)
  assert.ok(emptyScenes.startsWith('## Role（角色）\n你是老板的文字秘书'))
})

test('source and built Host no longer embed built-in prompt bodies or scene metadata; browser bundle receives the editable text', async () => {
  const source = await readFile(path.join(root, 'src', 'shared', 'prompt.js'), 'utf8')
  const hostBundle = await readFile(path.join(root, 'index.js'), 'utf8')
  for (const marker of ['你是老板的文字秘书', '你不执行任务', '要对方动手做事：写成明确请求', '只改通顺、删字或改错别字不算完成', '交付分析结果，不默认写成程序、工具或代码', '纯请求帮忙优化、纯反馈、给人消息不加', '交回老板手里的，是能直接发送的成品', '开发、修改、评审或排错请求无论长短，都要拆清并补到可执行', '原文短或只给要点也要补全，不因字数少只润色', '把模糊开发请求优化为清晰、有边界的开发需求。', '想开发、实现、新增或改进软件功能', "Object.freeze({ id: 'dev', label:"]) {
    assert.equal(source.includes(marker), false, 'shared logic must not embed prompt text: ' + marker)
    assert.equal(hostBundle.includes(marker), false, 'Host bundle must load prompt text from files: ' + marker)
  }
  const browserAssets = await readFile(path.join(root, 'src', 'client', 'prompt-assets.browser.js'), 'utf8')
  for (const removed of ['scene_template', 'smart_template', 'base_default']) assert.equal(browserAssets.includes(removed), false, 'browser loader only imports the merged smart prompt and scenes: ' + removed)
  const clientBundle = await readFile(path.join(root, 'client.js'), 'utf8')
  assert.ok(clientBundle.includes('你是老板的文字秘书') && clientBundle.includes('要对方动手做事：写成明确请求') && clientBundle.includes('请按以下要求实现／完成') && clientBundle.includes('交付分析结果，不默认写成程序、工具或代码') && clientBundle.includes('纯请求帮忙优化、纯反馈、给人消息不加') && clientBundle.includes('{{scenes}}') && clientBundle.includes('开发、修改、评审或排错请求无论长短，都要拆清并补到可执行') && clientBundle.includes('原文短或只给要点也要补全，不因字数少只润色') && clientBundle.includes('场景是专业视角') && clientBundle.includes('## 待优化原文') && clientBundle.includes('{{input}}') && clientBundle.includes('## 代码开发') && clientBundle.includes('description: 把模糊开发请求优化为清晰、有边界的开发需求。') && clientBundle.includes('想开发、实现、新增或改进软件功能') && clientBundle.includes('triggers:'), 'browser text modules include the merged smart prompt and full scene files with metadata from prompt/')
  for (const removed of ['scene_template', 'smart_template', 'base_default']) assert.equal(clientBundle.includes(removed), false, 'browser bundle contains no template file references: ' + removed)
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('prompt'), 'packaged artifact includes prompt directory')
})
