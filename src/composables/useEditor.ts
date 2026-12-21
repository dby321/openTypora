import { shallowRef, watch } from 'vue'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Image from '@tiptap/extension-image'
import { Placeholder, CharacterCount } from '@tiptap/extensions'
import { useEditorStore } from '../stores/editor'

/** Shared Tiptap editor instance (single editor, one active document at a time). */
export const editorRef = shallowRef<Editor | null>(null)

let initialized = false

export function initEditor() {
  if (initialized) return
  initialized = true

  const store = useEditorStore()

  const editor = new Editor({
    extensions: [
      StarterKit,
      Image,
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

export function destroyEditor() {
  editorRef.value?.destroy()
  editorRef.value = null
  initialized = false
}
