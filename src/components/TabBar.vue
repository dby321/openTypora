<script setup lang="ts">
import { useEditorStore } from '../stores/editor'
import { closeTab, newFile } from '../composables/useFiles'

const store = useEditorStore()
</script>

<template>
  <div
    data-print="hide"
    class="flex h-9 shrink-0 items-end gap-1 border-b border-border bg-panel px-2"
  >
    <div class="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto">
      <button
        v-for="tab in store.tabs"
        :key="tab.id"
        type="button"
        class="group flex h-8 max-w-56 shrink-0 items-center gap-2 rounded-t-md border border-b-0 px-3 text-sm transition-colors"
        :class="
          tab.id === store.activeId
            ? 'border-border bg-background text-foreground'
            : 'border-transparent text-muted hover:bg-background/60 hover:text-foreground'
        "
        @click="store.setActive(tab.id)"
      >
        <span class="truncate">{{ tab.title }}</span>
        <span
          v-if="tab.dirty"
          class="size-1.5 shrink-0 rounded-full bg-primary group-hover:hidden"
          title="未保存"
        ></span>
        <span
          class="hidden shrink-0 rounded px-1 text-muted hover:bg-border hover:text-foreground group-hover:inline"
          title="关闭"
          @click.stop="closeTab(tab.id)"
          >×</span
        >
      </button>
    </div>
    <button
      type="button"
      class="mb-1 flex size-6 shrink-0 items-center justify-center rounded text-muted hover:bg-border hover:text-foreground"
      title="新建文档 (Ctrl+N)"
      @click="newFile"
    >
      +
    </button>
  </div>
</template>
