<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import { editorRef, getLiveMarkdown, sourceMode } from '../../composables/useEditor'
import { closePluginModal } from '../../composables/usePlugins'
import { showToast } from '../../composables/useToast'
import { todayKey } from '../../plugins/dateKey'
import {
  TODO_PRIORITIES,
  TODO_PRIORITY_LABELS,
  TODO_STORAGE_KEY,
  addTodo,
  clearCompletedTodo,
  dueLabel,
  filterAndSortTodos,
  importMarkdownTasks,
  isTodoOverdue,
  parseMarkdownTasks,
  parseTodoStorage,
  removeTodo,
  serializeTodoStorage,
  toMarkdownChecklist,
  todoCounts,
  toggleTodo,
  updateTodo,
  type TodoFilter,
  type TodoPriority,
  type TodoSort,
  type TodoTask,
} from '../../plugins/todo'

const tasks = ref<TodoTask[]>(loadTasks())
const draft = ref('')
const draftDue = ref('')
const draftPriority = ref<TodoPriority>('normal')
const filter = ref<TodoFilter>('all')
const query = ref('')
const sort = ref<TodoSort>('smart')
const today = ref(todayKey())

const editingId = ref<string | null>(null)
const editText = ref('')
const editDue = ref('')
const editPriority = ref<TodoPriority>('normal')
const editNote = ref('')
const editInput = ref<HTMLInputElement | null>(null)

const undoState = ref<{ tasks: TodoTask[]; message: string } | null>(null)
let undoTimer: number | null = null
let todayTimer: number | null = null
let storageWarned = false
let applyingExternal = false

function loadTasks(): TodoTask[] {
  try {
    return parseTodoStorage(localStorage.getItem(TODO_STORAGE_KEY))
  } catch {
    return []
  }
}

function persistTasks() {
  try {
    localStorage.setItem(TODO_STORAGE_KEY, serializeTodoStorage(tasks.value))
  } catch {
    if (!storageWarned) {
      storageWarned = true
      showToast('待办保存失败：本地存储不可用或空间不足', 'error')
    }
  }
}

watch(
  tasks,
  () => {
    if (applyingExternal) {
      applyingExternal = false
      return
    }
    persistTasks()
  },
  { deep: true },
)

function onStorageChange(event: StorageEvent) {
  if (event.key !== TODO_STORAGE_KEY) return
  applyingExternal = true
  tasks.value = event.newValue ? parseTodoStorage(event.newValue) : []
  editingId.value = null
}

const counts = computed(() => todoCounts(tasks.value, today.value))
const visibleTasks = computed(() =>
  filterAndSortTodos(tasks.value, {
    filter: filter.value,
    query: query.value,
    sort: sort.value,
    today: today.value,
  }),
)
const completionRate = computed(() =>
  counts.value.all === 0 ? 0 : Math.round((counts.value.done / counts.value.all) * 100),
)

const FILTERS: Array<{ id: TodoFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '待办' },
  { id: 'done', label: '已完成' },
]

function filterCount(id: TodoFilter): number {
  if (id === 'active') return counts.value.active
  if (id === 'done') return counts.value.done
  return counts.value.all
}

function addTask() {
  if (!draft.value.trim()) return
  tasks.value = addTodo(tasks.value, {
    text: draft.value,
    priority: draftPriority.value,
    dueDate: draftDue.value || null,
  })
  draft.value = ''
  draftDue.value = ''
  draftPriority.value = 'normal'
}

function onToggle(id: string) {
  tasks.value = toggleTodo(tasks.value, id)
}

function rememberUndo(message: string, snapshot: TodoTask[]) {
  if (undoTimer !== null) window.clearTimeout(undoTimer)
  undoState.value = { tasks: snapshot, message }
  undoTimer = window.setTimeout(() => {
    undoState.value = null
    undoTimer = null
  }, 6000)
}

function removeTask(id: string) {
  const target = tasks.value.find((task) => task.id === id)
  if (!target) return
  const snapshot = tasks.value.map((task) => ({ ...task }))
  tasks.value = removeTodo(tasks.value, id)
  if (editingId.value === id) editingId.value = null
  rememberUndo(`已删除「${shorten(target.text, 16)}」`, snapshot)
}

function clearDone() {
  const doneCount = tasks.value.filter((task) => task.done).length
  if (doneCount === 0) return
  const snapshot = tasks.value.map((task) => ({ ...task }))
  tasks.value = clearCompletedTodo(tasks.value)
  rememberUndo(`已清除 ${doneCount} 项已完成待办`, snapshot)
}

