<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useEditorStore } from '../stores/editor'
import { openPath } from '../composables/useFiles'
import { editorRef, sourceMode, sourceText } from '../composables/useEditor'

interface OutlineItem {
  key: string
  pos: number
  level: number
  text: string
  offset: number
  line: number
}

const store = useEditorStore()
const collapsed = ref(false)
const panel = ref<'outline' | 'recent'>('outline')
const outline = ref<OutlineItem[]>([])
let refreshBound: (() => void) | null = null

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

function refreshOutline() {
  if (sourceMode.value) {
    const items: OutlineItem[] = []
    const lines = sourceText.value.split('\n')
    let offset = 0
    let inFence = false
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^\s*(\x60\x60\x60|~~~)/.test(line)) inFence = !inFence
      const match = inFence ? null : /^(#{1,6})\s+(.*\S)\s*$/.exec(line)
      if (match) {
        items.push({
          key: 's-' + offset,
          pos: -1,
          level: match[1].length,
          text: match[2].trim(),
          offset,
          line: i,
        })
      }
      offset += line.length + 1
    }
    outline.value = items
    return
  }

  const editor = editorRef.value
  if (!editor) {
    outline.value = []
    return
  }
  const items: OutlineItem[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const text = node.textContent.trim()
      if (text) {
        items.push({
          key: 'e-' + pos,
          pos,
          level: Number(node.attrs.level) || 1,
          text,
          offset: 0,
          line: 0,
        })
      }
    }
  })
  outline.value = items
}

function jumpTo(item: OutlineItem) {
  if (sourceMode.value) {
    const textarea = document.getElementById('source-editor') as HTMLTextAreaElement | null
    if (!textarea) return
    textarea.focus()
    textarea.setSelectionRange(item.offset, item.offset)
    textarea.scrollTop = Math.max(0, item.line * 24 - 60)
    return
  }
  const editor = editorRef.value
  if (!editor) return
  const dom = editor.view.nodeDOM(item.pos) as HTMLElement | null
  if (dom && typeof dom.scrollIntoView === 'function') {
    dom.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  editor.chain().focus().setTextSelection(item.pos + 1).run()
}

onMounted(() => {
  refreshOutline()
  refreshBound = () => refreshOutline()
  editorRef.value?.on('transaction', refreshBound)
})

onUnmounted(() => {
  if (refreshBound) editorRef.value?.off('transaction', refreshBound)
})

watch([sourceMode, sourceText], () => refreshOutline())
</script>

<template>
  <aside
    class="flex shrink-0 flex-col border-r border-border bg-panel transition-all"
    :class="collapsed ? 'w-10' : 'w-56'"
  >
    <div class="flex h-9 shrink-0 items-center border-b border-border px-2">
      <button
        type="button"
        class="flex size-6 items-center justify-center rounded text-muted hover:bg-border hover:text-foreground"
        :title="collapsed ? '展开侧边栏' : '折叠侧边栏'"
        @click="collapsed = !collapsed"
      >
        {{ collapsed ? '›' : '‹' }}
      </button>
      <span v-if="!collapsed" class="ml-1 text-xs font-medium">工作区</span>
    </div>

    <template v-if="!collapsed">
      <div class="flex gap-1 px-2 pt-2">
        <button
          type="button"
          class="sidebar-tab"
          :class="panel === 'outline' ? 'sidebar-tab-active' : ''"
          @click="panel = 'outline'"
        >
          大纲
        </button>
        <button
          type="button"
          class="sidebar-tab"
          :class="panel === 'recent' ? 'sidebar-tab-active' : ''"
          @click="panel = 'recent'"
        >
          最近文件
        </button>
      </div>

      <div v-if="panel === 'outline'" class="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <button
          v-for="item in outline"
          :key="item.key"
          type="button"
          class="block w-full truncate rounded px-2 py-1 text-left text-xs text-muted hover:bg-background hover:text-foreground"
          :style="{ paddingLeft: `${0.5 + (item.level - 1) * 0.75}rem` }"
          :title="item.text"
          @click="jumpTo(item)"
        >
          {{ item.text }}
        </button>
        <p v-if="outline.length === 0" class="px-2 py-1.5 text-xs text-muted">当前文档没有标题</p>
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col">
        <div class="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          <button
            v-for="path in store.recentPaths"
            :key="path"
            type="button"
            class="block w-full truncate rounded px-2 py-1.5 text-left text-xs text-muted hover:bg-background hover:text-foreground"
            :title="path"
            @click="openPath(path)"
          >
            {{ fileName(path) }}
          </button>
          <p v-if="store.recentPaths.length === 0" class="px-2 py-1.5 text-xs text-muted">
            还没有最近文件
          </p>
        </div>
        <div v-if="store.recentPaths.length > 0" class="border-t border-border px-3 py-1.5">
          <button
            type="button"
            class="text-[11px] text-muted hover:text-foreground"
            @click="store.clearRecent()"
          >
            清空最近记录
          </button>
        </div>
      </div>
      <div class="border-t border-border px-3 py-2 text-[11px] text-muted">openTypora · 0.1.1</div>
    </template>
  </aside>
</template>

<style scoped>
.sidebar-tab {
  flex: 1;
  border-radius: 0.375rem;
  padding: 0.25rem 0.5rem;
  font-size: 0.6875rem;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.sidebar-tab:hover {
  background: var(--background);
  color: var(--foreground);
}
.sidebar-tab-active {
  background: var(--background);
  color: var(--primary);
}
</style>
