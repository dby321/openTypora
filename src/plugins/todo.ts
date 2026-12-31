import { addDaysKey, diffDays, isDateKey, pad2, parseDateKey } from './dateKey'

export type TodoPriority = 'low' | 'normal' | 'high'
export type TodoFilter = 'all' | 'active' | 'done'
export type TodoSort = 'smart' | 'created' | 'due' | 'priority'

export interface TodoTask {
  id: string
  text: string
  done: boolean
  createdAt: number
  updatedAt: number
  completedAt: number | null
  priority: TodoPriority
  dueDate: string | null
  note: string
}

export interface TodoDraft {
  text: string
  priority?: TodoPriority
  dueDate?: string | null
  note?: string
}

export interface TodoPatch {
  text?: string
  priority?: TodoPriority
  dueDate?: string | null
  note?: string
}

export interface TodoCounts {
  all: number
  active: number
  done: number
  overdue: number
}

export const TODO_STORAGE_KEY = 'opentypora-plugin-todo-v1'
export const TODO_PRIORITIES: TodoPriority[] = ['low', 'normal', 'high']
export const TODO_PRIORITY_LABELS: Record<TodoPriority, string> = {
  low: '低',
  normal: '中',
  high: '高',
}

export function createId(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function cleanSingleLine(text: string): string {
  return text.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
}

export function normalizeTodoPriority(value: unknown): TodoPriority {
  return value === 'low' || value === 'high' || value === 'normal' ? value : 'normal'
}

export function normalizeTodoTask(raw: unknown, now: number): TodoTask | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const text = typeof item.text === 'string' ? cleanSingleLine(item.text) : ''
  if (!text) return null
  const createdAt = typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) && item.createdAt > 0
    ? item.createdAt
    : now
  const done = item.done === true
  const completedAt = done
    ? typeof item.completedAt === 'number' && Number.isFinite(item.completedAt) && item.completedAt > 0
      ? item.completedAt
      : createdAt
    : null
  const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) && item.updatedAt > 0
    ? item.updatedAt
    : createdAt
  const dueDate = isDateKey(item.dueDate) ? item.dueDate : null
  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id : createId(),
    text,
    done,
    createdAt,
    updatedAt,
    completedAt,
    priority: normalizeTodoPriority(item.priority),
    dueDate,
    note: typeof item.note === 'string' ? item.note.trim() : '',
  }
}

export function parseTodoStorage(raw: string | null, now = Date.now()): TodoTask[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).tasks)
        ? (parsed as { tasks: unknown[] }).tasks
        : []
    const seen = new Set<string>()
    const result: TodoTask[] = []
    for (const entry of list) {
      const task = normalizeTodoTask(entry, now)
      if (!task) continue
      if (seen.has(task.id)) task.id = createId()
      seen.add(task.id)
      result.push(task)
    }
    return result
  } catch {
    return []
  }
}

export function serializeTodoStorage(tasks: TodoTask[]): string {
  return JSON.stringify({ version: 2, tasks })
}

export function addTodo(tasks: TodoTask[], draft: TodoDraft, now = Date.now()): TodoTask[] {
  const text = cleanSingleLine(draft.text)
  if (!text) return tasks
  const task: TodoTask = {
    id: createId(),
    text,
    done: false,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    priority: normalizeTodoPriority(draft.priority),
    dueDate: isDateKey(draft.dueDate) ? draft.dueDate : null,
    note: typeof draft.note === 'string' ? draft.note.trim() : '',
  }
  return [...tasks, task]
}

export function updateTodo(tasks: TodoTask[], id: string, patch: TodoPatch, now = Date.now()): TodoTask[] {
  return tasks.map((task) => {
    if (task.id !== id) return task
    const nextText = patch.text !== undefined ? cleanSingleLine(patch.text) : task.text
    return {
      ...task,
      text: nextText || task.text,
      priority: patch.priority !== undefined ? normalizeTodoPriority(patch.priority) : task.priority,
      dueDate: patch.dueDate !== undefined ? (isDateKey(patch.dueDate) ? patch.dueDate : null) : task.dueDate,
      note: patch.note !== undefined ? patch.note.trim() : task.note,
      updatedAt: now,
    }
  })
}

export function toggleTodo(tasks: TodoTask[], id: string, now = Date.now()): TodoTask[] {
  return tasks.map((task) => {
    if (task.id !== id) return task
    const done = !task.done
    return {
      ...task,
      done,
      completedAt: done ? now : null,
      updatedAt: now,
    }
  })
}

export function removeTodo(tasks: TodoTask[], id: string): TodoTask[] {
  return tasks.filter((task) => task.id !== id)
}

export function clearCompletedTodo(tasks: TodoTask[]): TodoTask[] {
  return tasks.filter((task) => !task.done)
}

export function isTodoOverdue(task: TodoTask, today: string): boolean {
  return !task.done && task.dueDate !== null && task.dueDate < today
}

export function todoCounts(tasks: TodoTask[], today: string): TodoCounts {
  let done = 0
  let overdue = 0
  for (const task of tasks) {
    if (task.done) done++
    else if (isTodoOverdue(task, today)) overdue++
  }
  return { all: tasks.length, active: tasks.length - done, done, overdue }
}

