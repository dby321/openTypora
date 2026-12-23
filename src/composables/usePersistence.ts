import { watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { useEditorStore, type Tab } from '../stores/editor'
import { settings } from './useSettings'
import { flushEditorContent } from './useEditor'
import { buildDraftWatchSignature, buildSessionWatchSignature } from '../utils/persistenceHelpers'
import { baseName, setWindowTitle } from './useFiles'

const DRAFTS_KEY = 'opentypora-drafts'
const SESSION_KEY = 'opentypora-session'

interface DraftItem {
  title: string
  content: string
}

interface SessionData {
  paths: string[]
  activePath: string | null
}

function readDrafts(): DraftItem[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (item): item is DraftItem =>
          !!item &&
          typeof item === 'object' &&
          typeof (item as DraftItem).title === 'string' &&
          typeof (item as DraftItem).content === 'string',
      )
      .slice(0, 20)
  } catch {
    return []
  }
}

function readSession(): SessionData | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SessionData>
    if (!Array.isArray(parsed.paths)) return null
    return {
      paths: parsed.paths.filter((p): p is string => typeof p === 'string'),
      activePath: typeof parsed.activePath === 'string' ? parsed.activePath : null,
    }
  } catch {
    return null
  }
}

/** Restore previously open files from the last session. */
export async function restoreSession(store: ReturnType<typeof useEditorStore>) {
  if (!settings.restoreSession || !isTauri()) return
  const session = readSession()
  if (!session || session.paths.length === 0) return
  const initialTab = store.tabs.length === 1 ? store.tabs[0] : null
  let restored = 0
  for (const path of session.paths) {
    try {
      const markdown = await invoke<string>('open_markdown', { path })
      store.openTab(baseName(path), path, markdown)
      store.addRecent(path)
      restored += 1
    } catch {
      // 文件已被移动或删除，跳过
    }
  }
  if (restored === 0) return
  if (session.activePath) {
    const active = store.tabs.find((t) => t.path === session.activePath)
    if (active) store.setActive(active.id)
  }
  if (initialTab && initialTab.path === null && !initialTab.dirty && initialTab.content === '') {
    store.closeTab(initialTab.id)
  }
  setWindowTitle(store.activeTab?.title ?? '未命名.md')
}

/** Restore untitled drafts left from an unexpected exit. */
export function restoreDrafts(store: ReturnType<typeof useEditorStore>): number {
  const drafts = readDrafts()
  if (drafts.length === 0) return 0
  for (const draft of drafts) {
    store.openDraftTab(draft.title || '未命名.md', draft.content)
  }
  return drafts.length
}

let draftsTimer: number | null = null

function collectDrafts(tabs: Tab[]): DraftItem[] {
  return tabs
    .filter((t) => !t.path && t.dirty)
    .map((t) => ({ title: t.title, content: t.content }))
}

function writeDraftsNow(store: ReturnType<typeof useEditorStore>) {
  if (draftsTimer !== null) {
    window.clearTimeout(draftsTimer)
    draftsTimer = null
  }
  const drafts = collectDrafts(store.tabs)
  try {
    if (drafts.length === 0) localStorage.removeItem(DRAFTS_KEY)
    else localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts))
  } catch {
    // 忽略持久化失败
  }
}

function writeDraftsLater(store: ReturnType<typeof useEditorStore>) {
  if (draftsTimer !== null) window.clearTimeout(draftsTimer)
  draftsTimer = window.setTimeout(() => {
    draftsTimer = null
    writeDraftsNow(store)
  }, 500)
}

function writeSession(store: ReturnType<typeof useEditorStore>) {
  const data: SessionData = {
    paths: store.tabs.map((t) => t.path).filter((p): p is string => p !== null),
    activePath: store.activeTab?.path ?? null,
  }
  try {
    if (data.paths.length === 0) localStorage.removeItem(SESSION_KEY)
    else localStorage.setItem(SESSION_KEY, JSON.stringify(data))
  } catch {
    // 忽略持久化失败
  }
}

let autoSaveInFlight = false

export async function autoSaveDirtyTabs(store: ReturnType<typeof useEditorStore>) {
  if (!isTauri() || autoSaveInFlight) return
  autoSaveInFlight = true
  try {
    flushEditorContent()
    for (const tab of store.tabs) {
      if (!tab.dirty || !tab.path) continue
      const path = tab.path
      const snapshot = tab.content
      try {
        await invoke('save_markdown', { path, content: snapshot })
        const current = store.tabs.find((t) => t.id === tab.id)
        if (current && current.path === path && current.content === snapshot) store.setDirty(tab.id, false)
      } catch {
        // 自动保存失败时保留未保存状态，等待下次重试
      }
    }
    if (store.activeTab) setWindowTitle(store.activeTab.title)
  } finally {
    autoSaveInFlight = false
  }
}

let autoSaveTimer: number | null = null
let persistenceInitialized = false

export function initPersistence(store: ReturnType<typeof useEditorStore>) {
  if (persistenceInitialized) return
  persistenceInitialized = true

  watch(
    () => buildSessionWatchSignature(store.activeId, store.tabs),
    () => writeSession(store),
  )

  watch(
    () => buildDraftWatchSignature(store.tabs),
    () => writeDraftsLater(store),
  )

  const restartAutoSave = () => {
    if (autoSaveTimer !== null) {
      window.clearInterval(autoSaveTimer)
      autoSaveTimer = null
    }
    if (!settings.autoSave) return
    const seconds = Math.max(5, Math.floor(settings.autoSaveInterval))
    autoSaveTimer = window.setInterval(() => {
      void autoSaveDirtyTabs(store)
    }, seconds * 1000)
  }

  watch(() => [settings.autoSave, settings.autoSaveInterval], restartAutoSave, {
    immediate: true,
  })
}

export function flushDraftsOnUnload(store: ReturnType<typeof useEditorStore>) {
  flushEditorContent()
  writeDraftsNow(store)
}
export function clearDrafts() {
  if (draftsTimer !== null) {
    window.clearTimeout(draftsTimer)
    draftsTimer = null
  }
  try {
    localStorage.removeItem(DRAFTS_KEY)
  } catch {
    // 忽略
  }
}