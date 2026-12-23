<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Editor } from '@tiptap/core'
import { editorRef, sourceMode } from '../composables/useEditor'
import { settings } from '../composables/useSettings'
import { showToast } from '../composables/useToast'
import { startAddAnnotation } from '../composables/useAnnotations'
import AppIcon from './AppIcon.vue'

const open = ref(false)
const x = ref(0)
const y = ref(0)
const menuRef = ref<HTMLElement | null>(null)
const tick = ref(0)
let boundEditor: Editor | null = null

function incrementTick() {
  tick.value++
}

function isActive(name: string): boolean {
  void tick.value
  return editorRef.value?.isActive(name) ?? false
}

function hasSelection(): boolean {
  void tick.value
  const selection = editorRef.value?.state.selection
  return Boolean(selection && selection.from !== selection.to)
}

function closeMenu() {
  if (open.value) open.value = false
}

function openMenuAt(clientX: number, clientY: number) {
  open.value = true
  x.value = clientX
  y.value = clientY
  nextTick(() => {
    const el = menuRef.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    x.value = Math.max(8, Math.min(clientX, window.innerWidth - rect.width - 8))
    y.value = Math.max(8, Math.min(clientY, window.innerHeight - rect.height - 8))
  })
}

function onContextMenu(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (target.closest('textarea, input, select')) return
  if (!target.closest('.ProseMirror')) return
  const editor = editorRef.value
  if (!editor || sourceMode.value) return
  event.preventDefault()
  const posInfo = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })
  if (posInfo && !settings.readOnly) {
    const { from, to } = editor.state.selection
    const insideSelection = from !== to && posInfo.pos >= from && posInfo.pos <= to
    if (!insideSelection) {
      editor.chain().focus().setTextSelection(posInfo.pos).run()
    }
  }
  openMenuAt(event.clientX, event.clientY)
}

function onDocumentMouseDown(event: MouseEvent) {
  if (!open.value) return
  const target = event.target as Node | null
  if (target && menuRef.value?.contains(target)) return
  closeMenu()
}

function onKeyDown(event: KeyboardEvent) {
  if (!open.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    closeMenu()
  }
}

function onViewportChange() {
  closeMenu()
}

function runInline(action: 'bold' | 'italic' | 'underline' | 'strike' | 'highlight' | 'code' | 'superscript' | 'subscript') {
  const editor = editorRef.value
  if (!editor || settings.readOnly) return
  closeMenu()
  if (action === 'bold') editor.chain().focus().toggleBold().run()
  else if (action === 'italic') editor.chain().focus().toggleItalic().run()
  else if (action === 'underline') editor.chain().focus().toggleUnderline().run()
  else if (action === 'strike') editor.chain().focus().toggleStrike().run()
  else if (action === 'highlight') editor.chain().focus().toggleHighlight().run()
  else if (action === 'code') editor.chain().focus().toggleCode().run()
  else if (action === 'superscript') editor.chain().focus().toggleSuperscript().run()
  else if (action === 'subscript') editor.chain().focus().toggleSubscript().run()
}

function runBlock(action: 'bulletList' | 'orderedList' | 'taskList' | 'blockquote' | 'codeBlock') {
  const editor = editorRef.value
  if (!editor || settings.readOnly) return
  closeMenu()
  if (action === 'bulletList') editor.chain().focus().toggleBulletList().run()
  else if (action === 'orderedList') editor.chain().focus().toggleOrderedList().run()
  else if (action === 'taskList') editor.chain().focus().toggleTaskList().run()
  else if (action === 'blockquote') editor.chain().focus().toggleBlockquote().run()
  else if (action === 'codeBlock') editor.chain().focus().toggleCodeBlock().run()
}

function addAnnotation() {
  if (settings.readOnly || !hasSelection()) return
  closeMenu()
  startAddAnnotation()
}

function clearFormatting() {
  const editor = editorRef.value
  if (!editor || settings.readOnly) return
  closeMenu()
  editor.chain().focus().unsetAllMarks().clearNodes().run()
}

function selectedText(): string {
  const editor = editorRef.value
  if (!editor) return ''
  const { from, to } = editor.state.selection
  if (from === to) return ''
  return editor.state.doc.textBetween(from, to, '\n')
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      return ok
    } catch {
      return false
    }
  }
}

async function copySelection() {
  const text = selectedText()
  if (!text) return
  closeMenu()
  const ok = await writeClipboard(text)
  showToast(ok ? '已复制' : '复制失败', ok ? 'success' : 'error')
}

async function cutSelection() {
  if (settings.readOnly) return
  const editor = editorRef.value
  const text = selectedText()
  if (!editor || !text) return
  closeMenu()
  const ok = await writeClipboard(text)
  if (!ok) {
    showToast('剪切失败', 'error')
    return
  }
  editor.chain().focus().deleteSelection().run()
  showToast('已剪切', 'success')
}

async function pasteClipboard() {
  if (settings.readOnly) return
  const editor = editorRef.value
  if (!editor) return
  closeMenu()
  try {
    const text = await navigator.clipboard.readText()
    if (!text) {
      showToast('剪贴板为空', 'info')
      return
    }
    editor.chain().focus().insertContent(text).run()
  } catch {
    showToast('无法读取剪贴板内容', 'error')
  }
}

function selectAll() {
  const editor = editorRef.value
  if (!editor) return
  closeMenu()
  editor.chain().focus().selectAll().run()
}

function bindEditor() {
  if (boundEditor) {
    boundEditor.off('transaction', incrementTick)
    boundEditor = null
  }
  const editor = editorRef.value
  if (!editor) return
  boundEditor = editor
  editor.on('transaction', incrementTick)
}

