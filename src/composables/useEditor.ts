import { ref, shallowRef, watch } from 'vue'
import { Editor, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Image from '@tiptap/extension-image'
import { Placeholder, CharacterCount } from '@tiptap/extensions'
import { convertFileSrc, isTauri } from '@tauri-apps/api/core'
import { useEditorStore } from '../stores/editor'

/** Shared Tiptap editor instance (single editor, one active document at a time). */
export const editorRef = shallowRef<Editor | null>(null)

/** 源码模式状态与源码文本。 */
export const sourceMode = ref(false)
export const sourceText = ref('')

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

export function initEditor() {
  if (initialized) return
  initialized = true

  const store = useEditorStore()

  const editor = new Editor({
    extensions: [
      StarterKit,
      LocalImage.configure({ allowBase64: true }),
      Placeholder.configure({
        placeholder: '开始输入……支持 Markdown 快捷语法（# 标题、**粗体**、- 列表、> 引用）',
      }),
      CharacterCount,
      Markdown.configure({
        markedOptions: { gfm: true },
        indentation: { style: 'space', size: 2 },
      }),
    ],
    content: '',
    contentType: 'markdown',
    editorProps: {
      attributes: {
        class: 'tiptap-prose focus:outline-none',
        spellcheck: 'false',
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
