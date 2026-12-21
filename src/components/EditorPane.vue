<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'
import { editorRef } from '../composables/useEditor'
</script>

<template>
  <main class="min-h-0 flex-1 overflow-y-auto bg-background">
    <div class="mx-auto min-h-full max-w-3xl px-12 py-10">
      <EditorContent :editor="editorRef" />
    </div>
  </main>
</template>
