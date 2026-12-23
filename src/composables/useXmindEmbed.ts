import { invoke, isTauri } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { useEditorStore } from '../stores/editor'
import { useMindmapStore } from '../stores/mindmap'
import { editorRef, sourceMode } from './useEditor'
import { isDark } from './useTheme'
import { settings } from './useSettings'
import { showToast } from './useToast'
import { mindmapOpen } from './useMindmap'
import { readXmindDocumentFromPath, resolveXmindPath } from '../mindmap/embed'
import { renderMindmapPngBase64 } from '../mindmap/export'
import { bytesToBase64, exportXMindBytes } from '../mindmap/xmindFile'
import { dirnameOf, fileStemOf, normalizePosixPath } from '../utils/path'

const XMIND_FILTERS = [{ name: 'XMind 思维导图', extensions: ['xmind'] }]

function errorText(err: unknown): string {
  return typeof err === 'string' ? err : err instanceof Error ? err.message : String(err)
}

function safeFileName(name: string, fallback = 'mindmap'): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, '_').trim()
  return cleaned || fallback
}

/** Open an .xmind file from an absolute path in the mind map editor. */
export async function openXmindInEditorFromPath(absPath: string): Promise<boolean> {
  if (!isTauri()) {
    showToast('打开 XMind 文件仅在桌面端可用', 'error')
    return false
  }
  try {
    const doc = await readXmindDocumentFromPath(normalizePosixPath(absPath))
    const store = useMindmapStore()
    store.loadDocument(doc, normalizePosixPath(absPath))
    mindmapOpen.value = true
    showToast(`已打开 XMind 导图：${normalizePosixPath(absPath).split('/').pop() ?? ''}`, 'success')
    return true
  } catch (err) {
    showToast(`打开 XMind 文件失败：${errorText(err)}`, 'error')
    return false
  }
}

/** Resolve a Markdown-embedded XMind reference and open it in the editor. */
export function openXmindEmbedInEditor(src: string): void {
  const tab = useEditorStore().activeTab
  const resolved = resolveXmindPath(src, tab?.path ?? null)
  if (!resolved.abs) {
    showToast(resolved.error ?? '无法解析 XMind 路径', 'error')
    return
  }
  void openXmindInEditorFromPath(resolved.abs)
}

/** One-click: pick an .xmind file, copy it into assets/ and embed it via relative path. */
export async function insertXmindFileEmbed(): Promise<boolean> {
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return false
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return false
  }
  const editor = editorRef.value
  if (!editor) return false
  if (!isTauri()) {
    showToast('插入 XMind 文件仅在桌面端可用', 'error')
    return false
  }
  const tab = useEditorStore().activeTab
  if (!tab?.path) {
    showToast('请先保存当前文档，再嵌入 XMind 文件（以生成相对路径）', 'info')
    return false
  }
  try {
    const chosen = await open({ filters: XMIND_FILTERS, multiple: false })
    if (typeof chosen !== 'string') return false
    const dir = dirnameOf(tab.path)
    if (!dir) throw new Error('无法确定当前文档所在目录')
    const relative = await invoke<string>('copy_attachment', {
      baseDir: dir,
      folder: 'assets',
      sourcePath: chosen,
    })
    const alt = fileStemOf(chosen) || '思维导图'
    editor
      .chain()
      .focus()
      .insertContent({ type: 'xmindBlock', attrs: { src: relative, alt, syntax: 'image' } })
      .run()
    showToast(`已嵌入 XMind 文件：${relative}`, 'success')
    return true
  } catch (err) {
    showToast(`嵌入 XMind 文件失败：${errorText(err)}`, 'error')
    return false
  }
}

