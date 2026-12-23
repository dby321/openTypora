import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { confirm, open, save } from '@tauri-apps/plugin-dialog'
import { useEditorStore, type Tab } from '../stores/editor'
import { flushEditorContent, getLiveMarkdown } from './useEditor'
import { APP_NAME } from '../constants'

const MD_FILTERS = [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }]

export function baseName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

export function setWindowTitle(title: string) {
  if (!isTauri()) return
  getCurrentWindow()
    .setTitle(`${title} - ${APP_NAME}`)
    .catch(() => {})
}

export function updateWindowTitle() {
  const store = useEditorStore()
  setWindowTitle(store.activeTab?.title ?? '未命名.md')
}

async function loadPath(path: string) {
  const store = useEditorStore()
  flushEditorContent()
  const existing = store.tabs.find((t) => t.path === path)
  if (existing) {
    store.setActive(existing.id)
    store.addRecent(path)
    setWindowTitle(existing.title)
    return
  }
  const markdown = await invoke<string>('open_markdown', { path })
  const raced = store.tabs.find((t) => t.path === path)
  if (raced) {
    store.setActive(raced.id)
    store.addRecent(path)
    setWindowTitle(raced.title)
    return
  }
  const tab = store.openTab(baseName(path), path, markdown)
  store.addRecent(path)
  setWindowTitle(tab.title)
}

export async function openFile() {
  if (!isTauri()) return
  const chosen = await open({ filters: MD_FILTERS, multiple: true })
  const paths = Array.isArray(chosen) ? chosen : typeof chosen === 'string' ? [chosen] : []
  for (const path of paths) {
    await loadPath(path)
  }
}

export async function openPath(path: string) {
  if (!isTauri()) return
  try {
    await loadPath(path)
  } catch {
    // A stale recent-file entry is simply ignored.
  }
}

export function newFile() {
  flushEditorContent()
  const store = useEditorStore()
  const tab = store.newTab()
  setWindowTitle(tab.title)
}

export async function confirmDiscard(tab: Tab): Promise<boolean> {
  if (!tab.dirty) return true
  const message = `“${tab.title}”有未保存的修改，确定放弃吗？`
  if (isTauri()) {
    return confirm(message, {
      title: APP_NAME,
      kind: 'warning',
      okLabel: '放弃修改',
      cancelLabel: '取消',
    })
  }
  return window.confirm(message)
}

export async function closeTab(id: string) {
  flushEditorContent()
  const store = useEditorStore()
  const tab = store.tabs.find((t) => t.id === id)
  if (!tab) return
  if (!(await confirmDiscard(tab))) return
  store.closeTab(id)
  updateWindowTitle()
}

async function doSave(saveAs: boolean) {
  const store = useEditorStore()
  const tab = store.activeTab
  if (!tab || !isTauri()) return

  let path = saveAs ? null : tab.path
  if (!path) {
    const chosen = await save({ filters: MD_FILTERS, defaultPath: tab.path ?? tab.title })
    if (typeof chosen !== 'string') return
    path = chosen
  }

  flushEditorContent()
  const content = getLiveMarkdown()
  await invoke('save_markdown', { path, content })
  store.setPath(tab.id, path, baseName(path))
  if (tab.content !== content) store.updateContent(tab.id, content)
  const current = store.tabs.find((t) => t.id === tab.id)
  if (current && current.content === content) store.setDirty(tab.id, false)
  store.addRecent(path)
  if (store.activeTab?.id === tab.id) setWindowTitle(baseName(path))
}

export function saveFile() {
  return doSave(false)
}

export function saveFileAs() {
  return doSave(true)
}

export function setSourceModeSafe(enabled: boolean) {
  setSourceMode(enabled)
}