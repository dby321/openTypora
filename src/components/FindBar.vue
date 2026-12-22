<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import {
  closeFind,
  currentDisplay,
  findNext,
  findOpen,
  findPrevious,
  matchCount,
  replaceAll,
  replaceCurrent,
  replaceText,
  searchCaseSensitive,
  searchQuery,
  searchUseRegex,
  searchWholeWord,
  showReplace,
  toggleCaseSensitive,
  toggleUseRegex,
  toggleWholeWord,
} from '../composables/useSearch'
import AppIcon from './AppIcon.vue'

const queryInput = ref<HTMLInputElement | null>(null)

watch(findOpen, (open) => {
  if (open) {
    nextTick(() => {
      queryInput.value?.focus()
      queryInput.value?.select()
    })
  }
})

function onQueryKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()
    if (event.shiftKey) findPrevious()
    else findNext()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closeFind()
  }
}

function onReplaceKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()
    replaceCurrent()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closeFind()
  }
}
</script>

<template>
  <div
    v-if="findOpen"
    data-print="hide"
    class="find-panel absolute left-2 right-2 top-2 z-30 rounded-xl border border-border bg-background p-2 md:left-auto md:right-4 md:top-3 md:w-[min(460px,calc(100%-2rem))]"
  >
    <div class="flex items-center gap-1">
      <div class="relative min-w-0 flex-1">
        <AppIcon
          name="search"
          :size="14"
          class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
        />
        <input
          ref="queryInput"
          v-model="searchQuery"
          class="find-input"
          placeholder="查找…"
          spellcheck="false"
          @keydown="onQueryKeydown"
        />
      </div>
      <span class="find-count">
        {{ searchQuery ? (matchCount === 0 ? '无结果' : currentDisplay + '/' + matchCount) : '' }}
      </span>
      <button
        type="button"
        class="find-icon-btn"
        :class="{ 'find-icon-btn-active': searchCaseSensitive }"
        title="区分大小写"
        @click="toggleCaseSensitive"
      >
        Aa
      </button>
      <button
        type="button"
        class="find-icon-btn"
        :class="{ 'find-icon-btn-active': searchWholeWord }"
        title="全词匹配"
        @click="toggleWholeWord"
      >
        全词
      </button>
      <button
        type="button"
        class="find-icon-btn"
        :class="{ 'find-icon-btn-active': searchUseRegex }"
        title="使用正则表达式"
        @click="toggleUseRegex"
      >
        .*
      </button>
      <button
        type="button"
        class="find-icon-btn"
        title="上一个 (Shift+Enter)"
        :disabled="matchCount === 0"
        @click="findPrevious"
      >
        <AppIcon name="arrow-up" :size="14" />
      </button>
      <button
        type="button"
        class="find-icon-btn"
        title="下一个 (Enter)"
        :disabled="matchCount === 0"
        @click="findNext"
      >
        <AppIcon name="arrow-down" :size="14" />
      </button>
      <button
        type="button"
        class="find-icon-btn"
        :class="{ 'find-icon-btn-active': showReplace }"
        title="显示替换"
        @click="showReplace = !showReplace"
      >
        <AppIcon name="replace" :size="14" />
      </button>
      <button type="button" class="find-icon-btn" title="关闭 (Esc)" @click="closeFind">
        <AppIcon name="x" :size="14" />
      </button>
    </div>
    <div v-if="showReplace" class="mt-2 flex items-center gap-1.5 border-t border-border pt-2">
      <input
        v-model="replaceText"
        class="find-input flex-1"
        placeholder="替换为…"
        spellcheck="false"
        @keydown="onReplaceKeydown"
      />
      <button type="button" class="find-text-btn" :disabled="matchCount === 0" @click="replaceCurrent">
        替换
      </button>
      <button
        type="button"
        class="find-text-btn find-text-btn-primary"
        :disabled="matchCount === 0"
        @click="replaceAll"
      >
        全部替换
      </button>
    </div>
  </div>
</template>

<style scoped>
.find-panel {
  box-shadow: 0 18px 48px var(--shadow-color), 0 1px 3px var(--shadow-color);
  animation: panel-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
.find-input {
  width: 100%;
  height: 30px;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 0 0.5rem 0 1.9rem;
  font-size: 0.75rem;
  color: var(--foreground);
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.find-input.flex-1 {
  padding-left: 0.6rem;
}
.find-input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-ring);
  background: var(--background);
}
.find-count {
  min-width: 2.5rem;
  text-align: center;
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.find-icon-btn {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 0.4rem;
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.find-icon-btn:hover:not(:disabled) {
  background: var(--panel);
  color: var(--foreground);
}
.find-icon-btn:disabled {
  opacity: 0.35;
}
.find-icon-btn-active {
  background: var(--primary-soft);
  color: var(--primary);
}
.find-text-btn {
  height: 30px;
  flex-shrink: 0;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  padding: 0 0.7rem;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--foreground);
  transition: background-color 0.15s, border-color 0.15s;
}
.find-text-btn:hover:not(:disabled) {
  background: var(--panel);
}
.find-text-btn:disabled {
  opacity: 0.4;
}
.find-text-btn-primary {
  border-color: transparent;
  background: var(--primary);
  color: #fff;
}
.find-text-btn-primary:hover:not(:disabled) {
  background: var(--primary);
  opacity: 0.92;
}
</style>