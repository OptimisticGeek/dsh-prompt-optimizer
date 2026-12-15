import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { name as registeredModuleName } from '../index.js'

const root = new URL('../', import.meta.url)
async function json(path) { return JSON.parse(await readFile(new URL(path, root), 'utf8')) }

test('plugin registers localized display name 提示词优化 while keeping its technical package id', async () => {
  const pkg = await json('package.json')
  assert.equal(pkg.name, 'dsh-prompt-optimizer')
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.ok(pkg.files.includes('locale'))
  assert.equal(registeredModuleName, 'dsh-prompt-optimizer')
  const zh = await json('locale/zh.json')
  const en = await json('locale/en.json')
  assert.equal(zh.meta.title, '提示词优化')
  assert.equal(typeof zh.meta.description, 'string')
  assert.equal(en.meta.title, 'Prompt Optimizer')
  assert.equal(typeof en.meta.description, 'string')
})
