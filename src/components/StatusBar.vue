<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useEditorStore } from '../stores/editor'
import { editorRef, sourceMode, sourceText } from '../composables/useEditor'
import { openSettings, settings } from '../composables/useSettings'
import { syncError, syncStatusText, syncStatusTitle, syncSummary, syncing } from '../composables/useSync'
import { revealInFolder } from '../composables/useBrowser'
import AppIcon from './AppIcon.vue'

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
const syncDotColor = computed(() => {
  if (!settings.sync.remoteUrl || !settings.sync.localDir) return 'var(--muted)'
  if (syncing.value) return '#f59e0b'
  if (syncError.value && !syncSummary.value) return '#ef4444'
  if (syncSummary.value?.errors.length) return '#f59e0b'
  if (syncSummary.value) return '#22c55e'
  return 'var(--muted)'
})
</script>

<template>
  <footer
    data-print="hide"
    class="flex h-7 shrink-0 items-center justify-between gap-1.5 overflow-hidden border-t border-border bg-panel px-2.5 text-[11px] text-muted md:gap-3 md:px-3"
  >
    <div class="flex min-w-0 items-center gap-2">
      <span class="inline-flex items-center gap-1.5 rounded-md px-1 font-medium">
        <span
          class="size-1.5 rounded-full"
          :style="{ background: tab?.dirty ? 'var(--primary)' : '#22c55e' }"
        ></span>
        {{ tab?.dirty ? '未保存' : '已保存' }}
      </span>
      <button
        v-if="tab?.path"
        type="button"
        class="hidden min-w-0 max-w-[340px] items-center gap-1 rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-background hover:text-foreground md:flex"
        :title="'点击在文件管理器中显示：' + tab.path"
        @click="revealInFolder(tab.path)"
      >
        <AppIcon name="folder" :size="12" />
        <span class="truncate">{{ tab.path }}</span>
      </button>
      <span v-if="sourceMode" class="mode-chip">
        <AppIcon name="code-block" :size="11" />
        源码
      </span>
      <span v-if="settings.focusMode" class="mode-chip">
        <AppIcon name="focus" :size="11" />
        专注
      </span>
      <span v-if="settings.typewriterMode" class="mode-chip">
        <AppIcon name="type" :size="11" />
        打字机
      </span>
    </div>
    <div class="flex shrink-0 items-center gap-1.5 md:gap-2">
      <button
        type="button"
        class="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-background hover:text-foreground"
        :class="syncError && !syncing ? 'text-red-500' : ''"
        :title="syncStatusTitle"
        @click="openSettings('sync')"
      >
        <AppIcon name="cloud" :size="12" />
        <span class="size-1.5 rounded-full" :style="{ background: syncDotColor }"></span>
        <span class="hidden sm:inline">{{ syncStatusText }}</span>
      </button>
      <span class="h-3 w-px bg-border"></span>
      <span v-if="readingMinutes > 0" class="hidden items-center gap-1 sm:flex">
        <AppIcon name="clock" :size="12" />
        {{ readingMinutes }} 分钟
      </span>
      <span>{{ words }} 词</span>
      <span>{{ characters }} 字符</span>
    </div>
  </footer>
</template>

<style scoped>
.mode-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: 0.375rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 0.05rem 0.35rem;
  font-size: 10px;
  color: var(--muted);
}
@media (max-width: 639px) {
  .mode-chip {
    display: none;
  }
}
</style>