/** One-click: pick an .xmind file, render it to PNG and insert the image into the document. */
export async function insertXmindImage(): Promise<boolean> {
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return false
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return false
  }
  const editor = editorRef.value
  if (!editor) return false
  if (!isTauri()) {
    showToast('插入 XMind 导图图片仅在桌面端可用', 'error')
    return false
  }
  try {
    const chosen = await open({ filters: XMIND_FILTERS, multiple: false })
    if (typeof chosen !== 'string') return false
    const doc = await readXmindDocumentFromPath(normalizePosixPath(chosen))
    const sheet = doc.sheets[0]
    if (!sheet) throw new Error('XMind 文件中没有画布')
    const png = await renderMindmapPngBase64(sheet, isDark.value, 2)
    const tab = useEditorStore().activeTab
    let src = ''
    if (tab?.path) {
      const dir = dirnameOf(tab.path)
      if (dir) {
        src = await invoke<string>('save_attachment', {
          baseDir: dir,
          folder: 'assets',
          fileName: `${safeFileName(fileStemOf(chosen))}.png`,
          dataBase64: png,
        })
      }
    }
    if (!src) src = `data:image/png;base64,${png}`
    const alt = sheet.title || fileStemOf(chosen) || '思维导图'
    editor.chain().focus().setImage({ src, alt }).run()
    showToast(`已插入思维导图图片：${alt}`, 'success')
    return true
  } catch (err) {
    showToast(`插入思维导图图片失败：${errorText(err)}`, 'error')
    return false
  }
}

/** From the mind map editor: insert the current active sheet as a PNG image. */
export async function insertCurrentMindmapImage(): Promise<boolean> {
  if (sourceMode.value) {
    showToast('请先退出源码模式再插入思维导图', 'info')
    return false
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return false
  }
  const editor = editorRef.value
  if (!editor) {
    showToast('编辑器尚未就绪', 'error')
    return false
  }
  try {
    const store = useMindmapStore()
    const sheet = store.activeSheet
    if (!sheet) throw new Error('没有可用的思维导图画布')
    const png = await renderMindmapPngBase64(sheet, isDark.value, 2)
    const tab = useEditorStore().activeTab
    let src = ''
    if (tab?.path) {
      const dir = dirnameOf(tab.path)
      if (dir) {
        src = await invoke<string>('save_attachment', {
          baseDir: dir,
          folder: 'assets',
          fileName: `${safeFileName(sheet.title || '思维导图')}.png`,
          dataBase64: png,
        })
      }
    }
    if (!src) src = `data:image/png;base64,${png}`
    const alt = sheet.title || '思维导图'
    editor.chain().insertContent({ type: 'image', attrs: { src, alt } }).run()
    mindmapOpen.value = false
    showToast(`已将当前导图图片插入 Markdown：${alt}`, 'success')
    return true
  } catch (err) {
    showToast(`插入当前导图失败：${errorText(err)}`, 'error')
    return false
  }
}

/** From the mind map editor: save the current document into assets/ and embed it by relative path. */
export async function insertCurrentMindmapEmbed(): Promise<boolean> {
  if (sourceMode.value) {
    showToast('请先退出源码模式再插入思维导图', 'info')
    return false
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return false
  }
  const editor = editorRef.value
  if (!editor) {
    showToast('编辑器尚未就绪', 'error')
    return false
  }
  if (!isTauri()) {
    showToast('嵌入 XMind 文件仅在桌面端可用', 'error')
    return false
  }
  const tab = useEditorStore().activeTab
  if (!tab?.path) {
    showToast('请先保存当前 Markdown 文档，再嵌入 XMind 导图', 'info')
    return false
  }
  try {
    const store = useMindmapStore()
    const dir = dirnameOf(tab.path)
    if (!dir) throw new Error('无法确定当前文档所在目录')
    const title = safeFileName(store.activeSheet?.title || '思维导图', '思维导图')
    const bytes = exportXMindBytes(store.doc)
    const relative = await invoke<string>('save_attachment', {
      baseDir: dir,
      folder: 'assets',
      fileName: `${title}.xmind`,
      dataBase64: bytesToBase64(bytes),
    })
    editor
      .chain()
      .insertContent({ type: 'xmindBlock', attrs: { src: relative, alt: title, syntax: 'image' } })
      .run()
    mindmapOpen.value = false
    showToast(`已将当前导图嵌入 Markdown：${relative}`, 'success')
    return true
  } catch (err) {
    showToast(`嵌入当前导图失败：${errorText(err)}`, 'error')
    return false
  }
}
