import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const docsDir = path.join(root, 'docs')
const generatedAssets = path.join(docsDir, 'assets/site')
const pageNames = ['index.html', 'plugins.html', 'guides.html']

// 1. Type-check Vue SFC sources
const tscBin = path.join(root, 'node_modules/vue-tsc/bin/vue-tsc.js')
const typeCheck = spawnSync(process.execPath, [tscBin, '--noEmit', '-p', path.join(root, 'site/tsconfig.json')], {
  stdio: 'inherit',
})
if (typeCheck.status !== 0) {
  console.error('Website type check failed.')
  process.exit(typeCheck.status ?? 1)
}

// 2. Clean ONLY generated site assets; Vite overwrites the 3 HTML entry files directly
// so a failed build never leaves docs/ without its HTML pages.
fs.rmSync(generatedAssets, { recursive: true, force: true })

// 3. Build with Vite into docs/.
const { build } = await import('vite')
await build({
  configFile: path.join(root, 'vite.website.config.ts'),
  logLevel: 'info',
})

// 4. Sanity checks: protected files untouched and relative asset references emitted.
for (const protectedRel of ['plugins/registry.json', 'assets/icon.png', '.nojekyll', 'assets/screenshot-dark.jpg', 'assets/screenshot-mindmap.jpg']) {
  if (!fs.existsSync(path.join(docsDir, protectedRel))) {
    throw new Error('Protected website asset missing after build: ' + protectedRel)
  }
}
for (const page of pageNames) {
  const html = fs.readFileSync(path.join(docsDir, page), 'utf8')
  if (!html.includes('assets/site/')) {
    throw new Error(page + ' does not reference built site assets')
  }
}
console.log('Website built into docs/ successfully (3 Vue pages).')
