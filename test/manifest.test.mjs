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

test('bundle exports a self-contained 36px icon and packages it', async () => {
  const pkg = await json('package.json')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.ok(pkg.files.includes('icon.svg'))
  const icon = await readFile(new URL('icon.svg', root), 'utf8')
  assert.match(icon, /<svg[^>]*\bwidth="36"[^>]*\bheight="36"[^>]*\bviewBox="0 0 36 36"/)
  assert.ok(Buffer.byteLength(icon) < 256 * 1024)
  assert.equal(/<script\b|<style\b|<image\b|<foreignObject\b|<text\b/i.test(icon), false)
})
