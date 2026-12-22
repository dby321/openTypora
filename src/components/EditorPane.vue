<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { EditorContent } from '@tiptap/vue-3'
import { editorRef, onSourceInput, sourceMode, sourceText } from '../composables/useEditor'
import { settings } from '../composables/useSettings'
import FindBar from './FindBar.vue'
import TableControls from './TableControls.vue'

const textareaRef = ref<HTMLTextAreaElement | null>(null)
const gutterScroll = ref(0)

const lineNumbers = computed(() => {
  const count = Math.max(1, sourceText.value.split('\n').length)
  const lines: number[] = []
  for (let i = 1; i <= count; i++) lines.push(i)
  return lines.join('\n')
})

function handleSourceInput(event: Event) {
  onSourceInput((event.target as HTMLTextAreaElement).value)
  notifyCaret()
}

function notifyCaret() {
  window.dispatchEvent(new CustomEvent('opentypora-caret'))
}

function handleScroll(event: Event) {
  gutterScroll.value = (event.target as HTMLTextAreaElement).scrollTop
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Tab' || settings.readOnly) return
  const textarea = event.target as HTMLTextAreaElement
  event.preventDefault()
  const value = sourceText.value
  const start = textarea.selectionStart
  const end = textarea.selectionEnd
  const indent = '  '
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const lineEndIndex = value.indexOf('\n', end > start ? end - 1 : start)
  const blockEnd = lineEndIndex === -1 ? value.length : lineEndIndex

  if (event.shiftKey) {
    const block = value.slice(lineStart, blockEnd)
    const dedented = block
      .split('\n')
      .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line.startsWith(' ') ? line.slice(1) : line))
      .join('\n')
    if (dedented === block) return
    const removed = block.length - dedented.length
    const firstRemoved = block.split('\n')[0].length - dedented.split('\n')[0].length
    const nextValue = value.slice(0, lineStart) + dedented + value.slice(blockEnd)
    onSourceInput(nextValue)
    nextTick(() => {
      const el = textareaRef.value
      if (!el) return
      el.selectionStart = Math.max(lineStart, start - firstRemoved)
      el.selectionEnd = Math.max(el.selectionStart, end - removed)
      notifyCaret()
    })
    return
  }

  if (start === end) {
    const nextValue = value.slice(0, start) + indent + value.slice(end)
    onSourceInput(nextValue)
    nextTick(() => {
      const el = textareaRef.value
      if (!el) return
      el.selectionStart = el.selectionEnd = start + indent.length
      notifyCaret()
    })
    return
  }

  const block = value.slice(lineStart, blockEnd)
  const indented = block
    .split('\n')
    .map((line) => indent + line)
    .join('\n')
  const delta = indented.length - block.length
  const nextValue = value.slice(0, lineStart) + indented + value.slice(blockEnd)
  onSourceInput(nextValue)
  nextTick(() => {
    const el = textareaRef.value
    if (!el) return
    el.selectionStart = start + indent.length
    el.selectionEnd = end + delta
    notifyCaret()
  })
}

function onSourceScroll(event: Event) {
  handleScroll(event)
}
</script>

<template>
  <main class="app-main relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
    <FindBar />
    <div v-show="!sourceMode" id="editor-scroll" class="editor-scroll min-h-0 flex-1 overflow-y-auto">
      <div class="editor-container mx-auto min-h-full px-4 py-8 sm:px-8 md:px-12 md:py-12">
        <EditorContent :editor="editorRef" />
      </div>
    </div>
    <div
      v-show="sourceMode"
      class="editor-scroll relative min-h-0 flex-1 overflow-y-auto"
    >
      <div class="editor-container mx-auto flex min-h-full w-full flex-col px-4 py-8 sm:px-8 md:px-12 md:py-12">
        <div class="source-editor-wrap">
          <pre
            v-if="settings.sourceLineNumbers && !settings.sourceWrap"
            class="source-gutter"
            aria-hidden="true"
            :style="{ transform: `translateY(-${gutterScroll}px)` }"
          >{{ lineNumbers }}</pre>
          <textarea
            id="source-editor"
            ref="textareaRef"
            class="source-editor min-h-[65vh] w-full flex-1 resize-none bg-transparent font-mono text-sm leading-6 text-foreground outline-none placeholder:text-muted"
            :class="[
              settings.sourceWrap ? 'source-wrap' : 'source-no-wrap',
              { 'source-with-gutter': settings.sourceLineNumbers && !settings.sourceWrap },
            ]"
            :readonly="settings.readOnly"
            spellcheck="false"
            placeholder="Markdown 源码……"
            :value="sourceText"
            @input="handleSourceInput"
            @scroll="onSourceScroll"
            @keydown="handleKeydown"
            @keyup="notifyCaret"
            @click="notifyCaret"
          ></textarea>
        </div>
      </div>
    </div>
    <TableControls />
  </main>
</template>
