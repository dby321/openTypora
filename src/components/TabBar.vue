<script setup lang="ts">
import { useEditorStore } from '../stores/editor'
import { closeTab, newFile } from '../composables/useFiles'
import { openPalette } from '../composables/useCommands'
import { sidebarMobileOpen } from '../composables/useWorkspace'
import AppIcon from './AppIcon.vue'

const store = useEditorStore()
</script>

<template>
  <header
    data-print="hide"
    class="flex h-12 shrink-0 items-center gap-1.5 border-b border-border bg-panel px-2 md:h-11 md:gap-2 md:px-2.5"
  >
    <button
      type="button"
      class="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-background hover:text-foreground md:hidden"
      title="打开导航"
      @click="sidebarMobileOpen = !sidebarMobileOpen"
    >
      <AppIcon name="panel-left" :size="18" />
    </button>
    <div
      class="flex size-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-bold text-white shadow-sm"
      style="background: var(--primary)"
      title="openTypora"
    >
      T
    </div>
    <div class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1.5">
      <button
        v-for="tab in store.tabs"
        :key="tab.id"
        type="button"
        class="group tab-item flex h-8 max-w-[150px] shrink-0 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-all sm:max-w-52 sm:gap-2 sm:px-2.5 md:h-7 md:text-[12.5px]"
        :class="
          tab.id === store.activeId
            ? 'border-border bg-background text-foreground shadow-sm'
            : 'border-transparent text-muted hover:bg-background/60 hover:text-foreground'
        "
        @click="store.setActive(tab.id)"
      >
        <AppIcon
          :name="tab.path ? 'file' : 'sparkles'"
          :size="13"
          :class="tab.id === store.activeId ? 'text-primary' : 'text-muted'"
        />
        <span class="truncate">{{ tab.title }}</span>
        <span
          v-if="tab.dirty"
          class="tab-dot size-1.5 shrink-0 rounded-full bg-primary group-hover:hidden"
          title="未保存"
        ></span>
        <span
          class="tab-close hidden size-4 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-border hover:text-foreground group-hover:flex"
          title="关闭"
          @click.stop="closeTab(tab.id)"
        >
          <AppIcon name="x" :size="12" />
        </span>
      </button>
      <button
        type="button"
        class="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-background hover:text-foreground md:size-7"
        title="新建文档 (Ctrl+N)"
        @click="newFile"
      >
        <AppIcon name="plus" :size="15" />
      </button>
    </div>
    <button
      type="button"
      class="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background/70 text-muted transition-all hover:border-primary/50 hover:text-foreground md:h-7 md:w-auto md:gap-2 md:px-2.5"
      title="快速打开 (Ctrl+P)"
      @click="openPalette('files')"
    >
      <AppIcon name="search" :size="13" />
      <span class="hidden items-center gap-2 md:flex">
        <span class="text-[11.5px]">快速打开</span>
        <span class="kbd">Ctrl P</span>
      </span>
    </button>
  </header>
</template>

<style scoped>
@media (hover: none) {
  .tab-close {
    display: flex;
  }
  .tab-dot {
    display: none;
  }
}
</style>