import { ref, watch } from 'vue'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { useEditorStore } from '../stores/editor'
import { editorRef, onSourceInput, sourceMode, sourceText } from './useEditor'
import { sidebarCollapsed, sidebarMobileOpen, sidebarPanel } from './useWorkspace'
import { isMobile } from './useResponsive'
import { settings } from './useSettings'
import { showToast } from './useToast'
import {
  parseAnnotationPayload,
  serializeAnnotationPayload,
} from '../extensions/annotation'
import {
  baseNameOf,
  isAbsolutePath,
  normalizePosixPath,
  relativePathBetween,
  resolveRelativePath,
} from '../utils/path'

export interface AnnotationItem {
  key: string
  pos: number
  comment: string
  file: string
  context: string
  sourceOffset?: number
  sourceLength?: number
}

export interface AnnotationDialogState {
  mode: 'add' | 'edit'
  pos: number
  from: number
  to: number
  quote: string
  comment: string
  file: string
  basePath: string | null
  sourceOffset?: number
  sourceLength?: number
}

export interface AnnotationFileRead {
  ok: boolean
  content?: string
  missing?: boolean
  error?: string
}

export const annotationItems = ref<AnnotationItem[]>([])
export const annotationDialog = ref<AnnotationDialogState | null>(null)

function errorText(err: unknown): string {
  return typeof err === 'string' ? err : err instanceof Error ? err.message : String(err)
}

function buildContext(text: string, center: number, radius = 34): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const start = Math.max(0, center - radius)
  const end = Math.min(clean.length, center + radius)
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`
}

function sameAnnotations(a: AnnotationItem[], b: AnnotationItem[]): boolean {
  return a.length === b.length && a.every((item, i) => {
    const other = b[i]
    return item.key === other.key && item.pos === other.pos && item.comment === other.comment && item.file === other.file && item.context === other.context && item.sourceOffset === other.sourceOffset && item.sourceLength === other.sourceLength
  })
}

function assignAnnotationItems(items: AnnotationItem[]) {
  if (!sameAnnotations(annotationItems.value, items)) annotationItems.value = items
}

export function refreshAnnotations() {
  const items: AnnotationItem[] = []
  if (sourceMode.value) {
    const lines = sourceText.value.split('\n')
    let offset = 0
    let fence: { char: string; len: number } | null = null
    const pattern = /\{>>((?:\\[\s\S]|[^\\])*?)<<\}/g
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const fenceMatch = /^[ \t]*(`{3,}|~{3,})/.exec(line)
      if (fenceMatch) {
        const marker = fenceMatch[1]
        if (!fence) fence = { char: marker[0], len: marker.length }
        else if (fence.char === marker[0] && marker.length >= fence.len) fence = null
        offset += line.length + 1
        continue
      }
      if (!fence) {
        pattern.lastIndex = 0
        let match: RegExpExecArray | null
        while ((match = pattern.exec(line)) !== null) {
          const payload = parseAnnotationPayload(match[1])
          const lineOffset = offset + match.index
          items.push({
            key: 's-' + lineOffset,
            pos: -1,
            comment: payload.comment,
            file: payload.file,
            context: buildContext(line, match.index),
            sourceOffset: lineOffset,
            sourceLength: match[0].length,
          })
        }
      }
      offset += line.length + 1
    }
    assignAnnotationItems(items)
    return
  }

  const editor = editorRef.value
  if (!editor) {
    assignAnnotationItems([])
    return
  }
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'annotation') return
    const comment = String(node.attrs.comment ?? '')
    const file = String(node.attrs.file ?? '')
    let context = ''
    try {
      const $pos = editor.state.doc.resolve(pos)
      const parent = $pos.parent
      const text = parent.textContent
      // The inline atom itself has no text, so parentOffset matches the surrounding text position.
      context = buildContext(text, Math.min($pos.parentOffset, text.length))
    } catch {
      context = ''
    }
    items.push({
      key: 'e-' + pos,
      pos,
      comment,
      file,
      context,
    })
  })
  assignAnnotationItems(items)
}

let initialized = false
let annotationTimer: number | null = null
let annotationsBoundEditor: typeof editorRef.value = null
let stopAnnotationsWatch: (() => void) | null = null

function clearAnnotationTimer() {
  if (annotationTimer !== null) {
    window.clearTimeout(annotationTimer)
    annotationTimer = null
  }
}

function onAnnotationsTransaction({ transaction }: { transaction: { docChanged: boolean } }) {
  if (transaction.docChanged) scheduleAnnotationsRefresh()
}

function scheduleAnnotationsRefresh() {
  if (annotationTimer !== null) window.clearTimeout(annotationTimer)
  annotationTimer = window.setTimeout(() => {
    annotationTimer = null
    refreshAnnotations()
  }, 120)
}

export function destroyAnnotations() {
  clearAnnotationTimer()
  annotationsBoundEditor?.off('transaction', onAnnotationsTransaction)
  annotationsBoundEditor = null
  stopAnnotationsWatch?.()
  stopAnnotationsWatch = null
  initialized = false
}