function undoLast() {
  if (!undoState.value) return
  tasks.value = undoState.value.tasks
  undoState.value = null
  if (undoTimer !== null) {
    window.clearTimeout(undoTimer)
    undoTimer = null
  }
}

function setEditInput(el: unknown) {
  editInput.value = el instanceof HTMLInputElement ? el : null
}

function startEdit(task: TodoTask) {
  editingId.value = task.id
  editText.value = task.text
  editDue.value = task.dueDate ?? ''
  editPriority.value = task.priority
  editNote.value = task.note
  nextTick(() => {
    editInput.value?.focus()
    editInput.value?.select()
  })
}

function saveEdit() {
  const id = editingId.value
  if (!id) return
  if (!editText.value.trim()) {
    showToast('待办内容不能为空', 'info')
    return
  }
  tasks.value = updateTodo(tasks.value, id, {
    text: editText.value,
    dueDate: editDue.value || null,
    priority: editPriority.value,
    note: editNote.value,
  })
  editingId.value = null
}

function cancelEdit() {
  editingId.value = null
}

function resetFilters() {
  query.value = ''
  filter.value = 'all'
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function dueClass(task: TodoTask): string {
  if (task.done) return ''
  if (isTodoOverdue(task, today.value)) return 'todo-due-overdue'
  if (task.dueDate === today.value) return 'todo-due-today'
  return ''
}

function taskDueLabel(task: TodoTask): string {
  if (!task.dueDate) return ''
  return task.done ? task.dueDate : dueLabel(task.dueDate, today.value)
}

function insertIntoDocument() {
  const editor = editorRef.value
  if (!editor) {
    showToast('没有可用的编辑器', 'info')
    return
  }
  if (sourceMode.value) {
    showToast('请先切回所见即所得模式', 'info')
    return
  }
  if (tasks.value.length > 0 && visibleTasks.value.length === 0) {
    showToast('当前筛选下没有待办，可切换到「全部」后重试', 'info')
    return
  }
  const list: TodoTask[] =
    visibleTasks.value.length > 0
      ? visibleTasks.value
      : [
          {
            id: 'template',
            text: '新的待办事项',
            done: false,
            createdAt: 0,
            updatedAt: 0,
            completedAt: null,
            priority: 'normal',
            dueDate: null,
            note: '',
          },
        ]
  const markdown = toMarkdownChecklist(list)
  editor.chain().focus().insertContent(markdown, { contentType: 'markdown' }).run()
  closePluginModal()
  showToast(`已插入 ${list.length} 项待办到当前文档`, 'success')
}

function importFromDocument() {
  const markdown = getLiveMarkdown()
  if (!markdown.trim()) {
    showToast('当前文档没有内容', 'info')
    return
  }
  const items = parseMarkdownTasks(markdown)
  if (items.length === 0) {
    showToast('当前文档中没有 Markdown 任务列表（如 - [ ] 待办）', 'info')
    return
  }
  const result = importMarkdownTasks(tasks.value, items)
  if (result.added === 0) {
    showToast(`文档中的 ${result.skipped} 项待办已存在`, 'info')
    return
  }
  tasks.value = result.tasks
  const suffix = result.skipped > 0 ? `，跳过 ${result.skipped} 项重复` : ''
  showToast(`已从文档导入 ${result.added} 项待办${suffix}`, 'success')
}

onMounted(() => {
  window.addEventListener('storage', onStorageChange)
  todayTimer = window.setInterval(() => {
    const next = todayKey()
    if (next !== today.value) today.value = next
  }, 60_000)
})

onBeforeUnmount(() => {
  window.removeEventListener('storage', onStorageChange)
  if (todayTimer !== null) window.clearInterval(todayTimer)
  if (undoTimer !== null) window.clearTimeout(undoTimer)
  persistTasks()
})
</script>

<template>
  <div class="todo-panel">
    <div class="todo-head">
      <form class="todo-composer" @submit.prevent="addTask">
        <input
          v-model="draft"
          type="text"
          class="input-base todo-input"
          placeholder="添加待办，按 Enter 保存…"
          aria-label="待办内容"
          maxlength="500"
          spellcheck="false"
        />
        <button type="submit" class="btn-base btn-primary todo-add-btn" :disabled="!draft.trim()">
          <AppIcon name="plus" :size="14" />
          <span>添加</span>
        </button>
      </form>
      <div class="todo-options">
        <label class="todo-opt-field">
          <AppIcon name="calendar" :size="13" />
          <input v-model="draftDue" type="date" class="todo-date-input" aria-label="截止日期" />
        </label>
        <div class="todo-priority-group" role="group" aria-label="优先级">
          <button
            v-for="p in TODO_PRIORITIES"
            :key="p"
            type="button"
            class="todo-priority-btn"
            :class="[{ active: draftPriority === p }, 'prio-' + p]"
            :aria-pressed="draftPriority === p"
            @click="draftPriority = p"
          >
            {{ TODO_PRIORITY_LABELS[p] }}
          </button>
        </div>
        <span class="todo-priority-caption">优先级</span>
      </div>
      <div class="todo-filters" role="tablist" aria-label="筛选待办">
        <button
          v-for="item in FILTERS"
          :key="item.id"
          type="button"
          role="tab"
          class="todo-chip"
          :class="{ 'todo-chip-active': filter === item.id }"
          :aria-selected="filter === item.id"
          @click="filter = item.id"
        >
          {{ item.label }}
          <span class="todo-chip-count">{{ filterCount(item.id) }}</span>
        </button>
      </div>
      <div class="todo-tools">
        <label class="todo-search">
          <AppIcon name="search" :size="13" />
          <input v-model="query" type="text" placeholder="搜索待办或备注…" aria-label="搜索待办" spellcheck="false" />
          <button v-if="query" type="button" class="todo-search-clear" aria-label="清空搜索" @click="query = ''">
            <AppIcon name="x" :size="11" />
          </button>
        </label>
        <select v-model="sort" class="todo-sort-select" aria-label="排序方式">
          <option value="smart">智能排序</option>
          <option value="created">最新创建</option>
          <option value="due">截止日期</option>
          <option value="priority">优先级</option>
        </select>
      </div>
      <div v-if="counts.all > 0" class="todo-summary">
        <span class="todo-summary-text">
          {{ counts.active }} 项待办<template v-if="counts.overdue > 0">
            · <b class="todo-overdue-text">{{ counts.overdue }} 项逾期</b></template
          >
        </span>
        <span class="todo-summary-text">{{ completionRate }}%</span>
      </div>
      <div v-if="counts.all > 0" class="todo-progress-track" aria-hidden="true">
        <div class="todo-progress-fill" :style="{ width: completionRate + '%' }"></div>
      </div>
    </div>

    <div class="todo-scroll">
      <div v-if="tasks.length === 0" class="todo-empty">
        <div class="todo-empty-icon"><AppIcon name="checklist" :size="24" /></div>
        <p class="todo-empty-title">还没有待办事项</p>
        <p class="todo-empty-hint">输入内容后按 Enter 添加，可设置截止日期与优先级；数据仅保存在本机。</p>
      </div>
      <div v-else-if="visibleTasks.length === 0" class="todo-empty">
        <div class="todo-empty-icon"><AppIcon name="search" :size="22" /></div>
        <p class="todo-empty-title">没有匹配的待办</p>
        <p class="todo-empty-hint">试试更换关键词或清除筛选条件。</p>
        <button type="button" class="btn-base todo-reset-btn" @click="resetFilters">清除筛选</button>
      </div>
      <template v-else>
      <div
        v-for="task in visibleTasks"
        :key="task.id"
        class="todo-item"
        :class="{ 'todo-item-done': task.done, 'todo-item-editing': editingId === task.id }"
      >
        <div v-if="editingId === task.id" class="todo-editor">
          <input
            :ref="setEditInput"
            v-model="editText"
            type="text"
            class="input-base todo-editor-input"
            placeholder="待办内容"
            maxlength="500"
            @keydown.enter.prevent="saveEdit"
            @keydown.esc="cancelEdit"
          />
          <div class="todo-editor-grid">
            <label class="todo-opt-field">
              <AppIcon name="calendar" :size="13" />
              <input v-model="editDue" type="date" class="todo-date-input" aria-label="截止日期" />
            </label>
            <select v-model="editPriority" class="todo-sort-select" aria-label="优先级">
              <option v-for="p in TODO_PRIORITIES" :key="p" :value="p">{{ TODO_PRIORITY_LABELS[p] }}优先级</option>
            </select>
          </div>
          <input
            v-model="editNote"
            type="text"
            class="input-base todo-editor-input"
            placeholder="备注（可选）"
            maxlength="1000"
            @keydown.enter.prevent="saveEdit"
            @keydown.esc="cancelEdit"
          />
          <div class="todo-editor-actions">
            <button type="button" class="btn-base todo-btn-sm" @click="cancelEdit">取消</button>
            <button type="button" class="btn-base btn-primary todo-btn-sm" @click="saveEdit">保存</button>
          </div>
        </div>
        <div v-else class="todo-row">
          <button
            type="button"
            class="todo-check"
            :class="{ 'todo-check-done': task.done }"
            :title="task.done ? '标记为待办' : '标记为已完成'"
            :aria-label="task.done ? '标记为待办' : '标记为已完成'"
            @click="onToggle(task.id)"
          >
            <AppIcon v-if="task.done" name="check-circle" :size="17" />
            <span v-else class="todo-check-empty"></span>
          </button>
          <div class="todo-content" title="双击编辑" @dblclick="startEdit(task)">
            <span class="todo-text" :class="{ 'todo-text-done': task.done }">{{ task.text }}</span>
            <div v-if="task.dueDate || task.priority !== 'normal' || task.note" class="todo-meta">
              <span v-if="task.dueDate" class="todo-due" :class="dueClass(task)">
                <AppIcon name="clock" :size="10" />
                {{ taskDueLabel(task) }}
              </span>
              <span v-if="task.priority !== 'normal'" class="todo-prio" :class="'prio-' + task.priority">
                {{ TODO_PRIORITY_LABELS[task.priority] }}优先
              </span>
              <span v-if="task.note" class="todo-note" :title="task.note">{{ task.note }}</span>
            </div>
          </div>
          <div class="todo-actions">
            <button type="button" class="icon-btn todo-icon-btn" title="编辑" aria-label="编辑待办" @click="startEdit(task)">
              <AppIcon name="edit" :size="13" />
            </button>
            <button type="button" class="icon-btn todo-icon-btn" title="删除" aria-label="删除待办" @click="removeTask(task.id)">
              <AppIcon name="trash" :size="13" />
            </button>
          </div>
        </div>
      </div>
      </template>
    </div>

    <div v-if="undoState" class="todo-undo" role="status">
      <span class="todo-undo-text">{{ undoState.message }}</span>
      <button type="button" class="todo-undo-btn" @click="undoLast">
        <AppIcon name="undo" :size="12" />
        <span>撤销</span>
      </button>
    </div>

    <div class="todo-footer">
      <button type="button" class="btn-base todo-btn-sm" :disabled="counts.done === 0" @click="clearDone">
        清除完成
      </button>
      <button
        type="button"
        class="btn-base todo-btn-sm"
        title="从当前文档导入 Markdown 任务列表"
        @click="importFromDocument"
      >
        <AppIcon name="download" :size="12" />
        <span>导入文档</span>
      </button>
      <button type="button" class="btn-base btn-primary todo-btn-sm todo-insert-btn" @click="insertIntoDocument">
        <AppIcon name="plus" :size="12" />
        <span>插入文档</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.todo-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.todo-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 12px 10px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.todo-composer {
  display: flex;
  align-items: center;
  gap: 6px;
}

.todo-input {
  flex: 1;
  min-width: 0;
  padding: 0.42rem 0.6rem;
  font-size: 12.5px;
}

.todo-add-btn {
  flex-shrink: 0;
  padding: 0.4rem 0.68rem;
  font-size: 12px;
}

.todo-options {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.todo-opt-field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 2px 6px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--background);
  color: var(--muted);
}

