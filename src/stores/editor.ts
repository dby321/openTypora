import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export interface Tab {
  id: string
  title: string
  path: string | null
  content: string
  dirty: boolean
}

export const useEditorStore = defineStore('editor', () => {
  const tabs = ref<Tab[]>([])
  const activeId = ref<string | null>(null)
  const recentPaths = ref<string[]>([])

  const activeTab = computed(() => tabs.value.find((t) => t.id === activeId.value) ?? null)

  function newTab(): Tab {
    const tab: Tab = {
      id: crypto.randomUUID(),
      title: '未命名.md',
      path: null,
      content: '',
      dirty: false,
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
    const tab: Tab = { id: crypto.randomUUID(), title, path, content, dirty: false }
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
    if (tab) tab.content = content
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
    recentPaths.value = [path, ...list].slice(0, 10)
  }

  return {
    tabs,
    activeId,
    activeTab,
    recentPaths,
    newTab,
    openTab,
    closeTab,
    setActive,
    updateContent,
    setDirty,
    setPath,
    addRecent,
  }
})
