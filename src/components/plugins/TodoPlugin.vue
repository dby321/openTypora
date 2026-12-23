<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { editorRef, sourceMode } from '../../composables/useEditor'
import { closePluginModal } from '../../composables/usePlugins'
import { showToast } from '../../composables/useToast'
import AppIcon from '../AppIcon.vue'

interface TodoItem {
  id: string
  text: string
  done: boolean
  createdAt: number
}

const STORAGE_KEY = 'opentypora-plugin-todo-v1'

function loadTasks(): TodoItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list)
      ? list
          .filter((item) => item && typeof item.text === 'string')
          .map((item) => ({
            id: String(item.id ?? crypto.randomUUID()),
            text: String(item.text),
            done: Boolean(item.done),
            createdAt: Number(item.createdAt) || Date.now(),
          }))
      : []
  } catch {
    return []
  }
}

const tasks = ref<TodoItem[]>(loadTasks())
const draft = ref('')
const filter = ref<'all' | 'active' | 'done'>('all')

watch(
  tasks,
  (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // ignore persistence failure
    }
  },
  { deep: true },
)

const filteredTasks = computed(() => {
  if (filter.value === 'active') return tasks.value.filter((task) => !task.done)
  if (filter.value === 'done') return tasks.value.filter((task) => task.done)
  return tasks.value
})
const remaining = computed(() => tasks.value.filter((task) => !task.done).length)

function addTask() {
  const text = draft.value.trim()
  if (!text) return
  tasks.value.unshift({
    id: crypto.randomUUID(),
    text,
    done: false,
    createdAt: Date.now(),
  })
  draft.value = ''
}

function toggleTask(id: string) {
  const task = tasks.value.find((item) => item.id === id)
  if (task) task.done = !task.done
}

function removeTask(id: string) {
  tasks.value = tasks.value.filter((item) => item.id !== id)
}

function clearDone() {
  tasks.value = tasks.value.filter((item) => !item.done)
}

function insertIntoDocument() {
  const editor = editorRef.value
  if (!editor) return
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  const list = tasks.value.length > 0 ? tasks.value : [{ text: '新的待办事项', done: false }]
  const markdown = list
    .map((task) => `- [${task.done ? 'x' : ' '}] ${task.text}`)
    .join('\n')
  editor.chain().focus().insertContent(markdown, { contentType: 'markdown' }).run()
  closePluginModal()
  showToast('已把 TODO 清单插入当前文档', 'success')
}
</script>

<template>
  <div class="plugin-panel">
    <div class="plugin-toolbar">
      <div class="plugin-add-row">
        <input
          v-model="draft"
          type="text"
          class="input-base flex-1"
          placeholder="添加一条待办，按 Enter 保存…"
          @keydown.enter.prevent="addTask"
        />
        <button type="button" class="btn-base btn-primary shrink-0" @click="addTask">
          <AppIcon name="plus" :size="14" />
          <span>添加</span>
        </button>
      </div>
      <div class="plugin-stat-row">
        <div class="plugin-filters">
          <button
            v-for="item in [
              { id: 'all', label: '全部' },
              { id: 'active', label: '未完成' },
              { id: 'done', label: '已完成' },
            ]"
            :key="item.id"
            type="button"
            class="plugin-chip"
            :class="{ 'plugin-chip-active': filter === item.id }"
            @click="filter = item.id as 'all' | 'active' | 'done'"
          >
            {{ item.label }}
          </button>
        </div>
        <span class="text-xs text-muted">剩余 {{ remaining }} 项 / 共 {{ tasks.length }} 项</span>
      </div>
    </div>
    <div class="plugin-scroll">
      <div v-if="filteredTasks.length === 0" class="plugin-empty">
        暂无待办事项，输入内容开始记录吧。
      </div>
      <div v-for="task in filteredTasks" :key="task.id" class="todo-row">
        <button
          type="button"
          class="todo-check"
          :class="{ 'todo-check-done': task.done }"
          :title="task.done ? '标记为未完成' : '标记为已完成'"
          @click="toggleTask(task.id)"
        >
          <AppIcon v-if="task.done" name="check-circle" :size="16" />
          <span v-else class="todo-check-empty"></span>
        </button>
        <span class="todo-text" :class="{ 'todo-text-done': task.done }">{{ task.text }}</span>
        <button type="button" class="icon-btn icon-btn-sm" title="删除" @click="removeTask(task.id)">
          <AppIcon name="trash" :size="14" />
        </button>
      </div>
    </div>
    <div class="plugin-footer">
      <button type="button" class="btn-base" :disabled="!tasks.some((t) => t.done)" @click="clearDone">
        清除已完成
      </button>
      <button type="button" class="btn-base btn-primary" @click="insertIntoDocument">
        <AppIcon name="plus" :size="14" />
        <span>插入到文档</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.plugin-panel { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.plugin-toolbar { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--border); }
.plugin-add-row { display: flex; align-items: center; gap: 8px; }
.plugin-stat-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.plugin-filters { display: flex; align-items: center; gap: 4px; }
.plugin-chip { height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--border); font-size: 11.5px; color: var(--muted); transition: background-color .15s, color .15s, border-color .15s; }
.plugin-chip:hover { color: var(--foreground); }
.plugin-chip-active { background: var(--primary-soft); border-color: transparent; color: var(--primary); font-weight: 600; }
.plugin-scroll { flex: 1; min-height: 200px; max-height: 50vh; overflow-y: auto; padding: 8px 16px; }
.plugin-empty { padding: 36px 12px; text-align: center; font-size: 12.5px; color: var(--muted); }
.todo-row { display: flex; align-items: center; gap: 9px; padding: 8px 8px; border-radius: 8px; transition: background-color .15s; }
.todo-row:hover { background: var(--panel); }
.todo-check { display: inline-flex; width: 22px; height: 22px; flex-shrink: 0; align-items: center; justify-content: center; border-radius: 6px; color: var(--primary); }
.todo-check-empty { width: 15px; height: 15px; border: 1.6px solid var(--border); border-radius: 4px; }
.todo-check:hover .todo-check-empty { border-color: var(--primary); }
.todo-text { flex: 1; min-width: 0; font-size: 13px; line-height: 1.5; word-break: break-word; }
.todo-text-done { color: var(--muted); text-decoration: line-through; }
.plugin-footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--border); background: var(--panel); }
</style>
