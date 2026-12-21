<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { editorRef } from '../composables/useEditor'
import { openFile, saveFile, saveFileAs } from '../composables/useFiles'
import { isDark, toggleTheme } from '../composables/useTheme'

const tick = ref(0)
let bound: ((...args: unknown[]) => void) | null = null

onMounted(() => {
  bound = () => {
    tick.value++
  }
  editorRef.value?.on('transaction', bound)
})
onUnmounted(() => {
  if (bound) editorRef.value?.off('transaction', bound)
})

function active(name: string, args?: Record<string, unknown>): boolean {
  void tick.value
  return editorRef.value?.isActive(name, args) ?? false
}

function run(action: (editor: NonNullable<typeof editorRef.value>) => void) {
  const editor = editorRef.value
  if (!editor) return
  action(editor)
  tick.value++
}

function setLink() {
  const editor = editorRef.value
  if (!editor) return
  const previous = editor.getAttributes('link').href as string | undefined
  const href = window.prompt('输入链接地址', previous ?? 'https://')
  if (href === null) return
  if (href.trim() === '') {
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
  } else {
    editor.chain().focus().extendMarkRange('link').setLink({ href: href.trim() }).run()
  }
  tick.value++
}
</script>

<template>
  <div class="flex h-10 shrink-0 items-center gap-1 border-b border-border bg-background px-3">
    <button class="tool-btn" title="打开 (Ctrl+O)" @click="openFile">打开</button>
    <button class="tool-btn" title="保存 (Ctrl+S)" @click="saveFile">保存</button>
    <button class="tool-btn" title="另存为 (Ctrl+Shift+S)" @click="saveFileAs">另存为</button>

    <span class="mx-1 h-4 w-px bg-border"></span>

    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('bold') }"
      title="粗体 (Ctrl+B)"
      @click="run((e) => e.chain().focus().toggleBold().run())"
    >
      <b>B</b>
    </button>
    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('italic') }"
      title="斜体 (Ctrl+I)"
      @click="run((e) => e.chain().focus().toggleItalic().run())"
    >
      <i>I</i>
    </button>
    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('strike') }"
      title="删除线"
      @click="run((e) => e.chain().focus().toggleStrike().run())"
    >
      <s>S</s>
    </button>
    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('code') }"
      title="行内代码"
      @click="run((e) => e.chain().focus().toggleCode().run())"
    >
      &lt;/&gt;
    </button>

    <span class="mx-1 h-4 w-px bg-border"></span>

    <button
      v-for="level in [1, 2, 3]"
      :key="level"
      class="tool-btn"
      :class="{ 'tool-btn-active': active('heading', { level }) }"
      :title="`${level} 级标题`"
      @click="run((e) => e.chain().focus().toggleHeading({ level }).run())"
    >
      H{{ level }}
    </button>

    <span class="mx-1 h-4 w-px bg-border"></span>

    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('bulletList') }"
      title="无序列表"
      @click="run((e) => e.chain().focus().toggleBulletList().run())"
    >
      • 列表
    </button>
    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('orderedList') }"
      title="有序列表"
      @click="run((e) => e.chain().focus().toggleOrderedList().run())"
    >
      1. 列表
    </button>
    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('blockquote') }"
      title="引用"
      @click="run((e) => e.chain().focus().toggleBlockquote().run())"
    >
      引用
    </button>
    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('codeBlock') }"
      title="代码块"
      @click="run((e) => e.chain().focus().toggleCodeBlock().run())"
    >
      代码块
    </button>
    <button
      class="tool-btn"
      :class="{ 'tool-btn-active': active('link') }"
      title="链接"
      @click="setLink"
    >
      链接
    </button>
    <button class="tool-btn" title="分割线" @click="run((e) => e.chain().focus().setHorizontalRule().run())">
      —
    </button>

    <div class="ml-auto">
      <button class="tool-btn" :title="isDark ? '切换到浅色主题' : '切换到深色主题'" @click="toggleTheme">
        {{ isDark ? '浅色' : '深色' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.tool-btn {
  display: inline-flex;
  height: 1.75rem;
  min-width: 1.75rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.375rem;
  padding: 0 0.5rem;
  font-size: 0.75rem;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.tool-btn:hover {
  background: var(--panel);
  color: var(--foreground);
}
.tool-btn-active {
  background: var(--panel);
  color: var(--primary);
}
</style>
