<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useEditorStore } from '../stores/editor'
import {
  closePalette,
  commandItems,
  paletteMode,
  paletteOpen,
} from '../composables/useCommands'
import { baseName, openPath, updateWindowTitle } from '../composables/useFiles'
import { showToast } from '../composables/useToast'
import AppIcon from './AppIcon.vue'

interface PaletteEntry {
  id: string
  title: string
  icon: string
  hint: string
  keywords?: string
  action: () => void | Promise<void>
}

const store = useEditorStore()
const query = ref('')
const selected = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

watch(paletteOpen, (open) => {
  if (open) {
    query.value = ''
    selected.value = 0
    nextTick(() => inputRef.value?.focus())
  }
})

watch(query, () => {
  selected.value = 0
})

const fileEntries = computed<PaletteEntry[]>(() => {
  const entries: PaletteEntry[] = store.tabs.map((tab) => ({
    id: 'tab-' + tab.id,
    title: tab.title + (tab.dirty ? ' ·' : ''),
    icon: tab.path ? 'file' : 'sparkles',
    hint: tab.path ?? '未保存',
    action: () => {
      store.setActive(tab.id)
      updateWindowTitle()
    },
  }))
  const openPaths = new Set(store.tabs.map((t) => t.path).filter(Boolean))
  for (const path of store.recentPaths) {
    if (openPaths.has(path)) continue
    entries.push({
      id: 'recent-' + path,
      title: baseName(path),
      icon: 'clock',
      hint: path,
      action: () => {
        void openPath(path)
      },
    })
  }
  return entries
})

const allEntries = computed<PaletteEntry[]>(() =>
  paletteMode.value === 'files'
    ? fileEntries.value
    : commandItems.map((item) => ({
        id: item.id,
        title: item.title,
        icon: item.icon,
        hint: item.hint ?? '',
        keywords: item.keywords,
        action: item.run,
      })),
)

function isSubsequence(needle: string, haystack: string): boolean {
  let index = 0
  for (const char of needle) {
    index = haystack.indexOf(char, index)
    if (index === -1) return false
    index += char.length
  }
  return true
}

const filtered = computed<PaletteEntry[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allEntries.value
  const terms = q.split(/\s+/)
  return allEntries.value.filter((entry) => {
    const text = (entry.title + ' ' + entry.hint + ' ' + (entry.keywords ?? '')).toLowerCase()
    return terms.every((term) => isSubsequence(term, text))
  })
})

watch(filtered, (list) => {
  if (selected.value >= list.length) selected.value = Math.max(0, list.length - 1)
})

function onKeydown(event: KeyboardEvent) {
  const length = filtered.value.length
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (length > 0) selected.value = (selected.value + 1) % length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (length > 0) selected.value = (selected.value - 1 + length) % length
  } else if (event.key === 'Enter') {
    event.preventDefault()
    if (filtered.value[selected.value]) execute(filtered.value[selected.value])
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closePalette()
  }
}

async function execute(entry: PaletteEntry) {
  closePalette()
  try {
    await entry.action()
  } catch (err) {
    showToast(typeof err === 'string' ? err : String(err), 'error')
  }
}
</script>

<template>
  <div
    v-if="paletteOpen"
    data-print="hide"
    class="fixed inset-0 z-[80] flex items-start justify-center bg-black/35 px-3 pt-16 backdrop-blur-md sm:px-4 sm:pt-24"
    @mousedown.self="closePalette"
  >
    <div class="palette-panel overflow-hidden rounded-2xl border border-border bg-background">
      <div class="flex h-12 items-center gap-2.5 border-b border-border px-3 sm:h-14 sm:gap-3 sm:px-4">
        <AppIcon name="search" :size="17" class="text-muted" />
        <input
          ref="inputRef"
          v-model="query"
          class="min-w-0 flex-1 bg-transparent text-[14px] font-medium text-foreground outline-none placeholder:text-muted"
          :placeholder="paletteMode === 'files' ? '搜索文件或标签页…' : '输入命令…'"
          spellcheck="false"
          @keydown="onKeydown"
        />
        <span class="kbd">Esc</span>
      </div>
      <div class="max-h-[55vh] overflow-y-auto p-1.5">
        <button
          v-for="(entry, index) in filtered"
          :key="entry.id"
          type="button"
          class="palette-item"
          :class="index === selected ? 'palette-item-active' : ''"
          @mouseenter="selected = index"
          @click="execute(entry)"
        >
          <span class="palette-icon">
            <AppIcon :name="entry.icon" :size="14" />
          </span>
          <span class="min-w-0 truncate text-[13px]">{{ entry.title }}</span>
          <span v-if="entry.hint" class="ml-auto shrink-0 truncate pl-3 text-[11px] text-muted">
            {{ entry.hint }}
          </span>
        </button>
        <div v-if="filtered.length === 0" class="flex flex-col items-center gap-2 px-3 py-7 text-center">
          <AppIcon name="search" :size="20" class="text-muted opacity-60" />
          <p class="text-xs text-muted">没有匹配项</p>
        </div>
      </div>
      <div
        class="flex items-center justify-between border-t border-border bg-panel px-3 py-2 text-[11px] text-muted sm:px-4"
      >
        <div class="flex items-center gap-3">
          <span class="flex items-center gap-1">
            <span class="kbd">↑</span>
            <span class="kbd">↓</span>
            选择
          </span>
          <span class="flex items-center gap-1">
            <span class="kbd">Enter</span>
            确认
          </span>
        </div>
        <span class="flex items-center gap-1.5">
          <span class="kbd">{{ paletteMode === 'files' ? 'Ctrl P' : 'Ctrl Shift P' }}</span>
          {{ paletteMode === 'files' ? '快速打开' : '命令面板' }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.palette-panel {
  width: 100%;
  max-width: 600px;
  box-shadow: 0 28px 80px var(--shadow-color), 0 2px 8px var(--shadow-color);
  animation: panel-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
.palette-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.65rem;
  border-radius: 0.6rem;
  padding: 0.45rem 0.6rem;
  text-align: left;
  color: var(--muted);
  transition: background-color 0.12s, color 0.12s;
}
.palette-item:hover,
.palette-item-active {
  background: var(--primary-softer);
  color: var(--foreground);
}
.palette-item-active {
  background: var(--primary-soft);
}
.palette-icon {
  display: flex;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background: var(--panel);
  color: var(--muted);
  transition: background-color 0.12s, color 0.12s, border-color 0.12s;
}
.palette-item-active .palette-icon {
  border-color: transparent;
  background: var(--primary-soft);
  color: var(--primary);
}
</style>