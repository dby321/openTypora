import { computed, ref } from 'vue'
import { settings } from './useSettings'
import { normalizeEnabledOrder, reorderPluginIds } from '../utils/pluginOrder'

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
    version: '2.0.0',
    author: 'openTypora 官方',
    category: '效率',
    tags: ['todo', '待办', '任务', '清单', 'checkbox', '优先级', '截止日期', '撤销'],
    description:
      '待办清单：支持截止日期、优先级、搜索排序、行内编辑与撤销删除，可与当前文档互导 Markdown 任务列表。',
    icon: 'checklist',
    permissions: ['localStorage', 'editor'],
  },
  {
    id: 'novel',
    name: '看小说',
    version: '2.1.0',
    author: 'openTypora 官方',
    category: '阅读',
    tags: ['小说', '阅读', 'txt', 'epub', 'mobi', 'azw3', 'pdf', 'fb2', 'docx', '阅读器', '书架'],
    description:
      '多格式本地电子书阅读器：支持 TXT / EPUB / MOBI / AZW / AZW3 / PDF / FB2 / DOCX / HTML / RTF / Markdown，自动识别编码与章节，记忆进度与书签，支持多种阅读主题。',
    icon: 'book-open',
    permissions: ['file-read', 'indexedDB', 'localStorage'],
  },
  {
    id: 'calendar',
    name: '日历',
    version: '2.0.0',
    author: 'openTypora 官方',
    category: '生活',
    tags: ['日历', '日程', '计划', '事件', 'calendar', '提醒', '搜索', '键盘'],
    description:
      '月视图日历与日程管理：支持时间与分类、增删改、完成标记、搜索与即将到来视图、键盘导航和撤销删除。',
    icon: 'calendar',
    permissions: ['localStorage'],
  },
]

export const pluginModalOpen = ref(false)
export const pluginPanelOpen = ref(false)
export const activeRightPluginId = ref<string | null>(null)

const WIDTH_KEY = 'opentypora-plugin-panel-width'
function initialPanelWidth(): number {
  const v = Number(localStorage.getItem(WIDTH_KEY) || '')
  return Number.isFinite(v) && v >= 260 && v <= 480 ? v : 320
}
export const pluginPanelWidth = ref(initialPanelWidth())

const REGISTRY_IDS = PLUGIN_REGISTRY.map((p) => p.id)

export const enabledOrderedPlugins = computed<PluginDefinition[]>(() => {
  const ordered = normalizeEnabledOrder(REGISTRY_IDS, settings.plugins.enabled, settings.plugins.order || [])
  return ordered
    .map((id) => PLUGIN_REGISTRY.find((p) => p.id === id))
    .filter((p): p is PluginDefinition => Boolean(p))
})

export const activeRightPlugin = computed<PluginDefinition | null>(() => {
  return PLUGIN_REGISTRY.find((p) => p.id === activeRightPluginId.value && isPluginEnabled(p.id)) || null
})

export function isPluginEnabled(id: string): boolean {
  return settings.plugins.enabled[id] === true
}

function syncOrderList(ids: string[]) {
  settings.plugins.order = ids
}

/** Pure enable state update: adds to enabled map and appends to saved order. */
export function enablePlugin(id: string) {
  if (!REGISTRY_IDS.includes(id)) return
  settings.plugins.enabled[id] = true
  const next = enabledOrderedPlugins.value.map((p) => p.id)
  syncOrderList(next)
}

export function disablePlugin(id: string) {
  delete settings.plugins.enabled[id]
  syncOrderList(enabledOrderedPlugins.value.map((p) => p.id))
  if (activeRightPluginId.value === id) {
    const nextId = enabledOrderedPlugins.value[0]?.id ?? null
    activeRightPluginId.value = nextId
    if (!nextId) pluginPanelOpen.value = false
  }
}

export function openPluginMarket() {
  pluginModalOpen.value = true
}

/** Opens a plugin inline in the right dock and closes the market modal so the editor stays visible. */
export function openPlugin(id: string) {
  if (!REGISTRY_IDS.includes(id)) return
  enablePlugin(id)
  activeRightPluginId.value = id
  pluginPanelOpen.value = true
  pluginModalOpen.value = false
}

export function toggleRightPlugin(id: string) {
  if (!isPluginEnabled(id)) return
  if (pluginPanelOpen.value && activeRightPluginId.value === id) {
    pluginPanelOpen.value = false
    return
  }
  activeRightPluginId.value = id
  pluginPanelOpen.value = true
}

export function closePluginPanel() {
  pluginPanelOpen.value = false
}

/** Kept as shared close hook for plugin components (e.g. TodoPlugin after inserting into document). */
export function closePluginModal() {
  pluginModalOpen.value = false
  pluginPanelOpen.value = false
}

export function closeMarketOnly() {
  pluginModalOpen.value = false
}

export function movePlugin(sourceId: string, targetId: string, position: 'before' | 'after') {
  const base = enabledOrderedPlugins.value.map((p) => p.id)
  syncOrderList(reorderPluginIds(base, sourceId, targetId, position))
}

export function stepPluginOrder(id: string, direction: -1 | 1) {
  const ids = enabledOrderedPlugins.value.map((p) => p.id)
  const idx = ids.indexOf(id)
  if (idx < 0) return
  const neighborIdx = idx + direction
  if (neighborIdx < 0 || neighborIdx >= ids.length) return
  movePlugin(id, ids[neighborIdx], direction < 0 ? 'before' : 'after')
}

export function setPluginPanelWidth(width: number) {
  pluginPanelWidth.value = Math.min(480, Math.max(260, Math.round(width)))
}

export function persistPluginPanelWidth() {
  localStorage.setItem(WIDTH_KEY, String(pluginPanelWidth.value))
}