.todo-opt-field:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}

.todo-date-input {
  width: 104px;
  border: none;
  background: transparent;
  color: var(--foreground);
  font-size: 11.5px;
  font-family: inherit;
  outline: none;
}

:global(.dark) .todo-date-input {
  color-scheme: dark;
}

.todo-priority-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
}

.todo-priority-btn {
  height: 22px;
  min-width: 28px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 11px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}

.todo-priority-btn:hover {
  background: var(--panel);
  color: var(--foreground);
}

.todo-priority-btn.active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.todo-priority-btn.active.prio-high {
  background: rgba(244, 63, 94, 0.16);
  color: #e11d48;
}

.todo-priority-btn.active.prio-low {
  background: rgba(16, 185, 129, 0.16);
  color: #059669;
}

.todo-priority-caption {
  font-size: 10.5px;
  color: var(--muted);
}

.todo-filters {
  display: flex;
  align-items: center;
  gap: 4px;
}

.todo-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--border);
  font-size: 11.5px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.todo-chip:hover {
  color: var(--foreground);
}

.todo-chip-active {
  background: var(--primary-soft);
  border-color: transparent;
  color: var(--primary);
  font-weight: 600;
}

.todo-chip-count {
  font-size: 10px;
  opacity: 0.8;
  font-variant-numeric: tabular-nums;
}