export function initAnnotations() {
  if (initialized) return
  initialized = true
  annotationsBoundEditor = editorRef.value
  annotationsBoundEditor?.on('transaction', onAnnotationsTransaction)
  const store = useEditorStore()
  const stopSource = watch(sourceText, () => {
    if (sourceMode.value) scheduleAnnotationsRefresh()
  })
  const stopScope = watch([sourceMode, () => store.activeId, () => store.activeTab?.path], () => {
    clearAnnotationTimer()
    refreshAnnotations()
  })
  stopAnnotationsWatch = () => {
    stopSource()
    stopScope()
  }
  refreshAnnotations()
}

export function showAnnotationsPanel() {
  refreshAnnotations()
  sidebarPanel.value = 'annotations'
  sidebarCollapsed.value = false
  if (isMobile.value) sidebarMobileOpen.value = true
}

export function startAddAnnotation() {
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  const editor = editorRef.value
  if (!editor) return
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  const { from, to } = editor.state.selection
  if (from === to) {
    showToast('请先选中要批注的文字', 'info')
    return
  }
  const tab = useEditorStore().activeTab
  const quote = editor.state.doc.textBetween(from, to, ' ').trim()
  annotationDialog.value = {
    mode: 'add',
    pos: -1,
    from,
    to,
    quote: quote.length > 100 ? `${quote.slice(0, 100)}…` : quote,
    comment: '',
    file: '',
    basePath: tab?.path ?? null,
  }
}

export function openEditAnnotationAt(pos: number) {
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  const editor = editorRef.value
  if (!editor) return
  const node = editor.state.doc.nodeAt(pos)
  if (!node || node.type.name !== 'annotation') return
  const tab = useEditorStore().activeTab
  annotationDialog.value = {
    mode: 'edit',
    pos,
    from: pos,
    to: pos,
    quote: '',
    comment: String(node.attrs.comment ?? ''),
    file: String(node.attrs.file ?? ''),
    basePath: tab?.path ?? null,
  }
}

export function openEditAnnotationItem(item: AnnotationItem) {
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  if (sourceMode.value) {
    if (item.sourceOffset == null || item.sourceLength == null) return
    const tab = useEditorStore().activeTab
    annotationDialog.value = {
      mode: 'edit',
      pos: -1,
      from: 0,
      to: 0,
      quote: '',
      comment: item.comment,
      file: item.file,
      basePath: tab?.path ?? null,
      sourceOffset: item.sourceOffset,
      sourceLength: item.sourceLength,
    }
    return
  }
  openEditAnnotationAt(item.pos)
}

export function resolveAnnotationFile(
  file: string,
  basePath: string | null,
): { abs: string | null; error?: string } {
  const raw = file.trim().replace(/^@/, '')
  if (!raw) return { abs: null, error: '未指定批注文件路径' }
  if (isAbsolutePath(raw)) return { abs: normalizePosixPath(raw) }
  if (!basePath) return { abs: null, error: '请先保存当前文档，以便解析相对路径' }
  return { abs: resolveRelativePath(basePath, raw) }
}

async function readTextRaw(abs: string): Promise<AnnotationFileRead> {
  if (!isTauri()) return { ok: false, error: '读取本地批注文件仅在桌面端可用' }
  try {
    const content = await invoke<string>('read_text_file', { path: abs })
    return { ok: true, content }
  } catch (err) {
    const message = errorText(err)
    if (/No such file|os error 2|not found|cannot find|找不到/i.test(message)) {
      return { ok: false, missing: true, error: message }
    }
    return { ok: false, error: message }
  }
}

export async function readAnnotationFile(
  file: string,
  basePath: string | null,
): Promise<AnnotationFileRead> {
  const resolved = resolveAnnotationFile(file, basePath)
  if (!resolved.abs) return { ok: false, error: resolved.error }
  return readTextRaw(resolved.abs)
}

export async function readAnnotationFileContent(
  file: string,
  basePath?: string | null,
): Promise<string> {
  const base =
    basePath === undefined ? useEditorStore().activeTab?.path ?? null : basePath
  const resolved = resolveAnnotationFile(file, base)
  if (!resolved.abs) throw new Error(resolved.error ?? '批注文件路径无效')
  if (!isTauri()) throw new Error('读取本地批注文件仅在桌面端可用')
  return await invoke<string>('read_text_file', { path: resolved.abs })
}

export function relativeAnnotationFilePath(
  basePath: string | null,
  targetAbs: string,
): string | null {
  if (!basePath) return null
  return relativePathBetween(basePath, targetAbs)
}

export function suggestAnnotationFileDialogFilter() {
  return [{ name: '批注文件', extensions: ['md', 'markdown', 'txt'] }]
}

export async function pickAnnotationFile(
  basePath: string | null,
): Promise<{ relative?: string; error?: string }> {
  if (!isTauri()) return { error: '仅桌面端可用' }
  let chosen: string | string[] | null
  try {
    chosen = await openDialog({
      filters: suggestAnnotationFileDialogFilter(),
      multiple: false,
    })
  } catch (err) {
    return { error: `选择文件失败：${errorText(err)}` }
  }
  if (typeof chosen !== 'string') return {}
  if (!basePath) return { error: '请先保存当前文档，再选择批注文件以生成相对路径' }
  const relative = relativePathBetween(basePath, chosen)
  if (!relative) return { error: '所选文件与当前文档不在同一路径下，无法生成相对路径' }
  return { relative }
}

