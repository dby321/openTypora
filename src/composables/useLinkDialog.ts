import { reactive } from 'vue'
import { editorRef, sourceMode } from './useEditor'
import { settings } from './useSettings'
import { showToast } from './useToast'

export const linkDialog = reactive({
  open: false,
  href: '',
  text: '',
  selectedText: '',
  from: 0,
  to: 0,
  hasExisting: false,
})

export function openLinkDialog() {
  const editor = editorRef.value
  if (!editor) return
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  const { from, to } = editor.state.selection
  const selectedText = from !== to ? editor.state.doc.textBetween(from, to, ' ') : ''
  const existingHref = editor.getAttributes('link').href
  linkDialog.open = true
  linkDialog.href = typeof existingHref === 'string' ? existingHref : ''
  linkDialog.text = selectedText
  linkDialog.selectedText = selectedText
  linkDialog.from = from
  linkDialog.to = to
  linkDialog.hasExisting = editor.isActive('link')
}

export function closeLinkDialog() {
  linkDialog.open = false
}

function normalizeHref(raw: string): string {
  const value = raw.trim()
  if (!value) return ''
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return value
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`
  if (value.startsWith('/') || value.startsWith('#') || value.startsWith('./') || value.startsWith('../')) {
    return value
  }
  return `https://${value}`
}

export function applyLink(payload: { text: string; href: string }): string | null {
  const editor = editorRef.value
  if (!editor) return '编辑器尚未就绪'
  if (settings.readOnly) return '当前为只读模式'
  const href = normalizeHref(payload.href)
  if (!href) return '请输入链接地址'
  const text = payload.text.trim() || payload.href.trim()
  const size = editor.state.doc.content.size
  const from = Math.max(0, Math.min(linkDialog.from, size))
  const to = Math.max(from, Math.min(linkDialog.to, size))
  const sameText = from !== to && text === linkDialog.selectedText
  if (sameText) {
    editor.chain().focus().setTextSelection({ from, to }).setLink({ href }).run()
  } else {
    const node = {
      type: 'text',
      text,
      marks: [{ type: 'link', attrs: { href } }],
    }
    editor.chain().focus().insertContentAt({ from, to }, node).run()
  }
  linkDialog.open = false
  return null
}

export function removeLink() {
  const editor = editorRef.value
  if (!editor || settings.readOnly) return
  editor.chain().focus().extendMarkRange('link').unsetLink().run()
  linkDialog.open = false
}
