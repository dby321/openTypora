<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'
import { editorRef, onSourceInput, sourceMode, sourceText } from '../composables/useEditor'
import FindBar from './FindBar.vue'

function handleSourceInput(event: Event) {
  onSourceInput((event.target as HTMLTextAreaElement).value)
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
    <div v-show="sourceMode" class="editor-scroll min-h-0 flex-1 overflow-y-auto">
      <div class="editor-container mx-auto flex min-h-full w-full flex-col px-4 py-8 sm:px-8 md:px-12 md:py-12">
        <textarea
          id="source-editor"
          class="source-editor min-h-[65vh] w-full flex-1 resize-none bg-transparent font-mono text-sm leading-6 text-foreground outline-none placeholder:text-muted"
          spellcheck="false"
          placeholder="Markdown 源码……"
          :value="sourceText"
          @input="handleSourceInput"
        ></textarea>
      </div>
    </div>
  </main>
</template>