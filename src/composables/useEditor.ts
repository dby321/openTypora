import { ref, shallowRef, watch } from 'vue'
import { Editor, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Image from '@tiptap/extension-image'
import Highlight from '@tiptap/extension-highlight'
import { createLowlight, common } from 'lowlight'
import { Placeholder, CharacterCount, Focus } from '@tiptap/extensions'
import { TableKit } from '@tiptap/extension-table'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { convertFileSrc, invoke, isTauri } from '@tauri-apps/api/core'
import { useEditorStore } from '../stores/editor'
import { settings } from './useSettings'
import { showToast } from './useToast'
import { SearchHighlight } from '../extensions/searchHighlight'
import { MathInline, MathBlock } from '../extensions/math'
import { CodeBlockWithMermaid, MermaidBlock } from '../extensions/mermaid'
import { TocBlock } from '../extensions/toc'
import { FrontMatter } from '../extensions/frontMatter'
import { FootnoteReference, FootnoteDefinition } from '../extensions/footnotes'
import { CustomSubscript, CustomSuperscript } from '../extensions/subSuperscript'
import { SmartTyping } from '../extensions/typing'
import { EmojiShortcode } from '../extensions/emoji'
import { Annotation } from '../extensions/annotation'
import { XMindBlock } from '../extensions/xmind'

const lowlight = createLowlight(common)

/** Shared Tiptap editor instance (single editor, one active document at a time). */
export const editorRef = shallowRef<Editor | null>(null)

/** 源码模式状态与源码文本。 */
export const sourceMode = ref(false)
export const sourceText = ref('')

/** 图片预览灯箱状态。 */
export const previewImageSrc = ref<string | null>(null)
export const previewImageAlt = ref('')

export function openImagePreview(src: string, alt = '') {
  previewImageSrc.value = src
  previewImageAlt.value = alt
}

export function closeImagePreview() {
  previewImageSrc.value = null
  previewImageAlt.value = ''
}

let initialized = false

export function toPosixPath(path: string): string {
  return path.replace(/\\/g, '/')
}

function isLocalPath(src: string): boolean {
  const path = toPosixPath(src)
  return /^[a-zA-Z]:\//.test(path) || (path.startsWith('/') && !path.startsWith('//'))
}

/** 把本地绝对路径或相对当前文件的路径转成 WebView 可加载的 asset URL（仅用于显示，不改变 Markdown 原文）。 */
export function resolveImageSrc(src: string, basePath?: string | null): string {
  if (!src || !isTauri()) return src
  let raw = src
  if (!isLocalPath(raw) && !/^(https?:|data:|blob:|asset:)/i.test(raw) && basePath) {
    const base = toPosixPath(basePath)
    const dir = base.split('/').slice(0, -1).join('/')
    if (dir) raw = `${dir}/${raw.replace(/^\.\//, '')}`
  }
  if (isLocalPath(raw)) {
    try {
      return convertFileSrc(toPosixPath(raw))
    } catch {
      return src
    }
  }
  return src
}

function openLink(href: string) {
  if (!/^(https?:|mailto:)/i.test(href)) return
  if (isTauri()) {
    invoke('open_external', { url: href }).catch((err) => {
      showToast(`打开链接失败：${String(err)}`, 'error')
    })
  } else {
    window.open(href, '_blank', 'noopener,noreferrer')
  }
}

const LocalImage = Image.extend({
  renderHTML({ HTMLAttributes }) {
    const src = typeof HTMLAttributes.src === 'string' ? HTMLAttributes.src : ''
    const base = useEditorStore().activeTab?.path ?? null
    return [
      'img',
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        src: resolveImageSrc(src, base),
      }),
    ]
  },
})

function baseDirOf(path: string | null): string {
  if (!path) return ''
  const posix = toPosixPath(path)
  const parts = posix.split('/')
  parts.pop()
  let dir = parts.join('/')
  if (/^[a-zA-Z]:$/.test(dir)) dir += '/'
  if (dir === '' && posix.startsWith('/')) dir = '/'
  return dir
}

function mimeToExt(type: string): string {
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg',
  }
  return map[type] ?? 'png'
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const index = result.indexOf(',')
      resolve(index >= 0 ? result.slice(index + 1) : result)
    }
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

async function saveImageFiles(files: File[]): Promise<Array<{ src: string; alt: string }>> {
  const tab = useEditorStore().activeTab
  const dir = baseDirOf(tab?.path ?? null)
  const saved: Array<{ src: string; alt: string }> = []
  for (const file of files) {
    try {
      const ext = mimeToExt(file.type)
      const base64 = await fileToBase64(file)
      let src = ''
      if (isTauri() && dir) {
        const fileName = `image-${Date.now()}-${Math.floor(Math.random() * 1000)}.${ext}`
        src = await invoke<string>('save_attachment', {
          baseDir: dir,
          folder: 'assets',
          fileName,
          dataBase64: base64,
        })
      } else {
        src = `data:${file.type || 'image/png'};base64,${base64}`
      }
      const alt = file.name && !/^image\./i.test(file.name) ? file.name.replace(/\.[^.]+$/, '') : ''
      saved.push({ src, alt })
    } catch (err) {
      showToast(`图片保存失败：${typeof err === 'string' ? err : String(err)}`, 'error')
    }
  }
  return saved
}

async function insertPastedImages(files: File[], position?: number) {
  const editor = editorRef.value
  if (!editor) return
  const saved = await saveImageFiles(files)
  if (saved.length === 0) return
  if (position !== undefined) {
    const pos = Math.max(1, Math.min(position, editor.state.doc.content.size))
    editor.commands.setTextSelection(pos)
  }
  for (const image of saved) {
    editorRef.value?.chain().focus().setImage(image).run()
  }
}