export function dueLabel(dueDate: string | null, today: string): string {
  if (!dueDate) return ''
  const diff = diffDays(today, dueDate)
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (diff === 2) return '后天'
  if (diff === -1) return '昨天'
  if (diff < 0) return `逾期 ${Math.abs(diff)} 天`
  const date = parseDateKey(dueDate)
  if (!date) return dueDate
  const todayDate = parseDateKey(today)
  const sameYear = todayDate !== null && date.getFullYear() === todayDate.getFullYear()
  return sameYear ? `${date.getMonth() + 1}月${date.getDate()}日` : `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

const PRIORITY_WEIGHT: Record<TodoPriority, number> = { high: 0, normal: 1, low: 2 }

function dueSortKey(task: TodoTask): string {
  return task.dueDate ?? '9999-12-31'
}

export function filterAndSortTodos(
  tasks: TodoTask[],
  options: { filter: TodoFilter; query?: string; sort: TodoSort; today: string },
): TodoTask[] {
  const query = (options.query ?? '').trim().toLowerCase()
  const filtered = tasks.filter((task) => {
    if (options.filter === 'active' && task.done) return false
    if (options.filter === 'done' && !task.done) return false
    if (!query) return true
    return (
      task.text.toLowerCase().includes(query) ||
      task.note.toLowerCase().includes(query) ||
      (task.dueDate ?? '').includes(query)
    )
  })
  const sorted = [...filtered]
  sorted.sort((a, b) => {
    if (options.sort === 'smart') {
      if (a.done !== b.done) return a.done ? 1 : -1
      if (a.done) return (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt)
      const dueDiff = dueSortKey(a).localeCompare(dueSortKey(b))
      if (dueDiff !== 0) return dueDiff
      const prioDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]
      if (prioDiff !== 0) return prioDiff
      return b.createdAt - a.createdAt
    }
    if (options.sort === 'created') return b.createdAt - a.createdAt
    if (options.sort === 'priority') {
      if (a.done !== b.done) return a.done ? 1 : -1
      const prioDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]
      if (prioDiff !== 0) return prioDiff
      const dueDiff = dueSortKey(a).localeCompare(dueSortKey(b))
      if (dueDiff !== 0) return dueDiff
      return b.createdAt - a.createdAt
    }
    if (a.done !== b.done) return a.done ? 1 : -1
    const dueDiff = dueSortKey(a).localeCompare(dueSortKey(b))
    if (dueDiff !== 0) return dueDiff
    return b.createdAt - a.createdAt
  })
  return sorted
}

export function toMarkdownChecklist(tasks: TodoTask[]): string {
  return tasks.map((task) => `- [${task.done ? 'x' : ' '}] ${cleanSingleLine(task.text)}`).join('\n')
}

/**
 * Extracts Markdown task list items from a document, ignoring fenced code blocks.
 */
export function parseMarkdownTasks(markdown: string): Array<{ text: string; done: boolean }> {
  const result: Array<{ text: string; done: boolean }> = []
  let fence: string | null = null
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const fenceMatch = /^\s*(>s*)?(`{3,}|~{3,})/.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[2][0]
      if (!fence) fence = marker
      else if (fence === marker) fence = null
      continue
    }
    if (fence) continue
    const match = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line)
    if (!match) continue
    const text = cleanSingleLine(match[2])
    if (text) result.push({ text, done: match[1].toLowerCase() === 'x' })
  }
  return result
}

export function importMarkdownTasks(
  tasks: TodoTask[],
  items: Array<{ text: string; done: boolean }>,
  now = Date.now(),
): { tasks: TodoTask[]; added: number; skipped: number } {
  const existing = new Set(tasks.map((task) => `${task.done ? '1' : '0'}|${task.text.toLowerCase()}`))
  const next = [...tasks]
  let added = 0
  let skipped = 0
  for (const item of items) {
    const text = cleanSingleLine(item.text)
    if (!text) continue
    const key = `${item.done ? '1' : '0'}|${text.toLowerCase()}`
    if (existing.has(key)) {
      skipped++
      continue
    }
    existing.add(key)
    next.push({
      id: createId(),
      text,
      done: item.done,
      createdAt: now,
      updatedAt: now,
      completedAt: item.done ? now : null,
      priority: 'normal',
      dueDate: null,
      note: '',
    })
    added++
  }
  return { tasks: next, added, skipped }
}

export function todoSummary(tasks: TodoTask[], today: string): string {
  const counts = todoCounts(tasks, today)
  const parts = [`${counts.active} 项待办`]
  if (counts.done > 0) parts.push(`${counts.done} 项已完成`)
  if (counts.overdue > 0) parts.push(`${counts.overdue} 项逾期`)
  return parts.join(' · ')
}

export function upcomingDueWindow(today: string, days = 3): Set<string> {
  const keys = new Set<string>()
  for (let i = 0; i <= days; i++) keys.add(addDaysKey(today, i))
  return keys
}
