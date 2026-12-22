<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useEditorStore } from '../stores/editor'
import { editorRef, sourceMode, sourceText } from '../composables/useEditor'
import { settings } from '../composables/useSettings'
import { openSettings } from '../composables/useSettings'
import { syncError, syncStatusText, syncStatusTitle, syncing } from '../composables/useSync'
import { revealInFolder } from '../composables/useBrowser'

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
const docText = computed(() => {
  if (sourceMode.value) return sourceText.value
  void tick.value
  return editorRef.value?.state.doc.textContent ?? ''
})
const readingMinutes = computed(() => {
  const text = docText.value.trim()
  if (!text) return 0
  const count = Array.from(text.replace(/\s+/g, '')).length
  return Math.max(1, Math.ceil(count / 400))
})
const tab = computed(() => store.activeTab)
</script>

<template>
  <footer
    data-print="hide"
    class="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-border bg-panel px-3 text-xs text-muted"
  >
    <div class="flex min-w-0 items-center gap-3">
      <span :class="tab?.dirty ? 'text-primary' : ''">{{ tab?.dirty ? '未保存' : '已保存' }}</span>
      <button
        v-if="tab?.path"
        type="button"
        class="min-w-0 truncate rounded px-1 text-left hover:bg-border hover:text-foreground"
        :title="'点击在文件管理器中显示：' + tab.path"
        @click="revealInFolder(tab.path)"
      >
        {{ tab.path }}
      </button>
      <span v-if="sourceMode" class="shrink-0 text-[11px]">源码模式</span>
      <span v-if="settings.focusMode" class="shrink-0 text-[11px]">专注</span>
      <span v-if="settings.typewriterMode" class="shrink-0 text-[11px]">打字机</span>
    </div>
    <div class="flex shrink-0 items-center gap-3">
      <button
        type="button"
        class="shrink-0 rounded px-1 text-[11px] hover:bg-border hover:text-foreground"
        :class="syncError && !syncing ? 'text-red-600 dark:text-red-400' : ''"
        :title="syncStatusTitle"
        @click="openSettings('sync')"
      >
        {{ syncStatusText }}
      </button>
      <span v-if="readingMinutes > 0">阅读 {{ readingMinutes }} 分钟</span>
      <span>{{ words }} 词</span>
      <span>{{ characters }} 字符</span>
    </div>
  </footer>
</template>
