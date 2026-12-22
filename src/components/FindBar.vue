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
  showReplace,
  toggleCaseSensitive,
} from '../composables/useSearch'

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
    class="flex shrink-0 flex-col gap-1.5 border-b border-border bg-panel px-3 py-1.5"
  >
    <div class="flex items-center gap-1.5">
      <input
        ref="queryInput"
        v-model="searchQuery"
        class="find-input"
        placeholder="查找…"
        spellcheck="false"
        @keydown="onQueryKeydown"
      />
      <span class="min-w-14 text-center text-[11px] text-muted">
        {{ searchQuery ? (matchCount === 0 ? '无结果' : currentDisplay + '/' + matchCount) : '' }}
      </span>
      <button
        type="button"
        class="find-btn"
        :class="{ 'find-btn-active': searchCaseSensitive }"
        title="区分大小写"
        @click="toggleCaseSensitive"
      >
        Aa
      </button>
      <button
        type="button"
        class="find-btn"
        title="上一个 (Shift+Enter)"
        :disabled="matchCount === 0"
        @click="findPrevious"
      >
        ↑
      </button>
      <button
        type="button"
        class="find-btn"
        title="下一个 (Enter)"
        :disabled="matchCount === 0"
        @click="findNext"
      >
        ↓
      </button>
      <button
        type="button"
        class="find-btn"
        :class="{ 'find-btn-active': showReplace }"
        title="显示替换"
        @click="showReplace = !showReplace"
      >
        替换
      </button>
      <button type="button" class="find-btn" title="关闭 (Esc)" @click="closeFind">×</button>
    </div>
    <div v-if="showReplace" class="flex items-center gap-1.5">
      <input
        v-model="replaceText"
        class="find-input"
        placeholder="替换为…"
        spellcheck="false"
        @keydown="onReplaceKeydown"
      />
      <button
        type="button"
        class="find-btn"
        :disabled="matchCount === 0"
        @click="replaceCurrent"
      >
        替换
      </button>
      <button type="button" class="find-btn" :disabled="matchCount === 0" @click="replaceAll">
        全部替换
      </button>
    </div>
  </div>
</template>

<style scoped>
.find-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 1.75rem;
  border-radius: 0.375rem;
  border: 1px solid var(--border);
  background: var(--background);
  padding: 0 0.5rem;
  font-size: 0.75rem;
  color: var(--foreground);
  outline: none;
}
.find-input:focus {
  border-color: var(--primary);
}
.find-btn {
  display: inline-flex;
  height: 1.75rem;
  min-width: 1.75rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.375rem;
  padding: 0 0.45rem;
  font-size: 0.75rem;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}
.find-btn:hover:not(:disabled) {
  background: var(--background);
  color: var(--foreground);
}
.find-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.find-btn-active {
  background: var(--background);
  color: var(--primary);
}
</style>
