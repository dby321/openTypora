<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useEditorStore } from '../stores/editor'
import { editorRef, sourceMode, sourceText } from '../composables/useEditor'

const store = useEditorStore()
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

const characters = computed(() => {
  if (sourceMode.value) return sourceText.value.length
  void tick.value
  return editorRef.value?.storage.characterCount?.characters() ?? 0
})
const words = computed(() => {
  if (sourceMode.value) {
    const text = sourceText.value.trim()
    return text ? text.split(/\s+/).length : 0
  }
  void tick.value
  return editorRef.value?.storage.characterCount?.words() ?? 0
})
const tab = computed(() => store.activeTab)
</script>

<template>
  <footer
    class="flex h-7 shrink-0 items-center justify-between border-t border-border bg-panel px-3 text-xs text-muted"
  >
    <div class="flex min-w-0 items-center gap-3">
      <span :class="tab?.dirty ? 'text-primary' : ''">{{ tab?.dirty ? '未保存' : '已保存' }}</span>
      <span v-if="tab?.path" class="truncate" :title="tab.path">{{ tab.path }}</span>
      <span v-if="sourceMode" class="shrink-0 text-[11px]">源码模式</span>
    </div>
    <div class="flex shrink-0 items-center gap-3">
      <span>{{ words }} 词</span>
      <span>{{ characters }} 字符</span>
    </div>
  </footer>
</template>
