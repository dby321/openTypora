import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { open, save } from '@tauri-apps/plugin-dialog'
import { useEditorStore } from '../stores/editor'
import { getMarkdown, loadMarkdown } from './useEditor'

const MD_FILTERS = [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }]

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

function setTitle(title: string) {
  if (!isTauri()) return
  getCurrentWindow()
    .setTitle(`${title} - openTypora`)
    .catch(() => {})
}

async function loadPath(path: string) {
  const markdown = await invoke<string>('open_markdown', { path })
  const store = useEditorStore()
  const tab = store.openTab(baseName(path), path, markdown)
  store.addRecent(path)
  loadMarkdown(markdown)
  setTitle(tab.title)
}

export async function openFile() {
  if (!isTauri()) return
  const path = await open({ filters: MD_FILTERS, multiple: false })
  if (typeof path !== 'string') return
  await loadPath(path)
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
  const store = useEditorStore()
  const tab = store.newTab()
  loadMarkdown('')
  setTitle(tab.title)
}

export async function saveFile() {
  const store = useEditorStore()
  const tab = store.activeTab
  if (!tab || !isTauri()) return

  let path = tab.path
  if (!path) {
    const chosen = await save({ filters: MD_FILTERS, defaultPath: tab.title })
    if (typeof chosen !== 'string') return
    path = chosen
  }

  const content = getMarkdown()
  await invoke('save_markdown', { path, content })
  store.setPath(tab.id, path, baseName(path))
  store.setDirty(tab.id, false)
  store.addRecent(path)
  setTitle(baseName(path))
}
