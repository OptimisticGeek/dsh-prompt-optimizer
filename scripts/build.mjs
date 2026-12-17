#!/usr/bin/env node
/** Build the Host ESM entry and the browser module-loader bundle. */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspace = path.dirname(root)

async function loadEsbuild() {
  const candidates = [
    process.env.DSH_ESBUILD_PATH,
    path.join(workspace, 'web', 'node_modules', '.pnpm', 'esbuild@0.21.5', 'node_modules', 'esbuild', 'lib', 'main.js'),
  ].filter(Boolean)
  for (const candidate of candidates) {
    try { return await import(pathToFileURL(candidate).href) } catch { /* try the next candidate */ }
  }
  return await import('esbuild')
}

const esbuild = await loadEsbuild()
const vendoredNodeModules = process.env.DSH_VENDOR_NODE_MODULES ?? path.join(root, 'vendor', 'node_modules')
const browserPromptAssets = path.join(root, 'src', 'client', 'prompt-assets.browser.js')

// The browser cannot read prompt/*.md at runtime. Redirect the Node bridge to
// its browser twin, whose static text imports esbuild embeds from those files.
const browserPromptPlugin = {
  name: 'browser-prompt-assets',
  setup(build) {
    build.onResolve({ filter: /^\.\/prompt-assets\.js$/ }, () => ({ path: browserPromptAssets }))
  },
}

await esbuild.build({
  entryPoints: [path.join(root, 'src', 'host', 'index.js')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  charset: 'utf8',
  target: 'node20',
  outfile: path.join(root, 'index.js'),
  nodePaths: [vendoredNodeModules],
  legalComments: 'none',
  banner: { js: '/* Generated from src/host/index.js by scripts/build.mjs. */' },
  logLevel: 'warning',
})

const client = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'client', 'index.jsx')],
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  charset: 'utf8',
  target: ['es2022'],
  jsxFactory: 'h',
  jsxFragment: 'Fragment',
  loader: { '.md': 'text' },
  plugins: [browserPromptPlugin],
  external: ['react'],
  write: false,
  legalComments: 'none',
  banner: { js: '/* Generated from src/client/index.jsx by scripts/build.mjs. */' },
})
const body = client.outputFiles[0].text
const wrapped = [
  '/** Generated browser bundle for dsh-prompt-optimizer. Source lives in src/client. */',
  'window.__ModuleLoader__.load({',
  "  id: 'dsh-prompt-optimizer',",
  '  factory(require) {',
  '    var module = { exports: {} };',
  '    var exports = module.exports;',
  '    (function (module, exports, require) {',
  body,
  '    })(module, exports, require);',
  '    return module.exports;',
  '  },',
  '});',
  '',
].join('\n')
await writeFile(path.join(root, 'client.js'), wrapped, 'utf8')
const hostSize = (await readFile(path.join(root, 'index.js'))).length
console.log(`built index.js (${hostSize} bytes) and client.js (${wrapped.length} bytes)`)