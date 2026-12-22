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

interface PaletteEntry {
  id: string
  title: string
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
    class="fixed inset-0 z-[80] flex items-start justify-center bg-black/30 px-4 pt-24"
    @mousedown.self="closePalette"
  >
    <div
      class="w-full max-w-[560px] overflow-hidden rounded-xl border border-border bg-background shadow-2xl"
    >
      <div class="flex items-center gap-2 border-b border-border px-3 py-2">
        <span class="shrink-0 text-[11px] text-muted">
          {{ paletteMode === 'files' ? '快速打开' : '命令' }}
        </span>
        <input
          ref="inputRef"
          v-model="query"
          class="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
          :placeholder="paletteMode === 'files' ? '输入文件名或路径…' : '输入命令名称…'"
          spellcheck="false"
          @keydown="onKeydown"
        />
      </div>
      <div class="max-h-[55vh] overflow-y-auto py-1">
        <button
          v-for="(entry, index) in filtered"
          :key="entry.id"
          type="button"
          class="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors"
          :class="index === selected ? 'bg-panel text-foreground' : 'text-muted hover:bg-panel/60'"
          @mouseenter="selected = index"
          @click="execute(entry)"
        >
          <span class="truncate text-sm">{{ entry.title }}</span>
          <span v-if="entry.hint" class="ml-auto shrink-0 truncate pl-3 text-[11px] text-muted">
            {{ entry.hint }}
          </span>
        </button>
        <p v-if="filtered.length === 0" class="px-3 py-5 text-center text-xs text-muted">
          没有匹配项
        </p>
      </div>
      <div class="border-t border-border px-3 py-1.5 text-[11px] text-muted">
        ↑↓ 选择 · Enter 确认 · Esc 关闭 · Ctrl+P 文件 · Ctrl+Shift+P 命令
      </div>
    </div>
  </div>
</template>