.todo-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}

.todo-search {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--background);
  color: var(--muted);
  transition: border-color 0.15s, box-shadow 0.15s;
}

.todo-search:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}

.todo-search input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--foreground);
  font-size: 11.5px;
  font-family: inherit;
  outline: none;
}

.todo-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  color: var(--muted);
}

.todo-search-clear:hover {
  background: var(--panel);
  color: var(--foreground);
}

.todo-sort-select {
  height: 28px;
  max-width: 96px;
  padding: 0 4px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--background);
  color: var(--foreground);
  font-size: 11px;
  font-family: inherit;
  outline: none;
}

.todo-sort-select:focus {
  border-color: var(--primary);
}

.todo-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--muted);
}

.todo-overdue-text {
  color: #e11d48;
  font-weight: 600;
}

:global(.dark) .todo-overdue-text {
  color: #fb7185;
}

.todo-progress-track {
  height: 3px;
  border-radius: 999px;
  background: var(--panel);
  overflow: hidden;
}

.todo-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--primary);
  transition: width 0.25s ease;
}

.todo-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
}

.todo-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 34px 18px;
  text-align: center;
}

.todo-empty-icon {
  display: flex;
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--panel);
  color: var(--muted);
  margin-bottom: 4px;
}

.todo-empty-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--foreground);
}

