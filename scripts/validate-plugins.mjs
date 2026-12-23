import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const registryPath = path.join(root, 'docs', 'plugins', 'registry.json')
const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'))
const errors = []
const warnings = []

if (registry.schemaVersion !== 1) errors.push('schemaVersion 必须为 1')
if (!Array.isArray(registry.plugins) || registry.plugins.length === 0) {
  errors.push('plugins 必须是非空数组')
}

const ids = new Set()
const requiredFields = ['id', 'name', 'version', 'author', 'category', 'tags', 'icon', 'summary', 'description', 'features', 'permissions', 'install']
for (const [index, plugin] of (registry.plugins || []).entries()) {
  const prefix = `plugins[${index}]`
  for (const field of requiredFields) {
    if (plugin[field] === undefined || plugin[field] === null || plugin[field] === '') {
      errors.push(`${prefix}.${field} 不能为空`)
    }
  }
  if (typeof plugin.id === 'string') {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(plugin.id)) {
      errors.push(`${prefix}.id 只能包含小写字母、数字和连字符`)
    }
    if (ids.has(plugin.id)) errors.push(`插件 id 重复：${plugin.id}`)
    ids.add(plugin.id)
  }
  if (typeof plugin.version === 'string' && !/^\d+\.\d+\.\d+/.test(plugin.version)) {
    errors.push(`${prefix}.version 需使用语义化版本，如 1.0.0`)
  }
  if (plugin.tags !== undefined && !Array.isArray(plugin.tags)) errors.push(`${prefix}.tags 必须是数组`)
  if (plugin.features !== undefined && !Array.isArray(plugin.features)) errors.push(`${prefix}.features 必须是数组`)
  if (plugin.permissions !== undefined && !Array.isArray(plugin.permissions)) errors.push(`${prefix}.permissions 必须是数组`)
  if (plugin.entry) {
    const entryPath = path.join(root, plugin.entry)
    if (!fs.existsSync(entryPath)) warnings.push(`${prefix}.entry 指向的文件暂不存在：${plugin.entry}（社区插件可通过 PR 同时提交）`)
  }
}

for (const warning of warnings) console.warn('WARN', warning)
if (errors.length > 0) {
  for (const error of errors) console.error('ERROR', error)
  process.exit(1)
}
console.log(`插件注册表校验通过：${registry.plugins.length} 个插件`)
