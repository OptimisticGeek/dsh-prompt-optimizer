#!/usr/bin/env node
/**
 * Fail when the committed bundles drift from a fresh build of src.
 *
 * The plugin is linked into a running DSH profile, so the committed index.js and
 * client.js are what the host actually loads. `npm test` rebuilds first and would
 * hide a stale commit; this check compares a scratch-directory build with the
 * working-tree bundles byte for byte (run it before committing).
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Scratch lives inside the (gitignored) node_modules tree: some sandboxes deny
// the esbuild child process writes outside the workspace root.
const outDir = path.join(root, 'node_modules', '.dsh-po-build-sync')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
let drifted = false
try {
  const build = spawnSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], {
    cwd: root,
    env: { ...process.env, DSH_BUILD_OUTDIR: outDir },
    stdio: 'inherit',
  })
  if (build.status !== 0) {
    console.error('check-build-sync: scratch build failed')
    process.exit(1)
  }
  for (const name of ['index.js', 'client.js']) {
    const fresh = createHash('sha256').update(readFileSync(path.join(outDir, name))).digest('hex')
    const committed = createHash('sha256').update(readFileSync(path.join(root, name))).digest('hex')
    if (fresh !== committed) {
      drifted = true
      console.error(`check-build-sync: ${name} differs from a fresh build of src; run npm run build and commit the result`)
    }
  }
} finally {
  rmSync(outDir, { recursive: true, force: true })
}
if (drifted) process.exit(1)
console.log('check-build-sync: committed bundles match a fresh build')