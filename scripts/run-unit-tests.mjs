import { readdirSync, mkdirSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const viteDir = path.dirname(require.resolve('vite'))
const esbuild = require(require.resolve('esbuild', { paths: [viteDir] }))

const testsDir = path.resolve('tests')
const outDir = path.resolve('.openidea/test-dist')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const names = readdirSync(testsDir).filter((n) => n.endsWith('.test.ts')).sort()
if (names.length === 0) {
  console.error('No .test.ts files found in tests/')
  process.exit(1)
}

const outFiles = []
for (const name of names) {
  const outfile = path.join(outDir, name.replace(/\.ts$/, '.mjs'))
  await esbuild.build({
    entryPoints: [path.join(testsDir, name)],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    sourcemap: 'inline',
    logLevel: 'silent',
  })
  outFiles.push(outfile)
}

const result = spawnSync(process.execPath, ['--test', ...outFiles], { stdio: 'inherit' })
process.exit(result.status ?? 1)