watch(() => editorRef.value, bindEditor)

onMounted(() => {
  bindEditor()
  document.addEventListener('contextmenu', onContextMenu, true)
  document.addEventListener('mousedown', onDocumentMouseDown, true)
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('scroll', onViewportChange, true)
  window.addEventListener('resize', onViewportChange)
})

onBeforeUnmount(() => {
  if (boundEditor) {
    boundEditor.off('transaction', incrementTick)
    boundEditor = null
  }
  closeMenu()
  document.removeEventListener('contextmenu', onContextMenu, true)
  document.removeEventListener('mousedown', onDocumentMouseDown, true)
  window.removeEventListener('keydown', onKeyDown, true)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('resize', onViewportChange)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="menuRef"
      class="context-menu"
      :style="{ left: x + 'px', top: y + 'px' }"
      @contextmenu.prevent
      @mousedown.prevent.stop
    >
      <div class="context-menu-label">格式</div>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('bold') }"
        :disabled="settings.readOnly"
        @click="runInline('bold')"
      >
        <AppIcon name="bold" :size="14" />
        <span class="context-menu-text">加粗</span>
        <span class="context-menu-shortcut">Ctrl+B</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('italic') }"
        :disabled="settings.readOnly"
        @click="runInline('italic')"
      >
        <AppIcon name="italic" :size="14" />
        <span class="context-menu-text">斜体</span>
        <span class="context-menu-shortcut">Ctrl+I</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('underline') }"
        :disabled="settings.readOnly"
        @click="runInline('underline')"
      >
        <AppIcon name="underline" :size="14" />
        <span class="context-menu-text">下划线</span>
        <span class="context-menu-shortcut">Ctrl+U</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('strike') }"
        :disabled="settings.readOnly"
        @click="runInline('strike')"
      >
        <AppIcon name="strikethrough" :size="14" />
        <span class="context-menu-text">删除线</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('highlight') }"
        :disabled="settings.readOnly"
        @click="runInline('highlight')"
      >
        <AppIcon name="highlight" :size="14" />
        <span class="context-menu-text">高亮</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('code') }"
        :disabled="settings.readOnly"
        @click="runInline('code')"
      >
        <AppIcon name="code" :size="14" />
        <span class="context-menu-text">行内代码</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('superscript') }"
        :disabled="settings.readOnly"
        @click="runInline('superscript')"
      >
        <AppIcon name="superscript" :size="14" />
        <span class="context-menu-text">上标</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('subscript') }"
        :disabled="settings.readOnly"
        @click="runInline('subscript')"
      >
        <AppIcon name="subscript" :size="14" />
        <span class="context-menu-text">下标</span>
      </button>

      <div class="context-menu-sep"></div>
      <div class="context-menu-label">段落</div>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('bulletList') }"
        :disabled="settings.readOnly"
        @click="runBlock('bulletList')"
      >
        <AppIcon name="list" :size="14" />
        <span class="context-menu-text">无序列表</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('orderedList') }"
        :disabled="settings.readOnly"
        @click="runBlock('orderedList')"
      >
        <AppIcon name="ordered-list" :size="14" />
        <span class="context-menu-text">有序列表</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('taskList') }"
        :disabled="settings.readOnly"
        @click="runBlock('taskList')"
      >
        <AppIcon name="checklist" :size="14" />
        <span class="context-menu-text">任务列表</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('blockquote') }"
        :disabled="settings.readOnly"
        @click="runBlock('blockquote')"
      >
        <AppIcon name="quote" :size="14" />
        <span class="context-menu-text">引用</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :class="{ 'context-menu-item-active': isActive('codeBlock') }"
        :disabled="settings.readOnly"
        @click="runBlock('codeBlock')"
      >
        <AppIcon name="code-block" :size="14" />
        <span class="context-menu-text">代码块</span>
      </button>

      <div class="context-menu-sep"></div>
      <button
        type="button"
        class="context-menu-item"
        :disabled="settings.readOnly || !hasSelection()"
        @click="addAnnotation"
      >
        <AppIcon name="annotation" :size="14" />
        <span class="context-menu-text">添加批注</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :disabled="settings.readOnly"
        @click="clearFormatting"
      >
        <AppIcon name="clear-format" :size="14" />
        <span class="context-menu-text">清除格式</span>
      </button>

      <div class="context-menu-sep"></div>
      <div class="context-menu-label">编辑</div>
      <button
        type="button"
        class="context-menu-item"
        :disabled="settings.readOnly || !hasSelection()"
        @click="cutSelection"
      >
        <AppIcon name="cut" :size="14" />
        <span class="context-menu-text">剪切</span>
        <span class="context-menu-shortcut">Ctrl+X</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :disabled="!hasSelection()"
        @click="copySelection"
      >
        <AppIcon name="copy" :size="14" />
        <span class="context-menu-text">复制</span>
        <span class="context-menu-shortcut">Ctrl+C</span>
      </button>
      <button
        type="button"
        class="context-menu-item"
        :disabled="settings.readOnly"
        @click="pasteClipboard"
      >
        <AppIcon name="paste" :size="14" />
        <span class="context-menu-text">粘贴</span>
        <span class="context-menu-shortcut">Ctrl+V</span>
      </button>
      <button type="button" class="context-menu-item" @click="selectAll">
        <AppIcon name="select-all" :size="14" />
        <span class="context-menu-text">全选</span>
        <span class="context-menu-shortcut">Ctrl+A</span>
      </button>
    </div>
  </Teleport>
</template>
