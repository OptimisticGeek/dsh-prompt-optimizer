import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
async function text(path) { return readFile(new URL(path, root), 'utf8') }

test('npm metadata points to the root MITNC license and includes it in distributions', async () => {
  const pkg = JSON.parse(await text('package.json'))
  assert.equal(pkg.license, 'SEE LICENSE IN LICENSE')
  assert.ok(pkg.files.includes('LICENSE'))
})

test('root LICENSE matches the official MITNC-1.0 text with only the copyright holder changed', async () => {
  const license = (await text('LICENSE')).replaceAll('\r\n', '\n')
  const attribution = 'Copyright (c) 2026 OptimisticGeek'
  assert.ok(license.startsWith([
    'MIT + NO CLAUDE License (MITNC-1.0)',
    'SPDX-License-Identifier: LicenseRef-MITNC-1.0',
    '',
    attribution,
    '',
  ].join('\n')))
  assert.equal(license.split(attribution).length - 1, 1)
  const canonical = license.replace(attribution, 'Copyright (c) 2026 <COPYRIGHT HOLDER>')
  assert.equal(
    createHash('sha256').update(canonical).digest('hex'),
    '147e772ca6b077d2520309eb17255685219e698ceefa1f8fc5ab300ff259ecbf',
  )
})

test('developer guide states the project license, restrictions, and third-party scope consistently', async () => {
  const guide = await text('docs/GUIDE.md')
  assert.match(guide, /^## 许可协议$/m)
  for (const statement of [
    'MIT + NO CLAUDE License（MITNC-1.0）',
    '[LICENSE](../LICENSE)',
    '`LicenseRef-MITNC-1.0`',
    '`SEE LICENSE IN LICENSE`',
    '**source-available**',
    'MIT 的 **source-available** 许可',
    'Anthropic, PBC',
    'Excluded Party（排除方）',
    '`vendor/` 下随附的第三方组件继续适用各自原有的许可证与版权声明',
  ]) assert.ok(guide.includes(statement), `license section should mention ${statement}`)
})

test('vendored third-party packages retain their own MIT notices', async () => {
  for (const name of ['cosmokit', 'schemastery']) {
    const base = `vendor/node_modules/@deepseek-ai/${name}`
    const pkg = JSON.parse(await text(`${base}/package.json`))
    assert.equal(pkg.license, 'MIT')
    assert.match(await text(`${base}/LICENSE`), /^MIT License\n\nCopyright \(c\) 2021-present Shigma\n/)
  }
})
