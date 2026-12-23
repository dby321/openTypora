import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { zipSync, strToU8 } from 'fflate'

const root = path.resolve(import.meta.dirname, '..')
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version
const outDir = path.join(root, 'release-artifacts')
fs.mkdirSync(outDir, { recursive: true })

function findBin(name) {
  const candidates = []
  if (process.env.JAVA_HOME) {
    candidates.push(path.join(process.env.JAVA_HOME, 'bin', name + (process.platform === 'win32' ? '.exe' : '')))
  }
  const gradleJdks = path.join(os.homedir(), '.jdks')
  if (fs.existsSync(gradleJdks)) {
    for (const dir of fs.readdirSync(gradleJdks)) {
      candidates.push(path.join(gradleJdks, dir, 'bin', name + (process.platform === 'win32' ? '.exe' : '')))
    }
  }
  const found = candidates.find((file) => fs.existsSync(file))
  if (!found) throw new Error('找不到 JDK 工具：' + name + '，请设置 JAVA_HOME')
  return found
}

function listJava(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listJava(full))
    else if (entry.name.endsWith('.java')) out.push(full)
  }
  return out
}

const javac = findBin('javac')
const jar = findBin('jar')
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'opentypora-idea-plugin-'))
const stubOut = path.join(temp, 'stub-classes')
const pluginOut = path.join(temp, 'plugin-classes')
fs.mkdirSync(stubOut, { recursive: true })
fs.mkdirSync(pluginOut, { recursive: true })

const stubs = listJava(path.join(root, 'scripts', 'idea-plugin-stubs'))
const sources = listJava(path.join(root, 'idea-plugin', 'src', 'main', 'java'))
execFileSync(javac, ['-encoding', 'UTF-8', '--release', '17', '-d', stubOut, ...stubs], { stdio: 'inherit' })
execFileSync(javac, ['-encoding', 'UTF-8', '--release', '17', '-cp', stubOut, '-d', pluginOut, ...sources], { stdio: 'inherit' })

const metaDir = path.join(pluginOut, 'META-INF')
fs.mkdirSync(metaDir, { recursive: true })
fs.copyFileSync(
  path.join(root, 'idea-plugin', 'src', 'main', 'resources', 'META-INF', 'plugin.xml'),
  path.join(metaDir, 'plugin.xml'),
)

const jarName = `openTypora-idea-plugin-${version}.jar`
const jarPath = path.join(outDir, jarName)
fs.rmSync(jarPath, { force: true })
execFileSync(jar, ['--create', '--file', jarPath, '-C', pluginOut, '.'], { stdio: 'inherit' })

const jarBytes = new Uint8Array(fs.readFileSync(jarPath))
const zipName = `openTypora-idea-plugin-${version}.zip`
const zipBytes = zipSync({
  [`openTypora-idea-plugin/lib/${jarName}`]: jarBytes,
  'openTypora-idea-plugin/README.md': strToU8(fs.readFileSync(path.join(root, 'idea-plugin', 'README.md'))),
})
fs.writeFileSync(path.join(outDir, zipName), zipBytes)
fs.rmSync(temp, { recursive: true, force: true })
console.log(`IDEA 插件打包完成：${zipPathDisplay()}`)
function zipPathDisplay() {
  return path.join('release-artifacts', zipName)
}
