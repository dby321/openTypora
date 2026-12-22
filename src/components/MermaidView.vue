<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import mermaid from 'mermaid'
import { isDark } from '../composables/useTheme'
import { settings } from '../composables/useSettings'

const props = defineProps(nodeViewProps)
const code = computed(() => String(props.node.attrs.code ?? ''))
const editing = ref(false)
const draft = ref('')
const svg = ref('')
const error = ref('')
const textareaRef = ref<HTMLTextAreaElement | null>(null)
let counter = 0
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
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: isDark.value ? 'dark' : 'default',
      fontFamily: 'inherit',
    })
    const result = await mermaid.render(`opentypora-mermaid-${++counter}`, source)
    if (token !== renderToken) return
    svg.value = result.svg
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
}

function commit() {
  if (!editing.value) return
  const value = draft.value
  editing.value = false
  if (value !== code.value) props.updateAttributes({ code: value })
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    cancel()
  } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    commit()
  }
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
      <div class="flex items-center gap-1.5">
        <button
          v-if="editing"
          type="button"
          class="mini-btn"
          @click="cancel"
        >
          取消
        </button>
        <button
          v-if="editing"
          type="button"
          class="mini-btn mini-btn-primary"
          @click="commit"
        >
          完成
        </button>
        <button
          v-else
          type="button"
          class="mini-btn"
          title="编辑 Mermaid 源码"
          @click="startEdit"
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
