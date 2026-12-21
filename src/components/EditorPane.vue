<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'
import { editorRef, onSourceInput, sourceMode, sourceText } from '../composables/useEditor'

function handleSourceInput(event: Event) {
  onSourceInput((event.target as HTMLTextAreaElement).value)
}
</script>

<template>
  <main class="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
    <div v-show="!sourceMode" class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto min-h-full max-w-3xl px-12 py-10">
        <EditorContent :editor="editorRef" />
      </div>
    </div>
    <div
      v-show="sourceMode"
      class="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-12 py-10"
    >
      <textarea
        id="source-editor"
        class="source-editor min-h-0 w-full flex-1 resize-none bg-transparent font-mono text-sm leading-6 text-foreground outline-none placeholder:text-muted"
        spellcheck="false"
        placeholder="Markdown 源码……"
        :value="sourceText"
        @input="handleSourceInput"
      ></textarea>
    </div>
  </main>
</template>