export async function saveAnnotation(payload: {
  comment: string
  file: string
  basePath: string | null
}): Promise<string | null> {
  const state = annotationDialog.value
  if (!state) return '批注对话框已关闭'
  const file = payload.file.trim().replace(/^@/, '')
  const comment = payload.comment
  if (!file && !comment.trim()) return '请输入批注内容或指定批注文件'
  let storedComment = comment
  if (file) {
    if (!isTauri()) return '相对路径批注文件仅在桌面端可用'
    const resolved = resolveAnnotationFile(file, payload.basePath)
    if (!resolved.abs) return resolved.error ?? '批注文件路径无效'
    const current = await readTextRaw(resolved.abs)
    if (current.ok) {
      if ((current.content ?? '') !== comment) {
        try {
          await invoke('save_markdown', { path: resolved.abs, content: comment })
        } catch (err) {
          return `保存批注文件失败：${errorText(err)}`
        }
      }
    } else if (current.missing) {
      if (!comment.trim()) return '批注文件不存在，请输入批注内容以创建文件'
      try {
        await invoke('save_markdown', { path: resolved.abs, content: comment })
      } catch (err) {
        return `创建批注文件失败：${errorText(err)}`
      }
    } else {
      return current.error ?? '读取批注文件失败'
    }
    storedComment = ''
  }

  if (sourceMode.value) {
    if (
      state.mode === 'edit' &&
      state.sourceOffset != null &&
      state.sourceLength != null
    ) {
      const raw = serializeAnnotationPayload(comment, file)
      const next =
        sourceText.value.slice(0, state.sourceOffset) +
        raw +
        sourceText.value.slice(state.sourceOffset + state.sourceLength)
      onSourceInput(next)
      annotationDialog.value = null
      refreshAnnotations()
      showToast('已更新批注', 'success')
      return null
    }
    return '请先切回所见即所得模式再添加批注'
  }

  const editor = editorRef.value
  if (!editor) return '编辑器尚未就绪'
  if (settings.readOnly) return '当前为只读模式'
  const attrs = { comment: storedComment, file }
  if (state.mode === 'add') {
    const pos = Math.max(0, Math.min(state.to, editor.state.doc.content.size))
    editor.chain().focus().insertContentAt(pos, { type: 'annotation', attrs }).run()
  } else {
    const node = editor.state.doc.nodeAt(state.pos)
    if (!node || node.type.name !== 'annotation') return '批注已不存在，可能已被删除'
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.setNodeMarkup(state.pos, undefined, attrs)
        return true
      })
      .run()
  }
  annotationDialog.value = null
  refreshAnnotations()
  showToast(state.mode === 'add' ? '已添加批注' : '已更新批注', 'success')
  return null
}

export function deleteAnnotationAt(pos: number) {
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  const editor = editorRef.value
  if (!editor) return
  const node = editor.state.doc.nodeAt(pos)
  if (!node || node.type.name !== 'annotation') return
  editor
    .chain()
    .focus()
    .deleteRange({ from: pos, to: pos + node.nodeSize })
    .run()
  refreshAnnotations()
  showToast('已删除批注', 'success')
}

export function deleteAnnotationItem(item: AnnotationItem) {
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  if (sourceMode.value) {
    if (item.sourceOffset == null || item.sourceLength == null) return
    const next =
      sourceText.value.slice(0, item.sourceOffset) +
      sourceText.value.slice(item.sourceOffset + item.sourceLength)
    onSourceInput(next)
    refreshAnnotations()
    showToast('已删除批注', 'success')
    return
  }
  deleteAnnotationAt(item.pos)
}

export function jumpToAnnotation(item: AnnotationItem) {
  if (isMobile.value) sidebarMobileOpen.value = false
  if (sourceMode.value) {
    if (item.sourceOffset == null || item.sourceLength == null) return
    const textarea = document.getElementById('source-editor') as HTMLTextAreaElement | null
    if (!textarea) return
    textarea.focus()
    textarea.setSelectionRange(item.sourceOffset, item.sourceOffset + item.sourceLength)
    const line = sourceText.value.slice(0, item.sourceOffset).split('\n').length - 1
    textarea.scrollTop = Math.max(0, line * 24 - 80)
    window.dispatchEvent(new CustomEvent('opentypora-caret'))
    return
  }
  const editor = editorRef.value
  if (!editor) return
  const dom = editor.view.nodeDOM(item.pos) as HTMLElement | null
  if (dom && typeof dom.scrollIntoView === 'function') {
    dom.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  editor.chain().focus().setTextSelection(item.pos + 1).run()
}

/** Base file name of a referenced annotation file, for compact sidebar labels. */
export function annotationFileName(file: string): string {
  return baseNameOf(file)
}