.todo-empty-hint {
  margin: 0;
  max-width: 230px;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--muted);
}

.todo-reset-btn {
  margin-top: 6px;
  padding: 0.35rem 0.7rem;
  font-size: 11.5px;
}

.todo-item {
  border-radius: 9px;
  padding: 5px 6px;
  transition: background-color 0.15s;
}

.todo-item + .todo-item {
  margin-top: 2px;
}

.todo-item:hover {
  background: var(--panel);
}

.todo-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 3px 0;
}

.todo-check {
  display: inline-flex;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  color: var(--primary);
  margin-top: 1px;
}

.todo-check-empty {
  width: 15px;
  height: 15px;
  border: 1.6px solid var(--border);
  border-radius: 4px;
  transition: border-color 0.15s, background-color 0.15s;
}

.todo-check:hover .todo-check-empty {
  border-color: var(--primary);
  background: var(--primary-softer);
}

.todo-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.todo-text {
  font-size: 12.5px;
  line-height: 1.5;
  word-break: break-word;
  color: var(--foreground);
}

.todo-text-done {
  color: var(--muted);
  text-decoration: line-through;
}

.todo-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.todo-due {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--panel);
  color: var(--muted);
  font-size: 10.5px;
  line-height: 1.5;
}

.todo-item:hover .todo-due {
  background: var(--background);
}

.todo-due-today {
  background: var(--primary-soft);
  color: var(--primary);
}

.todo-due-overdue {
  background: rgba(244, 63, 94, 0.14);
  color: #e11d48;
  font-weight: 600;
}

:global(.dark) .todo-due-overdue {
  color: #fb7185;
}

.todo-prio {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--panel);
  font-size: 10.5px;
  line-height: 1.5;
}

.todo-item:hover .todo-prio {
  background: var(--background);
}

.prio-high {
  color: #e11d48;
}

.prio-low {
  color: #059669;
}

.prio-normal {
  color: var(--muted);
}

:global(.dark) .prio-high {
  color: #fb7185;
}

:global(.dark) .prio-low {
  color: #34d399;
}

.todo-note {
  flex: 1 1 100%;
  min-width: 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.todo-actions {
  display: flex;
  align-items: center;
  gap: 1px;
  opacity: 0.55;
  transition: opacity 0.15s;
}

.todo-item:hover .todo-actions,
.todo-item:focus-within .todo-actions {
  opacity: 1;
}

.todo-icon-btn {
  width: 24px;
  height: 24px;
  border-radius: 6px;
}

.todo-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel);
}

.todo-editor-input {
  padding: 0.38rem 0.55rem;
  font-size: 12px;
}

.todo-editor-grid {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.todo-editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.todo-undo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px;
  border-top: 1px solid var(--border);
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11.5px;
  flex-shrink: 0;
}

.todo-undo-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.todo-undo-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
  padding: 2px 6px;
  border-radius: 5px;
  font-weight: 600;
  color: var(--primary);
}

.todo-undo-btn:hover {
  background: var(--background);
}

.todo-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-top: 1px solid var(--border);
  background: var(--panel);
  flex-shrink: 0;
}

.todo-btn-sm {
  padding: 0.34rem 0.55rem;
  font-size: 11.5px;
  border-radius: 7px;
}

.todo-insert-btn {
  margin-left: auto;
}
</style>
