import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  buildPtaskContext, collectPtaskContext, findPtaskRoot, formatPtaskTask, isPtaskActive,
  readPtaskTasks, relevanceTokens, selectRelevantTasks,
} from '../src/host/ptask.js'

const TASKS = [
  {
    id: 'T-1001', title: '图片粘贴与上传', status: 'doing', priority: 'P1', tags: ['EDITOR'],
    notes: '粘贴、拖拽上传，失败重试与占位图。验收：10MB 图片 3 秒内可预览。',
    context: {
      goal: '图文笔记占内容大头，图片链路必须先通。',
      progress: '上传链路打通，失败重试待补',
      decisions: [{ text: '客户端先压到 1600px 再上传，避免原图流量' }],
      openLoops: [{ text: '确认对象存储跨域配置' }],
    },
    resources: [{ id: 'res-1', title: '图片上传接口文档' }],
    dependsOn: [],
  },
  {
    id: 'T-1002', title: '手机号验证码登录', status: 'doing', priority: 'P1', tags: ['AUTH', 'DEMO'],
    notes: '6 位验证码发送、校验、倒计时与失败提示。验收：真机联通率 > 99%。',
    context: {
      goal: '把登录从邮箱密码迁到短信验证码，降低找回成本。',
      progress: '短信通道联调完成，待补发送频率限制',
      decisions: [{ text: '验证码 6 位数字 + 10 分钟有效' }],
      openLoops: [{ text: '等运营商短信签名报备通过' }],
    },
  },
  {
    id: 'T-1003', title: '更新日志与帮助文档', status: 'done', priority: 'P4', tags: ['OPS'],
    notes: 'v1.0 更新日志、新手引导与常见问题。',
    doneEvidence: '帮助入口覆盖 100%；截图 32 张复核',
    context: { goal: '降低首批用户的学习成本与支持量。' },
  },
  {
    id: 'T-1004', title: '图片粘贴失败重试告警', status: 'cancelled', priority: 'P2', tags: ['LEGACY'],
    notes: '已取消的图片重试告警方案。', context: { goal: '让图片粘贴失败更早发现。' },
  },
  {
    id: 'T-1005', title: '整理 v1.0 发布后的回归清单', status: 'open', priority: 'P4', tags: ['OPS'],
    notes: '把内测期修过的 18 个缺陷转成回归用例，挂到发布检查单。',
    context: { goal: '发布前有一份可复跑的检查清单。' },
  },
]

test('relevance tokens drop generic filler but keep project terms and identifiers', () => {
  const tokens = relevanceTokens('我希望可以优化这个插件的登录验证码功能，dsh-project-task')
  assert.ok(tokens.includes('登录'))
  assert.ok(tokens.includes('验证'))
  assert.ok(tokens.includes('project'))
  assert.ok(tokens.includes('task'))
  assert.equal(tokens.includes('我们'), false)
  assert.equal(tokens.includes('功能'), false)
  assert.equal(tokens.includes('优化'), false)
})

test('relevant tasks are selected conservatively, ranked, bounded and exclude cancelled tasks', () => {
  const image = selectRelevantTasks(TASKS, '帮我修复图片粘贴后上传失败、重试没有反应的问题')
  assert.ok(image.length >= 1)
  assert.equal(image[0].task.id, 'T-1001')
  assert.ok(image[0].score > 0)
  assert.equal(image.some(entry => entry.task.id === 'T-1004'), false, 'cancelled tasks are never used as context')

  const sms = selectRelevantTasks(TASKS, '手机验证码收不到，帮我加上发送频率限制')
  assert.equal(sms.length, 1)
  assert.equal(sms[0].task.id, 'T-1002')

  assert.deepEqual(selectRelevantTasks(TASKS, '帮我写一份周报'), [], 'generic measure words such as 一份 must not retrieve a task')
  assert.deepEqual(selectRelevantTasks(TASKS, '帮我写个周报'), [])
  assert.deepEqual(selectRelevantTasks(TASKS, '我希望插件支持按相关任务优化提示词'), [])
  assert.deepEqual(selectRelevantTasks([], '图片粘贴上传'), [])
})

