import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export interface Tab {
  id: string
  title: string
  path: string | null
  content: string
  dirty: boolean
  version: number
}

const RECENT_KEY = 'opentypora-recent-paths'
const MAX_RECENT = 10

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const list: unknown = JSON.parse(raw)
    return Array.isArray(list)
      ? list.filter((p): p is string => typeof p === 'string').slice(0, MAX_RECENT)
      : []
  } catch {
    return []
  }
}

function writeRecent(paths: string[]) {
  try {
    if (paths.length === 0) localStorage.removeItem(RECENT_KEY)
    else localStorage.setItem(RECENT_KEY, JSON.stringify(paths))
  } catch {
    // localStorage 不可用时忽略持久化失败
  }
}

export const useEditorStore = defineStore('editor', () => {
  const tabs = ref<Tab[]>([])
  const activeId = ref<string | null>(null)
  const recentPaths = ref<string[]>(readRecent())

  const activeTab = computed(() => tabs.value.find((t) => t.id === activeId.value) ?? null)

  function newTab(): Tab {
    const tab: Tab = {
      id: crypto.randomUUID(),
      title: '未命名.md',
      path: null,
      content: '',
      dirty: false,
      version: 0,
    }
    tabs.value.push(tab)
    activeId.value = tab.id
    return tab
  }

  function openTab(title: string, path: string, content: string): Tab {
    const existing = tabs.value.find((t) => t.path === path)
    if (existing) {
      activeId.value = existing.id
      return existing
    }
    const tab: Tab = { id: crypto.randomUUID(), title, path, content, dirty: false, version: 0 }
    tabs.value.push(tab)
    activeId.value = tab.id
    return tab
  }

  function openDraftTab(title: string, content: string): Tab {
    const tab: Tab = {
      id: crypto.randomUUID(),
      title,
      path: null,
      content,
      dirty: true,
      version: 0,
    }
    tabs.value.push(tab)
    activeId.value = tab.id
    return tab
  }

  function closeTab(id: string) {
    const index = tabs.value.findIndex((t) => t.id === id)
    if (index === -1) return
    tabs.value.splice(index, 1)
    if (activeId.value === id) {
      activeId.value = tabs.value[Math.min(index, tabs.value.length - 1)]?.id ?? null
    }
    if (tabs.value.length === 0) newTab()
  }

  function setActive(id: string) {
    if (tabs.value.some((t) => t.id === id)) activeId.value = id
  }

  function updateContent(id: string, content: string) {
    const tab = tabs.value.find((t) => t.id === id)
    if (tab) {
      tab.content = content
      tab.version += 1
    }
  }

  function setDirty(id: string, dirty: boolean) {
    const tab = tabs.value.find((t) => t.id === id)
    if (tab) tab.dirty = dirty
  }

  function setPath(id: string, path: string, title: string) {
    const tab = tabs.value.find((t) => t.id === id)
    if (!tab) return
    tab.path = path
    tab.title = title
  }

  function addRecent(path: string) {
    const list = recentPaths.value.filter((p) => p !== path)
    recentPaths.value = [path, ...list].slice(0, MAX_RECENT)
    writeRecent(recentPaths.value)
  }

  function clearRecent() {
    recentPaths.value = []
    writeRecent([])
  }

  return {
    tabs,
    activeId,
    activeTab,
    recentPaths,
    newTab,
    openTab,
    openDraftTab,
    closeTab,
    setActive,
    updateContent,
    setDirty,
    setPath,
    addRecent,
    clearRecent,
  }
})