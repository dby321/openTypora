<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { isDark } from '../composables/useTheme'
import { settings } from '../composables/useSettings'
import { renderMermaidDiagram } from '../utils/mermaid'

const props = defineProps(nodeViewProps)
const code = computed(() => String(props.node.attrs.code ?? ''))
const editing = ref(false)
const draft = ref('')
const svg = ref('')
const error = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)
let renderToken = 0

async function renderDiagram() {
  const token = ++renderToken
  const source = code.value.trim()
  if (!source) {
    svg.value = ''
    error.value = ''
    return
  }
  try {
    const rendered = await renderMermaidDiagram(source, isDark.value)
    if (token !== renderToken) return
    svg.value = rendered
    error.value = ''
  } catch (err) {
    if (token !== renderToken) return
    svg.value = ''
    error.value = err instanceof Error ? err.message : String(err)
  }
}

function startEdit() {
  if (settings.readOnly) return
  draft.value = code.value
  editing.value = true
  nextTick(() => textareaRef.value?.focus())
}

function cancel() {
  editing.value = false
  void renderDiagram()
}

function commit() {
  if (!editing.value) return
  const value = draft.value
  editing.value = false
  if (value !== code.value) props.updateAttributes({ code: value })
  else void renderDiagram()
}

function handleTab(shiftKey: boolean) {
  const el = textareaRef.value
  if (!el) return
  const value = draft.value
  const start = el.selectionStart
  const end = el.selectionEnd
  if (shiftKey) {
    const lineStart = value.lastIndexOf('\n', start - 1) + 1
    const match = /^ {1,2}/.exec(value.slice(lineStart))
    if (!match) return
    const remove = match[0].length
    draft.value = value.slice(0, lineStart) + value.slice(lineStart + remove)
    nextTick(() => {
      const target = textareaRef.value
      if (!target) return
      target.selectionStart = Math.max(lineStart, start - remove)
      target.selectionEnd = Math.max(lineStart, end - remove)
    })
    return
  }
  draft.value = value.slice(0, start) + '  ' + value.slice(end)
  nextTick(() => {
    const target = textareaRef.value
    if (!target) return
    target.selectionStart = target.selectionEnd = start + 2
  })
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'Tab') {
    event.preventDefault()
    handleTab(event.shiftKey)
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancel()
  } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    commit()
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    // Commit the draft first, then let the global save shortcut run.
    commit()
  }
}

function onBlur(event: FocusEvent) {
  if (!editing.value) return
  const next = event.relatedTarget as Node | null
  const root = textareaRef.value?.closest('.mermaid-node')
  if (next && root?.contains(next)) return
  commit()
}

watch(code, () => {
  if (!editing.value) void renderDiagram()
})

watch(isDark, () => {
  if (!editing.value) void renderDiagram()
})

onMounted(() => {
  draft.value = code.value
  void renderDiagram()
})

onBeforeUnmount(() => {
  renderToken++
})
</script>

<template>
  <NodeViewWrapper class="mermaid-node" contenteditable="false">
    <div class="mermaid-header">
      <span class="diagram-label">Mermaid 图表</span>
      <span v-if="editing" class="mermaid-edit-hint">
        Tab 缩进 · Ctrl+Enter 完成 · Esc 取消
      </span>
      <div class="flex items-center gap-1.5">
        <button
          v-if="editing"
          type="button"
          class="mini-btn"
          @mousedown.prevent.stop
          @click.stop="cancel"
        >
          取消
        </button>
        <button
          v-if="editing"
          type="button"
          class="mini-btn mini-btn-primary"
          @mousedown.prevent.stop
          @click.stop="commit"
        >
          完成
        </button>
        <button
          v-else
          type="button"
          class="mini-btn"
          title="编辑 Mermaid 源码"
          @mousedown.prevent.stop
          @click.stop="startEdit"
        >
          编辑源码
        </button>
      </div>
    </div>
    <textarea
      v-if="editing"
      ref="textareaRef"
      class="mermaid-editor"
      :value="draft"
      rows="8"
      spellcheck="false"
      @input="draft = ($event.target as HTMLTextAreaElement).value"
      @keydown="onKeydown"
      @blur="onBlur"
    ></textarea>
    <div v-else class="mermaid-output" @dblclick="startEdit">
      <div v-if="error" class="mermaid-error">
        <strong>Mermaid 语法错误：</strong>
        <pre>{{ error }}</pre>
      </div>
      <div v-else-if="svg" v-html="svg"></div>
      <div v-else class="mermaid-empty">空图表，点击「编辑源码」输入 Mermaid 代码</div>
    </div>
  </NodeViewWrapper>
</template>
