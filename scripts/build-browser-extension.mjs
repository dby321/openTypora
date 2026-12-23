import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { zipSync } from 'fflate'

const root = path.resolve(import.meta.dirname, '..')
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version
const extDir = path.join(root, 'browser-extension')
const unpackedDir = path.join(extDir, 'unpacked')
const outDir = path.join(root, 'release-artifacts')
fs.mkdirSync(outDir, { recursive: true })
fs.rmSync(unpackedDir, { recursive: true, force: true })
fs.mkdirSync(unpackedDir, { recursive: true })

const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
const appOut = path.join(unpackedDir, 'app')
console.log('构建浏览器端编辑器页面…')
execFileSync(
  process.execPath,
  [viteBin, 'build', '--base', './', '--outDir', appOut, '--emptyOutDir'],
  { cwd: root, stdio: 'inherit' },
)

const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'))
manifest.version = version
const manifestText = JSON.stringify(manifest, null, 2) + '\n'
fs.writeFileSync(path.join(unpackedDir, 'manifest.json'), manifestText)
fs.copyFileSync(path.join(extDir, 'background.js'), path.join(unpackedDir, 'background.js'))
fs.copyFileSync(path.join(extDir, 'README.md'), path.join(unpackedDir, 'README.md'))
const icon = fs.readFileSync(path.join(root, 'docs', 'assets', 'icon.png'))
const iconsDir = path.join(unpackedDir, 'icons')
fs.mkdirSync(iconsDir, { recursive: true })
for (const size of [16, 48, 128]) {
  fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), icon)
}

function collect(dir, prefix = '') {
  const entries = {}
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    const rel = prefix ? prefix + '/' + entry.name : entry.name
    if (entry.isDirectory()) Object.assign(entries, collect(full, rel))
    else entries[rel] = new Uint8Array(fs.readFileSync(full))
  }
  return entries
}

const zipName = `openTypora-browser-extension-${version}.zip`
fs.writeFileSync(path.join(outDir, zipName), zipSync(collect(unpackedDir)))
console.log(`浏览器插件打包完成：${path.join('release-artifacts', zipName)}`)
console.log(`未打包目录：${path.relative(root, unpackedDir)}`)
