<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import katex from 'katex'
import { settings } from '../composables/useSettings'

const props = defineProps(nodeViewProps)
const isBlock = computed(() => props.node.type.name === 'mathBlock')
const latex = computed(() => String(props.node.attrs.latex ?? ''))
const editing = ref(false)
const draft = ref('')
const inputRef = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)

const rendered = computed(() => {
  try {
    return katex.renderToString(latex.value || '', {
      displayMode: isBlock.value,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    })
  } catch {
    return latex.value
  }
})

function startEdit() {
  if (settings.readOnly) return
  draft.value = latex.value
  editing.value = true
  nextTick(() => {
    const el = inputRef.value
    el?.focus()
    el?.select?.()
  })
}

function commit() {
  if (!editing.value) return
  const value = draft.value.trim()
  editing.value = false
  if (value === latex.value) return
  if (!value) {
    props.deleteNode()
    return
  }
  props.updateAttributes({ latex: value })
}

function cancel() {
  editing.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    cancel()
  } else if (
    event.key === 'Enter' &&
    (isBlock.value ? event.ctrlKey || event.metaKey : !event.shiftKey)
  ) {
    event.preventDefault()
    commit()
  }
}

function onInput(event: Event) {
  draft.value = (event.target as HTMLInputElement | HTMLTextAreaElement).value
}

watch(
  () => props.node.attrs.latex,
  () => {
    if (!editing.value) draft.value = latex.value
  },
)
</script>

<template>
  <NodeViewWrapper
    :as="isBlock ? 'div' : 'span'"
    class="math-node"
    :class="isBlock ? 'math-block-node' : 'math-inline-node'"
    contenteditable="false"
  >
    <template v-if="editing">
      <textarea
        v-if="isBlock"
        ref="inputRef"
        class="math-editor math-editor-block"
        :value="draft"
        rows="3"
        spellcheck="false"
        @input="onInput"
        @keydown="onKeydown"
        @blur="commit"
      ></textarea>
      <input
        v-else
        ref="inputRef"
        class="math-editor math-editor-inline"
        :value="draft"
        spellcheck="false"
        @input="onInput"
        @keydown="onKeydown"
        @blur="commit"
      />
    </template>
    <span
      v-else
      class="math-render"
      :class="{ 'math-render-block': isBlock }"
      title="点击编辑公式"
      v-html="rendered"
      @click.stop="startEdit"
    ></span>
  </NodeViewWrapper>
</template>
