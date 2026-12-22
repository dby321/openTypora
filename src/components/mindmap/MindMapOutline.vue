<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMindmapStore } from '../../stores/mindmap'
import type { Topic } from '../../mindmap/types'
import AppIcon from '../AppIcon.vue'

const emit = defineEmits<{ (e: 'focus', id: string): void }>()
const store = useMindmapStore()
const query = ref('')

interface OutlineRow {
  id: string
  title: string
  depth: number
  hasChildren: boolean
  collapsed: boolean
  match: boolean
  notes?: string
  markers?: string[]
}

function normalize(text: string): string {
  return text.toLowerCase()
}

const rows = computed<OutlineRow[]>(() => {
  const q = query.value.trim().toLowerCase()
  const out: OutlineRow[] = []

  function subtreeMatches(topic: Topic): boolean {
    if (!q) return true
    if (normalize(topic.title || '').includes(q)) return true
    return (topic.children || []).some((child) => subtreeMatches(child))
  }

  function walk(topic: Topic, depth: number) {
    if (!q) {
      out.push({
        id: topic.id,
        title: topic.title || '主题',
        depth,
        hasChildren: (topic.children || []).length > 0,
        collapsed: Boolean(topic.collapsed),
        match: false,
        notes: topic.notes,
        markers: topic.markers,
      })
      for (const child of topic.children || []) walk(child, depth + 1)
      return
    }
    const selfMatch = normalize(topic.title || '').includes(q)
    const childMatches = (topic.children || []).some((c) => subtreeMatches(c))
    if (!selfMatch && !childMatches) return
    out.push({
      id: topic.id,
      title: topic.title || '主题',
      depth,
      hasChildren: (topic.children || []).length > 0,
      collapsed: Boolean(topic.collapsed),
      match: selfMatch,
      notes: topic.notes,
      markers: topic.markers,
    })
    for (const child of topic.children || []) {
      if (selfMatch) {
        walkAll(child, depth + 1)
      } else if (subtreeMatches(child)) {
        walk(child, depth + 1)
      }
    }
  }

  function walkAll(topic: Topic, depth: number) {
    const selfMatch = normalize(topic.title || '').includes(q)
    out.push({
      id: topic.id,
      title: topic.title || '主题',
      depth,
      hasChildren: (topic.children || []).length > 0,
      collapsed: Boolean(topic.collapsed),
      match: selfMatch,
      notes: topic.notes,
      markers: topic.markers,
    })
    for (const child of topic.children || []) walkAll(child, depth + 1)
  }

  walk(store.root, 0)
  return out
})

const matchCount = computed(() => rows.value.filter((r) => r.match).length)

function selectRow(row: OutlineRow) {
  store.selectTopic(row.id)
  emit('focus', row.id)
}
</script>

<template>
  <aside class="mm-outline" data-print="hide">
    <div class="mm-outline-head">
      <div class="flex items-center gap-1.5">
        <AppIcon name="outline" :size="14" />
        <span class="mm-outline-title">大纲</span>
      </div>
      <span v-if="query" class="mm-outline-count">{{ matchCount }} 项匹配</span>
    </div>
    <div class="mm-search-wrap">
      <AppIcon name="search" :size="13" class="mm-search-icon" />
      <input v-model="query" class="mm-search-input" placeholder="搜索主题…" spellcheck="false" />
      <button v-if="query" class="mm-search-clear" title="清除" @click="query = ''">×</button>
    </div>
    <div class="mm-outline-list">
      <button
        v-for="row in rows"
        :key="row.id"
        class="mm-outline-row"
        :class="{ 'mm-outline-active': store.selectedIds.includes(row.id) }"
        :style="{ paddingLeft: 10 + row.depth * 14 + 'px' }"
        @click="selectRow(row)"
      >
        <span class="mm-outline-bullet">{{ row.hasChildren ? (row.collapsed ? '▸' : '▾') : '·' }}</span>
        <span class="mm-outline-text" :class="{ 'mm-outline-match': row.match }">{{ row.title }}</span>
        <span class="mm-outline-flags">
          <span v-if="row.notes" title="有备注">📝</span>
          <span v-if="row.markers?.length" title="有标记">⚑</span>
        </span>
      </button>
      <div v-if="rows.length === 0" class="mm-outline-empty">没有匹配的主题</div>
    </div>
  </aside>
</template>

<style scoped>
.mm-outline {
  display: flex;
  flex-direction: column;
  width: 238px;
  flex-shrink: 0;
  border-right: 1px solid var(--border);
  background: var(--background);
  overflow: hidden;
}
.mm-outline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 38px;
  padding: 0 12px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
  font-weight: 600;
  color: var(--foreground);
}
.mm-outline-title {
  letter-spacing: 0.02em;
}
.mm-outline-count {
  font-size: 10.5px;
  font-weight: 400;
  color: var(--muted);
}
.mm-search-wrap {
  position: relative;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
}
.mm-search-icon {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted);
  pointer-events: none;
}
.mm-search-input {
  width: 100%;
  height: 30px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--panel);
  padding: 0 24px 0 28px;
  font-size: 12px;
  color: var(--foreground);
  outline: none;
}
.mm-search-input:focus {
  border-color: var(--primary);
  background: var(--background);
  box-shadow: 0 0 0 3px var(--primary-ring);
}
.mm-search-clear {
  position: absolute;
  right: 16px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted);
  font-size: 15px;
  line-height: 1;
}
.mm-search-clear:hover {
  color: var(--foreground);
}
.mm-outline-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 5px 14px;
}
.mm-outline-row {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  min-height: 28px;
  border-radius: 6px;
  padding-right: 6px;
  text-align: left;
  font-size: 11.5px;
  color: var(--foreground);
  transition: background-color 0.12s, color 0.12s;
}
.mm-outline-row:hover {
  background: var(--panel);
}
.mm-outline-active {
  background: var(--primary-soft);
  color: var(--primary);
}
.mm-outline-bullet {
  flex-shrink: 0;
  width: 12px;
  font-size: 10px;
  color: var(--muted);
  text-align: center;
}
.mm-outline-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mm-outline-match {
  font-weight: 700;
  color: var(--primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.mm-outline-flags {
  flex-shrink: 0;
  display: flex;
  gap: 2px;
  font-size: 9px;
  opacity: 0.75;
}
.mm-outline-empty {
  padding: 18px 8px;
  text-align: center;
  font-size: 11.5px;
  color: var(--muted);
}
</style>
