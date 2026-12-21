<script setup lang="ts">
import { ref } from 'vue'
import { useEditorStore } from '../stores/editor'
import { openPath } from '../composables/useFiles'

const store = useEditorStore()
const collapsed = ref(false)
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
      <div class="px-3 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-muted">最近文件</div>
      <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <button
          v-for="path in store.recentPaths"
          :key="path"
          type="button"
          class="block w-full truncate rounded px-2 py-1.5 text-left text-xs text-muted hover:bg-background hover:text-foreground"
          :title="path"
          @click="openPath(path)"
        >
          {{ path.split(/[\\/]/).pop() || path }}
        </button>
        <p v-if="store.recentPaths.length === 0" class="px-2 py-1.5 text-xs text-muted">
          还没有最近文件
        </p>
      </div>
      <div class="border-t border-border px-3 py-2 text-[11px] text-muted">openTypora · 0.1.0</div>
    </template>
  </aside>
</template>
