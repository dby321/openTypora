import { useEditorStore } from '../stores/editor'
import { editorRef, sourceMode } from './useEditor'
import { openMathDialog } from './useMathDialog'
import { settings } from './useSettings'
import { showToast } from './useToast'

export function insertTableOfContents() {
  const editor = editorRef.value
  if (!editor || sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  editor.chain().focus().insertContent({ type: 'tocBlock' }).run()
}

export function insertFootnote() {
  const editor = editorRef.value
  if (!editor || sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  const used = new Set<string>()
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'footnoteReference' || node.type.name === 'footnoteDefinition') {
      used.add(String(node.attrs.label ?? ''))
    }
  })
  let n = 1
  while (used.has(String(n))) n++
  const label = String(n)
  const { from, to } = editor.state.selection
  editor
    .chain()
    .focus()
    .insertContentAt({ from, to }, { type: 'footnoteReference', attrs: { label } })
    .run()
  editor
    .chain()
    .focus()
    .insertContentAt(
      editor.state.doc.content.size,
      {
        type: 'footnoteDefinition',
        attrs: { label },
        content: [{ type: 'text', text: '脚注内容' }],
      },
    )
    .run()
  showToast(`已插入脚注 [^${label}]`, 'success')
}

export function insertMermaidDiagram() {
  const editor = editorRef.value
  if (!editor || sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (settings.readOnly) {
    showToast('当前为只读模式', 'info')
    return
  }
  const code = 'graph TD\n  A[开始] --> B[结束]'
  editor.chain().focus().insertContent({ type: 'mermaidBlock', attrs: { code } }).run()
}

export function insertInlineMath() {
  openMathDialog('inline')
}

export function insertBlockMath() {
  openMathDialog('block')
}

export function insertCodeBlock() {
  const editor = editorRef.value
  if (!editor) return
  editor.chain().focus().toggleCodeBlock().run()
}

export function insertTaskList() {
  editorRef.value?.chain().focus().toggleTaskList().run()
}

export function getActiveTabTitle() {
  return useEditorStore().activeTab?.title ?? '未命名'
}
