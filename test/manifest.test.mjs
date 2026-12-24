import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { name as registeredModuleName } from '../index.js'

const root = new URL('../', import.meta.url)
async function json(path) { return JSON.parse(await readFile(new URL(path, root), 'utf8')) }

test('plugin registers localized display name 提示词优化 while keeping its technical package id', async () => {
  const pkg = await json('package.json')
  assert.equal(pkg.name, 'dsh-prompt-optimizer')
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.equal(pkg.exports['./src/*'], undefined, 'the src wildcard is tightened to the one shared module the preset persona needs')
  assert.equal(pkg.exports['./src/shared/expert-prompt.js'], './src/shared/expert-prompt.js')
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

test('developer guide is not a root README, so the host does not render long maintenance notes above the settings form', async () => {
  const pkg = await json('package.json')
  assert.ok(pkg.files.includes('docs/GUIDE.md'))
  assert.equal(pkg.files.includes('README.md'), false)
  await assert.rejects(access(new URL('../README.md', import.meta.url)), 'no root README for the host fallback to pick up')
  const guide = await readFile(new URL('../docs/GUIDE.md', import.meta.url), 'utf8')
  assert.ok(guide.includes('## 可调整的设置') && guide.includes('**提示词预览**'))
  assert.ok(guide.includes('(../prompt/README.md)') && guide.includes('(../presets/prompt-expert/README.md)'), 'moved guide links stay valid from docs/')
})

test('every relative markdown link in the shipped docs resolves to a file in the repository', async () => {
  for (const doc of ['docs/GUIDE.md', 'prompt/README.md', 'presets/prompt-expert/README.md']) {
    const source = await readFile(new URL(doc, root), 'utf8')
    const targets = [...source.matchAll(/\]\(([^)\s#][^)\s]*)\)/g)]
      .map(match => match[1])
      .filter(target => !/^[a-z][a-z0-9+.-]*:/i.test(target))
    for (const target of targets) {
      try {
        await access(new URL(target, new URL(doc, root)))
      } catch {
        assert.fail(`broken link in ${doc}: ${target}`)
      }
    }
  }
})
