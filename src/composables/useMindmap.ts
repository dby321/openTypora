import { ref } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'
import { useMindmapStore } from '../stores/mindmap'
import { useEditorStore } from '../stores/editor'
import { base64ToBytes, bytesToBase64, exportXMindBytes, importXMindBytes } from '../mindmap/xmindFile'
import { markdownToMindMap, mindmapToMarkdown } from '../mindmap/markdown'
import { buildMindmapSvg, renderMindmapPngBase64 } from '../mindmap/export'
import { isDark } from './useTheme'
import { editorRef, getMarkdown, loadMarkdown, sourceMode, sourceText } from './useEditor'
import { updateWindowTitle } from './useFiles'
import { showToast } from './useToast'
import { notifyXmindChanged } from './useXmindEvents'

export const mindmapOpen = ref(false)

function currentDoc() {
  return useMindmapStore()
}

export function openMindmapTemplate(templateId = 'blank') {
  const store = currentDoc()
  store.newDocument(templateId)
  mindmapOpen.value = true
}

export function showMindmapEditor() {
  mindmapOpen.value = true
}

export function closeMindmapEditor() {
  mindmapOpen.value = false
  notifyXmindChanged()
}

export async function openMindmapFile() {
  if (!isTauri()) {
    showToast('打开 .xmind 文件仅在桌面端可用', 'error')
    return
  }
  try {
    const chosen = await open({
      filters: [{ name: 'XMind 思维导图', extensions: ['xmind'] }],
      multiple: false,
    })
    if (typeof chosen !== 'string') return
    const base64 = await invoke<string>('read_binary_base64', { path: chosen })
    const bytes = base64ToBytes(base64)
    const imported = importXMindBytes(bytes)
    const store = currentDoc()
    store.loadDocument(imported, chosen)
    mindmapOpen.value = true
    showToast('已打开 XMind 文件', 'success')
  } catch (err) {
    showToast(`打开 XMind 文件失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

export async function saveMindmapFile(saveAs = false) {
  if (!isTauri()) {
    showToast('保存功能仅在桌面端可用', 'error')
    return false
  }
  const store = currentDoc()
  let path = saveAs ? null : store.filePath
  if (!path) {
    const title = (store.activeSheet?.title || '思维导图').replace(/[\\/:*?"<>|]/g, '_')
    try {
      const chosen = await save({
        filters: [{ name: 'XMind 思维导图', extensions: ['xmind'] }],
        defaultPath: `${title}.xmind`,
      })
      if (typeof chosen !== 'string') return false
      path = chosen
    } catch (err) {
      showToast(`保存失败：${typeof err === 'string' ? err : String(err)}`, 'error')
      return false
    }
  }
  try {
    const bytes = exportXMindBytes(store.doc)
    await invoke('save_binary', { path, dataBase64: bytesToBase64(bytes) })
    store.markSaved(path)
    notifyXmindChanged()
    showToast('已保存 XMind 文件', 'success')
    return true
  } catch (err) {
    showToast(`保存失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    return false
  }
}

async function chooseExportPath(extension: string, filterName: string, extensions: string[]): Promise<string | null> {
  const store = currentDoc()
  const title = (store.activeSheet?.title || '思维导图').replace(/[\\/:*?"<>|]/g, '_')
  try {
    const chosen = await save({
      filters: [{ name: filterName, extensions }],
      defaultPath: `${title}.${extension}`,
    })
    return typeof chosen === 'string' ? chosen : null
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    return null
  }
}

export async function exportMindmapSvgFile() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  const path = await chooseExportPath('svg', 'SVG 矢量图', ['svg'])
  if (!path) return
  try {
    const store = currentDoc()
    const { svg } = buildMindmapSvg(store.activeSheet, isDark.value)
    await invoke('save_markdown', { path, content: svg })
    showToast('已导出 SVG', 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

export async function exportMindmapPngFile() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  const path = await chooseExportPath('png', 'PNG 图片', ['png'])
  if (!path) return
  try {
    const store = currentDoc()
    const base64 = await renderMindmapPngBase64(store.activeSheet, isDark.value, 2)
    await invoke('save_binary', { path, dataBase64: base64 })
    showToast('已导出 PNG', 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

export async function exportMindmapMarkdownFile() {
  if (!isTauri()) {
    showToast('导出功能仅在桌面端可用', 'error')
    return
  }
  const path = await chooseExportPath('md', 'Markdown', ['md', 'markdown'])
  if (!path) return
  try {
    const store = currentDoc()
    await invoke('save_markdown', { path, content: mindmapToMarkdown(store.activeSheet) })
    showToast('已导出 Markdown', 'success')
  } catch (err) {
    showToast(`导出失败：${typeof err === 'string' ? err : String(err)}`, 'error')
  }
}

export async function exportMindmapPdf() {
  const store = currentDoc()
  const { svg } = buildMindmapSvg(store.activeSheet, isDark.value)
  let container = document.getElementById('mindmap-print-root')
  if (!container) {
    container = document.createElement('div')
    container.id = 'mindmap-print-root'
    document.body.appendChild(container)
  }
  container.innerHTML = svg
  document.body.classList.add('mindmap-printing')
  setTimeout(() => {
    window.print()
    setTimeout(() => {
      document.body.classList.remove('mindmap-printing')
      container?.remove()
    }, 300)
  }, 100)
}

export function convertCurrentMarkdownToMindmap() {
  const content = sourceMode.value ? sourceText.value : getMarkdown()
  const editorStore = useEditorStore()
  const title = editorStore.activeTab?.title?.replace(/\.(md|markdown|txt)$/i, '') || '思维导图'
  const hasContent = content.trim().length > 0
  const markdown = hasContent ? content : `# ${title}\n\n- 主题 1\n- 主题 2\n  - 子主题`
  const doc = markdownToMindMap(markdown, title)
  const store = currentDoc()
  store.loadDocument(doc, null)
  mindmapOpen.value = true
  showToast('已从当前 Markdown 生成思维导图', 'success')
}

export function convertMindmapToMarkdownTab() {
  const store = currentDoc()
  const markdown = mindmapToMarkdown(store.activeSheet)
  const title = (store.activeSheet?.title || '思维导图').replace(/[\\/:*?"<>|]/g, '_')
  const editorStore = useEditorStore()
  const tab = editorStore.openDraftTab(`${title}.md`, markdown)
  if (editorRef.value) {
    loadMarkdown(markdown)
    editorStore.updateContent(tab.id, markdown)
    editorStore.setDirty(tab.id, false)
  }
  mindmapOpen.value = false
  updateWindowTitle()
  showToast('已生成 Markdown 文档', 'success')
}