function centerSelection() {
  if (!settings.typewriterMode || sourceMode.value) return
  const editor = editorRef.value
  const container = document.getElementById('editor-scroll')
  if (!editor || !container) return
  const { from, to } = editor.state.selection
  if (from !== to) return
  try {
    const coords = editor.view.coordsAtPos(from)
    const rect = container.getBoundingClientRect()
    const center = rect.top + rect.height / 2
    if (coords.top < rect.top + 60 || coords.bottom > rect.bottom - 60) {
      container.scrollTop += coords.top - center
    }
  } catch {
    // 编辑器尚未布局时忽略
  }
}

export function initEditor() {
  if (initialized) return
  initialized = true

  const store = useEditorStore()

  const editor = new Editor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        trailingNode: { node: 'paragraph' },
        link: { openOnClick: false, autolink: true },
      }),
      CodeBlockWithMermaid.configure({
        lowlight,
        enableTabIndentation: true,
        tabSize: 2,
        HTMLAttributes: { class: 'code-block' },
      }),
      Highlight.configure({ multicolor: false }),
      CustomSubscript,
      CustomSuperscript,
      LocalImage.configure({ allowBase64: true }),
      TableKit.configure({ table: { resizable: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Focus.configure({ className: 'has-focus', mode: 'shallowest' }),
      SearchHighlight,
      MathInline,
      MathBlock,
      MermaidBlock,
      TocBlock,
      FrontMatter,
      FootnoteReference,
      FootnoteDefinition,
      SmartTyping,
      EmojiShortcode,
      Annotation,
      XMindBlock,
      Placeholder.configure({
        placeholder: '开始输入……支持 Markdown 快捷语法（# 标题、**粗体**、- 列表、> 引用、$公式$、==高亮==）',
      }),
      CharacterCount,
      Markdown.configure({
        markedOptions: { gfm: true },
        indentation: { style: 'space', size: 2 },
      }),
    ],
    content: '',
    contentType: 'markdown',
    editable: !settings.readOnly,
    editorProps: {
      attributes: {
        class: 'tiptap-prose focus:outline-none',
        spellcheck: settings.spellcheck ? 'true' : 'false',
      },
      handleClick(_view, _pos, event) {
        const target = event.target as HTMLElement | null
        const image = target?.closest('img') as HTMLImageElement | null
        if (image && event.detail >= 2) {
          event.preventDefault()
          openImagePreview(image.currentSrc || image.src, image.alt)
          return true
        }
        const anchor = target?.closest('a')
        if (!anchor) return false
        event.preventDefault()
        if (event.ctrlKey || event.metaKey) {
          const href = anchor.getAttribute('href') ?? ''
          openLink(href)
        }
        return true
      },
      handlePaste(_view, event) {
        const items = Array.from(event.clipboardData?.items ?? [])
        const files = items
          .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
          .map((item) => item.getAsFile())
          .filter((file): file is File => file !== null)
        if (files.length === 0) return false
        event.preventDefault()
        void insertPastedImages(files)
        return true
      },
      handleDrop(view, event, _slice, moved) {
        if (moved) return false
        const files = Array.from(event.dataTransfer?.files ?? []).filter((file) =>
          file.type.startsWith('image/'),
        )
        if (files.length === 0) return false
        event.preventDefault()
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
        void insertPastedImages(files, coords?.pos)
        return true
      },
    },
    onUpdate: () => {
      const tab = store.activeTab
      if (!tab) return
      store.updateContent(tab.id, editor.getMarkdown())
      store.setDirty(tab.id, true)
    },
  })

  editorRef.value = editor
  editor.on('selectionUpdate', centerSelection)

  watch(
    () => settings.spellcheck,
    (enabled) => {
      editorRef.value?.view.dom.setAttribute('spellcheck', enabled ? 'true' : 'false')
    },
  )

  watch(
    () => settings.readOnly,
    (readOnly) => {
      editorRef.value?.setEditable(!readOnly)
    },
  )

  // Whenever the active document changes, push its markdown into the editor.
  watch(
    () => store.activeTab?.id,
    () => {
      const tab = store.activeTab
      if (tab) {
        editor.commands.setContent(tab.content, { contentType: 'markdown', emitUpdate: false })
        if (sourceMode.value) sourceText.value = tab.content
      }
    },
    { immediate: true },
  )
}

export function loadMarkdown(markdown: string) {
  editorRef.value?.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false })
}

export function getMarkdown(): string {
  return editorRef.value?.getMarkdown() ?? ''
}

export function setSourceMode(enabled: boolean) {
  if (enabled === sourceMode.value) return
  const store = useEditorStore()
  if (enabled) {
    sourceText.value = getMarkdown()
    sourceMode.value = true
    return
  }
  const markdown = sourceText.value
  sourceMode.value = false
  loadMarkdown(markdown)
  const tab = store.activeTab
  if (tab && markdown !== tab.content) {
    store.updateContent(tab.id, markdown)
    store.setDirty(tab.id, true)
  }
}

export function toggleSourceMode() {
  setSourceMode(!sourceMode.value)
}

export function onSourceInput(value: string) {
  sourceText.value = value
  const store = useEditorStore()
  const tab = store.activeTab
  if (!tab) return
  store.updateContent(tab.id, value)
  store.setDirty(tab.id, true)
}

export function destroyEditor() {
  editorRef.value?.destroy()
  editorRef.value = null
  sourceMode.value = false
  sourceText.value = ''
  initialized = false
}
