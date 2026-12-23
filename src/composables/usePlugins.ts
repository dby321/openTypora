import { ref } from 'vue'
import { settings } from './useSettings'

export interface PluginDefinition {
  id: string
  name: string
  version: string
  author: string
  category: string
  tags: string[]
  description: string
  icon: string
  homepage?: string
  permissions: string[]
}

export const PLUGIN_REGISTRY: PluginDefinition[] = [
  {
    id: 'todo',
    name: 'TODO 清单',
    version: '1.0.0',
    author: 'openTypora 官方',
    category: '效率',
    tags: ['todo', '待办', '任务', '清单', 'checkbox'],
    description: '快速记录待办事项，支持完成状态、筛选与把待办插入当前文档。',
    icon: 'checklist',
    permissions: ['localStorage'],
  },
  {
    id: 'novel',
    name: '看小说',
    version: '1.0.0',
    author: 'openTypora 官方',
    category: '阅读',
    tags: ['小说', '阅读', 'txt', '阅读器', 'book'],
    description: '在编辑器内阅读本地 TXT 小说，自动识别章节、记忆阅读进度并支持字号调节。',
    icon: 'book-open',
    permissions: ['file-read', 'localStorage'],
  },
  {
    id: 'calendar',
    name: '日历',
    version: '1.0.0',
    author: 'openTypora 官方',
    category: '生活',
    tags: ['日历', '日程', '计划', '事件', 'calendar'],
    description: '月视图日历与日程备注，按日期记录计划与待办事项，自动保存在本机。',
    icon: 'calendar',
    permissions: ['localStorage'],
  },
]

export const pluginModalOpen = ref(false)
export const activePluginId = ref<string | null>(null)

export function isPluginEnabled(id: string): boolean {
  return settings.plugins.enabled[id] === true
}

export function enablePlugin(id: string) {
  settings.plugins.enabled[id] = true
}

export function disablePlugin(id: string) {
  delete settings.plugins.enabled[id]
  if (activePluginId.value === id) activePluginId.value = null
}

export function openPluginMarket() {
  activePluginId.value = null
  pluginModalOpen.value = true
}

export function openPlugin(id: string) {
  if (!PLUGIN_REGISTRY.some((plugin) => plugin.id === id)) return
  settings.plugins.enabled[id] = true
  activePluginId.value = id
  pluginModalOpen.value = true
}

export function closePluginModal() {
  pluginModalOpen.value = false
  activePluginId.value = null
}