test('task context carries goals, constraints, decisions and open loops without inventing fields', () => {
  const block = buildPtaskContext([TASKS[0]])
  assert.ok(block.includes('## 当前项目 ptask 任务上下文'))
  assert.ok(block.includes('### T-1001《图片粘贴与上传》'))
  assert.ok(block.includes('状态：doing｜优先级：P1｜标签：EDITOR'))
  assert.ok(block.includes('- 目标：图文笔记占内容大头，图片链路必须先通。'))
  assert.ok(block.includes('- 当前进展：上传链路打通，失败重试待补'))
  assert.ok(block.includes('- 任务说明/约束：粘贴、拖拽上传，失败重试与占位图'))
  assert.ok(block.includes('客户端先压到 1600px 再上传，避免原图流量'))
  assert.ok(block.includes('确认对象存储跨域配置'))
  assert.ok(block.includes('图片上传接口文档'))
  assert.ok(block.includes('不得编造任务中不存在的字段'))
  assert.equal(block.includes('T-1002'), false)

  const done = formatPtaskTask(TASKS[2])
  assert.ok(done.includes('- 完成证据：帮助入口覆盖 100%；截图 32 张复核'))
  assert.equal(formatPtaskTask({ id: 'T-1', title: 'x', status: 'open', notes: 'y'.repeat(2000) }).length < 1000, true)
  assert.equal(buildPtaskContext([]), '')
})

test('findPtaskRoot walks up to docs/ptask/tasks.json and ignores projects without a board', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-po-ptask-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const nested = path.join(root, 'packages', 'app', 'src')
  await mkdir(nested, { recursive: true })
  await mkdir(path.join(root, 'docs', 'ptask'), { recursive: true })
  await writeFile(path.join(root, 'docs', 'ptask', 'tasks.json'), JSON.stringify({ version: 3, tasks: TASKS }))
  assert.equal(findPtaskRoot(nested), root)
  assert.equal(findPtaskRoot(root), root)
  const unrelated = await mkdtemp(path.join(os.tmpdir(), 'dsh-po-ptask-none-'))
  t.after(() => rm(unrelated, { recursive: true, force: true }))
  assert.equal(findPtaskRoot(unrelated), undefined)

  const tasks = await readPtaskTasks(root)
  assert.deepEqual(tasks.map(task => task.id), TASKS.map(task => task.id))
  await writeFile(path.join(root, 'docs', 'ptask', 'tasks.json'), '{not json')
  assert.deepEqual(await readPtaskTasks(root), [])
})

test('isPtaskActive only accepts the ptask plugin in an active state', async () => {
  const make = listPlugins => ({ get(name) { return name === 'pluginManager' ? { listPlugins } : undefined } })
  assert.equal(await isPtaskActive(make(async () => [{ moduleName: 'dsh-project-task', enabled: true, fiberPhase: 'active' }])), true)
  assert.equal(await isPtaskActive(make(async () => [{ moduleName: 'dsh-project-task', enabled: false, fiberPhase: null }])), false)
  assert.equal(await isPtaskActive(make(async () => [{ moduleName: 'dsh-project-task', enabled: true, fiberPhase: 'failed' }])), false)
  assert.equal(await isPtaskActive(make(async () => [{ moduleName: 'other-plugin', enabled: true, fiberPhase: 'active' }])), false)
  assert.equal(await isPtaskActive({}), false)
})

test('collectPtaskContext resolves the session project and reports installed-but-unused without tasks', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dsh-po-ptask-ctx-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const nested = path.join(root, 'src')
  await mkdir(nested, { recursive: true })
  await mkdir(path.join(root, 'docs', 'ptask'), { recursive: true })
  await writeFile(path.join(root, 'docs', 'ptask', 'tasks.json'), JSON.stringify({ version: 3, tasks: TASKS }))
  const session = { header: { cwd: nested } }
  const ctx = {
    get(name) {
      if (name === 'pluginManager') return { listPlugins: async () => [{ moduleName: 'dsh-project-task', enabled: true, fiberPhase: 'active' }] }
      if (name === 'agents') return { get: id => id === 's1' ? { session } : undefined }
      if (name === 'workingDirectory') return { get: () => nested }
      return undefined
    },
  }
  const used = await collectPtaskContext(ctx, 's1', '图片粘贴后上传失败需要重试')
  assert.equal(used.installed, true)
  assert.equal(used.used, true)
  assert.deepEqual(used.tasks.map(task => task.id), ['T-1001'])
  assert.ok(used.block.includes('### T-1001《图片粘贴与上传》'))

  const unused = await collectPtaskContext(ctx, 's1', '帮我写一份周报')
  assert.equal(unused.installed, true)
  assert.equal(unused.used, false)
  assert.deepEqual(unused.tasks, [])
  assert.equal(unused.block, '')

  const noSession = await collectPtaskContext(ctx, 'missing', '图片粘贴上传')
  assert.equal(noSession.installed, true)
  assert.equal(noSession.used, false)

  const inactive = { get() { return undefined } }
  assert.equal(await collectPtaskContext(inactive, 's1', '图片粘贴上传'), undefined)
})
